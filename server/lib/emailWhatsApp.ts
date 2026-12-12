import { getRawPoolExport, insertInboxMessage } from "../db";
import { isWhatsAppTemplateApproved, sendWhatsAppTemplate } from "./broadcast";
import { whatsappRecipient } from "./phone";

type ActionTemplate = { name: string; label: string };

const templateMeta: Record<string, { event: string; url: string }> = {
  affix_secure_account_v1: {
    event: "account security update",
    url: "https://affixworld.com/settings",
  },
  affix_view_bookings_v1: {
    event: "booking request update",
    url: "https://affixworld.com/dashboard",
  },
  affix_review_booking_v1: {
    event: "new host booking request",
    url: "https://affixworld.com/host",
  },
  affix_complete_payment_v1: {
    event: "booking or order payment update",
    url: "https://affixworld.com/dashboard",
  },
  affix_view_booking_v1: {
    event: "confirmed booking update",
    url: "https://affixworld.com/dashboard",
  },
  affix_host_dashboard_v1: {
    event: "host account, booking, listing, or payout update",
    url: "https://affixworld.com/host",
  },
  affix_guest_dashboard_v1: {
    event: "account, booking, payment, or order update",
    url: "https://affixworld.com/dashboard",
  },
  affix_view_order_v1: {
    event: "Royale Wear order update",
    url: "https://affixworld.com/dashboard",
  },
  affix_referrals_v1: {
    event: "referral account or earnings update",
    url: "https://affixworld.com/referrals",
  },
  affix_match_host_v1: {
    event: "Affix Match request or offer update",
    url: "https://affixworld.com/host",
  },
  affix_match_guest_v1: {
    event: "Affix Match offer update",
    url: "https://affixworld.com/match",
  },
  affix_admin_action_v1: {
    event: "platform administration update",
    url: "https://affixworld.com/admin",
  },
  affix_view_listing_v1: {
    event: "host listing status update",
    url: "https://affixworld.com/host",
  },
  affix_pay_balance_v1: {
    event: "outstanding booking balance update",
    url: "https://affixworld.com/dashboard",
  },
  affix_explore_v1: {
    event: "account and services update",
    url: "https://affixworld.com",
  },
};

function actionTemplate(
  subject: string,
  html: string,
  role?: string
): ActionTemplate {
  const text = `${subject} ${html}`.toLowerCase();
  const has = (...terms: string[]) => terms.some(term => text.includes(term));
  if (has("verification code", "verify your"))
    return { name: "affix_verify_account_v1", label: "Verify Account" };
  if (has("reset my password", "reset your password"))
    return { name: "affix_password_help_v1", label: "Reset Password" };
  if (has("secure my account", "new device sign-in"))
    return { name: "affix_secure_account_v1", label: "Secure My Account" };
  if (has("review request"))
    return { name: "affix_review_booking_v1", label: "Review Request" };
  if (has("complete payment", "pay now"))
    return { name: "affix_complete_payment_v1", label: "Complete Payment" };
  if (has("pay balance"))
    return { name: "affix_pay_balance_v1", label: "Pay Balance" };
  if (has("view my bookings"))
    return { name: "affix_view_bookings_v1", label: "View My Bookings" };
  if (has("view booking", "confirm check-in"))
    return { name: "affix_view_booking_v1", label: "View Booking" };
  if (has("view order", "order status"))
    return { name: "affix_view_order_v1", label: "View Order" };
  if (has("submit your offer"))
    return { name: "affix_match_host_v1", label: "Submit Your Offer" };
  if (has("accept offers", "view offers"))
    return { name: "affix_match_guest_v1", label: "View Offers" };
  if (has("referral", "view earnings", "see your progress"))
    return { name: "affix_referrals_v1", label: "View Referrals" };
  if (has("view listing", "listing activated"))
    return { name: "affix_view_listing_v1", label: "View Listing" };
  if (role === "admin" || has("admin panel"))
    return { name: "affix_admin_action_v1", label: "Open Admin Panel" };
  if (role === "host" || has("host dashboard"))
    return { name: "affix_host_dashboard_v1", label: "Host Dashboard" };
  if (has("welcome", "explore affix", "browse other"))
    return { name: "affix_explore_v1", label: "Explore Affix" };
  return { name: "affix_guest_dashboard_v1", label: "View Dashboard" };
}

/**
 * Sends a privacy-safe WhatsApp companion for a successfully sent email.
 * The approved templates contain no variables, names, amounts, or booking data.
 */
export async function sendEmailWhatsAppCompanion(
  email: string,
  emailSubject: string,
  html = ""
) {
  const pool = await getRawPoolExport();
  if (!pool) return { attempted: false, reason: "database unavailable" };
  const [rows] = (await pool.execute(
    "SELECT name,phone,role FROM users WHERE LOWER(email)=LOWER(?) AND phone IS NOT NULL AND phone<>'' LIMIT 1",
    [email.trim()]
  )) as any;
  const user = rows?.[0];
  if (!user?.phone)
    return { attempted: false, reason: "recipient has no saved phone" };

  const template = actionTemplate(emailSubject, html, user.role);
  if (!(await isWhatsAppTemplateApproved(template.name)))
    return { attempted: false, reason: "template awaiting Meta approval" };
  const result = await sendWhatsAppTemplate(user.phone, template.name, "en", [
    {
      type: "body",
      parameters: [
        {
          type: "text",
          text: user.name || (user.role === "host" ? "Host" : "Guest"),
        },
      ],
    },
  ]);
  const senderId = whatsappRecipient(user.phone);
  const meta = templateMeta[template.name] ?? {
    event: "account notification",
    url:
      user.role === "host"
        ? "https://affixworld.com/host"
        : "https://affixworld.com/dashboard",
  };
  const renderedMessage = `Hello ${user.name || (user.role === "host" ? "Host" : "Guest")}. You have a new Affix ${meta.event}. Please use the secure button below to review the details and take the required action.`;
  await insertInboxMessage({
    channel: "whatsapp",
    senderId,
    message: renderedMessage,
    direction: "out",
    status: "replied",
    messageType: "template",
    wamid: result.wamid,
    deliveryStatus: result.ok ? "sent" : "failed",
    rawPayload: JSON.stringify({
      templateName: template.name,
      buttons: [{ text: template.label, url: meta.url }],
      ...(result.ok ? {} : { error: result.error }),
    }),
  });
  return { attempted: true, sent: result.ok, error: result.error };
}

type DirectActionOptions = {
  email: string;
  name: string;
  templateName: string;
  components: any[];
  summary: string;
  buttons: Array<{ text: string; url: string }>;
  fallbackTemplate: string;
  fallbackSummary: string;
  fallbackButton: { text: string; url: string };
};

async function sendDirectActionCompanion(opts: DirectActionOptions) {
  const pool = await getRawPoolExport();
  if (!pool) return { attempted: false, reason: "database unavailable" };
  const [rows] = (await pool.execute(
    "SELECT phone FROM users WHERE LOWER(email)=LOWER(?) AND phone IS NOT NULL AND phone<>'' LIMIT 1",
    [opts.email.trim()]
  )) as any;
  const phone = rows?.[0]?.phone;
  if (!phone)
    return { attempted: false, reason: "recipient has no saved phone" };

  const approved = await isWhatsAppTemplateApproved(opts.templateName);
  const templateName = approved ? opts.templateName : opts.fallbackTemplate;
  const components = approved
    ? opts.components
    : [
        {
          type: "body",
          parameters: [{ type: "text", text: opts.name || "Guest" }],
        },
      ];
  const summary = approved ? opts.summary : opts.fallbackSummary;
  const buttons = approved ? opts.buttons : [opts.fallbackButton];
  if (!(await isWhatsAppTemplateApproved(templateName)))
    return { attempted: false, reason: "template awaiting Meta approval" };

  const result = await sendWhatsAppTemplate(
    phone,
    templateName,
    "en",
    components
  );
  await insertInboxMessage({
    channel: "whatsapp",
    senderId: whatsappRecipient(phone),
    message: summary,
    direction: "out",
    status: "replied",
    messageType: "template",
    wamid: result.wamid,
    deliveryStatus: result.ok ? "sent" : "failed",
    rawPayload: JSON.stringify({
      templateName,
      buttons,
      ...(result.ok ? {} : { error: result.error }),
    }),
  });
  return { attempted: true, sent: result.ok, error: result.error };
}

const bodyParams = (values: Array<string | number>) => ({
  type: "body",
  parameters: values.map(value => ({ type: "text", text: String(value) })),
});

const urlButton = (index: number, value: string) => ({
  type: "button",
  sub_type: "url",
  index: String(index),
  parameters: [{ type: "text", text: value }],
});

export function sendConfirmCheckinWhatsApp(opts: {
  email: string;
  name: string;
  bookingId: number;
  listingTitle: string;
  dates: string;
}) {
  const url = `https://affixworld.com/dashboard?confirmCheckin=${opts.bookingId}`;
  return sendDirectActionCompanion({
    email: opts.email,
    name: opts.name,
    templateName: "affix_confirm_checkin_v1",
    components: [
      bodyParams([
        opts.name || "Guest",
        opts.bookingId,
        opts.listingTitle,
        opts.dates,
      ]),
      urlButton(0, String(opts.bookingId)),
    ],
    summary: `Hello ${opts.name || "Guest"}. When you arrive for booking #${opts.bookingId} at ${opts.listingTitle}, confirm check-in to start the dispute window and release the host payout afterward.`,
    buttons: [{ text: "Confirm Check-in", url }],
    fallbackTemplate: "affix_view_booking_v1",
    fallbackSummary: `Hello ${opts.name || "Guest"}. Your booking is confirmed. Open it when you arrive to confirm check-in.`,
    fallbackButton: {
      text: "View Booking",
      url: "https://affixworld.com/dashboard",
    },
  });
}

export function sendBookingBalanceWhatsApp(opts: {
  email: string;
  name: string;
  bookingId: number;
  listingTitle: string;
  balance: number;
  invoiceUrl: string;
}) {
  const invoiceToken = opts.invoiceUrl.split("/").pop() || "invoice";
  return sendDirectActionCompanion({
    email: opts.email,
    name: opts.name,
    templateName: "affix_booking_balance_due_v2",
    components: [
      bodyParams([
        opts.name || "Guest",
        opts.bookingId,
        opts.listingTitle,
        `KSh ${opts.balance.toLocaleString("en-KE", { maximumFractionDigits: 2 })}`,
      ]),
      urlButton(0, invoiceToken),
    ],
    summary: `Hello ${opts.name || "Guest"}. Booking #${opts.bookingId} for ${opts.listingTitle} has an outstanding balance of KSh ${opts.balance.toLocaleString("en-KE")}.`,
    buttons: [{ text: "Pay Balance", url: opts.invoiceUrl }],
    fallbackTemplate: "affix_pay_balance_v1",
    fallbackSummary: `Hello ${opts.name || "Guest"}. Booking #${opts.bookingId} has an outstanding balance. Open Affix to complete payment.`,
    fallbackButton: {
      text: "Pay Balance",
      url: "https://affixworld.com/dashboard",
    },
  });
}
