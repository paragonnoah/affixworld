import nodemailer from "nodemailer";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { getRawPoolExport } from "../db";
import {
  sendBookingBalanceWhatsApp,
  sendConfirmCheckinWhatsApp,
  sendEmailWhatsAppCompanion,
} from "./emailWhatsApp";

const BRAND = "Affix • Stay • Ride • Wear";

let _warnedOnce = false;
let _previewSequence = 0;
async function logDelivery(
  to: string,
  subject: string,
  status: "sent" | "failed",
  providerMessageId?: string,
  error?: string
) {
  try {
    const pool = await getRawPoolExport();
    if (pool)
      await pool.execute(
        "INSERT INTO emailDeliveryLogs (recipient,subject,status,providerMessageId,error) VALUES (?,?,?,?,?)",
        [
          to,
          subject,
          status,
          providerMessageId ?? null,
          error?.slice(0, 2000) ?? null,
        ]
      );
  } catch {}
}
function getTransporter() {
  // Read lazily so dotenv has time to load before these are evaluated
  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT ?? "587");
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) {
    if (!_warnedOnce) {
      console.warn(
        "[email] SMTP not configured — emails will not be sent. Set SMTP_HOST, SMTP_USER, SMTP_PASS."
      );
      _warnedOnce = true;
    }
    return null;
  }
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 30_000,
    greetingTimeout: 30_000,
    socketTimeout: 60_000,
    tls: { rejectUnauthorized: false },
  });
}

function fromEmail() {
  return process.env.FROM_EMAIL ?? "noreply@affixworld.com";
}
function appUrl() {
  return process.env.NODE_ENV === "development"
    ? (process.env.APP_URL ?? "http://localhost:3000")
    : "https://affixworld.com";
}

async function send(
  to: string,
  subject: string,
  html: string,
  opts?: { required?: boolean; skipWhatsApp?: boolean; cc?: string[] }
) {
  const previewDir = process.env.EMAIL_PREVIEW_DIR;
  if (previewDir) {
    await mkdir(previewDir, { recursive: true });
    const slug = subject
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 70);
    const filename = `${String(++_previewSequence).padStart(2, "0")}-${slug}.html`;
    await writeFile(
      path.join(previewDir, filename),
      `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${subject}</title><style>body{margin:0;padding:24px;background:#f1f5f9}</style></head><body>${html}</body></html>`
    );
    return;
  }
  const t = getTransporter();
  if (!t) {
    if (opts?.required)
      throw new Error("Email service is not configured — contact support");
    return;
  }
  try {
    const sender = fromEmail();
    const recipients = [to, ...(opts?.cc ?? [])];
    const result = await t.sendMail({
      from: `"${BRAND}" <${sender}>`,
      replyTo: sender,
      // Keep the SMTP return-path aligned with the visible From domain. DMARC
      // can use this SPF alignment even while the host's DKIM record is being repaired.
      envelope: { from: sender, to: recipients },
      to,
      cc: opts?.cc?.length ? opts.cc : undefined,
      subject,
      html,
    });
    await logDelivery(to, subject, "sent", result.messageId);
    if (!opts?.skipWhatsApp) {
      await sendEmailWhatsAppCompanion(to, subject, html).catch(error =>
        console.warn(
          "[email-whatsapp] Companion notification failed:",
          error instanceof Error ? error.message : error
        )
      );
    }
  } catch (e: any) {
    console.warn("[email] Failed to send:", e?.message);
    await logDelivery(
      to,
      subject,
      "failed",
      undefined,
      e?.message ?? "Unknown error"
    );
    if (opts?.required)
      throw new Error(
        `Could not send verification email: ${e?.message ?? "unknown error"}`
      );
  }
}

const escapeEmailHtml = (value: string) =>
  value.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function sendManualBookingInvoice(opts: {
  toEmail: string;
  toName: string;
  cc?: string[];
  manualBookingId: number;
  reference?: string;
  notes?: string;
  invoiceUrl: string;
  totalAmount: number;
  amountPaid: number;
  updated?: boolean;
  items: Array<{ description: string; startAt?: string | null; quantity: number; unitPrice: number; lineTotal: number; notes?: string | null }>;
}) {
  const rows = opts.items.map(item => `<tr><td style="padding:9px;border-bottom:1px solid #eee"><strong>${escapeEmailHtml(item.description)}</strong>${item.startAt ? `<br><span style="font-size:12px;color:#666">${escapeEmailHtml(new Date(item.startAt).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" }))}</span>` : ""}${item.notes ? `<br><span style="font-size:12px;color:#666">${escapeEmailHtml(item.notes)}</span>` : ""}</td><td style="padding:9px;text-align:center;border-bottom:1px solid #eee">${item.quantity}</td><td style="padding:9px;text-align:right;border-bottom:1px solid #eee">${ksh(item.lineTotal)}</td></tr>`).join("");
  const balance = Math.max(0, opts.totalAmount - opts.amountPaid);
  const html = base(opts.updated ? "Your Affix service booking was updated" : "Your Affix service booking", `<p>Hi ${escapeEmailHtml(opts.toName || "there")},</p><p>${opts.updated ? "We have updated your service booking. The latest services, dates, amounts and notes are shown below." : "We have created your service booking and combined everything into one invoice."}</p><table style="width:100%;border-collapse:collapse;margin:18px 0"><thead><tr><th style="text-align:left;padding:9px">Service</th><th style="padding:9px">Qty</th><th style="text-align:right;padding:9px">Amount</th></tr></thead><tbody>${rows}</tbody></table>${opts.notes ? `<p><strong>Notes:</strong> ${escapeEmailHtml(opts.notes)}</p>` : ""}<p><strong>Total:</strong> ${ksh(opts.totalAmount)}<br><strong>Paid:</strong> ${ksh(opts.amountPaid)}<br><strong>Balance:</strong> ${ksh(balance)}</p>${btn(opts.invoiceUrl, "View Invoice")}${balance > 0 ? `${btn(`${opts.invoiceUrl}?pay=partial`, "Make Partial Payment")}${btn(`${opts.invoiceUrl}?pay=full`, "Pay in Full")}` : ""}<p style="font-size:12px;color:#777">Reference: ${escapeEmailHtml(opts.reference || `Manual booking #${opts.manualBookingId}`)}</p>`);
  await send(opts.toEmail, `[Affix] Service booking #${opts.manualBookingId}`, html, { required: true, skipWhatsApp: true, cc: opts.cc });
}

export async function sendManualBookingPaymentConfirmation(opts: {
  toEmail: string;
  toName: string;
  cc?: string[];
  manualBookingId: number;
  amount: number;
  totalAmount: number;
  amountPaid: number;
  confirmationCode?: string | null;
  invoiceUrl: string;
}) {
  const balance = Math.max(0, opts.totalAmount - opts.amountPaid);
  const html = base("Payment received", `<p>Hi ${escapeEmailHtml(opts.toName || "there")},</p><p>We have received your payment of <strong>${ksh(opts.amount)}</strong> for Affix service booking <strong>#${opts.manualBookingId}</strong>.</p><div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;padding:18px;margin:20px 0"><p>Total: <strong>${ksh(opts.totalAmount)}</strong></p><p>Paid: <strong>${ksh(opts.amountPaid)}</strong></p><p>Balance: <strong>${ksh(balance)}</strong></p>${opts.confirmationCode ? `<p>Confirmation: <strong>${escapeEmailHtml(opts.confirmationCode)}</strong></p>` : ""}</div>${btn(opts.invoiceUrl, "View Updated Invoice")}`);
  await send(opts.toEmail, `[Affix] Payment received for service booking #${opts.manualBookingId}`, html, {
    required: true,
    skipWhatsApp: true,
    cc: opts.cc,
  });
}

const ksh = (n: number) => `KSh ${n.toLocaleString()}`;

function base(title: string, body: string) {
  return `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#333;border:1px solid #e5e5e5;border-radius:8px;overflow:hidden">
    <div style="background:#ffffff;padding:20px 24px;text-align:center;border-bottom:3px solid #E8460A">
      <img src="${appUrl()}/affix-logo-email.png" alt="Affix" style="height:56px;display:inline-block" />
    </div>
    <div style="background:#E8460A;padding:14px 24px;text-align:center">
      <p style="color:white;margin:0;font-size:15px;font-weight:600;letter-spacing:0.01em">${title}</p>
    </div>
    <div style="padding:32px 24px">${body}</div>
    <div style="background:#f8f8f8;padding:16px;text-align:center;font-size:12px;color:#888;border-top:1px solid #e5e5e5">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto">
        <tr>
          <td style="padding-right:6px;vertical-align:middle;line-height:0">
            <img src="${appUrl()}/favicon.png" alt="Affix" width="18" height="18" style="display:block;border:0" />
          </td>
          <td style="vertical-align:middle;font-weight:600;color:#555;font-size:12px">${BRAND}</td>
        </tr>
      </table>
      <p style="margin:6px 0 0"><a href="${appUrl()}" style="color:#E8460A;text-decoration:none">affixworld.com</a></p>
    </div>
  </div>`;
}

function btn(url: string, label: string) {
  return `<div style="text-align:center;margin:28px 0">
    <a href="${url}" style="background:#E8460A;color:white;padding:14px 32px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px">${label}</a>
  </div>`;
}

// ── Welcome ─────────────────────────────────────────────────────────────────
export async function sendWelcomeEmail(email: string, name: string) {
  const html = base(
    "Welcome to Affix!",
    `
    <p>Hi ${name},</p>
    <p>Welcome to <strong>Affix</strong> — your home for premium stays, rides, and Royale Wear.</p>
    <p>Your account is ready. Start exploring below:</p>
    ${btn(appUrl(), "Explore Affix")}
    <p style="color:#666;font-size:13px">If you didn't create this account, please ignore this email.</p>
  `
  );
  await send(email, "Welcome to Affix! 🎉", html);
}

// ── Login notification (only for new/unrecognised devices) ──────────────────
export async function sendLoginNotification(
  email: string,
  name: string,
  deviceInfo?: string
) {
  const now = new Date().toLocaleString("en-KE", {
    timeZone: "Africa/Nairobi",
    dateStyle: "medium",
    timeStyle: "short",
  });
  const html = base(
    "New Device Sign-In",
    `
    <p>Hi ${name},</p>
    <p>A <strong>new device</strong> just signed in to your Affix account.</p>
    <div style="background:#fff8f0;border:1.5px solid #fcd34d;border-radius:10px;padding:16px 20px;margin:20px 0">
      <p style="margin:0 0 6px;font-size:13px;color:#92400e"><strong>Time:</strong> ${now} EAT</p>
      ${deviceInfo ? `<p style="margin:0;font-size:13px;color:#92400e"><strong>Device:</strong> ${deviceInfo}</p>` : ""}
    </div>
    <p>If this was you, no action is needed. If you don't recognise this sign-in, secure your account immediately.</p>
    ${btn(`${appUrl()}/settings`, "Secure My Account")}
  `
  );
  await send(email, "🔐 New device sign-in to your Affix account", html);
}

// ── Booking request — to guest ───────────────────────────────────────────────
export async function sendBookingRequestConfirmation(opts: {
  toEmail: string;
  toName: string;
  bookingId: number;
  type: "stay" | "ride";
  title: string;
  startDate: string;
  endDate: string;
  totalPrice: number;
}) {
  const dashUrl = `${appUrl()}/dashboard`;
  const html = base(
    "Booking Request Received",
    `
    <p>Hi ${opts.toName},</p>
    <p>Your booking request has been submitted successfully!</p>
    <div style="background:#f9f9f9;border-radius:8px;padding:20px;margin:20px 0">
      <p style="margin:0 0 8px"><strong>${opts.title}</strong></p>
      <p style="margin:4px 0;color:#666;font-size:13px">📅 ${opts.startDate} → ${opts.endDate}</p>
      <p style="margin:4px 0;font-weight:bold">Total: ${ksh(opts.totalPrice)}</p>
    </div>
    <p>The host will review your request. You'll receive an email once they approve or decline it.</p>
    ${btn(dashUrl, "View My Bookings")}
  `
  );
  await send(opts.toEmail, `Booking Request Submitted – ${opts.title}`, html);
}

// ── Booking request — to host ────────────────────────────────────────────────
export async function sendBookingRequestToHost(opts: {
  toEmail: string;
  toName: string;
  bookingId: number;
  type: "stay" | "ride";
  title: string;
  guestName: string;
  startDate: string;
  endDate: string;
  totalPrice: number;
  basePrice: number;
  hostFee: number;
}) {
  const hostEarnings = opts.basePrice;
  const hostUrl = `${appUrl()}/host`;
  const html = base(
    "New Booking Request",
    `
    <p>Hi ${opts.toName},</p>
    <p><strong>${opts.guestName}</strong> has sent a booking request for your ${opts.type}.</p>
    <div style="background:#f9f9f9;border-radius:8px;padding:20px;margin:20px 0">
      <p style="margin:0 0 8px"><strong>${opts.title}</strong></p>
      <p style="margin:4px 0;color:#666;font-size:13px">📅 ${opts.startDate} → ${opts.endDate}</p>
      <p style="margin:4px 0;color:#666;font-size:13px">Guest: ${opts.guestName}</p>
      <p style="margin:8px 0 0;font-weight:bold">Your payout: ${ksh(hostEarnings)}</p>
    </div>
    <p>Please approve or decline this request from your host dashboard.</p>
    ${btn(hostUrl, "Review Request")}
  `
  );
  await send(opts.toEmail, `New Booking Request – ${opts.title}`, html);
}

// ── Booking approved — to guest ──────────────────────────────────────────────
export async function sendBookingApproved(opts: {
  toEmail: string;
  toName: string;
  bookingId: number;
  type: "stay" | "ride";
  title: string;
  startDate: string;
  endDate: string;
  totalPrice: number;
}) {
  const dashUrl = `${appUrl()}/dashboard`;
  const html = base(
    "Booking Approved ✓",
    `
    <p>Hi ${opts.toName},</p>
    <p>Great news! Your booking request has been <strong style="color:#16a34a">approved</strong>.</p>
    <div style="background:#f0fdf4;border-left:4px solid #16a34a;border-radius:4px;padding:16px;margin:20px 0">
      <p style="margin:0 0 8px"><strong>${opts.title}</strong></p>
      <p style="margin:4px 0;color:#666;font-size:13px">📅 ${opts.startDate} → ${opts.endDate}</p>
      <p style="margin:8px 0 0;font-weight:bold">Amount to pay: ${ksh(opts.totalPrice)}</p>
    </div>
    <p>Complete payment now to secure your booking. Your spot will be held for 30 minutes.</p>
    ${btn(dashUrl, "Complete Payment")}
  `
  );
  await send(opts.toEmail, `Booking Approved – Pay Now to Confirm`, html);
}

// ── Booking declined — to guest ──────────────────────────────────────────────
export async function sendBookingDeclined(opts: {
  toEmail: string;
  toName: string;
  bookingId: number;
  type: "stay" | "ride";
  title: string;
}) {
  const html = base(
    "Booking Update",
    `
    <p>Hi ${opts.toName},</p>
    <p>Unfortunately, your booking request for <strong>${opts.title}</strong> was declined by the host.</p>
    <p>Don't worry — there are many other great ${opts.type === "stay" ? "places to stay" : "vehicles to hire"} on Affix.</p>
    ${btn(`${appUrl()}/${opts.type}s`, `Browse Other ${opts.type === "stay" ? "Stays" : "Rides"}`)}
  `
  );
  await send(opts.toEmail, `Booking Request Declined – ${opts.title}`, html);
}

// ── Booking payment confirmed — to guest ─────────────────────────────────────
export async function sendBookingPaymentConfirmed(opts: {
  toEmail: string;
  toName: string;
  bookingId: number;
  type: "stay" | "ride";
  title: string;
  startDate: string;
  endDate: string;
  totalPrice: number;
  invoiceUrl?: string;
}) {
  const trackUrl = `${appUrl()}/dashboard`;
  const html = base(
    "Payment Confirmed — Booking Secured! ✓",
    `
    <p>Hi ${opts.toName},</p>
    <p>Your payment has been received and your booking is <strong style="color:#16a34a">confirmed</strong>!</p>
    <div style="background:#f9f9f9;border-radius:8px;padding:20px;margin:20px 0">
      <h2 style="margin:0 0 4px;font-size:16px">${opts.title}</h2>
      <p style="margin:4px 0;color:#666;font-size:13px">📅 ${opts.startDate} → ${opts.endDate}</p>
      <p style="margin:8px 0 0;font-weight:bold">Amount paid: ${ksh(opts.totalPrice)}</p>
    </div>
    <div style="background:#f0fdf4;border-radius:8px;padding:16px;margin:20px 0;font-size:13px">
      <strong>What's next?</strong>
      <ol style="margin:8px 0 0;padding-left:20px;line-height:1.8">
        <li>Payment confirmed ✓</li>
        <li>Contact the host to arrange details</li>
        <li>Confirm check-in from your dashboard when you arrive</li>
      </ol>
    </div>
    ${btn(trackUrl, "View Booking")}
    ${btn(`${appUrl()}/dashboard?confirmCheckin=${opts.bookingId}`, "Confirm Check-in")}
    ${opts.invoiceUrl ? `<p style="text-align:center;margin:12px 0 0"><a href="${opts.invoiceUrl}" style="color:#E8460A;font-size:13px">View Invoice</a></p>` : ""}
  `
  );
  await send(
    opts.toEmail,
    `Payment Confirmed – Booking #${opts.bookingId} Secured`,
    html,
    { skipWhatsApp: true }
  );
  await sendConfirmCheckinWhatsApp({
    email: opts.toEmail,
    name: opts.toName,
    bookingId: opts.bookingId,
    listingTitle: opts.title,
    dates: `${opts.startDate} to ${opts.endDate}`,
  }).catch(error =>
    console.warn(
      "[checkin-whatsapp] Notification failed:",
      error instanceof Error ? error.message : error
    )
  );
}

// ── Booking confirmed — to host ──────────────────────────────────────────────
export async function sendHostBookingConfirmed(opts: {
  toEmail: string;
  toName: string;
  bookingId: number;
  type: "stay" | "ride";
  title: string;
  guestName: string;
  startDate: string;
  endDate: string;
  hostEarnings: number;
}) {
  const html = base(
    "Booking Confirmed — Payment Received",
    `
    <p>Hi ${opts.toName},</p>
    <p><strong>${opts.guestName}</strong>'s payment has been received. The booking for <strong>${opts.title}</strong> is now confirmed.</p>
    <div style="background:#f9f9f9;border-radius:8px;padding:20px;margin:20px 0">
      <p style="margin:4px 0;color:#666;font-size:13px">📅 ${opts.startDate} → ${opts.endDate}</p>
      <p style="margin:4px 0;color:#666;font-size:13px">Guest: ${opts.guestName}</p>
      <p style="margin:8px 0 0;font-weight:bold">Your earnings (held in escrow): ${ksh(opts.hostEarnings)}</p>
    </div>
    <p style="font-size:13px;color:#666">Funds will be released to your balance after the guest confirms check-in + 30 minutes dispute window.</p>
    ${btn(`${appUrl()}/host`, "View Host Dashboard")}
  `
  );
  await send(
    opts.toEmail,
    `Booking Confirmed – ${opts.title} – Payment Received`,
    html
  );
}

// ── Booking cancelled ────────────────────────────────────────────────────────
export async function sendBookingCancelled(opts: {
  toEmail: string;
  toName: string;
  bookingId: number;
  title: string;
  cancelledBy: "guest" | "host";
}) {
  const html = base(
    "Booking Cancelled",
    `
    <p>Hi ${opts.toName},</p>
    <p>Booking <strong>#${opts.bookingId}</strong> for <strong>${opts.title}</strong> has been cancelled by the ${opts.cancelledBy}.</p>
    ${btn(`${appUrl()}/dashboard`, "View Dashboard")}
  `
  );
  await send(opts.toEmail, `Booking Cancelled – ${opts.title}`, html);
}

// ── Order confirmation (apparel) ─────────────────────────────────────────────
export async function sendOrderPaymentLink(opts: {
  toEmail: string;
  toName: string;
  orderNumber: string;
  orderId: number;
  items: {
    name: string;
    quantity: number;
    size?: string;
    color?: string;
    price: number;
  }[];
  subtotal: number;
  shippingCost: number;
  total: number;
  shippingMethod: string;
  shippingAddress?: string;
  checkoutUrl: string;
  invoiceUrl?: string;
}) {
  const isPickup = opts.shippingMethod === "In Store Pick Up";
  const itemRows = opts.items
    .map(
      i =>
        `<tr>
      <td style="padding:8px 0;border-bottom:1px solid #f0f0f0">${i.name}${i.size ? ` (${i.size})` : ""}${i.color ? ` · ${i.color}` : ""}</td>
      <td style="padding:8px 0;border-bottom:1px solid #f0f0f0;text-align:center">${i.quantity}</td>
      <td style="padding:8px 0;border-bottom:1px solid #f0f0f0;text-align:right">${ksh(i.price * i.quantity)}</td>
    </tr>`
    )
    .join("");

  const html = base(
    "Complete Your Payment",
    `
    <p>Hi ${opts.toName},</p>
    <p>Your order has been received. Please complete your payment to confirm it.</p>
    <div style="background:#fff8f6;border-left:4px solid #E8460A;border-radius:8px;padding:20px;margin:24px 0">
      <h2 style="margin:0 0 4px;font-size:16px">Order ${opts.orderNumber}</h2>
      <p style="margin:0;color:#666;font-size:13px">Awaiting payment</p>
    </div>
    <table style="width:100%;border-collapse:collapse">
      <thead>
        <tr>
          <th style="text-align:left;padding-bottom:8px;border-bottom:2px solid #eee;font-size:13px;color:#666">Item</th>
          <th style="text-align:center;padding-bottom:8px;border-bottom:2px solid #eee;font-size:13px;color:#666">Qty</th>
          <th style="text-align:right;padding-bottom:8px;border-bottom:2px solid #eee;font-size:13px;color:#666">Price</th>
        </tr>
      </thead>
      <tbody>${itemRows}</tbody>
    </table>
    <div style="margin-top:16px;text-align:right">
      ${opts.shippingCost > 0 ? `<p style="margin:4px 0;color:#666">Subtotal: ${ksh(opts.subtotal)}</p><p style="margin:4px 0;color:#666">Shipping: ${ksh(opts.shippingCost)}</p>` : ""}
      <p style="margin:8px 0 0;font-size:18px;font-weight:bold">Amount Due: ${ksh(opts.total)}</p>
    </div>
    <div style="margin:24px 0;padding:16px;border-left:4px solid #E8460A;background:#fff8f6">
      <h3 style="margin:0 0 8px;font-size:14px">${isPickup ? "📦 Pick Up Details" : "🚚 Delivery Details"}</h3>
      ${
        isPickup
          ? `<p style="margin:0;font-size:13px">Ready for collection at our store after payment.<br><strong>Location:</strong> Affix Store, Nairobi<br><strong>Hours:</strong> Mon–Sat, 9am–6pm</p>`
          : `<p style="margin:0;font-size:13px"><strong>Shipping to:</strong> ${opts.shippingAddress ?? ""}<br><strong>Method:</strong> ${opts.shippingMethod}<br>Estimated delivery: 3–7 business days after processing.</p>`
      }
    </div>
    <p style="text-align:center;font-size:13px;color:#666;margin-bottom:8px">This payment link is valid for 24 hours.</p>
    ${btn(opts.checkoutUrl, "Complete Payment Now")}
    ${opts.invoiceUrl ? `<p style="text-align:center;margin:12px 0 0"><a href="${opts.invoiceUrl}" style="color:#E8460A;font-size:13px">View Invoice</a></p>` : ""}
  `
  );

  await send(opts.toEmail, `Payment Required – ${opts.orderNumber}`, html);
}

export async function sendOrderConfirmation(opts: {
  toEmail: string;
  toName: string;
  orderNumber: string;
  orderId: number;
  items: {
    name: string;
    quantity: number;
    size?: string;
    color?: string;
    price: number;
  }[];
  subtotal: number;
  shippingCost: number;
  total: number;
  shippingMethod: string;
  shippingAddress?: string;
  invoiceUrl?: string;
}) {
  const isPickup = opts.shippingMethod === "In Store Pick Up";
  const trackUrl = `${appUrl()}/orders/${opts.orderId}`;

  const itemRows = opts.items
    .map(
      i =>
        `<tr>
      <td style="padding:8px 0;border-bottom:1px solid #f0f0f0">${i.name}${i.size ? ` (${i.size})` : ""}${i.color ? ` · ${i.color}` : ""}</td>
      <td style="padding:8px 0;border-bottom:1px solid #f0f0f0;text-align:center">${i.quantity}</td>
      <td style="padding:8px 0;border-bottom:1px solid #f0f0f0;text-align:right">${ksh(i.price * i.quantity)}</td>
    </tr>`
    )
    .join("");

  const html = base(
    "Order Confirmed",
    `
    <p>Hi ${opts.toName},</p>
    <p>Thank you! We've received your order and our team will start processing it shortly.</p>
    <div style="background:#f9f9f9;border-radius:8px;padding:20px;margin:24px 0">
      <h2 style="margin:0 0 4px;font-size:16px">Order ${opts.orderNumber}</h2>
      <p style="margin:0;color:#666;font-size:13px">Placed on ${new Date().toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" })}</p>
    </div>
    <table style="width:100%;border-collapse:collapse">
      <thead>
        <tr>
          <th style="text-align:left;padding-bottom:8px;border-bottom:2px solid #eee;font-size:13px;color:#666">Item</th>
          <th style="text-align:center;padding-bottom:8px;border-bottom:2px solid #eee;font-size:13px;color:#666">Qty</th>
          <th style="text-align:right;padding-bottom:8px;border-bottom:2px solid #eee;font-size:13px;color:#666">Price</th>
        </tr>
      </thead>
      <tbody>${itemRows}</tbody>
    </table>
    <div style="margin-top:16px;text-align:right">
      ${opts.shippingCost > 0 ? `<p style="margin:4px 0;color:#666">Subtotal: ${ksh(opts.subtotal)}</p><p style="margin:4px 0;color:#666">Shipping: ${ksh(opts.shippingCost)}</p>` : ""}
      <p style="margin:8px 0 0;font-size:18px;font-weight:bold">Total: ${ksh(opts.total)}</p>
    </div>
    <div style="margin:24px 0;padding:16px;border-left:4px solid #E8460A;background:#fff8f6">
      <h3 style="margin:0 0 8px;font-size:14px">${isPickup ? "📦 Pick Up Details" : "🚚 Delivery Details"}</h3>
      ${
        isPickup
          ? `<p style="margin:0;font-size:13px">Ready for collection at our store.<br><strong>Location:</strong> Affix Store, Nairobi<br><strong>Hours:</strong> Mon–Sat, 9am–6pm<br>We'll notify you when ready.</p>`
          : `<p style="margin:0;font-size:13px"><strong>Shipping to:</strong> ${opts.shippingAddress ?? ""}<br><strong>Method:</strong> ${opts.shippingMethod}<br>Estimated delivery: 3–7 business days after processing.</p>`
      }
    </div>
    ${btn(trackUrl, "View Order Status")}
    ${opts.invoiceUrl ? `<p style="text-align:center;margin:12px 0 0"><a href="${opts.invoiceUrl}" style="color:#E8460A;font-size:13px">View Invoice</a></p>` : ""}
  `
  );

  await send(opts.toEmail, `Order Confirmed – ${opts.orderNumber}`, html);
}

// ── Payment confirmation (generic) ───────────────────────────────────────────
export async function sendPaymentConfirmation(opts: {
  toEmail: string;
  toName: string;
  amount: number;
  description: string;
  transactionId?: string;
}) {
  const html = base(
    "Payment Received",
    `
    <p>Hi ${opts.toName},</p>
    <p>Your payment of <strong>${ksh(opts.amount)}</strong> has been received.</p>
    <div style="background:#f9f9f9;border-radius:8px;padding:16px;margin:20px 0">
      <p style="margin:4px 0"><strong>Description:</strong> ${opts.description}</p>
      <p style="margin:4px 0"><strong>Amount:</strong> ${ksh(opts.amount)}</p>
      ${opts.transactionId ? `<p style="margin:4px 0;color:#666;font-size:12px">Transaction ID: ${opts.transactionId}</p>` : ""}
    </div>
    ${btn(`${appUrl()}/dashboard`, "View Dashboard")}
  `
  );
  await send(opts.toEmail, `Payment Received – ${ksh(opts.amount)}`, html);
}

// ── Withdrawal request received — to host ────────────────────────────────────
export async function sendWithdrawalRequestReceived(opts: {
  toEmail: string;
  toName: string;
  amount: number;
  method: string;
  requestId: number;
}) {
  const html = base(
    "Withdrawal Request Received",
    `
    <p>Hi ${opts.toName},</p>
    <p>We've received your withdrawal request.</p>
    <div style="background:#f9f9f9;border-radius:8px;padding:20px;margin:20px 0">
      <p style="margin:4px 0"><strong>Amount:</strong> ${ksh(opts.amount)}</p>
      <p style="margin:4px 0"><strong>Method:</strong> ${opts.method === "mpesa" ? "M-Pesa" : "Bank Transfer"}</p>
      <p style="margin:4px 0;color:#666;font-size:13px">Request ID: #${opts.requestId}</p>
    </div>
    <p>Our team will process your withdrawal within 1–3 business days. You'll receive an email once it's processed.</p>
    ${btn(`${appUrl()}/host`, "View Host Dashboard")}
  `
  );
  await send(
    opts.toEmail,
    `Withdrawal Request Received – ${ksh(opts.amount)}`,
    html
  );
}

// ── Withdrawal processed — to host ───────────────────────────────────────────
export async function sendWithdrawalProcessed(opts: {
  toEmail: string;
  toName: string;
  amount: number;
  method: string;
  status: "completed" | "rejected";
  notes?: string;
}) {
  const approved = opts.status === "completed";
  const html = base(
    approved ? "Withdrawal Processed ✓" : "Withdrawal Update",
    `
    <p>Hi ${opts.toName},</p>
    ${
      approved
        ? `<p>Your withdrawal of <strong>${ksh(opts.amount)}</strong> has been <strong style="color:#16a34a">processed successfully</strong> via ${opts.method === "mpesa" ? "M-Pesa" : "Bank Transfer"}.</p><p style="font-size:13px;color:#666">Please allow 1–24 hours for the funds to reflect in your account.</p>`
        : `<p>Your withdrawal request of <strong>${ksh(opts.amount)}</strong> was <strong style="color:#dc2626">not processed</strong>.</p>${opts.notes ? `<p><strong>Reason:</strong> ${opts.notes}</p>` : ""}<p>Please contact support if you have questions.</p>`
    }
    ${btn(`${appUrl()}/host`, "View Host Dashboard")}
  `
  );
  await send(
    opts.toEmail,
    `Withdrawal ${approved ? "Processed" : "Not Processed"} – ${ksh(opts.amount)}`,
    html
  );
}

// ── OTP / Verification code ───────────────────────────────────────────────────
export async function sendOtpEmail(opts: {
  toEmail: string;
  toName: string;
  otp: string;
  purpose: "signup" | "email_change";
}) {
  const title =
    opts.purpose === "signup" ? "Verify Your Email" : "Confirm Email Change";
  const html = base(
    title,
    `
    <p>Hi ${opts.toName || "there"},</p>
    <p>${opts.purpose === "signup" ? "Welcome to Affix! Use the code below to verify your email address." : "Use this code to confirm your email address change."}</p>
    <div style="text-align:center;margin:32px 0">
      <div style="display:inline-block;background:#f4f4f5;border:2px dashed #E8460A;border-radius:12px;padding:20px 40px">
        <p style="font-size:36px;font-weight:900;letter-spacing:12px;color:#0a0a0a;margin:0">${opts.otp}</p>
      </div>
    </div>
    <p style="font-size:13px;color:#666;text-align:center">This code expires in <strong>10 minutes</strong>. Do not share it with anyone.</p>
  `
  );
  await send(opts.toEmail, `${opts.otp} – Your Affix Verification Code`, html, {
    required: true,
  });
}

export async function sendAccountSetupEmail(opts: {
  toEmail: string;
  toName: string;
  setupUrl: string;
}) {
  const html = base(
    "Set Your Affix Password",
    `<p>Hi ${escapeEmailHtml(opts.toName || "there")},</p><p>Your Affix account already exists because a booking or service was created for you. Set a password to sign in and manage it.</p>${btn(opts.setupUrl, "Set Password")}<p style="font-size:13px;color:#666">This secure link expires in 7 days. If you did not request it, you can ignore this email.</p>`
  );
  await send(opts.toEmail, "[Affix] Set your account password", html, { required: true });
}

// ── Host welcome email ──────────────────────────────────────────────────────
export async function sendHostWelcomeEmail(opts: {
  toEmail: string;
  toName: string;
}) {
  const html = base(
    "Welcome to Affix as a Host!",
    `
    <p>Hi ${opts.toName},</p>
    <p>Congratulations — you are officially an <strong>Affix Host</strong>! Your Host Dashboard is now live and you can start earning immediately.</p>
    <p>Here is everything you need to get started:</p>

    <div style="background:#fff8f5;border-left:4px solid #E8460A;border-radius:6px;padding:16px 20px;margin:20px 0">
      <p style="margin:0 0 4px;font-weight:700;font-size:15px">Step 1 — Add Your First Listing</p>
      <p style="margin:0;font-size:13px;color:#555">Go to <strong>Host Dashboard → New Listing</strong> and choose between a <em>Furnished Stay</em> (apartment, villa, studio) or a <em>Ride</em> (vehicle for hire). Fill in the title, description, location, pricing, and upload at least 3 clear photos. The better your listing looks, the faster you get bookings.</p>
    </div>

    <div style="background:#fff8f5;border-left:4px solid #E8460A;border-radius:6px;padding:16px 20px;margin:20px 0">
      <p style="margin:0 0 4px;font-weight:700;font-size:15px">Step 2 — Set Your Availability & Pricing</p>
      <p style="margin:0;font-size:13px;color:#555">Once your listing is published, set your nightly/daily rate, minimum stay, and block out any dates you are unavailable. You can update these at any time from the listing's <strong>Manage</strong> section.</p>
    </div>

    <div style="background:#fff8f5;border-left:4px solid #E8460A;border-radius:6px;padding:16px 20px;margin:20px 0">
      <p style="margin:0 0 4px;font-weight:700;font-size:15px">Step 3 — How Bookings Work</p>
      <p style="margin:0;font-size:13px;color:#555">When a guest requests a booking you will receive an email notification. Log in and go to <strong>Host Dashboard → Bookings</strong> to <strong>Accept</strong> or <strong>Decline</strong> the request within 24 hours. Accepting locks in the dates and notifies the guest.</p>
    </div>

    <div style="background:#fff8f5;border-left:4px solid #E8460A;border-radius:6px;padding:16px 20px;margin:20px 0">
      <p style="margin:0 0 4px;font-weight:700;font-size:15px">Step 4 — Payments & Escrow</p>
      <p style="margin:0;font-size:13px;color:#555">Affix holds the guest's payment in escrow for your protection. Funds are released to your wallet automatically once the stay or ride is completed. You can then withdraw at any time — we do not hold your money longer than necessary.</p>
    </div>

    <div style="background:#fff8f5;border-left:4px solid #E8460A;border-radius:6px;padding:16px 20px;margin:20px 0">
      <p style="margin:0 0 4px;font-weight:700;font-size:15px">Step 5 — Set Up Your Payout Method</p>
      <p style="margin:0;font-size:13px;color:#555">Go to <strong>Host Dashboard → Earnings → Withdraw</strong> and add either your <strong>M-Pesa number</strong> or <strong>Bank account details</strong>. Withdrawals are processed within 24 hours. Make sure your details are correct — incorrect details will delay payouts.</p>
    </div>

    <div style="background:#f9f9f9;border-radius:8px;padding:16px 20px;margin:20px 0">
      <p style="margin:0 0 8px;font-weight:700;font-size:14px">Quick Tips for More Bookings</p>
      <ul style="margin:0;padding-left:18px;font-size:13px;color:#555;line-height:1.9">
        <li>Use high-quality, well-lit photos (natural daylight works best)</li>
        <li>Write a detailed, honest description highlighting unique features</li>
        <li>Price competitively when starting out to build your first reviews</li>
        <li>Respond to booking requests quickly — response time affects your ranking</li>
        <li>Keep your availability calendar up to date to avoid declined requests</li>
      </ul>
    </div>

    ${btn(`${appUrl()}/host`, "Open My Host Dashboard")}

    <p style="font-size:13px;color:#666;text-align:center">Questions? Reply to this email or reach our support team at <a href="mailto:support@affixworld.com" style="color:#E8460A">support@affixworld.com</a>.<br>We are here to help you succeed.</p>
  `
  );
  await send(
    opts.toEmail,
    "Welcome to Affix — Your Host Dashboard is Ready!",
    html
  );
}

// ── Admin → Host notification ────────────────────────────────────────────────
export async function sendAdminToHostNotification(opts: {
  toEmail: string;
  toName: string;
  listingTitle?: string;
  message: string;
}) {
  const html = base(
    "Message from Affix Admin",
    `
    <p>Hi ${opts.toName || "Host"},</p>
    ${opts.listingTitle ? `<p>Regarding your listing: <strong>${opts.listingTitle}</strong></p>` : ""}
    <div style="background:#fff8f5;border-left:4px solid #E8460A;border-radius:6px;padding:16px 20px;margin:20px 0">
      <p style="margin:0;white-space:pre-wrap">${opts.message}</p>
    </div>
    <p style="font-size:13px;color:#666">Please log in to your Host Dashboard to take any required action.</p>
    ${btn(`${appUrl()}/host`, "Go to Host Dashboard")}
    <p style="font-size:12px;color:#aaa">This message was sent by the Affix platform team. Do not reply directly to this email — contact support@affixworld.com if needed.</p>
  `
  );
  await send(
    opts.toEmail,
    `[Affix] Message from Affix Team${opts.listingTitle ? ` — ${opts.listingTitle}` : ""}`,
    html,
    { required: true }
  );
}

// ── Admin notification ───────────────────────────────────────────────────────
export async function sendAdminNotification(opts: {
  subject: string;
  headline: string;
  body: string;
  actionUrl?: string;
  actionLabel?: string;
}) {
  const adminEmail = process.env.ADMIN_EMAIL;
  if (!adminEmail) return;
  const html = base(
    opts.headline,
    `
    ${opts.body}
    ${opts.actionUrl ? btn(opts.actionUrl, opts.actionLabel ?? "View in Admin Panel") : ""}
  `
  );
  await send(adminEmail, `[Affix Admin] ${opts.subject}`, html);
}

// ── Password reset ───────────────────────────────────────────────────────────
export async function sendPasswordResetEmail(opts: {
  toEmail: string;
  toName: string;
  resetUrl: string;
}) {
  const html = base(
    "Reset Your Password",
    `
    <p>Hi ${opts.toName || "there"},</p>
    <p>We received a request to reset the password for your Affix account.</p>
    <p>Click the button below to set a new password. This link expires in <strong>1 hour</strong>.</p>
    ${btn(opts.resetUrl, "Reset My Password")}
    <div style="background:#f9f9f9;border-radius:8px;padding:14px 18px;margin:20px 0">
      <p style="margin:0;font-size:13px;color:#666">Or copy this link into your browser:</p>
      <p style="margin:6px 0 0;font-size:12px;color:#E8460A;word-break:break-all">${opts.resetUrl}</p>
    </div>
    <p style="font-size:13px;color:#666">If you did not request a password reset, you can safely ignore this email — your password will not change.</p>
  `
  );
  await send(opts.toEmail, "Reset your Affix password", html, {
    required: true,
  });
}

// ── Special request (concierge) ──────────────────────────────────────────────
export async function sendSpecialRequestToAdmin(opts: {
  name: string;
  whatsapp: string;
  type: "stay" | "ride";
  location: string;
  dates?: string;
  guests?: string;
  budget?: string;
  details: string;
}) {
  const adminEmail = process.env.ADMIN_EMAIL;
  if (!adminEmail) return;
  const html = base(
    "New Concierge Request",
    `
    <p>A new <strong>${opts.type === "stay" ? "Special Stay" : "Special Ride"}</strong> request has been submitted.</p>
    <div style="background:#f9f9f9;border-radius:8px;padding:16px 20px;margin:20px 0">
      <table style="width:100%;font-size:13px;line-height:1.9;border-collapse:collapse">
        <tr><td style="color:#888;width:130px">Type</td><td><strong>${opts.type === "stay" ? "Special Stay" : "Special Ride"}</strong></td></tr>
        <tr><td style="color:#888">WhatsApp</td><td><strong>+${opts.whatsapp}</strong></td></tr>
        <tr><td style="color:#888">Location</td><td>${opts.location}</td></tr>
        ${opts.dates ? `<tr><td style="color:#888">Dates</td><td>${opts.dates}</td></tr>` : ""}
        ${opts.guests ? `<tr><td style="color:#888">Guests</td><td>${opts.guests}</td></tr>` : ""}
        ${opts.budget ? `<tr><td style="color:#888">Budget</td><td>KSh ${opts.budget}</td></tr>` : ""}
        <tr><td style="color:#888;vertical-align:top">Requirements</td><td>${opts.details}</td></tr>
      </table>
    </div>
    <p style="font-size:13px;color:#E8460A;font-weight:bold">Reply to them on WhatsApp: +${opts.whatsapp}</p>
  `
  );
  await send(
    adminEmail,
    `[Concierge] New ${opts.type === "stay" ? "Stay" : "Ride"} Request — WhatsApp +${opts.whatsapp}`,
    html
  );
}

// ── Referral emails ──────────────────────────────────────────────────────────
export async function sendReferralJoined(opts: {
  toEmail: string;
  toName: string;
  referredName: string;
  referralCode: string;
}) {
  const html = base(
    "Your referral joined Affix!",
    `
    <p>Hi ${opts.toName || "there"},</p>
    <p>Great news! <strong>${opts.referredName}</strong> just joined Affix using your referral link.</p>
    <p>You'll earn a commission when they complete their first booking or purchase — after the escrow period clears.</p>
    ${btn(`${appUrl()}/referrals`, "View My Referrals")}
    <p style="font-size:13px;color:#666">Your referral code: <strong>${opts.referralCode}</strong></p>
  `
  );
  await send(opts.toEmail, "🎉 Your referral joined Affix!", html);
}

export async function sendCommissionCleared(opts: {
  toEmail: string;
  toName: string;
  amount: number;
  source: string;
  balance: number;
  referralCode: string;
}) {
  const html = base(
    `You earned KSh ${opts.amount.toLocaleString()}!`,
    `
    <p>Hi ${opts.toName || "there"},</p>
    <p>Your referral commission has cleared and been added to your balance.</p>
    <div style="background:#f0fdf4;border:1.5px solid #86efac;border-radius:10px;padding:18px 24px;margin:20px 0;text-align:center">
      <p style="font-size:32px;font-weight:900;color:#16a34a;margin:0">KSh ${opts.amount.toLocaleString()}</p>
      <p style="color:#15803d;margin:4px 0 0;font-size:13px">From: ${opts.source}</p>
    </div>
    <p>Your referral balance is now <strong>KSh ${opts.balance.toLocaleString()}</strong>. You can request a payout from your dashboard when ready.</p>
    ${btn(`${appUrl()}/referrals`, "View Earnings")}
    <p style="font-size:13px;color:#666">Keep sharing your code <strong>${opts.referralCode}</strong> to earn more!</p>
  `
  );
  await send(
    opts.toEmail,
    `💰 You earned KSh ${opts.amount.toLocaleString()} in referral commission!`,
    html
  );
}

export async function sendMilestoneUnlocked(opts: {
  toEmail: string;
  toName: string;
  milestoneName: string;
  badge: string;
  bonusAmount: number;
  referralCode: string;
}) {
  const html = base(
    `Milestone Unlocked: ${opts.milestoneName}`,
    `
    <p>Hi ${opts.toName || "there"},</p>
    <p>Congratulations! You just unlocked a new milestone on Affix.</p>
    <div style="background:#faf5ff;border:1.5px solid #c084fc;border-radius:10px;padding:20px 24px;margin:20px 0;text-align:center">
      <p style="font-size:36px;margin:0">${opts.badge}</p>
      <p style="font-size:20px;font-weight:800;color:#7e22ce;margin:8px 0 4px">${opts.milestoneName}</p>
      ${opts.bonusAmount > 0 ? `<p style="color:#6d28d9;font-size:14px;margin:0">+KSh ${opts.bonusAmount.toLocaleString()} bonus added to your balance!</p>` : ""}
    </div>
    ${btn(`${appUrl()}/referrals`, "See Your Progress")}
    <p style="font-size:13px;color:#666">Your referral code: <strong>${opts.referralCode}</strong></p>
  `
  );
  await send(
    opts.toEmail,
    `🏆 Milestone Unlocked: ${opts.milestoneName}!`,
    html
  );
}

export async function sendCampaignStatusEmail(
  isActive: boolean
): Promise<void> {
  // Legacy — kept for admin notification only
  const adminEmail = process.env.ADMIN_EMAIL;
  if (!adminEmail) return;
  const subject = isActive
    ? "Referral Rewards Campaign is now LIVE"
    : "Referral Rewards Paused";
  const html = base(
    subject,
    isActive
      ? `<p>The referral rewards campaign has been turned <strong>ON</strong>. All users can now earn commissions on referrals.</p>`
      : `<p>The referral rewards campaign has been <strong>paused</strong>. Referral tracking continues but commissions will not be credited until the campaign is re-activated.</p>`
  );
  await send(adminEmail, `[Affix Referral] ${subject}`, html);
}

export async function sendCampaignOnToUser(opts: {
  toEmail: string;
  toName: string;
  referralCode: string;
}) {
  const html = base(
    "🚀 Referral Rewards are LIVE!",
    `
    <p>Hi ${opts.toName || "there"},</p>
    <p>Exciting news — the <strong>Affix Referral Rewards Campaign</strong> is now <strong>LIVE</strong>! 🎉</p>
    <div style="background:#fff7ed;border:1.5px solid #fed7aa;border-radius:10px;padding:20px 24px;margin:20px 0">
      <p style="font-weight:800;font-size:18px;margin:0 0 10px;color:#c2410c">How it works:</p>
      <p style="margin:6px 0">📤 Share your unique referral link with friends and family</p>
      <p style="margin:6px 0">🤝 When they sign up and <strong>book a stay, ride, or shop</strong> on Affix…</p>
      <p style="margin:6px 0">💰 You earn <strong>5% commission</strong> on every transaction they complete</p>
      <p style="margin:6px 0">🏆 Unlock partner tiers and milestones as you grow</p>
    </div>
    <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:8px;padding:14px 20px;margin:16px 0;text-align:center">
      <p style="font-size:13px;color:#15803d;margin:0 0 6px">Your referral code</p>
      <p style="font-size:26px;font-weight:900;letter-spacing:0.12em;color:#166534;margin:0">${opts.referralCode}</p>
    </div>
    ${btn(`${appUrl()}/referrals`, "View My Referral Dashboard")}
    <p style="font-size:13px;color:#666">Share your link: <a href="${appUrl()}/register?ref=${opts.referralCode}" style="color:#E8460A">${appUrl()}/register?ref=${opts.referralCode}</a></p>
  `
  );
  await send(
    opts.toEmail,
    "🚀 Affix Referral Rewards are LIVE — start earning today!",
    html
  );
}

export async function sendCampaignOffToUser(opts: {
  toEmail: string;
  toName: string;
  referralCode: string;
  pendingBalance?: number;
}) {
  const html = base(
    "Referral Campaign — Cycle Paused",
    `
    <p>Hi ${opts.toName || "there"},</p>
    <p>The current referral rewards cycle has <strong>paused</strong>. Any pending commissions will be held and credited when the next campaign cycle begins.</p>
    ${
      opts.pendingBalance && opts.pendingBalance > 0
        ? `<div style="background:#f0fdf4;border:1px solid #86efac;border-radius:8px;padding:14px 20px;margin:16px 0;text-align:center">
          <p style="font-size:13px;color:#15803d;margin:0 0 4px">Your balance so far</p>
          <p style="font-size:28px;font-weight:900;color:#166534;margin:0">${ksh(opts.pendingBalance)}</p>
         </div>`
        : ""
    }
    <p><strong>Keep sharing your link!</strong> Referrals you bring in now will be tracked and you'll earn commission the moment the next cycle goes live.</p>
    <div style="background:#fafafa;border:1px solid #e5e7eb;border-radius:8px;padding:14px 20px;margin:16px 0;text-align:center">
      <p style="font-size:13px;color:#6b7280;margin:0 0 6px">Your referral code</p>
      <p style="font-size:24px;font-weight:900;letter-spacing:0.12em;color:#1f2937;margin:0">${opts.referralCode}</p>
    </div>
    ${btn(`${appUrl()}/referrals`, "View My Earnings")}
  `
  );
  await send(
    opts.toEmail,
    "Affix Referral Campaign — cycle paused (your progress is saved!)",
    html
  );
}

export async function sendMonthlyEarningsSummary(opts: {
  toEmail: string;
  toName: string;
  referralCode: string;
  month: string;
  earned: number;
  pending: number;
  balance: number;
  referralCount: number;
}) {
  const html = base(
    `Your ${opts.month} Referral Summary`,
    `
    <p>Hi ${opts.toName || "there"},</p>
    <p>Here's your referral earnings summary for <strong>${opts.month}</strong>:</p>
    <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:20px 24px;margin:20px 0">
      <table style="width:100%;border-collapse:collapse">
        <tr><td style="padding:8px 0;color:#6b7280">New Referrals</td><td style="text-align:right;font-weight:700">${opts.referralCount}</td></tr>
        <tr style="border-top:1px solid #e5e7eb"><td style="padding:8px 0;color:#6b7280">Commissions Cleared</td><td style="text-align:right;font-weight:700;color:#16a34a">${ksh(opts.earned)}</td></tr>
        <tr style="border-top:1px solid #e5e7eb"><td style="padding:8px 0;color:#6b7280">Pending Commissions</td><td style="text-align:right;font-weight:700;color:#ca8a04">${ksh(opts.pending)}</td></tr>
        <tr style="border-top:2px solid #d1d5db"><td style="padding:10px 0;font-weight:700">Total Balance</td><td style="text-align:right;font-weight:900;font-size:18px;color:#E8460A">${ksh(opts.balance)}</td></tr>
      </table>
    </div>
    ${
      opts.balance >= 500
        ? `<p>💸 You have <strong>${ksh(opts.balance)}</strong> available — you can request a payout from your dashboard!</p>`
        : `<p>Keep referring to build up your balance. Once you reach KSh 500 you can request a payout!</p>`
    }
    ${btn(`${appUrl()}/referrals`, "View Full Dashboard")}
    <p style="font-size:13px;color:#666">Your code: <strong>${opts.referralCode}</strong> &nbsp;|&nbsp; <a href="${appUrl()}/register?ref=${opts.referralCode}" style="color:#E8460A">Share your link</a></p>
  `
  );
  await send(
    opts.toEmail,
    `📊 Your ${opts.month} Affix referral earnings summary`,
    html
  );
}

// ── Affix Match emails ───────────────────────────────────────────────────────

export async function sendMatchRequestToHost(opts: {
  toEmail: string;
  toName: string;
  type: "stay" | "ride";
  location?: string;
  checkIn?: string;
  checkOut?: string;
  numberOfGuests?: number;
  numberOfDays?: number;
  budgetMin?: number;
  budgetMax?: number;
  vehicleType?: string;
  withDriver?: boolean;
  notes?: string;
  requestId: number;
}) {
  const html = base(
    "New Affix Match Request",
    `
    <p>Hi ${opts.toName || "there"},</p>
    <p>A client is looking for a <strong>${opts.type === "stay" ? "Stay" : "Ride"}</strong> that matches your listing. Submit an offer to win this booking!</p>
    <div style="background:#fff8f5;border:1.5px solid #E8460A;border-radius:10px;padding:18px 24px;margin:20px 0">
      <table style="width:100%;font-size:13px;line-height:2;border-collapse:collapse">
        ${opts.location ? `<tr><td style="color:#888;width:140px">Location</td><td><strong>${opts.location}</strong></td></tr>` : ""}
        ${opts.checkIn ? `<tr><td style="color:#888">Check-in</td><td>${opts.checkIn}</td></tr>` : ""}
        ${opts.checkOut ? `<tr><td style="color:#888">Check-out</td><td>${opts.checkOut}</td></tr>` : ""}
        ${opts.numberOfGuests ? `<tr><td style="color:#888">Guests</td><td>${opts.numberOfGuests}</td></tr>` : ""}
        ${opts.numberOfDays ? `<tr><td style="color:#888">Duration</td><td>${opts.numberOfDays} day${opts.numberOfDays > 1 ? "s" : ""}</td></tr>` : ""}
        ${opts.vehicleType ? `<tr><td style="color:#888">Vehicle Type</td><td>${opts.vehicleType}</td></tr>` : ""}
        ${opts.withDriver !== undefined ? `<tr><td style="color:#888">Driver</td><td>${opts.withDriver ? "With driver" : "Self-drive"}</td></tr>` : ""}
        ${opts.budgetMax ? `<tr><td style="color:#888">Budget</td><td><strong>KSh ${opts.budgetMin ? opts.budgetMin.toLocaleString() + " – " : ""}${opts.budgetMax.toLocaleString()}</strong></td></tr>` : ""}
        ${opts.notes ? `<tr><td style="color:#888;vertical-align:top">Notes</td><td>${opts.notes}</td></tr>` : ""}
      </table>
    </div>
    <p><strong>Be quick!</strong> Only the first 5 offers are shown to the client. Log in to your Affix host dashboard to submit your offer now.</p>
    ${btn(`${appUrl()}/host`, "Submit Your Offer")}
    <p style="font-size:12px;color:#999">This request will expire. First come, first served.</p>
  `
  );
  await send(
    opts.toEmail,
    `[Affix Match] New ${opts.type === "stay" ? "Stay" : "Ride"} Request #${opts.requestId} — Submit Your Offer`,
    html
  );
}

export async function sendOfferReceivedToClient(opts: {
  toEmail: string;
  toName: string;
  type: "stay" | "ride";
  hostName: string;
  offeredPrice: number;
  requestId: number;
  offerCount: number;
  offerExpiresAt?: Date;
}) {
  const expiryLine = opts.offerExpiresAt
    ? `<p style="color:#b45309;font-size:13px;margin:0 0 12px">⏰ This offer expires on <strong>${opts.offerExpiresAt.toLocaleString("en-KE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</strong> — act fast!</p>`
    : "";
  const html = base(
    "You received an offer!",
    `
    <p>Hi ${opts.toName || "there"},</p>
    <p><strong>${opts.hostName}</strong> just submitted an offer for your ${opts.type} request on Affix Match.</p>
    <div style="background:#f0fdf4;border:1.5px solid #86efac;border-radius:10px;padding:18px 24px;margin:20px 0;text-align:center">
      <p style="font-size:28px;font-weight:900;color:#16a34a;margin:0">KSh ${opts.offeredPrice.toLocaleString()}</p>
      <p style="color:#15803d;margin:4px 0 0;font-size:13px">Offered by ${opts.hostName}</p>
    </div>
    ${expiryLine}
    <p>You now have <strong>${opts.offerCount} offer${opts.offerCount > 1 ? "s" : ""}</strong>. View all offers, compare hosts, and accept the one that works best for you.</p>
    ${btn(`${appUrl()}/match`, "View & Accept Offers")}
    <p style="font-size:12px;color:#999">Once you accept an offer, you'll proceed to secure payment via PesaPal.</p>
  `
  );
  await send(
    opts.toEmail,
    `[Affix Match] New offer received — KSh ${opts.offeredPrice.toLocaleString()}`,
    html
  );
}

export async function sendPaymentReminderToClient(opts: {
  toEmail: string;
  toName: string;
  type: "stay" | "ride";
  hostName: string;
  offeredPrice: number;
  bookingId: number;
  expiresAt: Date;
  reminderNumber: 1 | 2;
}) {
  const timeLeft = Math.max(
    0,
    Math.round((opts.expiresAt.getTime() - Date.now()) / 60000)
  );
  const timeDesc =
    timeLeft > 60
      ? `${Math.round(timeLeft / 60)} hour${Math.round(timeLeft / 60) !== 1 ? "s" : ""}`
      : `${timeLeft} minute${timeLeft !== 1 ? "s" : ""}`;
  const urgency =
    opts.reminderNumber === 2
      ? "⚠️ Last chance — offer expiring soon!"
      : "Friendly reminder — your offer is waiting";
  const html = base(
    urgency,
    `
    <p>Hi ${opts.toName || "there"},</p>
    <p>${opts.reminderNumber === 2 ? "Your accepted offer is <strong>expiring very soon</strong>." : "Just a reminder that you have an accepted offer waiting for payment."}</p>
    <div style="background:#fff7ed;border:1.5px solid #fed7aa;border-radius:10px;padding:18px 24px;margin:20px 0;text-align:center">
      <p style="font-size:28px;font-weight:900;color:#c2410c;margin:0">KSh ${opts.offeredPrice.toLocaleString()}</p>
      <p style="color:#9a3412;margin:4px 0 0;font-size:13px">${opts.type === "stay" ? "Stay" : "Ride"} offer from ${opts.hostName}</p>
      <p style="color:#b45309;margin:8px 0 0;font-size:13px;font-weight:600">⏰ Expires in approximately ${timeDesc}</p>
    </div>
    <p>Complete payment now to secure your booking before the offer expires.</p>
    ${btn(`${appUrl()}/match`, "Complete Payment Now")}
    <p style="font-size:12px;color:#999">Booking #${opts.bookingId}. If you no longer need this booking, you can close the request from the Affix Match page.</p>
  `
  );
  await send(
    opts.toEmail,
    `[Affix Match] ${opts.reminderNumber === 2 ? "⚠️ Last chance" : "Reminder"} — complete payment for your ${opts.type} offer`,
    html
  );
}

export async function sendListingActivatedToHost(opts: {
  toEmail: string;
  toName: string;
  listingTitle: string;
  listingType: string;
}) {
  const html = base(
    "Your listing is now live!",
    `
    <p>Hi ${opts.toName || "there"},</p>
    <p>Your ${opts.listingType} listing has been reviewed and approved by the Affix team.</p>
    <div style="background:#f0fdf4;border:1.5px solid #86efac;border-radius:10px;padding:18px 24px;margin:20px 0;text-align:center">
      <p style="font-size:20px;font-weight:800;color:#16a34a;margin:0">✓ Now Live</p>
      <p style="color:#15803d;margin:8px 0 0;font-size:15px"><strong>${opts.listingTitle}</strong></p>
    </div>
    <p>Your listing is now visible to guests and ready to receive bookings. You'll be notified when someone submits a booking request.</p>
    ${btn(`${appUrl()}/host`, "View in Dashboard")}
    <p style="font-size:12px;color:#aaa">If you have any questions, contact us at support@affixworld.com</p>
  `
  );
  await send(
    opts.toEmail,
    `[Affix] Your listing is now live — ${opts.listingTitle}`,
    html
  );
}

export async function sendOfferAcceptedToHost(opts: {
  toEmail: string;
  toName: string;
  clientName: string;
  type: "stay" | "ride";
  offeredPrice: number;
  bookingId: number;
}) {
  const html = base(
    "Your offer was accepted!",
    `
    <p>Hi ${opts.toName || "there"},</p>
    <p>Great news! <strong>${opts.clientName}</strong> accepted your Affix Match offer and is proceeding to payment.</p>
    <div style="background:#eff6ff;border:1.5px solid #93c5fd;border-radius:10px;padding:18px 24px;margin:20px 0;text-align:center">
      <p style="font-size:28px;font-weight:900;color:#1d4ed8;margin:0">KSh ${opts.offeredPrice.toLocaleString()}</p>
      <p style="color:#1e40af;margin:4px 0 0;font-size:13px">${opts.type === "stay" ? "Stay" : "Ride"} Booking #${opts.bookingId}</p>
    </div>
    <p>The booking will appear in your host dashboard once the client completes payment. Please be ready to confirm availability.</p>
    ${btn(`${appUrl()}/host`, "View in Dashboard")}
  `
  );
  await send(
    opts.toEmail,
    `[Affix Match] Your offer was accepted — KSh ${opts.offeredPrice.toLocaleString()}`,
    html
  );
}

export async function sendBroadcastEmail(opts: {
  toEmail: string;
  toName: string;
  subject: string;
  body: string;
  skipWhatsApp?: boolean;
}) {
  const html = base(
    opts.subject,
    `
    <p>Hi ${opts.toName || "there"},</p>
    ${opts.body
      .split("\n")
      .map(line => (line.trim() ? `<p>${line}</p>` : ""))
      .join("")}
    <p style="font-size:12px;color:#aaa;margin-top:24px">You received this message from the Affix team. Reply to this email if you have any questions.</p>
  `
  );
  await send(opts.toEmail, opts.subject, html, {
    skipWhatsApp: opts.skipWhatsApp,
  });
}

export async function sendOfflineBookingInvite(opts: {
  toEmail: string;
  toName: string;
  role: "client" | "host";
  listingTitle: string;
  bookingType: "stay" | "ride";
  startDate: string;
  endDate: string;
  totalAmount: number;
  baseAmount: number;
  setupUrl?: string;
  bookingId: number;
  listingId?: number;
  listingStatus?: string;
  newListing?: boolean;
  invoiceUrl: string;
  paymentStatus: "awaiting_payment" | "partial_payment" | "paid";
  amountPaid: number;
}) {
  const safe = (value: string) =>
    value.replace(
      /[&<>"']/g,
      c =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c]!
    );
  const isHost = opts.role === "host";
  const roleCopy = isHost
    ? `<p>This booking is assigned to your host account.${opts.newListing ? " A listing was also created for you; please review and edit its details from your Host Dashboard." : ""}</p>`
    : `<p>Your offline booking has been added to your Affix account, where you can view its status and details.</p>`;
  const dashboardUrl = isHost
    ? `${appUrl()}/host?bookingId=${opts.bookingId}`
    : `${appUrl()}/dashboard?bookingId=${opts.bookingId}`;
  const dashboardLabel = isHost ? "Open Host Dashboard" : "View My Booking";
  const completeListingUrl =
    isHost && opts.listingId
      ? `${appUrl()}/host?listingId=${opts.listingId}&listingType=${opts.bookingType}`
      : undefined;
  const listingIsActive = opts.listingStatus === "active";
  const listingAction = completeListingUrl
    ? btn(
        listingIsActive
          ? `${appUrl()}/${opts.bookingType === "stay" ? "stays" : "rides"}/${opts.listingId}`
          : completeListingUrl,
        listingIsActive ? "View Listing" : "Complete My Listing & Go Live"
      )
    : "";
  const setup = isHost
    ? `${opts.setupUrl ? `<p>You'll need a password before you can sign in:</p>${btn(opts.setupUrl, "Set My Password")}` : ""}${listingAction}`
    : opts.setupUrl
      ? `<p>You'll need a password before you can sign in:</p>
         ${btn(opts.setupUrl, "Set My Password")}
         ${btn(dashboardUrl, dashboardLabel)}`
      : btn(dashboardUrl, dashboardLabel);
  const amountBlock = isHost
    ? `<p style="margin:10px 0 0;font-size:22px;font-weight:800;color:#E8460A">${ksh(opts.baseAmount)}</p>
       <p style="margin:4px 0 0;font-size:12px;color:#888">Your payout for this booking — no platform fee applies to offline bookings.</p>`
    : `<p style="margin:10px 0 0;font-size:22px;font-weight:800;color:#E8460A">${ksh(opts.totalAmount)}</p>
       <p style="margin:6px 0 0"><strong>Payment:</strong> ${opts.paymentStatus === "paid" ? "Paid" : opts.paymentStatus === "partial_payment" ? `Partially paid (${ksh(opts.amountPaid)})` : "Awaiting payment"}</p>`;
  const checkinBlock =
    !isHost && opts.paymentStatus !== "awaiting_payment"
      ? `<div style="background:#f0fdf4;border-radius:8px;padding:14px;margin:16px 0;font-size:13px"><strong>When you arrive:</strong> please confirm check-in below so the host's payout can be released.</div>
         ${btn(`${appUrl()}/dashboard?confirmCheckin=${opts.bookingId}`, "Confirm Check-in")}`
      : "";
  const html = base(
    "Offline booking recorded",
    `
    <p>Hi ${safe(opts.toName || "there")},</p>
    ${roleCopy}
    <div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;padding:18px;margin:20px 0">
      <p style="margin:0 0 8px"><strong>${safe(opts.listingTitle)}</strong></p>
      <p style="margin:4px 0">Booking: #${opts.bookingId} · ${opts.bookingType === "stay" ? "Stay" : "Ride"}</p>
      <p style="margin:4px 0">Dates: ${safe(opts.startDate)} to ${safe(opts.endDate)}</p>
      ${amountBlock}
    </div>
    ${
      !isHost
        ? `${btn(opts.invoiceUrl, "View & Download Invoice")}
           ${opts.paymentStatus !== "paid" ? `<p style="text-align:center;margin:10px 0 0"><a href="${opts.invoiceUrl}" style="color:#E8460A;font-size:13px;font-weight:600">Complete Payment →</a></p>` : ""}`
        : ""
    }
    ${checkinBlock}
    ${setup}
    <p style="font-size:12px;color:#777">This account and booking were created by an Affix administrator following an offline request. Contact support@affixworld.com if any detail is incorrect.</p>
  `
  );
  await send(
    opts.toEmail,
    `[Affix] Booking #${opts.bookingId} — ${opts.listingTitle}`,
    html,
    { required: true, skipWhatsApp: true }
  );
}

// ── Host + listing recorded offline, without a client/booking ───────────────
export async function sendOfflineHostListingInvite(opts: {
  toEmail: string;
  toName: string;
  listingTitle: string;
  bookingType: "stay" | "ride";
  setupUrl?: string;
  listingId: number;
  listingStatus?: string;
  newListing?: boolean;
}) {
  const safe = (value: string) =>
    value.replace(
      /[&<>"']/g,
      c =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c]!
    );
  const completeListingUrl = `${appUrl()}/host?listingId=${opts.listingId}&listingType=${opts.bookingType}`;
  const listingIsActive = opts.listingStatus === "active";
  const listingUrl = listingIsActive
    ? `${appUrl()}/${opts.bookingType === "stay" ? "stays" : "rides"}/${opts.listingId}`
    : completeListingUrl;
  const listingLabel = listingIsActive
    ? "View Listing"
    : "Complete My Listing & Go Live";
  const actions = opts.setupUrl
    ? `<p>You'll need a password before you can sign in:</p>
       ${btn(opts.setupUrl, "Set My Password")}
       ${btn(listingUrl, listingLabel)}`
    : btn(listingUrl, listingLabel);
  const html = base(
    "Your host account and listing",
    `
    <p>Hi ${safe(opts.toName || "there")},</p>
    <p>An Affix administrator has set you up as a host${opts.newListing ? " and created a listing for you" : ""}. There is no booking attached yet — this is just your account and listing.</p>
    <div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;padding:18px;margin:20px 0">
      <p style="margin:0 0 8px"><strong>${safe(opts.listingTitle)}</strong></p>
      <p style="margin:4px 0">${opts.bookingType === "stay" ? "Stay" : "Ride"} listing #${opts.listingId}</p>
    </div>
    <p style="font-size:13px;color:#555">Please review and complete your listing details so it can be published and start receiving bookings.</p>
    ${actions}
    <p style="font-size:12px;color:#777">This account and listing were created by an Affix administrator. Contact support@affixworld.com if any detail is incorrect.</p>
  `
  );
  await send(
    opts.toEmail,
    `[Affix] Your host account and listing — ${opts.listingTitle}`,
    html,
    { required: true, skipWhatsApp: true }
  );
}

// ── Client checked in but still owes a balance ───────────────────────────────
export async function sendCheckinBalanceReminder(opts: {
  toEmail: string;
  toName: string;
  bookingId: number;
  listingTitle: string;
  balance: number;
  invoiceUrl?: string;
}) {
  const html = base(
    "Balance payment reminder",
    `
    <p>Hi ${opts.toName || "there"},</p>
    <p>Thanks for confirming check-in for <strong>${opts.listingTitle}</strong> (booking #${opts.bookingId}). You still have an outstanding balance of <strong>${ksh(opts.balance)}</strong>.</p>
    <p>Please complete payment as soon as possible.</p>
    ${opts.invoiceUrl ? btn(opts.invoiceUrl, "Pay Balance Now") : ""}
  `
  );
  await send(
    opts.toEmail,
    `[Affix] Balance due for booking #${opts.bookingId}`,
    html,
    { skipWhatsApp: true }
  );
  if (opts.invoiceUrl)
    await sendBookingBalanceWhatsApp({
      email: opts.toEmail,
      name: opts.toName,
      bookingId: opts.bookingId,
      listingTitle: opts.listingTitle,
      balance: opts.balance,
      invoiceUrl: opts.invoiceUrl,
    }).catch(error =>
      console.warn(
        "[balance-whatsapp] Notification failed:",
        error instanceof Error ? error.message : error
      )
    );
}

export async function sendOfflineOrderInvite(opts: {
  toEmail: string;
  toName: string;
  orderId: number;
  items: {
    name: string;
    quantity: number;
    size?: string;
    color?: string;
    price: number;
  }[];
  total: number;
  setupUrl?: string;
  invoiceUrl: string;
  paymentStatus: "awaiting_payment" | "partial_payment" | "paid";
  amountPaid: number;
}) {
  const safe = (value: string) =>
    value.replace(
      /[&<>"']/g,
      c =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c]!
    );
  const itemLines = opts.items
    .map(
      i =>
        `<p style="margin:4px 0">${i.quantity} × ${safe(i.name)}${i.size ? ` (${i.size})` : ""}${i.color ? ` · ${i.color}` : ""} — ${ksh(i.price * i.quantity)}</p>`
    )
    .join("");
  const setup = opts.setupUrl
    ? `<p>You'll need a password before you can sign in:</p>
       ${btn(opts.setupUrl, "Set My Password")}
       ${btn(`${appUrl()}/dashboard`, "View My Order")}`
    : btn(`${appUrl()}/dashboard`, "View My Order");
  const html = base(
    "Offline order recorded",
    `
    <p>Hi ${safe(opts.toName || "there")},</p>
    <p>Your Royale Wear order has been added to your Affix account, where you can view its status and details.</p>
    <div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;padding:18px;margin:20px 0">
      <p style="margin:0 0 8px"><strong>Order #${opts.orderId}</strong></p>
      ${itemLines}
      <p style="margin:10px 0 0;font-size:22px;font-weight:800;color:#E8460A">${ksh(opts.total)}</p>
      <p style="margin:6px 0 0"><strong>Payment:</strong> ${opts.paymentStatus === "paid" ? "Paid" : opts.paymentStatus === "partial_payment" ? `Partially paid (${ksh(opts.amountPaid)})` : "Awaiting payment"}</p>
    </div>
    ${btn(opts.invoiceUrl, "View & Download Invoice")}
    ${opts.paymentStatus !== "paid" ? `<p style="text-align:center;margin:10px 0 0"><a href="${opts.invoiceUrl}" style="color:#E8460A;font-size:13px;font-weight:600">Complete Payment →</a></p>` : ""}
    ${setup}
    <p style="font-size:12px;color:#777">This account and order were created by an Affix administrator following an offline request. Contact support@affixworld.com if any detail is incorrect.</p>
  `
  );
  await send(
    opts.toEmail,
    `[Affix] Order #${opts.orderId} — Royale Wear`,
    html,
    { required: true, skipWhatsApp: true }
  );
}

export async function sendOfflinePaymentUpdate(opts: {
  toEmail: string;
  toName: string;
  bookingId: number;
  listingTitle: string;
  totalAmount: number;
  amountPaid: number;
  paymentStatus: string;
  invoiceUrl: string;
  kind?: "booking" | "order";
}) {
  const balance = Math.max(0, opts.totalAmount - opts.amountPaid);
  const label =
    opts.paymentStatus === "paid"
      ? "Paid in full"
      : opts.paymentStatus === "partial_payment"
        ? "Partial payment received"
        : "Awaiting payment";
  const noun = opts.kind === "order" ? "order" : "booking";
  const html = base(
    `${noun[0].toUpperCase()}${noun.slice(1)} payment updated`,
    `<p>Hi ${opts.toName || "there"},</p><p>The payment record for ${noun} <strong>#${opts.bookingId}</strong> (${opts.listingTitle}) has been updated.</p><div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;padding:18px;margin:20px 0"><p><strong>Status:</strong> ${label}</p><p>Total: <strong>${ksh(opts.totalAmount)}</strong></p><p>Paid: <strong>${ksh(opts.amountPaid)}</strong></p><p>Balance: <strong>${ksh(balance)}</strong></p></div>${btn(opts.invoiceUrl, "View Updated Invoice")}${balance > 0 ? `<p style="text-align:center;margin:10px 0 0"><a href="${opts.invoiceUrl}" style="color:#E8460A;font-size:13px;font-weight:600">Complete Payment →</a></p>` : ""}`
  );
  await send(
    opts.toEmail,
    `[Affix] Payment update for ${noun} #${opts.bookingId}`,
    html,
    { skipWhatsApp: true }
  );
}

export async function sendOnboardingReminder(opts: {
  toEmail: string;
  toName: string;
  role: "client" | "host";
  setupUrl?: string;
  listingNeedsCompletion?: boolean;
  listingId?: number | null;
  listingType?: "stay" | "ride" | null;
  bookingId?: number | null;
  stageLabel: string;
  invoiceUrl?: string;
  balance?: number;
  kind?: "booking" | "order" | "listing";
}) {
  const dashboard =
    opts.role === "host" ? `${appUrl()}/host` : `${appUrl()}/dashboard`;
  const listingUrl =
    opts.role === "host" &&
    opts.listingNeedsCompletion &&
    opts.listingId &&
    opts.listingType
      ? `${appUrl()}/host?listingId=${opts.listingId}&listingType=${opts.listingType}`
      : undefined;
  const actions = [
    opts.setupUrl ? btn(opts.setupUrl, "Set My Password") : "",
    listingUrl ? btn(listingUrl, "Complete My Listing & Go Live") : "",
  ]
    .filter(Boolean)
    .join("");
  const needs = [
    opts.setupUrl ? "create your account password" : "",
    opts.listingNeedsCompletion
      ? "complete your listing details so it can be published"
      : "",
  ]
    .filter(Boolean)
    .join(" and ");
  const noun =
    opts.kind === "order"
      ? "order"
      : opts.kind === "listing"
        ? "listing"
        : "booking";
  const subjectLine =
    opts.kind === "listing"
      ? "your host account and listing"
      : `offline ${noun} #${opts.bookingId}`;
  const payLink =
    opts.role === "client" && opts.invoiceUrl && (opts.balance ?? 0) > 0
      ? `<p style="text-align:center;margin:14px 0 0"><a href="${opts.invoiceUrl}" style="color:#E8460A;font-size:13px;font-weight:600">Complete Payment (${ksh(opts.balance!)} due) →</a></p>`
      : "";
  const html = base(
    "Complete your Affix setup",
    `<p>Hi ${escapeEmailHtml(opts.toName || "there")},</p><p>This is your ${opts.stageLabel} reminder to ${needs || "review your Affix account"} for ${subjectLine}.</p>${actions || btn(dashboard, "Open Affix")}${payLink}<p style="font-size:12px;color:#777">If you have already completed these steps, no further setup reminders will be sent.</p>`
  );
  await send(
    opts.toEmail,
    `[Affix] Reminder: complete setup for ${subjectLine}`,
    html,
    { required: true, skipWhatsApp: true }
  );
}
