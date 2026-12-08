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
import Animated, { FadeInDown } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';

import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useSettingsStore } from '@/src/store/settings';
import { useCardsStore } from '@/src/store/cards';
import { useTransactionsStore } from '@/src/store/transactions';
import { useCategoriesStore } from '@/src/store/categories';
import { useStatementsStore } from '@/src/store/statements';
import { useCapturesStore } from '@/src/store/captures';
import { IconButton, SegmentedControl, GlassCard, EmptyState, AmountText, Badge } from '@/src/components/ui';
import { IconDollar, IconFileText, IconInbox, IconPlus, IconScan, IconSheet, IconCalendar } from '@/src/components/common/Icons';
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
  const pendingCaptures = useCapturesStore((s) => s.pendingCount);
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
        useCapturesStore.getState().loadCaptures(),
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

  // ---- Ambient flair: month hero + sparkline + due-soon chips ----
  const now = new Date();
  const monthSpendAll = transactions.reduce((sum, t) => {
    if (t.isDeleted) return sum;
    const d = new Date(t.transactionDate);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() ? sum + t.amount : sum;
  }, 0);
  const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonthSpend = transactions.reduce((sum, t) => {
    if (t.isDeleted) return sum;
    const d = new Date(t.transactionDate);
    return d.getFullYear() === prevMonth.getFullYear() && d.getMonth() === prevMonth.getMonth() ? sum + t.amount : sum;
  }, 0);
  const monthDeltaPct = lastMonthSpend > 0 ? Math.round(((monthSpendAll - lastMonthSpend) / lastMonthSpend) * 100) : null;

  const sparklineDays = Array.from({ length: 14 }, (_, i) => {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (13 - i));
    const total = transactions.reduce((sum, t) => {
      if (t.isDeleted) return sum;
      const d = new Date(t.transactionDate);
      return d.getFullYear() === day.getFullYear() && d.getMonth() === day.getMonth() && d.getDate() === day.getDate()
        ? sum + t.amount
        : sum;
    }, 0);
    return { total, isToday: i === 13 };
  });
  const sparkMax = Math.max(...sparklineDays.map((d) => d.total), 1);

  const daysUntilDayOfMonth = (day?: number) => {
    if (!day) return null;
    let target = new Date(now.getFullYear(), now.getMonth(), day);
    if (target < new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
      target = new Date(now.getFullYear(), now.getMonth() + 1, day);
    }
    return Math.round((target.getTime() - now.getTime()) / 86400000);
  };
  const dueSoon = cards
    .filter((c) => c.isPrimary && c.dueDate)
    .map((c) => ({ card: c, days: daysUntilDayOfMonth(c.dueDate)! }))
    .sort((a, b) => a.days - b.days)
    .slice(0, 3);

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
        <Animated.View style={styles.header} entering={FadeInDown.duration(400)}>
          <View>
            <Text style={styles.greeting}>{greeting}</Text>
            <Text style={styles.userName}>{settings.userName || 'User'}</Text>
            <Text style={styles.headerDateLine}>
              {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
            <IconButton icon={<IconInbox size={20} color={theme.colors.text} />} onPress={() => router.push('/captures')} badge={pendingCaptures} />
            <TouchableOpacity onPress={() => router.push('/settings')}>
            <View style={styles.avatarContainer}>
              <Text style={styles.avatarText}>
                {settings.userName ? settings.userName.charAt(0).toUpperCase() : 'U'}
              </Text>
            </View>
            </TouchableOpacity>
          </View>
        </Animated.View>

        {pendingCaptures > 0 && (
          <TouchableOpacity
            style={styles.captureBanner}
            onPress={() => {
              safeHapticSelection();
              router.push('/captures');
            }}
            activeOpacity={0.85}
          >
            <Text style={styles.captureBannerText}>
              {pendingCaptures} transaction{pendingCaptures === 1 ? '' : 's'} to review
            </Text>
            <Text style={styles.captureBannerChevron}>›</Text>
          </TouchableOpacity>
        )}

                {/* Quick-Entry Widgets Strip */}
        <Animated.View style={styles.quickWidgetsStrip} entering={FadeInDown.delay(80).duration(400)}>
          <TouchableOpacity
            style={styles.quickWidgetCard}
            onPress={() => {
              safeHapticSelection();
              router.push('/transactions/add');
            }}
            activeOpacity={0.8}
          >
            <View style={[styles.quickWidgetIconBg, { backgroundColor: theme.colors.accentSoft, borderRadius: theme.radii.full }]}>
              <IconPlus size={20} color={theme.colors.ink} />
            </View>
            <Text style={styles.quickWidgetTitle}>Add</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickWidgetCard}
            onPress={() => {
              safeHapticSelection();
              router.push('/captures/scan');
            }}
            activeOpacity={0.8}
          >
            <View style={[styles.quickWidgetIconBg, { backgroundColor: theme.colors.glass }]}>
              <IconScan size={20} color={theme.colors.text} />
            </View>
            <Text style={styles.quickWidgetTitle}>Scan</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickWidgetCard}
            onPress={() => {
              safeHapticSelection();
              router.push('/cash' as any);
            }}
            activeOpacity={0.8}
          >
            <View style={[styles.quickWidgetIconBg, { backgroundColor: theme.colors.glass }]}>
              <IconDollar size={20} color={theme.colors.text} />
            </View>
            <Text style={styles.quickWidgetTitle}>Cash</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickWidgetCard}
            onPress={() => {
              safeHapticSelection();
              router.push('/bills' as any);
            }}
            activeOpacity={0.8}
          >
            <View style={[styles.quickWidgetIconBg, { backgroundColor: theme.colors.warningSoft }]}>
              <IconCalendar size={20} color={theme.colors.warning} />
            </View>
            <Text style={styles.quickWidgetTitle}>Bills</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickWidgetCard}
            onPress={() => {
              safeHapticSelection();
              router.push({ pathname: '/sheet', params: { quickAdd: 'true' } } as any);
            }}
            activeOpacity={0.8}
          >
            <View style={[styles.quickWidgetIconBg, { backgroundColor: 'rgba(16, 124, 65, 0.12)' }]}>
              <IconSheet size={20} color={"#107C41"} />
            </View>
            <Text style={[styles.quickWidgetTitle, { color: '#107C41' }]}>Excel</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickWidgetCard}
            onPress={() => {
              safeHapticSelection();
              router.push('/transactions/history');
            }}
            activeOpacity={0.8}
          >
            <View style={[styles.quickWidgetIconBg, { backgroundColor: theme.colors.glass }]}>
              <IconReceipt size={20} color={theme.colors.text} />
            </View>
            <Text style={styles.quickWidgetTitle}>History</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickWidgetCard}
            onPress={() => {
              safeHapticSelection();
              router.push('/settings/activity' as any);
            }}
            activeOpacity={0.8}
          >
            <View style={[styles.quickWidgetIconBg, { backgroundColor: theme.colors.glass }]}>
              <IconFileText size={20} color={theme.colors.text} />
            </View>
            <Text style={styles.quickWidgetTitle}>Log</Text>
          </TouchableOpacity>
        </Animated.View>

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
              <View style={{ position: 'relative' }}>
                {selectedCard && (
                  <Animated.View
                    key={`${selectedCard.appearance?.gradientStart || 'p'}-${selectedCard.appearance?.gradientEnd || 'p'}`}
                    entering={FadeInDown.duration(500)}
                    style={styles.carouselGlow}
                    pointerEvents="none"
                  >
                    <Svg width="100%" height="100%">
                      <Defs>
                        <RadialGradient id="cardGlow" cx="0.5" cy="0.5" r="0.5">
                          <Stop offset="0" stopColor={selectedCard.appearance?.gradientStart || theme.colors.primary} stopOpacity={0.25} />
                          <Stop offset="0.65" stopColor={selectedCard.appearance?.gradientEnd || selectedCard.appearance?.gradientStart || theme.colors.primary} stopOpacity={0.12} />
                          <Stop offset="1" stopColor={selectedCard.appearance?.gradientEnd || theme.colors.primary} stopOpacity={0} />
                        </RadialGradient>
                      </Defs>
                      <Rect x="0" y="0" width="100%" height="100%" fill="url(#cardGlow)" />
                    </Svg>
                  </Animated.View>
                )}
              <CreditCardCarousel 
                cards={cards} 
                selectedIndex={selectedCardIndex}
                initialIndex={selectedCardIndex}
                onCardIndexChange={setSelectedCardIndex}
                onCardPress={(card) => router.push(`/cards/${card.id}`)}
              />
              </View>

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
                  <View style={[styles.tagPill, { backgroundColor: theme.colors.warningSoft }]}>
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
                  <View style={[styles.tagPill, { backgroundColor: currentStatementBalance > 0 ? theme.colors.dangerSoft : theme.colors.positiveSoft }]}>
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

        {/* This Month hero: total across all cards + sparkline */}
        <Animated.View entering={FadeInDown.delay(160).duration(400)} style={styles.monthHeroWrap}>
          <GlassCard>
            <View style={styles.monthHeroTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.monthHeroLabel}>This month</Text>
                <AmountText amount={monthSpendAll} size="lg" />
              </View>
              {monthDeltaPct !== null && (
                <Badge
                  label={`${monthDeltaPct >= 0 ? '▲' : '▼'} ${Math.abs(monthDeltaPct)}% vs last month`}
                  tone={monthDeltaPct > 0 ? 'danger' : monthDeltaPct < 0 ? 'positive' : 'neutral'}
                />
              )}
            </View>
            <View style={styles.sparkRow}>
              {sparklineDays.map((d, i) => {
                const ratio = d.total / sparkMax;
                return (
                  <View
                    key={i}
                    style={[
                      styles.sparkBar,
                      {
                        height: 4 + ratio * 26,
                        backgroundColor: d.isToday
                          ? theme.colors.primary
                          : theme.colors.ink,
                        opacity: d.isToday ? 1 : 0.14 + ratio * 0.55,
                      },
                    ]}
                  />
                );
              })}
            </View>
          </GlassCard>
        </Animated.View>

        {/* Due soon chips */}
        {dueSoon.length > 0 && (
          <View style={styles.dueSoonWrap}>
            <Text style={styles.dueSoonLabel}>Due soon</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dueSoonRow}>
              {dueSoon.map(({ card, days }) => (
                <TouchableOpacity
                  key={card.id}
                  style={[
                    styles.dueChip,
                    {
                      backgroundColor: days <= 5 ? theme.colors.warningSoft : theme.colors.glass,
                      borderColor: theme.colors.glassBorder,
                    },
                  ]}
                  onPress={() => router.push(`/cards/${card.id}`)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.dueChipText, { color: days <= 5 ? theme.colors.warning : theme.colors.textSecondary }]}>
                    {card.bankName} {card.lastFourDigits ? `••${card.lastFourDigits}` : ''} · {days <= 0 ? 'today' : `in ${days}d`}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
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
                <IconPlus size={18} color={theme.colors.ink} strokeWidth={2} />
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

          {cards.length > 0 && transactions.length > 0 && (
            <SegmentedControl
              options={[
                { label: selectedCard?.cardName || 'Selected Card', value: 'card' },
                { label: `All Cards (${transactions.length})`, value: 'all' },
              ]}
              value={showAllTransactions ? 'all' : 'card'}
              onChange={(v) => setShowAllTransactions(v === 'all')}
              style={{ marginHorizontal: theme.spacing['2xl'], marginBottom: theme.spacing.md }}
            />
          )}
          
          {displayedTransactions.length > 0 ? (
            <GlassCard style={{ marginHorizontal: theme.spacing['2xl'] }}>
              {displayedTransactions.slice(0, 5).map((t, index) => (
                <View key={t.id}>
                  <TransactionRow
                    transaction={t}
                    category={getCategory(t.categoryId)}
                    currencySymbol={settings.currency}
                    cardLabel={cards.find((c) => c.id === t.cardId) ? `••${cards.find((c) => c.id === t.cardId)!.lastFourDigits}` : undefined}
                    onPress={() => router.push(`/transactions/${t.id}`)}
                  />
                  {index < Math.min(displayedTransactions.length, 5) - 1 && (
                    <View style={styles.transactionSeparator} />
                  )}
                </View>
              ))}
            </GlassCard>
          ) : (
            <EmptyState
              title="No transactions yet"
              subtitle={showAllTransactions ? 'No transactions recorded yet.' : 'No transactions for this card yet.'}
            />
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
      backgroundColor: 'transparent',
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
      fontFamily: theme.fonts.bold,
      color: theme.colors.text,
      marginTop: 2,
    },
    avatarContainer: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: theme.colors.glass,
      borderWidth: 1,
      borderColor: theme.colors.border,
      justifyContent: 'center',
      alignItems: 'center',
      ...theme.shadows.sm,
    },
    avatarText: {
      fontSize: theme.typography.sizes.md,
      fontFamily: theme.fonts.semibold,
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
      fontFamily: theme.fonts.medium,
      color: theme.colors.textSecondary,
    },
    walletCountChip: {
      backgroundColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
      borderRadius: theme.radii.full,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderWidth: 1,
      borderColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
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
      backgroundColor: theme.colors.glass,
      borderWidth: 1,
      borderColor: theme.colors.border,
      paddingVertical: 5,
      paddingHorizontal: theme.spacing.md,
      borderRadius: theme.radii.full,
      gap: 6,
    },
    deckPillActive: {
      backgroundColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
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
      backgroundColor: theme.colors.glass,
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
      backgroundColor: theme.colors.glass,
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
      backgroundColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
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
      backgroundColor: theme.isDark ? 'rgba(255, 255, 255, 0.06)' : theme.colors.glass,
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
      backgroundColor: theme.isDark ? theme.colors.glassStrong : theme.colors.glassStrong,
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
      backgroundColor: theme.colors.glass,
      borderWidth: 1,
      borderColor: theme.colors.glassBorder,
      borderRadius: theme.radii.xl,
      paddingVertical: 14,
      paddingHorizontal: theme.spacing.lg,
    },
    addTxIconCircle: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.colors.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: theme.spacing.md,
    },
    addTxPlusIcon: {
      fontSize: 22,
      fontWeight: '600',
      color: theme.colors.ink,
      marginTop: -2,
    },
    addTxTextCol: {
      flex: 1,
    },
    addTxMainTitle: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: '700',
      color: theme.colors.text,
    },
    addTxSubtitle: {
      fontSize: 11,
      color: theme.colors.textSecondary,
      marginTop: 1,
    },
    addTxChevron: {
      fontSize: 20,
      fontWeight: '700',
      color: theme.colors.textTertiary,
      marginLeft: theme.spacing.sm,
    },
    headerDateLine: {
      fontSize: theme.typography.sizes.sm,
      color: theme.colors.textTertiary,
      fontFamily: theme.fonts.regular,
      marginTop: 2,
    },
    carouselGlow: {
      position: 'absolute',
      top: -30,
      left: -40,
      right: -40,
      height: 360,
    },
    monthHeroWrap: {
      marginHorizontal: theme.spacing['2xl'],
      marginBottom: theme.spacing.xl,
    },
    monthHeroTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: theme.spacing.md,
    },
    monthHeroLabel: {
      fontSize: theme.typography.sizes.sm,
      fontFamily: theme.fonts.medium,
      color: theme.colors.textSecondary,
      marginBottom: 2,
    },
    sparkRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 4,
      height: 30,
    },
    sparkBar: {
      flex: 1,
      borderRadius: 2,
    },
    dueSoonWrap: {
      marginBottom: theme.spacing.xl,
    },
    dueSoonLabel: {
      fontSize: theme.typography.sizes.sm,
      fontFamily: theme.fonts.medium,
      color: theme.colors.textSecondary,
      paddingHorizontal: theme.spacing['2xl'],
      marginBottom: theme.spacing.sm,
    },
    dueSoonRow: {
      paddingHorizontal: theme.spacing['2xl'],
      gap: theme.spacing.sm,
    },
    dueChip: {
      borderWidth: 1,
      borderRadius: theme.radii.full,
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.sm,
    },
    dueChipText: {
      fontSize: theme.typography.sizes.sm,
      fontFamily: theme.fonts.medium,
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
      backgroundColor: theme.colors.glass,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    filterChipActive: {
      backgroundColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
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
      backgroundColor: theme.colors.glass,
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
      backgroundColor: theme.colors.glass,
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
    captureBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginHorizontal: theme.spacing['2xl'],
      marginBottom: theme.spacing.md,
      backgroundColor: theme.colors.ink,
      borderWidth: 0,
      borderRadius: theme.radii.xl,
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.md,
    },
    captureBannerText: {
      color: theme.colors.onInk,
      fontFamily: theme.fonts.semibold,
      fontSize: theme.typography.sizes.sm,
    },
    captureBannerChevron: {
      color: theme.colors.onInk,
      fontSize: 18,
    },
    quickWidgetsStrip: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      paddingHorizontal: theme.spacing['2xl'],
      gap: theme.spacing.md,
      marginBottom: theme.spacing.xl,
    },
    quickWidgetCard: {
      flexBasis: '29%',
      flexGrow: 1,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.colors.glass,
      borderRadius: theme.radii.xl,
      paddingVertical: 12,
      paddingHorizontal: 14,
      borderWidth: 1,
      borderColor: theme.colors.glassBorder,
      ...theme.shadows.sm,
    },
    quickWidgetIconBg: {
      width: 32,
      height: 32,
      borderRadius: theme.radii.md,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 10,
    },
    quickWidgetTitle: {
      fontSize: 13,
      fontFamily: theme.fonts.semibold,
      color: theme.colors.text,
    },
  });
};
