import {
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  varchar,
  decimal,
  boolean,
  json,
  datetime,
  date,
  tinyint,
} from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extended with role-based access control for clients, hosts/vendors, and admins.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }).unique(),
  phone: varchar("phone", { length: 20 }),
  profileImage: text("profileImage"),
  bio: text("bio"),
  passwordHash: varchar("passwordHash", { length: 255 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "host", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
  referralCode: varchar("referralCode", { length: 20 }).unique(),
  partnerTier: mysqlEnum("partnerTier", [
    "starter",
    "verified",
    "elite",
    "legend",
  ])
    .default("starter")
    .notNull(),
  referralBalance: decimal("referralBalance", { precision: 12, scale: 2 })
    .default("0")
    .notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Host/Vendor Profile - Extended information for hosts listing properties/vehicles/apparel
 */
export const hostProfiles = mysqlTable("hostProfiles", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  businessName: text("businessName"),
  businessDescription: text("businessDescription"),
  verificationStatus: mysqlEnum("verificationStatus", [
    "unverified",
    "verified",
    "rejected",
  ]).default("unverified"),
  bankAccount: text("bankAccount"), // Encrypted
  bankRoutingNumber: text("bankRoutingNumber"), // Encrypted
  bankName: text("bankName"),
  accountName: text("accountName"),
  mpesaPhone: varchar("mpesaPhone", { length: 20 }),
  preferredPayoutMethod: mysqlEnum("preferredPayoutMethod", [
    "bank",
    "mpesa",
  ]).default("mpesa"),
  totalEarnings: decimal("totalEarnings", { precision: 12, scale: 2 }).default(
    "0"
  ),
  availableBalance: decimal("availableBalance", {
    precision: 12,
    scale: 2,
  }).default("0"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type HostProfile = typeof hostProfiles.$inferSelect;
export type InsertHostProfile = typeof hostProfiles.$inferInsert;

/**
 * STAYS VERTICAL - Furnished Apartments
 */
export const stays = mysqlTable("stays", {
  id: int("id").autoincrement().primaryKey(),
  hostId: int("hostId").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  location: text("location").notNull(), // Address
  latitude: decimal("latitude", { precision: 10, scale: 8 }),
  longitude: decimal("longitude", { precision: 11, scale: 8 }),
  minimumBookingDays: int("minimumBookingDays").notNull().default(1),
  platformMarkup: decimal("platformMarkup", { precision: 10, scale: 2 })
    .notNull()
    .default("0"),
  pricingModel: mysqlEnum("pricingModel", ["commission_deducted", "net_rate"])
    .default("net_rate")
    .notNull(),
  pricePerNight: decimal("pricePerNight", {
    precision: 10,
    scale: 2,
  }).notNull(),
  maxGuests: int("maxGuests").notNull(),
  bedrooms: int("bedrooms"),
  bathrooms: int("bathrooms"),
  amenities: json("amenities"), // Array of amenity strings
  houseRules: text("houseRules"),
  checkInTime: varchar("checkInTime", { length: 10 }), // HH:MM format
  checkOutTime: varchar("checkOutTime", { length: 10 }), // HH:MM format
  photos: json("photos"), // Array of photo URLs
  compareAtPrice: decimal("compareAtPrice", { precision: 10, scale: 2 }),
  weeklyDiscountPercent: decimal("weeklyDiscountPercent", {
    precision: 5,
    scale: 2,
  }),
  monthlyDiscountPercent: decimal("monthlyDiscountPercent", {
    precision: 5,
    scale: 2,
  }),
  calendarToken: varchar("calendarToken", { length: 64 }),
  status: mysqlEnum("status", ["draft", "active", "inactive"]).default("draft"),
  // Ranking signals — power the weighted-random listing algorithm (see server/lib/ranking.ts)
  viewCount: int("viewCount").default(0).notNull(),
  lastImpressionAt: timestamp("lastImpressionAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Stay = typeof stays.$inferSelect;
export type InsertStay = typeof stays.$inferInsert;

export const calendarSyncs = mysqlTable("calendarSyncs", {
  id: int("id").autoincrement().primaryKey(),
  stayId: int("stayId").notNull(),
  platform: varchar("platform", { length: 50 }).notNull(),
  icalUrl: text("icalUrl").notNull(),
  lastSyncedAt: timestamp("lastSyncedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type CalendarSync = typeof calendarSyncs.$inferSelect;

/**
 * Stay Availability - Block out booked/unavailable dates
 */
export const stayAvailability = mysqlTable("stayAvailability", {
  id: int("id").autoincrement().primaryKey(),
  stayId: int("stayId").notNull(),
  date: date("date").notNull(),
  isAvailable: boolean("isAvailable").default(true),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type StayAvailability = typeof stayAvailability.$inferSelect;
export type InsertStayAvailability = typeof stayAvailability.$inferInsert;

export const stayPriceOverrides = mysqlTable("stayPriceOverrides", {
  id: int("id").autoincrement().primaryKey(),
  stayId: int("stayId").notNull(),
  date: date("date").notNull(),
  price: decimal("price", { precision: 10, scale: 2 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type StayPriceOverride = typeof stayPriceOverrides.$inferSelect;

/**
 * RIDES VERTICAL - Car Rentals
 */
export const rides = mysqlTable("rides", {
  id: int("id").autoincrement().primaryKey(),
  hostId: int("hostId").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  make: varchar("make", { length: 100 }).notNull(),
  model: varchar("model", { length: 100 }).notNull(),
  year: int("year").notNull(),
  licensePlate: varchar("licensePlate", { length: 20 }),
  minimumBookingDays: int("minimumBookingDays").notNull().default(1),
  platformMarkup: decimal("platformMarkup", { precision: 10, scale: 2 })
    .notNull()
    .default("0"),
  pricingModel: mysqlEnum("pricingModel", ["commission_deducted", "net_rate"])
    .default("net_rate")
    .notNull(),
  pricePerDay: decimal("pricePerDay", { precision: 10, scale: 2 }).notNull(),
  features: json("features"), // Array of feature strings
  deliveryOptions: json("deliveryOptions"), // Array of delivery option strings
  pickupPoints: json("pickupPoints"), // Array of pickup location strings
  photos: json("photos"), // Array of photo URLs
  compareAtPrice: decimal("compareAtPrice", { precision: 10, scale: 2 }),
  weeklyDiscountPercent: decimal("weeklyDiscountPercent", {
    precision: 5,
    scale: 2,
  }),
  monthlyDiscountPercent: decimal("monthlyDiscountPercent", {
    precision: 5,
    scale: 2,
  }),
  location: text("location"),
  latitude: decimal("latitude", { precision: 10, scale: 8 }),
  longitude: decimal("longitude", { precision: 11, scale: 8 }),
  vehicleType: varchar("vehicleType", { length: 100 }),
  numberOfSeats: int("numberOfSeats"),
  withDriverAvailable: boolean("withDriverAvailable").default(false),
  withDriverPrice: decimal("withDriverPrice", { precision: 10, scale: 2 }),
  status: mysqlEnum("status", ["draft", "active", "inactive"]).default("draft"),
  // Ranking signals — power the weighted-random listing algorithm (see server/lib/ranking.ts)
  viewCount: int("viewCount").default(0).notNull(),
  lastImpressionAt: timestamp("lastImpressionAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Ride = typeof rides.$inferSelect;
export type InsertRide = typeof rides.$inferInsert;

/**
 * Ride Availability - Block out booked/unavailable dates
 */
export const rideAvailability = mysqlTable("rideAvailability", {
  id: int("id").autoincrement().primaryKey(),
  rideId: int("rideId").notNull(),
  date: date("date").notNull(),
  isAvailable: boolean("isAvailable").default(true),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type RideAvailability = typeof rideAvailability.$inferSelect;
export type InsertRideAvailability = typeof rideAvailability.$inferInsert;

/**
 * APPAREL VERTICAL - Affix Royale Wear
 */

/** Fashion Collection — grouping + presentation only. Pricing/inventory live on products. */
export const apparelCollections = mysqlTable("apparelCollections", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  coverImages: json("coverImages"), // Array of photo URLs
  status: mysqlEnum("status", ["draft", "active", "inactive"]).default("draft"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type ApparelCollection = typeof apparelCollections.$inferSelect;
export type InsertApparelCollection = typeof apparelCollections.$inferInsert;

export const apparelProducts = mysqlTable("apparelProducts", {
  id: int("id").autoincrement().primaryKey(),
  vendorId: int("vendorId").notNull(),
  collectionId: int("collectionId"), // nullable — standalone products have no collection
  type: mysqlEnum("type", ["set", "item"]).default("item"), // "set" = full outfit bundle
  name: text("name").notNull(),
  description: text("description"),
  category: varchar("category", { length: 100 }).notNull(),
  gender: mysqlEnum("gender", ["male", "female", "kids", "unisex"]).default(
    "unisex"
  ),
  price: decimal("price", { precision: 10, scale: 2 }).notNull(),
  compareAtPrice: decimal("compareAtPrice", { precision: 10, scale: 2 }),
  discountPercent: decimal("discountPercent", { precision: 5, scale: 2 }), // e.g. 10.00 = 10%
  sku: varchar("sku", { length: 100 }),
  photos: json("photos"),
  sizes: json("sizes"),
  colors: json("colors"),
  inventory: int("inventory").default(0),
  productionCost: decimal("productionCost", { precision: 10, scale: 2 }),
  status: mysqlEnum("status", ["draft", "active", "inactive"]).default("draft"),
  // Ranking signals — power the weighted-random listing algorithm (see server/lib/ranking.ts)
  viewCount: int("viewCount").default(0).notNull(),
  lastImpressionAt: timestamp("lastImpressionAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type ApparelProduct = typeof apparelProducts.$inferSelect;
export type InsertApparelProduct = typeof apparelProducts.$inferInsert;

/** Inline components of a set product — no separate product record needed. */
export const setComponents = mysqlTable("setComponents", {
  id: int("id").autoincrement().primaryKey(),
  setProductId: int("setProductId").notNull(),
  childProductId: int("childProductId"),
  customName: varchar("customName", { length: 255 }),
  quantity: int("quantity").notNull().default(1),
  // Inline product details (admin fills these; photos inherit from set)
  description: text("description"),
  category: varchar("category", { length: 100 }),
  gender: varchar("gender", { length: 20 }),
  price: decimal("price", { precision: 10, scale: 2 }),
  compareAtPrice: decimal("compareAtPrice", { precision: 10, scale: 2 }),
  discountPercent: decimal("discountPercent", { precision: 5, scale: 2 }),
  productionCost: decimal("productionCost", { precision: 10, scale: 2 }),
  sizesJson: json("sizesJson"),
  colorsJson: json("colorsJson"),
  sortOrder: int("sortOrder").default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type SetComponent = typeof setComponents.$inferSelect;
export type InsertSetComponent = typeof setComponents.$inferInsert;

/**
 * BOOKINGS - Request-to-Book Marketplace Flow
 */
export const bookings = mysqlTable("bookings", {
  id: int("id").autoincrement().primaryKey(),
  clientId: int("clientId").notNull(),
  hostId: int("hostId").notNull(),
  stayId: int("stayId"),
  rideId: int("rideId"),
  type: mysqlEnum("type", ["stay", "ride"]).notNull(),
  startDate: date("startDate").notNull(),
  endDate: date("endDate").notNull(),
  numberOfGuests: int("numberOfGuests"),
  pickupPoint: text("pickupPoint"),
  deliveryOption: text("deliveryOption"),
  estimatedCheckInTime: varchar("estimatedCheckInTime", { length: 10 }),
  basePrice: decimal("basePrice", { precision: 10, scale: 2 }).notNull(),
  platformMarkup: decimal("platformMarkup", { precision: 10, scale: 2 })
    .notNull()
    .default("0"),
  clientFee: decimal("clientFee", { precision: 10, scale: 2 }).default("0"), // 5% service charge
  hostFee: decimal("hostFee", { precision: 10, scale: 2 }).default("0"), // 10% platform commission; additive for net_rate bookings
  pricingModel: mysqlEnum("pricingModel", ["commission_deducted", "net_rate"])
    .default("commission_deducted")
    .notNull(),
  totalPrice: decimal("totalPrice", { precision: 10, scale: 2 }).notNull(),
  status: mysqlEnum("status", [
    "pending_host_approval",
    "host_declined",
    "awaiting_payment",
    "confirmed",
    "checked_in",
    "completed",
    "cancelled",
  ]).default("pending_host_approval"),
  hostContactUnlocked: boolean("hostContactUnlocked").default(false),
  withDriver: boolean("withDriver").default(false),
  clientNotes: text("clientNotes"),
  source: varchar("source", { length: 30 }).default("online"),
  recordedByAdminId: int("recordedByAdminId"),
  offlineReference: varchar("offlineReference", { length: 100 }),
  paymentStatus: varchar("paymentStatus", { length: 30 }).default(
    "awaiting_payment"
  ),
  amountPaid: decimal("amountPaid", { precision: 10, scale: 2 }).default("0"),
  respondedAt: timestamp("respondedAt"),
  checkedInAt: timestamp("checkedInAt"),
  completedAt: timestamp("completedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Booking = typeof bookings.$inferSelect;
export type InsertBooking = typeof bookings.$inferInsert;

export const manualBookings = mysqlTable("manualBookings", {
  id: int("id").autoincrement().primaryKey(),
  clientId: int("clientId").notNull(),
  reference: varchar("reference", { length: 100 }),
  notes: text("notes"),
  ccEmailsJson: json("ccEmailsJson"),
  currency: varchar("currency", { length: 3 }).default("KES").notNull(),
  totalAmount: decimal("totalAmount", { precision: 10, scale: 2 }).notNull(),
  paymentStatus: varchar("paymentStatus", { length: 30 }).default("awaiting_payment").notNull(),
  amountPaid: decimal("amountPaid", { precision: 10, scale: 2 }).default("0").notNull(),
  status: varchar("status", { length: 30 }).default("active").notNull(),
  source: varchar("source", { length: 30 }).default("offline_pos").notNull(),
  recordedByAdminId: int("recordedByAdminId").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const manualBookingItems = mysqlTable("manualBookingItems", {
  id: int("id").autoincrement().primaryKey(),
  manualBookingId: int("manualBookingId").notNull(),
  description: varchar("description", { length: 255 }).notNull(),
  startAt: datetime("startAt"),
  endAt: datetime("endAt"),
  timezone: varchar("timezone", { length: 64 }).default("Africa/Nairobi").notNull(),
  quantity: int("quantity").notNull(),
  unitPrice: decimal("unitPrice", { precision: 10, scale: 2 }).notNull(),
  lineTotal: decimal("lineTotal", { precision: 10, scale: 2 }).notNull(),
  notes: text("notes"),
  sortOrder: int("sortOrder").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const accountInvites = mysqlTable("accountInvites", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  tokenHash: varchar("tokenHash", { length: 64 }).notNull().unique(),
  expiresAt: datetime("expiresAt").notNull(),
  usedAt: datetime("usedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const passwordResetTokens = mysqlTable("passwordResetTokens", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  tokenHash: varchar("tokenHash", { length: 64 }).notNull().unique(),
  expiresAt: datetime("expiresAt").notNull(),
  usedAt: datetime("usedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

/** Covers both stay/ride bookings and Royale Wear orders — see `subjectType`. */
export const bookingInvoices = mysqlTable("bookingInvoices", {
  id: int("id").autoincrement().primaryKey(),
  subjectType: mysqlEnum("subjectType", ["booking", "order", "manual_booking"])
    .default("booking")
    .notNull(),
  bookingId: int("bookingId").unique(),
  orderId: int("orderId").unique(),
  manualBookingId: int("manualBookingId").unique(),
  invoiceNumber: varchar("invoiceNumber", { length: 60 }).notNull().unique(),
  publicToken: varchar("publicToken", { length: 64 }).notNull().unique(),
  totalAmount: decimal("totalAmount", { precision: 10, scale: 2 }).notNull(),
  amountPaid: decimal("amountPaid", { precision: 10, scale: 2 })
    .default("0")
    .notNull(),
  status: varchar("status", { length: 30 })
    .default("awaiting_payment")
    .notNull(),
  issuedAt: timestamp("issuedAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

/** Covers both stay/ride bookings and Royale Wear orders — order rows have no host/listing branch (wear has no hosts). */
export const onboardingReminders = mysqlTable("onboardingReminders", {
  id: int("id").autoincrement().primaryKey(),
  subjectType: mysqlEnum("subjectType", ["booking", "order", "listing"])
    .default("booking")
    .notNull(),
  bookingId: int("bookingId"),
  orderId: int("orderId"),
  userId: int("userId").notNull(),
  recipientRole: varchar("recipientRole", { length: 20 }).notNull(),
  listingType: varchar("listingType", { length: 20 }),
  listingId: int("listingId"),
  stage: int("stage").default(0).notNull(),
  nextSendAt: datetime("nextSendAt").notNull(),
  completedAt: datetime("completedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

/** Idempotency ledger for PesaPal transactions applied to a booking/order balance. */
export const paymentTransactions = mysqlTable("paymentTransactions", {
  id: int("id").autoincrement().primaryKey(),
  trackingId: varchar("trackingId", { length: 100 }).notNull().unique(),
  merchantReference: varchar("merchantReference", { length: 150 }),
  subjectType: mysqlEnum("subjectType", ["booking", "order", "manual_booking"]).notNull(),
  subjectId: int("subjectId").notNull(),
  manualBookingId: int("manualBookingId"),
  amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
  confirmationCode: varchar("confirmationCode", { length: 100 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

/**
 * ORDERS - Apparel Purchases
 */
export const orders = mysqlTable("orders", {
  id: int("id").autoincrement().primaryKey(),
  clientId: int("clientId").notNull(),
  orderNumber: varchar("orderNumber", { length: 50 }).unique().notNull(),
  subtotal: decimal("subtotal", { precision: 10, scale: 2 }).notNull(),
  tax: decimal("tax", { precision: 10, scale: 2 }).default("0"),
  shippingCost: decimal("shippingCost", { precision: 10, scale: 2 }).default(
    "0"
  ),
  total: decimal("total", { precision: 10, scale: 2 }).notNull(),
  status: mysqlEnum("status", [
    "awaiting_payment",
    "pending",
    "processing",
    "ready_for_delivery",
    "shipped",
    "delivered",
    "cancelled",
  ]).default("pending"),
  shippingAddress: text("shippingAddress"),
  shippingMethod: varchar("shippingMethod", { length: 100 }),
  trackingNumber: varchar("trackingNumber", { length: 100 }),
  contactPhone: varchar("contactPhone", { length: 20 }),
  contactEmail: varchar("contactEmail", { length: 320 }),
  // Offline/admin-recorded sales — mirrors the equivalent bookings columns.
  source: varchar("source", { length: 30 }).default("online"),
  recordedByAdminId: int("recordedByAdminId"),
  offlineReference: varchar("offlineReference", { length: 100 }),
  paymentStatus: varchar("paymentStatus", { length: 30 }).default(
    "awaiting_payment"
  ),
  amountPaid: decimal("amountPaid", { precision: 10, scale: 2 }).default("0"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Order = typeof orders.$inferSelect;
export type InsertOrder = typeof orders.$inferInsert;

/**
 * ORDER ITEMS - Individual items in an apparel order
 */
export const orderItems = mysqlTable("orderItems", {
  id: int("id").autoincrement().primaryKey(),
  orderId: int("orderId").notNull(),
  productId: int("productId").notNull(),
  quantity: int("quantity").notNull(),
  size: varchar("size", { length: 50 }),
  color: varchar("color", { length: 100 }),
  pricePerUnit: decimal("pricePerUnit", { precision: 10, scale: 2 }).notNull(),
  // Historical snapshots — locked at time of purchase, never recalculated
  discountPercent: decimal("discountPercent", { precision: 5, scale: 2 }),
  productionCostSnapshot: decimal("productionCostSnapshot", {
    precision: 10,
    scale: 2,
  }),
  profitSnapshot: decimal("profitSnapshot", { precision: 10, scale: 2 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type OrderItem = typeof orderItems.$inferSelect;
export type InsertOrderItem = typeof orderItems.$inferInsert;

/**
 * ESCROW - Platform-controlled payment holding
 */
export const escrowTransactions = mysqlTable("escrowTransactions", {
  id: int("id").autoincrement().primaryKey(),
  bookingId: int("bookingId"),
  orderId: int("orderId"),
  type: mysqlEnum("type", ["booking", "order"]).notNull(),
  amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
  status: mysqlEnum("status", [
    "pending",
    "held",
    "released_to_host",
    "refunded",
    "disputed",
  ]).default("pending"),
  clientId: int("clientId").notNull(),
  hostId: int("hostId"),
  confirmationTime: timestamp("confirmationTime"),
  releaseTime: timestamp("releaseTime"),
  refundTime: timestamp("refundTime"),
  disputeReason: text("disputeReason"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type EscrowTransaction = typeof escrowTransactions.$inferSelect;
export type InsertEscrowTransaction = typeof escrowTransactions.$inferInsert;

/**
 * NOTIFICATIONS - System notifications for users
 */
export const notifications = mysqlTable("notifications", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  type: varchar("type", { length: 100 }).notNull(), // e.g., "booking_request", "order_shipped"
  title: text("title").notNull(),
  message: text("message"),
  relatedId: int("relatedId"), // ID of related booking/order/etc
  isRead: boolean("isRead").default(false),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = typeof notifications.$inferInsert;

/**
 * REVIEWS & RATINGS - User feedback on stays and rides
 */
export const reviews = mysqlTable("reviews", {
  id: int("id").autoincrement().primaryKey(),
  bookingId: int("bookingId").notNull(),
  clientId: int("clientId").notNull(),
  hostId: int("hostId").notNull(),
  type: mysqlEnum("type", ["stay", "ride"]).notNull(),
  rating: tinyint("rating").notNull(), // 1-5
  comment: text("comment"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Review = typeof reviews.$inferSelect;
export type InsertReview = typeof reviews.$inferInsert;

export const withdrawalRequests = mysqlTable("withdrawalRequests", {
  id: int("id").autoincrement().primaryKey(),
  hostId: int("hostId").notNull(),
  amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
  method: varchar("method", { length: 20 }).notNull(), // "bank" | "mpesa"
  accountDetails: text("accountDetails").notNull(), // JSON string
  status: mysqlEnum("status", [
    "pending",
    "processing",
    "completed",
    "rejected",
  ]).default("pending"),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type WithdrawalRequest = typeof withdrawalRequests.$inferSelect;

/**
 * COMPANY EXPENSES - Manually entered overhead costs for profit tracking
 */
export const companyExpenses = mysqlTable("companyExpenses", {
  id: int("id").autoincrement().primaryKey(),
  category: varchar("category", { length: 100 }).notNull(),
  description: text("description"),
  amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
  date: date("date").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type CompanyExpense = typeof companyExpenses.$inferSelect;
export type InsertCompanyExpense = typeof companyExpenses.$inferInsert;

// ─── REFERRAL SYSTEM ─────────────────────────────────────────────────────────

export const referrals = mysqlTable("referrals", {
  id: int("id").autoincrement().primaryKey(),
  referrerId: int("referrerId").notNull(),
  referredUserId: int("referredUserId").notNull(),
  code: varchar("code", { length: 20 }).notNull(),
  source: varchar("source", { length: 50 }).default("link"),
  ipAddress: varchar("ipAddress", { length: 45 }),
  status: mysqlEnum("status", ["pending", "converted", "flagged"]).default(
    "pending"
  ),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type Referral = typeof referrals.$inferSelect;

export const referralCommissions = mysqlTable("referralCommissions", {
  id: int("id").autoincrement().primaryKey(),
  referralId: int("referralId").notNull(),
  referrerId: int("referrerId").notNull(),
  type: mysqlEnum("type", [
    "booking_stay",
    "booking_ride",
    "order",
    "hosting",
  ]).notNull(),
  entityId: int("entityId").notNull(),
  amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
  rate: decimal("rate", { precision: 5, scale: 3 }).notNull(),
  status: mysqlEnum("status", [
    "pending",
    "cleared",
    "paid",
    "rejected",
    "paused",
  ]).default("pending"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  clearedAt: timestamp("clearedAt"),
  paidAt: timestamp("paidAt"),
});
export type ReferralCommission = typeof referralCommissions.$inferSelect;

export const referralCampaignSettings = mysqlTable("referralCampaignSettings", {
  id: int("id").autoincrement().primaryKey(),
  isActive: boolean("isActive").default(true).notNull(),
  stayRate: decimal("stayRate", { precision: 5, scale: 3 })
    .default("5")
    .notNull(),
  rideRate: decimal("rideRate", { precision: 5, scale: 3 })
    .default("5")
    .notNull(),
  wearRate: decimal("wearRate", { precision: 5, scale: 3 })
    .default("5")
    .notNull(),
  hostingRate: decimal("hostingRate", { precision: 5, scale: 3 })
    .default("5")
    .notNull(),
  minPayout: decimal("minPayout", { precision: 10, scale: 2 })
    .default("500")
    .notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type ReferralCampaignSettings =
  typeof referralCampaignSettings.$inferSelect;

/**
 * MESSAGES - In-app messaging between client and host, only after confirmed payment
 */
export const messages = mysqlTable("messages", {
  id: int("id").autoincrement().primaryKey(),
  bookingId: int("bookingId").notNull(),
  senderId: int("senderId").notNull(),
  senderRole: mysqlEnum("senderRole", ["client", "host"]).notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type Message = typeof messages.$inferSelect;

/**
 * REPORTS - Safety reports from clients or hosts
 */
export const reports = mysqlTable("reports", {
  id: int("id").autoincrement().primaryKey(),
  reporterId: int("reporterId").notNull(),
  targetType: mysqlEnum("targetType", [
    "stay",
    "ride",
    "user",
    "booking",
  ]).notNull(),
  targetId: int("targetId").notNull(),
  reason: varchar("reason", { length: 100 }).notNull(),
  details: text("details"),
  status: mysqlEnum("status", [
    "open",
    "reviewed",
    "resolved",
    "dismissed",
  ]).default("open"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type Report = typeof reports.$inferSelect;

export const referralMilestones = mysqlTable("referralMilestones", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  description: text("description"),
  type: mysqlEnum("type", ["referral_count", "revenue"]).notNull(),
  threshold: decimal("threshold", { precision: 12, scale: 2 }).notNull(),
  bonusAmount: decimal("bonusAmount", { precision: 10, scale: 2 }).default("0"),
  badgeName: varchar("badgeName", { length: 50 }),
  tier: mysqlEnum("tier", ["starter", "verified", "elite", "legend"]).default(
    "starter"
  ),
  sortOrder: int("sortOrder").default(0),
});
export type ReferralMilestone = typeof referralMilestones.$inferSelect;

export const userMilestones = mysqlTable("userMilestones", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  milestoneId: int("milestoneId").notNull(),
  unlockedAt: timestamp("unlockedAt").defaultNow().notNull(),
});
export type UserMilestone = typeof userMilestones.$inferSelect;

export const referralPayouts = mysqlTable("referralPayouts", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
  method: varchar("method", { length: 20 }).notNull(),
  accountDetails: text("accountDetails").notNull(),
  status: mysqlEnum("status", [
    "pending",
    "approved",
    "rejected",
    "paid",
  ]).default("pending"),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type ReferralPayout = typeof referralPayouts.$inferSelect;

export const userDevices = mysqlTable("userDevices", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  deviceHash: varchar("deviceHash", { length: 64 }).notNull(),
  userAgent: text("userAgent"),
  firstSeenAt: timestamp("firstSeenAt").defaultNow().notNull(),
});

/**
 * AFFIX MATCH - Marketplace bidding system
 * Clients post requests, matching hosts submit offers
 */
export const matchRequests = mysqlTable("match_requests", {
  id: int("id").autoincrement().primaryKey(),
  clientId: int("clientId").notNull(),
  type: mysqlEnum("type", ["stay", "ride"]).notNull(),
  location: varchar("location", { length: 255 }),
  checkIn: date("checkIn"),
  checkOut: date("checkOut"),
  preferredCheckInTime: varchar("preferredCheckInTime", { length: 10 }),
  checkOutTime: varchar("checkOutTime", { length: 10 }),
  numberOfGuests: int("numberOfGuests"),
  numberOfBedrooms: int("numberOfBedrooms"),
  numberOfDays: int("numberOfDays"),
  rideStartDate: date("rideStartDate"),
  rideEndDate: date("rideEndDate"),
  pickupTime: varchar("pickupTime", { length: 10 }),
  vehicleType: varchar("vehicleType", { length: 100 }),
  withDriver: tinyint("withDriver").default(0),
  budgetMin: decimal("budgetMin", { precision: 10, scale: 2 }),
  budgetMax: decimal("budgetMax", { precision: 10, scale: 2 }),
  preferredAmenities: text("preferredAmenities"),
  notes: text("notes"),
  status: mysqlEnum("status", [
    "open",
    "receiving_offers",
    "offer_accepted",
    "closed",
    "expired",
  ])
    .default("open")
    .notNull(),
  expiresAt: timestamp("expiresAt"),
  acceptedOfferId: int("acceptedOfferId"),
  maxOffers: int("maxOffers").default(5),
  matchedCount: int("matchedCount").default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type MatchRequest = typeof matchRequests.$inferSelect;

export const matchOffers = mysqlTable("match_offers", {
  id: int("id").autoincrement().primaryKey(),
  requestId: int("requestId").notNull(),
  hostId: int("hostId").notNull(),
  listingId: int("listingId").notNull(),
  listingType: mysqlEnum("listingType", ["stay", "ride"]).notNull(),
  offeredPrice: decimal("offeredPrice", { precision: 10, scale: 2 }).notNull(),
  message: text("message"),
  extras: text("extras"),
  estimatedResponseTime: varchar("estimatedResponseTime", { length: 100 }),
  offerExpiresAt: timestamp("offerExpiresAt"),
  status: mysqlEnum("status", ["pending", "accepted", "rejected", "withdrawn"])
    .default("pending")
    .notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type MatchOffer = typeof matchOffers.$inferSelect;

export const savedCards = mysqlTable("savedCards", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  nickname: varchar("nickname", { length: 100 }).notNull(),
  cardType: mysqlEnum("cardType", [
    "visa",
    "mastercard",
    "amex",
    "discover",
    "other",
  ])
    .notNull()
    .default("visa"),
  last4: varchar("last4", { length: 4 }).notNull(),
  expiryMonth: int("expiryMonth").notNull(),
  expiryYear: int("expiryYear").notNull(),
  flwToken: varchar("flwToken", { length: 255 }),
  flwEmail: varchar("flwEmail", { length: 320 }),
  isDefault: tinyint("isDefault").default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type SavedCard = typeof savedCards.$inferSelect;
