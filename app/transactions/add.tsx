import React, { useState } from 'react';
import { View, StyleSheet, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { TransactionForm } from '@/src/components/transactions/TransactionForm';
import { useTransactionsStore } from '@/src/store/transactions';
import { useCardsStore } from '@/src/store/cards';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import * as receiptsService from '@/src/services/receipts';
import { Transaction } from '@/src/types';

export default function AddTransactionScreen() {
  const theme = useAppTheme();
  const styles = getStyles(theme);
  const router = useRouter();
  const { addTransaction } = useTransactionsStore();
  const { getSelectedCard } = useCardsStore();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedCard = getSelectedCard();

  const handleSubmit = async (values: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) => {
    setIsSubmitting(true);
    try {
      let finalReceiptUri = values.receiptUri;

      // If a new receipt was taken/picked (it will be a temporary file URI), save it permanently
      const receiptDir = receiptsService.getReceiptDirectory();
      if (finalReceiptUri && !finalReceiptUri.includes(receiptDir)) {
        finalReceiptUri = await receiptsService.saveReceiptToLocal(finalReceiptUri);
      }

      await addTransaction({
        ...values,
        receiptUri: finalReceiptUri,
      });

      router.back();
    } catch (error) {
      console.error('Failed to add transaction:', error);
      Alert.alert('Error', 'Failed to save the transaction. Please try again.');
      setIsSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <TransactionForm 
        initialValues={{ cardId: selectedCard?.id }}
        onSubmit={handleSubmit} 
        isSubmitting={isSubmitting} 
        submitLabel="Add Expense" 
      />
    </View>
  );
}

const getStyles = (theme: AppTheme) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
});
