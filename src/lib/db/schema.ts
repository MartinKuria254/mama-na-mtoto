/**
 * Database Schema and Data Models for Mama na Mtoto.
 *
 * Implements the offline-first SQLite database schema.
 * All primary keys use UUID strings (RFC 4122 v4) to enable conflict-free local creation.
 *
 * CRITICAL ARCHITECTURAL CONSTRAINTS:
 * 1. Administered records only in `immunizations`: Derived vaccine status and scheduled
 *    dates are NEVER stored in SQLite; they are computed at read-time.
 * 2. `indicator_results` uses a flexible long-format with `reference_version` tracking
 *    which growth standard version was used at calculation time.
 * 3. `length_measured_lying` tracks whether length/height was measured recumbent or standing,
 *    which determines the 0.7 cm WHO HAZ adjustment.
 */

export interface Child {
  id: string; // UUID
  first_name: string;
  last_name: string;
  sex: "male" | "female";
  date_of_birth: string; // ISO date YYYY-MM-DD
  gestational_age_weeks: number; // e.g., 40.0 for full term
  birth_weight_kg: number; // e.g., 3.2
  birth_length_cm?: number | null;
  birth_head_circumference_cm?: number | null;
  malaria_vaccine_area: "yes" | "no" | "unknown"; // For malaria vaccine applicability
  yellow_fever_area: "yes" | "no" | "unknown"; // For yellow fever vaccine applicability
  created_at: string; // ISO timestamp
  updated_at: string; // ISO timestamp
}

export interface Visit {
  id: string; // UUID
  child_id: string; // Foreign key -> children.id
  visit_date: string; // ISO date YYYY-MM-DD
  age_in_days: number;
  weight_kg?: number | null;
  length_height_cm?: number | null;
  length_measured_lying: boolean; // true = recumbent, false = standing
  head_circumference_cm?: number | null;
  muac_cm?: number | null;
  bilateral_oedema: boolean;
  clinical_notes?: string | null;
  created_at: string; // ISO timestamp
}

export interface IndicatorResult {
  id: string; // UUID
  visit_id: string; // Foreign key -> visits.id
  child_id: string; // Foreign key -> children.id
  indicator: "wfa" | "haz" | "whz" | "hcz" | "muac";
  z_score?: number | null; // null for MUAC which uses fixed clinical cutoffs
  classification: string;
  reference_version: string; // e.g., '2006.1'
  calculated_at: string; // ISO timestamp
}

export interface Immunization {
  id: string; // UUID
  child_id: string; // Foreign key -> children.id
  vaccine_code: string; // e.g., 'BCG', 'PENTA_1'
  dose_number: number;
  date_administered: string; // ISO date YYYY-MM-DD
  batch_number?: string | null;
  facility_name?: string | null;
  notes?: string | null;
  created_at: string; // ISO timestamp
}

export interface Reminder {
  id: string; // UUID
  child_id: string; // Foreign key -> children.id
  reminder_type: "clinic_visit" | "immunization" | "growth_monitoring";
  target_date: string; // ISO date YYYY-MM-DD
  title: string;
  description?: string | null;
  is_acknowledged: boolean;
  notification_id?: number | null; // Inexact alarm integer ID
  created_at: string; // ISO timestamp
}

export type MilestoneAnswer = "yes" | "not_yet" | "not_sure";

export type DevelopmentArea = "SOC" | "LAN" | "COG" | "MOV";

export interface MilestoneObservation {
  id: string;
  child_id: string;
  milestone_code: string;
  answer: MilestoneAnswer;
  observed_date: string | null;
  note: string | null;
  updated_at: string;
}

export interface MilestoneCheckpointFlag {
  child_id: string;
  checkpoint_months: number;
  lost_skill: boolean;
  updated_at: string;
}

export interface Setting {
  key: string; // Primary key
  value: string; // JSON encoded or string value
  updated_at: string; // ISO timestamp
}

export const INITIAL_SCHEMA_SQL = `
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
  FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE CASCADE,
  UNIQUE(child_id, vaccine_code, dose_number)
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
`;
