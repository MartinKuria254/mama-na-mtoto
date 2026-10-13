/**
 * SQLite Immunizations Repository Implementation.
 */

import type { SqlDriver } from "../driver";
import type { Immunization } from "../schema";
import type { ImmunizationsRepository } from "./immunizations";

export class SqliteImmunizationsRepository implements ImmunizationsRepository {
  constructor(private driver: SqlDriver) {}

  async findByChildId(childId: string): Promise<Immunization[]> {
    const result = await this.driver.query(
      "SELECT id, child_id, vaccine_code, dose_number, date_administered, batch_number, facility_name, notes, created_at FROM immunizations WHERE child_id = ? ORDER BY date_administered ASC",
      [childId]
    );

    return result.values.map((row) => this.rowToImmunization(row, result.columns));
  }

  async create(data: Omit<Immunization, "created_at"> & { created_at?: string }): Promise<Immunization> {
    const immunization: Immunization = {
      ...data,
      created_at: data.created_at ?? new Date().toISOString(),
    };

    await this.driver.run(
      `INSERT INTO immunizations (id, child_id, vaccine_code, dose_number, date_administered, batch_number, facility_name, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        immunization.id,
        immunization.child_id,
        immunization.vaccine_code,
        immunization.dose_number,
        immunization.date_administered,
        immunization.batch_number ?? null,
        immunization.facility_name ?? null,
        immunization.notes ?? null,
        immunization.created_at,
      ]
    );

    return immunization;
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.driver.run("DELETE FROM immunizations WHERE id = ?", [id]);
    return result.changes > 0;
  }

  /**
   * Deletes an immunization record by child, vaccine code, and dose number.
   * This is the "undo" operation for mistaken entries.
   */
  async deleteRecord(childId: string, vaccineCode: string, doseNumber: number): Promise<boolean> {
    const result = await this.driver.run(
      "DELETE FROM immunizations WHERE child_id = ? AND vaccine_code = ? AND dose_number = ?",
      [childId, vaccineCode, doseNumber]
    );
    return result.changes > 0;
  }

  async clear(): Promise<void> {
    await this.driver.run("DELETE FROM immunizations");
  }

  private rowToImmunization(row: unknown[], columns: string[]): Immunization {
    const colMap = new Map(columns.map((col, idx) => [col, row[idx]]));

    return {
      id: colMap.get("id") as string,
      child_id: colMap.get("child_id") as string,
      vaccine_code: colMap.get("vaccine_code") as string,
      dose_number: colMap.get("dose_number") as number,
      date_administered: colMap.get("date_administered") as string,
      batch_number: (colMap.get("batch_number") as string | null) ?? null,
      facility_name: (colMap.get("facility_name") as string | null) ?? null,
      notes: (colMap.get("notes") as string | null) ?? null,
      created_at: colMap.get("created_at") as string,
    };
  }
}
