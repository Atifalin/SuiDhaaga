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

  if (currentVersion < 7) {
    await db.withTransactionAsync(async () => {
      await db.runAsync(`
        CREATE TABLE IF NOT EXISTS captures (
          id TEXT PRIMARY KEY,
          source TEXT NOT NULL,
          source_app TEXT,
          sender TEXT,
          raw_text TEXT NOT NULL,
          raw_hash TEXT NOT NULL,
          direction TEXT NOT NULL DEFAULT 'debit',
          amount REAL,
          currency TEXT DEFAULT 'INR',
          merchant TEXT,
          card_last_four TEXT,
          bank_hint TEXT,
          txn_date TEXT,
          matched_card_id TEXT REFERENCES cards(id),
          suggested_category_id TEXT,
          duplicate_of_transaction_id TEXT,
          confidence REAL DEFAULT 0,
          parse_engine TEXT DEFAULT 'rules',
          receipt_uri TEXT,
          status TEXT NOT NULL DEFAULT 'pending',
          transaction_id TEXT,
          received_at TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `);

      await db.runAsync('CREATE UNIQUE INDEX IF NOT EXISTS idx_captures_hash ON captures(raw_hash)');
      await db.runAsync('CREATE INDEX IF NOT EXISTS idx_captures_status ON captures(status)');

      const tableInfo = await db.getAllAsync<{name: string}>("PRAGMA table_info(transactions)");
      const columnNames = tableInfo.map(info => info.name);

      if (!columnNames.includes('source')) {
        await db.runAsync("ALTER TABLE transactions ADD COLUMN source TEXT DEFAULT 'manual'");
      }
      if (!columnNames.includes('capture_id')) {
        await db.runAsync('ALTER TABLE transactions ADD COLUMN capture_id TEXT');
      }

      const captureSettings = [
        ['captureSmsEnabled', 'false'],
        ['captureNotificationsEnabled', 'false'],
        ['captureNotify', 'true'],
        ['geminiModel', 'gemini-3.5-flash']
      ];
      for (const [key, value] of captureSettings) {
        await db.runAsync('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [key, value]);
      }

      await db.runAsync('INSERT INTO schema_version (version) VALUES (7)');
      currentVersion = 7;
    });
  }

  if (currentVersion < 8) {
    await db.withTransactionAsync(async () => {
      await db.runAsync(`
        CREATE TABLE IF NOT EXISTS accounts (
          id TEXT PRIMARY KEY,
          type TEXT NOT NULL,
          name TEXT NOT NULL,
          bank_name TEXT,
          last_four TEXT,
          balance REAL,
          balance_as_of TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `);
      await db.runAsync(
        "INSERT OR IGNORE INTO accounts (id, type, name, created_at, updated_at) VALUES ('cash', 'cash', 'Cash', ?, ?)",
        [new Date().toISOString(), new Date().toISOString()]
      );

      await db.runAsync(`
        CREATE TABLE IF NOT EXISTS account_entries (
          id TEXT PRIMARY KEY,
          account_id TEXT NOT NULL REFERENCES accounts(id),
          kind TEXT NOT NULL,
          amount REAL NOT NULL,
          particular TEXT NOT NULL,
          category_id TEXT,
          entry_date TEXT NOT NULL,
          notes TEXT,
          expense_nature TEXT DEFAULT 'acche',
          source TEXT DEFAULT 'manual',
          capture_id TEXT,
          is_deleted INTEGER DEFAULT 0,
          deleted_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `);
      await db.runAsync('CREATE INDEX IF NOT EXISTS idx_account_entries_account ON account_entries(account_id)');
      await db.runAsync('CREATE INDEX IF NOT EXISTS idx_account_entries_date ON account_entries(entry_date)');

      const capInfo = await db.getAllAsync<{ name: string }>('PRAGMA table_info(captures)');
      const capCols = capInfo.map((c) => c.name);
      if (!capCols.includes('kind')) {
        await db.runAsync('ALTER TABLE captures ADD COLUMN kind TEXT');
      }
      if (!capCols.includes('matched_account_id')) {
        await db.runAsync('ALTER TABLE captures ADD COLUMN matched_account_id TEXT');
      }
      if (!capCols.includes('available_balance')) {
        await db.runAsync('ALTER TABLE captures ADD COLUMN available_balance REAL');
      }
      if (!capCols.includes('account_entry_id')) {
        await db.runAsync('ALTER TABLE captures ADD COLUMN account_entry_id TEXT');
      }
      await db.runAsync(
        "UPDATE captures SET kind = CASE direction WHEN 'credit' THEN 'card_credit' ELSE 'card_spend' END WHERE kind IS NULL"
      );

      await db.runAsync(`
        CREATE TABLE IF NOT EXISTS activity_log (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          at INTEGER NOT NULL,
          event TEXT NOT NULL,
          title TEXT NOT NULL,
          amount REAL,
          ref_type TEXT,
          ref_id TEXT,
          capture_id TEXT,
          data TEXT
        )
      `);
      await db.runAsync('CREATE INDEX IF NOT EXISTS idx_activity_log_at ON activity_log(at)');

      await db.runAsync(
        'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)',
        ['captureLastSmsScanAt', String(Date.now())]
      );

      await db.runAsync('INSERT INTO schema_version (version) VALUES (8)');
      currentVersion = 8;
    });
  }

  if (currentVersion < 9) {
    await db.withTransactionAsync(async () => {
      await db.runAsync(`
        CREATE TABLE IF NOT EXISTS loans (
          id TEXT PRIMARY KEY,
          direction TEXT NOT NULL,
          person_name TEXT NOT NULL,
          principal_amount REAL NOT NULL,
          start_date TEXT NOT NULL,
          due_date TEXT,
          status TEXT NOT NULL DEFAULT 'active',
          reminder_enabled INTEGER DEFAULT 1,
          reminder_time TEXT DEFAULT '19:00',
          reminder_tone TEXT,
          reminder_offsets TEXT DEFAULT '[7,1,0]',
          recurring_reminder TEXT DEFAULT 'none',
          notes TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `);
      await db.runAsync('CREATE INDEX IF NOT EXISTS idx_loans_status ON loans(status)');
      await db.runAsync('CREATE INDEX IF NOT EXISTS idx_loans_due_date ON loans(due_date)');

      await db.runAsync(`
        CREATE TABLE IF NOT EXISTS loan_entries (
          id TEXT PRIMARY KEY,
          loan_id TEXT NOT NULL REFERENCES loans(id),
          kind TEXT NOT NULL,
          amount REAL NOT NULL,
          entry_date TEXT NOT NULL,
          notes TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `);
      await db.runAsync('CREATE INDEX IF NOT EXISTS idx_loan_entries_loan ON loan_entries(loan_id)');
      await db.runAsync('CREATE INDEX IF NOT EXISTS idx_loan_entries_date ON loan_entries(entry_date)');

      await db.runAsync(`
        CREATE TABLE IF NOT EXISTS bill_reminders (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          kind TEXT NOT NULL DEFAULT 'custom',
          amount REAL,
          amount_variable INTEGER DEFAULT 0,
          start_date TEXT NOT NULL,
          recurrence TEXT NOT NULL DEFAULT 'monthly',
          interval INTEGER DEFAULT 1,
          time TEXT DEFAULT '09:00',
          reminder_tone TEXT,
          reminder_offsets TEXT DEFAULT '[1,0]',
          payment_method TEXT DEFAULT 'unspecified',
          auto_create_transaction INTEGER DEFAULT 0,
          calendar_sync_enabled INTEGER DEFAULT 0,
          calendar_id TEXT,
          calendar_event_id TEXT,
          notes TEXT,
          active INTEGER DEFAULT 1,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `);
      await db.runAsync('CREATE INDEX IF NOT EXISTS idx_bill_reminders_active ON bill_reminders(active)');

      await db.runAsync(`
        CREATE TABLE IF NOT EXISTS bill_occurrences (
          id TEXT PRIMARY KEY,
          bill_id TEXT NOT NULL REFERENCES bill_reminders(id),
          due_date TEXT NOT NULL,
          amount REAL,
          status TEXT NOT NULL DEFAULT 'pending',
          paid_at TEXT,
          transaction_id TEXT,
          account_entry_id TEXT,
          calendar_event_id TEXT,
          notes TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE(bill_id, due_date)
        )
      `);
      await db.runAsync('CREATE INDEX IF NOT EXISTS idx_bill_occurrences_bill ON bill_occurrences(bill_id)');
      await db.runAsync('CREATE INDEX IF NOT EXISTS idx_bill_occurrences_due ON bill_occurrences(due_date)');
      await db.runAsync('CREATE INDEX IF NOT EXISTS idx_bill_occurrences_status ON bill_occurrences(status)');

      const reminderSettings = [
        ['dailyReminderEnabled', 'true'],
        ['dailyReminderTimes', '["19:00"]'],
        ['dailyReminderDays', '[0,1,2,3,4,5,6]'],
        ['dailyReminderTone', 'soft_chime'],
        ['dailyReminderTextMode', 'default'],
        ['dailyReminderCustomText', ''],
        ['dailyReminderSmartSkip', 'true'],
        ['dailyReminderVibrate', 'true'],
        ['dailyReminderSnoozeMinutes', '60'],
        ['preferredCalendarId', '']
      ];
      for (const [key, value] of reminderSettings) {
        await db.runAsync('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [key, value]);
      }

      await db.runAsync('INSERT INTO schema_version (version) VALUES (9)');
      currentVersion = 9;
    });
  }
};

