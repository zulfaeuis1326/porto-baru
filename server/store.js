import { chmod, mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { DEFAULT_CONTENT } from "../src/data/content.js";
import { cleanContent, isRecord } from "./validation.js";

const MAX_MESSAGES = 2000;
const MAX_AUDIT_ENTRIES = 200;

export function freshData() {
  return {
    version: 2,
    content: structuredClone(DEFAULT_CONTENT),
    messages: [],
    analytics: { daily: {} },
    auth: {},
    audit: [],
    library: { downloads: [], posts: [] },
    counters: {},
    updatedAt: new Date().toISOString()
  };
}

// Menormalkan data lama (versi 1) ke struktur sekarang dan menolak berkas yang rusak.
export function normalize(saved) {
  const content = cleanContent(saved?.content);
  if (!content || !Array.isArray(saved.messages) || !isRecord(saved.analytics) || !isRecord(saved.analytics.daily)) {
    throw new Error("Struktur admin-data.json tidak valid. Periksa berkas atau pulihkan dari backup.");
  }
  return {
    version: 2,
    content,
    messages: saved.messages.slice(0, MAX_MESSAGES),
    analytics: { daily: saved.analytics.daily },
    auth: isRecord(saved.auth) ? saved.auth : {},
    audit: Array.isArray(saved.audit) ? saved.audit.slice(0, MAX_AUDIT_ENTRIES) : [],
    library: {
      downloads: Array.isArray(saved.library?.downloads) ? saved.library.downloads : [],
      posts: Array.isArray(saved.library?.posts) ? saved.library.posts : []
    },
    counters: isRecord(saved.counters) ? saved.counters : {},
    updatedAt: typeof saved.updatedAt === "string" ? saved.updatedAt : new Date().toISOString()
  };
}

// Penyimpanan berbasis berkas JSON: semua penulisan diantrekan dan atomik (tulis berkas sementara lalu rename).
// Hitungan kunjungan dikumpulkan di memori dan ditulis berkala agar tidak menulis disk di setiap kunjungan.
export class Store {
  constructor(filePath, { flushMs = 10_000 } = {}) {
    this.filePath = filePath;
    this.flushMs = flushMs;
    this.data = null;
    this.queue = Promise.resolve();
    this.pendingVisits = new Map();
    this.flushTimer = null;
  }

  async load() {
    try {
      this.data = normalize(JSON.parse(await readFile(this.filePath, "utf8")));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      this.data = freshData();
      await this.write(this.data);
    }
    return this;
  }

  // Berkas JSON hanya ditulis satu proses, jadi data di memori selalu terbaru.
  async refresh() {}

  get snapshot() {
    return this.data;
  }

  async write(next) {
    const temporaryPath = `${this.filePath}.${process.pid}.tmp`;
    await mkdir(path.dirname(this.filePath), { recursive: true });
    await writeFile(temporaryPath, JSON.stringify(next, null, 2), { encoding: "utf8", mode: 0o600 });
    await rename(temporaryPath, this.filePath);
    await chmod(this.filePath, 0o600).catch(() => {});
  }

  // Menjalankan perubahan pada salinan data lalu menyimpannya; data di memori hanya berganti bila penulisan berhasil.
  update(mutator, { touch = true } = {}) {
    const operation = this.queue.then(async () => {
      const next = structuredClone(this.data);
      // Salin kunjungan yang tertunda; kunjungan yang masuk selama penulisan tetap tertunda untuk berikutnya.
      const applied = new Map(this.pendingVisits);
      for (const [day, count] of applied) next.analytics.daily[day] = (next.analytics.daily[day] || 0) + count;
      const result = mutator(next);
      next.messages = next.messages.slice(0, MAX_MESSAGES);
      next.audit = next.audit.slice(0, MAX_AUDIT_ENTRIES);
      if (touch) next.updatedAt = new Date().toISOString();
      await this.write(next);
      this.data = next;
      for (const [day, count] of applied) {
        const remaining = (this.pendingVisits.get(day) || 0) - count;
        if (remaining > 0) this.pendingVisits.set(day, remaining);
        else this.pendingVisits.delete(day);
      }
      return result;
    });
    this.queue = operation.catch(() => {});
    return operation;
  }

  recordVisit(day) {
    this.pendingVisits.set(day, (this.pendingVisits.get(day) || 0) + 1);
    if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => {
        this.flushTimer = null;
        this.flush().catch((error) => console.error("Gagal menyimpan statistik kunjungan:", error));
      }, this.flushMs);
      this.flushTimer.unref?.();
    }
  }

  visitsFor(day) {
    return (this.data.analytics.daily[day] || 0) + (this.pendingVisits.get(day) || 0);
  }

  totalVisits() {
    let total = 0;
    for (const value of Object.values(this.data.analytics.daily)) total += value;
    for (const value of this.pendingVisits.values()) total += value;
    return total;
  }

  async flush() {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.pendingVisits.size === 0) return this.queue;
    return this.update(() => {}, { touch: false });
  }

  async close() {
    await this.flush();
  }

  // Hitungan unduhan dan baca per entri.
  async counts() {
    return this.data.counters;
  }

  // Gambar disimpan sebagai berkas di folder media di samping berkas data.
  get mediaDir() {
    return path.join(path.dirname(this.filePath), "media");
  }

  async saveMedia({ id, mime, data }) {
    await mkdir(this.mediaDir, { recursive: true });
    await writeFile(path.join(this.mediaDir, `${id}.${mime.split("/")[1]}`), data, { mode: 0o600 });
  }

  async findMediaFile(id) {
    const names = await readdir(this.mediaDir).catch(() => []);
    return names.find((name) => name.startsWith(`${id}.`)) || null;
  }

  async readMedia(id) {
    const name = await this.findMediaFile(id);
    if (!name) return null;
    return { mime: `image/${name.split(".")[1]}`, data: await readFile(path.join(this.mediaDir, name)) };
  }

  async listMedia() {
    const names = await readdir(this.mediaDir).catch(() => []);
    return Promise.all(names.map(async (name) => ({
      id: name.split(".")[0],
      createdAt: (await stat(path.join(this.mediaDir, name))).mtime.toISOString()
    })));
  }

  async deleteMedia(ids) {
    for (const id of ids) {
      const name = await this.findMediaFile(id);
      if (name) await rm(path.join(this.mediaDir, name), { force: true });
    }
  }

  increment(key) {
    return this.update((data) => { data.counters[key] = (data.counters[key] || 0) + 1; }, { touch: false });
  }

  audit(type, details = {}) {
    return this.update((data) => {
      data.audit.unshift({ at: new Date().toISOString(), type, ...details });
    }, { touch: false });
  }
}
