import React from 'react';
import { Tabs, useRouter } from 'expo-router';
import { View, StyleSheet, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { IconDashboard, IconHome, IconSettings, IconSheet, IconPlus } from '@/src/components/common/Icons';
import { safeHapticImpact, safeHapticSelection } from '@/src/utils/haptics';

export { ErrorBoundary } from 'expo-router';

const TAB_ICONS: Record<string, (color: string, focused: boolean) => React.ReactNode> = {
  index: (c, f) => <IconHome size={22} color={c} focused={f} strokeWidth={1.75} />,
  dashboard: (c, f) => <IconDashboard size={22} color={c} focused={f} strokeWidth={1.75} />,
  sheet: (c, f) => <IconSheet size={22} color={c} focused={f} strokeWidth={1.75} />,
  settings: (c, f) => <IconSettings size={22} color={c} focused={f} strokeWidth={1.75} />,
};

const SLOT_COUNT = 5;
const INDICATOR = 44;

function TabSlot({
  children,
  onPress,
  onLongPress,
}: {
  children: React.ReactNode;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      style={styles.tab}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      onPressIn={() => {
        scale.value = withSpring(0.92, { damping: 14, stiffness: 320 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 14, stiffness: 320 });
      }}
    >
      <Animated.View style={[styles.slotContent, animatedStyle]}>{children}</Animated.View>
    </Pressable>
  );
}

function FloatingTabBar({ state, navigation }: BottomTabBarProps) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const bottom = Math.max(insets.bottom, 10);
  const routes = state.routes;
  const centerIndex = Math.floor(routes.length / 2);

  const [barWidth, setBarWidth] = React.useState(0);
  const slotW = barWidth / SLOT_COUNT;
  const slotIndex = state.index < centerIndex ? state.index : state.index + 1;
  const tx = useSharedValue(0);
  React.useEffect(() => {
    if (slotW > 0) tx.value = withSpring(slotIndex * slotW, { damping: 20, stiffness: 220 });
  }, [slotIndex, slotW]);
  const indicatorStyle = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }] }));

  const onPressRoute = (route: (typeof routes)[number], index: number) => () => {
    const event = navigation.emit({
      type: 'tabPress',
      target: route.key,
      canPreventDefault: true,
    });
    if (state.index !== index && !event.defaultPrevented) {
      safeHapticSelection();
      navigation.navigate(route.name);
    }
  };

  return (
    <View
      style={[
        styles.container,
        {
          bottom: bottom + 8,
          marginHorizontal: 20,
        },
      ]}
    >
      <View
        style={[
          styles.bar,
          {
            borderColor: theme.colors.glassBorder,
            borderRadius: theme.radii.full,
          },
        ]}
      >
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: theme.isDark ? 'rgba(23,23,20,0.82)' : 'rgba(251,250,247,0.82)' },
          ]}
        />
        {slotW > 0 && (
          <Animated.View
            style={[
              styles.indicator,
              {
                backgroundColor: theme.colors.accentSoft,
                left: 6,
                width: slotW - 8,
              },
              indicatorStyle,
            ]}
            pointerEvents="none"
          />
        )}
        <View style={styles.slotsRow} onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}>
          {routes.slice(0, centerIndex).map((route, index) => {
            const focused = state.index === index;
            const color = focused ? theme.colors.ink : theme.colors.textTertiary;
            return (
              <TabSlot key={route.key} onPress={onPressRoute(route, index)}>
                {TAB_ICONS[route.name]?.(color, focused)}
              </TabSlot>
            );
          })}

          <TabSlot
            key="center-add"
            onPress={() => {
              safeHapticImpact();
              router.push('/transactions/add');
            }}
            onLongPress={() => {
              safeHapticImpact();
              router.push('/captures/scan');
            }}
          >
            <IconPlus size={22} color={theme.colors.textTertiary} strokeWidth={1.75} />
          </TabSlot>

          {routes.slice(centerIndex).map((route, index) => {
            const routeIndex = index + centerIndex;
            const focused = state.index === routeIndex;
            const color = focused ? theme.colors.ink : theme.colors.textTertiary;
            return (
              <TabSlot key={route.key} onPress={onPressRoute(route, routeIndex)}>
                {TAB_ICONS[route.name]?.(color, focused)}
              </TabSlot>
            );
          })}
        </View>
      </View>
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        sceneStyle: { backgroundColor: 'transparent' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="dashboard" options={{ title: 'Dashboard' }} />
      <Tabs.Screen name="sheet" options={{ title: 'Sheets' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  bar: {
    borderWidth: 1,
    overflow: 'hidden',
    height: 62,
    width: '100%',
    borderRadius: 999,
  },
  slotsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  indicator: {
    position: 'absolute',
    top: (62 - INDICATOR) / 2,
    height: INDICATOR,
    borderRadius: INDICATOR / 2,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
