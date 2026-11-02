-- Lakukan setelah 001_accounts.sql. Tidak mengubah tabel milik modul transaksi.
CREATE SCHEMA IF NOT EXISTS audit;

CREATE TABLE IF NOT EXISTS audit.audit_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id BIGINT REFERENCES public.users(id) ON DELETE SET NULL,
  action VARCHAR(60) NOT NULL,
  object_type VARCHAR(40) NOT NULL,
  object_id VARCHAR(80),
  result VARCHAR(20) NOT NULL CHECK (result IN ('SUCCESS', 'DENIED', 'FAILED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_events_created_at
  ON audit.audit_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_events_actor
  ON audit.audit_events (actor_id, created_at DESC);

-- Email login case-insensitive harus unik juga di sisi database.
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower
  ON public.users (LOWER(email));

-- Hardening lanjutan (DB role terpisah, dijalankan operator):
-- REVOKE ALL ON audit.audit_events FROM PUBLIC;
-- GRANT USAGE ON SCHEMA audit TO kasir_runtime;
-- GRANT INSERT ON audit.audit_events TO kasir_runtime;
-- GRANT USAGE ON SEQUENCE audit.audit_events_id_seq TO kasir_runtime;
-- Jangan memberi UPDATE/DELETE/SELECT untuk audit ke kasir_runtime.
