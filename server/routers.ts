import {
  requireMinimumDays,
  durationDiscount,
  earliestEndDate,
} from "../shared/bookingRules";
import {
  bookingPricing,
  customerListing,
  hostListing,
  customerBooking,
  hostBooking,
} from "../shared/bookingPricing";
import { z } from "zod";
import { whatsappCallsRouter } from "./lib/whatsappCalls";
import { inboxCallsRouter } from "./lib/inboxCalls";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import {
  consumePasswordResetToken,
  issuePasswordResetToken,
} from "./lib/passwordResetTokens";
import { COOKIE_NAME, ONE_YEAR_MS, THIRTY_DAYS_MS } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { adminProcedure, publicProcedure, router, protectedProcedure } from "./_core/trpc";
import * as db from "./db";
import { TRPCError } from "@trpc/server";
import { sdk } from "./_core/sdk";
import { ENV } from "./_core/env";
import * as pesapal from "./lib/pesapal";
import {
  sendOrderConfirmation,
  sendOrderPaymentLink,
  sendWelcomeEmail,
  sendLoginNotification,
  sendBookingRequestConfirmation,
  sendBookingRequestToHost,
  sendBookingApproved,
  sendBookingDeclined,
  sendBookingPaymentConfirmed,
  sendHostBookingConfirmed,
  sendBookingCancelled,
  sendPaymentConfirmation,
  sendWithdrawalRequestReceived,
  sendWithdrawalProcessed,
  sendAdminNotification,
  sendOtpEmail,
  sendAccountSetupEmail,
  sendHostWelcomeEmail,
  sendPasswordResetEmail,
  sendSpecialRequestToAdmin,
  sendReferralJoined,
  sendCommissionCleared,
  sendMilestoneUnlocked,
  sendCampaignStatusEmail,
  sendCampaignOnToUser,
  sendCampaignOffToUser,
  sendMonthlyEarningsSummary,
  sendAdminToHostNotification,
  sendMatchRequestToHost,
  sendOfferReceivedToClient,
  sendOfferAcceptedToHost,
  sendPaymentReminderToClient,
  sendListingActivatedToHost,
  sendBroadcastEmail,
  sendOfflineBookingInvite,
  sendOfflinePaymentUpdate,
  sendOfflineOrderInvite,
  sendOfflineHostListingInvite,
  sendCheckinBalanceReminder,
  sendManualBookingInvoice,
} from "./lib/email";
import { applyConfirmedManualBookingPayment } from "./lib/manualPaymentReconciliation";
import {
  sendWhatsApp,
  sendSms,
  sendFacebookMessage,
  broadcastChannelsStatus,
  personalise,
  fetchWhatsAppTemplates,
  sendWhatsAppTemplate,
  sendWhatsAppInteractive,
  WA_PRICE_MARKETING,
  USD_TO_KES,
} from "./lib/broadcast";
import {
  insertInboxMessage,
  getInboxMessages,
  markInboxRead,
  markInboxReplied,
  markAllInboxRead,
  getUnreadWamids,
  createWaCampaign,
  recordWaMessage,
  recordWaFailed,
  updateWaCampaignStatus,
  getWaCampaigns,
  getWaContacts,
  upsertWaContact,
  updateWaContactOptIn,
  deleteWaContact,
  getWaCampaignMessages,
  createWaContactList,
  getWaContactLists,
  getWaContactListMembers,
  addContactsToList,
  removeContactFromList,
  deleteWaContactList,
  renameWaContactList,
  getRawPoolExport,
} from "./db";
import {
  resolvePaymentStatus,
  bookingStatusForPayment,
  orderStatusForPayment,
  type PaymentStatus,
} from "./lib/paymentStatus";
import {
  findOrCreateUser,
  setupUrlForToken,
  validateOfflinePayment,
} from "./lib/offlineSales";
import {
  bookingWhatsAppContent,
  listingWhatsAppContent,
  orderWhatsAppContent,
  paymentWhatsAppContent,
  sendOfflineWhatsApp,
  manualBookingWhatsAppContent,
} from "./lib/offlineWhatsApp";
import { normalizePhoneE164 } from "./lib/phone";
import {
  ensureBookingInvoice,
  ensureOrderInvoice,
  ensureManualBookingInvoice,
  invoiceUrlForToken,
} from "./lib/invoices";
import {
  calculateManualBookingItems,
  normalizeCcEmails,
  validateInvoicePaymentAmount,
  isManualBookingPayableStatus,
  paymentStatusAfterManualBookingEdit,
  manualBookingListLimit,
} from "./lib/manualBookings";
import { generateCalendarToken, parseICalFeed } from "./lib/ical";
import { assertNoContactInfo } from "./lib/contentFilter";

function safeUser<T extends { passwordHash?: unknown }>(
  user: T | null | undefined
) {
  if (!user) return null;
  const { passwordHash, ...profile } = user;
  return profile;
}

function matchQuote(request: any, listing: any, rate: number | string) {
  if (!listing)
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Listing no longer exists.",
    });
  const startDate = request.checkIn
    ? new Date(request.checkIn).toISOString().slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const endDate = request.checkOut
    ? new Date(request.checkOut).toISOString().slice(0, 10)
    : earliestEndDate(
        startDate,
        request.numberOfDays || listing.minimumBookingDays || 1
      );
  let units: number;
  try {
    units = requireMinimumDays(
      startDate,
      endDate,
      listing.minimumBookingDays ?? 1
    );
  } catch (error) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: (error as Error).message,
    });
  }
  const driver =
    request.type === "ride" && request.withDriver
      ? Number(listing.withDriverPrice || 0)
      : 0;
  if (
    request.type === "ride" &&
    request.withDriver &&
    !listing.withDriverAvailable
  )
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "This ride does not offer a driver.",
    });
  return {
    startDate,
    endDate,
    ...bookingPricing(
      rate,
      listing.platformMarkup ?? 0,
      units,
      driver,
      durationDiscount(
        units,
        listing.weeklyDiscountPercent,
        listing.monthlyDiscountPercent
      )
    ),
  };
}

const ksh = (n: number) => `KSh ${n.toLocaleString()}`;

// In-memory OTP store: email -> { otp, expiresAt, purpose, name }
const otpStore = new Map<
  string,
  {
    otp: string;
    expiresAt: number;
    purpose: "signup" | "email_change";
    name: string;
  }
>();
function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

// Cart is now persisted in DB (cartItems table) — in-memory store kept as session cache only
const cartStore = new Map<number, any[]>();

// Campaign cancellation registry — campaignId → true means stop sending
const cancelledCampaigns = new Set<number>();

export const appRouter = router({
  system: systemRouter,

  auth: router({
    me: publicProcedure.query(opts => safeUser(opts.ctx.user)),

    register: publicProcedure
      .input(
        z.object({
          name: z.string().min(2),
          email: z.string().email(),
          password: z.string().min(6),
          phone: z.string().min(9),
          referralCode: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const existing = await db.getUserByEmail(input.email);
        if (existing && !existing.passwordHash)
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "This account needs a password before you can sign in.",
          });
        if (existing)
          throw new TRPCError({
            code: "CONFLICT",
            message: "Email already registered",
          });

        let normalizedPhone: string;
        try { normalizedPhone = normalizePhoneE164(input.phone); }
        catch (error) { throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "Invalid phone number" }); }
        const passwordHash = await bcrypt.hash(input.password, 10);
        const isAdmin =
          ENV.adminEmail && input.email.toLowerCase() === ENV.adminEmail;
        const userId = await db.createUser({
          name: input.name,
          email: input.email,
          passwordHash,
          phone: normalizedPhone,
          role: isAdmin ? "admin" : "user",
        });

        const token = await sdk.createSessionToken(userId, {
          name: input.name,
          expiresInMs: THIRTY_DAYS_MS,
        });
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, token, {
          ...cookieOptions,
          maxAge: THIRTY_DAYS_MS,
        });

        const user = await db.getUserById(userId);
        // Generate referral code for new user
        db.ensureUserReferralCode(userId, input.name).catch(() => {});
        // Handle referral tracking
        if (input.referralCode) {
          try {
            const referrer = await db.getUserByReferralCode(
              input.referralCode.toUpperCase().trim()
            );
            if (referrer && referrer.id !== userId) {
              const refCode = await db.ensureUserReferralCode(
                referrer.id,
                referrer.name ?? ""
              );
              await db.createReferral({
                referrerId: referrer.id,
                referredUserId: userId,
                code: refCode,
                source: "link",
                ipAddress: ctx.req.ip,
              });
              sendReferralJoined({
                toEmail: referrer.email ?? "",
                toName: referrer.name ?? "",
                referredName: input.name,
                referralCode: refCode,
              }).catch(() => {});
            }
          } catch {
            /* non-critical */
          }
        }
        // Non-critical emails
        sendWelcomeEmail(input.email, input.name).catch(() => {});
        sendAdminNotification({
          subject: "New User Registration",
          headline: "New User",
          body: `<p><strong>${input.name}</strong> (${input.email}) just registered.</p>`,
          actionUrl: `${ENV.appUrl}/admin`,
          actionLabel: "View Admin Panel",
        }).catch(() => {});
        return { success: true, user: safeUser(user) };
      }),

    login: publicProcedure
      .input(
        z.object({
          email: z.string().email(),
          password: z.string().min(1),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const user = await db.getUserByEmail(input.email);
        if (user && !user.passwordHash) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "Your account is ready, but a password has not been set yet.",
          });
        }
        if (!user) {
          throw new TRPCError({
            code: "UNAUTHORIZED",
            message: "Invalid email or password",
          });
        }

        const valid = await bcrypt.compare(input.password, user.passwordHash);
        if (!valid)
          throw new TRPCError({
            code: "UNAUTHORIZED",
            message: "Invalid email or password",
          });

        // Promote to admin if email matches ADMIN_EMAIL
        if (
          ENV.adminEmail &&
          input.email.toLowerCase() === ENV.adminEmail &&
          user.role !== "admin"
        ) {
          await db.updateUserProfile(user.id, {});
          // Use raw update for role
          const dbConn = await db.getDb();
          if (dbConn) {
            const { eq } = await import("drizzle-orm");
            const { users } = await import("../drizzle/schema");
            await dbConn
              .update(users)
              .set({ role: "admin" })
              .where(eq(users.id, user.id));
            user.role = "admin";
          }
        }

        const token = await sdk.createSessionToken(user.id, {
          name: user.name ?? "",
          expiresInMs: THIRTY_DAYS_MS,
        });
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, token, {
          ...cookieOptions,
          maxAge: THIRTY_DAYS_MS,
        });
        // Only email on unrecognised device
        if (user.email) {
          const { createHash } = await import("crypto");
          const ua = ctx.req.headers["user-agent"] ?? "";
          const ip =
            (ctx.req.headers["x-forwarded-for"] as string)
              ?.split(",")[0]
              ?.trim() ??
            ctx.req.socket?.remoteAddress ??
            "";
          const deviceHash = createHash("sha256")
            .update(`${ua}|${ip}`)
            .digest("hex")
            .slice(0, 32);
          const known = await db.isKnownDevice(user.id, deviceHash);
          if (!known) {
            sendLoginNotification(
              user.email,
              user.name ?? "",
              ua ? ua.slice(0, 80) : undefined
            ).catch(() => {});
            db.addKnownDevice(user.id, deviceHash, ua.slice(0, 255)).catch(
              () => {}
            );
          }
        }
        return { success: true, user: safeUser(user) };
      }),

    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),

    sendOtp: publicProcedure
      .input(
        z.object({
          email: z.string().email(),
          name: z.string().optional(),
          purpose: z.enum(["signup", "email_change"]),
        })
      )
      .mutation(async ({ input }) => {
        if (input.purpose === "signup") {
          const existing = await db.getUserByEmail(input.email);
          if (existing && !existing.passwordHash)
            throw new TRPCError({
              code: "PRECONDITION_FAILED",
              message: "This account exists, but its password has not been set yet.",
            });
          if (existing)
            throw new TRPCError({
              code: "CONFLICT",
              message: "An account with this email already exists",
            });
        }
        const otp = generateOtp();
        otpStore.set(input.email.toLowerCase(), {
          otp,
          expiresAt: Date.now() + 10 * 60 * 1000,
          purpose: input.purpose,
          name: input.name ?? "",
        });
        await sendOtpEmail({
          toEmail: input.email,
          toName: input.name ?? "there",
          otp,
          purpose: input.purpose,
        });
        return { success: true };
      }),

    requestPasswordSetup: publicProcedure
      .input(z.object({ email: z.string().email() }))
      .mutation(async ({ input }) => {
        const user = await db.getUserByEmail(input.email);
        // Keep the response generic so this endpoint does not disclose whether
        // arbitrary addresses are registered.
        if (!user || user.passwordHash) return { success: true } as const;
        const pool = await db.getRawPoolExport();
        if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const token = randomBytes(32).toString("hex");
        const tokenHash = createHash("sha256").update(token).digest("hex");
        await pool.execute(
          "INSERT INTO accountInvites (userId,tokenHash,expiresAt) VALUES (?,?,DATE_ADD(NOW(),INTERVAL 7 DAY))",
          [user.id, tokenHash]
        );
        await sendAccountSetupEmail({
          toEmail: user.email ?? input.email,
          toName: user.name ?? "there",
          setupUrl: `${ENV.appUrl}/complete-account?token=${token}`,
        });
        await pool.execute(
          "UPDATE accountInvites SET usedAt=NOW() WHERE userId=? AND tokenHash<>? AND usedAt IS NULL",
          [user.id, tokenHash]
        );
        return { success: true } as const;
      }),

    verifyOtp: publicProcedure
      .input(z.object({ email: z.string().email(), otp: z.string().length(6) }))
      .mutation(async ({ input }) => {
        const record = otpStore.get(input.email.toLowerCase());
        if (!record)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "No verification code found. Please request a new one.",
          });
        if (Date.now() > record.expiresAt) {
          otpStore.delete(input.email.toLowerCase());
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Verification code expired. Please request a new one.",
          });
        }
        if (record.otp !== input.otp)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Incorrect code. Please try again.",
          });
        otpStore.delete(input.email.toLowerCase());
        return { success: true, purpose: record.purpose };
      }),

    changeEmail: protectedProcedure
      .input(
        z.object({ newEmail: z.string().email(), otp: z.string().length(6) })
      )
      .mutation(async ({ ctx, input }) => {
        const record = otpStore.get(ctx.user.email?.toLowerCase() ?? "");
        if (!record || record.purpose !== "email_change")
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "No verification code found. Request a code first.",
          });
        if (Date.now() > record.expiresAt) {
          otpStore.delete(ctx.user.email?.toLowerCase() ?? "");
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Code expired.",
          });
        }
        if (record.otp !== input.otp)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Incorrect code.",
          });
        otpStore.delete(ctx.user.email?.toLowerCase() ?? "");
        const existing = await db.getUserByEmail(input.newEmail);
        if (existing)
          throw new TRPCError({
            code: "CONFLICT",
            message: "That email is already in use.",
          });
        const dbConn = await db.getDb();
        if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const { users: usersTable } = await import("../drizzle/schema");
        const { eq } = await import("drizzle-orm");
        await dbConn
          .update(usersTable)
          .set({ email: input.newEmail })
          .where(eq(usersTable.id, ctx.user.id));
        return { success: true };
      }),

    forgotPassword: publicProcedure
      .input(z.object({ email: z.string().email() }))
      .mutation(async ({ input }) => {
        const user = await db.getUserByEmail(input.email);
        // Always return success to prevent email enumeration
        if (!user) return { success: true };
        const pool = await db.getRawPoolExport();
        if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const token = await issuePasswordResetToken(pool, user.id);
        const resetUrl = `${process.env.APP_URL ?? "http://localhost:3000"}/reset-password?token=${token}`;
        await sendPasswordResetEmail({
          toEmail: input.email,
          toName: user.name ?? "there",
          resetUrl,
        });
        return { success: true };
      }),

    resetPassword: publicProcedure
      .input(
        z.object({ token: z.string().min(1), password: z.string().min(6) })
      )
      .mutation(async ({ input }) => {
        const hash = await bcrypt.hash(input.password, 10);
        const pool = await db.getRawPoolExport();
        if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const accepted = await consumePasswordResetToken(pool, input.token, hash);
        if (!accepted)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Invalid or expired reset link. Please request a new one.",
          });
        return { success: true };
      }),

    acceptInvite: publicProcedure
      .input(
        z.object({ token: z.string().min(32), password: z.string().min(6) })
      )
      .mutation(async ({ input }) => {
        const pool = await db.getRawPoolExport();
        if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const tokenHash = createHash("sha256")
          .update(input.token)
          .digest("hex");
        const [rows] = (await pool.execute(
          `SELECT id, userId FROM accountInvites WHERE tokenHash=? AND usedAt IS NULL AND expiresAt > NOW() LIMIT 1`,
          [tokenHash]
        )) as any;
        const invite = rows?.[0];
        if (!invite)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "This account invitation is invalid or has expired.",
          });
        const passwordHash = await bcrypt.hash(input.password, 10);
        const connection = await pool.getConnection();
        try {
          await connection.beginTransaction();
          await connection.execute(
            `UPDATE users SET passwordHash=?, loginMethod='email' WHERE id=?`,
            [passwordHash, invite.userId]
          );
          await connection.execute(
            `UPDATE accountInvites SET usedAt=NOW() WHERE id=?`,
            [invite.id]
          );
          await connection.commit();
        } catch (error) {
          await connection.rollback();
          throw error;
        } finally {
          connection.release();
        }
        return { success: true };
      }),
  }),

  // ── Public special / concierge requests ─────────────────────────────────────
  concierge: router({
    submit: publicProcedure
      .input(
        z.object({
          type: z.enum(["stay", "ride"]),
          whatsapp: z.string().min(7),
          location: z.string().min(2),
          dates: z.string().optional(),
          guests: z.string().optional(),
          budget: z.string().optional(),
          details: z.string().min(5),
        })
      )
      .mutation(async ({ input }) => {
        sendSpecialRequestToAdmin({ ...input, name: "Website enquiry" }).catch(
          () => {}
        );
        const admin = await db.getAdminUser();
        if (admin) {
          await db.insertNotification({
            userId: admin.id,
            type: "special_request",
            title: `New Concierge Request — ${input.type === "stay" ? "Stay" : "Ride"}`,
            message: `${input.location}${input.dates ? ` · ${input.dates}` : ""}${input.budget ? ` · KSh ${input.budget}` : ""}. WhatsApp: +${input.whatsapp}`,
            relatedId: 0,
          });
        }
        return { success: true };
      }),
  }),

  // STAYS PROCEDURES
  stays: router({
    list: publicProcedure
      .input(
        z.object({
          limit: z.number().default(20),
          offset: z.number().default(0),
        })
      )
      .query(async ({ input }) => {
        return (await db.getActiveStays(input.limit, input.offset)).map(row =>
          customerListing(row, "stay")
        );
      }),

    search: publicProcedure
      .input(
        z.object({
          location: z.string().optional(),
          minPrice: z.number().optional(),
          maxPrice: z.number().optional(),
          maxGuests: z.number().optional(),
          bedrooms: z.number().optional(),
          limit: z.number().default(20),
          offset: z.number().default(0),
        })
      )
      .query(async ({ input }) => {
        return (await db.searchStays(input)).map(row =>
          customerListing(row, "stay")
        );
      }),

    getById: publicProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        return customerListing(await db.getStayById(input.id), "stay");
      }),

    getHostContact: publicProcedure
      .input(z.object({ stayId: z.number() }))
      .query(async ({ input }) => {
        const stay = await db.getStayById(input.stayId);
        if (!stay) return null;
        const host = await db.getUserById(stay.hostId);
        if (!host) return null;
        return { name: host.name ?? "", phone: (host as any).phone ?? null };
      }),

    getHostStays: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "host" && ctx.user.role !== "admin") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      return (await db.getHostStays(ctx.user.id)).map(hostListing);
    }),

    importFromAirbnb: protectedProcedure
      .input(z.object({ url: z.string().url() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin") {
          throw new TRPCError({ code: "FORBIDDEN" });
        }

        const cleanUrl = input.url.split("?")[0];
        let html = "";
        try {
          const resp = await fetch(cleanUrl, {
            headers: {
              "User-Agent":
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
              Accept:
                "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
              "Accept-Language": "en-US,en;q=0.9",
              "Accept-Encoding": "identity",
              "Cache-Control": "no-cache",
              Pragma: "no-cache",
            },
            signal: AbortSignal.timeout(20000),
          });
          if (!resp.ok)
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: `Airbnb returned ${resp.status}. Make sure the URL is a public listing.`,
            });
          html = await resp.text();
        } catch (e: any) {
          if (e instanceof TRPCError) throw e;
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Could not reach Airbnb. Check the URL and try again.",
          });
        }

        let title = "";
        let description = "";
        let photos: string[] = [];
        let pricePerNight = "";
        let location = "";
        let maxGuests = 2;
        let amenities: string[] = [];

        // 1. JSON-LD structured data (most stable)
        const ldMatches = [
          ...html.matchAll(
            /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g
          ),
        ];
        for (const m of ldMatches) {
          try {
            const ld = JSON.parse(m[1]);
            if (ld["@type"] === "LodgingBusiness" || ld.name) {
              if (!title) title = ld.name ?? "";
              if (!description) description = ld.description ?? "";
              if (!photos.length && ld.image) {
                photos = Array.isArray(ld.image) ? ld.image : [ld.image];
              }
              if (!location) {
                const addr = ld.address;
                if (addr)
                  location = [
                    addr.addressLocality,
                    addr.addressRegion,
                    addr.addressCountry,
                  ]
                    .filter(Boolean)
                    .join(", ");
              }
            }
          } catch {}
        }

        // 2. OG meta tags
        if (!title) {
          const m =
            html.match(
              /<meta\s+(?:property|name)="og:title"\s+content="([^"]+)"/i
            ) ??
            html.match(
              /<meta\s+content="([^"]+)"\s+(?:property|name)="og:title"/i
            );
          if (m) title = m[1].replace(/ - Airbnb$/, "").trim();
        }
        if (!description) {
          const m =
            html.match(
              /<meta\s+(?:property|name)="og:description"\s+content="([^"]+)"/i
            ) ??
            html.match(
              /<meta\s+content="([^"]+)"\s+(?:property|name)="og:description"/i
            );
          if (m) description = m[1];
        }
        if (!photos.length) {
          const m =
            html.match(
              /<meta\s+(?:property|name)="og:image"\s+content="([^"]+)"/i
            ) ??
            html.match(
              /<meta\s+content="([^"]+)"\s+(?:property|name)="og:image"/i
            );
          if (m) photos = [m[1]];
        }

        // 3. Pull Airbnb CDN photos from page HTML (always run to collect as many as possible)
        // Defined here so it can be reused by the __NEXT_DATA__ section below
        const isPropertyPhoto = (url: string) => {
          const lower = url.toLowerCase();
          // User avatars / profile photos
          if (
            lower.includes("/user/") ||
            lower.includes("user-") ||
            lower.includes("/users/")
          )
            return false;
          if (lower.includes("avatar") || lower.includes("profile"))
            return false;
          if (lower.includes("/im/avatars/") || lower.includes("/avatars/"))
            return false;
          // Airbnb platform branding and non-property assets
          if (lower.includes("airbnb-platform-assets")) return false;
          if (lower.includes("category-photography")) return false;
          if (lower.includes("prohost-academy")) return false;
          if (lower.includes("/brand/") || lower.includes("/marketing/"))
            return false;
          // Generic icon/logo/badge paths
          if (
            lower.includes("logo") ||
            lower.includes("/icon") ||
            lower.includes("badge")
          )
            return false;
          return true;
        };
        {
          const imgMatches = [
            ...html.matchAll(
              /https:\/\/a0\.muscache\.com\/(?:im\/pictures|pictures)\/[^"'\s<>]+/g
            ),
          ];
          const seen = new Set<string>(photos.map(p => p.split("?")[0]));
          for (const m of imgMatches) {
            const url = m[0].split("?")[0];
            if (!seen.has(url) && isPropertyPhoto(url)) {
              seen.add(url);
              photos.push(url);
            }
            if (photos.length >= 50) break;
          }
        }

        // 4. __NEXT_DATA__ deep extraction
        const nextMatch = html.match(
          /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/
        );
        if (nextMatch) {
          try {
            const nd = JSON.parse(nextMatch[1]);
            const deepSearch = (obj: any, depth = 0): void => {
              if (!obj || typeof obj !== "object" || depth > 12) return;
              // Extract guest count
              if (obj.personCapacity && !maxGuests)
                maxGuests = obj.personCapacity;
              if (obj.guestCount && !maxGuests) maxGuests = obj.guestCount;
              // Extract price
              if (!pricePerNight) {
                if (obj.priceString && typeof obj.priceString === "string") {
                  const pm = obj.priceString.match(/[\d,]+/);
                  if (pm) pricePerNight = pm[0].replace(/,/g, "");
                }
                if (obj.price && typeof obj.price === "number")
                  pricePerNight = String(obj.price);
              }
              // Extract photos from structured data — apply same isPropertyPhoto filter
              if (photos.length < 50 && Array.isArray(obj.photos)) {
                const seen = new Set<string>(photos.map(p => p.split("?")[0]));
                for (const p of obj.photos) {
                  const raw =
                    typeof p === "string"
                      ? p
                      : (p.url ?? p.baseUrl ?? p.imageUrl ?? p.src ?? "");
                  const url = raw.split("?")[0];
                  if (
                    url &&
                    url.includes("muscache.com") &&
                    !seen.has(url) &&
                    isPropertyPhoto(url)
                  ) {
                    seen.add(url);
                    photos.push(url);
                  }
                  if (photos.length >= 50) break;
                }
              }
              // Extract amenities
              if (!amenities.length && Array.isArray(obj.amenities)) {
                amenities = obj.amenities
                  .map((a: any) => a.title || a.name || a)
                  .filter((a: any) => typeof a === "string")
                  .slice(0, 20);
              }
              // Extract location
              if (
                !location &&
                obj.listingTitle &&
                typeof obj.listingTitle === "string"
              ) {
                const parts = obj.listingTitle.split(" in ");
                if (parts.length > 1) location = parts[parts.length - 1];
              }
              if (!location && obj.city && typeof obj.city === "string") {
                location = [obj.city, obj.state, obj.country]
                  .filter(Boolean)
                  .join(", ");
              }
              // Extract description
              if (!description && obj.htmlDescription?.htmlText)
                description = obj.htmlDescription.htmlText
                  .replace(/<[^>]+>/g, " ")
                  .trim();
              if (
                !description &&
                obj.description &&
                typeof obj.description === "string" &&
                obj.description.length > 50
              )
                description = obj.description;
              for (const v of Object.values(obj)) deepSearch(v, depth + 1);
            };
            deepSearch(nd);
          } catch {}
        }

        // 5. Fallbacks from title
        if (!location && title) {
          const parts = title.split(" in ");
          if (parts.length > 1) location = parts[parts.length - 1];
        }

        // Clean up description
        description = description
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&#x27;/g, "'")
          .trim();

        return {
          title: title || "Imported Listing",
          description,
          photos: [...new Set(photos)].slice(0, 50),
          pricePerNight,
          location,
          maxGuests,
          amenities,
        };
      }),

    create: protectedProcedure
      .input(
        z.object({
          title: z.string(),
          description: z.string().optional(),
          location: z.string(),
          pricePerNight: z.number().positive(),
          minimumBookingDays: z.number().int().min(1).max(365),
          maxGuests: z.number(),
          bedrooms: z.number().optional(),
          bathrooms: z.number().optional(),
          amenities: z.array(z.string()).optional(),
          houseRules: z.string().optional(),
          checkInTime: z.string().optional(),
          checkOutTime: z.string().optional(),
          compareAtPrice: z.number().optional(),
          weeklyDiscountPercent: z.number().min(0).max(100).optional(),
          monthlyDiscountPercent: z.number().min(0).max(100).optional(),
          photos: z.array(z.string()).max(50).optional(),
          latitude: z.number().optional(),
          longitude: z.number().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin") {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        const insertId = await db.insertStay({
          ...input,
          hostId: ctx.user.id,
          status: "draft",
          pricePerNight: String(input.pricePerNight),
          compareAtPrice: input.compareAtPrice
            ? String(input.compareAtPrice)
            : undefined,
          weeklyDiscountPercent: input.weeklyDiscountPercent
            ? String(input.weeklyDiscountPercent)
            : undefined,
          monthlyDiscountPercent: input.monthlyDiscountPercent
            ? String(input.monthlyDiscountPercent)
            : undefined,
          latitude: input.latitude != null ? String(input.latitude) : undefined,
          longitude:
            input.longitude != null ? String(input.longitude) : undefined,
        });
        // Notify admin of new listing for review
        sendAdminNotification({
          subject: `New Stay Listing — Review Required`,
          headline: "New Stay Listing Submitted",
          body: `<p>Host <strong>${ctx.user.name ?? ctx.user.email}</strong> submitted a new stay listing: <strong>${input.title}</strong>.</p><p>Location: ${input.location}</p>`,
          actionUrl: `${process.env.APP_URL ?? "https://affixworld.com"}/admin`,
          actionLabel: "Review in Admin Panel",
        }).catch(() => {});
        // Notify host with in-app notification
        await db.insertNotification({
          userId: ctx.user.id,
          type: "listing_review",
          title: "Listing Under Review",
          message: `Your listing "${input.title}" has been submitted for review. It will go live once approved.`,
          relatedId: insertId,
        });
        return { success: true, id: insertId };
      }),

    // ── Calendar Sync ──────────────────────────────────────────────────────

    getCalendarSyncs: protectedProcedure
      .input(z.object({ stayId: z.number() }))
      .query(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        return db.getCalendarSyncs(input.stayId);
      }),

    getCalendarExportUrl: protectedProcedure
      .input(z.object({ stayId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const stay = await db.getStayById(input.stayId);
        if (!stay || stay.hostId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        let token = (stay as any).calendarToken as string | null;
        if (!token) {
          token = generateCalendarToken(input.stayId);
          await db.setCalendarToken(input.stayId, token);
        }
        const appUrl = process.env.APP_URL ?? "http://localhost:3000";
        return { url: `${appUrl}/api/calendar/${input.stayId}/${token}.ics` };
      }),

    addCalendarSync: protectedProcedure
      .input(
        z.object({
          stayId: z.number(),
          platform: z.string(),
          icalUrl: z.string().url(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const stay = await db.getStayById(input.stayId);
        if (!stay || stay.hostId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        const id = await db.addCalendarSync(
          input.stayId,
          input.platform,
          input.icalUrl
        );
        return { success: true, id };
      }),

    removeCalendarSync: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await db.removeCalendarSync(input.id);
        return { success: true };
      }),

    syncCalendar: protectedProcedure
      .input(z.object({ stayId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const stay = await db.getStayById(input.stayId);
        if (!stay || stay.hostId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });

        const syncs = await db.getCalendarSyncs(input.stayId);
        let totalBlocked = 0;
        const errors: string[] = [];

        for (const sync of syncs) {
          try {
            const resp = await fetch(sync.icalUrl, {
              signal: AbortSignal.timeout(10000),
            });
            if (!resp.ok) {
              errors.push(`${sync.platform}: HTTP ${resp.status}`);
              continue;
            }
            const icalText = await resp.text();
            const ranges = parseICalFeed(icalText);

            // Expand date ranges into individual days
            const dates: Date[] = [];
            for (const range of ranges) {
              const cursor = new Date(range.start);
              while (cursor < range.end) {
                dates.push(new Date(cursor));
                cursor.setDate(cursor.getDate() + 1);
              }
            }
            await db.blockDatesForStay(input.stayId, dates);
            await db.markCalendarSynced(sync.id);
            totalBlocked += dates.length;
          } catch (e: any) {
            errors.push(`${sync.platform}: ${e.message ?? "fetch failed"}`);
          }
        }

        return { success: true, totalBlocked, errors };
      }),

    update: protectedProcedure
      .input(
        z.object({
          id: z.number(),
          title: z.string().optional(),
          description: z.string().optional(),
          location: z.string().optional(),
          pricePerNight: z.number().positive().optional(),
          minimumBookingDays: z.number().int().min(1).max(365).optional(),
          compareAtPrice: z.number().nullable().optional(),
          weeklyDiscountPercent: z
            .number()
            .min(0)
            .max(100)
            .nullable()
            .optional(),
          monthlyDiscountPercent: z
            .number()
            .min(0)
            .max(100)
            .nullable()
            .optional(),
          maxGuests: z.number().optional(),
          bedrooms: z.number().nullable().optional(),
          bathrooms: z.number().nullable().optional(),
          amenities: z.array(z.string()).optional(),
          photos: z.array(z.string()).max(50).optional(),
          status: z.enum(["draft", "active", "inactive"]).optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const stay = await db.getStayById(input.id);
        if (!stay || stay.hostId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        const { id, ...data } = input;
        await db.updateStay(id, data as any);
        const activated = await db.activateCompleteDraftListings();
        return { success: true, activated: activated.stays > 0 };
      }),

    deleteMyStay: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const stay = await db.getStayById(input.id);
        if (!stay || stay.hostId !== ctx.user.id)
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Not your listing",
          });
        await db.adminDeleteStay(input.id);
        return { success: true };
      }),

    getAvailabilityMonth: protectedProcedure
      .input(
        z.object({ stayId: z.number(), year: z.number(), month: z.number() })
      )
      .query(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const rows = await db.getAvailabilityForMonth(
          input.stayId,
          input.year,
          input.month
        );
        return rows.map((r: any) => ({
          date:
            r.date instanceof Date
              ? r.date.toISOString().split("T")[0]
              : String(r.date).split("T")[0],
          isAvailable: Boolean(r.isAvailable),
        }));
      }),

    setDateAvailability: protectedProcedure
      .input(
        z.object({
          stayId: z.number(),
          date: z.string(),
          isAvailable: z.boolean(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const stay = await db.getStayById(input.stayId);
        if (!stay || stay.hostId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        await db.setDateAvailability(
          input.stayId,
          input.date,
          input.isAvailable
        );
        return { success: true };
      }),

    setDateRangeAvailability: protectedProcedure
      .input(
        z.object({
          stayId: z.number(),
          startDate: z.string(),
          endDate: z.string(),
          isAvailable: z.boolean(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const stay = await db.getStayById(input.stayId);
        if (!stay || stay.hostId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        const start = new Date(input.startDate);
        const end = new Date(input.endDate);
        const promises = [];
        for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
          const dateStr = d.toISOString().split("T")[0];
          promises.push(
            db.setDateAvailability(input.stayId, dateStr, input.isAvailable)
          );
        }
        await Promise.all(promises);
        return { success: true, count: promises.length };
      }),

    getPriceOverridesMonth: protectedProcedure
      .input(
        z.object({ stayId: z.number(), year: z.number(), month: z.number() })
      )
      .query(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const stay = await db.getStayById(input.stayId);
        if (!stay || (ctx.user.role !== "admin" && stay.hostId !== ctx.user.id))
          throw new TRPCError({ code: "FORBIDDEN" });
        const rows = await db.getPriceOverridesForMonth(
          input.stayId,
          input.year,
          input.month
        );
        return rows.map((r: any) => ({
          date:
            r.date instanceof Date
              ? r.date.toISOString().split("T")[0]
              : String(r.date).split("T")[0],
          price: parseFloat(r.price),
        }));
      }),

    setDatePriceOverride: protectedProcedure
      .input(
        z.object({
          stayId: z.number(),
          date: z.string(),
          price: z.number().nullable(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const stay = await db.getStayById(input.stayId);
        if (!stay || stay.hostId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        await db.setDatePriceOverride(input.stayId, input.date, input.price);
        return { success: true };
      }),
  }),

  // RIDES PROCEDURES
  rides: router({
    list: publicProcedure
      .input(
        z.object({
          limit: z.number().default(20),
          offset: z.number().default(0),
        })
      )
      .query(async ({ input }) => {
        return (await db.getActiveRides(input.limit, input.offset)).map(row =>
          customerListing(row, "ride")
        );
      }),

    search: publicProcedure
      .input(
        z.object({
          make: z.string().optional(),
          model: z.string().optional(),
          minPrice: z.number().optional(),
          maxPrice: z.number().optional(),
          limit: z.number().default(20),
          offset: z.number().default(0),
        })
      )
      .query(async ({ input }) => {
        return (await db.searchRides(input)).map(row =>
          customerListing(row, "ride")
        );
      }),

    getById: publicProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        return customerListing(await db.getRideById(input.id), "ride");
      }),

    getHostRides: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "host" && ctx.user.role !== "admin") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      return (await db.getHostRides(ctx.user.id)).map(hostListing);
    }),

    update: protectedProcedure
      .input(
        z.object({
          id: z.number(),
          title: z.string().optional(),
          description: z.string().optional(),
          make: z.string().optional(),
          model: z.string().optional(),
          year: z.number().optional(),
          vehicleType: z.string().optional(),
          numberOfSeats: z.number().int().nullable().optional(),
          location: z.string().optional(),
          pricePerDay: z.number().positive().optional(),
          minimumBookingDays: z.number().int().min(1).max(365).optional(),
          compareAtPrice: z.number().nullable().optional(),
          weeklyDiscountPercent: z
            .number()
            .min(0)
            .max(100)
            .nullable()
            .optional(),
          monthlyDiscountPercent: z
            .number()
            .min(0)
            .max(100)
            .nullable()
            .optional(),
          withDriverAvailable: z.boolean().optional(),
          withDriverPrice: z.number().nullable().optional(),
          photos: z.array(z.string()).max(50).optional(),
          features: z.array(z.string()).optional(),
          status: z.enum(["draft", "active", "inactive"]).optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const ride = await db.getRideById(input.id);
        if (!ride || ride.hostId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        const {
          id,
          pricePerDay,
          compareAtPrice,
          weeklyDiscountPercent,
          monthlyDiscountPercent,
          withDriverPrice,
          ...rest
        } = input;
        await db.updateRide(id, {
          ...rest,
          ...(pricePerDay != null ? { pricePerDay: String(pricePerDay) } : {}),
          ...(compareAtPrice !== undefined
            ? {
                compareAtPrice:
                  compareAtPrice != null ? String(compareAtPrice) : null,
              }
            : {}),
          ...(weeklyDiscountPercent !== undefined
            ? {
                weeklyDiscountPercent:
                  weeklyDiscountPercent != null
                    ? String(weeklyDiscountPercent)
                    : null,
              }
            : {}),
          ...(monthlyDiscountPercent !== undefined
            ? {
                monthlyDiscountPercent:
                  monthlyDiscountPercent != null
                    ? String(monthlyDiscountPercent)
                    : null,
              }
            : {}),
          ...(withDriverPrice !== undefined
            ? {
                withDriverPrice:
                  withDriverPrice != null ? String(withDriverPrice) : null,
              }
            : {}),
        });
        const activated = await db.activateCompleteDraftListings();
        return { success: true, activated: activated.rides > 0 };
      }),

    deleteMyRide: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const ride = await db.getRideById(input.id);
        if (!ride || ride.hostId !== ctx.user.id)
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Not your listing",
          });
        await db.adminDeleteRide(input.id);
        return { success: true };
      }),

    create: protectedProcedure
      .input(
        z.object({
          title: z.string(),
          description: z.string().optional(),
          make: z.string().optional(),
          model: z.string().optional(),
          year: z.number().optional(),
          licensePlate: z.string().optional(),
          vehicleType: z.string().optional(),
          numberOfSeats: z.number().int().optional(),
          location: z.string().optional(),
          pricePerDay: z.number().positive(),
          minimumBookingDays: z.number().int().min(1).max(365),
          compareAtPrice: z.number().optional(),
          weeklyDiscountPercent: z.number().min(0).max(100).optional(),
          monthlyDiscountPercent: z.number().min(0).max(100).optional(),
          withDriverAvailable: z.boolean().optional(),
          withDriverPrice: z.number().optional(),
          features: z.array(z.string()).optional(),
          deliveryOptions: z.array(z.string()).optional(),
          pickupPoints: z.array(z.string()).optional(),
          photos: z.array(z.string()).max(50).optional(),
          latitude: z.number().optional(),
          longitude: z.number().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin") {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        const insertId = await db.insertRide({
          ...input,
          make: input.make ?? "Unknown",
          model: input.model ?? "Unknown",
          year: input.year ?? new Date().getFullYear(),
          hostId: ctx.user.id,
          status: "draft",
          pricePerDay: String(input.pricePerDay),
          compareAtPrice: input.compareAtPrice
            ? String(input.compareAtPrice)
            : undefined,
          weeklyDiscountPercent: input.weeklyDiscountPercent
            ? String(input.weeklyDiscountPercent)
            : undefined,
          monthlyDiscountPercent: input.monthlyDiscountPercent
            ? String(input.monthlyDiscountPercent)
            : undefined,
          withDriverAvailable: input.withDriverAvailable ?? false,
          withDriverPrice: input.withDriverPrice
            ? String(input.withDriverPrice)
            : undefined,
          latitude: input.latitude != null ? String(input.latitude) : undefined,
          longitude:
            input.longitude != null ? String(input.longitude) : undefined,
        } as any);
        return { success: true, id: insertId };
      }),
  }),

  // APPAREL PROCEDURES
  apparel: router({
    list: publicProcedure
      .input(
        z.object({
          limit: z.number().default(20),
          offset: z.number().default(0),
        })
      )
      .query(async ({ input }) => {
        const products = await db.getActiveApparelProducts(
          input.limit,
          input.offset
        );
        const setIds = (products as any[])
          .filter((p: any) => p.type === "set")
          .map((p: any) => p.id);
        const components = await db.getSetComponentsForProducts(setIds);
        return (products as any[]).map((p: any) =>
          p.type === "set" ? { ...p, components: components[p.id] ?? [] } : p
        );
      }),

    search: publicProcedure
      .input(
        z.object({
          category: z.string().optional(),
          gender: z.enum(["male", "female", "kids", "unisex"]).optional(),
          minPrice: z.number().optional(),
          maxPrice: z.number().optional(),
          limit: z.number().default(20),
          offset: z.number().default(0),
        })
      )
      .query(async ({ input }) => {
        const products = await db.searchApparelProducts(input);
        const setIds = (products as any[])
          .filter((p: any) => p.type === "set")
          .map((p: any) => p.id);
        const components = await db.getSetComponentsForProducts(setIds);
        return (products as any[]).map((p: any) =>
          p.type === "set" ? { ...p, components: components[p.id] ?? [] } : p
        );
      }),

    getById: publicProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        return db.getApparelProductById(input.id);
      }),

    getCategories: publicProcedure.query(async () => {
      return db.getApparelCategories();
    }),

    getVendorProducts: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      return db.getVendorApparelProducts(ctx.user.id);
    }),

    create: protectedProcedure
      .input(
        z.object({
          name: z.string(),
          description: z.string().optional(),
          category: z.string(),
          gender: z
            .enum(["male", "female", "kids", "unisex"])
            .default("unisex"),
          price: z.number(),
          photos: z.array(z.string()).optional(),
          sizes: z.array(z.string()).optional(),
          colors: z.array(z.string()).optional(),
          inventory: z.number().default(0),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin") {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        const insertId = await db.insertApparelProduct({
          ...input,
          vendorId: ctx.user.id,
          status: "draft",
          price: String(input.price),
        });
        return { success: true, id: insertId };
      }),

    // ── Collections (public) ──────────────────────────────────────────────────
    listCollections: publicProcedure.query(async () => {
      return db.getActiveCollections();
    }),

    getCollectionById: publicProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        const collection = await db.getCollectionById(input.id);
        if (!collection) throw new TRPCError({ code: "NOT_FOUND" });
        const products = await db.getProductsByCollection(input.id);
        // Attach components to each set product
        const productsWithComponents = await Promise.all(
          (products as any[]).map(async (p: any) => {
            if (p.type === "set") {
              return { ...p, components: await db.getSetComponents(p.id) };
            }
            return { ...p, components: [] };
          })
        );
        return { ...collection, products: productsWithComponents };
      }),

    getProductComponents: publicProcedure
      .input(z.object({ productId: z.number() }))
      .query(async ({ input }) => {
        return db.getSetComponents(input.productId);
      }),
  }),

  // BOOKINGS PROCEDURES
  bookings: router({
    getClientBookings: protectedProcedure.query(async ({ ctx }) => {
      const rawBookings = await db.getClientBookings(ctx.user.id);
      return Promise.all(
        rawBookings.map(async (b: any) => {
          let listingTitle: string | null = null;
          let listingPhotos: string[] = [];
          let listingDescription: string | null = null;
          let listingAmenities: string[] = [];
          try {
            if (b.stayId) {
              const stay = await db.getStayById(b.stayId);
              if (stay) {
                listingTitle = (stay as any).title ?? null;
                const photos = (stay as any).photos;
                listingPhotos = Array.isArray(photos)
                  ? photos
                  : typeof photos === "string"
                    ? (() => {
                        try {
                          return JSON.parse(photos);
                        } catch {
                          return [];
                        }
                      })()
                    : [];
                listingDescription = (stay as any).description ?? null;
                const amenities = (stay as any).amenities;
                listingAmenities = Array.isArray(amenities)
                  ? amenities
                  : typeof amenities === "string"
                    ? (() => {
                        try {
                          return JSON.parse(amenities);
                        } catch {
                          return [];
                        }
                      })()
                    : [];
              }
            } else if (b.rideId) {
              const ride = await db.getRideById(b.rideId);
              if (ride) {
                listingTitle = (ride as any).title ?? null;
                const photos = (ride as any).photos;
                listingPhotos = Array.isArray(photos)
                  ? photos
                  : typeof photos === "string"
                    ? (() => {
                        try {
                          return JSON.parse(photos);
                        } catch {
                          return [];
                        }
                      })()
                    : [];
                listingDescription = (ride as any).description ?? null;
                const features = (ride as any).features;
                listingAmenities = Array.isArray(features)
                  ? features
                  : typeof features === "string"
                    ? (() => {
                        try {
                          return JSON.parse(features);
                        } catch {
                          return [];
                        }
                      })()
                    : [];
              }
            }
          } catch {}
          return {
            ...customerBooking(b),
            listingTitle,
            listingPhotos,
            listingDescription,
            listingAmenities,
          };
        })
      );
    }),

    getHostBookings: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "host" && ctx.user.role !== "admin") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      return (await db.getHostBookings(ctx.user.id)).map(hostBooking);
    }),

    getById: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input, ctx }) => {
        const booking = await db.getBookingById(input.id);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
        if (ctx.user.role === "admin") return booking;
        if (booking.clientId === ctx.user.id) return customerBooking(booking);
        if (booking.hostId === ctx.user.id) return hostBooking(booking);
        throw new TRPCError({ code: "FORBIDDEN" });
      }),

    getClientDetails: protectedProcedure
      .input(z.object({ clientId: z.number() }))
      .query(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        if (ctx.user.role !== "admin") {
          const bookings = await db.getHostBookings(ctx.user.id);
          if (
            !bookings.some(
              (b: { clientId: number }) => b.clientId === input.clientId
            )
          )
            throw new TRPCError({ code: "FORBIDDEN" });
        }
        return db.getClientProfile(input.clientId);
      }),

    getHostResponseStats: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "host" && ctx.user.role !== "admin")
        throw new TRPCError({ code: "FORBIDDEN" });
      return db.getHostResponseStats(ctx.user.id);
    }),

    createStayRequest: protectedProcedure
      .input(
        z.object({
          stayId: z.number(),
          startDate: z.string(),
          endDate: z.string(),
          numberOfGuests: z.number().int().positive(),
          estimatedCheckInTime: z.string().optional(),
          clientNotes: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const stay = await db.getStayById(input.stayId);
        if (!stay)
          throw new TRPCError({ code: "NOT_FOUND", message: "Stay not found" });
        if (input.numberOfGuests > stay.maxGuests)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Guest count exceeds this stay’s capacity.",
          });
        let days: number;
        try {
          days = requireMinimumDays(
            input.startDate,
            input.endDate,
            stay.minimumBookingDays ?? 1
          );
        } catch (error) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: (error as Error).message,
          });
        }
        if (!(await db.isListingAvailableForDates("stay", input.stayId, input.startDate, input.endDate)))
          throw new TRPCError({ code: "CONFLICT", message: "This stay is unavailable for the selected dates. Please choose different dates." });
        const pricePerNight = parseFloat(String(stay.pricePerNight));
        const { basePrice, clientFee, hostFee, platformMarkup, totalPrice } =
          bookingPricing(
            pricePerNight,
            stay.platformMarkup ?? 0,
            days,
            0,
            durationDiscount(
              days,
              stay.weeklyDiscountPercent,
              stay.monthlyDiscountPercent
            )
          );

        const bookingId = await db.insertBooking({
          clientId: ctx.user.id,
          hostId: stay.hostId,
          stayId: input.stayId,
          type: "stay",
          startDate: new Date(input.startDate),
          endDate: new Date(input.endDate),
          numberOfGuests: input.numberOfGuests,
          estimatedCheckInTime: input.estimatedCheckInTime,
          clientNotes: input.clientNotes,
          basePrice: String(basePrice),
          platformMarkup: String(platformMarkup),
          clientFee: String(clientFee),
          hostFee: String(hostFee),
          pricingModel: "net_rate",
          totalPrice: String(totalPrice),
          status: "pending_host_approval",
        } as any);

        // Notify host
        await db.insertNotification({
          userId: stay.hostId,
          type: "booking_request",
          title: "New Stay Request",
          message: `You have a new stay booking request for "${stay.title}".`,
          relatedId: bookingId,
        });

        // Emails (non-critical)
        const [host, guest] = await Promise.all([
          db.getUserById(stay.hostId),
          Promise.resolve(ctx.user),
        ]);
        const fmtDate = (d: string) =>
          new Date(d).toLocaleDateString("en-KE", {
            day: "numeric",
            month: "short",
            year: "numeric",
          });
        sendBookingRequestConfirmation({
          toEmail: guest.email ?? "",
          toName: guest.name ?? "",
          bookingId,
          type: "stay",
          title: String(stay.title),
          startDate: fmtDate(input.startDate),
          endDate: fmtDate(input.endDate),
          totalPrice,
        }).catch(() => {});
        if (host?.email)
          sendBookingRequestToHost({
            toEmail: host.email,
            toName: host.name ?? "",
            bookingId,
            type: "stay",
            title: String(stay.title),
            guestName: guest.name ?? "",
            startDate: fmtDate(input.startDate),
            endDate: fmtDate(input.endDate),
            totalPrice,
            basePrice,
            hostFee,
          }).catch(() => {});
        sendAdminNotification({
          subject: `New Stay Booking Request #${bookingId}`,
          headline: "New Booking Request",
          body: `<p><strong>${guest.name}</strong> requested "${stay.title}" from ${fmtDate(input.startDate)} to ${fmtDate(input.endDate)}. Total: KSh ${totalPrice.toLocaleString()}.</p>`,
          actionUrl: `${ENV.appUrl}/admin`,
        }).catch(() => {});

        return { success: true, bookingId };
      }),

    createRideRequest: protectedProcedure
      .input(
        z.object({
          rideId: z.number(),
          startDate: z.string(),
          endDate: z.string(),
          pickupPoint: z.string(),
          withDriver: z.boolean().optional(),
          deliveryOption: z.string().optional(),
          clientNotes: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const ride = await db.getRideById(input.rideId);
        if (!ride)
          throw new TRPCError({ code: "NOT_FOUND", message: "Ride not found" });
        let days: number;
        try {
          days = requireMinimumDays(
            input.startDate,
            input.endDate,
            ride.minimumBookingDays ?? 1
          );
        } catch (error) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: (error as Error).message,
          });
        }
        if (!(await db.isListingAvailableForDates("ride", input.rideId, input.startDate, input.endDate)))
          throw new TRPCError({ code: "CONFLICT", message: "This ride is unavailable for the selected dates. Please choose different dates." });
        if (input.withDriver && !ride.withDriverAvailable)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Driver option unavailable",
          });
        const pricePerDay = parseFloat(String(ride.pricePerDay));
        const { basePrice, clientFee, hostFee, platformMarkup, totalPrice } =
          bookingPricing(
            pricePerDay,
            ride.platformMarkup ?? 0,
            days,
            input.withDriver ? Number(ride.withDriverPrice || 0) : 0,
            durationDiscount(
              days,
              ride.weeklyDiscountPercent,
              ride.monthlyDiscountPercent
            )
          );

        const bookingId = await db.insertBooking({
          clientId: ctx.user.id,
          hostId: ride.hostId,
          rideId: input.rideId,
          type: "ride",
          startDate: new Date(input.startDate),
          endDate: new Date(input.endDate),
          pickupPoint: input.pickupPoint,
          deliveryOption: input.deliveryOption,
          clientNotes: input.clientNotes,
          basePrice: String(basePrice),
          platformMarkup: String(platformMarkup),
          clientFee: String(clientFee),
          hostFee: String(hostFee),
          pricingModel: "net_rate",
          totalPrice: String(totalPrice),
          status: "pending_host_approval",
        } as any);

        // Notify host
        await db.insertNotification({
          userId: ride.hostId,
          type: "booking_request",
          title: "New Ride Request",
          message: `You have a new ride booking request for your ${ride.year} ${ride.make} ${ride.model}.`,
          relatedId: bookingId,
        });

        // Emails (non-critical)
        const rideTitle = `${ride.year} ${ride.make} ${ride.model}`;
        const [rideHost, rideGuest] = await Promise.all([
          db.getUserById(ride.hostId),
          Promise.resolve(ctx.user),
        ]);
        const fmtD = (d: string) =>
          new Date(d).toLocaleDateString("en-KE", {
            day: "numeric",
            month: "short",
            year: "numeric",
          });
        sendBookingRequestConfirmation({
          toEmail: rideGuest.email ?? "",
          toName: rideGuest.name ?? "",
          bookingId,
          type: "ride",
          title: rideTitle,
          startDate: fmtD(input.startDate),
          endDate: fmtD(input.endDate),
          totalPrice,
        }).catch(() => {});
        if (rideHost?.email)
          sendBookingRequestToHost({
            toEmail: rideHost.email,
            toName: rideHost.name ?? "",
            bookingId,
            type: "ride",
            title: rideTitle,
            guestName: rideGuest.name ?? "",
            startDate: fmtD(input.startDate),
            endDate: fmtD(input.endDate),
            totalPrice,
            basePrice,
            hostFee,
          }).catch(() => {});
        sendAdminNotification({
          subject: `New Ride Booking Request #${bookingId}`,
          headline: "New Booking Request",
          body: `<p><strong>${rideGuest.name}</strong> requested "${rideTitle}" from ${fmtD(input.startDate)} to ${fmtD(input.endDate)}. Total: KSh ${totalPrice.toLocaleString()}.</p>`,
          actionUrl: `${ENV.appUrl}/admin`,
        }).catch(() => {});

        return { success: true, bookingId };
      }),

    approveBooking: protectedProcedure
      .input(z.object({ bookingId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const booking = await db.getBookingById(input.bookingId);
        if (!booking)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Booking not found",
          });
        if (booking.hostId !== ctx.user.id && ctx.user.role !== "admin") {
          throw new TRPCError({ code: "FORBIDDEN" });
        }

        await db.updateBookingStatus(input.bookingId, "awaiting_payment", {
          respondedAt: new Date(),
        } as any);
        ensureBookingInvoice(
          input.bookingId,
          parseFloat(String(booking.totalPrice))
        ).catch(() => {});

        // Notify client
        await db.insertNotification({
          userId: booking.clientId,
          type: "booking_approved",
          title: "Booking Approved",
          message:
            "Your booking has been approved. Please complete payment to confirm.",
          relatedId: input.bookingId,
        });

        // Email guest
        const approvedGuest = await db.getUserById(booking.clientId);
        if (approvedGuest?.email) {
          const bType = (booking.stayId ? "stay" : "ride") as "stay" | "ride";
          const bTitle = booking.stayId
            ? String(
                (await db.getStayById(booking.stayId as number))?.title ?? ""
              )
            : (() => {
                const r = booking.rideId ? null : null;
                return "Ride Booking";
              })();
          sendBookingApproved({
            toEmail: approvedGuest.email,
            toName: approvedGuest.name ?? "",
            bookingId: input.bookingId,
            type: bType,
            title: bTitle,
            startDate: new Date(booking.startDate as any).toLocaleDateString(
              "en-KE"
            ),
            endDate: new Date(booking.endDate as any).toLocaleDateString(
              "en-KE"
            ),
            totalPrice: parseFloat(String(booking.totalPrice)),
          }).catch(() => {});
        }

        return { success: true };
      }),

    declineBooking: protectedProcedure
      .input(z.object({ bookingId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const booking = await db.getBookingById(input.bookingId);
        if (!booking)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Booking not found",
          });
        if (booking.hostId !== ctx.user.id && ctx.user.role !== "admin") {
          throw new TRPCError({ code: "FORBIDDEN" });
        }

        await db.updateBookingStatus(input.bookingId, "host_declined", {
          respondedAt: new Date(),
        } as any);

        // Notify client
        await db.insertNotification({
          userId: booking.clientId,
          type: "booking_declined",
          title: "Booking Declined",
          message:
            "Unfortunately, your booking request has been declined by the host.",
          relatedId: input.bookingId,
        });

        // Email guest
        const declinedGuest = await db.getUserById(booking.clientId);
        if (declinedGuest?.email) {
          const dType = (booking.stayId ? "stay" : "ride") as "stay" | "ride";
          sendBookingDeclined({
            toEmail: declinedGuest.email,
            toName: declinedGuest.name ?? "",
            bookingId: input.bookingId,
            type: dType,
            title:
              dType === "stay"
                ? String(
                    (await db.getStayById(booking.stayId as number))?.title ??
                      "Booking"
                  )
                : "Ride Booking",
          }).catch(() => {});
        }

        return { success: true };
      }),

    cancelBooking: protectedProcedure
      .input(z.object({ bookingId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const booking = await db.getBookingById(input.bookingId);
        if (!booking)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Booking not found",
          });

        const isClient = booking.clientId === ctx.user.id;
        const isHost = booking.hostId === ctx.user.id;
        const isAdmin = ctx.user.role === "admin";

        if (!isClient && !isHost && !isAdmin) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }

        const cancellableStatuses = [
          "pending_host_approval",
          "awaiting_payment",
        ];
        if (!cancellableStatuses.includes(booking.status ?? "")) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "This booking cannot be cancelled at its current status.",
          });
        }

        await db.updateBookingStatus(input.bookingId, "cancelled");

        // Notify the other party
        const notifyUserId = isClient ? booking.hostId : booking.clientId;
        await db.insertNotification({
          userId: notifyUserId,
          type: "booking_cancelled",
          title: "Booking Cancelled",
          message: "A booking has been cancelled.",
          relatedId: input.bookingId,
        });

        return { success: true };
      }),

    confirmCheckin: protectedProcedure
      .input(z.object({ bookingId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const booking = await db.getBookingById(input.bookingId);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
        if (booking.clientId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        if (booking.status !== "confirmed")
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Booking must be confirmed before check-in",
          });
        await db.confirmCheckinForBooking(input.bookingId);
        // Notify host
        await db.insertNotification({
          userId: booking.hostId,
          type: "client_checked_in",
          title: "Client Confirmed Check-in",
          message:
            "Your guest has confirmed check-in. Funds will be released to your wallet in 30 minutes, then withdrawable after 24 hours.",
          relatedId: input.bookingId,
        });
        const total = parseFloat(String(booking.totalPrice ?? 0));
        const paid = parseFloat(String(booking.amountPaid ?? 0));
        const balance = Math.round((total - paid) * 100) / 100;
        if (balance > 0) {
          const [invoiceToken, listing] = await Promise.all([
            ensureBookingInvoice(input.bookingId, total, {
              amountPaid: paid,
              status: booking.paymentStatus ?? undefined,
            }).catch(() => null),
            booking.type === "stay"
              ? db.getStayById(booking.stayId!)
              : db.getRideById(booking.rideId!),
          ]);
          await sendCheckinBalanceReminder({
            toEmail: ctx.user.email ?? "",
            toName: ctx.user.name ?? "there",
            bookingId: input.bookingId,
            listingTitle: listing?.title ?? `Booking #${input.bookingId}`,
            balance,
            invoiceUrl: invoiceToken
              ? invoiceUrlForToken(invoiceToken)
              : undefined,
          }).catch(() => {});
        }
        return { success: true };
      }),

    raiseDispute: protectedProcedure
      .input(z.object({ bookingId: z.number(), reason: z.string().min(10) }))
      .mutation(async ({ input, ctx }) => {
        const booking = await db.getBookingById(input.bookingId);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
        if (booking.clientId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        if (booking.status !== "checked_in")
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Check-in must be confirmed first",
          });
        // Check 30-minute dispute window
        const escrow = await db.getBookingEscrow(input.bookingId);
        if (!escrow || !escrow.confirmationTime)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "No escrow found",
          });
        const msSince =
          Date.now() - new Date(escrow.confirmationTime).getTime();
        if (msSince > 30 * 60 * 1000)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "30-minute dispute window has expired",
          });
        await db.raiseDisputeForBooking(input.bookingId, input.reason);
        // Notify admin
        const admin = await db.getAdminUser();
        if (admin)
          await db.insertNotification({
            userId: admin.id,
            type: "dispute_raised",
            title: "Dispute Raised",
            message: `Dispute on booking #${input.bookingId}: ${input.reason}`,
            relatedId: input.bookingId,
          });
        return { success: true };
      }),

    processEscrowRelease: protectedProcedure.mutation(async ({ ctx }) => {
      const released = await db.processEligibleEscrow();
      return { released };
    }),
  }),

  // ORDERS PROCEDURES
  orders: router({
    getClientOrders: protectedProcedure.query(async ({ ctx }) => {
      return db.getClientOrders(ctx.user.id);
    }),

    getById: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input, ctx }) => {
        const order = await db.getOrderById(input.id);
        if (!order) throw new TRPCError({ code: "NOT_FOUND" });
        if (order.clientId !== ctx.user.id && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        return order;
      }),

    getItems: protectedProcedure
      .input(z.object({ orderId: z.number() }))
      .query(async ({ input, ctx }) => {
        const order = await db.getOrderById(input.orderId);
        if (!order) throw new TRPCError({ code: "NOT_FOUND" });
        if (order.clientId !== ctx.user.id && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        return db.getOrderItems(input.orderId);
      }),

    create: protectedProcedure
      .input(
        z.object({
          items: z.array(
            z.object({
              productId: z.number(),
              quantity: z.number().int().min(1).max(100),
              size: z.string().optional(),
              color: z.string().optional(),
              customMeasurements: z.string().optional(),
              notes: z.string().optional(),
            })
          ),
          shippingAddress: z.string(),
          shippingMethod: z.string(),
          shippingCost: z.number().nonnegative().default(0),
          waivedShippingCost: z.number().optional(),
          contactPhone: z.string().optional(),
          contactEmail: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        // Fetch each product to verify price
        const products = await Promise.all(
          input.items.map(item => db.getApparelProductById(item.productId))
        );

        // Verify all products exist
        for (let i = 0; i < products.length; i++) {
          if (!products[i]) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: `Product ${input.items[i].productId} not found`,
            });
          }
        }

        // Calculate subtotal using DISCOUNTED prices (matching what customer saw in cart)
        const subtotal = input.items.reduce((sum, item, idx) => {
          const product = products[idx]!;
          const basePrice = parseFloat(String(product.price));
          const discPct = product.discountPercent
            ? parseFloat(String(product.discountPercent))
            : 0;
          const finalPrice =
            discPct > 0 ? basePrice * (1 - discPct / 100) : basePrice;
          return sum + finalPrice * item.quantity;
        }, 0);
        const total = subtotal + input.shippingCost;

        const orderNumber = "AFX-" + Date.now();

        const orderId = await db.insertOrder({
          clientId: ctx.user.id,
          orderNumber,
          subtotal: String(subtotal),
          shippingCost: String(input.shippingCost),
          total: String(total),
          shippingAddress: input.shippingAddress,
          shippingMethod: input.shippingMethod,
          status: "awaiting_payment",
          contactPhone: input.contactPhone,
          contactEmail: input.contactEmail,
        });
        const orderInvoiceToken = await ensureOrderInvoice(
          orderId,
          total
        ).catch(() => null);

        // Deduplicate input items — merge quantities for same productId+size+color
        const deduped = new Map<
          string,
          (typeof input.items)[0] & { idx: number }
        >();
        input.items.forEach((item, idx) => {
          const key = `${item.productId}|${item.size ?? ""}|${item.color ?? ""}`;
          if (deduped.has(key)) {
            deduped.get(key)!.quantity += item.quantity;
          } else {
            deduped.set(key, { ...item, idx });
          }
        });
        const uniqueItems = Array.from(deduped.values());

        // Insert order items with historical snapshots
        await Promise.all(
          uniqueItems.map(item => {
            const idx = item.idx;
            const product = products[idx]!;
            const unitPrice = parseFloat(String(product.price));
            const discPct = product.discountPercent
              ? parseFloat(String(product.discountPercent))
              : 0;
            const finalPrice =
              discPct > 0 ? unitPrice * (1 - discPct / 100) : unitPrice;
            const prodCost = product.productionCost
              ? parseFloat(String(product.productionCost))
              : 0;
            const profitPerUnit = finalPrice - prodCost;
            return db.insertOrderItem({
              orderId,
              productId: item.productId,
              quantity: item.quantity,
              size: item.size,
              color: item.color,
              customMeasurements: item.customMeasurements,
              notes: item.notes,
              pricePerUnit: String(finalPrice.toFixed(2)),
              discountPercent: discPct > 0 ? String(discPct) : undefined,
              productionCostSnapshot:
                prodCost > 0 ? String(prodCost.toFixed(2)) : undefined,
              profitSnapshot: String(
                (profitPerUnit * item.quantity).toFixed(2)
              ),
            } as any);
          })
        );
        // Deduct inventory for each ordered product (handles sets automatically)
        for (const item of input.items) {
          db.deductProductInventory(item.productId, item.quantity).catch(
            () => {}
          );
        }

        // Log waived shipping as a Shipping expense so analytics stays accurate
        if (input.waivedShippingCost && input.waivedShippingCost > 0) {
          const today = new Date().toISOString().slice(0, 10);
          db.insertCompanyExpense({
            category: "Shipping",
            description: `Free shipping on order ${orderNumber} (${input.shippingMethod})`,
            amount: input.waivedShippingCost,
            date: today,
          }).catch(() => {});
        }

        // Send payment link email (non-critical)
        try {
          const checkoutUrl = `${ENV.appUrl}/checkout?orderId=${orderId}`;
          await sendOrderPaymentLink({
            toEmail: ctx.user.email ?? "",
            toName: ctx.user.name ?? "Customer",
            orderNumber,
            orderId,
            items: input.items.map((item, idx) => ({
              name: products[idx]!.name,
              quantity: item.quantity,
              size: item.size,
              color: item.color,
              price: parseFloat(String(products[idx]!.price)),
            })),
            subtotal,
            shippingCost: input.shippingCost,
            total,
            shippingMethod: input.shippingMethod,
            shippingAddress: input.shippingAddress,
            checkoutUrl,
            invoiceUrl: orderInvoiceToken
              ? invoiceUrlForToken(orderInvoiceToken)
              : undefined,
          });
        } catch {
          // Non-critical
        }

        return { success: true, orderId };
      }),

    cancelOrder: protectedProcedure
      .input(z.object({ orderId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const order = await db.getOrderById(input.orderId);
        if (!order)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Order not found",
          });
        if (order.clientId !== ctx.user.id && ctx.user.role !== "admin") {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        await db.updateOrderStatus(input.orderId, "cancelled");
        return { success: true };
      }),
  }),

  // USER PROCEDURES
  upload: router({
    image: protectedProcedure
      .input(
        z.object({
          base64: z.string(), // full-size (1600px) data URI
          filename: z.string(),
          medium: z.string().optional(), // 800px data URI (pre-generated by client)
          thumb: z.string().optional(), // 300px data URI (pre-generated by client)
        })
      )
      .mutation(async ({ input }) => {
        const { writeFileSync, mkdirSync } = await import("fs");
        const { join } = await import("path");
        const { randomUUID } = await import("crypto");

        const parseDataUri = (dataUri: string) => {
          const m = dataUri.match(/^data:([^;]+);base64,(.+)$/);
          if (!m) return null;
          return Buffer.from(m[2], "base64");
        };

        const fullBuf = parseDataUri(input.base64);
        if (!fullBuf)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Invalid image data",
          });
        if (fullBuf.length > 28 * 1024 * 1024) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Image too large (max 20MB)",
          });
        }

        const uuid = randomUUID().replace(/-/g, "").slice(0, 12);
        // Express serves static files from nodeapp/dist/public/ in production.
        // In dev, vite serves client/public/ as the root.
        const uploadDir =
          process.env.NODE_ENV === "production"
            ? join(process.cwd(), "dist", "public", "uploads")
            : join(process.cwd(), "client", "public", "uploads");
        mkdirSync(uploadDir, { recursive: true });

        // Determine extension from original filename
        const isHeic = /\.(heic|heif)$/i.test(input.filename);

        // If client sent pre-generated variants (common types), just save them all.
        // For HEIC, client can't generate variants — use sharp on server if available.
        let fullUrl: string;
        let mediumUrl: string;
        let thumbUrl: string;

        if (input.medium && input.thumb) {
          // Client generated all three variants — save each
          const saveBuf = (buf: Buffer | null, suffix: string) => {
            if (!buf) return null;
            const fname = `${uuid}_${suffix}.jpg`;
            writeFileSync(join(uploadDir, fname), buf);
            return `/uploads/${fname}`;
          };
          fullUrl = saveBuf(fullBuf, "lg")!;
          mediumUrl = saveBuf(parseDataUri(input.medium), "md") ?? fullUrl;
          thumbUrl = saveBuf(parseDataUri(input.thumb), "sm") ?? fullUrl;
        } else {
          // HEIC or other non-canvas formats: try sharp for conversion + resize
          let sharpMod: any = null;
          try {
            sharpMod = (await import("sharp")).default;
          } catch {}

          if (sharpMod) {
            const base = sharpMod(fullBuf).rotate();
            const saveVariant = async (width: number, suffix: string) => {
              const out = await base
                .clone()
                .resize(width, null, {
                  withoutEnlargement: true,
                  fit: "inside",
                })
                .jpeg({ quality: 82 })
                .toBuffer();
              const fname = `${uuid}_${suffix}.jpg`;
              writeFileSync(join(uploadDir, fname), out);
              return `/uploads/${fname}`;
            };
            [thumbUrl, mediumUrl, fullUrl] = await Promise.all([
              saveVariant(300, "sm"),
              saveVariant(800, "md"),
              saveVariant(1600, "lg"),
            ]);
          } else {
            // No sharp available — save as-is (single version)
            const ext = isHeic ? "heic" : "jpg";
            const fname = `${uuid}_lg.${ext}`;
            writeFileSync(join(uploadDir, fname), fullBuf);
            fullUrl = mediumUrl = thumbUrl = `/uploads/${fname}`;
          }
        }

        return { url: fullUrl, thumb: thumbUrl, medium: mediumUrl };
      }),

    // Generic file upload for broadcast media (video, audio, documents)
    file: protectedProcedure
      .input(
        z.object({
          base64: z.string(),
          filename: z.string(),
          mimeType: z.string(),
        })
      )
      .mutation(async ({ input }) => {
        if (input.base64.length > 50 * 1024 * 1024)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "File too large (max 35MB)",
          });
        const { writeFileSync, mkdirSync } = await import("fs");
        const { join, extname } = await import("path");
        const { randomUUID } = await import("crypto");
        const uploadDir =
          process.env.NODE_ENV === "production"
            ? join(process.cwd(), "dist", "public", "uploads")
            : join(process.cwd(), "..", "client", "public", "uploads");
        try {
          mkdirSync(uploadDir, { recursive: true });
        } catch {}
        const m = input.base64.match(/^data:[^;]+;base64,(.+)$/);
        if (!m)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Invalid file data",
          });
        const buf = Buffer.from(m[1], "base64");
        const ext = extname(input.filename) || ".bin";
        const uuid = randomUUID().replace(/-/g, "").slice(0, 12);
        const fname = `${uuid}_media${ext}`;
        writeFileSync(join(uploadDir, fname), buf);
        const appUrl = process.env.APP_URL ?? "https://affixworld.com";
        return { url: `${appUrl}/uploads/${fname}`, filename: fname };
      }),
  }),

  user: router({
    getProfile: protectedProcedure.query(async ({ ctx }) => {
      return safeUser(await db.getUserById(ctx.user.id));
    }),

    updateProfile: protectedProcedure
      .input(
        z.object({
          name: z.string().optional(),
          email: z.string().email().optional(),
          phone: z.string().optional(),
          bio: z.string().optional(),
          profileImage: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const update = { ...input };
        if (input.phone?.trim()) {
          try { update.phone = normalizePhoneE164(input.phone); }
          catch (error) { throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "Invalid phone number" }); }
        }
        await db.updateUserProfile(ctx.user.id, update);
        return { success: true };
      }),

    getNotifications: protectedProcedure.query(async ({ ctx }) => {
      return db.getUserNotifications(ctx.user.id);
    }),

    getUnreadCount: protectedProcedure.query(async ({ ctx }) => {
      const notifs = await db.getUserNotifications(ctx.user.id);
      return { count: (notifs as any[]).filter((n: any) => !n.isRead).length };
    }),

    markNotificationRead: protectedProcedure
      .input(z.object({ notificationId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const dbConn = await db.getDb();
        if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const { notifications } = await import("../drizzle/schema");
        const { eq, and } = await import("drizzle-orm");
        await dbConn
          .update(notifications)
          .set({ isRead: true })
          .where(
            and(
              eq(notifications.id, input.notificationId),
              eq(notifications.userId, ctx.user.id)
            )
          );
        return { success: true };
      }),

    markAllNotificationsRead: protectedProcedure.mutation(async ({ ctx }) => {
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const { notifications } = await import("../drizzle/schema");
      const { eq } = await import("drizzle-orm");
      await dbConn
        .update(notifications)
        .set({ isRead: true })
        .where(eq(notifications.userId, ctx.user.id));
      return { success: true };
    }),

    changePassword: protectedProcedure
      .input(
        z.object({
          currentPassword: z.string().min(1),
          newPassword: z.string().min(6),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const user = await db.getUserById(ctx.user.id);
        if (!user?.passwordHash)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "No password set on this account",
          });
        const valid = await bcrypt.compare(
          input.currentPassword,
          user.passwordHash
        );
        if (!valid)
          throw new TRPCError({
            code: "UNAUTHORIZED",
            message: "Current password is incorrect",
          });
        const hash = await bcrypt.hash(input.newPassword, 10);
        const dbConn = await db.getDb();
        if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const { users: usersTable } = await import("../drizzle/schema");
        const { eq } = await import("drizzle-orm");
        await dbConn
          .update(usersTable)
          .set({ passwordHash: hash })
          .where(eq(usersTable.id, ctx.user.id));
        return { success: true };
      }),

    becomeHost: protectedProcedure.mutation(async ({ ctx }) => {
      if (ctx.user.role === "admin") {
        await db.upsertHostProfile(ctx.user.id, {});
      } else {
        await db.upgradeUserToHost(ctx.user.id);
      }
      sendHostWelcomeEmail({
        toEmail: ctx.user.email ?? "",
        toName: ctx.user.name ?? "Host",
      }).catch(() => {});
      sendAdminNotification({
        subject: `New Host — ${ctx.user.name}`,
        headline: "New Host Joined",
        body: `<p><strong>${ctx.user.name}</strong> (${ctx.user.email}) just became a host.</p>`,
        actionUrl: `${ENV.appUrl}/admin`,
        actionLabel: "View in Admin",
      }).catch(() => {});
      return { success: true };
    }),
  }),

  // HOST PROFILE PROCEDURES
  hostProfile: router({
    get: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "host" && ctx.user.role !== "admin") {
        throw new TRPCError({ code: "FORBIDDEN" });
      }
      return db.getHostProfile(ctx.user.id);
    }),

    update: protectedProcedure
      .input(
        z.object({
          businessName: z.string().optional(),
          businessDescription: z.string().optional(),
          bankAccount: z.string().optional(),
          bankRoutingNumber: z.string().optional(),
          bankName: z.string().optional(),
          accountName: z.string().optional(),
          mpesaPhone: z.string().optional(),
          preferredPayoutMethod: z.enum(["bank", "mpesa"]).optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin") {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        await db.upsertHostProfile(ctx.user.id, input);
        return { success: true };
      }),

    getWallet: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "host" && ctx.user.role !== "admin")
        throw new TRPCError({ code: "FORBIDDEN" });
      await db.processEligibleEscrow(); // lazy release
      return db.getHostWalletSummary(ctx.user.id);
    }),

    getEscrowHistory: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "host" && ctx.user.role !== "admin")
        throw new TRPCError({ code: "FORBIDDEN" });
      return db.getHostEscrowHistory(ctx.user.id);
    }),

    getHeldEscrowDetails: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "host" && ctx.user.role !== "admin")
        throw new TRPCError({ code: "FORBIDDEN" });
      return db.getHeldEscrowForHost(ctx.user.id);
    }),

    getEarningsAnalytics: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "host" && ctx.user.role !== "admin")
        throw new TRPCError({ code: "FORBIDDEN" });
      return db.getEarningsAnalytics(ctx.user.id);
    }),

    requestWithdrawal: protectedProcedure
      .input(
        z.object({
          amount: z.number().positive(),
          method: z.enum(["bank", "mpesa"]),
          bankName: z.string().optional(),
          accountName: z.string().optional(),
          accountNumber: z.string().optional(),
          mpesaPhone: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const wallet = await db.getHostWalletSummary(ctx.user.id);
        if (input.amount > wallet.withdrawableBalance)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Insufficient withdrawable balance. Funds released in the last 24 hours are not yet withdrawable.",
          });
        if (input.amount < 500)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Minimum withdrawal is KSh 500",
          });

        const accountDetails =
          input.method === "bank"
            ? {
                bankName: input.bankName,
                accountName: input.accountName,
                accountNumber: input.accountNumber,
              }
            : { phone: input.mpesaPhone };

        const id = await db.createWithdrawalRequest(
          ctx.user.id,
          input.amount,
          input.method,
          accountDetails
        );

        // Notify admin
        const admin = await db.getAdminUser();
        if (admin)
          await db.insertNotification({
            userId: admin.id,
            type: "withdrawal_request",
            title: "Withdrawal Request",
            message: `Host ${ctx.user.name ?? ctx.user.id} requested KSh ${input.amount.toLocaleString()} via ${input.method.toUpperCase()}.`,
            relatedId: id,
          });

        // Emails (non-critical)
        sendWithdrawalRequestReceived({
          toEmail: ctx.user.email ?? "",
          toName: ctx.user.name ?? "",
          amount: input.amount,
          method: input.method,
          requestId: id,
        }).catch(() => {});
        sendAdminNotification({
          subject: `Withdrawal Request #${id} – ${ksh(input.amount)}`,
          headline: "New Withdrawal Request",
          body: `<p><strong>${ctx.user.name}</strong> requested ${ksh(input.amount)} via ${input.method === "mpesa" ? "M-Pesa" : "Bank Transfer"}.</p>`,
          actionUrl: `${ENV.appUrl}/admin`,
          actionLabel: "Review Withdrawal",
        }).catch(() => {});

        return { success: true, id };
      }),

    getWithdrawalRequests: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "host" && ctx.user.role !== "admin")
        throw new TRPCError({ code: "FORBIDDEN" });
      return db.getWithdrawalRequests(ctx.user.id);
    }),
  }),

  // CART ROUTER — DB-persisted so cart survives server restarts
  invoices: router({
    getByToken: publicProcedure
      .input(z.object({ token: z.string().length(64) }))
      .query(async ({ input }) => {
        const pool = await db.getRawPoolExport();
        if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const [invoiceRows] = (await pool.execute(
          `SELECT * FROM bookingInvoices WHERE publicToken=? LIMIT 1`,
          [input.token]
        )) as any;
        const invoice = invoiceRows?.[0];
        if (!invoice)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Invoice not found.",
          });
        if (invoice.subjectType === "manual_booking") {
          const [rows] = (await pool.execute(
            `SELECT mb.id manualBookingId,mb.reference,mb.notes,mb.status bookingStatus,cu.name clientName FROM manualBookings mb JOIN users cu ON cu.id=mb.clientId WHERE mb.id=? LIMIT 1`,
            [invoice.manualBookingId]
          )) as any;
          const booking = rows?.[0];
          if (!booking) throw new TRPCError({ code: "NOT_FOUND", message: "Invoice not found." });
          const [itemRows] = (await pool.execute(
            `SELECT description,startAt,endAt,timezone,quantity,unitPrice,lineTotal,notes FROM manualBookingItems WHERE manualBookingId=? ORDER BY sortOrder,id`,
            [invoice.manualBookingId]
          )) as any;
          return {
            subjectType: "manual_booking" as const,
            invoiceNumber: invoice.invoiceNumber,
            issuedAt: invoice.issuedAt,
            totalAmount: Number(invoice.totalAmount), amountPaid: Number(invoice.amountPaid), status: invoice.status,
            balance: Math.max(0, Number(invoice.totalAmount) - Number(invoice.amountPaid)),
            manualBookingId: booking.manualBookingId, clientName: booking.clientName,
            reference: booking.reference, notes: booking.notes, bookingStatus: booking.bookingStatus,
            items: (itemRows as any[]).map(item => ({ ...item, quantity: Number(item.quantity), unitPrice: Number(item.unitPrice), lineTotal: Number(item.lineTotal) })),
          };
        }
        if (invoice.subjectType === "order") {
          const [rows] = (await pool.execute(
            `SELECT o.orderNumber,o.shippingAddress,o.shippingMethod,cu.name clientName FROM orders o JOIN users cu ON cu.id=o.clientId WHERE o.id=? LIMIT 1`,
            [invoice.orderId]
          )) as any;
          const o = rows?.[0];
          if (!o)
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Invoice not found.",
            });
          const [itemRows] = (await pool.execute(
            `SELECT oi.quantity,oi.size,oi.color,oi.pricePerUnit,ap.name productName FROM orderItems oi LEFT JOIN apparelProducts ap ON ap.id=oi.productId WHERE oi.orderId=?`,
            [invoice.orderId]
          )) as any;
          return {
            subjectType: "order" as const,
            invoiceNumber: invoice.invoiceNumber,
            issuedAt: invoice.issuedAt,
            totalAmount: Number(invoice.totalAmount),
            amountPaid: Number(invoice.amountPaid),
            status: invoice.status,
            balance: Math.max(
              0,
              Number(invoice.totalAmount) - Number(invoice.amountPaid)
            ),
            orderId: invoice.orderId,
            orderNumber: o.orderNumber,
            clientName: o.clientName,
            shippingAddress: o.shippingAddress,
            shippingMethod: o.shippingMethod,
            items: (itemRows as any[]).map((i: any) => ({
              name: i.productName ?? "Item",
              quantity: i.quantity,
              size: i.size,
              color: i.color,
              price: Number(i.pricePerUnit),
            })),
          };
        }
        const [rows] = (await pool.execute(
          `SELECT b.id bookingId,b.type,b.startDate,b.endDate,b.basePrice,b.platformMarkup,b.clientFee,b.hostFee,COALESCE(s.title,r.title) listingTitle,COALESCE(s.location,r.location) listingLocation,cu.name clientName,hu.name hostName FROM bookings b LEFT JOIN stays s ON s.id=b.stayId LEFT JOIN rides r ON r.id=b.rideId JOIN users cu ON cu.id=b.clientId JOIN users hu ON hu.id=b.hostId WHERE b.id=? LIMIT 1`,
          [invoice.bookingId]
        )) as any;
        const x = rows?.[0];
        if (!x)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Invoice not found.",
          });
        return {
          subjectType: "booking" as const,
          invoiceNumber: invoice.invoiceNumber,
          issuedAt: invoice.issuedAt,
          totalAmount: Number(invoice.totalAmount),
          amountPaid: Number(invoice.amountPaid),
          status: invoice.status,
          balance: Math.max(
            0,
            Number(invoice.totalAmount) - Number(invoice.amountPaid)
          ),
          ...x,
          basePrice: Number(x.basePrice),
          platformMarkup: Number(x.platformMarkup),
          clientFee: Number(x.clientFee),
          hostFee: Number(x.hostFee),
        };
      }),
  }),

  cart: router({
    getItems: protectedProcedure.query(async ({ ctx }) => {
      const pool = await db.getRawPoolExport();
      if (!pool) return [];
      // Apply discount in SQL so cart always shows correct discounted price
      const [rows] = (await pool.execute(
        `SELECT c.*, p.name, p.photos,
          p.price as basePrice,
          p.discountPercent,
          p.compareAtPrice,
          CASE WHEN p.discountPercent > 0
            THEN p.price * (1 - p.discountPercent / 100)
            ELSE p.price
          END as price
         FROM cartItems c
         JOIN apparelProducts p ON p.id = c.productId
         WHERE c.userId = ? ORDER BY c.createdAt ASC`,
        [ctx.user.id]
      )) as any;
      return (rows as any[]).map((r: any) => ({
        id: r.id,
        productId: r.productId,
        quantity: r.quantity,
        size: r.size ?? undefined,
        color: r.color ?? undefined,
        customMeasurements: r.customMeasurements ?? undefined,
        notes: r.notes ?? undefined,
        selectedComponentIds: r.selectedComponentIds
          ? JSON.parse(r.selectedComponentIds)
          : undefined,
        price: parseFloat(String(r.price ?? 0)), // discounted price
        basePrice: parseFloat(String(r.basePrice ?? 0)), // original price (for display strikethrough)
        discountPercent: r.discountPercent
          ? parseFloat(String(r.discountPercent))
          : 0,
        name: r.name ?? `Product #${r.productId}`,
        photos: r.photos,
      }));
    }),

    addItem: protectedProcedure
      .input(
        z.object({
          productId: z.number(),
          quantity: z.number().int().min(1).max(100).default(1),
          size: z.string().optional(),
          color: z.string().optional(),
          price: z.number().optional(),
          name: z.string().optional(),
          customMeasurements: z.string().optional(),
          notes: z.string().optional(),
          selectedComponentIds: z.array(z.number()).optional(),
          selectedComponentsLabel: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const pool = await db.getRawPoolExport();
        if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const size = input.size ?? null;
        const color = input.color ?? null;
        const compIds = input.selectedComponentIds?.length
          ? JSON.stringify(input.selectedComponentIds)
          : null;
        // If same product+size+color exists, add quantity; otherwise insert
        await pool.execute(
          `INSERT INTO cartItems (userId, productId, quantity, size, color, customMeasurements, notes, selectedComponentIds)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity), notes = COALESCE(VALUES(notes), notes)`,
          [
            ctx.user.id,
            input.productId,
            input.quantity,
            size,
            color,
            input.customMeasurements ?? null,
            input.notes ?? null,
            compIds,
          ]
        );
        return { success: true };
      }),

    removeItem: protectedProcedure
      .input(
        z.object({
          productId: z.number(),
          size: z.string().optional(),
          color: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const pool = await db.getRawPoolExport();
        if (!pool) return { success: false };
        await pool.execute(
          `DELETE FROM cartItems WHERE userId=? AND productId=? AND COALESCE(size,'')=COALESCE(?,'') AND COALESCE(color,'')=COALESCE(?,'')`,
          [
            ctx.user.id,
            input.productId,
            input.size ?? null,
            input.color ?? null,
          ]
        );
        return { success: true };
      }),

    clear: protectedProcedure.mutation(async ({ ctx }) => {
      const pool = await db.getRawPoolExport();
      if (pool)
        await pool.execute("DELETE FROM cartItems WHERE userId=?", [
          ctx.user.id,
        ]);
      return { success: true };
    }),

    updateQuantity: protectedProcedure
      .input(
        z.object({
          productId: z.number(),
          quantity: z.number().int().min(0).max(100),
          size: z.string().optional(),
          color: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const pool = await db.getRawPoolExport();
        if (!pool) return { success: false };
        if (input.quantity <= 0) {
          await pool.execute(
            `DELETE FROM cartItems WHERE userId=? AND productId=? AND COALESCE(size,'')=COALESCE(?,'') AND COALESCE(color,'')=COALESCE(?,'')`,
            [
              ctx.user.id,
              input.productId,
              input.size ?? null,
              input.color ?? null,
            ]
          );
        } else {
          await pool.execute(
            `UPDATE cartItems SET quantity=? WHERE userId=? AND productId=? AND COALESCE(size,'')=COALESCE(?,'') AND COALESCE(color,'')=COALESCE(?,'')`,
            [
              input.quantity,
              ctx.user.id,
              input.productId,
              input.size ?? null,
              input.color ?? null,
            ]
          );
        }
        return { success: true };
      }),
  }),

  // ADMIN ROUTER
  admin: router({
    listManualBookings: adminProcedure
      .input(z.object({ limit: z.number().int().min(1).max(200).default(100) }).optional())
      .query(async ({ input }) => {
        const pool = await db.getRawPoolExport();
        if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const limit = input?.limit ?? 100;
        const sqlLimit = manualBookingListLimit(limit);
        const [rows] = (await pool.execute(
          `SELECT mb.id,mb.reference,mb.totalAmount,mb.amountPaid,mb.paymentStatus,mb.status,mb.createdAt,mb.updatedAt,
                  u.name clientName,u.email clientEmail,u.phone clientPhone,bi.invoiceNumber,bi.publicToken
             FROM manualBookings mb JOIN users u ON u.id=mb.clientId
             LEFT JOIN bookingInvoices bi ON bi.manualBookingId=mb.id
            ORDER BY mb.id DESC LIMIT ${sqlLimit}`
        )) as any;
        return (rows as any[]).map(row => ({
          ...row, totalAmount: Number(row.totalAmount), amountPaid: Number(row.amountPaid),
          invoiceUrl: row.publicToken ? invoiceUrlForToken(row.publicToken) : null,
        }));
      }),

    getManualBooking: adminProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .query(async ({ input }) => {
        const pool = await db.getRawPoolExport();
        if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const [rows] = (await pool.execute(
          `SELECT mb.*,u.name clientName,u.email clientEmail,u.phone clientPhone,bi.invoiceNumber,bi.publicToken
             FROM manualBookings mb JOIN users u ON u.id=mb.clientId
             LEFT JOIN bookingInvoices bi ON bi.manualBookingId=mb.id WHERE mb.id=? LIMIT 1`, [input.id]
        )) as any;
        const booking = rows[0];
        if (!booking) throw new TRPCError({ code: "NOT_FOUND", message: "Manual service invoice not found." });
        const [items] = (await pool.execute(
          `SELECT id,description,startAt,endAt,timezone,quantity,unitPrice,lineTotal,notes,sortOrder
             FROM manualBookingItems WHERE manualBookingId=? ORDER BY sortOrder,id`, [input.id]
        )) as any;
        let ccEmails: string[] = [];
        try {
          const value = typeof booking.ccEmailsJson === "string" ? JSON.parse(booking.ccEmailsJson) : booking.ccEmailsJson;
          if (Array.isArray(value)) ccEmails = value.filter((email: unknown): email is string => typeof email === "string");
        } catch {}
        return {
          ...booking, totalAmount: Number(booking.totalAmount), amountPaid: Number(booking.amountPaid), ccEmails,
          invoiceUrl: booking.publicToken ? invoiceUrlForToken(booking.publicToken) : null,
          items: (items as any[]).map(item => ({ ...item, quantity: Number(item.quantity), unitPrice: Number(item.unitPrice), lineTotal: Number(item.lineTotal) })),
        };
      }),

    updateManualBooking: adminProcedure
      .input(z.object({
        id: z.number().int().positive(),
        ccEmails: z.array(z.string().email()).max(10).default([]),
        reference: z.string().trim().max(100).optional(), notes: z.string().trim().max(4000).optional(),
        items: z.array(z.object({
          description: z.string().min(1).max(255), startAt: z.string().datetime().optional(), endAt: z.string().datetime().optional(),
          timezone: z.literal("Africa/Nairobi").default("Africa/Nairobi"), quantity: z.number().int().min(1).max(1000),
          unitPrice: z.number().positive().max(99_999_999.99), notes: z.string().max(1000).optional(),
        })).min(1).max(50),
      }))
      .mutation(async ({ input }) => {
        const calculated = calculateManualBookingItems(input.items);
        const pool = await db.getRawPoolExport();
        if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const connection = await pool.getConnection();
        let invoiceToken: string | null = null;
        let amountPaid = 0;
        let paymentStatus = "awaiting_payment";
        let clientName = "";
        let clientEmail = "";
        let clientPhone = "";
        let ccEmails: string[] = [];
        try {
          await connection.beginTransaction();
          const [rows] = (await connection.execute(
            `SELECT mb.clientId,mb.amountPaid,mb.status,bi.publicToken,
                    u.name clientName,u.email clientEmail,u.phone clientPhone FROM manualBookings mb
               JOIN bookingInvoices bi ON bi.manualBookingId=mb.id JOIN users u ON u.id=mb.clientId
              WHERE mb.id=? LIMIT 1 FOR UPDATE`, [input.id]
          )) as any;
          const booking = rows[0];
          if (!booking) throw new TRPCError({ code: "NOT_FOUND", message: "Manual service invoice not found." });
          if (!isManualBookingPayableStatus(booking.status))
            throw new TRPCError({ code: "BAD_REQUEST", message: "Only active manual service invoices can be edited." });
          amountPaid = Number(booking.amountPaid);
          paymentStatus = paymentStatusAfterManualBookingEdit(calculated.total, amountPaid);
          invoiceToken = booking.publicToken;
          clientName = booking.clientName;
          clientEmail = booking.clientEmail;
          clientPhone = booking.clientPhone;
          ccEmails = normalizeCcEmails(input.ccEmails, clientEmail);
          await connection.execute(
            `UPDATE manualBookings SET reference=?,notes=?,ccEmailsJson=?,totalAmount=?,paymentStatus=? WHERE id=?`,
            [input.reference || null, input.notes || null, JSON.stringify(ccEmails), calculated.total, paymentStatus, input.id]
          );
          await connection.execute(`DELETE FROM manualBookingItems WHERE manualBookingId=?`, [input.id]);
          for (const [index, item] of calculated.items.entries()) {
            await connection.execute(
              `INSERT INTO manualBookingItems (manualBookingId,description,startAt,endAt,timezone,quantity,unitPrice,lineTotal,notes,sortOrder) VALUES (?,?,?,?,'Africa/Nairobi',?,?,?,?,?)`,
              [input.id, item.description, item.startAt ? new Date(item.startAt) : null, item.endAt ? new Date(item.endAt) : null, item.quantity, item.unitPrice, item.lineTotal, item.notes ?? null, index]
            );
          }
          await connection.execute(`UPDATE bookingInvoices SET totalAmount=?,amountPaid=?,status=? WHERE manualBookingId=?`, [calculated.total, amountPaid, paymentStatus, input.id]);
          await connection.commit();
        } catch (error: any) {
          await connection.rollback();
          if (error?.code === "ER_DUP_ENTRY") throw new TRPCError({ code: "CONFLICT", message: "That client email address is already used by another account." });
          throw error;
        } finally { connection.release(); }
        const invoiceUrl = invoiceUrlForToken(invoiceToken!);
        const [email, whatsapp] = await Promise.all([
          sendManualBookingInvoice({
            toEmail: clientEmail, toName: clientName, cc: ccEmails,
            manualBookingId: input.id, reference: input.reference, notes: input.notes,
            invoiceUrl, totalAmount: calculated.total, amountPaid,
            items: calculated.items, updated: true,
          }).then(() => ({ sent: true as const })).catch(error => ({ sent: false as const, error: error instanceof Error ? error.message : String(error) })),
          sendOfflineWhatsApp({
            phone: clientPhone,
            ...manualBookingWhatsAppContent({
              name: clientName, manualBookingId: input.id,
              itemCount: calculated.items.length, totalAmount: calculated.total,
              amountPaid, invoiceUrl, updated: true,
            }),
          }).catch(error => ({ attempted: 1, sent: 0, errors: [error instanceof Error ? error.message : String(error)] })),
        ]);
        return { success: true, manualBookingId: input.id, totalAmount: calculated.total, amountPaid, paymentStatus, invoiceUrl, email, whatsapp };
      }),

    resendManualBookingInvoice: adminProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ input }) => {
        const pool = await db.getRawPoolExport();
        if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const [rows] = (await pool.execute(
          `SELECT mb.*,u.name clientName,u.email clientEmail,bi.publicToken FROM manualBookings mb
             JOIN users u ON u.id=mb.clientId JOIN bookingInvoices bi ON bi.manualBookingId=mb.id WHERE mb.id=? LIMIT 1`, [input.id]
        )) as any;
        const booking = rows[0];
        if (!booking) throw new TRPCError({ code: "NOT_FOUND", message: "Manual service invoice not found." });
        const [recentRows] = (await pool.execute(
          `SELECT id FROM emailDeliveryLogs WHERE LOWER(recipient)=LOWER(?) AND subject=?
             AND createdAt>=DATE_SUB(NOW(),INTERVAL 2 MINUTE) LIMIT 1`,
          [booking.clientEmail, `[Affix] Service booking #${input.id}`]
        )) as any;
        if (recentRows[0])
          throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "This invoice email was already sent recently. Wait two minutes before resending." });
        const [itemRows] = (await pool.execute(
          `SELECT description,startAt,endAt,quantity,unitPrice,lineTotal,notes FROM manualBookingItems WHERE manualBookingId=? ORDER BY sortOrder,id`, [input.id]
        )) as any;
        let storedCc: string[] = [];
        try {
          const value = typeof booking.ccEmailsJson === "string" ? JSON.parse(booking.ccEmailsJson) : booking.ccEmailsJson;
          if (Array.isArray(value)) storedCc = value.filter((email: unknown): email is string => typeof email === "string");
        } catch {}
        const cc = normalizeCcEmails(storedCc, booking.clientEmail);
        await sendManualBookingInvoice({
          toEmail: booking.clientEmail, toName: booking.clientName, cc, manualBookingId: input.id,
          reference: booking.reference ?? undefined, notes: booking.notes ?? undefined,
          invoiceUrl: invoiceUrlForToken(booking.publicToken), totalAmount: Number(booking.totalAmount), amountPaid: Number(booking.amountPaid),
          items: (itemRows as any[]).map(item => ({ ...item, startAt: item.startAt ? new Date(item.startAt).toISOString() : null, quantity: Number(item.quantity), unitPrice: Number(item.unitPrice), lineTotal: Number(item.lineTotal) })),
        });
        return { success: true, recipient: booking.clientEmail, cc };
      }),

    createManualBooking: protectedProcedure
      .input(z.object({
        client: z.object({
          existingUserId: z.number().optional(),
          name: z.string().min(2).max(120),
          email: z.string().email(),
          phone: z.string().min(7).max(30),
        }),
        ccEmails: z.array(z.string().email()).max(10).default([]),
        reference: z.string().max(100).optional(),
        notes: z.string().max(4000).optional(),
        paymentStatus: z.enum(["awaiting_payment", "partial_payment", "paid"]).default("awaiting_payment"),
        amountPaid: z.number().nonnegative().default(0),
        items: z.array(z.object({
          description: z.string().min(1).max(255),
          startAt: z.string().datetime().optional(),
          endAt: z.string().datetime().optional(),
          timezone: z.literal("Africa/Nairobi").default("Africa/Nairobi"),
          quantity: z.number().int().min(1).max(1000),
          unitPrice: z.number().positive().max(99_999_999.99),
          notes: z.string().max(1000).optional(),
        })).min(1).max(50),
      }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
        const calculated = calculateManualBookingItems(input.items);
        validateOfflinePayment(input, calculated.total);
        let ccEmails = normalizeCcEmails(input.ccEmails, input.client.email);
        const pool = await db.getRawPoolExport();
        if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const connection = await pool.getConnection();
        let client: any;
        let clientToken: string | undefined;
        let manualBookingId = 0;
        let invoiceToken: string | null = null;
        try {
          await connection.beginTransaction();
          ({ user: client, token: clientToken } = await findOrCreateUser(connection, input.client, "user"));
          ccEmails = normalizeCcEmails(input.ccEmails, client.email);
          const [result] = (await connection.execute(
            `INSERT INTO manualBookings (clientId,reference,notes,ccEmailsJson,totalAmount,paymentStatus,amountPaid,recordedByAdminId) VALUES (?,?,?,?,?,?,?,?)`,
            [client.id, input.reference ?? null, input.notes ?? null, JSON.stringify(ccEmails), calculated.total, input.paymentStatus, input.amountPaid, ctx.user.id]
          )) as any;
          manualBookingId = result.insertId;
          for (const [index, item] of calculated.items.entries()) {
            await connection.execute(
              `INSERT INTO manualBookingItems (manualBookingId,description,startAt,endAt,timezone,quantity,unitPrice,lineTotal,notes,sortOrder) VALUES (?,?,?,?,'Africa/Nairobi',?,?,?,?,?)`,
              [manualBookingId, item.description, item.startAt ? new Date(item.startAt) : null, item.endAt ? new Date(item.endAt) : null, item.quantity, item.unitPrice, item.lineTotal, item.notes ?? null, index]
            );
          }
          invoiceToken = await ensureManualBookingInvoice(manualBookingId, calculated.total, { amountPaid: input.amountPaid, status: input.paymentStatus }, connection);
          await connection.commit();
        } catch (error) {
          await connection.rollback();
          throw error;
        } finally { connection.release(); }
        const invoiceUrl = invoiceUrlForToken(invoiceToken!);
        const [emailResult, whatsappResult] = await Promise.all([
          sendManualBookingInvoice({
            toEmail: client.email, toName: client.name, cc: ccEmails,
            manualBookingId, reference: input.reference, notes: input.notes,
            invoiceUrl, totalAmount: calculated.total, amountPaid: input.amountPaid,
            items: calculated.items,
          }).then(() => ({ sent: true })).catch(error => ({ sent: false, error: error instanceof Error ? error.message : String(error) })),
          sendOfflineWhatsApp({ phone: client.phone, ...manualBookingWhatsAppContent({ name: client.name, manualBookingId, itemCount: calculated.items.length, totalAmount: calculated.total, amountPaid: input.amountPaid, invoiceUrl }) }),
        ]);
        return { success: true, manualBookingId, invoiceUrl, totalAmount: calculated.total, clientCreated: !!clientToken, email: emailResult, whatsapp: whatsappResult };
      }),

    createOfflineBooking: protectedProcedure
      .input(
        z
          .object({
            type: z.enum(["stay", "ride"]),
            client: z
              .object({
                existingUserId: z.number().optional(),
                name: z.string().min(2),
                email: z.string().email(),
                phone: z.string().min(7),
              })
              .optional(),
            host: z.object({
              existingUserId: z.number().optional(),
              name: z.string().min(2),
              email: z.string().email(),
              phone: z.string().min(7),
            }),
            listing: z.object({
              existingListingId: z.number().optional(),
              // Deliberately lenient — an admin can record the sale now and leave the
              // listing incomplete; the host fills in the rest later via the normal
              // Add Listing form, and every field becomes mandatory again at that point.
              title: z.string().min(2).optional(),
              description: z.string().optional(),
              location: z.string().min(2).optional(),
              photos: z.array(z.string()).max(50).default([]),
              pricePerUnit: z.number().positive().optional(),
              minimumBookingDays: z.number().int().min(1).default(1),
              platformMarkup: z.number().min(0).default(0),
              maxGuests: z.number().int().positive().optional(),
              bedrooms: z.number().int().min(0).optional(),
              bathrooms: z.number().int().min(0).optional(),
              make: z.string().optional(),
              model: z.string().optional(),
              year: z.number().int().min(1900).max(2100).optional(),
              vehicleType: z.string().optional(),
              numberOfSeats: z.number().int().positive().optional(),
            }),
            booking: z
              .object({
                startDate: z.string().date(),
                endDate: z.string().date(),
                baseAmount: z.number().nonnegative(),
                totalAmount: z.number().positive(),
                paymentStatus: z.enum([
                  "awaiting_payment",
                  "partial_payment",
                  "paid",
                ]),
                amountPaid: z.number().nonnegative().default(0),
                numberOfGuests: z.number().int().positive().optional(),
                reference: z.string().max(100).optional(),
                notes: z.string().max(2000).optional(),
              })
              .optional(),
          })
          .refine(v => !!v.client === !!v.booking, {
            message:
              "Provide both client and booking details, or neither for a host/listing-only record.",
          })
      )
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        if (
          input.booking &&
          new Date(input.booking.endDate) <= new Date(input.booking.startDate)
        )
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "End date must be after the start date.",
          });
        if (input.booking)
          validateOfflinePayment(input.booking, input.booking.totalAmount);
        if (input.booking && input.listing.existingListingId && !(await db.isListingAvailableForDates(input.type, input.listing.existingListingId, input.booking.startDate, input.booking.endDate)))
          throw new TRPCError({ code: "CONFLICT", message: "The selected listing already has a booking or blocked date in this period." });
        const pool = await db.getRawPoolExport();
        if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const connection = await pool.getConnection();
        let client: any,
          host: any,
          listingId = input.listing.existingListingId,
          bookingId = 0;
        let listingStatus = "draft";
        let clientToken: string | undefined, hostToken: string | undefined;
        let newListing = false;
        try {
          await connection.beginTransaction();
          if (input.client)
            ({ user: client, token: clientToken } = await findOrCreateUser(
              connection,
              input.client,
              "user"
            ));
          ({ user: host, token: hostToken } = await findOrCreateUser(
            connection,
            input.host,
            "host"
          ));
          if (listingId) {
            const table = input.type === "stay" ? "stays" : "rides";
            const [rows] = (await connection.execute(
              `SELECT id, hostId, title, status FROM ${table} WHERE id=? LIMIT 1`,
              [listingId]
            )) as any;
            if (!rows?.[0])
              throw new TRPCError({
                code: "NOT_FOUND",
                message: "Selected listing was not found.",
              });
            if (Number(rows[0].hostId) !== Number(host.id))
              throw new TRPCError({
                code: "BAD_REQUEST",
                message: "The selected listing belongs to a different host.",
              });
            listingStatus = rows[0].status;
          } else if (input.type === "stay") {
            const [result] = (await connection.execute(
              `INSERT INTO stays (hostId,title,description,location,minimumBookingDays,platformMarkup,pricePerNight,maxGuests,bedrooms,bathrooms,photos,status) VALUES (?,?,?,?,?,?,?,?,?,?,?,'draft')`,
              [
                host.id,
                input.listing.title ||
                  "Untitled listing (pending host details)",
                input.listing.description ?? null,
                input.listing.location || "Pending host details",
                input.listing.minimumBookingDays,
                input.listing.platformMarkup,
                input.listing.pricePerUnit ?? 0,
                input.listing.maxGuests ?? 1,
                input.listing.bedrooms ?? null,
                input.listing.bathrooms ?? null,
                JSON.stringify(input.listing.photos),
              ]
            )) as any;
            listingId = result.insertId;
            newListing = true;
            listingStatus = "draft";
          } else {
            const [result] = (await connection.execute(
              `INSERT INTO rides (hostId,title,description,make,model,year,minimumBookingDays,platformMarkup,pricePerDay,photos,location,vehicleType,numberOfSeats,status) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'draft')`,
              [
                host.id,
                input.listing.title ||
                  "Untitled listing (pending host details)",
                input.listing.description ?? null,
                input.listing.make || "Pending",
                input.listing.model || "Pending",
                input.listing.year ?? new Date().getFullYear(),
                input.listing.minimumBookingDays,
                input.listing.platformMarkup,
                input.listing.pricePerUnit ?? 0,
                JSON.stringify(input.listing.photos),
                input.listing.location ?? null,
                input.listing.vehicleType ?? null,
                input.listing.numberOfSeats ?? null,
              ]
            )) as any;
            listingId = result.insertId;
            newListing = true;
            listingStatus = "draft";
          }
          if (input.booking && input.client) {
            // Offline bookings carry no platform commission — the host keeps the full base amount.
            const hostFee = 0;
            const clientFee = Math.max(
              0,
              Math.round(
                (input.booking.totalAmount -
                  input.booking.baseAmount -
                  input.listing.platformMarkup) *
                  100
              ) / 100
            );
            const bookingStatus = bookingStatusForPayment(
              input.booking.paymentStatus
            );
            const [bookingResult] = (await connection.execute(
              `INSERT INTO bookings (clientId,hostId,stayId,rideId,type,startDate,endDate,numberOfGuests,basePrice,platformMarkup,clientFee,hostFee,totalPrice,status,hostContactUnlocked,clientNotes,source,recordedByAdminId,offlineReference,paymentStatus,amountPaid,respondedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,'offline_pos',?,?,?,?,NOW())`,
              [
                client.id,
                host.id,
                input.type === "stay" ? listingId : null,
                input.type === "ride" ? listingId : null,
                input.type,
                input.booking.startDate,
                input.booking.endDate,
                input.booking.numberOfGuests ?? null,
                input.booking.baseAmount,
                input.listing.platformMarkup,
                clientFee,
                hostFee,
                input.booking.totalAmount,
                bookingStatus,
                input.booking.notes ?? null,
                ctx.user.id,
                input.booking.reference ?? null,
                input.booking.paymentStatus,
                input.booking.amountPaid,
              ]
            )) as any;
            bookingId = bookingResult.insertId;
            if (clientToken)
              await connection.execute(
                `INSERT INTO onboardingReminders (subjectType,bookingId,userId,recipientRole,stage,nextSendAt) VALUES ('booking',?,?, 'client',0,DATE_ADD(NOW(),INTERVAL 24 HOUR))`,
                [bookingId, client.id]
              );
            if (hostToken || newListing)
              await connection.execute(
                `INSERT INTO onboardingReminders (subjectType,bookingId,userId,recipientRole,listingType,listingId,stage,nextSendAt) VALUES ('booking',?,?, 'host',?,?,0,DATE_ADD(NOW(),INTERVAL 24 HOUR))`,
                [bookingId, host.id, input.type, listingId]
              );
          } else if (hostToken || newListing) {
            // Host + listing only — no client, no booking.
            await connection.execute(
              `INSERT INTO onboardingReminders (subjectType,userId,recipientRole,listingType,listingId,stage,nextSendAt) VALUES ('listing',?, 'host',?,?,0,DATE_ADD(NOW(),INTERVAL 24 HOUR))`,
              [host.id, input.type, listingId]
            );
          }
          await connection.commit();
        } catch (error) {
          await connection.rollback();
          throw error;
        } finally {
          connection.release();
        }

        if (!input.booking) {
          const setupUrl = setupUrlForToken(ENV.appUrl, hostToken);
          const [emailResult, whatsAppResult] = await Promise.all([
            sendOfflineHostListingInvite({
            toEmail: input.host.email,
            toName: input.host.name,
            listingTitle:
              input.listing.title || "Untitled listing (pending host details)",
            bookingType: input.type,
            setupUrl,
            listingId: listingId!,
            listingStatus,
            newListing,
            }).then(() => true).catch(() => false),
            sendOfflineWhatsApp({
              phone: host.phone,
              ...listingWhatsAppContent({
                name: host.name,
                listingId: listingId!,
                listingTitle: input.listing.title || "Untitled listing (pending host details)",
                listingType: input.type,
                listingStatus,
                setupUrl,
                appUrl: ENV.appUrl,
              }),
            }),
          ]);
          return {
            success: true,
            bookingId: null,
            listingId,
            invoiceUrl: null,
            newListing,
            clientCreated: false,
            hostCreated: !!hostToken,
            emailsSent: emailResult ? 1 : 0,
            whatsappsSent: whatsAppResult.sent,
            whatsappsAttempted: whatsAppResult.attempted,
          };
        }

        const invoiceToken = await ensureBookingInvoice(
          bookingId,
          input.booking.totalAmount,
          {
            amountPaid: input.booking.amountPaid,
            status: input.booking.paymentStatus,
          }
        );
        const invoiceUrl = invoiceUrlForToken(invoiceToken!);
        const mailBase = {
          listingTitle:
            input.listing.title || "Untitled listing (pending host details)",
          bookingType: input.type,
          startDate: input.booking.startDate,
          endDate: input.booking.endDate,
          totalAmount: input.booking.totalAmount,
          baseAmount: input.booking.baseAmount,
          bookingId,
          listingId,
          listingStatus,
          invoiceUrl,
          paymentStatus: input.booking.paymentStatus,
          amountPaid: input.booking.amountPaid,
        } as const;
        const clientSetupUrl = setupUrlForToken(ENV.appUrl, clientToken);
        const hostSetupUrl = setupUrlForToken(ENV.appUrl, hostToken);
        const [emailResults, whatsAppResults] = await Promise.all([
          Promise.allSettled([
          sendOfflineBookingInvite({
            ...mailBase,
            toEmail: input.client!.email,
            toName: input.client!.name,
            role: "client",
            setupUrl: clientSetupUrl,
          }),
          sendOfflineBookingInvite({
            ...mailBase,
            toEmail: input.host.email,
            toName: input.host.name,
            role: "host",
            setupUrl: hostSetupUrl,
            newListing,
          }),
          ]),
          Promise.all([
            sendOfflineWhatsApp({
              phone: client.phone,
              ...bookingWhatsAppContent({
                ...mailBase,
                listingType: input.type,
                listingId: listingId!,
                role: "client",
                name: client.name,
                setupUrl: clientSetupUrl,
                appUrl: ENV.appUrl,
              }),
            }),
            sendOfflineWhatsApp({
              phone: host.phone,
              ...bookingWhatsAppContent({
                ...mailBase,
                listingType: input.type,
                listingId: listingId!,
                role: "host",
                name: host.name,
                setupUrl: hostSetupUrl,
                appUrl: ENV.appUrl,
              }),
            }),
          ]),
        ]);
        return {
          success: true,
          bookingId,
          listingId,
          invoiceUrl,
          newListing,
          clientCreated: !!clientToken,
          hostCreated: !!hostToken,
          emailsSent: emailResults.filter(r => r.status === "fulfilled").length,
          whatsappsSent: whatsAppResults.reduce((sum, result) => sum + result.sent, 0),
          whatsappsAttempted: whatsAppResults.reduce((sum, result) => sum + result.attempted, 0),
        };
      }),

    updateOfflineBookingPayment: protectedProcedure
      .input(
        z.object({
          bookingId: z.number(),
          paymentStatus: z.enum([
            "awaiting_payment",
            "partial_payment",
            "paid",
          ]),
          amountPaid: z.number().nonnegative(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const pool = await db.getRawPoolExport();
        if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const [rows] = (await pool.execute(
          `SELECT b.*, i.publicToken, COALESCE(s.title,r.title) listingTitle, cu.email clientEmail,cu.name clientName,cu.phone clientPhone,hu.email hostEmail,hu.name hostName FROM bookings b LEFT JOIN bookingInvoices i ON i.bookingId=b.id LEFT JOIN stays s ON s.id=b.stayId LEFT JOIN rides r ON r.id=b.rideId JOIN users cu ON cu.id=b.clientId JOIN users hu ON hu.id=b.hostId WHERE b.id=? AND b.source='offline_pos' LIMIT 1`,
          [input.bookingId]
        )) as any;
        const booking = rows?.[0];
        if (!booking)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Offline booking not found.",
          });
        const total = Number(booking.totalPrice);
        validateOfflinePayment(input, total);
        const status = bookingStatusForPayment(input.paymentStatus);
        await pool.execute(
          `UPDATE bookings SET paymentStatus=?,amountPaid=?,status=? WHERE id=?`,
          [input.paymentStatus, input.amountPaid, status, input.bookingId]
        );
        await pool.execute(
          `UPDATE bookingInvoices SET status=?,amountPaid=? WHERE bookingId=?`,
          [input.paymentStatus, input.amountPaid, input.bookingId]
        );
        const invoiceUrl = invoiceUrlForToken(booking.publicToken);
        const msg = {
          bookingId: input.bookingId,
          listingTitle: booking.listingTitle ?? `Booking #${input.bookingId}`,
          totalAmount: total,
          amountPaid: input.amountPaid,
          paymentStatus: input.paymentStatus,
          invoiceUrl,
          kind: "booking" as const,
        };
        // Only the client gets payment-status emails — the host's payout (base amount,
        // no platform fee) doesn't change with payment status, and hosts don't get
        // view/pay links for a guest's invoice.
        await sendOfflinePaymentUpdate({
          ...msg,
          toEmail: booking.clientEmail,
          toName: booking.clientName,
        }).catch(() => {});
        const whatsAppResult = await sendOfflineWhatsApp({
          phone: booking.clientPhone,
          ...paymentWhatsAppContent({
            kind: "booking",
            id: input.bookingId,
            total,
            amountPaid: input.amountPaid,
            invoiceUrl,
          }),
        });
        return { success: true, status, invoiceUrl, whatsappsSent: whatsAppResult.sent };
      }),

    createOfflineOrder: protectedProcedure
      .input(
        z.object({
          client: z.object({
            existingUserId: z.number().optional(),
            name: z.string().min(2),
            email: z.string().email(),
            phone: z.string().min(7),
          }),
          items: z
            .array(
              z.object({
                productId: z.number(),
                quantity: z.number().int().min(1).max(100),
                size: z.string().optional(),
                color: z.string().optional(),
              })
            )
            .min(1),
          shipping: z.object({
            address: z.string().min(2),
            method: z.string().min(1),
            cost: z.number().nonnegative().default(0),
          }),
          contactPhone: z.string().optional(),
          contactEmail: z.string().optional(),
          payment: z.object({
            paymentStatus: z.enum([
              "awaiting_payment",
              "partial_payment",
              "paid",
            ]),
            amountPaid: z.number().nonnegative().default(0),
            reference: z.string().max(100).optional(),
            notes: z.string().max(2000).optional(),
          }),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const products = await Promise.all(
          input.items.map(item => db.getApparelProductById(item.productId))
        );
        for (let i = 0; i < products.length; i++) {
          if (!products[i])
            throw new TRPCError({
              code: "NOT_FOUND",
              message: `Product ${input.items[i].productId} not found — Royale Wear orders can only use existing listings.`,
            });
        }
        const subtotal = input.items.reduce((sum, item, idx) => {
          const product = products[idx]!;
          const basePrice = parseFloat(String(product.price));
          const discPct = product.discountPercent
            ? parseFloat(String(product.discountPercent))
            : 0;
          const finalPrice =
            discPct > 0 ? basePrice * (1 - discPct / 100) : basePrice;
          return sum + finalPrice * item.quantity;
        }, 0);
        const total = Math.round((subtotal + input.shipping.cost) * 100) / 100;
        validateOfflinePayment(input.payment, total);
        let normalizedContactPhone: string | undefined;
        if (input.contactPhone?.trim()) {
          try {
            normalizedContactPhone = normalizePhoneE164(input.contactPhone);
          } catch (error) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: error instanceof Error ? error.message : "Invalid contact phone number.",
            });
          }
        }

        const pool = await db.getRawPoolExport();
        if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const connection = await pool.getConnection();
        let client: any,
          orderId = 0;
        let clientToken: string | undefined;
        try {
          await connection.beginTransaction();
          ({ user: client, token: clientToken } = await findOrCreateUser(
            connection,
            input.client,
            "user"
          ));
          const orderNumber = "AFX-" + Date.now();
          const orderStatus = orderStatusForPayment(
            input.payment.paymentStatus,
            "awaiting_payment"
          );
          const [orderResult] = (await connection.execute(
            `INSERT INTO orders (clientId,orderNumber,subtotal,shippingCost,total,status,shippingAddress,shippingMethod,contactPhone,contactEmail,source,recordedByAdminId,offlineReference,paymentStatus,amountPaid) VALUES (?,?,?,?,?,?,?,?,?,?,'offline_pos',?,?,?,?)`,
            [
              client.id,
              orderNumber,
              subtotal.toFixed(2),
              input.shipping.cost,
              total,
              orderStatus,
              input.shipping.address,
              input.shipping.method,
              normalizedContactPhone ?? client.phone,
              input.contactEmail ?? null,
              ctx.user.id,
              input.payment.reference ?? null,
              input.payment.paymentStatus,
              input.payment.amountPaid,
            ]
          )) as any;
          orderId = orderResult.insertId;
          for (let i = 0; i < input.items.length; i++) {
            const item = input.items[i];
            const product = products[i]!;
            const unitPrice = parseFloat(String(product.price));
            const discPct = product.discountPercent
              ? parseFloat(String(product.discountPercent))
              : 0;
            const finalPrice =
              discPct > 0 ? unitPrice * (1 - discPct / 100) : unitPrice;
            const prodCost = product.productionCost
              ? parseFloat(String(product.productionCost))
              : 0;
            const profitPerUnit = finalPrice - prodCost;
            await connection.execute(
              `INSERT INTO orderItems (orderId,productId,quantity,size,color,pricePerUnit,discountPercent,productionCostSnapshot,profitSnapshot) VALUES (?,?,?,?,?,?,?,?,?)`,
              [
                orderId,
                item.productId,
                item.quantity,
                item.size ?? null,
                item.color ?? null,
                finalPrice.toFixed(2),
                discPct > 0 ? discPct : null,
                prodCost > 0 ? prodCost.toFixed(2) : null,
                (profitPerUnit * item.quantity).toFixed(2),
              ]
            );
          }
          if (clientToken)
            await connection.execute(
              `INSERT INTO onboardingReminders (subjectType,orderId,userId,recipientRole,stage,nextSendAt) VALUES ('order',?,?, 'client',0,DATE_ADD(NOW(),INTERVAL 24 HOUR))`,
              [orderId, client.id]
            );
          await connection.commit();
        } catch (error) {
          await connection.rollback();
          throw error;
        } finally {
          connection.release();
        }
        for (const item of input.items)
          db.deductProductInventory(item.productId, item.quantity).catch(
            () => {}
          );
        const invoiceToken = await ensureOrderInvoice(orderId, total, {
          amountPaid: input.payment.amountPaid,
          status: input.payment.paymentStatus,
        });
        const invoiceUrl = invoiceUrlForToken(invoiceToken!);
        const setupUrl = setupUrlForToken(ENV.appUrl, clientToken);
        const [emailResult, whatsAppResult] = await Promise.all([
          sendOfflineOrderInvite({
          toEmail: input.client.email,
          toName: input.client.name,
          orderId,
          items: input.items.map((item, idx) => ({
            name: products[idx]!.name,
            quantity: item.quantity,
            size: item.size,
            color: item.color,
            price: parseFloat(String(products[idx]!.price)),
          })),
          total,
          invoiceUrl,
          paymentStatus: input.payment.paymentStatus,
          amountPaid: input.payment.amountPaid,
          setupUrl,
          }).then(() => true).catch(() => false),
          sendOfflineWhatsApp({
            phone: client.phone,
            ...orderWhatsAppContent({
              name: client.name,
              orderId,
              total,
              paymentStatus: input.payment.paymentStatus,
              invoiceUrl,
              setupUrl,
              appUrl: ENV.appUrl,
            }),
          }),
        ]);
        return {
          success: true,
          orderId,
          invoiceUrl,
          clientCreated: !!clientToken,
          emailSent: emailResult,
          whatsappsSent: whatsAppResult.sent,
          whatsappsAttempted: whatsAppResult.attempted,
        };
      }),

    updateOfflineOrderPayment: protectedProcedure
      .input(
        z.object({
          orderId: z.number(),
          paymentStatus: z.enum([
            "awaiting_payment",
            "partial_payment",
            "paid",
          ]),
          amountPaid: z.number().nonnegative(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const pool = await db.getRawPoolExport();
        if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const [rows] = (await pool.execute(
          `SELECT o.*, i.publicToken, cu.email clientEmail, cu.name clientName, cu.phone clientPhone FROM orders o LEFT JOIN bookingInvoices i ON i.orderId=o.id JOIN users cu ON cu.id=o.clientId WHERE o.id=? AND o.source='offline_pos' LIMIT 1`,
          [input.orderId]
        )) as any;
        const order = rows?.[0];
        if (!order)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Offline order not found.",
          });
        const total = Number(order.total);
        validateOfflinePayment(input, total);
        const status = orderStatusForPayment(input.paymentStatus, order.status);
        await pool.execute(
          `UPDATE orders SET paymentStatus=?,amountPaid=?,status=? WHERE id=?`,
          [input.paymentStatus, input.amountPaid, status, input.orderId]
        );
        await pool.execute(
          `UPDATE bookingInvoices SET status=?,amountPaid=? WHERE orderId=?`,
          [input.paymentStatus, input.amountPaid, input.orderId]
        );
        const invoiceUrl = invoiceUrlForToken(order.publicToken);
        await sendOfflinePaymentUpdate({
          bookingId: input.orderId,
          listingTitle: order.orderNumber ?? `Order #${input.orderId}`,
          totalAmount: total,
          amountPaid: input.amountPaid,
          paymentStatus: input.paymentStatus,
          invoiceUrl,
          kind: "order",
          toEmail: order.clientEmail,
          toName: order.clientName,
        }).catch(() => {});
        const whatsAppResult = await sendOfflineWhatsApp({
          phone: order.clientPhone,
          ...paymentWhatsAppContent({
            kind: "order",
            id: input.orderId,
            total,
            amountPaid: input.amountPaid,
            invoiceUrl,
          }),
        });
        return { success: true, status, invoiceUrl, whatsappsSent: whatsAppResult.sent };
      }),
    getStats: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const [allUsers, allBookings, allOrders, allStays, allRides] =
        await Promise.all([
          db.getAllUsers(),
          db.getAllBookings(),
          db.getAllOrders(),
          db.getAllStays(),
          db.getAllRides(),
        ]);
      return {
        totalUsers: allUsers.length,
        totalBookings: allBookings.length,
        totalOrders: allOrders.length,
        totalStays: allStays.length,
        totalRides: allRides.length,
        totalListings: allStays.length + allRides.length,
        totalRevenue: "0",
        growthPercentage: 0,
      };
    }),

    getUsers: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return (await db.getAllUsers()).map((user: any) => safeUser(user));
    }),

    setUserRole: protectedProcedure
      .input(
        z.object({
          userId: z.number(),
          role: z.enum(["user", "host", "admin"]),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        if (input.userId === ctx.user.id)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Cannot change your own role",
          });
        const dbConn = await db.getDb();
        if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const { users } = await import("../drizzle/schema");
        const { eq } = await import("drizzle-orm");
        await dbConn
          .update(users)
          .set({ role: input.role })
          .where(eq(users.id, input.userId));
        return { success: true };
      }),

    getBookings: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return db.getAllBookings(100);
    }),

    getOrders: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return db.getAllOrders(100);
    }),

    getOrderWithItems: protectedProcedure
      .input(z.object({ orderId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const order = await db.getOrderById(input.orderId);
        const rawItems = await db.getOrderItems(input.orderId);
        // Enrich with product names
        const items = await Promise.all(
          rawItems.map(async item => {
            const product = await db.getApparelProductById(item.productId);
            const photos = Array.isArray(product?.photos)
              ? (product!.photos as string[])
              : [];
            return {
              ...item,
              productName: product?.name ?? `Product #${item.productId}`,
              productPhoto: photos[0] ?? null,
            };
          })
        );
        // Get client info (include phone)
        const client = order ? await db.getUserById(order.clientId) : null;
        return {
          order,
          items,
          client: client
            ? { ...client, phone: (client as any).phone ?? null }
            : null,
        };
      }),

    updateOrderTracking: protectedProcedure
      .input(z.object({ orderId: z.number(), trackingNumber: z.string() }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await db.updateOrderTracking(input.orderId, input.trackingNumber);
        return { success: true };
      }),

    updateOrderShipping: protectedProcedure
      .input(
        z.object({
          orderId: z.number(),
          shippingAddress: z.string().optional(),
          shippingMethod: z.string().optional(),
          shippingCost: z.number().optional(),
          total: z.number().optional(),
          contactPhone: z.string().optional(),
          contactEmail: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const order = await db.getOrderById(input.orderId);
        if (!order) throw new TRPCError({ code: "NOT_FOUND" });
        if (order.clientId !== ctx.user.id && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const { orderId, ...data } = input;
        await db.updateOrderShipping(orderId, data);
        return { success: true };
      }),

    getAllApparelProducts: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const dbConn = await db.getDb();
      if (!dbConn) return [];
      const { apparelProducts } = await import("../drizzle/schema");
      const { desc } = await import("drizzle-orm");
      return dbConn
        .select()
        .from(apparelProducts)
        .orderBy(desc(apparelProducts.createdAt));
    }),

    createApparelProduct: protectedProcedure
      .input(
        z.object({
          name: z.string().min(1),
          description: z.string().optional(),
          category: z.string().min(1),
          gender: z
            .enum(["male", "female", "kids", "unisex"])
            .default("unisex"),
          type: z.enum(["set", "item"]).default("item"),
          collectionId: z.number().optional(),
          sku: z.string().optional(),
          price: z.number().positive(),
          compareAtPrice: z.number().positive().optional(),
          discountPercent: z.number().min(0).max(100).optional(),
          sizes: z.array(z.string()).optional(),
          colors: z.array(z.string()).optional(),
          inventory: z.number().int().min(0).default(0),
          photos: z.array(z.string()).max(50).optional(),
          productionCost: z.number().nonnegative().optional(),
          componentIds: z
            .array(
              z.object({
                productId: z.number().nullable().optional(),
                customName: z.string().optional(),
                quantity: z.number().int().min(1),
                description: z.string().optional(),
                category: z.string().optional(),
                gender: z.enum(["male", "female", "kids", "unisex"]).optional(),
                price: z.number().positive().optional(),
                compareAtPrice: z.number().positive().nullable().optional(),
                discountPercent: z
                  .number()
                  .min(0)
                  .max(100)
                  .nullable()
                  .optional(),
                productionCost: z.number().nonnegative().nullable().optional(),
                sizes: z.array(z.string()).optional(),
                colors: z.array(z.string()).optional(),
              })
            )
            .optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const {
          compareAtPrice,
          productionCost,
          discountPercent,
          collectionId,
          sku,
          type,
          componentIds,
          ...rest
        } = input;
        const id = await db.insertApparelProduct({
          ...rest,
          vendorId: ctx.user.id,
          status: "active",
          type: type ?? "item",
          price: String(input.price),
          ...(collectionId ? { collectionId } : {}),
          ...(sku ? { sku } : {}),
          ...(compareAtPrice ? { compareAtPrice: String(compareAtPrice) } : {}),
          ...(discountPercent !== undefined
            ? { discountPercent: String(discountPercent) }
            : {}),
          ...(productionCost !== undefined
            ? { productionCost: String(productionCost) }
            : {}),
        } as any);
        // Save set components
        if (type === "set" && componentIds?.length) {
          for (const comp of componentIds) {
            await db.insertSetComponent({
              setProductId: id,
              childProductId: comp.productId ?? undefined,
              customName: comp.customName ?? undefined,
              quantity: comp.quantity,
              description: comp.description ?? undefined,
              category: comp.category ?? undefined,
              gender: comp.gender ?? undefined,
              price: comp.price !== undefined ? String(comp.price) : undefined,
              compareAtPrice:
                comp.compareAtPrice != null
                  ? String(comp.compareAtPrice)
                  : undefined,
              discountPercent:
                comp.discountPercent != null
                  ? String(comp.discountPercent)
                  : undefined,
              productionCost:
                comp.productionCost != null
                  ? String(comp.productionCost)
                  : undefined,
              sizesJson: comp.sizes ?? undefined,
              colorsJson: comp.colors ?? undefined,
            } as any);
          }
        }
        return { success: true, id };
      }),

    deleteApparelProduct: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const dbConn = await db.getDb();
        if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const { apparelProducts } = await import("../drizzle/schema");
        const { eq } = await import("drizzle-orm");
        await dbConn
          .delete(apparelProducts)
          .where(eq(apparelProducts.id, input.id));
        return { success: true };
      }),

    toggleApparelStatus: protectedProcedure
      .input(
        z.object({
          id: z.number(),
          status: z.enum(["active", "draft", "inactive"]),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await db.updateApparelStatus(input.id, input.status as any);
        return { success: true };
      }),

    updateApparelProduct: protectedProcedure
      .input(
        z.object({
          id: z.number(),
          name: z.string().min(1).optional(),
          description: z.string().optional(),
          category: z.string().optional(),
          gender: z.enum(["male", "female", "kids", "unisex"]).optional(),
          type: z.enum(["set", "item"]).optional(),
          collectionId: z.number().nullable().optional(),
          sku: z.string().nullable().optional(),
          price: z.number().positive().optional(),
          compareAtPrice: z.number().nullable().optional(),
          discountPercent: z.number().min(0).max(100).nullable().optional(),
          inventory: z.number().int().min(0).optional(),
          sizes: z.array(z.string()).optional(),
          colors: z.array(z.string()).optional(),
          photos: z.array(z.string()).max(50).optional(),
          status: z.enum(["active", "draft", "inactive"]).optional(),
          productionCost: z.number().nonnegative().nullable().optional(),
          componentIds: z
            .array(
              z.object({
                productId: z.number().nullable().optional(),
                customName: z.string().optional(),
                quantity: z.number().int().min(1),
                description: z.string().optional(),
                category: z.string().optional(),
                gender: z.enum(["male", "female", "kids", "unisex"]).optional(),
                price: z.number().positive().optional(),
                compareAtPrice: z.number().positive().nullable().optional(),
                discountPercent: z
                  .number()
                  .min(0)
                  .max(100)
                  .nullable()
                  .optional(),
                productionCost: z.number().nonnegative().nullable().optional(),
                sizes: z.array(z.string()).optional(),
                colors: z.array(z.string()).optional(),
              })
            )
            .optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const {
          id,
          price,
          compareAtPrice,
          productionCost,
          discountPercent,
          collectionId,
          sku,
          type,
          componentIds,
          ...rest
        } = input;
        await db.updateApparelProduct(id, {
          ...rest,
          ...(type !== undefined ? { type } : {}),
          ...(collectionId !== undefined
            ? { collectionId: collectionId ?? undefined }
            : {}),
          ...(sku !== undefined ? { sku: sku ?? undefined } : {}),
          ...(price !== undefined ? { price: String(price) } : {}),
          ...(compareAtPrice !== undefined
            ? { compareAtPrice: compareAtPrice ? String(compareAtPrice) : null }
            : {}),
          ...(discountPercent !== undefined
            ? {
                discountPercent:
                  discountPercent !== null ? String(discountPercent) : null,
              }
            : {}),
          ...(productionCost !== undefined
            ? {
                productionCost:
                  productionCost !== null ? String(productionCost) : null,
              }
            : {}),
        });
        // Replace set components if provided
        if (componentIds !== undefined) {
          await db.deleteSetComponents(id);
          if (componentIds.length) {
            for (const comp of componentIds) {
              await db.insertSetComponent({
                setProductId: id,
                childProductId: comp.productId ?? undefined,
                customName: comp.customName ?? undefined,
                quantity: comp.quantity,
                description: comp.description ?? undefined,
                category: comp.category ?? undefined,
                gender: comp.gender ?? undefined,
                price:
                  comp.price !== undefined ? String(comp.price) : undefined,
                compareAtPrice:
                  comp.compareAtPrice != null
                    ? String(comp.compareAtPrice)
                    : undefined,
                discountPercent:
                  comp.discountPercent != null
                    ? String(comp.discountPercent)
                    : undefined,
                productionCost:
                  comp.productionCost != null
                    ? String(comp.productionCost)
                    : undefined,
                sizesJson: comp.sizes ?? undefined,
                colorsJson: comp.colors ?? undefined,
              } as any);
            }
          }
        }
        const activated = await db.activateCompleteDraftListings();
        return { success: true, activated: activated.wear > 0 };
      }),

    runMigration0011: protectedProcedure.mutation(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      try {
        await dbConn.execute(
          "ALTER TABLE `setComponents` MODIFY COLUMN `childProductId` INT NULL" as any
        );
      } catch {}
      try {
        await dbConn.execute(
          "ALTER TABLE `setComponents` ADD COLUMN `customName` VARCHAR(255) NULL AFTER `childProductId`" as any
        );
      } catch {}
      return { success: true };
    }),

    // ── Collection admin endpoints ────────────────────────────────────────────
    getAllCollections: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return db.getAllCollections();
    }),

    createCollection: protectedProcedure
      .input(
        z.object({
          name: z.string().min(1),
          description: z.string().optional(),
          coverImages: z.array(z.string()).optional(),
          status: z.enum(["draft", "active", "inactive"]).default("active"),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const id = await db.insertCollection({
          ...input,
          coverImages: input.coverImages ?? [],
        });
        return { success: true, id };
      }),

    updateCollection: protectedProcedure
      .input(
        z.object({
          id: z.number(),
          name: z.string().min(1).optional(),
          description: z.string().optional(),
          coverImages: z.array(z.string()).optional(),
          status: z.enum(["draft", "active", "inactive"]).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const { id, ...rest } = input;
        await db.updateCollection(id, rest);
        return { success: true };
      }),

    deleteCollection: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await db.deleteCollection(input.id);
        return { success: true };
      }),

    approveListing: protectedProcedure
      .input(
        z.object({ type: z.enum(["stay", "ride", "apparel"]), id: z.number() })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        if (input.type === "stay") {
          await db.updateStayStatus(input.id, "active");
          try {
            const stay = await db.getStayById(input.id);
            if (stay) {
              const host = await db.getUserById((stay as any).hostId);
              if (host?.email) {
                sendListingActivatedToHost({
                  toEmail: host.email,
                  toName: host.name ?? "",
                  listingTitle: (stay as any).title ?? "Your Stay",
                  listingType: "stay",
                }).catch(() => {});
              }
              await db.insertNotification({
                userId: (stay as any).hostId,
                type: "listing_approved",
                title: "Listing Approved!",
                message: `Your stay listing "${(stay as any).title}" is now live and visible to guests.`,
                relatedId: input.id,
              });
            }
          } catch {}
        } else if (input.type === "ride") {
          await db.updateRideStatus(input.id, "active");
          try {
            const ride = await db.getRideById(input.id);
            if (ride) {
              const host = await db.getUserById((ride as any).hostId);
              if (host?.email) {
                sendListingActivatedToHost({
                  toEmail: host.email,
                  toName: host.name ?? "",
                  listingTitle: (ride as any).title ?? "Your Ride",
                  listingType: "ride",
                }).catch(() => {});
              }
              await db.insertNotification({
                userId: (ride as any).hostId,
                type: "listing_approved",
                title: "Listing Approved!",
                message: `Your ride listing "${(ride as any).title}" is now live and visible to guests.`,
                relatedId: input.id,
              });
            }
          } catch {}
        } else {
          await db.updateApparelStatus(input.id, "active");
        }
        return { success: true };
      }),

    rejectListing: protectedProcedure
      .input(
        z.object({ type: z.enum(["stay", "ride", "apparel"]), id: z.number() })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        if (input.type === "stay")
          await db.updateStayStatus(input.id, "inactive");
        else if (input.type === "ride")
          await db.updateRideStatus(input.id, "inactive");
        else await db.updateApparelStatus(input.id, "inactive");
        return { success: true };
      }),

    updateOrderStatus: protectedProcedure
      .input(
        z.object({
          orderId: z.number(),
          status: z.enum([
            "pending",
            "processing",
            "ready_for_delivery",
            "shipped",
            "delivered",
            "cancelled",
          ]),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await db.updateOrderStatus(input.orderId, input.status);
        // Clear commission when order delivered
        if (input.status === "delivered") {
          try {
            await db.clearCommission(input.orderId, "order");
            // Notify referrer
            const order = await db.getOrderById(input.orderId);
            if (order) {
              const ref = await db.getReferralByReferredUser(order.clientId);
              if (ref) {
                const referrer = await db.getUserById(ref.referrerId);
                const comms = await db.getUserCommissions(ref.referrerId);
                const comm = comms.find(
                  (c: any) =>
                    c.entityId === input.orderId &&
                    c.type === "order" &&
                    c.status === "cleared"
                );
                if (referrer && comm) {
                  const u = await db.getUserById(ref.referrerId);
                  const balance = parseFloat(
                    String((u as any)?.referralBalance ?? 0)
                  );
                  const code = await db.ensureUserReferralCode(
                    ref.referrerId,
                    referrer.name ?? ""
                  );
                  sendCommissionCleared({
                    toEmail: referrer.email ?? "",
                    toName: referrer.name ?? "",
                    amount: parseFloat(String(comm.amount)),
                    source: `Order #${order.orderNumber}`,
                    balance,
                    referralCode: code,
                  }).catch(() => {});
                  // In-app notification
                  await db.insertNotification({
                    userId: ref.referrerId,
                    type: "commission_cleared",
                    title: "Commission Earned! 💰",
                    message: `KSh ${parseFloat(String(comm.amount)).toLocaleString()} referral commission cleared from Order #${order.orderNumber}`,
                    relatedId: input.orderId,
                  });
                  // Check milestones
                  const newMs = await db.checkAndUnlockMilestones(
                    ref.referrerId
                  );
                  for (const { milestone, isNew } of newMs) {
                    if (isNew && referrer.email) {
                      sendMilestoneUnlocked({
                        toEmail: referrer.email,
                        toName: referrer.name ?? "",
                        milestoneName: milestone.name,
                        badge: milestone.badgeName ?? "🏆",
                        bonusAmount: parseFloat(
                          String(milestone.bonusAmount ?? 0)
                        ),
                        referralCode: code,
                      }).catch(() => {});
                    }
                  }
                }
              }
            }
          } catch {
            /* non-critical */
          }
        }
        return { success: true };
      }),

    getAllStays: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const stayList = await db.getAllStays();
      const hostIds = [
        ...new Set(stayList.map((s: any) => s.hostId).filter(Boolean)),
      ];
      const hosts = await Promise.all(
        hostIds.map((id: number) => db.getUserById(id))
      );
      const hostMap = Object.fromEntries(
        hosts.filter(Boolean).map((h: any) => [h.id, h])
      );
      return stayList.map((s: any) => ({
        ...s,
        hostName: hostMap[s.hostId]?.name ?? null,
        hostEmail: hostMap[s.hostId]?.email ?? null,
        hostPhone: hostMap[s.hostId]?.phone ?? null,
      }));
    }),

    updateStay: protectedProcedure
      .input(
        z.object({
          id: z.number(),
          platformMarkup: z
            .number()
            .finite()
            .min(0)
            .max(9999999)
            .multipleOf(0.01)
            .optional(),
          title: z.string().optional(),
          description: z.string().optional(),
          location: z.string().optional(),
          pricePerNight: z.number().positive().optional(),
          minimumBookingDays: z.number().int().min(1).max(365).optional(),
          status: z.enum(["draft", "active", "inactive"]).optional(),
          maxGuests: z.number().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const { id, ...data } = input;
        await db.updateStay(id, data as any);
        const activated = await db.activateCompleteDraftListings();
        return { success: true, activated: activated.stays > 0 };
      }),

    deleteStay: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await db.adminDeleteStay(input.id);
        return { success: true };
      }),

    // Admin creates a stay listing on behalf of a host
    createStayForHost: protectedProcedure
      .input(
        z.object({
          hostId: z.number(),
          title: z.string().min(1),
          description: z.string().optional(),
          location: z.string().min(1),
          pricePerNight: z.number().positive(),
          minimumBookingDays: z.number().int().min(1).max(365),
          maxGuests: z.number().int().positive(),
          bedrooms: z.number().int().optional(),
          bathrooms: z.number().int().optional(),
          amenities: z.array(z.string()).optional(),
          photos: z.array(z.string()).max(50).optional(),
          status: z.enum(["draft", "active", "inactive"]).default("active"),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const { hostId, ...rest } = input;
        const insertId = await db.insertStay({
          ...rest,
          hostId,
          pricePerNight: String(rest.pricePerNight),
          status: rest.status,
        });
        return { success: true, id: insertId };
      }),

    // Admin creates a ride listing on behalf of a host
    createRideForHost: protectedProcedure
      .input(
        z.object({
          hostId: z.number(),
          title: z.string().min(1),
          make: z.string().min(1),
          model: z.string().min(1),
          year: z.number().int().optional(),
          pricePerDay: z.number().positive(),
          minimumBookingDays: z.number().int().min(1).max(365),
          seats: z.number().int().optional(),
          vehicleType: z.string().optional(),
          description: z.string().optional(),
          location: z.string().optional(),
          photos: z.array(z.string()).max(50).optional(),
          withDriverAvailable: z.boolean().optional(),
          withDriverPrice: z.number().optional(),
          status: z.enum(["draft", "active", "inactive"]).default("active"),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const { hostId, ...rest } = input;
        const insertId = await db.insertRide({
          ...rest,
          hostId,
          pricePerDay: String(rest.pricePerDay),
          withDriverAvailable: rest.withDriverAvailable ?? false,
          withDriverPrice: rest.withDriverPrice ?? 0,
          status: rest.status,
        } as any);
        return { success: true, id: insertId };
      }),

    getAllRides: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const rideList = await db.getAllRides();
      const hostIds = [
        ...new Set(rideList.map((r: any) => r.hostId).filter(Boolean)),
      ];
      const hosts = await Promise.all(
        hostIds.map((id: number) => db.getUserById(id))
      );
      const hostMap = Object.fromEntries(
        hosts.filter(Boolean).map((h: any) => [h.id, h])
      );
      return rideList.map((r: any) => ({
        ...r,
        hostName: hostMap[r.hostId]?.name ?? null,
        hostEmail: hostMap[r.hostId]?.email ?? null,
        hostPhone: hostMap[r.hostId]?.phone ?? null,
      }));
    }),

    updateRide: protectedProcedure
      .input(
        z.object({
          id: z.number(),
          platformMarkup: z
            .number()
            .finite()
            .min(0)
            .max(9999999)
            .multipleOf(0.01)
            .optional(),
          title: z.string().optional(),
          pricePerDay: z.number().positive().optional(),
          minimumBookingDays: z.number().int().min(1).max(365).optional(),
          status: z.enum(["draft", "active", "inactive"]).optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const { id, ...data } = input;
        await db.adminUpdateRide(id, data as any);
        const activated = await db.activateCompleteDraftListings();
        return { success: true, activated: activated.rides > 0 };
      }),

    deleteRide: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await db.adminDeleteRide(input.id);
        return { success: true };
      }),

    getAllEscrow: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return db.getAllEscrow();
    }),

    releaseEscrow: protectedProcedure
      .input(z.object({ escrowId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        // Get escrow before releasing to know the booking/type
        const escrowRows = await (async () => {
          try {
            return (await db.getAllEscrow()).filter(
              (e: any) => e.id === input.escrowId
            );
          } catch {
            return [];
          }
        })();
        const escrow = escrowRows[0] as any;
        const ok = await db.releaseEscrowToHost(input.escrowId);
        if (!ok)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Cannot release this escrow",
          });
        // Clear referral commission for this booking
        if (escrow?.relatedId) {
          try {
            const bookingId = escrow.relatedId;
            const booking = await db.getBookingById(bookingId);
            if (booking) {
              const bType =
                booking.type === "stay" ? "booking_stay" : "booking_ride";
              await db.clearCommission(bookingId, bType);
              const ref = await db.getReferralByReferredUser(booking.clientId);
              if (ref) {
                const referrer = await db.getUserById(ref.referrerId);
                const comms = await db.getUserCommissions(ref.referrerId);
                const comm = comms.find(
                  (c: any) =>
                    c.entityId === bookingId &&
                    c.type === bType &&
                    c.status === "cleared"
                );
                if (referrer && comm) {
                  const u = await db.getUserById(ref.referrerId);
                  const balance = parseFloat(
                    String((u as any)?.referralBalance ?? 0)
                  );
                  const code = await db.ensureUserReferralCode(
                    ref.referrerId,
                    referrer.name ?? ""
                  );
                  const label =
                    booking.type === "stay" ? "Stay booking" : "Ride booking";
                  // Email
                  sendCommissionCleared({
                    toEmail: referrer.email ?? "",
                    toName: referrer.name ?? "",
                    amount: parseFloat(String(comm.amount)),
                    source: `${label} #${bookingId}`,
                    balance,
                    referralCode: code,
                  }).catch(() => {});
                  // In-app notification
                  await db.insertNotification({
                    userId: ref.referrerId,
                    type: "commission_cleared",
                    title: "Commission Earned! 💰",
                    message: `KSh ${parseFloat(String(comm.amount)).toLocaleString()} referral commission cleared from ${label} #${bookingId}`,
                    relatedId: bookingId,
                  });
                  // Milestones
                  const newMs = await db.checkAndUnlockMilestones(
                    ref.referrerId
                  );
                  for (const { milestone, isNew } of newMs) {
                    if (isNew && referrer.email) {
                      sendMilestoneUnlocked({
                        toEmail: referrer.email,
                        toName: referrer.name ?? "",
                        milestoneName: milestone.name,
                        badge: milestone.badgeName ?? "🏆",
                        bonusAmount: parseFloat(
                          String(milestone.bonusAmount ?? 0)
                        ),
                        referralCode: code,
                      }).catch(() => {});
                    }
                  }
                }
              }
            }
          } catch (e: any) {
            console.error("[escrow-commission]", e?.message);
          }
        }
        return { success: true };
      }),

    getAllWithdrawals: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return db.getAllWithdrawalRequests();
    }),

    updateWithdrawalStatus: protectedProcedure
      .input(
        z.object({
          id: z.number(),
          status: z.enum(["pending", "processing", "completed", "rejected"]),
          notes: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await db.updateWithdrawalStatus(input.id, input.status, input.notes);
        // Notify host if final status
        if (input.status === "completed" || input.status === "rejected") {
          try {
            const requests = await db.getWithdrawalRequests(0); // all
            const req = (requests as any[]).find((r: any) => r.id === input.id);
            if (req) {
              const host = await db.getUserById(req.hostId);
              if (host?.email) {
                sendWithdrawalProcessed({
                  toEmail: host.email,
                  toName: host.name ?? "",
                  amount: parseFloat(String(req.amount)),
                  method: req.method,
                  status: input.status as "completed" | "rejected",
                  notes: input.notes,
                }).catch(() => {});
              }
            }
          } catch {
            /* non-critical */
          }
        }
        return { success: true };
      }),

    // Analytics
    getAnalytics: protectedProcedure
      .input(
        z.object({ period: z.enum(["day", "week", "month", "year", "5years"]) })
      )
      .query(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        return db.getAdminAnalytics(input.period);
      }),

    createExpense: protectedProcedure
      .input(
        z.object({
          category: z.string().min(1),
          description: z.string().optional(),
          amount: z.number().positive(),
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await db.insertCompanyExpense(input);
        return { success: true };
      }),

    deleteExpense: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await db.deleteCompanyExpense(input.id);
        return { success: true };
      }),

    notifyHost: protectedProcedure
      .input(
        z.object({
          hostId: z.number(),
          listingTitle: z.string().optional(),
          message: z.string().min(1).max(3000),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const host = await db.getUserById(input.hostId);
        if (!host)
          throw new TRPCError({ code: "NOT_FOUND", message: "Host not found" });
        if (!host.email)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Host has no email address",
          });
        await sendAdminToHostNotification({
          toEmail: host.email,
          toName: host.name ?? "Host",
          listingTitle: input.listingTitle,
          message: input.message,
        });
        return { ok: true };
      }),

    sendWelcomeEmails: protectedProcedure.mutation(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const users = await db.getAllUsers();
      let sent = 0;
      let failed = 0;
      for (const user of users as any[]) {
        if (!user.email) {
          failed++;
          continue;
        }
        try {
          await sendWelcomeEmail(
            user.email,
            user.name ?? user.email.split("@")[0]
          );
          sent++;
        } catch {
          failed++;
        }
        // Small delay to avoid SMTP rate limits
        await new Promise(r => setTimeout(r, 300));
      }
      return { sent, failed, total: users.length };
    }),

    deleteAllOrders: protectedProcedure.mutation(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const dbConn = await db.getDb();
      if (!dbConn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      const { orders, orderItems, referralCommissions } = await import(
        "../drizzle/schema"
      );
      await dbConn
        .delete(referralCommissions)
        .where(
          (await import("drizzle-orm"))
            .sql`${referralCommissions.type} = 'order'`
        );
      await dbConn.delete(orderItems);
      await dbConn.delete(orders);
      return { success: true };
    }),
  }),

  // BROADCAST — Bulk messaging across channels
  broadcast: router({
    getChannelStatus: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return broadcastChannelsStatus();
    }),

    getTemplates: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return fetchWhatsAppTemplates();
    }),

    sendTemplate: protectedProcedure
      .input(
        z.object({
          phones: z.array(z.string()).min(1),
          templateName: z.string(),
          languageCode: z.string().default("en"),
          bodyText: z.string().optional(), // variable substitution for {{1}} etc.
          audience: z
            .enum(["all", "hosts", "users_only", "imported"])
            .optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const waDelay = () =>
          new Promise(r => setTimeout(r, 2000 + Math.random() * 2000));
        let sent = 0;
        let failed = 0;
        const components = input.bodyText
          ? [
              {
                type: "body",
                parameters: [{ type: "text", text: input.bodyText }],
              },
            ]
          : undefined;
        for (let i = 0; i < input.phones.length; i++) {
          const r = await sendWhatsAppTemplate(
            input.phones[i],
            input.templateName,
            input.languageCode,
            components
          );
          if (r.ok) sent++;
          else failed++;
          if (i % 20 === 19) await new Promise(r => setTimeout(r, 30000));
          else await waDelay();
        }
        return { sent, failed };
      }),

    getSettings: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const dbSettings = await db.getAllAppSettings();
      // Merge DB settings with env vars — DB takes priority, env is fallback
      const get = (key: string) => dbSettings[key] || process.env[key] || "";
      const mask = (v: string) =>
        v ? v.slice(0, 6) + "•".repeat(Math.max(0, v.length - 6)) : "";
      const waPhoneId = get("WHATSAPP_PHONE_NUMBER_ID");
      const waToken = get("WHATSAPP_ACCESS_TOKEN");
      const atKey = get("AT_API_KEY");
      const atUser = get("AT_USERNAME");
      const atSender = get("AT_SENDER_ID");
      const fbToken = get("FB_PAGE_ACCESS_TOKEN");
      return {
        WHATSAPP_PHONE_NUMBER_ID: waPhoneId,
        WHATSAPP_ACCESS_TOKEN: mask(waToken),
        AT_API_KEY: mask(atKey),
        AT_USERNAME: atUser,
        AT_SENDER_ID: atSender,
        FB_PAGE_ACCESS_TOKEN: mask(fbToken),
        FB_VERIFY_TOKEN: get("FB_VERIFY_TOKEN"),
        FB_APP_SECRET: get("FB_APP_SECRET") ? "••••••••" : "",
        GOOGLE_OAUTH_CLIENT_ID: get("GOOGLE_OAUTH_CLIENT_ID"),
        configured: {
          whatsapp: !!(waPhoneId && waToken),
          sms: !!(atKey && atUser),
          facebook: !!fbToken,
        },
      };
    }),

    saveSettings: protectedProcedure
      .input(
        z.object({
          WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
          WHATSAPP_ACCESS_TOKEN: z.string().optional(),
          AT_API_KEY: z.string().optional(),
          AT_USERNAME: z.string().optional(),
          AT_SENDER_ID: z.string().optional(),
          FB_PAGE_ACCESS_TOKEN: z.string().optional(),
          FB_APP_SECRET: z.string().optional(),
          FB_VERIFY_TOKEN: z.string().optional(),
          GOOGLE_OAUTH_CLIENT_ID: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const entries = Object.entries(input) as [string, string | undefined][];
        for (const [key, value] of entries) {
          // Don't overwrite with masked placeholder values
          if (value && !value.includes("•")) {
            await db.setAppSetting(key, value.trim());
          }
        }
        return { success: true };
      }),

    send: protectedProcedure
      .input(
        z.object({
          subject: z.string().min(0).max(200), // empty allowed when using a template
          message: z.string().min(0).max(5000), // empty allowed when using a template
          channels: z
            .array(z.enum(["email", "whatsapp", "sms", "facebook"]))
            .min(1),
          audience: z.enum(["all", "hosts", "users_only", "imported"]),
          importedPhones: z.array(z.string()).optional(),
          listIds: z.array(z.number()).optional(), // contact lists to send to
          facebookPsids: z.array(z.string()).optional(),
          mediaUrl: z.string().optional(),
          mediaType: z.enum(["image", "document", "video", "audio"]).optional(),
          buttons: z
            .array(
              z.object({
                type: z.enum(["quick_reply", "url", "phone", "copy_code"]),
                text: z.string(),
                url: z.string().optional(),
                phone: z.string().optional(),
                code: z.string().optional(),
              })
            )
            .optional(),
          templateName: z.string().optional(),
          templateLanguage: z.string().optional(),
          templateBodyVar: z.string().optional(),
          templateHeaderImageUrl: z.string().optional(), // public URL for IMAGE header templates (required)
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });

        const waDelay = () =>
          new Promise(r => setTimeout(r, 2000 + Math.random() * 2000));
        const BATCH_SIZE = 20;
        const BATCH_PAUSE = 30000;
        const results = {
          email: { sent: 0, failed: 0 },
          whatsapp: { sent: 0, failed: 0 },
          sms: { sent: 0, failed: 0 },
          facebook: { sent: 0, failed: 0 },
        };

        // Collect all WA numbers to estimate cost
        const waPhones: string[] = [];
        if (
          input.audience !== "imported" &&
          input.channels.includes("whatsapp")
        ) {
          const all = (await db.getAllUsers()) as any[];
          let recips = all;
          if (input.audience === "hosts")
            recips = all.filter(u => u.role === "host");
          if (input.audience === "users_only")
            recips = all.filter(u => u.role === "user");
          waPhones.push(
            ...recips.filter(u => u.phone).map((u: any) => u.phone)
          );
        }
        if (input.importedPhones?.length)
          waPhones.push(...input.importedPhones);
        // Load contacts from selected lists
        if (input.listIds?.length) {
          for (const listId of input.listIds) {
            const members = (await getWaContactListMembers(listId)) as any[];
            waPhones.push(
              ...members.filter(m => m.phone).map((m: any) => m.phone)
            );
          }
        }

        // DEDUPLICATE — normalise and remove duplicates so no one gets two messages
        const normaliseForDedup = (p: string) => {
          try { return normalizePhoneE164(p).slice(1); }
          catch { return `invalid:${p.trim()}`; }
        };
        const seenPhones = new Set<string>();
        const uniqueWaPhones = waPhones.filter(p => {
          const n = normaliseForDedup(p);
          if (seenPhones.has(n)) return false;
          seenPhones.add(n);
          return true;
        });
        // Replace waPhones with deduplicated list
        waPhones.length = 0;
        waPhones.push(...uniqueWaPhones);

        // Create campaign record
        const totalWa = waPhones.length;
        const costUsd = totalWa * WA_PRICE_MARKETING;
        const costKes = costUsd * USD_TO_KES;
        const campaignId =
          input.channels.includes("whatsapp") && totalWa > 0
            ? await createWaCampaign({
                name: input.subject,
                messagePreview: input.message.slice(0, 200),
                total: totalWa,
                costUsd,
                costKes,
              })
            : null;

        // Helper to send WA and record
        let waCount = 0;
        const waErrors: string[] = [];
        const sendWa = async (phone: string, text: string) => {
          const media =
            input.mediaUrl && input.mediaType
              ? { type: input.mediaType, url: input.mediaUrl, caption: text }
              : undefined;
          // If a template is selected, use sendWhatsAppTemplate (proper approved template send)
          let r: { ok: boolean; error?: string; wamid?: string };
          if (input.templateName) {
            const components: any[] = [];
            // Header image — REQUIRED for IMAGE header templates
            // Must be a publicly accessible URL (uploaded to our server or admin-provided public URL)
            if (input.templateHeaderImageUrl) {
              components.push({
                type: "header",
                parameters: [
                  {
                    type: "image",
                    image: { link: input.templateHeaderImageUrl },
                  },
                ],
              });
            }
            // Body variable — only if template body has {{1}} AND admin filled it in
            if (input.templateBodyVar && input.templateBodyVar.trim()) {
              components.push({
                type: "body",
                parameters: [
                  { type: "text", text: input.templateBodyVar.trim() },
                ],
              });
            }
            r = await sendWhatsAppTemplate(
              phone,
              input.templateName,
              input.templateLanguage ?? "en",
              components.length > 0 ? components : undefined
            );
          } else if (input.buttons?.length && !media) {
            r = await sendWhatsAppInteractive(
              phone,
              text,
              input.buttons as any,
              input.subject !== text ? input.subject : undefined
            );
          } else {
            r = await sendWhatsApp(phone, text, media);
          }
          if (r.ok) {
            results.whatsapp.sent++;
            if (campaignId)
              await recordWaMessage(campaignId, phone, r.wamid ?? null);
            await upsertWaContact(phone, undefined, undefined, "broadcast");
            // Store outgoing message in inbox so admin can see sent messages
            const inboxMsg = input.templateName
              ? `[Template: ${input.templateName}]\n${input.message || ""}`
              : text;
            // Look up saved contact name to show in inbox
            const pool2 = await db.getRawPoolExport();
            let contactName: string | null = null;
            if (pool2) {
              const [cr] = (await pool2.execute(
                "SELECT name FROM waContacts WHERE phone=? LIMIT 1",
                [phone.replace(/^\+/, "")]
              )) as any;
              contactName = (cr as any[])[0]?.name ?? null;
            }
            insertInboxMessage({
              channel: "whatsapp",
              senderId: phone,
              senderName: contactName ?? undefined,
              message: inboxMsg,
              direction: "out",
              status: "replied",
            }).catch(() => {});
          } else {
            results.whatsapp.failed++;
            const errMsg = r.error ?? "Unknown error";
            const cleanPhone = phone.replace(/^\+/, "");
            waErrors.push(`+${cleanPhone}: ${errMsg}`);
            console.error(`[WA send failed] +${phone}: ${errMsg}`);
            if (campaignId) await recordWaFailed(campaignId, phone);
          }
          waCount++;
          if (waCount % BATCH_SIZE === 0)
            await new Promise(r => setTimeout(r, BATCH_PAUSE));
          else await waDelay();
        };

        // ── Email & SMS to registered users ──────────────────────────────────
        const seenEmails = new Set<string>();
        if (
          input.audience !== "imported" &&
          (input.channels.includes("email") || input.channels.includes("sms"))
        ) {
          const allUsers = (await db.getAllUsers()) as any[];
          let recipients = allUsers;
          if (input.audience === "hosts")
            recipients = allUsers.filter(u => u.role === "host");
          if (input.audience === "users_only")
            recipients = allUsers.filter(u => u.role === "user");

          for (const user of recipients) {
            const pctx = {
              name: user.name,
              email: user.email,
              phone: user.phone,
            };
            const subject = personalise(input.subject, pctx);
            const body = personalise(input.message, pctx);
            if (
              input.channels.includes("email") &&
              user.email &&
              !seenEmails.has(user.email)
            ) {
              seenEmails.add(user.email);
              try {
                await sendBroadcastEmail({
                  toEmail: user.email,
                  toName: user.name ?? user.email.split("@")[0],
                  subject,
                  body,
                  skipWhatsApp: input.channels.includes("whatsapp"),
                });
                results.email.sent++;
              } catch {
                results.email.failed++;
              }
              await new Promise(r => setTimeout(r, 300));
            }
            if (input.channels.includes("sms") && user.phone) {
              const r = await sendSms(user.phone, `${subject}\n\n${body}`);
              if (r.ok) results.sms.sent++;
              else results.sms.failed++;
              await new Promise(r => setTimeout(r, 300));
            }
          }
        }

        // ── WhatsApp — run in background for large lists to avoid HTTP timeout ──
        const waSendText = input.templateName
          ? ""
          : (() => {
              const s = personalise(input.subject, {});
              const b = personalise(input.message, {});
              return input.subject ? `*${s}*\n\n${b}` : b;
            })();

        const runWaSends = async () => {
          for (const phone of waPhones) {
            // Check if campaign was cancelled/stopped by admin
            if (campaignId && cancelledCampaigns.has(campaignId)) {
              console.log(
                `[broadcast] Campaign ${campaignId} was stopped after ${results.whatsapp.sent} sends`
              );
              break;
            }
            await sendWa(phone, waSendText);
          }
          if (campaignId) {
            cancelledCampaigns.delete(campaignId); // cleanup
            const finalStatus = cancelledCampaigns.has(campaignId)
              ? "failed"
              : results.whatsapp.failed === waPhones.length
                ? "failed"
                : "completed";
            await updateWaCampaignStatus(campaignId, finalStatus);
            if (costKes > 0 && results.whatsapp.sent > 0) {
              const actualCost = Math.round(
                results.whatsapp.sent * WA_PRICE_MARKETING * USD_TO_KES
              );
              const today = new Date().toISOString().slice(0, 10);
              db.insertCompanyExpense({
                category: "WhatsApp Marketing",
                description: `Campaign: ${input.subject || input.templateName} (${results.whatsapp.sent} msgs sent)`,
                amount: actualCost,
                date: today,
              }).catch(() => {});
            }
          }
        };

        if (input.channels.includes("whatsapp") && waPhones.length > 0) {
          if (waPhones.length <= 10) {
            // Small list — send synchronously so we can return accurate results
            await runWaSends();
          } else {
            // Large list — fire and forget, return campaign ID for client to poll progress
            setImmediate(() =>
              runWaSends().catch(e =>
                console.error("[broadcast bg]", e?.message)
              )
            );
            results.whatsapp.sent = 0; // will be updated async
          }
        }

        if (
          input.channels.includes("facebook") &&
          input.facebookPsids?.length
        ) {
          const subject = personalise(input.subject, {});
          const body = personalise(input.message, {});
          for (const psid of input.facebookPsids) {
            const r = await sendFacebookMessage(psid, `${subject}\n\n${body}`);
            if (r.ok) results.facebook.sent++;
            else results.facebook.failed++;
            await new Promise(r => setTimeout(r, 500));
          }
        }

        // For small lists, campaign is already completed. For large lists it runs in bg.
        if (waPhones.length <= 10 && campaignId) {
          await updateWaCampaignStatus(campaignId, "completed");
          if (costKes > 0) {
            const today = new Date().toISOString().slice(0, 10);
            db.insertCompanyExpense({
              category: "WhatsApp Marketing",
              description: `Campaign: ${input.subject || input.templateName} (${results.whatsapp.sent} msgs)`,
              amount: Math.round(costKes),
              date: today,
            }).catch(() => {});
          }
        }

        const totalRecipients =
          totalWa +
          results.email.sent +
          results.email.failed +
          results.sms.sent +
          results.sms.failed +
          results.facebook.sent +
          results.facebook.failed;
        const isBackground =
          input.channels.includes("whatsapp") && waPhones.length > 10;
        return {
          success: true,
          results,
          totalRecipients: totalWa || totalRecipients,
          campaignId,
          waErrors: waErrors.slice(0, 5),
          isBackground,
        };
      }),

    stopCampaign: protectedProcedure
      .input(z.object({ campaignId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        cancelledCampaigns.add(input.campaignId);
        await updateWaCampaignStatus(input.campaignId, "failed");
        console.log(
          `[broadcast] Campaign ${input.campaignId} stopped by admin`
        );
        return {
          ok: true,
          message: "Campaign stopped — no more messages will be sent",
        };
      }),

    getCampaigns: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return getWaCampaigns(50);
    }),

    getCampaignMessages: protectedProcedure
      .input(z.object({ campaignId: z.number() }))
      .query(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        return getWaCampaignMessages(input.campaignId);
      }),

    getContacts: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return getWaContacts(500);
    }),

    addContact: protectedProcedure
      .input(
        z.object({
          phone: z.string(),
          name: z.string().optional(),
          tags: z.string().optional(),
          listId: z.number().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        let normalizedPhone: string;
        try { normalizedPhone = normalizePhoneE164(input.phone); }
        catch (error) {
          throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "Invalid phone number" });
        }
        await upsertWaContact(normalizedPhone, input.name, input.tags, "manual");
        // If listId provided, also add to that list atomically
        if (input.listId) {
          const pool = await getRawPoolExport();
          if (pool) {
            const [rows] = (await pool.execute(
              "SELECT id FROM waContacts WHERE phone=? LIMIT 1",
              [normalizedPhone.slice(1)]
            )) as any;
            const contactId = (rows as any[])[0]?.id;
            if (contactId) {
              await pool.execute(
                "INSERT IGNORE INTO waContactListMembers (listId, contactId) VALUES (?, ?)",
                [input.listId, contactId]
              );
            }
          }
        }
        return { ok: true };
      }),

    importContacts: protectedProcedure
      .input(
        z.object({
          contacts: z.array(
            z.object({ phone: z.string(), name: z.string().optional() })
          ),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        let added = 0;
        for (const c of input.contacts) {
          try { normalizePhoneE164(c.phone); }
          catch (error) {
            throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "Invalid phone number" });
          }
          await upsertWaContact(c.phone, c.name, undefined, "import");
          added++;
        }
        return { added };
      }),

    toggleContactOptIn: protectedProcedure
      .input(z.object({ phone: z.string(), optedIn: z.boolean() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await updateWaContactOptIn(input.phone, input.optedIn);
        return { ok: true };
      }),

    deleteContact: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await deleteWaContact(input.id);
        return { ok: true };
      }),

    // Contact Lists
    getLists: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return getWaContactLists();
    }),

    createList: protectedProcedure
      .input(
        z.object({
          name: z.string().min(1),
          description: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const id = await createWaContactList(input.name, input.description);
        return { id };
      }),

    renameList: protectedProcedure
      .input(z.object({ id: z.number(), name: z.string().min(1) }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await renameWaContactList(input.id, input.name);
        return { ok: true };
      }),

    deleteList: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await deleteWaContactList(input.id);
        return { ok: true };
      }),

    getListMembers: protectedProcedure
      .input(z.object({ listId: z.number() }))
      .query(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        return getWaContactListMembers(input.listId);
      }),

    addToList: protectedProcedure
      .input(z.object({ listId: z.number(), contactIds: z.array(z.number()) }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await addContactsToList(input.listId, input.contactIds);
        return { ok: true };
      }),

    removeFromList: protectedProcedure
      .input(z.object({ listId: z.number(), contactId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await removeContactFromList(input.listId, input.contactId);
        return { ok: true };
      }),

    importToList: protectedProcedure
      .input(
        z.object({
          listName: z.string().min(1).optional(), // if null, use listId
          listId: z.number().optional(), // existing list to add to
          contacts: z.array(
            z.object({ phone: z.string(), name: z.string().optional() })
          ),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const pool = await db.getRawPoolExport();
        if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });

        const targetListId =
          input.listId ??
          (await createWaContactList(input.listName ?? "Imported List"));
        let imported = 0;
        const ids: number[] = [];

        for (const c of input.contacts) {
          let phone: string;
          try { phone = normalizePhoneE164(c.phone).slice(1); }
          catch { continue; }
          try {
            await pool.execute(
              "INSERT INTO waContacts (phone, name, tags, source) VALUES (?, ?, NULL, 'csv') ON DUPLICATE KEY UPDATE name=COALESCE(?, name), updatedAt=NOW()",
              [phone, c.name ?? null, c.name ?? null]
            );
            const [rows] = (await pool.execute(
              "SELECT id FROM waContacts WHERE phone=? LIMIT 1",
              [phone]
            )) as any;
            const id = (rows as any[])[0]?.id;
            if (id) {
              ids.push(id);
              imported++;
            }
          } catch {
            /* skip invalid row */
          }
        }

        if (ids.length > 0) {
          for (const cid of ids) {
            try {
              await pool.execute(
                "INSERT IGNORE INTO waContactListMembers (listId, contactId) VALUES (?, ?)",
                [targetListId, cid]
              );
            } catch {}
          }
        }

        return { listId: targetListId, imported };
      }),
  }),

  // INBOX — Incoming messages from WhatsApp, Facebook, SMS
  calls: inboxCallsRouter,
  waCalls: whatsappCallsRouter,

  inbox: router({
    getMessages: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return getInboxMessages(200, ctx.user.id);
    }),

    deleteForAll: protectedProcedure
      .input(
        z.object({ ids: z.array(z.number().int().positive()).min(1).max(200) })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message:
            "Customer copies cannot be recalled through the connected WhatsApp, Messenger or SMS APIs. No messages were deleted. Use Delete for me to hide your copy.",
        });
      }),

    deleteForMe: protectedProcedure
      .input(
        z.object({ ids: z.array(z.number().int().positive()).min(1).max(200) })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await db.hideInboxMessages(input.ids, ctx.user.id);
        return { ok: true };
      }),

    getWebhookStatus: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const APP_URL = process.env.APP_URL ?? "https://affixworld.com";
      const verifyToken =
        (await db.getAppSetting("FB_VERIFY_TOKEN")) ||
        process.env.FB_VERIFY_TOKEN ||
        "";
      // Test if webhook URL is reachable
      let webhookReachable = false;
      try {
        const r = await fetch(
          `${APP_URL}/api/webhooks/facebook?hub.mode=subscribe&hub.verify_token=${verifyToken}&hub.challenge=TEST123`,
          { signal: AbortSignal.timeout(5000) }
        );
        webhookReachable = r.status === 200 && (await r.text()) === "TEST123";
      } catch {}
      return {
        facebookUrl: `${APP_URL}/api/webhooks/facebook`,
        smsUrl: `${APP_URL}/api/webhooks/sms`,
        verifyToken:
          verifyToken ||
          "(not set — go to API Settings to set FB_VERIFY_TOKEN)",
        webhookReachable,
        waConfigured: !!(
          process.env.WHATSAPP_PHONE_NUMBER_ID &&
          process.env.WHATSAPP_ACCESS_TOKEN
        ),
      };
    }),

    markRead: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await markInboxRead(input.id);
        return { ok: true };
      }),

    markAllRead: protectedProcedure
      .input(z.object({ senderId: z.string() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const wamids = await getUnreadWamids(input.senderId);
        await markAllInboxRead(input.senderId);
        // Send WA read receipts so the customer sees blue ticks (fire-and-forget)
        const waPhone = process.env.WHATSAPP_PHONE_NUMBER_ID;
        const waToken = process.env.WHATSAPP_ACCESS_TOKEN;
        if (waPhone && waToken && wamids.length > 0) {
          Promise.all(
            wamids.map(wamid =>
              fetch(`https://graph.facebook.com/v18.0/${waPhone}/messages`, {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${waToken}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  messaging_product: "whatsapp",
                  status: "read",
                  message_id: wamid,
                }),
              }).catch(() => {})
            )
          );
        }
        return { ok: true };
      }),

    forward: protectedProcedure
      .input(
        z.object({
          ids: z.array(z.number().int().positive()).min(1).max(50),
          phones: z
            .array(z.string().regex(/^\+?[0-9]{9,15}$/))
            .min(1)
            .max(50),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const ids = Array.from(new Set(input.ids));
        const messages = await db.getInboxMessagesByIds(ids, ctx.user.id);
        if (messages.length !== ids.length)
          throw new TRPCError({
            code: "NOT_FOUND",
            message:
              "A selected message is no longer available. Refresh and select again.",
          });
        const mediaTypes = ["image", "video", "audio", "document"];
        for (const msg of messages) {
          if (
            msg.messageType &&
            !["text", ...mediaTypes].includes(msg.messageType)
          ) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                "This message type cannot be forwarded. Select text, photo, video, audio or document messages.",
            });
          }
          if (
            msg.messageType &&
            mediaTypes.includes(msg.messageType) &&
            !msg.mediaId
          ) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                "The original attachment is unavailable and cannot be forwarded.",
            });
          }
        }
        const phones = Array.from(
          new Set(input.phones.map(phone => phone.replace(/^\+/, "")))
        );
        let sent = 0;
        const failures: string[] = [];
        for (const phone of phones) {
          for (const msg of messages) {
            const media =
              msg.mediaId && mediaTypes.includes(msg.messageType || "")
                ? {
                    type: msg.messageType as
                      | "image"
                      | "video"
                      | "audio"
                      | "document",
                    id: msg.mediaId,
                  }
                : undefined;
            const result = await sendWhatsApp(phone, msg.message, media);
            if (!result.ok) {
              failures.push(result.error || "Delivery failed");
              continue;
            }
            sent++;
            await insertInboxMessage({
              channel: "whatsapp",
              senderId: phone,
              message: msg.message,
              direction: "out",
              status: "replied",
              messageType: msg.messageType || "text",
              mediaId: msg.mediaId || undefined,
              wamid: result.wamid,
              deliveryStatus: "sent",
            });
          }
        }
        return { sent, total: phones.length * messages.length, failures };
      }),

    reply: protectedProcedure
      .input(
        z.object({
          id: z.number(),
          channel: z.enum(["whatsapp", "facebook", "sms"]),
          senderId: z.string(),
          message: z.string().min(0).max(4000),
          mediaUrl: z.string().url().optional(),
          mediaType: z.enum(["image", "document", "video", "audio"]).optional(),
          mediaCaption: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });

        let result: { ok: boolean; error?: string };
        if (input.channel === "whatsapp") {
          result = await sendWhatsApp(
            input.senderId,
            input.message,
            input.mediaUrl && input.mediaType
              ? {
                  type: input.mediaType,
                  url: input.mediaUrl,
                  caption: input.mediaCaption || input.message,
                }
              : undefined
          );
        } else if (input.channel === "facebook") {
          result = await sendFacebookMessage(input.senderId, input.message);
        } else {
          result = await sendSms(input.senderId, input.message);
        }

        if (!result.ok)
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: result.error ?? "Failed to send",
          });

        if (input.id > 0) await markInboxReplied(input.id);
        await insertInboxMessage({
          channel: input.channel,
          senderId: input.senderId,
          message: input.message,
          direction: "out",
          parentId: input.id > 0 ? input.id : undefined,
          wamid: (result as any).wamid ?? undefined,
          deliveryStatus: (result as any).wamid ? "sent" : undefined,
        });
        return { ok: true };
      }),

    getMediaUrl: protectedProcedure
      .input(z.object({ mediaId: z.string() }))
      .query(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const waToken = process.env.WHATSAPP_ACCESS_TOKEN;
        if (!waToken)
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "WA not configured",
          });
        const r = await fetch(
          `https://graph.facebook.com/v18.0/${input.mediaId}`,
          {
            headers: { Authorization: `Bearer ${waToken}` },
          }
        );
        if (!r.ok)
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Could not get media info",
          });
        const data = (await r.json()) as any;
        return { url: data.url as string };
      }),
  }),

  // PAYMENTS — PesaPal API 3.0
  payments: router({
    testPesapalAuth: publicProcedure.query(async () => {
      try {
        const token = await pesapal.getAccessToken();
        return {
          ok: true,
          env: process.env.PESAPAL_ENV ?? "sandbox",
          baseUrl: pesapal.getBaseUrl(),
          tokenLength: token.length,
        };
      } catch (e: any) {
        return {
          ok: false,
          env: process.env.PESAPAL_ENV ?? "sandbox",
          baseUrl: pesapal.getBaseUrl(),
          error: e?.message ?? String(e),
        };
      }
    }),

    initiateBookingPayment: protectedProcedure
      .input(z.object({ bookingId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const booking = await db.getBookingById(input.bookingId);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
        if (booking.clientId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        if (booking.status !== "awaiting_payment") {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Booking is not awaiting payment",
          });
        }

        const token = await pesapal.getAccessToken();
        const callbackUrl = `${process.env.APP_URL}/payment/return`;
        const ipnId = await pesapal.registerIpn(
          token,
          `${process.env.APP_URL}/api/webhooks/pesapal`
        );
        const orderRef = pesapal.generateReference("booking", input.bookingId);
        const amount = parseFloat(String(booking.totalPrice));
        const nameParts = (ctx.user.name ?? "Customer").split(" ");

        const payment = await pesapal.submitOrder(token, ipnId, {
          id: orderRef,
          amount,
          description: `Affix ${booking.type} booking ${input.bookingId}`,
          callbackUrl,
          firstName: nameParts[0] || "Customer",
          lastName: nameParts.slice(1).join(" ") || nameParts[0] || ".",
          email: ctx.user.email ?? "",
          phone: (ctx.user as any).phone ?? "",
          address: "Nairobi, Kenya",
          postalCode: "00100",
        });

        return { checkoutUrl: payment.redirect_url, orderRef };
      }),

    initiateOrderPayment: protectedProcedure
      .input(
        z.object({
          orderId: z.number(),
          firstName: z.string().optional(),
          lastName: z.string().optional(),
          email: z.string().optional(),
          phone: z.string().optional(),
          address: z.string().optional(),
          postalCode: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const order = await db.getOrderById(input.orderId);
        if (!order) throw new TRPCError({ code: "NOT_FOUND" });
        if (order.clientId !== ctx.user.id && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });

        const token = await pesapal.getAccessToken();
        const callbackUrl = `${process.env.APP_URL}/payment/return`;
        const ipnId = await pesapal.registerIpn(
          token,
          `${process.env.APP_URL}/api/webhooks/pesapal`
        );
        const orderRef = pesapal.generateReference("order", input.orderId);
        const amount = parseFloat(String(order.total));

        const nameParts = (ctx.user.name ?? "Customer").split(" ");

        const payment = await pesapal.submitOrder(token, ipnId, {
          id: orderRef,
          amount,
          description: `Affix Royale Wear order ${order.orderNumber}`,
          callbackUrl,
          firstName: input.firstName || nameParts[0] || "Customer",
          lastName:
            input.lastName ||
            nameParts.slice(1).join(" ") ||
            ctx.user.name ||
            ".",
          email: input.email || ctx.user.email || "",
          phone: input.phone || (ctx.user as any).phone || "",
          address: input.address || order.shippingAddress || "Nairobi, Kenya",
          postalCode: input.postalCode || "00100",
        });

        return { checkoutUrl: payment.redirect_url, orderRef };
      }),

    // Lets whoever holds an invoice link pay the outstanding balance via PesaPal without logging in.
    initiateInvoiceBalancePayment: publicProcedure
      .input(z.object({ token: z.string().length(64), mode: z.enum(["partial", "full"]).default("full"), amount: z.number().positive().optional() }))
      .mutation(async ({ input }) => {
        const pool = await db.getRawPoolExport();
        if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        const [rows] = (await pool.execute(
          `SELECT * FROM bookingInvoices WHERE publicToken=? LIMIT 1`,
          [input.token]
        )) as any;
        const invoice = rows?.[0];
        if (!invoice)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Invoice not found.",
          });
        const balance = Math.max(
          0,
          parseFloat(String(invoice.totalAmount)) -
            parseFloat(String(invoice.amountPaid))
        );
        const paymentAmount = validateInvoicePaymentAmount(input.mode, input.amount, balance);

        const subjectType: "booking" | "order" | "manual_booking" = invoice.subjectType;
        const subjectId: number =
          subjectType === "booking" ? invoice.bookingId : subjectType === "order" ? invoice.orderId : invoice.manualBookingId;
        let client: any,
          description: string,
          address = "Nairobi, Kenya";
        if (subjectType === "booking") {
          const booking = await db.getBookingById(subjectId);
          if (!booking)
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Booking not found.",
            });
          if (
            booking.status === "cancelled" ||
            booking.status === "host_declined"
          )
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "This booking is no longer payable.",
            });
          client = await db.getUserById(booking.clientId);
          description = `Affix ${booking.type} booking ${subjectId} — balance payment`;
        } else if (subjectType === "order") {
          const order = await db.getOrderById(subjectId);
          if (!order)
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Order not found.",
            });
          if (order.status === "cancelled")
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "This order is no longer payable.",
            });
          client = await db.getUserById(order.clientId);
          address = order.shippingAddress || address;
          description = `Affix Royale Wear order ${order.orderNumber} — balance payment`;
        } else {
          const [manualRows] = (await pool.execute(`SELECT mb.*,u.name clientName,u.email clientEmail,u.phone clientPhone FROM manualBookings mb JOIN users u ON u.id=mb.clientId WHERE mb.id=? LIMIT 1`, [subjectId])) as any;
          const manual = manualRows?.[0];
          if (!manual || !isManualBookingPayableStatus(manual.status)) throw new TRPCError({ code: "BAD_REQUEST", message: "This service booking is no longer payable." });
          client = { id: manual.clientId, name: manual.clientName, email: manual.clientEmail, phone: manual.clientPhone };
          description = `Affix service booking ${subjectId} — ${input.mode} payment`;
        }
        if (!client)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Customer not found.",
          });

        const token = await pesapal.getAccessToken();
        const callbackUrl = `${ENV.appUrl}/payment/return`;
        const ipnId = await pesapal.registerIpn(
          token,
          `${ENV.appUrl}/api/webhooks/pesapal`
        );
        const orderRef = pesapal.generateReference(subjectType, subjectId);
        const nameParts = (client.name ?? "Customer").split(" ");
        const payment = await pesapal.submitOrder(token, ipnId, {
          id: orderRef,
          amount: paymentAmount,
          description,
          callbackUrl,
          firstName: nameParts[0] || "Customer",
          lastName: nameParts.slice(1).join(" ") || nameParts[0] || ".",
          email: client.email ?? "",
          phone: client.phone ?? "",
          address,
          postalCode: "00100",
        });
        return { checkoutUrl: payment.redirect_url, orderRef };
      }),

    verifyReturn: publicProcedure
      .input(
        z.object({
          trackingId: z.string().min(1),
          merchantReference: z.string().min(1),
        })
      )
      .mutation(async ({ input }) => {
        const token = await pesapal.getAccessToken();
        const transaction = await pesapal.getTransactionStatus(
          token,
          input.trackingId
        );
        if (transaction.merchant_reference !== input.merchantReference) {
          return { success: false, reason: "reference_mismatch" };
        }
        const reference = pesapal.parseReference(input.merchantReference);
        if (!reference) return { success: false, reason: "unknown_reference" };
        if (
          transaction.status_code !== 1 ||
          transaction.payment_status_description?.toUpperCase() !== "COMPLETED"
        ) {
          return {
            success: false,
            reason: "payment_not_completed",
            status: transaction.payment_status_description,
          };
        }
        const extraData = `${reference.type}:${reference.id}`;

        if (extraData.startsWith("booking:")) {
          const bookingId = parseInt(extraData.split(":")[1]);
          const booking = await db.getBookingById(bookingId);
          if (!booking) return { success: false, reason: "not_found" };

          if (await db.hasPaymentTransaction(input.trackingId)) {
            return { success: true, type: "booking" as const, id: bookingId };
          }
          const total = parseFloat(String(booking.totalPrice));
          const currentPaid = parseFloat(
            String((booking as any).amountPaid ?? 0)
          );
          const priorPaymentStatus = resolvePaymentStatus(currentPaid, total);
          if (priorPaymentStatus === "paid") {
            // Already fully settled by a prior transaction — nothing left to credit.
            return { success: true, type: "booking" as const, id: bookingId };
          }

          const creditedAmount =
            transaction.amount ?? Math.max(0, total - currentPaid);
          await db.recordPaymentTransaction({
            trackingId: input.trackingId,
            merchantReference: input.merchantReference,
            subjectType: "booking",
            subjectId: bookingId,
            amount: String(creditedAmount),
            confirmationCode: transaction.confirmation_code,
          });
          const newAmountPaid = currentPaid + creditedAmount;
          const newPaymentStatus = resolvePaymentStatus(newAmountPaid, total);
          const newStatus = bookingStatusForPayment(newPaymentStatus);
          await db.updateBookingStatus(
            bookingId,
            newStatus as any,
            {
              paymentStatus: newPaymentStatus,
              amountPaid: String(newAmountPaid),
            } as any
          );
          await db.syncInvoicePayment(
            "booking",
            bookingId,
            newPaymentStatus,
            newAmountPaid
          );
          const isFirstPayment = priorPaymentStatus === "awaiting_payment";

          // Create escrow so host receives funds after checkout — only once per booking.
          if (isFirstPayment && !(await db.getBookingEscrow(bookingId)))
            try {
              const hostEarnings =
                booking.pricingModel === "net_rate"
                  ? parseFloat(String(booking.basePrice))
                  : parseFloat(String(booking.basePrice)) -
                    parseFloat(String(booking.hostFee ?? 0));
              await db.insertEscrowTransaction({
                bookingId,
                type: "booking",
                amount: String(
                  hostEarnings
                ),
                status: "held",
                clientId: booking.clientId,
                hostId: booking.hostId,
              });
            } catch (e: any) {
              console.error(
                "[escrow] Failed to create escrow for booking",
                bookingId,
                e?.message
              );
            }

          // Emails (non-critical) — only send the first time this booking becomes paid/partial.
          if (isFirstPayment)
            try {
              const bHost = await db.getUserById(booking.hostId);
              const bGuest = await db.getUserById(booking.clientId);
              const bType = (booking.stayId ? "stay" : "ride") as
                | "stay"
                | "ride";
              const bTitle = booking.stayId
                ? String(
                    (await db.getStayById(booking.stayId as number))?.title ??
                      "Booking"
                  )
                : "Ride Booking";
              const bStart = new Date(
                booking.startDate as any
              ).toLocaleDateString("en-KE");
              const bEnd = new Date(booking.endDate as any).toLocaleDateString(
                "en-KE"
              );
              const totalPrice = parseFloat(String(booking.totalPrice));
              const hostEarnings =
                booking.pricingModel === "net_rate"
                  ? parseFloat(String(booking.basePrice))
                  : parseFloat(String(booking.basePrice)) -
                    parseFloat(String(booking.hostFee ?? 0));
              const bInvoiceToken = await ensureBookingInvoice(
                bookingId,
                totalPrice
              ).catch(() => null);

              if (bGuest) {
                sendBookingPaymentConfirmed({
                  toEmail: bGuest.email ?? "",
                  toName: bGuest.name ?? "",
                  invoiceUrl: bInvoiceToken
                    ? invoiceUrlForToken(bInvoiceToken)
                    : undefined,
                  bookingId,
                  type: bType,
                  title: bTitle,
                  startDate: bStart,
                  endDate: bEnd,
                  totalPrice,
                }).catch(() => {});
                sendPaymentConfirmation({
                  toEmail: bGuest.email ?? "",
                  toName: bGuest.name ?? "",
                  amount: totalPrice,
                  description: `${bType === "stay" ? "Stay" : "Ride"} booking #${bookingId} – ${bTitle}`,
                  transactionId: transaction.confirmation_code,
                }).catch(() => {});
              }
              if (bHost?.email)
                sendHostBookingConfirmed({
                  toEmail: bHost.email,
                  toName: bHost.name ?? "",
                  bookingId,
                  type: bType,
                  title: bTitle,
                  guestName: bGuest?.name ?? "",
                  startDate: bStart,
                  endDate: bEnd,
                  hostEarnings,
                }).catch(() => {});
              sendAdminNotification({
                subject: `Booking #${bookingId} Payment Confirmed`,
                headline: "Payment Confirmed",
                body: `<p><strong>${bGuest?.name ?? "Guest"}</strong> paid ${ksh(totalPrice)} for booking #${bookingId} (${bTitle}).</p>`,
                actionUrl: `${ENV.appUrl}/admin`,
              }).catch(() => {});
            } catch {
              /* non-critical */
            }

          // Create commission for referrer if applicable — only on the first payment.
          if (isFirstPayment)
            try {
              const campaign = await db.getCampaignSettings();
              const ref = await db.getReferralByReferredUser(booking.clientId);
              if (ref) {
                const bType = booking.stayId ? "booking_stay" : "booking_ride";
                const bRate = booking.stayId
                  ? parseFloat(String(campaign?.stayRate ?? 5))
                  : parseFloat(String(campaign?.rideRate ?? 5));
                const commAmount = (
                  (parseFloat(String(booking.totalPrice)) * bRate) /
                  100
                ).toFixed(2);
                const status = campaign?.isActive ? "pending" : "paused";
                await db.createCommission({
                  referralId: ref.id,
                  referrerId: ref.referrerId,
                  type: bType,
                  entityId: bookingId,
                  amount: commAmount,
                  rate: String(bRate),
                  status,
                });
              }
            } catch {
              /* non-critical */
            }

          return { success: true, type: "booking" as const, id: bookingId };
        }

        if (extraData.startsWith("manual_booking:")) {
          const manualBookingId = Number(extraData.split(":")[1]);
          return applyConfirmedManualBookingPayment({
            trackingId: input.trackingId,
            merchantReference: input.merchantReference,
            manualBookingId,
            transaction,
          });
        }

        if (extraData.startsWith("order:")) {
          const orderId = parseInt(extraData.split(":")[1]);
          const order = await db.getOrderById(orderId);
          if (!order) return { success: false, reason: "not_found" };

          if (await db.hasPaymentTransaction(input.trackingId)) {
            return { success: true, type: "order" as const, id: orderId };
          }
          const total = parseFloat(String(order.total));
          const currentPaid = parseFloat(
            String((order as any).amountPaid ?? 0)
          );
          const priorPaymentStatus = resolvePaymentStatus(currentPaid, total);
          if (priorPaymentStatus === "paid") {
            return { success: true, type: "order" as const, id: orderId };
          }

          const creditedAmount =
            transaction.amount ?? Math.max(0, total - currentPaid);
          await db.recordPaymentTransaction({
            trackingId: input.trackingId,
            merchantReference: input.merchantReference,
            subjectType: "order",
            subjectId: orderId,
            amount: String(creditedAmount),
            confirmationCode: transaction.confirmation_code,
          });
          const newAmountPaid = currentPaid + creditedAmount;
          const newPaymentStatus = resolvePaymentStatus(newAmountPaid, total);
          const newStatus = orderStatusForPayment(
            newPaymentStatus,
            order.status
          );
          await db.updateOrderPayment(orderId, {
            status: newStatus,
            paymentStatus: newPaymentStatus,
            amountPaid: newAmountPaid,
          });
          await db.syncInvoicePayment(
            "order",
            orderId,
            newPaymentStatus,
            newAmountPaid
          );
          const isFirstPayment = priorPaymentStatus === "awaiting_payment";

          // Clear the customer's cart after confirmed payment
          const pool = await db.getRawPoolExport();
          if (pool)
            pool
              .execute("DELETE FROM cartItems WHERE userId=?", [order.clientId])
              .catch(() => {});

          // Create escrow now that payment is confirmed — only once per order.
          if (isFirstPayment && !(await db.getOrderEscrow(orderId)))
            try {
              const subtotalAmount = parseFloat(
                String(order.subtotal ?? order.total ?? 0)
              );
              await db.insertEscrowTransaction({
                orderId,
                type: "order",
                amount: String(subtotalAmount),
                status: "held",
                clientId: order.clientId,
              });
            } catch {
              /* non-critical */
            }

          // Create commission for referrer if applicable — only on the first payment.
          if (isFirstPayment)
            try {
              const campaign = await db.getCampaignSettings();
              const ref = await db.getReferralByReferredUser(order.clientId);
              if (ref) {
                const wearRate = parseFloat(String(campaign?.wearRate ?? 5));
                const commAmount = (
                  (parseFloat(String(order.total)) * wearRate) /
                  100
                ).toFixed(2);
                const status = campaign?.isActive ? "pending" : "paused";
                await db.createCommission({
                  referralId: ref.id,
                  referrerId: ref.referrerId,
                  type: "order",
                  entityId: orderId,
                  amount: commAmount,
                  rate: String(wearRate),
                  status,
                });
              }
            } catch {
              /* non-critical */
            }

          // Order confirmation email + admin notifications — only on the first payment.
          if (isFirstPayment)
            try {
              const orderAmount = parseFloat(
                String(order.total ?? order.subtotal ?? 0)
              );
              const subtotalAmt = parseFloat(
                String(order.subtotal ?? orderAmount)
              );
              const shippingAmt = parseFloat(String(order.shippingCost ?? 0));
              const orderItems = await db.getOrderItems(orderId);
              const itemsForEmail = orderItems.map((i: any) => ({
                name: i.productName ?? `Item #${i.productId}`,
                quantity: i.quantity,
                size: i.size,
                color: i.color,
                price: parseFloat(String(i.pricePerUnit ?? 0)),
              }));
              const orderClient = await db.getUserById(order.clientId);

              // Notify admin
              const admin = await db.getAdminUser();
              if (admin) {
                await db.insertNotification({
                  userId: admin.id,
                  type: "new_order",
                  title: "New Order Paid",
                  message: `Order ${order.orderNumber ?? orderId} — KSh ${orderAmount.toFixed(2)} paid.`,
                  relatedId: orderId,
                });
              }

              if (orderClient) {
                const oInvoiceToken = await ensureOrderInvoice(
                  orderId,
                  orderAmount
                ).catch(() => null);
                sendOrderConfirmation({
                  toEmail: orderClient.email ?? "",
                  toName: orderClient.name ?? "Customer",
                  orderNumber: order.orderNumber ?? String(orderId),
                  orderId,
                  items: itemsForEmail,
                  subtotal: subtotalAmt,
                  shippingCost: shippingAmt,
                  total: orderAmount,
                  shippingMethod: order.shippingMethod ?? "",
                  shippingAddress: order.shippingAddress ?? undefined,
                  invoiceUrl: oInvoiceToken
                    ? invoiceUrlForToken(oInvoiceToken)
                    : undefined,
                }).catch(() => {});
              }

              sendAdminNotification({
                subject: `Order #${order.orderNumber ?? orderId} Payment Confirmed`,
                headline: "Order Payment Confirmed",
                body: `<p><strong>${orderClient?.name ?? "Customer"}</strong> paid for order #${order.orderNumber ?? orderId}. Amount: KSh ${orderAmount.toLocaleString()}.</p>`,
                actionUrl: `${ENV.appUrl}/admin`,
              }).catch(() => {});
            } catch {
              /* non-critical */
            }

          return { success: true, type: "order" as const, id: orderId };
        }

        return { success: false, reason: "unknown_reference" };
      }),
  }),

  // ─── REFERRAL SYSTEM ───────────────────────────────────────────────────────
  referral: router({
    // Get own referral code and link
    getMyCode: protectedProcedure.query(async ({ ctx }) => {
      const code = await db.ensureUserReferralCode(
        ctx.user.id,
        ctx.user.name ?? "USER"
      );
      return { code, link: `${ENV.appUrl}/register?ref=${code}` };
    }),

    // Get my referral stats + balance
    getMyStats: protectedProcedure.query(async ({ ctx }) => {
      const [stats, balance, tier] = await Promise.all([
        db.getReferralStats(ctx.user.id),
        (async () => {
          const u = await db.getUserById(ctx.user.id);
          return parseFloat(String((u as any)?.referralBalance ?? 0));
        })(),
        (async () => {
          const u = await db.getUserById(ctx.user.id);
          return (u as any)?.partnerTier ?? "starter";
        })(),
      ]);
      const campaign = await db.getCampaignSettings();
      return {
        ...stats,
        balance,
        tier,
        campaignActive: campaign ? Number(campaign.isActive) === 1 : true,
      };
    }),

    // Get my referrals list
    getMyReferrals: protectedProcedure.query(async ({ ctx }) => {
      const refs = await db.getReferralsByReferrer(ctx.user.id);
      const enriched = await Promise.all(
        refs.map(async (r: any) => {
          const u = await db.getUserById(r.referredUserId);
          const comms = await db.getUserCommissions(ctx.user.id);
          const refComms = comms.filter((c: any) => c.referralId === r.id);
          const earned = refComms.reduce(
            (s: number, c: any) => s + parseFloat(String(c.amount)),
            0
          );
          return {
            ...r,
            referredName: u?.name ?? "User",
            referredEmail: u?.email ?? "",
            earned,
          };
        })
      );
      return enriched;
    }),

    // Get my commissions
    getMyCommissions: protectedProcedure.query(async ({ ctx }) => {
      const comms = await db.getUserCommissions(ctx.user.id);
      return comms.map((c: any) => ({
        ...c,
        amount: parseFloat(String(c.amount)),
      }));
    }),

    // Get milestones + progress
    getMilestones: protectedProcedure.query(async ({ ctx }) => {
      const [all, unlocked, stats, refs] = await Promise.all([
        db.getAllMilestones(),
        db.getUserMilestones(ctx.user.id),
        db.getReferralStats(ctx.user.id),
        db.getReferralsByReferrer(ctx.user.id),
      ]);
      const unlockedIds = new Set(unlocked.map((u: any) => u.milestoneId));
      return all.map((ms: any) => {
        const threshold = parseFloat(String(ms.threshold));
        const current =
          ms.type === "referral_count" ? refs.length : stats.totalEarned;
        const progress = Math.min(100, Math.round((current / threshold) * 100));
        return {
          ...ms,
          unlocked: unlockedIds.has(ms.id),
          progress,
          current,
          remaining: Math.max(0, threshold - current),
          bonusAmount: parseFloat(String(ms.bonusAmount ?? 0)),
        };
      });
    }),

    // Campaign settings (public read)
    getCampaign: publicProcedure.query(async () => {
      const c = await db.getCampaignSettings();
      return (
        c ?? {
          isActive: true,
          stayRate: "5",
          rideRate: "5",
          wearRate: "5",
          hostingRate: "5",
          minPayout: "500",
        }
      );
    }),

    // Validate referral code
    validateCode: publicProcedure
      .input(z.object({ code: z.string() }))
      .query(async ({ input }) => {
        const user = await db.getUserByReferralCode(
          input.code.toUpperCase().trim()
        );
        if (!user) return { valid: false };
        return {
          valid: true,
          referrerName: user.name?.split(" ")[0] ?? "A friend",
        };
      }),

    // Request payout
    requestPayout: protectedProcedure
      .input(
        z.object({
          amount: z.number().min(500),
          method: z.enum(["mpesa", "bank"]),
          accountDetails: z.string().min(5),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const campaign = await db.getCampaignSettings();
        const minPayout = parseFloat(String(campaign?.minPayout ?? 500));
        if (input.amount < minPayout)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `Minimum payout is KSh ${minPayout.toLocaleString()}`,
          });
        const u = await db.getUserById(ctx.user.id);
        const balance = parseFloat(String((u as any)?.referralBalance ?? 0));
        if (input.amount > balance)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Insufficient balance",
          });
        const id = await db.createReferralPayout({
          userId: ctx.user.id,
          amount: String(input.amount),
          method: input.method,
          accountDetails: input.accountDetails,
        });
        const admin = await db.getAdminUser();
        if (admin) {
          await db.insertNotification({
            userId: admin.id,
            type: "withdrawal_request",
            title: "Referral Payout Request",
            message: `${ctx.user.name} requested KSh ${input.amount.toLocaleString()} referral payout.`,
            relatedId: id,
          });
        }
        return { success: true, id };
      }),

    // My payouts
    getMyPayouts: protectedProcedure.query(async ({ ctx }) => {
      const rows = await db.getUserReferralPayouts(ctx.user.id);
      return rows.map((r: any) => ({
        ...r,
        amount: parseFloat(String(r.amount)),
      }));
    }),

    // Leaderboard
    getLeaderboard: publicProcedure
      .input(
        z.object({
          period: z.enum(["weekly", "monthly", "all"]).default("monthly"),
        })
      )
      .query(async ({ input }) => db.getLeaderboard(input.period)),

    // Admin: get all payouts
    adminGetPayouts: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const rows = await db.getAllReferralPayouts();
      const enriched = await Promise.all(
        rows.map(async (r: any) => {
          const u = await db.getUserById(r.userId);
          return {
            ...r,
            amount: parseFloat(String(r.amount)),
            userName: u?.name ?? "User",
            userEmail: u?.email ?? "",
          };
        })
      );
      return enriched;
    }),

    // Admin: update payout status
    adminUpdatePayout: protectedProcedure
      .input(
        z.object({
          id: z.number(),
          status: z.enum(["approved", "rejected", "paid"]),
          notes: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await db.updateReferralPayoutStatus(
          input.id,
          input.status,
          input.notes
        );
        return { success: true };
      }),

    // Admin: update campaign settings — broadcasts to all users if status changes
    adminUpdateCampaign: protectedProcedure
      .input(
        z.object({
          isActive: z.boolean().optional(),
          stayRate: z.string().optional(),
          rideRate: z.string().optional(),
          wearRate: z.string().optional(),
          hostingRate: z.string().optional(),
          minPayout: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const prev = await db.getCampaignSettings();
        // MySQL tinyint comes back as number 0/1 — normalise to boolean
        const wasActive = prev ? Number(prev.isActive) === 1 : false;
        await db.updateCampaignSettings(input as any);
        const statusChanged =
          input.isActive !== undefined && Boolean(input.isActive) !== wasActive;
        if (statusChanged) {
          const nowActive = Boolean(input.isActive);
          sendCampaignStatusEmail(nowActive).catch(() => {});
          // Broadcast to all users (non-blocking, per-user)
          (async () => {
            try {
              const allUsers = await db.getAllUsersWithEmail();
              console.log(
                `[campaign-email] Broadcasting ${nowActive ? "ON" : "OFF"} to ${allUsers.length} users`
              );
              for (const u of allUsers) {
                if (!u.email) continue;
                try {
                  const code =
                    u.referralCode ??
                    (await db.ensureUserReferralCode(u.id, u.name ?? ""));
                  const balance = parseFloat(String(u.referralBalance ?? "0"));
                  if (nowActive) {
                    await sendCampaignOnToUser({
                      toEmail: u.email,
                      toName: u.name ?? "there",
                      referralCode: code,
                    });
                  } else {
                    await sendCampaignOffToUser({
                      toEmail: u.email,
                      toName: u.name ?? "there",
                      referralCode: code,
                      pendingBalance: balance > 0 ? balance : undefined,
                    });
                  }
                } catch (ue: any) {
                  console.error(
                    `[campaign-email] Failed for ${u.email}:`,
                    ue?.message
                  );
                }
              }
              console.log(`[campaign-email] Done broadcasting`);
            } catch (e: any) {
              console.error("[campaign-email] Broadcast failed:", e?.message);
            }
          })();
        }
        return { success: true };
      }),

    // Admin: trigger monthly earnings summary emails
    adminSendMonthlySummary: protectedProcedure.mutation(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const month = new Date().toLocaleString("en-KE", {
        month: "long",
        year: "numeric",
      });
      (async () => {
        try {
          const allUsers = await db.getAllUsersWithEmail();
          for (const u of allUsers) {
            if (!u.email) continue;
            const stats = await db.getReferralStats(u.id);
            if (stats.totalReferrals === 0 && stats.totalEarned === 0) continue; // skip non-referrers
            const code =
              u.referralCode ??
              (await db.ensureUserReferralCode(u.id, u.name ?? ""));
            const balance = parseFloat(String(u.referralBalance ?? "0"));
            await sendMonthlyEarningsSummary({
              toEmail: u.email,
              toName: u.name ?? "there",
              referralCode: code,
              month,
              earned: stats.clearedEarnings,
              pending: stats.pendingEarnings,
              balance,
              referralCount: stats.totalReferrals,
            });
          }
        } catch (e: any) {
          console.error("[monthly-summary]", e?.message);
        }
      })();
      return { success: true };
    }),

    // Public: campaign active status (for homepage popup)
    getCampaignActive: publicProcedure.query(async () => {
      const c = await db.getCampaignSettings();
      return { isActive: c ? Number(c.isActive) === 1 : true };
    }),
  }),

  // ── MESSAGES ─────────────────────────────────────────────────────────────
  messages: router({
    getConversation: protectedProcedure
      .input(z.object({ bookingId: z.number() }))
      .query(async ({ input, ctx }) => {
        const booking = await db.getBookingById(input.bookingId);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
        const isParty =
          booking.clientId === ctx.user.id ||
          booking.hostId === ctx.user.id ||
          ctx.user.role === "admin";
        if (!isParty) throw new TRPCError({ code: "FORBIDDEN" });
        // Chat opens once there's a partial or full payment (booking status only
        // ever becomes "confirmed"/"checked_in"/"completed" past awaiting_payment).
        const allowedStatuses = ["confirmed", "checked_in", "completed"];
        if (!allowedStatuses.includes(booking.status ?? "")) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Messaging opens once at least a partial payment has been made.",
          });
        }
        return db.getMessages(input.bookingId);
      }),

    send: protectedProcedure
      .input(
        z.object({ bookingId: z.number(), body: z.string().min(1).max(2000) })
      )
      .mutation(async ({ input, ctx }) => {
        const booking = await db.getBookingById(input.bookingId);
        if (!booking) throw new TRPCError({ code: "NOT_FOUND" });
        const isParty =
          booking.clientId === ctx.user.id || booking.hostId === ctx.user.id;
        if (!isParty) throw new TRPCError({ code: "FORBIDDEN" });
        const allowedStatuses = ["confirmed", "checked_in", "completed"];
        if (!allowedStatuses.includes(booking.status ?? "")) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Messaging opens once at least a partial payment has been made.",
          });
        }
        // Keep the conversation on-platform — no phone numbers, emails, or links.
        assertNoContactInfo(
          input.body,
          "Messages must not contain phone numbers, email addresses, or links. Keep the conversation on Affix."
        );
        const role: "client" | "host" =
          booking.clientId === ctx.user.id ? "client" : "host";
        await db.sendMessage(input.bookingId, ctx.user.id, role, input.body);
        return { ok: true };
      }),
  }),

  // ── REPORTS ──────────────────────────────────────────────────────────────
  reports: router({
    create: protectedProcedure
      .input(
        z.object({
          targetType: z.enum(["stay", "ride", "user", "booking"]),
          targetId: z.number(),
          reason: z.string().min(1).max(100),
          details: z.string().max(2000).optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        await db.createReport({
          reporterId: ctx.user.id,
          targetType: input.targetType,
          targetId: input.targetId,
          reason: input.reason,
          details: input.details,
        });
        return { ok: true };
      }),

    getAll: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return db.getAllReports();
    }),

    updateStatus: protectedProcedure
      .input(
        z.object({
          id: z.number(),
          status: z.enum(["open", "reviewed", "resolved", "dismissed"]),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await db.updateReportStatus(input.id, input.status);
        return { ok: true };
      }),
  }),

  // AFFIX MATCH — Marketplace bidding system
  affixMatch: router({
    // ── Client ─────────────────────────────────────────────────────────────

    submitRequest: protectedProcedure
      .input(
        z.object({
          type: z.enum(["stay", "ride"]),
          location: z.string().optional(),
          checkIn: z.string().optional(),
          checkOut: z.string().optional(),
          preferredCheckInTime: z.string().optional(),
          checkOutTime: z.string().optional(),
          numberOfGuests: z.number().int().optional(),
          numberOfBedrooms: z.number().int().optional(),
          numberOfDays: z.number().int().optional(),
          rideStartDate: z.string().optional(),
          rideEndDate: z.string().optional(),
          pickupTime: z.string().optional(),
          vehicleType: z.string().optional(),
          withDriver: z.boolean().optional(),
          budgetMin: z.number().optional(),
          budgetMax: z.number().optional(),
          preferredAmenities: z.string().optional(),
          notes: z.string().optional(),
          expiryHours: z.number().int().default(24),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const expiresAt = new Date(
          Date.now() + input.expiryHours * 3600 * 1000
        );
        assertNoContactInfo(
          input.notes,
          "Notes must not contain phone numbers, email addresses, or links. Contact details are shared only after booking confirmation."
        );
        const requestId = await db.createMatchRequest({
          ...input,
          expiresAt,
          clientId: ctx.user.id,
        });

        // Find matching listings and notify their hosts
        const notifiedHosts = new Set<number>();
        let matchedListingsCount = 0;
        if (input.type === "stay") {
          const matchingStays = await db.findMatchingStayHosts({
            location: input.location,
            budgetMin: input.budgetMin,
            budgetMax: input.budgetMax,
            numberOfGuests: input.numberOfGuests,
            numberOfBedrooms: input.numberOfBedrooms,
            checkIn: input.checkIn,
            checkOut: input.checkOut,
          });
          matchedListingsCount = matchingStays.length;
          for (const listing of matchingStays) {
            if (notifiedHosts.has(listing.hostId)) continue;
            notifiedHosts.add(listing.hostId);
            const host = await db.getUserById(listing.hostId);
            if (!host) continue;
            await db.insertNotification({
              userId: listing.hostId,
              type: "match_request",
              title: "New Affix Match Request",
              message: `A client is looking for a stay${input.location ? ` in ${input.location}` : ""}${input.budgetMax ? ` · Budget: KSh ${input.budgetMax.toLocaleString()}` : ""}. Submit an offer!`,
              relatedId: requestId,
            });
            if (host.email)
              sendMatchRequestToHost({
                toEmail: host.email,
                toName: host.name ?? "",
                type: "stay",
                location: input.location,
                checkIn: input.checkIn,
                checkOut: input.checkOut,
                numberOfGuests: input.numberOfGuests,
                budgetMin: input.budgetMin,
                budgetMax: input.budgetMax,
                notes: input.notes,
                requestId,
              }).catch(() => {});
          }
        } else {
          const matchingRides = await db.findMatchingRideHosts({
            location: input.location,
            budgetMin: input.budgetMin,
            budgetMax: input.budgetMax,
            vehicleType: input.vehicleType,
            withDriver: input.withDriver,
          });
          matchedListingsCount = matchingRides.length;
          for (const listing of matchingRides) {
            if (notifiedHosts.has(listing.hostId)) continue;
            notifiedHosts.add(listing.hostId);
            const host = await db.getUserById(listing.hostId);
            if (!host) continue;
            await db.insertNotification({
              userId: listing.hostId,
              type: "match_request",
              title: "New Affix Match Request",
              message: `A client is looking for a ride${input.location ? ` in ${input.location}` : ""}${input.budgetMax ? ` · Budget: KSh ${input.budgetMax.toLocaleString()}` : ""}. Submit an offer!`,
              relatedId: requestId,
            });
            if (host.email)
              sendMatchRequestToHost({
                toEmail: host.email,
                toName: host.name ?? "",
                type: "ride",
                location: input.location,
                numberOfDays: input.numberOfDays,
                vehicleType: input.vehicleType,
                withDriver: input.withDriver,
                budgetMin: input.budgetMin,
                budgetMax: input.budgetMax,
                notes: input.notes,
                requestId,
              }).catch(() => {});
          }
        }

        // Store matched count
        await db.updateMatchRequestMatchedCount(
          requestId,
          matchedListingsCount
        );

        // Notify admin
        const admin = await db.getAdminUser();
        if (admin)
          await db.insertNotification({
            userId: admin.id,
            type: "match_request",
            title: `New Affix Match Request — ${input.type}`,
            message: `${ctx.user.name ?? "Client"} is looking for a ${input.type}${input.location ? ` in ${input.location}` : ""}. ${notifiedHosts.size} host(s) notified.`,
            relatedId: requestId,
          });

        // Confirm to client
        await db.insertNotification({
          userId: ctx.user.id,
          type: "match_request",
          title: "Your request is live!",
          message: `Your ${input.type} request has been posted${input.location ? ` for ${input.location}` : ""}. ${notifiedHosts.size} matching host${notifiedHosts.size !== 1 ? "s have" : " has"} been notified. Sit tight — offers will appear here!`,
          relatedId: requestId,
        });

        return {
          success: true,
          requestId,
          hostsNotified: notifiedHosts.size,
          matchedListings: matchedListingsCount,
        };
      }),

    getMyRequests: protectedProcedure.query(async ({ ctx }) => {
      const requests = await db.getMatchRequestsByClientId(ctx.user.id);
      const withCounts = await Promise.all(
        requests.map(async r => {
          const offerCount = await db.countActiveOffersByRequestId(r.id);
          return {
            ...r,
            offerCount,
            matchedCount: (r as any).matchedCount ?? 0,
          };
        })
      );
      return withCounts;
    }),

    getRequestOffers: protectedProcedure
      .input(z.object({ requestId: z.number() }))
      .query(async ({ input, ctx }) => {
        const request = await db.getMatchRequestById(input.requestId);
        if (!request) throw new TRPCError({ code: "NOT_FOUND" });
        if (request.clientId !== ctx.user.id && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const offers = await db.getMatchOffersByRequestId(input.requestId);
        // For each offer, fetch listing preview and booking info for accepted offers
        const enriched = await Promise.all(
          offers.map(async offer => {
            let listing: any = null;
            if (offer.listingType === "stay")
              listing = await db.getStayById(offer.listingId);
            else listing = await db.getRideById(offer.listingId);

            let bookingId: number | null = null;
            let bookingStatus: string | null = null;
            if (offer.status === "accepted") {
              const booking = await db.getBookingByOfferContext(
                ctx.user.id,
                offer.hostId,
                offer.listingId,
                offer.listingType
              );
              if (booking) {
                bookingId = booking.id;
                bookingStatus = booking.status;
              }
            }

            let clientPrice: number | null = null;
            let unavailableReason: string | null = null;
            try {
              clientPrice = matchQuote(
                request,
                listing,
                offer.offeredPrice
              ).totalPrice;
            } catch (error) {
              unavailableReason = (error as Error).message;
            }
            if (bookingId) {
              const booked = await db.getBookingById(bookingId);
              if (booked) clientPrice = Number(booked.totalPrice);
            }
            listing = customerListing(listing, offer.listingType);
            return {
              ...offer,
              offeredPrice: clientPrice === null ? null : String(clientPrice),
              unavailableReason,
              listing: listing
                ? {
                    id: listing.id,
                    title: listing.title,
                    photos: listing.photos,
                    location: listing.location,
                    description: listing.description,
                    pricePerNight: (listing as any).pricePerNight,
                    pricePerDay: (listing as any).pricePerDay,
                    bedrooms: (listing as any).bedrooms,
                    maxGuests: (listing as any).maxGuests,
                    amenities: (listing as any).amenities,
                  }
                : null,
              bookingId,
              bookingStatus,
            };
          })
        );
        return enriched;
      }),

    acceptOffer: protectedProcedure
      .input(z.object({ offerId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const offer = await db.getMatchOfferById(input.offerId);
        if (!offer)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Offer not found",
          });
        const request = await db.getMatchRequestById(offer.requestId);
        if (!request) throw new TRPCError({ code: "NOT_FOUND" });
        if (request.clientId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        if (
          request.status === "offer_accepted" ||
          request.status === "closed"
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Request is already closed",
          });
        }

        const offeredPrice = parseFloat(String(offer.offeredPrice));
        const listing =
          offer.listingType === "stay"
            ? await db.getStayById(offer.listingId)
            : await db.getRideById(offer.listingId);
        if (
          offer.status !== "pending" ||
          (offer.offerExpiresAt &&
            new Date(offer.offerExpiresAt) <= new Date()) ||
          request.status === "expired" ||
          (request.expiresAt && new Date(request.expiresAt) <= new Date())
        )
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "This offer has expired or is no longer available.",
          });
        const {
          startDate,
          endDate,
          basePrice,
          clientFee,
          hostFee,
          platformMarkup,
          totalPrice,
        } = matchQuote(request, listing, offeredPrice);
        if (!(await db.isListingAvailableForDates(offer.listingType, offer.listingId, String(startDate).slice(0, 10), String(endDate).slice(0, 10))))
          throw new TRPCError({ code: "CONFLICT", message: "This listing is no longer available for the requested dates." });

        const bookingId = await db.insertBooking({
          clientId: ctx.user.id,
          hostId: offer.hostId,
          stayId: offer.listingType === "stay" ? offer.listingId : null,
          rideId: offer.listingType === "ride" ? offer.listingId : null,
          type: offer.listingType,
          startDate,
          endDate,
          numberOfGuests: request.numberOfGuests ?? 1,
          basePrice: String(basePrice),
          clientFee: String(clientFee),
          platformMarkup: String(platformMarkup),
          hostFee: String(hostFee),
          pricingModel: "net_rate",
          totalPrice: String(totalPrice),
          status: "awaiting_payment",
          clientNotes: `Affix Match — Request #${request.id}`,
        } as any);
        ensureBookingInvoice(bookingId, totalPrice).catch(() => {});

        // Mark offer accepted, others rejected
        await db.updateMatchOfferStatus(input.offerId, "accepted");
        const allOffers = await db.getMatchOffersByRequestId(offer.requestId);
        for (const o of allOffers) {
          if (o.id !== input.offerId && o.status === "pending") {
            await db.updateMatchOfferStatus(o.id, "rejected");
          }
        }

        // Close the request
        await db.updateMatchRequestStatus(
          offer.requestId,
          "offer_accepted",
          input.offerId
        );

        // Notify host
        const host = await db.getUserById(offer.hostId);
        await db.insertNotification({
          userId: offer.hostId,
          type: "match_offer_accepted",
          title: "Your offer was accepted!",
          message: `${ctx.user.name ?? "A client"} accepted your offer. Booking #${bookingId} — awaiting payment.`,
          relatedId: bookingId,
        });
        if (host?.email)
          sendOfferAcceptedToHost({
            toEmail: host.email,
            toName: host.name ?? "",
            clientName: ctx.user.name ?? "Client",
            type: offer.listingType,
            offeredPrice,
            bookingId,
          }).catch(() => {});

        return { success: true, bookingId };
      }),

    rejectOffer: protectedProcedure
      .input(z.object({ offerId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const offer = await db.getMatchOfferById(input.offerId);
        if (!offer) throw new TRPCError({ code: "NOT_FOUND" });
        const request = await db.getMatchRequestById(offer.requestId);
        if (!request || request.clientId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        await db.updateMatchOfferStatus(input.offerId, "rejected");
        return { ok: true };
      }),

    closeRequest: protectedProcedure
      .input(z.object({ requestId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const request = await db.getMatchRequestById(input.requestId);
        if (!request) throw new TRPCError({ code: "NOT_FOUND" });
        if (request.clientId !== ctx.user.id && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await db.updateMatchRequestStatus(input.requestId, "closed");
        return { ok: true };
      }),

    // ── Host ───────────────────────────────────────────────────────────────

    getMatchingRequests: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "host" && ctx.user.role !== "admin")
        throw new TRPCError({ code: "FORBIDDEN" });
      return db.getOpenRequestsMatchingHost(ctx.user.id);
    }),

    submitOffer: protectedProcedure
      .input(
        z.object({
          requestId: z.number(),
          listingId: z.number(),
          listingType: z.enum(["stay", "ride"]),
          message: z.string().optional(),
          extras: z.string().optional(),
          estimatedResponseTime: z.string().optional(),
          offerExpiresHours: z.number().int().min(2).max(48).default(24),
        })
      )
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "host" && ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const request = await db.getMatchRequestById(input.requestId);
        if (!request) throw new TRPCError({ code: "NOT_FOUND" });
        if (
          request.status === "offer_accepted" ||
          request.status === "closed" ||
          request.status === "expired"
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "This request is no longer accepting offers",
          });
        }
        if (request.expiresAt && new Date(request.expiresAt) < new Date()) {
          await db.updateMatchRequestStatus(input.requestId, "expired");
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "This request has expired",
          });
        }

        const existing = await db.getHostOfferForRequest(
          ctx.user.id,
          input.requestId
        );
        if (existing)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "You have already submitted an offer for this request",
          });

        const offerCount = await db.countActiveOffersByRequestId(
          input.requestId
        );
        const maxOffers = request.maxOffers ?? 5;
        if (offerCount >= maxOffers)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `This request has reached the maximum of ${maxOffers} offers`,
          });

        assertNoContactInfo(
          input.message,
          "Message must not contain phone numbers, email addresses, or links."
        );
        assertNoContactInfo(
          input.extras,
          "Extras field must not contain phone numbers, email addresses, or links."
        );

        // Auto-lookup listing price — hosts cannot change the price
        const listingPrice = await db.getListingPrice(
          input.listingId,
          input.listingType
        );
        if (!listingPrice)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Could not find listing price.",
          });

        const pricedListing =
          input.listingType === "stay"
            ? await db.getStayById(input.listingId)
            : await db.getRideById(input.listingId);
        if (
          !pricedListing ||
          pricedListing.hostId !== ctx.user.id ||
          input.listingType !== request.type
        )
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Choose your own listing matching this request.",
          });
        const clientOfferPrice = matchQuote(
          request,
          pricedListing,
          listingPrice
        ).totalPrice;

        const offerExpiresAt = new Date(
          Date.now() + input.offerExpiresHours * 3600 * 1000
        );

        const offerId = await db.createMatchOffer({
          requestId: input.requestId,
          hostId: ctx.user.id,
          listingId: input.listingId,
          listingType: input.listingType,
          offeredPrice: listingPrice,
          message: input.message,
          extras: input.extras,
          estimatedResponseTime: input.estimatedResponseTime,
          offerExpiresAt,
        });

        // Update request status to receiving_offers
        if (request.status === "open")
          await db.updateMatchRequestStatus(
            input.requestId,
            "receiving_offers"
          );

        // Notify client
        const client = await db.getUserById(request.clientId);
        const newCount = offerCount + 1;
        await db.insertNotification({
          userId: request.clientId,
          type: "match_offer_received",
          title: "New offer received!",
          message: `${ctx.user.name ?? "A host"} submitted an offer of KSh ${clientOfferPrice.toLocaleString()} for your ${request.type} request.`,
          relatedId: input.requestId,
        });
        if (client?.email) {
          sendOfferReceivedToClient({
            toEmail: client.email,
            toName: client.name ?? "",
            type: request.type,
            hostName: ctx.user.name ?? "A host",
            offeredPrice: clientOfferPrice,
            requestId: input.requestId,
            offerCount: newCount,
            offerExpiresAt,
          }).catch(() => {});

          // Schedule 2 reminder emails: at 50% and 85% of expiry window
          const totalMs = input.offerExpiresHours * 3600 * 1000;
          const reminder1Ms = totalMs * 0.5;
          const reminder2Ms = totalMs * 0.85;
          const hostDisplayName = ctx.user.name ?? "A host";
          const clientEmail = client.email;
          const clientName = client.name ?? "";
          const reqType = request.type;

          setTimeout(async () => {
            try {
              const offer = await db.getMatchOfferById(offerId);
              if (!offer || offer.status !== "pending") return; // already accepted/rejected
              await sendPaymentReminderToClient({
                toEmail: clientEmail,
                toName: clientName,
                type: reqType,
                hostName: hostDisplayName,
                offeredPrice: clientOfferPrice,
                bookingId: 0,
                expiresAt: offerExpiresAt,
                reminderNumber: 1,
              });
            } catch {}
          }, reminder1Ms);

          setTimeout(async () => {
            try {
              const offer = await db.getMatchOfferById(offerId);
              if (!offer || offer.status !== "pending") return;
              await sendPaymentReminderToClient({
                toEmail: clientEmail,
                toName: clientName,
                type: reqType,
                hostName: hostDisplayName,
                offeredPrice: clientOfferPrice,
                bookingId: 0,
                expiresAt: offerExpiresAt,
                reminderNumber: 2,
              });
            } catch {}
          }, reminder2Ms);
        }

        return { success: true, offerId };
      }),

    editOffer: protectedProcedure
      .input(
        z.object({
          offerId: z.number(),
          message: z.string().optional(),
          extras: z.string().optional(),
          estimatedResponseTime: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const offer = await db.getMatchOfferById(input.offerId);
        if (!offer || offer.hostId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        if (offer.status !== "pending")
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Cannot edit an accepted or rejected offer",
          });
        await db.updateMatchOffer(input.offerId, input);
        return { ok: true };
      }),

    withdrawOffer: protectedProcedure
      .input(z.object({ offerId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const offer = await db.getMatchOfferById(input.offerId);
        if (!offer || offer.hostId !== ctx.user.id)
          throw new TRPCError({ code: "FORBIDDEN" });
        if (offer.status !== "pending")
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Cannot withdraw an accepted offer",
          });
        await db.updateMatchOfferStatus(input.offerId, "withdrawn");
        return { ok: true };
      }),

    getMyOffers: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "host" && ctx.user.role !== "admin")
        throw new TRPCError({ code: "FORBIDDEN" });
      return db.getMatchOffersByHostId(ctx.user.id);
    }),

    // ── Admin ──────────────────────────────────────────────────────────────

    adminGetAllRequests: protectedProcedure.query(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      const requests = await db.getAllMatchRequests();
      const withCounts = await Promise.all(
        requests.map(async r => {
          const offerCount = await db.countActiveOffersByRequestId(r.id);
          return { ...r, offerCount };
        })
      );
      return withCounts;
    }),

    adminGetRequestOffers: protectedProcedure
      .input(z.object({ requestId: z.number() }))
      .query(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        const offers = await db.getMatchOffersByRequestId(input.requestId);
        const enriched = await Promise.all(
          offers.map(async offer => {
            let bookingId: number | null = null;
            let bookingStatus: string | null = null;
            const request = await db.getMatchRequestById(input.requestId);
            if (offer.status === "accepted" && request) {
              const booking = await db.getBookingByOfferContext(
                request.clientId,
                offer.hostId,
                offer.listingId,
                offer.listingType
              );
              if (booking) {
                bookingId = booking.id;
                bookingStatus = booking.status;
              }
            }
            return { ...offer, bookingId, bookingStatus };
          })
        );
        return enriched;
      }),

    adminCloseRequest: protectedProcedure
      .input(z.object({ requestId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await db.updateMatchRequestStatus(input.requestId, "closed");
        return { ok: true };
      }),

    adminRemoveOffer: protectedProcedure
      .input(z.object({ offerId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        await db.deleteMatchOffer(input.offerId);
        return { ok: true };
      }),

    debugMatchRequest: protectedProcedure
      .input(
        z.object({
          type: z.enum(["stay", "ride"]),
          location: z.string().optional(),
          budgetMin: z.number().optional(),
          budgetMax: z.number().optional(),
          numberOfGuests: z.number().optional(),
          numberOfBedrooms: z.number().optional(),
          checkIn: z.string().optional(),
          checkOut: z.string().optional(),
          vehicleType: z.string().optional(),
        })
      )
      .query(async ({ input, ctx }) => {
        if (ctx.user.role !== "admin")
          throw new TRPCError({ code: "FORBIDDEN" });
        if (input.type === "stay") {
          const matches = await db.findMatchingStayHosts(input);
          const withHosts = await Promise.all(
            matches.map(async m => {
              const host = await db.getUserById(m.hostId);
              return { ...m, hostName: host?.name, hostEmail: host?.email };
            })
          );
          return { type: "stay", matches: withHosts, count: withHosts.length };
        } else {
          const matches = await db.findMatchingRideHosts(input);
          const withHosts = await Promise.all(
            matches.map(async m => {
              const host = await db.getUserById(m.hostId);
              return { ...m, hostName: host?.name, hostEmail: host?.email };
            })
          );
          return { type: "ride", matches: withHosts, count: withHosts.length };
        }
      }),
  }),

  // ── Saved Cards ────────────────────────────────────────────────────────────
  cards: router({
    getCards: protectedProcedure.query(async ({ ctx }) => {
      return db.getSavedCards(ctx.user.id);
    }),

    // Called after Flutterwave inline modal completes — verifies tx & saves token
    saveFromFlutterwave: protectedProcedure
      .input(
        z.object({
          transactionId: z.number(),
          txRef: z.string(),
          nickname: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const FLW_SECRET = process.env.FLW_SECRET_KEY;
        if (!FLW_SECRET)
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Flutterwave not configured",
          });

        // Verify transaction with Flutterwave
        const verify = await fetch(
          `https://api.flutterwave.com/v3/transactions/${input.transactionId}/verify`,
          {
            headers: { Authorization: `Bearer ${FLW_SECRET}` },
          }
        ).then(r => r.json());

        if (
          verify.status !== "success" ||
          verify.data.status !== "successful"
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Card verification failed",
          });
        }

        const card = verify.data.card;
        if (!card?.token)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "No card token returned",
          });

        // Parse card type from issuer string
        const issuerLower = (card.issuer ?? "").toLowerCase();
        const cardType = issuerLower.includes("visa")
          ? "visa"
          : issuerLower.includes("master")
            ? "mastercard"
            : issuerLower.includes("amex")
              ? "amex"
              : issuerLower.includes("discover")
                ? "discover"
                : "other";

        const [expMonth, expYearShort] = (card.expiry ?? "12/99").split("/");
        const expiryYear = 2000 + parseInt(expYearShort ?? "99");

        const existing = await db.getSavedCards(ctx.user.id);
        const isFirst = existing.length === 0;

        const nickname =
          input.nickname ||
          `${cardType.charAt(0).toUpperCase() + cardType.slice(1)} ••••${card.last_4digits}`;

        const id = await db.insertSavedCard({
          userId: ctx.user.id,
          nickname,
          cardType: cardType as any,
          last4: card.last_4digits ?? "0000",
          expiryMonth: parseInt(expMonth ?? "12"),
          expiryYear,
          flwToken: card.token,
          flwEmail: verify.data.customer?.email ?? ctx.user.email ?? "",
          isDefault: isFirst ? 1 : 0,
        });
        return { success: true, id };
      }),

    // Charge a saved card directly (for orders)
    chargeCard: protectedProcedure
      .input(
        z.object({
          cardId: z.number(),
          amount: z.number().positive(),
          orderId: z.number().optional(),
          bookingId: z.number().optional(),
          description: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const FLW_SECRET = process.env.FLW_SECRET_KEY;
        if (!FLW_SECRET)
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Flutterwave not configured",
          });

        const cards = await db.getSavedCards(ctx.user.id);
        const card = (cards as any[]).find(c => c.id === input.cardId);
        if (!card)
          throw new TRPCError({ code: "NOT_FOUND", message: "Card not found" });
        if (!card.flwToken)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Card has no payment token. Please re-add it.",
          });

        const txRef = `affix-${input.orderId ? `order-${input.orderId}` : `booking-${input.bookingId}`}-${Date.now()}`;

        const payload = {
          token: card.flwToken,
          currency: "KES",
          country: "KE",
          amount: input.amount,
          email: card.flwEmail,
          first_name: ctx.user.name?.split(" ")[0] ?? "Customer",
          last_name: ctx.user.name?.split(" ").slice(1).join(" ") ?? "",
          narration: input.description ?? "Affix payment",
          tx_ref: txRef,
        };

        const res = await fetch(
          "https://api.flutterwave.com/v3/tokenized-charges",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${FLW_SECRET}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
          }
        ).then(r => r.json());

        if (
          res.status !== "success" ||
          !["successful", "pending"].includes(res.data?.status)
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: res.message ?? "Card charge failed",
          });
        }

        return {
          success: true,
          txRef,
          flwRef: res.data.flw_ref,
          status: res.data.status,
          amount: res.data.amount,
        };
      }),

    // Flutterwave public key for the frontend
    getFlwPublicKey: protectedProcedure.query(() => {
      return { key: process.env.FLW_PUBLIC_KEY ?? "" };
    }),

    setDefault: protectedProcedure
      .input(z.object({ cardId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await db.setDefaultCard(input.cardId, ctx.user.id);
        return { success: true };
      }),

    removeCard: protectedProcedure
      .input(z.object({ cardId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await db.deleteSavedCard(input.cardId, ctx.user.id);
        return { success: true };
      }),
  }),
});

export type AppRouter = typeof appRouter;
