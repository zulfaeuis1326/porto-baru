import { useEffect, useState } from "react";
import { requestApi } from "../api";
import AdminDashboard from "../admin/AdminDashboard";
import AdminLogin from "../admin/AdminLogin";
import { DEFAULT_CONTENT } from "../data/content";
import "../styles/admin.css";

function AdminPage() {
  const [state, setState] = useState({ checking: true, username: null, notice: "" });
  const [siteName, setSiteName] = useState(DEFAULT_CONTENT.settings.siteName);

  useEffect(() => {
    let active = true;
    requestApi("/api/auth/session")
      .then((data) => { if (active) setState({ checking: false, username: data.authenticated ? data.username : null, notice: "" }); })
      .catch((error) => { if (active) setState({ checking: false, username: null, notice: error.message }); });
    requestApi("/api/content")
      .then((data) => { if (active) setSiteName(data.settings.siteName); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    document.title = `Panel admin — ${siteName}`;
  }, [siteName]);

  if (state.checking) {
    return (
      <main className="admin-root admin-loading" aria-busy="true">
        <span className="spinner" aria-hidden="true"></span>
        <p>Memeriksa sesi...</p>
      </main>
    );
  }

  if (state.username) {
    return (
      <AdminDashboard
        username={state.username}
        onSiteNameChange={setSiteName}
        onSignedOut={(notice = "") => setState({ checking: false, username: null, notice })}
      />
    );
  }

  return (
    <AdminLogin
      notice={state.notice}
      siteName={siteName}
      onSignedIn={(username) => setState({ checking: false, username, notice: "" })}
    />
  );
}

export default AdminPage;
