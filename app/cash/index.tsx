import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Platform, StatusBar } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useAccountsStore } from '@/src/store/accounts';
import { useCategoriesStore } from '@/src/store/categories';
import { useSettingsStore } from '@/src/store/settings';
import { AccountEntry } from '@/src/types';
import { ScreenHeader, GlassCard, AmountText, Chip, EmptyState, Sheet, Button } from '@/src/components/ui';
import { IconDollar, IconPlus, IconCreditCard, IconChevronRight } from '@/src/components/common/Icons';
import { formatDisplayDate } from '@/src/utils/dates';

type Filter = 'all' | 'cash' | 'bank' | 'withdrawals';

export default function CashAndBankScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const { accounts, entries, cashOnHand, loadAll } = useAccountsStore();
  const { categories } = useCategoriesStore();
  const { settings } = useSettingsStore();
  const [filter, setFilter] = useState<Filter>('all');
  const [setCashVisible, setSetCashVisible] = useState(false);
  const [cashInput, setCashInput] = useState('');

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [])
  );

  const banks = accounts.filter((a) => a.type === 'bank');
  const monthStart = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  }, []);

  const stats = useMemo(() => {
    const month = entries.filter((e) => e.entryDate >= monthStart);
    const withdrawn = month.filter((e) => e.kind === 'withdrawal').reduce((s, e) => s + e.amount, 0);
    const cashSpent = month.filter((e) => e.kind === 'spend' && e.accountId === 'cash').reduce((s, e) => s + e.amount, 0);
    const bankSpent = month.filter((e) => e.kind === 'spend' && e.accountId !== 'cash').reduce((s, e) => s + e.amount, 0);
    return { withdrawn, cashSpent, bankSpent };
  }, [entries, monthStart]);

  const filtered = useMemo(() => {
    return entries.filter((e) => {
      if (filter === 'cash') return e.accountId === 'cash';
      if (filter === 'bank') return e.accountId !== 'cash';
      if (filter === 'withdrawals') return e.kind === 'withdrawal';
      return true;
    });
  }, [entries, filter]);

  const grouped = useMemo(() => {
    const map = new Map<string, AccountEntry[]>();
    filtered.forEach((e) => {
      const day = e.entryDate.slice(0, 10);
      if (!map.has(day)) map.set(day, []);
      map.get(day)!.push(e);
    });
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? 'Account';
  const categoryFor = (e: AccountEntry) => categories.find((c) => c.id === e.categoryId);

  const setCash = async () => {
    const v = parseFloat(cashInput);
    if (isNaN(v) || v < 0) return;
    await useAccountsStore.getState().setCashOnHand(v);
    setCashInput('');
    setSetCashVisible(false);
  };

  const actions = [
    { label: 'Withdraw', icon: <IconDollar size={18} color="#FFFFFF" />, bg: theme.colors.primary, route: '/cash/add?kind=withdrawal' },
    { label: 'Cash spend', icon: <IconPlus size={18} color="#FFFFFF" />, bg: theme.colors.warning, route: '/cash/add?kind=spend&accountId=cash' },
    { label: 'Bank spend', icon: <IconCreditCard size={18} color="#FFFFFF" />, bg: theme.colors.secondary, route: '/cash/add?kind=spend' },
    { label: 'Account', icon: <IconPlus size={18} color={theme.colors.text} />, bg: theme.colors.glass, route: '/cash/account' },
  ];

  return (
    <View style={styles.container}>
      <ScreenHeader title="Cash & Bank" />
      <ScrollView contentContainerStyle={styles.content}>
        <GlassCard style={styles.hero}>
          <View style={[styles.heroGlow, { backgroundColor: theme.colors.positiveSoft }]} />
          <Text style={styles.heroLabel}>CASH ON HAND</Text>
          <AmountText amount={cashOnHand} size="xl" style={styles.heroAmount} />
          <TouchableOpacity style={styles.setButton} onPress={() => setSetCashVisible(true)}>
            <Text style={styles.setButtonText}>Set</Text>
          </TouchableOpacity>
        </GlassCard>

        <View style={styles.statsRow}>
          {[
            { label: 'Withdrawn', value: stats.withdrawn, color: theme.colors.primary },
            { label: 'Cash spent', value: stats.cashSpent, color: theme.colors.warning },
            { label: 'Bank & UPI', value: stats.bankSpent, color: theme.colors.danger },
          ].map((s) => (
            <GlassCard key={s.label} style={styles.statCard}>
              <View style={[styles.statDot, { backgroundColor: s.color }]} />
              <Text style={styles.statLabel}>{s.label}</Text>
              <AmountText amount={s.value} size="sm" />
            </GlassCard>
          ))}
        </View>

        <View style={styles.actionsRow}>
          {actions.map((a) => (
            <TouchableOpacity key={a.label} style={styles.actionTile} onPress={() => router.push(a.route as any)} activeOpacity={0.8}>
              <View style={[styles.actionIcon, { backgroundColor: a.bg }]}>{a.icon}</View>
              <Text style={styles.actionLabel}>{a.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity style={styles.loansLink} onPress={() => router.push('/cash/loans' as any)} activeOpacity={0.82}>
          <View style={[styles.accountIcon, { backgroundColor: theme.colors.warningSoft }]}>
            <IconDollar size={17} color={theme.colors.warning} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.loansTitle}>Loans</Text>
            <Text style={styles.loansSub}>Separate borrowed/lent ledgers with reminders</Text>
          </View>
          <IconChevronRight size={18} color={theme.colors.textTertiary} />
        </TouchableOpacity>

        {banks.map((acc) => (
          <TouchableOpacity
            key={acc.id}
            style={styles.accountRow}
            onPress={() => router.push(`/cash/account?id=${acc.id}` as any)}
            activeOpacity={0.8}
          >
            <View style={[styles.accountIcon, { backgroundColor: theme.colors.accentSoft }]}>
              <IconCreditCard size={18} color={theme.colors.primary} />
            </View>
            <View style={styles.accountText}>
              <Text style={styles.accountName}>{acc.name}</Text>
              <Text style={styles.accountSub}>
                {acc.bankName || 'Bank'}
                {acc.lastFour ? ` ••${acc.lastFour}` : ''}
                {acc.balance != null && acc.balanceAsOf ? ` · as of ${formatDisplayDate(acc.balanceAsOf, settings.dateFormat)}` : ''}
              </Text>
            </View>
            {acc.balance != null ? (
              <AmountText amount={acc.balance} size="sm" />
            ) : (
              <Text style={styles.accountUnknown}>Set balance</Text>
            )}
            <IconChevronRight size={16} color={theme.colors.textTertiary} />
          </TouchableOpacity>
        ))}

        <View style={styles.filterRow}>
          {(['all', 'cash', 'bank', 'withdrawals'] as Filter[]).map((f) => (
            <Chip
              key={f}
              label={f === 'all' ? 'All' : f === 'cash' ? 'Cash' : f === 'bank' ? 'Bank' : 'Withdrawals'}
              selected={filter === f}
              onPress={() => setFilter(f)}
            />
          ))}
        </View>

        {grouped.length === 0 && (
          <EmptyState
            icon={<IconDollar size={24} color={theme.colors.textTertiary} />}
            title="No entries yet"
            subtitle="Withdrawals and cash spends will appear here"
          />
        )}

        {grouped.map(([day, dayEntries]) => (
          <View key={day} style={styles.dayGroup}>
            <Text style={styles.dayHeader}>{formatDisplayDate(day, settings.dateFormat)}</Text>
            <GlassCard>
              {dayEntries.map((e, i) => {
                const cat = categoryFor(e);
                const isWithdrawal = e.kind === 'withdrawal';
                const amountColor = e.kind === 'adjustment'
                  ? (e.amount >= 0 ? theme.colors.secondary : theme.colors.danger)
                  : isWithdrawal
                    ? theme.colors.primary
                    : theme.colors.text;
                return (
                  <TouchableOpacity
                    key={e.id}
                    style={[styles.entryRow, i < dayEntries.length - 1 && styles.entryBorder]}
                    onPress={() => router.push(`/cash/add?kind=${isWithdrawal ? 'withdrawal' : 'spend'}&id=${e.id}` as any)}
                  >
                    <View
                      style={[
                        styles.entryIcon,
                        { backgroundColor: isWithdrawal ? theme.colors.positiveSoft : e.kind === 'adjustment' ? theme.colors.warningSoft : theme.colors.accentSoft },
                      ]}
                    >
                      {cat?.icon ? (
                        <Text style={styles.entryIconEmoji}>{cat.icon}</Text>
                      ) : (
                        <IconDollar size={16} color={isWithdrawal ? theme.colors.secondary : e.kind === 'adjustment' ? theme.colors.warning : theme.colors.primary} />
                      )}
                    </View>
                    <View style={styles.entryText}>
                      <Text style={styles.entryTitle}>{e.particular}</Text>
                      <Text style={styles.entrySub}>
                        {isWithdrawal ? `Withdrawal · ${accountName(e.accountId)}` : accountName(e.accountId)}
                        {cat ? ` · ${cat.name}` : ''}
                      </Text>
                    </View>
                    <Text style={[styles.entryAmount, { color: amountColor }]}>
                      {e.kind === 'adjustment' ? (e.amount >= 0 ? '+' : '−') : isWithdrawal ? '+' : '−'}
                      {settings.currency}{e.amount.toLocaleString('en-IN')}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </GlassCard>
          </View>
        ))}
      </ScrollView>

      <Sheet visible={setCashVisible} onClose={() => setSetCashVisible(false)} title="Cash on hand">
        <Text style={styles.sheetLabel}>How much cash do you have right now?</Text>
        <View style={{ gap: 8 }}>
          <TextInput
            style={styles.input}
            value={cashInput}
            onChangeText={setCashInput}
            placeholder="0"
            placeholderTextColor={theme.colors.textTertiary}
            keyboardType="decimal-pad"
          />
          <Button label="Set cash on hand" onPress={setCash} />
        </View>
      </Sheet>
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: {
    paddingHorizontal: theme.spacing['2xl'],
    paddingBottom: insets.bottom + 40,
  },
  hero: {
    alignItems: 'center',
    paddingVertical: theme.spacing['2xl'],
    marginBottom: theme.spacing.lg,
    overflow: 'hidden',
  },
  heroGlow: {
    position: 'absolute',
    top: -60,
    right: -40,
    width: 180,
    height: 180,
    borderRadius: 90,
    opacity: 0.7,
  },
  heroLabel: {
    fontSize: theme.typography.sizes.xs,
    fontWeight: '600',
    color: theme.colors.textSecondary,
    letterSpacing: 1,
    marginBottom: theme.spacing.xs,
  },
  heroAmount: { marginBottom: theme.spacing.md },
  setButton: {
    paddingHorizontal: theme.spacing.xl,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.radii.full,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    backgroundColor: theme.colors.accentSoft,
  },
  setButtonText: { color: theme.colors.ink, fontWeight: '600', fontSize: theme.typography.sizes.sm },
  statsRow: { flexDirection: 'row', gap: theme.spacing.sm, marginBottom: theme.spacing.lg },
  statCard: { flex: 1, alignItems: 'center', paddingVertical: theme.spacing.md },
  statDot: { width: 6, height: 6, borderRadius: 3, marginBottom: 4 },
  statLabel: { fontSize: theme.typography.sizes.xs, color: theme.colors.textSecondary, marginBottom: 4 },
  actionsRow: { flexDirection: 'row', gap: theme.spacing.sm, marginBottom: theme.spacing.lg },
  actionTile: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.radii.lg,
    paddingVertical: theme.spacing.md,
    gap: 6,
  },
  actionIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { fontSize: 11, color: theme.colors.text, fontWeight: '500' },
  loansLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.radii.lg,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.lg,
  },
  loansTitle: { fontSize: theme.typography.sizes.md, color: theme.colors.text, fontWeight: '700' },
  loansSub: { fontSize: theme.typography.sizes.xs, color: theme.colors.textSecondary, marginTop: 2 },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.radii.lg,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    gap: theme.spacing.md,
  },
  accountIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  accountText: { flex: 1 },
  accountName: { fontSize: theme.typography.sizes.md, color: theme.colors.text, fontWeight: '600' },
  accountSub: { fontSize: theme.typography.sizes.xs, color: theme.colors.textSecondary, marginTop: 2 },
  accountUnknown: { fontSize: theme.typography.sizes.xs, color: theme.colors.primary, fontWeight: '500' },
  filterRow: { flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.sm, marginBottom: theme.spacing.md },
  dayGroup: { marginBottom: theme.spacing.lg },
  dayHeader: {
    fontSize: theme.typography.sizes.xs,
    fontWeight: '600',
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  entryRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: theme.spacing.md, gap: theme.spacing.md },
  entryBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.border },
  entryIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  entryIconEmoji: { fontSize: 15 },
  entryText: { flex: 1, marginRight: theme.spacing.md },
  entryTitle: { fontSize: theme.typography.sizes.md, color: theme.colors.text, fontWeight: '500' },
  entrySub: { fontSize: theme.typography.sizes.xs, color: theme.colors.textSecondary, marginTop: 2 },
  entryAmount: { fontSize: theme.typography.sizes.md, fontWeight: '600', fontVariant: ['tabular-nums'] },
  sheetLabel: { fontSize: theme.typography.sizes.sm, color: theme.colors.textSecondary, marginBottom: theme.spacing.md },
  input: {
    backgroundColor: theme.colors.background,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.lg,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    fontSize: theme.typography.sizes.lg,
    color: theme.colors.text,
  },
});
