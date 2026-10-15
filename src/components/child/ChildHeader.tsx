"use client";

/**
 * ChildHeader Component — Profile banner on the Child Detail screen.
 */

import React from "react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import type { Child } from "@/lib/db/schema";
import { formatChildAge } from "@/lib/utils/formatAge";

export interface ChildHeaderProps {
  child: Child;
  onShareReportClick?: () => void;
}

export function ChildHeader({ child, onShareReportClick }: ChildHeaderProps) {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language === "sw" ? "sw" : "en") as "en" | "sw";

  const ageInfo = formatChildAge(child.date_of_birth, locale);
  const isFemale = child.sex === "female";

  const gaWeeks = child.gestational_age_weeks;
  let gaLabel = t("children.full_term", { weeks: gaWeeks });
  if (gaWeeks < 37) {
    gaLabel = t("children.preterm", { weeks: gaWeeks });
  } else if (gaWeeks > 42) {
    gaLabel = t("children.post_term", { weeks: gaWeeks });
  }

  return (
    <div
      id="child-detail-header"
      className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-sm relative overflow-hidden"
    >
      {/* Top accent line */}
      <div
        className={`absolute top-0 left-0 right-0 h-2 ${
          isFemale
            ? "bg-gradient-to-r from-rose-400 via-pink-500 to-rose-600"
            : "bg-gradient-to-r from-teal-400 via-emerald-500 to-sky-600"
        }`}
      />

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        {/* Child Info with Avatar */}
        <div className="flex items-center gap-5">
          <div
            className={`w-20 h-20 rounded-3xl flex items-center justify-center text-4xl shadow-inner shrink-0 ${
              isFemale
                ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
            }`}
          >
            {isFemale ? "👧" : "👦"}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1
                id="child-detail-name"
                className="text-2xl sm:text-3xl font-extrabold text-zinc-900 dark:text-zinc-50 tracking-tight"
              >
                {child.first_name} {child.last_name}
              </h1>
              <span
                className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                  isFemale
                    ? "bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200"
                    : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200"
                }`}
              >
                {isFemale ? t("children.female") : t("children.male")}
              </span>
            </div>

            <div className="flex items-center gap-3 text-sm flex-wrap text-zinc-600 dark:text-zinc-400">
              <span className="font-semibold text-emerald-800 dark:text-emerald-400">
                🎂 {ageInfo.displayText}
              </span>
              <span>•</span>
              <span>
                {t("common.date")}: {child.date_of_birth}
              </span>
              <span>•</span>
              <span>{gaLabel}</span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3 self-start md:self-center flex-wrap">
          {onShareReportClick && (
            <button
              type="button"
              onClick={onShareReportClick}
              id="child-detail-share-report-button"
              className="h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors shadow-sm"
            >
              <span>📄</span>
              <span>{t("report.share_button")}</span>
            </button>
          )}
          <Link
            href={`/children/edit?id=${child.id}`}
            id="child-detail-edit-button"
            className="h-10 px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors shadow-sm"
          >
            <span>✏️</span>
            <span>{t("child_detail.edit_profile")}</span>
          </Link>
        </div>
      </div>

      {/* Secondary Tags / Indicators */}
      <div className="mt-5 pt-4 border-t border-zinc-100 dark:border-zinc-800/80 flex flex-wrap gap-2 text-xs">
        <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800/70 text-zinc-700 dark:text-zinc-300 font-medium">
          <span>⚖️</span>
          <span>{t("children.birth_weight")}:</span>
          <span className="font-bold">
            {child.birth_weight_kg && child.birth_weight_kg > 0
              ? `${child.birth_weight_kg} kg`
              : t("children.birth_weight_not_recorded")}
          </span>
        </div>

        {child.birth_length_cm && child.birth_length_cm > 0 && (
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800/70 text-zinc-700 dark:text-zinc-300 font-medium">
            <span>📏</span>
            <span>{t("common.height")}:</span>
            <span className="font-bold">{child.birth_length_cm} cm</span>
          </div>
        )}

        <div
          className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-medium ${
            child.malaria_vaccine_area === "yes"
              ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
              : "bg-zinc-100 dark:bg-zinc-800/70 text-zinc-600 dark:text-zinc-400"
          }`}
        >
          <span>🦟</span>
          <span>{t("children.malaria_area_title")}:</span>
          <span className="font-semibold">
            {child.malaria_vaccine_area === "yes"
              ? t("children.status_yes")
              : child.malaria_vaccine_area === "no"
              ? t("children.status_no")
              : t("children.status_unknown")}
          </span>
        </div>

        <div
          className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-medium ${
            child.yellow_fever_area === "yes"
              ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
              : "bg-zinc-100 dark:bg-zinc-800/70 text-zinc-600 dark:text-zinc-400"
          }`}
        >
          <span>🛡️</span>
          <span>{t("children.yellow_fever_title")}:</span>
          <span className="font-semibold">
            {child.yellow_fever_area === "yes"
              ? t("children.status_yes")
              : child.yellow_fever_area === "no"
              ? t("children.status_no")
              : t("children.status_unknown")}
          </span>
        </div>
      </div>
    </div>
  );
}
