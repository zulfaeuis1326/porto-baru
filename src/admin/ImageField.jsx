import { useId, useRef, useState } from "react";
import { IMAGE_ACCEPT, uploadImage } from "./upload";

// Unggah gambar sendiri, atau tempel link https bila gambarnya sudah ada di tempat lain.
function ImageField({ api, label, hint, value, onChange, ratio = "16 / 9" }) {
  const inputRef = useRef(null);
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [showLink, setShowLink] = useState(Boolean(value) && !value.startsWith("/api/media/"));

  const upload = async (file) => {
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      onChange(await uploadImage(api, file));
    } catch (uploadError) {
      setError(uploadError.message);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const onDrop = (event) => {
    event.preventDefault();
    setDragging(false);
    upload(event.dataTransfer.files[0]);
  };

  return (
    <div className="field image-field">
      <span>{label}</span>
      <div
        className={`image-drop ${dragging ? "is-dragging" : ""} ${value ? "has-image" : ""}`}
        style={{ aspectRatio: ratio }}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        {value ? <img src={value} alt="" /> : (
          <p>{busy ? "Mengunggah..." : "Tarik gambar ke sini"}</p>
        )}
        {busy && value && <p className="image-busy">Mengunggah...</p>}
      </div>
      <div className="image-actions">
        <input ref={inputRef} id={id} type="file" accept={IMAGE_ACCEPT} hidden onChange={(event) => upload(event.target.files[0])} />
        <button className="btn btn-secondary btn-small" type="button" disabled={busy} onClick={() => inputRef.current.click()}>
          {value ? "Ganti gambar" : "Pilih gambar"}
        </button>
        {value && <button className="btn btn-quiet btn-small" type="button" disabled={busy} onClick={() => onChange("")}>Hapus</button>}
        <button className="btn btn-quiet btn-small" type="button" onClick={() => setShowLink((shown) => !shown)}>
          {showLink ? "Sembunyikan link" : "Pakai link"}
        </button>
      </div>
      {showLink && (
        <input type="url" placeholder="https://" maxLength="500" aria-label={`${label}: link gambar`}
          value={value.startsWith("/api/media/") ? "" : value} onChange={(event) => onChange(event.target.value)} />
      )}
      {error ? <span className="field-hint warn" role="alert">{error}</span> : hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}

export default ImageField;
