/**
 * SQLite Visits Repository Implementation.
 */

import type { SqlDriver } from "../driver";
import type { Visit } from "../schema";
import type { VisitsRepository } from "./visits";

export class SqliteVisitsRepository implements VisitsRepository {
  constructor(private driver: SqlDriver) {}

  async findById(id: string): Promise<Visit | null> {
    const result = await this.driver.query(
      "SELECT id, child_id, visit_date, age_in_days, weight_kg, length_height_cm, length_measured_lying, head_circumference_cm, muac_cm, bilateral_oedema, clinical_notes, created_at FROM visits WHERE id = ?",
      [id]
    );

    if (result.values.length === 0) {
      return null;
    }

    return this.rowToVisit(result.values[0], result.columns);
  }

  async findByChildId(childId: string): Promise<Visit[]> {
    const result = await this.driver.query(
      "SELECT id, child_id, visit_date, age_in_days, weight_kg, length_height_cm, length_measured_lying, head_circumference_cm, muac_cm, bilateral_oedema, clinical_notes, created_at FROM visits WHERE child_id = ? ORDER BY visit_date ASC",
      [childId]
    );

    return result.values.map((row) => this.rowToVisit(row, result.columns));
  }

  async findAll(): Promise<Visit[]> {
    const result = await this.driver.query(
      "SELECT id, child_id, visit_date, age_in_days, weight_kg, length_height_cm, length_measured_lying, head_circumference_cm, muac_cm, bilateral_oedema, clinical_notes, created_at FROM visits ORDER BY visit_date ASC"
    );

    return result.values.map((row) => this.rowToVisit(row, result.columns));
  }

  async create(data: Omit<Visit, "created_at"> & { created_at?: string }): Promise<Visit> {
    const visit: Visit = {
      ...data,
      created_at: data.created_at ?? new Date().toISOString(),
    };

    await this.driver.run(
      `INSERT INTO visits (id, child_id, visit_date, age_in_days, weight_kg, length_height_cm, length_measured_lying, head_circumference_cm, muac_cm, bilateral_oedema, clinical_notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        visit.id,
        visit.child_id,
        visit.visit_date,
        visit.age_in_days,
        visit.weight_kg ?? null,
        visit.length_height_cm ?? null,
        visit.length_measured_lying ? 1 : 0,
        visit.head_circumference_cm ?? null,
        visit.muac_cm ?? null,
        visit.bilateral_oedema ? 1 : 0,
        visit.clinical_notes ?? null,
        visit.created_at,
      ]
    );

    return visit;
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.driver.run("DELETE FROM visits WHERE id = ?", [id]);
    return result.changes > 0;
  }

  async update(id: string, updates: Partial<Omit<Visit, "id" | "created_at" | "child_id">>): Promise<Visit | null> {
    const existing = await this.findById(id);
    if (!existing) {
      return null;
    }

    const updated: Visit = {
      ...existing,
      ...updates,
    };

    await this.driver.run(
      `UPDATE visits
       SET visit_date = ?, age_in_days = ?, weight_kg = ?, length_height_cm = ?,
           length_measured_lying = ?, head_circumference_cm = ?, muac_cm = ?,
           bilateral_oedema = ?, clinical_notes = ?
       WHERE id = ?`,
      [
        updated.visit_date,
        updated.age_in_days,
        updated.weight_kg ?? null,
        updated.length_height_cm ?? null,
        updated.length_measured_lying ? 1 : 0,
        updated.head_circumference_cm ?? null,
        updated.muac_cm ?? null,
        updated.bilateral_oedema ? 1 : 0,
        updated.clinical_notes ?? null,
        id,
      ]
    );

    return updated;
  }

  private rowToVisit(row: unknown[], columns: string[]): Visit {
    const colMap = new Map(columns.map((col, idx) => [col, row[idx]]));

    return {
      id: colMap.get("id") as string,
      child_id: colMap.get("child_id") as string,
      visit_date: colMap.get("visit_date") as string,
      age_in_days: colMap.get("age_in_days") as number,
      weight_kg: (colMap.get("weight_kg") as number | null) ?? null,
      length_height_cm: (colMap.get("length_height_cm") as number | null) ?? null,
      length_measured_lying: colMap.get("length_measured_lying") === 1,
      head_circumference_cm: (colMap.get("head_circumference_cm") as number | null) ?? null,
      muac_cm: (colMap.get("muac_cm") as number | null) ?? null,
      bilateral_oedema: colMap.get("bilateral_oedema") === 1,
      clinical_notes: (colMap.get("clinical_notes") as string | null) ?? null,
      created_at: colMap.get("created_at") as string,
    };
  }
}
