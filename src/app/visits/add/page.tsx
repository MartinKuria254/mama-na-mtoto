"use client";

/**
 * Visit Entry Page — Mama na Mtoto (MOH 216).
 *
 * Route: /visits/add?childId=<id> (Static export with query parameters).
 */

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslation } from "react-i18next";
import "@/i18n";
import { useRepositories } from "@/lib/db/context";
import type { Child } from "@/lib/db/schema";
import { persistLocale } from "@/lib/onboarding/store";
import { setReminderLanguage } from "@/lib/reminders/settings";
import { VisitForm } from "@/components/visits/VisitForm";

function AddVisitContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const childId = searchParams.get("childId") || searchParams.get("id");

  const { t, i18n } = useTranslation();
  const { status, repositories, error: dbError } = useRepositories();

  const [child, setChild] = useState<Child | null>(null);
  const [childrenList, setChildrenList] = useState<Child[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string>(childId || "");
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    async function loadData() {
      if (!repositories) return;
      try {
        setIsLoading(true);
        setErrorMsg(null);

        const list = await repositories.children.findAll();
        setChildrenList(list);

        const targetId = childId || (list.length > 0 ? list[0].id : "");
        setSelectedChildId(targetId);

        if (targetId) {
          const found = await repositories.children.findById(targetId);
          setChild(found);
        }
      } catch (err) {
        console.error("Failed to load child for visit entry:", err);
        setErrorMsg("Failed to load child data");
      } finally {
        setIsLoading(false);
      }
    }

    if (status === "ready" && repositories) {
      loadData();
    } else if (status === "error") {
      setIsLoading(false);
      setErrorMsg(dbError || "Database error");
    }
  }, [status, repositories, dbError, childId]);

  const handleChildSelectChange = async (newId: string) => {
    setSelectedChildId(newId);
    if (!repositories || !newId) {
      setChild(null);
      return;
    }
    const found = await repositories.children.findById(newId);
    setChild(found);
  };

  const handleLanguageToggle = async () => {
    const nextLang = (i18n.language === "sw" ? "en" : "sw") as "en" | "sw";
    await i18n.changeLanguage(nextLang);
    persistLocale(nextLang);
    if (repositories) await setReminderLanguage(repositories.settings, nextLang);
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black font-sans flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href={child ? `/child?id=${child.id}` : "/children"}
              id="visit-add-back-button"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              title={t("common.back")}
            >
              ←
            </Link>
            <div>
              <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-tight">
                Record Clinic Visit
              </h1>
              <p className="text-xs text-emerald-800 dark:text-emerald-400 font-medium">
                MOH 216 Growth Monitoring
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              id="visit-add-lang-toggle"
              onClick={handleLanguageToggle}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              {i18n.language === "sw" ? "English" : "Kiswahili"}
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 md:py-8 space-y-6">
        {/* Child Selector if multiple children exist */}
        {childrenList.length > 1 && (
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
              Select child for this visit:
            </span>
            <select
              id="visit-add-child-select"
              value={selectedChildId}
              onChange={(e) => handleChildSelectChange(e.target.value)}
              className="h-10 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs font-semibold focus:ring-2 focus:ring-emerald-600 focus:outline-none"
            >
              {childrenList.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.first_name} {c.last_name} ({c.date_of_birth})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Loading State */}
        {isLoading && (
          <div
            id="visit-add-loading"
            className="flex flex-col items-center justify-center py-20 space-y-3"
          >
            <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-zinc-500 dark:text-zinc-400 font-medium">
              Loading child record...
            </p>
          </div>
        )}

        {/* Error State */}
        {errorMsg && (
          <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-4 text-xs font-semibold text-rose-800 dark:text-rose-200">
            ⚠️ {errorMsg}
          </div>
        )}

        {/* Empty Children State */}
        {!isLoading && childrenList.length === 0 && (
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-8 text-center max-w-md mx-auto space-y-4">
            <span className="text-4xl">👶</span>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-50">
              No Registered Children
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Please register a child before recording clinic visits and growth checkups.
            </p>
            <Link
              href="/children/add"
              className="inline-flex px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
            >
              Add Child
            </Link>
          </div>
        )}

        {/* Measurement Entry Form */}
        {!isLoading && child && repositories && (
          <VisitForm
            child={child}
            repositories={repositories}
            onSuccess={() => {
              router.push(`/child?id=${child.id}`);
            }}
            onCancel={() => {
              router.push(`/child?id=${child.id}`);
            }}
          />
        )}
      </main>
    </div>
  );
}

export default function AddVisitPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-50 dark:bg-black flex items-center justify-center p-6">
          <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <AddVisitContent />
    </Suspense>
  );
}
