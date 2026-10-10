-- 002_add_vaccine_area_flags.sql
-- Mama na Mtoto: Add malaria and yellow fever vaccine area flags to children table
-- Both flags default to 'unknown' ('yes' | 'no' | 'unknown')

ALTER TABLE children ADD COLUMN malaria_vaccine_area TEXT DEFAULT 'unknown' CHECK(malaria_vaccine_area IN ('yes', 'no', 'unknown'));
ALTER TABLE children ADD COLUMN yellow_fever_area TEXT DEFAULT 'unknown' CHECK(yellow_fever_area IN ('yes', 'no', 'unknown'));
