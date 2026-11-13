import React, { useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, StatusBar, Alert,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useAccountsStore } from '@/src/store/accounts';
import { useCategoriesStore } from '@/src/store/categories';
import { useCapturesStore } from '@/src/store/captures';
import { toLocalISODate, formatDisplayDate } from '@/src/utils/dates';
import { useSettingsStore } from '@/src/store/settings';
import { ScreenHeader, Button, Chip, SegmentedControl, GlassCard } from '@/src/components/ui';
import { AccountEntryKind } from '@/src/types';

export default function AddAccountEntryScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const params = useLocalSearchParams<{ kind?: string; accountId?: string; id?: string }>();
  const { accounts, entries, addEntry, editEntry, removeEntry, loadAll } = useAccountsStore();
  const { categories } = useCategoriesStore();
  const { settings } = useSettingsStore();

  const kind: AccountEntryKind = params.kind === 'withdrawal' ? 'withdrawal' : 'spend';
  const editing = params.id ? entries.find((e) => e.id === params.id) : undefined;

  const [amount, setAmount] = useState(editing ? String(editing.amount) : '');
  const [particular, setParticular] = useState(editing?.particular || (kind === 'withdrawal' ? 'ATM withdrawal' : ''));
  const [accountId, setAccountId] = useState<string>(editing?.accountId || params.accountId || '');
  const [categoryId, setCategoryId] = useState(editing?.categoryId || 'other');
  const [nature, setNature] = useState<'acche' | 'faltu'>(editing?.expenseNature || 'acche');
  const [date, setDate] = useState(editing?.entryDate || toLocalISODate(new Date()));
  const [notes, setNotes] = useState(editing?.notes || '');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (accounts.length === 0) loadAll();
  }, []);

  const banks = accounts.filter((a) => a.type === 'bank');
  const accountOptions = useMemo(() => {
    if (kind === 'withdrawal') {
      return [{ id: 'cash', name: 'Not specified' }, ...banks.map((b) => ({ id: b.id, name: b.name }))];
    }
    return accounts.map((a) => ({ id: a.id, name: a.name }));
  }, [accounts, banks, kind]);

  useEffect(() => {
    if (!accountId && accountOptions.length) {
      setAccountId(kind === 'withdrawal' && !params.accountId ? 'cash' : accountOptions[0].id);
    }
  }, [accountOptions, accountId, kind]);

  const save = async () => {
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0 || !accountId) return;
    setSaving(true);
    try {
      if (editing) {
        await editEntry(editing.id, {
          amount: amt,
          particular: particular || (kind === 'withdrawal' ? 'ATM withdrawal' : 'Spend'),
          accountId,
          categoryId: kind === 'spend' ? categoryId : undefined,
          entryDate: date,
          notes: notes || undefined,
          expenseNature: kind === 'spend' ? nature : 'acche',
        });
      } else {
        await addEntry({
          accountId,
          kind,
          amount: amt,
          particular: particular || (kind === 'withdrawal' ? 'ATM withdrawal' : 'Spend'),
          categoryId: kind === 'spend' ? categoryId : undefined,
          entryDate: date,
          notes: notes || undefined,
          expenseNature: kind === 'spend' ? nature : 'acche',
          source: 'manual',
        });
      }
      router.back();
    } finally {
      setSaving(false);
    }
  };

  const del = () => {
    if (!editing) return;
    Alert.alert('Delete entry', 'Move this entry to Recently Deleted?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await removeEntry(editing.id);
          router.back();
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title={editing ? 'Edit entry' : kind === 'withdrawal' ? 'Withdraw cash' : 'Add spend'} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content}>
          <GlassCard style={styles.amountCard}>
            <Text style={styles.label}>Amount</Text>
            <TextInput
              style={styles.amountInput}
              value={amount}
              onChangeText={setAmount}
              placeholder="0"
              placeholderTextColor={theme.colors.textTertiary}
              keyboardType="decimal-pad"
            />
          </GlassCard>

          <View style={styles.field}>
            <Text style={styles.label}>Particular</Text>
            <TextInput
              style={styles.input}
              value={particular}
              onChangeText={setParticular}
              placeholder={kind === 'withdrawal' ? 'ATM withdrawal' : 'What was this for?'}
              placeholderTextColor={theme.colors.textTertiary}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>{kind === 'withdrawal' ? 'From account' : 'Paid from'}</Text>
            <View style={styles.chipRow}>
              {accountOptions.map((a) => (
                <Chip key={a.id} label={a.name} selected={accountId === a.id} onPress={() => setAccountId(a.id)} />
              ))}
              {kind === 'spend' && (
                <Chip label="+ New account" selected={false} onPress={() => router.push('/cash/account' as any)} />
              )}
            </View>
          </View>

          {kind === 'spend' && (
            <>
              <View style={styles.field}>
                <Text style={styles.label}>Category</Text>
                <View style={styles.chipRow}>
                  {categories.map((c) => (
                    <Chip key={c.id} label={c.name} selected={categoryId === c.id} onPress={() => setCategoryId(c.id)} />
                  ))}
                </View>
              </View>
              <View style={styles.field}>
                <Text style={styles.label}>Nature</Text>
                <SegmentedControl
                  options={[
                    { label: 'Acche', value: 'acche' },
                    { label: 'Faltu', value: 'faltu' },
                  ]}
                  value={nature}
                  onChange={(v) => setNature(v as 'acche' | 'faltu')}
                />
              </View>
            </>
          )}

          <View style={styles.field}>
            <Text style={styles.label}>Date</Text>
            <TouchableOpacity style={styles.input} onPress={() => setShowDatePicker(true)}>
              <Text style={styles.inputText}>{formatDisplayDate(date, settings.dateFormat)}</Text>
            </TouchableOpacity>
            {showDatePicker && (
              <DateTimePicker
                value={new Date(`${date}T12:00:00`)}
                mode="date"
                onChange={(_, d) => {
                  setShowDatePicker(false);
                  if (d) setDate(toLocalISODate(d));
                }}
              />
            )}
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Notes</Text>
            <TextInput
              style={[styles.input, { minHeight: 60 }]}
              value={notes}
              onChangeText={setNotes}
              multiline
              placeholderTextColor={theme.colors.textTertiary}
            />
          </View>

          <Button label={editing ? 'Save changes' : 'Add entry'} onPress={save} loading={saving} />
          {editing && (
            <Button label="Delete" variant="danger" onPress={del} style={{ marginTop: 12 }} />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: { paddingHorizontal: theme.spacing['2xl'], paddingBottom: insets.bottom + 40 },
  amountCard: { alignItems: 'center', paddingVertical: theme.spacing.xl, marginBottom: theme.spacing.lg },
  amountInput: {
    fontSize: 40,
    fontWeight: '700',
    color: theme.colors.text,
    textAlign: 'center',
    minWidth: 160,
    fontVariant: ['tabular-nums'],
  },
  field: { marginBottom: theme.spacing.lg },
  label: {
    fontSize: theme.typography.sizes.xs,
    fontWeight: '600',
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.radii.lg,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    fontSize: theme.typography.sizes.md,
    color: theme.colors.text,
  },
  inputText: { fontSize: theme.typography.sizes.md, color: theme.colors.text },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
});
