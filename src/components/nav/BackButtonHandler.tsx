"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";

const ROOT_PAGES = ["/", "/children", "/growth", "/vaccines", "/settings"];

export function BackButtonHandler() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let handle: { remove: () => Promise<void> } | undefined;

    void import("@capacitor/app").then(({ App }) => {
      App.addListener("backButton", ({ canGoBack }) => {
        const pathname = window.location.pathname;
        const isRootPage = ROOT_PAGES.includes(pathname);

        if (!canGoBack || isRootPage) {
          void App.exitApp();
        } else {
          window.history.back();
        }
      }).then((listenerHandle) => {
        handle = listenerHandle;
      });
    });

    return () => {
      void handle?.remove();
    };
  }, []);

  return null;
}
