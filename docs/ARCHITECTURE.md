# Mama na Mtoto — Architecture

Offline-first Android application digitizing Kenya's Mother and Child Health Handbook (MOH 216).

---

## 1. System Shape & Architecture Principles

```mermaid
graph TD
    subgraph Client Application [Next.js App Router (Static Export) / Capacitor]
        UI[App Screens & Charts<br/>Next.js + Recharts]
        I18N[i18n Layer<br/>i18next: EN / SW]
        SEC[Security Layer<br/>Biometric & PIN Lock]
        
        subgraph Domain Engines
            GROWTH[Growth Engine<br/>LMS Z-Scores & MUAC Cutoffs]
            KEPI[KEPI Immunization Engine<br/>Read-Time Dynamic Status]
            REMIND[Inexact Reminder Engine<br/>Rolling 30-60 Day Horizon]
            EXPORT[Export Engine<br/>jsPDF & Encrypted Local Backup]
        end

        subgraph Data Access Layer
            REPO[Repository Interface Facade]
            MEM[In-Memory Repositories<br/>(Dev & Unit Tests)]
            SQLITE[SQLite Repositories<br/>@capacitor-community/sqlite]
        end
    end

    subgraph Native Android Runtime
        NOTIF[Capacitor Local Notifications]
        BIO[Capacitor Biometric Auth]
        FS[Capacitor Filesystem & Share]
        ENC_DB[(Encrypted SQLite Database<br/>SQLCipher / Local Device Storage)]
    end

    UI --> REPO
    GROWTH --> REPO
    KEPI --> REPO
    REMIND --> NOTIF
    SEC --> BIO
    EXPORT --> FS
    REPO --> MEM
    REPO --> SQLITE
    SQLITE --> ENC_DB
```

### Key Architectural Constraints
1. **Zero Runtime Network**: NO backend, NO user accounts, NO cloud databases, NO telemetry, NO analytics. All health data remains strictly on the caregiver's physical device.
2. **Static Export**: Built with Next.js App Router configured for `output: "export"`. No server routes, middleware, edge functions, or server actions. Route parameters use query strings (e.g. `/child?id=...`).
3. **Repository Pattern**: All database operations sit behind abstract TypeScript repository interfaces. An `InMemoryDatabase` enables full UI testing and web development via `next dev` without a physical Android device or emulator. The native build uses `@capacitor-community/sqlite` with encryption.

---

## 2. Anthropometric & Growth Engine

### WHO Child Growth Standards (2006)
- **Indicators**:
  - Weight-for-age ($WAZ$)
  - Length/Height-for-age ($HAZ$)
  - Weight-for-length / Weight-for-height ($WHZ$)
  - Head circumference-for-age ($HCZ$)
- **Z-Score Formula (LMS Method)**:
  - If $L \neq 0$: $Z = \frac{(y / M)^L - 1}{L \cdot S}$
  - If $L = 0$: $Z = \frac{\ln(y / M)}{S}$
- **WHO Tail Adjustment**: For indicators with biological limits when $|Z| > 3$, WHO tail adjustments are computed using the reference SD lines ($SD_3, SD_2, SD_{-2}, SD_{-3}$).
- **Length vs Height Transition (HAZ / WHZ)**:
  - Children $< 24$ months are measured recumbent (length).
  - Children $\ge 24$ months are measured standing (height).
  - Standing height is 0.7 cm shorter than recumbent length. If measurement position does not match the age convention, a 0.7 cm correction is applied.

### Mid-Upper Arm Circumference (MUAC)
- **CRITICAL CLINICAL RULE**: MUAC is **never** evaluated using Z-scores or percentile tables.
- MUAC is evaluated using **fixed clinical cutoffs** (for children 6 to 59 months):
  - **Red (SAM - Severe Acute Malnutrition)**: $< 11.5\text{ cm}$ ($< 115\text{ mm}$)
  - **Yellow (MAM - Moderate Acute Malnutrition)**: $11.5\text{ cm}$ to $< 12.5\text{ cm}$ ($115\text{ to } 124\text{ mm}$)
  - **Green (Normal)**: $\ge 12.5\text{ cm}$ ($\ge 125\text{ mm}$)

---

## 3. KEPI Immunization Engine

- **Source**: Kenya Expanded Programme on Immunization (KEPI / MOH 216).
- **CRITICAL ARCHITECTURAL RULE**: Derived vaccine status (`DUE`, `UPCOMING`, `GIVEN`, `OVERDUE`) and scheduled appointment dates are **NEVER stored in the database**.
- Status is computed dynamically at query time from:
  1. Child's date of birth (DOB)
  2. Today's date
  3. Immutable administered vaccine records from the `immunizations` table.
- **Clinical Sign-Off**: The KEPI schedule configuration (`src/data/kepi_schedule.json`) is clearly tagged as a placeholder until reviewed and signed off by a licensed Kenyan pediatrician.

---

## 4. Database Schema & Storage

The SQLite database schema is defined in `src/lib/db/schema.ts` and managed via versioned migrations in `src/lib/db/migrations/`:

| Table | Purpose | Special Fields & Rules |
|---|---|---|
| `children` | Core child demographics | `gestational_age_weeks`, `birth_weight_kg`, UUID primary key |
| `visits` | Clinic welfare checkups | `length_measured_lying` (boolean 0/1), `bilateral_oedema` (0/1), measurements |
| `indicator_results` | Longitudinal growth calculations | Long-format; stores `indicator`, `z_score`, `classification`, `reference_version` |
| `immunizations` | Administered vaccines only | Immutable administered records only (`vaccine_code`, `dose_number`, `date_administered`) |
| `reminders` | Local scheduled checkups | `target_date`, `is_acknowledged`, `notification_id` |
| `settings` | User app preferences | Key-value store (`app_language`, `biometric_enabled`, etc.) |

---

## 5. Security & Inexact Reminders

- **Android Auto Backup**: Explicitly disabled (`android:allowBackup="false"`, `android:dataExtractionRules`, and `android:fullBackupContent`). No child health data is backed up to Google cloud.
- **Local Inexact Notifications**: Reminders are scheduled via `@capacitor/local-notifications` within a rolling 30–60 day window. No exact-alarm permissions (`SCHEDULE_EXACT_ALARM`) are declared.
- **Biometric / PIN Lock**: Encapsulated in `src/lib/security/lock.ts` using `@aparajita/capacitor-biometric-auth`, providing fingerprint/face verification with device PIN/pattern fallback.
