import { describe, it, expect } from "vitest";
import { classifyZScore, classifyZScoreFull } from "@/lib/growth/classify";

describe("classifyZScore", () => {
  it("classifies Z < -3 as severely_low", () => {
    expect(classifyZScore(-3.5, "WAZ")).toBe("severely_low");
    expect(classifyZScore(-4, "HAZ")).toBe("severely_low");
    expect(classifyZScore(-3.1, "WHZ")).toBe("severely_low");
  });

  it("classifies -3 <= Z < -2 as low (inclusive lower bound)", () => {
    expect(classifyZScore(-3, "WAZ")).toBe("low");
    expect(classifyZScore(-2.5, "HAZ")).toBe("low");
    expect(classifyZScore(-2.1, "WHZ")).toBe("low");
  });

  it("classifies -2 <= Z <= 2 as normal for WAZ/WHZ/HCZ", () => {
    expect(classifyZScore(-2, "WAZ")).toBe("normal");
    expect(classifyZScore(0, "HAZ")).toBe("normal");
    expect(classifyZScore(2, "WHZ")).toBe("normal");
    expect(classifyZScore(1, "HCZ")).toBe("normal");
  });

  it("classifies -2 <= Z <= 3 as normal for HAZ (special case)", () => {
    expect(classifyZScore(2.5, "HAZ")).toBe("normal");
    expect(classifyZScore(3, "HAZ")).toBe("normal");
  });

  it("classifies Z > 2 as high for WAZ/WHZ/HCZ", () => {
    expect(classifyZScore(2.1, "WAZ")).toBe("high");
    expect(classifyZScore(3, "WHZ")).toBe("high");
    expect(classifyZScore(2.5, "HCZ")).toBe("high");
  });

  it("classifies Z > 3 as high for HAZ", () => {
    expect(classifyZScore(3.1, "HAZ")).toBe("high");
    expect(classifyZScore(4, "HAZ")).toBe("high");
  });

  it("handles boundary values exactly", () => {
    expect(classifyZScore(-3, "WAZ")).toBe("low");
    expect(classifyZScore(-2, "WAZ")).toBe("normal");
    expect(classifyZScore(2, "WAZ")).toBe("normal");
    expect(classifyZScore(2.01, "WAZ")).toBe("high");
  });
});

describe("classifyZScoreFull", () => {
  it("includes clinical note and action", () => {
    const result = classifyZScoreFull("WAZ", -2.5, false);
    expect(result.indicator).toBe("WAZ");
    expect(result.zScore).toBe(-2.5);
    expect(result.classification).toBe("low");
    expect(result.clinicalNote).toContain("below normal");
    expect(result.actionRecommended).toContain("nutritional counseling");
  });

  it("upgrades to severely_low when bilateral oedema present for WAZ", () => {
    const result = classifyZScoreFull("WAZ", -1, true);
    expect(result.classification).toBe("severely_low");
    expect(result.clinicalNote).toContain("severely below normal");
  });

  it("upgrades to severely low when bilateral oedema present for WHZ", () => {
    const result = classifyZScoreFull("WHZ", 0, true);
    expect(result.classification).toBe("severely_low");
  });

  it("does not upgrade for HAZ when bilateral oedema present", () => {
    const result = classifyZScoreFull("HAZ", -2.5, true);
    // HAZ is not a weight-based indicator, so oedema doesn't upgrade it
    expect(result.classification).toBe("low");
  });

  it("does not upgrade for HCZ when bilateral oedema present", () => {
    const result = classifyZScoreFull("HCZ", -2.5, true);
    // HCZ is not a weight-based indicator, so oedema doesn't upgrade it
    expect(result.classification).toBe("low");
  });
});
