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

  describe("sex applicability", () => {
    it("allows both sexes for sex_applicability='both'", () => {
      const dose: VaccineDoseDefinition = {
        code: "BCG",
        name: "BCG",
        dose_number: 1,
        sex_applicability: "both",
        condition: null,
      };

      expect(checkApplicability(maleChild, dose).status).toBe("applicable");
      expect(checkApplicability(femaleChild, dose).status).toBe("applicable");
    });

    it("blocks males for female-only vaccines (HPV)", () => {
      const dose: VaccineDoseDefinition = {
        code: "HPV_1",
        name: "HPV vaccine 1",
        dose_number: 1,
        sex_applicability: "female",
        condition: null,
      };

      const result = checkApplicability(maleChild, dose);
      expect(result.status).toBe("not_applicable");
      expect(result.reason).toBe("Vaccine is only for females");
    });

    it("allows females for female-only vaccines (HPV)", () => {
      const dose: VaccineDoseDefinition = {
        code: "HPV_1",
        name: "HPV vaccine 1",
        dose_number: 1,
        sex_applicability: "female",
        condition: null,
      };

      expect(checkApplicability(femaleChild, dose).status).toBe("applicable");
    });
  });

  describe("malaria area condition", () => {
    it("allows malaria vaccine in malaria area", () => {
      const dose: VaccineDoseDefinition = {
        code: "MAL_1",
        name: "Malaria vaccine 1",
        dose_number: 1,
        sex_applicability: "both",
        condition: "malaria_area",
      };

      expect(checkApplicability(malariaAreaChild, dose).status).toBe("applicable");
    });

    it("blocks malaria vaccine in non-malaria area", () => {
      const dose: VaccineDoseDefinition = {
        code: "MAL_1",
        name: "Malaria vaccine 1",
        dose_number: 1,
        sex_applicability: "both",
        condition: "malaria_area",
      };

      const result = checkApplicability(nonMalariaAreaChild, dose);
      expect(result.status).toBe("not_applicable");
      expect(result.reason).toBe("Malaria vaccine only for high-risk counties");
    });

    it("makes malaria vaccine conditional when area unknown", () => {
      const dose: VaccineDoseDefinition = {
        code: "MAL_1",
        name: "Malaria vaccine 1",
        dose_number: 1,
        sex_applicability: "both",
        condition: "malaria_area",
      };

      const result = checkApplicability(maleChild, dose);
      expect(result.status).toBe("conditional");
      expect(result.reason).toContain("unknown");
    });
  });

  describe("yellow fever area condition", () => {
    it("allows yellow fever vaccine in yellow fever area", () => {
      const dose: VaccineDoseDefinition = {
        code: "YF_1",
        name: "Yellow fever",
        dose_number: 1,
        sex_applicability: "both",
        condition: "yellow_fever_area",
      };

      expect(checkApplicability(yellowFeverAreaChild, dose).status).toBe("applicable");
    });

    it("blocks yellow fever vaccine in non-yellow fever area", () => {
      const dose: VaccineDoseDefinition = {
        code: "YF_1",
        name: "Yellow fever",
        dose_number: 1,
        sex_applicability: "both",
        condition: "yellow_fever_area",
      };

      const result = checkApplicability(nonYellowFeverAreaChild, dose);
      expect(result.status).toBe("not_applicable");
      expect(result.reason).toBe("Yellow fever vaccine only for high-risk counties");
    });

    it("makes yellow fever vaccine conditional when area unknown", () => {
      const dose: VaccineDoseDefinition = {
        code: "YF_1",
        name: "Yellow fever",
        dose_number: 1,
        sex_applicability: "both",
        condition: "yellow_fever_area",
      };

      const result = checkApplicability(maleChild, dose);
      expect(result.status).toBe("conditional");
      expect(result.reason).toContain("unknown");
    });
  });

  describe("outbreak_or_hiv condition", () => {
    it("always makes MR_6M_CONDITIONAL conditional", () => {
      const dose: VaccineDoseDefinition = {
        code: "MR_6M_CONDITIONAL",
        name: "Measles-Rubella (conditional)",
        dose_number: 0,
        sex_applicability: "both",
        condition: "outbreak_or_hiv",
      };

      const result = checkApplicability(maleChild, dose);
      expect(result.status).toBe("conditional");
      expect(result.reason).toContain("outbreak");
    });
  });

  describe("no condition", () => {
    it("allows vaccines with no condition", () => {
      const dose: VaccineDoseDefinition = {
        code: "BCG",
        name: "BCG",
        dose_number: 1,
        sex_applicability: "both",
        condition: null,
      };

      expect(checkApplicability(maleChild, dose).status).toBe("applicable");
    });
  });

  describe("reminder scheduling", () => {
    it("schedules reminders for applicable doses", () => {
      const applicable = { status: "applicable" as const };
      expect(shouldScheduleReminders(applicable)).toBe(true);
    });

    it("does not schedule reminders for conditional doses", () => {
      const conditional = { status: "conditional" as const, reason: "unknown" };
      expect(shouldScheduleReminders(conditional)).toBe(false);
    });

    it("does not schedule reminders for not_applicable doses", () => {
      const notApplicable = { status: "not_applicable" as const, reason: "sex mismatch" };
      expect(shouldScheduleReminders(notApplicable)).toBe(false);
    });
  });
});
