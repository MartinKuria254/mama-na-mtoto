import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { NodeSqliteDriver } from "@/lib/db/driver-node";
import { runMigrations, MIGRATIONS } from "@/lib/db/migrations";
import { MigrationError } from "@/lib/db/driver";

describe("Migration Runner", () => {
  let driver: NodeSqliteDriver;

  beforeEach(async () => {
    driver = new NodeSqliteDriver(":memory:");
    await driver.open();
  });

  afterEach(async () => {
    await driver.close();
  });

  it("applies all migrations on fresh database", async () => {
    await runMigrations(driver, MIGRATIONS[MIGRATIONS.length - 1].id);

    // Check that all tables exist
    const tables = await driver.query(
      "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
    );
    const tableNames = tables.values.map((row) => row[0]);

    expect(tableNames).toContain("children");
    expect(tableNames).toContain("visits");
    expect(tableNames).toContain("indicator_results");
    expect(tableNames).toContain("immunizations");
    expect(tableNames).toContain("reminders");
    expect(tableNames).toContain("settings");
    expect(tableNames).toContain("schema_migrations");
    expect(tableNames).toContain("milestone_observations");
    expect(tableNames).toContain("milestone_checkpoints");
  });

  it("records applied migrations in schema_migrations table", async () => {
    await runMigrations(driver, MIGRATIONS[MIGRATIONS.length - 1].id);

    const result = await driver.query("SELECT version, name FROM schema_migrations ORDER BY version");

    expect(result.values.length).toBe(5);
    expect(result.values[0]).toEqual([1, "001_initial_schema"]);
    expect(result.values[1]).toEqual([2, "002_add_vaccine_area_flags"]);
    expect(result.values[2]).toEqual([3, "003_schema_migrations"]);
    expect(result.values[3]).toEqual([4, "004_add_immunizations_unique_constraint"]);
    expect(result.values[4]).toEqual([5, "005_development_milestones"]);
  });

  it("is idempotent - second run is no-op", async () => {
    await runMigrations(driver, MIGRATIONS[MIGRATIONS.length - 1].id);

    const firstResult = await driver.query("SELECT COUNT(*) as count FROM schema_migrations");
    const firstCount = firstResult.values[0][0];

    await runMigrations(driver, MIGRATIONS[MIGRATIONS.length - 1].id);

    const secondResult = await driver.query("SELECT COUNT(*) as count FROM schema_migrations");
    const secondCount = secondResult.values[0][0];

    expect(firstCount).toBe(secondCount);
  });

  it("refuses to open if database version is newer than app", async () => {
    // Manually insert a newer migration version to simulate database newer than app
    await driver.execute("CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, name TEXT, applied_at TEXT)");
    await driver.run("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)", [
      999,
      "future_migration",
      new Date().toISOString(),
    ]);

    await expect(runMigrations(driver, 4)).rejects.toThrow(MigrationError);
    await expect(runMigrations(driver, 4)).rejects.toThrow("Database version 999 is newer than app version 4");
  });

  it("rolls back failed migration completely", async () => {
    // Create a migration that will fail
    const badMigrations = [
      {
        id: 6,
        name: "006_bad_migration",
        sql: "CREATE TABLE bad_table (id INTEGER PRIMARY KEY); INSERT INTO nonexistent_table VALUES (1);",
      },
    ];

    // Temporarily add bad migration
    MIGRATIONS.push(badMigrations[0]);

    try {
      await expect(runMigrations(driver, 6)).rejects.toThrow(MigrationError);

      // Check that the bad table was not created (transaction rolled back)
      const tables = await driver.query(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='bad_table'"
      );
      expect(tables.values.length).toBe(0);

      // Check that schema_migrations was not updated for the failed migration
      const result = await driver.query("SELECT MAX(version) as max_version FROM schema_migrations");
      expect(result.values[0][0]).toBeLessThan(6);
    } finally {
      // Remove bad migration
      MIGRATIONS.pop();
    }
  });

  it("only runs migrations up to known version", async () => {
    // Run with known version 2 (skip migration 3)
    await runMigrations(driver, 2);

    const result = await driver.query("SELECT MAX(version) as max_version FROM schema_migrations");
    expect(result.values[0][0]).toBe(2);

    // schema_migrations table exists (created in bootstrap) but migration 3 was not applied
    // Check that the vaccine area flags exist (migration 2 was applied)
    const columns = await driver.query("PRAGMA table_info(children)");
    const columnNames = columns.values.map((row) => row[1]);
    expect(columnNames).toContain("malaria_vaccine_area");
    expect(columnNames).toContain("yellow_fever_area");
  });

  it("migrates from v1 to latest preserving data and adding defaults", async () => {
    // Create database at migration 1 (initial schema - all tables)
    // We need to create the full initial schema from migration 1
    await driver.execute(`
      CREATE TABLE children (
        id TEXT PRIMARY KEY,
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

      CREATE TABLE visits (
        id TEXT PRIMARY KEY,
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

      CREATE TABLE indicator_results (
        id TEXT PRIMARY KEY,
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

      CREATE TABLE immunizations (
        id TEXT PRIMARY KEY,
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

      CREATE TABLE reminders (
        id TEXT PRIMARY KEY,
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

      CREATE TABLE settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    // Insert a child without area flags
    await driver.run(
      "INSERT INTO children (id, first_name, last_name, sex, date_of_birth, gestational_age_weeks, birth_weight_kg, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      ["synthetic-child-001", "SYNTHETIC", "FIXTURE", "female", "2000-01-01", 40, 3.0, new Date().toISOString(), new Date().toISOString()]
    );

    // Manually record migration 1 as applied
    await driver.execute("CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, name TEXT, applied_at TEXT)");
    await driver.run("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)", [
      1,
      "001_initial_schema",
      new Date().toISOString(),
    ]);

    // Run migrations to latest
    await runMigrations(driver, MIGRATIONS[MIGRATIONS.length - 1].id);

    // Check that child still exists
    const child = await driver.query("SELECT * FROM children WHERE id = ?", ["synthetic-child-001"]);
    expect(child.values.length).toBe(1);

    // Check that area flags were added with default 'unknown'
    const colMap = new Map(child.columns.map((col, idx) => [col, child.values[0][idx]]));
    expect(colMap.get("malaria_vaccine_area")).toBe("unknown");
    expect(colMap.get("yellow_fever_area")).toBe("unknown");

    // Check that UNIQUE constraint was added to immunizations
    const indexes = await driver.query("PRAGMA index_list(immunizations)");
    const hasUnique = indexes.values.some(
      (row: unknown[]) =>
        String(row[1] ?? "").includes("unique") || row[1] === "sqlite_autoindex_immunizations_1"
    );
    expect(hasUnique).toBe(true);
  });
});
