import { getDatabase } from '@/src/database/database';
import { insertActivityLog } from '@/src/database/queries/activityLog';

export interface LogActivityInput {
  event: string;
  title: string;
  amount?: number;
  refType?: string;
  refId?: string;
  captureId?: string;
  data?: Record<string, unknown>;
}

// Never throws; never blocks callers on failure.
export const logActivity = (input: LogActivityInput): Promise<void> => {
  return (async () => {
    try {
      const db = await getDatabase();
      await insertActivityLog(db, {
        event: input.event,
        title: input.title,
        amount: input.amount,
        refType: input.refType,
        refId: input.refId,
        captureId: input.captureId,
        data: input.data ? JSON.stringify(input.data) : undefined,
      });
    } catch {
      // logging must never break the app
    }
  })();
};
