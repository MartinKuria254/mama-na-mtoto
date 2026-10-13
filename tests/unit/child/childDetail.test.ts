import { describe, it, expect } from "vitest";
import {
  getLatestGrowthSummary,
  getGrowthTrendAlert,
  getNextVaccinesSummary,
  getClassificationColor,
} from "@/lib/child/childDetail";
import type { Child, Visit, IndicatorResult, Immunization } from "@/lib/db/schema";

const SYNTHETIC_CHILD: Child = {
  id: "child-synth-1",
  first_name: "Amani",
  last_name: "Mwangi",
  sex: "female",
  date_of_birth: "2026-01-01",
  gestational_age_weeks: 40,
  birth_weight_kg: 3.2,
  birth_length_cm: 50.0,
  birth_head_circumference_cm: 34.5,
  malaria_vaccine_area: "no",
  yellow_fever_area: "no",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

describe("childDetail — Latest Growth Result", () => {
  it("returns null when visits list is empty", async () => {
    const summary = await getLatestGrowthSummary(SYNTHETIC_CHILD, [], []);
    expect(summary).toBeNull();
  });

  it("extracts latest visit measurements and indicator results", async () => {
    const visits: Visit[] = [
      {
        id: "visit-1",
        child_id: SYNTHETIC_CHILD.id,
        visit_date: "2026-02-01",
        age_in_days: 31,
        weight_kg: 4.2,
        length_height_cm: 53.5,
        length_measured_lying: true,
        head_circumference_cm: 36.2,
        muac_cm: null,
        bilateral_oedema: false,
        clinical_notes: "Initial follow-up",
        created_at: "2026-02-01T10:00:00Z",
      },
      {
        id: "visit-2",
        child_id: SYNTHETIC_CHILD.id,
        visit_date: "2026-03-01",
        age_in_days: 59,
        weight_kg: 5.1,
        length_height_cm: 57.0,
        length_measured_lying: true,
        head_circumference_cm: 38.0,
        muac_cm: 12.8,
        bilateral_oedema: false,
        clinical_notes: "2 month checkup",
        created_at: "2026-03-01T10:00:00Z",
      },
    ];

    const indicatorResults: IndicatorResult[] = [
      {
        id: "ind-1",
        visit_id: "visit-2",
        child_id: SYNTHETIC_CHILD.id,
        indicator: "wfa",
        z_score: 0.12,
        classification: "normal",
        reference_version: "2006.1",
        calculated_at: "2026-03-01T10:00:00Z",
      },
      {
        id: "ind-2",
        visit_id: "visit-2",
        child_id: SYNTHETIC_CHILD.id,
        indicator: "haz",
        z_score: -0.25,
        classification: "normal",
        reference_version: "2006.1",
        calculated_at: "2026-03-01T10:00:00Z",
      },
      {
        id: "ind-3",
        visit_id: "visit-2",
        child_id: SYNTHETIC_CHILD.id,
        indicator: "whz",
        z_score: 0.35,
        classification: "normal",
        reference_version: "2006.1",
        calculated_at: "2026-03-01T10:00:00Z",
      },
    ];

    const summary = await getLatestGrowthSummary(SYNTHETIC_CHILD, visits, indicatorResults);
    expect(summary).not.toBeNull();
    expect(summary?.visitId).toBe("visit-2");
    expect(summary?.weightKg).toBe(5.1);
    expect(summary?.lengthHeightCm).toBe(57.0);
    expect(summary?.indicators.length).toBe(3);
    expect(summary?.indicators[0].code).toBe("wfa");
    expect(summary?.indicators[0].zScore).toBe(0.12);
    expect(summary?.indicators[0].statusColor).toBe("emerald");
  });

  it("calculates indicator results dynamically when not present in database", async () => {
    const visits: Visit[] = [
      {
        id: "visit-dynamic",
        child_id: SYNTHETIC_CHILD.id,
        visit_date: "2026-03-01",
        age_in_days: 59,
        weight_kg: 5.1,
        length_height_cm: 57.0,
        length_measured_lying: true,
        head_circumference_cm: 38.0,
        muac_cm: 12.8,
        bilateral_oedema: false,
        clinical_notes: null,
        created_at: "2026-03-01T10:00:00Z",
      },
    ];

    const summary = await getLatestGrowthSummary(SYNTHETIC_CHILD, visits, []);
    expect(summary).not.toBeNull();
    expect(summary?.indicators.length).toBeGreaterThan(0);
    const wfa = summary?.indicators.find((i) => i.code === "wfa");
    expect(wfa).toBeDefined();
    expect(typeof wfa?.zScore).toBe("number");
  });
});

describe("childDetail — Growth Trend Alert", () => {
  it("returns no_data when there are no visits", () => {
    const trend = getGrowthTrendAlert(SYNTHETIC_CHILD, [], []);
    expect(trend.status).toBe("no_data");
    expect(trend.hasAlert).toBe(false);
  });

  it("returns baseline when there is exactly 1 visit", () => {
    const visits: Visit[] = [
      {
        id: "v-1",
        child_id: SYNTHETIC_CHILD.id,
        visit_date: "2026-02-01",
        age_in_days: 31,
        weight_kg: 4.2,
        length_height_cm: 54.0,
        length_measured_lying: true,
        head_circumference_cm: 36.0,
        muac_cm: null,
        bilateral_oedema: false,
        clinical_notes: null,
        created_at: "2026-02-01T00:00:00Z",
      },
    ];

    const trend = getGrowthTrendAlert(SYNTHETIC_CHILD, visits, []);
    expect(trend.status).toBe("baseline");
    expect(trend.hasAlert).toBe(false);
  });

  it("triggers critical alert if latest visit has bilateral oedema", () => {
    const visits: Visit[] = [
      {
        id: "v-1",
        child_id: SYNTHETIC_CHILD.id,
        visit_date: "2026-02-01",
        age_in_days: 31,
        weight_kg: 4.2,
        length_height_cm: 54.0,
        length_measured_lying: true,
        head_circumference_cm: 36.0,
        muac_cm: null,
        bilateral_oedema: false,
        clinical_notes: null,
        created_at: "2026-02-01T00:00:00Z",
      },
      {
        id: "v-2",
        child_id: SYNTHETIC_CHILD.id,
        visit_date: "2026-03-01",
        age_in_days: 59,
        weight_kg: 4.8,
        length_height_cm: 57.0,
        length_measured_lying: true,
        head_circumference_cm: 37.5,
        muac_cm: null,
        bilateral_oedema: true, // Oedema present!
        clinical_notes: "Bilateral leg swelling noted",
        created_at: "2026-03-01T00:00:00Z",
      },
    ];

    const trend = getGrowthTrendAlert(SYNTHETIC_CHILD, visits, []);
    expect(trend.hasAlert).toBe(true);
    expect(trend.status).toBe("critical");
    const oedemaAlert = trend.alerts.find((a) => a.type === "oedema");
    expect(oedemaAlert).toBeDefined();
    expect(oedemaAlert?.severity).toBe("critical");
  });

  it("triggers weight_lost alert when weight drops between visits", () => {
    const visits: Visit[] = [
      {
        id: "v-1",
        child_id: SYNTHETIC_CHILD.id,
        visit_date: "2026-02-01",
        age_in_days: 31,
        weight_kg: 4.5,
        length_height_cm: 54.0,
        length_measured_lying: true,
        head_circumference_cm: 36.0,
        muac_cm: null,
        bilateral_oedema: false,
        clinical_notes: null,
        created_at: "2026-02-01T00:00:00Z",
      },
      {
        id: "v-2",
        child_id: SYNTHETIC_CHILD.id,
        visit_date: "2026-02-20",
        age_in_days: 50,
        weight_kg: 4.2, // Lost 0.3 kg
        length_height_cm: 55.0,
        length_measured_lying: true,
        head_circumference_cm: 36.5,
        muac_cm: null,
        bilateral_oedema: false,
        clinical_notes: null,
        created_at: "2026-02-20T00:00:00Z",
      },
    ];

    const trend = getGrowthTrendAlert(SYNTHETIC_CHILD, visits, []);
    expect(trend.hasAlert).toBe(true);
    expect(trend.status).toBe("warning");
    const lossAlert = trend.alerts.find((a) => a.type === "weight_lost");
    expect(lossAlert).toBeDefined();
    expect(lossAlert?.title).toContain("Weight Loss");
  });

  it("returns healthy status when child steadily gains weight across visits", () => {
    const visits: Visit[] = [
      {
        id: "v-1",
        child_id: SYNTHETIC_CHILD.id,
        visit_date: "2026-02-01",
        age_in_days: 31,
        weight_kg: 4.0,
        length_height_cm: 53.0,
        length_measured_lying: true,
        head_circumference_cm: 36.0,
        muac_cm: null,
        bilateral_oedema: false,
        clinical_notes: null,
        created_at: "2026-02-01T00:00:00Z",
      },
      {
        id: "v-2",
        child_id: SYNTHETIC_CHILD.id,
        visit_date: "2026-03-01",
        age_in_days: 59,
        weight_kg: 4.8,
        length_height_cm: 56.5,
        length_measured_lying: true,
        head_circumference_cm: 37.5,
        muac_cm: null,
        bilateral_oedema: false,
        clinical_notes: null,
        created_at: "2026-03-01T00:00:00Z",
      },
    ];

    const indicators: IndicatorResult[] = [
      {
        id: "i-1",
        visit_id: "v-1",
        child_id: SYNTHETIC_CHILD.id,
        indicator: "wfa",
        z_score: 0.1,
        classification: "normal",
        reference_version: "2006.1",
        calculated_at: "2026-02-01T00:00:00Z",
      },
      {
        id: "i-2",
        visit_id: "v-2",
        child_id: SYNTHETIC_CHILD.id,
        indicator: "wfa",
        z_score: 0.2,
        classification: "normal",
        reference_version: "2006.1",
        calculated_at: "2026-03-01T00:00:00Z",
      },
    ];

    const trend = getGrowthTrendAlert(SYNTHETIC_CHILD, visits, indicators);
    expect(trend.hasAlert).toBe(false);
    expect(trend.status).toBe("healthy");
    expect(trend.alerts.length).toBe(0);
  });
});

describe("childDetail — Next Vaccines Due", () => {
  it("computes overdue, due now, and administered summary for a 10-week-old infant", () => {
    // Born 2026-01-01, today is 2026-03-15 (~10 weeks)
    const today = "2026-03-15";
    const immunizations: Immunization[] = [
      {
        id: "imm-bcg",
        child_id: SYNTHETIC_CHILD.id,
        vaccine_code: "BCG",
        dose_number: 1,
        date_administered: "2026-01-02",
        batch_number: "BCG-1",
        facility_name: "Kenyatta National Hospital",
        notes: null,
        created_at: "2026-01-02T00:00:00Z",
      },
      {
        id: "imm-opv0",
        child_id: SYNTHETIC_CHILD.id,
        vaccine_code: "OPV_0",
        dose_number: 0,
        date_administered: "2026-01-02",
        batch_number: "OPV-0",
        facility_name: "Kenyatta National Hospital",
        notes: null,
        created_at: "2026-01-02T00:00:00Z",
      },
    ];

    const summary = getNextVaccinesSummary(SYNTHETIC_CHILD, immunizations, today);
    expect(summary.administeredCount).toBe(2);
    expect(summary.totalDosesCount).toBeGreaterThan(10);
    // 6-week vaccines (Penta 1, PCV 1, Rota 1, OPV 1) were due around mid-February (2026-02-12)
    // By 2026-03-15, they are either due now or overdue
    const pendingDue = [...summary.overdue, ...summary.dueNow];
    expect(pendingDue.length).toBeGreaterThan(0);
    const hasPenta1 = pendingDue.some((d) => d.dose.code === "PENTA_1");
    expect(hasPenta1).toBe(true);
    expect(summary.isUpToDate).toBe(false);
  });

  it("identifies when all vaccines up to date", () => {
    // Newborn child, born today
    const newbornChild: Child = {
      ...SYNTHETIC_CHILD,
      date_of_birth: "2026-10-10",
    };
    const today = "2026-10-10";
    const immunizations: Immunization[] = [
      {
        id: "imm-bcg",
        child_id: newbornChild.id,
        vaccine_code: "BCG",
        dose_number: 1,
        date_administered: "2026-10-10",
        created_at: "2026-10-10T00:00:00Z",
      },
      {
        id: "imm-opv0",
        child_id: newbornChild.id,
        vaccine_code: "OPV_0",
        dose_number: 0,
        date_administered: "2026-10-10",
        created_at: "2026-10-10T00:00:00Z",
      },
    ];

    const summary = getNextVaccinesSummary(newbornChild, immunizations, today);
    expect(summary.overdue.length).toBe(0);
    expect(summary.dueNow.length).toBe(0);
    expect(summary.isUpToDate).toBe(true);
    expect(summary.upcomingNext.length).toBeGreaterThan(0);
    // Upcoming next should be the 6-week vaccines
    expect(summary.upcomingNext.some((d) => d.dose.code === "PENTA_1")).toBe(true);
  });
});

describe("getClassificationColor", () => {
  it("returns emerald for normal", () => {
    expect(getClassificationColor("normal")).toBe("emerald");
  });
  it("returns amber for low, moderate, and high", () => {
    expect(getClassificationColor("low")).toBe("amber");
    expect(getClassificationColor("moderate")).toBe("amber");
    expect(getClassificationColor("high")).toBe("amber");
  });
  it("returns rose for severe and severely_low", () => {
    expect(getClassificationColor("severely_low")).toBe("rose");
    expect(getClassificationColor("severe")).toBe("rose");
  });
});
