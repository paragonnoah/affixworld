import { config as dotenvConfig } from "dotenv";
dotenvConfig({ override: true }); // override platform env vars so .env takes precedence
import express from "express";
import { createServer } from "http";
import fs from "fs";
import net from "net";
import path from "path";
import { fileURLToPath } from "url";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import compression from "compression";
import { processOnboardingReminders } from "../lib/onboardingReminders";
import { runTrackedJob } from "../lib/jobRunner";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { ENV } from "./env";
import { sdk } from "./sdk";
import * as db from "../db";
import { generateCalendarToken, buildICalFeed } from "../lib/ical";
import { WA_CALL_SCHEMA } from "../lib/whatsappCalls";
import { CALL_SCHEMA } from "../lib/inboxCalls";
import { registerWebhooks } from "../lib/webhooks";
import { PASSWORD_RESET_TOKEN_SCHEMA } from "../lib/passwordResetTokens";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runMigrations() {
  if (!process.env.DATABASE_URL) return;
  try {
    const mysql = await import("mysql2/promise");
    const connection = await mysql.default.createConnection(
      process.env.DATABASE_URL
    );
    // Run raw schema patches — each is idempotent (duplicate column errors silently ignored)
    await connection.execute(CALL_SCHEMA);
    await connection.execute(WA_CALL_SCHEMA);
    await connection.execute(PASSWORD_RESET_TOKEN_SCHEMA);
    const patches = [
      `ALTER TABLE stays ADD COLUMN minimumBookingDays INT NOT NULL DEFAULT 1`,
      `ALTER TABLE rides ADD COLUMN minimumBookingDays INT NOT NULL DEFAULT 1`,
      `ALTER TABLE stays ADD COLUMN platformMarkup DECIMAL(10,2) NOT NULL DEFAULT 0`,
      `ALTER TABLE rides ADD COLUMN platformMarkup DECIMAL(10,2) NOT NULL DEFAULT 0`,
      `ALTER TABLE stays ADD COLUMN pricingModel ENUM('commission_deducted','net_rate') NOT NULL DEFAULT 'commission_deducted'`,
      `ALTER TABLE rides ADD COLUMN pricingModel ENUM('commission_deducted','net_rate') NOT NULL DEFAULT 'commission_deducted'`,
      `UPDATE stays SET pricePerNight=ROUND(pricePerNight * 0.90,2), compareAtPrice=IF(compareAtPrice IS NULL,NULL,ROUND(compareAtPrice * 0.90,2)), pricingModel='net_rate' WHERE pricingModel='commission_deducted'`,
      `UPDATE rides SET pricePerDay=ROUND(pricePerDay * 0.90,2), withDriverPrice=IF(withDriverPrice IS NULL,NULL,ROUND(withDriverPrice * 0.90,2)), compareAtPrice=IF(compareAtPrice IS NULL,NULL,ROUND(compareAtPrice * 0.90,2)), pricingModel='net_rate' WHERE pricingModel='commission_deducted'`,
      `ALTER TABLE stays MODIFY COLUMN pricingModel ENUM('commission_deducted','net_rate') NOT NULL DEFAULT 'net_rate'`,
      `ALTER TABLE rides MODIFY COLUMN pricingModel ENUM('commission_deducted','net_rate') NOT NULL DEFAULT 'net_rate'`,
      `ALTER TABLE bookings ADD COLUMN platformMarkup DECIMAL(10,2) NOT NULL DEFAULT 0`,
      `ALTER TABLE bookings ADD COLUMN pricingModel ENUM('commission_deducted','net_rate') NOT NULL DEFAULT 'commission_deducted'`,
      `ALTER TABLE users ADD COLUMN lastSignedIn TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP`,
      `ALTER TABLE stays ADD COLUMN weeklyDiscountPercent DECIMAL(5,2) NULL`,
      `ALTER TABLE stays ADD COLUMN monthlyDiscountPercent DECIMAL(5,2) NULL`,
      `ALTER TABLE stays ADD COLUMN calendarToken VARCHAR(64) NULL`,
      `ALTER TABLE rides ADD COLUMN weeklyDiscountPercent DECIMAL(5,2) NULL`,
      `ALTER TABLE rides ADD COLUMN monthlyDiscountPercent DECIMAL(5,2) NULL`,
      `ALTER TABLE orders MODIFY COLUMN status ENUM('awaiting_payment','pending','processing','ready_for_delivery','shipped','delivered','cancelled') DEFAULT 'pending'`,
      `ALTER TABLE orders ADD COLUMN contactPhone VARCHAR(20) NULL`,
      `ALTER TABLE orders ADD COLUMN contactEmail VARCHAR(320) NULL`,
      `ALTER TABLE users ADD COLUMN referralCode VARCHAR(20) NULL UNIQUE`,
      `ALTER TABLE users ADD COLUMN partnerTier ENUM('starter','verified','elite','legend') NOT NULL DEFAULT 'starter'`,
      `ALTER TABLE users ADD COLUMN referralBalance DECIMAL(12,2) NOT NULL DEFAULT 0`,
      `CREATE TABLE IF NOT EXISTS referrals (id INT AUTO_INCREMENT PRIMARY KEY, referrerId INT NOT NULL, referredUserId INT NOT NULL, code VARCHAR(20) NOT NULL, source VARCHAR(50) DEFAULT 'link', ipAddress VARCHAR(45), status ENUM('pending','converted','flagged') DEFAULT 'pending', createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
      `CREATE TABLE IF NOT EXISTS referralCommissions (id INT AUTO_INCREMENT PRIMARY KEY, referralId INT NOT NULL, referrerId INT NOT NULL, type ENUM('booking_stay','booking_ride','order','hosting') NOT NULL, entityId INT NOT NULL, amount DECIMAL(10,2) NOT NULL, rate DECIMAL(5,3) NOT NULL, status ENUM('pending','cleared','paid','rejected','paused') DEFAULT 'pending', createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, clearedAt TIMESTAMP NULL, paidAt TIMESTAMP NULL)`,
      `CREATE TABLE IF NOT EXISTS referralCampaignSettings (id INT AUTO_INCREMENT PRIMARY KEY, isActive TINYINT(1) NOT NULL DEFAULT 1, stayRate DECIMAL(5,3) NOT NULL DEFAULT 5, rideRate DECIMAL(5,3) NOT NULL DEFAULT 5, wearRate DECIMAL(5,3) NOT NULL DEFAULT 5, hostingRate DECIMAL(5,3) NOT NULL DEFAULT 5, minPayout DECIMAL(10,2) NOT NULL DEFAULT 500, updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`,
      `INSERT IGNORE INTO referralCampaignSettings (id, isActive, stayRate, rideRate, wearRate, hostingRate, minPayout) VALUES (1, 1, 5, 5, 5, 5, 500)`,
      `CREATE TABLE IF NOT EXISTS referralMilestones (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(100) NOT NULL, description TEXT, type ENUM('referral_count','revenue') NOT NULL, threshold DECIMAL(12,2) NOT NULL, bonusAmount DECIMAL(10,2) DEFAULT 0, badgeName VARCHAR(50), tier ENUM('starter','verified','elite','legend') DEFAULT 'starter', sortOrder INT DEFAULT 0)`,
      `CREATE TABLE IF NOT EXISTS userMilestones (id INT AUTO_INCREMENT PRIMARY KEY, userId INT NOT NULL, milestoneId INT NOT NULL, unlockedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE KEY uniq_user_milestone (userId, milestoneId))`,
      `CREATE TABLE IF NOT EXISTS referralPayouts (id INT AUTO_INCREMENT PRIMARY KEY, userId INT NOT NULL, amount DECIMAL(12,2) NOT NULL, method VARCHAR(20) NOT NULL, accountDetails TEXT NOT NULL, status ENUM('pending','approved','rejected','paid') DEFAULT 'pending', notes TEXT, createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`,
      // Seed default milestones
      `INSERT IGNORE INTO referralMilestones (id,name,description,type,threshold,bonusAmount,badgeName,tier,sortOrder) VALUES (1,'First Referral','Welcome to the referral family!','referral_count',1,0,'🌟 First Star','starter',1)`,
      `INSERT IGNORE INTO referralMilestones (id,name,description,type,threshold,bonusAmount,badgeName,tier,sortOrder) VALUES (2,'Rising Star','5 people joined through your link','referral_count',5,500,'⭐ Rising Star','starter',2)`,
      `INSERT IGNORE INTO referralMilestones (id,name,description,type,threshold,bonusAmount,badgeName,tier,sortOrder) VALUES (3,'Verified Partner','10 successful referrals — you are official!','referral_count',10,1000,'✅ Verified Partner','verified',3)`,
      `INSERT IGNORE INTO referralMilestones (id,name,description,type,threshold,bonusAmount,badgeName,tier,sortOrder) VALUES (4,'Elite Partner','50 conversions — the elite tier awaits','referral_count',50,5000,'💎 Elite Partner','elite',4)`,
      `INSERT IGNORE INTO referralMilestones (id,name,description,type,threshold,bonusAmount,badgeName,tier,sortOrder) VALUES (5,'Affix Legend','100 referrals — legendary status','referral_count',100,10000,'👑 Affix Legend','legend',5)`,
      `INSERT IGNORE INTO referralMilestones (id,name,description,type,threshold,bonusAmount,badgeName,tier,sortOrder) VALUES (6,'KSh 50k Club','Generated KSh 50,000 in referral revenue','revenue',50000,1500,'💰 50K Club','verified',6)`,
      `INSERT IGNORE INTO referralMilestones (id,name,description,type,threshold,bonusAmount,badgeName,tier,sortOrder) VALUES (7,'KSh 500k Club','Generated KSh 500,000 in referral revenue','revenue',500000,10000,'🏆 500K Club','elite',7)`,
      `ALTER TABLE rides ADD COLUMN location TEXT NULL`,
      `ALTER TABLE rides ADD COLUMN latitude DECIMAL(10,8) NULL`,
      `ALTER TABLE rides ADD COLUMN longitude DECIMAL(11,8) NULL`,
      `CREATE TABLE IF NOT EXISTS userDevices (id INT AUTO_INCREMENT PRIMARY KEY, userId INT NOT NULL, deviceHash VARCHAR(64) NOT NULL, userAgent TEXT, firstSeenAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE KEY uniq_user_device (userId, deviceHash))`,
      // booking notes + response timestamp (migration 0007)
      `ALTER TABLE bookings ADD COLUMN clientNotes TEXT NULL`,
      `ALTER TABLE bookings ADD COLUMN respondedAt TIMESTAMP NULL`,
      // messages table (migration 0008)
      `CREATE TABLE IF NOT EXISTS messages (id INT AUTO_INCREMENT PRIMARY KEY, bookingId INT NOT NULL, senderId INT NOT NULL, senderRole ENUM('client','host') NOT NULL, body TEXT NOT NULL, createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
      // reports table (migration 0008)
      `CREATE TABLE IF NOT EXISTS reports (id INT AUTO_INCREMENT PRIMARY KEY, reporterId INT NOT NULL, targetType ENUM('stay','ride','user','booking') NOT NULL, targetId INT NOT NULL, reason VARCHAR(100) NOT NULL, details TEXT, status ENUM('open','reviewed','resolved','dismissed') DEFAULT 'open', createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
      // Affix Match — marketplace bidding system
      `CREATE TABLE IF NOT EXISTS match_requests (id INT AUTO_INCREMENT PRIMARY KEY, clientId INT NOT NULL, type ENUM('stay','ride') NOT NULL, location VARCHAR(255) NULL, checkIn DATE NULL, checkOut DATE NULL, numberOfGuests INT NULL, numberOfDays INT NULL, vehicleType VARCHAR(100) NULL, withDriver TINYINT(1) DEFAULT 0, budgetMin DECIMAL(10,2) NULL, budgetMax DECIMAL(10,2) NULL, preferredAmenities TEXT NULL, notes TEXT NULL, status ENUM('open','receiving_offers','offer_accepted','closed','expired') NOT NULL DEFAULT 'open', expiresAt TIMESTAMP NULL, acceptedOfferId INT NULL, maxOffers INT DEFAULT 5, createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`,
      `CREATE TABLE IF NOT EXISTS match_offers (id INT AUTO_INCREMENT PRIMARY KEY, requestId INT NOT NULL, hostId INT NOT NULL, listingId INT NOT NULL, listingType ENUM('stay','ride') NOT NULL, offeredPrice DECIMAL(10,2) NOT NULL, message TEXT NULL, extras TEXT NULL, estimatedResponseTime VARCHAR(100) NULL, status ENUM('pending','accepted','rejected','withdrawn') NOT NULL DEFAULT 'pending', createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`,
      `CREATE UNIQUE INDEX IF NOT EXISTS uniq_host_request ON match_offers (hostId, requestId)`,
      `ALTER TABLE rides ADD COLUMN vehicleType VARCHAR(100) NULL`,
      `ALTER TABLE rides ADD COLUMN numberOfSeats INT NULL`,
      `ALTER TABLE match_requests ADD COLUMN preferredCheckInTime VARCHAR(10) NULL`,
      `ALTER TABLE match_requests ADD COLUMN checkOutTime VARCHAR(10) NULL`,
      `ALTER TABLE match_requests ADD COLUMN numberOfBedrooms INT NULL`,
      `ALTER TABLE match_requests ADD COLUMN rideStartDate DATE NULL`,
      `ALTER TABLE match_requests ADD COLUMN rideEndDate DATE NULL`,
      `ALTER TABLE match_requests ADD COLUMN pickupTime VARCHAR(10) NULL`,
      `CREATE TABLE IF NOT EXISTS appSettings (id INT AUTO_INCREMENT PRIMARY KEY, \`key\` VARCHAR(100) NOT NULL UNIQUE, value TEXT, updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`,
      `CREATE TABLE IF NOT EXISTS inboxMessages (id INT AUTO_INCREMENT PRIMARY KEY, channel ENUM('whatsapp','facebook','sms') NOT NULL, senderId VARCHAR(255) NOT NULL, senderName VARCHAR(255), message TEXT NOT NULL, direction ENUM('in','out') NOT NULL DEFAULT 'in', status ENUM('unread','read','replied') DEFAULT 'unread', parentId INT NULL, rawPayload TEXT, createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
      `CREATE TABLE IF NOT EXISTS waCampaigns (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255) NOT NULL, messagePreview TEXT, templateName VARCHAR(100), total INT NOT NULL DEFAULT 0, sent INT NOT NULL DEFAULT 0, delivered INT NOT NULL DEFAULT 0, readCount INT NOT NULL DEFAULT 0, failed INT NOT NULL DEFAULT 0, costUsd DECIMAL(10,4) NOT NULL DEFAULT 0, costKes DECIMAL(10,2) NOT NULL DEFAULT 0, status ENUM('running','completed','failed') NOT NULL DEFAULT 'running', createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`,
      `CREATE TABLE IF NOT EXISTS waMessages (id INT AUTO_INCREMENT PRIMARY KEY, campaignId INT NULL, phone VARCHAR(30) NOT NULL, wamid VARCHAR(255) NULL UNIQUE, status ENUM('queued','sent','delivered','read','failed') NOT NULL DEFAULT 'queued', errorCode VARCHAR(50) NULL, sentAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, deliveredAt TIMESTAMP NULL, readAt TIMESTAMP NULL, failedAt TIMESTAMP NULL)`,
      `CREATE TABLE IF NOT EXISTS waDeliveryReceipts (wamid VARCHAR(255) PRIMARY KEY, deliveryStatus ENUM('sent','delivered','read','failed') NOT NULL, deliveryError TEXT NULL, receivedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`,
      `CREATE TABLE IF NOT EXISTS waContacts (id INT AUTO_INCREMENT PRIMARY KEY, phone VARCHAR(30) NOT NULL UNIQUE, name VARCHAR(255), tags VARCHAR(500), optedIn TINYINT(1) NOT NULL DEFAULT 1, source VARCHAR(50) DEFAULT 'manual', createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`,
      `CREATE TABLE IF NOT EXISTS waContactLists (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255) NOT NULL, description TEXT, createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
      `CREATE TABLE IF NOT EXISTS cartItems (id INT AUTO_INCREMENT PRIMARY KEY, userId INT NOT NULL, productId INT NOT NULL, quantity INT NOT NULL DEFAULT 1, size VARCHAR(50), color VARCHAR(100), customMeasurements TEXT, notes TEXT, selectedComponentIds TEXT, createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, UNIQUE KEY uniq_cart_item (userId, productId, size, color))`,
      `CREATE TABLE IF NOT EXISTS accountInvites (id INT AUTO_INCREMENT PRIMARY KEY, userId INT NOT NULL, tokenHash VARCHAR(64) NOT NULL UNIQUE, expiresAt DATETIME NOT NULL, usedAt DATETIME NULL, createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX idx_invite_user (userId))`,
      `ALTER TABLE bookings ADD COLUMN source VARCHAR(30) NOT NULL DEFAULT 'online'`,
      `ALTER TABLE bookings ADD COLUMN recordedByAdminId INT NULL`,
      `ALTER TABLE bookings ADD COLUMN offlineReference VARCHAR(100) NULL`,
      `ALTER TABLE bookings ADD COLUMN paymentStatus VARCHAR(30) NOT NULL DEFAULT 'awaiting_payment'`,
      `ALTER TABLE bookings ADD COLUMN amountPaid DECIMAL(10,2) NOT NULL DEFAULT 0`,
      `CREATE TABLE IF NOT EXISTS bookingInvoices (id INT AUTO_INCREMENT PRIMARY KEY, bookingId INT NOT NULL UNIQUE, invoiceNumber VARCHAR(60) NOT NULL UNIQUE, publicToken VARCHAR(64) NOT NULL UNIQUE, totalAmount DECIMAL(10,2) NOT NULL, amountPaid DECIMAL(10,2) NOT NULL DEFAULT 0, status VARCHAR(30) NOT NULL DEFAULT 'awaiting_payment', issuedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`,
      `CREATE TABLE IF NOT EXISTS onboardingReminders (id INT AUTO_INCREMENT PRIMARY KEY, bookingId INT NOT NULL, userId INT NOT NULL, recipientRole VARCHAR(20) NOT NULL, listingType VARCHAR(20) NULL, listingId INT NULL, stage INT NOT NULL DEFAULT 0, nextSendAt DATETIME NOT NULL, completedAt DATETIME NULL, createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX idx_due_reminders (nextSendAt, completedAt))`,
      `CREATE TABLE IF NOT EXISTS waContactListMembers (id INT AUTO_INCREMENT PRIMARY KEY, listId INT NOT NULL, contactId INT NOT NULL, UNIQUE KEY uniq_list_contact (listId, contactId))`,
      `CREATE TABLE IF NOT EXISTS inboxMessageHidden (messageId INT NOT NULL, userId INT NOT NULL, PRIMARY KEY (messageId, userId))`,
      // inbox enhancements: rich message types, media, delivery tracking
      `ALTER TABLE inboxMessages ADD COLUMN messageType VARCHAR(50) NULL`,
      `ALTER TABLE inboxMessages ADD COLUMN mediaId VARCHAR(255) NULL`,
      `ALTER TABLE inboxMessages ADD COLUMN wamid VARCHAR(255) NULL`,
      `ALTER TABLE inboxMessages ADD COLUMN deliveryError TEXT NULL`,
      `ALTER TABLE inboxMessages ADD COLUMN deliveryStatus ENUM('sent','delivered','read','failed') NULL`,
      // Unified invoicing/payments — bookingInvoices & onboardingReminders now cover Royale Wear orders too
      `ALTER TABLE bookingInvoices MODIFY COLUMN bookingId INT NULL`,
      `ALTER TABLE bookingInvoices ADD COLUMN orderId INT NULL`,
      `ALTER TABLE bookingInvoices ADD COLUMN subjectType ENUM('booking','order') NOT NULL DEFAULT 'booking'`,
      `ALTER TABLE bookingInvoices ADD UNIQUE KEY uniq_invoice_order (orderId)`,
      `ALTER TABLE onboardingReminders MODIFY COLUMN bookingId INT NULL`,
      `ALTER TABLE onboardingReminders ADD COLUMN orderId INT NULL`,
      `ALTER TABLE onboardingReminders ADD COLUMN subjectType ENUM('booking','order','listing') NOT NULL DEFAULT 'booking'`,
      // Host+listing-only offline records (no client/booking) — reminders with neither bookingId nor orderId
      `ALTER TABLE onboardingReminders MODIFY COLUMN subjectType ENUM('booking','order','listing') NOT NULL DEFAULT 'booking'`,
      `CREATE TABLE IF NOT EXISTS paymentTransactions (id INT AUTO_INCREMENT PRIMARY KEY, trackingId VARCHAR(100) NOT NULL UNIQUE, merchantReference VARCHAR(150) NULL, subjectType ENUM('booking','order') NOT NULL, subjectId INT NOT NULL, amount DECIMAL(10,2) NOT NULL, confirmationCode VARCHAR(100) NULL, createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
      `CREATE TABLE IF NOT EXISTS manualBookings (id INT AUTO_INCREMENT PRIMARY KEY, clientId INT NOT NULL, reference VARCHAR(100) NULL, notes TEXT NULL, ccEmailsJson JSON NULL, currency VARCHAR(3) NOT NULL DEFAULT 'KES', totalAmount DECIMAL(10,2) NOT NULL, paymentStatus VARCHAR(30) NOT NULL DEFAULT 'awaiting_payment', amountPaid DECIMAL(10,2) NOT NULL DEFAULT 0, status VARCHAR(30) NOT NULL DEFAULT 'active', source VARCHAR(30) NOT NULL DEFAULT 'offline_pos', recordedByAdminId INT NOT NULL, createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`,
      `CREATE TABLE IF NOT EXISTS manualBookingItems (id INT AUTO_INCREMENT PRIMARY KEY, manualBookingId INT NOT NULL, description VARCHAR(255) NOT NULL, startAt DATETIME NULL, endAt DATETIME NULL, timezone VARCHAR(64) NOT NULL DEFAULT 'Africa/Nairobi', quantity INT NOT NULL, unitPrice DECIMAL(10,2) NOT NULL, lineTotal DECIMAL(10,2) NOT NULL, notes TEXT NULL, sortOrder INT NOT NULL DEFAULT 0, createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX idx_manual_item_booking (manualBookingId))`,
      `ALTER TABLE bookingInvoices MODIFY COLUMN subjectType ENUM('booking','order','manual_booking') NOT NULL DEFAULT 'booking'`,
      `ALTER TABLE bookingInvoices ADD COLUMN manualBookingId INT NULL`,
      `ALTER TABLE bookingInvoices ADD UNIQUE KEY uniq_invoice_manual_booking (manualBookingId)`,
      `ALTER TABLE paymentTransactions MODIFY COLUMN subjectType ENUM('booking','order','manual_booking') NOT NULL`,
      `ALTER TABLE paymentTransactions ADD COLUMN manualBookingId INT NULL`,
      `ALTER TABLE orders ADD COLUMN source VARCHAR(30) NULL DEFAULT 'online'`,
      `ALTER TABLE orders ADD COLUMN recordedByAdminId INT NULL`,
      `ALTER TABLE orders ADD COLUMN offlineReference VARCHAR(100) NULL`,
      `ALTER TABLE orders ADD COLUMN paymentStatus VARCHAR(30) NULL DEFAULT 'awaiting_payment'`,
      `ALTER TABLE orders ADD COLUMN amountPaid DECIMAL(10,2) NULL DEFAULT 0`,
      `CREATE TABLE IF NOT EXISTS infrastructureJobRuns (id BIGINT AUTO_INCREMENT PRIMARY KEY, jobName VARCHAR(100) NOT NULL, status ENUM('running','succeeded','failed') NOT NULL, error TEXT NULL, startedAt DATETIME NOT NULL, finishedAt DATETIME NULL, INDEX idx_job_name_started (jobName,startedAt), INDEX idx_job_status_started (status,startedAt))`,
      `CREATE TABLE IF NOT EXISTS emailDeliveryLogs (id BIGINT AUTO_INCREMENT PRIMARY KEY, recipient VARCHAR(320) NOT NULL, subject VARCHAR(500) NOT NULL, status ENUM('sent','failed') NOT NULL, providerMessageId VARCHAR(255) NULL, error TEXT NULL, createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX idx_email_status_created (status,createdAt), INDEX idx_email_recipient_created (recipient,createdAt))`,
      `CREATE TABLE IF NOT EXISTS adminAuditLogs (id BIGINT AUTO_INCREMENT PRIMARY KEY, actorUserId INT NOT NULL, action VARCHAR(255) NOT NULL, status ENUM('succeeded','failed') NOT NULL, error VARCHAR(1000) NULL, createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX idx_audit_actor_created (actorUserId,createdAt), INDEX idx_audit_action_created (action,createdAt))`,
      `CREATE INDEX idx_bookings_client_created ON bookings (clientId,createdAt)`,
      `CREATE INDEX idx_bookings_host_created ON bookings (hostId,createdAt)`,
      `CREATE INDEX idx_bookings_status_dates ON bookings (status,startDate,endDate)`,
      `CREATE INDEX idx_orders_client_created ON orders (clientId,createdAt)`,
      `CREATE INDEX idx_orders_payment_created ON orders (paymentStatus,createdAt)`,
      `CREATE INDEX idx_stays_status_created ON stays (status,createdAt)`,
      `CREATE INDEX idx_rides_status_created ON rides (status,createdAt)`,
      `CREATE INDEX idx_apparel_status_created ON apparelProducts (status,createdAt)`,
    ];
    for (const sql of patches) {
      try {
        await connection.execute(sql);
      } catch {
        /* already exists — safe to ignore */
      }
    }
    try {
      const { drizzle } = await import("drizzle-orm/mysql2");
      const { migrate } = await import("drizzle-orm/mysql2/migrator");
      const mdb = drizzle(connection);
      const migrationsFolder = path.join(__dirname, "..", "drizzle");
      await migrate(mdb, { migrationsFolder });
      console.log("[migrate] Schema up to date");
    } catch (err: any) {
      console.error("[migrate] drizzle migrate failed:", err?.message ?? err);
    }
    // Raw patches intentionally tolerate duplicate-column/index errors, but the
    // manual-booking feature must never start against a half-applied schema.
    const [manualSchemaRows] = (await connection.execute(
      `SELECT TABLE_NAME tableName,COLUMN_NAME columnName,COLUMN_TYPE columnType
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA=DATABASE()
         AND TABLE_NAME IN ('manualBookings','manualBookingItems','bookingInvoices','paymentTransactions')`
    )) as any;
    const schemaColumns = new Map<string, string>(
      (manualSchemaRows as any[]).map(row => [
        `${row.tableName}:${row.columnName}`,
        String(row.columnType || "").toLowerCase(),
      ])
    );
    const requiredManualColumns = [
      "manualBookings:id",
      "manualBookings:clientId",
      "manualBookings:totalAmount",
      "manualBookings:status",
      "manualBookingItems:manualBookingId",
      "manualBookingItems:lineTotal",
      "bookingInvoices:manualBookingId",
      "bookingInvoices:subjectType",
      "paymentTransactions:manualBookingId",
      "paymentTransactions:subjectType",
    ];
    const missingManualColumns = requiredManualColumns.filter(
      key => !schemaColumns.has(key)
    );
    const invoiceEnumReady = schemaColumns
      .get("bookingInvoices:subjectType")
      ?.includes("manual_booking");
    const transactionEnumReady = schemaColumns
      .get("paymentTransactions:subjectType")
      ?.includes("manual_booking");
    if (
      missingManualColumns.length ||
      !invoiceEnumReady ||
      !transactionEnumReady
    ) {
      const schemaError: any = new Error(
        `[manual-booking-schema] Database migration is incomplete. Missing columns: ${missingManualColumns.join(", ") || "none"}; bookingInvoices enum ready: ${Boolean(invoiceEnumReady)}; paymentTransactions enum ready: ${Boolean(transactionEnumReady)}.`
      );
      schemaError.code = "MANUAL_BOOKING_SCHEMA_NOT_READY";
      throw schemaError;
    }
    console.log("[migrate] Manual-booking schema readiness verified");
    await connection.end();
  } catch (err: any) {
    if (err?.code === "MANUAL_BOOKING_SCHEMA_NOT_READY") throw err;
    console.error(
      "[migrate] Failed (server will start anyway):",
      err?.message ?? err
    );
  }
}

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  await runMigrations();
  try {
    const activated = await db.activateCompleteDraftListings();
    if (activated.stays || activated.rides || activated.wear)
      console.log("[listings] activated completed drafts", activated);
  } catch (error) {
    console.warn(
      "[listings] draft activation failed",
      error instanceof Error ? error.message : error
    );
  }
  const app = express();
  const server = createServer(app);

  // Trust the LiteSpeed/Nginx reverse proxy in front of us
  app.set("trust proxy", 1);

  // Keep external callbacks compatible while consolidating public traffic and
  // search indexing on the current domain.
  app.use((req, res, next) => {
    const isOldDomain =
      req.hostname === "affix-stay-ride.com" ||
      req.hostname === "www.affix-stay-ride.com";
    const isPublicPage =
      (req.method === "GET" || req.method === "HEAD") &&
      !req.path.startsWith("/api/");
    if (isOldDomain && isPublicPage) {
      return res.redirect(301, `https://affixworld.com${req.originalUrl}`);
    }
    next();
  });

  // ── Security & performance middleware ──────────────────────────────────────
  app.use(
    helmet({
      contentSecurityPolicy: ENV.isProduction
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: [
                "'self'",
                "'unsafe-inline'",
                "'unsafe-eval'",
                "https://accounts.google.com",
                "https://apis.google.com",
                "https://www.googletagmanager.com",
              ],
              styleSrc: [
                "'self'",
                "'unsafe-inline'",
                "https://fonts.googleapis.com",
              ],
              fontSrc: ["'self'", "https://fonts.gstatic.com"],
              imgSrc: ["'self'", "data:", "blob:", "https:", "http:"],
              connectSrc: [
                "'self'",
                "https://accounts.google.com",
                "https://people.googleapis.com",
                "https://graph.facebook.com",
                "https://api.africastalking.com",
              ],
              mediaSrc: ["'self'", "blob:"],
              frameSrc: ["'self'", "https://accounts.google.com"],
            },
          }
        : false,
      crossOriginEmbedderPolicy: false,
    })
  );
  app.use(
    cors({
      origin: ENV.isProduction
        ? [
            "https://affixworld.com",
            "https://www.affixworld.com",
            "https://affix.world",
            "https://www.affix.world",
            "https://affix-stay-ride.com",
            "https://www.affix-stay-ride.com",
          ]
        : true,
      credentials: true,
    })
  );
  app.use(compression());

  // Call signaling polls are limited separately; normal API limits still apply to creation.
  const isCallSignaling = (req: express.Request) =>
    /^(?:\/calls\.(info|join|signal|poll|end)|\/waCalls\.(incoming|poll))$/.test(
      req.path
    );
  app.use(
    "/api/trpc",
    rateLimit({
      windowMs: 60 * 1000,
      max: 240,
      skip: req => !isCallSignaling(req),
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  // Rate limiting on ordinary API routes
  app.use(
    "/api/trpc",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 200,
      skip: isCallSignaling,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: "Too many requests, please try again later." },
    })
  );

  // Stricter limit on auth routes to prevent brute force
  app.use(
    ["/api/trpc/auth.login", "/api/trpc/auth.register"],
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 20,
      message: { error: "Too many login attempts, please try again later." },
    })
  );

  // Very strict limit on password reset and OTP routes
  app.use(
    [
      "/api/trpc/auth.forgotPassword",
      "/api/trpc/auth.resetPassword",
      "/api/trpc/auth.sendOtp",
      "/api/trpc/auth.verifyOtp",
      "/api/trpc/auth.requestPasswordSetup",
    ],
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 5,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: "Too many attempts, please try again later." },
    })
  );

  // ── Health check ──────────────────────────────────────────────────────────
  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
    });
  });
  app.get("/ready", async (_req, res) => {
    try {
      const pool = await db.getRawPoolExport();
      if (!pool) throw new Error("Database unavailable");
      const started = Date.now();
      await pool.execute("SELECT 1");
      res.json({
        status: "ready",
        databaseLatencyMs: Date.now() - started,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      res
        .status(503)
        .json({
          status: "not-ready",
          error: error instanceof Error ? error.message : String(error),
        });
    }
  });

  // ── Debug log collector ────────────────────────────────────────────────────
  const LOG_DIR = path.join(__dirname, "..", "..", ".affix-logs");
  const MAX_LOG_SIZE = 1 * 1024 * 1024;
  app.post(
    "/_affix/logs",
    rateLimit({
      windowMs: 60 * 1000,
      max: 10,
      standardHeaders: true,
      legacyHeaders: false,
    }),
    (req, res) => {
      try {
        const payload = req.body;
        if (!payload || typeof payload !== "object")
          return res.json({ success: true });
        if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });
        const write = (name: string, entries: unknown[]) => {
          if (!entries?.length) return;
          const logPath = path.join(LOG_DIR, name);
          const lines =
            entries
              .map(e => `[${new Date().toISOString()}] ${JSON.stringify(e)}`)
              .join("\n") + "\n";
          fs.appendFileSync(logPath, lines, "utf-8");
          try {
            if (fs.statSync(logPath).size > MAX_LOG_SIZE) {
              const all = fs.readFileSync(logPath, "utf-8").split("\n");
              fs.writeFileSync(
                logPath,
                all.slice(-Math.floor(all.length / 2)).join("\n"),
                "utf-8"
              );
            }
          } catch {
            /* ignore */
          }
        };
        write("browserConsole.log", payload.consoleLogs);
        write("networkRequests.log", payload.networkRequests);
        write("sessionReplay.log", payload.sessionEvents);
        res.json({ success: true });
      } catch {
        res.json({ success: true });
      }
    }
  );

  // 35MB allows base64-encoded image uploads (20MB image ≈ 28MB JSON across 3 variants).
  // A path-specific middleware was used before but httpBatchLink could batch the upload
  // with other requests, changing the URL and bypassing it. Global limit is simpler.
  app.use(
    express.json({
      limit: "35mb",
      verify: (req, _res, buffer) => {
        if (req.url?.split("?")[0] === "/api/webhooks/facebook")
          (req as any).rawBody = Buffer.from(buffer);
      },
    })
  );
  app.use(express.urlencoded({ limit: "35mb", extended: true }));

  app.post(
    "/api/telemetry",
    rateLimit({ windowMs: 60_000, max: 60 }),
    (req, res) => {
      const events = Array.isArray(req.body?.events)
        ? req.body.events.slice(0, 20)
        : [];
      const safe = events
        .filter((event: unknown) => event && typeof event === "object")
        .map((event: any) => ({
          type: String(event.type ?? "unknown").slice(0, 20),
          name: event.name ? String(event.name).slice(0, 40) : undefined,
          value: Number.isFinite(Number(event.value))
            ? Number(event.value)
            : undefined,
          message: event.message
            ? String(event.message).slice(0, 500)
            : undefined,
          path: event.path ? String(event.path).slice(0, 300) : undefined,
          at: event.at ? String(event.at).slice(0, 40) : undefined,
        }));
      if (safe.length > 0)
        console.info("[client-telemetry]", JSON.stringify(safe));
      res.status(202).json({ accepted: safe.length });
    }
  );
  registerStorageProxy(app);
  registerOAuthRoutes(app);

  // Image proxy — fetches external images server-side to bypass CORS (used for WhatsApp template previews)
  app.get("/api/proxy-image", async (req, res) => {
    const url = req.query.url as string;
    if (!url || !/^https?:\/\//.test(url))
      return res.status(400).send("Invalid URL");
    // Only allow trusted domains
    const allowed = [
      "scontent.whatsapp.net",
      "scontent.fbcdn.net",
      "cdn.whatsapp.net",
      "affixworld.com",
      "affix-stay-ride.com",
    ];
    const host = new URL(url).hostname;
    if (!allowed.some(d => host.endsWith(d)))
      return res.status(403).send("Forbidden");
    try {
      const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
      if (!r.ok) return res.status(r.status).send("Fetch failed");
      const ct = r.headers.get("content-type") ?? "image/jpeg";
      res.setHeader("Content-Type", ct);
      res.setHeader("Cache-Control", "public, max-age=86400");
      const buf = await r.arrayBuffer();
      res.send(Buffer.from(buf));
    } catch {
      res.status(500).send("Proxy error");
    }
  });

  registerWebhooks(app);

  // Inbox media proxy — fetches WhatsApp media with auth headers and streams to browser
  app.get("/api/inbox/media/:mediaId", async (req, res) => {
    try {
      const user = await sdk.authenticateRequest(req);
      if (user.role !== "admin") {
        res.status(403).send("Forbidden");
        return;
      }
    } catch {
      res.status(401).send("Unauthorized");
      return;
    }
    const mediaId = req.params.mediaId;
    const waToken = process.env.WHATSAPP_ACCESS_TOKEN;
    if (!waToken) {
      res.status(500).send("WA not configured");
      return;
    }
    try {
      const metaR = await fetch(`https://graph.facebook.com/v18.0/${mediaId}`, {
        headers: { Authorization: `Bearer ${waToken}` },
      });
      if (!metaR.ok) {
        res.status(404).send("Media not found");
        return;
      }
      const meta = (await metaR.json()) as any;
      const mediaUrl = meta.url;
      if (!mediaUrl) {
        res.status(404).send("No URL");
        return;
      }
      const mediaR = await fetch(mediaUrl, {
        headers: { Authorization: `Bearer ${waToken}` },
      });
      if (!mediaR.ok) {
        res.status(404).send("Could not download media");
        return;
      }
      const ct = mediaR.headers.get("content-type") ?? "image/jpeg";
      res.setHeader("Content-Type", ct);
      res.setHeader("Cache-Control", "public, max-age=3600");
      const buf = await mediaR.arrayBuffer();
      res.send(Buffer.from(buf));
    } catch (e: any) {
      console.error("[inbox-media]", e?.message);
      res.status(500).send("Proxy error");
    }
  });

  // Sitemap — dynamic XML with all active listings
  app.get("/sitemap.xml", async (_req, res) => {
    try {
      const [stays, rides] = await Promise.all([
        db.getAllStays(),
        db.getAllRides(),
      ]);
      const today = new Date().toISOString().split("T")[0];
      const SITE = "https://affixworld.com";

      const staticPaths = [
        { path: "/", freq: "daily", priority: "1.0" },
        { path: "/stays", freq: "daily", priority: "0.9" },
        { path: "/rides", freq: "daily", priority: "0.9" },
        { path: "/apparel", freq: "weekly", priority: "0.8" },
      ];

      const urlTag = (loc: string, freq: string, pri: string) =>
        `  <url><loc>${loc}</loc><lastmod>${today}</lastmod><changefreq>${freq}</changefreq><priority>${pri}</priority></url>`;

      const lines = [
        `<?xml version="1.0" encoding="UTF-8"?>`,
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
        ...staticPaths.map(p => urlTag(`${SITE}${p.path}`, p.freq, p.priority)),
        ...(stays as any[])
          .filter(s => s.status === "active")
          .map(s => urlTag(`${SITE}/stays/${s.id}`, "weekly", "0.7")),
        ...(rides as any[])
          .filter(r => r.status === "active")
          .map(r => urlTag(`${SITE}/rides/${r.id}`, "weekly", "0.7")),
        `</urlset>`,
      ];

      res.setHeader("Content-Type", "application/xml");
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.send(lines.join("\n"));
    } catch {
      res.status(500).send("<?xml version='1.0'?><urlset/>");
    }
  });

  // iCal export — public endpoint (token acts as auth)
  app.get("/api/calendar/:stayId/:tokenFile", async (req, res) => {
    try {
      const stayId = parseInt(req.params.stayId);
      const token = req.params.tokenFile.replace(/\.ics$/, "");
      if (!stayId || !token) return res.status(400).send("Invalid request");

      const stay = await db.getStayById(stayId);
      if (!stay) return res.status(404).send("Not found");

      const expectedToken = generateCalendarToken(stayId);
      const storedToken = (stay as any).calendarToken;
      if (token !== expectedToken && token !== storedToken) {
        return res.status(403).send("Invalid token");
      }

      const bookingsList = await db.getConfirmedBookingsForStay(stayId);
      const blockedRanges = bookingsList.map((b: any) => ({
        start: new Date(b.startDate),
        end: new Date(b.endDate),
        summary: "Booked via Affix",
      }));

      const ical = buildICalFeed({
        stayId,
        title: String(stay.title),
        location: String(stay.location),
        appUrl: process.env.APP_URL ?? "http://localhost:3000",
        blockedRanges,
      });

      res.setHeader("Content-Type", "text/calendar; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="affix-stay-${stayId}.ics"`
      );
      res.send(ical);
    } catch (e) {
      res.status(500).send("Error generating calendar");
    }
  });

  // Location reverse geocode proxy
  app.get("/api/location-reverse", async (req, res) => {
    const lat = String(req.query.lat ?? "");
    const lon = String(req.query.lon ?? "");
    if (!lat || !lon) return res.json({ label: "" });
    try {
      const r = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`,
        {
          headers: { "Accept-Language": "en", "User-Agent": "AffixApp/1.0" },
          signal: AbortSignal.timeout(6000),
        }
      );
      const json: any = await r.json();
      const a = json.address ?? {};
      const parts = [
        a.road || a.neighbourhood || a.suburb || a.village || a.town,
        a.city || a.county || a.state,
        a.country,
      ].filter(Boolean);
      res.json({
        label:
          parts.length >= 2
            ? parts.slice(0, 3).join(", ")
            : json.display_name || "",
      });
    } catch {
      res.json({ label: "" });
    }
  });

  // Location search proxy — avoids browser CORS/rate-limit issues with Photon
  app.get("/api/location-search", async (req, res) => {
    const q = String(req.query.q ?? "").trim();
    if (q.length < 2) return res.json([]);
    try {
      const biased = /kenya/i.test(q) ? q : `${q} Kenya`;
      const r = await fetch(
        `https://photon.komoot.io/api/?q=${encodeURIComponent(biased)}&limit=8&lang=en`,
        { signal: AbortSignal.timeout(6000) }
      );
      const json: any = await r.json();
      const results = (json.features ?? []).map((f: any) => {
        const p = f.properties ?? {};
        const label = [p.name, p.city || p.district || p.county, p.state]
          .filter(Boolean)
          .slice(0, 2)
          .join(", ");
        return {
          label: label || p.name || "Unknown",
          lat: f.geometry.coordinates[1],
          lon: f.geometry.coordinates[0],
        };
      });
      res.json(results);
    } catch {
      res.json([]);
    }
  });

  // Image proxy — serves external CDN images (Airbnb etc.) through our domain to avoid hotlink blocks
  app.get("/api/image-proxy", async (req, res) => {
    const url = String(req.query.url ?? "").trim();
    if (!url || !/^https?:\/\//.test(url))
      return res.status(400).send("Invalid URL");
    // Only allow known image CDNs to prevent abuse
    const allowed = [
      "muscache.com",
      "airbnb.com",
      "cloudinary.com",
      "amazonaws.com",
      "googleusercontent.com",
      "unsplash.com",
      "pexels.com",
    ];
    let parsedImageUrl: URL;
    try {
      parsedImageUrl = new URL(url);
    } catch {
      return res.status(400).send("Invalid URL");
    }
    const urlHostname = parsedImageUrl.hostname;
    const isAllowed = allowed.some(
      domain => urlHostname === domain || urlHostname.endsWith("." + domain)
    );
    if (!isAllowed) return res.status(403).send("Domain not allowed");
    const requestedWidth = Number(req.query.w ?? 0);
    const width = [300, 800, 1600].includes(requestedWidth)
      ? requestedWidth
      : 0;
    if (
      width &&
      (urlHostname === "muscache.com" || urlHostname.endsWith(".muscache.com"))
    ) {
      parsedImageUrl.searchParams.set("im_w", String(width));
    }
    try {
      const imageHeaders = {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "image/webp,image/apng,image/*,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      };
      let r = await fetch(parsedImageUrl.href, {
        headers: {
          ...imageHeaders,
        },
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok && parsedImageUrl.href !== url) {
        r = await fetch(url, {
          headers: imageHeaders,
          signal: AbortSignal.timeout(10000),
        });
      }
      if (!r.ok) return res.status(r.status).send("Upstream error");
      const contentType = r.headers.get("content-type") ?? "image/jpeg";
      if (!contentType.startsWith("image/"))
        return res.status(400).send("Not an image");
      const buffer = Buffer.from(await r.arrayBuffer());
      if (width) {
        try {
          const optimized = await (
            await import("sharp")
          )
            .default(buffer)
            .rotate()
            .resize(width, undefined, {
              fit: "inside",
              withoutEnlargement: true,
            })
            .webp({ quality: 78 })
            .toBuffer();
          res.setHeader("Content-Type", "image/webp");
          res.setHeader("Cache-Control", "public, max-age=2592000, immutable");
          return res.send(optimized);
        } catch (error) {
          console.warn(
            "[image-proxy] resize fallback",
            error instanceof Error ? error.message : error
          );
        }
      }
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=604800");
      res.send(buffer);
    } catch {
      res.status(502).send("Failed to fetch image");
    }
  });

  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
      onError: ({ path, error }) => {
        if (error.code !== "UNAUTHORIZED" && error.code !== "NOT_FOUND") {
          console.error(`[tRPC error] ${path}:`, error.message);
        }
      },
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });

  // Auto-release eligible escrow every 5 minutes
  const runEscrow = () =>
    runTrackedJob("escrow-release", () => db.processEligibleEscrow());
  setTimeout(runEscrow, 30 * 1000);
  setInterval(runEscrow, 5 * 60 * 1000);

  // Auto-delete unpaid orders/bookings older than 72 hours — runs hourly
  const runPurge = () =>
    runTrackedJob("expired-unpaid-purge", () => db.purgeExpiredUnpaid());
  setTimeout(runPurge, 60 * 1000); // initial run 1 min after boot
  setInterval(runPurge, 60 * 60 * 1000); // then every hour

  // Persistent POS onboarding follow-ups. Completion is checked before every send.
  const runOnboardingReminders = () =>
    runTrackedJob("onboarding-reminders", processOnboardingReminders);
  setTimeout(runOnboardingReminders, 2 * 60 * 1000);
  setInterval(runOnboardingReminders, 60 * 60 * 1000);

  // Ensure our app is subscribed to WABA webhooks (so we receive messages alongside WANotifier)
  const ensureWabaSubscription = async () => {
    const wabaId = process.env.WHATSAPP_BUSINESS_ID;
    const token = process.env.WHATSAPP_ACCESS_TOKEN;
    if (!wabaId || !token) return;
    try {
      await fetch(
        `https://graph.facebook.com/v19.0/${wabaId}/subscribed_apps`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: "subscribed_fields=messages,message_deliveries,message_reads,message_reactions,message_template_status_update",
        }
      );
    } catch {}
  };
  setTimeout(ensureWabaSubscription, 5000); // 5s after boot
}

startServer().catch(console.error);
