import React from 'react';
import { View, Text, Pressable, StyleProp, ViewStyle } from 'react-native';
import { useAppTheme } from '@/src/hooks/useAppTheme';

interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function SectionHeader({ title, actionLabel, onAction, style }: SectionHeaderProps) {
  const theme = useAppTheme();
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: theme.spacing['2xl'],
          marginBottom: theme.spacing.sm,
        },
        style,
      ]}
    >
      <Text
        style={{
          color: theme.colors.textSecondary,
          fontSize: theme.typography.sizes.sm,
          fontFamily: theme.fonts.medium,
        }}
      >
        {title}
      </Text>
      {actionLabel && onAction && (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={{ color: theme.colors.primary, fontSize: theme.typography.sizes.sm, fontFamily: theme.fonts.semibold }}>
            {actionLabel}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
