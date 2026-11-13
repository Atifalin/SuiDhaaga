import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Platform,
  KeyboardAvoidingView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useStatementsStore } from '@/src/store/statements';
import { useSettingsStore } from '@/src/store/settings';
import { BillingStatement, Card } from '@/src/types';

export interface PaymentDialogProps {
  visible: boolean;
  statement: BillingStatement | null;
  card: Card | null;
  onClose: () => void;
  onSuccess?: () => void;
}

const formatDateToISO = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDateDisplay = (dateString?: string, formatOption?: string): string => {
  if (!dateString) return 'Today';
  try {
    const parts = dateString.split('T')[0].split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const date = new Date(year, month, day);
      if (!isNaN(date.getTime())) {
        if (formatOption === 'DD/MM/YYYY') {
          return `${String(day).padStart(2, '0')}/${String(month + 1).padStart(2, '0')}/${year}`;
        }
        if (formatOption === 'MM/DD/YYYY') {
          return `${String(month + 1).padStart(2, '0')}/${String(day).padStart(2, '0')}/${year}`;
        }
        return date.toLocaleDateString(undefined, {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
      }
    }
    return dateString;
  } catch {
    return dateString;
  }
};

export function PaymentDialog({
  visible,
  statement,
  card,
  onClose,
  onSuccess,
}: PaymentDialogProps) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme);

  const { recordPayment } = useStatementsStore();
  const { settings } = useSettingsStore();

  const [amount, setAmount] = useState<string>('');
  const [dateObj, setDateObj] = useState<Date>(new Date());
  const [paidDate, setPaidDate] = useState<string>(formatDateToISO(new Date()));
  const [showDatePicker, setShowDatePicker] = useState<boolean>(false);
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Initialize or reset state when modal opens or statement changes
  useEffect(() => {
    if (visible && statement) {
      // Determine default payment amount
      if (statement.amountPaid > 0 && statement.paymentStatus === 'paid') {
        setAmount(statement.amountPaid.toString());
      } else if (statement.amountPaid > 0 && statement.paymentStatus === 'partial') {
        const remaining = Math.max(0, statement.statementAmount - statement.amountPaid);
        setAmount(remaining.toString());
      } else {
        setAmount(statement.statementAmount.toString());
      }

      // Initialize date
      if (statement.paidDate) {
        const parts = statement.paidDate.split('T')[0].split('-');
        if (parts.length === 3) {
          const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
          setDateObj(d);
          setPaidDate(statement.paidDate);
        } else {
          const now = new Date();
          setDateObj(now);
          setPaidDate(formatDateToISO(now));
        }
      } else {
        const now = new Date();
        setDateObj(now);
        setPaidDate(formatDateToISO(now));
      }

      setNotes(statement.notes || '');
      setShowDatePicker(false);
      setIsSubmitting(false);
    }
  }, [visible, statement]);

  const currency = settings.currency || '₹';

  const handleQuickAction = async (type: 'full' | 'minimum' | 'clear') => {
    if (!statement) return;
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (type === 'full') {
      const target = statement.paymentStatus === 'partial'
        ? Math.max(0, statement.statementAmount - statement.amountPaid)
        : statement.statementAmount;
      setAmount(target.toString());
    } else if (type === 'minimum') {
      setAmount(statement.minimumDue.toString());
    } else if (type === 'clear') {
      setAmount('');
    }
  };

  const handleDateChange = (_event: DateTimePickerEvent, selectedDate?: Date) => {
    setShowDatePicker(Platform.OS === 'ios');
    if (selectedDate) {
      setDateObj(selectedDate);
      setPaidDate(formatDateToISO(selectedDate));
    }
  };

  const handleSavePayment = async () => {
    if (!statement) return;

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount < 0) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Invalid Amount', 'Please enter a valid non-negative payment amount.');
      return;
    }

    try {
      setIsSubmitting(true);
      await recordPayment(
        statement.id,
        parsedAmount,
        paidDate,
        notes.trim() || undefined
      );

      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onSuccess?.();
      onClose();
    } catch (error) {
      console.error('Failed to save payment:', error);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Payment Error', 'Failed to save payment record. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!visible || !statement) {
    return null;
  }

  const remainingUnpaid = Math.max(0, statement.statementAmount - statement.amountPaid);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.keyboardView}
        >
          <View style={[styles.dialogCard, { paddingBottom: Math.max(insets.bottom, theme.spacing.xl) }]}>
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.headerTitleContainer}>
                <Text style={styles.headerTitle}>
                  {statement.paymentStatus === 'paid' ? 'Edit Payment' : 'Record Payment'}
                </Text>
                <Text style={styles.headerSubtitle}>
                  {card ? `${card.bankName} ${card.cardName} (•••• ${card.lastFourDigits})` : 'Credit Card Statement'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={onClose}
                hitSlop={{ top: 12, right: 12, bottom: 12, left: 12 }}
                disabled={isSubmitting}
              >
                <Text style={styles.closeIcon}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.scrollArea}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* Statement Overview Banner */}
              <View style={styles.statementSummaryCard}>
                <View style={styles.summaryRow}>
                  <View style={styles.summaryCol}>
                    <Text style={styles.summaryLabel}>Total Statement</Text>
                    <Text style={styles.summaryAmount}>
                      {currency}{statement.statementAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </Text>
                  </View>
                  <View style={[styles.summaryCol, styles.summaryColRight]}>
                    <Text style={styles.summaryLabel}>Minimum Due</Text>
                    <Text style={styles.summaryMinAmount}>
                      {currency}{statement.minimumDue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </Text>
                  </View>
                </View>

                {statement.amountPaid > 0 && statement.paymentStatus !== 'paid' && (
                  <View style={styles.partialBanner}>
                    <Text style={styles.partialText}>
                      Already paid: {currency}{statement.amountPaid.toLocaleString(undefined, { minimumFractionDigits: 2 })} • Remaining: {currency}{remainingUnpaid.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </Text>
                  </View>
                )}

                <View style={styles.metaDivider} />

                <View style={styles.metaRow}>
                  <View style={styles.metaItem}>
                    <Text style={styles.metaLabel}>Period</Text>
                    <Text style={styles.metaValue}>
                      {formatDateDisplay(statement.periodStart, settings.dateFormat)} - {formatDateDisplay(statement.periodEnd, settings.dateFormat)}
                    </Text>
                  </View>
                  <View style={[styles.metaItem, styles.metaItemRight]}>
                    <Text style={styles.metaLabel}>Due Date</Text>
                    <Text style={[styles.metaValue, styles.metaDueDate]}>
                      {formatDateDisplay(statement.dueDate, settings.dateFormat)}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Amount Input Section */}
              <View style={styles.formGroup}>
                <Text style={styles.fieldLabel}>Amount Paid *</Text>
                <View style={styles.amountInputContainer}>
                  <Text style={styles.currencyPrefix}>{currency}</Text>
                  <TextInput
                    style={styles.amountInput}
                    placeholder="0.00"
                    placeholderTextColor={theme.colors.textTertiary}
                    value={amount}
                    onChangeText={(text) => setAmount(text.replace(/[^0-9.]/g, ''))}
                    keyboardType="decimal-pad"
                    autoFocus={false}
                    editable={!isSubmitting}
                  />
                </View>

                {/* Quick Action Buttons */}
                <View style={styles.quickActionsRow}>
                  <TouchableOpacity
                    style={styles.quickButton}
                    onPress={() => handleQuickAction('full')}
                    disabled={isSubmitting}
                  >
                    <Text style={styles.quickButtonText} numberOfLines={1}>
                      Pay Full ({currency}{statement.statementAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })})
                    </Text>
                  </TouchableOpacity>

                  {statement.minimumDue > 0 && (
                    <TouchableOpacity
                      style={styles.quickButton}
                      onPress={() => handleQuickAction('minimum')}
                      disabled={isSubmitting}
                    >
                      <Text style={styles.quickButtonText} numberOfLines={1}>
                        Pay Min ({currency}{statement.minimumDue.toLocaleString(undefined, { maximumFractionDigits: 0 })})
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[styles.quickButton, styles.quickButtonClear]}
                    onPress={() => handleQuickAction('clear')}
                    disabled={isSubmitting}
                  >
                    <Text style={[styles.quickButtonText, styles.quickButtonClearText]}>Clear</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Paid Date Section */}
              <View style={styles.formGroup}>
                <Text style={styles.fieldLabel}>Payment Date *</Text>
                {Platform.OS === 'ios' ? (
                  <View style={styles.iosDatePickerWrapper}>
                    <DateTimePicker
                      value={dateObj}
                      mode="date"
                      display="default"
                      onChange={handleDateChange}
                      disabled={isSubmitting}
                    />
                  </View>
                ) : (
                  <>
                    <TouchableOpacity
                      style={styles.datePickerButton}
                      onPress={() => setShowDatePicker(true)}
                      disabled={isSubmitting}
                    >
                      <Text style={styles.datePickerIcon}>📅</Text>
                      <Text style={styles.datePickerText}>
                        {formatDateDisplay(paidDate, settings.dateFormat)}
                      </Text>
                    </TouchableOpacity>
                    {showDatePicker && (
                      <DateTimePicker
                        value={dateObj}
                        mode="date"
                        display="default"
                        onChange={handleDateChange}
                      />
                    )}
                  </>
                )}
              </View>

              {/* Notes Input */}
              <View style={styles.formGroup}>
                <Text style={styles.fieldLabel}>Notes (Optional)</Text>
                <TextInput
                  style={styles.notesInput}
                  placeholder="e.g. Paid via NetBanking ref #123456"
                  placeholderTextColor={theme.colors.textTertiary}
                  value={notes}
                  onChangeText={setNotes}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  editable={!isSubmitting}
                />
              </View>
            </ScrollView>

            {/* Action Buttons Footer */}
            <View style={styles.dialogFooter}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={onClose}
                disabled={isSubmitting}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.saveBtn, isSubmitting && styles.saveBtnDisabled]}
                onPress={handleSavePayment}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveBtnText}>Save Payment</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const getStyles = (theme: AppTheme) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.65)',
      justifyContent: 'flex-end',
    },
    keyboardView: {
      width: '100%',
      justifyContent: 'flex-end',
    },
    dialogCard: {
      backgroundColor: theme.colors.glassStrong,
      borderTopLeftRadius: theme.radii['2xl'],
      borderTopRightRadius: theme.radii['2xl'],
      maxHeight: '90%',
      width: '100%',
      ...theme.shadows.lg,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: theme.spacing['2xl'],
      paddingTop: theme.spacing.xl,
      paddingBottom: theme.spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    headerTitleContainer: {
      flex: 1,
      marginRight: theme.spacing.md,
    },
    headerTitle: {
      fontSize: theme.typography.sizes.lg,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.text,
      marginBottom: 2,
    },
    headerSubtitle: {
      fontSize: theme.typography.sizes.xs,
      color: theme.colors.textSecondary,
    },
    closeButton: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: theme.colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    closeIcon: {
      fontSize: 14,
      color: theme.colors.textSecondary,
      fontWeight: '700',
    },
    scrollArea: {
      maxHeight: 460,
    },
    scrollContent: {
      paddingHorizontal: theme.spacing['2xl'],
      paddingTop: theme.spacing.lg,
      paddingBottom: theme.spacing.lg,
    },
    statementSummaryCard: {
      backgroundColor: theme.colors.background,
      borderRadius: theme.radii.lg,
      padding: theme.spacing.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      marginBottom: theme.spacing.xl,
    },
    summaryRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
    },
    summaryCol: {
      flex: 1,
    },
    summaryColRight: {
      alignItems: 'flex-end',
    },
    summaryLabel: {
      fontSize: theme.typography.sizes.xs,
      color: theme.colors.textSecondary,
      fontWeight: theme.typography.weights.medium as '500',
      marginBottom: 4,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    summaryAmount: {
      fontSize: theme.typography.sizes.xl,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.text,
    },
    summaryMinAmount: {
      fontSize: theme.typography.sizes.md,
      fontWeight: theme.typography.weights.semibold as '600',
      color: theme.colors.warning,
    },
    partialBanner: {
      marginTop: theme.spacing.sm,
      paddingVertical: theme.spacing.xs,
      paddingHorizontal: theme.spacing.sm,
      backgroundColor: theme.isDark ? 'rgba(251, 191, 36, 0.15)' : theme.colors.warningSoft,
      borderRadius: theme.radii.sm,
    },
    partialText: {
      fontSize: theme.typography.sizes.xs,
      color: theme.colors.warning,
      fontWeight: theme.typography.weights.medium as '500',
    },
    metaDivider: {
      height: 1,
      backgroundColor: theme.colors.border,
      marginVertical: theme.spacing.md,
    },
    metaRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    metaItem: {
      flex: 1,
    },
    metaItemRight: {
      alignItems: 'flex-end',
    },
    metaLabel: {
      fontSize: theme.typography.sizes.xs,
      color: theme.colors.textTertiary,
      marginBottom: 2,
    },
    metaValue: {
      fontSize: theme.typography.sizes.xs,
      color: theme.colors.textSecondary,
      fontWeight: theme.typography.weights.medium as '500',
    },
    metaDueDate: {
      color: theme.colors.primary,
      fontWeight: theme.typography.weights.semibold as '600',
    },
    formGroup: {
      marginBottom: theme.spacing.xl,
    },
    fieldLabel: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: theme.typography.weights.semibold as '600',
      color: theme.colors.textSecondary,
      marginBottom: theme.spacing.sm,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    amountInputContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.colors.background,
      borderRadius: theme.radii.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: Platform.OS === 'ios' ? theme.spacing.md : theme.spacing.xs,
    },
    currencyPrefix: {
      fontSize: theme.typography.sizes.xl,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.textSecondary,
      marginRight: theme.spacing.sm,
    },
    amountInput: {
      flex: 1,
      fontSize: theme.typography.sizes.xl,
      fontWeight: theme.typography.weights.bold as '700',
      color: theme.colors.text,
      paddingVertical: theme.spacing.sm,
    },
    quickActionsRow: {
      flexDirection: 'row',
      gap: theme.spacing.sm,
      marginTop: theme.spacing.sm,
      flexWrap: 'wrap',
    },
    quickButton: {
      backgroundColor: theme.colors.background,
      borderRadius: theme.radii.full,
      paddingVertical: 6,
      paddingHorizontal: theme.spacing.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    quickButtonClear: {
      backgroundColor: 'transparent',
    },
    quickButtonText: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: theme.typography.weights.semibold as '600',
      color: theme.colors.primary,
    },
    quickButtonClearText: {
      color: theme.colors.danger,
    },
    iosDatePickerWrapper: {
      alignSelf: 'flex-start',
    },
    datePickerButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.colors.background,
      borderRadius: theme.radii.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.lg,
    },
    datePickerIcon: {
      fontSize: 16,
      marginRight: theme.spacing.sm,
    },
    datePickerText: {
      fontSize: theme.typography.sizes.md,
      color: theme.colors.text,
      fontWeight: theme.typography.weights.medium as '500',
    },
    notesInput: {
      backgroundColor: theme.colors.background,
      borderRadius: theme.radii.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.md,
      fontSize: theme.typography.sizes.md,
      color: theme.colors.text,
      minHeight: 80,
    },
    dialogFooter: {
      flexDirection: 'row',
      gap: theme.spacing.md,
      paddingHorizontal: theme.spacing['2xl'],
      paddingTop: theme.spacing.lg,
      borderTopWidth: 1,
      borderTopColor: theme.colors.border,
    },
    cancelBtn: {
      flex: 1,
      paddingVertical: theme.spacing.lg,
      borderRadius: theme.radii.xl,
      borderWidth: 1,
      borderColor: theme.colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.background,
    },
    cancelBtnText: {
      fontSize: theme.typography.sizes.md,
      fontWeight: theme.typography.weights.semibold as '600',
      color: theme.colors.textSecondary,
    },
    saveBtn: {
      flex: 2,
      paddingVertical: theme.spacing.lg,
      borderRadius: theme.radii.xl,
      backgroundColor: theme.colors.ink,
      alignItems: 'center',
      justifyContent: 'center',
      ...theme.shadows.sm,
    },
    saveBtnDisabled: {
      opacity: 0.65,
    },
    saveBtnText: {
      fontSize: theme.typography.sizes.md,
      fontWeight: theme.typography.weights.semibold as '600',
      color: theme.colors.onInk,
    },
  });
