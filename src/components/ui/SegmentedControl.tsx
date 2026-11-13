import React from 'react';
import { View, Text, Pressable, StyleProp, ViewStyle } from 'react-native';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { safeHapticSelection } from '@/src/utils/haptics';

interface SegmentedControlProps {
  options: { label: string; value: string }[];
  value: string;
  onChange: (value: string) => void;
  style?: StyleProp<ViewStyle>;
}

export function SegmentedControl({ options, value, onChange, style }: SegmentedControlProps) {
  const theme = useAppTheme();
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          backgroundColor: theme.colors.glass,
          borderWidth: 1,
          borderColor: theme.colors.glassBorder,
          borderRadius: theme.radii.full,
          padding: 3,
        },
        style,
      ]}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => { safeHapticSelection(); onChange(opt.value); }}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: theme.spacing.sm,
              borderRadius: theme.radii.full,
              backgroundColor: active ? theme.colors.ink : 'transparent',
            }}
          >
            <Text
              style={{
                color: active ? theme.colors.onInk : theme.colors.textSecondary,
                fontSize: theme.typography.sizes.sm,
                fontFamily: active ? theme.fonts.semibold : theme.fonts.medium,
              }}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
