"use client";

/**
 * Developer tools page for KEPI vaccine engine testing and clinical verification.
 *
 * Only renders when NEXT_PUBLIC_ENABLE_DEV_TOOLS=true.
 * Privacy: All state remains in memory. No persistence (no localStorage, no SQLite).
 *
 * Features:
 * - Child configuration (sex, DOB, area flags)
 * - Simulated "today" date for time-jumping testing
 * - Per-dose administered record entry with validation warnings
 * - Schedule computation with full dose table (28 doses)
 * - Dashboard grouping (overdue, due now, due soon, later, done, not applicable / conditional)
 * - Planned reminders list with grouping, cap info, deterministic IDs, and notification text
 * - ICS calendar export preview with native share and web download, plus clipboard fallback
 * - Device actions (permission, schedule, cancel, show pending, test notification in 1 min)
 */

import { useState, useMemo, useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

import { buildSchedule, type ScheduleResult } from "@/lib/kepi/engine";
import { getKepiSchedule } from "@/lib/kepi/schedule";
import { validateAdministeredDate, getDashboard } from "@/lib/kepi/status";
import { planReminders, type PlannedReminder } from "@/lib/reminders/planner";
import {
  syncReminders,
  cancelAll,
  getPendingSummary,
  fireTestReminder,
} from "@/lib/reminders/scheduler";
import { generateIcsCalendar, buildScheduleCalendarEvents } from "@/lib/reminders/ics";
import type { Child, Immunization } from "@/lib/db/schema";

const DEV_TOOLS_ENABLED = process.env.NEXT_PUBLIC_ENABLE_DEV_TOOLS === "true";

// Helper: safe client-side mount detection
const emptySubscribe = () => () => {};
function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

// Helper: Save and share/download file
async function exportIcsFile(
  filename: string,
  content: string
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
    const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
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

export default function DevVaccinesPage() {
  const isClientMounted = useIsClient();
  const [notification, setNotification] = useState<{ text: string; isError?: boolean } | null>(
    null
  );

  // Child configuration
  const [child, setChild] = useState<Child>({
    id: "test-child-1",
    first_name: "Amani",
    last_name: "Baraka",
    sex: "female",
    date_of_birth: "2023-01-01",
    gestational_age_weeks: 40,
    birth_weight_kg: 3.2,
    malaria_vaccine_area: "unknown",
    yellow_fever_area: "unknown",
    created_at: "2023-01-01T00:00:00Z",
    updated_at: "2023-01-01T00:00:00Z",
  });

  // Simulated today (for time-jumping)
  const [today, setToday] = useState("2023-06-01");

  // Administered records
  const [administeredRecords, setAdministeredRecords] = useState<Immunization[]>([]);

  // Entry form for new administered record
  const [selectedDoseCode, setSelectedDoseCode] = useState("BCG");
  const [selectedDoseDate, setSelectedDoseDate] = useState("2023-01-01");

  // Settings
  const [showChildNameInNotifications, setShowChildNameInNotifications] = useState(false);

  // Device action output message
  const [deviceResult, setDeviceResult] = useState<string>("");

  const showToast = useCallback((text: string, isError = false) => {
    setNotification({ text, isError });
    setTimeout(() => setNotification(null), 3500);
  }, []);

  const allDoses = useMemo(() => getKepiSchedule().doses, []);

  // Compute live validation warnings for the dose entry form
  const entryWarnings = useMemo(() => {
    if (!selectedDoseCode || !selectedDoseDate) return [];
    return validateAdministeredDate(
      child,
      selectedDoseCode,
      selectedDoseDate,
      administeredRecords,
      today
    );
  }, [child, selectedDoseCode, selectedDoseDate, administeredRecords, today]);

  // Compute full schedule
  const schedule: ScheduleResult[] = useMemo(() => {
    return buildSchedule(child, administeredRecords, today);
  }, [child, administeredRecords, today]);

  // Compute dashboard grouping
  const dashboard = useMemo(() => {
    return getDashboard(schedule, today);
  }, [schedule, today]);

  // Compute planned reminders
  const plannedReminders = useMemo(() => {
    return planReminders({
      children: [child],
      schedules: new Map([[child.id, schedule]]),
      settings: { show_child_name_in_notifications: showChildNameInNotifications },
      now: today,
    });
  }, [child, schedule, showChildNameInNotifications, today]);

  // Compute ICS calendar preview
  const icsPreview = useMemo(() => {
    const events = buildScheduleCalendarEvents(child, schedule, showChildNameInNotifications);
    return generateIcsCalendar(events);
  }, [child, schedule, showChildNameInNotifications]);

  const handleAddAdministeredRecord = () => {
    if (!selectedDoseCode || !selectedDoseDate) {
      showToast("Please enter dose code and date", true);
      return;
    }

    if (administeredRecords.some((r) => r.vaccine_code === selectedDoseCode)) {
      showToast("A record for this dose already exists. Remove it first if editing.", true);
      return;
    }

    const newRecord: Immunization = {
      id: `imm-${Date.now()}`,
      child_id: child.id,
      vaccine_code: selectedDoseCode,
      dose_number: 1,
      date_administered: selectedDoseDate,
      created_at: new Date().toISOString(),
    };

    setAdministeredRecords([...administeredRecords, newRecord]);
    showToast(`Logged administered dose: ${selectedDoseCode}`);
  };

  const handleRemoveRecord = (id: string) => {
    setAdministeredRecords(administeredRecords.filter((r) => r.id !== id));
    showToast("Removed administered record");
  };

  const handleLoadSampleRecords = () => {
    const sample: Immunization[] = [
      {
        id: "imm-sample-1",
        child_id: child.id,
        vaccine_code: "BCG",
        dose_number: 1,
        date_administered: child.date_of_birth,
        created_at: new Date().toISOString(),
      },
      {
        id: "imm-sample-2",
        child_id: child.id,
        vaccine_code: "OPV_0",
        dose_number: 1,
        date_administered: child.date_of_birth,
        created_at: new Date().toISOString(),
      },
      {
        id: "imm-sample-3",
        child_id: child.id,
        vaccine_code: "OPV_1",
        dose_number: 1,
        date_administered: "2023-02-15",
        created_at: new Date().toISOString(),
      },
      {
        id: "imm-sample-4",
        child_id: child.id,
        vaccine_code: "PENTA_1",
        dose_number: 1,
        date_administered: "2023-02-15",
        created_at: new Date().toISOString(),
      },
    ];
    setAdministeredRecords(sample);
    showToast("Loaded sample administered records");
  };

  const handleClearRecords = () => {
    setAdministeredRecords([]);
    showToast("Cleared all administered records");
  };

  // Device actions
  const handleRequestPermission = async () => {
    const result = await syncReminders({ reminders: [], droppedCount: 0 });
    setDeviceResult(`Permission state: ${result.permissionState}`);
    showToast(`Permission: ${result.permissionState}`);
  };

  const handleApplyReminders = async () => {
    const result = await syncReminders(plannedReminders);
    setDeviceResult(
      `Sync result: Scheduled ${result.scheduledCount}, Dropped ${result.droppedCount}, Permission ${result.permissionState}`
    );
    showToast(`Scheduled ${result.scheduledCount} notifications on device`);
  };

  const handleCancelAll = async () => {
    await cancelAll();
    setDeviceResult("All scheduled notifications cancelled from device.");
    showToast("Cancelled all notifications");
  };

  const handleShowPending = async () => {
    const summary = await getPendingSummary();
    setDeviceResult(
      `Pending notifications on device: ${summary.count} items. IDs: [${summary.notifications.map((n) => n.id).join(", ")}]`
    );
    showToast(`Device has ${summary.count} pending notifications`);
  };

  const handleFireTestReminder = async () => {
    const success = await fireTestReminder();
    if (success) {
      setDeviceResult("Test notification scheduled to fire in 1 minute with inexact timing.");
      showToast("Fired test reminder in 1 min");
    } else {
      setDeviceResult("Failed to fire test notification.");
      showToast("Failed to schedule test notification", true);
    }
  };

  const handleExportIcs = async () => {
    const result = await exportIcsFile("vaccine_schedule.ics", icsPreview);
    showToast(result.message, !result.success);
  };

  const handleCopyIcs = async () => {
    try {
      await navigator.clipboard.writeText(icsPreview);
      showToast("Copied ICS calendar to clipboard");
    } catch {
      showToast("Failed to copy to clipboard", true);
    }
  };

  if (!DEV_TOOLS_ENABLED) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-zinc-50 dark:bg-zinc-950 font-sans">
        <div className="max-w-md w-full bg-white dark:bg-zinc-900 border border-red-200 dark:border-red-900/50 rounded-xl p-6 text-center shadow-sm">
          <h1 className="text-xl font-bold text-red-600 dark:text-red-400 mb-2">
            Developer tools are disabled
          </h1>
          <p className="text-zinc-600 dark:text-zinc-400 text-sm mb-6">
            Set <code className="bg-zinc-100 dark:bg-zinc-800 px-1 py-0.5 rounded text-xs">NEXT_PUBLIC_ENABLE_DEV_TOOLS=true</code> in your environment to access vaccine engine tools.
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center min-h-[44px] px-6 py-2 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium text-sm hover:opacity-90"
          >
            ← Back to Home
          </Link>
        </div>
      </div>
    );
  }

  if (!isClientMounted) {
    return null;
  }

  const isNative = Capacitor.isNativePlatform();

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-sans p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">KEPI Vaccine Engine Tools</h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              MOH 216 Schedule Verification, Planner, ICS Export & Native Notifications
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center justify-center min-h-[44px] px-5 py-2 rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-medium text-sm hover:bg-zinc-300 dark:hover:bg-zinc-700 self-start sm:self-auto"
          >
            ← Back to Hub
          </Link>
        </header>

        {/* Warning Banner */}
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl p-4 text-amber-900 dark:text-amber-200 text-sm">
          <strong>Developer tool.</strong> Do not enter real child data. All state is kept strictly in-memory.
        </div>

        {/* Notification Toast */}
        {notification && (
          <div
            className={`p-3 rounded-lg text-sm font-medium transition-all ${
              notification.isError
                ? "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-200 border border-red-300 dark:border-red-800"
                : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-800"
            }`}
          >
            {notification.text}
          </div>
        )}

        {/* Main Grid: Controls on Top / Left, Outputs on Bottom / Right */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Controls Column (5 cols on lg) */}
          <div className="lg:col-span-5 space-y-6">
            {/* Child Profile */}
            <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm space-y-4">
              <h2 className="text-base font-semibold border-b border-zinc-100 dark:border-zinc-800 pb-2">
                1. Child Demographics
              </h2>
              <div className="space-y-3">
                <div>
                  <label htmlFor="child-firstname" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    First Name
                  </label>
                  <input
                    id="child-firstname"
                    type="text"
                    value={child.first_name}
                    onChange={(e) => setChild({ ...child, first_name: e.target.value })}
                    className="w-full min-h-[44px] px-3 border border-zinc-300 dark:border-zinc-700 rounded-lg text-base bg-transparent"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="child-sex" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Sex
                    </label>
                    <select
                      id="child-sex"
                      value={child.sex}
                      onChange={(e) => setChild({ ...child, sex: e.target.value as "male" | "female" })}
                      className="w-full min-h-[44px] px-3 border border-zinc-300 dark:border-zinc-700 rounded-lg text-base bg-transparent"
                    >
                      <option value="female">Female</option>
                      <option value="male">Male</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="child-dob" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Date of Birth
                    </label>
                    <input
                      id="child-dob"
                      type="date"
                      value={child.date_of_birth}
                      onChange={(e) => setChild({ ...child, date_of_birth: e.target.value })}
                      className="w-full min-h-[44px] px-3 border border-zinc-300 dark:border-zinc-700 rounded-lg text-base bg-transparent"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="child-malaria" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Malaria Area
                    </label>
                    <select
                      id="child-malaria"
                      value={child.malaria_vaccine_area}
                      onChange={(e) =>
                        setChild({ ...child, malaria_vaccine_area: e.target.value as "yes" | "no" | "unknown" })
                      }
                      className="w-full min-h-[44px] px-3 border border-zinc-300 dark:border-zinc-700 rounded-lg text-base bg-transparent"
                    >
                      <option value="unknown">Unknown (conditional)</option>
                      <option value="yes">Yes (high risk)</option>
                      <option value="no">No</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="child-yf" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Yellow Fever Area
                    </label>
                    <select
                      id="child-yf"
                      value={child.yellow_fever_area}
                      onChange={(e) =>
                        setChild({ ...child, yellow_fever_area: e.target.value as "yes" | "no" | "unknown" })
                      }
                      className="w-full min-h-[44px] px-3 border border-zinc-300 dark:border-zinc-700 rounded-lg text-base bg-transparent"
                    >
                      <option value="unknown">Unknown (conditional)</option>
                      <option value="yes">Yes (endemic area)</option>
                      <option value="no">No</option>
                    </select>
                  </div>
                </div>
              </div>
            </section>

            {/* Simulated Today & Settings */}
            <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm space-y-4">
              <h2 className="text-base font-semibold border-b border-zinc-100 dark:border-zinc-800 pb-2">
                2. Simulated Date & Settings
              </h2>
              <div>
                <label htmlFor="sim-today" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Simulated Today Date
                </label>
                <input
                  id="sim-today"
                  type="date"
                  value={today}
                  onChange={(e) => setToday(e.target.value)}
                  className="w-full min-h-[44px] px-3 border border-zinc-300 dark:border-zinc-700 rounded-lg text-base bg-transparent"
                />
                <p className="text-xs text-zinc-500 mt-1">Jump through time to test transitions without waiting.</p>
              </div>

              <label className="flex items-center gap-3 min-h-[44px] cursor-pointer pt-2">
                <input
                  type="checkbox"
                  checked={showChildNameInNotifications}
                  onChange={(e) => setShowChildNameInNotifications(e.target.checked)}
                  className="w-5 h-5 rounded text-blue-600 focus:ring-blue-500 border-zinc-300"
                />
                <span className="text-sm text-zinc-700 dark:text-zinc-300">
                  Include child name in notifications (opt-in privacy toggle)
                </span>
              </label>
            </section>

            {/* Administered Vaccine Entry */}
            <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-2">
                <h2 className="text-base font-semibold">3. Log Administered Vaccine</h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleLoadSampleRecords}
                    className="text-xs min-h-[44px] px-2 text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Sample Data
                  </button>
                  <button
                    type="button"
                    onClick={handleClearRecords}
                    className="text-xs min-h-[44px] px-2 text-red-600 dark:text-red-400 hover:underline"
                  >
                    Clear All
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="select-dose-code" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Select Dose
                  </label>
                  <select
                    id="select-dose-code"
                    value={selectedDoseCode}
                    onChange={(e) => setSelectedDoseCode(e.target.value)}
                    className="w-full min-h-[44px] px-3 border border-zinc-300 dark:border-zinc-700 rounded-lg text-base bg-transparent"
                  >
                    {allDoses.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code} — {d.name} ({d.dosage}, {d.route})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="select-dose-date" className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Date Administered
                  </label>
                  <input
                    id="select-dose-date"
                    type="date"
                    value={selectedDoseDate}
                    onChange={(e) => setSelectedDoseDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 border border-zinc-300 dark:border-zinc-700 rounded-lg text-base bg-transparent"
                  />
                </div>

                {/* Entry Warnings Live Display */}
                {entryWarnings.length > 0 && (
                  <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-lg text-xs text-amber-900 dark:text-amber-200 space-y-1">
                    <p className="font-semibold">Entry Validation Warnings (never blocks recording):</p>
                    <ul className="list-disc list-inside space-y-0.5">
                      {entryWarnings.map((w, idx) => (
                        <li key={idx}>{w.message}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleAddAdministeredRecord}
                  className="w-full min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg text-sm transition-colors"
                >
                  Log Vaccine Dose
                </button>
              </div>

              {/* Logged Records List */}
              <div className="pt-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                  Recorded Administered Doses ({administeredRecords.length})
                </h3>
                {administeredRecords.length === 0 ? (
                  <p className="text-xs text-zinc-400 italic">No administered doses recorded yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {administeredRecords.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between p-2 rounded bg-zinc-100 dark:bg-zinc-800/60 text-xs"
                      >
                        <div>
                          <span className="font-semibold">{r.vaccine_code}</span> — {r.date_administered}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveRecord(r.id)}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center text-red-600 dark:text-red-400 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Native Device Actions */}
            <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm space-y-4">
              <h2 className="text-base font-semibold border-b border-zinc-100 dark:border-zinc-800 pb-2">
                4. Native Device Actions
              </h2>

              {!isNative && (
                <div className="p-3 bg-zinc-100 dark:bg-zinc-800 rounded-lg text-xs text-zinc-600 dark:text-zinc-400">
                  Running in Web environment. Device actions require the native Android runtime.
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleRequestPermission}
                  disabled={!isNative}
                  className="min-h-[44px] px-3 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-medium rounded-lg"
                >
                  Request Permission
                </button>
                <button
                  type="button"
                  onClick={handleApplyReminders}
                  disabled={!isNative}
                  className="min-h-[44px] px-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-medium rounded-lg"
                >
                  Sync Reminders
                </button>
                <button
                  type="button"
                  onClick={handleCancelAll}
                  disabled={!isNative}
                  className="min-h-[44px] px-3 bg-zinc-600 hover:bg-zinc-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-medium rounded-lg"
                >
                  Cancel All
                </button>
                <button
                  type="button"
                  onClick={handleShowPending}
                  disabled={!isNative}
                  className="min-h-[44px] px-3 bg-zinc-600 hover:bg-zinc-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-medium rounded-lg"
                >
                  Show Pending
                </button>
                <button
                  type="button"
                  onClick={handleFireTestReminder}
                  disabled={!isNative}
                  className="col-span-2 min-h-[44px] px-3 bg-amber-600 hover:bg-amber-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-medium rounded-lg"
                >
                  Fire Test Reminder in 1 Minute
                </button>
              </div>

              {deviceResult && (
                <div className="p-3 bg-zinc-100 dark:bg-zinc-800 rounded-lg text-xs font-mono text-zinc-800 dark:text-zinc-200 break-words">
                  {deviceResult}
                </div>
              )}
            </section>
          </div>

          {/* Outputs Column (7 cols on lg) */}
          <div className="lg:col-span-7 space-y-6">
            {/* Dashboard Grouping */}
            <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm space-y-4">
              <h2 className="text-base font-semibold border-b border-zinc-100 dark:border-zinc-800 pb-2">
                Dashboard Status Grouping
              </h2>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50">
                  <div className="text-xs uppercase font-bold text-red-600 dark:text-red-400">Overdue</div>
                  <div className="text-2xl font-bold mt-1 text-red-700 dark:text-red-300">
                    {dashboard.overdue.length}
                  </div>
                  <div className="text-xs text-red-600/80 mt-1 truncate">
                    {dashboard.overdue.map((d) => d.dose.code).join(", ") || "None"}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/50">
                  <div className="text-xs uppercase font-bold text-blue-600 dark:text-blue-400">Due Now</div>
                  <div className="text-2xl font-bold mt-1 text-blue-700 dark:text-blue-300">
                    {dashboard.due_now.length}
                  </div>
                  <div className="text-xs text-blue-600/80 mt-1 truncate">
                    {dashboard.due_now.map((d) => d.dose.code).join(", ") || "None"}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50">
                  <div className="text-xs uppercase font-bold text-amber-600 dark:text-amber-400">Due Soon (30d)</div>
                  <div className="text-2xl font-bold mt-1 text-amber-700 dark:text-amber-300">
                    {dashboard.due_soon.length}
                  </div>
                  <div className="text-xs text-amber-600/80 mt-1 truncate">
                    {dashboard.due_soon.map((d) => d.dose.code).join(", ") || "None"}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700">
                  <div className="text-xs uppercase font-bold text-zinc-600 dark:text-zinc-400">Later</div>
                  <div className="text-2xl font-bold mt-1">{dashboard.later.length}</div>
                </div>

                <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50">
                  <div className="text-xs uppercase font-bold text-emerald-600 dark:text-emerald-400">Done</div>
                  <div className="text-2xl font-bold mt-1 text-emerald-700 dark:text-emerald-300">
                    {dashboard.done.length}
                  </div>
                  <div className="text-xs text-emerald-600/80 mt-1 truncate">
                    {dashboard.done.map((d) => d.dose.code).join(", ") || "None"}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700">
                  <div className="text-xs uppercase font-bold text-zinc-500">Not Applicable / Cond.</div>
                  <div className="text-2xl font-bold mt-1 text-zinc-500">
                    {dashboard.not_applicable_or_conditional.length}
                  </div>
                </div>
              </div>
            </section>

            {/* Planned Reminders Table */}
            <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2">
                <h2 className="text-base font-semibold">
                  Planned Notifications ({plannedReminders.reminders.length})
                </h2>
                <span className="text-xs text-zinc-500">
                  Horizon: 45 days | Dropped: {plannedReminders.droppedCount} (Cap: 60)
                </span>
              </div>

              {plannedReminders.reminders.length === 0 ? (
                <p className="text-xs text-zinc-400 italic">No notifications planned within 45-day horizon.</p>
              ) : (
                <div className="overflow-x-auto max-h-60 border border-zinc-200 dark:border-zinc-800 rounded-lg">
                  <table className="w-full text-xs text-left min-w-[500px]">
                    <thead className="bg-zinc-100 dark:bg-zinc-800 uppercase font-semibold text-zinc-600 dark:text-zinc-300 sticky top-0">
                      <tr>
                        <th className="p-2.5">Date & Time</th>
                        <th className="p-2.5">Kind</th>
                        <th className="p-2.5">ID</th>
                        <th className="p-2.5">Vaccines</th>
                        <th className="p-2.5">Notification Text</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {plannedReminders.reminders.map((r: PlannedReminder) => (
                        <tr key={r.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                          <td className="p-2.5 font-mono whitespace-nowrap">
                            {r.targetDate} {r.time}
                          </td>
                          <td className="p-2.5">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                r.kind === "nudge"
                                  ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                                  : r.kind === "lead"
                                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                    : "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                              }`}
                            >
                              {r.kind}
                            </span>
                          </td>
                          <td className="p-2.5 font-mono">{r.id}</td>
                          <td className="p-2.5 font-medium">{r.vaccineCodes.join(", ")}</td>
                          <td className="p-2.5">
                            <div className="font-semibold text-zinc-900 dark:text-zinc-100">{r.title}</div>
                            <div className="text-zinc-500 dark:text-zinc-400">{r.body}</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* ICS Calendar Export */}
            <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2">
                <h2 className="text-base font-semibold">.ics Calendar Export (RFC 5545)</h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleCopyIcs}
                    className="min-h-[44px] px-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-medium rounded-lg"
                  >
                    Copy to Clipboard
                  </button>
                  <button
                    type="button"
                    onClick={handleExportIcs}
                    className="min-h-[44px] px-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg"
                  >
                    Download / Share .ics
                  </button>
                </div>
              </div>

              <div className="max-h-40 overflow-y-auto overflow-x-auto p-3 bg-zinc-950 text-zinc-100 rounded-lg text-[11px] font-mono whitespace-pre border border-zinc-800">
                {icsPreview}
              </div>
            </section>
          </div>
        </div>

        {/* Full Doses Schedule Table (Full Width) */}
        <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2">
            <div>
              <h2 className="text-base font-semibold">Complete MOH 2023 Schedule Engine Table</h2>
              <p className="text-xs text-zinc-500">
                All 28 doses derived at read-time against simulated date {today}
              </p>
            </div>
            <span className="text-xs font-mono bg-zinc-100 dark:bg-zinc-800 px-2 py-1 rounded">
              v: {schedule[0]?.provenance?.schedule_version ?? "moh-kenya-2023-1"}
            </span>
          </div>

          <div className="overflow-x-auto w-full border border-zinc-200 dark:border-zinc-800 rounded-lg">
            <table className="w-full text-xs text-left min-w-[760px]">
              <thead className="bg-zinc-100 dark:bg-zinc-800 uppercase font-semibold text-zinc-600 dark:text-zinc-300">
                <tr>
                  <th className="p-2.5">Code</th>
                  <th className="p-2.5">Name</th>
                  <th className="p-2.5">Due Date</th>
                  <th className="p-2.5">Status</th>
                  <th className="p-2.5">Blocked By</th>
                  <th className="p-2.5">Warnings</th>
                  <th className="p-2.5">Dosage & Route</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {schedule.map((r) => {
                  let badgeClass = "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
                  if (r.status === "administered") badgeClass = "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300";
                  else if (r.status === "overdue") badgeClass = "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300";
                  else if (r.status === "due") badgeClass = "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300";
                  else if (r.status === "upcoming") badgeClass = "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300";
                  else if (r.status === "window_closed") badgeClass = "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300";

                  return (
                    <tr key={r.dose.code} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                      <td className="p-2.5 font-bold font-mono">{r.dose.code}</td>
                      <td className="p-2.5 font-medium">{r.dose.name}</td>
                      <td className="p-2.5 font-mono whitespace-nowrap">
                        {r.recommended_date}
                        {r.date_administered && (
                          <div className="text-[10px] text-emerald-600">Administered: {r.date_administered}</div>
                        )}
                      </td>
                      <td className="p-2.5 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${badgeClass}`}>
                          {r.status}
                        </span>
                      </td>
                      <td className="p-2.5 text-zinc-500 font-mono">{r.blocked_by || "—"}</td>
                      <td className="p-2.5">
                        {r.warnings.length > 0 ? (
                          <span className="text-amber-600 dark:text-amber-400 font-medium">
                            {r.warnings.join("; ")}
                          </span>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </td>
                      <td className="p-2.5 text-zinc-600 dark:text-zinc-400">
                        {r.dose.dosage}, {r.dose.route}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
