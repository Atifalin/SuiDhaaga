import React from 'react';
import { Switch, Platform } from 'react-native';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { ListRow } from './ListRow';

interface SwitchRowProps {
  icon?: React.ReactNode;
  title: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}

export function SwitchRow({ icon, title, subtitle, value, onValueChange }: SwitchRowProps) {
  const theme = useAppTheme();
  return (
    <ListRow
      icon={icon}
      title={title}
      subtitle={subtitle}
      right={
        <Switch
          value={value}
          onValueChange={onValueChange}
          trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
          thumbColor={Platform.OS === 'android' ? (value ? '#FFFFFF' : '#FBFAF7') : undefined}
        />
      }
    />
  );
}
