"use client";

/**
 * Developer tools page for growth engine testing and clinical verification.
 *
 * Only renders when NEXT_PUBLIC_ENABLE_DEV_TOOLS=true.
 * Provides tabs for single visit, history/trend, batch validation, and self-check.
 *
 * Privacy: All state remains in memory. No persistence (no localStorage, no SQLite).
 * Device compatibility: Optimized for mobile/phone width (360px+), min 44px tap targets,
 * 16px minimum font size for inputs to prevent automatic mobile zoom.
 */

import { useState, useCallback, useId, useSyncExternalStore } from "react";
import Link from "next/link";
import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from "recharts";

import { assessVisit } from "@/lib/growth/assess";
import { computeSdValue } from "@/lib/growth/lms";
import type { VisitInput, AssessmentResult, Sex, Indicator } from "@/lib/growth/types";

const ENABLED = process.env.NEXT_PUBLIC_ENABLE_DEV_TOOLS === "true";

// Helper: safe client-side mount detection without cascading render warnings
const emptySubscribe = () => () => {};
function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

// Helper: Copy text to clipboard with fallback
async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  try {
    const textArea = document.createElement("textarea");
    textArea.value = text;
    textArea.style.position = "fixed";
    textArea.style.left = "-9999px";
    textArea.style.top = "-9999px";
    textArea.style.opacity = "0";
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    const successful = document.execCommand("copy");
    document.body.removeChild(textArea);
    return successful;
  } catch {
    return false;
  }
}

// Helper: Save and share/download file across native & web
async function exportFile(
  filename: string,
  content: string,
  mimeType: string
): Promise<{ success: boolean; message: string }> {
  if (Capacitor.isNativePlatform()) {
    try {
      const fileResult = await Filesystem.writeFile({
        path: filename,
        data: content,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });

      await Share.share({
        title: filename,
        url: fileResult.uri,
        dialogTitle: `Export ${filename}`,
      });

      return { success: true, message: `Exported and shared ${filename}` };
    } catch (err) {
      console.error("Native export error:", err);
      return { success: false, message: `Native export failed: ${String(err)}` };
    }
  }

  // Web download
  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return { success: true, message: `Downloaded ${filename}` };
  } catch (err) {
    console.error("Web download error:", err);
    return { success: false, message: `Download failed: ${String(err)}` };
  }
}

// WHO Reference Table Loaders for Self-Check Tab
const WHO_TABLE_LOADERS = [
  { id: "wfa_boys", name: "Weight-for-age (Boys)", load: () => import("@/data/who/wfa_boys.json") },
  { id: "wfa_girls", name: "Weight-for-age (Girls)", load: () => import("@/data/who/wfa_girls.json") },
  { id: "lhfa_boys", name: "Length/height-for-age (Boys)", load: () => import("@/data/who/lhfa_boys.json") },
  { id: "lhfa_girls", name: "Length/height-for-age (Girls)", load: () => import("@/data/who/lhfa_girls.json") },
  { id: "wfl_boys", name: "Weight-for-length (Boys)", load: () => import("@/data/who/wfl_boys.json") },
  { id: "wfl_girls", name: "Weight-for-length (Girls)", load: () => import("@/data/who/wfl_girls.json") },
  { id: "wfh_boys", name: "Weight-for-height (Boys)", load: () => import("@/data/who/wfh_boys.json") },
  { id: "wfh_girls", name: "Weight-for-height (Girls)", load: () => import("@/data/who/wfh_girls.json") },
  { id: "hcfa_boys", name: "Head circumference-for-age (Boys)", load: () => import("@/data/who/hcfa_boys.json") },
  { id: "hcfa_girls", name: "Head circumference-for-age (Girls)", load: () => import("@/data/who/hcfa_girls.json") },
];

interface BatchRowResult {
  id: string;
  sex: Sex;
  age_days: number;
  weight_kg: number;
  length_height_cm: number;
  measured_lying: boolean;
  head_circ_cm?: number;
  muac_mm?: number;
  waz?: number;
  haz?: number;
  whz?: number;
  hcz?: number;
  muac_category?: string;
  waz_flags?: string[];
  haz_flags?: string[];
  whz_flags?: string[];
  // Comparisons if who_* columns exist
  who_waz?: number;
  who_haz?: number;
  who_whz?: number;
  who_hcz?: number;
  diff_waz?: number;
  diff_haz?: number;
  diff_whz?: number;
  diff_hcz?: number;
  passed?: boolean;
}

interface SelfCheckTableResult {
  id: string;
  name: string;
  rowsChecked: number;
  valuesChecked: number;
  mismatches: number;
  status: "pass" | "fail" | "running";
}

export default function DevGrowthPage() {
  const isClientMounted = useIsClient();
  const csvFileInputId = useId();

  const [activeTab, setActiveTab] = useState<"single" | "history" | "batch" | "self-check">("single");
  const [notification, setNotification] = useState<{ text: string; isError?: boolean } | null>(null);

  // Tab 1: Single Visit State
  const [singleVisit, setSingleVisit] = useState<VisitInput>({
    sex: "male",
    date_of_birth: "2023-01-01",
    visit_date: "2023-04-01",
    gestational_age_weeks: undefined,
    weight_kg: 6.5,
    length_height_cm: 62,
    measured_lying: true,
    head_circumference_cm: 41,
    muac_mm: 140,
  });
  const [singleResult, setSingleResult] = useState<AssessmentResult | null>(null);
  const [singleCalculating, setSingleCalculating] = useState(false);
  const [singleError, setSingleError] = useState<string | null>(null);

  // Tab 2: History & Trend State
  const [historyVisits, setHistoryVisits] = useState<VisitInput[]>([
    {
      sex: "female",
      date_of_birth: "2023-01-01",
      visit_date: "2023-02-01",
      weight_kg: 4.2,
      length_height_cm: 54.0,
      measured_lying: true,
      head_circumference_cm: 36.5,
      muac_mm: 122,
    },
    {
      sex: "female",
      date_of_birth: "2023-01-01",
      visit_date: "2023-03-01",
      weight_kg: 5.3,
      length_height_cm: 58.2,
      measured_lying: true,
      head_circumference_cm: 38.6,
      muac_mm: 128,
    },
    {
      sex: "female",
      date_of_birth: "2023-01-01",
      visit_date: "2023-04-01",
      weight_kg: 6.1,
      length_height_cm: 61.5,
      measured_lying: true,
      head_circumference_cm: 40.1,
      muac_mm: 133,
    },
  ]);
  const [historyResults, setHistoryResults] = useState<AssessmentResult[]>([]);
  const [historyForm, setHistoryForm] = useState<VisitInput>({
    sex: "female",
    date_of_birth: "2023-01-01",
    visit_date: "2023-05-01",
    weight_kg: 6.8,
    length_height_cm: 64.0,
    measured_lying: true,
    head_circumference_cm: 41.2,
    muac_mm: 136,
  });
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  // Tab 3: Batch State
  const [csvInput, setCsvInput] = useState("");
  const [batchResults, setBatchResults] = useState<BatchRowResult[]>([]);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [batchFilterFailures, setBatchFilterFailures] = useState(false);

  // Tab 4: Self-Check State
  const [selfCheckRunning, setSelfCheckRunning] = useState(false);
  const [selfCheckResults, setSelfCheckResults] = useState<SelfCheckTableResult[]>([]);

  const showToast = useCallback((text: string, isError = false) => {
    setNotification({ text, isError });
    setTimeout(() => setNotification(null), 3500);
  }, []);

  // Recalculate history series when visits change
  const recalculateHistory = useCallback(async (visits: VisitInput[]) => {
    if (visits.length === 0) {
      setHistoryResults([]);
      return;
    }
    const results: AssessmentResult[] = [];
    for (let i = 0; i < visits.length; i++) {
      const priorHistory = visits.slice(0, i);
      const res = await assessVisit(visits[i], priorHistory);
      results.push(res);
    }
    setHistoryResults(results);
  }, []);

  const handleSelectTab = (tab: "single" | "history" | "batch" | "self-check") => {
    setActiveTab(tab);
    if (tab === "history" && historyVisits.length > 0 && historyResults.length === 0) {
      void recalculateHistory(historyVisits);
    }
  };

  if (!ENABLED) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-gray-50">
        <div className="max-w-md w-full bg-white border border-red-200 rounded-lg p-6 text-center shadow-sm">
          <h1 className="text-xl font-bold text-red-600 mb-2">Developer tools are disabled</h1>
          <p className="text-gray-600 text-base mb-4">
            Set <code className="bg-gray-100 px-1 py-0.5 rounded text-sm">NEXT_PUBLIC_ENABLE_DEV_TOOLS=true</code> in your environment to access growth engine tools.
          </p>
          <Link
            href="/"
            className="inline-block bg-gray-800 text-white px-4 py-2 rounded min-h-[44px] leading-[28px] hover:bg-gray-700 font-medium"
          >
            ← Back to Home
          </Link>
        </div>
      </div>
    );
  }

  // --- Handlers: Tab 1 Single Visit ---
  const handleSingleCalculate = async () => {
    setSingleCalculating(true);
    setSingleError(null);
    try {
      const res = await assessVisit(singleVisit);
      setSingleResult(res);
    } catch (err) {
      setSingleError(err instanceof Error ? err.message : String(err));
    } finally {
      setSingleCalculating(false);
    }
  };

  const handleCopySingleJson = async () => {
    if (!singleResult) return;
    const ok = await copyToClipboard(JSON.stringify(singleResult, null, 2));
    if (ok) {
      showToast("Result copied to clipboard as JSON");
    } else {
      showToast("Failed to copy to clipboard", true);
    }
  };

  // --- Handlers: Tab 2 History ---
  const handleSaveHistoryVisit = async () => {
    let updated: VisitInput[];
    if (editingIndex !== null) {
      updated = [...historyVisits];
      updated[editingIndex] = historyForm;
      setEditingIndex(null);
    } else {
      updated = [...historyVisits, historyForm];
    }
    // Sort visits by date
    updated.sort((a, b) => a.visit_date.localeCompare(b.visit_date));
    setHistoryVisits(updated);
    await recalculateHistory(updated);
    showToast("Visit saved successfully");
  };

  const handleEditHistoryVisit = (idx: number) => {
    setEditingIndex(idx);
    setHistoryForm({ ...historyVisits[idx] });
  };

  const handleDeleteHistoryVisit = async (idx: number) => {
    const updated = historyVisits.filter((_, i) => i !== idx);
    setHistoryVisits(updated);
    if (editingIndex === idx) setEditingIndex(null);
    await recalculateHistory(updated);
    showToast("Visit removed");
  };

  const handleResetHistoryExample = async () => {
    const example: VisitInput[] = [
      {
        sex: "female",
        date_of_birth: "2023-01-01",
        visit_date: "2023-02-01",
        weight_kg: 4.2,
        length_height_cm: 54.0,
        measured_lying: true,
        head_circumference_cm: 36.5,
        muac_mm: 122,
      },
      {
        sex: "female",
        date_of_birth: "2023-01-01",
        visit_date: "2023-03-01",
        weight_kg: 5.3,
        length_height_cm: 58.2,
        measured_lying: true,
        head_circumference_cm: 38.6,
        muac_mm: 128,
      },
      {
        sex: "female",
        date_of_birth: "2023-01-01",
        visit_date: "2023-04-01",
        weight_kg: 6.1,
        length_height_cm: 61.5,
        measured_lying: true,
        head_circumference_cm: 40.1,
        muac_mm: 133,
      },
    ];
    setHistoryVisits(example);
    setEditingIndex(null);
    await recalculateHistory(example);
    showToast("Reset to example series");
  };

  // --- Handlers: Tab 3 Batch Validation ---
  const handleBatchFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = evt.target?.result as string;
      setCsvInput(text);
      showToast(`Loaded ${file.name} (${text.split("\n").length - 1} lines)`);
    };
    reader.readAsText(file);
  };

  const handleLoadSampleBatch = () => {
    const sampleRows = [
      "id,sex,age_in_days,weight_kg,length_height_cm,measured_lying,head_circumference_cm,muac_mm",
      "child_1,female,0,3.76,52.3,true,34.5,118",
      "child_2,female,7,3.55,53.2,true,34.2,112",
      "child_3,female,14,3.21,52,true,37.1,110",
      "child_4,female,30,3.97,53.2,true,36.9,104",
      "child_5,male,60,4.4,57.2,true,38.8,106",
      "child_6,female,90,5.26,55.1,true,37.6,111",
      "child_7,male,91,4.38,59.7,true,36.2,113",
      "child_8,male,122,5.78,59.1,true,40.9,117",
      "child_9,male,365,9.32,81.9,true,46.1,119",
      "child_10,male,730,15,110,false,55,116",
      "child_11,female,731,15,109.6,false,55,115",
      "child_12,female,1095,15,110,false,55,118",
      "child_13,female,1460,15,110,false,55,125",
      "child_14,male,1826,15,110,false,55,140",
    ].join("\n");
    setCsvInput(sampleRows);
    showToast("Loaded sample validation batch");
  };

  const handleProcessBatch = async () => {
    const lines = csvInput.trim().split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
    if (lines.length < 2) {
      showToast("CSV must contain a header and at least 1 data row", true);
      return;
    }

    const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
    const idIdx = headers.indexOf("id");
    const sexIdx = headers.indexOf("sex");
    const ageIdx = headers.indexOf("age_in_days");
    const weightIdx = headers.indexOf("weight_kg");
    const lengthIdx = headers.indexOf("length_height_cm");
    const measuredLyingIdx = headers.indexOf("measured_lying");
    const headCircIdx = headers.indexOf("head_circumference_cm");
    const muacIdx = headers.indexOf("muac_mm");

    const whoWazIdx = headers.indexOf("who_waz");
    const whoHazIdx = headers.indexOf("who_haz");
    const whoWhzIdx = headers.indexOf("who_whz");
    const whoHczIdx = headers.indexOf("who_hcz");

    if (sexIdx === -1 || weightIdx === -1 || lengthIdx === -1) {
      showToast("Missing required columns: sex, weight_kg, length_height_cm", true);
      return;
    }

    const dataRows = lines.slice(1);
    setBatchProgress({ current: 0, total: dataRows.length });

    const results: BatchRowResult[] = [];
    const chunkSize = 25; // Process in chunks so UI remains responsive for 500+ rows

    for (let c = 0; c < dataRows.length; c += chunkSize) {
      const chunk = dataRows.slice(c, c + chunkSize);

      for (let i = 0; i < chunk.length; i++) {
        const rowStr = chunk[i];
        const cols = rowStr.split(",").map((v) => v.trim());
        const id = idIdx >= 0 ? cols[idIdx] : `row_${c + i + 1}`;
        const sex = (cols[sexIdx]?.toLowerCase() === "female" ? "female" : "male") as Sex;
        const ageDays = ageIdx >= 0 ? parseInt(cols[ageIdx], 10) || 0 : 0;
        const weightKg = parseFloat(cols[weightIdx]) || 0;
        const lengthCm = parseFloat(cols[lengthIdx]) || 0;
        const measuredLying = measuredLyingIdx >= 0 ? cols[measuredLyingIdx].toLowerCase() === "true" : true;
        const headCircCm = headCircIdx >= 0 && cols[headCircIdx] ? parseFloat(cols[headCircIdx]) : undefined;
        const muacMm = muacIdx >= 0 && cols[muacIdx] ? parseInt(cols[muacIdx], 10) : undefined;

        // Base date of birth and visit date derived from age_in_days using UTC arithmetic
        const dob = "2023-01-01";
        const visitDateObj = new Date(Date.UTC(2023, 0, 1 + ageDays));
        const visitDateStr = visitDateObj.toISOString().split("T")[0];

        try {
          const res = await assessVisit({
            sex,
            date_of_birth: dob,
            visit_date: visitDateStr,
            weight_kg: weightKg,
            length_height_cm: lengthCm,
            measured_lying: measuredLying,
            head_circumference_cm: headCircCm,
            muac_mm: muacMm,
          });

          const wazRes = res.z_scores.find((z) => z.indicator === "WAZ");
          const hazRes = res.z_scores.find((z) => z.indicator === "HAZ");
          const whzRes = res.z_scores.find((z) => z.indicator === "WHZ");
          const hczRes = res.z_scores.find((z) => z.indicator === "HCZ");

          // Optional comparison with WHO columns
          const whoWaz = whoWazIdx >= 0 && cols[whoWazIdx] ? parseFloat(cols[whoWazIdx]) : undefined;
          const whoHaz = whoHazIdx >= 0 && cols[whoHazIdx] ? parseFloat(cols[whoHazIdx]) : undefined;
          const whoWhz = whoWhzIdx >= 0 && cols[whoWhzIdx] ? parseFloat(cols[whoWhzIdx]) : undefined;
          const whoHcz = whoHczIdx >= 0 && cols[whoHczIdx] ? parseFloat(cols[whoHczIdx]) : undefined;

          let diffWaz: number | undefined;
          let diffHaz: number | undefined;
          let diffWhz: number | undefined;
          let diffHcz: number | undefined;
          let rowPassed = true;

          if (whoWaz !== undefined && !isNaN(whoWaz) && wazRes?.final_z !== undefined) {
            diffWaz = Math.abs(wazRes.final_z - whoWaz);
            if (diffWaz > 0.01) rowPassed = false;
          }
          if (whoHaz !== undefined && !isNaN(whoHaz) && hazRes?.final_z !== undefined) {
            diffHaz = Math.abs(hazRes.final_z - whoHaz);
            if (diffHaz > 0.01) rowPassed = false;
          }
          if (whoWhz !== undefined && !isNaN(whoWhz) && whzRes?.final_z !== undefined) {
            diffWhz = Math.abs(whzRes.final_z - whoWhz);
            if (diffWhz > 0.01) rowPassed = false;
          }
          if (whoHcz !== undefined && !isNaN(whoHcz) && hczRes?.final_z !== undefined) {
            diffHcz = Math.abs(hczRes.final_z - whoHcz);
            if (diffHcz > 0.01) rowPassed = false;
          }

          results.push({
            id,
            sex,
            age_days: ageDays,
            weight_kg: weightKg,
            length_height_cm: lengthCm,
            measured_lying: measuredLying,
            head_circ_cm: headCircCm,
            muac_mm: muacMm,
            waz: wazRes?.final_z,
            haz: hazRes?.final_z,
            whz: whzRes?.final_z,
            hcz: hczRes?.final_z,
            muac_category: res.muac?.category,
            waz_flags: res.plausibility.WAZ.flags,
            haz_flags: res.plausibility.HAZ.flags,
            whz_flags: res.plausibility.WHZ.flags,
            who_waz: whoWaz,
            who_haz: whoHaz,
            who_whz: whoWhz,
            who_hcz: whoHcz,
            diff_waz: diffWaz,
            diff_haz: diffHaz,
            diff_whz: diffWhz,
            diff_hcz: diffHcz,
            passed: rowPassed,
          });
        } catch (err) {
          console.error(`Row ${id} error:`, err);
        }
      }

      setBatchProgress({ current: Math.min(c + chunkSize, dataRows.length), total: dataRows.length });
      // Allow browser event loop to tick and render progress
      await new Promise((resolve) => setTimeout(resolve, 0));
    }

    setBatchResults(results);
    setBatchProgress(null);
    showToast(`Batch processing complete (${results.length} rows)`);
  };

  const handleDownloadBatchCsv = async () => {
    if (batchResults.length === 0) return;
    const headers = [
      "id",
      "sex",
      "age_days",
      "weight_kg",
      "length_height_cm",
      "measured_lying",
      "head_circ_cm",
      "muac_mm",
      "computed_waz",
      "computed_haz",
      "computed_whz",
      "computed_hcz",
      "muac_category",
      "who_waz",
      "who_haz",
      "who_whz",
      "who_hcz",
      "diff_waz",
      "diff_haz",
      "diff_whz",
      "diff_hcz",
      "passed",
    ];

    const lines = [headers.join(",")];
    for (const r of batchResults) {
      lines.push(
        [
          r.id,
          r.sex,
          r.age_days,
          r.weight_kg,
          r.length_height_cm,
          r.measured_lying,
          r.head_circ_cm ?? "",
          r.muac_mm ?? "",
          r.waz ?? "",
          r.haz ?? "",
          r.whz ?? "",
          r.hcz ?? "",
          r.muac_category ?? "",
          r.who_waz ?? "",
          r.who_haz ?? "",
          r.who_whz ?? "",
          r.who_hcz ?? "",
          r.diff_waz !== undefined ? r.diff_waz.toFixed(4) : "",
          r.diff_haz !== undefined ? r.diff_haz.toFixed(4) : "",
          r.diff_whz !== undefined ? r.diff_whz.toFixed(4) : "",
          r.diff_hcz !== undefined ? r.diff_hcz.toFixed(4) : "",
          r.passed !== undefined ? r.passed : "",
        ].join(",")
      );
    }

    const csvContent = lines.join("\n");
    const res = await exportFile("growth_engine_batch_results.csv", csvContent, "text/csv");
    showToast(res.message, !res.success);
  };

  // --- Handlers: Tab 4 Self-Check ---
  const handleRunSelfCheck = async () => {
    setSelfCheckRunning(true);
    const tableResults: SelfCheckTableResult[] = [];

    for (const tableInfo of WHO_TABLE_LOADERS) {
      try {
        const mod = await tableInfo.load();
        const tableData = mod.default as {
          rows: Array<{
            key: number;
            L: number;
            M: number;
            S: number;
            SD3neg: number;
            SD2neg: number;
            SD1neg: number;
            SD0: number;
            SD1: number;
            SD2: number;
            SD3: number;
          }>;
        };

        let valuesChecked = 0;
        let mismatches = 0;

        for (const row of tableData.rows) {
          const { L, M, S } = row;
          const checks = [
            { k: -3, actual: row.SD3neg },
            { k: -2, actual: row.SD2neg },
            { k: -1, actual: row.SD1neg },
            { k: 0, actual: row.SD0 },
            { k: 1, actual: row.SD1 },
            { k: 2, actual: row.SD2 },
            { k: 3, actual: row.SD3 },
          ];

          for (const { k, actual } of checks) {
            if (actual === undefined || actual === null) continue;
            valuesChecked++;
            const computed = computeSdValue(M, L, S, k);
            const rounded = Number(computed.toFixed(1));
            if (Math.abs(rounded - actual) > 1e-9) {
              mismatches++;
            }
          }
        }

        tableResults.push({
          id: tableInfo.id,
          name: tableInfo.name,
          rowsChecked: tableData.rows.length,
          valuesChecked,
          mismatches,
          status: mismatches === 0 ? "pass" : "fail",
        });
      } catch (err) {
        console.error(`Failed self check for ${tableInfo.id}:`, err);
        tableResults.push({
          id: tableInfo.id,
          name: tableInfo.name,
          rowsChecked: 0,
          valuesChecked: 0,
          mismatches: 1,
          status: "fail",
        });
      }
    }

    setSelfCheckResults(tableResults);
    setSelfCheckRunning(false);
    showToast("Self-check completed for all 10 WHO reference tables");
  };

  // Prepare chart data for Tab 2
  const chartData = historyResults.map((res, idx) => {
    const v = historyVisits[idx];
    const waz = res.z_scores.find((z) => z.indicator === "WAZ")?.final_z;
    const haz = res.z_scores.find((z) => z.indicator === "HAZ")?.final_z;
    const whz = res.z_scores.find((z) => z.indicator === "WHZ")?.final_z;
    return {
      date: v.visit_date,
      age: res.age.chronological_age_days,
      WAZ: waz !== undefined ? Number(waz.toFixed(2)) : null,
      HAZ: haz !== undefined ? Number(haz.toFixed(2)) : null,
      WHZ: whz !== undefined ? Number(whz.toFixed(2)) : null,
    };
  });

  // Calculate Batch Comparison Summary
  const comparedBatch = batchResults.filter((r) => r.diff_waz !== undefined || r.diff_haz !== undefined || r.diff_whz !== undefined);
  const passedBatchCount = comparedBatch.filter((r) => r.passed).length;
  const failedBatchCount = comparedBatch.filter((r) => !r.passed).length;
  const maxDiffWaz = Math.max(0, ...batchResults.map((r) => r.diff_waz ?? 0));
  const maxDiffHaz = Math.max(0, ...batchResults.map((r) => r.diff_haz ?? 0));
  const maxDiffWhz = Math.max(0, ...batchResults.map((r) => r.diff_whz ?? 0));

  const filteredBatchRows = batchFilterFailures ? batchResults.filter((r) => !r.passed) : batchResults;

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 pb-12 overflow-x-hidden">
      {/* Toast Notification */}
      {notification && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 right-4 z-50 px-4 py-3 rounded-lg shadow-lg text-sm font-medium ${
            notification.isError ? "bg-red-600 text-white" : "bg-gray-900 text-white"
          }`}
        >
          {notification.text}
        </div>
      )}

      {/* Top Banner */}
      <div className="bg-yellow-400 text-yellow-950 px-4 py-2 text-center text-sm font-semibold border-b border-yellow-500">
        ⚠️ Developer tool. Do not enter real child data.
      </div>

      {/* Header and Back Link */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-4xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/"
              className="text-blue-600 hover:text-blue-800 text-sm font-medium inline-flex items-center gap-1 min-h-[44px]"
            >
              ← Back to Home
            </Link>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Growth Engine Dev Tools</h1>
          </div>
          <span className="text-xs bg-gray-100 text-gray-700 px-2.5 py-1 rounded-full font-mono">
            WHO Anthro 2006.1
          </span>
        </div>

        {/* Tab Navigation */}
        <div className="max-w-4xl mx-auto px-4">
          <nav className="flex space-x-2 overflow-x-auto scrollbar-none py-1" aria-label="Tabs">
            {[
              { id: "single", label: "Single Visit" },
              { id: "history", label: "History & Trend" },
              { id: "batch", label: "Batch Validation" },
              { id: "self-check", label: "Self-Check" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => handleSelectTab(tab.id as typeof activeTab)}
                className={`px-4 py-2.5 text-sm font-semibold rounded-md whitespace-nowrap min-h-[44px] transition-colors ${
                  activeTab === tab.id
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-4xl mx-auto px-4 py-6">
        {/* ========================================================================= */}
        {/* TAB 1: SINGLE VISIT                                                       */}
        {/* ========================================================================= */}
        {activeTab === "single" && (
          <div className="space-y-6">
            <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
              <h2 className="text-lg font-bold mb-4">Single Visit Parameters</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="single-sex" className="block text-sm font-medium text-gray-700 mb-1">Sex</label>
                  <select
                    id="single-sex"
                    value={singleVisit.sex}
                    onChange={(e) => setSingleVisit({ ...singleVisit, sex: e.target.value as Sex })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base bg-white min-h-[44px] focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="male">Male (Boys table)</option>
                    <option value="female">Female (Girls table)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="single-dob" className="block text-sm font-medium text-gray-700 mb-1">Date of Birth</label>
                  <input
                    id="single-dob"
                    type="date"
                    value={singleVisit.date_of_birth}
                    onChange={(e) => setSingleVisit({ ...singleVisit, date_of_birth: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base min-h-[44px] focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label htmlFor="single-visit-date" className="block text-sm font-medium text-gray-700 mb-1">Visit Date</label>
                  <input
                    id="single-visit-date"
                    type="date"
                    value={singleVisit.visit_date}
                    onChange={(e) => setSingleVisit({ ...singleVisit, visit_date: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base min-h-[44px] focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label htmlFor="single-ga" className="block text-sm font-medium text-gray-700 mb-1">
                    Gestational Age at Birth (weeks, optional)
                  </label>
                  <input
                    id="single-ga"
                    type="number"
                    inputMode="decimal"
                    step="1"
                    min="20"
                    max="44"
                    placeholder="e.g. 34 for preterm (blank = term)"
                    value={singleVisit.gestational_age_weeks ?? ""}
                    onChange={(e) =>
                      setSingleVisit({
                        ...singleVisit,
                        gestational_age_weeks: e.target.value ? parseFloat(e.target.value) : undefined,
                      })
                    }
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base min-h-[44px] focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label htmlFor="single-weight" className="block text-sm font-medium text-gray-700 mb-1">Weight (kg)</label>
                  <input
                    id="single-weight"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={singleVisit.weight_kg}
                    onChange={(e) => setSingleVisit({ ...singleVisit, weight_kg: parseFloat(e.target.value) || 0 })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base min-h-[44px] focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label htmlFor="single-length-height" className="block text-sm font-medium text-gray-700 mb-1">Length / Height (cm)</label>
                  <input
                    id="single-length-height"
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min="0"
                    value={singleVisit.length_height_cm}
                    onChange={(e) =>
                      setSingleVisit({ ...singleVisit, length_height_cm: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base min-h-[44px] focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label htmlFor="single-hc" className="block text-sm font-medium text-gray-700 mb-1">
                    Head Circumference (cm, optional)
                  </label>
                  <input
                    id="single-hc"
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min="0"
                    value={singleVisit.head_circumference_cm ?? ""}
                    onChange={(e) =>
                      setSingleVisit({
                        ...singleVisit,
                        head_circumference_cm: e.target.value ? parseFloat(e.target.value) : undefined,
                      })
                    }
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base min-h-[44px] focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label htmlFor="single-muac" className="block text-sm font-medium text-gray-700 mb-1">MUAC (mm, optional)</label>
                  <input
                    id="single-muac"
                    type="number"
                    inputMode="decimal"
                    step="1"
                    min="0"
                    placeholder="e.g. 130"
                    value={singleVisit.muac_mm ?? ""}
                    onChange={(e) =>
                      setSingleVisit({
                        ...singleVisit,
                        muac_mm: e.target.value ? parseInt(e.target.value, 10) : undefined,
                      })
                    }
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base min-h-[44px] focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="mt-4 pt-2 border-t border-gray-100 flex items-center">
                <label className="flex items-center cursor-pointer min-h-[44px]">
                  <input
                    type="checkbox"
                    checked={singleVisit.measured_lying}
                    onChange={(e) => setSingleVisit({ ...singleVisit, measured_lying: e.target.checked })}
                    className="w-5 h-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="ml-3 text-sm font-medium text-gray-800">
                    Measured lying down (recumbent length) vs standing height
                  </span>
                </label>
              </div>

              {singleError && (
                <div className="mt-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
                  {singleError}
                </div>
              )}

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  onClick={handleSingleCalculate}
                  disabled={singleCalculating}
                  className="bg-blue-600 text-white px-6 py-2.5 rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-50 min-h-[44px]"
                >
                  {singleCalculating ? "Computing Z-Scores..." : "Calculate Assessment"}
                </button>
              </div>
            </section>

            {/* Results Section */}
            {singleResult && (
              <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">Assessment Results</h3>
                    <p className="text-sm text-gray-500">
                      Chronological Age: <span className="font-semibold text-gray-800">{singleResult.age.chronological_age_days} days</span>
                      {singleResult.age.was_corrected && (
                        <span className="ml-2 text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded text-xs">
                          Preterm corrected: {singleResult.age.corrected_age_days} days ({singleResult.age.weeks_preterm} wks early)
                        </span>
                      )}
                    </p>
                  </div>
                  <button
                    onClick={handleCopySingleJson}
                    className="bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-medium px-4 py-2 rounded-lg min-h-[44px]"
                  >
                    Copy Result as JSON
                  </button>
                </div>

                {/* Z-Scores Table */}
                <div>
                  <h4 className="text-sm font-bold text-gray-700 mb-2">Indicator Z-Scores & Provenance</h4>
                  <div className="overflow-x-auto border border-gray-200 rounded-lg">
                    <table className="min-w-full divide-y divide-gray-200 text-sm">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-3 py-2.5 text-left font-semibold text-gray-700">Indicator</th>
                          <th className="px-3 py-2.5 text-left font-semibold text-gray-700">Table Used</th>
                          <th className="px-3 py-2.5 text-right font-semibold text-gray-700">L / M / S</th>
                          <th className="px-3 py-2.5 text-center font-semibold text-gray-700">Interp.</th>
                          <th className="px-3 py-2.5 text-right font-semibold text-gray-700">Raw Z</th>
                          <th className="px-3 py-2.5 text-center font-semibold text-gray-700">Tail Adj</th>
                          <th className="px-3 py-2.5 text-right font-semibold text-gray-700">Final Z</th>
                          <th className="px-3 py-2.5 text-left font-semibold text-gray-700">Category</th>
                          <th className="px-3 py-2.5 text-left font-semibold text-gray-700">Plausibility</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 bg-white">
                        {singleResult.z_scores.map((z) => {
                          const plaus = singleResult.plausibility[z.indicator as Indicator];
                          return (
                            <tr key={z.indicator} className="hover:bg-gray-50">
                              <td className="px-3 py-2 font-bold text-gray-900">{z.indicator}</td>
                              <td className="px-3 py-2 font-mono text-xs text-gray-600">{z.provenance.table_id}</td>
                              <td className="px-3 py-2 text-right font-mono text-xs text-gray-600">
                                {z.provenance.L.toFixed(3)} / {z.provenance.M.toFixed(2)} / {z.provenance.S.toFixed(4)}
                              </td>
                              <td className="px-3 py-2 text-center text-xs">
                                {z.provenance.was_interpolated ? (
                                  <span className="text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">Yes</span>
                                ) : (
                                  <span className="text-gray-400">No</span>
                                )}
                              </td>
                              <td className="px-3 py-2 text-right font-mono text-xs text-gray-600">
                                {z.raw_z.toFixed(2)}
                              </td>
                              <td className="px-3 py-2 text-center text-xs">
                                {z.tail_adjusted ? (
                                  <span className="text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded font-semibold">Yes</span>
                                ) : (
                                  <span className="text-gray-400">No</span>
                                )}
                              </td>
                              <td className="px-3 py-2 text-right font-mono font-bold text-base text-gray-900">
                                {z.final_z.toFixed(2)}
                              </td>
                              <td className="px-3 py-2">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded text-xs font-semibold ${
                                    z.category === "normal"
                                      ? "bg-green-100 text-green-800"
                                      : z.category === "severely_low"
                                      ? "bg-red-100 text-red-800"
                                      : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  {z.category}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-xs">
                                {plaus?.is_plausible ? (
                                  <span className="text-green-700 font-medium">Plausible</span>
                                ) : (
                                  <span className="text-red-600 font-semibold">
                                    Flag: {plaus?.flags?.join(", ")}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* MUAC & Clinical Assessment */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                    <h4 className="text-sm font-bold text-gray-700 mb-2">MUAC Classification</h4>
                    <p className="text-sm">
                      Measurement: <span className="font-semibold">{singleResult.muac.muac_mm || "N/A"} mm</span>
                    </p>
                    <p className="text-sm mt-1">
                      Band:{" "}
                      <span
                        className={`font-semibold px-2 py-0.5 rounded text-xs ${
                          singleResult.muac.category === "severe"
                            ? "bg-red-100 text-red-800"
                            : singleResult.muac.category === "moderate"
                            ? "bg-amber-100 text-amber-800"
                            : singleResult.muac.category === "normal"
                            ? "bg-green-100 text-green-800"
                            : "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {singleResult.muac.category}
                      </span>
                    </p>
                    {singleResult.muac.flags.length > 0 && (
                      <p className="text-xs text-amber-700 mt-2">Flags: {singleResult.muac.flags.join(", ")}</p>
                    )}
                  </div>

                  <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                    <h4 className="text-sm font-bold text-gray-700 mb-2">Trend Evaluation Flags</h4>
                    <ul className="text-sm space-y-1">
                      <li className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${singleResult.trend.downward_trend ? "bg-red-500" : "bg-gray-300"}`} />
                        <span>Downward trend: <strong>{singleResult.trend.downward_trend ? "FLAGGED" : "None"}</strong></span>
                      </li>
                      <li className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${singleResult.trend.weight_not_gained ? "bg-amber-500" : "bg-gray-300"}`} />
                        <span>Weight not gained: <strong>{singleResult.trend.weight_not_gained ? "FLAGGED" : "None"}</strong></span>
                      </li>
                      <li className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${singleResult.trend.weight_lost ? "bg-red-500" : "bg-gray-300"}`} />
                        <span>Weight lost: <strong>{singleResult.trend.weight_lost ? "FLAGGED" : "None"}</strong></span>
                      </li>
                    </ul>
                  </div>
                </div>
              </section>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: HISTORY & TREND                                                    */}
        {/* ========================================================================= */}
        {activeTab === "history" && (
          <div className="space-y-6">
            {/* Child Visit Form */}
            <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h2 className="text-lg font-bold">
                  {editingIndex !== null ? `Edit Visit #${editingIndex + 1}` : "Add Visit to Longitudinal History"}
                </h2>
                <button
                  onClick={handleResetHistoryExample}
                  className="text-xs text-blue-600 hover:underline min-h-[44px] flex items-center"
                >
                  Reset to 3-Visit Example Series
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="history-visit-date" className="block text-xs font-semibold text-gray-700 mb-1">Visit Date</label>
                  <input
                    id="history-visit-date"
                    type="date"
                    value={historyForm.visit_date}
                    onChange={(e) => setHistoryForm({ ...historyForm, visit_date: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base min-h-[44px]"
                  />
                </div>
                <div>
                  <label htmlFor="history-weight" className="block text-xs font-semibold text-gray-700 mb-1">Weight (kg)</label>
                  <input
                    id="history-weight"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    value={historyForm.weight_kg}
                    onChange={(e) => setHistoryForm({ ...historyForm, weight_kg: parseFloat(e.target.value) || 0 })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base min-h-[44px]"
                  />
                </div>
                <div>
                  <label htmlFor="history-length-height" className="block text-xs font-semibold text-gray-700 mb-1">Length/Height (cm)</label>
                  <input
                    id="history-length-height"
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    value={historyForm.length_height_cm}
                    onChange={(e) =>
                      setHistoryForm({ ...historyForm, length_height_cm: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base min-h-[44px]"
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  onClick={handleSaveHistoryVisit}
                  className="bg-blue-600 text-white px-5 py-2 rounded-lg font-semibold hover:bg-blue-700 min-h-[44px]"
                >
                  {editingIndex !== null ? "Update Visit" : "Add Visit"}
                </button>
                {editingIndex !== null && (
                  <button
                    onClick={() => setEditingIndex(null)}
                    className="bg-gray-200 text-gray-800 px-4 py-2 rounded-lg font-medium hover:bg-gray-300 min-h-[44px]"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </section>

            {/* Longitudinal Chart */}
            <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
              <h3 className="text-base font-bold text-gray-800 mb-2">Growth Z-Scores Over Time</h3>
              <p className="text-xs text-gray-500 mb-4">
                Reference thresholds: -3 SD (Severe, red), -2 SD (Moderate, orange), +2 SD (High, orange).
              </p>

              <div className="w-full h-[280px]">
                {isClientMounted && chartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                      <YAxis domain={[-4, 4]} ticks={[-4, -3, -2, -1, 0, 1, 2, 3, 4]} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Legend verticalAlign="top" wrapperStyle={{ fontSize: 12, paddingBottom: 6 }} />
                      <ReferenceLine y={-3} stroke="#ef4444" strokeDasharray="3 3" label={{ value: "-3 SD", fill: "#ef4444", fontSize: 10 }} />
                      <ReferenceLine y={-2} stroke="#f97316" strokeDasharray="3 3" label={{ value: "-2 SD", fill: "#f97316", fontSize: 10 }} />
                      <ReferenceLine y={0} stroke="#9ca3af" strokeWidth={1} />
                      <ReferenceLine y={2} stroke="#f97316" strokeDasharray="3 3" label={{ value: "+2 SD", fill: "#f97316", fontSize: 10 }} />
                      <Line type="monotone" dataKey="WAZ" stroke="#2563eb" strokeWidth={2} dot={{ r: 4 }} connectNulls />
                      <Line type="monotone" dataKey="HAZ" stroke="#16a34a" strokeWidth={2} dot={{ r: 4 }} connectNulls />
                      <Line type="monotone" dataKey="WHZ" stroke="#9333ea" strokeWidth={2} dot={{ r: 4 }} connectNulls />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-gray-400 text-sm">
                    No visit data available to chart
                  </div>
                )}
              </div>
            </section>

            {/* Visit History List */}
            <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6">
              <h3 className="text-base font-bold text-gray-800 mb-3">Recorded Visits & Computed Trends</h3>

              <div className="overflow-x-auto border border-gray-200 rounded-lg">
                <table className="min-w-full divide-y divide-gray-200 text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">#</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">Date</th>
                      <th className="px-3 py-2 text-right font-semibold text-gray-700">Age (days)</th>
                      <th className="px-3 py-2 text-right font-semibold text-gray-700">Weight</th>
                      <th className="px-3 py-2 text-right font-semibold text-gray-700">Length/Height</th>
                      <th className="px-3 py-2 text-right font-semibold text-gray-700">WAZ</th>
                      <th className="px-3 py-2 text-right font-semibold text-gray-700">HAZ</th>
                      <th className="px-3 py-2 text-right font-semibold text-gray-700">WHZ</th>
                      <th className="px-3 py-2 text-left font-semibold text-gray-700">Trend Flags</th>
                      <th className="px-3 py-2 text-center font-semibold text-gray-700">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {historyVisits.map((v, idx) => {
                      const res = historyResults[idx];
                      const waz = res?.z_scores.find((z) => z.indicator === "WAZ")?.final_z;
                      const haz = res?.z_scores.find((z) => z.indicator === "HAZ")?.final_z;
                      const whz = res?.z_scores.find((z) => z.indicator === "WHZ")?.final_z;

                      const flags: string[] = [];
                      if (res?.trend.downward_trend) flags.push("Downward Z");
                      if (res?.trend.weight_not_gained) flags.push("No wt gain");
                      if (res?.trend.weight_lost) flags.push("Wt lost");

                      return (
                        <tr key={idx} className="hover:bg-gray-50">
                          <td className="px-3 py-2 text-gray-500">{idx + 1}</td>
                          <td className="px-3 py-2 font-medium">{v.visit_date}</td>
                          <td className="px-3 py-2 text-right text-gray-600">
                            {res?.age.chronological_age_days ?? "-"}
                          </td>
                          <td className="px-3 py-2 text-right">{v.weight_kg} kg</td>
                          <td className="px-3 py-2 text-right">{v.length_height_cm} cm</td>
                          <td className="px-3 py-2 text-right font-mono font-semibold">
                            {waz !== undefined ? waz.toFixed(2) : "-"}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold">
                            {haz !== undefined ? haz.toFixed(2) : "-"}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold">
                            {whz !== undefined ? whz.toFixed(2) : "-"}
                          </td>
                          <td className="px-3 py-2 text-xs">
                            {flags.length > 0 ? (
                              <span className="text-red-700 font-semibold bg-red-50 px-2 py-0.5 rounded">
                                {flags.join(", ")}
                              </span>
                            ) : (
                              <span className="text-gray-400">Normal</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-center space-x-2">
                            <button
                              onClick={() => handleEditHistoryVisit(idx)}
                              className="text-blue-600 hover:underline min-h-[44px] px-1"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDeleteHistoryVisit(idx)}
                              className="text-red-600 hover:underline min-h-[44px] px-1"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 3: BATCH VALIDATION                                                   */}
        {/* ========================================================================= */}
        {activeTab === "batch" && (
          <div className="space-y-6">
            <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">Batch Validation Runner</h2>
                  <p className="text-sm text-gray-500">
                    Upload or paste synthetic validation CSV (supports optional <code>who_*</code> columns for ±0.01 tolerance comparison).
                  </p>
                </div>
                <button
                  onClick={handleLoadSampleBatch}
                  className="bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold px-3 py-2 rounded-lg min-h-[44px]"
                >
                  Load 14-Row Preset Sample
                </button>
              </div>

              <div>
                <label htmlFor={csvFileInputId} className="block text-sm font-medium text-gray-700 mb-1">
                  Upload CSV File
                </label>
                <input
                  id={csvFileInputId}
                  type="file"
                  accept=".csv"
                  onChange={handleBatchFileUpload}
                  className="w-full text-sm text-gray-500 file:mr-4 file:py-2.5 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 min-h-[44px]"
                />
              </div>

              <div>
                <label htmlFor="batch-csv-textarea" className="block text-sm font-medium text-gray-700 mb-1">
                  Or Paste CSV Text
                </label>
                <textarea
                  id="batch-csv-textarea"
                  rows={6}
                  value={csvInput}
                  onChange={(e) => setCsvInput(e.target.value)}
                  placeholder="id,sex,age_in_days,weight_kg,length_height_cm,measured_lying,head_circumference_cm,muac_mm"
                  className="w-full border border-gray-300 rounded-lg p-3 font-mono text-sm min-h-[120px] focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  onClick={handleProcessBatch}
                  disabled={batchProgress !== null || !csvInput.trim()}
                  className="bg-blue-600 text-white px-6 py-2.5 rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-50 min-h-[44px]"
                >
                  {batchProgress
                    ? `Processing ${batchProgress.current} / ${batchProgress.total}...`
                    : "Run Batch Assessment"}
                </button>

                {batchResults.length > 0 && (
                  <button
                    onClick={handleDownloadBatchCsv}
                    className="bg-emerald-600 text-white px-5 py-2.5 rounded-lg font-semibold hover:bg-emerald-700 min-h-[44px]"
                  >
                    Download Results CSV
                  </button>
                )}
              </div>

              {batchProgress && (
                <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                  <div
                    className="bg-blue-600 h-2 rounded-full transition-all duration-150"
                    style={{
                      width: `${Math.round((batchProgress.current / batchProgress.total) * 100)}%`,
                    }}
                  />
                </div>
              )}
            </section>

            {/* Batch Results & Comparison Summary */}
            {batchResults.length > 0 && (
              <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">
                      Batch Evaluation ({batchResults.length} records)
                    </h3>
                    {comparedBatch.length > 0 && (
                      <p className="text-xs text-gray-600">
                        WHO Reference Comparison: {passedBatchCount} passed, {failedBatchCount} failed at ±0.01 tolerance.
                        Max diff: WAZ: {maxDiffWaz.toFixed(4)}, HAZ: {maxDiffHaz.toFixed(4)}, WHZ: {maxDiffWhz.toFixed(4)}.
                      </p>
                    )}
                  </div>

                  {comparedBatch.length > 0 && (
                    <label className="flex items-center gap-2 text-sm cursor-pointer min-h-[44px]">
                      <input
                        type="checkbox"
                        checked={batchFilterFailures}
                        onChange={(e) => setBatchFilterFailures(e.target.checked)}
                        className="w-4 h-4 rounded text-blue-600"
                      />
                      <span>Show failures only ({failedBatchCount})</span>
                    </label>
                  )}
                </div>

                <div className="overflow-x-auto border border-gray-200 rounded-lg max-h-[460px]">
                  <table className="min-w-full divide-y divide-gray-200 text-sm">
                    <thead className="bg-gray-50 sticky top-0 shadow-sm">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold text-gray-700">ID</th>
                        <th className="px-3 py-2 text-left font-semibold text-gray-700">Sex</th>
                        <th className="px-3 py-2 text-right font-semibold text-gray-700">Age (d)</th>
                        <th className="px-3 py-2 text-right font-semibold text-gray-700">Wt (kg)</th>
                        <th className="px-3 py-2 text-right font-semibold text-gray-700">Ht (cm)</th>
                        <th className="px-3 py-2 text-right font-semibold text-gray-700">WAZ</th>
                        <th className="px-3 py-2 text-right font-semibold text-gray-700">HAZ</th>
                        <th className="px-3 py-2 text-right font-semibold text-gray-700">WHZ</th>
                        <th className="px-3 py-2 text-right font-semibold text-gray-700">HCZ</th>
                        <th className="px-3 py-2 text-center font-semibold text-gray-700">MUAC</th>
                        {comparedBatch.length > 0 && (
                          <th className="px-3 py-2 text-center font-semibold text-gray-700">Diff / Status</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 bg-white font-mono text-xs">
                      {filteredBatchRows.map((r, idx) => (
                        <tr key={idx} className={r.passed === false ? "bg-red-50" : "hover:bg-gray-50"}>
                          <td className="px-3 py-2 font-bold text-gray-800">{r.id}</td>
                          <td className="px-3 py-2 uppercase">{r.sex.slice(0, 1)}</td>
                          <td className="px-3 py-2 text-right">{r.age_days}</td>
                          <td className="px-3 py-2 text-right">{r.weight_kg.toFixed(2)}</td>
                          <td className="px-3 py-2 text-right">{r.length_height_cm.toFixed(1)}</td>
                          <td className="px-3 py-2 text-right font-bold text-blue-700">
                            {r.waz !== undefined ? r.waz.toFixed(2) : "-"}
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-emerald-700">
                            {r.haz !== undefined ? r.haz.toFixed(2) : "-"}
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-purple-700">
                            {r.whz !== undefined ? r.whz.toFixed(2) : "-"}
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-gray-700">
                            {r.hcz !== undefined ? r.hcz.toFixed(2) : "-"}
                          </td>
                          <td className="px-3 py-2 text-center">{r.muac_category ?? "-"}</td>
                          {comparedBatch.length > 0 && (
                            <td className="px-3 py-2 text-center">
                              {r.passed ? (
                                <span className="bg-green-100 text-green-800 px-2 py-0.5 rounded text-xs font-semibold">
                                  PASS
                                </span>
                              ) : (
                                <span className="bg-red-100 text-red-800 px-2 py-0.5 rounded text-xs font-semibold">
                                  FAIL
                                </span>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 4: SELF-CHECK                                                         */}
        {/* ========================================================================= */}
        {activeTab === "self-check" && (
          <div className="space-y-6">
            <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">WHO Real-Table SD Column Self-Check</h2>
                  <p className="text-sm text-gray-500">
                    Calculates SDk from L, M, S for every row of all 10 converted WHO tables and verifies equality against published columns.
                  </p>
                </div>
                <button
                  onClick={handleRunSelfCheck}
                  disabled={selfCheckRunning}
                  className="bg-blue-600 text-white px-6 py-2.5 rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-50 min-h-[44px]"
                >
                  {selfCheckRunning ? "Checking All Tables..." : "Run Self-Check"}
                </button>
              </div>

              {selfCheckResults.length > 0 && (
                <div className="overflow-x-auto border border-gray-200 rounded-lg mt-4">
                  <table className="min-w-full divide-y divide-gray-200 text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-3 py-2.5 text-left font-semibold text-gray-700">Table</th>
                        <th className="px-3 py-2.5 text-right font-semibold text-gray-700">Rows</th>
                        <th className="px-3 py-2.5 text-right font-semibold text-gray-700">SD Values Checked</th>
                        <th className="px-3 py-2.5 text-right font-semibold text-gray-700">Mismatches</th>
                        <th className="px-3 py-2.5 text-center font-semibold text-gray-700">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 bg-white">
                      {selfCheckResults.map((r) => (
                        <tr key={r.id} className="hover:bg-gray-50">
                          <td className="px-3 py-2.5 font-medium text-gray-900">{r.name}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-gray-600">{r.rowsChecked}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-gray-600">{r.valuesChecked}</td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold text-gray-900">
                            {r.mismatches}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <span
                              className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                                r.status === "pass"
                                  ? "bg-green-100 text-green-800"
                                  : "bg-red-100 text-red-800"
                              }`}
                            >
                              {r.status.toUpperCase()}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
