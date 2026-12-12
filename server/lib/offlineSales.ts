import { randomBytes, createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import type { PaymentStatus } from "./paymentStatus";
import { normalizePhoneE164 } from "./phone";

export type OfflinePerson = {
  existingUserId?: number;
  name: string;
  email: string;
  phone: string;
};

/**
 * Looks up a user by id/email, creates one if missing (no passwordHash), promotes
 * user -> host when a host is needed, and issues an accountInvites token for password
 * setup whenever the user has no passwordHash yet. Must run inside the caller's transaction.
 */
export async function findOrCreateUser(
  connection: any,
  person: OfflinePerson,
  role: "user" | "host"
): Promise<{ user: any; token?: string }> {
  let normalizedPhone: string;
  try {
    normalizedPhone = normalizePhoneE164(person.phone);
  } catch (error) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: error instanceof Error ? error.message : "Invalid phone number.",
    });
  }
  const [found] = (await connection.execute(
    person.existingUserId
      ? `SELECT * FROM users WHERE id=? LIMIT 1`
      : `SELECT * FROM users WHERE LOWER(email)=LOWER(?) LIMIT 1`,
    [person.existingUserId ?? person.email]
  )) as any;
  let user = found?.[0];
  if (!user) {
    const [result] = (await connection.execute(
      `INSERT INTO users (name,email,phone,role,loginMethod,lastSignedIn,createdAt,updatedAt) VALUES (?,?,?,?, 'email', NOW(), NOW(), NOW())`,
      [person.name, person.email.toLowerCase(), normalizedPhone, role]
    )) as any;
    user = { id: result.insertId, ...person, phone: normalizedPhone, role, passwordHash: null };
  } else {
    const nextRole =
      role === "host" && user.role === "user" ? "host" : user.role;
    await connection.execute(
      `UPDATE users SET name=?, phone=?, role=? WHERE id=?`,
      [person.name, normalizedPhone, nextRole, user.id]
    );
    user = { ...user, name: person.name, phone: normalizedPhone, role: nextRole };
  }
  let token: string | undefined;
  if (!user.passwordHash) {
    token = randomBytes(32).toString("hex");
    const hash = createHash("sha256").update(token).digest("hex");
    await connection.execute(
      `UPDATE accountInvites SET usedAt=NOW() WHERE userId=? AND usedAt IS NULL`,
      [user.id]
    );
    await connection.execute(
      `INSERT INTO accountInvites (userId,tokenHash,expiresAt) VALUES (?,?,DATE_ADD(NOW(), INTERVAL 7 DAY))`,
      [user.id, hash]
    );
  }
  return { user, token };
}

export function setupUrlForToken(appUrl: string, token?: string) {
  return token ? `${appUrl}/complete-account?token=${token}` : undefined;
}

/** Shared validation for admin-recorded paid/awaiting/partial payment input. */
export function validateOfflinePayment(
  payment: { paymentStatus: PaymentStatus; amountPaid: number },
  total: number
) {
  if (!Number.isFinite(total) || total <= 0)
    throw new TRPCError({ code: "BAD_REQUEST", message: "The total amount must be greater than zero." });
  if (payment.paymentStatus === "awaiting_payment" && payment.amountPaid !== 0)
    throw new TRPCError({ code: "BAD_REQUEST", message: "An awaiting-payment record cannot have an amount paid." });
  if (payment.amountPaid > total)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Amount paid cannot exceed the total.",
    });
  if (payment.paymentStatus === "paid" && payment.amountPaid !== total) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "A paid record must have the full amount recorded.",
    });
  }
  if (
    payment.paymentStatus === "partial_payment" &&
    (payment.amountPaid <= 0 || payment.amountPaid >= total)
  ) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "Partial payment must be greater than zero and less than the total.",
    });
  }
}
