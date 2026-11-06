/**
 * Pure Report Model Builder for Mama na Mtoto Child Health Summary.
 *
 * PRIVACY RULES:
 * - 100% on-device pure transformation; no network or storage calls.
 * - When includeChildName is false, the child's name is completely excluded.
 * - All strings are translated and sanitized for jsPDF WinAnsi fonts.
 */

import type { Visit, IndicatorResult } from "../db/schema";
import type { ChildBundle } from "../db/services/visit";
import { WHO_REFERENCE_VERSION } from "../growth/config";
import { calculateAgeInDays } from "../growth/age";
import { formatChildAge } from "../utils/formatAge";
import { isZScorePlausible, isAbsoluteValuePlausible } from "../growth/plausibility";
import type { Indicator } from "../growth/types";
import { buildSchedule, getKepiSchedule } from "../kepi/schedule";
import type { VaccineChild, AdministeredRecord } from "../kepi/types";
import { sanitizePdfText } from "./sanitizer";
import { getChecklist } from "../milestones/engine";
import { milestoneText } from "../milestones/data";
import {
  PDF_CHART_MAX_X_MONTHS,
  PDF_CHART_MIN_X_MONTHS,
  PDF_CHART_X_AHEAD_MONTHS,
  PDF_CHART_Y_MAX,
  PDF_CHART_Y_MIN,
  PDF_REPORT_DEFAULT_LANGUAGE,
  PDF_REPORT_INCLUDE_NAME_DEFAULT,
} from "./pdfConfig";

export interface ReportOptions {
  includeChildName?: boolean;
  language?: "en" | "sw";
}

export interface ReportHeader {
  title: string;
  childName: string | null;
  dateOfBirth: string;
  sex: string;
  currentAge: string;
  generatedDate: string;
  growthReferenceVersion: string;
  scheduleVersion: string;
}

export interface ReportMeasurementSummaryItem {
  code: "wfa" | "haz" | "whz" | "hcz";
  name: string;
  value: string;
  zScore: string;
  category: string;
  isFlagged: boolean;
}

export interface ReportLatestSummary {
  visitDate: string;
  ageDisplay: string;
  measurements: ReportMeasurementSummaryItem[];
  muacDisplay: string | null;
  muacBand: string | null;
  trendAlerts: string[];
  healthWorkerNotice: string | null;
}

export interface ChartPoint {
  ageMonths: number;
  zScore: number;
  clampedZScore: number;
  isClamped: boolean;
  visitDate: string;
  isPlausible: boolean;
}

export interface ReportChartSeries {
  indicator: "wfa" | "haz" | "whz" | "hcz";
  title: string;
  hasData: boolean;
  emptyMessage?: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  points: ChartPoint[]; // Plausible points only
  flaggedPointsCount: number;
}

export interface ReportVisitRow {
  visitDate: string;
  ageDisplay: string;
  weight: string;
  height: string;
  headCirc: string;
  muac: string;
  waz: string;
  haz: string;
  whz: string;
  hcz: string;
  isFlagged: boolean;
  notes: string;
}

export interface ReportAdministeredVaccine {
  vaccineName: string;
  doseNumber: number;
  dateAdministered: string;
  batchNumber: string;
}

export interface ReportRemainingVaccine {
  contactNumber: number;
  contactName: string;
  vaccineName: string;
  doseNumber: number;
  dueDate: string;
  status: string;
}

export interface ReportVaccinesSection {
  administered: ReportAdministeredVaccine[];
  remaining: ReportRemainingVaccine[];
}

export interface ReportDevelopmentSection {
  title: string;
  checkpoints: Array<{ months: number; yesCount: number; total: number }>;
  checkpointSummaries: string[];
  currentNoticed: string[];
  lostSkillMonths: number[];
  lostSkillSummaries: string[];
  note: string;
}

export interface ReportFooter {
  disclaimer: string;
  pageText: (page: number, total: number) => string;
}

export interface ReportModel {
  header: ReportHeader;
  latestSummary: ReportLatestSummary | null;
  charts: ReportChartSeries[];
  visits: ReportVisitRow[];
  vaccines: ReportVaccinesSection;
  development: ReportDevelopmentSection | null;
  footer: ReportFooter;
  options: {
    includeChildName: boolean;
    language: "en" | "sw";
  };
}

/**
 * Text translations for English and Swahili report content.
 */
const TEXTS = {
  en: {
    headerTitle: "Mama na Mtoto child health summary",
    dateOfBirth: "Date of Birth",
    sex: "Sex",
    boy: "Boy",
    girl: "Girl",
    currentAge: "Current Age",
    generatedDate: "Generated Date",
    growthRef: "Growth reference",
    scheduleRef: "Schedule version",
    latestTitle: "Latest Measurements & Health Status",
    muac: "MUAC",
    muacNormal: "Normal (>= 12.5 cm)",
    muacMam: "Moderate Acute Malnutrition (11.5 - 12.4 cm)",
    muacSam: "Severe Acute Malnutrition (< 11.5 cm)",
    showHealthWorker: "Please show this to a health worker.",
    noMeasurementsYet: "No measurements recorded yet.",
    wfaTitle: "Weight-for-Age (WAZ)",
    hazTitle: "Length/Height-for-Age (HAZ)",
    whzTitle: "Weight-for-Length/Height (WHZ)",
    hczTitle: "Head Circumference-for-Age (HCZ)",
    visitHistoryTitle: "Clinic Visit History",
    date: "Date",
    age: "Age",
    weight: "Weight",
    height: "Height/Length",
    headCirc: "Head Circ.",
    lyingShort: "L",
    standingShort: "S",
    vaccinesTitle: "Immunization Records (KEPI Schedule)",
    administeredTitle: "Administered Vaccines",
    remainingTitle: "Remaining & Upcoming Schedule",
    vaccineCol: "Vaccine",
    doseCol: "Dose",
    statusCol: "Status",
    dateGivenCol: "Date Given",
    dueDateCol: "Due Date",
    batchCol: "Batch No.",
    contactCol: "Contact",
    statusUpcoming: "Upcoming",
    statusDue: "Due Now",
    statusOverdue: "Overdue",
    statusConditional: "Conditional",
    statusNotApplicable: "Not Applicable",
    statusWindowClosed: "Window closed",
    disclaimer:
      "Generated by Mama na Mtoto on {{date}}. This is a companion summary and does not replace the official MOH 216 handbook. It is not a medical diagnosis; speak to a health worker about any concern.",
    pagePrefix: "Page",
    ofWord: "of",
    implausibleFlag: "Implausible measurement flagged; excluded from growth chart.",
    normalCategory: "Normal",
    underweightCategory: "Underweight",
    severelyUnderweightCategory: "Severely underweight",
    stuntedCategory: "Stunted",
    severelyStuntedCategory: "Severely stunted",
    wastedCategory: "Wasted",
    severelyWastedCategory: "Severely wasted",
    overweightCategory: "Overweight",
    obeseCategory: "Obese",
    microcephalyCategory: "Possible microcephaly",
    macrocephalyCategory: "Macrocephaly",
  },
  sw: {
    headerTitle: "Muhtasari wa Afya ya Mtoto - Mama na Mtoto",
    dateOfBirth: "Tarehe ya Kuzaliwa",
    sex: "Jinsia",
    boy: "Mvulana",
    girl: "Msichana",
    currentAge: "Umri wa Sasa",
    generatedDate: "Tarehe ya Kutolewa",
    growthRef: "Rejea ya ukuaji",
    scheduleRef: "Toleo la ratiba",
    latestTitle: "Vipimo vya Hivi Karibuni na Hali ya Afya",
    muac: "MUAC (Mzingo wa Mkono)",
    muacNormal: "Kawaida (>= 12.5 cm)",
    muacMam: "Utapiamlo wa Wastani (11.5 - 12.4 cm)",
    muacSam: "Utapiamlo Mkali (< 11.5 cm)",
    showHealthWorker: "Tafadhali onyesha hili kwa mhudumu wa afya.",
    noMeasurementsYet: "Hakuna vipimo vilivyorekodiwa bado.",
    wfaTitle: "Uzito kwa Umri (WAZ)",
    hazTitle: "Urefu kwa Umri (HAZ)",
    whzTitle: "Uzito kwa Urefu (WHZ)",
    hczTitle: "Mzingo wa Kichwa kwa Umri (HCZ)",
    visitHistoryTitle: "Historia ya Ziara za Kliniki",
    date: "Tarehe",
    age: "Umri",
    weight: "Uzito",
    height: "Urefu",
    headCirc: "Mzingo wa Kichwa",
    lyingShort: "K",
    standingShort: "W",
    vaccinesTitle: "Kumbukumbu za Chanjo (Ratiba ya KEPI)",
    administeredTitle: "Chanjo Zilizotolewa",
    remainingTitle: "Ratiba Iliyobaki na Ijayo",
    vaccineCol: "Chanjo",
    doseCol: "Awamu",
    statusCol: "Hali",
    dateGivenCol: "Tarehe ya Kuchanjwa",
    dueDateCol: "Tarehe ya Kutarajiwa",
    batchCol: "Nambari ya Kundi",
    contactCol: "Mawasiliano ya Kliniki",
    statusUpcoming: "Inayokuja",
    statusDue: "Inastahili Sasa",
    statusOverdue: "Imechelewa",
    statusConditional: "Kulingana na Eneo",
    statusNotApplicable: "Haitumiki",
    statusWindowClosed: "Dirisha limefungwa",
    disclaimer:
      "Imetolewa na Mama na Mtoto tarehe {{date}}. Huu ni muhtasari saidizi na hauchukui nafasi ya kitabu rasmi cha MOH 216. Sio utambuzi wa kimatibabu; zungumza na mhudumu wa afya kuhusu wasiwasi wowote.",
    pagePrefix: "Ukurasa",
    ofWord: "wa",
    implausibleFlag: "Kipimo kisichowezekana kimebainishwa; kimetengwa kwenye chati.",
    normalCategory: "Kawaida",
    underweightCategory: "Uzito wa chini",
    severelyUnderweightCategory: "Uzito wa chini sana",
    stuntedCategory: "Kudumaa",
    severelyStuntedCategory: "Kudumaa sana",
    wastedCategory: "Kukonda",
    severelyWastedCategory: "Kukonda sana",
    overweightCategory: "Uzito uliozidi",
    obeseCategory: "Unene uliopindukia",
    microcephalyCategory: "Uwezekano wa kichwa kidogo",
    macrocephalyCategory: "Kichwa kikubwa",
  },
};

function formatZScore(z: number | null | undefined): string {
  if (z === null || z === undefined || isNaN(z)) return "-";
  const sign = z > 0 ? "+" : "";
  return `${sign}${z.toFixed(2)} SD`;
}

function checkVisitIndicatorPlausible(
  visit: Visit,
  indicator: "wfa" | "haz" | "whz" | "hcz",
  zScore: number | null | undefined
): boolean {
  if (zScore === null || zScore === undefined) return true;

  const indMap: Record<string, Indicator> = {
    wfa: "WAZ",
    haz: "HAZ",
    whz: "WHZ",
    hcz: "HCZ",
  };

  const indUpper = indMap[indicator];
  if (!isZScorePlausible(zScore, indUpper)) {
    return false;
  }

  if (indicator === "wfa" && visit.weight_kg !== null && visit.weight_kg !== undefined) {
    if (!isAbsoluteValuePlausible(visit.weight_kg, "weight_kg")) return false;
  }
  if (
    indicator === "haz" &&
    visit.length_height_cm !== null &&
    visit.length_height_cm !== undefined
  ) {
    if (!isAbsoluteValuePlausible(visit.length_height_cm, "length_height_cm")) return false;
  }
  if (indicator === "whz") {
    if (
      visit.weight_kg !== null &&
      visit.weight_kg !== undefined &&
      !isAbsoluteValuePlausible(visit.weight_kg, "weight_kg")
    ) {
      return false;
    }
    if (
      visit.length_height_cm !== null &&
      visit.length_height_cm !== undefined &&
      !isAbsoluteValuePlausible(visit.length_height_cm, "length_height_cm")
    ) {
      return false;
    }
  }
  if (
    indicator === "hcz" &&
    visit.head_circumference_cm !== null &&
    visit.head_circumference_cm !== undefined
  ) {
    if (!isAbsoluteValuePlausible(visit.head_circumference_cm, "head_circumference_cm"))
      return false;
  }

  return true;
}

function formatCategoryText(cat: string, lang: "en" | "sw"): string {
  const t = TEXTS[lang];
  switch (cat) {
    case "normal":
      return t.normalCategory;
    case "underweight":
      return t.underweightCategory;
    case "severely_underweight":
      return t.severelyUnderweightCategory;
    case "stunted":
      return t.stuntedCategory;
    case "severely_stunted":
      return t.severelyStuntedCategory;
    case "wasted":
      return t.wastedCategory;
    case "severely_wasted":
      return t.severelyWastedCategory;
    case "overweight":
      return t.overweightCategory;
    case "obese":
      return t.obeseCategory;
    case "possible_microcephaly":
      return t.microcephalyCategory;
    case "macrocephaly":
      return t.macrocephalyCategory;
    default:
      return cat;
  }
}

/**
 * Builds the pure, complete report model from health data.
 */
export function buildReportModel(
  bundle: ChildBundle,
  options: ReportOptions = {},
  now: Date | string = new Date()
): ReportModel {
  const includeName = options.includeChildName ?? PDF_REPORT_INCLUDE_NAME_DEFAULT;
  const lang = options.language ?? PDF_REPORT_DEFAULT_LANGUAGE;
  const t = TEXTS[lang];

  const nowObj = typeof now === "string" ? new Date(now) : now;
  const todayStr = nowObj.toISOString().split("T")[0];

  const child = bundle.child;
  const visits = [...(bundle.visits || [])].sort((a, b) =>
    a.visit_date.localeCompare(b.visit_date)
  );
  const indicatorResults = bundle.indicatorResults || [];
  const immunizations = bundle.immunizations || [];
  const developmentChecklist = getChecklist(
    child,
    bundle.milestoneObservations ?? [],
    bundle.milestoneCheckpoints ?? [],
    todayStr
  );
  const development: ReportDevelopmentSection = {
    title: lang === "sw" ? "Ukuaji" : "Development",
    checkpoints: developmentChecklist.checkpoints
      .filter((checkpoint) => checkpoint.months <= developmentChecklist.current.months)
      .map((checkpoint) => ({
        months: checkpoint.months,
        yesCount: checkpoint.yesCount,
        total: checkpoint.total,
      })),
    checkpointSummaries: developmentChecklist.checkpoints
      .filter((checkpoint) => checkpoint.months <= developmentChecklist.current.months)
      .map((checkpoint) =>
        lang === "sw"
          ? `Karibu miezi ${checkpoint.months}: ${checkpoint.yesCount} kati ya ${checkpoint.total} zimeonekana`
          : `Around ${checkpoint.months} months: ${checkpoint.yesCount} of ${checkpoint.total} noticed`
      ),
    currentNoticed: developmentChecklist.current.items
      .filter((item) => item.answer === "not_yet" || item.answer === "not_sure")
      .map((item) => {
        const answerText =
          item.answer === "not_yet"
            ? lang === "sw"
              ? "Bado"
              : "Not yet"
            : lang === "sw"
              ? "Sina uhakika"
              : "Not sure";
        return sanitizePdfText(`${answerText}: ${milestoneText(item, lang)}`);
      }),
    lostSkillMonths: developmentChecklist.checkpoints
      .filter(
        (checkpoint) =>
          checkpoint.months <= developmentChecklist.current.months && checkpoint.lostSkill
      )
      .map((checkpoint) => checkpoint.months),
    lostSkillSummaries: developmentChecklist.checkpoints
      .filter(
        (checkpoint) =>
          checkpoint.months <= developmentChecklist.current.months && checkpoint.lostSkill
      )
      .map((checkpoint) =>
        lang === "sw"
          ? `Ujuzi uliopotea umebainishwa karibu miezi ${checkpoint.months}`
          : `Lost skill noted around ${checkpoint.months} months`
      ),
    note: sanitizePdfText(
      lang === "sw"
        ? "Haya ni mambo ambayo watoto wengi hufanya kufikia umri huu. Huu si mtihani."
        : "These are things many children do by this age. They are not a test."
    ),
  };

  // 1. Header
  const ageResult = formatChildAge(child.date_of_birth, lang, todayStr);
  const scheduleData = getKepiSchedule();

  const header: ReportHeader = {
    title: sanitizePdfText(t.headerTitle),
    childName: includeName
      ? sanitizePdfText(`${child.first_name} ${child.last_name}`.trim())
      : null,
    dateOfBirth: sanitizePdfText(child.date_of_birth),
    sex: sanitizePdfText(child.sex === "female" ? t.girl : t.boy),
    currentAge: sanitizePdfText(ageResult.displayText),
    generatedDate: sanitizePdfText(todayStr),
    growthReferenceVersion: sanitizePdfText(`WHO ${WHO_REFERENCE_VERSION}`),
    scheduleVersion: sanitizePdfText(`KEPI ${scheduleData.schedule_version}`),
  };

  // 2. Latest Measurements Summary
  let latestSummary: ReportLatestSummary | null = null;
  const latestVisit = visits.length > 0 ? visits[visits.length - 1] : null;

  if (latestVisit) {
    const visitIndicators = indicatorResults.filter((r) => r.visit_id === latestVisit.id);

    const measurements: ReportMeasurementSummaryItem[] = [];
    const indCodes: Array<"wfa" | "haz" | "whz" | "hcz"> = ["wfa", "haz", "whz", "hcz"];

    let hasAbnormalFlag = false;

    for (const code of indCodes) {
      const match = visitIndicators.find((r) => r.indicator === code);
      if (match) {
        const isPlausible = checkVisitIndicatorPlausible(latestVisit, code, match.z_score);
        const isAbnormal =
          match.classification !== "normal" && match.classification !== "not_applicable";

        if (isAbnormal || !isPlausible) {
          hasAbnormalFlag = true;
        }

        let valStr = "-";
        if (code === "wfa" && latestVisit.weight_kg) {
          valStr = `${latestVisit.weight_kg} kg`;
        } else if (code === "haz" && latestVisit.length_height_cm) {
          valStr = `${latestVisit.length_height_cm} cm (${
            latestVisit.length_measured_lying ? t.lyingShort : t.standingShort
          })`;
        } else if (code === "whz" && latestVisit.weight_kg && latestVisit.length_height_cm) {
          valStr = `${latestVisit.weight_kg} kg / ${latestVisit.length_height_cm} cm`;
        } else if (code === "hcz" && latestVisit.head_circumference_cm) {
          valStr = `${latestVisit.head_circumference_cm} cm`;
        }

        const nameLabel =
          code === "wfa"
            ? t.wfaTitle
            : code === "haz"
              ? t.hazTitle
              : code === "whz"
                ? t.whzTitle
                : t.hczTitle;

        measurements.push({
          code,
          name: sanitizePdfText(nameLabel),
          value: sanitizePdfText(valStr),
          zScore: sanitizePdfText(formatZScore(match.z_score)),
          category: sanitizePdfText(
            isPlausible ? formatCategoryText(match.classification, lang) : t.implausibleFlag
          ),
          isFlagged: !isPlausible || isAbnormal,
        });
      }
    }

    // MUAC
    let muacBand: string | null = null;
    let muacDisplay: string | null = null;
    if (latestVisit.muac_cm !== null && latestVisit.muac_cm !== undefined) {
      muacDisplay = `${latestVisit.muac_cm} cm`;
      if (latestVisit.muac_cm < 11.5) {
        muacBand = t.muacSam;
        hasAbnormalFlag = true;
      } else if (latestVisit.muac_cm <= 12.4) {
        muacBand = t.muacMam;
        hasAbnormalFlag = true;
      } else {
        muacBand = t.muacNormal;
      }
    }

    // Bilateral Oedema
    if (latestVisit.bilateral_oedema) {
      hasAbnormalFlag = true;
    }

    const trendAlerts: string[] = [];
    if (latestVisit.bilateral_oedema) {
      trendAlerts.push(
        lang === "sw"
          ? "Uvimbe wa miguu yote miwili (Bilateral Oedema) umebainishwa."
          : "Bilateral pitting oedema recorded."
      );
    }

    latestSummary = {
      visitDate: sanitizePdfText(latestVisit.visit_date),
      ageDisplay: sanitizePdfText(
        formatChildAge(child.date_of_birth, lang, latestVisit.visit_date).displayText
      ),
      measurements,
      muacDisplay: sanitizePdfText(muacDisplay),
      muacBand: sanitizePdfText(muacBand),
      trendAlerts: trendAlerts.map(sanitizePdfText),
      healthWorkerNotice: hasAbnormalFlag ? sanitizePdfText(t.showHealthWorker) : null,
    };
  }

  // 3. Growth Charts
  const currentAgeDays = calculateAgeInDays(child.date_of_birth, todayStr);
  const currentAgeMonths = Math.max(0, currentAgeDays / 30.4375);
  const chartXMax = Math.min(
    PDF_CHART_MAX_X_MONTHS,
    Math.max(PDF_CHART_MIN_X_MONTHS, Math.ceil(currentAgeMonths) + PDF_CHART_X_AHEAD_MONTHS)
  );

  const chartIndicators: Array<{ code: "wfa" | "haz" | "whz" | "hcz"; title: string }> = [
    { code: "wfa", title: t.wfaTitle },
    { code: "haz", title: t.hazTitle },
    { code: "whz", title: t.whzTitle },
    { code: "hcz", title: t.hczTitle },
  ];

  const charts: ReportChartSeries[] = [];

  for (const { code, title } of chartIndicators) {
    const rawPoints: ChartPoint[] = [];
    let flaggedCount = 0;

    for (const v of visits) {
      const match = indicatorResults.find((r) => r.visit_id === v.id && r.indicator === code);
      if (match && match.z_score !== null && match.z_score !== undefined) {
        const isPlausible = checkVisitIndicatorPlausible(v, code, match.z_score);
        const ageMonths = Math.max(0, v.age_in_days / 30.4375);
        const z = match.z_score;
        const clampedZ = Math.min(PDF_CHART_Y_MAX, Math.max(PDF_CHART_Y_MIN, z));
        const isClamped = z < PDF_CHART_Y_MIN || z > PDF_CHART_Y_MAX;

        if (isPlausible) {
          rawPoints.push({
            ageMonths: Number(ageMonths.toFixed(2)),
            zScore: Number(z.toFixed(2)),
            clampedZScore: Number(clampedZ.toFixed(2)),
            isClamped,
            visitDate: v.visit_date,
            isPlausible: true,
          });
        } else {
          flaggedCount++;
        }
      }
    }

    const hasData = rawPoints.length > 0;
    charts.push({
      indicator: code,
      title: sanitizePdfText(title),
      hasData,
      emptyMessage: hasData ? undefined : sanitizePdfText(t.noMeasurementsYet),
      xMin: 0,
      xMax: chartXMax,
      yMin: PDF_CHART_Y_MIN,
      yMax: PDF_CHART_Y_MAX,
      points: rawPoints,
      flaggedPointsCount: flaggedCount,
    });
  }

  // 4. Visit Table (chronological ascending)
  const visitRows: ReportVisitRow[] = visits.map((v) => {
    const indMap: Record<string, IndicatorResult> = {};
    for (const r of indicatorResults) {
      if (r.visit_id === v.id) {
        indMap[r.indicator] = r;
      }
    }

    let isFlagged = false;
    const flagNotes: string[] = [];

    const formatIndCol = (code: "wfa" | "haz" | "whz" | "hcz"): string => {
      const match = indMap[code];
      if (!match || match.z_score === null || match.z_score === undefined) {
        return "-";
      }
      const isPlausible = checkVisitIndicatorPlausible(v, code, match.z_score);
      if (!isPlausible) {
        isFlagged = true;
        flagNotes.push(`${code.toUpperCase()}: implausible`);
        return `${formatZScore(match.z_score)} [!]`;
      }
      return `${formatZScore(match.z_score)} (${formatCategoryText(match.classification, lang)})`;
    };

    const wazStr = formatIndCol("wfa");
    const hazStr = formatIndCol("haz");
    const whzStr = formatIndCol("whz");
    const hczStr = formatIndCol("hcz");

    const posture = v.length_measured_lying ? t.lyingShort : t.standingShort;
    const heightStr = v.length_height_cm ? `${v.length_height_cm} (${posture})` : "-";
    const weightStr = v.weight_kg ? `${v.weight_kg}` : "-";
    const headCircStr = v.head_circumference_cm ? `${v.head_circumference_cm}` : "-";
    const muacStr = v.muac_cm ? `${v.muac_cm}` : "-";

    const vAge = formatChildAge(child.date_of_birth, lang, v.visit_date).displayText;

    let notesText = v.clinical_notes || "";
    if (v.bilateral_oedema) {
      notesText = notesText ? `Oedema; ${notesText}` : "Oedema";
    }
    if (flagNotes.length > 0) {
      notesText = notesText ? `${notesText} (${flagNotes.join(", ")})` : flagNotes.join(", ");
    }

    return {
      visitDate: sanitizePdfText(v.visit_date),
      ageDisplay: sanitizePdfText(vAge),
      weight: sanitizePdfText(weightStr),
      height: sanitizePdfText(heightStr),
      headCirc: sanitizePdfText(headCircStr),
      muac: sanitizePdfText(muacStr),
      waz: sanitizePdfText(wazStr),
      haz: sanitizePdfText(hazStr),
      whz: sanitizePdfText(whzStr),
      hcz: sanitizePdfText(hczStr),
      isFlagged,
      notes: sanitizePdfText(notesText),
    };
  });

  // 5. Vaccines Section
  // Administered doses
  const adminRecords: AdministeredRecord[] = immunizations.map((i) => ({
    vaccine_code: i.vaccine_code,
    date_administered: i.date_administered,
  }));

  const vaccineChild: VaccineChild = {
    id: child.id,
    date_of_birth: child.date_of_birth,
    sex: child.sex,
    malaria_vaccine_area: child.malaria_vaccine_area,
    yellow_fever_area: child.yellow_fever_area,
    first_name: child.first_name,
  };

  const scheduleResults = buildSchedule(vaccineChild, adminRecords, todayStr);

  const administeredList: ReportAdministeredVaccine[] = [];
  const remainingList: ReportRemainingVaccine[] = [];

  // Map administered
  for (const imm of immunizations) {
    const doseDef = scheduleData.doses.find((d) => d.code === imm.vaccine_code);
    const vName =
      lang === "sw" && doseDef?.name_sw ? doseDef.name_sw : doseDef?.name || imm.vaccine_code;
    administeredList.push({
      vaccineName: sanitizePdfText(vName),
      doseNumber: imm.dose_number,
      dateAdministered: sanitizePdfText(imm.date_administered),
      batchNumber: sanitizePdfText(imm.batch_number || "-"),
    });
  }

  // Sort administered by date
  administeredList.sort((a, b) => a.dateAdministered.localeCompare(b.dateAdministered));

  // Map remaining doses
  for (const res of scheduleResults) {
    if (res.status !== "administered") {
      const vName = lang === "sw" && res.dose.name_sw ? res.dose.name_sw : res.dose.name;
      const contactLabel = `Contact ${res.dose.contact_number} (${res.dose.recommended_age.value} ${res.dose.recommended_age.unit})`;

      let statusLabel = res.status as string;
      if (res.status === "upcoming") statusLabel = t.statusUpcoming;
      else if (res.status === "due") statusLabel = t.statusDue;
      else if (res.status === "overdue") statusLabel = t.statusOverdue;
      else if (res.status === "conditional") statusLabel = t.statusConditional;
      else if (res.status === "not_applicable") statusLabel = t.statusNotApplicable;

      remainingList.push({
        contactNumber: res.dose.contact_number,
        contactName: sanitizePdfText(contactLabel),
        vaccineName: sanitizePdfText(vName),
        doseNumber: res.dose.dose_number,
        dueDate: sanitizePdfText(res.recommended_date),
        status: sanitizePdfText(statusLabel),
      });
    }
  }

  // Sort remaining by due date
  remainingList.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  // 6. Footer
  const footer: ReportFooter = {
    disclaimer: sanitizePdfText(t.disclaimer.replace("{{date}}", todayStr)),
    pageText: (page: number, total: number) =>
      sanitizePdfText(`${t.pagePrefix} ${page} ${t.ofWord} ${total}`),
  };

  return {
    header,
    latestSummary,
    charts,
    visits: visitRows,
    vaccines: {
      administered: administeredList,
      remaining: remainingList,
    },
    development,
    footer,
    options: {
      includeChildName: includeName,
      language: lang,
    },
  };
}
