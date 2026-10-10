import { describe, it, expect, beforeEach } from "vitest";
import { createInMemoryDatabase, type Database } from "@/lib/db/repositories";

describe("InMemoryDatabase Repositories", () => {
  let db: Database;

  beforeEach(() => {
    db = createInMemoryDatabase();
  });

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

  it("creates and retrieves visits for a child", async () => {
    await db.visits.create({
      id: "synthetic-visit-001",
      child_id: "synthetic-child-001",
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

    const visits = await db.visits.findByChildId("synthetic-child-001");
    expect(visits).toHaveLength(1);
    expect(visits[0].length_measured_lying).toBe(true);
  });

  it("stores and queries indicator results in long format with reference version", async () => {
    await db.indicatorResults.createMany([
      {
        id: "synthetic-ir-001",
        visit_id: "synthetic-visit-001",
        child_id: "synthetic-child-001",
        indicator: "wfa",
        z_score: 0,
        classification: "synthetic_placeholder",
        reference_version: "2006.1",
      },
      {
        id: "synthetic-ir-002",
        visit_id: "synthetic-visit-001",
        child_id: "synthetic-child-001",
        indicator: "haz",
        z_score: 0,
        classification: "synthetic_placeholder",
        reference_version: "2006.1",
      },
    ]);

    const results = await db.indicatorResults.findByVisitId("synthetic-visit-001");
    expect(results).toHaveLength(2);
    expect(results[0].reference_version).toBe("2006.1");
  });

  it("persists administered vaccine records only", async () => {
    await db.immunizations.create({
      id: "synthetic-imm-001",
      child_id: "synthetic-child-001",
      vaccine_code: "SYNTHETIC_VAX",
      dose_number: 1,
      date_administered: "2000-01-02",
      batch_number: "SYNTH-000",
      facility_name: "SYNTHETIC_FACILITY",
    });

    const records = await db.immunizations.findByChildId("synthetic-child-001");
    expect(records).toHaveLength(1);
    expect(records[0].vaccine_code).toBe("SYNTHETIC_VAX");
  });

  it("stores and retrieves settings", async () => {
    await db.settings.set("app_language", "sw");
    const lang = await db.settings.get("app_language");
    expect(lang).toBe("sw");
  });
});
