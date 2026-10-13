import { describe, expect, it } from "vitest";
import { createInMemoryDatabase } from "@/lib/db/repositories";
import {
  readReminderSettings,
  setBatteryGuidanceSeen,
  getLastReminderSyncAt,
  setLastReminderSyncAt,
  setReminderLanguage,
  setRemindersEnabled,
  setShowChildName,
} from "@/lib/reminders/settings";

describe("typed reminder settings", () => {
  it("uses defaults and reads the existing legacy language key", async () => {
    const database = createInMemoryDatabase();
    expect(await readReminderSettings(database.settings)).toEqual({
      remindersEnabled: true,
      showChildName: false,
      language: "en",
      batteryGuidanceSeen: false,
    });

    await database.settings.set("app_language", "sw");
    expect((await readReminderSettings(database.settings)).language).toBe("sw");
  });

  it("persists typed values without a schema migration", async () => {
    const database = createInMemoryDatabase();
    await setReminderLanguage(database.settings, "sw");
    await setRemindersEnabled(database.settings, false);
    await setShowChildName(database.settings, true);
    await setBatteryGuidanceSeen(database.settings, true);
    await setLastReminderSyncAt(database.settings, "2026-10-13T08:00:00.000Z");

    expect(await readReminderSettings(database.settings)).toEqual({
      remindersEnabled: false,
      showChildName: true,
      language: "sw",
      batteryGuidanceSeen: true,
    });
    expect(await getLastReminderSyncAt(database.settings)).toBe("2026-10-13T08:00:00.000Z");
  });
});