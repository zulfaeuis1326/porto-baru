const dateTime = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" });
const dateLong = new Intl.DateTimeFormat("id-ID", { dateStyle: "full" });
const dayShort = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat("id-ID", { weekday: "short", timeZone: "UTC" });
const relative = new Intl.RelativeTimeFormat("id-ID", { numeric: "auto" });
const number = new Intl.NumberFormat("id-ID");

export const formatDateTime = (value) => dateTime.format(new Date(value));
export const formatToday = () => dateLong.format(new Date());
export const formatNumber = (value) => number.format(value);
// Tanggal statistik berbentuk "YYYY-MM-DD" tanpa zona waktu, jadi diformat sebagai UTC.
export const formatDay = (key) => dayShort.format(new Date(`${key}T00:00:00Z`));
export const formatWeekday = (key) => weekday.format(new Date(`${key}T00:00:00Z`));

export function formatRelative(value) {
  const seconds = Math.round((new Date(value).getTime() - Date.now()) / 1000);
  const units = [["year", 31536000], ["month", 2592000], ["week", 604800], ["day", 86400], ["hour", 3600], ["minute", 60]];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return relative.format(Math.round(seconds / size), unit);
  }
  return "baru saja";
}

export function describeUserAgent(userAgent = "") {
  const browser = /Edg\//.test(userAgent) ? "Edge"
    : /OPR\//.test(userAgent) ? "Opera"
      : /Firefox\//.test(userAgent) ? "Firefox"
        : /Chrome\//.test(userAgent) ? "Chrome"
          : /Safari\//.test(userAgent) ? "Safari"
            : "Browser lain";
  const system = /Windows/.test(userAgent) ? "Windows"
    : /Android/.test(userAgent) ? "Android"
      : /iPhone|iPad/.test(userAgent) ? "iOS"
        : /Mac OS X/.test(userAgent) ? "macOS"
          : /Linux/.test(userAgent) ? "Linux"
            : "sistem tidak dikenal";
  return `${browser} di ${system}`;
}

export const AUDIT_LABELS = {
  login_success: "Berhasil masuk",
  login_failed: "Gagal masuk",
  logout: "Keluar",
  content_updated: "Konten diperbarui",
  entry_created: "Unduhan atau artikel ditambahkan",
  entry_updated: "Unduhan atau artikel diubah",
  entry_deleted: "Unduhan atau artikel dihapus",
  content_imported: "Konten dipulihkan dari backup",
  backup_exported: "Backup diunduh",
  password_changed: "Password diganti",
  sessions_revoked: "Sesi lain dicabut",
  session_revoked: "Satu sesi dicabut"
};
