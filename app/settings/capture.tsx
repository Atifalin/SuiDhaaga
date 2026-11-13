import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  TextInput,
  Alert,
  Platform,
  StatusBar,
  PermissionsAndroid,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';

import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import * as SuiCapture from '@/modules/sui-capture';
import { getDatabase } from '@/src/database/database';
import { getSetting, setSetting } from '@/src/database/queries/settings';
import { scanSmsInbox } from '@/src/services/capture/ingest';
import * as WebBrowser from 'expo-web-browser';
import {
  AI_PROVIDERS,
  getProvider,
  getApiKey,
  setApiKey as saveApiKey,
  getSelectedProviderId,
  getModelFor,
} from '@/src/services/capture/ai';
import type { AiProviderId } from '@/src/services/capture/ai';
import { useCapturesStore } from '@/src/store/captures';
import { ScreenHeader } from '@/src/components/ui';
import { useCaptureToggles } from '@/src/services/capture/useCaptureToggles';

export default function CaptureSettingsScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const { clearDismissed } = useCapturesStore();

  const {
    smsEnabled, notifEnabled, notifyOnCapture, notifAccessGranted,
    setNotifAccessGranted, toggleSms, toggleNotifications, toggleNotify,
  } = useCaptureToggles();
  const [postNotifGranted, setPostNotifGranted] = useState(true);
  const [providerId, setProviderId] = useState<AiProviderId>('gemini');
  const [apiKey, setApiKey] = useState('');
  const [hasApiKey, setHasApiKey] = useState(false);
  const [savedKeys, setSavedKeys] = useState<Partial<Record<AiProviderId, boolean>>>({});
  const [showKey, setShowKey] = useState(false);
  const [aiModel, setAiModel] = useState('gemini-3.5-flash');
  const [cloudParsing, setCloudParsing] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [batteryOk, setBatteryOk] = useState(false);

  const load = useCallback(async () => {
    const db = await getDatabase();
    setCloudParsing((await getSetting(db, 'cloudParsingEnabled')) === 'true');
    const id = await getSelectedProviderId();
    setProviderId(id);
    setAiModel(await getModelFor(id));
    setNotifAccessGranted(SuiCapture.isNotificationAccessGranted());
    setBatteryOk(SuiCapture.isIgnoringBatteryOptimizations());
    const keys: Partial<Record<AiProviderId, boolean>> = {};
    for (const p of AI_PROVIDERS) {
      keys[p.id] = !!(await getApiKey(p.id));
    }
    setSavedKeys(keys);
    setHasApiKey(!!keys[id]);
    if (Platform.OS === 'android' && Platform.Version >= 33) {
      const granted = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      setPostNotifGranted(granted);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      setNotifAccessGranted(SuiCapture.isNotificationAccessGranted());
      setBatteryOk(SuiCapture.isIgnoringBatteryOptimizations());
    }, [])
  );





  const persist = async (key: string, value: string) => {
    const db = await getDatabase();
    await setSetting(db, key, value);
  };

  const requestPostNotifications = async () => {
    if (Platform.OS === 'android' && Platform.Version >= 33) {
      const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      setPostNotifGranted(result === PermissionsAndroid.RESULTS.GRANTED);
    }
  };

  const handleScan = async () => {
    setScanning(true);
    try {
      const count = await scanSmsInbox(30);
      Alert.alert('SMS Scan', `Found ${count} new transaction${count === 1 ? '' : 's'} to review.`);
    } finally {
      setScanning(false);
    }
  };

  const selectProvider = async (id: AiProviderId) => {
    setProviderId(id);
    setApiKey('');
    setShowKey(false);
    setTestResult(null);
    setHasApiKey(!!savedKeys[id]);
    setAiModel(await getModelFor(id));
    await persist('aiProvider', id);
  };

  const saveKey = async () => {
    const trimmed = apiKey.trim();
    if (!trimmed) return;
    await saveApiKey(providerId, trimmed);
    setApiKey('');
    setHasApiKey(true);
    setSavedKeys((k) => ({ ...k, [providerId]: true }));
  };

  const clearKey = async () => {
    await saveApiKey(providerId, null);
    setHasApiKey(false);
    setSavedKeys((k) => ({ ...k, [providerId]: false }));
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const key = apiKey.trim() || (await getApiKey(providerId));
      if (!key) {
        setTestResult('No key saved');
        return;
      }
      const model = aiModel.trim() || getProvider(providerId).defaultModel;
      await getProvider(providerId).testKey({ apiKey: key, model, signal: AbortSignal.timeout(15000) });
      setTestResult('Connected');
    } catch (e) {
      setTestResult((e as Error)?.message ?? 'Connection failed');
    } finally {
      setTesting(false);
    }
  };

  const provider = getProvider(providerId);

  return (
    <View style={styles.container}>
      <ScreenHeader title="Auto Capture" />

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.sectionTitle}>Sources</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>SMS capture</Text>
              <Text style={styles.rowSubtitle}>Detect transactions from bank SMS</Text>
            </View>
            <Switch value={smsEnabled} onValueChange={toggleSms} />
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Notification capture</Text>
              <Text style={styles.rowSubtitle}>
                {notifAccessGranted ? 'Access granted' : 'Needs notification access'}
              </Text>
            </View>
            <Switch value={notifEnabled} onValueChange={toggleNotifications} />
          </View>
          {!notifAccessGranted && (
            <TouchableOpacity style={styles.linkButton} onPress={() => SuiCapture.openNotificationAccessSettings()}>
              <Text style={styles.linkText}>Open notification access settings ›</Text>
            </TouchableOpacity>
          )}
          {!notifAccessGranted && (
            <TouchableOpacity style={styles.linkButton} onPress={() => SuiCapture.openAppDetailsSettings()}>
              <Text style={styles.linkText}>Open App Info (Allow restricted settings) ›</Text>
            </TouchableOpacity>
          )}
        </View>

        <Text style={styles.sectionTitle}>Alerts</Text>
        <View style={styles.card}>
          {!postNotifGranted && (
            <TouchableOpacity style={styles.row} onPress={requestPostNotifications}>
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>Notification permission</Text>
                <Text style={styles.rowSubtitle}>Tap to grant</Text>
              </View>
            </TouchableOpacity>
          )}
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Notify me on new transaction</Text>
              <Text style={styles.rowSubtitle}>Show a notification when something is captured</Text>
            </View>
            <Switch value={notifyOnCapture} onValueChange={toggleNotify} />
          </View>
        </View>

        <Text style={styles.sectionTitle}>Backfill</Text>
        <View style={styles.card}>
          <TouchableOpacity style={styles.row} onPress={handleScan} disabled={scanning}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{scanning ? 'Scanning…' : 'Scan last 30 days of SMS'}</Text>
              <Text style={styles.rowSubtitle}>Import past bank SMS into the review inbox</Text>
            </View>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>Works when the app is closed</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Battery optimisation</Text>
              <Text style={styles.rowSubtitle}>
                {batteryOk ? 'Exempt — the app can wake up for new messages' : 'Recommended: exempt SuiDhaaga so captures arrive even when the app is closed'}
              </Text>
            </View>
            {!batteryOk && (
              <TouchableOpacity style={styles.smallButton} onPress={() => {
                SuiCapture.requestIgnoreBatteryOptimizations();
                setTimeout(() => setBatteryOk(SuiCapture.isIgnoringBatteryOptimizations()), 1500);
              }}>
                <Text style={styles.smallButtonText}>Allow</Text>
              </TouchableOpacity>
            )}
          </View>
          <Text style={styles.helperText}>
            Samsung: Settings → Battery → Background usage limits → add SuiDhaaga to "Never sleeping apps".
          </Text>
          <Text style={styles.helperText}>
            Don't force-stop the app from App info — Android blocks its receivers until you open it again.
          </Text>
        </View>

        <Text style={styles.sectionTitle}>AI assist (optional)</Text>
        <View style={styles.card}>
          <View style={styles.fieldBlock}>
            <Text style={styles.label}>Provider</Text>
            <View style={styles.chipRow}>
              {AI_PROVIDERS.map((p) => (
                <TouchableOpacity
                  key={p.id}
                  style={[styles.chip, p.id === providerId && styles.chipActive]}
                  onPress={() => selectProvider(p.id)}
                >
                  <Text style={[styles.chipText, p.id === providerId && styles.chipTextActive]}>
                    {p.name}{savedKeys[p.id] ? '  ✓' : ''}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <View style={styles.fieldBlock}>
            <Text style={styles.label}>API key {hasApiKey ? '(saved)' : ''}</Text>
            <View style={styles.keyRow}>
              <TextInput
                style={[styles.input, styles.keyInput]}
                value={apiKey}
                onChangeText={setApiKey}
                placeholder={hasApiKey ? '••••••••••••' : provider.keyPlaceholder}
                placeholderTextColor={theme.colors.textTertiary}
                secureTextEntry={!showKey}
                autoCapitalize="none"
              />
              <TouchableOpacity style={styles.smallButton} onPress={() => setShowKey((v) => !v)}>
                <Text style={styles.smallButtonText}>{showKey ? 'Hide' : 'Show'}</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.buttonRow}>
              <TouchableOpacity style={styles.smallButton} onPress={saveKey}>
                <Text style={styles.smallButtonText}>Save key</Text>
              </TouchableOpacity>
              {hasApiKey && (
                <TouchableOpacity style={styles.smallButton} onPress={clearKey}>
                  <Text style={styles.smallButtonText}>Clear</Text>
                </TouchableOpacity>
              )}
            </View>
            <TouchableOpacity
              style={styles.getKeyButton}
              onPress={() => WebBrowser.openBrowserAsync(provider.keyUrl)}
            >
              <Text style={styles.getKeyText}>Get API key</Text>
            </TouchableOpacity>
            <Text style={styles.helperText}>
              Opens {provider.name}'s console — create a key, copy it, paste here.
            </Text>
          </View>
          <View style={styles.fieldBlock}>
            <Text style={styles.label}>Model</Text>
            <TextInput
              style={styles.input}
              value={aiModel}
              onChangeText={setAiModel}
              onBlur={() => persist(`aiModel_${providerId}`, aiModel)}
              autoCapitalize="none"
            />
            <View style={styles.buttonRow}>
              <TouchableOpacity
                style={styles.smallButton}
                onPress={() => {
                  setAiModel(provider.defaultModel);
                  persist(`aiModel_${providerId}`, provider.defaultModel);
                }}
              >
                <Text style={styles.smallButtonText}>Reset to default</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.smallButton} onPress={handleTest} disabled={testing}>
                <Text style={styles.smallButtonText}>{testing ? 'Testing…' : 'Test connection'}</Text>
              </TouchableOpacity>
            </View>
            {testResult && (
              <Text style={[styles.helperText, { color: testResult === 'Connected' ? theme.colors.primary : theme.colors.danger }]}>
                {testResult}
              </Text>
            )}
          </View>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Use {provider.name} for screenshots</Text>
              <Text style={styles.rowSubtitle}>
                Only the screenshot image is sent to the selected provider — nothing else leaves your phone.
              </Text>
            </View>
            <Switch
              value={cloudParsing}
              onValueChange={async (v) => {
                setCloudParsing(v);
                await persist('cloudParsingEnabled', String(v));
              }}
            />
          </View>
        </View>

        <Text style={styles.sectionTitle}>Maintenance</Text>
        <View style={styles.card}>
          <TouchableOpacity style={styles.row} onPress={clearDismissed}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: theme.colors.danger }]}>Clear dismissed captures</Text>
            </View>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing['2xl'],
    paddingVertical: theme.spacing.md,
  },
  headerLink: {
    color: theme.colors.primary,
    fontSize: theme.typography.sizes.md,
    width: 50,
  },
  headerTitle: {
    fontSize: theme.typography.sizes.lg,
    fontWeight: '700',
    color: theme.colors.text,
  },
  content: {
    paddingHorizontal: theme.spacing['2xl'],
    paddingBottom: insets.bottom + 40,
  },
  sectionTitle: {
    fontSize: theme.typography.sizes.xs,
    fontWeight: '600',
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: theme.spacing.xl,
    marginBottom: theme.spacing.sm,
  },
  card: {
    backgroundColor: theme.colors.glass,
    borderRadius: theme.radii.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: theme.spacing.md,
  },
  rowText: { flex: 1, marginRight: theme.spacing.md },
  rowTitle: {
    fontSize: theme.typography.sizes.md,
    fontWeight: '500',
    color: theme.colors.text,
  },
  rowSubtitle: {
    fontSize: theme.typography.sizes.xs,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: theme.colors.border,
  },
  linkButton: {
    paddingVertical: theme.spacing.sm,
  },
  linkText: {
    color: theme.colors.primary,
    fontSize: theme.typography.sizes.sm,
  },
  fieldBlock: {
    paddingVertical: theme.spacing.md,
  },
  label: {
    fontSize: theme.typography.sizes.xs,
    fontWeight: '500',
    color: theme.colors.textSecondary,
    marginBottom: theme.spacing.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: theme.colors.background,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.lg,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    fontSize: theme.typography.sizes.md,
    color: theme.colors.text,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.sm,
  },
  smallButton: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  smallButtonText: {
    color: theme.colors.text,
    fontSize: theme.typography.sizes.sm,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  chip: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.full ?? 999,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  chipActive: {
    backgroundColor: theme.colors.accentSoft ?? theme.colors.glass,
    borderColor: theme.colors.primary,
  },
  chipText: {
    color: theme.colors.textSecondary,
    fontSize: theme.typography.sizes.sm,
  },
  chipTextActive: {
    color: theme.colors.text,
    fontWeight: '600',
  },
  keyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  keyInput: { flex: 1 },
  getKeyButton: {
    marginTop: theme.spacing.md,
    borderRadius: theme.radii.lg,
    paddingVertical: theme.spacing.md,
    alignItems: 'center',
    backgroundColor: theme.colors.accentSoft ?? theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  getKeyText: {
    color: theme.colors.ink ?? theme.colors.text,
    fontSize: theme.typography.sizes.md,
    fontWeight: '600',
  },
  helperText: {
    marginTop: theme.spacing.sm,
    fontSize: theme.typography.sizes.xs,
    color: theme.colors.textSecondary,
  },
});
