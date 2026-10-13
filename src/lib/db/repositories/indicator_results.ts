/**
 * Indicator Results Repository Interface and In-Memory Implementation.
 */

import type { IndicatorResult } from "../schema";

export interface IndicatorResultsRepository {
  findByVisitId(visitId: string): Promise<IndicatorResult[]>;
  findByChildId(childId: string, indicator?: IndicatorResult["indicator"]): Promise<IndicatorResult[]>;
  createMany(results: (Omit<IndicatorResult, "calculated_at"> & { calculated_at?: string })[]): Promise<IndicatorResult[]>;
  deleteByVisitId(visitId: string): Promise<boolean>;
  replaceForVisit(visitId: string, results: (Omit<IndicatorResult, "calculated_at"> & { calculated_at?: string })[]): Promise<IndicatorResult[]>;
}

export class InMemoryIndicatorResultsRepository implements IndicatorResultsRepository {
  private items = new Map<string, IndicatorResult>();

  async findByVisitId(visitId: string): Promise<IndicatorResult[]> {
    return Array.from(this.items.values()).filter((r) => r.visit_id === visitId);
  }

  async findByChildId(
    childId: string,
    indicator?: IndicatorResult["indicator"]
  ): Promise<IndicatorResult[]> {
    return Array.from(this.items.values())
      .filter((r) => r.child_id === childId && (!indicator || r.indicator === indicator))
      .sort((a, b) => new Date(a.calculated_at).getTime() - new Date(b.calculated_at).getTime());
  }

  async createMany(
    records: (Omit<IndicatorResult, "calculated_at"> & { calculated_at?: string })[]
  ): Promise<IndicatorResult[]> {
    const created: IndicatorResult[] = [];
    const now = new Date().toISOString();
    for (const rec of records) {
      const item: IndicatorResult = {
        ...rec,
        calculated_at: rec.calculated_at ?? now,
      };
      this.items.set(item.id, item);
      created.push(item);
    }
    return created;
  }

  async deleteByVisitId(visitId: string): Promise<boolean> {
    let deletedAny = false;
    for (const [id, item] of this.items.entries()) {
      if (item.visit_id === visitId) {
        this.items.delete(id);
        deletedAny = true;
      }
    }
    return deletedAny;
  }

  async replaceForVisit(visitId: string, results: (Omit<IndicatorResult, "calculated_at"> & { calculated_at?: string })[]): Promise<IndicatorResult[]> {
    // Delete existing results for this visit
    for (const [id, item] of this.items.entries()) {
      if (item.visit_id === visitId) {
        this.items.delete(id);
      }
    }

    // Insert new results
    return this.createMany(results);
  }

  clear(): void {
    this.items.clear();
  }

  // Helper for snapshot
  getAllItems(): IndicatorResult[] {
    return Array.from(this.items.values());
  }
}
