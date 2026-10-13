/**
 * Growth Chart Data Transformation & Parent-Friendly Interpretation.
 *
 * Prepares longitudinal visit data for Recharts Z-score visualizations
 * and formats non-clinical parent-friendly explanations.
 */

import type { Visit, IndicatorResult } from "../db/schema";
import { calculateAgeInDays } from "./age";

export type ChartIndicator = "wfa" | "haz" | "whz" | "hcz";

export interface ChartDataPoint {
  visitId: string;
  visitDate: string;
  ageDays: number;
  ageDisplay: string;
  zScore: number | null;
  measurementDisplay: string;
  parentStatus: "healthy" | "warning" | "alert" | "high";
  statusTitle: string;
  statusDescription: string;
}

export interface GrowthChartMeta {
  code: ChartIndicator;
  titleKey: string;
  parentTitle: string;
  parentQuestion: string;
  measurementUnit: string;
  normalRangeNote: string;
}

export const CHART_METADATA: Record<ChartIndicator, GrowthChartMeta> = {
  wfa: {
    code: "wfa",
    titleKey: "growth.wfa",
    parentTitle: "Weight Tracking (Weight-for-Age)",
    parentQuestion: "Is your baby gaining healthy weight for their age?",
    measurementUnit: "kg",
    normalRangeNote: "Between −2 and +2 is the healthy expected weight range",
  },
  haz: {
    code: "haz",
    titleKey: "growth.haz",
    parentTitle: "Height & Stature (Height-for-Age)",
    parentQuestion: "Is your baby growing tall and strong without stunting?",
    measurementUnit: "cm",
    normalRangeNote: "Between −2 and +2 is the healthy expected height range",
  },
  whz: {
    code: "whz",
    titleKey: "growth.whz",
    parentTitle: "Body Build & Wasting (Weight-for-Height)",
    parentQuestion: "Is your baby's weight proportionate to their height?",
    measurementUnit: "ratio",
    normalRangeNote: "Checks that weight matches height (prevents acute wasting)",
  },
  hcz: {
    code: "hcz",
    titleKey: "growth.hcz",
    parentTitle: "Head Development (Head Circumference)",
    parentQuestion: "Is your baby's head and brain growing as expected?",
    measurementUnit: "cm",
    normalRangeNote: "Between −2 and +2 tracks expected cranial development",
  },
};

/**
 * Formats age into a clean compact string for X-axis display.
 */
export function formatChartAgeLabel(ageDays: number): string {
  if (ageDays <= 1) return "Birth";
  if (ageDays < 60) {
    const weeks = Math.round(ageDays / 7);
    return `${weeks}w`;
  }
  const months = Math.round(ageDays / 30.4375);
  if (months < 24) {
    return `${months}m`;
  }
  const years = (months / 12).toFixed(1);
  return `${years}y`;
}

/**
 * Translates Z-scores into clear non-clinical explanations for parents.
 */
export function getParentFriendlyStatus(
  zScore: number | null
): {
  parentStatus: "healthy" | "warning" | "alert" | "high";
  statusTitle: string;
  statusDescription: string;
} {
  if (zScore === null) {
    return {
      parentStatus: "healthy",
      statusTitle: "Measurement Not Recorded",
      statusDescription: "No indicator score available for this visit.",
    };
  }

  if (zScore < -3) {
    return {
      parentStatus: "alert",
      statusTitle: "Critical Alert: Below −3 Line",
      statusDescription:
        "Growth is significantly below normal. Your baby needs urgent evaluation and nutritional support at a health facility.",
    };
  }

  if (zScore < -2) {
    return {
      parentStatus: "warning",
      statusTitle: "Notice: Near or Below −2 Warning Line",
      statusDescription:
        "Growth is lower than expected. Monitor your baby's feeding and discuss complementary feeding with a community health worker.",
    };
  }

  if (zScore <= 2) {
    return {
      parentStatus: "healthy",
      statusTitle: "Healthy Growth Zone (Normal)",
      statusDescription:
        "Your baby is growing right on track in the healthy zone! Continue routine feeding and care.",
    };
  }

  return {
    parentStatus: "high",
    statusTitle: "Higher Than Average (Above +2)",
    statusDescription:
      "Growth is higher than the standard average. Review feeding practices to maintain healthy growth.",
  };
}

/**
 * Prepares sorted chart data points from visits and indicator results.
 */
export function prepareGrowthChartData(
  visits: Visit[],
  indicatorResults: IndicatorResult[],
  indicator: ChartIndicator,
  childDob: string
): ChartDataPoint[] {
  if (!visits || visits.length === 0) return [];

  // Sort visits chronologically
  const sortedVisits = [...visits].sort((a, b) =>
    a.visit_date.localeCompare(b.visit_date)
  );

  return sortedVisits
    .map((visit) => {
      const ageDays =
        visit.age_in_days ?? calculateAgeInDays(childDob, visit.visit_date);
      const ageDisplay = formatChartAgeLabel(ageDays);

      // Find matching indicator result
      const indRes = indicatorResults.find(
        (r) => r.visit_id === visit.id && r.indicator === indicator
      );

      const zScore = indRes && typeof indRes.z_score === "number" ? indRes.z_score : null;

      // Extract raw measurement display
      let measurementDisplay = "—";
      if (indicator === "wfa" && visit.weight_kg !== null && visit.weight_kg !== undefined) {
        measurementDisplay = `${visit.weight_kg} kg`;
      } else if (indicator === "haz" && visit.length_height_cm) {
        measurementDisplay = `${visit.length_height_cm} cm`;
      } else if (indicator === "whz" && visit.weight_kg && visit.length_height_cm) {
        measurementDisplay = `${visit.weight_kg} kg / ${visit.length_height_cm} cm`;
      } else if (indicator === "hcz" && visit.head_circumference_cm) {
        measurementDisplay = `${visit.head_circumference_cm} cm`;
      }

      const { parentStatus, statusTitle, statusDescription } =
        getParentFriendlyStatus(zScore);

      return {
        visitId: visit.id,
        visitDate: visit.visit_date,
        ageDays,
        ageDisplay,
        zScore,
        measurementDisplay,
        parentStatus,
        statusTitle,
        statusDescription,
      };
    })
    .filter((pt) => pt.zScore !== null);
}
