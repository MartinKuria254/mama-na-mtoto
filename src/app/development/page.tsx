"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslation } from "react-i18next";
import "@/i18n";
import { useRepositories } from "@/lib/db/context";
import type { Child, MilestoneCheckpointFlag, MilestoneObservation } from "@/lib/db/schema";
import { DevelopmentMilestoneService } from "@/lib/db/services/milestones";
import { getChecklist, getGuidance } from "@/lib/milestones/engine";
import { milestoneText } from "@/lib/milestones/data";
import type { MilestoneAnswer } from "@/lib/db/schema";
import { localDateString } from "@/lib/db/repositories/milestones";

function DevelopmentContent() {
  const params = useSearchParams();
  const childId = params.get("id");
  const { t, i18n } = useTranslation();
  const { repositories, status } = useRepositories();
  const [child, setChild] = useState<Child | null>(null);
  const [observations, setObservations] = useState<MilestoneObservation[]>([]);
  const [flags, setFlags] = useState<MilestoneCheckpointFlag[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const [openDetails, setOpenDetails] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState(false);

  const load = useCallback(async () => {
    if (!repositories || !childId) return;
    try {
      const bundle = await new DevelopmentMilestoneService(repositories).getDevelopmentBundle(
        childId
      );
      setChild(bundle.child);
      setObservations(bundle.observations);
      setFlags(bundle.checkpoints);
      const current = getChecklist(
        bundle.child,
        bundle.observations,
        bundle.checkpoints,
        localDateString()
      ).current;
      setSelected((old) => old ?? current.months);
    } catch {
      setError(true);
    }
  }, [repositories, childId]);
  useEffect(() => {
    if (status === "ready") void load();
  }, [status, load]);

  const today = localDateString();
  const checklist = useMemo(
    () => (child ? getChecklist(child, observations, flags, today) : null),
    [child, observations, flags, today]
  );
  const guidance = checklist ? getGuidance(checklist) : null;
  const active = checklist?.checkpoints.find((checkpoint) => checkpoint.months === selected);
  const service = repositories ? new DevelopmentMilestoneService(repositories) : null;
  const choose = async (code: string, answer: MilestoneAnswer) => {
    if (!service || !childId) return;
    const current = observations.find((row) => row.milestone_code === code);
    if (current?.answer === answer) await service.clearAnswer(childId, code);
    else await service.setAnswer(childId, code, answer, current?.observed_date, current?.note);
    await load();
  };
  const saveDetails = async (code: string, field: "observedDate" | "note", value: string) => {
    if (!service || !childId) return;
    const current = observations.find((row) => row.milestone_code === code);
    if (!current || current.answer !== "yes") return;
    try {
      await service.setAnswer(
        childId,
        code,
        "yes",
        field === "observedDate" ? value || null : current.observed_date,
        field === "note" ? value || null : current.note
      );
      setSaveError(false);
      await load();
    } catch {
      setSaveError(true);
    }
  };
  const setLost = async (months: number, lost: boolean) => {
    if (service && childId) {
      await service.setLostSkill(childId, months, lost);
      await load();
    }
  };

  if (!childId || error || status === "error")
    return (
      <main className="p-6">
        <p role="alert">{t("development.error")}</p>
        <Link href="/children/">{t("common.back")}</Link>
      </main>
    );
  if (!child || !checklist || !active)
    return (
      <main className="p-6" aria-busy="true">
        {t("development.loading")}
      </main>
    );
  return (
    <main className="min-h-screen bg-zinc-50 dark:bg-black text-zinc-900 dark:text-zinc-50 px-4 py-5 pb-12">
      <div className="max-w-xl mx-auto space-y-5">
        <header className="flex items-center gap-3">
          <Link
            href={`/child/?id=${encodeURIComponent(child.id)}`}
            className="min-w-11 min-h-11 flex items-center justify-center"
            aria-label={t("common.back")}
          >
            ←
          </Link>
          <div>
            <h1 className="text-xl font-bold">{t("development.title")}</h1>
            <p className="text-sm">
              {child.first_name} · {t("development.age", { months: checklist.effectiveAgeMonths })}
            </p>
          </div>
        </header>
        <nav aria-label={t("development.title")} className="flex gap-2 overflow-x-auto pb-1">
          {checklist.checkpoints.map((checkpoint) => (
            <button
              type="button"
              key={checkpoint.months}
              onClick={() => setSelected(checkpoint.months)}
              aria-current={checkpoint.months === checklist.current.months ? "step" : undefined}
              aria-pressed={checkpoint.months === selected}
              className={`shrink-0 min-h-12 rounded-xl px-3 border text-sm ${checkpoint.months === checklist.current.months ? "border-emerald-700 bg-emerald-50 dark:bg-emerald-950" : "border-zinc-300 dark:border-zinc-700"} ${checkpoint.months === selected ? "ring-2 ring-emerald-500" : ""}`}
            >
              <span className="block">{checkpoint.months}m</span>
              <span className="text-xs">
                {checkpoint.yesCount}/{checkpoint.total}
              </span>
            </button>
          ))}
        </nav>
        {guidance?.level !== "none" && guidance?.message && (
          <aside
            className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950 p-4"
            role="status"
          >
            <p>{t(guidance.level === "soon" ? "development.soon" : "development.mention")}</p>
            <p className="mt-2 text-sm">{t("development.best_know")}</p>
          </aside>
        )}
        {saveError && (
          <p role="alert" className="text-sm">
            {t("development.error")}
          </p>
        )}
        <section className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4 space-y-5">
          <div>
            <h2 className="font-semibold">
              {t("development.checkpoint", { months: active.months })}
              {active.state === "coming soon" ? ` · ${t("development.coming_soon")}` : ""}
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              {t("development.reassurance")}
            </p>
            <p className="text-sm mt-1">{t("development.best_know")}</p>
          </div>
          {(["SOC", "LAN", "COG", "MOV"] as const).map((area) => (
            <section key={area} className="space-y-3">
              <h3 className="font-semibold">{t(`development.areas.${area}`)}</h3>
              {area === "LAN" && <p className="text-sm">{t("development.language_hint")}</p>}
              {active.items
                .filter((item) => item.area === area)
                .map((item) => (
                  <article
                    key={item.code}
                    className="border-t border-zinc-200 dark:border-zinc-700 pt-3"
                  >
                    <p>{milestoneText(item, i18n.language === "sw" ? "sw" : "en")}</p>
                    {item.flags.needs_materials && (
                      <p className="text-sm text-zinc-600 dark:text-zinc-300 mt-1">
                        {t("development.materials")}
                      </p>
                    )}
                    <div className="grid grid-cols-3 gap-2 mt-3">
                      {(["yes", "not_yet", "not_sure"] as const).map((answer) => (
                        <button
                          key={answer}
                          type="button"
                          onClick={() => void choose(item.code, answer)}
                          aria-pressed={item.answer === answer}
                          className={`min-h-12 rounded-lg border text-sm ${item.answer === answer ? "border-emerald-700 bg-emerald-100 dark:bg-emerald-900" : "border-zinc-300 dark:border-zinc-700"}`}
                        >
                          {t(`development.${answer}`)}
                        </button>
                      ))}
                    </div>
                    {item.answer === "yes" && (
                      <div className="mt-3">
                        <button
                          type="button"
                          className="min-h-11 underline"
                          onClick={() =>
                            setOpenDetails(openDetails === item.code ? null : item.code)
                          }
                        >
                          {t("development.add_details")}
                        </button>
                        {openDetails === item.code && (
                          <div className="space-y-3 mt-2">
                            <label className="block text-sm">
                              {t("common.date")}
                              <input
                                aria-label={t("common.date")}
                                type="date"
                                min={child.date_of_birth}
                                max={today}
                                value={item.observedDate ?? ""}
                                onChange={(event) =>
                                  void saveDetails(item.code, "observedDate", event.target.value)
                                }
                                className="block w-full min-h-11 text-base rounded border p-2"
                              />
                            </label>
                            <label className="block text-sm">
                              {t("development.note")}
                              <textarea
                                value={noteDrafts[item.code] ?? item.note ?? ""}
                                maxLength={280}
                                onChange={(event) =>
                                  setNoteDrafts((drafts) => ({
                                    ...drafts,
                                    [item.code]: event.target.value,
                                  }))
                                }
                                onBlur={(event) =>
                                  void saveDetails(item.code, "note", event.target.value)
                                }
                                className="block w-full min-h-20 text-base rounded border p-2"
                              />
                              <span>
                                {(noteDrafts[item.code] ?? item.note ?? "").length}/280 ·{" "}
                                {t("development.note_hint")}
                              </span>
                            </label>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                ))}
            </section>
          ))}
          <section className="border-t pt-4">
            <h3 className="font-semibold">{t("development.lost_question")}</h3>
            <div className="grid grid-cols-2 gap-3 mt-2">
              {[true, false].map((value) => (
                <button
                  key={String(value)}
                  type="button"
                  onClick={() => void setLost(active.months, value)}
                  aria-pressed={active.lostSkill === value}
                  className="min-h-12 rounded-lg border border-zinc-300 dark:border-zinc-700"
                >
                  {t(value ? "development.lost_yes" : "development.lost_no")}
                </button>
              ))}
            </div>
          </section>
        </section>
        <footer className="text-sm text-zinc-600 dark:text-zinc-400 space-y-2">
          <p>{t("development.footer")}</p>
          <p>{t("development.source")}</p>
        </footer>
      </div>
    </main>
  );
}

export default function DevelopmentPage() {
  return (
    <Suspense fallback={<main className="p-6">Loading…</main>}>
      <DevelopmentContent />
    </Suspense>
  );
}
