import { describe, it, expect } from "vitest";
import {
  calculateAgeInDays,
  calculateCorrectedAge,
  isValidIsoDate,
  isLeapYear,
  daysInMonth,
} from "@/lib/growth/age";

describe("calculateAgeInDays", () => {
  it("calculates age for same-day birth and visit", () => {
    expect(calculateAgeInDays("2024-01-01", "2024-01-01")).toBe(0);
  });

  it("calculates age for visit one day after birth", () => {
    expect(calculateAgeInDays("2024-01-01", "2024-01-02")).toBe(1);
  });

  it("calculates age across month boundaries", () => {
    expect(calculateAgeInDays("2024-01-31", "2024-02-01")).toBe(1);
  });

  it("calculates age across year boundaries", () => {
    expect(calculateAgeInDays("2023-12-31", "2024-01-01")).toBe(1);
  });

  it("handles leap year February correctly", () => {
    // 2024 is a leap year, so Feb has 29 days
    expect(calculateAgeInDays("2024-02-28", "2024-03-01")).toBe(2); // Feb 29, Mar 1
  });

  it("handles non-leap year February correctly", () => {
    // 2023 is not a leap year, so Feb has 28 days
    expect(calculateAgeInDays("2023-02-28", "2023-03-01")).toBe(1);
  });

  it("throws when visit date is before birth", () => {
    expect(() => calculateAgeInDays("2024-01-02", "2024-01-01")).toThrow();
  });

  it("throws for invalid date format", () => {
    expect(() => calculateAgeInDays("2024/01/01", "2024-01-02")).toThrow("Invalid ISO date format");
  });

  it("calculates age for 6 months", () => {
    // Approximate: 6 months ~ 183 days
    const age = calculateAgeInDays("2024-01-01", "2024-07-01");
    expect(age).toBeGreaterThanOrEqual(180);
    expect(age).toBeLessThanOrEqual(185);
  });

  it("calculates age for 24 months", () => {
    // Approximate: 24 months ~ 730 days
    const age = calculateAgeInDays("2022-01-01", "2024-01-01");
    expect(age).toBeGreaterThanOrEqual(725);
    expect(age).toBeLessThanOrEqual(735);
  });
});

describe("calculateCorrectedAge", () => {
  it("returns chronological age for full-term infant", () => {
    const result = calculateCorrectedAge("2024-01-01", "2024-01-31", 40);
    expect(result.was_corrected).toBe(false);
    expect(result.corrected_age_days).toBe(result.chronological_age_days);
  });

  it("applies correction for preterm infant (35 weeks)", () => {
    const result = calculateCorrectedAge("2024-01-01", "2024-01-31", 35);
    expect(result.was_corrected).toBe(true);
    // 5 weeks preterm = 35 days correction
    // Chronological: 30 days, Corrected: 30 - 35 = -5, clamped to 0
    expect(result.corrected_age_days).toBe(0);
  });

  it("applies partial correction for older preterm infant", () => {
    const result = calculateCorrectedAge("2024-01-01", "2024-03-01", 35);
    expect(result.was_corrected).toBe(true);
    // Chronological: ~60 days, Corrected: 60 - 35 = 25 days
    expect(result.corrected_age_days).toBe(25);
  });

  it("does not apply correction after max correction age", () => {
    // 2022-01-01 to 2024-01-03 is 732 days (above threshold of 731)
    const result = calculateCorrectedAge("2022-01-01", "2024-01-03", 35, 731);
    expect(result.was_corrected).toBe(false);
    expect(result.corrected_age_days).toBe(result.chronological_age_days);
  });

  it("clamps corrected age at 0", () => {
    const result = calculateCorrectedAge("2024-01-01", "2024-01-10", 30);
    expect(result.corrected_age_days).toBe(0);
  });

  it("defaults to 40 weeks if gestational age not provided", () => {
    const result = calculateCorrectedAge("2024-01-01", "2024-01-31");
    expect(result.was_corrected).toBe(false);
    expect(result.gestational_age_weeks).toBe(40);
  });

  it("handles boundary at 37 weeks (not preterm)", () => {
    const result = calculateCorrectedAge("2024-01-01", "2024-01-31", 37);
    expect(result.was_corrected).toBe(false);
  });
});

describe("isLeapYear", () => {
  it("returns true for leap year divisible by 4", () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2000)).toBe(true);
  });

  it("returns false for non-leap year", () => {
    expect(isLeapYear(2023)).toBe(false);
    expect(isLeapYear(2022)).toBe(false);
  });

  it("returns false for century year not divisible by 400", () => {
    expect(isLeapYear(1900)).toBe(false);
    expect(isLeapYear(2100)).toBe(false);
  });

  it("returns true for century year divisible by 400", () => {
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(1600)).toBe(true);
  });
});

describe("daysInMonth", () => {
  it("returns correct days for each month in non-leap year", () => {
    expect(daysInMonth(2023, 1)).toBe(31);
    expect(daysInMonth(2023, 2)).toBe(28);
    expect(daysInMonth(2023, 3)).toBe(31);
    expect(daysInMonth(2023, 4)).toBe(30);
    expect(daysInMonth(2023, 5)).toBe(31);
    expect(daysInMonth(2023, 6)).toBe(30);
    expect(daysInMonth(2023, 7)).toBe(31);
    expect(daysInMonth(2023, 8)).toBe(31);
    expect(daysInMonth(2023, 9)).toBe(30);
    expect(daysInMonth(2023, 10)).toBe(31);
    expect(daysInMonth(2023, 11)).toBe(30);
    expect(daysInMonth(2023, 12)).toBe(31);
  });

  it("returns 29 for February in leap year", () => {
    expect(daysInMonth(2024, 2)).toBe(29);
  });

  it("returns 28 for February in non-leap year", () => {
    expect(daysInMonth(2023, 2)).toBe(28);
  });
});

describe("isValidIsoDate", () => {
  it("returns true for valid ISO dates", () => {
    expect(isValidIsoDate("2024-01-01")).toBe(true);
    expect(isValidIsoDate("2000-12-31")).toBe(true);
  });

  it("returns false for invalid formats", () => {
    expect(isValidIsoDate("2024/01/01")).toBe(false);
    expect(isValidIsoDate("01-01-2024")).toBe(false);
    expect(isValidIsoDate("2024-1-1")).toBe(false);
    expect(isValidIsoDate("invalid")).toBe(false);
  });
});
