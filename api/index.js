// Entry point fungsi serverless Vercel. Semua path /api/* diarahkan ke sini lewat vercel.json.
import { createApp } from "../server/app.js";

let appPromise;

export default async function handler(req, res) {
  if (!process.env.DATABASE_URL) {
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ error: "DATABASE_URL belum diatur di Vercel." }));
  }
  appPromise ||= createApp({ isProduction: true, cookieSecure: true });
  try {
    const { app } = await appPromise;
    return app(req, res);
  } catch (error) {
    appPromise = undefined;
    console.error(error);
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    return res.end(JSON.stringify({ error: "Server tidak dapat terhubung ke database." }))
  }
}
