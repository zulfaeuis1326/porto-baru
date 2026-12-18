import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import pg from "pg";
import { createApp } from "../server/app.js";
import { PgStore } from "../server/pg-store.js";

// Isi TEST_DATABASE_URL untuk menguji penyimpanan PostgreSQL. Pakai database khusus uji: tabelnya dikosongkan.
const DATABASE_URL = process.env.TEST_DATABASE_URL || "";
const USERNAME = "admin-test";
const PASSWORD = "password-uji-12345";
let server;
let baseUrl;
let directory;
let store;
let sessions;

async function call(pathname, { method = "GET", body, cookie, headers = {} } = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: response.status, data, headers: response.headers };
}

async function login(password = PASSWORD) {
  const result = await call("/api/auth/login", { method: "POST", body: { username: USERNAME, password } });
  const setCookie = result.headers.get("set-cookie") || "";
  return { ...result, cookie: setCookie.split(";")[0] };
}

before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "portfolio-test-"));
  if (DATABASE_URL) {
    const client = new pg.Client({ connectionString: DATABASE_URL });
    await client.connect();
    await client.query("DROP TABLE IF EXISTS portfolio_state, portfolio_messages, portfolio_visits, portfolio_audit_log, portfolio_sessions, portfolio_rate_limits, portfolio_counters, portfolio_media");
    await client.end();
  }
  const created = await createApp({
    databaseUrl: DATABASE_URL,
    isProduction: false,
    cookieSecure: false,
    dataPath: path.join(directory, "data.json"),
    admin: { username: USERNAME, password: PASSWORD },
    analyticsFlushMs: 50
  });
  store = created.store;
  sessions = created.sessions;
  server = created.app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server.close();
  await store.close();
  await rm(directory, { recursive: true, force: true });
});

describe("API publik", () => {
  test("konten bisa dibaca dan memakai header keamanan", async () => {
    const result = await call("/api/content");
    assert.equal(result.status, 200);
    assert.ok(result.data.profile.heroTitle);
    assert.equal(result.headers.get("x-content-type-options"), "nosniff");
    assert.equal(result.headers.get("x-frame-options"), "DENY");
  });

  test("formulir kontak memvalidasi input", async () => {
    const result = await call("/api/contact", { method: "POST", body: { name: "", email: "bukan-email", message: "hi" } });
    assert.equal(result.status, 400);
  });

  test("honeypot menerima bot tanpa menyimpan pesan", async () => {
    const before = store.snapshot.messages.length;
    const result = await call("/api/contact", { method: "POST", body: { name: "Bot", email: "bot@example.com", message: "spam spam", website: "http://spam" } });
    assert.equal(result.status, 201);
    assert.equal(store.snapshot.messages.length, before);
  });

  test("pesan valid tersimpan", async () => {
    const result = await call("/api/contact", { method: "POST", body: { name: "Budi", email: "budi@example.com", message: "Halo, saya butuh bantuan VLAN." } });
    assert.equal(result.status, 201);
    assert.equal(store.snapshot.messages[0].name, "Budi");
  });

  test("permintaan lintas situs ditolak", async () => {
    const result = await call("/api/contact", {
      method: "POST",
      headers: { Origin: "https://situs-jahat.example" },
      body: { name: "X", email: "x@example.com", message: "percobaan csrf" }
    });
    assert.equal(result.status, 403);
  });

  test("body selain JSON ditolak", async () => {
    const response = await fetch(`${baseUrl}/api/contact`, { method: "POST", headers: { "Content-Type": "text/plain" }, body: "name=x" });
    assert.equal(response.status, 415);
  });

  test("kunjungan dicatat lalu ditulis ke disk secara berkala", async () => {
    const response = await fetch(`${baseUrl}/api/analytics/pageview`, { method: "POST" });
    assert.equal(response.status, 204);
    await new Promise((resolve) => setTimeout(resolve, 150));
    const saved = DATABASE_URL
      ? await new PgStore(DATABASE_URL).load().then(async (other) => { await other.pool.end(); return other.snapshot; })
      : JSON.parse(await readFile(path.join(directory, "data.json"), "utf8"));
    assert.equal(Object.values(saved.analytics.daily).reduce((sum, value) => sum + value, 0), 1);
  });
});

describe("Autentikasi dan admin", () => {
  test("endpoint admin butuh sesi", async () => {
    const result = await call("/api/admin/overview");
    assert.equal(result.status, 401);
  });

  test("login salah ditolak, login benar membuat cookie HttpOnly", async () => {
    const wrong = await login("password-salah-123");
    assert.equal(wrong.status, 401);
    const right = await login();
    assert.equal(right.status, 200);
    assert.match(right.headers.get("set-cookie"), /HttpOnly/i);
    assert.match(right.headers.get("set-cookie"), /SameSite=Strict/i);
  });

  test("ringkasan, pesan, dan analitik bisa diakses setelah login", async () => {
    const { cookie } = await login();
    const overview = await call("/api/admin/overview", { cookie });
    assert.equal(overview.status, 200);
    assert.equal(overview.data.unreadMessages, 1);

    const messages = await call("/api/admin/messages?status=unread&q=vlan", { cookie });
    assert.equal(messages.data.total, 1);

    const marked = await call("/api/admin/messages/mark-all-read", { method: "POST", cookie });
    assert.equal(marked.data.updated, 1);

    const analytics = await call("/api/admin/analytics?days=30", { cookie });
    assert.equal(analytics.data.days.length, 30);
  });

  test("konten tidak valid ditolak dan konten valid disimpan", async () => {
    const { cookie } = await login();
    const current = (await call("/api/content")).data;
    const invalid = await call("/api/admin/content", { method: "PUT", cookie, body: { ...current, profile: { ...current.profile, github: "http://tidak-https.example" } } });
    assert.equal(invalid.status, 400);
    const valid = await call("/api/admin/content", { method: "PUT", cookie, body: { ...current, profile: { ...current.profile, github: "https://github.com/contoh" } } });
    assert.equal(valid.status, 200);
    assert.equal(valid.data.content.profile.github, "https://github.com/contoh");

    const project = { type: "Cloud", title: "Uji", art: "cloud", description: "Deskripsi", tech: "A, B", link: "https://contoh.id/x" };
    const badLink = await call("/api/admin/content", { method: "PUT", cookie, body: { ...current, projects: [{ ...project, link: "http://contoh.id" }] } });
    assert.equal(badLink.status, 400);
    const saved = await call("/api/admin/content", { method: "PUT", cookie, body: { ...current, projects: [project] } });
    assert.equal(saved.status, 200);
    assert.equal(saved.data.content.projects[0].art, "cloud");
    assert.equal(saved.data.content.projects[0].link, "https://contoh.id/x");
  });

  test("ekspor backup tidak menyertakan data autentikasi", async () => {
    const { cookie } = await login();
    const result = await call("/api/admin/export", { cookie });
    assert.equal(result.status, 200);
    assert.equal(result.data.format, "najib-portfolio-backup");
    assert.equal(result.data.auth, undefined);
    assert.match(result.headers.get("content-disposition"), /attachment/);
  });

  test("ganti password mencabut sesi lain dan password lama tidak berlaku", async () => {
    const first = await login();
    const second = await login();
    const newPassword = "password-baru-yang-panjang";
    const wrongCurrent = await call("/api/admin/password", { method: "POST", cookie: first.cookie, body: { currentPassword: "salah", newPassword } });
    assert.equal(wrongCurrent.status, 400);

    const changed = await call("/api/admin/password", { method: "POST", cookie: first.cookie, body: { currentPassword: PASSWORD, newPassword } });
    assert.equal(changed.status, 200);
    assert.ok(changed.data.revokedSessions >= 1);
    assert.match(store.snapshot.auth.passwordHash, /^scrypt\$/);

    assert.equal((await call("/api/admin/overview", { cookie: second.cookie })).status, 401);
    assert.equal((await call("/api/admin/overview", { cookie: first.cookie })).status, 200);
    assert.equal((await login(PASSWORD)).status, 401);
    assert.equal((await login(newPassword)).status, 200);
  });

  test("percobaan login berulang dibatasi", async () => {
    let last;
    for (let attempt = 0; attempt < 6; attempt += 1) last = await login("tebakan-yang-salah");
    assert.equal(last.status, 429);
    assert.ok(Number(last.headers.get("retry-after")) > 0);
  });
});

describe("Unduhan dan artikel", () => {
  let cookie;
  before(async () => {
    // Test sebelumnya memakai password baru dan memicu batas percobaan, jadi buat sesi langsung.
    const { token } = await sessions.create({});
    cookie = `admin_session=${token}`;
  });

  const item = { title: "Skrip Backup MikroTik", kind: "source", summary: "Skrip gratis", url: "https://github.com/contoh/repo", status: "draft", tags: ["mikrotik"] };

  test("endpoint pengelolaan butuh sesi", async () => {
    assert.equal((await call("/api/admin/library/downloads")).status, 401);
    assert.equal((await call("/api/admin/library/downloads", { method: "POST", body: item })).status, 401);
  });

  test("draf tidak tampil ke publik, setelah terbit tampil tanpa link asli", async () => {
    const created = await call("/api/admin/library/downloads", { method: "POST", cookie, body: item });
    assert.equal(created.status, 201);
    const { id, slug } = created.data.item;
    assert.equal((await call("/api/downloads")).data.length, 0);
    assert.equal((await call(`/api/downloads/${slug}`)).status, 404);
    assert.equal((await fetch(`${baseUrl}/api/downloads/${slug}/get`, { redirect: "manual" })).status, 404);

    const updated = await call(`/api/admin/library/downloads/${id}`, { method: "PUT", cookie, body: { ...item, title: "Judul Baru", status: "published" } });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.item.slug, slug);
    const list = await call("/api/downloads");
    assert.equal(list.data.length, 1);
    assert.equal(list.data[0].url, undefined);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const redirect = await fetch(`${baseUrl}/api/downloads/${slug}/get`, { redirect: "manual" });
      assert.equal(redirect.status, 302);
      assert.equal(redirect.headers.get("location"), item.url);
    }
    assert.equal((await call(`/api/downloads/${slug}`)).data.count, 1);
  });

  test("gambar diunggah, dilayani dengan jenis yang benar, dan SVG ditolak", async () => {
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    assert.equal((await call("/api/admin/media", { method: "POST", body: { data: png } })).status, 401);
    const svg = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>").toString("base64");
    assert.equal((await call("/api/admin/media", { method: "POST", cookie, body: { data: svg } })).status, 400);

    const uploaded = await call("/api/admin/media", { method: "POST", cookie, body: { data: png } });
    assert.equal(uploaded.status, 201);
    const response = await fetch(`${baseUrl}${uploaded.data.url}`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/png");
    assert.equal(Buffer.from(await response.arrayBuffer()).toString("base64"), png);

    const withCover = await call("/api/admin/library/downloads", { method: "POST", cookie, body: { ...item, cover: uploaded.data.url } });
    assert.equal(withCover.data.item.cover, uploaded.data.url);
    const badCover = await call("/api/admin/library/downloads", { method: "POST", cookie, body: { ...item, cover: "/api/media/../../etc" } });
    assert.equal(badCover.status, 400);
  });

  test("link selain https dan terbit tanpa isi ditolak", async () => {
    const bad = await call("/api/admin/library/downloads", { method: "POST", cookie, body: { ...item, url: "javascript:alert(1)" } });
    assert.equal(bad.status, 400);
    const empty = await call("/api/admin/library/posts", { method: "POST", cookie, body: { title: "Kosong", status: "published" } });
    assert.equal(empty.status, 400);
  });

  test("slug unik, lalu backup bisa dipulihkan setelah entri dihapus", async () => {
    const post = { title: "Belajar VLAN", body: "## Dasar", status: "published" };
    const first = await call("/api/admin/library/posts", { method: "POST", cookie, body: post });
    const second = await call("/api/admin/library/posts", { method: "POST", cookie, body: post });
    assert.equal(first.data.item.slug, "belajar-vlan");
    assert.equal(second.data.item.slug, "belajar-vlan-2");

    const backup = await call("/api/admin/export", { cookie });
    assert.equal((await call(`/api/admin/library/posts/${first.data.item.id}`, { method: "DELETE", cookie })).status, 200);
    assert.equal((await call("/api/posts")).data.length, 1);
    assert.equal((await call("/api/admin/import", { method: "POST", cookie, body: backup.data })).status, 200);
    assert.equal((await call("/api/posts")).data.length, 2);
    assert.equal((await call("/api/posts/belajar-vlan")).data.body, "## Dasar");
  });
});

describe("Penyimpanan PostgreSQL", { skip: !DATABASE_URL && "TEST_DATABASE_URL tidak diisi" }, () => {
  test("data bertahan setelah dimuat ulang", async () => {
    const reloaded = await new PgStore(DATABASE_URL).load();
    await reloaded.pool.end();
    assert.deepEqual(reloaded.snapshot.messages, store.snapshot.messages);
    assert.deepEqual(reloaded.snapshot.content, store.snapshot.content);
    assert.deepEqual(reloaded.snapshot.auth, store.snapshot.auth);
  });
});
