import React from 'react';
import { View, Text, Platform, StatusBar, StyleProp, ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { IconButton } from './IconButton';
import { IconBack } from '@/src/components/common/Icons';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  rightActions?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function ScreenHeader({ title, subtitle, showBack = true, rightActions, style }: ScreenHeaderProps) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const topPad = Math.max(insets.top, Platform.OS === 'android' ? (StatusBar.currentHeight || 0) : 0, 12);

  return (
    <View
      style={[
        {
          paddingTop: topPad + theme.spacing.sm,
          paddingHorizontal: theme.spacing['2xl'],
          paddingBottom: theme.spacing.md,
          flexDirection: 'row',
          alignItems: 'center',
        },
        style,
      ]}
    >
      {showBack && (
        <IconButton
          icon={<IconBack size={18} color={theme.colors.text} />}
          onPress={() => router.back()}
          size={36}
          style={{ marginRight: theme.spacing.md }}
        />
      )}
      <View style={{ flex: 1 }}>
        <Text
          style={{
            color: theme.colors.text,
            fontSize: theme.typography.sizes['2xl'],
            fontFamily: theme.fonts.bold,
            letterSpacing: -0.5,
          }}
          numberOfLines={1}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ color: theme.colors.textSecondary, fontSize: theme.typography.sizes.sm, marginTop: 2, fontFamily: theme.fonts.regular }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {rightActions}
    </View>
  );
}
