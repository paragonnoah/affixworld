import { describe, expect, it } from "vitest";
import {
  bookingDays,
  requireMinimumDays,
  earliestEndDate,
  durationDiscount,
  discountedTotal,
} from "../shared/bookingRules";
import { bookingPricing } from "../shared/bookingPricing";

describe("booking duration and discounted inclusive prices", () => {
  it.each([
    ["2026-12-01", "2026-12-01"],
    ["2026-12-02", "2026-12-01"],
    ["2026-02-30", "2026-03-04"],
    ["invalid", "2026-12-01"],
  ])("rejects invalid dates %s – %s", (start, end) =>
    expect(() => bookingDays(start, end)).toThrow()
  );
  it("enforces the minimum across months", () => {
    expect(earliestEndDate("2026-12-30", 3)).toBe("2027-01-02");
    expect(requireMinimumDays("2026-12-30", "2027-01-02", 3)).toBe(3);
    expect(() => requireMinimumDays("2026-12-30", "2027-01-01", 3)).toThrow(
      "minimum booking of 3"
    );
  });
  it.each([
    [6, 0],
    [7, 10],
    [27, 10],
    [28, 20],
    [31, 20],
  ])("uses the correct discount at %s days", (days, expected) =>
    expect(durationDiscount(days, 10, 20)).toBe(expected)
  );
  it("discounts markup and both fees along with the host rate", () => {
    expect(bookingPricing(10000, 1000, 7, 0, 10)).toEqual({
      basePrice: 63000,
      clientFee: 3150,
      hostFee: 6300,
      platformMarkup: 6300,
      totalPrice: 78750,
      hostPayout: 63000,
      platformEarnings: 15750,
    });
    const monthly = bookingPricing(10000, 1000, 28, 0, 20);
    expect(monthly.totalPrice).toBe(280000);
    expect(monthly.platformMarkup).toBe(22400);
    expect(monthly.platformEarnings).toBe(56000);
  });
  it("balances fractional prices and driver charges with the customer display", () => {
    for (const rate of [0.01, 100.1, 123.45, 999.99])
      for (const markup of [0, 0.01, 4.56, 1000])
        for (const days of [7, 28, 31]) {
          const unit = bookingPricing(rate, markup, 1, 100.1).totalPrice;
          const p = bookingPricing(rate, markup, days, 100.1, 17);
          expect(p.totalPrice).toBe(discountedTotal(unit, days, 17));
          expect(Math.round((p.hostPayout + p.platformEarnings) * 100)).toBe(
            Math.round(p.totalPrice * 100)
          );
          expect(p.platformMarkup).toBeGreaterThanOrEqual(0);
        }
  });
  it.each([-1, NaN, Infinity, 101])("rejects invalid discount %s", discount =>
    expect(() => bookingPricing(100, 10, 7, 0, discount)).toThrow()
  );
});
