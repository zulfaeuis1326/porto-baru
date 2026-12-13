import { Router } from "express";
import { cleanContactMessage, isRecord } from "../validation.js";
import { randomBytes } from "node:crypto";

export function publicRoutes({ store, dayKey, createLimiter }) {
  const router = Router();
  const contactLimiter = createLimiter("contact", { windowMs: 15 * 60 * 1000, max: 5 });
  const pageviewLimiter = createLimiter("pageview", { windowMs: 15 * 60 * 1000, max: 30 });
  const sweep = setInterval(async () => {
    try { await contactLimiter.sweep(); await pageviewLimiter.sweep(); } catch (error) { console.error(error.message); }
  }, 10 * 60 * 1000);
  sweep.unref();

  router.get("/health", (_req, res) => {
    res.set("Cache-Control", "no-store").json({ status: "ok" });
  });

  router.get("/content", (_req, res) => {
    // no-cache + ETag bawaan Express: browser memvalidasi ulang dan menerima 304 bila konten tidak berubah.
    res.set("Cache-Control", "no-cache").json(store.snapshot.content);
  });

  router.post("/contact", async (req, res) => {
    if (await contactLimiter.isLimited(req.ip)) {
      res.set("Retry-After", String(await contactLimiter.retryAfterSeconds(req.ip)));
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
    await contactLimiter.hit(req.ip);
    const entry = { id: randomBytes(12).toString("hex"), ...message, createdAt: new Date().toISOString(), read: false };
    await store.update((data) => { data.messages.unshift(entry); }, { touch: false });
    return res.status(201).json({ sent: true });
  });

  router.post("/analytics/pageview", async (req, res) => {
    if (!(await pageviewLimiter.isLimited(req.ip))) {
      await pageviewLimiter.hit(req.ip);
      await store.recordVisit(dayKey());
    }
    res.status(204).end();
  });

  return router;
}
