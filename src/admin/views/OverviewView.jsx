import Icon from "../icons";
import { useEffect, useState } from "react";
import { isPlaceholderEmail } from "../../data/profile";
import { formatNumber, formatRelative, formatToday, formatWeekday } from "../format";

function OverviewView({ api, content, onNavigate }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api("/api/admin/overview")
      .then((result) => { if (active) setData(result); })
      .catch((loadError) => { if (active) setError(loadError.message); });
    return () => { active = false; };
  }, [api]);

  if (error) return <p className="alert alert-error" role="alert">{error}</p>;
  if (!data) return <p className="muted">Memuat ringkasan...</p>;

  const contentTotal = Object.values(data.contentCounts).reduce((sum, value) => sum + value, 0);
  const peak = Math.max(1, ...data.week.map((day) => day.visits));
  const tasks = [
    isPlaceholderEmail(content.profile.email) && { text: "Email kontak masih contoh, jadi belum tampil di website.", action: "Ubah profil", view: "profil" },
    data.unreadMessages > 0 && { text: `${data.unreadMessages} pesan belum dibaca.`, action: "Buka pesan", view: "pesan" },
    data.contentCounts.projects === 0 && { text: "Belum ada proyek yang ditampilkan.", action: "Tambah proyek", view: "proyek" }
  ].filter(Boolean);

  return (
    <div className="stack">
      <p className="muted">{formatToday()}</p>

      {tasks.length > 0 && (
        <section className="card attention" aria-labelledby="attention-title">
          <h2 className="card-title" id="attention-title">Perlu perhatian</h2>
          <ul className="task-list">
            {tasks.map((task) => (
              <li key={task.view}>
                <span>{task.text}</span>
                <button className="btn btn-secondary btn-small" type="button" onClick={() => onNavigate(task.view)}>{task.action}</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="stat-grid" aria-label="Angka utama">
        <article className="stat" data-section="pesan"><span className="stat-icon" aria-hidden="true"><Icon name="pesan" /></span><p className="stat-label">Pesan belum dibaca</p><p className="stat-value">{formatNumber(data.unreadMessages)}</p><p className="stat-note">dari {formatNumber(data.totalMessages)} pesan</p></article>
        <article className="stat" data-section="statistik"><span className="stat-icon" aria-hidden="true"><Icon name="statistik" /></span><p className="stat-label">Kunjungan hari ini</p><p className="stat-value">{formatNumber(data.visitsToday)}</p></article>
        <article className="stat" data-section="ringkasan"><span className="stat-icon" aria-hidden="true"><Icon name="ringkasan" /></span><p className="stat-label">Kunjungan 7 hari</p><p className="stat-value">{formatNumber(data.visitsWeek)}</p></article>
        <article className="stat" data-section="unduhan"><span className="stat-icon" aria-hidden="true"><Icon name="unduhan" /></span><p className="stat-label">Unduhan terbit</p><p className="stat-value">{formatNumber(data.library.downloads.published)}</p><p className="stat-note">{formatNumber(data.library.downloads.hits)} kali diunduh</p></article>
        <article className="stat" data-section="artikel"><span className="stat-icon" aria-hidden="true"><Icon name="artikel" /></span><p className="stat-label">Artikel terbit</p><p className="stat-value">{formatNumber(data.library.posts.published)}</p><p className="stat-note">{formatNumber(data.library.posts.hits)} kali dibaca</p></article>
        <article className="stat" data-section="proyek"><span className="stat-icon" aria-hidden="true"><Icon name="proyek" /></span><p className="stat-label">Item konten</p><p className="stat-value">{formatNumber(contentTotal)}</p><p className="stat-note">proyek, layanan, pengalaman, testimoni</p></article>
      </section>

      <div className="split">
        <section className="card" aria-labelledby="week-title">
          <div className="card-header">
            <h2 className="card-title" id="week-title">Kunjungan 7 hari terakhir</h2>
            <button className="btn btn-quiet btn-small" type="button" onClick={() => onNavigate("statistik")}>Statistik lengkap</button>
          </div>
          <div className="mini-chart" role="img" aria-label={data.week.map((day) => `${formatWeekday(day.date)} ${day.visits}`).join(", ")}>
            {data.week.map((day) => (
              <div className="mini-bar" key={day.date}>
                <span className="mini-bar-value">{day.visits}</span>
                <span className="mini-bar-track"><i style={{ height: `${(day.visits / peak) * 100}%` }}></i></span>
                <span className="mini-bar-label">{formatWeekday(day.date)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card" aria-labelledby="latest-title">
          <div className="card-header">
            <h2 className="card-title" id="latest-title">Pesan terbaru</h2>
            <button className="btn btn-quiet btn-small" type="button" onClick={() => onNavigate("pesan")}>Semua pesan</button>
          </div>
          {data.latestMessages.length === 0 ? (
            <p className="muted">Belum ada pesan dari formulir kontak.</p>
          ) : (
            <ul className="latest-list">
              {data.latestMessages.map((message) => (
                <li key={message.id} className={message.read ? "" : "is-unread"}>
                  <p className="latest-head"><strong>{message.name}</strong><span className="muted small">{formatRelative(message.createdAt)}</span></p>
                  <p className="latest-preview">{message.preview}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <p className="muted small">Konten terakhir diubah {formatRelative(data.updatedAt)}.</p>
    </div>
  );
}

export default OverviewView;
