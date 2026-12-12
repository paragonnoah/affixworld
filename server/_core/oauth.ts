import type { Express } from "express";

// Manus OAuth removed — auth is handled via tRPC auth.login / auth.register
export function registerOAuthRoutes(_app: Express) {}
