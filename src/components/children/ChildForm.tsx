"use client";

/**
 * ChildForm Component — Add or Edit Child Profile.
 *
 * Captures:
 * - First Name and Last Name
 * - Sex (male / female)
 * - Date of birth (ISO YYYY-MM-DD, max today)
 * - Optional Birth Weight (kg)
 * - Optional Gestational Age (weeks, default 40)
 * - Plain-language regional vaccine applicability questions:
 *   - Malaria vaccine area (Western Kenya & Lake Basin endemic counties)
 *   - Yellow Fever area (Rift Valley endemic counties)
 */

import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Child } from "@/lib/db/schema";
import type { CreateChildInput } from "@/lib/db/repositories/children";

export interface ChildFormProps {
  initialData?: Child | null;
  onSave: (childData: CreateChildInput) => Promise<void>;
  onCancel: () => void;
  isSubmitting?: boolean;
}

export function ChildForm({
  initialData,
  onSave,
  onCancel,
  isSubmitting = false,
}: ChildFormProps) {
  const { t } = useTranslation();
  const isEditing = Boolean(initialData);

  const [firstName, setFirstName] = useState(initialData?.first_name || "");
  const [lastName, setLastName] = useState(initialData?.last_name || "");
  const [sex, setSex] = useState<"male" | "female">(initialData?.sex || "female");
  const [dob, setDob] = useState(initialData?.date_of_birth || "");
  const [birthWeight, setBirthWeight] = useState<string>(
    initialData?.birth_weight_kg && initialData.birth_weight_kg > 0
      ? String(initialData.birth_weight_kg)
      : ""
  );
  const [gestationalAge, setGestationalAge] = useState<string>(
    initialData?.gestational_age_weeks && initialData.gestational_age_weeks > 0
      ? String(initialData.gestational_age_weeks)
      : ""
  );
  const [malariaArea, setMalariaArea] = useState<"yes" | "no" | "unknown">(
    initialData?.malaria_vaccine_area || "unknown"
  );
  const [yellowFeverArea, setYellowFeverArea] = useState<"yes" | "no" | "unknown">(
    initialData?.yellow_fever_area || "unknown"
  );

  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [saveError, setSaveError] = useState<string | null>(null);

  const todayIso = new Date().toISOString().split("T")[0];

  const validate = (): boolean => {
    const newErrors: { [key: string]: string } = {};

    if (!firstName.trim()) {
      newErrors.firstName = t("children.error_first_name");
    }

    if (!lastName.trim()) {
      newErrors.lastName = t("children.error_last_name");
    }

    if (!dob) {
      newErrors.dob = t("children.error_dob");
    } else if (dob > todayIso) {
      newErrors.dob = t("children.error_dob_future");
    }

    if (birthWeight.trim()) {
      const weightNum = parseFloat(birthWeight);
      if (isNaN(weightNum) || weightNum < 0.5 || weightNum > 10) {
        newErrors.birthWeight = t("children.error_weight");
      }
    }

    if (gestationalAge.trim()) {
      const gaNum = parseInt(gestationalAge, 10);
      if (isNaN(gaNum) || gaNum < 20 || gaNum > 45) {
        newErrors.gestationalAge = t("children.error_gestational");
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);

    if (!validate()) {
      return;
    }

    try {
      const weightVal = birthWeight.trim() ? parseFloat(birthWeight) : 0;
      const gaVal = gestationalAge.trim() ? parseInt(gestationalAge, 10) : 40;

      const payload: CreateChildInput = {
        id: initialData?.id || crypto.randomUUID(),
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        sex,
        date_of_birth: dob,
        birth_weight_kg: weightVal,
        gestational_age_weeks: gaVal,
        birth_length_cm: initialData?.birth_length_cm ?? null,
        birth_head_circumference_cm: initialData?.birth_head_circumference_cm ?? null,
        malaria_vaccine_area: malariaArea,
        yellow_fever_area: yellowFeverArea,
      };

      await onSave(payload);
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full max-w-2xl mx-auto bg-white dark:bg-zinc-900 border border-emerald-900/10 dark:border-zinc-800 rounded-3xl p-6 md:p-8 shadow-xl shadow-emerald-950/5 space-y-8"
      noValidate
      id="child-form"
    >
      {/* Header */}
      <div className="border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          {isEditing
            ? t("children.edit_child_title")
            : t("children.add_child_title")}
        </h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          {t("children.add_child_subtitle")}
        </p>
      </div>

      {saveError && (
        <div
          id="child-form-save-error"
          className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 p-4 text-sm text-rose-800 dark:text-rose-200"
        >
          {saveError}
        </div>
      )}

      {/* Basic Demographics */}
      <div className="space-y-6">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-400">
          1. Basic Information
        </h3>

        {/* First & Last Name */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="child-form-first-name"
              className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              {t("children.first_name")} <span className="text-rose-500">*</span>
            </label>
            <input
              id="child-form-first-name"
              type="text"
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder={t("children.first_name_placeholder")}
              className={`w-full h-12 px-4 rounded-xl border bg-zinc-50 dark:bg-zinc-800/60 text-zinc-900 dark:text-zinc-50 placeholder-zinc-400 focus:outline-none focus:ring-2 transition-all ${
                errors.firstName
                  ? "border-rose-500 focus:ring-rose-500/30"
                  : "border-zinc-300 dark:border-zinc-700 focus:border-emerald-600 focus:ring-emerald-500/20"
              }`}
            />
            {errors.firstName && (
              <p
                id="error-first-name"
                className="mt-1 text-xs text-rose-600 dark:text-rose-400"
              >
                {errors.firstName}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="child-form-last-name"
              className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              {t("children.last_name")} <span className="text-rose-500">*</span>
            </label>
            <input
              id="child-form-last-name"
              type="text"
              required
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder={t("children.last_name_placeholder")}
              className={`w-full h-12 px-4 rounded-xl border bg-zinc-50 dark:bg-zinc-800/60 text-zinc-900 dark:text-zinc-50 placeholder-zinc-400 focus:outline-none focus:ring-2 transition-all ${
                errors.lastName
                  ? "border-rose-500 focus:ring-rose-500/30"
                  : "border-zinc-300 dark:border-zinc-700 focus:border-emerald-600 focus:ring-emerald-500/20"
              }`}
            />
            {errors.lastName && (
              <p
                id="error-last-name"
                className="mt-1 text-xs text-rose-600 dark:text-rose-400"
              >
                {errors.lastName}
              </p>
            )}
          </div>
        </div>

        {/* Sex Selection */}
        <div>
          <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
            {t("children.sex")} <span className="text-rose-500">*</span>
          </label>
          <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Child sex">
            <button
              type="button"
              id="child-form-sex-female"
              onClick={() => setSex("female")}
              className={`h-13 px-4 rounded-2xl border flex items-center justify-center gap-3 font-medium transition-all ${
                sex === "female"
                  ? "bg-rose-50 border-rose-500 text-rose-800 dark:bg-rose-950/40 dark:border-rose-600 dark:text-rose-200 shadow-sm ring-2 ring-rose-400/20"
                  : "bg-zinc-50 dark:bg-zinc-800/50 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              }`}
            >
              <span className="text-xl">👧</span>
              <span>{t("children.female")}</span>
            </button>

            <button
              type="button"
              id="child-form-sex-male"
              onClick={() => setSex("male")}
              className={`h-13 px-4 rounded-2xl border flex items-center justify-center gap-3 font-medium transition-all ${
                sex === "male"
                  ? "bg-sky-50 border-sky-500 text-sky-800 dark:bg-sky-950/40 dark:border-sky-600 dark:text-sky-200 shadow-sm ring-2 ring-sky-400/20"
                  : "bg-zinc-50 dark:bg-zinc-800/50 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              }`}
            >
              <span className="text-xl">👦</span>
              <span>{t("children.male")}</span>
            </button>
          </div>
        </div>

        {/* Date of Birth */}
        <div>
          <label
            htmlFor="child-form-dob"
            className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
          >
            {t("children.date_of_birth")} <span className="text-rose-500">*</span>
          </label>
          <input
            id="child-form-dob"
            type="date"
            max={todayIso}
            required
            value={dob}
            onChange={(e) => setDob(e.target.value)}
            className={`w-full h-12 px-4 rounded-xl border bg-zinc-50 dark:bg-zinc-800/60 text-zinc-900 dark:text-zinc-50 focus:outline-none focus:ring-2 transition-all ${
              errors.dob
                ? "border-rose-500 focus:ring-rose-500/30"
                : "border-zinc-300 dark:border-zinc-700 focus:border-emerald-600 focus:ring-emerald-500/20"
            }`}
          />
          {errors.dob && (
            <p id="error-dob" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
              {errors.dob}
            </p>
          )}
        </div>
      </div>

      {/* Birth Measurements (Optional) */}
      <div className="space-y-6 pt-4 border-t border-zinc-200 dark:border-zinc-800">
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-400">
            2. Birth Measurements (Optional)
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            You can find these on page 1 of your MOH 216 Child Health Handbook.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Birth Weight */}
          <div>
            <label
              htmlFor="child-form-birth-weight"
              className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              {t("children.birth_weight")}
            </label>
            <div className="relative">
              <input
                id="child-form-birth-weight"
                type="number"
                step="0.01"
                min="0.5"
                max="10"
                value={birthWeight}
                onChange={(e) => setBirthWeight(e.target.value)}
                placeholder="e.g., 3.2"
                className={`w-full h-12 pl-4 pr-12 rounded-xl border bg-zinc-50 dark:bg-zinc-800/60 text-zinc-900 dark:text-zinc-50 placeholder-zinc-400 focus:outline-none focus:ring-2 transition-all ${
                  errors.birthWeight
                    ? "border-rose-500 focus:ring-rose-500/30"
                    : "border-zinc-300 dark:border-zinc-700 focus:border-emerald-600 focus:ring-emerald-500/20"
                }`}
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-zinc-500 dark:text-zinc-400 font-medium">
                kg
              </span>
            </div>
            {errors.birthWeight ? (
              <p
                id="error-birth-weight"
                className="mt-1 text-xs text-rose-600 dark:text-rose-400"
              >
                {errors.birthWeight}
              </p>
            ) : (
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {t("children.birth_weight_hint")}
              </p>
            )}
          </div>

          {/* Gestational Age */}
          <div>
            <label
              htmlFor="child-form-gestational-age"
              className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              {t("children.gestational_age")}
            </label>
            <div className="relative">
              <input
                id="child-form-gestational-age"
                type="number"
                step="1"
                min="20"
                max="45"
                value={gestationalAge}
                onChange={(e) => setGestationalAge(e.target.value)}
                placeholder="40"
                className={`w-full h-12 pl-4 pr-16 rounded-xl border bg-zinc-50 dark:bg-zinc-800/60 text-zinc-900 dark:text-zinc-50 placeholder-zinc-400 focus:outline-none focus:ring-2 transition-all ${
                  errors.gestationalAge
                    ? "border-rose-500 focus:ring-rose-500/30"
                    : "border-zinc-300 dark:border-zinc-700 focus:border-emerald-600 focus:ring-emerald-500/20"
                }`}
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-zinc-500 dark:text-zinc-400 font-medium">
                weeks
              </span>
            </div>
            {errors.gestationalAge ? (
              <p
                id="error-gestational-age"
                className="mt-1 text-xs text-rose-600 dark:text-rose-400"
              >
                {errors.gestationalAge}
              </p>
            ) : (
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {t("children.gestational_age_hint")}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Health Region Questions in Plain Language */}
      <div className="space-y-6 pt-4 border-t border-zinc-200 dark:border-zinc-800">
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-400">
            3. {t("children.health_regions_title")}
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
            {t("children.health_regions_desc")}
          </p>
        </div>

        {/* Malaria Area Question */}
        <div className="rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-800/40 p-4 md:p-5 space-y-3">
          <div className="flex items-start gap-3">
            <span className="text-2xl" role="img" aria-label="Mosquito icon">
              🦟
            </span>
            <div>
              <h4 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm md:text-base">
                {t("children.malaria_area_title")}
              </h4>
              <p className="text-xs md:text-sm text-zinc-700 dark:text-zinc-300 mt-1 font-medium">
                {t("children.malaria_area_question")}
              </p>
              <p className="text-xs text-emerald-800 dark:text-emerald-400 mt-1">
                📍 {t("children.malaria_counties")}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                ℹ️ {t("children.malaria_hint")}
              </p>
            </div>
          </div>

          <div
            className="grid grid-cols-3 gap-2 pt-2"
            role="radiogroup"
            aria-label={t("children.malaria_area_title")}
          >
            <button
              type="button"
              id="child-form-malaria-yes"
              onClick={() => setMalariaArea("yes")}
              className={`py-2.5 px-3 rounded-xl text-xs md:text-sm font-medium transition-all ${
                malariaArea === "yes"
                  ? "bg-emerald-700 text-white shadow-md shadow-emerald-700/20 ring-2 ring-emerald-500"
                  : "bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700"
              }`}
            >
              ✓ {t("children.choice_yes")}
            </button>

            <button
              type="button"
              id="child-form-malaria-no"
              onClick={() => setMalariaArea("no")}
              className={`py-2.5 px-3 rounded-xl text-xs md:text-sm font-medium transition-all ${
                malariaArea === "no"
                  ? "bg-zinc-800 text-white dark:bg-zinc-200 dark:text-zinc-900 shadow-md ring-2 ring-zinc-500"
                  : "bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700"
              }`}
            >
              ✕ {t("children.choice_no")}
            </button>

            <button
              type="button"
              id="child-form-malaria-unknown"
              onClick={() => setMalariaArea("unknown")}
              className={`py-2.5 px-3 rounded-xl text-xs md:text-sm font-medium transition-all ${
                malariaArea === "unknown"
                  ? "bg-amber-600 text-white shadow-md shadow-amber-600/20 ring-2 ring-amber-500"
                  : "bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700"
              }`}
            >
              ? {t("children.choice_unknown")}
            </button>
          </div>
        </div>

        {/* Yellow Fever Area Question */}
        <div className="rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/40 p-4 md:p-5 space-y-3">
          <div className="flex items-start gap-3">
            <span className="text-2xl" role="img" aria-label="Shield icon">
              🛡️
            </span>
            <div>
              <h4 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm md:text-base">
                {t("children.yellow_fever_title")}
              </h4>
              <p className="text-xs md:text-sm text-zinc-700 dark:text-zinc-300 mt-1 font-medium">
                {t("children.yellow_fever_question")}
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-400 mt-1">
                📍 {t("children.yellow_fever_counties")}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                ℹ️ {t("children.yellow_fever_hint")}
              </p>
            </div>
          </div>

          <div
            className="grid grid-cols-3 gap-2 pt-2"
            role="radiogroup"
            aria-label={t("children.yellow_fever_title")}
          >
            <button
              type="button"
              id="child-form-yellow-fever-yes"
              onClick={() => setYellowFeverArea("yes")}
              className={`py-2.5 px-3 rounded-xl text-xs md:text-sm font-medium transition-all ${
                yellowFeverArea === "yes"
                  ? "bg-amber-600 text-white shadow-md shadow-amber-600/20 ring-2 ring-amber-500"
                  : "bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700"
              }`}
            >
              ✓ {t("children.choice_yes")}
            </button>

            <button
              type="button"
              id="child-form-yellow-fever-no"
              onClick={() => setYellowFeverArea("no")}
              className={`py-2.5 px-3 rounded-xl text-xs md:text-sm font-medium transition-all ${
                yellowFeverArea === "no"
                  ? "bg-zinc-800 text-white dark:bg-zinc-200 dark:text-zinc-900 shadow-md ring-2 ring-zinc-500"
                  : "bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700"
              }`}
            >
              ✕ {t("children.choice_no")}
            </button>

            <button
              type="button"
              id="child-form-yellow-fever-unknown"
              onClick={() => setYellowFeverArea("unknown")}
              className={`py-2.5 px-3 rounded-xl text-xs md:text-sm font-medium transition-all ${
                yellowFeverArea === "unknown"
                  ? "bg-amber-600 text-white shadow-md shadow-amber-600/20 ring-2 ring-amber-500"
                  : "bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700"
              }`}
            >
              ? {t("children.choice_unknown")}
            </button>
          </div>
        </div>
      </div>

      {/* Buttons */}
      <div className="pt-6 border-t border-zinc-200 dark:border-zinc-800 flex flex-col-reverse sm:flex-row items-center justify-end gap-3">
        <button
          type="button"
          id="child-form-cancel"
          onClick={onCancel}
          disabled={isSubmitting}
          className="w-full sm:w-auto px-6 h-12 rounded-xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all focus:outline-none focus:ring-2 focus:ring-zinc-400"
        >
          {t("common.cancel")}
        </button>

        <button
          type="submit"
          id="child-form-submit"
          disabled={isSubmitting}
          className="w-full sm:w-auto px-8 h-12 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold transition-all shadow-md shadow-emerald-900/20 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {isSubmitting ? (
            <>
              <svg
                className="animate-spin h-5 w-5 text-white"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                ></circle>
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8v8H4z"
                ></path>
              </svg>
              <span>{t("children.saving")}</span>
            </>
          ) : (
            <span>{t("common.save")}</span>
          )}
        </button>
      </div>
    </form>
  );
}
