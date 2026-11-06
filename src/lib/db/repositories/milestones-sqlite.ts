import type { SqlDriver } from "../driver";
import type { MilestoneCheckpointFlag, MilestoneObservation } from "../schema";
import { SqliteChildrenRepository } from "./children-sqlite";
import {
  validateCheckpointMonths,
  validateMilestoneObservation,
  MilestoneValidationError,
  type MilestoneObservationInput,
  type MilestoneObservationsRepository,
  type MilestoneCheckpointsRepository,
  isValidMilestoneCode,
} from "./milestones";

export class SqliteMilestoneObservationsRepository implements MilestoneObservationsRepository {
  private readonly children: SqliteChildrenRepository;

  constructor(private readonly driver: SqlDriver) {
    this.children = new SqliteChildrenRepository(driver);
  }

  async findByChildId(childId: string): Promise<MilestoneObservation[]> {
    const result = await this.driver.query(
      `SELECT id, child_id, milestone_code, answer, observed_date, note, updated_at
       FROM milestone_observations WHERE child_id = ? ORDER BY milestone_code`,
      [childId]
    );
    return result.values.map((row) => this.rowToObservation(row, result.columns));
  }

  async findAll(): Promise<MilestoneObservation[]> {
    const result = await this.driver.query(
      `SELECT id, child_id, milestone_code, answer, observed_date, note, updated_at
       FROM milestone_observations ORDER BY child_id, milestone_code`
    );
    return result.values.map((row) => this.rowToObservation(row, result.columns));
  }

  async upsert(input: MilestoneObservationInput): Promise<MilestoneObservation> {
    const details = await validateMilestoneObservation(input, this.children);
    const existing = await this.driver.query(
      "SELECT id FROM milestone_observations WHERE child_id = ? AND milestone_code = ?",
      [input.child_id, input.milestone_code]
    );
    const id =
      input.id ?? (existing.values.length ? String(existing.values[0][0]) : crypto.randomUUID());
    await this.driver.run(
      `INSERT INTO milestone_observations
       (id, child_id, milestone_code, answer, observed_date, note, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(child_id, milestone_code) DO UPDATE SET
         answer = excluded.answer,
         observed_date = excluded.observed_date,
         note = excluded.note,
         updated_at = excluded.updated_at`,
      [
        id,
        input.child_id,
        input.milestone_code,
        input.answer,
        details.observed_date,
        details.note,
        input.updated_at ?? new Date().toISOString(),
      ]
    );
    const result = await this.driver.query(
      `SELECT id, child_id, milestone_code, answer, observed_date, note, updated_at
       FROM milestone_observations WHERE child_id = ? AND milestone_code = ?`,
      [input.child_id, input.milestone_code]
    );
    return this.rowToObservation(result.values[0], result.columns);
  }

  async delete(childId: string, milestoneCode: string): Promise<boolean> {
    if (!isValidMilestoneCode(milestoneCode)) {
      throw new MilestoneValidationError("INVALID_CODE", "Milestone code format is invalid.");
    }
    const result = await this.driver.run(
      "DELETE FROM milestone_observations WHERE child_id = ? AND milestone_code = ?",
      [childId, milestoneCode]
    );
    return result.changes > 0;
  }

  async clear(): Promise<void> {
    await this.driver.run("DELETE FROM milestone_observations");
  }

  private rowToObservation(row: unknown[], columns: string[]): MilestoneObservation {
    const values = new Map(columns.map((column, index) => [column, row[index]]));
    return {
      id: String(values.get("id")),
      child_id: String(values.get("child_id")),
      milestone_code: String(values.get("milestone_code")),
      answer: values.get("answer") as MilestoneObservation["answer"],
      observed_date: (values.get("observed_date") as string | null) ?? null,
      note: (values.get("note") as string | null) ?? null,
      updated_at: String(values.get("updated_at")),
    };
  }
}

export class SqliteMilestoneCheckpointsRepository implements MilestoneCheckpointsRepository {
  constructor(private readonly driver: SqlDriver) {}

  async findByChildId(childId: string): Promise<MilestoneCheckpointFlag[]> {
    const result = await this.driver.query(
      `SELECT child_id, checkpoint_months, lost_skill, updated_at
       FROM milestone_checkpoints WHERE child_id = ? ORDER BY checkpoint_months`,
      [childId]
    );
    return result.values.map((row) => this.rowToCheckpoint(row, result.columns));
  }

  async findAll(): Promise<MilestoneCheckpointFlag[]> {
    const result = await this.driver.query(
      `SELECT child_id, checkpoint_months, lost_skill, updated_at
       FROM milestone_checkpoints ORDER BY child_id, checkpoint_months`
    );
    return result.values.map((row) => this.rowToCheckpoint(row, result.columns));
  }

  async setLostSkill(
    childId: string,
    checkpointMonths: number,
    lostSkill: boolean,
    updatedAt = new Date().toISOString()
  ): Promise<MilestoneCheckpointFlag> {
    validateCheckpointMonths(checkpointMonths);
    await this.driver.run(
      `INSERT INTO milestone_checkpoints (child_id, checkpoint_months, lost_skill, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(child_id, checkpoint_months) DO UPDATE SET
         lost_skill = excluded.lost_skill,
         updated_at = excluded.updated_at`,
      [childId, checkpointMonths, lostSkill ? 1 : 0, updatedAt]
    );
    return {
      child_id: childId,
      checkpoint_months: checkpointMonths,
      lost_skill: lostSkill,
      updated_at: updatedAt,
    };
  }

  async clear(): Promise<void> {
    await this.driver.run("DELETE FROM milestone_checkpoints");
  }

  private rowToCheckpoint(row: unknown[], columns: string[]): MilestoneCheckpointFlag {
    const values = new Map(columns.map((column, index) => [column, row[index]]));
    return {
      child_id: String(values.get("child_id")),
      checkpoint_months: Number(values.get("checkpoint_months")),
      lost_skill: Number(values.get("lost_skill")) === 1,
      updated_at: String(values.get("updated_at")),
    };
  }
}
