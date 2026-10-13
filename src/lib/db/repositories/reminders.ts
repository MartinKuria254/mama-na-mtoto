/**
 * Reminders Repository Interface and In-Memory Implementation.
 */

import type { Reminder } from "../schema";

export interface RemindersRepository {
  findByChildId(childId: string): Promise<Reminder[]>;
  findPending(horizonDate?: string): Promise<Reminder[]>;
  create(reminder: Omit<Reminder, "created_at"> & { created_at?: string }): Promise<Reminder>;
  markAcknowledged(id: string): Promise<boolean>;
  delete(id: string): Promise<boolean>;
  replaceAll(entries: Omit<Reminder, "created_at">[]): Promise<Reminder[]>;
  clear(): Promise<void>;
}

export class InMemoryRemindersRepository implements RemindersRepository {
  private items = new Map<string, Reminder>();

  async findByChildId(childId: string): Promise<Reminder[]> {
    return Array.from(this.items.values())
      .filter((r) => r.child_id === childId)
      .sort((a, b) => new Date(a.target_date).getTime() - new Date(b.target_date).getTime());
  }

  async findPending(horizonDate?: string): Promise<Reminder[]> {
    return Array.from(this.items.values())
      .filter((r) => !r.is_acknowledged && (!horizonDate || r.target_date <= horizonDate))
      .sort((a, b) => new Date(a.target_date).getTime() - new Date(b.target_date).getTime());
  }

  async create(data: Omit<Reminder, "created_at"> & { created_at?: string }): Promise<Reminder> {
    const reminder: Reminder = {
      ...data,
      created_at: data.created_at ?? new Date().toISOString(),
    };
    this.items.set(reminder.id, reminder);
    return reminder;
  }

  async markAcknowledged(id: string): Promise<boolean> {
    const existing = this.items.get(id);
    if (!existing) return false;
    this.items.set(id, { ...existing, is_acknowledged: true });
    return true;
  }

  async delete(id: string): Promise<boolean> {
    return this.items.delete(id);
  }

  async replaceAll(entries: Omit<Reminder, "created_at">[]): Promise<Reminder[]> {
    // Clear all existing reminders
    await this.clear();

    // Insert new reminders
    const created: Reminder[] = [];
    for (const entry of entries) {
      const reminder = await this.create(entry);
      created.push(reminder);
    }

    return created;
  }

  async clear(): Promise<void> {
    this.items.clear();
  }

  // Helper for snapshot
  getAllItems(): Reminder[] {
    return Array.from(this.items.values());
  }

  // Helper for test cleanup (internal sync version)
  _clearSync(): void {
    this.items.clear();
  }
}
