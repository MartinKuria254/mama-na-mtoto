"use client";

/**
 * Child Detail Screen — Mama na Mtoto (MOH 216).
 *
 * Route: /child?id=<childId> (Static export with query-string routing).
 *
 * Displays:
 * 1. Child demographics, age, sex, and regional eligibility
 * 2. Longitudinal growth trend alert (if any) or healthy growth trajectory confirmation
 * 3. Latest growth result (measurements, WHO Z-scores, and classifications)
 * 4. Next vaccines due (overdue, due now, coming soon, or upcoming milestone)
 * 5. Interactive modals to record visits and vaccines directly
 */

import React, { Suspense, useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslation } from "react-i18next";
import "@/i18n";
import { useRepositories } from "@/lib/db/context";
import type { Child, Visit, IndicatorResult, Immunization } from "@/lib/db/schema";
import { persistLocale } from "@/lib/onboarding/store";
import { setReminderLanguage } from "@/lib/reminders/settings";
import {
  getLatestGrowthSummary,
  getGrowthTrendAlert,
  getNextVaccinesSummary,
  type LatestGrowthSummary,
  type TrendAlertResult,
  type NextVaccinesSummary,
} from "@/lib/child/childDetail";
import { ChildHeader } from "@/components/child/ChildHeader";
import { TrendAlertCard } from "@/components/child/TrendAlertCard";
import { LatestGrowthCard } from "@/components/child/LatestGrowthCard";
import { GrowthChart } from "@/components/growth/GrowthChart";
import { NextVaccinesCard } from "@/components/child/NextVaccinesCard";
import { RecordVisitModal } from "@/components/child/RecordVisitModal";
import { RecordVaccineModal } from "@/components/child/RecordVaccineModal";
import { ShareReportModal } from "@/components/child/ShareReportModal";
import { getChecklist } from "@/lib/milestones/engine";
import { localDateString } from "@/lib/db/repositories/milestones";

function ChildDetailContent() {
  const _router = useRouter();
  const searchParams = useSearchParams();
  const childId = searchParams.get("id");

  const { t, i18n } = useTranslation();
  const { status, repositories, error: dbError } = useRepositories();

  const [child, setChild] = useState<Child | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [indicatorResults, setIndicatorResults] = useState<IndicatorResult[]>([]);
  const [immunizations, setImmunizations] = useState<Immunization[]>([]);
  const [milestoneObservations, setMilestoneObservations] = useState<import("@/lib/db/schema").MilestoneObservation[]>([]);
  const [milestoneCheckpoints, setMilestoneCheckpoints] = useState<import("@/lib/db/schema").MilestoneCheckpointFlag[]>([]);

  const [growthSummary, setGrowthSummary] = useState<LatestGrowthSummary | null>(null);
  const [trendAlert, setTrendAlert] = useState<TrendAlertResult>({
    hasAlert: false,
    status: "no_data",
    alerts: [],
  });
  const [vaccinesSummary, setVaccinesSummary] = useState<NextVaccinesSummary | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modal states
  const [isVisitModalOpen, setIsVisitModalOpen] = useState(false);
  const [isVaccineModalOpen, setIsVaccineModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [selectedVaccineCode, setSelectedVaccineCode] = useState<string | null>(null);
  const [selectedVaccineDoseNumber, setSelectedVaccineDoseNumber] = useState<number | null>(null);

  const loadChildData = useCallback(async () => {
    if (!repositories || !childId) return;

    try {
      setIsLoading(true);
      setErrorMessage(null);

      const foundChild = await repositories.children.findById(childId);
      if (!foundChild) {
        setErrorMessage("Child not found");
        setIsLoading(false);
        return;
      }
      setChild(foundChild);

      const [observations, checkpointFlags] = await Promise.all([
        repositories.milestoneObservations.findByChildId(childId),
        repositories.milestoneCheckpoints.findByChildId(childId),
      ]);
      setMilestoneObservations(observations);
      setMilestoneCheckpoints(checkpointFlags);

      const [childVisits, childIndicators] = await Promise.all([
        repositories.visits.findByChildId(childId),
        repositories.indicatorResults.findByChildId(childId),
      ]);

      setVisits(childVisits);
      setIndicatorResults(childIndicators);

      // Compute latest growth result
      const latestGrowth = await getLatestGrowthSummary(
        foundChild,
        childVisits,
        childIndicators
      );
      setGrowthSummary(latestGrowth);

      // Compute longitudinal trend alerts
      const trendResult = getGrowthTrendAlert(
        foundChild,
        childVisits,
        childIndicators
      );
      setTrendAlert(trendResult);

      // Compute KEPI schedule & next vaccines due
      const childImmunizations = await repositories.immunizations.findByChildId(childId);
      setImmunizations(childImmunizations);
      const vaccineResult = getNextVaccinesSummary(
        foundChild,
        childImmunizations
      );
      setVaccinesSummary(vaccineResult);
    } catch (err) {
      console.error("Failed to load child details:", err);
      setErrorMessage("Failed to load child records");
    } finally {
      setIsLoading(false);
    }
  }, [repositories, childId]);

  useEffect(() => {
    if (status === "ready" && repositories) {
      loadChildData();
    } else if (status === "error") {
      setIsLoading(false);
      setErrorMessage(dbError || "Database initialization error");
    }
  }, [status, repositories, dbError, loadChildData]);

  const handleLanguageToggle = async () => {
    const nextLang = (i18n.language === "sw" ? "en" : "sw") as "en" | "sw";
    await i18n.changeLanguage(nextLang);
    persistLocale(nextLang);
    if (repositories) await setReminderLanguage(repositories.settings, nextLang);
  };

  const handleOpenRecordVaccine = (doseCode?: string, doseNumber?: number) => {
    setSelectedVaccineCode(doseCode || null);
    setSelectedVaccineDoseNumber(doseNumber || null);
    setIsVaccineModalOpen(true);
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  if (!childId) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-black p-6 flex flex-col items-center justify-center space-y-4">
        <div className="p-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl text-center max-w-md shadow-sm space-y-4">
          <span className="text-4xl">⚠️</span>
          <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-50">
            No Child ID Provided
          </h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            Please select a child from your child list to view their growth and immunization details.
          </p>
          <Link
            href="/children"
            className="inline-flex px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
          >
            Go to Child List
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black font-sans flex flex-col pb-20">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/children/"
              id="child-detail-back-button"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              title={t("common.back")}
            >
              ←
            </Link>
            <div>
              <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-tight">
                {child ? `${child.first_name} ${child.last_name}` : t("child_detail.title")}
              </h1>
              <p className="text-xs text-emerald-800 dark:text-emerald-400 font-medium">
                MOH 216 • Child Welfare
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              id="child-detail-lang-toggle"
              onClick={handleLanguageToggle}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              {i18n.language === "sw" ? "English" : "Kiswahili"}
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 md:py-8 space-y-6">
        {/* Toast Alert */}
        {toastMessage && (
          <div
            id="child-detail-toast"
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

        {/* Error Alert */}
        {errorMessage && (
          <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-4 text-xs font-semibold text-rose-800 dark:text-rose-200">
            ⚠️ {errorMessage}
          </div>
        )}

        {/* Loading State */}
        {isLoading && (
          <div
            id="child-detail-loading"
            className="flex flex-col items-center justify-center py-20 space-y-3"
          >
            <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-zinc-500 dark:text-zinc-400 font-medium">
              Loading child record...
            </p>
          </div>
        )}

        {/* Child Record Display */}
        {!isLoading && child && (
          <div className="space-y-6 animate-fade-in">
            {/* 1. Demographic & Profile Header */}
            <ChildHeader
              child={child}
              onShareReportClick={() => setIsShareModalOpen(true)}
            />

            {child && (() => {
              const current = getChecklist(child, milestoneObservations, milestoneCheckpoints, localDateString()).current;
              return <Link href={`/development/?id=${encodeURIComponent(child.id)}`} className="block rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 min-h-[72px] hover:border-emerald-600">
                <h2 className="font-semibold text-zinc-900 dark:text-zinc-50">{t("development.title")}</h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-300">{t("development.current_summary", { months: current.months, count: current.yesCount, total: current.total })}</p>
              </Link>;
            })()}

            {/* 2. Longitudinal Growth Trend Alert (if applicable or healthy status) */}
            <TrendAlertCard
              trend={trendAlert}
              onRecordVisitClick={() => setIsVisitModalOpen(true)}
            />

            {/* 3. Latest Growth Result (Measurements & WHO indicators) */}
            <LatestGrowthCard
              child={child}
              growth={growthSummary}
              onRecordVisitClick={() => setIsVisitModalOpen(true)}
            />

            {/* 4. Longitudinal Growth Charts with -3, -2, +2 Reference Lines */}
            <GrowthChart
              child={child}
              visits={visits}
              indicatorResults={indicatorResults}
              onRecordVisitClick={() => setIsVisitModalOpen(true)}
            />

            {/* 5. Next Vaccines Due (KEPI immunization engine) */}
            {vaccinesSummary && (
              <NextVaccinesCard
                child={child}
                summary={vaccinesSummary}
                onRecordDoseClick={(code, doseNum) =>
                  handleOpenRecordVaccine(code, doseNum)
                }
              />
            )}
          </div>
        )}
      </main>

      {/* Record Visit Modal */}
      {child && repositories && isVisitModalOpen && (
        <RecordVisitModal
          child={child}
          repositories={repositories}
          isOpen={isVisitModalOpen}
          onClose={() => setIsVisitModalOpen(false)}
          onSuccess={() => {
            showToast(t("child_detail.save_visit_success"));
            loadChildData();
          }}
        />
      )}

      {/* Record Vaccine Modal */}
      {child && repositories && isVaccineModalOpen && (
        <RecordVaccineModal
          child={child}
          repositories={repositories}
          initialDoseCode={selectedVaccineCode}
          initialDoseNumber={selectedVaccineDoseNumber}
          isOpen={isVaccineModalOpen}
          onClose={() => setIsVaccineModalOpen(false)}
          onSuccess={() => {
            showToast(t("child_detail.save_vaccine_success"));
            loadChildData();
          }}
        />
      )}

      {/* Share Report Modal */}
      {child && (
        <ShareReportModal
          bundle={{
            child,
            visits,
            indicatorResults,
            immunizations,
            milestoneObservations,
            milestoneCheckpoints,
          }}
          isOpen={isShareModalOpen}
          onClose={() => setIsShareModalOpen(false)}
          onSuccess={(msg) => showToast(msg)}
        />
      )}
    </div>
  );
}

export default function ChildDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-50 dark:bg-black flex items-center justify-center p-6">
          <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <ChildDetailContent />
    </Suspense>
  );
}
