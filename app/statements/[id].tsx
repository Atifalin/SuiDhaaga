import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Dimensions,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';

import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useStatementsStore } from '@/src/store/statements';
import { useCardsStore } from '@/src/store/cards';
import { useCategoriesStore } from '@/src/store/categories';
import { useSettingsStore } from '@/src/store/settings';
import { BillingStatement, Card, Transaction, PaymentStatus } from '@/src/types';
import { PaymentDialog } from '@/src/components/statements/PaymentDialog';
import { getDatabase } from '@/src/database/database';
import { getStatementById } from '@/src/database/queries/statements';
import { getTransactionsForCardIdsAndDateRange } from '@/src/database/queries/transactions';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface DueBadgeInfo {
  text: string;
  backgroundColor: string;
  textColor: string;
}

const getDueDateBadgeInfo = (
  dueDateStr: string,
  paymentStatus: PaymentStatus,
  theme: AppTheme
): DueBadgeInfo => {
  if (paymentStatus === 'paid') {
    return {
      text: 'Paid in Full ✓',
      backgroundColor: theme.isDark ? theme.colors.positiveSoft : theme.colors.positiveSoft,
      textColor: theme.colors.secondary,
    };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const parts = dueDateStr.split('T')[0].split('-');
  let due = new Date();
  if (parts.length === 3) {
    due = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  } else {
    due = new Date(dueDateStr);
  }
  due.setHours(0, 0, 0, 0);

  const diffMs = due.getTime() - today.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    const daysOverdue = Math.abs(diffDays);
    return {
      text: `Overdue by ${daysOverdue} ${daysOverdue === 1 ? 'day' : 'days'}`,
      backgroundColor: theme.isDark ? theme.colors.dangerSoft : theme.colors.dangerSoft,
      textColor: theme.colors.danger,
    };
  }

  if (diffDays === 0) {
    return {
      text: 'Due Today',
      backgroundColor: theme.isDark ? theme.colors.warningSoft : theme.colors.warningSoft,
      textColor: theme.colors.warning,
    };
  }

  if (diffDays === 1) {
    return {
      text: 'Due Tomorrow',
      backgroundColor: theme.isDark ? theme.colors.warningSoft : theme.colors.warningSoft,
      textColor: theme.colors.warning,
    };
  }

  return {
    text: `Due in ${diffDays} days`,
    backgroundColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
    textColor: theme.colors.primary,
  };
};

const formatDateDisplay = (dateString?: string): string => {
  if (!dateString) return '';
  try {
    const parts = dateString.split('T')[0].split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const date = new Date(year, month, day);
      if (!isNaN(date.getTime())) {
        return date.toLocaleDateString(undefined, {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
      }
    }
    return dateString;
  } catch {
    return dateString;
  }
};

const formatShortDate = (dateString: string): string => {
  try {
    const parts = dateString.split('T')[0].split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const date = new Date(year, month, day);
      return date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      });
    }
    return dateString;
  } catch {
    return dateString;
  }
};

interface CardBreakdownItem {
  card: Card;
  isMainCard: boolean;
  totalSpent: number;
  txCount: number;
  percentage: number;
}

export default function StatementDetailScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme);
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const { statements, loadStatements } = useStatementsStore();
  const { cards, loadCards } = useCardsStore();
  const { getCategory, loadCategories } = useCategoriesStore();
  const { settings } = useSettingsStore();

  const [statement, setStatement] = useState<BillingStatement | null>(null);
  const [periodTransactions, setPeriodTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isPaymentModalVisible, setIsPaymentModalVisible] = useState<boolean>(false);

  const currency = settings.currency || '₹';

  // Load statement details and transactions
  const fetchData = useCallback(async () => {
    if (!id) return;
    try {
      const db = await getDatabase();
      let currentStatement = statements.find((s) => s.id === id);

      if (!currentStatement) {
        currentStatement = (await getStatementById(db, id)) || undefined;
      }

      setStatement(currentStatement || null);

      if (currentStatement) {
        // Find primary card and all add-on cards billed with this card
        const primaryCard = cards.find((c) => c.id === currentStatement!.cardId);
        const cardIds: string[] = [currentStatement.cardId];

        if (primaryCard) {
          const addonCards = cards.filter(
            (c) => !c.isPrimary && !c.billedSeparately && c.parentCardId === primaryCard.id
          );
          for (const addon of addonCards) {
            cardIds.push(addon.id);
          }
        }

        const txs = await getTransactionsForCardIdsAndDateRange(
          db,
          cardIds,
          currentStatement.periodStart,
          currentStatement.periodEnd
        );
        setPeriodTransactions(txs);
      }
    } catch (error) {
      console.error('Failed to load statement details:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [id, statements, cards]);

  useEffect(() => {
    loadCards();
    loadCategories();
    fetchData();
  }, [fetchData, loadCards, loadCategories]);

  const onRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await loadStatements();
    await loadCards();
    await fetchData();
  }, [loadStatements, loadCards, fetchData]);

  const primaryCard = useMemo(() => {
    if (!statement) return null;
    return cards.find((c) => c.id === statement.cardId) || null;
  }, [statement, cards]);

  // Card breakdown calculation
  const cardBreakdown = useMemo<CardBreakdownItem[]>(() => {
    if (!statement || !primaryCard) return [];

    const relevantCards: Card[] = [primaryCard];
    const addonCards = cards.filter(
      (c) => !c.isPrimary && !c.billedSeparately && c.parentCardId === primaryCard.id
    );
    relevantCards.push(...addonCards);

    const statementTotal = statement.statementAmount > 0 ? statement.statementAmount : 1;

    return relevantCards
      .map((card) => {
        const isMain = card.id === primaryCard.id;
        const cardTxs = periodTransactions.filter((t) => t.cardId === card.id);
        const totalSpent = cardTxs.reduce((sum, t) => sum + t.amount, 0);
        const txCount = cardTxs.length;
        const percentage = Math.min(100, (totalSpent / statementTotal) * 100);

        return {
          card,
          isMainCard: isMain,
          totalSpent,
          txCount,
          percentage,
        };
      })
      .filter((item) => item.txCount > 0 || item.isMainCard);
  }, [statement, primaryCard, cards, periodTransactions]);

  if (isLoading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text style={styles.loadingText}>Loading statement...</Text>
      </View>
    );
  }

  if (!statement) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorEmoji}>📑</Text>
        <Text style={styles.errorText}>Statement not found</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const badgeInfo = getDueDateBadgeInfo(statement.dueDate, statement.paymentStatus, theme);
  const isPaid = statement.paymentStatus === 'paid';
  const isPartial = statement.paymentStatus === 'partial';
  const remaining = Math.max(0, statement.statementAmount - statement.amountPaid);

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          headerShown: false,
        }}
      />

      {/* Top Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, theme.spacing.lg) }]}>
        <TouchableOpacity
          style={styles.headerBackBtn}
          onPress={() => router.back()}
          hitSlop={{ top: 12, right: 12, bottom: 12, left: 12 }}
        >
          <Text style={styles.headerBackIcon}>←</Text>
        </TouchableOpacity>

        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {primaryCard ? `${primaryCard.bankName} ${primaryCard.cardName}` : 'Statement Details'}
          </Text>
          <Text style={styles.headerSubtitle}>
            •••• {primaryCard?.lastFourDigits || '••••'} • Billing Statement
          </Text>
        </View>

        <TouchableOpacity
          style={styles.headerActionBtn}
          onPress={() => setIsPaymentModalVisible(true)}
        >
          <Text style={styles.headerActionBtnText}>{isPaid ? 'Edit' : 'Pay'}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 40, theme.spacing['3xl']) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            tintColor={theme.colors.primary}
            colors={[theme.colors.primary]}
          />
        }
      >
        {/* Statement Summary Banner */}
        <Animated.View entering={FadeInDown.delay(100).duration(450)} style={styles.bannerWrapper}>
          <View style={styles.statementBanner}>
            {primaryCard && (
              <LinearGradient
                colors={[primaryCard.appearance?.gradientStart, primaryCard.appearance?.gradientEnd]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.bannerGradientHeader}
              >
                <View style={styles.bannerHeaderContent}>
                  <View>
                    <Text style={styles.bannerBankName}>{primaryCard.bankName}</Text>
                    <Text style={styles.bannerCardName}>{primaryCard.cardName}</Text>
                  </View>
                  <View
                    style={[
                      styles.bannerStatusBadge,
                      { backgroundColor: badgeInfo.backgroundColor },
                    ]}
                  >
                    <Text style={[styles.bannerStatusBadgeText, { color: badgeInfo.textColor }]}>
                      {badgeInfo.text}
                    </Text>
                  </View>
                </View>
              </LinearGradient>
            )}

            <View style={styles.bannerBody}>
              {/* Total Amount & Min Due */}
              <View style={styles.bannerMainRow}>
                <View style={styles.bannerAmountCol}>
                  <Text style={styles.bannerAmountLabel}>Statement Total</Text>
                  <Text style={styles.bannerAmountValue}>
                    {currency}
                    {statement.statementAmount.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </Text>
                </View>

                <View style={[styles.bannerAmountCol, styles.bannerAmountColRight]}>
                  <Text style={styles.bannerAmountLabel}>Minimum Due</Text>
                  <Text style={styles.bannerMinDueValue}>
                    {currency}
                    {statement.minimumDue.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </Text>
                </View>
              </View>

              {/* Partial or Paid Info Strip */}
              {isPaid ? (
                <View style={styles.paidStrip}>
                  <Text style={styles.paidStripText}>
                    ✓ Paid {currency}{statement.amountPaid.toLocaleString(undefined, { minimumFractionDigits: 2 })} on {formatDateDisplay(statement.paidDate || statement.updatedAt)}
                  </Text>
                </View>
              ) : isPartial ? (
                <View style={styles.partialStrip}>
                  <Text style={styles.partialStripText}>
                    Paid: {currency}{statement.amountPaid.toLocaleString(undefined, { minimumFractionDigits: 2 })} • Remaining: {currency}{remaining.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </Text>
                </View>
              ) : null}

              {/* Meta Grid: Period, Billing Date, Due Date */}
              <View style={styles.bannerMetaGrid}>
                <View style={styles.metaGridItem}>
                  <Text style={styles.metaGridLabel}>Billing Period</Text>
                  <Text style={styles.metaGridValue}>
                    {formatDateDisplay(statement.periodStart)} – {formatDateDisplay(statement.periodEnd)}
                  </Text>
                </View>

                <View style={styles.metaGridItem}>
                  <Text style={styles.metaGridLabel}>Statement Date</Text>
                  <Text style={styles.metaGridValue}>
                    {formatDateDisplay(statement.statementDate)}
                  </Text>
                </View>

                <View style={styles.metaGridItem}>
                  <Text style={styles.metaGridLabel}>Payment Due Date</Text>
                  <Text style={[styles.metaGridValue, styles.metaGridDueDate]}>
                    {formatDateDisplay(statement.dueDate)}
                  </Text>
                </View>
              </View>

              {/* Action Button */}
              <TouchableOpacity
                style={[styles.recordPaymentButton, isPaid && styles.recordPaymentButtonPaid]}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setIsPaymentModalVisible(true);
                }}
                activeOpacity={0.85}
              >
                <Text style={[styles.recordPaymentButtonText, isPaid && styles.recordPaymentButtonPaidText]}>
                  {isPaid ? '✏️ Edit Payment Record' : '💳 Record Bill Payment'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Animated.View>

        {/* Per-Card Breakdown Section */}
        {cardBreakdown.length > 0 && (
          <Animated.View entering={FadeInDown.delay(180).duration(450)} style={styles.sectionContainer}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Per-Card Breakdown</Text>
              <Text style={styles.sectionSubtitle}>
                {cardBreakdown.length} {cardBreakdown.length === 1 ? 'card' : 'cards'} in this bill
              </Text>
            </View>

            <View style={styles.breakdownCardList}>
              {cardBreakdown.map((item) => (
                <View key={item.card.id} style={styles.breakdownItemCard}>
                  <View style={styles.breakdownHeaderRow}>
                    <View style={styles.breakdownCardInfo}>
                      <LinearGradient
                        colors={[item.card.appearance?.gradientStart, item.card.appearance?.gradientEnd]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.breakdownMiniThumb}
                      />
                      <View>
                        <Text style={styles.breakdownCardName}>
                          {item.isMainCard ? '↳ Main Card' : '↳ Add-on'} ({item.card.cardName})
                        </Text>
                        <Text style={styles.breakdownCardDigits}>
                          •••• {item.card.lastFourDigits} • {item.txCount} {item.txCount === 1 ? 'transaction' : 'transactions'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.breakdownAmountCol}>
                      <Text style={styles.breakdownAmount}>
                        {currency}
                        {item.totalSpent.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </Text>
                      <Text style={styles.breakdownPercent}>
                        {item.percentage.toFixed(0)}% of bill
                      </Text>
                    </View>
                  </View>

                  {/* Progress bar visual */}
                  <View style={styles.progressBarTrack}>
                    <View
                      style={[
                        styles.progressBarFill,
                        {
                          width: `${Math.max(item.percentage, 4)}%`,
                          backgroundColor: item.card.appearance?.gradientStart,
                        },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>
          </Animated.View>
        )}

        {/* Transactions List Section */}
        <Animated.View entering={FadeInDown.delay(260).duration(450)} style={styles.sectionContainer}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Transactions In This Period</Text>
            <Text style={styles.sectionSubtitle}>
              {periodTransactions.length} {periodTransactions.length === 1 ? 'item' : 'items'}
            </Text>
          </View>

          {periodTransactions.length === 0 ? (
            <View style={styles.emptyTransactionsCard}>
              <Text style={styles.emptyTxEmoji}>🏷️</Text>
              <Text style={styles.emptyTxText}>No transactions recorded during this cycle period.</Text>
            </View>
          ) : (
            <View style={styles.transactionsList}>
              {periodTransactions.map((tx, idx) => {
                const category = getCategory(tx.categoryId);
                const txCard = cards.find((c) => c.id === tx.cardId);
                const isAddon = txCard && !txCard.isPrimary;
                const icon = category?.icon || '📦';
                const catColor = category?.color || theme.colors.primary;

                return (
                  <TouchableOpacity
                    key={tx.id}
                    style={[
                      styles.transactionItem,
                      idx === periodTransactions.length - 1 && styles.transactionItemLast,
                    ]}
                    onPress={() => router.push(`/transactions/${tx.id}`)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.txIconContainer, { backgroundColor: catColor + '18' }]}>
                      <Text style={styles.txIcon}>{icon}</Text>
                    </View>

                    <View style={styles.txDetailsCol}>
                      <Text style={styles.txParticular} numberOfLines={1}>
                        {tx.particular}
                      </Text>
                      <View style={styles.txMetaRow}>
                        <Text style={styles.txMetaText}>
                          {category?.name || 'Uncategorized'} • {formatShortDate(tx.transactionDate)}
                        </Text>
                        {txCard && (
                          <View
                            style={[
                              styles.txCardPill,
                              isAddon && styles.txCardPillAddon,
                            ]}
                          >
                            <Text
                              style={[
                                styles.txCardPillText,
                                isAddon && styles.txCardPillAddonText,
                              ]}
                              numberOfLines={1}
                            >
                              {isAddon ? `Add-on: ${txCard.cardName}` : txCard.cardName}
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>

                    <View style={styles.txAmountCol}>
                      <Text style={styles.txAmount}>
                        {currency}
                        {tx.amount.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </Text>
                      {tx.receiptUri ? (
                        <Text style={styles.txReceiptIcon}>📎</Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </Animated.View>
      </ScrollView>

      {/* Payment Recording Dialog */}
      <PaymentDialog
        visible={isPaymentModalVisible}
        statement={statement}
        card={primaryCard}
        onClose={() => setIsPaymentModalVisible(false)}
        onSuccess={() => {
          loadStatements();
          fetchData();
        }}
      />
    </View>
  );
}

const getStyles = (theme: AppTheme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    centerContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: theme.spacing['2xl'],
      backgroundColor: theme.colors.background,
    },
    loadingText: {
      marginTop: theme.spacing.md,
      fontSize: theme.typography.sizes.sm,
      color: theme.colors.textSecondary,
    },
    errorEmoji: {
      fontSize: 48,
      marginBottom: theme.spacing.md,
    },
    errorText: {
      fontSize: theme.typography.sizes.lg,
      fontWeight: theme.typography.weights.semibold as '600',
      color: theme.colors.text,
      marginBottom: theme.spacing.xl,
    },
    backBtn: {
      paddingHorizontal: theme.spacing.xl,
      paddingVertical: theme.spacing.md,
      backgroundColor: theme.colors.primary,
      borderRadius: theme.radii.full,
    },
    backBtnText: {
      color: '#FFFFFF',
      fontWeight: '600',
      fontSize: theme.typography.sizes.sm,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: theme.spacing['2xl'],
      paddingBottom: theme.spacing.md,
      backgroundColor: theme.colors.glass,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
      ...theme.shadows.sm,
    },
    headerBackBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: theme.colors.background,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    headerBackIcon: {
      fontSize: 20,
      color: theme.colors.text,
      fontWeight: '600',
    },
    headerTitleContainer: {
      flex: 1,
      marginHorizontal: theme.spacing.md,
    },
    headerTitle: {
      fontSize: theme.typography.sizes.md,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.text,
    },
    headerSubtitle: {
      fontSize: 11,
      color: theme.colors.textSecondary,
      marginTop: 1,
    },
    headerActionBtn: {
      backgroundColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
      borderRadius: theme.radii.full,
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: 7,
      borderWidth: 1,
      borderColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
    },
    headerActionBtnText: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: theme.typography.weights.semibold as '600',
      color: theme.colors.primary,
    },
    scrollView: {
      flex: 1,
    },
    scrollContent: {
      paddingTop: theme.spacing.lg,
    },
    bannerWrapper: {
      paddingHorizontal: theme.spacing['2xl'],
      marginBottom: theme.spacing.xl,
    },
    statementBanner: {
      backgroundColor: theme.colors.glass,
      borderRadius: theme.radii['2xl'],
      borderWidth: 1,
      borderColor: theme.colors.border,
      overflow: 'hidden',
      ...theme.shadows.md,
    },
    bannerGradientHeader: {
      paddingHorizontal: theme.spacing.xl,
      paddingVertical: theme.spacing.lg,
    },
    bannerHeaderContent: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    bannerBankName: {
      fontSize: 11,
      fontWeight: '700',
      color: 'rgba(255, 255, 255, 0.8)',
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    bannerCardName: {
      fontSize: theme.typography.sizes.md,
      fontWeight: theme.typography.weights.bold as '700',
      color: '#FFFFFF',
      marginTop: 1,
    },
    bannerStatusBadge: {
      borderRadius: theme.radii.full,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: 4,
    },
    bannerStatusBadgeText: {
      fontSize: 11,
      fontWeight: '700',
    },
    bannerBody: {
      padding: theme.spacing.xl,
    },
    bannerMainRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: theme.spacing.lg,
    },
    bannerAmountCol: {
      flex: 1,
    },
    bannerAmountColRight: {
      alignItems: 'flex-end',
    },
    bannerAmountLabel: {
      fontSize: 10,
      fontWeight: '600',
      color: theme.colors.textTertiary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginBottom: 3,
    },
    bannerAmountValue: {
      fontSize: 26,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.text,
    },
    bannerMinDueValue: {
      fontSize: theme.typography.sizes.lg,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.warning,
    },
    paidStrip: {
      backgroundColor: theme.isDark ? theme.colors.positiveSoft : theme.colors.positiveSoft,
      borderRadius: theme.radii.md,
      paddingVertical: 8,
      paddingHorizontal: theme.spacing.md,
      marginBottom: theme.spacing.lg,
    },
    paidStripText: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: '600',
      color: theme.colors.secondary,
    },
    partialStrip: {
      backgroundColor: theme.colors.warningSoft,
      borderRadius: theme.radii.md,
      paddingVertical: 8,
      paddingHorizontal: theme.spacing.md,
      marginBottom: theme.spacing.lg,
    },
    partialStripText: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: '600',
      color: theme.colors.warning,
    },
    bannerMetaGrid: {
      backgroundColor: theme.colors.background,
      borderRadius: theme.radii.lg,
      padding: theme.spacing.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      gap: theme.spacing.md,
      marginBottom: theme.spacing.xl,
    },
    metaGridItem: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    metaGridLabel: {
      fontSize: theme.typography.sizes.xs,
      color: theme.colors.textSecondary,
    },
    metaGridValue: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: theme.typography.weights.medium as '500',
      color: theme.colors.text,
    },
    metaGridDueDate: {
      color: theme.colors.primary,
      fontWeight: theme.typography.weights.bold as '700',
    },
    recordPaymentButton: {
      backgroundColor: theme.colors.primary,
      borderRadius: theme.radii.xl,
      paddingVertical: theme.spacing.lg,
      alignItems: 'center',
      justifyContent: 'center',
      ...theme.shadows.sm,
    },
    recordPaymentButtonPaid: {
      backgroundColor: theme.colors.background,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    recordPaymentButtonText: {
      color: '#FFFFFF',
      fontSize: theme.typography.sizes.sm,
      fontWeight: theme.typography.weights.semibold as '600',
    },
    recordPaymentButtonPaidText: {
      color: theme.colors.textSecondary,
    },
    sectionContainer: {
      paddingHorizontal: theme.spacing['2xl'],
      marginBottom: theme.spacing.xl,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      marginBottom: theme.spacing.md,
    },
    sectionTitle: {
      fontSize: theme.typography.sizes.md,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.text,
    },
    sectionSubtitle: {
      fontSize: theme.typography.sizes.xs,
      color: theme.colors.textSecondary,
    },
    breakdownCardList: {
      gap: theme.spacing.md,
    },
    breakdownItemCard: {
      backgroundColor: theme.colors.glass,
      borderRadius: theme.radii.xl,
      padding: theme.spacing.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      ...theme.shadows.sm,
    },
    breakdownHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: theme.spacing.md,
    },
    breakdownCardInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      marginRight: theme.spacing.md,
    },
    breakdownMiniThumb: {
      width: 32,
      height: 22,
      borderRadius: 4,
      marginRight: theme.spacing.md,
    },
    breakdownCardName: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.text,
    },
    breakdownCardDigits: {
      fontSize: 11,
      color: theme.colors.textTertiary,
      marginTop: 2,
    },
    breakdownAmountCol: {
      alignItems: 'flex-end',
    },
    breakdownAmount: {
      fontSize: theme.typography.sizes.md,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.text,
    },
    breakdownPercent: {
      fontSize: 10,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    progressBarTrack: {
      height: 6,
      backgroundColor: theme.colors.background,
      borderRadius: 3,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    progressBarFill: {
      height: '100%',
      borderRadius: 3,
    },
    emptyTransactionsCard: {
      backgroundColor: theme.colors.glass,
      borderRadius: theme.radii.xl,
      padding: theme.spacing['2xl'],
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    emptyTxEmoji: {
      fontSize: 32,
      marginBottom: theme.spacing.sm,
    },
    emptyTxText: {
      fontSize: theme.typography.sizes.xs,
      color: theme.colors.textSecondary,
      textAlign: 'center',
    },
    transactionsList: {
      backgroundColor: theme.colors.glass,
      borderRadius: theme.radii.xl,
      borderWidth: 1,
      borderColor: theme.colors.border,
      overflow: 'hidden',
      ...theme.shadows.sm,
    },
    transactionItem: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
    },
    transactionItemLast: {
      borderBottomWidth: 0,
    },
    txIconContainer: {
      width: 42,
      height: 42,
      borderRadius: 21,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: theme.spacing.md,
    },
    txIcon: {
      fontSize: 20,
    },
    txDetailsCol: {
      flex: 1,
      marginRight: theme.spacing.md,
    },
    txParticular: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: theme.typography.weights.semibold as '600',
      color: theme.colors.text,
      marginBottom: 3,
    },
    txMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    txMetaText: {
      fontSize: 11,
      color: theme.colors.textSecondary,
    },
    txCardPill: {
      backgroundColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
      borderRadius: theme.radii.sm,
      paddingHorizontal: 5,
      paddingVertical: 1,
    },
    txCardPillAddon: {
      backgroundColor: theme.isDark ? theme.colors.warningSoft : theme.colors.warningSoft,
    },
    txCardPillText: {
      fontSize: 9,
      fontWeight: '600',
      color: theme.colors.primary,
    },
    txCardPillAddonText: {
      color: theme.colors.warning,
    },
    txAmountCol: {
      alignItems: 'flex-end',
      justifyContent: 'center',
    },
    txAmount: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.text,
    },
    txReceiptIcon: {
      fontSize: 11,
      marginTop: 2,
    },
  });
