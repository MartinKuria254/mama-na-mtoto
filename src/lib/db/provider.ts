/**
 * Database Provider and Factory.
 *
 * Provides a unified way to create database instances based on platform:
 * - Native Android: SQLite with encryption
 * - Browser/CI: In-memory repositories
 *
 * The provider handles:
 * - Platform detection
 * - Initialization (migrations)
 * - React Strict Mode / hot reload safety
 * - Idempotent open/close
 */

import { Capacitor } from "@capacitor/core";
import type { SqlDriver } from "./driver";
import { NodeSqliteDriver } from "./driver-node";
import { CapacitorSqliteDriver } from "./driver-capacitor";
import { runMigrations, MIGRATIONS } from "./migrations";
import { createInMemoryDatabase, createSqliteDatabase, type Database } from "./repositories";

export type DatabaseProviderType = "sqlite" | "in-memory";

export interface DatabaseProviderState {
  status: "loading" | "ready" | "error";
  providerType: DatabaseProviderType;
  schemaVersion: number;
  encryptionEnabled: boolean;
  error?: string;
}

/**
 * Creates a database instance based on the platform.
 *
 * - Native Android: SQLite with encryption
 * - Browser/CI: In-memory repositories
 *
 * @param forceInMemory - Force in-memory mode (for testing)
 * @returns Database instance
 */
export async function createDatabase(forceInMemory = false): Promise<Database> {
  if (forceInMemory || !Capacitor.isNativePlatform()) {
    // Browser or CI: use in-memory repositories
    return createInMemoryDatabase();
  }

  // Native Android: use SQLite
  const encryptionEnabled = process.env.NEXT_PUBLIC_DB_ENCRYPTION !== "false";
  const driver = new CapacitorSqliteDriver("mama_na_mtoto", encryptionEnabled);

  await driver.open();

  // Run migrations
  await runMigrations(driver, MIGRATIONS[MIGRATIONS.length - 1].id);

  return createSqliteDatabase(driver);
}

/**
 * Database provider for React context.
 *
 * Manages database initialization and provides a consistent API
 * for the entire application.
 */
export class DatabaseProvider {
  private db: Database | null = null;
  private state: DatabaseProviderState = {
    status: "loading",
    providerType: "in-memory",
    schemaVersion: 0,
    encryptionEnabled: false,
  };
  private initializationPromise: Promise<void> | null = null;

  /**
   * Initializes the database.
   * Safe to call multiple times (idempotent).
   */
  async initialize(forceInMemory = false): Promise<void> {
    // If already initializing, wait for that to complete
    if (this.initializationPromise) {
      return this.initializationPromise;
    }

    // If already ready, return immediately
    if (this.state.status === "ready") {
      return;
    }

    this.initializationPromise = this.doInitialize(forceInMemory);

    try {
      await this.initializationPromise;
    } finally {
      this.initializationPromise = null;
    }
  }

  private async doInitialize(forceInMemory: boolean): Promise<void> {
    try {
      this.state = {
        ...this.state,
        status: "loading",
      };

      const db = await createDatabase(forceInMemory);

      this.db = db;

      // Determine provider type
      const isNative = Capacitor.isNativePlatform();
      const providerType: DatabaseProviderType = isNative && !forceInMemory ? "sqlite" : "in-memory";
      const encryptionEnabled = providerType === "sqlite" && process.env.NEXT_PUBLIC_DB_ENCRYPTION !== "false";

      this.state = {
        status: "ready",
        providerType,
        schemaVersion: MIGRATIONS[MIGRATIONS.length - 1].id,
        encryptionEnabled,
      };
    } catch (error) {
      this.state = {
        status: "error",
        providerType: "in-memory",
        schemaVersion: 0,
        encryptionEnabled: false,
        error: error instanceof Error ? error.message : String(error),
      };
      throw error;
    }
  }

  /**
   * Gets the current database instance.
   * Throws if database is not initialized.
   */
  getDatabase(): Database {
    if (!this.db) {
      throw new Error("Database not initialized. Call initialize() first.");
    }
    return this.db;
  }

  /**
   * Gets the current provider state.
   */
  getState(): DatabaseProviderState {
    return { ...this.state };
  }

  /**
   * Closes the database connection.
   * Safe to call multiple times (idempotent).
   */
  async close(): Promise<void> {
    if (this.db) {
      await this.db.close();
      this.db = null;
      this.state = {
        ...this.state,
        status: "loading",
      };
    }
  }

  /**
   * Reopens the database (for testing).
   */
  async reopen(forceInMemory = false): Promise<void> {
    await this.close();
    await this.initialize(forceInMemory);
  }
}

// Global singleton instance
let globalProvider: DatabaseProvider | null = null;

/**
 * Gets the global database provider instance.
 */
export function getDatabaseProvider(): DatabaseProvider {
  if (!globalProvider) {
    globalProvider = new DatabaseProvider();
  }
  return globalProvider;
}

/**
 * Resets the global database provider (for testing).
 */
export function resetDatabaseProvider(): void {
  if (globalProvider) {
    globalProvider = null;
  }
}
