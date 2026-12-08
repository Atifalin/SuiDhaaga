import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system/legacy';
import * as SQLite from 'expo-sqlite';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useCardsStore } from '@/src/store/cards';
import { useTransactionsStore } from '@/src/store/transactions';
import { useSettingsStore } from '@/src/store/settings';
import { useStatementsStore } from '@/src/store/statements';
import { getDatabase, initializeDatabase, closeDatabase, reopenDatabase } from '@/src/database/database';
import { runMigrations } from '@/src/database/migrations';
import { logActivity } from '@/src/services/activityLog';
import { useAccountsStore } from '@/src/store/accounts';
import { useBillsStore } from '@/src/store/bills';
import { useLoansStore } from '@/src/store/loans';

export default function BackupScreen() {
  const theme = useAppTheme();
  const styles = getStyles(theme);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  
  const { loadCards } = useCardsStore();
  const { loadTransactions } = useTransactionsStore();
  const { loadSettings } = useSettingsStore();
  const { loadStatements } = useStatementsStore();

  const handleBackup = async () => {
    try {
      setIsLoading(true);
      
      const db = await getDatabase();
      const timestamp = new Date().toISOString().split('T')[0];
      const backupName = `SuiDhaaga_Backup_${timestamp}.db`;
      const sqliteDir = `${FileSystem.documentDirectory}SQLite/`;

      const dirInfo = await FileSystem.getInfoAsync(sqliteDir);
      if (!dirInfo.exists) {
        await FileSystem.makeDirectoryAsync(sqliteDir, { intermediates: true });
      }

      // Open a temporary database in SQLite directory
      const destDb = await SQLite.openDatabaseAsync(backupName);

      // Perform a native SQLite backup
      await SQLite.backupDatabaseAsync({
        sourceDatabase: db,
        destDatabase: destDb,
      });

      // Close the backup DB so all file locks are released
      await destDb.closeAsync();

      const backupPath = `${sqliteDir}${backupName}`;
      
      const isAvailable = await Sharing.isAvailableAsync();
      void logActivity({ event: 'backup_created', title: 'Created a database backup', refType: 'backup', data: { path: backupPath } });
      if (isAvailable) {
        await Sharing.shareAsync(backupPath, {
          mimeType: 'application/octet-stream',
          dialogTitle: 'Save SuiDhaaga Backup',
          UTI: 'public.database',
        });
      } else {
        Alert.alert('Success', `Backup saved to ${backupPath}`);
      }
    } catch (error: any) {
      console.error('Backup failed:', error);
      Alert.alert('Backup Failed', error?.message || 'An error occurred while creating the backup.');
    } finally {
      setIsLoading(false);
    }
  };

  const readBytesFromUri = async (uri: string): Promise<Uint8Array> => {
    const response = await fetch(uri);
    const buffer = await response.arrayBuffer();
    return new Uint8Array(buffer);
  };

  const handleRestore = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['*/*'],
      });

      if (result.canceled || !result.assets || result.assets.length === 0) return;
      
      const file = result.assets[0];
      const lowerName = (file.name || '').toLowerCase();
      if (!lowerName.endsWith('.db') && !lowerName.endsWith('.sqlite')) {
        Alert.alert('Invalid File', 'Please select a valid SQLite database file (.db or .sqlite)');
        return;
      }

      Alert.alert(
        'Restore Backup',
        'Are you sure? This will OVERWRITE your current data, cards, and settings with the backup file. This cannot be undone.',
        [
          { text: 'Cancel', style: 'cancel' },
          { 
            text: 'Restore', 
            style: 'destructive',
            onPress: async () => {
              setIsLoading(true);
              try {
                // 1. Read binary bytes directly via fetch() (natively supports content://, file://, etc.)
                const bytes = await readBytesFromUri(file.uri);

                if (!bytes || bytes.length === 0) {
                  throw new Error('Selected backup file is empty.');
                }

                // 2. Deserialize the binary SQLite file into an in-memory SQLite database
                const uploadedDb = await SQLite.deserializeDatabaseAsync(bytes);

                // 3. Verify SQLite integrity
                const tableCheck = await uploadedDb.getFirstAsync<{ count: number }>(
                  "SELECT count(*) as count FROM sqlite_master WHERE type='table'"
                );

                if (!tableCheck || tableCheck.count === 0) {
                  await uploadedDb.closeAsync();
                  throw new Error('The selected file is not a valid SQLite database.');
                }

                // 4. Close existing main DB connection
                await closeDatabase();

                // 5. Open fresh destination DB and overwrite it using native SQLite backup
                const mainDb = await reopenDatabase();
                await SQLite.backupDatabaseAsync({
                  sourceDatabase: uploadedDb,
                  destDatabase: mainDb,
                });

                // 6. Close the in-memory uploaded DB
                await uploadedDb.closeAsync();

                // 7. Reopen the DB singleton to pick up restored data
                const freshDb = await reopenDatabase();

                // 8. Run migrations in case backup was from an earlier schema version
                await runMigrations(freshDb);

                // 9. Reload all stores
                await loadSettings();
                await loadCards();
                await loadTransactions();
                await loadStatements();
                await useAccountsStore.getState().loadAll();
                await useBillsStore.getState().loadAll();
                await useLoansStore.getState().loadAll();
                void logActivity({ event: 'backup_restored', title: 'Restored data from a backup file', refType: 'backup' });
                
                Alert.alert('Success', 'Data restored successfully!', [
                  { text: 'OK', onPress: () => router.replace('/(tabs)/settings') }
                ]);
              } catch (err: any) {
                console.error('Restore error:', err);
                Alert.alert('Restore Failed', err?.message || 'Failed to restore database. Please check your backup file.');
              } finally {
                setIsLoading(false);
              }
            }
          }
        ]
      );
    } catch (error: any) {
      console.error('Restore failed:', error);
      Alert.alert('Error', error?.message || 'Failed to pick backup file.');
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <Stack.Screen options={{ headerShown: false }} />
      
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Backup & Restore</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView 
        style={styles.content}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 24, 24) }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.delay(100)} style={styles.card}>
          <Text style={styles.cardIcon}>📤</Text>
          <Text style={styles.cardTitle}>Create Backup</Text>
          <Text style={styles.cardDescription}>
            Export your entire database as a secure SQLite file. Keep it in a safe place like iCloud, Google Drive, or local storage.
          </Text>
          <TouchableOpacity 
            style={[styles.button, styles.primaryButton]} 
            onPress={handleBackup}
            disabled={isLoading}
          >
            {isLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Export Backup File</Text>}
          </TouchableOpacity>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(200)} style={styles.card}>
          <Text style={styles.cardIcon}>📥</Text>
          <Text style={styles.cardTitle}>Restore Data</Text>
          <Text style={styles.cardDescription}>
            Import a previously saved backup file. This will overwrite all your current data, cards, and settings.
          </Text>
          <TouchableOpacity 
            style={[styles.button, styles.secondaryButton]} 
            onPress={handleRestore}
            disabled={isLoading}
          >
            <Text style={styles.secondaryButtonText}>Select Backup File</Text>
          </TouchableOpacity>
        </Animated.View>
        
        <View style={styles.warningContainer}>
          <Text style={styles.warningTitle}>⚠️ Important Note</Text>
          <Text style={styles.warningText}>
            Because SuiDhaaga is 100% offline and privacy-first, we do not sync your data to any cloud servers. You are completely responsible for your own backups!
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const getStyles = (theme: AppTheme) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.xl,
    paddingVertical: theme.spacing.lg,
  },
  backButton: {
    padding: theme.spacing.sm,
    marginLeft: -theme.spacing.sm,
  },
  backIcon: {
    fontSize: 24,
    color: theme.colors.text,
  },
  headerTitle: {
    fontSize: theme.typography.sizes.lg,
    fontWeight: '600',
    color: theme.colors.text,
  },
  content: {
    flex: 1,
    padding: theme.spacing['2xl'],
  },
  card: {
    backgroundColor: theme.colors.glass,
    borderRadius: theme.radii.xl,
    padding: theme.spacing.xl,
    marginBottom: theme.spacing.xl,
    ...theme.shadows.sm,
  },
  cardIcon: {
    fontSize: 32,
    marginBottom: theme.spacing.md,
  },
  cardTitle: {
    fontSize: theme.typography.sizes.lg,
    fontWeight: '700',
    color: theme.colors.text,
    marginBottom: theme.spacing.xs,
  },
  cardDescription: {
    fontSize: theme.typography.sizes.sm,
    color: theme.colors.textSecondary,
    lineHeight: 20,
    marginBottom: theme.spacing.xl,
  },
  button: {
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButton: {
    backgroundColor: theme.colors.primary,
  },
  primaryButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: theme.typography.sizes.md,
  },
  secondaryButton: {
    backgroundColor: theme.colors.background,
    borderWidth: 1,
    borderColor: theme.colors.primary,
  },
  secondaryButtonText: {
    color: theme.colors.primary,
    fontWeight: '600',
    fontSize: theme.typography.sizes.md,
  },
  warningContainer: {
    padding: theme.spacing.lg,
    backgroundColor: theme.colors.danger + '10',
    borderRadius: theme.radii.lg,
    marginTop: theme.spacing.md,
  },
  warningTitle: {
    fontSize: theme.typography.sizes.sm,
    fontWeight: '700',
    color: theme.colors.danger,
    marginBottom: 4,
  },
  warningText: {
    fontSize: theme.typography.sizes.sm,
    color: theme.colors.danger,
    lineHeight: 20,
    opacity: 0.9,
  }
});
