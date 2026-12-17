import { useEffect, useRef, useState } from "react";
import { requestApi } from "../api";

function AdminLogin({ notice, siteName, onSignedIn }) {
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const usernameRef = useRef(null);

  useEffect(() => { usernameRef.current?.focus(); }, []);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    const formData = new FormData(event.currentTarget);
    try {
      const data = await requestApi("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ username: formData.get("username"), password: formData.get("password") })
      });
      if (!data.username) {
        throw new Error("Server masih menjalankan versi lama. Hentikan server (Ctrl+C), lalu jalankan `npm run dev` lagi.");
      }
      onSignedIn(data.username);
    } catch (loginError) {
      setError(loginError.message || "Tidak dapat menghubungi server.");
      setSubmitting(false);
    }
  };

  const trackCapsLock = (event) => setCapsLock(Boolean(event.getModifierState?.("CapsLock")));

  return (
    <main className="admin-root login-page">
      <section className="login-panel">
        <a className="login-back" href="/">Kembali ke website</a>
        <div className="login-card">
          <h1>Masuk ke panel admin</h1>
          <p className="login-lead">Kelola konten, pesan, dan statistik {siteName}.</p>

          {notice && !error && <p className="alert alert-info" role="status">{notice}</p>}

          <form className="login-form" onSubmit={submit} noValidate={false}>
            <label className="field">
              <span>Username</span>
              <input ref={usernameRef} name="username" type="text" autoComplete="username" autoCapitalize="none" spellCheck="false" required />
            </label>
            <label className="field">
              <span>Password</span>
              <span className="password-input">
                <input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  onKeyUp={trackCapsLock}
                  onKeyDown={trackCapsLock}
                  aria-describedby={capsLock ? "caps-lock-note" : undefined}
                />
                <button type="button" className="text-button" onClick={() => setShowPassword((value) => !value)} aria-pressed={showPassword}>
                  {showPassword ? "Sembunyikan" : "Tampilkan"}
                </button>
              </span>
            </label>
            {capsLock && <p className="field-note" id="caps-lock-note">Caps Lock aktif.</p>}
            {error && <p className="alert alert-error" role="alert">{error}</p>}
            <button className="btn btn-primary btn-block" type="submit" disabled={submitting}>
              {submitting ? "Memproses..." : "Masuk"}
            </button>
          </form>
        </div>
        <p className="login-meta">Sesi berakhir setelah 2 jam tidak aktif atau 8 jam sejak masuk.</p>
      </section>

      <aside className="login-art">
        <p className="login-art-brand">
          <span className="pebble pebble-light" aria-hidden="true">{siteName.charAt(0).toUpperCase()}</span>
          <span>{siteName}</span>
        </p>
        <div>
          <h2>Yang bisa dikelola</h2>
          <ul>
            <li>Profil, proyek, layanan, dan pengalaman</li>
            <li>Unduhan aplikasi dan artikel</li>
            <li>Pesan dari formulir kontak</li>
            <li>Statistik kunjungan</li>
          </ul>
        </div>
        <a href="/">{window.location.host}</a>
      </aside>
    </main>
  );
}

export default AdminLogin;
