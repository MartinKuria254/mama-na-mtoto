"use client";

/**
 * First-Run Onboarding Wizard — Mama na Mtoto
 *
 * 3-step flow shown only once:
 *   Step 1: Welcome  — privacy promise + clinical disclaimer
 *   Step 2: Language — English / Kiswahili choice
 *   Step 3: Notifications — explain why, request permission
 *
 * After completion writes the completion flag to localStorage and
 * redirects to the home page. Subsequent launches skip straight to home.
 *
 * Privacy: No personal data is stored or logged here.
 * Accessibility: All interactive elements have unique IDs and aria labels.
 */

import { useState, useCallback, useEffect, useRef } from "react";
import Image from "next/image";
import { useTranslation } from "react-i18next";
import "@/i18n";
import { Capacitor } from "@capacitor/core";
import {
  markOnboardingComplete,
  persistLocale,
  markNotificationsRequested,
} from "@/lib/onboarding/store";
import { useRouter } from "next/navigation";
import { useRepositories } from "@/lib/db/context";
import { requestResync } from "@/lib/reminders/coordinator";
import {
  checkReminderPermission,
  NOTIFICATION_PERMISSION_TIMEOUT_MS,
  requestReminderPermission,
  withNotificationPermissionTimeout,
} from "@/lib/reminders/scheduler";
import { setReminderLanguage } from "@/lib/reminders/settings";
import "./onboarding.css";

// ─── Types ────────────────────────────────────────────────────────────────────

type Step = "welcome" | "language" | "notifications";
type Locale = "en" | "sw";
type NotifState = "idle" | "requesting" | "granted" | "denied" | "error";

const STEPS: Step[] = ["welcome", "language", "notifications"];
const DEV_TOOLS_ENABLED = process.env.NEXT_PUBLIC_ENABLE_DEV_TOOLS === "true";

function OnboardingIcon() {
  return (
    <Image
      src="/Android%20App%20Icon/play-store-icon.png"
      alt=""
      width={56}
      height={56}
      className="onb-logo-image"
    />
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

// ─── Sub-components ───────────────────────────────────────────────────────────

function ProgressDots({ total, current }: { total: number; current: number }) {
  return (
    <div
      className="onb-dots"
      role="progressbar"
      aria-valuenow={current + 1}
      aria-valuemin={1}
      aria-valuemax={total}
      aria-label={`Step ${current + 1} of ${total}`}
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`onb-dot${i === current ? " onb-dot--active" : i < current ? " onb-dot--done" : ""}`}
        />
      ))}
    </div>
  );
}

function WelcomeStep() {
  const { t } = useTranslation();
  return (
    <div className="onb-step" id="onb-step-welcome">
      <div className="onb-hero" aria-hidden="true">
        <div className="onb-logo-ring">
          <OnboardingIcon />
        </div>
      </div>

      <h1 className="onb-title">{t("onboarding.welcome.title")}</h1>
      <p className="onb-subtitle">{t("onboarding.welcome.subtitle")}</p>

      <div className="onb-cards">
        <div className="onb-card onb-card--privacy">
          <span className="onb-card-icon" aria-hidden="true">
            🔒
          </span>
          <div>
            <h2 className="onb-card-heading">{t("onboarding.welcome.privacy_heading")}</h2>
            <p className="onb-card-body">{t("onboarding.welcome.privacy_body")}</p>
          </div>
        </div>

        <div className="onb-card onb-card--disclaimer">
          <span className="onb-card-icon" aria-hidden="true">
            ⚕️
          </span>
          <div>
            <h2 className="onb-card-heading">{t("onboarding.welcome.disclaimer_heading")}</h2>
            <p className="onb-card-body">{t("onboarding.welcome.disclaimer_body")}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function LanguageStep({ selected, onSelect }: { selected: Locale; onSelect: (l: Locale) => void }) {
  const { t } = useTranslation();
  return (
    <div className="onb-step" id="onb-step-language">
      <div className="onb-hero" aria-hidden="true">
        <div className="onb-logo-ring onb-logo-ring--teal">
          <OnboardingIcon />
        </div>
      </div>

      <h1 className="onb-title">{t("onboarding.language.title")}</h1>
      <p className="onb-subtitle">{t("onboarding.language.subtitle")}</p>

      <div className="onb-lang-options" role="radiogroup" aria-label="Language selection">
        {(["en", "sw"] as Locale[]).map((locale) => {
          const isSelected = selected === locale;
          return (
            <button
              key={locale}
              id={`onb-lang-${locale}`}
              role="radio"
              aria-checked={isSelected}
              className={`onb-lang-btn${isSelected ? " onb-lang-btn--selected" : ""}`}
              onClick={() => onSelect(locale)}
            >
              <span className="onb-lang-flag" aria-hidden="true">
                {locale === "en" ? "🇬🇧" : "🇰🇪"}
              </span>
              <span className="onb-lang-info">
                <span className="onb-lang-name">
                  {locale === "en"
                    ? t("onboarding.language.english")
                    : t("onboarding.language.swahili")}
                </span>
                <span className="onb-lang-native">{locale === "en" ? "English" : "Kiswahili"}</span>
              </span>
              <span
                className={`onb-lang-check${isSelected ? " onb-lang-check--visible" : ""}`}
                aria-hidden="true"
              >
                ✓
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function NotificationsStep({
  notifState,
  onAllow,
  onSkip,
  onDiagnostic,
  diagnosticResult,
  diagnosticBusy,
}: {
  notifState: NotifState;
  onAllow: () => void;
  onSkip: () => void;
  onDiagnostic?: () => void;
  diagnosticResult?: string | null;
  diagnosticBusy?: boolean;
}) {
  const { t } = useTranslation();

  return (
    <div className="onb-step" id="onb-step-notifications">
      <div className="onb-hero" aria-hidden="true">
        <div className="onb-logo-ring onb-logo-ring--amber">
          <OnboardingIcon />
        </div>
      </div>

      <h1 className="onb-title">{t("onboarding.notifications.title")}</h1>
      <p className="onb-subtitle">{t("onboarding.notifications.subtitle")}</p>

      <div className="onb-cards">
        <div className="onb-card onb-card--notif">
          <span className="onb-card-icon" aria-hidden="true">
            💉
          </span>
          <div>
            <h2 className="onb-card-heading">{t("onboarding.notifications.why_heading")}</h2>
            <p className="onb-card-body">{t("onboarding.notifications.why_body")}</p>
          </div>
        </div>
      </div>

      {notifState === "granted" && (
        <p className="onb-notif-result onb-notif-result--granted" role="status">
          {t("onboarding.notifications.granted")}
        </p>
      )}
      {notifState === "denied" && (
        <p className="onb-notif-result onb-notif-result--denied" role="status">
          {t("onboarding.notifications.denied")}
        </p>
      )}
      {notifState === "error" && (
        <p className="onb-notif-result onb-notif-result--denied" role="alert">
          {t("onboarding.notifications.error")}
        </p>
      )}

      {notifState !== "granted" && notifState !== "denied" && (
        <div className="onb-notif-actions">
          <button
            id="onb-allow-notifications"
            className="onb-btn onb-btn--primary"
            onClick={onAllow}
            disabled={notifState === "requesting"}
          >
            {notifState === "requesting" && (
              <span
                className="onb-spinner onb-spinner--sm"
                role="status"
                aria-label="Requesting permission…"
              />
            )}
            {notifState === "requesting"
              ? t("onboarding.notifications.allow")
              : notifState === "error"
                ? t("onboarding.notifications.try_again")
                : t("onboarding.notifications.allow")}
          </button>
          <button
            id="onb-skip-notifications"
            className="onb-btn onb-btn--ghost"
            onClick={onSkip}
            disabled={notifState === "requesting"}
          >
            {notifState === "error"
              ? t("onboarding.notifications.skip_for_now")
              : t("onboarding.notifications.skip")}
          </button>
        </div>
      )}

      {DEV_TOOLS_ENABLED && onDiagnostic && (
        <div className="onb-notif-actions" style={{ marginTop: "1rem" }}>
          <button
            id="onb-diagnostic-notifications"
            className="onb-btn onb-btn--ghost"
            onClick={onDiagnostic}
            disabled={diagnosticBusy || notifState === "requesting"}
          >
            TEMPORARY: Direct notification request
          </button>
          {diagnosticResult && (
            <p className="onb-card-body" role="status" style={{ fontSize: "0.8rem", wordBreak: "break-all" }}>
              {diagnosticResult}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function OnboardingPage() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { repositories } = useRepositories();

  const [stepIndex, setStepIndex] = useState(0);
  const [selectedLocale, setSelectedLocale] = useState<Locale>("en");
  const [notifState, setNotifState] = useState<NotifState>("idle");
  const [diagnosticResult, setDiagnosticResult] = useState<string | null>(null);
  const [diagnosticBusy, setDiagnosticBusy] = useState(false);
  const [slideOut, setSlideOut] = useState(false);
  const permissionAttempt = useRef(0);
  const diagnosticInFlight = useRef(false);

  const currentStep = STEPS[stepIndex];
  const isLastStep = stepIndex === STEPS.length - 1;

  const applyPermissionState = useCallback(
    (permission: Awaited<ReturnType<typeof checkReminderPermission>>) => {
      if (permission === "web") return;
      setNotifState((current) =>
        current === "requesting"
          ? current
          : permission === "granted"
            ? "granted"
            : permission === "denied"
              ? "denied"
              : "idle"
      );
    },
    []
  );

  useEffect(() => {
    let disposed = false;
    let listener: { remove: () => Promise<void> } | undefined;

    void checkReminderPermission()
      .then((permission) => {
        if (!disposed) applyPermissionState(permission);
      })
      .catch(() => {
        if (!disposed) {
          setNotifState((current) => (current === "requesting" ? current : "error"));
        }
      });

    void import("@capacitor/app")
      .then(({ App }) =>
        App.addListener("appStateChange", ({ isActive }) => {
          if (!isActive) return;
          console.log(`[PermissionTrace] appStateChange isActive=true: re-checking permission`);
          void checkReminderPermission()
            .then((permission) => {
              if (!disposed) applyPermissionState(permission);
            })
            .catch(() => {
              if (!disposed)
                setNotifState((current) => (current === "requesting" ? "requesting" : "error"));
            });
        })
      )
      .then((handle) => {
        if (disposed) void handle.remove();
        else listener = handle;
      })
      .catch(() => {});

    return () => {
      disposed = true;
      void listener?.remove();
    };
  }, [applyPermissionState]);

  const handleLocaleSelect = useCallback(
    (locale: Locale) => {
      setSelectedLocale(locale);
      i18n.changeLanguage(locale);
    },
    [i18n]
  );

  const handleAllowNotifications = useCallback(async () => {
    const attempt = ++permissionAttempt.current;
    const t0 = Date.now();
    console.log(`[PermissionTrace] 0ms: allow button tapped, attempt=${attempt}`);
    setNotifState("requesting");
    try {
      console.log(`[PermissionTrace] ${Date.now() - t0}ms: invoking requestReminderPermission`);
      const permission = await requestReminderPermission();
      console.log(`[PermissionTrace] ${Date.now() - t0}ms: requestReminderPermission resolved with ${permission}`);
      if (attempt !== permissionAttempt.current) {
        console.log(`[PermissionTrace] ${Date.now() - t0}ms: superseded attempt, ignoring result`);
        return;
      }
      if (permission === "web") {
        setNotifState("error");
        return;
      }
      console.log(`[PermissionTrace] ${Date.now() - t0}ms: requesting coordinator resync and marking requested`);
      requestResync("permission");
      markNotificationsRequested();
      setNotifState(permission === "granted" ? "granted" : "denied");
    } catch (error) {
      if (attempt !== permissionAttempt.current) return;
      console.error(
        `[PermissionTrace] ${Date.now() - t0}ms: requestReminderPermission rejected:`,
        error instanceof Error ? error.message : typeof error
      );
      setNotifState("error");
    }
  }, []);

  const handleDiagnosticRequest = useCallback(async () => {
    if (diagnosticInFlight.current) return;
    diagnosticInFlight.current = true;
    setDiagnosticBusy(true);
    const t0 = Date.now();
    console.log(`[PermissionDirectTrace] 0ms: direct diagnostic click start`);
    setDiagnosticResult("Running direct plugin check/request…");
    const platform = Capacitor.getPlatform();
    try {
      const result = await withNotificationPermissionTimeout(
        (async () => {
          console.log(`[PermissionDirectTrace] ${Date.now() - t0}ms: importing LocalNotifications directly`);
          const { LocalNotifications } = await import("@capacitor/local-notifications");
          console.log(`[PermissionDirectTrace] ${Date.now() - t0}ms: calling checkPermissions directly`);
          const before = await LocalNotifications.checkPermissions();
          console.log(`[PermissionDirectTrace] ${Date.now() - t0}ms: checkPermissions returned ${before.display}`);
          if (before.display === "granted") {
            return `platform=${platform}; native=${Capacitor.isNativePlatform()}; check=granted; request=skipped-already-granted`;
          }
          console.log(`[PermissionDirectTrace] ${Date.now() - t0}ms: calling requestPermissions directly`);
          const after = await LocalNotifications.requestPermissions();
          console.log(`[PermissionDirectTrace] ${Date.now() - t0}ms: requestPermissions returned ${after.display}`);
          return `platform=${platform}; native=${Capacitor.isNativePlatform()}; check=${before.display}; request=${after.display}`;
        })(),
        "Direct notification permission request timed out"
      );
      setDiagnosticResult(result);
    } catch (error) {
      console.error(
        `[PermissionDirectTrace] ${Date.now() - t0}ms: direct request rejected:`,
        error instanceof Error ? error.name : typeof error
      );
      setDiagnosticResult(
        `platform=${platform}; native=${Capacitor.isNativePlatform()}; error=${error instanceof Error ? error.name : typeof error}; timeoutMs=${NOTIFICATION_PERMISSION_TIMEOUT_MS}`
      );
    } finally {
      console.log(`[PermissionDirectTrace] ${Date.now() - t0}ms: direct diagnostic request finished`);
      diagnosticInFlight.current = false;
      setDiagnosticBusy(false);
    }
  }, []);

  const handleSkipNotifications = useCallback(() => {
    permissionAttempt.current += 1;
    markNotificationsRequested();
    setNotifState("denied");
  }, []);

  const advance = useCallback(() => {
    if (currentStep === "language") {
      persistLocale(selectedLocale);
      if (repositories) {
        void setReminderLanguage(repositories.settings, selectedLocale);
      }
    }

    if (isLastStep) {
      markOnboardingComplete();
      router.replace("/");
      return;
    }

    setSlideOut(true);
    setTimeout(() => {
      setStepIndex((s) => s + 1);
      setSlideOut(false);
    }, 230);
  }, [currentStep, isLastStep, repositories, router, selectedLocale]);

  const nextDisabled = currentStep === "notifications" && notifState === "requesting";

  const showNextButton =
    currentStep !== "notifications" || notifState === "granted" || notifState === "denied";

  const nextLabel = isLastStep ? t("onboarding.get_started") : t("onboarding.next");

  return (
    <div className="onb-root">
      {/* Decorative background */}
      <div className="onb-bg" aria-hidden="true">
        <div className="onb-bg-blob onb-bg-blob--1" />
        <div className="onb-bg-blob onb-bg-blob--2" />
        <div className="onb-bg-blob onb-bg-blob--3" />
      </div>

      <main className="onb-main" aria-label="Onboarding">
        <ProgressDots total={STEPS.length} current={stepIndex} />

        <p className="sr-only">
          {t("onboarding.step_of", {
            current: stepIndex + 1,
            total: STEPS.length,
          })}
        </p>

        <div className={`onb-step-wrap${slideOut ? " onb-step-wrap--exit" : ""}`}>
          {currentStep === "welcome" && <WelcomeStep />}
          {currentStep === "language" && (
            <LanguageStep selected={selectedLocale} onSelect={handleLocaleSelect} />
          )}
          {currentStep === "notifications" && (
            <NotificationsStep
              notifState={notifState}
              onAllow={handleAllowNotifications}
              onSkip={handleSkipNotifications}
              onDiagnostic={handleDiagnosticRequest}
              diagnosticResult={diagnosticResult}
              diagnosticBusy={diagnosticBusy}
            />
          )}
        </div>

        <footer className="onb-footer">
          {showNextButton && (
            <button
              id={`onb-next-${currentStep}`}
              className="onb-btn onb-btn--primary onb-btn--cta"
              onClick={advance}
              disabled={nextDisabled}
            >
              {nextLabel}
              <span className="onb-arrow" aria-hidden="true">
                →
              </span>
            </button>
          )}
        </footer>
      </main>
    </div>
  );
}
