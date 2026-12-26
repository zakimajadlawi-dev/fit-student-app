import { describe, it, expect } from 'vitest';
import {
  calcRecommended, calcTargets, sumEntries, fitScore, matchesGoal, weekStart, addDays, isProfileComplete,
} from '../src/nutrition.js';

const daniel = { age: 23, sex: 'm', height_cm: 178, weight_kg: 72, activity: 'mid', goal: 'bulk' };

describe('calcRecommended', () => {
  it('מחשב BMR, TDEE ויעדים לפי Mifflin-St Jeor', () => {
    const r = calcRecommended(daniel);
    // 10*72 + 6.25*178 - 5*23 + 5 = 1722.5
    expect(r.bmr).toBe(1723);
    expect(r.tdee).toBe(Math.round(1722.5 * 1.55));
    expect(r.kcal).toBe(Math.round((1722.5 * 1.55 + 300) / 10) * 10);
    expect(r.protein).toBe(144);
  });

  it('מוריד 161 לנשים ו-400 לחיטוב', () => {
    const r = calcRecommended({ ...daniel, sex: 'f', goal: 'cut' });
    expect(r.bmr).toBe(Math.round(10 * 72 + 6.25 * 178 - 5 * 23 - 161));
    expect(r.adjust).toBe(-400);
    expect(r.protein).toBe(Math.round(72 * 2.2));
  });

  it('מחזיר null כשהפרופיל חסר', () => {
    expect(calcRecommended({ age: 23 })).toBeNull();
    expect(isProfileComplete(null)).toBe(false);
  });
});

describe('calcTargets', () => {
  it('יעדים ידניים גוברים על החישוב', () => {
    const t = calcTargets({ ...daniel, target_kcal: 2500, target_protein: 160 });
    expect(t.kcal).toBe(2500);
    expect(t.protein).toBe(160);
    expect(t.manual).toBe(true);
  });

  it('שומן 25% והפחמימות הן היתרה', () => {
    const t = calcTargets({ target_kcal: 2000, target_protein: 150 });
    expect(t.fat).toBe(Math.round(500 / 9));
    expect(t.carbs).toBe(Math.round((2000 - 600 - t.fat * 9) / 4));
  });

  it('ברירת מחדל בלי פרופיל', () => {
    const t = calcTargets(undefined);
    expect(t.kcal).toBe(2400);
    expect(t.manual).toBe(false);
  });
});

describe('sumEntries', () => {
  it('סוכם ערכים, גם כשהם מחרוזות', () => {
    expect(sumEntries([{ kcal: '100', protein: 10, carbs: 5, fat: 1 }, { kcal: 50, protein: 2, carbs: 3, fat: 4 }]))
      .toEqual({ kcal: 150, protein: 12, carbs: 8, fat: 5 });
  });
});

describe('fitScore', () => {
  const targets = { kcal: 2970, protein: 144 };
  const tuna = { kcal: 520, protein: 38, cost_ils: 9, prep_minutes: 15 };
  const cereal = { kcal: 350, protein: 15, cost_ils: 4, prep_minutes: 2 };
  const snack = { kcal: 150, protein: 20, cost_ils: 5, prep_minutes: 2 };

  it('ארוחה עשירה בחלבון מקבלת ציון גבוה יותר כשחסר חלבון', () => {
    const totals = { kcal: 1000, protein: 40 };
    expect(fitScore(tuna, targets, totals, 'bulk')).toBeGreaterThan(fitScore(cereal, targets, totals, 'bulk'));
  });

  it('כשנשאר מעט, ארוחה קטנה עדיפה', () => {
    const totals = { kcal: 2900, protein: 140 };
    expect(fitScore(snack, targets, totals)).toBeGreaterThan(fitScore(tuna, targets, totals));
  });
});

describe('matchesGoal', () => {
  it('מסנן לפי מטרה', () => {
    expect(matchesGoal({ kcal: 620, protein: 40 }, 'cut')).toBe(false);
    expect(matchesGoal({ kcal: 330, protein: 25 }, 'cut')).toBe(true);
    expect(matchesGoal({ kcal: 330, protein: 25 }, 'bulk')).toBe(false);
    expect(matchesGoal({ kcal: 330, protein: 25 }, 'keep')).toBe(true);
  });
});

describe('תאריכים', () => {
  it('תחילת שבוע היא יום ראשון', () => {
    expect(weekStart('2026-12-26')).toBe('2026-12-20'); // שבת -> ראשון
    expect(weekStart('2026-12-20')).toBe('2026-12-20');
  });
  it('הוספת ימים חוצה חודשים ושנים', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
