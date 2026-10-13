/**
 * SQLite Indicator Results Repository Implementation.
 */

import type { SqlDriver } from "../driver";
import type { IndicatorResult } from "../schema";
import type { IndicatorResultsRepository } from "./indicator_results";

export class SqliteIndicatorResultsRepository implements IndicatorResultsRepository {
  constructor(private driver: SqlDriver) {}

  async findByVisitId(visitId: string): Promise<IndicatorResult[]> {
    const result = await this.driver.query(
      "SELECT id, visit_id, child_id, indicator, z_score, classification, reference_version, calculated_at FROM indicator_results WHERE visit_id = ?",
      [visitId]
    );

    return result.values.map((row) => this.rowToIndicatorResult(row, result.columns));
  }

  async findByChildId(
    childId: string,
    indicator?: IndicatorResult["indicator"]
  ): Promise<IndicatorResult[]> {
    let sql = "SELECT id, visit_id, child_id, indicator, z_score, classification, reference_version, calculated_at FROM indicator_results WHERE child_id = ?";
    const params: unknown[] = [childId];

    if (indicator) {
      sql += " AND indicator = ?";
      params.push(indicator);
    }

    sql += " ORDER BY calculated_at ASC";

    const result = await this.driver.query(sql, params);
    return result.values.map((row) => this.rowToIndicatorResult(row, result.columns));
  }

  async createMany(records: (Omit<IndicatorResult, "calculated_at"> & { calculated_at?: string })[]): Promise<IndicatorResult[]> {
    const now = new Date().toISOString();
    const created: IndicatorResult[] = [];

    for (const rec of records) {
      const item: IndicatorResult = {
        ...rec,
        calculated_at: rec.calculated_at ?? now,
      };

      await this.driver.run(
        `INSERT INTO indicator_results (id, visit_id, child_id, indicator, z_score, classification, reference_version, calculated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          item.id,
          item.visit_id,
          item.child_id,
          item.indicator,
          item.z_score ?? null,
          item.classification,
          item.reference_version,
          item.calculated_at,
        ]
      );

      created.push(item);
    }

    return created;
  }

  async deleteByVisitId(visitId: string): Promise<boolean> {
    const result = await this.driver.run("DELETE FROM indicator_results WHERE visit_id = ?", [visitId]);
    return result.changes > 0;
  }

  /**
   * Replaces all indicator results for a visit in a single transaction.
   * This is the atomic operation required by the service layer.
   */
  async replaceForVisit(visitId: string, results: (Omit<IndicatorResult, "calculated_at"> & { calculated_at?: string })[]): Promise<IndicatorResult[]> {
    await this.driver.beginTransaction();
    try {
      // Delete existing results for this visit
      await this.driver.run("DELETE FROM indicator_results WHERE visit_id = ?", [visitId]);

      // Insert new results
      const created = await this.createMany(results);

      await this.driver.commitTransaction();
      return created;
    } catch (error) {
      await this.driver.rollbackTransaction();
      throw error;
    }
  }

  private rowToIndicatorResult(row: unknown[], columns: string[]): IndicatorResult {
    const colMap = new Map(columns.map((col, idx) => [col, row[idx]]));

    return {
      id: colMap.get("id") as string,
      visit_id: colMap.get("visit_id") as string,
      child_id: colMap.get("child_id") as string,
      indicator: colMap.get("indicator") as IndicatorResult["indicator"],
      z_score: (colMap.get("z_score") as number | null) ?? null,
      classification: colMap.get("classification") as string,
      reference_version: colMap.get("reference_version") as string,
      calculated_at: colMap.get("calculated_at") as string,
    };
  }
}
