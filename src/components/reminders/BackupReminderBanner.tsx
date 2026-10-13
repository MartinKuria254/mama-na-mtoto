"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { useRepositories } from "@/lib/db/context";
import { subscribeDatabaseChanges } from "@/lib/db/repository-events";
import { readBackupPromptSettings, shouldPromptBackup, snoozeBackupPrompt } from "@/lib/export/backupPrompt";

export function BackupReminderBanner() {
  const { t } = useTranslation();
  const { status, repositories } = useRepositories();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!repositories || status !== "ready") return;
    const children = await repositories.children.findAll();
    const [visits, doses] = await Promise.all([
      repositories.visits.findAll(),
      Promise.all(children.map((child) => repositories.immunizations.findByChildId(child.id))),
    ]);
    const firstCreated = children.map((child) => child.created_at).sort()[0] ??
      visits.map((visit) => visit.created_at).sort()[0] ?? null;
    const settings = await readBackupPromptSettings(repositories.settings, firstCreated);
    setVisible(shouldPromptBackup(new Date(), settings, children.length + visits.length + doses.flat().length > 0));
  }, [repositories, status]);

  useEffect(() => {
    void refresh();
    return subscribeDatabaseChanges((event) => {
      if (event.table === "children" || event.table === "visits" || event.table === "immunizations" || event.table === "settings") {
        void refresh();
      }
    });
  }, [refresh]);

  const handleSnooze = async () => {
    if (!repositories) return;
    setBusy(true);
    try {
      await snoozeBackupPrompt(repositories.settings);
      setVisible(false);
    } finally {
      setBusy(false);
    }
  };

  if (!visible) return null;
  return (
    <aside className="border-l-4 border-emerald-700 bg-emerald-50 p-4 dark:bg-emerald-950/30" aria-label={t("backup_page.banner_title")}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold">{t("backup_page.banner_title")}</h2>
          <p className="mt-1 text-base">{t("backup_page.banner_body")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/settings/backup/" className="flex min-h-11 items-center rounded-md bg-emerald-800 px-4 text-base font-semibold text-white">
            {t("backup_page.open")}
          </Link>
          <button type="button" disabled={busy} onClick={() => void handleSnooze()} className="min-h-11 rounded-md border border-emerald-900/30 px-4 text-base font-semibold dark:border-emerald-200/30">
            {t("backup_page.remind_later")}
          </button>
        </div>
      </div>
    </aside>
  );
}