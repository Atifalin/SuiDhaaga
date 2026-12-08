import { requireNativeModule, EventEmitter, EventSubscription } from 'expo-modules-core';
import { Platform } from 'react-native';

export type RawMessage = {
  id: string;
  source: 'sms' | 'notification';
  sender: string;
  packageName?: string;
  body: string;
  timestamp: number;
};

export type SharedImage = { uri: string; mimeType: string };

type SuiCaptureNativeModule = {
  readSmsInbox(sinceMs: number, limit: number): Promise<RawMessage[]>;
  drainPendingQueue(): Promise<RawMessage[]>;
  isNotificationAccessGranted(): boolean;
  openNotificationAccessSettings(): void;
  openAppDetailsSettings(): void;
  setNotifyEnabled(enabled: boolean): void;
  setSourceEnabled(source: 'sms' | 'notification', enabled: boolean): void;
  isIgnoringBatteryOptimizations(): boolean;
  requestIgnoreBatteryOptimizations(): void;
  recognizeText(uri: string): Promise<{ text: string }>;
  getInitialShare(): SharedImage | null;
  getLaunchAction(): string | null;
};

type SuiCaptureEvents = {
  onShare: (share: SharedImage) => void;
  onCaptureQueued: () => void;
  onLaunchAction: (event: { action: string }) => void;
};

let nativeModule: SuiCaptureNativeModule | null = null;
if (Platform.OS === 'android') {
  try {
    nativeModule = requireNativeModule<SuiCaptureNativeModule>('SuiCapture');
  } catch {
    nativeModule = null;
  }
}

const emitter = nativeModule
  ? new EventEmitter<SuiCaptureEvents>(nativeModule as never)
  : null;

export function isAvailable(): boolean {
  return nativeModule !== null;
}

export async function readSmsInbox(sinceMs: number, limit: number): Promise<RawMessage[]> {
  if (!nativeModule) return [];
  try {
    return await nativeModule.readSmsInbox(sinceMs, limit);
  } catch {
    return [];
  }
}

export async function drainPendingQueue(): Promise<RawMessage[]> {
  if (!nativeModule) return [];
  try {
    return await nativeModule.drainPendingQueue();
  } catch {
    return [];
  }
}

export function isNotificationAccessGranted(): boolean {
  if (!nativeModule) return false;
  try {
    return nativeModule.isNotificationAccessGranted();
  } catch {
    return false;
  }
}

export function openNotificationAccessSettings(): void {
  try {
    nativeModule?.openNotificationAccessSettings();
  } catch {
    // no-op
  }
}

export function openAppDetailsSettings(): void {
  try {
    nativeModule?.openAppDetailsSettings();
  } catch {
    // no-op
  }
}

export function setNotifyEnabled(enabled: boolean): void {
  try {
    nativeModule?.setNotifyEnabled(enabled);
  } catch {
    // no-op
  }
}

export function isIgnoringBatteryOptimizations(): boolean {
  if (!nativeModule) return false;
  try {
    return nativeModule.isIgnoringBatteryOptimizations();
  } catch {
    return false;
  }
}

export function requestIgnoreBatteryOptimizations(): void {
  try {
    nativeModule?.requestIgnoreBatteryOptimizations();
  } catch {
    // no-op
  }
}

export function setSourceEnabled(source: 'sms' | 'notification', enabled: boolean): void {
  try {
    nativeModule?.setSourceEnabled(source, enabled);
  } catch {
    // no-op
  }
}

export async function recognizeText(uri: string): Promise<{ text: string }> {
  if (!nativeModule) return { text: '' };
  try {
    return await nativeModule.recognizeText(uri);
  } catch {
    return { text: '' };
  }
}

export function getInitialShare(): SharedImage | null {
  if (!nativeModule) return null;
  try {
    return nativeModule.getInitialShare();
  } catch {
    return null;
  }
}

export function getLaunchAction(): string | null {
  if (!nativeModule) return null;
  try {
    return nativeModule.getLaunchAction();
  } catch {
    return null;
  }
}

export function addShareListener(listener: (share: SharedImage) => void): EventSubscription | undefined {
  return emitter?.addListener('onShare', listener);
}

export function addCaptureQueuedListener(listener: () => void): EventSubscription | undefined {
  return emitter?.addListener('onCaptureQueued', listener);
}

export function addLaunchActionListener(listener: (action: string) => void): EventSubscription | undefined {
  return emitter?.addListener('onLaunchAction', (event) => listener(event.action));
}
