import * as SQLite from 'expo-sqlite';
import * as Crypto from 'expo-crypto';
import { Category } from '@/src/types';

const mapDbToCategory = (row: any): Category => ({
  id: row.id,
  name: row.name,
  icon: row.icon,
  color: row.color,
  isDefault: Boolean(row.is_default)
});

export const getAllCategories = async (db: SQLite.SQLiteDatabase): Promise<Category[]> => {
  const rows = await db.getAllAsync('SELECT * FROM categories');
  return rows.map(mapDbToCategory);
};

export const getCategoryById = async (db: SQLite.SQLiteDatabase, id: string): Promise<Category | null> => {
  const row = await db.getFirstAsync('SELECT * FROM categories WHERE id = ?', [id]);
  return row ? mapDbToCategory(row) : null;
};

export const insertCategory = async (db: SQLite.SQLiteDatabase, category: Omit<Category, 'id'>): Promise<Category> => {
  const id = Crypto.randomUUID();
  await db.runAsync(
    'INSERT INTO categories (id, name, icon, color, is_default) VALUES (?, ?, ?, ?, ?)',
    [id, category.name, category.icon, category.color, category.isDefault ? 1 : 0]
  );
  return (await getCategoryById(db, id))!;
};

export const updateCategory = async (db: SQLite.SQLiteDatabase, id: string, updates: Partial<Category>): Promise<void> => {
  const current = await getCategoryById(db, id);
  if (!current) return;
  const updated = { ...current, ...updates };
  await db.runAsync(
    'UPDATE categories SET name = ?, icon = ?, color = ?, is_default = ? WHERE id = ?',
    [updated.name, updated.icon, updated.color, updated.isDefault ? 1 : 0, id]
  );
};

export const deleteCategory = async (db: SQLite.SQLiteDatabase, id: string): Promise<void> => {
  await db.runAsync('DELETE FROM categories WHERE id = ?', [id]);
};
