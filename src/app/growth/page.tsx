"use client";

/**
 * Growth Charts Page — Mama na Mtoto (MOH 216).
 *
 * Route: /growth?childId=<id> (Static export with query parameters).
 */

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import "@/i18n";
import { useRepositories } from "@/lib/db/context";
import type { Child, Visit, IndicatorResult } from "@/lib/db/schema";
import { persistLocale } from "@/lib/onboarding/store";
import { setReminderLanguage } from "@/lib/reminders/settings";
import { GrowthChart } from "@/components/growth/GrowthChart";
import { CaregiverNav } from "@/components/nav/CaregiverNav";

function GrowthChartsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const childId = searchParams.get("childId") || searchParams.get("id");

  const { t, i18n } = useTranslation();
  const { status, repositories, error: dbError } = useRepositories();

  const [childrenList, setChildrenList] = useState<Child[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string>(childId || "");
  const [child, setChild] = useState<Child | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [indicatorResults, setIndicatorResults] = useState<IndicatorResult[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      if (!repositories) return;
      try {
        setIsLoading(true);

        const list = await repositories.children.findAll();
        setChildrenList(list);

        const targetId = childId || (list.length > 0 ? list[0].id : "");
        setSelectedChildId(targetId);

        if (targetId) {
          const found = await repositories.children.findById(targetId);
          setChild(found);

          const [childVisits, childIndicators] = await Promise.all([
            repositories.visits.findByChildId(targetId),
            repositories.indicatorResults.findByChildId(targetId),
          ]);

          setVisits(childVisits);
          setIndicatorResults(childIndicators);
        }
      } catch (err) {
        console.error("Failed to load growth chart data:", err);
      } finally {
        setIsLoading(false);
      }
    }

    if (status === "ready" && repositories) {
      loadData();
    } else if (status === "error") {
      setIsLoading(false);
    }
  }, [status, repositories, childId]);

  const handleChildChange = async (newId: string) => {
    setSelectedChildId(newId);
    if (!repositories || !newId) return;

    try {
      setIsLoading(true);
      const found = await repositories.children.findById(newId);
      setChild(found);

      const [childVisits, childIndicators] = await Promise.all([
        repositories.visits.findByChildId(newId),
        repositories.indicatorResults.findByChildId(newId),
      ]);

      setVisits(childVisits);
      setIndicatorResults(childIndicators);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLanguageToggle = async () => {
    const nextLang = (i18n.language === "sw" ? "en" : "sw") as "en" | "sw";
    await i18n.changeLanguage(nextLang);
    persistLocale(nextLang);
    if (repositories) await setReminderLanguage(repositories.settings, nextLang);
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black font-sans flex flex-col pb-20">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href={child ? `/child?id=${child.id}` : "/children"}
              id="growth-back-button"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              title={t("common.back")}
            >
              ←
            </Link>
            <div>
              <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-tight">
                {t("nav.growth")}
              </h1>
              <p className="text-xs text-emerald-800 dark:text-emerald-400 font-medium">
                WHO Z-Score Curves • MOH 216
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              id="growth-lang-toggle"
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
        {dbError && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
            {dbError}
          </div>
        )}

        {/* Child Selector */}
        {childrenList.length > 1 && (
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
              Child growth chart:
            </span>
            <select
              id="growth-child-select"
              value={selectedChildId}
              onChange={(e) => handleChildChange(e.target.value)}
              className="h-10 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs font-semibold focus:ring-2 focus:ring-emerald-600 focus:outline-none"
            >
              {childrenList.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.first_name} {c.last_name}
                </option>
              ))}
            </select>
          </div>
        )}

        {isLoading && (
          <div className="flex flex-col items-center justify-center py-20 space-y-3">
            <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-zinc-500 font-medium">Loading growth records...</p>
          </div>
        )}

        {!isLoading && childrenList.length === 0 && (
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-8 text-center max-w-md mx-auto space-y-4">
            <span className="text-4xl">👶</span>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-50">
              No Registered Children
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Add a child to begin tracking their growth trajectory curves.
            </p>
            <Link
              href="/children/add"
              className="inline-flex px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold"
            >
              Add Child
            </Link>
          </div>
        )}

        {!isLoading && child && (
          <GrowthChart
            child={child}
            visits={visits}
            indicatorResults={indicatorResults}
            onRecordVisitClick={() => {
              router.push(`/visits/add?childId=${child.id}`);
            }}
          />
        )}
      </main>
      <CaregiverNav active="growth" />
    </div>
  );
}

export default function GrowthPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-50 dark:bg-black flex items-center justify-center p-6">
          <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <GrowthChartsContent />
    </Suspense>
  );
}
