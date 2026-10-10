/**
 * Tests for Vaccine Applicability Logic.
 */

import { describe, it, expect } from "vitest";
import { checkApplicability, shouldScheduleReminders } from "@/lib/kepi/applicability";
import type { VaccineDoseDefinition } from "@/lib/kepi/schedule";
import type { Child } from "@/lib/db/schema";

describe("Vaccine Applicability", () => {
  const maleChild: Child = {
    id: "child-1",
    first_name: "John",
    last_name: "Doe",
    sex: "male",
    date_of_birth: "2023-01-01",
    gestational_age_weeks: 40,
    birth_weight_kg: 3.2,
    malaria_vaccine_area: "unknown",
    yellow_fever_area: "unknown",
    created_at: "2023-01-01T00:00:00Z",
    updated_at: "2023-01-01T00:00:00Z",
  };

  const femaleChild: Child = {
    id: "child-2",
    first_name: "Jane",
    last_name: "Doe",
    sex: "female",
    date_of_birth: "2023-01-01",
    gestational_age_weeks: 40,
    birth_weight_kg: 3.0,
    malaria_vaccine_area: "unknown",
    yellow_fever_area: "unknown",
    created_at: "2023-01-01T00:00:00Z",
    updated_at: "2023-01-01T00:00:00Z",
  };

  const malariaAreaChild: Child = {
    ...maleChild,
    id: "child-3",
    malaria_vaccine_area: "yes",
  };

  const nonMalariaAreaChild: Child = {
    ...maleChild,
    id: "child-4",
    malaria_vaccine_area: "no",
  };

  const yellowFeverAreaChild: Child = {
    ...maleChild,
    id: "child-5",
    yellow_fever_area: "yes",
  };

  const nonYellowFeverAreaChild: Child = {
    ...maleChild,
    id: "child-6",
    yellow_fever_area: "no",
  };

  // Helper to create minimal valid dose for testing
  function createTestDose(overrides: Partial<VaccineDoseDefinition>): VaccineDoseDefinition {
    return {
      code: "TEST",
      vaccine_group: "Test",
      name: "Test Vaccine",
      name_sw: null,
      dose_number: 1,
      contact_number: 1,
      recommended_age: { unit: "months", value: 6 },
      min_age: { unit: "months", value: 6 },
      max_age: null,
      min_interval_after: null,
      sex_applicability: "both",
      condition: null,
      dosage: "0.5 ml",
      route: "IM",
      catch_up_allowed: true,
      source_note: "Test",
      ...overrides,
    };
  }

  describe("sex applicability", () => {
    it("allows both sexes for sex_applicability='both'", () => {
      const dose = createTestDose({
        code: "BCG",
        name: "BCG",
        sex_applicability: "both",
      });

      expect(checkApplicability(maleChild, dose).status).toBe("applicable");
      expect(checkApplicability(femaleChild, dose).status).toBe("applicable");
    });

    it("blocks males for female-only vaccines (HPV)", () => {
      const dose = createTestDose({
        code: "HPV_1",
        name: "HPV vaccine 1",
        sex_applicability: "female",
      });

      const result = checkApplicability(maleChild, dose);
      expect(result.status).toBe("not_applicable");
      expect(result.reason).toBe("Vaccine is only for females");
    });

    it("allows females for female-only vaccines (HPV)", () => {
      const dose = createTestDose({
        code: "HPV_1",
        name: "HPV vaccine 1",
        sex_applicability: "female",
      });

      expect(checkApplicability(femaleChild, dose).status).toBe("applicable");
    });
  });

  describe("malaria area condition", () => {
    it("allows malaria vaccine in malaria area", () => {
      const dose = createTestDose({
        code: "MAL_1",
        name: "Malaria vaccine 1",
        condition: "malaria_area",
      });

      expect(checkApplicability(malariaAreaChild, dose).status).toBe("applicable");
    });

    it("blocks malaria vaccine in non-malaria area", () => {
      const dose = createTestDose({
        code: "MAL_1",
        name: "Malaria vaccine 1",
        condition: "malaria_area",
      });

      const result = checkApplicability(nonMalariaAreaChild, dose);
      expect(result.status).toBe("not_applicable");
      expect(result.reason).toBe("Malaria vaccine only for high-risk counties");
    });

    it("makes malaria vaccine conditional when area unknown", () => {
      const dose = createTestDose({
        code: "MAL_1",
        name: "Malaria vaccine 1",
        condition: "malaria_area",
      });

      const result = checkApplicability(maleChild, dose);
      expect(result.status).toBe("conditional");
      expect(result.reason).toContain("unknown");
    });
  });

  describe("yellow fever area condition", () => {
    it("allows yellow fever vaccine in yellow fever area", () => {
      const dose = createTestDose({
        code: "YF_1",
        name: "Yellow fever",
        condition: "yellow_fever_area",
      });

      expect(checkApplicability(yellowFeverAreaChild, dose).status).toBe("applicable");
    });

    it("blocks yellow fever vaccine in non-yellow fever area", () => {
      const dose = createTestDose({
        code: "YF_1",
        name: "Yellow fever",
        condition: "yellow_fever_area",
      });

      const result = checkApplicability(nonYellowFeverAreaChild, dose);
      expect(result.status).toBe("not_applicable");
      expect(result.reason).toBe("Yellow fever vaccine only for high-risk counties");
    });

    it("makes yellow fever vaccine conditional when area unknown", () => {
      const dose = createTestDose({
        code: "YF_1",
        name: "Yellow fever",
        condition: "yellow_fever_area",
      });

      const result = checkApplicability(maleChild, dose);
      expect(result.status).toBe("conditional");
      expect(result.reason).toContain("unknown");
    });
  });

  describe("outbreak_or_hiv condition", () => {
    it("always makes MR_6M_CONDITIONAL conditional", () => {
      const dose = createTestDose({
        code: "MR_6M_CONDITIONAL",
        name: "Measles-Rubella (conditional)",
        dose_number: 0,
        condition: "outbreak_or_hiv",
      });

      const result = checkApplicability(maleChild, dose);
      expect(result.status).toBe("conditional");
      expect(result.reason).toContain("outbreak");
    });
  });

  describe("no condition", () => {
    it("allows vaccines with no condition", () => {
      const dose = createTestDose({
        code: "BCG",
        name: "BCG",
        condition: null,
      });

      expect(checkApplicability(maleChild, dose).status).toBe("applicable");
    });
  });

  describe("reminder scheduling", () => {
    it("schedules reminders for applicable doses", () => {
      const dose = createTestDose({ condition: null });
      const applicability = checkApplicability(maleChild, dose);

      expect(shouldScheduleReminders(applicability)).toBe(true);
    });

    it("does not schedule reminders for conditional doses", () => {
      const dose = createTestDose({ condition: "malaria_area" });
      const applicability = checkApplicability(maleChild, dose);

      expect(shouldScheduleReminders(applicability)).toBe(false);
    });

    it("does not schedule reminders for not_applicable doses", () => {
      const dose = createTestDose({
        code: "HPV_1",
        sex_applicability: "female",
      });
      const applicability = checkApplicability(maleChild, dose);

      expect(shouldScheduleReminders(applicability)).toBe(false);
    });
  });
});
