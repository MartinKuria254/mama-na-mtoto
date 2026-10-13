"use client";

/**
 * Home Page / Dashboard — Mama na Mtoto
 *
 * Kenya Mother and Child Health Handbook (MOH 216).
 * On first launch redirects to /onboarding.
 * On subsequent launches restores persisted locale and displays caregiver dashboard.
 */

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import "@/i18n";
import {
  isOnboardingComplete,
  getPersistedLocale,
  persistLocale,
} from "@/lib/onboarding/store";
import { useRepositories } from "@/lib/db/context";
import type { Child } from "@/lib/db/schema";
import { ChildCard } from "@/components/children/ChildCard";
import { DeleteChildDialog } from "@/components/children/DeleteChildDialog";
import { CaregiverNav } from "@/components/nav/CaregiverNav";
import { setReminderLanguage } from "@/lib/reminders/settings";
import { BackupReminderBanner } from "@/components/reminders/BackupReminderBanner";

const DEV_TOOLS_ENABLED = process.env.NEXT_PUBLIC_ENABLE_DEV_TOOLS === "true";

export default function Home() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { status, repositories } = useRepositories();

  const [children, setChildren] = useState<Child[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [childToDelete, setChildToDelete] = useState<Child | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    // Redirect first-time users to the onboarding flow
    if (!isOnboardingComplete()) {
      router.replace("/onboarding");
      return;
    }

    // Restore persisted locale preference on every launch
    const savedLocale = getPersistedLocale();
    if (savedLocale && savedLocale !== i18n.language) {
      i18n.changeLanguage(savedLocale);
    }
  }, [i18n, router]);

  const loadChildren = useCallback(async () => {
    if (!repositories) return;
    try {
      setIsLoading(true);
      const list = await repositories.children.findAll();
      setChildren(list);
    } catch (err) {
      console.error("Failed to load children:", err);
    } finally {
      setIsLoading(false);
    }
  }, [repositories]);

  useEffect(() => {
    if (status === "ready" && repositories) {
      loadChildren();
    } else if (status === "error") {
      setIsLoading(false);
    }
  }, [status, repositories, loadChildren]);

  const handleLanguageToggle = async () => {
    const nextLang = (i18n.language === "sw" ? "en" : "sw") as "en" | "sw";
    await i18n.changeLanguage(nextLang);
    persistLocale(nextLang);
    if (repositories) await setReminderLanguage(repositories.settings, nextLang);
  };

  const handleConfirmDelete = async () => {
    if (!repositories || !childToDelete) return;
    try {
      setIsDeleting(true);
      await repositories.children.delete(childToDelete.id);
      setChildToDelete(null);
      await loadChildren();
    } catch (err) {
      console.error("Failed to delete child:", err);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black font-sans flex flex-col pb-20">
      {/* App Top Header */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-800 text-white flex items-center justify-center font-bold text-lg shadow-sm">
              M
            </div>
            <div>
              <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-tight">
                Mama na Mtoto
              </h1>
              <p className="text-[11px] text-emerald-800 dark:text-emerald-400 font-semibold tracking-wide">
                MOH 216 • Kenya Child Health
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              id="home-lang-toggle"
              onClick={handleLanguageToggle}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              {i18n.language === "sw" ? "English" : "Kiswahili"}
            </button>

            <Link
              href="/children/add/"
              id="home-quick-add-child"
              className="min-h-11 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 shadow-sm shadow-emerald-900/20 transition-all"
            >
              <span>+</span>
              <span>{t("children.add_child")}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 md:py-8 space-y-8">
        <BackupReminderBanner />
        {/* Hero Section */}
        <div className="rounded-3xl bg-gradient-to-br from-emerald-900 via-teal-900 to-zinc-950 p-6 md:p-8 text-white shadow-xl relative overflow-hidden">
          <div className="absolute right-0 top-0 bottom-0 w-1/3 opacity-10 bg-[radial-gradient(circle,_var(--tw-gradient-stops))] from-white to-transparent pointer-events-none" />
          <div className="max-w-xl space-y-2 relative z-10">
            <span className="inline-block px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-200 text-xs font-semibold tracking-wide border border-emerald-500/30">
              100% Offline & Private
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {t("app.name")}
            </h2>
            <p className="text-sm sm:text-base text-emerald-100/90 leading-relaxed">
              {t("app.tagline")}
            </p>
          </div>
        </div>

        {/* Children Management Section */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
                {t("children.title")}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {t("children.subtitle")}
              </p>
            </div>

            {children.length > 0 && (
              <Link
                href="/children/"
                id="home-view-all-children"
                className="text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                View all ({children.length}) →
              </Link>
            )}
          </div>

          {/* Loading Indicator */}
          {isLoading && (
            <div className="flex flex-col items-center justify-center py-16 space-y-3">
              <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
                Loading records...
              </p>
            </div>
          )}

          {/* Empty State */}
          {!isLoading && children.length === 0 && (
            <div
              id="home-empty-children"
              className="bg-white dark:bg-zinc-900 rounded-3xl border border-dashed border-emerald-600/30 dark:border-zinc-800 p-8 text-center space-y-4 shadow-sm"
            >
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-3xl mx-auto">
                👶
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50">
                  {t("children.no_children_title")}
                </h3>
                <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                  {t("children.no_children_desc")}
                </p>
              </div>
              <div>
                <Link
                  href="/children/add/"
                  id="home-empty-add-child-btn"
                  className="inline-flex items-center gap-2 px-6 min-h-12 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm shadow-md shadow-emerald-900/20 transition-all"
                >
                  <span>+</span>
                  <span>{t("children.add_first_child")}</span>
                </Link>
              </div>
            </div>
          )}

          {/* Children Grid */}
          {!isLoading && children.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {children.map((child) => (
                <ChildCard
                  key={child.id}
                  child={child}
                  onEdit={(c) => router.push(`/children/edit?id=${c.id}`)}
                  onDelete={(c) => setChildToDelete(c)}
                />
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Link
            href="/vaccines/"
            id="home-vaccines-card"
            className="min-h-20 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-zinc-900 p-4 flex flex-col justify-center gap-1 shadow-sm"
          >
            <span className="text-2xl" aria-hidden>
              💉
            </span>
            <span className="text-base font-bold text-zinc-900 dark:text-zinc-50">
              {t("nav.immunizations")}
            </span>
            <span className="text-xs text-zinc-500">{t("vaccine_dashboard.subtitle")}</span>
          </Link>
          <Link
            href="/growth/"
            id="home-growth-card"
            className="min-h-20 rounded-2xl border border-sky-200 dark:border-sky-800 bg-white dark:bg-zinc-900 p-4 flex flex-col justify-center gap-1 shadow-sm"
          >
            <span className="text-2xl" aria-hidden>
              📈
            </span>
            <span className="text-base font-bold text-zinc-900 dark:text-zinc-50">{t("nav.growth")}</span>
            <span className="text-xs text-zinc-500">{t("home.growth_card_desc")}</span>
          </Link>
          <Link
            href="/settings/reminders/"
            id="home-reminders-card"
            className="min-h-20 rounded-2xl border border-amber-200 dark:border-amber-800 bg-white dark:bg-zinc-900 p-4 flex flex-col justify-center gap-1 shadow-sm"
          >
            <span className="text-2xl" aria-hidden>
              🔔
            </span>
            <span className="text-base font-bold text-zinc-900 dark:text-zinc-50">
              {t("reminders_page.title")}
            </span>
            <span className="text-xs text-zinc-500">{t("reminders_page.subtitle")}</span>
          </Link>
          <Link
            href="/settings/"
            id="home-settings-card"
            className="min-h-20 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex flex-col justify-center gap-1 shadow-sm"
          >
            <span className="text-2xl" aria-hidden>
              ⚙️
            </span>
            <span className="text-base font-bold text-zinc-900 dark:text-zinc-50">{t("nav.settings")}</span>
            <span className="text-xs text-zinc-500">{t("settings_page.subtitle")}</span>
          </Link>
        </div>

        {DEV_TOOLS_ENABLED && (
          <div className="pt-8 border-t border-zinc-200 dark:border-zinc-800 space-y-3 pb-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Developer Testing Tools
            </h4>
            <div className="flex flex-wrap gap-2.5">
              <Link
                href="/dev/"
                className="min-h-11 px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold"
              >
                Developer Tools Hub
              </Link>
              <Link
                href="/dev/growth/"
                className="min-h-11 px-4 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-semibold"
              >
                WHO Growth Calculator
              </Link>
              <Link
                href="/dev/vaccines/"
                className="min-h-11 px-4 py-2 rounded-xl bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-300 text-xs font-semibold"
              >
                KEPI Vaccine Engine
              </Link>
              <Link
                href="/dev/database/"
                className="min-h-11 px-4 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 text-xs font-semibold"
              >
                Database Inspector
              </Link>
            </div>
          </div>
        )}
      </main>
      <CaregiverNav active="home" />

      {/* Delete Confirmation Dialog */}
      <DeleteChildDialog
        child={childToDelete}
        isOpen={Boolean(childToDelete)}
        onConfirm={handleConfirmDelete}
        onClose={() => setChildToDelete(null)}
        isDeleting={isDeleting}
      />
    </div>
  );
}
