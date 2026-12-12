import { createHash, randomBytes } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { getRawPoolExport } from "../db";
import { sendManualBookingInvoice, sendOnboardingReminder } from "./email";
import { invoiceUrlForToken } from "./invoices";
import { normalizeCcEmails } from "./manualBookings";

const manualSubject = /^\[Affix\] Service booking #(\d+)$/;
const reminderSubject = /^\[Affix\] Reminder: complete setup for offline booking #(\d+)$/;

function parseEmails(value: unknown) {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch { return []; }
}

export function supportedEmailDeliverySubject(subject: string) {
  const manual = subject.match(manualSubject);
  if (manual) return { type: "manual_booking" as const, id: Number(manual[1]) };
  const reminder = subject.match(reminderSubject);
  if (reminder) return { type: "onboarding_reminder" as const, id: Number(reminder[1]) };
  return null;
}

export async function resendEmailDelivery(logId: number) {
  const pool = await getRawPoolExport();
  if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable." });
  const [logRows] = (await pool.execute(
    `SELECT id,recipient,subject FROM emailDeliveryLogs WHERE id=? LIMIT 1`, [logId]
  )) as any;
  const log = logRows[0];
  if (!log) throw new TRPCError({ code: "NOT_FOUND", message: "Email delivery record not found." });
  const [recentRows] = (await pool.execute(
    `SELECT id FROM emailDeliveryLogs
      WHERE id<>? AND LOWER(recipient)=LOWER(?) AND subject=?
        AND createdAt>=DATE_SUB(NOW(),INTERVAL 2 MINUTE) LIMIT 1`,
    [logId, log.recipient, log.subject]
  )) as any;
  if (recentRows[0])
    throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "This email was already sent recently. Wait two minutes before trying again." });
  const target = supportedEmailDeliverySubject(log.subject);
  if (!target) throw new TRPCError({ code: "BAD_REQUEST", message: "This email type cannot be resent from Infrastructure." });

  if (target.type === "manual_booking") {
    const [rows] = (await pool.execute(
      `SELECT mb.*,u.name clientName,u.email clientEmail,bi.publicToken FROM manualBookings mb
         JOIN users u ON u.id=mb.clientId JOIN bookingInvoices bi ON bi.manualBookingId=mb.id
        WHERE mb.id=? AND LOWER(u.email)=LOWER(?) LIMIT 1`, [target.id, log.recipient]
    )) as any;
    const booking = rows[0];
    if (!booking) throw new TRPCError({ code: "BAD_REQUEST", message: "The logged recipient no longer matches this invoice." });
    const [items] = (await pool.execute(
      `SELECT description,startAt,endAt,quantity,unitPrice,lineTotal,notes FROM manualBookingItems WHERE manualBookingId=? ORDER BY sortOrder,id`, [target.id]
    )) as any;
    const cc = normalizeCcEmails(parseEmails(booking.ccEmailsJson), booking.clientEmail);
    await sendManualBookingInvoice({
      toEmail: booking.clientEmail, toName: booking.clientName, cc, manualBookingId: target.id,
      reference: booking.reference ?? undefined, notes: booking.notes ?? undefined,
      invoiceUrl: invoiceUrlForToken(booking.publicToken), totalAmount: Number(booking.totalAmount), amountPaid: Number(booking.amountPaid),
      items: (items as any[]).map(item => ({ ...item, startAt: item.startAt ? new Date(item.startAt).toISOString() : null, quantity: Number(item.quantity), unitPrice: Number(item.unitPrice), lineTotal: Number(item.lineTotal) })),
    });
    return { success: true as const, recipient: booking.clientEmail, type: target.type, entityId: target.id };
  }

  const [rows] = (await pool.execute(
    `SELECT r.*,u.name,u.email,u.passwordHash,COALESCE(s.status,rd.status) listingStatus,
            COALESCE(b.totalPrice,o.total) totalAmount,COALESCE(b.paymentStatus,o.paymentStatus) paymentStatus,
            COALESCE(b.amountPaid,o.amountPaid) amountPaid,i.publicToken invoiceToken
       FROM onboardingReminders r JOIN users u ON u.id=r.userId
       LEFT JOIN bookings b ON r.subjectType='booking' AND b.id=r.bookingId
       LEFT JOIN orders o ON r.subjectType='order' AND o.id=r.orderId
       LEFT JOIN stays s ON r.listingType='stay' AND s.id=r.listingId
       LEFT JOIN rides rd ON r.listingType='ride' AND rd.id=r.listingId
       LEFT JOIN bookingInvoices i ON (i.bookingId=r.bookingId AND r.subjectType='booking') OR (i.orderId=r.orderId AND r.subjectType='order')
      WHERE r.subjectType='booking' AND r.bookingId=? AND LOWER(u.email)=LOWER(?) ORDER BY r.id DESC`,
    [target.id, log.recipient]
  )) as any;
  if (rows.length !== 1)
    throw new TRPCError({ code: "BAD_REQUEST", message: rows.length ? "This email matches multiple reminder recipients and cannot be safely resent." : "The logged recipient no longer matches this reminder." });
  const reminder = rows[0];
  const accountDone = !!reminder.passwordHash;
  const listingDone = reminder.recipientRole !== "host" || !reminder.listingId || reminder.listingStatus === "active";
  if (accountDone && listingDone)
    throw new TRPCError({ code: "BAD_REQUEST", message: "Setup is already complete, so this reminder was not resent." });
  let setupUrl: string | undefined;
  let setupTokenHash: string | undefined;
  if (!accountDone) {
    const token = randomBytes(32).toString("hex");
    const hash = createHash("sha256").update(token).digest("hex");
    setupTokenHash = hash;
    await pool.execute(`INSERT INTO accountInvites (userId,tokenHash,expiresAt) VALUES (?,?,DATE_ADD(NOW(),INTERVAL 7 DAY))`, [reminder.userId, hash]);
    setupUrl = `${process.env.APP_URL ?? "https://affixworld.com"}/complete-account?token=${token}`;
  }
  const labels = ["24-hour", "4-day", "15-day", "30-day"];
  const total = Number(reminder.totalAmount ?? 0);
  const balance = Math.max(0, total - Number(reminder.amountPaid ?? 0));
  await sendOnboardingReminder({
    toEmail: reminder.email, toName: reminder.name ?? "there", role: reminder.recipientRole,
    setupUrl, listingNeedsCompletion: !listingDone, listingId: reminder.listingId,
    listingType: reminder.listingType, bookingId: target.id, stageLabel: labels[reminder.stage] ?? "follow-up",
    kind: "booking", invoiceUrl: reminder.invoiceToken ? invoiceUrlForToken(reminder.invoiceToken) : undefined, balance,
  });
  if (setupTokenHash) {
    // Keep the previous working setup link valid until the replacement email is
    // confirmed sent. This prevents a temporary SMTP outage from locking the user out.
    await pool.execute(
      `UPDATE accountInvites SET usedAt=NOW() WHERE userId=? AND tokenHash<>? AND usedAt IS NULL`,
      [reminder.userId, setupTokenHash]
    );
  }
  return { success: true as const, recipient: reminder.email, type: target.type, entityId: target.id };
}
