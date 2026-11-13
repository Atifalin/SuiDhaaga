import React from 'react';
import { Text, Pressable, StyleProp, ViewStyle } from 'react-native';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { safeHapticSelection } from '@/src/utils/haptics';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

export function Chip({ label, selected, onPress, style }: ChipProps) {
  const theme = useAppTheme();
  return (
    <Pressable
      onPress={() => { safeHapticSelection(); onPress(); }}
      style={[
        {
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.sm,
          borderRadius: theme.radii.full,
          borderWidth: 1,
          backgroundColor: selected ? theme.colors.ink : theme.colors.glass,
          borderColor: selected ? theme.colors.ink : theme.colors.glassBorder,
        },
        style,
      ]}
    >
      <Text
        style={{
          color: selected ? theme.colors.onInk : theme.colors.textSecondary,
          fontSize: theme.typography.sizes.sm,
          fontFamily: selected ? theme.fonts.semibold : theme.fonts.medium,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
