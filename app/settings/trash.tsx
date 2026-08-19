import React, { useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import { useTransactionsStore } from '@/src/store/transactions';
import { useSettingsStore } from '@/src/store/settings';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { Transaction } from '@/src/types';

export default function TrashScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const { deletedTransactions, loadDeletedTransactions, restoreTransaction, permanentlyDeleteTransaction } = useTransactionsStore();
  const { settings } = useSettingsStore();

  useEffect(() => {
    loadDeletedTransactions();
  }, [loadDeletedTransactions]);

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
      <Stack.Screen 
        options={{
          title: 'Recently Deleted',
          headerStyle: { backgroundColor: theme.colors.background },
          headerShadowVisible: false,
          headerTintColor: theme.colors.text,
          headerLeft: () => (
            <TouchableOpacity onPress={() => router.back()} style={{ paddingRight: 16 }}>
              <Text style={{ fontSize: 24, color: theme.colors.text }}>←</Text>
            </TouchableOpacity>
          ),
        }} 
      />

      {deletedTransactions.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>🗑️</Text>
          <Text style={styles.emptyText}>No deleted transactions</Text>
          <Text style={styles.emptySubText}>Transactions you delete will appear here.</Text>
        </View>
      ) : (
        <FlatList
          data={deletedTransactions}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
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
    backgroundColor: theme.colors.background,
  },
  listContent: {
    padding: theme.spacing['2xl'],
    paddingBottom: Math.max(insets.bottom + 24, theme.spacing['2xl']),
    gap: theme.spacing.lg,
  },
  transactionCard: {
    backgroundColor: theme.colors.surface,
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
