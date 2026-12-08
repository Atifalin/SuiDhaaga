import React, { useEffect, useState } from 'react';
import { PermissionsAndroid, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { getDatabase } from '@/src/database/database';
import { setSetting } from '@/src/database/queries/settings';
import { Button, Chip, GlassCard, ScreenHeader, SegmentedControl, SwitchRow } from '@/src/components/ui';
import { DailyReminderNativeConfig, canScheduleExactAlarms, openExactAlarmSettings, sendTestReminder } from '@/modules/sui-reminders';
import { getDailyReminderSettings, syncNativeReminders } from '@/src/services/reminders';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TONES = [
  { label: 'Soft chime', value: 'soft_chime' },
  { label: 'Coin pop', value: 'coin_pop' },
  { label: 'Alert pulse', value: 'alert_pulse' },
] as const;
const SNOOZE_OPTIONS = [15, 30, 60, 120];

export default function DailyRemindersSettingsScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const [config, setConfig] = useState<DailyReminderNativeConfig | null>(null);
  const [timeEditor, setTimeEditor] = useState<{ index: number | null; visible: boolean }>({ index: null, visible: false });
  const [exactAllowed, setExactAllowed] = useState(true);

  useEffect(() => {
    void getDailyReminderSettings().then(setConfig);
    setExactAllowed(canScheduleExactAlarms());
    if (Platform.OS === 'android' && Platform.Version >= 33) {
      void PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as any);
    }
  }, []);

  const persist = async (patch: Partial<DailyReminderNativeConfig>) => {
    if (!config) return;
    const next = { ...config, ...patch };
    setConfig(next);
    try {
      const db = await getDatabase();
      await Promise.all([
        setSetting(db, 'dailyReminderEnabled', String(next.enabled)),
        setSetting(db, 'dailyReminderTimes', JSON.stringify(next.times)),
        setSetting(db, 'dailyReminderDays', JSON.stringify(next.days)),
        setSetting(db, 'dailyReminderTone', next.tone),
        setSetting(db, 'dailyReminderTextMode', next.textMode),
        setSetting(db, 'dailyReminderCustomText', next.customText),
        setSetting(db, 'dailyReminderSmartSkip', String(next.smartSkip)),
        setSetting(db, 'dailyReminderVibrate', String(next.vibrate)),
        setSetting(db, 'dailyReminderSnoozeMinutes', String(next.snoozeMinutes)),
      ]);
      void syncNativeReminders(next);
    } catch {
      // Best-effort settings persistence.
    }
  };

  if (!config) return <View style={styles.container} />;

  const toggleDay = (day: number) => {
    const next = config.days.includes(day) ? config.days.filter((d) => d !== day) : [...config.days, day].sort();
    void persist({ days: next.length ? next : [day] });
  };

  const saveTime = (selected?: Date) => {
    if (!selected) return;
    const time = `${String(selected.getHours()).padStart(2, '0')}:${String(selected.getMinutes()).padStart(2, '0')}`;
    const times = [...config.times];
    if (timeEditor.index == null) times.push(time);
    else times[timeEditor.index] = time;
    void persist({ times: [...new Set(times)].sort() });
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title="Daily reminders" />
      <ScrollView contentContainerStyle={styles.content}>
        <GlassCard style={{ marginBottom: theme.spacing.lg }}>
          <SwitchRow title="Daily expense reminder" subtitle="Default is every day at 7:00 PM" value={config.enabled} onValueChange={(v) => void persist({ enabled: v })} />
        </GlassCard>

        {!exactAllowed && (
          <GlassCard style={styles.warningCard}>
            <Text style={styles.warningTitle}>Exact alarms are off</Text>
            <Text style={styles.warningText}>Android may delay reminders until you allow exact alarms for SuiDhaaga.</Text>
            <Button label="Open exact alarm settings" variant="secondary" size="md" onPress={openExactAlarmSettings} style={{ marginTop: theme.spacing.md }} />
          </GlassCard>
        )}

        {config.enabled && (
          <>
            <View style={styles.field}>
              <Text style={styles.label}>Times</Text>
              <View style={styles.chipRow}>
                {config.times.map((time, index) => (
                  <Chip key={`${time}-${index}`} label={time} selected onPress={() => setTimeEditor({ index, visible: true })} />
                ))}
                <Chip label="+ Add time" selected={false} onPress={() => setTimeEditor({ index: null, visible: true })} />
              </View>
              {config.times.length > 1 && (
                <View style={[styles.chipRow, { marginTop: theme.spacing.sm }]}>
                  {config.times.map((time, index) => (
                    <Chip key={`remove-${time}-${index}`} label={`Remove ${time}`} selected={false} onPress={() => void persist({ times: config.times.filter((_, i) => i !== index) })} />
                  ))}
                </View>
              )}
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Days</Text>
              <View style={styles.chipRow}>
                {DAY_LABELS.map((label, index) => <Chip key={label} label={label} selected={config.days.includes(index)} onPress={() => toggleDay(index)} />)}
              </View>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Tone</Text>
              <View style={styles.chipRow}>
                {TONES.map((tone) => <Chip key={tone.value} label={tone.label} selected={config.tone === tone.value} onPress={() => void persist({ tone: tone.value })} />)}
              </View>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Message style</Text>
              <SegmentedControl
                options={[
                  { label: 'Default', value: 'default' },
                  { label: 'Funny 101', value: 'funny' },
                  { label: 'Custom', value: 'custom' },
                ]}
                value={config.textMode}
                onChange={(v) => void persist({ textMode: v as DailyReminderNativeConfig['textMode'] })}
              />
            </View>
            {config.textMode === 'custom' && (
              <View style={styles.field}>
                <Text style={styles.label}>Custom message</Text>
                <TextInput
                  style={[styles.input, { minHeight: 76 }]}
                  value={config.customText}
                  onChangeText={(text) => setConfig({ ...config, customText: text })}
                  onEndEditing={() => void persist({ customText: config.customText })}
                  multiline
                  placeholder="Write your own reminder"
                  placeholderTextColor={theme.colors.textTertiary}
                />
                <Button label="Save message" variant="secondary" size="md" onPress={() => void persist({ customText: config.customText })} style={{ marginTop: theme.spacing.sm }} />
              </View>
            )}

            <GlassCard style={{ marginBottom: theme.spacing.sm }}>
              <SwitchRow title="Smart skip" subtitle="Skip the reminder if you already logged an expense today" value={config.smartSkip} onValueChange={(v) => void persist({ smartSkip: v })} />
            </GlassCard>
            <GlassCard style={{ marginBottom: theme.spacing.lg }}>
              <SwitchRow title="Vibrate" value={config.vibrate} onValueChange={(v) => void persist({ vibrate: v })} />
            </GlassCard>

            <View style={styles.field}>
              <Text style={styles.label}>Snooze length</Text>
              <View style={styles.chipRow}>
                {SNOOZE_OPTIONS.map((minutes) => <Chip key={minutes} label={`${minutes}m`} selected={config.snoozeMinutes === minutes} onPress={() => void persist({ snoozeMinutes: minutes })} />)}
              </View>
            </View>

            <Button label="Send test notification" variant="secondary" onPress={sendTestReminder} />
          </>
        )}
      </ScrollView>

      {timeEditor.visible && (
        <DateTimePicker
          value={timeEditor.index != null && config.times[timeEditor.index]
            ? new Date(`2000-01-01T${config.times[timeEditor.index]}:00`)
            : new Date('2000-01-01T19:00:00')}
          mode="time"
          onChange={(_, selected) => {
            setTimeEditor({ index: null, visible: false });
            saveTime(selected);
          }}
        />
      )}
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  content: { paddingHorizontal: theme.spacing['2xl'], paddingBottom: insets.bottom + 40 },
  field: { marginBottom: theme.spacing.lg },
  label: { fontSize: theme.typography.sizes.xs, fontWeight: '600', color: theme.colors.textSecondary, marginBottom: theme.spacing.sm, textTransform: 'uppercase', letterSpacing: 0.5 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  input: { backgroundColor: theme.colors.glass, borderWidth: 1, borderColor: theme.colors.glassBorder, borderRadius: theme.radii.lg, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md, fontSize: theme.typography.sizes.md, color: theme.colors.text },
  warningCard: { padding: theme.spacing.lg, marginBottom: theme.spacing.lg },
  warningTitle: { fontSize: theme.typography.sizes.md, fontWeight: '700', color: theme.colors.warning },
  warningText: { fontSize: theme.typography.sizes.sm, color: theme.colors.textSecondary, marginTop: 4, lineHeight: 20 },
});
