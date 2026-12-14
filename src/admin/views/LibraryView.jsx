import { useCallback, useEffect, useRef, useState } from "react";
import RichText from "../../components/RichText";
import ImageField from "../ImageField";
import { IMAGE_ACCEPT, uploadImage } from "../upload";
import { formatNumber, formatRelative } from "../format";

export const LIBRARY_VIEWS = {
  unduhan: {
    type: "downloads",
    path: "unduhan",
    noun: "unduhan",
    description: "Aplikasi dan source code gratis yang tampil di halaman Unduhan.",
    hits: "unduhan",
    bodyLabel: "Deskripsi lengkap, cara pasang, atau contoh kode"
  },
  artikel: {
    type: "posts",
    path: "artikel",
    noun: "artikel",
    description: "Tulisan, tutorial, dan pengumuman yang tampil di halaman Artikel.",
    hits: "dibaca",
    bodyLabel: "Isi artikel"
  }
};

const KIND_LABELS = { app: "Aplikasi", source: "Source code" };

const emptyDraft = (type) => ({
  title: "", slug: "", category: "", summary: "", body: "", cover: "", tags: "", status: "draft", featured: false,
  ...(type === "downloads" ? { kind: "app", version: "", platform: "", license: "", url: "", demoUrl: "" } : {})
});

const toDraft = (type, item) => ({ ...emptyDraft(type), ...item, tags: (item.tags || []).join(", ") });
const toPayload = (draft) => ({ ...draft, tags: draft.tags.split(",").map((tag) => tag.trim()).filter(Boolean) });

const FORMATS = [
  ["Judul bagian", "## ", "", "Judul"],
  ["Tebal", "**", "**", "teks"],
  ["Daftar", "- ", "", "butir"],
  ["Link", "[", "](https://)", "teks link"],
  ["Gambar", "![", "](https://)", "keterangan"],
  ["Blok kode", "```\n", "\n```", "kode di sini"]
];

function Editor({ api, notify, config, initial, saving, onCancel, onSave, setDirty }) {
  const [draft, setDraft] = useState(initial);
  const [preview, setPreview] = useState(false);
  const [inserting, setInserting] = useState(false);
  const bodyRef = useRef(null);
  const fileRef = useRef(null);
  const isDownload = config.type === "downloads";

  useEffect(() => {
    setDirty(JSON.stringify(draft) !== JSON.stringify(initial));
    return () => setDirty(false);
  }, [draft, initial, setDirty]);

  const set = (name, value) => setDraft((current) => ({ ...current, [name]: value }));
  const update = (event) => set(event.target.name, event.target.type === "checkbox" ? event.target.checked : event.target.value);

  const insert = ([, before, after, placeholder]) => {
    const area = bodyRef.current;
    const { selectionStart: start, selectionEnd: end } = area;
    const selected = draft.body.slice(start, end) || placeholder;
    const lead = before.match(/^(## |- |```)/) && start > 0 && draft.body[start - 1] !== "\n" ? "\n" : "";
    set("body", draft.body.slice(0, start) + lead + before + selected + after + draft.body.slice(end));
    requestAnimationFrame(() => {
      area.focus();
      const from = start + lead.length + before.length;
      area.setSelectionRange(from, from + selected.length);
    });
  };

  // Unggah gambar lalu sisipkan di posisi kursor, misalnya screenshot aplikasi.
  const insertImage = async (file) => {
    if (!file) return;
    const area = bodyRef.current;
    const position = area.selectionStart;
    setInserting(true);
    try {
      const url = await uploadImage(api, file);
      const snippet = `${position > 0 && draft.body[position - 1] !== "\n" ? "\n" : ""}![${file.name.replace(/\.[^.]+$/, "")}](${url})\n`;
      setDraft((current) => ({ ...current, body: current.body.slice(0, position) + snippet + current.body.slice(position) }));
    } catch (error) {
      notify(error.message, "error");
    } finally {
      setInserting(false);
      fileRef.current.value = "";
    }
  };

  const input = (name, label, { maxLength, hint, type = "text", required = false, placeholder } = {}) => (
    <label className="field">
      <span>{label}</span>
      <input name={name} type={type} value={draft[name]} onChange={update} maxLength={maxLength} required={required} placeholder={placeholder} />
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );

  const submit = (status) => (event) => {
    event.preventDefault();
    if (!event.currentTarget.form.reportValidity()) return;
    onSave({ ...draft, status });
  };

  return (
    <form className="card editor" onSubmit={(event) => event.preventDefault()}>
      <h2 className="card-title">{initial.id ? `Ubah ${config.noun}` : `Tambah ${config.noun}`}</h2>

      <div className="editor-grid">
        <div className="span-2">{input("title", "Judul", { maxLength: 120, required: true })}</div>
        {isDownload && (
          <label className="field">
            <span>Jenis</span>
            <select name="kind" value={draft.kind} onChange={update}>
              <option value="app">Aplikasi</option>
              <option value="source">Source code</option>
            </select>
          </label>
        )}
        {input("category", "Kategori", { maxLength: 40, hint: isDownload ? "Contoh: Jaringan, Web, Android" : "Contoh: Tutorial, Pengumuman" })}
        {isDownload && input("url", "Link unduhan", { type: "url", maxLength: 500, placeholder: "https://", hint: "Link GitHub, Google Drive, atau penyimpanan lain. Wajib untuk terbit." })}
        {isDownload && input("demoUrl", "Link demo (opsional)", { type: "url", maxLength: 500, placeholder: "https://" })}
        {isDownload && input("version", "Versi", { maxLength: 30, placeholder: "1.0.0" })}
        {isDownload && input("platform", "Platform", { maxLength: 60, placeholder: "Windows, Android, Web" })}
        {isDownload && input("license", "Lisensi", { maxLength: 60, placeholder: "MIT, Freeware" })}
        <label className="field span-2">
          <span className="field-label-row"><span>Ringkasan</span><span className="counter">{draft.summary.length}/240</span></span>
          <textarea name="summary" rows="2" maxLength="240" value={draft.summary} onChange={update} />
          <span className="field-hint">Tampil di kartu daftar.{isDownload ? " Wajib untuk terbit." : ""}</span>
        </label>
        {input("tags", "Tag", { maxLength: 260, hint: "Pisahkan dengan koma, maksimal 8." })}
        {input("slug", "Alamat halaman (opsional)", { maxLength: 80, hint: `/${config.path}/${draft.slug || "dibuat-otomatis-dari-judul"}` })}
        <label className="check">
          <input name="featured" type="checkbox" checked={draft.featured} onChange={update} />
          <span>Sematkan di urutan teratas</span>
        </label>
      </div>

      <ImageField api={api} label={isDownload ? "Gambar aplikasi" : "Gambar sampul"} value={draft.cover} onChange={(value) => set("cover", value)}
        hint={isDownload ? "Logo, ikon, atau screenshot aplikasi. Tampil di kartu dan halaman unduhan." : "Tampil di kartu dan di atas artikel."} />

      <div className="field">
        <span className="field-label-row">
          <label htmlFor="entry-body">{config.bodyLabel}</label>
          <span className="counter">{draft.body.length}/30000</span>
        </span>
        <div className="toolbar">
          <div className="segmented" role="group" aria-label="Mode editor">
            <button type="button" className={preview ? "" : "active"} onClick={() => setPreview(false)}>Tulis</button>
            <button type="button" className={preview ? "active" : ""} onClick={() => setPreview(true)}>Pratinjau</button>
          </div>
          {!preview && FORMATS.map((format) => (
            <button className="btn btn-secondary btn-small" type="button" key={format[0]} onClick={() => insert(format)}>{format[0]}</button>
          ))}
          {!preview && (
            <>
              <input ref={fileRef} type="file" accept={IMAGE_ACCEPT} hidden onChange={(event) => insertImage(event.target.files[0])} />
              <button className="btn btn-secondary btn-small" type="button" disabled={inserting} onClick={() => fileRef.current.click()}>
                {inserting ? "Mengunggah..." : "Unggah gambar"}
              </button>
            </>
          )}
        </div>
        {preview ? (
          <div className="editor-preview">{draft.body ? <RichText source={draft.body} /> : <p className="muted">Belum ada tulisan.</p>}</div>
        ) : (
          <textarea id="entry-body" name="body" ref={bodyRef} className="editor-body" rows="16" maxLength="30000" value={draft.body} onChange={update} />
        )}
      </div>

      <div className="form-actions">
        <button className="btn btn-quiet" type="button" onClick={onCancel} disabled={saving}>Batal</button>
        <button className="btn btn-secondary" type="submit" onClick={submit("draft")} disabled={saving}>
          {draft.status === "published" ? "Tarik ke draf" : "Simpan draf"}
        </button>
        <button className="btn btn-primary" type="submit" onClick={submit("published")} disabled={saving}>
          {saving ? "Menyimpan..." : initial.status === "published" ? "Simpan perubahan" : "Terbitkan"}
        </button>
      </div>
    </form>
  );
}

function LibraryView({ view, api, notify, setDirty }) {
  const config = LIBRARY_VIEWS[view];
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");

  const load = useCallback(() => api(`/api/admin/library/${config.type}`)
    .then((data) => setItems(data.items))
    .catch((loadError) => setError(loadError.message)), [api, config.type]);

  useEffect(() => { load(); }, [load]);

  const run = async (request, message) => {
    setSaving(true);
    try {
      await request();
      await load();
      notify(message);
      return true;
    } catch (requestError) {
      if (requestError.status !== 401) notify(requestError.message, "error");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const base = `/api/admin/library/${config.type}`;
  const write = (draft, id) => api(id ? `${base}/${id}` : base, { method: id ? "PUT" : "POST", body: JSON.stringify(toPayload(draft)) });

  const save = async (draft) => {
    const message = draft.status === "published" ? "Tersimpan dan terbit di website." : "Tersimpan sebagai draf.";
    if (await run(() => write(draft, draft.id), message)) setEditing(null);
  };

  const toggle = (item) => {
    const next = item.status === "published" ? "draft" : "published";
    return run(() => write({ ...toDraft(config.type, item), status: next }, item.id), next === "published" ? "Diterbitkan." : "Dijadikan draf.");
  };

  const duplicate = (item) => run(
    () => write({ ...toDraft(config.type, item), title: `${item.title} (salinan)`.slice(0, 120), slug: "", status: "draft", featured: false }, null),
    "Salinan dibuat sebagai draf."
  );

  const remove = (item) => {
    if (!window.confirm(`Hapus "${item.title}"? Tindakan ini tidak bisa dibatalkan.`)) return;
    run(() => api(`${base}/${item.id}`, { method: "DELETE" }), "Dihapus.");
  };

  if (error) return <p className="alert alert-error" role="alert">{error}</p>;
  if (!items) return <p className="muted">Memuat {config.noun}...</p>;

  if (editing) {
    return <Editor api={api} notify={notify} config={config} initial={editing} saving={saving} onCancel={() => setEditing(null)} onSave={save} setDirty={setDirty} />;
  }

  const published = items.filter((item) => item.status === "published").length;
  const term = query.trim().toLowerCase();
  const visible = items.filter((item) => (status === "all" || item.status === status)
    && (!term || `${item.title} ${item.category} ${item.tags.join(" ")}`.toLowerCase().includes(term)));
  const filters = [["all", "Semua", items.length], ["published", "Terbit", published], ["draft", "Draf", items.length - published]];

  return (
    <section className="stack">
      <div className="view-heading">
        <p className="muted">{config.description}</p>
        <button className="btn btn-primary" type="button" onClick={() => setEditing(emptyDraft(config.type))}>Tambah {config.noun}</button>
      </div>

      <div className="toolbar">
        <div className="segmented" role="group" aria-label="Saring status">
          {filters.map(([id, label, count]) => (
            <button type="button" key={id} className={status === id ? "active" : ""} onClick={() => setStatus(id)}>
              {label} <span className="segment-count">{count}</span>
            </button>
          ))}
        </div>
        <label className="search">
          <span className="sr-only">Cari</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari judul, kategori, atau tag" />
        </label>
      </div>

      {visible.length === 0 ? (
        <div className="card empty">
          <h2 className="card-title">{items.length === 0 ? `Belum ada ${config.noun}` : "Tidak ada yang cocok"}</h2>
          <p className="muted">{items.length === 0 ? `Klik "Tambah ${config.noun}" untuk membuat yang pertama.` : "Ubah saringan atau kata pencarian."}</p>
        </div>
      ) : (
        <ul className="item-list">
          {visible.map((item) => (
            <li className="card entry" key={item.id}>
              <span className="item-thumb">{item.cover ? <img src={item.cover} alt="" /> : <span>{item.title.charAt(0).toUpperCase()}</span>}</span>
              <div className="item-body">
                <p className="entry-badges">
                  <span className={`badge ${item.status === "published" ? "badge-live" : ""}`}>{item.status === "published" ? "Terbit" : "Draf"}</span>
                  {item.featured && <span className="badge">Disematkan</span>}
                  {item.kind && <span className="badge">{KIND_LABELS[item.kind]}</span>}
                </p>
                <h2 className="item-title">{item.title}</h2>
                <p className="item-meta">
                  {[item.category, `${formatNumber(item.count)} ${config.hits}`, `diubah ${formatRelative(item.updatedAt)}`].filter(Boolean).join(" · ")}
                </p>
                {item.summary && <p className="item-text">{item.summary}</p>}
              </div>
              <div className="item-actions">
                {item.status === "published" && <a className="btn btn-quiet" href={`/${config.path}/${item.slug}`} target="_blank" rel="noreferrer">Lihat</a>}
                <button className="btn btn-quiet" type="button" onClick={() => toggle(item)} disabled={saving}>{item.status === "published" ? "Jadikan draf" : "Terbitkan"}</button>
                <button className="btn btn-quiet" type="button" onClick={() => duplicate(item)} disabled={saving}>Duplikat</button>
                <button className="btn btn-secondary" type="button" onClick={() => setEditing(toDraft(config.type, item))} disabled={saving}>Ubah</button>
                <button className="btn btn-danger" type="button" onClick={() => remove(item)} disabled={saving}>Hapus</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default LibraryView;
