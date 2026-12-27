import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { dateKey } from './dates.js';
import Today from './screens/Today.jsx';
import Meals from './screens/Meals.jsx';
import MealDetail from './screens/MealDetail.jsx';
import AddFood from './screens/AddFood.jsx';
import MyMeal from './screens/MyMeal.jsx';
import Profile from './screens/Profile.jsx';
import Shopping from './screens/Shopping.jsx';

const TABS = [
  ['today', 'היום'],
  ['meals', 'ארוחות'],
  ['add', 'הוספה'],
  ['profile', 'פרופיל'],
];

function parseHash() {
  const h = window.location.hash.replace(/^#/, '');
  const m = /^meal-(\d+)$/.exec(h);
  if (m) return { name: 'meal', id: Number(m[1]) };
  if (['today', 'meals', 'add', 'my-meal', 'profile', 'shopping'].includes(h)) return { name: h };
  return { name: '' };
}

export default function App() {
  const [route, setRoute] = useState(parseHash);
  const [date, setDate] = useState(dateKey);
  const [profile, setProfile] = useState(null);
  const [targets, setTargets] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState(null);
  const [version, setVersion] = useState(0); // מתעדכן בכל שינוי ביומן
  const toastTimer = useRef();

  useEffect(() => {
    const onHash = () => { setRoute(parseHash()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const loadProfile = useCallback(() => {
    setLoadError('');
    api.profile()
      .then((r) => { setProfile(r.profile); setTargets(r.targets); })
      .catch((e) => setLoadError(e.message));
  }, []);

  useEffect(() => {
    loadProfile();
    api.event('app_open').catch(() => {});
  }, [loadProfile]);

  const showToast = useCallback((message, undo, actionLabel = 'ביטול') => {
    clearTimeout(toastTimer.current);
    setToast({ message, undo, actionLabel });
    toastTimer.current = setTimeout(() => setToast(null), undo ? 6000 : 3000);
  }, []);

  const changed = useCallback(() => setVersion((v) => v + 1), []);

  const complete = Boolean(profile?.age && profile?.height_cm && profile?.weight_kg && profile?.goal);
  const name = route.name || (profile && !complete ? 'profile' : 'today');
  const active = name === 'meal' || name === 'my-meal' || name === 'shopping' ? 'meals' : name;

  const ctx = { date, setDate, profile, targets, setProfile, setTargets, showToast, version, changed };

  let screen;
  if (loadError) {
    screen = (
      <div className="wrap pad">
        <h1>אין חיבור</h1>
        <p className="error">{loadError}</p>
        <button className="btn" onClick={loadProfile}>נסה שוב</button>
      </div>
    );
  } else if (!profile) {
    screen = <div className="wrap pad muted" aria-busy="true">טוען…</div>;
  } else if (name === 'meals') screen = <Meals {...ctx} />;
  else if (name === 'meal') screen = <MealDetail {...ctx} id={route.id} />;
  else if (name === 'add') screen = <AddFood {...ctx} />;
  else if (name === 'my-meal') screen = <MyMeal {...ctx} />;
  else if (name === 'shopping') screen = <Shopping {...ctx} />;
  else if (name === 'profile') screen = <Profile {...ctx} firstTime={!complete} />;
  else screen = <Today {...ctx} />;

  return (
    <>
      <header className="top">
        <div className="wrap row">
          <a href="#today" className="brand">פיט-סטודנט</a>
          <span className="tagline">ארוחות בזמן ובתקציב שלך</span>
        </div>
      </header>
      <nav className="tabs" aria-label="ניווט ראשי">
        {TABS.map(([k, label]) => (
          <a key={k} href={`#${k}`} aria-current={active === k ? 'page' : undefined}>{label}</a>
        ))}
      </nav>
      <main>{screen}</main>
      <div className={`toast ${toast ? 'on' : ''}`} role="status" aria-live="polite">
        {toast && (
          <>
            <span>{toast.message}</span>
            {toast.undo && (
              <button onClick={() => { toast.undo(); setToast(null); }}>{toast.actionLabel}</button>
            )}
          </>
        )}
      </div>
    </>
  );
}
