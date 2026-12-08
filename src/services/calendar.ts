import * as Calendar from 'expo-calendar';
import { BillReminder } from '@/src/types';

export type CalendarChoice = {
  id: string;
  title: string;
  accountName?: string;
  isPrimary?: boolean;
};

const eventTime = (date: string, time: string, addMinutes = 0): Date => {
  const value = new Date(`${date}T${time || '09:00'}:00`);
  value.setMinutes(value.getMinutes() + addMinutes);
  return value;
};

const recurrenceRuleFor = (bill: BillReminder): Calendar.RecurrenceRule | null => {
  const interval = Math.max(1, bill.interval || 1);
  switch (bill.recurrence) {
    case 'weekly':
      return { frequency: Calendar.Frequency.WEEKLY, interval };
    case 'monthly':
      return { frequency: Calendar.Frequency.MONTHLY, interval };
    case 'yearly':
      return { frequency: Calendar.Frequency.YEARLY, interval };
    case 'custom':
      return { frequency: Calendar.Frequency.DAILY, interval };
    default:
      return null;
  }
};

export const ensureCalendarPermission = async (): Promise<boolean> => {
  try {
    const current = await Calendar.getCalendarPermissions();
    if (current.granted) return true;
    const requested = await Calendar.requestCalendarPermissions();
    return requested.granted;
  } catch {
    return false;
  }
};

export const listWritableCalendars = async (): Promise<CalendarChoice[]> => {
  try {
    if (!(await ensureCalendarPermission())) return [];
    const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
    return calendars
      .filter((calendar) => calendar.allowsModifications)
      .map((calendar) => ({
        id: calendar.id,
        title: calendar.title || calendar.name || 'Calendar',
        accountName: calendar.ownerAccount || calendar.source?.name,
        isPrimary: calendar.isPrimary,
      }))
      .sort((a, b) => Number(b.isPrimary || false) - Number(a.isPrimary || false));
  } catch {
    return [];
  }
};

const pickCalendar = async (preferredId?: string) => {
  const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  const writable = calendars.filter((calendar) => calendar.allowsModifications);
  return writable.find((calendar) => calendar.id === preferredId)
    || writable.find((calendar) => calendar.isPrimary)
    || writable[0]
    || null;
};

export const syncBillCalendarEvent = async (bill: BillReminder): Promise<string | null> => {
  try {
    if (!bill.calendarSyncEnabled || !(await ensureCalendarPermission())) return null;
    const calendar = await pickCalendar(bill.calendarId);
    if (!calendar) return null;

    const supportsAlarm = calendar.allowedReminders?.includes(Calendar.AlarmMethod.ALARM) ?? true;
    const details = {
      title: `${bill.name} bill`,
      notes: `${bill.notes || ''}${bill.amount != null ? `\nAmount: ${bill.amount}` : ''}\nCreated by SuiDhaaga`.trim(),
      startDate: eventTime(bill.startDate, bill.time),
      endDate: eventTime(bill.startDate, bill.time, 30),
      allDay: false,
      recurrenceRule: recurrenceRuleFor(bill),
      alarms: supportsAlarm ? [{ relativeOffset: -10, method: Calendar.AlarmMethod.ALARM }] : [],
    };

    if (bill.calendarEventId) {
      try {
        const existing = await Calendar.ExpoCalendarEvent.get(bill.calendarEventId);
        await existing.update(details as any);
        return existing.id;
      } catch {
        // The event may have been deleted externally; recreate it below.
      }
    }
    const created = await calendar.createEvent(details as any);
    return created.id;
  } catch {
    return null;
  }
};

export const deleteBillCalendarEvent = async (eventId?: string): Promise<void> => {
  if (!eventId) return;
  try {
    const event = await Calendar.ExpoCalendarEvent.get(eventId);
    await event.delete();
  } catch {
    // Already removed or unavailable.
  }
};

export const openBillCalendarForm = async (bill: BillReminder): Promise<boolean> => {
  try {
    if (!(await ensureCalendarPermission())) return false;
    const calendar = await pickCalendar(bill.calendarId);
    if (!calendar) return false;
    const result = await calendar.addEventWithForm({
      title: `${bill.name} bill`,
      notes: bill.notes,
      startDate: eventTime(bill.startDate, bill.time),
      endDate: eventTime(bill.startDate, bill.time, 30),
      allDay: false,
      recurrenceRule: recurrenceRuleFor(bill) || undefined,
    } as any);
    return result.action !== 'canceled';
  } catch {
    return false;
  }
};
