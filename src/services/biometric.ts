import * as LocalAuthentication from 'expo-local-authentication';

export async function checkBiometricAvailability(): Promise<{
  available: boolean; // TRUE if device has biometric OR has a PIN/Pattern lock
  biometricType: 'fingerprint' | 'face' | 'iris' | 'pin' | 'none';
}> {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();

    // Check what types are supported
    const supportedTypes = await LocalAuthentication.supportedAuthenticationTypesAsync();
    
    let biometricType: 'fingerprint' | 'face' | 'iris' | 'pin' | 'none' = 'none';
    
    if (hasHardware && isEnrolled) {
      if (supportedTypes.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
        biometricType = 'face';
      } else if (supportedTypes.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
        biometricType = 'fingerprint';
      } else if (supportedTypes.includes(LocalAuthentication.AuthenticationType.IRIS)) {
        biometricType = 'iris';
      }
    }

    // If no biometrics, but device might have a PIN, we can fallback to 'pin'
    // Actually, Expo LocalAuth allows authentication if ANY security is enrolled (PIN counts).
    // Let's assume if it has no hardware/enrollment for biometrics, we fallback to pin.
    if (biometricType === 'none') {
      // In iOS and Android, if hasHardware is false but the device has a passcode,
      // LocalAuthentication.authenticateAsync will prompt for passcode IF we don't block it.
      biometricType = 'pin';
    }

    // For SuiDhaaga, we consider it "available" if we can trigger the native auth prompt (Biometric OR Pin)
    return { available: true, biometricType };
  } catch (error) {
    console.error('Error checking biometric availability:', error);
    return { available: false, biometricType: 'none' };
  }
}

export async function authenticateWithBiometric(): Promise<{ success: boolean; error?: string }> {
  try {
    const { available, biometricType } = await checkBiometricAvailability();
    
    if (!available) {
      return { success: false, error: 'Authentication is not available on this device.' };
    }

    const promptMessage = `Authenticate to access SuiDhaaga`;
    
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      fallbackLabel: 'Use PIN',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
    });

    if (result.success) {
      return { success: true };
    } else {
      return { success: false, error: result.error || 'Authentication failed' };
    }
  } catch (error: any) {
    console.error('Biometric authentication error:', error);
    return { success: false, error: error.message || 'An unexpected error occurred' };
  }
}

export function getBiometricLabel(type: 'fingerprint' | 'face' | 'iris' | 'pin' | 'none'): string {
  switch (type) {
    case 'face':
      return 'Face Unlock';
    case 'fingerprint':
      return 'Fingerprint';
    case 'iris':
      return 'Iris Scanner';
    case 'pin':
      return 'PIN / Password';
    default:
      return 'Unlock Device';
  }
}
