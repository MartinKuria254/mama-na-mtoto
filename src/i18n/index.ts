/**
 * Client-side i18n setup for static export.
 *
 * Library: `i18next` + `react-i18next`.
 * These run entirely in the browser, so they work with Next.js `output: "export"`
 * (no middleware, no server-only locale routing).
 */

import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";
import sw from "./sw.json";

export const supportedLanguages = ["en", "sw"] as const;
export type AppLanguage = (typeof supportedLanguages)[number];

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources: {
      en: { translation: en },
      sw: { translation: sw },
    },
    lng: "en",
    fallbackLng: "en",
    interpolation: {
      escapeValue: false,
    },
  });
}

export default i18n;
