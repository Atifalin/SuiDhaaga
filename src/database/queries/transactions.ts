import * as SQLite from 'expo-sqlite';
import * as Crypto from 'expo-crypto';
import { Transaction, TransactionFilters } from '@/src/types';

const mapDbToTransaction = (row: any): Transaction => ({
  id: row.id,
  cardId: row.card_id,
  amount: row.amount,
  particular: row.particular,
  categoryId: row.category_id,
  transactionDate: row.transaction_date,
  receiptUri: row.receipt_uri || undefined,
  notes: row.notes || undefined,
  expenseNature: (row.expense_nature as 'acche' | 'faltu') || 'acche',
  source: (row.source as Transaction['source']) || 'manual',
  captureId: row.capture_id || undefined,
  isDeleted: row.is_deleted === 1,
  deletedAt: row.deleted_at || undefined,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const getTransactions = async (db: SQLite.SQLiteDatabase, filters: TransactionFilters): Promise<Transaction[]> => {
  let query = 'SELECT * FROM transactions WHERE is_deleted = 0';
  const params: any[] = [];
  
  if (filters.cardId) {
    query += ' AND card_id = ?';
    params.push(filters.cardId);
  }
  
  if (filters.categoryId) {
    query += ' AND category_id = ?';
    params.push(filters.categoryId);
  }
  
  if (filters.dateRange?.startDate) {
    query += ' AND transaction_date >= ?';
    params.push(filters.dateRange.startDate);
  }
  
  if (filters.dateRange?.endDate) {
    query += ' AND transaction_date <= ?';
    params.push(filters.dateRange.endDate);
  }
  
  if (filters.searchQuery) {
    query += ' AND particular LIKE ?';
    params.push(`%${filters.searchQuery}%`);
  }
  
  if (filters.sortBy) {
    switch (filters.sortBy) {
      case 'date_desc': query += ' ORDER BY transaction_date DESC'; break;
      case 'date_asc': query += ' ORDER BY transaction_date ASC'; break;
      case 'amount_desc': query += ' ORDER BY amount DESC'; break;
      case 'amount_asc': query += ' ORDER BY amount ASC'; break;
      default: query += ' ORDER BY transaction_date DESC'; break;
    }
  } else {
    query += ' ORDER BY transaction_date DESC';
  }
  
  const rows = await db.getAllAsync(query, params);
  return rows.map(mapDbToTransaction);
};

export const getTransactionById = async (db: SQLite.SQLiteDatabase, id: string): Promise<Transaction | null> => {
  const row = await db.getFirstAsync('SELECT * FROM transactions WHERE id = ?', [id]);
  return row ? mapDbToTransaction(row) : null;
};

export const insertTransaction = async (db: SQLite.SQLiteDatabase, transaction: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>): Promise<Transaction> => {
  const id = Crypto.randomUUID();
  const now = new Date().toISOString();
  const expenseNature = transaction.expenseNature || 'acche';
  const source = transaction.source || 'manual';

  await db.runAsync(
    `INSERT INTO transactions (id, card_id, amount, particular, category_id, transaction_date, receipt_uri, notes, expense_nature, source, capture_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      transaction.cardId,
      transaction.amount,
      transaction.particular,
      transaction.categoryId,
      transaction.transactionDate,
      transaction.receiptUri || null,
      transaction.notes || null,
      expenseNature,
      source,
      transaction.captureId || null,
      now,
      now
    ]
  );
  
  return (await getTransactionById(db, id))!;
};

export const updateTransaction = async (db: SQLite.SQLiteDatabase, id: string, updates: Partial<Transaction>): Promise<void> => {
  const current = await getTransactionById(db, id);
  if (!current) return;
  
  const updated = { ...current, ...updates };
  const now = new Date().toISOString();
  
  await db.runAsync(
    `UPDATE transactions SET card_id = ?, amount = ?, particular = ?, category_id = ?, transaction_date = ?, receipt_uri = ?, notes = ?, expense_nature = ?, updated_at = ? WHERE id = ?`,
    [
      updated.cardId,
      updated.amount,
      updated.particular,
      updated.categoryId,
      updated.transactionDate,
      updated.receiptUri || null,
      updated.notes || null,
      updated.expenseNature || 'acche',
      now,
      id
    ]
  );
};

export const deleteTransaction = async (db: SQLite.SQLiteDatabase, id: string): Promise<void> => {
  const now = new Date().toISOString();
  await db.runAsync('UPDATE transactions SET is_deleted = 1, deleted_at = ? WHERE id = ?', [now, id]);
};

export const getDeletedTransactions = async (db: SQLite.SQLiteDatabase): Promise<Transaction[]> => {
  const rows = await db.getAllAsync('SELECT * FROM transactions WHERE is_deleted = 1 ORDER BY deleted_at DESC');
  return rows.map(mapDbToTransaction);
};

export const restoreTransaction = async (db: SQLite.SQLiteDatabase, id: string): Promise<void> => {
  await db.runAsync('UPDATE transactions SET is_deleted = 0, deleted_at = NULL WHERE id = ?', [id]);
};

export const permanentlyDeleteTransaction = async (db: SQLite.SQLiteDatabase, id: string): Promise<void> => {
  await db.runAsync('DELETE FROM transactions WHERE id = ?', [id]);
};

export const getSpendingSummary = async (db: SQLite.SQLiteDatabase, cardId: string | undefined, startDate: string, endDate: string) => {
  let params: any[] = [startDate, endDate];
  let cardFilter = '';
  if (cardId) {
    cardFilter = ' AND card_id = ?';
    params.push(cardId);
  }
  
  const baseWhere = `WHERE transaction_date >= ? AND transaction_date <= ? AND is_deleted = 0 ${cardFilter}`;
  
  const totalRow = await db.getFirstAsync<{ total: number }>(`SELECT SUM(amount) as total FROM transactions ${baseWhere}`, params);
  const totalSpent = totalRow?.total || 0;
  
  const categoryBreakdownRows = await db.getAllAsync<{ category_id: string, total: number }>(
    `SELECT category_id, SUM(amount) as total FROM transactions ${baseWhere} GROUP BY category_id`,
    params
  );
  const categoryBreakdown = categoryBreakdownRows.map(row => ({ categoryId: row.category_id, total: row.total }));
  
  const dailySpendingRows = await db.getAllAsync<{ date: string, amount: number }>(
    `SELECT DATE(transaction_date) as date, SUM(amount) as amount FROM transactions ${baseWhere} GROUP BY DATE(transaction_date) ORDER BY date ASC`,
    params
  );
  const dailySpending = dailySpendingRows.map(row => ({ date: row.date, amount: row.amount }));
  
  const cardBreakdownRows = await db.getAllAsync<{ card_id: string, total: number }>(
    `SELECT card_id, SUM(amount) as total FROM transactions ${baseWhere} GROUP BY card_id`,
    params
  );
  const cardBreakdown = cardBreakdownRows.map(row => ({ cardId: row.card_id, total: row.total }));

  // Acche vs Faltu Breakdown
  const natureRows = await db.getAllAsync<{ expense_nature: string, total: number }>(
    `SELECT expense_nature, SUM(amount) as total FROM transactions ${baseWhere} GROUP BY expense_nature`,
    params
  );
  let accheTotal = 0;
  let faltuTotal = 0;
  natureRows.forEach(row => {
    if (row.expense_nature === 'faltu') {
      faltuTotal = row.total;
    } else {
      accheTotal += row.total;
    }
  });
  
  return { totalSpent, categoryBreakdown, cardBreakdown, dailySpending, accheTotal, faltuTotal };
};

export const getPreviousPeriodTotal = async (db: SQLite.SQLiteDatabase, cardId: string | undefined, startDate: string, endDate: string): Promise<number> => {
  let params: any[] = [startDate, endDate];
  let cardFilter = '';
  if (cardId) {
    cardFilter = ' AND card_id = ?';
    params.push(cardId);
  }
  
  const row = await db.getFirstAsync<{ total: number }>(`SELECT SUM(amount) as total FROM transactions WHERE transaction_date >= ? AND transaction_date <= ? AND is_deleted = 0 ${cardFilter}`, params);
  return row?.total || 0;
};

export const getTransactionCountForCategory = async (db: SQLite.SQLiteDatabase, categoryId: string): Promise<number> => {
  const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) as count FROM transactions WHERE category_id = ? AND is_deleted = 0', [categoryId]);
  return row?.count || 0;
};

export const getTransactionsForCardIdsAndDateRange = async (
  db: SQLite.SQLiteDatabase,
  cardIds: string[],
  startDate: string,
  endDate: string
): Promise<Transaction[]> => {
  if (cardIds.length === 0) return [];
  const placeholders = cardIds.map(() => '?').join(',');
  const query = `SELECT * FROM transactions WHERE is_deleted = 0 AND card_id IN (${placeholders}) AND SUBSTR(transaction_date, 1, 10) >= ? AND SUBSTR(transaction_date, 1, 10) <= ? ORDER BY transaction_date DESC`;
  const rows = await db.getAllAsync(query, [...cardIds, startDate, endDate]);
  return rows.map(mapDbToTransaction);
};

export const getAllTransactionsNonDeleted = async (
  db: SQLite.SQLiteDatabase
): Promise<Transaction[]> => {
  const rows = await db.getAllAsync('SELECT * FROM transactions WHERE is_deleted = 0 ORDER BY transaction_date DESC');
  return rows.map(mapDbToTransaction);
};
