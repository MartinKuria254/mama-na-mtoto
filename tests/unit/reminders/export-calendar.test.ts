import { describe, expect, it, vi } from "vitest";
import { createInMemoryDatabase } from "@/lib/db/repositories";
import { exportCalendar } from "@/lib/reminders/exportCalendar";
import { getKepiSchedule } from "@/lib/kepi/schedule";

async function addSyntheticChild(
  database: ReturnType<typeof createInMemoryDatabase>,
  id: string,
  firstName: string
) {
  await database.children.create({
    id,
    first_name: firstName,
    last_name: "SYNTHETIC_Family",
    sex: "female",
    date_of_birth: "2025-10-01",
  });
}

describe("stored-data calendar export", () => {
  it("exports only the selected child or all stored children", async () => {
    const database = createInMemoryDatabase();
    await addSyntheticChild(database, "SYNTHETIC-child-a", "SYNTHETIC_Amani");
    await addSyntheticChild(database, "SYNTHETIC-child-b", "SYNTHETIC_Nia");
    const downloads: string[] = [];
    const downloadWeb = vi.fn((_filename: string, content: string) => downloads.push(content));

    const selected = await exportCalendar(
      database,
      { type: "child", childId: "SYNTHETIC-child-a" },
      false,
      { platform: "web", downloadWeb }
    );
    const all = await exportCalendar(database, { type: "all" }, false, {
      platform: "web",
      downloadWeb,
    });

    expect(selected.status).toBe("downloaded");
    expect(downloads[0]).toContain("UID:SYNTHETIC-child-a-");
    expect(downloads[0]).not.toContain("SYNTHETIC_Nia");
    expect(all.status).toBe("downloaded");
    expect(downloads[1]).toContain("UID:SYNTHETIC-child-b-");
  });

  it("includes the child's name only when explicitly requested", async () => {
    const database = createInMemoryDatabase();
    await addSyntheticChild(database, "SYNTHETIC-child-name", "SYNTHETIC_Mwende");
    const outputs: string[] = [];
    const downloadWeb = (_filename: string, content: string) => outputs.push(content);

    await exportCalendar(database, { type: "child", childId: "SYNTHETIC-child-name" }, false, {
      platform: "web",
      downloadWeb,
    });
    await exportCalendar(database, { type: "child", childId: "SYNTHETIC-child-name" }, true, {
      platform: "web",
      downloadWeb,
    });

    expect(outputs[0]).not.toContain("SYNTHETIC_Mwende");
    expect(outputs[1]).toContain("SYNTHETIC_Mwende");
  });

  it("returns nothing_to_export without creating or sharing a file", async () => {
    const database = createInMemoryDatabase();
    await addSyntheticChild(database, "SYNTHETIC-empty-child", "SYNTHETIC_Child");
    for (const dose of getKepiSchedule().doses) {
      await database.immunizations.create({
        id: `SYNTHETIC-administered-${dose.code}`,
        child_id: "SYNTHETIC-empty-child",
        vaccine_code: dose.code,
        dose_number: dose.dose_number,
        date_administered: "2026-01-01",
      });
    }
    const shareNative = vi.fn(async () => {});
    const result = await exportCalendar(
      database,
      { type: "child", childId: "SYNTHETIC-empty-child" },
      false,
      { platform: "native", shareNative }
    );

    expect(result).toEqual({ status: "nothing_to_export", eventCount: 0 });
    expect(shareNative).not.toHaveBeenCalled();
  });

  it("retains stable UIDs across repeated exports", async () => {
    const database = createInMemoryDatabase();
    await addSyntheticChild(database, "SYNTHETIC-child-uid", "SYNTHETIC_Child");
    const outputs: string[] = [];
    const downloadWeb = (_filename: string, content: string) => outputs.push(content);

    await exportCalendar(database, { type: "child", childId: "SYNTHETIC-child-uid" }, false, {
      platform: "web",
      downloadWeb,
    });
    await exportCalendar(database, { type: "child", childId: "SYNTHETIC-child-uid" }, false, {
      platform: "web",
      downloadWeb,
    });

    const firstUids = outputs[0].match(/^UID:.*$/gm);
    const secondUids = outputs[1].match(/^UID:.*$/gm);
    expect(firstUids).toEqual(secondUids);
  });
});