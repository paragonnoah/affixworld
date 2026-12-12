ALTER TABLE `stays` ADD COLUMN `viewCount` int NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE `stays` ADD COLUMN `lastImpressionAt` timestamp NULL;--> statement-breakpoint
ALTER TABLE `rides` ADD COLUMN `viewCount` int NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE `rides` ADD COLUMN `lastImpressionAt` timestamp NULL;--> statement-breakpoint
ALTER TABLE `apparelProducts` ADD COLUMN `viewCount` int NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE `apparelProducts` ADD COLUMN `lastImpressionAt` timestamp NULL;
