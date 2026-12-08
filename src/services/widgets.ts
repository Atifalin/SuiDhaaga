import * as SuiWidgets from '@/modules/sui-widgets';

export function refreshHomeWidgets(): void {
  try {
    SuiWidgets.refreshWidgets();
  } catch {
    // Widget refreshes are best-effort and must never block app data writes.
  }
}
