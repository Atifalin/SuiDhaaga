import * as SQLite from 'expo-sqlite';
import * as Crypto from 'expo-crypto';
import { BillingStatement, PaymentStatus } from '@/src/types';

const mapDbToStatement = (row: any): BillingStatement => ({
  id: row.id,
  cardId: row.card_id,
  periodStart: row.period_start,
  periodEnd: row.period_end,
  statementDate: row.statement_date,
  statementAmount: row.statement_amount,
  minimumDue: row.minimum_due,
  dueDate: row.due_date,
  paymentStatus: (row.payment_status || 'unpaid') as PaymentStatus,
  amountPaid: row.amount_paid || 0,
  paidDate: row.paid_date || undefined,
  notes: row.notes || undefined,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const getAllStatements = async (db: SQLite.SQLiteDatabase): Promise<BillingStatement[]> => {
  const rows = await db.getAllAsync('SELECT * FROM billing_statements ORDER BY due_date DESC');
  return rows.map(mapDbToStatement);
};

export const getStatementsByCardId = async (db: SQLite.SQLiteDatabase, cardId: string): Promise<BillingStatement[]> => {
  const rows = await db.getAllAsync('SELECT * FROM billing_statements WHERE card_id = ? ORDER BY statement_date DESC', [cardId]);
  return rows.map(mapDbToStatement);
};

export const getStatementById = async (db: SQLite.SQLiteDatabase, id: string): Promise<BillingStatement | null> => {
  const row = await db.getFirstAsync('SELECT * FROM billing_statements WHERE id = ?', [id]);
  return row ? mapDbToStatement(row) : null;
};

export const getStatementByCardAndPeriod = async (
  db: SQLite.SQLiteDatabase,
  cardId: string,
  periodEnd: string
): Promise<BillingStatement | null> => {
  const row = await db.getFirstAsync(
    'SELECT * FROM billing_statements WHERE card_id = ? AND period_end = ?',
    [cardId, periodEnd]
  );
  return row ? mapDbToStatement(row) : null;
};

export const insertStatement = async (
  db: SQLite.SQLiteDatabase,
  statement: Omit<BillingStatement, 'id' | 'createdAt' | 'updatedAt'>
): Promise<BillingStatement> => {
  const existing = await getStatementByCardAndPeriod(db, statement.cardId, statement.periodEnd);
  if (existing) {
    return existing;
  }

  const id = Crypto.randomUUID();
  const now = new Date().toISOString();

  await db.runAsync(
    `INSERT OR IGNORE INTO billing_statements (
      id, card_id, period_start, period_end, statement_date,
      statement_amount, minimum_due, due_date, payment_status,
      amount_paid, paid_date, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      statement.cardId,
      statement.periodStart,
      statement.periodEnd,
      statement.statementDate,
      statement.statementAmount,
      statement.minimumDue || 0,
      statement.dueDate,
      statement.paymentStatus || 'unpaid',
      statement.amountPaid || 0,
      statement.paidDate || null,
      statement.notes || null,
      now,
      now,
    ]
  );

  const inserted = await getStatementById(db, id);
  if (inserted) return inserted;

  // If ignore triggered, fetch by period
  const found = await getStatementByCardAndPeriod(db, statement.cardId, statement.periodEnd);
  return found!;
};

export const updateStatementPayment = async (
  db: SQLite.SQLiteDatabase,
  id: string,
  updates: {
    paymentStatus: PaymentStatus;
    amountPaid: number;
    paidDate?: string;
    notes?: string;
  }
): Promise<void> => {
  const now = new Date().toISOString();
  await db.runAsync(
    `UPDATE billing_statements SET
      payment_status = ?,
      amount_paid = ?,
      paid_date = ?,
      notes = COALESCE(?, notes),
      updated_at = ?
    WHERE id = ?`,
    [
      updates.paymentStatus,
      updates.amountPaid,
      updates.paidDate || null,
      updates.notes || null,
      now,
      id,
    ]
  );
};

export const deleteStatement = async (db: SQLite.SQLiteDatabase, id: string): Promise<void> => {
  await db.runAsync('DELETE FROM billing_statements WHERE id = ?', [id]);
};
