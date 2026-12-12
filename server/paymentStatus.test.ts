import { describe, expect, it } from "vitest";
import {
  resolvePaymentStatus,
  bookingStatusForPayment,
  orderStatusForPayment,
} from "./lib/paymentStatus";

describe("resolvePaymentStatus", () => {
  it.each([
    [0, 100, "awaiting_payment"],
    [50, 100, "partial_payment"],
    [99.99, 100, "partial_payment"],
    [100, 100, "paid"],
    [150, 100, "paid"],
  ])("amountPaid=%s total=%s -> %s", (amountPaid, total, expected) =>
    expect(resolvePaymentStatus(amountPaid, total)).toBe(expected)
  );
});

describe("bookingStatusForPayment", () => {
  it("stays awaiting_payment until anything is paid", () => {
    expect(bookingStatusForPayment("awaiting_payment")).toBe(
      "awaiting_payment"
    );
  });
  it.each(["partial_payment", "paid"] as const)("confirms on %s", status =>
    expect(bookingStatusForPayment(status)).toBe("confirmed")
  );
});

describe("orderStatusForPayment", () => {
  it("escalates awaiting_payment to pending once paid or partial", () => {
    expect(orderStatusForPayment("partial_payment", "awaiting_payment")).toBe(
      "pending"
    );
    expect(orderStatusForPayment("paid", "awaiting_payment")).toBe("pending");
  });
  it("leaves awaiting_payment orders alone if still unpaid", () => {
    expect(orderStatusForPayment("awaiting_payment", "awaiting_payment")).toBe(
      "awaiting_payment"
    );
  });
  it("never regresses an order that has moved past awaiting_payment", () => {
    expect(orderStatusForPayment("paid", "processing")).toBe("processing");
    expect(orderStatusForPayment("paid", "shipped")).toBe("shipped");
  });
});
