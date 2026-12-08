import { create } from 'zustand';
import { BillOccurrence, BillPaymentMethod, BillReminder, BillWithOccurrence } from '@/src/types';
import { getDatabase } from '@/src/database/database';
import {
  createInitialOccurrence,
  createNextOccurrence,
  deleteBill,
  getAllBills,
  getBillById,
  getBillOccurrences,
  insertBill,
  updateBill,
  updateBillOccurrence,
  withCurrentOccurrence,
  nextBillDueDate,
} from '@/src/database/queries/bills';
import { logActivity } from '@/src/services/activityLog';
import { syncNativeReminders } from '@/src/services/reminders';
import { refreshHomeWidgets } from '@/src/services/widgets';
import { deleteBillCalendarEvent, syncBillCalendarEvent } from '@/src/services/calendar';
import { useTransactionsStore } from '@/src/store/transactions';
import { useAccountsStore } from '@/src/store/accounts';

export type MarkBillPaidOptions = {
  amount: number;
  createEntry: boolean;
  paymentMethod: BillPaymentMethod;
  cardId?: string;
  accountId?: string;
  notes?: string;
};

interface BillsState {
  bills: BillWithOccurrence[];
  occurrences: BillOccurrence[];
  isLoading: boolean;
  loadAll: () => Promise<void>;
  saveBill: (bill: Partial<BillReminder> & Pick<BillReminder, 'name' | 'kind' | 'startDate' | 'recurrence'>) => Promise<BillReminder>;
  markPaid: (billId: string, occurrenceId: string, options: MarkBillPaidOptions) => Promise<void>;
  skipOccurrence: (billId: string, occurrenceId: string) => Promise<void>;
  setBillActive: (id: string, active: boolean) => Promise<void>;
  removeBill: (id: string) => Promise<void>;
}

const localToday = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const occurrenceStartFor = (bill: BillReminder, occupiedDates: string[] = []): string => {
  if (bill.recurrence === 'once') return bill.startDate;
  const today = localToday();
  const occupied = new Set(occupiedDates);
  let due = bill.startDate;
  let guard = 0;
  while ((due < today || occupied.has(due)) && guard < 500) {
    const next = nextBillDueDate(bill, due);
    if (!next) break;
    due = next;
    guard++;
  }
  return due;
};

const syncAfterChange = () => {
  void syncNativeReminders();
  refreshHomeWidgets();
};

export const useBillsStore = create<BillsState>((set, get) => ({
  bills: [],
  occurrences: [],
  isLoading: false,

  loadAll: async () => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      const [bills, occurrences] = await Promise.all([getAllBills(db), getBillOccurrences(db)]);
      set({ bills: bills.map((bill) => withCurrentOccurrence(bill, occurrences)), occurrences, isLoading: false });
    } catch (error) {
      console.error('Failed to load bills:', error);
      set({ isLoading: false });
    }
  },

  saveBill: async (input) => {
    const db = await getDatabase();
    const base = {
      amountVariable: input.amount == null,
      interval: 1,
      time: '09:00',
      reminderOffsets: [1, 0],
      paymentMethod: 'unspecified' as const,
      autoCreateTransaction: false,
      calendarSyncEnabled: false,
      active: true,
      ...input,
    };
    let saved: BillReminder;
    const before = input.id ? await getBillById(db, input.id) : null;
    if (input.id) {
      await updateBill(db, input.id, base);
      saved = (await getBillById(db, input.id))!;
      const existingPending = get().occurrences
        .filter((o) => o.billId === input.id && o.status === 'pending')
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
      const occupiedDates = get().occurrences
        .filter((o) => o.billId === saved.id && o.id !== existingPending?.id)
        .map((o) => o.dueDate);
      const targetDueDate = occurrenceStartFor(saved, occupiedDates);
      if (existingPending && (existingPending.dueDate !== targetDueDate || existingPending.amount !== saved.amount)) {
        await updateBillOccurrence(db, existingPending.id, { dueDate: targetDueDate, amount: saved.amount });
      } else if (!existingPending) {
        await createInitialOccurrence(db, { ...saved, startDate: targetDueDate });
      }
    } else {
      saved = await insertBill(db, base as Omit<BillReminder, 'id' | 'createdAt' | 'updatedAt'>);
      await createInitialOccurrence(db, { ...saved, startDate: occurrenceStartFor(saved) });
    }

    if (before?.calendarEventId && before.calendarId !== saved.calendarId) {
      await deleteBillCalendarEvent(before.calendarEventId);
      await updateBill(db, saved.id, { calendarEventId: undefined });
      saved.calendarEventId = undefined;
    }

    if (saved.calendarSyncEnabled) {
      const eventId = await syncBillCalendarEvent(saved);
      if (eventId && eventId !== saved.calendarEventId) {
        await updateBill(db, saved.id, { calendarEventId: eventId });
        saved.calendarEventId = eventId;
      }
    } else if (saved.calendarEventId) {
      await deleteBillCalendarEvent(saved.calendarEventId);
      await updateBill(db, saved.id, { calendarEventId: undefined });
      saved.calendarEventId = undefined;
    }

    void logActivity({
      event: input.id ? 'bill_edited' : 'bill_added',
      title: `${input.id ? 'Edited' : 'Added'} bill reminder · ${input.name}`,
      amount: input.amount,
      refType: 'bill',
      refId: saved.id,
    });
    await get().loadAll();
    syncAfterChange();
    return saved;
  },

  markPaid: async (billId, occurrenceId, options) => {
    const db = await getDatabase();
    const bill = await getBillById(db, billId);
    const occurrence = get().occurrences.find((o) => o.id === occurrenceId);
    if (!bill || !occurrence) return;

    let transactionId: string | undefined;
    let accountEntryId: string | undefined;
    if (options.createEntry) {
      const particular = `${bill.name} bill`;
      if (options.paymentMethod === 'card' && options.cardId) {
        const tx = await useTransactionsStore.getState().addTransaction({
          cardId: options.cardId,
          amount: options.amount,
          particular,
          categoryId: 'bills-utilities',
          transactionDate: new Date(`${occurrence.dueDate}T12:00:00`).toISOString(),
          notes: options.notes,
          expenseNature: 'acche',
          source: 'manual',
        });
        transactionId = tx.id;
      } else if ((options.paymentMethod === 'cash' || options.paymentMethod === 'bank')) {
        const accountId = options.paymentMethod === 'cash' ? 'cash' : options.accountId;
        if (accountId) {
          const entry = await useAccountsStore.getState().addEntry({
            accountId,
            kind: 'spend',
            amount: options.amount,
            particular,
            categoryId: 'bills-utilities',
            entryDate: occurrence.dueDate,
            notes: options.notes,
            expenseNature: 'acche',
            source: 'manual',
          });
          accountEntryId = entry.id;
        }
      }
    }

    await updateBillOccurrence(db, occurrenceId, {
      status: 'paid',
      amount: options.amount,
      paidAt: new Date().toISOString(),
      transactionId,
      accountEntryId,
      notes: options.notes || occurrence.notes,
    });
    await createNextOccurrence(db, bill, occurrence.dueDate);
    void logActivity({
      event: 'bill_paid',
      title: `Paid ${bill.name} bill`,
      amount: options.amount,
      refType: 'bill',
      refId: billId,
      data: { occurrenceId, transactionId, accountEntryId },
    });
    await get().loadAll();
    syncAfterChange();
  },

  skipOccurrence: async (billId, occurrenceId) => {
    const db = await getDatabase();
    const bill = await getBillById(db, billId);
    const occurrence = get().occurrences.find((o) => o.id === occurrenceId);
    if (!bill || !occurrence) return;
    await updateBillOccurrence(db, occurrenceId, { status: 'skipped' });
    await createNextOccurrence(db, bill, occurrence.dueDate);
    void logActivity({ event: 'bill_skipped', title: `Skipped ${bill.name} bill`, refType: 'bill', refId: billId });
    await get().loadAll();
    syncAfterChange();
  },

  setBillActive: async (id, active) => {
    const db = await getDatabase();
    await updateBill(db, id, { active });
    const bill = await getBillById(db, id);
    if (bill && active) {
      const hasPending = get().occurrences.some((o) => o.billId === id && o.status === 'pending');
      if (!hasPending) {
        const occupiedDates = get().occurrences.filter((o) => o.billId === id).map((o) => o.dueDate);
        await createInitialOccurrence(db, { ...bill, startDate: occurrenceStartFor(bill, occupiedDates) });
      }
    }
    if (bill) await syncBillCalendarEvent(bill);
    await get().loadAll();
    syncAfterChange();
  },

  removeBill: async (id) => {
    const db = await getDatabase();
    const bill = await getBillById(db, id);
    await deleteBillCalendarEvent(bill?.calendarEventId);
    await deleteBill(db, id);
    void logActivity({ event: 'bill_deleted', title: `Deleted bill reminder · ${bill?.name ?? id}`, refType: 'bill', refId: id });
    await get().loadAll();
    syncAfterChange();
  },
}));
