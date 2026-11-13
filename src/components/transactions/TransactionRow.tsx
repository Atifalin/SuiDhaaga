import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Transaction, Category } from '@/src/types';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { AmountText, Badge } from '@/src/components/ui';

interface TransactionRowProps {
  transaction: Transaction;
  category?: Category;
  currencySymbol: string;
  cardLabel?: string;
  onPress?: () => void;
}

const SOURCE_LABELS: Record<string, string> = {
  sms: 'SMS',
  notification: 'Notif',
  screenshot: 'Shot',
};

export function TransactionRow({ transaction, category, currencySymbol, cardLabel, onPress }: TransactionRowProps) {
  const theme = useAppTheme();
  const styles = getStyles(theme);

  const dateObj = new Date(transaction.transactionDate);
  const hasTime = dateObj.getHours() !== 0 || dateObj.getMinutes() !== 0;
  const formatted = hasTime
    ? dateObj.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    : dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  const icon = category?.icon || '📦';
  const sourceTag = transaction.source && transaction.source !== 'manual'
    ? SOURCE_LABELS[transaction.source]
    : null;

  const subtitle = [
    category?.name || 'Uncategorized',
    cardLabel,
    formatted,
    sourceTag,
  ].filter(Boolean).join(' · ');

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={onPress}
      activeOpacity={0.7}
      disabled={!onPress}
    >
      <View style={styles.iconContainer}>
        <Text style={styles.icon}>{icon}</Text>
      </View>

      <View style={styles.details}>
        <View style={styles.particularRow}>
          <Text style={styles.particular} numberOfLines={1}>
            {transaction.particular}
          </Text>
          {transaction.expenseNature === 'faltu' && (
            <Badge label="Faltu" tone="danger" />
          )}
        </View>
        <Text style={styles.categoryName} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>

      <AmountText amount={transaction.amount} size="md" />
    </TouchableOpacity>
  );
}

const getStyles = (theme: AppTheme) => StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: theme.spacing.md,
    gap: theme.spacing.md,
  },
  iconContainer: {
    width: 42,
    height: 42,
    borderRadius: theme.radii.md,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.glassStrong,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  icon: {
    fontSize: 20,
  },
  details: {
    flex: 1,
    justifyContent: 'center',
  },
  particularRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  particular: {
    fontSize: theme.typography.sizes.md,
    fontFamily: theme.fonts.medium,
    color: theme.colors.text,
    flexShrink: 1,
  },
  categoryName: {
    fontSize: theme.typography.sizes.sm,
    color: theme.colors.textSecondary,
    fontFamily: theme.fonts.regular,
  },
});
