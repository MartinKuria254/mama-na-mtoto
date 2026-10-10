/**
 * Tests for KEPI Schedule Data File.
 *
 * Validates that the schedule JSON matches the transcription from the MOH table.
 */

import { describe, it, expect } from "vitest";
import kepiSchedule from "@/data/kepi_schedule.json";

describe("KEPI Schedule Data File", () => {
  it("has correct schedule version", () => {
    expect(kepiSchedule.schedule_version).toBe("moh-kenya-2023-1");
  });

  it("has source metadata", () => {
    expect(kepiSchedule.source).toBeDefined();
    expect(kepiSchedule.source.authority).toBe("Ministry of Health, Kenya (MOH 216)");
    expect(kepiSchedule.source.table_reference).toContain("Table 2");
  });

  it("has transcription notes", () => {
    expect(Array.isArray(kepiSchedule.transcription_notes)).toBe(true);
    expect(kepiSchedule.transcription_notes.length).toBeGreaterThan(0);
  });

  it("has exactly 28 doses matching the transcription", () => {
    expect(kepiSchedule.doses).toHaveLength(28);
  });

  it("contains all required dose codes from the transcription", () => {
    const expectedCodes = [
      "BCG",
      "OPV_0",
      "OPV_1",
      "PENTA_1",
      "PCV_1",
      "ROTA_1",
      "OPV_2",
      "PENTA_2",
      "PCV_2",
      "ROTA_2",
      "OPV_3",
      "PENTA_3",
      "PCV_3",
      "IPV_1",
      "ROTA_3",
      "VITA_6M",
      "MR_6M_CONDITIONAL",
      "MAL_1",
      "MAL_2",
      "MR_1",
      "YF_1",
      "MAL_3",
      "VITA_12M",
      "MR_2",
      "VITA_18M",
      "MAL_4",
      "HPV_1",
      "HPV_2",
    ];

    const actualCodes = kepiSchedule.doses.map((d) => d.code);
    expect(actualCodes).toEqual(expect.arrayContaining(expectedCodes));
    expect(actualCodes).toHaveLength(expectedCodes.length);
  });

  it("validates dose structure for all entries", () => {
    for (const dose of kepiSchedule.doses) {
      expect(dose).toHaveProperty("code");
      expect(dose).toHaveProperty("vaccine_group");
      expect(dose).toHaveProperty("name");
      expect(dose).toHaveProperty("name_sw");
      expect(dose).toHaveProperty("dose_number");
      expect(dose).toHaveProperty("contact_number");
      expect(dose).toHaveProperty("recommended_age");
      expect(dose).toHaveProperty("min_age");
      expect(dose).toHaveProperty("sex_applicability");
      expect(dose).toHaveProperty("condition");
      expect(dose).toHaveProperty("dosage");
      expect(dose).toHaveProperty("route");
      expect(dose).toHaveProperty("catch_up_allowed");
      expect(dose).toHaveProperty("source_note");

      // Validate age structure
      expect(dose.recommended_age).toHaveProperty("unit");
      expect(dose.recommended_age).toHaveProperty("value");
      expect(["days", "weeks", "months", "years"]).toContain(dose.recommended_age.unit);
      expect(dose.recommended_age.value).toBeGreaterThanOrEqual(0);

      // Validate sex applicability
      expect(["male", "female", "both"]).toContain(dose.sex_applicability);

      // Validate condition
      if (dose.condition !== null) {
        expect(["malaria_area", "yellow_fever_area", "outbreak_or_hiv"]).toContain(dose.condition);
      }

      // Validate Swahili name is null (placeholder for human review)
      expect(dose.name_sw).toBeNull();
    }
  });

  it("validates specific dose codes have correct recommended ages", () => {
    const dosesByCode = Object.fromEntries(kepiSchedule.doses.map((d) => [d.code, d]));

    // Contact 1: At birth
    expect(dosesByCode.BCG.recommended_age).toEqual({ unit: "days", value: 0 });
    expect(dosesByCode.OPV_0.recommended_age).toEqual({ unit: "days", value: 0 });

    // Contact 2: 6 weeks
    expect(dosesByCode.OPV_1.recommended_age).toEqual({ unit: "weeks", value: 6 });
    expect(dosesByCode.PENTA_1.recommended_age).toEqual({ unit: "weeks", value: 6 });
    expect(dosesByCode.PCV_1.recommended_age).toEqual({ unit: "weeks", value: 6 });
    expect(dosesByCode.ROTA_1.recommended_age).toEqual({ unit: "weeks", value: 6 });

    // Contact 3: 10 weeks
    expect(dosesByCode.OPV_2.recommended_age).toEqual({ unit: "weeks", value: 10 });
    expect(dosesByCode.PENTA_2.recommended_age).toEqual({ unit: "weeks", value: 10 });
    expect(dosesByCode.PCV_2.recommended_age).toEqual({ unit: "weeks", value: 10 });
    expect(dosesByCode.ROTA_2.recommended_age).toEqual({ unit: "weeks", value: 10 });

    // Contact 4: 14 weeks
    expect(dosesByCode.OPV_3.recommended_age).toEqual({ unit: "weeks", value: 14 });
    expect(dosesByCode.PENTA_3.recommended_age).toEqual({ unit: "weeks", value: 14 });
    expect(dosesByCode.PCV_3.recommended_age).toEqual({ unit: "weeks", value: 14 });
    expect(dosesByCode.IPV_1.recommended_age).toEqual({ unit: "weeks", value: 14 });
    expect(dosesByCode.ROTA_3.recommended_age).toEqual({ unit: "weeks", value: 14 });

    // Contact 5: 6 months
    expect(dosesByCode.VITA_6M.recommended_age).toEqual({ unit: "months", value: 6 });
    expect(dosesByCode.MR_6M_CONDITIONAL.recommended_age).toEqual({ unit: "months", value: 6 });
    expect(dosesByCode.MAL_1.recommended_age).toEqual({ unit: "months", value: 6 });

    // Contact 6: 7 months
    expect(dosesByCode.MAL_2.recommended_age).toEqual({ unit: "months", value: 7 });

    // Contact 7: 9 months
    expect(dosesByCode.MR_1.recommended_age).toEqual({ unit: "months", value: 9 });
    expect(dosesByCode.YF_1.recommended_age).toEqual({ unit: "months", value: 9 });
    expect(dosesByCode.MAL_3.recommended_age).toEqual({ unit: "months", value: 9 });

    // Contact 8: 12 months
    expect(dosesByCode.VITA_12M.recommended_age).toEqual({ unit: "months", value: 12 });

    // Contact 9: 18 months
    expect(dosesByCode.MR_2.recommended_age).toEqual({ unit: "months", value: 18 });
    expect(dosesByCode.VITA_18M.recommended_age).toEqual({ unit: "months", value: 18 });

    // Contact 10: 24 months
    expect(dosesByCode.MAL_4.recommended_age).toEqual({ unit: "months", value: 24 });

    // Contact 11: 10 years
    expect(dosesByCode.HPV_1.recommended_age).toEqual({ unit: "years", value: 10 });

    // Contact 12: 10.5 years (6 months after HPV_1) - stored as 126 months for calendar arithmetic
    expect(dosesByCode.HPV_2.recommended_age).toEqual({ unit: "months", value: 126 });
  });

  it("validates min_interval_after for doses with dependencies", () => {
    const dosesByCode = Object.fromEntries(kepiSchedule.doses.map((d) => [d.code, d]));

    // OPV_2 should be 28 days after OPV_1 (4 weeks, stored as days per transcription notes)
    expect(dosesByCode.OPV_2.min_interval_after).toEqual({
      dose_code: "OPV_1",
      unit: "days",
      value: 28,
    });

    // PENTA_2 should be 28 days after PENTA_1
    expect(dosesByCode.PENTA_2.min_interval_after).toEqual({
      dose_code: "PENTA_1",
      unit: "days",
      value: 28,
    });

    // MAL_2 has no min_interval_after (not specified in source table)
    expect(dosesByCode.MAL_2.min_interval_after).toBeNull();

    // MR_2 has no min_interval_after (not specified in source table)
    expect(dosesByCode.MR_2.min_interval_after).toBeNull();

    // HPV_2 should be 6 months after HPV_1
    expect(dosesByCode.HPV_2.min_interval_after).toEqual({
      dose_code: "HPV_1",
      unit: "months",
      value: 6,
    });
  });

  it("validates sex-specific vaccines", () => {
    const dosesByCode = Object.fromEntries(kepiSchedule.doses.map((d) => [d.code, d]));

    // HPV vaccines are female-only
    expect(dosesByCode.HPV_1.sex_applicability).toBe("female");
    expect(dosesByCode.HPV_2.sex_applicability).toBe("female");

    // All other vaccines should be both
    const nonHpvDoses = kepiSchedule.doses.filter((d) => !d.code.startsWith("HPV"));
    for (const dose of nonHpvDoses) {
      expect(dose.sex_applicability).toBe("both");
    }
  });

  it("validates condition-specific vaccines", () => {
    const dosesByCode = Object.fromEntries(kepiSchedule.doses.map((d) => [d.code, d]));

    // Malaria vaccines require malaria_area condition
    expect(dosesByCode.MAL_1.condition).toBe("malaria_area");
    expect(dosesByCode.MAL_2.condition).toBe("malaria_area");
    expect(dosesByCode.MAL_3.condition).toBe("malaria_area");
    expect(dosesByCode.MAL_4.condition).toBe("malaria_area");

    // Yellow fever requires yellow_fever_area condition
    expect(dosesByCode.YF_1.condition).toBe("yellow_fever_area");

    // Conditional MR requires outbreak_or_hiv condition
    expect(dosesByCode.MR_6M_CONDITIONAL.condition).toBe("outbreak_or_hiv");
  });

  it("validates max_age for specific doses", () => {
    const dosesByCode = Object.fromEntries(kepiSchedule.doses.map((d) => [d.code, d]));

    // OPV_0 has max_age of 14 days
    expect(dosesByCode.OPV_0.max_age).toEqual({ unit: "days", value: 14 });

    // HPV_1 has max_age of 14 years for catch-up
    expect(dosesByCode.HPV_1.max_age).toEqual({ unit: "years", value: 14 });
  });

  it("validates catch_up_allowed flags", () => {
    const dosesByCode = Object.fromEntries(kepiSchedule.doses.map((d) => [d.code, d]));

    // Doses with "first contact after" should allow catch-up
    expect(dosesByCode.BCG.catch_up_allowed).toBe(true);
    expect(dosesByCode.OPV_0.catch_up_allowed).toBe(true);
    expect(dosesByCode.OPV_1.catch_up_allowed).toBe(true);
    expect(dosesByCode.MR_1.catch_up_allowed).toBe(true);
    expect(dosesByCode.MR_2.catch_up_allowed).toBe(true);
    expect(dosesByCode.HPV_1.catch_up_allowed).toBe(true);
    expect(dosesByCode.HPV_2.catch_up_allowed).toBe(true);

    // Vitamin A doses do not allow catch-up (specific ages only)
    expect(dosesByCode.VITA_6M.catch_up_allowed).toBe(false);
    expect(dosesByCode.VITA_12M.catch_up_allowed).toBe(false);
    expect(dosesByCode.VITA_18M.catch_up_allowed).toBe(false);

    // Malaria vaccines do not allow catch-up (specific schedule)
    expect(dosesByCode.MAL_1.catch_up_allowed).toBe(false);
    expect(dosesByCode.MAL_2.catch_up_allowed).toBe(false);
    expect(dosesByCode.MAL_3.catch_up_allowed).toBe(false);
    expect(dosesByCode.MAL_4.catch_up_allowed).toBe(false);
  });
});
