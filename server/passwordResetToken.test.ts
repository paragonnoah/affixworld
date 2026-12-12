import { describe, expect, it } from "vitest";
import {
  consumePasswordResetToken,
  hashPasswordResetToken,
  issuePasswordResetToken,
} from "./lib/passwordResetTokens";

function fakePool(selectRows: any[] = []) {
  const calls: Array<{ sql: string; params?: unknown[] }> = [];
  const connection = {
    beginTransaction: async () => calls.push({ sql: "BEGIN" }),
    execute: async (sql: string, params?: unknown[]) => {
      calls.push({ sql, params });
      return sql.includes("SELECT id,userId")
        ? [selectRows]
        : [{ affectedRows: 1 }];
    },
    commit: async () => calls.push({ sql: "COMMIT" }),
    rollback: async () => calls.push({ sql: "ROLLBACK" }),
    release: () => calls.push({ sql: "RELEASE" }),
  };
  return { pool: { getConnection: async () => connection }, calls };
}

describe("durable password reset tokens", () => {
  it("stores only a hash and supersedes earlier unused links", async () => {
    const { pool, calls } = fakePool();
    const token = await issuePasswordResetToken(pool, 42);
    const insert = calls.find(call =>
      call.sql.includes("INSERT INTO passwordResetTokens")
    );

    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(insert?.params).toEqual([42, hashPasswordResetToken(token)]);
    expect(JSON.stringify(calls)).not.toContain(token);
    expect(
      calls.some(call => call.sql.includes("usedAt=NOW() WHERE userId"))
    ).toBe(true);
  });

  it("atomically changes the password and consumes a valid link", async () => {
    const { pool, calls } = fakePool([{ id: 9, userId: 42 }]);
    await expect(
      consumePasswordResetToken(pool, "secret-token", "new-hash")
    ).resolves.toBe(true);
    expect(calls.some(call => call.sql.includes("FOR UPDATE"))).toBe(true);
    expect(
      calls.some(call => call.sql.includes("UPDATE users SET passwordHash"))
    ).toBe(true);
    expect(calls.some(call => call.sql === "COMMIT")).toBe(true);
  });

  it("rejects unknown, used, or expired links without changing a password", async () => {
    const { pool, calls } = fakePool([]);
    await expect(
      consumePasswordResetToken(pool, "bad-token", "new-hash")
    ).resolves.toBe(false);
    expect(
      calls.some(call => call.sql.includes("UPDATE users SET passwordHash"))
    ).toBe(false);
    expect(calls.some(call => call.sql === "ROLLBACK")).toBe(true);
  });
});
