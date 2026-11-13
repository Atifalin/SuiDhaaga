import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Modal,
  RefreshControl,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/src/components/ui';
import * as Haptics from 'expo-haptics';

import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useTransactionsStore } from '@/src/store/transactions';
import { useCategoriesStore } from '@/src/store/categories';
import { useCardsStore } from '@/src/store/cards';
import { useStatementsStore } from '@/src/store/statements';
import { useSettingsStore } from '@/src/store/settings';
import { TransactionRow } from '@/src/components/transactions/TransactionRow';
import { Chip, GlassCard, SegmentedControl, Badge, AmountText, EmptyState } from '@/src/components/ui';
import { IconSearch, IconX } from '@/src/components/common/Icons';
import { Transaction, Card, BillingStatement } from '@/src/types';
import { getDatabase } from '@/src/database/database';
import { getAllTransactionsNonDeleted } from '@/src/database/queries/transactions';

type ViewMode = 'calendar' | 'statement';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

interface CycleOption {
  id: string; // 'open' or statement.id
  isOpen: boolean;
  periodStart: string;
  periodEnd: string;
  label: string;
  statement?: BillingStatement;
}

const getDaysInMonth = (year: number, month: number): number => {
  return new Date(year, month + 1, 0).getDate();
};

const formatDateToISO = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatShortDate = (dateStr: string): string => {
  if (!dateStr) return '';
  const parts = dateStr.split('T')[0].split('-');
  if (parts.length === 3) {
    const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  }
  return dateStr;
};

const formatFullDate = (dateStr: string): string => {
  if (!dateStr) return '';
  const parts = dateStr.split('T')[0].split('-');
  if (parts.length === 3) {
    const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  return dateStr;
};

export default function TransactionHistoryScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();

  // Stores
  const { loadTransactions } = useTransactionsStore();
  const { getCategory, loadCategories } = useCategoriesStore();
  const { cards, loadCards } = useCardsStore();
  const { statements, loadStatements } = useStatementsStore();
  const { settings } = useSettingsStore();

  // Local state
  const [allTransactions, setAllTransactions] = useState<Transaction[]>([]);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<ViewMode>('calendar');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Calendar Month State
  const today = useMemo(() => new Date(), []);
  const [selectedYear, setSelectedYear] = useState<number>(today.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(today.getMonth());
  const [isAllTime, setIsAllTime] = useState<boolean>(false);
  const [selectedCardId, setSelectedCardId] = useState<string>('all');
  const [isMonthPickerVisible, setIsMonthPickerVisible] = useState<boolean>(false);

  // Statement Period State
  const [selectedStatementCardId, setSelectedStatementCardId] = useState<string>('');
  const [selectedCycleId, setSelectedCycleId] = useState<string>('open');

  const currencySymbol = settings.currency || '₹';

  // Load all data
  const fetchData = useCallback(async () => {
    try {
      const db = await getDatabase();
      const [txList] = await Promise.all([
        getAllTransactionsNonDeleted(db),
        loadCards(),
        loadCategories(),
        loadStatements(),
        loadTransactions(),
      ]);
      setAllTransactions(txList);
    } catch (error) {
      console.error('Failed to load transaction history data:', error);
    } finally {
      setIsRefreshing(false);
    }
  }, [loadCards, loadCategories, loadStatements, loadTransactions]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const onRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await fetchData();
  }, [fetchData]);

  // Eligible cards for statement mode (Primary cards or separately billed add-ons)
  const statementEligibleCards = useMemo(() => {
    const filtered = cards.filter((c) => c.isPrimary || c.billedSeparately);
    return filtered.length > 0 ? filtered : cards;
  }, [cards]);

  // Default statement card
  useEffect(() => {
    if (statementEligibleCards.length > 0 && !selectedStatementCardId) {
      setSelectedStatementCardId(statementEligibleCards[0].id);
    }
  }, [statementEligibleCards, selectedStatementCardId]);

  // Current selected statement card
  const activeStatementCard = useMemo(() => {
    return (
      cards.find((c) => c.id === selectedStatementCardId) ||
      statementEligibleCards[0] ||
      cards[0] ||
      null
    );
  }, [cards, selectedStatementCardId, statementEligibleCards]);

  // Helper to gather related card IDs (primary + shared addon cards)
  const getCardIdsForCard = useCallback(
    (cardId: string): string[] => {
      const ids = [cardId];
      const primary = cards.find((c) => c.id === cardId);
      if (primary && primary.isPrimary) {
        for (const c of cards) {
          if (c.parentCardId === primary.id && !c.billedSeparately) {
            ids.push(c.id);
          }
        }
      }
      return ids;
    },
    [cards]
  );

  // Compute Open Cycle for a given card
  const computeOpenCycle = useCallback((card: Card) => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();

    const currentMonthDays = getDaysInMonth(currentYear, currentMonth);
    const billingDayThisMonth = Math.min(card.billingDate, currentMonthDays);
    const thisMonthBillingDate = new Date(currentYear, currentMonth, billingDayThisMonth);

    let openStart: Date;
    let openEnd: Date;
    let nextBillingDate: Date;

    if (now >= thisMonthBillingDate) {
      openStart = thisMonthBillingDate;
      const nextMonthDays = getDaysInMonth(currentYear, currentMonth + 1);
      const nextBillingDay = Math.min(card.billingDate, nextMonthDays);
      nextBillingDate = new Date(currentYear, currentMonth + 1, nextBillingDay);
      openEnd = new Date(currentYear, currentMonth + 1, nextBillingDay - 1);
    } else {
      const prevMonthDays = getDaysInMonth(currentYear, currentMonth - 1);
      const prevBillingDay = Math.min(card.billingDate, prevMonthDays);
      openStart = new Date(currentYear, currentMonth - 1, prevBillingDay);
      nextBillingDate = thisMonthBillingDate;
      openEnd = new Date(currentYear, currentMonth, billingDayThisMonth - 1);
    }

    // Due date
    let dueDateObj: Date;
    if (card.dueDate < card.billingDate) {
      const dueMonthDays = getDaysInMonth(nextBillingDate.getFullYear(), nextBillingDate.getMonth() + 1);
      const dueDay = Math.min(card.dueDate, dueMonthDays);
      dueDateObj = new Date(nextBillingDate.getFullYear(), nextBillingDate.getMonth() + 1, dueDay);
    } else {
      const dueMonthDays = getDaysInMonth(nextBillingDate.getFullYear(), nextBillingDate.getMonth());
      const dueDay = Math.min(card.dueDate, dueMonthDays);
      dueDateObj = new Date(nextBillingDate.getFullYear(), nextBillingDate.getMonth(), dueDay);
    }

    const startStr = formatDateToISO(openStart);
    const endStr = formatDateToISO(openEnd);

    return {
      periodStart: startStr,
      periodEnd: endStr,
      statementDate: formatDateToISO(nextBillingDate),
      dueDate: formatDateToISO(dueDateObj),
      label: `${formatShortDate(startStr)} – ${formatShortDate(endStr)}`,
    };
  }, []);

  // Statement Cycles available for active statement card
  const cycleOptions = useMemo((): CycleOption[] => {
    if (!activeStatementCard) return [];

    const openCycle = computeOpenCycle(activeStatementCard);
    const openOption: CycleOption = {
      id: 'open',
      isOpen: true,
      periodStart: openCycle.periodStart,
      periodEnd: openCycle.periodEnd,
      label: `${openCycle.label} (Open)`,
    };

    const pastStatements = statements
      .filter((s) => s.cardId === activeStatementCard.id)
      .sort((a, b) => new Date(b.periodStart).getTime() - new Date(a.periodStart).getTime());

    const pastOptions: CycleOption[] = pastStatements.map((s) => ({
      id: s.id,
      isOpen: false,
      periodStart: s.periodStart,
      periodEnd: s.periodEnd,
      label: `${formatShortDate(s.periodStart)} – ${formatShortDate(s.periodEnd)}`,
      statement: s,
    }));

    return [openOption, ...pastOptions];
  }, [activeStatementCard, computeOpenCycle, statements]);

  // Ensure selected cycle is valid
  useEffect(() => {
    if (cycleOptions.length > 0) {
      const exists = cycleOptions.some((c) => c.id === selectedCycleId);
      if (!exists) {
        setSelectedCycleId(cycleOptions[0].id);
      }
    }
  }, [cycleOptions, selectedCycleId]);

  const activeCycle = useMemo(() => {
    return cycleOptions.find((c) => c.id === selectedCycleId) || cycleOptions[0] || null;
  }, [cycleOptions, selectedCycleId]);

  // Calendar Month Navigation Handlers
  const handlePrevMonth = () => {
    Haptics.selectionAsync();
    setIsAllTime(false);
    if (selectedMonth === 0) {
      setSelectedMonth(11);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    Haptics.selectionAsync();
    setIsAllTime(false);
    if (selectedMonth === 11) {
      setSelectedMonth(0);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const handleToggleAllTime = () => {
    Haptics.selectionAsync();
    setIsAllTime((prev) => !prev);
  };

  // Month Picker Options
  const monthPickerList = useMemo(() => {
    const list: Array<{ label: string; year: number; month: number; isCurrent: boolean }> = [];
    const curYear = today.getFullYear();
    const curMonth = today.getMonth();

    for (let i = 0; i < 24; i++) {
      const d = new Date(curYear, curMonth - i, 1);
      const y = d.getFullYear();
      const m = d.getMonth();
      list.push({
        label: `${MONTH_NAMES[m]} ${y}`,
        year: y,
        month: m,
        isCurrent: y === curYear && m === curMonth,
      });
    }
    return list;
  }, [today]);

  // Filtered Transactions for Calendar View
  const calendarTransactions = useMemo(() => {
    return allTransactions.filter((t) => {
      if (t.isDeleted) return false;

      // Card Filter
      if (selectedCardId !== 'all') {
        const allowedIds = getCardIdsForCard(selectedCardId);
        if (!allowedIds.includes(t.cardId)) return false;
      }

      // Date Filter
      if (!isAllTime) {
        const parts = t.transactionDate.split('T')[0].split('-');
        if (parts.length === 3) {
          const y = parseInt(parts[0], 10);
          const m = parseInt(parts[1], 10) - 1;
          if (y !== selectedYear || m !== selectedMonth) return false;
        }
      }

      // Search Query Filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const cat = getCategory(t.categoryId)?.name.toLowerCase() || '';
        const notes = (t.notes || '').toLowerCase();
        const particular = t.particular.toLowerCase();
        if (!particular.includes(q) && !notes.includes(q) && !cat.includes(q)) {
          return false;
        }
      }

      return true;
    });
  }, [
    allTransactions,
    selectedCardId,
    getCardIdsForCard,
    isAllTime,
    selectedYear,
    selectedMonth,
    searchQuery,
    getCategory,
  ]);

  // Filtered Transactions for Statement View
  const statementTransactions = useMemo(() => {
    if (!activeStatementCard || !activeCycle) return [];

    const allowedIds = getCardIdsForCard(activeStatementCard.id);

    return allTransactions.filter((t) => {
      if (t.isDeleted) return false;
      if (!allowedIds.includes(t.cardId)) return false;

      const tDate = t.transactionDate.split('T')[0];
      if (tDate < activeCycle.periodStart || tDate > activeCycle.periodEnd) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const cat = getCategory(t.categoryId)?.name.toLowerCase() || '';
        const notes = (t.notes || '').toLowerCase();
        const particular = t.particular.toLowerCase();
        if (!particular.includes(q) && !notes.includes(q) && !cat.includes(q)) {
          return false;
        }
      }

      return true;
    });
  }, [activeStatementCard, activeCycle, getCardIdsForCard, allTransactions, searchQuery, getCategory]);

  // Current display list and totals
  const currentList = viewMode === 'calendar' ? calendarTransactions : statementTransactions;

  const currentTotal = useMemo(() => {
    return currentList.reduce((sum, t) => sum + t.amount, 0);
  }, [currentList]);

  // Addon subtitle helper
  const getAddonSubtitle = (cardId: string): string | null => {
    const primary = cards.find((c) => c.id === cardId);
    if (!primary) return null;
    const addons = cards.filter(
      (c) => !c.isPrimary && !c.billedSeparately && c.parentCardId === primary.id
    );
    if (addons.length === 0) return null;
    if (addons.length === 1) return `Includes ${addons[0].cardName} (Add-on)`;
    return `Includes ${addons.length} Add-on cards`;
  };

  const addonSubtitle = activeStatementCard ? getAddonSubtitle(activeStatementCard.id) : null;

  const dayGroups = useMemo(() => {
    const groups: { date: string; total: number; items: typeof currentList }[] = [];
    for (const t of currentList) {
      const d = t.transactionDate.slice(0, 10);
      const last = groups[groups.length - 1];
      if (last && last.date === d) {
        last.items.push(t);
        last.total += t.amount;
      } else {
        groups.push({ date: d, total: t.amount, items: [t] });
      }
    }
    return groups;
  }, [currentList]);

  const formatDayHeader = (dateStr: string) => {
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];
    if (dateStr === todayStr) return 'Today';
    if (dateStr === yesterdayStr) return 'Yesterday';
    return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-US', {
      weekday: 'short', month: 'short', day: 'numeric',
    });
  };

  const getCardLabel = (cardId?: string) => {
    const c = cards.find((x) => x.id === cardId);
    return c ? `••${c.lastFourDigits}` : undefined;
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title="History" />

      {/* Top Controls: Mode Switcher & Search Bar */}
      <View style={styles.topSection}>
        <SegmentedControl
          options={[
            { label: 'Calendar Month', value: 'calendar' },
            { label: 'Statement Period', value: 'statement' },
          ]}
          value={viewMode}
          onChange={(v) => setViewMode(v as ViewMode)}
          style={{ marginBottom: theme.spacing.md }}
        />

        {/* Search Bar */}
        <View style={styles.searchBarContainer}>
          <IconSearch size={18} color={theme.colors.textTertiary} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search merchant, notes, category..."
            placeholderTextColor={theme.colors.textTertiary}
            value={searchQuery}
            onChangeText={setSearchQuery}
            clearButtonMode="while-editing"
            autoCorrect={false}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              style={styles.clearSearchBtn}
              onPress={() => setSearchQuery('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <IconX size={14} color={theme.colors.textTertiary} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Subheader based on Mode */}
      {viewMode === 'calendar' ? (
        <View style={styles.filterControlsSection}>
          {/* Calendar Month Navigation Header */}
          <View style={styles.monthNavHeader}>
            <TouchableOpacity
              style={styles.monthNavArrow}
              onPress={handlePrevMonth}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.monthNavArrowText}>‹</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.monthTitleButton}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setIsMonthPickerVisible(true);
              }}
              activeOpacity={0.75}
            >
              <Text style={styles.monthTitleText}>
                {isAllTime ? 'All Time' : `${MONTH_NAMES[selectedMonth]} ${selectedYear}`}
              </Text>
              <Text style={styles.monthDropdownChevron}>▾</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.monthNavArrow}
              onPress={handleNextMonth}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.monthNavArrowText}>›</Text>
            </TouchableOpacity>

            {/* Quick Toggle for All Time */}
            <TouchableOpacity
              style={[styles.allTimePill, isAllTime && styles.allTimePillActive]}
              onPress={handleToggleAllTime}
              activeOpacity={0.8}
            >
              <Text style={[styles.allTimePillText, isAllTime && styles.allTimePillTextActive]}>
                All Time
              </Text>
            </TouchableOpacity>
          </View>

          {/* Horizontally Scrollable Card Filter Pills */}
          {cards.length > 0 && (
            <View style={styles.cardFilterContainer}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.cardFilterScrollContent}
              >
                <Chip
                  label="All Cards"
                  selected={selectedCardId === 'all'}
                  onPress={() => setSelectedCardId('all')}
                  style={{ marginRight: theme.spacing.sm }}
                />
                {cards.map((card) => (
                  <Chip
                    key={card.id}
                    label={`${card.cardName} ••${card.lastFourDigits}`}
                    selected={selectedCardId === card.id}
                    onPress={() => setSelectedCardId(card.id)}
                    style={{ marginRight: theme.spacing.sm }}
                  />
                ))}
              </ScrollView>
            </View>
          )}

          {/* Monthly Total Spent Summary Banner */}
          <View style={styles.summaryBar}>
            <Text style={styles.summaryTitle}>
              {isAllTime ? 'All-Time Total' : 'Monthly Total'}
            </Text>
            <Text style={styles.summaryAmount}>
              {currencySymbol}
              {currentTotal.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{' '}
              <Text style={styles.summaryCount}>
                ({currentList.length} {currentList.length === 1 ? 'transaction' : 'transactions'})
              </Text>
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.filterControlsSection}>
          {/* Statement Period Mode: Card Picker */}
          {statementEligibleCards.length > 0 && (
            <View style={styles.statementCardPickerSection}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.cardFilterScrollContent}
              >
                {statementEligibleCards.map((card) => {
                  const isSelected = activeStatementCard?.id === card.id;
                  return (
                    <TouchableOpacity
                      key={card.id}
                      style={[
                        styles.statementCardPill,
                        isSelected && styles.statementCardPillActive,
                      ]}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setSelectedStatementCardId(card.id);
                      }}
                      activeOpacity={0.8}
                    >
                      <LinearGradient
                        colors={[card.appearance?.gradientStart, card.appearance?.gradientEnd]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.statementCardPillGradient}
                      />
                      <View style={styles.statementCardPillInfo}>
                        <Text
                          style={[
                            styles.statementCardPillTitle,
                            isSelected && styles.statementCardPillTitleActive,
                          ]}
                          numberOfLines={1}
                        >
                          {card.bankName} {card.cardName}
                        </Text>
                        <Text
                          style={[
                            styles.statementCardPillSubtitle,
                            isSelected && styles.statementCardPillSubtitleActive,
                          ]}
                        >
                          •••• {card.lastFourDigits} • Billing Day: {card.billingDate}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* Statement Cycle Selector */}
          <View style={styles.cycleSelectorSection}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.cycleScrollContent}
            >
              {cycleOptions.map((cycle) => {
                const isSelected = activeCycle?.id === cycle.id;
                const isPaid = cycle.statement?.paymentStatus === 'paid';
                return (
                  <TouchableOpacity
                    key={cycle.id}
                    style={[styles.cyclePill, isSelected && styles.cyclePillActive]}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setSelectedCycleId(cycle.id);
                    }}
                    activeOpacity={0.8}
                  >
                    <View style={styles.cyclePillHeader}>
                      {cycle.isOpen ? (
                        <View style={styles.openCycleBadge}>
                          <Text style={styles.openCycleBadgeText}>Open</Text>
                        </View>
                      ) : (
                        <View
                          style={[
                            styles.statementStatusBadge,
                            isPaid ? styles.statusPaidBadge : styles.statusDueBadge,
                          ]}
                        >
                          <Text
                            style={[
                              styles.statementStatusBadgeText,
                              isPaid ? styles.statusPaidText : styles.statusDueText,
                            ]}
                          >
                            {isPaid ? 'Paid' : 'Statement'}
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text
                      style={[styles.cyclePillText, isSelected && styles.cyclePillTextActive]}
                      numberOfLines={1}
                    >
                      {cycle.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* Statement Period Total & Closed Statement Jump Banner */}
          <View style={styles.statementSummaryCard}>
            <View style={styles.statementSummaryTop}>
              <View style={styles.statementSummaryLeft}>
                <Text style={styles.statementSummaryLabel}>
                  {activeCycle?.isOpen ? 'Current Open Cycle Spend' : 'Statement Total'}
                </Text>
                <Text style={styles.statementSummaryAmount}>
                  {currencySymbol}
                  {currentTotal.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}{' '}
                  <Text style={styles.statementSummaryCount}>
                    ({currentList.length}{' '}
                    {currentList.length === 1 ? 'transaction' : 'transactions'})
                  </Text>
                </Text>
                {addonSubtitle && (
                  <Text style={styles.statementAddonText} numberOfLines={1}>
                    ↳ {addonSubtitle}
                  </Text>
                )}
              </View>

              {/* Direct Jump to Statement if Closed Statement exists */}
              {activeCycle?.statement && (
                <TouchableOpacity
                  style={styles.statementLinkButton}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    router.push(`/statements/${activeCycle.statement!.id}`);
                  }}
                  activeOpacity={0.85}
                >
                  <Text style={styles.statementLinkButtonText}>View Statement ›</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Sub-banner for due date info */}
            {activeCycle?.statement ? (
              <View style={styles.statementMetaRow}>
                <Text style={styles.statementMetaText}>
                  Due: {formatFullDate(activeCycle.statement.dueDate)}
                </Text>
                <Text style={styles.statementMetaText}>
                  Status:{' '}
                  {activeCycle.statement.paymentStatus === 'paid'
                    ? 'Paid in Full'
                    : activeCycle.statement.paymentStatus === 'partial'
                    ? `Paid ${currencySymbol}${activeCycle.statement.amountPaid.toLocaleString()}`
                    : 'Unpaid'}
                </Text>
              </View>
            ) : activeCycle?.isOpen && activeStatementCard ? (
              <View style={styles.statementMetaRow}>
                <Text style={styles.statementMetaText}>
                  Next Billing Cycle Closes: {formatShortDate(activeCycle.periodEnd)}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      )}

      {/* Transaction List */}
      <FlatList
        data={dayGroups}
        keyExtractor={(item) => item.date}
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
        renderItem={({ item: group }) => (
          <GlassCard style={{ marginBottom: theme.spacing.lg, paddingTop: theme.spacing.lg }}>
            <View style={styles.dayHeaderRow}>
              <Text style={styles.dayHeaderText}>{formatDayHeader(group.date)}</Text>
              <Text style={styles.dayHeaderTotal}>
                {currencySymbol}{group.total.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </Text>
            </View>
            {group.items.map((t, idx) => (
              <View key={t.id}>
                {idx > 0 && <View style={styles.rowDivider} />}
                <TransactionRow
                  transaction={t}
                  category={getCategory(t.categoryId)}
                  currencySymbol={currencySymbol}
                  cardLabel={getCardLabel(t.cardId)}
                  onPress={() => router.push(`/transactions/${t.id}`)}
                />
              </View>
            ))}
          </GlassCard>
        )}
        ListEmptyComponent={() => (
          <EmptyState
            title="No transactions found"
            subtitle={searchQuery.trim()
              ? `No matches for "${searchQuery}"`
              : viewMode === 'calendar'
              ? isAllTime
                ? 'No transactions recorded yet.'
                : `No transactions recorded for ${MONTH_NAMES[selectedMonth]} ${selectedYear}.`
              : 'No transactions recorded in this statement period.'}
          />
        )}
      />

      {/* Month Picker Modal */}
      <Modal
        visible={isMonthPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsMonthPickerVisible(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setIsMonthPickerVisible(false)}
        >
          <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Calendar Month</Text>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setIsMonthPickerVisible(false)}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Quick Option: All Time */}
            <TouchableOpacity
              style={[styles.modalMonthRow, isAllTime && styles.modalMonthRowActive]}
              onPress={() => {
                Haptics.selectionAsync();
                setIsAllTime(true);
                setIsMonthPickerVisible(false);
              }}
              activeOpacity={0.7}
            >
              <Text style={[styles.modalMonthText, isAllTime && styles.modalMonthTextActive]}>
                🌟 All Time
              </Text>
              {isAllTime && <Text style={styles.modalCheckmark}>✓</Text>}
            </TouchableOpacity>

            <ScrollView style={styles.modalScrollList} showsVerticalScrollIndicator={false}>
              {monthPickerList.map((item) => {
                const isSelected =
                  !isAllTime && item.year === selectedYear && item.month === selectedMonth;
                return (
                  <TouchableOpacity
                    key={`${item.year}-${item.month}`}
                    style={[styles.modalMonthRow, isSelected && styles.modalMonthRowActive]}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setSelectedYear(item.year);
                      setSelectedMonth(item.month);
                      setIsAllTime(false);
                      setIsMonthPickerVisible(false);
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.modalMonthText, isSelected && styles.modalMonthTextActive]}>
                      {item.label} {item.isCurrent ? ' (Current)' : ''}
                    </Text>
                    {isSelected && <Text style={styles.modalCheckmark}>✓</Text>}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: 'transparent',
    },
    topSection: {
      backgroundColor: theme.colors.glass,
      paddingHorizontal: theme.spacing['2xl'],
      paddingTop: theme.spacing.md,
      paddingBottom: theme.spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
      gap: theme.spacing.sm,
    },
    modeToggleContainer: {
      flexDirection: 'row',
      backgroundColor: theme.isDark ? 'rgba(255,255,255,0.06)' : theme.colors.glass,
      borderRadius: theme.radii.lg,
      padding: 3,
    },
    modeTab: {
      flex: 1,
      paddingVertical: 8,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: theme.radii.md,
    },
    modeTabActive: {
      backgroundColor: theme.colors.glass,
      ...theme.shadows.sm,
    },
    modeTabText: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: theme.typography.weights.medium as '500',
      color: theme.colors.textSecondary,
    },
    modeTabTextActive: {
      color: theme.colors.primary,
      fontWeight: theme.typography.weights.bold as '700',
    },
    searchBarContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.colors.background,
      borderRadius: theme.radii.lg,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: 6,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    searchIcon: {
      fontSize: 13,
      marginRight: 6,
    },
    searchInput: {
      flex: 1,
      fontSize: theme.typography.sizes.sm,
      color: theme.colors.text,
      padding: 0,
    },
    clearSearchBtn: {
      padding: 4,
    },
    clearSearchText: {
      fontSize: 12,
      color: theme.colors.textTertiary,
    },
    filterControlsSection: {
      backgroundColor: theme.colors.glass,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    monthNavHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: theme.spacing['2xl'],
      paddingVertical: theme.spacing.sm,
    },
    monthNavArrow: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: theme.colors.background,
      borderWidth: 1,
      borderColor: theme.colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    monthNavArrowText: {
      fontSize: 20,
      color: theme.colors.text,
      fontWeight: '600',
      marginTop: -2,
    },
    monthTitleButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: theme.colors.background,
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: 6,
      borderRadius: theme.radii.full,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    monthTitleText: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.text,
    },
    monthDropdownChevron: {
      fontSize: 10,
      color: theme.colors.textSecondary,
    },
    allTimePill: {
      paddingHorizontal: theme.spacing.md,
      paddingVertical: 6,
      borderRadius: theme.radii.full,
      backgroundColor: theme.colors.background,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    allTimePillActive: {
      backgroundColor: theme.colors.primary,
      borderColor: theme.colors.primary,
    },
    allTimePillText: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: theme.typography.weights.medium as '500',
      color: theme.colors.textSecondary,
    },
    allTimePillTextActive: {
      color: '#FFFFFF',
      fontWeight: theme.typography.weights.bold as '700',
    },
    cardFilterContainer: {
      paddingVertical: theme.spacing.xs,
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
      paddingVertical: 5,
      borderWidth: 1,
      borderColor: theme.colors.border,
      gap: 6,
    },
    cardFilterPillActive: {
      backgroundColor: theme.colors.primary,
      borderColor: theme.colors.primary,
    },
    cardFilterDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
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
    summaryBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: theme.spacing['2xl'],
      paddingVertical: theme.spacing.sm,
      backgroundColor: theme.isDark ? 'rgba(255,255,255,0.03)' : theme.colors.glass,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
    },
    summaryTitle: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: theme.typography.weights.medium as '500',
      color: theme.colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    summaryAmount: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.text,
    },
    summaryCount: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: theme.typography.weights.regular as '400',
      color: theme.colors.textSecondary,
    },
    statementCardPickerSection: {
      paddingVertical: theme.spacing.sm,
    },
    statementCardPill: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.colors.background,
      borderRadius: theme.radii.lg,
      padding: theme.spacing.sm,
      borderWidth: 1,
      borderColor: theme.colors.border,
      gap: 8,
      minWidth: 180,
    },
    statementCardPillActive: {
      borderColor: theme.colors.primary,
      backgroundColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
    },
    statementCardPillGradient: {
      width: 12,
      height: 28,
      borderRadius: 6,
    },
    statementCardPillInfo: {
      flex: 1,
    },
    statementCardPillTitle: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.text,
    },
    statementCardPillTitleActive: {
      color: theme.colors.primary,
    },
    statementCardPillSubtitle: {
      fontSize: 10,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    statementCardPillSubtitleActive: {
      color: theme.colors.primary,
    },
    cycleSelectorSection: {
      paddingVertical: theme.spacing.xs,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
    },
    cycleScrollContent: {
      paddingHorizontal: theme.spacing['2xl'],
      gap: theme.spacing.sm,
    },
    cyclePill: {
      backgroundColor: theme.colors.background,
      borderRadius: theme.radii.lg,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: 6,
      borderWidth: 1,
      borderColor: theme.colors.border,
      alignItems: 'flex-start',
      gap: 3,
    },
    cyclePillActive: {
      backgroundColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
      borderColor: theme.colors.primary,
    },
    cyclePillHeader: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    openCycleBadge: {
      backgroundColor: theme.isDark ? theme.colors.positiveSoft : theme.colors.positiveSoft,
      paddingHorizontal: 5,
      paddingVertical: 1,
      borderRadius: 4,
    },
    openCycleBadgeText: {
      fontSize: 9,
      fontWeight: '700',
      color: theme.colors.secondary,
    },
    statementStatusBadge: {
      paddingHorizontal: 5,
      paddingVertical: 1,
      borderRadius: 4,
    },
    statementStatusBadgeText: {
      fontSize: 9,
      fontWeight: '700',
    },
    statusPaidBadge: {
      backgroundColor: theme.isDark ? theme.colors.positiveSoft : theme.colors.positiveSoft,
    },
    statusPaidText: {
      fontSize: 9,
      fontWeight: '700',
      color: theme.colors.secondary,
    },
    statusDueBadge: {
      backgroundColor: theme.isDark ? theme.colors.warningSoft : theme.colors.warningSoft,
    },
    statusDueText: {
      fontSize: 9,
      fontWeight: '700',
      color: theme.colors.warning,
    },
    cyclePillText: {
      fontSize: 11,
      fontWeight: theme.typography.weights.medium as '500',
      color: theme.colors.textSecondary,
    },
    cyclePillTextActive: {
      color: theme.colors.primary,
      fontWeight: theme.typography.weights.bold as '700',
    },
    statementSummaryCard: {
      backgroundColor: theme.isDark ? 'rgba(255,255,255,0.03)' : theme.colors.glass,
      paddingHorizontal: theme.spacing['2xl'],
      paddingVertical: theme.spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
    },
    statementSummaryTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    statementSummaryLeft: {
      flex: 1,
    },
    statementSummaryLabel: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: theme.typography.weights.medium as '500',
      color: theme.colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    statementSummaryAmount: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.text,
      marginTop: 2,
    },
    statementSummaryCount: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: theme.typography.weights.regular as '400',
      color: theme.colors.textSecondary,
    },
    statementAddonText: {
      fontSize: 10,
      color: theme.colors.textTertiary,
      marginTop: 2,
    },
    statementLinkButton: {
      backgroundColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
      borderRadius: theme.radii.full,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: 6,
      borderWidth: 1,
      borderColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
    },
    statementLinkButtonText: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: theme.typography.weights.semibold as '600',
      color: theme.colors.primary,
    },
    statementMetaRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: 4,
      paddingTop: 4,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
    },
    statementMetaText: {
      fontSize: 10,
      color: theme.colors.textSecondary,
    },
    listContent: {
      paddingHorizontal: theme.spacing['2xl'],
      paddingTop: theme.spacing.md,
    },
    dayHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: theme.spacing.sm,
    },
    dayHeaderText: {
      fontSize: theme.typography.sizes.sm,
      fontFamily: theme.fonts.semibold,
      color: theme.colors.textSecondary,
    },
    dayHeaderTotal: {
      fontSize: theme.typography.sizes.sm,
      fontFamily: theme.fonts.semibold,
      color: theme.colors.text,
      fontVariant: ['tabular-nums'],
    },
    rowDivider: {
      height: 1,
      backgroundColor: theme.colors.hairline,
      marginLeft: 54,
    },
    separator: {
      height: 1,
      backgroundColor: theme.colors.border,
      marginVertical: theme.spacing.xs,
    },
    emptyState: {
      alignItems: 'center',
      justifyContent: 'center',
      padding: theme.spacing['3xl'],
      marginTop: theme.spacing['3xl'],
    },
    emptyIcon: {
      fontSize: 48,
      marginBottom: theme.spacing.md,
    },
    emptyTitle: {
      fontSize: theme.typography.sizes.md,
      fontWeight: theme.typography.weights.semibold as '600',
      color: theme.colors.text,
      marginBottom: 4,
    },
    emptySubtitle: {
      fontSize: theme.typography.sizes.sm,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      paddingHorizontal: theme.spacing.lg,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: theme.spacing['2xl'],
    },
    modalContent: {
      backgroundColor: theme.colors.glass,
      borderRadius: theme.radii.xl,
      width: '100%',
      maxHeight: '75%',
      padding: theme.spacing.xl,
      ...theme.shadows.lg,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: theme.spacing.md,
      paddingBottom: theme.spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    modalTitle: {
      fontSize: theme.typography.sizes.md,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.text,
    },
    modalCloseBtn: {
      padding: 4,
    },
    modalCloseText: {
      fontSize: 16,
      color: theme.colors.textSecondary,
    },
    modalScrollList: {
      maxHeight: 350,
    },
    modalMonthRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: theme.spacing.md,
      paddingHorizontal: theme.spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
    },
    modalMonthRowActive: {
      backgroundColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
      borderRadius: theme.radii.md,
    },
    modalMonthText: {
      fontSize: theme.typography.sizes.sm,
      color: theme.colors.text,
    },
    modalMonthTextActive: {
      color: theme.colors.primary,
      fontWeight: theme.typography.weights.bold as '700',
    },
    modalCheckmark: {
      color: theme.colors.primary,
      fontWeight: 'bold',
      fontSize: 16,
    },
  });
