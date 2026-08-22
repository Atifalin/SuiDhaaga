import * as SQLite from 'expo-sqlite';
import { DEFAULT_CATEGORIES } from '@/src/constants/categories';

export const runMigrations = async (db: SQLite.SQLiteDatabase): Promise<void> => {
  await db.runAsync(`
    CREATE TABLE IF NOT EXISTS schema_version (
      version INTEGER PRIMARY KEY NOT NULL
    )
  `);

  const row = await db.getFirstAsync<{ version: number }>('SELECT version FROM schema_version ORDER BY version DESC LIMIT 1');
  let currentVersion = row ? row.version : 0;

  if (currentVersion < 1) {
    await db.runAsync(`
      CREATE TABLE IF NOT EXISTS cards (
        id TEXT PRIMARY KEY,
        bank_name TEXT NOT NULL,
        card_name TEXT NOT NULL,
        last_four TEXT NOT NULL,
        network TEXT DEFAULT 'other',
        credit_limit REAL DEFAULT 0,
        available_limit REAL DEFAULT 0,
        billing_date INTEGER DEFAULT 1,
        due_date INTEGER DEFAULT 1,
        appearance TEXT DEFAULT '{}',
        is_primary INTEGER DEFAULT 1,
        parent_card_id TEXT,
        billed_separately INTEGER DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `);

    await db.runAsync(`
      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        icon TEXT DEFAULT '📦',
        color TEXT DEFAULT '#9E9E9E',
        is_default INTEGER DEFAULT 0
      )
    `);

    await db.runAsync(`
      CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY,
        card_id TEXT NOT NULL REFERENCES cards(id),
        amount REAL NOT NULL,
        particular TEXT NOT NULL,
        category_id TEXT REFERENCES categories(id),
        transaction_date TEXT NOT NULL,
        receipt_uri TEXT,
        notes TEXT,
        is_deleted INTEGER DEFAULT 0,
        deleted_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `);

    await db.runAsync(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT
      )
    `);

    await db.runAsync(`CREATE INDEX IF NOT EXISTS idx_transactions_card_id ON transactions(card_id)`);
    await db.runAsync(`CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(transaction_date)`);
    await db.runAsync(`CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category_id)`);

    for (const cat of DEFAULT_CATEGORIES) {
      await db.runAsync(
        'INSERT OR IGNORE INTO categories (id, name, icon, color, is_default) VALUES (?, ?, ?, ?, ?)',
        [cat.id, cat.name, cat.icon, cat.color, cat.isDefault ? 1 : 0]
      );
    }

    const defaultSettings = [
      ['currency', '₹'],
      ['currencyCode', 'INR'],
      ['dateFormat', 'DD/MM/YYYY'],
      ['theme', 'light'],
      ['biometricEnabled', 'true'],
      ['autoLock', 'immediately'],
      ['hasCompletedOnboarding', 'false'],
      ['userName', '']
    ];

    for (const [key, value] of defaultSettings) {
      await db.runAsync('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [key, value]);
    }

    await db.runAsync('INSERT INTO schema_version (version) VALUES (1)');
    currentVersion = 1;
  }

  if (currentVersion < 2) {
    const tableInfo = await db.getAllAsync<{name: string}>("PRAGMA table_info(transactions)");
    const columnNames = tableInfo.map(info => info.name);
    
    if (!columnNames.includes('is_deleted')) {
      await db.runAsync('ALTER TABLE transactions ADD COLUMN is_deleted INTEGER DEFAULT 0');
    }
    
    if (!columnNames.includes('deleted_at')) {
      await db.runAsync('ALTER TABLE transactions ADD COLUMN deleted_at TEXT');
    }
    
    await db.runAsync('INSERT INTO schema_version (version) VALUES (2)');
    currentVersion = 2;
  }

  if (currentVersion < 3) {
    await db.runAsync(`
      CREATE TABLE IF NOT EXISTS billing_statements (
        id TEXT PRIMARY KEY,
        card_id TEXT NOT NULL REFERENCES cards(id),
        period_start TEXT NOT NULL,
        period_end TEXT NOT NULL,
        statement_date TEXT NOT NULL,
        statement_amount REAL NOT NULL DEFAULT 0,
        minimum_due REAL DEFAULT 0,
        due_date TEXT NOT NULL,
        payment_status TEXT DEFAULT 'unpaid',
        amount_paid REAL DEFAULT 0,
        paid_date TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `);

    await db.runAsync(`CREATE INDEX IF NOT EXISTS idx_statements_card ON billing_statements(card_id)`);
    await db.runAsync(`CREATE INDEX IF NOT EXISTS idx_statements_period ON billing_statements(period_end)`);
    await db.runAsync(`CREATE INDEX IF NOT EXISTS idx_statements_status ON billing_statements(payment_status)`);

    await db.runAsync('INSERT INTO schema_version (version) VALUES (3)');
    currentVersion = 3;
  }

  if (currentVersion < 4) {
    // 1. Deduplicate any existing duplicate statements
    await db.runAsync(`
      DELETE FROM billing_statements 
      WHERE rowid NOT IN (
        SELECT MIN(rowid) FROM billing_statements GROUP BY card_id, period_end
      )
    `);

    // 2. Remove empty $0 statements that occurred before the card was created
    await db.runAsync(`
      DELETE FROM billing_statements 
      WHERE statement_amount = 0 
        AND (amount_paid = 0 OR amount_paid IS NULL)
        AND period_end < (
          SELECT COALESCE(substr(created_at, 1, 10), '2099-12-31') 
          FROM cards 
          WHERE cards.id = billing_statements.card_id
        )
    `);

    // 3. Create unique index to guarantee no duplicates can ever be created
    await db.runAsync(`CREATE UNIQUE INDEX IF NOT EXISTS idx_statements_card_period ON billing_statements(card_id, period_end)`);

    await db.runAsync('INSERT INTO schema_version (version) VALUES (4)');
    currentVersion = 4;
  }

  if (currentVersion < 5) {
    const tableInfo = await db.getAllAsync<{name: string}>("PRAGMA table_info(transactions)");
    const columnNames = tableInfo.map(info => info.name);
    
    if (!columnNames.includes('expense_nature')) {
      await db.runAsync("ALTER TABLE transactions ADD COLUMN expense_nature TEXT DEFAULT 'acche'");
    }

    await db.runAsync('INSERT INTO schema_version (version) VALUES (5)');
    currentVersion = 5;
  }

  if (currentVersion < 6) {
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

    await db.runAsync('INSERT INTO schema_version (version) VALUES (6)');
    currentVersion = 6;
  }
};

