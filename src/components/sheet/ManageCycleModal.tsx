import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  TouchableWithoutFeedback,
  Alert,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import DateTimePicker from '@react-native-community/datetimepicker';
import { toLocalISODate } from '@/src/utils/dates';
import { SheetCycle, SheetCreditCard } from '@/src/types/sheet';
import { EXCEL_COLORS, useExcelColors } from '@/src/constants/excelTheme';
import { formatRupee } from '@/src/utils/sheetFormatters';
import { useTransactionsStore } from '@/src/store/transactions';

interface ManageCycleModalProps {
  visible: boolean;
  cycles: SheetCycle[];
  activeCycleId: string;
  cards: SheetCreditCard[];
  currencySymbol?: string;
  onSwitchCycle: (cycleId: string) => void;
  onCreateCycle: (name: string, startDate: string, endDate: string) => void;
  onDeleteCycle: (cycleId: string) => void;
  onClearCycleData: () => void;
  onClose: () => void;
}

export const ManageCycleModal: React.FC<ManageCycleModalProps> = ({
  visible,
  cycles,
  activeCycleId,
  cards,
  currencySymbol = '₹',
  onSwitchCycle,
  onCreateCycle,
  onDeleteCycle,
  onClearCycleData,
  onClose,
}) => {
  const C = useExcelColors();
  const styles = getStyles(C);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [cycleName, setCycleName] = useState('');
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [datePicker, setDatePicker] = useState<'start' | 'end' | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const { addTransaction } = useTransactionsStore();

  const handleCreate = () => {
    if (!startDate || !endDate) {
      Alert.alert('Missing Dates', 'Please pick start and end dates');
      return;
    }
    onCreateCycle(cycleName.trim(), toLocalISODate(startDate), toLocalISODate(endDate));
    setShowCreateForm(false);
    setCycleName('');
    setStartDate(null);
    setEndDate(null);
  };

  const handleSyncToTransactions = async () => {
    const activeCycle = cycles.find((c) => c.id === activeCycleId);
    if (!activeCycle) return;

    // Collect all entries with amount > 0
    const entries: { date: string; cardId: string; amount: number; note?: string }[] = [];
    const cycleData = (activeCycle.data && typeof activeCycle.data === 'object') ? activeCycle.data : {};
    Object.entries(cycleData).forEach(([date, cardRow]) => {
      if (cardRow && typeof cardRow === 'object') {
        Object.entries(cardRow).forEach(([cardId, cell]) => {
          if (cell && cell.amount > 0) {
            entries.push({ date, cardId, amount: cell.amount, note: cell.note });
          }
        });
      }
    });

    if (entries.length === 0) {
      Alert.alert('No Expenses', 'The active sheet has no expenses to sync.');
      return;
    }

    Alert.alert(
      'Sync to App Transactions',
      `This will import ${entries.length} expenses from this sheet into your wallet transactions so they reflect in your balance & reports. Proceed?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Import Now',
          onPress: async () => {
            setIsSyncing(true);
            try {
              for (const item of entries) {
                // Find matching card
                const card = cards.find((c) => c.id === item.cardId);
                const desc = item.note || `Sheet Entry - ${card ? `${card.bank} ${card.variant}` : 'Card'}`;
                
                await addTransaction({
                  cardId: item.cardId,
                  amount: item.amount,
                  particular: desc,
                  categoryId: 'other', // default category
                  transactionDate: new Date().toISOString(),
                  notes: `Imported from Baba's Sheet (${item.date})`,
                  expenseNature: 'acche',
                });
              }
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              Alert.alert('Success', `Successfully imported ${entries.length} expenses into your transactions!`);
              onClose();
            } catch (err) {
              console.error('Failed to sync sheet transactions:', err);
              Alert.alert('Error', 'Failed to import some transactions.');
            } finally {
              setIsSyncing(false);
            }
          },
        },
      ]
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.modalOverlay}>
          <TouchableWithoutFeedback>
            <View style={styles.sheetContainer}>
              <View style={styles.titleRow}>
                <Text style={styles.titleText}>⚙️ Manage Sheet Cycles</Text>
                <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
                  <Text style={styles.closeBtnText}>✕</Text>
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.scrollArea} showsVerticalScrollIndicator={false}>
                {/* 1. Active / Saved Cycles */}
                <Text style={styles.sectionLabel}>Select Sheet Cycle</Text>
                <View style={styles.cycleList}>
                  {(cycles || []).map((c) => {
                    const isActive = c.id === activeCycleId;
                    // Count total spent in cycle
                    let totalSpent = 0;
                    const cData = (c.data && typeof c.data === 'object') ? c.data : {};
                    Object.values(cData).forEach((row) => {
                      if (row && typeof row === 'object') {
                        Object.values(row).forEach((cell) => {
                          totalSpent += cell?.amount || 0;
                        });
                      }
                    });

                    const cDates = Array.isArray(c.dates) ? c.dates : [];

                    return (
                      <TouchableOpacity
                        key={c.id}
                        style={[styles.cycleItem, isActive && styles.cycleItemActive]}
                        onPress={() => onSwitchCycle(c.id)}
                        activeOpacity={0.7}
                      >
                        <View style={{ flex: 1 }}>
                          <View style={styles.cycleItemHeader}>
                            <Text style={[styles.cycleName, isActive && styles.cycleNameActive]}>
                              {c.name || 'Sheet Cycle'}
                            </Text>
                            {isActive && (
                              <View style={styles.activeTag}>
                                <Text style={styles.activeTagText}>Active</Text>
                              </View>
                            )}
                          </View>
                          <Text style={styles.cycleDates}>
                            {cDates.length} days {cDates.length > 0 ? `(${cDates[0]} → ${cDates[cDates.length - 1]})` : ''}
                          </Text>
                        </View>
                        <Text style={styles.cycleTotal}>
                          {formatRupee(totalSpent, true, currencySymbol)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* 2. Sync to Transactions Feature */}
                <TouchableOpacity
                  style={styles.syncBtn}
                  onPress={handleSyncToTransactions}
                  disabled={isSyncing}
                  activeOpacity={0.8}
                >
                  <Text style={styles.syncBtnIcon}>📥</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.syncBtnTitle}>Sync to App Transactions</Text>
                    <Text style={styles.syncBtnSubtitle}>
                      Import sheet expenses into your main transaction history
                    </Text>
                  </View>
                </TouchableOpacity>

                {/* 3. Create Cycle Toggle */}
                {showCreateForm ? (
                  <View style={styles.createForm}>
                    <Text style={styles.createFormTitle}>Create New Cycle</Text>
                    <TextInput
                      style={styles.formInput}
                      placeholder="Cycle Name (e.g. Sep-Oct 2026)"
                      placeholderTextColor="#94A3B8"
                      value={cycleName}
                      onChangeText={setCycleName}
                    />
                    <View style={styles.dateInputsRow}>
                      <TouchableOpacity
                        style={[styles.formInput, { flex: 1, justifyContent: 'center' }]}
                        onPress={() => setDatePicker('start')}
                      >
                        <Text style={{ color: startDate ? '#1E293B' : '#94A3B8', fontSize: 12 }}>
                          {startDate ? `Start: ${toLocalISODate(startDate)}` : 'Start date'}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.formInput, { flex: 1, justifyContent: 'center' }]}
                        onPress={() => setDatePicker('end')}
                      >
                        <Text style={{ color: endDate ? '#1E293B' : '#94A3B8', fontSize: 12 }}>
                          {endDate ? `End: ${toLocalISODate(endDate)}` : 'End date'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                    {datePicker && (
                      <DateTimePicker
                        value={(datePicker === 'start' ? startDate : endDate) || new Date()}
                        mode="date"
                        display="default"
                        onChange={(_, d) => {
                          setDatePicker(null);
                          if (!d) return;
                          if (datePicker === 'start') setStartDate(d);
                          else setEndDate(d);
                        }}
                      />
                    )}
                    <View style={styles.createBtnRow}>
                      <TouchableOpacity
                        style={styles.cancelCreateBtn}
                        onPress={() => setShowCreateForm(false)}
                      >
                        <Text style={styles.cancelCreateBtnText}>Cancel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.submitCreateBtn} onPress={handleCreate}>
                        <Text style={styles.submitCreateBtnText}>Create Cycle</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.newCycleBtn}
                    onPress={() => setShowCreateForm(true)}
                  >
                    <Text style={styles.newCycleBtnText}>+ Create New Cycle</Text>
                  </TouchableOpacity>
                )}

                {/* 4. Danger Zone */}
                <View style={styles.dangerZone}>
                  <TouchableOpacity
                    style={styles.dangerBtn}
                    onPress={() => {
                      Alert.alert(
                        'Clear Sheet Data',
                        'Are you sure you want to reset all cell values for this cycle? This cannot be undone.',
                        [
                          { text: 'Cancel', style: 'cancel' },
                          { text: 'Clear All', style: 'destructive', onPress: onClearCycleData },
                        ]
                      );
                    }}
                  >
                    <Text style={styles.dangerBtnText}>Reset Current Sheet Data</Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const getStyles = (C: typeof EXCEL_COLORS) => StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    maxHeight: '85%',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  titleText: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  closeBtn: {
    padding: 6,
  },
  closeBtnText: {
    fontSize: 16,
    color: '#64748B',
    fontWeight: '700',
  },
  scrollArea: {
    maxHeight: 480,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  cycleList: {
    gap: 8,
    marginBottom: 16,
  },
  cycleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    padding: 12,
  },
  cycleItemActive: {
    backgroundColor: '#E8F5E9',
    borderColor: C.primary,
  },
  cycleItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cycleName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  cycleNameActive: {
    color: C.primary,
  },
  activeTag: {
    backgroundColor: C.primary,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  activeTagText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  cycleDates: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  cycleTotal: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    padding: 12,
    gap: 12,
    marginBottom: 16,
  },
  syncBtnIcon: {
    fontSize: 24,
  },
  syncBtnTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  syncBtnSubtitle: {
    fontSize: 11,
    color: '#3B82F6',
    marginTop: 1,
  },
  newCycleBtn: {
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 16,
  },
  newCycleBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  createForm: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 12,
    marginBottom: 16,
  },
  createFormTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 8,
  },
  formInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    color: '#0F172A',
    marginBottom: 8,
  },
  dateInputsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  createBtnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  cancelCreateBtn: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  cancelCreateBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  submitCreateBtn: {
    flex: 2,
    backgroundColor: C.primary,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  submitCreateBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  dangerZone: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  dangerBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  dangerBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#EF4444',
  },
});
