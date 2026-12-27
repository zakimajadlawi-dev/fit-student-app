import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

// כרטיס מעקב מים במסך היום: כוסות שנשתו מול היעד היומי
export default function WaterCard({ date, showToast }) {
  const [water, setWater] = useState(null);
  const pending = useRef(0);

  useEffect(() => {
    let live = true;
    setWater(null);
    api.water(date).then((w) => live && setWater(w)).catch(() => live && setWater(false));
    return () => { live = false; };
  }, [date]);

  async function change(delta) {
    const next = Math.min(30, Math.max(0, water.cups + delta));
    if (next === water.cups) return;
    const prev = water;
    setWater({ ...water, cups: next });
    const ticket = ++pending.current;
    try {
      const saved = await api.setWater(date, next);
      if (ticket === pending.current) setWater(saved);
    } catch (e) {
      if (ticket === pending.current) setWater(prev);
      showToast(e.message);
    }
  }

  if (water === false) return null;
  if (!water) return <section className="wrap water" aria-busy="true" />;

  const done = water.cups >= water.goal;
  return (
    <section className="wrap water" aria-label="מעקב מים">
      <div className="water-card">
        <div className="grow">
          <h2>מים</h2>
          <p className="muted" data-testid="water-count">
            {water.cups} מתוך {water.goal} כוסות{done ? ' · הגעת ליעד! 💧' : ''}
          </p>
          <div className="cups" aria-hidden="true">
            {Array.from({ length: Math.max(water.goal, water.cups) }, (_, i) => (
              <i key={i} className={i < water.cups ? 'full' : ''} />
            ))}
          </div>
        </div>
        <div className="water-btns">
          <button type="button" aria-label="הורדת כוס מים" onClick={() => change(-1)} disabled={water.cups === 0}>−</button>
          <button type="button" aria-label="הוספת כוס מים" className="add" onClick={() => change(1)}>+</button>
        </div>
      </div>
    </section>
  );
}
