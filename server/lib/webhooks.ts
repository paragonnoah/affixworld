import { receiveWhatsAppCalls } from "./whatsappCalls";
import type { Express, Request, Response } from "express";
import { getAppSetting, getRawPoolExport, insertInboxMessage, updateWaMessageStatus, updateInboxDeliveryStatus } from "../db";
import { sendWhatsApp, sendFacebookMessage, sendSms } from "./broadcast";
import * as pesapal from "./pesapal";
import { applyConfirmedManualBookingPayment } from "./manualPaymentReconciliation";

export function registerWebhooks(app: Express) {
  const APP_URL = process.env.APP_URL ?? "https://affixworld.com";

  // ── Meta (Facebook + WhatsApp) webhook verification ─────────────────────────
  app.get("/api/webhooks/facebook", async (req: Request, res: Response) => {
    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];

    const verifyToken = await getAppSetting("FB_VERIFY_TOKEN") || process.env.FB_VERIFY_TOKEN || "affix_webhook_verify";

    // Meta verification handshake
    if (mode === "subscribe") {
      if (token === verifyToken) {
        console.log("[webhook] Facebook/WhatsApp webhook verified ✓");
        res.status(200).send(challenge);
      } else {
        console.warn("[webhook] Verify token mismatch");
        res.status(403).send("Forbidden — verify token mismatch");
      }
      return;
    }

    // Browser visit without Meta params — show status page
    res.status(200).send(`
      <!DOCTYPE html><html><head><title>Affix Webhook</title>
      <style>body{font-family:sans-serif;max-width:600px;margin:60px auto;padding:20px}
      code{background:#f3f4f6;padding:4px 8px;border-radius:4px;font-size:14px}
      .ok{color:#16a34a;font-weight:bold}.field{margin:12px 0}</style></head>
      <body>
        <h2>✅ Affix WhatsApp / Facebook Webhook</h2>
        <p class="ok">This endpoint is live and ready.</p>
        <div class="field"><strong>Callback URL (paste into Meta):</strong><br>
          <code>${APP_URL}/api/webhooks/facebook</code></div>
        <div class="field"><strong>Verify Token (paste into Meta):</strong><br>
          <code>Use the verify token configured in your authenticated API Settings.</code></div>
        <hr>
        <p style="color:#6b7280;font-size:13px">
          Go to <a href="https://developers.facebook.com">developers.facebook.com</a> →
          Your App → WhatsApp → Configuration → Edit Webhook → paste both values above →
          Verify and Save → subscribe to <strong>messages</strong> and <strong>calls</strong> fields.
        </p>
      </body></html>
    `);
  });

  // ── Meta (Facebook Messenger + WhatsApp) incoming messages ───────────────────
  app.post("/api/webhooks/facebook", async (req: Request, res: Response) => {
    const hasCalls = req.body?.entry?.some((entry: any) => entry.changes?.some((change: any) => change.field === "calls"));
    if (hasCalls) {
      try {
        await receiveWhatsAppCalls(req.body, (req as any).rawBody, req.get("x-hub-signature-256") || "");
      } catch (error: any) {
        res.status(error?.code === "FORBIDDEN" ? 403 : 500).send("Call event could not be accepted");
        return;
      }
    }
    // Always respond 200 quickly so Meta doesn't retry
    res.status(200).send("EVENT_RECEIVED");

    try {
      const body = req.body;

      // WhatsApp Business messages
      if (body?.object === "whatsapp_business_account") {
        for (const entry of (body.entry ?? [])) {
          for (const change of (entry.changes ?? [])) {
            if (change.field === "calls") continue;
            const value = change.value;

            // ── Delivery status updates ──────────────────────────────────────
            for (const stat of (value?.statuses ?? [])) {
              const wamid = stat.id as string;
              const status = stat.status as string; // sent, delivered, read, failed
              console.log(`[webhook] WA status update: ${wamid} → ${status}`);
              if (wamid && ["sent", "delivered", "read", "failed"].includes(status)) {
                try {
                  const deliveryError = stat.errors?.map((error: any) => `${error.code || ""}: ${error.error_data?.details || error.message || error.title || "Delivery failed"}`).join("; ");
                  const pool = await getRawPoolExport();
                  if (pool)
                    await pool.execute(
                      "INSERT INTO waDeliveryReceipts (wamid,deliveryStatus,deliveryError) VALUES (?,?,?) ON DUPLICATE KEY UPDATE deliveryStatus=VALUES(deliveryStatus),deliveryError=VALUES(deliveryError),receivedAt=NOW()",
                      [wamid, status, deliveryError || null]
                    );
                  if (["delivered", "read", "failed"].includes(status)) {
                    await updateWaMessageStatus(wamid, status as "delivered" | "read" | "failed");
                  }
                  // Also update inbox reply delivery status
                  await updateInboxDeliveryStatus(wamid, status as "sent" | "delivered" | "read" | "failed", deliveryError);
                  console.log(`[webhook] Updated delivery status for ${wamid} to ${status}`);
                } catch(e: any) {
                  console.error(`[webhook] Failed to update status: ${e?.message}`);
                }
              }
            }

            const messages = value?.messages ?? [];
            const contacts = value?.contacts ?? [];

            for (const msg of messages) {
              const senderId = msg.from as string;
              const senderName = contacts[0]?.profile?.name ?? senderId;
              const msgType: string = msg.type ?? "unknown";

              // Extract human-readable text and optional media ID
              let text: string | null = null;
              let mediaId: string | null = null;

              if (msgType === "text") {
                text = msg.text?.body ?? null;
              } else if (msgType === "image") {
                mediaId = msg.image?.id ?? null;
                text = msg.image?.caption ? `📷 ${msg.image.caption}` : "📷 Photo";
              } else if (msgType === "video") {
                mediaId = msg.video?.id ?? null;
                text = msg.video?.caption ? `🎥 ${msg.video.caption}` : "🎥 Video";
              } else if (msgType === "audio" || msgType === "voice") {
                mediaId = msg.audio?.id ?? msg.voice?.id ?? null;
                text = "🎤 Voice message";
              } else if (msgType === "document") {
                mediaId = msg.document?.id ?? null;
                const fname = msg.document?.filename ?? "Document";
                text = `📎 ${fname}`;
              } else if (msgType === "sticker") {
                mediaId = msg.sticker?.id ?? null;
                text = "🎭 Sticker";
              } else if (msgType === "location") {
                const loc = msg.location;
                text = loc ? `📍 Location${loc.name ? `: ${loc.name}` : ""}` : "📍 Location shared";
              } else if (msgType === "contacts") {
                const names = (msg.contacts ?? []).map((c: any) => c.name?.formatted_name ?? "Contact").join(", ");
                text = `👤 Contact: ${names}`;
              } else if (msgType === "button") {
                // Quick-reply button tap — the button text / OTP payload is what we want
                text = msg.button?.text ?? msg.button?.payload ?? "Button tapped";
              } else if (msgType === "interactive") {
                const ir = msg.interactive;
                if (ir?.type === "button_reply") text = ir.button_reply?.title ?? "Button reply";
                else if (ir?.type === "list_reply") text = ir.list_reply?.title ?? "List reply";
                else if (ir?.type === "nfm_reply") text = ir.nfm_reply?.response_json ? "Form response" : "Interactive reply";
                else text = "Interactive message";
              } else if (msgType === "reaction") {
                text = msg.reaction ? `${msg.reaction.emoji} Reaction` : "Reaction";
              } else if (msgType === "order") {
                text = "🛒 Order received";
              } else if (msgType === "system") {
                text = msg.system?.body ?? "System message";
              } else if (msgType === "unsupported") {
                // Meta omits the content for unsupported payloads, including some OTP/auth messages.
                const detail = msg.errors?.[0]?.error_data?.details ?? msg.errors?.[0]?.message ?? "Message type is unsupported";
                text = `⚠️ WhatsApp did not provide this message's content. ${detail} If this was an OTP, request it by SMS, email, or voice call.`;
              } else {
                text = `[${msgType}]`;
              }

              if (text) {
                await insertInboxMessage({
                  channel: "whatsapp",
                  senderId,
                  senderName,
                  message: text,
                  messageType: msgType,
                  mediaId: mediaId ?? undefined,
                  wamid: (msg.id as string) ?? undefined,
                  direction: "in",
                  rawPayload: JSON.stringify(msg),
                });
              }
            }
          }
        }
        return;
      }

      // Facebook Messenger messages
      if (body?.object === "page") {
        for (const entry of (body.entry ?? [])) {
          for (const event of (entry.messaging ?? [])) {
            if (!event.message || event.message.is_echo) continue;
            const psid = event.sender?.id as string;
            const text = event.message?.text ?? (event.message?.attachments ? "[Attachment received]" : null);
            if (text) {
              await insertInboxMessage({
                channel: "facebook",
                senderId: psid,
                message: text,
                direction: "in",
                rawPayload: JSON.stringify(event),
              });
            }
          }
        }
      }
    } catch (e: any) {
      console.error("[webhook] Facebook handler error:", e?.message);
    }
  });

  // ── Africa's Talking SMS incoming ────────────────────────────────────────────
  // AT sends: from, text, to, date, id, linkId
  app.post("/api/webhooks/sms", async (req: Request, res: Response) => {
    res.status(200).send("OK");
    try {
      const from = (req.body?.from ?? req.query?.from ?? "") as string;
      const text = (req.body?.text ?? req.query?.text ?? "") as string;
      if (from && text) {
        await insertInboxMessage({
          channel: "sms",
          senderId: from,
          message: text,
          direction: "in",
          rawPayload: JSON.stringify(req.body),
        });
      }
    } catch (e: any) {
      console.error("[webhook] SMS handler error:", e?.message);
    }
  });

  // ── AT delivery reports (optional) ───────────────────────────────────────────
  app.post("/api/webhooks/sms/delivery", (_req: Request, res: Response) => {
    res.status(200).send("OK");
  });

  // PesaPal API 3.0 IPN receipt. Transaction completion is always verified
  // server-to-server before the payment return flow changes application state.
  app.get("/api/webhooks/pesapal", async (req: Request, res: Response) => {
    const orderTrackingId = String(req.query.OrderTrackingId ?? "");
    const orderMerchantReference = String(req.query.OrderMerchantReference ?? "");
    const orderNotificationType = String(req.query.OrderNotificationType ?? "IPNCHANGE");
    if (!orderTrackingId || !orderMerchantReference) {
      return res.status(400).json({ status: 500, message: "Missing PesaPal order identifiers" });
    }
    try {
      const reference = pesapal.parseReference(orderMerchantReference);
      if (reference?.type === "manual_booking") {
        const token = await pesapal.getAccessToken();
        const transaction = await pesapal.getTransactionStatus(token, orderTrackingId);
        if (transaction.merchant_reference !== orderMerchantReference)
          return res.status(400).json({ status: 500, message: "Merchant reference mismatch" });
        if (transaction.status_code === 1 && transaction.payment_status_description?.toUpperCase() === "COMPLETED") {
          const result = await applyConfirmedManualBookingPayment({
            trackingId: orderTrackingId,
            merchantReference: orderMerchantReference,
            manualBookingId: reference.id,
            transaction,
          });
          if (!result.success) return res.status(409).json({ status: 500, message: result.reason });
        }
      }
      return res.json({ orderNotificationType, orderTrackingId, orderMerchantReference, status: 200 });
    } catch (error) {
      console.error("[pesapal-ipn] processing failed", error instanceof Error ? error.message : error);
      return res.status(500).json({ status: 500, message: "Payment notification processing failed" });
    }
  });

  // ── Webhook URL info endpoint ─────────────────────────────────────────────────
  app.get("/api/webhooks/info", async (_req: Request, res: Response) => {
    const verifyToken = await getAppSetting("FB_VERIFY_TOKEN") || process.env.FB_VERIFY_TOKEN || "affix_webhook_verify";
    res.json({
      facebook: `${APP_URL}/api/webhooks/facebook`,
      whatsapp: `${APP_URL}/api/webhooks/facebook`,
      sms: `${APP_URL}/api/webhooks/sms`,
      smsDelivery: `${APP_URL}/api/webhooks/sms/delivery`,
      pesapal: `${APP_URL}/api/webhooks/pesapal`,
      verifyToken,
    });
  });
}
