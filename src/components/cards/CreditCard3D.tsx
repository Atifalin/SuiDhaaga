import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { Card } from '@/src/types';
import { useSettingsStore } from '@/src/store/settings';
import { useCardsStore } from '@/src/store/cards';
import { useTransactionsStore } from '@/src/store/transactions';
import { useStatementsStore } from '@/src/store/statements';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';

interface CreditCard3DProps {
  card: Card;
  interactive?: boolean;
  width?: number;
}

export function CreditCard3D({ card, width: propWidth }: CreditCard3DProps) {
  const width = propWidth || 350;
  const height = width * 0.63; // Standard credit card aspect ratio ~1.58
  const scale = width / 380;
  
  const theme = useAppTheme();
  const styles = getStyles(theme, scale);
  const { settings } = useSettingsStore();
  const { cards } = useCardsStore();
  const { transactions } = useTransactionsStore();
  const { getStatementBalanceForCard } = useStatementsStore();

  const spentThisMonth = useMemo(() => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    
    return transactions
      .filter(t => t.cardId === card.id && !t.isDeleted)
      .filter(t => {
        const d = new Date(t.transactionDate);
        return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
      })
      .reduce((sum, t) => sum + t.amount, 0);
  }, [transactions, card.id]);

  const statementBalance = useMemo(() => {
    return getStatementBalanceForCard(card, cards, transactions);
  }, [card, cards, transactions, getStatementBalanceForCard]);

  return (
    <View style={[styles.container, { width, height }]}>
      {/* Base Gradient */}
      <LinearGradient
        colors={[card.appearance?.gradientStart || theme.colors.primary, card.appearance?.gradientEnd || theme.colors.primaryDark]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[StyleSheet.absoluteFill, styles.cardBackground]}
      />
      
      {/* Glossy reflection layer */}
      <View style={styles.glossyContainer}>
        <View style={styles.shine}>
          <LinearGradient
            colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.2)', 'rgba(255,255,255,0)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </View>
      </View>

      <View style={styles.content}>
        <View style={styles.header}>
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={[styles.bankName, { color: card.appearance?.textColor || '#fff' }]}>
                {card.bankName}
              </Text>
              {!card.isPrimary && (
                <View style={[styles.addonBadge, { borderColor: card.appearance?.textColor || '#fff' }]}>
                  <Text style={[styles.addonBadgeText, { color: card.appearance?.textColor || '#fff' }]}>ADD-ON</Text>
                </View>
              )}
            </View>
          </View>
        </View>

        <View style={styles.middleContainer}>
          <View style={styles.balanceCol}>
            <Text style={[styles.spentLabel, { color: card.appearance?.textColor || '#fff' }]}>
              This Month
            </Text>
            <Text style={[styles.spentAmount, { color: card.appearance?.textColor || '#fff' }]}>
              {settings.currency}{spentThisMonth.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
            </Text>
          </View>
          <View style={[styles.balanceDivider, { backgroundColor: card.appearance?.textColor || '#fff' }]} />
          <View style={styles.balanceCol}>
            <Text style={[styles.spentLabel, { color: card.appearance?.textColor || '#fff' }]}>
              Statement
            </Text>
            <Text style={[styles.spentAmount, { color: card.appearance?.textColor || '#fff' }]}>
              {settings.currency}{statementBalance.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
            </Text>
          </View>
        </View>

        <View style={styles.footer}>
          <View style={styles.cardInfo}>
            <Text numberOfLines={1} style={[styles.cardName, { color: card.appearance?.textColor || '#fff' }]}>
              {card.cardName}
            </Text>
            <View style={styles.cardNumberContainer}>
              <Text style={[styles.dot, { color: card.appearance?.textColor || '#fff' }]}>••••</Text>
              <Text style={[styles.dot, { color: card.appearance?.textColor || '#fff' }]}>••••</Text>
              <Text style={[styles.dot, { color: card.appearance?.textColor || '#fff' }]}>••••</Text>
              <Text style={[styles.lastFour, { color: card.appearance?.textColor || '#fff' }]}>
                {card.lastFourDigits}
              </Text>
            </View>
          </View>
          
          <View style={styles.networkLogo}>
            <Text style={{color: card.appearance?.textColor || '#fff', fontWeight: 'bold'}}>{card.network.toUpperCase()}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const getStyles = (theme: AppTheme, scale: number) => StyleSheet.create({
  container: {
    borderRadius: 20,
    overflow: 'hidden',
    ...theme.shadows.lg,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
  cardBackground: {
    borderRadius: 20,
  },
  glossyContainer: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  shine: {
    width: 100,
    height: '200%',
    position: 'absolute',
    top: '-50%',
    left: '30%',
    transform: [{ rotate: '25deg' }],
  },
  content: {
    flex: 1,
    paddingHorizontal: Math.round(18 * scale),
    paddingVertical: Math.round(14 * scale),
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  bankName: {
    fontSize: Math.max(Math.round(17 * scale), 13),
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  addonBadge: {
    marginLeft: 6,
    paddingHorizontal: Math.round(5 * scale),
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
  },
  addonBadgeText: {
    fontSize: Math.max(Math.round(9 * scale), 8),
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  middleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 2,
    marginTop: Math.max(Math.round(2 * scale), 0),
  },
  balanceCol: {
    flex: 1,
  },
  balanceDivider: {
    width: 1,
    height: Math.max(Math.round(24 * scale), 18),
    opacity: 0.25,
    marginHorizontal: Math.round(10 * scale),
  },
  spentLabel: {
    fontSize: Math.max(Math.round(9 * scale), 8),
    opacity: 0.8,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 1,
  },
  spentAmount: {
    fontSize: Math.max(Math.round(18 * scale), 14),
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  cardInfo: {
    flex: 1,
  },
  cardName: {
    fontSize: Math.max(Math.round(13 * scale), 10),
    fontWeight: '500',
    opacity: 0.9,
    marginBottom: 2,
    letterSpacing: 0.3,
  },
  cardNumberContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Math.max(Math.round(6 * scale), 4),
  },
  dot: {
    fontSize: Math.max(Math.round(10 * scale), 8),
    letterSpacing: 1.5,
    opacity: 0.7,
  },
  lastFour: {
    fontSize: Math.max(Math.round(15 * scale), 11),
    fontWeight: '600',
    letterSpacing: 1.5,
  },
  networkLogo: {
    marginLeft: Math.round(12 * scale),
    alignItems: 'center',
    justifyContent: 'center',
  }
});
