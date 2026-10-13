/**
 * Native Biometric Authentication Wrapper.
 *
 * Uses `@aparajita/capacitor-biometric-auth` with fallback to in-app PIN.
 * `allowDeviceCredential` is explicitly set to false to prevent bypassing the app's PIN.
 */

import { Capacitor } from "@capacitor/core";
import type { BiometryType } from "@aparajita/capacitor-biometric-auth";

export interface BiometricCapability {
  isAvailable: boolean;
  biometryType: BiometryType;
  reason: string;
}

/**
 * Checks whether biometric hardware is available and enrolled.
 */
export async function checkBiometricCapability(): Promise<BiometricCapability> {
  if (!Capacitor.isNativePlatform()) {
    return {
      isAvailable: false,
      biometryType: 0 as BiometryType,
      reason: "Not on native platform",
    };
  }

  try {
    const { BiometricAuth } = await import("@aparajita/capacitor-biometric-auth");
    const result = await BiometricAuth.checkBiometry();
    return {
      isAvailable: Boolean(result.isAvailable),
      biometryType: result.biometryType,
      reason: result.reason || "",
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Biometrics check failed";
    return {
      isAvailable: false,
      biometryType: 0 as BiometryType,
      reason: message,
    };
  }
}

/**
 * Prompts user for biometric authentication (fingerprint/face).
 * Fallback to PIN is guaranteed; never crashes on cancel or biometric lockout.
 */
export async function promptBiometricUnlock(reason = "Unlock Mama na Mtoto"): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    return false;
  }

  try {
    const { BiometricAuth } = await import("@aparajita/capacitor-biometric-auth");
    await BiometricAuth.authenticate({
      reason,
      allowDeviceCredential: false, // Do not allow OS PIN/pattern bypass
      cancelTitle: "Use PIN",
      androidTitle: "Unlock Mama na Mtoto",
      androidSubtitle: "Touch the fingerprint sensor to unlock",
    });
    return true;
  } catch {
    // User cancelled, fallback requested, or biometric error:
    // Always fall back safely to in-app PIN
    return false;
  }
}
