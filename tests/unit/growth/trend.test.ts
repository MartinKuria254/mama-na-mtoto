import { describe, it, expect } from "vitest";
import { detectDownwardTrend, analyzeWeightTrend, analyzeTrends, toTrendVisits, type TrendVisit } from "@/lib/growth/trend";

describe("detectDownwardTrend", () => {
  it("returns false with fewer than 3 visits", () => {
    const visits: TrendVisit[] = [
      { date: "2024-01-01", age_days: 0, weight_kg: 3, z_scores: { WAZ: 0 } },
      { date: "2024-02-01", age_days: 31, weight_kg: 4, z_scores: { WAZ: -0.5 } },
    ];
    expect(detectDownwardTrend(visits, "WAZ")).toBe(false);
  });

  it("detects downward trend when Z falls at each interval", () => {
    const visits: TrendVisit[] = [
      { date: "2024-01-01", age_days: 0, weight_kg: 3, z_scores: { WAZ: 0 } },
      { date: "2024-02-01", age_days: 31, weight_kg: 3.5, z_scores: { WAZ: -0.3 } },
      { date: "2024-03-01", age_days: 60, weight_kg: 3.7, z_scores: { WAZ: -0.6 } },
    ];
    expect(detectDownwardTrend(visits, "WAZ")).toBe(true);
  });

  it("returns false when Z does not fall at both intervals", () => {
    const visits: TrendVisit[] = [
      { date: "2024-01-01", age_days: 0, weight_kg: 3, z_scores: { WAZ: 0 } },
      { date: "2024-02-01", age_days: 31, weight_kg: 3.5, z_scores: { WAZ: 0.2 } },
      { date: "2024-03-01", age_days: 60, weight_kg: 3.7, z_scores: { WAZ: -0.6 } },
    ];
    expect(detectDownwardTrend(visits, "WAZ")).toBe(false);
  });

  it("requires minimum total fall threshold", () => {
    const visits: TrendVisit[] = [
      { date: "2024-01-01", age_days: 0, weight_kg: 3, z_scores: { WAZ: 0 } },
      { date: "2024-02-01", age_days: 31, weight_kg: 3.5, z_scores: { WAZ: -0.1 } },
      { date: "2024-03-01", age_days: 60, weight_kg: 3.7, z_scores: { WAZ: -0.2 } },
    ];
    // Total fall is 0.2, threshold is 0.5
    expect(detectDownwardTrend(visits, "WAZ")).toBe(false);
  });
});

describe("analyzeWeightTrend", () => {
  it("returns no flags with fewer than 2 visits", () => {
    const visits: TrendVisit[] = [{ date: "2024-01-01", age_days: 0, weight_kg: 3, z_scores: {} }];
    const result = analyzeWeightTrend(visits);
    expect(result.weight_not_gained).toBe(false);
    expect(result.weight_lost).toBe(false);
  });

  it("detects weight loss", () => {
    const visits: TrendVisit[] = [
      { date: "2024-01-01", age_days: 0, weight_kg: 4, z_scores: {} },
      { date: "2024-02-01", age_days: 31, weight_kg: 3.8, z_scores: {} },
    ];
    const result = analyzeWeightTrend(visits);
    expect(result.weight_lost).toBe(true);
    expect(result.weight_not_gained).toBe(true);
  });

  it("detects weight not gained (below threshold)", () => {
    const visits: TrendVisit[] = [
      { date: "2024-01-01", age_days: 0, weight_kg: 4, z_scores: {} },
      { date: "2024-02-01", age_days: 31, weight_kg: 4.02, z_scores: {} },
    ];
    const result = analyzeWeightTrend(visits);
    expect(result.weight_lost).toBe(false);
    expect(result.weight_not_gained).toBe(true);
  });

  it("detects normal weight gain", () => {
    const visits: TrendVisit[] = [
      { date: "2024-01-01", age_days: 0, weight_kg: 4, z_scores: {} },
      { date: "2024-02-01", age_days: 31, weight_kg: 4.5, z_scores: {} },
    ];
    const result = analyzeWeightTrend(visits);
    expect(result.weight_lost).toBe(false);
    expect(result.weight_not_gained).toBe(false);
  });

  it("ignores visits with insufficient time between them", () => {
    const visits: TrendVisit[] = [
      { date: "2024-01-01", age_days: 0, weight_kg: 4, z_scores: {} },
      { date: "2024-01-02", age_days: 1, weight_kg: 3.8, z_scores: {} },
    ];
    const result = analyzeWeightTrend(visits);
    expect(result.weight_lost).toBe(false);
    expect(result.weight_not_gained).toBe(false);
  });
});

describe("analyzeTrends", () => {
  it("returns all flags when multiple trends detected", () => {
    const visits: TrendVisit[] = [
      { date: "2024-01-01", age_days: 0, weight_kg: 4, z_scores: { WAZ: 0, HAZ: 0 } },
      { date: "2024-02-01", age_days: 31, weight_kg: 3.8, z_scores: { WAZ: -0.3, HAZ: -0.2 } },
      { date: "2024-03-01", age_days: 60, weight_kg: 3.7, z_scores: { WAZ: -0.6, HAZ: -0.4 } },
    ];
    const result = analyzeTrends(visits, ["WAZ", "HAZ"]);
    expect(result.downward_trend).toBe(true);
    expect(result.weight_lost).toBe(true);
    expect(result.weight_not_gained).toBe(true);
  });

  it("returns no flags when no trends detected", () => {
    const visits: TrendVisit[] = [
      { date: "2024-01-01", age_days: 0, weight_kg: 4, z_scores: { WAZ: 0 } },
      { date: "2024-02-01", age_days: 31, weight_kg: 4.5, z_scores: { WAZ: 0.2 } },
      { date: "2024-03-01", age_days: 60, weight_kg: 5, z_scores: { WAZ: 0.4 } },
    ];
    const result = analyzeTrends(visits);
    expect(result.downward_trend).toBe(false);
    expect(result.weight_lost).toBe(false);
    expect(result.weight_not_gained).toBe(false);
  });
});

describe("toTrendVisits", () => {
  it("converts HistoricalVisit to TrendVisit", () => {
    const historicalVisits = [
      {
        sex: "male" as const,
        date_of_birth: "2024-01-01",
        visit_date: "2024-02-01",
        weight_kg: 4,
        length_height_cm: 50,
        measured_lying: true,
        previous_z_scores: { WAZ: 0 },
      },
    ];
    const trendVisits = toTrendVisits(historicalVisits);
    expect(trendVisits).toHaveLength(1);
    expect(trendVisits[0].age_days).toBe(31);
    expect(trendVisits[0].weight_kg).toBe(4);
    expect(trendVisits[0].z_scores).toEqual({ WAZ: 0 });
  });
});
