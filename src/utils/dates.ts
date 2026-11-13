// Local calendar date as 'YYYY-MM-DD' — never via toISOString (UTC shift).
export function toLocalISODate(d: Date): string {
  return `${d.getFullYear().toString().padStart(4, '0')}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getDate().toString().padStart(2, '0')}`;
}

// Display format: 'Today' / 'Yesterday' / friendly date.
// Accepts 'YYYY-MM-DD' or an ISO timestamp.
export function formatDisplayDate(
  iso: string | undefined | null,
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD' = 'DD/MM/YYYY'
): string {
  if (!iso) return '';
  const day = iso.slice(0, 10);
  const [y, m, d] = day.split('-').map((p) => parseInt(p, 10));
  if (!y || !m || !d) return day;

  const today = toLocalISODate(new Date());
  const t = new Date();
  const yesterday = toLocalISODate(new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1));
  if (day === today) return 'Today';
  if (day === yesterday) return 'Yesterday';

  const pad = (n: number) => String(n).padStart(2, '0');
  const thisYear = t.getFullYear() === y;
  if (dateFormat === 'MM/DD/YYYY') return `${pad(m)}/${pad(d)}${thisYear ? '' : `/${y}`}`;
  if (dateFormat === 'YYYY-MM-DD') return day;
  return `${pad(d)}/${pad(m)}${thisYear ? '' : `/${y}`}`;
}

// Full timestamp line: '14 Nov 2026, 9:41 PM' — locale-neutral, always readable.
export function formatDisplayDateTime(at: number | string): string {
  const d = typeof at === 'number' ? new Date(at) : new Date(at);
  const day = d.getDate();
  const month = d.toLocaleString('en', { month: 'short' });
  const year = d.getFullYear();
  let h = d.getHours();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${year}, ${h}:${min} ${ampm}`;
}
