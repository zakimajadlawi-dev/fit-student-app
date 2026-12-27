import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import {
  calcTargets, sumEntries, fitScore, matchesGoal, weekStart, addDays,
} from './nutrition.js';
import { HttpError, isUuidV4, parseDate, num, oneOf, text, id } from './validate.js';

const PROFILE_COLS = 'id, age, sex, height_cm, weight_kg, activity, goal, target_kcal, target_protein, water_goal';
const MEAL_COLS = 'id, user_id, name, kcal, protein, carbs, fat, prep_minutes, cost_ils, tags, ingredients, steps';
const ENTRY_COLS = 'id, date, kind, meal_id, food_id, servings, grams, name, kcal, protein, carbs, fat, created_at';

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const round1 = (n) => Math.round(Number(n) * 10) / 10;

function publicMeal(m, userId) {
  const { user_id, ...rest } = m;
  return { ...rest, own: user_id === userId };
}

export function createApp({ pool, corsOrigins = [], rateLimitPerMinute = 300 } = {}) {
  if (!pool) throw new Error('pool חסר');
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({
    origin: (origin, cb) => {
      if (!origin || corsOrigins.includes('*') || corsOrigins.includes(origin)) return cb(null, true);
      return cb(null, false);
    },
    allowedHeaders: ['Content-Type', 'X-Device-Id'],
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
  }));
  app.use(express.json({ limit: '20kb' }));
  app.use('/api', rateLimit({ windowMs: 60_000, limit: rateLimitPerMinute, standardHeaders: 'draft-7', legacyHeaders: false }));

  app.get('/api/health', wrap(async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ ok: true });
  }));

  // זהות אנונימית: כל בקשה מעבר לבדיקת התקינות חייבת מזהה מכשיר תקין
  app.use('/api', wrap(async (req, _res, next) => {
    const deviceId = req.get('X-Device-Id');
    if (!isUuidV4(deviceId)) throw new HttpError(401, 'מזהה מכשיר חסר או לא תקין');
    await pool.query('INSERT INTO users (id) VALUES ($1) ON CONFLICT (id) DO NOTHING', [deviceId]);
    req.userId = deviceId;
    next();
  }));

  async function getProfile(userId) {
    const { rows } = await pool.query(`SELECT ${PROFILE_COLS} FROM users WHERE id = $1`, [userId]);
    return rows[0];
  }

  async function dayEntries(userId, date) {
    const { rows } = await pool.query(
      `SELECT ${ENTRY_COLS} FROM log_entries WHERE user_id = $1 AND date = $2 ORDER BY created_at, id`,
      [userId, date]
    );
    return rows;
  }

  async function favoriteIds(userId) {
    const { rows } = await pool.query('SELECT meal_id FROM favorites WHERE user_id = $1', [userId]);
    return new Set(rows.map((r) => r.meal_id));
  }

  async function rankedMeals(userId, date, filters = {}) {
    const profile = await getProfile(userId);
    const targets = calcTargets(profile);
    const totals = sumEntries(await dayEntries(userId, date));
    const goal = filters.goal || profile.goal || 'keep';
    const params = [userId];
    let where = filters.scope === 'mine' ? 'user_id = $1' : '(user_id IS NULL OR user_id = $1)';
    if (filters.scope === 'fav') where += ' AND id IN (SELECT meal_id FROM favorites WHERE user_id = $1)';
    if (filters.maxMinutes) { params.push(filters.maxMinutes); where += ` AND prep_minutes <= $${params.length}`; }
    if (filters.maxCost) { params.push(filters.maxCost); where += ` AND cost_ils <= $${params.length}`; }
    if (filters.q) {
      params.push(`%${filters.q.replace(/[\\%_]/g, (c) => '\\' + c)}%`);
      where += ` AND (name ILIKE $${params.length} OR ingredients ILIKE $${params.length} OR array_to_string(tags, ' ') ILIKE $${params.length})`;
    }
    const { rows } = await pool.query(`SELECT ${MEAL_COLS} FROM meals WHERE ${where}`, params);
    const favs = await favoriteIds(userId);
    const list = rows
      .filter((m) => !filters.goal || matchesGoal(m, goal) || m.user_id === userId)
      .map((m) => ({ ...publicMeal(m, userId), favorite: favs.has(m.id), score: Math.round(fitScore(m, targets, totals, goal) * 100) / 100 }))
      .sort((a, b) => b.score - a.score);
    const top = new Set(list.slice(0, 3).map((m) => m.id));
    return { meals: list.map((m) => ({ ...m, fitsToday: top.has(m.id) })), targets, totals };
  }

  // ---------- פרופיל ויעדים ----------
  app.get('/api/profile', wrap(async (req, res) => {
    const profile = await getProfile(req.userId);
    res.json({ profile, targets: calcTargets(profile) });
  }));

  app.put('/api/profile', wrap(async (req, res) => {
    const b = req.body || {};
    const v = {
      age: num(b.age, { min: 14, max: 100, name: 'גיל', optional: true, int: true }),
      sex: oneOf(b.sex, ['m', 'f'], { name: 'מין', optional: true }),
      height_cm: num(b.height_cm, { min: 120, max: 240, name: 'גובה', optional: true }),
      weight_kg: num(b.weight_kg, { min: 30, max: 300, name: 'משקל', optional: true }),
      activity: oneOf(b.activity, ['low', 'mid', 'high'], { name: 'אימונים בשבוע', optional: true }),
      goal: oneOf(b.goal, ['bulk', 'cut', 'keep'], { name: 'מטרה', optional: true }),
      target_kcal: num(b.target_kcal, { min: 1000, max: 6000, name: 'יעד קלוריות', optional: true, int: true }),
      target_protein: num(b.target_protein, { min: 30, max: 400, name: 'יעד חלבון', optional: true, int: true }),
      water_goal: num(b.water_goal, { min: 1, max: 20, name: 'יעד כוסות מים', optional: true, int: true }),
    };
    const { rows } = await pool.query(
      `UPDATE users SET age=$2, sex=$3, height_cm=$4, weight_kg=$5, activity=$6, goal=$7,
         target_kcal=$8, target_protein=$9, water_goal=$10, updated_at=now()
       WHERE id=$1 RETURNING ${PROFILE_COLS}`,
      [req.userId, v.age, v.sex, v.height_cm, v.weight_kg, v.activity, v.goal, v.target_kcal, v.target_protein, v.water_goal]
    );
    res.json({ profile: rows[0], targets: calcTargets(rows[0]) });
  }));

  app.get('/api/targets', wrap(async (req, res) => {
    res.json(calcTargets(await getProfile(req.userId)));
  }));

  // ---------- מזונות ----------
  app.get('/api/foods', wrap(async (req, res) => {
    const q = text(req.query.q, { name: 'חיפוש', max: 50, optional: true });
    const params = [];
    let where = '';
    if (q) {
      params.push(`%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`);
      where = 'WHERE name ILIKE $1';
    }
    const { rows } = await pool.query(
      `SELECT id, name, kcal_100g, protein_100g, carbs_100g, fat_100g, unit_name, unit_grams
       FROM foods ${where} ORDER BY name LIMIT 50`,
      params
    );
    res.json({ foods: rows });
  }));

  // ---------- ארוחות ----------
  app.get('/api/meals', wrap(async (req, res) => {
    const date = parseDate(req.query.date);
    const filters = {
      goal: oneOf(req.query.goal, ['bulk', 'cut', 'keep'], { name: 'מטרה', optional: true }),
      maxMinutes: num(req.query.maxMinutes, { min: 1, max: 600, name: 'זמן הכנה', optional: true }),
      maxCost: num(req.query.maxCost, { min: 1, max: 1000, name: 'תקציב', optional: true }),
      q: text(req.query.q, { name: 'חיפוש', max: 50, optional: true }),
      scope: oneOf(req.query.scope, ['all', 'mine', 'fav'], { name: 'מאגר', optional: true }) || 'all',
    };
    const { meals } = await rankedMeals(req.userId, date, filters);
    res.json({ meals });
  }));

  app.get('/api/meals/:id', wrap(async (req, res) => {
    const mealId = id(req.params.id);
    const { rows } = await pool.query(
      `SELECT ${MEAL_COLS} FROM meals WHERE id = $1 AND (user_id IS NULL OR user_id = $2)`,
      [mealId, req.userId]
    );
    if (!rows[0]) throw new HttpError(404, 'הארוחה לא נמצאה');
    const favs = await favoriteIds(req.userId);
    res.json({ meal: { ...publicMeal(rows[0], req.userId), favorite: favs.has(rows[0].id) } });
  }));

  // ---------- מועדפות ----------
  app.put('/api/favorites/:id', wrap(async (req, res) => {
    const mealId = id(req.params.id);
    const { rowCount } = await pool.query(
      `INSERT INTO favorites (user_id, meal_id)
       SELECT $1, id FROM meals WHERE id = $2 AND (user_id IS NULL OR user_id = $1)
       ON CONFLICT (user_id, meal_id) DO NOTHING`,
      [req.userId, mealId]
    );
    if (!rowCount) {
      const { rows } = await pool.query('SELECT 1 FROM favorites WHERE user_id = $1 AND meal_id = $2', [req.userId, mealId]);
      if (!rows[0]) throw new HttpError(404, 'הארוחה לא נמצאה');
    }
    res.json({ meal_id: mealId, favorite: true });
  }));

  app.delete('/api/favorites/:id', wrap(async (req, res) => {
    const mealId = id(req.params.id);
    await pool.query('DELETE FROM favorites WHERE user_id = $1 AND meal_id = $2', [req.userId, mealId]);
    res.json({ meal_id: mealId, favorite: false });
  }));

  async function buildUserMeal(body) {
    const b = body || {};
    const name = text(b.name, { name: 'שם הארוחה', max: 80 });
    const prep = num(b.prep_minutes, { min: 0, max: 600, name: 'זמן הכנה', int: true, optional: true }) ?? 10;
    const cost = num(b.cost_ils, { min: 0, max: 1000, name: 'עלות', optional: true }) ?? 0;
    const steps = text(b.steps, { name: 'אופן הכנה', max: 1000, optional: true });
    if (!Array.isArray(b.items) || b.items.length === 0 || b.items.length > 20) {
      throw new HttpError(400, 'צריך בין מרכיב אחד ל-20 מרכיבים');
    }
    const items = b.items.map((it, i) => ({
      food_id: id(it?.food_id, `מרכיב ${i + 1}`),
      grams: num(it?.grams, { min: 1, max: 3000, name: `כמות במרכיב ${i + 1}` }),
    }));
    const { rows: foods } = await pool.query(
      'SELECT id, name, kcal_100g, protein_100g, carbs_100g, fat_100g FROM foods WHERE id = ANY($1)',
      [items.map((i) => i.food_id)]
    );
    const byId = new Map(foods.map((f) => [f.id, f]));
    const t = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
    const parts = [];
    for (const it of items) {
      const f = byId.get(it.food_id);
      if (!f) throw new HttpError(400, 'מזון לא קיים');
      const r = it.grams / 100;
      t.kcal += f.kcal_100g * r; t.protein += f.protein_100g * r;
      t.carbs += f.carbs_100g * r; t.fat += f.fat_100g * r;
      parts.push(`${f.name} ${it.grams} ג'`);
    }
    return {
      name, prep, cost, steps,
      kcal: round1(t.kcal), protein: round1(t.protein), carbs: round1(t.carbs), fat: round1(t.fat),
      ingredients: parts.join('; '),
    };
  }

  app.post('/api/meals', wrap(async (req, res) => {
    const m = await buildUserMeal(req.body);
    const { rows: [{ count }] } = await pool.query('SELECT count(*)::int AS count FROM meals WHERE user_id = $1', [req.userId]);
    if (count >= 100) throw new HttpError(400, 'הגעת למספר המרבי של ארוחות אישיות');
    const { rows } = await pool.query(
      `INSERT INTO meals (user_id, name, kcal, protein, carbs, fat, prep_minutes, cost_ils, tags, ingredients, steps)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'{שלי}',$9,$10) RETURNING ${MEAL_COLS}`,
      [req.userId, m.name, m.kcal, m.protein, m.carbs, m.fat, m.prep, m.cost, m.ingredients, m.steps]
    );
    res.status(201).json({ meal: publicMeal(rows[0], req.userId) });
  }));

  app.put('/api/meals/:id', wrap(async (req, res) => {
    const mealId = id(req.params.id);
    const m = await buildUserMeal(req.body);
    const { rows } = await pool.query(
      `UPDATE meals SET name=$3, kcal=$4, protein=$5, carbs=$6, fat=$7, prep_minutes=$8, cost_ils=$9, ingredients=$10, steps=$11
       WHERE id=$1 AND user_id=$2 RETURNING ${MEAL_COLS}`,
      [mealId, req.userId, m.name, m.kcal, m.protein, m.carbs, m.fat, m.prep, m.cost, m.ingredients, m.steps]
    );
    if (!rows[0]) throw new HttpError(404, 'הארוחה לא נמצאה');
    res.json({ meal: publicMeal(rows[0], req.userId) });
  }));

  app.delete('/api/meals/:id', wrap(async (req, res) => {
    const mealId = id(req.params.id);
    const { rowCount } = await pool.query('DELETE FROM meals WHERE id=$1 AND user_id=$2', [mealId, req.userId]);
    if (!rowCount) throw new HttpError(404, 'הארוחה לא נמצאה');
    res.status(204).end();
  }));

  app.get('/api/suggestions', wrap(async (req, res) => {
    const date = parseDate(req.query.date);
    const { meals, targets, totals } = await rankedMeals(req.userId, date);
    res.json({ suggestions: meals.slice(0, 3), targets, totals });
  }));

  // ---------- יומן ----------
  app.get('/api/log', wrap(async (req, res) => {
    const date = parseDate(req.query.date);
    const entries = await dayEntries(req.userId, date);
    const targets = calcTargets(await getProfile(req.userId));
    res.json({ date, entries, totals: sumEntries(entries), targets });
  }));

  app.post('/api/log', wrap(async (req, res) => {
    const b = req.body || {};
    const date = parseDate(b.date);
    const kind = oneOf(b.kind, ['meal', 'food'], { name: 'סוג' });
    let entry;
    if (kind === 'meal') {
      const mealId = id(b.meal_id, 'ארוחה');
      const servings = num(b.servings, { min: 0.25, max: 10, name: 'מנות', optional: true }) ?? 1;
      const { rows } = await pool.query(
        `SELECT ${MEAL_COLS} FROM meals WHERE id=$1 AND (user_id IS NULL OR user_id=$2)`, [mealId, req.userId]
      );
      const m = rows[0];
      if (!m) throw new HttpError(404, 'הארוחה לא נמצאה');
      entry = {
        meal_id: m.id, food_id: null, servings, grams: null, name: m.name,
        kcal: m.kcal * servings, protein: m.protein * servings, carbs: m.carbs * servings, fat: m.fat * servings,
      };
    } else {
      const foodId = id(b.food_id, 'מזון');
      const grams = num(b.grams, { min: 1, max: 3000, name: 'כמות' });
      const { rows } = await pool.query('SELECT * FROM foods WHERE id=$1', [foodId]);
      const f = rows[0];
      if (!f) throw new HttpError(404, 'המזון לא נמצא');
      const r = grams / 100;
      entry = {
        meal_id: null, food_id: f.id, servings: null, grams, name: f.name,
        kcal: f.kcal_100g * r, protein: f.protein_100g * r, carbs: f.carbs_100g * r, fat: f.fat_100g * r,
      };
    }
    const { rows } = await pool.query(
      `INSERT INTO log_entries (user_id, date, kind, meal_id, food_id, servings, grams, name, kcal, protein, carbs, fat)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING ${ENTRY_COLS}`,
      [req.userId, date, kind, entry.meal_id, entry.food_id, entry.servings, entry.grams, entry.name,
        round1(entry.kcal), round1(entry.protein), round1(entry.carbs), round1(entry.fat)]
    );
    const eventType = b.fromSuggestion === true ? 'suggestion_added' : kind === 'meal' ? 'meal_added' : 'food_added';
    await pool.query('INSERT INTO events (user_id, type) VALUES ($1, $2)', [req.userId, eventType]);
    res.status(201).json({ entry: rows[0] });
  }));

  // העתקת כל רשומות היומן מיום אחד ליום אחר (של אותו משתמש בלבד)
  const MAX_COPY = 50;
  app.post('/api/log/copy', wrap(async (req, res) => {
    const b = req.body || {};
    const from = parseDate(b.from);
    const to = parseDate(b.to);
    if (from === to) throw new HttpError(400, 'אי אפשר להעתיק יום לעצמו');
    const { rows } = await pool.query(
      `INSERT INTO log_entries (user_id, date, kind, meal_id, food_id, servings, grams, name, kcal, protein, carbs, fat)
       SELECT user_id, $3, kind, meal_id, food_id, servings, grams, name, kcal, protein, carbs, fat
       FROM (SELECT * FROM log_entries WHERE user_id = $1 AND date = $2 ORDER BY created_at, id LIMIT $4) src
       RETURNING ${ENTRY_COLS}`,
      [req.userId, from, to, MAX_COPY]
    );
    res.status(201).json({ entries: rows, count: rows.length });
  }));

  app.delete('/api/log/:id', wrap(async (req, res) => {
    const entryId = id(req.params.id);
    const { rows } = await pool.query(
      `DELETE FROM log_entries WHERE id=$1 AND user_id=$2 RETURNING ${ENTRY_COLS}`, [entryId, req.userId]
    );
    if (!rows[0]) throw new HttpError(404, 'הרשומה לא נמצאה');
    res.json({ entry: rows[0] });
  }));

  app.get('/api/summary/week', wrap(async (req, res) => {
    const date = parseDate(req.query.date);
    const start = weekStart(date);
    const end = addDays(start, 6);
    const { rows } = await pool.query(
      `SELECT date, SUM(kcal)::float8 AS kcal, SUM(protein)::float8 AS protein
       FROM log_entries WHERE user_id=$1 AND date BETWEEN $2 AND $3 GROUP BY date`,
      [req.userId, start, end]
    );
    const byDate = new Map(rows.map((r) => [r.date, r]));
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(start, i);
      const r = byDate.get(d);
      return { date: d, logged: Boolean(r), kcal: r ? Math.round(r.kcal) : 0, protein: r ? Math.round(r.protein) : 0 };
    });
    const targets = calcTargets(await getProfile(req.userId));
    const logged = days.filter((d) => d.logged);
    const avg = (k) => (logged.length ? Math.round(logged.reduce((a, d) => a + d[k], 0) / logged.length) : 0);
    res.json({
      start, end, days, loggedDays: logged.length, goalDays: 4,
      targets: { kcal: targets.kcal, protein: targets.protein },
      average: { kcal: avg('kcal'), protein: avg('protein') },
    });
  }));

  // ---------- מעקב מים ----------
  const DEFAULT_WATER_GOAL = 8;

  app.get('/api/water', wrap(async (req, res) => {
    const date = parseDate(req.query.date);
    const { rows } = await pool.query(
      `SELECT COALESCE(w.cups, 0) AS cups, COALESCE(u.water_goal, $3) AS goal
       FROM users u LEFT JOIN water_logs w ON w.user_id = u.id AND w.date = $2
       WHERE u.id = $1`,
      [req.userId, date, DEFAULT_WATER_GOAL]
    );
    res.json({ date, cups: rows[0].cups, goal: rows[0].goal });
  }));

  app.put('/api/water', wrap(async (req, res) => {
    const b = req.body || {};
    const date = parseDate(b.date);
    const cups = num(b.cups, { min: 0, max: 30, name: 'כוסות מים', int: true });
    await pool.query(
      `INSERT INTO water_logs (user_id, date, cups) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, date) DO UPDATE SET cups = EXCLUDED.cups`,
      [req.userId, date, cups]
    );
    const { rows } = await pool.query('SELECT COALESCE(water_goal, $2) AS goal FROM users WHERE id = $1', [req.userId, DEFAULT_WATER_GOAL]);
    res.json({ date, cups, goal: rows[0].goal });
  }));

  // ---------- רשימת קניות ----------
  const MAX_SHOPPING = 200;
  const SHOP_COLS = 'id, text, done, created_at';

  async function shoppingList(userId) {
    const { rows } = await pool.query(
      `SELECT ${SHOP_COLS} FROM shopping_items WHERE user_id = $1 ORDER BY done, created_at, id`, [userId]
    );
    return rows;
  }

  // מוסיף פריטים שעוד לא ברשימה (פריט שכבר מופיע ולא סומן לא נוסף שוב)
  async function addShopping(userId, texts) {
    const { rows } = await pool.query('SELECT count(*)::int AS n FROM shopping_items WHERE user_id = $1', [userId]);
    if (rows[0].n + texts.length > MAX_SHOPPING) throw new HttpError(400, `רשימת הקניות מוגבלת ל-${MAX_SHOPPING} פריטים`);
    const { rowCount } = await pool.query(
      `INSERT INTO shopping_items (user_id, text)
       SELECT $1, t FROM unnest($2::text[]) WITH ORDINALITY AS x(t, n)
       WHERE NOT EXISTS (SELECT 1 FROM shopping_items s WHERE s.user_id = $1 AND s.text = x.t AND NOT s.done)
       ORDER BY n`,
      [userId, texts]
    );
    return rowCount;
  }

  app.get('/api/shopping', wrap(async (req, res) => {
    res.json({ items: await shoppingList(req.userId) });
  }));

  app.post('/api/shopping', wrap(async (req, res) => {
    const t = text(req.body?.text, { name: 'פריט', max: 80 });
    const added = await addShopping(req.userId, [t]);
    res.status(201).json({ added, items: await shoppingList(req.userId) });
  }));

  app.post('/api/shopping/meal/:id', wrap(async (req, res) => {
    const mealId = id(req.params.id, 'ארוחה');
    const { rows } = await pool.query(
      'SELECT ingredients FROM meals WHERE id = $1 AND (user_id IS NULL OR user_id = $2)', [mealId, req.userId]
    );
    if (!rows[0]) throw new HttpError(404, 'הארוחה לא נמצאה');
    const texts = [...new Set(String(rows[0].ingredients || '').split(/[;\n]/).map((x) => x.trim().slice(0, 80)).filter(Boolean))];
    const added = texts.length ? await addShopping(req.userId, texts) : 0;
    res.status(201).json({ added, items: await shoppingList(req.userId) });
  }));

  app.put('/api/shopping/:id', wrap(async (req, res) => {
    const itemId = id(req.params.id, 'פריט');
    if (typeof req.body?.done !== 'boolean') throw new HttpError(400, 'done: ערך לא תקין');
    const { rowCount } = await pool.query(
      'UPDATE shopping_items SET done = $3 WHERE id = $1 AND user_id = $2', [itemId, req.userId, req.body.done]
    );
    if (!rowCount) throw new HttpError(404, 'הפריט לא נמצא');
    res.json({ items: await shoppingList(req.userId) });
  }));

  app.delete('/api/shopping/:id', wrap(async (req, res) => {
    const itemId = id(req.params.id, 'פריט');
    const { rowCount } = await pool.query('DELETE FROM shopping_items WHERE id = $1 AND user_id = $2', [itemId, req.userId]);
    if (!rowCount) throw new HttpError(404, 'הפריט לא נמצא');
    res.json({ items: await shoppingList(req.userId) });
  }));

  app.post('/api/shopping/clear-done', wrap(async (req, res) => {
    await pool.query('DELETE FROM shopping_items WHERE user_id = $1 AND done', [req.userId]);
    res.json({ items: await shoppingList(req.userId) });
  }));

  app.post('/api/events', wrap(async (req, res) => {
    const type = oneOf(req.body?.type, ['app_open'], { name: 'סוג אירוע' });
    await pool.query('INSERT INTO events (user_id, type) VALUES ($1, $2)', [req.userId, type]);
    res.status(204).end();
  }));

  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'הנתיב לא נמצא')));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'גוף הבקשה אינו JSON תקין' });
    if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'הבקשה גדולה מדי' });
    console.error(err);
    return res.status(500).json({ error: 'שגיאת שרת' });
  });

  return app;
}
