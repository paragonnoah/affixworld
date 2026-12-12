import { z } from "zod";
import { notifyOwner } from "./notification";
import { adminProcedure, publicProcedure, router } from "./trpc";
import { getRawPoolExport } from "../db";
import { resendEmailDelivery } from "../lib/resendEmailDelivery";

export const systemRouter = router({
  health: publicProcedure
    .input(
      z.object({
        timestamp: z.number().min(0, "timestamp cannot be negative"),
      })
    )
    .query(() => ({
      ok: true,
    })),

  notifyOwner: adminProcedure
    .input(
      z.object({
        title: z.string().min(1, "title is required"),
        content: z.string().min(1, "content is required"),
      })
    )
    .mutation(async ({ input }) => {
      const delivered = await notifyOwner(input);
      return {
        success: delivered,
      } as const;
    }),

  resendEmailDelivery: adminProcedure
    .input(z.object({ logId: z.number().int().positive() }))
    .mutation(({ input }) => resendEmailDelivery(input.logId)),

  infrastructure: adminProcedure.query(async () => {
    const pool = await getRawPoolExport();
    if (!pool) throw new Error("Database unavailable");
    const started = Date.now();
    await pool.execute("SELECT 1");
    const [jobs] = (await pool.execute("SELECT id,jobName,status,error,startedAt,finishedAt FROM infrastructureJobRuns ORDER BY id DESC LIMIT 30")) as any;
    const [emails] = (await pool.execute("SELECT id,recipient,subject,status,providerMessageId,error,createdAt FROM emailDeliveryLogs ORDER BY id DESC LIMIT 30")) as any;
    const [due] = (await pool.execute("SELECT COUNT(*) count FROM onboardingReminders WHERE completedAt IS NULL AND nextSendAt<=NOW()")) as any;
    const [failed] = (await pool.execute("SELECT COUNT(*) count FROM emailDeliveryLogs WHERE status='failed' AND createdAt>=DATE_SUB(NOW(),INTERVAL 24 HOUR)")) as any;
    const [audits] = (await pool.execute("SELECT a.id,a.actorUserId,a.action,a.status,a.error,a.createdAt,u.name actorName,u.email actorEmail FROM adminAuditLogs a LEFT JOIN users u ON u.id=a.actorUserId ORDER BY a.id DESC LIMIT 30")) as any;
    return {
      status: "healthy",
      checkedAt: new Date().toISOString(),
      databaseLatencyMs: Date.now() - started,
      dueReminders: Number(due[0]?.count ?? 0),
      failedEmails24h: Number(failed[0]?.count ?? 0),
      services: {
        database: true,
        email: !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS),
        whatsapp: !!(process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN),
        payments: !!(process.env.PESAPAL_CONSUMER_KEY && process.env.PESAPAL_CONSUMER_SECRET),
        canonicalDomain: (process.env.APP_URL ?? "").replace(/\/$/, "") === "https://affixworld.com",
      },
      jobs,
      emails,
      audits,
    };
  }),
});
