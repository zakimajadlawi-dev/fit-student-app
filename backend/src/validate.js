// בדיקות קלט קטנות, בלי תלות בספרייה חיצונית

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isUuidV4(v) {
  return typeof v === 'string' && UUID_RE.test(v);
}

export function parseDate(v) {
  if (typeof v !== 'string' || !DATE_RE.test(v)) throw new HttpError(400, 'תאריך לא תקין');
  const [y, m, d] = v.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    throw new HttpError(400, 'תאריך לא תקין');
  }
  return v;
}

/** מספר בטווח, או null אם ריק ומותר */
export function num(v, { min, max, name, optional = false, int = false }) {
  if (v === undefined || v === null || v === '') {
    if (optional) return null;
    throw new HttpError(400, `${name}: שדה חובה`);
  }
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max || (int && !Number.isInteger(n))) {
    throw new HttpError(400, `${name}: ערך לא תקין`);
  }
  return n;
}

export function oneOf(v, list, { name, optional = false }) {
  if (v === undefined || v === null || v === '') {
    if (optional) return null;
    throw new HttpError(400, `${name}: שדה חובה`);
  }
  if (!list.includes(v)) throw new HttpError(400, `${name}: ערך לא תקין`);
  return v;
}

export function text(v, { name, max = 200, optional = false }) {
  if (v === undefined || v === null || String(v).trim() === '') {
    if (optional) return '';
    throw new HttpError(400, `${name}: שדה חובה`);
  }
  const s = String(v).trim();
  if (s.length > max) throw new HttpError(400, `${name}: ארוך מדי`);
  return s;
}

export function id(v, name = 'מזהה') {
  return num(v, { min: 1, max: 2147483647, name, int: true });
}
