/**
 * SQLite Reminders Repository Implementation.
 */

import type { SqlDriver } from "../driver";
import type { Reminder } from "../schema";
import type { RemindersRepository } from "./reminders";

export class SqliteRemindersRepository implements RemindersRepository {
  constructor(private driver: SqlDriver) {}

  async findByChildId(childId: string): Promise<Reminder[]> {
    const result = await this.driver.query(
      "SELECT id, child_id, reminder_type, target_date, title, description, is_acknowledged, notification_id, created_at FROM reminders WHERE child_id = ? ORDER BY target_date ASC",
      [childId]
    );

    return result.values.map((row) => this.rowToReminder(row, result.columns));
  }

  async findPending(horizonDate?: string): Promise<Reminder[]> {
    let sql = "SELECT id, child_id, reminder_type, target_date, title, description, is_acknowledged, notification_id, created_at FROM reminders WHERE is_acknowledged = 0";
    const params: unknown[] = [];

    if (horizonDate) {
      sql += " AND target_date <= ?";
      params.push(horizonDate);
    }

    sql += " ORDER BY target_date ASC";

    const result = await this.driver.query(sql, params);
    return result.values.map((row) => this.rowToReminder(row, result.columns));
  }

  async create(data: Omit<Reminder, "created_at"> & { created_at?: string }): Promise<Reminder> {
    const reminder: Reminder = {
      ...data,
      created_at: data.created_at ?? new Date().toISOString(),
    };

    await this.driver.run(
      `INSERT INTO reminders (id, child_id, reminder_type, target_date, title, description, is_acknowledged, notification_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        reminder.id,
        reminder.child_id,
        reminder.reminder_type,
        reminder.target_date,
        reminder.title,
        reminder.description ?? null,
        reminder.is_acknowledged ? 1 : 0,
        reminder.notification_id ?? null,
        reminder.created_at,
      ]
    );

    return reminder;
  }

  async markAcknowledged(id: string): Promise<boolean> {
    const result = await this.driver.run("UPDATE reminders SET is_acknowledged = 1 WHERE id = ?", [id]);
    return result.changes > 0;
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.driver.run("DELETE FROM reminders WHERE id = ?", [id]);
    return result.changes > 0;
  }

  /**
   * Replaces all reminders with the given entries in a single transaction.
   * This is the atomic operation required by the reminder scheduler.
   */
  async replaceAll(entries: Omit<Reminder, "created_at">[]): Promise<Reminder[]> {
    await this.driver.beginTransaction();
    try {
      // Delete all existing reminders
      await this.driver.run("DELETE FROM reminders");

      // Insert new reminders
      const created: Reminder[] = [];
      for (const entry of entries) {
        const reminder = await this.create(entry);
        created.push(reminder);
      }

      await this.driver.commitTransaction();
      return created;
    } catch (error) {
      await this.driver.rollbackTransaction();
      throw error;
    }
  }

  async clear(): Promise<void> {
    await this.driver.run("DELETE FROM reminders");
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
