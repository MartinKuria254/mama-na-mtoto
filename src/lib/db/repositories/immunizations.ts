/**
 * Immunizations Repository Interface and In-Memory Implementation.
 *
 * Persists administered vaccine records only.
 */

import type { Immunization } from "../schema";
import { ConstraintError } from "../driver";

export interface ImmunizationsRepository {
  findByChildId(childId: string): Promise<Immunization[]>;
  create(record: Omit<Immunization, "created_at"> & { created_at?: string }): Promise<Immunization>;
  delete(id: string): Promise<boolean>;
  deleteRecord(childId: string, vaccineCode: string, doseNumber: number): Promise<boolean>;
  clear(): Promise<void>;
}

export class InMemoryImmunizationsRepository implements ImmunizationsRepository {
  private items = new Map<string, Immunization>();

  async findByChildId(childId: string): Promise<Immunization[]> {
    return Array.from(this.items.values())
      .filter((i) => i.child_id === childId)
      .sort((a, b) => new Date(a.date_administered).getTime() - new Date(b.date_administered).getTime());
  }

  async create(data: Omit<Immunization, "created_at"> & { created_at?: string }): Promise<Immunization> {
    // Check for duplicate dose (UNIQUE constraint emulation)
    const duplicate = Array.from(this.items.values()).find(
      (i) => i.child_id === data.child_id && i.vaccine_code === data.vaccine_code && i.dose_number === data.dose_number
    );
    if (duplicate) {
      throw new ConstraintError("UNIQUE constraint failed: duplicate dose");
    }

    const item: Immunization = {
      ...data,
      created_at: data.created_at ?? new Date().toISOString(),
    };
    this.items.set(item.id, item);
    return item;
  }

  async delete(id: string): Promise<boolean> {
    return this.items.delete(id);
  }

  async deleteRecord(childId: string, vaccineCode: string, doseNumber: number): Promise<boolean> {
    for (const [id, item] of this.items.entries()) {
      if (item.child_id === childId && item.vaccine_code === vaccineCode && item.dose_number === doseNumber) {
        return this.items.delete(id);
      }
    }
    return false;
  }

  async clear(): Promise<void> {
    this.items.clear();
  }

  // Helper for test cleanup (internal sync version)
  _clearSync(): void {
    this.items.clear();
  }

  // Helper for snapshot
  getAllItems(): Immunization[] {
    return Array.from(this.items.values());
  }
}
