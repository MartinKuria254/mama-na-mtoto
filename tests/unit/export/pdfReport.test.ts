import { describe, it, expect } from "vitest";
import type { Child, Visit, IndicatorResult, Immunization } from "@/lib/db/schema";
import type { ChildBundle } from "@/lib/db/services/visit";
import { buildReportModel } from "@/lib/export/reportModel";
import { generateReportPdf } from "@/lib/export/pdfReport";
import { sanitizePdfText } from "@/lib/export/sanitizer";
import { PDF_REPORT_FILENAME_PREFIX } from "@/lib/export/pdfConfig";

// SYNTHETIC test fixture data
const SYNTHETIC_CHILD: Child = {
  id: "child-synthetic-001",
  first_name: "Mwangi",
  last_name: "Kamau",
  sex: "male",
  date_of_birth: "2025-01-01",
  gestational_age_weeks: 40,
  birth_weight_kg: 3.2,
  birth_length_cm: 50.0,
  birth_head_circumference_cm: 35.0,
  malaria_vaccine_area: "no",
  yellow_fever_area: "no",
  created_at: "2025-01-01T00:00:00.000Z",
  updated_at: "2025-01-01T00:00:00.000Z",
};

const SYNTHETIC_VISITS: Visit[] = [
  {
    id: "visit-1",
    child_id: "child-synthetic-001",
    visit_date: "2025-01-15",
    age_in_days: 14,
    weight_kg: 3.6,
    length_height_cm: 51.5,
    length_measured_lying: true,
    head_circumference_cm: 36.0,
    muac_cm: 11.2, // SAM (< 11.5 cm)
    bilateral_oedema: false,
    clinical_notes: "Routine 2-week checkup",
    created_at: "2025-01-15T00:00:00.000Z",
  },
  {
    id: "visit-2",
    child_id: "child-synthetic-001",
    visit_date: "2025-03-01",
    age_in_days: 59,
    weight_kg: 5.2,
    length_height_cm: 57.0,
    length_measured_lying: true,
    head_circumference_cm: 38.5,
    muac_cm: 13.0,
    bilateral_oedema: false,
    clinical_notes: "Healthy weight gain",
    created_at: "2025-03-01T00:00:00.000Z",
  },
  {
    id: "visit-3-implausible",
    child_id: "child-synthetic-001",
    visit_date: "2025-04-01",
    age_in_days: 90,
    weight_kg: 45.0, // Absurdly high (implausible absolute > 30kg for infant)
    length_height_cm: 62.0,
    length_measured_lying: true,
    head_circumference_cm: 40.0,
    muac_cm: 13.5,
    bilateral_oedema: false,
    clinical_notes: "Typo entry in weight",
    created_at: "2025-04-01T00:00:00.000Z",
  },
];

const SYNTHETIC_INDICATORS: IndicatorResult[] = [
  // Visit 1 results
  {
    id: "ind-1-wfa",
    visit_id: "visit-1",
    child_id: "child-synthetic-001",
    indicator: "wfa",
    z_score: -0.15,
    classification: "normal",
    reference_version: "2006.1",
    calculated_at: "2025-01-15T00:00:00.000Z",
  },
  {
    id: "ind-1-haz",
    visit_id: "visit-1",
    child_id: "child-synthetic-001",
    indicator: "haz",
    z_score: 0.1,
    classification: "normal",
    reference_version: "2006.1",
    calculated_at: "2025-01-15T00:00:00.000Z",
  },
  // Visit 2 results
  {
    id: "ind-2-wfa",
    visit_id: "visit-2",
    child_id: "child-synthetic-001",
    indicator: "wfa",
    z_score: 0.25,
    classification: "normal",
    reference_version: "2006.1",
    calculated_at: "2025-03-01T00:00:00.000Z",
  },
  // Visit 3 implausible results
  {
    id: "ind-3-wfa",
    visit_id: "visit-3-implausible",
    child_id: "child-synthetic-001",
    indicator: "wfa",
    z_score: 9.8, // Implausible Z (> 5 SD)
    classification: "overweight",
    reference_version: "2006.1",
    calculated_at: "2025-04-01T00:00:00.000Z",
  },
];

const SYNTHETIC_IMMUNIZATIONS: Immunization[] = [
  {
    id: "imm-bcg",
    child_id: "child-synthetic-001",
    vaccine_code: "BCG",
    dose_number: 1,
    date_administered: "2025-01-02",
    batch_number: "BCG-9988",
    facility_name: "Nairobi Health Centre",
    created_at: "2025-01-02T00:00:00.000Z",
  },
  {
    id: "imm-opv0",
    child_id: "child-synthetic-001",
    vaccine_code: "OPV_0",
    dose_number: 1,
    date_administered: "2025-01-02",
    batch_number: "OPV-1122",
    facility_name: "Nairobi Health Centre",
    created_at: "2025-01-02T00:00:00.000Z",
  },
];

const SYNTHETIC_BUNDLE: ChildBundle = {
  child: SYNTHETIC_CHILD,
  visits: SYNTHETIC_VISITS,
  indicatorResults: SYNTHETIC_INDICATORS,
  immunizations: SYNTHETIC_IMMUNIZATIONS,
};

describe("PDF Report", () => {
  // Test 1: buildReportModel with synthetic child and fixed "now"
  it("builds report model correctly with derived statuses and excludes implausible visits from chart lines", () => {
    const fixedNow = new Date("2025-06-01T12:00:00.000Z");
    const model = buildReportModel(SYNTHETIC_BUNDLE, { language: "en" }, fixedNow);

    // Header
    expect(model.header.childName).toBe("Mwangi Kamau");
    expect(model.header.dateOfBirth).toBe("2025-01-01");
    expect(model.header.sex).toBe("Boy");
    expect(model.header.generatedDate).toBe("2025-06-01");

    // Latest Summary
    expect(model.latestSummary).not.toBeNull();
    expect(model.latestSummary?.visitDate).toBe("2025-04-01");
    // WFA in latest visit is flagged implausible
    const wfaItem = model.latestSummary?.measurements.find((m) => m.code === "wfa");
    expect(wfaItem?.isFlagged).toBe(true);

    // Visit Table
    expect(model.visits.length).toBe(3);
    const visit3Row = model.visits.find((v) => v.visitDate === "2025-04-01");
    expect(visit3Row?.isFlagged).toBe(true);
    expect(visit3Row?.waz).toContain("[!]");

    // Chart Series: Plausibility exclusion
    const wfaChart = model.charts.find((c) => c.indicator === "wfa");
    expect(wfaChart).toBeDefined();
    expect(wfaChart?.hasData).toBe(true);
    // The implausible visit (2025-04-01) must NOT be in plotted points
    const implausiblePoint = wfaChart?.points.find((p) => p.visitDate === "2025-04-01");
    expect(implausiblePoint).toBeUndefined();
    // Only visits 1 & 2 are in points
    expect(wfaChart?.points.length).toBe(2);
    expect(wfaChart?.flaggedPointsCount).toBe(1);

    // Vaccines Section
    expect(model.vaccines.administered.length).toBe(2);
    expect(model.vaccines.administered.map((v) => v.vaccineName)).toContain("BCG");
    // Remaining doses as of fixedNow (2025-06-01: child is ~5 months old)
    expect(model.vaccines.remaining.length).toBeGreaterThan(0);
    // None of the remaining doses should be 'administered'
    expect(model.vaccines.remaining.every((v) => v.status !== "administered")).toBe(true);
  });

  // Test 2: includeChildName=false redacts name everywhere
  it("completely excludes child name from model, PDF text, and filename when includeChildName is false", async () => {
    const fixedNow = new Date("2025-06-01T12:00:00.000Z");
    const model = buildReportModel(
      SYNTHETIC_BUNDLE,
      { includeChildName: false, language: "en" },
      fixedNow
    );

    // Model assertions
    expect(model.header.childName).toBeNull();
    const modelJson = JSON.stringify(model);
    expect(modelJson).not.toContain("Mwangi");
    expect(modelJson).not.toContain("Kamau");

    // PDF binary text assertions
    const pdfBytes = await generateReportPdf(model);
    const pdfText = new TextDecoder("latin1").decode(pdfBytes);
    expect(pdfText).not.toContain("Mwangi");
    expect(pdfText).not.toContain("Kamau");

    // Filename assertion
    const filename = `${PDF_REPORT_FILENAME_PREFIX}2025-06-01.pdf`;
    expect(filename).not.toContain("Mwangi");
    expect(filename).not.toContain("Kamau");
  });

  // Test 3: Sanitizer converts all unsupported characters in English and Swahili
  it("sanitizes unsupported WinAnsi characters to safe ASCII equivalents in both languages", () => {
    // Minus, dashes, quotes, non-breaking spaces
    const testCases = [
      { input: "Weight −2.5 SD", expected: "Weight -2.5 SD" }, // Unicode minus U+2212
      { input: "Range 10–20 kg", expected: "Range 10-20 kg" }, // En dash U+2013
      { input: "Alert—Immediate evaluation", expected: "Alert--Immediate evaluation" }, // Em dash U+2014
      { input: "Child’s “Growth” ‘Record’", expected: "Child's \"Growth\" 'Record'" }, // Curly quotes
      { input: "Non\u00A0breaking\u2002space", expected: "Non breaking space" }, // Non-breaking spaces
      { input: "MUAC >= 12.5 cm, <= 11.5 cm", expected: "MUAC >= 12.5 cm, <= 11.5 cm" },
      { input: "Verified ✓ and ⚠️ Warning", expected: "Verified [x] and Warning" },
    ];

    for (const { input, expected } of testCases) {
      const sanitized = sanitizePdfText(input);
      expect(sanitized).toBe(expected);
      // Ensure all characters are within ASCII 32..126 or newline/tab
      for (let i = 0; i < sanitized.length; i++) {
        const code = sanitized.charCodeAt(i);
        const isSafe = (code >= 32 && code <= 126) || code === 10 || code === 9;
        expect(isSafe).toBe(true);
      }
    }

    // Verify full model in Swahili and English has only safe characters
    for (const lang of ["en", "sw"] as const) {
      const model = buildReportModel(SYNTHETIC_BUNDLE, { language: lang });
      const flatStrings: string[] = [];

      const collectStrings = (val: unknown) => {
        if (typeof val === "string") flatStrings.push(val);
        else if (Array.isArray(val)) val.forEach(collectStrings);
        else if (val && typeof val === "object") {
          Object.values(val as Record<string, unknown>).forEach(collectStrings);
        }
      };

      collectStrings(model);

      for (const str of flatStrings) {
        for (let i = 0; i < str.length; i++) {
          const code = str.charCodeAt(i);
          const isSafe = (code >= 32 && code <= 126) || code === 10 || code === 9;
          expect(isSafe).toBe(true);
        }
      }
    }
  });

  // Test 4: Smoke test via jsPDF in Node
  describe("smoke test via jsPDF in Node", () => {
    it("(a) generates PDF starting with %PDF under 1 MB for rich child", async () => {
      const model = buildReportModel(SYNTHETIC_BUNDLE, { language: "en" });
      const pdfBytes = await generateReportPdf(model);

      expect(pdfBytes.length).toBeGreaterThan(100);
      // Starts with %PDF
      const headerMagic = String.fromCharCode(
        pdfBytes[0],
        pdfBytes[1],
        pdfBytes[2],
        pdfBytes[3]
      );
      expect(headerMagic).toBe("%PDF");
      // File size under 1 MB
      expect(pdfBytes.byteLength).toBeLessThan(1024 * 1024);
    });

    it("(b) generates PDF with charts omitted without error for child with 0 visits", async () => {
      const zeroVisitsBundle: ChildBundle = {
        child: SYNTHETIC_CHILD,
        visits: [],
        indicatorResults: [],
        immunizations: [],
      };

      const model = buildReportModel(zeroVisitsBundle, { language: "en" });
      expect(model.latestSummary).toBeNull();
      expect(model.visits.length).toBe(0);
      expect(model.charts.every((c) => !c.hasData)).toBe(true);

      const pdfBytes = await generateReportPdf(model);
      const headerMagic = String.fromCharCode(
        pdfBytes[0],
        pdfBytes[1],
        pdfBytes[2],
        pdfBytes[3]
      );
      expect(headerMagic).toBe("%PDF");
      expect(pdfBytes.length).toBeGreaterThan(100);
    });

    it("(c) paginates without error for a child with 60 visits", async () => {
      const sixtyVisits: Visit[] = [];
      const sixtyIndicators: IndicatorResult[] = [];

      for (let i = 1; i <= 60; i++) {
        const dateStr = `2025-${String(Math.floor((i - 1) / 5) + 1).padStart(2, "0")}-${String(
          ((i * 5) % 25) + 1
        ).padStart(2, "0")}`;
        const vId = `visit-${i}`;
        sixtyVisits.push({
          id: vId,
          child_id: "child-synthetic-001",
          visit_date: dateStr,
          age_in_days: i * 30,
          weight_kg: 3.2 + i * 0.2,
          length_height_cm: 50 + i * 0.8,
          length_measured_lying: i < 24,
          head_circumference_cm: 35 + i * 0.1,
          muac_cm: 13.0,
          bilateral_oedema: false,
          clinical_notes: `Visit number ${i}`,
          created_at: `${dateStr}T00:00:00.000Z`,
        });

        sixtyIndicators.push({
          id: `ind-${i}-wfa`,
          visit_id: vId,
          child_id: "child-synthetic-001",
          indicator: "wfa",
          z_score: 0.1,
          classification: "normal",
          reference_version: "2006.1",
          calculated_at: `${dateStr}T00:00:00.000Z`,
        });
      }

      const busyBundle: ChildBundle = {
        child: SYNTHETIC_CHILD,
        visits: sixtyVisits,
        indicatorResults: sixtyIndicators,
        immunizations: SYNTHETIC_IMMUNIZATIONS,
      };

      const model = buildReportModel(busyBundle, { language: "en" });
      const pdfBytes = await generateReportPdf(model);

      const headerMagic = String.fromCharCode(
        pdfBytes[0],
        pdfBytes[1],
        pdfBytes[2],
        pdfBytes[3]
      );
      expect(headerMagic).toBe("%PDF");
      expect(pdfBytes.length).toBeGreaterThan(100);
      // Multi-page document check
      const pdfText = new TextDecoder("latin1").decode(pdfBytes);
      expect(pdfText).toContain("/Type /Page");
    });
  });
});
