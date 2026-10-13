"use client";

import React, { useEffect, useState, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useAppLock } from "@/lib/lock/context";
import { LOCK_RESET_CONFIRMATION_WORD } from "@/lib/lock/config";

export function LockScreen() {
  const { t } = useTranslation();
  const {
    isCorrupted,
    record,
    unlockWithPin,
    unlockWithBiometrics,
    resetApp,
    getLockoutStatus,
  } = useAppLock();

  const [pin, setPin] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [remainingLockout, setRemainingLockout] = useState(0);

  // Forgot PIN modal
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [resetConfirmation, setResetConfirmation] = useState("");
  const [isResetting, setIsResetting] = useState(false);

  // Biometric prompt auto-attempt once on mount
  const hasPromptedBio = useRef(false);

  // Lockout countdown timer
  useEffect(() => {
    const updateLockout = () => {
      const status = getLockoutStatus();
      setRemainingLockout(status.remainingSeconds);
    };

    updateLockout();
    const interval = setInterval(updateLockout, 1000);
    return () => clearInterval(interval);
  }, [getLockoutStatus]);

  // Attempt biometrics once if enabled and not locked out
  useEffect(() => {
    if (
      !hasPromptedBio.current &&
      record?.biometric_enabled &&
      remainingLockout === 0 &&
      !isCorrupted
    ) {
      hasPromptedBio.current = true;
      void unlockWithBiometrics();
    }
  }, [record, remainingLockout, isCorrupted, unlockWithBiometrics]);

  // Auto-verify when 4 to 6 digits entered
  const handleDigitPress = (digit: string) => {
    if (remainingLockout > 0 || isVerifying || isCorrupted) return;
    if (pin.length >= 6) return;
    setErrorMessage(null);
    const nextPin = pin + digit;
    setPin(nextPin);
  };

  const handleBackspace = () => {
    if (remainingLockout > 0 || isVerifying || isCorrupted) return;
    setErrorMessage(null);
    setPin((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setPin("");
    setErrorMessage(null);
  };

  const handleSubmit = async () => {
    if (pin.length < 4 || remainingLockout > 0 || isVerifying || isCorrupted) return;
    setIsVerifying(true);
    setErrorMessage(null);

    try {
      const res = await unlockWithPin(pin);
      if (!res.success) {
        setErrorMessage(res.errorMessage ?? t("lock.incorrect_pin"));
        setPin("");
        if (res.isLockedOut) {
          setRemainingLockout(res.remainingSeconds ?? 30);
        }
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handleConfirmReset = async () => {
    if (resetConfirmation.trim().toUpperCase() !== LOCK_RESET_CONFIRMATION_WORD) {
      return;
    }
    setIsResetting(true);
    try {
      await resetApp();
      setShowForgotModal(false);
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div
      id="app-lock-screen"
      className="fixed inset-0 z-50 bg-white dark:bg-zinc-950 flex flex-col justify-between items-center p-6 text-zinc-900 dark:text-zinc-50 font-sans select-none overflow-y-auto"
    >
      {/* Top Header */}
      <div className="w-full max-w-xs flex flex-col items-center pt-8 text-center space-y-2">
        <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 flex items-center justify-center text-2xl shadow-xs">
          🔒
        </div>
        <h1 className="text-xl font-bold tracking-tight">
          {isCorrupted ? t("lock.corrupted_title") : t("lock.enter_pin")}
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs leading-relaxed">
          {isCorrupted ? t("lock.corrupted_desc") : t("lock.enter_pin_sub")}
        </p>
      </div>

      {/* Middle Content */}
      <div className="w-full max-w-xs flex flex-col items-center space-y-6 my-auto py-4">
        {/* Lockout Banner */}
        {remainingLockout > 0 && (
          <div
            id="lockout-timer-banner"
            role="alert"
            className="w-full p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-semibold text-center animate-pulse"
          >
            ⏳ {t("lock.locked_out", { seconds: remainingLockout })}
          </div>
        )}

        {/* Error Feedback */}
        {errorMessage && remainingLockout === 0 && (
          <div
            id="lock-error-banner"
            role="alert"
            className="w-full p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold text-center"
          >
            {errorMessage}
          </div>
        )}

        {/* Masked PIN Dots (Only if not corrupted) */}
        {!isCorrupted && (
          <div className="flex items-center justify-center gap-3 py-2" aria-label="PIN entry">
            {[0, 1, 2, 3, 4, 5].map((idx) => {
              const isFilled = idx < pin.length;
              return (
                <div
                  key={idx}
                  className={`w-4 h-4 rounded-full transition-all ${
                    isFilled
                      ? "bg-emerald-700 dark:bg-emerald-400 scale-110 shadow-xs"
                      : "bg-zinc-200 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700"
                  }`}
                />
              );
            })}
          </div>
        )}

        {/* Keypad Grid (Only if not corrupted) */}
        {!isCorrupted && (
          <div className="grid grid-cols-3 gap-3 w-full">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((num) => (
              <button
                key={num}
                type="button"
                disabled={remainingLockout > 0 || isVerifying}
                onClick={() => handleDigitPress(num)}
                className="min-h-[56px] rounded-2xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-xl font-bold text-zinc-900 dark:text-zinc-50 flex items-center justify-center active:scale-95 transition disabled:opacity-40"
              >
                {num}
              </button>
            ))}

            {/* Bottom Row: Biometric / Clear, '0', and Backspace */}
            {record?.biometric_enabled ? (
              <button
                type="button"
                id="btn-bio-unlock"
                disabled={remainingLockout > 0 || isVerifying}
                onClick={() => void unlockWithBiometrics()}
                className="min-h-[56px] rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-emerald-800 dark:text-emerald-300 flex items-center justify-center active:scale-95 transition disabled:opacity-40"
                title={t("lock.use_biometrics")}
                aria-label={t("lock.use_biometrics")}
              >
                👆
              </button>
            ) : (
              <button
                type="button"
                onClick={handleClear}
                disabled={pin.length === 0 || remainingLockout > 0}
                className="min-h-[56px] rounded-2xl text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-300 flex items-center justify-center active:scale-95 transition disabled:opacity-20"
              >
                C
              </button>
            )}

            <button
              type="button"
              disabled={remainingLockout > 0 || isVerifying}
              onClick={() => handleDigitPress("0")}
              className="min-h-[56px] rounded-2xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-xl font-bold text-zinc-900 dark:text-zinc-50 flex items-center justify-center active:scale-95 transition disabled:opacity-40"
            >
              0
            </button>

            <button
              type="button"
              id="btn-keypad-backspace"
              disabled={pin.length === 0 || remainingLockout > 0 || isVerifying}
              onClick={handleBackspace}
              className="min-h-[56px] rounded-2xl bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-lg font-bold text-zinc-600 dark:text-zinc-400 flex items-center justify-center active:scale-95 transition disabled:opacity-30"
              aria-label="Backspace"
            >
              ⌫
            </button>
          </div>
        )}

        {/* Unlock Submit Button */}
        {!isCorrupted && pin.length >= 4 && (
          <button
            type="button"
            id="btn-submit-pin"
            disabled={isVerifying || remainingLockout > 0}
            onClick={() => void handleSubmit()}
            className="w-full min-h-[52px] rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 active:scale-98 transition disabled:opacity-50"
          >
            {isVerifying ? (
              <span className="animate-spin inline-block">⏳</span>
            ) : (
              t("lock.enter_pin")
            )}
          </button>
        )}
      </div>

      {/* Bottom Footer: Forgot PIN */}
      <div className="w-full max-w-xs flex flex-col items-center pb-6">
        <button
          type="button"
          id="btn-forgot-pin"
          onClick={() => setShowForgotModal(true)}
          className="text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 underline py-2 min-h-[44px]"
        >
          {t("lock.forgot_pin")}
        </button>
      </div>

      {/* Forgot PIN / Reset App Modal */}
      {showForgotModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-60 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-xl">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-rose-700 dark:text-rose-400 flex items-center gap-2">
                <span>⚠️</span>
                <span>{t("lock.forgot_pin_title")}</span>
              </h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                {t("lock.forgot_pin_desc")}
              </p>
            </div>

            <div className="space-y-1.5 pt-2">
              <label className="text-xs font-bold text-zinc-800 dark:text-zinc-200 block">
                {t("lock.type_reset_to_confirm")}
              </label>
              <input
                type="text"
                value={resetConfirmation}
                onChange={(e) => setResetConfirmation(e.target.value)}
                placeholder={LOCK_RESET_CONFIRMATION_WORD}
                className="w-full min-h-[48px] rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3.5 text-sm uppercase font-mono tracking-widest text-zinc-900 dark:text-zinc-50 focus:border-rose-600 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                id="btn-confirm-wipe-app"
                disabled={
                  resetConfirmation.trim().toUpperCase() !== LOCK_RESET_CONFIRMATION_WORD ||
                  isResetting
                }
                onClick={() => void handleConfirmReset()}
                className="w-full min-h-[52px] rounded-2xl bg-rose-700 hover:bg-rose-800 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition disabled:opacity-40"
              >
                {isResetting ? "Resetting…" : t("lock.reset_button")}
              </button>

              <button
                type="button"
                disabled={isResetting}
                onClick={() => {
                  setShowForgotModal(false);
                  setResetConfirmation("");
                }}
                className="w-full min-h-[48px] rounded-2xl border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 font-bold text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
              >
                {t("lock.cancel")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
