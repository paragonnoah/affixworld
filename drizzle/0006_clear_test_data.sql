-- Clear all test/dummy data before go-live
-- Preserves: users, hostProfiles, withdrawalRequests, companyExpenses
-- Removes: all listings, bookings, orders, reviews, escrow, notifications, calendar data

SET FOREIGN_KEY_CHECKS = 0;

DELETE FROM `reviews`;
DELETE FROM `escrowTransactions`;
DELETE FROM `orderItems`;
DELETE FROM `orders`;
DELETE FROM `notifications`;
DELETE FROM `calendarSyncs`;
DELETE FROM `stayPriceOverrides`;
DELETE FROM `stayAvailability`;
DELETE FROM `rideAvailability`;
DELETE FROM `bookings`;
DELETE FROM `apparelProducts`;
DELETE FROM `rides`;
DELETE FROM `stays`;

SET FOREIGN_KEY_CHECKS = 1;
