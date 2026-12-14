import { Router } from "express";
import { MIN_PASSWORD_LENGTH } from "../config.js";
import { hashPassword } from "../security.js";
import { MAX_MEDIA, decodeUpload, pruneMedia } from "../media.js";
import { LIBRARY_TYPES, MAX_ENTRIES, cleanEntry, counterKey, restoreLibrary, saveEntry } from "../library.js";
import { cleanContent, cleanText, isRecord, isValidId } from "../validation.js";
import { credentialsOf, passwordMatches } from "./auth.js";

const ANALYTICS_RANGES = [7, 30, 90];
const SESSION_ID_PATTERN = /^[a-f0-9]{64}$/;

export function adminRoutes(context) {
  const { store, sessions, cookie, dayKey, createLimiter } = context;
  const router = Router();
  const passwordLimiter = createLimiter("password", { windowMs: 15 * 60 * 1000, max: 5 });

  router.use(async (req, res, next) => {
    const session = await sessions.resolve(cookie.read(req));
    if (!session) return res.status(401).json({ error: "Sesi admin berakhir. Silakan masuk kembali." });
    req.session = session;
    return next();
  });

  const lastDays = (count) => {
    const today = new Date(`${dayKey()}T00:00:00Z`);
    return Array.from({ length: count }, (_value, index) => {
      const date = new Date(today);
      date.setUTCDate(date.getUTCDate() - (count - 1 - index));
      const key = date.toISOString().slice(0, 10);
      return { date: key, visits: store.visitsFor(key) };
    });
  };

  router.get("/overview", async (_req, res) => {
    const { content, messages, updatedAt, library } = store.snapshot;
    const counts = await store.counts();
    const summarize = (type) => ({
      total: library[type].length,
      published: library[type].filter((item) => item.status === "published").length,
      hits: library[type].reduce((sum, item) => sum + (counts[counterKey(type, item.id)] || 0), 0)
    });
    const week = lastDays(7);
    res.json({
      unreadMessages: messages.filter((message) => !message.read).length,
      totalMessages: messages.length,
      latestMessages: messages.slice(0, 4).map(({ id, name, email, message, createdAt, read }) => ({
        id, name, email, read, createdAt, preview: message.slice(0, 140)
      })),
      visitsToday: week[week.length - 1].visits,
      visitsWeek: week.reduce((sum, day) => sum + day.visits, 0),
      week,
      library: { downloads: summarize("downloads"), posts: summarize("posts") },
      contentCounts: {
        projects: content.projects.length,
        services: content.services.length,
        experiences: content.experiences.length,
        testimonials: content.testimonials.length
      },
      updatedAt
    });
  });

  router.post("/media", async (req, res) => {
    const { media, error } = decodeUpload(req.body);
    if (error) return res.status(400).json({ error });
    if (await pruneMedia(store) >= MAX_MEDIA) return res.status(400).json({ error: `Maksimal ${MAX_MEDIA} gambar.` });
    await store.saveMedia(media);
    return res.status(201).json({ url: `/api/media/${media.id}` });
  });

  const libraryType = (req, res, next) => (LIBRARY_TYPES.includes(req.params.type)
    ? next()
    : res.status(404).json({ error: "Endpoint API tidak ditemukan." }));

  router.get("/library/:type", libraryType, async (req, res) => {
    const counts = await store.counts();
    const items = store.snapshot.library[req.params.type];
    res.json({ items: items.map((item) => ({ ...item, count: counts[counterKey(req.params.type, item.id)] || 0 })) });
  });

  const writeEntry = async (req, res, id) => {
    const { type } = req.params;
    const { entry, error } = cleanEntry(type, req.body);
    if (error) return res.status(400).json({ error });
    const result = await store.update((data) => {
      const list = data.library[type];
      if (!id && list.length >= MAX_ENTRIES) return "full";
      const saved = saveEntry(list, entry, { id, slug: cleanText(req.body.slug, 80) });
      if (saved) data.audit.unshift({ at: new Date().toISOString(), type: id ? "entry_updated" : "entry_created", ip: req.ip });
      return saved;
    }, { touch: false });
    if (result === "full") return res.status(400).json({ error: `Maksimal ${MAX_ENTRIES} entri. Hapus yang tidak dipakai.` });
    if (!result) return res.status(404).json({ error: "Konten tidak ditemukan." });
    return res.status(id ? 200 : 201).json({ item: result });
  };

  router.post("/library/:type", libraryType, (req, res) => writeEntry(req, res, null));
  router.put("/library/:type/:id", libraryType, (req, res) => (isValidId(req.params.id)
    ? writeEntry(req, res, req.params.id)
    : res.status(400).json({ error: "Permintaan tidak valid." })));

  router.delete("/library/:type/:id", libraryType, async (req, res) => {
    if (!isValidId(req.params.id)) return res.status(400).json({ error: "Permintaan tidak valid." });
    const found = await store.update((data) => {
      const list = data.library[req.params.type];
      const index = list.findIndex((item) => item.id === req.params.id);
      if (index === -1) return false;
      list.splice(index, 1);
      data.audit.unshift({ at: new Date().toISOString(), type: "entry_deleted", ip: req.ip });
      return true;
    }, { touch: false });
    if (!found) return res.status(404).json({ error: "Konten tidak ditemukan." });
    return res.json({ deleted: true });
  });

  router.put("/content", async (req, res) => {
    const content = cleanContent(req.body);
    if (!content) return res.status(400).json({ error: "Data portofolio tidak valid atau ada isian wajib yang kosong." });
    await store.update((data) => {
      data.content = content;
      data.audit.unshift({ at: new Date().toISOString(), type: "content_updated", ip: req.ip });
    });
    return res.json({ content, updatedAt: store.snapshot.updatedAt });
  });

  router.get("/messages", (req, res) => {
    const status = ["unread", "read"].includes(req.query.status) ? req.query.status : "all";
    const query = cleanText(req.query.q, 100).toLowerCase();
    const pageSize = Math.min(50, Math.max(5, Number(req.query.pageSize) || 20));
    const { messages } = store.snapshot;
    const filtered = messages.filter((message) => {
      if (status === "unread" && message.read) return false;
      if (status === "read" && !message.read) return false;
      if (!query) return true;
      return `${message.name}\n${message.email}\n${message.message}`.toLowerCase().includes(query);
    });
    const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
    const page = Math.min(pageCount, Math.max(1, Number(req.query.page) || 1));
    res.json({
      messages: filtered.slice((page - 1) * pageSize, page * pageSize),
      total: filtered.length,
      page,
      pageCount,
      counts: { all: messages.length, unread: messages.filter((message) => !message.read).length }
    });
  });

  router.post("/messages/mark-all-read", async (_req, res) => {
    const updated = await store.update((data) => {
      let count = 0;
      data.messages.forEach((message) => { if (!message.read) { message.read = true; count += 1; } });
      return count;
    }, { touch: false });
    res.json({ updated });
  });

  router.patch("/messages/:id", async (req, res) => {
    if (!isValidId(req.params.id) || typeof req.body?.read !== "boolean") {
      return res.status(400).json({ error: "Permintaan tidak valid." });
    }
    const found = await store.update((data) => {
      const message = data.messages.find((item) => item.id === req.params.id);
      if (message) message.read = req.body.read;
      return Boolean(message);
    }, { touch: false });
    if (!found) return res.status(404).json({ error: "Pesan tidak ditemukan." });
    return res.json({ updated: true });
  });

  router.delete("/messages/:id", async (req, res) => {
    if (!isValidId(req.params.id)) return res.status(400).json({ error: "Permintaan tidak valid." });
    const found = await store.update((data) => {
      const before = data.messages.length;
      data.messages = data.messages.filter((item) => item.id !== req.params.id);
      return data.messages.length < before;
    }, { touch: false });
    if (!found) return res.status(404).json({ error: "Pesan tidak ditemukan." });
    return res.json({ deleted: true });
  });

  router.get("/analytics", (req, res) => {
    const range = ANALYTICS_RANGES.includes(Number(req.query.days)) ? Number(req.query.days) : 7;
    const days = lastDays(range);
    res.json({ range, days, total: days.reduce((sum, day) => sum + day.visits, 0), allTime: store.totalVisits(), timeZone: context.config.timeZone });
  });

  router.get("/export", async (req, res) => {
    await store.flush();
    const { content, messages, analytics, library } = store.snapshot;
    await store.audit("backup_exported", { ip: req.ip });
    res.set("Content-Disposition", `attachment; filename="portfolio-backup-${dayKey()}.json"`);
    res.json({ format: "najib-portfolio-backup", version: 2, exportedAt: new Date().toISOString(), content, messages, analytics, library });
  });

  router.post("/import", async (req, res) => {
    const source = isRecord(req.body?.content) ? req.body.content : null;
    const content = cleanContent(source);
    if (!content) return res.status(400).json({ error: "Berkas backup tidak berisi konten portofolio yang valid." });
    const library = isRecord(req.body.library) ? restoreLibrary(req.body.library) : null;
    await store.update((data) => {
      data.content = content;
      if (library) data.library = library;
      data.audit.unshift({ at: new Date().toISOString(), type: "content_imported", ip: req.ip });
    });
    return res.json({ content, updatedAt: store.snapshot.updatedAt });
  });

  router.get("/security", async (req, res) => {
    const credentials = credentialsOf(context);
    const auth = store.snapshot.auth || {};
    res.json({
      username: credentials.username,
      passwordSource: credentials.passwordHash ? "dashboard" : "env",
      passwordChangedAt: auth.passwordChangedAt || null,
      sessions: (await sessions.list())
        .sort((a, b) => b.lastSeen - a.lastSeen)
        .map(({ id, createdAt, lastSeen, userAgent, ip }) => ({
          id,
          current: id === req.session.id,
          createdAt: new Date(createdAt).toISOString(),
          lastSeen: new Date(lastSeen).toISOString(),
          userAgent,
          ip
        })),
      audit: store.snapshot.audit.slice(0, 50)
    });
  });

  router.post("/password", async (req, res) => {
    const key = req.session.id;
    if (await passwordLimiter.isLimited(key)) {
      return res.status(429).json({ error: "Terlalu banyak percobaan. Coba lagi dalam 15 menit." });
    }
    const currentPassword = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : "";
    const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
    const credentials = credentialsOf(context);

    if (!(await passwordMatches(credentials, currentPassword))) {
      await passwordLimiter.hit(key);
      return res.status(400).json({ error: "Password saat ini salah." });
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > 256) {
      return res.status(400).json({ error: `Password baru harus ${MIN_PASSWORD_LENGTH}–256 karakter.` });
    }
    if (newPassword === currentPassword || newPassword.toLowerCase().includes(credentials.username.toLowerCase())) {
      return res.status(400).json({ error: "Password baru tidak boleh sama dengan password lama atau memuat username." });
    }

    const passwordHash = await hashPassword(newPassword);
    await store.update((data) => {
      data.auth = { ...data.auth, username: credentials.username, passwordHash, passwordChangedAt: new Date().toISOString() };
      data.audit.unshift({ at: new Date().toISOString(), type: "password_changed", ip: req.ip });
    }, { touch: false });
    await passwordLimiter.reset(key);
    const revoked = await sessions.revokeAllExcept(req.session.id);
    return res.json({ changed: true, revokedSessions: revoked });
  });

  router.post("/sessions/revoke-others", async (req, res) => {
    const revoked = await sessions.revokeAllExcept(req.session.id);
    await store.audit("sessions_revoked", { ip: req.ip, count: revoked });
    res.json({ revoked });
  });

  router.delete("/sessions/:id", async (req, res) => {
    if (!SESSION_ID_PATTERN.test(req.params.id)) return res.status(400).json({ error: "Permintaan tidak valid." });
    if (!(await sessions.revoke(req.params.id))) return res.status(404).json({ error: "Sesi tidak ditemukan." });
    await store.audit("session_revoked", { ip: req.ip });
    if (req.params.id === req.session.id) cookie.clear(res);
    return res.json({ revoked: true, current: req.params.id === req.session.id });
  });

  return router;
}
