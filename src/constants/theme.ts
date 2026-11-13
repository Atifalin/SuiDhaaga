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
    sm: 10,
    md: 14,
    lg: 18,
    xl: 22,
    '2xl': 28,
    full: 9999,
  },
  fonts: {
    regular: 'Inter_400Regular',
    medium: 'Inter_500Medium',
    semibold: 'Inter_600SemiBold',
    bold: 'Inter_700Bold',
  },
};

export const CHART_COLORS = [
  '#2F5D50', // pine
  '#B7812C', // ochre
  '#B5523B', // clay
  '#5B6F86', // slate blue
  '#7FA182', // sage
  '#9A5B66', // rosewood
  '#C2A878', // sand
  '#57534C', // graphite
];

export const lightTheme = {
  ...commonTheme,
  isDark: false,
  colors: {
    background: '#F2EFEA',
    surface: '#FBFAF7',
    primary: '#2F5D50',
    primaryDark: '#234638',
    secondary: '#3E6B57',
    danger: '#B5523B',
    warning: '#B7812C',
    text: '#1A1814',
    textSecondary: '#6B655C',
    textTertiary: '#A39D93',
    textInverse: '#FFFFFF',
    border: 'rgba(26, 24, 20, 0.08)',
    cardBackground: '#FFFFFF',
    glass: 'rgba(255, 255, 255, 0.58)',
    glassStrong: 'rgba(255, 255, 255, 0.78)',
    glassBorder: 'rgba(255, 255, 255, 0.85)',
    hairline: 'rgba(26, 24, 20, 0.06)',
    ink: '#1A1814',
    onInk: '#FBFAF7',
    accentSoft: 'rgba(47, 93, 80, 0.12)',
    positiveSoft: 'rgba(62, 107, 87, 0.12)',
    dangerSoft: 'rgba(181, 82, 59, 0.12)',
    warningSoft: 'rgba(183, 129, 44, 0.12)',
    blobA: '#C9D3C0',
    blobB: '#E8CDB8',
  },
  shadows: {
    sm: { shadowColor: 'rgba(26,24,20,1)', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 6, elevation: 0 },
    md: { shadowColor: 'rgba(26,24,20,1)', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.06, shadowRadius: 24, elevation: 0 },
    lg: { shadowColor: 'rgba(26,24,20,1)', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.10, shadowRadius: 32, elevation: 8 }
  }
};

export const darkTheme = {
  ...commonTheme,
  isDark: true,
  colors: {
    background: '#0E0E0C',
    surface: '#171714',
    primary: '#3F7A68',
    primaryDark: '#2F5D50',
    secondary: '#7FB39A',
    danger: '#E08A70',
    warning: '#D9AE62',
    text: '#F2EEE6',
    textSecondary: '#A8A297',
    textTertiary: '#6E695F',
    textInverse: '#0E0E0C',
    border: 'rgba(255, 255, 255, 0.08)',
    cardBackground: '#1B1B18',
    glass: 'rgba(255, 255, 255, 0.055)',
    glassStrong: 'rgba(255, 255, 255, 0.09)',
    glassBorder: 'rgba(255, 255, 255, 0.10)',
    hairline: 'rgba(255, 255, 255, 0.06)',
    ink: '#F2EEE6',
    onInk: '#0E0E0C',
    accentSoft: 'rgba(63, 122, 104, 0.16)',
    positiveSoft: 'rgba(127, 179, 154, 0.14)',
    dangerSoft: 'rgba(224, 138, 112, 0.14)',
    warningSoft: 'rgba(217, 174, 98, 0.14)',
    blobA: '#1E2B24',
    blobB: '#2B1F18',
  },
  shadows: {
    sm: { shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.2, shadowRadius: 4, elevation: 0 },
    md: { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 0 },
    lg: { shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.4, shadowRadius: 24, elevation: 8 }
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
