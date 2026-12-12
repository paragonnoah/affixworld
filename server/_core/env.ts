const WEAK_DEFAULT_SECRET = "affix_default_secret_change_me";
const isProduction = process.env.NODE_ENV === "production";

// Fail fast in production if critical env vars are missing or insecure
if (isProduction) {
  const missing: string[] = [];
  if (!process.env.DATABASE_URL) missing.push("DATABASE_URL");
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET === WEAK_DEFAULT_SECRET) missing.push("JWT_SECRET (must be a strong random secret)");
  if (!process.env.APP_URL) missing.push("APP_URL");
  if (missing.length > 0) {
    console.error("[env] FATAL: Missing required environment variables in production:\n  " + missing.join("\n  "));
    process.exit(1);
  }
}

if (process.env.JWT_SECRET === WEAK_DEFAULT_SECRET && !isProduction) {
  console.warn("[env] WARNING: Using weak default JWT_SECRET. Set a strong secret before deploying.");
}

const configuredAppUrl = process.env.APP_URL ?? "http://localhost:3000";
const appUrl = configuredAppUrl.replace(
  /^https:\/\/(?:www\.)?affix-stay-ride\.com(?=\/|$)/i,
  "https://affixworld.com"
);

export const ENV = {
  jwtSecret: process.env.JWT_SECRET ?? WEAK_DEFAULT_SECRET,
  databaseUrl: process.env.DATABASE_URL ?? "",
  adminEmail: (process.env.ADMIN_EMAIL ?? "").toLowerCase(),
  appUrl,
  isProduction,
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
  appId: process.env.VITE_APP_ID ?? "",
  cookieSecret: process.env.JWT_SECRET ?? WEAK_DEFAULT_SECRET,
};
