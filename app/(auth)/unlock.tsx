import React, { useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withRepeat,
  withSequence,
  withDelay,
  interpolate,
  Extrapolation,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

import { useSettingsStore } from '@/src/store/settings';
import { authenticateWithBiometric, checkBiometricAvailability, getBiometricLabel } from '@/src/services/biometric';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';

const { width, height } = Dimensions.get('window');

export default function UnlockScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const { setAuthenticated, settings } = useSettingsStore();
  const [biometricType, setBiometricType] = React.useState<'fingerprint' | 'face' | 'iris' | 'pin' | 'none'>('none');
  const [error, setError] = React.useState<string | null>(null);

  // Animations
  const logoScale = useSharedValue(0.8);
  const logoOpacity = useSharedValue(0);
  const lockScale = useSharedValue(1);
  const buttonOpacity = useSharedValue(0);
  const buttonTranslateY = useSharedValue(30);

  useEffect(() => {
    // Entrance animations
    logoScale.value = withSpring(1, { damping: 15, stiffness: 100 });
    logoOpacity.value = withSpring(1, { damping: 20 });
    buttonOpacity.value = withDelay(400, withSpring(1));
    buttonTranslateY.value = withDelay(400, withSpring(0, { damping: 15 }));

    // Subtle pulse on lock icon
    lockScale.value = withRepeat(
      withSequence(
        withSpring(1.05, { damping: 10 }),
        withSpring(1, { damping: 10 })
      ),
      -1,
      true
    );

    // Check biometric availability
    checkBiometrics();
  }, []);

  const checkBiometrics = useCallback(async () => {
    const { available, biometricType: type } = await checkBiometricAvailability();
    setBiometricType(type);

    if (available) {
      // Auto-trigger biometric on mount
      handleUnlock();
    }
  }, []);

  const handleUnlock = useCallback(async () => {
    setError(null);
    
    // In simulator/development without biometrics, just unlock
    if (biometricType === 'none' || __DEV__) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setAuthenticated(true);
      router.replace('/(tabs)');
      return;
    }

    const result = await authenticateWithBiometric();

    if (result.success) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setAuthenticated(true);
      router.replace('/(tabs)');
    } else {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setError(result.error ?? 'Authentication failed');
    }
  }, [biometricType]);

  const logoAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: logoScale.value }],
    opacity: logoOpacity.value,
  }));

  const lockAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: lockScale.value }],
  }));

  const buttonAnimatedStyle = useAnimatedStyle(() => ({
    opacity: buttonOpacity.value,
    transform: [{ translateY: buttonTranslateY.value }],
  }));

  const biometricLabel = getBiometricLabel(biometricType);
  const biometricIcon = biometricType === 'face' ? '👤' : 
                        biometricType === 'fingerprint' ? '👆' : 
                        biometricType === 'pin' ? '🔢' : '🔐';

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={[theme.colors.background, theme.colors.surface, theme.colors.background]}
        style={StyleSheet.absoluteFill}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      />

      {/* Logo & Branding */}
      <Animated.View style={[styles.logoContainer, logoAnimatedStyle]}>
        <Animated.View style={[styles.lockIconContainer, lockAnimatedStyle]}>
          <Text style={styles.lockIcon}>🧵</Text>
        </Animated.View>
        <Text style={styles.appName}>SuiDhaaga</Text>
        <Text style={styles.tagline}>Dad's Expense Tracker</Text>
      </Animated.View>

      {/* Greeting */}
      {settings.userName ? (
        <Animated.View style={[styles.greetingContainer, buttonAnimatedStyle]}>
          <Text style={styles.greeting}>Welcome back, {settings.userName}</Text>
        </Animated.View>
      ) : null}

      {/* Unlock Button */}
      <Animated.View style={[styles.bottomContainer, buttonAnimatedStyle]}>
        <TouchableOpacity
          style={styles.unlockButton}
          onPress={handleUnlock}
          activeOpacity={0.8}
        >
          <View style={styles.unlockButtonInner}>
            <Text style={styles.unlockIcon}>{biometricIcon}</Text>
            <Text style={styles.unlockText}>
              {biometricType !== 'none' ? `Unlock with ${biometricLabel}` : 'Unlock'}
            </Text>
          </View>
        </TouchableOpacity>

        {error ? (
          <View style={styles.errorContainer}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={handleUnlock}>
              <Text style={styles.retryText}>Tap to retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing['2xl'],
    paddingTop: Math.max(insets.top, 24),
    paddingBottom: Math.max(insets.bottom, 24),
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: theme.spacing['5xl'],
  },
  lockIconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: theme.colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.xl,
    ...theme.shadows.lg,
  },
  lockIcon: {
    fontSize: 48,
  },
  appName: {
    fontSize: theme.typography.sizes['3xl'],
    fontWeight: theme.typography.weights.bold as '700',
    color: theme.colors.text,
    letterSpacing: 1,
  },
  tagline: {
    fontSize: theme.typography.sizes.md,
    color: theme.colors.textSecondary,
    marginTop: theme.spacing.xs,
  },
  greetingContainer: {
    marginBottom: theme.spacing['3xl'],
  },
  greeting: {
    fontSize: theme.typography.sizes.lg,
    color: theme.colors.textSecondary,
    fontWeight: theme.typography.weights.medium as '500',
  },
  bottomContainer: {
    position: 'absolute',
    bottom: Math.max(insets.bottom + 32, 48),
    left: theme.spacing['2xl'],
    right: theme.spacing['2xl'],
    alignItems: 'center',
  },
  unlockButton: {
    width: '100%',
    borderRadius: theme.radii.xl,
    overflow: 'hidden',
    backgroundColor: theme.colors.primary,
    ...theme.shadows.md,
  },
  unlockButtonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.lg,
    paddingHorizontal: theme.spacing['2xl'],
    gap: theme.spacing.md,
  },
  unlockIcon: {
    fontSize: 24,
  },
  unlockText: {
    fontSize: theme.typography.sizes.lg,
    fontWeight: theme.typography.weights.semibold as '600',
    color: '#FFFFFF',
  },
  errorContainer: {
    marginTop: theme.spacing.lg,
    alignItems: 'center',
  },
  errorText: {
    fontSize: theme.typography.sizes.sm,
    color: theme.colors.danger,
    textAlign: 'center',
  },
  retryText: {
    fontSize: theme.typography.sizes.sm,
    color: theme.colors.primary,
    fontWeight: theme.typography.weights.semibold as '600',
    marginTop: theme.spacing.sm,
  },
});
