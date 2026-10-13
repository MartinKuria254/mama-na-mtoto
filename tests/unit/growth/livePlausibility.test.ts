import { describe, it, expect } from "vitest";
import { evaluateLivePlausibility } from "@/lib/growth/livePlausibility";
import type { Child } from "@/lib/db/schema";

const SYNTHETIC_CHILD: Child = {
  id: "child-test-plausibility",
  first_name: "Zawadi",
  last_name: "Kamau",
  sex: "male",
  date_of_birth: "2025-06-01",
  gestational_age_weeks: 40,
  birth_weight_kg: 3.3,
  birth_length_cm: 50.0,
  birth_head_circumference_cm: 35.0,
  malaria_vaccine_area: "no",
  yellow_fever_area: "no",
  created_at: "2025-06-01T00:00:00Z",
  updated_at: "2025-06-01T00:00:00Z",
};

describe("livePlausibility — Measurement & Posture Warnings", () => {
  it("warns when child is under 2 years and measured standing", async () => {
    // Born 2025-06-01, visit 2026-01-01 (~7 months, < 731 days)
    const result = await evaluateLivePlausibility({
      child: SYNTHETIC_CHILD,
      visitDate: "2026-01-01",
      weightKg: 8.0,
      lengthHeightCm: 68.0,
      lengthMeasuredLying: false, // Measured standing under 2 years!
      headCircumferenceCm: 43.0,
      muacCm: 14.0,
      bilateralOedema: false,
    });

    expect(result.postureRecommendation.recommended).toBe("lying");
    expect(result.postureRecommendation.matchesRecommendation).toBe(false);
    expect(result.postureRecommendation.adjustmentWillApply).toBe(true);
    const postureWarning = result.warnings.find((w) => w.field === "posture");
    expect(postureWarning).toBeDefined();
    expect(postureWarning?.message).toContain("+0.7 cm");
  });

  it("warns when child is 2 years or older and measured lying", async () => {
    // Child born 2023-01-01, visit 2025-06-01 (>2 years, >731 days)
    const olderChild: Child = {
      ...SYNTHETIC_CHILD,
      date_of_birth: "2023-01-01",
    };

    const result = await evaluateLivePlausibility({
      child: olderChild,
      visitDate: "2025-06-01",
      weightKg: 13.5,
      lengthHeightCm: 92.0,
      lengthMeasuredLying: true, // Measured lying down at 2.5 years!
      headCircumferenceCm: null,
      muacCm: null,
      bilateralOedema: false,
    });

    expect(result.postureRecommendation.recommended).toBe("standing");
    expect(result.postureRecommendation.matchesRecommendation).toBe(false);
    expect(result.postureRecommendation.adjustmentWillApply).toBe(true);
    const postureWarning = result.warnings.find((w) => w.field === "posture");
    expect(postureWarning).toBeDefined();
    expect(postureWarning?.message).toContain("-0.7 cm");
  });

  it("detects impossible typo measurements outside absolute bounds", async () => {
    const result = await evaluateLivePlausibility({
      child: SYNTHETIC_CHILD,
      visitDate: "2026-01-01",
      weightKg: 35.0, // Over 30 kg!
      lengthHeightCm: 25.0, // Under 30 cm!
      lengthMeasuredLying: true,
      headCircumferenceCm: 60.0, // Over 55 cm!
      muacCm: 25.0, // Over 20 cm!
      bilateralOedema: false,
    });

    expect(result.isValidForSubmission).toBe(false);
    expect(result.warnings.some((w) => w.field === "weight")).toBe(true);
    expect(result.warnings.some((w) => w.field === "length")).toBe(true);
    expect(result.warnings.some((w) => w.field === "head")).toBe(true);
    expect(result.warnings.some((w) => w.field === "muac")).toBe(true);
  });

  it("triggers critical warning for bilateral pitting oedema", async () => {
    const result = await evaluateLivePlausibility({
      child: SYNTHETIC_CHILD,
      visitDate: "2026-01-01",
      weightKg: 7.5,
      lengthHeightCm: 68.0,
      lengthMeasuredLying: true,
      bilateralOedema: true,
    });

    const oedemaWarning = result.warnings.find((w) => w.field === "oedema");
    expect(oedemaWarning).toBeDefined();
    expect(oedemaWarning?.severity).toBe("critical");
  });
});
