const commonTheme = {
  typography: {
    sizes: {
      xs: 11,
      sm: 13,
      md: 15,
      lg: 17,
      xl: 20,
      '2xl': 24,
      '3xl': 30,
    },
    weights: {
      regular: '400' as const,
      medium: '500' as const,
      semibold: '600' as const,
      bold: '700' as const,
    }
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    '2xl': 24,
    '3xl': 32,
    '4xl': 40,
    '5xl': 48,
  },
  radii: {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    '2xl': 24,
    full: 9999,
  },
};

export const lightTheme = {
  ...commonTheme,
  isDark: false,
  colors: {
    background: '#F5F3EF',
    surface: '#FAF9F6',
    primary: '#4F46E5',
    primaryDark: '#3730A3',
    secondary: '#059669',
    danger: '#DC2626',
    warning: '#F59E0B',
    text: 'rgba(0, 0, 0, 0.87)',
    textSecondary: 'rgba(0, 0, 0, 0.6)',
    textTertiary: 'rgba(0, 0, 0, 0.38)',
    textInverse: '#FFFFFF',
    border: '#E5E7EB',
    cardBackground: '#FFFFFF',
  },
  shadows: {
    sm: { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 2, elevation: 1 },
    md: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 6, elevation: 4 },
    lg: { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.16, shadowRadius: 12, elevation: 8 }
  }
};

export const darkTheme = {
  ...commonTheme,
  isDark: true,
  colors: {
    background: '#121212',
    surface: '#1E1E1E',
    primary: '#6366F1', // Slightly lighter indigo for dark mode
    primaryDark: '#4F46E5',
    secondary: '#10B981', // Slightly lighter emerald
    danger: '#EF4444',
    warning: '#FBBF24',
    text: 'rgba(255, 255, 255, 0.87)',
    textSecondary: 'rgba(255, 255, 255, 0.6)',
    textTertiary: 'rgba(255, 255, 255, 0.38)',
    textInverse: '#000000',
    border: '#333333',
    cardBackground: '#1E1E1E',
  },
  shadows: {
    sm: { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.3, shadowRadius: 2, elevation: 1 },
    md: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.4, shadowRadius: 6, elevation: 4 },
    lg: { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.5, shadowRadius: 12, elevation: 8 }
  }
};

export type AppTheme = typeof lightTheme;

// TEMPORARY FALLBACK EXPORT (to prevent breaking before full refactor)
export const theme = lightTheme;

export const CARD_GRADIENTS = [
  { name: 'Deep Ocean', start: '#1e3c72', end: '#2a5298', textColor: '#ffffff' },
  { name: 'Sunset', start: '#ff512f', end: '#dd2476', textColor: '#ffffff' },
  { name: 'Forest', start: '#11998e', end: '#38ef7d', textColor: '#ffffff' },
  { name: 'Berry', start: '#8e2de2', end: '#4a00e0', textColor: '#ffffff' },
  { name: 'Midnight', start: '#232526', end: '#414345', textColor: '#ffffff' },
  { name: 'Gold', start: '#f12711', end: '#f5af19', textColor: '#ffffff' },
  { name: 'Arctic', start: '#2193b0', end: '#6dd5ed', textColor: '#ffffff' },
  { name: 'Coral', start: '#ff9966', end: '#ff5e62', textColor: '#ffffff' },
  { name: 'Lavender', start: '#654ea3', end: '#eaafc8', textColor: '#ffffff' },
  { name: 'Charcoal', start: '#4b6cb7', end: '#182848', textColor: '#ffffff' }
];

export const CURRENCIES = [
  { symbol: '₹', code: 'INR', name: 'Indian Rupee' },
  { symbol: '$', code: 'USD', name: 'US Dollar' },
  { symbol: '€', code: 'EUR', name: 'Euro' },
  { symbol: '£', code: 'GBP', name: 'British Pound' },
  { symbol: '¥', code: 'JPY', name: 'Japanese Yen' },
  { symbol: 'A$', code: 'AUD', name: 'Australian Dollar' },
  { symbol: 'C$', code: 'CAD', name: 'Canadian Dollar' },
  { symbol: 'Fr', code: 'CHF', name: 'Swiss Franc' }
];

export const CARD_RATIO = 85.6 / 53.98;
