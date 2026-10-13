"use client";

/**
 * Edit Child Page — Mama na Mtoto.
 *
 * Dedicated screen for updating an existing child profile.
 * Reads child ID from query parameters (?id=...) using useSearchParams within Suspense.
 */

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslation } from "react-i18next";
import "@/i18n";
import { useRepositories } from "@/lib/db/context";
import { ChildService } from "@/lib/db/services/child";
import { ChildForm } from "@/components/children/ChildForm";
import type { Child } from "@/lib/db/schema";
import type { CreateChildInput } from "@/lib/db/repositories/children";

function EditChildContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const childId = searchParams.get("id");

  const { repositories, status } = useRepositories();
  const { t: _t } = useTranslation();

  const [child, setChild] = useState<Child | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    async function fetchChild() {
      if (!repositories || !childId) {
        setIsLoading(false);
        return;
      }
      try {
        setIsLoading(true);
        const record = await repositories.children.findById(childId);
        setChild(record);
      } catch (err) {
        console.error("Error loading child:", err);
        setErrorMsg("Failed to load child record");
      } finally {
        setIsLoading(false);
      }
    }

    if (status === "ready" && repositories) {
      fetchChild();
    }
  }, [repositories, status, childId]);

  const handleSave = async (childInput: CreateChildInput) => {
    if (!repositories || !childId) {
      throw new Error("Database is not ready or child ID is missing");
    }

    try {
      setIsSubmitting(true);
      setErrorMsg(null);
      const service = new ChildService(repositories);

      await service.updateChild(childId, {
        first_name: childInput.first_name,
        last_name: childInput.last_name,
        sex: childInput.sex,
        date_of_birth: childInput.date_of_birth,
        birth_weight_kg: childInput.birth_weight_kg,
        gestational_age_weeks: childInput.gestational_age_weeks,
        birth_length_cm: childInput.birth_length_cm,
        birth_head_circumference_cm: childInput.birth_head_circumference_cm,
        malaria_vaccine_area: childInput.malaria_vaccine_area,
        yellow_fever_area: childInput.yellow_fever_area,
      });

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

  if (!childId) {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-rose-600 dark:text-rose-400 font-medium">
          No child ID specified.
        </p>
        <Link
          href="/children"
          className="inline-block px-4 py-2 rounded-xl bg-zinc-900 text-white text-sm"
        >
          Return to Children
        </Link>
      </div>
    );
  }

  if (isLoading || status === "loading") {
    return (
      <div className="flex flex-col items-center justify-center py-20 space-y-3">
        <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-zinc-500 dark:text-zinc-400 font-medium">
          Loading child details...
        </p>
      </div>
    );
  }

  if (!child) {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-zinc-600 dark:text-zinc-400">
          Child record not found.
        </p>
        <Link
          href="/children"
          className="inline-block px-4 py-2 rounded-xl bg-zinc-900 text-white text-sm"
        >
          Return to Children
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {errorMsg && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 p-4 text-sm text-rose-800 dark:text-rose-200">
          {errorMsg}
        </div>
      )}
      <ChildForm
        initialData={child}
        onSave={handleSave}
        onCancel={handleCancel}
        isSubmitting={isSubmitting}
      />
    </div>
  );
}

export default function EditChildPage() {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black font-sans flex flex-col">
      {/* Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/children"
              id="edit-child-back"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              title={t("common.back")}
            >
              ←
            </Link>
            <div>
              <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-tight">
                {t("children.edit_child")}
              </h1>
              <p className="text-xs text-emerald-800 dark:text-emerald-400 font-medium">
                MOH 216 Child Record
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 md:py-8">
        <Suspense
          fallback={
            <div className="flex flex-col items-center justify-center py-20 space-y-3">
              <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin" />
              <p className="text-sm text-zinc-500 font-medium">Loading...</p>
            </div>
          }
        >
          <EditChildContent />
        </Suspense>
      </main>
    </div>
  );
}
