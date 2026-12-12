export function getBaseUrl(): string {
  return process.env.PESAPAL_ENV === "live"
    ? "https://pay.pesapal.com/v3"
    : "https://cybqa.pesapal.com/pesapalv3";
}

function credentials() {
  const consumerKey = process.env.PESAPAL_CONSUMER_KEY;
  const consumerSecret = process.env.PESAPAL_CONSUMER_SECRET;
  if (!consumerKey || !consumerSecret) {
    throw new Error("PesaPal is not configured. Set PESAPAL_CONSUMER_KEY and PESAPAL_CONSUMER_SECRET.");
  }
  return { consumer_key: consumerKey, consumer_secret: consumerSecret };
}

async function parseResponse<T>(response: Response, operation: string): Promise<T> {
  const text = await response.text();
  let data: any;
  try { data = JSON.parse(text); } catch { /* handled below */ }
  if (!response.ok || !data || hasPesapalError(data.error)) {
    const detail = data?.error?.message ?? data?.message ?? text.slice(0, 300);
    throw new Error(`PesaPal ${operation} failed (${response.status}): ${detail}`);
  }
  return data as T;
}

/** PesaPal includes an `error` object with null fields in successful responses. */
export function hasPesapalError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const value = error as Record<string, unknown>;
  return Boolean(value.code || value.message || value.error_type);
}

export async function getAccessToken(): Promise<string> {
  const response = await fetch(`${getBaseUrl()}/api/Auth/RequestToken`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(credentials()),
  });
  const data = await parseResponse<{ token?: string }>(response, "authentication");
  if (!data.token) throw new Error("PesaPal authentication returned no token");
  return data.token;
}

export async function registerIpn(token: string, url: string): Promise<string> {
  const configuredId = process.env.PESAPAL_IPN_ID;
  if (configuredId) return configuredId;
  const response = await fetch(`${getBaseUrl()}/api/URLSetup/RegisterIPN`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ url, ipn_notification_type: "GET" }),
  });
  const data = await parseResponse<{ ipn_id?: string }>(response, "IPN registration");
  if (!data.ipn_id) throw new Error("PesaPal IPN registration returned no IPN ID");
  return data.ipn_id;
}

export type SubmitOrder = {
  id: string; amount: number; description: string; callbackUrl: string;
  email?: string; phone?: string; firstName?: string; lastName?: string;
  address?: string; postalCode?: string;
};

export async function submitOrder(token: string, notificationId: string, order: SubmitOrder) {
  const response = await fetch(`${getBaseUrl()}/api/Transactions/SubmitOrderRequest`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      id: order.id,
      currency: "KES",
      amount: order.amount,
      description: order.description.slice(0, 100),
      callback_url: order.callbackUrl,
      cancellation_url: order.callbackUrl,
      redirect_mode: "TOP_WINDOW",
      notification_id: notificationId,
      branch: "Affix",
      billing_address: {
        email_address: order.email ?? "",
        phone_number: order.phone ?? "",
        country_code: "KE",
        first_name: order.firstName ?? "Customer",
        last_name: order.lastName ?? "",
        line_1: order.address ?? "",
        city: "Nairobi",
        postal_code: order.postalCode ?? "00100",
      },
    }),
  });
  return parseResponse<{ redirect_url: string; order_tracking_id: string; merchant_reference: string }>(response, "order submission");
}

export async function getTransactionStatus(token: string, trackingId: string) {
  const response = await fetch(`${getBaseUrl()}/api/Transactions/GetTransactionStatus?orderTrackingId=${encodeURIComponent(trackingId)}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
  });
  return parseResponse<{
    payment_status_description?: string; status_code?: number; merchant_reference?: string;
    confirmation_code?: string; amount?: number; currency?: string;
  }>(response, "transaction verification");
}

export type PaymentSubjectType = "booking" | "order" | "manual_booking";

export function generateReference(type: PaymentSubjectType, id: number): string {
  const prefix = type === "booking" ? "BK" : type === "order" ? "ORD" : "MBK";
  return `${prefix}-${id}-${Date.now()}`;
}

export function parseReference(reference: string): { type: PaymentSubjectType; id: number } | null {
  const match = /^(BK|ORD|MBK)-(\d+)-\d+$/.exec(reference);
  if (!match) return null;
  return { type: match[1] === "BK" ? "booking" : match[1] === "ORD" ? "order" : "manual_booking", id: Number(match[2]) };
}
