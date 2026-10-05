-- 001_initial_schema.sql
-- Mama na Mtoto initial SQLite database schema

CREATE TABLE IF NOT EXISTS children (
  id TEXT PRIMARY KEY NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  sex TEXT NOT NULL CHECK(sex IN ('male', 'female')),
  date_of_birth TEXT NOT NULL,
  gestational_age_weeks REAL NOT NULL,
  birth_weight_kg REAL NOT NULL,
  birth_length_cm REAL,
  birth_head_circumference_cm REAL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_children_dob ON children(date_of_birth);

CREATE TABLE IF NOT EXISTS visits (
  id TEXT PRIMARY KEY NOT NULL,
  child_id TEXT NOT NULL,
  visit_date TEXT NOT NULL,
  age_in_days INTEGER NOT NULL,
  weight_kg REAL,
  length_height_cm REAL,
  length_measured_lying INTEGER NOT NULL DEFAULT 1 CHECK(length_measured_lying IN (0, 1)),
  head_circumference_cm REAL,
  muac_cm REAL,
  bilateral_oedema INTEGER NOT NULL DEFAULT 0 CHECK(bilateral_oedema IN (0, 1)),
  clinical_notes TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_visits_child_date ON visits(child_id, visit_date);

CREATE TABLE IF NOT EXISTS indicator_results (
  id TEXT PRIMARY KEY NOT NULL,
  visit_id TEXT NOT NULL,
  child_id TEXT NOT NULL,
  indicator TEXT NOT NULL CHECK(indicator IN ('wfa', 'haz', 'whz', 'hcz', 'muac')),
  z_score REAL,
  classification TEXT NOT NULL,
  reference_version TEXT NOT NULL,
  calculated_at TEXT NOT NULL,
  FOREIGN KEY (visit_id) REFERENCES visits(id) ON DELETE CASCADE,
  FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_indicator_results_child ON indicator_results(child_id, indicator);

CREATE TABLE IF NOT EXISTS immunizations (
  id TEXT PRIMARY KEY NOT NULL,
  child_id TEXT NOT NULL,
  vaccine_code TEXT NOT NULL,
  dose_number INTEGER NOT NULL,
  date_administered TEXT NOT NULL,
  batch_number TEXT,
  facility_name TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_immunizations_child ON immunizations(child_id, vaccine_code, dose_number);

CREATE TABLE IF NOT EXISTS reminders (
  id TEXT PRIMARY KEY NOT NULL,
  child_id TEXT NOT NULL,
  reminder_type TEXT NOT NULL,
  target_date TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  is_acknowledged INTEGER NOT NULL DEFAULT 0 CHECK(is_acknowledged IN (0, 1)),
  notification_id INTEGER,
  created_at TEXT NOT NULL,
  FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_reminders_target ON reminders(target_date, is_acknowledged);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
