import { logActivity } from '@/src/services/activityLog';
import { create } from 'zustand';
import { Card, Transaction, BillingStatement, PaymentStatus } from '@/src/types';
import { getDatabase } from '@/src/database/database';
import {
  getAllStatements,
  getStatementById,
  getStatementByCardAndPeriod,
  insertStatement,
  updateStatementPayment,
} from '@/src/database/queries/statements';

interface StatementsState {
  statements: BillingStatement[];
  isLoading: boolean;

  loadStatements: () => Promise<void>;
  recordPayment: (
    statementId: string,
    amountPaid: number,
    paidDate?: string,
    notes?: string
  ) => Promise<void>;
  generateStatementForCard: (
    card: Card,
    allCards: Card[],
    transactions: Transaction[],
    targetDate?: Date
  ) => Promise<BillingStatement | null>;
  checkAndGenerateAllStatements: (
    cards: Card[],
    transactions: Transaction[]
  ) => Promise<void>;
  cleanupStatements: () => Promise<void>;
  getUpcomingDues: () => BillingStatement[];
  getStatementsForCard: (cardId: string) => BillingStatement[];
  getStatementBalanceForCard: (
    card: Card,
    allCards: Card[],
    transactions: Transaction[]
  ) => number;
}

const formatDate = (d: Date): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getDaysInMonth = (year: number, month: number): number => {
  return new Date(year, month + 1, 0).getDate();
};

export const useStatementsStore = create<StatementsState>((set, get) => ({
  statements: [],
  isLoading: false,

  loadStatements: async () => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      const statements = await getAllStatements(db);
      set({ statements, isLoading: false });
    } catch (error) {
      console.error('Failed to load statements:', error);
      set({ isLoading: false });
    }
  },

  cleanupStatements: async () => {
    try {
      const db = await getDatabase();
      await db.runAsync(`
        DELETE FROM billing_statements 
        WHERE rowid NOT IN (
          SELECT MIN(rowid) FROM billing_statements GROUP BY card_id, period_end
        )
      `);
      await db.runAsync(`
        DELETE FROM billing_statements 
        WHERE statement_amount = 0 
          AND (amount_paid = 0 OR amount_paid IS NULL)
          AND period_end < (
            SELECT COALESCE(substr(created_at, 1, 10), '2099-12-31') 
            FROM cards 
            WHERE cards.id = billing_statements.card_id
          )
      `);
      await get().loadStatements();
    } catch (error) {
      console.error('Failed to cleanup statements:', error);
    }
  },

  recordPayment: async (statementId, amountPaid, paidDate, notes) => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      const statement =
        get().statements.find((s) => s.id === statementId) ||
        (await getStatementById(db, statementId));

      let paymentStatus: PaymentStatus = 'unpaid';
      if (statement) {
        if (amountPaid >= statement.statementAmount) {
          paymentStatus = 'paid';
        } else if (amountPaid > 0) {
          paymentStatus = 'partial';
        } else {
          paymentStatus = 'unpaid';
        }
      } else {
        paymentStatus = amountPaid > 0 ? 'paid' : 'unpaid';
      }

      await updateStatementPayment(db, statementId, {
        paymentStatus,
        amountPaid,
        paidDate: paidDate || formatDate(new Date()),
        notes,
      });

      await get().loadStatements();
    } catch (error) {
      console.error('Failed to record statement payment:', error);
      set({ isLoading: false });
      throw error;
    }
  },

  generateStatementForCard: async (
    card,
    allCards,
    transactions,
    targetDate = new Date()
  ) => {
    set({ isLoading: true });
    try {
      const targetYear = targetDate.getFullYear();
      const targetMonth = targetDate.getMonth();

      const targetMonthDays = getDaysInMonth(targetYear, targetMonth);
      const targetBillingDay = Math.min(card.billingDate, targetMonthDays);
      const targetBillingDate = new Date(targetYear, targetMonth, targetBillingDay);

      // Period end: 1 day before billing date of target month
      const periodEndDate = new Date(targetYear, targetMonth, targetBillingDay - 1);

      // Period start: billing date of previous month
      const prevMonthDays = getDaysInMonth(targetYear, targetMonth - 1);
      const prevBillingDay = Math.min(card.billingDate, prevMonthDays);
      const periodStartDate = new Date(targetYear, targetMonth - 1, prevBillingDay);

      // Due date calculation: if dueDate < billingDate, falls in next month; otherwise current month
      let dueDateObj: Date;
      if (card.dueDate < card.billingDate) {
        const nextMonthDays = getDaysInMonth(targetYear, targetMonth + 1);
        const dueDay = Math.min(card.dueDate, nextMonthDays);
        dueDateObj = new Date(targetYear, targetMonth + 1, dueDay);
      } else {
        const dueDay = Math.min(card.dueDate, targetMonthDays);
        dueDateObj = new Date(targetYear, targetMonth, dueDay);
      }

      // Card IDs to include: card.id + any add-on cards where parentCardId === card.id && !billedSeparately
      const cardIds = new Set<string>([card.id]);
      if (allCards) {
        for (const c of allCards) {
          if (c.parentCardId === card.id && !c.billedSeparately) {
            cardIds.add(c.id);
          }
        }
      }

      const periodStartStr = formatDate(periodStartDate);
      const periodEndStr = formatDate(periodEndDate);

      const cardCreatedDate = card.createdAt ? card.createdAt.split('T')[0] : '2000-01-01';

      const db = await getDatabase();
      const existing = await getStatementByCardAndPeriod(db, card.id, periodEndStr);
      if (existing) {
        set({ isLoading: false });
        return existing;
      }

      // statementAmount: SUM of non-deleted transactions for these card IDs within period
      const matchingTransactions = transactions.filter((t) => {
        if (t.isDeleted) return false;
        if (!cardIds.has(t.cardId)) return false;
        const tDate = t.transactionDate.split('T')[0];
        return tDate >= periodStartStr && tDate <= periodEndStr;
      });

      const statementAmount = matchingTransactions.reduce((sum, t) => sum + t.amount, 0);

      // Do NOT generate $0 empty statements for periods that ended before the card was created
      // unless there were explicit transactions in that period
      if (statementAmount === 0 && periodEndStr < cardCreatedDate) {
        set({ isLoading: false });
        return null;
      }

      // Standard credit card min due calculation: 5% of total bill (or full bill if < ₹250)
      const minimumDue = statementAmount <= 0 
        ? 0 
        : Math.min(statementAmount, Math.max(statementAmount >= 250 ? 250 : 0, Math.round(statementAmount * 0.05)));

      const newStatement = await insertStatement(db, {
        cardId: card.id,
        periodStart: periodStartStr,
        periodEnd: periodEndStr,
        statementDate: formatDate(targetBillingDate),
        statementAmount,
        minimumDue,
        dueDate: formatDate(dueDateObj),
        paymentStatus: 'unpaid',
        amountPaid: 0,
      });

      set({ isLoading: false });
      return newStatement;
    } catch (error) {
      console.error('Failed to generate statement for card:', error);
      set({ isLoading: false });
      throw error;
    }
  },

  checkAndGenerateAllStatements: async (cards, transactions) => {
    try {
      const today = new Date();
      const statementCards = cards.filter((c) => c.isPrimary || c.billedSeparately);

      for (const card of statementCards) {
        const cardCreatedDate = card.createdAt ? card.createdAt.split('T')[0] : '2000-01-01';

        // Check past 3 months' billing cycles
        for (let i = 0; i < 3; i++) {
          const targetYear = today.getFullYear();
          const targetMonth = today.getMonth() - i;
          const daysInTarget = getDaysInMonth(targetYear, targetMonth);
          const billingDay = Math.min(card.billingDate, daysInTarget);
          const cycleBillingDate = new Date(targetYear, targetMonth, billingDay);
          const periodEndDate = new Date(targetYear, targetMonth, billingDay - 1);
          const periodEndStr = formatDate(periodEndDate);

          // Only generate if today is past billing date AND period wasn't strictly before card creation
          if (today >= cycleBillingDate && periodEndStr >= cardCreatedDate.slice(0, 7) + '-01') {
            await get().generateStatementForCard(card, cards, transactions, cycleBillingDate);
          }
        }
      }

      await get().loadStatements();
    } catch (error) {
      console.error('Failed to check and generate all statements:', error);
      set({ isLoading: false });
    }
  },

  getUpcomingDues: () => {
    const { statements } = get();
    return statements
      .filter((s) => s.paymentStatus === 'unpaid' || s.paymentStatus === 'partial')
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
  },

  getStatementsForCard: (cardId: string) => {
    const { statements } = get();
    return statements.filter((s) => s.cardId === cardId);
  },

  getStatementBalanceForCard: (card, allCards, transactions) => {
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth();

    const currentMonthDays = getDaysInMonth(currentYear, currentMonth);
    const currentMonthBillingDay = Math.min(card.billingDate, currentMonthDays);
    const currentMonthBillingDate = new Date(currentYear, currentMonth, currentMonthBillingDay);

    let openCycleStartDate: Date;
    if (today >= currentMonthBillingDate) {
      openCycleStartDate = currentMonthBillingDate;
    } else {
      const prevMonthDays = getDaysInMonth(currentYear, currentMonth - 1);
      const prevBillingDay = Math.min(card.billingDate, prevMonthDays);
      openCycleStartDate = new Date(currentYear, currentMonth - 1, prevBillingDay);
    }

    const openCycleStartStr = formatDate(openCycleStartDate);

    const cardIds = new Set<string>([card.id]);
    if (allCards) {
      for (const c of allCards) {
        if (c.parentCardId === card.id && !c.billedSeparately) {
          cardIds.add(c.id);
        }
      }
    }

    const openTransactions = transactions.filter((t) => {
      if (t.isDeleted) return false;
      if (!cardIds.has(t.cardId)) return false;
      const tDate = t.transactionDate.split('T')[0];
      return tDate >= openCycleStartStr;
    });

    return openTransactions.reduce((sum, t) => sum + t.amount, 0);
  },
}));
