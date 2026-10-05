# Mama na Mtoto

Offline-first Android app that digitizes Kenya's **Mother and Child Health Handbook (MOH 216)**. Caregivers will log child welfare clinic visits, view WHO growth Z-scores (WAZ, HAZ, WHZ, HCZ) plus MUAC classification, follow the KEPI immunization schedule, and receive on-device reminders.

**Status:** project scaffolding only (tooling, typed stubs, WHO table conversion, tests). Product screens are not built yet.

## Disclaimer

This is an **educational tracking tool**, not a diagnostic device and not a substitute for clinical care. Growth classifications, MUAC cutoffs, and the KEPI schedule must be reviewed by a licensed clinician before any real-world use.

Growth reference data come from the **WHO Child Growth Standards (2006)** Z-score tables:  
https://www.who.int/tools/child-growth-standards/standards

## Stack

- Next.js (App Router) static export (`output: "export"`), TypeScript strict mode
- Capacitor (Android-first, cross-platform architecture)
- Encrypted SQLite on device (`@capacitor-community/sqlite`); in-memory repositories for `next dev` and tests
- Capacitor Plugins: Local Notifications, Filesystem, Share, Biometric/PIN Lock (`@aparajita/capacitor-biometric-auth`)
- Recharts (Growth charts & Z-score channels)
- jsPDF (Offline MOH 216 summary report generation)
- i18next + react-i18next (English and Kiswahili)
- Vitest, ESLint, Prettier

## How to run (web)

```bash
npm install
npm run dev
```

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## How to run (Android)

See [docs/SETUP.md](docs/SETUP.md) for JDK, Android Studio, emulator, and debug APK steps.

```bash
npm run cap:build
npx cap open android
```

Application ID is currently `ke.mamanamtoto.app` (placeholder — confirm before release). License is not chosen yet.

## Privacy

No backend, no accounts, no analytics, no telemetry. Health data is intended to stay on the device.
