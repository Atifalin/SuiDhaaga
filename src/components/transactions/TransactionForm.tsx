import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TextInput, 
  TouchableOpacity, 
  Image, 
  ScrollView, 
  Platform, 
  KeyboardAvoidingView 
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';

import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { CategoryPicker } from './CategoryPicker';
import { useCardsStore } from '@/src/store/cards';
import { useSettingsStore } from '@/src/store/settings';
import { CreditCardCarousel } from '@/src/components/cards/CreditCardCarousel';
import { Transaction, ExpenseNature } from '@/src/types';

interface TransactionFormProps {
  initialValues?: Partial<Transaction>;
  onSubmit: (values: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  isSubmitting: boolean;
  submitLabel: string;
}

export function TransactionForm({ initialValues, onSubmit, isSubmitting, submitLabel }: TransactionFormProps) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const { cards } = useCardsStore();
  const { settings } = useSettingsStore();
  
  const [amount, setAmount] = useState(initialValues?.amount?.toString() || '');
  const [particular, setParticular] = useState(initialValues?.particular || '');
  const [categoryId, setCategoryId] = useState(initialValues?.categoryId || '');
  const [cardId, setCardId] = useState(initialValues?.cardId || '');
  const [expenseNature, setExpenseNature] = useState<ExpenseNature>(
    initialValues?.expenseNature || 'acche'
  );
  
  const initialCardIndex = React.useMemo(() => {
    const idx = cards.findIndex(c => c.id === (initialValues?.cardId || ''));
    return idx >= 0 ? idx : 0;
  }, [cards, initialValues?.cardId]);

  // Default to today
  const [dateObj, setDateObj] = useState(
    initialValues?.transactionDate 
      ? new Date(initialValues.transactionDate) 
      : new Date()
  );
  const [transactionDate, setTransactionDate] = useState(
    initialValues?.transactionDate 
      ? new Date(initialValues.transactionDate).toISOString().split('T')[0] 
      : new Date().toISOString().split('T')[0]
  );
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [notes, setNotes] = useState(initialValues?.notes || '');
  const [receiptUri, setReceiptUri] = useState(initialValues?.receiptUri || '');

  // Set default card if none selected and cards exist
  useEffect(() => {
    if (!cardId && cards.length > 0) {
      setCardId(cards[0].id);
    }
  }, [cards, cardId]);

  const handlePickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0].uri) {
      setReceiptUri(result.assets[0].uri);
    }
  };

  const onDateChange = (event: any, selectedDate?: Date) => {
    setShowDatePicker(Platform.OS === 'ios');
    if (selectedDate) {
      setDateObj(selectedDate);
      setTransactionDate(selectedDate.toISOString().split('T')[0]);
    }
  };

  const handleCamera = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      alert("Camera permission is required to take photos of receipts.");
      return;
    }
    
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0].uri) {
      setReceiptUri(result.assets[0].uri);
    }
  };

  const handleSubmit = () => {
    if (!amount || isNaN(parseFloat(amount))) {
      alert("Please enter a valid amount.");
      return;
    }
    if (!particular) {
      alert("Please enter a description.");
      return;
    }
    if (!categoryId) {
      alert("Please select a category.");
      return;
    }
    if (!cardId) {
      alert("Please select a card.");
      return;
    }
    if (!transactionDate) {
      alert("Please enter a date.");
      return;
    }

    // Ensure valid ISO date format for storage
    let isoDate = transactionDate;
    try {
      const parsedDate = new Date(transactionDate);
      if (isNaN(parsedDate.getTime())) throw new Error();
      isoDate = parsedDate.toISOString();
    } catch {
      alert("Please enter a valid date in YYYY-MM-DD format.");
      return;
    }

    onSubmit({
      cardId,
      amount: parseFloat(amount),
      particular: particular.trim(),
      categoryId,
      transactionDate: isoDate,
      expenseNature,
      notes: notes.trim() || undefined,
      receiptUri: receiptUri || undefined,
    });
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.carouselContainer}>
          <CreditCardCarousel 
            cards={cards} 
            initialIndex={initialCardIndex}
            onCardIndexChange={(idx) => setCardId(cards[idx].id)}
          />
        </View>

        <View style={styles.formSection}>
          {/* Amount Field */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Amount *</Text>
            <View style={[styles.input, styles.amountInputRow]}>
              <Text style={styles.amountPrefix}>{settings.currency || '₹'}</Text>
              <TextInput
                style={styles.amountInputPlain}
                placeholder="0.00"
                placeholderTextColor={theme.colors.textTertiary}
                value={amount}
                onChangeText={(text) => setAmount(text.replace(/[^0-9.]/g, ''))}
                keyboardType="decimal-pad"
                autoFocus={!initialValues}
              />
            </View>
          </View>

          {/* Acche vs Faltu Selector */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Spend Type</Text>
            <View style={styles.natureContainer}>
              <TouchableOpacity
                style={[
                  styles.natureBtn,
                  expenseNature === 'acche' && styles.natureBtnAccheActive,
                ]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setExpenseNature('acche');
                }}
                activeOpacity={0.8}
              >
                <View style={[styles.natureDot, { backgroundColor: theme.colors.secondary }]} />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.natureTitle,
                      expenseNature === 'acche' && styles.natureTitleActive,
                    ]}
                  >
                    Acche Kharch
                  </Text>
                  <Text style={styles.natureSub}>Essential & Productive</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.natureBtn,
                  expenseNature === 'faltu' && styles.natureBtnFaltuActive,
                ]}
                onPress={() => {
                  Haptics.selectionAsync();
                  setExpenseNature('faltu');
                }}
                activeOpacity={0.8}
              >
                <View style={[styles.natureDot, { backgroundColor: theme.colors.danger }]} />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.natureTitle,
                      expenseNature === 'faltu' && styles.natureTitleActive,
                    ]}
                  >
                    Faltu Kharch
                  </Text>
                  <Text style={styles.natureSub}>Avoidable & Waste</Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>

          {/* Particular Field */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Particular *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Starbucks Coffee, Amazon Order"
              placeholderTextColor={theme.colors.textTertiary}
              value={particular}
              onChangeText={setParticular}
            />
          </View>

          {/* Category Picker */}
          <CategoryPicker 
            selectedCategoryId={categoryId} 
            onSelectCategory={setCategoryId} 
          />

          {/* Date Field */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Date *</Text>
            {Platform.OS === 'ios' ? (
              <DateTimePicker
                value={dateObj}
                mode="date"
                display="default"
                onChange={onDateChange}
                style={{ alignSelf: 'flex-start' }}
              />
            ) : (
              <>
                <TouchableOpacity onPress={() => setShowDatePicker(true)} style={[styles.input, { justifyContent: 'center' }]}>
                  <Text style={{ color: theme.colors.text }}>{transactionDate}</Text>
                </TouchableOpacity>
                {showDatePicker && (
                  <DateTimePicker
                    value={dateObj}
                    mode="date"
                    display="default"
                    onChange={onDateChange}
                  />
                )}
              </>
            )}
          </View>

          {/* Notes Field */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Notes</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Add details about this expense..."
              placeholderTextColor={theme.colors.textTertiary}
              value={notes}
              onChangeText={setNotes}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />
          </View>

          {/* Receipt Field */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Receipt</Text>
            {receiptUri ? (
              <View style={styles.receiptContainer}>
                <Image source={{ uri: receiptUri }} style={styles.receiptImage} />
                <TouchableOpacity 
                  style={styles.removeReceiptButton}
                  onPress={() => setReceiptUri('')}
                >
                  <Text style={styles.removeReceiptIcon}>✕</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.receiptActions}>
                <TouchableOpacity style={styles.receiptButton} onPress={handleCamera}>
                  <Text style={styles.receiptButtonIcon}>📷</Text>
                  <Text style={styles.receiptButtonText}>Take Photo</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.receiptButton} onPress={handlePickImage}>
                  <Text style={styles.receiptButtonIcon}>🖼️</Text>
                  <Text style={styles.receiptButtonText}>Choose from Library</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.saveButton, isSubmitting && styles.saveButtonDisabled]}
          onPress={handleSubmit}
          disabled={isSubmitting}
        >
          <Text style={styles.saveButtonText}>
            {isSubmitting ? 'Saving...' : submitLabel}
          </Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40 + insets.bottom,
  },
  carouselContainer: {
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.lg,
  },
  formSection: {
    paddingHorizontal: theme.spacing['2xl'],
  },
  natureContainer: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  natureBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    borderRadius: theme.radii.lg,
    padding: theme.spacing.md,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
    gap: 8,
  },
  natureBtnAccheActive: {
    backgroundColor: theme.colors.positiveSoft,
    borderColor: theme.colors.secondary,
  },
  natureBtnFaltuActive: {
    backgroundColor: theme.colors.dangerSoft,
    borderColor: theme.colors.danger,
  },
  natureDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: theme.spacing.sm,
  },
  natureTitle: {
    fontSize: theme.typography.sizes.sm,
    fontWeight: '700',
    color: theme.colors.text,
  },
  natureTitleActive: {
    fontWeight: '700',
  },
  natureSub: {
    fontSize: 10,
    color: theme.colors.textTertiary,
    marginTop: 1,
  },
  amountInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.md,
  },
  amountPrefix: {
    fontSize: theme.typography.sizes.xl,
    color: theme.colors.textSecondary,
    marginRight: theme.spacing.sm,
    fontWeight: '500',
  },
  amountInputPlain: {
    flex: 1,
    fontSize: theme.typography.sizes['2xl'],
    fontFamily: theme.fonts.semibold,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
    color: theme.colors.text,
  },
  inputGroup: {
    marginBottom: theme.spacing.xl,
  },
  label: {
    fontSize: theme.typography.sizes.sm,
    fontWeight: theme.typography.weights.medium as '500',
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.sm,
    fontFamily: theme.fonts.medium,
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: theme.colors.glass,
    borderRadius: theme.radii.lg,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.lg,
    fontSize: theme.typography.sizes.md,
    color: theme.colors.text,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  textArea: {
    minHeight: 100,
    paddingTop: theme.spacing.lg,
  },
  chipScroll: {
    flexDirection: 'row',
    marginHorizontal: -theme.spacing['2xl'],
    paddingHorizontal: theme.spacing['2xl'],
  },
  chip: {
    backgroundColor: theme.colors.glass,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radii.full,
    marginRight: theme.spacing.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  chipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  chipText: {
    fontSize: theme.typography.sizes.sm,
    fontWeight: theme.typography.weights.medium as '500',
    color: theme.colors.textSecondary,
  },
  chipTextActive: {
    color: theme.colors.onInk,
  },
  noCardsText: {
    color: theme.colors.danger,
    fontSize: theme.typography.sizes.sm,
    fontStyle: 'italic',
  },
  receiptActions: {
    flexDirection: 'row',
    gap: theme.spacing.md,
  },
  receiptButton: {
    flex: 1,
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderStyle: 'dashed',
    borderRadius: theme.radii.lg,
    padding: theme.spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptButtonIcon: {
    fontSize: 24,
    marginBottom: 4,
  },
  receiptButtonText: {
    fontSize: theme.typography.sizes.sm,
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },
  receiptContainer: {
    width: '100%',
    height: 200,
    borderRadius: theme.radii.lg,
    overflow: 'hidden',
    position: 'relative',
  },
  receiptImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  removeReceiptButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeReceiptIcon: {
    color: theme.colors.onInk,
    fontSize: 16,
    fontWeight: 'bold',
  },
  footer: {
    backgroundColor: theme.colors.glass,
    paddingHorizontal: theme.spacing['2xl'],
    paddingTop: theme.spacing.lg,
    paddingBottom: Math.max(insets.bottom, theme.spacing.lg),
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  saveButton: {
    backgroundColor: theme.colors.ink,
    borderRadius: theme.radii.xl,
    paddingVertical: theme.spacing.lg,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    color: theme.colors.onInk,
    fontSize: theme.typography.sizes.md,
    fontWeight: theme.typography.weights.semibold as '600',
  },
});
