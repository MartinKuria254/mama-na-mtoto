"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { useRepositories } from "@/lib/db/context";
import { BatteryGuidance } from "@/components/reminders/BatteryGuidance";
import { requestResync } from "@/lib/reminders/coordinator";
import { requestReminderPermission } from "@/lib/reminders/scheduler";
import { exportCalendar, type CalendarExportScope } from "@/lib/reminders/exportCalendar";
import { useReminderStatus } from "@/lib/reminders/useReminderStatus";
import {
  readReminderSettings,
  setRemindersEnabled,
  setShowChildName,
} from "@/lib/reminders/settings";
import type { Child } from "@/lib/db/schema";

export default function RemindersSettingsPage() {
  const { t } = useTranslation();
  const { status: databaseStatus, repositories } = useRepositories();
  const reminderStatus = useReminderStatus();
  const [children, setChildren] = useState<Child[]>([]);
  const [remindersEnabled, setEnabled] = useState(true);
  const [showChildName, setShowChildNameState] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsError, setSettingsError] = useState(false);
  const [permissionDialogOpen, setPermissionDialogOpen] = useState(false);
  const [calendarDialogOpen, setCalendarDialogOpen] = useState(false);
  const [calendarNameOptIn, setCalendarNameOptIn] = useState(false);
  const [calendarScopeValue, setCalendarScopeValue] = useState("all");
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (databaseStatus === "error") {
      setSettingsError(true);
      setSettingsLoading(false);
      return;
    }
    if (databaseStatus !== "ready" || !repositories) return;

    void Promise.all([repositories.children.findAll(), readReminderSettings(repositories.settings)])
      .then(([storedChildren, settings]) => {
        if (cancelled) return;
        setChildren(storedChildren);
        setEnabled(settings.remindersEnabled);
        setShowChildNameState(settings.showChildName);
      })
      .catch(() => {
        if (!cancelled) setSettingsError(true);
      })
      .finally(() => {
        if (!cancelled) setSettingsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [databaseStatus, repositories]);

  const runWithBusy = useCallback(
    async (action: () => Promise<void>) => {
      setBusy(true);
      setActionMessage(null);
      try {
        await action();
      } catch {
        setActionMessage(t("reminders_page.calendar_error"));
      } finally {
        setBusy(false);
      }
    },
    [t]
  );

  const handlePermissionContinue = async () => {
    setPermissionDialogOpen(false);
    await runWithBusy(async () => {
      let result: Awaited<ReturnType<typeof requestReminderPermission>>;
      try {
        result = await requestReminderPermission();
      } catch {
        setActionMessage(t("reminders_page.permission_request_error"));
        return;
      }
      if (result === "granted") requestResync("permission-granted");
      else if (result === "web") setActionMessage(t("reminders_page.permission_app_required"));
      else setActionMessage(t("reminders_page.permission_denied"));
    });
  };

  const handleOpenNotificationSettings = async () => {
    await runWithBusy(async () => {
      const { withLockSuspended } = await import("@/lib/lock/service");
      await withLockSuspended(async () => {
        const { SettingsLauncher } = await import("@capawesome/capacitor-settings-launcher");
        await SettingsLauncher.openNotificationSettings();
      });
    });
  };

  const handleEnabledChange = async (enabled: boolean) => {
    if (!repositories) return;
    setEnabled(enabled);
    await runWithBusy(async () => {
      await setRemindersEnabled(repositories.settings, enabled);
      requestResync("reminders-enabled");
    });
  };

  const handleChildNameChange = async (enabled: boolean) => {
    if (!repositories) return;
    setShowChildNameState(enabled);
    await runWithBusy(async () => {
      await setShowChildName(repositories.settings, enabled);
      requestResync("show-child-name");
    });
  };

  const handleCalendarExport = async () => {
    if (!repositories) return;
    const scope: CalendarExportScope =
      calendarScopeValue === "all"
        ? { type: "all" }
        : { type: "child", childId: calendarScopeValue };
    setCalendarDialogOpen(false);
    await runWithBusy(async () => {
      const result = await exportCalendar(repositories, scope, calendarNameOptIn);
      if (result.status === "nothing_to_export") {
        setActionMessage(t("reminders_page.calendar_empty"));
      } else if (result.status === "error") {
        setActionMessage(t("reminders_page.calendar_error"));
      } else {
        setActionMessage(t("reminders_page.calendar_success"));
      }
    });
  };

  const lastSyncLabel = reminderStatus.lastSync?.at
    ? new Date(reminderStatus.lastSync.at).toLocaleString()
    : t("reminders_page.never_synced");
  const nextReminderLabel = reminderStatus.lastSync?.nextReminderAt
    ? new Date(reminderStatus.lastSync.nextReminderAt).toLocaleString()
    : "—";
  const runwayLabel = reminderStatus.lastSync?.runwayEndAt
    ? t("reminders_page.runway", {
        date: new Date(`${reminderStatus.lastSync.runwayEndAt}T00:00:00`).toLocaleDateString(),
      })
    : null;

  return (
    <main className="min-h-screen bg-zinc-50 pb-10 text-zinc-950 dark:bg-black dark:text-zinc-50">
      <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mx-auto flex min-h-16 max-w-3xl items-center gap-4 px-4">
          <Link
            href="/"
            aria-label={t("common.back")}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-md border border-zinc-300 text-xl dark:border-zinc-700"
          >
            ←
          </Link>
          <div>
            <h1 className="text-xl font-bold">{t("reminders_page.title")}</h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {t("reminders_page.subtitle")}
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-3xl space-y-7 px-4 py-6">
        {(databaseStatus === "loading" || settingsLoading) && (
          <p role="status" className="text-base">
            {t("reminders_page.database_loading")}
          </p>
        )}
        {(databaseStatus === "error" || settingsError) && (
          <p role="alert" className="border-l-4 border-rose-600 pl-3 text-base">
            {t("reminders_page.database_error")}
          </p>
        )}

        {databaseStatus === "ready" && !settingsLoading && !settingsError && repositories && (
          <>
            <section aria-labelledby="reminder-status-heading" className="space-y-3">
              <h2 id="reminder-status-heading" className="text-lg font-bold">
                {t("reminders_page.status_title")}
              </h2>
              <p role="status" className="text-base font-semibold">
                {reminderStatus.permission === "denied"
                  ? t("reminders_page.permission_denied")
                  : reminderStatus.permission === "web"
                    ? t("reminders_page.permission_app_required")
                    : reminderStatus.permission === "granted"
                      ? t("reminders_page.permission_allowed")
                      : t("reminders_page.permission_prompt")}
              </p>
              <p className="text-base">
                {remindersEnabled ? t("reminders_page.enabled") : t("reminders_page.disabled")}
              </p>
              <dl className="grid grid-cols-1 gap-2 text-base sm:grid-cols-2">
                <div>
                  <dt className="font-semibold">{t("reminders_page.last_sync")}</dt>
                  <dd>{lastSyncLabel}</dd>
                </div>
                <div>
                  <dt className="font-semibold">{t("reminders_page.next_reminder")}</dt>
                  <dd>{nextReminderLabel}</dd>
                </div>
              </dl>
              {runwayLabel && <p className="text-base leading-relaxed">{runwayLabel}</p>}
              {reminderStatus.state === "error" && (
                <p role="alert" className="text-base text-rose-700 dark:text-rose-300">
                  {reminderStatus.error?.message}
                </p>
              )}
              {reminderStatus.permission === "prompt" && (
                <button
                  type="button"
                  onClick={() => setPermissionDialogOpen(true)}
                  className="min-h-11 rounded-md bg-emerald-800 px-4 py-2 text-base font-semibold text-white"
                >
                  {t("reminders_page.allow_button")}
                </button>
              )}
              {reminderStatus.permission === "denied" && (
                <div className="space-y-2">
                  <p className="text-base leading-relaxed">{t("reminders_page.settings_help")}</p>
                  <button
                    type="button"
                    onClick={handleOpenNotificationSettings}
                    className="min-h-11 rounded-md border border-zinc-300 px-4 py-2 text-base font-semibold dark:border-zinc-700"
                  >
                    {t("reminders_page.settings_button")}
                  </button>
                </div>
              )}
            </section>

            <section
              aria-labelledby="reminder-controls-heading"
              className="space-y-4 border-t border-zinc-200 pt-5 dark:border-zinc-800"
            >
              <h2 id="reminder-controls-heading" className="text-lg font-bold">
                {t("reminders_page.toggle_label")}
              </h2>
              <label className="flex min-h-11 items-center justify-between gap-4 text-base font-medium">
                <span>
                  {remindersEnabled ? t("reminders_page.enabled") : t("reminders_page.disabled")}
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={remindersEnabled}
                  disabled={busy}
                  onChange={(event) => void handleEnabledChange(event.target.checked)}
                  className="h-6 w-6 accent-emerald-800"
                />
              </label>
              <label className="flex min-h-11 items-center justify-between gap-4 text-base font-medium">
                <span>{t("reminders_page.show_name_label")}</span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={showChildName}
                  disabled={busy}
                  onChange={(event) => void handleChildNameChange(event.target.checked)}
                  className="h-6 w-6 accent-emerald-800"
                />
              </label>
              <p className="text-base text-zinc-600 dark:text-zinc-300">
                {t("reminders_page.show_name_privacy")}
              </p>
            </section>

            <section
              aria-labelledby="calendar-heading"
              className="space-y-4 border-t border-zinc-200 pt-5 dark:border-zinc-800"
            >
              <div>
                <h2 id="calendar-heading" className="text-lg font-bold">
                  {t("reminders_page.calendar_title")}
                </h2>
                <p className="mt-1 text-base text-zinc-600 dark:text-zinc-300">
                  {t("reminders_page.calendar_after_share")}
                </p>
              </div>
              <label className="block space-y-1 text-base font-medium">
                <span>{t("reminders_page.calendar_scope")}</span>
                <select
                  value={calendarScopeValue}
                  onChange={(event) => setCalendarScopeValue(event.target.value)}
                  className="min-h-11 w-full rounded-md border border-zinc-300 bg-white px-3 text-base dark:border-zinc-700 dark:bg-zinc-900"
                >
                  <option value="all">{t("reminders_page.calendar_all")}</option>
                  {children.map((child) => (
                    <option key={child.id} value={child.id}>
                      {child.first_name} {child.last_name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={busy || children.length === 0}
                onClick={() => setCalendarDialogOpen(true)}
                className="min-h-11 rounded-md bg-emerald-800 px-4 py-2 text-base font-semibold text-white disabled:opacity-50"
              >
                {t("reminders_page.calendar_button")}
              </button>
            </section>

            <BatteryGuidance database={repositories} />
          </>
        )}

        {actionMessage && (
          <p role="status" className="text-base leading-relaxed">
            {actionMessage}
          </p>
        )}
      </div>

      {permissionDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="permission-dialog-title"
            className="w-full max-w-md space-y-4 rounded-lg bg-white p-5 text-zinc-950 dark:bg-zinc-900 dark:text-zinc-50"
          >
            <h2 id="permission-dialog-title" className="text-lg font-bold">
              {t("reminders_page.permission_title")}
            </h2>
            <p className="text-base leading-relaxed">
              {t("reminders_page.permission_explanation")}
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPermissionDialogOpen(false)}
                className="min-h-11 rounded-md border px-4 text-base font-semibold dark:border-zinc-700"
              >
                {t("reminders_page.cancel")}
              </button>
              <button
                type="button"
                onClick={() => void handlePermissionContinue()}
                className="min-h-11 rounded-md bg-emerald-800 px-4 text-base font-semibold text-white"
              >
                {t("reminders_page.continue")}
              </button>
            </div>
          </section>
        </div>
      )}

      {calendarDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="calendar-dialog-title"
            className="w-full max-w-md space-y-4 rounded-lg bg-white p-5 text-zinc-950 dark:bg-zinc-900 dark:text-zinc-50"
          >
            <h2 id="calendar-dialog-title" className="text-lg font-bold">
              {t("reminders_page.calendar_warning_title")}
            </h2>
            <p className="text-base leading-relaxed">{t("reminders_page.calendar_warning_body")}</p>
            <label className="flex min-h-11 items-center gap-3 text-base">
              <input
                type="checkbox"
                checked={calendarNameOptIn}
                onChange={(event) => setCalendarNameOptIn(event.target.checked)}
                className="h-5 w-5 accent-emerald-800"
              />
              <span>{t("reminders_page.calendar_include_name")}</span>
            </label>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setCalendarDialogOpen(false)}
                className="min-h-11 rounded-md border px-4 text-base font-semibold dark:border-zinc-700"
              >
                {t("reminders_page.cancel")}
              </button>
              <button
                type="button"
                onClick={() => void handleCalendarExport()}
                className="min-h-11 rounded-md bg-emerald-800 px-4 text-base font-semibold text-white"
              >
                {t("reminders_page.continue")}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
