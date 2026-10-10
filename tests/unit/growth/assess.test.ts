import { describe, it, expect } from "vitest";
import { assessVisit } from "@/lib/growth/assess";

describe("assessVisit", () => {
  it("calculates basic Z-scores for a visit", async () => {
    const visit = {
      sex: "male" as const,
      date_of_birth: "2023-01-01",
      visit_date: "2023-08-01",
      weight_kg: 8.5,
      length_height_cm: 70,
      measured_lying: true,
      head_circumference_cm: 45,
      muac_mm: 140,
    };

    const result = await assessVisit(visit);

    expect(result.age.chronological_age_days).toBe(212);
    expect(result.z_scores).toHaveLength(4);
    expect(result.z_scores[0].indicator).toBe("WAZ");
    expect(result.z_scores[1].indicator).toBe("HAZ");
    expect(result.z_scores[2].indicator).toBe("WHZ");
    expect(result.z_scores[3].indicator).toBe("HCZ");
    expect(result.muac.category).toBe("normal");
  });

  it("handles missing head circumference", async () => {
    const visit = {
      sex: "female" as const,
      date_of_birth: "2024-01-01",
      visit_date: "2024-04-01",
      weight_kg: 6.0,
      length_height_cm: 60,
      measured_lying: true,
    };

    const result = await assessVisit(visit);

    expect(result.z_scores).toHaveLength(3);
    expect(result.z_scores.find((z) => z.indicator === "HCZ")).toBeUndefined();
  });

  it("applies corrected age for preterm infant", async () => {
    const visit = {
      sex: "male" as const,
      date_of_birth: "2024-01-01",
      visit_date: "2024-04-01",
      gestational_age_weeks: 35,
      weight_kg: 5.5,
      length_height_cm: 58,
      measured_lying: true,
    };

    const result = await assessVisit(visit);

    expect(result.age.was_corrected).toBe(true);
    expect(result.age.weeks_preterm).toBe(5);
  });

  it("includes provenance in Z-score results", async () => {
    const visit = {
      sex: "male" as const,
      date_of_birth: "2024-01-01",
      visit_date: "2024-04-01",
      weight_kg: 6.5,
      length_height_cm: 62,
      measured_lying: true,
    };

    const result = await assessVisit(visit);
    const wazResult = result.z_scores[0];

    expect(wazResult.provenance).toBeDefined();
    expect(wazResult.provenance.reference_version).toBe("2006.1");
    expect(wazResult.provenance.table_id).toBe("wfa_boys");
    expect(wazResult.provenance.L).toBeDefined();
    expect(wazResult.provenance.M).toBeDefined();
    expect(wazResult.provenance.S).toBeDefined();
  });
});
