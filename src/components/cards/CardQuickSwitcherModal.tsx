import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  TouchableOpacity,
  FlatList,
  Dimensions,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';

import { Card } from '@/src/types';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { IconCreditCard } from '@/src/components/common/Icons';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

interface CardQuickSwitcherModalProps {
  visible: boolean;
  cards: Card[];
  selectedCardId?: string;
  onSelectCard: (index: number, card: Card) => void;
  onClose: () => void;
  currencySymbol?: string;
}

export function CardQuickSwitcherModal({
  visible,
  cards,
  selectedCardId,
  onSelectCard,
  onClose,
  currencySymbol = '₹',
}: CardQuickSwitcherModalProps) {
  const theme = useAppTheme();
  const styles = getStyles(theme);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredCards = useMemo(() => {
    if (!searchQuery.trim()) return cards;
    const q = searchQuery.toLowerCase().trim();
    return cards.filter(
      (c) =>
        c.bankName.toLowerCase().includes(q) ||
        c.cardName.toLowerCase().includes(q) ||
        (c.lastFourDigits && c.lastFourDigits.includes(q))
    );
  }, [cards, searchQuery]);

  const handleCardPress = (card: Card) => {
    Haptics.selectionAsync();
    const originalIndex = cards.findIndex((c) => c.id === card.id);
    if (originalIndex !== -1) {
      onSelectCard(originalIndex, card);
    }
    setSearchQuery('');
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />

        <View style={styles.sheetContainer}>
          {/* Handle bar */}
          <View style={styles.handleBar} />

          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Your Wallet</Text>
              <Text style={styles.subtitle}>{cards.length} cards available</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Search Bar */}
          <View style={styles.searchContainer}>
            <Text style={styles.searchIcon}>🔍</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Search by bank, card name, or ••4 digits"
              placeholderTextColor={theme.colors.textTertiary}
              value={searchQuery}
              onChangeText={setSearchQuery}
              clearButtonMode="while-editing"
              autoCorrect={false}
            />
            {searchQuery.length > 0 && Platform.OS === 'android' && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Text style={styles.clearText}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Card List */}
          <FlatList
            data={filteredCards}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const isSelected = item.id === selectedCardId;
              const gradStart = item.appearance?.gradientStart || theme.colors.primary;
              const gradEnd = item.appearance?.gradientEnd || theme.colors.primary;

              return (
                <TouchableOpacity
                  style={[styles.cardItem, isSelected && styles.cardItemActive]}
                  onPress={() => handleCardPress(item)}
                  activeOpacity={0.7}
                >
                  {/* Mini Card Preview */}
                  <LinearGradient
                    colors={[gradStart, gradEnd]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.miniCard}
                  >
                    <View style={styles.miniCardTop}>
                      <Text style={styles.miniBankName} numberOfLines={1}>
                        {item.bankName}
                      </Text>
                    </View>
                    <Text style={styles.miniLastFour}>
                      •• {item.lastFourDigits || '••••'}
                    </Text>
                  </LinearGradient>

                  {/* Card Details */}
                  <View style={styles.cardInfo}>
                    <Text style={styles.cardItemName} numberOfLines={1}>
                      {item.bankName} {item.cardName}
                    </Text>
                    <View style={styles.cardItemMeta}>
                      <Text style={styles.cardTypeBadge}>
                        {item.isPrimary ? 'Primary' : 'Add-on'}
                      </Text>
                      {item.billingDate && (
                        <Text style={styles.cardCycleText}>
                          Bill: {item.billingDate}th
                        </Text>
                      )}
                    </View>
                  </View>

                  {/* Selection Indicator */}
                  <View style={styles.selectionCol}>
                    {isSelected ? (
                      <View style={styles.activeCheckPill}>
                        <Text style={styles.activeCheckText}>Active</Text>
                      </View>
                    ) : (
                      <Text style={styles.switchChevron}>›</Text>
                    )}
                  </View>
                </TouchableOpacity>
              );
            }}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <IconCreditCard size={32} color={theme.colors.textTertiary} />
                <Text style={styles.emptyTitle}>No matching cards</Text>
                <Text style={styles.emptySubtitle}>Try a different search keyword</Text>
              </View>
            }
          />
        </View>
      </View>
    </Modal>
  );
}

const getStyles = (theme: AppTheme) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: 'rgba(0, 0, 0, 0.45)',
    },
    backdrop: {
      flex: 1,
    },
    sheetContainer: {
      backgroundColor: theme.colors.glassStrong,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      maxHeight: SCREEN_HEIGHT * 0.78,
      minHeight: SCREEN_HEIGHT * 0.45,
      paddingTop: 12,
      paddingBottom: Platform.OS === 'ios' ? 36 : 24,
      ...theme.shadows.lg,
    },
    handleBar: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.colors.border,
      alignSelf: 'center',
      marginBottom: 12,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: theme.spacing['2xl'],
      marginBottom: theme.spacing.md,
    },
    title: {
      fontSize: theme.typography.sizes.lg,
      fontWeight: '700',
      color: theme.colors.text,
    },
    subtitle: {
      fontSize: theme.typography.sizes.xs,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    closeBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: theme.colors.background,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    closeBtnText: {
      fontSize: 14,
      color: theme.colors.textSecondary,
      fontWeight: '600',
    },
    searchContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.colors.background,
      marginHorizontal: theme.spacing['2xl'],
      borderRadius: theme.radii.xl,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: Platform.OS === 'ios' ? 10 : 6,
      borderWidth: 1,
      borderColor: theme.colors.border,
      marginBottom: theme.spacing.md,
    },
    searchIcon: {
      fontSize: 14,
      marginRight: 8,
      opacity: 0.6,
    },
    searchInput: {
      flex: 1,
      fontSize: theme.typography.sizes.sm,
      color: theme.colors.text,
    },
    clearText: {
      fontSize: 14,
      color: theme.colors.textTertiary,
      paddingHorizontal: 6,
    },
    listContent: {
      paddingHorizontal: theme.spacing['2xl'],
      paddingBottom: theme.spacing.xl,
    },
    cardItem: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: theme.spacing.md,
      paddingHorizontal: theme.spacing.md,
      borderRadius: theme.radii.lg,
      marginBottom: theme.spacing.sm,
      backgroundColor: theme.colors.background,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    cardItemActive: {
      backgroundColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
      borderColor: theme.colors.primary,
    },
    miniCard: {
      width: 58,
      height: 38,
      borderRadius: 6,
      padding: 4,
      justifyContent: 'space-between',
      marginRight: theme.spacing.md,
      ...theme.shadows.sm,
    },
    miniCardTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    miniBankName: {
      fontSize: 8,
      fontWeight: '700',
      color: '#FFFFFF',
      textTransform: 'uppercase',
    },
    miniLastFour: {
      fontSize: 8,
      fontWeight: '600',
      color: 'rgba(255, 255, 255, 0.9)',
      letterSpacing: 0.5,
    },
    cardInfo: {
      flex: 1,
      marginRight: theme.spacing.sm,
    },
    cardItemName: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: '600',
      color: theme.colors.text,
      marginBottom: 3,
    },
    cardItemMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    cardTypeBadge: {
      fontSize: 9,
      fontWeight: '700',
      color: theme.colors.textTertiary,
      textTransform: 'uppercase',
    },
    cardCycleText: {
      fontSize: 10,
      color: theme.colors.textSecondary,
    },
    selectionCol: {
      alignItems: 'flex-end',
      justifyContent: 'center',
    },
    activeCheckPill: {
      backgroundColor: theme.colors.primary,
      borderRadius: theme.radii.full,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    activeCheckText: {
      fontSize: 10,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    switchChevron: {
      fontSize: 18,
      color: theme.colors.textTertiary,
      fontWeight: '700',
    },
    emptyContainer: {
      paddingVertical: theme.spacing['3xl'],
      alignItems: 'center',
      gap: 6,
    },
    emptyTitle: {
      fontSize: theme.typography.sizes.sm,
      fontWeight: '600',
      color: theme.colors.text,
      marginTop: 4,
    },
    emptySubtitle: {
      fontSize: 11,
      color: theme.colors.textSecondary,
    },
  });
