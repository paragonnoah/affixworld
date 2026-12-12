CREATE TABLE IF NOT EXISTS `passwordResetTokens` (
  `id` bigint AUTO_INCREMENT NOT NULL,
  `userId` int NOT NULL,
  `tokenHash` varchar(64) NOT NULL,
  `expiresAt` datetime NOT NULL,
  `usedAt` datetime,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `passwordResetTokens_id` PRIMARY KEY(`id`),
  CONSTRAINT `passwordResetTokens_tokenHash_unique` UNIQUE(`tokenHash`),
  KEY `passwordResetTokens_user_idx` (`userId`),
  KEY `passwordResetTokens_expiry_idx` (`expiresAt`,`usedAt`)
);
