/**
 * Child Detail Domain Helper.
 *
 * Computes:
 * 1. Latest growth result (measurements, WHO Z-scores, classifications, MUAC)
 * 2. Longitudinal trend alerts (weight loss, weight stagnation, downward SD trajectory, bilateral oedema)
 * 3. Next vaccines due (overdue, due now, due soon, upcoming milestones)
 */

import type { Child, Visit, IndicatorResult, Immunization } from "../db/schema";
import { assessVisit } from "../growth/assess";
import type { VisitInput, Indicator, Category } from "../growth/types";
import { detectDownwardTrend, analyzeWeightTrend, type TrendVisit } from "../growth/trend";
import { buildSchedule } from "../kepi/schedule";
import { getDashboard, type ScheduleResult } from "../kepi/status";
import type { VaccineChild, AdministeredRecord } from "../kepi/types";
import { calculateAgeInDays } from "../growth/age";

export interface LatestGrowthIndicator {
  code: "wfa" | "haz" | "whz" | "hcz" | "muac";
  nameKey: string;
  zScore: number | null;
  classification: Category | "severe" | "moderate" | "normal" | "not_applicable";
  statusColor: "emerald" | "amber" | "rose" | "zinc";
}

export interface LatestGrowthSummary {
  visitId: string;
  visitDate: string;
  ageInDays: number;
  weightKg: number | null;
  lengthHeightCm: number | null;
  lengthMeasuredLying: boolean;
  headCircumferenceCm: number | null;
  muacCm: number | null;
  bilateralOedema: boolean;
  clinicalNotes: string | null;
  indicators: LatestGrowthIndicator[];
}

export interface TrendAlertItem {
  id: string;
  type: "oedema" | "weight_lost" | "weight_not_gained" | "downward_trend";
  severity: "critical" | "warning" | "info";
  title: string;
  description: string;
  recommendation: string;
  metadata?: Record<string, string | number>;
}

export interface TrendAlertResult {
  hasAlert: boolean;
  status: "critical" | "warning" | "healthy" | "baseline" | "no_data";
  alerts: TrendAlertItem[];
}

export interface NextVaccinesSummary {
  overdue: ScheduleResult[];
  dueNow: ScheduleResult[];
  dueSoon: ScheduleResult[];
  upcomingNext: ScheduleResult[];
  totalDosesCount: number;
  administeredCount: number;
  isUpToDate: boolean;
  nextDueDate: string | null;
}

/**
 * Maps classification to a semantic UI color.
 */
export function getClassificationColor(
  classification: string
): "emerald" | "amber" | "rose" | "zinc" {
  switch (classification) {
    case "normal":
      return "emerald";
    case "low":
    case "moderate":
    case "high":
      return "amber";
    case "severely_low":
    case "severe":
      return "rose";
    default:
      return "zinc";
  }
}

/**
 * Computes latest growth result for a child.
 */
export async function getLatestGrowthSummary(
  child: Child,
  visits: Visit[],
  indicatorResults: IndicatorResult[]
): Promise<LatestGrowthSummary | null> {
  if (!visits || visits.length === 0) {
    return null;
  }

  // Sort visits chronologically (oldest to newest)
  const sortedVisits = [...visits].sort((a, b) =>
    a.visit_date.localeCompare(b.visit_date)
  );
  const latestVisit = sortedVisits[sortedVisits.length - 1];

  // Try to find persisted indicator results for this visit
  let visitResults = indicatorResults.filter((r) => r.visit_id === latestVisit.id);

  // If no saved indicator results exist for this visit, calculate them dynamically
  if (visitResults.length === 0) {
    try {
      const priorVisits = sortedVisits.slice(0, sortedVisits.length - 1);
      const visitInput: VisitInput = {
        sex: child.sex,
        date_of_birth: child.date_of_birth,
        visit_date: latestVisit.visit_date,
        gestational_age_weeks: child.gestational_age_weeks,
        weight_kg: latestVisit.weight_kg ?? 0,
        length_height_cm: latestVisit.length_height_cm ?? 0,
        measured_lying: latestVisit.length_measured_lying,
        head_circumference_cm: latestVisit.head_circumference_cm ?? undefined,
        muac_mm: latestVisit.muac_cm ? latestVisit.muac_cm * 10 : undefined,
      };

      const historyInputs: VisitInput[] = priorVisits.map((v) => ({
        sex: child.sex,
        date_of_birth: child.date_of_birth,
        visit_date: v.visit_date,
        gestational_age_weeks: child.gestational_age_weeks,
        weight_kg: v.weight_kg ?? 0,
        length_height_cm: v.length_height_cm ?? 0,
        measured_lying: v.length_measured_lying,
        head_circumference_cm: v.head_circumference_cm ?? undefined,
        muac_mm: v.muac_cm ? v.muac_cm * 10 : undefined,
      }));

      const assessment = await assessVisit(visitInput, historyInputs);

      const computedResults: IndicatorResult[] = assessment.z_scores.map((z) => {
        const indMap: Record<string, IndicatorResult["indicator"]> = {
          WAZ: "wfa",
          HAZ: "haz",
          WHZ: "whz",
          HCZ: "hcz",
        };
        return {
          id: `dyn-${z.indicator}`,
          visit_id: latestVisit.id,
          child_id: child.id,
          indicator: indMap[z.indicator] || "wfa",
          z_score: z.final_z,
          classification: z.category,
          reference_version: "2006.1",
          calculated_at: new Date().toISOString(),
        };
      });

      if (assessment.muac && assessment.muac.category !== "not_applicable") {
        computedResults.push({
          id: "dyn-muac",
          visit_id: latestVisit.id,
          child_id: child.id,
          indicator: "muac",
          z_score: null,
          classification: assessment.muac.category,
          reference_version: "2006.1",
          calculated_at: new Date().toISOString(),
        });
      }

      visitResults = computedResults;
    } catch (err) {
      console.warn("Could not calculate dynamic indicator results:", err);
    }
  }

  // Build indicator UI items
  const indicators: LatestGrowthIndicator[] = [];

  const wfaRes = visitResults.find((r) => r.indicator === "wfa");
  if (wfaRes) {
    indicators.push({
      code: "wfa",
      nameKey: "growth.wfa",
      zScore: wfaRes.z_score ?? null,
      classification: wfaRes.classification as Category,
      statusColor: getClassificationColor(wfaRes.classification),
    });
  }

  const hazRes = visitResults.find((r) => r.indicator === "haz");
  if (hazRes) {
    indicators.push({
      code: "haz",
      nameKey: "growth.haz",
      zScore: hazRes.z_score ?? null,
      classification: hazRes.classification as Category,
      statusColor: getClassificationColor(hazRes.classification),
    });
  }

  const whzRes = visitResults.find((r) => r.indicator === "whz");
  if (whzRes) {
    indicators.push({
      code: "whz",
      nameKey: "growth.whz",
      zScore: whzRes.z_score ?? null,
      classification: whzRes.classification as Category,
      statusColor: getClassificationColor(whzRes.classification),
    });
  }

  const hczRes = visitResults.find((r) => r.indicator === "hcz");
  if (hczRes) {
    indicators.push({
      code: "hcz",
      nameKey: "growth.hcz",
      zScore: hczRes.z_score ?? null,
      classification: hczRes.classification as Category,
      statusColor: getClassificationColor(hczRes.classification),
    });
  }

  const muacRes = visitResults.find((r) => r.indicator === "muac");
  if (muacRes) {
    indicators.push({
      code: "muac",
      nameKey: "growth.muac",
      zScore: null,
      classification: muacRes.classification as "severe" | "moderate" | "normal",
      statusColor: getClassificationColor(muacRes.classification),
    });
  }

  return {
    visitId: latestVisit.id,
    visitDate: latestVisit.visit_date,
    ageInDays: latestVisit.age_in_days,
    weightKg: latestVisit.weight_kg ?? null,
    lengthHeightCm: latestVisit.length_height_cm ?? null,
    lengthMeasuredLying: latestVisit.length_measured_lying,
    headCircumferenceCm: latestVisit.head_circumference_cm ?? null,
    muacCm: latestVisit.muac_cm ?? null,
    bilateralOedema: Boolean(latestVisit.bilateral_oedema),
    clinicalNotes: latestVisit.clinical_notes ?? null,
    indicators,
  };
}

/**
 * Evaluates longitudinal trend alerts for a child across visits.
 */
export function getGrowthTrendAlert(
  child: Child,
  visits: Visit[],
  indicatorResults: IndicatorResult[]
): TrendAlertResult {
  if (!visits || visits.length === 0) {
    return {
      hasAlert: false,
      status: "no_data",
      alerts: [],
    };
  }

  const sortedVisits = [...visits].sort((a, b) =>
    a.visit_date.localeCompare(b.visit_date)
  );

  const latestVisit = sortedVisits[sortedVisits.length - 1];
  const alerts: TrendAlertItem[] = [];

  // Critical check 1: Bilateral Oedema (present in latest visit)
  if (latestVisit.bilateral_oedema) {
    alerts.push({
      id: "alert-oedema",
      type: "oedema",
      severity: "critical",
      title: "Bilateral Pitting Oedema Detected",
      description:
        "Swelling present on both feet/legs. In accordance with WHO/MOH guidelines, bilateral oedema is a cardinal sign of Severe Acute Malnutrition (Kwashiorkor).",
      recommendation:
        "Seek emergency clinical evaluation immediately at the nearest sub-county hospital or health center for inpatient therapeutic management.",
    });
  }

  if (sortedVisits.length === 1) {
    return {
      hasAlert: alerts.length > 0,
      status: alerts.length > 0 ? "critical" : "baseline",
      alerts,
    };
  }

  // Build TrendVisit array for longitudinal checks
  const trendVisits: TrendVisit[] = sortedVisits.map((v) => {
    const vResults = indicatorResults.filter((r) => r.visit_id === v.id);
    const wfa = vResults.find((r) => r.indicator === "wfa")?.z_score;
    const haz = vResults.find((r) => r.indicator === "haz")?.z_score;
    const whz = vResults.find((r) => r.indicator === "whz")?.z_score;
    const hcz = vResults.find((r) => r.indicator === "hcz")?.z_score;

    const z_scores: Partial<Record<Indicator, number>> = {};
    if (wfa !== null && wfa !== undefined) z_scores.WAZ = wfa;
    if (haz !== null && haz !== undefined) z_scores.HAZ = haz;
    if (whz !== null && whz !== undefined) z_scores.WHZ = whz;
    if (hcz !== null && hcz !== undefined) z_scores.HCZ = hcz;

    return {
      date: v.visit_date,
      age_days: v.age_in_days || calculateAgeInDays(child.date_of_birth, v.visit_date),
      weight_kg: v.weight_kg ?? 0,
      z_scores,
    };
  });

  // Evaluate weight trend between the last two visits
  const weightTrend = analyzeWeightTrend(trendVisits);
  const prevVisit = sortedVisits[sortedVisits.length - 2];
  const weightChange = (latestVisit.weight_kg ?? 0) - (prevVisit.weight_kg ?? 0);
  const daysBetween =
    (latestVisit.age_in_days || 0) - (prevVisit.age_in_days || 0);

  if (weightTrend.weight_lost && Math.abs(weightChange) >= 0.05) {
    const lossKg = Math.abs(weightChange).toFixed(2);
    alerts.push({
      id: "alert-weight-lost",
      type: "weight_lost",
      severity: "warning",
      title: "Weight Loss Detected",
      description: `Child's weight dropped by ${lossKg} kg (from ${(prevVisit.weight_kg ?? 0).toFixed(2)} kg on ${prevVisit.visit_date} to ${(latestVisit.weight_kg ?? 0).toFixed(2)} kg on ${latestVisit.visit_date}).`,
      recommendation:
        "Weight loss in young children warrants clinical review. Check for recent illness, feeding difficulties, or diarrhea, and consult a healthcare provider.",
      metadata: { lossKg, prevDate: prevVisit.visit_date },
    });
  } else if (weightTrend.weight_not_gained && daysBetween >= 7) {
    alerts.push({
      id: "alert-weight-stagnant",
      type: "weight_not_gained",
      severity: "warning",
      title: "Static Weight (No Weight Gain)",
      description: `No weight increase detected over ${daysBetween} days between visits. Normal childhood growth requires progressive weight gain.`,
      recommendation:
        "Review infant and young child feeding practices (IYCF) with a nutritionist or community health promoter (CHP).",
      metadata: { daysBetween },
    });
  }

  // Evaluate downward trajectory across 3 visits for WAZ, HAZ, WHZ
  const indicatorsToCheck: Indicator[] = ["WAZ", "HAZ", "WHZ"];
  for (const ind of indicatorsToCheck) {
    if (detectDownwardTrend(trendVisits, ind)) {
      const recent3 = trendVisits.slice(-3);
      const totalDrop = (
        (recent3[0].z_scores[ind] ?? 0) - (recent3[2].z_scores[ind] ?? 0)
      ).toFixed(2);

      const labelMap: Record<Indicator, string> = {
        WAZ: "Weight-for-Age (WAZ)",
        HAZ: "Height-for-Age (HAZ)",
        WHZ: "Weight-for-Height (WHZ)",
        HCZ: "Head Circumference (HCZ)",
      };

      alerts.push({
        id: `alert-downward-${ind}`,
        type: "downward_trend",
        severity: "warning",
        title: `Downward Growth Curve (${ind})`,
        description: `${labelMap[ind]} Z-score has fallen across the last two intervals (cumulative drop: ${totalDrop} SD).`,
        recommendation:
          "Downward crossing of growth curves indicates growth faltering before clinical undernutrition is obvious. Prompt evaluation is advised.",
        metadata: { indicator: ind, totalDrop },
      });
    }
  }

  const hasCritical = alerts.some((a) => a.severity === "critical");
  const hasAlert = alerts.length > 0;

  return {
    hasAlert,
    status: hasCritical ? "critical" : hasAlert ? "warning" : "healthy",
    alerts,
  };
}

/**
 * Computes the next vaccines due for a child using the KEPI engine.
 */
export function getNextVaccinesSummary(
  child: Child,
  immunizations: Immunization[],
  today: string = new Date().toISOString().split("T")[0]
): NextVaccinesSummary {
  const vaccineChild: VaccineChild = {
    id: child.id,
    date_of_birth: child.date_of_birth,
    sex: child.sex,
    malaria_vaccine_area: child.malaria_vaccine_area,
    yellow_fever_area: child.yellow_fever_area,
    first_name: child.first_name,
  };

  const administeredRecords: AdministeredRecord[] = (immunizations || []).map((i) => ({
    vaccine_code: i.vaccine_code,
    date_administered: i.date_administered,
  }));

  const schedule = buildSchedule(vaccineChild, administeredRecords, today);
  const dashboard = getDashboard(schedule, today);

  // Filter applicable doses for count
  const applicableDoses = schedule.filter(
    (s) => s.status !== "not_applicable"
  );
  const totalDosesCount = applicableDoses.length;
  const administeredCount = dashboard.done.length;

  // Extract overdue, due now, and due soon
  const overdue = [...dashboard.overdue].sort((a, b) =>
    a.recommended_date.localeCompare(b.recommended_date)
  );

  const dueNow = [...dashboard.due_now].sort((a, b) =>
    a.recommended_date.localeCompare(b.recommended_date)
  );

  const dueSoon = [...dashboard.due_soon].sort((a, b) =>
    a.recommended_date.localeCompare(b.recommended_date)
  );

  // If no overdue or due now, find the earliest upcoming doses in dashboard.later
  let upcomingNext: ScheduleResult[] = [];
  if (overdue.length === 0 && dueNow.length === 0) {
    if (dueSoon.length > 0) {
      upcomingNext = dueSoon;
    } else if (dashboard.later.length > 0) {
      const sortedLater = [...dashboard.later].sort((a, b) =>
        a.recommended_date.localeCompare(b.recommended_date)
      );
      // Group by earliest recommended_date
      const earliestDate = sortedLater[0]?.recommended_date;
      upcomingNext = sortedLater.filter(
        (dose) => dose.recommended_date === earliestDate
      );
    }
  }

  const isUpToDate = overdue.length === 0 && dueNow.length === 0;

  // Find next due date
  let nextDueDate: string | null = null;
  if (overdue.length > 0) {
    nextDueDate = overdue[0].recommended_date;
  } else if (dueNow.length > 0) {
    nextDueDate = dueNow[0].recommended_date;
  } else if (dueSoon.length > 0) {
    nextDueDate = dueSoon[0].recommended_date;
  } else if (upcomingNext.length > 0) {
    nextDueDate = upcomingNext[0].recommended_date;
  }

  return {
    overdue,
    dueNow,
    dueSoon,
    upcomingNext,
    totalDosesCount,
    administeredCount,
    isUpToDate,
    nextDueDate,
  };
}
