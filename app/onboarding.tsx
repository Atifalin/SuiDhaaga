import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import Animated, {
  FadeInDown,
  FadeInUp,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';

import { useSettingsStore } from '@/src/store/settings';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';

const { width } = Dimensions.get('window');

export default function OnboardingScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const { updateUserName, completeOnboarding, settings } = useSettingsStore();
  const [name, setName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleContinue = useCallback(async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);

    try {
      const trimmedName = name.trim() || 'Dad';
      await updateUserName(trimmedName);
      await completeOnboarding();
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace('/(tabs)');
    } catch (err) {
      console.error('Onboarding error:', err);
      setIsSubmitting(false);
    }
  }, [name, isSubmitting]);

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.content}>
        {/* Logo */}
        <Animated.View entering={FadeInDown.delay(100).duration(600)} style={styles.logoContainer}>
          <View style={styles.logoCircle}>
            <Text style={styles.logoEmoji}>🧵</Text>
          </View>
        </Animated.View>

        {/* Welcome Text */}
        <Animated.View entering={FadeInDown.delay(200).duration(600)} style={styles.textContainer}>
          <Text style={styles.welcomeTitle}>Welcome to SuiDhaaga</Text>
          <Text style={styles.welcomeSubtitle}>
            Your personal expense tracker.{'\n'}
            Record any expense in under 10 seconds.
          </Text>
        </Animated.View>

        {/* Name Input */}
        <Animated.View entering={FadeInDown.delay(400).duration(600)} style={styles.inputContainer}>
          <Text style={styles.inputLabel}>What should we call you?</Text>
          <TextInput
            style={styles.nameInput}
            placeholder="Dad"
            placeholderTextColor={theme.colors.textTertiary ?? '#9CA3AF'}
            value={name}
            onChangeText={setName}
            autoCapitalize="words"
            autoCorrect={false}
            maxLength={30}
            returnKeyType="done"
            onSubmitEditing={handleContinue}
          />
          <Text style={styles.inputHint}>
            This will be used for your greeting. You can change it later in Settings.
          </Text>
        </Animated.View>

        {/* Continue Button */}
        <Animated.View entering={FadeInUp.delay(600).duration(600)} style={styles.buttonContainer}>
          <TouchableOpacity
            style={[styles.continueButton, isSubmitting && styles.continueButtonDisabled]}
            onPress={handleContinue}
            activeOpacity={0.85}
            disabled={isSubmitting}
          >
            <Text style={styles.continueButtonText}>
              {isSubmitting ? 'Setting up...' : 'Get Started'}
            </Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </KeyboardAvoidingView>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing['3xl'],
    paddingTop: Math.max(insets.top + 16, theme.spacing['3xl']),
    paddingBottom: Math.max(insets.bottom + 16, theme.spacing['3xl']),
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: theme.spacing['3xl'],
  },
  logoCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: theme.colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    ...theme.shadows.lg,
  },
  logoEmoji: {
    fontSize: 48,
  },
  textContainer: {
    alignItems: 'center',
    marginBottom: theme.spacing['3xl'],
  },
  welcomeTitle: {
    fontSize: theme.typography.sizes['2xl'],
    fontWeight: theme.typography.weights.bold as '700',
    color: theme.colors.text,
    textAlign: 'center',
    marginBottom: theme.spacing.md,
  },
  welcomeSubtitle: {
    fontSize: theme.typography.sizes.md,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
  },
  inputContainer: {
    marginBottom: theme.spacing['3xl'],
  },
  inputLabel: {
    fontSize: theme.typography.sizes.md,
    fontWeight: theme.typography.weights.semibold as '600',
    color: theme.colors.text,
    marginBottom: theme.spacing.md,
  },
  nameInput: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.lg,
    paddingHorizontal: theme.spacing.xl,
    paddingVertical: theme.spacing.lg,
    fontSize: theme.typography.sizes.xl,
    fontWeight: theme.typography.weights.medium as '500',
    color: theme.colors.text,
    ...theme.shadows.sm,
  },
  inputHint: {
    fontSize: theme.typography.sizes.xs,
    color: theme.colors.textTertiary ?? '#9CA3AF',
    marginTop: theme.spacing.sm,
    lineHeight: 18,
  },
  buttonContainer: {
    alignItems: 'center',
  },
  continueButton: {
    width: '100%',
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radii.xl,
    paddingVertical: theme.spacing.lg,
    alignItems: 'center',
    ...theme.shadows.md,
  },
  continueButtonDisabled: {
    opacity: 0.7,
  },
  continueButtonText: {
    fontSize: theme.typography.sizes.lg,
    fontWeight: theme.typography.weights.semibold as '600',
    color: '#FFFFFF',
  },
});
