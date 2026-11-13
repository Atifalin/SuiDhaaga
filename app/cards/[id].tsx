import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/src/components/ui';

import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useCardsStore } from '@/src/store/cards';
import { useTransactionsStore } from '@/src/store/transactions';
import { useSettingsStore } from '@/src/store/settings';
import { CreditCard3D } from '@/src/components/cards/CreditCard3D';

export default function CardDetailScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  
  const { cards, removeCard } = useCardsStore();
  const { summary, loadSummary } = useTransactionsStore();
  const { settings } = useSettingsStore();
  
  const [isDeleting, setIsDeleting] = useState(false);

  const card = cards.find(c => c.id === id);

  // Find parent card if this is an add-on card billed under parent
  const parentCard = card && !card.isPrimary && !card.billedSeparately && card.parentCardId
    ? cards.find(c => c.id === card.parentCardId)
    : null;

  const effectiveBillingDate = parentCard ? parentCard.billingDate : card?.billingDate;
  const effectiveDueDate = parentCard ? parentCard.dueDate : card?.dueDate;

  useEffect(() => {
    if (id) {
      loadSummary(id);
    }
  }, [id, loadSummary]);

  if (!card) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorText}>Card not found</Text>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const handleDelete = () => {
    Alert.alert(
      'Delete Card',
      'Are you sure you want to delete this card? This will also delete all transactions associated with this card. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: async () => {
            setIsDeleting(true);
            try {
              await removeCard(card.id);
              router.back();
            } catch (error) {
              console.error('Failed to delete card:', error);
              Alert.alert('Error', 'Failed to delete card.');
              setIsDeleting(false);
            }
          }
        }
      ]
    );
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title="Card Details" />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.delay(100).duration(500)} style={styles.cardContainer}>
          <CreditCard3D card={card} interactive={true} />
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(200).duration(500)} style={styles.statsContainer}>
          <Text style={styles.sectionTitle}>Spending Summary</Text>
          {parentCard && (
            <Text style={styles.parentNote}>
              ℹ️ Add-on card billed together with {parentCard.bankName} ({parentCard.cardName})
            </Text>
          )}
          <View style={styles.statsGrid}>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Total Spent</Text>
              <Text style={styles.statValue}>{settings.currency}{summary?.totalSpent.toLocaleString() ?? 0}</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Billing Date</Text>
              <Text style={styles.statValue}>{effectiveBillingDate}</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Due Date</Text>
              <Text style={styles.statValue}>{effectiveDueDate}</Text>
            </View>
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(300).duration(500)} style={styles.actionsContainer}>
          <Text style={styles.sectionTitle}>Manage</Text>
          
          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => router.push(`/cards/edit/${card.id}`)}
          >
            <View style={styles.actionIconContainer}>
              <Text style={styles.actionIcon}>✏️</Text>
            </View>
            <View style={styles.actionContent}>
              <Text style={styles.actionTitle}>Edit Card</Text>
              <Text style={styles.actionSubtitle}>Update name, dates, and design</Text>
            </View>
            <Text style={styles.actionChevron}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.actionButton, styles.actionButtonDanger]}
            onPress={handleDelete}
            disabled={isDeleting}
          >
            <View style={[styles.actionIconContainer, styles.actionIconContainerDanger]}>
              <Text style={styles.actionIcon}>🗑️</Text>
            </View>
            <View style={styles.actionContent}>
              <Text style={[styles.actionTitle, styles.actionTitleDanger]}>Delete Card</Text>
              <Text style={styles.actionSubtitle}>Remove this card and its data</Text>
            </View>
          </TouchableOpacity>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.spacing['2xl'],
    backgroundColor: theme.colors.background,
  },
  errorText: {
    fontSize: theme.typography.sizes.lg,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.xl,
  },
  backButton: {
    paddingHorizontal: theme.spacing.xl,
    paddingVertical: theme.spacing.md,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radii.full,
  },
  backButtonText: {
    color: '#FFFFFF',
    fontWeight: theme.typography.weights.semibold as '600',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40 + insets.bottom,
  },
  cardContainer: {
    alignItems: 'center',
    paddingVertical: theme.spacing['2xl'],
    backgroundColor: theme.colors.glass,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    ...theme.shadows.sm,
  },
  statsContainer: {
    padding: theme.spacing['2xl'],
  },
  sectionTitle: {
    fontSize: theme.typography.sizes.sm,
    fontWeight: theme.typography.weights.semibold as '600',
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.lg,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  parentNote: {
    fontSize: theme.typography.sizes.xs,
    color: theme.colors.primary,
    marginBottom: theme.spacing.md,
    backgroundColor: theme.colors.primary + '10',
    padding: theme.spacing.sm,
    borderRadius: theme.radii.sm,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.md,
  },
  statBox: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: theme.colors.glass,
    padding: theme.spacing.lg,
    borderRadius: theme.radii.xl,
    ...theme.shadows.sm,
  },
  statLabel: {
    fontSize: theme.typography.sizes.xs,
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  statValue: {
    fontSize: theme.typography.sizes.lg,
    fontWeight: theme.typography.weights.bold as '700',
    color: theme.colors.text,
  },
  actionsContainer: {
    paddingHorizontal: theme.spacing['2xl'],
    paddingBottom: Math.max(insets.bottom, theme.spacing['2xl']),
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.glass,
    padding: theme.spacing.lg,
    borderRadius: theme.radii.xl,
    marginBottom: theme.spacing.md,
    ...theme.shadows.sm,
  },
  actionButtonDanger: {
    marginTop: theme.spacing.md,
  },
  actionIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.colors.primary + '15',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: theme.spacing.md,
  },
  actionIconContainerDanger: {
    backgroundColor: theme.colors.danger + '15',
  },
  actionIcon: {
    fontSize: 20,
  },
  actionContent: {
    flex: 1,
  },
  actionTitle: {
    fontSize: theme.typography.sizes.md,
    fontWeight: theme.typography.weights.medium as '500',
    color: theme.colors.text,
  },
  actionTitleDanger: {
    color: theme.colors.danger,
  },
  actionSubtitle: {
    fontSize: theme.typography.sizes.xs,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  actionChevron: {
    fontSize: 22,
    color: theme.colors.textTertiary,
    fontWeight: '300',
  }
});
