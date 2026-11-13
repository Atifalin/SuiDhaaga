import { PermissionsAndroid, Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as SuiCapture from '@/modules/sui-capture';
import type { RawMessage } from '@/modules/sui-capture';
import { getDatabase } from '@/src/database/database';
import {
  insertCapture,
  updateCapture,
  findDuplicateTransaction,
  findDuplicateCapture,
  findAccountDuplicateCapture,
} from '@/src/database/queries/captures';
import { findDuplicateCaptureById, smsCaptureExists } from '@/src/database/queries/captures';
import { getAllCards } from '@/src/database/queries/cards';
import { getAllAccounts, findDuplicateAccountEntry } from '@/src/database/queries/accounts';
import { getAllTransactionsNonDeleted } from '@/src/database/queries/transactions';
import { getAccountEntries } from '@/src/database/queries/accounts';
import { getSetting, setSetting } from '@/src/database/queries/settings';
import { parseMessage, normalizeMerchant, suggestCategory, redactSensitive } from './parser';
import { logActivity } from '@/src/services/activityLog';
import { Card, Capture, Account } from '@/src/types';

// Push the DB capture settings into the native SharedPreferences so the
// receiver/listener gate correctly even when the app process was dead.
export const syncNativeFlags = async (): Promise<void> => {
  try {
    const db = await getDatabase();
    const sms = (await getSetting(db, 'captureSmsEnabled')) === 'true';
    const notif = (await getSetting(db, 'captureNotificationsEnabled')) === 'true';
    const notify = (await getSetting(db, 'captureNotify')) !== 'false';
    SuiCapture.setSourceEnabled('sms', sms);
    SuiCapture.setSourceEnabled('notification', notif);
    SuiCapture.setNotifyEnabled(notify);
  } catch {
    // ignore
  }
};

export interface IngestInput extends RawMessage {
  sourceOverride?: Capture['source'];
  receiptUri?: string;
  parseEngine?: Capture['parseEngine'];
}

const matchCard = (lastFour: string | null, bankHint: string | null, cards: Card[]): string | undefined => {
  if (!lastFour) return undefined;
  const candidates = cards.filter((c) => c.lastFourDigits === lastFour);
  if (candidates.length === 0) return undefined;
  if (candidates.length === 1) return candidates[0].id;
  if (bankHint) {
    const byBank = candidates.find((c) =>
      c.bankName.toLowerCase().includes(bankHint.toLowerCase())
    );
    if (byBank) return byBank.id;
  }
  return candidates[0].id;
};

const matchAccount = (
  lastFour: string | null,
  bankHint: string | null,
  accounts: Account[]
): string | undefined => {
  const banks = accounts.filter((a) => a.type === 'bank');
  if (lastFour) {
    const candidates = banks.filter((a) => a.lastFour === lastFour);
    if (candidates.length === 1) return candidates[0].id;
    if (candidates.length > 1) {
      const byBank = bankHint
        ? candidates.find((a) => (a.bankName || '').toLowerCase().includes(bankHint.toLowerCase()))
        : undefined;
      return (byBank || candidates[0]).id;
    }
    return undefined;
  }
  if (banks.length === 1) return banks[0].id;
  return undefined;
};

const IGNORE_REASON_TEXT: Record<string, string> = {
  otp: 'One-time password message',
  statement: 'Statement or due-date reminder',
  declined: 'Declined or failed transaction',
  account_credit: 'Money received into the account (not a spend)',
  promo: 'Offer or promotional message, not a transaction',
  forwarded: 'Forwarded message',
  no_amount: 'No usable amount found',
  not_transaction: 'Not a transaction',
};

export const ingestRaw = async (
  messages: IngestInput[],
  opts: { bulkScan?: boolean } = {}
): Promise<number> => {
  if (messages.length === 0) return 0;

  const db = await getDatabase();
  const smsEnabled = (await getSetting(db, 'captureSmsEnabled')) === 'true';
  const notifEnabled = (await getSetting(db, 'captureNotificationsEnabled')) === 'true';
  const cards = await getAllCards(db);
  const accounts = await getAllAccounts(db);
  const transactions = await getAllTransactionsNonDeleted(db);
  const accountEntries = await getAccountEntries(db);
  const history = [
    ...transactions.map((t) => ({ merchantNorm: normalizeMerchant(t.particular), categoryId: t.categoryId })),
    ...accountEntries.map((e) => ({ merchantNorm: normalizeMerchant(e.particular), categoryId: e.categoryId || 'other' })),
  ];

  let inserted = 0;
  let scanned = 0;
  let alreadySeen = 0;

  for (const msg of messages) {
    try {
      const rawSource = msg.sourceOverride || msg.source || 'notification';
      if ((rawSource === 'sms' && !smsEnabled) || (rawSource === 'notification' && !notifEnabled)) {
        continue;
      }
      scanned += 1;

      const parsed = parseMessage(msg.body, {
        receivedAt: msg.timestamp || Date.now(),
        sender: msg.sender,
        packageName: msg.packageName,
      });
      if (!parsed) continue;

      const source = msg.sourceOverride || msg.source || 'notification';
      const rawText = redactSensitive(msg.body).slice(0, 2000);
      // SMS dedupe hash excludes the timestamp — the catch-up inbox scan must not
      // re-add what the receiver already queued. Other sources keep it.
      const hashBase =
        source === 'sms'
          ? `sms|${msg.sender || ''}|${msg.body}`
          : `${source}|${msg.sender || ''}|${msg.body}|${msg.timestamp}`;
      const rawHash = await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        hashBase
      );

      const ignored = parsed.kind === 'ignore' || parsed.amount === null;
      if (ignored) {
        // Store ignored one-by-one messages (receiver queue) so the log can show
        // the original; bulk inbox scans only get a summary event.
        if (!opts.bulkScan && parsed.amount !== null && parsed.ignoreReason !== 'otp') {
          // Manual/catch-up inbox scans must not re-add an SMS we already stored
      // under a different (old timestamp-based) hash.
      if (source === 'sms' && (await smsCaptureExists(db, msg.sender, rawText))) {
        alreadySeen += 1;
        continue;
      }

      const saved = await insertCapture(db, {
            source,
            sourceApp: msg.packageName,
            sender: msg.sender,
            rawText: rawText.slice(0, 300),
            rawHash,
            direction: 'debit',
            kind: 'card_spend',
            amount: parsed.amount,
            currency: parsed.currency,
            merchant: parsed.merchant || undefined,
            cardLastFour: parsed.cardLastFour || undefined,
            bankHint: parsed.bankHint || undefined,
            txnDate: parsed.date,
            confidence: 0,
            parseEngine: msg.parseEngine || 'rules',
            status: 'ignored',
            receivedAt: new Date(msg.timestamp || Date.now()).toISOString(),
          });
          if (saved) {
            void logActivity({
              event: 'message_ignored',
              title: `Ignored a ${source === 'sms' ? 'text message' : 'notification'} — ${IGNORE_REASON_TEXT[parsed.ignoreReason || 'not_transaction']}`,
              amount: parsed.amount ?? undefined,
              captureId: saved.id,
              data: { reason: parsed.ignoreReason || 'not_transaction', sender: msg.sender, source },
            });
          }
        }
        continue;
      }

      const amount = parsed.amount as number; // null cases continue above
      const isAccount = parsed.kind === 'account_spend' || parsed.kind === 'account_withdrawal';
      const kind: Capture['kind'] =
        parsed.kind === 'card_credit'
          ? 'card_credit'
          : parsed.kind === 'account_withdrawal'
            ? 'withdrawal'
            : parsed.kind === 'account_spend'
              ? 'account_spend'
              : 'card_spend';

      const matchedCardId = isAccount ? undefined : matchCard(parsed.cardLastFour, parsed.bankHint, cards);
      const matchedAccountId = isAccount ? matchAccount(parsed.cardLastFour, parsed.bankHint, accounts) : undefined;

      const suggestedCategoryId =
        kind === 'withdrawal'
          ? undefined
          : parsed.kind === 'card_credit' && /(payment|received|towards)/i.test(msg.body)
            ? 'credit-card-payment'
            : suggestCategory(parsed.merchant, history);

      let duplicateOf: string | undefined;
      let confidence = parsed.confidence;

      if (isAccount) {
        const dupEntry = await findDuplicateAccountEntry(db, amount, matchedAccountId, parsed.date);
        if (dupEntry) {
          duplicateOf = dupEntry;
          confidence = Math.min(confidence, 0.4);
        } else {
          const dupCap = await findAccountDuplicateCapture(db, amount, parsed.cardLastFour ?? undefined, parsed.date);
          if (dupCap && dupCap.source !== source) {
            const newHasMore = (!!parsed.cardLastFour && !dupCap.cardLastFour) || (parsed.availableBalance != null && !dupCap.hasBalance);
            if (dupCap.status === 'pending' && newHasMore) {
              await updateCapture(db, dupCap.id, { status: 'dismissed' });
              void logActivity({
                event: 'capture_merged',
                title: `Merged two captures of the same ₹${amount} payment (kept the ${source} one)`,
                amount,
                captureId: dupCap.id,
                data: { dismissed: dupCap.id, keptSource: source },
              });
            } else {
              void logActivity({
                event: 'duplicate_skipped',
                title: `Skipped a duplicate ₹${amount} ${source === 'sms' ? 'SMS' : 'notification'} — already captured`,
                amount,
                captureId: dupCap.id,
                data: { existing: dupCap.id },
              });
              continue;
            }
          } else if (dupCap) {
            duplicateOf = dupCap.id;
            confidence = Math.min(confidence, 0.4);
          }
        }
      } else {
        const dupTx = await findDuplicateTransaction(db, amount, matchedCardId, parsed.date);
        if (dupTx) {
          duplicateOf = dupTx;
          confidence = Math.min(confidence, 0.4);
        } else {
          const dupCap = await findDuplicateCapture(db, amount, parsed.cardLastFour ?? undefined, parsed.date);
          if (dupCap) {
            const existing = await findDuplicateCaptureById(db, dupCap);
            if (existing && existing.source !== source) {
              void logActivity({
                event: 'duplicate_skipped',
                title: `Skipped a duplicate ₹${amount} ${source === 'sms' ? 'SMS' : 'notification'} — already captured`,
                amount,
                data: { existing: dupCap },
              });
              continue;
            }
            duplicateOf = dupCap;
            confidence = Math.min(confidence, 0.4);
          }
        }
      }

      // Manual/catch-up inbox scans must not re-add an SMS we already stored
      // under a different (old timestamp-based) hash.
      if (source === 'sms' && (await smsCaptureExists(db, msg.sender, rawText))) {
        alreadySeen += 1;
        continue;
      }

      const saved = await insertCapture(db, {
        source,
        sourceApp: msg.packageName,
        sender: msg.sender,
        rawText,
        rawHash,
        direction: parsed.kind === 'card_credit' ? 'credit' : 'debit',
        kind,
        amount,
        currency: parsed.currency,
        merchant: parsed.merchant || undefined,
        cardLastFour: parsed.cardLastFour || undefined,
        bankHint: parsed.bankHint || undefined,
        txnDate: parsed.date,
        matchedCardId,
        matchedAccountId,
        availableBalance: parsed.availableBalance ?? undefined,
        suggestedCategoryId,
        duplicateOfTransactionId: duplicateOf,
        confidence,
        parseEngine: msg.parseEngine || 'rules',
        receiptUri: msg.receiptUri,
        receivedAt: new Date(msg.timestamp || Date.now()).toISOString(),
      });
      if (saved) {
        inserted += 1;
        void logActivity({
          event: 'capture_created',
          title: `Captured ₹${amount} ${parsed.merchant ? `at ${parsed.merchant} ` : ''}from ${source === 'sms' ? 'a text message' : source === 'notification' ? 'a notification' : 'a screenshot'}`,
          amount,
          captureId: saved.id,
          data: { source, sender: msg.sender, app: msg.packageName, kind },
        });
      }
    } catch (error) {
      console.warn('Failed to ingest capture message:', error);
    }
  }

  if (opts.bulkScan) {
    void logActivity({
      event: 'inbox_scan',
      title: `Scanned ${scanned} message${scanned === 1 ? '' : 's'}, found ${inserted} transaction${inserted === 1 ? '' : 's'}`,
      data: { scanned, found: inserted, alreadySeen },
    });
  }

  return inserted;
};

export const syncPending = async (): Promise<number> => {
  try {
    const queued = await SuiCapture.drainPendingQueue();
    if (queued.length === 0) return 0;
    return await ingestRaw(queued);
  } catch (error) {
    console.warn('syncPending failed:', error);
    return 0;
  }
};

const ingestSmsMessages = async (since: number): Promise<number> => {
  const messages = await SuiCapture.readSmsInbox(since, 1000);
  return ingestRaw(messages, { bulkScan: true });
};

export const scanSmsInbox = async (days = 30): Promise<number> => {
  if (Platform.OS !== 'android') return 0;

  const granted = await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.READ_SMS,
    PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,
  ]);
  if (granted[PermissionsAndroid.PERMISSIONS.READ_SMS] !== PermissionsAndroid.RESULTS.GRANTED) {
    return 0;
  }

  const since = Date.now() - days * 24 * 60 * 60 * 1000;
  return ingestSmsMessages(since);
};

// Catch-up scan: reads the inbox since the last scan without ever prompting for
// permission (used on app start / foreground when SMS capture is on).
let lastCatchUp = 0;
export const catchUpSmsScan = async (): Promise<number> => {
  if (Platform.OS !== 'android') return 0;
  const now = Date.now();
  if (now - lastCatchUp < 60_000) return 0;
  lastCatchUp = now;
  try {
    const db = await getDatabase();
    const smsEnabled = (await getSetting(db, 'captureSmsEnabled')) === 'true';
    if (!smsEnabled) return 0;
    const granted = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_SMS);
    if (!granted) return 0;
    const lastAt = Number(await getSetting(db, 'captureLastSmsScanAt')) || 0;
    const cap = now - 30 * 24 * 60 * 60 * 1000;
    const since = Math.max(lastAt, cap);
    const count = await ingestSmsMessages(since);
    await setSetting(db, 'captureLastSmsScanAt', String(now));
    return count;
  } catch {
    return 0;
  }
};
