import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);
const SCRYPT = { N: 16384, r: 8, p: 1, keyLength: 64 };

export function safeEqual(left, right) {
  const leftHash = createHash("sha256").update(String(left)).digest();
  const rightHash = createHash("sha256").update(String(right)).digest();
  return timingSafeEqual(leftHash, rightHash);
}

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, SCRYPT.keyLength, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return ["scrypt", SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(password, stored) {
  const [algorithm, N, r, p, saltText, keyText] = String(stored).split("$");
  if (algorithm !== "scrypt" || !saltText || !keyText) return false;
  const expected = Buffer.from(keyText, "base64");
  const actual = await scrypt(String(password), Buffer.from(saltText, "base64"), expected.length, {
    N: Number(N), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024
  });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// Pembatas percobaan berbasis jendela waktu tetap, disimpan di memori.
export class RateLimiter {
  constructor({ windowMs, max }) {
    this.windowMs = windowMs;
    this.max = max;
    this.entries = new Map();
  }

  current(key) {
    const entry = this.entries.get(key);
    if (!entry || entry.resetAt <= Date.now()) return null;
    return entry;
  }

  isLimited(key) {
    const entry = this.current(key);
    return Boolean(entry && entry.count >= this.max);
  }

  retryAfterSeconds(key) {
    const entry = this.current(key);
    return entry ? Math.max(1, Math.ceil((entry.resetAt - Date.now()) / 1000)) : 0;
  }

  hit(key) {
    const entry = this.current(key) || { count: 0, resetAt: Date.now() + this.windowMs };
    entry.count += 1;
    this.entries.set(key, entry);
  }

  reset(key) {
    this.entries.delete(key);
  }

  sweep() {
    const now = Date.now();
    for (const [key, entry] of this.entries) if (entry.resetAt <= now) this.entries.delete(key);
  }
}

const hashToken = (token) => createHash("sha256").update(token).digest("hex");

// Sesi admin di memori. Yang disimpan hanya hash token, jadi isi memori tidak bisa dipakai langsung sebagai cookie.
export class SessionStore {
  constructor({ idleMs, absoluteMs }) {
    this.idleMs = idleMs;
    this.absoluteMs = absoluteMs;
    this.sessions = new Map();
  }

  create({ userAgent = "", ip = "" } = {}) {
    const token = randomBytes(32).toString("base64url");
    const now = Date.now();
    const id = hashToken(token);
    this.sessions.set(id, {
      createdAt: now,
      lastSeen: now,
      expiresAt: now + this.absoluteMs,
      userAgent: String(userAgent).slice(0, 200),
      ip: String(ip).slice(0, 64)
    });
    return { token, id };
  }

  resolve(token) {
    if (!token) return null;
    const id = hashToken(token);
    const session = this.sessions.get(id);
    const now = Date.now();
    if (!session || session.expiresAt <= now || session.lastSeen + this.idleMs <= now) {
      this.sessions.delete(id);
      return null;
    }
    session.lastSeen = now;
    return { id, ...session };
  }

  revoke(id) {
    return this.sessions.delete(id);
  }

  revokeAllExcept(keepId) {
    let count = 0;
    for (const id of this.sessions.keys()) {
      if (id !== keepId) { this.sessions.delete(id); count += 1; }
    }
    return count;
  }

  list() {
    this.sweep();
    return [...this.sessions.entries()].map(([id, session]) => ({ id, ...session }));
  }

  sweep() {
    const now = Date.now();
    for (const [id, session] of this.sessions) {
      if (session.expiresAt <= now || session.lastSeen + this.idleMs <= now) this.sessions.delete(id);
    }
  }
}
