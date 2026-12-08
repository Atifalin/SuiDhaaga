import { create } from 'zustand';
import { Loan, LoanEntry, LoanWithStats } from '@/src/types';
import { getDatabase } from '@/src/database/database';
import {
  deleteLoan,
  getAllLoans,
  getLoanEntries,
  insertLoan,
  insertLoanEntry,
  updateLoan,
  withLoanStats,
} from '@/src/database/queries/loans';
import { logActivity } from '@/src/services/activityLog';
import { syncNativeReminders } from '@/src/services/reminders';
import { refreshHomeWidgets } from '@/src/services/widgets';

interface LoansState {
  loans: LoanWithStats[];
  entries: LoanEntry[];
  isLoading: boolean;
  loadAll: () => Promise<void>;
  saveLoan: (loan: Partial<Loan> & Pick<Loan, 'direction' | 'personName' | 'principalAmount' | 'startDate'>) => Promise<Loan>;
  addEntry: (entry: Omit<LoanEntry, 'id' | 'createdAt' | 'updatedAt'>) => Promise<LoanEntry>;
  settleLoan: (id: string) => Promise<void>;
  writeOffLoan: (id: string) => Promise<void>;
  archiveLoan: (id: string) => Promise<void>;
  removeLoan: (id: string) => Promise<void>;
}

export const useLoansStore = create<LoansState>((set, get) => ({
  loans: [],
  entries: [],
  isLoading: false,

  loadAll: async () => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      const [loans, entries] = await Promise.all([getAllLoans(db), getLoanEntries(db)]);
      set({ loans: loans.map((loan) => withLoanStats(loan, entries)), entries, isLoading: false });
    } catch (error) {
      console.error('Failed to load loans:', error);
      set({ isLoading: false });
    }
  },

  saveLoan: async (input) => {
    const db = await getDatabase();
    const base = {
      dueDate: undefined,
      status: 'active' as const,
      reminderEnabled: true,
      reminderTime: '19:00',
      reminderTone: undefined,
      reminderOffsets: [7, 1, 0],
      recurringReminder: 'none' as const,
      notes: undefined,
      ...input,
    };
    let saved: Loan;
    if (input.id) {
      await updateLoan(db, input.id, base);
      saved = { ...(base as Loan), id: input.id, createdAt: '', updatedAt: '' };
    } else {
      saved = await insertLoan(db, base as Omit<Loan, 'id' | 'createdAt' | 'updatedAt'>);
    }
    void logActivity({
      event: input.id ? 'loan_edited' : 'loan_added',
      title: `${input.id ? 'Edited' : 'Added'} loan · ${input.personName}`,
      amount: input.principalAmount,
      refType: 'loan',
      refId: input.id || saved.id,
    });
    await get().loadAll();
    void syncNativeReminders();
    refreshHomeWidgets();
    return saved;
  },

  addEntry: async (entry) => {
    const db = await getDatabase();
    const saved = await insertLoanEntry(db, entry);
    void logActivity({
      event: 'loan_entry_added',
      title: `${entry.kind === 'payment' ? 'Loan repayment' : 'Loan entry'} · ₹${entry.amount}`,
      amount: entry.amount,
      refType: 'loan',
      refId: entry.loanId,
    });
    await get().loadAll();
    void syncNativeReminders();
    refreshHomeWidgets();
    return saved;
  },

  settleLoan: async (id) => {
    const db = await getDatabase();
    await updateLoan(db, id, { status: 'settled', reminderEnabled: false });
    void logActivity({ event: 'loan_settled', title: 'Loan marked settled', refType: 'loan', refId: id });
    await get().loadAll();
    void syncNativeReminders();
    refreshHomeWidgets();
  },

  writeOffLoan: async (id) => {
    const db = await getDatabase();
    const loan = get().loans.find((l) => l.id === id);
    if (!loan || loan.outstanding <= 0) {
      await updateLoan(db, id, { status: 'settled', reminderEnabled: false });
    } else {
      const today = new Date();
      const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      await insertLoanEntry(db, {
        loanId: id,
        kind: 'forgiveness',
        amount: loan.outstanding,
        entryDate: iso,
        notes: 'Remaining balance written off',
      });
      await updateLoan(db, id, { status: 'settled', reminderEnabled: false });
    }
    void logActivity({ event: 'loan_written_off', title: 'Loan balance written off', refType: 'loan', refId: id });
    await get().loadAll();
    void syncNativeReminders();
    refreshHomeWidgets();
  },

  archiveLoan: async (id) => {
    const db = await getDatabase();
    await updateLoan(db, id, { status: 'archived', reminderEnabled: false });
    await get().loadAll();
    void syncNativeReminders();
    refreshHomeWidgets();
  },

  removeLoan: async (id) => {
    const db = await getDatabase();
    await deleteLoan(db, id);
    void logActivity({ event: 'loan_deleted', title: 'Deleted loan ledger', refType: 'loan', refId: id });
    await get().loadAll();
    void syncNativeReminders();
    refreshHomeWidgets();
  },
}));
