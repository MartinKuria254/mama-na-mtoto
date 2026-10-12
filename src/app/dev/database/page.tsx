"use client";

/**
 * Developer tools page for database operations, schema validation, and persistence verification.
 *
 * Only renders when NEXT_PUBLIC_ENABLE_DEV_TOOLS=true.
 *
 * Privacy: MUST ONLY USE CLEARLY LABELED SYNTHETIC DATA.
 * Never commit or enter real or realistic child health data.
 */

import { useState, useEffect, useCallback, useId } from "react";
import Link from "next/link";
import { useRepositories } from "@/lib/db/context";
import { syncAllReminders } from "@/lib/reminders/scheduler";
import { assessVisit } from "@/lib/growth/assess";
import type { Child, Visit, Immunization, Reminder, IndicatorResult } from "@/lib/db/schema";
import { ConstraintError } from "@/lib/db/driver";

const ENABLED = process.env.NEXT_PUBLIC_ENABLE_DEV_TOOLS === "true";

export default function DevDatabasePage() {
  const {
    status,
    repositories,
    providerType,
    schemaVersion,
    encryptionEnabled,
    error: dbError,
  } = useRepositories();

  const [children, setChildren] = useState<Child[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string>("");
  const [visits, setVisits] = useState<Visit[]>([]);
  const [indicators, setIndicators] = useState<IndicatorResult[]>([]);
  const [immunizations, setImmunizations] = useState<Immunization[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [tableCounts, setTableCounts] = useState<{
    children: number;
    visits: number;
    indicatorResults: number;
    immunizations: number;
    reminders: number;
  }>({ children: 0, visits: 0, indicatorResults: 0, immunizations: 0, reminders: 0 });

  const [message, setMessage] = useState<string | null>(null);
  const [constraintTestStatus, setConstraintTestStatus] = useState<string | null>(null);
  const [pageLoadTime] = useState<string>(() => new Date().toLocaleTimeString());
  const sessionId = useId();

  const showToast = (msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage(null), 5000);
  };

  const refreshData = useCallback(async () => {
    if (!repositories || status !== "ready") return;

    try {
      const allChildren = await repositories.children.findAll();
      setChildren(allChildren);

      const allVisits = await repositories.visits.findAll();
      const allReminders = await repositories.reminders.findPending();

      let currentChildId = selectedChildId;
      if (!currentChildId && allChildren.length > 0) {
        currentChildId = allChildren[0].id;
        setSelectedChildId(currentChildId);
      }

      if (currentChildId) {
        const childVisits = await repositories.visits.findByChildId(currentChildId);
        setVisits(childVisits);

        const childIndicators = await repositories.indicatorResults.findByChildId(currentChildId);
        setIndicators(childIndicators);

        const childImmunizations = await repositories.immunizations.findByChildId(currentChildId);
        setImmunizations(childImmunizations);

        const childReminders = await repositories.reminders.findByChildId(currentChildId);
        setReminders(childReminders);
      } else {
        setVisits([]);
        setIndicators([]);
        setImmunizations([]);
        setReminders([]);
      }

      setTableCounts({
        children: allChildren.length,
        visits: allVisits.length,
        indicatorResults: (await repositories.indicatorResults.findByChildId(currentChildId || "")).length,
        immunizations: currentChildId ? (await repositories.immunizations.findByChildId(currentChildId)).length : 0,
        reminders: allReminders.length,
      });
    } catch (err) {
      console.error("Failed to refresh database inspector:", err);
      showToast("Error querying database records");
    }
  }, [repositories, status, selectedChildId]);

  useEffect(() => {
    let ignore = false;
    const init = async () => {
      if (!ignore) {
        await refreshData();
      }
    };
    void init();
    return () => {
      ignore = true;
    };
  }, [refreshData]);

  if (!ENABLED) {
    return (
      <main className="min-h-screen bg-zinc-50 p-8 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col items-center justify-center">
        <h1 className="text-2xl font-bold mb-2">Developer Tools Disabled</h1>
        <p className="text-zinc-500 mb-6">
          Set <code className="bg-zinc-200 dark:bg-zinc-800 px-2 py-1 rounded">NEXT_PUBLIC_ENABLE_DEV_TOOLS=true</code> to access this verification suite.
        </p>
        <Link href="/" className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
          Return Home
        </Link>
      </main>
    );
  }

  // Action: Quick seed synthetic child
  const handleSeedSyntheticChild = async () => {
    if (!repositories) return;
    try {
      const syntheticId = `synth-child-${Date.now().toString().slice(-6)}`;
      const newChild = await repositories.children.create({
        id: syntheticId,
        first_name: "SYNTHETIC_Baby",
        last_name: `Test_${Date.now().toString().slice(-4)}`,
        sex: "female",
        date_of_birth: "2026-04-15",
        gestational_age_weeks: 39,
        birth_weight_kg: 3.3,
        birth_length_cm: 50.0,
        birth_head_circumference_cm: 34.5,
        malaria_vaccine_area: "no",
        yellow_fever_area: "no",
      });

      setSelectedChildId(newChild.id);
      showToast(`Created synthetic child: ${newChild.first_name} ${newChild.last_name}`);
      await refreshData();
    } catch (err) {
      showToast(`Failed to seed child: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  // Action: Add synthetic visit & calculate indicators
  const handleAddSyntheticVisit = async () => {
    if (!repositories || !selectedChildId) {
      showToast("Select or seed a child first");
      return;
    }

    try {
      const visitId = `visit-${Date.now().toString().slice(-6)}`;
      const visitDate = "2026-10-10";
      const ageDays = 178; // ~6 months
      const weight = 7.6;
      const length = 66.5;
      const muac = 14.2;

      await repositories.visits.create({
        id: visitId,
        child_id: selectedChildId,
        visit_date: visitDate,
        age_in_days: ageDays,
        weight_kg: weight,
        length_height_cm: length,
        length_measured_lying: true,
        head_circumference_cm: 42.8,
        muac_cm: muac,
        bilateral_oedema: false,
        clinical_notes: "SYNTHETIC: Routine 6-month growth monitoring check",
      });

      // Assess growth and record indicator results
      const assessment = await assessVisit({
        sex: "female",
        date_of_birth: "2026-04-15",
        visit_date: visitDate,
        weight_kg: weight,
        length_height_cm: length,
        measured_lying: true,
        head_circumference_cm: 42.8,
        muac_mm: 142, // 14.2 cm = 142 mm
      });

      const indicatorMap: Record<string, IndicatorResult["indicator"]> = {
        WAZ: "wfa",
        HAZ: "haz",
        WHZ: "whz",
        HCZ: "hcz",
      };

      const indicatorEntries: IndicatorResult[] = assessment.z_scores.map((z) => ({
        id: `ind-${visitId}-${indicatorMap[z.indicator] || "wfa"}`,
        visit_id: visitId,
        child_id: selectedChildId,
        indicator: indicatorMap[z.indicator] || "wfa",
        z_score: z.final_z,
        classification: z.category,
        reference_version: "2006.1",
        calculated_at: new Date().toISOString(),
      }));

      if (assessment.muac && assessment.muac.category !== "not_applicable") {
        indicatorEntries.push({
          id: `ind-${visitId}-muac`,
          visit_id: visitId,
          child_id: selectedChildId,
          indicator: "muac",
          z_score: null,
          classification: assessment.muac.category,
          reference_version: "2006.1",
          calculated_at: new Date().toISOString(),
        });
      }

      if (indicatorEntries.length > 0) {
        await repositories.indicatorResults.createMany(indicatorEntries);
      }

      showToast(`Recorded visit and computed ${indicatorEntries.length} indicator results`);
      await refreshData();
    } catch (err) {
      showToast(`Failed to record visit: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  // Action: Record immunization dose
  const handleAddImmunization = async () => {
    if (!repositories || !selectedChildId) {
      showToast("Select or seed a child first");
      return;
    }

    try {
      const immId = `imm-${Date.now().toString().slice(-6)}`;
      await repositories.immunizations.create({
        id: immId,
        child_id: selectedChildId,
        vaccine_code: "bcg",
        dose_number: 1,
        date_administered: "2026-04-16",
        batch_number: "SYNTH-BCG-001",
        facility_name: "SYNTHETIC Sub-County Clinic",
        notes: "Administered on right upper arm",
      });

      showToast("Recorded BCG dose 1 for child");
      await refreshData();
    } catch (err) {
      showToast(`Failed to record immunization: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  // Action: Test duplicate dose UNIQUE constraint
  const handleTestConstraint = async () => {
    if (!repositories || !selectedChildId) {
      showToast("Select or seed a child first");
      return;
    }

    setConstraintTestStatus("Running duplicate dose test...");

    try {
      // 1. Ensure first dose exists
      const existing = await repositories.immunizations.findByChildId(selectedChildId);
      const hasDose = existing.some((i) => i.vaccine_code === "penta_1" && i.dose_number === 1);

      if (!hasDose) {
        await repositories.immunizations.create({
          id: `test-dose-1-${Date.now()}`,
          child_id: selectedChildId,
          vaccine_code: "penta_1",
          dose_number: 1,
          date_administered: "2026-06-01",
          batch_number: "PENTA-TEST-A",
          facility_name: "SYNTHETIC Clinic",
          notes: "Initial valid dose",
        });
      }

      // 2. Attempt duplicate insert of penta_1 dose 1
      try {
        await repositories.immunizations.create({
          id: `test-dose-duplicate-${Date.now()}`,
          child_id: selectedChildId,
          vaccine_code: "penta_1",
          dose_number: 1,
          date_administered: "2026-06-05",
          batch_number: "PENTA-TEST-DUPLICATE",
          facility_name: "SYNTHETIC Clinic",
          notes: "Duplicate dose attempt",
        });

        setConstraintTestStatus("❌ FAILED: Duplicate dose was inserted without throwing ConstraintError!");
      } catch (insertError) {
        if (insertError instanceof ConstraintError || (insertError instanceof Error && insertError.message.includes("Constraint"))) {
          setConstraintTestStatus("✅ PASSED: UNIQUE(child_id, vaccine_code, dose_number) caught duplicate! Threw ConstraintError as expected.");
        } else {
          setConstraintTestStatus(`⚠️ Caught error, but not typed ConstraintError: ${String(insertError)}`);
        }
      }

      await refreshData();
    } catch (err) {
      setConstraintTestStatus(`Test aborted with unexpected error: ${String(err)}`);
    }
  };

  // Action: Sync reminders
  const handleSyncReminders = async () => {
    if (!repositories) return;
    try {
      const report = await syncAllReminders(repositories);
      showToast(`Reminders synced: ${report.permissionState} (dropped: ${report.droppedCount})`);
      await refreshData();
    } catch (err) {
      showToast(`Sync failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  // Action: Wipe all data
  const handleWipeAll = async () => {
    if (!repositories) return;
    const confirmed = window.confirm(
      "CONFIRM DATA RESET: This will wipe all synthetic records in the local database. Continue?"
    );
    if (!confirmed) return;

    try {
      await repositories.wipeAll();
      setSelectedChildId("");
      showToast("All local database records wiped successfully");
      await refreshData();
    } catch (err) {
      showToast(`Wipe failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 p-4 md:p-8 font-sans">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Navigation & Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-zinc-200 dark:border-zinc-800 gap-4">
          <div>
            <div className="flex items-center gap-3">
              <span className="px-2.5 py-1 text-xs font-semibold tracking-wide uppercase rounded bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300">
                MOH 216 Dev Engine
              </span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Page loaded: {pageLoadTime}
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold mt-1 tracking-tight text-zinc-900 dark:text-zinc-50">
              Database & Persistence Verification
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
              Test SQLite schema migrations, UNIQUE constraints, encryption key lifecycle, and local data persistence.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="px-3 py-1.5 text-sm bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 rounded-md font-medium transition"
            >
              Home
            </Link>
            <Link
              href="/dev/growth"
              className="px-3 py-1.5 text-sm bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 hover:bg-blue-200 rounded-md font-medium transition"
            >
              Growth Dev
            </Link>
            <Link
              href="/dev/vaccines"
              className="px-3 py-1.5 text-sm bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-200 rounded-md font-medium transition"
            >
              Vaccines Dev
            </Link>
          </div>
        </header>

        {/* Toast / Message Banner */}
        {message && (
          <div className="p-3 bg-blue-600 text-white rounded-lg text-sm shadow-sm flex items-center justify-between transition-all">
            <span>{message}</span>
            <button onClick={() => setMessage(null)} className="text-xs underline hover:opacity-80">
              Dismiss
            </button>
          </div>
        )}

        {/* Database Engine Status Banner */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xs">
          <div>
            <div className="text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-400 font-semibold">
              Connection Status
            </div>
            <div className="mt-1 flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  status === "ready"
                    ? "bg-emerald-500"
                    : status === "loading"
                    ? "bg-amber-500 animate-pulse"
                    : "bg-red-500"
                }`}
              />
              <span className="text-base font-semibold capitalize">{status}</span>
            </div>
          </div>

          <div>
            <div className="text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-400 font-semibold">
              Storage Provider
            </div>
            <div className="mt-1 text-base font-semibold uppercase tracking-wide">
              {providerType}
            </div>
          </div>

          <div>
            <div className="text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-400 font-semibold">
              Schema Version
            </div>
            <div className="mt-1 text-base font-semibold">
              v{schemaVersion} <span className="text-xs font-normal text-zinc-500">(Migration 004)</span>
            </div>
          </div>

          <div>
            <div className="text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-400 font-semibold">
              Encryption at Rest
            </div>
            <div className="mt-1 flex items-center gap-2">
              <span
                className={`px-2 py-0.5 text-xs font-medium rounded ${
                  encryptionEnabled
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                    : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                }`}
              >
                {encryptionEnabled ? "SQLCipher Active" : "Unencrypted / Dev"}
              </span>
            </div>
          </div>

          {dbError && (
            <div className="col-span-full mt-2 p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-300 rounded-lg text-sm">
              <strong className="font-semibold">Database Error:</strong> {dbError}
            </div>
          )}
        </section>

        {/* Action Toolbar */}
        <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-xs">
          <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
            <span>Synthetic Data Actions</span>
            <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-normal">
              DEV FIXTURES ONLY
            </span>
          </h2>

          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={handleSeedSyntheticChild}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg transition active:scale-98"
            >
              + Seed Synthetic Child
            </button>
            <button
              onClick={handleAddSyntheticVisit}
              disabled={!selectedChildId}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition active:scale-98"
            >
              + Record Visit & Indicators
            </button>
            <button
              onClick={handleAddImmunization}
              disabled={!selectedChildId}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition active:scale-98"
            >
              + Record Immunization (BCG)
            </button>
            <button
              onClick={handleTestConstraint}
              disabled={!selectedChildId}
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition active:scale-98"
            >
              Test UNIQUE Constraint
            </button>
            <button
              onClick={handleSyncReminders}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium rounded-lg transition active:scale-98"
            >
              Sync Reminders to DB
            </button>
            <button
              onClick={refreshData}
              className="px-4 py-2 bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-sm font-medium rounded-lg transition"
            >
              Refresh
            </button>
            <button
              onClick={handleWipeAll}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-lg transition ml-auto"
            >
              Wipe All Data
            </button>
          </div>

          {constraintTestStatus && (
            <div className="mt-4 p-3 bg-zinc-100 dark:bg-zinc-800 rounded-lg text-sm font-mono border border-zinc-200 dark:border-zinc-700">
              {constraintTestStatus}
            </div>
          )}
        </section>

        {/* Persistence Verification Guide & Check */}
        <section className="bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900/50 rounded-xl p-5 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-indigo-600 text-white text-sm font-bold">
              ✓
            </div>
            <div className="space-y-2">
              <h3 className="text-base font-semibold text-indigo-950 dark:text-indigo-200">
                Persistence Verification Protocol (DATABASE.md § 9.1)
              </h3>
              <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                To confirm SQLite persistent storage on Android device:
              </p>
              <ol className="list-decimal list-inside text-sm text-zinc-700 dark:text-zinc-300 space-y-1 ml-1">
                <li>Create one or more synthetic records using the buttons above.</li>
                <li>Note the record counts below (currently {tableCounts.children} children, {tableCounts.visits} visits).</li>
                <li>
                  <strong>Force stop the app:</strong> On Android, open Settings → Apps → Mama na Mtoto → Force Stop (or kill in task switcher).
                </li>
                <li>Reopen Mama na Mtoto and navigate back to this page.</li>
                <li>
                  <strong>Pass condition:</strong> All records remain intact with identical count and data fields.
                </li>
              </ol>
            </div>
          </div>
        </section>

        {/* Data Explorer */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Children List */}
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-xs flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-base">Children ({children.length})</h3>
              <span className="text-xs text-zinc-500">Select to inspect</span>
            </div>

            {children.length === 0 ? (
              <div className="text-sm text-zinc-500 dark:text-zinc-400 py-8 text-center border border-dashed border-zinc-300 dark:border-zinc-800 rounded-lg">
                No children in database.
                <br />
                Click &quot;+ Seed Synthetic Child&quot; to start.
              </div>
            ) : (
              <div className="space-y-2 overflow-y-auto max-h-96 pr-1">
                {children.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => setSelectedChildId(c.id)}
                    className={`p-3 rounded-lg border text-sm cursor-pointer transition ${
                      selectedChildId === c.id
                        ? "border-indigo-600 bg-indigo-50/60 dark:bg-indigo-950/40 text-indigo-950 dark:text-indigo-200 font-medium"
                        : "border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        {c.first_name} {c.last_name}
                      </span>
                      <span className="text-xs uppercase px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                        {c.sex}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 flex justify-between">
                      <span>DOB: {c.date_of_birth}</span>
                      <span>BW: {c.birth_weight_kg}kg</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Child Details & Related Records */}
          <section className="lg:col-span-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-xs space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800">
              <h3 className="font-semibold text-base">
                Selected Child Records
                {selectedChildId && (
                  <span className="ml-2 text-xs font-mono text-zinc-500">
                    ID: {selectedChildId}
                  </span>
                )}
              </h3>
            </div>

            {/* Visits & Indicator Results */}
            <div>
              <h4 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                Visits ({visits.length}) & Growth Indicators ({indicators.length})
              </h4>
              {visits.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3 border border-dashed border-zinc-200 dark:border-zinc-800 rounded text-center">
                  No visits recorded for this child.
                </p>
              ) : (
                <div className="space-y-3">
                  {visits.map((v) => (
                    <div
                      key={v.id}
                      className="p-3 bg-zinc-50 dark:bg-zinc-800/50 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs space-y-2"
                    >
                      <div className="flex justify-between font-semibold">
                        <span>Date: {v.visit_date} (Age: {v.age_in_days} days)</span>
                        <span>Weight: {v.weight_kg} kg | Height: {v.length_height_cm} cm | MUAC: {v.muac_cm} cm</span>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1 border-t border-zinc-200 dark:border-zinc-700">
                        {indicators
                          .filter((ind) => ind.visit_id === v.id)
                          .map((ind) => (
                            <span
                              key={ind.id}
                              className="px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 font-mono"
                            >
                              {ind.indicator.toUpperCase()}: Z={ind.z_score?.toFixed(2) ?? "N/A"} ({ind.classification})
                            </span>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Immunizations */}
            <div>
              <h4 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                Administered Immunizations ({immunizations.length})
              </h4>
              {immunizations.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3 border border-dashed border-zinc-200 dark:border-zinc-800 rounded text-center">
                  No immunization records found.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {immunizations.map((imm) => (
                    <div
                      key={imm.id}
                      className="p-2.5 bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 rounded-lg text-xs"
                    >
                      <div className="font-semibold text-emerald-900 dark:text-emerald-200 flex justify-between">
                        <span>{imm.vaccine_code.toUpperCase()} Dose #{imm.dose_number}</span>
                        <span>{imm.date_administered}</span>
                      </div>
                      <div className="text-zinc-600 dark:text-zinc-400 mt-1">
                        Batch: {imm.batch_number ?? "N/A"} | Facility: {imm.facility_name ?? "N/A"}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Reminders */}
            <div>
              <h4 className="text-sm font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                Pending Reminders ({reminders.length})
              </h4>
              {reminders.length === 0 ? (
                <p className="text-xs text-zinc-500 py-3 border border-dashed border-zinc-200 dark:border-zinc-800 rounded text-center">
                  No reminders generated. Click &quot;Sync Reminders to DB&quot; to generate.
                </p>
              ) : (
                <div className="space-y-2">
                  {reminders.map((r) => (
                    <div
                      key={r.id}
                      className="p-2.5 bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg text-xs flex justify-between items-center"
                    >
                      <div>
                        <div className="font-semibold text-amber-900 dark:text-amber-200">
                          {r.title}
                        </div>
                        <div className="text-zinc-600 dark:text-zinc-400 mt-0.5">
                          {r.description}
                        </div>
                      </div>
                      <span className="font-mono px-2 py-0.5 rounded bg-amber-200/60 dark:bg-amber-900/50 text-amber-900 dark:text-amber-300 text-xs">
                        {r.target_date}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Total Tables Summary */}
        <section className="p-4 bg-zinc-100 dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400 flex flex-wrap gap-6 items-center justify-between">
          <div>
            <strong>Summary Counts:</strong> {tableCounts.children} children, {tableCounts.visits} visits, {tableCounts.immunizations} immunizations, {tableCounts.reminders} reminders.
          </div>
          <div className="font-mono text-zinc-500">
            Session: {sessionId.replace(/:/g, "")}
          </div>
        </section>
      </div>
    </div>
  );
}
