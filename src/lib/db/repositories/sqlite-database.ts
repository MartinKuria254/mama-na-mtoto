/**
 * SQLite Database Implementation.
 *
 * Ties together all SQLite repository implementations.
 * Provides wipeAll() and getSnapshot() for testing and backup support.
 */

import type { SqlDriver } from "../driver";
import type { Database, DatabaseSnapshot, ImportSnapshot } from "./index";
import { SqliteChildrenRepository } from "./children-sqlite";
import { SqliteVisitsRepository } from "./visits-sqlite";
import { SqliteIndicatorResultsRepository } from "./indicator-results-sqlite";
import { SqliteImmunizationsRepository } from "./immunizations-sqlite";
import { SqliteRemindersRepository } from "./reminders-sqlite";
import { SqliteSettingsRepository } from "./settings-sqlite";
import type {
  IndicatorResult,
  Immunization,
  Reminder,
} from "../schema";
import {
  SqliteMilestoneObservationsRepository,
  SqliteMilestoneCheckpointsRepository,
} from "./milestones-sqlite";

export class SqliteDatabase implements Database {
  public children: SqliteChildrenRepository;
  public visits: SqliteVisitsRepository;
  public indicatorResults: SqliteIndicatorResultsRepository;
  public immunizations: SqliteImmunizationsRepository;
  public reminders: SqliteRemindersRepository;
  public settings: SqliteSettingsRepository;
  public milestoneObservations: SqliteMilestoneObservationsRepository;
  public milestoneCheckpoints: SqliteMilestoneCheckpointsRepository;

  constructor(private driver: SqlDriver) {
    this.children = new SqliteChildrenRepository(driver);
    this.visits = new SqliteVisitsRepository(driver);
    this.indicatorResults = new SqliteIndicatorResultsRepository(driver);
    this.immunizations = new SqliteImmunizationsRepository(driver);
    this.reminders = new SqliteRemindersRepository(driver);
    this.settings = new SqliteSettingsRepository(driver);
    this.milestoneObservations = new SqliteMilestoneObservationsRepository(driver);
    this.milestoneCheckpoints = new SqliteMilestoneCheckpointsRepository(driver);
  }

  async close(): Promise<void> {
    await this.driver.close();
  }

  /**
   * Wipes all data from all tables in a single transaction.
   * This is a destructive operation for testing and reset purposes.
   */
  async wipeAll(): Promise<void> {
    await this.driver.beginTransaction();
    try {
      await this.driver.run("DELETE FROM milestone_observations");
      await this.driver.run("DELETE FROM milestone_checkpoints");
      await this.driver.run("DELETE FROM children");
      await this.driver.run("DELETE FROM visits");
      await this.driver.run("DELETE FROM indicator_results");
      await this.driver.run("DELETE FROM immunizations");
      await this.driver.run("DELETE FROM reminders");
      await this.driver.run("DELETE FROM settings");
      await this.driver.commitTransaction();
    } catch (error) {
      await this.driver.rollbackTransaction();
      throw error;
    }
  }

  async importSnapshot(snapshot: ImportSnapshot): Promise<void> {
    const existingSettings = await this.settings.getAll();
    const preservedSettings = Object.fromEntries(
      ["lock_enabled", "battery_guidance_seen", "last_backup_at", "backup_prompt_snoozed_until"]
        .filter((key) => existingSettings[key] !== undefined)
        .map((key) => [key, existingSettings[key]])
    );

    await this.driver.beginTransaction();
    try {
      await this.driver.run("DELETE FROM reminders");
      await this.driver.run("DELETE FROM milestone_observations");
      await this.driver.run("DELETE FROM milestone_checkpoints");
      await this.driver.run("DELETE FROM indicator_results");
      await this.driver.run("DELETE FROM immunizations");
      await this.driver.run("DELETE FROM visits");
      await this.driver.run("DELETE FROM children");
      await this.driver.run("DELETE FROM settings");

      for (const child of snapshot.children) await this.children.create(child);
      for (const visit of snapshot.visits) await this.visits.create(visit);
      for (const result of snapshot.indicatorResults) {
        await this.indicatorResults.createMany([result]);
      }
      for (const immunization of snapshot.immunizations) {
        await this.immunizations.create(immunization);
      }
      for (const observation of snapshot.milestoneObservations ?? []) {
        await this.milestoneObservations.upsert(observation);
      }
      for (const checkpoint of snapshot.milestoneCheckpoints ?? []) {
        await this.milestoneCheckpoints.setLostSkill(
          checkpoint.child_id,
          checkpoint.checkpoint_months,
          checkpoint.lost_skill,
          checkpoint.updated_at
        );
      }
      for (const [key, value] of Object.entries(snapshot.settings)) {
        if (BACKUP_SETTINGS_KEYS.has(key)) await this.settings.set(key, value);
      }
      for (const [key, value] of Object.entries(preservedSettings)) {
        await this.settings.set(key, value);
      }

      await this.driver.commitTransaction();
    } catch (error) {
      await this.driver.rollbackTransaction();
      throw error;
    }
  }

  /**
   * Gets a snapshot of all data in the database.
   * Returns typed objects for all tables.
   * This is used for backup/restore and testing verification.
   */
  async getSnapshot(): Promise<DatabaseSnapshot> {
    const [children, visits, indicatorResults, immunizations, reminders, settings, milestoneObservations, milestoneCheckpoints] = await Promise.all([
      this.children.findAll(),
      this.visits.findAll(),
      this.driver.query("SELECT id, visit_id, child_id, indicator, z_score, classification, reference_version, calculated_at FROM indicator_results"),
      this.driver.query("SELECT id, child_id, vaccine_code, dose_number, date_administered, batch_number, facility_name, notes, created_at FROM immunizations"),
      this.driver.query("SELECT id, child_id, reminder_type, target_date, title, description, is_acknowledged, notification_id, created_at FROM reminders"),
      this.settings.getAll(),
      this.milestoneObservations.findAll(),
      this.milestoneCheckpoints.findAll(),
    ]);

    const indicatorResultsTyped = indicatorResults.values.map((row) => this.rowToIndicatorResult(row, indicatorResults.columns));
    const immunizationsTyped = immunizations.values.map((row) => this.rowToImmunization(row, immunizations.columns));
    const remindersTyped = reminders.values.map((row) => this.rowToReminder(row, reminders.columns));
    const settingsTyped = Object.entries(settings).map(([key, value]) => ({
      key,
      value,
      updated_at: new Date().toISOString(), // Note: we don't track updated_at in the snapshot for settings
    }));

    return {
      children,
      visits,
      indicatorResults: indicatorResultsTyped,
      immunizations: immunizationsTyped,
      reminders: remindersTyped,
      settings: settingsTyped,
      milestoneObservations,
      milestoneCheckpoints,
    };
  }

  private rowToIndicatorResult(row: unknown[], columns: string[]): IndicatorResult {
    const colMap = new Map(columns.map((col, idx) => [col, row[idx]]));
    return {
      id: colMap.get("id") as string,
      visit_id: colMap.get("visit_id") as string,
      child_id: colMap.get("child_id") as string,
      indicator: colMap.get("indicator") as IndicatorResult["indicator"],
      z_score: (colMap.get("z_score") as number | null) ?? null,
      classification: colMap.get("classification") as string,
      reference_version: colMap.get("reference_version") as string,
      calculated_at: colMap.get("calculated_at") as string,
    };
  }

  private rowToImmunization(row: unknown[], columns: string[]): Immunization {
    const colMap = new Map(columns.map((col, idx) => [col, row[idx]]));
    return {
      id: colMap.get("id") as string,
      child_id: colMap.get("child_id") as string,
      vaccine_code: colMap.get("vaccine_code") as string,
      dose_number: colMap.get("dose_number") as number,
      date_administered: colMap.get("date_administered") as string,
      batch_number: (colMap.get("batch_number") as string | null) ?? null,
      facility_name: (colMap.get("facility_name") as string | null) ?? null,
      notes: (colMap.get("notes") as string | null) ?? null,
      created_at: colMap.get("created_at") as string,
    };
  }

  private rowToReminder(row: unknown[], columns: string[]): Reminder {
    const colMap = new Map(columns.map((col, idx) => [col, row[idx]]));
    return {
      id: colMap.get("id") as string,
      child_id: colMap.get("child_id") as string,
      reminder_type: (colMap.get("reminder_type") as Reminder["reminder_type"]) || "immunization",
      target_date: colMap.get("target_date") as string,
      title: colMap.get("title") as string,
      description: (colMap.get("description") as string | null) ?? null,
      is_acknowledged: colMap.get("is_acknowledged") === 1,
      notification_id: (colMap.get("notification_id") as number | null) ?? null,
      created_at: colMap.get("created_at") as string,
    };
  }
}

const BACKUP_SETTINGS_KEYS = new Set([
  "language",
  "show_child_name_in_notifications",
  "reminders_enabled",
]);
