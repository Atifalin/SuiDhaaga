import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Image, Dimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import { ScreenHeader, AmountText, Badge } from '@/src/components/ui';

import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useTransactionsStore } from '@/src/store/transactions';
import { useCategoriesStore } from '@/src/store/categories';
import { useCardsStore } from '@/src/store/cards';
import { useSettingsStore } from '@/src/store/settings';
import * as receiptsService from '@/src/services/receipts';

const { width } = Dimensions.get('window');

export default function TransactionDetailScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  
  const { transactions, removeTransaction } = useTransactionsStore();
  const { getCategory } = useCategoriesStore();
  const { getSelectedCard, cards } = useCardsStore();
  const { settings } = useSettingsStore();
  
  const [isDeleting, setIsDeleting] = useState(false);

  const transaction = transactions.find(t => t.id === id);

  if (!transaction) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorText}>Transaction not found</Text>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const category = getCategory(transaction.categoryId);
  const card = cards.find(c => c.id === transaction.cardId);

  const dateObj = new Date(transaction.transactionDate);
  const formattedDate = dateObj.toLocaleDateString('en-US', { 
    weekday: 'long', 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric' 
  });

  const handleDelete = () => {
    Alert.alert(
      'Delete Expense',
      'Are you sure you want to delete this expense? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: async () => {
            setIsDeleting(true);
            try {
              if (transaction.receiptUri) {
                await receiptsService.deleteReceipt(transaction.receiptUri);
              }
              await removeTransaction(transaction.id);
              router.back();
            } catch (error) {
              console.error('Failed to delete transaction:', error);
              Alert.alert('Error', 'Failed to delete transaction.');
              setIsDeleting(false);
            }
          }
        }
      ]
    );
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title="Transaction Details" />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.delay(100).duration(500)} style={styles.header}>
          <View style={styles.iconContainer}>
            <Text style={styles.icon}>{category?.icon || '📦'}</Text>
          </View>
          <Text style={styles.particular}>{transaction.particular}</Text>
          <AmountText amount={transaction.amount} size="xl" />
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(200).duration(500)} style={styles.detailsContainer}>
          
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Spend Type</Text>
            <View style={styles.detailValueContainer}>
              <View
                style={[
                  styles.natureChip,
                  transaction.expenseNature === 'faltu'
                    ? styles.natureChipFaltu
                    : styles.natureChipAcche,
                ]}
              >
                <View
                  style={[
                    styles.natureChipDot,
                    { backgroundColor: transaction.expenseNature === 'faltu' ? theme.colors.danger : theme.colors.secondary },
                  ]}
                />
                <Text
                  style={[
                    styles.natureChipText,
                    transaction.expenseNature === 'faltu'
                      ? styles.natureChipTextFaltu
                      : styles.natureChipTextAcche,
                  ]}
                >
                  {transaction.expenseNature === 'faltu' ? 'Faltu Kharch' : 'Acche Kharch'}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Category</Text>
            <View style={styles.detailValueContainer}>
              <Text style={styles.detailValue}>{category?.name || 'Uncategorized'}</Text>
            </View>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Date</Text>
            <View style={styles.detailValueContainer}>
              <Text style={styles.detailValue}>{formattedDate}</Text>
            </View>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Paid With</Text>
            <View style={styles.detailValueContainer}>
              <Text style={styles.detailValue}>{card?.bankName || 'Unknown Card'} •••• {card?.lastFourDigits}</Text>
            </View>
          </View>

          {transaction.notes ? (
            <View style={styles.notesContainer}>
              <Text style={styles.detailLabel}>Notes</Text>
              <Text style={styles.notesText}>{transaction.notes}</Text>
            </View>
          ) : null}

          {transaction.receiptUri ? (
            <View style={styles.receiptSection}>
              <Text style={styles.detailLabel}>Receipt</Text>
              <View style={styles.receiptImageContainer}>
                <Image source={{ uri: transaction.receiptUri }} style={styles.receiptImage} />
              </View>
            </View>
          ) : null}

        </Animated.View>

        <Animated.View entering={FadeInDown.delay(300).duration(500)} style={styles.actionsContainer}>
          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => router.push(`/transactions/edit/${transaction.id}`)}
          >
            <View style={styles.actionIconContainer}>
              <Text style={styles.actionIcon}>✏️</Text>
            </View>
            <Text style={styles.actionTitle}>Edit Expense</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.actionButton, styles.actionButtonDanger]}
            onPress={handleDelete}
            disabled={isDeleting}
          >
            <View style={[styles.actionIconContainer, styles.actionIconContainerDanger]}>
              <Text style={styles.actionIcon}>🗑️</Text>
            </View>
            <Text style={[styles.actionTitle, styles.actionTitleDanger]}>Delete Expense</Text>
          </TouchableOpacity>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.spacing['2xl'],
    backgroundColor: theme.colors.background,
  },
  errorText: {
    fontSize: theme.typography.sizes.lg,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.xl,
  },
  backButton: {
    paddingHorizontal: theme.spacing.xl,
    paddingVertical: theme.spacing.md,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radii.full,
  },
  backButtonText: {
    color: '#FFFFFF',
    fontWeight: theme.typography.weights.semibold as '600',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40 + insets.bottom,
  },
  header: {
    alignItems: 'center',
    paddingVertical: theme.spacing['3xl'],
    backgroundColor: theme.colors.glass,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    ...theme.shadows.sm,
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: theme.radii.xl,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.lg,
    backgroundColor: theme.colors.glassStrong,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
  },
  icon: {
    fontSize: 40,
  },
  particular: {
    fontSize: theme.typography.sizes.xl,
    fontFamily: theme.fonts.medium,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.xs,
  },
  amount: {
    fontSize: 32,
    fontWeight: theme.typography.weights.bold as '700',
    color: theme.colors.text,
  },
  detailsContainer: {
    padding: theme.spacing['2xl'],
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: theme.spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  detailLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  detailLabel: {
    fontSize: theme.typography.sizes.sm,
    color: theme.colors.textSecondary,
    fontFamily: theme.fonts.medium,
  },
  detailValueContainer: {
    flex: 1,
    alignItems: 'flex-end',
    marginLeft: theme.spacing.lg,
  },
  detailValue: {
    fontSize: theme.typography.sizes.md,
    fontWeight: theme.typography.weights.medium as '500',
    color: theme.colors.text,
    textAlign: 'right',
  },
  natureChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: theme.radii.full,
    borderWidth: 1,
    gap: 4,
  },
  natureChipAcche: {
    backgroundColor: theme.isDark ? theme.colors.positiveSoft : theme.colors.positiveSoft,
    borderColor: theme.colors.secondary,
  },
  natureChipFaltu: {
    backgroundColor: theme.colors.dangerSoft,
    borderColor: theme.colors.danger,
  },
  natureChipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  natureChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  natureChipTextAcche: {
    color: theme.colors.secondary,
  },
  natureChipTextFaltu: {
    color: theme.colors.danger,
  },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radii.full,
  },
  categoryBadgeIcon: {
    fontSize: 14,
    marginRight: 4,
  },
  categoryBadgeText: {
    fontSize: theme.typography.sizes.sm,
    fontWeight: theme.typography.weights.medium as '500',
  },
  notesContainer: {
    paddingHorizontal: theme.spacing['2xl'],
    paddingBottom: theme.spacing.md,
  },
  sectionTitle: {
    fontSize: theme.typography.sizes.sm,
    fontWeight: theme.typography.weights.semibold as '600',
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  notesBox: {
    backgroundColor: theme.colors.glass,
    padding: theme.spacing.lg,
    borderRadius: theme.radii.xl,
    ...theme.shadows.sm,
  },
  notesText: {
    fontSize: theme.typography.sizes.md,
    color: theme.colors.text,
    lineHeight: 22,
  },
  receiptSection: {
    paddingHorizontal: theme.spacing['2xl'],
    paddingBottom: theme.spacing.md,
  },
  receiptHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.sm,
  },
  receiptHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  receiptImageContainer: {
    width: width - (theme.spacing['2xl'] * 2),
    height: (width - (theme.spacing['2xl'] * 2)) * 1.2,
    borderRadius: theme.radii.xl,
    overflow: 'hidden',
    backgroundColor: theme.colors.border,
  },
  receiptImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  actionsContainer: {
    paddingHorizontal: theme.spacing['2xl'],
    paddingBottom: Math.max(insets.bottom, theme.spacing['2xl']),
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    padding: theme.spacing.lg,
    borderRadius: theme.radii.xl,
    marginBottom: theme.spacing.md,
    ...theme.shadows.sm,
  },
  actionButtonDanger: {
    marginTop: theme.spacing.md,
  },
  actionIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.colors.primary + '15',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: theme.spacing.md,
  },
  actionIconContainerDanger: {
    backgroundColor: theme.colors.danger + '15',
  },
  actionIcon: {
    fontSize: 20,
  },
  actionTitle: {
    fontSize: theme.typography.sizes.md,
    fontWeight: theme.typography.weights.medium as '500',
    color: theme.colors.text,
  },
  actionTitleDanger: {
    color: theme.colors.danger,
  },
});
