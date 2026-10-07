import { describe, it, expect } from "vitest";
import {
  isZScorePlausible,
  isAbsoluteValuePlausible,
  getZScoreFlags,
  getAbsoluteValueFlags,
  checkPlausibility,
} from "@/lib/growth/plausibility";

describe("isZScorePlausible", () => {
  it("accepts WAZ within -6 to +5", () => {
    expect(isZScorePlausible(-6, "WAZ")).toBe(true);
    expect(isZScorePlausible(5, "WAZ")).toBe(true);
    expect(isZScorePlausible(0, "WAZ")).toBe(true);
  });

  it("rejects WAZ outside -6 to +5", () => {
    expect(isZScorePlausible(-6.1, "WAZ")).toBe(false);
    expect(isZScorePlausible(5.1, "WAZ")).toBe(false);
  });

  it("accepts HAZ within -6 to +6", () => {
    expect(isZScorePlausible(-6, "HAZ")).toBe(true);
    expect(isZScorePlausible(6, "HAZ")).toBe(true);
    expect(isZScorePlausible(0, "HAZ")).toBe(true);
  });

  it("rejects HAZ outside -6 to +6", () => {
    expect(isZScorePlausible(-6.1, "HAZ")).toBe(false);
    expect(isZScorePlausible(6.1, "HAZ")).toBe(false);
  });

  it("accepts WHZ within -5 to +5", () => {
    expect(isZScorePlausible(-5, "WHZ")).toBe(true);
    expect(isZScorePlausible(5, "WHZ")).toBe(true);
    expect(isZScorePlausible(0, "WHZ")).toBe(true);
  });

  it("rejects WHZ outside -5 to +5", () => {
    expect(isZScorePlausible(-5.1, "WHZ")).toBe(false);
    expect(isZScorePlausible(5.1, "WHZ")).toBe(false);
  });

  it("accepts HCZ within -5 to +5", () => {
    expect(isZScorePlausible(-5, "HCZ")).toBe(true);
    expect(isZScorePlausible(5, "HCZ")).toBe(true);
    expect(isZScorePlausible(0, "HCZ")).toBe(true);
  });

  it("rejects HCZ outside -5 to +5", () => {
    expect(isZScorePlausible(-5.1, "HCZ")).toBe(false);
    expect(isZScorePlausible(5.1, "HCZ")).toBe(false);
  });
});

describe("isAbsoluteValuePlausible", () => {
  it("accepts weight within 0.5 to 30 kg", () => {
    expect(isAbsoluteValuePlausible(0.5, "weight_kg")).toBe(true);
    expect(isAbsoluteValuePlausible(30, "weight_kg")).toBe(true);
    expect(isAbsoluteValuePlausible(5, "weight_kg")).toBe(true);
  });

  it("rejects weight outside 0.5 to 30 kg", () => {
    expect(isAbsoluteValuePlausible(0.4, "weight_kg")).toBe(false);
    expect(isAbsoluteValuePlausible(30.1, "weight_kg")).toBe(false);
  });

  it("accepts length/height within 30 to 130 cm", () => {
    expect(isAbsoluteValuePlausible(30, "length_height_cm")).toBe(true);
    expect(isAbsoluteValuePlausible(130, "length_height_cm")).toBe(true);
    expect(isAbsoluteValuePlausible(75, "length_height_cm")).toBe(true);
  });

  it("rejects length/height outside 30 to 130 cm", () => {
    expect(isAbsoluteValuePlausible(29.9, "length_height_cm")).toBe(false);
    expect(isAbsoluteValuePlausible(130.1, "length_height_cm")).toBe(false);
  });

  it("accepts head circumference within 20 to 55 cm", () => {
    expect(isAbsoluteValuePlausible(20, "head_circumference_cm")).toBe(true);
    expect(isAbsoluteValuePlausible(55, "head_circumference_cm")).toBe(true);
    expect(isAbsoluteValuePlausible(35, "head_circumference_cm")).toBe(true);
  });

  it("rejects head circumference outside 20 to 55 cm", () => {
    expect(isAbsoluteValuePlausible(19.9, "head_circumference_cm")).toBe(false);
    expect(isAbsoluteValuePlausible(55.1, "head_circumference_cm")).toBe(false);
  });

  it("accepts MUAC within 80 to 200 mm", () => {
    expect(isAbsoluteValuePlausible(80, "muac_mm")).toBe(true);
    expect(isAbsoluteValuePlausible(200, "muac_mm")).toBe(true);
    expect(isAbsoluteValuePlausible(140, "muac_mm")).toBe(true);
  });

  it("rejects MUAC outside 80 to 200 mm", () => {
    expect(isAbsoluteValuePlausible(79.9, "muac_mm")).toBe(false);
    expect(isAbsoluteValuePlausible(200.1, "muac_mm")).toBe(false);
  });
});

describe("getZScoreFlags", () => {
  it("returns empty array for plausible Z-score", () => {
    expect(getZScoreFlags(0, "WAZ")).toEqual([]);
  });

  it("returns implausible_z flag for out-of-range Z-score", () => {
    expect(getZScoreFlags(-7, "WAZ")).toEqual(["implausible_z"]);
    expect(getZScoreFlags(6, "WAZ")).toEqual(["implausible_z"]);
  });
});

describe("getAbsoluteValueFlags", () => {
  it("returns empty array for plausible absolute value", () => {
    expect(getAbsoluteValueFlags(5, "weight_kg")).toEqual([]);
  });

  it("returns implausible_absolute flag for out-of-range value", () => {
    expect(getAbsoluteValueFlags(0.4, "weight_kg")).toEqual(["implausible_absolute"]);
    expect(getAbsoluteValueFlags(31, "weight_kg")).toEqual(["implausible_absolute"]);
  });
});

describe("checkPlausibility", () => {
  it("returns plausible when both checks pass", () => {
    const result = checkPlausibility(0, "WAZ", 5, "weight_kg");
    expect(result.is_plausible).toBe(true);
    expect(result.flags).toEqual([]);
  });

  it("returns implausible when Z-score fails", () => {
    const result = checkPlausibility(-7, "WAZ", 5, "weight_kg");
    expect(result.is_plausible).toBe(false);
    expect(result.flags).toContain("implausible_z");
  });

  it("returns implausible when absolute value fails", () => {
    const result = checkPlausibility(0, "WAZ", 0.4, "weight_kg");
    expect(result.is_plausible).toBe(false);
    expect(result.flags).toContain("implausible_absolute");
  });

  it("returns both flags when both checks fail", () => {
    const result = checkPlausibility(-7, "WAZ", 0.4, "weight_kg");
    expect(result.is_plausible).toBe(false);
    expect(result.flags).toContain("implausible_z");
    expect(result.flags).toContain("implausible_absolute");
  });
});
