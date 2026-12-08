import * as SQLite from 'expo-sqlite';
import * as Crypto from 'expo-crypto';
import { BillOccurrence, BillReminder, BillWithOccurrence } from '@/src/types';

const parseIntArray = (raw: string | null | undefined, fallback: number[]): number[] => {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(Number).filter(Number.isFinite) : fallback;
  } catch {
    return fallback;
  }
};

const mapBill = (row: any): BillReminder => ({
  id: row.id,
  name: row.name,
  kind: row.kind || 'custom',
  amount: row.amount ?? undefined,
  amountVariable: !!row.amount_variable,
  startDate: row.start_date,
  recurrence: row.recurrence || 'monthly',
  interval: row.interval || 1,
  time: row.time || '09:00',
  reminderTone: row.reminder_tone || undefined,
  reminderOffsets: parseIntArray(row.reminder_offsets, [1, 0]),
  paymentMethod: row.payment_method || 'unspecified',
  autoCreateTransaction: !!row.auto_create_transaction,
  calendarSyncEnabled: !!row.calendar_sync_enabled,
  calendarId: row.calendar_id || undefined,
  calendarEventId: row.calendar_event_id || undefined,
  notes: row.notes || undefined,
  active: !!row.active,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const mapOccurrence = (row: any): BillOccurrence => ({
  id: row.id,
  billId: row.bill_id,
  dueDate: row.due_date,
  amount: row.amount ?? undefined,
  status: row.status || 'pending',
  paidAt: row.paid_at || undefined,
  transactionId: row.transaction_id || undefined,
  accountEntryId: row.account_entry_id || undefined,
  calendarEventId: row.calendar_event_id || undefined,
  notes: row.notes || undefined,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const utcDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const isoDate = (date: Date) => date.toISOString().slice(0, 10);

const addMonths = (iso: string, months: number, preferredDay?: number): string => {
  const date = utcDate(iso);
  const day = preferredDay || date.getUTCDate();
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return isoDate(target);
};

export const nextBillDueDate = (bill: Pick<BillReminder, 'recurrence' | 'interval'> & { startDate?: string }, fromDueDate: string): string | null => {
  const interval = Math.max(1, bill.interval || 1);
  const date = utcDate(fromDueDate);
  switch (bill.recurrence) {
    case 'once':
      return null;
    case 'weekly':
      date.setUTCDate(date.getUTCDate() + interval * 7);
      return isoDate(date);
    case 'monthly': {
      const anchorDay = bill.startDate ? utcDate(bill.startDate).getUTCDate() : undefined;
      return addMonths(fromDueDate, interval, anchorDay);
    }
    case 'yearly': {
      const anchorDay = bill.startDate ? utcDate(bill.startDate).getUTCDate() : undefined;
      return addMonths(fromDueDate, interval * 12, anchorDay);
    }
    case 'custom':
      date.setUTCDate(date.getUTCDate() + interval);
      return isoDate(date);
    default:
      return null;
  }
};

const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);

export const withCurrentOccurrence = (bill: BillReminder, occurrences: BillOccurrence[]): BillWithOccurrence => {
  const occurrence = occurrences
    .filter((o) => o.billId === bill.id && o.status === 'pending')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return {
    ...bill,
    occurrence,
    daysUntilDue: occurrence ? daysBetween(todayIso, occurrence.dueDate) : undefined,
  };
};

export const getAllBills = async (db: SQLite.SQLiteDatabase): Promise<BillReminder[]> => {
  const rows = await db.getAllAsync('SELECT * FROM bill_reminders ORDER BY active DESC, name ASC');
  return rows.map(mapBill);
};

export const getBillById = async (db: SQLite.SQLiteDatabase, id: string): Promise<BillReminder | null> => {
  const row = await db.getFirstAsync('SELECT * FROM bill_reminders WHERE id = ?', [id]);
  return row ? mapBill(row) : null;
};

export const getBillOccurrences = async (db: SQLite.SQLiteDatabase, billId?: string): Promise<BillOccurrence[]> => {
  const rows = billId
    ? await db.getAllAsync('SELECT * FROM bill_occurrences WHERE bill_id = ? ORDER BY due_date DESC', [billId])
    : await db.getAllAsync('SELECT * FROM bill_occurrences ORDER BY due_date DESC');
  return rows.map(mapOccurrence);
};

export const insertBill = async (
  db: SQLite.SQLiteDatabase,
  bill: Omit<BillReminder, 'id' | 'createdAt' | 'updatedAt'>
): Promise<BillReminder> => {
  const id = Crypto.randomUUID();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO bill_reminders
      (id, name, kind, amount, amount_variable, start_date, recurrence, interval, time, reminder_tone,
       reminder_offsets, payment_method, auto_create_transaction, calendar_sync_enabled, calendar_id,
       calendar_event_id, notes, active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, bill.name, bill.kind, bill.amount ?? null, bill.amountVariable ? 1 : 0, bill.startDate,
      bill.recurrence, bill.interval, bill.time, bill.reminderTone || null, JSON.stringify(bill.reminderOffsets),
      bill.paymentMethod, bill.autoCreateTransaction ? 1 : 0, bill.calendarSyncEnabled ? 1 : 0,
      bill.calendarId || null, bill.calendarEventId || null, bill.notes || null, bill.active ? 1 : 0, now, now,
    ]
  );
  return (await getBillById(db, id))!;
};

export const updateBill = async (
  db: SQLite.SQLiteDatabase,
  id: string,
  updates: Partial<BillReminder>
): Promise<void> => {
  const current = await getBillById(db, id);
  if (!current) return;
  const u = { ...current, ...updates };
  await db.runAsync(
    `UPDATE bill_reminders SET name = ?, kind = ?, amount = ?, amount_variable = ?, start_date = ?, recurrence = ?, interval = ?,
       time = ?, reminder_tone = ?, reminder_offsets = ?, payment_method = ?, auto_create_transaction = ?, calendar_sync_enabled = ?,
       calendar_id = ?, calendar_event_id = ?, notes = ?, active = ?, updated_at = ?
     WHERE id = ?`,
    [
      u.name, u.kind, u.amount ?? null, u.amountVariable ? 1 : 0, u.startDate, u.recurrence, u.interval,
      u.time, u.reminderTone || null, JSON.stringify(u.reminderOffsets), u.paymentMethod, u.autoCreateTransaction ? 1 : 0,
      u.calendarSyncEnabled ? 1 : 0, u.calendarId || null, u.calendarEventId || null, u.notes || null,
      u.active ? 1 : 0, new Date().toISOString(), id,
    ]
  );
};

export const deleteBill = async (db: SQLite.SQLiteDatabase, id: string): Promise<void> => {
  await db.runAsync('DELETE FROM bill_occurrences WHERE bill_id = ?', [id]);
  await db.runAsync('DELETE FROM bill_reminders WHERE id = ?', [id]);
};

export const insertBillOccurrence = async (
  db: SQLite.SQLiteDatabase,
  occurrence: Omit<BillOccurrence, 'id' | 'createdAt' | 'updatedAt'>
): Promise<BillOccurrence> => {
  const id = Crypto.randomUUID();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT OR IGNORE INTO bill_occurrences
      (id, bill_id, due_date, amount, status, paid_at, transaction_id, account_entry_id, calendar_event_id, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, occurrence.billId, occurrence.dueDate, occurrence.amount ?? null, occurrence.status,
      occurrence.paidAt || null, occurrence.transactionId || null, occurrence.accountEntryId || null,
      occurrence.calendarEventId || null, occurrence.notes || null, now, now,
    ]
  );
  const row = await db.getFirstAsync('SELECT * FROM bill_occurrences WHERE bill_id = ? AND due_date = ?', [occurrence.billId, occurrence.dueDate]);
  return mapOccurrence(row);
};

export const updateBillOccurrence = async (
  db: SQLite.SQLiteDatabase,
  id: string,
  updates: Partial<BillOccurrence>
): Promise<void> => {
  const rows = await db.getAllAsync('SELECT * FROM bill_occurrences WHERE id = ?', [id]);
  if (!rows.length) return;
  const current = mapOccurrence(rows[0]);
  const u = { ...current, ...updates };
  await db.runAsync(
    `UPDATE bill_occurrences SET due_date = ?, amount = ?, status = ?, paid_at = ?, transaction_id = ?, account_entry_id = ?,
       calendar_event_id = ?, notes = ?, updated_at = ? WHERE id = ?`,
    [
      u.dueDate, u.amount ?? null, u.status, u.paidAt || null, u.transactionId || null, u.accountEntryId || null,
      u.calendarEventId || null, u.notes || null, new Date().toISOString(), id,
    ]
  );
};

export const createInitialOccurrence = async (db: SQLite.SQLiteDatabase, bill: BillReminder): Promise<BillOccurrence> => {
  return insertBillOccurrence(db, {
    billId: bill.id,
    dueDate: bill.startDate,
    amount: bill.amount,
    status: 'pending',
  });
};

export const createNextOccurrence = async (
  db: SQLite.SQLiteDatabase,
  bill: BillReminder,
  afterDueDate: string
): Promise<BillOccurrence | null> => {
  const next = nextBillDueDate(bill, afterDueDate);
  if (!next) return null;
  return insertBillOccurrence(db, {
    billId: bill.id,
    dueDate: next,
    amount: bill.amount,
    status: 'pending',
  });
};
