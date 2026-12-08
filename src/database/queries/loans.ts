import * as SQLite from 'expo-sqlite';
import * as Crypto from 'expo-crypto';
import { Loan, LoanEntry, LoanWithStats } from '@/src/types';

const mapLoan = (row: any): Loan => ({
  id: row.id,
  direction: row.direction,
  personName: row.person_name,
  principalAmount: row.principal_amount,
  startDate: row.start_date,
  dueDate: row.due_date || undefined,
  status: row.status,
  reminderEnabled: !!row.reminder_enabled,
  reminderTime: row.reminder_time || '19:00',
  reminderTone: row.reminder_tone || undefined,
  reminderOffsets: parseIntArray(row.reminder_offsets, [7, 1, 0]),
  recurringReminder: row.recurring_reminder || 'none',
  notes: row.notes || undefined,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const mapEntry = (row: any): LoanEntry => ({
  id: row.id,
  loanId: row.loan_id,
  kind: row.kind,
  amount: row.amount,
  entryDate: row.entry_date,
  notes: row.notes || undefined,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const parseIntArray = (raw: string | null | undefined, fallback: number[]): number[] => {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(Number).filter(Number.isFinite) : fallback;
  } catch {
    return fallback;
  }
};

const daysBetween = (from: string, to: string): number => {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
};

export const withLoanStats = (loan: Loan, entries: LoanEntry[]): LoanWithStats => {
  const mine = entries.filter((e) => e.loanId === loan.id);
  const paid = mine.filter((e) => e.kind === 'payment').reduce((s, e) => s + e.amount, 0);
  const forgiven = mine.filter((e) => e.kind === 'forgiveness').reduce((s, e) => s + e.amount, 0);
  const additions = mine.filter((e) => e.kind === 'addition').reduce((s, e) => s + e.amount, 0);
  const adjustments = mine.filter((e) => e.kind === 'adjustment').reduce((s, e) => s + e.amount, 0);
  const outstanding = loan.principalAmount + additions + adjustments - paid - forgiven;
  const basis = Math.max(0.01, loan.principalAmount + additions + Math.max(0, adjustments));
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const lastActivityAt = mine.map((e) => `${e.entryDate}T${e.createdAt}`).sort().pop();
  return {
    ...loan,
    outstanding,
    paid,
    forgiven,
    progress: Math.max(0, Math.min(1, (basis - outstanding) / basis)),
    daysSinceStart: Math.max(0, daysBetween(loan.startDate, todayIso)),
    daysUntilDue: loan.dueDate ? daysBetween(todayIso, loan.dueDate) : undefined,
    lastActivityAt,
  };
};

export const getAllLoans = async (db: SQLite.SQLiteDatabase): Promise<Loan[]> => {
  const rows = await db.getAllAsync('SELECT * FROM loans ORDER BY status ASC, due_date IS NULL ASC, due_date ASC, created_at DESC');
  return rows.map(mapLoan);
};

export const getLoanById = async (db: SQLite.SQLiteDatabase, id: string): Promise<Loan | null> => {
  const row = await db.getFirstAsync('SELECT * FROM loans WHERE id = ?', [id]);
  return row ? mapLoan(row) : null;
};

export const getLoanEntries = async (db: SQLite.SQLiteDatabase, loanId?: string): Promise<LoanEntry[]> => {
  const rows = loanId
    ? await db.getAllAsync('SELECT * FROM loan_entries WHERE loan_id = ? ORDER BY entry_date DESC, created_at DESC', [loanId])
    : await db.getAllAsync('SELECT * FROM loan_entries ORDER BY entry_date DESC, created_at DESC');
  return rows.map(mapEntry);
};

export const insertLoan = async (
  db: SQLite.SQLiteDatabase,
  loan: Omit<Loan, 'id' | 'createdAt' | 'updatedAt'>
): Promise<Loan> => {
  const id = Crypto.randomUUID();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO loans
      (id, direction, person_name, principal_amount, start_date, due_date, status, reminder_enabled,
       reminder_time, reminder_tone, reminder_offsets, recurring_reminder, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, loan.direction, loan.personName, loan.principalAmount, loan.startDate, loan.dueDate || null,
      loan.status || 'active', loan.reminderEnabled ? 1 : 0, loan.reminderTime, loan.reminderTone || null,
      JSON.stringify(loan.reminderOffsets), loan.recurringReminder, loan.notes || null, now, now,
    ]
  );
  return (await getLoanById(db, id))!;
};

export const updateLoan = async (
  db: SQLite.SQLiteDatabase,
  id: string,
  updates: Partial<Loan>
): Promise<void> => {
  const current = await getLoanById(db, id);
  if (!current) return;
  const u = { ...current, ...updates };
  await db.runAsync(
    `UPDATE loans SET direction = ?, person_name = ?, principal_amount = ?, start_date = ?, due_date = ?, status = ?,
       reminder_enabled = ?, reminder_time = ?, reminder_tone = ?, reminder_offsets = ?, recurring_reminder = ?, notes = ?, updated_at = ?
     WHERE id = ?`,
    [
      u.direction, u.personName, u.principalAmount, u.startDate, u.dueDate || null, u.status,
      u.reminderEnabled ? 1 : 0, u.reminderTime, u.reminderTone || null, JSON.stringify(u.reminderOffsets),
      u.recurringReminder, u.notes || null, new Date().toISOString(), id,
    ]
  );
};

export const deleteLoan = async (db: SQLite.SQLiteDatabase, id: string): Promise<void> => {
  await db.runAsync('DELETE FROM loan_entries WHERE loan_id = ?', [id]);
  await db.runAsync('DELETE FROM loans WHERE id = ?', [id]);
};

export const insertLoanEntry = async (
  db: SQLite.SQLiteDatabase,
  entry: Omit<LoanEntry, 'id' | 'createdAt' | 'updatedAt'>
): Promise<LoanEntry> => {
  const id = Crypto.randomUUID();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO loan_entries (id, loan_id, kind, amount, entry_date, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, entry.loanId, entry.kind, entry.amount, entry.entryDate, entry.notes || null, now, now]
  );
  const row = await db.getFirstAsync('SELECT * FROM loan_entries WHERE id = ?', [id]);
  return mapEntry(row);
};
