import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Platform,
  StatusBar,
  RefreshControl,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';

import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';

import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useSettingsStore } from '@/src/store/settings';
import { useCardsStore } from '@/src/store/cards';
import { useTransactionsStore } from '@/src/store/transactions';
import { useCategoriesStore } from '@/src/store/categories';
import { useStatementsStore } from '@/src/store/statements';
import { CreditCardCarousel } from '@/src/components/cards/CreditCardCarousel';
import { TransactionRow } from '@/src/components/transactions/TransactionRow';
import { IconCreditCard, IconReceipt, IconUser } from '@/src/components/common/Icons';
import { CardQuickSwitcherModal } from '@/src/components/cards/CardQuickSwitcherModal';
import * as Haptics from 'expo-haptics';
import { safeHapticSelection, safeHapticImpact } from '@/src/utils/haptics';

export default function HomeScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const { settings } = useSettingsStore();
  const { cards, loadCards, selectedCardIndex, setSelectedCardIndex, getSelectedCard } = useCardsStore();
  const { transactions, loadTransactions } = useTransactionsStore();
  const { getCategory, loadCategories } = useCategoriesStore();
  const { loadStatements, getStatementBalanceForCard } = useStatementsStore();
  const [greeting, setGreeting] = useState('');
  const [showAllTransactions, setShowAllTransactions] = useState(false);
  const [isSwitcherVisible, setIsSwitcherVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const refreshAllData = useCallback(async (isPullToRefresh = false) => {
    if (isPullToRefresh) {
      setRefreshing(true);
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {
        // ignore
      }
    }
    try {
      await Promise.allSettled([
        useCardsStore.getState().loadCards(),
        useTransactionsStore.getState().loadTransactions(),
        useCategoriesStore.getState().loadCategories(),
        useStatementsStore.getState().loadStatements(),
      ]);
    } catch (e) {
      console.error('Failed to refresh home data:', e);
    } finally {
      if (isPullToRefresh) {
        setRefreshing(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshAllData(false);
    }, [refreshAllData])
  );

  useEffect(() => {
    // Set greeting based on time of day
    const hour = new Date().getHours();
    if (hour < 12) setGreeting('Good Morning,');
    else if (hour < 17) setGreeting('Good Afternoon,');
    else setGreeting('Good Evening,');
  }, []);

  const selectedCard = getSelectedCard();

  // Find parent card if this is an add-on card billed under parent
  const parentCard = selectedCard && !selectedCard.isPrimary && !selectedCard.billedSeparately && selectedCard.parentCardId
    ? cards.find(c => c.id === selectedCard.parentCardId)
    : null;

  // Effective billing and due dates (inherit from parent if add-on billed together)
  const effectiveBillingDate = parentCard ? parentCard.billingDate : selectedCard?.billingDate;
  const effectiveDueDate = parentCard ? parentCard.dueDate : selectedCard?.dueDate;
  
  // Current open statement balance
  const currentStatementBalance = selectedCard
    ? getStatementBalanceForCard(selectedCard, cards, transactions)
    : 0;

  // Ordinal day formatter: 1st, 2nd, 3rd, 4th... 18th, 21st, 22nd...
  const formatDayOrdinal = (day?: number): string => {
    if (!day) return '-';
    const j = day % 10;
    const k = day % 100;
    if (j === 1 && k !== 11) return `${day}st`;
    if (j === 2 && k !== 12) return `${day}nd`;
    if (j === 3 && k !== 13) return `${day}rd`;
    return `${day}th`;
  };
  
  // Helper to calculate days remaining
  const getDaysRemaining = (dayOfMonth?: number) => {
    if (!dayOfMonth) return '-';
    const today = new Date();
    let targetDate = new Date(today.getFullYear(), today.getMonth(), dayOfMonth);
    if (targetDate < today && targetDate.getDate() !== today.getDate()) {
      targetDate = new Date(today.getFullYear(), today.getMonth() + 1, dayOfMonth);
    }
    const diffTime = targetDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Tomorrow';
    return `In ${diffDays}d`;
  };

  // Card current calendar month spend
  const currentMonthSpend = selectedCard
    ? transactions
        .filter((t) => {
          if (t.isDeleted || t.cardId !== selectedCard.id) return false;
          const now = new Date();
          const d = new Date(t.transactionDate);
          return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
        })
        .reduce((sum, t) => sum + t.amount, 0)
    : 0;

  // Credit utilization if limit exists
  const creditLimit = selectedCard?.creditLimit || 0;
  const availableCredit = creditLimit > 0 ? Math.max(0, creditLimit - currentMonthSpend) : 0;
  const utilizationPercent = creditLimit > 0 ? Math.min(100, Math.round((currentMonthSpend / creditLimit) * 100)) : 0;
  
  // Filter transactions based on toggle
  const displayedTransactions = showAllTransactions 
    ? transactions 
    : transactions.filter(t => !selectedCard || t.cardId === selectedCard.id);

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => refreshAllData(true)}
            tintColor={theme.colors.primary}
            colors={[theme.colors.primary]}
            progressBackgroundColor={theme.colors.surface}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>{greeting}</Text>
            <Text style={styles.userName}>{settings.userName || 'User'}</Text>
          </View>
          <TouchableOpacity onPress={() => router.push('/settings')}>
            <View style={styles.avatarContainer}>
              <Text style={styles.avatarText}>
                {settings.userName ? settings.userName.charAt(0).toUpperCase() : 'U'}
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Quick-Entry Widgets Strip */}
        <View style={styles.quickWidgetsStrip}>
          <TouchableOpacity
            style={styles.quickWidgetCard}
            onPress={() => {
              safeHapticSelection();
              router.push('/transactions/add');
            }}
            activeOpacity={0.8}
          >
            <View style={[styles.quickWidgetIconBg, { backgroundColor: theme.isDark ? 'rgba(99, 102, 241, 0.2)' : 'rgba(99, 102, 241, 0.1)' }]}>
              <Text style={styles.quickWidgetEmoji}>⚡</Text>
            </View>
            <View style={styles.quickWidgetTextCol}>
              <Text style={styles.quickWidgetTitle}>Usual Add</Text>
              <Text style={styles.quickWidgetSubtitle}>Full form & tags</Text>
            </View>
            <Text style={styles.quickWidgetChevron}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.quickWidgetCard, styles.quickWidgetExcelCard]}
            onPress={() => {
              safeHapticSelection();
              router.push({ pathname: '/sheet', params: { quickAdd: 'true' } } as any);
            }}
            activeOpacity={0.8}
          >
            <View style={[styles.quickWidgetIconBg, { backgroundColor: theme.isDark ? 'rgba(16, 124, 65, 0.25)' : 'rgba(16, 124, 65, 0.12)' }]}>
              <Text style={styles.quickWidgetEmoji}>📊</Text>
            </View>
            <View style={styles.quickWidgetTextCol}>
              <Text style={[styles.quickWidgetTitle, { color: '#107C41' }]}>Excel Add</Text>
              <Text style={styles.quickWidgetSubtitle}>Dad's 3-sec entry</Text>
            </View>
            <Text style={[styles.quickWidgetChevron, { color: '#107C41' }]}>›</Text>
          </TouchableOpacity>
        </View>

        {/* Cards Section */}
        <View style={styles.cardsSection}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <Text style={styles.sectionTitle}>Your Cards</Text>
              {cards.length > 1 && (
                <TouchableOpacity
                  style={styles.walletCountChip}
                  onPress={() => setIsSwitcherVisible(true)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.walletCountText}>🔍 {cards.length} cards ▾</Text>
                </TouchableOpacity>
              )}
            </View>
            <TouchableOpacity onPress={() => router.push('/cards/add')}>
              <Text style={styles.addButton}>+ Add Card</Text>
            </TouchableOpacity>
          </View>

          {cards.length > 0 ? (
            <>
              <CreditCardCarousel 
                cards={cards} 
                selectedIndex={selectedCardIndex}
                initialIndex={selectedCardIndex}
                onCardIndexChange={setSelectedCardIndex}
                onCardPress={(card) => router.push(`/cards/${card.id}`)}
              />

              {/* Fast-Deck Quick Jump Strip */}
              {cards.length > 2 && (
                <View style={styles.quickDeckContainer}>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.quickDeckScroll}
                  >
                    {cards.map((card, idx) => {
                      const isSelected = idx === selectedCardIndex;
                      const dotColor = card.appearance?.gradientStart || theme.colors.primary;
                      return (
                        <TouchableOpacity
                          key={card.id}
                          style={[
                            styles.deckPill,
                            isSelected && styles.deckPillActive,
                          ]}
                          onPress={() => {
                            Haptics.selectionAsync();
                            setSelectedCardIndex(idx);
                          }}
                          activeOpacity={0.75}
                        >
                          <View
                            style={[
                              styles.deckPillDot,
                              { backgroundColor: dotColor },
                            ]}
                          />
                          <Text
                            style={[
                              styles.deckPillText,
                              isSelected && styles.deckPillTextActive,
                            ]}
                            numberOfLines={1}
                          >
                            {card.bankName}
                            {card.lastFourDigits ? ` ••${card.lastFourDigits}` : ''}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              )}
            </>
          ) : (
            <TouchableOpacity 
              style={styles.emptyCardContainer}
              onPress={() => router.push('/cards/add')}
            >
              <IconCreditCard size={36} color={theme.colors.primary} />
              <Text style={styles.emptyCardTitle}>No cards added yet</Text>
              <Text style={styles.emptyCardSubtitle}>Tap to add your first card</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Wallet Quick Switcher Search Modal */}
        <CardQuickSwitcherModal
          visible={isSwitcherVisible}
          cards={cards}
          selectedCardId={selectedCard?.id}
          onSelectCard={(idx) => {
            setSelectedCardIndex(idx);
          }}
          onClose={() => setIsSwitcherVisible(false)}
          currencySymbol={settings.currency}
        />

        {/* Selected Card Enriched Details Card */}
        {selectedCard && (
          <View style={styles.summarySection}>
            <TouchableOpacity 
              style={styles.summaryCard}
              onPress={() => router.push(`/cards/${selectedCard.id}`)}
              activeOpacity={0.85}
            >
              {/* Card Top Title Row */}
              <View style={styles.summaryHeader}>
                <View style={styles.summaryTitleCol}>
                  <View style={styles.cardHeaderRow}>
                    <View
                      style={[
                        styles.cardDot,
                        { backgroundColor: selectedCard.appearance?.gradientStart || theme.colors.primary },
                      ]}
                    />
                    <Text style={styles.summaryTitle} numberOfLines={1}>
                      {selectedCard.bankName} {selectedCard.cardName}
                    </Text>
                    {selectedCard.lastFourDigits && (
                      <Text style={styles.cardLastFourText}>••{selectedCard.lastFourDigits}</Text>
                    )}
                  </View>
                  {parentCard && (
                    <Text style={styles.summaryParentNote}>
                      ↳ Linked under {parentCard.bankName} ({parentCard.cardName})
                    </Text>
                  )}
                </View>
                <View style={styles.viewCardBtn}>
                  <Text style={styles.viewCardBtnText}>Details ›</Text>
                </View>
              </View>
              
              {/* Key Cycle & Balance Metrics */}
              <View style={styles.summaryRow}>
                {/* Billing Date */}
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryItemLabel}>Bill Cycle</Text>
                  <Text style={styles.summaryItemValue}>
                    {formatDayOrdinal(effectiveBillingDate)}
                  </Text>
                  <View style={styles.tagPill}>
                    <Text style={styles.tagPillText}>{getDaysRemaining(effectiveBillingDate)}</Text>
                  </View>
                </View>

                <View style={styles.summaryDivider} />

                {/* Due Date */}
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryItemLabel}>Payment Due</Text>
                  <Text style={[styles.summaryItemValue, { color: theme.colors.warning }]}>
                    {formatDayOrdinal(effectiveDueDate)}
                  </Text>
                  <View style={[styles.tagPill, { backgroundColor: 'rgba(245, 158, 11, 0.12)' }]}>
                    <Text style={[styles.tagPillText, { color: theme.colors.warning }]}>
                      {getDaysRemaining(effectiveDueDate)}
                    </Text>
                  </View>
                </View>

                <View style={styles.summaryDivider} />

                {/* Statement Balance */}
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryItemLabel}>Statement Bal</Text>
                  <Text style={[styles.summaryItemValue, { color: theme.colors.primary }]}>
                    {settings.currency}
                    {currentStatementBalance.toLocaleString(undefined, {
                      maximumFractionDigits: 0,
                    })}
                  </Text>
                  <View style={[styles.tagPill, { backgroundColor: currentStatementBalance > 0 ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)' }]}>
                    <Text style={[styles.tagPillText, { color: currentStatementBalance > 0 ? theme.colors.danger : theme.colors.secondary }]}>
                      {currentStatementBalance > 0 ? 'Bill Pending' : '✓ No Bill'}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Optional Credit Limit & Utilization Bar */}
              {creditLimit > 0 && (
                <View style={styles.creditLimitRow}>
                  <View style={styles.creditLimitTextRow}>
                    <Text style={styles.creditLimitLabel}>
                      Available: {settings.currency}{availableCredit.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </Text>
                    <Text style={styles.creditLimitValue}>
                      {utilizationPercent}% utilized of {settings.currency}{creditLimit.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </Text>
                  </View>
                  <View style={styles.creditLimitProgressBg}>
                    <View
                      style={[
                        styles.creditLimitProgressFill,
                        {
                          width: `${utilizationPercent}%`,
                          backgroundColor:
                            utilizationPercent > 70
                              ? theme.colors.danger
                              : utilizationPercent > 30
                              ? theme.colors.warning
                              : theme.colors.secondary,
                        },
                      ]}
                    />
                  </View>
                </View>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* Front-and-Center Add Transaction Action Button */}
        {cards.length > 0 && (
          <View style={styles.addTxCTAContainer}>
            <TouchableOpacity 
              style={styles.addTxCTAButton}
              onPress={() => router.push('/transactions/add')}
              activeOpacity={0.85}
            >
              <View style={styles.addTxIconCircle}>
                <Text style={styles.addTxPlusIcon}>+</Text>
              </View>
              <View style={styles.addTxTextCol}>
                <Text style={styles.addTxMainTitle}>Add New Transaction</Text>
                <Text style={styles.addTxSubtitle}>
                  Record an expense on {selectedCard ? `${selectedCard.bankName} ${selectedCard.cardName}` : 'your cards'}
                </Text>
              </View>
              <Text style={styles.addTxChevron}>›</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Recent Transactions Section */}
        <View style={styles.transactionsSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Transactions</Text>
            <TouchableOpacity onPress={() => router.push('/transactions/history')}>
              <Text style={styles.seeAllButton}>See All ›</Text>
            </TouchableOpacity>
          </View>

          {/* Toggle for filtering */}
          {cards.length > 0 && transactions.length > 0 && (
            <View style={styles.filterToggleRow}>
              <TouchableOpacity 
                style={[styles.filterChip, !showAllTransactions && styles.filterChipActive]}
                onPress={() => setShowAllTransactions(false)}
              >
                <Text style={[styles.filterChipText, !showAllTransactions && styles.filterChipTextActive]}>
                  {selectedCard?.cardName || 'Selected Card'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.filterChip, showAllTransactions && styles.filterChipActive]}
                onPress={() => setShowAllTransactions(true)}
              >
                <Text style={[styles.filterChipText, showAllTransactions && styles.filterChipTextActive]}>
                  All Cards ({transactions.length})
                </Text>
              </TouchableOpacity>
            </View>
          )}
          
          {displayedTransactions.length > 0 ? (
            <View style={styles.transactionList}>
              {displayedTransactions.slice(0, 5).map((t, index) => (
                <View key={t.id}>
                  <TransactionRow
                    transaction={t}
                    category={getCategory(t.categoryId)}
                    currencySymbol={settings.currency}
                    onPress={() => router.push(`/transactions/${t.id}`)}
                  />
                  {index < Math.min(displayedTransactions.length, 5) - 1 && (
                    <View style={styles.transactionSeparator} />
                  )}
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.emptyTransactionsContainer}>
              <IconReceipt size={32} color={theme.colors.textTertiary} />
              <Text style={styles.emptyTransactionsText}>
                {showAllTransactions ? 'No transactions recorded yet.' : 'No transactions for this card yet.'}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => {
  const bottomInset = insets.bottom;
  const bottomPadding = bottomInset > 0 ? bottomInset + (Platform.OS === 'android' ? 6 : 0) : (Platform.OS === 'ios' ? 24 : 16);
  const tabBarHeight = 58 + bottomPadding;

  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight || 0) : 0,
    30
  );

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    scrollView: {
      flex: 1,
    },
    scrollContent: {
      paddingTop: topInset + 12,
      paddingBottom: tabBarHeight + 36,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: theme.spacing['2xl'],
      marginBottom: theme.spacing.lg,
    },
    greeting: {
      fontSize: theme.typography.sizes.sm,
      color: theme.colors.textSecondary,
      fontWeight: '500',
    },
    userName: {
      fontSize: theme.typography.sizes.xl,
      fontWeight: '700',
      color: theme.colors.text,
      marginTop: 2,
    },
    avatarContainer: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
      justifyContent: 'center',
      alignItems: 'center',
      ...theme.shadows.sm,
    },
    avatarText: {
      fontSize: theme.typography.sizes.md,
      fontWeight: '700',
      color: theme.colors.primary,
    },
    cardsSection: {
      marginBottom: theme.spacing.xl,
    },
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: theme.spacing['2xl'],
      marginBottom: theme.spacing.md,
    },
    sectionTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    sectionTitle: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: '700',
      color: theme.colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    walletCountChip: {
      backgroundColor: theme.isDark ? 'rgba(99, 102, 241, 0.18)' : '#EEF2FF',
      borderRadius: theme.radii.full,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderWidth: 1,
      borderColor: theme.isDark ? 'rgba(99, 102, 241, 0.3)' : 'rgba(99, 102, 241, 0.2)',
    },
    walletCountText: {
      fontSize: 10,
      fontWeight: '700',
      color: theme.colors.primary,
    },
    addButton: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: '600',
      color: theme.colors.primary,
    },
    quickDeckContainer: {
      marginTop: theme.spacing.md,
      marginBottom: 2,
    },
    quickDeckScroll: {
      paddingHorizontal: theme.spacing['2xl'],
      gap: theme.spacing.sm,
    },
    deckPill: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
      paddingVertical: 5,
      paddingHorizontal: theme.spacing.md,
      borderRadius: theme.radii.full,
      gap: 6,
    },
    deckPillActive: {
      backgroundColor: theme.isDark ? 'rgba(99, 102, 241, 0.2)' : '#EEF2FF',
      borderColor: theme.colors.primary,
    },
    deckPillDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
    },
    deckPillText: {
      fontSize: 11,
      fontWeight: '500',
      color: theme.colors.textSecondary,
    },
    deckPillTextActive: {
      color: theme.colors.primary,
      fontWeight: '700',
    },
    emptyCardContainer: {
      marginHorizontal: theme.spacing['2xl'],
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radii['2xl'],
      padding: theme.spacing['3xl'],
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 2,
      borderColor: theme.colors.border,
      borderStyle: 'dashed',
    },
    emptyCardTitle: {
      fontSize: theme.typography.sizes.md,
      fontWeight: '600',
      color: theme.colors.text,
      marginTop: theme.spacing.sm,
      marginBottom: 2,
    },
    emptyCardSubtitle: {
      fontSize: theme.typography.sizes.xs,
      color: theme.colors.textSecondary,
    },
    summarySection: {
      paddingHorizontal: theme.spacing['2xl'],
      marginBottom: theme.spacing.lg,
    },
    summaryCard: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radii.xl,
      padding: theme.spacing.xl,
      borderWidth: 1,
      borderColor: theme.colors.border,
      ...theme.shadows.sm,
    },
    summaryHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: theme.spacing.lg,
    },
    summaryTitleCol: {
      flex: 1,
      marginRight: theme.spacing.md,
    },
    cardHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    cardDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    summaryTitle: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: '700',
      color: theme.colors.text,
      flexShrink: 1,
    },
    cardLastFourText: {
      fontSize: 11,
      color: theme.colors.textTertiary,
      fontWeight: '600',
    },
    summaryParentNote: {
      fontSize: 10,
      color: theme.colors.primary,
      fontWeight: '500',
      marginTop: 3,
      paddingLeft: 14,
    },
    viewCardBtn: {
      backgroundColor: theme.isDark ? 'rgba(99, 102, 241, 0.15)' : '#EEF2FF',
      borderRadius: theme.radii.full,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    viewCardBtnText: {
      fontSize: 10,
      fontWeight: '700',
      color: theme.colors.primary,
    },
    summaryRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
    },
    summaryItem: {
      flex: 1,
      alignItems: 'center',
    },
    summaryItemLabel: {
      fontSize: 10,
      color: theme.colors.textTertiary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginBottom: 3,
    },
    summaryItemValue: {
      fontSize: 15,
      fontWeight: '700',
      color: theme.colors.text,
      marginBottom: 4,
    },
    tagPill: {
      backgroundColor: theme.isDark ? 'rgba(255, 255, 255, 0.06)' : '#F3F4F6',
      borderRadius: 4,
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    tagPillText: {
      fontSize: 9,
      fontWeight: '600',
      color: theme.colors.textSecondary,
    },
    summaryDivider: {
      width: 1,
      height: 38,
      backgroundColor: theme.colors.border,
      marginHorizontal: 4,
    },
    creditLimitRow: {
      marginTop: theme.spacing.lg,
      paddingTop: theme.spacing.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
    },
    creditLimitTextRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 6,
    },
    creditLimitLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: theme.colors.textSecondary,
    },
    creditLimitValue: {
      fontSize: 10,
      color: theme.colors.textTertiary,
    },
    creditLimitProgressBg: {
      height: 5,
      backgroundColor: theme.isDark ? '#374151' : '#E5E7EB',
      borderRadius: 2.5,
      overflow: 'hidden',
    },
    creditLimitProgressFill: {
      height: 5,
      borderRadius: 2.5,
    },
    addTxCTAContainer: {
      paddingHorizontal: theme.spacing['2xl'],
      marginBottom: theme.spacing.xl,
    },
    addTxCTAButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.colors.primary,
      borderRadius: theme.radii.xl,
      paddingVertical: 14,
      paddingHorizontal: theme.spacing.lg,
      ...theme.shadows.md,
    },
    addTxIconCircle: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: 'rgba(255, 255, 255, 0.22)',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: theme.spacing.md,
    },
    addTxPlusIcon: {
      fontSize: 22,
      fontWeight: '600',
      color: '#FFFFFF',
      marginTop: -2,
    },
    addTxTextCol: {
      flex: 1,
    },
    addTxMainTitle: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    addTxSubtitle: {
      fontSize: 11,
      color: 'rgba(255, 255, 255, 0.82)',
      marginTop: 1,
    },
    addTxChevron: {
      fontSize: 20,
      fontWeight: '700',
      color: '#FFFFFF',
      opacity: 0.8,
      marginLeft: theme.spacing.sm,
    },
    transactionsSection: {
      paddingHorizontal: theme.spacing['2xl'],
    },
    seeAllButton: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: '600',
      color: theme.colors.primary,
    },
    filterToggleRow: {
      flexDirection: 'row',
      marginBottom: theme.spacing.md,
      gap: theme.spacing.sm,
    },
    filterChip: {
      paddingVertical: 5,
      paddingHorizontal: 12,
      borderRadius: theme.radii.full,
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    filterChipActive: {
      backgroundColor: theme.isDark ? 'rgba(99, 102, 241, 0.2)' : '#EEF2FF',
      borderColor: theme.colors.primary,
    },
    filterChipText: {
      fontSize: 11,
      color: theme.colors.textSecondary,
      fontWeight: '500',
    },
    filterChipTextActive: {
      color: theme.colors.primary,
      fontWeight: '600',
    },
    transactionList: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radii.xl,
      paddingHorizontal: theme.spacing.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      ...theme.shadows.sm,
    },
    transactionSeparator: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: theme.colors.border,
    },
    emptyTransactionsContainer: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radii.xl,
      paddingVertical: theme.spacing['2xl'],
      paddingHorizontal: theme.spacing.xl,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: theme.colors.border,
      gap: 6,
      ...theme.shadows.sm,
    },
    emptyTransactionsText: {
      fontSize: 12,
      color: theme.colors.textSecondary,
      textAlign: 'center',
    },
    quickWidgetsStrip: {
      flexDirection: 'row',
      paddingHorizontal: theme.spacing['2xl'],
      gap: theme.spacing.md,
      marginBottom: theme.spacing.xl,
    },
    quickWidgetCard: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radii.xl,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: theme.colors.border,
      ...theme.shadows.sm,
    },
    quickWidgetExcelCard: {
      borderColor: theme.isDark ? '#107C41' : '#A7F3D0',
    },
    quickWidgetIconBg: {
      width: 32,
      height: 32,
      borderRadius: 16,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 8,
    },
    quickWidgetEmoji: {
      fontSize: 16,
    },
    quickWidgetTextCol: {
      flex: 1,
    },
    quickWidgetTitle: {
      fontSize: 12,
      fontWeight: '700',
      color: theme.colors.text,
    },
    quickWidgetSubtitle: {
      fontSize: 10,
      color: theme.colors.textTertiary,
      marginTop: 1,
    },
    quickWidgetChevron: {
      fontSize: 16,
      fontWeight: '600',
      color: theme.colors.textTertiary,
      marginLeft: 4,
    },
  });
};
