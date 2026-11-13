import React, { useEffect } from 'react';
import { View, Text, StyleSheet, SectionList, TouchableOpacity, Alert } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import { useTransactionsStore } from '@/src/store/transactions';
import { useAccountsStore } from '@/src/store/accounts';
import { useSettingsStore } from '@/src/store/settings';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { AccountEntry, Transaction } from '@/src/types';
import { ScreenHeader } from '@/src/components/ui';

export default function TrashScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const { deletedTransactions, loadDeletedTransactions, restoreTransaction, permanentlyDeleteTransaction } = useTransactionsStore();
  const { deletedEntries, loadDeleted, restoreEntry, permanentlyDeleteEntry, accounts } = useAccountsStore();
  const { settings } = useSettingsStore();

  useEffect(() => {
    loadDeletedTransactions();
    loadDeleted();
  }, [loadDeletedTransactions, loadDeleted]);

  const handleRestore = (id: string) => {
    Alert.alert(
      "Restore Transaction",
      "Are you sure you want to restore this transaction?",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Restore", 
          style: "default",
          onPress: async () => {
            await restoreTransaction(id);
          }
        }
      ]
    );
  };

  const handleHardDelete = (id: string) => {
    Alert.alert(
      "Delete Permanently",
      "This action cannot be undone. Are you sure you want to permanently delete this transaction?",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Delete", 
          style: "destructive",
          onPress: async () => {
            await permanentlyDeleteTransaction(id);
          }
        }
      ]
    );
  };

  const confirmEntry = (id: string, action: 'restore' | 'purge') => {
    Alert.alert(
      action === 'restore' ? 'Restore Entry' : 'Delete Permanently',
      action === 'restore' ? 'Restore this cash/bank entry?' : 'This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: action === 'restore' ? 'Restore' : 'Delete',
          style: action === 'restore' ? 'default' : 'destructive',
          onPress: async () => {
            if (action === 'restore') await restoreEntry(id);
            else await permanentlyDeleteEntry(id);
          },
        },
      ]
    );
  };

  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? 'Account';

  const renderEntry = ({ item }: { item: AccountEntry }) => (
    <View style={styles.transactionCard}>
      <View style={styles.transactionInfo}>
        <Text style={styles.particular}>{item.particular}</Text>
        <Text style={styles.date}>
          {item.kind} · {accountName(item.accountId)} · deleted {item.deletedAt ? new Date(item.deletedAt).toLocaleDateString() : 'recently'}
        </Text>
      </View>
      <View style={styles.amountContainer}>
        <Text style={styles.amount}>
          {settings.currency}{item.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </Text>
      </View>
      <View style={styles.actions}>
        <TouchableOpacity style={[styles.actionButton, styles.restoreButton]} onPress={() => confirmEntry(item.id, 'restore')}>
          <Text style={styles.restoreText}>Restore</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.actionButton, styles.deleteButton]} onPress={() => confirmEntry(item.id, 'purge')}>
          <Text style={styles.deleteText}>Delete</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderItem = ({ item }: { item: Transaction }) => {
    return (
      <View style={styles.transactionCard}>
        <View style={styles.transactionInfo}>
          <Text style={styles.particular}>{item.particular}</Text>
          <Text style={styles.date}>
            Deleted on {item.deletedAt ? new Date(item.deletedAt).toLocaleDateString() : 'Unknown'}
          </Text>
        </View>
        
        <View style={styles.amountContainer}>
          <Text style={styles.amount}>
            {settings.currency}{item.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </Text>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity 
            style={[styles.actionButton, styles.restoreButton]}
            onPress={() => handleRestore(item.id)}
          >
            <Text style={styles.restoreText}>Restore</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.actionButton, styles.deleteButton]}
            onPress={() => handleHardDelete(item.id)}
          >
            <Text style={styles.deleteText}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title="Recently Deleted" />

      {deletedTransactions.length === 0 && deletedEntries.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>🗑️</Text>
          <Text style={styles.emptyText}>No deleted items</Text>
          <Text style={styles.emptySubText}>Transactions and entries you delete will appear here.</Text>
        </View>
      ) : (
        <SectionList
          sections={[
            { title: 'Transactions', data: deletedTransactions as any[] },
            { title: 'Cash & Bank entries', data: deletedEntries as any[] },
          ].filter((sec) => sec.data.length > 0)}
          keyExtractor={(item: any) => item.id}
          renderItem={({ item, section }) =>
            section.title === 'Transactions' ? renderItem({ item } as any) : renderEntry({ item } as any)
          }
          renderSectionHeader={({ section }) => <Text style={styles.sectionHeader}>{section.title}</Text>}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  listContent: {
    padding: theme.spacing['2xl'],
    paddingBottom: Math.max(insets.bottom + 24, theme.spacing['2xl']),
    gap: theme.spacing.lg,
  },
  transactionCard: {
    backgroundColor: theme.colors.glass,
    borderRadius: theme.radii.xl,
    padding: theme.spacing.lg,
    ...theme.shadows.sm,
  },
  transactionInfo: {
    marginBottom: theme.spacing.sm,
  },
  particular: {
    fontSize: theme.typography.sizes.md,
    fontWeight: theme.typography.weights.semibold as '600',
    color: theme.colors.text,
    marginBottom: 4,
  },
  date: {
    fontSize: theme.typography.sizes.xs,
    color: theme.colors.textSecondary,
  },
  amountContainer: {
    marginBottom: theme.spacing.md,
  },
  amount: {
    fontSize: theme.typography.sizes.lg,
    fontWeight: theme.typography.weights.bold as '700',
    color: theme.colors.text,
  },
  actions: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingTop: theme.spacing.md,
  },
  actionButton: {
    flex: 1,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restoreButton: {
    backgroundColor: theme.colors.primary + '15',
  },
  restoreText: {
    color: theme.colors.primary,
    fontWeight: '600',
    fontSize: theme.typography.sizes.sm,
  },
  deleteButton: {
    backgroundColor: theme.colors.danger + '15',
  },
  deleteText: {
    color: theme.colors.danger,
    fontWeight: '600',
    fontSize: theme.typography.sizes.sm,
  },
  sectionHeader: {
    fontSize: theme.typography.sizes.xs,
    fontWeight: '700',
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: theme.spacing.lg,
    marginBottom: theme.spacing.xs,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.spacing['2xl'],
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: theme.spacing.lg,
  },
  emptyText: {
    fontSize: theme.typography.sizes.lg,
    fontWeight: theme.typography.weights.semibold as '600',
    color: theme.colors.text,
    marginBottom: theme.spacing.sm,
  },
  emptySubText: {
    fontSize: theme.typography.sizes.sm,
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },
});
