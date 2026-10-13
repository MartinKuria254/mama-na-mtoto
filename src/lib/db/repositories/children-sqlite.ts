/**
 * SQLite Children Repository Implementation.
 *
 * Implements ChildrenRepository using SqlDriver abstraction.
 * Works identically on both Node test driver and Capacitor native driver.
 */

import type { SqlDriver } from "../driver";
import type { Child } from "../schema";
import type { ChildrenRepository, CreateChildInput } from "./children";

export class SqliteChildrenRepository implements ChildrenRepository {
  constructor(private driver: SqlDriver) {}

  async findById(id: string): Promise<Child | null> {
    const result = await this.driver.query(
      "SELECT id, first_name, last_name, sex, date_of_birth, gestational_age_weeks, birth_weight_kg, birth_length_cm, birth_head_circumference_cm, malaria_vaccine_area, yellow_fever_area, created_at, updated_at FROM children WHERE id = ?",
      [id]
    );

    if (result.values.length === 0) {
      return null;
    }

    return this.rowToChild(result.values[0], result.columns);
  }

  async findAll(): Promise<Child[]> {
    const result = await this.driver.query(
      "SELECT id, first_name, last_name, sex, date_of_birth, gestational_age_weeks, birth_weight_kg, birth_length_cm, birth_head_circumference_cm, malaria_vaccine_area, yellow_fever_area, created_at, updated_at FROM children ORDER BY created_at DESC"
    );

    return result.values.map((row) => this.rowToChild(row, result.columns));
  }

  async create(data: CreateChildInput): Promise<Child> {
    const now = new Date().toISOString();
    const child: Child = {
      ...data,
      gestational_age_weeks: data.gestational_age_weeks ?? 40,
      birth_weight_kg: data.birth_weight_kg ?? 0,
      malaria_vaccine_area: data.malaria_vaccine_area ?? "unknown",
      yellow_fever_area: data.yellow_fever_area ?? "unknown",
      created_at: data.created_at ?? now,
      updated_at: data.updated_at ?? now,
    };

    await this.driver.run(
      `INSERT INTO children (id, first_name, last_name, sex, date_of_birth, gestational_age_weeks, birth_weight_kg, birth_length_cm, birth_head_circumference_cm, malaria_vaccine_area, yellow_fever_area, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        child.id,
        child.first_name,
        child.last_name,
        child.sex,
        child.date_of_birth,
        child.gestational_age_weeks,
        child.birth_weight_kg,
        child.birth_length_cm ?? null,
        child.birth_head_circumference_cm ?? null,
        child.malaria_vaccine_area,
        child.yellow_fever_area,
        child.created_at,
        child.updated_at,
      ]
    );

    return child;
  }

  async update(id: string, updates: Partial<Omit<Child, "id" | "created_at">>): Promise<Child | null> {
    const existing = await this.findById(id);
    if (!existing) {
      return null;
    }

    const updated: Child = {
      ...existing,
      ...updates,
      updated_at: new Date().toISOString(),
    };

    await this.driver.run(
      `UPDATE children
       SET first_name = ?, last_name = ?, sex = ?, date_of_birth = ?, gestational_age_weeks = ?,
           birth_weight_kg = ?, birth_length_cm = ?, birth_head_circumference_cm = ?,
           malaria_vaccine_area = ?, yellow_fever_area = ?, updated_at = ?
       WHERE id = ?`,
      [
        updated.first_name,
        updated.last_name,
        updated.sex,
        updated.date_of_birth,
        updated.gestational_age_weeks,
        updated.birth_weight_kg,
        updated.birth_length_cm ?? null,
        updated.birth_head_circumference_cm ?? null,
        updated.malaria_vaccine_area,
        updated.yellow_fever_area,
        updated.updated_at,
        id,
      ]
    );

    return updated;
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.driver.run("DELETE FROM children WHERE id = ?", [id]);
    return result.changes > 0;
  }

  private rowToChild(row: unknown[], columns: string[]): Child {
    const colMap = new Map(columns.map((col, idx) => [col, row[idx]]));

    return {
      id: colMap.get("id") as string,
      first_name: colMap.get("first_name") as string,
      last_name: colMap.get("last_name") as string,
      sex: colMap.get("sex") as "male" | "female",
      date_of_birth: colMap.get("date_of_birth") as string,
      gestational_age_weeks: colMap.get("gestational_age_weeks") as number,
      birth_weight_kg: colMap.get("birth_weight_kg") as number,
      birth_length_cm: colMap.get("birth_length_cm") as number | null,
      birth_head_circumference_cm: colMap.get("birth_head_circumference_cm") as number | null,
      malaria_vaccine_area: colMap.get("malaria_vaccine_area") as "yes" | "no" | "unknown",
      yellow_fever_area: colMap.get("yellow_fever_area") as "yes" | "no" | "unknown",
      created_at: colMap.get("created_at") as string,
      updated_at: colMap.get("updated_at") as string,
    };
  }
}
