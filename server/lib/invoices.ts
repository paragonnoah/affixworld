import { randomBytes } from "node:crypto";
import { getRawPoolExport } from "../db";
import { ENV } from "../_core/env";

export function invoiceUrlForToken(token: string) {
  return `${ENV.appUrl}/invoice/${token}`;
}

/** Idempotent — safe to call more than once for the same booking (e.g. re-approval retries). */
export async function ensureBookingInvoice(
  bookingId: number,
  totalAmount: number,
  opts?: { amountPaid?: number; status?: string }
): Promise<string | null> {
  const pool = await getRawPoolExport();
  if (!pool) return null;
  const [existing] = (await pool.execute(
    `SELECT publicToken FROM bookingInvoices WHERE bookingId=? LIMIT 1`,
    [bookingId]
  )) as any;
  if (existing?.[0]) return existing[0].publicToken as string;
  const publicToken = randomBytes(32).toString("hex");
  const invoiceNumber = `AFF-INV-${new Date().getFullYear()}-B${String(bookingId).padStart(6, "0")}`;
  await pool.execute(
    `INSERT INTO bookingInvoices (subjectType,bookingId,invoiceNumber,publicToken,totalAmount,amountPaid,status) VALUES ('booking',?,?,?,?,?,?)`,
    [
      bookingId,
      invoiceNumber,
      publicToken,
      totalAmount,
      opts?.amountPaid ?? 0,
      opts?.status ?? "awaiting_payment",
    ]
  );
  return publicToken;
}

/** Idempotent — safe to call more than once for the same order. */
export async function ensureOrderInvoice(
  orderId: number,
  totalAmount: number,
  opts?: { amountPaid?: number; status?: string }
): Promise<string | null> {
  const pool = await getRawPoolExport();
  if (!pool) return null;
  const [existing] = (await pool.execute(
    `SELECT publicToken FROM bookingInvoices WHERE orderId=? LIMIT 1`,
    [orderId]
  )) as any;
  if (existing?.[0]) return existing[0].publicToken as string;
  const publicToken = randomBytes(32).toString("hex");
  const invoiceNumber = `AFF-INV-${new Date().getFullYear()}-O${String(orderId).padStart(6, "0")}`;
  await pool.execute(
    `INSERT INTO bookingInvoices (subjectType,orderId,invoiceNumber,publicToken,totalAmount,amountPaid,status) VALUES ('order',?,?,?,?,?,?)`,
    [
      orderId,
      invoiceNumber,
      publicToken,
      totalAmount,
      opts?.amountPaid ?? 0,
      opts?.status ?? "awaiting_payment",
    ]
  );
  return publicToken;
}

export async function ensureManualBookingInvoice(
  manualBookingId: number,
  totalAmount: number,
  opts?: { amountPaid?: number; status?: string },
  connection?: any
): Promise<string | null> {
  const pool = connection ?? (await getRawPoolExport());
  if (!pool) return null;
  const [existing] = (await pool.execute(
    `SELECT publicToken FROM bookingInvoices WHERE manualBookingId=? LIMIT 1`,
    [manualBookingId]
  )) as any;
  if (existing?.[0]) return existing[0].publicToken as string;
  const publicToken = randomBytes(32).toString("hex");
  const invoiceNumber = `AFF-INV-${new Date().getFullYear()}-M${String(manualBookingId).padStart(6, "0")}`;
  await pool.execute(
    `INSERT INTO bookingInvoices (subjectType,manualBookingId,invoiceNumber,publicToken,totalAmount,amountPaid,status) VALUES ('manual_booking',?,?,?,?,?,?)`,
    [manualBookingId, invoiceNumber, publicToken, totalAmount, opts?.amountPaid ?? 0, opts?.status ?? "awaiting_payment"]
  );
  return publicToken;
}
