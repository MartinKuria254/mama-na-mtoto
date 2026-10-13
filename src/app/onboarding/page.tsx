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

import { useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import "@/i18n";
import {
  markOnboardingComplete,
  persistLocale,
  markNotificationsRequested,
} from "@/lib/onboarding/store";
import { useRouter } from "next/navigation";
import { useRepositories } from "@/lib/db/context";
import { ensureReminderPermission } from "@/lib/reminders/coordinator";
import { setReminderLanguage } from "@/lib/reminders/settings";
import "./onboarding.css";

// ─── Types ────────────────────────────────────────────────────────────────────

type Step = "welcome" | "language" | "notifications";
type Locale = "en" | "sw";
type NotifState = "idle" | "requesting" | "granted" | "denied";

const STEPS: Step[] = ["welcome", "language", "notifications"];

// ─── Helpers ──────────────────────────────────────────────────────────────────

// ─── Sub-components ───────────────────────────────────────────────────────────

function ProgressDots({
  total,
  current,
}: {
  total: number;
  current: number;
}) {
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
          <svg
            viewBox="0 0 80 80"
            className="onb-logo-svg"
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
          >
            <circle cx="40" cy="40" r="36" fill="rgba(255,255,255,0.08)" />
            <ellipse cx="32" cy="30" rx="9" ry="11" fill="white" opacity="0.95" />
            <path
              d="M18 62 Q32 52 46 62"
              stroke="white"
              strokeWidth="3.5"
              fill="none"
              strokeLinecap="round"
            />
            <circle cx="54" cy="35" r="7" fill="white" opacity="0.75" />
            <path
              d="M36 46 c-1-2-4-2-4 1 0 2 4 5 4 5 s4-3 4-5 c0-3-3-3-4-1z"
              fill="#f87272"
            />
          </svg>
        </div>
      </div>

      <h1 className="onb-title">{t("onboarding.welcome.title")}</h1>
      <p className="onb-subtitle">{t("onboarding.welcome.subtitle")}</p>

      <div className="onb-cards">
        <div className="onb-card onb-card--privacy">
          <span className="onb-card-icon" aria-hidden="true">🔒</span>
          <div>
            <h2 className="onb-card-heading">
              {t("onboarding.welcome.privacy_heading")}
            </h2>
            <p className="onb-card-body">
              {t("onboarding.welcome.privacy_body")}
            </p>
          </div>
        </div>

        <div className="onb-card onb-card--disclaimer">
          <span className="onb-card-icon" aria-hidden="true">⚕️</span>
          <div>
            <h2 className="onb-card-heading">
              {t("onboarding.welcome.disclaimer_heading")}
            </h2>
            <p className="onb-card-body">
              {t("onboarding.welcome.disclaimer_body")}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function LanguageStep({
  selected,
  onSelect,
}: {
  selected: Locale;
  onSelect: (l: Locale) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="onb-step" id="onb-step-language">
      <div className="onb-hero" aria-hidden="true">
        <div className="onb-logo-ring onb-logo-ring--teal">
          <span className="onb-hero-emoji">🌍</span>
        </div>
      </div>

      <h1 className="onb-title">{t("onboarding.language.title")}</h1>
      <p className="onb-subtitle">{t("onboarding.language.subtitle")}</p>

      <div
        className="onb-lang-options"
        role="radiogroup"
        aria-label="Language selection"
      >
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
                <span className="onb-lang-native">
                  {locale === "en" ? "English" : "Kiswahili"}
                </span>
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
}: {
  notifState: NotifState;
  onAllow: () => void;
  onSkip: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="onb-step" id="onb-step-notifications">
      <div className="onb-hero" aria-hidden="true">
        <div className="onb-logo-ring onb-logo-ring--amber">
          <span className="onb-hero-emoji">🔔</span>
        </div>
      </div>

      <h1 className="onb-title">{t("onboarding.notifications.title")}</h1>
      <p className="onb-subtitle">{t("onboarding.notifications.subtitle")}</p>

      <div className="onb-cards">
        <div className="onb-card onb-card--notif">
          <span className="onb-card-icon" aria-hidden="true">💉</span>
          <div>
            <h2 className="onb-card-heading">
              {t("onboarding.notifications.why_heading")}
            </h2>
            <p className="onb-card-body">
              {t("onboarding.notifications.why_body")}
            </p>
          </div>
        </div>
      </div>

      {notifState === "granted" && (
        <p
          className="onb-notif-result onb-notif-result--granted"
          role="status"
        >
          {t("onboarding.notifications.granted")}
        </p>
      )}
      {notifState === "denied" && (
        <p
          className="onb-notif-result onb-notif-result--denied"
          role="status"
        >
          {t("onboarding.notifications.denied")}
        </p>
      )}

      {notifState === "idle" && (
        <div className="onb-notif-actions">
          <button
            id="onb-allow-notifications"
            className="onb-btn onb-btn--primary"
            onClick={onAllow}
          >
            {t("onboarding.notifications.allow")}
          </button>
          <button
            id="onb-skip-notifications"
            className="onb-btn onb-btn--ghost"
            onClick={onSkip}
          >
            {t("onboarding.notifications.skip")}
          </button>
        </div>
      )}

      {notifState === "requesting" && (
        <div
          className="onb-spinner"
          role="status"
          aria-label="Requesting permission…"
        />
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
  const [slideOut, setSlideOut] = useState(false);

  const currentStep = STEPS[stepIndex];
  const isLastStep = stepIndex === STEPS.length - 1;

  const handleLocaleSelect = useCallback(
    (locale: Locale) => {
      setSelectedLocale(locale);
      i18n.changeLanguage(locale);
    },
    [i18n]
  );

  const handleAllowNotifications = useCallback(async () => {
    setNotifState("requesting");
    const permission = await ensureReminderPermission(async () => true);
    const result = permission === "granted" || permission === "web" ? "granted" : "denied";
    markNotificationsRequested();
    setNotifState(result);
  }, []);

  const handleSkipNotifications = useCallback(() => {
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

  const nextDisabled =
    currentStep === "notifications" && notifState === "requesting";

  const showNextButton =
    currentStep !== "notifications" ||
    notifState === "granted" ||
    notifState === "denied";

  const nextLabel = isLastStep
    ? t("onboarding.get_started")
    : t("onboarding.next");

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

        <div
          className={`onb-step-wrap${slideOut ? " onb-step-wrap--exit" : ""}`}
        >
          {currentStep === "welcome" && <WelcomeStep />}
          {currentStep === "language" && (
            <LanguageStep
              selected={selectedLocale}
              onSelect={handleLocaleSelect}
            />
          )}
          {currentStep === "notifications" && (
            <NotificationsStep
              notifState={notifState}
              onAllow={handleAllowNotifications}
              onSkip={handleSkipNotifications}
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
              <span className="onb-arrow" aria-hidden="true">→</span>
            </button>
          )}
        </footer>
      </main>
    </div>
  );
}

