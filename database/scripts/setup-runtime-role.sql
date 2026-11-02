
-- Konfigurasi role PostgreSQL untuk backend.
-- Jalankan sebagai administrator database.
-- Password role diatur secara terpisah, bukan di file ini.

SELECT 'CREATE ROLE kasir_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION'
WHERE NOT EXISTS (
    SELECT 1 FROM pg_roles WHERE rolname = 'kasir_runtime'
)
\gexec

ALTER ROLE kasir_runtime WITH
    LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;

GRANT CONNECT ON DATABASE kasir_app TO kasir_runtime;
GRANT USAGE ON SCHEMA public, audit TO kasir_runtime;

-- Akses untuk data operasional aplikasi
GRANT SELECT, INSERT, UPDATE, DELETE
ON ALL TABLES IN SCHEMA public TO kasir_runtime;

GRANT USAGE, SELECT
ON ALL SEQUENCES IN SCHEMA public TO kasir_runtime;

-- Audit: boleh membaca dan menambah, tidak boleh mengubah/menghapus
REVOKE ALL PRIVILEGES
ON ALL TABLES IN SCHEMA audit FROM kasir_runtime;

REVOKE ALL PRIVILEGES
ON ALL SEQUENCES IN SCHEMA audit FROM kasir_runtime;

GRANT SELECT, INSERT
ON ALL TABLES IN SCHEMA audit TO kasir_runtime;

GRANT USAGE
ON ALL SEQUENCES IN SCHEMA audit TO kasir_runtime;

-- Izin default untuk tabel baru hasil migrasi
ALTER DEFAULT PRIVILEGES FOR ROLE kasir_user
IN SCHEMA public
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO kasir_runtime;

ALTER DEFAULT PRIVILEGES FOR ROLE kasir_user
IN SCHEMA public
GRANT USAGE, SELECT ON SEQUENCES TO kasir_runtime;

ALTER DEFAULT PRIVILEGES FOR ROLE kasir_user
IN SCHEMA audit
GRANT SELECT, INSERT ON TABLES TO kasir_runtime;

ALTER DEFAULT PRIVILEGES FOR ROLE kasir_user
IN SCHEMA audit
GRANT USAGE ON SEQUENCES TO kasir_runtime;
