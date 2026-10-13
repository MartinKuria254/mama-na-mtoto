"use client";

/**
 * DeleteChildDialog Component.
 *
 * Prompts caregiver to confirm deletion of child profile and cascade data.
 */

import React from "react";
import { useTranslation } from "react-i18next";
import type { Child } from "@/lib/db/schema";

export interface DeleteChildDialogProps {
  child: Child | null;
  isOpen: boolean;
  onConfirm: () => Promise<void>;
  onClose: () => void;
  isDeleting?: boolean;
}

export function DeleteChildDialog({
  child,
  isOpen,
  onConfirm,
  onClose,
  isDeleting = false,
}: DeleteChildDialogProps) {
  const { t } = useTranslation();

  if (!isOpen || !child) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
    >
      <div className="w-full max-w-md bg-white dark:bg-zinc-900 rounded-3xl p-6 md:p-7 shadow-2xl border border-zinc-200 dark:border-zinc-800 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center text-2xl font-bold">
            ⚠️
          </div>
          <div>
            <h3
              id="delete-dialog-title"
              className="text-lg font-bold text-zinc-900 dark:text-zinc-50"
            >
              {t("children.delete_title")}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {child.first_name} {child.last_name}
            </p>
          </div>
        </div>

        <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
          {t("children.delete_warning", {
            name: `${child.first_name} ${child.last_name}`,
          })}
        </p>

        <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 pt-3 border-t border-zinc-100 dark:border-zinc-800">
          <button
            type="button"
            id="dialog-cancel-delete"
            onClick={onClose}
            disabled={isDeleting}
            className="w-full sm:w-auto px-5 h-11 rounded-xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all text-sm"
          >
            {t("common.cancel")}
          </button>

          <button
            type="button"
            id="dialog-confirm-delete"
            onClick={onConfirm}
            disabled={isDeleting}
            className="w-full sm:w-auto px-6 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold transition-all shadow-md shadow-rose-900/20 text-sm flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isDeleting ? (
              <span>{t("common.delete")}...</span>
            ) : (
              <span>{t("children.confirm_delete")}</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
