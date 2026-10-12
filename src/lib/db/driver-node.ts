/**
 * Node.js Test Driver for SQLite
 *
 * Uses the built-in `node:sqlite` module (available in Node 22.5.0+).
 * This driver is for CI/testing only - it provides the same SqlDriver interface
 * as the Capacitor native driver but runs entirely in Node without a device.
 *
 * Since node:sqlite is synchronous, we wrap it in Promises to match the async interface.
 */

import { DatabaseSync } from "node:sqlite";
import type { SqlDriver, QueryResult, ExecuteResult } from "./driver";
import { DbError, DbOpenError, ConstraintError } from "./driver";

/**
 * NodeSqliteDriver implements SqlDriver using node:sqlite (Node 22.5.0+).
 *
 * This driver is synchronous internally but exposes an async interface
 * to match the Capacitor plugin signature.
 */
export class NodeSqliteDriver implements SqlDriver {
  private db: DatabaseSync | null = null;
  private transactionActive = false;
  private path: string;

  constructor(path: string = ":memory:") {
    this.path = path;
  }

  async open(): Promise<void> {
    try {
      // Open database with foreign key constraints enabled
      this.db = new DatabaseSync(this.path, {
        enableForeignKeyConstraints: true,
      });

      // Double-check foreign keys are enabled (defensive)
      this.db!.exec("PRAGMA foreign_keys = ON;");
    } catch (error) {
      throw new DbOpenError(
        `Failed to open database: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  async close(): Promise<void> {
    if (this.db) {
      this.db.close();
      this.db = null;
      this.transactionActive = false;
    }
  }

  async execute(sql: string): Promise<ExecuteResult> {
    if (!this.db) {
      throw new DbError("Database not open");
    }

    try {
      this.db.exec(sql);
      return { changes: 0, lastId: 0 };
    } catch (error) {
      throw this.mapError(error);
    }
  }

  async run(sql: string, params: unknown[] = []): Promise<ExecuteResult> {
    if (!this.db) {
      throw new DbError("Database not open");
    }

    try {
      const stmt = this.db.prepare(sql);
      const result = (stmt.run as (...args: unknown[]) => { changes: number | bigint; lastInsertRowid: number | bigint })(...params);
      return {
        changes: typeof result.changes === "bigint" ? Number(result.changes) : result.changes,
        lastId: typeof result.lastInsertRowid === "bigint" ? Number(result.lastInsertRowid) : result.lastInsertRowid,
      };
    } catch (error) {
      throw this.mapError(error);
    }
  }

  async query(sql: string, params: unknown[] = []): Promise<QueryResult> {
    if (!this.db) {
      throw new DbError("Database not open");
    }

    try {
      const stmt = this.db.prepare(sql);
      const rows = (stmt.all as (...args: unknown[]) => Record<string, unknown>[])(...params);

      // node:sqlite returns array of objects, convert to array of arrays
      // Extract column names from the first row if available
      if (!rows || rows.length === 0) {
        // For empty results, we can't determine columns from rows
        // Return empty result
        return { values: [], columns: [] };
      }

      const columns = Object.keys(rows[0]);
      const values = rows.map((row) => columns.map((col) => row[col]));

      return { values, columns };
    } catch (error) {
      throw this.mapError(error);
    }
  }

  async beginTransaction(): Promise<void> {
    if (!this.db) {
      throw new DbError("Database not open");
    }
    if (this.transactionActive) {
      throw new DbError("Transaction already active");
    }

    this.db.exec("BEGIN TRANSACTION");
    this.transactionActive = true;
  }

  async commitTransaction(): Promise<void> {
    if (!this.db) {
      throw new DbError("Database not open");
    }
    if (!this.transactionActive) {
      throw new DbError("No transaction active");
    }

    this.db.exec("COMMIT");
    this.transactionActive = false;
  }

  async rollbackTransaction(): Promise<void> {
    if (!this.db) {
      throw new DbError("Database not open");
    }
    if (!this.transactionActive) {
      // No-op if no transaction is active
      return;
    }

    this.db.exec("ROLLBACK");
    this.transactionActive = false;
  }

  async isTransactionActive(): Promise<boolean> {
    return this.transactionActive;
  }

  /**
   * Maps SQLite errors to typed DbError subclasses.
   * Never includes personal data in error messages.
   */
  private mapError(error: unknown): DbError {
    const message = error instanceof Error ? error.message : String(error);

    // Check for constraint violations
    if (message.includes("UNIQUE constraint") || message.includes("PRIMARY KEY")) {
      return new ConstraintError("Constraint violation: duplicate or missing key");
    }
    if (message.includes("FOREIGN KEY constraint")) {
      return new ConstraintError("Constraint violation: foreign key");
    }
    if (message.includes("NOT NULL constraint")) {
      return new ConstraintError("Constraint violation: required field missing");
    }
    if (message.includes("CHECK constraint")) {
      return new ConstraintError("Constraint violation: check constraint failed");
    }

    // Generic database error
    return new DbError(`Database error: ${message}`);
  }
}
