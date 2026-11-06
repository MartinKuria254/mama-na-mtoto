# Mama na Mtoto — App State Handover

Offline-first Android app for Kenya's MOH 216 handbook. This note summarizes the current architecture and feature state; verify branch history before using it as a release record.

## Feature inventory

| Feature                            | State                                                                                                 | Main locations                                                        |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Growth and charts                  | Implemented; unit and table validation suites                                                         | `src/lib/growth/`, `src/components/growth/`                           |
| KEPI immunizations                 | Implemented; unit tests                                                                               | `src/lib/kepi/`, `src/components/child/`                              |
| SQLite and encrypted local storage | Implemented; migrations run forward only                                                              | `src/lib/db/`, `src/lib/security/`                                    |
| Local reminders                    | Implemented; coordinator listens to general child, visit, immunization, settings, and database events | `src/lib/reminders/`                                                  |
| App lock                           | Implemented; isolated private storage                                                                 | `src/lib/lock/`                                                       |
| PDF report and backup              | Implemented; on-device generation and validate-before-restore                                         | `src/lib/export/`                                                     |
| Development milestones             | Implemented on `feat/milestones`; manual device checks still required                                 | `src/lib/milestones/`, `src/data/milestones/`, `src/app/development/` |

## Data and event rules

- Health records stay on device. No analytics or remote data calls.
- Derived growth, vaccine, reminder schedule, and milestone values are computed when read.
- Backups omit secrets and derived reminder data. Restore validates before replacement and preserves the app lock.
- PDF strings pass through `sanitizePdfText`; the child-name option controls name inclusion.
- Milestone observations and flags publish on a separate milestone event bus. They do not enter the general database change stream subscribed to by the reminders coordinator.
- Never log names, dates, health answers, notes, PINs, keys, or backup contents.

## Schema

Forward migrations are in `src/lib/db/migrations/`:

1. `children`, `visits`, `indicator_results`, `immunizations`, `reminders`, `settings`.
2. Vaccine-area fields on `children`.
3. `schema_migrations` tracking.
4. Unique administered-dose constraint.
5. `milestone_observations` and `milestone_checkpoints`.

Do not edit a migration that has shipped; add the next numbered migration. Review `docs/DATABASE.md`, `docs/BACKUP.md`, `docs/PDF_REPORT.md`, and `docs/DEVELOPMENT_MILESTONES.md` for subsystem rules.

## Android and release checks

Capacitor plugins own native notification permission flows. Keep Android permissions and Gradle configuration aligned with documented plugin requirements. Before release, run lint, typecheck, tests, static export build, and `npx cap sync android`; complete the app-lock, reminder, backup/restore, and milestone device checklists on a real device.
