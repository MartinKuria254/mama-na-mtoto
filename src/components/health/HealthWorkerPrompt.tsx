"use client";

import { useTranslation } from "react-i18next";

export function HealthWorkerPrompt({
  messages,
}: {
  messages?: string[];
}) {
  const { t } = useTranslation();

  return (
    <div
      className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-100 text-sm flex items-start gap-3"
      role="status"
    >
      <span className="text-xl shrink-0" aria-hidden>
        🏥
      </span>
      <div className="space-y-1 min-w-0">
        <p className="font-bold leading-snug">{t("vaccine_dashboard.see_health_worker_title")}</p>
        <p className="text-xs leading-relaxed text-amber-900/90 dark:text-amber-200/90">
          {t("vaccine_dashboard.see_health_worker_desc")}
        </p>
        {messages && messages.length > 0 && (
          <ul className="list-disc pl-4 text-xs space-y-0.5 pt-1">
            {messages.map((msg) => (
              <li key={msg}>{msg}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
