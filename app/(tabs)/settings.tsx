import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Switch,
  Platform,
  StatusBar,
} from 'react-native';
import { useRouter } from 'expo-router';

import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import {
  IconCreditCard,
  IconTag,
  IconDollar,
  IconCalendar,
  IconPalette,
  IconShield,
  IconSettings,
  IconDatabase,
  IconFileText,
  IconReceipt,
  IconInfo,
  IconUser,
  IconCheck,
  IconMessage,
  IconBell,
  IconScan,
  IconSheet,
  IconTrash,
} from '@/src/components/common/Icons';

import Constants from 'expo-constants';
import { useSettingsStore } from '@/src/store/settings';
import { useCapturesStore } from '@/src/store/captures';
import { useAccountsStore } from '@/src/store/accounts';
import { useCardsStore } from '@/src/store/cards';
import { useTransactionsStore } from '@/src/store/transactions';
import { useStatementsStore } from '@/src/store/statements';
import { useSheetStore } from '@/src/store/sheet';
import { useBillsStore } from '@/src/store/bills';
import { useLoansStore } from '@/src/store/loans';
import { getDatabase } from '@/src/database/database';
import { useCaptureToggles } from '@/src/services/capture/useCaptureToggles';
import { safeHapticImpact } from '@/src/utils/haptics';
import { Sheet, ListRow, Button } from '@/src/components/ui';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';

interface SettingsItem {
  iconComponent: (color: string) => React.ReactNode;
  iconBg: string;
  iconColor: string;
  title: string;
  subtitle?: string;
  onPress: () => void;
  danger?: boolean;
  switchValue?: boolean;
}

interface SettingsSection {
  title: string;
  items: SettingsItem[];
}

export default function SettingsScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const { settings, updateSettings, setAuthenticated } = useSettingsStore();
  const { smsEnabled, notifEnabled, notifyOnCapture, toggleSms, toggleNotifications, toggleNotify } =
    useCaptureToggles();
  const pendingCaptures = useCapturesStore((s) => s.pendingCount);
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const [sheetPicker, setSheetPicker] = React.useState<{
    title: string;
    options: { label: string; selected: boolean; onSelect: () => void }[];
  } | null>(null);
  const [deleteAllVisible, setDeleteAllVisible] = React.useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = React.useState('');

  const wipeAllData = async () => {
    try {
      const db = await getDatabase();
      await db.execAsync(
        'DELETE FROM transactions; DELETE FROM cards; DELETE FROM billing_statements; DELETE FROM captures; DELETE FROM sheet_cycles; DELETE FROM account_entries; DELETE FROM accounts; DELETE FROM activity_log; DELETE FROM loan_entries; DELETE FROM loans; DELETE FROM bill_occurrences; DELETE FROM bill_reminders;'
      );
      const now = new Date().toISOString();
      await db.runAsync(
        "INSERT OR IGNORE INTO accounts (id, type, name, created_at, updated_at) VALUES ('cash', 'cash', 'Cash', ?, ?)",
        [now, now]
      );
      const { logActivity } = await import('@/src/services/activityLog');
      await logActivity({ event: 'data_wiped', title: 'Deleted all data and started fresh' });
      await Promise.allSettled([
        useCardsStore.getState().loadCards(),
        useTransactionsStore.getState().loadTransactions(),
        useStatementsStore.getState().loadStatements(),
        useCapturesStore.getState().loadCaptures(),
        useSheetStore.getState().loadSheetData(),
        useAccountsStore.getState().loadAll(),
        useBillsStore.getState().loadAll(),
        useLoansStore.getState().loadAll(),
      ]);
    } catch (e) {
      console.error('Delete all data failed:', e);
    } finally {
      setDeleteConfirmText('');
      setDeleteAllVisible(false);
    }
  };

  const sections: SettingsSection[] = [
    {
      title: 'Cards',
      items: [
        {
          iconComponent: (c) => <IconCreditCard size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Manage Cards',
          subtitle: 'Cards & add-on cards',
          onPress: () => router.push('/cards'),
        },
        {
          iconComponent: (c) => <IconReceipt size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Statements & Bills',
          subtitle: 'View statements and pay bills',
          onPress: () => router.push('/statements'),
        },
      ],
    },
    {
      title: 'Categories',
      items: [
        {
          iconComponent: (c) => <IconTag size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Manage Categories',
          subtitle: 'Customize expense categories',
          onPress: () => router.push('/categories'),
        },
      ],
    },
    {
      title: 'Sheets',
      items: [
        {
          iconComponent: (c) => <IconSheet size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Manage Sheets',
          subtitle: 'Sheet cycles & period manager',
          onPress: () => router.push({ pathname: '/sheet', params: { manage: 'true' } } as any),
        },
      ],
    },
    {
      title: 'Preferences',
      items: [
        {
          iconComponent: (c) => <IconDollar size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Currency',
          subtitle: `${settings.currency} (${settings.currencyCode})`,
          onPress: () => setSheetPicker({
            title: 'Currency',
            options: [
              { label: '₹ (INR)', selected: settings.currencyCode === 'INR', onSelect: () => updateSettings({ currency: '₹', currencyCode: 'INR' }) },
              { label: '$ (USD)', selected: settings.currencyCode === 'USD', onSelect: () => updateSettings({ currency: '$', currencyCode: 'USD' }) },
              { label: '€ (EUR)', selected: settings.currencyCode === 'EUR', onSelect: () => updateSettings({ currency: '€', currencyCode: 'EUR' }) },
            ],
          }),
        },
        {
          iconComponent: (c) => <IconCalendar size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Date Format',
          subtitle: settings.dateFormat,
          onPress: () => setSheetPicker({
            title: 'Date Format',
            options: [
              { label: 'DD/MM/YYYY', selected: settings.dateFormat === 'DD/MM/YYYY', onSelect: () => updateSettings({ dateFormat: 'DD/MM/YYYY' }) },
              { label: 'MM/DD/YYYY', selected: settings.dateFormat === 'MM/DD/YYYY', onSelect: () => updateSettings({ dateFormat: 'MM/DD/YYYY' }) },
              { label: 'YYYY-MM-DD', selected: settings.dateFormat === 'YYYY-MM-DD', onSelect: () => updateSettings({ dateFormat: 'YYYY-MM-DD' }) },
            ],
          }),
        },
      ],
    },
    {
      title: 'Security',
      items: [
        {
          iconComponent: (c) => <IconShield size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Biometric Unlock',
          subtitle: settings.biometricEnabled ? 'Enabled' : 'Disabled',
          onPress: () => {
            updateSettings({ biometricEnabled: !settings.biometricEnabled });
          },
          switchValue: settings.biometricEnabled,
        },
        {
          iconComponent: (c) => <IconSettings size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Auto Lock',
          subtitle: settings.autoLock === 'immediately' ? 'Immediately' :
                    settings.autoLock === '1min' ? '1 Minute' :
                    settings.autoLock === '5min' ? '5 Minutes' : 'Disabled',
          onPress: () => setSheetPicker({
            title: 'Auto Lock',
            options: [
              { label: 'Immediately', selected: settings.autoLock === 'immediately', onSelect: () => updateSettings({ autoLock: 'immediately' }) },
              { label: '1 Minute', selected: settings.autoLock === '1min', onSelect: () => updateSettings({ autoLock: '1min' }) },
              { label: '5 Minutes', selected: settings.autoLock === '5min', onSelect: () => updateSettings({ autoLock: '5min' }) },
              { label: 'Disabled', selected: settings.autoLock === 'disabled', onSelect: () => updateSettings({ autoLock: 'disabled' }) },
            ],
          }),
        },
        ...(settings.biometricEnabled
          ? [{
              iconComponent: (c: string) => <IconShield size={18} color={c} />,
              iconBg: theme.colors.glass,
              iconColor: theme.colors.text,
              title: 'Lock Now',
              subtitle: 'Lock the app immediately',
              onPress: () => {
                safeHapticImpact();
                setAuthenticated(false);
              },
            }]
          : []),
      ],
    },
    {
      title: 'Smart Capture',
      items: [
        {
          iconComponent: (c) => <IconMessage size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'SMS Capture',
          subtitle: 'Detect transactions from bank SMS',
          onPress: () => toggleSms(!smsEnabled),
          switchValue: smsEnabled,
        },
        {
          iconComponent: (c) => <IconBell size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Notification Capture',
          subtitle: 'Detect transactions from app notifications',
          onPress: () => toggleNotifications(!notifEnabled),
          switchValue: notifEnabled,
        },
        {
          iconComponent: (c) => <IconBell size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Notify on Capture',
          subtitle: 'Alert when a new transaction is detected',
          onPress: () => toggleNotify(!notifyOnCapture),
          switchValue: notifyOnCapture,
        },
        {
          iconComponent: (c) => <IconReceipt size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: `Review Transactions${pendingCaptures > 0 ? ` (${pendingCaptures})` : ''}`,
          subtitle: 'Captured items waiting for confirmation',
          onPress: () => router.push('/captures'),
        },
        {
          iconComponent: (c) => <IconScan size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Auto Capture Settings',
          subtitle: 'Permissions, cloud assist & inbox tools',
          onPress: () => router.push('/settings/capture'),
        },
      ],
    },
    {
      title: 'Reminders & Widgets',
      items: [
        {
          iconComponent: (c) => <IconBell size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Daily Reminders',
          subtitle: 'Times, tones, Funny 101 messages & smart skip',
          onPress: () => router.push('/settings/reminders' as any),
        },
        {
          iconComponent: (c) => <IconCalendar size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Bills & Renewals',
          subtitle: 'Rent, electricity, phone recharge & calendar sync',
          onPress: () => router.push('/bills' as any),
        },
        {
          iconComponent: (c) => <IconDollar size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Loans',
          subtitle: 'Borrowed and lent money ledgers',
          onPress: () => router.push('/cash/loans' as any),
        },
        {
          iconComponent: (c) => <IconScan size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Home-screen Widgets',
          subtitle: 'Quick-add actions and dashboard widgets',
          onPress: () => router.push('/settings/widgets' as any),
        },
      ],
    },
    {
      title: 'Data',
      items: [
        {
          iconComponent: (c) => <IconDatabase size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Backup & Restore',
          subtitle: 'Export or import your data',
          onPress: () => router.push('/settings/backup'),
        },
        {
          iconComponent: (c) => <IconFileText size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Export Data',
          subtitle: 'CSV or JSON format',
          onPress: () => router.push('/settings/export'),
        },
        {
          iconComponent: (c) => <IconDollar size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Cash & Bank',
          subtitle: 'Accounts, withdrawals & cash on hand',
          onPress: () => router.push('/cash' as any),
        },
        {
          iconComponent: (c) => <IconFileText size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Activity Log',
          subtitle: 'Everything the app did, in plain words',
          onPress: () => router.push('/settings/activity' as any),
        },
        {
          iconComponent: (c) => <IconReceipt size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Transaction History',
          subtitle: 'Browse all transactions',
          onPress: () => router.push('/transactions/history'),
        },
        {
          iconComponent: (c) => <IconReceipt size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'Recently Deleted',
          subtitle: 'Recover or permanently delete items',
          onPress: () => router.push('/settings/trash'),
        },
        {
          iconComponent: (c) => <IconTrash size={18} color={c} />,
          iconBg: theme.colors.dangerSoft,
          iconColor: theme.colors.danger,
          title: 'Delete All Data',
          subtitle: 'Wipe cards, transactions, sheets & captures',
          onPress: () => {
            setDeleteConfirmText('');
            setDeleteAllVisible(true);
          },
          danger: true,
        },
      ],
    },
    {
      title: 'About',
      items: [
        {
          iconComponent: (c) => <IconInfo size={18} color={c} />,
          iconBg: theme.colors.glass,
          iconColor: theme.colors.text,
          title: 'About SuiDhaaga',
          subtitle: `Version ${appVersion}`,
          onPress: () => router.push('/settings/about'),
        },
      ],
    },
  ];

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Settings</Text>
        </View>

        {/* Profile Card */}
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <IconUser size={22} color={theme.colors.primary} />
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.profileName}>{settings.userName || 'Set your name'}</Text>
            <Text style={styles.profileSubtitle}>Manage your profile and preferences</Text>
          </View>
          <TouchableOpacity
            style={styles.profileEditButton}
            onPress={() => router.push('/settings/profile')}
          >
            <Text style={styles.settingsItemChevron}>›</Text>
          </TouchableOpacity>
        </View>

        {/* Settings Sections */}
        {sections.map((section, sectionIndex) => (
          <View
            key={section.title}
            style={styles.section}
          >
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <View style={styles.sectionContent}>
              {section.items.map((item, itemIndex) => (
                <TouchableOpacity
                  key={item.title}
                  style={[
                    styles.settingsItem,
                    itemIndex < section.items.length - 1 && styles.settingsItemBorder,
                  ]}
                  onPress={item.onPress}
                  activeOpacity={0.7}
                >
                  <View style={[styles.itemIconBadge, { backgroundColor: item.iconBg }]}>
                    {item.iconComponent(item.iconColor)}
                  </View>
                  <View style={styles.settingsItemContent}>
                    <Text
                      style={[
                        styles.settingsItemTitle,
                        item.danger && styles.settingsItemTitleDanger,
                      ]}
                    >
                      {item.title}
                    </Text>
                    {item.subtitle ? (
                      <Text style={styles.settingsItemSubtitle}>{item.subtitle}</Text>
                    ) : null}
                  </View>
                  {item.switchValue !== undefined ? (
                    <Switch
                      value={item.switchValue}
                      onValueChange={item.onPress}
                      trackColor={{ false: theme.colors.glassStrong, true: theme.colors.primary }}
                      thumbColor={theme.colors.onInk}
                    />
                  ) : (
                    <Text style={styles.settingsItemChevron}>›</Text>
                  )}
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ))}

        {/* App Version Footer */}
        <View style={styles.footerNote}>
          <Text style={styles.footerAppTitle}>SuiDhaaga</Text>
          <Text style={styles.footerAppSubtitle}>Version {appVersion} • Private & Local First</Text>
        </View>
      </ScrollView>

      <Sheet visible={deleteAllVisible} onClose={() => setDeleteAllVisible(false)} title="Delete all data?">
        <Text style={styles.deleteWarnText}>
          This permanently removes every card, transaction, statement, capture and sheet.
          Categories and settings are kept. This cannot be undone.
        </Text>
        <Button
          label="Back up first"
          variant="secondary"
          onPress={() => {
            setDeleteAllVisible(false);
            router.push('/settings/backup');
          }}
          style={{ marginBottom: 10 }}
        />
        <TextInput
          style={styles.deleteInput}
          placeholder="Type DELETE to confirm"
          placeholderTextColor={theme.colors.textTertiary}
          value={deleteConfirmText}
          onChangeText={setDeleteConfirmText}
          autoCapitalize="characters"
        />
        <Button
          label="Delete everything"
          variant="danger"
          disabled={deleteConfirmText !== 'DELETE'}
          onPress={() => {
            safeHapticImpact();
            wipeAllData();
          }}
        />
      </Sheet>

      <Sheet visible={!!sheetPicker} onClose={() => setSheetPicker(null)} title={sheetPicker?.title}>
        {sheetPicker?.options.map((opt) => (
          <ListRow
            key={opt.label}
            title={opt.label}
            right={opt.selected ? <IconCheck size={18} color={theme.colors.primary} /> : undefined}
            onPress={() => { opt.onSelect(); setSheetPicker(null); }}
          />
        ))}
      </Sheet>
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => {
  const bottomInset = insets.bottom;
  const bottomPadding = bottomInset > 0 ? bottomInset + (Platform.OS === 'android' ? 6 : 0) : (Platform.OS === 'ios' ? 24 : 16);
  const tabBarHeight = 58 + bottomPadding;

  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight || 0) : 0,
    30
  );

  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: 'transparent',
    },
    scrollView: {
      flex: 1,
    },
    scrollContent: {
      paddingTop: topInset + 16,
      paddingBottom: tabBarHeight + 36,
    },
  header: {
    paddingHorizontal: theme.spacing['2xl'],
    marginBottom: theme.spacing['2xl'],
  },
  title: {
    fontSize: theme.typography.sizes['2xl'],
    fontWeight: theme.typography.weights.bold as '700',
    color: theme.colors.text,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: theme.spacing['2xl'],
    backgroundColor: theme.colors.glass,
    borderRadius: theme.radii.xl,
    padding: theme.spacing.xl,
    marginBottom: theme.spacing['2xl'],
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadows.sm,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: theme.isDark ? theme.colors.accentSoft : theme.colors.accentSoft,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: theme.spacing.lg,
  },
  profileEditButton: {
    padding: 4,
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: theme.typography.sizes.md,
    fontWeight: '700',
    color: theme.colors.text,
  },
  profileSubtitle: {
    fontSize: theme.typography.sizes.xs,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  section: {
    marginBottom: theme.spacing.xl,
  },
  sectionTitle: {
    fontSize: theme.typography.sizes.xs,
    fontWeight: '600',
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    paddingHorizontal: theme.spacing['2xl'],
    marginBottom: theme.spacing.sm,
  },
  sectionContent: {
    marginHorizontal: theme.spacing['2xl'],
    backgroundColor: theme.colors.glass,
    borderRadius: theme.radii.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadows.sm,
  },
  settingsItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.lg,
  },
  settingsItemBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  itemIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: theme.spacing.md,
  },
  settingsItemContent: {
    flex: 1,
  },
  settingsItemTitle: {
    fontSize: theme.typography.sizes.md,
    fontWeight: theme.typography.weights.medium as '500',
    color: theme.colors.text,
  },
  settingsItemTitleDanger: {
    color: theme.colors.danger,
  },
  settingsItemSubtitle: {
    fontSize: theme.typography.sizes.xs,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  settingsItemChevron: {
    fontSize: 22,
    color: theme.colors.textTertiary ?? theme.colors.textTertiary,
    fontWeight: '300',
  },
  deleteWarnText: {
    fontSize: theme.typography.sizes.sm,
    color: theme.colors.textSecondary,
    fontFamily: theme.fonts.regular,
    paddingHorizontal: theme.spacing['2xl'],
    marginBottom: theme.spacing.lg,
    lineHeight: 20,
  },
  deleteInput: {
    marginHorizontal: theme.spacing['2xl'],
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.md,
    paddingVertical: 10,
    paddingHorizontal: theme.spacing.lg,
    fontSize: theme.typography.sizes.md,
    color: theme.colors.text,
    fontFamily: theme.fonts.medium,
    marginBottom: theme.spacing.lg,
    backgroundColor: theme.colors.glass,
  },
  footerNote: {
    alignItems: 'center',
    paddingVertical: theme.spacing.xl,
    marginTop: theme.spacing.sm,
  },
  footerAppTitle: {
    fontSize: theme.typography.sizes.sm,
    fontWeight: '700',
    color: theme.colors.textSecondary,
    letterSpacing: 0.5,
  },
  footerAppSubtitle: {
    fontSize: 11,
    color: theme.colors.textTertiary,
    marginTop: 2,
  },
});
};
