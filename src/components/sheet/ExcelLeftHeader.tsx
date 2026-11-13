import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { EXCEL_COLORS, EXCEL_COLORS_DARK, useExcelColors, GRID_DIMENSIONS } from '@/src/constants/excelTheme';

export const ExcelLeftHeader: React.FC = () => {
  const C = useExcelColors();
  const styles = getStyles(C);
  const rowNumWidth = GRID_DIMENSIONS.rowNumberWidth;
  const dateColWidth = GRID_DIMENSIONS.dateColWidth;

  return (
    <View style={[styles.container, { width: rowNumWidth + dateColWidth }]}>
      {/* Excel Column Letters: A (Row Numbers) & B (Dates) */}
      <View style={styles.colLettersRow}>
        <View style={[styles.colLetterCell, { width: rowNumWidth }]} />
        <View style={[styles.colLetterCell, { width: dateColWidth }]}>
          <Text style={styles.colLetterText}>A</Text>
        </View>
      </View>

      {/* Row 1: Blank Corner for Bank row */}
      <View style={[styles.headerRow, { height: GRID_DIMENSIONS.headerBankHeight }]}>
        <View style={[styles.rowNumberCell, { width: rowNumWidth }]}>
          <Text style={styles.rowNumberText}>1</Text>
        </View>
        <View style={[styles.cornerCell, { width: dateColWidth }]}>
          <Text style={styles.cornerLabel}></Text>
        </View>
      </View>

      {/* Row 2: "Dates" Header (Matches Excel Screenshot) */}
      <View style={[styles.headerRow, { height: GRID_DIMENSIONS.headerVariantHeight }]}>
        <View style={[styles.rowNumberCell, { width: rowNumWidth }]}>
          <Text style={styles.rowNumberText}>2</Text>
        </View>
        <View style={[styles.datesHeaderCell, { width: dateColWidth }]}>
          <Text style={styles.datesHeaderText}>Dates</Text>
        </View>
      </View>

      {/* Row 3: Blank / Holder Level */}
      <View style={[styles.headerRow, { height: GRID_DIMENSIONS.headerHolderHeight }]}>
        <View style={[styles.rowNumberCell, { width: rowNumWidth }]}>
          <Text style={styles.rowNumberText}>3</Text>
        </View>
        <View style={[styles.cornerCell, { width: dateColWidth }]} />
      </View>

      {/* Row 4: Blank / Type Level */}
      <View style={[styles.headerRow, { height: GRID_DIMENSIONS.headerTypeHeight }]}>
        <View style={[styles.rowNumberCell, { width: rowNumWidth }]}>
          <Text style={styles.rowNumberText}>4</Text>
        </View>
        <View style={[styles.cornerCell, { width: dateColWidth }]} />
      </View>

      {/* Row 5: Blank / Last4 Level */}
      <View style={[styles.headerRow, { height: GRID_DIMENSIONS.headerLast4Height }]}>
        <View style={[styles.rowNumberCell, { width: rowNumWidth }]}>
          <Text style={styles.rowNumberText}>5</Text>
        </View>
        <View style={[styles.cornerCell, { width: dateColWidth }]} />
      </View>
    </View>
  );
};

const getStyles = (C: typeof EXCEL_COLORS) => StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRightWidth: 1,
    borderRightColor: C.cellBorderDarker,
    borderBottomWidth: 1,
    borderBottomColor: C.cellBorderDarker,
    zIndex: 20,
  },
  colLettersRow: {
    flexDirection: 'row',
    height: GRID_DIMENSIONS.colHeaderHeight,
    backgroundColor: C.columnHeaderBg,
    borderBottomWidth: 1,
    borderBottomColor: C.columnHeaderBorder,
  },
  colLetterCell: {
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: C.columnHeaderBorder,
  },
  colLetterText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#4B5563',
  },
  headerRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: C.cellBorder,
  },
  rowNumberCell: {
    backgroundColor: C.rowNumberBg,
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: C.rowNumberBorder,
  },
  rowNumberText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#4B5563',
  },
  cornerCell: {
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cornerLabel: {
    fontSize: 11,
    color: '#6B7280',
  },
  datesHeaderCell: {
    backgroundColor: C.variantHeaderBg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  datesHeaderText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#000000',
  },
});
