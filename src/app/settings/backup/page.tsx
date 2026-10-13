"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import "@/i18n";
import { useRepositories } from "@/lib/db/context";
import {
  BACKUP_MAX_BYTES,
  BACKUP_MIN_PASSWORD_LENGTH,
  BackupError,
  backupNeedsPassword,
  cleanupBackupTempFiles,
  createAndShareBackup,
  prepareBackupRestore,
} from "@/lib/export/backup";
import type { ImportSnapshot } from "@/lib/db/repositories";
import { getLastBackupAt } from "@/lib/export/backupPrompt";
import { CaregiverNav } from "@/components/nav/CaregiverNav";

const FILE_ACCEPT = ".json,application/json";

type PreparedRestore = Awaited<ReturnType<typeof prepareBackupRestore>>;

function backupErrorText(error: unknown): string {
  if (error instanceof BackupError) return error.message;
  return "The backup could not be processed. Existing records were not changed.";
}

export default function BackupSettingsPage() {
  const { t, i18n } = useTranslation();
  const { status: databaseStatus, repositories } = useRepositories();
  const fileInput = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<"create" | "restore">("create");
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);

  // Create state
  const [protectWithPassword, setProtectWithPassword] = useState(false);
  const [backupPassword, setBackupPassword] = useState("");
  const [backupPasswordConfirm, setBackupPasswordConfirm] = useState("");
  const [showBackupPassword, setShowBackupPassword] = useState(false);

  // Restore state
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [selectedFileSize, setSelectedFileSize] = useState<number | null>(null);
  const [restorePassword, setRestorePassword] = useState("");
  const [showRestorePassword, setShowRestorePassword] = useState(false);
  const [restoreText, setRestoreText] = useState<string | null>(null);
  const [restoreNeedsPassword, setRestoreNeedsPassword] = useState(false);
  const [prepared, setPrepared] = useState<PreparedRestore | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);

  // Global action state
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (databaseStatus !== "ready" || !repositories) return;
    void getLastBackupAt(repositories.settings).then(setLastBackupAt).catch(() => {});
    void cleanupBackupTempFiles();
  }, [databaseStatus, repositories]);

  const formatDisplayDate = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString(i18n.language === "sw" ? "sw-KE" : "en-KE", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return isoString;
    }
  };

  const handleCreateBackup = async () => {
    if (!repositories) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    if (protectWithPassword) {
      if (backupPassword.length < BACKUP_MIN_PASSWORD_LENGTH) {
        setErrorMessage(t("backup_page.password_minimum"));
        return;
      }
      if (backupPassword !== backupPasswordConfirm) {
        setErrorMessage(t("backup_page.password_mismatch"));
        return;
      }
    }

    setBusy(true);
    try {
      const result = await createAndShareBackup(
        repositories,
        protectWithPassword ? backupPassword : undefined
      );
      const nowIso = new Date().toISOString();
      setLastBackupAt(nowIso);
      setSuccessMessage(`${t("backup_page.backup_success")} (${(result.bytes / 1024).toFixed(1)} KB)`);
    } catch (error) {
      setErrorMessage(backupErrorText(error));
    } finally {
      setBackupPassword("");
      setBackupPasswordConfirm("");
      setBusy(false);
    }
  };

  const handleChooseFile = async (file?: File) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setPrepared(null);
    setRestoreText(null);
    setRestorePassword("");
    setSelectedFileName(null);
    setSelectedFileSize(null);

    if (!file) return;

    setSelectedFileName(file.name);
    setSelectedFileSize(file.size);

    if (file.size > BACKUP_MAX_BYTES) {
      setErrorMessage(t("backup_page.file_too_large"));
      return;
    }

    try {
      const text = await file.text();
      setRestoreText(text);
      setRestoreNeedsPassword(backupNeedsPassword(text));
    } catch {
      setErrorMessage(t("backup_page.file_read_error"));
    }
  };

  const handlePrepareRestore = async () => {
    if (!restoreText) return;
    setBusy(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const result = await prepareBackupRestore(
        restoreText,
        restoreNeedsPassword ? restorePassword : undefined
      );
      setPrepared(result);
      setConfirmReplace(false);
    } catch (error) {
      setPrepared(null);
      setErrorMessage(backupErrorText(error));
    } finally {
      setRestorePassword("");
      setBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!repositories || !prepared || !confirmReplace) return;
    setBusy(true);
    setErrorMessage(null);

    try {
      await repositories.importSnapshot(prepared.snapshot as ImportSnapshot);
      setPrepared(null);
      setRestoreText(null);
      setSelectedFileName(null);
      setSelectedFileSize(null);
      setConfirmReplace(false);
      setSuccessMessage(t("backup_page.success"));
    } catch {
      setErrorMessage(t("backup_page.restore_failed"));
    } finally {
      setBusy(false);
    }
  };

  const resetRestoreSelection = () => {
    setPrepared(null);
    setRestoreText(null);
    setSelectedFileName(null);
    setSelectedFileSize(null);
    setRestorePassword("");
    setConfirmReplace(false);
    if (fileInput.current) fileInput.current.value = "";
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black font-sans flex flex-col pb-24 text-zinc-950 dark:text-zinc-50">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/settings/"
              id="backup-back-button"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              aria-label={t("common.back")}
            >
              ←
            </Link>
            <div>
              <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-tight">
                {t("backup_page.title")}
              </h1>
              <p className="text-xs text-emerald-800 dark:text-emerald-400 font-medium">
                {t("backup_page.subtitle")}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Offline & Privacy Banner */}
        <div className="p-4 rounded-3xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 shadow-xs flex items-start gap-3.5">
          <span className="text-2xl shrink-0 mt-0.5">🛡️</span>
          <div className="space-y-0.5">
            <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200 block">
              {t("backup_page.offline_badge")}
            </span>
            <p className="text-xs text-emerald-800/90 dark:text-emerald-300/90 leading-relaxed">
              {t("backup_page.offline_desc")}
            </p>
          </div>
        </div>

        {/* Global Toast / Feedback Messages */}
        {errorMessage && (
          <div
            id="backup-error-banner"
            role="alert"
            className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs font-semibold shadow-xs flex items-center justify-between"
          >
            <div className="flex items-center gap-2">
              <span className="text-base">⚠️</span>
              <span>{errorMessage}</span>
            </div>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-rose-600 dark:text-rose-400 font-bold px-2 py-1 text-sm"
              aria-label="Dismiss error"
            >
              ×
            </button>
          </div>
        )}

        {successMessage && (
          <div
            id="backup-success-banner"
            role="status"
            className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs font-semibold shadow-xs flex items-center justify-between"
          >
            <div className="flex items-center gap-2">
              <span className="text-base">✓</span>
              <span>{successMessage}</span>
            </div>
            <button
              onClick={() => setSuccessMessage(null)}
              className="text-emerald-700 dark:text-emerald-400 font-bold px-2 py-1 text-sm"
              aria-label="Dismiss success"
            >
              ×
            </button>
          </div>
        )}

        {/* Database Status Handling */}
        {databaseStatus === "loading" && (
          <div className="text-center py-8 text-zinc-500 dark:text-zinc-400 text-sm">
            {t("backup_page.loading")}
          </div>
        )}

        {databaseStatus === "error" && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold">
            {t("backup_page.database_error")}
          </div>
        )}

        {databaseStatus === "ready" && repositories && (
          <>
            {/* Backup Status Card */}
            <section
              aria-labelledby="backup-status-heading"
              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 sm:p-6 shadow-sm"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <h2
                    id="backup-status-heading"
                    className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                  >
                    {t("backup_page.status_title")}
                  </h2>
                  <div className="flex items-center gap-2">
                    {lastBackupAt ? (
                      <>
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-4 ring-emerald-100 dark:ring-emerald-950" />
                        <span className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                          {t("backup_page.last_backup")}: {formatDisplayDate(lastBackupAt)}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500 ring-4 ring-amber-100 dark:ring-amber-950" />
                        <span className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                          {t("backup_page.never")}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {!lastBackupAt && (
                  <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl p-2.5 sm:max-w-xs leading-relaxed">
                    💡 {t("backup_page.never_tip")}
                  </p>
                )}
              </div>
            </section>

            {/* Segmented Control / Tabs */}
            <div className="grid grid-cols-2 p-1.5 rounded-2xl bg-zinc-200/80 dark:bg-zinc-800/80 gap-1.5">
              <button
                type="button"
                id="tab-create-backup"
                onClick={() => {
                  setActiveTab("create");
                  setErrorMessage(null);
                }}
                className={`min-h-[48px] rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all ${
                  activeTab === "create"
                    ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-sm"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                }`}
              >
                <span>💾</span>
                <span>{t("backup_page.tab_create")}</span>
              </button>

              <button
                type="button"
                id="tab-restore-backup"
                onClick={() => {
                  setActiveTab("restore");
                  setErrorMessage(null);
                }}
                className={`min-h-[48px] rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all ${
                  activeTab === "restore"
                    ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-50 shadow-sm"
                    : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                }`}
              >
                <span>📥</span>
                <span>{t("backup_page.tab_restore")}</span>
              </button>
            </div>

            {/* TAB 1: CREATE BACKUP */}
            {activeTab === "create" && (
              <section
                id="panel-create-backup"
                aria-labelledby="backup-create-heading"
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-7 shadow-sm space-y-6"
              >
                <div className="space-y-1">
                  <h2
                    id="backup-create-heading"
                    className="text-base font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2"
                  >
                    <span>💾</span>
                    <span>{t("backup_page.create_title")}</span>
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {t("backup_page.create_desc")}
                  </p>
                </div>

                {/* 3-Step Clear Instructions Box */}
                <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-2">
                  <span className="text-xs font-bold text-zinc-900 dark:text-zinc-50 block">
                    {t("backup_page.how_it_works_title")}
                  </span>
                  <ul className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                    <li className="flex items-start gap-2">
                      <span className="text-emerald-700 dark:text-emerald-400 font-bold shrink-0">1.</span>
                      <span>{t("backup_page.step_1")}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-emerald-700 dark:text-emerald-400 font-bold shrink-0">2.</span>
                      <span>{t("backup_page.step_2")}</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-emerald-700 dark:text-emerald-400 font-bold shrink-0">3.</span>
                      <span>{t("backup_page.step_3")}</span>
                    </li>
                  </ul>
                </div>

                {/* Password Protection Option */}
                <div className="space-y-4 pt-1">
                  <button
                    type="button"
                    id="toggle-protect-password"
                    onClick={() => setProtectWithPassword(!protectWithPassword)}
                    className={`w-full min-h-[56px] p-4 rounded-2xl border text-left transition flex items-center justify-between gap-4 ${
                      protectWithPassword
                        ? "bg-emerald-50/60 dark:bg-emerald-950/40 border-emerald-600 dark:border-emerald-500 ring-2 ring-emerald-600/20"
                        : "bg-zinc-50/60 dark:bg-zinc-800/40 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                          {t("backup_page.protect_toggle")}
                        </span>
                        <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200">
                          {t("backup_page.protect_recommended")}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                        {protectWithPassword
                          ? t("backup_page.password_no_recovery")
                          : t("backup_page.plain_warning")}
                      </p>
                    </div>

                    {/* Checkbox or switch visual */}
                    <div
                      className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
                        protectWithPassword ? "bg-emerald-600" : "bg-zinc-300 dark:bg-zinc-700"
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                          protectWithPassword ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </div>
                  </button>

                  {/* Password Entry Inputs */}
                  {protectWithPassword && (
                    <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-4 animate-fade-in">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-zinc-800 dark:text-zinc-200 block">
                          {t("backup_page.password")}
                        </label>
                        <div className="relative">
                          <input
                            type={showBackupPassword ? "text" : "password"}
                            autoComplete="new-password"
                            placeholder={t("backup_page.password_placeholder")}
                            value={backupPassword}
                            onChange={(event) => setBackupPassword(event.target.value)}
                            className="min-h-[48px] w-full rounded-xl border border-zinc-300 bg-white px-3.5 pr-12 text-sm text-zinc-900 placeholder-zinc-400 focus:border-emerald-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
                          />
                          <button
                            type="button"
                            onClick={() => setShowBackupPassword(!showBackupPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 py-1 px-1.5"
                          >
                            {showBackupPassword ? "🙈" : "👁️"}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-zinc-800 dark:text-zinc-200 block">
                          {t("backup_page.confirm_password")}
                        </label>
                        <input
                          type={showBackupPassword ? "text" : "password"}
                          autoComplete="new-password"
                          placeholder={t("backup_page.confirm_password_placeholder")}
                          value={backupPasswordConfirm}
                          onChange={(event) => setBackupPasswordConfirm(event.target.value)}
                          className="min-h-[48px] w-full rounded-xl border border-zinc-300 bg-white px-3.5 text-sm text-zinc-900 placeholder-zinc-400 focus:border-emerald-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
                        />
                      </div>

                      {/* Password validation indicators */}
                      {backupPassword.length > 0 && backupPassword.length < BACKUP_MIN_PASSWORD_LENGTH && (
                        <p className="text-xs text-amber-700 dark:text-amber-400">
                          ℹ️ {t("backup_page.password_minimum")}
                        </p>
                      )}
                      {backupPasswordConfirm.length > 0 && backupPassword !== backupPasswordConfirm && (
                        <p className="text-xs text-rose-600 dark:text-rose-400">
                          ⚠️ {t("backup_page.password_mismatch")}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Primary Action Button */}
                <button
                  type="button"
                  id="btn-create-backup"
                  disabled={busy}
                  onClick={() => void handleCreateBackup()}
                  className="w-full min-h-[56px] rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.99] transition px-6 text-base font-bold text-white shadow-sm flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {busy ? (
                    <>
                      <span className="inline-block animate-spin">⏳</span>
                      <span>{t("backup_page.working")}</span>
                    </>
                  ) : (
                    <>
                      <span>📤</span>
                      <span>{t("backup_page.create_button")}</span>
                    </>
                  )}
                </button>
              </section>
            )}

            {/* TAB 2: RESTORE BACKUP */}
            {activeTab === "restore" && (
              <section
                id="panel-restore-backup"
                aria-labelledby="backup-restore-heading"
                className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-7 shadow-sm space-y-6"
              >
                <div className="space-y-1">
                  <h2
                    id="backup-restore-heading"
                    className="text-base font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2"
                  >
                    <span>📥</span>
                    <span>{t("backup_page.restore_title")}</span>
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {t("backup_page.restore_desc")}
                  </p>
                </div>

                {/* File Picker Card */}
                <div className="space-y-3">
                  <input
                    ref={fileInput}
                    type="file"
                    accept={FILE_ACCEPT}
                    onChange={(event) => void handleChooseFile(event.target.files?.[0])}
                    className="hidden"
                    id="backup-file-input"
                  />

                  {!selectedFileName ? (
                    <button
                      type="button"
                      id="btn-select-file"
                      onClick={() => {
                        void import("@/lib/lock/service").then(({ withLockSuspended }) => {
                          void withLockSuspended(() => fileInput.current?.click());
                        });
                      }}
                      className="w-full min-h-[80px] rounded-2xl border-2 border-dashed border-zinc-300 dark:border-zinc-700 hover:border-emerald-600 dark:hover:border-emerald-500 bg-zinc-50/50 dark:bg-zinc-800/30 flex flex-col items-center justify-center p-4 transition gap-1 group"
                    >
                      <span className="text-2xl group-hover:scale-110 transition-transform">📂</span>
                      <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                        {t("backup_page.choose_file")}
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {t("backup_page.restore_instructions")}
                      </span>
                    </button>
                  ) : (
                    <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 overflow-hidden">
                        <span className="text-2xl shrink-0">📄</span>
                        <div className="overflow-hidden">
                          <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 block truncate">
                            {selectedFileName}
                          </span>
                          {selectedFileSize !== null && (
                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {(selectedFileSize / 1024).toFixed(1)} KB
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={resetRestoreSelection}
                        className="text-xs font-bold text-zinc-600 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 px-3 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:border-rose-300 shrink-0"
                      >
                        {t("backup_page.change_file")}
                      </button>
                    </div>
                  )}

                  {/* Password Prompt if Protected */}
                  {restoreNeedsPassword && (
                    <div className="space-y-1.5 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80">
                      <label className="text-xs font-bold text-amber-900 dark:text-amber-200 block">
                        🔒 {t("backup_page.restore_password")}
                      </label>
                      <div className="relative">
                        <input
                          type={showRestorePassword ? "text" : "password"}
                          autoComplete="current-password"
                          placeholder={t("backup_page.restore_password_placeholder")}
                          value={restorePassword}
                          onChange={(event) => setRestorePassword(event.target.value)}
                          className="min-h-[48px] w-full rounded-xl border border-zinc-300 bg-white px-3.5 pr-12 text-sm text-zinc-900 placeholder-zinc-400 focus:border-emerald-600 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRestorePassword(!showRestorePassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 py-1 px-1.5"
                        >
                          {showRestorePassword ? "🙈" : "👁️"}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Prepare/Inspect Button */}
                  {restoreText && !prepared && (
                    <button
                      type="button"
                      id="btn-inspect-backup"
                      disabled={busy}
                      onClick={() => void handlePrepareRestore()}
                      className="w-full min-h-[52px] rounded-2xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition disabled:opacity-50"
                    >
                      {busy ? (
                        <>
                          <span className="inline-block animate-spin">⏳</span>
                          <span>{t("backup_page.working")}</span>
                        </>
                      ) : (
                        <>
                          <span>🔍</span>
                          <span>{t("backup_page.prepare_restore")}</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {/* PREPARED RESTORE SUMMARY PREVIEW */}
                {prepared && (
                  <div className="space-y-5 p-5 rounded-3xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 animate-fade-in">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-emerald-600 font-bold">✓</span>
                        <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                          {t("backup_page.summary_title")}
                        </h3>
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {t("backup_page.summary_desc")}
                      </p>
                    </div>

                    {/* Stats Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div className="p-3 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800">
                        <span className="text-[10px] uppercase font-bold text-zinc-400 block truncate">
                          {t("backup_page.summary_children")}
                        </span>
                        <span className="text-lg font-extrabold text-emerald-800 dark:text-emerald-400">
                          {prepared.snapshot.children.length}
                        </span>
                      </div>

                      <div className="p-3 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800">
                        <span className="text-[10px] uppercase font-bold text-zinc-400 block truncate">
                          {t("backup_page.summary_visits")}
                        </span>
                        <span className="text-lg font-extrabold text-emerald-800 dark:text-emerald-400">
                          {prepared.snapshot.visits.length}
                        </span>
                      </div>

                      <div className="p-3 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800">
                        <span className="text-[10px] uppercase font-bold text-zinc-400 block truncate">
                          {t("backup_page.summary_doses")}
                        </span>
                        <span className="text-lg font-extrabold text-emerald-800 dark:text-emerald-400">
                          {prepared.snapshot.immunizations.length}
                        </span>
                      </div>

                      <div className="p-3 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800">
                        <span className="text-[10px] uppercase font-bold text-zinc-400 block truncate">
                          {t("backup_page.summary_created")}
                        </span>
                        <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block truncate mt-1">
                          {formatDisplayDate(prepared.header.created_at)}
                        </span>
                      </div>
                    </div>

                    {/* Warning Callout */}
                    <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                      <span className="font-bold flex items-center gap-1.5">
                        <span>⚠️</span>
                        <span>{t("backup_page.replace_warning")}</span>
                      </span>
                    </div>

                    {/* Replacement Confirmation Checkbox */}
                    <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 cursor-pointer min-h-[48px]">
                      <input
                        type="checkbox"
                        id="confirm-replace-checkbox"
                        checked={confirmReplace}
                        onChange={(event) => setConfirmReplace(event.target.checked)}
                        className="h-5 w-5 rounded mt-0.5 accent-rose-700 shrink-0"
                      />
                      <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 leading-snug">
                        {t("backup_page.confirm_replace_checkbox")}
                      </span>
                    </label>

                    {/* Action Buttons */}
                    <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                      <button
                        type="button"
                        id="btn-confirm-restore"
                        disabled={busy || !confirmReplace}
                        onClick={() => void handleConfirmRestore()}
                        className="flex-1 min-h-[52px] rounded-2xl bg-rose-700 hover:bg-rose-800 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition disabled:opacity-50"
                      >
                        {busy ? (
                          <>
                            <span className="inline-block animate-spin">⏳</span>
                            <span>{t("backup_page.working")}</span>
                          </>
                        ) : (
                          <>
                            <span>⚠️</span>
                            <span>{t("backup_page.confirm_restore")}</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={resetRestoreSelection}
                        disabled={busy}
                        className="min-h-[52px] px-6 rounded-2xl border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold text-sm transition"
                      >
                        {t("backup_page.cancel")}
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>

      {/* Bottom Navigation */}
      <CaregiverNav active="settings" />
    </div>
  );
}