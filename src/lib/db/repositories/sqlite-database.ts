/**
 * SQLite Database Implementation.
 *
 * Ties together all SQLite repository implementations.
 * Provides wipeAll() and getSnapshot() for testing and backup support.
 */

import type { SqlDriver } from "../driver";
import type { Database } from "./index";
import { SqliteChildrenRepository } from "./children-sqlite";
import { SqliteVisitsRepository } from "./visits-sqlite";
import { SqliteIndicatorResultsRepository } from "./indicator-results-sqlite";
import { SqliteImmunizationsRepository } from "./immunizations-sqlite";
import { SqliteRemindersRepository } from "./reminders-sqlite";
import { SqliteSettingsRepository } from "./settings-sqlite";
import type { Child, Visit, IndicatorResult, Immunization, Reminder, Setting } from "../schema";

export class SqliteDatabase implements Database {
  public children: SqliteChildrenRepository;
  public visits: SqliteVisitsRepository;
  public indicatorResults: SqliteIndicatorResultsRepository;
  public immunizations: SqliteImmunizationsRepository;
  public reminders: SqliteRemindersRepository;
  public settings: SqliteSettingsRepository;

  constructor(private driver: SqlDriver) {
    this.children = new SqliteChildrenRepository(driver);
    this.visits = new SqliteVisitsRepository(driver);
    this.indicatorResults = new SqliteIndicatorResultsRepository(driver);
    this.immunizations = new SqliteImmunizationsRepository(driver);
    this.reminders = new SqliteRemindersRepository(driver);
    this.settings = new SqliteSettingsRepository(driver);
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

  /**
   * Gets a snapshot of all data in the database.
   * Returns typed objects for all tables.
   * This is used for backup/restore and testing verification.
   */
  async getSnapshot(): Promise<{
    children: Child[];
    visits: Visit[];
    indicatorResults: IndicatorResult[];
    immunizations: Immunization[];
    reminders: Reminder[];
    settings: Setting[];
  }> {
    const [children, visits, indicatorResults, immunizations, reminders, settings] = await Promise.all([
      this.children.findAll(),
      this.visits.findAll(),
      this.driver.query("SELECT id, visit_id, child_id, indicator, z_score, classification, reference_version, calculated_at FROM indicator_results"),
      this.driver.query("SELECT id, child_id, vaccine_code, dose_number, date_administered, batch_number, facility_name, notes, created_at FROM immunizations"),
      this.driver.query("SELECT id, child_id, reminder_type, target_date, title, description, is_acknowledged, notification_id, created_at FROM reminders"),
      this.settings.getAll(),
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
    };
  }

  private rowToIndicatorResult(row: any[], columns: string[]): IndicatorResult {
    const colMap = new Map(columns.map((col, idx) => [col, row[idx]]));
    return {
      id: colMap.get("id"),
      visit_id: colMap.get("visit_id"),
      child_id: colMap.get("child_id"),
      indicator: colMap.get("indicator"),
      z_score: colMap.get("z_score"),
      classification: colMap.get("classification"),
      reference_version: colMap.get("reference_version"),
      calculated_at: colMap.get("calculated_at"),
    };
  }

  private rowToImmunization(row: any[], columns: string[]): Immunization {
    const colMap = new Map(columns.map((col, idx) => [col, row[idx]]));
    return {
      id: colMap.get("id"),
      child_id: colMap.get("child_id"),
      vaccine_code: colMap.get("vaccine_code"),
      dose_number: colMap.get("dose_number"),
      date_administered: colMap.get("date_administered"),
      batch_number: colMap.get("batch_number"),
      facility_name: colMap.get("facility_name"),
      notes: colMap.get("notes"),
      created_at: colMap.get("created_at"),
    };
  }

  private rowToReminder(row: any[], columns: string[]): Reminder {
    const colMap = new Map(columns.map((col, idx) => [col, row[idx]]));
    return {
      id: colMap.get("id"),
      child_id: colMap.get("child_id"),
      reminder_type: colMap.get("reminder_type"),
      target_date: colMap.get("target_date"),
      title: colMap.get("title"),
      description: colMap.get("description"),
      is_acknowledged: colMap.get("is_acknowledged") === 1,
      notification_id: colMap.get("notification_id"),
      created_at: colMap.get("created_at"),
    };
  }
}
