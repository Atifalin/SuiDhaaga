import React, { useCallback, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useLoansStore } from '@/src/store/loans';
import { useSettingsStore } from '@/src/store/settings';
import { Button, EmptyState, GlassCard, ScreenHeader, SegmentedControl, Sheet } from '@/src/components/ui';
import { formatDisplayDate, toLocalISODate } from '@/src/utils/dates';
import { LoanEntryKind } from '@/src/types';

const KIND_OPTIONS: { label: string; value: LoanEntryKind }[] = [
  { label: 'Repayment', value: 'payment' },
  { label: 'More loan', value: 'addition' },
  { label: 'Forgive', value: 'forgiveness' },
  { label: 'Adjust', value: 'adjustment' },
];

export default function LoanDetailScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { loans, entries, loadAll, addEntry, settleLoan, writeOffLoan, archiveLoan, removeLoan } = useLoansStore();
  const { settings } = useSettingsStore();
  const loan = loans.find((l) => l.id === id);

  const [entryVisible, setEntryVisible] = useState(false);
  const [kind, setKind] = useState<LoanEntryKind>('payment');
  const [amount, setAmount] = useState('');
  const [entryDate, setEntryDate] = useState(toLocalISODate(new Date()));
  const [notes, setNotes] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [saving, setSaving] = useState(false);

  useFocusEffect(useCallback(() => { void loadAll(); }, []));

  const timeline = useMemo(() => entries.filter((e) => e.loanId === id), [entries, id]);
  if (!loan) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Loan" />
        <EmptyState title="Loan not found" subtitle="It may have been deleted." />
      </View>
    );
  }

  const netColor = loan.direction === 'lent' ? theme.colors.secondary : theme.colors.warning;
  const directionLine = loan.direction === 'lent'
    ? `${loan.personName} owes you`
    : `You owe ${loan.personName}`;

  const saveEntry = async () => {
    const amt = parseFloat(amount);
    if (!loan || isNaN(amt) || amt === 0 || (kind !== 'adjustment' && amt < 0)) return;
    setSaving(true);
    try {
      await addEntry({ loanId: loan.id, kind, amount: amt, entryDate, notes: notes.trim() || undefined });
      setEntryVisible(false);
      setAmount('');
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  const confirm = (title: string, message: string, action: () => Promise<void>) => {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Confirm', style: 'destructive', onPress: () => void action() },
    ]);
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title={loan.personName} />
      <ScrollView contentContainerStyle={styles.content}>
        <GlassCard style={styles.hero}>
          <Text style={styles.direction}>{directionLine}</Text>
          <Text style={[styles.outstanding, { color: netColor }]}>{settings.currency}{loan.outstanding.toLocaleString('en-IN')}</Text>
          <Text style={styles.heroSub}>outstanding · started {formatDisplayDate(loan.startDate, settings.dateFormat)}</Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.round(loan.progress * 100)}%` }]} />
          </View>
          <Text style={styles.progressText}>{Math.round(loan.progress * 100)}% cleared · {loan.daysSinceStart} day{loan.daysSinceStart === 1 ? '' : 's'} running</Text>
          {loan.dueDate && (
            <Text style={[styles.dueText, (loan.daysUntilDue ?? 1) < 0 && { color: theme.colors.danger }]}>
              {(loan.daysUntilDue ?? 0) < 0 ? 'Overdue by' : 'Due in'} {Math.abs(loan.daysUntilDue ?? 0)} day{Math.abs(loan.daysUntilDue ?? 0) === 1 ? '' : 's'} · {formatDisplayDate(loan.dueDate, settings.dateFormat)}
            </Text>
          )}
        </GlassCard>

        <View style={styles.actionRow}>
          <Button label="+ Entry" onPress={() => setEntryVisible(true)} style={{ flex: 1 }} size="md" />
          <Button label="Edit" variant="secondary" onPress={() => router.push(`/cash/loans/add?id=${loan.id}` as any)} style={{ flex: 1 }} size="md" />
        </View>
        {loan.status === 'active' && (
          <View style={styles.actionRow}>
            <Button label="Settle" variant="secondary" onPress={() => confirm('Mark settled?', 'Use this when the loan is fully resolved.', async () => { await settleLoan(loan.id); })} style={{ flex: 1 }} size="md" />
            <Button label="Write off" variant="secondary" onPress={() => confirm('Write off balance?', 'This adds a forgiveness entry for the remaining amount and settles the loan.', async () => { await writeOffLoan(loan.id); })} style={{ flex: 1 }} size="md" />
          </View>
        )}
        {loan.status === 'settled' && (
          <Button label="Archive loan" variant="secondary" onPress={() => void archiveLoan(loan.id)} size="md" />
        )}

        <Text style={styles.sectionTitle}>Timeline</Text>
        {timeline.length === 0 ? (
          <EmptyState title="No entries yet" subtitle="Repayments, additions, forgiveness and adjustments will appear here." />
        ) : timeline.map((entry) => {
          const negative = entry.kind === 'payment' || entry.kind === 'forgiveness' || (entry.kind === 'adjustment' && entry.amount < 0);
          return (
            <GlassCard key={entry.id} style={styles.entryCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.entryTitle}>{KIND_OPTIONS.find((k) => k.value === entry.kind)?.label || entry.kind}</Text>
                <Text style={styles.entrySub}>{formatDisplayDate(entry.entryDate, settings.dateFormat)}{entry.notes ? ` · ${entry.notes}` : ''}</Text>
              </View>
              <Text style={[styles.entryAmount, { color: negative ? theme.colors.secondary : theme.colors.danger }]}>
                {negative ? '−' : '+'}{settings.currency}{Math.abs(entry.amount).toLocaleString('en-IN')}
              </Text>
            </GlassCard>
          );
        })}

        <Button
          label="Delete loan ledger"
          variant="danger"
          style={{ marginTop: theme.spacing.xl }}
          onPress={() => confirm('Delete loan?', 'This permanently deletes the loan and its timeline. It does not affect cash or bank balances.', async () => {
            await removeLoan(loan.id);
            router.back();
          })}
        />
      </ScrollView>

      <Sheet visible={entryVisible} onClose={() => setEntryVisible(false)} title="Add loan entry">
        <View style={{ gap: theme.spacing.lg }}>
          <SegmentedControl options={KIND_OPTIONS} value={kind} onChange={(v) => setKind(v as LoanEntryKind)} />
          <View>
            <Text style={styles.label}>Amount</Text>
            <TextInput style={styles.input} value={amount} onChangeText={setAmount} placeholder={kind === 'adjustment' ? 'Positive or negative' : '0'} placeholderTextColor={theme.colors.textTertiary} keyboardType={kind === 'adjustment' ? 'default' : 'decimal-pad'} />
          </View>
          <View>
            <Text style={styles.label}>Date</Text>
            <TouchableOpacity style={styles.input} onPress={() => setShowDatePicker(true)}>
              <Text style={styles.inputText}>{formatDisplayDate(entryDate, settings.dateFormat)}</Text>
            </TouchableOpacity>
          </View>
          <View>
            <Text style={styles.label}>Notes</Text>
            <TextInput style={styles.input} value={notes} onChangeText={setNotes} placeholder="Optional" placeholderTextColor={theme.colors.textTertiary} />
          </View>
          <Button label="Add entry" onPress={saveEntry} loading={saving} />
        </View>
      </Sheet>
      {showDatePicker && (
        <DateTimePicker
          value={new Date(`${entryDate}T12:00:00`)}
          mode="date"
          onChange={(_, selected) => {
            setShowDatePicker(false);
            if (selected) setEntryDate(toLocalISODate(selected));
          }}
        />
      )}
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  content: { paddingHorizontal: theme.spacing['2xl'], paddingBottom: insets.bottom + 40 },
  hero: { alignItems: 'center', paddingVertical: theme.spacing.xl, marginBottom: theme.spacing.lg },
  direction: { fontSize: theme.typography.sizes.sm, color: theme.colors.textSecondary },
  outstanding: { fontSize: 38, fontWeight: '700', marginTop: theme.spacing.xs, fontVariant: ['tabular-nums'] },
  heroSub: { fontSize: theme.typography.sizes.xs, color: theme.colors.textTertiary, marginTop: 2 },
  progressTrack: { width: '100%', height: 7, backgroundColor: theme.colors.border, borderRadius: 4, marginTop: theme.spacing.lg, overflow: 'hidden' },
  progressFill: { height: 7, backgroundColor: theme.colors.primary, borderRadius: 4 },
  progressText: { marginTop: theme.spacing.xs, fontSize: theme.typography.sizes.xs, color: theme.colors.textSecondary },
  dueText: { marginTop: theme.spacing.sm, fontSize: theme.typography.sizes.sm, color: theme.colors.textSecondary, fontWeight: '600' },
  actionRow: { flexDirection: 'row', gap: theme.spacing.sm, marginBottom: theme.spacing.sm },
  sectionTitle: { marginTop: theme.spacing.lg, marginBottom: theme.spacing.sm, fontSize: theme.typography.sizes.lg, fontWeight: '700', color: theme.colors.text },
  entryCard: { flexDirection: 'row', alignItems: 'center', padding: theme.spacing.md, marginBottom: theme.spacing.sm, gap: theme.spacing.md },
  entryTitle: { fontSize: theme.typography.sizes.md, fontWeight: '600', color: theme.colors.text },
  entrySub: { fontSize: theme.typography.sizes.xs, color: theme.colors.textSecondary, marginTop: 2 },
  entryAmount: { fontSize: theme.typography.sizes.md, fontWeight: '700', fontVariant: ['tabular-nums'] },
  label: { fontSize: theme.typography.sizes.xs, fontWeight: '600', color: theme.colors.textSecondary, marginBottom: theme.spacing.sm, textTransform: 'uppercase' },
  input: { backgroundColor: theme.colors.glass, borderWidth: 1, borderColor: theme.colors.glassBorder, borderRadius: theme.radii.lg, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md, fontSize: theme.typography.sizes.md, color: theme.colors.text },
  inputText: { fontSize: theme.typography.sizes.md, color: theme.colors.text },
});
