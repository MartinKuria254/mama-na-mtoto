"use client";

/**
 * LatestGrowthCard Component — Displays the most recent growth measurements and WHO Z-score indicator results.
 */

import React from "react";
import { useTranslation } from "react-i18next";
import type { Child } from "@/lib/db/schema";
import type { LatestGrowthSummary } from "@/lib/child/childDetail";
import { formatChildAge } from "@/lib/utils/formatAge";

export interface LatestGrowthCardProps {
  child: Child;
  growth: LatestGrowthSummary | null;
  onRecordVisitClick: () => void;
}

export function LatestGrowthCard({
  child,
  growth,
  onRecordVisitClick,
}: LatestGrowthCardProps) {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language === "sw" ? "sw" : "en") as "en" | "sw";

  // If no visits have been recorded yet
  if (!growth) {
    return (
      <div
        id="latest-growth-empty"
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800">
          <div>
            <h2 className="text-xl font-extrabold text-zinc-900 dark:text-zinc-50 tracking-tight">
              {t("child_detail.growth_title")}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              WHO Child Growth Standards • Kenya MOH 216
            </p>
          </div>

          <button
            type="button"
            id="growth-empty-record-visit-btn"
            onClick={onRecordVisitClick}
            className="h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm shadow-emerald-900/20 transition-all self-start sm:self-auto"
          >
            <span>+</span>
            <span>{t("child_detail.record_visit")}</span>
          </button>
        </div>

        <div className="text-center py-6 sm:py-8 space-y-3 max-w-md mx-auto">
          <div className="w-16 h-16 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 flex items-center justify-center text-3xl mx-auto shadow-inner">
            ⚖️
          </div>
          <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            {t("child_detail.no_visits_title")}
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            {t("child_detail.no_visits_desc")}
          </p>
        </div>

        {/* Baseline birth measurements */}
        <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-800/40 p-4 border border-zinc-100 dark:border-zinc-800 space-y-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {t("child_detail.birth_measurements")}
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/60 dark:border-zinc-800">
              <span className="text-zinc-500 dark:text-zinc-400 block text-[11px]">
                {t("children.birth_weight")}
              </span>
              <span className="font-bold text-zinc-800 dark:text-zinc-200">
                {child.birth_weight_kg && child.birth_weight_kg > 0
                  ? `${child.birth_weight_kg} kg`
                  : t("children.birth_weight_not_recorded")}
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/60 dark:border-zinc-800">
              <span className="text-zinc-500 dark:text-zinc-400 block text-[11px]">
                {t("common.height")}
              </span>
              <span className="font-bold text-zinc-800 dark:text-zinc-200">
                {child.birth_length_cm && child.birth_length_cm > 0
                  ? `${child.birth_length_cm} cm`
                  : "—"}
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/60 dark:border-zinc-800">
              <span className="text-zinc-500 dark:text-zinc-400 block text-[11px]">
                {t("common.head_circumference")}
              </span>
              <span className="font-bold text-zinc-800 dark:text-zinc-200">
                {child.birth_head_circumference_cm && child.birth_head_circumference_cm > 0
                  ? `${child.birth_head_circumference_cm} cm`
                  : "—"}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Visit age display
  const visitAge = formatChildAge(child.date_of_birth, locale, growth.visitDate);

  return (
    <div
      id="latest-growth-card"
      className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-extrabold text-zinc-900 dark:text-zinc-50 tracking-tight">
              {t("child_detail.growth_title")}
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold">
              Latest Result
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            {t("child_detail.latest_visit_on", {
              date: growth.visitDate,
              age: visitAge.displayText,
            })}
          </p>
        </div>

        <button
          type="button"
          id="growth-record-visit-btn"
          onClick={onRecordVisitClick}
          className="h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shadow-sm shadow-emerald-900/20 transition-all self-start sm:self-auto"
        >
          <span>+</span>
          <span>{t("child_detail.record_visit")}</span>
        </button>
      </div>

      {/* Raw Measurements Row */}
      <div className="space-y-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          {t("child_detail.measurements")}
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {/* Weight */}
          <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-100 dark:border-zinc-800">
            <span className="text-zinc-500 dark:text-zinc-400 block text-xs font-medium">
              ⚖️ {t("common.weight")}
            </span>
            <span className="text-lg font-extrabold text-zinc-900 dark:text-zinc-50 mt-0.5 block">
              {growth.weightKg !== null ? `${growth.weightKg} kg` : "—"}
            </span>
          </div>

          {/* Height / Length */}
          <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-100 dark:border-zinc-800">
            <span className="text-zinc-500 dark:text-zinc-400 block text-xs font-medium">
              📏 {t("common.height")}
            </span>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-lg font-extrabold text-zinc-900 dark:text-zinc-50">
                {growth.lengthHeightCm !== null ? `${growth.lengthHeightCm} cm` : "—"}
              </span>
              <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-medium truncate">
                ({growth.lengthMeasuredLying ? "Lying" : "Standing"})
              </span>
            </div>
          </div>

          {/* MUAC */}
          <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-100 dark:border-zinc-800">
            <span className="text-zinc-500 dark:text-zinc-400 block text-xs font-medium">
              💪 {t("common.muac")}
            </span>
            <span className="text-lg font-extrabold text-zinc-900 dark:text-zinc-50 mt-0.5 block">
              {growth.muacCm !== null ? `${growth.muacCm} cm` : "—"}
            </span>
          </div>

          {/* Head Circumference */}
          <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-100 dark:border-zinc-800">
            <span className="text-zinc-500 dark:text-zinc-400 block text-xs font-medium">
              🧠 {t("common.head_circumference")}
            </span>
            <span className="text-lg font-extrabold text-zinc-900 dark:text-zinc-50 mt-0.5 block">
              {growth.headCircumferenceCm !== null
                ? `${growth.headCircumferenceCm} cm`
                : "—"}
            </span>
          </div>
        </div>

        {/* Oedema Status Alert Banner if Present */}
        {growth.bilateralOedema && (
          <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200 text-xs font-semibold flex items-center gap-2">
            <span>🚨</span>
            <span>{t("child_detail.oedema_present")} — Critical Clinical Flag!</span>
          </div>
        )}
      </div>

      {/* WHO Indicators & Classifications */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {t("child_detail.indicators")}
          </span>
          <span className="text-[11px] text-zinc-400 font-medium">
            WHO Child Growth Standards (2006)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {growth.indicators.map((ind) => {
            const isNormal = ind.statusColor === "emerald";
            const isWarning = ind.statusColor === "amber";
            const isSevere = ind.statusColor === "rose";

            let badgeClass =
              "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";
            if (isNormal) {
              badgeClass =
                "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300";
            } else if (isWarning) {
              badgeClass =
                "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300";
            } else if (isSevere) {
              badgeClass =
                "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300";
            }

            return (
              <div
                key={ind.code}
                id={`indicator-card-${ind.code}`}
                className="p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-col justify-between gap-3 shadow-xs hover:border-zinc-300 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                      {t(ind.nameKey, ind.code.toUpperCase())}
                    </h4>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium uppercase tracking-wider">
                      {ind.code.toUpperCase()}
                    </span>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold tracking-tight ${badgeClass}`}
                  >
                    {t(`growth.${ind.classification}`, ind.classification)}
                  </span>
                </div>

                <div className="flex items-baseline justify-between pt-1 border-t border-zinc-100 dark:border-zinc-800/80">
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {ind.code === "muac" ? "Cutoff Standard" : "Z-Score"}
                  </span>
                  <span className="text-sm font-extrabold text-zinc-900 dark:text-zinc-100">
                    {ind.zScore !== null
                      ? ind.zScore > 0
                        ? `+${ind.zScore.toFixed(2)} SD`
                        : `${ind.zScore.toFixed(2)} SD`
                      : ind.code === "muac" && growth.muacCm
                      ? `${(growth.muacCm * 10).toFixed(0)} mm`
                      : "—"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Clinical Notes if entered */}
      {growth.clinicalNotes && (
        <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-800/40 p-4 border border-zinc-200/60 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 space-y-1">
          <span className="font-bold text-zinc-900 dark:text-zinc-100 block">
            Clinical Notes:
          </span>
          <p className="leading-relaxed">{growth.clinicalNotes}</p>
        </div>
      )}
    </div>
  );
}
