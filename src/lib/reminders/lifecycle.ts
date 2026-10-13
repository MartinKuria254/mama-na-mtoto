import { Capacitor } from "@capacitor/core";
import type { ReminderLifecycleSource } from "./coordinator";

export function createReminderLifecycleSource(): ReminderLifecycleSource {
  return {
    subscribe(onResume) {
      let disposed = false;
      let nativeHandle: { remove: () => Promise<void> } | undefined;

      if (!Capacitor.isNativePlatform() && typeof document !== "undefined") {
        const onVisibilityChange = () => {
          if (document.visibilityState === "visible") onResume();
        };
        document.addEventListener("visibilitychange", onVisibilityChange);
        return () => document.removeEventListener("visibilitychange", onVisibilityChange);
      }

      if (Capacitor.isNativePlatform()) {
        void import("@capacitor/app")
          .then(({ App }) =>
            App.addListener("appStateChange", ({ isActive }) => {
              if (!disposed && isActive) onResume();
            })
          )
          .then((handle) => {
            if (disposed) void handle.remove();
            else nativeHandle = handle;
          })
          .catch(() => {});
      }

      return () => {
        disposed = true;
        void nativeHandle?.remove();
      };
    },
  };
}

export function routeForNotification(
  payload: unknown,
  navigate: (path: string) => void
): void {
  void payload;
  // TODO: Route to the child's detail screen once that screen is available.
  navigate("/settings/reminders/");
}