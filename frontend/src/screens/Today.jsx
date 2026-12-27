import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { dateKey, dayLabel, shiftKey, WEEKDAYS } from '../dates.js';
import { Ring, Bar, fmt } from '../components.jsx';
import WaterCard from './WaterCard.jsx';
import WeekChart from './WeekChart.jsx';

export default function Today({ date, setDate, showToast, version, changed }) {
  const [log, setLog] = useState(null);
  const [week, setWeek] = useState(null);
  const [sugg, setSugg] = useState([]);
  const [error, setError] = useState('');
  const today = dateKey();
  const isToday = date === today;

  useEffect(() => {
    let live = true;
    setError('');
    Promise.all([api.log(date), api.week(date), isToday ? api.suggestions(date) : Promise.resolve({ suggestions: [] })])
      .then(([l, w, s]) => { if (live) { setLog(l); setWeek(w); setSugg(s.suggestions); } })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [date, version, isToday]);

  async function addSuggestion(m) {
    try {
      const { entry } = await api.addLog({ date, kind: 'meal', meal_id: m.id, servings: 1, fromSuggestion: true });
      changed();
      showToast(`נוסף ליומן: ${m.name}`, async () => { await api.deleteLog(entry.id); changed(); });
    } catch (e) { showToast(e.message); }
  }

  async function copyPrevDay() {
    const from = shiftKey(date, -1);
    try {
      const { entries: copied, count } = await api.copyDay(from, date);
      if (!count) { showToast(`אין מה להעתיק: היומן של ${dayLabel(from)} ריק`); return; }
      changed();
      showToast(`הועתקו ${count} פריטים מ${dayLabel(from)}`, async () => {
        await Promise.all(copied.map((c) => api.deleteLog(c.id)));
        changed();
      });
    } catch (e) { showToast(e.message); }
  }

  async function remove(e) {
    try {
      await api.deleteLog(e.id);
      changed();
      showToast(`נמחק: ${e.name}`, async () => {
        await api.addLog(e.kind === 'meal'
          ? { date, kind: 'meal', meal_id: e.meal_id, servings: e.servings }
          : { date, kind: 'food', food_id: e.food_id, grams: e.grams });
        changed();
      });
    } catch (err) { showToast(err.message); }
  }

  if (error) return <div className="wrap pad"><p className="error">{error}</p></div>;
  if (!log) return <div className="wrap pad muted" aria-busy="true">טוען…</div>;

  const { totals, targets, entries } = log;
  const remK = Math.round(targets.kcal - totals.kcal);
  const remP = Math.round(targets.protein - totals.protein);

  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            <div className="daynav">
              <button aria-label="יום קודם" onClick={() => setDate(shiftKey(date, -1))}>‹</button>
              <h1>{dayLabel(date)}</h1>
              <button aria-label="יום הבא" disabled={isToday} onClick={() => setDate(shiftKey(date, 1))}>›</button>
            </div>
            <Ring value={totals.kcal} target={targets.kcal} />
          </div>
          <div>
            <div className="bars">
              <Bar label="חלבון" value={totals.protein} target={targets.protein} color="var(--mango)" />
              <Bar label="פחמימות" value={totals.carbs} target={targets.carbs} color="#6fd3a0" />
              <Bar label="שומן" value={totals.fat} target={targets.fat} color="#7fb0ff" />
            </div>
            {week && (
              <div className="week">
                <div className="days">
                  {week.days.map((d, i) => (
                    <span key={d.date} className={`${d.logged ? 'done' : ''} ${d.date === today ? 'now' : ''}`}
                      title={dayLabel(d.date)} aria-label={`${dayLabel(d.date)}: ${d.logged ? 'תועד' : 'לא תועד'}`}>{WEEKDAYS[i]}</span>
                  ))}
                </div>
                <span data-testid="week-count">{week.loggedDays} מתוך {week.goalDays} ימי תיעוד השבוע</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {isToday && sugg.length > 0 && (
        <section className="suggest">
          <div className="wrap">
            <h2>{remK <= 100 ? 'הגעת ליעד הקלוריות היום' : 'מה לאכול עכשיו?'}</h2>
            <p>{remK <= 100
              ? (remP > 10 ? `חסרים עוד ${remP} ג' חלבון. נשנוש עשיר בחלבון יסגור את הפער:` : 'כל הכבוד! אם נשאר לך רעב, הנה אפשרויות קלות:')
              : `נשארו ${fmt(remK)} קלוריות ו-${Math.max(remP, 0)} ג' חלבון. הארוחות שהכי מתאימות:`}</p>
            <div className="sugg-row">
              {sugg.map((m) => (
                <div className="sugg" key={m.id}>
                  <a href={`#meal-${m.id}`}>
                    <b>{m.name}</b>
                    <small>{fmt(m.kcal)} קק"ל · {fmt(m.protein)} ג' חלבון · {m.prep_minutes} דק' · ₪{fmt(m.cost_ils)}</small>
                  </a>
                  <button onClick={() => addSuggestion(m)} aria-label={`הוסף ${m.name}`}>הוסף</button>
                </div>
              ))}
            </div>
            <a className="more" href="#meals">לכל הארוחות</a>
          </div>
        </section>
      )}

      <WaterCard date={date} showToast={showToast} />
      {week && <WeekChart week={week} today={today} onPick={setDate} />}

      <section className="wrap pad">
        <h2>היומן של {isToday ? 'היום' : dayLabel(date)}</h2>
        <p className="muted">{entries.length ? `${entries.length} פריטים · ${fmt(totals.protein)} ג' חלבון` : 'עוד לא נרשמו ארוחות ביום הזה.'}</p>
        <ul className="list" data-testid="log-list">
          {entries.map((e) => (
            <li key={e.id}>
              <div className="grow">
                {e.name}
                <small>{e.kind === 'meal' ? `ארוחה · ${e.servings} מנות` : `מזון · ${fmt(e.grams)} ג'`} · {fmt(e.protein)} ג' חלבון</small>
              </div>
              <b className="nowrap">{fmt(e.kcal)} קק"ל</b>
              <button className="x" aria-label={`מחיקת ${e.name}`} onClick={() => remove(e)}>×</button>
            </li>
          ))}
        </ul>
        <div className="actions">
          <a className="btn" href="#meals">בחירה מהמאגר</a>
          <a className="btn ghost" href="#add">הזנת מזון וכמות</a>
        </div>
        {entries.length === 0 && (
          <button type="button" className="btn ghost wide copy-day" onClick={copyPrevDay}>
            ⟲ העתקת היומן של {dayLabel(shiftKey(date, -1))}
          </button>
        )}
      </section>
    </>
  );
}
