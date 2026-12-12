import { getRawPoolExport } from "../db";
import { sendManualBookingPaymentConfirmation } from "./email";
import { invoiceUrlForToken } from "./invoices";
import { isManualBookingPayableStatus, normalizeCcEmails } from "./manualBookings";

type ConfirmedTransaction = {
  amount?: number;
  confirmation_code?: string;
};

export async function applyConfirmedManualBookingPayment(opts: {
  trackingId: string;
  merchantReference: string;
  manualBookingId: number;
  transaction: ConfirmedTransaction;
}) {
  const pool = await getRawPoolExport();
  if (!pool) return { success: false as const, reason: "database_unavailable" };
  const connection = await pool.getConnection();
  let notification: null | {
    toEmail: string; toName: string; cc: string[]; amount: number;
    totalAmount: number; amountPaid: number; confirmationCode?: string;
    invoiceUrl: string;
  } = null;
  try {
    await connection.beginTransaction();
    const [seen] = (await connection.execute("SELECT id FROM paymentTransactions WHERE trackingId=? LIMIT 1 FOR UPDATE", [opts.trackingId])) as any;
    if (seen?.[0]) {
      await connection.rollback();
      return { success: true as const, type: "manual_booking" as const, id: opts.manualBookingId, newlyApplied: false };
    }
    const [rows] = (await connection.execute(
      `SELECT mb.*,u.name clientName,u.email clientEmail,bi.publicToken
         FROM manualBookings mb JOIN users u ON u.id=mb.clientId
         JOIN bookingInvoices bi ON bi.manualBookingId=mb.id
        WHERE mb.id=? LIMIT 1 FOR UPDATE`, [opts.manualBookingId]
    )) as any;
    const manual = rows?.[0];
    if (!manual) { await connection.rollback(); return { success: false as const, reason: "not_found" }; }
    if (!isManualBookingPayableStatus(manual.status)) { await connection.rollback(); return { success: false as const, reason: "booking_not_payable" }; }
    const total = Number(manual.totalAmount);
    const currentPaid = Number(manual.amountPaid || 0);
    const creditedAmount = Number(opts.transaction.amount ?? 0);
    if (!(creditedAmount > 0) || currentPaid + creditedAmount > total + 0.001) {
      await connection.rollback();
      return { success: false as const, reason: "invalid_payment_amount" };
    }
    const newAmountPaid = Math.min(total, currentPaid + creditedAmount);
    const paymentStatus = newAmountPaid >= total ? "paid" : "partial_payment";
    await connection.execute("INSERT INTO paymentTransactions (trackingId,merchantReference,subjectType,subjectId,manualBookingId,amount,confirmationCode) VALUES (?,?,'manual_booking',?,?,?,?)", [opts.trackingId, opts.merchantReference, opts.manualBookingId, opts.manualBookingId, creditedAmount, opts.transaction.confirmation_code ?? null]);
    await connection.execute("UPDATE manualBookings SET amountPaid=?,paymentStatus=? WHERE id=?", [newAmountPaid, paymentStatus, opts.manualBookingId]);
    await connection.execute("UPDATE bookingInvoices SET amountPaid=?,status=? WHERE manualBookingId=?", [newAmountPaid, paymentStatus, opts.manualBookingId]);
    let storedCc: string[] = [];
    try {
      const parsed = typeof manual.ccEmailsJson === "string" ? JSON.parse(manual.ccEmailsJson) : manual.ccEmailsJson;
      if (Array.isArray(parsed)) storedCc = parsed.filter((value: unknown): value is string => typeof value === "string");
    } catch {}
    notification = {
      toEmail: manual.clientEmail,
      toName: manual.clientName,
      cc: normalizeCcEmails(storedCc, manual.clientEmail),
      amount: creditedAmount,
      totalAmount: total,
      amountPaid: newAmountPaid,
      confirmationCode: opts.transaction.confirmation_code,
      invoiceUrl: invoiceUrlForToken(manual.publicToken),
    };
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  let email = { sent: false, error: "Payment was recorded, but the receipt email was not sent." };
  if (notification) {
    email = await sendManualBookingPaymentConfirmation({ ...notification, manualBookingId: opts.manualBookingId })
      .then(() => ({ sent: true, error: "" }))
      .catch(error => ({ sent: false, error: error instanceof Error ? error.message : String(error) }));
  }
  return { success: true as const, type: "manual_booking" as const, id: opts.manualBookingId, newlyApplied: true, email };
}
