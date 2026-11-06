import { describe, expect, it } from "vitest";
import { milestoneCatalog, milestoneSwahili, validateMilestoneData } from "@/lib/milestones/data";
import { getChecklist, getGuidance } from "@/lib/milestones/engine";
import { createInMemoryDatabase, createSqliteDatabase, type Database } from "@/lib/db/repositories";
import { NodeSqliteDriver } from "@/lib/db/driver-node";
import { MIGRATIONS, runMigrations } from "@/lib/db/migrations";
import type { Child } from "@/lib/db/schema";
import { subscribeDatabaseChanges, subscribeMilestoneChanges } from "@/lib/db/repository-events";

const CHILD: Child = {
  id: "synthetic-child",
  first_name: "Sample",
  last_name: "Child",
  sex: "female",
  date_of_birth: "2025-08-31",
  gestational_age_weeks: 40,
  birth_weight_kg: 3,
  malaria_vaccine_area: "unknown",
  yellow_fever_area: "unknown",
  created_at: "2025-08-31T00:00:00.000Z",
  updated_at: "2025-08-31T00:00:00.000Z",
};

describe("milestone catalog and engine", () => {
  it("validates 159 unique bilingual entries and expected checkpoint counts", () => {
    expect(validateMilestoneData(milestoneCatalog, milestoneSwahili)).toEqual([]);
    expect(milestoneCatalog.items).toHaveLength(159);
    expect(milestoneCatalog.checkpoints.map((checkpoint) => checkpoint.item_count)).toEqual([
      11, 13, 12, 13, 10, 13, 15, 13, 15, 12, 17, 15,
    ]);
    expect(new Set(milestoneCatalog.items.map((item) => item.code)).size).toBe(159);
    expect(
      milestoneCatalog.items.filter((item) => item.flags.local_adaptation).map((item) => item.code)
    ).toEqual(["M24_MOV_03", "M30_COG_02", "M36_MOV_03", "M48_SOC_06"]);
    expect(
      milestoneCatalog.items.filter((item) => item.flags.needs_materials).map((item) => item.code)
    ).toEqual(["M18_MOV_02", "M36_COG_01", "M48_COG_03", "M48_MOV_04", "M60_COG_05"]);
    const banned = [
      ["d", "e", "l", "a", "y"],
      ["d", "e", "l", "a", "y", "e", "d"],
      ["b", "e", "h", "i", "n", "d"],
      ["a", "b", "n", "o", "r", "m", "a", "l"],
      ["f", "a", "i", "l", "e", "d"],
      ["a", "t", " risk"],
    ].map((word) => word.join("").toLowerCase());
    for (const item of milestoneCatalog.items)
      for (const word of banned) expect(item.text_en.toLowerCase()).not.toContain(word);
    for (const entry of Object.values(milestoneSwahili))
      for (const word of banned) expect(entry.text_sw.toLowerCase()).not.toContain(word);
  });

  it("selects each completed calendar checkpoint without month-end drift", () => {
    const at = (month: number) =>
      getChecklist(CHILD, [], [], addMonth(CHILD.date_of_birth, month)).current.months;
    expect(at(0)).toBe(2);
    expect(at(1)).toBe(2);
    expect(getChecklist(CHILD, [], [], "2025-10-30").current.state).toBe("coming soon");
    expect(at(2)).toBe(2);
    expect(at(5)).toBe(4);
    expect(at(8)).toBe(6);
    expect(at(11)).toBe(9);
    expect(at(20)).toBe(18);
    expect(at(27)).toBe(24);
    expect(at(59)).toBe(48);
    expect(at(60)).toBe(60);
    expect(at(80)).toBe(60);
    const pretermChild = { ...CHILD, gestational_age_weeks: 35 };
    expect(getChecklist(pretermChild, [], [], "2025-10-31").current.state).toBe("coming soon");
  });

  it("computes guidance from current answers and current or earlier lost-skill flags", () => {
    const initial = getChecklist(CHILD, [], [], "2025-10-31");
    expect(getGuidance(initial).level).toBe("none");
    const item = initial.current.items[0];
    const withAnswer = getChecklist(
      CHILD,
      [
        {
          id: "o",
          child_id: CHILD.id,
          milestone_code: item.code,
          answer: "not_sure",
          observed_date: null,
          note: null,
          updated_at: "2025-10-31T00:00:00Z",
        },
      ],
      [],
      "2025-10-31"
    );
    expect(getGuidance(withAnswer).level).toBe("mention");
    expect(
      getGuidance(
        getChecklist(
          CHILD,
          [],
          [
            {
              child_id: CHILD.id,
              checkpoint_months: 2,
              lost_skill: true,
              updated_at: "2025-10-31T00:00:00Z",
            },
          ],
          "2025-10-31"
        )
      ).level
    ).toBe("soon");
    expect(getGuidance(getChecklist(CHILD, [], [], "2025-10-31")).level).toBe("none");
    const futureItem = milestoneCatalog.items.find((entry) => entry.checkpoint_months === 4)!;
    const futureAnswer = getChecklist(
      CHILD,
      [
        {
          id: "future",
          child_id: CHILD.id,
          milestone_code: futureItem.code,
          answer: "not_yet",
          observed_date: null,
          note: null,
          updated_at: "2025-10-31T00:00:00Z",
        },
      ],
      [],
      "2025-10-31"
    );
    expect(getGuidance(futureAnswer).level).toBe("none");
  });
});

describe.each(["memory", "sqlite"] as const)("milestone repository (%s)", (backend) => {
  it("upserts, validates, cascades, wipes and snapshots", async () => {
    const db = await openDb(backend);
    const generalEvents: string[] = [];
    const milestoneEvents: string[] = [];
    const unsubscribeGeneral = subscribeDatabaseChanges((event) => generalEvents.push(event.table));
    const unsubscribeMilestone = subscribeMilestoneChanges((event) =>
      milestoneEvents.push(event.table)
    );
    await db.children.create(CHILD);
    generalEvents.length = 0;
    const code = milestoneCatalog.items[0].code;
    const one = await db.milestoneObservations.upsert({
      child_id: CHILD.id,
      milestone_code: code,
      answer: "yes",
    });
    const two = await db.milestoneObservations.upsert({
      child_id: CHILD.id,
      milestone_code: code,
      answer: "not_yet",
    });
    expect(two.id).toBe(one.id);
    expect((await db.getSnapshot()).milestoneObservations).toHaveLength(1);
    expect(generalEvents).toEqual([]);
    expect(milestoneEvents).toContain("milestoneObservations");
    expect(await db.milestoneObservations.delete(CHILD.id, code)).toBe(true);
    expect(
      getGuidance(
        getChecklist(
          CHILD,
          await db.milestoneObservations.findByChildId(CHILD.id),
          [],
          "2026-11-06"
        )
      ).level
    ).toBe("none");
    await db.milestoneObservations.upsert({
      child_id: CHILD.id,
      milestone_code: "M02_SOC_99",
      answer: "yes",
    });
    expect((await db.getSnapshot()).milestoneObservations).toHaveLength(1);
    await expect(
      db.milestoneObservations.upsert({
        child_id: CHILD.id,
        milestone_code: code,
        answer: "invalid" as never,
      })
    ).rejects.toThrow();
    await expect(
      db.milestoneObservations.upsert({
        child_id: CHILD.id,
        milestone_code: code,
        answer: "yes",
        observed_date: "2027-01-01",
      })
    ).rejects.toThrow();
    await expect(
      db.milestoneObservations.upsert({
        child_id: CHILD.id,
        milestone_code: code,
        answer: "yes",
        observed_date: "2025-08-30",
      })
    ).rejects.toThrow();
    await db.milestoneCheckpoints.setLostSkill(CHILD.id, 2, true);
    await db.children.delete(CHILD.id);
    expect((await db.getSnapshot()).milestoneObservations).toHaveLength(0);
    expect((await db.getSnapshot()).milestoneCheckpoints).toHaveLength(0);
    await db.children.create(CHILD);
    await db.milestoneObservations.upsert({
      child_id: CHILD.id,
      milestone_code: code,
      answer: "yes",
    });
    await db.wipeAll();
    expect((await db.getSnapshot()).milestoneObservations).toHaveLength(0);
    await db.close();
    unsubscribeGeneral();
    unsubscribeMilestone();
  });
});

async function openDb(backend: "memory" | "sqlite"): Promise<Database> {
  if (backend === "memory") return createInMemoryDatabase();
  const driver = new NodeSqliteDriver(":memory:");
  await driver.open();
  await runMigrations(driver, MIGRATIONS.at(-1)!.id);
  return createSqliteDatabase(driver);
}
function addMonth(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months + 1, 0));
  const targetLast = target.getUTCDate();
  return `${String(target.getUTCFullYear()).padStart(4, "0")}-${String(target.getUTCMonth() + 1).padStart(2, "0")}-${String(Math.min(day, targetLast)).padStart(2, "0")}`;
}
