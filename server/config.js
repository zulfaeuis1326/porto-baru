import "dotenv/config";
import { homedir } from "node:os";
import path from "node:path";

function parseTrustProxy(value) {
  if (!value) return false;
  if (/^\d+$/.test(value)) return Number(value);
  if (value === "true") return true;
  return value;
}

export function loadConfig(overrides = {}) {
  const isProduction = process.env.NODE_ENV === "production" || process.argv.includes("--production");
  const base = {
    isProduction,
    port: Number(process.env.PORT) || 5173,
    host: process.env.HOST || "0.0.0.0",
    dataPath: process.env.ADMIN_DATA_PATH
      ? path.resolve(process.env.ADMIN_DATA_PATH)
      : path.join(homedir(), ".najib-it-portfolio", "admin-data.json"),
    // Bila diisi, data disimpan di PostgreSQL; bila kosong, di berkas JSON (dataPath).
    databaseUrl: process.env.DATABASE_URL || "",
    databaseCaCert: process.env.DATABASE_CA_CERT || "",
    // Vercel selalu berada di belakang satu proxy.
    trustProxy: parseTrustProxy(process.env.TRUST_PROXY || (process.env.VERCEL ? "1" : "")),
    timeZone: process.env.ANALYTICS_TIMEZONE || "Asia/Jakarta",
    cookieSecure: isProduction && process.env.COOKIE_SECURE !== "false",
    admin: {
      username: process.env.ADMIN_USERNAME || "",
      password: process.env.ADMIN_PASSWORD || ""
    },
    session: {
      idleMs: 2 * 60 * 60 * 1000,
      absoluteMs: 8 * 60 * 60 * 1000
    },
    analyticsFlushMs: 10_000
  };
  return {
    ...base,
    ...overrides,
    admin: { ...base.admin, ...overrides.admin },
    session: { ...base.session, ...overrides.session }
  };
}

export const MIN_PASSWORD_LENGTH = 12;
