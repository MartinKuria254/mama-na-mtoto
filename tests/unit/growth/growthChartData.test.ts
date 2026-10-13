import { describe, it, expect } from "vitest";
import {
  prepareGrowthChartData,
  getParentFriendlyStatus,
  formatChartAgeLabel,
} from "@/lib/growth/growthChartData";
import type { Visit, IndicatorResult } from "@/lib/db/schema";

describe("growthChartData — Non-clinical Parent Interpretation", () => {
  it("translates Z-scores into parent-friendly statuses and plain descriptions", () => {
    // Normal healthy zone
    const normal = getParentFriendlyStatus(0.25);
    expect(normal.parentStatus).toBe("healthy");
    expect(normal.statusTitle).toContain("Healthy Growth Zone");

    // Near or below -2 warning line
    const warning = getParentFriendlyStatus(-2.3);
    expect(warning.parentStatus).toBe("warning");
    expect(warning.statusTitle).toContain("−2 Warning Line");

    // Below -3 critical alert line
    const alert = getParentFriendlyStatus(-3.5);
    expect(alert.parentStatus).toBe("alert");
    expect(alert.statusTitle).toContain("Below −3 Line");

    // Above +2 high line
    const high = getParentFriendlyStatus(2.4);
    expect(high.parentStatus).toBe("high");
    expect(high.statusTitle).toContain("Above +2");
  });

  it("formats age labels concisely for chart axes", () => {
    expect(formatChartAgeLabel(0)).toBe("Birth");
    expect(formatChartAgeLabel(1)).toBe("Birth");
    expect(formatChartAgeLabel(42)).toBe("6w");
    expect(formatChartAgeLabel(182)).toBe("6m");
    expect(formatChartAgeLabel(731)).toBe("2.0y");
  });

  it("prepares sorted chart data points with measurements", () => {
    const visits: Visit[] = [
      {
        id: "v-2",
        child_id: "c-1",
        visit_date: "2026-03-01",
        age_in_days: 60,
        weight_kg: 5.2,
        length_height_cm: 57.0,
        length_measured_lying: true,
        bilateral_oedema: false,
        created_at: "2026-03-01T00:00:00Z",
      },
      {
        id: "v-1",
        child_id: "c-1",
        visit_date: "2026-01-01",
        age_in_days: 0,
        weight_kg: 3.2,
        length_height_cm: 49.5,
        length_measured_lying: true,
        bilateral_oedema: false,
        created_at: "2026-01-01T00:00:00Z",
      },
    ];

    const indicatorResults: IndicatorResult[] = [
      {
        id: "ind-1",
        visit_id: "v-1",
        child_id: "c-1",
        indicator: "wfa",
        z_score: -0.1,
        classification: "normal",
        reference_version: "2006.1",
        calculated_at: "2026-01-01T00:00:00Z",
      },
      {
        id: "ind-2",
        visit_id: "v-2",
        child_id: "c-1",
        indicator: "wfa",
        z_score: 0.3,
        classification: "normal",
        reference_version: "2006.1",
        calculated_at: "2026-03-01T00:00:00Z",
      },
    ];

    const chartPoints = prepareGrowthChartData(visits, indicatorResults, "wfa", "2026-01-01");
    expect(chartPoints.length).toBe(2);
    // Ordered chronologically
    expect(chartPoints[0].visitId).toBe("v-1");
    expect(chartPoints[0].measurementDisplay).toBe("3.2 kg");
    expect(chartPoints[0].parentStatus).toBe("healthy");
    expect(chartPoints[1].visitId).toBe("v-2");
    expect(chartPoints[1].zScore).toBe(0.3);
  });
});
