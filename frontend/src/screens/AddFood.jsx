import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { MacroGrid, Stepper } from '../components.jsx';
import { dayLabel } from '../dates.js';

export default function AddFood({ date, showToast, changed }) {
  const [foods, setFoods] = useState([]);
  const [q, setQ] = useState('');
  const [food, setFood] = useState(null);
  const [mode, setMode] = useState('grams');
  const [grams, setGrams] = useState('100');
  const [units, setUnits] = useState(1);
  const [error, setError] = useState('');

  useEffect(() => {
    api.foods().then((r) => setFoods(r.foods)).catch((e) => setError(e.message));
  }, []);

  const matches = useMemo(() => {
    const s = q.trim();
    if (!s || (food && food.name === s)) return [];
    return foods.filter((f) => f.name.includes(s)).slice(0, 6);
  }, [q, foods, food]);

  function pick(f) {
    setFood(f);
    setQ(f.name);
    setMode(f.unit_grams ? 'units' : 'grams');
    setUnits(1);
  }

  const g = food ? (mode === 'units' && food.unit_grams ? units * food.unit_grams : Number(grams) || 0) : 0;
  const r = g / 100;

  async function submit(e) {
    e.preventDefault();
    if (!food) { setError('בחר מזון מהרשימה'); return; }
    if (!(g > 0) || g > 3000) { setError('הזן כמות בין 1 ל-3000 גרם'); return; }
    setError('');
    try {
      const { entry } = await api.addLog({ date, kind: 'food', food_id: food.id, grams: g });
      changed();
      showToast(`נוסף ליומן: ${food.name}`, async () => { await api.deleteLog(entry.id); changed(); });
      setFood(null); setQ(''); setGrams('100'); setUnits(1);
    } catch (err) { setError(err.message); }
  }

  return (
    <div className="wrap pad narrow">
      <h1>הוספת מזון</h1>
      <p className="muted">מוסיף ליום: {dayLabel(date)}</p>
      <form onSubmit={submit} className="form" noValidate>
        <label className="field">מזון
          <input id="food-search" value={q} autoComplete="off" placeholder="התחל להקליד, למשל ביצה"
            onChange={(e) => { setQ(e.target.value); setFood(null); }} />
        </label>
        {matches.length > 0 && (
          <ul className="picker" role="listbox" aria-label="תוצאות">
            {matches.map((f) => (
              <li key={f.id}>
                <button type="button" role="option" aria-selected="false" onClick={() => pick(f)}>
                  <b>{f.name}</b><small>{Math.round(f.kcal_100g)} קק"ל ל-100 ג'</small>
                </button>
              </li>
            ))}
          </ul>
        )}
        {food && (
          <>
            <div className="field">כמות
              {food.unit_grams && (
                <div className="seg" role="tablist" aria-label="יחידת כמות">
                  <button type="button" role="tab" aria-selected={mode === 'grams'} onClick={() => setMode('grams')}>גרמים</button>
                  <button type="button" role="tab" aria-selected={mode === 'units'} onClick={() => setMode('units')}>יחידות</button>
                </div>
              )}
              {mode === 'units' && food.unit_grams ? (
                <div className="row">
                  <Stepper value={units} onChange={setUnits} label="יחידות" min={0.5} max={20} />
                  <span className="muted">{food.unit_name} · {Math.round(g)} ג'</span>
                </div>
              ) : (
                <input id="food-grams" type="number" inputMode="decimal" min="1" max="3000" value={grams}
                  onChange={(e) => setGrams(e.target.value)} aria-label="כמות בגרמים" />
              )}
            </div>
            <div className="preview">
              <span>יתווסף ליומן</span>
              <MacroGrid kcal={food.kcal_100g * r} protein={food.protein_100g * r} carbs={food.carbs_100g * r} fat={food.fat_100g * r} dark />
            </div>
          </>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn wide" type="submit">הוסף ליומן</button>
      </form>
      <a className="link" href="#my-meal">מכין את זה הרבה? שמור כארוחה משלי</a>
    </div>
  );
}
