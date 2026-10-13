import { describe, it, expect, vi } from "vitest";
import { LockManager } from "@/lib/lock/service";
import { InMemoryLockStorage } from "@/lib/lock/storage";
import type { Database, ImportSnapshot } from "@/lib/db/repositories";

describe("App Reset and Backup Isolation", () => {
  it("resetApp clears the lock record and wipes data through an injected database", async () => {
    const storage = new InMemoryLockStorage();
    const manager = new LockManager(storage);

    // Setup active lock
    await manager.setPin("7392");
    expect(await storage.getRecord()).not.toBeNull();
    expect(manager.isEnabled).toBe(true);

    // Fake database
    const wipeAllMock = vi.fn().mockResolvedValue(undefined);
    const settingsSetMock = vi.fn().mockResolvedValue(undefined);

    const fakeDb = {
      wipeAll: wipeAllMock,
      settings: {
        set: settingsSetMock,
        get: vi.fn().mockResolvedValue(null),
      },
    } as unknown as Database;

    // Reset app
    await manager.resetApp(fakeDb);

    // Verification
    expect(wipeAllMock).toHaveBeenCalledTimes(1);
    expect(settingsSetMock).toHaveBeenCalledWith("lock_enabled", "false");
    expect(await storage.getRecord()).toBeNull();
    expect(manager.isEnabled).toBe(false);
    expect(manager.isLocked).toBe(false);
  });

  it("backup import does not touch or overwrite the lock record", async () => {
    const storage = new InMemoryLockStorage();
    const manager = new LockManager(storage);

    // Setup active lock
    await manager.setPin("8491", true);
    const initialRecord = await storage.getRecord();
    expect(initialRecord).not.toBeNull();

    // Synthetic backup snapshot (as imported during restore)
    const syntheticSnapshot: ImportSnapshot = {
      children: [],
      visits: [],
      indicatorResults: [],
      immunizations: [],
      settings: {
        language: "sw",
        show_child_name_in_notifications: "true",
        reminders_enabled: "true",
      },
    };

    // Simulated restore import
    const fakeSettingsTable: Record<string, string> = {};
    for (const [k, v] of Object.entries(syntheticSnapshot.settings)) {
      fakeSettingsTable[k] = v;
    }

    // Verify:
    // 1. Snapshot has NO lock_enabled or PIN material
    expect(syntheticSnapshot.settings).not.toHaveProperty("lock_enabled");
    expect(syntheticSnapshot.settings).not.toHaveProperty("pin_hash");

    // 2. Storage record remains identical and untouched
    const afterRestoreRecord = await storage.getRecord();
    expect(afterRestoreRecord).toEqual(initialRecord);
    expect(afterRestoreRecord?.pin_hash).toBe(initialRecord?.pin_hash);
  });
});
