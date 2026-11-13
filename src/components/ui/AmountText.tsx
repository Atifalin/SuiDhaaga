import React from 'react';
import { Text, StyleProp, TextStyle } from 'react-native';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useSettingsStore } from '@/src/store/settings';

interface AmountTextProps {
  amount: number;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  style?: StyleProp<TextStyle>;
  color?: string;
  signed?: boolean;
}

const SIZES = { sm: 14, md: 17, lg: 24, xl: 34 };

export function AmountText({ amount, size = 'md', style, color, signed }: AmountTextProps) {
  const theme = useAppTheme();
  const { settings } = useSettingsStore();
  const fontSize = SIZES[size];
  const symbolSize = Math.round(fontSize * 0.62);
  const abs = Math.abs(amount);
  const formatted = settings.currencyCode === 'INR'
    ? abs.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: abs % 1 === 0 ? 0 : 2 })
    : abs.toLocaleString(undefined, { maximumFractionDigits: 2, minimumFractionDigits: abs % 1 === 0 ? 0 : 2 });
  const sign = signed ? (amount < 0 ? '−' : '+') : '';
  const textColor = color ?? theme.colors.text;

  return (
    <Text
      style={[
        {
          color: textColor,
          fontSize,
          fontFamily: theme.fonts.semibold,
          letterSpacing: -0.5,
          fontVariant: ['tabular-nums'],
        },
        style,
      ]}
    >
      {sign}
      <Text style={{ fontSize: symbolSize, color: theme.colors.textSecondary, fontFamily: theme.fonts.medium }}>
        {settings.currency}
      </Text>
      {formatted}
    </Text>
  );
}
