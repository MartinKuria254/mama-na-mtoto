import { NotFoundError } from "../driver";
import type { Database } from "../repositories";
import type { MilestoneAnswer } from "../schema";

export class DevelopmentMilestoneService {
  constructor(private readonly database: Database) {}

  async setAnswer(
    childId: string,
    milestoneCode: string,
    answer: MilestoneAnswer,
    observedDate?: string | null,
    note?: string | null
  ) {
    return this.database.milestoneObservations.upsert({
      child_id: childId,
      milestone_code: milestoneCode,
      answer,
      observed_date: observedDate,
      note,
    });
  }

  async clearAnswer(childId: string, milestoneCode: string): Promise<boolean> {
    return this.database.milestoneObservations.delete(childId, milestoneCode);
  }

  async setLostSkill(childId: string, checkpointMonths: number, value: boolean): Promise<void> {
    await this.database.milestoneCheckpoints.setLostSkill(childId, checkpointMonths, value);
  }

  async getDevelopmentBundle(childId: string) {
    const child = await this.database.children.findById(childId);
    if (!child) throw new NotFoundError("Child not found");
    const [observations, checkpoints] = await Promise.all([
      this.database.milestoneObservations.findByChildId(childId),
      this.database.milestoneCheckpoints.findByChildId(childId),
    ]);
    return { child, observations, checkpoints };
  }
}
