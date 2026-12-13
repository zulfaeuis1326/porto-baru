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
          <span className="pebble" aria-hidden="true">{siteName.charAt(0).toUpperCase()}</span>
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

      <aside className="login-art" aria-hidden="true">
        <svg viewBox="0 0 400 600" preserveAspectRatio="xMidYMid slice">
          <g className="roots">
            <path d="M200 0C196 70 230 110 214 170S150 250 168 320 252 400 236 470 176 560 190 600" />
            <path d="M214 170C260 190 300 170 340 200S380 280 400 290" />
            <path d="M168 320C120 330 80 300 40 330S0 400 0 410" />
            <path d="M236 470C280 480 320 520 360 510" />
            <path d="M190 90C150 100 110 70 70 100" />
            <path d="M252 400C300 380 330 420 380 400" />
          </g>
          <g className="nodes">
            <circle cx="214" cy="170" r="7" /><circle cx="168" cy="320" r="9" /><circle cx="236" cy="470" r="7" />
            <circle cx="340" cy="200" r="5" /><circle cx="40" cy="330" r="5" /><circle cx="360" cy="510" r="5" />
            <circle cx="70" cy="100" r="4" /><circle cx="380" cy="400" r="4" />
          </g>
        </svg>
      </aside>
    </main>
  );
}

export default AdminLogin;
