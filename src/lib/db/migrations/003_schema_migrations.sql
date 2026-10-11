-- 003_schema_migrations.sql
-- Mama na Mtoto: Ensure schema_migrations table and index exist
-- This table tracks which migrations have been applied to enable forward-only migrations
-- Note: The table is created during migration runner bootstrap, so this migration
-- is primarily for ensuring the index exists if migrating from older versions

CREATE INDEX IF NOT EXISTS idx_schema_migrations_version ON schema_migrations(version);
