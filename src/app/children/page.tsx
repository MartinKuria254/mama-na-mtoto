"use client";

/**
 * Children Page — Mama na Mtoto.
 *
 * Lists all registered children with cards, ages, avatars,
 * and quick actions to add, edit, or delete children.
 */

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import "@/i18n";
import { useRepositories } from "@/lib/db/context";
import type { Child } from "@/lib/db/schema";
import { ChildCard } from "@/components/children/ChildCard";
import { DeleteChildDialog } from "@/components/children/DeleteChildDialog";
import { persistLocale } from "@/lib/onboarding/store";
import { setReminderLanguage } from "@/lib/reminders/settings";
import { CaregiverNav } from "@/components/nav/CaregiverNav";

export default function ChildrenPage() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { status, repositories, error } = useRepositories();

  const [children, setChildren] = useState<Child[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [childToDelete, setChildToDelete] = useState<Child | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [notificationMsg, setNotificationMsg] = useState<string | null>(null);

  const loadChildren = useCallback(async () => {
    if (!repositories) return;
    try {
      setIsLoading(true);
      const list = await repositories.children.findAll();
      setChildren(list);
    } catch (err) {
      console.error("Failed to load children:", err);
    } finally {
      setIsLoading(false);
    }
  }, [repositories]);

  useEffect(() => {
    if (status === "ready" && repositories) {
      loadChildren();
    } else if (status === "error") {
      setIsLoading(false);
    }
  }, [status, repositories, loadChildren]);

  const handleEdit = (child: Child) => {
    router.push(`/children/edit?id=${child.id}`);
  };

  const handleDeleteRequest = (child: Child) => {
    setChildToDelete(child);
  };

  const handleConfirmDelete = async () => {
    if (!repositories || !childToDelete) return;
    try {
      setIsDeleting(true);
      await repositories.children.delete(childToDelete.id);

      setNotificationMsg(t("children.delete_success"));
      setTimeout(() => setNotificationMsg(null), 3000);
      setChildToDelete(null);
      await loadChildren();
    } catch (err) {
      console.error("Failed to delete child:", err);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleLanguageToggle = async () => {
    const nextLang = (i18n.language === "sw" ? "en" : "sw") as "en" | "sw";
    await i18n.changeLanguage(nextLang);
    persistLocale(nextLang);
    if (repositories) await setReminderLanguage(repositories.settings, nextLang);
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black font-sans flex flex-col pb-20">
      {/* Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              id="children-back-home"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              title={t("common.back")}
            >
              ←
            </Link>
            <div>
              <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-tight">
                {t("children.title")}
              </h1>
              <p className="text-xs text-emerald-800 dark:text-emerald-400 font-medium">
                Mama na Mtoto • MOH 216
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              id="children-lang-toggle"
              onClick={handleLanguageToggle}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              {i18n.language === "sw" ? "English" : "Kiswahili"}
            </button>

            <Link
              href="/children/add"
              id="children-add-button"
              className="h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold flex items-center gap-1.5 shadow-sm shadow-emerald-900/20 transition-all"
            >
              <span>+</span>
              <span>{t("children.add_child")}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 md:py-8 space-y-6">
        {/* Banner Notification */}
        {notificationMsg && (
          <div
            id="children-toast-message"
            className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-4 text-sm font-medium text-emerald-900 dark:text-emerald-200 shadow-sm flex items-center justify-between"
          >
            <span>✓ {notificationMsg}</span>
            <button
              onClick={() => setNotificationMsg(null)}
              className="text-emerald-700 dark:text-emerald-400 font-bold ml-4"
            >
              ×
            </button>
          </div>
        )}

        {/* Database Error Banner */}
        {error && (
          <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-4 text-sm text-rose-800 dark:text-rose-200">
            {error}
          </div>
        )}

        {/* Loading State */}
        {isLoading && (
          <div
            id="children-loading-state"
            className="flex flex-col items-center justify-center py-20 space-y-3"
          >
            <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-zinc-500 dark:text-zinc-400 font-medium">
              Loading child records...
            </p>
          </div>
        )}

        {/* Empty State */}
        {!isLoading && children.length === 0 && (
          <div
            id="children-empty-state"
            className="bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 p-8 sm:p-12 text-center max-w-xl mx-auto shadow-sm space-y-5 my-8"
          >
            <div className="w-20 h-20 rounded-3xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center text-4xl mx-auto shadow-inner">
              👶
            </div>

            <div className="space-y-2">
              <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
                {t("children.no_children_title")}
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                {t("children.no_children_desc")}
              </p>
            </div>

            <div className="pt-2">
              <Link
                href="/children/add"
                id="children-empty-add-button"
                className="inline-flex items-center justify-center gap-2 px-6 h-12 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm shadow-md shadow-emerald-900/20 transition-all"
              >
                <span>+</span>
                <span>{t("children.add_first_child")}</span>
              </Link>
            </div>
          </div>
        )}

        {/* Child Cards Grid */}
        {!isLoading && children.length > 0 && (
          <div id="children-grid" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {children.map((child) => (
              <ChildCard
                key={child.id}
                child={child}
                onEdit={handleEdit}
                onDelete={handleDeleteRequest}
              />
            ))}
          </div>
        )}
      </main>

      <CaregiverNav active="home" />

      {/* Delete Confirmation Dialog */}
      <DeleteChildDialog
        child={childToDelete}
        isOpen={Boolean(childToDelete)}
        onConfirm={handleConfirmDelete}
        onClose={() => setChildToDelete(null)}
        isDeleting={isDeleting}
      />
    </div>
  );
}
