import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  TouchableWithoutFeedback,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { SheetCreditCard } from '@/src/types/sheet';
import { EXCEL_COLORS, useExcelColors } from '@/src/constants/excelTheme';
import { formatRupee } from '@/src/utils/sheetFormatters';

interface KeypadModalProps {
  visible: boolean;
  date: string;
  card: SheetCreditCard | null;
  currentAmount: number;
  currentNote?: string;
  currencySymbol?: string;
  onSave: (amount: number, note?: string) => void;
  onClose: () => void;
}

export const KeypadModal: React.FC<KeypadModalProps> = ({
  visible,
  date,
  card,
  currentAmount,
  currentNote = '',
  currencySymbol = '₹',
  onSave,
  onClose,
}) => {
  const C = useExcelColors();
  const styles = getStyles(C);
  const [expression, setExpression] = useState('');
  const [note, setNote] = useState('');
  const [showNoteInput, setShowNoteInput] = useState(false);

  useEffect(() => {
    if (visible) {
      setExpression(currentAmount > 0 ? currentAmount.toString() : '');
      setNote(currentNote || '');
      setShowNoteInput(!!currentNote);
    }
  }, [visible, currentAmount, currentNote]);

  const triggerHaptic = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {
      // ignore
    }
  };

  const handleDigit = (digit: string) => {
    triggerHaptic();
    setExpression((prev) => {
      if (digit === '.') {
        const lastOpIndex = Math.max(prev.lastIndexOf('+'), prev.lastIndexOf('-'));
        const currentOperand = prev.substring(lastOpIndex + 1);
        if (currentOperand.includes('.')) return prev;
        if (currentOperand === '') return prev + '0.';
      }
      return prev + digit;
    });
  };

  const handleOperator = (op: '+' | '-') => {
    triggerHaptic();
    setExpression((prev) => {
      if (!prev) return '';
      const lastChar = prev.slice(-1);
      if (lastChar === '+' || lastChar === '-') {
        return prev.slice(0, -1) + op;
      }
      return prev + op;
    });
  };

  const handleBackspace = () => {
    triggerHaptic();
    setExpression((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    triggerHaptic();
    setExpression('');
  };

  const handleQuickAdd = (addVal: number) => {
    triggerHaptic();
    const evaluated = evaluateExpression(expression);
    const newTotal = (evaluated || 0) + addVal;
    setExpression(newTotal.toString());
  };

  const evaluateExpression = (expr: string): number => {
    if (!expr) return 0;
    try {
      let clean = expr.trim();
      while (clean.endsWith('+') || clean.endsWith('-')) {
        clean = clean.slice(0, -1);
      }
      if (!clean) return 0;

      const parts = clean.split(/(?=[+-])/);
      let sum = 0;
      for (const part of parts) {
        const val = parseFloat(part);
        if (!isNaN(val)) {
          sum += val;
        }
      }
      return Math.max(0, sum);
    } catch {
      return 0;
    }
  };

  const computedValue = evaluateExpression(expression);

  const handleSave = () => {
    triggerHaptic();
    onSave(computedValue, note.trim() || undefined);
    onClose();
  };

  if (!card) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.modalOverlay}>
          <TouchableWithoutFeedback>
            <View style={styles.sheetContainer}>
              {/* Header Info */}
              <View style={styles.cardHeader}>
                <View style={styles.cardHeaderLeft}>
                  <View style={styles.bankBadge}>
                    <Text style={styles.bankBadgeText}>{card.bank}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardVariantText} numberOfLines={1}>
                      {card.variant}
                    </Text>
                    <Text style={styles.cardDetailsSub}>
                      {card.holder} • {card.type} {card.last4 ? `(••${card.last4})` : ''}
                    </Text>
                  </View>
                </View>
                <View style={styles.dateBadge}>
                  <Text style={styles.dateBadgeText}>{date}</Text>
                </View>
              </View>

              {/* Display Box */}
              <View style={styles.displayContainer}>
                <View style={styles.displayTopRow}>
                  <Text style={styles.expressionText} numberOfLines={1}>
                    {expression || '0'}
                  </Text>
                  {expression.includes('+') || expression.includes('-') ? (
                    <Text style={styles.evalResultPreview}>
                      = {formatRupee(computedValue, true, currencySymbol)}
                    </Text>
                  ) : null}
                </View>

                {/* Optional Note row or note toggle */}
                {showNoteInput ? (
                  <View style={styles.noteInputRow}>
                    <TextInput
                      style={styles.noteInput}
                      placeholder="Add note (optional)..."
                      placeholderTextColor="#9CA3AF"
                      value={note}
                      onChangeText={setNote}
                      maxLength={40}
                    />
                    <TouchableOpacity
                      style={styles.hideNoteBtn}
                      onPress={() => {
                        setNote('');
                        setShowNoteInput(false);
                      }}
                    >
                      <Text style={{ fontSize: 16, color: '#9CA3AF' }}>✕</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.addNoteToggleBtn}
                    onPress={() => setShowNoteInput(true)}
                  >
                    <Text style={styles.addNoteToggleText}>+ Add Note</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Quick Add Chips */}
              <View style={styles.quickAddRow}>
                {[100, 500, 1000, 2000].map((val) => (
                  <TouchableOpacity
                    key={`qa-${val}`}
                    style={styles.quickAddChip}
                    onPress={() => handleQuickAdd(val)}
                  >
                    <Text style={styles.quickAddChipText}>+{val}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Number Keypad Grid */}
              <View style={styles.keypadGrid}>
                {/* Row 1 */}
                <View style={styles.keypadRow}>
                  <TouchableOpacity style={styles.keypadBtn} onPress={() => handleDigit('7')}>
                    <Text style={styles.keypadDigit}>7</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.keypadBtn} onPress={() => handleDigit('8')}>
                    <Text style={styles.keypadDigit}>8</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.keypadBtn} onPress={() => handleDigit('9')}>
                    <Text style={styles.keypadDigit}>9</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.keypadBtn, styles.operatorBtn]} onPress={() => handleOperator('+')}>
                    <Text style={styles.operatorText}>+</Text>
                  </TouchableOpacity>
                </View>

                {/* Row 2 */}
                <View style={styles.keypadRow}>
                  <TouchableOpacity style={styles.keypadBtn} onPress={() => handleDigit('4')}>
                    <Text style={styles.keypadDigit}>4</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.keypadBtn} onPress={() => handleDigit('5')}>
                    <Text style={styles.keypadDigit}>5</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.keypadBtn} onPress={() => handleDigit('6')}>
                    <Text style={styles.keypadDigit}>6</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.keypadBtn, styles.operatorBtn]} onPress={() => handleOperator('-')}>
                    <Text style={styles.operatorText}>−</Text>
                  </TouchableOpacity>
                </View>

                {/* Row 3 */}
                <View style={styles.keypadRow}>
                  <TouchableOpacity style={styles.keypadBtn} onPress={() => handleDigit('1')}>
                    <Text style={styles.keypadDigit}>1</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.keypadBtn} onPress={() => handleDigit('2')}>
                    <Text style={styles.keypadDigit}>2</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.keypadBtn} onPress={() => handleDigit('3')}>
                    <Text style={styles.keypadDigit}>3</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.keypadBtn, styles.backspaceBtn]} onPress={handleBackspace}>
                    <Text style={styles.backspaceText}>⌫</Text>
                  </TouchableOpacity>
                </View>

                {/* Row 4 */}
                <View style={styles.keypadRow}>
                  <TouchableOpacity style={[styles.keypadBtn, styles.clearBtn]} onPress={handleClear}>
                    <Text style={styles.clearBtnText}>C</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.keypadBtn} onPress={() => handleDigit('0')}>
                    <Text style={styles.keypadDigit}>0</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.keypadBtn} onPress={() => handleDigit('.')}>
                    <Text style={styles.keypadDigit}>.</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.keypadBtn, styles.saveKeypadBtn]} onPress={handleSave}>
                    <Text style={styles.saveKeypadBtnText}>✓</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Bottom Action Footer */}
              <View style={styles.modalFooter}>
                <TouchableOpacity style={styles.cancelFooterBtn} onPress={onClose}>
                  <Text style={styles.cancelFooterBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.saveFooterBtn} onPress={handleSave}>
                  <Text style={styles.saveFooterBtnText}>
                    Save {computedValue > 0 ? formatRupee(computedValue, true, currencySymbol) : ''}
                  </Text>
                </TouchableOpacity>
              </View>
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
    paddingTop: 16,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    elevation: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  bankBadge: {
    backgroundColor: '#0F3876',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  bankBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  cardVariantText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  cardDetailsSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  dateBadge: {
    backgroundColor: C.variantHeaderBg,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.variantHeaderBorder,
  },
  dateBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#000000',
  },
  displayContainer: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginBottom: 12,
  },
  displayTopRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  expressionText: {
    fontSize: 28,
    fontWeight: '800',
    color: '#0F172A',
    flex: 1,
  },
  evalResultPreview: {
    fontSize: 18,
    fontWeight: '700',
    color: C.primary,
    marginLeft: 8,
  },
  noteInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  noteInput: {
    flex: 1,
    fontSize: 13,
    color: '#334155',
    paddingVertical: 2,
  },
  hideNoteBtn: {
    padding: 4,
  },
  addNoteToggleBtn: {
    marginTop: 6,
    alignSelf: 'flex-start',
  },
  addNoteToggleText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  quickAddRow: {
    flexDirection: 'row',
    gap: 8,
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
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  keypadGrid: {
    gap: 8,
    marginBottom: 14,
  },
  keypadRow: {
    flexDirection: 'row',
    gap: 8,
  },
  keypadBtn: {
    flex: 1,
    height: 52,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  keypadDigit: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0F172A',
  },
  operatorBtn: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  operatorText: {
    fontSize: 22,
    fontWeight: '800',
    color: '#2563EB',
  },
  backspaceBtn: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  backspaceText: {
    fontSize: 20,
    color: '#DC2626',
    fontWeight: '700',
  },
  clearBtn: {
    backgroundColor: '#F1F5F9',
  },
  clearBtnText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#64748B',
  },
  saveKeypadBtn: {
    backgroundColor: C.primary,
    borderColor: C.primary,
  },
  saveKeypadBtnText: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelFooterBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelFooterBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
  },
  saveFooterBtn: {
    flex: 2,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: C.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: C.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  saveFooterBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
