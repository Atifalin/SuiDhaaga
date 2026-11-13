import React from 'react';
import { View, Text, Pressable, StyleProp, ViewStyle } from 'react-native';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { IconChevronRight } from '@/src/components/common/Icons';

interface ListRowProps {
  icon?: React.ReactNode;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  showChevron?: boolean;
  danger?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function ListRow({ icon, title, subtitle, right, showChevron, danger, onPress, style }: ListRowProps) {
  const theme = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          paddingVertical: theme.spacing.md,
          paddingHorizontal: theme.spacing.lg,
          opacity: pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      {icon && (
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 12,
            backgroundColor: theme.colors.glass,
            borderWidth: 1,
            borderColor: theme.colors.glassBorder,
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: theme.spacing.md,
          }}
        >
          {icon}
        </View>
      )}
      <View style={{ flex: 1, marginRight: theme.spacing.md }}>
        <Text
          style={{
            color: danger ? theme.colors.danger : theme.colors.text,
            fontSize: theme.typography.sizes.md,
            fontFamily: theme.fonts.medium,
          }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ color: theme.colors.textSecondary, fontSize: theme.typography.sizes.xs, marginTop: 2, fontFamily: theme.fonts.regular }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
      {showChevron && !right && (
        <IconChevronRight size={16} color={theme.colors.textTertiary} />
      )}
    </Pressable>
  );
}
