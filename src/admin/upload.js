// Gambar diperkecil di browser (sisi terpanjang 1600 px, WebP) sebelum dikirim, supaya hemat ruang database.
const ACCEPTED = /^image\/(png|jpeg|webp|gif)$/;
export const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,image/gif";

const readAsBase64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(",")[1]);
  reader.onerror = () => reject(new Error("Berkas tidak dapat dibaca."));
  reader.readAsDataURL(blob);
});

async function shrink(file, maxSize) {
  // GIF dibiarkan apa adanya supaya animasinya tidak hilang.
  if (file.type === "image/gif") return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
  return blob && blob.size < file.size ? blob : file;
}

export async function uploadImage(api, file, { maxSize = 1600 } = {}) {
  if (!ACCEPTED.test(file.type)) throw new Error("Pilih gambar JPG, PNG, WebP, atau GIF.");
  const image = await shrink(file, maxSize);
  if (image.size > 2.5 * 1024 * 1024) throw new Error("Gambar terlalu besar (maksimal 2,5 MB setelah diperkecil).");
  const { url } = await api("/api/admin/media", { method: "POST", body: JSON.stringify({ data: await readAsBase64(image) }) });
  return url;
}
