import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useBillsStore } from '@/src/store/bills';
import { useSettingsStore } from '@/src/store/settings';
import { Button, Chip, GlassCard, ScreenHeader, SegmentedControl, SwitchRow } from '@/src/components/ui';
import { formatDisplayDate, toLocalISODate } from '@/src/utils/dates';
import { BillKind, BillPaymentMethod, BillRecurrence } from '@/src/types';
import { CalendarChoice, listWritableCalendars } from '@/src/services/calendar';

const KINDS: { label: string; value: BillKind; icon: string }[] = [
  { label: 'Rent', value: 'rent', icon: '🏠' },
  { label: 'Electricity', value: 'electricity', icon: '⚡' },
  { label: 'Phone/SIM', value: 'phone', icon: '📱' },
  { label: 'Internet', value: 'internet', icon: '🌐' },
  { label: 'Subscription', value: 'subscription', icon: '▶️' },
  { label: 'EMI', value: 'emi', icon: '💳' },
  { label: 'Custom', value: 'custom', icon: '📦' },
];
const OFFSETS = [7, 3, 1, 0];
const TONES = [
  { label: 'Default', value: '' },
  { label: 'Soft chime', value: 'soft_chime' },
  { label: 'Coin pop', value: 'coin_pop' },
  { label: 'Alert pulse', value: 'alert_pulse' },
];

export default function AddBillScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const { bills, loadAll, saveBill } = useBillsStore();
  const { settings } = useSettingsStore();
  const editing = params.id ? bills.find((b) => b.id === params.id) : undefined;

  const [name, setName] = useState(editing?.name || '');
  const [kind, setKind] = useState<BillKind>(editing?.kind || 'custom');
  const [amount, setAmount] = useState(editing?.amount != null ? String(editing.amount) : '');
  const [amountVariable, setAmountVariable] = useState(editing?.amountVariable ?? false);
  const [startDate, setStartDate] = useState(editing?.startDate || toLocalISODate(new Date()));
  const [recurrence, setRecurrence] = useState<BillRecurrence>(editing?.recurrence || 'monthly');
  const [interval, setInterval] = useState(String(editing?.interval || 1));
  const [time, setTime] = useState(editing?.time || '09:00');
  const [tone, setTone] = useState(editing?.reminderTone || '');
  const [offsets, setOffsets] = useState<number[]>(editing?.reminderOffsets || [1, 0]);
  const [paymentMethod, setPaymentMethod] = useState<BillPaymentMethod>(editing?.paymentMethod || 'unspecified');
  const [autoCreate, setAutoCreate] = useState(editing?.autoCreateTransaction ?? false);
  const [calendarSync, setCalendarSync] = useState(editing?.calendarSyncEnabled ?? false);
  const [calendarId, setCalendarId] = useState(editing?.calendarId || '');
  const [calendars, setCalendars] = useState<CalendarChoice[]>([]);
  const [notes, setNotes] = useState(editing?.notes || '');
  const [picker, setPicker] = useState<'date' | 'time' | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (params.id && bills.length === 0) void loadAll();
  }, [params.id]);

  useEffect(() => {
    if (!calendarSync) return;
    void listWritableCalendars().then(setCalendars);
  }, [calendarSync]);

  const toggleOffset = (value: number) => {
    setOffsets((current) => current.includes(value) ? current.filter((v) => v !== value) : [...current, value].sort((a, b) => b - a));
  };

  const save = async () => {
    const parsedAmount = amountVariable ? undefined : parseFloat(amount);
    if (!name.trim() || (!amountVariable && (parsedAmount == null || isNaN(parsedAmount) || parsedAmount < 0))) return;
    setSaving(true);
    try {
      await saveBill({
        id: editing?.id,
        name: name.trim(),
        kind,
        amount: parsedAmount,
        amountVariable,
        startDate,
        recurrence,
        interval: Math.max(1, parseInt(interval, 10) || 1),
        time,
        reminderTone: tone || undefined,
        reminderOffsets: offsets.length ? offsets : [0],
        paymentMethod,
        autoCreateTransaction: autoCreate,
        calendarSyncEnabled: calendarSync,
        calendarId: calendarId || undefined,
        calendarEventId: editing?.calendarEventId,
        notes: notes.trim() || undefined,
        active: editing?.active ?? true,
      });
      router.back();
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title={editing ? 'Edit bill' : 'Add bill reminder'} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.field}>
            <Text style={styles.label}>Name</Text>
            <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Rent, electricity, Jio recharge…" placeholderTextColor={theme.colors.textTertiary} />
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Type</Text>
            <View style={styles.chipRow}>
              {KINDS.map((item) => <Chip key={item.value} label={`${item.icon} ${item.label}`} selected={kind === item.value} onPress={() => setKind(item.value)} />)}
            </View>
          </View>

          <GlassCard style={{ marginBottom: theme.spacing.lg }}>
            <SwitchRow title="Amount varies" subtitle="Ask for the amount when marking paid" value={amountVariable} onValueChange={setAmountVariable} />
          </GlassCard>
          {!amountVariable && (
            <GlassCard style={styles.amountCard}>
              <Text style={styles.label}>Amount</Text>
              <TextInput style={styles.amountInput} value={amount} onChangeText={setAmount} placeholder="0" placeholderTextColor={theme.colors.textTertiary} keyboardType="decimal-pad" />
            </GlassCard>
          )}

          <View style={styles.field}>
            <Text style={styles.label}>First due date</Text>
            <TouchableOpacity style={styles.input} onPress={() => setPicker('date')}>
              <Text style={styles.inputText}>{formatDisplayDate(startDate, settings.dateFormat)}</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Repeats</Text>
            <View style={styles.chipRow}>
              {(['once', 'weekly', 'monthly', 'yearly', 'custom'] as BillRecurrence[]).map((value) => (
                <Chip key={value} label={value === 'custom' ? 'Every N days' : value[0].toUpperCase() + value.slice(1)} selected={recurrence === value} onPress={() => setRecurrence(value)} />
              ))}
            </View>
          </View>
          {recurrence !== 'once' && (
            <View style={styles.field}>
              <Text style={styles.label}>{recurrence === 'custom' ? 'Every how many days?' : 'Interval'}</Text>
              <TextInput style={styles.input} value={interval} onChangeText={setInterval} keyboardType="number-pad" placeholder="1" placeholderTextColor={theme.colors.textTertiary} />
            </View>
          )}

          <View style={styles.field}>
            <Text style={styles.label}>Reminder time</Text>
            <TouchableOpacity style={styles.input} onPress={() => setPicker('time')}>
              <Text style={styles.inputText}>{time}</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Reminder offsets</Text>
            <View style={styles.chipRow}>
              {OFFSETS.map((value) => <Chip key={value} label={value === 0 ? 'Due day' : `${value}d before`} selected={offsets.includes(value)} onPress={() => toggleOffset(value)} />)}
            </View>
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Tone</Text>
            <View style={styles.chipRow}>
              {TONES.map((item) => <Chip key={item.value || 'default'} label={item.label} selected={tone === item.value} onPress={() => setTone(item.value)} />)}
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Payment method</Text>
            <SegmentedControl
              options={[
                { label: 'Unspecified', value: 'unspecified' },
                { label: 'Cash', value: 'cash' },
                { label: 'Bank/UPI', value: 'bank' },
                { label: 'Card', value: 'card' },
              ]}
              value={paymentMethod}
              onChange={(v) => setPaymentMethod(v as BillPaymentMethod)}
            />
          </View>
          <GlassCard style={{ marginBottom: theme.spacing.lg }}>
            <SwitchRow title="Offer expense creation" subtitle="When marking paid, offer to add the matching cash/bank/card expense" value={autoCreate} onValueChange={setAutoCreate} />
          </GlassCard>
          <GlassCard style={{ marginBottom: theme.spacing.lg }}>
            <SwitchRow title="Sync to calendar" subtitle="Create/update a recurring Google/Samsung calendar event" value={calendarSync} onValueChange={setCalendarSync} />
          </GlassCard>
          {calendarSync && (
            <View style={styles.field}>
              <Text style={styles.label}>Calendar</Text>
              <View style={styles.chipRow}>
                <Chip label="Auto" selected={!calendarId} onPress={() => setCalendarId('')} />
                {calendars.map((calendar) => (
                  <Chip key={calendar.id} label={calendar.accountName ? `${calendar.title} · ${calendar.accountName}` : calendar.title} selected={calendarId === calendar.id} onPress={() => setCalendarId(calendar.id)} />
                ))}
              </View>
            </View>
          )}

          <View style={styles.field}>
            <Text style={styles.label}>Notes</Text>
            <TextInput style={[styles.input, { minHeight: 70 }]} value={notes} onChangeText={setNotes} multiline placeholder="Payee, account number, recharge plan…" placeholderTextColor={theme.colors.textTertiary} />
          </View>
          <Button label={editing ? 'Save bill' : 'Add bill'} onPress={save} loading={saving} disabled={!name.trim()} />
        </ScrollView>
      </KeyboardAvoidingView>

      {picker && (
        <DateTimePicker
          value={picker === 'date' ? new Date(`${startDate}T12:00:00`) : new Date(`2000-01-01T${time}:00`)}
          mode={picker}
          onChange={(_, selected) => {
            setPicker(null);
            if (!selected) return;
            if (picker === 'date') setStartDate(toLocalISODate(selected));
            else setTime(`${String(selected.getHours()).padStart(2, '0')}:${String(selected.getMinutes()).padStart(2, '0')}`);
          }}
        />
      )}
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  content: { paddingHorizontal: theme.spacing['2xl'], paddingBottom: insets.bottom + 40 },
  field: { marginBottom: theme.spacing.lg },
  label: { fontSize: theme.typography.sizes.xs, fontWeight: '600', color: theme.colors.textSecondary, marginBottom: theme.spacing.sm, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { backgroundColor: theme.colors.glass, borderWidth: 1, borderColor: theme.colors.glassBorder, borderRadius: theme.radii.lg, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md, fontSize: theme.typography.sizes.md, color: theme.colors.text },
  inputText: { fontSize: theme.typography.sizes.md, color: theme.colors.text },
  amountCard: { alignItems: 'center', paddingVertical: theme.spacing.xl, marginBottom: theme.spacing.lg },
  amountInput: { fontSize: 40, fontWeight: '700', color: theme.colors.text, textAlign: 'center', minWidth: 160, fontVariant: ['tabular-nums'] },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
});
