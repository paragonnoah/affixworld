import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { adminProcedure, router } from "../_core/trpc";
import { getAppSetting, getRawPoolExport, insertInboxMessage } from "../db";

export const WA_CALL_SCHEMA = `CREATE TABLE IF NOT EXISTS whatsappCalls (
  id CHAR(36) PRIMARY KEY, waCallId VARCHAR(255) UNIQUE NULL, phone VARCHAR(32) NOT NULL,
  direction ENUM('in','out') NOT NULL, kind ENUM('audio','video') NOT NULL DEFAULT 'audio',
  status VARCHAR(32) NOT NULL, adminId INT NULL, deviceId CHAR(36) NULL,
  remoteSdp TEXT NULL, sdpType VARCHAR(10) NULL, error TEXT NULL,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
)`;
type CallRow = {
  id: string;
  waCallId: string | null;
  phone: string;
  direction: "in" | "out";
  kind: "audio" | "video";
  status: string;
  adminId: number | null;
  deviceId: string | null;
  remoteSdp: string | null;
  sdpType: "offer" | "answer" | null;
  error: string | null;
};
const phoneInput = z
  .string()
  .regex(/^\+?[0-9]{9,15}$/)
  .transform(s => s.replace(/^\+/, ""));
const ownedInput = z.object({
  id: z.string().uuid(),
  deviceId: z.string().uuid(),
});
const endedStatuses = ["ended", "rejected", "failed"];
async function pool() {
  const p = await getRawPoolExport();
  if (!p)
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Call database unavailable.",
    });
  return p;
}
async function graph(path: string, body?: unknown): Promise<any> {
  const [phoneId, token] = await Promise.all([
    getAppSetting("WHATSAPP_PHONE_NUMBER_ID"),
    getAppSetting("WHATSAPP_ACCESS_TOKEN"),
  ]);
  if (!phoneId || !token)
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Configure WhatsApp credentials in API Settings first.",
    });
  const response = await fetch(
    `https://graph.facebook.com/v23.0/${encodeURIComponent(phoneId)}/${path}`,
    {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15000),
    }
  );
  const data = await response.json();
  if (!response.ok || data.error)
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `WhatsApp: ${data.error?.message || "Call request failed"}${data.error?.code ? ` (code ${data.error.code})` : ""}`,
    });
  return data;
}
async function appSecret() {
  return (
    (await getAppSetting("FB_APP_SECRET")) ||
    (await getAppSetting("META_APP_SECRET"))
  );
}
async function appGraph(
  path: string,
  accessToken: string,
  body?: Record<string, string>
) {
  const response = await fetch(`https://graph.facebook.com/v23.0/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15000),
  });
  const data = await response.json();
  if (!response.ok || data.error)
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `Meta webhook setup: ${data.error?.message || "Request failed"}`,
    });
  return data;
}
async function callSubscription() {
  const token = await getAppSetting("WHATSAPP_ACCESS_TOKEN"),
    secret = await appSecret();
  if (!token || !secret)
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "WhatsApp Access Token and Meta App Secret are required.",
    });
  const info = await appGraph(
    `debug_token?input_token=${encodeURIComponent(token)}`,
    token
  );
  const appId = info.data?.app_id;
  if (!appId || !/^[0-9]+$/.test(appId))
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Could not identify the Meta app for this WhatsApp token.",
    });
  const appToken = `${appId}|${secret}`;
  const subscriptions = await appGraph(`${appId}/subscriptions`, appToken);
  const subscription = subscriptions.data?.find(
    (s: any) => s.object === "whatsapp_business_account"
  );
  const callback = `${(process.env.APP_URL || "https://affixworld.com").replace(/\/$/, "")}/api/webhooks/facebook`;
  const fields: string[] = (subscription?.fields || [])
    .map((f: any) => (typeof f === "string" ? f : f.name))
    .filter((f: unknown) => typeof f === "string");
  return {
    appId,
    appToken,
    callback,
    callbackMatches:
      !subscription ||
      subscription.callback_url?.replace(/\/$/, "") === callback,
    fields,
    active: subscription?.active === true,
  };
}
async function callSettings() {
  const data = await graph("settings");
  return {
    enabled: data.calling?.status === "ENABLED",
    callIconVisible: data.calling?.call_icon_visibility !== "DISABLE_ALL",
    callHoursRestricted: data.calling?.call_hours?.status === "ENABLED",
    videoEnabled: data.calling?.video?.status === "ENABLED",
    sipEnabled: data.calling?.sip?.status === "ENABLED",
    webhookReady: !!(await appSecret()),
  };
}
async function requireReady(kind: "audio" | "video") {
  const settings = await callSettings();
  if (!settings.enabled)
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "WhatsApp calling is not enabled for this business number. Enable it in call settings.",
    });
  if (settings.sipEnabled)
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "This number routes calls to SIP. Switch it to WebRTC in Meta before using Affix calls.",
    });
  if (!settings.webhookReady)
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "Add the Meta App Secret in API Settings, and subscribe the Meta webhook to calls, to securely receive WhatsApp call events.",
    });
  if (kind === "video" && !settings.videoEnabled)
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "Meta has not enabled video calling for this number. Audio calling is available when configured.",
    });
}
async function getCall(id: string): Promise<CallRow> {
  const [rows] = await (
    await pool()
  ).execute(
    "SELECT * FROM whatsappCalls WHERE id=? AND createdAt > DATE_SUB(NOW(), INTERVAL 2 HOUR)",
    [id]
  );
  const row = rows[0];
  if (!row)
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Call no longer available.",
    });
  return row;
}
function requireOwner(row: CallRow, adminId: number, deviceId: string) {
  if (row.adminId !== adminId || row.deviceId !== deviceId)
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "This call belongs to another admin or browser tab.",
    });
}
export function validMetaSignature(
  raw: Buffer,
  signature: string,
  secret: string
) {
  if (!/^sha256=[a-f0-9]{64}$/.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(raw).digest();
  return timingSafeEqual(expected, Buffer.from(signature.slice(7), "hex"));
}
export function whatsappCallKind(sdp: string): "audio" | "video" {
  return /^m=video [1-9][0-9]* /m.test(sdp) ? "video" : "audio";
}

/** Persist signed Meta events before acknowledging them; webhook retries are idempotent. */
export async function receiveWhatsAppCalls(
  body: any,
  raw: Buffer | undefined,
  signature: string
) {
  const secret = await appSecret();
  if (!secret || !raw || !validMetaSignature(raw, signature, secret))
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Invalid call webhook signature.",
    });
  const phoneId = await getAppSetting("WHATSAPP_PHONE_NUMBER_ID");
  const db = await pool();
  for (const entry of body.entry || [])
    for (const change of entry.changes || []) {
      if (
        change.field !== "calls" ||
        change.value?.metadata?.phone_number_id !== phoneId
      )
        continue;
      for (const call of change.value?.calls || []) {
        if (typeof call.id !== "string" || call.id.length > 255) continue;
        if (
          call.event === "connect" &&
          call.session?.sdp_type === "offer" &&
          typeof call.session.sdp === "string" &&
          call.session.sdp.length <= 64000
        ) {
          // Only user-initiated SDP offers create incoming calls. Duplicate events never resurrect ended calls.
          if (
            call.direction === "BUSINESS_INITIATED" ||
            !/^[0-9]{9,15}$/.test(call.from || "")
          )
            continue;
          await db.execute(
            "INSERT IGNORE INTO whatsappCalls (id,waCallId,phone,direction,kind,status,remoteSdp,sdpType) VALUES (?,?,?,'in',?,'incoming',?,'offer')",
            [
              randomUUID(),
              call.id,
              call.from,
              whatsappCallKind(call.session.sdp),
              call.session.sdp,
            ]
          );
        } else if (
          call.event === "connect" &&
          call.session?.sdp_type === "answer" &&
          typeof call.session.sdp === "string" &&
          call.session.sdp.length <= 64000
        ) {
          await db.execute(
            "UPDATE whatsappCalls SET waCallId=?,remoteSdp=?,sdpType='answer' WHERE (waCallId=? OR id=?) AND direction='out' AND status NOT IN ('ended','failed','rejected')",
            [
              call.id,
              call.session.sdp,
              call.id,
              call.biz_opaque_callback_data || "",
            ]
          );
        } else if (call.event === "terminate") {
          const finalStatus =
            call.status === "FAILED"
              ? "failed"
              : call.status === "REJECTED"
                ? "rejected"
                : "ended";
          const detail =
            (call.errors || change.value.errors || [])
              .map(
                (e: any) =>
                  e.error_data?.details ||
                  e.message ||
                  e.title ||
                  String(e.code || "Call failed")
              )
              .join("; ")
              .slice(0, 2000) || null;
          await db.execute(
            "UPDATE whatsappCalls SET status=?,error=COALESCE(?,error),remoteSdp=NULL WHERE waCallId=? OR id=?",
            [finalStatus, detail, call.id, call.biz_opaque_callback_data || ""]
          );
          // Retain an ended tombstone if terminate arrives before connect.
          await db.execute(
            "INSERT IGNORE INTO whatsappCalls (id,waCallId,phone,direction,status,error) VALUES (?,?,?,?,?,?)",
            [
              randomUUID(),
              call.id,
              String(call.from || "").slice(0, 32),
              call.direction === "BUSINESS_INITIATED" ? "out" : "in",
              finalStatus,
              detail,
            ]
          );
        }
      }
      for (const status of change.value?.statuses || []) {
        const next = (
          {
            RINGING: "ringing",
            ACCEPTED: "accepted",
            REJECTED: "rejected",
            FAILED: "failed",
          } as Record<string, string>
        )[status.status];
        if (next) {
          const detail =
            (status.errors || change.value.errors || [])
              .map(
                (e: any) =>
                  e.error_data?.details ||
                  e.message ||
                  e.title ||
                  String(e.code || "Call failed")
              )
              .join("; ")
              .slice(0, 2000) || null;
          await db.execute(
            "UPDATE whatsappCalls SET status=?,error=COALESCE(?,error) WHERE waCallId=? AND status NOT IN ('ended','failed','rejected') AND NOT (status='accepted' AND ?='ringing')",
            [next, detail, status.id, next]
          );
        }
      }
    }
}

export const whatsappCallsRouter = router({
  webhookStatus: adminProcedure.query(async () => {
    try {
      const sub = await callSubscription();
      return {
        subscribed:
          sub.active && sub.callbackMatches && sub.fields.includes("calls"),
        callbackMatches: sub.callbackMatches,
        error: null as string | null,
      };
    } catch (error) {
      return {
        subscribed: false,
        callbackMatches: false,
        error:
          error instanceof Error
            ? error.message
            : "Cannot verify call webhook subscription.",
      };
    }
  }),
  subscribeWebhook: adminProcedure.mutation(async () => {
    const sub = await callSubscription();
    if (!sub.callbackMatches)
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message:
          "This Meta app sends WhatsApp webhooks to another service. Its callback must be reviewed before routing calls to Affix.",
      });
    const verifyToken =
      (await getAppSetting("FB_VERIFY_TOKEN")) || "affix_webhook_verify";
    await appGraph(`${sub.appId}/subscriptions`, sub.appToken, {
      object: "whatsapp_business_account",
      callback_url: sub.callback,
      verify_token: verifyToken,
      fields: Array.from(new Set([...sub.fields, "messages", "calls"])).join(
        ","
      ),
    });
    return { ok: true };
  }),
  settings: adminProcedure.query(async () => {
    try {
      return { ...(await callSettings()), error: null as string | null };
    } catch (error) {
      return {
        enabled: false,
        callIconVisible: false,
        callHoursRestricted: false,
        videoEnabled: false,
        sipEnabled: false,
        webhookReady: !!(await appSecret()),
        error:
          error instanceof Error
            ? error.message
            : "Could not check WhatsApp calling.",
      };
    }
  }),
  enable: adminProcedure
    .input(z.object({ kind: z.enum(["audio", "video"]) }))
    .mutation(async ({ input }) => {
      if (!(await appSecret()))
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Add the Meta App Secret in API Settings first.",
        });
      if (input.kind === "audio")
        await graph("settings", {
          calling: { status: "ENABLED", call_icon_visibility: "DEFAULT" },
        });
      else
        await graph("settings", { calling: { video: { status: "ENABLED" } } });
      return callSettings();
    }),
  permissions: adminProcedure
    .input(z.object({ phone: phoneInput }))
    .query(({ input }) =>
      graph(
        `call_permissions?user_wa_id=${encodeURIComponent(input.phone)}`
      ).then(data => ({
        status: data.permission?.status || "unknown",
        canCall:
          data.actions?.some(
            (a: any) =>
              a.action_name === "start_call" && a.can_perform_action === true
          ) || false,
        canRequest:
          data.actions?.some(
            (a: any) =>
              a.action_name === "send_call_permission_request" &&
              a.can_perform_action === true
          ) || false,
      }))
    ),
  requestPermission: adminProcedure
    .input(z.object({ phone: phoneInput }))
    .mutation(async ({ input }) => {
      await requireReady("audio");
      const data = await graph("messages", {
        messaging_product: "whatsapp",
        to: input.phone,
        type: "interactive",
        interactive: {
          type: "call_permission_request",
          action: { name: "call_permission_request" },
          body: {
            text: "May Affix call you on WhatsApp to help with your enquiry?",
          },
        },
      });
      await insertInboxMessage({
        channel: "whatsapp",
        senderId: input.phone,
        direction: "out",
        status: "replied",
        message: "May Affix call you on WhatsApp to help with your enquiry?",
        wamid: data.messages?.[0]?.id,
        deliveryStatus: "sent",
      });
      return { ok: true };
    }),
  sendCallButton: adminProcedure
    .input(z.object({ phone: phoneInput }))
    .mutation(async ({ input }) => {
      await requireReady("audio");
      const message =
        "Tap below to call Affix on WhatsApp. An admin will answer inside Affix.";
      const data = await graph("messages", {
        messaging_product: "whatsapp",
        to: input.phone,
        type: "interactive",
        interactive: {
          type: "voice_call",
          body: { text: message },
          action: {
            name: "voice_call",
            parameters: { display_text: "Call on WhatsApp", ttl_minutes: 60 },
          },
        },
      });
      const wamid = data.messages?.[0]?.id;
      if (!wamid)
        throw new TRPCError({
          code: "BAD_GATEWAY",
          message: "WhatsApp did not confirm the call invitation.",
        });
      await insertInboxMessage({
        channel: "whatsapp",
        senderId: input.phone,
        direction: "out",
        status: "replied",
        message,
        messageType: "interactive",
        wamid,
        deliveryStatus: "sent",
      });
      return { ok: true };
    }),
  incoming: adminProcedure.query(async () => {
    const [rows] = await (
      await pool()
    ).execute(
      "SELECT id,phone,kind FROM whatsappCalls WHERE direction='in' AND status='incoming' AND adminId IS NULL AND createdAt > DATE_SUB(NOW(), INTERVAL 60 SECOND) ORDER BY createdAt LIMIT 5"
    );
    return rows as { id: string; phone: string; kind: "audio" | "video" }[];
  }),
  start: adminProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        deviceId: z.string().uuid(),
        phone: phoneInput,
        kind: z.enum(["audio", "video"]),
        sdp: z.string().min(1).max(64000),
      })
    )
    .mutation(async ({ input, ctx }) => {
      await requireReady(input.kind);
      const db = await pool();
      // A client-generated id makes retries safe: never place a duplicate phone call.
      const [insert] = await db.execute(
        "INSERT IGNORE INTO whatsappCalls (id,phone,direction,kind,status,adminId,deviceId) VALUES (?,?,'out',?,'connecting',?,?)",
        [input.id, input.phone, input.kind, ctx.user.id, input.deviceId]
      );
      if (!insert.affectedRows) {
        const row = await getCall(input.id);
        requireOwner(row, ctx.user.id, input.deviceId);
        return { id: row.id };
      }
      try {
        const data = await graph("calls", {
          messaging_product: "whatsapp",
          to: input.phone,
          action: "connect",
          session: { sdp_type: "offer", sdp: input.sdp },
          biz_opaque_callback_data: input.id,
        });
        if (!data.calls?.[0]?.id)
          throw new Error("WhatsApp did not return a call ID.");
        await db.execute("UPDATE whatsappCalls SET waCallId=? WHERE id=?", [
          data.calls[0].id,
          input.id,
        ]);
        return { id: input.id };
      } catch (error) {
        await db.execute(
          "UPDATE whatsappCalls SET status='failed',error=? WHERE id=?",
          [error instanceof Error ? error.message : "Call failed", input.id]
        );
        throw error;
      }
    }),
  claim: adminProcedure.input(ownedInput).mutation(async ({ input, ctx }) => {
    const db = await pool();
    const [result] = await db.execute(
      "UPDATE whatsappCalls SET adminId=?,deviceId=?,status='answering' WHERE id=? AND status='incoming' AND adminId IS NULL AND createdAt > DATE_SUB(NOW(), INTERVAL 60 SECOND)",
      [ctx.user.id, input.deviceId, input.id]
    );
    if (!result.affectedRows)
      throw new TRPCError({
        code: "CONFLICT",
        message: "This call was answered elsewhere or has ended.",
      });
    const row = await getCall(input.id);
    return { sdp: row.remoteSdp!, kind: row.kind };
  }),
  accept: adminProcedure
    .input(ownedInput.extend({ sdp: z.string().min(1).max(64000) }))
    .mutation(async ({ input, ctx }) => {
      const row = await getCall(input.id);
      requireOwner(row, ctx.user.id, input.deviceId);
      if (row.status !== "answering" || !row.waCallId)
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Call is no longer waiting for an answer.",
        });
      const body = {
        messaging_product: "whatsapp",
        call_id: row.waCallId,
        session: { sdp_type: "answer", sdp: input.sdp },
      };
      await graph("calls", { ...body, action: "pre_accept" });
      await graph("calls", { ...body, action: "accept" });
      await (
        await pool()
      ).execute(
        "UPDATE whatsappCalls SET status='accepted' WHERE id=? AND status='answering'",
        [input.id]
      );
      return { ok: true };
    }),
  poll: adminProcedure.input(ownedInput).query(async ({ input, ctx }) => {
    const row = await getCall(input.id);
    requireOwner(row, ctx.user.id, input.deviceId);
    return {
      status: row.status,
      ended: endedStatuses.includes(row.status),
      sdp: row.remoteSdp,
      sdpType: row.sdpType,
      error: row.error,
    };
  }),
  end: adminProcedure.input(ownedInput).mutation(async ({ input, ctx }) => {
    const row = await getCall(input.id);
    // Atomically claim a ringing call before rejection so two admins cannot reject/answer simultaneously.
    if (row.status === "incoming" && !row.adminId) {
      const [result] = await (
        await pool()
      ).execute(
        "UPDATE whatsappCalls SET adminId=?,deviceId=?,status='rejecting' WHERE id=? AND status='incoming' AND adminId IS NULL",
        [ctx.user.id, input.deviceId, input.id]
      );
      if (!result.affectedRows)
        throw new TRPCError({
          code: "CONFLICT",
          message: "Call already handled.",
        });
    } else requireOwner(row, ctx.user.id, input.deviceId);
    if (endedStatuses.includes(row.status)) return { ok: true };
    if (!row.waCallId)
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "Call is still starting. Try ending it again.",
      });
    await graph("calls", {
      messaging_product: "whatsapp",
      call_id: row.waCallId,
      action: row.status === "incoming" ? "reject" : "terminate",
    });
    await (
      await pool()
    ).execute(
      "UPDATE whatsappCalls SET status='ended',remoteSdp=NULL WHERE id=?",
      [input.id]
    );
    return { ok: true };
  }),
});
