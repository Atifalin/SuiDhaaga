import React, { useCallback, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useBillsStore } from '@/src/store/bills';
import { useCardsStore } from '@/src/store/cards';
import { useAccountsStore } from '@/src/store/accounts';
import { useSettingsStore } from '@/src/store/settings';
import { Button, Chip, EmptyState, GlassCard, ScreenHeader, SegmentedControl, Sheet, SwitchRow } from '@/src/components/ui';
import { formatDisplayDate } from '@/src/utils/dates';
import { BillPaymentMethod } from '@/src/types';
import { openBillCalendarForm } from '@/src/services/calendar';

export default function BillDetailScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bills, occurrences, loadAll, markPaid, skipOccurrence, setBillActive, removeBill } = useBillsStore();
  const { cards, loadCards } = useCardsStore();
  const { accounts, loadAll: loadAccounts } = useAccountsStore();
  const { settings } = useSettingsStore();
  const bill = bills.find((b) => b.id === id);

  const [payVisible, setPayVisible] = useState(false);
  const [amount, setAmount] = useState('');
  const [createEntry, setCreateEntry] = useState(false);
  const [method, setMethod] = useState<BillPaymentMethod>('unspecified');
  const [cardId, setCardId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useFocusEffect(useCallback(() => {
    void loadAll();
    void loadCards();
    void loadAccounts();
  }, []));

  const history = useMemo(() => occurrences.filter((o) => o.billId === id), [occurrences, id]);
  const banks = accounts.filter((a) => a.type === 'bank');

  if (!bill) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Bill" />
        <EmptyState title="Bill reminder not found" />
      </View>
    );
  }

  const occurrence = bill.occurrence;
  const overdue = (bill.daysUntilDue ?? 1) < 0;

  const openPaySheet = () => {
    setAmount(String(occurrence?.amount ?? bill.amount ?? ''));
    setCreateEntry(bill.autoCreateTransaction);
    setMethod(bill.paymentMethod);
    setCardId(cards[0]?.id || '');
    setAccountId(banks[0]?.id || '');
    setNotes('');
    setPayVisible(true);
  };

  const savePaid = async () => {
    if (!occurrence) return;
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt < 0) return;
    setSaving(true);
    try {
      await markPaid(bill.id, occurrence.id, {
        amount: amt,
        createEntry,
        paymentMethod: method,
        cardId,
        accountId,
        notes: notes.trim() || undefined,
      });
      setPayVisible(false);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    Alert.alert('Delete bill reminder?', 'This deletes the reminder and its occurrence history. Calendar events synced by SuiDhaaga are removed too.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void removeBill(bill.id).then(() => router.back()) },
    ]);
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title={bill.name} />
      <ScrollView contentContainerStyle={styles.content}>
        <GlassCard style={styles.hero}>
          <Text style={styles.heroLabel}>{bill.kind.toUpperCase()}</Text>
          <Text style={[styles.heroAmount, overdue && { color: theme.colors.danger }]}>
            {occurrence?.amount != null ? `${settings.currency}${occurrence.amount.toLocaleString('en-IN')}` : 'Variable amount'}
          </Text>
          {occurrence ? (
            <Text style={styles.heroSub}>
              {overdue ? `Overdue by ${Math.abs(bill.daysUntilDue ?? 0)} days` : bill.daysUntilDue === 0 ? 'Due today' : `Due in ${bill.daysUntilDue} days`} · {formatDisplayDate(occurrence.dueDate, settings.dateFormat)}
            </Text>
          ) : (
            <Text style={styles.heroSub}>No pending occurrence</Text>
          )}
          <Text style={styles.metaText}>
            {bill.recurrence === 'custom' ? `Repeats every ${bill.interval} days` : `Repeats ${bill.recurrence}`} · reminders at {bill.time}
            {bill.calendarSyncEnabled ? ' · calendar sync on' : ''}
          </Text>
        </GlassCard>

        {occurrence && bill.active && (
          <View style={styles.actionRow}>
            <Button label="Mark paid" onPress={openPaySheet} style={{ flex: 1 }} size="md" />
            <Button label="Skip" variant="secondary" onPress={() => void skipOccurrence(bill.id, occurrence.id)} style={{ flex: 1 }} size="md" />
          </View>
        )}
        <View style={styles.actionRow}>
          <Button label="Edit" variant="secondary" onPress={() => router.push(`/bills/add?id=${bill.id}` as any)} style={{ flex: 1 }} size="md" />
          <Button label={bill.active ? 'Pause' : 'Resume'} variant="secondary" onPress={() => void setBillActive(bill.id, !bill.active)} style={{ flex: 1 }} size="md" />
        </View>
        <Button label="Open in calendar form" variant="secondary" size="md" onPress={() => void openBillCalendarForm(bill)} />

        {bill.notes ? (
          <GlassCard style={styles.notesCard}>
            <Text style={styles.sectionTitleInline}>Notes</Text>
            <Text style={styles.notesText}>{bill.notes}</Text>
          </GlassCard>
        ) : null}

        <Text style={styles.sectionTitle}>History</Text>
        {history.length === 0 ? (
          <EmptyState title="No occurrences yet" />
        ) : history.map((item) => (
          <GlassCard key={item.id} style={styles.historyCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.historyTitle}>{formatDisplayDate(item.dueDate, settings.dateFormat)}</Text>
              <Text style={styles.historySub}>
                {item.status}{item.paidAt ? ` · paid ${formatDisplayDate(item.paidAt.slice(0, 10), settings.dateFormat)}` : ''}
                {item.transactionId ? ' · card expense' : item.accountEntryId ? ' · account expense' : ''}
              </Text>
            </View>
            <Text style={styles.historyAmount}>
              {item.amount != null ? `${settings.currency}${item.amount.toLocaleString('en-IN')}` : '—'}
            </Text>
          </GlassCard>
        ))}

        <Button label="Delete bill reminder" variant="danger" onPress={confirmDelete} style={{ marginTop: theme.spacing.xl }} />
      </ScrollView>

      <Sheet visible={payVisible} onClose={() => setPayVisible(false)} title={`Mark ${bill.name} paid`}>
        <View style={{ gap: theme.spacing.lg }}>
          <View>
            <Text style={styles.label}>Amount paid</Text>
            <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={theme.colors.textTertiary} />
          </View>
          <SwitchRow title="Create matching expense" subtitle="Adds a card, cash or bank expense using the selected payment method" value={createEntry} onValueChange={setCreateEntry} />
          {createEntry && (
            <>
              <View>
                <Text style={styles.label}>Paid using</Text>
                <SegmentedControl
                  options={[
                    { label: 'Cash', value: 'cash' },
                    { label: 'Bank/UPI', value: 'bank' },
                    { label: 'Card', value: 'card' },
                    { label: 'None', value: 'unspecified' },
                  ]}
                  value={method}
                  onChange={(v) => setMethod(v as BillPaymentMethod)}
                />
              </View>
              {method === 'card' && (
                <View>
                  <Text style={styles.label}>Card</Text>
                  <View style={styles.chipRow}>
                    {cards.map((card) => <Chip key={card.id} label={`${card.cardName} ••${card.lastFourDigits}`} selected={cardId === card.id} onPress={() => setCardId(card.id)} />)}
                  </View>
                </View>
              )}
              {method === 'bank' && (
                <View>
                  <Text style={styles.label}>Account</Text>
                  <View style={styles.chipRow}>
                    {banks.map((account) => <Chip key={account.id} label={account.name} selected={accountId === account.id} onPress={() => setAccountId(account.id)} />)}
                  </View>
                </View>
              )}
            </>
          )}
          <View>
            <Text style={styles.label}>Notes</Text>
            <TextInput style={styles.input} value={notes} onChangeText={setNotes} placeholder="Optional" placeholderTextColor={theme.colors.textTertiary} />
          </View>
          <Button label="Mark paid" onPress={savePaid} loading={saving} disabled={!parseFloat(amount) && parseFloat(amount) !== 0} />
        </View>
      </Sheet>
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  content: { paddingHorizontal: theme.spacing['2xl'], paddingBottom: insets.bottom + 40 },
  hero: { alignItems: 'center', paddingVertical: theme.spacing.xl, marginBottom: theme.spacing.lg },
  heroLabel: { fontSize: theme.typography.sizes.xs, color: theme.colors.textSecondary, letterSpacing: 1, fontWeight: '700' },
  heroAmount: { fontSize: 36, fontWeight: '700', color: theme.colors.text, marginTop: theme.spacing.xs, fontVariant: ['tabular-nums'] },
  heroSub: { fontSize: theme.typography.sizes.sm, color: theme.colors.textSecondary, marginTop: theme.spacing.xs, fontWeight: '600' },
  metaText: { fontSize: theme.typography.sizes.xs, color: theme.colors.textTertiary, marginTop: theme.spacing.sm, textAlign: 'center' },
  actionRow: { flexDirection: 'row', gap: theme.spacing.sm, marginBottom: theme.spacing.sm },
  notesCard: { padding: theme.spacing.lg, marginTop: theme.spacing.lg },
  sectionTitleInline: { fontSize: theme.typography.sizes.sm, fontWeight: '700', color: theme.colors.text, marginBottom: 4 },
  notesText: { fontSize: theme.typography.sizes.sm, color: theme.colors.textSecondary, lineHeight: 20 },
  sectionTitle: { marginTop: theme.spacing.xl, marginBottom: theme.spacing.sm, fontSize: theme.typography.sizes.lg, fontWeight: '700', color: theme.colors.text },
  historyCard: { flexDirection: 'row', alignItems: 'center', padding: theme.spacing.md, marginBottom: theme.spacing.sm, gap: theme.spacing.md },
  historyTitle: { fontSize: theme.typography.sizes.md, fontWeight: '600', color: theme.colors.text },
  historySub: { fontSize: theme.typography.sizes.xs, color: theme.colors.textSecondary, marginTop: 2 },
  historyAmount: { fontSize: theme.typography.sizes.md, fontWeight: '700', color: theme.colors.text, fontVariant: ['tabular-nums'] },
  label: { fontSize: theme.typography.sizes.xs, fontWeight: '600', color: theme.colors.textSecondary, marginBottom: theme.spacing.sm, textTransform: 'uppercase' },
  input: { backgroundColor: theme.colors.glass, borderWidth: 1, borderColor: theme.colors.glassBorder, borderRadius: theme.radii.lg, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md, fontSize: theme.typography.sizes.md, color: theme.colors.text },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
});
