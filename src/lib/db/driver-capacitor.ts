/**
 * Capacitor SQLite Driver Implementation.
 *
 * Implements SqlDriver using @capacitor-community/sqlite plugin.
 * This driver is for native Android only and uses dynamic imports
 * to avoid breaking Next.js static export build/prerendering.
 *
 * Design decisions:
 * - Dynamic import of CapacitorSQLite plugin (client-only)
 * - Use SQLiteDBConnection wrapper from the plugin
 * - Encryption handled via plugin's built-in SQLCipher support
 * - Connection pooling: single connection per database instance
 * - Hot reload safe: idempotent open/close
 */

import type { SqlDriver, QueryResult, ExecuteResult, DbError, DbOpenError, ConstraintError } from "./driver";
import { DbError as DbErr, DbOpenError as DbOpenErr, ConstraintError as ConstraintErr } from "./driver";

/**
 * CapacitorSqliteDriver implements SqlDriver using @capacitor-community/sqlite.
 *
 * This driver must only be instantiated in a client-side context (native Android).
 * Use dynamic imports and platform checks to ensure it's not imported during build.
 */
export class CapacitorSqliteDriver implements SqlDriver {
  private connection: any = null;
  private dbName: string;
  private encrypted: boolean;
  private isNative: boolean;

  constructor(dbName: string = "mama_na_mtoto", encrypted: boolean = true) {
    this.dbName = dbName;
    this.encrypted = encrypted;
    this.isNative = false; // Will be set on first open
  }

  async open(): Promise<void> {
    // Dynamic import to avoid build-time Capacitor plugin loading
    const { Capacitor } = await import("@capacitor/core");
    const { SQLiteConnection } = await import("@capacitor-community/sqlite");

    this.isNative = Capacitor.isNativePlatform();

    if (!this.isNative) {
      throw new DbOpenError("CapacitorSqliteDriver can only be used on native platform");
    }

    // Import the CapacitorSQLite plugin
    const { CapacitorSQLite } = await import("@capacitor-community/sqlite");

    const sqlite = new SQLiteConnection(CapacitorSQLite);

    // Create or open connection
    const conn = await sqlite.createConnection(
      {
        database: this.dbName,
        version: 1, // Schema version managed by migrations
        encryption: this.encrypted,
        mode: "encryption", // Use the plugin's built-in encryption
      },
      false // readonly
    );

    // Open the connection
    await conn.open();

    // Enable foreign keys
    await conn.execute("PRAGMA foreign_keys = ON");

    this.connection = conn;
  }

  async close(): Promise<void> {
    if (this.connection) {
      await this.connection.close();
      this.connection = null;
    }
  }

  async execute(sql: string): Promise<ExecuteResult> {
    if (!this.connection) {
      throw new DbErr("Database not open");
    }

    try {
      const result = await this.connection.execute(sql);
      return { changes: result.changes?.changes || 0, lastId: result.changes?.lastId || 0 };
    } catch (error) {
      throw this.mapError(error);
    }
  }

  async run(sql: string, params: any[] = []): Promise<ExecuteResult> {
    if (!this.connection) {
      throw new DbErr("Database not open");
    }

    try {
      const result = await this.connection.run(sql, params);
      return { changes: result.changes?.changes || 0, lastId: result.changes?.lastId || 0 };
    } catch (error) {
      throw this.mapError(error);
    }
  }

  async query(sql: string, params: any[] = []): Promise<QueryResult> {
    if (!this.connection) {
      throw new DbErr("Database not open");
    }

    try {
      const result = await this.connection.query(sql, params);

      // Capacitor plugin returns values as array of objects
      if (!result.values || result.values.length === 0) {
        return { values: [], columns: [] };
      }

      const columns = Object.keys(result.values[0]);
      const values = result.values.map((row: any) => columns.map((col) => row[col]));

      return { values, columns };
    } catch (error) {
      throw this.mapError(error);
    }
  }

  async beginTransaction(): Promise<void> {
    if (!this.connection) {
      throw new DbErr("Database not open");
    }

    await this.connection.beginTransaction();
  }

  async commitTransaction(): Promise<void> {
    if (!this.connection) {
      throw new DbErr("Database not open");
    }

    await this.connection.commitTransaction();
  }

  async rollbackTransaction(): Promise<void> {
    if (!this.connection) {
      throw new DbErr("Database not open");
    }

    await this.connection.rollbackTransaction();
  }

  async isTransactionActive(): Promise<boolean> {
    if (!this.connection) {
      return false;
    }

    const result = await this.connection.isTransactionActive();
    return result.result === 1;
  }

  /**
   * Maps Capacitor plugin errors to typed DbError subclasses.
   * Never includes personal data in error messages.
   */
  private mapError(error: unknown): DbError {
    const message = error instanceof Error ? error.message : String(error);

    // Check for constraint violations
    if (message.includes("UNIQUE constraint") || message.includes("PRIMARY KEY")) {
      return new ConstraintErr("Constraint violation: duplicate or missing key");
    }
    if (message.includes("FOREIGN KEY constraint")) {
      return new ConstraintErr("Constraint violation: foreign key");
    }
    if (message.includes("NOT NULL constraint")) {
      return new ConstraintErr("Constraint violation: required field missing");
    }
    if (message.includes("CHECK constraint")) {
      return new ConstraintErr("Constraint violation: check constraint failed");
    }

    // Generic database error
    return new DbErr(`Database error: ${message}`);
  }
}
