import { describe, it, expect } from "vitest";
import { classifyMuac, getMuacClinicalNote, getMuacRecommendedAction } from "@/lib/growth/muac";

describe("classifyMuac", () => {
  it("classifies < 115 mm as severe", () => {
    const result = classifyMuac(114, 365);
    expect(result.category).toBe("severe");
    expect(result.flags).toEqual([]);
  });

  it("classifies 115-124 mm as moderate", () => {
    expect(classifyMuac(115, 365).category).toBe("moderate");
    expect(classifyMuac(120, 365).category).toBe("moderate");
    expect(classifyMuac(124, 365).category).toBe("moderate");
  });

  it("classifies >= 125 mm as normal", () => {
    expect(classifyMuac(125, 365).category).toBe("normal");
    expect(classifyMuac(140, 365).category).toBe("normal");
  });

  it("handles boundary at 115 mm exactly", () => {
    expect(classifyMuac(115, 365).category).toBe("moderate");
  });

  it("handles boundary at 125 mm exactly", () => {
    expect(classifyMuac(125, 365).category).toBe("normal");
  });

  it("returns not_applicable for child under 6 months", () => {
    const result = classifyMuac(120, 180); // ~6 months - 1 day
    expect(result.category).toBe("not_applicable");
    expect(result.flags).toContain("not_applicable_age");
  });

  it("returns not_applicable for child over 59 months", () => {
    const result = classifyMuac(120, 1827); // ~60 months
    expect(result.category).toBe("not_applicable");
    expect(result.flags).toContain("not_applicable_age");
  });

  it("handles boundary at exactly 6 months (183 days)", () => {
    const result = classifyMuac(120, 183);
    expect(result.category).toBe("moderate");
    expect(result.flags).toEqual([]);
  });

  it("handles boundary at exactly 59 months (1795 days)", () => {
    const result = classifyMuac(120, 1795);
    expect(result.category).toBe("moderate");
    expect(result.flags).toEqual([]);
  });

  it("includes age and muac in result", () => {
    const result = classifyMuac(130, 365);
    expect(result.muac_mm).toBe(130);
    expect(result.age_days).toBe(365);
  });
});

describe("getMuacClinicalNote", () => {
  it("returns appropriate note for severe", () => {
    expect(getMuacClinicalNote("severe")).toContain("Severe Acute Malnutrition");
    expect(getMuacClinicalNote("severe")).toContain("Immediate referral");
  });

  it("returns appropriate note for moderate", () => {
    expect(getMuacClinicalNote("moderate")).toContain("Moderate Acute Malnutrition");
    expect(getMuacClinicalNote("moderate")).toContain("nutritional counseling");
  });

  it("returns appropriate note for normal", () => {
    expect(getMuacClinicalNote("normal")).toContain("normal range");
  });

  it("returns appropriate note for not_applicable", () => {
    expect(getMuacClinicalNote("not_applicable")).toContain("6-59 months");
  });
});

describe("getMuacRecommendedAction", () => {
  it("returns appropriate action for severe", () => {
    expect(getMuacRecommendedAction("severe")).toContain("Urgent referral");
    expect(getMuacRecommendedAction("severe")).toContain("inpatient");
  });

  it("returns appropriate action for moderate", () => {
    expect(getMuacRecommendedAction("moderate")).toContain("outpatient");
    expect(getMuacRecommendedAction("moderate")).toContain("therapeutic feeding");
  });

  it("returns appropriate action for normal", () => {
    expect(getMuacRecommendedAction("normal")).toContain("routine growth monitoring");
  });

  it("returns appropriate action for not_applicable", () => {
    expect(getMuacRecommendedAction("not_applicable")).toContain("not applicable");
  });
});
