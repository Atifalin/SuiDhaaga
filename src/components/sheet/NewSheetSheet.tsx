import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet, TouchableOpacity } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Sheet, Button, Chip } from '@/src/components/ui';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { AppTheme } from '@/src/constants/theme';
import { toLocalISODate } from '@/src/utils/dates';
import { SheetCycle } from '@/src/types/sheet';
import { Card } from '@/src/types';
import { safeHapticImpact } from '@/src/utils/haptics';

type Preset = 'continue' | 'month' | 'card' | 'custom';

interface NewSheetSheetProps {
  visible: boolean;
  cycles: SheetCycle[];
  cards: Card[];
  onClose: () => void;
  onCreate: (name: string, startDate: string, endDate: string) => void;
}

const fmtShort = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

const fmtMonth = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

export function NewSheetSheet({ visible, cycles, cards, onClose, onCreate }: NewSheetSheetProps) {
  const theme = useAppTheme();
  const styles = getStyles(theme);
  const [preset, setPreset] = useState<Preset>('continue');
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [customStart, setCustomStart] = useState<Date | null>(null);
  const [customEnd, setCustomEnd] = useState<Date | null>(null);
  const [picker, setPicker] = useState<'start' | 'end' | null>(null);
  const [cardId, setCardId] = useState<string | null>(null);

  const primaryCards = useMemo(() => cards.filter((c) => c.isPrimary), [cards]);
  const latest = cycles[0];

  const continueRange = useMemo(() => {
    if (!latest) return null;
    const start = new Date(`${latest.endDate}T00:00:00`);
    start.setDate(start.getDate() + 1);
    const len =
      (new Date(`${latest.endDate}T00:00:00`).getTime() -
        new Date(`${latest.startDate}T00:00:00`).getTime()) /
      86400000;
    const end = new Date(start);
    end.setDate(end.getDate() + Math.round(len));
    return { start: toLocalISODate(start), end: toLocalISODate(end) };
  }, [latest]);

  const monthRange = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { start: toLocalISODate(start), end: toLocalISODate(end) };
  }, []);

  const cardRange = useMemo(() => {
    const card = primaryCards.find((c) => c.id === cardId);
    if (!card?.billingDate) return null;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const billDay = card.billingDate;
    let start: Date;
    let end: Date;
    if (today.getDate() >= billDay) {
      start = new Date(now.getFullYear(), now.getMonth(), billDay);
      end = new Date(now.getFullYear(), now.getMonth() + 1, billDay - 1);
    } else {
      start = new Date(now.getFullYear(), now.getMonth() - 1, billDay);
      end = new Date(now.getFullYear(), now.getMonth(), billDay - 1);
    }
    return { start: toLocalISODate(start), end: toLocalISODate(end), card };
  }, [cardId, primaryCards]);

  const activeRange =
    preset === 'continue' ? continueRange
    : preset === 'month' ? monthRange
    : preset === 'card' ? cardRange
    : customStart && customEnd
    ? { start: toLocalISODate(customStart), end: toLocalISODate(customEnd) }
    : null;

  const autoName =
    preset === 'continue' && continueRange
      ? `${fmtShort(continueRange.start)} – ${fmtShort(continueRange.end)}`
      : preset === 'month'
      ? fmtMonth(monthRange.start)
      : preset === 'card' && cardRange
      ? `${cardRange.card.bankName} · ${fmtShort(cardRange.start)} – ${fmtShort(cardRange.end)}`
      : preset === 'custom' && customStart && customEnd
      ? `${fmtShort(toLocalISODate(customStart))} – ${fmtShort(toLocalISODate(customEnd))}`
      : '';

  const effectiveName = nameTouched ? name : autoName;

  const presetRow = (key: Preset, title: string, subtitle?: string, disabled = false) => (
    <TouchableOpacity
      key={key}
      style={[styles.presetRow, preset === key && styles.presetRowActive, disabled && { opacity: 0.45 }]}
      disabled={disabled}
      onPress={() => {
        setPreset(key);
        if (key === 'card' && !cardId && primaryCards[0]) setCardId(primaryCards[0].id);
      }}
      activeOpacity={0.8}
    >
      <View style={styles.presetDot}>
        {preset === key && <View style={styles.presetDotInner} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.presetTitle}>{title}</Text>
        {subtitle ? <Text style={styles.presetSub}>{subtitle}</Text> : null}
      </View>
    </TouchableOpacity>
  );

  return (
    <Sheet visible={visible} onClose={onClose} title="New sheet">
      <View style={styles.body}>
        {presetRow(
          'continue',
          continueRange ? `Continue: ${fmtShort(continueRange.start)} – ${fmtShort(continueRange.end)}` : 'Continue next period',
          continueRange ? 'Same length as the current sheet' : 'No existing sheet yet',
          !continueRange
        )}
        {presetRow('month', `This month (${fmtMonth(monthRange.start)})`, `${fmtShort(monthRange.start)} – ${fmtShort(monthRange.end)}`)}
        {presetRow('card', 'Billing cycle of a card', 'Matches the card’s statement window', primaryCards.length === 0)}

        {preset === 'card' && primaryCards.length > 0 && (
          <View style={styles.chipRow}>
            {primaryCards.map((c) => (
              <Chip
                key={c.id}
                label={`${c.bankName} ${c.lastFourDigits ? `••${c.lastFourDigits}` : ''}`}
                selected={cardId === c.id}
                onPress={() => setCardId(c.id)}
              />
            ))}
          </View>
        )}

        {presetRow('custom', 'Custom dates', 'Pick a start and end date')}
        {preset === 'custom' && (
          <View style={styles.dateRow}>
            <TouchableOpacity style={styles.dateField} onPress={() => setPicker('start')}>
              <Text style={styles.dateFieldLabel}>Start</Text>
              <Text style={styles.dateFieldValue}>
                {customStart ? toLocalISODate(customStart) : 'Pick date'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.dateField} onPress={() => setPicker('end')}>
              <Text style={styles.dateFieldLabel}>End</Text>
              <Text style={styles.dateFieldValue}>
                {customEnd ? toLocalISODate(customEnd) : 'Pick date'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {picker && (
          <DateTimePicker
            value={(picker === 'start' ? customStart : customEnd) || new Date()}
            mode="date"
            display="default"
            onChange={(_, d) => {
              setPicker(null);
              if (!d) return;
              if (picker === 'start') setCustomStart(d);
              else setCustomEnd(d);
            }}
          />
        )}

        <Text style={styles.nameLabel}>Sheet name</Text>
        <TextInput
          style={styles.nameInput}
          value={effectiveName}
          onChangeText={(t) => {
            setNameTouched(true);
            setName(t);
          }}
          placeholder="Name this sheet"
          placeholderTextColor={theme.colors.textTertiary}
        />

        <Button
          label="Create sheet"
          disabled={!activeRange}
          onPress={() => {
            if (!activeRange) return;
            safeHapticImpact();
            onCreate(effectiveName.trim() || autoName, activeRange.start, activeRange.end);
          }}
        />
      </View>
    </Sheet>
  );
}

const getStyles = (theme: AppTheme) =>
  StyleSheet.create({
    body: {
      paddingHorizontal: theme.spacing['2xl'],
      paddingTop: theme.spacing.sm,
    },
    presetRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      paddingVertical: theme.spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.hairline,
    },
    presetRowActive: {},
    presetDot: {
      width: 20,
      height: 20,
      borderRadius: 10,
      borderWidth: 2,
      borderColor: theme.colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    presetDotInner: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: theme.colors.primary,
    },
    presetTitle: {
      fontSize: theme.typography.sizes.md,
      fontFamily: theme.fonts.medium,
      color: theme.colors.text,
    },
    presetSub: {
      fontSize: theme.typography.sizes.xs,
      fontFamily: theme.fonts.regular,
      color: theme.colors.textSecondary,
      marginTop: 1,
    },
    chipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: theme.spacing.sm,
      paddingVertical: theme.spacing.sm,
    },
    dateRow: {
      flexDirection: 'row',
      gap: theme.spacing.md,
      paddingVertical: theme.spacing.sm,
    },
    dateField: {
      flex: 1,
      borderWidth: 1,
      borderColor: theme.colors.glassBorder,
      borderRadius: theme.radii.md,
      backgroundColor: theme.colors.glass,
      paddingVertical: 10,
      paddingHorizontal: theme.spacing.md,
    },
    dateFieldLabel: {
      fontSize: 11,
      color: theme.colors.textTertiary,
      fontFamily: theme.fonts.medium,
    },
    dateFieldValue: {
      fontSize: theme.typography.sizes.md,
      color: theme.colors.text,
      fontFamily: theme.fonts.medium,
      marginTop: 2,
    },
    nameLabel: {
      fontSize: 12,
      fontFamily: theme.fonts.medium,
      color: theme.colors.textSecondary,
      marginTop: theme.spacing.md,
      marginBottom: 6,
    },
    nameInput: {
      borderWidth: 1,
      borderColor: theme.colors.glassBorder,
      borderRadius: theme.radii.md,
      backgroundColor: theme.colors.glass,
      paddingVertical: 10,
      paddingHorizontal: theme.spacing.md,
      fontSize: theme.typography.sizes.md,
      color: theme.colors.text,
      fontFamily: theme.fonts.medium,
      marginBottom: theme.spacing.lg,
    },
  });
