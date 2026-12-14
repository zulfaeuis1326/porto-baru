// Skema PostgreSQL. Aman dijalankan berulang. Row Level Security diaktifkan tanpa policy agar tabel
// tidak bisa dibaca lewat Data API Supabase (kunci anon); server terhubung sebagai pemilik tabel.
export const SCHEMA = `
  CREATE TABLE IF NOT EXISTS portfolio_state (
    id smallint PRIMARY KEY CHECK (id = 1),
    content jsonb NOT NULL,
    auth jsonb NOT NULL DEFAULT '{}'::jsonb,
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS portfolio_messages (
    id char(24) PRIMARY KEY,
    name varchar(100) NOT NULL,
    email varchar(254) NOT NULL,
    message text NOT NULL,
    is_read boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL
  );
  CREATE INDEX IF NOT EXISTS portfolio_messages_created_idx ON portfolio_messages (created_at DESC);
  CREATE TABLE IF NOT EXISTS portfolio_visits (
    day date PRIMARY KEY,
    visits integer NOT NULL CHECK (visits >= 0)
  );
  CREATE TABLE IF NOT EXISTS portfolio_audit_log (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    at timestamptz NOT NULL,
    type varchar(40) NOT NULL,
    details jsonb NOT NULL DEFAULT '{}'::jsonb
  );
  CREATE TABLE IF NOT EXISTS portfolio_sessions (
    id char(64) PRIMARY KEY,
    created_at timestamptz NOT NULL,
    last_seen timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    user_agent varchar(200) NOT NULL DEFAULT '',
    ip varchar(64) NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS portfolio_rate_limits (
    key text PRIMARY KEY,
    count integer NOT NULL,
    reset_at timestamptz NOT NULL
  );
  ALTER TABLE portfolio_state ADD COLUMN IF NOT EXISTS library jsonb NOT NULL DEFAULT '{}'::jsonb;
  CREATE TABLE IF NOT EXISTS portfolio_counters (
    key text PRIMARY KEY,
    value integer NOT NULL CHECK (value >= 0)
  );
  ALTER TABLE portfolio_counters ENABLE ROW LEVEL SECURITY;
  CREATE TABLE IF NOT EXISTS portfolio_media (
    id char(24) PRIMARY KEY,
    mime varchar(20) NOT NULL,
    data bytea NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  ALTER TABLE portfolio_media ENABLE ROW LEVEL SECURITY;
  ALTER TABLE portfolio_state ENABLE ROW LEVEL SECURITY;
  ALTER TABLE portfolio_messages ENABLE ROW LEVEL SECURITY;
  ALTER TABLE portfolio_visits ENABLE ROW LEVEL SECURITY;
  ALTER TABLE portfolio_audit_log ENABLE ROW LEVEL SECURITY;
  ALTER TABLE portfolio_sessions ENABLE ROW LEVEL SECURITY;
  ALTER TABLE portfolio_rate_limits ENABLE ROW LEVEL SECURITY;
`;
