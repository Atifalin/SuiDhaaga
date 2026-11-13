import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { parseMessage, normalizeMerchant, suggestCategory, redactSensitive } from '../parser';

const RECEIVED_AT = Date.parse('2026-11-13T20:00:00Z');
const opts = { receivedAt: RECEIVED_AT };

describe('parseMessage fixtures', () => {
  it('Axis multiline spent', () => {
    const r = parseMessage(
      'Spent INR 2,450.00\nAxis Bank Card no. XX1234\n13-11-26 14:22:05 IST\nDMART AVENUE\nAvl Limit: INR 1,23,456.78\nNot you? SMS BLOCK 1234 to 919951860002',
      opts
    );
    expect(r?.kind).toBe('card_spend');
    expect(r?.amount).toBe(2450);
    expect(r?.cardLastFour).toBe('1234');
    expect(r?.merchant).toContain('DMART');
    expect(r?.date).toBe('2026-11-13');
    expect(r?.bankHint).toBe('AXIS');
  });

  it('Axis one-line spent', () => {
    const r = parseMessage(
      'INR 499.00 spent using Axis Bank Card XX1234 on 13-Nov-26 at AMAZON. Avl Lmt: INR 50,000.00',
      opts
    );
    expect(r?.kind).toBe('card_spend');
    expect(r?.amount).toBe(499);
    expect(r?.cardLastFour).toBe('1234');
    expect(r?.merchant).toContain('AMAZON');
    expect(r?.date).toBe('2026-11-13');
  });

  it('SBI card at merchant', () => {
    const r = parseMessage(
      'Rs.1,250.00 spent on your SBI Credit Card ending 5678 at BPCL FUEL on 13/11/26. Trxn. not done by you? Report at https://sbicard.com/Dispute',
      opts
    );
    expect(r?.kind).toBe('card_spend');
    expect(r?.amount).toBe(1250);
    expect(r?.cardLastFour).toBe('5678');
    expect(r?.merchant).toContain('BPCL');
    expect(r?.date).toBe('2026-11-13');
    expect(r?.bankHint).toBe('SBI');
  });

  it('SBI UPI ref', () => {
    const r = parseMessage(
      'Rs.350.00 spent on your SBI Credit Card ending with 5678 at SWIGGY on 13-11-26 via UPI (Ref No. 123456789012). If not done by you, report at https://sbicard.com/Dispute',
      opts
    );
    expect(r?.kind).toBe('card_spend');
    expect(r?.amount).toBe(350);
    expect(r?.cardLastFour).toBe('5678');
    expect(r?.merchant).toContain('SWIGGY');
  });

  it('HDFC card', () => {
    const r = parseMessage(
      'Spent Rs.1,999 On HDFC Bank Card 9012 At FLIPKART On 2026-11-13:10:22:11 Bal Rs.45,000.00 Not You? Call 18002586161/SMS BLOCK DC 9012 to 7308080808',
      opts
    );
    expect(r?.kind).toBe('card_spend');
    expect(r?.amount).toBe(1999);
    expect(r?.cardLastFour).toBe('9012');
    expect(r?.merchant).toContain('FLIPKART');
    expect(r?.date).toBe('2026-11-13');
    expect(r?.bankHint).toBe('HDFC');
  });

  it('ICICI on-merchant', () => {
    const r = parseMessage(
      'INR 749.00 spent using ICICI Bank Card XX3456 on 13-Nov-26 on ZOMATO. Avl Limit: INR 1,20,000.00. If not you, call 1800 2662/SMS BLOCK 3456 to 9215676766',
      opts
    );
    expect(r?.kind).toBe('card_spend');
    expect(r?.amount).toBe(749);
    expect(r?.cardLastFour).toBe('3456');
    expect(r?.merchant).toContain('ZOMATO');
    expect(r?.date).toBe('2026-11-13');
    expect(r?.bankHint).toBe('ICICI');
  });

  it('GPay UPI screenshot OCR', () => {
    const r = parseMessage(
      'Paid to\nDMart Avenue\n₹2,450\nCompleted\n13 Nov 2026, 2:22 pm\nAxis Bank Credit Card ••1234\nUPI transaction ID\n123456789012',
      opts
    );
    expect(r?.kind).toBe('card_spend');
    expect(r?.amount).toBe(2450);
    expect(r?.cardLastFour).toBe('1234');
    expect(r?.merchant).toContain('DMart');
    expect(r?.date).toBe('2026-11-13');
  });

  it('SBI card payment received', () => {
    const r = parseMessage(
      'Payment of Rs 15,000.00 received towards your SBI Credit Card ending 5678 on 12/11/26. Thank you.',
      opts
    );
    expect(r?.kind).toBe('card_credit');
    expect(r?.amount).toBe(15000);
    expect(r?.cardLastFour).toBe('5678');
    expect(r?.date).toBe('2026-11-12');
  });

  it('Amazon refund', () => {
    const r = parseMessage(
      'Refund of INR 299.00 from AMAZON credited to your Axis Bank Credit Card XX1234 on 12-11-26',
      opts
    );
    expect(r?.kind).toBe('card_credit');
    expect(r?.amount).toBe(299);
    expect(r?.cardLastFour).toBe('1234');
    expect(r?.merchant).toContain('AMAZON');
    expect(r?.date).toBe('2026-11-12');
  });

  it('OTP ignored', () => {
    const r = parseMessage(
      'OTP is 482913 for txn of INR 2,450.00 at DMART on your Axis Bank Card XX1234. Valid for 5 mins. Do not share.',
      opts
    );
    expect(r?.kind).toBe('ignore');
  });

  it('Statement reminder ignored', () => {
    const r = parseMessage(
      'Your SBI Card statement for card ending 5678 is generated. Total Amt Due Rs.12,345.00, Min Amt Due Rs.620.00, payable by 03/12/26.',
      opts
    );
    expect(r?.kind).toBe('ignore');
  });

  it('Bank account UPI debit is account_spend', () => {
    const r = parseMessage(
      'Rs.200.00 debited from A/c XX7890 on 13-11-26 to VPA abc@okaxis (UPI Ref 1234). -SBI',
      opts
    );
    expect(r?.kind).toBe('account_spend');
    expect(r?.amount).toBe(200);
    expect(r?.cardLastFour).toBe('7890');
  });
});

describe('parseMessage edge cases', () => {
  const OLD_TZ = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = 'UTC';
  });
  afterAll(() => {
    process.env.TZ = OLD_TZ;
  });

  it('falls back to receivedAt when date is unparseable', () => {
    const r = parseMessage(
      'INR 999.00 spent using Axis Bank Card XX1234 at AMAZON. Avl Lmt INR 10,000',
      opts
    );
    expect(r?.kind).toBe('card_spend');
    expect(r?.date).toBe('2026-11-13');
  });

  it('falls back to receivedAt when date is far in future', () => {
    const r = parseMessage(
      'INR 999.00 spent using Axis Bank Card XX1234 on 13-Nov-30 at AMAZON.',
      opts
    );
    expect(r?.date).toBe('2026-11-13');
  });
});

describe('account / UPI messages', () => {
  it('real Indian Bank PhonePe SMS', () => {
    const r = parseMessage(
      'Sent Rs.200.00 from A/c *7290 on 01-11-26 to Yallana Gowd k tiffins.RRN 948425152649.Avl Bal Rs.13910.62.Not you?SMS BLOCK to 9289592895-Indian Bank',
      opts
    );
    expect(r?.kind).toBe('account_spend');
    expect(r?.amount).toBe(200);
    expect(r?.cardLastFour).toBe('7290');
    expect(r?.merchant).toBe('Yallana Gowd k tiffins');
    expect(r?.date).toBe('2026-11-01');
    expect(r?.availableBalance).toBe(13910.62);
    expect(r?.bankHint).toBe('Indian Bank');
    expect(r?.bankHint).not.toBe('FI');
    expect(suggestCategory(r!.merchant, [])).toBe('food-dining');
  });

  it('synthetic SBI UPI debit, bare amount + compact date', () => {
    const r = parseMessage(
      'Dear UPI user A/C X7290 debited by 200.0 on date 01Nov26 trf to YALLANA GOWD Refno 630512345678 If not u? call-1800111109 for dispute. -SBI',
      opts
    );
    expect(r?.kind).toBe('account_spend');
    expect(r?.amount).toBe(200);
    expect(r?.cardLastFour).toBe('7290');
    expect(r?.merchant).toBe('YALLANA GOWD');
    expect(r?.date).toBe('2026-11-01');
  });

  it('synthetic HDFC account debit, multiline', () => {
    const r = parseMessage(
      'Sent Rs.450.00\nFrom HDFC Bank A/C *7290\nTo MEDPLUS PHARMACY\nOn 01/11/26\nRef 630512345678\nNot You? Call 18002586161/SMS BLOCK UPI to 7308080808',
      opts
    );
    expect(r?.kind).toBe('account_spend');
    expect(r?.amount).toBe(450);
    expect(r?.cardLastFour).toBe('7290');
    expect(r?.merchant).toBe('MEDPLUS PHARMACY');
    expect(r?.bankHint).toBe('HDFC');
  });

  it('synthetic ICICI account debit with "; NAME credited" merchant', () => {
    const r = parseMessage(
      'ICICI Bank Acct XX290 debited for Rs 200.00 on 01-Nov-26; YALLANA GOWD credited. UPI:630512345678. Call 18002662 for dispute.',
      opts
    );
    expect(r?.kind).toBe('account_spend');
    expect(r?.amount).toBe(200);
    expect(r?.cardLastFour).toBeNull();
    expect(r?.merchant).toBe('YALLANA GOWD');
    expect(r?.bankHint).toBe('ICICI');
  });

  it('synthetic ATM withdrawal', () => {
    const r = parseMessage(
      'Rs.5000.00 withdrawn from A/c *7290 at ATM on 01-11-26. Avl Bal Rs.8910.62 -Indian Bank',
      opts
    );
    expect(r?.kind).toBe('account_withdrawal');
    expect(r?.amount).toBe(5000);
    expect(r?.cardLastFour).toBe('7290');
    expect(r?.merchant).toBe('ATM withdrawal');
    expect(r?.availableBalance).toBe(8910.62);
  });

  it('account credit is ignored with reason account_credit', () => {
    const r = parseMessage(
      'A/c *7290 credited with Rs.1500.00 on 01-11-26 from RAVI. Avl Bal Rs.15410.62 -Indian Bank',
      opts
    );
    expect(r?.kind).toBe('ignore');
    expect(r?.ignoreReason).toBe('account_credit');
  });

  it('PhonePe paid notification parses via package name', () => {
    const r = parseMessage('Paid ₹200 to Yallana Gowd k tiffins', {
      ...opts,
      packageName: 'com.phonepe.app',
    });
    expect(r?.kind).toBe('account_spend');
    expect(r?.amount).toBe(200);
    expect(r?.cardLastFour).toBeNull();
    expect(r?.merchant).toBe('Yallana Gowd k tiffins');
  });

  it('PhonePe promo notification is ignored', () => {
    const r = parseMessage('Get ₹100 cashback on your next recharge', {
      ...opts,
      packageName: 'com.phonepe.app',
    });
    expect(r?.kind).toBe('ignore');
  });

  it('promo SMS with an amount is ignored', () => {
    const r = parseMessage(
      'Flat 20% OFF! Use Axis Bank Card XX1234 and get Rs.500 cashback on your first transaction. Hurry, offer ends today!',
      opts
    );
    expect(r?.kind).toBe('ignore');
    expect(r?.ignoreReason).toBe('promo');
  });

  it('real card SMS with a marketing footer still parses', () => {
    const r = parseMessage(
      'Rs.1,250.00 spent on your SBI Credit Card ending 5678 at BPCL FUEL on 13/11/26. Avl Limit Rs.45,000. Also get 5% cashback on utility bills, offer ends soon.',
      opts
    );
    expect(r?.kind).toBe('card_spend');
    expect(r?.amount).toBe(1250);
    expect(r?.cardLastFour).toBe('5678');
  });

  it('forwarded transaction message is ignored', () => {
    const r = parseMessage(
      'Fwd: Sent Rs.200.00 from A/c *7290 on 01-11-26 to Yallana Gowd k tiffins.RRN 948425152649.Avl Bal Rs.13910.62 -Indian Bank',
      opts
    );
    expect(r?.kind).toBe('ignore');
    expect(r?.ignoreReason).toBe('forwarded');
  });

  it('card SMS with Avl Limit still parses as card_spend', () => {
    const r = parseMessage(
      'INR 749.00 spent using ICICI Bank Card XX3456 on 13-Nov-26 on ZOMATO. Avl Limit: INR 1,20,000.00.',
      opts
    );
    expect(r?.kind).toBe('card_spend');
    expect(r?.amount).toBe(749);
    expect(r?.merchant).toContain('ZOMATO');
  });
});

describe('redactSensitive', () => {
  it('redacts 13+ digit runs only', () => {
    // 12-digit RRN/UTR references survive; card numbers (15–16) are redacted
    expect(redactSensitive('UPI Ref No. 123456789012 done on XX1234')).toBe(
      'UPI Ref No. 123456789012 done on XX1234'
    );
    expect(redactSensitive('card 1234567890123 ref 998877')).toBe('card [redacted] ref 998877');
    expect(redactSensitive('a/c 12345678901234 ref 998877')).toBe('a/c [redacted] ref 998877');
  });
});

describe('normalizeMerchant + suggestCategory', () => {
  it('normalizes punctuation and suffixes', () => {
    expect(normalizeMerchant('DMART AVENUE PVT. LTD.')).toBe('dmart avenue');
  });

  it('prefers history match', () => {
    const history = [{ merchantNorm: 'dmart avenue', categoryId: 'groceries' }];
    expect(suggestCategory('DMART AVENUE', history)).toBe('groceries');
  });

  it('keyword-maps known merchants', () => {
    expect(suggestCategory('BPCL FUEL', [])).toBe('fuel');
    expect(suggestCategory('SWIGGY', [])).toBe('food-dining');
    expect(suggestCategory('AMAZON', [])).toBe('shopping');
    expect(suggestCategory('UNKNOWN XYZ', [])).toBe('other');
    expect(suggestCategory(null, [])).toBe('other');
  });

  it('short keywords match as whole words only', () => {
    expect(suggestCategory('Yallana Gowd k tiffins', [])).toBe('food-dining');
    expect(suggestCategory('Sri Sai Tea Stall', [])).toBe('food-dining');
    expect(suggestCategory('Smart Services', [])).toBe('other');
    expect(suggestCategory('Chola Message Centre', [])).toBe('other');
    expect(suggestCategory('Vishal Mega Mart', [])).toBe('groceries');
    expect(suggestCategory('DMART AVENUE', [])).toBe('groceries');
    expect(suggestCategory('OLA', [])).toBe('transport');
    expect(suggestCategory('Vi postpaid', [])).toBe('bills-utilities');
  });
});

it('parses single-line Axis SMS with IST-timestamp merchant', () => {
  const r = parseMessage(
    'Spent INR 2,450.00 Axis Bank Card no. XX8749 13-11-26 14:22:05 IST DMART AVENUE Avl Limit: INR 1,23,456.78',
    { receivedAt: Date.UTC(2026, 10, 13, 15, 0), sender: 'AX-AXISBK' }
  );
  expect(r).not.toBeNull();
  expect(r!.kind).toBe('card_spend');
  expect(r!.amount).toBe(2450);
  expect(r!.cardLastFour).toBe('8749');
  expect(r!.merchant).toContain('DMART');
});

describe('local-date handling under TZ=Asia/Kolkata', () => {
  const OLD_TZ = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = 'Asia/Kolkata';
  });
  afterAll(() => {
    process.env.TZ = OLD_TZ;
  });

  it('fixture 1 keeps the SMS calendar date', () => {
    const r = parseMessage(
      'Spent INR 2,450.00\nAxis Bank Card no. XX1234\n13-11-26 14:22:05 IST\nDMART AVENUE\nAvl Limit: INR 1,23,456.78\nNot you? SMS BLOCK 1234 to 919951860002',
      { receivedAt: RECEIVED_AT }
    );
    expect(r?.date).toBe('2026-11-13');
  });

  it('fixture 7 keeps the receipt calendar date', () => {
    const r = parseMessage(
      'Paid to\nDMart Avenue\n₹2,450\nCompleted\n13 Nov 2026, 2:22 pm\nAxis Bank Credit Card ••1234\nUPI transaction ID\n123456789012',
      { receivedAt: RECEIVED_AT }
    );
    expect(r?.date).toBe('2026-11-13');
  });

  it('undated messages fall back to the local calendar day, not UTC', () => {
    // 2026-11-13T19:30:00Z == 2026-11-14 01:00 IST — local day is the 14th
    const r = parseMessage(
      'Rs.500.00 spent on your SBI Credit Card ending 5678 at LOCALSTORE. Trxn. not done by you? Report at https://sbicard.com/Dispute',
      { receivedAt: Date.parse('2026-11-13T19:30:00Z') }
    );
    expect(r?.date).toBe('2026-11-14');
  });
});
