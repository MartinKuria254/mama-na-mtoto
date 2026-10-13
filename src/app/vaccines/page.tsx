"use client";

/**
 * Vaccine Dashboard Page — Mama na Mtoto (MOH 216).
 *
 * Route: /vaccines?childId=<id> (Static export with query parameters).
 *
 * Categorizes immunization schedule into:
 * - Overdue (urgent attention, prominent health worker prompt)
 * - Due Now (due today / current visit milestone)
 * - Due Soon (next 14–30 days)
 * - Done (administered records with undo/delete option)
 * - Future / Conditional
 *
 * Designed for parents: plain language, large tap targets (48px+),
 * real-time validation warnings with "see a health worker" prompts.
 */

import React, { Suspense, useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslation } from "react-i18next";
import "@/i18n";
import { useRepositories } from "@/lib/db/context";
import type { Child, Immunization } from "@/lib/db/schema";
import { buildSchedule } from "@/lib/kepi/schedule";
import { getDashboard, validateAdministeredDate, type ScheduleResult } from "@/lib/kepi/status";
import type { VaccineChild, AdministeredRecord } from "@/lib/kepi/types";
import { ImmunizationService } from "@/lib/db/services/immunization";
import { persistLocale } from "@/lib/onboarding/store";
import { setReminderLanguage } from "@/lib/reminders/settings";
import { formatChildAge } from "@/lib/utils/formatAge";
import { RecordVaccineModal } from "@/components/child/RecordVaccineModal";
import { CaregiverNav } from "@/components/nav/CaregiverNav";
import { HealthWorkerPrompt } from "@/components/health/HealthWorkerPrompt";

function VaccineDashboardContent() {
  const searchParams = useSearchParams();
  const childIdParam = searchParams.get("childId") || searchParams.get("id");

  const { t, i18n } = useTranslation();
  const isSwahili = i18n.language === "sw";
  const locale = (isSwahili ? "sw" : "en") as "en" | "sw";
  const { status, repositories, error: dbError } = useRepositories();

  const [children, setChildren] = useState<Child[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string>(childIdParam || "");
  const [selectedChild, setSelectedChild] = useState<Child | null>(null);
  const [immunizations, setImmunizations] = useState<Immunization[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Active Category Tab
  const [activeTab, setActiveTab] = useState<"all" | "overdue" | "due_now" | "due_soon" | "done" | "later">("all");

  // Record Dose Modal state
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [modalDoseCode, setModalDoseCode] = useState<string | null>(null);
  const [modalDoseNumber, setModalDoseNumber] = useState<number | null>(null);

  // Undo / Delete record state
  const [doseToDelete, setDoseToDelete] = useState<{ code: string; doseNum: number; name: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const today = useMemo(() => new Date().toISOString().split("T")[0], []);

  const loadData = useCallback(async () => {
    if (!repositories) return;

    try {
      setIsLoading(true);
      const childList = await repositories.children.findAll();
      setChildren(childList);

      const targetId =
        childIdParam && childList.some((c) => c.id === childIdParam)
          ? childIdParam
          : childList.length > 0
          ? childList[0].id
          : "";

      setSelectedChildId(targetId);

      if (targetId) {
        const found = await repositories.children.findById(targetId);
        setSelectedChild(found);

        const imms = await repositories.immunizations.findByChildId(targetId);
        setImmunizations(imms);
      } else {
        setSelectedChild(null);
        setImmunizations([]);
      }
    } catch (err) {
      console.error("Failed to load vaccine dashboard:", err);
    } finally {
      setIsLoading(false);
    }
  }, [repositories, childIdParam]);

  useEffect(() => {
    if (status === "ready" && repositories) {
      loadData().catch(() => {});
    } else if (status === "error") {
      setIsLoading(false);
    }
  }, [status, repositories, loadData]);

  const handleChildSelect = async (child: Child) => {
    setSelectedChildId(child.id);
    setSelectedChild(child);
    if (!repositories) return;
    try {
      setIsLoading(true);
      const imms = await repositories.immunizations.findByChildId(child.id);
      setImmunizations(imms);
    } finally {
      setIsLoading(false);
    }
  };

  // Compute KEPI Schedule & Dashboard Groups
  const dashboardGroups = useMemo(() => {
    if (!selectedChild) return null;

    const vaccineChild: VaccineChild = {
      id: selectedChild.id,
      date_of_birth: selectedChild.date_of_birth,
      sex: selectedChild.sex,
      malaria_vaccine_area: selectedChild.malaria_vaccine_area,
      yellow_fever_area: selectedChild.yellow_fever_area,
      first_name: selectedChild.first_name,
    };

    const adminRecords: AdministeredRecord[] = immunizations.map((i) => ({
      vaccine_code: i.vaccine_code,
      date_administered: i.date_administered,
    }));

    const schedule = buildSchedule(vaccineChild, adminRecords, today);
    const groups = getDashboard(schedule, today);

    const applicableDoses = schedule.filter((s) => s.status !== "not_applicable");
    const totalDoses = applicableDoses.length;
    const completedDoses = groups.done.length;
    const progressPercent = totalDoses > 0 ? Math.round((completedDoses / totalDoses) * 100) : 0;

    return {
      schedule,
      groups,
      totalDoses,
      completedDoses,
      progressPercent,
    };
  }, [selectedChild, immunizations, today]);

  const handleOpenRecordModal = (doseCode?: string, doseNumber?: number) => {
    setModalDoseCode(doseCode || null);
    setModalDoseNumber(doseNumber || null);
    setIsRecordModalOpen(true);
  };

  const handleConfirmDeleteRecord = async () => {
    if (!repositories || !selectedChild || !doseToDelete) return;
    try {
      setIsDeleting(true);
      const immService = new ImmunizationService(repositories);
      await immService.deleteRecord(selectedChild.id, doseToDelete.code, doseToDelete.doseNum);

      setToastMessage(`Removed record for ${doseToDelete.name}`);
      setTimeout(() => setToastMessage(null), 4000);
      setDoseToDelete(null);
      await loadData();
    } catch (err) {
      console.error("Failed to delete immunization record:", err);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleLanguageToggle = async () => {
    const nextLang = (i18n.language === "sw" ? "en" : "sw") as "en" | "sw";
    await i18n.changeLanguage(nextLang);
    persistLocale(nextLang);
    if (repositories) await setReminderLanguage(repositories.settings, nextLang);
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Helper: check validation warnings for an administered dose
  const getDoseWarningPrompt = (doseCode: string, dateGiven: string) => {
    if (!selectedChild) return null;
    const vaccineChild: VaccineChild = {
      id: selectedChild.id,
      date_of_birth: selectedChild.date_of_birth,
      sex: selectedChild.sex,
      malaria_vaccine_area: selectedChild.malaria_vaccine_area,
      yellow_fever_area: selectedChild.yellow_fever_area,
    };
    const otherRecords: AdministeredRecord[] = immunizations
      .filter((i) => i.vaccine_code !== doseCode)
      .map((i) => ({ vaccine_code: i.vaccine_code, date_administered: i.date_administered }));

    const warnings = validateAdministeredDate(vaccineChild, doseCode, dateGiven, otherRecords, today);
    return warnings.length > 0 ? warnings[0] : null;
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black font-sans flex flex-col pb-20">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href={selectedChild ? `/child/?id=${selectedChild.id}` : "/"}
              id="vaccines-back-button"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              title={t("common.back")}
            >
              ←
            </Link>
            <div>
              <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-tight">
                {t("vaccine_dashboard.title")}
              </h1>
              <p className="text-xs text-emerald-800 dark:text-emerald-400 font-medium">
                MOH 216 • KEPI Immunization Schedule
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              id="vaccines-lang-toggle"
              onClick={handleLanguageToggle}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              {i18n.language === "sw" ? "English" : "Kiswahili"}
            </button>

            {selectedChild && (
              <button
                type="button"
                id="vaccines-quick-record-btn"
                onClick={() => handleOpenRecordModal()}
                className="h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 shadow-sm shadow-emerald-900/20 transition"
              >
                <span>💉</span>
                <span>{t("vaccine_dashboard.record_dose_btn")}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 md:py-8 space-y-6">
        {/* Toast Alert */}
        {toastMessage && (
          <div
            id="vaccines-toast"
            className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-4 text-xs font-semibold text-emerald-900 dark:text-emerald-200 shadow-sm flex items-center justify-between animate-fade-in"
          >
            <span>✓ {toastMessage}</span>
            <button
              onClick={() => setToastMessage(null)}
              className="text-emerald-700 dark:text-emerald-400 font-bold ml-4"
            >
              ×
            </button>
          </div>
        )}

        {/* Database Error */}
        {dbError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
            {dbError}
          </div>
        )}

        {/* Loading Spinner */}
        {isLoading && (
          <div className="flex flex-col items-center justify-center py-20 space-y-3">
            <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-zinc-500 font-medium">Loading vaccination records...</p>
          </div>
        )}

        {/* Empty Children State */}
        {!isLoading && children.length === 0 && (
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-8 text-center max-w-md mx-auto space-y-4">
            <span className="text-4xl">👶</span>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-50">
              No Registered Children
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Register your child to track their official Kenya immunization schedule and receive due date alerts.
            </p>
            <Link
              href="/children/add/"
              className="inline-flex px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
            >
              Add Child
            </Link>
          </div>
        )}

        {/* Child Selection Header (Large Tap Targets) */}
        {!isLoading && children.length > 0 && (
          <div className="space-y-2">
            <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider block">
              {t("vaccine_dashboard.select_child")}
            </span>
            <div className="flex flex-wrap gap-2.5">
              {children.map((c) => {
                const isSelected = c.id === selectedChildId;
                const childAge = formatChildAge(c.date_of_birth, locale);
                return (
                  <button
                    key={c.id}
                    type="button"
                    id={`vaccine-select-child-${c.id}`}
                    onClick={() => handleChildSelect(c)}
                    className={`min-h-[52px] px-4 py-2.5 rounded-2xl border text-left transition flex items-center gap-3 shrink-0 ${
                      isSelected
                        ? "bg-white dark:bg-zinc-800 border-emerald-600 dark:border-emerald-500 shadow-sm ring-2 ring-emerald-600/20"
                        : "bg-white/60 dark:bg-zinc-900/60 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-white"
                    }`}
                  >
                    <span className="text-2xl">{c.sex === "female" ? "👧" : "👦"}</span>
                    <div>
                      <span className="text-xs font-bold block text-zinc-900 dark:text-zinc-50">
                        {c.first_name} {c.last_name}
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {childAge.displayText}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Selected Child Progress Banner */}
        {!isLoading && selectedChild && dashboardGroups && (
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-7 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-extrabold text-zinc-900 dark:text-zinc-50">
                    {selectedChild.first_name}’s Vaccine Record
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                    {dashboardGroups.progressPercent}% Complete
                  </span>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {t("vaccine_dashboard.progress_summary", {
                    done: dashboardGroups.completedDoses,
                    total: dashboardGroups.totalDoses,
                  })}
                </p>
              </div>

              {/* Big Progress Indicator */}
              <div className="w-full sm:w-56 space-y-1.5 self-start sm:self-auto">
                <div className="w-full h-3 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full transition-all duration-500"
                    style={{ width: `${dashboardGroups.progressPercent}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Quick Filter Tabs with Big Tap Targets (min 48px height) */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <button
                type="button"
                id="vaccine-tab-all"
                onClick={() => setActiveTab("all")}
                className={`min-h-[48px] px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                  activeTab === "all"
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-sm"
                    : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200"
                }`}
              >
                <span>📋 All ({dashboardGroups.schedule.length})</span>
              </button>

              <button
                type="button"
                id="vaccine-tab-overdue"
                onClick={() => setActiveTab("overdue")}
                className={`min-h-[48px] px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                  activeTab === "overdue"
                    ? "bg-rose-600 text-white shadow-sm"
                    : "bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300 hover:bg-rose-100"
                }`}
              >
                <span>⚠️ {t("vaccine_dashboard.tab_overdue")} ({dashboardGroups.groups.overdue.length})</span>
              </button>

              <button
                type="button"
                id="vaccine-tab-due-now"
                onClick={() => setActiveTab("due_now")}
                className={`min-h-[48px] px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                  activeTab === "due_now"
                    ? "bg-amber-600 text-white shadow-sm"
                    : "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 hover:bg-amber-100"
                }`}
              >
                <span>🔔 {t("vaccine_dashboard.tab_due_now")} ({dashboardGroups.groups.due_now.length})</span>
              </button>

              <button
                type="button"
                id="vaccine-tab-due-soon"
                onClick={() => setActiveTab("due_soon")}
                className={`min-h-[48px] px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                  activeTab === "due_soon"
                    ? "bg-sky-600 text-white shadow-sm"
                    : "bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-300 hover:bg-sky-100"
                }`}
              >
                <span>⏳ {t("vaccine_dashboard.tab_due_soon")} ({dashboardGroups.groups.due_soon.length})</span>
              </button>

              <button
                type="button"
                id="vaccine-tab-done"
                onClick={() => setActiveTab("done")}
                className={`min-h-[48px] px-4 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                  activeTab === "done"
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 hover:bg-emerald-100"
                }`}
              >
                <span>✓ {t("vaccine_dashboard.tab_done")} ({dashboardGroups.groups.done.length})</span>
              </button>
            </div>
          </div>
        )}

        {/* 1. OVERDUE DOSES SECTION */}
        {!isLoading && selectedChild && dashboardGroups && (activeTab === "all" || activeTab === "overdue") && (
          <div className="space-y-3" id="section-overdue">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                  <span>🚨</span>
                  <span>{t("vaccine_dashboard.tab_overdue")} ({dashboardGroups.groups.overdue.length})</span>
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {t("vaccine_dashboard.overdue_desc")}
                </p>
              </div>
            </div>

            {/* Prompt to see health worker for overdue */}
            {dashboardGroups.groups.overdue.length > 0 && <HealthWorkerPrompt />}

            {dashboardGroups.groups.overdue.length === 0 ? (
              <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 text-center">
                {t("vaccine_dashboard.no_overdue")}
              </div>
            ) : (
              <div className="space-y-3">
                {dashboardGroups.groups.overdue.map((dose) => renderDoseRow(dose, "overdue"))}
              </div>
            )}
          </div>
        )}

        {/* 2. DUE NOW SECTION */}
        {!isLoading && selectedChild && dashboardGroups && (activeTab === "all" || activeTab === "due_now") && (
          <div className="space-y-3" id="section-due-now">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                <span>🔔</span>
                <span>{t("vaccine_dashboard.tab_due_now")} ({dashboardGroups.groups.due_now.length})</span>
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                {t("vaccine_dashboard.due_now_desc")}
              </p>
            </div>

            {dashboardGroups.groups.due_now.length === 0 ? (
              <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 text-center">
                {t("vaccine_dashboard.no_due_now")}
              </div>
            ) : (
              <div className="space-y-3">
                {dashboardGroups.groups.due_now.map((dose) => renderDoseRow(dose, "due_now"))}
              </div>
            )}
          </div>
        )}

        {/* 3. DUE SOON SECTION */}
        {!isLoading && selectedChild && dashboardGroups && (activeTab === "all" || activeTab === "due_soon") && (
          <div className="space-y-3" id="section-due-soon">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400 flex items-center gap-1.5">
                <span>⏳</span>
                <span>{t("vaccine_dashboard.tab_due_soon")} ({dashboardGroups.groups.due_soon.length})</span>
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                {t("vaccine_dashboard.due_soon_desc")}
              </p>
            </div>

            {dashboardGroups.groups.due_soon.length === 0 ? (
              <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 text-center">
                {t("vaccine_dashboard.no_due_soon")}
              </div>
            ) : (
              <div className="space-y-3">
                {dashboardGroups.groups.due_soon.map((dose) => renderDoseRow(dose, "due_soon"))}
              </div>
            )}
          </div>
        )}

        {/* 4. COMPLETED / DONE SECTION */}
        {!isLoading && selectedChild && dashboardGroups && (activeTab === "all" || activeTab === "done") && (
          <div className="space-y-3" id="section-done">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <span>✓</span>
                <span>{t("vaccine_dashboard.tab_done")} ({dashboardGroups.groups.done.length})</span>
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                {t("vaccine_dashboard.done_desc")}
              </p>
            </div>

            {dashboardGroups.groups.done.length === 0 ? (
              <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 text-center">
                {t("vaccine_dashboard.no_done")}
              </div>
            ) : (
              <div className="space-y-3">
                {dashboardGroups.groups.done.map((dose) => renderDoneRow(dose))}
              </div>
            )}
          </div>
        )}

        {/* 5. FUTURE / LATER SECTION (when viewing all or future) */}
        {!isLoading && selectedChild && dashboardGroups && (activeTab === "all" || activeTab === "later") && dashboardGroups.groups.later.length > 0 && (
          <div className="space-y-3" id="section-later">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 flex items-center gap-1.5">
                <span>🗓️</span>
                <span>{t("vaccine_dashboard.tab_later")} ({dashboardGroups.groups.later.length})</span>
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                {t("vaccine_dashboard.later_desc")}
              </p>
            </div>

            <div className="space-y-3">
              {dashboardGroups.groups.later.map((dose) => renderDoseRow(dose, "later"))}
            </div>
          </div>
        )}
      </main>

      {/* Record Vaccine Modal */}
      {selectedChild && repositories && isRecordModalOpen && (
        <RecordVaccineModal
          child={selectedChild}
          repositories={repositories}
          initialDoseCode={modalDoseCode}
          initialDoseNumber={modalDoseNumber}
          isOpen={isRecordModalOpen}
          onClose={() => setIsRecordModalOpen(false)}
          onSuccess={(warnings) => {
            if (warnings && warnings.length > 0) {
              showToast(t("vaccine_dashboard.see_health_worker_title"));
            } else {
              showToast(t("child_detail.save_vaccine_success"));
            }
            loadData();
          }}
        />
      )}

      {/* Undo / Delete Confirmation Dialog */}
      {doseToDelete && (
        <div
          id="delete-dose-dialog-backdrop"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
        >
          <div
            id="delete-dose-dialog"
            className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl space-y-4"
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center text-2xl mx-auto">
              🗑️
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
                {t("vaccine_dashboard.undo_dose_btn")}
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Remove recorded dose for <span className="font-bold">{doseToDelete.name}</span>?
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDoseToDelete(null)}
                disabled={isDeleting}
                className="h-12 rounded-xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                id="confirm-delete-dose-btn"
                onClick={handleConfirmDeleteRecord}
                disabled={isDeleting}
                className="h-12 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm transition flex items-center justify-center gap-1.5"
              >
                {isDeleting ? "Removing..." : "Yes, Remove"}
              </button>
            </div>
          </div>
        </div>
      )}
      <CaregiverNav active="vaccines" />
    </div>
  );

  // Helper: Render active / pending dose row
  function renderDoseRow(item: ScheduleResult, category: "overdue" | "due_now" | "due_soon" | "later") {
    const dose = item.dose;
    const localizedName = isSwahili && dose.name_sw ? dose.name_sw : dose.name;

    let badgeClass = "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
    let badgeText = t("vaccine_status.upcoming");

    if (category === "overdue") {
      badgeClass = "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-900";
      badgeText = t("child_detail.overdue");
    } else if (category === "due_now") {
      badgeClass = "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200 border border-amber-200 dark:border-amber-800";
      badgeText = t("child_detail.due_now");
    } else if (category === "due_soon") {
      badgeClass = "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-sky-800";
      badgeText = t("child_detail.due_soon");
    }

    return (
      <div
        key={dose.code}
        id={`dose-card-${dose.code}`}
        className="p-5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition hover:border-zinc-300 shadow-xs"
      >
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
              {t(`vaccines.${dose.code}`, localizedName)}
            </h4>
            <span className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider ${badgeClass}`}>
              {badgeText}
            </span>
            {item.blocked_by && (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                Waiting for {item.blocked_by}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 flex-wrap">
            <span className="font-semibold text-emerald-800 dark:text-emerald-400">
              📅 Due: {item.recommended_date}
            </span>
            <span>•</span>
            <span>
              {dose.dosage} ({dose.route})
            </span>
            {dose.source_note && (
              <>
                <span>•</span>
                <span className="italic">{dose.source_note}</span>
              </>
            )}
          </div>
          {item.warnings.length > 0 && (
            <div className="pt-2">
              <HealthWorkerPrompt messages={item.warnings} />
            </div>
          )}
        </div>

        {/* Big Tap Target Record Button (min 48px high) */}
        <button
          type="button"
          id={`record-dose-btn-${dose.code}`}
          onClick={() => handleOpenRecordModal(dose.code, dose.dose_number)}
          className="min-h-[48px] px-5 rounded-2xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-900 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition shrink-0 self-start sm:self-auto"
        >
          <span>💉</span>
          <span>{t("vaccine_dashboard.record_dose_btn")}</span>
        </button>
      </div>
    );
  }

  // Helper: Render completed dose row
  function renderDoneRow(item: ScheduleResult) {
    const dose = item.dose;
    const localizedName = isSwahili && dose.name_sw ? dose.name_sw : dose.name;
    const immRecord = immunizations.find((i) => i.vaccine_code === dose.code);

    const warning = immRecord ? getDoseWarningPrompt(dose.code, immRecord.date_administered) : null;

    return (
      <div
        key={dose.code}
        id={`dose-done-card-${dose.code}`}
        className="p-5 rounded-2xl border border-emerald-200/60 dark:border-emerald-900/40 bg-white dark:bg-zinc-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition shadow-xs"
      >
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
              {t(`vaccines.${dose.code}`, localizedName)}
            </h4>
            <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              ✓ Given
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 flex-wrap">
            <span className="font-semibold text-zinc-800 dark:text-zinc-200">
              Administered on: {immRecord?.date_administered || item.date_administered}
            </span>
            {immRecord?.facility_name && (
              <>
                <span>•</span>
                <span>🏥 {immRecord.facility_name}</span>
              </>
            )}
            {immRecord?.batch_number && (
              <>
                <span>•</span>
                <span>Batch: {immRecord.batch_number}</span>
              </>
            )}
          </div>

          {warning && (
            <div className="pt-2">
              <HealthWorkerPrompt messages={[warning.message]} />
            </div>
          )}
        </div>

        {/* Big Tap Target Undo Button */}
        <button
          type="button"
          id={`undo-dose-btn-${dose.code}`}
          onClick={() =>
            setDoseToDelete({
              code: dose.code,
              doseNum: dose.dose_number,
              name: localizedName,
            })
          }
          className="min-h-[48px] px-4 rounded-2xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold flex items-center justify-center gap-1.5 transition shrink-0 self-start sm:self-auto"
        >
          <span>🗑️</span>
          <span>{t("vaccine_dashboard.undo_dose_btn")}</span>
        </button>
      </div>
    );
  }
}

export default function VaccineDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-50 dark:bg-black flex items-center justify-center p-6">
          <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <VaccineDashboardContent />
    </Suspense>
  );
}
