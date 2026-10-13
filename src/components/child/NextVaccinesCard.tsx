"use client";

/**
 * NextVaccinesCard Component — Displays upcoming and overdue vaccinations per Kenya KEPI schedule.
 */

import React from "react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import type { Child } from "@/lib/db/schema";
import type { NextVaccinesSummary } from "@/lib/child/childDetail";
import type { ScheduleResult } from "@/lib/kepi/status";
import { HealthWorkerPrompt } from "@/components/health/HealthWorkerPrompt";

export interface NextVaccinesCardProps {
  child: Child;
  summary: NextVaccinesSummary;
  onRecordDoseClick: (doseCode: string, doseNumber: number) => void;
}

export function NextVaccinesCard({
  child,
  summary,
  onRecordDoseClick,
}: NextVaccinesCardProps) {
  const { t, i18n } = useTranslation();
  const isSwahili = i18n.language === "sw";

  const percent =
    summary.totalDosesCount > 0
      ? Math.round((summary.administeredCount / summary.totalDosesCount) * 100)
      : 0;

  const renderDoseItem = (
    item: ScheduleResult,
    type: "overdue" | "due_now" | "due_soon" | "upcoming"
  ) => {
    const dose = item.dose;
    const localizedName = isSwahili && dose.name_sw ? dose.name_sw : dose.name;

    let badgeClass =
      "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
    let badgeText = t("vaccine_status.upcoming");

    if (type === "overdue") {
      badgeClass =
        "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-900";
      badgeText = t("child_detail.overdue");
    } else if (type === "due_now") {
      badgeClass =
        "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200 border border-amber-200 dark:border-amber-800";
      badgeText = t("child_detail.due_now");
    } else if (type === "due_soon") {
      badgeClass =
        "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-sky-800";
      badgeText = t("child_detail.due_soon");
    }

    return (
      <div
        key={dose.code}
        id={`vaccine-row-${dose.code}`}
        className="p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all hover:border-zinc-300"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
              {t(`vaccines.${dose.code}`, localizedName)}
            </h4>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${badgeClass}`}
            >
              {badgeText}
            </span>
            {item.blocked_by && (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                Waiting on {item.blocked_by}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 flex-wrap">
            <span className="font-semibold text-emerald-800 dark:text-emerald-400">
              📅 {t("child_detail.due_date", { date: item.recommended_date })}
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
        </div>

        <button
          type="button"
          id={`vaccine-record-btn-${dose.code}`}
          onClick={() => onRecordDoseClick(dose.code, dose.dose_number)}
          className="min-h-12 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-900 text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-all shrink-0 self-start sm:self-auto"
        >
          <span>{t("vaccine_dashboard.record_dose_btn")}</span>
        </button>
      </div>
    );
  };

  return (
    <div
      id="next-vaccines-card"
      className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6"
    >
      {/* Header with Progress */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-extrabold text-zinc-900 dark:text-zinc-50 tracking-tight">
              {t("child_detail.next_vaccines_due")}
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold">
              KEPI Schedule
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            {t("child_detail.progress", {
              done: summary.administeredCount,
              total: summary.totalDosesCount,
            })}
          </p>
        </div>

        {/* Progress Bar Container */}
        <div className="w-full sm:w-48 space-y-1.5 self-start sm:self-auto">
          <div className="flex justify-between text-xs font-bold text-zinc-700 dark:text-zinc-300">
            <span>Progress</span>
            <span>{percent}%</span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
            <div
              className="h-full bg-emerald-600 rounded-full transition-all duration-500"
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Up-to-date reassurance card */}
      {summary.isUpToDate && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 flex items-start gap-3.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center text-lg shrink-0">
            ✓
          </div>
          <div className="space-y-0.5">
            <h3 className="text-sm font-bold text-emerald-950 dark:text-emerald-100">
              {t("child_detail.all_up_to_date")}
            </h3>
            <p className="text-xs text-emerald-800 dark:text-emerald-300">
              {t("child_detail.all_up_to_date_desc")}
            </p>
          </div>
        </div>
      )}

      {summary.overdue.length > 0 && <HealthWorkerPrompt />}

      <Link
        href={`/vaccines/?childId=${child.id}`}
        id="open-full-vaccine-dashboard"
        className="min-h-12 px-4 rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 text-sm font-bold flex items-center justify-center"
      >
        {t("vaccine_dashboard.open_full_schedule")}
      </Link>

      {/* 1. Overdue Vaccines List */}
      {summary.overdue.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="text-rose-600 dark:text-rose-400 text-sm">⚠️</span>
            <h3 className="text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
              {t("child_detail.overdue")} ({summary.overdue.length})
            </h3>
          </div>
          <div className="space-y-2">
            {summary.overdue.map((dose) => renderDoseItem(dose, "overdue"))}
          </div>
        </div>
      )}

      {/* 2. Due Now Vaccines List */}
      {summary.dueNow.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="text-amber-600 dark:text-amber-400 text-sm">🔔</span>
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
              {t("child_detail.due_now")} ({summary.dueNow.length})
            </h3>
          </div>
          <div className="space-y-2">
            {summary.dueNow.map((dose) => renderDoseItem(dose, "due_now"))}
          </div>
        </div>
      )}

      {/* 3. Due Soon Vaccines List */}
      {summary.dueSoon.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="text-sky-600 dark:text-sky-400 text-sm">⏳</span>
            <h3 className="text-xs font-bold uppercase tracking-wider text-sky-800 dark:text-sky-300">
              {t("child_detail.due_soon")} ({summary.dueSoon.length})
            </h3>
          </div>
          <div className="space-y-2">
            {summary.dueSoon.map((dose) => renderDoseItem(dose, "due_soon"))}
          </div>
        </div>
      )}

      {/* 4. Upcoming Next Milestone if all current are done */}
      {summary.isUpToDate && summary.upcomingNext.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="text-zinc-600 dark:text-zinc-400 text-sm">🗓️</span>
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
              {t("child_detail.upcoming_milestone")} ({summary.upcomingNext.length})
            </h3>
          </div>
          <div className="space-y-2">
            {summary.upcomingNext.map((dose) => renderDoseItem(dose, "upcoming"))}
          </div>
        </div>
      )}
    </div>
  );
}
