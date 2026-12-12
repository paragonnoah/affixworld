-- Catches this dev database up to the schema.ts state that predates this task's changes.
-- The drizzle-kit migration journal/snapshots for this DB fell out of sync with schema.ts
-- some time ago (only 3 migrations are recorded as applied in __drizzle_migrations, while
-- schema.ts already reflects ~13 migrations' worth of history), and `drizzle-kit push`
-- crashes against this MariaDB server, so this was hand-written from a live column diff.
-- Applied directly via the mysql client rather than through drizzle-kit.

ALTER TABLE apparelProducts
  ADD COLUMN collectionId int NULL,
  ADD COLUMN type enum('set','item') NULL DEFAULT 'item',
  ADD COLUMN discountPercent decimal(5,2) NULL,
  ADD COLUMN sku varchar(100) NULL,
  ADD COLUMN viewCount int NOT NULL DEFAULT 0,
  ADD COLUMN lastImpressionAt timestamp NULL;
--> statement-breakpoint

ALTER TABLE bookings
  ADD COLUMN platformMarkup decimal(10,2) NOT NULL DEFAULT '0',
  ADD COLUMN clientNotes text NULL,
  ADD COLUMN source varchar(30) NULL DEFAULT 'online',
  ADD COLUMN recordedByAdminId int NULL,
  ADD COLUMN offlineReference varchar(100) NULL,
  ADD COLUMN paymentStatus varchar(30) NULL DEFAULT 'awaiting_payment',
  ADD COLUMN amountPaid decimal(10,2) NULL DEFAULT '0',
  ADD COLUMN respondedAt timestamp NULL;
--> statement-breakpoint

ALTER TABLE hostProfiles
  ADD COLUMN bankName text NULL,
  ADD COLUMN accountName text NULL,
  ADD COLUMN mpesaPhone varchar(20) NULL,
  ADD COLUMN preferredPayoutMethod enum('bank','mpesa') NULL DEFAULT 'mpesa';
--> statement-breakpoint

ALTER TABLE orderItems
  ADD COLUMN discountPercent decimal(5,2) NULL,
  ADD COLUMN productionCostSnapshot decimal(10,2) NULL,
  ADD COLUMN profitSnapshot decimal(10,2) NULL;
--> statement-breakpoint

ALTER TABLE orders
  MODIFY COLUMN status enum('awaiting_payment','pending','processing','ready_for_delivery','shipped','delivered','cancelled') DEFAULT 'pending',
  ADD COLUMN contactPhone varchar(20) NULL,
  ADD COLUMN contactEmail varchar(320) NULL;
--> statement-breakpoint

ALTER TABLE rides
  ADD COLUMN minimumBookingDays int NOT NULL DEFAULT 1,
  ADD COLUMN platformMarkup decimal(10,2) NOT NULL DEFAULT '0',
  ADD COLUMN location text NULL,
  ADD COLUMN latitude decimal(10,8) NULL,
  ADD COLUMN longitude decimal(11,8) NULL,
  ADD COLUMN vehicleType varchar(100) NULL,
  ADD COLUMN numberOfSeats int NULL,
  ADD COLUMN viewCount int NOT NULL DEFAULT 0,
  ADD COLUMN lastImpressionAt timestamp NULL;
--> statement-breakpoint

ALTER TABLE stays
  ADD COLUMN minimumBookingDays int NOT NULL DEFAULT 1,
  ADD COLUMN platformMarkup decimal(10,2) NOT NULL DEFAULT '0',
  ADD COLUMN viewCount int NOT NULL DEFAULT 0,
  ADD COLUMN lastImpressionAt timestamp NULL;
--> statement-breakpoint

ALTER TABLE users
  ADD COLUMN referralCode varchar(20) NULL,
  ADD COLUMN partnerTier enum('starter','verified','elite','legend') NOT NULL DEFAULT 'starter',
  ADD COLUMN referralBalance decimal(12,2) NOT NULL DEFAULT '0';
--> statement-breakpoint
ALTER TABLE users ADD CONSTRAINT users_referralCode_unique UNIQUE (referralCode);
--> statement-breakpoint

CREATE TABLE accountInvites (
  id int NOT NULL AUTO_INCREMENT,
  userId int NOT NULL,
  tokenHash varchar(64) NOT NULL,
  expiresAt datetime NOT NULL,
  usedAt datetime NULL,
  createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY accountInvites_tokenHash_unique (tokenHash)
);
--> statement-breakpoint

CREATE TABLE apparelCollections (
  id int NOT NULL AUTO_INCREMENT,
  name varchar(255) NOT NULL,
  description text NULL,
  coverImages json NULL,
  status enum('draft','active','inactive') NULL DEFAULT 'draft',
  createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);
--> statement-breakpoint

CREATE TABLE match_requests (
  id int NOT NULL AUTO_INCREMENT,
  clientId int NOT NULL,
  type enum('stay','ride') NOT NULL,
  location varchar(255) NULL,
  checkIn date NULL,
  checkOut date NULL,
  preferredCheckInTime varchar(10) NULL,
  checkOutTime varchar(10) NULL,
  numberOfGuests int NULL,
  numberOfBedrooms int NULL,
  numberOfDays int NULL,
  rideStartDate date NULL,
  rideEndDate date NULL,
  pickupTime varchar(10) NULL,
  vehicleType varchar(100) NULL,
  withDriver tinyint NULL DEFAULT 0,
  budgetMin decimal(10,2) NULL,
  budgetMax decimal(10,2) NULL,
  preferredAmenities text NULL,
  notes text NULL,
  status enum('open','receiving_offers','offer_accepted','closed','expired') NOT NULL DEFAULT 'open',
  expiresAt timestamp NULL,
  acceptedOfferId int NULL,
  maxOffers int NULL DEFAULT 5,
  matchedCount int NULL DEFAULT 0,
  createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);
--> statement-breakpoint

CREATE TABLE match_offers (
  id int NOT NULL AUTO_INCREMENT,
  requestId int NOT NULL,
  hostId int NOT NULL,
  listingId int NOT NULL,
  listingType enum('stay','ride') NOT NULL,
  offeredPrice decimal(10,2) NOT NULL,
  message text NULL,
  extras text NULL,
  estimatedResponseTime varchar(100) NULL,
  offerExpiresAt timestamp NULL,
  status enum('pending','accepted','rejected','withdrawn') NOT NULL DEFAULT 'pending',
  createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);
--> statement-breakpoint

CREATE TABLE messages (
  id int NOT NULL AUTO_INCREMENT,
  bookingId int NOT NULL,
  senderId int NOT NULL,
  senderRole enum('client','host') NOT NULL,
  body text NOT NULL,
  createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);
--> statement-breakpoint

CREATE TABLE referralCampaignSettings (
  id int NOT NULL AUTO_INCREMENT,
  isActive boolean NOT NULL DEFAULT true,
  stayRate decimal(5,3) NOT NULL DEFAULT '5',
  rideRate decimal(5,3) NOT NULL DEFAULT '5',
  wearRate decimal(5,3) NOT NULL DEFAULT '5',
  hostingRate decimal(5,3) NOT NULL DEFAULT '5',
  minPayout decimal(10,2) NOT NULL DEFAULT '500',
  updatedAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);
--> statement-breakpoint

CREATE TABLE referralCommissions (
  id int NOT NULL AUTO_INCREMENT,
  referralId int NOT NULL,
  referrerId int NOT NULL,
  type enum('booking_stay','booking_ride','order','hosting') NOT NULL,
  entityId int NOT NULL,
  amount decimal(10,2) NOT NULL,
  rate decimal(5,3) NOT NULL,
  status enum('pending','cleared','paid','rejected','paused') NULL DEFAULT 'pending',
  createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  clearedAt timestamp NULL,
  paidAt timestamp NULL,
  PRIMARY KEY (id)
);
--> statement-breakpoint

CREATE TABLE referralMilestones (
  id int NOT NULL AUTO_INCREMENT,
  name varchar(100) NOT NULL,
  description text NULL,
  type enum('referral_count','revenue') NOT NULL,
  threshold decimal(12,2) NOT NULL,
  bonusAmount decimal(10,2) NULL DEFAULT '0',
  badgeName varchar(50) NULL,
  tier enum('starter','verified','elite','legend') NULL DEFAULT 'starter',
  sortOrder int NULL DEFAULT 0,
  PRIMARY KEY (id)
);
--> statement-breakpoint

CREATE TABLE referralPayouts (
  id int NOT NULL AUTO_INCREMENT,
  userId int NOT NULL,
  amount decimal(12,2) NOT NULL,
  method varchar(20) NOT NULL,
  accountDetails text NOT NULL,
  status enum('pending','approved','rejected','paid') NULL DEFAULT 'pending',
  notes text NULL,
  createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);
--> statement-breakpoint

CREATE TABLE referrals (
  id int NOT NULL AUTO_INCREMENT,
  referrerId int NOT NULL,
  referredUserId int NOT NULL,
  code varchar(20) NOT NULL,
  source varchar(50) NULL DEFAULT 'link',
  ipAddress varchar(45) NULL,
  status enum('pending','converted','flagged') NULL DEFAULT 'pending',
  createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);
--> statement-breakpoint

CREATE TABLE reports (
  id int NOT NULL AUTO_INCREMENT,
  reporterId int NOT NULL,
  targetType enum('stay','ride','user','booking') NOT NULL,
  targetId int NOT NULL,
  reason varchar(100) NOT NULL,
  details text NULL,
  status enum('open','reviewed','resolved','dismissed') NULL DEFAULT 'open',
  createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);
--> statement-breakpoint

CREATE TABLE savedCards (
  id int NOT NULL AUTO_INCREMENT,
  userId int NOT NULL,
  nickname varchar(100) NOT NULL,
  cardType enum('visa','mastercard','amex','discover','other') NOT NULL DEFAULT 'visa',
  last4 varchar(4) NOT NULL,
  expiryMonth int NOT NULL,
  expiryYear int NOT NULL,
  flwToken varchar(255) NULL,
  flwEmail varchar(320) NULL,
  isDefault tinyint NULL DEFAULT 0,
  createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);
--> statement-breakpoint

CREATE TABLE setComponents (
  id int NOT NULL AUTO_INCREMENT,
  setProductId int NOT NULL,
  childProductId int NULL,
  customName varchar(255) NULL,
  quantity int NOT NULL DEFAULT 1,
  description text NULL,
  category varchar(100) NULL,
  gender varchar(20) NULL,
  price decimal(10,2) NULL,
  compareAtPrice decimal(10,2) NULL,
  discountPercent decimal(5,2) NULL,
  productionCost decimal(10,2) NULL,
  sizesJson json NULL,
  colorsJson json NULL,
  sortOrder int NULL DEFAULT 0,
  createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);
--> statement-breakpoint

CREATE TABLE userDevices (
  id int NOT NULL AUTO_INCREMENT,
  userId int NOT NULL,
  deviceHash varchar(64) NOT NULL,
  userAgent text NULL,
  firstSeenAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);
--> statement-breakpoint

CREATE TABLE userMilestones (
  id int NOT NULL AUTO_INCREMENT,
  userId int NOT NULL,
  milestoneId int NOT NULL,
  unlockedAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);
