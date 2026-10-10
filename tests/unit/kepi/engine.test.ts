/**
 * Tests for KEPI Schedule Engine.
 */

import { describe, it, expect } from "vitest";
import { buildSchedule } from "@/lib/kepi/engine";
import { validateAdministeredDate } from "@/lib/kepi/status";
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
      const schedule = buildSchedule(maleChild, [], "2023-01-01");

      expect(schedule.length).toBeGreaterThan(0);
      expect(schedule[0].provenance.schedule_version).toBe("moh-kenya-2023-1");
    });

    it("includes all 28 doses from the schedule", () => {
      const schedule = buildSchedule(maleChild, [], "2023-01-01");
      expect(schedule).toHaveLength(28);
    });

    it("sorts results by recommended date", () => {
      const schedule = buildSchedule(maleChild, [], "2023-01-01");

      // Check that dates are in ascending order
      for (let i = 1; i < schedule.length; i++) {
        expect(schedule[i].recommended_date >= schedule[i - 1].recommended_date).toBe(true);
      }
    });
  });

  describe("administered doses", () => {
    it("marks administered doses as 'administered'", () => {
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

      const schedule = buildSchedule(maleChild, administered, "2023-01-15");
      const bcg = schedule.find((r) => r.dose.code === "BCG");

      expect(bcg).toBeDefined();
      expect(bcg?.status).toBe("administered");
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

      const schedule = buildSchedule(maleChild, administered, "2023-01-15");
      const bcg = schedule.find((r) => r.dose.code === "BCG");

      expect(bcg?.recommended_date).toBe("2023-01-01"); // At birth
    });
  });

  describe("status computation", () => {
    it("marks doses before recommended date as 'upcoming'", () => {
      const schedule = buildSchedule(maleChild, [], "2023-01-01");

      // Doses at 6 weeks (Feb 12) should be upcoming on Jan 1
      const opv1 = schedule.find((r) => r.dose.code === "OPV_1");
      expect(opv1?.status).toBe("upcoming");
    });

    it("marks doses on recommended date as 'due'", () => {
      const schedule = buildSchedule(maleChild, [], "2023-02-12"); // 6 weeks

      const opv1 = schedule.find((r) => r.dose.code === "OPV_1");
      expect(opv1?.status).toBe("due");
    });

    it("marks doses past due date as 'overdue'", () => {
      const schedule = buildSchedule(maleChild, [], "2023-03-01"); // Past 6 weeks

      const opv1 = schedule.find((r) => r.dose.code === "OPV_1");
      expect(opv1?.status).toBe("overdue");
    });

    it("marks OPV_0 as 'window_closed' after 14 days", () => {
      const schedule = buildSchedule(maleChild, [], "2023-01-20"); // 19 days old

      const opv0 = schedule.find((r) => r.dose.code === "OPV_0");
      expect(opv0?.status).toBe("window_closed");
    });
  });

  describe("interval logic", () => {
    it("shifts dose date when previous dose is late", () => {
      const administered: Immunization[] = [
        {
          id: "imm-1",
          child_id: maleChild.id,
          vaccine_code: "OPV_1",
          dose_number: 1,
          date_administered: "2023-03-01", // Late (should be Feb 12)
          created_at: "2023-03-01T00:00:00Z",
        },
      ];

      const schedule = buildSchedule(maleChild, administered, "2023-03-01");
      const opv2 = schedule.find((r) => r.dose.code === "OPV_2");

      // OPV_2 should be shifted: max of (DOB + 10 weeks) and (OPV_1 + 28 days)
      // OPV_1 late date: Mar 1, + 28 days = Mar 29
      expect(opv2?.recommended_date).toBe("2023-03-29");
    });
  });

  describe("HPV dose dates", () => {
    it("computes HPV_1 at 10 years", () => {
      const child: Child = {
        ...maleChild,
        id: "child-3",
        date_of_birth: "2013-01-01", // 10 years old in 2023
      };

      const schedule = buildSchedule(child, [], "2023-01-01");
      const hpv1 = schedule.find((r) => r.dose.code === "HPV_1");

      expect(hpv1?.recommended_date).toBe("2023-01-01");
    });

    it("computes HPV_2 as later of 10y6m and HPV_1 + 6 months", () => {
      const child: Child = {
        ...maleChild,
        id: "child-3",
        date_of_birth: "2013-01-01",
      };

      const administered: Immunization[] = [
        {
          id: "imm-1",
          child_id: child.id,
          vaccine_code: "HPV_1",
          dose_number: 1,
          date_administered: "2023-06-01", // Late (should be Jan 1)
          created_at: "2023-06-01T00:00:00Z",
        },
      ];

      const schedule = buildSchedule(child, administered, "2023-06-01");
      const hpv2 = schedule.find((r) => r.dose.code === "HPV_2");

      // HPV_2 should be later of (DOB + 10y6m = Jul 1, 2023) and (HPV_1 + 6 months = Dec 1, 2023)
      expect(hpv2?.recommended_date).toBe("2023-12-01");
    });
  });

  describe("applicability integration", () => {
    it("marks HPV as not_applicable for male child", () => {
      const schedule = buildSchedule(maleChild, [], "2023-01-01");

      const hpv1 = schedule.find((r) => r.dose.code === "HPV_1");
      expect(hpv1?.status).toBe("not_applicable");
    });

    it("marks HPV as applicable for female child", () => {
      const schedule = buildSchedule(femaleChild, [], "2023-01-01");

      const hpv1 = schedule.find((r) => r.dose.code === "HPV_1");
      expect(hpv1?.status).not.toBe("not_applicable");
    });

    it("marks malaria vaccine as conditional when area unknown", () => {
      const schedule = buildSchedule(maleChild, [], "2023-01-01");

      const mal1 = schedule.find((r) => r.dose.code === "MAL_1");
      expect(mal1?.status).toBe("conditional");
    });
  });

  describe("hand-computed age rule dates for specific DOBs", () => {
    it("computes exact dates for DOB: 2023-01-01", () => {
      const child: Child = { ...femaleChild, date_of_birth: "2023-01-01" };
      const schedule = buildSchedule(child, [], "2023-01-01");
      const byCode = Object.fromEntries(schedule.map((s) => [s.dose.code, s.recommended_date]));

      expect(byCode.BCG).toBe("2023-01-01"); // Birth
      expect(byCode.OPV_1).toBe("2023-02-12"); // 6 weeks = +42 days
      expect(byCode.OPV_2).toBe("2023-03-12"); // 10 weeks = +70 days
      expect(byCode.OPV_3).toBe("2023-04-09"); // 14 weeks = +98 days
      expect(byCode.VITA_6M).toBe("2023-07-01"); // 6 months
      expect(byCode.MAL_2).toBe("2023-08-01"); // 7 months
      expect(byCode.MR_1).toBe("2023-10-01"); // 9 months
      expect(byCode.VITA_12M).toBe("2024-01-01"); // 12 months
      expect(byCode.MR_2).toBe("2024-07-01"); // 18 months
      expect(byCode.MAL_4).toBe("2025-01-01"); // 24 months
      expect(byCode.HPV_1).toBe("2033-01-01"); // 10 years
      expect(byCode.HPV_2).toBe("2033-07-01"); // 10 years 6 months (126 months)
    });

    it("computes exact dates for DOB: 2023-08-31 with month-end clamping", () => {
      const child: Child = { ...femaleChild, date_of_birth: "2023-08-31" };
      const schedule = buildSchedule(child, [], "2023-08-31");
      const byCode = Object.fromEntries(schedule.map((s) => [s.dose.code, s.recommended_date]));

      expect(byCode.BCG).toBe("2023-08-31");
      expect(byCode.OPV_1).toBe("2023-10-12"); // 6 weeks = 31 Aug + 42d
      expect(byCode.OPV_2).toBe("2023-11-09"); // 10 weeks = 31 Aug + 70d
      expect(byCode.OPV_3).toBe("2023-12-07"); // 14 weeks = 31 Aug + 98d
      expect(byCode.VITA_6M).toBe("2024-02-29"); // 6 months: Aug 31 + 6m clamped to Feb 29 (leap year 2024)
      expect(byCode.MAL_2).toBe("2024-03-31"); // 7 months: Aug 31 + 7m = Mar 31
      expect(byCode.MR_1).toBe("2024-05-31"); // 9 months: Aug 31 + 9m = May 31
      expect(byCode.VITA_12M).toBe("2024-08-31"); // 12 months
      expect(byCode.MR_2).toBe("2025-02-28"); // 18 months: Aug 31 + 18m clamped to Feb 28 (non-leap year 2025)
      expect(byCode.MAL_4).toBe("2025-08-31"); // 24 months
      expect(byCode.HPV_1).toBe("2033-08-31"); // 10 years
      expect(byCode.HPV_2).toBe("2034-02-28"); // 10y6m = Aug 31 + 126m clamped to Feb 28
    });

    it("computes exact dates for Leap Day DOB: 2024-02-29", () => {
      const child: Child = { ...femaleChild, date_of_birth: "2024-02-29" };
      const schedule = buildSchedule(child, [], "2024-02-29");
      const byCode = Object.fromEntries(schedule.map((s) => [s.dose.code, s.recommended_date]));

      expect(byCode.BCG).toBe("2024-02-29");
      expect(byCode.OPV_1).toBe("2024-04-11"); // 6 weeks = 29 Feb + 42d
      expect(byCode.OPV_2).toBe("2024-05-09"); // 10 weeks = 29 Feb + 70d
      expect(byCode.OPV_3).toBe("2024-06-06"); // 14 weeks = 29 Feb + 98d
      expect(byCode.VITA_6M).toBe("2024-08-29"); // 6 months
      expect(byCode.MAL_2).toBe("2024-09-29"); // 7 months
      expect(byCode.MR_1).toBe("2024-11-29"); // 9 months
      expect(byCode.VITA_12M).toBe("2025-02-28"); // 12 months: Feb 29 + 12m clamped to Feb 28 in non-leap 2025
      expect(byCode.MR_2).toBe("2025-08-29"); // 18 months
      expect(byCode.MAL_4).toBe("2026-02-28"); // 24 months: Feb 29 + 24m clamped to Feb 28
      expect(byCode.HPV_1).toBe("2034-02-28"); // 10 years: Feb 29 + 10y clamped to Feb 28
      expect(byCode.HPV_2).toBe("2034-08-29"); // 10y6m: Feb 29 + 126m
    });
  });

  describe("boundary days status transitions", () => {
    // OPV_1 recommended date for 2023-01-01 is 2023-02-12. Overdue default is +14 days = 2023-02-26
    it("transitions upcoming -> due -> overdue exactly on boundary days", () => {
      const child = maleChild;

      const scheduleUpcoming = buildSchedule(child, [], "2023-02-11");
      expect(scheduleUpcoming.find((r) => r.dose.code === "OPV_1")?.status).toBe("upcoming");

      const scheduleDueStart = buildSchedule(child, [], "2023-02-12");
      expect(scheduleDueStart.find((r) => r.dose.code === "OPV_1")?.status).toBe("due");

      const scheduleDueEnd = buildSchedule(child, [], "2023-02-26");
      expect(scheduleDueEnd.find((r) => r.dose.code === "OPV_1")?.status).toBe("due");

      const scheduleOverdue = buildSchedule(child, [], "2023-02-27");
      expect(scheduleOverdue.find((r) => r.dose.code === "OPV_1")?.status).toBe("overdue");
    });

    it("transitions OPV_0 to window_closed on day 15 of life", () => {
      const child = maleChild; // DOB 2023-01-01, max_age 14 days = 2023-01-15

      const scheduleDay14 = buildSchedule(child, [], "2023-01-15");
      expect(scheduleDay14.find((r) => r.dose.code === "OPV_0")?.status).not.toBe("window_closed");

      const scheduleDay15 = buildSchedule(child, [], "2023-01-16");
      expect(scheduleDay15.find((r) => r.dose.code === "OPV_0")?.status).toBe("window_closed");
    });
  });

  describe("entry validation warnings", () => {
    it("detects future date, before DOB, before min age, before min interval, and duplicate dose", () => {
      const child = maleChild; // DOB: 2023-01-01
      const today = "2023-06-01";

      // 1. Future date
      const futureWarn = validateAdministeredDate(child, "BCG", "2023-06-02", [], today);
      expect(futureWarn.some((w: { code: string }) => w.code === "future_date")).toBe(true);

      // 2. Before DOB
      const beforeDobWarn = validateAdministeredDate(child, "BCG", "2022-12-31", [], today);
      expect(beforeDobWarn.some((w: { code: string }) => w.code === "before_date_of_birth")).toBe(true);

      // 3. Before minimum age (OPV_1 min age is 6 weeks = 2023-02-12)
      const beforeAgeWarn = validateAdministeredDate(child, "OPV_1", "2023-01-10", [], today);
      expect(beforeAgeWarn.some((w: { code: string }) => w.code === "before_minimum_age")).toBe(true);

      // 4. Before minimum interval (OPV_2 min interval 28 days after OPV_1)
      const opv1Record = { vaccine_code: "OPV_1", date_administered: "2023-03-01" };
      const beforeIntWarn = validateAdministeredDate(
        child,
        "OPV_2",
        "2023-03-10",
        [opv1Record],
        today
      );
      expect(beforeIntWarn.some((w: { code: string }) => w.code === "before_minimum_interval")).toBe(true);

      // 5. Duplicate dose
      const dupWarn = validateAdministeredDate(
        child,
        "OPV_1",
        "2023-03-01",
        [opv1Record],
        today
      );
      expect(dupWarn.some((w: { code: string }) => w.code === "duplicate_dose")).toBe(true);
    });
  });
});

