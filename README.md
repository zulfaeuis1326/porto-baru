# Najib IT Portfolio

Portofolio React + Vite untuk layanan IT, networking, dan pengembangan web. Panel admin menggunakan sesi login server-side dan menyediakan pengelolaan konten, kotak pesan, serta statistik kunjungan.

## Struktur sumber

```text
server.js                 Entry point: menjalankan API + Vite (dev) atau dist (produksi), shutdown rapi
server/
  app.js                  Merakit aplikasi Express (dipakai juga oleh test)
  config.js               Konfigurasi dari environment
  store.js                Penyimpanan JSON atomik, antrean tulis, batch statistik kunjungan
  security.js             Hash password scrypt, rate limiter, sesi admin
  validation.js           Validasi dan pembersihan semua input
  http.js                 Header keamanan, perlindungan CSRF, error handler API
  routes/                 public.js, auth.js, admin.js
tests/server.test.js      Test API (node:test), jalankan dengan `npm test`
src/
  admin/                  Halaman login, kerangka dashboard, dan tiap tampilan admin
  components/             MyceliumBackground (latar interaktif), CollectionManager
  data/                   Konten dan profil bawaan
  pages/                  PortfolioPage dan AdminPage
  styles/                 Stylesheet website dan admin
```

## Fitur panel admin

- Ringkasan: pesan belum dibaca, kunjungan hari ini dan 7 hari, daftar hal yang perlu diperhatikan.
- Konten: profil (termasuk lokasi, GitHub, LinkedIn), proyek, layanan, pengalaman, testimoni, dengan pengurutan item.
- Pesan: filter, pencarian, halaman, tandai dibaca, balas lewat email, hapus.
- Statistik: grafik 7/30/90 hari.
- Keamanan: ganti password, daftar dan pencabutan sesi aktif, log aktivitas, unduh backup, pulihkan konten dari backup.

## PostgreSQL

Isi `DATABASE_URL` di `.env` untuk menyimpan data di PostgreSQL; bila kosong, data disimpan di berkas JSON. Tabel (`portfolio_state`, `portfolio_messages`, `portfolio_visits`, `portfolio_audit_log`) dibuat otomatis saat server pertama kali menyala, dan isi `admin-data.json` lama dipindahkan sekali bila database masih kosong. Jalankan hanya satu instance server per database.

Contoh membuat database khusus dengan Docker (ganti `PASSWORD_ANDA`):

```powershell
docker run -d --name portfolio-db --restart unless-stopped -e POSTGRES_USER=portfolio -e POSTGRES_PASSWORD=PASSWORD_ANDA -e POSTGRES_DB=portfolio -p 127.0.0.1:5434:5432 -v portfolio-db-data:/var/lib/postgresql/data postgres:16-alpine
```

Test PostgreSQL: isi `TEST_DATABASE_URL` dengan database khusus uji (tabel `portfolio_*` di dalamnya dihapus) lalu jalankan `npm test`.

## Deploy ke Vercel + Supabase

Frontend dibangun menjadi berkas statis, API dijalankan sebagai fungsi serverless (`api/index.js`, pengaturan di `vercel.json`). Di **Vercel → Project → Settings → Environment Variables** isi:

| Variabel | Isi |
|---|---|
| `DATABASE_URL` | Connection string Supabase mode **Transaction pooler** (port 6543) |
| `DATABASE_CA_CERT` | Isi sertifikat CA dari Supabase (Database Settings → SSL Configuration) |
| `ADMIN_USERNAME` | Username admin |
| `ADMIN_PASSWORD` | Password unik minimal 12 karakter |

Setelah menambah variabel, lakukan **Redeploy**. Tabel dibuat otomatis dengan Row Level Security aktif.

## Unduhan dan artikel

Kelola di panel admin (menu **Unduhan** dan **Artikel**). Entri berstatus draf tidak tampil di website. File tidak di-upload ke server: simpan di GitHub Releases, Google Drive, atau layanan lain, lalu tempel link `https://`-nya. Format tulisan: `## judul`, `**tebal**`, `- daftar`, `[teks](https://...)`, `![keterangan](https://...)`, dan blok kode dengan tiga backtick.

## Keamanan backend

- Password yang diganti dari dashboard disimpan sebagai hash scrypt di berkas data dan menggantikan `ADMIN_PASSWORD`. Untuk kembali memakai password dari `.env`, hapus objek `auth` di `admin-data.json` saat server mati.
- Sesi: cookie HttpOnly + SameSite Strict (nama `__Host-admin_session` di produksi), token hanya disimpan sebagai hash, berakhir setelah 2 jam tidak aktif atau 8 jam sejak masuk. Sesi tersimpan di memori, jadi restart server mengeluarkan semua admin.
- Request yang mengubah data dari situs lain ditolak (cek Origin) dan body API wajib JSON.
- Batas percobaan login per IP dan per username, batas formulir kontak, dan honeypot anti-bot.
- Statistik kunjungan dikumpulkan di memori lalu ditulis ke disk tiap 10 detik dan saat server dimatikan.

## Menjalankan lokal

1. Install dependency dengan `npm install`.
2. Salin `.env.example` menjadi `.env`.
   Jalankan `npm test` untuk memeriksa API.
3. Isi `ADMIN_USERNAME` dan `ADMIN_PASSWORD` di `.env` dengan password unik minimal 12 karakter.
4. Jalankan `npm run dev`, lalu buka `http://localhost:5173`.
5. Buka `/admin` dan masuk memakai kredensial yang sudah diatur.

Fitur admin dan formulir kontak membutuhkan API Express. Jangan buka dengan Live Server atau `npm run preview`; gunakan `npm run dev` untuk pengembangan dan `npm start` untuk produksi.

Jika dideploy di belakang reverse proxy atau platform hosting (Render, Railway, Nginx, dll.), isi `TRUST_PROXY` (biasanya `1`) agar pembatasan login, formulir kontak, dan statistik memakai IP pengunjung asli, bukan IP proxy. Statistik harian dihitung menurut `ANALYTICS_TIMEZONE` (bawaan `Asia/Jakarta`). Mode produksi memasang header keamanan termasuk Content-Security-Policy; cookie admin bertanda `Secure` sehingga produksi wajib memakai HTTPS (atau `localhost`). Untuk uji produksi lewat HTTP di jaringan lokal, set `COOKIE_SECURE=false`.

Email kontak bawaan (`email@kamu.com`) tidak ditampilkan di website sampai diganti lewat menu Profil di panel admin.

Login diperiksa oleh server. Cookie sesi bersifat HttpOnly dan SameSite Strict; sesi lokal berakhir setelah 8 jam atau saat logout. Jika deploy untuk publik, gunakan HTTPS dan simpan rahasia environment di konfigurasi hosting, bukan di repository.

Navigasi antar-section menggunakan Lenis dengan easing bermomentum agar perpindahan menu tetap halus. Smooth scroll saat menu diklik selalu aktif; efek reveal dan animasi dekoratif tetap menghormati preferensi `prefers-reduced-motion`.

Panel admin mengelola profil, proyek, layanan, pengalaman, testimoni, pengaturan tampilan, dan pesan kontak. Konten dan pesan disimpan server di `~/.najib-it-portfolio/admin-data.json`, di luar direktori website; atur `ADMIN_DATA_PATH` untuk memilih lokasi penyimpanan lain dan sertakan berkas tersebut dalam backup deployment. Formulir kontak membatasi pengiriman berulang. Statistik menghitung satu kunjungan per tab browser per hari, tanpa menyimpan alamat IP.

## Build produksi

Jalankan `npm run build`, lalu jalankan `npm start` dengan `ADMIN_USERNAME` dan `ADMIN_PASSWORD` tersedia pada environment server.
