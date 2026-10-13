"use client";

/**
 * TrendAlertCard Component — Displays longitudinal growth trend alerts.
 *
 * Visualizes:
 * - Critical alert (Bilateral pitting oedema / severe acute malnutrition)
 * - Warning alert (Acute weight loss, stagnant weight over >=7 days, downward SD curve across 3 visits)
 * - Reassuring positive status (Steady, healthy growth trajectory)
 * - Baseline status (Only 1 visit recorded)
 */

import React from "react";
import { useTranslation } from "react-i18next";
import type { TrendAlertResult } from "@/lib/child/childDetail";

export interface TrendAlertCardProps {
  trend: TrendAlertResult;
  onRecordVisitClick?: () => void;
}

export function TrendAlertCard({ trend, onRecordVisitClick }: TrendAlertCardProps) {
  const { t } = useTranslation();

  if (trend.status === "no_data") {
    return null;
  }

  // 1. Critical Alert (Bilateral Oedema)
  if (trend.status === "critical") {
    const oedemaAlert = trend.alerts.find((a) => a.type === "oedema") || trend.alerts[0];
    return (
      <div
        id="trend-alert-critical"
        className="rounded-3xl bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-500/80 p-5 sm:p-6 shadow-md shadow-rose-900/10 space-y-3"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-rose-500 text-white flex items-center justify-center text-2xl shrink-0 shadow-sm animate-pulse">
            🚨
          </div>
          <div className="space-y-1">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-rose-200 dark:bg-rose-900/60 text-rose-900 dark:text-rose-100 text-xs font-bold uppercase tracking-wider">
              Emergency Clinical Alert
            </span>
            <h3 className="text-lg font-extrabold text-rose-900 dark:text-rose-100">
              {oedemaAlert.title}
            </h3>
            <p className="text-sm text-rose-800 dark:text-rose-200 leading-relaxed font-medium">
              {oedemaAlert.description}
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-zinc-900 p-4 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-900 dark:text-rose-200 space-y-1 font-medium">
          <span className="font-bold uppercase tracking-wider block text-[11px] text-rose-700 dark:text-rose-300">
            Recommended Action:
          </span>
          <p>{oedemaAlert.recommendation}</p>
        </div>
      </div>
    );
  }

  // 2. Warning Alert (Weight loss, stagnation, downward SD trajectory)
  if (trend.status === "warning") {
    return (
      <div
        id="trend-alert-warning"
        className="rounded-3xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/80 p-5 sm:p-6 shadow-sm space-y-4"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-amber-500 text-white flex items-center justify-center text-xl shrink-0 shadow-sm">
            ⚠️
          </div>
          <div>
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-200 dark:bg-amber-900/60 text-amber-900 dark:text-amber-100 text-xs font-bold uppercase tracking-wider mb-1">
              {t("child_detail.trend_title")}
            </span>
            <h3 className="text-lg font-bold text-amber-950 dark:text-amber-100">
              Growth Faltering Alert
            </h3>
            <p className="text-xs sm:text-sm text-amber-900 dark:text-amber-200 mt-0.5">
              The engine detected one or more concerning growth trajectory patterns requiring caregiver attention.
            </p>
          </div>
        </div>

        {/* Detailed Alerts List */}
        <div className="space-y-3">
          {trend.alerts.map((alert) => (
            <div
              key={alert.id}
              className="rounded-2xl bg-white dark:bg-zinc-900 p-4 border border-amber-200 dark:border-amber-800/60 space-y-1.5"
            >
              <div className="flex items-center gap-2">
                <span className="text-base">
                  {alert.type === "weight_lost"
                    ? "📉"
                    : alert.type === "weight_not_gained"
                    ? "⏸️"
                    : "⚠️"}
                </span>
                <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {alert.title}
                </h4>
              </div>

              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed font-medium">
                {alert.description}
              </p>

              <div className="pt-1 text-[11px] text-amber-800 dark:text-amber-300 font-semibold flex items-start gap-1">
                <span>💡</span>
                <span>{alert.recommendation}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 3. Healthy Status (Steady Growth)
  if (trend.status === "healthy") {
    return (
      <div
        id="trend-alert-healthy"
        className="rounded-3xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/80 p-5 sm:p-6 shadow-sm flex items-start gap-4"
      >
        <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center text-xl shrink-0 shadow-sm">
          ✓
        </div>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-emerald-950 dark:text-emerald-100">
              {t("child_detail.healthy_trend")}
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 text-[11px] font-bold">
              Normal
            </span>
          </div>
          <p className="text-xs sm:text-sm text-emerald-800 dark:text-emerald-300 leading-relaxed">
            {t("child_detail.healthy_trend_desc")}
          </p>
        </div>
      </div>
    );
  }

  // 4. Baseline Status (1 Visit)
  return (
    <div
      id="trend-alert-baseline"
      className="rounded-3xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 shadow-sm flex items-start justify-between gap-4"
    >
      <div className="flex items-start gap-3.5">
        <div className="w-10 h-10 rounded-2xl bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300 flex items-center justify-center text-lg shrink-0">
          📍
        </div>
        <div className="space-y-1">
          <h3 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100">
            {t("child_detail.baseline_trend")}
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
            {t("child_detail.baseline_trend_desc")}
          </p>
        </div>
      </div>

      {onRecordVisitClick && (
        <button
          type="button"
          onClick={onRecordVisitClick}
          className="shrink-0 px-3 py-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition"
        >
          {t("child_detail.record_visit_btn")}
        </button>
      )}
    </div>
  );
}
