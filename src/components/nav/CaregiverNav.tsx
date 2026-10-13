"use client";

/**
 * Bottom navigation for caregiver screens.
 * Large tap targets (56px) for phone use. Trailing slashes match static export.
 */

import Link from "next/link";
import { useTranslation } from "react-i18next";

export type CaregiverNavId = "home" | "vaccines" | "growth" | "settings";

export function CaregiverNav({ active }: { active: CaregiverNavId }) {
  const { t } = useTranslation();

  const items: { id: CaregiverNavId; href: string; label: string; icon: string }[] = [
    { id: "home", href: "/", label: t("nav.home"), icon: "🏠" },
    { id: "vaccines", href: "/vaccines/", label: t("nav.immunizations"), icon: "💉" },
    { id: "growth", href: "/growth/", label: t("nav.growth"), icon: "📈" },
    { id: "settings", href: "/settings/", label: t("nav.settings"), icon: "⚙️" },
  ];

  return (
    <nav
      id="caregiver-nav"
      className="fixed bottom-0 inset-x-0 z-50 border-t border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md"
    >
      <div className="max-w-5xl mx-auto grid grid-cols-4">
        {items.map((item) => {
          const isActive = item.id === active;
          return (
            <Link
              key={item.id}
              href={item.href}
              id={`nav-${item.id}`}
              className={`min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${
                isActive
                  ? "text-emerald-800 dark:text-emerald-300"
                  : "text-zinc-500 dark:text-zinc-400"
              }`}
            >
              <span className="text-lg leading-none">{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
