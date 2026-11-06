import type { Metadata, Viewport } from "next";
import "./globals.css";
import { DatabaseProvider } from "@/lib/db/context";
import { ReminderLifecycle } from "@/components/reminders/ReminderLifecycle";
import { AppLockProvider } from "@/lib/lock/context";
import { LockGate } from "@/components/lock/LockGate";
import { BackButtonHandler } from "@/components/nav/BackButtonHandler";

export const metadata: Metadata = {
  title: "Mama na Mtoto",
  description: "Offline-first Child Welfare & Growth Monitoring (MOH 216)",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">
        <DatabaseProvider>
          <AppLockProvider>
            <BackButtonHandler />
            <ReminderLifecycle />
            <LockGate>{children}</LockGate>
          </AppLockProvider>
        </DatabaseProvider>
      </body>
    </html>
  );
}

