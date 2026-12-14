import express from "express";
import { loadConfig } from "./config.js";
import { apiErrorHandler, apiNotFound, apiRequestGuard, noStore, readCookie, securityHeaders } from "./http.js";
import { PgRateLimiter, PgSessionStore } from "./pg-security.js";
import { PgStore } from "./pg-store.js";
import { adminRoutes } from "./routes/admin.js";
import { authRoutes } from "./routes/auth.js";
import { publicRoutes } from "./routes/public.js";
import { RateLimiter, SessionStore } from "./security.js";
import { Store } from "./store.js";

// Membangun aplikasi Express untuk API. Frontend (Vite atau dist) dipasang terpisah oleh server.js,
// sehingga aplikasi ini bisa diuji langsung tanpa build frontend.
export async function createApp(overrides = {}) {
  const config = loadConfig(overrides);
  const options = { flushMs: config.analyticsFlushMs };
  const store = await (config.databaseUrl
    ? new PgStore(config.databaseUrl, { ...options, importPath: config.dataPath, caCert: config.databaseCaCert })
    : new Store(config.dataPath, options)).load();
  const sessions = config.databaseUrl ? new PgSessionStore(store.pool, config.session) : new SessionStore(config.session);
  const createLimiter = (name, settings) => (config.databaseUrl
    ? new PgRateLimiter(store.pool, name, settings)
    : new RateLimiter(settings));
  const cookieName = config.cookieSecure ? "__Host-admin_session" : "admin_session";
  const cookieOptions = { httpOnly: true, secure: config.cookieSecure, sameSite: "strict", path: "/" };
  const cookie = {
    read: (req) => readCookie(req, cookieName),
    set: (res, token) => res.cookie(cookieName, token, { ...cookieOptions, maxAge: config.session.absoluteMs }),
    clear: (res) => res.clearCookie(cookieName, cookieOptions)
  };
  const dayFormatter = new Intl.DateTimeFormat("en-CA", { timeZone: config.timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  const dayKey = (date = new Date()) => dayFormatter.format(date);
  const context = { config, store, sessions, cookie, dayKey, createLimiter };

  const app = express();
  app.disable("x-powered-by");
  if (config.trustProxy) app.set("trust proxy", config.trustProxy);
  app.use(securityHeaders(config));
  app.use("/api", apiRequestGuard({ trustProxy: config.trustProxy, jsonExempt: ["/analytics/pageview"] }));
  // Berkas backup berisi artikel, jadi boleh lebih besar (batas Vercel 4,5 MB).
  app.use(["/api/admin/import", "/api/admin/media"], express.json({ limit: "4mb" }));
  app.use("/api", express.json({ limit: "200kb" }));
  // Ambil data terbaru sebelum rute yang membacanya (tidak berpengaruh untuk penyimpanan berkas).
  app.use(["/api/content", "/api/posts", "/api/downloads", "/api/auth", "/api/admin"], async (_req, _res, next) => { await store.refresh(); next(); });
  app.use("/api", publicRoutes(context));
  app.use("/api/auth", noStore, authRoutes(context));
  app.use("/api/admin", noStore, adminRoutes(context));
  app.use(apiNotFound);
  app.use(apiErrorHandler);

  return { app, config, store, sessions };
}
