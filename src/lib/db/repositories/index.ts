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

export interface Database {
  children: ChildrenRepository;
  visits: VisitsRepository;
  indicatorResults: IndicatorResultsRepository;
  immunizations: ImmunizationsRepository;
  reminders: RemindersRepository;
  settings: SettingsRepository;
  close(): Promise<void>;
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
    this.immunizations.clear();
    this.reminders.clear();
    this.settings.clear();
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
 * @param dbName - Database file name (default 'mama_na_mtoto.db')
 * @param encryptionKey - Passphrase or key for SQLCipher encryption
 * @throws Error("not implemented")
 */
export async function createSqliteDatabase(
  _dbName = "mama_na_mtoto.db",
  _encryptionKey?: string
): Promise<Database> {
  // TODO: Initialize SQLiteConnection via @capacitor-community/sqlite,
  // apply migrations, and wrap queries in SQLite repository implementations.
  throw new Error("not implemented: createSqliteDatabase");
}

// Global active database instance for client convenience
let currentDb: Database = new InMemoryDatabase();

export function getDatabase(): Database {
  return currentDb;
}

export function setDatabase(db: Database): void {
  currentDb = db;
}
