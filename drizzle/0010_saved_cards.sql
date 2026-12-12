-- Migration: Saved Cards (Flutterwave tokenized)
CREATE TABLE IF NOT EXISTS `savedCards` (
  `id`           INT AUTO_INCREMENT PRIMARY KEY,
  `userId`       INT NOT NULL,
  `nickname`     VARCHAR(100) NOT NULL,
  `cardType`     ENUM('visa','mastercard','amex','discover','other') NOT NULL DEFAULT 'visa',
  `last4`        VARCHAR(4) NOT NULL,
  `expiryMonth`  INT NOT NULL,
  `expiryYear`   INT NOT NULL,
  `flwToken`     VARCHAR(255),
  `flwEmail`     VARCHAR(320),
  `isDefault`    TINYINT DEFAULT 0,
  `createdAt`    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
