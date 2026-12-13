import { Router } from "express";
import { MIN_PASSWORD_LENGTH } from "../config.js";
import { RateLimiter, safeEqual, verifyPassword } from "../security.js";

// Kredensial aktif: password yang diganti lewat dashboard (hash scrypt di berkas data) diutamakan,
// jika belum ada dipakai ADMIN_USERNAME / ADMIN_PASSWORD dari environment.
export function credentialsOf({ store, config }) {
  const auth = store.snapshot.auth || {};
  return {
    username: auth.username || config.admin.username,
    passwordHash: auth.passwordHash || "",
    envPassword: config.admin.password
  };
}

export function isLoginConfigured(credentials) {
  return Boolean(credentials.username && (credentials.passwordHash || credentials.envPassword.length >= MIN_PASSWORD_LENGTH));
}

export async function passwordMatches(credentials, password) {
  const submitted = typeof password === "string" ? password.slice(0, 1024) : "";
  if (credentials.passwordHash) return verifyPassword(submitted, credentials.passwordHash);
  return safeEqual(submitted, credentials.envPassword);
}

export function authRoutes(context) {
  const { store, sessions, cookie } = context;
  const router = Router();
  const ipLimiter = new RateLimiter({ windowMs: 15 * 60 * 1000, max: 5 });
  const userLimiter = new RateLimiter({ windowMs: 15 * 60 * 1000, max: 10 });
  const sweep = setInterval(() => { ipLimiter.sweep(); userLimiter.sweep(); sessions.sweep(); }, 10 * 60 * 1000);
  sweep.unref();

  router.get("/session", (req, res) => {
    const session = sessions.resolve(cookie.read(req));
    if (!session) return res.json({ authenticated: false });
    return res.json({ authenticated: true, username: credentialsOf(context).username, expiresAt: new Date(session.expiresAt).toISOString() });
  });

  router.post("/login", async (req, res) => {
    const credentials = credentialsOf(context);
    if (!isLoginConfigured(credentials)) {
      return res.status(503).json({ error: `Login admin belum dikonfigurasi. Isi ADMIN_USERNAME dan ADMIN_PASSWORD (minimal ${MIN_PASSWORD_LENGTH} karakter) di .env.` });
    }

    const username = typeof req.body?.username === "string" ? req.body.username.slice(0, 200) : "";
    const userKey = username.trim().toLowerCase();
    if (ipLimiter.isLimited(req.ip) || userLimiter.isLimited(userKey)) {
      const seconds = Math.max(ipLimiter.retryAfterSeconds(req.ip), userLimiter.retryAfterSeconds(userKey));
      res.set("Retry-After", String(seconds));
      return res.status(429).json({ error: `Terlalu banyak percobaan masuk. Coba lagi dalam ${Math.ceil(seconds / 60)} menit.`, retryAfter: seconds });
    }

    // Password selalu diperiksa meski username salah, supaya waktu respons tidak membocorkan username.
    const usernameOk = safeEqual(username, credentials.username);
    const passwordOk = await passwordMatches(credentials, req.body?.password);
    if (!usernameOk || !passwordOk) {
      ipLimiter.hit(req.ip);
      userLimiter.hit(userKey);
      await store.audit("login_failed", { ip: req.ip });
      return res.status(401).json({ error: "Username atau password salah." });
    }

    ipLimiter.reset(req.ip);
    userLimiter.reset(userKey);
    const previous = sessions.resolve(cookie.read(req));
    if (previous) sessions.revoke(previous.id);
    const { token } = sessions.create({ userAgent: req.get("user-agent"), ip: req.ip });
    cookie.set(res, token);
    await store.audit("login_success", { ip: req.ip });
    return res.json({ authenticated: true, username: credentials.username });
  });

  router.post("/logout", async (req, res) => {
    const session = sessions.resolve(cookie.read(req));
    if (session) {
      sessions.revoke(session.id);
      await store.audit("logout", { ip: req.ip });
    }
    cookie.clear(res);
    res.json({ authenticated: false });
  });

  return router;
}
