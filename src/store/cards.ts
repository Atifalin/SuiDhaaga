import { create } from 'zustand';
import { Card } from '@/src/types';
import { getDatabase } from '@/src/database/database';
import { getAllCards, insertCard, updateCard as updateCardQuery, deleteCard as deleteCardQuery } from '@/src/database/queries/cards';

interface CardsState {
  cards: Card[];
  selectedCardIndex: number;
  isLoading: boolean;
  
  loadCards: () => Promise<void>;
  addCard: (card: Omit<Card, 'id' | 'createdAt' | 'updatedAt'>) => Promise<Card>;
  updateCard: (id: string, updates: Partial<Card>) => Promise<void>;
  removeCard: (id: string) => Promise<void>;
  setSelectedCardIndex: (index: number) => void;
  getSelectedCard: () => Card | undefined;
}

export const useCardsStore = create<CardsState>((set, get) => ({
  cards: [],
  selectedCardIndex: 0,
  isLoading: false,

  loadCards: async () => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      const cards = await getAllCards(db);
      set({ cards, isLoading: false });
    } catch (error) {
      console.error('Failed to load cards:', error);
      set({ isLoading: false });
    }
  },

  addCard: async (card) => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      const newCard = await insertCard(db, card);
      await get().loadCards();
      return newCard;
    } catch (error) {
      console.error('Failed to add card:', error);
      set({ isLoading: false });
      throw error;
    }
  },

  updateCard: async (id, updates) => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      await updateCardQuery(db, id, updates);
      await get().loadCards();
    } catch (error) {
      console.error('Failed to update card:', error);
      set({ isLoading: false });
      throw error;
    }
  },

  removeCard: async (id) => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      await deleteCardQuery(db, id);
      await get().loadCards();
      
      const { selectedCardIndex, cards } = get();
      if (selectedCardIndex >= cards.length) {
        set({ selectedCardIndex: Math.max(0, cards.length - 1) });
      }
    } catch (error) {
      console.error('Failed to remove card:', error);
      set({ isLoading: false });
      throw error;
    }
  },

  setSelectedCardIndex: (index) => {
    set({ selectedCardIndex: index });
  },

  getSelectedCard: () => {
    const { cards, selectedCardIndex } = get();
    return cards[selectedCardIndex];
  }
}));
