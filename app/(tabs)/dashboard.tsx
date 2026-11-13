import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  Platform,
  StatusBar,
  RefreshControl,
} from 'react-native';

import { PieChart, BarChart } from 'react-native-gifted-charts';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';

import { AppTheme, CHART_COLORS } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useTransactionsStore } from '@/src/store/transactions';
import { useAccountsStore } from '@/src/store/accounts';
import { useCardsStore } from '@/src/store/cards';
import { useSettingsStore } from '@/src/store/settings';
import { useStatementsStore } from '@/src/store/statements';
import { useCategoriesStore } from '@/src/store/categories';
import { UpcomingBills } from '@/src/components/dashboard/UpcomingBills';
import { GlassCard, Chip, SegmentedControl, Badge, AmountText, EmptyState } from '@/src/components/ui';
import { IconUser, IconReceipt } from '@/src/components/common/Icons';
import { DateRangePreset } from '@/src/types';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

type OverviewMode = 'category' | 'card' | 'nature';

export default function DashboardScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();

  const { summary, filters, loadSummary, transactions, loadTransactions, setFilters } = useTransactionsStore();
  const { cards, loadCards } = useCardsStore();
  const { settings } = useSettingsStore();
  const { loadStatements } = useStatementsStore();
  const { categories, loadCategories } = useCategoriesStore();

  const [overviewMode, setOverviewMode] = useState<OverviewMode>('category');
  const [selectedCardFilter, setSelectedCardFilter] = useState<string>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [scope, setScope] = useState<'cards' | 'accounts' | 'all'>('cards');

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
        useCategoriesStore.getState().loadCategories(),
        useStatementsStore.getState().loadStatements(),
        useTransactionsStore.getState().loadTransactions(),
        useTransactionsStore.getState().loadSummary(undefined, undefined, undefined, scope),
        useAccountsStore.getState().loadAll(),
      ]);
    } catch (e) {
      console.error('Failed to refresh dashboard data:', e);
    } finally {
      if (isPullToRefresh) {
        setRefreshing(false);
      }
    }
  }, []);

  // Auto-refresh data when the screen is focused
  useFocusEffect(
    useCallback(() => {
      refreshAllData(false);
    }, [refreshAllData])
  );

  // Reload transactions & summary whenever filters change
  useEffect(() => {
    const loadTxData = async () => {
      try {
        await useTransactionsStore.getState().loadTransactions();
        await useTransactionsStore.getState().loadSummary(undefined, undefined, undefined, scope);
      } catch (e) {
        console.error('Dashboard tx load error:', e);
      }
    };
    loadTxData();
  }, [filters, scope]);

  const currency = settings.currency || '₹';

  const getPresetRange = (preset: DateRangePreset): { preset: DateRangePreset; startDate: string; endDate: string } => {
    const now = new Date();
    let start: Date;
    let end: Date;

    switch (preset) {
      case 'today':
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        end = start;
        break;
      case 'this_week': {
        const day = now.getDay() || 7;
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day + 1);
        end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
        break;
      }
      case 'this_month':
        start = new Date(now.getFullYear(), now.getMonth(), 1);
        end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        break;
      case 'last_month':
        start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        end = new Date(now.getFullYear(), now.getMonth(), 0);
        break;
      case 'this_year':
        start = new Date(now.getFullYear(), 0, 1);
        end = new Date(now.getFullYear(), 11, 31);
        break;
      default:
        start = new Date(now.getFullYear(), now.getMonth(), 1);
        end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    }

    return {
      preset,
      startDate: start.toISOString().split('T')[0],
      endDate: end.toISOString().split('T')[0],
    };
  };

  const handleSelectPreset = (preset: DateRangePreset) => {
    Haptics.selectionAsync();
    setFilters({
      dateRange: getPresetRange(preset),
    });
  };

  const handleSelectCardFilter = (cardId: string) => {
    Haptics.selectionAsync();
    setSelectedCardFilter(cardId);
    setFilters({
      cardId: cardId === 'all' ? undefined : cardId,
    });
  };

  // Grouped Card Breakdown
  const groupedCardBreakdown = useMemo(() => {
    if (!summary?.cardBreakdown) return [];

    const groups: any[] = [];
    const primaryCards = cards.filter((c) => c.isPrimary || c.billedSeparately);

    const totalsMap = new Map();
    summary.cardBreakdown.forEach((item) => totalsMap.set(item.cardId, item.total));

    primaryCards.forEach((primary) => {
      const primaryTotal = totalsMap.get(primary.id) || 0;

      const addons = cards.filter(
        (c) => !c.isPrimary && !c.billedSeparately && c.parentCardId === primary.id
      );

      const addonBreakdowns = addons
        .map((addon) => ({
          card: addon,
          total: totalsMap.get(addon.id) || 0,
        }))
        .filter((a) => a.total > 0);

      const combinedTotal = primaryTotal + addonBreakdowns.reduce((sum, a) => sum + a.total, 0);

      if (combinedTotal > 0) {
        groups.push({
          primaryCard: primary,
          primaryIndividualTotal: primaryTotal,
          combinedTotal,
          addons: addonBreakdowns,
        });
      }
    });

    summary.cardBreakdown.forEach((item) => {
      const card = cards.find((c) => c.id === item.cardId);
      if (!card && item.total > 0) {
        groups.push({
          primaryCard: { bankName: 'Deleted', cardName: 'Card', id: item.cardId },
          primaryIndividualTotal: item.total,
          combinedTotal: item.total,
          addons: [],
        });
      }
    });

    return groups.sort((a, b) => b.combinedTotal - a.combinedTotal);
  }, [summary, cards]);

  // Pie chart data by Category, Card, or Nature (Acche vs Faltu)
  const pieData = useMemo(() => {
    if (overviewMode === 'category') {
      if (!summary || !summary.topCategories || summary.topCategories.length === 0) return [];
      return summary.topCategories.map((cat) => ({
        value: cat.total,
        color: cat.categoryColor || theme.colors.primary,
        text: cat.categoryIcon,
      }));
    } else if (overviewMode === 'card') {
      // By Card
      if (!groupedCardBreakdown || groupedCardBreakdown.length === 0) return [];
      const colors = CHART_COLORS;
      return groupedCardBreakdown.map((group, idx) => ({
        value: group.combinedTotal,
        color: group.primaryCard?.appearance?.gradientStart || colors[idx % colors.length],
        text: '💳',
      }));
    } else {
      // By Nature: Acche vs Faltu
      const acche = summary?.accheTotal || 0;
      const faltu = summary?.faltuTotal || 0;
      if (acche === 0 && faltu === 0) return [];
      const data = [];
      if (acche > 0) {
        data.push({ value: acche, color: theme.colors.secondary, text: 'Acche' });
      }
      if (faltu > 0) {
        data.push({ value: faltu, color: theme.colors.danger, text: 'Faltu' });
      }
      return data;
    }
  }, [overviewMode, summary, groupedCardBreakdown, theme]);

  // Monthly Spending Trend (Last 6 Months) with headroom calculation
  const { monthlyBarData, chartMaxVal } = useMemo(() => {
    if (!transactions || transactions.length === 0) return { monthlyBarData: [], chartMaxVal: 100 };

    const monthTotals = new Map<string, number>();
    const monthLabels: string[] = [];

    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString(undefined, { month: 'short' });
      monthTotals.set(key, 0);
      monthLabels.push(label);
    }

    for (const t of transactions) {
      if (t.isDeleted) continue;
      if (selectedCardFilter !== 'all' && t.cardId !== selectedCardFilter) continue;
      const key = t.transactionDate.slice(0, 7);
      if (monthTotals.has(key)) {
        monthTotals.set(key, (monthTotals.get(key) || 0) + t.amount);
      }
    }

    let maxVal = 0;
    for (const total of monthTotals.values()) {
      if (total > maxVal) maxVal = total;
    }

    const result: any[] = [];
    let idx = 0;
    for (const [key, total] of monthTotals.entries()) {
      const roundedTotal = Math.round(total);
      result.push({
        value: roundedTotal,
        label: monthLabels[idx],
        frontColor: idx === monthLabels.length - 1 ? theme.colors.primary : theme.isDark ? theme.colors.glassStrong : theme.colors.glassStrong,
        topLabelComponent: roundedTotal > 0 ? () => (
          <View style={{ alignItems: 'center', marginBottom: 4, width: 36, marginLeft: -6 }}>
            <Text style={{ fontSize: 9, fontWeight: '700', color: theme.colors.text }}>
              {roundedTotal >= 1000 ? `${(roundedTotal / 1000).toFixed(1)}k` : `${roundedTotal}`}
            </Text>
          </View>
        ) : undefined,
      });
      idx++;
    }

    const chartMax = maxVal > 0 ? Math.ceil(maxVal * 1.35) : 100;
    return { monthlyBarData: result, chartMaxVal: chartMax };
  }, [transactions, selectedCardFilter, theme]);

  // Filter presets
  const presets: { key: DateRangePreset; label: string }[] = [
    { key: 'this_month', label: 'This Month' },
    { key: 'last_month', label: 'Last Month' },
    { key: 'this_week', label: 'This Week' },
    { key: 'today', label: 'Today' },
    { key: 'this_year', label: 'This Year' },
  ];

  // Activity stats for selected period — counts card transactions plus
  // account spends when the scope includes accounts
  const accountEntries = useAccountsStore((s) => s.entries);
  const activityStats = useMemo(() => {
    const txFiltered = (transactions || []).filter(
      (t) => !t.isDeleted && (selectedCardFilter === 'all' || t.cardId === selectedCardFilter)
    );
    const start = filters.dateRange.startDate;
    const end = filters.dateRange.endDate;
    const accFiltered = scope === 'cards'
      ? []
      : accountEntries.filter(
          (e) => !e.isDeleted && e.kind === 'spend' && e.entryDate >= start && e.entryDate <= end
        );
    const cardCount = scope === 'accounts' ? 0 : txFiltered.length;
    const count = cardCount + accFiltered.length;
    if (count === 0) return { count: 0, total: 0, highest: 0, avg: 0, topRecent: [] as typeof txFiltered };
    const txTotal = scope === 'accounts' ? 0 : txFiltered.reduce((sum, t) => sum + t.amount, 0);
    const accTotal = accFiltered.reduce((sum, e) => sum + e.amount, 0);
    const total = txTotal + accTotal;
    const highest = Math.max(
      txFiltered.reduce((max, t) => Math.max(max, t.amount), 0),
      accFiltered.reduce((max, e) => Math.max(max, e.amount), 0)
    );
    const avg = Math.round(total / count);
    const topRecent = scope === 'accounts' ? [] : txFiltered.slice(0, 5);
    return { count, total, highest, avg, topRecent };
  }, [transactions, selectedCardFilter, accountEntries, scope, filters.dateRange]);

  const formatTxRelativeDate = (dateStr: string) => {
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    if (dateStr === todayStr) return 'Today';
    if (dateStr === yesterdayStr) return 'Yesterday';

    const d = new Date(dateStr);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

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
            <Text style={styles.title}>Dashboard</Text>
            <Text style={styles.subtitle}>Financial Overview & Spend Analytics</Text>
          </View>
          <TouchableOpacity
            style={styles.profileIcon}
            onPress={() => router.push('/(tabs)/settings')}
          >
            <IconUser size={18} color={theme.colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Hero total */}
        <GlassCard style={{ marginHorizontal: theme.spacing['2xl'], marginBottom: theme.spacing.lg }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={styles.heroLabel}>Total spent</Text>
              <AmountText amount={summary?.totalSpent || 0} size="xl" />
            </View>
            <Badge label={`${activityStats.count} transactions`} tone="neutral" />
          </View>
          <View style={styles.heroSplitBar}>
            <View style={[styles.heroSplitAcche, { flex: Math.max(0.01, (summary?.accheTotal || 0) / ((summary?.totalSpent || 1))) }]} />
            <View style={[styles.heroSplitFaltu, { flex: Math.max(0.01, (summary?.faltuTotal || 0) / ((summary?.totalSpent || 1))) }]} />
          </View>
        </GlassCard>

        {/* Scope: Cards | Cash & Bank | All */}
        <View style={{ marginHorizontal: theme.spacing['2xl'], marginBottom: theme.spacing.lg }}>
          <SegmentedControl
            options={[
              { label: 'Cards', value: 'cards' },
              { label: 'Cash & Bank', value: 'accounts' },
              { label: 'All', value: 'all' },
            ]}
            value={scope}
            onChange={(v) => setScope(v as 'cards' | 'accounts' | 'all')}
          />
        </View>

        {/* Compact Upcoming Bills Table — cards only */}
        {scope !== 'accounts' && <UpcomingBills />}

        {/* Period Filter Bar */}
        <View style={styles.filterSection}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterScrollContent}
          >
            {presets.map((p) => (
              <Chip
                key={p.key}
                label={p.label}
                selected={filters.dateRange.preset === p.key}
                onPress={() => handleSelectPreset(p.key)}
                style={{ marginRight: theme.spacing.sm }}
              />
            ))}
          </ScrollView>
        </View>

        {/* Optional Card Filter Pill Row */}
        {scope !== 'accounts' && cards.length > 1 && (
          <View style={styles.cardFilterSection}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.cardFilterScrollContent}
            >
              <Chip
                label="All Cards"
                selected={selectedCardFilter === 'all'}
                onPress={() => handleSelectCardFilter('all')}
                style={{ marginRight: theme.spacing.sm }}
              />
              {cards
                .filter((c) => c.isPrimary || c.billedSeparately)
                .map((card) => (
                  <Chip
                    key={card.id}
                    label={`${card.bankName} ${card.cardName}`}
                    selected={selectedCardFilter === card.id}
                    onPress={() => handleSelectCardFilter(card.id)}
                    style={{ marginRight: theme.spacing.sm }}
                  />
                ))}
            </ScrollView>
          </View>
        )}

        {/* Card Totals Table */}
        {scope !== 'accounts' && (
        <GlassCard style={{ marginHorizontal: theme.spacing['2xl'], marginBottom: theme.spacing.lg }}>
          <View style={styles.cardTotalsHeader}>
            <Text style={styles.sectionTitle}>Card Spending</Text>
            <Text style={styles.cardTotalsTotalAmount}>
              {currency}
              {(summary?.totalSpent || 0).toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </Text>
          </View>

          <View style={styles.cardTotalsList}>
            {groupedCardBreakdown.length > 0 ? (
              groupedCardBreakdown.map((group, idx) => {
                const percent = summary?.totalSpent
                  ? Math.round((group.combinedTotal / summary.totalSpent) * 100)
                  : 0;

                return (
                  <View
                    key={group.primaryCard.id}
                    style={[
                      styles.cardTotalRowGroup,
                      idx === groupedCardBreakdown.length - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    <View style={styles.cardTotalRow}>
                      <View style={{ flex: 1, marginRight: 8 }}>
                        <Text style={styles.cardTotalName} numberOfLines={1}>
                          {group.primaryCard.bankName} {group.primaryCard.cardName}
                        </Text>
                        {/* Spending progress bar */}
                        <View style={styles.progressBarBg}>
                          <View
                            style={[
                              styles.progressBarFill,
                              {
                                width: `${Math.min(percent, 100)}%`,
                                backgroundColor:
                                  percent > 100 ? theme.colors.danger : theme.colors.primary,
                              },
                            ]}
                          />
                        </View>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.cardTotalAmount}>
                          {currency}
                          {group.combinedTotal.toLocaleString(undefined, {
                            minimumFractionDigits: 0,
                            maximumFractionDigits: 2,
                          })}
                        </Text>
                        <Text style={styles.cardPercentText}>{percent}% of total</Text>
                      </View>
                    </View>

                    {/* Add-on Card sub-rows */}
                    {group.addons.length > 0 && (
                      <View style={styles.addonList}>
                        {group.primaryIndividualTotal > 0 && (
                          <View style={styles.addonRow}>
                            <Text style={styles.addonTotalName}>↳ Main Card</Text>
                            <Text style={styles.addonTotalAmount}>
                              {currency}
                              {group.primaryIndividualTotal.toLocaleString(undefined, {
                                minimumFractionDigits: 0,
                                maximumFractionDigits: 2,
                              })}
                            </Text>
                          </View>
                        )}
                        {group.addons.map((addon: any) => (
                          <View key={addon.card.id} style={styles.addonRow}>
                            <Text style={styles.addonTotalName}>
                              ↳ {addon.card.cardName} (Add-on)
                            </Text>
                            <Text style={styles.addonTotalAmount}>
                              {currency}
                              {addon.total.toLocaleString(undefined, {
                                minimumFractionDigits: 0,
                                maximumFractionDigits: 2,
                              })}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                );
              })
            ) : (
              <Text style={styles.emptyText}>No spending recorded in this period</Text>
            )}
          </View>
        </GlassCard>
        )}

        {/* Spending Overview Card with Functional Category/Card/Nature Toggle */}
        <GlassCard style={{ marginHorizontal: theme.spacing['2xl'], marginBottom: theme.spacing.lg }}>
          <View style={styles.overviewHeader}>
            <View>
              <Text style={styles.sectionTitle}>Spending Breakdown</Text>
              <Text style={styles.overviewSubtitle}>
                {overviewMode === 'category'
                  ? 'By Category'
                  : overviewMode === 'card'
                  ? 'By Card Distribution'
                  : 'Acche vs Faltu'}
              </Text>
            </View>
          </View>

          <SegmentedControl
            options={[
              { label: 'Category', value: 'category' },
              { label: 'Card', value: 'card' },
              { label: 'Nature', value: 'nature' },
            ]}
            value={overviewMode}
            onChange={(v) => setOverviewMode(v as OverviewMode)}
            style={{ marginBottom: theme.spacing.lg }}
          />

          <View style={styles.overviewContent}>
            {/* Donut Chart */}
            <View style={styles.chartContainer}>
              {pieData.length > 0 ? (
                <View style={styles.donutWrapper}>
                  <PieChart
                    data={pieData}
                    donut
                    radius={55}
                    innerRadius={38}
                    centerLabelComponent={() => (
                      <View style={styles.centerLabel}>
                        <Text style={styles.centerLabelAmount} numberOfLines={1}>
                          {currency}
                          {(summary?.totalSpent || 0) >= 100000
                            ? `${Math.round((summary?.totalSpent || 0) / 1000)}k`
                            : Math.round(summary?.totalSpent || 0).toLocaleString()}
                        </Text>
                        <Text style={styles.centerLabelText}>Total</Text>
                      </View>
                    )}
                  />
                </View>
              ) : (
                <View style={[styles.donutWrapper, { justifyContent: 'center', alignItems: 'center' }]}>
                  <Text style={styles.emptyText}>No data</Text>
                </View>
              )}
            </View>

            {/* Legend Area */}
            <View style={styles.legendContainer}>
              {overviewMode === 'category' ? (
                summary?.topCategories && summary.topCategories.length > 0 ? (
                  summary.topCategories.slice(0, 5).map((cat) => (
                    <View key={cat.categoryId} style={styles.legendRow}>
                      <View style={styles.legendLeft}>
                        <Text style={{ fontSize: 13, marginRight: 5 }}>{cat.categoryIcon}</Text>
                        <Text style={styles.legendName} numberOfLines={1}>
                          {cat.categoryName}
                        </Text>
                      </View>
                      <Text style={styles.legendAmount}>
                        {currency}
                        {cat.total.toLocaleString(undefined, {
                          minimumFractionDigits: 0,
                          maximumFractionDigits: 0,
                        })}
                      </Text>
                    </View>
                  ))
                ) : (
                  <Text style={styles.emptyText}>No category expenses</Text>
                )
              ) : overviewMode === 'card' ? (
                groupedCardBreakdown && groupedCardBreakdown.length > 0 ? (
                  groupedCardBreakdown.slice(0, 5).map((group) => (
                    <View key={group.primaryCard.id} style={styles.legendRow}>
                      <View style={styles.legendLeft}>
                        <View
                          style={[
                            styles.legendDot,
                            {
                              backgroundColor:
                                group.primaryCard?.appearance?.gradientStart || theme.colors.primary,
                            },
                          ]}
                        />
                        <Text style={styles.legendName} numberOfLines={1}>
                          {group.primaryCard.cardName}
                        </Text>
                      </View>
                      <Text style={styles.legendAmount}>
                        {currency}
                        {group.combinedTotal.toLocaleString(undefined, {
                          minimumFractionDigits: 0,
                          maximumFractionDigits: 0,
                        })}
                      </Text>
                    </View>
                  ))
                ) : (
                  <Text style={styles.emptyText}>No card spending</Text>
                )
              ) : (
                /* Acche vs Faltu Legend */
                (summary?.totalSpent || 0) > 0 ? (
                  <View style={{ gap: 8 }}>
                    <View style={styles.legendRow}>
                      <View style={styles.legendLeft}>
                        <View style={[styles.legendDot, { backgroundColor: theme.colors.secondary }]} />
                        <Text style={styles.legendName} numberOfLines={1}>
                          Acche Kharch
                        </Text>
                      </View>
                      <Text style={[styles.legendAmount, { color: theme.colors.secondary, fontWeight: '700' }]}>
                        {currency}
                        {(summary?.accheTotal || 0).toLocaleString()} (
                        {Math.round(((summary?.accheTotal || 0) / (summary?.totalSpent || 1)) * 100)}%)
                      </Text>
                    </View>

                    <View style={styles.legendRow}>
                      <View style={styles.legendLeft}>
                        <View style={[styles.legendDot, { backgroundColor: theme.colors.danger }]} />
                        <Text style={styles.legendName} numberOfLines={1}>
                          Faltu Kharch
                        </Text>
                      </View>
                      <Text style={[styles.legendAmount, { color: theme.colors.danger, fontWeight: '700' }]}>
                        {currency}
                        {(summary?.faltuTotal || 0).toLocaleString()} (
                        {Math.round(((summary?.faltuTotal || 0) / (summary?.totalSpent || 1)) * 100)}%)
                      </Text>
                    </View>
                  </View>
                ) : (
                  <Text style={styles.emptyText}>No spending recorded</Text>
                )
              )}
            </View>
          </View>
        </GlassCard>

        {/* Dedicated Acche vs Faltu Overview Card */}
        <GlassCard style={{ marginHorizontal: theme.spacing['2xl'], marginBottom: theme.spacing.lg }}>
          <View style={styles.chartCardHeader}>
            <View>
              <Text style={styles.sectionTitle}>Acche vs Faltu</Text>
              <Text style={styles.chartCardSubtitle}>Spending Breakdown</Text>
            </View>
            <View style={styles.natureRatioBadge}>
              <Text style={styles.natureRatioText}>
                {(summary?.totalSpent || 0) > 0
                  ? `${Math.round(((summary?.accheTotal || 0) / (summary?.totalSpent || 1)) * 100)}% Acche`
                  : '0%'}
              </Text>
            </View>
          </View>

          {/* Split Bar */}
          <View style={styles.natureSplitBarContainer}>
            <View
              style={[
                styles.natureSplitBarAcche,
                {
                  flex: Math.max(0.01, (summary?.accheTotal || 0) / ((summary?.totalSpent || 1))),
                },
              ]}
            />
            <View
              style={[
                styles.natureSplitBarFaltu,
                {
                  flex: Math.max(0.01, (summary?.faltuTotal || 0) / ((summary?.totalSpent || 1))),
                },
              ]}
            />
          </View>

          {/* Metrics Row */}
          <View style={styles.natureMetricsRow}>
            <View style={styles.natureMetricCol}>
              <View style={styles.natureMetricLabelRow}>
                <View style={[styles.natureDotIndicator, { backgroundColor: theme.colors.secondary }]} />
                <Text style={styles.natureMetricLabel}>Acche Kharch</Text>
              </View>
              <Text style={[styles.natureMetricVal, { color: theme.colors.secondary }]}>
                {currency}{(summary?.accheTotal || 0).toLocaleString()}
              </Text>
              <Text style={styles.natureMetricPct}>
                {(summary?.totalSpent || 0) > 0
                  ? `${Math.round(((summary?.accheTotal || 0) / (summary?.totalSpent || 1)) * 100)}%`
                  : '0%'}
              </Text>
            </View>

            <View style={styles.natureMetricDivider} />

            <View style={styles.natureMetricCol}>
              <View style={styles.natureMetricLabelRow}>
                <View style={[styles.natureDotIndicator, { backgroundColor: theme.colors.danger }]} />
                <Text style={styles.natureMetricLabel}>Faltu Kharch</Text>
              </View>
              <Text style={[styles.natureMetricVal, { color: theme.colors.danger }]}>
                {currency}{(summary?.faltuTotal || 0).toLocaleString()}
              </Text>
              <Text style={styles.natureMetricPct}>
                {(summary?.totalSpent || 0) > 0
                  ? `${Math.round(((summary?.faltuTotal || 0) / (summary?.totalSpent || 1)) * 100)}%`
                  : '0%'}
              </Text>
            </View>
          </View>
        </GlassCard>

        {/* 6-Month Spending Trend Bar Chart */}
        <GlassCard style={{ marginHorizontal: theme.spacing['2xl'], marginBottom: theme.spacing.lg }}>
          <View style={styles.chartCardHeader}>
            <View>
              <Text style={styles.sectionTitle}>6-Month Trend</Text>
              <Text style={styles.chartCardSubtitle}>Monthly Expense History</Text>
            </View>
          </View>

          {monthlyBarData.length > 0 ? (
            <View style={styles.barChartWrapper}>
              <BarChart
                data={monthlyBarData}
                barWidth={22}
                spacing={Math.max(12, Math.floor((SCREEN_WIDTH - 200) / 6))}
                initialSpacing={12}
                roundedTop
                roundedBottom
                hideRules
                xAxisThickness={1}
                yAxisThickness={0}
                xAxisColor={theme.colors.border}
                yAxisTextStyle={{ color: theme.colors.textTertiary, fontSize: 10 }}
                xAxisLabelTextStyle={{ color: theme.colors.textSecondary, fontSize: 11 }}
                noOfSections={3}
                maxValue={chartMaxVal}
                height={140}
                isAnimated
              />
            </View>
          ) : (
            <View style={styles.emptyChartContainer}>
              <Text style={styles.emptyText}>No trend data available</Text>
            </View>
          )}
        </GlassCard>

        {/* Analytical Activity Feed */}
        <GlassCard style={{ marginHorizontal: theme.spacing['2xl'], marginBottom: theme.spacing.lg }}>
          <View style={styles.recentHeader}>
            <View style={styles.recentTitleRow}>
              <Text style={styles.sectionTitle}>Recent Activity</Text>
              {activityStats.count > 0 && (
                <View style={styles.activityBadge}>
                  <Text style={styles.activityBadgeText}>{activityStats.count} in period</Text>
                </View>
              )}
            </View>
            <TouchableOpacity onPress={() => router.push('/transactions/history' as any)}>
              <Text style={styles.seeAll}>All History ›</Text>
            </TouchableOpacity>
          </View>

          {/* Micro-metrics Strip */}
          {activityStats.count > 0 && (
            <View style={styles.metricsStrip}>
              <View style={styles.metricItem}>
                <Text style={styles.metricLabel}>Total Spent</Text>
                <Text style={styles.metricValue}>
                  {currency}
                  {activityStats.total.toLocaleString(undefined, {
                    maximumFractionDigits: 0,
                  })}
                </Text>
              </View>
              <View style={styles.metricDivider} />
              <View style={styles.metricItem}>
                <Text style={styles.metricLabel}>Avg / Tx</Text>
                <Text style={styles.metricValue}>
                  {currency}
                  {activityStats.avg.toLocaleString(undefined, {
                    maximumFractionDigits: 0,
                  })}
                </Text>
              </View>
              <View style={styles.metricDivider} />
              <View style={styles.metricItem}>
                <Text style={styles.metricLabel}>Highest</Text>
                <Text style={[styles.metricValue, { color: theme.colors.primary }]}>
                  {currency}
                  {activityStats.highest.toLocaleString(undefined, {
                    maximumFractionDigits: 0,
                  })}
                </Text>
              </View>
            </View>
          )}

          {/* Activity List */}
          <View style={styles.recentList}>
            {activityStats.topRecent.length > 0 ? (
              activityStats.topRecent.map((t, idx) => {
                const category = categories.find((c) => c.id === t.categoryId);
                const card = cards.find((c) => c.id === t.cardId);

                return (
                  <TouchableOpacity
                    key={t.id}
                    style={[
                      styles.recentTxRow,
                      idx === activityStats.topRecent.length - 1 && { borderBottomWidth: 0 },
                    ]}
                    onPress={() => router.push(`/transactions/${t.id}` as any)}
                    activeOpacity={0.7}
                  >
                    {/* Category Icon Badge */}
                    <View
                      style={[
                        styles.recentTxIconContainer,
                        {
                          backgroundColor: category?.color
                            ? category.color + '1A'
                            : theme.colors.accentSoft,
                        },
                      ]}
                    >
                      <Text style={styles.recentTxIcon}>{category?.icon || '📦'}</Text>
                    </View>

                    {/* Center details */}
                    <View style={styles.recentTxDetails}>
                      <Text style={styles.recentTxParticular} numberOfLines={1}>
                        {t.particular}
                      </Text>

                      <View style={styles.txTagRow}>
                        <Text style={styles.categoryChipText}>
                          {category?.name || 'Expense'}
                        </Text>
                        {card && (
                          <View style={styles.cardChip}>
                            <View
                              style={[
                                styles.cardChipDot,
                                {
                                  backgroundColor:
                                    card.appearance?.gradientStart || theme.colors.primary,
                                },
                              ]}
                            />
                            <Text style={styles.cardChipText} numberOfLines={1}>
                              {card.cardName}
                              {card.lastFourDigits ? ` ••${card.lastFourDigits}` : ''}
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>

                    {/* Right Amount & Date */}
                    <View style={styles.recentTxAmounts}>
                      <Text style={styles.recentTxAmount}>
                        - {currency}
                        {t.amount.toLocaleString(undefined, {
                          minimumFractionDigits: 0,
                          maximumFractionDigits: 2,
                        })}
                      </Text>
                      <Text style={styles.recentTxDate}>
                        {formatTxRelativeDate(t.transactionDate)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })
            ) : (
              <View style={styles.emptyContainer}>
                <IconReceipt size={28} color={theme.colors.textTertiary} />
                <Text style={styles.emptyTitleText}>No transactions in this period</Text>
                <Text style={styles.emptyText}>Tap + on Home to log an expense</Text>
              </View>
            )}
          </View>
        </GlassCard>
      </ScrollView>
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => {
  const bottomInset = insets.bottom;
  const bottomPadding =
    bottomInset > 0
      ? bottomInset + (Platform.OS === 'android' ? 6 : 0)
      : Platform.OS === 'ios'
      ? 24
      : 16;
  const tabBarHeight = 58 + bottomPadding;

  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0,
    30
  );

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: 'transparent',
    },
    heroLabel: {
      fontSize: theme.typography.sizes.sm,
      color: theme.colors.textSecondary,
      fontFamily: theme.fonts.medium,
      marginBottom: 4,
    },
    heroSplitBar: {
      flexDirection: 'row',
      height: 6,
      borderRadius: 3,
      overflow: 'hidden',
      marginTop: theme.spacing.lg,
      gap: 2,
    },
    heroSplitAcche: {
      backgroundColor: theme.colors.secondary,
      borderRadius: 3,
    },
    heroSplitFaltu: {
      backgroundColor: theme.colors.danger,
      borderRadius: 3,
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
      marginBottom: theme.spacing.md,
    },
    title: {
      fontFamily: theme.fonts.bold,
      fontSize: theme.typography.sizes['2xl'],
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.text,
    },
    subtitle: {
      fontSize: theme.typography.sizes.xs,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    profileIcon: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: theme.colors.glass,
      borderWidth: 1,
      borderColor: theme.colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    filterSection: {
      marginBottom: theme.spacing.sm,
    },
    filterScrollContent: {
      paddingHorizontal: theme.spacing['2xl'],
      gap: theme.spacing.sm,
    },
    filterChip: {
      backgroundColor: theme.colors.glass,
      borderWidth: 1,
      borderColor: theme.colors.border,
      paddingVertical: 7,
      paddingHorizontal: theme.spacing.lg,
      borderRadius: theme.radii.full,
    },
    filterChipActive: {
      backgroundColor: theme.colors.primary,
      borderColor: theme.colors.primary,
    },
    filterChipText: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: '600',
      color: theme.colors.textSecondary,
    },
    filterChipTextActive: {
      color: '#FFFFFF',
    },
    cardFilterSection: {
      marginBottom: theme.spacing.lg,
    },
    cardFilterScrollContent: {
      paddingHorizontal: theme.spacing['2xl'],
      gap: theme.spacing.sm,
    },
    cardPill: {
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
    cardPillActive: {
      backgroundColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
      borderColor: theme.colors.primary,
    },
    cardPillDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
    },
    cardPillText: {
      fontSize: 11,
      fontWeight: '500',
      color: theme.colors.textSecondary,
    },
    cardPillTextActive: {
      color: theme.colors.primary,
      fontWeight: '600',
    },
    sectionTitle: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: '700',
      color: theme.colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    cardTotalsCard: {
      backgroundColor: theme.colors.glass,
      marginHorizontal: theme.spacing['2xl'],
      borderRadius: theme.radii.xl,
      padding: theme.spacing.xl,
      marginBottom: theme.spacing.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      ...theme.shadows.sm,
    },
    cardTotalsHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: theme.spacing.md,
    },
    cardTotalsTotalAmount: {
      fontSize: theme.typography.sizes.md,
      fontWeight: '700',
      color: theme.colors.text,
    },
    cardTotalsList: {},
    cardTotalRowGroup: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
      paddingVertical: theme.spacing.sm,
    },
    cardTotalRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    cardTotalName: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: '600',
      color: theme.colors.text,
      marginBottom: 4,
    },
    cardTotalAmount: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: '700',
      color: theme.colors.text,
    },
    cardPercentText: {
      fontSize: 10,
      color: theme.colors.textTertiary,
    },
    progressBarBg: {
      height: 4,
      backgroundColor: theme.isDark ? theme.colors.glassStrong : theme.colors.glassStrong,
      borderRadius: 2,
      overflow: 'hidden',
      marginTop: 2,
    },
    progressBarFill: {
      height: 4,
      borderRadius: 2,
    },
    addonList: {
      marginTop: theme.spacing.xs,
      paddingLeft: theme.spacing.md,
    },
    addonRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 2,
    },
    addonTotalName: {
      fontSize: theme.typography.sizes.xs,
      color: theme.colors.textTertiary,
      flex: 1,
    },
    addonTotalAmount: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: '500',
      color: theme.colors.textSecondary,
    },
    overviewCard: {
      backgroundColor: theme.colors.glass,
      marginHorizontal: theme.spacing['2xl'],
      borderRadius: theme.radii.xl,
      padding: theme.spacing.xl,
      marginBottom: theme.spacing.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      ...theme.shadows.sm,
    },
    overviewHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: theme.spacing.lg,
    },
    overviewSubtitle: {
      fontSize: 11,
      color: theme.colors.textTertiary,
      marginTop: 1,
    },
    toggleContainer: {
      flexDirection: 'row',
      backgroundColor: theme.colors.background,
      borderRadius: theme.radii.full,
      padding: 2,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    toggleBtn: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: theme.radii.full,
    },
    toggleBtnActive: {
      backgroundColor: theme.colors.primary,
    },
    toggleBtnText: {
      fontSize: 11,
      fontWeight: '600',
      color: theme.colors.textSecondary,
    },
    toggleBtnTextActive: {
      color: '#FFFFFF',
    },
    overviewContent: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    chartContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    donutWrapper: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    centerLabel: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    centerLabelAmount: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.colors.text,
    },
    centerLabelText: {
      fontSize: 9,
      color: theme.colors.textTertiary,
    },
    legendContainer: {
      flex: 1.1,
      paddingLeft: theme.spacing.sm,
    },
    legendRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 6,
    },
    legendLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      marginRight: 4,
    },
    legendDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      marginRight: 6,
    },
    legendName: {
      fontSize: 11,
      color: theme.colors.textSecondary,
      flex: 1,
    },
    legendAmount: {
      fontSize: 11,
      fontWeight: '600',
      color: theme.colors.text,
    },
    chartCard: {
      backgroundColor: theme.colors.glass,
      marginHorizontal: theme.spacing['2xl'],
      borderRadius: theme.radii.xl,
      padding: theme.spacing.xl,
      marginBottom: theme.spacing.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      ...theme.shadows.sm,
    },
    chartCardHeader: {
      marginBottom: theme.spacing.md,
    },
    chartCardSubtitle: {
      fontSize: 11,
      color: theme.colors.textTertiary,
      marginTop: 1,
    },
    barChartWrapper: {
      alignItems: 'center',
      marginTop: 8,
      paddingTop: 18,
      overflow: 'visible',
    },
    emptyChartContainer: {
      paddingVertical: theme.spacing['2xl'],
      alignItems: 'center',
    },
    recentSection: {
      paddingHorizontal: theme.spacing['2xl'],
    },
    recentHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: theme.spacing.sm,
    },
    recentTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.sm,
    },
    activityBadge: {
      backgroundColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
      borderRadius: theme.radii.full,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    activityBadgeText: {
      color: theme.colors.primary,
      fontSize: 10,
      fontWeight: '700',
    },
    seeAll: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: '600',
      color: theme.colors.primary,
    },
    metricsStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-around',
      backgroundColor: theme.colors.glass,
      borderRadius: theme.radii.lg,
      paddingVertical: theme.spacing.md,
      paddingHorizontal: theme.spacing.sm,
      marginBottom: theme.spacing.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      ...theme.shadows.sm,
    },
    metricItem: {
      alignItems: 'center',
      flex: 1,
    },
    metricLabel: {
      fontSize: 10,
      color: theme.colors.textTertiary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginBottom: 2,
    },
    metricValue: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: '700',
      color: theme.colors.text,
    },
    metricDivider: {
      width: 1,
      height: 22,
      backgroundColor: theme.colors.border,
    },
    recentList: {
      backgroundColor: theme.colors.glass,
      borderRadius: theme.radii.xl,
      paddingHorizontal: theme.spacing.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      ...theme.shadows.sm,
    },
    recentTxRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: theme.spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
    },
    recentTxIconContainer: {
      width: 38,
      height: 38,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: theme.spacing.md,
    },
    recentTxIcon: {
      fontSize: 18,
    },
    recentTxDetails: {
      flex: 1,
      marginRight: theme.spacing.sm,
    },
    recentTxParticular: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: '600',
      color: theme.colors.text,
      marginBottom: 3,
    },
    txTagRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flexWrap: 'wrap',
    },
    categoryChipText: {
      fontSize: 10,
      color: theme.colors.textSecondary,
      fontWeight: '500',
    },
    cardChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: theme.isDark ? 'rgba(255, 255, 255, 0.06)' : theme.colors.glass,
      borderRadius: 4,
      paddingHorizontal: 5,
      paddingVertical: 1,
    },
    cardChipDot: {
      width: 5,
      height: 5,
      borderRadius: 2.5,
    },
    cardChipText: {
      fontSize: 9,
      color: theme.colors.textSecondary,
      fontWeight: '600',
    },
    recentTxAmounts: {
      alignItems: 'flex-end',
    },
    recentTxAmount: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: '700',
      color: theme.colors.text,
      marginBottom: 2,
    },
    recentTxDate: {
      fontSize: 10,
      color: theme.colors.textTertiary,
      fontWeight: '500',
    },
    natureRatioBadge: {
      backgroundColor: theme.isDark ? theme.colors.positiveSoft : theme.colors.positiveSoft,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: theme.radii.full,
      borderWidth: 1,
      borderColor: theme.isDark ? theme.colors.positiveSoft : theme.colors.positiveSoft,
    },
    natureRatioText: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.colors.secondary,
    },
    natureSplitBarContainer: {
      height: 10,
      flexDirection: 'row',
      borderRadius: 5,
      overflow: 'hidden',
      backgroundColor: theme.colors.border,
      marginVertical: theme.spacing.md,
      gap: 2,
    },
    natureSplitBarAcche: {
      backgroundColor: theme.colors.secondary,
      borderRadius: 4,
    },
    natureSplitBarFaltu: {
      backgroundColor: theme.colors.danger,
      borderRadius: 4,
    },
    natureMetricsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-around',
      paddingTop: theme.spacing.sm,
    },
    natureMetricCol: {
      flex: 1,
      alignItems: 'center',
    },
    natureMetricLabelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      marginBottom: 3,
    },
    natureDotIndicator: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
    },
    natureMetricLabel: {
      fontSize: 11,
      color: theme.colors.textSecondary,
      fontWeight: '500',
    },
    natureMetricVal: {
      fontSize: theme.typography.sizes.md,
      fontWeight: '700',
      marginBottom: 1,
    },
    natureMetricPct: {
      fontSize: 10,
      color: theme.colors.textTertiary,
      fontWeight: '600',
    },
    natureMetricDivider: {
      width: 1,
      height: 36,
      backgroundColor: theme.colors.border,
    },
    emptyContainer: {
      paddingVertical: theme.spacing['2xl'],
      alignItems: 'center',
      gap: 4,
    },
    emptyTitleText: {
      color: theme.colors.text,
      fontSize: theme.typography.sizes.sm,
      fontWeight: '600',
      marginTop: 6,
    },
    emptyText: {
      color: theme.colors.textSecondary,
      fontSize: 11,
    },
  });
};


