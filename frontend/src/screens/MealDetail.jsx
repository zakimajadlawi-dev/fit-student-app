import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { MacroGrid, MacroBar, Stepper, fmt } from '../components.jsx';
import { go } from '../nav.js';
import FavoriteButton from './FavoriteButton.jsx';

export default function MealDetail({ id, date, showToast, changed, version }) {
  const [meal, setMeal] = useState(null);
  const [log, setLog] = useState(null);
  const [servings, setServings] = useState(1);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    Promise.all([api.meal(id), api.log(date)])
      .then(([m, l]) => { if (live) { setMeal(m.meal); setLog(l); } })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [id, date, version]);

  async function add() {
    try {
      const { entry } = await api.addLog({ date, kind: 'meal', meal_id: meal.id, servings });
      changed();
      showToast(`נוסף ליומן: ${meal.name}`, async () => { await api.deleteLog(entry.id); changed(); });
      go('today');
    } catch (e) { showToast(e.message); }
  }

  if (error) return <div className="wrap pad"><p className="error">{error}</p><a href="#meals">חזרה לארוחות</a></div>;
  if (!meal || !log) return <div className="wrap pad muted" aria-busy="true">טוען…</div>;

  async function toShopping() {
    try {
      const { added } = await api.addMealToShopping(meal.id);
      showToast(added ? `נוספו ${added} מצרכים לרשימת הקניות` : 'כל המצרכים כבר ברשימת הקניות', () => go('shopping'), 'לרשימה');
    } catch (e) { showToast(e.message); }
  }

  const split = (s) => s.split(';').map((x) => x.trim()).filter(Boolean);
  const leftK = Math.round(log.targets.kcal - log.totals.kcal - meal.kcal * servings);
  const leftP = Math.round(log.targets.protein - log.totals.protein - meal.protein * servings);

  return (
    <>
      <section className="detail-head">
        <div className="wrap">
          <a href="#meals" className="back">‹ חזרה לארוחות</a>
          <div className="card-head">
            <h1>{meal.name}</h1>
            <FavoriteButton meal={meal} light showToast={showToast} onChange={(on) => setMeal((m) => ({ ...m, favorite: on }))} />
          </div>
          <div className="tags dark">
            <span>{meal.prep_minutes} דק'</span>
            <span>₪{fmt(meal.cost_ils)} למנה</span>
            {meal.tags.map((t) => <span key={t}>{t}</span>)}
          </div>
        </div>
      </section>
      <div className="wrap pad detail">
        <div>
          <MacroGrid kcal={meal.kcal * servings} protein={meal.protein * servings} carbs={meal.carbs * servings} fat={meal.fat * servings} big />
          <MacroBar {...meal} />
          <p className="muted">
            {leftK >= 0
              ? `אחרי הארוחה יישארו לך ${fmt(leftK)} קק"ל ו-${Math.max(leftP, 0)} ג' חלבון להיום.`
              : `הארוחה תעביר אותך את היעד היומי ב-${fmt(-leftK)} קק"ל.`}
          </p>
        </div>
        <div>
          <h2>מצרכים</h2>
          <ul className="list">{split(meal.ingredients).map((x) => <li key={x}>{x}</li>)}</ul>
          <button type="button" className="btn ghost wide" onClick={toShopping}>🛒 הוספה לרשימת הקניות</button>
          {meal.steps && (
            <>
              <h2>הכנה</h2>
              <ol className="steps">{split(meal.steps).map((x) => <li key={x}>{x}</li>)}</ol>
            </>
          )}
        </div>
      </div>
      <div className="sticky-cta">
        <div className="wrap row">
          <Stepper value={servings} onChange={setServings} label="מנות" unit={servings === 1 ? 'מנה' : 'מנות'} min={0.5} max={5} />
          <button className="btn grow" onClick={add}>הוסף ליומן</button>
        </div>
      </div>
    </>
  );
}
