ALTER TABLE `setComponents`
  MODIFY COLUMN `childProductId` INT NULL,
  ADD COLUMN `customName` VARCHAR(255) NULL AFTER `childProductId`;
