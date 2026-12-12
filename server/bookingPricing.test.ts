import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  bookingPricing,
  customerListing,
  hostListing,
  customerBooking,
  hostBooking,
} from "../shared/bookingPricing";
const db = vi.hoisted(() => ({
  getStayById: vi.fn(),
  getRideById: vi.fn(),
  insertBooking: vi.fn().mockResolvedValue(77),
  insertNotification: vi.fn(),
  getUserById: vi.fn(),
  updateStay: vi.fn(),
  adminUpdateRide: vi.fn(),
  activateCompleteDraftListings: vi.fn().mockResolvedValue({
    stays: 0,
    rides: 0,
    wear: 0,
  }),
  getHostStays: vi.fn(),
  getHostRides: vi.fn(),
  getBookingById: vi.fn(),
  getOrderById: vi.fn(),
  getOrderItems: vi.fn(),
  getHostBookings: vi.fn(),
  getClientProfile: vi.fn(),
  getPriceOverridesForMonth: vi.fn(),
  getMatchOfferById: vi.fn(),
  getMatchRequestById: vi.fn(),
  getMatchOffersByRequestId: vi.fn(),
  updateMatchOfferStatus: vi.fn(),
  updateMatchRequestStatus: vi.fn(),
  isListingAvailableForDates: vi.fn().mockResolvedValue(true),
}));
vi.mock("./db", () => db);
vi.mock("./lib/email", async original => {
  const real = await original<any>();
  return {
    ...real,
    sendBookingRequestConfirmation: vi.fn().mockResolvedValue(undefined),
    sendBookingRequestToHost: vi.fn().mockResolvedValue(undefined),
    sendAdminNotification: vi.fn().mockResolvedValue(undefined),
  };
});
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
const caller = (role = "user", id = 1) =>
  appRouter.createCaller({
    user: { id, role, email: "qa@example.test", name: "QA" },
  } as TrpcContext);
beforeEach(() => {
  vi.clearAllMocks();
  db.isListingAvailableForDates.mockResolvedValue(true);
  db.getStayById.mockResolvedValue({
    id: 1,
    hostId: 2,
    title: "QA Stay",
    pricePerNight: "10000",
    platformMarkup: "1000",
  });
  db.getRideById.mockResolvedValue({
    id: 1,
    hostId: 2,
    title: "QA Ride",
    pricePerDay: "10000",
    platformMarkup: "1000",
    withDriverAvailable: true,
    withDriverPrice: "2000",
  });
});
describe("inclusive stay and ride pricing", () => {
  it("balances the customer total against host payout and all three earnings components", () => {
    const p = bookingPricing(10000, 1000, 3);
    expect(p).toEqual({
      basePrice: 30000,
      clientFee: 1500,
      hostFee: 3000,
      platformMarkup: 3000,
      totalPrice: 37500,
      hostPayout: 30000,
      platformEarnings: 7500,
    });
    expect(p.totalPrice).toBe(p.hostPayout + p.platformEarnings);
  });
  it("rounds the unit price consistently with multi-night displayed totals", () => {
    const unit = bookingPricing("123.45", "4.56");
    expect(bookingPricing("123.45", "4.56", 7).totalPrice).toBe(
      Math.round(unit.totalPrice * 700) / 100
    );
  });
  it.each([-1, NaN, Infinity])("rejects invalid markup %s", markup =>
    expect(() => bookingPricing(100, markup)).toThrow()
  );
  it("returns only the inclusive rate to customers, and strips private listing fields", () => {
    const p = customerListing(
      {
        pricePerNight: "10000",
        platformMarkup: "1000",
        pricingModel: "net_rate",
        calendarToken: "secret",
      },
      "stay"
    );
    expect(p.pricePerNight).toBe("12500.00");
    expect(p).not.toHaveProperty("platformMarkup");
    expect(p).not.toHaveProperty("calendarToken");
    expect(p).not.toHaveProperty("pricingModel");
  });
  it("preserves the host rate and hides markup in host listings/bookings", () => {
    expect(
      hostListing({ pricePerNight: "10000", platformMarkup: "1000" })
    ).toEqual({ pricePerNight: "10000" });
    const legacy = hostBooking({
      basePrice: "10000",
      totalPrice: "11500",
      clientFee: "500",
      hostFee: "1000",
      platformMarkup: "1000",
    });
    expect(legacy).toEqual({
      basePrice: "10000",
      totalPrice: 9000,
      hostFee: "1000",
    });
    const net = hostBooking({
      basePrice: "10000",
      totalPrice: "12500",
      clientFee: "500",
      hostFee: "1000",
      platformMarkup: "1000",
      pricingModel: "net_rate",
    });
    expect(net).toEqual({
      basePrice: "10000",
      totalPrice: 10000,
      hostFee: "1000",
      pricingModel: "net_rate",
    });
  });
  it("stores the agreed stay price snapshot on the server", async () => {
    await caller().bookings.createStayRequest({
      stayId: 1,
      startDate: "2026-12-01",
      endDate: "2026-12-04",
      numberOfGuests: 1,
    });
    expect(db.insertBooking).toHaveBeenCalledWith(
      expect.objectContaining({
        basePrice: "30000",
        clientFee: "1500",
        hostFee: "3000",
        pricingModel: "net_rate",
        platformMarkup: "3000",
        totalPrice: "37500",
      })
    );
  });
  it("prices a ride and driver consistently with its displayed inclusive price", async () => {
    await caller().bookings.createRideRequest({
      rideId: 1,
      startDate: "2026-12-01",
      endDate: "2026-12-03",
      pickupPoint: "QA",
      withDriver: true,
    });
    expect(db.insertBooking).toHaveBeenCalledWith(
      expect.objectContaining({
        basePrice: "24000",
        clientFee: "1200",
        hostFee: "2400",
        pricingModel: "net_rate",
        platformMarkup: "2000",
        totalPrice: "29600",
      })
    );
  });
  it("allows admins to set markup and forbids hosts", async () => {
    await caller("admin").admin.updateStay({ id: 1, platformMarkup: 250 });
    expect(db.updateStay).toHaveBeenCalledWith(1, { platformMarkup: 250 });
    await expect(
      caller("host").admin.updateRide({ id: 1, platformMarkup: 250 })
    ).rejects.toThrow();
    expect(db.adminUpdateRide).not.toHaveBeenCalled();
  });
  it("does not expose markup through public detail or host listing APIs", async () => {
    const row = await db.getStayById(1);
    db.getHostStays.mockResolvedValue([row]);
    expect((await caller().stays.getById({ id: 1 })).pricePerNight).toBe(
      "12500.00"
    );
    expect(
      (await caller("host", 2).stays.getHostStays())[0]
    ).not.toHaveProperty("platformMarkup");
  });
  it("protects booking prices from unrelated users", async () => {
    db.getBookingById.mockResolvedValue({
      id: 77,
      clientId: 1,
      hostId: 2,
      ...bookingPricing(10000, 1000),
    });
    await expect(
      caller("user", 3).bookings.getById({ id: 77 })
    ).rejects.toThrow();
    const host = await caller("host", 2).bookings.getById({ id: 77 });
    expect(host).not.toHaveProperty("platformMarkup");
    expect(host).not.toHaveProperty("clientFee");
  });
});

it("keeps fractional driver prices identical to the sum of displayed inclusive rates", () => {
  const listing = customerListing(
    { pricePerDay: "100.10", withDriverPrice: "100.10", platformMarkup: "10" },
    "ride"
  );
  expect(bookingPricing("100.10", "10", 3, "100.10").totalPrice).toBe(
    Math.round(
      (Number(listing.pricePerDay) + Number(listing.withDriverPrice)) * 300
    ) / 100
  );
});

describe("minimum duration and discounted API bookings", () => {
  it.each(["stay", "ride"] as const)(
    "rejects a short %s booking without inserting anything",
    async kind => {
      const getter = kind === "stay" ? db.getStayById : db.getRideById;
      getter.mockResolvedValue({ ...(await getter(1)), minimumBookingDays: 3 });
      const dates = { startDate: "2026-12-01", endDate: "2026-12-03" };
      const result =
        kind === "stay"
          ? caller().bookings.createStayRequest({
              ...dates,
              stayId: 1,
              numberOfGuests: 1,
            })
          : caller().bookings.createRideRequest({
              ...dates,
              rideId: 1,
              pickupPoint: "QA",
            });
      await expect(result).rejects.toThrow("minimum booking of 3");
      expect(db.insertBooking).not.toHaveBeenCalled();
    }
  );
  it.each(["stay", "ride"] as const)(
    "requires minimum days in host and admin %s creation",
    async kind => {
      const input: any = {
        title: "QA",
        location: "QA",
        pricePerNight: 100,
        pricePerDay: 100,
        maxGuests: 2,
        hostId: 2,
      };
      for (const minimum of [undefined, 0, 1.5, 366]) {
        input.minimumBookingDays = minimum;
        await expect(
          kind === "stay"
            ? caller("host").stays.create(input)
            : caller("host").rides.create(input)
        ).rejects.toThrow();
        await expect(
          kind === "stay"
            ? caller("admin").admin.createStayForHost(input)
            : caller("admin").admin.createRideForHost(input)
        ).rejects.toThrow();
      }
    }
  );
  it.each(["stay", "ride"] as const)(
    "stores discounted %s markup in the server booking snapshot",
    async kind => {
      const getter = kind === "stay" ? db.getStayById : db.getRideById;
      getter.mockResolvedValue({
        ...(await getter(1)),
        minimumBookingDays: 3,
        weeklyDiscountPercent: 10,
        monthlyDiscountPercent: 20,
      });
      const dates = { startDate: "2026-12-01", endDate: "2026-12-08" };
      await (kind === "stay"
        ? caller().bookings.createStayRequest({
            ...dates,
            stayId: 1,
            numberOfGuests: 1,
          })
        : caller().bookings.createRideRequest({
            ...dates,
            rideId: 1,
            pickupPoint: "QA",
          }));
      expect(db.insertBooking).toHaveBeenCalledWith(
        expect.objectContaining({
          basePrice: "63000",
          platformMarkup: "6300",
          clientFee: "3150",
          hostFee: "6300",
          totalPrice: "78750",
        })
      );
    }
  );
  it("rejects guests over capacity", async () => {
    db.getStayById.mockResolvedValue({
      ...(await db.getStayById(1)),
      maxGuests: 2,
    });
    await expect(
      caller().bookings.createStayRequest({
        stayId: 1,
        startDate: "2026-12-01",
        endDate: "2026-12-08",
        numberOfGuests: 3,
      })
    ).rejects.toThrow("capacity");
    expect(db.insertBooking).not.toHaveBeenCalled();
  });
  it("prices accepted Match offers for the full duration including discounted markup", async () => {
    db.getStayById.mockResolvedValue({
      ...(await db.getStayById(1)),
      minimumBookingDays: 3,
      weeklyDiscountPercent: 10,
    });
    db.getMatchOfferById.mockResolvedValue({
      id: 1,
      requestId: 1,
      hostId: 2,
      listingId: 1,
      listingType: "stay",
      offeredPrice: "10000",
      status: "pending",
    });
    db.getMatchRequestById.mockResolvedValue({
      id: 1,
      clientId: 1,
      type: "stay",
      status: "open",
      checkIn: "2026-12-01",
      checkOut: "2026-12-08",
    });
    db.getMatchOffersByRequestId.mockResolvedValue([]);
    await caller().affixMatch.acceptOffer({ offerId: 1 });
    expect(db.insertBooking).toHaveBeenCalledWith(
      expect.objectContaining({
        basePrice: "63000",
        platformMarkup: "6300",
        totalPrice: "78750",
      })
    );
  });
});

describe("private account data access", () => {
  it("limits orders and order items to their owner or an admin", async () => {
    db.getOrderById.mockResolvedValue({ id: 1, clientId: 1 });
    db.getOrderItems.mockResolvedValue([]);
    await expect(caller("user", 3).orders.getById({ id: 1 })).rejects.toThrow();
    await expect(
      caller("user", 3).orders.getItems({ orderId: 1 })
    ).rejects.toThrow();
    expect(db.getOrderItems).not.toHaveBeenCalled();
    expect(await caller().orders.getById({ id: 1 })).toEqual({
      id: 1,
      clientId: 1,
    });
    expect(await caller("admin", 3).orders.getItems({ orderId: 1 })).toEqual(
      []
    );
    await expect(
      appRouter
        .createCaller({ user: null } as TrpcContext)
        .orders.getItems({ orderId: 1 })
    ).rejects.toThrow();
  });
  it("limits host calendar prices and guest profiles to their own bookings/listings", async () => {
    await expect(
      caller("host", 3).stays.getPriceOverridesMonth({
        stayId: 1,
        year: 2026,
        month: 12,
      })
    ).rejects.toThrow();
    expect(db.getPriceOverridesForMonth).not.toHaveBeenCalled();
    db.getHostBookings.mockResolvedValue([{ clientId: 1 }]);
    await expect(
      caller("host", 2).bookings.getClientDetails({ clientId: 3 })
    ).rejects.toThrow();
    expect(db.getClientProfile).not.toHaveBeenCalled();
    await caller("host", 2).bookings.getClientDetails({ clientId: 1 });
    expect(db.getClientProfile).toHaveBeenCalledWith(1);
  });
});

describe("booking availability protection", () => {
  it("rejects a booking when the listing already has an overlapping booking or blocked date", async () => {
    db.isListingAvailableForDates.mockResolvedValue(false);
    await expect(
      caller().bookings.createStayRequest({
        stayId: 1,
        startDate: "2026-12-01",
        endDate: "2026-12-03",
        numberOfGuests: 1,
      })
    ).rejects.toThrow("unavailable for the selected dates");
    expect(db.insertBooking).not.toHaveBeenCalled();
  });
});

it("never exposes password hashes from the current account API", async () => {
  const api = appRouter.createCaller({
    user: { id: 1, role: "user", passwordHash: "private" },
  } as TrpcContext);
  expect(await api.auth.me()).not.toHaveProperty("passwordHash");
});
