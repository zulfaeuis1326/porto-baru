import { Router } from "express";
import { RateLimiter } from "../security.js";
import { cleanContactMessage, isRecord } from "../validation.js";
import { randomBytes } from "node:crypto";

export function publicRoutes({ store, dayKey }) {
  const router = Router();
  const contactLimiter = new RateLimiter({ windowMs: 15 * 60 * 1000, max: 5 });
  const pageviewLimiter = new RateLimiter({ windowMs: 15 * 60 * 1000, max: 30 });
  const sweep = setInterval(() => { contactLimiter.sweep(); pageviewLimiter.sweep(); }, 10 * 60 * 1000);
  sweep.unref();

  router.get("/health", (_req, res) => {
    res.set("Cache-Control", "no-store").json({ status: "ok" });
  });

  router.get("/content", (_req, res) => {
    // no-cache + ETag bawaan Express: browser memvalidasi ulang dan menerima 304 bila konten tidak berubah.
    res.set("Cache-Control", "no-cache").json(store.snapshot.content);
  });

  router.post("/contact", async (req, res) => {
    if (contactLimiter.isLimited(req.ip)) {
      res.set("Retry-After", String(contactLimiter.retryAfterSeconds(req.ip)));
      return res.status(429).json({ error: "Terlalu banyak pesan terkirim. Coba lagi beberapa saat." });
    }
    // Honeypot: kolom "website" tersembunyi dari manusia. Bila terisi, anggap bot dan jangan simpan.
    if (isRecord(req.body) && typeof req.body.website === "string" && req.body.website.trim()) {
      return res.status(201).json({ sent: true });
    }
    const message = cleanContactMessage(req.body);
    if (!message) {
      return res.status(400).json({ error: "Nama, email yang valid, dan pesan minimal 5 karakter wajib diisi." });
    }
    contactLimiter.hit(req.ip);
    const entry = { id: randomBytes(12).toString("hex"), ...message, createdAt: new Date().toISOString(), read: false };
    await store.update((data) => { data.messages.unshift(entry); }, { touch: false });
    return res.status(201).json({ sent: true });
  });

  router.post("/analytics/pageview", (req, res) => {
    if (!pageviewLimiter.isLimited(req.ip)) {
      pageviewLimiter.hit(req.ip);
      store.recordVisit(dayKey());
    }
    res.status(204).end();
  });

  return router;
}
