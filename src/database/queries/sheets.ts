import * as SQLite from 'expo-sqlite';
import { SheetCycle, ExpenseCell } from '@/src/types/sheet';

interface SheetCycleRow {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  dates_json: string;
  data_json: string;
  created_at: string;
  updated_at: string;
}

const mapRowToCycle = (row: SheetCycleRow): SheetCycle => {
  let dates: string[] = [];
  let data: Record<string, Record<string, ExpenseCell>> = {};
  try {
    dates = JSON.parse(row.dates_json || '[]');
  } catch {
    dates = [];
  }
  try {
    data = JSON.parse(row.data_json || '{}');
  } catch {
    data = {};
  }

  return {
    id: row.id,
    name: row.name || 'Sheet Cycle',
    startDate: row.start_date || '',
    endDate: row.end_date || '',
    dates: Array.isArray(dates) ? dates : [],
    data: data && typeof data === 'object' ? data : {},
  };
};

const ensureTable = async (db: SQLite.SQLiteDatabase): Promise<void> => {
  await db.runAsync(`
    CREATE TABLE IF NOT EXISTS sheet_cycles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      dates_json TEXT NOT NULL,
      data_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);
};

export const getAllSheetCycles = async (db: SQLite.SQLiteDatabase): Promise<SheetCycle[]> => {
  try {
    await ensureTable(db);
    const rows = await db.getAllAsync<SheetCycleRow>('SELECT * FROM sheet_cycles ORDER BY start_date DESC');
    return rows.map(mapRowToCycle);
  } catch (e) {
    console.warn('Could not getAllSheetCycles:', e);
    return [];
  }
};

export const getSheetCycleById = async (db: SQLite.SQLiteDatabase, id: string): Promise<SheetCycle | null> => {
  try {
    await ensureTable(db);
    const row = await db.getFirstAsync<SheetCycleRow>('SELECT * FROM sheet_cycles WHERE id = ?', [id]);
    return row ? mapRowToCycle(row) : null;
  } catch (e) {
    console.warn('Could not getSheetCycleById:', e);
    return null;
  }
};

export const saveSheetCycle = async (db: SQLite.SQLiteDatabase, cycle: SheetCycle): Promise<void> => {
  try {
    await ensureTable(db);
    const now = new Date().toISOString();
    await db.runAsync(
      `INSERT INTO sheet_cycles (id, name, start_date, end_date, dates_json, data_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         start_date = excluded.start_date,
         end_date = excluded.end_date,
         dates_json = excluded.dates_json,
         data_json = excluded.data_json,
         updated_at = excluded.updated_at`,
      [
        cycle.id,
        cycle.name,
        cycle.startDate,
        cycle.endDate,
        JSON.stringify(cycle.dates || []),
        JSON.stringify(cycle.data || {}),
        now,
        now,
      ]
    );
  } catch (e) {
    console.error('Could not saveSheetCycle:', e);
  }
};

export const deleteSheetCycle = async (db: SQLite.SQLiteDatabase, id: string): Promise<void> => {
  try {
    await ensureTable(db);
    await db.runAsync('DELETE FROM sheet_cycles WHERE id = ?', [id]);
  } catch (e) {
    console.error('Could not deleteSheetCycle:', e);
  }
};
