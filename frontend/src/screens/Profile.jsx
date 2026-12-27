import { useState } from 'react';
import { api } from '../api.js';
import { fmt } from '../components.jsx';
import { go } from '../nav.js';

const ACT = [['low', '1–2'], ['mid', '3–4'], ['high', '5+']];
const GOALS = [['bulk', 'עלייה במסת שריר'], ['cut', 'ירידה באחוזי שומן'], ['keep', 'שמירה על המשקל']];

export default function Profile({ profile, targets, setProfile, setTargets, showToast, firstTime }) {
  const [f, setF] = useState({
    age: profile.age ?? '', sex: profile.sex ?? 'm', height_cm: profile.height_cm ?? '', weight_kg: profile.weight_kg ?? '',
    activity: profile.activity ?? 'mid', goal: profile.goal ?? 'bulk',
    target_kcal: profile.target_kcal ?? '', target_protein: profile.target_protein ?? '',
    water_goal: profile.water_goal ?? 8,
  });
  const [manual, setManual] = useState(Boolean(profile.target_kcal || profile.target_protein));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e?.target ? e.target.value : e }));

  async function save(e) {
    e?.preventDefault();
    setSaving(true); setError('');
    try {
      const body = { ...f };
      if (!manual) { body.target_kcal = null; body.target_protein = null; }
      for (const k of Object.keys(body)) if (body[k] === '') body[k] = null;
      const r = await api.saveProfile(body);
      setProfile(r.profile); setTargets(r.targets);
      showToast('הפרופיל נשמר');
      if (firstTime) go('today');
    } catch (err) { setError(err.message); } finally { setSaving(false); }
  }

  const rec = targets.recommended;
  return (
    <div className="wrap pad narrow">
      {firstTime && <div className="welcome"><b>ברוך הבא!</b> מלא כמה פרטים ונחשב לך יעדי קלוריות וחלבון. בלי הרשמה, פחות מדקה.</div>}
      <h1>הפרופיל שלי</h1>
      <form className="form" onSubmit={save} noValidate>
        <div className="two">
          <label className="field">גיל<input id="p-age" type="number" inputMode="numeric" min="14" max="100" value={f.age} onChange={set('age')} /></label>
          <label className="field">מין
            <select id="p-sex" value={f.sex} onChange={set('sex')}><option value="m">זכר</option><option value="f">נקבה</option></select>
          </label>
          <label className="field">גובה (ס"מ)<input id="p-height" type="number" inputMode="numeric" min="120" max="240" value={f.height_cm} onChange={set('height_cm')} /></label>
          <label className="field">משקל (ק"ג)<input id="p-weight" type="number" inputMode="decimal" min="30" max="300" value={f.weight_kg} onChange={set('weight_kg')} /></label>
        </div>
        <div className="field">אימונים בשבוע
          <div className="seg three" role="radiogroup" aria-label="אימונים בשבוע">
            {ACT.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={f.activity === v} onClick={() => set('activity')(v)}>{l}</button>)}
          </div>
        </div>
        <div className="field">מטרת האימון
          <div className="goals" role="radiogroup" aria-label="מטרת האימון">
            {GOALS.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={f.goal === v} data-testid={`goal-${v}`} onClick={() => set('goal')(v)}>{l}</button>)}
          </div>
        </div>

        <label className="field">יעד כוסות מים ביום
          <input id="p-water" type="number" inputMode="numeric" min="1" max="20" value={f.water_goal} onChange={set('water_goal')} />
        </label>

        <section className="panel">
          <h2>היעדים היומיים שלך</h2>
          <div className="targets" data-testid="targets">
            <div><b>{fmt(targets.kcal)}</b><span>קלוריות</span></div>
            <div><b>{fmt(targets.protein)}</b><span>חלבון (ג')</span></div>
            <div><b>{fmt(targets.carbs)}</b><span>פחמימות</span></div>
            <div><b>{fmt(targets.fat)}</b><span>שומן</span></div>
          </div>
          <p>{rec
            ? `הוצאה יומית משוערת ${fmt(rec.tdee)} קק"ל, ${rec.adjust > 0 ? `ועוד ${rec.adjust} לעלייה במסה` : rec.adjust < 0 ? `פחות ${-rec.adjust} לחיטוב` : 'בלי שינוי לשמירה'}. חלבון: ${rec.proteinPerKg} ג' לק"ג.${targets.manual ? ' כרגע מוגדרים יעדים ידניים.' : ''}`
            : 'מלא גיל, גובה ומשקל ושמור, כדי לקבל יעדים מחושבים.'}</p>
          <label className="check"><input type="checkbox" checked={manual} onChange={(e) => setManual(e.target.checked)} /> שינוי ידני של היעדים</label>
          {manual && (
            <div className="two">
              <label className="field">יעד קלוריות<input id="p-tk" type="number" inputMode="numeric" min="1000" max="6000" value={f.target_kcal} placeholder={rec?.kcal} onChange={set('target_kcal')} /></label>
              <label className="field">יעד חלבון (ג')<input id="p-tp" type="number" inputMode="numeric" min="30" max="400" value={f.target_protein} placeholder={rec?.protein} onChange={set('target_protein')} /></label>
            </div>
          )}
        </section>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn wide" type="submit" disabled={saving}>{saving ? 'שומר…' : firstTime ? 'שמירה והמשך למסך היום' : 'שמירה'}</button>
        <p className="note">הערכה כללית בלבד, לא ייעוץ תזונתי רפואי. במצבים רפואיים כדאי להתייעץ עם דיאטן מוסמך.</p>
      </form>
    </div>
  );
}
