import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { MacroGrid, Chips, fmt } from '../components.jsx';
import FavoriteButton from './FavoriteButton.jsx';

const GOALS = [['bulk', 'עלייה במסה'], ['cut', 'חיטוב'], ['keep', 'שמירה']];
const TIMES = [[5, "5 דק'"], [15, "15 דק'"], [30, "30 דק'"]];
const COSTS = [[6, '₪6'], [10, '₪10'], [15, '₪15']];

export default function Meals({ date, profile, showToast, version, changed }) {
  const [scope, setScope] = useState('all');
  const [goal, setGoal] = useState(profile?.goal || null);
  const [maxMinutes, setMaxMinutes] = useState(null);
  const [maxCost, setMaxCost] = useState(null);
  const [q, setQ] = useState('');
  const [meals, setMeals] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      api.meals({ date, scope, goal: scope === 'all' ? goal : null, maxMinutes, maxCost, q: q.trim() })
        .then((r) => live && (setMeals(r.meals), setError('')))
        .catch((e) => live && setError(e.message));
    }, q ? 250 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [date, scope, goal, maxMinutes, maxCost, q, version]);

  async function add(m) {
    try {
      const { entry } = await api.addLog({ date, kind: 'meal', meal_id: m.id, servings: 1 });
      changed();
      showToast(`נוסף ליומן: ${m.name}`, async () => { await api.deleteLog(entry.id); changed(); });
    } catch (e) { showToast(e.message); }
  }

  async function removeMine(m) {
    try {
      await api.deleteMeal(m.id);
      changed();
      showToast(`הארוחה נמחקה: ${m.name}`);
    } catch (e) { showToast(e.message); }
  }

  return (
    <div className="wrap pad">
      <div className="title-row">
        <h1>ארוחות</h1>
        <a className="btn ghost small" href="#shopping">🛒 רשימת קניות</a>
      </div>
      <div className="seg" role="tablist" aria-label="מאגר">
        <button role="tab" aria-selected={scope === 'all'} onClick={() => setScope('all')}>המאגר</button>
        <button role="tab" aria-selected={scope === 'mine'} onClick={() => setScope('mine')}>הארוחות שלי</button>
        <button role="tab" aria-selected={scope === 'fav'} onClick={() => setScope('fav')}>המועדפות ★</button>
      </div>
      <div className="filters">
        <label className="field">חיפוש
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ביצים, עוף, טונה…" id="meal-search" />
        </label>
        {scope === 'all' && <Chips label="מטרה" name="goal" options={GOALS} value={goal} onChange={setGoal} />}
        <Chips label="זמן" name="time" options={TIMES} value={maxMinutes} onChange={setMaxMinutes} />
        <Chips label="תקציב" name="cost" options={COSTS} value={maxCost} onChange={setMaxCost} />
      </div>

      {scope === 'mine' && <a className="btn ghost wide" href="#my-meal">+ ארוחה חדשה משלי</a>}
      {error && <p className="error">{error}</p>}
      {!meals && !error && <p className="muted" aria-busy="true">טוען…</p>}
      {meals && (
        <p className="muted">{meals.length ? `${meals.length} ארוחות · ממוינות לפי מה שנשאר לך היום` : (scope === 'mine' ? 'עוד אין לך ארוחות משלך.' : scope === 'fav' ? 'עוד אין לך מועדפות. לחץ על ☆ ליד ארוחה כדי לשמור אותה כאן.' : 'אין ארוחות שמתאימות לסינון. נסה להרחיב זמן או תקציב.')}</p>
      )}
      <div className="cards" data-testid="meal-list">
        {meals?.map((m) => (
          <article className="card" key={m.id}>
            <div className="card-head">
              <a className="card-title" href={`#meal-${m.id}`}>{m.name}</a>
              <FavoriteButton meal={m} showToast={showToast} onChange={(on) => setMeals((xs) => (
                scope === 'fav' && !on ? xs.filter((x) => x.id !== m.id) : xs.map((x) => (x.id === m.id ? { ...x, favorite: on } : x))
              ))} />
            </div>
            <div className="tags">
              {m.fitsToday && <span className="fit">מתאים להיום</span>}
              <span>{m.prep_minutes} דק'</span>
              <span>₪{fmt(m.cost_ils)}</span>
              {m.tags.filter((t) => t !== 'שלי').slice(0, 2).map((t) => <span key={t}>{t}</span>)}
              {m.own && <span>שלי</span>}
            </div>
            <MacroGrid {...m} />
            <div className="card-actions">
              {m.own
                ? <button className="btn ghost" onClick={() => removeMine(m)}>מחיקה</button>
                : <a className="btn ghost" href={`#meal-${m.id}`}>פרטים</a>}
              <button className="btn" onClick={() => add(m)}>הוסף ליומן</button>
            </div>
          </article>
        ))}
      </div>
      <p className="note">ערכים תזונתיים ומחירים משוערים למנה אחת. הם נועדו להכוונה בלבד.</p>
    </div>
  );
}
