import { useEffect, useState } from "react";

const SECTIONS = [
  ["showServices", "Layanan", "services"],
  ["showProjects", "Proyek", "projects"],
  ["showExperience", "Pengalaman", "experiences"],
  ["showTestimonials", "Testimoni", "testimonials"]
];

function SettingsView({ content, saveContent, setDirty }) {
  const [draft, setDraft] = useState(content.settings);
  const [saving, setSaving] = useState(false);
  const dirty = Object.keys(draft).some((key) => draft[key] !== content.settings[key]);

  useEffect(() => { setDirty(dirty); }, [dirty, setDirty]);
  useEffect(() => () => setDirty(false), [setDirty]);

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    await saveContent({ ...content, settings: draft }, "Pengaturan disimpan.");
    setSaving(false);
  };

  return (
    <form className="card stack-tight narrow" onSubmit={submit}>
      <h2 className="card-title">Identitas</h2>
      <label className="field">
        <span>Nama website</span>
        <input value={draft.siteName} maxLength="40" required onChange={(event) => setDraft((current) => ({ ...current, siteName: event.target.value }))} />
        <span className="field-hint">Tampil di header, footer, dan judul tab browser.</span>
      </label>

      <fieldset className="toggle-list">
        <legend className="card-title spaced">Bagian yang ditampilkan</legend>
        {SECTIONS.map(([key, label, collection]) => {
          const count = content[collection].length;
          return (
            <label className="toggle" key={key}>
              <span>
                <span className="toggle-title">{label}</span>
                <span className="field-hint">{count === 0 ? "Belum ada isi, jadi tidak tampil meski diaktifkan." : `${count} item`}</span>
              </span>
              <input type="checkbox" role="switch" checked={draft[key]} onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.checked }))} />
            </label>
          );
        })}
      </fieldset>

      <fieldset className="toggle-list">
        <legend className="card-title spaced">Menu di website</legend>
        {[["showDownloads", "Unduhan"], ["showArticles", "Artikel"]].map(([key, label]) => (
          <label className="toggle" key={key}>
            <span><span className="toggle-title">{label}</span></span>
            <input type="checkbox" role="switch" checked={draft[key] !== false} onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.checked }))} />
          </label>
        ))}
      </fieldset>

      <div className="form-actions">
        <button className="btn btn-secondary" type="button" onClick={() => setDraft(content.settings)} disabled={!dirty || saving}>Batalkan perubahan</button>
        <button className="btn btn-primary" type="submit" disabled={!dirty || saving}>{saving ? "Menyimpan..." : "Simpan pengaturan"}</button>
      </div>
    </form>
  );
}

export default SettingsView;
