import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';

import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useStatementsStore } from '@/src/store/statements';
import { useCardsStore } from '@/src/store/cards';
import { useSettingsStore } from '@/src/store/settings';
import { BillingStatement, Card, PaymentStatus } from '@/src/types';
import { PaymentDialog } from '@/src/components/statements/PaymentDialog';
import { getDatabase } from '@/src/database/database';
import { getAllTransactionsNonDeleted } from '@/src/database/queries/transactions';

type StatusFilterOption = 'all' | 'unpaid' | 'paid';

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
      text: 'Paid ✓',
      backgroundColor: theme.isDark ? 'rgba(16, 185, 129, 0.2)' : '#D1FAE5',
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
      backgroundColor: theme.isDark ? 'rgba(239, 68, 68, 0.2)' : '#FEE2E2',
      textColor: theme.colors.danger,
    };
  }

  if (diffDays === 0) {
    return {
      text: 'Due Today',
      backgroundColor: theme.isDark ? 'rgba(245, 158, 11, 0.2)' : '#FEF3C7',
      textColor: theme.colors.warning,
    };
  }

  if (diffDays === 1) {
    return {
      text: 'Due Tomorrow',
      backgroundColor: theme.isDark ? 'rgba(245, 158, 11, 0.2)' : '#FEF3C7',
      textColor: theme.colors.warning,
    };
  }

  return {
    text: `Due in ${diffDays} days`,
    backgroundColor: theme.isDark ? 'rgba(99, 102, 241, 0.15)' : '#EEF2FF',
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

export default function StatementsListScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme);
  const router = useRouter();

  const { statements, isLoading, loadStatements, checkAndGenerateAllStatements, cleanupStatements } = useStatementsStore();
  const { cards, loadCards } = useCardsStore();
  const { settings } = useSettingsStore();

  const [selectedCardId, setSelectedCardId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilterOption>('all');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);

  const [paymentModalStatement, setPaymentModalStatement] = useState<BillingStatement | null>(null);
  const [isPaymentModalVisible, setIsPaymentModalVisible] = useState<boolean>(false);

  const currency = settings.currency || '₹';

  useEffect(() => {
    loadStatements();
    loadCards();
    cleanupStatements();
  }, [loadStatements, loadCards, cleanupStatements]);

  // Primary cards (or cards billed separately) eligible for statements
  const statementEligibleCards = useMemo(() => {
    return cards.filter((c) => c.isPrimary || c.billedSeparately);
  }, [cards]);

  // Handle generating missing statements
  const handleGenerateStatements = useCallback(async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setIsGenerating(true);
    try {
      const db = await getDatabase();
      const allTx = await getAllTransactionsNonDeleted(db);
      await checkAndGenerateAllStatements(cards, allTx);
      await cleanupStatements();
      await loadStatements();
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Statements Updated', 'All statement periods have been checked and updated.');
    } catch (error) {
      console.error('Failed to generate statements:', error);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Error', 'Failed to generate missing statements.');
    } finally {
      setIsGenerating(false);
    }
  }, [cards, checkAndGenerateAllStatements, cleanupStatements, loadStatements]);

  const onRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await loadCards();
      const db = await getDatabase();
      const allTx = await getAllTransactionsNonDeleted(db);
      await checkAndGenerateAllStatements(cards, allTx);
      await cleanupStatements();
      await loadStatements();
    } catch (err) {
      console.error('Refresh error:', err);
    } finally {
      setIsRefreshing(false);
    }
  }, [cards, checkAndGenerateAllStatements, cleanupStatements, loadCards, loadStatements]);

  // Filter statements
  const filteredStatements = useMemo(() => {
    return statements
      .filter((s) => {
        // Card filter
        if (selectedCardId !== 'all' && s.cardId !== selectedCardId) {
          return false;
        }
        // Status filter
        if (statusFilter === 'unpaid') {
          return s.paymentStatus === 'unpaid' || s.paymentStatus === 'partial';
        }
        if (statusFilter === 'paid') {
          return s.paymentStatus === 'paid';
        }
        return true;
      })
      .sort((a, b) => {
        // Sort reverse chronological by statementDate or dueDate
        const timeA = new Date(a.statementDate || a.dueDate).getTime();
        const timeB = new Date(b.statementDate || b.dueDate).getTime();
        return timeB - timeA;
      });
  }, [statements, selectedCardId, statusFilter]);

  // Counts for status pills
  const statusCounts = useMemo(() => {
    let unpaid = 0;
    let paid = 0;
    for (const s of statements) {
      if (selectedCardId === 'all' || s.cardId === selectedCardId) {
        if (s.paymentStatus === 'paid') {
          paid++;
        } else {
          unpaid++;
        }
      }
    }
    return {
      all: unpaid + paid,
      unpaid,
      paid,
    };
  }, [statements, selectedCardId]);

  const handleOpenPayment = (statement: BillingStatement) => {
    setPaymentModalStatement(statement);
    setIsPaymentModalVisible(true);
  };

  const handleClosePayment = () => {
    setIsPaymentModalVisible(false);
    setPaymentModalStatement(null);
  };

  const selectedCardForModal = useMemo(() => {
    if (!paymentModalStatement) return null;
    return cards.find((c) => c.id === paymentModalStatement.cardId) || null;
  }, [paymentModalStatement, cards]);

  const getAddonSubtitle = (cardId: string): string | null => {
    const primary = cards.find((c) => c.id === cardId);
    if (!primary) return null;

    const addons = cards.filter(
      (c) => !c.isPrimary && !c.billedSeparately && c.parentCardId === primary.id
    );

    if (addons.length === 0) return null;
    if (addons.length === 1) return `Includes: ${addons[0].cardName} (Add-on)`;
    return `Includes ${addons.length} Add-on cards`;
  };

  return (
    <View style={styles.container}>
      <Stack.Screen
        options={{
          headerShown: false,
        }}
      />

      {/* Custom Safe Top Navigation Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, theme.spacing.lg) }]}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
            hitSlop={{ top: 12, right: 12, bottom: 12, left: 12 }}
          >
            <Text style={styles.backIcon}>←</Text>
          </TouchableOpacity>
          <View>
            <Text style={styles.headerTitle}>Statements & Bills</Text>
            <Text style={styles.headerSubtitle}>
              {statements.length} {statements.length === 1 ? 'statement' : 'statements'} recorded
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.generateHeaderBtn, isGenerating && styles.generateHeaderBtnDisabled]}
          onPress={handleGenerateStatements}
          disabled={isGenerating}
        >
          {isGenerating ? (
            <ActivityIndicator size="small" color={theme.colors.primary} />
          ) : (
            <>
              <Text style={styles.generateHeaderIcon}>⚡️</Text>
              <Text style={styles.generateHeaderText}>Generate</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Horizontally Scrollable Card Filter */}
      {statementEligibleCards.length > 1 && (
        <View style={styles.cardFilterSection}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.cardFilterScrollContent}
          >
            <TouchableOpacity
              style={[
                styles.cardFilterPill,
                selectedCardId === 'all' && styles.cardFilterPillActive,
              ]}
              onPress={() => {
                Haptics.selectionAsync();
                setSelectedCardId('all');
              }}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.cardFilterPillText,
                  selectedCardId === 'all' && styles.cardFilterPillTextActive,
                ]}
              >
                All Cards
              </Text>
            </TouchableOpacity>

            {statementEligibleCards.map((card) => {
              const isSelected = selectedCardId === card.id;
              return (
                <TouchableOpacity
                  key={card.id}
                  style={[
                    styles.cardFilterPill,
                    isSelected && styles.cardFilterPillActive,
                  ]}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setSelectedCardId(card.id);
                  }}
                  activeOpacity={0.8}
                >
                  <LinearGradient
                    colors={[card.appearance?.gradientStart, card.appearance?.gradientEnd]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.cardFilterColorDot}
                  />
                  <Text
                    style={[
                      styles.cardFilterPillText,
                      isSelected && styles.cardFilterPillTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {card.cardName}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* Status Filter Pills */}
      <View style={styles.statusFilterRow}>
        {(
          [
            { key: 'all', label: 'All', count: statusCounts.all },
            { key: 'unpaid', label: 'Unpaid / Due', count: statusCounts.unpaid },
            { key: 'paid', label: 'Paid', count: statusCounts.paid },
          ] as const
        ).map((tab) => {
          const isActive = statusFilter === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.statusPill, isActive && styles.statusPillActive]}
              onPress={() => {
                Haptics.selectionAsync();
                setStatusFilter(tab.key);
              }}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.statusPillText,
                  isActive && styles.statusPillTextActive,
                ]}
              >
                {tab.label}
              </Text>
              <View
                style={[
                  styles.statusCountBadge,
                  isActive && styles.statusCountBadgeActive,
                ]}
              >
                <Text
                  style={[
                    styles.statusCountText,
                    isActive && styles.statusCountTextActive,
                  ]}
                >
                  {tab.count}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Statements List */}
      <FlatList
        data={filteredStatements}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: Math.max(insets.bottom + 32, theme.spacing['3xl']) },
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
        renderItem={({ item, index }) => {
          const card = cards.find((c) => c.id === item.cardId);
          const addonSubtitle = getAddonSubtitle(item.cardId);
          const badgeInfo = getDueDateBadgeInfo(item.dueDate, item.paymentStatus, theme);
          const isPaid = item.paymentStatus === 'paid';
          const isPartial = item.paymentStatus === 'partial';
          const remaining = Math.max(0, item.statementAmount - item.amountPaid);

          return (
            <Animated.View
              entering={FadeInDown.delay(Math.min(index * 60, 400)).duration(400)}
            >
              <TouchableOpacity
                style={styles.statementCard}
                onPress={() => router.push(`/statements/${item.id}`)}
                activeOpacity={0.88}
              >
                {/* Header Strip Gradient */}
                {card && (
                  <LinearGradient
                    colors={[card.appearance?.gradientStart, card.appearance?.gradientEnd]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.cardGradientStrip}
                  />
                )}

                <View style={styles.cardInnerContent}>
                  {/* Top Row: Card Info & Due Badge */}
                  <View style={styles.cardHeaderRow}>
                    <View style={styles.cardInfoCol}>
                      <Text style={styles.cardBankTitle} numberOfLines={1}>
                        {card ? `${card.bankName.toUpperCase()} ${card.cardName.toUpperCase()}` : 'CREDIT CARD'}
                      </Text>
                      <Text style={styles.cardDigits}>
                        •••• {card?.lastFourDigits || '••••'}
                      </Text>
                      {addonSubtitle && (
                        <View style={styles.addonTag}>
                          <Text style={styles.addonTagText} numberOfLines={1}>
                            ↳ {addonSubtitle}
                          </Text>
                        </View>
                      )}
                    </View>

                    <View
                      style={[
                        styles.statusBadge,
                        { backgroundColor: badgeInfo.backgroundColor },
                      ]}
                    >
                      <Text style={[styles.statusBadgeText, { color: badgeInfo.textColor }]}>
                        {badgeInfo.text}
                      </Text>
                    </View>
                  </View>

                  {/* Period Row */}
                  <View style={styles.periodRow}>
                    <Text style={styles.periodLabel}>Period:</Text>
                    <Text style={styles.periodText}>
                      {formatDateDisplay(item.periodStart)} – {formatDateDisplay(item.periodEnd)}
                    </Text>
                  </View>

                  {/* Amount and Due Details */}
                  <View style={styles.amountsContainer}>
                    <View style={styles.amountCol}>
                      <Text style={styles.amountMetaLabel}>Total Bill</Text>
                      <Text style={styles.amountMainValue}>
                        {currency}
                        {item.statementAmount.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </Text>
                    </View>

                    <View style={[styles.amountCol, styles.amountColRight]}>
                      <Text style={styles.amountMetaLabel}>Min Due</Text>
                      <Text style={styles.amountMinValue}>
                        {currency}
                        {item.minimumDue.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </Text>
                    </View>
                  </View>

                  {/* Payment Progress / Sub-details Banner */}
                  {isPaid ? (
                    <View style={styles.paidInfoBanner}>
                      <Text style={styles.paidInfoText}>
                        ✓ Paid {currency}{item.amountPaid.toLocaleString(undefined, { minimumFractionDigits: 2 })} on {formatDateDisplay(item.paidDate || item.updatedAt)}
                      </Text>
                    </View>
                  ) : isPartial ? (
                    <View style={styles.partialInfoBanner}>
                      <Text style={styles.partialInfoText}>
                        Paid {currency}{item.amountPaid.toLocaleString(undefined, { minimumFractionDigits: 2 })} • Remaining {currency}{remaining.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </Text>
                    </View>
                  ) : null}

                  {/* Divider */}
                  <View style={styles.cardFooterDivider} />

                  {/* Bottom Action Row */}
                  <View style={styles.cardFooterRow}>
                    <View style={styles.footerDueDateCol}>
                      <Text style={styles.footerDueDateLabel}>Due Date</Text>
                      <Text style={styles.footerDueDateValue}>
                        {formatDateDisplay(item.dueDate)}
                      </Text>
                    </View>

                    <View style={styles.footerButtonsGroup}>
                      <TouchableOpacity
                        style={[
                          styles.payActionButton,
                          isPaid && styles.payActionButtonPaid,
                        ]}
                        onPress={(e) => {
                          e.stopPropagation();
                          handleOpenPayment(item);
                        }}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={[
                            styles.payActionButtonText,
                            isPaid && styles.payActionButtonPaidText,
                          ]}
                        >
                          {isPaid ? 'Edit Payment' : 'Pay Bill'}
                        </Text>
                      </TouchableOpacity>

                      <View style={styles.viewDetailChevron}>
                        <Text style={styles.chevronIcon}>›</Text>
                      </View>
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
            </Animated.View>
          );
        }}
        ListEmptyComponent={() => (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyEmoji}>📑</Text>
            <Text style={styles.emptyTitle}>
              {statusFilter === 'unpaid'
                ? 'No pending bills!'
                : statusFilter === 'paid'
                ? 'No paid statements found'
                : 'No statements generated yet'}
            </Text>
            <Text style={styles.emptySubtitle}>
              {statusFilter === 'all'
                ? 'Generate statements automatically from your credit card expenses and billing cycles.'
                : 'Check other filter tabs or generate new statements.'}
            </Text>

            <TouchableOpacity
              style={[styles.emptyGenerateButton, isGenerating && styles.generateHeaderBtnDisabled]}
              onPress={handleGenerateStatements}
              disabled={isGenerating}
            >
              {isGenerating ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Text style={styles.emptyGenerateButtonIcon}>⚡️</Text>
                  <Text style={styles.emptyGenerateButtonText}>
                    Generate Missing Statements
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}
        ListFooterComponent={() =>
          filteredStatements.length > 0 ? (
            <View style={styles.footerSyncContainer}>
              <TouchableOpacity
                style={[styles.footerSyncBtn, isGenerating && styles.generateHeaderBtnDisabled]}
                onPress={handleGenerateStatements}
                disabled={isGenerating}
              >
                {isGenerating ? (
                  <ActivityIndicator size="small" color={theme.colors.primary} />
                ) : (
                  <>
                    <Text style={styles.footerSyncIcon}>🔄</Text>
                    <Text style={styles.footerSyncText}>
                      Check & Generate Missing Statements
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          ) : null
        }
      />

      {/* Payment Recording Dialog */}
      <PaymentDialog
        visible={isPaymentModalVisible}
        statement={paymentModalStatement}
        card={selectedCardForModal}
        onClose={handleClosePayment}
        onSuccess={() => {
          loadStatements();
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
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: theme.spacing['2xl'],
      paddingBottom: theme.spacing.md,
      backgroundColor: theme.colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
      ...theme.shadows.sm,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      flex: 1,
    },
    backButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: theme.colors.background,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    backIcon: {
      fontSize: 20,
      color: theme.colors.text,
      fontWeight: '600',
    },
    headerTitle: {
      fontSize: theme.typography.sizes.lg,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.text,
    },
    headerSubtitle: {
      fontSize: theme.typography.sizes.xs,
      color: theme.colors.textSecondary,
      marginTop: 1,
    },
    generateHeaderBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.isDark ? 'rgba(99, 102, 241, 0.15)' : '#EEF2FF',
      borderRadius: theme.radii.full,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: 7,
      gap: 4,
      borderWidth: 1,
      borderColor: theme.isDark ? 'rgba(99, 102, 241, 0.3)' : '#C7D2FE',
    },
    generateHeaderBtnDisabled: {
      opacity: 0.6,
    },
    generateHeaderIcon: {
      fontSize: 14,
    },
    generateHeaderText: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: theme.typography.weights.semibold as '600',
      color: theme.colors.primary,
    },
    cardFilterSection: {
      backgroundColor: theme.colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
      paddingVertical: theme.spacing.sm,
    },
    cardFilterScrollContent: {
      paddingHorizontal: theme.spacing['2xl'],
      gap: theme.spacing.sm,
    },
    cardFilterPill: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.colors.background,
      borderRadius: theme.radii.full,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: 6,
      borderWidth: 1,
      borderColor: theme.colors.border,
      gap: 6,
    },
    cardFilterPillActive: {
      backgroundColor: theme.colors.primary,
      borderColor: theme.colors.primary,
    },
    cardFilterColorDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
    },
    cardFilterPillText: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: theme.typography.weights.medium as '500',
      color: theme.colors.textSecondary,
    },
    cardFilterPillTextActive: {
      color: '#FFFFFF',
      fontWeight: theme.typography.weights.semibold as '600',
    },
    statusFilterRow: {
      flexDirection: 'row',
      backgroundColor: theme.colors.surface,
      paddingHorizontal: theme.spacing['2xl'],
      paddingVertical: theme.spacing.md,
      gap: theme.spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    statusPill: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.background,
      borderRadius: theme.radii.lg,
      paddingVertical: theme.spacing.sm,
      paddingHorizontal: theme.spacing.sm,
      borderWidth: 1,
      borderColor: theme.colors.border,
      gap: 6,
    },
    statusPillActive: {
      backgroundColor: theme.isDark ? 'rgba(99, 102, 241, 0.15)' : '#EEF2FF',
      borderColor: theme.colors.primary,
    },
    statusPillText: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: theme.typography.weights.medium as '500',
      color: theme.colors.textSecondary,
    },
    statusPillTextActive: {
      color: theme.colors.primary,
      fontWeight: theme.typography.weights.semibold as '600',
    },
    statusCountBadge: {
      backgroundColor: theme.colors.border,
      borderRadius: theme.radii.full,
      paddingHorizontal: 6,
      paddingVertical: 1,
      minWidth: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    statusCountBadgeActive: {
      backgroundColor: theme.colors.primary,
    },
    statusCountText: {
      fontSize: 10,
      fontWeight: '700',
      color: theme.colors.textSecondary,
    },
    statusCountTextActive: {
      color: '#FFFFFF',
    },
    listContent: {
      paddingHorizontal: theme.spacing['2xl'],
      paddingTop: theme.spacing.lg,
      gap: theme.spacing.lg,
    },
    statementCard: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radii.xl,
      borderWidth: 1,
      borderColor: theme.colors.border,
      overflow: 'hidden',
      ...theme.shadows.sm,
    },
    cardGradientStrip: {
      height: 4,
      width: '100%',
    },
    cardInnerContent: {
      padding: theme.spacing.lg,
    },
    cardHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: theme.spacing.sm,
    },
    cardInfoCol: {
      flex: 1,
      marginRight: theme.spacing.md,
    },
    cardBankTitle: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.text,
      letterSpacing: 0.3,
    },
    cardDigits: {
      fontSize: theme.typography.sizes.xs,
      color: theme.colors.textTertiary,
      marginTop: 1,
    },
    addonTag: {
      alignSelf: 'flex-start',
      backgroundColor: theme.isDark ? 'rgba(255, 255, 255, 0.06)' : '#F3F4F6',
      borderRadius: theme.radii.sm,
      paddingHorizontal: 6,
      paddingVertical: 2,
      marginTop: 4,
    },
    addonTagText: {
      fontSize: 10,
      fontWeight: '500',
      color: theme.colors.textSecondary,
    },
    statusBadge: {
      borderRadius: theme.radii.full,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: 4,
      alignSelf: 'flex-start',
    },
    statusBadgeText: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: theme.typography.weights.semibold as '600',
    },
    periodRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: theme.spacing.md,
      gap: 6,
    },
    periodLabel: {
      fontSize: theme.typography.sizes.xs,
      color: theme.colors.textTertiary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    periodText: {
      fontSize: theme.typography.sizes.xs,
      color: theme.colors.textSecondary,
      fontWeight: theme.typography.weights.medium as '500',
    },
    amountsContainer: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-end',
      backgroundColor: theme.colors.background,
      borderRadius: theme.radii.lg,
      padding: theme.spacing.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      marginBottom: theme.spacing.sm,
    },
    amountCol: {
      flex: 1,
    },
    amountColRight: {
      alignItems: 'flex-end',
    },
    amountMetaLabel: {
      fontSize: 10,
      color: theme.colors.textTertiary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginBottom: 2,
    },
    amountMainValue: {
      fontSize: theme.typography.sizes.lg,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.text,
    },
    amountMinValue: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: theme.typography.weights.semibold as '600',
      color: theme.colors.warning,
    },
    paidInfoBanner: {
      backgroundColor: theme.isDark ? 'rgba(16, 185, 129, 0.12)' : '#ECFDF5',
      borderRadius: theme.radii.sm,
      paddingVertical: 6,
      paddingHorizontal: theme.spacing.md,
      marginBottom: theme.spacing.sm,
    },
    paidInfoText: {
      fontSize: 11,
      fontWeight: '600',
      color: theme.colors.secondary,
    },
    partialInfoBanner: {
      backgroundColor: theme.isDark ? 'rgba(245, 158, 11, 0.12)' : '#FFFBEB',
      borderRadius: theme.radii.sm,
      paddingVertical: 6,
      paddingHorizontal: theme.spacing.md,
      marginBottom: theme.spacing.sm,
    },
    partialInfoText: {
      fontSize: 11,
      fontWeight: '600',
      color: theme.colors.warning,
    },
    cardFooterDivider: {
      height: 1,
      backgroundColor: theme.colors.border,
      marginVertical: theme.spacing.sm,
    },
    cardFooterRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    footerDueDateCol: {
      flex: 1,
    },
    footerDueDateLabel: {
      fontSize: 10,
      color: theme.colors.textTertiary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    footerDueDateValue: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: theme.typography.weights.semibold as '600',
      color: theme.colors.textSecondary,
      marginTop: 1,
    },
    footerButtonsGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.sm,
    },
    payActionButton: {
      backgroundColor: theme.colors.primary,
      borderRadius: theme.radii.md,
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: 7,
      alignItems: 'center',
      justifyContent: 'center',
    },
    payActionButtonPaid: {
      backgroundColor: theme.colors.background,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    payActionButtonText: {
      color: '#FFFFFF',
      fontSize: theme.typography.sizes.xs,
      fontWeight: theme.typography.weights.semibold as '600',
    },
    payActionButtonPaidText: {
      color: theme.colors.textSecondary,
    },
    viewDetailChevron: {
      width: 24,
      height: 24,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.background,
    },
    chevronIcon: {
      fontSize: 18,
      color: theme.colors.textTertiary,
      fontWeight: '300',
      marginTop: -2,
    },
    emptyContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 60,
      paddingHorizontal: theme.spacing.xl,
    },
    emptyEmoji: {
      fontSize: 56,
      marginBottom: theme.spacing.md,
    },
    emptyTitle: {
      fontSize: theme.typography.sizes.lg,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.text,
      marginBottom: theme.spacing.xs,
      textAlign: 'center',
    },
    emptySubtitle: {
      fontSize: theme.typography.sizes.sm,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      lineHeight: 20,
      marginBottom: theme.spacing.xl,
      maxWidth: 300,
    },
    emptyGenerateButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.colors.primary,
      borderRadius: theme.radii.full,
      paddingHorizontal: theme.spacing.xl,
      paddingVertical: theme.spacing.md,
      gap: theme.spacing.sm,
      ...theme.shadows.sm,
    },
    emptyGenerateButtonIcon: {
      fontSize: 16,
    },
    emptyGenerateButtonText: {
      color: '#FFFFFF',
      fontSize: theme.typography.sizes.sm,
      fontWeight: theme.typography.weights.semibold as '600',
    },
    footerSyncContainer: {
      paddingTop: theme.spacing.sm,
      paddingBottom: theme.spacing.lg,
      alignItems: 'center',
    },
    footerSyncBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radii.full,
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      gap: theme.spacing.sm,
    },
    footerSyncIcon: {
      fontSize: 14,
    },
    footerSyncText: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: theme.typography.weights.medium as '500',
      color: theme.colors.textSecondary,
    },
  });
