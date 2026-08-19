import * as SQLite from 'expo-sqlite';
import { runMigrations } from './migrations';

let dbInstance: SQLite.SQLiteDatabase | null = null;
let dbInitPromise: Promise<SQLite.SQLiteDatabase> | null = null;
let migrationPromise: Promise<void> | null = null;

export const getDatabase = async (): Promise<SQLite.SQLiteDatabase> => {
  if (dbInstance) {
    return dbInstance;
  }
  if (dbInitPromise) {
    return dbInitPromise;
  }

  dbInitPromise = (async () => {
    try {
      const db = await SQLite.openDatabaseAsync('suidhaaga.db');
      try {
        await db.execAsync(`
          PRAGMA journal_mode = WAL;
          PRAGMA busy_timeout = 10000;
        `);
      } catch (pragmaErr) {
        console.warn('Could not set WAL pragma:', pragmaErr);
      }
      dbInstance = db;
      return db;
    } finally {
      dbInitPromise = null;
    }
  })();

  return dbInitPromise;
};

export const initializeDatabase = async (): Promise<void> => {
  if (migrationPromise) {
    return migrationPromise;
  }

  migrationPromise = (async () => {
    try {
      const db = await getDatabase();
      await runMigrations(db);
    } catch (error) {
      console.error('Failed to initialize database:', error);
      throw error;
    } finally {
      migrationPromise = null;
    }
  })();

  return migrationPromise;
};

export const closeDatabase = async (): Promise<void> => {
  if (dbInstance) {
    try {
      await dbInstance.closeAsync();
    } catch (e) {
      console.warn('Error closing database:', e);
    }
    dbInstance = null;
  }
};

/**
 * Close the current connection and reopen it, updating the singleton.
 * Used after restore operations that replace the database file.
 */
export const reopenDatabase = async (): Promise<SQLite.SQLiteDatabase> => {
  await closeDatabase();
  return getDatabase();
};

