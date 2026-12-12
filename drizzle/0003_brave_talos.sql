CREATE TABLE `calendarSyncs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`stayId` int NOT NULL,
	`platform` varchar(50) NOT NULL,
	`icalUrl` text NOT NULL,
	`lastSyncedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `calendarSyncs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `stayPriceOverrides` (
	`id` int AUTO_INCREMENT NOT NULL,
	`stayId` int NOT NULL,
	`date` date NOT NULL,
	`price` decimal(10,2) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `stayPriceOverrides_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `users` MODIFY COLUMN `openId` varchar(64);--> statement-breakpoint
ALTER TABLE `apparelProducts` ADD `gender` enum('male','female','kids','unisex') DEFAULT 'unisex';--> statement-breakpoint
ALTER TABLE `apparelProducts` ADD `compareAtPrice` decimal(10,2);--> statement-breakpoint
ALTER TABLE `bookings` ADD `withDriver` boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE `rides` ADD `compareAtPrice` decimal(10,2);--> statement-breakpoint
ALTER TABLE `rides` ADD `withDriverAvailable` boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE `rides` ADD `withDriverPrice` decimal(10,2);--> statement-breakpoint
ALTER TABLE `stays` ADD `compareAtPrice` decimal(10,2);--> statement-breakpoint
ALTER TABLE `stays` ADD `calendarToken` varchar(64);--> statement-breakpoint
ALTER TABLE `users` ADD `passwordHash` varchar(255);