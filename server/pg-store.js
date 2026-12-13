import { readFile } from "node:fs/promises";
import pg from "pg";
import { Store, freshData, normalize } from "./store.js";

// Nama tabel berawalan portfolio_ supaya tidak bentrok bila database dipakai bersama aplikasi lain.
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS portfolio_state (
    id smallint PRIMARY KEY CHECK (id = 1),
    content jsonb NOT NULL,
    auth jsonb NOT NULL DEFAULT '{}'::jsonb,
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS portfolio_messages (
    id char(24) PRIMARY KEY,
    name varchar(100) NOT NULL,
    email varchar(254) NOT NULL,
    message text NOT NULL,
    is_read boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL
  );
  CREATE INDEX IF NOT EXISTS portfolio_messages_created_idx ON portfolio_messages (created_at DESC);
  CREATE TABLE IF NOT EXISTS portfolio_visits (
    day date PRIMARY KEY,
    visits integer NOT NULL CHECK (visits >= 0)
  );
  CREATE TABLE IF NOT EXISTS portfolio_audit_log (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    at timestamptz NOT NULL,
    type varchar(40) NOT NULL,
    details jsonb NOT NULL DEFAULT '{}'::jsonb
  );
`;

const auditKey = ({ at, type, ip, count }) => JSON.stringify([at, type, ip ?? null, count ?? null]);

// Penyimpanan PostgreSQL. Antrean tulis dan batch kunjungan diwarisi dari Store; yang berbeda hanya
// cara memuat dan menulis. Data disimpan di memori, jadi hanya satu instance server yang boleh menulis.
export class PgStore extends Store {
  constructor(connectionString, { flushMs, importPath } = {}) {
    super(importPath, { flushMs });
    this.pool = new pg.Pool({ connectionString, max: 5, connectionTimeoutMillis: 5000 });
    // Koneksi idle yang putus (misalnya database di-restart) tidak boleh mematikan proses.
    this.pool.on("error", (error) => console.error("Koneksi PostgreSQL terputus:", error.message));
  }

  async load() {
    try {
      await this.pool.query(SCHEMA);
    } catch (error) {
      await this.pool.end().catch(() => {});
      throw new Error(`Tidak dapat terhubung ke PostgreSQL. Periksa DATABASE_URL dan pastikan database berjalan. (${error.message})`);
    }
    const state = await this.pool.query("SELECT content, auth, updated_at FROM portfolio_state WHERE id = 1");
    if (state.rowCount === 0) await this.initialize();
    else this.data = await this.read(state.rows[0]);
    return this;
  }

  async read(state) {
    const [messages, visits, audit] = await Promise.all([
      this.pool.query("SELECT id, name, email, message, is_read, created_at FROM portfolio_messages ORDER BY created_at DESC"),
      this.pool.query("SELECT to_char(day, 'YYYY-MM-DD') AS day, visits FROM portfolio_visits"),
      this.pool.query("SELECT at, type, details FROM portfolio_audit_log ORDER BY id DESC LIMIT 200")
    ]);
    return normalize({
      content: state.content,
      auth: state.auth,
      updatedAt: state.updated_at.toISOString(),
      messages: messages.rows.map((row) => ({
        id: row.id, name: row.name, email: row.email, message: row.message,
        createdAt: row.created_at.toISOString(), read: row.is_read
      })),
      analytics: { daily: Object.fromEntries(visits.rows.map((row) => [row.day, row.visits])) },
      audit: audit.rows.map((row) => ({ at: row.at.toISOString(), type: row.type, ...row.details }))
    });
  }

  // Database masih kosong: pindahkan isi berkas JSON lama bila ada (berkasnya tidak diubah).
  async initialize() {
    let initial = freshData();
    if (this.filePath) {
      try {
        initial = normalize(JSON.parse(await readFile(this.filePath, "utf8")));
        console.log(`Memindahkan data dari ${this.filePath} ke PostgreSQL.`);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
    this.data = { ...initial, messages: [], analytics: { daily: {} }, audit: [] };
    await this.write(initial);
    this.data = initial;
  }

  // Menulis hanya yang berubah dibanding data di memori, dalam satu transaksi.
  async write(next) {
    const previous = this.data;
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO portfolio_state (id, content, auth, updated_at) VALUES (1, $1, $2, $3)
         ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content, auth = EXCLUDED.auth, updated_at = EXCLUDED.updated_at`,
        [JSON.stringify(next.content), JSON.stringify(next.auth), next.updatedAt]
      );

      const before = new Map(previous.messages.map((message) => [message.id, message]));
      for (const message of next.messages) {
        const old = before.get(message.id);
        before.delete(message.id);
        if (old && old.read === message.read) continue;
        await client.query(
          `INSERT INTO portfolio_messages (id, name, email, message, is_read, created_at) VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (id) DO UPDATE SET is_read = EXCLUDED.is_read`,
          [message.id, message.name, message.email, message.message, message.read, message.createdAt]
        );
      }
      if (before.size > 0) await client.query("DELETE FROM portfolio_messages WHERE id = ANY($1)", [[...before.keys()]]);

      for (const [day, visits] of Object.entries(next.analytics.daily)) {
        if (previous.analytics.daily[day] === visits) continue;
        await client.query(
          "INSERT INTO portfolio_visits (day, visits) VALUES ($1, $2) ON CONFLICT (day) DO UPDATE SET visits = EXCLUDED.visits",
          [day, visits]
        );
      }

      const known = new Set(previous.audit.map(auditKey));
      for (const { at, type, ...details } of next.audit.filter((entry) => !known.has(auditKey(entry))).reverse()) {
        await client.query("INSERT INTO portfolio_audit_log (at, type, details) VALUES ($1, $2, $3)", [at, type, JSON.stringify(details)]);
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  async close() {
    await this.flush();
    await this.pool.end();
  }
}
