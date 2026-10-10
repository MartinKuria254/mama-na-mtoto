/**
 * Tests for Date Utility Functions.
 *
 * Validates date arithmetic including calendar arithmetic (month/year end clamping)
 * and leap year handling.
 */

import { describe, it, expect } from "vitest";
import {
  parseDate,
  formatDate,
  addDays,
  addWeeks,
  addMonths,
  addYears,
  diffDays,
  ageInDays,
  daysToMonths,
  daysToYears,
  weeksToDays,
  monthsToDays,
  yearsToDays,
} from "@/lib/utils/date";

describe("Date Utility Functions", () => {
  describe("parseDate and formatDate", () => {
    it("parses and formats ISO date strings correctly", () => {
      const date = parseDate("2023-01-15");
      expect(formatDate(date)).toBe("2023-01-15");
    });

    it("handles leap year date", () => {
      const date = parseDate("2024-02-29");
      expect(formatDate(date)).toBe("2024-02-29");
    });

    it("handles end of year", () => {
      const date = parseDate("2023-12-31");
      expect(formatDate(date)).toBe("2023-12-31");
    });
  });

  describe("addDays", () => {
    it("adds positive days", () => {
      expect(addDays("2023-01-01", 7)).toBe("2023-01-08");
      expect(addDays("2023-01-01", 30)).toBe("2023-01-31");
    });

    it("adds negative days", () => {
      expect(addDays("2023-01-15", -7)).toBe("2023-01-08");
    });

    it("handles year boundary", () => {
      expect(addDays("2023-12-31", 1)).toBe("2024-01-01");
      expect(addDays("2024-01-01", -1)).toBe("2023-12-31");
    });

    it("handles leap year", () => {
      expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
      expect(addDays("2024-02-29", 1)).toBe("2024-03-01");
    });

    it("handles zero days", () => {
      expect(addDays("2023-01-15", 0)).toBe("2023-01-15");
    });
  });

  describe("addWeeks", () => {
    it("adds positive weeks", () => {
      expect(addWeeks("2023-01-01", 1)).toBe("2023-01-08");
      expect(addWeeks("2023-01-01", 6)).toBe("2023-02-12");
    });

    it("adds negative weeks", () => {
      expect(addWeeks("2023-02-01", -4)).toBe("2023-01-04");
    });

    it("handles year boundary", () => {
      expect(addWeeks("2023-12-25", 1)).toBe("2024-01-01");
    });
  });

  describe("addMonths - calendar arithmetic with end-of-month clamping", () => {
    it("adds months to middle of month", () => {
      expect(addMonths("2023-01-15", 1)).toBe("2023-02-15");
      expect(addMonths("2023-01-15", 6)).toBe("2023-07-15");
    });

    it("clamps to end of month when starting from end of month", () => {
      // 31 Jan + 1 month = 28 Feb (non-leap year)
      expect(addMonths("2023-01-31", 1)).toBe("2023-02-28");

      // 31 Jan + 1 month = 29 Feb (leap year)
      expect(addMonths("2024-01-31", 1)).toBe("2024-02-29");

      // 31 Mar + 1 month = 30 Apr
      expect(addMonths("2023-03-31", 1)).toBe("2023-04-30");

      // 30 Apr + 1 month = 30 May (not end of month)
      expect(addMonths("2023-04-30", 1)).toBe("2023-05-30");

      // 31 Aug + 6 months = 29 Feb (leap year 2024)
      expect(addMonths("2023-08-31", 6)).toBe("2024-02-29");

      // 31 Aug + 6 months = 28 Feb (non-leap year 2025)
      expect(addMonths("2024-08-31", 6)).toBe("2025-02-28");
    });

    it("handles negative months", () => {
      expect(addMonths("2023-03-15", -1)).toBe("2023-02-15");
      expect(addMonths("2023-03-31", -1)).toBe("2023-02-28");
    });

    it("handles year boundary", () => {
      expect(addMonths("2023-12-15", 1)).toBe("2024-01-15");
      expect(addMonths("2024-01-15", -1)).toBe("2023-12-15");
    });

    it("handles multiple years", () => {
      expect(addMonths("2023-01-15", 12)).toBe("2024-01-15");
      expect(addMonths("2023-01-15", 24)).toBe("2025-01-15");
    });
  });

  describe("addYears - calendar arithmetic with leap year handling", () => {
    it("adds years to normal date", () => {
      expect(addYears("2023-01-15", 1)).toBe("2024-01-15");
      expect(addYears("2023-01-15", 5)).toBe("2028-01-15");
    });

    it("handles leap year to non-leap year (Feb 29 -> Feb 28)", () => {
      expect(addYears("2024-02-29", 1)).toBe("2025-02-28");
      expect(addYears("2024-02-29", 3)).toBe("2027-02-28");
    });

    it("handles non-leap year to leap year (Feb 28 -> Feb 28)", () => {
      expect(addYears("2023-02-28", 1)).toBe("2024-02-28");
    });

    it("handles leap year to leap year (Feb 29 -> Feb 29)", () => {
      expect(addYears("2024-02-29", 4)).toBe("2028-02-29");
    });

    it("handles negative years", () => {
      expect(addYears("2024-01-15", -1)).toBe("2023-01-15");
      expect(addYears("2025-02-28", -1)).toBe("2024-02-28");
    });

    it("handles year boundary", () => {
      expect(addYears("2023-12-31", 1)).toBe("2024-12-31");
    });
  });

  describe("diffDays", () => {
    it("calculates positive difference", () => {
      expect(diffDays("2023-01-01", "2023-01-08")).toBe(7);
      expect(diffDays("2023-01-01", "2023-02-01")).toBe(31);
    });

    it("calculates negative difference", () => {
      expect(diffDays("2023-01-08", "2023-01-01")).toBe(-7);
    });

    it("calculates zero difference", () => {
      expect(diffDays("2023-01-15", "2023-01-15")).toBe(0);
    });

    it("handles year boundary", () => {
      expect(diffDays("2023-12-31", "2024-01-01")).toBe(1);
    });

    it("handles leap year", () => {
      expect(diffDays("2024-02-28", "2024-03-01")).toBe(2); // Feb 29 exists
      expect(diffDays("2023-02-28", "2023-03-01")).toBe(1); // No Feb 29
    });
  });

  describe("ageInDays", () => {
    it("calculates age in days from birth", () => {
      expect(ageInDays("2023-01-01", "2023-01-08")).toBe(7);
      expect(ageInDays("2023-01-01", "2023-02-01")).toBe(31);
    });

    it("handles birth date equals target date", () => {
      expect(ageInDays("2023-01-01", "2023-01-01")).toBe(0);
    });
  });

  describe("daysToMonths - WHO standard", () => {
    it("converts days to months using WHO standard", () => {
      expect(daysToMonths(30.4375)).toBeCloseTo(1, 4);
      expect(daysToMonths(60.875)).toBeCloseTo(2, 4);
      expect(daysToMonths(365.25)).toBeCloseTo(12, 4);
    });

    it("handles zero days", () => {
      expect(daysToMonths(0)).toBe(0);
    });
  });

  describe("daysToYears - WHO standard", () => {
    it("converts days to years using WHO standard", () => {
      expect(daysToYears(365.25)).toBeCloseTo(1, 4);
      expect(daysToYears(730.5)).toBeCloseTo(2, 4);
      expect(daysToYears(1826.25)).toBeCloseTo(5, 4);
    });

    it("handles zero days", () => {
      expect(daysToYears(0)).toBe(0);
    });
  });

  describe("weeksToDays", () => {
    it("converts weeks to days", () => {
      expect(weeksToDays(1)).toBe(7);
      expect(weeksToDays(6)).toBe(42);
      expect(weeksToDays(52)).toBe(364);
    });
  });

  describe("monthsToDays - WHO standard", () => {
    it("converts months to days using WHO standard", () => {
      expect(monthsToDays(1)).toBeCloseTo(30.4375, 4);
      expect(monthsToDays(6)).toBeCloseTo(182.625, 4);
      expect(monthsToDays(12)).toBeCloseTo(365.25, 4);
    });
  });

  describe("yearsToDays - WHO standard", () => {
    it("converts years to days using WHO standard", () => {
      expect(yearsToDays(1)).toBeCloseTo(365.25, 4);
      expect(yearsToDays(5)).toBeCloseTo(1826.25, 4);
      expect(yearsToDays(10)).toBeCloseTo(3652.5, 4);
    });
  });

  describe("edge cases for vaccine schedule arithmetic", () => {
    it("calculates 6 weeks from birth", () => {
      expect(addWeeks("2023-01-01", 6)).toBe("2023-02-12");
    });

    it("calculates 10 weeks from birth", () => {
      expect(addWeeks("2023-01-01", 10)).toBe("2023-03-12");
    });

    it("calculates 14 weeks from birth", () => {
      expect(addWeeks("2023-01-01", 14)).toBe("2023-04-09");
    });

    it("calculates 6 months from birth", () => {
      expect(addMonths("2023-01-15", 6)).toBe("2023-07-15");
    });

    it("calculates 9 months from birth", () => {
      expect(addMonths("2023-01-15", 9)).toBe("2023-10-15");
    });

    it("calculates 12 months from birth", () => {
      expect(addMonths("2023-01-15", 12)).toBe("2024-01-15");
    });

    it("calculates 18 months from birth", () => {
      expect(addMonths("2023-01-15", 18)).toBe("2024-07-15");
    });

    it("calculates 24 months from birth", () => {
      expect(addMonths("2023-01-15", 24)).toBe("2025-01-15");
    });

    it("calculates 10 years from birth", () => {
      expect(addYears("2013-01-15", 10)).toBe("2023-01-15");
    });

    it("calculates 10.5 years from birth (6 months after 10 years)", () => {
      const tenYears = addYears("2013-01-15", 10);
      expect(addMonths(tenYears, 6)).toBe("2023-07-15");
    });
  });
});
