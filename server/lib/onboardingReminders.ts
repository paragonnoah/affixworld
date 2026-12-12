import { createHash, randomBytes } from "node:crypto";
import { getRawPoolExport } from "../db";
import { sendOnboardingReminder } from "./email";
import {
  reminderWhatsAppContent,
  sendOfflineWhatsApp,
} from "./offlineWhatsApp";

export async function processOnboardingReminders() {
  const pool = await getRawPoolExport();
  if (!pool) return;
  const [rows] = (await pool.execute(
    `SELECT r.*, u.name, u.email, u.phone, u.passwordHash,
       COALESCE(s.status, rd.status) listingStatus,
       COALESCE(s.title, rd.title) listingTitle,
       COALESCE(b.totalPrice, o.total) totalAmount,
       COALESCE(b.paymentStatus, o.paymentStatus) paymentStatus,
       COALESCE(b.amountPaid, o.amountPaid) amountPaid,
       i.publicToken invoiceToken
     FROM onboardingReminders r
     JOIN users u ON u.id=r.userId
     LEFT JOIN bookings b ON r.subjectType='booking' AND b.id=r.bookingId
     LEFT JOIN orders o ON r.subjectType='order' AND o.id=r.orderId
     LEFT JOIN stays s ON r.listingType='stay' AND s.id=r.listingId
     LEFT JOIN rides rd ON r.listingType='ride' AND rd.id=r.listingId
     LEFT JOIN bookingInvoices i ON (i.bookingId=r.bookingId AND r.subjectType='booking') OR (i.orderId=r.orderId AND r.subjectType='order')
     WHERE r.completedAt IS NULL AND r.nextSendAt<=NOW()
     ORDER BY r.nextSendAt ASC LIMIT 50`
  )) as any;
  for (const item of rows as any[]) {
    // Claim the reminder before doing any external work. Multiple Node workers can
    // run this job at the same time on cPanel; only one of them may acquire this
    // short lease. Email failures become retryable after the lease expires.
    const [claim] = (await pool.execute(
      `UPDATE onboardingReminders
       SET nextSendAt=DATE_ADD(NOW(),INTERVAL 15 MINUTE)
       WHERE id=? AND completedAt IS NULL AND nextSendAt<=NOW()`,
      [item.id]
    )) as any;
    if (!claim?.affectedRows) continue;

    const accountDone = !!item.passwordHash;
    // Wear has no hosts/listings to complete — an order reminder is done once the account is set up.
    const listingDone =
      item.subjectType === "order" ||
      item.recipientRole !== "host" ||
      !item.listingId ||
      item.listingStatus === "active";
    if (accountDone && listingDone) {
      await pool.execute(
        `UPDATE onboardingReminders SET completedAt=NOW() WHERE id=?`,
        [item.id]
      );
      continue;
    }
    let setupUrl: string | undefined;
    if (!accountDone) {
      const token = randomBytes(32).toString("hex");
      const hash = createHash("sha256").update(token).digest("hex");
      await pool.execute(
        `UPDATE accountInvites SET usedAt=NOW() WHERE userId=? AND usedAt IS NULL`,
        [item.userId]
      );
      await pool.execute(
        `INSERT INTO accountInvites (userId,tokenHash,expiresAt) VALUES (?,?,DATE_ADD(NOW(),INTERVAL 7 DAY))`,
        [item.userId, hash]
      );
      setupUrl = `${process.env.APP_URL ?? "https://affixworld.com"}/complete-account?token=${token}`;
    }
    const labels = ["24-hour", "4-day", "15-day", "30-day"];
    const subjectId =
      item.subjectType === "order"
        ? item.orderId
        : item.subjectType === "listing"
          ? null
          : item.bookingId;
    const total = item.totalAmount != null ? Number(item.totalAmount) : 0;
    const amountPaid = item.amountPaid != null ? Number(item.amountPaid) : 0;
    const balance = Math.max(0, total - amountPaid);
    const invoiceUrl = item.invoiceToken
      ? `${process.env.APP_URL ?? "https://affixworld.com"}/invoice/${item.invoiceToken}`
      : undefined;
    try {
      await sendOnboardingReminder({
        toEmail: item.email,
        toName: item.name ?? "there",
        role: item.recipientRole,
        setupUrl,
        listingNeedsCompletion: !listingDone,
        listingId: item.listingId,
        listingType: item.listingType,
        bookingId: subjectId,
        stageLabel: labels[item.stage] ?? "follow-up",
        kind: item.subjectType,
        invoiceUrl,
        balance,
      });
      // Persist successful email delivery before attempting WhatsApp. A Meta
      // outage must never make the scheduler resend an already-delivered email.
      if (item.stage >= 3)
        await pool.execute(
          `UPDATE onboardingReminders SET stage=4,completedAt=NOW() WHERE id=?`,
          [item.id]
        );
      else if (item.stage === 0)
        await pool.execute(
          `UPDATE onboardingReminders SET stage=1,nextSendAt=DATE_ADD(NOW(),INTERVAL 72 HOUR) WHERE id=?`,
          [item.id]
        );
      else if (item.stage === 1)
        await pool.execute(
          `UPDATE onboardingReminders SET stage=2,nextSendAt=DATE_ADD(createdAt,INTERVAL 15 DAY) WHERE id=?`,
          [item.id]
        );
      else
        await pool.execute(
          `UPDATE onboardingReminders SET stage=3,nextSendAt=DATE_ADD(createdAt,INTERVAL 30 DAY) WHERE id=?`,
          [item.id]
        );
    } catch (error) {
      console.warn(
        "[onboarding-reminder] email send failed",
        item.id,
        error instanceof Error ? error.message : error
      );
      continue;
    }

    if (item.phone) {
      try {
        const appUrl = process.env.APP_URL ?? "https://affixworld.com";
        const whatsAppResult = await sendOfflineWhatsApp({
          phone: item.phone,
          ...reminderWhatsAppContent({
            role: item.recipientRole,
            name: item.name ?? "there",
            stageLabel: labels[item.stage] ?? "follow-up",
            kind: item.subjectType,
            subjectId,
            setupUrl,
            listingNeedsCompletion: !listingDone,
            listingId: item.listingId,
            listingType: item.listingType,
            listingTitle: item.listingTitle,
            invoiceUrl,
            balance,
            appUrl,
          }),
        });
        if (!whatsAppResult.sent)
          console.warn(
            "[onboarding-reminder] WhatsApp delivery failed",
            item.id,
            whatsAppResult.errors.join("; ")
          );
      } catch (error) {
        console.warn(
          "[onboarding-reminder] WhatsApp delivery failed",
          item.id,
          error instanceof Error ? error.message : error
        );
      }
    }
  }
}
