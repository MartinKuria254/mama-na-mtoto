import { describe, it, expect } from "vitest";
import i18n from "@/i18n";

describe("i18n configuration", () => {
  it("initializes with English as default language", () => {
    expect(i18n.language).toBe("en");
    expect(i18n.t("app.name")).toBe("Mama na Mtoto");
    expect(i18n.t("growth.wfa")).toBe("Weight-for-Age (WAZ)");
  });

  it("switches language to Kiswahili correctly", async () => {
    await i18n.changeLanguage("sw");
    expect(i18n.language).toBe("sw");
    expect(i18n.t("app.name")).toBe("Mama na Mtoto");
    expect(i18n.t("growth.wfa")).toBe("Uzito kulingana na Umri (WAZ)");
    expect(i18n.t("common.save")).toBe("Hifadhi");

    // Reset back to English
    await i18n.changeLanguage("en");
    expect(i18n.language).toBe("en");
  });

  it("provides notification permission errors in both supported languages", async () => {
    await i18n.changeLanguage("en");
    expect(i18n.t("onboarding.notifications.error")).not.toBe("onboarding.notifications.error");
    expect(i18n.t("reminders_page.permission_app_required")).not.toBe(
      "reminders_page.permission_app_required"
    );
    expect(i18n.t("reminders_page.permission_request_error")).not.toBe(
      "reminders_page.permission_request_error"
    );

    await i18n.changeLanguage("sw");
    expect(i18n.t("onboarding.notifications.error")).not.toBe("onboarding.notifications.error");
    expect(i18n.t("reminders_page.permission_app_required")).not.toBe(
      "reminders_page.permission_app_required"
    );
    expect(i18n.t("reminders_page.permission_request_error")).not.toBe(
      "reminders_page.permission_request_error"
    );

    await i18n.changeLanguage("en");
  });
});
