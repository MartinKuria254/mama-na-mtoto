"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import "@/i18n";
import { useAppLock } from "@/lib/lock/context";
import { checkBiometricCapability, type BiometricCapability } from "@/lib/lock/biometrics";
import { validatePinRules } from "@/lib/lock/crypto";
import { CaregiverNav } from "@/components/nav/CaregiverNav";
import type { AutoLockDelay } from "@/lib/lock/types";

export default function LockSettingsPage() {
  const { t } = useTranslation();
  const {
    isEnabled,
    record,
    autoLockDelay,
    setPin,
    changePin,
    disableLock,
    setBiometricEnabled,
    setAutoLockDelay,
  } = useAppLock();

  const [bioCap, setBioCap] = useState<BiometricCapability>({
    isAvailable: false,
    biometryType: 0,
    reason: "",
  });

  // Mode: "view" | "set" | "change" | "disable"
  const [mode, setMode] = useState<"view" | "set" | "change" | "disable">("view");

  // Form inputs
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [showPins, setShowPins] = useState(false);
  const [enableBioCheckbox, setEnableBioCheckbox] = useState(false);

  // Status & feedback
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    void checkBiometricCapability().then(setBioCap);
  }, []);

  const resetForm = () => {
    setCurrentPin("");
    setNewPin("");
    setConfirmPin("");
    setErrorMessage(null);
    setMode("view");
    setBusy(false);
  };

  const handleSetPin = async () => {
    setErrorMessage(null);
    const ruleCheck = validatePinRules(newPin);
    if (!ruleCheck.valid) {
      setErrorMessage(ruleCheck.error ?? t("lock.pin_rules_help"));
      return;
    }
    if (newPin !== confirmPin) {
      setErrorMessage(t("lock.pin_mismatch"));
      return;
    }

    setBusy(true);
    try {
      await setPin(newPin, enableBioCheckbox && bioCap.isAvailable);
      setToastMessage(t("lock.status_enabled"));
      setTimeout(() => setToastMessage(null), 3000);
      resetForm();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to set PIN");
    } finally {
      setBusy(false);
    }
  };

  const handleChangePin = async () => {
    setErrorMessage(null);
    if (!currentPin) {
      setErrorMessage(t("lock.enter_pin"));
      return;
    }
    const ruleCheck = validatePinRules(newPin);
    if (!ruleCheck.valid) {
      setErrorMessage(ruleCheck.error ?? t("lock.pin_rules_help"));
      return;
    }
    if (newPin !== confirmPin) {
      setErrorMessage(t("lock.pin_mismatch"));
      return;
    }

    setBusy(true);
    try {
      await changePin(currentPin, newPin);
      setToastMessage(t("lock.change_pin") + " ✓");
      setTimeout(() => setToastMessage(null), 3000);
      resetForm();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to change PIN");
    } finally {
      setBusy(false);
    }
  };

  const handleDisableLock = async () => {
    setErrorMessage(null);
    if (!currentPin) {
      setErrorMessage(t("lock.enter_pin"));
      return;
    }

    setBusy(true);
    try {
      const { verifyPin } = await import("@/lib/lock/crypto");
      if (!record) throw new Error("No lock record");
      const valid = await verifyPin(currentPin, record.salt, record.pin_hash, record.iterations);
      if (!valid) {
        setErrorMessage(t("lock.incorrect_pin"));
        setBusy(false);
        return;
      }

      await disableLock(true);
      setToastMessage(t("lock.status_disabled"));
      setTimeout(() => setToastMessage(null), 3000);
      resetForm();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to turn off lock");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleBiometrics = async (enabled: boolean) => {
    setErrorMessage(null);
    try {
      await setBiometricEnabled(enabled);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Biometric update failed");
    }
  };

  const handleAutoLockChange = async (delay: AutoLockDelay) => {
    try {
      await setAutoLockDelay(delay);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to set auto-lock delay");
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-black font-sans flex flex-col pb-24 text-zinc-950 dark:text-zinc-50">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/settings/"
              id="lock-back-button"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              aria-label={t("common.back")}
            >
              ←
            </Link>
            <div>
              <h1 className="text-lg font-bold text-zinc-900 dark:text-zinc-50 leading-tight">
                {t("lock.title")}
              </h1>
              <p className="text-xs text-emerald-800 dark:text-emerald-400 font-medium">
                {t("lock.subtitle")}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Toast / Error alerts */}
        {toastMessage && (
          <div
            id="lock-toast-success"
            role="status"
            className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs font-semibold shadow-xs flex items-center justify-between animate-fade-in"
          >
            <span>✓ {toastMessage}</span>
            <button
              onClick={() => setToastMessage(null)}
              className="text-emerald-700 dark:text-emerald-400 font-bold ml-4"
            >
              ×
            </button>
          </div>
        )}

        {errorMessage && (
          <div
            id="lock-toast-error"
            role="alert"
            className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs font-semibold shadow-xs flex items-center justify-between animate-fade-in"
          >
            <span>⚠️ {errorMessage}</span>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-rose-700 dark:text-rose-400 font-bold ml-4"
            >
              ×
            </button>
          </div>
        )}

        {/* 1. STATUS CARD */}
        <section
          aria-labelledby="lock-status-heading"
          className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <h2 id="lock-status-heading" className="text-base font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
                <span>🔒</span>
                <span>{t("lock.settings_title")}</span>
              </h2>
              <div className="flex items-center gap-2 pt-0.5">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    isEnabled
                      ? "bg-emerald-500 ring-4 ring-emerald-100 dark:ring-emerald-950"
                      : "bg-zinc-400 ring-4 ring-zinc-100 dark:ring-zinc-800"
                  }`}
                />
                <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                  {isEnabled ? t("lock.status_enabled") : t("lock.status_disabled")}
                </span>
              </div>
            </div>

            {mode === "view" && (
              <div>
                {!isEnabled ? (
                  <button
                    type="button"
                    id="btn-open-set-pin"
                    onClick={() => {
                      resetForm();
                      setMode("set");
                    }}
                    className="min-h-[48px] px-5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm flex items-center justify-center transition"
                  >
                    {t("lock.set_pin")}
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      id="btn-open-change-pin"
                      onClick={() => {
                        resetForm();
                        setMode("change");
                      }}
                      className="min-h-[44px] px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200 transition"
                    >
                      {t("lock.change_pin")}
                    </button>
                    <button
                      type="button"
                      id="btn-open-disable-lock"
                      onClick={() => {
                        resetForm();
                        setMode("disable");
                      }}
                      className="min-h-[44px] px-3.5 rounded-xl border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold text-rose-700 dark:text-rose-300 transition"
                    >
                      {t("lock.turn_off")}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Form: SET PIN */}
          {mode === "set" && (
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-4 pt-4 animate-fade-in">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                {t("lock.set_pin")}
              </h3>

              <div className="space-y-3">
                <div>
                  <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                    {t("lock.new_pin")}
                  </label>
                  <input
                    type={showPins ? "text" : "password"}
                    inputMode="numeric"
                    autoComplete="off"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    placeholder="••••"
                    maxLength={6}
                    className="w-full min-h-[48px] rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 text-base tracking-widest text-zinc-900 dark:text-zinc-50 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                    {t("lock.confirm_new_pin")}
                  </label>
                  <input
                    type={showPins ? "text" : "password"}
                    inputMode="numeric"
                    autoComplete="off"
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value)}
                    placeholder="••••"
                    maxLength={6}
                    className="w-full min-h-[48px] rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 text-base tracking-widest text-zinc-900 dark:text-zinc-50 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-500 dark:text-zinc-400">
                    {t("lock.pin_rules_help")}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPins(!showPins)}
                    className="font-semibold text-zinc-600 dark:text-zinc-300 p-1"
                  >
                    {showPins ? "🙈" : "👁️"}
                  </button>
                </div>

                {bioCap.isAvailable && (
                  <label className="flex items-center gap-3 p-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 cursor-pointer min-h-[48px]">
                    <input
                      type="checkbox"
                      checked={enableBioCheckbox}
                      onChange={(e) => setEnableBioCheckbox(e.target.checked)}
                      className="h-5 w-5 rounded accent-emerald-700"
                    />
                    <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      {t("lock.biometric_toggle")}
                    </span>
                  </label>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  id="btn-save-new-pin"
                  disabled={busy || newPin.length < 4 || confirmPin.length < 4}
                  onClick={() => void handleSetPin()}
                  className="flex-1 min-h-[48px] rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-2 transition disabled:opacity-40"
                >
                  {busy ? "Saving…" : t("lock.set_pin")}
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="min-h-[48px] px-4 rounded-2xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 font-semibold text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
                >
                  {t("lock.cancel")}
                </button>
              </div>
            </div>
          )}

          {/* Form: CHANGE PIN */}
          {mode === "change" && (
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 space-y-4 pt-4 animate-fade-in">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                {t("lock.change_pin")}
              </h3>

              <div className="space-y-3">
                <div>
                  <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                    {t("lock.current_pin")}
                  </label>
                  <input
                    type={showPins ? "text" : "password"}
                    inputMode="numeric"
                    autoComplete="off"
                    value={currentPin}
                    onChange={(e) => setCurrentPin(e.target.value)}
                    placeholder="••••"
                    maxLength={6}
                    className="w-full min-h-[48px] rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 text-base tracking-widest text-zinc-900 dark:text-zinc-50 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                    {t("lock.new_pin")}
                  </label>
                  <input
                    type={showPins ? "text" : "password"}
                    inputMode="numeric"
                    autoComplete="off"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    placeholder="••••"
                    maxLength={6}
                    className="w-full min-h-[48px] rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 text-base tracking-widest text-zinc-900 dark:text-zinc-50 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                    {t("lock.confirm_new_pin")}
                  </label>
                  <input
                    type={showPins ? "text" : "password"}
                    inputMode="numeric"
                    autoComplete="off"
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value)}
                    placeholder="••••"
                    maxLength={6}
                    className="w-full min-h-[48px] rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 text-base tracking-widest text-zinc-900 dark:text-zinc-50 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-500 dark:text-zinc-400">
                    {t("lock.pin_rules_help")}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPins(!showPins)}
                    className="font-semibold text-zinc-600 dark:text-zinc-300 p-1"
                  >
                    {showPins ? "🙈" : "👁️"}
                  </button>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  id="btn-save-changed-pin"
                  disabled={busy || !currentPin || newPin.length < 4 || confirmPin.length < 4}
                  onClick={() => void handleChangePin()}
                  className="flex-1 min-h-[48px] rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-2 transition disabled:opacity-40"
                >
                  {busy ? "Updating…" : t("lock.change_pin")}
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="min-h-[48px] px-4 rounded-2xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 font-semibold text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
                >
                  {t("lock.cancel")}
                </button>
              </div>
            </div>
          )}

          {/* Form: DISABLE LOCK */}
          {mode === "disable" && (
            <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 space-y-4 pt-4 animate-fade-in">
              <h3 className="text-sm font-bold text-rose-800 dark:text-rose-300">
                {t("lock.turn_off")}
              </h3>

              <div>
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block mb-1">
                  {t("lock.current_pin")}
                </label>
                <input
                  type={showPins ? "text" : "password"}
                  inputMode="numeric"
                  autoComplete="off"
                  value={currentPin}
                  onChange={(e) => setCurrentPin(e.target.value)}
                  placeholder="••••"
                  maxLength={6}
                  className="w-full min-h-[48px] rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 text-base tracking-widest text-zinc-900 dark:text-zinc-50 focus:border-rose-600 focus:outline-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  id="btn-confirm-turn-off-lock"
                  disabled={busy || !currentPin}
                  onClick={() => void handleDisableLock()}
                  className="flex-1 min-h-[48px] rounded-2xl bg-rose-700 hover:bg-rose-800 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-2 transition disabled:opacity-40"
                >
                  {busy ? "Turning off…" : t("lock.turn_off")}
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="min-h-[48px] px-4 rounded-2xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 font-semibold text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
                >
                  {t("lock.cancel")}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* 2. BIOMETRIC & AUTO-LOCK SETTINGS (When Enabled) */}
        {isEnabled && mode === "view" && (
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 shadow-sm space-y-5">
            {/* Biometric Toggle Card */}
            {bioCap.isAvailable ? (
              <button
                type="button"
                id="toggle-biometrics"
                onClick={() => void handleToggleBiometrics(!record?.biometric_enabled)}
                className={`w-full min-h-[56px] p-4 rounded-2xl border text-left transition flex items-center justify-between gap-4 ${
                  record?.biometric_enabled
                    ? "bg-emerald-50/60 dark:bg-emerald-950/40 border-emerald-600 dark:border-emerald-500 ring-2 ring-emerald-600/20"
                    : "bg-zinc-50/60 dark:bg-zinc-800/40 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100"
                }`}
              >
                <div className="space-y-0.5">
                  <span className="text-sm font-bold text-zinc-900 dark:text-zinc-50 block">
                    {t("lock.biometric_toggle")}
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 block">
                    Fingerprint verification (with PIN fallback)
                  </span>
                </div>
                <div
                  className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
                    record?.biometric_enabled ? "bg-emerald-600" : "bg-zinc-300 dark:bg-zinc-700"
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      record?.biometric_enabled ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </div>
              </button>
            ) : (
              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400">
                ℹ️ {t("lock.biometric_unavailable")}
              </div>
            )}

            {/* Auto-Lock Delay Choice */}
            <div className="space-y-2 pt-1">
              <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block">
                ⏱️ {t("lock.auto_lock_label")}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { delay: 0 as AutoLockDelay, label: t("lock.auto_lock_immediately") },
                  { delay: 30 as AutoLockDelay, label: t("lock.auto_lock_30s") },
                  { delay: 300 as AutoLockDelay, label: t("lock.auto_lock_5m") },
                ].map((item) => (
                  <button
                    key={item.delay}
                    type="button"
                    onClick={() => void handleAutoLockChange(item.delay)}
                    className={`min-h-[48px] p-2.5 rounded-xl border text-center text-xs font-bold transition ${
                      autoLockDelay === item.delay
                        ? "bg-emerald-700 text-white border-emerald-700 shadow-xs"
                        : "bg-zinc-50 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 3. HONEST PRIVACY NOTE */}
        <section
          aria-labelledby="privacy-explanation-heading"
          className="p-5 rounded-3xl bg-zinc-100/70 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 space-y-1.5"
        >
          <h2
            id="privacy-explanation-heading"
            className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2"
          >
            <span>🛡️</span>
            <span>{t("lock.privacy_note_title")}</span>
          </h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            {t("lock.privacy_note_body")}
          </p>
        </section>
      </main>

      {/* Bottom Nav */}
      <CaregiverNav active="settings" />
    </div>
  );
}
