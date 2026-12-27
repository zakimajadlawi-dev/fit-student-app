import { useState } from 'react';
import { api } from '../api.js';

// כפתור כוכב לסימון ארוחה כמועדפת
export default function FavoriteButton({ meal, onChange, showToast, light = false }) {
  const [busy, setBusy] = useState(false);
  const on = Boolean(meal.favorite);

  async function toggle() {
    if (busy) return;
    setBusy(true);
    try {
      await api.favorite(meal.id, !on);
      onChange(!on);
      showToast(on ? `הוסר מהמועדפות: ${meal.name}` : `נוסף למועדפות: ${meal.name}`);
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" className={`fav ${on ? 'on' : ''} ${light ? 'light' : ''}`} aria-pressed={on}
      aria-label={on ? `הסרת ${meal.name} מהמועדפות` : `הוספת ${meal.name} למועדפות`} onClick={toggle} disabled={busy}>
      {on ? '★' : '☆'}
    </button>
  );
}
