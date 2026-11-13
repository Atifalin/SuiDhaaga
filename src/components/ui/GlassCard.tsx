import React from 'react';
import { View, ViewStyle, StyleProp, StyleSheet } from 'react-native';
import { useAppTheme } from '@/src/hooks/useAppTheme';

interface GlassCardProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  strong?: boolean;
  padded?: boolean;
}

export function GlassCard({ children, style, strong, padded = true }: GlassCardProps) {
  const theme = useAppTheme();
  return (
    <View
      style={[
        {
          backgroundColor: strong ? theme.colors.glassStrong : theme.colors.glass,
          borderWidth: 1,
          borderColor: theme.colors.glassBorder,
          borderRadius: theme.radii.xl,
        },
        padded && { padding: theme.spacing.xl },
        !theme.isDark && theme.shadows.sm,
        style,
      ]}
    >
      {children}
    </View>
  );
}
