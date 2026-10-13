"use client";

import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { useTranslation } from "react-i18next";
import type { Database } from "@/lib/db/repositories";
import { fireTestReminder } from "@/lib/reminders/scheduler";
import { setBatteryGuidanceSeen } from "@/lib/reminders/settings";

type BrandHint =
  | "samsung"
  | "transsion"
  | "xiaomi"
  | "huawei"
  | "oppo"
  | "vivo"
  | "other";

function getBrandHint(manufacturer: string): BrandHint {
  const brand = manufacturer.toLowerCase();
  if (brand.includes("samsung")) return "samsung";
  if (brand.includes("tecno") || brand.includes("infinix") || brand.includes("transsion")) {
    return "transsion";
  }
  if (brand.includes("xiaomi") || brand.includes("redmi") || brand.includes("poco")) {
    return "xiaomi";
  }
  if (brand.includes("huawei")) return "huawei";
  if (brand.includes("oppo")) return "oppo";
  if (brand.includes("vivo")) return "vivo";
  return "other";
}

export function BatteryGuidance({ database }: { database: Database }) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [visible, setVisible] = useState(false);
  const [brandHint, setBrandHint] = useState<BrandHint>("other");
  const [testMessage, setTestMessage] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      database.settings.get("battery_guidance_seen"),
      Capacitor.isNativePlatform()
        ? import("@capacitor/device").then(({ Device }) => Device.getInfo())
        : Promise.resolve({ manufacturer: "" }),
    ])
      .then(([seen, device]) => {
        if (cancelled) return;
        setVisible(seen !== "true");
        setBrandHint(getBrandHint(device.manufacturer ?? ""));
      })
      .catch(() => {
        if (!cancelled) setVisible(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [database]);

  const handleDismiss = async () => {
    await setBatteryGuidanceSeen(database.settings, true);
    setVisible(false);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestMessage(null);
    const scheduled = await fireTestReminder();
    setTestMessage(scheduled ? t("reminders_page.battery_test_instructions") : t("reminders_page.permission_denied"));
    setTesting(false);
  };

  if (loading || !visible) return null;

  const steps = [
    "battery_notifications",
    "battery_unrestricted",
    "battery_background",
    "battery_force_stop",
    "battery_open_app",
  ];

  return (
    <section
      aria-labelledby="battery-guidance-heading"
      className="border-t border-zinc-200 dark:border-zinc-800 pt-5 space-y-4"
    >
      <div>
        <h2 id="battery-guidance-heading" className="text-lg font-bold">
          {t("reminders_page.battery_title")}
        </h2>
        <p className="mt-1 text-base text-zinc-600 dark:text-zinc-300">
          {t("reminders_page.battery_intro")}
        </p>
      </div>
      <p className="border-l-4 border-amber-500 pl-3 text-base leading-relaxed">
        {t(`reminders_page.battery_brand_${brandHint}`)}
      </p>
      <ol className="list-decimal space-y-2 pl-6 text-base leading-relaxed">
        {steps.map((key) => (
          <li key={key}>{t(`reminders_page.${key}`)}</li>
        ))}
      </ol>
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={handleTest}
          disabled={testing}
          className="min-h-11 rounded-md bg-emerald-800 px-4 py-2 text-base font-semibold text-white disabled:opacity-60"
        >
          {testing ? "…" : t("reminders_page.battery_test_button")}
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          className="min-h-11 rounded-md border border-zinc-300 px-4 py-2 text-base font-semibold dark:border-zinc-700"
        >
          {t("reminders_page.battery_dismiss")}
        </button>
      </div>
      {testMessage && (
        <p role="status" className="text-base leading-relaxed">
          {testMessage}
        </p>
      )}
    </section>
  );
}