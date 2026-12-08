import { requireNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

export type WidgetKind = 'quickAdd' | 'quickActions' | 'cash' | 'overview' | 'dashboard';

type SuiWidgetsNativeModule = {
  refreshWidgets(): void;
  canPinWidgets(): boolean;
  pinWidget(kind: WidgetKind): boolean;
};

let nativeModule: SuiWidgetsNativeModule | null = null;
if (Platform.OS === 'android') {
  try {
    nativeModule = requireNativeModule<SuiWidgetsNativeModule>('SuiWidgets');
  } catch {
    nativeModule = null;
  }
}

export function isAvailable(): boolean {
  return nativeModule !== null;
}

export function refreshWidgets(): void {
  try {
    nativeModule?.refreshWidgets();
  } catch {
    // Widgets are optional; never block app writes on a widget refresh.
  }
}

export function canPinWidgets(): boolean {
  if (!nativeModule) return false;
  try {
    return nativeModule.canPinWidgets();
  } catch {
    return false;
  }
}

export function pinWidget(kind: WidgetKind): boolean {
  if (!nativeModule) return false;
  try {
    return nativeModule.pinWidget(kind);
  } catch {
    return false;
  }
}
