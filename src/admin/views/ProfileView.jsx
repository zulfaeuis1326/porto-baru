import { useEffect, useMemo, useState } from "react";
import { isPlaceholderEmail } from "../../data/profile";

const FIELDS = ["heroTitle", "heroDescription", "email", "location", "github", "linkedin"];

function ProfileView({ content, saveContent, setDirty }) {
  const initial = useMemo(() => ({
    ...Object.fromEntries(FIELDS.map((field) => [field, content.profile[field] || ""])),
    siteName: content.settings.siteName
  }), [content.profile, content.settings.siteName]);
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const dirty = [...FIELDS, "siteName"].some((field) => form[field] !== initial[field]);

  useEffect(() => { setDirty(dirty); }, [dirty, setDirty]);
  useEffect(() => () => setDirty(false), [setDirty]);

  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    const { siteName, ...profile } = form;
    await saveContent({ ...content, profile: { ...content.profile, ...profile }, settings: { ...content.settings, siteName } }, "Profil disimpan.");
    setSaving(false);
  };

  return (
    <div className="split split-wide">
      <form className="card stack-tight" onSubmit={submit}>
        <h2 className="card-title">Nama</h2>
        <label className="field">
          <span className="field-label-row"><span>Nama situs</span><span className="counter">{form.siteName.length}/40</span></span>
          <input name="siteName" value={form.siteName} onChange={update} maxLength="40" required />
          <span className="field-hint">Tampil di navbar, footer, judul tab browser, dan panel admin.</span>
        </label>

        <h2 className="card-title spaced">Bagian utama</h2>
        <label className="field">
          <span className="field-label-row"><span>Judul</span><span className="counter">{form.heroTitle.length}/64</span></span>
          <input name="heroTitle" value={form.heroTitle} onChange={update} maxLength="64" required />
        </label>
        <label className="field">
          <span className="field-label-row"><span>Deskripsi singkat</span><span className="counter">{form.heroDescription.length}/240</span></span>
          <textarea name="heroDescription" rows="4" value={form.heroDescription} onChange={update} maxLength="240" required />
        </label>

        <h2 className="card-title spaced">Kontak dan tautan</h2>
        <label className="field">
          <span>Email kontak</span>
          <input name="email" type="email" value={form.email} onChange={update} maxLength="254" required />
          {isPlaceholderEmail(form.email) && <span className="field-hint warn">Email ini masih contoh dan tidak akan ditampilkan di website.</span>}
        </label>
        <label className="field">
          <span>Lokasi <span className="optional">opsional</span></span>
          <input name="location" value={form.location} onChange={update} maxLength="80" placeholder="Kota, Provinsi" />
        </label>
        <label className="field">
          <span>Profil GitHub <span className="optional">opsional</span></span>
          <input name="github" type="url" pattern="https://.*" value={form.github} onChange={update} maxLength="200" placeholder="https://github.com/username" />
        </label>
        <label className="field">
          <span>Profil LinkedIn <span className="optional">opsional</span></span>
          <input name="linkedin" type="url" pattern="https://.*" value={form.linkedin} onChange={update} maxLength="200" placeholder="https://www.linkedin.com/in/username" />
        </label>

        <div className="form-actions">
          <button className="btn btn-secondary" type="button" onClick={() => setForm(initial)} disabled={!dirty || saving}>Batalkan perubahan</button>
          <button className="btn btn-primary" type="submit" disabled={!dirty || saving}>{saving ? "Menyimpan..." : "Simpan profil"}</button>
        </div>
      </form>

      <aside className="card preview" aria-label="Pratinjau bagian utama website">
        <p className="preview-label">Pratinjau</p>
        <div className="preview-hero">
          <p className="preview-title">{form.heroTitle || "Judul"}</p>
          <p className="preview-text">{form.heroDescription || "Deskripsi singkat"}</p>
          <div className="preview-links">
            {!isPlaceholderEmail(form.email) && <span>{form.email}</span>}
            {form.location && <span>{form.location}</span>}
            {form.github && <span>GitHub</span>}
            {form.linkedin && <span>LinkedIn</span>}
          </div>
        </div>
      </aside>
    </div>
  );
}

export default ProfileView;
