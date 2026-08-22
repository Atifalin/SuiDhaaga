import { create } from 'zustand';
import { Card } from '@/src/types';
import { SheetCycle, SheetCreditCard, ExpenseCell } from '@/src/types/sheet';
import { getDatabase } from '@/src/database/database';
import {
  getAllSheetCycles,
  saveSheetCycle,
  deleteSheetCycle,
} from '@/src/database/queries/sheets';
import {
  generateCycleDates,
  getColumnLetter,
} from '@/src/utils/sheetFormatters';

interface SelectedCell {
  date: string;
  cardId: string;
  rowIndex: number;
  colIndex: number;
}

interface SheetState {
  cycles: SheetCycle[];
  activeCycleId: string;
  activeCycle: SheetCycle;
  selectedCell: SelectedCell | null;
  isLoading: boolean;

  loadSheetData: () => Promise<void>;
  setSelectedCell: (cell: SelectedCell | null) => void;
  updateCell: (date: string, cardId: string, amount: number, note?: string) => Promise<void>;
  createCycle: (name: string, startDate: string, endDate: string) => Promise<SheetCycle>;
  switchCycle: (cycleId: string) => void;
  deleteCycle: (cycleId: string) => Promise<void>;
  clearActiveCycleData: () => Promise<void>;
  mapWalletCardsToSheet: (walletCards: Card[]) => SheetCreditCard[];
}

const createDefaultCycle = (): SheetCycle => {
  const now = new Date();
  // Default cycle from 18th of current/prev month to 10th of next month (or 1st to last of current month)
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth(); // 0-indexed

  // E.g. 18-Aug-2026 to 10-Sep-2026
  const startDate = new Date(currentYear, currentMonth, 18);
  const endDate = new Date(currentYear, currentMonth + 1, 10);

  const startIso = startDate.toISOString().split('T')[0];
  const endIso = endDate.toISOString().split('T')[0];
  const dates = generateCycleDates(startIso, endIso);

  return {
    id: `cycle-${startIso}-${endIso}`,
    name: `${dates[0]} to ${dates[dates.length - 1]}`,
    startDate: startIso,
    endDate: endIso,
    dates,
    data: {},
  };
};

export const useSheetStore = create<SheetState>((set, get) => ({
  cycles: [],
  activeCycleId: '',
  activeCycle: createDefaultCycle(),
  selectedCell: null,
  isLoading: false,

  loadSheetData: async () => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      const loadedCycles = await getAllSheetCycles(db);

      if (loadedCycles.length > 0) {
        const active = loadedCycles[0];
        set({
          cycles: loadedCycles,
          activeCycleId: active.id,
          activeCycle: active,
          isLoading: false,
        });
      } else {
        const defaultCycle = createDefaultCycle();
        await saveSheetCycle(db, defaultCycle);
        set({
          cycles: [defaultCycle],
          activeCycleId: defaultCycle.id,
          activeCycle: defaultCycle,
          isLoading: false,
        });
      }
    } catch (error) {
      console.error('Failed to load sheet data:', error);
      set({ isLoading: false });
    }
  },

  setSelectedCell: (cell) => set({ selectedCell: cell }),

  updateCell: async (date, cardId, amount, note) => {
    const { activeCycle, cycles } = get();
    const updatedData = { ...activeCycle.data };
    
    if (!updatedData[date]) {
      updatedData[date] = {};
    }

    if (amount <= 0 && !note) {
      delete updatedData[date][cardId];
      if (Object.keys(updatedData[date]).length === 0) {
        delete updatedData[date];
      }
    } else {
      updatedData[date][cardId] = {
        amount,
        note: note || undefined,
        updatedAt: Date.now(),
      };
    }

    const updatedCycle: SheetCycle = {
      ...activeCycle,
      data: updatedData,
    };

    const updatedCycles = cycles.map((c) => (c.id === updatedCycle.id ? updatedCycle : c));

    set({
      activeCycle: updatedCycle,
      cycles: updatedCycles,
    });

    try {
      const db = await getDatabase();
      await saveSheetCycle(db, updatedCycle);
    } catch (error) {
      console.error('Failed to save updated cell:', error);
    }
  },

  createCycle: async (name, startDate, endDate) => {
    const dates = generateCycleDates(startDate, endDate);
    const newCycle: SheetCycle = {
      id: `cycle-${startDate}-${endDate}-${Date.now()}`,
      name: name || `${dates[0]} to ${dates[dates.length - 1]}`,
      startDate,
      endDate,
      dates,
      data: {},
    };

    const updatedCycles = [newCycle, ...get().cycles];
    set({
      cycles: updatedCycles,
      activeCycleId: newCycle.id,
      activeCycle: newCycle,
    });

    try {
      const db = await getDatabase();
      await saveSheetCycle(db, newCycle);
    } catch (error) {
      console.error('Failed to save new cycle:', error);
    }

    return newCycle;
  },

  switchCycle: (cycleId) => {
    const cycle = get().cycles.find((c) => c.id === cycleId);
    if (cycle) {
      set({
        activeCycleId: cycle.id,
        activeCycle: cycle,
        selectedCell: null,
      });
    }
  },

  deleteCycle: async (cycleId) => {
    const { cycles, activeCycleId } = get();
    if (cycles.length <= 1) return; // keep at least 1 cycle

    const updatedCycles = cycles.filter((c) => c.id !== cycleId);
    let nextActive = get().activeCycle;
    if (activeCycleId === cycleId) {
      nextActive = updatedCycles[0];
    }

    set({
      cycles: updatedCycles,
      activeCycleId: nextActive.id,
      activeCycle: nextActive,
      selectedCell: null,
    });

    try {
      const db = await getDatabase();
      await deleteSheetCycle(db, cycleId);
    } catch (error) {
      console.error('Failed to delete cycle:', error);
    }
  },

  clearActiveCycleData: async () => {
    const { activeCycle, cycles } = get();
    const clearedCycle: SheetCycle = {
      ...activeCycle,
      data: {},
    };

    const updatedCycles = cycles.map((c) => (c.id === clearedCycle.id ? clearedCycle : c));
    set({
      activeCycle: clearedCycle,
      cycles: updatedCycles,
      selectedCell: null,
    });

    try {
      const db = await getDatabase();
      await saveSheetCycle(db, clearedCycle);
    } catch (error) {
      console.error('Failed to clear cycle data:', error);
    }
  },

  mapWalletCardsToSheet: (walletCards: Card[]): SheetCreditCard[] => {
    if (!walletCards || !Array.isArray(walletCards) || walletCards.length === 0) return [];

    // Sort cards safely
    const sorted = [...walletCards].sort((a, b) => {
      const bankA = (a?.bankName || '').trim();
      const bankB = (b?.bankName || '').trim();
      if (bankA !== bankB) return bankA.localeCompare(bankB);
      if (a?.isPrimary && !b?.isPrimary) return -1;
      if (!a?.isPrimary && b?.isPrimary) return 1;
      return (a?.cardName || '').localeCompare(b?.cardName || '');
    });

    const holderColors: Record<string, string> = {
      ARIF: '#FFFFFF',
      SAQIB: '#FFE7D0',
      'NOOR JAHAN': '#FFFFFF',
      AQIB: '#FFE7D0',
      WASIF: '#FFE7D0',
      ATIF: '#FFE7D0',
    };

    return sorted.map((card, index) => {
      const colIndex = index + 1; // 1 = Col B, 2 = Col C...
      const colLetter = getColumnLetter(colIndex);

      // Determine holder name from card or custom label
      const bankUpper = (card.bankName || 'CARD').toUpperCase().trim();
      const variantUpper = (card.cardName || 'CREDIT CARD').toUpperCase().trim();
      
      // Extract holder name if encoded in card name, or fallback
      let holder = 'ARIF';
      if (variantUpper.includes('SAQIB')) holder = 'SAQIB';
      else if (variantUpper.includes('NOOR') || variantUpper.includes('NOOR JAHAN')) holder = 'NOOR JAHAN';
      else if (variantUpper.includes('AQIB')) holder = 'AQIB';
      else if (variantUpper.includes('WASIF')) holder = 'WASIF';
      else if (variantUpper.includes('ATIF')) holder = 'ATIF';
      else if (!card.isPrimary) holder = 'SAQIB';

      return {
        id: card.id,
        colIndex,
        colLetter,
        bank: bankUpper,
        variant: variantUpper,
        holder,
        holderBgColor: holderColors[holder] || (card.isPrimary ? '#FFFFFF' : '#FFE7D0'),
        type: card.isPrimary ? 'Primary' : 'Add-on',
        last4: card.lastFourDigits || '',
      };
    });
  },
}));
