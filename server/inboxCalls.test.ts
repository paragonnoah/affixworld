import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { authorizeCall, claimCallSeat, type CallState, inboxCallsRouter } from "./lib/inboxCalls";
import type { TrpcContext } from "./_core/context";

const token = "a".repeat(64);
const row = { id: "b".repeat(48), ownerId: 42, tokenHash: createHash("sha256").update(token).digest("hex"), kind: "audio" as const, state: { hostSignals: [], guestSignals: [] }, expiresAt: Date.now() + 10000 };

describe("private call access", () => {
  it("allows only the owner to join as host", () => {
    expect(authorizeCall(row, { id: 42, role: "admin" })).toBe("host");
    expect(() => authorizeCall(row, { id: 43, role: "admin" })).toThrow();
    expect(() => authorizeCall(row, { id: 42, role: "user" })).toThrow();
    expect(() => authorizeCall(row, null)).toThrow();
  });
  it("requires the private token for guests, including a signed-in owner using a guest link", () => {
    expect(authorizeCall(row, null, token)).toBe("guest");
    expect(authorizeCall(row, { id: 42, role: "admin" }, token)).toBe("guest");
    expect(() => authorizeCall(row, null, "wrong")).toThrow();
  });
  it("rejects a second participant trying to take an occupied seat", () => {
    const state: CallState = { hostSignals: [], guestSignals: [] };
    claimCallSeat(state, "guest", "first", 1000);
    expect(() => claimCallSeat(state, "guest", "second", 2000)).toThrow("already open");
    claimCallSeat(state, "guest", "first", 2000);
    expect(state.guest?.lastSeen).toBe(2000);
  });
  it("never allows joining an ended call", () => {
    expect(() => claimCallSeat({ hostSignals: [], guestSignals: [], ended: true }, "host", "first", 1000)).toThrow("ended");
  });
  it("does not let anonymous visitors create call rooms", async () => {
    const caller = inboxCallsRouter.createCaller({ user: null } as TrpcContext);
    await expect(caller.create({ kind: "video" })).rejects.toThrow();
  });
  it("rejects malformed room and peer identifiers before database access", async () => {
    const caller = inboxCallsRouter.createCaller({ user: null } as TrpcContext);
    await expect(caller.join({ roomId: "bad", peerId: "bad" })).rejects.toThrow();
  });
});
