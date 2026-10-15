"use client";

/**
 * ShareReportModal Component — Modal to configure and export child health PDF report.
 *
 * Provides:
 * - Child name toggle (default on) for privacy preservation.
 * - Language selection (English or Kiswahili, default to active app language).
 * - Clear privacy disclaimer explaining external exposure on shared platforms like WhatsApp.
 * - Progress indicator and resilient retry on storage or generation failure.
 * - 44px minimum tap targets and single-column 360px layout.
 */

import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import type { ChildBundle } from "@/lib/db/services/visit";
import { exportAndShareReportPdf } from "@/lib/export/pdf";

export interface ShareReportModalProps {
  bundle: ChildBundle;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (msg: string) => void;
}

export function ShareReportModal({
  bundle,
  isOpen,
  onClose,
  onSuccess,
}: ShareReportModalProps) {
  const { t, i18n } = useTranslation();
  const currentAppLang = (i18n.language === "sw" ? "sw" : "en") as "en" | "sw";

  const [includeName, setIncludeName] = useState(true);
  const [selectedLang, setSelectedLang] = useState<"en" | "sw">(currentAppLang);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleShare = async () => {
    setIsGenerating(true);
    setErrorMessage(null);

    const result = await exportAndShareReportPdf(bundle, {
      includeChildName: includeName,
      language: selectedLang,
    });

    setIsGenerating(false);

    if (result.success) {
      if (!result.cancelled) {
        onSuccess?.(t("report.success"));
      }
      onClose();
    } else {
      setErrorMessage(result.error || t("report.failed"));
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-report-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
    >
      <div className="w-full max-w-sm sm:max-w-md bg-white dark:bg-zinc-900 rounded-3xl p-6 sm:p-7 shadow-2xl border border-zinc-200 dark:border-zinc-800 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <h2
              id="share-report-title"
              className="text-lg font-bold text-zinc-900 dark:text-zinc-50"
            >
              {t("report.modal_title")}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {t("report.modal_subtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isGenerating}
            className="w-11 h-11 rounded-full flex items-center justify-center text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            aria-label={t("report.cancel")}
          >
            ✕
          </button>
        </div>

        {/* Options */}
        <div className="space-y-4">
          {/* Include Name Toggle */}
          <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/80 dark:border-zinc-700/60 cursor-pointer">
            <input
              type="checkbox"
              checked={includeName}
              onChange={(e) => setIncludeName(e.target.checked)}
              disabled={isGenerating}
              className="w-5 h-5 mt-0.5 rounded text-emerald-600 focus:ring-emerald-500 dark:bg-zinc-700"
            />
            <div className="space-y-0.5">
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 block">
                {t("report.include_name")}
              </span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-tight block">
                {t("report.include_name_hint")}
              </span>
            </div>
          </label>

          {/* Language Selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              {t("report.language")}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSelectedLang("en")}
                disabled={isGenerating}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                  selectedLang === "en"
                    ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-800 dark:text-emerald-300"
                    : "bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300"
                }`}
              >
                {t("report.lang_en")}
              </button>
              <button
                type="button"
                onClick={() => setSelectedLang("sw")}
                disabled={isGenerating}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                  selectedLang === "sw"
                    ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-800 dark:text-emerald-300"
                    : "bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300"
                }`}
              >
                {t("report.lang_sw")}
              </button>
            </div>
          </div>

          {/* Privacy Note */}
          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 space-y-1">
            <span className="text-xs font-bold text-amber-900 dark:text-amber-200 block">
              🛡️ {t("report.privacy_note_title")}
            </span>
            <p className="text-[11px] text-amber-800 dark:text-amber-300/90 leading-relaxed">
              {t("report.privacy_note")}
            </p>
          </div>

          {/* Error Message */}
          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between">
              <span>⚠️ {errorMessage}</span>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isGenerating}
            className="flex-1 min-h-[44px] px-4 rounded-xl border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            {t("report.cancel")}
          </button>
          <button
            type="button"
            onClick={handleShare}
            disabled={isGenerating}
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white text-xs font-semibold shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>{t("report.generating")}</span>
              </>
            ) : errorMessage ? (
              <span>{t("report.retry")}</span>
            ) : (
              <span>{t("report.generate_button")}</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
