import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import { parse as parseCookieHeader } from "cookie";
import type { Request } from "express";
import { SignJWT, jwtVerify } from "jose";
import type { User } from "../../drizzle/schema";
import * as db from "../db";
import { ENV } from "./env";

export type SessionPayload = {
  sub: string; // user DB id as string
  name: string;
};

class AffixSdk {
  private get jwtSecret(): Uint8Array {
    return new TextEncoder().encode(ENV.jwtSecret);
  }

  async createSessionToken(
    userId: number,
    options: { name?: string; expiresInMs?: number } = {}
  ): Promise<string> {
    const { name = "", expiresInMs = ONE_YEAR_MS } = options;
    const expiresAt = new Date(Date.now() + expiresInMs);
    return new SignJWT({ name })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(String(userId))
      .setIssuedAt()
      .setExpirationTime(expiresAt)
      .sign(this.jwtSecret);
  }

  async verifySession(
    cookieValue: string | undefined | null
  ): Promise<SessionPayload | null> {
    if (!cookieValue) return null;
    try {
      const { payload } = await jwtVerify(cookieValue, this.jwtSecret);
      if (!payload.sub) return null;
      return { sub: payload.sub, name: (payload["name"] as string) ?? "" };
    } catch {
      return null;
    }
  }

  async authenticateRequest(req: Request): Promise<User> {
    const cookies = parseCookieHeader(req.headers.cookie ?? "");
    const session = await this.verifySession(cookies[COOKIE_NAME]);
    if (!session) throw new Error("No valid session");

    const userId = parseInt(session.sub);
    if (isNaN(userId)) throw new Error("Invalid session payload");

    const user = await db.getUserById(userId);
    if (!user) throw new Error("User not found");

    return user;
  }
}

export const sdk = new AffixSdk();
