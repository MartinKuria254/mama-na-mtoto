/**
 * Settings Repository Interface and In-Memory Implementation.
 */

import type { Setting } from "../schema";

export interface SettingsRepository {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<Setting>;
  delete(key: string): Promise<boolean>;
  getAll(): Promise<Record<string, string>>;
}

export class InMemorySettingsRepository implements SettingsRepository {
  private items = new Map<string, Setting>();

  async get(key: string): Promise<string | null> {
    const item = this.items.get(key);
    return item ? item.value : null;
  }

  async set(key: string, value: string): Promise<Setting> {
    const setting: Setting = {
      key,
      value,
      updated_at: new Date().toISOString(),
    };
    this.items.set(key, setting);
    return setting;
  }

  async delete(key: string): Promise<boolean> {
    return this.items.delete(key);
  }

  async getAll(): Promise<Record<string, string>> {
    const result: Record<string, string> = {};
    for (const [key, item] of this.items.entries()) {
      result[key] = item.value;
    }
    return result;
  }

  clear(): void {
    this.items.clear();
  }
}
