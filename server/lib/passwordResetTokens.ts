import { createHash, randomBytes } from "node:crypto";

export const PASSWORD_RESET_TOKEN_SCHEMA = `CREATE TABLE IF NOT EXISTS passwordResetTokens (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  userId INT NOT NULL,
  tokenHash VARCHAR(64) NOT NULL UNIQUE,
  expiresAt DATETIME NOT NULL,
  usedAt DATETIME NULL,
  createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_password_reset_user (userId),
  INDEX idx_password_reset_expiry (expiresAt, usedAt)
)`;

type SqlConnection = {
  beginTransaction(): Promise<void>;
  execute(sql: string, params?: unknown[]): Promise<any>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  release(): void;
};

type SqlPool = { getConnection(): Promise<SqlConnection> };

export function hashPasswordResetToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function issuePasswordResetToken(
  pool: SqlPool,
  userId: number
): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const tokenHash = hashPasswordResetToken(token);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute(
      `UPDATE passwordResetTokens SET usedAt=NOW() WHERE userId=? AND usedAt IS NULL`,
      [userId]
    );
    await connection.execute(
      `INSERT INTO passwordResetTokens (userId,tokenHash,expiresAt) VALUES (?,?,DATE_ADD(NOW(), INTERVAL 1 HOUR))`,
      [userId, tokenHash]
    );
    await connection.commit();
    return token;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function consumePasswordResetToken(
  pool: SqlPool,
  token: string,
  passwordHash: string
): Promise<boolean> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      `SELECT id,userId FROM passwordResetTokens
       WHERE tokenHash=? AND usedAt IS NULL AND expiresAt>NOW()
       LIMIT 1 FOR UPDATE`,
      [hashPasswordResetToken(token)]
    );
    const record = rows?.[0];
    if (!record) {
      await connection.rollback();
      return false;
    }
    await connection.execute(
      `UPDATE users SET passwordHash=?,loginMethod='email' WHERE id=?`,
      [passwordHash, record.userId]
    );
    await connection.execute(
      `UPDATE passwordResetTokens SET usedAt=NOW() WHERE id=?`,
      [record.id]
    );
    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
