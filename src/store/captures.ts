import { create } from 'zustand';
import { Capture, Transaction, AccountEntry } from '@/src/types';
import { getDatabase } from '@/src/database/database';
import {
  getCaptures as getCapturesQuery,
  getCaptureById,
  getPendingCaptureCount,
  updateCapture,
  archiveDismissedCaptures,
} from '@/src/database/queries/captures';
import { insertTransaction } from '@/src/database/queries/transactions';
import { getAllCards } from '@/src/database/queries/cards';
import { getAllAccounts, getAccountById, insertAccountEntry, updateAccount } from '@/src/database/queries/accounts';
import { syncPending } from '@/src/services/capture/ingest';
import { toLocalISODate } from '@/src/utils/dates';
import { logActivity } from '@/src/services/activityLog';
import { useAccountsStore } from '@/src/store/accounts';
import { refreshHomeWidgets } from '@/src/services/widgets';

interface CapturesState {
  captures: Capture[];
  pendingCount: number;
  isLoading: boolean;

  loadCaptures: () => Promise<void>;
  refreshPending: () => Promise<void>;
  addCaptureAsTransaction: (
    captureId: string,
    overrides?: Partial<Transaction>
  ) => Promise<Transaction | AccountEntry | null>;
  dismissCapture: (id: string) => Promise<void>;
  setCaptureCategory: (id: string, categoryId: string) => Promise<void>;
  setCaptureTarget: (id: string, target: { cardId?: string; accountId?: string }) => Promise<void>;
  rematchCards: () => Promise<void>;
  clearDismissed: () => Promise<void>;
}

export const useCapturesStore = create<CapturesState>((set, get) => ({
  captures: [],
  pendingCount: 0,
  isLoading: false,

  loadCaptures: async () => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      const captures = await getCapturesQuery(db, 'pending');
      const pendingCount = await getPendingCaptureCount(db);
      set({ captures, pendingCount, isLoading: false });
    } catch (error) {
      console.error('Failed to load captures:', error);
      set({ isLoading: false });
    }
  },

  refreshPending: async () => {
    try {
      await syncPending();
      await get().loadCaptures();
    } catch (error) {
      console.error('Failed to refresh captures:', error);
    }
  },

  addCaptureAsTransaction: async (captureId, overrides) => {
    try {
      const db = await getDatabase();
      const capture = await getCaptureById(db, captureId);
      if (!capture || capture.amount == null) return null;

      const isAccount = capture.kind === 'account_spend' || capture.kind === 'withdrawal' || !!capture.matchedAccountId;

      if (isAccount) {
        const accountId = capture.matchedAccountId;
        if (!accountId) return null;
        const account = await getAccountById(db, accountId);
        if (!account) return null;

        const entryDate = overrides?.transactionDate || capture.txnDate || toLocalISODate(new Date());
        const entry = await insertAccountEntry(db, {
          accountId,
          kind: capture.kind === 'withdrawal' ? 'withdrawal' : 'spend',
          amount: capture.amount,
          particular: overrides?.particular || capture.merchant || (capture.kind === 'withdrawal' ? 'ATM withdrawal' : 'Account spend'),
          categoryId: overrides?.categoryId || capture.suggestedCategoryId,
          entryDate,
          notes: overrides?.notes,
          expenseNature: overrides?.expenseNature || 'acche',
          source: capture.source === 'paste' ? 'manual' : capture.source,
          captureId: capture.id,
        });

        // Balance rule: an SMS carrying the bank's stated balance sets it when
        // the txn date is at/after the stored as-of; otherwise subtract.
        if (account.type === 'bank') {
          if (
            capture.availableBalance != null &&
            (!account.balanceAsOf || entryDate >= account.balanceAsOf)
          ) {
            await updateAccount(db, accountId, {
              balance: capture.availableBalance,
              balanceAsOf: entryDate,
            });
            void logActivity({
              event: 'bank_balance_set',
              title: `Set ${account.name} balance to ₹${capture.availableBalance} from the SMS`,
              amount: capture.availableBalance,
              refType: 'account',
              refId: accountId,
              captureId: capture.id,
              data: { before: account.balance ?? null, after: capture.availableBalance, source: capture.source },
            });
          } else if (account.balance != null && (!account.balanceAsOf || entryDate >= account.balanceAsOf)) {
            await updateAccount(db, accountId, { balance: account.balance - capture.amount });
          }
        }

        await updateCapture(db, captureId, { status: 'added', accountEntryId: entry.id });
        void logActivity({
          event: 'capture_added',
          title: `Added ₹${capture.amount} · ${entry.particular} — ${account.name} (from ${capture.source === 'sms' ? 'SMS' : capture.source})`,
          amount: capture.amount,
          refType: 'account_entry',
          refId: entry.id,
          captureId: capture.id,
        });
        await get().loadCaptures();
        refreshHomeWidgets();
        void useAccountsStore.getState().loadAll();
        return entry;
      }

      if (!capture.matchedCardId) return null;

      const isPayment =
        capture.direction === 'credit' &&
        /(payment|received|towards)/i.test(capture.rawText);

      const tx = await insertTransaction(db, {
        cardId: capture.matchedCardId,
        amount: capture.amount,
        particular: overrides?.particular || capture.merchant || 'Card transaction',
        categoryId:
          overrides?.categoryId ||
          capture.suggestedCategoryId ||
          (isPayment ? 'credit-card-payment' : 'other'),
        transactionDate: overrides?.transactionDate || capture.txnDate || toLocalISODate(new Date()),
        receiptUri: overrides?.receiptUri || capture.receiptUri,
        notes: overrides?.notes,
        expenseNature: overrides?.expenseNature || 'acche',
        source: capture.source === 'paste' ? 'manual' : capture.source,
        captureId: capture.id,
      });

      await updateCapture(db, captureId, { status: 'added', transactionId: tx.id });
      void logActivity({
        event: 'capture_added',
        title: `Added ₹${capture.amount} · ${tx.particular} — card (from ${capture.source === 'sms' ? 'SMS' : capture.source})`,
        amount: capture.amount,
        refType: 'transaction',
        refId: tx.id,
        captureId: capture.id,
      });
      await get().loadCaptures();
      refreshHomeWidgets();
      return tx;
    } catch (error) {
      console.error('Failed to add capture as transaction:', error);
      return null;
    }
  },

  dismissCapture: async (id) => {
    try {
      const db = await getDatabase();
      const capture = await getCaptureById(db, id);
      await updateCapture(db, id, { status: 'dismissed' });
      void logActivity({
        event: 'capture_dismissed',
        title: `Dismissed ₹${capture?.amount ?? ''} ${capture?.merchant ? `· ${capture.merchant}` : 'capture'}`,
        amount: capture?.amount,
        captureId: id,
      });
      await get().loadCaptures();
    } catch (error) {
      console.error('Failed to dismiss capture:', error);
    }
  },

  setCaptureCategory: async (id, categoryId) => {
    try {
      const db = await getDatabase();
      await updateCapture(db, id, { suggestedCategoryId: categoryId });
      set({ captures: get().captures.map((c) => (c.id === id ? { ...c, suggestedCategoryId: categoryId } : c)) });
    } catch (error) {
      console.error('Failed to update capture category:', error);
    }
  },

  // "Paid from" picker: switching between card and account flips the kind.
  setCaptureTarget: async (id, target) => {
    try {
      const db = await getDatabase();
      const capture = await getCaptureById(db, id);
      if (!capture) return;
      if (target.cardId && capture.kind === 'withdrawal') return;
      const updates: Partial<Capture> = {
        matchedCardId: target.cardId,
        matchedAccountId: target.accountId,
      };
      if (target.accountId && (capture.kind === 'card_spend' || capture.kind === 'card_credit')) {
        updates.kind = 'account_spend';
      } else if (target.cardId && capture.kind === 'account_spend') {
        updates.kind = capture.direction === 'credit' ? 'card_credit' : 'card_spend';
      }
      await updateCapture(db, id, updates);
      void logActivity({
        event: 'capture_retargeted',
        title: `Retargeted a ₹${capture.amount ?? ''} capture to ${target.cardId ? 'a card' : 'an account'}`,
        amount: capture.amount,
        captureId: id,
      });
      await get().loadCaptures();
    } catch (error) {
      console.error('Failed to retarget capture:', error);
    }
  },

  rematchCards: async () => {
    try {
      const db = await getDatabase();
      const cards = await getAllCards(db);
      const accounts = await getAllAccounts(db);
      const banks = accounts.filter((a) => a.type === 'bank');
      const pending = await getCapturesQuery(db, 'pending');
      for (const capture of pending) {
        const isAccount = capture.kind === 'account_spend' || capture.kind === 'withdrawal';
        if (isAccount) {
          if (capture.matchedAccountId) continue;
          let match;
          if (capture.cardLastFour) {
            const candidates = banks.filter((a) => a.lastFour === capture.cardLastFour);
            match = capture.bankHint
              ? candidates.find((a) => (a.bankName || '').toLowerCase().includes(capture.bankHint!.toLowerCase())) || candidates[0]
              : candidates[0];
          } else if (banks.length === 1) {
            match = banks[0];
          }
          if (match) await updateCapture(db, capture.id, { matchedAccountId: match.id });
        } else {
          if (capture.matchedCardId || !capture.cardLastFour) continue;
          const candidates = cards.filter((c) => c.lastFourDigits === capture.cardLastFour);
          if (candidates.length === 0) continue;
          const byBank = capture.bankHint
            ? candidates.find((c) => c.bankName.toLowerCase().includes(capture.bankHint!.toLowerCase()))
            : undefined;
          await updateCapture(db, capture.id, { matchedCardId: (byBank || candidates[0]).id });
        }
      }
      await get().loadCaptures();
    } catch (error) {
      console.error('Failed to rematch cards:', error);
    }
  },

  clearDismissed: async () => {
    try {
      const db = await getDatabase();
      const count = await archiveDismissedCaptures(db);
      if (count > 0) {
        void logActivity({
          event: 'dismissed_cleared',
          title: `Cleared ${count} dismissed capture${count === 1 ? '' : 's'} from the inbox`,
          data: { count },
        });
      }
      await get().loadCaptures();
    } catch (error) {
      console.error('Failed to clear dismissed captures:', error);
    }
  },
}));

// Small store for intents that must survive the auth gate (shared image,
// capture-notification launch). Consumed by RootLayoutNav once authenticated.
interface PendingRouteState {
  pendingShare: { uri: string; mimeType: string } | null;
  pendingLaunchAction: string | null;
  setPendingShare: (share: { uri: string; mimeType: string } | null) => void;
  setPendingLaunchAction: (action: string | null) => void;
}

export const usePendingRouteStore = create<PendingRouteState>((set) => ({
  pendingShare: null,
  pendingLaunchAction: null,
  setPendingShare: (share) => set({ pendingShare: share }),
  setPendingLaunchAction: (action) => set({ pendingLaunchAction: action }),
}));
