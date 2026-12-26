// חישובים תזונתיים: יעדים יומיים וציון התאמה לארוחות (PRD סעיף 8)

export const ACTIVITY_FACTORS = { low: 1.375, mid: 1.55, high: 1.725 };
export const GOAL_KCAL_ADJUST = { bulk: 300, cut: -400, keep: 0 };
export const GOAL_PROTEIN_PER_KG = { bulk: 2.0, cut: 2.2, keep: 1.8 };

const DEFAULT_TARGETS = { kcal: 2400, protein: 140 };

/** מחזיר true אם יש בפרופיל מספיק נתונים לחישוב */
export function isProfileComplete(p) {
  return Boolean(p && p.age && p.height_cm && p.weight_kg && p.sex && p.activity && p.goal);
}

/** חישוב יעדים מומלצים לפי נוסחת Mifflin-St Jeor */
export function calcRecommended(p) {
  if (!isProfileComplete(p)) return null;
  const w = Number(p.weight_kg), h = Number(p.height_cm), a = Number(p.age);
  const bmr = 10 * w + 6.25 * h - 5 * a + (p.sex === 'f' ? -161 : 5);
  const tdee = bmr * ACTIVITY_FACTORS[p.activity];
  const adjust = GOAL_KCAL_ADJUST[p.goal];
  const proteinPerKg = GOAL_PROTEIN_PER_KG[p.goal];
  return {
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    adjust,
    proteinPerKg,
    kcal: Math.round((tdee + adjust) / 10) * 10,
    protein: Math.round(w * proteinPerKg),
  };
}

/** היעדים בפועל: ידניים אם הוגדרו, אחרת מחושבים, אחרת ברירת מחדל */
export function calcTargets(p) {
  const rec = calcRecommended(p);
  const kcal = Number(p?.target_kcal) || rec?.kcal || DEFAULT_TARGETS.kcal;
  const protein = Number(p?.target_protein) || rec?.protein || DEFAULT_TARGETS.protein;
  const fat = Math.round((kcal * 0.25) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return {
    kcal, protein, carbs, fat,
    manual: Boolean(p?.target_kcal || p?.target_protein),
    recommended: rec,
  };
}

/** סכום ערכים של רשומות יומן */
export function sumEntries(entries) {
  return entries.reduce(
    (t, e) => ({
      kcal: t.kcal + Number(e.kcal),
      protein: t.protein + Number(e.protein),
      carbs: t.carbs + Number(e.carbs),
      fat: t.fat + Number(e.fat),
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 }
  );
}

/**
 * ציון התאמה של ארוחה למה שנשאר היום.
 * משקלל קרבה לחצי מהקלוריות שנשארו (לפחות 350), צפיפות חלבון,
 * בונוס לפי מטרה, וקנס קטן על עלות וזמן הכנה.
 */
export function fitScore(meal, targets, totals, goal = 'keep') {
  const k = Number(meal.kcal), p = Number(meal.protein);
  const cost = Number(meal.cost_ils), minutes = Number(meal.prep_minutes);
  const remK = Math.max(targets.kcal - totals.kcal, 0);
  const remP = Math.max(targets.protein - totals.protein, 0);
  if (remK < 150) {
    // כמעט סיימנו את היום: מעדיפים ארוחות קטנות ועשירות בחלבון
    return -Math.abs(k - 150) / 100 + (p / k) * 10;
  }
  const target = Math.min(remK, Math.max(350, remK / 2));
  const kScore = 1 - Math.min(1, Math.abs(k - target) / target);
  const pNeed = remP / Math.max(remK, 1);
  const pScore = Math.min(1, (p / k) / Math.max(pNeed, 0.05));
  const goalBonus = goal === 'cut' ? (p / k) * 3 : goal === 'bulk' ? k / 1500 : 0;
  return kScore * 1.2 + pScore + goalBonus - cost / 40 - minutes / 120;
}

/** האם ארוחה מתאימה למטרה (משמש לסינון) */
export function matchesGoal(meal, goal) {
  const k = Number(meal.kcal), p = Number(meal.protein);
  if (goal === 'cut') return k <= 560 && p / k >= 0.055;
  if (goal === 'bulk') return k >= 380;
  return true;
}

/** תחילת השבוע (יום ראשון) של תאריך בפורמט YYYY-MM-DD */
export function weekStart(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - dt.getUTCDay());
  return dt.toISOString().slice(0, 10);
}

/** מוסיף ימים לתאריך בפורמט YYYY-MM-DD */
export function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}
