import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { useRouter, useLocalSearchParams, Stack } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';

import { CARD_GRADIENTS, AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useCardsStore } from '@/src/store/cards';
import { CardNetwork, CardAppearance } from '@/src/types';
import { CreditCard3D } from '@/src/components/cards/CreditCard3D';

export default function EditCardScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { cards, updateCard, removeCard } = useCardsStore();
  
  const card = cards.find(c => c.id === id);

  const [bankName, setBankName] = useState('');
  const [cardName, setCardName] = useState('');
  const [lastFour, setLastFour] = useState('');
  const [network, setNetwork] = useState<CardNetwork>('visa');
  const [billingDate, setBillingDate] = useState('1');
  const [dueDate, setDueDate] = useState('15');
  const [appearance, setAppearance] = useState<CardAppearance>({
    gradientStart: CARD_GRADIENTS[0].start,
    gradientEnd: CARD_GRADIENTS[0].end,
    textColor: CARD_GRADIENTS[0].textColor,
  });

  // Add-on Card States
  const [isPrimary, setIsPrimary] = useState(true);
  const [parentCardId, setParentCardId] = useState<string | null>(null);
  const [billedSeparately, setBilledSeparately] = useState(false);

  const primaryCards = cards.filter(c => c.isPrimary && c.id !== card?.id);

  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (card) {
      setBankName(card.bankName);
      setCardName(card.cardName);
      setLastFour(card.lastFourDigits);
      setNetwork(card.network);
      setBillingDate(card.billingDate.toString());
      setDueDate(card.dueDate.toString());
      setAppearance(card.appearance);
      setIsPrimary(card.isPrimary);
      setParentCardId(card.parentCardId || null);
      setBilledSeparately(card.billedSeparately || false);
    }
  }, [card]);

  if (!card) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{color: theme.colors.textSecondary}}>Card not found</Text>
      </View>
    );
  }

  const networks: { label: string; value: CardNetwork }[] = [
    { label: 'Visa', value: 'visa' },
    { label: 'Mastercard', value: 'mastercard' },
    { label: 'Amex', value: 'amex' },
    { label: 'RuPay', value: 'rupay' },
    { label: 'Discover', value: 'discover' },
    { label: 'Other', value: 'other' },
  ];

  const handleSave = async () => {
    if (!bankName || !cardName || !lastFour) {
      alert('Please fill out all required fields.');
      return;
    }

    if (!isPrimary && !parentCardId) {
      alert('Please select a Primary Card for this Add-on.');
      return;
    }

    if (isSubmitting) return;
    setIsSubmitting(true);

    try {
      await updateCard(card.id, {
        bankName: bankName.trim(),
        cardName: cardName.trim(),
        lastFourDigits: lastFour.trim(),
        network,
        billingDate: parseInt(billingDate) || 1,
        dueDate: parseInt(dueDate) || 15,
        appearance,
        isPrimary,
        parentCardId: isPrimary ? undefined : (parentCardId || undefined),
        billedSeparately: isPrimary ? false : billedSeparately,
      });
      
      router.back();
    } catch (error) {
      console.error('Failed to update card:', error);
      alert('Failed to update card. Please try again.');
      setIsSubmitting(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      "Delete Card",
      "Are you sure you want to delete this card? This will also delete all transactions associated with it.",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Delete", 
          style: "destructive",
          onPress: async () => {
            await removeCard(card.id);
            router.back();
          }
        }
      ]
    );
  };

  const previewCard = {
    ...card,
    bankName: bankName || 'Bank Name',
    cardName: cardName || 'Card Name',
    lastFourDigits: lastFour || '1234',
    network,
    billingDate: parseInt(billingDate) || 1,
    dueDate: parseInt(dueDate) || 15,
    appearance,
    isPrimary,
    parentCardId: isPrimary ? undefined : (parentCardId || undefined),
    billedSeparately: isPrimary ? false : billedSeparately,
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
      <Stack.Screen 
        options={{
          title: 'Edit Card',
          headerStyle: { backgroundColor: theme.colors.background },
          headerShadowVisible: false,
          headerTintColor: theme.colors.text,
          headerLeft: () => (
            <TouchableOpacity onPress={() => router.back()} style={{ paddingRight: 16 }}>
              <Text style={{ fontSize: 24, color: theme.colors.text }}>←</Text>
            </TouchableOpacity>
          ),
        }} 
      />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.delay(100).duration(500)} style={styles.previewContainer}>
          <CreditCard3D card={previewCard} interactive={false} />
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(200).duration(500)} style={styles.formContainer}>
          
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Card Type</Text>
            <View style={{flexDirection: 'row', gap: theme.spacing.md}}>
              <TouchableOpacity 
                style={[styles.typeButton, isPrimary && styles.typeButtonActive]}
                onPress={() => setIsPrimary(true)}
              >
                <Text style={[styles.typeButtonText, isPrimary && styles.typeButtonTextActive]}>Primary</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.typeButton, !isPrimary && styles.typeButtonActive]}
                onPress={() => setIsPrimary(false)}
              >
                <Text style={[styles.typeButtonText, !isPrimary && styles.typeButtonTextActive]}>Add-on</Text>
              </TouchableOpacity>
            </View>
          </View>

          {!isPrimary && (
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Link to Primary Card *</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                {primaryCards.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    style={[
                      styles.chip,
                      parentCardId === c.id && styles.chipActive,
                    ]}
                    onPress={() => setParentCardId(c.id)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        parentCardId === c.id && styles.chipTextActive,
                      ]}
                    >
                      {c.bankName} {c.cardName}
                    </Text>
                  </TouchableOpacity>
                ))}
                {primaryCards.length === 0 && (
                  <Text style={{paddingLeft: theme.spacing['2xl'], color: theme.colors.danger}}>
                    No other primary cards found to link to.
                  </Text>
                )}
              </ScrollView>
            </View>
          )}

          {!isPrimary && (
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Billing Type</Text>
              <View style={{flexDirection: 'row', gap: theme.spacing.md}}>
                <TouchableOpacity 
                  style={[styles.typeButton, !billedSeparately && styles.typeButtonActive]}
                  onPress={() => setBilledSeparately(false)}
                >
                  <Text style={[styles.typeButtonText, !billedSeparately && styles.typeButtonTextActive]}>Billed Together</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={[styles.typeButton, billedSeparately && styles.typeButtonActive]}
                  onPress={() => setBilledSeparately(true)}
                >
                  <Text style={[styles.typeButtonText, billedSeparately && styles.typeButtonTextActive]}>Billed Separately</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Bank Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. HDFC Bank"
              placeholderTextColor={theme.colors.textTertiary}
              value={bankName}
              onChangeText={setBankName}
              maxLength={20}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Card Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Regalia Gold"
              placeholderTextColor={theme.colors.textTertiary}
              value={cardName}
              onChangeText={setCardName}
              maxLength={20}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Last 4 Digits *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 4028"
              placeholderTextColor={theme.colors.textTertiary}
              value={lastFour}
              onChangeText={(text) => setLastFour(text.replace(/[^0-9]/g, '').slice(0, 4))}
              keyboardType="number-pad"
              maxLength={4}
            />
          </View>

          {(isPrimary || billedSeparately) && (
            <View style={{flexDirection: 'row', gap: theme.spacing.md}}>
              <View style={[styles.inputGroup, {flex: 1}]}>
                <Text style={styles.label}>Billing Date (1-31)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 5"
                  placeholderTextColor={theme.colors.textTertiary}
                  value={billingDate}
                  onChangeText={(text) => setBillingDate(text.replace(/[^0-9]/g, '').slice(0, 2))}
                  keyboardType="number-pad"
                  maxLength={2}
                />
              </View>
              <View style={[styles.inputGroup, {flex: 1}]}>
                <Text style={styles.label}>Due Date (1-31)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 25"
                  placeholderTextColor={theme.colors.textTertiary}
                  value={dueDate}
                  onChangeText={(text) => setDueDate(text.replace(/[^0-9]/g, '').slice(0, 2))}
                  keyboardType="number-pad"
                  maxLength={2}
                />
              </View>
            </View>
          )}

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Network</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
              {networks.map((n) => (
                <TouchableOpacity
                  key={n.value}
                  style={[
                    styles.chip,
                    network === n.value && styles.chipActive,
                  ]}
                  onPress={() => setNetwork(n.value)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      network === n.value && styles.chipTextActive,
                    ]}
                  >
                    {n.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Card Design</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.colorScroll}
              contentContainerStyle={styles.colorScrollContent}
            >
              {CARD_GRADIENTS.map((gradient, index) => (
                <TouchableOpacity
                  key={gradient.name}
                  style={[
                    styles.colorSelector,
                    (appearance.gradientStart === gradient.start) && styles.colorSelectorActive,
                  ]}
                  onPress={() => setAppearance({
                    gradientStart: gradient.start,
                    gradientEnd: gradient.end,
                    textColor: gradient.textColor,
                  })}
                >
                  <LinearGradient
                    colors={[gradient.start, gradient.end]}
                    style={styles.colorCircle}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                  />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          <TouchableOpacity style={styles.deleteButton} onPress={handleDelete}>
            <Text style={styles.deleteButtonText}>Delete Card</Text>
          </TouchableOpacity>

        </Animated.View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.saveButton, isSubmitting && styles.saveButtonDisabled]}
          onPress={handleSave}
          disabled={isSubmitting}
        >
          <Text style={styles.saveButtonText}>
            {isSubmitting ? 'Saving...' : 'Save Changes'}
          </Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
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
    paddingBottom: 40 + insets.bottom,
  },
  previewContainer: {
    alignItems: 'center',
    paddingVertical: theme.spacing['2xl'],
    backgroundColor: theme.colors.surface,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    ...theme.shadows.sm,
    zIndex: 10,
  },
  formContainer: {
    padding: theme.spacing['2xl'],
  },
  inputGroup: {
    marginBottom: theme.spacing.xl,
  },
  label: {
    fontSize: theme.typography.sizes.sm,
    fontWeight: theme.typography.weights.medium as '500',
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.lg,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.lg,
    fontSize: theme.typography.sizes.md,
    color: theme.colors.text,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  typeButton: {
    flex: 1,
    paddingVertical: theme.spacing.md,
    alignItems: 'center',
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  typeButtonActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  typeButtonText: {
    fontSize: theme.typography.sizes.sm,
    fontWeight: '600',
    color: theme.colors.textSecondary,
  },
  typeButtonTextActive: {
    color: '#FFFFFF',
  },
  chipScroll: {
    flexDirection: 'row',
    marginHorizontal: -theme.spacing['2xl'],
    paddingHorizontal: theme.spacing['2xl'],
  },
  chip: {
    backgroundColor: theme.colors.surface,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radii.full,
    marginRight: theme.spacing.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  chipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  chipText: {
    fontSize: theme.typography.sizes.sm,
    fontWeight: theme.typography.weights.medium as '500',
    color: theme.colors.textSecondary,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  colorScroll: {
    flexDirection: 'row',
    marginHorizontal: -theme.spacing['2xl'],
    paddingHorizontal: theme.spacing['2xl'],
    paddingVertical: theme.spacing.sm,
  },
  colorScrollContent: {
    paddingRight: theme.spacing['2xl'] * 2,
  },
  colorSelector: {
    width: 48,
    height: 48,
    borderRadius: 24,
    marginRight: theme.spacing.md,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  colorSelectorActive: {
    borderColor: theme.colors.primary,
  },
  colorCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
  },
  deleteButton: {
    padding: theme.spacing.lg,
    alignItems: 'center',
    marginTop: theme.spacing.xl,
  },
  deleteButtonText: {
    color: theme.colors.danger,
    fontSize: theme.typography.sizes.md,
    fontWeight: '600',
  },
  footer: {
    backgroundColor: theme.colors.surface,
    paddingHorizontal: theme.spacing['2xl'],
    paddingTop: theme.spacing.lg,
    paddingBottom: Math.max(insets.bottom, theme.spacing.lg),
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  saveButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radii.xl,
    paddingVertical: theme.spacing.lg,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: theme.typography.sizes.md,
    fontWeight: theme.typography.weights.semibold as '600',
  },
});
