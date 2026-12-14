// Middleware HTTP umum: header keamanan, perlindungan CSRF, dan penanganan error API.

export function securityHeaders({ isProduction }) {
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
  ].join("; ");
  return (req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()"
    });
    // Vite dev memakai skrip inline untuk HMR, jadi CSP dan HSTS hanya dipasang di produksi.
    if (isProduction) {
      res.set("Content-Security-Policy", csp);
      if (req.secure) res.set("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
    }
    next();
  };
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// Menolak request yang mengubah data bila datang dari situs lain, dan mewajibkan JSON untuk body API.
export function apiRequestGuard({ trustProxy, jsonExempt = [] }) {
  return (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();

    const expectedHost = (trustProxy && req.get("x-forwarded-host")) || req.get("host");
    const origin = req.get("origin");
    if (origin) {
      let originHost = "";
      try { originHost = new URL(origin).host; } catch { /* origin tidak valid */ }
      if (originHost !== expectedHost) return res.status(403).json({ error: "Permintaan lintas situs ditolak." });
    } else if (req.get("sec-fetch-site") === "cross-site") {
      return res.status(403).json({ error: "Permintaan lintas situs ditolak." });
    }

    const hasBody = Number(req.get("content-length") || 0) > 0 || req.get("transfer-encoding");
    if (hasBody && !jsonExempt.includes(req.path) && !req.is("application/json")) {
      return res.status(415).json({ error: "Body permintaan harus berformat JSON." });
    }
    return next();
  };
}

export function noStore(_req, res, next) {
  res.set("Cache-Control", "no-store");
  next();
}

export function readCookie(req, name) {
  const header = req.headers.cookie;
  if (!header) return "";
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) return decodeURIComponent(part.slice(index + 1).trim());
  }
  return "";
}

export function apiNotFound(req, res, next) {
  if (req.path === "/api" || req.path.startsWith("/api/")) {
    return res.status(404).json({ error: "Endpoint API tidak ditemukan." });
  }
  return next();
}

export function apiErrorHandler(error, req, res, next) {
  if (res.headersSent || !(req.path === "/api" || req.path.startsWith("/api/"))) return next(error);
  if (error.type === "entity.parse.failed") return res.status(400).json({ error: "JSON tidak valid." });
  if (error.type === "entity.too.large") return res.status(413).json({ error: "Ukuran data terlalu besar." });
  console.error(`[${new Date().toISOString()}] ${req.method} ${req.path}`, error);
  return res.status(500).json({ error: "Terjadi kesalahan pada server. Coba lagi beberapa saat." });
}
