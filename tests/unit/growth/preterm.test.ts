import { describe, it, expect } from "vitest";
import {
  calculateCorrectedAgeWithPretermContext,
  isPreterm,
  getPretermCategory,
  getPretermClinicalNote,
} from "@/lib/growth/preterm";

describe("calculateCorrectedAgeWithPretermContext", () => {
  it("returns chronological age for full-term infant", () => {
    const result = calculateCorrectedAgeWithPretermContext("2024-01-01", "2024-01-31", 40);
    expect(result.was_corrected).toBe(false);
    expect(result.corrected_age_days).toBe(result.chronological_age_days);
    expect(result.weeks_preterm).toBe(0);
    expect(result.days_correction).toBe(0);
  });

  it("applies correction for preterm infant (35 weeks)", () => {
    const result = calculateCorrectedAgeWithPretermContext("2024-01-01", "2024-02-15", 35);
    expect(result.was_corrected).toBe(true);
    expect(result.weeks_preterm).toBe(5);
    expect(result.days_correction).toBe(35);
    expect(result.corrected_age_days).toBe(result.chronological_age_days - 35);
  });

  it("clamps corrected age at 0 for very young preterm", () => {
    const result = calculateCorrectedAgeWithPretermContext("2024-01-01", "2024-01-10", 30);
    expect(result.corrected_age_days).toBe(0);
  });

  it("does not apply correction after max correction age", () => {
    const result = calculateCorrectedAgeWithPretermContext("2022-01-01", "2024-01-03", 35, 731);
    expect(result.was_corrected).toBe(false);
  });

  it("defaults to 40 weeks if gestational age not provided", () => {
    const result = calculateCorrectedAgeWithPretermContext("2024-01-01", "2024-01-31");
    expect(result.gestational_age_weeks).toBe(40);
    expect(result.was_corrected).toBe(false);
  });
});

describe("isPreterm", () => {
  it("returns true for gestational age < 37 weeks", () => {
    expect(isPreterm(36)).toBe(true);
    expect(isPreterm(30)).toBe(true);
    expect(isPreterm(28)).toBe(true);
  });

  it("returns false for gestational age >= 37 weeks", () => {
    expect(isPreterm(37)).toBe(false);
    expect(isPreterm(40)).toBe(false);
  });

  it("uses custom threshold when provided", () => {
    expect(isPreterm(36, 36)).toBe(false);
    expect(isPreterm(35, 36)).toBe(true);
  });
});

describe("getPretermCategory", () => {
  it("classifies < 28 weeks as extremely_preterm", () => {
    expect(getPretermCategory(27)).toBe("extremely_preterm");
    expect(getPretermCategory(24)).toBe("extremely_preterm");
  });

  it("classifies 28-31 weeks as very_preterm", () => {
    expect(getPretermCategory(28)).toBe("very_preterm");
    expect(getPretermCategory(30)).toBe("very_preterm");
    expect(getPretermCategory(31)).toBe("very_preterm");
  });

  it("classifies 32-36 weeks as moderate_late_preterm", () => {
    expect(getPretermCategory(32)).toBe("moderate_late_preterm");
    expect(getPretermCategory(35)).toBe("moderate_late_preterm");
    expect(getPretermCategory(36)).toBe("moderate_late_preterm");
  });

  it("classifies >= 37 weeks as term", () => {
    expect(getPretermCategory(37)).toBe("term");
    expect(getPretermCategory(40)).toBe("term");
  });
});

describe("getPretermClinicalNote", () => {
  it("returns appropriate note for extremely_preterm", () => {
    expect(getPretermClinicalNote("extremely_preterm")).toContain("Extremely preterm");
    expect(getPretermClinicalNote("extremely_preterm")).toContain("< 28 weeks");
  });

  it("returns appropriate note for very_preterm", () => {
    expect(getPretermClinicalNote("very_preterm")).toContain("Very preterm");
    expect(getPretermClinicalNote("very_preterm")).toContain("28-31 weeks");
  });

  it("returns appropriate note for moderate_late_preterm", () => {
    expect(getPretermClinicalNote("moderate_late_preterm")).toContain("Moderate to late preterm");
    expect(getPretermClinicalNote("moderate_late_preterm")).toContain("corrected age");
  });

  it("returns appropriate note for term", () => {
    expect(getPretermClinicalNote("term")).toContain("Term birth");
    expect(getPretermClinicalNote("term")).toContain("chronological age");
  });
});
