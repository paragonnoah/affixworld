ALTER TABLE `hostProfiles` ADD `bankName` text;--> statement-breakpoint
ALTER TABLE `hostProfiles` ADD `accountName` text;--> statement-breakpoint
ALTER TABLE `hostProfiles` ADD `mpesaPhone` varchar(20);--> statement-breakpoint
ALTER TABLE `hostProfiles` ADD `preferredPayoutMethod` enum('bank','mpesa') DEFAULT 'mpesa';