import * as SQLite from 'expo-sqlite';
import * as Crypto from 'expo-crypto';
import { Capture } from '@/src/types';

const mapDbToCapture = (row: any): Capture => ({
  id: row.id,
  source: row.source,
  sourceApp: row.source_app || undefined,
  sender: row.sender || undefined,
  rawText: row.raw_text,
  rawHash: row.raw_hash,
  direction: row.direction || 'debit',
  kind: row.kind || (row.direction === 'credit' ? 'card_credit' : 'card_spend'),
  amount: row.amount ?? undefined,
  currency: row.currency || 'INR',
  merchant: row.merchant || undefined,
  cardLastFour: row.card_last_four || undefined,
  bankHint: row.bank_hint || undefined,
  txnDate: row.txn_date || undefined,
  matchedCardId: row.matched_card_id || undefined,
  matchedAccountId: row.matched_account_id || undefined,
  availableBalance: row.available_balance ?? undefined,
  suggestedCategoryId: row.suggested_category_id || undefined,
  duplicateOfTransactionId: row.duplicate_of_transaction_id || undefined,
  confidence: row.confidence || 0,
  parseEngine: row.parse_engine || 'rules',
  receiptUri: row.receipt_uri || undefined,
  status: row.status || 'pending',
  transactionId: row.transaction_id || undefined,
  accountEntryId: row.account_entry_id || undefined,
  receivedAt: row.received_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const getCaptures = async (
  db: SQLite.SQLiteDatabase,
  status?: Capture['status']
): Promise<Capture[]> => {
  const rows = status
    ? await db.getAllAsync('SELECT * FROM captures WHERE status = ? ORDER BY received_at DESC', [status])
    : await db.getAllAsync('SELECT * FROM captures ORDER BY received_at DESC');
  return rows.map(mapDbToCapture);
};

export const getPendingCaptureCount = async (db: SQLite.SQLiteDatabase): Promise<number> => {
  const row = await db.getFirstAsync<{ count: number }>(
    "SELECT COUNT(*) as count FROM captures WHERE status = 'pending'"
  );
  return row?.count || 0;
};

export const getCaptureById = async (
  db: SQLite.SQLiteDatabase,
  id: string
): Promise<Capture | null> => {
  const row = await db.getFirstAsync('SELECT * FROM captures WHERE id = ?', [id]);
  return row ? mapDbToCapture(row) : null;
};

export type NewCapture = Omit<Capture, 'id' | 'createdAt' | 'updatedAt' | 'status' | 'transactionId'> & {
  status?: Capture['status'];
};

export const insertCapture = async (
  db: SQLite.SQLiteDatabase,
  capture: NewCapture
): Promise<Capture | null> => {
  const id = Crypto.randomUUID();
  const now = new Date().toISOString();

  const result = await db.runAsync(
    `INSERT OR IGNORE INTO captures
      (id, source, source_app, sender, raw_text, raw_hash, direction, kind, amount, currency,
       merchant, card_last_four, bank_hint, txn_date, matched_card_id, matched_account_id,
       available_balance, suggested_category_id,
       duplicate_of_transaction_id, confidence, parse_engine, receipt_uri, status,
       received_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      capture.source,
      capture.sourceApp || null,
      capture.sender || null,
      capture.rawText,
      capture.rawHash,
      capture.direction,
      capture.kind,
      capture.amount ?? null,
      capture.currency || 'INR',
      capture.merchant || null,
      capture.cardLastFour || null,
      capture.bankHint || null,
      capture.txnDate || null,
      capture.matchedCardId || null,
      capture.matchedAccountId || null,
      capture.availableBalance ?? null,
      capture.suggestedCategoryId || null,
      capture.duplicateOfTransactionId || null,
      capture.confidence,
      capture.parseEngine || 'rules',
      capture.receiptUri || null,
      capture.status || 'pending',
      capture.receivedAt,
      now,
      now,
    ]
  );

  if (result.changes === 0) return null; // duplicate raw_hash
  return getCaptureById(db, id);
};

export const updateCapture = async (
  db: SQLite.SQLiteDatabase,
  id: string,
  updates: Partial<Capture>
): Promise<void> => {
  const current = await getCaptureById(db, id);
  if (!current) return;
  const updated = { ...current, ...updates };
  const now = new Date().toISOString();

  await db.runAsync(
    `UPDATE captures SET
      matched_card_id = ?, matched_account_id = ?, card_last_four = ?, available_balance = ?,
      suggested_category_id = ?, duplicate_of_transaction_id = ?,
      confidence = ?, status = ?, transaction_id = ?, account_entry_id = ?, merchant = ?, amount = ?,
      txn_date = ?, direction = ?, kind = ?, updated_at = ?
     WHERE id = ?`,
    [
      updated.matchedCardId || null,
      updated.matchedAccountId || null,
      updated.cardLastFour || null,
      updated.availableBalance ?? null,
      updated.suggestedCategoryId || null,
      updated.duplicateOfTransactionId || null,
      updated.confidence,
      updated.status,
      updated.transactionId || null,
      updated.accountEntryId || null,
      updated.merchant || null,
      updated.amount ?? null,
      updated.txnDate || null,
      updated.direction,
      updated.kind,
      now,
      id,
    ]
  );
};

export const findDuplicateTransaction = async (
  db: SQLite.SQLiteDatabase,
  amount: number,
  cardId: string | undefined,
  txnDate: string | undefined
): Promise<string | null> => {
  const dayMs = 24 * 60 * 60 * 1000;
  let start = '0000-01-01';
  let end = '9999-12-31';
  if (txnDate) {
    const ms = Date.parse(`${txnDate}T00:00:00Z`);
    if (!isNaN(ms)) {
      start = new Date(ms - dayMs).toISOString().slice(0, 10);
      end = new Date(ms + dayMs).toISOString().slice(0, 10);
    }
  }

  const row = cardId
    ? await db.getFirstAsync<{ id: string }>(
        `SELECT id FROM transactions
         WHERE is_deleted = 0 AND ABS(amount - ?) <= 0.01 AND card_id = ?
           AND SUBSTR(transaction_date, 1, 10) >= ? AND SUBSTR(transaction_date, 1, 10) <= ?
         LIMIT 1`,
        [amount, cardId, start, end]
      )
    : await db.getFirstAsync<{ id: string }>(
        `SELECT id FROM transactions
         WHERE is_deleted = 0 AND ABS(amount - ?) <= 0.01
           AND SUBSTR(transaction_date, 1, 10) >= ? AND SUBSTR(transaction_date, 1, 10) <= ?
         LIMIT 1`,
        [amount, start, end]
      );
  return row?.id || null;
};

export const findDuplicateCapture = async (
  db: SQLite.SQLiteDatabase,
  amount: number,
  cardLastFour: string | undefined,
  txnDate: string | undefined,
  excludeId?: string
): Promise<string | null> => {
  const dayMs = 24 * 60 * 60 * 1000;
  let start = '0000-01-01';
  let end = '9999-12-31';
  if (txnDate) {
    const ms = Date.parse(`${txnDate}T00:00:00Z`);
    if (!isNaN(ms)) {
      start = new Date(ms - dayMs).toISOString().slice(0, 10);
      end = new Date(ms + dayMs).toISOString().slice(0, 10);
    }
  }

  const row = await db.getFirstAsync<{ transaction_id: string | null; id: string }>(
    `SELECT id, transaction_id FROM captures
     WHERE status IN ('pending', 'added')
       AND id != ?
       AND ABS(amount - ?) <= 0.01
       AND (card_last_four = ? OR (card_last_four IS NULL AND ? IS NULL))
       AND SUBSTR(COALESCE(txn_date, received_at), 1, 10) >= ?
       AND SUBSTR(COALESCE(txn_date, received_at), 1, 10) <= ?
     LIMIT 1`,
    [excludeId || '', amount, cardLastFour || null, cardLastFour || null, start, end]
  );
  return row?.id || null;
};

export const findDuplicateCaptureById = async (
  db: SQLite.SQLiteDatabase,
  id: string
): Promise<Pick<Capture, 'id' | 'source'> | null> => {
  const row = await db.getFirstAsync<{ id: string; source: string }>(
    'SELECT id, source FROM captures WHERE id = ?',
    [id]
  );
  return row ? { id: row.id, source: row.source as Capture['source'] } : null;
};

export const archiveDismissedCaptures = async (db: SQLite.SQLiteDatabase): Promise<number> => {
  const res = await db.runAsync("UPDATE captures SET status = 'archived', updated_at = ? WHERE status = 'dismissed'",
    [new Date().toISOString()]);
  return res.changes ?? 0;
};

// Cross-source dupe check for account kinds: same amount, date ±1d, account kinds,
// last fours equal or either null.
export const findAccountDuplicateCapture = async (
  db: SQLite.SQLiteDatabase,
  amount: number,
  cardLastFour: string | undefined,
  txnDate: string | undefined
): Promise<{ id: string; status: string; source: string; cardLastFour?: string; hasBalance: boolean } | null> => {
  const dayMs = 24 * 60 * 60 * 1000;
  let start = '0000-01-01';
  let end = '9999-12-31';
  if (txnDate) {
    const ms = Date.parse(`${txnDate}T00:00:00Z`);
    if (!isNaN(ms)) {
      start = new Date(ms - dayMs).toISOString().slice(0, 10);
      end = new Date(ms + dayMs).toISOString().slice(0, 10);
    }
  }
  const row = await db.getFirstAsync<any>(
    `SELECT id, status, source, card_last_four, available_balance FROM captures
     WHERE status IN ('pending', 'added')
       AND kind IN ('account_spend', 'withdrawal')
       AND ABS(amount - ?) <= 0.01
       AND (card_last_four = ? OR card_last_four IS NULL OR ? IS NULL)
       AND SUBSTR(COALESCE(txn_date, received_at), 1, 10) >= ?
       AND SUBSTR(COALESCE(txn_date, received_at), 1, 10) <= ?
     LIMIT 1`,
    [amount, cardLastFour || null, cardLastFour || null, start, end]
  );
  return row
    ? { id: row.id, status: row.status, source: row.source, cardLastFour: row.card_last_four || undefined, hasBalance: row.available_balance != null }
    : null;
};

export const smsCaptureExists = async (
  db: SQLite.SQLiteDatabase,
  sender: string | undefined,
  rawText: string
): Promise<boolean> => {
  const row = await db.getFirstAsync<{ id: string }>(
    `SELECT id FROM captures WHERE source = 'sms' AND COALESCE(sender, '') = ? AND raw_text = ? LIMIT 1`,
    [sender || '', rawText]
  );
  return !!row;
};
