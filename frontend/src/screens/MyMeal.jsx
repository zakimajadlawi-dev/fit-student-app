import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { MacroGrid } from '../components.jsx';
import { go } from '../nav.js';

export default function MyMeal({ showToast, changed }) {
  const [foods, setFoods] = useState([]);
  const [name, setName] = useState('');
  const [prep, setPrep] = useState('10');
  const [cost, setCost] = useState('');
  const [items, setItems] = useState([]);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.foods().then((r) => setFoods(r.foods)).catch((e) => setError(e.message));
  }, []);

  const byId = useMemo(() => new Map(foods.map((f) => [f.id, f])), [foods]);
  const matches = q.trim() ? foods.filter((f) => f.name.includes(q.trim())).slice(0, 5) : [];

  const totals = items.reduce((t, it) => {
    const f = byId.get(it.food_id); const r = (Number(it.grams) || 0) / 100;
    if (!f) return t;
    return { kcal: t.kcal + f.kcal_100g * r, protein: t.protein + f.protein_100g * r, carbs: t.carbs + f.carbs_100g * r, fat: t.fat + f.fat_100g * r };
  }, { kcal: 0, protein: 0, carbs: 0, fat: 0 });

  function addItem(f) {
    setItems((xs) => [...xs, { key: crypto.randomUUID?.() || String(Math.random()), food_id: f.id, grams: String(f.unit_grams || 100) }]);
    setQ('');
  }

  async function save(e) {
    e.preventDefault();
    if (!name.trim()) { setError('תן שם לארוחה'); return; }
    if (!items.length) { setError('הוסף לפחות מרכיב אחד'); return; }
    setError(''); setSaving(true);
    try {
      await api.createMeal({
        name: name.trim(), prep_minutes: Number(prep) || 0, cost_ils: Number(cost) || 0,
        items: items.map((it) => ({ food_id: it.food_id, grams: Number(it.grams) })),
      });
      changed();
      showToast('הארוחה נשמרה במאגר שלך');
      go('meals');
    } catch (err) { setError(err.message); } finally { setSaving(false); }
  }

  return (
    <div className="wrap pad narrow">
      <a href="#meals" className="back dark">‹ ביטול</a>
      <h1>ארוחה משלי</h1>
      <p className="muted">בנה ארוחה ממזונות וכמויות. הערכים מחושבים לבד, והארוחה נשמרת אצלך במאגר.</p>
      <form className="form" onSubmit={save} noValidate>
        <label className="field">שם הארוחה<input id="mymeal-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="למשל: הבוקר הקבוע שלי" /></label>
        <div className="two">
          <label className="field">זמן הכנה (דק')<input id="mymeal-prep" type="number" inputMode="numeric" min="0" value={prep} onChange={(e) => setPrep(e.target.value)} /></label>
          <label className="field">עלות משוערת (₪)<input id="mymeal-cost" type="number" inputMode="decimal" min="0" value={cost} onChange={(e) => setCost(e.target.value)} /></label>
        </div>
        <h2>מרכיבים</h2>
        <ul className="list">
          {items.map((it, i) => {
            const f = byId.get(it.food_id);
            return (
              <li key={it.key}>
                <span className="grow">{f?.name}</span>
                <input className="grams" type="number" inputMode="decimal" min="1" value={it.grams} aria-label={`גרמים של ${f?.name}`}
                  onChange={(e) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, grams: e.target.value } : x)))} />
                <span className="muted">ג'</span>
                <button type="button" className="x" aria-label={`הסרת ${f?.name}`} onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))}>×</button>
              </li>
            );
          })}
        </ul>
        <label className="field">הוספת מרכיב<input id="mymeal-food" value={q} onChange={(e) => setQ(e.target.value)} placeholder="חפש מזון" autoComplete="off" /></label>
        {matches.length > 0 && (
          <ul className="picker">
            {matches.map((f) => (
              <li key={f.id}><button type="button" onClick={() => addItem(f)}><b>{f.name}</b><small>{Math.round(f.kcal_100g)} קק"ל ל-100 ג'</small></button></li>
            ))}
          </ul>
        )}
        <div className="preview light">
          <span>סה"כ למנה</span>
          <MacroGrid {...totals} />
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn wide" type="submit" disabled={saving}>{saving ? 'שומר…' : 'שמירת הארוחה'}</button>
      </form>
    </div>
  );
}
