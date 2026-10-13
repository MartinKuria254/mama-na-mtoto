"use client";

/**
 * ChildCard Component — Displays a child's summary card in the Child List.
 */

import React from "react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import type { Child } from "@/lib/db/schema";
import { formatChildAge } from "@/lib/utils/formatAge";

export interface ChildCardProps {
  child: Child;
  onEdit: (child: Child) => void;
  onDelete: (child: Child) => void;
}

export function ChildCard({ child, onEdit, onDelete }: ChildCardProps) {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language === "sw" ? "sw" : "en") as "en" | "sw";

  const ageInfo = formatChildAge(child.date_of_birth, locale);
  const isFemale = child.sex === "female";

  // Gestational age categorization
  const gaWeeks = child.gestational_age_weeks;
  let gaLabel = t("children.full_term", { weeks: gaWeeks });
  if (gaWeeks < 37) {
    gaLabel = t("children.preterm", { weeks: gaWeeks });
  } else if (gaWeeks > 42) {
    gaLabel = t("children.post_term", { weeks: gaWeeks });
  }

  return (
    <div
      id={`child-card-${child.id}`}
      className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-5 sm:p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-5 relative overflow-hidden group"
    >
      {/* Top accent line */}
      <div
        className={`absolute top-0 left-0 right-0 h-1.5 ${
          isFemale
            ? "bg-gradient-to-r from-rose-400 to-pink-500"
            : "bg-gradient-to-r from-sky-400 to-blue-500"
        }`}
      />

      {/* Main Info */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3.5">
          {/* Avatar */}
          <div
            className={`w-14 h-14 rounded-2xl flex items-center justify-center text-2xl font-bold shrink-0 ${
              isFemale
                ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                : "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
            }`}
          >
            {isFemale ? "👧" : "👦"}
          </div>

          {/* Name & Age */}
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-tight">
                {child.first_name} {child.last_name}
              </h3>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  isFemale
                    ? "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200"
                    : "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200"
                }`}
              >
                {isFemale ? t("children.female") : t("children.male")}
              </span>
            </div>

            <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-400 mt-0.5">
              {ageInfo.displayText}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {t("common.date")}: {child.date_of_birth}
            </p>
          </div>
        </div>

        {/* Quick Action Menu */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            id={`child-card-edit-${child.id}`}
            onClick={() => onEdit(child)}
            title={t("common.edit")}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-zinc-800 transition-colors"
          >
            ✏️
          </button>
          <button
            type="button"
            id={`child-card-delete-${child.id}`}
            onClick={() => onDelete(child)}
            title={t("common.delete")}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-zinc-800 transition-colors"
          >
            🗑️
          </button>
        </div>
      </div>

      {/* Measurements Row */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/60 p-2.5 border border-zinc-100 dark:border-zinc-800">
          <span className="text-zinc-500 dark:text-zinc-400 block text-[11px]">
            {t("children.birth_weight")}
          </span>
          <span className="font-semibold text-zinc-800 dark:text-zinc-200">
            {child.birth_weight_kg && child.birth_weight_kg > 0
              ? `${child.birth_weight_kg} kg`
              : t("children.birth_weight_not_recorded")}
          </span>
        </div>

        <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/60 p-2.5 border border-zinc-100 dark:border-zinc-800">
          <span className="text-zinc-500 dark:text-zinc-400 block text-[11px]">
            {t("children.gestational_age")}
          </span>
          <span className="font-semibold text-zinc-800 dark:text-zinc-200">
            {gaLabel}
          </span>
        </div>
      </div>

      {/* Regional Vaccine Applicability Chips */}
      <div className="space-y-1.5 pt-1 border-t border-zinc-100 dark:border-zinc-800 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-zinc-500 dark:text-zinc-400 text-[11px] flex items-center gap-1">
            <span>🦟</span> {t("children.malaria_area_title")}
          </span>
          <span
            className={`font-medium px-2 py-0.5 rounded-md text-[11px] ${
              child.malaria_vaccine_area === "yes"
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                : child.malaria_vaccine_area === "no"
                ? "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
            }`}
          >
            {child.malaria_vaccine_area === "yes"
              ? `✓ ${t("children.status_yes")}`
              : child.malaria_vaccine_area === "no"
              ? `✕ ${t("children.status_no")}`
              : `? ${t("children.status_unknown")}`}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-zinc-500 dark:text-zinc-400 text-[11px] flex items-center gap-1">
            <span>🛡️</span> {t("children.yellow_fever_title")}
          </span>
          <span
            className={`font-medium px-2 py-0.5 rounded-md text-[11px] ${
              child.yellow_fever_area === "yes"
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                : child.yellow_fever_area === "no"
                ? "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
            }`}
          >
            {child.yellow_fever_area === "yes"
              ? `✓ ${t("children.status_yes")}`
              : child.yellow_fever_area === "no"
              ? `✕ ${t("children.status_no")}`
              : `? ${t("children.status_unknown")}`}
          </span>
        </div>
      </div>

      {/* Primary Action Button */}
      <div className="pt-1">
        <Link
          href={`/child?id=${child.id}`}
          id={`child-card-view-${child.id}`}
          className="w-full h-11 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-900 font-medium text-sm flex items-center justify-center gap-2 transition-all shadow-sm"
        >
          <span>📖</span>
          <span>{t("children.view_profile")}</span>
        </Link>
      </div>
    </div>
  );
}
