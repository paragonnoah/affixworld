CREATE TABLE `apparelProducts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`vendorId` int NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`category` varchar(100) NOT NULL,
	`price` decimal(10,2) NOT NULL,
	`photos` json,
	`sizes` json,
	`colors` json,
	`inventory` int DEFAULT 0,
	`status` enum('draft','active','inactive') DEFAULT 'draft',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `apparelProducts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `bookings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`clientId` int NOT NULL,
	`stayId` int,
	`rideId` int,
	`type` enum('stay','ride') NOT NULL,
	`startDate` date NOT NULL,
	`endDate` date NOT NULL,
	`numberOfGuests` int,
	`pickupPoint` text,
	`deliveryOption` text,
	`estimatedCheckInTime` varchar(10),
	`basePrice` decimal(10,2) NOT NULL,
	`clientFee` decimal(10,2) DEFAULT '0',
	`hostFee` decimal(10,2) DEFAULT '0',
	`totalPrice` decimal(10,2) NOT NULL,
	`status` enum('pending_host_approval','host_declined','awaiting_payment','confirmed','checked_in','completed','cancelled') DEFAULT 'pending_host_approval',
	`hostContactUnlocked` boolean DEFAULT false,
	`checkedInAt` timestamp,
	`completedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `bookings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `escrowTransactions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`bookingId` int,
	`orderId` int,
	`type` enum('booking','order') NOT NULL,
	`amount` decimal(10,2) NOT NULL,
	`status` enum('pending','held','released_to_host','refunded','disputed') DEFAULT 'pending',
	`clientId` int NOT NULL,
	`hostId` int,
	`confirmationTime` timestamp,
	`releaseTime` timestamp,
	`refundTime` timestamp,
	`disputeReason` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `escrowTransactions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `hostProfiles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`businessName` text,
	`businessDescription` text,
	`verificationStatus` enum('unverified','verified','rejected') DEFAULT 'unverified',
	`bankAccount` text,
	`bankRoutingNumber` text,
	`totalEarnings` decimal(12,2) DEFAULT '0',
	`availableBalance` decimal(12,2) DEFAULT '0',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `hostProfiles_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`type` varchar(100) NOT NULL,
	`title` text NOT NULL,
	`message` text,
	`relatedId` int,
	`isRead` boolean DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `notifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `orderItems` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orderId` int NOT NULL,
	`productId` int NOT NULL,
	`quantity` int NOT NULL,
	`size` varchar(50),
	`color` varchar(100),
	`pricePerUnit` decimal(10,2) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `orderItems_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`clientId` int NOT NULL,
	`orderNumber` varchar(50) NOT NULL,
	`subtotal` decimal(10,2) NOT NULL,
	`tax` decimal(10,2) DEFAULT '0',
	`shippingCost` decimal(10,2) DEFAULT '0',
	`total` decimal(10,2) NOT NULL,
	`status` enum('pending','processing','ready_for_delivery','shipped','delivered','cancelled') DEFAULT 'pending',
	`shippingAddress` text,
	`shippingMethod` varchar(100),
	`trackingNumber` varchar(100),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `orders_id` PRIMARY KEY(`id`),
	CONSTRAINT `orders_orderNumber_unique` UNIQUE(`orderNumber`)
);
--> statement-breakpoint
CREATE TABLE `reviews` (
	`id` int AUTO_INCREMENT NOT NULL,
	`bookingId` int NOT NULL,
	`clientId` int NOT NULL,
	`hostId` int NOT NULL,
	`type` enum('stay','ride') NOT NULL,
	`rating` tinyint NOT NULL,
	`comment` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `reviews_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `rideAvailability` (
	`id` int AUTO_INCREMENT NOT NULL,
	`rideId` int NOT NULL,
	`date` date NOT NULL,
	`isAvailable` boolean DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `rideAvailability_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `rides` (
	`id` int AUTO_INCREMENT NOT NULL,
	`hostId` int NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`make` varchar(100) NOT NULL,
	`model` varchar(100) NOT NULL,
	`year` int NOT NULL,
	`licensePlate` varchar(20),
	`pricePerDay` decimal(10,2) NOT NULL,
	`features` json,
	`deliveryOptions` json,
	`pickupPoints` json,
	`photos` json,
	`status` enum('draft','active','inactive') DEFAULT 'draft',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `rides_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `stayAvailability` (
	`id` int AUTO_INCREMENT NOT NULL,
	`stayId` int NOT NULL,
	`date` date NOT NULL,
	`isAvailable` boolean DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `stayAvailability_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `stays` (
	`id` int AUTO_INCREMENT NOT NULL,
	`hostId` int NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`location` text NOT NULL,
	`latitude` decimal(10,8),
	`longitude` decimal(11,8),
	`pricePerNight` decimal(10,2) NOT NULL,
	`maxGuests` int NOT NULL,
	`bedrooms` int,
	`bathrooms` int,
	`amenities` json,
	`houseRules` text,
	`checkInTime` varchar(10),
	`checkOutTime` varchar(10),
	`photos` json,
	`status` enum('draft','active','inactive') DEFAULT 'draft',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `stays_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `users` MODIFY COLUMN `role` enum('user','host','admin') NOT NULL DEFAULT 'user';--> statement-breakpoint
ALTER TABLE `users` ADD `phone` varchar(20);--> statement-breakpoint
ALTER TABLE `users` ADD `profileImage` text;--> statement-breakpoint
ALTER TABLE `users` ADD `bio` text;--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_email_unique` UNIQUE(`email`);