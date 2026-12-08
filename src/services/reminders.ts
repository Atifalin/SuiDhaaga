import { getDatabase } from '@/src/database/database';
import { getSetting } from '@/src/database/queries/settings';
import { FUNNY_REMINDER_MESSAGES } from '@/src/constants/funnyReminders';
import {
  configureDailyReminders,
  syncReminders,
  type DailyReminderNativeConfig,
} from '@/modules/sui-reminders';

export type { DailyReminderNativeConfig } from '@/modules/sui-reminders';

export const DEFAULT_DAILY_REMINDERS: DailyReminderNativeConfig = {
  enabled: true,
  times: ['19:00'],
  days: [0, 1, 2, 3, 4, 5, 6],
  tone: 'soft_chime',
  textMode: 'default',
  customText: '',
  smartSkip: true,
  vibrate: true,
  snoozeMinutes: 60,
};

const parseJsonArray = <T,>(raw: string | null, fallback: T[]): T[] => {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
};

export const getDailyReminderSettings = async (): Promise<DailyReminderNativeConfig> => {
  const db = await getDatabase();
  const values = await Promise.all([
    getSetting(db, 'dailyReminderEnabled'),
    getSetting(db, 'dailyReminderTimes'),
    getSetting(db, 'dailyReminderDays'),
    getSetting(db, 'dailyReminderTone'),
    getSetting(db, 'dailyReminderTextMode'),
    getSetting(db, 'dailyReminderCustomText'),
    getSetting(db, 'dailyReminderSmartSkip'),
    getSetting(db, 'dailyReminderVibrate'),
    getSetting(db, 'dailyReminderSnoozeMinutes'),
  ]);

  const tone = values[3];
  const textMode = values[4];
  return {
    enabled: values[0] !== 'false',
    times: parseJsonArray<string>(values[1], DEFAULT_DAILY_REMINDERS.times).filter((time) => /^\d{1,2}:\d{2}$/.test(time)),
    days: parseJsonArray<number>(values[2], DEFAULT_DAILY_REMINDERS.days).filter((day) => day >= 0 && day <= 6),
    tone: tone === 'coin_pop' || tone === 'alert_pulse' || tone === 'soft_chime' ? tone : 'soft_chime',
    textMode: textMode === 'funny' || textMode === 'custom' ? textMode : 'default',
    customText: values[5] || '',
    smartSkip: values[6] !== 'false',
    vibrate: values[7] !== 'false',
    snoozeMinutes: Math.max(5, Math.min(1440, parseInt(values[8] || '60', 10) || 60)),
  };
};

export const syncNativeReminders = async (config?: DailyReminderNativeConfig): Promise<void> => {
  try {
    const dailyConfig = config || await getDailyReminderSettings();
    configureDailyReminders(dailyConfig, FUNNY_REMINDER_MESSAGES);
    syncReminders();
  } catch {
    // Reminder sync is best-effort.
  }
};
