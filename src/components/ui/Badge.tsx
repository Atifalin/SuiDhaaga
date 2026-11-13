import React from 'react';
import { Text, StyleProp, ViewStyle, View } from 'react-native';
import { useAppTheme } from '@/src/hooks/useAppTheme';

type Tone = 'neutral' | 'positive' | 'danger' | 'warning' | 'accent' | 'ink';

interface BadgeProps {
  label: string;
  tone?: Tone;
  style?: StyleProp<ViewStyle>;
}

export function Badge({ label, tone = 'neutral', style }: BadgeProps) {
  const theme = useAppTheme();
  const map: Record<Tone, { bg: string; fg: string }> = {
    neutral: { bg: theme.colors.glassStrong, fg: theme.colors.textSecondary },
    accent: { bg: theme.colors.accentSoft, fg: theme.colors.primary },
    positive: { bg: theme.colors.positiveSoft, fg: theme.colors.secondary },
    danger: { bg: theme.colors.dangerSoft, fg: theme.colors.danger },
    warning: { bg: theme.colors.warningSoft, fg: theme.colors.warning },
    ink: { bg: theme.colors.ink, fg: theme.colors.onInk },
  };
  const { bg, fg } = map[tone];
  return (
    <View
      style={[
        {
          backgroundColor: bg,
          borderRadius: theme.radii.full,
          paddingHorizontal: theme.spacing.md,
          paddingVertical: 3,
          alignSelf: 'flex-start',
        },
        style,
      ]}
    >
      <Text style={{ color: fg, fontSize: theme.typography.sizes.xs, fontFamily: theme.fonts.semibold }}>
        {label}
      </Text>
    </View>
  );
}

export const Pill = Badge;
