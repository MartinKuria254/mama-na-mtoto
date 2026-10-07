# Mama na Mtoto — Growth Engine Specification & Documentation

The growth engine is an offline, pure TypeScript calculation module for Kenya's Mother and Child Health Handbook (MOH 216) digitization. It computes child growth indicators (WAZ, HAZ, WHZ, HCZ), classifies nutritional status, performs biological plausibility screening, evaluates longitudinal trends, and classifies MUAC using fixed cutoffs.

---

## 1. Architectural & Privacy Principles

1. **Zero Runtime Network I/O**: The calculation core has no network calls, no telemetry, and no remote dependencies.
2. **Zero Persistence in Core**: The engine accepts typed inputs and returns typed outputs. All state in the developer test harness remains in memory.
3. **Pure TypeScript**: `src/lib/growth/` has no React, no DOM, and no Capacitor dependencies, allowing 100% execution and testing in pure Node.js/Vitest.
4. **Verbatim WHO Reference Numbers**: Never invent, guess, or approximate WHO L, M, S, or SD column values. All reference parameters originate from converted JSON files in `src/data/who/` derived from official WHO publications.
5. **Traceable Provenance**: Every computed indicator returns full provenance metadata including reference version, table ID, L/M/S parameters, whether interpolation was performed, raw Z-score, tail adjustment status, final Z-score, classification category, and plausibility flags.

---

## 2. Core Mathematical Formulations

### 2.1 Standard LMS Formula (`src/lib/growth/lms.ts`)

Given measurement $y$, Box-Cox power $L$, median $M$, and coefficient of variation $S$:

$$\text{For } L \neq 0: \quad Z_{\text{raw}} = \frac{(y / M)^L - 1}{L \cdot S}$$

$$\text{For } L = 0 \text{ (or } |L| < 10^{-7}\text{)}: \quad Z_{\text{raw}} = \frac{\ln(y / M)}{S}$$

Strict parameter constraints are enforced: $y > 0$, $M > 0$, and $S > 0$.

### 2.2 WHO Tail Adjustment

Applied **ONLY** to weight-based indicators (`WAZ` and `WHZ`) when $|Z_{\text{raw}}| > 3$. It is **NEVER** applied to height/length (`HAZ`) or head circumference (`HCZ`).

First, standard deviation cutoffs are computed from the LMS parameters:
$$SD_k = M \cdot (1 + L \cdot S \cdot k)^{1/L} \quad (\text{or } M \cdot e^{S \cdot k} \text{ if } L = 0)$$

- **Positive Tail ($Z_{\text{raw}} > 3$)**:
  $$Z = 3 + \frac{y - SD_3}{SD_3 - SD_2}$$

- **Negative Tail ($Z_{\text{raw}} < -3$)**:
  $$Z = -3 + \frac{y - SD_{-3}}{SD_{-2} - SD_{-3}}$$

Within $[-3, +3]$, $Z = Z_{\text{raw}}$. The adjustment ensures continuity at $Z = \pm 3$ and strictly monotonic scaling beyond $\pm 3$ SD.

---

## 3. Date, Age, and Measurement Rules

### 3.1 Date-Only Arithmetic (`src/lib/growth/age.ts`)
- Ages are computed as whole integer days using `Date.UTC` arithmetic to eliminate timezone, daylight saving, and local-clock drift errors.
- If visit date is before birth date, an error is thrown.

### 3.2 WHO Month Conversion Constant
- Standard WHO month definition: $\frac{365.25}{12} = 30.4375\text{ days}$.
- Configured in `src/lib/growth/config.ts` as `WHO_DAYS_PER_MONTH`.

### 3.3 24-Month Length vs Height Threshold & Transition
- Age threshold: $24 \times 30.4375 = 730.5\text{ days}$, rounded to `731 days` (`LENGTH_HEIGHT_THRESHOLD_DAYS`).
- Below 24 months ($< 731\text{ days}$): Recumbent length is expected.
- From 24 months ($\ge 731\text{ days}$): Standing height is expected.
- **0.7 cm Postural Adjustment (`LENGTH_HEIGHT_ADJUSTMENT_CM = 0.7`)**:
  - If a child $< 24$ months was measured standing: **add 0.7 cm** before lookup.
  - If a child $\ge 24$ months was measured lying: **subtract 0.7 cm** before lookup.

### 3.4 Table Selection
- **HAZ**: Uses `lhfa_boys` or `lhfa_girls`. Rows up to 731 days are length; rows above 731 days are height.
- **WHZ**:
  - $< 731\text{ days}$: Weight-for-length (`wfl_boys` / `wfl_girls`, range 45.0 cm to 110.0 cm).
  - $\ge 731\text{ days}$: Weight-for-height (`wfh_boys` / `wfh_girls`, range 65.0 cm to 120.0 cm).
- **Lookup between 0.5 cm WHZ rows**:
  - Configured as `WF_LOOKUP_MODE = "interpolate"`. Linearly interpolates $L, M, S$ between surrounding 0.5 cm rows for smooth transitions.

---

## 4. Classification & Plausibility

### 4.1 Z-Score Classification (`src/lib/growth/classify.ts`)
Per MOH 216 / WHO guidelines:
- $Z < -3$: `severely_low`
- $-3 \le Z < -2$: `low`
- $-2 \le Z \le 2$: `normal` (HAZ extends to $+3$ for normal to distinguish tall from overweight)
- $Z > 2$: `high`

**Clinical Override**: If bilateral pitting oedema is clinically present, weight-based indicators (`WAZ`, `WHZ`) are automatically classified as `severely_low`.

### 4.2 Plausibility Screening (`src/lib/growth/plausibility.ts`)
WHO Flexible Exclusion Ranges:
- `WAZ`: $-6\text{ to }+5$
- `HAZ`: $-6\text{ to }+6$
- `WHZ`: $-5\text{ to }+5$
- `HCZ`: $-5\text{ to }+5$ (placeholder from CDC Anthro macros; lacks specific WHO publication)

Absolute Typo Guardrails:
- Weight: $0.5\text{ kg}$ to $30\text{ kg}$
- Length/Height: $30\text{ cm}$ to $130\text{ cm}$
- Head Circumference: $20\text{ cm}$ to $55\text{ cm}$
- MUAC: $80\text{ mm}$ to $200\text{ mm}$

Values outside plausibility boundaries are flagged (`implausible_z` or `implausible_absolute`) and excluded from longitudinal trend calculations.

### 4.3 MUAC Classification (`src/lib/growth/muac.ts`)
Evaluated strictly for children aged **6 to 59 months** ($183\text{ to }1796\text{ days}$):
- $< 115\text{ mm}$: `severe` (Severe Acute Malnutrition)
- $115\text{ to }124\text{ mm}$: `moderate` (Moderate Acute Malnutrition)
- $\ge 125\text{ mm}$: `normal`
- Outside 6–59 months: `not_applicable`.
- **MUAC is NOT converted to a Z-score.**

### 4.4 Preterm Birth Correction (`src/lib/growth/preterm.ts`)
- Applied when gestational age $< 37\text{ weeks}$.
- $\text{Corrected Age} = \text{Chronological Age} - (40 - \text{gestational\_age\_weeks}) \times 7\text{ days}$.
- Applied only up to chronological age 24 months ($731\text{ days}$), clamped at 0 days.

### 4.5 Trend Evaluation (`src/lib/growth/trend.ts`)
- `downward_trend`: Z-score decreases across two consecutive visit intervals with cumulative drop $\ge 0.5\text{ SD}$.
- `weight_not_gained`: Weight change $\le 0.05\text{ kg}$ across visit interval $\ge 7\text{ days}$.
- `weight_lost`: Negative weight change $\ge 0.05\text{ kg}$.

---

## 5. Assumptions Needing Review

The following engineering defaults are implemented and must be reviewed and signed off by a Kenyan pediatrician/clinician before clinical production deployment:

| Parameter | Current Value | Location | Clinical Context & Rationale |
| :--- | :--- | :--- | :--- |
| `LENGTH_HEIGHT_THRESHOLD_DAYS` | `731 days` (24 mo) | `src/lib/growth/config.ts` | Switching day between recumbent length and standing height. Confirmed WHO standard at 24.0 months. |
| `LENGTH_HEIGHT_ADJUSTMENT_CM` | `0.7 cm` | `src/lib/growth/config.ts` | Spinal compression correction at 24 months. Needs clinical sign-off on application across older children. |
| `PLAUSIBILITY_Z_RANGES.HCZ` | `[-5, +5]` | `src/lib/growth/config.ts` | CDC Anthro macro default. WHO Child Growth Standards does not publish an official flexible exclusion for HCZ. |
| `ABSOLUTE_INPUT_BOUNDS` | Wt: 0.5–30kg, Ht: 30–130cm | `src/lib/growth/config.ts` | Coarse input limits to trap typing mistakes. Needs clinical review for edge cases (e.g., extreme prematurity). |
| `MUAC_THRESHOLDS_MM` | 115 / 125 mm | `src/lib/growth/config.ts` | Fixed cutoffs for 6–59 months. Confirm alignment with latest Kenya National Nutrition Guidelines. |
| `PRETERM_CONFIG.MAX_CORRECTION_AGE_DAYS` | `731 days` (24 mo) | `src/lib/growth/config.ts` | Standard clinical cutoff for discontinuing corrected age. Confirm Kenya MOH recommendation. |
| `TREND_CONFIG.MIN_Z_FALL` | `0.5 SD` | `src/lib/growth/config.ts` | Minimum cumulative drop across 2 intervals to trigger downward trend alert. |
| `TREND_CONFIG.MIN_INTERVAL_DAYS` | `7 days` | `src/lib/growth/config.ts` | Ignores same-day or acute fluctuations for weight gain alerts. |
| `TREND_CONFIG.MIN_WEIGHT_GAIN_KG` | `0.05 kg` (50g) | `src/lib/growth/config.ts` | Sensitivity threshold for static weight alert. |
| `WF_LOOKUP_MODE` | `"interpolate"` | `src/lib/growth/config.ts` | Smooth linear interpolation between 0.5 cm rows vs nearest 0.5 cm rounding. |

---

## 6. Validation Harness & Tests

### 6.1 Unit Tests
Run full suite:
```bash
npm test
```
The test suite covers:
- Formula identities: $Z(\text{SD}_k) = k$ for all $k \in \{-3, -2, -1, 0, 1, 2, 3\}$, including $L = 0$.
- Tail adjustment continuity at $\pm 3$ and monotonic behavior.
- Real-table SD column integrity: Verifies that for every row of all 10 converted WHO tables, $\text{round}(\text{computeSdValue}(M, L, S, k), 1) = \text{table}.\text{SD}_k$. (All 6,370 values match with 0 errors).
- Age calculations, month ends, leap years, and 13-week/5-year table transitions.

### 6.2 Generating Validation Inputs
A deterministic generator creates a 300-record synthetic CSV spanning both sexes, ages 0 to 60 months, target Z-scores from $-5$ to $+5$, and key boundary days (0, 7, 91, 731, 1826):
```bash
npx tsx scripts/generate-validation-inputs.ts > tests/validation/fixtures/validation_inputs.csv
```

### 6.3 WHO Anthro Comparison Harness
To run comparisons against official WHO Anthro software outputs:
1. Process `tests/validation/fixtures/validation_inputs.csv` in WHO Anthro software or WHO R/SAS macros.
2. Save the export with columns `id,who_waz,who_haz,who_whz,who_hcz` at `tests/validation/fixtures/who_anthro_reference.csv` (or append columns into `validation_inputs.csv`).
3. Run `npm test`. The test suite automatically compares outputs within the clinical tolerance of $\pm 0.01$ SD.

---

## 7. Developer Test Page Guide (`/dev/growth`)

### 7.1 Enabling the Developer Tools
In `.env.local` (or environment):
```bash
NEXT_PUBLIC_ENABLE_DEV_TOOLS=true
```
When enabled:
- A "Developer tools" button is visible on the home page (`/`).
- The developer tool page is accessible at `/dev/growth`.
- When set to `false`, `/dev/growth` renders "Developer tools are disabled" and the home page link is hidden.

### 7.2 Running and Testing on a Mobile Phone

#### A. Over LAN (Wi-Fi Development)
1. Ensure your computer and phone are connected to the same Wi-Fi network.
2. Start the development server binding to all interfaces:
   ```bash
   npm run dev -- -H 0.0.0.0
   ```
3. Find your computer's LAN IP address (e.g. `192.168.1.150`).
4. On your mobile browser, open `http://192.168.1.150:3000/dev/growth`.

#### B. Inside the Android APK (Capacitor)
1. Build the static export and sync native assets:
   ```bash
   npm run build
   npx cap sync android
   ```
2. Open Android Studio:
   ```bash
   npx cap open android
   ```
3. Run the application on an emulator or connected physical Android device (with USB debugging enabled).
4. Tap "Developer tools" on the home page.

### 7.3 Device Verification Report & Caveats
- **Verified via automated build & simulator tests**:
  - Next.js static export (`output: "export"`) with `trailingSlash: true` loads correctly from Android local WebView assets (`file:///android_asset/public/dev/growth/index.html`).
  - Viewport metadata (`width=device-width, initial-scale=1`) prevents unwanted scaling.
  - 16px minimum font size on inputs prevents iOS/Android automatic zoom on focus.
  - Tap targets meet or exceed 44px (`min-h-[44px]`).
  - Native file export uses `@capacitor/filesystem` (writing to `Directory.Cache`) and triggers the native OS share sheet via `@capacitor/share`. On web browsers, it cleanly falls back to standard Blob downloads.
  - Chunked asynchronous processing in the Batch tab processes 500 rows smoothly without locking the UI.
- **Items needing physical device verification**:
  - OEM-specific file chooser behavior for `<input type="file">` across custom Android ROMs (Transsion HiOS/XOS, Samsung OneUI). (Note: A paste-CSV fallback textarea is provided directly in the UI to prevent any blocker).
