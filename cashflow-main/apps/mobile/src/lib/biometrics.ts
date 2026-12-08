import * as LocalAuthentication from "expo-local-authentication";

export async function authenticate(promptMessage: string): Promise<boolean> {
  const [hasHardware, isEnrolled] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
  ]);
  if (!hasHardware || !isEnrolled) return false;
  const result = await LocalAuthentication.authenticateAsync({ promptMessage });
  return result.success;
}
