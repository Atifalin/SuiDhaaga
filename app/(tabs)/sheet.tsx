import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  StatusBar,
  Platform,
  SafeAreaView,
  TouchableOpacity,
} from 'react-native';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSheetStore } from '@/src/store/sheet';
import { useCardsStore } from '@/src/store/cards';
import { useSettingsStore } from '@/src/store/settings';
import { SheetTopBar } from '@/src/components/sheet/SheetTopBar';
import { ExcelSheet } from '@/src/components/sheet/ExcelSheet';
import { SheetAnalyticsView } from '@/src/components/sheet/SheetAnalyticsView';
import { KeypadModal } from '@/src/components/sheet/KeypadModal';
import { QuickAddModal } from '@/src/components/sheet/QuickAddModal';
import { ManageCycleModal } from '@/src/components/sheet/ManageCycleModal';
import { SheetCreditCard } from '@/src/types/sheet';
import { EXCEL_COLORS } from '@/src/constants/excelTheme';

export { ErrorBoundary } from 'expo-router';

export default function SheetScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ quickAdd?: string }>();

  const {
    activeCycle,
    cycles,
    activeCycleId,
    selectedCell,
    setSelectedCell,
    updateCell,
    loadSheetData,
    createCycle,
    switchCycle,
    deleteCycle,
    clearActiveCycleData,
    mapWalletCardsToSheet,
    isLoading,
  } = useSheetStore();

  const { cards, loadCards } = useCardsStore();
  const { settings } = useSettingsStore();

  const [activeTab, setActiveTab] = useState<'sheet' | 'analytics'>('sheet');
  const [keypadVisible, setKeypadVisible] = useState(false);
  const [quickAddVisible, setQuickAddVisible] = useState(false);
  const [manageVisible, setManageVisible] = useState(false);

  // Keypad target state
  const [editingDate, setEditingDate] = useState<string>('');
  const [editingCard, setEditingCard] = useState<SheetCreditCard | null>(null);
  const [editingAmount, setEditingAmount] = useState<number>(0);
  const [editingNote, setEditingNote] = useState<string | undefined>(undefined);

  // Map wallet cards to Excel sheet columns
  const sheetCards: SheetCreditCard[] = useMemo(() => {
    return mapWalletCardsToSheet(cards);
  }, [cards, mapWalletCardsToSheet]);

  // Load cards and sheet data
  useEffect(() => {
    useCardsStore.getState().loadCards();
    useSheetStore.getState().loadSheetData();
  }, []);

  // Re-fetch on focus
  useFocusEffect(
    useCallback(() => {
      useCardsStore.getState().loadCards();
      useSheetStore.getState().loadSheetData();
    }, [])
  );

  // Open Quick Add automatically if opened via shortcut/deep-link (?quickAdd=true)
  useEffect(() => {
    if (params.quickAdd === 'true' || params.quickAdd === '1') {
      setQuickAddVisible(true);
    }
  }, [params.quickAdd]);

  const handleCellPress = (
    date: string,
    cardId: string,
    rowIndex: number,
    colIndex: number
  ) => {
    const card = sheetCards.find((c) => c.id === cardId) || null;
    const currentCell = activeCycle?.data?.[date]?.[cardId];
    const amount = currentCell?.amount || 0;
    const note = currentCell?.note;

    setSelectedCell({ date, cardId, rowIndex, colIndex });
    setEditingDate(date);
    setEditingCard(card);
    setEditingAmount(amount);
    setEditingNote(note);
    setKeypadVisible(true);
  };

  const handleSaveAmount = (amount: number, note?: string) => {
    if (editingDate && editingCard) {
      updateCell(editingDate, editingCard.id, amount, note);
    }
  };

  const handleQuickAddSave = (
    date: string,
    cardId: string,
    amount: number,
    note?: string
  ) => {
    updateCell(date, cardId, amount, note);
  };

  const currencySymbol = settings.currency || '₹';

  if (isLoading && !activeCycle) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={EXCEL_COLORS.primary} />
        <Text style={styles.loadingText}>Loading Baba's Sheet...</Text>
      </View>
    );
  }

  // Fallback if user has no cards in wallet yet
  if (sheetCards.length === 0 && !isLoading) {
    return (
      <View style={[styles.safeArea, { paddingTop: insets.top }]}>
        <StatusBar backgroundColor={EXCEL_COLORS.topBarHeaderBg} barStyle="light-content" />
        <SheetTopBar
          activeTab={activeTab}
          cycleName={activeCycle?.name || 'Active Cycle'}
          onTabChange={setActiveTab}
          onOpenQuickAdd={() => setQuickAddVisible(true)}
          onOpenManage={() => setManageVisible(true)}
        />
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>💳</Text>
          <Text style={styles.emptyTitle}>No Cards in Wallet</Text>
          <Text style={styles.emptySubtitle}>
            Add your credit cards to start entering daily expenses into Baba's sheet.
          </Text>
          <TouchableOpacity
            style={styles.addCardBtn}
            onPress={() => router.push('/cards/add')}
            activeOpacity={0.8}
          >
            <Text style={styles.addCardBtnText}>+ Add Credit Card</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.safeArea, { paddingTop: insets.top }]}>
      <StatusBar backgroundColor={EXCEL_COLORS.topBarHeaderBg} barStyle="light-content" />
      <View style={styles.container}>
        {/* Excel Header Ribbon */}
        <SheetTopBar
          activeTab={activeTab}
          cycleName={activeCycle?.name || 'Active Cycle'}
          onTabChange={setActiveTab}
          onOpenQuickAdd={() => setQuickAddVisible(true)}
          onOpenManage={() => setManageVisible(true)}
        />

        {/* Content Body: Grid vs Analytics */}
        <View style={styles.content}>
          {activeTab === 'sheet' ? (
            <ExcelSheet
              activeCycle={activeCycle}
              cards={sheetCards}
              selectedCell={selectedCell}
              currencySymbol={currencySymbol}
              onCellPress={handleCellPress}
            />
          ) : (
            <SheetAnalyticsView
              activeCycle={activeCycle}
              cards={sheetCards}
              currencySymbol={currencySymbol}
            />
          )}
        </View>

        {/* Modals */}
        <KeypadModal
          visible={keypadVisible}
          date={editingDate}
          card={editingCard}
          currentAmount={editingAmount}
          currentNote={editingNote}
          currencySymbol={currencySymbol}
          onSave={handleSaveAmount}
          onClose={() => setKeypadVisible(false)}
        />

        <QuickAddModal
          visible={quickAddVisible}
          cards={sheetCards}
          activeCycle={activeCycle}
          currencySymbol={currencySymbol}
          onSave={handleQuickAddSave}
          onClose={() => setQuickAddVisible(false)}
        />

        <ManageCycleModal
          visible={manageVisible}
          cycles={cycles || []}
          activeCycleId={activeCycleId}
          cards={sheetCards}
          currencySymbol={currencySymbol}
          onSwitchCycle={switchCycle}
          onCreateCycle={createCycle}
          onDeleteCycle={deleteCycle}
          onClearCycleData={clearActiveCycleData}
          onClose={() => setManageVisible(false)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: EXCEL_COLORS.topBarHeaderBg,
  },
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  content: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
    backgroundColor: '#FFFFFF',
  },
  emptyIcon: {
    fontSize: 54,
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  addCardBtn: {
    backgroundColor: EXCEL_COLORS.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  addCardBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
