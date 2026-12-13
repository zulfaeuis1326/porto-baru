import { useEffect, useState } from "react";
import { formatDay, formatNumber } from "../format";

const RANGES = [7, 30, 90];

function AnalyticsView({ api }) {
  const [range, setRange] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api(`/api/admin/analytics?days=${range}`)
      .then((result) => { if (active) { setData(result); setError(""); } })
      .catch((loadError) => { if (active) setError(loadError.message); });
    return () => { active = false; };
  }, [api, range]);

  const peakDay = data?.days.reduce((best, day) => (day.visits > best.visits ? day : best), data.days[0]);
  const peak = Math.max(1, peakDay?.visits || 0);
  const labelEvery = range === 7 ? 1 : range === 30 ? 5 : 15;

  return (
    <div className="stack">
      <div className="toolbar">
        <div className="segmented" role="group" aria-label="Rentang waktu">
          {RANGES.map((value) => (
            <button key={value} type="button" className={range === value ? "active" : ""} aria-pressed={range === value} onClick={() => setRange(value)}>
              {value} hari
            </button>
          ))}
        </div>
      </div>

      {error && <p className="alert alert-error" role="alert">{error}</p>}
      {!data && !error && <p className="muted">Memuat statistik...</p>}

      {data && (
        <>
          <section className="stat-grid" aria-label="Ringkasan kunjungan">
            <article className="stat"><p className="stat-label">Kunjungan {range} hari</p><p className="stat-value">{formatNumber(data.total)}</p></article>
            <article className="stat"><p className="stat-label">Rata-rata per hari</p><p className="stat-value">{formatNumber(Math.round((data.total / range) * 10) / 10)}</p></article>
            <article className="stat">
              <p className="stat-label">Hari tersibuk</p>
              <p className="stat-value">{peakDay.visits > 0 ? formatNumber(peakDay.visits) : "–"}</p>
              {peakDay.visits > 0 && <p className="stat-note">{formatDay(peakDay.date)}</p>}
            </article>
            <article className="stat"><p className="stat-label">Sepanjang waktu</p><p className="stat-value">{formatNumber(data.allTime)}</p></article>
          </section>

          <section className="card">
            <h2 className="card-title">Kunjungan per hari</h2>
            <div className="chart" role="img" aria-label={`Grafik kunjungan ${range} hari terakhir, total ${data.total}, tertinggi ${peakDay.visits} kunjungan.`}>
              <div className="chart-axis" aria-hidden="true"><span>{formatNumber(peak)}</span><span>0</span></div>
              <div className="chart-bars">
                {data.days.map((day, index) => (
                  <div className="chart-col" key={day.date} title={`${formatDay(day.date)}: ${day.visits} kunjungan`}>
                    <span className="chart-bar" style={{ height: `${(day.visits / peak) * 100}%` }}></span>
                    <span className="chart-label">{(index % labelEvery === 0 || index === data.days.length - 1) ? formatDay(day.date) : ""}</span>
                  </div>
                ))}
              </div>
            </div>
            <p className="muted small">
              Satu kunjungan dihitung per tab browser per hari, tanpa menyimpan alamat IP pengunjung. Zona waktu: {data.timeZone}.
            </p>
          </section>
        </>
      )}
    </div>
  );
}

export default AnalyticsView;
