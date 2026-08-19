import React, { useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';

import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useCardsStore } from '@/src/store/cards';
import { Card } from '@/src/types';

export default function ManageCardsScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const { cards, loadCards } = useCardsStore();

  useEffect(() => {
    loadCards();
  }, [loadCards]);

  const primaryCards = cards.filter((c) => c.isPrimary || c.billedSeparately);
  const addonCards = cards.filter((c) => !c.isPrimary && !c.billedSeparately);

  const formatDayOrdinal = (day: number) => {
    if (!day) return '';
    const j = day % 10;
    const k = day % 100;
    if (j === 1 && k !== 11) return `${day}st`;
    if (j === 2 && k !== 12) return `${day}nd`;
    if (j === 3 && k !== 13) return `${day}rd`;
    return `${day}th`;
  };

  const handleEditCard = (card: Card) => {
    Haptics.selectionAsync();
    router.push(`/cards/edit/${card.id}`);
  };

  return (
    <View style={styles.container}>
      <Stack.Screen 
        options={{
          title: 'Manage Cards',
          headerStyle: { backgroundColor: theme.colors.background },
          headerShadowVisible: false,
          headerTintColor: theme.colors.text,
          headerLeft: () => (
            <TouchableOpacity onPress={() => router.back()} style={{ paddingRight: 16 }}>
              <Text style={{ fontSize: 24, color: theme.colors.text }}>←</Text>
            </TouchableOpacity>
          ),
          headerRight: () => (
            <TouchableOpacity onPress={() => router.push('/cards/add')}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: theme.colors.primary }}>+ Add</Text>
            </TouchableOpacity>
          ),
        }} 
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Wallet Stats Strip */}
        <Animated.View entering={FadeInDown.delay(100).duration(400)} style={styles.statsStrip}>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{cards.length}</Text>
            <Text style={styles.statLbl}>Total Cards</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{primaryCards.length}</Text>
            <Text style={styles.statLbl}>Primary</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{addonCards.length}</Text>
            <Text style={styles.statLbl}>Add-ons</Text>
          </View>
        </Animated.View>

        {primaryCards.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>💳</Text>
            <Text style={styles.emptyTitle}>No Cards in Wallet</Text>
            <Text style={styles.emptyText}>Add your credit cards to track balances, billing cycles, and expenses.</Text>
            <TouchableOpacity 
              style={styles.addButton}
              onPress={() => router.push('/cards/add')}
            >
              <Text style={styles.addButtonText}>+ Add Your First Card</Text>
            </TouchableOpacity>
          </View>
        ) : (
          primaryCards.map((primaryCard, index) => {
            const addOnCards = cards.filter((c) => !c.isPrimary && !c.billedSeparately && c.parentCardId === primaryCard.id);

            return (
              <Animated.View 
                key={primaryCard.id} 
                entering={FadeInDown.delay(index * 80).duration(400)}
                style={styles.cardGroup}
              >
                {/* Primary Card Item */}
                <TouchableOpacity 
                  style={styles.cardListItem} 
                  onPress={() => handleEditCard(primaryCard)}
                  activeOpacity={0.8}
                >
                  <LinearGradient
                    colors={[primaryCard.appearance?.gradientStart || '#6366F1', primaryCard.appearance?.gradientEnd || '#4338CA']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.miniThumbnail}
                  >
                    <Text style={styles.miniNetworkText}>
                      {(primaryCard.network || 'card').toUpperCase().slice(0, 4)}
                    </Text>
                  </LinearGradient>
                  
                  <View style={styles.cardListDetails}>
                    <View style={styles.cardTitleRow}>
                      <Text style={styles.cardListBank} numberOfLines={1}>
                        {primaryCard.bankName} {primaryCard.cardName}
                      </Text>
                      <View style={styles.primaryBadge}>
                        <Text style={styles.primaryBadgeText}>Primary</Text>
                      </View>
                    </View>
                    
                    <View style={styles.cardMetaRow}>
                      <Text style={styles.cardLastFour}>••{primaryCard.lastFourDigits}</Text>
                      <Text style={styles.cardMetaDot}>•</Text>
                      <Text style={styles.cardCycleText}>
                        Bill: {formatDayOrdinal(primaryCard.billingDate)} | Due: {formatDayOrdinal(primaryCard.dueDate)}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.chevron}>›</Text>
                </TouchableOpacity>

                {/* Add-on Cards */}
                {addOnCards.length > 0 && (
                  <View style={styles.addonsContainer}>
                    {addOnCards.map((addon) => (
                      <TouchableOpacity 
                        key={addon.id} 
                        style={[styles.cardListItem, styles.addonListItem]}
                        onPress={() => handleEditCard(addon)}
                        activeOpacity={0.8}
                      >
                        <LinearGradient
                          colors={[addon.appearance?.gradientStart || '#EC4899', addon.appearance?.gradientEnd || '#BE185D']}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={[styles.miniThumbnail, styles.miniThumbnailAddon]}
                        >
                          <Text style={styles.miniNetworkText}>ADD</Text>
                        </LinearGradient>

                        <View style={styles.cardListDetails}>
                          <View style={styles.cardTitleRow}>
                            <Text style={styles.cardListBank} numberOfLines={1}>
                              {addon.bankName} {addon.cardName}
                            </Text>
                            <View style={styles.addonBadge}>
                              <Text style={styles.addonBadgeText}>Add-on</Text>
                            </View>
                          </View>
                          
                          <View style={styles.cardMetaRow}>
                            <Text style={styles.cardLastFour}>••{addon.lastFourDigits}</Text>
                            <Text style={styles.cardMetaDot}>•</Text>
                            <Text style={styles.cardCycleText}>
                              Linked to {primaryCard.bankName}
                            </Text>
                          </View>
                        </View>

                        <Text style={styles.chevron}>›</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </Animated.View>
            );
          })
        )}
      </ScrollView>

      {/* Bottom Floating/Sticky Action */}
      <View style={styles.footer}>
        <TouchableOpacity 
          style={styles.footerAddBtn}
          onPress={() => {
            Haptics.selectionAsync();
            router.push('/cards/add');
          }}
          activeOpacity={0.85}
        >
          <Text style={styles.footerAddBtnText}>+ Add New Credit Card</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: theme.spacing['2xl'],
    paddingBottom: 90 + insets.bottom,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.xl,
    paddingVertical: theme.spacing.md,
    marginBottom: theme.spacing.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadows.sm,
  },
  statBox: {
    alignItems: 'center',
    flex: 1,
  },
  statVal: {
    fontSize: theme.typography.sizes.lg,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  statLbl: {
    fontSize: 10,
    color: theme.colors.textTertiary,
    textTransform: 'uppercase',
    marginTop: 2,
    fontWeight: '600',
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: theme.colors.border,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: theme.spacing.xl,
  },
  emptyIcon: {
    fontSize: 56,
    marginBottom: theme.spacing.md,
  },
  emptyTitle: {
    fontSize: theme.typography.sizes.lg,
    fontWeight: '700',
    color: theme.colors.text,
    marginBottom: 4,
  },
  emptyText: {
    fontSize: theme.typography.sizes.sm,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    marginBottom: theme.spacing.xl,
    lineHeight: 20,
  },
  addButton: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: theme.spacing['2xl'],
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radii.full,
  },
  addButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: theme.typography.sizes.sm,
  },
  cardGroup: {
    marginBottom: theme.spacing.lg,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadows.sm,
  },
  cardListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: theme.spacing.lg,
    backgroundColor: theme.colors.surface,
  },
  addonListItem: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
    backgroundColor: theme.isDark ? 'rgba(255, 255, 255, 0.02)' : '#F9FAFB',
    paddingLeft: theme.spacing['3xl'],
  },
  miniThumbnail: {
    width: 52,
    height: 34,
    borderRadius: 7,
    marginRight: theme.spacing.md,
    justifyContent: 'flex-end',
    padding: 3,
  },
  miniThumbnailAddon: {
    width: 42,
    height: 28,
    borderRadius: 6,
  },
  miniNetworkText: {
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '800',
    opacity: 0.85,
  },
  cardListDetails: {
    flex: 1,
    marginRight: theme.spacing.sm,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 3,
  },
  cardListBank: {
    fontSize: theme.typography.sizes.sm,
    fontWeight: '700',
    color: theme.colors.text,
    flexShrink: 1,
  },
  primaryBadge: {
    backgroundColor: theme.isDark ? 'rgba(99, 102, 241, 0.2)' : '#EEF2FF',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  primaryBadgeText: {
    color: theme.colors.primary,
    fontSize: 9,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  addonBadge: {
    backgroundColor: theme.isDark ? 'rgba(236, 72, 153, 0.2)' : '#FDF2F8',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  addonBadgeText: {
    color: '#EC4899',
    fontSize: 9,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  cardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardLastFour: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    fontWeight: '600',
  },
  cardMetaDot: {
    fontSize: 10,
    color: theme.colors.textTertiary,
  },
  cardCycleText: {
    fontSize: 11,
    color: theme.colors.textTertiary,
  },
  chevron: {
    fontSize: 22,
    color: theme.colors.textTertiary,
    fontWeight: '300',
  },
  addonsContainer: {
    backgroundColor: theme.colors.surface,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.surface,
    paddingHorizontal: theme.spacing['2xl'],
    paddingTop: theme.spacing.md,
    paddingBottom: Math.max(insets.bottom, theme.spacing.lg),
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  footerAddBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radii.xl,
    paddingVertical: theme.spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    ...theme.shadows.md,
  },
  footerAddBtnText: {
    color: '#FFFFFF',
    fontSize: theme.typography.sizes.sm,
    fontWeight: '700',
  },
});

