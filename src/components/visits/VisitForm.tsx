"use client";

/**
 * VisitForm Component — Full measurement entry form with live plausibility checks,
 * the lying vs. standing question, and save orchestration via addVisitWithAssessment.
 */

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import type { Child } from "@/lib/db/schema";
import type { Database } from "@/lib/db/repositories";
import { VisitService } from "@/lib/db/services/visit";
import { syncAllReminders } from "@/lib/reminders/scheduler";
import { formatChildAge } from "@/lib/utils/formatAge";
import {
  evaluateLivePlausibility,
  type LivePlausibilityResult,
} from "@/lib/growth/livePlausibility";

export interface VisitFormProps {
  child: Child;
  repositories: Database;
  onSuccess?: () => void;
  onCancel?: () => void;
}

export function VisitForm({
  child,
  repositories,
  onSuccess,
  onCancel,
}: VisitFormProps) {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const locale = (i18n.language === "sw" ? "sw" : "en") as "en" | "sw";

  const today = new Date().toISOString().split("T")[0];

  // Form Fields
  const [visitDate, setVisitDate] = useState<string>(today);
  const [weightKg, setWeightKg] = useState<string>("");
  const [lengthHeightCm, setLengthHeightCm] = useState<string>("");
  // Default lying down: if child < 2 years (under 731 days), lying down is standard
  const [measuredLying, setMeasuredLying] = useState<boolean>(true);
  const [headCircumferenceCm, setHeadCircumferenceCm] = useState<string>("");
  const [muacCm, setMuacCm] = useState<string>("");
  const [bilateralOedema, setBilateralOedema] = useState<boolean>(false);
  const [clinicalNotes, setClinicalNotes] = useState<string>("");

  // Plausibility state
  const [plausibility, setPlausibility] = useState<LivePlausibilityResult | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Formatted child age at visit date
  const ageAtVisit = formatChildAge(child.date_of_birth, locale, visitDate || today);

  // Run live plausibility checks whenever measurements change
  const runPlausibilityCheck = useCallback(async () => {
    const wt = weightKg ? parseFloat(weightKg) : null;
    const ht = lengthHeightCm ? parseFloat(lengthHeightCm) : null;
    const hc = headCircumferenceCm ? parseFloat(headCircumferenceCm) : null;
    const muac = muacCm ? parseFloat(muacCm) : null;

    const res = await evaluateLivePlausibility({
      child,
      visitDate,
      weightKg: isNaN(wt as number) ? null : wt,
      lengthHeightCm: isNaN(ht as number) ? null : ht,
      lengthMeasuredLying: measuredLying,
      headCircumferenceCm: isNaN(hc as number) ? null : hc,
      muacCm: isNaN(muac as number) ? null : muac,
      bilateralOedema,
    });

    setPlausibility(res);
  }, [
    child,
    visitDate,
    weightKg,
    lengthHeightCm,
    measuredLying,
    headCircumferenceCm,
    muacCm,
    bilateralOedema,
  ]);

  useEffect(() => {
    runPlausibilityCheck();
  }, [runPlausibilityCheck]);

  // Set default posture appropriately when visitDate changes
  useEffect(() => {
    if (plausibility) {
      if (plausibility.postureRecommendation.recommended === "standing") {
        setMeasuredLying(false);
      } else {
        setMeasuredLying(true);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visitDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const wt = parseFloat(weightKg);
    const ht = parseFloat(lengthHeightCm);
    const hc = headCircumferenceCm ? parseFloat(headCircumferenceCm) : null;
    const muac = muacCm ? parseFloat(muacCm) : null;

    if (!visitDate) {
      setSubmitError("Please select a visit date");
      return;
    }
    if (visitDate < child.date_of_birth) {
      setSubmitError("Visit date cannot be before child's date of birth");
      return;
    }
    if (visitDate > today) {
      setSubmitError("Visit date cannot be in the future");
      return;
    }
    if (isNaN(wt) || wt < 0.5 || wt > 30) {
      setSubmitError("Please enter a valid weight between 0.5 and 30 kg");
      return;
    }
    if (isNaN(ht) || ht < 30 || ht > 130) {
      setSubmitError("Please enter a valid length/height between 30 and 130 cm");
      return;
    }

    try {
      setIsSubmitting(true);
      const visitService = new VisitService(repositories);

      // Save visit and calculate indicators through addVisitWithAssessment
      await visitService.addVisitWithAssessment(child.id, {
        visit_date: visitDate,
        weight_kg: wt,
        length_height_cm: ht,
        length_measured_lying: measuredLying,
        head_circumference_cm: hc,
        muac_cm: muac,
        bilateral_oedema: bilateralOedema,
        clinical_notes: clinicalNotes.trim() ? clinicalNotes.trim() : null,
      });

      // Synchronize reminder notifications
      await syncAllReminders(repositories).catch(() => {});

      if (onSuccess) {
        onSuccess();
      } else {
        router.push(`/child?id=${child.id}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setSubmitError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = () => {
    if (onCancel) {
      onCancel();
    } else {
      router.back();
    }
  };

  return (
    <form
      id="visit-entry-form"
      onSubmit={handleSubmit}
      className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6"
    >
      {/* Child Summary Context */}
      <div className="flex items-center justify-between pb-5 border-b border-zinc-100 dark:border-zinc-800">
        <div className="flex items-center gap-3.5">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shrink-0 ${
              child.sex === "female"
                ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700"
                : "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800"
            }`}
          >
            {child.sex === "female" ? "👧" : "👦"}
          </div>
          <div>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-tight">
              {child.first_name} {child.last_name}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {t("common.age")} at visit: <span className="font-semibold text-emerald-800 dark:text-emerald-400">{ageAtVisit.displayText}</span> • DOB: {child.date_of_birth}
            </p>
          </div>
        </div>

        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
          MOH 216 Checkup
        </span>
      </div>

      {/* Global Error Banner */}
      {submitError && (
        <div
          id="visit-form-error-banner"
          className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-4 text-xs font-semibold text-rose-800 dark:text-rose-200 flex items-center gap-2"
        >
          <span>⚠️</span>
          <span>{submitError}</span>
        </div>
      )}

      {/* Live Plausibility & Posture Warnings */}
      {plausibility && plausibility.warnings.length > 0 && (
        <div id="visit-form-plausibility-warnings" className="space-y-2">
          {plausibility.warnings.map((w, idx) => {
            const isCritical = w.severity === "critical";
            const isWarning = w.severity === "warning";
            const borderClass = isCritical
              ? "bg-rose-50 border-rose-300 text-rose-900 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200"
              : isWarning
              ? "bg-amber-50 border-amber-300 text-amber-900 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200"
              : "bg-sky-50 border-sky-300 text-sky-900 dark:bg-sky-950/40 dark:border-sky-800 dark:text-sky-200";

            return (
              <div
                key={idx}
                className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 ${borderClass}`}
              >
                <span className="text-base shrink-0">
                  {isCritical ? "🚨" : isWarning ? "⚠️" : "ℹ️"}
                </span>
                <div className="space-y-0.5">
                  <span className="font-bold block">{w.message}</span>
                  {w.detail && <p className="text-[11px] opacity-90">{w.detail}</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 1. Visit Date Field */}
      <div className="space-y-1.5">
        <label
          htmlFor="visit-date-input"
          className="text-xs font-bold text-zinc-800 dark:text-zinc-200 block"
        >
          {t("child_detail.visit_date")} *
        </label>
        <input
          type="date"
          id="visit-date-input"
          value={visitDate}
          max={today}
          min={child.date_of_birth}
          onChange={(e) => setVisitDate(e.target.value)}
          required
          className="w-full h-12 px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
        />
      </div>

      {/* 2. Weight and Length/Height */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Weight */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="visit-weight-input"
              className="text-xs font-bold text-zinc-800 dark:text-zinc-200"
            >
              ⚖️ {t("common.weight")} (kg) *
            </label>
            <span className="text-[11px] text-zinc-400">0.5 – 30.0 kg</span>
          </div>
          <input
            type="number"
            step="0.01"
            id="visit-weight-input"
            placeholder="e.g. 6.25"
            value={weightKg}
            onChange={(e) => setWeightKg(e.target.value)}
            required
            className="w-full h-12 px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
          />
        </div>

        {/* Height / Length */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="visit-height-input"
              className="text-xs font-bold text-zinc-800 dark:text-zinc-200"
            >
              📏 {t("common.height")} (cm) *
            </label>
            <span className="text-[11px] text-zinc-400">30.0 – 130.0 cm</span>
          </div>
          <input
            type="number"
            step="0.1"
            id="visit-height-input"
            placeholder="e.g. 62.5"
            value={lengthHeightCm}
            onChange={(e) => setLengthHeightCm(e.target.value)}
            required
            className="w-full h-12 px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
          />
        </div>
      </div>

      {/* 3. Lying vs. Standing Question (MOH 216 / WHO Standard) */}
      <div
        id="visit-posture-section"
        className="p-5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <label className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
            How was length/height measured? *
          </label>
          <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-400">
            {plausibility?.postureRecommendation.recommended === "lying"
              ? "Recommended: Lying down (under 2 years)"
              : "Recommended: Standing (2 years and older)"}
          </span>
        </div>

        {/* Radio Options */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            id="posture-lying-btn"
            onClick={() => setMeasuredLying(true)}
            className={`p-3.5 rounded-xl border text-left transition flex items-center justify-between ${
              measuredLying
                ? "bg-white dark:bg-zinc-800 border-emerald-600 dark:border-emerald-500 shadow-xs ring-2 ring-emerald-600/20"
                : "bg-zinc-100/60 dark:bg-zinc-900/60 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-white"
            }`}
          >
            <div className="space-y-0.5">
              <span className="text-xs font-bold block text-zinc-900 dark:text-zinc-100">
                🛌 Lying down (Recumbent)
              </span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                Standard for infants under 2 years
              </span>
            </div>
            {measuredLying && (
              <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold">
                ✓
              </span>
            )}
          </button>

          <button
            type="button"
            id="posture-standing-btn"
            onClick={() => setMeasuredLying(false)}
            className={`p-3.5 rounded-xl border text-left transition flex items-center justify-between ${
              !measuredLying
                ? "bg-white dark:bg-zinc-800 border-emerald-600 dark:border-emerald-500 shadow-xs ring-2 ring-emerald-600/20"
                : "bg-zinc-100/60 dark:bg-zinc-900/60 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-white"
            }`}
          >
            <div className="space-y-0.5">
              <span className="text-xs font-bold block text-zinc-900 dark:text-zinc-100">
                🚶 Standing up (Standing Height)
              </span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                Standard for children 2 years and older
              </span>
            </div>
            {!measuredLying && (
              <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold">
                ✓
              </span>
            )}
          </button>
        </div>

        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 italic">
          💡 If a child’s posture differs from the age convention, WHO standards automatically apply a 0.7 cm spinal compression correction to ensure clinical accuracy.
        </p>
      </div>

      {/* 4. Optional Measurements (Head Circumference & MUAC) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Head Circumference */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="visit-head-input"
              className="text-xs font-bold text-zinc-800 dark:text-zinc-200"
            >
              🧠 {t("common.head_circumference")} (cm)
            </label>
            <span className="text-[11px] text-zinc-400">Optional • 20–55 cm</span>
          </div>
          <input
            type="number"
            step="0.1"
            id="visit-head-input"
            placeholder="e.g. 41.2"
            value={headCircumferenceCm}
            onChange={(e) => setHeadCircumferenceCm(e.target.value)}
            className="w-full h-12 px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
          />
        </div>

        {/* MUAC */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="visit-muac-input"
              className="text-xs font-bold text-zinc-800 dark:text-zinc-200"
            >
              💪 {t("common.muac")} (cm)
            </label>
            <span className="text-[11px] text-zinc-400">Optional • 8–20 cm</span>
          </div>
          <input
            type="number"
            step="0.1"
            id="visit-muac-input"
            placeholder="e.g. 13.8"
            value={muacCm}
            onChange={(e) => setMuacCm(e.target.value)}
            className="w-full h-12 px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
          />
        </div>
      </div>

      {/* 5. Bilateral Pitting Oedema Check */}
      <div
        id="visit-oedema-section"
        className={`p-4 rounded-2xl border transition-colors ${
          bilateralOedema
            ? "bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800"
            : "bg-zinc-50 dark:bg-zinc-800/40 border-zinc-200 dark:border-zinc-800"
        }`}
      >
        <div className="flex items-start gap-3">
          <input
            type="checkbox"
            id="visit-oedema-checkbox"
            checked={bilateralOedema}
            onChange={(e) => setBilateralOedema(e.target.checked)}
            className="w-5 h-5 mt-0.5 rounded text-rose-600 focus:ring-rose-500 border-zinc-300 dark:border-zinc-700"
          />
          <div className="space-y-1">
            <label
              htmlFor="visit-oedema-checkbox"
              className="text-xs font-bold text-zinc-900 dark:text-zinc-100 select-none cursor-pointer block"
            >
              {t("child_detail.bilateral_oedema")}
            </label>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
              {t("child_detail.oedema_help")}
            </p>
          </div>
        </div>
      </div>

      {/* 6. Clinical Notes */}
      <div className="space-y-1.5">
        <label
          htmlFor="visit-notes-input"
          className="text-xs font-bold text-zinc-800 dark:text-zinc-200 block"
        >
          {t("child_detail.notes")}
        </label>
        <textarea
          id="visit-notes-input"
          rows={3}
          placeholder="e.g. Child feeding vigorously, complementary feeding ongoing, normal motor milestones"
          value={clinicalNotes}
          onChange={(e) => setClinicalNotes(e.target.value)}
          className="w-full p-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none resize-none"
        />
      </div>

      {/* Action Buttons */}
      <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={handleCancel}
          disabled={isSubmitting}
          className="px-5 py-3 rounded-xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs sm:text-sm font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
        >
          {t("common.cancel")}
        </button>

        <button
          type="submit"
          id="visit-form-submit-button"
          disabled={isSubmitting}
          className="px-6 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-semibold shadow-sm shadow-emerald-900/20 transition flex items-center gap-2"
        >
          {isSubmitting ? (
            <>
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>Saving Visit...</span>
            </>
          ) : (
            <>
              <span>✓</span>
              <span>Save Clinic Visit</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
