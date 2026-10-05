# Android setup

The web app is a Next.js static export. Android packaging uses Capacitor. You do not need a backend.

## 1. Install JDK

Install a recent **Temurin or Oracle JDK 21** (Android Gradle Plugin used by Capacitor 8 expects a modern JDK).

Confirm:

```bash
java -version
```

## 2. Install Android Studio

1. Install [Android Studio](https://developer.android.com/studio).
2. Open **SDK Manager** and install:
   - Android SDK Platform matching the project's `compileSdk` (see `android/variables.gradle`)
   - Android SDK Build-Tools
   - Android SDK Command-line Tools
3. Optional: create an emulator (**Device Manager**) with **API 24+** and a current System WebView / Google APIs image.

Set `ANDROID_HOME` (Windows example):

```text
C:\Users\<you>\AppData\Local\Android\Sdk
```

Add `platform-tools` to `PATH` so `adb` works.

## 3. Install Node.js

Use **Node.js 22** (matches CI). Then in the project root:

```bash
npm install
```

## 4. Build the web bundle and sync Android

```bash
npm run cap:build
```

This runs `next build` (writes `out/`) then `npx cap sync android`.

Open the native project:

```bash
npx cap open android
```

## 5. Run on an emulator or device

In Android Studio, pick a device and click **Run**.

Or from the repo (requires a running emulator or USB device with debugging enabled):

```bash
npx cap run android
```

If no emulator or device is available, `cap sync` can still succeed; installing an APK cannot.

## 6. Install a debug APK

In Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

The debug APK is typically:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

Install with:

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

## 7. WHO Excel conversion (maintainers only)

Excel sources in `data-source/who/` are gitignored. To regenerate committed JSON:

```bash
npm run convert:who
```

## Common scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Web development (in-memory database) |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest |
| `npm run build` | Static export to `out/` |
| `npm run cap:sync` | Sync existing `out/` into Android |
| `npm run cap:build` | Build web + sync Android |
