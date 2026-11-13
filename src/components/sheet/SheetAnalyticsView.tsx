import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { SheetCycle, SheetCreditCard } from '@/src/types/sheet';
import { EXCEL_COLORS, useExcelColors } from '@/src/constants/excelTheme';
import { computeSheetAnalytics, formatRupee } from '@/src/utils/sheetFormatters';

interface SheetAnalyticsViewProps {
  activeCycle: SheetCycle;
  cards: SheetCreditCard[];
  currencySymbol?: string;
}

export const SheetAnalyticsView: React.FC<SheetAnalyticsViewProps> = ({
  activeCycle,
  cards,
  currencySymbol = '₹',
}) => {
  const C = useExcelColors();
  const styles = getStyles(C);
  const analytics = useMemo(() => {
    return computeSheetAnalytics(activeCycle, cards);
  }, [activeCycle, cards]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
      {/* 1. Grand Total Hero Card */}
      <View style={styles.grandTotalCard}>
        <Text style={styles.grandTotalLabel}>Grand Total (Active Cycle)</Text>
        <Text style={styles.grandTotalAmount}>
          {formatRupee(analytics?.grandTotal || 0, true, currencySymbol)}
        </Text>
        <Text style={styles.cycleSubText}>
          {activeCycle?.name || 'Active Cycle'} • {Array.isArray(activeCycle?.dates) ? activeCycle.dates.length : 0} Days
        </Text>
      </View>

      {/* 2. Top Highlights Row */}
      <View style={styles.highlightsRow}>
        <View style={styles.highlightCard}>
          <Text style={styles.highlightEmoji}>👤</Text>
          <Text style={styles.highlightLabel}>Top Spender</Text>
          <Text style={styles.highlightValue}>
            {analytics?.topSpender ? analytics.topSpender.holder : 'None'}
          </Text>
          <Text style={styles.highlightSub}>
            {analytics?.topSpender ? formatRupee(analytics.topSpender.total, false, currencySymbol) : '-'}
          </Text>
        </View>

        <View style={styles.highlightCard}>
          <Text style={styles.highlightEmoji}>📅</Text>
          <Text style={styles.highlightLabel}>Peak Spending Day</Text>
          <Text style={styles.highlightValue}>
            {analytics?.topDay ? analytics.topDay.date : 'None'}
          </Text>
          <Text style={styles.highlightSub}>
            {analytics?.topDay ? formatRupee(analytics.topDay.total, false, currencySymbol) : '-'}
          </Text>
        </View>
      </View>

      {/* 3. Breakdown by Bank */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>🏦 Spending by Bank</Text>
        <View style={styles.breakdownList}>
          {(analytics?.bankBreakdown || []).map((b) => (
            <View key={`bank-b-${b.bank}`} style={styles.breakdownRow}>
              <View style={styles.breakdownInfo}>
                <Text style={styles.breakdownName}>{b.bank}</Text>
                <Text style={styles.breakdownCount}>
                  {b.count} expenses ({b.percentage.toFixed(1)}%)
                </Text>
              </View>
              <Text style={styles.breakdownAmount}>
                {formatRupee(b.total, true, currencySymbol)}
              </Text>
            </View>
          ))}
          {analytics.bankBreakdown.length === 0 && (
            <Text style={styles.emptyText}>No expenses recorded yet.</Text>
          )}
        </View>
      </View>

      {/* 4. Breakdown by Cardholder */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>👥 Spending by Cardholder</Text>
        <View style={styles.breakdownList}>
          {(analytics?.holderBreakdown || []).map((h) => (
            <View key={`holder-b-${h.holder}`} style={styles.breakdownRow}>
              <View style={styles.breakdownInfo}>
                <Text style={styles.breakdownName}>{h.holder}</Text>
                <Text style={styles.breakdownCount}>
                  {h.count} expenses ({(h.percentage || 0).toFixed(1)}%)
                </Text>
              </View>
              <Text style={styles.breakdownAmount}>
                {formatRupee(h.total, true, currencySymbol)}
              </Text>
            </View>
          ))}
          {(!analytics?.holderBreakdown || analytics.holderBreakdown.length === 0) && (
            <Text style={styles.emptyText}>No expenses recorded yet.</Text>
          )}
        </View>
      </View>

      {/* 5. Breakdown by Card Variant */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>💳 Spending by Card Variant</Text>
        <View style={styles.breakdownList}>
          {(analytics?.variantBreakdown || []).map((v, idx) => (
            <View key={`var-b-${v.variant}-${idx}`} style={styles.breakdownRow}>
              <View style={styles.breakdownInfo}>
                <Text style={styles.breakdownName}>{v.variant}</Text>
                <Text style={styles.breakdownCount}>{v.bank} • {(v.percentage || 0).toFixed(1)}%</Text>
              </View>
              <Text style={styles.breakdownAmount}>
                {formatRupee(v.total, true, currencySymbol)}
              </Text>
            </View>
          ))}
          {(!analytics?.variantBreakdown || analytics.variantBreakdown.length === 0) && (
            <Text style={styles.emptyText}>No expenses recorded yet.</Text>
          )}
        </View>
      </View>
    </ScrollView>
  );
};

const getStyles = (C: typeof EXCEL_COLORS) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  grandTotalCard: {
    backgroundColor: '#0F3876',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginBottom: 14,
    shadowColor: '#0F3876',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  grandTotalLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.8)',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  grandTotalAmount: {
    fontSize: 32,
    fontWeight: '900',
    color: '#FFFFFF',
    marginVertical: 4,
  },
  cycleSubText: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.7)',
  },
  highlightsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  highlightCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  highlightEmoji: {
    fontSize: 20,
    marginBottom: 4,
  },
  highlightLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
  },
  highlightValue: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 2,
  },
  highlightSub: {
    fontSize: 12,
    fontWeight: '700',
    color: C.primary,
    marginTop: 2,
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1E293B',
    marginBottom: 12,
  },
  breakdownList: {
    gap: 10,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  breakdownInfo: {
    flex: 1,
    marginRight: 10,
  },
  breakdownName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  breakdownCount: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  breakdownAmount: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  emptyText: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
    paddingVertical: 10,
  },
});
