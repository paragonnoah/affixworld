import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { createInboxCallInvitation } from "../shared/inboxCalls";

vi.mock("./db", async importOriginal => ({
  ...await importOriginal<typeof import("./db")>(),
  getInboxMessagesByIds: vi.fn().mockResolvedValue([]),
  insertInboxMessage: vi.fn().mockResolvedValue(undefined),
  getInboxMessages: vi.fn().mockResolvedValue([]),
  hideInboxMessages: vi.fn().mockResolvedValue(undefined),
  deleteInboxMessagesForAll: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("./lib/broadcast", async importOriginal => ({
  ...await importOriginal<typeof import("./lib/broadcast")>(),
  sendWhatsApp: vi.fn(),
}));
import { sendWhatsApp } from "./lib/broadcast";
import { appRouter } from "./routers";
import * as db from "./db";

function caller(role: "admin" | "user" | null = "admin", id = 42) {
  return appRouter.createCaller({
    user: role ? { id, role } : null,
    req: { headers: {} }, res: {},
  } as TrpcContext);
}

beforeEach(() => vi.clearAllMocks());

describe("inbox deletion", () => {
  it("reads messages using the authenticated admin's identity", async () => {
    await caller().inbox.getMessages();
    expect(db.getInboxMessages).toHaveBeenCalledWith(200, 42);
  });
  it("deletes for me only using the authenticated admin's identity", async () => {
    await caller().inbox.deleteForMe({ ids: [1, 2] });
    expect(db.hideInboxMessages).toHaveBeenCalledWith([1, 2], 42);
    expect(db.deleteInboxMessagesForAll).not.toHaveBeenCalled();
  });
  it("never pretends local deletion recalls customer copies", async () => {
    await expect(caller().inbox.deleteForAll({ ids: [1, 2] })).rejects.toThrow("Customer copies cannot be recalled");
    expect(db.deleteInboxMessagesForAll).not.toHaveBeenCalled();
  });
  it.each(["user", null] as const)("rejects deletion by %s", async role => {
    await expect(caller(role).inbox.deleteForMe({ ids: [1] })).rejects.toThrow();
    await expect(caller(role).inbox.deleteForAll({ ids: [1] })).rejects.toThrow();
    expect(db.hideInboxMessages).not.toHaveBeenCalled();
    expect(db.deleteInboxMessagesForAll).not.toHaveBeenCalled();
  });
  it.each([[], [0], [-1], [1.5], Array(201).fill(1)].map(ids => ({ ids })))("rejects invalid message IDs $ids", async ({ ids }) => {
    await expect(caller().inbox.deleteForAll({ ids })).rejects.toThrow();
    expect(db.deleteInboxMessagesForAll).not.toHaveBeenCalled();
  });
  it("reports database failures instead of claiming deletion succeeded", async () => {
    vi.mocked(db.hideInboxMessages).mockRejectedValueOnce(new Error("Database unavailable"));
    await expect(caller().inbox.deleteForMe({ ids: [1] })).rejects.toThrow("Database unavailable");
  });
});

describe("call invitations", () => {
  it("keeps calls on Affix and puts guest credentials in the fragment", () => {
    const invite = createInboxCallInvitation("audio", "https://affix.example", "room", "secret");
    const url = new URL(invite.url);
    expect(url.origin).toBe("https://affix.example");
    expect(url.pathname).toBe("/call/room");
    expect(url.search).toBe("");
    expect(url.hash).toBe("#secret");
    expect(invite.message).toContain(invite.url);
  });
  it("creates distinct video call links", () => {
    const first = createInboxCallInvitation("video", "https://affix.example", "first", "one");
    const second = createInboxCallInvitation("video", "https://affix.example", "second", "two");
    expect(first.url).not.toEqual(second.url);
    expect(first.message).toContain("a video call");
  });
});


describe("inbox forwarding", () => {
  it("forwards the authorized source and records a successful outgoing message", async () => {
    vi.mocked(db.getInboxMessagesByIds).mockResolvedValueOnce([{ id: 1, channel: "whatsapp", message: "QA text", messageType: "text", mediaId: null }]);
    vi.mocked(sendWhatsApp).mockResolvedValueOnce({ ok: true, wamid: "wamid.qa" });
    const result = await caller().inbox.forward({ ids: [1], phones: ["254700000001", "+254700000001"] });
    expect(db.getInboxMessagesByIds).toHaveBeenCalledWith([1], 42);
    expect(sendWhatsApp).toHaveBeenCalledTimes(1);
    expect(db.insertInboxMessage).toHaveBeenCalledWith(expect.objectContaining({ message: "QA text", direction: "out", wamid: "wamid.qa" }));
    expect(result).toEqual({ sent: 1, total: 1, failures: [] });
  });
  it("forwards the original media ID instead of an attachment placeholder", async () => {
    vi.mocked(db.getInboxMessagesByIds).mockResolvedValueOnce([{ id: 2, channel: "whatsapp", message: "Photo", messageType: "image", mediaId: "media-123" }]);
    vi.mocked(sendWhatsApp).mockResolvedValueOnce({ ok: true, wamid: "wamid.qa" });
    await caller().inbox.forward({ ids: [2], phones: ["254700000001"] });
    expect(sendWhatsApp).toHaveBeenCalledWith("254700000001", "Photo", { type: "image", id: "media-123" });
  });
  it("reports rejected sends without saving a false success", async () => {
    vi.mocked(db.getInboxMessagesByIds).mockResolvedValueOnce([{ id: 1, channel: "whatsapp", message: "QA text", messageType: "text", mediaId: null }]);
    vi.mocked(sendWhatsApp).mockResolvedValueOnce({ ok: false, error: "Outside messaging window" });
    const result = await caller().inbox.forward({ ids: [1], phones: ["254700000001"] });
    expect(result).toEqual({ sent: 0, total: 1, failures: ["Outside messaging window"] });
    expect(db.insertInboxMessage).not.toHaveBeenCalled();
  });
  it("cannot forward hidden or missing messages", async () => {
    await expect(caller().inbox.forward({ ids: [99], phones: ["254700000001"] })).rejects.toThrow("no longer available");
    expect(sendWhatsApp).not.toHaveBeenCalled();
  });
});
