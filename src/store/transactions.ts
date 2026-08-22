import { create } from 'zustand';
import { Transaction, TransactionFilters, SpendingSummary } from '@/src/types';
import { getDatabase } from '@/src/database/database';
import {
  getTransactions as getTransactionsQuery,
  insertTransaction,
  updateTransaction as updateTxQuery,
  deleteTransaction as deleteTxQuery,
  getSpendingSummary as getSpendingSummaryQuery,
  getPreviousPeriodTotal,
  getDeletedTransactions as getDeletedTransactionsQuery,
  restoreTransaction as restoreTxQuery,
  permanentlyDeleteTransaction as hardDeleteTxQuery,
} from '@/src/database/queries/transactions';
import { getAllCategories } from '@/src/database/queries/categories';

interface TransactionsState {
  transactions: Transaction[];
  deletedTransactions: Transaction[];
  filters: TransactionFilters;
  summary: SpendingSummary | null;
  isLoading: boolean;
  
  loadTransactions: () => Promise<void>;
  loadDeletedTransactions: () => Promise<void>;
  loadSummary: (cardId?: string, startDate?: string, endDate?: string) => Promise<void>;
  addTransaction: (transaction: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) => Promise<Transaction>;
  updateTransaction: (id: string, updates: Partial<Transaction>) => Promise<void>;
  removeTransaction: (id: string) => Promise<void>;
  restoreTransaction: (id: string) => Promise<void>;
  permanentlyDeleteTransaction: (id: string) => Promise<void>;
  setFilters: (filters: Partial<TransactionFilters>) => void;
}

const getThisMonthRange = () => {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return {
    startDate: start.toISOString().split('T')[0],
    endDate: end.toISOString().split('T')[0]
  };
};

export const useTransactionsStore = create<TransactionsState>((set, get) => ({
  transactions: [],
  deletedTransactions: [],
  filters: {
    dateRange: {
      preset: 'this_month',
      ...getThisMonthRange()
    },
    sortBy: 'date_desc'
  },
  summary: null,
  isLoading: false,

  loadTransactions: async () => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      const filters = get().filters;
      const transactions = await getTransactionsQuery(db, filters);
      set({ transactions, isLoading: false });
    } catch (error) {
      console.error('Failed to load transactions:', error);
      set({ isLoading: false });
    }
  },

  loadDeletedTransactions: async () => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      const deletedTransactions = await getDeletedTransactionsQuery(db);
      set({ deletedTransactions, isLoading: false });
    } catch (error) {
      console.error('Failed to load deleted transactions:', error);
      set({ isLoading: false });
    }
  },

  loadSummary: async (cardId, startDate, endDate) => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      const currentFilters = get().filters;
      
      const effectiveStart = startDate ?? currentFilters.dateRange.startDate;
      const effectiveEnd = endDate ?? currentFilters.dateRange.endDate;
      
      const rawSummary = await getSpendingSummaryQuery(db, cardId, effectiveStart, effectiveEnd);
      
      // Calculate previous period (same duration, shifted back)
      let previousPeriodTotal = 0;
      try {
        const startMs = new Date(effectiveStart).getTime();
        const endMs = new Date(effectiveEnd).getTime();
        if (!isNaN(startMs) && !isNaN(endMs) && endMs >= startMs) {
          const durationMs = endMs - startMs;
          const prevStart = new Date(startMs - durationMs).toISOString().split('T')[0];
          const prevEnd = new Date(startMs - 1).toISOString().split('T')[0];
          previousPeriodTotal = await getPreviousPeriodTotal(db, cardId, prevStart, prevEnd);
        }
      } catch (e) {
        console.warn('Could not compute previous period total:', e);
      }
      
      const percentChange = previousPeriodTotal > 0
        ? ((rawSummary.totalSpent - previousPeriodTotal) / previousPeriodTotal) * 100
        : 0;
      
      // Enrich category breakdown with names, icons, colors
      const categories = await getAllCategories(db);
      const categoryMap = new Map(categories.map(c => [c.id, c]));
      
      const topCategories = rawSummary.categoryBreakdown
        .map(cb => {
          const cat = categoryMap.get(cb.categoryId);
          return {
            categoryId: cb.categoryId,
            categoryName: cat?.name ?? 'Unknown',
            categoryIcon: cat?.icon ?? '📦',
            categoryColor: cat?.color ?? '#9E9E9E',
            total: cb.total,
            percentage: rawSummary.totalSpent > 0 ? (cb.total / rawSummary.totalSpent) * 100 : 0,
          };
        })
        .sort((a, b) => b.total - a.total);
      
      const summary: SpendingSummary = {
        totalSpent: rawSummary.totalSpent,
        previousPeriodTotal,
        percentChange,
        accheTotal: rawSummary.accheTotal || 0,
        faltuTotal: rawSummary.faltuTotal || 0,
        topCategories,
        cardBreakdown: rawSummary.cardBreakdown,
        dailySpending: rawSummary.dailySpending,
      };
      
      set({ summary, isLoading: false });
    } catch (error) {
      console.error('Failed to load summary:', error);
      set({ isLoading: false });
    }
  },

  addTransaction: async (transaction) => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      const newTx = await insertTransaction(db, transaction);
      await get().loadTransactions();
      return newTx;
    } catch (error) {
      console.error('Failed to add transaction:', error);
      set({ isLoading: false });
      throw error;
    }
  },

  updateTransaction: async (id, updates) => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      await updateTxQuery(db, id, updates);
      await get().loadTransactions();
    } catch (error) {
      console.error('Failed to update transaction:', error);
      set({ isLoading: false });
      throw error;
    }
  },

  removeTransaction: async (id) => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      await deleteTxQuery(db, id);
      await get().loadTransactions();
      await get().loadDeletedTransactions();
    } catch (error) {
      console.error('Failed to remove transaction:', error);
      set({ isLoading: false });
      throw error;
    }
  },

  restoreTransaction: async (id) => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      await restoreTxQuery(db, id);
      await get().loadTransactions();
      await get().loadDeletedTransactions();
    } catch (error) {
      console.error('Failed to restore transaction:', error);
      set({ isLoading: false });
      throw error;
    }
  },

  permanentlyDeleteTransaction: async (id) => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      await hardDeleteTxQuery(db, id);
      await get().loadDeletedTransactions();
    } catch (error) {
      console.error('Failed to permanently delete transaction:', error);
      set({ isLoading: false });
      throw error;
    }
  },

  setFilters: (newFilters) => {
    set(state => ({
      filters: { ...state.filters, ...newFilters }
    }));
    get().loadTransactions();
  }
}));
