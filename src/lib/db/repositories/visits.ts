/**
 * Visits Repository Interface and In-Memory Implementation.
 */

import type { Visit } from "../schema";

export interface VisitsRepository {
  findById(id: string): Promise<Visit | null>;
  findByChildId(childId: string): Promise<Visit[]>;
  findAll(): Promise<Visit[]>;
  create(visit: Omit<Visit, "created_at"> & { created_at?: string }): Promise<Visit>;
  update(id: string, updates: Partial<Omit<Visit, "id" | "created_at" | "child_id">>): Promise<Visit | null>;
  delete(id: string): Promise<boolean>;
}

export class InMemoryVisitsRepository implements VisitsRepository {
  private items = new Map<string, Visit>();

  async findById(id: string): Promise<Visit | null> {
    return this.items.get(id) || null;
  }

  async findByChildId(childId: string): Promise<Visit[]> {
    return Array.from(this.items.values())
      .filter((v) => v.child_id === childId)
      .sort((a, b) => new Date(a.visit_date).getTime() - new Date(b.visit_date).getTime());
  }

  async findAll(): Promise<Visit[]> {
    return Array.from(this.items.values()).sort(
      (a, b) => new Date(a.visit_date).getTime() - new Date(b.visit_date).getTime()
    );
  }

  async create(data: Omit<Visit, "created_at"> & { created_at?: string }): Promise<Visit> {
    const visit: Visit = {
      ...data,
      created_at: data.created_at ?? new Date().toISOString(),
    };
    this.items.set(visit.id, visit);
    return visit;
  }

  async delete(id: string): Promise<boolean> {
    return this.items.delete(id);
  }

  async update(id: string, updates: Partial<Omit<Visit, "id" | "created_at" | "child_id">>): Promise<Visit | null> {
    const existing = this.items.get(id);
    if (!existing) return null;
    const updated: Visit = {
      ...existing,
      ...updates,
    };
    this.items.set(id, updated);
    return updated;
  }

  clear(): void {
    this.items.clear();
  }

  // Helper for snapshot
  getAllItems(): Visit[] {
    return Array.from(this.items.values());
  }
}
