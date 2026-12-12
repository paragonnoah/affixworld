-- This task's actual schema changes: generalizes invoicing/onboarding reminders to cover
-- Royale Wear orders (not just stay/ride bookings), adds payment tracking to orders, and
-- adds an idempotency ledger for additive PesaPal balance payments. See drizzle/schema.ts.

ALTER TABLE orders
  ADD COLUMN source varchar(30) NULL DEFAULT 'online',
  ADD COLUMN recordedByAdminId int NULL,
  ADD COLUMN offlineReference varchar(100) NULL,
  ADD COLUMN paymentStatus varchar(30) NULL DEFAULT 'awaiting_payment',
  ADD COLUMN amountPaid decimal(10,2) NULL DEFAULT '0';
--> statement-breakpoint

CREATE TABLE bookingInvoices (
  id int NOT NULL AUTO_INCREMENT,
  subjectType enum('booking','order') NOT NULL DEFAULT 'booking',
  bookingId int NULL,
  orderId int NULL,
  invoiceNumber varchar(60) NOT NULL,
  publicToken varchar(64) NOT NULL,
  totalAmount decimal(10,2) NOT NULL,
  amountPaid decimal(10,2) NOT NULL DEFAULT '0',
  status varchar(30) NOT NULL DEFAULT 'awaiting_payment',
  issuedAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY bookingInvoices_bookingId_unique (bookingId),
  UNIQUE KEY bookingInvoices_orderId_unique (orderId),
  UNIQUE KEY bookingInvoices_invoiceNumber_unique (invoiceNumber),
  UNIQUE KEY bookingInvoices_publicToken_unique (publicToken)
);
--> statement-breakpoint

CREATE TABLE onboardingReminders (
  id int NOT NULL AUTO_INCREMENT,
  subjectType enum('booking','order') NOT NULL DEFAULT 'booking',
  bookingId int NULL,
  orderId int NULL,
  userId int NOT NULL,
  recipientRole varchar(20) NOT NULL,
  listingType varchar(20) NULL,
  listingId int NULL,
  stage int NOT NULL DEFAULT 0,
  nextSendAt datetime NOT NULL,
  completedAt datetime NULL,
  createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);
--> statement-breakpoint

CREATE TABLE paymentTransactions (
  id int NOT NULL AUTO_INCREMENT,
  trackingId varchar(100) NOT NULL,
  merchantReference varchar(150) NULL,
  subjectType enum('booking','order') NOT NULL,
  subjectId int NOT NULL,
  amount decimal(10,2) NOT NULL,
  confirmationCode varchar(100) NULL,
  createdAt timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY paymentTransactions_trackingId_unique (trackingId)
);
