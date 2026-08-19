import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useStatementsStore } from '@/src/store/statements';
import { useCardsStore } from '@/src/store/cards';
import { useSettingsStore } from '@/src/store/settings';
import { BillingStatement, Card, PaymentStatus } from '@/src/types';
import { PaymentDialog } from '@/src/components/statements/PaymentDialog';

interface DueBadgeInfo {
  text: string;
  backgroundColor: string;
  textColor: string;
}

const getDueDateBadgeInfo = (
  dueDateStr: string,
  paymentStatus: PaymentStatus,
  theme: AppTheme
): DueBadgeInfo => {
  if (paymentStatus === 'paid') {
    return {
      text: 'Paid ✓',
      backgroundColor: theme.isDark ? 'rgba(16, 185, 129, 0.2)' : '#D1FAE5',
      textColor: theme.colors.secondary,
    };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const parts = dueDateStr.split('T')[0].split('-');
  let due = new Date();
  if (parts.length === 3) {
    due = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  } else {
    due = new Date(dueDateStr);
  }
  due.setHours(0, 0, 0, 0);

  const diffMs = due.getTime() - today.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    const daysOverdue = Math.abs(diffDays);
    return {
      text: `Overdue by ${daysOverdue} ${daysOverdue === 1 ? 'day' : 'days'}`,
      backgroundColor: theme.isDark ? 'rgba(239, 68, 68, 0.2)' : '#FEE2E2',
      textColor: theme.colors.danger,
    };
  }

  if (diffDays === 0) {
    return {
      text: 'Due Today',
      backgroundColor: theme.isDark ? 'rgba(245, 158, 11, 0.2)' : '#FEF3C7',
      textColor: theme.colors.warning,
    };
  }

  if (diffDays === 1) {
    return {
      text: 'Due Tomorrow',
      backgroundColor: theme.isDark ? 'rgba(245, 158, 11, 0.2)' : '#FEF3C7',
      textColor: theme.colors.warning,
    };
  }

  return {
    text: `Due in ${diffDays} days`,
    backgroundColor: theme.isDark ? 'rgba(99, 102, 241, 0.15)' : '#EEF2FF',
    textColor: theme.colors.primary,
  };
};

const formatReadableDate = (dateStr: string): string => {
  try {
    const parts = dateStr.split('T')[0].split('-');
    if (parts.length === 3) {
      const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      return d.toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
    return dateStr;
  } catch {
    return dateStr;
  }
};

export function UpcomingBills() {
  const theme = useAppTheme();
  const styles = getStyles(theme);
  const router = useRouter();

  const { statements, loadStatements } = useStatementsStore();
  const { cards } = useCardsStore();
  const { settings } = useSettingsStore();

  const [paymentModalStatement, setPaymentModalStatement] = useState<BillingStatement | null>(null);
  const [isPaymentModalVisible, setIsPaymentModalVisible] = useState<boolean>(false);

  const currency = settings.currency || '₹';

  // Group active statements: Unpaid/Partial
  const { unpaidStatements, displayBills } = useMemo(() => {
    const unpaid: BillingStatement[] = [];

    for (const stmt of statements) {
      if (stmt.paymentStatus === 'unpaid' || stmt.paymentStatus === 'partial') {
        unpaid.push(stmt);
      }
    }

    // Sort unpaid by dueDate ascending (earliest/overdue first)
    unpaid.sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());

    return {
      unpaidStatements: unpaid,
      displayBills: unpaid.slice(0, 3), // Show only top 3 on dashboard
    };
  }, [statements]);

  const handleOpenPayment = (statement: BillingStatement) => {
    setPaymentModalStatement(statement);
    setIsPaymentModalVisible(true);
  };

  const handleClosePayment = () => {
    setIsPaymentModalVisible(false);
    setPaymentModalStatement(null);
  };

  const handlePaymentSuccess = () => {
    loadStatements();
  };

  const handleViewAllStatements = () => {
    router.push('/statements' as any);
  };

  const handleViewStatementDetail = (statementId: string) => {
    router.push(`/statements/${statementId}` as any);
  };

  const selectedCardForModal = useMemo(() => {
    if (!paymentModalStatement) return null;
    return cards.find((c) => c.id === paymentModalStatement.cardId) || null;
  }, [paymentModalStatement, cards]);

  const getAddonSubtitle = (cardId: string): string | null => {
    const primary = cards.find((c) => c.id === cardId);
    if (!primary) return null;

    const addons = cards.filter(
      (c) => !c.isPrimary && !c.billedSeparately && c.parentCardId === primary.id
    );

    if (addons.length === 0) return null;
    if (addons.length === 1) return `+1 add-on (${addons[0].cardName})`;
    return `+${addons.length} add-ons`;
  };

  return (
    <Animated.View entering={FadeInDown.delay(180).duration(500)} style={styles.container}>
      {/* Section Header */}
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <Text style={styles.headerTitle}>Upcoming Bills</Text>
          {unpaidStatements.length > 0 && (
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{unpaidStatements.length}</Text>
            </View>
          )}
        </View>
        <TouchableOpacity
          onPress={handleViewAllStatements}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Text style={styles.viewAllText}>View All ({statements.length}) ›</Text>
        </TouchableOpacity>
      </View>

      {/* Compact Table Card */}
      {unpaidStatements.length === 0 ? (
        <TouchableOpacity
          style={styles.emptyCard}
          onPress={handleViewAllStatements}
          activeOpacity={0.8}
        >
          <View style={styles.emptyContent}>
            <Text style={styles.emptyEmoji}>🎉</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.emptyTitle}>All bills paid up!</Text>
              <Text style={styles.emptySubtitle}>Tap to browse all past statements</Text>
            </View>
            <Text style={styles.emptyChevron}>›</Text>
          </View>
        </TouchableOpacity>
      ) : (
        <View style={styles.tableCard}>
          {displayBills.map((statement, index) => {
            const card = cards.find((c) => c.id === statement.cardId);
            const addonSubtitle = getAddonSubtitle(statement.cardId);
            const badgeInfo = getDueDateBadgeInfo(statement.dueDate, statement.paymentStatus, theme);

            return (
              <TouchableOpacity
                key={statement.id}
                style={[
                  styles.tableRow,
                  index < displayBills.length - 1 && styles.tableRowBorder,
                ]}
                onPress={() => handleViewStatementDetail(statement.id)}
                activeOpacity={0.7}
              >
                {/* Left: Card Accent Dot + Bank & Name */}
                <View style={styles.rowLeftCol}>
                  <View style={styles.cardHeaderInline}>
                    {card && (
                      <View
                        style={[
                          styles.cardDot,
                          { backgroundColor: card.appearance.gradientStart || theme.colors.primary },
                        ]}
                      />
                    )}
                    <Text style={styles.cardNameText} numberOfLines={1}>
                      {card ? `${card.bankName} ${card.cardName}` : 'Card'}
                    </Text>
                    {card?.lastFourDigits && (
                      <Text style={styles.lastFourText}>••{card.lastFourDigits}</Text>
                    )}
                  </View>

                  <View style={styles.rowSubRow}>
                    <View
                      style={[
                        styles.compactBadge,
                        { backgroundColor: badgeInfo.backgroundColor },
                      ]}
                    >
                      <Text style={[styles.compactBadgeText, { color: badgeInfo.textColor }]}>
                        {badgeInfo.text}
                      </Text>
                    </View>
                    {addonSubtitle && (
                      <Text style={styles.addonNoteText} numberOfLines={1}>
                        {addonSubtitle}
                      </Text>
                    )}
                  </View>
                </View>

                {/* Right: Amount & Pay Button */}
                <View style={styles.rowRightCol}>
                  <Text style={styles.amountText}>
                    {currency}
                    {statement.statementAmount.toLocaleString(undefined, {
                      minimumFractionDigits: 0,
                      maximumFractionDigits: 2,
                    })}
                  </Text>

                  <TouchableOpacity
                    style={styles.payBtn}
                    onPress={(e) => {
                      e.stopPropagation();
                      handleOpenPayment(statement);
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.payBtnText}>Pay</Text>
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            );
          })}

          {/* Footer banner if more bills exist */}
          {unpaidStatements.length > 3 && (
            <TouchableOpacity
              style={styles.moreBillsFooter}
              onPress={handleViewAllStatements}
              activeOpacity={0.8}
            >
              <Text style={styles.moreBillsText}>
                + {unpaidStatements.length - 3} more pending bills (Tap to view all)
              </Text>
              <Text style={styles.moreBillsChevron}>›</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Payment Recording Dialog */}
      <PaymentDialog
        visible={isPaymentModalVisible}
        statement={paymentModalStatement}
        card={selectedCardForModal}
        onClose={handleClosePayment}
        onSuccess={handlePaymentSuccess}
      />
    </Animated.View>
  );
}

const getStyles = (theme: AppTheme) =>
  StyleSheet.create({
    container: {
      paddingHorizontal: theme.spacing['2xl'],
      marginBottom: theme.spacing.lg,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: theme.spacing.sm,
    },
    headerTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.sm,
    },
    headerTitle: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: '600',
      color: theme.colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    countBadge: {
      backgroundColor: theme.colors.primary,
      borderRadius: theme.radii.full,
      paddingHorizontal: 6,
      paddingVertical: 1,
      minWidth: 18,
      alignItems: 'center',
      justifyContent: 'center',
    },
    countBadgeText: {
      color: '#FFFFFF',
      fontSize: 10,
      fontWeight: '700',
    },
    viewAllText: {
      fontSize: theme.typography.sizes.xs,
      fontWeight: '600',
      color: theme.colors.primary,
    },
    emptyCard: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radii.lg,
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      ...theme.shadows.sm,
    },
    emptyContent: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    emptyEmoji: {
      fontSize: 20,
    },
    emptyTitle: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: '600',
      color: theme.colors.text,
    },
    emptySubtitle: {
      fontSize: 11,
      color: theme.colors.textSecondary,
      marginTop: 1,
    },
    emptyChevron: {
      fontSize: 18,
      color: theme.colors.textTertiary,
    },
    tableCard: {
      backgroundColor: theme.colors.surface,
      borderRadius: theme.radii.xl,
      borderWidth: 1,
      borderColor: theme.colors.border,
      overflow: 'hidden',
      ...theme.shadows.sm,
    },
    tableRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.md,
    },
    tableRowBorder: {
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    rowLeftCol: {
      flex: 1,
      marginRight: theme.spacing.md,
    },
    cardHeaderInline: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 3,
    },
    cardDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    cardNameText: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: '600',
      color: theme.colors.text,
      flexShrink: 1,
    },
    lastFourText: {
      fontSize: 11,
      color: theme.colors.textTertiary,
    },
    rowSubRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flexWrap: 'wrap',
    },
    compactBadge: {
      borderRadius: 4,
      paddingHorizontal: 5,
      paddingVertical: 1,
    },
    compactBadgeText: {
      fontSize: 10,
      fontWeight: '600',
    },
    addonNoteText: {
      fontSize: 10,
      color: theme.colors.textTertiary,
    },
    rowRightCol: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
    },
    amountText: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: '700',
      color: theme.colors.text,
    },
    payBtn: {
      backgroundColor: theme.colors.primary,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: 4,
      borderRadius: theme.radii.full,
    },
    payBtnText: {
      color: '#FFFFFF',
      fontSize: 11,
      fontWeight: '700',
    },
    moreBillsFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.isDark ? 'rgba(255, 255, 255, 0.03)' : '#F9FAFB',
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: 8,
      borderTopWidth: 1,
      borderTopColor: theme.colors.border,
    },
    moreBillsText: {
      fontSize: 11,
      fontWeight: '600',
      color: theme.colors.primary,
    },
    moreBillsChevron: {
      fontSize: 16,
      color: theme.colors.primary,
    },
  });
