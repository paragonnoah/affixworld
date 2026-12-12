import { createHash, randomBytes } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { adminProcedure, publicProcedure, router } from "../_core/trpc";
import { getRawPoolExport } from "../db";
import { createInboxCallInvitation } from "../../shared/inboxCalls";

export const CALL_SCHEMA = `CREATE TABLE IF NOT EXISTS inboxCalls (
  id VARCHAR(48) PRIMARY KEY, ownerId INT NOT NULL, tokenHash CHAR(64) NOT NULL,
  kind ENUM('audio','video') NOT NULL, state JSON NOT NULL,
  expiresAt BIGINT NOT NULL, createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
)`;

type Signal = { type: "offer" | "answer"; sdp: string } | { type: "candidate"; candidate: { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null; usernameFragment?: string | null } };
type Seat = { peerId: string; lastSeen: number };
export type CallState = { host?: Seat; guest?: Seat; ended?: boolean; hostSignals: Signal[]; guestSignals: Signal[] };
type CallRow = { id: string; ownerId: number; tokenHash: string; kind: "audio" | "video"; state: CallState | string; expiresAt: number };
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const accessInput = z.object({ roomId: z.string().regex(/^[a-f0-9]{48}$/), token: z.string().regex(/^[a-f0-9]{64}$/).optional() });
const peerInput = accessInput.extend({ peerId: z.string().uuid() });
const candidate = z.object({ candidate: z.string().max(4096), sdpMid: z.string().max(100).nullable().optional(), sdpMLineIndex: z.number().int().min(0).max(100).nullable().optional(), usernameFragment: z.string().max(256).nullable().optional() });
const signalInput = z.discriminatedUnion("type", [
  z.object({ type: z.literal("offer"), sdp: z.string().min(1).max(64000) }),
  z.object({ type: z.literal("answer"), sdp: z.string().min(1).max(64000) }),
  z.object({ type: z.literal("candidate"), candidate }),
]);

export function authorizeCall(row: CallRow, user: { id: number; role: string } | null, token?: string): "host" | "guest" {
  // A guest link always enters as a guest, even if opened by a signed-in admin.
  if (token && digest(token) === row.tokenHash) return "guest";
  if (!token && user?.role === "admin" && user.id === row.ownerId) return "host";
  throw new TRPCError({ code: "NOT_FOUND", message: "This call link is invalid or no longer available." });
}

export function claimCallSeat(state: CallState, role: "host" | "guest", peerId: string, now: number) {
  if (state.ended) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "This call has ended. Ask for a new invitation." });
  const seat = state[role];
  if (seat && seat.peerId !== peerId) throw new TRPCError({ code: "CONFLICT", message: "This call is already open on another device or tab." });
  state[role] = { peerId, lastSeen: now };
}

async function withCall<T>(input: z.infer<typeof accessInput>, user: { id: number; role: string } | null, fn: (row: CallRow, state: CallState, role: "host" | "guest") => T | Promise<T>): Promise<T> {
  const pool = await getRawPoolExport();
  if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Call service unavailable." });
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute("SELECT * FROM inboxCalls WHERE id = ? FOR UPDATE", [input.roomId]);
    const row = (rows as CallRow[])[0];
    if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "This call link is invalid or no longer available." });
    const role = authorizeCall(row, user, input.token);
    if (Number(row.expiresAt) <= Date.now()) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "This call has expired. Ask for a new invitation." });
    const state: CallState = typeof row.state === "string" ? JSON.parse(row.state) : row.state;
    const result = await fn(row, state, role);
    await connection.execute("UPDATE inboxCalls SET state = ? WHERE id = ?", [JSON.stringify(state), row.id]);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

function requireSeat(state: CallState, role: "host" | "guest", peerId: string) {
  if (state[role]?.peerId !== peerId) throw new TRPCError({ code: "FORBIDDEN", message: "Join this call first." });
}

function iceServers() {
  const servers: { urls: string | string[]; username?: string; credential?: string }[] = [{ urls: "stun:stun.l.google.com:19302" }];
  const urls = process.env.AFFIX_TURN_URLS?.split(",").map(s => s.trim()).filter(s => /^turns?:/.test(s));
  if (urls?.length && process.env.AFFIX_TURN_USERNAME && process.env.AFFIX_TURN_CREDENTIAL) {
    servers.push({ urls, username: process.env.AFFIX_TURN_USERNAME, credential: process.env.AFFIX_TURN_CREDENTIAL });
  }
  return servers;
}

export const inboxCallsRouter = router({
  create: adminProcedure.input(z.object({ kind: z.enum(["audio", "video"]) })).mutation(async ({ input, ctx }) => {
    const pool = await getRawPoolExport();
    if (!pool) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Call service unavailable." });
    const roomId = randomBytes(24).toString("hex");
    const token = randomBytes(32).toString("hex");
    const expiresAt = Date.now() + 2 * 60 * 60 * 1000;
    await pool.execute("DELETE FROM inboxCalls WHERE expiresAt < ?", [Date.now()]);
    await pool.execute("INSERT INTO inboxCalls (id, ownerId, tokenHash, kind, state, expiresAt) VALUES (?, ?, ?, ?, ?, ?)",
      [roomId, ctx.user.id, digest(token), input.kind, JSON.stringify({ hostSignals: [], guestSignals: [] }), expiresAt]);
    return { roomId, expiresAt, ...createInboxCallInvitation(input.kind, process.env.APP_URL || "https://affixworld.com", roomId, token) };
  }),
  info: publicProcedure.input(accessInput).mutation(({ input, ctx }) => withCall(input, ctx.user, (row, state) => ({ kind: row.kind, ended: !!state.ended, expiresAt: Number(row.expiresAt) }))),
  join: publicProcedure.input(peerInput).mutation(({ input, ctx }) => withCall(input, ctx.user, (row, state, role) => {
    claimCallSeat(state, role, input.peerId, Date.now());
    return { role, kind: row.kind, iceServers: iceServers() };
  })),
  signal: publicProcedure.input(peerInput.extend({ signal: signalInput })).mutation(({ input, ctx }) => withCall(input, ctx.user, (_row, state, role) => {
    requireSeat(state, role, input.peerId);
    if (state.ended) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "This call has ended." });
    if ((input.signal.type === "offer" && role !== "host") || (input.signal.type === "answer" && role !== "guest")) throw new TRPCError({ code: "FORBIDDEN" });
    const signals = role === "host" ? state.hostSignals : state.guestSignals;
    if (signals.length >= 150) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Start a new call to reconnect." });
    if (input.signal.type !== "candidate" && signals.some(s => s.type === input.signal.type)) throw new TRPCError({ code: "CONFLICT", message: "Call already negotiated." });
    signals.push(input.signal);
    return { ok: true };
  })),
  poll: publicProcedure.input(peerInput.extend({ after: z.number().int().min(0).max(150) })).mutation(({ input, ctx }) => withCall(input, ctx.user, (_row, state, role) => {
    requireSeat(state, role, input.peerId);
    state[role]!.lastSeen = Date.now();
    const other = state[role === "host" ? "guest" : "host"];
    if (other && Date.now() - other.lastSeen > 60_000) state.ended = true;
    const signals = role === "host" ? state.guestSignals : state.hostSignals;
    return { ended: !!state.ended, signals: state.ended ? [] : signals.slice(input.after), cursor: signals.length };
  })),
  end: publicProcedure.input(peerInput).mutation(({ input, ctx }) => withCall(input, ctx.user, (_row, state, role) => {
    requireSeat(state, role, input.peerId);
    state.ended = true;
    state.hostSignals = []; state.guestSignals = [];
    return { ok: true };
  })),
});
