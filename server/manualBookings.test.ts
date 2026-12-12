import { describe, expect, it } from "vitest";
import {
  calculateManualBookingItems,
  normalizeCcEmails,
  validateInvoicePaymentAmount,
  isManualBookingPayableStatus,
  paymentStatusAfterManualBookingEdit,
  manualBookingListLimit,
} from "./lib/manualBookings";
import { generateReference, parseReference } from "./lib/pesapal";
import { validateOfflinePayment } from "./lib/offlineSales";

describe("manual bookings", () => {
  it("renders a validated MariaDB LIMIT without a prepared-statement placeholder", () => {
    expect(manualBookingListLimit(100)).toBe("100");
    expect(() => manualBookingListLimit(0)).toThrow();
    expect(() => manualBookingListLimit(1.5)).toThrow();
    expect(() => manualBookingListLimit(201)).toThrow();
  });
  it("calculates authoritative line totals", () => {
    const result = calculateManualBookingItems([
      { description: "Airport pickup", quantity: 1, unitPrice: 2500 },
      { description: "Airport drop-off", quantity: 2, unitPrice: 3000 },
    ]);
    expect(result.total).toBe(8500);
    expect(result.items.map(item => item.lineTotal)).toEqual([2500, 6000]);
  });

  it("rounds money at two decimal places", () => {
    expect(calculateManualBookingItems([
      { description: "Service", quantity: 3, unitPrice: 10.115 },
    ]).total).toBe(30.35);
  });

  it("normalizes, deduplicates and excludes the primary recipient", () => {
    expect(normalizeCcEmails([" TEAM@example.com ", "team@example.com", "client@example.com"], "CLIENT@example.com"))
      .toEqual(["team@example.com"]);
  });

  it("rejects an invalid partial or overpayment amount", () => {
    expect(() => validateInvoicePaymentAmount("partial", 0, 5000)).toThrow();
    expect(() => validateInvoicePaymentAmount("partial", 5000, 5000)).toThrow();
    expect(() => validateInvoicePaymentAmount("full", 1, 5000)).not.toThrow();
    expect(validateInvoicePaymentAmount("full", undefined, 5000)).toBe(5000);
    expect(validateInvoicePaymentAmount("partial", 1200, 5000)).toBe(1200);
  });

  it("round-trips manual booking PesaPal references", () => {
    const reference = generateReference("manual_booking", 42);
    expect(reference).toMatch(/^MBK-42-\d+$/);
    expect(parseReference(reference)).toEqual({ type: "manual_booking", id: 42 });
    expect(parseReference("MBK-bad-reference")).toBeNull();
  });

  it("requires a positive total and consistent initial payment state", () => {
    expect(() => validateOfflinePayment({ paymentStatus: "awaiting_payment", amountPaid: 1 }, 100)).toThrow();
    expect(() => validateOfflinePayment({ paymentStatus: "awaiting_payment", amountPaid: 0 }, 0)).toThrow();
  });

  it("rejects zero-priced and DECIMAL(10,2)-overflowing lines and totals", () => {
    expect(() => calculateManualBookingItems([{ description: "Free", quantity: 1, unitPrice: 0 }])).toThrow();
    expect(() => calculateManualBookingItems([{ description: "Overflow line", quantity: 2, unitPrice: 50_000_000 }])).toThrow();
    expect(() => calculateManualBookingItems([
      { description: "Line one", quantity: 1, unitPrice: 60_000_000 },
      { description: "Line two", quantity: 1, unitPrice: 40_000_000 },
    ])).toThrow();
  });

  it("only allows active manual bookings to accept payment", () => {
    expect(isManualBookingPayableStatus("active")).toBe(true);
    expect(isManualBookingPayableStatus("cancelled")).toBe(false);
    expect(isManualBookingPayableStatus("completed")).toBe(false);
  });

  it("protects paid money and recalculates payment status after an edit", () => {
    expect(paymentStatusAfterManualBookingEdit(10_000, 0)).toBe("awaiting_payment");
    expect(paymentStatusAfterManualBookingEdit(10_000, 2_000)).toBe("partial_payment");
    expect(paymentStatusAfterManualBookingEdit(10_000, 10_000)).toBe("paid");
    expect(() => paymentStatusAfterManualBookingEdit(9_999, 10_000)).toThrow(/already paid/);
  });
});
