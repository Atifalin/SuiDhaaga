import { create } from 'zustand';
import { Category } from '@/src/types';
import { getDatabase } from '@/src/database/database';
import * as categoriesQueries from '@/src/database/queries/categories';
import { DEFAULT_CATEGORIES } from '@/src/constants/categories';

interface CategoriesState {
  categories: Category[];
  isLoading: boolean;
  
  loadCategories: () => Promise<void>;
  addCategory: (category: Omit<Category, 'id'>) => Promise<Category>;
  updateCategory: (id: string, updates: Partial<Category>) => Promise<void>;
  removeCategory: (id: string) => Promise<void>;
  getCategory: (id: string) => Category | undefined;
}

export const useCategoriesStore = create<CategoriesState>((set, get) => ({
  categories: [],
  isLoading: false,

  loadCategories: async () => {
    set({ isLoading: true });
    try {
      const db = await getDatabase();
      const allCategories = await categoriesQueries.getAllCategories(db);
      set({ categories: allCategories, isLoading: false });
    } catch (error) {
      console.error('Failed to load categories', error);
      set({ categories: DEFAULT_CATEGORIES, isLoading: false }); // Fallback
    }
  },

  addCategory: async (category) => {
    const db = await getDatabase();
    const newCategory = await categoriesQueries.insertCategory(db, category);
    await get().loadCategories();
    return newCategory;
  },

  updateCategory: async (id, updates) => {
    const db = await getDatabase();
    await categoriesQueries.updateCategory(db, id, updates);
    await get().loadCategories();
  },

  removeCategory: async (id) => {
    const db = await getDatabase();
    await categoriesQueries.deleteCategory(db, id);
    await get().loadCategories();
  },

  getCategory: (id: string) => {
    return get().categories.find(c => c.id === id);
  }
}));
