import * as SQLite from 'expo-sqlite';
import { ActivityLogEntry } from '@/src/types';

const mapRow = (row: any): ActivityLogEntry => ({
  id: row.id,
  at: row.at,
  event: row.event,
  title: row.title,
  amount: row.amount ?? undefined,
  refType: row.ref_type || undefined,
  refId: row.ref_id || undefined,
  captureId: row.capture_id || undefined,
  data: row.data || undefined,
});

const PRUNE_LIMIT = 20000;
const PRUNE_CHECK_EVERY = 200;
let insertsSinceCheck = PRUNE_CHECK_EVERY; // force a check on the first insert after app start

export const insertActivityLog = async (
  db: SQLite.SQLiteDatabase,
  entry: Omit<ActivityLogEntry, 'id' | 'at'> & { at?: number }
): Promise<void> => {
  await db.runAsync(
    `INSERT INTO activity_log (at, event, title, amount, ref_type, ref_id, capture_id, data)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.at ?? Date.now(), entry.event, entry.title,
      entry.amount ?? null, entry.refType || null, entry.refId || null,
      entry.captureId || null, entry.data || null,
    ]
  );
  insertsSinceCheck += 1;
  if (insertsSinceCheck < PRUNE_CHECK_EVERY) return;
  insertsSinceCheck = 0;
  const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM activity_log');
  if ((row?.count ?? 0) <= PRUNE_LIMIT) return;
  await db.runAsync(
    `DELETE FROM activity_log WHERE id <= (SELECT id FROM activity_log ORDER BY id DESC LIMIT 1 OFFSET ${PRUNE_LIMIT})`
  );
};

export interface ActivityLogQuery {
  limit?: number;
  offset?: number;
  search?: string;
  events?: string[];
}

export const getActivityLog = async (
  db: SQLite.SQLiteDatabase,
  q: ActivityLogQuery = {}
): Promise<ActivityLogEntry[]> => {
  const where: string[] = [];
  const params: any[] = [];
  if (q.search) {
    where.push('title LIKE ?');
    params.push(`%${q.search}%`);
  }
  if (q.events && q.events.length) {
    where.push(`event IN (${q.events.map(() => '?').join(',')})`);
    params.push(...q.events);
  }
  const rows = await db.getAllAsync(
    `SELECT * FROM activity_log ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY at DESC, id DESC LIMIT ? OFFSET ?`,
    [...params, q.limit ?? 100, q.offset ?? 0]
  );
  return rows.map(mapRow);
};

export const getActivityLogStats = async (
  db: SQLite.SQLiteDatabase
): Promise<{ count: number; bytes: number }> => {
  const row = await db.getFirstAsync<{ count: number; bytes: number }>(
    `SELECT COUNT(*) AS count,
            COALESCE(SUM(LENGTH(event) + LENGTH(title) + COALESCE(LENGTH(data), 0)), 0) AS bytes
     FROM activity_log`
  );
  return { count: row?.count ?? 0, bytes: row?.bytes ?? 0 };
};
