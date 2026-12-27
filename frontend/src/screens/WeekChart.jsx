import { useState } from 'react';
import { dayLabel, WEEKDAYS } from '../dates.js';
import { fmt } from '../components.jsx';

const METRICS = {
  kcal: { label: 'קלוריות', unit: 'קק"ל' },
  protein: { label: 'חלבון', unit: "ג'" },
};

// גרף שבועי: עמודה לכל יום מול קו היעד היומי
export default function WeekChart({ week, today, onPick }) {
  const [metric, setMetric] = useState('kcal');
  const { label, unit } = METRICS[metric];
  const target = week.targets[metric] || 1;
  const max = Math.max(target * 1.25, ...week.days.map((d) => d[metric]));
  const pct = (v) => `${Math.min(100, (v / max) * 100)}%`;

  return (
    <section className="wrap pad week-chart" aria-label="גרף שבועי">
      <div className="wc-head">
        <h2>השבוע שלך</h2>
        <div className="seg small" role="tablist" aria-label="מדד בגרף">
          {Object.entries(METRICS).map(([k, m]) => (
            <button key={k} role="tab" aria-selected={metric === k} onClick={() => setMetric(k)}>{m.label}</button>
          ))}
        </div>
      </div>
      <p className="muted" data-testid="week-average">
        {week.loggedDays
          ? `ממוצע ${label}: ${fmt(week.average[metric])} ${unit} ביום מתועד · יעד ${fmt(target)}`
          : 'עוד אין תיעוד השבוע. כל ארוחה שתוסיף תופיע כאן.'}
      </p>
      <div className="wc-plot" role="list">
        <i className="wc-target" style={{ bottom: pct(target) }} aria-hidden="true"><span>יעד</span></i>
        {week.days.map((d, i) => {
          const v = d[metric];
          const state = !d.logged ? 'empty' : v > target * 1.1 ? 'over' : v >= target * 0.9 ? 'hit' : 'under';
          return (
            <button type="button" key={d.date} role="listitem" className={`wc-day ${d.date === today ? 'now' : ''}`}
              onClick={() => onPick(d.date)} aria-label={`${dayLabel(d.date)}: ${fmt(v)} ${unit}`}>
              <span className="wc-val">{d.logged ? fmt(v) : ''}</span>
              <span className="wc-col"><i className={state} style={{ height: pct(v) }} /></span>
              <span className="wc-lbl">{WEEKDAYS[i]}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
