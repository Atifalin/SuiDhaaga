import { useEffect } from 'react';
import { AppState } from 'react-native';
import * as SuiCapture from '@/modules/sui-capture';
import { useCapturesStore } from '@/src/store/captures';
import { syncPending, syncNativeFlags, catchUpSmsScan } from './ingest';

export function useCaptureSync(enabled: boolean) {
  const refreshPending = useCapturesStore((s) => s.refreshPending);

  useEffect(() => {
    if (!enabled) return;

    // Keep native capture gates in sync with DB settings on every app start.
    syncNativeFlags().then(() => refreshPending());
    // Catch-up inbox scan for messages that arrived while the app was closed.
    catchUpSmsScan().then((n) => {
      if (n > 0) refreshPending();
    });

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refreshPending();
        catchUpSmsScan().then((n) => {
          if (n > 0) refreshPending();
        });
      }
    });

    const queuedSub = SuiCapture.addCaptureQueuedListener(() => {
      syncPending().then(() => refreshPending());
    });

    return () => {
      appStateSub.remove();
      queuedSub?.remove();
    };
  }, [enabled, refreshPending]);
}
