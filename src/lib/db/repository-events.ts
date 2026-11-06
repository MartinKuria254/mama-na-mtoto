import type { Database } from "./repositories";
import type {
  MilestoneCheckpointsRepository,
  MilestoneObservationsRepository,
} from "./repositories/milestones";

export interface DatabaseChangeEvent {
  table: "children" | "visits" | "indicatorResults" | "immunizations" | "settings" | "database";
  operation: string;
}

type ChangeListener = (event: DatabaseChangeEvent) => void;

export interface MilestoneChangeEvent {
  table: "milestoneObservations" | "milestoneCheckpoints";
  operation: string;
}

type MilestoneChangeListener = (event: MilestoneChangeEvent) => void;

const listeners = new Set<ChangeListener>();
const milestoneListeners = new Set<MilestoneChangeListener>();
const observedRepositories = new WeakMap<object, object>();
const observedMilestoneRepositories = new WeakMap<object, object>();

const MUTATIONS: Record<Exclude<DatabaseChangeEvent["table"], "database">, Set<string>> = {
  children: new Set(["create", "update", "delete", "clear"]),
  visits: new Set(["create", "update", "delete", "clear"]),
  indicatorResults: new Set([
    "createMany",
    "deleteByVisitId",
    "replaceForVisit",
    "clear",
  ]),
  immunizations: new Set(["create", "delete", "deleteRecord", "clear", "record"]),
  settings: new Set(["set", "delete", "clear"]),
};

export function subscribeDatabaseChanges(listener: ChangeListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function subscribeMilestoneChanges(listener: MilestoneChangeListener): () => void {
  milestoneListeners.add(listener);
  return () => milestoneListeners.delete(listener);
}

function publish(event: DatabaseChangeEvent): void {
  for (const listener of listeners) {
    listener(event);
  }
}

function publishMilestone(event: MilestoneChangeEvent): void {
  for (const listener of milestoneListeners) listener(event);
}

function changed(method: string, result: unknown): boolean {
  if (method === "clear") return true;
  if (result === false || result === null || result === undefined) return false;
  if ((method === "createMany" || method === "replaceForVisit") && Array.isArray(result)) {
    return result.length > 0 || method === "replaceForVisit";
  }
  return true;
}

function observeRepository<T extends object>(
  repository: T,
  table: Exclude<DatabaseChangeEvent["table"], "database">
): T {
  const observed = observedRepositories.get(repository);
  if (observed) return observed as T;

  const proxy = new Proxy(repository, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      if (typeof property !== "string" || typeof value !== "function") return value;
      if (!MUTATIONS[table].has(property)) return value.bind(target);

      return async (...args: unknown[]) => {
        const result = await value.apply(target, args);
        const internalSyncTimestamp = table === "settings" && args[0] === "last_reminder_sync_at";
        if (!internalSyncTimestamp && changed(property, result)) {
          publish({ table, operation: property });
        }
        return result;
      };
    },
  });
  observedRepositories.set(repository, proxy);
  return proxy;
}

function observeMilestoneRepository<T extends object>(
  repository: T,
  table: MilestoneChangeEvent["table"],
  mutations: ReadonlySet<string>
): T {
  const observed = observedMilestoneRepositories.get(repository);
  if (observed) return observed as T;

  const proxy = new Proxy(repository, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      if (typeof property !== "string" || typeof value !== "function") return value;
      if (!mutations.has(property)) return value.bind(target);
      return async (...args: unknown[]) => {
        const result = await value.apply(target, args);
        if (changed(property, result)) publishMilestone({ table, operation: property });
        return result;
      };
    },
  });
  observedMilestoneRepositories.set(repository, proxy);
  return proxy;
}

export function observeDatabaseChanges(database: Database): Database {
  return new Proxy(database, {
    get(target, property, receiver) {
      if (property === "children") return observeRepository(target.children, "children");
      if (property === "visits") return observeRepository(target.visits, "visits");
      if (property === "indicatorResults") {
        return observeRepository(target.indicatorResults, "indicatorResults");
      }
      if (property === "immunizations") {
        return observeRepository(target.immunizations, "immunizations");
      }
      if (property === "settings") return observeRepository(target.settings, "settings");
      if (property === "milestoneObservations") {
        return observeMilestoneRepository(
          target.milestoneObservations,
          "milestoneObservations",
          new Set(["upsert", "delete", "clear"])
        ) as MilestoneObservationsRepository;
      }
      if (property === "milestoneCheckpoints") {
        return observeMilestoneRepository(
          target.milestoneCheckpoints,
          "milestoneCheckpoints",
          new Set(["setLostSkill", "clear"])
        ) as MilestoneCheckpointsRepository;
      }
      if (property === "reminders") return target.reminders;

      const value = Reflect.get(target, property, receiver);
      if (property === "wipeAll" && typeof value === "function") {
        return async (...args: unknown[]) => {
          const result = await value.apply(target, args);
          publish({ table: "database", operation: "wipeAll" });
          return result;
        };
      }
      if (property === "importSnapshot" && typeof value === "function") {
        return async (...args: unknown[]) => {
          const result = await value.apply(target, args);
          publish({ table: "database", operation: "importSnapshot" });
          return result;
        };
      }
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}
