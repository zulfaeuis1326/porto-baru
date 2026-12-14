// Unduhan (aplikasi & source code) dan artikel: validasi, slug, dan bentuk data yang aman untuk publik.
import { randomBytes } from "node:crypto";
import { cleanImage, cleanText, cleanUrl, isRecord } from "./validation.js";

export const LIBRARY_TYPES = ["downloads", "posts"];
export const MAX_ENTRIES = 200;
const DOWNLOAD_KINDS = ["app", "source"];

export function slugify(value) {
  const slug = String(value).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  return slug || "konten";
}

function cleanTags(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((tag) => cleanText(tag, 30)).filter(Boolean))].slice(0, 8);
}

// Mengembalikan { entry } bila valid atau { error } dengan pesan untuk admin.
export function cleanEntry(type, body) {
  if (!isRecord(body)) return { error: "Data tidak valid." };
  const entry = {
    title: cleanText(body.title, 120),
    category: cleanText(body.category, 40),
    summary: cleanText(body.summary, 240),
    body: cleanText(body.body, 30000),
    cover: cleanImage(body.cover),
    tags: cleanTags(body.tags),
    status: body.status === "published" ? "published" : "draft",
    featured: body.featured === true
  };
  if (!entry.title) return { error: "Judul wajib diisi." };
  if (entry.cover === null) return { error: "Gambar sampul harus diunggah atau berupa alamat https://." };

  if (type === "downloads") {
    Object.assign(entry, {
      kind: DOWNLOAD_KINDS.includes(body.kind) ? body.kind : "app",
      version: cleanText(body.version, 30),
      platform: cleanText(body.platform, 60),
      license: cleanText(body.license, 60),
      url: cleanUrl(body.url, 500),
      demoUrl: cleanUrl(body.demoUrl, 500)
    });
    if (entry.url === null || entry.demoUrl === null) return { error: "Link unduhan dan demo harus berupa alamat https://." };
    if (entry.status === "published" && (!entry.url || !entry.summary)) return { error: "Untuk diterbitkan, isi ringkasan dan link unduhan." };
  } else if (entry.status === "published" && !entry.body) {
    return { error: "Untuk diterbitkan, isi artikel tidak boleh kosong." };
  }
  return { entry };
}

function uniqueSlug(list, wanted, ownId) {
  const taken = new Set(list.filter((item) => item.id !== ownId).map((item) => item.slug));
  let slug = wanted;
  for (let index = 2; taken.has(slug); index += 1) slug = `${wanted}-${index}`;
  return slug;
}

// Membuat entri baru atau memperbarui yang lama di dalam `list`. Mengembalikan entri hasilnya.
export function saveEntry(list, entry, { id, slug } = {}) {
  const now = new Date().toISOString();
  const index = id ? list.findIndex((item) => item.id === id) : -1;
  if (id && index === -1) return null;
  const previous = index === -1 ? null : list[index];
  const entryId = previous?.id || randomBytes(12).toString("hex");
  const next = {
    ...entry,
    id: entryId,
    // Slug dipertahankan saat diubah supaya link yang sudah dibagikan tidak rusak.
    slug: uniqueSlug(list, slug ? slugify(slug) : previous?.slug || slugify(entry.title), entryId),
    createdAt: previous?.createdAt || now,
    updatedAt: now,
    publishedAt: entry.status === "published" ? previous?.publishedAt || now : null
  };
  if (previous) list[index] = next;
  else list.unshift(next);
  return next;
}

// Memulihkan daftar dari backup: entri yang tidak valid dilewati.
export function restoreLibrary(source) {
  const library = { downloads: [], posts: [] };
  for (const type of LIBRARY_TYPES) {
    for (const item of (Array.isArray(source?.[type]) ? source[type] : []).slice(0, MAX_ENTRIES).reverse()) {
      const { entry } = cleanEntry(type, item);
      if (!entry) continue;
      const saved = saveEntry(library[type], entry, { slug: cleanText(item.slug, 80) });
      if (/^[a-f0-9]{24}$/.test(item.id) && !library[type].some((other) => other !== saved && other.id === item.id)) saved.id = item.id;
      for (const key of ["createdAt", "updatedAt", "publishedAt"]) {
        if (typeof item[key] === "string" && !Number.isNaN(Date.parse(item[key]))) saved[key] = item[key];
      }
    }
  }
  return library;
}

export const counterKey = (type, id) => `${type}:${id}`;

// Daftar publik: hanya yang terbit, tanpa isi panjang; unggulan lalu terbaru di atas.
export function publishedList(library, type, counts) {
  return library[type]
    .filter((item) => item.status === "published")
    .sort((a, b) => Number(b.featured) - Number(a.featured) || b.publishedAt.localeCompare(a.publishedAt))
    .map((item) => publicEntry(type, item, counts, { withBody: false }));
}

export function publicEntry(type, item, counts, { withBody = true } = {}) {
  const { status, body, url, createdAt, ...rest } = item;
  return { ...rest, ...(withBody ? { body } : {}), count: counts[counterKey(type, item.id)] || 0 };
}
