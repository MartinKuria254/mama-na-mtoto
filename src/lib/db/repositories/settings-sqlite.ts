/**
 * SQLite Settings Repository Implementation.
 */

import type { SqlDriver } from "../driver";
import type { Setting } from "../schema";
import type { SettingsRepository } from "./settings";

export class SqliteSettingsRepository implements SettingsRepository {
  constructor(private driver: SqlDriver) {}

  async get(key: string): Promise<string | null> {
    const result = await this.driver.query("SELECT value FROM settings WHERE key = ?", [key]);

    if (result.values.length === 0) {
      return null;
    }

    return result.values[0][0] as string;
  }

  async set(key: string, value: string): Promise<Setting> {
    const setting: Setting = {
      key,
      value,
      updated_at: new Date().toISOString(),
    };

    await this.driver.run(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = ?`,
      [setting.key, setting.value, setting.updated_at, setting.value, setting.updated_at]
    );

    return setting;
  }

  async delete(key: string): Promise<boolean> {
    const result = await this.driver.run("DELETE FROM settings WHERE key = ?", [key]);
    return result.changes > 0;
  }

  async getAll(): Promise<Record<string, string>> {
    const result = await this.driver.query("SELECT key, value FROM settings");

    const record: Record<string, string> = {};
    for (const row of result.values) {
      record[row[0] as string] = row[1] as string;
    }

    return record;
  }
}
