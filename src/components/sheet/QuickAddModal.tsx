import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  TouchableWithoutFeedback,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { SheetCreditCard, SheetCycle } from '@/src/types/sheet';
import { EXCEL_COLORS, useExcelColors } from '@/src/constants/excelTheme';
import { formatRupee, formatSheetDate } from '@/src/utils/sheetFormatters';

interface QuickAddModalProps {
  visible: boolean;
  cards: SheetCreditCard[];
  activeCycle: SheetCycle;
  currencySymbol?: string;
  onSave: (date: string, cardId: string, amount: number, note?: string) => void;
  onClose: () => void;
}

export const QuickAddModal: React.FC<QuickAddModalProps> = ({
  visible,
  cards,
  activeCycle,
  currencySymbol = '₹',
  onSave,
  onClose,
}) => {
  const C = useExcelColors();
  const styles = getStyles(C);
  const [selectedCardId, setSelectedCardId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [amountStr, setAmountStr] = useState<string>('');
  const [note, setNote] = useState<string>('');

  useEffect(() => {
    if (visible) {
      if (cards.length > 0 && !selectedCardId) {
        setSelectedCardId(cards[0].id);
      }
      
      const cycleDates = Array.isArray(activeCycle?.dates) ? activeCycle.dates : [];
      const todayFormatted = formatSheetDate(new Date());
      if (cycleDates.includes(todayFormatted)) {
        setSelectedDate(todayFormatted);
      } else if (cycleDates.length > 0) {
        setSelectedDate(cycleDates[0]);
      }

      setAmountStr('');
      setNote('');
    }
  }, [visible, cards, activeCycle]);

  const triggerHaptic = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {
      // ignore
    }
  };

  const handleQuickAddChip = (val: number) => {
    triggerHaptic();
    const curr = parseFloat(amountStr) || 0;
    setAmountStr((curr + val).toString());
  };

  const handleSave = () => {
    const num = parseFloat(amountStr);
    if (!num || num <= 0 || !selectedCardId || !selectedDate) {
      return;
    }
    triggerHaptic();
    onSave(selectedDate, selectedCardId, num, note.trim() || undefined);
    onClose();
  };

  const amountVal = parseFloat(amountStr) || 0;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.modalOverlay}>
          <TouchableWithoutFeedback>
            <View style={styles.sheetContainer}>
              <View style={styles.titleRow}>
                <Text style={styles.titleText}>⚡ Quick Expense Entry</Text>
                <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
                  <Text style={styles.closeBtnText}>✕</Text>
                </TouchableOpacity>
              </View>

              {/* 1. Select Card */}
              <Text style={styles.sectionLabel}>Select Card</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.cardScrollContent}
              >
                {cards.map((c) => {
                  const isSelected = c.id === selectedCardId;
                  return (
                    <TouchableOpacity
                      key={`quick-card-${c.id}`}
                      style={[styles.cardPill, isSelected && styles.cardPillSelected]}
                      onPress={() => {
                        triggerHaptic();
                        setSelectedCardId(c.id);
                      }}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.cardPillBank, isSelected && styles.cardPillBankSelected]}>
                        {c.bank}
                      </Text>
                      <Text
                        style={[styles.cardPillName, isSelected && styles.cardPillNameSelected]}
                        numberOfLines={1}
                      >
                        {c.variant}
                      </Text>
                      <Text style={[styles.cardPillHolder, isSelected && styles.cardPillHolderSelected]}>
                        {c.holder} {c.last4 ? `••${c.last4}` : ''}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* 2. Select Date */}
              <Text style={styles.sectionLabel}>Select Date</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.dateScrollContent}
              >
                {(activeCycle?.dates || []).map((d) => {
                  const isSelected = d === selectedDate;
                  return (
                    <TouchableOpacity
                      key={`quick-date-${d}`}
                      style={[styles.dateChip, isSelected && styles.dateChipSelected]}
                      onPress={() => {
                        triggerHaptic();
                        setSelectedDate(d);
                      }}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.dateChipText, isSelected && styles.dateChipTextSelected]}>
                        {d}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* 3. Amount Field */}
              <Text style={styles.sectionLabel}>Amount ({currencySymbol})</Text>
              <View style={styles.amountInputBox}>
                <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                <TextInput
                  style={styles.amountInput}
                  placeholder="0.00"
                  placeholderTextColor="#94A3B8"
                  keyboardType="decimal-pad"
                  value={amountStr}
                  onChangeText={setAmountStr}
                  autoFocus={false}
                />
              </View>

              {/* Quick Add Buttons */}
              <View style={styles.quickAddRow}>
                {[100, 500, 1000, 2000, 5000].map((val) => (
                  <TouchableOpacity
                    key={`qa-${val}`}
                    style={styles.quickAddChip}
                    onPress={() => handleQuickAddChip(val)}
                  >
                    <Text style={styles.quickAddChipText}>+{val}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Note Field */}
              <TextInput
                style={styles.noteField}
                placeholder="Particular / Note (optional)"
                placeholderTextColor="#94A3B8"
                value={note}
                onChangeText={setNote}
                maxLength={40}
              />

              {/* Save Button */}
              <TouchableOpacity
                style={[styles.saveBtn, amountVal <= 0 && styles.saveBtnDisabled]}
                onPress={handleSave}
                disabled={amountVal <= 0}
              >
                <Text style={styles.saveBtnText}>
                  Save {amountVal > 0 ? formatRupee(amountVal, true, currencySymbol) : ''}
                </Text>
              </TouchableOpacity>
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
    elevation: 20,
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
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  cardScrollContent: {
    gap: 8,
    paddingBottom: 14,
  },
  cardPill: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 8,
    minWidth: 120,
  },
  cardPillSelected: {
    backgroundColor: '#E8F5E9',
    borderColor: C.primary,
  },
  cardPillBank: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0F3876',
  },
  cardPillBankSelected: {
    color: C.primary,
  },
  cardPillName: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
    marginTop: 1,
  },
  cardPillNameSelected: {
    color: '#000000',
  },
  cardPillHolder: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 2,
  },
  cardPillHolderSelected: {
    color: '#1E293B',
    fontWeight: '600',
  },
  dateScrollContent: {
    gap: 6,
    paddingBottom: 14,
  },
  dateChip: {
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dateChipSelected: {
    backgroundColor: C.variantHeaderBg,
    borderColor: C.variantHeaderBorder,
  },
  dateChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  dateChipTextSelected: {
    color: '#000000',
  },
  amountInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginBottom: 10,
  },
  currencyPrefix: {
    fontSize: 24,
    fontWeight: '800',
    color: C.primary,
    marginRight: 6,
  },
  amountInput: {
    flex: 1,
    fontSize: 26,
    fontWeight: '800',
    color: '#0F172A',
  },
  quickAddRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12,
  },
  quickAddChip: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  quickAddChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  noteField: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#1E293B',
    marginBottom: 16,
  },
  saveBtn: {
    backgroundColor: C.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: C.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  saveBtnDisabled: {
    opacity: 0.45,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
});
