import { Category } from '../types';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'groceries', name: 'Groceries', icon: '🛒', color: '#4CAF50', isDefault: true },
  { id: 'fuel', name: 'Fuel', icon: '⛽', color: '#FF9800', isDefault: true },
  { id: 'food-dining', name: 'Food & Dining', icon: '🍽️', color: '#E91E63', isDefault: true },
  { id: 'shopping', name: 'Shopping', icon: '🛍️', color: '#9C27B0', isDefault: true },
  { id: 'bills-utilities', name: 'Bills & Utilities', icon: '📱', color: '#2196F3', isDefault: true },
  { id: 'medical', name: 'Medical', icon: '🏥', color: '#F44336', isDefault: true },
  { id: 'travel', name: 'Travel', icon: '✈️', color: '#00BCD4', isDefault: true },
  { id: 'education', name: 'Education', icon: '📚', color: '#3F51B5', isDefault: true },
  { id: 'home', name: 'Home', icon: '🏠', color: '#795548', isDefault: true },
  { id: 'transport', name: 'Transport', icon: '🚗', color: '#607D8B', isDefault: true },
  { id: 'electronics', name: 'Electronics', icon: '💻', color: '#FF5722', isDefault: true },
  { id: 'gifts', name: 'Gifts', icon: '🎁', color: '#E040FB', isDefault: true },
  { id: 'credit-card-payment', name: 'Credit Card Payment', icon: '💳', color: '#009688', isDefault: true },
  { id: 'other', name: 'Other', icon: '📦', color: '#9E9E9E', isDefault: true }
];

export const CATEGORY_ICONS: Record<string, string> = DEFAULT_CATEGORIES.reduce(
  (acc, category) => ({ ...acc, [category.id]: category.icon }),
  {}
);
