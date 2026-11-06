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
 * - Hot reload safe: idempotent open/close via checkConnectionConsistency
 *
 * IMPORTANT: This file must only be imported in client-side code paths.
 * The Next.js static export build will not import this file directly.
 */

import type { SqlDriver, QueryResult, ExecuteResult } from "./driver";
import { DbError as DbErr, DbOpenError as DbOpenErr, ConstraintError } from "./driver";
// Import types only — actual values are loaded dynamically at runtime
import type { SQLiteDBConnection } from "@capacitor-community/sqlite";

/**
 * CapacitorSqliteDriver implements SqlDriver using @capacitor-community/sqlite.
 *
 * This driver must only be instantiated in a client-side context (native Android).
 * Use dynamic imports and platform checks to ensure it's not imported during build.
 */
export class CapacitorSqliteDriver implements SqlDriver {
  private connection: SQLiteDBConnection | null = null;
  private dbName: string;
  private encrypted: boolean;

  constructor(dbName: string = "mama_na_mtoto", encrypted: boolean = true) {
    this.dbName = dbName;
    this.encrypted = encrypted;
  }

  async open(): Promise<void> {
    // Dynamic import to avoid build-time Capacitor plugin loading
    const { Capacitor } = await import("@capacitor/core");

    if (!Capacitor.isNativePlatform()) {
      throw new DbOpenErr("CapacitorSqliteDriver can only be used on native platform");
    }

    const { CapacitorSQLite, SQLiteConnection } = await import("@capacitor-community/sqlite");

    const sqlite = new SQLiteConnection(CapacitorSQLite);

    // Check if a connection already exists (hot reload / React StrictMode safety)
    const consistencyResult = await sqlite.checkConnectionsConsistency();
    const connectionExists = await sqlite.isConnection(this.dbName, false);

    let conn: SQLiteDBConnection;
    if (connectionExists.result && !consistencyResult.result) {
      // Retrieve the existing connection
      conn = await sqlite.retrieveConnection(this.dbName, false);
    } else {
      // Create or open a new connection
      // mode "secret" is the SQLCipher mode for encrypted databases
      if (this.encrypted) {
        const { ensureEncryptionKey } = await import("../security/encryption-key");
        await ensureEncryptionKey(sqlite);
      }
      const mode = this.encrypted ? "secret" : "no-encryption";
      conn = await sqlite.createConnection(
        this.dbName,
        this.encrypted,
        mode,
        1, // version — schema version tracked by our own migrations table
        false // readonly
      );
    }

    await conn.open();

    // Enable foreign keys on every connection (SQLite default is OFF)
    await conn.execute("PRAGMA foreign_keys = ON;", false);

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
      const result = await this.connection.execute(sql, false);
      return {
        changes: result.changes?.changes ?? 0,
        lastId: result.changes?.lastId ?? 0,
      };
    } catch (error) {
      throw this.mapError(error);
    }
  }

  async run(sql: string, params: unknown[] = []): Promise<ExecuteResult> {
    if (!this.connection) {
      throw new DbErr("Database not open");
    }

    try {
      const result = await this.connection.run(sql, params, false);
      return {
        changes: result.changes?.changes ?? 0,
        lastId: result.changes?.lastId ?? 0,
      };
    } catch (error) {
      throw this.mapError(error);
    }
  }

  async query(sql: string, params: unknown[] = []): Promise<QueryResult> {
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
      const values = result.values.map((row: Record<string, unknown>) =>
        columns.map((col) => row[col])
      );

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
      // No-op if not open
      return;
    }

    await this.connection.rollbackTransaction();
  }

  async isTransactionActive(): Promise<boolean> {
    if (!this.connection) {
      return false;
    }

    const result = await this.connection.isTransactionActive();
    return result.result === true;
  }

  /**
   * Maps Capacitor plugin errors to typed DbError subclasses.
   * Never includes personal data in error messages.
   */
  private mapError(error: unknown): DbErr {
    const message = error instanceof Error ? error.message : String(error);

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

    return new DbErr(`Database error: ${message}`);
  }
}
