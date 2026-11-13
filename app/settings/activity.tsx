import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, SectionList, TextInput, TouchableOpacity,
  Platform, StatusBar,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets, EdgeInsets } from 'react-native-safe-area-context';
import { AppTheme } from '@/src/constants/theme';
import { useAppTheme } from '@/src/hooks/useAppTheme';
import { getDatabase } from '@/src/database/database';
import { getActivityLog, getActivityLogStats } from '@/src/database/queries/activityLog';
import { getCaptureById } from '@/src/database/queries/captures';
import { getTransactionById } from '@/src/database/queries/transactions';
import { getAccountEntryById, getAccountById } from '@/src/database/queries/accounts';
import { getAllCards } from '@/src/database/queries/cards';
import { ActivityLogEntry, Capture } from '@/src/types';
import { ScreenHeader, Chip, EmptyState, GlassCard, Button } from '@/src/components/ui';
import {
  IconFileText, IconInbox, IconMessage, IconImage, IconDollar,
  IconCreditCard, IconSettings, IconPlus, IconEdit, IconTrash,
} from '@/src/components/common/Icons';
import { formatDisplayDate, formatDisplayDateTime, toLocalISODate } from '@/src/utils/dates';
import { useSettingsStore } from '@/src/store/settings';

const PAGE = 100;

const FILTERS: Array<{ label: string; value: string; events?: string[] }> = [
  { label: 'All', value: 'all' },
  {
    label: 'Auto-captured',
    value: 'auto',
    events: ['capture_created', 'message_ignored', 'duplicate_skipped', 'capture_merged', 'inbox_scan', 'capture_added'],
  },
  {
    label: 'Manual',
    value: 'manual',
    events: ['transaction_added', 'transaction_edited', 'account_entry_added', 'account_entry_edited', 'withdrawal_added', 'cash_on_hand_set', 'bank_balance_set', 'card_added', 'card_edited', 'account_added', 'account_edited'],
  },
  {
    label: 'Cards',
    value: 'cards',
    events: ['transaction_added', 'transaction_edited', 'transaction_deleted', 'transaction_restored', 'transaction_purged', 'card_added', 'card_edited', 'card_deleted', 'statement_payment'],
  },
  {
    label: 'Cash & Bank',
    value: 'cash',
    events: ['account_entry_added', 'account_entry_edited', 'account_entry_deleted', 'account_entry_restored', 'account_entry_purged', 'withdrawal_added', 'cash_on_hand_set', 'bank_balance_set', 'account_added', 'account_edited', 'account_deleted'],
  },
  {
    label: 'System',
    value: 'system',
    events: ['data_wiped', 'backup_created', 'backup_restored', 'export', 'capture_settings_changed', 'dismissed_cleared', 'capture_dismissed', 'capture_retargeted'],
  },
];

function iconFor(entry: ActivityLogEntry, theme: AppTheme): { icon: React.ReactNode; bg: string } {
  const size = 16;
  if (entry.event.includes('deleted') || entry.event.includes('purged') || entry.event === 'data_wiped')
    return { icon: <IconTrash size={size} color={theme.colors.danger} />, bg: theme.colors.dangerSoft };
  if (entry.event.startsWith('capture_') || entry.event === 'message_ignored' || entry.event === 'inbox_scan' || entry.event === 'duplicate_skipped' || entry.event === 'capture_merged')
    return { icon: <IconInbox size={size} color={theme.colors.primary} />, bg: theme.colors.accentSoft };
  if (entry.event.startsWith('account_') || entry.event === 'withdrawal_added' || entry.event === 'cash_on_hand_set' || entry.event === 'bank_balance_set')
    return { icon: <IconDollar size={size} color={theme.colors.warning} />, bg: theme.colors.warningSoft };
  if (entry.event.startsWith('transaction_') || entry.event.startsWith('card_') || entry.event === 'statement_payment')
    return { icon: <IconCreditCard size={size} color={theme.colors.secondary} />, bg: theme.colors.positiveSoft };
  if (entry.event === 'capture_settings_changed' || entry.event.startsWith('backup') || entry.event === 'export')
    return { icon: <IconSettings size={size} color="#9A5B66" />, bg: 'rgba(154, 91, 102, 0.12)' };
  return { icon: <IconFileText size={size} color={theme.colors.textSecondary} />, bg: theme.colors.accentSoft };
}

const EVENT_LABELS: Record<string, string> = {
  capture_created: 'Message captured for review',
  capture_added: 'Capture added to your records',
  capture_dismissed: 'Capture dismissed',
  capture_merged: 'Two captures merged',
  capture_retargeted: 'Capture retargeted',
  duplicate_skipped: 'Duplicate skipped',
  message_ignored: 'Message ignored',
  inbox_scan: 'SMS inbox scanned',
  dismissed_cleared: 'Dismissed captures cleared',
  account_entry_added: 'Entry added',
  account_entry_edited: 'Entry edited',
  account_entry_deleted: 'Entry deleted',
  account_entry_restored: 'Entry restored',
  account_entry_purged: 'Entry permanently deleted',
  account_added: 'Account added',
  account_edited: 'Account edited',
  account_deleted: 'Account deleted',
  withdrawal_added: 'Cash withdrawal',
  cash_on_hand_set: 'Cash on hand set',
  bank_balance_set: 'Bank balance updated',
  transaction_added: 'Expense added',
  transaction_edited: 'Expense edited',
  transaction_deleted: 'Expense deleted',
  transaction_restored: 'Expense restored',
  transaction_purged: 'Expense permanently deleted',
  card_added: 'Card added',
  card_edited: 'Card edited',
  card_deleted: 'Card deleted',
  statement_payment: 'Statement payment',
  backup_created: 'Backup created',
  backup_restored: 'Backup restored',
  export: 'Data exported',
  capture_settings_changed: 'Capture settings changed',
  data_wiped: 'All data wiped',
};

const eventLabel = (event: string) => EVENT_LABELS[event] || event.replace(/_/g, ' ');

const dayLabel = (at: number, dateFormat?: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD') =>
  formatDisplayDate(toLocalISODate(new Date(at)), dateFormat);

const timeLabel = (at: number) =>
  new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

const CONFIDENCE_LABEL = (c: number) => (c >= 0.75 ? 'Sure' : c >= 0.5 ? 'Fairly sure' : 'Unsure');

export default function ActivityLogScreen() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = getStyles(theme, insets);
  const router = useRouter();
  const { settings } = useSettingsStore();

  const [entries, setEntries] = useState<ActivityLogEntry[]>([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [expandedCapture, setExpandedCapture] = useState<Capture | null>(null);
  const [refExists, setRefExists] = useState<{ exists: boolean; route?: string } | null>(null);
  const [stats, setStats] = useState({ count: 0, bytes: 0 });
  const [hasMore, setHasMore] = useState(false);

  const load = useCallback(async (offset = 0) => {
    const db = await getDatabase();
    const f = FILTERS.find((x) => x.value === filter);
    const rows = await getActivityLog(db, {
      limit: PAGE,
      offset,
      search: search.trim() || undefined,
      events: f?.events,
    });
    setHasMore(rows.length === PAGE);
    setEntries((prev) => (offset === 0 ? rows : [...prev, ...rows]));
    setStats(await getActivityLogStats(db));
  }, [filter, search]);

  useEffect(() => {
    load(0);
  }, [load]);

  const sections = useMemo(() => {
    const map = new Map<string, ActivityLogEntry[]>();
    entries.forEach((e) => {
      const label = dayLabel(e.at, settings.dateFormat);
      if (!map.has(label)) map.set(label, []);
      map.get(label)!.push(e);
    });
    return [...map.entries()].map(([title, data]) => ({ title, data }));
  }, [entries]);

  const expand = async (entry: ActivityLogEntry) => {
    if (expandedId === entry.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(entry.id);
    setExpandedCapture(null);
    setRefExists(null);
    try {
      const db = await getDatabase();
      if (entry.captureId) {
        setExpandedCapture(await getCaptureById(db, entry.captureId));
      }
      if (entry.refType === 'transaction' && entry.refId) {
        const tx = await getTransactionById(db, entry.refId);
        setRefExists(tx && !tx.isDeleted ? { exists: true, route: `/transactions/${entry.refId}` } : { exists: false });
      } else if (entry.refType === 'account_entry' && entry.refId) {
        const e = await getAccountEntryById(db, entry.refId);
        setRefExists(e && !e.isDeleted ? { exists: true, route: `/cash` } : { exists: false });
      } else if (entry.refType === 'card' && entry.refId) {
        const cards = await getAllCards(db);
        setRefExists(cards.some((c) => c.id === entry.refId) ? { exists: true, route: `/cards/${entry.refId}` } : { exists: false });
      } else if (entry.refType === 'account' && entry.refId) {
        const a = await getAccountById(db, entry.refId);
        setRefExists(a ? { exists: true, route: '/cash' } : { exists: false });
      }
    } catch {
      // detail lookup best-effort
    }
  };

  const sourceLabel = (cap: Capture | null, entry: ActivityLogEntry) => {
    if (cap) {
      if (cap.source === 'sms') return `SMS${cap.sender ? ` from ${cap.sender}` : ''}`;
      if (cap.source === 'notification') return `${cap.sourceApp || 'an app'} notification`;
      if (cap.source === 'screenshot') return 'Screenshot';
      return 'Pasted text';
    }
    return 'Entered by hand';
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title="Activity Log" />
      <View style={styles.toolbar}>
        <TextInput
          style={styles.search}
          value={search}
          onChangeText={setSearch}
          placeholder="Search…"
          placeholderTextColor={theme.colors.textTertiary}
        />
        <View style={styles.chips}>
          {FILTERS.map((f) => (
            <Chip key={f.value} label={f.label} selected={filter === f.value} onPress={() => setFilter(f.value)} />
          ))}
        </View>
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.content}
        stickySectionHeadersEnabled={false}
        ListEmptyComponent={
          <EmptyState
            icon={<IconFileText size={24} color={theme.colors.textTertiary} />}
            title="Nothing logged yet"
            subtitle="Everything the app does will appear here"
          />
        }
        renderSectionHeader={({ section }) => <Text style={styles.dayHeader}>{section.title}</Text>}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.row} onPress={() => expand(item)} activeOpacity={0.8}>
            {(() => { const { icon, bg } = iconFor(item, theme); return <View style={[styles.rowIcon, { backgroundColor: bg }]}>{icon}</View>; })()}
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{item.title}</Text>
              <Text style={styles.rowTime}>{timeLabel(item.at)}</Text>
            </View>
            {item.amount != null && <Text style={styles.rowAmount}>₹{item.amount.toLocaleString('en-IN')}</Text>}
            {expandedId === item.id && (
              <GlassCard style={styles.detail}>
                <DetailRow label="When" value={formatDisplayDateTime(item.at)} theme={theme} />
                <DetailRow label="What happened" value={eventLabel(item.event)} theme={theme} />
                <DetailRow label="Came from" value={sourceLabel(expandedCapture, item)} theme={theme} />
                {expandedCapture && (
                  <>
                    <View style={styles.detailBlock}>
                      <Text style={styles.detailLabel}>Original message</Text>
                      <Text style={styles.detailValue} selectable>{expandedCapture.rawText}</Text>
                    </View>
                    <DetailRow
                      label="What the app understood"
                      value={[
                        expandedCapture.amount != null ? `₹${expandedCapture.amount}` : null,
                        expandedCapture.merchant ? `paid to ${expandedCapture.merchant}` : null,
                        expandedCapture.cardLastFour ? `ending ${expandedCapture.cardLastFour}` : null,
                        expandedCapture.bankHint,
                        expandedCapture.txnDate,
                        expandedCapture.availableBalance != null ? `balance ₹${expandedCapture.availableBalance}` : null,
                        `confidence: ${CONFIDENCE_LABEL(expandedCapture.confidence)}`,
                        `read by ${expandedCapture.parseEngine === 'ai' ? 'AI' : 'on-device rules'}`,
                      ].filter(Boolean).join(' · ')}
                      theme={theme}
                    />
                  </>
                )}
                {refExists && (
                  <View style={styles.detailBlock}>
                    <Text style={styles.detailLabel}>Result</Text>
                    {refExists.exists ? (
                      <Button label="Open" variant="secondary" size="md" onPress={() => router.push(refExists.route as any)} />
                    ) : (
                      <Text style={styles.detailValue}>Deleted since</Text>
                    )}
                  </View>
                )}
                {item.data && (
                  <DetailRow label="Details" value={prettyData(item.data)} theme={theme} />
                )}
              </GlassCard>
            )}
          </TouchableOpacity>
        )}
        ListFooterComponent={
          <View style={styles.footer}>
            {hasMore && (
              <Button label="Load more" variant="secondary" size="md" onPress={() => load(entries.length)} />
            )}
            <Text style={styles.footerText}>
              {stats.count} entries · about {(stats.bytes / 1024).toFixed(0)} KB
            </Text>
          </View>
        }
      />
    </View>
  );
}

function DetailRow({ label, value, theme }: { label: string; value: string; theme: AppTheme }) {
  return (
    <View style={{ marginBottom: 8 }}>
      <Text style={{ fontSize: 11, color: theme.colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</Text>
      <Text style={{ fontSize: 14, color: theme.colors.text, marginTop: 2 }}>{value}</Text>
    </View>
  );
}

function prettyData(json: string): string {
  try {
    const obj = JSON.parse(json);
    return Object.entries(obj)
      .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
      .join(' · ');
  } catch {
    return json;
  }
}

const getStyles = (theme: AppTheme, insets: EdgeInsets) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  toolbar: { paddingHorizontal: theme.spacing['2xl'] },
  search: {
    backgroundColor: theme.colors.glass,
    borderWidth: 1,
    borderColor: theme.colors.glassBorder,
    borderRadius: theme.radii.lg,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
    fontSize: theme.typography.sizes.md,
    color: theme.colors.text,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, marginTop: theme.spacing.sm },
  content: { paddingHorizontal: theme.spacing['2xl'], paddingBottom: insets.bottom + 40 },
  dayHeader: {
    fontSize: theme.typography.sizes.xs,
    fontWeight: '700',
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: theme.spacing.xl,
    marginBottom: theme.spacing.sm,
  },
  row: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: theme.spacing.md, flexWrap: 'wrap' },
  rowIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginTop: 1, marginRight: 10 },
  rowText: { flex: 1, marginRight: theme.spacing.sm },
  rowTitle: { fontSize: theme.typography.sizes.sm, color: theme.colors.text, lineHeight: 20 },
  rowTime: { fontSize: theme.typography.sizes.xs, color: theme.colors.textTertiary, marginTop: 2 },
  rowAmount: { fontSize: theme.typography.sizes.sm, color: theme.colors.textSecondary, fontVariant: ['tabular-nums'] },
  detail: { width: '100%', marginTop: theme.spacing.sm, marginBottom: theme.spacing.sm },
  detailBlock: { marginBottom: 8 },
  detailLabel: { fontSize: 11, color: theme.colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5 },
  detailValue: { fontSize: 14, color: theme.colors.text, marginTop: 2 },
  footer: { alignItems: 'center', paddingVertical: theme.spacing.xl, gap: theme.spacing.md },
  footerText: { fontSize: theme.typography.sizes.xs, color: theme.colors.textTertiary },
});
