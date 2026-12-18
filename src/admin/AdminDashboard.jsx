import { useCallback, useEffect, useRef, useState } from "react";
import { requestApi } from "../api";
import CollectionManager from "../components/CollectionManager";
import { CONTENT_UPDATE_STORAGE_KEY } from "../data/content";
import Icon from "./icons";
import AnalyticsView from "./views/AnalyticsView";
import LibraryView, { LIBRARY_VIEWS } from "./views/LibraryView";
import MessagesView from "./views/MessagesView";
import OverviewView from "./views/OverviewView";
import ProfileView from "./views/ProfileView";
import SecurityView from "./views/SecurityView";
import SettingsView from "./views/SettingsView";

const NAV_GROUPS = [
  { label: null, items: [["ringkasan", "Ringkasan"]] },
  { label: "Konten", items: [["profil", "Profil"], ["proyek", "Proyek"], ["layanan", "Layanan"], ["pengalaman", "Pengalaman"], ["testimoni", "Testimoni"]] },
  { label: "Publikasi", items: [["unduhan", "Unduhan"], ["artikel", "Artikel"]] },
  { label: "Interaksi", items: [["pesan", "Pesan"], ["statistik", "Statistik"]] },
  { label: "Sistem", items: [["pengaturan", "Pengaturan"], ["keamanan", "Keamanan"]] }
];
const VIEW_TITLES = Object.fromEntries(NAV_GROUPS.flatMap((group) => group.items));

const COLLECTIONS = {
  proyek: {
    key: "projects",
    title: "Proyek",
    description: "Proyek yang tampil di bagian Proyek. Urutan di sini sama dengan urutan di website.",
    itemTitle: (item) => item.title,
    itemMeta: (item) => item.type,
    itemImage: (item) => item.image,
    itemArt: (item) => item.art,
    itemBody: (item) => item.description,
    fields: [
      { name: "title", label: "Nama proyek", maxLength: 100 },
      { name: "type", label: "Kategori", maxLength: 64, placeholder: "Infrastructure, Web Development" },
      { name: "description", label: "Deskripsi singkat", maxLength: 280, multiline: true, optional: true, placeholder: "Masalah yang diselesaikan dan hasilnya." },
      { name: "tech", label: "Teknologi", maxLength: 120, optional: true, placeholder: "MikroTik, VLAN, React", hint: "Pisahkan dengan koma. Tampil sebagai label kecil." },
      { name: "link", label: "Link proyek", type: "url", maxLength: 300, optional: true, placeholder: "https://", hint: "Repo GitHub, demo, atau artikel. Harus https://." },
      { name: "image", label: "Gambar proyek", image: true, ratio: "4 / 3", hint: "Screenshot, foto perangkat, atau diagram. Rasio 4:3 paling pas. Jika kosong, dipakai ilustrasi di bawah." },
      { name: "art", label: "Ilustrasi (dipakai jika tanpa gambar)", art: true }
    ]
  },
  layanan: {
    key: "services",
    title: "Layanan",
    description: "Keahlian yang tampil di bagian Layanan.",
    itemTitle: (item) => item.title,
    itemMeta: () => null,
    itemBody: (item) => item.description,
    fields: [
      { name: "title", label: "Nama layanan", maxLength: 100 },
      { name: "description", label: "Deskripsi", multiline: true, maxLength: 400 }
    ]
  },
  pengalaman: {
    key: "experiences",
    title: "Pengalaman",
    description: "Riwayat kerja atau proyek profesional. Bagian ini tampil di website bila ada isinya dan diaktifkan di Pengaturan.",
    itemTitle: (item) => item.role,
    itemMeta: (item) => `${item.organization} · ${item.period}`,
    itemBody: (item) => item.description,
    fields: [
      { name: "role", label: "Jabatan atau peran", maxLength: 100 },
      { name: "organization", label: "Organisasi", maxLength: 100 },
      { name: "period", label: "Periode", maxLength: 60, hint: "Contoh: 2024 – sekarang" },
      { name: "description", label: "Deskripsi", multiline: true, maxLength: 500 }
    ]
  },
  testimoni: {
    key: "testimonials",
    title: "Testimoni",
    description: "Kutipan dari klien atau rekan kerja. Cantumkan hanya testimoni yang benar-benar diberikan.",
    itemTitle: (item) => item.name,
    itemMeta: (item) => item.role,
    itemBody: (item) => item.quote,
    fields: [
      { name: "name", label: "Nama", maxLength: 100 },
      { name: "role", label: "Jabatan atau hubungan", maxLength: 100 },
      { name: "quote", label: "Isi testimoni", multiline: true, maxLength: 500 }
    ]
  }
};

const viewFromHash = () => {
  const view = window.location.hash.replace("#", "");
  return VIEW_TITLES[view] ? view : "ringkasan";
};

function AdminDashboard({ username, onSignedOut, onSiteNameChange }) {
  const [view, setView] = useState(viewFromHash);
  const [content, setContent] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [unread, setUnread] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const dirtyRef = useRef(false);
  const mainRef = useRef(null);

  // Semua request admin lewat sini: 401 berarti sesi berakhir, jadi kembali ke halaman login.
  const api = useCallback(async (url, options) => {
    try {
      return await requestApi(url, options);
    } catch (error) {
      if (error.status === 401) onSignedOut("Sesi Anda berakhir. Silakan masuk kembali.");
      throw error;
    }
  }, [onSignedOut]);

  const notify = useCallback((text, type = "success") => setToast({ text, type, id: Date.now() }), []);

  useEffect(() => {
    if (!toast) return undefined;
    const timeout = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    api("/api/content").then(setContent).catch((error) => setLoadError(error.message));
    api("/api/admin/messages?status=unread&pageSize=5").then((data) => setUnread(data.counts.unread)).catch(() => {});
  }, [api]);

  useEffect(() => {
    const onHashChange = () => setView(viewFromHash());
    const onBeforeUnload = (event) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, []);

  const setDirty = useCallback((dirty) => { dirtyRef.current = dirty; }, []);

  const navigate = (next) => {
    setMenuOpen(false);
    if (next === view) return;
    if (dirtyRef.current && !window.confirm("Ada perubahan yang belum disimpan. Tinggalkan halaman ini?")) return;
    dirtyRef.current = false;
    window.location.hash = next;
    setView(next);
    mainRef.current?.focus();
  };

  const applyContent = useCallback((next) => {
    setContent(next);
    onSiteNameChange(next.settings.siteName);
    try {
      localStorage.setItem(CONTENT_UPDATE_STORAGE_KEY, String(Date.now()));
    } catch {
      // Tab website lain hanya tidak diberi tahu; konten tetap tersimpan di server.
    }
  }, [onSiteNameChange]);

  const saveContent = useCallback(async (next, message = "Perubahan disimpan.") => {
    try {
      const data = await api("/api/admin/content", { method: "PUT", body: JSON.stringify(next) });
      applyContent(data.content);
      notify(message);
      return true;
    } catch (error) {
      if (error.status !== 401) notify(error.message, "error");
      return false;
    }
  }, [api, applyContent, notify]);

  const logout = async () => {
    if (dirtyRef.current && !window.confirm("Ada perubahan yang belum disimpan. Tetap keluar?")) return;
    try {
      await requestApi("/api/auth/logout", { method: "POST" });
    } finally {
      dirtyRef.current = false;
      onSignedOut("Anda sudah keluar.");
    }
  };

  const collection = COLLECTIONS[view];

  const renderView = () => {
    if (loadError) return <p className="alert alert-error" role="alert">{loadError}</p>;
    if (!content) return <p className="muted">Memuat konten...</p>;
    if (view === "ringkasan") return <OverviewView api={api} content={content} onNavigate={navigate} />;
    if (view === "profil") return <ProfileView key="profil" content={content} saveContent={saveContent} setDirty={setDirty} />;
    if (collection) {
      return (
        <CollectionManager
          key={view}
          {...collection}
          api={api}
          items={content[collection.key]}
          setDirty={setDirty}
          onSave={(items, message) => saveContent({ ...content, [collection.key]: items }, message)}
        />
      );
    }
    if (LIBRARY_VIEWS[view]) return <LibraryView key={view} view={view} api={api} notify={notify} setDirty={setDirty} />;
    if (view === "pesan") return <MessagesView api={api} notify={notify} onUnreadChange={setUnread} />;
    if (view === "statistik") return <AnalyticsView api={api} />;
    if (view === "pengaturan") return <SettingsView key="pengaturan" content={content} saveContent={saveContent} setDirty={setDirty} />;
    if (view === "keamanan") return <SecurityView api={api} notify={notify} onContentRestored={applyContent} onSignedOut={onSignedOut} />;
    return null;
  };

  return (
    <div className={`admin-root admin-shell ${menuOpen ? "menu-open" : ""}`} data-section={view}>
      <aside className="sidebar" id="admin-sidebar">
        <a className="sidebar-brand" href="/">
          <span className="pebble pebble-light" aria-hidden="true">{(content?.settings.siteName || "N").charAt(0).toUpperCase()}</span>
          <span className="sidebar-brand-text">
            <span>{content?.settings.siteName || "Portofolio"}</span>
            <span className="sidebar-brand-sub">Panel admin</span>
          </span>
        </a>
        <nav aria-label="Menu admin">
          {NAV_GROUPS.map((group) => (
            <div className="nav-group" key={group.label || "utama"}>
              {group.label && <p className="nav-group-label">{group.label}</p>}
              {group.items.map(([id, label]) => (
                <a
                  key={id}
                  href={`#${id}`}
                  data-section={id}
                  className={`nav-link ${view === id ? "active" : ""}`}
                  aria-current={view === id ? "page" : undefined}
                  onClick={(event) => { event.preventDefault(); navigate(id); }}
                >
                  <Icon name={id} />
                  <span>{label}</span>
                  {id === "pesan" && unread > 0 && <span className="count-badge" aria-label={`${unread} belum dibaca`}>{unread}</span>}
                </a>
              ))}
            </div>
          ))}
        </nav>
        <a className="sidebar-site-link" href="/" target="_blank" rel="noreferrer"><Icon name="luar" /><span>Lihat website</span></a>
      </aside>
      <button className="sidebar-scrim" type="button" aria-label="Tutup menu" tabIndex={menuOpen ? 0 : -1} onClick={() => setMenuOpen(false)}></button>

      <div className="workspace">
        <header className="topbar">
          <button className="menu-button" type="button" aria-controls="admin-sidebar" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
            Menu
          </button>
          <h1><span className="topbar-icon" aria-hidden="true"><Icon name={view} /></span>{VIEW_TITLES[view]}</h1>
          <div className="topbar-account">
            <span className="account-name">{username}</span>
            <button className="btn btn-quiet" type="button" onClick={logout}>Keluar</button>
          </div>
        </header>
        <main className="view" ref={mainRef} tabIndex={-1}>
          {renderView()}
        </main>
      </div>

      <div className="toast-region" aria-live="polite">
        {toast && <p className={`toast toast-${toast.type}`} key={toast.id}>{toast.text}</p>}
      </div>
    </div>
  );
}

export default AdminDashboard;
