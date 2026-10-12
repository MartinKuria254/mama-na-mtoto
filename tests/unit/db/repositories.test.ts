import { describe, it, expect, beforeEach } from "vitest";
import { createInMemoryDatabase, createSqliteDatabase, type Database } from "@/lib/db/repositories";
import { NodeSqliteDriver } from "@/lib/db/driver-node";
import { runMigrations, MIGRATIONS } from "@/lib/db/migrations";

/**
 * Shared contract tests for repository implementations.
 *
 * Tests are parameterized over both in-memory and SQLite implementations
 * to ensure behavioral consistency.
 */

async function createTestDatabase(useSqlite: boolean): Promise<Database> {
  if (useSqlite) {
    const driver = new NodeSqliteDriver(":memory:");
    await driver.open();
    await runMigrations(driver, MIGRATIONS[MIGRATIONS.length - 1].id);
    return createSqliteDatabase(driver);
  }
  return createInMemoryDatabase();
}

describe("Repository Contract Tests", () => {
  describe("InMemoryDatabase", () => {
    runRepositoryTests(false);
  });

  describe("SqliteDatabase (Node test driver)", () => {
    runRepositoryTests(true);
  });
});

function runRepositoryTests(useSqlite: boolean) {
  let db: Database;

  beforeEach(async () => {
    db = await createTestDatabase(useSqlite);
  });

  describe("ChildrenRepository", () => {
    it("creates, reads, and updates a child record", async () => {
      // SYNTHETIC fixture only — not a real or realistic child health record.
      const child = await db.children.create({
        id: "synthetic-child-001",
        first_name: "SYNTHETIC",
        last_name: "FIXTURE",
        sex: "female",
        date_of_birth: "2000-01-01",
        gestational_age_weeks: 40,
        birth_weight_kg: 1,
        birth_length_cm: 1,
        birth_head_circumference_cm: 1,
        malaria_vaccine_area: "unknown",
        yellow_fever_area: "unknown",
      });

      expect(child.first_name).toBe("SYNTHETIC");
      expect(child.gestational_age_weeks).toBe(40);
      expect(child.birth_weight_kg).toBe(1);

      const found = await db.children.findById("synthetic-child-001");
      expect(found).not.toBeNull();
      expect(found?.last_name).toBe("FIXTURE");

      const updated = await db.children.update("synthetic-child-001", {
        birth_weight_kg: 1.25,
      });
      expect(updated?.birth_weight_kg).toBe(1.25);
    });

    it("defaults area flags to unknown", async () => {
      const child = await db.children.create({
        id: "synthetic-child-002",
        first_name: "SYNTHETIC",
        last_name: "FIXTURE",
        sex: "male",
        date_of_birth: "2000-01-01",
        gestational_age_weeks: 40,
        birth_weight_kg: 1,
      });

      expect(child.malaria_vaccine_area).toBe("unknown");
      expect(child.yellow_fever_area).toBe("unknown");
    });

    it("deletes a child record", async () => {
      await db.children.create({
        id: "synthetic-child-003",
        first_name: "SYNTHETIC",
        last_name: "FIXTURE",
        sex: "female",
        date_of_birth: "2000-01-01",
        gestational_age_weeks: 40,
        birth_weight_kg: 1,
      });

      const deleted = await db.children.delete("synthetic-child-003");
      expect(deleted).toBe(true);

      const found = await db.children.findById("synthetic-child-003");
      expect(found).toBeNull();
    });

    it("lists children ordered by created_at DESC", async () => {
      await db.children.create({
        id: "synthetic-child-004",
        first_name: "FIRST",
        last_name: "FIXTURE",
        sex: "female",
        date_of_birth: "2000-01-01",
        gestational_age_weeks: 40,
        birth_weight_kg: 1,
      });

      await new Promise((resolve) => setTimeout(resolve, 10)); // Small delay

      await db.children.create({
        id: "synthetic-child-005",
        first_name: "SECOND",
        last_name: "FIXTURE",
        sex: "female",
        date_of_birth: "2000-01-01",
        gestational_age_weeks: 40,
        birth_weight_kg: 1,
      });

      const children = await db.children.findAll();
      expect(children).toHaveLength(2);
      expect(children[0].first_name).toBe("SECOND");
      expect(children[1].first_name).toBe("FIRST");
    });
  });

  describe("VisitsRepository", () => {
    beforeEach(async () => {
      await db.children.create({
        id: "synthetic-child-006",
        first_name: "SYNTHETIC",
        last_name: "FIXTURE",
        sex: "female",
        date_of_birth: "2000-01-01",
        gestational_age_weeks: 40,
        birth_weight_kg: 1,
      });
    });

    it("creates and retrieves visits for a child", async () => {
      await db.visits.create({
        id: "synthetic-visit-001",
        child_id: "synthetic-child-006",
        visit_date: "2000-02-01",
        age_in_days: 31,
        weight_kg: 1,
        length_height_cm: 1,
        length_measured_lying: true,
        head_circumference_cm: 1,
        muac_cm: 1,
        bilateral_oedema: false,
        clinical_notes: "SYNTHETIC visit fixture",
      });

      const visits = await db.visits.findByChildId("synthetic-child-006");
      expect(visits).toHaveLength(1);
      expect(visits[0].length_measured_lying).toBe(true);
    });

    it("updates a visit record", async () => {
      await db.visits.create({
        id: "synthetic-visit-002",
        child_id: "synthetic-child-006",
        visit_date: "2000-02-01",
        age_in_days: 31,
        weight_kg: 1,
        length_height_cm: 1,
        length_measured_lying: true,
        bilateral_oedema: false,
      });

      const updated = await db.visits.update("synthetic-visit-002", {
        weight_kg: 1.5,
      });

      expect(updated?.weight_kg).toBe(1.5);
    });

    it("lists visits ordered by visit_date ASC", async () => {
      await db.visits.create({
        id: "synthetic-visit-003",
        child_id: "synthetic-child-006",
        visit_date: "2000-03-01",
        age_in_days: 60,
        weight_kg: 1,
        length_height_cm: 1,
        length_measured_lying: true,
        bilateral_oedema: false,
      });

      await db.visits.create({
        id: "synthetic-visit-004",
        child_id: "synthetic-child-006",
        visit_date: "2000-02-01",
        age_in_days: 31,
        weight_kg: 1,
        length_height_cm: 1,
        length_measured_lying: true,
        bilateral_oedema: false,
      });

      const visits = await db.visits.findByChildId("synthetic-child-006");
      expect(visits).toHaveLength(2);
      expect(visits[0].visit_date).toBe("2000-02-01");
      expect(visits[1].visit_date).toBe("2000-03-01");
    });
  });

  describe("IndicatorResultsRepository", () => {
    beforeEach(async () => {
      await db.children.create({
        id: "synthetic-child-007",
        first_name: "SYNTHETIC",
        last_name: "FIXTURE",
        sex: "female",
        date_of_birth: "2000-01-01",
        gestational_age_weeks: 40,
        birth_weight_kg: 1,
      });

      await db.visits.create({
        id: "synthetic-visit-005",
        child_id: "synthetic-child-007",
        visit_date: "2000-02-01",
        age_in_days: 31,
        weight_kg: 1,
        length_height_cm: 1,
        length_measured_lying: true,
        bilateral_oedema: false,
      });
    });

    it("stores and queries indicator results in long format with reference version", async () => {
      await db.indicatorResults.createMany([
        {
          id: "synthetic-ir-001",
          visit_id: "synthetic-visit-005",
          child_id: "synthetic-child-007",
          indicator: "wfa",
          z_score: 0,
          classification: "synthetic_placeholder",
          reference_version: "2006.1",
        },
        {
          id: "synthetic-ir-002",
          visit_id: "synthetic-visit-005",
          child_id: "synthetic-child-007",
          indicator: "haz",
          z_score: 0,
          classification: "synthetic_placeholder",
          reference_version: "2006.1",
        },
      ]);

      const results = await db.indicatorResults.findByVisitId("synthetic-visit-005");
      expect(results).toHaveLength(2);
      expect(results[0].reference_version).toBe("2006.1");
    });

    it("replaces indicator results for a visit atomically", async () => {
      await db.indicatorResults.createMany([
        {
          id: "synthetic-ir-003",
          visit_id: "synthetic-visit-005",
          child_id: "synthetic-child-007",
          indicator: "wfa",
          z_score: 0,
          classification: "old",
          reference_version: "2006.1",
        },
      ]);

      await db.indicatorResults.replaceForVisit("synthetic-visit-005", [
        {
          id: "synthetic-ir-004",
          visit_id: "synthetic-visit-005",
          child_id: "synthetic-child-007",
          indicator: "wfa",
          z_score: 1,
          classification: "new",
          reference_version: "2006.1",
        },
      ]);

      const results = await db.indicatorResults.findByVisitId("synthetic-visit-005");
      expect(results).toHaveLength(1);
      expect(results[0].classification).toBe("new");
    });
  });

  describe("ImmunizationsRepository", () => {
    beforeEach(async () => {
      await db.children.create({
        id: "synthetic-child-008",
        first_name: "SYNTHETIC",
        last_name: "FIXTURE",
        sex: "female",
        date_of_birth: "2000-01-01",
        gestational_age_weeks: 40,
        birth_weight_kg: 1,
      });
    });

    it("persists administered vaccine records only", async () => {
      await db.immunizations.create({
        id: "synthetic-imm-001",
        child_id: "synthetic-child-008",
        vaccine_code: "SYNTHETIC_VAX",
        dose_number: 1,
        date_administered: "2000-01-02",
        batch_number: "SYNTH-000",
        facility_name: "SYNTHETIC_FACILITY",
      });

      const records = await db.immunizations.findByChildId("synthetic-child-008");
      expect(records).toHaveLength(1);
      expect(records[0].vaccine_code).toBe("SYNTHETIC_VAX");
    });

    it("prevents duplicate doses via UNIQUE constraint", async () => {
      await db.immunizations.create({
        id: "synthetic-imm-002",
        child_id: "synthetic-child-008",
        vaccine_code: "SYNTHETIC_VAX",
        dose_number: 1,
        date_administered: "2000-01-02",
      });

      await expect(
        db.immunizations.create({
          id: "synthetic-imm-003",
          child_id: "synthetic-child-008",
          vaccine_code: "SYNTHETIC_VAX",
          dose_number: 1,
          date_administered: "2000-01-03",
        })
      ).rejects.toThrow();
    });

    it("deletes a dose record by child, vaccine, and dose number", async () => {
      await db.immunizations.create({
        id: "synthetic-imm-004",
        child_id: "synthetic-child-008",
        vaccine_code: "SYNTHETIC_VAX",
        dose_number: 1,
        date_administered: "2000-01-02",
      });

      const deleted = await db.immunizations.deleteRecord("synthetic-child-008", "SYNTHETIC_VAX", 1);
      expect(deleted).toBe(true);

      const records = await db.immunizations.findByChildId("synthetic-child-008");
      expect(records).toHaveLength(0);
    });
  });

  describe("RemindersRepository", () => {
    beforeEach(async () => {
      await db.children.create({
        id: "synthetic-child-009",
        first_name: "SYNTHETIC",
        last_name: "FIXTURE",
        sex: "female",
        date_of_birth: "2000-01-01",
        gestational_age_weeks: 40,
        birth_weight_kg: 1,
      });
    });

    it("replaces all reminders atomically", async () => {
      await db.reminders.create({
        id: "synthetic-rem-001",
        child_id: "synthetic-child-009",
        reminder_type: "immunization",
        target_date: "2000-02-01",
        title: "Old reminder",
        is_acknowledged: false,
      });

      await db.reminders.replaceAll([
        {
          id: "synthetic-rem-002",
          child_id: "synthetic-child-009",
          reminder_type: "immunization",
          target_date: "2000-03-01",
          title: "New reminder",
          is_acknowledged: false,
        },
      ]);

      const reminders = await db.reminders.findByChildId("synthetic-child-009");
      expect(reminders).toHaveLength(1);
      expect(reminders[0].title).toBe("New reminder");
    });

    it("clears all reminders", async () => {
      await db.reminders.create({
        id: "synthetic-rem-003",
        child_id: "synthetic-child-009",
        reminder_type: "immunization",
        target_date: "2000-02-01",
        title: "Reminder",
        is_acknowledged: false,
      });

      await db.reminders.clear();

      const reminders = await db.reminders.findByChildId("synthetic-child-009");
      expect(reminders).toHaveLength(0);
    });
  });

  describe("SettingsRepository", () => {
    it("stores and retrieves settings", async () => {
      await db.settings.set("app_language", "sw");
      const lang = await db.settings.get("app_language");
      expect(lang).toBe("sw");
    });

    it("returns null for missing settings", async () => {
      const value = await db.settings.get("nonexistent");
      expect(value).toBeNull();
    });
  });

  describe("Database operations", () => {
    it("wipes all data in a single transaction", async () => {
      await db.children.create({
        id: "synthetic-child-010",
        first_name: "SYNTHETIC",
        last_name: "FIXTURE",
        sex: "female",
        date_of_birth: "2000-01-01",
        gestational_age_weeks: 40,
        birth_weight_kg: 1,
      });

      await db.settings.set("test", "value");

      await db.wipeAll();

      const children = await db.children.findAll();
      expect(children).toHaveLength(0);

      const settings = await db.settings.getAll();
      expect(Object.keys(settings)).toHaveLength(0);
    });

    it("gets a snapshot of all data", async () => {
      await db.children.create({
        id: "synthetic-child-011",
        first_name: "SYNTHETIC",
        last_name: "FIXTURE",
        sex: "female",
        date_of_birth: "2000-01-01",
        gestational_age_weeks: 40,
        birth_weight_kg: 1,
      });

      const snapshot = await db.getSnapshot();
      expect(snapshot.children).toHaveLength(1);
      expect(snapshot.children[0].first_name).toBe("SYNTHETIC");
    });
  });
}
