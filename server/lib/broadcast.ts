// Broadcast channels: WhatsApp Business API, Africa's Talking SMS, Facebook Messenger
import { getAppSetting } from "../db";
import { normalizePhoneE164, whatsappRecipient } from "./phone";

// Reads from DB first, falls back to process.env
async function cfg(key: string): Promise<string> {
  const dbVal = await getAppSetting(key);
  return dbVal || process.env[key] || "";
}

// ─── Variable substitution ────────────────────────────────────────────────────
// Supported: {name}, {email}, {phone}, {first_name}
export function personalise(template: string, user: { name?: string | null; email?: string | null; phone?: string | null }) {
  const firstName = (user.name ?? "").split(" ")[0] || "there";
  return template
    .replace(/\{name\}/g, user.name ?? "there")
    .replace(/\{first_name\}/g, firstName)
    .replace(/\{email\}/g, user.email ?? "")
    .replace(/\{phone\}/g, user.phone ?? "");
}

// ─── WhatsApp Business API (Meta) ───────────────────────────────────────────
// Needs: WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_ACCESS_TOKEN in .env
// Optionally: WHATSAPP_TEMPLATE_NAME (default: free-form text if within 24h window)

// WhatsApp pricing per conversation (USD) — approximate Cloud API rates
export const WA_PRICE_MARKETING = 0.0245; // per marketing conversation
export const WA_PRICE_SERVICE   = 0.0;    // free within 24h window
export const USD_TO_KES = 130;

export async function sendWhatsApp(phone: string, message: string, media?: { type: "image" | "document" | "video" | "audio"; url?: string; id?: string; caption?: string; filename?: string }): Promise<{ ok: boolean; error?: string; wamid?: string }> {
  const phoneId = await cfg("WHATSAPP_PHONE_NUMBER_ID");
  const token = await cfg("WHATSAPP_ACCESS_TOKEN");
  if (!phoneId || !token) return { ok: false, error: "WhatsApp not configured" };

  let e164: string;
  try { e164 = whatsappRecipient(phone); }
  catch (error) { return { ok: false, error: error instanceof Error ? error.message : "Invalid phone number" }; }

  try {
    let body: any;
    if (media) {
      body = {
        messaging_product: "whatsapp",
        to: e164,
        type: media.type,
        [media.type]: {
          ...(media.id ? { id: media.id } : { link: media.url }),
          ...(media.caption && media.type !== "audio" ? { caption: media.caption } : {}),
          ...(media.filename ? { filename: media.filename } : {}),
        },
      };
    } else {
      body = { messaging_product: "whatsapp", to: e164, type: "text", text: { body: message } };
    }

    const res = await fetch(`https://graph.facebook.com/v19.0/${phoneId}/messages`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json() as any;
    if (!res.ok) return { ok: false, error: data?.error?.message ?? `HTTP ${res.status}` };
    return { ok: true, wamid: data?.messages?.[0]?.id };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? "Network error" };
  }
}

export interface WaButton {
  type: "quick_reply" | "url" | "phone" | "copy_code";
  text: string;
  url?: string;
  phone?: string;
  code?: string;
}

export async function sendWhatsAppInteractive(phone: string, body: string, buttons: WaButton[], header?: string, footer?: string): Promise<{ ok: boolean; error?: string; wamid?: string }> {
  const phoneId = await cfg("WHATSAPP_PHONE_NUMBER_ID");
  const token = await cfg("WHATSAPP_ACCESS_TOKEN");
  if (!phoneId || !token) return { ok: false, error: "WhatsApp not configured" };
  let e164: string;
  try { e164 = whatsappRecipient(phone); }
  catch (error) { return { ok: false, error: error instanceof Error ? error.message : "Invalid phone number" }; }

  // Quick reply buttons (up to 3)
  const qrBtns = buttons.filter(b => b.type === "quick_reply").slice(0, 3);
  // CTA buttons
  const ctaBtns = buttons.filter(b => b.type !== "quick_reply");

  let interactive: any;
  if (qrBtns.length > 0 && ctaBtns.length === 0) {
    interactive = {
      type: "button",
      body: { text: body },
      ...(header ? { header: { type: "text", text: header } } : {}),
      ...(footer ? { footer: { text: footer } } : {}),
      action: { buttons: qrBtns.map((b, i) => ({ type: "reply", reply: { id: `btn_${i}`, title: b.text.slice(0, 20) } })) },
    };
  } else {
    // CTA list or mixed — use list type or cta_url
    const urlBtn = ctaBtns.find(b => b.type === "url");
    const phoneBtn = ctaBtns.find(b => b.type === "phone");
    interactive = {
      type: "cta_url",
      body: { text: body },
      ...(header ? { header: { type: "text", text: header } } : {}),
      ...(footer ? { footer: { text: footer } } : {}),
      action: {
        name: "cta_url",
        parameters: { display_text: urlBtn?.text || "Learn More", url: urlBtn?.url || "https://affixworld.com" },
      },
    };
  }

  try {
    const res = await fetch(`https://graph.facebook.com/v19.0/${phoneId}/messages`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: e164, type: "interactive", interactive }),
    });
    const data = await res.json() as any;
    if (!res.ok) return { ok: false, error: data?.error?.message ?? `HTTP ${res.status}` };
    return { ok: true, wamid: data?.messages?.[0]?.id };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? "Network error" };
  }
}

export async function sendWhatsAppTemplate(phone: string, templateName: string, languageCode: string, components?: any[]): Promise<{ ok: boolean; error?: string; wamid?: string }> {
  const phoneId = await cfg("WHATSAPP_PHONE_NUMBER_ID");
  const token = await cfg("WHATSAPP_ACCESS_TOKEN");
  if (!phoneId || !token) return { ok: false, error: "WhatsApp not configured" };

  let e164: string;
  try { e164 = whatsappRecipient(phone); }
  catch (error) { return { ok: false, error: error instanceof Error ? error.message : "Invalid phone number" }; }
  try {
    const res = await fetch(`https://graph.facebook.com/v19.0/${phoneId}/messages`, {
      method: "POST",
      headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: e164,
        type: "template",
        template: {
          name: templateName,
          language: { code: languageCode },
          ...(components?.length ? { components } : {}),
        },
      }),
    });
    const data = await res.json() as any;
    if (!res.ok) return { ok: false, error: data?.error?.message ?? `HTTP ${res.status}` };
    return { ok: true, wamid: data?.messages?.[0]?.id };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? "Network error" };
  }
}

export async function fetchWhatsAppTemplates(): Promise<{ ok: boolean; templates?: any[]; error?: string }> {
  const wabaId = await cfg("WHATSAPP_BUSINESS_ID") || process.env.WHATSAPP_BUSINESS_ID;
  const token = await cfg("WHATSAPP_ACCESS_TOKEN");
  if (!wabaId || !token) return { ok: false, error: "WHATSAPP_BUSINESS_ID or token not configured" };
  try {
    const res = await fetch(`https://graph.facebook.com/v19.0/${wabaId}/message_templates?fields=name,status,language,category,components&limit=100`, {
      headers: { "Authorization": `Bearer ${token}` },
    });
    const data = await res.json() as any;
    if (!res.ok) return { ok: false, error: data?.error?.message ?? `HTTP ${res.status}` };
    const approved = (data.data ?? []).filter((t: any) => t.status === "APPROVED");
    return { ok: true, templates: approved };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? "Network error" };
  }
}

let approvedTemplateCache = new Set<string>();
let approvedTemplateCacheUntil = 0;
export async function isWhatsAppTemplateApproved(name: string) {
  if (Date.now() >= approvedTemplateCacheUntil) {
    const result = await fetchWhatsAppTemplates();
    if (!result.ok) return false;
    approvedTemplateCache = new Set((result.templates ?? []).map(template => template.name));
    approvedTemplateCacheUntil = Date.now() + 5 * 60_000;
  }
  return approvedTemplateCache.has(name);
}

// ─── Africa's Talking SMS ────────────────────────────────────────────────────
// Needs: AT_API_KEY, AT_USERNAME in .env
// Optional: AT_SENDER_ID (your registered shortcode/alphanumeric sender)

export async function sendSms(phone: string, message: string): Promise<{ ok: boolean; error?: string }> {
  const apiKey = await cfg("AT_API_KEY");
  const username = await cfg("AT_USERNAME");
  if (!apiKey || !username) return { ok: false, error: "SMS (Africa's Talking) not configured" };

  let e164: string;
  try { e164 = normalizePhoneE164(phone); }
  catch (error) { return { ok: false, error: error instanceof Error ? error.message : "Invalid phone number" }; }

  try {
    const body = new URLSearchParams({
      username,
      to: e164,
      message,
      ...(await cfg("AT_SENDER_ID") ? { from: await cfg("AT_SENDER_ID") } : {}),
    });
    const res = await fetch("https://api.africastalking.com/version1/messaging", {
      method: "POST",
      headers: {
        "apiKey": apiKey,
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept": "application/json",
      },
      body: body.toString(),
    });
    const data = await res.json() as any;
    const status = data?.SMSMessageData?.Recipients?.[0]?.status;
    if (status && status !== "Success") return { ok: false, error: status };
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? "Network error" };
  }
}

// ─── Facebook Messenger ──────────────────────────────────────────────────────
// Needs: FB_PAGE_ACCESS_TOKEN in .env
// IMPORTANT: Only works for users who have previously messaged your Facebook Page
// and are within the 24-hour messaging window (or use message tags for exceptions)

export async function sendFacebookMessage(psid: string, message: string): Promise<{ ok: boolean; error?: string }> {
  const token = await cfg("FB_PAGE_ACCESS_TOKEN");
  if (!token) return { ok: false, error: "Facebook Messenger not configured" };

  try {
    const res = await fetch(`https://graph.facebook.com/v19.0/me/messages?access_token=${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipient: { id: psid },
        message: { text: message },
        messaging_type: "MESSAGE_TAG",
        tag: "CONFIRMED_EVENT_UPDATE",
      }),
    });
    const data = await res.json() as any;
    if (!res.ok) return { ok: false, error: data?.error?.message ?? `HTTP ${res.status}` };
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? "Network error" };
  }
}

export async function broadcastChannelsStatus() {
  const [waId, waToken, atKey, atUser, fbToken] = await Promise.all([
    cfg("WHATSAPP_PHONE_NUMBER_ID"), cfg("WHATSAPP_ACCESS_TOKEN"),
    cfg("AT_API_KEY"), cfg("AT_USERNAME"),
    cfg("FB_PAGE_ACCESS_TOKEN"),
  ]);
  return {
    email: !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS),
    whatsapp: !!(waId && waToken),
    sms: !!(atKey && atUser),
    facebook: !!fbToken,
  };
}
