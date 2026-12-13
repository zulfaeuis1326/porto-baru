export async function requestApi(url, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      credentials: "same-origin",
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers
      }
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error("Server API tidak dapat dijangkau. Jalankan aplikasi dengan `npm run dev` atau `npm start`.");
    }
    throw error;
  }

  if (response.status === 204) return null;
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    if (contentType.toLowerCase().includes("text/html")) {
      throw new Error("Server mengembalikan halaman HTML untuk API. Jalankan `npm run dev` atau `npm start`, bukan Live Server atau `npm run preview`.");
    }
    throw new Error(`Respons API tidak valid (HTTP ${response.status}).`);
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("Server mengembalikan JSON yang tidak valid.");
  }
  if (!response.ok) {
    const error = new Error(data.error || "Permintaan tidak berhasil.");
    error.status = response.status;
    throw error;
  }
  return data;
}
