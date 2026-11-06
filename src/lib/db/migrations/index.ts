/**
 * Migration Registry and Runner.
 *
 * Migration policy:
 * - Forward-only: never edit a committed migration
 * - Add new migrations for schema changes
 * - Rolling back is not supported
 * - App refuses to open if database version > known migrations
 */

import { INITIAL_SCHEMA_SQL } from "../schema";
import type { SqlDriver } from "../driver";
import { MigrationError } from "../driver";

export interface Migration {
  id: number;
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    id: 1,
    name: "001_initial_schema",
    sql: INITIAL_SCHEMA_SQL,
  },
  {
    id: 2,
    name: "002_add_vaccine_area_flags",
    sql: `
-- Add malaria_vaccine_area column if it doesn't exist
-- SQLite doesn't support IF NOT EXISTS for ALTER TABLE, so we check first
-- This is handled in the migration runner by checking column existence
ALTER TABLE children ADD COLUMN malaria_vaccine_area TEXT NOT NULL DEFAULT 'unknown' CHECK(malaria_vaccine_area IN ('yes', 'no', 'unknown'));
ALTER TABLE children ADD COLUMN yellow_fever_area TEXT NOT NULL DEFAULT 'unknown' CHECK(yellow_fever_area IN ('yes', 'no', 'unknown'));
    `.trim(),
  },
  {
    id: 3,
    name: "003_schema_migrations",
    sql: `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_schema_migrations_version ON schema_migrations(version);
    `.trim(),
  },
  {
    id: 4,
    name: "004_add_immunizations_unique_constraint",
    sql: `
-- Add UNIQUE constraint to immunizations table to prevent duplicate doses
-- SQLite doesn't support adding UNIQUE constraints to existing tables directly
-- We need to recreate the table with the constraint, preserving existing data
CREATE TABLE IF NOT EXISTS immunizations_new (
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

-- Copy existing data
INSERT INTO immunizations_new SELECT * FROM immunizations;

-- Drop old table and rename new one
DROP TABLE immunizations;
ALTER TABLE immunizations_new RENAME TO immunizations;

-- Recreate index
CREATE INDEX IF NOT EXISTS idx_immunizations_child ON immunizations(child_id, vaccine_code, dose_number);
    `.trim(),
  },
  {
    id: 5,
    name: "005_development_milestones",
    sql: `
CREATE TABLE IF NOT EXISTS milestone_observations (
  id TEXT PRIMARY KEY NOT NULL,
  child_id TEXT NOT NULL,
  milestone_code TEXT NOT NULL,
  answer TEXT NOT NULL CHECK(answer IN ('yes', 'not_yet', 'not_sure')),
  observed_date TEXT,
  note TEXT CHECK(note IS NULL OR length(note) <= 280),
  updated_at TEXT NOT NULL,
  FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE CASCADE,
  UNIQUE(child_id, milestone_code)
);

CREATE INDEX IF NOT EXISTS idx_milestone_observations_child
  ON milestone_observations(child_id, milestone_code);

CREATE TABLE IF NOT EXISTS milestone_checkpoints (
  child_id TEXT NOT NULL,
  checkpoint_months INTEGER NOT NULL
    CHECK(checkpoint_months IN (2, 4, 6, 9, 12, 15, 18, 24, 30, 36, 48, 60)),
  lost_skill INTEGER NOT NULL CHECK(lost_skill IN (0, 1)),
  updated_at TEXT NOT NULL,
  FOREIGN KEY (child_id) REFERENCES children(id) ON DELETE CASCADE,
  PRIMARY KEY(child_id, checkpoint_months)
);
    `.trim(),
  },
];

/**
 * Runs pending migrations against the database.
 *
 * Policy:
 * - Each migration runs in its own transaction
 * - Failed migration rolls back completely
 * - Second run is idempotent (no-op if already applied)
 * - Refuses to open if database version > known migrations (app downgrade)
 *
 * @param driver - SqlDriver implementation
 * @param knownVersion - The highest migration ID the app knows about
 * @throws MigrationError if migration fails or version mismatch
 */
export async function runMigrations(driver: SqlDriver, knownVersion: number): Promise<void> {
  const knownVersionNumber = knownVersion || MIGRATIONS[MIGRATIONS.length - 1].id;

  // Ensure schema_migrations table exists first (bootstrap)
  // This table is created by migration 003, but we need it to track migrations
  // So we create it unconditionally if it doesn't exist
  await driver.execute(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  // Get current database version
  const currentVersion = await getCurrentVersion(driver);

  // Check for app downgrade (database newer than app)
  if (currentVersion > knownVersionNumber) {
    throw new MigrationError(
      `Database version ${currentVersion} is newer than app version ${knownVersionNumber}. App downgrade not supported.`
    );
  }

  // Run pending migrations
  for (const migration of MIGRATIONS) {
    if (migration.id <= currentVersion) {
      // Already applied, skip
      continue;
    }

    if (migration.id > knownVersionNumber) {
      // This migration is newer than what the app knows about
      // This shouldn't happen if MIGRATIONS array is correct
      continue;
    }

    // For migration 002, check if columns already exist (SQLite doesn't support IF NOT EXISTS for ALTER TABLE)
    let shouldSkip = false;
    if (migration.id === 2) {
      const columns = await driver.query("PRAGMA table_info(children)");
      const columnNames = columns.values.map((row) => row[1]);
      if (columnNames.includes("malaria_vaccine_area") && columnNames.includes("yellow_fever_area")) {
        // Columns already exist, skip this migration but record it as applied
        shouldSkip = true;
      }
    }

    // For migration 004, check if UNIQUE constraint already exists
    if (migration.id === 4) {
      try {
        // Try to find the auto-generated UNIQUE constraint index
        const indexes = await driver.query("PRAGMA index_list(immunizations)");
        const hasUniqueIndex = indexes.values.some((row: unknown[]) => {
          const indexName = String(row[1] ?? "");
          return indexName === "sqlite_autoindex_immunizations_1" || indexName.includes("unique");
        });
        if (hasUniqueIndex) {
          // UNIQUE constraint already exists, skip this migration but record it as applied
          shouldSkip = true;
        }
      } catch (_error) {
        // Table might not exist yet, continue with migration
      }
    }

    if (shouldSkip) {
      // Record migration as applied even though we skipped it
      const now = new Date().toISOString();
      await driver.run(
        "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
        [migration.id, migration.name, now]
      );
      continue;
    }

    // Run migration in a transaction
    await driver.beginTransaction();
    try {
      await driver.execute(migration.sql);

      // Record migration
      const now = new Date().toISOString();
      await driver.run(
        "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
        [migration.id, migration.name, now]
      );

      await driver.commitTransaction();
    } catch (error) {
      await driver.rollbackTransaction();
      throw new MigrationError(
        `Migration ${migration.id} (${migration.name}) failed: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }
}

/**
 * Gets the current schema version from the database.
 * Returns 0 if no migrations have been applied.
 */
async function getCurrentVersion(driver: SqlDriver): Promise<number> {
  try {
    const result = await driver.query("SELECT MAX(version) as max_version FROM schema_migrations");
    if (result.values.length === 0 || result.values[0][0] === null) {
      return 0;
    }
    return result.values[0][0] as number;
  } catch (_error) {
    // Table might not exist yet (first run)
    return 0;
  }
}
