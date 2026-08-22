export type CardType = 'Primary' | 'Add-on';

export interface SheetCreditCard {
  id: string;
  colIndex: number;
  colLetter: string;
  bank: string;
  variant: string;
  holder: string;
  holderBgColor?: string;
  holderTextColor?: string;
  type: CardType;
  last4: string;
}

export interface ExpenseCell {
  amount: number;
  note?: string;
  updatedAt?: number;
  syncedTransactionId?: string;
}

export interface SheetCycle {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  dates: string[];
  data: Record<string, Record<string, ExpenseCell>>;
}

export interface SheetAnalyticsSummary {
  grandTotal: number;
  bankBreakdown: { bank: string; total: number; percentage: number; count: number }[];
  holderBreakdown: { holder: string; total: number; percentage: number; count: number }[];
  cardBreakdown: { card: SheetCreditCard; total: number; percentage: number; count: number }[];
  variantBreakdown: { variant: string; bank: string; total: number; percentage: number }[];
  dailySpending: { date: string; total: number }[];
  topDay: { date: string; total: number } | null;
  topSpender: { holder: string; total: number } | null;
}
