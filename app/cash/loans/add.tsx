import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useLoansStore } from '@/src/store/loans';
import { useSettingsStore } from '@/src/store/settings';
import { Button, Chip, GlassCard, ScreenHeader, SegmentedControl, SwitchRow } from '@/src/components/ui';
import { formatDisplayDate, toLocalISODate } from '@/src/utils/dates';
import { LoanDirection, LoanRecurringReminder } from '@/src/types';

const OFFSET_OPTIONS = [14, 7, 3, 1, 0];
const TONES = [
  { label: 'Default', value: '' },
  { label: 'Soft chime', value: 'soft_chime' },
  { label: 'Coin pop', value: 'coin_pop' },
  { label: 'Alert pulse', value: 'alert_pulse' },
];

export default function AddLoanScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const { loans, loadAll, saveLoan } = useLoansStore();
  const { settings } = useSettingsStore();
  const editing = params.id ? loans.find((l) => l.id === params.id) : undefined;

  const [direction, setDirection] = useState<LoanDirection>(editing?.direction || 'lent');
  const [personName, setPersonName] = useState(editing?.personName || '');
  const [principal, setPrincipal] = useState(editing ? String(editing.principalAmount) : '');
  const [startDate, setStartDate] = useState(editing?.startDate || toLocalISODate(new Date()));
  const [dueDate, setDueDate] = useState(editing?.dueDate || '');
  const [reminderEnabled, setReminderEnabled] = useState(editing?.reminderEnabled ?? true);
  const [reminderTime, setReminderTime] = useState(editing?.reminderTime || '19:00');
  const [reminderTone, setReminderTone] = useState(editing?.reminderTone || '');
  const [offsets, setOffsets] = useState<number[]>(editing?.reminderOffsets || [7, 1, 0]);
  const [recurring, setRecurring] = useState<LoanRecurringReminder>(editing?.recurringReminder || 'none');
  const [notes, setNotes] = useState(editing?.notes || '');
  const [dateField, setDateField] = useState<'start' | 'due' | null>(null);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (params.id && loans.length === 0) void loadAll();
  }, [params.id]);

  const toggleOffset = (value: number) => {
    setOffsets((current) => current.includes(value)
      ? current.filter((v) => v !== value)
      : [...current, value].sort((a, b) => b - a));
  };

  const save = async () => {
    const amount = parseFloat(principal);
    if (!personName.trim() || isNaN(amount) || amount <= 0) return;
    setSaving(true);
    try {
      await saveLoan({
        id: editing?.id,
        direction,
        personName: personName.trim(),
        principalAmount: amount,
        startDate,
        dueDate: dueDate || undefined,
        status: editing?.status || 'active',
        reminderEnabled,
        reminderTime,
        reminderTone: reminderTone || undefined,
        reminderOffsets: offsets.length ? offsets : [0],
        recurringReminder: recurring,
        notes: notes.trim() || undefined,
      });
      router.back();
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title={editing ? 'Edit loan' : 'Add loan'} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.field}>
            <Text style={styles.label}>Direction</Text>
            <SegmentedControl
              options={[{ label: 'I lent money', value: 'lent' }, { label: 'I borrowed', value: 'borrowed' }]}
              value={direction}
              onChange={(v) => setDirection(v as LoanDirection)}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Person</Text>
            <TextInput style={styles.input} value={personName} onChangeText={setPersonName} placeholder="Friend or family member" placeholderTextColor={theme.colors.textTertiary} />
          </View>

          <GlassCard style={styles.amountCard}>
            <Text style={styles.label}>Original amount</Text>
            <TextInput style={styles.amountInput} value={principal} onChangeText={setPrincipal} placeholder="0" placeholderTextColor={theme.colors.textTertiary} keyboardType="decimal-pad" />
          </GlassCard>

          <View style={styles.field}>
            <Text style={styles.label}>Start date</Text>
            <TouchableOpacity style={styles.input} onPress={() => setDateField('start')}>
              <Text style={styles.inputText}>{formatDisplayDate(startDate, settings.dateFormat)}</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Due date</Text>
            <TouchableOpacity style={styles.input} onPress={() => setDateField('due')}>
              <Text style={dueDate ? styles.inputText : styles.placeholder}>{dueDate ? formatDisplayDate(dueDate, settings.dateFormat) : 'Optional'}</Text>
            </TouchableOpacity>
            {dueDate ? <Button label="Clear due date" variant="ghost" size="md" onPress={() => setDueDate('')} /> : null}
          </View>

          <GlassCard style={{ marginBottom: theme.spacing.lg }}>
            <SwitchRow title="Remind me" subtitle="Due-date and repeating reminders" value={reminderEnabled} onValueChange={setReminderEnabled} />
          </GlassCard>

          {reminderEnabled && (
            <>
              <View style={styles.field}>
                <Text style={styles.label}>Reminder time</Text>
                <TouchableOpacity style={styles.input} onPress={() => setShowTimePicker(true)}>
                  <Text style={styles.inputText}>{reminderTime}</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.field}>
                <Text style={styles.label}>Remind before due date</Text>
                <View style={styles.chipRow}>
                  {OFFSET_OPTIONS.map((value) => (
                    <Chip key={value} label={value === 0 ? 'Due day' : `${value}d before`} selected={offsets.includes(value)} onPress={() => toggleOffset(value)} />
                  ))}
                </View>
              </View>
              <View style={styles.field}>
                <Text style={styles.label}>Repeat after due</Text>
                <SegmentedControl
                  options={[
                    { label: 'Off', value: 'none' },
                    { label: 'Daily', value: 'daily' },
                    { label: 'Weekly', value: 'weekly' },
                    { label: 'Monthly', value: 'monthly' },
                  ]}
                  value={recurring}
                  onChange={(v) => setRecurring(v as LoanRecurringReminder)}
                />
              </View>
              <View style={styles.field}>
                <Text style={styles.label}>Tone</Text>
                <View style={styles.chipRow}>
                  {TONES.map((tone) => <Chip key={tone.value || 'default'} label={tone.label} selected={reminderTone === tone.value} onPress={() => setReminderTone(tone.value)} />)}
                </View>
              </View>
            </>
          )}

          <View style={styles.field}>
            <Text style={styles.label}>Notes</Text>
            <TextInput style={[styles.input, { minHeight: 70 }]} value={notes} onChangeText={setNotes} multiline placeholderTextColor={theme.colors.textTertiary} />
          </View>

          <Button label={editing ? 'Save loan' : 'Add loan'} onPress={save} loading={saving} disabled={!personName.trim() || !parseFloat(principal)} />
        </ScrollView>
      </KeyboardAvoidingView>

      {dateField && (
        <DateTimePicker
          value={new Date(`${dateField === 'start' ? startDate : (dueDate || startDate)}T12:00:00`)}
          mode="date"
          onChange={(_, selected) => {
            setDateField(null);
            if (!selected) return;
            if (dateField === 'start') setStartDate(toLocalISODate(selected));
            else setDueDate(toLocalISODate(selected));
          }}
        />
      )}
      {showTimePicker && (
        <DateTimePicker
          value={new Date(`2000-01-01T${reminderTime}:00`)}
          mode="time"
          onChange={(_, selected) => {
            setShowTimePicker(false);
            if (!selected) return;
            setReminderTime(`${String(selected.getHours()).padStart(2, '0')}:${String(selected.getMinutes()).padStart(2, '0')}`);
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
  placeholder: { fontSize: theme.typography.sizes.md, color: theme.colors.textTertiary },
  amountCard: { alignItems: 'center', paddingVertical: theme.spacing.xl, marginBottom: theme.spacing.lg },
  amountInput: { fontSize: 40, fontWeight: '700', color: theme.colors.text, textAlign: 'center', minWidth: 160, fontVariant: ['tabular-nums'] },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
});
