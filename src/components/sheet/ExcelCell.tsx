import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { EXCEL_COLORS, EXCEL_COLORS_DARK, useExcelColors, GRID_DIMENSIONS } from '@/src/constants/excelTheme';
import { formatRupee } from '@/src/utils/sheetFormatters';

interface ExcelCellProps {
  value?: number;
  note?: string;
  isSelected?: boolean;
  onPress?: () => void;
  width?: number;
  height?: number;
  isDateCell?: boolean;
  dateText?: string;
  isTotalCell?: boolean;
  isRowNumber?: boolean;
  rowNumberText?: string | number;
  isColLetter?: boolean;
  colLetterText?: string;
  hasDividerRight?: boolean;
  currencySymbol?: string;
}

export const ExcelCell: React.FC<ExcelCellProps> = ({
  value,
  note,
  isSelected,
  onPress,
  width = GRID_DIMENSIONS.cardColWidth,
  height = GRID_DIMENSIONS.rowHeight,
  isDateCell,
  dateText,
  isTotalCell,
  isRowNumber,
  rowNumberText,
  isColLetter,
  colLetterText,
  hasDividerRight,
  currencySymbol = '₹',
}) => {
  const C = useExcelColors();
  const styles = getStyles(C);
  if (isColLetter) {
    return (
      <View
        style={[
          styles.colLetterCell,
          { width, height: GRID_DIMENSIONS.colHeaderHeight },
          hasDividerRight && styles.dividerRight,
        ]}
      >
        <Text style={styles.colLetterText}>{colLetterText}</Text>
      </View>
    );
  }

  if (isRowNumber) {
    return (
      <View
        style={[
          styles.rowNumberCell,
          { width: GRID_DIMENSIONS.rowNumberWidth, height },
        ]}
      >
        <Text style={styles.rowNumberText}>{rowNumberText}</Text>
      </View>
    );
  }

  if (isDateCell) {
    return (
      <View
        style={[
          styles.dateCell,
          { width: GRID_DIMENSIONS.dateColWidth, height },
          isSelected && styles.selectedDateCell,
        ]}
      >
        <Text style={styles.dateText}>{dateText}</Text>
      </View>
    );
  }

  if (isTotalCell) {
    const formatted = formatRupee(value, true, currencySymbol);
    return (
      <View
        style={[
          styles.totalCell,
          { width, height: GRID_DIMENSIONS.totalsHeight },
          hasDividerRight && styles.dividerRight,
        ]}
      >
        {/* Iconic Excel Green Corner Triangle */}
        <View style={styles.greenTriangle} />
        <Text style={styles.totalCellText} numberOfLines={1} adjustsFontSizeToFit>
          {formatted}
        </Text>
      </View>
    );
  }

  const hasValue = value !== undefined && value > 0;
  const formattedVal = hasValue ? formatRupee(value, true, currencySymbol) : '';

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      style={[
        styles.dataCell,
        { width, height },
        hasDividerRight && styles.dividerRight,
        isSelected && styles.selectedCell,
        hasValue && styles.filledCell,
      ]}
    >
      {hasValue && (
        <Text
          style={[styles.cellText, isSelected && styles.selectedCellText]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {formattedVal}
        </Text>
      )}
      {note ? <View style={styles.noteIndicator} /> : null}
    </TouchableOpacity>
  );
};

const getStyles = (C: typeof EXCEL_COLORS) => StyleSheet.create({
  colLetterCell: {
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: '#333333',
    borderBottomWidth: 1,
    borderBottomColor: '#333333',
  },
  colLetterText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  rowNumberCell: {
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: '#BFBFBF',
    borderBottomWidth: 1,
    borderBottomColor: '#BFBFBF',
  },
  rowNumberText: {
    color: '#000000',
    fontSize: 11,
    fontWeight: '700',
  },
  dateCell: {
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderRightWidth: 1,
    borderRightColor: '#BFBFBF',
    borderBottomWidth: 1,
    borderBottomColor: '#BFBFBF',
  },
  selectedDateCell: {
    backgroundColor: C.selectedCellBg,
  },
  dateText: {
    color: '#000000',
    fontSize: 11,
    fontWeight: '700',
  },
  dataCell: {
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingHorizontal: 5,
    borderRightWidth: 1,
    borderRightColor: '#E0E0E0',
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  filledCell: {
    backgroundColor: '#FAFAFA',
  },
  selectedCell: {
    borderColor: C.selectedCellBorder,
    borderWidth: 2,
    backgroundColor: C.selectedCellBg,
    zIndex: 10,
  },
  cellText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#111827',
  },
  selectedCellText: {
    color: C.primary,
  },
  totalCell: {
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingHorizontal: 4,
    borderRightWidth: 1,
    borderRightColor: '#BFBFBF',
    borderBottomWidth: 2,
    borderBottomColor: '#0F3876',
    position: 'relative',
  },
  totalCellText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#000000',
  },
  greenTriangle: {
    position: 'absolute',
    top: 2,
    left: 2,
    width: 0,
    height: 0,
    borderTopWidth: 6,
    borderTopColor: C.excelFormulaGreenCorner,
    borderRightWidth: 6,
    borderRightColor: 'transparent',
  },
  noteIndicator: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 0,
    height: 0,
    borderTopWidth: 5,
    borderTopColor: '#EF4444',
    borderLeftWidth: 5,
    borderLeftColor: 'transparent',
  },
  dividerRight: {
    borderRightWidth: 2,
    borderRightColor: C.axisSbiDivider,
  },
});
