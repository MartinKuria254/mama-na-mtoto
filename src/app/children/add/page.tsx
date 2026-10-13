"use client";

/**
 * Add Child Page — Mama na Mtoto.
 *
 * Dedicated screen for registering a new child profile.
 */

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import "@/i18n";
import { useRepositories } from "@/lib/db/context";
import { ChildService } from "@/lib/db/services/child";
import { ChildForm } from "@/components/children/ChildForm";
import type { CreateChildInput } from "@/lib/db/repositories/children";

export default function AddChildPage() {
  const router = useRouter();
  const { t } = useTranslation();
  const { repositories, status } = useRepositories();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSave = async (childInput: CreateChildInput) => {
    if (!repositories) {
      throw new Error("Database is not ready yet. Please try again.");
    }

    try {
      setIsSubmitting(true);
      setErrorMsg(null);
      const service = new ChildService(repositories);
      await service.createChild(childInput);

      router.push("/children");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      throw err;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = () => {
    router.back();
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black font-sans flex flex-col">
      {/* Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/children"
              id="add-child-back"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              title={t("common.back")}
            >
              ←
            </Link>
            <div>
              <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-tight">
                {t("children.add_child")}
              </h1>
              <p className="text-xs text-emerald-800 dark:text-emerald-400 font-medium">
                MOH 216 Child Registration
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 md:py-8">
        {status === "loading" ? (
          <div className="flex flex-col items-center justify-center py-20 space-y-3">
            <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-zinc-500 dark:text-zinc-400 font-medium">
              Initializing database...
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {errorMsg && (
              <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 p-4 text-sm text-rose-800 dark:text-rose-200">
                {errorMsg}
              </div>
            )}
            <ChildForm
              onSave={handleSave}
              onCancel={handleCancel}
              isSubmitting={isSubmitting}
            />
          </div>
        )}
      </main>
    </div>
  );
}
