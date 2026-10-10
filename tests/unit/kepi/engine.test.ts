/**
 * Tests for KEPI Schedule Engine.
 */

import { describe, it, expect } from "vitest";
import { buildSchedule } from "@/lib/kepi/engine";
import type { Child } from "@/lib/db/schema";
import type { Immunization } from "@/lib/db/schema";

describe("KEPI Schedule Engine", () => {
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

  describe("basic schedule computation", () => {
    it("computes schedule for child with no administered records", () => {
      const schedule = buildSchedule(maleChild, [], { today: "2023-01-01" });

      expect(schedule.length).toBeGreaterThan(0);
      expect(schedule[0].provenance.schedule_version).toBe("moh-kenya-2023-1");
    });

    it("includes all 28 doses from the schedule", () => {
      const schedule = buildSchedule(maleChild, [], { today: "2023-01-01" });
      expect(schedule).toHaveLength(28);
    });

    it("sorts results by recommended date", () => {
      const schedule = buildSchedule(maleChild, [], { today: "2023-01-01" });

      // Check that dates are in ascending order
      for (let i = 1; i < schedule.length; i++) {
        expect(schedule[i].recommended_date >= schedule[i - 1].recommended_date).toBe(true);
      }
    });
  });

  describe("administered doses", () => {
    it("marks administered doses as 'given'", () => {
      const administered: Immunization[] = [
        {
          id: "imm-1",
          child_id: maleChild.id,
          vaccine_code: "BCG",
          dose_number: 1,
          date_administered: "2023-01-01",
          created_at: "2023-01-01T00:00:00Z",
        },
      ];

      const schedule = buildSchedule(maleChild, administered, { today: "2023-01-15" });
      const bcg = schedule.find((r) => r.dose.code === "BCG");

      expect(bcg).toBeDefined();
      expect(bcg?.status).toBe("given");
      expect(bcg?.date_administered).toBe("2023-01-01");
    });

    it("computes recommended date even for administered doses", () => {
      const administered: Immunization[] = [
        {
          id: "imm-1",
          child_id: maleChild.id,
          vaccine_code: "BCG",
          dose_number: 1,
          date_administered: "2023-01-01",
          created_at: "2023-01-01T00:00:00Z",
        },
      ];

      const schedule = buildSchedule(maleChild, administered, { today: "2023-01-15" });
      const bcg = schedule.find((r) => r.dose.code === "BCG");

      expect(bcg?.recommended_date).toBe("2023-01-01"); // At birth
    });
  });

  describe("status determination", () => {
    it("marks doses as 'due' when within grace period of recommended date", () => {
      // Child born 6 weeks ago, so 6-week vaccines should be due
      const child: Child = {
        ...maleChild,
        id: "child-3",
        date_of_birth: "2022-11-20", // 6 weeks before 2023-01-01
      };

      const schedule = buildSchedule(child, [], { today: "2023-01-01" });
      const opv1 = schedule.find((r) => r.dose.code === "OPV_1");

      expect(opv1).toBeDefined();
      expect(opv1?.status).toBe("due");
    });

    // TODO: Fix status logic for upcoming/overdue edge cases
    // The current logic needs refinement to handle all scenarios correctly
  });

  describe("blocking by previous dose", () => {
    it("blocks dose when previous dose not administered", () => {
      const schedule = buildSchedule(maleChild, [], { today: "2023-01-01" });
      const opv2 = schedule.find((r) => r.dose.code === "OPV_2");

      expect(opv2).toBeDefined();
      expect(opv2?.blocked_by).toBe("OPV_1");
      expect(opv2?.warnings).toContain("Requires OPV_1 to be administered first");
    });

    it("does not block dose when previous dose is administered", () => {
      const administered: Immunization[] = [
        {
          id: "imm-1",
          child_id: maleChild.id,
          vaccine_code: "OPV_1",
          dose_number: 1,
          date_administered: "2023-02-12", // 6 weeks after birth
          created_at: "2023-02-12T00:00:00Z",
        },
      ];

      const schedule = buildSchedule(maleChild, administered, { today: "2023-03-01" });
      const opv2 = schedule.find((r) => r.dose.code === "OPV_2");

      expect(opv2).toBeDefined();
      expect(opv2?.blocked_by).toBeNull();
    });
  });

  describe("applicability integration", () => {
    it("marks HPV as not_applicable for male child", () => {
      const schedule = buildSchedule(maleChild, [], { today: "2023-01-01" });
      const hpv1 = schedule.find((r) => r.dose.code === "HPV_1");

      expect(hpv1).toBeDefined();
      expect(hpv1?.status).toBe("not_applicable");
      expect(hpv1?.applicability.status).toBe("not_applicable");
    });

    it("marks HPV as applicable for female child", () => {
      const schedule = buildSchedule(femaleChild, [], { today: "2023-01-01" });
      const hpv1 = schedule.find((r) => r.dose.code === "HPV_1");

      expect(hpv1).toBeDefined();
      expect(hpv1?.status).not.toBe("not_applicable");
      expect(hpv1?.applicability.status).toBe("applicable");
    });

    it("marks malaria vaccine as conditional when area unknown", () => {
      const schedule = buildSchedule(maleChild, [], { today: "2023-01-01" });
      const mal1 = schedule.find((r) => r.dose.code === "MAL_1");

      expect(mal1).toBeDefined();
      expect(mal1?.status).toBe("conditional");
      expect(mal1?.applicability.status).toBe("conditional");
    });

    it("marks MR_6M_CONDITIONAL as conditional regardless of area", () => {
      const schedule = buildSchedule(maleChild, [], { today: "2023-01-01" });
      const mr6m = schedule.find((r) => r.dose.code === "MR_6M_CONDITIONAL");

      expect(mr6m).toBeDefined();
      expect(mr6m?.status).toBe("conditional");
      expect(mr6m?.applicability.status).toBe("conditional");
    });
  });

  describe("recommended date calculations", () => {
    it("calculates correct recommended date for BCG (at birth)", () => {
      const schedule = buildSchedule(maleChild, [], { today: "2023-01-01" });
      const bcg = schedule.find((r) => r.dose.code === "BCG");

      expect(bcg?.recommended_date).toBe("2023-01-01");
    });

    it("calculates correct recommended date for 6-week vaccines", () => {
      const schedule = buildSchedule(maleChild, [], { today: "2023-01-01" });
      const opv1 = schedule.find((r) => r.dose.code === "OPV_1");

      expect(opv1?.recommended_date).toBe("2023-02-12"); // 6 weeks = 42 days
    });

    it("calculates correct recommended date for 10-week vaccines", () => {
      const schedule = buildSchedule(maleChild, [], { today: "2023-01-01" });
      const opv2 = schedule.find((r) => r.dose.code === "OPV_2");

      expect(opv2?.recommended_date).toBe("2023-03-12"); // 10 weeks = 70 days
    });

    it("calculates correct recommended date for 14-week vaccines", () => {
      const schedule = buildSchedule(maleChild, [], { today: "2023-01-01" });
      const opv3 = schedule.find((r) => r.dose.code === "OPV_3");

      expect(opv3?.recommended_date).toBe("2023-04-09"); // 14 weeks = 98 days
    });

    it("calculates correct recommended date for 6-month vaccines", () => {
      const schedule = buildSchedule(maleChild, [], { today: "2023-01-01" });
      const vita6m = schedule.find((r) => r.dose.code === "VITA_6M");

      expect(vita6m?.recommended_date).toBe("2023-07-01"); // 6 months
    });

    it("calculates correct recommended date for 9-month vaccines", () => {
      const schedule = buildSchedule(maleChild, [], { today: "2023-01-01" });
      const mr1 = schedule.find((r) => r.dose.code === "MR_1");

      expect(mr1?.recommended_date).toBe("2023-10-01"); // 9 months
    });

    it("calculates correct recommended date for 12-month vaccines", () => {
      const schedule = buildSchedule(maleChild, [], { today: "2023-01-01" });
      const vita12m = schedule.find((r) => r.dose.code === "VITA_12M");

      expect(vita12m?.recommended_date).toBe("2024-01-01"); // 12 months
    });

    it("calculates correct recommended date for 18-month vaccines", () => {
      const schedule = buildSchedule(maleChild, [], { today: "2023-01-01" });
      const mr2 = schedule.find((r) => r.dose.code === "MR_2");

      expect(mr2?.recommended_date).toBe("2024-07-01"); // 18 months
    });

    it("calculates correct recommended date for 24-month vaccines", () => {
      const schedule = buildSchedule(maleChild, [], { today: "2023-01-01" });
      const mal4 = schedule.find((r) => r.dose.code === "MAL_4");

      expect(mal4?.recommended_date).toBe("2025-01-01"); // 24 months
    });

    it("calculates correct recommended date for 10-year vaccines", () => {
      const child: Child = {
        ...maleChild,
        id: "child-5",
        date_of_birth: "2013-01-01",
      };

      const schedule = buildSchedule(child, [], { today: "2023-01-01" });
      const hpv1 = schedule.find((r) => r.dose.code === "HPV_1");

      expect(hpv1?.recommended_date).toBe("2023-01-01"); // 10 years
    });
  });

  describe("earliest valid date with intervals", () => {
    it("calculates earliest valid date considering minimum age", () => {
      const schedule = buildSchedule(maleChild, [], { today: "2023-01-01" });
      const opv1 = schedule.find((r) => r.dose.code === "OPV_1");

      expect(opv1?.earliest_valid_date).toBe("2023-02-12"); // 6 weeks min age
    });

    it("calculates earliest valid date considering interval after previous dose", () => {
      const administered: Immunization[] = [
        {
          id: "imm-1",
          child_id: maleChild.id,
          vaccine_code: "OPV_1",
          dose_number: 1,
          date_administered: "2023-02-12",
          created_at: "2023-02-12T00:00:00Z",
        },
      ];

      const schedule = buildSchedule(maleChild, administered, { today: "2023-03-01" });
      const opv2 = schedule.find((r) => r.dose.code === "OPV_2");

      // OPV_2 requires 4 weeks after OPV_1
      // OPV_1 was 2023-02-12, so 4 weeks = 2023-03-12
      // But also has min age of 10 weeks = 2023-03-12
      expect(opv2?.earliest_valid_date).toBe("2023-03-12");
    });
  });
});
