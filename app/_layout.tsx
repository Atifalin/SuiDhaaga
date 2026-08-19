import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import 'react-native-reanimated';

import { initializeDatabase } from '@/src/database/database';
import { useSettingsStore } from '@/src/store/settings';
import { useCardsStore } from '@/src/store/cards';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';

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

function RootLayoutNav() {
  const theme = useAppTheme();
  const styles = getStyles(theme);
  const router = useRouter();
  const segments = useSegments();
  const { isAuthenticated, settings, loadSettings } = useSettingsStore();
  const { loadCards } = useCardsStore();
  const [isReady, setIsReady] = useState(false);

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
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.background },
          animation: 'fade',
        }}
      >
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="cards/index"
          options={{
            headerShown: true,
            title: 'Manage Cards',
            headerStyle: { backgroundColor: theme.colors.surface },
            headerTintColor: theme.colors.text,
          }}
        />
        <Stack.Screen
          name="cards/add"
          options={{
            headerShown: true,
            title: 'Add Card',
            presentation: 'modal',
            headerStyle: { backgroundColor: theme.colors.surface },
            headerTintColor: theme.colors.text,
          }}
        />
        <Stack.Screen
          name="cards/[id]"
          options={{
            headerShown: true,
            title: 'Card Details',
            headerStyle: { backgroundColor: theme.colors.surface },
            headerTintColor: theme.colors.text,
          }}
        />
        <Stack.Screen
          name="cards/edit/[id]"
          options={{
            headerShown: true,
            title: 'Edit Card',
            presentation: 'modal',
            headerStyle: { backgroundColor: theme.colors.surface },
            headerTintColor: theme.colors.text,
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
            headerShown: true,
            title: 'Add Expense',
            presentation: 'modal',
            headerStyle: { backgroundColor: theme.colors.surface },
            headerTintColor: theme.colors.text,
          }}
        />
        <Stack.Screen
          name="transactions/[id]"
          options={{
            headerShown: true,
            title: 'Transaction Details',
            headerStyle: { backgroundColor: theme.colors.surface },
            headerTintColor: theme.colors.text,
          }}
        />
        <Stack.Screen
          name="transactions/edit/[id]"
          options={{
            headerShown: true,
            title: 'Edit Transaction',
            presentation: 'modal',
            headerStyle: { backgroundColor: theme.colors.surface },
            headerTintColor: theme.colors.text,
          }}
        />
        <Stack.Screen
          name="transactions/history"
          options={{
            headerShown: true,
            title: 'Transaction History',
            headerStyle: { backgroundColor: theme.colors.surface },
            headerTintColor: theme.colors.text,
          }}
        />
        <Stack.Screen
          name="categories/index"
          options={{
            headerShown: true,
            title: 'Manage Categories',
            presentation: 'modal',
            headerStyle: { backgroundColor: theme.colors.surface },
            headerTintColor: theme.colors.text,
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
      </Stack>
    </>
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
