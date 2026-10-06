# Mama na Mtoto — Setup and Android Build Guide

This guide covers setting up the development environment, running the application in browser development mode, and building, syncing, and deploying a debug APK to an Android device or emulator.

---

## 1. Prerequisites

### System Requirements
- **Node.js**: v20 or v22 LTS (Node v22.17+ recommended)
- **Package Manager**: npm v10+
- **JDK (Java Development Kit)**: OpenJDK 17 or 21 (Temurin or Android Studio bundled OpenJDK)
- **Android Studio**: Android Studio Jellyfish / Koala / Ladybug or newer
- **Android SDK Platforms**: Android 14 (API level 34) and Android 15 (API level 35)
- **Android SDK Build-Tools**: 34.0.0 or 35.0.0

### Environment Variables
Configure the following environment variables on your system:

#### Windows (PowerShell)
```powershell
# Set JAVA_HOME (example path to Android Studio bundled JBR or Temurin JDK)
[System.Environment]::SetEnvironmentVariable('JAVA_HOME', 'C:\Program Files\Android\Android Studio\jbr', 'User')

# Set ANDROID_HOME
[System.Environment]::SetEnvironmentVariable('ANDROID_HOME', "$env:LOCALAPPDATA\Android\Sdk", 'User')

# Add tools to PATH
$currentPath = [System.Environment]::GetEnvironmentVariable('PATH', 'User')
[System.Environment]::SetEnvironmentVariable('PATH', "$currentPath;$env:LOCALAPPDATA\Android\Sdk\platform-tools;$env:LOCALAPPDATA\Android\Sdk\cmdline-tools\latest\bin", 'User')
```

---

## 2. Web Development Mode (Browser)

The app is built with an in-memory repository layer that runs completely in the browser without requiring an Android device or native plugins.

```bash
# Install dependencies
npm install

# Start development server
npm run dev
```

Visit `http://localhost:3000` in your web browser.

---

## 3. Tooling and Verification Scripts

Before building for Android, verify code quality and tests:

```bash
# Typecheck TypeScript codebase
npm run typecheck

# Run unit and validation test suites
npm run test

# Run ESLint
npm run lint

# Format codebase with Prettier
npm run format

# Run WHO tables converter (if data-source/who is present)
npm run convert:who
```

---

## 4. Building and Syncing to Android

Capacitor bridges the static Next.js export (`out/` folder) to the native Android platform project in `android/`.

```bash
# Build the Next.js static export and sync web assets + plugins to Android
npm run cap:build

# Or if the web app is already built:
npm run cap:sync
```

---

## 5. Running and Building the Debug APK

### Option A: Via Android Studio (GUI)
1. Open the native Android project in Android Studio:
   ```bash
   npx cap open android
   ```
2. Wait for Gradle sync to complete.
3. Select an emulator or connected physical Android device from the device toolbar.
4. Click **Run** (`Shift + F10`) or **Debug** (`Shift + F9`).
5. To assemble an APK in Android Studio:
   Go to **Build** > **Build Bundle(s) / APK(s)** > **Build APK(s)**.
   The resulting APK will be located in `android/app/build/outputs/apk/debug/app-debug.apk`.

### Option B: Via Command Line (Gradle & ADB)
Navigate to the `android/` directory and build the debug APK directly:

#### Windows (PowerShell)
```powershell
cd android
.\gradlew assembleDebug
cd ..
```

The compiled APK will be at:
`android/app/build/outputs/apk/debug/app-debug.apk`

### Installing on a Connected Android Device or Emulator
Ensure USB debugging is enabled on your device, then:

```bash
# Check connected devices
adb devices

# Install debug APK
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

---

## 6. Permissions and Native Configuration Notes

- **Android 13+ Notifications**: The app declares `<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />` for reminder notifications.
- **Biometric Authentication**: Declares `<uses-permission android:name="android.permission.USE_BIOMETRIC" />` for fingerprint/face authentication.
- **No Cloud Auto-Backup**: `android:allowBackup="false"` is set with explicit cloud exclusion rules in `res/xml/data_extraction_rules.xml` to prevent child health records from being backed up to Google cloud.
- **Inexact Alarms**: The app avoids `SCHEDULE_EXACT_ALARM` to prevent battery drain and Google Play review restrictions.
