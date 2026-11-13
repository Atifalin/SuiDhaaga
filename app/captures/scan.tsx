import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Alert,
  ActivityIndicator,
  Platform,
  StatusBar,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import * as Crypto from 'expo-crypto';
import DateTimePicker from '@react-native-community/datetimepicker';

import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useCardsStore } from '@/src/store/cards';
import { useCapturesStore } from '@/src/store/captures';
import { useAccountsStore } from '@/src/store/accounts';
import { CategoryPicker } from '@/src/components/transactions/CategoryPicker';
import * as SuiCapture from '@/modules/sui-capture';
import { parseMessage } from '@/src/services/capture/parser';
import { toLocalISODate } from '@/src/utils/dates';
import { parseWithSelectedProvider, getSelectedProviderId, getApiKey } from '@/src/services/capture/ai';
import { ingestRaw } from '@/src/services/capture/ingest';
import * as receiptsService from '@/src/services/receipts';
import { pickReceiptFromGallery } from '@/src/services/receipts';
import { getDatabase } from '@/src/database/database';
import { getSetting } from '@/src/database/queries/settings';
import { useCategoriesStore } from '@/src/store/categories';
import { ScreenHeader } from '@/src/components/ui';

type Engine = 'rules' | 'mlkit+rules' | 'ai' | null;

export default function ScanScreenshotScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const params = useLocalSearchParams<{ uri?: string }>();

  const { cards } = useCardsStore();
  const { accounts, loadAll: loadAccounts, addEntry: addAccountEntry } = useAccountsStore();
  const { loadCaptures } = useCapturesStore();
  const { categories } = useCategoriesStore();

  const [imageUri, setImageUri] = useState<string | null>(params.uri || null);
  const [engine, setEngine] = useState<Engine>(null);
  const [aiEngine, setAiEngine] = useState<string>('');
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const [amount, setAmount] = useState('');
  const [merchant, setMerchant] = useState('');
  const [date, setDate] = useState(toLocalISODate(new Date()));
  const [cardId, setCardId] = useState('');
  const [targetAccountId, setTargetAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('other');
  const [lastFour, setLastFour] = useState('');
  const [bankHint, setBankHint] = useState('');
  const [rawText, setRawText] = useState('');
  const [isCredit, setIsCredit] = useState(false);
  const [parsed, setParsed] = useState(false);

  const processImage = async (uri: string) => {
    setProcessing(true);
    setParsed(false);
    try {
      const { text } = await SuiCapture.recognizeText(uri);
      setRawText(text);
      const p = parseMessage(text, { receivedAt: Date.now() });
      let usedEngine: Engine = 'mlkit+rules';
      let finalAmount = p?.amount ?? null;
      let finalMerchant = p?.merchant ?? null;
      let finalDate = p?.date ?? null;
      let finalLastFour = p?.cardLastFour ?? null;
      let finalIsCredit = p?.kind === 'card_credit';
      let confidence = p?.confidence ?? 0;
      let finalBankHint = p?.bankHint ?? '';
      let category = p ? 'other' : 'other';

      const needsAi = !p || p.kind === 'ignore' || finalAmount === null || confidence < 0.6;
      if (needsAi) {
        const db = await getDatabase();
        const enabled = (await getSetting(db, 'cloudParsingEnabled')) === 'true';
        const providerId = await getSelectedProviderId();
        const key = await getApiKey(providerId);
        if (enabled && key) {
          const g = await parseWithSelectedProvider(uri);
          if (g && g.receipt.amount !== null) {
            usedEngine = 'ai';
            setAiEngine(`${g.providerName} · ${g.model}`);
            finalAmount = g.receipt.amount;
            finalMerchant = g.receipt.merchant;
            finalDate = g.receipt.transactionDate;
            finalLastFour = g.receipt.cardLastFour;
            finalIsCredit = g.receipt.isCredit;
            category = g.receipt.suggestedCategory || 'other';
            confidence = g.receipt.confidence;
          }
        }
      }
      if (usedEngine !== 'ai' && p) {
        const { suggestCategory } = await import('@/src/services/capture/parser');
        category = suggestCategory(finalMerchant, []);
      }

      setEngine(usedEngine);
      setAmount(finalAmount !== null ? String(finalAmount) : '');
      setMerchant(finalMerchant || '');
      if (finalDate) setDate(finalDate.slice(0, 10));
      setLastFour(finalLastFour || '');
      setBankHint(finalBankHint);
      setIsCredit(finalIsCredit);
      setCategoryId(category);

      if (finalLastFour) {
        const match = cards.find((c) => c.lastFourDigits === finalLastFour);
        if (match) setCardId(match.id);
      }
    } catch (error) {
      console.error('OCR failed:', error);
      Alert.alert('Scan failed', 'Could not read text from this image. You can still enter details manually.');
    } finally {
      setProcessing(false);
      setParsed(true);
    }
  };

  useEffect(() => {
    loadAccounts();
    if (imageUri && !parsed && !processing) {
      processImage(imageUri);
    }
  }, [imageUri]);

  const pickImage = async () => {
    const uri = await pickReceiptFromGallery();
    if (uri) {
      setImageUri(uri);
    }
  };

  const handleSave = async () => {
    const parsedAmount = parseFloat(amount.replace(/,/g, ''));
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      Alert.alert('Missing amount', 'Enter a valid amount.');
      return;
    }
    if (!cardId && !targetAccountId) {
      Alert.alert('Nothing selected', 'Select a card or an account to pay from.');
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      const receiptUri = imageUri ? await receiptsService.saveReceiptToLocal(imageUri) : undefined;

      await ingestRaw([
        {
          id: Crypto.randomUUID(),
          source: 'notification',
          sourceOverride: 'screenshot',
          sender: 'screenshot',
          body: rawText || `${merchant} ${parsedAmount}`,
          timestamp: Date.now(),
          receiptUri,
          parseEngine: engine || 'rules',
        },
      ]);
      await loadCaptures();
      const db = await getDatabase();
      const pending = useCapturesStore.getState().captures;
      const mine = pending.find((c) => c.receiptUri === receiptUri);
      if (mine) {
        const { updateCapture } = await import('@/src/database/queries/captures');
        await updateCapture(db, mine.id, {
          amount: parsedAmount,
          merchant: merchant || mine.merchant,
          txnDate: date,
          matchedCardId: cardId || undefined,
          matchedAccountId: targetAccountId || undefined,
          kind: targetAccountId ? 'account_spend' : undefined,
          suggestedCategoryId: categoryId,
          direction: isCredit ? 'credit' : 'debit',
        });
        await useCapturesStore.getState().addCaptureAsTransaction(mine.id, {
          particular: merchant || undefined,
          categoryId,
          transactionDate: date,
          receiptUri,
        });
      } else if (targetAccountId) {
        await addAccountEntry({
          accountId: targetAccountId,
          kind: 'spend',
          amount: parsedAmount,
          particular: merchant || 'Screenshot spend',
          categoryId,
          entryDate: date,
          expenseNature: 'acche',
          source: 'screenshot',
        });
      } else {
        const { insertTransaction } = await import('@/src/database/queries/transactions');
        await insertTransaction(db, {
          cardId,
          amount: parsedAmount,
          particular: merchant || 'Screenshot transaction',
          categoryId,
          transactionDate: date,
          receiptUri,
          expenseNature: 'acche',
          source: 'screenshot',
        });
      }
      router.back();
    } catch (error) {
      console.error('Save failed:', error);
      Alert.alert('Error', 'Could not save this transaction.');
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title="Scan screenshot" />

      <ScrollView contentContainerStyle={styles.content}>
        {!imageUri ? (
          <TouchableOpacity style={styles.pickButton} onPress={pickImage}>
            <Text style={styles.pickButtonText}>Choose screenshot from gallery</Text>
          </TouchableOpacity>
        ) : (
          <>
            <Image source={{ uri: imageUri }} style={styles.thumbnail} resizeMode="contain" />
            <TouchableOpacity onPress={pickImage}>
              <Text style={styles.repick}>Pick a different image</Text>
            </TouchableOpacity>
          </>
        )}

        {processing && (
          <View style={styles.processingRow}>
            <ActivityIndicator color={theme.colors.primary} />
            <Text style={styles.processingText}>Reading text from image…</Text>
          </View>
        )}

        {engine && (
          <Text style={styles.engineNote}>
            Parsed by {engine === 'ai' ? `AI: ${aiEngine}` : 'on-device OCR'}
          </Text>
        )}

        {(parsed || imageUri) && !processing && (
          <>
            <View style={styles.field}>
              <Text style={styles.label}>Amount *</Text>
              <TextInput
                style={styles.input}
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={theme.colors.textTertiary}
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Merchant</Text>
              <TextInput
                style={styles.input}
                value={merchant}
                onChangeText={setMerchant}
                placeholder="Merchant name"
                placeholderTextColor={theme.colors.textTertiary}
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Date</Text>
              <TouchableOpacity style={styles.input} onPress={() => setShowDatePicker(true)}>
                <Text style={{ color: theme.colors.text }}>{date}</Text>
              </TouchableOpacity>
              {showDatePicker && (
                <DateTimePicker
                  value={new Date(date)}
                  mode="date"
                  display="default"
                  onChange={(_, d) => {
                    setShowDatePicker(false);
                    if (d) setDate(toLocalISODate(d));
                  }}
                />
              )}
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Paid from *</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexDirection: 'row' }}>
                {cards.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    style={[styles.cardChip, cardId === c.id && styles.cardChipActive]}
                    onPress={() => { setCardId(c.id); setTargetAccountId(''); }}
                  >
                    <Text style={[styles.cardChipText, cardId === c.id && styles.cardChipTextActive]}>
                      {c.bankName} ••{c.lastFourDigits}
                    </Text>
                  </TouchableOpacity>
                ))}
                {accounts.map((a) => (
                  <TouchableOpacity
                    key={a.id}
                    style={[styles.cardChip, targetAccountId === a.id && styles.cardChipActive]}
                    onPress={() => { setTargetAccountId(a.id); setCardId(''); }}
                  >
                    <Text style={[styles.cardChipText, targetAccountId === a.id && styles.cardChipTextActive]}>
                      {a.type === 'cash' ? 'Cash' : a.name}
                    </Text>
                  </TouchableOpacity>
                ))}
                {lastFour && !cards.find((c) => c.lastFourDigits === lastFour) && (
                  <TouchableOpacity
                    style={styles.cardChip}
                    onPress={() =>
                      router.push({ pathname: '/cards/add', params: { lastFour, bankName: bankHint } })
                    }
                  >
                    <Text style={styles.cardChipText}>+ Add this card ••{lastFour}</Text>
                  </TouchableOpacity>
                )}
              </ScrollView>
            </View>

            <View style={styles.field}>
              <CategoryPicker selectedCategoryId={categoryId} onSelectCategory={setCategoryId} />
            </View>

            <TouchableOpacity
              style={[styles.saveButton, saving && { opacity: 0.7 }]}
              onPress={handleSave}
              disabled={saving}
            >
              <Text style={styles.saveButtonText}>{saving ? 'Saving…' : 'Save transaction'}</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing['2xl'],
    paddingVertical: theme.spacing.md,
  },
  headerLink: {
    color: theme.colors.primary,
    fontSize: theme.typography.sizes.md,
    width: 50,
  },
  headerTitle: {
    fontSize: theme.typography.sizes.lg,
    fontWeight: '700',
    color: theme.colors.text,
  },
  content: {
    padding: theme.spacing['2xl'],
    paddingBottom: insets.bottom + 40,
  },
  pickButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radii.lg,
    paddingVertical: theme.spacing.xl,
    alignItems: 'center',
  },
  pickButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: theme.typography.sizes.md,
  },
  thumbnail: {
    width: '100%',
    height: 200,
    borderRadius: theme.radii.lg,
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  repick: {
    color: theme.colors.primary,
    textAlign: 'center',
    marginTop: theme.spacing.sm,
    fontSize: theme.typography.sizes.sm,
  },
  processingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginVertical: theme.spacing.lg,
  },
  processingText: {
    color: theme.colors.textSecondary,
    fontSize: theme.typography.sizes.sm,
  },
  engineNote: {
    color: theme.colors.textTertiary,
    fontSize: theme.typography.sizes.xs,
    marginTop: theme.spacing.sm,
    textAlign: 'center',
  },
  field: {
    marginTop: theme.spacing.lg,
  },
  label: {
    fontSize: theme.typography.sizes.xs,
    fontWeight: '500',
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.lg,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    fontSize: theme.typography.sizes.md,
    color: theme.colors.text,
  },
  cardChip: {
    backgroundColor: theme.colors.glass,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.radii.full,
    marginRight: theme.spacing.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  cardChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  cardChipText: {
    fontSize: theme.typography.sizes.sm,
    color: theme.colors.textSecondary,
  },
  cardChipTextActive: {
    color: '#fff',
  },
  saveButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radii.xl,
    paddingVertical: theme.spacing.lg,
    alignItems: 'center',
    marginTop: theme.spacing['2xl'],
  },
  saveButtonText: {
    color: '#fff',
    fontSize: theme.typography.sizes.md,
    fontWeight: '600',
  },
});
