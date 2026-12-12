-- Migration: Collection & Set System for Affix Royale Wear
-- Also adds Studio support (bedrooms=0) and order item snapshots

-- ─── 1. apparelCollections ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `apparelCollections` (
  `id`          INT AUTO_INCREMENT PRIMARY KEY,
  `name`        VARCHAR(255) NOT NULL,
  `description` TEXT,
  `coverImages` JSON,
  `status`      ENUM('draft','active','inactive') DEFAULT 'draft',
  `createdAt`   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updatedAt`   TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ─── 2. Extend apparelProducts ────────────────────────────────────────────────
ALTER TABLE `apparelProducts`
  ADD COLUMN IF NOT EXISTS `collectionId`     INT NULL,
  ADD COLUMN IF NOT EXISTS `type`             ENUM('set','item') DEFAULT 'item',
  ADD COLUMN IF NOT EXISTS `discountPercent`  DECIMAL(5,2) NULL,
  ADD COLUMN IF NOT EXISTS `sku`              VARCHAR(100) NULL;

-- ─── 3. setComponents ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `setComponents` (
  `id`            INT AUTO_INCREMENT PRIMARY KEY,
  `setProductId`  INT NOT NULL,
  `childProductId`INT NOT NULL,
  `quantity`      INT NOT NULL DEFAULT 1,
  `createdAt`     TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ─── 4. orderItems snapshot columns ──────────────────────────────────────────
ALTER TABLE `orderItems`
  ADD COLUMN IF NOT EXISTS `discountPercent`       DECIMAL(5,2) NULL,
  ADD COLUMN IF NOT EXISTS `productionCostSnapshot` DECIMAL(10,2) NULL,
  ADD COLUMN IF NOT EXISTS `profitSnapshot`         DECIMAL(10,2) NULL;
