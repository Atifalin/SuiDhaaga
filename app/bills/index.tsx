import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useBillsStore } from '@/src/store/bills';
import { useSettingsStore } from '@/src/store/settings';
import { Button, EmptyState, GlassCard, ScreenHeader, SegmentedControl } from '@/src/components/ui';
import { formatDisplayDate } from '@/src/utils/dates';
import { BillKind } from '@/src/types';

const KIND_ICON: Record<BillKind, string> = {
  rent: '🏠', electricity: '⚡', phone: '📱', internet: '🌐', subscription: '▶️', emi: '💳', custom: '📦',
};

export default function BillsScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const { bills, loadAll } = useBillsStore();
  const { settings } = useSettingsStore();
  const [tab, setTab] = useState<'upcoming' | 'all' | 'inactive'>('upcoming');

  useFocusEffect(useCallback(() => { void loadAll(); }, []));

  const active = bills.filter((b) => b.active);
  const stats = useMemo(() => ({
    overdue: active.filter((b) => (b.daysUntilDue ?? 1) < 0).length,
    today: active.filter((b) => b.daysUntilDue === 0).length,
    week: active.filter((b) => (b.daysUntilDue ?? 99) >= 0 && (b.daysUntilDue ?? 99) <= 7).length,
    month: active.filter((b) => (b.daysUntilDue ?? 99) >= 0 && (b.daysUntilDue ?? 99) <= 30).length,
  }), [active]);

  const visible = bills.filter((bill) => {
    if (tab === 'inactive') return !bill.active;
    if (!bill.active) return false;
    if (tab === 'upcoming') return !!bill.occurrence;
    return true;
  }).sort((a, b) => (a.daysUntilDue ?? 999) - (b.daysUntilDue ?? 999));

  return (
    <View style={styles.container}>
      <ScreenHeader title="Bills & Renewals" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.statsRow}>
          {[
            ['Overdue', stats.overdue, theme.colors.danger],
            ['Today', stats.today, theme.colors.warning],
            ['This week', stats.week, theme.colors.primary],
            ['This month', stats.month, theme.colors.secondary],
          ].map(([label, value, color]) => (
            <GlassCard key={String(label)} style={styles.statCard}>
              <Text style={[styles.statValue, { color: color as string }]}>{String(value)}</Text>
              <Text style={styles.statLabel}>{String(label)}</Text>
            </GlassCard>
          ))}
        </View>

        <Button label="+ Add bill reminder" onPress={() => router.push('/bills/add' as any)} style={styles.addButton} />
        <SegmentedControl
          options={[{ label: 'Upcoming', value: 'upcoming' }, { label: 'All', value: 'all' }, { label: 'Inactive', value: 'inactive' }]}
          value={tab}
          onChange={(v) => setTab(v as typeof tab)}
        />

        {visible.length === 0 ? (
          <EmptyState title="No bill reminders" subtitle="Add rent, electricity, phone recharge, internet, subscriptions or EMIs with recurring reminders and optional calendar sync." />
        ) : visible.map((bill) => {
          const overdue = (bill.daysUntilDue ?? 1) < 0;
          return (
            <TouchableOpacity key={bill.id} activeOpacity={0.85} onPress={() => router.push(`/bills/${bill.id}` as any)}>
              <GlassCard style={styles.billCard}>
                <View style={styles.iconCircle}><Text style={styles.icon}>{KIND_ICON[bill.kind]}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.billName}>{bill.name}</Text>
                  <Text style={styles.billSub}>
                    {bill.amount != null ? `${settings.currency}${bill.amount.toLocaleString('en-IN')} · ` : 'Variable amount · '}{bill.recurrence === 'custom' ? `every ${bill.interval} days` : bill.recurrence}
                  </Text>
                  {bill.occurrence && (
                    <Text style={[styles.dueText, overdue && { color: theme.colors.danger }]}>
                      {overdue ? `Overdue by ${Math.abs(bill.daysUntilDue ?? 0)}d` : bill.daysUntilDue === 0 ? 'Due today' : `Due in ${bill.daysUntilDue}d`} · {formatDisplayDate(bill.occurrence.dueDate, settings.dateFormat)}
                    </Text>
                  )}
                </View>
                {bill.calendarSyncEnabled && <Text style={styles.calendarMark}>📅</Text>}
              </GlassCard>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  content: { paddingHorizontal: theme.spacing['2xl'], paddingBottom: insets.bottom + 40 },
  statsRow: { flexDirection: 'row', gap: theme.spacing.sm, marginBottom: theme.spacing.md },
  statCard: { flex: 1, alignItems: 'center', paddingVertical: theme.spacing.md },
  statValue: { fontSize: theme.typography.sizes.xl, fontWeight: '700' },
  statLabel: { fontSize: theme.typography.sizes.xs, color: theme.colors.textSecondary, marginTop: 2 },
  addButton: { marginVertical: theme.spacing.md },
  billCard: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, padding: theme.spacing.md, marginTop: theme.spacing.md },
  iconCircle: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.accentSoft },
  icon: { fontSize: 20 },
  billName: { fontSize: theme.typography.sizes.md, fontWeight: '700', color: theme.colors.text },
  billSub: { fontSize: theme.typography.sizes.xs, color: theme.colors.textSecondary, marginTop: 2 },
  dueText: { fontSize: theme.typography.sizes.sm, color: theme.colors.textSecondary, marginTop: 5, fontWeight: '600' },
  calendarMark: { fontSize: 16 },
});
