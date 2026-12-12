import { describe, it, expect } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

type AuthenticatedUser = NonNullable<TrpcContext["user"]>;

function createAuthContext(userId: number = 1): { ctx: TrpcContext } {
  const user: AuthenticatedUser = {
    id: userId,
    openId: `user-${userId}`,
    email: `user${userId}@example.com`,
    name: `User ${userId}`,
    loginMethod: "manus",
    role: "user",
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };

  const ctx: TrpcContext = {
    user,
    req: {
      protocol: "https",
      headers: {},
    } as TrpcContext["req"],
    res: {
      clearCookie: () => {},
    } as TrpcContext["res"],
  };

  return { ctx };
}

describe("Booking Functionality", () => {
  describe("Stays Bookings", () => {
    it("should search for stays with filters", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const result = await caller.stays.search({
        location: "",
        minPrice: 0,
        maxPrice: 1000,
        maxGuests: 0,
      });

      expect(Array.isArray(result)).toBe(true);
    });

    it("should filter stays by price range", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const result = await caller.stays.search({
        location: "",
        minPrice: 100,
        maxPrice: 500,
        maxGuests: 0,
      });

      expect(Array.isArray(result)).toBe(true);
      if (result.length > 0) {
        result.forEach((stay) => {
          expect(stay.pricePerNight).toBeGreaterThanOrEqual(100);
          expect(stay.pricePerNight).toBeLessThanOrEqual(500);
        });
      }
    });

    it("should filter stays by location", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const result = await caller.stays.search({
        location: "Nairobi",
        minPrice: 0,
        maxPrice: 1000,
        maxGuests: 0,
      });

      expect(Array.isArray(result)).toBe(true);
    });
  });

  describe("Rides Bookings", () => {
    it("should search for rides with filters", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const result = await caller.rides.search({
        make: "",
        model: "",
        minPrice: 0,
        maxPrice: 500,
      });

      expect(Array.isArray(result)).toBe(true);
    });

    it("should filter rides by price range", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const result = await caller.rides.search({
        make: "",
        model: "",
        minPrice: 50,
        maxPrice: 200,
      });

      expect(Array.isArray(result)).toBe(true);
      if (result.length > 0) {
        result.forEach((ride) => {
          expect(ride.pricePerDay).toBeGreaterThanOrEqual(50);
          expect(ride.pricePerDay).toBeLessThanOrEqual(200);
        });
      }
    });

    it("should filter rides by make", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const result = await caller.rides.search({
        make: "BMW",
        model: "",
        minPrice: 0,
        maxPrice: 500,
      });

      expect(Array.isArray(result)).toBe(true);
    });
  });
});

describe("Cart Functionality", () => {
  describe("Apparel Cart", () => {
    it("should search for apparel products", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const result = await caller.apparel.search({
        category: "",
        minPrice: 0,
        maxPrice: 500,
      });

      expect(Array.isArray(result)).toBe(true);
    });

    it("should filter apparel by category", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const result = await caller.apparel.search({
        category: "Shirts",
        minPrice: 0,
        maxPrice: 500,
      });

      expect(Array.isArray(result)).toBe(true);
    });

    it("should filter apparel by price range", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const result = await caller.apparel.search({
        category: "",
        minPrice: 20,
        maxPrice: 100,
      });

      expect(Array.isArray(result)).toBe(true);
      if (result.length > 0) {
        result.forEach((product) => {
          const price = parseFloat(product.price.toString());
          expect(price).toBeGreaterThanOrEqual(20);
          expect(price).toBeLessThanOrEqual(100);
        });
      }
    });

    it("should get apparel categories", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const result = await caller.apparel.getCategories();

      expect(Array.isArray(result)).toBe(true);
    });
  });
});

describe("Authentication", () => {
  it("should get current user info", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);

    const result = await caller.auth.me();

    expect(result).toBeDefined();
    expect(result?.id).toBe(1);
    expect(result?.email).toBe("user1@example.com");
  });

  it("should verify auth router exists", async () => {
    const { ctx } = createAuthContext();
    const caller = appRouter.createCaller(ctx);

    expect(caller.auth).toBeDefined();
    expect(caller.auth.me).toBeDefined();
    expect(caller.auth.logout).toBeDefined();
  });
});
