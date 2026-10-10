/**
 * Children Repository Interface and In-Memory Implementation.
 */

import type { Child } from "../schema";

export type CreateChildInput = Omit<
  Child,
  "created_at" | "updated_at" | "malaria_vaccine_area" | "yellow_fever_area"
> & {
  malaria_vaccine_area?: "yes" | "no" | "unknown";
  yellow_fever_area?: "yes" | "no" | "unknown";
};

export interface ChildrenRepository {
  findById(id: string): Promise<Child | null>;
  findAll(): Promise<Child[]>;
  create(child: CreateChildInput): Promise<Child>;
  update(id: string, updates: Partial<Omit<Child, "id" | "created_at">>): Promise<Child | null>;
  delete(id: string): Promise<boolean>;
}

export class InMemoryChildrenRepository implements ChildrenRepository {
  private items = new Map<string, Child>();

  async findById(id: string): Promise<Child | null> {
    return this.items.get(id) || null;
  }

  async findAll(): Promise<Child[]> {
    return Array.from(this.items.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  async create(data: CreateChildInput): Promise<Child> {
    const now = new Date().toISOString();
    const child: Child = {
      ...data,
      malaria_vaccine_area: data.malaria_vaccine_area ?? "unknown",
      yellow_fever_area: data.yellow_fever_area ?? "unknown",
      created_at: now,
      updated_at: now,
    };
    this.items.set(child.id, child);
    return child;
  }

  async update(id: string, updates: Partial<Omit<Child, "id" | "created_at">>): Promise<Child | null> {
    const existing = this.items.get(id);
    if (!existing) return null;
    const updated: Child = {
      ...existing,
      ...updates,
      updated_at: new Date().toISOString(),
    };
    this.items.set(id, updated);
    return updated;
  }

  async delete(id: string): Promise<boolean> {
    return this.items.delete(id);
  }

  // Helper for test cleanup
  clear(): void {
    this.items.clear();
  }
}
