import React, { useEffect, useState } from 'react';
import { View, StyleSheet, Alert } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ScreenHeader } from '@/src/components/ui';
import { TransactionForm } from '@/src/components/transactions/TransactionForm';
import { useTransactionsStore } from '@/src/store/transactions';
import { useCardsStore } from '@/src/store/cards';
import { useCapturesStore } from '@/src/store/captures';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import * as receiptsService from '@/src/services/receipts';
import { getDatabase } from '@/src/database/database';
import { getCaptureById } from '@/src/database/queries/captures';
import { Transaction, Capture } from '@/src/types';

export default function AddTransactionScreen() {
  const theme = useAppTheme();
  const styles = getStyles(theme);
  const router = useRouter();
  const params = useLocalSearchParams<{ captureId?: string }>();
  const { addTransaction } = useTransactionsStore();
  const { getSelectedCard } = useCardsStore();
  const { loadCaptures } = useCapturesStore();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [capture, setCapture] = useState<Capture | null>(null);
  const [captureLoaded, setCaptureLoaded] = useState(!params.captureId);

  const selectedCard = getSelectedCard();

  useEffect(() => {
    if (!params.captureId) return;
    let mounted = true;
    (async () => {
      try {
        const db = await getDatabase();
        const found = await getCaptureById(db, params.captureId!);
        if (mounted) {
          setCapture(found);
          setCaptureLoaded(true);
        }
      } catch {
        if (mounted) setCaptureLoaded(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [params.captureId]);

  const handleSubmit = async (values: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) => {
    setIsSubmitting(true);
    try {
      let finalReceiptUri = values.receiptUri;

      // If a new receipt was taken/picked (it will be a temporary file URI), save it permanently
      const receiptDir = receiptsService.getReceiptDirectory();
      if (finalReceiptUri && !finalReceiptUri.includes(receiptDir)) {
        finalReceiptUri = await receiptsService.saveReceiptToLocal(finalReceiptUri);
      }

      const newTx = await addTransaction({
        ...values,
        receiptUri: finalReceiptUri,
        source: capture ? (capture.source === 'paste' ? 'manual' : capture.source) : 'manual',
        captureId: capture?.id,
      });

      if (capture) {
        const db = await getDatabase();
        const { updateCapture } = await import('@/src/database/queries/captures');
        await updateCapture(db, capture.id, { status: 'added', transactionId: newTx.id });
        await loadCaptures();
      }

      router.back();
    } catch (error) {
      console.error('Failed to add transaction:', error);
      Alert.alert('Error', 'Failed to save the transaction. Please try again.');
      setIsSubmitting(false);
    }
  };

  if (!captureLoaded) {
    return <View style={styles.container} />;
  }

  return (
    <View style={styles.container}>
      <ScreenHeader title="Add Expense" />
      <TransactionForm 
        initialValues={{
          cardId: capture?.matchedCardId || selectedCard?.id,
          amount: capture?.amount,
          particular: capture?.merchant,
          categoryId: capture?.suggestedCategoryId,
          transactionDate: capture?.txnDate,
          receiptUri: capture?.receiptUri,
        }}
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
    backgroundColor: 'transparent',
  },
});
