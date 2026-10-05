/**
 * Immunizations Repository Interface and In-Memory Implementation.
 *
 * Persists administered vaccine records only.
 */

import type { Immunization } from "../schema";

export interface ImmunizationsRepository {
  findByChildId(childId: string): Promise<Immunization[]>;
  create(record: Omit<Immunization, "created_at">): Promise<Immunization>;
  delete(id: string): Promise<boolean>;
}

export class InMemoryImmunizationsRepository implements ImmunizationsRepository {
  private items = new Map<string, Immunization>();

  async findByChildId(childId: string): Promise<Immunization[]> {
    return Array.from(this.items.values())
      .filter((i) => i.child_id === childId)
      .sort((a, b) => new Date(a.date_administered).getTime() - new Date(b.date_administered).getTime());
  }

  async create(data: Omit<Immunization, "created_at">): Promise<Immunization> {
    const item: Immunization = {
      ...data,
      created_at: new Date().toISOString(),
    };
    this.items.set(item.id, item);
    return item;
  }

  async delete(id: string): Promise<boolean> {
    return this.items.delete(id);
  }

  clear(): void {
    this.items.clear();
  }
}
