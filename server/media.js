// Gambar yang diunggah admin. Jenis file ditentukan dari isi berkas, bukan dari klaim klien; SVG ditolak (bisa berisi skrip).
import { randomBytes } from "node:crypto";

export const MAX_IMAGE_BYTES = 2.5 * 1024 * 1024;
export const MEDIA_PATH = /^\/api\/media\/([a-f0-9]{24})$/;
const MAX_MEDIA = 1000;
const ORPHAN_GRACE_MS = 24 * 60 * 60 * 1000;

export function detectImage(buffer) {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) return "image/jpeg";
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))) return "image/png";
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (/^GIF8[79]a$/.test(buffer.toString("ascii", 0, 6))) return "image/gif";
  return null;
}

export function decodeUpload(body) {
  const data = typeof body?.data === "string" ? body.data.replace(/^data:[^,]*,/, "") : "";
  if (!data || !/^[A-Za-z0-9+/]+=*$/.test(data)) return { error: "Berkas gambar tidak terbaca." };
  const buffer = Buffer.from(data, "base64");
  if (buffer.length > MAX_IMAGE_BYTES) return { error: "Gambar terlalu besar (maksimal 2,5 MB)." };
  const mime = detectImage(buffer);
  if (!mime) return { error: "Format gambar harus JPG, PNG, WebP, atau GIF." };
  return { media: { id: randomBytes(12).toString("hex"), mime, data: buffer } };
}

// Hapus gambar yang tidak dipakai di konten mana pun dan sudah lebih dari sehari
// (gambar yang baru diunggah tapi formulirnya belum disimpan tidak ikut terhapus).
export async function pruneMedia(store) {
  const used = JSON.stringify([store.snapshot.content, store.snapshot.library]);
  const cutoff = Date.now() - ORPHAN_GRACE_MS;
  const all = await store.listMedia();
  const orphans = all.filter((item) => !used.includes(item.id) && new Date(item.createdAt).getTime() < cutoff).map((item) => item.id);
  if (orphans.length > 0) await store.deleteMedia(orphans);
  return all.length - orphans.length;
}

export { MAX_MEDIA };
