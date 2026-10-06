# WHO Child Growth Standards (2006) Data Tables

This directory contains the versioned JSON growth standard tables converted from the official World Health Organization (WHO) Child Growth Standards Z-score tables.

## Source Data Attribution
- **Source**: World Health Organization (WHO) Child Growth Standards (2006)
- **Website**: https://www.who.int/tools/child-growth-standards/standards
- **Format of Source**: Microsoft Excel `.xlsx` Z-score tables (not percentiles)
- **Source Location in Repo**: `data-source/who/` (gitignored to keep binary files out of version control)
- **Converted Data Location**: `src/data/who/` (committed to git for zero-runtime dependency and CI/CD operation)

---

## File Inventory and Structure Analysis

Every file in `data-source/who/` was systematically inspected. Below is the comprehensive inventory of what was discovered.

### 1. Weight-for-Age (`weight-for-age/`)
| Source Filename | Indicator | Sex | Range | Granularity | Columns Present | Converted Output |
|---|---|---|---|---|---|---|
| `wfa_boys_0-to-13-weeks_zscores.xlsx` | Weight-for-age | Boys | 0 to 13 weeks | Weekly (14 rows) | `Week`, `L`, `M`, `S`, `SD3neg`, `SD2neg`, `SD1neg`, `SD0`, `SD1`, `SD2`, `SD3` | `src/data/who/wfa_boys.json` (days 0–91) |
| `wfa_boys_0-to-5-years_zscores.xlsx` | Weight-for-age | Boys | 0 to 60 months | Monthly (61 rows) | `Month`, `L`, `M`, `S`, `SD3neg`, `SD2neg`, `SD1neg`, `SD0`, `SD1`, `SD2`, `SD3` | `src/data/who/wfa_boys.json` (days 122–1826) |
| `wfa_girls_0-to-13-weeks_zscores.xlsx` | Weight-for-age | Girls | 0 to 13 weeks | Weekly (14 rows) | `Week`, `L`, `M`, `S`, `SD3neg`, `SD2neg`, `SD1neg`, `SD0`, `SD1`, `SD2`, `SD3` | `src/data/who/wfa_girls.json` (days 0–91) |
| `wfa_girls_0-to-5-years_zscores.xlsx` | Weight-for-age | Girls | 0 to 60 months | Monthly (61 rows) | `Month`, `L`, `M`, `S`, `SD3neg`, `SD2neg`, `SD1neg`, `SD0`, `SD1`, `SD2`, `SD3` | `src/data/who/wfa_girls.json` (days 122–1826) |

*Note on Columns*: The Weight-for-age tables do NOT have a single `SD` column because weight follows a skewed Box-Cox distribution ($L \neq 1$), resulting in asymmetric standard deviations across positive and negative Z-scores. The discrete SD columns (`SD3neg` to `SD3`) are provided by WHO and preserved.

### 2. Head Circumference-for-Age (`headcircumference-for-age/`)
| Source Filename | Indicator | Sex | Range | Granularity | Columns Present | Converted Output |
|---|---|---|---|---|---|---|
| `hcfa-boys-0-13-zscores.xlsx` | Head Circumference-for-age | Boys | 0 to 13 weeks | Weekly (14 rows) | `Week`, `L`, `M`, `S`, `SD`, `SD3neg`, `SD2neg`, `SD1neg`, `SD0`, `SD1`, `SD2`, `SD3` | `src/data/who/hcfa_boys.json` (days 0–91) |
| `hcfa-boys-0-5-zscores.xlsx` | Head Circumference-for-age | Boys | 0 to 60 months | Monthly (61 rows) | `Month`, `L`, `M`, `S`, `SD`, `SD3neg`, `SD2neg`, `SD1neg`, `SD0`, `SD1`, `SD2`, `SD3` | `src/data/who/hcfa_boys.json` (days 122–1826) |
| `hcfa-girls-0-13-zscores.xlsx` | Head Circumference-for-age | Girls | 0 to 13 weeks | Weekly (14 rows) | `Week`, `L`, `M`, `S`, `SD`, `SD3neg`, `SD2neg`, `SD1neg`, `SD0`, `SD1`, `SD2`, `SD3` | `src/data/who/hcfa_girls.json` (days 0–91) |
| `hcfa-girls-0-5-zscores.xlsx` | Head Circumference-for-age | Girls | 0 to 60 months | Monthly (61 rows) | `Month`, `L`, `M`, `S`, `SD`, `SD3neg`, `SD2neg`, `SD1neg`, `SD0`, `SD1`, `SD2`, `SD3` | `src/data/who/hcfa_girls.json` (days 122–1826) |

*Note on Columns*: Head circumference is normally distributed ($L = 1$). A dedicated `SD` column ($SD = M \times S$) is present in all HCFA source files and preserved in the JSON rows.

### 3. Length/Height-for-Age (`lengthheight-for-age/`)
| Source Filename | Indicator | Sex | Range | Granularity | Columns Present | Converted Output |
|---|---|---|---|---|---|---|
| `lhfa_boys_0-to-13-weeks_zscores.xlsx` | Length-for-age (recumbent) | Boys | 0 to 13 weeks | Weekly (14 rows) | `Week`, `L`, `M`, `S`, `SD`, `SD3neg`, `SD2neg`, `SD1neg`, `SD0`, `SD1`, `SD2`, `SD3` | `src/data/who/lhfa_boys.json` (days 0–91, length) |
| `lhfa_boys_0-to-2-years_zscores.xlsx` | Length-for-age (recumbent) | Boys | 0 to 24 months | Monthly (25 rows) | `Month`, `L`, `M`, `S`, `SD`, `SD3neg`, `SD2neg`, `SD1neg`, `SD0`, `SD1`, `SD2`, `SD3` | `src/data/who/lhfa_boys.json` (days 122–731, length) |
| `lhfa_boys_2-to-5-years_zscores.xlsx` | Height-for-age (standing) | Boys | 24 to 60 months | Monthly (37 rows) | `Month`, `L`, `M       `, `S`, `SD`, `SD3neg`, `SD2neg`, `SD1neg`, `SD0`, `SD1`, `SD2`, `SD3` | `src/data/who/lhfa_boys.json` (days 761–1826, height) |
| `lhfa_girls_0-to-13-weeks_zscores.xlsx` | Length-for-age (recumbent) | Girls | 0 to 13 weeks | Weekly (14 rows) | `Week`, `L`, `M`, `S`, `SD`, `SD3neg`, `SD2neg`, `SD1neg`, `SD0`, `SD1`, `SD2`, `SD3` | `src/data/who/lhfa_girls.json` (days 0–91, length) |
| `lhfa_girls_0-to-2-years_zscores.xlsx` | Length-for-age (recumbent) | Girls | 0 to 24 months | Monthly (25 rows) | `Month`, `L`, `M`, `S`, `SD`, `SD3neg`, `SD2neg`, `SD1neg`, `SD0`, `SD1`, `SD2`, `SD3` | `src/data/who/lhfa_girls.json` (days 122–731, length) |
| `lhfa_girls_2-to-5-years_zscores.xlsx` | Height-for-age (standing) | Girls | 24 to 60 months | Monthly (37 rows) | `Month`, `L`, `M       `, `S`, `SD`, `SD3neg`, `SD2neg`, `SD1neg`, `SD0`, `SD1`, `SD2`, `SD3` | `src/data/who/lhfa_girls.json` (days 761–1826, height) |

*Important Findings on Length vs Height*:
1. WHO does not publish a single 0–5 years file for length/height; instead, it is split into 0–2 years (recumbent length) and 2–5 years (standing height).
2. At exactly Month 24 (day 731), both the 0–2 years and 2–5 years files provide a row:
   - Boys Month 24 recumbent length median ($M$) = 87.8161 cm
   - Boys Month 24 standing height median ($M$) = 87.1161 cm
   - Difference: Exactly 0.7000 cm. Standing height is 0.7 cm shorter than recumbent length due to gravity compression.
3. In `lhfa_*_2-to-5-years_zscores.xlsx`, column header `M       ` contains trailing whitespace in the raw WHO file. The converter trims header whitespace so the value is properly mapped to `M`.

### 4. Weight-for-Length and Weight-for-Height (`weight-for-lenghtheight/`)
*(Note: folder name in original download is `weight-for-lenghtheight`)*
| Source Filename | Indicator | Sex | Range | Granularity | Columns Present | Converted Output |
|---|---|---|---|---|---|---|
| `wfl_boys_0-to-2-years_zscores.xlsx` | Weight-for-length | Boys | 45.0 to 110.0 cm | 0.5 cm steps (131 rows) | `Length`, `L`, `M`, `S`, `SD3neg`, `SD2neg`, `SD1neg`, `SD0`, `SD1`, `SD2`, `SD3` | `src/data/who/wfl_boys.json` |
| `wfl_girls_0-to-2-years_zscores.xlsx` | Weight-for-length | Girls | 45.0 to 110.0 cm | 0.5 cm steps (131 rows) | `Length`, `L`, `M`, `S`, `SD3neg`, `SD2neg`, `SD1neg`, `SD0`, `SD1`, `SD2`, `SD3` | `src/data/who/wfl_girls.json` |
| `wfh_boys_2-to-5-years_zscores.xlsx` | Weight-for-height | Boys | 65.0 to 120.0 cm | 0.5 cm steps (111 rows) | `Height`, `L`, `M`, `S`, `SD3neg`, `SD2neg`, `SD1neg`, `SD0`, `SD1`, `SD2`, `SD3` | `src/data/who/wfh_boys.json` |
| `wfh_girls_2-to-5-years_zscores.xlsx` | Weight-for-height | Girls | 65.0 to 120.0 cm | 0.5 cm steps (111 rows) | `Height`, `L`, `M`, `S`, `SD3neg`, `SD2neg`, `SD1neg`, `SD0`, `SD1`, `SD2`, `SD3` | `src/data/who/wfh_girls.json` |

*Note on WFL and WFH Overlap*:
- WFL (0–2 years) and WFH (2–5 years) overlap between 65.0 cm and 110.0 cm.
- As required, they are converted as two distinct JSON files per sex and NEVER merged.
- Selection rule: If child is < 24 months, lookup in WFL; if child is $\ge 24$ months, lookup in WFH. If measurement mode does not match clinical age convention (e.g. child $\ge 24$ months measured recumbent), apply the 0.7 cm conversion.

---

## Age Conversion and Row Stitching Rules

For age-based indicators (WFA, HCFA, LHFA):
1. **Up to 13 Weeks**: Rows are sourced from the 0–13 weeks file. Age in days = $\text{Week} \times 7$ (days 0, 7, 14, 21, 28, 35, 42, 49, 56, 63, 70, 77, 84, 91).
2. **Older than 13 Weeks (Months 4 to 60)**: Rows are sourced from the 0–5 years file (or 0–2 years and 2–5 years for LHFA). Month is converted to days using the official WHO standard definition of an average month:
   $$\text{Days} = \text{round}(\text{Month} \times 30.4375)$$
   where $30.4375 = 365.25 / 12$.
   This yields discrete days: 122 (month 4), 152 (month 5), 183 (month 6), ..., 1826 (month 60).
3. **No Numbers Invented**: All L, M, S and SD values are copied directly from the WHO Excel files without alteration or interpolation during conversion.

Conversion does **not** fill every calendar day. After day 91 the next age-based key is day 122 (month 4). That gap is expected.

### Overlap: 13-week file vs monthly file

Compared week 0 with month 0, and week 13 with month 3 (both map to day 91 after rounding `3 * 30.4375`).

- Week 0 vs month 0: **identical** L/M/S/SD for WFA, HCFA, and LHFA (boys and girls).
- Week 13 vs month 3: **not identical**. The weekly table is the source used in JSON for day 91. Examples copied from the Excel files:
  - WFA boys: week-13 M = 6.369 vs month-3 M = 6.3762
  - WFA girls: week-13 M = 5.8393 vs month-3 M = 5.8458; SD1neg 5.1 vs 5.2
  - HCFA boys: week-13 M = 40.5008 vs month-3 M = 40.5135
  - HCFA girls: week-13 M = 39.521 vs month-3 M = 39.5328
  - LHFA boys: week-13 M = 61.4013 vs 0–2y month-3 M = 61.4292
  - LHFA girls: week-13 M = 59.7773 vs 0–2y month-3 M = 59.8029

Months 1 and 2 in the monthly files are unused, because ages through 13 weeks come from the weekly file.

### Overlap: LHFA month 24 (length vs height)

At month 24 both the 0–2 years (recumbent) and 2–5 years (standing) files have a row. Median M differs by **exactly 0.7 cm** (standing shorter). JSON keeps the **recumbent** month-24 row from the 0–2 years file (day 731) and starts standing rows at month 25 (day 761).

### Overlap: WFL vs WFH (not merged)

Length/height 65.0–110.0 cm exists in both tables. Spot-checks at 65.0, 87.5, and 110.0 cm show **different M (and often S)** between WFL and WFH. Files remain separate.

## Lookup between rows (proposed; not implemented)

**Flagged in `docs/DECISIONS.md` for review.** Proposed rule: exact key match uses that row; otherwise linearly interpolate L, M, and S between neighbouring keys; do not extrapolate outside the published range.

## Converted output size

Ten JSON files, **71** rows each for age-based tables, **131** WFL rows, **111** WFH rows. About **312 KB** total (`npm run convert:who`).

## Missing / not converted

- **Arm circumference-for-age:** no files were present under `data-source/who/`. Even if added later, they must not be converted; MUAC uses fixed cutoffs.
- All expected WFA, HCFA, LHFA, WFL, and WFH Z-score Excel files for boys and girls were present. They are Z-score tables (L, M, S plus SD columns), not percentile tables.
