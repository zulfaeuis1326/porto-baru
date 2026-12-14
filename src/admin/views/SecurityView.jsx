import { useCallback, useEffect, useRef, useState } from "react";
import { AUDIT_LABELS, describeUserAgent, formatDateTime, formatRelative } from "../format";

const MIN_LENGTH = 12;

function PasswordForm({ api, notify, onChanged }) {
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  const mismatch = form.confirmPassword && form.newPassword !== form.confirmPassword;
  const tooShort = form.newPassword && form.newPassword.length < MIN_LENGTH;

  const submit = async (event) => {
    event.preventDefault();
    if (mismatch || tooShort) return;
    setSaving(true);
    setError("");
    try {
      const result = await api("/api/admin/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword: form.currentPassword, newPassword: form.newPassword })
      });
      setForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      notify(result.revokedSessions > 0 ? `Password diganti. ${result.revokedSessions} sesi lain dikeluarkan.` : "Password diganti.");
      onChanged();
    } catch (saveError) {
      if (saveError.status !== 401) setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="stack-tight" onSubmit={submit}>
      <label className="field">
        <span>Password saat ini</span>
        <input name="currentPassword" type="password" autoComplete="current-password" value={form.currentPassword} onChange={update} required />
      </label>
      <label className="field">
        <span>Password baru</span>
        <input name="newPassword" type="password" autoComplete="new-password" minLength={MIN_LENGTH} maxLength="256" value={form.newPassword} onChange={update} required aria-describedby="password-rule" />
        <span className={`field-hint ${tooShort ? "warn" : ""}`} id="password-rule">Minimal {MIN_LENGTH} karakter. Gunakan frasa panjang yang tidak dipakai di layanan lain.</span>
      </label>
      <label className="field">
        <span>Ulangi password baru</span>
        <input name="confirmPassword" type="password" autoComplete="new-password" value={form.confirmPassword} onChange={update} required />
        {mismatch && <span className="field-hint warn">Password tidak sama.</span>}
      </label>
      {error && <p className="alert alert-error" role="alert">{error}</p>}
      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={saving || mismatch || tooShort}>{saving ? "Menyimpan..." : "Ganti password"}</button>
      </div>
    </form>
  );
}

function SecurityView({ api, notify, onContentRestored, onSignedOut }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  const load = useCallback(() => {
    api("/api/admin/security").then((result) => { setData(result); setError(""); }).catch((loadError) => setError(loadError.message));
  }, [api]);

  useEffect(() => { load(); }, [load]);

  const run = async (task, message) => {
    setBusy(true);
    try {
      const result = await task();
      if (message) notify(typeof message === "function" ? message(result) : message);
      load();
      return result;
    } catch (taskError) {
      if (taskError.status !== 401) notify(taskError.message, "error");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (session) => {
    if (session.current && !window.confirm("Ini sesi yang sedang Anda pakai. Cabut dan keluar sekarang?")) return;
    const result = await run(() => api(`/api/admin/sessions/${session.id}`, { method: "DELETE" }), "Sesi dicabut.");
    if (result?.current) onSignedOut("Sesi ini sudah dicabut.");
  };

  const revokeOthers = () => run(
    () => api("/api/admin/sessions/revoke-others", { method: "POST" }),
    (result) => (result.revoked > 0 ? `${result.revoked} sesi lain dikeluarkan.` : "Tidak ada sesi lain.")
  );

  const download = () => run(async () => {
    const backup = await api("/api/admin/export");
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `portfolio-backup-${backup.exportedAt.slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }, "Backup diunduh.");

  const restore = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    let backup;
    try {
      backup = JSON.parse(await file.text());
    } catch {
      notify("Berkas bukan JSON yang valid.", "error");
      return;
    }
    if (!window.confirm("Konten website saat ini akan diganti dengan isi backup. Pesan dan statistik tidak diubah. Lanjutkan?")) return;
    const result = await run(() => api("/api/admin/import", { method: "POST", body: JSON.stringify({ content: backup.content, library: backup.library }) }), "Konten dipulihkan dari backup.");
    if (result) onContentRestored(result.content);
  };

  if (error) return <p className="alert alert-error" role="alert">{error}</p>;
  if (!data) return <p className="muted">Memuat data keamanan...</p>;

  const otherSessions = data.sessions.filter((session) => !session.current).length;

  return (
    <div className="stack">
      <div className="split">
        <section className="card" aria-labelledby="password-title">
          <h2 className="card-title" id="password-title">Password</h2>
          <p className="muted small">
            Akun <strong>{data.username}</strong>.{" "}
            {data.passwordSource === "env"
              ? "Password saat ini berasal dari berkas .env. Setelah diganti di sini, password baru disimpan sebagai hash dan password di .env tidak berlaku lagi."
              : `Password terakhir diganti ${formatRelative(data.passwordChangedAt)}.`}
          </p>
          <PasswordForm api={api} notify={notify} onChanged={load} />
        </section>

        <section className="card" aria-labelledby="backup-title">
          <h2 className="card-title" id="backup-title">Backup</h2>
          <p className="muted small">Berkas backup berisi konten, pesan, dan statistik. Password dan data sesi tidak ikut diunduh.</p>
          <div className="item-actions">
            <button className="btn btn-primary" type="button" onClick={download} disabled={busy}>Unduh backup</button>
            <button className="btn btn-secondary" type="button" onClick={() => fileRef.current?.click()} disabled={busy}>Pulihkan konten</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={restore} />
          </div>
          <p className="muted small">Pemulihan hanya mengganti konten website. Pesan dan statistik yang ada tetap disimpan.</p>
        </section>
      </div>

      <section className="card" aria-labelledby="sessions-title">
        <div className="card-header">
          <h2 className="card-title" id="sessions-title">Sesi aktif</h2>
          {otherSessions > 0 && <button className="btn btn-secondary btn-small" type="button" onClick={revokeOthers} disabled={busy}>Keluarkan {otherSessions} sesi lain</button>}
        </div>
        <ul className="session-list">
          {data.sessions.map((session) => (
            <li key={session.id}>
              <div>
                <p className="item-title">{describeUserAgent(session.userAgent)} {session.current && <span className="tag">Sesi ini</span>}</p>
                <p className="muted small">IP {session.ip || "tidak diketahui"} · masuk {formatDateTime(session.createdAt)} · aktif {formatRelative(session.lastSeen)}</p>
              </div>
              <button className="btn btn-quiet btn-small" type="button" onClick={() => revoke(session)} disabled={busy}>Cabut</button>
            </li>
          ))}
        </ul>
        <p className="muted small">Sesi disimpan di memori server, jadi semua sesi berakhir bila server dimulai ulang.</p>
      </section>

      <section className="card" aria-labelledby="audit-title">
        <h2 className="card-title" id="audit-title">Aktivitas terakhir</h2>
        {data.audit.length === 0 ? <p className="muted">Belum ada aktivitas tercatat.</p> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col">Waktu</th><th scope="col">Aktivitas</th><th scope="col">IP</th></tr></thead>
              <tbody>
                {data.audit.map((entry, index) => (
                  <tr key={`${entry.at}-${index}`} className={entry.type === "login_failed" ? "is-warning" : ""}>
                    <td>{formatDateTime(entry.at)}</td>
                    <td>{AUDIT_LABELS[entry.type] || entry.type}{entry.count ? ` (${entry.count})` : ""}</td>
                    <td>{entry.ip || "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default SecurityView;
