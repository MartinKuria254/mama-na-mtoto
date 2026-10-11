# SQLite Storage Layer - Mama na Mtoto

## Inventory of Current State

### Current Tables and Columns

#### children
- `id` (TEXT PRIMARY KEY)
- `first_name` (TEXT NOT NULL)
- `last_name` (TEXT NOT NULL)
- `sex` (TEXT NOT NULL CHECK IN ('male', 'female'))
- `date_of_birth` (TEXT NOT NULL) - ISO date YYYY-MM-DD
- `gestational_age_weeks` (REAL NOT NULL)
- `birth_weight_kg` (REAL NOT NULL)
- `birth_length_cm` (REAL)
- `birth_head_circumference_cm` (REAL)
- `malaria_vaccine_area` (TEXT NOT NULL DEFAULT 'unknown' CHECK IN ('yes', 'no', 'unknown')) - Added in migration 002
- `yellow_fever_area` (TEXT NOT NULL DEFAULT 'unknown' CHECK IN ('yes', 'no', 'unknown')) - Added in migration 002
- `created_at` (TEXT NOT NULL) - ISO timestamp
- `updated_at` (TEXT NOT NULL) - ISO timestamp
- Index: `idx_children_dob` on `date_of_birth`

#### visits
- `id` (TEXT PRIMARY KEY)
- `child_id` (TEXT NOT NULL)
- `visit_date` (TEXT NOT NULL) - ISO date YYYY-MM-DD
- `age_in_days` (INTEGER NOT NULL)
- `weight_kg` (REAL)
- `length_height_cm` (REAL)
- `length_measured_lying` (INTEGER NOT NULL DEFAULT 1 CHECK IN (0, 1))
- `head_circumference_cm` (REAL)
- `muac_cm` (REAL)
- `bilateral_oedema` (INTEGER NOT NULL DEFAULT 0 CHECK IN (0, 1))
- `clinical_notes` (TEXT)
- `created_at` (TEXT NOT NULL) - ISO timestamp
- Foreign Key: `child_id` REFERENCES `children(id)` ON DELETE CASCADE
- Index: `idx_visits_child_date` on (`child_id`, `visit_date`)

#### indicator_results
- `id` (TEXT PRIMARY KEY)
- `visit_id` (TEXT NOT NULL)
- `child_id` (TEXT NOT NULL)
- `indicator` (TEXT NOT NULL CHECK IN ('wfa', 'haz', 'whz', 'hcz', 'muac'))
- `z_score` (REAL)
- `classification` (TEXT NOT NULL)
- `reference_version` (TEXT NOT NULL)
- `calculated_at` (TEXT NOT NULL) - ISO timestamp
- Foreign Key: `visit_id` REFERENCES `visits(id)` ON DELETE CASCADE
- Foreign Key: `child_id` REFERENCES `children(id)` ON DELETE CASCADE
- Index: `idx_indicator_results_child` on (`child_id`, `indicator`)

#### immunizations
- `id` (TEXT PRIMARY KEY)
- `child_id` (TEXT NOT NULL)
- `vaccine_code` (TEXT NOT NULL)
- `dose_number` (INTEGER NOT NULL)
- `date_administered` (TEXT NOT NULL) - ISO date YYYY-MM-DD
- `batch_number` (TEXT)
- `facility_name` (TEXT)
- `notes` (TEXT)
- `created_at` (TEXT NOT NULL) - ISO timestamp
- Foreign Key: `child_id` REFERENCES `children(id)` ON DELETE CASCADE
- Index: `idx_immunizations_child` on (`child_id`, `vaccine_code`, `dose_number`)

#### reminders
- `id` (TEXT PRIMARY KEY)
- `child_id` (TEXT NOT NULL)
- `reminder_type` (TEXT NOT NULL)
- `target_date` (TEXT NOT NULL) - ISO date YYYY-MM-DD
- `title` (TEXT NOT NULL)
- `description` (TEXT)
- `is_acknowledged` (INTEGER NOT NULL DEFAULT 0 CHECK IN (0, 1))
- `notification_id` (INTEGER)
- `created_at` (TEXT NOT NULL) - ISO timestamp
- Foreign Key: `child_id` REFERENCES `children(id)` ON DELETE CASCADE
- Index: `idx_reminders_target` on (`target_date`, `is_acknowledged`)

#### settings
- `key` (TEXT PRIMARY KEY NOT NULL)
- `value` (TEXT NOT NULL)
- `updated_at` (TEXT NOT NULL) - ISO timestamp

### Current Repository Methods

#### ChildrenRepository
- `findById(id: string): Promise<Child | null>`
- `findAll(): Promise<Child[]>` - ordered by created_at DESC
- `create(child: CreateChildInput): Promise<Child>`
- `update(id: string, updates: Partial<Omit<Child, "id" | "created_at">>): Promise<Child | null>`
- `delete(id: string): Promise<boolean>`

#### VisitsRepository
- `findById(id: string): Promise<Visit | null>`
- `findByChildId(childId: string): Promise<Visit[]>` - ordered by visit_date ASC
- `create(visit: Omit<Visit, "created_at">): Promise<Visit>`
- `delete(id: string): Promise<boolean>`

#### IndicatorResultsRepository
- `findByVisitId(visitId: string): Promise<IndicatorResult[]>`
- `findByChildId(childId: string, indicator?: IndicatorResult["indicator"]): Promise<IndicatorResult[]>`
- `createMany(results: Omit<IndicatorResult, "calculated_at">[]): Promise<IndicatorResult[]>`
- `deleteByVisitId(visitId: string): Promise<boolean>`

#### ImmunizationsRepository
- `findByChildId(childId: string): Promise<Immunization[]>` - ordered by date_administered ASC
- `create(record: Omit<Immunization, "created_at">): Promise<Immunization>`
- `delete(id: string): Promise<boolean>`

#### RemindersRepository
- `findByChildId(childId: string): Promise<Reminder[]>` - ordered by target_date ASC
- `findPending(horizonDate?: string): Promise<Reminder[]>`
- `create(reminder: Omit<Reminder, "created_at">): Promise<Reminder>`
- `markAcknowledged(id: string): Promise<boolean>`
- `delete(id: string): Promise<boolean>`

#### SettingsRepository
- `get(key: string): Promise<string | null>`
- `set(key: string, value: string): Promise<Setting>`
- `delete(key: string): Promise<boolean>`
- `getAll(): Promise<Record<string, string>>`

#### Database Interface
- `children: ChildrenRepository`
- `visits: VisitsRepository`
- `indicatorResults: IndicatorResultsRepository`
- `immunizations: ImmunizationsRepository`
- `reminders: RemindersRepository`
- `settings: SettingsRepository`
- `close(): Promise<void>`

### Current Migrations
- Migration 001: `001_initial_schema` - Creates all tables with initial schema
- Migration 002: `002_add_vaccine_area_flags` - Adds `malaria_vaccine_area` and `yellow_faccine_area` columns to children table with default 'unknown'

### Current Implementation Status
- **In-memory implementations**: Fully implemented for all repositories
- **SQLite implementations**: Stub only - `createSqliteDatabase()` throws "not implemented"
- **Migration runner**: Not implemented (no `schema_migrations` table or runner logic)
- **Factory/provider**: `getDatabase()`/`setDatabase()` exists but always returns in-memory
- **Service layer**: Not implemented (no `src/lib/db/services/` directory)
- **Driver abstraction**: Not implemented (no `SqlDriver` interface)
- **Native Capacitor driver**: Not implemented
- **Node test driver**: Not implemented
- **Encryption**: Not implemented
- **Database dev page**: Does not exist

### Gaps Against SQLite Track Requirements

#### Schema Gaps
- Missing `schema_migrations` table for migration tracking
- Current schema matches requirements with one exception: immunizations lacks UNIQUE constraint on (child_id, vaccine_code, dose_number) as specified in requirements (only has index)

#### Repository Method Gaps
- **IndicatorResultsRepository**: Missing `replaceForVisit(visitId, results[])` atomic operation (existing has `createMany` + `deleteByVisitId` but not atomic)
- **ImmunizationsRepository**: Missing `deleteRecord(childId, vaccineCode, doseNumber)` for undo operation
- **RemindersRepository**: Missing `replaceAll(entries[])` atomic operation (only has individual `create`/`delete`)
- **All repositories**: Missing database-level `wipeAll()` and `getSnapshot()` methods on Database interface

#### Migration Gaps
- No migration runner with transaction support
- No schema version tracking table
- No downgrade protection (refuse to open if version > known)
- No rollback support (by design per requirements)

#### Driver/Factory Gaps
- No `SqlDriver` abstraction interface
- No Capacitor SQLite driver implementation
- No Node test driver implementation for CI
- No factory to select native vs in-memory based on platform
- No encryption key lifecycle design
- No typed error classes (DbOpenError, MigrationError, ConstraintError, NotFoundError)

#### Service Layer Gaps
- No `src/lib/db/services/` directory
- No `createChild(input)` service
- No `deleteChild(id)` service
- No `addVisitWithAssessment(childId, visitInput)` transactional service
- No `recordDose(childId, doseCode, date)` service with validation
- No `getChildBundle(childId)` service for vaccine/growth engine integration

#### Integration Gaps
- Reminder scheduler does not use repository factory (no factory exists)
- Dev pages do not use repository factory (no factory exists)
- No database provider/context for React
- No dev page at `/dev/database`

#### Encryption Gaps
- No encryption key generation
- No secure key storage design
- No encryption mode configuration
- No key-loss handling
- No database-unavailable error state

#### Dev Tools Gaps
- No database developer page
- No database status display (provider state, implementation, schema version, encryption status)
- No persistence check UI
- No close/reopen database testing
- No wipe all data with confirmation

#### Privacy Gaps
- No privacy-safe logging rules enforced in existing code
- Repository methods do not validate enum/date formats before insert
- No typed errors that exclude personal data

### Platform Behavior Requirements
- **Native Android**: Use Capacitor SQLite plugin with encryption
- **Browser (`next dev`)**: Continue using in-memory repositories
- **Vitest/CI**: Use Node test driver (to be implemented)
- **Single factory**: Choose implementation based on platform
- **Dynamic imports**: Capacitor plugin imports must not run during Next.js build/prerender

### Documentation Requirements (To Be Added)
- SqlDriver design
- Native and test driver behavior
- Factory/provider behavior
- Migration policy (forward-only, immutable committed migrations, no rollback)
- Encryption design and key lifecycle
- Key-loss behavior
- Failure states and recovery
- Assumptions needing review
- Manual device verification checklist with Windows PowerShell commands

---

*This inventory documents the state before SQLite implementation begins. The following sections will be filled in as implementation progresses.*
