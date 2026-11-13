// Card network enum
export type CardNetwork = 'visa' | 'mastercard' | 'amex' | 'rupay' | 'discover' | 'other';

// Card appearance - user picks custom colors
export interface CardAppearance {
  gradientStart: string; // hex color
  gradientEnd: string;   // hex color
  textColor: string;     // hex color, usually white or dark
}

export interface Card {
  id: string;
  bankName: string;
  cardName: string;
  lastFourDigits: string;
  network: CardNetwork;
  creditLimit: number;
  availableLimit: number;
  billingDate: number; // day of month 1-31
  dueDate: number;     // day of month 1-31
  appearance: CardAppearance;
  isPrimary: boolean;  // true = primary card, false = addon
  parentCardId?: string; // if addon, reference to primary card
  billedSeparately?: boolean; // addon cards: billed on main card or separately
  createdAt: string;   // ISO date
  updatedAt: string;   // ISO date
}

export type ExpenseNature = 'acche' | 'faltu';

export interface Transaction {
  id: string;
  cardId: string;
  amount: number;
  particular: string; // merchant/description
  categoryId: string;
  transactionDate: string; // ISO date
  receiptUri?: string;     // local file URI
  notes?: string;
  expenseNature?: ExpenseNature; // 'acche' | 'faltu', defaults to 'acche'
  source?: 'manual' | 'sms' | 'notification' | 'screenshot';
  captureId?: string;
  isDeleted?: boolean;     // soft delete flag
  deletedAt?: string;      // ISO date when deleted
  createdAt: string;
  updatedAt: string;
}

export type CaptureSource = 'sms' | 'notification' | 'screenshot' | 'paste';
export type CaptureDirection = 'debit' | 'credit';
export type CaptureStatus = 'pending' | 'added' | 'dismissed' | 'ignored' | 'archived';
export type CaptureKind = 'card_spend' | 'card_credit' | 'account_spend' | 'withdrawal';

export interface Capture {
  id: string;
  source: CaptureSource;
  sourceApp?: string;
  sender?: string;
  rawText: string;
  rawHash: string;
  direction: CaptureDirection;
  kind: CaptureKind;
  amount?: number;
  currency: string;
  merchant?: string;
  cardLastFour?: string;
  bankHint?: string;
  txnDate?: string;
  matchedCardId?: string;
  matchedAccountId?: string;
  availableBalance?: number;
  suggestedCategoryId?: string;
  duplicateOfTransactionId?: string;
  confidence: number;
  parseEngine: 'rules' | 'mlkit+rules' | 'gemini' | 'ai';
  receiptUri?: string;
  status: CaptureStatus;
  transactionId?: string;
  accountEntryId?: string;
  receivedAt: string;
  createdAt: string;
  updatedAt: string;
}

export type AccountType = 'bank' | 'cash';
export type AccountEntryKind = 'spend' | 'withdrawal' | 'adjustment';
export type AccountEntrySource = 'manual' | 'sms' | 'notification' | 'screenshot';

export interface Account {
  id: string;
  type: AccountType;
  name: string;
  bankName?: string;
  lastFour?: string;
  balance?: number;
  balanceAsOf?: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
}

export interface AccountEntry {
  id: string;
  accountId: string;
  kind: AccountEntryKind;
  amount: number;
  particular: string;
  categoryId?: string;
  entryDate: string; // local YYYY-MM-DD
  notes?: string;
  expenseNature?: ExpenseNature;
  source?: AccountEntrySource;
  captureId?: string;
  isDeleted?: boolean;
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLogEntry {
  id: number;
  at: number;
  event: string;
  title: string;
  amount?: number;
  refType?: string;
  refId?: string;
  captureId?: string;
  data?: string;
}

export type PaymentStatus = 'unpaid' | 'partial' | 'paid';

export interface BillingStatement {
  id: string;
  cardId: string;           // always primary card ID (or separately billed card ID)
  periodStart: string;      // ISO date
  periodEnd: string;        // ISO date
  statementDate: string;    // ISO date
  statementAmount: number;
  minimumDue: number;
  dueDate: string;          // ISO date
  paymentStatus: PaymentStatus;
  amountPaid: number;
  paidDate?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  icon: string;  // emoji
  color: string; // hex color
  isDefault: boolean; // true = system default, cannot delete
}

// Settings
export type AutoLockOption = 'immediately' | '1min' | '5min' | 'disabled';
export type DateFormatOption = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
export type ThemeOption = 'light' | 'dark' | 'system';

export interface AppSettings {
  userName: string;
  currency: string;       // e.g. '₹', '$', '€', '£'
  currencyCode: string;   // e.g. 'INR', 'USD', 'EUR', 'GBP'
  dateFormat: DateFormatOption;
  theme: ThemeOption;
  biometricEnabled: boolean;
  autoLock: AutoLockOption;
  hasCompletedOnboarding: boolean;
}

// Filters for dashboard/history
export type DateRangePreset = 'today' | 'this_week' | 'this_month' | 'last_month' | 'this_year' | 'custom';

export interface DateRange {
  preset: DateRangePreset;
  startDate: string; // ISO date
  endDate: string;   // ISO date
}

export interface TransactionFilters {
  cardId?: string;      // undefined = all cards
  categoryId?: string;  // undefined = all categories
  dateRange: DateRange;
  searchQuery?: string;
  sortBy: 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';
}

// For spending summary displays
export interface SpendingSummary {
  totalSpent: number;
  previousPeriodTotal: number;
  percentChange: number;
  accheTotal: number;
  faltuTotal: number;
  topCategories: Array<{
    categoryId: string;
    categoryName: string;
    categoryIcon: string;
    categoryColor: string;
    total: number;
    percentage: number;
  }>;
  cardBreakdown: Array<{
    cardId: string;
    total: number;
  }>;
  byNature?: { nature: ExpenseNature; total: number; count: number }[];
  dailySpending: Array<{
    date: string;
    amount: number;
  }>;
  monthlyTrend?: { month: string; total: number }[];
  sixMonthTrend?: { month: string; total: number }[];
}

// Currency options
export interface CurrencyOption {
  symbol: string;
  code: string;
  name: string;
}

export * from './sheet';
