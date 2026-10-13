"use client";

import Link from "next/link";

const ENABLED = process.env.NEXT_PUBLIC_ENABLE_DEV_TOOLS === "true";

const tools = [
  { href: "/dev/growth/", label: "WHO growth calculator" },
  { href: "/dev/kepi/", label: "KEPI schedule checks" },
  { href: "/dev/vaccines/", label: "Vaccine engine" },
  { href: "/dev/database/", label: "Database inspector" },
  { href: "/dev/reminders/", label: "Reminder planner and device state" },
];

export default function DeveloperToolsPage() {
  if (!ENABLED) {
    return <main className="mx-auto max-w-2xl p-6 text-base">Developer tools are disabled.</main>;
  }

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-4 pb-10 text-zinc-950 dark:text-zinc-50 sm:p-6">
      <header className="flex items-center justify-between border-b border-zinc-200 pb-4 dark:border-zinc-800">
        <h1 className="text-xl font-bold">Developer tools</h1>
        <Link href="/" className="flex min-h-11 items-center rounded-md border px-4 text-base dark:border-zinc-700">
          Home
        </Link>
      </header>
      <nav aria-label="Developer tools" className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {tools.map((tool) => (
          <Link key={tool.href} href={tool.href} className="flex min-h-14 items-center justify-between gap-4 py-3 text-base font-semibold">
            {tool.label}
            <span aria-hidden>→</span>
          </Link>
        ))}
      </nav>
    </main>
  );
}