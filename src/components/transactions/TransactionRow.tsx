import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Transaction, Category } from '@/src/types';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';

interface TransactionRowProps {
  transaction: Transaction;
  category?: Category;
  currencySymbol: string;
  onPress?: () => void;
}

export function TransactionRow({ transaction, category, currencySymbol, onPress }: TransactionRowProps) {
  const theme = useAppTheme();
  const styles = getStyles(theme);
  // Format the date (simple formatting, e.g. "Oct 12")
  const dateObj = new Date(transaction.transactionDate);
  const formattedDate = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  
  const icon = category?.icon || '📦';
  const color = category?.color || theme.colors.textSecondary;

  return (
    <TouchableOpacity 
      style={styles.container} 
      onPress={onPress}
      activeOpacity={0.7}
      disabled={!onPress}
    >
      <View style={[styles.iconContainer, { backgroundColor: color + '15' }]}>
        <Text style={styles.icon}>{icon}</Text>
      </View>
      
      <View style={styles.details}>
        <View style={styles.particularRow}>
          <Text style={styles.particular} numberOfLines={1}>
            {transaction.particular}
          </Text>
          {transaction.expenseNature === 'faltu' && (
            <View style={styles.faltuBadge}>
              <Text style={styles.faltuBadgeText}>Faltu</Text>
            </View>
          )}
        </View>
        <Text style={styles.categoryName}>
          {category?.name || 'Uncategorized'} • {formattedDate}
        </Text>
      </View>

      <View style={styles.amountContainer}>
        <Text style={styles.amount}>
          {currencySymbol}{transaction.amount.toLocaleString()}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

const getStyles = (theme: AppTheme) => StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: theme.spacing.md,
    backgroundColor: theme.colors.background,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: theme.spacing.md,
  },
  icon: {
    fontSize: 24,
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
    fontWeight: theme.typography.weights.medium as '500',
    color: theme.colors.text,
    flexShrink: 1,
  },
  faltuBadge: {
    backgroundColor: theme.isDark ? 'rgba(239, 68, 68, 0.2)' : '#FEF2F2',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: theme.isDark ? 'rgba(239, 68, 68, 0.4)' : '#FECACA',
  },
  faltuBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: theme.colors.danger,
    textTransform: 'uppercase',
  },
  categoryName: {
    fontSize: theme.typography.sizes.sm,
    color: theme.colors.textSecondary,
  },
  amountContainer: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  amount: {
    fontSize: theme.typography.sizes.md,
    fontWeight: theme.typography.weights.semibold as '600',
    color: theme.colors.text,
  },
});
