import { logActivity } from '@/src/services/activityLog';
import { useCallback, useEffect, useState } from 'react';
import { Alert, PermissionsAndroid, Platform } from 'react-native';
import { getDatabase } from '@/src/database/database';
import { getSetting, setSetting } from '@/src/database/queries/settings';
import * as SuiCapture from '@/modules/sui-capture';

// Shared capture-source toggles (used by both the Smart Capture settings
// screen and the inline switches on the main Settings tab).
export function useCaptureToggles() {
  const [smsEnabled, setSmsEnabled] = useState(false);
  const [notifEnabled, setNotifEnabled] = useState(false);
  const [notifyOnCapture, setNotifyOnCapture] = useState(true);
  const [notifAccessGranted, setNotifAccessGranted] = useState(false);

  const load = useCallback(async () => {
    const db = await getDatabase();
    setSmsEnabled((await getSetting(db, 'captureSmsEnabled')) === 'true');
    setNotifEnabled((await getSetting(db, 'captureNotificationsEnabled')) === 'true');
    setNotifyOnCapture((await getSetting(db, 'captureNotify')) !== 'false');
    setNotifAccessGranted(SuiCapture.isNotificationAccessGranted());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const persist = async (key: string, value: string) => {
    const db = await getDatabase();
    await setSetting(db, key, value);
  };

  const toggleSms = async (value: boolean) => {
    if (value && Platform.OS === 'android') {
      const result = await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.READ_SMS,
        PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,
      ]);
      const granted = result[PermissionsAndroid.PERMISSIONS.READ_SMS] === PermissionsAndroid.RESULTS.GRANTED;
      if (!granted) {
        Alert.alert(
          'SMS permission denied',
          'On Android 13+ sideloaded apps may need "Allow restricted settings" enabled in App info before SMS access can be granted.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open App Info', onPress: () => SuiCapture.openAppDetailsSettings() },
          ]
        );
        return;
      }
    }
    setSmsEnabled(value);
    void logActivity({ event: 'capture_setting', title: `SMS capture ${value ? 'turned on' : 'turned off'}`, refType: 'setting', data: { key: 'captureSmsEnabled', value } });
    await persist('captureSmsEnabled', String(value));
    SuiCapture.setSourceEnabled('sms', value);
  };

  const toggleNotifications = async (value: boolean) => {
    if (value && !notifAccessGranted) {
      Alert.alert(
        'Notification access needed',
        'SuiDhaaga reads bank and payment app notifications to detect card transactions. Enable it in the next screen, then come back.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open settings', onPress: () => SuiCapture.openNotificationAccessSettings() },
        ]
      );
      return;
    }
    setNotifEnabled(value);
    await persist('captureNotificationsEnabled', String(value));
    SuiCapture.setSourceEnabled('notification', value);
  };

  const toggleNotify = async (value: boolean) => {
    setNotifyOnCapture(value);
    void logActivity({ event: 'capture_setting', title: `Capture notifications ${value ? 'turned on' : 'turned off'}`, refType: 'setting', data: { key: 'captureNotify', value } });
    await persist('captureNotify', String(value));
    SuiCapture.setNotifyEnabled(value);
  };

  return {
    smsEnabled,
    notifEnabled,
    notifyOnCapture,
    notifAccessGranted,
    setNotifAccessGranted,
    toggleSms,
    toggleNotifications,
    toggleNotify,
    reload: load,
  };
}
