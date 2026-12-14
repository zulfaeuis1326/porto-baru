import { Router } from "express";
import { cleanContactMessage, isRecord } from "../validation.js";
import { randomBytes } from "node:crypto";
import { counterKey, publicEntry, publishedList } from "../library.js";
import { isValidId } from "../validation.js";

export function publicRoutes({ store, dayKey, createLimiter }) {
  const router = Router();
  const contactLimiter = createLimiter("contact", { windowMs: 15 * 60 * 1000, max: 5 });
  const pageviewLimiter = createLimiter("pageview", { windowMs: 15 * 60 * 1000, max: 30 });
  // Satu pengunjung hanya menambah hitungan sekali per entri dalam satu jendela waktu.
  const countLimiter = createLimiter("count", { windowMs: 30 * 60 * 1000, max: 1 });
  const sweep = setInterval(async () => {
    try { await contactLimiter.sweep(); await pageviewLimiter.sweep(); await countLimiter.sweep(); } catch (error) { console.error(error.message); }
  }, 10 * 60 * 1000);
  sweep.unref();

  router.get("/health", (_req, res) => {
    res.set("Cache-Control", "no-store").json({ status: "ok" });
  });

  router.get("/content", (_req, res) => {
    // no-cache + ETag bawaan Express: browser memvalidasi ulang dan menerima 304 bila konten tidak berubah.
    res.set("Cache-Control", "no-cache").json(store.snapshot.content);
  });

  const countOnce = async (req, key) => {
    const visitor = `${req.ip}|${key}`;
    if (await countLimiter.isLimited(visitor)) return;
    await countLimiter.hit(visitor);
    await store.increment(key);
  };
  const findPublished = (type, slug) => store.snapshot.library[type]
    .find((item) => item.status === "published" && item.slug === slug);

  for (const type of ["downloads", "posts"]) {
    router.get(`/${type}`, async (_req, res) => {
      res.set("Cache-Control", "no-cache").json(publishedList(store.snapshot.library, type, await store.counts()));
    });
    router.get(`/${type}/:slug`, async (req, res) => {
      const item = findPublished(type, req.params.slug);
      if (!item) return res.status(404).json({ error: "Konten tidak ditemukan atau belum diterbitkan." });
      if (type === "posts") await countOnce(req, counterKey(type, item.id));
      return res.set("Cache-Control", "no-cache").json(publicEntry(type, item, await store.counts()));
    });
  }

  // Tujuan link hanya berasal dari isian admin dan sudah divalidasi https.
  router.get("/downloads/:slug/get", async (req, res) => {
    const item = findPublished("downloads", req.params.slug);
    if (!item) return res.status(404).json({ error: "Unduhan tidak ditemukan." });
    await countOnce(req, counterKey("downloads", item.id));
    return res.set("Cache-Control", "no-store").redirect(302, item.url);
  });

  router.get("/media/:id", async (req, res) => {
    const media = isValidId(req.params.id) ? await store.readMedia(req.params.id) : null;
    if (!media) return res.status(404).json({ error: "Gambar tidak ditemukan." });
    return res.set({
      "Content-Type": media.mime,
      // ID gambar tidak pernah dipakai ulang, jadi aman di-cache selamanya.
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'; sandbox"
    }).send(media.data);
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
