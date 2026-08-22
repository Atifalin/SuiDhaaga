import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SheetCreditCard } from '@/src/types/sheet';
import { EXCEL_COLORS, GRID_DIMENSIONS } from '@/src/constants/excelTheme';

interface ExcelHeadersProps {
  cards: SheetCreditCard[];
}

export const ExcelHeaders: React.FC<ExcelHeadersProps> = ({ cards }) => {
  const colWidth = GRID_DIMENSIONS.cardColWidth;

  // Group cards by bank to compute bank spans
  const bankSpans = useMemo(() => {
    const spans: { bank: string; count: number; width: number; isLastInBank: boolean }[] = [];
    if (cards.length === 0) return spans;

    let currentBank = cards[0].bank;
    let count = 0;

    cards.forEach((c, idx) => {
      if (c.bank === currentBank) {
        count++;
      } else {
        spans.push({ bank: currentBank, count, width: count * colWidth, isLastInBank: true });
        currentBank = c.bank;
        count = 1;
      }
    });

    spans.push({ bank: currentBank, count, width: count * colWidth, isLastInBank: false });
    return spans;
  }, [cards, colWidth]);

  // Group cards by variant to compute variant spans
  const variantSpans = useMemo(() => {
    const spans: { variant: string; bank: string; count: number; width: number; isBankBoundary: boolean }[] = [];
    if (cards.length === 0) return spans;

    let currentVariant = cards[0].variant;
    let currentBank = cards[0].bank;
    let count = 0;

    cards.forEach((c, idx) => {
      if (c.variant === currentVariant && c.bank === currentBank) {
        count++;
      } else {
        const isBankBoundary = c.bank !== currentBank;
        spans.push({ variant: currentVariant, bank: currentBank, count, width: count * colWidth, isBankBoundary });
        currentVariant = c.variant;
        currentBank = c.bank;
        count = 1;
      }
    });

    spans.push({ variant: currentVariant, bank: currentBank, count, width: count * colWidth, isBankBoundary: false });
    return spans;
  }, [cards, colWidth]);

  // Helper to check if card is at the right edge of a bank group
  const isBankBoundaryCard = (index: number) => {
    if (index === cards.length - 1) return false;
    return cards[index].bank !== cards[index + 1].bank;
  };

  return (
    <View style={styles.container}>
      {/* Excel Column Letters: B, C, D, ... */}
      <View style={styles.row}>
        {cards.map((card, idx) => (
          <View
            key={`col-letter-${card.id}`}
            style={[
              styles.colLetterCell,
              { width: colWidth, height: GRID_DIMENSIONS.colHeaderHeight },
              isBankBoundaryCard(idx) && styles.dividerRight,
            ]}
          >
            <Text style={styles.colLetterText}>{card.colLetter}</Text>
          </View>
        ))}
      </View>

      {/* Row 1: Bank Groups (AXIS, SBI, etc.) */}
      <View style={[styles.row, { height: GRID_DIMENSIONS.headerBankHeight }]}>
        {bankSpans.map((bSpan, idx) => (
          <View
            key={`bank-${bSpan.bank}-${idx}`}
            style={[
              styles.bankCell,
              { width: bSpan.width },
              idx < bankSpans.length - 1 && styles.dividerRight,
            ]}
          >
            <Text style={styles.bankText}>{bSpan.bank}</Text>
          </View>
        ))}
      </View>

      {/* Row 2: Card Variants */}
      <View style={[styles.row, { height: GRID_DIMENSIONS.headerVariantHeight }]}>
        {variantSpans.map((vSpan, idx) => (
          <View
            key={`variant-${vSpan.variant}-${idx}`}
            style={[
              styles.variantCell,
              { width: vSpan.width },
              vSpan.isBankBoundary && styles.dividerRight,
            ]}
          >
            <Text style={styles.variantText} numberOfLines={1} adjustsFontSizeToFit>
              {vSpan.variant}
            </Text>
          </View>
        ))}
      </View>

      {/* Row 3: Cardholder Names */}
      <View style={[styles.row, { height: GRID_DIMENSIONS.headerHolderHeight }]}>
        {cards.map((card, idx) => (
          <View
            key={`holder-${card.id}`}
            style={[
              styles.holderCell,
              {
                width: colWidth,
                backgroundColor: card.holderBgColor || '#FFFFFF',
              },
              isBankBoundaryCard(idx) && styles.dividerRight,
            ]}
          >
            <Text
              style={[
                styles.holderText,
                card.holderBgColor === '#FFE7D0' && styles.holderTextPeach,
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {card.holder}
            </Text>
          </View>
        ))}
      </View>

      {/* Row 4: Card Type (Primary / Add-on) */}
      <View style={[styles.row, { height: GRID_DIMENSIONS.headerTypeHeight }]}>
        {cards.map((card, idx) => {
          const isPrimary = card.type === 'Primary';
          return (
            <View
              key={`type-${card.id}`}
              style={[
                styles.typeCell,
                {
                  width: colWidth,
                  backgroundColor: isPrimary
                    ? EXCEL_COLORS.primaryGreenBg
                    : EXCEL_COLORS.addonMintBg,
                },
                isBankBoundaryCard(idx) && styles.dividerRight,
              ]}
            >
              <Text
                style={[
                  styles.typeText,
                  {
                    color: isPrimary
                      ? EXCEL_COLORS.primaryGreenText
                      : EXCEL_COLORS.addonMintText,
                  },
                ]}
              >
                {card.type}
              </Text>
            </View>
          );
        })}
      </View>

      {/* Row 5: Card Last 4 Digits */}
      <View style={[styles.row, { height: GRID_DIMENSIONS.headerLast4Height }]}>
        {cards.map((card, idx) => (
          <View
            key={`last4-${card.id}`}
            style={[
              styles.last4Cell,
              { width: colWidth },
              isBankBoundaryCard(idx) && styles.dividerRight,
            ]}
          >
            <Text style={styles.last4Text}>{card.last4 || ''}</Text>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
  },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: EXCEL_COLORS.cellBorder,
  },
  colLetterCell: {
    backgroundColor: EXCEL_COLORS.columnHeaderBg,
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: EXCEL_COLORS.columnHeaderBorder,
  },
  colLetterText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#4B5563',
  },
  dividerRight: {
    borderRightWidth: 2,
    borderRightColor: EXCEL_COLORS.axisSbiDivider,
  },
  bankCell: {
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: EXCEL_COLORS.cellBorder,
  },
  bankText: {
    fontSize: 14,
    fontWeight: '800',
    color: EXCEL_COLORS.bankAxisHeader,
    letterSpacing: 1.5,
  },
  variantCell: {
    backgroundColor: EXCEL_COLORS.variantHeaderBg,
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: EXCEL_COLORS.variantHeaderBorder,
    paddingHorizontal: 4,
  },
  variantText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#000000',
    textAlign: 'center',
  },
  holderCell: {
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: EXCEL_COLORS.cellBorder,
    paddingHorizontal: 3,
  },
  holderText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#000000',
    textAlign: 'center',
  },
  holderTextPeach: {
    color: '#92400E',
  },
  typeCell: {
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: EXCEL_COLORS.cellBorder,
  },
  typeText: {
    fontSize: 10,
    fontWeight: '700',
    fontStyle: 'italic',
  },
  last4Cell: {
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: EXCEL_COLORS.cellBorder,
  },
  last4Text: {
    fontSize: 10,
    fontStyle: 'italic',
    color: '#374151',
    fontWeight: '600',
  },
});
