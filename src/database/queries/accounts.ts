import * as SQLite from 'expo-sqlite';
import * as Crypto from 'expo-crypto';
import { Account, AccountEntry } from '@/src/types';

const mapAccount = (row: any): Account => ({
  id: row.id,
  type: row.type,
  name: row.name,
  bankName: row.bank_name || undefined,
  lastFour: row.last_four || undefined,
  balance: row.balance ?? undefined,
  balanceAsOf: row.balance_as_of || undefined,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const mapEntry = (row: any): AccountEntry => ({
  id: row.id,
  accountId: row.account_id,
  kind: row.kind,
  amount: row.amount,
  particular: row.particular,
  categoryId: row.category_id || undefined,
  entryDate: row.entry_date,
  notes: row.notes || undefined,
  expenseNature: row.expense_nature || 'acche',
  source: row.source || 'manual',
  captureId: row.capture_id || undefined,
  isDeleted: !!row.is_deleted,
  deletedAt: row.deleted_at || undefined,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const getAllAccounts = async (db: SQLite.SQLiteDatabase): Promise<Account[]> => {
  const rows = await db.getAllAsync("SELECT * FROM accounts ORDER BY type = 'cash' DESC, name ASC");
  return rows.map(mapAccount);
};

export const getAccountById = async (db: SQLite.SQLiteDatabase, id: string): Promise<Account | null> => {
  const row = await db.getFirstAsync('SELECT * FROM accounts WHERE id = ?', [id]);
  return row ? mapAccount(row) : null;
};

export const insertAccount = async (
  db: SQLite.SQLiteDatabase,
  account: Pick<Account, 'type' | 'name'> & Partial<Account>
): Promise<Account> => {
  const id = account.id || Crypto.randomUUID();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO accounts (id, type, name, bank_name, last_four, balance, balance_as_of, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, account.type, account.name, account.bankName || null, account.lastFour || null,
      account.balance ?? null, account.balanceAsOf || null, now, now,
    ]
  );
  return (await getAccountById(db, id))!;
};

export const updateAccount = async (
  db: SQLite.SQLiteDatabase,
  id: string,
  updates: Partial<Account>
): Promise<void> => {
  const current = await getAccountById(db, id);
  if (!current) return;
  const u = { ...current, ...updates };
  await db.runAsync(
    `UPDATE accounts SET type = ?, name = ?, bank_name = ?, last_four = ?, balance = ?, balance_as_of = ?, updated_at = ?
     WHERE id = ?`,
    [u.type, u.name, u.bankName || null, u.lastFour || null, u.balance ?? null, u.balanceAsOf || null, new Date().toISOString(), id]
  );
};

export const deleteAccount = async (db: SQLite.SQLiteDatabase, id: string): Promise<void> => {
  await db.runAsync('DELETE FROM account_entries WHERE account_id = ?', [id]);
  await db.runAsync('DELETE FROM accounts WHERE id = ?', [id]);
};

export const getAccountEntries = async (
  db: SQLite.SQLiteDatabase,
  opts: { includeDeleted?: boolean; accountId?: string } = {}
): Promise<AccountEntry[]> => {
  const where: string[] = [];
  const params: any[] = [];
  if (!opts.includeDeleted) where.push('is_deleted = 0');
  if (opts.accountId) {
    where.push('account_id = ?');
    params.push(opts.accountId);
  }
  const rows = await db.getAllAsync(
    `SELECT * FROM account_entries ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY entry_date DESC, created_at DESC`,
    params
  );
  return rows.map(mapEntry);
};

export const getDeletedAccountEntries = async (db: SQLite.SQLiteDatabase): Promise<AccountEntry[]> => {
  const rows = await db.getAllAsync('SELECT * FROM account_entries WHERE is_deleted = 1 ORDER BY deleted_at DESC');
  return rows.map(mapEntry);
};

export const getAccountEntryById = async (db: SQLite.SQLiteDatabase, id: string): Promise<AccountEntry | null> => {
  const row = await db.getFirstAsync('SELECT * FROM account_entries WHERE id = ?', [id]);
  return row ? mapEntry(row) : null;
};

export const insertAccountEntry = async (
  db: SQLite.SQLiteDatabase,
  entry: Omit<AccountEntry, 'id' | 'createdAt' | 'updatedAt' | 'isDeleted' | 'deletedAt'>
): Promise<AccountEntry> => {
  const id = Crypto.randomUUID();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO account_entries
      (id, account_id, kind, amount, particular, category_id, entry_date, notes, expense_nature, source, capture_id, is_deleted, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    [
      id, entry.accountId, entry.kind, entry.amount, entry.particular,
      entry.categoryId || null, entry.entryDate, entry.notes || null,
      entry.expenseNature || 'acche', entry.source || 'manual', entry.captureId || null,
      now, now,
    ]
  );
  return (await getAccountEntryById(db, id))!;
};

export const updateAccountEntry = async (
  db: SQLite.SQLiteDatabase,
  id: string,
  updates: Partial<AccountEntry>
): Promise<void> => {
  const current = await getAccountEntryById(db, id);
  if (!current) return;
  const u = { ...current, ...updates };
  await db.runAsync(
    `UPDATE account_entries SET account_id = ?, kind = ?, amount = ?, particular = ?, category_id = ?,
       entry_date = ?, notes = ?, expense_nature = ?, updated_at = ?
     WHERE id = ?`,
    [
      u.accountId, u.kind, u.amount, u.particular, u.categoryId || null,
      u.entryDate, u.notes || null, u.expenseNature || 'acche', new Date().toISOString(), id,
    ]
  );
};

export const softDeleteAccountEntry = async (db: SQLite.SQLiteDatabase, id: string): Promise<void> => {
  await db.runAsync('UPDATE account_entries SET is_deleted = 1, deleted_at = ?, updated_at = ? WHERE id = ?',
    [new Date().toISOString(), new Date().toISOString(), id]);
};

export const restoreAccountEntry = async (db: SQLite.SQLiteDatabase, id: string): Promise<void> => {
  await db.runAsync('UPDATE account_entries SET is_deleted = 0, deleted_at = NULL, updated_at = ? WHERE id = ?',
    [new Date().toISOString(), id]);
};

export const permanentlyDeleteAccountEntry = async (db: SQLite.SQLiteDatabase, id: string): Promise<void> => {
  await db.runAsync('DELETE FROM account_entries WHERE id = ?', [id]);
};

// Cash on hand = adjustments + all withdrawals − cash spends (non-deleted).
export const getCashOnHand = async (db: SQLite.SQLiteDatabase): Promise<number> => {
  const row = await db.getFirstAsync<{ total: number }>(
    `SELECT COALESCE(SUM(
       CASE
         WHEN kind = 'adjustment' THEN amount
         WHEN kind = 'withdrawal' THEN amount
         WHEN kind = 'spend' AND account_id = 'cash' THEN -amount
         ELSE 0
       END), 0) AS total
     FROM account_entries WHERE is_deleted = 0`
  );
  return row?.total ?? 0;
};

export const getAccountSpendingSummary = async (
  db: SQLite.SQLiteDatabase,
  startDate: string,
  endDate: string
) => {
  const base = `FROM account_entries WHERE kind = 'spend' AND entry_date >= ? AND entry_date <= ? AND is_deleted = 0`;
  const params = [startDate, endDate];

  const totalRow = await db.getFirstAsync<{ total: number }>(`SELECT COALESCE(SUM(amount),0) AS total ${base}`, params);
  const categoryRows = await db.getAllAsync<{ category_id: string; total: number }>(
    `SELECT category_id, SUM(amount) AS total ${base} GROUP BY category_id`, params);
  const dailyRows = await db.getAllAsync<{ date: string; amount: number }>(
    `SELECT entry_date AS date, SUM(amount) AS amount ${base} GROUP BY entry_date ORDER BY date ASC`, params);
  const natureRows = await db.getAllAsync<{ expense_nature: string; total: number }>(
    `SELECT expense_nature, SUM(amount) AS total ${base} GROUP BY expense_nature`, params);

  let accheTotal = 0;
  let faltuTotal = 0;
  natureRows.forEach((row) => {
    if (row.expense_nature === 'faltu') faltuTotal = row.total;
    else accheTotal += row.total;
  });

  return {
    totalSpent: totalRow?.total || 0,
    categoryBreakdown: categoryRows.map((r) => ({ categoryId: r.category_id, total: r.total })),
    dailySpending: dailyRows.map((r) => ({ date: r.date, amount: r.amount })),
    accheTotal,
    faltuTotal,
  };
};

export const getAccountSpendingTotal = async (
  db: SQLite.SQLiteDatabase,
  startDate: string,
  endDate: string
): Promise<number> => {
  const row = await db.getFirstAsync<{ total: number }>(
    `SELECT COALESCE(SUM(amount),0) AS total FROM account_entries
     WHERE kind = 'spend' AND entry_date >= ? AND entry_date <= ? AND is_deleted = 0`,
    [startDate, endDate]
  );
  return row?.total || 0;
};

export const findDuplicateAccountEntry = async (
  db: SQLite.SQLiteDatabase,
  amount: number,
  accountId: string | undefined,
  entryDate: string | undefined
): Promise<string | null> => {
  const dayMs = 24 * 60 * 60 * 1000;
  let start = '0000-01-01';
  let end = '9999-12-31';
  if (entryDate) {
    const ms = Date.parse(`${entryDate}T00:00:00Z`);
    if (!isNaN(ms)) {
      start = new Date(ms - dayMs).toISOString().slice(0, 10);
      end = new Date(ms + dayMs).toISOString().slice(0, 10);
    }
  }
  const row = accountId
    ? await db.getFirstAsync<{ id: string }>(
        `SELECT id FROM account_entries
         WHERE is_deleted = 0 AND ABS(amount - ?) <= 0.01 AND account_id = ?
           AND entry_date >= ? AND entry_date <= ? LIMIT 1`,
        [amount, accountId, start, end]
      )
    : await db.getFirstAsync<{ id: string }>(
        `SELECT id FROM account_entries
         WHERE is_deleted = 0 AND ABS(amount - ?) <= 0.01
           AND entry_date >= ? AND entry_date <= ? LIMIT 1`,
        [amount, start, end]
      );
  return row?.id || null;
};
