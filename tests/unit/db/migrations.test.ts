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
  });

  it("records applied migrations in schema_migrations table", async () => {
    await runMigrations(driver, MIGRATIONS[MIGRATIONS.length - 1].id);

    const result = await driver.query("SELECT version, name FROM schema_migrations ORDER BY version");

    expect(result.values.length).toBe(3);
    expect(result.values[0]).toEqual([1, "001_initial_schema"]);
    expect(result.values[1]).toEqual([2, "002_add_vaccine_area_flags"]);
    expect(result.values[2]).toEqual([3, "003_schema_migrations"]);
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

    await expect(runMigrations(driver, 3)).rejects.toThrow(MigrationError);
    await expect(runMigrations(driver, 3)).rejects.toThrow("Database version 999 is newer than app version 3");
  });

  it("rolls back failed migration completely", async () => {
    // Create a migration that will fail
    const badMigrations = [
      {
        id: 4,
        name: "004_bad_migration",
        sql: "CREATE TABLE bad_table (id INTEGER PRIMARY KEY); INSERT INTO nonexistent_table VALUES (1);",
      },
    ];

    // Temporarily add bad migration
    MIGRATIONS.push(badMigrations[0]);

    try {
      await expect(runMigrations(driver, 4)).rejects.toThrow(MigrationError);

      // Check that the bad table was not created (transaction rolled back)
      const tables = await driver.query(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='bad_table'"
      );
      expect(tables.values.length).toBe(0);

      // Check that schema_migrations was not updated for the failed migration
      const result = await driver.query("SELECT MAX(version) as max_version FROM schema_migrations");
      expect(result.values[0][0]).toBeLessThan(4);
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
});
