import { useCallback, useEffect, useState } from "react";
import { formatDateTime } from "../format";

const FILTERS = [["all", "Semua"], ["unread", "Belum dibaca"], ["read", "Sudah dibaca"]];

function MessagesView({ api, notify, onUnreadChange }) {
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    const timeout = window.setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(timeout);
  }, [search]);

  const load = useCallback(async () => {
    const params = new URLSearchParams({ status, page: String(page), pageSize: "15" });
    if (query) params.set("q", query);
    try {
      const result = await api(`/api/admin/messages?${params}`);
      setData(result);
      setError("");
      onUnreadChange(result.counts.unread);
    } catch (loadError) {
      setError(loadError.message);
    }
  }, [api, status, page, query, onUnreadChange]);

  useEffect(() => { load(); }, [load]);

  const act = async (id, request, message) => {
    setBusyId(id);
    try {
      await request();
      if (message) notify(message);
      await load();
    } catch (actionError) {
      if (actionError.status !== 401) notify(actionError.message, "error");
    } finally {
      setBusyId(null);
    }
  };

  const toggleRead = (message) => act(message.id, () => api(`/api/admin/messages/${message.id}`, {
    method: "PATCH", body: JSON.stringify({ read: !message.read })
  }));

  const remove = (message) => {
    if (!window.confirm(`Hapus pesan dari ${message.name}? Tindakan ini tidak bisa dibatalkan.`)) return;
    act(message.id, () => api(`/api/admin/messages/${message.id}`, { method: "DELETE" }), "Pesan dihapus.");
  };

  const markAll = () => act("all", () => api("/api/admin/messages/mark-all-read", { method: "POST" }), "Semua pesan ditandai sudah dibaca.");

  const replyLink = (message) => `mailto:${message.email}?subject=${encodeURIComponent("Re: Pesan dari website")}`;

  return (
    <div className="stack">
      <div className="toolbar">
        <div className="segmented" role="group" aria-label="Saring pesan">
          {FILTERS.map(([value, label]) => (
            <button key={value} type="button" className={status === value ? "active" : ""} aria-pressed={status === value} onClick={() => { setStatus(value); setPage(1); }}>
              {label}
              {data && value === "all" && <span className="segment-count">{data.counts.all}</span>}
              {data && value === "unread" && <span className="segment-count">{data.counts.unread}</span>}
            </button>
          ))}
        </div>
        <label className="search">
          <span className="visually-hidden">Cari pesan</span>
          <input type="search" placeholder="Cari nama, email, atau isi pesan" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        {data?.counts.unread > 0 && <button className="btn btn-secondary" type="button" onClick={markAll} disabled={busyId !== null}>Tandai semua dibaca</button>}
      </div>

      {error && <p className="alert alert-error" role="alert">{error}</p>}
      {!data && !error && <p className="muted">Memuat pesan...</p>}

      {data && data.messages.length === 0 && (
        <div className="card empty">
          <h2 className="card-title">{query ? "Tidak ada pesan yang cocok" : status === "unread" ? "Tidak ada pesan belum dibaca" : "Belum ada pesan"}</h2>
          <p className="muted">{query ? "Coba kata kunci lain." : "Pesan dari formulir kontak di website akan muncul di sini."}</p>
        </div>
      )}

      {data && data.messages.length > 0 && (
        <ul className="message-list">
          {data.messages.map((message) => (
            <li className={`card message ${message.read ? "" : "is-unread"}`} key={message.id}>
              <div className="message-head">
                <div>
                  <h2 className="item-title">{message.name}</h2>
                  <a className="message-email" href={`mailto:${message.email}`}>{message.email}</a>
                </div>
                <div className="message-meta">
                  {!message.read && <span className="tag">Belum dibaca</span>}
                  <time dateTime={message.createdAt}>{formatDateTime(message.createdAt)}</time>
                </div>
              </div>
              <p className="message-body">{message.message}</p>
              <div className="item-actions">
                <a className="btn btn-primary btn-small" href={replyLink(message)}>Balas lewat email</a>
                <button className="btn btn-secondary btn-small" type="button" onClick={() => toggleRead(message)} disabled={busyId !== null}>
                  {message.read ? "Tandai belum dibaca" : "Tandai sudah dibaca"}
                </button>
                <button className="btn btn-danger btn-small" type="button" onClick={() => remove(message)} disabled={busyId !== null}>Hapus</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {data && data.pageCount > 1 && (
        <nav className="pagination" aria-label="Halaman pesan">
          <button className="btn btn-secondary btn-small" type="button" onClick={() => setPage(page - 1)} disabled={page <= 1}>Sebelumnya</button>
          <span className="muted small">Halaman {data.page} dari {data.pageCount} · {data.total} pesan</span>
          <button className="btn btn-secondary btn-small" type="button" onClick={() => setPage(page + 1)} disabled={page >= data.pageCount}>Berikutnya</button>
        </nav>
      )}
    </div>
  );
}

export default MessagesView;
