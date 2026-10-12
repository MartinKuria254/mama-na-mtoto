import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { NodeSqliteDriver } from "@/lib/db/driver-node";
import { ConstraintError } from "@/lib/db/driver";

describe("NodeSqliteDriver", () => {
  let driver: NodeSqliteDriver;

  beforeEach(() => {
    driver = new NodeSqliteDriver(":memory:");
  });

  afterEach(async () => {
    await driver.close();
  });

  it("opens and closes the database", async () => {
    await driver.open();
    await driver.close();
    // Should not throw
  });

  it("enables foreign keys on open", async () => {
    await driver.open();
    const result = await driver.query("PRAGMA foreign_keys");
    expect(result.values[0][0]).toBe(1);
  });

  it("executes DDL statements", async () => {
    await driver.open();
    await driver.execute(`
      CREATE TABLE test_table (
        id TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `);
    // Table should exist
    const tables = await driver.query(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='test_table'"
    );
    expect(tables.values.length).toBe(1);
  });

  it("executes parameterized INSERT", async () => {
    await driver.open();
    await driver.execute(`
      CREATE TABLE test_table (
        id TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `);

    const result = await driver.run("INSERT INTO test_table (id, value) VALUES (?, ?)", [
      "test-id",
      "test-value",
    ]);

    expect(result.changes).toBe(1);
    expect(result.lastId).toBeGreaterThanOrEqual(0);
  });

  it("executes parameterized SELECT", async () => {
    await driver.open();
    await driver.execute(`
      CREATE TABLE test_table (
        id TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `);
    await driver.run("INSERT INTO test_table (id, value) VALUES (?, ?)", ["test-id", "test-value"]);

    const result = await driver.query("SELECT id, value FROM test_table WHERE id = ?", ["test-id"]);

    expect(result.values.length).toBe(1);
    expect(result.values[0][0]).toBe("test-id");
    expect(result.values[0][1]).toBe("test-value");
    expect(result.columns).toEqual(["id", "value"]);
  });

  it("handles transactions with commit", async () => {
    await driver.open();
    await driver.execute(`
      CREATE TABLE test_table (
        id TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `);

    await driver.beginTransaction();
    await driver.run("INSERT INTO test_table (id, value) VALUES (?, ?)", ["id1", "value1"]);
    await driver.run("INSERT INTO test_table (id, value) VALUES (?, ?)", ["id2", "value2"]);
    await driver.commitTransaction();

    const result = await driver.query("SELECT COUNT(*) as count FROM test_table");
    expect(result.values[0][0]).toBe(2);
  });

  it("handles transactions with rollback", async () => {
    await driver.open();
    await driver.execute(`
      CREATE TABLE test_table (
        id TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `);

    await driver.beginTransaction();
    await driver.run("INSERT INTO test_table (id, value) VALUES (?, ?)", ["id1", "value1"]);
    await driver.rollbackTransaction();

    const result = await driver.query("SELECT COUNT(*) as count FROM test_table");
    expect(result.values[0][0]).toBe(0);
  });

  it("reports transaction active state", async () => {
    await driver.open();

    expect(await driver.isTransactionActive()).toBe(false);

    await driver.beginTransaction();
    expect(await driver.isTransactionActive()).toBe(true);

    await driver.commitTransaction();
    expect(await driver.isTransactionActive()).toBe(false);
  });

  it("throws ConstraintError on duplicate primary key", async () => {
    await driver.open();
    await driver.execute(`
      CREATE TABLE test_table (
        id TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `);

    await driver.run("INSERT INTO test_table (id, value) VALUES (?, ?)", ["id1", "value1"]);

    await expect(
      driver.run("INSERT INTO test_table (id, value) VALUES (?, ?)", ["id1", "value2"])
    ).rejects.toThrow(ConstraintError);
  });

  it("throws DbError when executing on closed database", async () => {
    // Don't open the database
    await expect(driver.execute("SELECT 1")).rejects.toThrow("Database not open");
  });
});
