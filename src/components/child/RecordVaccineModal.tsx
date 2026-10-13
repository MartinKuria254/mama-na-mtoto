"use client";

/**
 * Record a vaccine dose. Reuses KEPI validateAdministeredDate:
 * warnings are shown (with a see-a-health-worker prompt) and do not block save,
 * except duplicate records which cannot be stored twice.
 */

import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Child } from "@/lib/db/schema";
import type { Database } from "@/lib/db/repositories";
import { ImmunizationService } from "@/lib/db/services/immunization";
import { getKepiSchedule } from "@/lib/kepi/schedule";
import { validateAdministeredDate } from "@/lib/kepi/status";
import type { AdministeredRecord, VaccineChild } from "@/lib/kepi/types";
import { syncAllReminders } from "@/lib/reminders/scheduler";
import { HealthWorkerPrompt } from "@/components/health/HealthWorkerPrompt";

export interface RecordVaccineModalProps {
  child: Child;
  repositories: Database;
  initialDoseCode: string | null;
  initialDoseNumber: number | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (warnings?: string[]) => void;
}

const inputClass =
  "w-full min-h-12 px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-base focus:ring-2 focus:ring-emerald-600 focus:outline-none";

export function RecordVaccineModal({
  child,
  repositories,
  initialDoseCode,
  initialDoseNumber,
  isOpen,
  onClose,
  onSuccess,
}: RecordVaccineModalProps) {
  const { t } = useTranslation();
  const schedule = getKepiSchedule();
  const today = new Date().toISOString().split("T")[0];

  const [selectedCode, setSelectedCode] = useState<string>(initialDoseCode || "BCG");
  const [doseNumber, setDoseNumber] = useState<number>(initialDoseNumber ?? 1);
  const [dateAdministered, setDateAdministered] = useState<string>(today);
  const [facilityName, setFacilityName] = useState<string>("");
  const [batchNumber, setBatchNumber] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [existingRecords, setExistingRecords] = useState<AdministeredRecord[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialDoseCode) {
      setSelectedCode(initialDoseCode);
      const doseDef = schedule.doses.find((d) => d.code === initialDoseCode);
      if (doseDef) {
        setDoseNumber(doseDef.dose_number);
      }
    }
  }, [initialDoseCode, schedule.doses]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    repositories.immunizations.findByChildId(child.id).then((rows) => {
      if (cancelled) return;
      setExistingRecords(
        rows.map((r) => ({
          vaccine_code: r.vaccine_code,
          date_administered: r.date_administered,
        }))
      );
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, child.id, repositories]);

  const vaccineChild: VaccineChild = useMemo(
    () => ({
      id: child.id,
      date_of_birth: child.date_of_birth,
      sex: child.sex,
      malaria_vaccine_area: child.malaria_vaccine_area,
      yellow_fever_area: child.yellow_fever_area,
      first_name: child.first_name,
    }),
    [child]
  );

  const warnings = useMemo(() => {
    if (!dateAdministered || !selectedCode) return [];
    return validateAdministeredDate(
      vaccineChild,
      selectedCode,
      dateAdministered,
      existingRecords,
      today
    );
  }, [vaccineChild, selectedCode, dateAdministered, existingRecords, today]);

  if (!isOpen) return null;

  const handleDoseChange = (code: string) => {
    setSelectedCode(code);
    const doseDef = schedule.doses.find((d) => d.code === code);
    if (doseDef) {
      setDoseNumber(doseDef.dose_number);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedCode) {
      setErrorMsg(t("child_detail.select_dose"));
      return;
    }
    if (!dateAdministered) {
      setErrorMsg(t("common.date"));
      return;
    }

    try {
      setIsSubmitting(true);
      const immService = new ImmunizationService(repositories);
      const result = await immService.recordDose(
        child.id,
        selectedCode,
        doseNumber,
        dateAdministered,
        batchNumber.trim() ? batchNumber.trim() : undefined,
        facilityName.trim() ? facilityName.trim() : undefined,
        notes.trim() ? notes.trim() : undefined
      );

      await syncAllReminders(repositories).catch(() => {});
      onSuccess(result.warnings);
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
      id="record-vaccine-modal-backdrop"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        id="record-vaccine-modal"
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl my-8 flex flex-col max-h-[90vh]"
      >
        <div className="p-6 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl" aria-hidden>
              💉
            </span>
            <div>
              <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-tight">
                {t("child_detail.record_vaccine_title")}
              </h3>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {child.first_name} {child.last_name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-11 min-h-11 rounded-full flex items-center justify-center text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            aria-label={t("common.cancel")}
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-sm font-semibold">
              {errorMsg}
            </div>
          )}

          {warnings.length > 0 && (
            <HealthWorkerPrompt messages={warnings.map((w) => w.message)} />
          )}

          <div className="space-y-1">
            <label htmlFor="vaccine-select-dose" className="text-sm font-bold text-zinc-700 dark:text-zinc-300">
              {t("child_detail.select_dose")}
            </label>
            <select
              id="vaccine-select-dose"
              value={selectedCode}
              onChange={(e) => handleDoseChange(e.target.value)}
              className={inputClass}
            >
              {schedule.doses.map((dose) => (
                <option key={dose.code} value={dose.code}>
                  {t(`vaccines.${dose.code}`, { defaultValue: dose.name })}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="vaccine-input-date" className="text-sm font-bold text-zinc-700 dark:text-zinc-300">
              {t("common.date")}
            </label>
            <input
              type="date"
              id="vaccine-input-date"
              value={dateAdministered}
              onChange={(e) => setDateAdministered(e.target.value)}
              required
              className={inputClass}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="vaccine-input-facility" className="text-sm font-bold text-zinc-700 dark:text-zinc-300">
              {t("child_detail.facility_name")}
            </label>
            <input
              type="text"
              id="vaccine-input-facility"
              value={facilityName}
              onChange={(e) => setFacilityName(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="vaccine-input-batch" className="text-sm font-bold text-zinc-700 dark:text-zinc-300">
              {t("child_detail.batch_number")}
            </label>
            <input
              type="text"
              id="vaccine-input-batch"
              value={batchNumber}
              onChange={(e) => setBatchNumber(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="vaccine-input-notes" className="text-sm font-bold text-zinc-700 dark:text-zinc-300">
              {t("child_detail.notes")}
            </label>
            <textarea
              id="vaccine-input-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={`${inputClass} py-3 resize-none`}
            />
          </div>

          <div className="pt-2 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="min-h-12 rounded-xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-sm font-semibold"
            >
              {t("common.cancel")}
            </button>
            <button
              type="submit"
              id="record-vaccine-submit-btn"
              disabled={isSubmitting}
              className="min-h-12 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
            >
              {isSubmitting ? t("common.save") : t("common.save")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
