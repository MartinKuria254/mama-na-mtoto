"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Capacitor } from "@capacitor/core";
import { useRepositories } from "@/lib/db/context";
import { ChildService } from "@/lib/db/services/child";
import { buildSchedule } from "@/lib/kepi/schedule";
import type { VaccineChild } from "@/lib/kepi/types";
import { addDays } from "@/lib/utils/date";
import { cancelAll, getPendingNotifications } from "@/lib/reminders/scheduler";
import { planReminders, type PlannerOutput } from "@/lib/reminders/planner";
import {
  clearDevNotifyTimeOverride,
  getDevReminderOverrides,
  setDevNextReminderAt,
  setDevNotifyTimeOverride,
} from "@/lib/reminders/dev-overrides";
import { readReminderSettings } from "@/lib/reminders/settings";
import { getReminderTriggerLog, requestResync } from "@/lib/reminders/coordinator";
import { useReminderStatus } from "@/lib/reminders/useReminderStatus";
import type { PendingNotification } from "@/lib/reminders/notification-port";

const ENABLED = process.env.NEXT_PUBLIC_ENABLE_DEV_TOOLS === "true";

function localDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export default function DevRemindersPage() {
  const { status: databaseStatus, repositories } = useRepositories();
  const reminderStatus = useReminderStatus();
  const [plan, setPlan] = useState<PlannerOutput | null>(null);
  const [pending, setPending] = useState<PendingNotification[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [triggerLog, setTriggerLog] = useState(getReminderTriggerLog());

  const refreshPending = useCallback(async () => {
    const rows = await getPendingNotifications();
    setPending(rows);
  }, []);

  const planStoredData = useCallback(async () => {
    if (!repositories || databaseStatus !== "ready") return null;
    const [children, settings] = await Promise.all([
      repositories.children.findAll(),
      readReminderSettings(repositories.settings),
    ]);
    const today = localDate(new Date());
    const vaccineChildren: VaccineChild[] = children.map((child) => ({
      id: child.id,
      first_name: child.first_name,
      date_of_birth: child.date_of_birth,
      sex: child.sex,
      malaria_vaccine_area: child.malaria_vaccine_area,
      yellow_fever_area: child.yellow_fever_area,
    }));
    const schedules = new Map<string, ReturnType<typeof buildSchedule>>();
    for (const child of children) {
      const records = await repositories.immunizations.findByChildId(child.id);
      schedules.set(child.id, buildSchedule(
        vaccineChildren.find((item) => item.id === child.id)!,
        records.map(({ vaccine_code, date_administered }) => ({ vaccine_code, date_administered })),
        today
      ));
    }
    return planReminders({
      children: vaccineChildren,
      schedules,
      settings: {
        show_child_name_in_notifications: settings.showChildName,
        language: settings.language,
      },
      now: today,
      platform: Capacitor.getPlatform() === "android" ? "android" : "ios",
      ...getDevReminderOverrides(),
      currentTime: { hour: new Date().getHours(), minute: new Date().getMinutes() },
    });
  }, [databaseStatus, repositories]);

  useEffect(() => {
    void refreshPending();
  }, [refreshPending]);

  useEffect(() => {
    const interval = setInterval(() => setTriggerLog(getReminderTriggerLog()), 1000);
    return () => clearInterval(interval);
  }, []);

  const handlePlan = async () => {
    setBusy(true);
    try {
      setPlan(await planStoredData());
      await refreshPending();
      setMessage("Plan calculated from stored data. Device notifications were not changed.");
    } catch {
      setMessage("Could not calculate the stored-data plan.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateScenario = async (scenario: "due" | "overdue" | "runway") => {
    if (!repositories) return;
    setBusy(true);
    try {
      const today = localDate(new Date());
      const daysOld = scenario === "due" ? 39 : scenario === "overdue" ? 120 : 2;
      const id = `SYNTHETIC-reminder-${crypto.randomUUID()}`;
      await new ChildService(repositories).createChild({
        id,
        first_name: `SYNTHETIC_${scenario}`,
        last_name: "SYNTHETIC_Test",
        sex: "female",
        date_of_birth: addDays(today, -daysOld),
        gestational_age_weeks: 39,
        birth_weight_kg: 3.1,
        malaria_vaccine_area: "no",
        yellow_fever_area: "no",
      });
      setPlan(await planStoredData());
      await refreshPending();
      setMessage("One synthetic child was created through ChildService.");
    } catch {
      setMessage("The synthetic scenario could not be created.");
    } finally {
      setBusy(false);
      setTriggerLog(getReminderTriggerLog());
    }
  };

  const handleSync = () => {
    requestResync("dev-sync-now");
    setMessage("Reminder sync requested. The coordinator will process it after its debounce.");
  };

  const handleCancelAll = async () => {
    setBusy(true);
    try {
      await cancelAll();
      await refreshPending();
      setMessage("All pending device notifications were cancelled.");
    } catch {
      setMessage("Could not cancel device notifications.");
    } finally {
      setBusy(false);
    }
  };

  const handleTwoMinuteTest = () => {
    const now = new Date();
    now.setMinutes(now.getMinutes() + 2);
    const time = { hour: now.getHours(), minute: now.getMinutes() };
    const updated =
      setDevNotifyTimeOverride(time) &&
      setDevNextReminderAt(localDate(now), time);
    if (!updated) {
      setMessage("The dev time override is unavailable in this build.");
      return;
    }
    requestResync("dev-notify-time-override");
    setMessage("A stored reminder is set for about two minutes from now. A plan due today is needed.");
  };

  const planIds = new Set(plan?.reminders.map((item) => item.id) ?? []);
  const deviceIds = new Set(pending.map((item) => item.id));
  const matched = [...planIds].filter((id) => deviceIds.has(id));
  const missing = [...planIds].filter((id) => !deviceIds.has(id));
  const unexpected = [...deviceIds].filter((id) => !planIds.has(id));
  if (!ENABLED) {
    return <main className="mx-auto max-w-2xl p-6 text-base">Developer tools are disabled.</main>;
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-4 pb-10 text-zinc-950 dark:text-zinc-50 sm:p-6">
      <header className="flex flex-col gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Reminder verification</h1>
          <p className="text-base text-zinc-600 dark:text-zinc-300">Stored plan and operating-system pending state</p>
        </div>
        <Link href="/dev/" className="flex min-h-11 items-center rounded-md border px-4 text-base dark:border-zinc-700">← Back to hub</Link>
      </header>
      <p role="note" className="border-l-4 border-amber-500 pl-3 text-base font-semibold">
        Developer tool. Do not enter real child data.
      </p>

      {databaseStatus !== "ready" && (
        <p role={databaseStatus === "error" ? "alert" : "status"} className="text-base">
          Database: {databaseStatus}
        </p>
      )}

      <section className="space-y-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
        <h2 className="text-lg font-bold">Coordinator</h2>
        <p className="text-base">State: {reminderStatus.state}; permission: {reminderStatus.permission}; enabled: {String(reminderStatus.remindersEnabled)}</p>
        <p className="text-base">Last sync: {reminderStatus.lastSync?.at ?? "Not yet"}; scheduled: {reminderStatus.lastSync?.scheduled ?? 0}; dropped: {reminderStatus.lastSync?.dropped ?? 0}</p>
        <p className="text-base">Next reminder: {reminderStatus.lastSync?.nextReminderAt ?? "None"}; runway ends: {reminderStatus.lastSync?.runwayEndAt ?? "None"}</p>
        {reminderStatus.error && <p role="alert" className="text-base">{reminderStatus.error.code}</p>}
      </section>

      <section className="space-y-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={busy || databaseStatus !== "ready"} onClick={() => void handlePlan()} className="min-h-11 rounded-md border px-4 text-base font-semibold dark:border-zinc-700">Plan now</button>
          <button type="button" disabled={busy || databaseStatus !== "ready"} onClick={handleSync} className="min-h-11 rounded-md bg-emerald-800 px-4 text-base font-semibold text-white">Sync now</button>
          <button type="button" disabled={busy} onClick={() => void handleCancelAll()} className="min-h-11 rounded-md border border-rose-500 px-4 text-base font-semibold text-rose-700 dark:text-rose-300">Cancel all</button>
        </div>
        {message && <p role="status" className="text-base">{message}</p>}
      </section>

      <section className="space-y-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
        <h2 className="text-lg font-bold">Synthetic stored-data scenarios</h2>
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={busy || databaseStatus !== "ready"} onClick={() => void handleCreateScenario("due")} className="min-h-11 rounded-md border px-4 text-base dark:border-zinc-700">Child due for first vaccines in about 3 days</button>
          <button type="button" disabled={busy || databaseStatus !== "ready"} onClick={() => void handleCreateScenario("overdue")} className="min-h-11 rounded-md border px-4 text-base dark:border-zinc-700">Child with overdue doses</button>
          <button type="button" disabled={busy || databaseStatus !== "ready"} onClick={() => void handleCreateScenario("runway")} className="min-h-11 rounded-md border px-4 text-base dark:border-zinc-700">Child with a long runway</button>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={!plan?.reminders.length} onClick={handleTwoMinuteTest} className="min-h-11 rounded-md border px-4 text-base disabled:opacity-50 dark:border-zinc-700">Fire next planned reminder in 2 minutes</button>
          <button type="button" onClick={() => { clearDevNotifyTimeOverride(); requestResync("dev-notify-time-reset"); }} className="min-h-11 rounded-md border px-4 text-base dark:border-zinc-700">Reset dev time override</button>
        </div>
      </section>

      <section className="space-y-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">Stored-data plan</h2>
          <p className="text-base">Slots: {plan?.reminders.length ?? 0}; dropped: {plan?.droppedCount ?? 0}; truncated: {String(plan?.truncated ?? false)}</p>
        </div>
        {!plan ? <p className="text-base">Select Plan now to calculate without scheduling.</p> : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {plan.reminders.map((item) => (
              <li key={item.id} className="grid grid-cols-[1fr_auto] gap-3 py-3 text-base">
                <span>Mama na Mtoto: {item.kind === "lead" ? "A vaccine is coming up." : item.kind === "keep_alive" ? "Open the app to keep vaccine reminders up to date." : item.kind === "nudge" ? "A vaccine is overdue." : "A vaccine is due today."}</span>
                <span className="text-right">{item.targetDate} {item.time}<br />Slot {item.id}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold">Device pending notifications</h2>
          <button type="button" onClick={() => void refreshPending()} className="min-h-11 rounded-md border px-4 text-base dark:border-zinc-700">Refresh</button>
        </div>
        <p className="text-base">Matched: {matched.length}; missing on device: {missing.length}; unexpected on device: {unexpected.length}</p>
        <p className="break-words text-base">Matched IDs: {matched.join(", ") || "None"}</p>
        <p className="break-words text-base">Missing IDs: {missing.join(", ") || "None"}</p>
        <p className="break-words text-base">Unexpected IDs: {unexpected.join(", ") || "None"}</p>
        {pending.map((item) => <p key={item.id} className="text-base">Slot {item.id}: {item.title ?? ""} {item.body ?? ""}</p>)}
      </section>

      <section className="space-y-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
        <h2 className="text-lg font-bold">Trigger log</h2>
        <ul className="space-y-1 text-base">
          {triggerLog.map((entry, index) => <li key={`${entry.reason}-${index}`}>{entry.at} · {entry.reason} · count {entry.count}</li>)}
        </ul>
      </section>
    </main>
  );
}