import { useEffect, useState } from "react";
import ImageField from "../admin/ImageField";
import ProjectArt, { PROJECT_ARTS } from "./ProjectArt";

function ItemForm({ api, fields, initial, saving, onCancel, onSubmit, submitLabel }) {
  const [draft, setDraft] = useState(initial);
  const update = (event) => setDraft((current) => ({ ...current, [event.target.name]: event.target.value }));

  return (
    <form className="item-form" onSubmit={(event) => { event.preventDefault(); onSubmit(draft); }}>
      {fields.map((field) => {
        const value = draft[field.name] || "";
        if (field.image) {
          return (
            <div className="span-all" key={field.name}>
              <ImageField api={api} label={field.label} hint={field.hint} ratio={field.ratio} value={value}
                onChange={(next) => setDraft((current) => ({ ...current, [field.name]: next }))} />
            </div>
          );
        }
        if (field.art) {
          return (
            <fieldset className="span-all art-picker" key={field.name}>
              <legend>{field.label}</legend>
              {field.hint && <p className="field-hint">{field.hint}</p>}
              <div className="art-options">
                {PROJECT_ARTS.map(([art, label]) => (
                  <label className={`art-option ${value === art ? "is-selected" : ""}`} key={art}>
                    <input type="radio" name={field.name} value={art} checked={value === art} onChange={update} required />
                    <ProjectArt art={art} />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          );
        }
        return (
          <label className={`field ${field.wide ? "span-all" : ""}`} key={field.name}>
            <span className="field-label-row">
              <span>{field.label}{field.optional && <span className="optional"> (opsional)</span>}</span>
              {field.maxLength && field.multiline && <span className="counter">{value.length}/{field.maxLength}</span>}
            </span>
            {field.options ? (
              <select name={field.name} value={value} onChange={update} required>
                <option value="" disabled>Pilih {field.label.toLowerCase()}</option>
                {field.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            ) : field.multiline ? (
              <textarea name={field.name} value={value} onChange={update} maxLength={field.maxLength} rows="4" required={!field.optional} placeholder={field.placeholder} />
            ) : (
              <input name={field.name} type={field.type || "text"} value={value} onChange={update} maxLength={field.maxLength} required={!field.optional} placeholder={field.placeholder} />
            )}
            {field.hint && <span className="field-hint">{field.hint}</span>}
          </label>
        );
      })}
      <div className="form-actions">
        <button className="btn btn-secondary" type="button" onClick={onCancel} disabled={saving}>Batal</button>
        <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? "Menyimpan..." : submitLabel}</button>
      </div>
    </form>
  );
}

function CollectionManager({ api, title, description, items, fields, itemTitle, itemMeta, itemBody, itemImage, itemArt, onSave, setDirty }) {
  const [editing, setEditing] = useState(null); // null, "new", atau indeks item
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDirty(editing !== null);
    return () => setDirty(false);
  }, [editing, setDirty]);

  const persist = async (next, message) => {
    setSaving(true);
    const ok = await onSave(next, message);
    setSaving(false);
    return ok;
  };

  const submit = async (draft) => {
    const next = [...items];
    if (editing === "new") next.push(draft);
    else next[editing] = { ...items[editing], ...draft };
    if (await persist(next, editing === "new" ? `${title}: item ditambahkan.` : `${title}: perubahan disimpan.`)) setEditing(null);
  };

  const remove = async (index) => {
    if (!window.confirm(`Hapus "${itemTitle(items[index])}"? Tindakan ini tidak bisa dibatalkan.`)) return;
    await persist(items.filter((_item, itemIndex) => itemIndex !== index), `${title}: item dihapus.`);
  };

  const move = async (index, offset) => {
    const target = index + offset;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    await persist(next, "Urutan disimpan.");
  };

  const emptyDraft = Object.fromEntries(fields.map((field) => [field.name, ""]));

  return (
    <section className="stack">
      <div className="view-heading">
        <div>
          <p className="muted">{description}</p>
          <p className="muted small">{items.length} item</p>
        </div>
        {editing === null && <button className="btn btn-primary" type="button" onClick={() => setEditing("new")}>Tambah {title.toLowerCase()}</button>}
      </div>

      {editing === "new" && (
        <div className="card">
          <h2 className="card-title">Tambah {title.toLowerCase()}</h2>
          <ItemForm api={api} fields={fields} initial={emptyDraft} saving={saving} submitLabel="Tambahkan" onCancel={() => setEditing(null)} onSubmit={submit} />
        </div>
      )}

      {items.length === 0 && editing !== "new" ? (
        <div className="card empty">
          <h2 className="card-title">Belum ada {title.toLowerCase()}</h2>
          <p className="muted">Bagian ini tidak tampil di website sampai ada isinya.</p>
        </div>
      ) : (
        <ol className="item-list">
          {items.map((item, index) => (
            <li className={`card item ${editing === index ? "is-editing" : ""}`} key={`${itemTitle(item)}-${index}`}>
              {editing === index ? (
                <>
                  <h2 className="card-title">Ubah {itemTitle(item)}</h2>
                  <ItemForm api={api} fields={fields} initial={{ ...emptyDraft, ...item }} saving={saving} submitLabel="Simpan" onCancel={() => setEditing(null)} onSubmit={submit} />
                </>
              ) : (
                <>
                  {itemImage ? (
                    <span className="item-thumb">{itemImage(item) ? <img src={itemImage(item)} alt="" /> : itemArt ? <ProjectArt art={itemArt(item)} /> : <span>{index + 1}</span>}</span>
                  ) : <span className="item-position">{index + 1}</span>}
                  <div className="item-body">
                    <h2 className="item-title">{itemTitle(item)}</h2>
                    {itemMeta(item) && <p className="item-meta">{itemMeta(item)}</p>}
                    {itemBody?.(item) && <p className="item-text">{itemBody(item)}</p>}
                  </div>
                  <div className="item-actions">
                    <button className="btn btn-quiet" type="button" onClick={() => move(index, -1)} disabled={saving || editing !== null || index === 0} aria-label={`Naikkan ${itemTitle(item)}`}>Naik</button>
                    <button className="btn btn-quiet" type="button" onClick={() => move(index, 1)} disabled={saving || editing !== null || index === items.length - 1} aria-label={`Turunkan ${itemTitle(item)}`}>Turun</button>
                    <button className="btn btn-secondary" type="button" onClick={() => setEditing(index)} disabled={saving || editing !== null}>Ubah</button>
                    <button className="btn btn-danger" type="button" onClick={() => remove(index)} disabled={saving || editing !== null}>Hapus</button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export default CollectionManager;
