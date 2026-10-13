"use client";

/**
 * RecordVisitModal Component — Allows caregiver or healthcare worker to record a clinic welfare checkup.
 */

import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Child } from "@/lib/db/schema";
import type { Database } from "@/lib/db/repositories";
import { VisitService } from "@/lib/db/services/visit";
import { syncAllReminders } from "@/lib/reminders/scheduler";

export interface RecordVisitModalProps {
  child: Child;
  repositories: Database;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function RecordVisitModal({
  child,
  repositories,
  isOpen,
  onClose,
  onSuccess,
}: RecordVisitModalProps) {
  const { t } = useTranslation();

  const today = new Date().toISOString().split("T")[0];

  const [visitDate, setVisitDate] = useState(today);
  const [weightKg, setWeightKg] = useState<string>("");
  const [lengthHeightCm, setLengthHeightCm] = useState<string>("");
  const [lengthMeasuredLying, setLengthMeasuredLying] = useState<boolean>(true);
  const [headCircumferenceCm, setHeadCircumferenceCm] = useState<string>("");
  const [muacCm, setMuacCm] = useState<string>("");
  const [bilateralOedema, setBilateralOedema] = useState<boolean>(false);
  const [clinicalNotes, setClinicalNotes] = useState<string>("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const wt = parseFloat(weightKg);
    const ht = parseFloat(lengthHeightCm);
    const hc = headCircumferenceCm ? parseFloat(headCircumferenceCm) : null;
    const muac = muacCm ? parseFloat(muacCm) : null;

    if (!visitDate) {
      setErrorMsg("Please select a visit date");
      return;
    }
    if (visitDate < child.date_of_birth) {
      setErrorMsg("Visit date cannot be before child's date of birth");
      return;
    }
    if (visitDate > today) {
      setErrorMsg("Visit date cannot be in the future");
      return;
    }
    if (isNaN(wt) || wt < 0.5 || wt > 30) {
      setErrorMsg("Please enter a valid weight between 0.5 kg and 30 kg");
      return;
    }
    if (isNaN(ht) || ht < 30 || ht > 130) {
      setErrorMsg("Please enter a valid length/height between 30 cm and 130 cm");
      return;
    }
    if (hc !== null && (isNaN(hc) || hc < 20 || hc > 55)) {
      setErrorMsg("Head circumference must be between 20 cm and 55 cm");
      return;
    }
    if (muac !== null && (isNaN(muac) || muac < 8 || muac > 20)) {
      setErrorMsg("MUAC must be between 8 cm and 20 cm");
      return;
    }

    try {
      setIsSubmitting(true);
      const visitService = new VisitService(repositories);

      await visitService.addVisitWithAssessment(child.id, {
        visit_date: visitDate,
        weight_kg: wt,
        length_height_cm: ht,
        length_measured_lying: lengthMeasuredLying,
        head_circumference_cm: hc,
        muac_cm: muac,
        bilateral_oedema: bilateralOedema,
        clinical_notes: clinicalNotes.trim() ? clinicalNotes.trim() : null,
      });

      // Re-sync local reminder schedules
      await syncAllReminders(repositories).catch(() => {});

      onSuccess();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      id="record-visit-modal-backdrop"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in"
    >
      <div
        id="record-visit-modal"
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl my-8 flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="p-6 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">📋</span>
            <div>
              <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-tight">
                {t("child_detail.visit_modal_title")}
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {child.first_name} {child.last_name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
          >
            ✕
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold">
              ⚠️ {errorMsg}
            </div>
          )}

          {/* Visit Date */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
              {t("child_detail.visit_date")} *
            </label>
            <input
              type="date"
              id="visit-input-date"
              value={visitDate}
              max={today}
              min={child.date_of_birth}
              onChange={(e) => setVisitDate(e.target.value)}
              required
              className="w-full h-11 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
            />
          </div>

          {/* Weight & Length Row */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                {t("common.weight")} (kg) *
              </label>
              <input
                type="number"
                step="0.01"
                id="visit-input-weight"
                placeholder="e.g. 5.4"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                required
                className="w-full h-11 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                {t("common.height")} (cm) *
              </label>
              <input
                type="number"
                step="0.1"
                id="visit-input-height"
                placeholder="e.g. 58.5"
                value={lengthHeightCm}
                onChange={(e) => setLengthHeightCm(e.target.value)}
                required
                className="w-full h-11 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Lying down measurement posture */}
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800">
            <input
              type="checkbox"
              id="visit-input-lying"
              checked={lengthMeasuredLying}
              onChange={(e) => setLengthMeasuredLying(e.target.checked)}
              className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-zinc-300 dark:border-zinc-700"
            />
            <label
              htmlFor="visit-input-lying"
              className="text-xs text-zinc-700 dark:text-zinc-300 font-medium select-none cursor-pointer"
            >
              {t("child_detail.measured_lying")}
            </label>
          </div>

          {/* Head Circumference & MUAC */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                {t("common.head_circumference")} (cm)
              </label>
              <input
                type="number"
                step="0.1"
                id="visit-input-head"
                placeholder="e.g. 38.0"
                value={headCircumferenceCm}
                onChange={(e) => setHeadCircumferenceCm(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                {t("common.muac")} (cm)
              </label>
              <input
                type="number"
                step="0.1"
                id="visit-input-muac"
                placeholder="e.g. 13.5"
                value={muacCm}
                onChange={(e) => setMuacCm(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Bilateral Oedema Warning Checkbox */}
          <div
            className={`p-3.5 rounded-2xl border transition-colors ${
              bilateralOedema
                ? "bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800"
                : "bg-zinc-50 dark:bg-zinc-800/50 border-zinc-200/80 dark:border-zinc-800"
            }`}
          >
            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                id="visit-input-oedema"
                checked={bilateralOedema}
                onChange={(e) => setBilateralOedema(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded text-rose-600 focus:ring-rose-500 border-zinc-300 dark:border-zinc-700"
              />
              <div className="space-y-1">
                <label
                  htmlFor="visit-input-oedema"
                  className="text-xs font-bold text-zinc-900 dark:text-zinc-100 select-none cursor-pointer block"
                >
                  {t("child_detail.bilateral_oedema")}
                </label>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-tight">
                  {t("child_detail.oedema_help")}
                </p>
              </div>
            </div>
          </div>

          {/* Clinical Notes */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
              {t("child_detail.notes")}
            </label>
            <textarea
              id="visit-input-notes"
              rows={2}
              placeholder="e.g. Feeding well, exclusive breastfeeding, mild cold"
              value={clinicalNotes}
              onChange={(e) => setClinicalNotes(e.target.value)}
              className="w-full p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:ring-2 focus:ring-emerald-600 focus:outline-none resize-none"
            />
          </div>

          {/* Action buttons */}
          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
            >
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              id="record-visit-submit-btn"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold shadow-sm shadow-emerald-900/20 transition flex items-center gap-1.5"
            >
              {isSubmitting ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <span>✓</span>
                  <span>{t("common.save")}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
