import { beforeEach, expect, it, vi } from "vitest";
import type { Express } from "express";
const mocks = vi.hoisted(() => ({
  calls: vi.fn(),
  insert: vi.fn(),
  setting: vi.fn(),
}));
vi.mock("./lib/whatsappCalls", () => ({ receiveWhatsAppCalls: mocks.calls }));
vi.mock("./db", () => ({
  getAppSetting: mocks.setting,
  insertInboxMessage: mocks.insert,
  updateWaMessageStatus: vi.fn(),
  updateInboxDeliveryStatus: vi.fn(),
}));
vi.mock("./lib/broadcast", () => ({
  sendWhatsApp: vi.fn(),
  sendFacebookMessage: vi.fn(),
  sendSms: vi.fn(),
}));
import { registerWebhooks } from "./lib/webhooks";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.setting.mockResolvedValue(null);
});
it("handles calls and messages in the same webhook without dropping messages", async () => {
  let handler: any;
  registerWebhooks({
    get: vi.fn(),
    post: (_path: string, fn: unknown) => {
      if (_path === "/api/webhooks/facebook") handler = fn;
    },
  } as unknown as Express);
  const body = {
    object: "whatsapp_business_account",
    entry: [
      {
        changes: [
          { field: "calls", value: { calls: [] } },
          {
            field: "messages",
            value: {
              messages: [
                {
                  id: "wamid.qa",
                  from: "254700000001",
                  type: "text",
                  text: { body: "QA hello" },
                },
              ],
            },
          },
        ],
      },
    ],
  };
  const res = {
    status: vi.fn().mockReturnThis(),
    send: vi.fn().mockReturnThis(),
  };
  await handler(
    {
      body,
      rawBody: Buffer.from(JSON.stringify(body)),
      get: () => "signature",
    },
    res
  );
  expect(mocks.calls).toHaveBeenCalledOnce();
  expect(mocks.insert).toHaveBeenCalledWith(
    expect.objectContaining({ message: "QA hello" })
  );
  expect(res.send).toHaveBeenCalledTimes(1);
});
it("does not process a combined payload when the call signature is invalid", async () => {
  mocks.calls.mockRejectedValue({ code: "FORBIDDEN" });
  let handler: any;
  registerWebhooks({
    get: vi.fn(),
    post: (_path: string, fn: unknown) => {
      if (_path === "/api/webhooks/facebook") handler = fn;
    },
  } as unknown as Express);
  const res = { status: vi.fn().mockReturnThis(), send: vi.fn() };
  await handler(
    { body: { entry: [{ changes: [{ field: "calls" }] }] }, get: () => "bad" },
    res
  );
  expect(res.status).toHaveBeenCalledWith(403);
  expect(mocks.insert).not.toHaveBeenCalled();
});
