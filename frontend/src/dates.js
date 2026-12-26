// תאריכים מקומיים בפורמט YYYY-MM-DD (בלי toISOString, שממיר ל-UTC)

export function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function parseKey(k) {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function shiftKey(k, n) {
  const d = parseKey(k);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

export function dayLabel(k) {
  const t = dateKey();
  if (k === t) return 'היום';
  if (k === shiftKey(t, -1)) return 'אתמול';
  return parseKey(k).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric' });
}

export const WEEKDAYS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];
