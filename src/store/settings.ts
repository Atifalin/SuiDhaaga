import { create } from 'zustand';
import { AppSettings } from '@/src/types';
import { getDatabase } from '@/src/database/database';
import { getAppSettings, setSetting } from '@/src/database/queries/settings';

interface SettingsState {
  settings: AppSettings;
  isAuthenticated: boolean;
  isLoading: boolean;
  
  loadSettings: () => Promise<void>;
  updateSetting: (key: string, value: string) => Promise<void>;
  updateSettings: (updates: Partial<AppSettings>) => Promise<void>;
  setAuthenticated: (value: boolean) => void;
  updateUserName: (name: string) => Promise<void>;
  completeOnboarding: () => Promise<void>;
}

const defaultSettings: AppSettings = {
  userName: '',
  currency: '₹',
  currencyCode: 'INR',
  dateFormat: 'DD/MM/YYYY',
  theme: 'light',
  biometricEnabled: true,
  autoLock: 'immediately',
  hasCompletedOnboarding: false
};

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: defaultSettings,
  isAuthenticated: false,
  isLoading: false,

  loadSettings: async () => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      const savedSettings = await getAppSettings(db);
      set({ settings: savedSettings, isLoading: false });
    } catch (error) {
      console.error('Failed to load settings:', error);
      set({ isLoading: false });
    }
  },

  updateSetting: async (key, value) => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      await setSetting(db, key, value);
      await get().loadSettings();
    } catch (error) {
      console.error(`Failed to update setting ${key}:`, error);
      set({ isLoading: false });
      throw error;
    }
  },

  updateSettings: async (updates) => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      for (const [key, value] of Object.entries(updates)) {
        await setSetting(db, key, String(value));
      }
      await get().loadSettings();
    } catch (error) {
      console.error(`Failed to update settings:`, error);
      set({ isLoading: false });
      throw error;
    }
  },

  setAuthenticated: (value) => {
    set({ isAuthenticated: value });
  },

  updateUserName: async (name) => {
    await get().updateSetting('userName', name);
  },

  completeOnboarding: async () => {
    await get().updateSetting('hasCompletedOnboarding', 'true');
  }
}));
