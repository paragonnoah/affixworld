import { getRawPoolExport } from "../db";

export async function runTrackedJob(name: string, task: () => Promise<unknown>) {
  const pool = await getRawPoolExport();
  if (!pool) throw new Error("Database unavailable");
  const connection = await pool.getConnection();
  let runId: number | null = null;
  let locked = false;
  try {
    const [lockRows] = (await connection.execute("SELECT GET_LOCK(?,0) acquired", [`affix-job:${name}`])) as any;
    locked = Number(lockRows?.[0]?.acquired) === 1;
    if (!locked) return { skipped: true };
    const [insert] = (await connection.execute("INSERT INTO infrastructureJobRuns (jobName,status,startedAt) VALUES (?,'running',NOW())", [name])) as any;
    runId = Number(insert.insertId);
    let lastError: unknown;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await task();
        lastError = undefined;
        break;
      } catch (error) {
        lastError = error;
        if (attempt < 3)
          await new Promise(resolve => setTimeout(resolve, attempt * 750));
      }
    }
    if (lastError) throw lastError;
    await connection.execute("UPDATE infrastructureJobRuns SET status='succeeded',finishedAt=NOW() WHERE id=?", [runId]);
    return { skipped: false, succeeded: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (runId) await connection.execute("UPDATE infrastructureJobRuns SET status='failed',error=?,finishedAt=NOW() WHERE id=?", [message.slice(0, 2000), runId]);
    console.error(`[job:${name}]`, message);
    return { skipped: false, succeeded: false, error: message };
  } finally {
    if (locked) await connection.execute("SELECT RELEASE_LOCK(?)", [`affix-job:${name}`]).catch(() => {});
    connection.release();
  }
}
