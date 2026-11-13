import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput,
  Platform, StatusBar, Alert,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useAccountsStore } from '@/src/store/accounts';
import { useCapturesStore } from '@/src/store/captures';
import { ScreenHeader, Button } from '@/src/components/ui';

export default function AccountFormScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; bank?: string; lastFour?: string }>();
  const { accounts, saveAccount, removeAccount, loadAll } = useAccountsStore();
  const { rematchCards } = useCapturesStore();

  const editing = params.id ? accounts.find((a) => a.id === params.id) : undefined;

  const [name, setName] = useState(editing?.name || '');
  const [bankName, setBankName] = useState(editing?.bankName || params.bank || '');
  const [lastFour, setLastFour] = useState(editing?.lastFour || params.lastFour || '');
  const [balance, setBalance] = useState(editing?.balance != null ? String(editing.balance) : '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (accounts.length === 0) loadAll();
  }, []);

  const save = async () => {
    const trimmed = name.trim() || bankName.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      const bal = balance.trim() ? parseFloat(balance) : undefined;
      await saveAccount({
        id: editing?.id,
        name: trimmed,
        bankName: bankName.trim() || undefined,
        lastFour: lastFour.trim() || undefined,
        balance: bal != null && !isNaN(bal) ? bal : undefined,
      });
      // a new/edited account may match pending captures
      await rematchCards();
      router.back();
    } finally {
      setSaving(false);
    }
  };

  const del = () => {
    if (!editing) return;
    Alert.alert(
      'Delete account',
      `Delete ${editing.name} and all its entries? This can't be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await removeAccount(editing.id);
            router.back();
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title={editing ? 'Edit account' : 'Add account'} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.field}>
          <Text style={styles.label}>Account name</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="e.g. Indian Bank Savings"
            placeholderTextColor={theme.colors.textTertiary}
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Bank name</Text>
          <TextInput
            style={styles.input}
            value={bankName}
            onChangeText={setBankName}
            placeholder="e.g. Indian Bank"
            placeholderTextColor={theme.colors.textTertiary}
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Last 4 digits</Text>
          <TextInput
            style={styles.input}
            value={lastFour}
            onChangeText={setLastFour}
            placeholder="7290"
            placeholderTextColor={theme.colors.textTertiary}
            keyboardType="number-pad"
            maxLength={4}
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Current balance (optional)</Text>
          <TextInput
            style={styles.input}
            value={balance}
            onChangeText={setBalance}
            placeholder="Leave empty if unknown"
            placeholderTextColor={theme.colors.textTertiary}
            keyboardType="decimal-pad"
          />
        </View>
        <Button label={editing ? 'Save changes' : 'Add account'} onPress={save} loading={saving} />
        {editing && editing.id !== 'cash' && (
          <Button label="Delete account" variant="danger" onPress={del} style={{ marginTop: 12 }} />
        )}
      </ScrollView>
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: { paddingHorizontal: theme.spacing['2xl'], paddingBottom: insets.bottom + 40 },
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
});
