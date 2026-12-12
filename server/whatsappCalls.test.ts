import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import type { TrpcContext } from "./_core/context";
const mocks = vi.hoisted(() => ({
  execute: vi.fn().mockResolvedValue([[], []]),
  get: vi.fn(),
  insert: vi.fn(),
}));
vi.mock("./db", () => ({
  getAppSetting: mocks.get,
  getRawPoolExport: async () => ({ execute: mocks.execute }),
  insertInboxMessage: mocks.insert,
}));
import {
  receiveWhatsAppCalls,
  validMetaSignature,
  whatsappCallKind,
  whatsappCallsRouter,
} from "./lib/whatsappCalls";
const secret = "qa-app-secret";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.get.mockImplementation(
    async key =>
      (
        ({
          FB_APP_SECRET: secret,
          WHATSAPP_PHONE_NUMBER_ID: "123",
          WHATSAPP_ACCESS_TOKEN: "qa-token",
        }) as Record<string, string>
      )[key] || null
  );
});
afterEach(() => vi.unstubAllGlobals());
const ctx = { user: { id: 1, role: "admin" } } as TrpcContext;

describe("WhatsApp call webhooks", () => {
  it("rejects unsigned and tampered call events", async () => {
    const raw = Buffer.from('{"entry":[]}');
    const signature = `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
    expect(validMetaSignature(raw, signature, secret)).toBe(true);
    expect(validMetaSignature(Buffer.from("tampered"), signature, secret)).toBe(
      false
    );
    await expect(receiveWhatsAppCalls({}, raw, "")).rejects.toThrow(
      "signature"
    );
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it("accepts signed incoming calls for the configured business number", async () => {
    const body = {
      entry: [
        {
          changes: [
            {
              field: "calls",
              value: {
                metadata: { phone_number_id: "123" },
                calls: [
                  {
                    id: "wacid.qa",
                    from: "254700000001",
                    event: "connect",
                    session: {
                      sdp_type: "offer",
                      sdp: "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n",
                    },
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    const raw = Buffer.from(JSON.stringify(body));
    await receiveWhatsAppCalls(
      body,
      raw,
      `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`
    );
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.stringContaining("INSERT IGNORE"),
      expect.arrayContaining(["wacid.qa", "254700000001", "audio"])
    );
  });
  it("ignores valid events for other phone numbers", async () => {
    const body = {
      entry: [
        {
          changes: [
            {
              field: "calls",
              value: {
                metadata: { phone_number_id: "other" },
                calls: [{ id: "wacid.qa", event: "terminate" }],
              },
            },
          ],
        },
      ],
    };
    const raw = Buffer.from(JSON.stringify(body));
    await receiveWhatsAppCalls(
      body,
      raw,
      `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`
    );
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it("does not treat a rejected SDP video section as a video call", () => {
    expect(whatsappCallKind("v=0\r\nm=video 0 UDP/TLS/RTP/SAVPF 96\r\n")).toBe(
      "audio"
    );
    expect(whatsappCallKind("v=0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\n")).toBe(
      "video"
    );
  });
});

describe("WhatsApp calling API", () => {
  it("rejects anonymous call operations", async () => {
    const caller = whatsappCallsRouter.createCaller({
      user: null,
    } as TrpcContext);
    await expect(caller.incoming()).rejects.toThrow();
    await expect(caller.settings()).rejects.toThrow();
  });
  it("returns only capability flags, not credentials or SIP secrets", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            calling: {
              status: "ENABLED",
              video: { status: "DISABLED" },
              sip: { status: "DISABLED", servers: [{ password: "private" }] },
            },
          })
        )
      )
    );
    const result = await whatsappCallsRouter.createCaller(ctx).settings();
    expect(result).toEqual({
      enabled: true,
      callIconVisible: true,
      callHoursRestricted: false,
      videoEnabled: false,
      sipEnabled: false,
      webhookReady: true,
      error: null,
    });
    expect(JSON.stringify(result)).not.toContain("private");
  });
  it("does not place a video call when Meta hasn't enabled video", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ calling: { status: "ENABLED" } }))
      );
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      whatsappCallsRouter.createCaller(ctx).start({
        id: crypto.randomUUID(),
        deviceId: crypto.randomUUID(),
        phone: "254700000001",
        kind: "video",
        sdp: "v=0",
      })
    ).rejects.toThrow("not enabled video");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it("preserves upstream capability errors without pretending calls are enabled", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { message: "Calling not enabled", code: 138000 },
          }),
          { status: 400 }
        )
      )
    );
    const result = await whatsappCallsRouter.createCaller(ctx).settings();
    expect(result.enabled).toBe(false);
    expect(result.error).toContain("138000");
  });
});

describe("WhatsApp call state synchronization", () => {
  async function webhook(value: unknown) {
    const body = {
      entry: [
        {
          changes: [
            {
              field: "calls",
              value: {
                metadata: { phone_number_id: "123" },
                ...(value as object),
              },
            },
          ],
        },
      ],
    };
    const raw = Buffer.from(JSON.stringify(body));
    await receiveWhatsAppCalls(
      body,
      raw,
      `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`
    );
  }
  it("guards accepted calls against late ringing and retains provider failure details", async () => {
    await webhook({
      statuses: [
        { id: "wacid.qa", status: "RINGING" },
        {
          id: "wacid.qa",
          status: "FAILED",
          errors: [{ error_data: { details: "Recipient unavailable" } }],
        },
      ],
    });
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.stringContaining("NOT (status='accepted'"),
      ["ringing", null, "wacid.qa", "ringing"]
    );
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.stringContaining("COALESCE"),
      ["failed", "Recipient unavailable", "wacid.qa", "failed"]
    );
  });
  it("keeps a terminal tombstone when termination precedes the offer", async () => {
    await webhook({
      calls: [
        {
          id: "wacid.qa",
          from: "254700000001",
          event: "terminate",
          status: "FAILED",
          errors: [{ message: "Busy" }],
        },
      ],
    });
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.stringContaining("remoteSdp=NULL"),
      ["failed", "Busy", "wacid.qa", ""]
    );
    expect(mocks.execute).toHaveBeenCalledWith(
      expect.stringContaining("INSERT IGNORE"),
      expect.arrayContaining(["wacid.qa", "failed"])
    );
  });
  it("prevents another admin from polling or ending an owned call", async () => {
    mocks.execute
      .mockResolvedValueOnce([[{ id: "qa", adminId: 2, deviceId: "other" }]])
      .mockResolvedValueOnce([[{ id: "qa", adminId: 2, deviceId: "other" }]]);
    const access = { id: crypto.randomUUID(), deviceId: crypto.randomUUID() };
    await expect(
      whatsappCallsRouter.createCaller(ctx).poll(access)
    ).rejects.toThrow("another admin");
    await expect(
      whatsappCallsRouter.createCaller(ctx).end(access)
    ).rejects.toThrow("another admin");
  });
  it("only accepts a call after the provider accepts both signaling actions", async () => {
    const access = { id: crypto.randomUUID(), deviceId: crypto.randomUUID() };
    mocks.execute.mockResolvedValueOnce([
      [{ ...access, adminId: 1, status: "answering", waCallId: "wacid.qa" }],
    ]);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}"))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { message: "Call ended" } }), {
          status: 400,
        })
      );
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      whatsappCallsRouter.createCaller(ctx).accept({ ...access, sdp: "v=0" })
    ).rejects.toThrow("Call ended");
    expect(mocks.execute).not.toHaveBeenCalledWith(
      expect.stringContaining("SET status='accepted'"),
      expect.anything()
    );
  });
});

describe("WhatsApp call invitations", () => {
  it("sends a real provider voice-call button and persists its message ID", async () => {
    const provider = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ calling: { status: "ENABLED" } }))
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ messages: [{ id: "wamid.invite" }] }))
      );
    vi.stubGlobal("fetch", provider);
    await whatsappCallsRouter
      .createCaller(ctx)
      .sendCallButton({ phone: "254700000001" });
    const payload = JSON.parse(provider.mock.calls[1][1].body);
    expect(payload.interactive.type).toBe("voice_call");
    expect(payload.interactive.action.parameters.ttl_minutes).toBe(60);
    expect(mocks.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        wamid: "wamid.invite",
        messageType: "interactive",
        deliveryStatus: "sent",
      })
    );
  });
  it("does not create an invitation when Meta rejects billing eligibility", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ calling: { status: "ENABLED" } }))
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              error: {
                message: "Business eligibility payment issue",
                code: 131044,
              },
            }),
            { status: 400 }
          )
        )
    );
    await expect(
      whatsappCallsRouter
        .createCaller(ctx)
        .sendCallButton({ phone: "254700000001" })
    ).rejects.toThrow("131044");
    expect(mocks.insert).not.toHaveBeenCalled();
  });
  it("rejects non-admin invitations", async () => {
    await expect(
      whatsappCallsRouter
        .createCaller({ user: { id: 2, role: "user" } } as TrpcContext)
        .sendCallButton({ phone: "254700000001" })
    ).rejects.toThrow();
  });
});

it("retains errors attached to the call webhook value", async () => {
  const body = {
    entry: [
      {
        changes: [
          {
            field: "calls",
            value: {
              metadata: { phone_number_id: "123" },
              calls: [
                { id: "wacid.blocked", event: "terminate", status: "FAILED" },
              ],
              errors: [{ code: 131044, message: "Payment eligibility" }],
            },
          },
        ],
      },
    ],
  };
  const raw = Buffer.from(JSON.stringify(body));
  await receiveWhatsAppCalls(
    body,
    raw,
    `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`
  );
  expect(mocks.execute).toHaveBeenCalledWith(
    expect.stringContaining("remoteSdp=NULL"),
    ["failed", "Payment eligibility", "wacid.blocked", ""]
  );
  expect(mocks.execute).toHaveBeenCalledWith(
    expect.stringContaining("INSERT IGNORE"),
    expect.arrayContaining(["failed", "Payment eligibility"])
  );
});
