import { isWhatsAppTemplateApproved, sendWhatsAppTemplate } from "./broadcast";
import { insertInboxMessage } from "../db";
import { whatsappRecipient } from "./phone";

type Action = { label: string; url: string };
type TemplateMessage = { name: string; components: any[] };
type TemplateFallback = {
  summary: string;
  actions: Action[];
  template: TemplateMessage;
};

const textParams = (values: Array<string | number>) => ({
  type: "body",
  parameters: values.map(value => ({ type: "text", text: String(value) })),
});
const dynamicUrlParam = (index: number, value: string) => ({
  type: "button",
  sub_type: "url",
  index: String(index),
  parameters: [{ type: "text", text: value }],
});
const urlTail = (url: string) => url.split("/").pop() || "dashboard";
const queryToken = (url: string) =>
  new URL(url).searchParams.get("token") || "login";
const money = (amount: number) =>
  `KSh ${amount.toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;

export type OfflineWhatsAppResult = {
  attempted: number;
  sent: number;
  errors: string[];
};

/** Send the summary and every applicable URL action without failing the sale. */
export async function sendOfflineWhatsApp(opts: {
  phone: string;
  summary: string;
  actions?: Action[];
  template?: TemplateMessage;
  fallback?: TemplateFallback;
}): Promise<OfflineWhatsAppResult> {
  if (!opts.template)
    return {
      attempted: 0,
      sent: 0,
      errors: ["No approved template is assigned"],
    };
  let selected = {
    summary: opts.summary,
    actions: opts.actions ?? [],
    template: opts.template,
  };
  if (!(await isWhatsAppTemplateApproved(selected.template.name))) {
    if (
      !opts.fallback ||
      !(await isWhatsAppTemplateApproved(opts.fallback.template.name))
    )
      return {
        attempted: 0,
        sent: 0,
        errors: ["Template is awaiting Meta approval"],
      };
    selected = opts.fallback;
  }
  const result = await sendWhatsAppTemplate(
    opts.phone,
    selected.template.name,
    "en",
    selected.template.components
  );
  await insertInboxMessage({
    channel: "whatsapp",
    senderId: whatsappRecipient(opts.phone),
    message: selected.summary,
    direction: "out",
    status: "replied",
    messageType: "template",
    wamid: result.wamid,
    deliveryStatus: result.ok ? "sent" : "failed",
    rawPayload: JSON.stringify({
      templateName: selected.template.name,
      buttons: selected.actions.map(action => ({
        text: action.label,
        url: action.url,
      })),
      ...(result.ok ? {} : { error: result.error }),
    }),
  });
  return {
    attempted: 1,
    sent: result.ok ? 1 : 0,
    errors: result.ok ? [] : [result.error ?? "Unknown WhatsApp error"],
  };
}

export function manualBookingWhatsAppContent(opts: {
  name: string;
  manualBookingId: number;
  itemCount: number;
  totalAmount: number;
  amountPaid: number;
  invoiceUrl: string;
  updated?: boolean;
}) {
  const balance = Math.max(0, opts.totalAmount - opts.amountPaid);
  const summary = `Hello ${opts.name}. Affix ${opts.updated ? "updated" : "created"} service booking #${opts.manualBookingId} with ${opts.itemCount} item${opts.itemCount === 1 ? "" : "s"}. Total: ${money(opts.totalAmount)}. Balance: ${money(balance)}. View the latest invoice${balance > 0 ? " to pay partially or in full" : ""}.`;
  const invoiceTail = urlTail(opts.invoiceUrl);
  return {
    summary,
    actions: [{ label: "View & Pay", url: opts.invoiceUrl }],
    template: {
      name: "affix_manual_booking_v1",
      components: [
        textParams([opts.name, opts.manualBookingId, opts.itemCount, money(opts.totalAmount), money(balance)]),
        dynamicUrlParam(0, invoiceTail),
      ],
    },
    // This existing one-button template is the safe fallback until Meta approves
    // the dedicated manual-booking template.
    fallback: {
      summary,
      actions: [{ label: "View & Pay", url: opts.invoiceUrl }],
      template: {
        name: "affix_offline_client_booking_v1",
        components: [
          textParams([opts.name, opts.manualBookingId, "Affix services", `${opts.itemCount} items, ${money(opts.totalAmount)}, balance ${money(balance)}`]),
          dynamicUrlParam(1, invoiceTail),
        ],
      },
    },
  };
}

export function bookingWhatsAppContent(opts: {
  role: "client" | "host";
  name: string;
  bookingId: number;
  listingId: number;
  listingTitle: string;
  listingType: "stay" | "ride";
  listingStatus: string;
  startDate: string;
  endDate: string;
  totalAmount: number;
  baseAmount: number;
  amountPaid: number;
  paymentStatus: "awaiting_payment" | "partial_payment" | "paid";
  invoiceUrl: string;
  setupUrl?: string;
  appUrl: string;
}) {
  const isHost = opts.role === "host";
  const payment =
    opts.paymentStatus === "paid"
      ? "Paid"
      : opts.paymentStatus === "partial_payment"
        ? `Partially paid (${money(opts.amountPaid)})`
        : "Awaiting payment";
  const summary = isHost
    ? `Hi ${opts.name}, Affix recorded booking #${opts.bookingId} for your ${opts.listingType} listing ${opts.listingTitle}. Dates: ${opts.startDate} to ${opts.endDate}. Your payout: ${money(opts.baseAmount)}.`
    : `Hello ${opts.name}. Affix has recorded your offline booking #${opts.bookingId}. Your selected listing is ${opts.listingTitle}. Dates: ${opts.startDate} to ${opts.endDate}. Total: ${money(opts.totalAmount)}. Payment status: ${payment}.`;
  const actions: Action[] = [];
  if (opts.setupUrl)
    actions.push({ label: "Set My Password", url: opts.setupUrl });
  if (isHost) {
    const active = opts.listingStatus === "active";
    actions.push({
      label: active ? "View Listing" : "Complete & Go Live",
      url: active
        ? `${opts.appUrl}/${opts.listingType === "stay" ? "stays" : "rides"}/${opts.listingId}`
        : `${opts.appUrl}/host?listingId=${opts.listingId}&listingType=${opts.listingType}`,
    });
  } else {
    if (opts.setupUrl) {
      actions.push({
        label:
          opts.paymentStatus === "paid"
            ? "Booking & Invoice"
            : "Booking & Payment",
        url: opts.invoiceUrl,
      });
    } else {
      actions.push({
        label: "View My Booking",
        url: `${opts.appUrl}/dashboard?bookingId=${opts.bookingId}`,
      });
      actions.push({
        label:
          opts.paymentStatus === "paid" ? "View Invoice" : "Complete Payment",
        url: opts.invoiceUrl,
      });
    }
  }
  let template: TemplateMessage;
  if (isHost && opts.listingStatus !== "active") {
    template = {
      name: opts.setupUrl
        ? "affix_offline_host_draft_new_v2"
        : "affix_offline_host_draft_existing_v1",
      components: [
        textParams([
          opts.name,
          opts.bookingId,
          opts.listingType,
          opts.listingTitle,
          opts.startDate,
          opts.endDate,
          money(opts.baseAmount),
        ]),
        ...(opts.setupUrl
          ? [dynamicUrlParam(0, queryToken(opts.setupUrl))]
          : []),
      ],
    };
  } else if (isHost && opts.setupUrl) {
    template = {
      name: "affix_offline_host_active_new_v1",
      components: [
        textParams([
          opts.name,
          opts.bookingId,
          opts.listingTitle,
          `${opts.startDate} to ${opts.endDate}, payout ${money(opts.baseAmount)}`,
        ]),
        dynamicUrlParam(0, queryToken(opts.setupUrl)),
      ],
    };
  } else if (isHost) {
    template = {
      name: "affix_offline_host_active_v1",
      components: [
        textParams([
          opts.name,
          opts.bookingId,
          opts.listingTitle,
          `${opts.startDate} to ${opts.endDate}, payout ${money(opts.baseAmount)}`,
        ]),
      ],
    };
  } else {
    template = {
      name: opts.setupUrl
        ? opts.paymentStatus === "paid"
          ? "affix_offline_client_booking_paid_new_v2"
          : "affix_offline_client_booking_new_v2"
        : opts.paymentStatus === "paid"
          ? "affix_offline_client_booking_paid_v1"
          : "affix_offline_client_booking_v1",
      components: [
        textParams([
          opts.name,
          opts.bookingId,
          opts.listingTitle,
          `${opts.startDate} to ${opts.endDate}, ${money(opts.totalAmount)}, ${payment}`,
        ]),
        ...(opts.setupUrl
          ? [dynamicUrlParam(0, queryToken(opts.setupUrl))]
          : []),
        dynamicUrlParam(1, urlTail(opts.invoiceUrl)),
      ],
    };
  }
  return {
    summary,
    actions,
    template,
    ...(opts.setupUrl
      ? {
          fallback: {
            summary,
            actions:
              isHost && opts.listingStatus !== "active"
                ? actions
                : isHost
                  ? [
                      {
                        label: "Open Host Dashboard",
                        url: `${opts.appUrl}/host`,
                      },
                    ]
                  : [
                      {
                        label: "View My Booking",
                        url: `${opts.appUrl}/dashboard?bookingId=${opts.bookingId}`,
                      },
                      {
                        label:
                          opts.paymentStatus === "paid"
                            ? "View Invoice"
                            : "Complete Payment",
                        url: opts.invoiceUrl,
                      },
                    ],
            template:
              isHost && opts.listingStatus !== "active"
                ? {
                    name: "affix_offline_host_draft_new_v1",
                    components: [
                      textParams([
                        opts.name,
                        opts.bookingId,
                        opts.listingType,
                        opts.listingTitle,
                        opts.startDate,
                        opts.endDate,
                        money(opts.baseAmount),
                      ]),
                      dynamicUrlParam(0, queryToken(opts.setupUrl)),
                    ],
                  }
                : isHost
                  ? { name: "affix_host_notification_v1", components: [] }
                  : {
                      name:
                        opts.paymentStatus === "paid"
                          ? "affix_offline_client_booking_paid_v1"
                          : "affix_offline_client_booking_v1",
                      components: [
                        textParams([
                          opts.name,
                          opts.bookingId,
                          opts.listingTitle,
                          `${opts.startDate} to ${opts.endDate}, ${money(opts.totalAmount)}, ${payment}`,
                        ]),
                        dynamicUrlParam(1, urlTail(opts.invoiceUrl)),
                      ],
                    },
          },
        }
      : {}),
  };
}

export function listingWhatsAppContent(opts: {
  name: string;
  listingId: number;
  listingTitle: string;
  listingType: "stay" | "ride";
  listingStatus: string;
  setupUrl?: string;
  appUrl: string;
}) {
  const publicUrl = `${opts.appUrl}/${opts.listingType === "stay" ? "stays" : "rides"}/${opts.listingId}`;
  const editorUrl = `${opts.appUrl}/host?listingId=${opts.listingId}&listingType=${opts.listingType}`;
  const active = opts.listingStatus === "active";
  const isNewAccount = Boolean(opts.setupUrl);
  const summary = active
    ? `Hello ${opts.name}. Your Affix ${opts.listingType} listing ${opts.listingTitle} is active and visible to guests. Use View Listing to open it.`
    : opts.setupUrl
      ? `Hello ${opts.name}. Affix created a host account and a draft ${opts.listingType} listing named ${opts.listingTitle} from your offline request. Set a password so only you can sign in. Then review and complete the required listing details and publish it so guests can view it.`
      : `Hello ${opts.name}. Affix created your draft ${opts.listingType} listing ${opts.listingTitle} from your offline request. Complete the required details and publish it so guests can view it.`;
  const actions: Action[] = active
    ? [{ label: "View Listing", url: publicUrl }]
    : [
        ...(opts.setupUrl
          ? [{ label: "Set My Password", url: opts.setupUrl }]
          : []),
        { label: "Complete & Go Live", url: editorUrl },
      ];
  const template = active
    ? {
        name: "affix_offline_listing_active_v1",
        components: [
          textParams([opts.name, opts.listingType, opts.listingTitle]),
          dynamicUrlParam(
            0,
            `${opts.listingType === "stay" ? "stays" : "rides"}/${opts.listingId}`
          ),
        ],
      }
    : {
        name: isNewAccount
          ? "affix_offline_listing_new_v2"
          : "affix_offline_listing_existing_v1",
        components: [
          textParams([opts.name, opts.listingType, opts.listingTitle]),
          ...(opts.setupUrl
            ? [dynamicUrlParam(0, queryToken(opts.setupUrl))]
            : []),
        ],
      };
  return {
    summary,
    actions,
    template,
    fallback: isNewAccount
      ? {
          summary,
          actions,
          template: {
            name: "affix_offline_listing_new_v1",
            components: [
              textParams([opts.name, opts.listingType, opts.listingTitle]),
              dynamicUrlParam(0, queryToken(opts.setupUrl!)),
            ],
          },
        }
      : {
          summary:
            "Host, you have a new notification from Affix about your account, listing, booking, payout, or service activity. Open your host dashboard securely to review the complete details.",
          actions: [
            { label: "Open Host Dashboard", url: `${opts.appUrl}/host` },
          ],
          template: { name: "affix_host_notification_v1", components: [] },
        },
  };
}

export function orderWhatsAppContent(opts: {
  name: string;
  orderId: number;
  total: number;
  paymentStatus: "awaiting_payment" | "partial_payment" | "paid";
  invoiceUrl: string;
  setupUrl?: string;
  appUrl: string;
}) {
  const paid = opts.paymentStatus === "paid";
  return {
    summary: `Hello ${opts.name}. Affix recorded Royale Wear order #${opts.orderId}. Total: ${money(opts.total)}. Payment status: ${opts.paymentStatus.replaceAll("_", " ")}.`,
    actions: opts.setupUrl
      ? [
          { label: "Set My Password", url: opts.setupUrl },
          {
            label: paid ? "Order & Invoice" : "Order & Payment",
            url: opts.invoiceUrl,
          },
        ]
      : [
          { label: "View My Order", url: `${opts.appUrl}/dashboard` },
          {
            label: paid ? "View Invoice" : "Complete Payment",
            url: opts.invoiceUrl,
          },
        ],
    template: {
      name: opts.setupUrl
        ? paid
          ? "affix_offline_wear_order_paid_new_v2"
          : "affix_offline_wear_order_new_v2"
        : paid
          ? "affix_offline_wear_order_paid_v1"
          : "affix_offline_wear_order_v1",
      components: [
        textParams([
          opts.name,
          opts.orderId,
          money(opts.total),
          opts.paymentStatus.replaceAll("_", " "),
        ]),
        ...(opts.setupUrl
          ? [dynamicUrlParam(0, queryToken(opts.setupUrl))]
          : []),
        dynamicUrlParam(1, urlTail(opts.invoiceUrl)),
      ],
    },
    ...(opts.setupUrl || paid
      ? {
          fallback: {
            summary: `Hello ${opts.name}. You have a new Affix Royale Wear order update. Please use the secure buttons to review the details.`,
            actions: [
              { label: "View My Order", url: `${opts.appUrl}/dashboard` },
              {
                label: paid ? "View Invoice" : "Complete Payment",
                url: opts.invoiceUrl,
              },
            ],
            template: {
              name: paid
                ? "affix_offline_wear_order_paid_v1"
                : "affix_offline_wear_order_v1",
              components: [
                textParams([
                  opts.name,
                  opts.orderId,
                  money(opts.total),
                  opts.paymentStatus.replaceAll("_", " "),
                ]),
                dynamicUrlParam(1, urlTail(opts.invoiceUrl)),
              ],
            },
          },
        }
      : {}),
  };
}

export function paymentWhatsAppContent(opts: {
  kind: "booking" | "order";
  id: number;
  total: number;
  amountPaid: number;
  invoiceUrl: string;
}) {
  const balance = Math.max(0, opts.total - opts.amountPaid);
  return {
    summary: `Affix payment update for ${opts.kind} #${opts.id}. Amount received: ${money(opts.amountPaid)}. Remaining balance: ${money(balance)}.`,
    actions: [{ label: "View Payment", url: opts.invoiceUrl }],
    template: {
      name: "affix_offline_payment_update_v1",
      components: [
        textParams([
          opts.kind,
          opts.id,
          money(opts.amountPaid),
          money(balance),
        ]),
        dynamicUrlParam(0, urlTail(opts.invoiceUrl)),
      ],
    },
  };
}

export function reminderWhatsAppContent(opts: {
  role: "client" | "host";
  name: string;
  stageLabel: string;
  kind: "booking" | "order" | "listing";
  subjectId?: number | null;
  setupUrl?: string;
  listingNeedsCompletion?: boolean;
  listingId?: number | null;
  listingType?: "stay" | "ride" | null;
  listingTitle?: string | null;
  invoiceUrl?: string;
  balance?: number;
  appUrl: string;
}) {
  const noun =
    opts.kind === "listing"
      ? "host listing"
      : `${opts.kind} #${opts.subjectId}`;
  if (
    opts.role === "host" &&
    opts.listingNeedsCompletion &&
    opts.listingId &&
    opts.listingType
  ) {
    return listingWhatsAppContent({
      name: opts.name,
      listingId: opts.listingId,
      listingTitle: opts.listingTitle || "your listing",
      listingType: opts.listingType,
      listingStatus: "draft",
      setupUrl: opts.setupUrl,
      appUrl: opts.appUrl,
    });
  }
  if (opts.setupUrl) {
    const dashboard =
      opts.role === "host" ? `${opts.appUrl}/host` : `${opts.appUrl}/dashboard`;
    return {
      summary: `Hello ${opts.name}. Your Affix account was created for ${noun}. Set a password so only you can sign in securely, then open your dashboard to continue.`,
      actions: [
        { label: "Set My Password", url: opts.setupUrl },
        { label: "Open Dashboard", url: dashboard },
      ],
      template: {
        name: "affix_offline_account_access_v1",
        components: [
          textParams([opts.name, noun, opts.stageLabel]),
          dynamicUrlParam(0, queryToken(opts.setupUrl)),
        ],
      },
      fallback: {
        summary: `Hello ${opts.name}. This is your ${opts.stageLabel} Affix reminder to finish setting up ${noun}.`,
        actions: [{ label: "Open Affix", url: opts.appUrl }],
        template: {
          name: "affix_offline_setup_reminder_v1",
          components: [textParams([opts.name, opts.stageLabel, noun])],
        },
      },
    };
  }
  const actions: Action[] = [{ label: "Open Affix", url: opts.appUrl }];
  return {
    summary: `Hello ${opts.name}. This is your ${opts.stageLabel} Affix reminder to complete ${noun}. Open Affix to review the outstanding steps.`,
    actions,
    template: {
      name: "affix_offline_setup_reminder_v1",
      components: [textParams([opts.name, opts.stageLabel, noun])],
    },
  };
}
