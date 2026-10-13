"use client";

/**
 * Settings Page — Mama na Mtoto (MOH 216).
 *
 * Route: /settings.
 *
 * Configures:
 * 1. Language (English / Kiswahili) with instant switching and persistence
 * 2. Notification Privacy: "Show child's name in reminders" toggle with lock-screen explanation
 * 3. Data & Backup: 100% offline JSON health record export, .ics calendar export, and data erase
 */

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import "@/i18n";
import { useRepositories } from "@/lib/db/context";
import { persistLocale, resetOnboarding } from "@/lib/onboarding/store";
import {
  setReminderLanguage,
  setShowChildName as persistShowChildName,
} from "@/lib/reminders/settings";
import { exportChildVaccineCalendar } from "@/lib/export/localDataExport";
import type { Child } from "@/lib/db/schema";
import { CaregiverNav } from "@/components/nav/CaregiverNav";

export default function SettingsPage() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const currentLang = i18n.language === "sw" ? "sw" : "en";

  const { status, repositories, error: dbError } = useRepositories();

  const [children, setChildren] = useState<Child[]>([]);
  const [showChildName, setShowChildName] = useState<boolean>(false);
  const [selectedChildForCalendar, setSelectedChildForCalendar] = useState<string>("");

  // Status & Feedback toasts
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  // Erase confirmation modal
  const [showWipeDialog, setShowWipeDialog] = useState(false);
  const [isWiping, setIsWiping] = useState(false);

  const loadSettingsAndChildren = useCallback(async () => {
    if (!repositories) return;

    try {
      const [childList, showNameSetting, savedLang] = await Promise.all([
        repositories.children.findAll(),
        repositories.settings.get("show_child_name_in_notifications"),
        repositories.settings.get("app_language"),
      ]);

      setChildren(childList);
      setShowChildName(showNameSetting === "true");
      if (savedLang === "en" || savedLang === "sw") {
        persistLocale(savedLang);
        if (i18n.language !== savedLang) {
          void i18n.changeLanguage(savedLang);
        }
      }

      if (childList.length > 0) {
        setSelectedChildForCalendar(childList[0].id);
      }
    } catch (err) {
      console.error("Failed to load settings:", err);
    }
  }, [repositories, i18n]);

  useEffect(() => {
    if (status === "ready" && repositories) {
      loadSettingsAndChildren();
    }
  }, [status, repositories, loadSettingsAndChildren]);

  // Language Change
  const handleSelectLanguage = async (lang: "en" | "sw") => {
    await i18n.changeLanguage(lang);
    persistLocale(lang);
    if (repositories) {
      await setReminderLanguage(repositories.settings, lang);
    }
    setToastMessage(lang === "sw" ? "Lugha imebadilishwa kuwa Kiswahili" : "Language changed to English");
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Toggle Show Name in Notifications
  const handleToggleShowName = async () => {
    if (!repositories) return;
    const nextVal = !showChildName;
    setShowChildName(nextVal);

    try {
      await persistShowChildName(repositories.settings, nextVal);
      setToastMessage(nextVal ? "Child name will appear in reminders" : "Reminders set to generic (privacy mode)");
      setTimeout(() => setToastMessage(null), 3000);
    } catch (err) {
      console.error("Failed to save notification setting:", err);
      // Revert on error
      setShowChildName(!nextVal);
    }
  };

  // Export Calendar (.ics)
  const handleExportCalendar = async () => {
    if (!repositories || !selectedChildForCalendar) return;
    const targetChild = children.find((c) => c.id === selectedChildForCalendar);
    if (!targetChild) return;

    try {
      setIsExporting(true);
      const res = await exportChildVaccineCalendar(targetChild, repositories, showChildName);
      setToastMessage(res.message);
      setTimeout(() => setToastMessage(null), 4000);
    } catch (err) {
      console.error("Calendar export error:", err);
      setToastMessage("Failed to export calendar");
    } finally {
      setIsExporting(false);
    }
  };

  // Confirm Erase All Data
  const handleConfirmWipe = async () => {
    if (!repositories) return;
    try {
      setIsWiping(true);
      await repositories.wipeAll();
      resetOnboarding();

      setShowWipeDialog(false);
      setToastMessage(t("settings_page.wipe_success"));
      setTimeout(() => {
        router.push("/onboarding");
      }, 1000);
    } catch (err) {
      console.error("Failed to wipe data:", err);
    } finally {
      setIsWiping(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black font-sans flex flex-col pb-20">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              id="settings-back-button"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              title={t("common.back")}
            >
              ←
            </Link>
            <div>
              <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-tight">
                {t("settings_page.title")}
              </h1>
              <p className="text-xs text-emerald-800 dark:text-emerald-400 font-medium">
                Mama na Mtoto • Preferences
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 md:py-8 space-y-6">
        {/* Toast Notification */}
        {toastMessage && (
          <div
            id="settings-toast"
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

        {/* 1. LANGUAGE SETTINGS */}
        <section
          id="section-language"
          className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-7 shadow-sm space-y-4"
        >
          <div className="space-y-1">
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
              <span>🌐</span>
              <span>{t("settings_page.language_title")}</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {t("settings_page.language_desc")}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {/* English Card */}
            <button
              type="button"
              id="lang-option-en"
              onClick={() => handleSelectLanguage("en")}
              className={`min-h-[56px] p-4 rounded-2xl border text-left transition flex items-center justify-between ${
                currentLang === "en"
                  ? "bg-emerald-50/60 dark:bg-emerald-950/40 border-emerald-600 dark:border-emerald-500 shadow-xs ring-2 ring-emerald-600/20"
                  : "bg-zinc-50/60 dark:bg-zinc-800/40 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100"
              }`}
            >
              <div>
                <span className="text-sm font-bold block text-zinc-900 dark:text-zinc-50">
                  English
                </span>
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Default Kenya English
                </span>
              </div>
              {currentLang === "en" && (
                <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold">
                  ✓
                </span>
              )}
            </button>

            {/* Kiswahili Card */}
            <button
              type="button"
              id="lang-option-sw"
              onClick={() => handleSelectLanguage("sw")}
              className={`min-h-[56px] p-4 rounded-2xl border text-left transition flex items-center justify-between ${
                currentLang === "sw"
                  ? "bg-emerald-50/60 dark:bg-emerald-950/40 border-emerald-600 dark:border-emerald-500 shadow-xs ring-2 ring-emerald-600/20"
                  : "bg-zinc-50/60 dark:bg-zinc-800/40 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100"
              }`}
            >
              <div>
                <span className="text-sm font-bold block text-zinc-900 dark:text-zinc-50">
                  Kiswahili
                </span>
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Sanifu cha Afrika Mashariki
                </span>
              </div>
              {currentLang === "sw" && (
                <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold">
                  ✓
                </span>
              )}
            </button>
          </div>
        </section>

        {/* 2. SHOW NAME IN NOTIFICATIONS OPTION */}
        <section
          id="section-notification-privacy"
          className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-7 shadow-sm space-y-4"
        >
          <div className="space-y-1">
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
              <span>🔒</span>
              <span>{t("settings_page.privacy_title")}</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {t("settings_page.privacy_desc")}
            </p>
          </div>

          {/* Big Tap Target Toggle Card (min 56px height) */}
          <button
            type="button"
            id="toggle-show-child-name"
            onClick={handleToggleShowName}
            className={`w-full min-h-[56px] p-4 rounded-2xl border text-left transition flex items-start sm:items-center justify-between gap-4 ${
              showChildName
                ? "bg-emerald-50/60 dark:bg-emerald-950/40 border-emerald-600 dark:border-emerald-500 ring-2 ring-emerald-600/20"
                : "bg-zinc-50/60 dark:bg-zinc-800/40 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100"
            }`}
          >
            <div className="space-y-1 max-w-xl">
              <span className="text-sm font-bold text-zinc-900 dark:text-zinc-50 block">
                {t("settings_page.show_name_label")}
              </span>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {showChildName
                  ? t("settings_page.show_name_on")
                  : t("settings_page.show_name_off")}
              </p>
            </div>

            {/* Toggle Switch Visual */}
            <div
              className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
                showChildName ? "bg-emerald-600" : "bg-zinc-300 dark:bg-zinc-700"
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                  showChildName ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </div>
          </button>

          {/* App Lock Link */}
          <div className="pt-2">
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <span className="text-sm font-bold text-zinc-900 dark:text-zinc-50 block">
                  {t("lock.settings_title")}
                </span>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {t("lock.subtitle")}
                </p>
              </div>
              <Link
                href="/settings/lock/"
                id="settings-app-lock-link"
                className="min-h-[44px] px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-bold text-xs flex items-center justify-center transition shrink-0"
              >
                Configure →
              </Link>
            </div>
          </div>
        </section>

        {/* 3. DATA AND BACKUP SECTION */}
        <section
          id="section-backup-data"
          className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-7 shadow-sm space-y-5"
        >
          <div className="space-y-1">
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
              <span>💾</span>
              <span>{t("settings_page.data_title")}</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {t("settings_page.data_desc")}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Full health backup */}
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <span className="text-xs font-bold text-zinc-900 dark:text-zinc-50 block">
                  {t("backup_page.create_title")}
                </span>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  {t("backup_page.plain_warning")}
                </p>
              </div>
              <Link
                href="/settings/backup/"
                id="settings-backup-route"
                className="flex min-h-12 items-center justify-center rounded-xl bg-zinc-900 px-4 text-base font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900"
              >
                {t("backup_page.open")}
              </Link>
            </div>

            {/* Calendar (.ics) Export */}
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <span className="text-xs font-bold text-zinc-900 dark:text-zinc-50 block">
                  Calendar Reminder Export (.ics)
                </span>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  {t("settings_page.export_ics_desc")}
                </p>
              </div>

              <div className="space-y-2">
                {children.length > 1 && (
                  <select
                    id="select-child-calendar"
                    value={selectedChildForCalendar}
                    onChange={(e) => setSelectedChildForCalendar(e.target.value)}
                    className="w-full min-h-12 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-base font-semibold focus:outline-none"
                  >
                    {children.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.first_name} {c.last_name}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  id="btn-export-calendar-ics"
                  onClick={handleExportCalendar}
                  disabled={isExporting || children.length === 0}
                  className="w-full min-h-[48px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold flex items-center justify-center gap-2 transition"
                >
                  <span>{isExporting ? "Exporting..." : t("settings_page.export_ics_btn")}</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 4. DANGER ZONE: DATA ERASE */}
        <section
          id="section-danger-zone"
          className="bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-900/60 rounded-3xl p-6 sm:p-7 shadow-sm space-y-4"
        >
          <div className="space-y-1">
            <h2 className="text-base font-bold text-rose-700 dark:text-rose-400 flex items-center gap-2">
              <span>⚠️</span>
              <span>{t("settings_page.danger_title")}</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {t("settings_page.danger_desc")}
            </p>
          </div>

          <div className="pt-1">
            <button
              type="button"
              id="btn-open-wipe-dialog"
              onClick={() => setShowWipeDialog(true)}
              className="min-h-[48px] px-5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition"
            >
              <span>{t("settings_page.wipe_btn")}</span>
            </button>
          </div>
        </section>
      </main>

      {/* Erase All Data Confirmation Modal */}
      {showWipeDialog && (
        <div
          id="wipe-dialog-backdrop"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
        >
          <div
            id="wipe-dialog"
            className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl space-y-4"
          >
            <div className="w-14 h-14 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 flex items-center justify-center text-3xl mx-auto">
              🚨
            </div>
            <div className="text-center space-y-1.5">
              <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-50">
                {t("settings_page.wipe_confirm_title")}
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {t("settings_page.wipe_confirm_body")}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3">
              <button
                type="button"
                onClick={() => setShowWipeDialog(false)}
                disabled={isWiping}
                className="min-h-[48px] rounded-xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                id="btn-confirm-wipe-all"
                onClick={handleConfirmWipe}
                disabled={isWiping}
                className="min-h-[48px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm transition flex items-center justify-center gap-1.5"
              >
                {isWiping ? "Erasing..." : t("settings_page.wipe_confirm_btn")}
              </button>
            </div>
          </div>
        </div>
      )}
      <CaregiverNav active="settings" />
    </div>
  );
}
