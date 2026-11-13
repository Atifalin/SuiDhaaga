import { create } from 'zustand';
import { Card } from '@/src/types';
import { getDatabase } from '@/src/database/database';
import { getAllCards, insertCard, updateCard as updateCardQuery, deleteCard as deleteCardQuery } from '@/src/database/queries/cards';
import { logActivity } from '@/src/services/activityLog';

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
      void logActivity({ event: 'card_added', title: `Added card ${card.bankName} ${card.cardName} ••${card.lastFourDigits}`, refType: 'card', refId: newCard.id });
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
      const before = (await getAllCards(db)).find((c) => c.id === id);
      await updateCardQuery(db, id, updates);
      void logActivity({ event: 'card_edited', title: `Edited card ${before ? before.bankName + ' ' + before.cardName + ' ••' + before.lastFourDigits : id}`, refType: 'card', refId: id, data: { before: before ? { bankName: before.bankName, cardName: before.cardName, lastFourDigits: before.lastFourDigits, creditLimit: before.creditLimit, billingDate: before.billingDate, dueDate: before.dueDate } : null, after: updates } });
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
      const card = (await getAllCards(db)).find((c) => c.id === id);
      await deleteCardQuery(db, id);
      void logActivity({ event: 'card_deleted', title: `Deleted card ${card ? card.bankName + ' ' + card.cardName + ' ••' + card.lastFourDigits : id}`, refType: 'card', refId: id });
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
