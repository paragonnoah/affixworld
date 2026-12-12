import { describe, expect, it } from "vitest";
import { rideIsPublishReady, stayIsPublishReady } from "./lib/ranking";

describe("listing publish readiness", () => {
  it("accepts a completed ride without an unavailable licence-plate field or a long description", () => {
    expect(
      rideIsPublishReady({
        title: "Toyota Esquire",
        description: "This is a 7 seven seater",
        make: "Toyota",
        model: "Esquire hybrid",
        year: 2018,
        location: "Athi River, Great wall, Nairobi",
        pricePerDay: "6100.00",
        minimumBookingDays: 3,
        vehicleType: "Mini Van",
        numberOfSeats: 7,
        photos: ["1.jpg"],
        features: ["Air Conditioning"],
      })
    ).toBe(true);
  });

  it("keeps incomplete ride and stay listings in draft", () => {
    expect(rideIsPublishReady({ title: "Incomplete ride" })).toBe(false);
    expect(stayIsPublishReady({ title: "Incomplete stay" })).toBe(false);
  });
});
