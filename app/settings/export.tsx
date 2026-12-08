import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useTransactionsStore } from '@/src/store/transactions';
import { useAccountsStore } from '@/src/store/accounts';
import { logActivity } from '@/src/services/activityLog';
import { useCardsStore } from '@/src/store/cards';
import { useCategoriesStore } from '@/src/store/categories';
import { useStatementsStore } from '@/src/store/statements';
import { useBillsStore } from '@/src/store/bills';
import { useLoansStore } from '@/src/store/loans';
import { useSettingsStore } from '@/src/store/settings';
import { ScreenHeader } from '@/src/components/ui';

type ExportCategory = 'all' | 'transactions' | 'cards' | 'statements' | 'entries';
type ExportFormat = 'csv' | 'json';

export default function ExportScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();

  const { transactions } = useTransactionsStore();
  const { accounts, entries } = useAccountsStore();
  const { cards } = useCardsStore();
  const { categories } = useCategoriesStore();
  const { statements } = useStatementsStore();
  const { bills, occurrences: billOccurrences } = useBillsStore();
  const { loans, entries: loanEntries } = useLoansStore();
  const { settings } = useSettingsStore();

  useEffect(() => {
    void useBillsStore.getState().loadAll();
    void useLoansStore.getState().loadAll();
  }, []);

  const [selectedCategory, setSelectedCategory] = useState<ExportCategory>('all');
  const [selectedFormat, setSelectedFormat] = useState<ExportFormat>('csv');
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    try {
      setIsExporting(true);
      const timestamp = new Date().toISOString().split('T')[0];

      if (selectedFormat === 'json') {
        // --- JSON EXPORT ---
        let exportData: any = {};
        if (selectedCategory === 'all') {
          exportData = {
            exportDate: new Date().toISOString(),
            version: 1,
            cards,
            transactions,
            categories,
            statements,
            loans,
            loanEntries,
            bills,
            billOccurrences,
            settings,
          };
        } else if (selectedCategory === 'transactions') {
          exportData = { exportDate: new Date().toISOString(), transactions };
        } else if (selectedCategory === 'cards') {
          exportData = { exportDate: new Date().toISOString(), cards };
        } else if (selectedCategory === 'statements') {
          exportData = { exportDate: new Date().toISOString(), statements };
        } else if (selectedCategory === 'entries') {
          exportData = { exportDate: new Date().toISOString(), accounts, accountEntries: entries };
        }

        const jsonString = JSON.stringify(exportData, null, 2);
        const fileName = `SuiDhaaga_${selectedCategory}_${timestamp}.json`;
        const fileUri = `${FileSystem.documentDirectory}${fileName}`;

        await FileSystem.writeAsStringAsync(fileUri, jsonString, {
          encoding: FileSystem.EncodingType.UTF8,
        });

        const isSharingAvailable = await Sharing.isAvailableAsync();
        if (isSharingAvailable) {
          await Sharing.shareAsync(fileUri, {
            mimeType: 'application/json',
            dialogTitle: `Export SuiDhaaga ${selectedCategory} (JSON)`,
            UTI: 'public.json',
          });
        } else {
          Alert.alert('Success', `File saved to ${fileUri}`);
        }
      } else {
        // --- CSV EXPORT ---
        let csvContent = '';
        const fileName = `SuiDhaaga_${selectedCategory}_${timestamp}.csv`;

        if (selectedCategory === 'transactions' || selectedCategory === 'all') {
          csvContent += '--- TRANSACTIONS ---\n';
          csvContent += 'Date,Amount,Particular,Category,Card,Nature (Acche/Faltu),Notes\n';

          transactions.forEach((t) => {
            const category = categories.find((c) => c.id === t.categoryId)?.name || 'Unknown';
            const card = cards.find((c) => c.id === t.cardId);
            const cardName = card ? `${card.bankName} ${card.cardName} (••${card.lastFourDigits})` : 'Unknown';
            const date = new Date(t.transactionDate).toISOString().split('T')[0];
            const amount = t.amount.toString();
            const particular = `"${(t.particular || '').replace(/"/g, '""')}"`;
            const nature = t.expenseNature === 'faltu' ? 'Faltu' : 'Acche';
            const notes = `"${(t.notes || '').replace(/"/g, '""')}"`;

            csvContent += `${date},${amount},${particular},"${category}","${cardName}",${nature},${notes}\n`;
          });
        }

        if (selectedCategory === 'cards' || selectedCategory === 'all') {
          if (selectedCategory === 'all') csvContent += '\n--- CARDS ---\n';
          csvContent += 'Bank,Card Name,Last 4,Type,Credit Limit,Billing Date,Due Date\n';

          cards.forEach((c) => {
            const type = c.isPrimary ? 'Primary' : 'Add-on';
            csvContent += `"${c.bankName}","${c.cardName}",${c.lastFourDigits},${type},${c.creditLimit || 0},${c.billingDate},${c.dueDate}\n`;
          });
        }

        if (selectedCategory === 'statements' || selectedCategory === 'all') {
          if (selectedCategory === 'all') csvContent += '\n--- STATEMENTS ---\n';
          csvContent += 'Card,Period Start,Period End,Statement Amount,Minimum Due,Due Date,Payment Status,Amount Paid,Paid Date\n';

          statements.forEach((s) => {
            const card = cards.find((c) => c.id === s.cardId);
            const cardName = card ? `${card.bankName} ${card.cardName}` : 'Unknown';
            csvContent += `"${cardName}",${s.periodStart},${s.periodEnd},${s.statementAmount},${s.minimumDue || 0},${s.dueDate},${s.paymentStatus},${s.amountPaid || 0},${s.paidDate || ''}\n`;
          });
        }

        if (selectedCategory === 'entries' || selectedCategory === 'all') {
          if (selectedCategory === 'all') csvContent += '\n--- CASH & BANK ENTRIES ---\n';
          csvContent += 'Date,Kind,Amount,Particular,Account,Category,Nature (Acche/Faltu),Notes\n';
          entries.forEach((e) => {
            const account = accounts.find((a) => a.id === e.accountId);
            const accountName = account ? `${account.bankName ? account.bankName + ' ' : ''}${account.name}${account.lastFour ? ' (••' + account.lastFour + ')' : ''}` : 'Unknown';
            const category = categories.find((c) => c.id === e.categoryId)?.name || '';
            const nature = e.expenseNature === 'faltu' ? 'Faltu' : 'Acche';
            const particular = `"${(e.particular || '').replace(/"/g, '""')}"`;
            const notes = `"${(e.notes || '').replace(/"/g, '""')}"`;
            csvContent += `${e.entryDate},${e.kind},${e.amount},${particular},"${accountName}","${category}",${nature},${notes}\n`;
          });
        }

        const fileUri = `${FileSystem.documentDirectory}${fileName}`;
        await FileSystem.writeAsStringAsync(fileUri, csvContent, {
          encoding: FileSystem.EncodingType.UTF8,
        });

        const isSharingAvailable = await Sharing.isAvailableAsync();
        if (isSharingAvailable) {
          await Sharing.shareAsync(fileUri, {
            mimeType: 'text/csv',
            dialogTitle: `Export SuiDhaaga ${selectedCategory} (CSV)`,
            UTI: 'public.comma-separated-values-text',
          });
        } else {
          Alert.alert('Success', `File saved to ${fileUri}`);
        }
      }
    } catch (error: any) {
      console.error('Export error:', error);
      Alert.alert('Export Failed', error?.message || 'An error occurred while exporting your data.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title="Export" />

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.delay(100).duration(400)} style={styles.heroCard}>
          <View style={styles.heroIconBadge}>
            <Text style={styles.heroIcon}>📊</Text>
          </View>
          <Text style={styles.title}>Export Your Financial Data</Text>
          <Text style={styles.description}>
            Generate clean spreadsheets (CSV) or JSON exports for accounting, Excel, Google Sheets, or custom backups.
          </Text>
        </Animated.View>

        {/* Stats Strip */}
        <Animated.View entering={FadeInDown.delay(150).duration(400)} style={styles.statsStrip}>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{transactions.length}</Text>
            <Text style={styles.statLbl}>Expenses</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{cards.length}</Text>
            <Text style={styles.statLbl}>Cards</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{statements.length}</Text>
            <Text style={styles.statLbl}>Statements</Text>
          </View>
        </Animated.View>

        {/* Step 1: Select Category */}
        <Animated.View entering={FadeInDown.delay(200).duration(400)} style={styles.section}>
          <Text style={styles.sectionTitle}>1. Choose Data Scope</Text>
          <View style={styles.categoryGrid}>
            {[
              { id: 'all' as ExportCategory, title: 'All Data', sub: 'Everything combined', icon: '🗂️' },
              { id: 'transactions' as ExportCategory, title: 'Transactions Only', sub: `${transactions.length} expenses with Acche/Faltu`, icon: '💳' },
              { id: 'cards' as ExportCategory, title: 'Cards Only', sub: `${cards.length} cards & limits`, icon: '💳' },
              { id: 'statements' as ExportCategory, title: 'Statements Only', sub: `${statements.length} billing cycles`, icon: '📄' },
              { id: 'entries' as ExportCategory, title: 'Cash & Bank Only', sub: `${entries.length} cash/bank entries`, icon: '🏦' },
            ].map((cat) => {
              const isSelected = selectedCategory === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={[styles.categoryCard, isSelected && styles.categoryCardActive]}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setSelectedCategory(cat.id);
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.categoryIcon}>{cat.icon}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.categoryTitle, isSelected && styles.categoryTitleActive]}>
                      {cat.title}
                    </Text>
                    <Text style={styles.categorySub}>{cat.sub}</Text>
                  </View>
                  {isSelected && <Text style={styles.checkIcon}>✓</Text>}
                </TouchableOpacity>
              );
            })}
          </View>
        </Animated.View>

        {/* Step 2: Select Format */}
        <Animated.View entering={FadeInDown.delay(250).duration(400)} style={styles.section}>
          <Text style={styles.sectionTitle}>2. Choose Export Format</Text>
          <View style={styles.formatRow}>
            <TouchableOpacity
              style={[styles.formatBtn, selectedFormat === 'csv' && styles.formatBtnActive]}
              onPress={() => {
                Haptics.selectionAsync();
                setSelectedFormat('csv');
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.formatIcon}>📈</Text>
              <Text style={[styles.formatTitle, selectedFormat === 'csv' && styles.formatTitleActive]}>
                CSV (.csv)
              </Text>
              <Text style={styles.formatSub}>Excel / Google Sheets</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.formatBtn, selectedFormat === 'json' && styles.formatBtnActive]}
              onPress={() => {
                Haptics.selectionAsync();
                setSelectedFormat('json');
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.formatIcon}>⚙️</Text>
              <Text style={[styles.formatTitle, selectedFormat === 'json' && styles.formatTitleActive]}>
                JSON (.json)
              </Text>
              <Text style={styles.formatSub}>Developer / Structured</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </ScrollView>

      {/* Sticky Bottom Action */}
      <View style={styles.footer}>
        <TouchableOpacity 
          style={styles.exportButton} 
          onPress={handleExport}
          disabled={isExporting}
          activeOpacity={0.85}
        >
          {isExporting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.exportButtonText}>
              ⬇️ Export {selectedCategory.toUpperCase()} as {selectedFormat.toUpperCase()}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    padding: theme.spacing['2xl'],
    paddingBottom: 40,
  },
  heroCard: {
    backgroundColor: theme.colors.glass,
    borderRadius: theme.radii.xl,
    padding: theme.spacing.xl,
    alignItems: 'center',
    marginBottom: theme.spacing.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadows.sm,
  },
  heroIconBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.md,
  },
  heroIcon: {
    fontSize: 28,
  },
  title: {
    fontSize: theme.typography.sizes.lg,
    fontWeight: '700',
    color: theme.colors.text,
    textAlign: 'center',
    marginBottom: 6,
  },
  description: {
    fontSize: theme.typography.sizes.sm,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: theme.colors.glass,
    borderRadius: theme.radii.lg,
    paddingVertical: theme.spacing.md,
    marginBottom: theme.spacing.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  statBox: {
    alignItems: 'center',
    flex: 1,
  },
  statVal: {
    fontSize: theme.typography.sizes.md,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  statLbl: {
    fontSize: 10,
    color: theme.colors.textTertiary,
    textTransform: 'uppercase',
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: theme.colors.border,
  },
  section: {
    marginBottom: theme.spacing.xl,
  },
  sectionTitle: {
    fontSize: theme.typography.sizes.xs,
    fontWeight: '700',
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: theme.spacing.md,
  },
  categoryGrid: {
    gap: theme.spacing.sm,
  },
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    borderRadius: theme.radii.lg,
    padding: theme.spacing.md,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    gap: 12,
  },
  categoryCardActive: {
    backgroundColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
    borderColor: theme.colors.primary,
  },
  categoryIcon: {
    fontSize: 22,
  },
  categoryTitle: {
    fontSize: theme.typography.sizes.sm,
    fontWeight: '600',
    color: theme.colors.text,
  },
  categoryTitleActive: {
    color: theme.colors.primary,
    fontWeight: '700',
  },
  categorySub: {
    fontSize: 11,
    color: theme.colors.textTertiary,
    marginTop: 1,
  },
  checkIcon: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  formatRow: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  formatBtn: {
    flex: 1,
    backgroundColor: theme.colors.glass,
    borderRadius: theme.radii.lg,
    padding: theme.spacing.lg,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: theme.colors.border,
  },
  formatBtnActive: {
    backgroundColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
    borderColor: theme.colors.primary,
  },
  formatIcon: {
    fontSize: 24,
    marginBottom: 6,
  },
  formatTitle: {
    fontSize: theme.typography.sizes.sm,
    fontWeight: '600',
    color: theme.colors.text,
    marginBottom: 2,
  },
  formatTitleActive: {
    color: theme.colors.primary,
    fontWeight: '700',
  },
  formatSub: {
    fontSize: 10,
    color: theme.colors.textTertiary,
    textAlign: 'center',
  },
  footer: {
    backgroundColor: theme.colors.glass,
    paddingHorizontal: theme.spacing['2xl'],
    paddingTop: theme.spacing.md,
    paddingBottom: Math.max(insets.bottom, theme.spacing.lg),
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  exportButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radii.xl,
    paddingVertical: theme.spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportButtonText: {
    color: '#FFFFFF',
    fontSize: theme.typography.sizes.sm,
    fontWeight: '700',
  },
});
