// בדיקות API מול מסד נתונים אמיתי. דורש TEST_DATABASE_URL (מסד בדיקות נפרד).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { createPool } from '../src/db.js';
import { migrate } from '../scripts/migrate.js';

const url = process.env.TEST_DATABASE_URL;
const run = url ? describe : describe.skip;
const DATE = '2026-12-24';

run('API', () => {
  let pool, app;
  const me = randomUUID();
  const other = randomUUID();
  const as = (id) => ({ 'X-Device-Id': id });

  beforeAll(async () => {
    pool = createPool(url);
    await migrate(pool);
    app = createApp({ pool, corsOrigins: ['http://allowed.test'], rateLimitPerMinute: 10_000 });
  });

  afterAll(async () => {
    await pool.query('DELETE FROM users WHERE id = ANY($1)', [[me, other]]);
    await pool.end();
  });

  it('health עובד בלי מזהה', async () => {
    const r = await request(app).get('/api/health');
    expect(r.status).toBe(200);
    expect(r.body.ok).toBe(true);
  });

  it('דוחה בקשה בלי מזהה מכשיר או עם מזהה לא תקין', async () => {
    expect((await request(app).get('/api/profile')).status).toBe(401);
    expect((await request(app).get('/api/profile').set('X-Device-Id', 'abc')).status).toBe(401);
    expect((await request(app).get('/api/profile').set('X-Device-Id', "1' OR '1'='1")).status).toBe(401);
  });

  it('יוצר משתמש אנונימי ושומר פרופיל', async () => {
    let r = await request(app).get('/api/profile').set(as(me));
    expect(r.status).toBe(200);
    expect(r.body.profile.id).toBe(me);
    r = await request(app).put('/api/profile').set(as(me))
      .send({ age: 23, sex: 'm', height_cm: 178, weight_kg: 72, activity: 'mid', goal: 'bulk' });
    expect(r.status).toBe(200);
    expect(r.body.targets.kcal).toBe(2970);
    expect(r.body.targets.protein).toBe(144);
  });

  it('מאמת קלט בפרופיל', async () => {
    const r = await request(app).put('/api/profile').set(as(me)).send({ age: 5, goal: 'fly' });
    expect(r.status).toBe(400);
    expect(r.body.error).toBeTruthy();
  });

  it('יעדים ידניים וחזרה לחישוב', async () => {
    const base = { age: 23, sex: 'm', height_cm: 178, weight_kg: 72, activity: 'mid', goal: 'bulk' };
    let r = await request(app).put('/api/profile').set(as(me)).send({ ...base, target_kcal: 2500, target_protein: 150 });
    expect(r.body.targets).toMatchObject({ kcal: 2500, protein: 150, manual: true });
    r = await request(app).put('/api/profile').set(as(me)).send(base);
    expect(r.body.targets).toMatchObject({ kcal: 2970, manual: false });
  });

  it('מחפש מזונות', async () => {
    const r = await request(app).get('/api/foods?q=ביצה').set(as(me));
    expect(r.status).toBe(200);
    expect(r.body.foods.some((f) => f.name === 'ביצה')).toBe(true);
  });

  it('מחזיר את המאגר ממוין, עם סינון לפי זמן ותקציב', async () => {
    const r = await request(app).get(`/api/meals?date=${DATE}&maxMinutes=15&maxCost=10`).set(as(me));
    expect(r.status).toBe(200);
    expect(r.body.meals.length).toBeGreaterThan(3);
    for (const m of r.body.meals) {
      expect(m.prep_minutes).toBeLessThanOrEqual(15);
      expect(m.cost_ils).toBeLessThanOrEqual(10);
    }
    const scores = r.body.meals.map((m) => m.score);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
    expect(r.body.meals.filter((m) => m.fitsToday)).toHaveLength(3);
  });

  it('דוחה תאריך לא תקין', async () => {
    expect((await request(app).get('/api/meals?date=2026-02-30').set(as(me))).status).toBe(400);
    expect((await request(app).get('/api/log').set(as(me))).status).toBe(400);
  });

  let systemMealId;
  it('מתעד ארוחה מהמאגר ומזון לפי גרמים, והסיכום מתעדכן', async () => {
    const meals = (await request(app).get(`/api/meals?date=${DATE}&q=טונה עם אורז`).set(as(me))).body.meals;
    systemMealId = meals[0].id;
    let r = await request(app).post('/api/log').set(as(me))
      .send({ date: DATE, kind: 'meal', meal_id: systemMealId, servings: 2, fromSuggestion: true });
    expect(r.status).toBe(201);
    expect(r.body.entry.kcal).toBe(1040);

    const egg = (await request(app).get('/api/foods?q=ביצה').set(as(me))).body.foods.find((f) => f.name === 'ביצה');
    r = await request(app).post('/api/log').set(as(me)).send({ date: DATE, kind: 'food', food_id: egg.id, grams: 100 });
    expect(r.status).toBe(201);
    expect(r.body.entry.kcal).toBe(143);

    r = await request(app).get(`/api/log?date=${DATE}`).set(as(me));
    expect(r.body.entries).toHaveLength(2);
    expect(r.body.totals.kcal).toBe(1183);
    expect(r.body.totals.protein).toBeCloseTo(76 + 12.6, 1);
  });

  it('ההמלצות מחזירות 3 ארוחות', async () => {
    const r = await request(app).get(`/api/suggestions?date=${DATE}`).set(as(me));
    expect(r.status).toBe(200);
    expect(r.body.suggestions).toHaveLength(3);
    expect(r.body.totals.kcal).toBe(1183);
  });

  it('סיכום שבועי סופר ימי תיעוד', async () => {
    const r = await request(app).get(`/api/summary/week?date=${DATE}`).set(as(me));
    expect(r.status).toBe(200);
    expect(r.body.start).toBe('2026-12-20');
    expect(r.body.loggedDays).toBe(1);
    expect(r.body.days.find((d) => d.date === DATE).logged).toBe(true);
  });

  let myMealId;
  it('יוצר ארוחה אישית ומחשב את הערכים בשרת', async () => {
    const foods = (await request(app).get('/api/foods').set(as(me))).body.foods;
    const oats = foods.find((f) => f.name === 'שיבולת שועל');
    const banana = foods.find((f) => f.name === 'בננה');
    const r = await request(app).post('/api/meals').set(as(me)).send({
      name: 'הבוקר שלי', prep_minutes: 5, cost_ils: 6,
      items: [{ food_id: oats.id, grams: 50 }, { food_id: banana.id, grams: 120 }],
      kcal: 1, // מתעלמים מערכים שנשלחו מהלקוח
    });
    expect(r.status).toBe(201);
    expect(r.body.meal.own).toBe(true);
    expect(r.body.meal.kcal).toBeCloseTo(389 * 0.5 + 89 * 1.2, 0);
    myMealId = r.body.meal.id;
    const mine = (await request(app).get(`/api/meals?date=${DATE}&scope=mine`).set(as(me))).body.meals;
    expect(mine.map((m) => m.id)).toEqual([myMealId]);
  });

  it('משתמש אחר לא רואה ולא משנה את הנתונים שלי', async () => {
    const theirs = (await request(app).get(`/api/meals?date=${DATE}`).set(as(other))).body.meals;
    expect(theirs.some((m) => m.id === myMealId)).toBe(false);
    expect((await request(app).get(`/api/meals/${myMealId}`).set(as(other))).status).toBe(404);
    expect((await request(app).delete(`/api/meals/${myMealId}`).set(as(other))).status).toBe(404);
    expect((await request(app).post('/api/log').set(as(other)).send({ date: DATE, kind: 'meal', meal_id: myMealId })).status).toBe(404);
    const myLog = (await request(app).get(`/api/log?date=${DATE}`).set(as(me))).body.entries;
    expect((await request(app).delete(`/api/log/${myLog[0].id}`).set(as(other))).status).toBe(404);
    expect((await request(app).get(`/api/log?date=${DATE}`).set(as(other))).body.entries).toHaveLength(0);
  });

  it('לא ניתן לערוך או למחוק ארוחה מהמאגר המוכן', async () => {
    expect((await request(app).delete(`/api/meals/${systemMealId}`).set(as(me))).status).toBe(404);
  });

  it('מוחק רשומה מהיומן ומחזיר אותה לביטול', async () => {
    const entries = (await request(app).get(`/api/log?date=${DATE}`).set(as(me))).body.entries;
    const r = await request(app).delete(`/api/log/${entries[0].id}`).set(as(me));
    expect(r.status).toBe(200);
    expect(r.body.entry.id).toBe(entries[0].id);
    expect((await request(app).get(`/api/log?date=${DATE}`).set(as(me))).body.entries).toHaveLength(1);
  });

  it('מוחק ארוחה אישית', async () => {
    expect((await request(app).delete(`/api/meals/${myMealId}`).set(as(me))).status).toBe(204);
  });

  it('חיפוש עם תווים מיוחדים לא שובר את השאילתה', async () => {
    const r = await request(app).get(`/api/meals?date=${DATE}&q=${encodeURIComponent("%'_\\")}`).set(as(me));
    expect(r.status).toBe(200);
    expect(r.body.meals).toHaveLength(0);
  });

  it('CORS מאשר רק את כתובת ה-frontend', async () => {
    const ok = await request(app).get('/api/health').set('Origin', 'http://allowed.test');
    expect(ok.headers['access-control-allow-origin']).toBe('http://allowed.test');
    const bad = await request(app).get('/api/health').set('Origin', 'http://evil.test');
    expect(bad.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('JSON לא תקין מחזיר 400', async () => {
    const r = await request(app).post('/api/log').set(as(me)).set('Content-Type', 'application/json').send('{bad');
    expect(r.status).toBe(400);
  });

  it('אירוע פתיחת אפליקציה נשמר', async () => {
    expect((await request(app).post('/api/events').set(as(me)).send({ type: 'app_open' })).status).toBe(204);
    expect((await request(app).post('/api/events').set(as(me)).send({ type: 'hack' })).status).toBe(400);
  });

  it('רשימת קניות: מצרכי ארוחה, פריט ידני, סימון, מחיקה וניקוי', async () => {
    expect((await request(app).get('/api/shopping').set(as(me))).body.items).toEqual([]);
    const meal = (await request(app).get(`/api/meals?date=${DATE}`).set(as(me))).body.meals[0];
    const parts = (await request(app).get(`/api/meals/${meal.id}`).set(as(me))).body.meal.ingredients.split(';').map((x) => x.trim()).filter(Boolean);
    let r = await request(app).post(`/api/shopping/meal/${meal.id}`).set(as(me));
    expect(r.status).toBe(201);
    expect(r.body.added).toBe(parts.length);
    expect(r.body.items.map((i) => i.text)).toEqual(parts);
    r = await request(app).post(`/api/shopping/meal/${meal.id}`).set(as(me)); // בלי כפילויות
    expect(r.body.added).toBe(0);
    r = await request(app).post('/api/shopping').set(as(me)).send({ text: '  חלב 1%  ' });
    expect(r.body.items.at(-1).text).toBe('חלב 1%');
    const first = r.body.items[0];
    r = await request(app).put(`/api/shopping/${first.id}`).set(as(me)).send({ done: true });
    expect(r.body.items.at(-1)).toMatchObject({ id: first.id, done: true }); // נקנה יורד לסוף
    r = await request(app).post('/api/shopping/clear-done').set(as(me));
    expect(r.body.items.some((i) => i.id === first.id)).toBe(false);
    for (const it of r.body.items) await request(app).delete(`/api/shopping/${it.id}`).set(as(me));
    expect((await request(app).get('/api/shopping').set(as(me))).body.items).toEqual([]);
  });

  it('רשימת קניות: אימות קלט ובידוד בין משתמשים', async () => {
    const r = await request(app).post('/api/shopping').set(as(me)).send({ text: 'ביצים' });
    const item = r.body.items[0];
    expect((await request(app).get('/api/shopping').set(as(other))).body.items).toEqual([]);
    expect((await request(app).put(`/api/shopping/${item.id}`).set(as(other)).send({ done: true })).status).toBe(404);
    expect((await request(app).delete(`/api/shopping/${item.id}`).set(as(other))).status).toBe(404);
    await request(app).post('/api/shopping/clear-done').set(as(other));
    expect((await request(app).get('/api/shopping').set(as(me))).body.items).toHaveLength(1);
    expect((await request(app).post('/api/shopping').set(as(me)).send({ text: '' })).status).toBe(400);
    expect((await request(app).post('/api/shopping').set(as(me)).send({ text: 'א'.repeat(81) })).status).toBe(400);
    expect((await request(app).put(`/api/shopping/${item.id}`).set(as(me)).send({ done: 'yes' })).status).toBe(400);
    expect((await request(app).post('/api/shopping/meal/999999').set(as(me))).status).toBe(404);
    const foods = (await request(app).get('/api/foods').set(as(me))).body.foods;
    const mine = (await request(app).post('/api/meals').set(as(me))
      .send({ name: 'פרטית לקניות', items: [{ food_id: foods[0].id, grams: 100 }] })).body.meal;
    expect((await request(app).post(`/api/shopping/meal/${mine.id}`).set(as(other))).status).toBe(404);
    await request(app).delete(`/api/meals/${mine.id}`).set(as(me));
    await request(app).delete(`/api/shopping/${item.id}`).set(as(me));
  });
});
