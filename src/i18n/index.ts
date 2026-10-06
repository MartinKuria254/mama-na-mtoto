/**
 * i18n Configuration for Mama na Mtoto.
 *
 * Uses i18next + react-i18next in pure client-side mode with static export.
 *
 * RATIONALE:
 * - Completely offline-first: all translations are bundled statically into the client code.
 * - No server runtime, middleware, or edge functions needed (100% compatible with `output: 'export'`).
 * - Seamless language switching between English ('en') and Kiswahili ('sw').
 */

import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";
import sw from "./sw.json";

export const defaultNS = "translation";
export const resources = {
  en: { translation: en },
  sw: { translation: sw },
} as const;

if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    lng: "en",
    fallbackLng: "en",
    resources,
    defaultNS,
    interpolation: {
      escapeValue: false, // React already escapes values
    },
    react: {
      useSuspense: false, // Safe for static prerendering and offline SPA
    },
  });
}

export default i18n;
