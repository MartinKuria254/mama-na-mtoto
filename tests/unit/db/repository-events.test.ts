import { afterEach, describe, expect, it, vi } from "vitest";
import { createInMemoryDatabase, createSqliteDatabase } from "@/lib/db/repositories";
import { InMemoryChildrenRepository } from "@/lib/db/repositories/children";
import { subscribeDatabaseChanges } from "@/lib/db/repository-events";
import { NodeSqliteDriver } from "@/lib/db/driver-node";
import { MIGRATIONS, runMigrations } from "@/lib/db/migrations";

describe("database repository change events", () => {
  afterEach(() => vi.restoreAllMocks());

  it("emits only after successful writes and excludes reminder bookkeeping", async () => {
    const db = createInMemoryDatabase();
    const events: string[] = [];
    const unsubscribe = subscribeDatabaseChanges((event) => {
      events.push(`${event.table}.${event.operation}`);
    });

    const syntheticChild = {
      id: "SYNTHETIC-child-event-1",
      first_name: "SYNTHETIC_Child",
      last_name: "SYNTHETIC_Family",
      sex: "female" as const,
      date_of_birth: "2026-01-01",
    };
    await db.children.create(syntheticChild);
    await db.children.update(syntheticChild.id, { first_name: "SYNTHETIC_Updated" });
    expect(events).toEqual(["children.create", "children.update"]);

    await db.reminders.replaceAll([]);
    expect(events).toEqual(["children.create", "children.update"]);

    await (db.children as InMemoryChildrenRepository).clear();
    expect(events).toEqual(["children.create", "children.update", "children.clear"]);
    await db.children.create(syntheticChild);

    await expect(
      db.immunizations.create({
        id: "SYNTHETIC-dose-1",
        child_id: syntheticChild.id,
        vaccine_code: "SYNTHETIC_BCG",
        dose_number: 1,
        date_administered: "2026-01-01",
      })
    ).resolves.toBeDefined();
    expect(events).toEqual([
      "children.create",
      "children.update",
      "children.clear",
      "children.create",
      "immunizations.create",
    ]);

    await expect(
      db.immunizations.create({
        id: "SYNTHETIC-dose-duplicate",
        child_id: syntheticChild.id,
        vaccine_code: "SYNTHETIC_BCG",
        dose_number: 1,
        date_administered: "2026-01-02",
      })
    ).rejects.toThrow();
    expect(events).toEqual([
      "children.create",
      "children.update",
      "children.clear",
      "children.create",
      "immunizations.create",
    ]);

    unsubscribe();
  });

  it("emits wipeAll only after it succeeds", async () => {
    const db = createInMemoryDatabase();
    const events: string[] = [];
    const unsubscribe = subscribeDatabaseChanges((event) => events.push(event.operation));
    const wipeAll = vi.spyOn(db, "wipeAll").mockRejectedValueOnce(new Error("rollback"));

    await expect(db.wipeAll()).rejects.toThrow("rollback");
    expect(events).toEqual([]);

    wipeAll.mockRestore();
    await db.wipeAll();
    expect(events).toEqual(["wipeAll"]);
    unsubscribe();
  });

  it("does not emit when a SQLite transaction rolls back", async () => {
    const driver = new NodeSqliteDriver(":memory:");
    await driver.open();
    await runMigrations(driver, MIGRATIONS[MIGRATIONS.length - 1].id);
    const database = await createSqliteDatabase(driver);
    const events: string[] = [];
    const unsubscribe = subscribeDatabaseChanges((event) => events.push(event.operation));

    await expect(
      database.indicatorResults.replaceForVisit("SYNTHETIC_missing_visit", [
        {
          id: "SYNTHETIC_rollback_result",
          visit_id: "SYNTHETIC_missing_visit",
          child_id: "SYNTHETIC_missing_child",
          indicator: "wfa",
          z_score: 0,
          classification: "SYNTHETIC_normal",
          reference_version: "2006.1",
        },
      ])
    ).rejects.toThrow();

    expect(events).toEqual([]);
    unsubscribe();
    await database.close();
  });
});