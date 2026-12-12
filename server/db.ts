import { hostBooking, storedBookingHostPayout } from "../shared/bookingPricing";
import {
  eq,
  and,
  or,
  ne,
  gte,
  lte,
  like,
  desc,
  sql,
  getTableColumns,
} from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  InsertUser,
  users,
  stays,
  rides,
  apparelProducts,
  bookings,
  orders,
  orderItems,
  escrowTransactions,
  hostProfiles,
  notifications,
  reviews,
  calendarSyncs,
  stayAvailability,
  stayPriceOverrides,
  withdrawalRequests,
  companyExpenses,
  referrals,
  referralCommissions,
  referralCampaignSettings,
  referralMilestones,
  userMilestones,
  referralPayouts,
  userDevices,
  messages,
  reports,
  matchRequests,
  matchOffers,
  apparelCollections,
  setComponents,
  savedCards,
  bookingInvoices,
  onboardingReminders,
  paymentTransactions,
  accountInvites,
} from "../drizzle/schema";
import { inArray } from "drizzle-orm";
import {
  type ScoredListing,
  scoreListing,
  rankAndRotate,
  needsImpressionTouch,
  stayCompleteness,
  rideCompleteness,
  apparelCompleteness,
  stayIsPublishReady,
  rideIsPublishReady,
} from "./lib/ranking";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _db: any = null;

const JSON_COLS = [
  "photos",
  "sizes",
  "colors",
  "amenities",
  "features",
  "deliveryOptions",
  "pickupPoints",
];

// MySQL2 returns JSON columns as raw strings — parse them back to arrays/objects
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function pj(row: any): any {
  if (!row) return row;
  const out = { ...row };
  for (const col of JSON_COLS) {
    if (typeof out[col] === "string") {
      try {
        out[col] = JSON.parse(out[col]);
      } catch {
        /* leave as-is */
      }
    }
  }
  return out;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function pja(rows: any[]): any[] {
  return rows.map(pj);
}

async function runStartupMigrations(db: ReturnType<typeof drizzle>) {
  try {
    await db.execute(
      "ALTER TABLE `setComponents` MODIFY COLUMN `childProductId` INT NULL" as any
    );
  } catch {}
  try {
    await db.execute(
      "ALTER TABLE `setComponents` ADD COLUMN `customName` VARCHAR(255) NULL AFTER `childProductId`" as any
    );
  } catch {}
  try {
    await db.execute(
      "ALTER TABLE `match_offers` ADD COLUMN `offerExpiresAt` TIMESTAMP NULL" as any
    );
  } catch {}
  try {
    await db.execute(
      "ALTER TABLE `match_requests` ADD COLUMN `matchedCount` INT NULL DEFAULT 0" as any
    );
  } catch {}
  // setComponents inline product fields
  try {
    await db.execute(
      "ALTER TABLE `setComponents` ADD COLUMN `description` TEXT NULL" as any
    );
  } catch {}
  try {
    await db.execute(
      "ALTER TABLE `setComponents` ADD COLUMN `category` VARCHAR(100) NULL" as any
    );
  } catch {}
  try {
    await db.execute(
      "ALTER TABLE `setComponents` ADD COLUMN `gender` VARCHAR(20) NULL" as any
    );
  } catch {}
  try {
    await db.execute(
      "ALTER TABLE `setComponents` ADD COLUMN `price` DECIMAL(10,2) NULL" as any
    );
  } catch {}
  try {
    await db.execute(
      "ALTER TABLE `setComponents` ADD COLUMN `compareAtPrice` DECIMAL(10,2) NULL" as any
    );
  } catch {}
  try {
    await db.execute(
      "ALTER TABLE `setComponents` ADD COLUMN `discountPercent` DECIMAL(5,2) NULL" as any
    );
  } catch {}
  try {
    await db.execute(
      "ALTER TABLE `setComponents` ADD COLUMN `productionCost` DECIMAL(10,2) NULL" as any
    );
  } catch {}
  try {
    await db.execute(
      "ALTER TABLE `setComponents` ADD COLUMN `sizesJson` JSON NULL" as any
    );
  } catch {}
  try {
    await db.execute(
      "ALTER TABLE `setComponents` ADD COLUMN `colorsJson` JSON NULL" as any
    );
  } catch {}
  try {
    await db.execute(
      "ALTER TABLE `setComponents` ADD COLUMN `sortOrder` INT NULL DEFAULT 0" as any
    );
  } catch {}
  // Listing ranking signals — power the weighted-random listing algorithm (see server/lib/ranking.ts)
  try {
    await db.execute(
      "ALTER TABLE `stays` ADD COLUMN `viewCount` INT NOT NULL DEFAULT 0" as any
    );
  } catch {}
  try {
    await db.execute(
      "ALTER TABLE `stays` ADD COLUMN `lastImpressionAt` TIMESTAMP NULL" as any
    );
  } catch {}
  try {
    await db.execute(
      "ALTER TABLE `rides` ADD COLUMN `viewCount` INT NOT NULL DEFAULT 0" as any
    );
  } catch {}
  try {
    await db.execute(
      "ALTER TABLE `rides` ADD COLUMN `lastImpressionAt` TIMESTAMP NULL" as any
    );
  } catch {}
  try {
    await db.execute(
      "ALTER TABLE `apparelProducts` ADD COLUMN `viewCount` INT NOT NULL DEFAULT 0" as any
    );
  } catch {}
  try {
    await db.execute(
      "ALTER TABLE `apparelProducts` ADD COLUMN `lastImpressionAt` TIMESTAMP NULL" as any
    );
  } catch {}
}

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
      runStartupMigrations(_db).catch(() => {});
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db
    .select()
    .from(users)
    .where(eq(users.openId, openId))
    .limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function getUserById(id: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getUserByEmail(email: string) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(users)
    .where(eq(users.email, email.toLowerCase()))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createUser(data: {
  name: string;
  email: string;
  passwordHash: string;
  phone?: string;
  role?: "user" | "host" | "admin";
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(users).values({
    name: data.name,
    email: data.email.toLowerCase(),
    passwordHash: data.passwordHash,
    phone: data.phone ?? null,
    role: data.role ?? "user",
    loginMethod: "email",
    lastSignedIn: new Date(),
  });
  return (result as any).insertId as number;
}

// LISTING RANKING — weighted-random ordering shared by stays, rides & wears.
// See server/lib/ranking.ts for the scoring/shuffle/rotation pipeline itself;
// the helpers below just gather each vertical's performance metrics and feed
// them in. Candidates are capped so a single request can't fetch the entire
// table — generous enough for any realistic listing volume on this platform.
const RANKING_CANDIDATE_CAP = 300;

async function touchListingImpressions(
  db: NonNullable<Awaited<ReturnType<typeof getDb>>>,
  table: typeof stays | typeof rides | typeof apparelProducts,
  items: Array<{ id: number; lastImpressionAt: Date | string | null }>
) {
  const staleIds = items
    .filter(item => needsImpressionTouch(item.lastImpressionAt))
    .map(item => item.id);
  if (staleIds.length === 0) return;
  await db
    .update(table)
    .set({ lastImpressionAt: new Date() })
    .where(inArray((table as any).id, staleIds));
}

function maxOf(values: number[]): number {
  return values.reduce((max, v) => (v > max ? v : max), 0);
}

async function rankStays(
  db: NonNullable<Awaited<ReturnType<typeof getDb>>>,
  rows: any[]
): Promise<any[]> {
  if (rows.length <= 1) return rows;
  const ids = rows.map(s => s.id);
  const hostIds = Array.from(new Set(rows.map(s => s.hostId)));
  const notDeclined = and(
    ne(bookings.status, "cancelled"),
    ne(bookings.status, "host_declined")
  )!;

  const [bookingRows, reviewRows, hostStatRows] = await Promise.all([
    db
      .select({ stayId: bookings.stayId, cnt: sql<number>`count(*)` })
      .from(bookings)
      .where(
        and(
          eq(bookings.type, "stay"),
          inArray(bookings.stayId, ids),
          notDeclined
        )
      )
      .groupBy(bookings.stayId),
    db
      .select({
        stayId: bookings.stayId,
        avgRating: sql<number>`avg(${reviews.rating})`,
        cnt: sql<number>`count(*)`,
      })
      .from(reviews)
      .innerJoin(bookings, eq(reviews.bookingId, bookings.id))
      .where(and(eq(reviews.type, "stay"), inArray(bookings.stayId, ids)))
      .groupBy(bookings.stayId),
    db
      .select({
        hostId: bookings.hostId,
        total: sql<number>`count(*)`,
        responded: sql<number>`sum(case when ${bookings.respondedAt} is not null then 1 else 0 end)`,
      })
      .from(bookings)
      .where(inArray(bookings.hostId, hostIds))
      .groupBy(bookings.hostId),
  ]);

  const bookingMap = new Map<number, number>(
    bookingRows.map((r: any) => [Number(r.stayId), Number(r.cnt)])
  );
  const reviewMap = new Map<number, { avg: number; count: number }>(
    reviewRows.map((r: any) => [
      Number(r.stayId),
      { avg: Number(r.avgRating), count: Number(r.cnt) },
    ])
  );
  const hostStatMap = new Map<number, { total: number; responded: number }>(
    hostStatRows.map((r: any) => [
      Number(r.hostId),
      { total: Number(r.total), responded: Number(r.responded) },
    ])
  );

  const maxBookingCount = maxOf(rows.map(s => bookingMap.get(s.id) ?? 0));
  const maxViewCount = maxOf(rows.map(s => s.viewCount ?? 0));

  const scored: ScoredListing<any>[] = rows.map(stay => {
    const review = reviewMap.get(stay.id) ?? null;
    const hostStat = hostStatMap.get(stay.hostId) ?? null;
    const responseRate =
      hostStat && hostStat.total > 0
        ? hostStat.responded / hostStat.total
        : null;
    const score = scoreListing(
      {
        bookingCount: bookingMap.get(stay.id) ?? 0,
        avgRating: review ? review.avg : null,
        reviewCount: review ? review.count : 0,
        viewCount: stay.viewCount ?? 0,
        responseRate,
        completeness: stayCompleteness(stay),
      },
      maxBookingCount,
      maxViewCount
    );
    return { item: stay, score, lastImpressionAt: stay.lastImpressionAt };
  });

  return rankAndRotate(scored);
}

async function rankRides(
  db: NonNullable<Awaited<ReturnType<typeof getDb>>>,
  rows: any[]
): Promise<any[]> {
  if (rows.length <= 1) return rows;
  const ids = rows.map(r => r.id);
  const hostIds = Array.from(new Set(rows.map(r => r.hostId)));
  const notDeclined = and(
    ne(bookings.status, "cancelled"),
    ne(bookings.status, "host_declined")
  )!;

  const [bookingRows, reviewRows, hostStatRows] = await Promise.all([
    db
      .select({ rideId: bookings.rideId, cnt: sql<number>`count(*)` })
      .from(bookings)
      .where(
        and(
          eq(bookings.type, "ride"),
          inArray(bookings.rideId, ids),
          notDeclined
        )
      )
      .groupBy(bookings.rideId),
    db
      .select({
        rideId: bookings.rideId,
        avgRating: sql<number>`avg(${reviews.rating})`,
        cnt: sql<number>`count(*)`,
      })
      .from(reviews)
      .innerJoin(bookings, eq(reviews.bookingId, bookings.id))
      .where(and(eq(reviews.type, "ride"), inArray(bookings.rideId, ids)))
      .groupBy(bookings.rideId),
    db
      .select({
        hostId: bookings.hostId,
        total: sql<number>`count(*)`,
        responded: sql<number>`sum(case when ${bookings.respondedAt} is not null then 1 else 0 end)`,
      })
      .from(bookings)
      .where(inArray(bookings.hostId, hostIds))
      .groupBy(bookings.hostId),
  ]);

  const bookingMap = new Map<number, number>(
    bookingRows.map((r: any) => [Number(r.rideId), Number(r.cnt)])
  );
  const reviewMap = new Map<number, { avg: number; count: number }>(
    reviewRows.map((r: any) => [
      Number(r.rideId),
      { avg: Number(r.avgRating), count: Number(r.cnt) },
    ])
  );
  const hostStatMap = new Map<number, { total: number; responded: number }>(
    hostStatRows.map((r: any) => [
      Number(r.hostId),
      { total: Number(r.total), responded: Number(r.responded) },
    ])
  );

  const maxBookingCount = maxOf(rows.map(r => bookingMap.get(r.id) ?? 0));
  const maxViewCount = maxOf(rows.map(r => r.viewCount ?? 0));

  const scored: ScoredListing<any>[] = rows.map(ride => {
    const review = reviewMap.get(ride.id) ?? null;
    const hostStat = hostStatMap.get(ride.hostId) ?? null;
    const responseRate =
      hostStat && hostStat.total > 0
        ? hostStat.responded / hostStat.total
        : null;
    const score = scoreListing(
      {
        bookingCount: bookingMap.get(ride.id) ?? 0,
        avgRating: review ? review.avg : null,
        reviewCount: review ? review.count : 0,
        viewCount: ride.viewCount ?? 0,
        responseRate,
        completeness: rideCompleteness(ride),
      },
      maxBookingCount,
      maxViewCount
    );
    return { item: ride, score, lastImpressionAt: ride.lastImpressionAt };
  });

  return rankAndRotate(scored);
}

async function rankApparelProducts(
  db: NonNullable<Awaited<ReturnType<typeof getDb>>>,
  rows: any[]
): Promise<any[]> {
  if (rows.length <= 1) return rows;
  const ids = rows.map(p => p.id);

  // Wears have no review system — purchased units stand in for "bookings",
  // and review/response signals fall back to the neutral midpoint in scoreListing.
  const purchaseRows = await db
    .select({
      productId: orderItems.productId,
      qty: sql<number>`sum(${orderItems.quantity})`,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .where(
      and(inArray(orderItems.productId, ids), ne(orders.status, "cancelled"))
    )
    .groupBy(orderItems.productId);

  const purchaseMap = new Map<number, number>(
    purchaseRows.map((r: any) => [Number(r.productId), Number(r.qty)])
  );
  const maxBookingCount = maxOf(rows.map(p => purchaseMap.get(p.id) ?? 0));
  const maxViewCount = maxOf(rows.map(p => p.viewCount ?? 0));

  const scored: ScoredListing<any>[] = rows.map(product => {
    const score = scoreListing(
      {
        bookingCount: purchaseMap.get(product.id) ?? 0,
        avgRating: null,
        reviewCount: 0,
        viewCount: product.viewCount ?? 0,
        responseRate: null,
        completeness: apparelCompleteness(product),
      },
      maxBookingCount,
      maxViewCount
    );
    return { item: product, score, lastImpressionAt: product.lastImpressionAt };
  });

  return rankAndRotate(scored);
}

// STAYS QUERIES
export async function getStayById(id: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(stays).where(eq(stays.id, id)).limit(1);
  if (result.length === 0) return undefined;
  db.update(stays)
    .set({ viewCount: sql`${stays.viewCount} + 1` })
    .where(eq(stays.id, id))
    .catch(() => {});
  return pj(result[0]);
}

/** Publish every fully completed draft. Safe to run repeatedly at startup and after edits. */
export async function activateCompleteDraftListings() {
  const db = await getDb();
  if (!db) return { stays: 0, rides: 0, wear: 0 };
  const [rawDraftStays, rawDraftRides, rawDraftWear] = await Promise.all([
    db.select().from(stays).where(eq(stays.status, "draft")),
    db.select().from(rides).where(eq(rides.status, "draft")),
    db.select().from(apparelProducts).where(eq(apparelProducts.status, "draft")),
  ]);
  const draftStays = pja(rawDraftStays);
  const draftRides = pja(rawDraftRides);
  const draftWear = pja(rawDraftWear);
  const completeStays = draftStays.filter((row: any) => stayIsPublishReady(row)).map((row: any) => row.id);
  const completeRides = draftRides.filter((row: any) => rideIsPublishReady(row)).map((row: any) => row.id);
  const completeWear = draftWear.filter((row: any) => apparelCompleteness(row) === 1).map((row: any) => row.id);
  await Promise.all([
    completeStays.length ? db.update(stays).set({ status: "active" }).where(inArray(stays.id, completeStays)) : Promise.resolve(),
    completeRides.length ? db.update(rides).set({ status: "active" }).where(inArray(rides.id, completeRides)) : Promise.resolve(),
    completeWear.length ? db.update(apparelProducts).set({ status: "active" }).where(inArray(apparelProducts.id, completeWear)) : Promise.resolve(),
  ]);
  return { stays: completeStays.length, rides: completeRides.length, wear: completeWear.length };
}

export async function getActiveStays(limit = 20, offset = 0) {
  const db = await getDb();
  if (!db) return [];

  const candidates = pja(
    await db
      .select()
      .from(stays)
      .where(eq(stays.status, "active"))
      .orderBy(desc(stays.createdAt))
      .limit(RANKING_CANDIDATE_CAP)
  );

  const ranked = await rankStays(db, candidates);
  const page = ranked.slice(offset, offset + limit);
  touchListingImpressions(db, stays, page).catch(() => {});
  return page;
}

export async function searchStays(filters: {
  location?: string;
  minPrice?: number;
  maxPrice?: number;
  maxGuests?: number;
  bedrooms?: number;
  limit?: number;
  offset?: number;
}) {
  const db = await getDb();
  if (!db) return [];

  const conditions = [eq(stays.status, "active")];

  if (filters.location) {
    conditions.push(like(stays.location, `%${filters.location}%`));
  }

  if (filters.minPrice !== undefined) {
    conditions.push(
      gte(
        sql`ROUND(${stays.pricePerNight} * 1.15, 2) + ${stays.platformMarkup}`,
        String(filters.minPrice)
      )
    );
  }

  if (filters.maxPrice !== undefined) {
    conditions.push(
      lte(
        sql`ROUND(${stays.pricePerNight} * 1.15, 2) + ${stays.platformMarkup}`,
        String(filters.maxPrice)
      )
    );
  }

  if (filters.maxGuests !== undefined) {
    conditions.push(gte(stays.maxGuests, filters.maxGuests));
  }

  if (filters.bedrooms !== undefined) {
    conditions.push(eq(stays.bedrooms, filters.bedrooms));
  }

  const candidates = pja(
    await db
      .select()
      .from(stays)
      .where(and(...conditions))
      .orderBy(desc(stays.createdAt))
      .limit(RANKING_CANDIDATE_CAP)
  );

  const ranked = await rankStays(db, candidates);
  const offset = filters.offset || 0;
  const page = ranked.slice(offset, offset + (filters.limit || 20));
  touchListingImpressions(db, stays, page).catch(() => {});
  return page;
}

export async function getHostStays(hostId: number) {
  const db = await getDb();
  if (!db) return [];

  return pja(await db.select().from(stays).where(eq(stays.hostId, hostId)));
}

// RIDES QUERIES
export async function getRideById(id: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db.select().from(rides).where(eq(rides.id, id)).limit(1);
  if (result.length === 0) return undefined;
  db.update(rides)
    .set({ viewCount: sql`${rides.viewCount} + 1` })
    .where(eq(rides.id, id))
    .catch(() => {});
  return pj(result[0]);
}

export async function getActiveRides(limit = 20, offset = 0) {
  const db = await getDb();
  if (!db) return [];

  const candidates = pja(
    await db
      .select()
      .from(rides)
      .where(eq(rides.status, "active"))
      .orderBy(desc(rides.createdAt))
      .limit(RANKING_CANDIDATE_CAP)
  );

  const ranked = await rankRides(db, candidates);
  const page = ranked.slice(offset, offset + limit);
  touchListingImpressions(db, rides, page).catch(() => {});
  return page;
}

export async function searchRides(filters: {
  make?: string;
  model?: string;
  minPrice?: number;
  maxPrice?: number;
  limit?: number;
  offset?: number;
}) {
  const db = await getDb();
  if (!db) return [];

  const conditions = [eq(rides.status, "active")];

  if (filters.make) {
    conditions.push(like(rides.make, `%${filters.make}%`));
  }

  if (filters.model) {
    conditions.push(like(rides.model, `%${filters.model}%`));
  }

  if (filters.minPrice !== undefined) {
    conditions.push(
      gte(
        sql`ROUND(${rides.pricePerDay} * 1.15, 2) + ${rides.platformMarkup}`,
        String(filters.minPrice)
      )
    );
  }

  if (filters.maxPrice !== undefined) {
    conditions.push(
      lte(
        sql`ROUND(${rides.pricePerDay} * 1.15, 2) + ${rides.platformMarkup}`,
        String(filters.maxPrice)
      )
    );
  }

  const candidates = pja(
    await db
      .select()
      .from(rides)
      .where(and(...conditions))
      .orderBy(desc(rides.createdAt))
      .limit(RANKING_CANDIDATE_CAP)
  );

  const ranked = await rankRides(db, candidates);
  const offset = filters.offset || 0;
  const page = ranked.slice(offset, offset + (filters.limit || 20));
  touchListingImpressions(db, rides, page).catch(() => {});
  return page;
}

export async function getHostRides(hostId: number) {
  const db = await getDb();
  if (!db) return [];

  return pja(await db.select().from(rides).where(eq(rides.hostId, hostId)));
}

// APPAREL QUERIES
export async function getApparelProductById(id: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(apparelProducts)
    .where(eq(apparelProducts.id, id))
    .limit(1);
  if (result.length === 0) return undefined;
  db.update(apparelProducts)
    .set({ viewCount: sql`${apparelProducts.viewCount} + 1` })
    .where(eq(apparelProducts.id, id))
    .catch(() => {});
  return pj(result[0]);
}

export async function getActiveApparelProducts(limit = 20, offset = 0) {
  const db = await getDb();
  if (!db) return [];

  const candidates = pja(
    await db
      .select()
      .from(apparelProducts)
      .where(eq(apparelProducts.status, "active"))
      .orderBy(desc(apparelProducts.createdAt))
      .limit(RANKING_CANDIDATE_CAP)
  );

  const ranked = await rankApparelProducts(db, candidates);
  const page = ranked.slice(offset, offset + limit);
  touchListingImpressions(db, apparelProducts, page).catch(() => {});
  return page;
}

export async function searchApparelProducts(filters: {
  category?: string;
  gender?: "male" | "female" | "kids" | "unisex";
  minPrice?: number;
  maxPrice?: number;
  limit?: number;
  offset?: number;
}) {
  const db = await getDb();
  if (!db) return [];

  const conditions = [eq(apparelProducts.status, "active")];

  if (filters.category) {
    // A set's own category may differ from its components' categories (e.g. a "Hoodie +
    // Joggers" set is filed under "Outerwear" but contains a "Bottoms" piece) — so picking
    // a category should also surface any set that has a matching component, not just
    // products filed directly under that category.
    const setIdRows = await db
      .selectDistinct({ id: setComponents.setProductId })
      .from(setComponents)
      .where(eq(setComponents.category, filters.category));
    const setIds = setIdRows.map((r: any) => r.id);

    conditions.push(
      setIds.length > 0
        ? or(
            eq(apparelProducts.category, filters.category),
            inArray(apparelProducts.id, setIds)
          )!
        : eq(apparelProducts.category, filters.category)
    );
  }

  if (filters.gender) {
    if (filters.gender === "male" || filters.gender === "female") {
      conditions.push(
        or(
          eq(apparelProducts.gender, filters.gender),
          eq(apparelProducts.gender, "unisex")
        )!
      );
    } else {
      conditions.push(eq(apparelProducts.gender, filters.gender));
    }
  }

  if (filters.minPrice !== undefined) {
    conditions.push(gte(apparelProducts.price, String(filters.minPrice)));
  }

  if (filters.maxPrice !== undefined) {
    conditions.push(lte(apparelProducts.price, String(filters.maxPrice)));
  }

  const candidates = pja(
    await db
      .select()
      .from(apparelProducts)
      .where(and(...conditions))
      .orderBy(desc(apparelProducts.createdAt))
      .limit(RANKING_CANDIDATE_CAP)
  );

  const ranked = await rankApparelProducts(db, candidates);
  const offset = filters.offset || 0;
  const page = ranked.slice(offset, offset + (filters.limit || 20));
  touchListingImpressions(db, apparelProducts, page).catch(() => {});
  return page;
}

export async function getVendorApparelProducts(vendorId: number) {
  const db = await getDb();
  if (!db) return [];

  return pja(
    await db
      .select()
      .from(apparelProducts)
      .where(eq(apparelProducts.vendorId, vendorId))
  );
}

// Categories shoppers can filter by — pulled from active standalone/set products AND from
// the inline components inside active sets (a set's components can carry their own category,
// e.g. a "Hoodie + Joggers" set contributes both "Hoodies" and "Bottoms"). Only categories
// that actually have something active behind them are returned — no empty filter options.
export async function getApparelCategories() {
  const db = await getDb();
  if (!db) return [];

  const [productRows, componentRows] = await Promise.all([
    db
      .selectDistinct({ category: apparelProducts.category })
      .from(apparelProducts)
      .where(eq(apparelProducts.status, "active")),
    db
      .selectDistinct({ category: setComponents.category })
      .from(setComponents)
      .innerJoin(
        apparelProducts,
        eq(setComponents.setProductId, apparelProducts.id)
      )
      .where(eq(apparelProducts.status, "active")),
  ]);

  const merged = new Set<string>();
  for (const r of productRows) if (r.category) merged.add(r.category);
  for (const r of componentRows) if (r.category) merged.add(r.category);

  return Array.from(merged);
}

// BOOKINGS QUERIES
export async function getBookingById(id: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(bookings)
    .where(eq(bookings.id, id))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getBookingByOfferContext(
  clientId: number,
  hostId: number,
  listingId: number,
  listingType: "stay" | "ride"
) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select({ id: bookings.id, status: bookings.status })
    .from(bookings)
    .where(
      and(
        eq(bookings.clientId, clientId),
        eq(bookings.hostId, hostId),
        listingType === "stay"
          ? eq(bookings.stayId, listingId)
          : eq(bookings.rideId, listingId)
      )
    )
    .orderBy(desc(bookings.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

export async function getClientBookings(clientId: number) {
  const db = await getDb();
  if (!db) return [];

  return db
    .select()
    .from(bookings)
    .where(eq(bookings.clientId, clientId))
    .orderBy(desc(bookings.createdAt));
}

export async function getHostBookings(hostId: number) {
  const db = await getDb();
  if (!db) return [];

  return db
    .select({
      ...getTableColumns(bookings),
      // Calculate at the database so TIMESTAMP timezone conversion and an
      // incorrectly-set device clock cannot shorten the host's 24-hour window.
      approvalRemainingMs: sql<number>`GREATEST(0, TIMESTAMPDIFF(MICROSECOND, CURRENT_TIMESTAMP(3), DATE_ADD(${bookings.createdAt}, INTERVAL 24 HOUR)) / 1000)`,
    })
    .from(bookings)
    .where(eq(bookings.hostId, hostId))
    .orderBy(desc(bookings.createdAt));
}

// ORDERS QUERIES
export async function getOrderById(id: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getClientOrders(clientId: number) {
  const db = await getDb();
  if (!db) return [];

  return db
    .select()
    .from(orders)
    .where(eq(orders.clientId, clientId))
    .orderBy(desc(orders.createdAt));
}

export async function getOrderItems(
  orderId: number
): Promise<Array<typeof orderItems.$inferSelect>> {
  const db = await getDb();
  if (!db) return [];

  return db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
}

// HOST PROFILE QUERIES
export async function getHostProfile(userId: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(hostProfiles)
    .where(eq(hostProfiles.userId, userId))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

// NOTIFICATIONS QUERIES
export async function getUserNotifications(userId: number, limit = 20) {
  const db = await getDb();
  if (!db) return [];

  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
}

// REVIEWS QUERIES
export async function getBookingReview(bookingId: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(reviews)
    .where(eq(reviews.bookingId, bookingId))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getHostReviews(hostId: number) {
  const db = await getDb();
  if (!db) return [];

  return db
    .select()
    .from(reviews)
    .where(eq(reviews.hostId, hostId))
    .orderBy(desc(reviews.createdAt));
}

// ESCROW QUERIES
export async function getEscrowTransaction(id: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(escrowTransactions)
    .where(eq(escrowTransactions.id, id))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getBookingEscrow(bookingId: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(escrowTransactions)
    .where(eq(escrowTransactions.bookingId, bookingId))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getOrderEscrow(orderId: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(escrowTransactions)
    .where(eq(escrowTransactions.orderId, orderId))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

// PAYMENT TRANSACTION LEDGER — idempotency guard for additive PesaPal balance crediting
export async function hasPaymentTransaction(trackingId: string) {
  const db = await getDb();
  if (!db) return false;
  const result = await db
    .select({ id: paymentTransactions.id })
    .from(paymentTransactions)
    .where(eq(paymentTransactions.trackingId, trackingId))
    .limit(1);
  return result.length > 0;
}

export async function recordPaymentTransaction(
  data: typeof paymentTransactions.$inferInsert
) {
  const db = await getDb();
  if (!db) return;
  await db.insert(paymentTransactions).values(data);
}

export async function syncInvoicePayment(
  subjectType: "booking" | "order" | "manual_booking",
  subjectId: number,
  status: string,
  amountPaid: number
) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(bookingInvoices)
    .set({ status, amountPaid: String(amountPaid) })
    .where(
      subjectType === "booking"
        ? eq(bookingInvoices.bookingId, subjectId)
        : subjectType === "order"
          ? eq(bookingInvoices.orderId, subjectId)
          : eq(bookingInvoices.manualBookingId, subjectId)
    );
}

export async function updateOrderPayment(
  id: number,
  data: { status: string; paymentStatus: string; amountPaid: number }
) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(orders)
    .set({
      status: data.status as any,
      paymentStatus: data.paymentStatus,
      amountPaid: String(data.amountPaid),
    })
    .where(eq(orders.id, id));
}

// ─── INSERT / MUTATION FUNCTIONS ────────────────────────────────────────────

export async function insertStay(data: typeof stays.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(stays).values(data);
  if (data.status === "draft") await activateCompleteDraftListings();
  return (result as any).insertId as number;
}

export async function insertRide(data: typeof rides.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(rides).values(data);
  if (data.status === "draft") await activateCompleteDraftListings();
  return (result as any).insertId as number;
}

export async function insertApparelProduct(
  data: typeof apparelProducts.$inferInsert
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(apparelProducts).values(data);
  if (data.status === "draft") await activateCompleteDraftListings();
  return (result as any).insertId as number;
}

export async function getClientProfile(clientId: number) {
  const db = await getDb();
  if (!db) return null;
  const userRows = await db
    .select()
    .from(users)
    .where(eq(users.id, clientId))
    .limit(1);
  const user = userRows[0];
  if (!user) return null;
  const allBookings: Array<typeof bookings.$inferSelect> = await db
    .select()
    .from(bookings)
    .where(eq(bookings.clientId, clientId));
  const completedBookings = allBookings.filter(
    b =>
      b.status === "completed" ||
      b.status === "confirmed" ||
      b.status === "checked_in"
  );
  const clientReviews: Array<typeof reviews.$inferSelect> = await db
    .select()
    .from(reviews)
    .where(eq(reviews.clientId, clientId));
  const avgRating =
    clientReviews.length > 0
      ? clientReviews.reduce((sum, r) => sum + r.rating, 0) /
        clientReviews.length
      : null;
  const sortedReviews = [...clientReviews].sort(
    (a, b) =>
      new Date(b.createdAt as any).getTime() -
      new Date(a.createdAt as any).getTime()
  );
  return {
    id: user.id,
    name: user.name ?? "",
    email: user.email ?? "",
    phone: user.phone ?? null,
    profileImage: user.profileImage ?? null,
    bio: user.bio ?? null,
    memberSince: user.createdAt,
    totalBookings: allBookings.length,
    completedBookings: completedBookings.length,
    avgRating,
    reviewCount: clientReviews.length,
    recentReviews: sortedReviews.slice(0, 3).map(r => ({
      rating: r.rating,
      comment: r.comment ?? null,
      createdAt: r.createdAt,
    })),
  };
}

export async function getHostResponseStats(hostId: number) {
  const db = await getDb();
  if (!db) return { avgResponseMinutes: null, totalResponded: 0 };
  const responded: Array<typeof bookings.$inferSelect> = await db
    .select()
    .from(bookings)
    .where(
      and(eq(bookings.hostId, hostId), sql`${bookings.respondedAt} IS NOT NULL`)
    );
  if (responded.length === 0)
    return { avgResponseMinutes: null, totalResponded: 0 };
  const totalMinutes = responded.reduce((sum, b) => {
    const created = new Date(b.createdAt as any).getTime();
    const responded_ = new Date((b as any).respondedAt as any).getTime();
    return sum + (responded_ - created) / 60000;
  }, 0);
  return {
    avgResponseMinutes: Math.round(totalMinutes / responded.length),
    totalResponded: responded.length,
  };
}

export async function insertBooking(data: typeof bookings.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(bookings).values(data);
  return (result as any).insertId as number;
}

export async function updateBookingStatus(
  id: number,
  status: (typeof bookings.$inferSelect)["status"],
  extra?: Partial<typeof bookings.$inferSelect>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(bookings)
    .set({ status, ...(extra as any) })
    .where(eq(bookings.id, id));
}

export async function insertOrder(data: typeof orders.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(orders).values(data);
  return (result as any).insertId as number;
}

export async function insertOrderItem(data: typeof orderItems.$inferInsert) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(orderItems).values(data);
  return (result as any).insertId as number;
}

export async function updateOrderStatus(
  id: number,
  status: (typeof orders.$inferSelect)["status"]
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(orders).set({ status }).where(eq(orders.id, id));
}

export async function updateOrderTracking(id: number, trackingNumber: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(orders).set({ trackingNumber }).where(eq(orders.id, id));
}

export async function updateOrderShipping(
  id: number,
  data: {
    shippingAddress?: string;
    shippingMethod?: string;
    shippingCost?: number;
    total?: number;
  }
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(orders)
    .set(data as any)
    .where(eq(orders.id, id));
}

// ─── Calendar Sync ────────────────────────────────────────────────────────────

export async function getCalendarSyncs(stayId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(calendarSyncs)
    .where(eq(calendarSyncs.stayId, stayId));
}

export async function addCalendarSync(
  stayId: number,
  platform: string,
  icalUrl: string
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db
    .insert(calendarSyncs)
    .values({ stayId, platform, icalUrl });
  return (result as any).insertId as number;
}

export async function removeCalendarSync(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(calendarSyncs).where(eq(calendarSyncs.id, id));
}

export async function markCalendarSynced(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(calendarSyncs)
    .set({ lastSyncedAt: new Date() })
    .where(eq(calendarSyncs.id, id));
}

export async function setCalendarToken(stayId: number, token: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(stays)
    .set({ calendarToken: token } as any)
    .where(eq(stays.id, stayId));
}

export async function blockDatesForStay(stayId: number, dates: Date[]) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  for (const date of dates) {
    try {
      await db
        .insert(stayAvailability)
        .values({ stayId, date, isAvailable: false });
    } catch {
      await db
        .update(stayAvailability)
        .set({ isAvailable: false })
        .where(
          and(
            eq(stayAvailability.stayId, stayId),
            eq(stayAvailability.date, date)
          )
        );
    }
  }
}

export async function getConfirmedBookingsForStay(stayId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(bookings)
    .where(and(eq(bookings.stayId, stayId), eq(bookings.status, "confirmed")));
}

export async function updateStay(
  id: number,
  data: Partial<{
    title: string;
    description: string;
    location: string;
    pricePerNight: number;
    compareAtPrice: number | null;
    weeklyDiscountPercent: number | null;
    monthlyDiscountPercent: number | null;
    maxGuests: number;
    amenities: string[];
    photos: string[];
    status: "draft" | "active" | "inactive";
  }>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(stays)
    .set(data as any)
    .where(eq(stays.id, id));
}

export async function updateRide(
  id: number,
  data: Partial<{
    title: string;
    description: string;
    make: string;
    model: string;
    year: number;
    location: string;
    pricePerDay: string;
    compareAtPrice: string | null;
    weeklyDiscountPercent: string | null;
    monthlyDiscountPercent: string | null;
    withDriverAvailable: boolean;
    withDriverPrice: string | null;
    photos: string[];
    features: string[];
    status: "draft" | "active" | "inactive";
  }>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(rides)
    .set(data as any)
    .where(eq(rides.id, id));
}

export async function getAvailabilityForMonth(
  stayId: number,
  year: number,
  month: number
) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(stayAvailability)
    .where(
      and(
        eq(stayAvailability.stayId, stayId),
        sql`YEAR(${stayAvailability.date}) = ${year}`,
        sql`MONTH(${stayAvailability.date}) = ${month}`
      )
    );
}

export async function setDateAvailability(
  stayId: number,
  dateStr: string,
  isAvail: boolean
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const date = new Date(dateStr + "T12:00:00Z");
  try {
    await db
      .insert(stayAvailability)
      .values({ stayId, date, isAvailable: isAvail });
  } catch {
    await db
      .update(stayAvailability)
      .set({ isAvailable: isAvail })
      .where(
        and(
          eq(stayAvailability.stayId, stayId),
          eq(stayAvailability.date, date)
        )
      );
  }
}

export async function getPriceOverridesForMonth(
  stayId: number,
  year: number,
  month: number
) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(stayPriceOverrides)
    .where(
      and(
        eq(stayPriceOverrides.stayId, stayId),
        sql`YEAR(${stayPriceOverrides.date}) = ${year}`,
        sql`MONTH(${stayPriceOverrides.date}) = ${month}`
      )
    );
}

export async function setDatePriceOverride(
  stayId: number,
  dateStr: string,
  price: number | null
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const date = new Date(dateStr + "T12:00:00Z");
  if (price === null) {
    await db
      .delete(stayPriceOverrides)
      .where(
        and(
          eq(stayPriceOverrides.stayId, stayId),
          eq(stayPriceOverrides.date, date)
        )
      );
    return;
  }
  try {
    await db
      .insert(stayPriceOverrides)
      .values({ stayId, date, price: String(price) });
  } catch {
    await db
      .update(stayPriceOverrides)
      .set({ price: String(price) })
      .where(
        and(
          eq(stayPriceOverrides.stayId, stayId),
          eq(stayPriceOverrides.date, date)
        )
      );
  }
}

export async function insertNotification(
  data: typeof notifications.$inferInsert
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(notifications).values(data);
  return (result as any).insertId as number;
}

export async function updateUserProfile(
  id: number,
  data: Partial<{
    name: string;
    email: string;
    phone: string;
    bio: string;
    profileImage: string;
  }>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(users).set(data).where(eq(users.id, id));
}

export async function upsertHostProfile(
  userId: number,
  data: Partial<typeof hostProfiles.$inferInsert>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const existing = await db
    .select()
    .from(hostProfiles)
    .where(eq(hostProfiles.userId, userId))
    .limit(1);
  if (existing.length > 0) {
    await db
      .update(hostProfiles)
      .set(data as any)
      .where(eq(hostProfiles.userId, userId));
  } else {
    await db.insert(hostProfiles).values({ userId, ...data } as any);
  }
}

export async function upgradeUserToHost(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(users).set({ role: "host" }).where(eq(users.id, id));
  // Insert host profile if not exists
  const existing = await db
    .select()
    .from(hostProfiles)
    .where(eq(hostProfiles.userId, id))
    .limit(1);
  if (existing.length === 0) {
    await db.insert(hostProfiles).values({ userId: id });
  }
}

export async function getAllUsers() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(users).orderBy(desc(users.createdAt));
}

export async function getAllBookings(limit?: number) {
  const db = await getDb();
  if (!db) return [];
  const query = db.select().from(bookings).orderBy(desc(bookings.createdAt));
  if (limit) {
    return query.limit(limit);
  }
  return query;
}

export async function getAllOrders(limit?: number) {
  const db = await getDb();
  if (!db) return [];
  const query = db.select().from(orders).orderBy(desc(orders.createdAt));
  if (limit) {
    return query.limit(limit);
  }
  return query;
}

export async function getAllStays() {
  const db = await getDb();
  if (!db) return [];
  return pja(await db.select().from(stays).orderBy(desc(stays.createdAt)));
}

export async function getAllRides() {
  const db = await getDb();
  if (!db) return [];
  return pja(await db.select().from(rides).orderBy(desc(rides.createdAt)));
}

export async function updateStayStatus(
  id: number,
  status: "draft" | "active" | "inactive"
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(stays).set({ status }).where(eq(stays.id, id));
}

export async function updateRideStatus(
  id: number,
  status: "draft" | "active" | "inactive"
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(rides).set({ status }).where(eq(rides.id, id));
}

export async function updateApparelStatus(
  id: number,
  status: "draft" | "active" | "inactive"
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(apparelProducts)
    .set({ status })
    .where(eq(apparelProducts.id, id));
}

export async function updateApparelProduct(
  id: number,
  data: Partial<{
    name: string;
    description: string;
    category: string;
    gender: "male" | "female" | "kids" | "unisex";
    price: string;
    inventory: number;
    sizes: unknown;
    colors: unknown;
    photos: unknown;
    status: "draft" | "active" | "inactive";
    productionCost: string | null;
  }>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(apparelProducts)
    .set(data as any)
    .where(eq(apparelProducts.id, id));
}

export async function insertEscrowTransaction(
  data: typeof escrowTransactions.$inferInsert
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(escrowTransactions).values(data);
  return (result as any).insertId as number;
}

export async function getAdminUser() {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(users)
    .where(eq(users.role, "admin"))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getHostWalletSummary(hostId: number) {
  const db = await getDb();
  if (!db)
    return {
      totalEarnings: 0,
      availableBalance: 0,
      pendingEscrow: 0,
      withdrawableBalance: 0,
      holdingBalance: 0,
    };
  const profile = await db
    .select()
    .from(hostProfiles)
    .where(eq(hostProfiles.userId, hostId))
    .limit(1);
  const p = profile[0];
  // Sum held escrow amounts for this host
  const heldRows = await db
    .select()
    .from(escrowTransactions)
    .where(
      and(
        eq(escrowTransactions.hostId, hostId),
        eq(escrowTransactions.status, "held")
      )
    );
  const pendingEscrow = heldRows.reduce(
    (s: number, r: any) => s + parseFloat(r.amount ?? "0"),
    0
  );
  // Funds released in last 24 hours are visible but not yet withdrawable
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recentReleased = await db
    .select()
    .from(escrowTransactions)
    .where(
      and(
        eq(escrowTransactions.hostId, hostId),
        eq(escrowTransactions.status, "released_to_host"),
        sql`${escrowTransactions.releaseTime} > ${twentyFourHoursAgo}`
      )
    );
  const holdingBalance = recentReleased.reduce(
    (s: number, r: any) =>
      s + parseFloat(r.amount ?? "0") * (r.bookingId ? 1 : 0.9),
    0
  );
  const availableBalance = parseFloat(String(p?.availableBalance ?? "0"));
  const withdrawableBalance = Math.max(0, availableBalance - holdingBalance);
  return {
    totalEarnings: parseFloat(String(p?.totalEarnings ?? "0")),
    availableBalance,
    pendingEscrow,
    withdrawableBalance,
    holdingBalance,
  };
}

export async function getHostEscrowHistory(hostId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(escrowTransactions)
    .where(eq(escrowTransactions.hostId, hostId))
    .orderBy(desc(escrowTransactions.createdAt))
    .limit(50);
}

export async function confirmCheckinForBooking(bookingId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(bookings)
    .set({ status: "checked_in", checkedInAt: new Date() } as any)
    .where(eq(bookings.id, bookingId));
  // Set confirmationTime on escrow so the 24-hour dispute window starts
  await db
    .update(escrowTransactions)
    .set({ confirmationTime: new Date() } as any)
    .where(
      and(
        eq(escrowTransactions.bookingId, bookingId),
        eq(escrowTransactions.status, "held")
      )
    );
}

export async function raiseDisputeForBooking(
  bookingId: number,
  reason: string
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(escrowTransactions)
    .set({ status: "disputed", disputeReason: reason } as any)
    .where(
      and(
        eq(escrowTransactions.bookingId, bookingId),
        eq(escrowTransactions.status, "held")
      )
    );
}

export async function releaseEscrowToHost(escrowId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const rows = await db
    .select()
    .from(escrowTransactions)
    .where(eq(escrowTransactions.id, escrowId))
    .limit(1);
  const escrow = rows[0];
  if (!escrow || escrow.status !== "held") return false;
  const amount = parseFloat(String(escrow.amount ?? "0"));
  // Use the agreed booking payout; never deduct the host fee twice.
  const booking = escrow.bookingId
    ? await getBookingById(escrow.bookingId)
    : undefined;
  const hostPayout = booking
    ? storedBookingHostPayout(booking)
    : amount;
  await db
    .update(escrowTransactions)
    .set({ status: "released_to_host", releaseTime: new Date() } as any)
    .where(eq(escrowTransactions.id, escrowId));
  if (escrow.hostId) {
    // Upsert host profile balance
    const profileRows = await db
      .select()
      .from(hostProfiles)
      .where(eq(hostProfiles.userId, escrow.hostId))
      .limit(1);
    if (profileRows[0]) {
      const cur = parseFloat(String(profileRows[0].availableBalance ?? "0"));
      const tot = parseFloat(String(profileRows[0].totalEarnings ?? "0"));
      await db
        .update(hostProfiles)
        .set({
          availableBalance: String(cur + hostPayout),
          totalEarnings: String(tot + hostPayout),
        } as any)
        .where(eq(hostProfiles.userId, escrow.hostId));
    }
  }
  return true;
}

export async function autoConfirmPastBookings() {
  const db = await getDb();
  if (!db) return 0;
  // Auto-confirm check-in for bookings whose end date has passed but are still "confirmed"
  // This starts the 30-minute escrow window even if client never tapped confirm
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const pastConfirmed = await db
    .select()
    .from(bookings)
    .where(
      and(
        eq(bookings.status, "confirmed"),
        sql`${bookings.endDate} < ${yesterday.toISOString().split("T")[0]}`
      )
    );
  let count = 0;
  for (const b of pastConfirmed) {
    await db
      .update(bookings)
      .set({ status: "checked_in", checkedInAt: new Date() } as any)
      .where(eq(bookings.id, b.id));
    await db
      .update(escrowTransactions)
      .set({ confirmationTime: new Date() } as any)
      .where(
        and(
          eq(escrowTransactions.bookingId, b.id),
          eq(escrowTransactions.status, "held")
        )
      );
    count++;
  }
  // Also mark checked_in bookings that ended > 2 days ago as completed
  const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
  await db
    .update(bookings)
    .set({ status: "completed", completedAt: new Date() } as any)
    .where(
      and(
        eq(bookings.status, "checked_in"),
        sql`${bookings.endDate} < ${twoDaysAgo.toISOString().split("T")[0]}`
      )
    );
  return count;
}

export async function processEligibleEscrow() {
  const db = await getDb();
  if (!db) return 0;
  await autoConfirmPastBookings();
  const thirtyMinAgo = new Date(Date.now() - 30 * 60 * 1000);
  const eligible = await db
    .select()
    .from(escrowTransactions)
    .where(
      and(
        eq(escrowTransactions.status, "held"),
        sql`${escrowTransactions.confirmationTime} IS NOT NULL`,
        sql`${escrowTransactions.confirmationTime} <= ${thirtyMinAgo}`
      )
    );
  let released = 0;
  for (const e of eligible) {
    const ok = await releaseEscrowToHost(e.id);
    if (ok) released++;
  }
  return released;
}

export async function getAllEscrow(limit = 100) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(escrowTransactions)
    .orderBy(desc(escrowTransactions.createdAt))
    .limit(limit);
}

export async function adminDeleteStay(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(stays).where(eq(stays.id, id));
}

export async function adminDeleteRide(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(rides).where(eq(rides.id, id));
}

export async function adminUpdateRide(
  id: number,
  data: Partial<{
    title: string;
    description: string;
    make: string;
    model: string;
    year: number;
    pricePerDay: number;
    status: "draft" | "active" | "inactive";
    withDriverAvailable: boolean;
    withDriverPrice: number;
  }>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(rides)
    .set(data as any)
    .where(eq(rides.id, id));
}

export async function createWithdrawalRequest(
  hostId: number,
  amount: number,
  method: string,
  accountDetails: object
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  // Reserve the amount immediately (deduct from availableBalance to prevent double-spending)
  const profileRows = await db
    .select()
    .from(hostProfiles)
    .where(eq(hostProfiles.userId, hostId))
    .limit(1);
  if (profileRows[0]) {
    const cur = parseFloat(String(profileRows[0].availableBalance ?? "0"));
    await db
      .update(hostProfiles)
      .set({ availableBalance: String(Math.max(0, cur - amount)) } as any)
      .where(eq(hostProfiles.userId, hostId));
  }
  const [result] = await db.insert(withdrawalRequests).values({
    hostId,
    amount: String(amount),
    method,
    accountDetails: JSON.stringify(accountDetails),
  });
  return (result as any).insertId as number;
}

export async function getWithdrawalRequests(hostId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(withdrawalRequests)
    .where(eq(withdrawalRequests.hostId, hostId))
    .orderBy(desc(withdrawalRequests.createdAt))
    .limit(20);
}

export async function getAllWithdrawalRequests() {
  const db = await getDb();
  if (!db) return [];
  // Join with users to get host name/email
  const rows = await db
    .select()
    .from(withdrawalRequests)
    .orderBy(desc(withdrawalRequests.createdAt))
    .limit(100);
  const enriched = await Promise.all(
    rows.map(async (w: any) => {
      const userRows = await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          phone: users.phone,
        })
        .from(users)
        .where(eq(users.id, w.hostId))
        .limit(1);
      return { ...w, host: userRows[0] ?? null };
    })
  );
  return enriched;
}

export async function updateWithdrawalStatus(
  id: number,
  status: "pending" | "processing" | "completed" | "rejected",
  notes?: string
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  // If rejected, restore the reserved balance back to host
  if (status === "rejected") {
    const rows = await db
      .select()
      .from(withdrawalRequests)
      .where(eq(withdrawalRequests.id, id))
      .limit(1);
    const w = rows[0];
    if (w && w.status !== "rejected" && w.status !== "completed") {
      const amount = parseFloat(String(w.amount ?? "0"));
      const profileRows = await db
        .select()
        .from(hostProfiles)
        .where(eq(hostProfiles.userId, w.hostId))
        .limit(1);
      if (profileRows[0]) {
        const cur = parseFloat(String(profileRows[0].availableBalance ?? "0"));
        await db
          .update(hostProfiles)
          .set({ availableBalance: String(cur + amount) } as any)
          .where(eq(hostProfiles.userId, w.hostId));
      }
    }
  }
  await db
    .update(withdrawalRequests)
    .set({ status, notes: notes ?? null } as any)
    .where(eq(withdrawalRequests.id, id));
}

export async function getHeldEscrowForHost(hostId: number) {
  const db = await getDb();
  if (!db) return [];
  const heldEscrow = await db
    .select()
    .from(escrowTransactions)
    .where(
      and(
        eq(escrowTransactions.hostId, hostId),
        eq(escrowTransactions.status, "held")
      )
    )
    .orderBy(desc(escrowTransactions.createdAt));

  // Enrich with booking details
  const enriched = await Promise.all(
    heldEscrow.map(async (e: any) => {
      let bookingDetails = null;
      if (e.bookingId) {
        const rows = await db
          .select()
          .from(bookings)
          .where(eq(bookings.id, e.bookingId))
          .limit(1);
        if (rows[0]) bookingDetails = hostBooking(rows[0]);
      }
      return { ...e, bookingDetails };
    })
  );
  return enriched;
}

export async function getEarningsAnalytics(hostId: number) {
  const db = await getDb();
  if (!db)
    return {
      settledTotal: 0,
      settledStays: 0,
      settledRides: 0,
      pendingTotal: 0,
      pendingCount: 0,
      monthlyData: [],
      upcomingBookings: [],
    };

  // All escrow for this host
  const allEscrow = await db
    .select()
    .from(escrowTransactions)
    .where(eq(escrowTransactions.hostId, hostId));

  let settledTotal = 0,
    settledStays = 0,
    settledRides = 0,
    pendingTotal = 0,
    pendingCount = 0;
  const monthlyMap: Record<string, number> = {};

  for (const e of allEscrow) {
    const amount =
      parseFloat(String(e.amount ?? "0")) * (e.bookingId ? 1 : 0.9); // Booking escrow already contains the net host payout
    if (e.status === "released_to_host") {
      settledTotal += amount;
      // Determine type from booking
      if (e.bookingId) {
        const rows = await db
          .select()
          .from(bookings)
          .where(eq(bookings.id, e.bookingId))
          .limit(1);
        if (rows[0]?.type === "stay") settledStays += amount;
        else if (rows[0]?.type === "ride") settledRides += amount;
      }
      // Monthly bucket
      const month = new Date(e.createdAt).toISOString().slice(0, 7); // YYYY-MM
      monthlyMap[month] = (monthlyMap[month] ?? 0) + amount;
    } else if (e.status === "held") {
      pendingTotal += amount;
      pendingCount++;
    }
  }

  // Sort last 6 months
  const monthlyData = Object.entries(monthlyMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([month, amount]) => ({ month, amount: Math.round(amount) }));

  // Upcoming bookings (confirmed, not yet checked in)
  const upcoming = await db
    .select()
    .from(bookings)
    .where(and(eq(bookings.hostId, hostId), eq(bookings.status, "confirmed")))
    .orderBy(bookings.startDate)
    .limit(10);

  return {
    settledTotal: Math.round(settledTotal),
    settledStays: Math.round(settledStays),
    settledRides: Math.round(settledRides),
    pendingTotal: Math.round(pendingTotal),
    pendingCount,
    monthlyData,
    upcomingBookings: upcoming.map((b: any) => ({
      id: b.id,
      type: b.type,
      startDate:
        b.startDate instanceof Date
          ? b.startDate.toISOString().split("T")[0]
          : String(b.startDate).split("T")[0],
      endDate:
        b.endDate instanceof Date
          ? b.endDate.toISOString().split("T")[0]
          : String(b.endDate).split("T")[0],
      amount: storedBookingHostPayout(b),
    })),
  };
}

// ─── Inbox Messages ──────────────────────────────────────────────────────────

export async function insertInboxMessage(data: {
  channel: "whatsapp" | "facebook" | "sms";
  senderId: string;
  senderName?: string;
  message: string;
  direction: "in" | "out";
  status?: "unread" | "read" | "replied";
  parentId?: number;
  rawPayload?: string;
  messageType?: string;
  mediaId?: string;
  wamid?: string;
  deliveryStatus?: "sent" | "delivered" | "read" | "failed";
}) {
  const pool = await getRawPool();
  if (!pool) return;
  if (data.wamid) {
    const [existing] = (await pool.execute(
      "SELECT id FROM inboxMessages WHERE wamid=? LIMIT 1",
      [data.wamid]
    )) as any;
    if (existing?.length) return;
  }
  await pool.execute(
    "INSERT INTO inboxMessages (channel, senderId, senderName, message, direction, status, parentId, rawPayload, messageType, mediaId, wamid, deliveryStatus) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [
      data.channel,
      data.senderId,
      data.senderName ?? null,
      data.message,
      data.direction,
      data.status ?? "unread",
      data.parentId ?? null,
      data.rawPayload ?? null,
      data.messageType ?? null,
      data.mediaId ?? null,
      data.wamid ?? null,
      data.deliveryStatus ?? null,
    ]
  );
  if (data.wamid) {
    const [receipts] = (await pool.execute(
      "SELECT deliveryStatus,deliveryError FROM waDeliveryReceipts WHERE wamid=? LIMIT 1",
      [data.wamid]
    )) as any;
    const receipt = receipts?.[0];
    if (receipt)
      await pool.execute(
        "UPDATE inboxMessages SET deliveryStatus=?,deliveryError=? WHERE wamid=?",
        [receipt.deliveryStatus, receipt.deliveryError ?? null, data.wamid]
      );
  }
}

export async function updateInboxDeliveryStatus(
  wamid: string,
  deliveryStatus: "sent" | "delivered" | "read" | "failed",
  deliveryError?: string
) {
  const pool = await getRawPool();
  if (!pool) return;
  await pool.execute(
    "UPDATE inboxMessages SET deliveryStatus=?, deliveryError=? WHERE wamid=?",
    [deliveryStatus, deliveryError || null, wamid]
  );
}

export async function getInboxMessages(limit = 100, userId?: number) {
  const pool = await getRawPool();
  if (!pool) return [];
  // Join with waContacts to get saved contact names — resolves numbers to names in inbox
  const [rows] = (await pool.execute(
    `
    SELECT i.*,
      COALESCE(i.senderName, c.name) AS resolvedName
    FROM inboxMessages i
    LEFT JOIN waContacts c ON c.phone = REPLACE(i.senderId, '+', '')
    WHERE NOT EXISTS (SELECT 1 FROM inboxMessageHidden h WHERE h.messageId = i.id AND h.userId = ?)
    ORDER BY i.createdAt DESC, i.id DESC LIMIT ${Number(limit)}` as any,
    [userId ?? 0]
  )) as any;
  return (rows as any[]).map((r: any) => ({
    ...r,
    senderName: r.resolvedName ?? r.senderName ?? null,
  }));
}

export async function getInboxMessagesByIds(ids: number[], userId: number) {
  const pool = await getRawPool();
  if (!pool) throw new Error("Database unavailable");
  const [rows] = await pool.execute(
    `SELECT i.* FROM inboxMessages i WHERE i.id IN (${ids.map(() => "?").join(",")})
     AND NOT EXISTS (SELECT 1 FROM inboxMessageHidden h WHERE h.messageId=i.id AND h.userId=?)
     ORDER BY i.createdAt, i.id`,
    [...ids, userId]
  );
  return rows as {
    id: number;
    channel: string;
    message: string;
    messageType: string | null;
    mediaId: string | null;
  }[];
}

export async function hideInboxMessages(ids: number[], userId: number) {
  const pool = await getRawPool();
  if (!pool) throw new Error("Database unavailable");
  await pool.execute(
    `INSERT IGNORE INTO inboxMessageHidden (messageId, userId)
     SELECT id, ? FROM inboxMessages WHERE id IN (${ids.map(() => "?").join(",")})`,
    [userId, ...ids]
  );
}

export async function markInboxRead(id: number) {
  const pool = await getRawPool();
  if (!pool) return;
  await pool.execute("UPDATE inboxMessages SET status='read' WHERE id=?", [id]);
}

export async function markAllInboxRead(senderId: string) {
  const pool = await getRawPool();
  if (!pool) return;
  const cleanId = senderId.replace(/^\+/, "");
  await pool.execute(
    "UPDATE inboxMessages SET status='read' WHERE direction='in' AND status='unread' AND (senderId=? OR senderId=?)",
    [senderId, "+" + cleanId]
  );
}

export async function getUnreadWamids(senderId: string): Promise<string[]> {
  const pool = await getRawPool();
  if (!pool) return [];
  const cleanId = senderId.replace(/^\+/, "");
  const [rows] = (await pool.execute(
    "SELECT wamid FROM inboxMessages WHERE direction='in' AND status='unread' AND wamid IS NOT NULL AND (senderId=? OR senderId=?)",
    [senderId, "+" + cleanId]
  )) as any;
  return (rows as any[]).map((r: any) => r.wamid as string).filter(Boolean);
}

export async function markInboxReplied(id: number) {
  const pool = await getRawPool();
  if (!pool) return;
  await pool.execute("UPDATE inboxMessages SET status='replied' WHERE id=?", [
    id,
  ]);
}

// ─── WhatsApp Campaigns & Contacts ───────────────────────────────────────────

export async function createWaCampaign(data: {
  name: string;
  messagePreview: string;
  templateName?: string;
  total: number;
  costUsd: number;
  costKes: number;
}) {
  const pool = await getRawPool();
  if (!pool) return null;
  const [r] = (await pool.execute(
    "INSERT INTO waCampaigns (name, messagePreview, templateName, total, costUsd, costKes, status) VALUES (?, ?, ?, ?, ?, ?, 'running')",
    [
      data.name,
      data.messagePreview,
      data.templateName ?? null,
      data.total,
      data.costUsd,
      data.costKes,
    ]
  )) as any;
  return (r as any).insertId as number;
}

export async function updateWaCampaignStatus(
  id: number,
  status: "running" | "completed" | "failed"
) {
  const pool = await getRawPool();
  if (!pool) return;
  await pool.execute("UPDATE waCampaigns SET status=? WHERE id=?", [
    status,
    id,
  ]);
}

export async function recordWaMessage(
  campaignId: number,
  phone: string,
  wamid: string | null
) {
  const pool = await getRawPool();
  if (!pool) return;
  await pool.execute(
    "INSERT INTO waMessages (campaignId, phone, wamid, status) VALUES (?, ?, ?, 'sent') ON DUPLICATE KEY UPDATE status='sent'",
    [campaignId, phone, wamid]
  );
  await pool.execute("UPDATE waCampaigns SET sent=sent+1 WHERE id=?", [
    campaignId,
  ]);
}

export async function recordWaFailed(
  campaignId: number,
  phone: string,
  errorCode?: string
) {
  const pool = await getRawPool();
  if (!pool) return;
  await pool.execute("UPDATE waCampaigns SET failed=failed+1 WHERE id=?", [
    campaignId,
  ]);
}

export async function updateWaMessageStatus(
  wamid: string,
  status: "delivered" | "read" | "failed"
) {
  const pool = await getRawPool();
  if (!pool) return;
  const tsCol =
    status === "delivered"
      ? "deliveredAt"
      : status === "read"
        ? "readAt"
        : "failedAt";
  await pool.execute(
    `UPDATE waMessages SET status=?, ${tsCol}=NOW() WHERE wamid=?`,
    [status, wamid]
  );
  const [rows] = (await pool.execute(
    "SELECT campaignId FROM waMessages WHERE wamid=?",
    [wamid]
  )) as any;
  const campaignId = (rows as any[])[0]?.campaignId;
  if (!campaignId) return;
  const col =
    status === "delivered"
      ? "delivered"
      : status === "read"
        ? "readCount"
        : "failed";
  await pool.execute(`UPDATE waCampaigns SET ${col}=${col}+1 WHERE id=?`, [
    campaignId,
  ]);
}

export async function getWaCampaigns(limit = 50) {
  const pool = await getRawPool();
  if (!pool) return [];
  const [rows] = (await pool.execute(
    `SELECT * FROM waCampaigns ORDER BY createdAt DESC LIMIT ${Number(limit)}` as any,
    []
  )) as any;
  return rows as any[];
}

export async function getWaCampaignMessages(campaignId: number) {
  const pool = await getRawPool();
  if (!pool) return [];
  const [rows] = (await pool.execute(
    "SELECT * FROM waMessages WHERE campaignId=? ORDER BY sentAt DESC",
    [campaignId]
  )) as any;
  return rows as any[];
}

// Contacts
export async function upsertWaContact(
  phone: string,
  name?: string,
  tags?: string,
  source?: string
) {
  const pool = await getRawPool();
  if (!pool) return;
  const { whatsappRecipient } = await import("./lib/phone");
  // Meta stores recipients without the plus, after strict E.164 validation.
  const cleanPhone = whatsappRecipient(phone);
  await pool.execute(
    "INSERT INTO waContacts (phone, name, tags, source) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE name=COALESCE(?, name), updatedAt=NOW()",
    [cleanPhone, name ?? null, tags ?? null, source ?? "manual", name ?? null]
  );
}

export async function getWaContacts(limit = 5000) {
  const pool = await getRawPool();
  if (!pool) return [];
  const [rows] = (await pool.execute(
    `SELECT * FROM waContacts WHERE optedIn=1 ORDER BY name ASC, createdAt DESC LIMIT ${Number(limit)}` as any,
    []
  )) as any;
  return rows as any[];
}

export async function updateWaContactOptIn(phone: string, optedIn: boolean) {
  const pool = await getRawPool();
  if (!pool) return;
  await pool.execute("UPDATE waContacts SET optedIn=? WHERE phone=?", [
    optedIn ? 1 : 0,
    phone,
  ]);
}

export async function deleteWaContact(id: number) {
  const pool = await getRawPool();
  if (!pool) return;
  await pool.execute("DELETE FROM waContacts WHERE id=?", [id]);
}

// Contact lists
export async function createWaContactList(
  name: string,
  description?: string
): Promise<number> {
  const pool = await getRawPool();
  if (!pool) throw new Error("DB unavailable");
  const [r] = (await pool.execute(
    "INSERT INTO waContactLists (name, description) VALUES (?, ?)",
    [name, description ?? null]
  )) as any;
  return (r as any).insertId as number;
}

export async function getWaContactLists() {
  const pool = await getRawPool();
  if (!pool) return [];
  const [rows] = (await pool.execute(`
    SELECT l.*, COUNT(m.contactId) AS contactCount
    FROM waContactLists l
    LEFT JOIN waContactListMembers m ON m.listId = l.id
    GROUP BY l.id ORDER BY l.createdAt DESC`)) as any;
  return rows as any[];
}

export async function getWaContactListMembers(listId: number) {
  const pool = await getRawPool();
  if (!pool) return [];
  const [rows] = (await pool.execute(
    `
    SELECT c.* FROM waContacts c
    JOIN waContactListMembers m ON m.contactId = c.id
    WHERE m.listId = ?`,
    [listId]
  )) as any;
  return rows as any[];
}

export async function addContactsToList(listId: number, contactIds: number[]) {
  const pool = await getRawPool();
  if (!pool) return;
  for (const cid of contactIds) {
    await pool.execute(
      "INSERT IGNORE INTO waContactListMembers (listId, contactId) VALUES (?, ?)",
      [listId, cid]
    );
  }
}

export async function removeContactFromList(listId: number, contactId: number) {
  const pool = await getRawPool();
  if (!pool) return;
  await pool.execute(
    "DELETE FROM waContactListMembers WHERE listId=? AND contactId=?",
    [listId, contactId]
  );
}

export async function deleteWaContactList(id: number) {
  const pool = await getRawPool();
  if (!pool) return;
  await pool.execute("DELETE FROM waContactListMembers WHERE listId=?", [id]);
  await pool.execute("DELETE FROM waContactLists WHERE id=?", [id]);
}

export async function renameWaContactList(id: number, name: string) {
  const pool = await getRawPool();
  if (!pool) return;
  await pool.execute("UPDATE waContactLists SET name=? WHERE id=?", [name, id]);
}

export async function getTotalWaCost(
  since?: Date
): Promise<{ totalUsd: number; totalKes: number }> {
  const pool = await getRawPool();
  if (!pool) return { totalUsd: 0, totalKes: 0 };
  const [rows] = since
    ? ((await pool.execute(
        "SELECT SUM(costUsd) as totalUsd, SUM(costKes) as totalKes FROM waCampaigns WHERE createdAt >= ?",
        [since]
      )) as any)
    : ((await pool.execute(
        "SELECT SUM(costUsd) as totalUsd, SUM(costKes) as totalKes FROM waCampaigns"
      )) as any);
  return {
    totalUsd: parseFloat((rows as any[])[0]?.totalUsd ?? "0") || 0,
    totalKes: parseFloat((rows as any[])[0]?.totalKes ?? "0") || 0,
  };
}

// ─── App Settings (key-value store for admin-configurable vars) ───────────────

// Raw mysql2 pool for appSettings — avoids Drizzle result-tuple ambiguity
let _rawPool: any = null;
export async function getRawPoolExport() {
  return getRawPool();
}
async function getRawPool() {
  if (_rawPool) return _rawPool;
  if (!process.env.DATABASE_URL) return null;
  try {
    const mysql = await import("mysql2/promise");
    _rawPool = mysql.default.createPool(process.env.DATABASE_URL);
    return _rawPool;
  } catch {
    return null;
  }
}

export async function getAppSetting(key: string): Promise<string | null> {
  // Prefer env var (set in .env) over DB value
  if (process.env[key]) return process.env[key]!;
  const pool = await getRawPool();
  if (!pool) return null;
  try {
    const [rows] = (await pool.execute(
      "SELECT `value` FROM appSettings WHERE `key` = ? LIMIT 1",
      [key]
    )) as any;
    return (rows as any[])[0]?.value ?? null;
  } catch {
    return null;
  }
}

export async function setAppSetting(key: string, value: string): Promise<void> {
  const pool = await getRawPool();
  if (!pool) throw new Error("Database not available");
  await pool.execute(
    "INSERT INTO appSettings (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)",
    [key, value]
  );
}

export async function getAllAppSettings(): Promise<Record<string, string>> {
  const pool = await getRawPool();
  if (!pool) return {};
  try {
    const [rows] = (await pool.execute(
      "SELECT `key`, `value` FROM appSettings"
    )) as any;
    const out: Record<string, string> = {};
    for (const r of rows as any[]) out[r.key] = r.value ?? "";
    return out;
  } catch {
    return {};
  }
}

// ─── Company Expenses ────────────────────────────────────────────────────────

export async function insertCompanyExpense(data: {
  category: string;
  description?: string;
  amount: number;
  date: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const d = new Date(data.date + "T12:00:00Z");
  const [result] = await db.insert(companyExpenses).values({
    category: data.category,
    description: data.description ?? null,
    amount: String(data.amount),
    date: d,
  } as any);
  return (result as any).insertId as number;
}

export async function deleteCompanyExpense(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(companyExpenses).where(eq(companyExpenses.id, id));
}

// ─── Admin Analytics ─────────────────────────────────────────────────────────

function toDateStr(d: Date | string | unknown): string {
  if (d instanceof Date) return d.toISOString().split("T")[0];
  const s = String(d);
  return s.length > 10 ? s.split("T")[0] : s;
}

export async function getAdminAnalytics(
  period: "day" | "week" | "month" | "year" | "5years"
) {
  const db = await getDb();
  if (!db) return null;

  const now = new Date();
  let startDate: Date;
  switch (period) {
    case "day":
      startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      break;
    case "week":
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    case "month":
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case "year":
      startDate = new Date(now.getFullYear(), 0, 1);
      break;
    case "5years":
      startDate = new Date(now.getFullYear() - 5, 0, 1);
      break;
  }

  const f = (v: unknown) => parseFloat(String(v ?? "0")) || 0;

  // ── Bookings ──
  const allBookings = await db
    .select()
    .from(bookings)
    .where(
      and(
        gte(bookings.createdAt, startDate),
        sql`${bookings.status} IN ('confirmed','checked_in','completed')`
      )
    );
  const stayBkgs = allBookings.filter((b: any) => b.type === "stay");
  const rideBkgs = allBookings.filter((b: any) => b.type === "ride");

  const sum = (arr: any[], field: string) =>
    arr.reduce((s, r) => s + f(r[field]), 0);
  const staysGmv = sum(stayBkgs, "totalPrice");
  const staysCommission =
    sum(stayBkgs, "clientFee") +
    sum(stayBkgs, "hostFee") +
    sum(stayBkgs, "platformMarkup");
  const ridesGmv = sum(rideBkgs, "totalPrice");
  const ridesCommission =
    sum(rideBkgs, "clientFee") +
    sum(rideBkgs, "hostFee") +
    sum(rideBkgs, "platformMarkup");

  // ── Apparel orders ──
  const allOrders = await db
    .select()
    .from(orders)
    .where(
      and(
        gte(orders.createdAt, startDate),
        sql`${orders.status} IN ('processing','ready_for_delivery','shipped','delivered')`
      )
    );
  const wearRevenue = sum(allOrders, "subtotal");

  let wearCogs = 0;
  if (allOrders.length > 0) {
    const orderIds = allOrders.map((o: any) => o.id as number);
    const allItems = await db
      .select()
      .from(orderItems)
      .where(inArray(orderItems.orderId, orderIds));
    const productIds: number[] = Array.from(
      new Set(allItems.map((i: any) => i.productId as number))
    );
    if (productIds.length > 0) {
      const products = await db
        .select()
        .from(apparelProducts)
        .where(inArray(apparelProducts.id, productIds as number[]));
      const costMap: Record<number, number> = {};
      for (const p of products)
        costMap[(p as any).id] = f((p as any).productionCost);
      wearCogs = allItems.reduce(
        (s: number, i: any) => s + i.quantity * (costMap[i.productId] ?? 0),
        0
      );
    }
  }
  const wearGrossProfit = wearRevenue - wearCogs;

  // ── Expenses (manual) ──
  const allExpenses = await db
    .select()
    .from(companyExpenses)
    .where(gte(companyExpenses.date, startDate))
    .orderBy(desc(companyExpenses.date));

  // ── Referral commissions paid out (Marketing & Ads expense) ──
  const clearedComms = await db
    .select()
    .from(referralCommissions)
    .where(
      and(
        sql`${referralCommissions.status} IN ('cleared','paid')`,
        sql`${referralCommissions.clearedAt} >= ${startDate}`
      )
    );
  const referralMarketingTotal = clearedComms.reduce(
    (s: number, c: any) => s + f(c.amount),
    0
  );

  const totalExpenses = sum(allExpenses, "amount") + referralMarketingTotal;
  const expByCat: Record<string, number> = {};
  for (const e of allExpenses) {
    const cat = (e as any).category as string;
    expByCat[cat] = (expByCat[cat] ?? 0) + f((e as any).amount);
  }
  if (referralMarketingTotal > 0) {
    expByCat["Marketing & Referrals"] =
      (expByCat["Marketing & Referrals"] ?? 0) + referralMarketingTotal;
  }

  const totalCommission = staysCommission + ridesCommission;
  const totalIncome = totalCommission + wearGrossProfit;
  const netProfit = totalIncome - totalExpenses;

  // ── Trend buckets ──
  const getLbl = (d: Date) => {
    if (period === "5years") return String(d.getFullYear());
    if (period === "year") return d.toISOString().slice(0, 7);
    if (period === "month") {
      const y = d.getFullYear(),
        mo = String(d.getMonth() + 1).padStart(2, "0");
      const wk = Math.ceil(d.getDate() / 7);
      return `${y}-${mo}-W${wk}`;
    }
    return d.toISOString().slice(0, 10);
  };

  type Bucket = {
    sc: number;
    rc: number;
    wp: number;
    wc: number;
    wr: number;
    exp: number;
  };
  const buckets: Record<string, Bucket> = {};
  const addBucket = (lbl: string) => {
    if (!buckets[lbl])
      buckets[lbl] = { sc: 0, rc: 0, wp: 0, wc: 0, wr: 0, exp: 0 };
  };

  // Generate empty buckets
  if (period === "5years") {
    for (let i = 4; i >= 0; i--) addBucket(String(now.getFullYear() - i));
  } else if (period === "year") {
    for (let i = 11; i >= 0; i--)
      addBucket(
        new Date(now.getFullYear(), now.getMonth() - i, 1)
          .toISOString()
          .slice(0, 7)
      );
  } else if (period === "month") {
    for (let i = 3; i >= 0; i--)
      addBucket(getLbl(new Date(now.getTime() - i * 7 * 24 * 60 * 60 * 1000)));
  } else {
    for (let i = 6; i >= 0; i--)
      addBucket(getLbl(new Date(now.getTime() - i * 24 * 60 * 60 * 1000)));
  }

  for (const b of allBookings) {
    const lbl = getLbl(
      b.createdAt instanceof Date ? b.createdAt : new Date(String(b.createdAt))
    );
    addBucket(lbl);
    const comm =
      f((b as any).clientFee) +
      f((b as any).hostFee) +
      f((b as any).platformMarkup);
    if ((b as any).type === "stay") buckets[lbl].sc += comm;
    else buckets[lbl].rc += comm;
  }
  for (const o of allOrders) {
    const lbl = getLbl(
      (o as any).createdAt instanceof Date
        ? (o as any).createdAt
        : new Date(String((o as any).createdAt))
    );
    addBucket(lbl);
    buckets[lbl].wr += f((o as any).subtotal);
  }
  for (const e of allExpenses) {
    const raw = (e as any).date;
    const lbl = getLbl(
      raw instanceof Date ? raw : new Date(String(raw) + "T12:00:00Z")
    );
    addBucket(lbl);
    buckets[lbl].exp += f((e as any).amount);
  }

  // Distribute wearCogs proportionally across buckets by revenue share
  const totalBucketWr = Object.values(buckets).reduce((s, b) => s + b.wr, 0);
  if (totalBucketWr > 0 && wearCogs > 0) {
    for (const b of Object.values(buckets)) {
      b.wc = (b.wr / totalBucketWr) * wearCogs;
      b.wp = b.wr - b.wc;
    }
  } else {
    for (const b of Object.values(buckets)) b.wp = b.wr;
  }

  const trend = Object.entries(buckets)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, b]) => ({
      label,
      staysCommission: Math.round(b.sc),
      ridesCommission: Math.round(b.rc),
      wearProfit: Math.round(b.wp),
      expenses: Math.round(b.exp),
      net: Math.round(b.sc + b.rc + b.wp - b.exp),
    }));

  return {
    period,
    stays: {
      clientFees: sum(stayBkgs, "clientFee"),
      hostFees: sum(stayBkgs, "hostFee"),
      markup: sum(stayBkgs, "platformMarkup"),
      gmv: Math.round(staysGmv),
      commission: Math.round(staysCommission),
      bookingCount: stayBkgs.length,
    },
    rides: {
      clientFees: sum(rideBkgs, "clientFee"),
      hostFees: sum(rideBkgs, "hostFee"),
      markup: sum(rideBkgs, "platformMarkup"),
      gmv: Math.round(ridesGmv),
      commission: Math.round(ridesCommission),
      bookingCount: rideBkgs.length,
    },
    wear: {
      revenue: Math.round(wearRevenue),
      cogs: Math.round(wearCogs),
      grossProfit: Math.round(wearGrossProfit),
      orderCount: allOrders.length,
    },
    summary: {
      totalGmv: Math.round(staysGmv + ridesGmv + wearRevenue),
      totalCommission: Math.round(totalCommission),
      wearGrossProfit: Math.round(wearGrossProfit),
      totalIncome: Math.round(totalIncome),
      totalExpenses: Math.round(totalExpenses),
      netProfit: Math.round(netProfit),
    },
    expenses: allExpenses.map((e: any) => ({
      id: e.id as number,
      category: e.category as string,
      description: (e.description ?? null) as string | null,
      amount: f(e.amount),
      date: toDateStr(e.date),
    })),
    expensesByCategory: Object.entries(expByCat)
      .map(([category, total]) => ({ category, total: Math.round(total) }))
      .sort((a, b) => b.total - a.total),
    trend,
  };
}

// ─── Expired Unpaid Cleanup ───────────────────────────────────────────────────

export async function purgeExpiredUnpaid() {
  const db = await getDb();
  if (!db) return { orders: 0, bookings: 0 };

  const cutoff = new Date(Date.now() - 72 * 60 * 60 * 1000);

  // Expired unpaid orders — "pending" is the vertical's paid state (see payments.verifyReturn),
  // so only ever purge orders that are still awaiting_payment AND have no payment recorded.
  const expiredOrders = await db
    .select({ id: orders.id })
    .from(orders)
    .where(
      and(
        sql`${orders.status} = 'awaiting_payment'`,
        sql`COALESCE(${orders.paymentStatus}, 'awaiting_payment') = 'awaiting_payment'`,
        lte(orders.createdAt, cutoff)
      )
    );

  if (expiredOrders.length > 0) {
    const ids = expiredOrders.map((o: any) => o.id as number);
    await db
      .delete(referralCommissions)
      .where(
        and(
          sql`${referralCommissions.type} = 'order'`,
          inArray(referralCommissions.entityId, ids)
        )
      );
    await db
      .delete(onboardingReminders)
      .where(inArray(onboardingReminders.orderId, ids));
    await db
      .delete(bookingInvoices)
      .where(inArray(bookingInvoices.orderId, ids));
    await db.delete(orderItems).where(inArray(orderItems.orderId, ids));
    await db.delete(orders).where(inArray(orders.id, ids));
  }

  // Expired unpaid bookings — skip any that already have a partial/full payment recorded.
  const expiredBookings = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(
      and(
        sql`${bookings.status} = 'awaiting_payment'`,
        sql`COALESCE(${bookings.paymentStatus}, 'awaiting_payment') = 'awaiting_payment'`,
        lte(bookings.createdAt, cutoff)
      )
    );

  if (expiredBookings.length > 0) {
    const ids = expiredBookings.map((b: any) => b.id as number);
    await db
      .delete(referralCommissions)
      .where(
        and(
          sql`${referralCommissions.type} IN ('booking_stay','booking_ride')`,
          inArray(referralCommissions.entityId, ids)
        )
      );
    await db
      .delete(onboardingReminders)
      .where(inArray(onboardingReminders.bookingId, ids));
    await db
      .delete(bookingInvoices)
      .where(inArray(bookingInvoices.bookingId, ids));
    await db
      .delete(escrowTransactions)
      .where(inArray(escrowTransactions.bookingId, ids));
    await db.delete(bookings).where(inArray(bookings.id, ids));
  }

  return { orders: expiredOrders.length, bookings: expiredBookings.length };
}

// ─── REFERRAL SYSTEM ─────────────────────────────────────────────────────────

function generateReferralCode(name: string, userId: number): string {
  const base = (name || "USER")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .substring(0, 8);
  const suffix = String(userId).padStart(2, "0").slice(-2);
  return (base + suffix).substring(0, 12);
}

export async function ensureUserReferralCode(
  userId: number,
  name: string
): Promise<string> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [row] = await db
    .select({ referralCode: users.referralCode })
    .from(users)
    .where(eq(users.id, userId));
  if (row?.referralCode) return row.referralCode;
  let code = generateReferralCode(name, userId);
  // Check uniqueness, append random if taken
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.referralCode, code));
  if (existing)
    code =
      code.substring(0, 8) +
      Math.random().toString(36).substring(2, 5).toUpperCase();
  await db
    .update(users)
    .set({ referralCode: code })
    .where(eq(users.id, userId));
  return code;
}

export async function getUserByReferralCode(code: string) {
  const db = await getDb();
  if (!db) return null;
  const [row] = await db
    .select()
    .from(users)
    .where(eq(users.referralCode, code));
  return row ?? null;
}

export async function createReferral(data: {
  referrerId: number;
  referredUserId: number;
  code: string;
  source?: string;
  ipAddress?: string;
}) {
  const db = await getDb();
  if (!db) return;
  await db.insert(referrals).values({ ...data, status: "converted" });
}

export async function getReferralByReferredUser(referredUserId: number) {
  const db = await getDb();
  if (!db) return null;
  const [row] = await db
    .select()
    .from(referrals)
    .where(eq(referrals.referredUserId, referredUserId));
  return row ?? null;
}

export async function getReferralsByReferrer(referrerId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(referrals)
    .where(eq(referrals.referrerId, referrerId))
    .orderBy(desc(referrals.createdAt));
}

export async function getCampaignSettings() {
  const db = await getDb();
  if (!db) return null;
  const [row] = await db
    .select()
    .from(referralCampaignSettings)
    .where(eq(referralCampaignSettings.id, 1));
  return row ?? null;
}

export async function updateCampaignSettings(
  data: Partial<{
    isActive: boolean;
    stayRate: string;
    rideRate: string;
    wearRate: string;
    hostingRate: string;
    minPayout: string;
  }>
) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(referralCampaignSettings)
    .set(data as any)
    .where(eq(referralCampaignSettings.id, 1));
}

export async function createCommission(data: {
  referralId: number;
  referrerId: number;
  type: "booking_stay" | "booking_ride" | "order" | "hosting";
  entityId: number;
  amount: string;
  rate: string;
  status?: "pending" | "paused";
}) {
  const db = await getDb();
  if (!db) return;
  await db.insert(referralCommissions).values(data as any);
}

export async function getUserCommissions(referrerId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(referralCommissions)
    .where(eq(referralCommissions.referrerId, referrerId))
    .orderBy(desc(referralCommissions.createdAt));
}

export async function clearCommission(entityId: number, type: string) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(referralCommissions)
    .set({ status: "cleared", clearedAt: new Date() } as any)
    .where(
      and(
        eq(referralCommissions.entityId, entityId),
        eq(referralCommissions.type, type as any),
        eq(referralCommissions.status, "pending")
      )
    );
  // Credit balance to referrer
  const [comm] = await db
    .select()
    .from(referralCommissions)
    .where(
      and(
        eq(referralCommissions.entityId, entityId),
        eq(referralCommissions.type, type as any)
      )
    );
  if (comm) {
    await db.execute(
      sql`UPDATE users SET referralBalance = referralBalance + ${parseFloat(String(comm.amount))} WHERE id = ${comm.referrerId}`
    );
  }
}

export async function getReferralStats(referrerId: number) {
  const db = await getDb();
  if (!db)
    return {
      totalReferrals: 0,
      totalEarned: 0,
      pendingEarnings: 0,
      clearedEarnings: 0,
    };
  const myReferrals = await db
    .select()
    .from(referrals)
    .where(eq(referrals.referrerId, referrerId));
  const comms = await db
    .select()
    .from(referralCommissions)
    .where(eq(referralCommissions.referrerId, referrerId));
  const totalEarned = comms
    .filter((c: any) => c.status === "cleared" || c.status === "paid")
    .reduce((s: number, c: any) => s + parseFloat(String(c.amount)), 0);
  const pendingEarnings = comms
    .filter((c: any) => c.status === "pending" || c.status === "paused")
    .reduce((s: number, c: any) => s + parseFloat(String(c.amount)), 0);
  return {
    totalReferrals: myReferrals.length,
    totalEarned,
    pendingEarnings,
    clearedEarnings: totalEarned,
  };
}

export async function getAllMilestones() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(referralMilestones)
    .orderBy(referralMilestones.sortOrder);
}

export async function getUserMilestones(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      milestoneId: userMilestones.milestoneId,
      unlockedAt: userMilestones.unlockedAt,
    })
    .from(userMilestones)
    .where(eq(userMilestones.userId, userId));
}

export async function unlockMilestone(userId: number, milestoneId: number) {
  const db = await getDb();
  if (!db) return false;
  try {
    await db.insert(userMilestones).values({ userId, milestoneId });
    return true;
  } catch {
    return false;
  }
}

export async function checkAndUnlockMilestones(
  userId: number
): Promise<{ milestone: any; isNew: boolean }[]> {
  const db = await getDb();
  if (!db) return [];
  const stats = await getReferralStats(userId);
  const myReferrals = await getReferralsByReferrer(userId);
  const allMs = await getAllMilestones();
  const unlocked = await getUserMilestones(userId);
  const unlockedIds = new Set(unlocked.map((u: any) => u.milestoneId));
  const results: { milestone: any; isNew: boolean }[] = [];

  for (const ms of allMs) {
    const threshold = parseFloat(String(ms.threshold));
    let achieved = false;
    if (ms.type === "referral_count")
      achieved = myReferrals.length >= threshold;
    if (ms.type === "revenue") achieved = stats.totalEarned >= threshold;
    if (achieved) {
      const isNew = !unlockedIds.has(ms.id);
      if (isNew) {
        await unlockMilestone(userId, ms.id);
        // Credit bonus if any
        const bonus = parseFloat(String(ms.bonusAmount ?? 0));
        if (bonus > 0) {
          await db.execute(
            sql`UPDATE users SET referralBalance = referralBalance + ${bonus} WHERE id = ${userId}`
          );
        }
        // Upgrade partner tier
        if (ms.tier && ms.tier !== "starter") {
          const tierOrder = ["starter", "verified", "elite", "legend"];
          const [userRow] = await db
            .select({ partnerTier: users.partnerTier })
            .from(users)
            .where(eq(users.id, userId));
          if (
            userRow &&
            tierOrder.indexOf(ms.tier) > tierOrder.indexOf(userRow.partnerTier)
          ) {
            await db
              .update(users)
              .set({ partnerTier: ms.tier })
              .where(eq(users.id, userId));
          }
        }
      }
      results.push({ milestone: ms, isNew });
    }
  }
  return results;
}

export async function createReferralPayout(data: {
  userId: number;
  amount: string;
  method: string;
  accountDetails: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(referralPayouts).values(data as any);
  return (result as any).insertId as number;
}

export async function getUserReferralPayouts(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(referralPayouts)
    .where(eq(referralPayouts.userId, userId))
    .orderBy(desc(referralPayouts.createdAt));
}

export async function getAllReferralPayouts() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(referralPayouts)
    .orderBy(desc(referralPayouts.createdAt));
}

export async function updateReferralPayoutStatus(
  id: number,
  status: "approved" | "rejected" | "paid",
  notes?: string
) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(referralPayouts)
    .set({ status, notes: notes ?? null } as any)
    .where(eq(referralPayouts.id, id));
  if (status === "paid") {
    const [payout] = await db
      .select()
      .from(referralPayouts)
      .where(eq(referralPayouts.id, id));
    if (payout) {
      const amount = parseFloat(String(payout.amount));
      await db.execute(
        sql`UPDATE users SET referralBalance = GREATEST(0, referralBalance - ${amount}) WHERE id = ${payout.userId}`
      );
    }
  }
}

export async function getLeaderboard(period: "weekly" | "monthly" | "all") {
  const db = await getDb();
  if (!db) return [];
  let since: Date | null = null;
  const now = new Date();
  if (period === "weekly") {
    since = new Date(now);
    since.setDate(since.getDate() - 7);
  }
  if (period === "monthly") {
    since = new Date(now);
    since.setMonth(since.getMonth() - 1);
  }
  const rows = await db
    .select({
      referrerId: referrals.referrerId,
      count: sql<number>`COUNT(*)`.as("count"),
    })
    .from(referrals)
    .where(since ? gte(referrals.createdAt, since) : sql`1=1`)
    .groupBy(referrals.referrerId)
    .orderBy(desc(sql`COUNT(*)`))
    .limit(20);
  // Enrich with user info
  const enriched = await Promise.all(
    rows.map(async (r: any) => {
      const [u] = await db
        .select({
          name: users.name,
          referralCode: users.referralCode,
          partnerTier: users.partnerTier,
        })
        .from(users)
        .where(eq(users.id, r.referrerId));
      return {
        userId: r.referrerId,
        name: u?.name ?? "Anonymous",
        referralCode: u?.referralCode ?? "",
        partnerTier: u?.partnerTier ?? "starter",
        referrals: Number(r.count),
      };
    })
  );
  return enriched;
}

// ── Device tracking ──────────────────────────────────────────────────────────
export async function isKnownDevice(
  userId: number,
  deviceHash: string
): Promise<boolean> {
  const db = await getDb();
  if (!db) return true; // fail open — don't spam emails if DB unavailable
  try {
    const rows = await db
      .select()
      .from(userDevices)
      .where(
        and(
          eq(userDevices.userId, userId),
          eq(userDevices.deviceHash, deviceHash)
        )
      )
      .limit(1);
    return rows.length > 0;
  } catch {
    return true;
  }
}

export async function addKnownDevice(
  userId: number,
  deviceHash: string,
  userAgent?: string
): Promise<void> {
  const db = await getDb();
  if (!db) return;
  try {
    await db
      .insert(userDevices)
      .values({ userId, deviceHash, userAgent })
      .onDuplicateKeyUpdate({ set: { userId } });
  } catch {
    /* ignore */
  }
}

// ── Get all users with email (for broadcast emails) ──────────────────────────
export async function getAllUsersWithEmail(): Promise<
  Array<{
    id: number;
    email: string;
    name: string | null;
    referralCode: string | null;
    referralBalance: string | null;
  }>
> {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      referralCode: users.referralCode,
      referralBalance: users.referralBalance,
    })
    .from(users)
    .where(sql`email IS NOT NULL AND email != ''`);
  return rows as any[];
}

// ── MESSAGES ─────────────────────────────────────────────────────────────────

export async function getMessages(bookingId: number) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select({
      id: messages.id,
      bookingId: messages.bookingId,
      senderId: messages.senderId,
      senderRole: messages.senderRole,
      body: messages.body,
      createdAt: messages.createdAt,
      senderName: users.name,
    })
    .from(messages)
    .leftJoin(users, eq(users.id, messages.senderId))
    .where(eq(messages.bookingId, bookingId))
    .orderBy(messages.createdAt);
  return rows;
}

export async function sendMessage(
  bookingId: number,
  senderId: number,
  senderRole: "client" | "host",
  body: string
) {
  const db = await getDb();
  if (!db) return;
  await db.insert(messages).values({ bookingId, senderId, senderRole, body });
}

// ── REPORTS ──────────────────────────────────────────────────────────────────

export async function createReport(data: {
  reporterId: number;
  targetType: "stay" | "ride" | "user" | "booking";
  targetId: number;
  reason: string;
  details?: string;
}) {
  const db = await getDb();
  if (!db) return;
  await db.insert(reports).values({
    reporterId: data.reporterId,
    targetType: data.targetType,
    targetId: data.targetId,
    reason: data.reason,
    details: data.details ?? null,
  });
}

export async function getAllReports() {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select({
      id: reports.id,
      targetType: reports.targetType,
      targetId: reports.targetId,
      reason: reports.reason,
      details: reports.details,
      status: reports.status,
      createdAt: reports.createdAt,
      reporterName: users.name,
      reporterId: reports.reporterId,
    })
    .from(reports)
    .leftJoin(users, eq(users.id, reports.reporterId))
    .orderBy(desc(reports.createdAt));
  return rows;
}

export async function updateReportStatus(
  id: number,
  status: "open" | "reviewed" | "resolved" | "dismissed"
) {
  const db = await getDb();
  if (!db) return;
  await db.update(reports).set({ status }).where(eq(reports.id, id));
}

// ── Affix Match ──────────────────────────────────────────────────────────────

export async function createMatchRequest(data: {
  clientId: number;
  type: "stay" | "ride";
  location?: string;
  checkIn?: string;
  checkOut?: string;
  preferredCheckInTime?: string;
  checkOutTime?: string;
  numberOfGuests?: number;
  numberOfBedrooms?: number;
  numberOfDays?: number;
  rideStartDate?: string;
  rideEndDate?: string;
  pickupTime?: string;
  vehicleType?: string;
  withDriver?: boolean;
  budgetMin?: number;
  budgetMax?: number;
  preferredAmenities?: string;
  notes?: string;
  expiresAt?: Date;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(matchRequests).values({
    clientId: data.clientId,
    type: data.type,
    location: data.location ?? null,
    checkIn: data.checkIn ? new Date(data.checkIn) : null,
    checkOut: data.checkOut ? new Date(data.checkOut) : null,
    preferredCheckInTime: data.preferredCheckInTime ?? null,
    checkOutTime: data.checkOutTime ?? null,
    numberOfGuests: data.numberOfGuests ?? null,
    numberOfBedrooms: data.numberOfBedrooms ?? null,
    numberOfDays: data.numberOfDays ?? null,
    rideStartDate: data.rideStartDate ? new Date(data.rideStartDate) : null,
    rideEndDate: data.rideEndDate ? new Date(data.rideEndDate) : null,
    pickupTime: data.pickupTime ?? null,
    vehicleType: data.vehicleType ?? null,
    withDriver: data.withDriver ? 1 : 0,
    budgetMin: data.budgetMin ? String(data.budgetMin) : null,
    budgetMax: data.budgetMax ? String(data.budgetMax) : null,
    preferredAmenities: data.preferredAmenities ?? null,
    notes: data.notes ?? null,
    expiresAt: data.expiresAt ?? null,
  } as any);
  return (result as any).insertId as number;
}

export async function getMatchRequestById(id: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select()
    .from(matchRequests)
    .where(eq(matchRequests.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function getMatchRequestsByClientId(
  clientId: number
): Promise<Array<typeof matchRequests.$inferSelect>> {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select()
    .from(matchRequests)
    .where(eq(matchRequests.clientId, clientId))
    .orderBy(desc(matchRequests.createdAt));
  // Auto-expire stale requests
  const now = new Date();
  for (const r of rows) {
    if (
      r.expiresAt &&
      new Date(r.expiresAt) < now &&
      (r.status === "open" || r.status === "receiving_offers")
    ) {
      await db
        .update(matchRequests)
        .set({ status: "expired" })
        .where(eq(matchRequests.id, r.id));
      r.status = "expired";
    }
  }
  return rows;
}

export async function getAllMatchRequests() {
  const db = await getDb();
  if (!db) return [];
  const selection = {
    id: matchRequests.id,
    clientId: matchRequests.clientId,
    type: matchRequests.type,
    location: matchRequests.location,
    checkIn: matchRequests.checkIn,
    checkOut: matchRequests.checkOut,
    numberOfGuests: matchRequests.numberOfGuests,
    numberOfDays: matchRequests.numberOfDays,
    vehicleType: matchRequests.vehicleType,
    withDriver: matchRequests.withDriver,
    budgetMin: matchRequests.budgetMin,
    budgetMax: matchRequests.budgetMax,
    preferredAmenities: matchRequests.preferredAmenities,
    notes: matchRequests.notes,
    status: matchRequests.status,
    expiresAt: matchRequests.expiresAt,
    maxOffers: matchRequests.maxOffers,
    createdAt: matchRequests.createdAt,
    updatedAt: matchRequests.updatedAt,
    acceptedOfferId: matchRequests.acceptedOfferId,
    clientName: users.name,
    clientEmail: users.email,
    clientPhone: users.phone,
  };
  const rows: Array<
    Omit<
      typeof matchRequests.$inferSelect,
      "matchedCount" | "numberOfBedrooms"
    > & {
      clientName: string | null;
      clientEmail: string | null;
      clientPhone: string | null;
    }
  > = await db
    .select(selection)
    .from(matchRequests)
    .leftJoin(users, eq(users.id, matchRequests.clientId))
    .orderBy(desc(matchRequests.createdAt));
  return rows;
}

export async function updateMatchRequestStatus(
  id: number,
  status: "open" | "receiving_offers" | "offer_accepted" | "closed" | "expired",
  acceptedOfferId?: number
) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(matchRequests)
    .set({ status, ...(acceptedOfferId ? { acceptedOfferId } : {}) } as any)
    .where(eq(matchRequests.id, id));
}

function locationsMatch(
  listingLoc: string | null | undefined,
  reqLoc: string | undefined
): boolean {
  if (!reqLoc) return true;
  if (!listingLoc) return false;
  const a = listingLoc.toLowerCase().trim();
  const b = reqLoc.toLowerCase().trim();
  if (a.includes(b) || b.includes(a)) return true;
  // Part-by-part: "Kilimani" should match "Ndemi road, Kilimani, Nairobi"
  const aParts = a
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);
  const bParts = b
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);
  for (const ap of aParts) {
    for (const bp of bParts) {
      if (ap.includes(bp) || bp.includes(ap)) return true;
    }
  }
  return false;
}

export async function findMatchingStayHosts(req: {
  location?: string;
  budgetMin?: number;
  budgetMax?: number;
  numberOfGuests?: number;
  numberOfBedrooms?: number;
  checkIn?: string;
  checkOut?: string;
}): Promise<
  Array<{
    hostId: number;
    stayId: number;
    title: string;
    pricePerNight: string;
    photos: any;
    location: string;
  }>
> {
  const db = await getDb();
  if (!db) return [];
  const rows = pja(
    await db
      .select({
        hostId: stays.hostId,
        stayId: stays.id,
        title: stays.title,
        pricePerNight: stays.pricePerNight,
        photos: stays.photos,
        location: stays.location,
        maxGuests: stays.maxGuests,
        bedrooms: stays.bedrooms,
      })
      .from(stays)
      .where(or(eq(stays.status, "active"), eq(stays.status, "draft")))
  );

  const filtered = rows.filter((s: any) => {
    if (!locationsMatch(s.location, req.location)) return false;
    const price = parseFloat(String(s.pricePerNight));
    if (req.budgetMax && price > req.budgetMax * 1.5) return false; // allow 50% over budget to be notified
    if (req.budgetMin && price < req.budgetMin * 0.5) return false;
    if (req.numberOfGuests && s.maxGuests && s.maxGuests < req.numberOfGuests)
      return false;
    if (
      req.numberOfBedrooms &&
      s.bedrooms != null &&
      s.bedrooms < req.numberOfBedrooms
    )
      return false;
    return true;
  });

  if (req.checkIn && req.checkOut) {
    const available: typeof filtered = [];
    for (const s of filtered) {
      if (await isStayAvailableForDates(s.stayId, req.checkIn, req.checkOut)) {
        available.push(s);
      }
    }
    return available;
  }
  return filtered;
}

export async function findMatchingRideHosts(req: {
  location?: string;
  budgetMin?: number;
  budgetMax?: number;
  vehicleType?: string;
  withDriver?: boolean;
}): Promise<
  Array<{
    hostId: number;
    rideId: number;
    title: string;
    pricePerDay: string;
    photos: any;
    location: string;
    withDriverAvailable: boolean;
  }>
> {
  const db = await getDb();
  if (!db) return [];
  const rows = pja(
    await db
      .select({
        hostId: rides.hostId,
        rideId: rides.id,
        title: rides.title,
        pricePerDay: rides.pricePerDay,
        photos: rides.photos,
        location: rides.location,
        withDriverAvailable: rides.withDriverAvailable,
        vehicleType: rides.vehicleType,
      })
      .from(rides)
      .where(or(eq(rides.status, "active"), eq(rides.status, "draft")))
  );

  return rows.filter((r: any) => {
    if (!locationsMatch(r.location, req.location)) return false;
    const price = parseFloat(String(r.pricePerDay));
    if (req.budgetMax && price > req.budgetMax * 1.5) return false;
    if (req.budgetMin && price < req.budgetMin * 0.5) return false;
    if (req.withDriver && !r.withDriverAvailable) return false;
    if (
      req.vehicleType &&
      r.vehicleType &&
      r.vehicleType.toLowerCase() !== req.vehicleType.toLowerCase()
    )
      return false;
    return true;
  });
}

export async function isStayAvailableForDates(
  stayId: number,
  checkIn: string,
  checkOut: string
): Promise<boolean> {
  return isListingAvailableForDates("stay", stayId, checkIn, checkOut);
}

export async function isListingAvailableForDates(
  listingType: "stay" | "ride",
  listingId: number,
  checkIn: string,
  checkOut: string
): Promise<boolean> {
  const db = await getDb();
  if (!db) return true;
  const listingCondition = listingType === "stay"
    ? eq(bookings.stayId, listingId)
    : eq(bookings.rideId, listingId);
  const conflicting = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(
      and(
        listingCondition,
        sql`${bookings.status} IN ('pending_host_approval','awaiting_payment','confirmed','checked_in')`,
        sql`${bookings.startDate} < ${checkOut}`,
        sql`${bookings.endDate} > ${checkIn}`
      )
    )
    .limit(1);
  if (conflicting.length > 0) return false;
  if (listingType === "stay") {
    const blocked = await db
      .select({ id: stayAvailability.id })
      .from(stayAvailability)
      .where(
        and(
          eq(stayAvailability.stayId, listingId),
          eq(stayAvailability.isAvailable, false),
          sql`${stayAvailability.date} >= ${checkIn}`,
          sql`${stayAvailability.date} < ${checkOut}`
        )
      )
      .limit(1);
    if (blocked.length > 0) return false;
  }
  return true;
}

export async function getListingPrice(
  listingId: number,
  listingType: "stay" | "ride"
): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  if (listingType === "stay") {
    const rows = await db
      .select({ price: stays.pricePerNight })
      .from(stays)
      .where(eq(stays.id, listingId))
      .limit(1);
    return parseFloat(String(rows[0]?.price ?? 0));
  } else {
    const rows = await db
      .select({ price: rides.pricePerDay })
      .from(rides)
      .where(eq(rides.id, listingId))
      .limit(1);
    return parseFloat(String(rows[0]?.price ?? 0));
  }
}

export async function createMatchOffer(data: {
  requestId: number;
  hostId: number;
  listingId: number;
  listingType: "stay" | "ride";
  offeredPrice: number;
  message?: string;
  extras?: string;
  estimatedResponseTime?: string;
  offerExpiresAt?: Date;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(matchOffers).values({
    requestId: data.requestId,
    hostId: data.hostId,
    listingId: data.listingId,
    listingType: data.listingType,
    offeredPrice: String(data.offeredPrice),
    message: data.message ?? null,
    extras: data.extras ?? null,
    estimatedResponseTime: data.estimatedResponseTime ?? null,
    offerExpiresAt: data.offerExpiresAt ?? null,
  } as any);
  return (result as any).insertId as number;
}

export async function updateMatchRequestMatchedCount(
  requestId: number,
  count: number
) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(matchRequests)
    .set({ matchedCount: count } as any)
    .where(eq(matchRequests.id, requestId));
}

export async function getMatchOfferById(id: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select()
    .from(matchOffers)
    .where(eq(matchOffers.id, id))
    .limit(1);
  return rows[0] ?? null;
}

export async function getMatchOffersByRequestId(requestId: number) {
  const db = await getDb();
  if (!db) return [];
  const selection = {
    id: matchOffers.id,
    requestId: matchOffers.requestId,
    hostId: matchOffers.hostId,
    listingId: matchOffers.listingId,
    listingType: matchOffers.listingType,
    offeredPrice: matchOffers.offeredPrice,
    message: matchOffers.message,
    extras: matchOffers.extras,
    estimatedResponseTime: matchOffers.estimatedResponseTime,
    offerExpiresAt: matchOffers.offerExpiresAt,
    status: matchOffers.status,
    createdAt: matchOffers.createdAt,
    hostName: users.name,
    hostEmail: users.email,
    hostPhoto: users.profileImage,
    verificationStatus: hostProfiles.verificationStatus,
  };
  const rows: Array<
    Omit<typeof matchOffers.$inferSelect, "updatedAt"> & {
      hostName: string | null;
      hostEmail: string | null;
      hostPhoto: string | null;
      verificationStatus: string | null;
    }
  > = await db
    .select(selection)
    .from(matchOffers)
    .leftJoin(users, eq(users.id, matchOffers.hostId))
    .leftJoin(hostProfiles, eq(hostProfiles.userId, matchOffers.hostId))
    .where(
      and(
        eq(matchOffers.requestId, requestId),
        sql`${matchOffers.status} != 'withdrawn'`
      )
    )
    .orderBy(matchOffers.createdAt);
  return rows;
}

export async function countActiveOffersByRequestId(requestId: number) {
  const db = await getDb();
  if (!db) return 0;
  const rows = await db
    .select({ count: sql<number>`COUNT(*)` })
    .from(matchOffers)
    .where(
      and(
        eq(matchOffers.requestId, requestId),
        sql`${matchOffers.status} IN ('pending','accepted')`
      )
    );
  return Number(rows[0]?.count ?? 0);
}

export async function getHostOfferForRequest(
  hostId: number,
  requestId: number
) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select()
    .from(matchOffers)
    .where(
      and(eq(matchOffers.hostId, hostId), eq(matchOffers.requestId, requestId))
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function getMatchOffersByHostId(hostId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: matchOffers.id,
      requestId: matchOffers.requestId,
      listingId: matchOffers.listingId,
      listingType: matchOffers.listingType,
      offeredPrice: matchOffers.offeredPrice,
      message: matchOffers.message,
      status: matchOffers.status,
      createdAt: matchOffers.createdAt,
      requestLocation: matchRequests.location,
      requestType: matchRequests.type,
      requestStatus: matchRequests.status,
      requestCheckIn: matchRequests.checkIn,
      requestCheckOut: matchRequests.checkOut,
    })
    .from(matchOffers)
    .leftJoin(matchRequests, eq(matchRequests.id, matchOffers.requestId))
    .where(eq(matchOffers.hostId, hostId))
    .orderBy(desc(matchOffers.createdAt));
}

export async function updateMatchOfferStatus(
  id: number,
  status: "pending" | "accepted" | "rejected" | "withdrawn"
) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(matchOffers)
    .set({ status } as any)
    .where(eq(matchOffers.id, id));
}

export async function updateMatchOffer(
  id: number,
  data: {
    offeredPrice?: number;
    message?: string;
    extras?: string;
    estimatedResponseTime?: string;
  }
) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(matchOffers)
    .set({
      ...(data.offeredPrice !== undefined
        ? { offeredPrice: String(data.offeredPrice) }
        : {}),
      ...(data.message !== undefined ? { message: data.message } : {}),
      ...(data.extras !== undefined ? { extras: data.extras } : {}),
      ...(data.estimatedResponseTime !== undefined
        ? { estimatedResponseTime: data.estimatedResponseTime }
        : {}),
    } as any)
    .where(eq(matchOffers.id, id));
}

export async function deleteMatchOffer(id: number) {
  const db = await getDb();
  if (!db) return;
  await db.delete(matchOffers).where(eq(matchOffers.id, id));
}

export async function getOpenRequestsMatchingHost(hostId: number) {
  const db = await getDb();
  if (!db) return [];

  // Fetch host's active listings with all matchable fields
  const hostStays = pja(
    await db
      .select({
        id: stays.id,
        location: stays.location,
        pricePerNight: stays.pricePerNight,
        maxGuests: stays.maxGuests,
        bedrooms: stays.bedrooms,
        amenities: stays.amenities,
        pricePerDay: sql<string>`NULL`,
        vehicleType: sql<string>`NULL`,
        withDriverAvailable: sql<boolean>`0`,
        numberOfSeats: sql<number>`NULL`,
        type: sql<string>`'stay'`,
      })
      .from(stays)
      .where(
        and(
          eq(stays.hostId, hostId),
          or(eq(stays.status, "active"), eq(stays.status, "draft"))
        )
      )
  );

  const hostRides = pja(
    await db
      .select({
        id: rides.id,
        location: rides.location,
        pricePerNight: sql<string>`NULL`,
        maxGuests: sql<number>`NULL`,
        bedrooms: sql<number>`NULL`,
        amenities: sql<string>`NULL`,
        pricePerDay: rides.pricePerDay,
        vehicleType: rides.vehicleType,
        withDriverAvailable: rides.withDriverAvailable,
        numberOfSeats: rides.numberOfSeats,
        type: sql<string>`'ride'`,
      })
      .from(rides)
      .where(
        and(
          eq(rides.hostId, hostId),
          or(eq(rides.status, "active"), eq(rides.status, "draft"))
        )
      )
  );

  if (!hostStays.length && !hostRides.length) return [];

  // Fetch all open/receiving requests not yet bid on by this host
  const openReqs = await db
    .select({
      id: matchRequests.id,
      clientId: matchRequests.clientId,
      type: matchRequests.type,
      location: matchRequests.location,
      checkIn: matchRequests.checkIn,
      checkOut: matchRequests.checkOut,
      preferredCheckInTime: matchRequests.preferredCheckInTime,
      checkOutTime: matchRequests.checkOutTime,
      numberOfGuests: matchRequests.numberOfGuests,
      numberOfBedrooms: matchRequests.numberOfBedrooms,
      numberOfDays: matchRequests.numberOfDays,
      rideStartDate: matchRequests.rideStartDate,
      rideEndDate: matchRequests.rideEndDate,
      pickupTime: matchRequests.pickupTime,
      vehicleType: matchRequests.vehicleType,
      withDriver: matchRequests.withDriver,
      budgetMin: matchRequests.budgetMin,
      budgetMax: matchRequests.budgetMax,
      preferredAmenities: matchRequests.preferredAmenities,
      notes: matchRequests.notes,
      status: matchRequests.status,
      expiresAt: matchRequests.expiresAt,
      maxOffers: matchRequests.maxOffers,
      createdAt: matchRequests.createdAt,
      updatedAt: matchRequests.updatedAt,
    })
    .from(matchRequests)
    .where(
      sql`${matchRequests.status} IN ('open','receiving_offers') AND (${matchRequests.expiresAt} IS NULL OR ${matchRequests.expiresAt} > NOW())`
    )
    .orderBy(desc(matchRequests.createdAt));

  const hostOffers = await db
    .select({ requestId: matchOffers.requestId })
    .from(matchOffers)
    .where(eq(matchOffers.hostId, hostId));
  const alreadyBid = new Set(hostOffers.map((o: any) => o.requestId));

  const matched: typeof openReqs = [];

  for (const req of openReqs) {
    if (alreadyBid.has(req.id)) continue;

    const listings = req.type === "stay" ? hostStays : hostRides;
    const budgetMax = req.budgetMax ? parseFloat(String(req.budgetMax)) : null;
    const budgetMin = req.budgetMin ? parseFloat(String(req.budgetMin)) : null;

    const hasMatch = listings.some((l: any) => {
      if (!locationsMatch(l.location, req.location ?? undefined)) return false;

      if (req.type === "stay") {
        const price = parseFloat(String(l.pricePerNight));
        if (budgetMax && price > budgetMax) return false;
        if (budgetMin && price < budgetMin) return false;
        if (
          req.numberOfGuests &&
          l.maxGuests != null &&
          l.maxGuests < req.numberOfGuests
        )
          return false;
        if (
          req.numberOfBedrooms &&
          l.bedrooms != null &&
          l.bedrooms < req.numberOfBedrooms
        )
          return false;
      } else {
        const price = parseFloat(String(l.pricePerDay));
        if (budgetMax && price > budgetMax) return false;
        if (budgetMin && price < budgetMin) return false;
        if (req.withDriver && !l.withDriverAvailable) return false;
        if (
          req.vehicleType &&
          l.vehicleType &&
          l.vehicleType.toLowerCase() !== req.vehicleType.toLowerCase()
        )
          return false;
      }
      return true;
    });

    if (hasMatch) matched.push(req);
  }

  return matched;
}

// ─── APPAREL COLLECTIONS ──────────────────────────────────────────────────────

export async function getAllCollections() {
  const db = await getDb();
  if (!db) return [];
  return pja(
    await db
      .select()
      .from(apparelCollections)
      .orderBy(desc(apparelCollections.createdAt))
  );
}

export async function getActiveCollections() {
  const db = await getDb();
  if (!db) return [];
  return pja(
    await db
      .select()
      .from(apparelCollections)
      .where(eq(apparelCollections.status, "active"))
      .orderBy(desc(apparelCollections.createdAt))
  );
}

export async function getCollectionById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db
    .select()
    .from(apparelCollections)
    .where(eq(apparelCollections.id, id))
    .limit(1);
  return rows.length > 0 ? pj(rows[0]) : undefined;
}

export async function insertCollection(
  data: typeof apparelCollections.$inferInsert
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(apparelCollections).values(data);
  return (result as any).insertId as number;
}

export async function updateCollection(
  id: number,
  data: Partial<{
    name: string;
    description: string;
    coverImages: unknown;
    status: "draft" | "active" | "inactive";
  }>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .update(apparelCollections)
    .set(data as any)
    .where(eq(apparelCollections.id, id));
}

export async function deleteCollection(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(apparelCollections).where(eq(apparelCollections.id, id));
}

export async function getProductsByCollection(collectionId: number) {
  const db = await getDb();
  if (!db) return [];
  return pja(
    await db
      .select()
      .from(apparelProducts)
      .where(eq(apparelProducts.collectionId, collectionId))
      .orderBy(desc(apparelProducts.type))
  );
}

// ─── SET COMPONENTS ───────────────────────────────────────────────────────────

export async function getSetComponents(setProductId: number) {
  const grouped = await getSetComponentsForProducts([setProductId]);
  return grouped[setProductId] ?? [];
}

export async function getSetComponentsForProducts(setProductIds: number[]) {
  const db = await getDb();
  const grouped: Record<number, any[]> = {};
  for (const id of setProductIds) grouped[id] = [];
  if (!db || setProductIds.length === 0) return grouped;
  const rows = await db
    .select()
    .from(setComponents)
    .where(inArray(setComponents.setProductId, setProductIds));
  if (rows.length === 0) return grouped;
  const childIds = rows
    .filter((r: any) => r.childProductId != null)
    .map((r: any) => r.childProductId as number);
  const products =
    childIds.length > 0
      ? pja(
          await db
            .select()
            .from(apparelProducts)
            .where(inArray(apparelProducts.id, childIds))
        )
      : [];
  for (const r of rows as any[]) {
    const linkedProduct =
      products.find((p: any) => p.id === r.childProductId) ?? null;
    const sizes =
      typeof r.sizesJson === "string"
        ? (() => {
            try {
              return JSON.parse(r.sizesJson);
            } catch {
              return [];
            }
          })()
        : (r.sizesJson ?? []);
    const colors =
      typeof r.colorsJson === "string"
        ? (() => {
            try {
              return JSON.parse(r.colorsJson);
            } catch {
              return [];
            }
          })()
        : (r.colorsJson ?? []);
    grouped[r.setProductId] ??= [];
    grouped[r.setProductId].push({
      id: r.id,
      setProductId: r.setProductId,
      childProductId: r.childProductId ?? null,
      customName: r.customName ?? null,
      quantity: r.quantity,
      name: r.customName ?? linkedProduct?.name ?? "Unknown",
      description: r.description ?? null,
      category: r.category ?? null,
      gender: r.gender ?? null,
      price: r.price ? parseFloat(r.price) : null,
      compareAtPrice: r.compareAtPrice ? parseFloat(r.compareAtPrice) : null,
      discountPercent: r.discountPercent ? parseFloat(r.discountPercent) : null,
      productionCost: r.productionCost ? parseFloat(r.productionCost) : null,
      sizes,
      colors,
      sortOrder: r.sortOrder ?? 0,
      product: linkedProduct,
    });
  }
  for (const components of Object.values(grouped)) {
    components.sort((a, b) => a.sortOrder - b.sortOrder);
  }
  return grouped;
}

export async function insertSetComponent(
  data: typeof setComponents.$inferInsert
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(setComponents).values(data);
  return (result as any).insertId as number;
}

export async function deleteSetComponents(setProductId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db
    .delete(setComponents)
    .where(eq(setComponents.setProductId, setProductId));
}

/** Deduct inventory from all component items when a set product is purchased. */
export async function deductSetComponentInventory(
  setProductId: number,
  qty: number
) {
  const db = await getDb();
  if (!db) return;
  const components = await db
    .select()
    .from(setComponents)
    .where(eq(setComponents.setProductId, setProductId));
  for (const comp of components) {
    const needed = (comp.quantity ?? 1) * qty;
    await db.execute(
      sql`UPDATE apparelProducts SET inventory = GREATEST(0, inventory - ${needed}) WHERE id = ${comp.childProductId}`
    );
  }
}

/** Deduct inventory for any product (and its components if it's a set). */
export async function deductProductInventory(productId: number, qty: number) {
  const db = await getDb();
  if (!db) return;
  // Deduct the product itself
  await db.execute(
    sql`UPDATE apparelProducts SET inventory = GREATEST(0, inventory - ${qty}) WHERE id = ${productId}`
  );
  // If it's a set, also deduct components
  const product = pja(
    await db
      .select()
      .from(apparelProducts)
      .where(eq(apparelProducts.id, productId))
  );
  if (product[0]?.type === "set") {
    await deductSetComponentInventory(productId, qty);
  }
}

// ── Saved Cards ───────────────────────────────────────────────────────────────
export async function getSavedCards(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return pja(
    await db
      .select()
      .from(savedCards)
      .where(eq(savedCards.userId, userId))
      .orderBy(desc(savedCards.isDefault), desc(savedCards.createdAt))
  );
}

export async function insertSavedCard(data: {
  userId: number;
  nickname: string;
  cardType: "visa" | "mastercard" | "amex" | "discover" | "other";
  last4: string;
  expiryMonth: number;
  expiryYear: number;
  flwToken?: string;
  flwEmail?: string;
  isDefault?: number;
}) {
  const db = await getDb();
  if (!db) return 0;
  if (data.isDefault) {
    await db.execute(
      sql`UPDATE savedCards SET isDefault = 0 WHERE userId = ${data.userId}`
    );
  }
  const [res] = await db.insert(savedCards).values(data as any);
  return (res as any).insertId as number;
}

export async function setDefaultCard(cardId: number, userId: number) {
  const db = await getDb();
  if (!db) return;
  await db.execute(
    sql`UPDATE savedCards SET isDefault = 0 WHERE userId = ${userId}`
  );
  await db
    .update(savedCards)
    .set({ isDefault: 1 })
    .where(and(eq(savedCards.id, cardId), eq(savedCards.userId, userId)));
}

export async function deleteSavedCard(cardId: number, userId: number) {
  const db = await getDb();
  if (!db) return;
  await db
    .delete(savedCards)
    .where(and(eq(savedCards.id, cardId), eq(savedCards.userId, userId)));
}
