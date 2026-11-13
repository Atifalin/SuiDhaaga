import React, { useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { SheetCycle, SheetCreditCard } from '@/src/types/sheet';
import { ExcelLeftHeader } from './ExcelLeftHeader';
import { ExcelHeaders } from './ExcelHeaders';
import { ExcelCell } from './ExcelCell';
import { EXCEL_COLORS, EXCEL_COLORS_DARK, useExcelColors, GRID_DIMENSIONS } from '@/src/constants/excelTheme';

interface ExcelSheetProps {
  activeCycle: SheetCycle;
  cards: SheetCreditCard[];
  selectedCell: { date: string; cardId: string; rowIndex: number; colIndex: number } | null;
  currencySymbol?: string;
  onCellPress: (date: string, cardId: string, rowIndex: number, colIndex: number) => void;
}

export const ExcelSheet: React.FC<ExcelSheetProps> = ({
  activeCycle,
  cards,
  selectedCell,
  currencySymbol = '₹',
  onCellPress,
}) => {
  const C = useExcelColors();
  const styles = getStyles(C);
  // Horizontal Scroll Refs for header, body, and totals
  const headerHScrollRef = useRef<ScrollView>(null);
  const bodyHScrollRef = useRef<ScrollView>(null);
  const totalsHScrollRef = useRef<ScrollView>(null);

  const isSyncingHScroll = useRef(false);

  // Sync Horizontal Scrolling across Headers, Data Grid, and Totals Row
  const handleHorizontalScroll = (event: NativeSyntheticEvent<NativeScrollEvent>, source: 'body' | 'header' | 'totals') => {
    if (isSyncingHScroll.current) return;
    isSyncingHScroll.current = true;
    const scrollX = event.nativeEvent.contentOffset.x;

    if (source !== 'header') {
      headerHScrollRef.current?.scrollTo({ x: scrollX, animated: false });
    }
    if (source !== 'body') {
      bodyHScrollRef.current?.scrollTo({ x: scrollX, animated: false });
    }
    if (source !== 'totals') {
      totalsHScrollRef.current?.scrollTo({ x: scrollX, animated: false });
    }

    setTimeout(() => {
      isSyncingHScroll.current = false;
    }, 30);
  };

  const cycleDates = useMemo(() => {
    return Array.isArray(activeCycle?.dates) ? activeCycle.dates : [];
  }, [activeCycle?.dates]);

  const cycleData = useMemo(() => {
    return activeCycle?.data && typeof activeCycle.data === 'object' ? activeCycle.data : {};
  }, [activeCycle?.data]);

  const safeCards = useMemo(() => {
    return Array.isArray(cards) ? cards : [];
  }, [cards]);

  // Column Totals Calculation
  const columnTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    safeCards.forEach((c) => (totals[c.id] = 0));

    cycleDates.forEach((date) => {
      const row = cycleData[date] || {};
      safeCards.forEach((card) => {
        const cell = row[card.id];
        if (cell?.amount) {
          totals[card.id] += cell.amount;
        }
      });
    });

    return totals;
  }, [cycleDates, cycleData, safeCards]);

  const rowNumWidth = GRID_DIMENSIONS.rowNumberWidth;
  const dateColWidth = GRID_DIMENSIONS.dateColWidth;
  const cardColWidth = GRID_DIMENSIONS.cardColWidth;

  const totalGridWidth = safeCards.length * cardColWidth;

  const isBankBoundaryCard = (index: number) => {
    if (index === safeCards.length - 1) return false;
    return safeCards[index]?.bank !== safeCards[index + 1]?.bank;
  };

  return (
    <View style={styles.container}>
      {/* 1. TOP HEADER SECTION (FROZEN VERTICALLY) */}
      <View style={styles.headerRow}>
        {/* Top-Left Frozen Corner (Rows 1-5 for Col A) */}
        <ExcelLeftHeader />

        {/* Top-Right Frozen Headers (Rows 1-5 for Cols B..) */}
        <ScrollView
          ref={headerHScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={(e) => handleHorizontalScroll(e, 'header')}
          style={styles.headersHScroll}
        >
          <ExcelHeaders cards={safeCards} />
        </ScrollView>
      </View>

      {/* 2. MIDDLE SCROLLABLE DATA BODY (SINGLE VERTICAL SCROLLVIEW) */}
      <ScrollView
        style={styles.bodyScrollView}
        showsVerticalScrollIndicator={true}
        bounces={false}
      >
        <View style={styles.bodyRow}>
          {/* Left Column: Row Numbers + Dates (Rows 6..) */}
          <View style={{ width: rowNumWidth + dateColWidth }}>
            {cycleDates.map((date, index) => {
              const rowNumber = index + 6;
              const isSelectedDate = selectedCell?.date === date;
              return (
                <View key={`left-row-${date}`} style={styles.dataRow}>
                  {/* Row Number */}
                  <ExcelCell
                    isRowNumber
                    rowNumberText={rowNumber}
                    height={GRID_DIMENSIONS.rowHeight}
                  />
                  {/* Date Cell */}
                  <ExcelCell
                    isDateCell
                    dateText={date}
                    isSelected={isSelectedDate}
                    height={GRID_DIMENSIONS.rowHeight}
                  />
                </View>
              );
            })}
          </View>

          {/* Right Data Grid: Cols for each Date */}
          <ScrollView
            ref={bodyHScrollRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={(e) => handleHorizontalScroll(e, 'body')}
            style={styles.bodyHScroll}
          >
            <View style={{ width: Math.max(totalGridWidth, 100) }}>
              {cycleDates.map((date, rowIndex) => {
                const rowData = cycleData[date] || {};

                return (
                  <View key={`data-row-${date}`} style={styles.dataRow}>
                    {safeCards.map((card, colIndex) => {
                      const cell = rowData[card.id];
                      const isSelected =
                        selectedCell?.date === date && selectedCell?.cardId === card.id;

                      return (
                        <ExcelCell
                          key={`cell-${date}-${card.id}`}
                          value={cell?.amount}
                          note={cell?.note}
                          isSelected={isSelected}
                          hasDividerRight={isBankBoundaryCard(colIndex)}
                          width={cardColWidth}
                          height={GRID_DIMENSIONS.rowHeight}
                          currencySymbol={currencySymbol}
                          onPress={() => onCellPress(date, card.id, rowIndex, colIndex)}
                        />
                      );
                    })}
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </ScrollView>

      {/* 3. BOTTOM TOTALS SECTION (FROZEN VERTICALLY) */}
      <View style={styles.totalsRow}>
        {/* Total Label Corner */}
        <View style={styles.totalsLeftCorner}>
          <ExcelCell
            isRowNumber
            rowNumberText={cycleDates.length + 6}
            height={GRID_DIMENSIONS.totalsHeight}
          />
          <View
            style={[
              styles.totalsLabelCell,
              { width: dateColWidth, height: GRID_DIMENSIONS.totalsHeight },
            ]}
          >
            <Text style={styles.totalsLabelText}>TOTAL</Text>
          </View>
        </View>

        {/* Totals Columns */}
        <ScrollView
          ref={totalsHScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={(e) => handleHorizontalScroll(e, 'totals')}
          style={styles.totalsHScroll}
        >
          <View style={[styles.dataRow, { width: Math.max(totalGridWidth, 100) }]}>
            {safeCards.map((card, colIndex) => {
              const total = columnTotals[card.id] || 0;
              return (
                <ExcelCell
                  key={`total-${card.id}`}
                  isTotalCell
                  value={total}
                  hasDividerRight={isBankBoundaryCard(colIndex)}
                  width={cardColWidth}
                  height={GRID_DIMENSIONS.totalsHeight}
                  currencySymbol={currencySymbol}
                />
              );
            })}
          </View>
        </ScrollView>
      </View>
    </View>
  );
};

const getStyles = (C: typeof EXCEL_COLORS) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  headerRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: C.cellBorderDarker,
  },
  headersHScroll: {
    flex: 1,
  },
  bodyScrollView: {
    flex: 1,
  },
  bodyRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
  },
  bodyHScroll: {
    flex: 1,
  },
  dataRow: {
    flexDirection: 'row',
    height: GRID_DIMENSIONS.rowHeight,
  },
  totalsRow: {
    flexDirection: 'row',
    height: GRID_DIMENSIONS.totalsHeight,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 2,
    borderTopColor: '#000000',
    borderBottomWidth: 2,
    borderBottomColor: '#0F3876',
    zIndex: 30,
    elevation: 8,
  },
  totalsLeftCorner: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRightWidth: 1,
    borderRightColor: C.cellBorderDarker,
  },
  totalsLabelCell: {
    justifyContent: 'center',
    paddingHorizontal: 8,
    backgroundColor: '#FFFFFF',
  },
  totalsLabelText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#000000',
    letterSpacing: 0.8,
  },
  totalsHScroll: {
    flex: 1,
  },
});
