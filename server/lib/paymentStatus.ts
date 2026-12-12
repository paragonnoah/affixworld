export type PaymentStatus = "awaiting_payment" | "partial_payment" | "paid";

export function resolvePaymentStatus(
  amountPaid: number,
  total: number
): PaymentStatus {
  if (amountPaid <= 0) return "awaiting_payment";
  if (amountPaid >= total) return "paid";
  return "partial_payment";
}

/** A booking is only ever "confirmed" once it's paid or partially paid — never on `awaiting_payment`. */
export function bookingStatusForPayment(
  paymentStatus: PaymentStatus
): "awaiting_payment" | "confirmed" {
  return paymentStatus === "awaiting_payment"
    ? "awaiting_payment"
    : "confirmed";
}

/**
 * Orders have no literal "confirmed" status — `"pending"` is the vertical's existing de facto
 * paid state (see payments.verifyReturn). Only ever escalate awaiting_payment -> pending; never
 * regress an order that has already moved on to processing/shipped/etc.
 */
export function orderStatusForPayment(
  paymentStatus: PaymentStatus,
  currentStatus: string
): string {
  if (currentStatus !== "awaiting_payment") return currentStatus;
  return paymentStatus === "awaiting_payment" ? "awaiting_payment" : "pending";
}
