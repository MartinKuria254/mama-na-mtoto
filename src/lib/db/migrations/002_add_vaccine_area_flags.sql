-- 002_add_vaccine_area_flags.sql
-- Mama na Mtoto: Add malaria and yellow fever vaccine area flags to children table
-- Both flags default to 'unknown' ('yes' | 'no' | 'unknown')
-- Note: SQLite doesn't support IF NOT EXISTS for ALTER TABLE ADD COLUMN
-- This migration assumes the columns don't exist yet (fresh install from migration 001)

ALTER TABLE children ADD COLUMN malaria_vaccine_area TEXT NOT NULL DEFAULT 'unknown' CHECK(malaria_vaccine_area IN ('yes', 'no', 'unknown'));
ALTER TABLE children ADD COLUMN yellow_fever_area TEXT NOT NULL DEFAULT 'unknown' CHECK(yellow_fever_area IN ('yes', 'no', 'unknown'));
