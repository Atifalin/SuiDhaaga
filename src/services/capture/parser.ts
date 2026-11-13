export interface ParsedTxn {
  kind: 'card_spend' | 'card_credit' | 'account_spend' | 'account_withdrawal' | 'ignore';
  amount: number | null;
  currency: string;
  merchant: string | null;
  cardLastFour: string | null;
  bankHint: string | null;
  date: string;
  availableBalance: number | null;
  confidence: number;
  ignoreReason?: 'otp' | 'statement' | 'declined' | 'account_credit' | 'promo' | 'forwarded' | 'no_amount' | 'not_transaction';
}

export interface ParseOptions {
  receivedAt: number;
  sender?: string;
  packageName?: string;
}

export const UPI_APP_PACKAGES = [
  'com.phonepe.app',
  'com.google.android.apps.nbu.paisa.user',
  'net.one97.paytm',
  'in.org.npci.upiapp',
];

const MONTHS: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

// [pattern, display name]. Word-boundary matching — 'sc'/'fi' must not hit
// inside ordinary words like 'tiffins'. Existing banks keep their old
// uppercase hint values (tests and card matching depend on them).
const BANK_PATTERNS: Array<[RegExp, string]> = [
  [/\bindian\s+bank\b/i, 'Indian Bank'],
  [/\bindian\s+overseas\b|\biob\b/i, 'Indian Overseas Bank'],
  [/\bbank\s+of\s+baroda\b|\bbob\b/i, 'Bank of Baroda'],
  [/\bbank\s+of\s+india\b|\bboi\b/i, 'Bank of India'],
  [/\bcentral\s+bank\b/i, 'Central Bank'],
  [/\bkarnataka\s+bank\b/i, 'Karnataka Bank'],
  [/\bunion\s+bank\b/i, 'Union Bank'],
  [/\bbandhan\b/i, 'Bandhan Bank'],
  [/\bairtel\s+payments\b/i, 'Airtel Payments Bank'],
  [/\bpaytm\s+payments\b/i, 'Paytm Payments Bank'],
  [/\bpost\s+payments\b|\bippb\b/i, 'IPPB'],
  [/\baxis\b/i, 'AXIS'],
  [/\bsbi\b/i, 'SBI'],
  [/\bhdfc\b/i, 'HDFC'],
  [/\bicici\b/i, 'ICICI'],
  [/\bkotak\b/i, 'KOTAK'],
  [/\bidfc\b/i, 'IDFC'],
  [/\brbl\b/i, 'RBL'],
  [/\bindusind\b/i, 'INDUSIND'],
  [/\byes\s*bank\b/i, 'YES BANK'],
  [/\bfederal\b/i, 'FEDERAL'],
  [/\bau\s*bank\b/i, 'AU BANK'],
  [/\bpnb\b/i, 'PNB'],
  [/\bcanara\b/i, 'CANARA'],
  [/\bunion\b/i, 'UNION'],
  [/\buco\b/i, 'UCO'],
  [/\bidbi\b/i, 'IDBI'],
  [/\bdbs\b/i, 'DBS'],
  [/\bfino\b/i, 'FINO'],
  [/\bhsbc\b/i, 'HSBC'],
  [/\bciti\b/i, 'CITI'],
  [/\bamex\b/i, 'AMEX'],
  [/\bstandard\s+chartered\b|\bsc\b/i, 'SC'],
  [/\bonecard\b/i, 'ONECARD'],
  [/\bslice\b/i, 'SLICE'],
  [/\bjupiter\b/i, 'JUPITER'],
  [/\bfi\b/i, 'FI'],
];

const AMOUNT_RE = /(rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/gi;
const AMOUNT_BLOCK_RE = /(avl|available|bal|balance|limit|lmt|due|min|minimum)/i;

function extractAmount(text: string): number | null {
  AMOUNT_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = AMOUNT_RE.exec(text)) !== null) {
    const start = match.index;
    const before = text.slice(Math.max(0, start - 20), start);
    if (AMOUNT_BLOCK_RE.test(before)) continue;
    const value = parseFloat(match[2].replace(/,/g, ''));
    if (!isNaN(value) && value > 0 && value < 10_000_000) {
      return value;
    }
  }
  // "debited by 200.0" / "debited for 200" — no currency marker
  const bare = /debited\s+(?:by|for)\s*(?:rs\.?|inr|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i.exec(text);
  if (bare) {
    const value = parseFloat(bare[1].replace(/,/g, ''));
    if (!isNaN(value) && value > 0 && value < 10_000_000) return value;
  }
  return null;
}

function extractLastFour(text: string): string | null {
  const ending = /ending\s*(?:with)?\s*(\d{4})/i.exec(text);
  if (ending) return ending[1];

  const cardNo = /card\s*(?:no\.?|number|#)?\s*[:\-]?\s*(?:x+|\*+|•+)?\s*(\d{4})\b/i.exec(text);
  if (cardNo) return cardNo[1];

  // a/c, acct or account followed by a mask and/or a 4–6 digit run → last 4
  const acct = /(?:a\/c|acct|account)\s*(?:no\.?|number|#)?\s*[:\-]?\s*(?:x+|\*+|•+)?\s*(\d{4,6})\b/i.exec(text);
  if (acct) return acct[1].slice(-4);

  const masked = /(?:x+|\*+|•+)\s*(\d{4})\b/i.exec(text);
  if (masked) return masked[1];

  return null;
}

const MERCHANT_STOP_RE = /\s+(?:on|via|avl|avail|bal\b|ref\b|refno|rrn\b|txn\b|trxn\b|utr\b|if\b|not\b|call\b|sms\b|thank|info\b|credited|credit|your\b|bank\b|card\b|towards\b|to\b|by\b|valid\b|upi\b)[\s.:]|\.|\n|,|\(|$/i;

function cutAtStop(fragment: string): string {
  const m = MERCHANT_STOP_RE.exec(fragment);
  const cut = m ? fragment.slice(0, m.index) : fragment;
  return cut.trim().replace(/[.,;:\-]+$/, '').trim();
}

function isDateish(fragment: string): boolean {
  return /^\s*(\d{1,2}[-/\s]|\d{4}-|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(fragment);
}

const MERCHANT_BADLINE_RE =
  /(avl|avail|bal\b|balance|limit|lmt|not you|block|report|call|ref\b|txn\b|trxn\b|utr|upi|transaction id|sms\b|otp|valid|mins|card|bank|spent|debited|credited|inr|rs\.|₹|completed|success|paid to|powered|http|www\.|@\w)/i;

function extractMerchant(text: string): string | null {
  // "Paid to <merchant>" / "to VPA <merchant>" — may span a newline (OCR)
  const paidTo = /(?:paid\s+to|to\s+vpa)\s*[:\-]?\s*\n?\s*([^\n]+)/i.exec(text);
  if (paidTo && !isDateish(paidTo[1])) {
    const merchant = cutAtStop(paidTo[1]);
    if (merchant.length >= 2) return merchant;
  }

  // "from <merchant>" for refunds/credits
  const from = /\bfrom\s+([^\n]+)/i.exec(text);
  const isCreditText = /(refund|reversal|cashback|credited|received)/i.test(text);
  if (isCreditText && from && !isDateish(from[1])) {
    const merchant = cutAtStop(from[1]);
    if (merchant.length >= 2) return merchant;
  }

  // Account debits: "to <name>", "trf to <name>", "to VPA <vpa>", "; <NAME> credited"
  const toRe = /\bto\s+(?:vpa\s+)?([^\n]+)/i.exec(text);
  if (toRe && !isDateish(toRe[1])) {
    const merchant = cutAtStop(toRe[1]);
    if (merchant.length >= 2 && /[a-zA-Z]{2,}/.test(merchant) && !MERCHANT_BADLINE_RE.test(merchant)) return merchant;
  }
  const trfRe = /\btrf\s+to\s+([^\n]+)/i.exec(text);
  if (trfRe && !isDateish(trfRe[1])) {
    const merchant = cutAtStop(trfRe[1]);
    if (merchant.length >= 2 && !MERCHANT_BADLINE_RE.test(merchant)) return merchant;
  }
  const creditedName = /;\s*([A-Za-z][A-Za-z0-9 .&'\-]{1,60}?)\s+credited\b/i.exec(text);
  if (creditedName) {
    const merchant = cutAtStop(creditedName[1]);
    if (merchant.length >= 2 && !MERCHANT_BADLINE_RE.test(merchant)) return merchant;
  }

  // " at <merchant>"
  const atRe = /\s+at\s+/gi;
  let atMatch: RegExpExecArray | null;
  while ((atMatch = atRe.exec(text)) !== null) {
    const fragment = text.slice(atRe.lastIndex);
    if (isDateish(fragment)) continue;
    const merchant = cutAtStop(fragment);
    if (merchant.length >= 2 && !MERCHANT_BADLINE_RE.test(merchant)) return merchant;
  }

  // " on <merchant>" (ICICI style) — skip when followed by a date
  const onRe = /\s+on\s+/gi;
  let onMatch: RegExpExecArray | null;
  while ((onMatch = onRe.exec(text)) !== null) {
    const fragment = text.slice(onRe.lastIndex);
    if (isDateish(fragment)) continue;
    const merchant = cutAtStop(fragment);
    if (merchant.length >= 2 && !MERCHANT_BADLINE_RE.test(merchant)) return merchant;
  }

  // Inline Axis style: "... 14:22:05 IST DMART AVENUE Avl Limit ..."
  const istMatch = /\bIST\s+([^\n]+)/i.exec(text);
  if (istMatch) {
    const merchant = cutAtStop(istMatch[1]);
    if (merchant.length >= 2 && !MERCHANT_BADLINE_RE.test(merchant) && !/\d{4,}/.test(merchant)) {
      return merchant;
    }
  }

  // Multi-line (Axis style): first plausible merchant line after a date-ish line
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  for (let i = 1; i < lines.length; i++) {
    const prevHasDate = /\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}\s+[a-z]{3,9}\s+\d{2,4}|:\d{2}/i.test(lines[i - 1]);
    if (!prevHasDate) continue;
    const line = lines[i];
    if (line.length >= 2 && !MERCHANT_BADLINE_RE.test(line) && !/\d{4,}/.test(line) && /[a-zA-Z]{2,}/.test(line)) {
      return cutAtStop(line);
    }
  }

  return null;
}

function localDateString(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear().toString().padStart(4, '0')}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getDate().toString().padStart(2, '0')}`;
}

function toIsoDate(year: number, month: number, day: number): string | null {
  const y = year < 100 ? 2000 + year : year;
  const d = new Date(Date.UTC(y, month, day));
  if (d.getUTCFullYear() !== y || d.getUTCMonth() !== month || d.getUTCDate() !== day) {
    return null;
  }
  return `${y.toString().padStart(4, '0')}-${(month + 1).toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
}

function extractDate(text: string, receivedAt: number): { iso: string; parsed: boolean } {
  const candidates: string[] = [];

  // DD-MM-YY(YY) or DD/MM/YY(YY)
  const dmy = /(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/g;
  let m: RegExpExecArray | null;
  while ((m = dmy.exec(text)) !== null) {
    const iso = toIsoDate(parseInt(m[3], 10), parseInt(m[2], 10) - 1, parseInt(m[1], 10));
    if (iso) candidates.push(iso);
  }

  // DD-Mon-YY(YY) or "13 Nov 2026" or "01Nov26" (separators optional)
  const dmony = /(\d{1,2})[-\s]?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)[-\s]?(\d{2,4})/gi;
  while ((m = dmony.exec(text)) !== null) {
    const month = MONTHS[m[2].toLowerCase()];
    if (month !== undefined) {
      const iso = toIsoDate(parseInt(m[3], 10), month, parseInt(m[1], 10));
      if (iso) candidates.push(iso);
    }
  }

  // YYYY-MM-DD (optionally followed by :time)
  const iso = /(\d{4})-(\d{2})-(\d{2})/g;
  while ((m = iso.exec(text)) !== null) {
    const parsed = toIsoDate(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
    if (parsed) candidates.push(parsed);
  }

  const fallback = localDateString(receivedAt);
  const maxMs = receivedAt + 24 * 60 * 60 * 1000;
  const minMs = receivedAt - 60 * 24 * 60 * 60 * 1000;

  for (const candidate of candidates) {
    const ms = Date.parse(`${candidate}T00:00:00Z`);
    if (!isNaN(ms) && ms <= maxMs && ms >= minMs) {
      return { iso: candidate, parsed: true };
    }
  }
  return { iso: fallback, parsed: false };
}

function extractBankHint(text: string, sender?: string): string | null {
  const hay = `${sender ?? ''} ${text}`;
  for (const [pattern, display] of BANK_PATTERNS) {
    if (pattern.test(hay)) return display;
  }
  return null;
}

function extractAvailableBalance(text: string): number | null {
  const re = /(?:avl\.?\s*bal(?:ance)?|available\s+bal(?:ance)?(?:\s+is)?|bal(?:ance)?\s+after\s+txn)\s*[:\-]?\s*(?:rs\.?|inr|₹)?\s*([\d,]+(?:\.\d{1,2})?)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const value = parseFloat(m[1].replace(/,/g, ''));
    if (!isNaN(value) && value >= 0 && value < 100_000_000) return value;
  }
  return null;
}

export function normalizeMerchant(merchant: string): string {
  return merchant
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\b(pvt|ltd|llp|inc|india|private|limited|co)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const CATEGORY_KEYWORDS: Array<[string[], string]> = [
  [['dmart', 'bigbasket', 'blinkit', 'zepto', 'grofers', 'instamart', 'kirana', 'grocery', 'reliance fresh', 'more supermarket', 'provision', 'general store', 'supermarket', 'mart'], 'groceries'],
  [['bpcl', 'hpcl', 'iocl', 'indian oil', 'indianoil', 'shell', 'fuel', 'petrol', 'diesel', 'essar', 'petrol bunk', 'fuel station'], 'fuel'],
  [['swiggy', 'zomato', 'restaurant', 'cafe', 'dominos', 'pizza', 'kfc', 'mcdonald', 'burger', 'eatery', 'dhaba', 'bakery', 'tiffin', 'tiffins', 'mess', 'canteen', 'tea', 'chai', 'juice', 'sweets', 'biryani'], 'food-dining'],
  [['amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'nykaa', 'tatacliq', 'croma', 'reliance digital'], 'shopping'],
  [['airtel', 'jio', 'vodafone', 'vi ', 'electricity', 'bescom', 'broadband', 'act fibernet', 'tataplay', 'dish', 'recharge', 'postpaid', 'wifi'], 'bills-utilities'],
  [['apollo', 'pharmacy', 'medplus', 'hospital', 'clinic', 'diagnostic', 'pharma', 'medical', 'medicals', 'netmeds', '1mg'], 'medical'],
  [['uber', 'ola', 'rapido', 'irctc', 'metro', 'namma yatri', 'redbus', 'parking', 'toll', 'fastag'], 'transport'],
  [['makemytrip', 'indigo', 'air india', 'airindia', 'hotel', 'oyo', 'goibibo', 'yatra', 'vistara', 'spicejet', 'akasa', 'flight', 'resort'], 'travel'],
  [['payment', 'billdesk', 'cred ', 'card payment', 'autopay'], 'credit-card-payment'],
];

export function suggestCategory(
  merchant: string | null,
  history: Array<{ merchantNorm: string; categoryId: string }>
): string {
  if (!merchant) return 'other';
  const norm = normalizeMerchant(merchant);
  if (!norm) return 'other';

  const match = history.find((h) => h.merchantNorm === norm);
  if (match) return match.categoryId;

  const matchesKeyword = (keyword: string): boolean => {
    const k = keyword.trim();
    if (!k) return false;
    if (k.length <= 5) {
      // Short keywords must match as whole words ('tea' ≠ 'steak', 'vi' ≠ 'services')
      return new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(norm);
    }
    return norm.includes(k);
  };

  for (const [keywords, categoryId] of CATEGORY_KEYWORDS) {
    if (keywords.some(matchesKeyword)) {
      return categoryId;
    }
  }
  return 'other';
}

const OTP_RE = /(otp|one[\s-]?time\s+password|verification code)/i;
// Marketing/promos that mention money but aren't transactions. Real bank
// debit/credit SMS never use these phrasings.
const PROMO_RE = /(flat\s+\d+%|%\s+off|discount|cashback\s+(offer|deal)|get\s+(rs\.?|inr|₹)|win\s+(up\s+to\s+)?(rs\.?|inr|₹)|claim\s+(now|your|rs\.?|inr|₹)|free\s+(delivery|charge|coupon)|refer\s+(&|and)|invite\s+(your|friends)|sale\s+(ends|live|now)|lucky\s+(draw|winner)|congratulations|exchange\s+offer|avail\s+offer|offer\s+(ends|today|only)|limited\s+(period|time)|coupon|promo\s*code|hurry|no\s+cost\s+emi|zero\s+cost\s+emi|win\s+rewards?|earn\s+rewards?|reward\s+points?|scratch\s+card)/i;
// Forwarded e-mail/SMS headers — a forwarded transaction message is usually
// someone else's or stale; surface nothing rather than misfire.
const FORWARDED_RE = /^\s*(fwd?|forwarded|begin\s+forwarded)|-{5,}\s*forwarded/i;
// Verbs that only appear in real transaction messages — lets promo footers in
// genuine bank SMS survive while pure marketing gets dropped.
const STRONG_TXN_RE = /(debited|credited|withdrawn|spent|charged|sent\s+rs|payment\s+(of|received)|avl\.?\s*(bal|limit)|available\s+(bal|limit))/i;
const STATEMENT_RE = /(statement.*(generat|due)|amt\s+due|amount\s+due|minimum\s+due|min\s+due|payable\s+by|payment\s+due)/i;
const DECLINED_RE = /(declined|failed|failure|unsuccessful|reversed\s+decline)/i;
const CREDIT_RE = /(payment.{0,30}received|received.{0,30}(payment|towards)|refund|reversal|cashback|credited)/i;
const DEBIT_VERB_RE = /(spent|debited|charged|withdrawn|purchase|used|paid|sent)/i;
const ACCOUNT_RE = /(a\/c\b|acct\b|account\b|savings|current\s+ac|debit\s+card|atm\s+card)/i;
const CARD_RE = /card/i;
const NON_CREDIT_CARD_RE = /(debit|atm)\s+card/gi;
const SPEND_RE = /(spent|debited|charged|purchase|txn|transaction|used|paid|payment)/i;
const ACCOUNT_DEBIT_RE = /\b(sent|debited|paid|payment\s+of|withdrawn|withdrawal|transferred|purchase|spent|wdl)\b/i;
const ACCOUNT_CREDIT_RE = /\b(credited|received|deposited|refund|cashback)\b/i;
const WITHDRAWAL_RE = /(withdrawn|withdrawal|atm\s*wdl|cash\s*wdl|\bwdl\b|atm\s+cash|cash\s+at\s+atm)/i;

function hasCreditCard(text: string): boolean {
  // 'card' present but not only 'debit card'/'ATM card'
  const stripped = text.replace(NON_CREDIT_CARD_RE, '');
  return CARD_RE.test(stripped);
}

export function redactSensitive(text: string): string {
  return text.replace(/\d{13,}/g, '[redacted]');
}

export function parseMessage(text: string, opts: ParseOptions): ParsedTxn | null {
  if (!text || !text.trim()) return null;

  const base: ParsedTxn = {
    kind: 'ignore',
    amount: null,
    currency: 'INR',
    merchant: null,
    cardLastFour: null,
    bankHint: extractBankHint(text, opts.sender),
    date: localDateString(opts.receivedAt),
    availableBalance: null,
    confidence: 0,
  };

  if (OTP_RE.test(text)) return { ...base, ignoreReason: 'otp' };
  if (FORWARDED_RE.test(text)) return { ...base, ignoreReason: 'forwarded' };
  if (STATEMENT_RE.test(text)) return { ...base, ignoreReason: 'statement' };
  if (DECLINED_RE.test(text)) return { ...base, ignoreReason: 'declined' };
  if (PROMO_RE.test(text) && !STRONG_TXN_RE.test(text)) return { ...base, ignoreReason: 'promo' };

  const amount = extractAmount(text);
  const lastFour = extractLastFour(text);
  const merchant = extractMerchant(text);
  const { iso, parsed } = extractDate(text, opts.receivedAt);
  const availableBalance = extractAvailableBalance(text);

  base.amount = amount;
  base.merchant = merchant;
  base.cardLastFour = lastFour;
  base.date = iso;
  base.availableBalance = availableBalance;

  const cardMsg = hasCreditCard(text);
  const accountish =
    (ACCOUNT_RE.test(text) && !cardMsg) ||
    (!!opts.packageName && UPI_APP_PACKAGES.includes(opts.packageName)) ||
    (/\bUPI\b/i.test(text) && !cardMsg);

  if (accountish && !cardMsg) {
    if (ACCOUNT_DEBIT_RE.test(text)) {
      base.kind = WITHDRAWAL_RE.test(text) ? 'account_withdrawal' : 'account_spend';
      if (base.kind === 'account_withdrawal' && (!base.merchant || /^atm$/i.test(base.merchant))) {
        base.merchant = 'ATM withdrawal';
      }
    } else if (ACCOUNT_CREDIT_RE.test(text)) {
      return { ...base, ignoreReason: 'account_credit' };
    } else {
      return { ...base, ignoreReason: 'not_transaction' };
    }
  } else if (CREDIT_RE.test(text) && !DEBIT_VERB_RE.test(text)) {
    base.kind = 'card_credit';
  } else if (ACCOUNT_RE.test(text) && !cardMsg) {
    return { ...base, ignoreReason: 'not_transaction' };
  } else if (SPEND_RE.test(text)) {
    base.kind = 'card_spend';
  } else {
    return { ...base, ignoreReason: 'not_transaction' };
  }

  if (amount === null) {
    return { ...base, kind: 'ignore', ignoreReason: 'no_amount' };
  }

  let confidence = 0.4;
  confidence += 0.2; // amount
  if (lastFour) confidence += 0.15;
  if (merchant) confidence += 0.15;
  if (parsed) confidence += 0.1;
  if (cardMsg) confidence += 0.05;
  base.confidence = Math.min(1, confidence);

  return base;
}
