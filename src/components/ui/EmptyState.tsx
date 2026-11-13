import React from 'react';
import { View, Text, StyleProp, ViewStyle } from 'react-native';
import { useAppTheme } from '@/src/hooks/useAppTheme';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function EmptyState({ icon, title, subtitle, action, style }: EmptyStateProps) {
  const theme = useAppTheme();
  return (
    <View style={[{ alignItems: 'center', paddingVertical: theme.spacing['4xl'], paddingHorizontal: theme.spacing['3xl'] }, style]}>
      {icon && <View style={{ marginBottom: theme.spacing.lg, opacity: 0.7 }}>{icon}</View>}
      <Text style={{ color: theme.colors.text, fontSize: theme.typography.sizes.lg, fontFamily: theme.fonts.semibold, textAlign: 'center' }}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={{ color: theme.colors.textSecondary, fontSize: theme.typography.sizes.sm, textAlign: 'center', marginTop: theme.spacing.sm, lineHeight: 20, fontFamily: theme.fonts.regular }}>
          {subtitle}
        </Text>
      ) : null}
      {action && <View style={{ marginTop: theme.spacing.xl }}>{action}</View>}
    </View>
  );
}
