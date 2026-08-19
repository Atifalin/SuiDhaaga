import React from 'react';
import { Tabs } from 'expo-router';
import { View, StyleSheet, Platform, Text } from 'react-native';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { IconDashboard, IconHome, IconSettings } from '@/src/components/common/Icons';

export default function TabLayout() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textTertiary,
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.tabBarLabel,
        tabBarItemStyle: styles.tabBarItem,
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: 'Dashboard',
          tabBarIcon: ({ focused }) => (
            <View style={[styles.iconWrapper, focused && styles.iconWrapperActive]}>
              <IconDashboard
                size={20}
                color={focused ? theme.colors.primary : theme.colors.textTertiary}
                focused={focused}
                strokeWidth={focused ? 2.2 : 1.8}
              />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused }) => (
            <View style={[styles.iconWrapper, focused && styles.iconWrapperActive]}>
              <IconHome
                size={20}
                color={focused ? theme.colors.primary : theme.colors.textTertiary}
                focused={focused}
                strokeWidth={focused ? 2.2 : 1.8}
              />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ focused }) => (
            <View style={[styles.iconWrapper, focused && styles.iconWrapperActive]}>
              <IconSettings
                size={20}
                color={focused ? theme.colors.primary : theme.colors.textTertiary}
                focused={focused}
                strokeWidth={focused ? 2.2 : 1.8}
              />
            </View>
          ),
        }}
      />
    </Tabs>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => {
  const bottomInset = insets.bottom;
  const bottomPadding = bottomInset > 0 ? bottomInset + (Platform.OS === 'android' ? 6 : 0) : (Platform.OS === 'ios' ? 24 : 16);
  const tabBarHeight = 58 + bottomPadding;

  return StyleSheet.create({
    tabBar: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      height: tabBarHeight,
      paddingBottom: bottomPadding,
      paddingTop: 8,
      backgroundColor: theme.colors.surface,
      borderTopWidth: 1,
      borderTopColor: theme.colors.border,
      elevation: 12,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: theme.isDark ? 0.3 : 0.06,
      shadowRadius: 12,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
    },
    tabBarLabel: {
      fontSize: 11,
      fontWeight: '600',
      marginTop: 2,
    },
    tabBarItem: {
      paddingTop: 4,
    },
    iconContainer: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconContainerActive: {
      // Active state styling
    },
    emojiContainer: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconWrapper: {
      alignItems: 'center',
      justifyContent: 'center',
      width: 32,
      height: 32,
      borderRadius: 16,
    },
    iconWrapperActive: {
      backgroundColor: theme.isDark ? 'rgba(99, 102, 241, 0.15)' : '#EEF2FF',
    },
    emojiIcon: {
      fontSize: 24,
      opacity: 0.5,
    },
    emojiIconActive: {
      opacity: 1,
    },
    addButtonOuter: {
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: -20,
    },
    addButton: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: theme.colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: theme.colors.primary,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 8,
    },
    addButtonActive: {
      backgroundColor: theme.colors.primaryDark ?? '#3730A3',
    },
  });
};
