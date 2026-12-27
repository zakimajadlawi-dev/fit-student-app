// לקוח ה-API: מוסיף לכל בקשה את המזהה האנונימי של המכשיר

const BASE = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');
const KEY = 'fitstudent.deviceId';

function newId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

let memoryId = null;
export function deviceId() {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) { id = newId(); localStorage.setItem(KEY, id); }
    return id;
  } catch {
    memoryId = memoryId || newId();
    return memoryId;
  }
}

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function call(method, path, body) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: { 'X-Device-Id': deviceId(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'אין חיבור לשרת. בדוק את החיבור לאינטרנט ונסה שוב.');
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || 'משהו השתבש. נסה שוב.');
  return data;
}

const qs = (o) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, v);
  return p.toString();
};

export const api = {
  profile: () => call('GET', '/api/profile'),
  saveProfile: (p) => call('PUT', '/api/profile', p),
  foods: (q) => call('GET', `/api/foods?${qs({ q })}`),
  meals: (f) => call('GET', `/api/meals?${qs(f)}`),
  meal: (id) => call('GET', `/api/meals/${id}`),
  createMeal: (m) => call('POST', '/api/meals', m),
  deleteMeal: (id) => call('DELETE', `/api/meals/${id}`),
  suggestions: (date) => call('GET', `/api/suggestions?${qs({ date })}`),
  log: (date) => call('GET', `/api/log?${qs({ date })}`),
  addLog: (e) => call('POST', '/api/log', e),
  copyDay: (from, to) => call('POST', '/api/log/copy', { from, to }),
  deleteLog: (id) => call('DELETE', `/api/log/${id}`),
  week: (date) => call('GET', `/api/summary/week?${qs({ date })}`),
  water: (date) => call('GET', `/api/water?${qs({ date })}`),
  setWater: (date, cups) => call('PUT', '/api/water', { date, cups }),
  favorite: (id, on) => call(on ? 'PUT' : 'DELETE', `/api/favorites/${id}`),
  shopping: () => call('GET', '/api/shopping'),
  addShopping: (text) => call('POST', '/api/shopping', { text }),
  addMealToShopping: (id) => call('POST', `/api/shopping/meal/${id}`),
  setShoppingDone: (id, done) => call('PUT', `/api/shopping/${id}`, { done }),
  deleteShopping: (id) => call('DELETE', `/api/shopping/${id}`),
  clearShoppingDone: () => call('POST', '/api/shopping/clear-done'),
  event: (type) => call('POST', '/api/events', { type }),
};
