/**
 * Database Container and Repository Provider.
 *
 * Provides a unified repository facade that can run either in-memory
 * (for unit tests and web development via `next dev`) or via SQLite
 * on-device using `@capacitor-community/sqlite` with encryption.
 */

import { ChildrenRepository, InMemoryChildrenRepository } from "./children";
import { VisitsRepository, InMemoryVisitsRepository } from "./visits";
import { IndicatorResultsRepository, InMemoryIndicatorResultsRepository } from "./indicator_results";
import { ImmunizationsRepository, InMemoryImmunizationsRepository } from "./immunizations";
import { RemindersRepository, InMemoryRemindersRepository } from "./reminders";
import { SettingsRepository, InMemorySettingsRepository } from "./settings";
import { SqliteDatabase } from "./sqlite-database";
import type { SqlDriver } from "../driver";
import type { Child, Visit, IndicatorResult, Immunization, Reminder, Setting } from "../schema";

// Re-export SQLite implementations for direct use if needed
export { SqliteChildrenRepository } from "./children-sqlite";
export { SqliteVisitsRepository } from "./visits-sqlite";
export { SqliteIndicatorResultsRepository } from "./indicator-results-sqlite";
export { SqliteImmunizationsRepository } from "./immunizations-sqlite";
export { SqliteRemindersRepository } from "./reminders-sqlite";
export { SqliteSettingsRepository } from "./settings-sqlite";

// Re-export provider functions
export { createDatabase, DatabaseProvider, getDatabaseProvider, resetDatabaseProvider } from "../provider";
export type { DatabaseProviderState, DatabaseProviderType } from "../provider";

export interface DatabaseSnapshot {
  children: Child[];
  visits: Visit[];
  indicatorResults: IndicatorResult[];
  immunizations: Immunization[];
  reminders: Reminder[];
  settings: Setting[];
}

export interface Database {
  children: ChildrenRepository;
  visits: VisitsRepository;
  indicatorResults: IndicatorResultsRepository;
  immunizations: ImmunizationsRepository;
  reminders: RemindersRepository;
  settings: SettingsRepository;
  close(): Promise<void>;
  wipeAll(): Promise<void>;
  getSnapshot(): Promise<DatabaseSnapshot>;
}

export class InMemoryDatabase implements Database {
  public children = new InMemoryChildrenRepository();
  public visits = new InMemoryVisitsRepository();
  public indicatorResults = new InMemoryIndicatorResultsRepository();
  public immunizations = new InMemoryImmunizationsRepository();
  public reminders = new InMemoryRemindersRepository();
  public settings = new InMemorySettingsRepository();

  async close(): Promise<void> {
    this.children.clear();
    this.visits.clear();
    this.indicatorResults.clear();
    this.immunizations._clearSync();
    this.reminders._clearSync();
    this.settings.clear();
  }

  async wipeAll(): Promise<void> {
    this.children.clear();
    this.visits.clear();
    this.indicatorResults.clear();
    this.immunizations._clearSync();
    this.reminders._clearSync();
    this.settings.clear();
  }

  async getSnapshot(): Promise<DatabaseSnapshot> {
    const settingsMap = await this.settings.getAll();
    return {
      children: await this.children.findAll(),
      visits: this.visits.getAllItems(),
      indicatorResults: this.indicatorResults.getAllItems(),
      immunizations: this.immunizations.getAllItems(),
      reminders: this.reminders.getAllItems(),
      settings: Object.entries(settingsMap).map(([key, value]) => ({
        key,
        value,
        updated_at: new Date().toISOString(),
      })),
    };
  }
}

/**
 * Creates an in-memory database for testing and browser development.
 */
export function createInMemoryDatabase(): Database {
  return new InMemoryDatabase();
}

/**
 * Creates an encrypted SQLite database on device via Capacitor SQLite plugin.
 *
 * @param driver - SqlDriver implementation (Node test driver or Capacitor native driver)
 * @throws Error if driver is not provided
 */
export async function createSqliteDatabase(driver: SqlDriver): Promise<Database> {
  if (!driver) {
    throw new Error("Driver is required for SQLite database");
  }

  return new SqliteDatabase(driver);
}

// Global active database instance for client convenience
let currentDb: Database = new InMemoryDatabase();

export function getDatabase(): Database {
  return currentDb;
}

export function setDatabase(db: Database): void {
  currentDb = db;
}
