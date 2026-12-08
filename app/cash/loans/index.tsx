import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useLoansStore } from '@/src/store/loans';
import { useSettingsStore } from '@/src/store/settings';
import { AmountText, Button, EmptyState, GlassCard, ScreenHeader, SegmentedControl } from '@/src/components/ui';
import { formatDisplayDate } from '@/src/utils/dates';

export default function LoansDashboardScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const { loans, loadAll } = useLoansStore();
  const { settings } = useSettingsStore();
  const [tab, setTab] = useState<'active' | 'settled' | 'archived'>('active');

  useFocusEffect(useCallback(() => { void loadAll(); }, []));

  const active = loans.filter((l) => l.status === 'active');
  const totals = useMemo(() => ({
    lent: active.filter((l) => l.direction === 'lent').reduce((s, l) => s + l.outstanding, 0),
    borrowed: active.filter((l) => l.direction === 'borrowed').reduce((s, l) => s + l.outstanding, 0),
    overdue: active.filter((l) => (l.daysUntilDue ?? 1) < 0).length,
    dueSoon: active.filter((l) => (l.daysUntilDue ?? 99) >= 0 && (l.daysUntilDue ?? 99) <= 7).length,
  }), [active]);

  const visible = loans.filter((l) => l.status === tab);

  return (
    <View style={styles.container}>
      <ScreenHeader title="Loans" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.statsRow}>
          <GlassCard style={styles.statCard}>
            <Text style={styles.statLabel}>Owed to you</Text>
            <AmountText amount={totals.lent} size="sm" />
          </GlassCard>
          <GlassCard style={styles.statCard}>
            <Text style={styles.statLabel}>You owe</Text>
            <AmountText amount={totals.borrowed} size="sm" />
          </GlassCard>
        </View>
        <View style={styles.statsRow}>
          <GlassCard style={styles.statCard}>
            <Text style={styles.statLabel}>Due soon</Text>
            <Text style={styles.statCount}>{totals.dueSoon}</Text>
          </GlassCard>
          <GlassCard style={styles.statCard}>
            <Text style={styles.statLabel}>Overdue</Text>
            <Text style={[styles.statCount, totals.overdue > 0 && { color: theme.colors.danger }]}>{totals.overdue}</Text>
          </GlassCard>
        </View>

        <Button label="+ Add loan" onPress={() => router.push('/cash/loans/add' as any)} style={styles.addButton} />
        <SegmentedControl
          options={[
            { label: 'Active', value: 'active' },
            { label: 'Settled', value: 'settled' },
            { label: 'Archived', value: 'archived' },
          ]}
          value={tab}
          onChange={(v) => setTab(v as typeof tab)}
        />

        {visible.length === 0 ? (
          <EmptyState
            title={`No ${tab} loans`}
            subtitle="Track money borrowed from or lent to friends and family without affecting your cash or bank balances."
          />
        ) : visible.map((loan) => {
          const overdue = (loan.daysUntilDue ?? 1) < 0;
          return (
            <TouchableOpacity key={loan.id} activeOpacity={0.85} onPress={() => router.push(`/cash/loans/${loan.id}` as any)}>
              <GlassCard style={styles.loanCard}>
                <View style={styles.loanTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.loanName}>{loan.personName}</Text>
                    <Text style={styles.loanSub}>
                      {loan.direction === 'lent' ? 'You lent' : 'You borrowed'} · {loan.daysSinceStart} day{loan.daysSinceStart === 1 ? '' : 's'}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.outstandingLabel}>Outstanding</Text>
                    <Text style={styles.outstanding}>{settings.currency}{loan.outstanding.toLocaleString('en-IN')}</Text>
                  </View>
                </View>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${Math.round(loan.progress * 100)}%` }]} />
                </View>
                <Text style={[styles.dueText, overdue && { color: theme.colors.danger }]}>
                  {loan.dueDate
                    ? `${overdue ? 'Overdue by' : 'Due in'} ${Math.abs(loan.daysUntilDue ?? 0)} day${Math.abs(loan.daysUntilDue ?? 0) === 1 ? '' : 's'} · ${formatDisplayDate(loan.dueDate, settings.dateFormat)}`
                    : 'No due date'}
                </Text>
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
  statLabel: { fontSize: theme.typography.sizes.xs, color: theme.colors.textSecondary, marginBottom: 4 },
  statCount: { fontSize: theme.typography.sizes.xl, fontWeight: '700', color: theme.colors.text },
  addButton: { marginVertical: theme.spacing.md },
  loanCard: { marginTop: theme.spacing.md, padding: theme.spacing.lg },
  loanTop: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing.md },
  loanName: { fontSize: theme.typography.sizes.lg, fontWeight: '700', color: theme.colors.text },
  loanSub: { fontSize: theme.typography.sizes.sm, color: theme.colors.textSecondary, marginTop: 2 },
  outstandingLabel: { fontSize: theme.typography.sizes.xs, color: theme.colors.textTertiary },
  outstanding: { fontSize: theme.typography.sizes.lg, fontWeight: '700', color: theme.colors.text },
  progressTrack: { height: 6, backgroundColor: theme.colors.border, borderRadius: 3, marginTop: theme.spacing.md, overflow: 'hidden' },
  progressFill: { height: 6, backgroundColor: theme.colors.primary, borderRadius: 3 },
  dueText: { marginTop: theme.spacing.sm, fontSize: theme.typography.sizes.sm, color: theme.colors.textSecondary },
});
