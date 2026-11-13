import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Modal,
  Platform,
  StatusBar,
  RefreshControl,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';

import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useCapturesStore } from '@/src/store/captures';
import { useAccountsStore } from '@/src/store/accounts';
import { useCardsStore } from '@/src/store/cards';
import { useCategoriesStore } from '@/src/store/categories';
import { useSettingsStore } from '@/src/store/settings';
import { CategoryPicker } from '@/src/components/transactions/CategoryPicker';
import { scanSmsInbox } from '@/src/services/capture/ingest';
import { safeHapticImpact } from '@/src/utils/haptics';
import { Capture } from '@/src/types';
import { ScreenHeader, Sheet } from '@/src/components/ui';
import { IconImage, IconMessage } from '@/src/components/common/Icons';
import { formatDisplayDate, formatDisplayDateTime } from '@/src/utils/dates';

const SOURCE_LABELS: Record<string, string> = {
  sms: 'SMS',
  notification: 'Notif',
  screenshot: 'Shot',
  paste: 'Paste',
};

export default function CapturesScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const { captures, loadCaptures, refreshPending, addCaptureAsTransaction, dismissCapture, setCaptureCategory, setCaptureTarget, rematchCards } = useCapturesStore();
  const { cards } = useCardsStore();
  const { accounts, loadAll: loadAccounts } = useAccountsStore();
  const { categories } = useCategoriesStore();
  const { settings } = useSettingsStore();
  const [refreshing, setRefreshing] = useState(false);
  const [categoryModalFor, setCategoryModalFor] = useState<string | null>(null);
  const [targetModalFor, setTargetModalFor] = useState<string | null>(null);
  const [messageModalFor, setMessageModalFor] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  useFocusEffect(
    useCallback(() => {
      refreshPending();
      loadAccounts().then(() => rematchCards());
    }, [])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshPending();
    setRefreshing(false);
  };

  const handleScanSms = async () => {
    setScanning(true);
    try {
      const count = await scanSmsInbox(30);
      await loadCaptures();
      Alert.alert('SMS Scan', count > 0 ? `Found ${count} new transaction${count === 1 ? '' : 's'} to review.` : 'No new transactions found in your SMS inbox.');
    } finally {
      setScanning(false);
    }
  };

  const cardFor = (c: Capture) => cards.find((card) => card.id === c.matchedCardId);
  const accountFor = (c: Capture) => accounts.find((a) => a.id === c.matchedAccountId);
  const categoryFor = (c: Capture) => categories.find((cat) => cat.id === c.suggestedCategoryId);
  const isAccountCapture = (c: Capture) => c.kind === 'account_spend' || c.kind === 'withdrawal';
  const hasTarget = (c: Capture) => !!c.matchedCardId || !!c.matchedAccountId;

  const readyToAdd = captures.filter((c) => c.direction === 'debit' && hasTarget(c) && !c.duplicateOfTransactionId);
  const cardNotFound = captures.filter((c) => c.direction === 'debit' && !hasTarget(c) && !c.duplicateOfTransactionId);
  const duplicates = captures.filter((c) => c.direction === 'debit' && c.duplicateOfTransactionId);
  const credits = captures.filter((c) => c.direction === 'credit');

  const handleAdd = async (capture: Capture) => {
    safeHapticImpact();
    const tx = await addCaptureAsTransaction(capture.id);
    if (!tx) {
      Alert.alert('Could not add', 'This transaction needs a card and amount before it can be added.');
    }
  };

  const handleAddAll = async () => {
    safeHapticImpact();
    for (const capture of readyToAdd) {
      await addCaptureAsTransaction(capture.id);
    }
  };

  const renderRow = (capture: Capture) => {
    const card = cardFor(capture);
    const category = categoryFor(capture);
    const dateLabel = formatDisplayDate(capture.txnDate || capture.receivedAt, settings.dateFormat);

    return (
      <View key={capture.id} style={styles.row}>
        <View style={styles.rowTop}>
          <View style={styles.rowLeft}>
            <Text style={styles.amount}>
              {capture.direction === 'credit' ? '+' : '−'}{settings.currency}{capture.amount?.toLocaleString('en-IN') ?? '?'}
            </Text>
            <Text style={styles.merchant} numberOfLines={1}>
              {capture.merchant || 'Unknown merchant'}
            </Text>
            <Text style={styles.dateText}>
              {dateLabel}
              {capture.kind === 'withdrawal' ? ' · Withdrawal' : isAccountCapture(capture) ? ' · Bank' : ''}
              {capture.availableBalance != null ? ` · Bal ${settings.currency}${capture.availableBalance.toLocaleString('en-IN')}` : ''}
            </Text>
          </View>
          <View style={styles.badges}>
            <TouchableOpacity style={styles.chip} onPress={() => setTargetModalFor(capture.id)}>
              <Text style={styles.chipText}>
                {card
                  ? `${card.bankName} ••${card.lastFourDigits}`
                  : accountFor(capture)
                    ? `${accountFor(capture)!.name}${accountFor(capture)!.lastFour ? ` ••${accountFor(capture)!.lastFour}` : ''}`
                    : capture.cardLastFour
                      ? `••${capture.cardLastFour}`
                      : 'Paid from…'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.chip} onPress={() => setMessageModalFor(capture.id)}>
              <Text style={styles.chipText}>{SOURCE_LABELS[capture.source] || capture.source} ›</Text>
            </TouchableOpacity>
          </View>
        </View>

        {capture.kind !== 'withdrawal' && (
          <TouchableOpacity
            style={styles.categoryChip}
            onPress={() => setCategoryModalFor(capture.id)}
          >
            <Text style={styles.categoryChipText}>
              {category ? `${category.icon} ${category.name}` : 'Set category'}
            </Text>
          </TouchableOpacity>
        )}

        <View style={styles.actions}>
          {hasTarget(capture) && capture.direction === 'debit' && !capture.duplicateOfTransactionId ? (
            <>
              <TouchableOpacity style={styles.primaryButton} onPress={() => handleAdd(capture)}>
                <Text style={styles.primaryButtonText}>Add</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={() => router.push({ pathname: '/transactions/add', params: { captureId: capture.id } })}
              >
                <Text style={styles.secondaryButtonText}>Edit</Text>
              </TouchableOpacity>
            </>
          ) : null}
          {!hasTarget(capture) && capture.direction === 'debit' && !isAccountCapture(capture) ? (
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={() =>
                router.push({
                  pathname: '/cards/add',
                  params: { lastFour: capture.cardLastFour || '', bankName: capture.bankHint || '' },
                })
              }
            >
              <Text style={styles.primaryButtonText}>
                Add card{capture.cardLastFour ? ` ••${capture.cardLastFour}` : ''}
              </Text>
            </TouchableOpacity>
          ) : null}
          {!hasTarget(capture) && capture.direction === 'debit' && isAccountCapture(capture) && (capture.cardLastFour || capture.bankHint) ? (
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={() =>
                router.push({
                  pathname: '/cash/account',
                  params: { lastFour: capture.cardLastFour || '', bank: capture.bankHint || '' },
                } as any)
              }
            >
              <Text style={styles.primaryButtonText}>
                Add account{capture.cardLastFour ? ` ••${capture.cardLastFour}` : ''}
              </Text>
            </TouchableOpacity>
          ) : null}
          {capture.direction === 'credit' && capture.matchedCardId ? (
            <TouchableOpacity style={styles.secondaryButton} onPress={() => handleAdd(capture)}>
              <Text style={styles.secondaryButtonText}>Add anyway</Text>
            </TouchableOpacity>
          ) : null}
          {capture.direction === 'debit' && capture.duplicateOfTransactionId && hasTarget(capture) ? (
            <TouchableOpacity style={styles.secondaryButton} onPress={() => handleAdd(capture)}>
              <Text style={styles.secondaryButtonText}>Add anyway</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.dismissButton} onPress={() => dismissCapture(capture.id)}>
            <Text style={styles.dismissButtonText}>Dismiss</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderSection = (title: string, items: Capture[]) =>
    items.length > 0 ? (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{title} ({items.length})</Text>
        {items.map(renderRow)}
      </View>
    ) : null;

  return (
    <View style={styles.container}>
      <ScreenHeader title="Review" />

      <View style={styles.toolbar}>
        <TouchableOpacity
          style={styles.toolbarButton}
          onPress={() => router.push('/captures/scan')}
        >
          <IconImage size={18} color={theme.colors.text} />
          <Text style={styles.toolbarButtonText}>Scan screenshot</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.toolbarButton}
          onPress={handleScanSms}
          disabled={scanning}
        >
          <IconMessage size={18} color={theme.colors.text} />
          <Text style={styles.toolbarButtonText}>{scanning ? 'Scanning…' : 'Scan SMS inbox'}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.primary} />
        }
      >
        {captures.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Nothing to review</Text>
            <Text style={styles.emptyText}>
              Turn on SMS or notification capture and new card transactions will show up here for one-tap confirmation.
            </Text>
            <TouchableOpacity onPress={() => router.push('/settings/capture')}>
              <Text style={styles.emptyLink}>Open Auto Capture settings ›</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {renderSection('Ready to add', readyToAdd)}
            {readyToAdd.length > 1 && (
              <TouchableOpacity style={styles.addAllButton} onPress={handleAddAll}>
                <Text style={styles.addAllButtonText}>Add all ready ({readyToAdd.length})</Text>
              </TouchableOpacity>
            )}
            {renderSection('Paid from not found', cardNotFound)}
            {renderSection('Possible duplicates', duplicates)}
            {renderSection('Payments & refunds', credits)}
          </>
        )}
      </ScrollView>

      <Modal visible={targetModalFor !== null} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Paid from</Text>
            <ScrollView>
              {/* Withdrawals can only come from accounts — never a card */}
              {(captures.find((c) => c.id === targetModalFor)?.kind === 'withdrawal' ? [] : cards).map((card) => (
                <TouchableOpacity
                  key={card.id}
                  style={styles.targetRow}
                  onPress={() => {
                    if (targetModalFor) setCaptureTarget(targetModalFor, { cardId: card.id });
                    setTargetModalFor(null);
                  }}
                >
                  <Text style={styles.targetRowText}>{card.bankName} {card.cardName} ••{card.lastFourDigits}</Text>
                </TouchableOpacity>
              ))}
              {accounts.filter((a) => a.type === 'bank').map((acc) => (
                <TouchableOpacity
                  key={acc.id}
                  style={styles.targetRow}
                  onPress={() => {
                    if (targetModalFor) setCaptureTarget(targetModalFor, { accountId: acc.id });
                    setTargetModalFor(null);
                  }}
                >
                  <Text style={styles.targetRowText}>{acc.name}{acc.lastFour ? ` ••${acc.lastFour}` : ''} (bank)</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.modalClose} onPress={() => setTargetModalFor(null)}>
              <Text style={styles.modalCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Sheet
        visible={messageModalFor !== null}
        onClose={() => setMessageModalFor(null)}
        title={(() => {
          const c = captures.find((x) => x.id === messageModalFor);
          if (!c) return 'Original message';
          if (c.source === 'sms') return `SMS${c.sender ? ` from ${c.sender}` : ''}`;
          if (c.source === 'notification') return `${c.sourceApp || 'App'} notification`;
          if (c.source === 'screenshot') return 'Screenshot text';
          return 'Pasted text';
        })()}
      >
        {(() => {
          const c = captures.find((x) => x.id === messageModalFor);
          if (!c) return null;
          return (
            <View style={{ paddingHorizontal: 20 }}>
              <Text style={styles.msgMeta}>
                Received {formatDisplayDateTime(c.receivedAt)}
                {c.sender ? ` · ${c.sender}` : ''}
                {c.sourceApp ? ` · ${c.sourceApp}` : ''}
              </Text>
              <Text style={styles.msgBody} selectable>{c.rawText}</Text>
            </View>
          );
        })()}
      </Sheet>

      <Modal visible={categoryModalFor !== null} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <ScrollView>
              <CategoryPicker
                selectedCategoryId={captures.find((c) => c.id === categoryModalFor)?.suggestedCategoryId}
                onSelectCategory={(id) => {
                  if (categoryModalFor) setCaptureCategory(categoryModalFor, id);
                  setCategoryModalFor(null);
                }}
              />
            </ScrollView>
            <TouchableOpacity style={styles.modalClose} onPress={() => setCategoryModalFor(null)}>
              <Text style={styles.modalCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  toolbar: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing['2xl'],
    marginBottom: theme.spacing.sm,
  },
  toolbarButton: {
    flex: 1,
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.lg,
    paddingVertical: theme.spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  toolbarButtonText: {
    color: theme.colors.text,
    fontSize: theme.typography.sizes.sm,
    fontWeight: '600',
  },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: theme.spacing['2xl'],
    paddingBottom: insets.bottom + 40,
  },
  section: {
    marginTop: theme.spacing.lg,
  },
  sectionTitle: {
    fontSize: theme.typography.sizes.xs,
    fontWeight: '600',
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: theme.spacing.sm,
  },
  row: {
    backgroundColor: theme.colors.glass,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.lg,
    marginBottom: theme.spacing.sm,
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  rowLeft: { flex: 1, marginRight: theme.spacing.sm },
  amount: {
    fontSize: theme.typography.sizes.lg,
    fontWeight: '700',
    color: theme.colors.text,
  },
  merchant: {
    fontSize: theme.typography.sizes.sm,
    color: theme.colors.text,
    marginTop: 2,
  },
  dateText: {
    fontSize: theme.typography.sizes.xs,
    color: theme.colors.textTertiary,
    marginTop: 2,
  },
  badges: {
    alignItems: 'flex-end',
    gap: 4,
  },
  chip: {
    backgroundColor: theme.colors.background,
    borderRadius: theme.radii.full,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  chipWarn: {
    borderColor: theme.colors.warning,
  },
  chipText: {
    fontSize: 11,
    color: theme.colors.textSecondary,
  },
  chipWarnText: {
    color: theme.colors.warning,
  },
  categoryChip: {
    alignSelf: 'flex-start',
    marginTop: theme.spacing.sm,
    backgroundColor: theme.colors.background,
    borderRadius: theme.radii.full,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  categoryChipText: {
    fontSize: theme.typography.sizes.xs,
    color: theme.colors.text,
  },
  actions: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.md,
  },
  primaryButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radii.md,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
  },
  primaryButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: theme.typography.sizes.sm,
  },
  secondaryButton: {
    borderRadius: theme.radii.md,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  secondaryButtonText: {
    color: theme.colors.text,
    fontSize: theme.typography.sizes.sm,
  },
  dismissButton: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  dismissButtonText: {
    color: theme.colors.danger,
    fontSize: theme.typography.sizes.sm,
  },
  addAllButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radii.lg,
    paddingVertical: theme.spacing.md,
    alignItems: 'center',
    marginTop: theme.spacing.sm,
  },
  addAllButtonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: theme.typography.sizes.md,
  },
  empty: {
    alignItems: 'center',
    marginTop: 80,
    paddingHorizontal: theme.spacing['2xl'],
  },
  emptyTitle: {
    fontSize: theme.typography.sizes.lg,
    fontWeight: '700',
    color: theme.colors.text,
    marginBottom: theme.spacing.sm,
  },
  emptyText: {
    fontSize: theme.typography.sizes.sm,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  emptyLink: {
    color: theme.colors.primary,
    marginTop: theme.spacing.lg,
    fontSize: theme.typography.sizes.sm,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: theme.colors.background,
    borderTopLeftRadius: theme.radii.xl,
    borderTopRightRadius: theme.radii.xl,
    padding: theme.spacing['2xl'],
    maxHeight: '70%',
  },
  modalTitle: {
    fontSize: theme.typography.sizes.lg,
    fontWeight: '700',
    color: theme.colors.text,
    marginBottom: theme.spacing.md,
  },
  targetRow: {
    paddingVertical: theme.spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  targetRowText: {
    fontSize: theme.typography.sizes.md,
    color: theme.colors.text,
  },
  modalClose: {
    alignItems: 'center',
    paddingVertical: theme.spacing.md,
  },
  modalCloseText: {
    color: theme.colors.primary,
    fontWeight: '600',
  },
  msgMeta: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.sm,
  },
  msgBody: {
    fontSize: 14,
    color: theme.colors.text,
    lineHeight: 21,
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.radii.lg,
    padding: theme.spacing.md,
    fontFamily: Platform.OS === 'android' ? 'monospace' : undefined,
  },
});
