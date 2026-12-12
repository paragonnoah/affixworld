CREATE TABLE `manualBookings` (
  `id` int AUTO_INCREMENT NOT NULL,
  `clientId` int NOT NULL,
  `reference` varchar(100),
  `notes` text,
  `ccEmailsJson` json,
  `currency` varchar(3) NOT NULL DEFAULT 'KES',
  `totalAmount` decimal(10,2) NOT NULL,
  `paymentStatus` varchar(30) NOT NULL DEFAULT 'awaiting_payment',
  `amountPaid` decimal(10,2) NOT NULL DEFAULT '0',
  `status` varchar(30) NOT NULL DEFAULT 'active',
  `source` varchar(30) NOT NULL DEFAULT 'offline_pos',
  `recordedByAdminId` int NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `manualBookings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `manualBookingItems` (
  `id` int AUTO_INCREMENT NOT NULL,
  `manualBookingId` int NOT NULL,
  `description` varchar(255) NOT NULL,
  `startAt` datetime,
  `endAt` datetime,
  `timezone` varchar(64) NOT NULL DEFAULT 'Africa/Nairobi',
  `quantity` int NOT NULL,
  `unitPrice` decimal(10,2) NOT NULL,
  `lineTotal` decimal(10,2) NOT NULL,
  `notes` text,
  `sortOrder` int NOT NULL DEFAULT 0,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `manualBookingItems_id` PRIMARY KEY(`id`),
  KEY `manualBookingItems_booking_idx` (`manualBookingId`)
);
--> statement-breakpoint
ALTER TABLE `bookingInvoices` MODIFY `subjectType` enum('booking','order','manual_booking') NOT NULL DEFAULT 'booking';
--> statement-breakpoint
ALTER TABLE `bookingInvoices` ADD `manualBookingId` int NULL;
--> statement-breakpoint
ALTER TABLE `bookingInvoices` ADD UNIQUE KEY `bookingInvoices_manualBookingId_unique` (`manualBookingId`);
--> statement-breakpoint
ALTER TABLE `paymentTransactions` MODIFY `subjectType` enum('booking','order','manual_booking') NOT NULL;
--> statement-breakpoint
ALTER TABLE `paymentTransactions` ADD `manualBookingId` int NULL;
