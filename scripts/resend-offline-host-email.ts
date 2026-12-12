import { createHash, randomBytes } from "node:crypto";
import mysql from "mysql2/promise";
import { sendOfflineBookingInvite } from "../server/lib/email";

const targetEmail = process.argv[2]?.trim().toLowerCase();
const bookingId = Number(process.argv[3]);
if (!targetEmail || !Number.isInteger(bookingId)) {
  throw new Error("Usage: resend-offline-host-email <host-email> <booking-id>");
}
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not configured");

const connection = await mysql.createConnection(process.env.DATABASE_URL);
try {
  const [rows] = await connection.execute<any[]>(
    `SELECT b.*,u.name,u.email,COALESCE(s.title,r.title) listingTitle,
            CASE WHEN b.stayId IS NOT NULL THEN 'stay' ELSE 'ride' END bookingType,
            i.publicToken
       FROM bookings b
       JOIN users u ON u.id=b.hostId
       LEFT JOIN stays s ON s.id=b.stayId
       LEFT JOIN rides r ON r.id=b.rideId
       LEFT JOIN bookingInvoices i ON i.bookingId=b.id
      WHERE b.id=? AND LOWER(u.email)=? LIMIT 1`,
    [bookingId, targetEmail]
  );
  const item = rows[0];
  if (!item) throw new Error("Booking does not belong to the requested host");
  if (!item.publicToken) throw new Error("Booking invoice is missing");

  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await connection.beginTransaction();
  await connection.execute(
    "UPDATE accountInvites SET usedAt=NOW() WHERE userId=? AND usedAt IS NULL",
    [item.hostId]
  );
  await connection.execute(
    "INSERT INTO accountInvites (userId,tokenHash,expiresAt) VALUES (?,?,DATE_ADD(NOW(),INTERVAL 7 DAY))",
    [item.hostId, tokenHash]
  );
  await connection.commit();

  const appUrl = process.env.APP_URL ?? "https://affixworld.com";
  const date = (value: unknown) => new Date(value as string).toISOString().slice(0, 10);
  await sendOfflineBookingInvite({
    toEmail: item.email,
    toName: item.name ?? "there",
    role: "host",
    listingTitle: item.listingTitle,
    bookingType: item.bookingType,
    startDate: date(item.startDate),
    endDate: date(item.endDate),
    totalAmount: Number(item.totalPrice),
    baseAmount: Number(item.basePrice),
    setupUrl: `${appUrl}/complete-account?token=${token}`,
    bookingId: item.id,
    listingId: item.stayId ?? item.rideId,
    newListing: true,
    invoiceUrl: `${appUrl}/invoice/${item.publicToken}`,
    paymentStatus: item.paymentStatus,
    amountPaid: Number(item.amountPaid ?? 0),
  });
  console.log(JSON.stringify({ sent: true, to: item.email, bookingId: item.id }));
} catch (error) {
  try {
    await connection.rollback();
  } catch {}
  throw error;
} finally {
  await connection.end();
}
