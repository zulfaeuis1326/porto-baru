// Versi PostgreSQL dari SessionStore dan RateLimiter, agar sesi dan batas percobaan berlaku di semua instance.
import { createHash, randomBytes } from "node:crypto";

const hashToken = (token) => createHash("sha256").update(token).digest("hex");

export class PgSessionStore {
  constructor(pool, { idleMs, absoluteMs }) {
    this.pool = pool;
    this.idleMs = idleMs;
    this.absoluteMs = absoluteMs;
  }

  async create({ userAgent = "", ip = "" } = {}) {
    const token = randomBytes(32).toString("base64url");
    const id = hashToken(token);
    const now = Date.now();
    await this.pool.query(
      "INSERT INTO portfolio_sessions (id, created_at, last_seen, expires_at, user_agent, ip) VALUES ($1, $2, $2, $3, $4, $5)",
      [id, new Date(now), new Date(now + this.absoluteMs), String(userAgent).slice(0, 200), String(ip).slice(0, 64)]
    );
    return { token, id };
  }

  async resolve(token) {
    if (!token) return null;
    const now = Date.now();
    const { rows } = await this.pool.query(
      `UPDATE portfolio_sessions SET last_seen = $2
       WHERE id = $1 AND expires_at > $2 AND last_seen > $3
       RETURNING *`,
      [hashToken(token), new Date(now), new Date(now - this.idleMs)]
    );
    return rows[0] ? toSession(rows[0]) : null;
  }

  async revoke(id) {
    const result = await this.pool.query("DELETE FROM portfolio_sessions WHERE id = $1", [id]);
    return result.rowCount > 0;
  }

  async revokeAllExcept(keepId) {
    const result = await this.pool.query("DELETE FROM portfolio_sessions WHERE id <> $1", [keepId]);
    return result.rowCount;
  }

  async list() {
    await this.sweep();
    const { rows } = await this.pool.query("SELECT * FROM portfolio_sessions");
    return rows.map(toSession);
  }

  async sweep() {
    const now = Date.now();
    await this.pool.query("DELETE FROM portfolio_sessions WHERE expires_at <= $1 OR last_seen <= $2", [new Date(now), new Date(now - this.idleMs)]);
  }
}

function toSession(row) {
  return {
    id: row.id,
    createdAt: row.created_at.getTime(),
    lastSeen: row.last_seen.getTime(),
    expiresAt: row.expires_at.getTime(),
    userAgent: row.user_agent,
    ip: row.ip
  };
}

export class PgRateLimiter {
  constructor(pool, name, { windowMs, max }) {
    this.pool = pool;
    this.name = name;
    this.windowMs = windowMs;
    this.max = max;
  }

  key(value) {
    return `${this.name}:${createHash("sha256").update(String(value)).digest("hex")}`;
  }

  async current(value) {
    const { rows } = await this.pool.query("SELECT count, reset_at FROM portfolio_rate_limits WHERE key = $1 AND reset_at > now()", [this.key(value)]);
    return rows[0] || null;
  }

  async isLimited(value) {
    const entry = await this.current(value);
    return Boolean(entry && entry.count >= this.max);
  }

  async retryAfterSeconds(value) {
    const entry = await this.current(value);
    return entry ? Math.max(1, Math.ceil((entry.reset_at.getTime() - Date.now()) / 1000)) : 0;
  }

  async hit(value) {
    await this.pool.query(
      `INSERT INTO portfolio_rate_limits AS r (key, count, reset_at) VALUES ($1, 1, $2)
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN r.reset_at > now() THEN r.count + 1 ELSE 1 END,
         reset_at = CASE WHEN r.reset_at > now() THEN r.reset_at ELSE EXCLUDED.reset_at END`,
      [this.key(value), new Date(Date.now() + this.windowMs)]
    );
  }

  async reset(value) {
    await this.pool.query("DELETE FROM portfolio_rate_limits WHERE key = $1", [this.key(value)]);
  }

  async sweep() {
    await this.pool.query("DELETE FROM portfolio_rate_limits WHERE reset_at <= now()");
  }
}
