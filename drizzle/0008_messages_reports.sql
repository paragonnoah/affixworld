CREATE TABLE `messages` (
  `id` int AUTO_INCREMENT PRIMARY KEY,
  `bookingId` int NOT NULL,
  `senderId` int NOT NULL,
  `senderRole` enum('client','host') NOT NULL,
  `body` text NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);--> statement-breakpoint
CREATE TABLE `reports` (
  `id` int AUTO_INCREMENT PRIMARY KEY,
  `reporterId` int NOT NULL,
  `targetType` enum('stay','ride','user','booking') NOT NULL,
  `targetId` int NOT NULL,
  `reason` varchar(100) NOT NULL,
  `details` text,
  `status` enum('open','reviewed','resolved','dismissed') DEFAULT 'open',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);
