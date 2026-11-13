import React, { useState } from 'react';
import { View, StyleSheet, Alert, Text, TouchableOpacity } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScreenHeader } from '@/src/components/ui';
import { TransactionForm } from '@/src/components/transactions/TransactionForm';
import { useTransactionsStore } from '@/src/store/transactions';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import * as receiptsService from '@/src/services/receipts';
import { Transaction } from '@/src/types';

export default function EditTransactionScreen() {
  const theme = useAppTheme();
  const styles = getStyles(theme);
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  
  const { transactions, updateTransaction } = useTransactionsStore();
  const transaction = transactions.find(t => t.id === id);

  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!transaction) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{color: theme.colors.textSecondary}}>Transaction not found</Text>
        <TouchableOpacity onPress={() => router.back()} style={{marginTop: 20}}>
          <Text style={{color: theme.colors.primary}}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const handleSubmit = async (values: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) => {
    setIsSubmitting(true);
    try {
      let finalReceiptUri = values.receiptUri;

      // If a new receipt was taken/picked (it will be a temporary file URI), save it permanently
      const receiptDir = receiptsService.getReceiptDirectory();
      if (finalReceiptUri && !finalReceiptUri.includes(receiptDir)) {
        finalReceiptUri = await receiptsService.saveReceiptToLocal(finalReceiptUri);
        
        // Delete old receipt if it changed
        if (transaction.receiptUri && transaction.receiptUri !== finalReceiptUri) {
          await receiptsService.deleteReceipt(transaction.receiptUri);
        }
      } else if (!finalReceiptUri && transaction.receiptUri) {
        // Receipt was removed
        await receiptsService.deleteReceipt(transaction.receiptUri);
      }

      await updateTransaction(transaction.id, {
        ...values,
        receiptUri: finalReceiptUri,
      });

      router.back();
    } catch (error) {
      console.error('Failed to update transaction:', error);
      Alert.alert('Error', 'Failed to update the transaction. Please try again.');
      setIsSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title="Edit Transaction" />
      <TransactionForm 
        initialValues={transaction}
        onSubmit={handleSubmit} 
        isSubmitting={isSubmitting} 
        submitLabel="Update Expense" 
      />
    </View>
  );
}

const getStyles = (theme: AppTheme) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});
