import { afterEach, describe, expect, it, vi } from "vitest";
import { ChildService } from "@/lib/db/services/child";
import { VisitService } from "@/lib/db/services/visit";
import { ImmunizationService } from "@/lib/db/services/immunization";
import {
  createInMemoryDatabase,
  createSqliteDatabase,
  type Database,
} from "@/lib/db/repositories";
import { NodeSqliteDriver } from "@/lib/db/driver-node";
import { MIGRATIONS, runMigrations } from "@/lib/db/migrations";
import { subscribeDatabaseChanges } from "@/lib/db/repository-events";
import { assessVisit } from "@/lib/growth/assess";
import { getGrowthTrendAlert } from "@/lib/child/childDetail";
import { buildSchedule } from "@/lib/kepi/schedule";
import {
  collectBackupData,
  createBackupText,
  decodeBackupText,
  restoreBackupText,
  CURRENT_SCHEMA_VERSION,
  type BackupData,
} from "@/lib/export/backup";
import { shouldPromptBackup } from "@/lib/export/backupPrompt";
import type { Child } from "@/lib/db/schema";
import type { ImportSnapshot } from "@/lib/db/repositories";

const PASSWORD = "SYNTHETIC-safe-password";
const FIXED_NOW = new Date("2026-10-13T12:00:00.000Z");

type Backend = "memory" | "sqlite";

async function openDatabase(backend: Backend): Promise<Database> {
  if (backend === "memory") return createInMemoryDatabase();
  const driver = new NodeSqliteDriver(":memory:");
  await driver.open();
  await runMigrations(driver, MIGRATIONS[MIGRATIONS.length - 1].id);
  return createSqliteDatabase(driver);
}

async function createSyntheticRecords(database: Database): Promise<void> {
  const children = [
    {
      id: "SYNTHETIC-backup-child-001",
      first_name: "SYNTHETIC_Amani",
      last_name: "SYNTHETIC_Test",
      sex: "female" as const,
      date_of_birth: "2026-01-01",
      gestational_age_weeks: 39,
      birth_weight_kg: 3.1,
      malaria_vaccine_area: "no" as const,
      yellow_fever_area: "no" as const,
    },
    {
      id: "SYNTHETIC-backup-child-002",
      first_name: "SYNTHETIC_Nia",
      last_name: "SYNTHETIC_Test",
      sex: "male" as const,
      date_of_birth: "2026-02-01",
      gestational_age_weeks: 40,
      birth_weight_kg: 3.3,
      malaria_vaccine_area: "unknown" as const,
      yellow_fever_area: "unknown" as const,
    },
  ];
  const service = new ChildService(database);
  for (const child of children) await service.createChild(child);

  const visitService = new VisitService(database);
  for (const child of children) {
    await visitService.addVisitWithAssessment(child.id, {
      visit_date: "2026-09-01",
      weight_kg: 7.4,
      length_height_cm: 66.5,
      length_measured_lying: true,
      head_circumference_cm: 43,
      muac_cm: 14,
      bilateral_oedema: false,
      clinical_notes: "SYNTHETIC: backup round-trip fixture",
    });
  }

  const vaccineService = new ImmunizationService(database);
  await vaccineService.recordDose(children[0].id, "BCG", 1, "2026-01-02");
  await vaccineService.recordDose(children[1].id, "OPV_0", 1, "2026-02-02");
  await database.settings.set("language", "sw");
  await database.settings.set("show_child_name_in_notifications", "false");
  await database.settings.set("reminders_enabled", "true");
  await database.settings.set("lock_enabled", "true");
  await database.settings.set("battery_guidance_seen", "true");
  await database.settings.set("last_backup_at", "2026-08-01T00:00:00.000Z");
}

async function derivedOutputs(database: Database) {
  const children = await database.children.findAll();
  const child = children[0];
  const [visits, indicatorResults, doses] = await Promise.all([
    database.visits.findByChildId(child.id),
    database.indicatorResults.findByChildId(child.id),
    database.immunizations.findByChildId(child.id),
  ]);
  const vaccineChild = {
    id: child.id,
    date_of_birth: child.date_of_birth,
    sex: child.sex,
    malaria_vaccine_area: child.malaria_vaccine_area,
    yellow_fever_area: child.yellow_fever_area,
  };
  const schedule = buildSchedule(
    vaccineChild,
    doses.map(({ vaccine_code, date_administered }) => ({ vaccine_code, date_administered })),
    "2026-10-13"
  );
  const visit = visits[0];
  const assessment = await assessVisit({
    sex: child.sex,
    date_of_birth: child.date_of_birth,
    visit_date: visit.visit_date,
    gestational_age_weeks: child.gestational_age_weeks,
    weight_kg: visit.weight_kg ?? 0,
    length_height_cm: visit.length_height_cm ?? 0,
    measured_lying: visit.length_measured_lying,
    head_circumference_cm: visit.head_circumference_cm ?? undefined,
    muac_mm: visit.muac_cm ? visit.muac_cm * 10 : undefined,
  });
  const trend = getGrowthTrendAlert(child, visits, indicatorResults);
  return { schedule, assessment, trend };
}

async function closeAll(...databases: Database[]) {
  await Promise.all(databases.map((database) => database.close()));
}

describe.each(["memory", "sqlite"] as const)("backup round trip (%s)", (backend) => {
  it("restores a fresh-install plain backup and preserves derived outputs", async () => {
    const source = await openDatabase(backend);
    const target = await openDatabase(backend);
    await createSyntheticRecords(source);
    await target.settings.set("lock_enabled", "false");
    await target.settings.set("battery_guidance_seen", "false");
    await target.settings.set("last_backup_at", "2026-10-01T00:00:00.000Z");
    const exported = await collectBackupData(source);
    const text = await createBackupText(exported, undefined, FIXED_NOW.toISOString());
    await restoreBackupText(target, text);
    expect(await collectBackupData(target)).toEqual(exported);
    expect(await derivedOutputs(target)).toEqual(await derivedOutputs(source));
    const settings = await target.settings.getAll();
    expect(settings.lock_enabled).toBe("false");
    expect(settings.battery_guidance_seen).toBe("false");
    expect(settings.last_backup_at).toBe("2026-10-01T00:00:00.000Z");
    await closeAll(source, target);
  });

  it("restores a fresh-install encrypted backup", async () => {
    const source = await openDatabase(backend);
    const target = await openDatabase(backend);
    await createSyntheticRecords(source);
    const exported = await collectBackupData(source);
    const text = await createBackupText(exported, PASSWORD, FIXED_NOW.toISOString());
    await restoreBackupText(target, text, PASSWORD);
    expect(await collectBackupData(target)).toEqual(exported);
    expect(await derivedOutputs(target)).toEqual(await derivedOutputs(source));
    await closeAll(source, target);
  });
});

describe("backup validation and atomic restore", () => {
  afterEach(() => vi.restoreAllMocks());

  it("rejects a wrong password with one generic error and leaves data unchanged", async () => {
    const source = await openDatabase("memory");
    const target = await openDatabase("memory");
    await createSyntheticRecords(source);
    await target.children.create({
      id: "SYNTHETIC-existing-target",
      first_name: "SYNTHETIC_Keep",
      last_name: "SYNTHETIC_Target",
      sex: "female",
      date_of_birth: "2026-01-01",
    });
    const before = await collectBackupData(target);
    const text = await createBackupText(await collectBackupData(source), PASSWORD, FIXED_NOW.toISOString());
    await expect(restoreBackupText(target, text, "wrong-password")).rejects.toMatchObject({
      code: "WRONG_PASSWORD_OR_DAMAGED",
      message: "Wrong password or damaged file.",
    });
    expect(await collectBackupData(target)).toEqual(before);
    await closeAll(source, target);
  });

  it("rejects data, checksum, ciphertext, and authenticated-header tampering without changing data", async () => {
    const target = await openDatabase("memory");
    const source = await openDatabase("memory");
    await createSyntheticRecords(source);
    await target.children.create({
      id: "SYNTHETIC-tamper-target",
      first_name: "SYNTHETIC_Keep",
      last_name: "SYNTHETIC_Target",
      sex: "male",
      date_of_birth: "2026-02-01",
    });
    const before = await collectBackupData(target);
    const plain = JSON.parse(await createBackupText(await collectBackupData(source), undefined, FIXED_NOW.toISOString())) as Record<string, unknown>;
    const changedData = structuredClone(plain);
    (changedData.data as BackupData).children[0].first_name = "SYNTHETIC_Changed";
    const changedChecksum = structuredClone(plain);
    const checksumValue = String(changedChecksum.checksum);
    changedChecksum.checksum = `${checksumValue.slice(0, -1)}${checksumValue.endsWith("0") ? "1" : "0"}`;
    const encrypted = JSON.parse(await createBackupText(await collectBackupData(source), PASSWORD, FIXED_NOW.toISOString())) as Record<string, unknown>;
    const changedCipher = structuredClone(encrypted);
    const cipherText = String(changedCipher.ciphertext);
    changedCipher.ciphertext = `${cipherText.slice(0, 8)}${cipherText[8] === "A" ? "B" : "A"}${cipherText.slice(9)}`;
    const changedHeader = structuredClone(encrypted);
    changedHeader.app_version = "tampered-version";

    for (const text of [
      JSON.stringify(changedData),
      JSON.stringify(changedChecksum),
      JSON.stringify(changedCipher),
      JSON.stringify(changedHeader),
    ]) {
      await expect(restoreBackupText(target, text, PASSWORD)).rejects.toMatchObject({
        code: "WRONG_PASSWORD_OR_DAMAGED",
      });
      expect(await collectBackupData(target)).toEqual(before);
    }
    await closeAll(source, target);
  }, 15000);

  it("rejects invalid foreign keys and duplicate doses before writes, and rolls back a forced mid-import failure", async () => {
    const source = await openDatabase("memory");
    const memoryTarget = await openDatabase("memory");
    await createSyntheticRecords(source);
    await memoryTarget.children.create({
      id: "SYNTHETIC-invalid-target",
      first_name: "SYNTHETIC_Keep",
      last_name: "SYNTHETIC_Target",
      sex: "female",
      date_of_birth: "2026-01-01",
    });
    const before = await collectBackupData(memoryTarget);
    const sourceData = await collectBackupData(source);
    const brokenVisit = structuredClone(sourceData);
    brokenVisit.visits[0].child_id = "SYNTHETIC_missing_child";
    const duplicateDose = structuredClone(sourceData);
    duplicateDose.immunizations.push({
      ...duplicateDose.immunizations[0],
      id: "SYNTHETIC_duplicate_dose-id",
    });
    for (const invalid of [brokenVisit, duplicateDose]) {
      await expect(restoreBackupText(memoryTarget, await createBackupText(invalid))).rejects.toMatchObject({
        code: "INVALID_CONTENT",
      });
      expect(await collectBackupData(memoryTarget)).toEqual(before);
    }
    await closeAll(memoryTarget);

    const driver = new NodeSqliteDriver(":memory:");
    await driver.open();
    await runMigrations(driver, MIGRATIONS[MIGRATIONS.length - 1].id);
    const sqlTarget = await createSqliteDatabase(driver);
    await sqlTarget.children.create({
      id: "SYNTHETIC-sqlite-kept",
      first_name: "SYNTHETIC_Keep",
      last_name: "SYNTHETIC_Target",
      sex: "female",
      date_of_birth: "2026-01-01",
    });
    const prior = await collectBackupData(sqlTarget);
    const originalRun = driver.run.bind(driver);
    vi.spyOn(driver, "run").mockImplementation(async (sql, params) => {
      if (sql.startsWith("INSERT INTO visits")) throw new Error("SYNTHETIC forced import failure");
      return originalRun(sql, params);
    });
    await expect(sqlTarget.importSnapshot({
      children: sourceData.children,
      visits: sourceData.visits,
      indicatorResults: sourceData.indicator_results,
      immunizations: sourceData.immunizations,
      settings: sourceData.settings,
    })).rejects.toThrow("SYNTHETIC forced import failure");
    expect(await collectBackupData(sqlTarget)).toEqual(prior);
    await closeAll(source, sqlTarget);
  });

  it("refuses newer versions, defaults legacy columns, and emits one import event only after success", async () => {
    const target = await openDatabase("memory");
    const source = await openDatabase("memory");
    await createSyntheticRecords(source);
    await target.children.create({
      id: "SYNTHETIC-version-target",
      first_name: "SYNTHETIC_Keep",
      last_name: "SYNTHETIC_Target",
      sex: "male",
      date_of_birth: "2026-03-01",
    });
    const before = await collectBackupData(target);
    const text = await createBackupText(await collectBackupData(source), undefined, FIXED_NOW.toISOString());
    for (const [field, value] of [["format_version", 2], ["schema_version", CURRENT_SCHEMA_VERSION + 1]] as const) {
      const newer = JSON.parse(text) as Record<string, unknown>;
      newer[field] = value;
      await expect(restoreBackupText(target, JSON.stringify(newer))).rejects.toMatchObject({
        code: field === "format_version" ? "NEWER_FORMAT" : "NEWER_SCHEMA",
      });
      expect(await collectBackupData(target)).toEqual(before);
    }

    const oldEnvelope = JSON.parse(text) as Record<string, unknown>;
    oldEnvelope.schema_version = 1;
    const oldData = oldEnvelope.data as BackupData;
    delete (oldData.children[0] as Partial<Child>).malaria_vaccine_area;
    delete (oldData.children[0] as Partial<Child>).yellow_fever_area;
    oldEnvelope.checksum = await sha256(JSON.stringify(oldData));
    const legacy = await decodeBackupText(JSON.stringify(oldEnvelope));
    expect(legacy.snapshot.children[0].malaria_vaccine_area).toBe("unknown");
    expect(legacy.snapshot.children[0].yellow_fever_area).toBe("unknown");

    const events: string[] = [];
    const unsubscribe = subscribeDatabaseChanges((event) => {
      if (event.operation === "importSnapshot") events.push(event.operation);
    });
    const restoreSnapshot: ImportSnapshot = legacy.snapshot;
    await target.importSnapshot(restoreSnapshot);
    expect(events).toEqual(["importSnapshot"]);

    vi.spyOn(target.children, "create").mockRejectedValueOnce(new Error("SYNTHETIC rollback"));
    await expect(target.importSnapshot(restoreSnapshot)).rejects.toThrow();
    expect(events).toEqual(["importSnapshot"]);
    unsubscribe();
    await closeAll(source, target);
  });
});

describe("backup prompt policy", () => {
  const firstData = "2026-09-01T00:00:00.000Z";

  it("handles no data, never backed up, 29/31-day, and snoozed boundaries", () => {
    expect(shouldPromptBackup(new Date("2026-09-08T00:00:00.000Z"), { first_data_created_at: firstData }, true)).toBe(false);
    expect(shouldPromptBackup(new Date("2026-09-09T00:00:00.000Z"), { first_data_created_at: firstData }, true)).toBe(true);
    expect(shouldPromptBackup(new Date("2026-10-12T00:00:00.000Z"), { last_backup_at: "2026-09-13T00:00:00.000Z" }, true)).toBe(false);
    expect(shouldPromptBackup(new Date("2026-10-14T00:00:00.000Z"), { last_backup_at: "2026-09-13T00:00:00.000Z" }, true)).toBe(true);
    expect(shouldPromptBackup(new Date("2026-10-13T00:00:00.000Z"), { first_data_created_at: firstData, backup_prompt_snoozed_until: "2026-10-20T00:00:00.000Z" }, true)).toBe(false);
    expect(shouldPromptBackup(new Date("2026-10-13T00:00:00.000Z"), { first_data_created_at: firstData }, false)).toBe(false);
  });
});

async function sha256(value: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
