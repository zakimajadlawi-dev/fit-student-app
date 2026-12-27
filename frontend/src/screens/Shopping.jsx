import { useEffect, useState } from 'react';
import { api } from '../api.js';

// רשימת קניות: פריטים ממצרכי ארוחות או שהוזנו ידנית, עם סימון "נקנה"
export default function Shopping({ showToast }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');

  useEffect(() => {
    let live = true;
    api.shopping().then((r) => live && setItems(r.items)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, []);

  async function run(p, rollback) {
    try { setItems((await p).items); } catch (e) { if (rollback) setItems(rollback); showToast(e.message); }
  }

  function toggle(item) {
    const before = items;
    setItems(items.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)));
    run(api.setShoppingDone(item.id, !item.done), before);
  }

  async function add(ev) {
    ev.preventDefault();
    const t = draft.trim();
    if (!t) return;
    await run(api.addShopping(t));
    setDraft('');
  }

  const doneCount = items?.filter((i) => i.done).length ?? 0;

  return (
    <div className="wrap pad shopping">
      <a href="#meals" className="back">‹ חזרה לארוחות</a>
      <h1>רשימת קניות 🛒</h1>
      <p className="muted" data-testid="shopping-summary">
        {items && (items.length
          ? `${items.length - doneCount} לקנות · ${doneCount} נקנו`
          : 'הרשימה ריקה. הוסף מצרכים מתוך ארוחה, או כתוב פריט כאן.')}
      </p>
      <form className="shop-add" onSubmit={add}>
        <label className="field grow">פריט חדש
          <input id="shop-new" value={draft} maxLength={80} onChange={(e) => setDraft(e.target.value)} placeholder="למשל: חלב 1%" />
        </label>
        <button className="btn" type="submit">הוספה</button>
      </form>
      {error && <p className="error">{error}</p>}
      {!items && !error && <p className="muted" aria-busy="true">טוען…</p>}
      <ul className="list shop-list" data-testid="shopping-list">
        {items?.map((i) => (
          <li key={i.id} className={i.done ? 'done' : ''}>
            <label className="grow shop-item">
              <input type="checkbox" checked={i.done} onChange={() => toggle(i)} />
              <span>{i.text}</span>
            </label>
            <button className="x" aria-label={`מחיקת ${i.text}`} onClick={() => run(api.deleteShopping(i.id))}>×</button>
          </li>
        ))}
      </ul>
      {doneCount > 0 && (
        <button type="button" className="btn ghost wide" onClick={() => run(api.clearShoppingDone())}>ניקוי {doneCount} פריטים שנקנו</button>
      )}
    </div>
  );
}
