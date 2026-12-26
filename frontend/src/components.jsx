// רכיבים משותפים

export const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('he-IL');

export function MacroGrid({ kcal, protein, carbs, fat, big = false, dark = false }) {
  const cells = [[kcal, 'קק"ל'], [protein, 'חלבון'], [carbs, "פחמ'"], [fat, 'שומן']];
  return (
    <div className={`macros ${big ? 'big' : ''} ${dark ? 'dark' : ''}`}>
      {cells.map(([v, l], i) => (
        <div key={l} className={i === 0 && dark ? 'hl' : ''}>
          <b>{fmt(v)}</b>
          <span>{l}</span>
        </div>
      ))}
    </div>
  );
}

export function MacroBar({ protein, carbs, fat }) {
  const p = protein * 4, c = carbs * 4, f = fat * 9;
  const t = p + c + f || 1;
  return (
    <div className="mbar" aria-hidden="true">
      <i style={{ width: `${(p / t) * 100}%`, background: 'var(--p)' }} />
      <i style={{ width: `${(c / t) * 100}%`, background: 'var(--c)' }} />
      <i style={{ width: `${(f / t) * 100}%`, background: 'var(--f)' }} />
    </div>
  );
}

export function Ring({ value, target }) {
  const L = 326.7;
  const ratio = Math.min(1, value / (target || 1));
  const over = value > target * 1.08;
  const left = target - value;
  return (
    <div className="ring">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="52" className="track" />
        <circle cx="60" cy="60" r="52" className={`arc ${over ? 'over' : ''}`}
          strokeDasharray={L} strokeDashoffset={L * (1 - ratio)} />
      </svg>
      <div className="mid">
        <b data-testid="kcal-now">{fmt(value)}</b>
        <span>מתוך {fmt(target)} קלוריות<br />{left >= 0 ? `נשארו ${fmt(left)}` : `חריגה של ${fmt(-left)}`}</span>
      </div>
    </div>
  );
}

export function Bar({ label, value, target, color }) {
  return (
    <div className="bar">
      <div className="bar-top"><span>{label}</span><span><b>{fmt(value)}</b> / {fmt(target)} ג'</span></div>
      <div className="track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.round(value)}>
        <i style={{ width: `${Math.min(100, (value / (target || 1)) * 100)}%`, background: color }} />
      </div>
    </div>
  );
}

export function Chips({ label, options, value, onChange, name }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      <span className="chips-label">{label}</span>
      {options.map(([v, l]) => (
        <button key={String(v)} type="button" aria-pressed={value === v}
          data-testid={name ? `${name}-${v}` : undefined}
          onClick={() => onChange(value === v ? null : v)}>{l}</button>
      ))}
    </div>
  );
}

export function Stepper({ value, onChange, min = 0.5, max = 10, step = 0.5, label, unit }) {
  return (
    <div className="stepper">
      <button type="button" aria-label={`פחות ${label}`} onClick={() => onChange(Math.max(min, value - step))}>−</button>
      <span aria-live="polite" data-testid="stepper-value">{value}{unit ? ` ${unit}` : ''}</span>
      <button type="button" aria-label={`יותר ${label}`} onClick={() => onChange(Math.min(max, value + step))}>+</button>
    </div>
  );
}
