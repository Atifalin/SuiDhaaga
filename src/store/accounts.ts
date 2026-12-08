import { create } from 'zustand';
import { Account, AccountEntry } from '@/src/types';
import { getDatabase } from '@/src/database/database';
import {
  getAllAccounts,
  getAccountById,
  insertAccount,
  updateAccount,
  deleteAccount,
  getAccountEntries,
  getDeletedAccountEntries,
  getAccountEntryById,
  insertAccountEntry,
  updateAccountEntry,
  softDeleteAccountEntry,
  restoreAccountEntry,
  permanentlyDeleteAccountEntry,
  getCashOnHand,
} from '@/src/database/queries/accounts';
import { updateCapture } from '@/src/database/queries/captures';
import { getCaptures as getCapturesQuery } from '@/src/database/queries/captures';
import { toLocalISODate } from '@/src/utils/dates';
import { logActivity } from '@/src/services/activityLog';
import { refreshHomeWidgets } from '@/src/services/widgets';

// Balance rule: apply a delta to a bank account's stored balance only when the
// balance is known and the entry's date is >= balance_as_of.
const applyBankDelta = async (
  accountId: string,
  entryDate: string,
  delta: number
): Promise<void> => {
  const db = await getDatabase();
  const acc = await getAccountById(db, accountId);
  if (!acc || acc.type !== 'bank' || acc.balance == null) return;
  if (acc.balanceAsOf && entryDate < acc.balanceAsOf) return;
  await updateAccount(db, accountId, { balance: acc.balance + delta });
};

interface AccountsState {
  accounts: Account[];
  entries: AccountEntry[];
  deletedEntries: AccountEntry[];
  cashOnHand: number;
  isLoading: boolean;

  loadAll: () => Promise<void>;
  loadDeleted: () => Promise<void>;
  saveAccount: (account: { id?: string; name: string; bankName?: string; lastFour?: string; balance?: number }) => Promise<Account>;
  removeAccount: (id: string) => Promise<void>;
  setBankBalance: (id: string, balance: number) => Promise<void>;
  addEntry: (entry: Omit<AccountEntry, 'id' | 'createdAt' | 'updatedAt' | 'isDeleted' | 'deletedAt'>) => Promise<AccountEntry>;
  editEntry: (id: string, updates: Partial<AccountEntry>) => Promise<void>;
  removeEntry: (id: string) => Promise<void>;
  restoreEntry: (id: string) => Promise<void>;
  permanentlyDeleteEntry: (id: string) => Promise<void>;
  setCashOnHand: (amount: number) => Promise<void>;
  rematchAccounts: () => Promise<void>;
}

export const useAccountsStore = create<AccountsState>((set, get) => ({
  accounts: [],
  entries: [],
  deletedEntries: [],
  cashOnHand: 0,
  isLoading: false,

  loadAll: async () => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      const [accounts, entries, cashOnHand] = await Promise.all([
        getAllAccounts(db),
        getAccountEntries(db),
        getCashOnHand(db),
      ]);
      set({ accounts, entries, cashOnHand, isLoading: false });
      refreshHomeWidgets();
    } catch (e) {
      console.error('Failed to load accounts:', e);
      set({ isLoading: false });
    }
  },

  loadDeleted: async () => {
    try {
      const db = await getDatabase();
      set({ deletedEntries: await getDeletedAccountEntries(db) });
    } catch (e) {
      console.error('Failed to load deleted account entries:', e);
    }
  },

  saveAccount: async (account) => {
    const db = await getDatabase();
    let saved: Account;
    if (account.id) {
      const existing = await getAccountById(db, account.id);
      await updateAccount(db, account.id, {
        name: account.name,
        bankName: account.bankName,
        lastFour: account.lastFour,
        balance: account.balance ?? existing?.balance,
        balanceAsOf: account.balance != null ? toLocalISODate(new Date()) : existing?.balanceAsOf,
      });
      saved = (await getAccountById(db, account.id))!;
      void logActivity({
        event: 'account_edited',
        title: `Edited account ${saved.name}`,
        refType: 'account',
        refId: saved.id,
      });
    } else {
      saved = await insertAccount(db, {
        type: 'bank',
        name: account.name,
        bankName: account.bankName,
        lastFour: account.lastFour,
        balance: account.balance,
        balanceAsOf: account.balance != null ? toLocalISODate(new Date()) : undefined,
      });
      void logActivity({
        event: 'account_added',
        title: `Added account ${saved.name}${saved.lastFour ? ` ••${saved.lastFour}` : ''}`,
        refType: 'account',
        refId: saved.id,
      });
    }
    await get().loadAll();
    return saved;
  },

  removeAccount: async (id) => {
    const db = await getDatabase();
    const acc = await getAccountById(db, id);
    await deleteAccount(db, id);
    void logActivity({
      event: 'account_deleted',
      title: `Deleted account ${acc?.name ?? id} and its entries`,
      refType: 'account',
      refId: id,
    });
    await get().loadAll();
  },

  setBankBalance: async (id, balance) => {
    const db = await getDatabase();
    const acc = await getAccountById(db, id);
    await updateAccount(db, id, { balance, balanceAsOf: toLocalISODate(new Date()) });
    void logActivity({
      event: 'bank_balance_set',
      title: `Set ${acc?.name ?? 'account'} balance to ₹${balance} by hand`,
      amount: balance,
      refType: 'account',
      refId: id,
      data: { before: acc?.balance ?? null, after: balance },
    });
    await get().loadAll();
  },

  addEntry: async (entry) => {
    const db = await getDatabase();
    const saved = await insertAccountEntry(db, entry);
    if (entry.kind === 'spend' || entry.kind === 'withdrawal') {
      await applyBankDelta(entry.accountId, entry.entryDate, -entry.amount);
    }
    const acc = get().accounts.find((a) => a.id === entry.accountId);
    void logActivity({
      event: entry.kind === 'withdrawal' ? 'withdrawal_added' : 'account_entry_added',
      title: entry.kind === 'withdrawal'
        ? `Withdrew ₹${entry.amount}${acc ? ` from ${acc.name}` : ''}`
        : `Added ₹${entry.amount} · ${entry.particular}${acc ? ` — ${acc.name}` : ''}`,
      amount: entry.amount,
      refType: 'account_entry',
      refId: saved.id,
      captureId: entry.captureId,
      data: { kind: entry.kind, account: acc?.name, source: entry.source },
    });
    await get().loadAll();
    return saved;
  },

  editEntry: async (id, updates) => {
    const db = await getDatabase();
    const existing = await getAccountEntryById(db, id);
    if (!existing) return;
    await updateAccountEntry(db, id, updates);
    // Balance: reverse old effect, apply new.
    if (existing.kind === 'spend' || existing.kind === 'withdrawal') {
      await applyBankDelta(existing.accountId, existing.entryDate, existing.amount);
    }
    const merged = { ...existing, ...updates };
    if (merged.kind === 'spend' || merged.kind === 'withdrawal') {
      await applyBankDelta(merged.accountId, merged.entryDate, -merged.amount);
    }
    void logActivity({
      event: 'account_entry_edited',
      title: `Edited ₹${merged.amount} · ${merged.particular}`,
      amount: merged.amount,
      refType: 'account_entry',
      refId: id,
      data: { before: { amount: existing.amount, particular: existing.particular, date: existing.entryDate }, after: { amount: merged.amount, particular: merged.particular, date: merged.entryDate } },
    });
    await get().loadAll();
  },

  removeEntry: async (id) => {
    const db = await getDatabase();
    const existing = await getAccountEntryById(db, id);
    if (!existing) return;
    await softDeleteAccountEntry(db, id);
    if (existing.kind === 'spend' || existing.kind === 'withdrawal') {
      await applyBankDelta(existing.accountId, existing.entryDate, existing.amount);
    }
    void logActivity({
      event: 'account_entry_deleted',
      title: `Deleted ₹${existing.amount} · ${existing.particular}`,
      amount: existing.amount,
      refType: 'account_entry',
      refId: id,
    });
    await get().loadAll();
  },

  restoreEntry: async (id) => {
    const db = await getDatabase();
    const existing = await getAccountEntryById(db, id);
    if (!existing) return;
    await restoreAccountEntry(db, id);
    if (existing.kind === 'spend' || existing.kind === 'withdrawal') {
      await applyBankDelta(existing.accountId, existing.entryDate, -existing.amount);
    }
    void logActivity({
      event: 'account_entry_restored',
      title: `Restored ₹${existing.amount} · ${existing.particular}`,
      amount: existing.amount,
      refType: 'account_entry',
      refId: id,
    });
    await get().loadAll();
  },

  permanentlyDeleteEntry: async (id) => {
    const db = await getDatabase();
    const existing = await getAccountEntryById(db, id);
    await permanentlyDeleteAccountEntry(db, id);
    void logActivity({
      event: 'account_entry_purged',
      title: `Permanently deleted ₹${existing?.amount ?? ''} · ${existing?.particular ?? 'entry'}`,
      amount: existing?.amount,
      refType: 'account_entry',
      refId: id,
    });
    await get().loadAll();
    await get().loadDeleted();
  },

  setCashOnHand: async (amount) => {
    const db = await getDatabase();
    const current = await getCashOnHand(db);
    const delta = amount - current;
    const entry = await insertAccountEntry(db, {
      accountId: 'cash',
      kind: 'adjustment',
      amount: delta,
      particular: 'Set cash on hand',
      entryDate: toLocalISODate(new Date()),
      source: 'manual',
    });
    void logActivity({
      event: 'cash_on_hand_set',
      title: `Set cash on hand to ₹${amount}`,
      amount,
      refType: 'account_entry',
      refId: entry.id,
      data: { before: current, after: amount },
    });
    await get().loadAll();
  },

  rematchAccounts: async () => {
    try {
      const db = await getDatabase();
      const accounts = await getAllAccounts(db);
      const banks = accounts.filter((a) => a.type === 'bank');
      const pending = await getCapturesQuery(db, 'pending');
      for (const capture of pending) {
        if (capture.matchedAccountId) continue;
        if (capture.kind !== 'account_spend' && capture.kind !== 'withdrawal') continue;
        let match: Account | undefined;
        if (capture.cardLastFour) {
          const candidates = banks.filter((a) => a.lastFour === capture.cardLastFour);
          match = capture.bankHint
            ? candidates.find((a) => (a.bankName || '').toLowerCase().includes(capture.bankHint!.toLowerCase())) || candidates[0]
            : candidates[0];
        } else if (banks.length === 1) {
          match = banks[0];
        }
        if (match) {
          await updateCapture(db, capture.id, { matchedAccountId: match.id });
        }
      }
    } catch (e) {
      console.error('Failed to rematch accounts:', e);
    }
  },
}));
