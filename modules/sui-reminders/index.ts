import { requireNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

export type ReminderToneId = 'soft_chime' | 'coin_pop' | 'alert_pulse';

export type DailyReminderNativeConfig = {
  enabled: boolean;
  times: string[];
  days: number[];
  tone: ReminderToneId;
  textMode: 'default' | 'funny' | 'custom';
  customText: string;
  smartSkip: boolean;
  vibrate: boolean;
  snoozeMinutes: number;
};

type SuiRemindersNativeModule = {
  configureDaily(configJson: string, funnyMessagesJson: string): void;
  syncReminders(): void;
  canScheduleExactAlarms(): boolean;
  openExactAlarmSettings(): void;
  sendTestReminder(): void;
};

let nativeModule: SuiRemindersNativeModule | null = null;
if (Platform.OS === 'android') {
  try {
    nativeModule = requireNativeModule<SuiRemindersNativeModule>('SuiReminders');
  } catch {
    nativeModule = null;
  }
}

export function isAvailable(): boolean {
  return nativeModule !== null;
}

export function configureDailyReminders(config: DailyReminderNativeConfig, funnyMessages: string[]): void {
  try {
    nativeModule?.configureDaily(JSON.stringify(config), JSON.stringify(funnyMessages));
  } catch {
    // Reminder sync is best-effort.
  }
}

export function syncReminders(): void {
  try {
    nativeModule?.syncReminders();
  } catch {
    // no-op
  }
}

export function canScheduleExactAlarms(): boolean {
  if (!nativeModule) return true;
  try {
    return nativeModule.canScheduleExactAlarms();
  } catch {
    return true;
  }
}

export function openExactAlarmSettings(): void {
  try {
    nativeModule?.openExactAlarmSettings();
  } catch {
    // no-op
  }
}

export function sendTestReminder(): void {
  try {
    nativeModule?.sendTestReminder();
  } catch {
    // no-op
  }
}
