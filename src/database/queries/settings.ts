import * as SQLite from 'expo-sqlite';
import { AppSettings, DateFormatOption, AutoLockOption, ThemeOption } from '@/src/types';

export const getSetting = async (db: SQLite.SQLiteDatabase, key: string): Promise<string | null> => {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]);
  return row ? row.value : null;
};

export const setSetting = async (db: SQLite.SQLiteDatabase, key: string, value: string): Promise<void> => {
  await db.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value]
  );
};

export const getAllSettings = async (db: SQLite.SQLiteDatabase): Promise<Record<string, string>> => {
  const rows = await db.getAllAsync<{ key: string, value: string }>('SELECT * FROM settings');
  const result: Record<string, string> = {};
  for (const row of rows) {
    result[row.key] = row.value;
  }
  return result;
};

export const getAppSettings = async (db: SQLite.SQLiteDatabase): Promise<AppSettings> => {
  const settings = await getAllSettings(db);
  return {
    currency: settings.currency || '₹',
    currencyCode: settings.currencyCode || 'INR',
    dateFormat: (settings.dateFormat || 'DD/MM/YYYY') as DateFormatOption,
    theme: (settings.theme || 'light') as ThemeOption,
    biometricEnabled: settings.biometricEnabled === 'true',
    autoLock: (settings.autoLock as AppSettings['autoLock']) || 'immediately',
    hasCompletedOnboarding: settings.hasCompletedOnboarding === 'true',
    userName: settings.userName || ''
  };
};
