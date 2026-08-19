import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Platform,
  StatusBar,
} from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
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
} from '@/src/components/common/Icons';

import { useSettingsStore } from '@/src/store/settings';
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
  const { settings, updateSettings } = useSettingsStore();

  const sections: SettingsSection[] = [
    {
      title: 'Cards',
      items: [
        {
          iconComponent: (c) => <IconCreditCard size={18} color={c} />,
          iconBg: 'rgba(99, 102, 241, 0.12)',
          iconColor: '#6366F1',
          title: 'Manage Cards',
          subtitle: 'Add, edit, or remove cards',
          onPress: () => router.push('/cards'),
        },
      ],
    },
    {
      title: 'Categories',
      items: [
        {
          iconComponent: (c) => <IconTag size={18} color={c} />,
          iconBg: 'rgba(168, 85, 247, 0.12)',
          iconColor: '#A855F7',
          title: 'Manage Categories',
          subtitle: 'Customize expense categories',
          onPress: () => router.push('/categories'),
        },
      ],
    },
    {
      title: 'Preferences',
      items: [
        {
          iconComponent: (c) => <IconDollar size={18} color={c} />,
          iconBg: 'rgba(10, 185, 129, 0.12)',
          iconColor: '#10B981',
          title: 'Currency',
          subtitle: `${settings.currency} (${settings.currencyCode})`,
          onPress: () => {
            Alert.alert('Select Currency', 'Choose your primary currency', [
              { text: 'Cancel', style: 'cancel' },
              { text: '₹ (INR)', onPress: () => updateSettings({ currency: '₹', currencyCode: 'INR' }) },
              { text: '$ (USD)', onPress: () => updateSettings({ currency: '$', currencyCode: 'USD' }) },
              { text: '€ (EUR)', onPress: () => updateSettings({ currency: '€', currencyCode: 'EUR' }) },
            ]);
          },
        },
        {
          iconComponent: (c) => <IconCalendar size={18} color={c} />,
          iconBg: 'rgba(245, 158, 11, 0.12)',
          iconColor: '#F59E0B',
          title: 'Date Format',
          subtitle: settings.dateFormat,
          onPress: () => {
            Alert.alert('Select Date Format', 'Choose how dates are displayed', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'DD/MM/YYYY', onPress: () => updateSettings({ dateFormat: 'DD/MM/YYYY' }) },
              { text: 'MM/DD/YYYY', onPress: () => updateSettings({ dateFormat: 'MM/DD/YYYY' }) },
              { text: 'YYYY-MM-DD', onPress: () => updateSettings({ dateFormat: 'YYYY-MM-DD' }) },
            ]);
          },
        },
        {
          iconComponent: (c) => <IconPalette size={18} color={c} />,
          iconBg: 'rgba(236, 72, 153, 0.12)',
          iconColor: '#EC4899',
          title: 'Theme',
          subtitle: settings.theme.charAt(0).toUpperCase() + settings.theme.slice(1),
          onPress: () => {
            Alert.alert('Select Theme', 'Choose app appearance', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Light', onPress: () => updateSettings({ theme: 'light' }) },
              { text: 'Dark', onPress: () => updateSettings({ theme: 'dark' }) },
              { text: 'System', onPress: () => updateSettings({ theme: 'system' }) },
            ]);
          },
        },
      ],
    },
    {
      title: 'Security',
      items: [
        {
          iconComponent: (c) => <IconShield size={18} color={c} />,
          iconBg: 'rgba(59, 130, 246, 0.12)',
          iconColor: '#3B82F6',
          title: 'Biometric Unlock',
          subtitle: settings.biometricEnabled ? 'Enabled' : 'Disabled',
          onPress: () => {
            updateSettings({ biometricEnabled: !settings.biometricEnabled });
          },
        },
        {
          iconComponent: (c) => <IconSettings size={18} color={c} />,
          iconBg: 'rgba(20, 184, 166, 0.12)',
          iconColor: '#14B8A6',
          title: 'Auto Lock',
          subtitle: settings.autoLock === 'immediately' ? 'Immediately' :
                    settings.autoLock === '1min' ? '1 Minute' :
                    settings.autoLock === '5min' ? '5 Minutes' : 'Disabled',
          onPress: () => {
            Alert.alert('Auto Lock', 'When should the app lock itself?', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Immediately', onPress: () => updateSettings({ autoLock: 'immediately' }) },
              { text: '1 Minute', onPress: () => updateSettings({ autoLock: '1min' }) },
              { text: '5 Minutes', onPress: () => updateSettings({ autoLock: '5min' }) },
              { text: 'Disabled', onPress: () => updateSettings({ autoLock: 'disabled' }) },
            ]);
          },
        },
      ],
    },
    {
      title: 'Data',
      items: [
        {
          iconComponent: (c) => <IconDatabase size={18} color={c} />,
          iconBg: 'rgba(99, 102, 241, 0.12)',
          iconColor: '#6366F1',
          title: 'Backup & Restore',
          subtitle: 'Export or import your data',
          onPress: () => router.push('/settings/backup'),
        },
        {
          iconComponent: (c) => <IconFileText size={18} color={c} />,
          iconBg: 'rgba(10, 185, 129, 0.12)',
          iconColor: '#10B981',
          title: 'Export Data',
          subtitle: 'CSV or JSON format',
          onPress: () => router.push('/settings/export'),
        },
        {
          iconComponent: (c) => <IconReceipt size={18} color={c} />,
          iconBg: 'rgba(239, 68, 68, 0.12)',
          iconColor: '#EF4444',
          title: 'Recently Deleted',
          subtitle: 'Recover or permanently delete items',
          onPress: () => router.push('/settings/trash'),
        },
      ],
    },
    {
      title: 'About',
      items: [
        {
          iconComponent: (c) => <IconInfo size={18} color={c} />,
          iconBg: 'rgba(107, 114, 128, 0.12)',
          iconColor: '#6B7280',
          title: 'About SuiDhaaga',
          subtitle: 'Version 1.0.0',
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
        <Animated.View entering={FadeInDown.duration(500)} style={styles.header}>
          <Text style={styles.title}>Settings</Text>
        </Animated.View>

        {/* Profile Card */}
        <Animated.View entering={FadeInDown.delay(100).duration(500)} style={styles.profileCard}>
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
        </Animated.View>

        {/* Settings Sections */}
        {sections.map((section, sectionIndex) => (
          <Animated.View
            key={section.title}
            entering={FadeInDown.delay(200 + sectionIndex * 50).duration(500)}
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
                  <Text style={styles.settingsItemChevron}>›</Text>
                </TouchableOpacity>
              ))}
            </View>
          </Animated.View>
        ))}

        {/* App Version Footer */}
        <View style={styles.footerNote}>
          <Text style={styles.footerAppTitle}>SuiDhaaga</Text>
          <Text style={styles.footerAppSubtitle}>Version 1.0.0 • Private & Local First</Text>
        </View>
      </ScrollView>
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
      backgroundColor: theme.colors.background,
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
    backgroundColor: theme.colors.surface,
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
    backgroundColor: theme.isDark ? 'rgba(99, 102, 241, 0.2)' : '#EEF2FF',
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
    backgroundColor: theme.colors.surface,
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
    color: theme.colors.textTertiary ?? '#9CA3AF',
    fontWeight: '300',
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
