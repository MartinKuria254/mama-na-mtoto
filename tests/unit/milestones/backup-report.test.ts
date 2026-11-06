import { describe, expect, it } from "vitest";
import { createInMemoryDatabase } from "@/lib/db/repositories";
import { ChildService } from "@/lib/db/services/child";
import {
  collectBackupData,
  createBackupText,
  decodeBackupText,
  restoreBackupText,
} from "@/lib/export/backup";
import { buildReportModel } from "@/lib/export/reportModel";
import { milestoneCatalog } from "@/lib/milestones/data";
import type { Child } from "@/lib/db/schema";

const childInput = {
  id: "synthetic-milestone-child",
  first_name: "Synthetic",
  last_name: "Child",
  sex: "female" as const,
  date_of_birth: "2025-08-31",
  gestational_age_weeks: 40,
  birth_weight_kg: 3,
};

describe("milestone backup and report integration", () => {
  it("round-trips plain and encrypted backup records and restores older files empty", async () => {
    const db = createInMemoryDatabase();
    await new ChildService(db).createChild(childInput);
    await db.milestoneObservations.upsert({
      child_id: childInput.id,
      milestone_code: milestoneCatalog.items[0].code,
      answer: "yes",
      observed_date: "2025-09-30",
      note: "Synthetic note",
    });
    await db.milestoneCheckpoints.setLostSkill(childInput.id, 2, true);
    const data = await collectBackupData(db);
    for (const password of [undefined, "synthetic-password"]) {
      const text = await createBackupText(data, password, "2026-10-13T12:00:00.000Z");
      const target = createInMemoryDatabase();
      await restoreBackupText(target, text, password);
      expect((await target.getSnapshot()).milestoneObservations[0].note).toBe("Synthetic note");
      expect((await target.getSnapshot()).milestoneCheckpoints[0].lost_skill).toBe(true);
    }
    const legacy = { ...data } as Record<string, unknown>;
    delete legacy.milestone_observations;
    delete legacy.milestone_checkpoints;
    const legacyText = await createBackupText(
      legacy as never,
      undefined,
      "2026-10-13T12:00:00.000Z"
    );
    const restored = await decodeBackupText(legacyText);
    expect(restored.snapshot.milestoneObservations).toEqual([]);
    expect(restored.snapshot.milestoneCheckpoints).toEqual([]);
    const invalid = {
      ...data,
      milestone_observations: [{ ...data.milestone_observations[0], answer: "bad" }],
    };
    const invalidText = await createBackupText(
      invalid as never,
      undefined,
      "2026-10-13T12:00:00.000Z"
    );
    await expect(decodeBackupText(invalidText)).rejects.toThrow();
    expect((await db.getSnapshot()).milestoneObservations).toHaveLength(1);
    await db.close();
  });

  it("adds a sanitized report summary without milestone notes or the hidden name", () => {
    const child: Child = {
      ...childInput,
      created_at: "2025-08-31T00:00:00.000Z",
      updated_at: "2025-08-31T00:00:00.000Z",
      malaria_vaccine_area: "unknown",
      yellow_fever_area: "unknown",
    };
    const code = milestoneCatalog.items.find((item) => item.checkpoint_months === 2)!.code;
    const model = buildReportModel(
      {
        child,
        visits: [],
        indicatorResults: [],
        immunizations: [],
        milestoneObservations: [
          {
            id: "synthetic-observation",
            child_id: child.id,
            milestone_code: code,
            answer: "not_yet",
            observed_date: null,
            note: "PRIVATE_SYNTHETIC_NOTE",
            updated_at: "2025-10-31T00:00:00Z",
          },
        ],
      },
      { includeChildName: false },
      "2025-10-31T12:00:00Z"
    );
    expect(model.development?.checkpoints[0]).toEqual({ months: 2, yesCount: 0, total: 11 });
    const content = JSON.stringify(model);
    expect(content).not.toContain("PRIVATE_SYNTHETIC_NOTE");
    expect(content).not.toContain(child.first_name);
    const modelSw = buildReportModel(
      { child, visits: [], indicatorResults: [], immunizations: [] },
      { language: "sw" },
      "2025-10-31T12:00:00Z"
    );
    expect(modelSw.development?.title).toBe("Ukuaji");
  });
});
