import { TRPCError } from "@trpc/server";

export type ManualBookingItemInput = {
  description: string;
  startAt?: string | null;
  endAt?: string | null;
  timezone?: string;
  quantity: number;
  unitPrice: number;
  notes?: string | null;
};

const money = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
export const MAX_DECIMAL_10_2 = 99_999_999.99;

export function manualBookingListLimit(limit: number) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 200)
    throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid manual booking list limit." });
  // MariaDB/mysql2 rejects a bound placeholder in LIMIT for this prepared
  // statement. Returning only a validated integer keeps interpolation safe.
  return String(limit);
}

export function isManualBookingPayableStatus(status: unknown) {
  return status === "active";
}

export function calculateManualBookingItems(items: ManualBookingItemInput[]) {
  if (!items.length || items.length > 50)
    throw new TRPCError({ code: "BAD_REQUEST", message: "Add between 1 and 50 service items." });
  const calculated = items.map((item, index) => {
    const description = item.description.trim();
    if (!description) throw new TRPCError({ code: "BAD_REQUEST", message: `Item ${index + 1} needs a description.` });
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 1000)
      throw new TRPCError({ code: "BAD_REQUEST", message: `Item ${index + 1} has an invalid quantity.` });
    if (!Number.isFinite(item.unitPrice) || item.unitPrice <= 0 || item.unitPrice > MAX_DECIMAL_10_2)
      throw new TRPCError({ code: "BAD_REQUEST", message: `Item ${index + 1} has an invalid price.` });
    if (item.startAt && item.endAt && new Date(item.endAt) <= new Date(item.startAt))
      throw new TRPCError({ code: "BAD_REQUEST", message: `Item ${index + 1} must end after it starts.` });
    const lineTotal = money(item.quantity * item.unitPrice);
    if (!(lineTotal > 0) || lineTotal > MAX_DECIMAL_10_2)
      throw new TRPCError({ code: "BAD_REQUEST", message: `Item ${index + 1} exceeds the maximum invoice amount.` });
    return { ...item, description, timezone: item.timezone || "Africa/Nairobi", lineTotal };
  });
  const total = money(calculated.reduce((sum, item) => sum + item.lineTotal, 0));
  if (!(total > 0) || total > MAX_DECIMAL_10_2)
    throw new TRPCError({ code: "BAD_REQUEST", message: "The invoice total must be greater than zero and no more than KSh 99,999,999.99." });
  return { items: calculated, total };
}

export function normalizeCcEmails(values: string[] | undefined, primary: string) {
  const primaryEmail = primary.trim().toLowerCase();
  return [...new Set((values ?? []).map(v => v.trim().toLowerCase()).filter(v => v && v !== primaryEmail))];
}

export function paymentStatusAfterManualBookingEdit(total: number, amountPaid: number) {
  if (!Number.isFinite(total) || !Number.isFinite(amountPaid) || amountPaid < 0)
    throw new TRPCError({ code: "BAD_REQUEST", message: "Invoice payment values are invalid." });
  if (total < amountPaid)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Invoice total cannot be less than the KSh ${amountPaid.toLocaleString()} already paid.`,
    });
  if (amountPaid <= 0) return "awaiting_payment" as const;
  if (amountPaid >= total) return "paid" as const;
  return "partial_payment" as const;
}

export function validateInvoicePaymentAmount(mode: "partial" | "full", amount: number | undefined, balance: number) {
  if (!Number.isFinite(balance) || balance <= 0)
    throw new TRPCError({ code: "BAD_REQUEST", message: "This invoice has no outstanding balance." });
  if (mode === "full") return money(balance);
  if (!Number.isFinite(amount) || !amount || amount <= 0 || amount >= balance)
    throw new TRPCError({ code: "BAD_REQUEST", message: "Partial payment must be greater than zero and less than the balance." });
  return money(amount);
}
