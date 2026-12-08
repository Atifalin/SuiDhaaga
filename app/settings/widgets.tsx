import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { Button, GlassCard, ScreenHeader } from '@/src/components/ui';
import { canPinWidgets, pinWidget, refreshWidgets, WidgetKind } from '@/modules/sui-widgets';

const WIDGETS: { kind: WidgetKind; title: string; size: string; description: string }[] = [
  { kind: 'quickAdd', title: 'Quick Add', size: '1×1', description: 'Fast + Card and + Cash shortcuts.' },
  { kind: 'quickActions', title: 'Quick Actions', size: '2×1', description: '+ Card, + Cash and Withdraw actions.' },
  { kind: 'cash', title: 'Cash', size: '1×2', description: 'Cash on hand with cash spend and withdrawal shortcuts.' },
  { kind: 'overview', title: 'Overview Strip', size: '4×1', description: 'Today, this month, cash and upcoming dues.' },
  { kind: 'dashboard', title: 'Dashboard', size: '4×2', description: 'Monthly spend, cash, due items, Acche/Faltu and top category.' },
];

export default function WidgetSettingsScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const [message, setMessage] = useState('');
  const pinSupported = canPinWidgets();

  const addWidget = (kind: WidgetKind, title: string) => {
    const started = pinWidget(kind);
    setMessage(started
      ? `Follow your launcher prompt to place ${title}.`
      : 'Your launcher does not support pinning widgets from inside the app. Long-press the home screen and add the SuiDhaaga widget manually.');
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title="Home-screen widgets" />
      <ScrollView contentContainerStyle={styles.content}>
        <GlassCard style={styles.infoCard}>
          <Text style={styles.infoTitle}>Quick add first</Text>
          <Text style={styles.infoText}>
            Widgets open the full SuiDhaaga entry forms. Amounts refresh after app changes, about every 30 minutes, and shortly after midnight.
          </Text>
          {!pinSupported && (
            <Text style={styles.unsupported}>This launcher may not support in-app widget pinning. You can still add widgets manually from the launcher widget picker.</Text>
          )}
        </GlassCard>

        {WIDGETS.map((widget) => (
          <GlassCard key={widget.kind} style={styles.widgetCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.widgetTitle}>{widget.title} <Text style={styles.size}>{widget.size}</Text></Text>
              <Text style={styles.widgetDescription}>{widget.description}</Text>
            </View>
            <Button label="Add" size="md" variant="secondary" onPress={() => addWidget(widget.kind, widget.title)} />
          </GlassCard>
        ))}

        <Button label="Refresh widgets now" variant="secondary" onPress={() => { refreshWidgets(); setMessage('Widget refresh requested.'); }} />
        {message ? <Text style={styles.message}>{message}</Text> : null}
      </ScrollView>
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  content: { paddingHorizontal: theme.spacing['2xl'], paddingBottom: insets.bottom + 40 },
  infoCard: { padding: theme.spacing.lg, marginBottom: theme.spacing.lg },
  infoTitle: { fontSize: theme.typography.sizes.lg, fontWeight: '700', color: theme.colors.text },
  infoText: { fontSize: theme.typography.sizes.sm, color: theme.colors.textSecondary, lineHeight: 20, marginTop: 5 },
  unsupported: { fontSize: theme.typography.sizes.xs, color: theme.colors.warning, lineHeight: 18, marginTop: theme.spacing.sm },
  widgetCard: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, padding: theme.spacing.lg, marginBottom: theme.spacing.md },
  widgetTitle: { fontSize: theme.typography.sizes.md, fontWeight: '700', color: theme.colors.text },
  size: { fontSize: theme.typography.sizes.xs, color: theme.colors.primary, fontWeight: '700' },
  widgetDescription: { fontSize: theme.typography.sizes.sm, color: theme.colors.textSecondary, marginTop: 3, lineHeight: 19 },
  message: { marginTop: theme.spacing.md, textAlign: 'center', color: theme.colors.textSecondary, fontSize: theme.typography.sizes.sm, lineHeight: 20 },
});
