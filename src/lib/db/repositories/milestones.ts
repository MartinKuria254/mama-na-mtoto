import type { MilestoneAnswer, MilestoneCheckpointFlag, MilestoneObservation } from "../schema";
import type { ChildrenRepository } from "./children";

export const MILESTONE_CHECKPOINT_MONTHS = [2, 4, 6, 9, 12, 15, 18, 24, 30, 36, 48, 60] as const;
const MILESTONE_CODE_PATTERN =
  /^M(?:02|04|06|09|12|15|18|24|30|36|48|60)_(?:SOC|LAN|COG|MOV)_\d{2}$/;
const VALID_ANSWERS = new Set<MilestoneAnswer>(["yes", "not_yet", "not_sure"]);

export type MilestoneValidationCode =
  | "CHILD_NOT_FOUND"
  | "INVALID_ANSWER"
  | "INVALID_CODE"
  | "INVALID_DATE"
  | "DATE_IN_FUTURE"
  | "DATE_BEFORE_BIRTH"
  | "NOTE_TOO_LONG"
  | "INVALID_CHECKPOINT";

export class MilestoneValidationError extends Error {
  constructor(
    readonly code: MilestoneValidationCode,
    message: string
  ) {
    super(message);
    this.name = "MilestoneValidationError";
  }
}

export interface MilestoneObservationInput {
  id?: string;
  child_id: string;
  milestone_code: string;
  answer: MilestoneAnswer;
  observed_date?: string | null;
  note?: string | null;
  updated_at?: string;
}

export interface MilestoneObservationsRepository {
  findByChildId(childId: string): Promise<MilestoneObservation[]>;
  findAll(): Promise<MilestoneObservation[]>;
  upsert(input: MilestoneObservationInput): Promise<MilestoneObservation>;
  delete(childId: string, milestoneCode: string): Promise<boolean>;
  clear(): Promise<void>;
}

export interface MilestoneCheckpointsRepository {
  findByChildId(childId: string): Promise<MilestoneCheckpointFlag[]>;
  findAll(): Promise<MilestoneCheckpointFlag[]>;
  setLostSkill(
    childId: string,
    checkpointMonths: number,
    lostSkill: boolean,
    updatedAt?: string
  ): Promise<MilestoneCheckpointFlag>;
  clear(): Promise<void>;
}

export function isValidMilestoneCode(code: string): boolean {
  return MILESTONE_CODE_PATTERN.test(code);
}

export function isValidMilestoneDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const [year, month, day] = date.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function localDateString(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export async function validateMilestoneObservation(
  input: MilestoneObservationInput,
  children: Pick<ChildrenRepository, "findById">,
  today = localDateString()
): Promise<{ observed_date: string | null; note: string | null }> {
  if (!VALID_ANSWERS.has(input.answer)) {
    throw new MilestoneValidationError("INVALID_ANSWER", "Choose a supported milestone answer.");
  }
  if (!isValidMilestoneCode(input.milestone_code)) {
    throw new MilestoneValidationError("INVALID_CODE", "Milestone code format is invalid.");
  }
  const note = input.note ?? null;
  if (note !== null && (typeof note !== "string" || note.length > 280)) {
    throw new MilestoneValidationError("NOTE_TOO_LONG", "Notes can contain up to 280 characters.");
  }
  const observedDate = input.observed_date ?? null;
  const child = await children.findById(input.child_id);
  if (!child) {
    throw new MilestoneValidationError("CHILD_NOT_FOUND", "Child record was not found.");
  }
  if (observedDate !== null) {
    if (!isValidMilestoneDate(observedDate)) {
      throw new MilestoneValidationError("INVALID_DATE", "Date must use YYYY-MM-DD format.");
    }
    if (observedDate > today) {
      throw new MilestoneValidationError("DATE_IN_FUTURE", "Date cannot be in the future.");
    }
    if (observedDate < child.date_of_birth) {
      throw new MilestoneValidationError(
        "DATE_BEFORE_BIRTH",
        "Date cannot be before the child's date of birth."
      );
    }
  }
  return { observed_date: observedDate, note };
}

export function validateCheckpointMonths(months: number): void {
  if (!(MILESTONE_CHECKPOINT_MONTHS as readonly number[]).includes(months)) {
    throw new MilestoneValidationError("INVALID_CHECKPOINT", "Checkpoint month is invalid.");
  }
}

export class InMemoryMilestoneObservationsRepository implements MilestoneObservationsRepository {
  private readonly items = new Map<string, MilestoneObservation>();

  constructor(private readonly children: Pick<ChildrenRepository, "findById">) {}

  async findByChildId(childId: string): Promise<MilestoneObservation[]> {
    return [...this.items.values()]
      .filter((item) => item.child_id === childId)
      .sort((a, b) => a.milestone_code.localeCompare(b.milestone_code));
  }

  async findAll(): Promise<MilestoneObservation[]> {
    return [...this.items.values()].sort((a, b) =>
      `${a.child_id}:${a.milestone_code}`.localeCompare(`${b.child_id}:${b.milestone_code}`)
    );
  }

  async upsert(input: MilestoneObservationInput): Promise<MilestoneObservation> {
    const details = await validateMilestoneObservation(input, this.children);
    const key = `${input.child_id}:${input.milestone_code}`;
    const existing = this.items.get(key);
    const observation: MilestoneObservation = {
      id: input.id ?? existing?.id ?? crypto.randomUUID(),
      child_id: input.child_id,
      milestone_code: input.milestone_code,
      answer: input.answer,
      observed_date: details.observed_date,
      note: details.note,
      updated_at: input.updated_at ?? new Date().toISOString(),
    };
    this.items.set(key, observation);
    return observation;
  }

  async delete(childId: string, milestoneCode: string): Promise<boolean> {
    return this.items.delete(`${childId}:${milestoneCode}`);
  }

  async clear(): Promise<void> {
    this.items.clear();
  }

  deleteForChild(childId: string): void {
    for (const [key, item] of this.items) {
      if (item.child_id === childId) this.items.delete(key);
    }
  }
}

export class InMemoryMilestoneCheckpointsRepository implements MilestoneCheckpointsRepository {
  private readonly items = new Map<string, MilestoneCheckpointFlag>();

  async findByChildId(childId: string): Promise<MilestoneCheckpointFlag[]> {
    return [...this.items.values()]
      .filter((item) => item.child_id === childId)
      .sort((a, b) => a.checkpoint_months - b.checkpoint_months);
  }

  async findAll(): Promise<MilestoneCheckpointFlag[]> {
    return [...this.items.values()].sort((a, b) =>
      `${a.child_id}:${a.checkpoint_months}`.localeCompare(`${b.child_id}:${b.checkpoint_months}`)
    );
  }

  async setLostSkill(
    childId: string,
    checkpointMonths: number,
    lostSkill: boolean,
    updatedAt = new Date().toISOString()
  ): Promise<MilestoneCheckpointFlag> {
    validateCheckpointMonths(checkpointMonths);
    const key = `${childId}:${checkpointMonths}`;
    const checkpoint: MilestoneCheckpointFlag = {
      child_id: childId,
      checkpoint_months: checkpointMonths,
      lost_skill: lostSkill,
      updated_at: updatedAt,
    };
    this.items.set(key, checkpoint);
    return checkpoint;
  }

  async clear(): Promise<void> {
    this.items.clear();
  }

  deleteForChild(childId: string): void {
    for (const [key, item] of this.items) {
      if (item.child_id === childId) this.items.delete(key);
    }
  }
}
