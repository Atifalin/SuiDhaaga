import React from 'react';
import {
  Text,
  StyleSheet,
  ActivityIndicator,
  StyleProp,
  ViewStyle,
  Pressable,
} from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { safeHapticImpact } from '@/src/utils/haptics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'md' | 'lg';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  icon?: React.ReactNode;
}

export function Button({ label, onPress, variant = 'primary', size = 'lg', loading, disabled, style, icon }: ButtonProps) {
  const theme = useAppTheme();
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const bg =
    variant === 'primary' ? theme.colors.ink
    : variant === 'danger' ? theme.colors.dangerSoft
    : variant === 'secondary' ? theme.colors.glass
    : 'transparent';
  const fg =
    variant === 'primary' ? theme.colors.onInk
    : variant === 'danger' ? theme.colors.danger
    : theme.colors.text;
  const border =
    variant === 'secondary' ? theme.colors.glassBorder
    : variant === 'ghost' ? 'transparent'
    : 'transparent';

  return (
    <AnimatedPressable
      style={[
        styles.base,
        animStyle,
        {
          backgroundColor: bg,
          borderColor: border,
          borderRadius: theme.radii.full,
          paddingVertical: size === 'lg' ? theme.spacing.lg : theme.spacing.md,
          opacity: disabled || loading ? 0.6 : 1,
        },
        style,
      ]}
      disabled={disabled || loading}
      onPress={() => {
        safeHapticImpact();
        onPress();
      }}
      onPressIn={() => { scale.value = withSpring(0.97, { damping: 20, stiffness: 300 }); }}
      onPressOut={() => { scale.value = withSpring(1, { damping: 20, stiffness: 300 }); }}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon}
          <Text style={[styles.label, { color: fg, fontFamily: theme.fonts.semibold, fontSize: size === 'lg' ? theme.typography.sizes.md : theme.typography.sizes.sm }]}>
            {label}
          </Text>
        </>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    paddingHorizontal: 20,
  },
  label: {},
});
