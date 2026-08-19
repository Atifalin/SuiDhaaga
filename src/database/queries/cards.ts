import * as SQLite from 'expo-sqlite';
import * as Crypto from 'expo-crypto';
import { Card, CardAppearance, CardNetwork } from '@/src/types';

const mapDbToCard = (row: any): Card => ({
  id: row.id,
  bankName: row.bank_name,
  cardName: row.card_name,
  lastFourDigits: row.last_four,
  network: row.network as CardNetwork,
  creditLimit: row.credit_limit,
  availableLimit: row.available_limit,
  billingDate: row.billing_date,
  dueDate: row.due_date,
  appearance: JSON.parse(row.appearance || '{}') as CardAppearance,
  isPrimary: Boolean(row.is_primary),
  parentCardId: row.parent_card_id || undefined,
  billedSeparately: row.billed_separately !== null ? Boolean(row.billed_separately) : undefined,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const getAllCards = async (db: SQLite.SQLiteDatabase): Promise<Card[]> => {
  const rows = await db.getAllAsync('SELECT * FROM cards');
  return rows.map(mapDbToCard);
};

export const getCardById = async (db: SQLite.SQLiteDatabase, id: string): Promise<Card | null> => {
  const row = await db.getFirstAsync('SELECT * FROM cards WHERE id = ?', [id]);
  return row ? mapDbToCard(row) : null;
};

export const insertCard = async (db: SQLite.SQLiteDatabase, card: Omit<Card, 'id' | 'createdAt' | 'updatedAt'>): Promise<Card> => {
  const id = Crypto.randomUUID();
  const now = new Date().toISOString();
  
  await db.runAsync(
    `INSERT INTO cards (id, bank_name, card_name, last_four, network, credit_limit, available_limit, billing_date, due_date, appearance, is_primary, parent_card_id, billed_separately, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      card.bankName,
      card.cardName,
      card.lastFourDigits,
      card.network || 'other',
      card.creditLimit || 0,
      card.availableLimit || 0,
      card.billingDate || 1,
      card.dueDate || 1,
      JSON.stringify(card.appearance || {}),
      card.isPrimary ? 1 : 0,
      card.parentCardId || null,
      card.billedSeparately ? 1 : 0,
      now,
      now
    ]
  );
  
  return (await getCardById(db, id))!;
};

export const updateCard = async (db: SQLite.SQLiteDatabase, id: string, updates: Partial<Card>): Promise<void> => {
  const current = await getCardById(db, id);
  if (!current) return;
  
  const updated = { ...current, ...updates };
  const now = new Date().toISOString();
  
  await db.runAsync(
    `UPDATE cards SET bank_name = ?, card_name = ?, last_four = ?, network = ?, credit_limit = ?, available_limit = ?, billing_date = ?, due_date = ?, appearance = ?, is_primary = ?, parent_card_id = ?, billed_separately = ?, updated_at = ? WHERE id = ?`,
    [
      updated.bankName,
      updated.cardName,
      updated.lastFourDigits,
      updated.network,
      updated.creditLimit,
      updated.availableLimit,
      updated.billingDate,
      updated.dueDate,
      JSON.stringify(updated.appearance),
      updated.isPrimary ? 1 : 0,
      updated.parentCardId || null,
      updated.billedSeparately ? 1 : 0,
      now,
      id
    ]
  );
};

export const deleteCard = async (db: SQLite.SQLiteDatabase, id: string): Promise<void> => {
  await db.runAsync('DELETE FROM transactions WHERE card_id = ?', [id]);
  await db.runAsync('DELETE FROM cards WHERE id = ?', [id]);
};

export const getPrimaryCards = async (db: SQLite.SQLiteDatabase): Promise<Card[]> => {
  const rows = await db.getAllAsync('SELECT * FROM cards WHERE is_primary = 1');
  return rows.map(mapDbToCard);
};

export const getAddonCards = async (db: SQLite.SQLiteDatabase, parentCardId: string): Promise<Card[]> => {
  const rows = await db.getAllAsync('SELECT * FROM cards WHERE parent_card_id = ?', [parentCardId]);
  return rows.map(mapDbToCard);
};
