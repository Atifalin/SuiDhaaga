import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments, ThemeProvider, DarkTheme as NavDarkTheme, DefaultTheme as NavLightTheme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { View, ActivityIndicator, StyleSheet, PermissionsAndroid, Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { initializeDatabase } from '@/src/database/database';
import { useSettingsStore } from '@/src/store/settings';
import { useCardsStore } from '@/src/store/cards';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { useCaptureSync } from '@/src/services/capture/useCaptureSync';
import { syncNativeReminders } from '@/src/services/reminders';
import { usePendingRouteStore } from '@/src/store/captures';
import * as SuiCapture from '@/modules/sui-capture';
import { Backdrop } from '@/src/components/ui';

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router';

export const unstable_settings = {
  initialRouteName: '(tabs)',
};

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const theme = useAppTheme();
  const styles = getStyles(theme);
  const [fontsLoaded, fontError] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    Inter_400Regular: require('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf'),
    Inter_500Medium: require('@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf'),
    Inter_600SemiBold: require('@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf'),
    Inter_700Bold: require('@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf'),
  });
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<Error | null>(null);

  // Initialize database
  useEffect(() => {
    async function setup() {
      try {
        await initializeDatabase();
        setDbReady(true);
      } catch (err) {
        console.error('Database initialization failed:', err);
        setDbError(err instanceof Error ? err : new Error('Unknown DB error'));
      }
    }
    setup();
  }, []);

  // Expo Router uses Error Boundaries to catch errors in the navigation tree.
  useEffect(() => {
    if (fontError) throw fontError;
    if (dbError) throw dbError;
  }, [fontError, dbError]);

  useEffect(() => {
    if (fontsLoaded && dbReady) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, dbReady]);

  if (!fontsLoaded || !dbReady) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaProvider style={{ flex: 1 }}>
      <RootLayoutNav />
    </SafeAreaProvider>
  );
}

const routeForLaunchAction = (action: string): { pathname: string; params?: Record<string, string> } | null => {
  switch (action) {
    case 'open_captures':
      return { pathname: '/captures' };
    case 'add_card':
      return { pathname: '/transactions/add' };
    case 'add_cash':
      return { pathname: '/cash/add', params: { kind: 'spend', accountId: 'cash' } };
    case 'withdraw':
      return { pathname: '/cash/add', params: { kind: 'withdrawal' } };
    case 'open_cash':
      return { pathname: '/cash' };
    case 'open_dashboard':
      return { pathname: '/dashboard' };
    case 'open_bills':
      return { pathname: '/bills' };
    case 'open_loans':
      return { pathname: '/cash/loans' };
    case 'open_home':
    default:
      return action === 'open_home' ? { pathname: '/' } : null;
  }
};

function RootLayoutNav() {
  const theme = useAppTheme();
  const styles = getStyles(theme);
  const router = useRouter();
  const segments = useSegments();
  const { isAuthenticated, settings, loadSettings } = useSettingsStore();
  const { loadCards } = useCardsStore();
  const [isReady, setIsReady] = useState(false);
  const { pendingShare, pendingLaunchAction, setPendingShare, setPendingLaunchAction } = usePendingRouteStore();

  const unlocked = isAuthenticated || !settings.biometricEnabled;
  useCaptureSync(unlocked);

  useEffect(() => {
    if (Platform.OS === 'android' && Platform.Version >= 33) {
      void PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    }
    void syncNativeReminders();
  }, []);

  const navBase = theme.isDark ? NavDarkTheme : NavLightTheme;
  const navTheme = {
    ...navBase,
    colors: {
      ...navBase.colors,
      primary: theme.colors.primary,
      background: 'transparent',
      card: 'transparent',
      text: theme.colors.text,
      border: theme.colors.border,
      notification: theme.colors.primary,
    },
  };

  // Capture intents that arrive while the app is locked or starting: hold them
  // in the pending-route store and route them once authenticated.
  useEffect(() => {
    try {
      const share = SuiCapture.getInitialShare();
      if (share) setPendingShare(share);
      const action = SuiCapture.getLaunchAction();
      if (action && routeForLaunchAction(action)) setPendingLaunchAction(action);
    } catch {
      // module unavailable
    }
    const sub = SuiCapture.addShareListener((share) => {
      setPendingShare(share);
    });
    const launchSub = SuiCapture.addLaunchActionListener((action) => {
      if (routeForLaunchAction(action)) setPendingLaunchAction(action);
    });
    return () => {
      sub?.remove();
      launchSub?.remove();
    };
  }, []);

  useEffect(() => {
    if (!isReady || !unlocked || !settings.hasCompletedOnboarding) return;
    // Wait until we've landed in the main app — otherwise router.replace('/(tabs)')
    // from the auth effect can clobber this push.
    if (segments[0] === '(auth)' || segments[0] === 'onboarding') return;
    if (pendingShare) {
      setPendingShare(null);
      router.push({ pathname: '/captures/scan', params: { uri: pendingShare.uri } });
    } else if (pendingLaunchAction) {
      const route = routeForLaunchAction(pendingLaunchAction);
      setPendingLaunchAction(null);
      if (route) router.push(route as any);
    }
  }, [isReady, unlocked, settings.hasCompletedOnboarding, pendingShare, pendingLaunchAction, segments]);

  // Load settings and cards on mount
  useEffect(() => {
    async function load() {
      await loadSettings();
      await loadCards();
      setIsReady(true);
    }
    load();
  }, []);

  // Auth gate: redirect to unlock or onboarding based on state
  useEffect(() => {
    if (!isReady) return;

    const inAuthGroup = segments[0] === '(auth)';
    const inOnboarding = segments[0] === 'onboarding';

    if (!settings.hasCompletedOnboarding && !inOnboarding) {
      // First launch: go to onboarding
      router.replace('/onboarding');
    } else if (
      settings.hasCompletedOnboarding &&
      settings.biometricEnabled &&
      !isAuthenticated &&
      !inAuthGroup
    ) {
      // Not authenticated: go to unlock screen
      router.replace('/(auth)/unlock');
    } else if (isAuthenticated && inAuthGroup) {
      // Already authenticated: go to main app
      router.replace('/(tabs)');
    }
  }, [isAuthenticated, isReady, segments, settings.hasCompletedOnboarding, settings.biometricEnabled]);

  if (!isReady) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <Backdrop />
      <ThemeProvider value={navTheme}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: 'transparent' },
        }}
      >
        <Stack.Screen
          name="(auth)"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="onboarding"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="(tabs)"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="cards/index"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="cards/add"
          options={{
            headerShown: false,
            presentation: 'modal',
          }}
        />
        <Stack.Screen
          name="cards/[id]"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="cards/edit/[id]"
          options={{
            headerShown: false,
            presentation: 'modal',
          }}
        />
        <Stack.Screen
          name="settings/backup"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="settings/about"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="transactions/add"
          options={{
            headerShown: false,
            presentation: 'modal',
          }}
        />
        <Stack.Screen
          name="transactions/[id]"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="transactions/edit/[id]"
          options={{
            headerShown: false,
            presentation: 'modal',
          }}
        />
        <Stack.Screen
          name="transactions/history"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="categories/index"
          options={{
            headerShown: false,
            presentation: 'modal',
          }}
        />
        <Stack.Screen
          name="captures/index"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="captures/scan"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="settings/capture"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="statements/index"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="statements/[id]"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="cash/index"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="cash/add"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="cash/account"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="settings/activity"
          options={{
            headerShown: false,
          }}
        />
      </Stack>
      </ThemeProvider>
    </View>
  );
}

const getStyles = (theme: AppTheme) => StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.background,
  },
});
