import { toLocalISODate } from '../../../utils/dates';
import { redactSensitive } from '../parser';
import type { AiReceipt } from './types';

// Validate + normalise raw provider JSON into an AiReceipt.
// categoryNames = live category names (case-insensitive match, unknown -> 'Other').
export function postprocessReceipt(rawText: string, categoryNames: string[]): AiReceipt | null {
  let parsed: any;
  try {
    parsed = JSON.parse(redactSensitive(rawText));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;

  const amount: number | null =
    typeof parsed.amount === 'number' && Number.isFinite(parsed.amount) && parsed.amount > 0
      ? parsed.amount
      : null;

  const cardLastFour =
    typeof parsed.cardLastFour === 'string' && /^\d{4}$/.test(parsed.cardLastFour.trim())
      ? parsed.cardLastFour.trim()
      : null;

  const rawCat = typeof parsed.suggestedCategory === 'string' ? parsed.suggestedCategory : null;
  const match = rawCat
    ? categoryNames.find((n) => n.toLowerCase() === rawCat.toLowerCase())
    : undefined;
  const otherName = categoryNames.find((n) => n.toLowerCase() === 'other');
  const suggestedCategory = match ?? otherName ?? null;

  let transactionDate: string | null = null;
  if (typeof parsed.transactionDate === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(parsed.transactionDate.trim());
    if (m) {
      const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      transactionDate = toLocalISODate(d);
    }
  }

  return {
    amount,
    currency: typeof parsed.currency === 'string' && parsed.currency ? parsed.currency : 'INR',
    merchant: typeof parsed.merchant === 'string' && parsed.merchant.trim() ? parsed.merchant.trim() : null,
    transactionDate,
    cardLastFour,
    isCredit: !!parsed.isCredit,
    suggestedCategory,
    confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.5,
  };
}

export function extractJsonBlock(text: string): string | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  return text.slice(start, end + 1);
}
