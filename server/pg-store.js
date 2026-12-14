import { readFile } from "node:fs/promises";
import pg from "pg";
import { SCHEMA } from "./schema.js";
import { Store, freshData, normalize } from "./store.js";

// Nama tabel berawalan portfolio_ supaya tidak bentrok bila database dipakai bersama aplikasi lain.

const auditKey = ({ at, type, ip, count }) => JSON.stringify([at, type, ip ?? null, count ?? null]);

// Supabase memakai CA sendiri; isi DATABASE_CA_CERT agar sertifikat server tetap diverifikasi.
export function poolOptions(connectionString, caCert) {
  const { hostname } = new URL(connectionString);
  const options = { connectionString, max: 5, connectionTimeoutMillis: 8000, idleTimeoutMillis: 10_000 };
  if (/\.supabase\.(co|com)$/.test(hostname)) {
    options.ssl = caCert ? { ca: caCert.replace(/\\n/g, "\n") } : true;
  }
  return options;
}

// Penyimpanan PostgreSQL. Aman untuk banyak instance (termasuk serverless): data dibaca ulang tiap
// request, dan setiap perubahan dikerjakan dalam transaksi yang dikunci.
export class PgStore extends Store {
  constructor(connectionString, { flushMs, importPath, caCert } = {}) {
    super(importPath, { flushMs });
    this.pool = new pg.Pool(poolOptions(connectionString, caCert));
    // Koneksi idle yang putus (misalnya database di-restart) tidak boleh mematikan proses.
    this.pool.on("error", (error) => console.error("Koneksi PostgreSQL terputus:", error.message));
  }

  async load() {
    try {
      await this.transaction(async (client) => {
        await client.query(SCHEMA);
        const state = await client.query("SELECT 1 FROM portfolio_state WHERE id = 1");
        if (state.rowCount === 0) await this.initialize(client);
      });
      await this.refresh();
    } catch (error) {
      await this.pool.end().catch(() => {});
      throw new Error(`Tidak dapat menyiapkan PostgreSQL. Periksa DATABASE_URL. (${error.message})`);
    }
    return this;
  }

  // Semua penulisan memakai satu kunci advisory sehingga berjalan bergantian, antar-instance sekalipun.
  async transaction(work) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext('portfolio_store'))");
      const result = await work(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  async read(client) {
    const state = await client.query("SELECT content, auth, library, updated_at FROM portfolio_state WHERE id = 1");
    const messages = await client.query("SELECT id, name, email, message, is_read, created_at FROM portfolio_messages ORDER BY created_at DESC");
    const visits = await client.query("SELECT to_char(day, 'YYYY-MM-DD') AS day, visits FROM portfolio_visits");
    const audit = await client.query("SELECT at, type, details FROM portfolio_audit_log ORDER BY id DESC LIMIT 200");
    return normalize({
      content: state.rows[0].content,
      auth: state.rows[0].auth,
      library: state.rows[0].library,
      updatedAt: state.rows[0].updated_at.toISOString(),
      messages: messages.rows.map((row) => ({
        id: row.id, name: row.name, email: row.email, message: row.message,
        createdAt: row.created_at.toISOString(), read: row.is_read
      })),
      analytics: { daily: Object.fromEntries(visits.rows.map((row) => [row.day, row.visits])) },
      audit: audit.rows.map((row) => ({ at: row.at.toISOString(), type: row.type, ...row.details }))
    });
  }

  async refresh() {
    const client = await this.pool.connect();
    try {
      this.data = await this.read(client);
    } finally {
      client.release();
    }
  }

  // Database masih kosong: pindahkan isi berkas JSON lama bila ada (berkasnya tidak diubah).
  async initialize(client) {
    let initial = freshData();
    if (this.filePath) {
      try {
        initial = normalize(JSON.parse(await readFile(this.filePath, "utf8")));
        console.log(`Memindahkan data dari ${this.filePath} ke PostgreSQL.`);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
    await this.write(initial, { ...initial, messages: [], analytics: { daily: {} }, audit: [] }, client);
  }

  update(mutator, { touch = true } = {}) {
    return this.transaction(async (client) => {
      const previous = await this.read(client);
      const next = structuredClone(previous);
      const result = mutator(next);
      next.messages = next.messages.slice(0, 2000);
      next.audit = next.audit.slice(0, 200);
      if (touch) next.updatedAt = new Date().toISOString();
      await this.write(next, previous, client);
      return { result, next };
    }).then(({ result, next }) => {
      this.data = next;
      return result;
    });
  }

  // Menulis hanya yang berubah dibanding isi database sebelumnya.
  async write(next, previous, client) {
    await client.query(
      `INSERT INTO portfolio_state (id, content, auth, updated_at, library) VALUES (1, $1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE SET content = EXCLUDED.content, auth = EXCLUDED.auth, updated_at = EXCLUDED.updated_at, library = EXCLUDED.library`,
      [JSON.stringify(next.content), JSON.stringify(next.auth), next.updatedAt, JSON.stringify(next.library)]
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
  }

  // Langsung ditulis: proses serverless bisa dibekukan kapan saja, jadi tidak ditunda di memori.
  async recordVisit(day) {
    await this.pool.query(
      "INSERT INTO portfolio_visits (day, visits) VALUES ($1, 1) ON CONFLICT (day) DO UPDATE SET visits = portfolio_visits.visits + 1",
      [day]
    );
  }

  async counts() {
    const { rows } = await this.pool.query("SELECT key, value FROM portfolio_counters");
    return Object.fromEntries(rows.map((row) => [row.key, row.value]));
  }

  async increment(key) {
    await this.pool.query(
      "INSERT INTO portfolio_counters (key, value) VALUES ($1, 1) ON CONFLICT (key) DO UPDATE SET value = portfolio_counters.value + 1",
      [key]
    );
  }

  async saveMedia({ id, mime, data }) {
    await this.pool.query("INSERT INTO portfolio_media (id, mime, data) VALUES ($1, $2, $3)", [id, mime, data]);
  }

  async readMedia(id) {
    const { rows } = await this.pool.query("SELECT mime, data FROM portfolio_media WHERE id = $1", [id]);
    return rows[0] || null;
  }

  async listMedia() {
    const { rows } = await this.pool.query("SELECT id, created_at FROM portfolio_media");
    return rows.map((row) => ({ id: row.id, createdAt: row.created_at.toISOString() }));
  }

  async deleteMedia(ids) {
    await this.pool.query("DELETE FROM portfolio_media WHERE id = ANY($1)", [ids]);
  }

  async flush() {}

  async close() {
    await this.pool.end();
  }
}
