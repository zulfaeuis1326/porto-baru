import { useEffect, useState } from "react";
import { requestApi } from "../api";
import RichText from "../components/RichText";
import { DEFAULT_CONTENT } from "../data/content";
import { recordVisit } from "../visit";
import "../styles/portfolio.css";
import "../styles/library.css";

export const SECTIONS = {
  unduhan: {
    api: "downloads",
    title: "Unduhan",
    description: "Aplikasi dan source code yang boleh diunduh gratis.",
    empty: "Belum ada yang dibagikan. Silakan cek lagi nanti.",
    countLabel: "kali diunduh"
  },
  artikel: {
    api: "posts",
    title: "Artikel",
    description: "Catatan, tutorial, dan pengumuman.",
    empty: "Belum ada artikel. Silakan cek lagi nanti.",
    countLabel: "kali dibaca"
  }
};

const KIND_LABELS = { app: "Aplikasi", source: "Source code" };
const formatDate = (value) => new Intl.DateTimeFormat("id-ID", { dateStyle: "long" }).format(new Date(value));
const formatCount = (value) => new Intl.NumberFormat("id-ID").format(value);

export function EntryCard({ path, item }) {
  const section = SECTIONS[path];
  return (
    <article className="entry-card">
      {item.cover && <img className="entry-cover" src={item.cover} alt="" loading="lazy" />}
      <div className="entry-card-body">
        <p className="entry-kicker">{[item.kind && KIND_LABELS[item.kind], item.category].filter(Boolean).join(" · ") || section.title}</p>
        <h3><a href={`/${path}/${item.slug}`}>{item.title}</a></h3>
        {item.summary && <p className="entry-summary">{item.summary}</p>}
        <p className="entry-foot">{path === "unduhan" ? `${formatCount(item.count)} ${section.countLabel}` : formatDate(item.publishedAt)}</p>
      </div>
    </article>
  );
}

function List({ path }) {
  const section = SECTIONS[path];
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");

  useEffect(() => {
    requestApi(`/api/${section.api}`).then(setItems).catch((loadError) => setError(loadError.message));
  }, [section.api]);

  // Unduhan disaring per jenis, artikel per kategori.
  const groupOf = (item) => (path === "unduhan" ? KIND_LABELS[item.kind] : item.category);
  const groups = [...new Set((items || []).map(groupOf).filter(Boolean))];
  const term = query.trim().toLowerCase();
  const visible = (items || []).filter((item) => (!filter || groupOf(item) === filter)
    && (!term || `${item.title} ${item.summary} ${item.category} ${item.platform || ""} ${item.tags.join(" ")}`.toLowerCase().includes(term)));

  return (
    <>
      <div className="section-heading">
        <h1>{section.title}</h1>
        <p>{section.description}</p>
      </div>
      {error && <p className="contact-status is-error" role="alert">{error}</p>}
      {!items && !error && <p>Memuat...</p>}
      {items && items.length > 0 && (
        <div className="library-tools">
          <input type="search" aria-label={`Cari ${section.title.toLowerCase()}`} placeholder="Cari judul atau tag" value={query} onChange={(event) => setQuery(event.target.value)} />
          {groups.length > 1 && (
            <div className="chips" role="group" aria-label="Saring">
              {["", ...groups].map((group) => (
                <button type="button" key={group || "semua"} className={filter === group ? "active" : ""} aria-pressed={filter === group} onClick={() => setFilter(group)}>{group || "Semua"}</button>
              ))}
            </div>
          )}
        </div>
      )}
      {items && visible.length === 0 && <p className="library-empty">{items.length === 0 ? section.empty : "Tidak ada yang cocok dengan pencarian."}</p>}
      <div className="entry-grid">
        {visible.map((item) => <EntryCard path={path} item={item} key={item.id} />)}
      </div>
    </>
  );
}

function Detail({ path, slug, siteName }) {
  const section = SECTIONS[path];
  const [item, setItem] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    requestApi(`/api/${section.api}/${encodeURIComponent(slug)}`).then(setItem).catch((loadError) => setError(loadError.message));
  }, [section.api, slug]);

  useEffect(() => {
    if (item) document.title = `${item.title} — ${siteName}`;
  }, [item, siteName]);

  const back = <a className="back-link" href={`/${path}`}>Semua {section.title.toLowerCase()}</a>;
  if (error) return <>{back}<p className="contact-status is-error" role="alert">{error}</p></>;
  if (!item) return <p>Memuat...</p>;

  const facts = [["Jenis", KIND_LABELS[item.kind]], ["Versi", item.version], ["Platform", item.platform], ["Lisensi", item.license]].filter(([, value]) => value);

  return (
    <article className="entry-detail">
      {back}
      <p className="entry-kicker">{[item.category, formatDate(item.publishedAt), `${formatCount(item.count)} ${section.countLabel}`].filter(Boolean).join(" · ")}</p>
      <h1>{item.title}</h1>
      {item.summary && <p className="entry-lead">{item.summary}</p>}
      {item.cover && <img className="entry-hero" src={item.cover} alt="" />}
      {path === "unduhan" && (
        <div className="download-box">
          {facts.length > 0 && <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
          <div className="download-actions">
            <a className="button button-primary" href={`/api/downloads/${item.slug}/get`} target="_blank" rel="noopener noreferrer">Unduh gratis</a>
            {item.demoUrl && <a className="button button-ghost" href={item.demoUrl} target="_blank" rel="noopener noreferrer">Lihat demo</a>}
          </div>
        </div>
      )}
      <RichText source={item.body} />
      {item.tags.length > 0 && <ul className="tag-list" aria-label="Tag">{item.tags.map((tag) => <li key={tag}>{tag}</li>)}</ul>}
    </article>
  );
}

function LibraryPage({ path, slug }) {
  const [settings, setSettings] = useState(DEFAULT_CONTENT.settings);
  const initial = settings.siteName.trim().charAt(0).toUpperCase() || "N";

  useEffect(() => {
    requestApi("/api/content").then((data) => setSettings(data.settings)).catch((error) => console.error(error));
    recordVisit();
  }, []);

  useEffect(() => {
    if (!slug) document.title = `${SECTIONS[path].title} — ${settings.siteName}`;
  }, [path, slug, settings.siteName]);

  return (
    <div className="portfolio-page library-page">
      <header className="library-header">
        <nav className="container" aria-label="Navigasi utama">
          <a className="brand" href="/"><span className="brand-pebble" aria-hidden="true">{initial}</span><span>{settings.siteName}</span></a>
          <ul>
            <li><a href="/">Beranda</a></li>
            {settings.showDownloads && <li><a href="/unduhan" className={path === "unduhan" ? "active" : ""}>Unduhan</a></li>}
            {settings.showArticles && <li><a href="/artikel" className={path === "artikel" ? "active" : ""}>Artikel</a></li>}
            <li><a href="/#contact">Kontak</a></li>
          </ul>
        </nav>
      </header>
      <main className="container library-main">
        {slug ? <Detail path={path} slug={slug} siteName={settings.siteName} /> : <List path={path} />}
      </main>
      <footer className="library-footer"><div className="container">© {new Date().getFullYear()} {settings.siteName}</div></footer>
    </div>
  );
}

export default LibraryPage;
