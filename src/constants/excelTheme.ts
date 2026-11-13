export const EXCEL_COLORS = {
  // Excel Interface
  topBarHeaderBg: '#107C41', // Excel Green
  topBarDark: '#1E1E1E',
  formulaBarBg: '#F3F2F1',
  headerRowBg: '#217346',
  
  // Excel Grid
  columnHeaderBg: '#F4F5F7',
  columnHeaderBorder: '#D4D4D4',
  columnHeaderActive: '#107C41',
  rowNumberBg: '#F4F5F7',
  rowNumberBorder: '#D4D4D4',
  cellBorder: '#D4D4D4',
  cellBorderDarker: '#999999',
  axisSbiDivider: '#1F2937', // Strong vertical line separating banks
  
  // Cell highlights & selections
  selectedCellBorder: '#107C41',
  selectedCellBg: '#E8F5E9',
  activeRowBg: '#F0F9F4',
  
  // Bank Headers
  bankAxisHeader: '#0F3876', // Deep Navy Blue
  bankSbiHeader: '#004A8F', // SBI Blue
  bankHdfcHeader: '#004B87', // HDFC Blue
  bankIciciHeader: '#B82928', // ICICI Red/Orange
  bankGenericHeader: '#1E293B',
  
  // Card Variant Headers (Row 2)
  variantHeaderBg: '#FFF2CC', // Pale Excel Yellow
  variantHeaderBorder: '#D6C894',
  variantHeaderText: '#000000',
  
  // Cardholder (Row 3)
  holderPeach: '#FFE7D0',
  holderWhite: '#FFFFFF',
  holderSoftBlue: '#E8ECF8',
  holderSoftGreen: '#E6F4EA',
  holderSoftPurple: '#F3E8FF',
  
  // Card Type (Row 4)
  primaryGreenBg: '#27AE60',
  primaryGreenText: '#FFFFFF',
  addonMintBg: '#A9DFBF',
  addonMintText: '#145A32',
  
  // Card Last4 (Row 5)
  last4Text: '#555555',
  last4Bg: '#FFFFFF',
  
  // Totals Row
  totalsRowBg: '#FFFFFF',
  totalsText: '#000000',
  totalsBorderTop: '#000000',
  totalsBorderBottom: '#0F3876',
  excelFormulaGreenCorner: '#27AE60',
  
  // App UI
  surface: '#FFFFFF',
  background: '#F8FAFC',
  textPrimary: '#1E293B',
  textSecondary: '#64748B',
  primary: '#107C41', // Excel green accent
  accent: '#2563EB',
  danger: '#EF4444',
  success: '#10B981',
  cardShadow: 'rgba(0, 0, 0, 0.06)',
};

export const EXCEL_COLORS_DARK: typeof EXCEL_COLORS = {
  // Excel Interface
  topBarHeaderBg: '#107C41',
  topBarDark: '#121210',
  formulaBarBg: '#1B1B18',
  headerRowBg: '#217346',

  // Excel Grid
  columnHeaderBg: '#22221E',
  columnHeaderBorder: '#3A3A34',
  columnHeaderActive: '#107C41',
  rowNumberBg: '#22221E',
  rowNumberBorder: '#3A3A34',
  cellBorder: '#33332E',
  cellBorderDarker: '#4A4A42',
  axisSbiDivider: '#F2EEE6',

  // Cell highlights & selections
  selectedCellBorder: '#3FA35F',
  selectedCellBg: '#153B2B',
  activeRowBg: '#12251C',

  // Bank Headers
  bankAxisHeader: '#123F8A',
  bankSbiHeader: '#005CB0',
  bankHdfcHeader: '#005FA8',
  bankIciciHeader: '#D03838',
  bankGenericHeader: '#262622',

  // Card Variant Headers (Row 2)
  variantHeaderBg: '#3B3320',
  variantHeaderBorder: '#6B5E36',
  variantHeaderText: '#F2EEE6',

  // Cardholder (Row 3)
  holderPeach: '#3A2E22',
  holderWhite: '#1B1B18',
  holderSoftBlue: '#22293B',
  holderSoftGreen: '#1E3327',
  holderSoftPurple: '#2B2338',

  // Card Type (Row 4)
  primaryGreenBg: '#27AE60',
  primaryGreenText: '#FFFFFF',
  addonMintBg: '#24503A',
  addonMintText: '#BFE6D0',

  // Card Last4 (Row 5)
  last4Text: '#A8A297',
  last4Bg: '#1B1B18',

  // Totals Row
  totalsRowBg: '#1B1B18',
  totalsText: '#F2EEE6',
  totalsBorderTop: '#F2EEE6',
  totalsBorderBottom: '#5B8DC9',
  excelFormulaGreenCorner: '#27AE60',

  // App UI
  surface: '#1B1B18',
  background: '#0E0E0C',
  textPrimary: '#F2EEE6',
  textSecondary: '#A8A297',
  primary: '#107C41',
  accent: '#5B8DC9',
  danger: '#E08A70',
  success: '#7FB39A',
  cardShadow: 'rgba(0, 0, 0, 0.35)',
};

import { useAppTheme } from '@/src/hooks/useAppTheme';

export const useExcelColors = (): typeof EXCEL_COLORS => {
  const theme = useAppTheme();
  return theme.isDark ? EXCEL_COLORS_DARK : EXCEL_COLORS;
};

export const GRID_DIMENSIONS = {
  dateColWidth: 96,
  cardColWidth: 98,
  headerBankHeight: 32,
  headerVariantHeight: 30,
  headerHolderHeight: 30,
  headerTypeHeight: 28,
  headerLast4Height: 28,
  rowHeight: 32,
  totalsHeight: 36,
  rowNumberWidth: 32,
  colHeaderHeight: 24,
};
