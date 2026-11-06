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
import { observeDatabaseChanges } from "../repository-events";
import type { SqlDriver } from "../driver";
import type {
  Child,
  Visit,
  IndicatorResult,
  Immunization,
  Reminder,
  Setting,
  MilestoneObservation,
  MilestoneCheckpointFlag,
} from "../schema";
import {
  InMemoryMilestoneObservationsRepository,
  InMemoryMilestoneCheckpointsRepository,
  type MilestoneObservationsRepository,
  type MilestoneCheckpointsRepository,
} from "./milestones";

// Re-export SQLite implementations for direct use if needed
export { SqliteChildrenRepository } from "./children-sqlite";
export { SqliteVisitsRepository } from "./visits-sqlite";
export { SqliteIndicatorResultsRepository } from "./indicator-results-sqlite";
export { SqliteImmunizationsRepository } from "./immunizations-sqlite";
export { SqliteRemindersRepository } from "./reminders-sqlite";
export { SqliteSettingsRepository } from "./settings-sqlite";
export { SqliteMilestoneObservationsRepository, SqliteMilestoneCheckpointsRepository } from "./milestones-sqlite";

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
  milestoneObservations: MilestoneObservation[];
  milestoneCheckpoints: MilestoneCheckpointFlag[];
}

export interface ImportSnapshot {
  children: Child[];
  visits: Visit[];
  indicatorResults: IndicatorResult[];
  immunizations: Immunization[];
  settings: Record<string, string>;
  milestoneObservations?: MilestoneObservation[];
  milestoneCheckpoints?: MilestoneCheckpointFlag[];
}

export interface Database {
  children: ChildrenRepository;
  visits: VisitsRepository;
  indicatorResults: IndicatorResultsRepository;
  immunizations: ImmunizationsRepository;
  reminders: RemindersRepository;
  settings: SettingsRepository;
  milestoneObservations: MilestoneObservationsRepository;
  milestoneCheckpoints: MilestoneCheckpointsRepository;
  close(): Promise<void>;
  wipeAll(): Promise<void>;
  getSnapshot(): Promise<DatabaseSnapshot>;
  importSnapshot(snapshot: ImportSnapshot): Promise<void>;
}

export class InMemoryDatabase implements Database {
  public children: InMemoryChildrenRepository;
  public visits = new InMemoryVisitsRepository();
  public indicatorResults = new InMemoryIndicatorResultsRepository();
  public immunizations = new InMemoryImmunizationsRepository();
  public reminders = new InMemoryRemindersRepository();
  public settings = new InMemorySettingsRepository();
  public milestoneObservations: InMemoryMilestoneObservationsRepository;
  public milestoneCheckpoints = new InMemoryMilestoneCheckpointsRepository();

  constructor() {
    this.children = new InMemoryChildrenRepository((childId) => {
      this.milestoneObservations.deleteForChild(childId);
      this.milestoneCheckpoints.deleteForChild(childId);
    });
    this.milestoneObservations = new InMemoryMilestoneObservationsRepository(this.children);
  }

  async close(): Promise<void> {
    this.children.clear();
    this.visits.clear();
    this.indicatorResults.clear();
    this.immunizations._clearSync();
    this.reminders._clearSync();
    this.settings.clear();
    await this.milestoneObservations.clear();
    await this.milestoneCheckpoints.clear();
  }

  async wipeAll(): Promise<void> {
    this.children.clear();
    this.visits.clear();
    this.indicatorResults.clear();
    this.immunizations._clearSync();
    this.reminders._clearSync();
    this.settings.clear();
    await this.milestoneObservations.clear();
    await this.milestoneCheckpoints.clear();
  }

  async importSnapshot(snapshot: ImportSnapshot): Promise<void> {
    const previous = await this.getSnapshot();
    const localSettings = await this.settings.getAll();
    const preservedSettings = Object.fromEntries(
      ["lock_enabled", "battery_guidance_seen", "last_backup_at", "backup_prompt_snoozed_until"]
        .filter((key) => localSettings[key] !== undefined)
        .map((key) => [key, localSettings[key]])
    );

    const replace = async (
      data: ImportSnapshot,
      deviceSettings: Record<string, string>,
      reminderRows: Reminder[] = []
    ) => {
      this.children.clear();
      this.visits.clear();
      this.indicatorResults.clear();
      this.immunizations._clearSync();
      this.reminders._clearSync();
      this.settings.clear();
      await this.milestoneObservations.clear();
      await this.milestoneCheckpoints.clear();

      for (const child of data.children) await this.children.create(child);
      for (const visit of data.visits) await this.visits.create(visit);
      for (const result of data.indicatorResults) {
        await this.indicatorResults.createMany([result]);
      }
      for (const immunization of data.immunizations) {
        await this.immunizations.create(immunization);
      }
      for (const observation of data.milestoneObservations ?? []) {
        await this.milestoneObservations.upsert(observation);
      }
      for (const checkpoint of data.milestoneCheckpoints ?? []) {
        await this.milestoneCheckpoints.setLostSkill(
          checkpoint.child_id,
          checkpoint.checkpoint_months,
          checkpoint.lost_skill,
          checkpoint.updated_at
        );
      }
      for (const reminder of reminderRows) await this.reminders.create(reminder);
      for (const [key, value] of Object.entries(data.settings)) {
        if (BACKUP_SETTINGS_KEYS.has(key)) await this.settings.set(key, value);
      }
      for (const [key, value] of Object.entries(deviceSettings)) {
        await this.settings.set(key, value);
      }
    };

    try {
      await replace(snapshot, preservedSettings);
    } catch (error) {
      await replace({
        children: previous.children,
        visits: previous.visits,
        indicatorResults: previous.indicatorResults,
        immunizations: previous.immunizations,
        milestoneObservations: previous.milestoneObservations,
        milestoneCheckpoints: previous.milestoneCheckpoints,
        settings: Object.fromEntries(previous.settings.map(({ key, value }) => [key, value])),
      }, localSettings, previous.reminders);
      throw error;
    }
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
      milestoneObservations: await this.milestoneObservations.findAll(),
      milestoneCheckpoints: await this.milestoneCheckpoints.findAll(),
    };
  }
}

const BACKUP_SETTINGS_KEYS = new Set([
  "language",
  "show_child_name_in_notifications",
  "reminders_enabled",
]);

/**
 * Creates an in-memory database for testing and browser development.
 */
export function createInMemoryDatabase(): Database {
  return observeDatabaseChanges(new InMemoryDatabase());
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

  return observeDatabaseChanges(new SqliteDatabase(driver));
}

// Global active database instance for client convenience
let currentDb: Database = new InMemoryDatabase();

export function getDatabase(): Database {
  return currentDb;
}

export function setDatabase(db: Database): void {
  currentDb = db;
}
