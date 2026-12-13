import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { createApp } from "./server/app.js";
import { MIN_PASSWORD_LENGTH } from "./server/config.js";

const root = path.dirname(fileURLToPath(import.meta.url));
const { app, config, store } = await createApp();
const httpServer = createServer(app);

if (config.isProduction) {
  process.env.NODE_ENV = "production";
  const dist = path.join(root, "dist");
  app.use(express.static(dist, {
    index: false,
    setHeaders(res, filePath) {
      // Berkas di /assets memiliki hash di namanya, jadi aman di-cache selamanya.
      if (filePath.includes(`${path.sep}assets${path.sep}`)) res.set("Cache-Control", "public, max-age=31536000, immutable");
    }
  }));
  app.get(/.*/, (_req, res) => {
    res.set("Cache-Control", "no-cache").sendFile(path.join(dist, "index.html"));
  });
} else {
  const { createServer: createViteServer } = await import("vite");
  const vite = await createViteServer({
    configFile: path.join(root, "vite.config.js"),
    server: { middlewareMode: true, hmr: { server: httpServer } },
    appType: "spa"
  });
  app.use(vite.middlewares);
}

httpServer.listen(config.port, config.host, () => {
  console.log(`Portfolio available at http://localhost:${config.port}`);
  console.log(`Penyimpanan data: ${config.databaseUrl ? "PostgreSQL" : config.dataPath}`);
  if (!config.admin.username || (!store.snapshot.auth?.passwordHash && config.admin.password.length < MIN_PASSWORD_LENGTH)) {
    console.warn(`Login admin nonaktif sampai ADMIN_USERNAME dan ADMIN_PASSWORD (minimal ${MIN_PASSWORD_LENGTH} karakter) diisi di .env.`);
  }
});

// Mematikan server dengan rapi: berhenti menerima koneksi, lalu simpan statistik yang masih tertunda.
let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} diterima, menyimpan data dan mematikan server...`);
  httpServer.close();
  httpServer.closeAllConnections?.();
  try {
    await store.close();
  } catch (error) {
    console.error("Gagal menyimpan data saat mematikan server:", error);
    process.exitCode = 1;
  }
  process.exit();
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
