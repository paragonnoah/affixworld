import mysql from "mysql2/promise";
import nodemailer from "nodemailer";

const CAMPAIGN_KEY = "customer-service-week-2026";
const SUBJECT = "Happy Customer Service Week from Affix";
const BATCH_SIZE = 200;
const BATCH_DELAY_MS = 5 * 60 * 1000;
const APP_URL = "https://affixworld.com";

const required = name => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not configured`);
  return value;
};

const escapeHtml = value =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const emailHtml = name => {
  const firstName = String(name ?? "").trim().split(/\s+/)[0] || "there";
  return `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#333;border:1px solid #e5e5e5;border-radius:8px;overflow:hidden">
    <div style="background:#fff;padding:20px 24px;text-align:center;border-bottom:3px solid #E8460A">
      <img src="${APP_URL}/affix-logo-email.png" alt="Affix" style="height:56px;display:inline-block;border:0" />
    </div>
    <div style="background:#E8460A;padding:16px 24px;text-align:center">
      <p style="color:#fff;margin:0;font-size:18px;font-weight:700">Happy Customer Service Week!</p>
    </div>
    <div style="padding:32px 24px">
      <p>Hi ${escapeHtml(firstName)},</p>
      <p>This Customer Service Week, we are celebrating you.</p>
      <p>Thank you for being part of the Affix community and for trusting us as you discover stays, book rides, shop Royale Wear, host guests, and grow with us.</p>
      <p>Your support, feedback, and every interaction with our team help us improve Affix. We are grateful to serve you and look forward to creating even better experiences together.</p>
      <p style="font-weight:700">Happy Customer Service Week from all of us at Affix!</p>
      <div style="text-align:center;margin:28px 0">
        <a href="${APP_URL}" style="background:#E8460A;color:#fff;padding:14px 32px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px">Visit Affix</a>
      </div>
      <p style="font-size:13px;color:#666">Need help? Reply to this email and our customer service team will assist you.</p>
    </div>
    <div style="background:#f8f8f8;padding:16px;text-align:center;font-size:12px;color:#777;border-top:1px solid #e5e5e5">
      <img src="${APP_URL}/favicon.png" alt="Affix" width="18" height="18" style="vertical-align:middle;border:0;margin-right:6px" />
      <strong>Affix • Stay • Ride • Wear</strong>
      <p style="margin:6px 0 0"><a href="${APP_URL}" style="color:#E8460A;text-decoration:none">affixworld.com</a></p>
    </div>
  </div>`;
};

const pool = mysql.createPool(required("DATABASE_URL"));
const transporter = nodemailer.createTransport({
  host: required("SMTP_HOST"),
  port: Number(process.env.SMTP_PORT ?? 587),
  secure: Number(process.env.SMTP_PORT ?? 587) === 465,
  auth: { user: required("SMTP_USER"), pass: required("SMTP_PASS") },
  tls: { rejectUnauthorized: false },
});

async function setup() {
  await pool.execute(`CREATE TABLE IF NOT EXISTS emailCampaigns (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    campaignKey VARCHAR(100) NOT NULL UNIQUE,
    subject VARCHAR(500) NOT NULL,
    status ENUM('queued','sending','completed','failed') NOT NULL DEFAULT 'queued',
    total INT NOT NULL DEFAULT 0,
    sent INT NOT NULL DEFAULT 0,
    failed INT NOT NULL DEFAULT 0,
    startedAt TIMESTAMP NULL,
    completedAt TIMESTAMP NULL,
    createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  )`);
  await pool.execute(`CREATE TABLE IF NOT EXISTS emailCampaignRecipients (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    campaignKey VARCHAR(100) NOT NULL,
    userId INT NULL,
    email VARCHAR(320) NOT NULL,
    name TEXT NULL,
    status ENUM('pending','sending','sent','failed') NOT NULL DEFAULT 'pending',
    attempts INT NOT NULL DEFAULT 0,
    providerMessageId VARCHAR(255) NULL,
    error TEXT NULL,
    sentAt TIMESTAMP NULL,
    createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_campaign_email (campaignKey,email),
    INDEX idx_campaign_status (campaignKey,status)
  )`);
  await pool.execute(
    `INSERT INTO emailCampaigns (campaignKey,subject) VALUES (?,?)
     ON DUPLICATE KEY UPDATE subject=VALUES(subject)`,
    [CAMPAIGN_KEY, SUBJECT]
  );
  await pool.execute(
    `INSERT IGNORE INTO emailCampaignRecipients (campaignKey,userId,email,name)
     SELECT ?,MIN(id),LOWER(TRIM(email)),MAX(name)
     FROM users
     WHERE email IS NOT NULL AND TRIM(email) <> '' AND email LIKE '%@%'
     GROUP BY LOWER(TRIM(email))`,
    [CAMPAIGN_KEY]
  );
  await pool.execute(
    `UPDATE emailCampaignRecipients SET status='pending'
     WHERE campaignKey=? AND status='sending' AND updatedAt < DATE_SUB(NOW(),INTERVAL 20 MINUTE)`,
    [CAMPAIGN_KEY]
  );
  await refreshCampaign("sending");
}

async function refreshCampaign(status) {
  const [[counts]] = await pool.query(
    `SELECT COUNT(*) total,
      SUM(status='sent') sent,
      SUM(status='failed') failed
     FROM emailCampaignRecipients WHERE campaignKey=?`,
    [CAMPAIGN_KEY]
  );
  await pool.execute(
    `UPDATE emailCampaigns SET status=?,total=?,sent=?,failed=?,
      startedAt=COALESCE(startedAt,NOW()),completedAt=IF(?='completed',NOW(),completedAt)
     WHERE campaignKey=?`,
    [status, Number(counts.total), Number(counts.sent ?? 0), Number(counts.failed ?? 0), status, CAMPAIGN_KEY]
  );
  return counts;
}

async function sendRecipient(recipient) {
  await pool.execute(
    `UPDATE emailCampaignRecipients SET status='sending',attempts=attempts+1,error=NULL WHERE id=? AND status='pending'`,
    [recipient.id]
  );
  try {
    const result = await transporter.sendMail({
      from: `"Affix • Stay • Ride • Wear" <${process.env.FROM_EMAIL ?? process.env.SMTP_USER}>`,
      to: recipient.email,
      subject: SUBJECT,
      html: emailHtml(recipient.name),
    });
    await pool.execute(
      `UPDATE emailCampaignRecipients SET status='sent',providerMessageId=?,sentAt=NOW() WHERE id=?`,
      [result.messageId ?? null, recipient.id]
    );
    await pool.execute(
      `INSERT INTO emailDeliveryLogs (recipient,subject,status,providerMessageId,error) VALUES (?,?, 'sent',?,NULL)`,
      [recipient.email, SUBJECT, result.messageId ?? null]
    );
    return true;
  } catch (error) {
    const message = String(error?.message ?? error).slice(0, 2000);
    await pool.execute(
      `UPDATE emailCampaignRecipients SET status='failed',error=? WHERE id=?`,
      [message, recipient.id]
    );
    await pool.execute(
      `INSERT INTO emailDeliveryLogs (recipient,subject,status,providerMessageId,error) VALUES (?,?, 'failed',NULL,?)`,
      [recipient.email, SUBJECT, message]
    );
    return false;
  }
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

try {
  const lockName = `affix:${CAMPAIGN_KEY}`;
  const [[lock]] = await pool.query("SELECT GET_LOCK(?,0) acquired", [lockName]);
  if (Number(lock.acquired) !== 1) throw new Error("Campaign worker is already running");
  await setup();
  await transporter.verify();
  console.log(JSON.stringify({ event: "started", campaign: CAMPAIGN_KEY, batchSize: BATCH_SIZE, delayMinutes: 5 }));

  while (true) {
    const [batch] = await pool.query(
      `SELECT id,email,name FROM emailCampaignRecipients
       WHERE campaignKey=? AND status='pending' ORDER BY id LIMIT ?`,
      [CAMPAIGN_KEY, BATCH_SIZE]
    );
    if (!batch.length) break;
    let sent = 0;
    let failed = 0;
    for (const recipient of batch) {
      if (await sendRecipient(recipient)) sent += 1;
      else failed += 1;
    }
    const counts = await refreshCampaign("sending");
    console.log(JSON.stringify({ event: "batch_complete", batch: batch.length, sent, failed, campaignSent: Number(counts.sent ?? 0), total: Number(counts.total) }));
    const [[remaining]] = await pool.query(
      `SELECT COUNT(*) count FROM emailCampaignRecipients WHERE campaignKey=? AND status='pending'`,
      [CAMPAIGN_KEY]
    );
    if (Number(remaining.count) > 0) await wait(BATCH_DELAY_MS);
  }
  const counts = await refreshCampaign("completed");
  console.log(JSON.stringify({ event: "completed", total: Number(counts.total), sent: Number(counts.sent ?? 0), failed: Number(counts.failed ?? 0) }));
  await pool.query("SELECT RELEASE_LOCK(?)", [`affix:${CAMPAIGN_KEY}`]);
  await pool.end();
  process.exit(0);
} catch (error) {
  console.error(JSON.stringify({ event: "fatal", error: String(error?.message ?? error) }));
  try { await refreshCampaign("failed"); } catch {}
  await pool.end().catch(() => {});
  process.exit(1);
}
