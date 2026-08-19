import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useAnimatedSensor,
  SensorType,
  useAnimatedStyle,
  withSpring,
  interpolate,
} from 'react-native-reanimated';
import Svg, { Path, Rect, Circle } from 'react-native-svg';

import { Card } from '@/src/types';
import { CARD_RATIO, AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useTransactionsStore } from '@/src/store/transactions';
import { useCardsStore } from '@/src/store/cards';
import { useStatementsStore } from '@/src/store/statements';
import { useSettingsStore } from '@/src/store/settings';

interface CreditCard3DProps {
  card: Card;
  width?: number;
  interactive?: boolean;
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const NetworkIcon = ({ network, color, scale = 1 }: { network: string; color: string; scale?: number }) => {
  const iconSize = Math.max(Math.round(18 * scale), 13);
  switch (network.toLowerCase()) {
    case 'visa':
      return <Text style={{ fontSize: iconSize, color, fontWeight: '900', fontStyle: 'italic', letterSpacing: -0.5 }}>VISA</Text>;
    case 'mastercard':
      return (
        <Svg width={Math.round(30 * scale)} height={Math.round(20 * scale)} viewBox="0 0 36 24" fill="none">
          <Circle cx="12" cy="12" r="12" fill="#EB001B" opacity={0.9} />
          <Circle cx="24" cy="12" r="12" fill="#F79E1B" opacity={0.9} />
        </Svg>
      );
    case 'amex':
      return <Text style={{ fontSize: iconSize, color, fontWeight: '900', letterSpacing: -0.5 }}>AMEX</Text>;
    case 'rupay':
      return <Text style={{ fontSize: iconSize, color, fontWeight: '800', fontStyle: 'italic' }}>RuPay</Text>;
    default:
      return <Text style={{ fontSize: iconSize, color }}>💳</Text>;
  }
};

const ContactlessIcon = ({ color, scale = 1 }: { color: string; scale?: number }) => (
  <Svg
    width={Math.round(16 * scale)}
    height={Math.round(20 * scale)}
    viewBox="0 0 20 24"
    fill="none"
    stroke={color}
    strokeWidth="2"
    strokeLinecap="round"
  >
    <Path d="M6 7.5c1.1 1.5 1.1 4.5 0 6" />
    <Path d="M10 5c2.2 2.7 2.2 7.3 0 10" />
    <Path d="M14 2.5c3.3 4 3.3 11 0 15" />
    <Path d="M18 0c4.4 5.2 4.4 14.8 0 20" />
  </Svg>
);

const EmvChip = ({ scale = 1 }: { scale?: number }) => (
  <Svg
    width={Math.round(28 * scale)}
    height={Math.round(20 * scale)}
    viewBox="0 0 36 28"
    fill="none"
  >
    <Rect width="36" height="28" rx="4" fill="#E8D18C" opacity={0.9} />
    <Path d="M12 0v28M24 0v28M0 10h12M24 10h12M0 18h12M24 18h12M12 14h12" stroke="#B89736" strokeWidth="1" />
  </Svg>
);

export function CreditCard3D({ card, width = SCREEN_WIDTH - 48, interactive = true }: CreditCard3DProps) {
  const theme = useAppTheme();
  const height = width / CARD_RATIO;
  const scale = Math.min(Math.max(width / 340, 0.75), 1.25);
  const styles = getStyles(theme, scale);
  
  const { transactions } = useTransactionsStore();
  const { settings } = useSettingsStore();

  const { cards } = useCardsStore();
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

  // Device rotation sensor for subtle 3D effect
  const rotation = useAnimatedSensor(SensorType.ROTATION, { interval: 20 });

  const animatedStyle = useAnimatedStyle(() => {
    if (!interactive) return {};
    
    // Pitch (tilt up/down)
    const pitch = rotation.sensor.value.pitch;
    // Roll (tilt left/right)
    const roll = rotation.sensor.value.roll;

    return {
      transform: [
        { perspective: 1000 },
        { rotateX: withSpring(`${interpolate(pitch, [-Math.PI, Math.PI], [20, -20])}deg`, { damping: 20, stiffness: 90 }) },
        { rotateY: withSpring(`${interpolate(roll, [-Math.PI, Math.PI], [-20, 20])}deg`, { damping: 20, stiffness: 90 }) },
      ],
    };
  });
  
  // Shine effect based on roll
  const shineStyle = useAnimatedStyle(() => {
    if (!interactive) return { opacity: 0.3 };
    const roll = rotation.sensor.value.roll;
    
    const translateX = interpolate(
      roll,
      [-Math.PI / 4, Math.PI / 4],
      [-width, width * 2]
    );

    return {
      transform: [{ translateX }],
    };
  });

  return (
    <Animated.View style={[styles.container, { width, height }, animatedStyle]}>
      {/* Base Gradient */}
      <LinearGradient
        colors={[card.appearance.gradientStart, card.appearance.gradientEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[StyleSheet.absoluteFill, styles.cardBackground]}
      />
      
      {/* Glossy reflection layer */}
      <View style={styles.glossyContainer}>
        <Animated.View style={[styles.shine, shineStyle]}>
          <LinearGradient
            colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.4)', 'rgba(255,255,255,0)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      </View>

      <View style={styles.content}>
        <View style={styles.header}>
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={[styles.bankName, { color: card.appearance.textColor }]}>
                {card.bankName}
              </Text>
              {!card.isPrimary && (
                <View style={[styles.addonBadge, { borderColor: card.appearance.textColor }]}>
                  <Text style={[styles.addonBadgeText, { color: card.appearance.textColor }]}>ADD-ON</Text>
                </View>
              )}
            </View>
            <View style={styles.chipContainer}>
              <EmvChip scale={scale} />
            </View>
          </View>
          <View style={{ opacity: 0.8 }}>
            <ContactlessIcon color={card.appearance.textColor} scale={scale} />
          </View>
        </View>

        <View style={styles.middleContainer}>
          <View style={styles.balanceCol}>
            <Text style={[styles.spentLabel, { color: card.appearance.textColor }]}>
              This Month
            </Text>
            <Text style={[styles.spentAmount, { color: card.appearance.textColor }]}>
              {settings.currency}{spentThisMonth.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
            </Text>
          </View>
          <View style={[styles.balanceDivider, { backgroundColor: card.appearance.textColor }]} />
          <View style={styles.balanceCol}>
            <Text style={[styles.spentLabel, { color: card.appearance.textColor }]}>
              Statement
            </Text>
            <Text style={[styles.spentAmount, { color: card.appearance.textColor }]}>
              {settings.currency}{statementBalance.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
            </Text>
          </View>
        </View>

        <View style={styles.footer}>
          <View style={styles.cardInfo}>
            <Text numberOfLines={1} style={[styles.cardName, { color: card.appearance.textColor }]}>
              {card.cardName}
            </Text>
            <View style={styles.cardNumberContainer}>
              <Text style={[styles.dot, { color: card.appearance.textColor }]}>••••</Text>
              <Text style={[styles.dot, { color: card.appearance.textColor }]}>••••</Text>
              <Text style={[styles.dot, { color: card.appearance.textColor }]}>••••</Text>
              <Text style={[styles.lastFour, { color: card.appearance.textColor }]}>
                {card.lastFourDigits}
              </Text>
            </View>
          </View>
          
          <View style={styles.networkLogo}>
            <NetworkIcon network={card.network} color={card.appearance.textColor} scale={scale} />
          </View>
        </View>
      </View>
    </Animated.View>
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
    left: 0,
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
  chipContainer: {
    marginTop: Math.max(Math.round(6 * scale), 3),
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
