import { test, expect } from '@playwright/test';

// כל בדיקה מתחילה כמשתמש חדש (localStorage ריק = מזהה מכשיר חדש)

async function fillProfile(page) {
  await page.goto('/');
  await expect(page.getByText('ברוך הבא!')).toBeVisible();
  await page.locator('#p-age').fill('23');
  await page.locator('#p-height').fill('178');
  await page.locator('#p-weight').fill('72');
  await page.getByRole('radio', { name: '3–4' }).click();
  await page.getByTestId('goal-bulk').click();
  await page.getByRole('button', { name: 'שמירה והמשך למסך היום' }).click();
  await expect(page.getByRole('heading', { name: 'היום', exact: true })).toBeVisible();
}

test('משתמש חדש: פרופיל, יעדים ומסך היום', async ({ page }) => {
  await fillProfile(page);
  await expect(page.getByTestId('kcal-now')).toHaveText('0');
  await expect(page.getByText('מתוך 2,970 קלוריות')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'מה לאכול עכשיו?' })).toBeVisible();
  await expect(page.getByTestId('week-count')).toHaveText('0 מתוך 4 ימי תיעוד השבוע');

  await page.getByRole('link', { name: 'פרופיל' }).click();
  await expect(page.getByTestId('targets')).toContainText('2,970');
  await expect(page.getByTestId('targets')).toContainText('144');
});

test('הוספת המלצה, ביטול, ומחיקה מהיומן', async ({ page }) => {
  await fillProfile(page);
  const first = page.locator('.sugg').first();
  const name = (await first.locator('b').innerText()).trim();
  await first.getByRole('button', { name: /הוסף/ }).click();
  await expect(page.getByRole('status')).toContainText(`נוסף ליומן: ${name}`);
  await expect(page.getByTestId('log-list').locator('li')).toHaveCount(1);
  await expect(page.getByTestId('week-count')).toHaveText('1 מתוך 4 ימי תיעוד השבוע');
  expect(Number((await page.getByTestId('kcal-now').innerText()).replace(/\D/g, ''))).toBeGreaterThan(0);

  // ביטול מהודעה
  await page.getByRole('button', { name: 'ביטול' }).click();
  await expect(page.getByTestId('log-list').locator('li')).toHaveCount(0);

  // הוספה שוב ומחיקה
  await first.getByRole('button', { name: /הוסף/ }).click();
  await expect(page.getByTestId('log-list').locator('li')).toHaveCount(1);
  await page.getByRole('button', { name: `מחיקת ${name}` }).click();
  await expect(page.getByTestId('log-list').locator('li')).toHaveCount(0);
  await expect(page.getByTestId('kcal-now')).toHaveText('0');
});

test('סינון ארוחות, פרטי ארוחה והוספה עם מנות', async ({ page }) => {
  await fillProfile(page);
  await page.getByRole('link', { name: 'ארוחות', exact: true }).click();
  await page.getByTestId('time-5').click();
  await page.getByTestId('cost-10').click();
  const cards = page.getByTestId('meal-list').locator('article');
  await expect(cards.first()).toBeVisible();
  for (const tag of await cards.locator('.tags span').allInnerTexts()) {
    const min = /^(\d+) דק'$/.exec(tag);
    if (min) expect(Number(min[1])).toBeLessThanOrEqual(5);
  }

  await page.getByTestId('time-5').click(); // ביטול סינון זמן
  await page.locator('#meal-search').fill('טונה עם אורז');
  await expect(cards).toHaveCount(1);
  await cards.first().locator('.card-title').click();
  await expect(page.getByRole('heading', { name: 'טונה עם אורז ותירס' })).toBeVisible();
  await expect(page.getByText('מצרכים')).toBeVisible();
  await page.getByRole('button', { name: 'יותר מנות' }).click();
  await page.getByRole('button', { name: 'יותר מנות' }).click();
  await expect(page.getByTestId('stepper-value')).toHaveText('2 מנות');
  await page.getByRole('button', { name: 'הוסף ליומן' }).click();
  await expect(page.getByRole('heading', { name: 'היום', exact: true })).toBeVisible();
  await expect(page.getByTestId('kcal-now')).toHaveText('1,040');
});

test('הזנת מזון לפי יחידות וגרמים, ותיעוד ליום קודם', async ({ page }) => {
  await fillProfile(page);
  await page.getByRole('button', { name: 'יום קודם' }).click();
  await expect(page.getByRole('heading', { name: 'אתמול', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'הוספה' }).click();
  await expect(page.getByText('מוסיף ליום: אתמול')).toBeVisible();

  await page.locator('#food-search').fill('ביצ');
  await page.getByRole('option', { name: /ביצה/ }).click();
  await page.getByRole('button', { name: 'יותר יחידות' }).click(); // 1.5 ביצים
  await page.getByRole('button', { name: 'יותר יחידות' }).click(); // 2 ביצים = 100 ג'
  await page.getByRole('button', { name: 'הוסף ליומן', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('נוסף ליומן: ביצה');

  await page.locator('#food-search').fill('אורז לבן');
  await page.getByRole('option', { name: /אורז לבן/ }).click();
  await page.getByRole('tab', { name: 'גרמים' }).click();
  await page.locator('#food-grams').fill('200');
  await page.getByRole('button', { name: 'הוסף ליומן', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('נוסף ליומן: אורז לבן מבושל');

  await page.getByRole('link', { name: 'היום', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'אתמול', exact: true })).toBeVisible();
  await expect(page.getByTestId('log-list').locator('li')).toHaveCount(2);
  await expect(page.getByTestId('kcal-now')).toHaveText('403'); // 143 + 260

  await page.getByRole('button', { name: 'יום הבא' }).click();
  await expect(page.getByTestId('log-list').locator('li')).toHaveCount(0);
});

test('ארוחה אישית: יצירה, הופעה במאגר שלי ומחיקה', async ({ page }) => {
  await fillProfile(page);
  await page.goto('/#my-meal');
  await page.locator('#mymeal-name').fill('הבוקר הקבוע שלי');
  await page.locator('#mymeal-cost').fill('6');
  await page.locator('#mymeal-food').fill('שיבולת');
  await page.getByRole('button', { name: /שיבולת שועל/ }).click();
  await page.getByLabel('גרמים של שיבולת שועל').fill('50');
  await page.locator('#mymeal-food').fill('בננה');
  await page.getByRole('button', { name: /^בננה/ }).click();
  await page.getByRole('button', { name: 'שמירת הארוחה' }).click();

  await expect(page.getByRole('status')).toContainText('הארוחה נשמרה');
  await page.getByRole('tab', { name: 'הארוחות שלי' }).click();
  const cards = page.getByTestId('meal-list').locator('article');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('הבוקר הקבוע שלי');
  await expect(cards.first()).toContainText('301'); // 194.5 + 106.8
  await cards.first().getByRole('button', { name: 'מחיקה' }).click();
  await expect(cards).toHaveCount(0);
});

test('שגיאות קלט מוצגות בעברית', async ({ page }) => {
  await page.goto('/');
  await page.locator('#p-age').fill('5');
  await page.getByRole('button', { name: 'שמירה והמשך למסך היום' }).click();
  await expect(page.getByRole('alert')).toContainText('גיל');
});

test('אין גלילה אופקית באף מסך', async ({ page }) => {
  await fillProfile(page);
  for (const hash of ['today', 'meals', 'add', 'my-meal', 'profile', 'meal-1']) {
    await page.goto(`/#${hash}`);
    await page.waitForLoadState('networkidle');
    const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(sw, `מסך ${hash}`).toBeLessThanOrEqual(iw);
  }
});

test('מעקב מים: הוספה, הורדה ויעד מהפרופיל', async ({ page }) => {
  await fillProfile(page);
  const count = page.getByTestId('water-count');
  await expect(count).toHaveText('0 מתוך 8 כוסות');
  await page.getByRole('button', { name: 'הוספת כוס מים' }).click();
  await page.getByRole('button', { name: 'הוספת כוס מים' }).click();
  await page.getByRole('button', { name: 'הוספת כוס מים' }).click();
  await expect(count).toHaveText('3 מתוך 8 כוסות');
  await page.getByRole('button', { name: 'הורדת כוס מים' }).click();
  await expect(count).toHaveText('2 מתוך 8 כוסות');

  await page.reload();
  await expect(count).toHaveText('2 מתוך 8 כוסות');

  await page.getByRole('link', { name: 'פרופיל' }).click();
  await page.locator('#p-water').fill('2');
  await page.getByRole('button', { name: 'שמירה', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('הפרופיל נשמר');
  await page.getByRole('link', { name: 'היום', exact: true }).click();
  await expect(count).toContainText('2 מתוך 2 כוסות · הגעת ליעד!');

  await page.getByRole('button', { name: 'יום קודם' }).click();
  await expect(count).toHaveText('0 מתוך 2 כוסות');
});

test('העתקת יום: מעתיק את היומן של אתמול, ואפשר לבטל', async ({ page }) => {
  await fillProfile(page);
  await page.getByRole('button', { name: 'יום קודם' }).click();
  await expect(page.getByRole('heading', { name: 'היומן של אתמול' })).toBeVisible();
  await page.getByRole('link', { name: 'בחירה מהמאגר' }).click();
  await page.getByTestId('meal-list').locator('article').first().getByRole('button', { name: 'הוסף ליומן' }).click();
  await expect(page.getByRole('status')).toContainText('נוסף ליומן');

  await page.getByRole('link', { name: 'היום', exact: true }).click();
  await page.getByRole('button', { name: 'יום הבא' }).click();
  await expect(page.getByRole('heading', { name: 'היומן של היום' })).toBeVisible();
  const list = page.getByTestId('log-list').locator('li');
  await expect(list).toHaveCount(0);
  await page.getByRole('button', { name: /העתקת היומן של אתמול/ }).click();
  await expect(page.getByRole('status')).toContainText('הועתקו 1 פריטים מאתמול');
  await expect(list).toHaveCount(1);
  await expect(page.getByRole('button', { name: /העתקת היומן/ })).toHaveCount(0);

  await page.getByRole('status').getByRole('button', { name: 'ביטול' }).click();
  await expect(list).toHaveCount(0);
});

test('מועדפות: סימון בכוכב, לשונית המועדפות והסרה', async ({ page }) => {
  await fillProfile(page);
  await page.getByRole('link', { name: 'ארוחות', exact: true }).click();
  await page.locator('#meal-search').fill('טונה עם אורז');
  await expect(page.getByTestId('meal-list').locator('article')).toHaveCount(1);
  const card = page.getByTestId('meal-list').locator('article').first();
  await expect(card).toContainText('טונה עם אורז ותירס');
  await card.getByRole('button', { name: /הוספת .* למועדפות/ }).click();
  await expect(page.getByRole('status')).toContainText('נוסף למועדפות');
  await page.locator('#meal-search').fill('');

  await page.getByRole('tab', { name: 'המועדפות ★' }).click();
  const cards = page.getByTestId('meal-list').locator('article');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('טונה עם אורז ותירס');

  await cards.first().locator('.card-title').click();
  await expect(page.getByRole('button', { name: /הסרת .* מהמועדפות/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /הסרת .* מהמועדפות/ }).click();
  await expect(page.getByRole('button', { name: /הוספת .* למועדפות/ })).toBeVisible();

  await page.goto('/#meals');
  await page.getByRole('tab', { name: 'המועדפות ★' }).click();
  await expect(page.getByText('עוד אין לך מועדפות')).toBeVisible();
});

test('גרף שבועי: עמודה ליום, מעבר בין קלוריות לחלבון ומעבר ליום בלחיצה', async ({ page }) => {
  await fillProfile(page);
  const avg = page.getByTestId('week-average');
  await expect(avg).toContainText('עוד אין תיעוד השבוע');
  const chart = page.getByRole('region', { name: 'גרף שבועי' });
  await expect(chart.getByRole('listitem')).toHaveCount(7);

  await page.locator('.sugg').first().getByRole('button', { name: /הוסף/ }).click();
  await expect(avg).toContainText('ממוצע קלוריות:');
  await expect(avg).toContainText('יעד 2,970');
  await chart.getByRole('tab', { name: 'חלבון' }).click();
  await expect(avg).toContainText('ממוצע חלבון:');
  await expect(avg).toContainText('יעד 144');

  await expect(chart.locator('.wc-day.now')).toHaveCount(1);
  await chart.locator('.wc-day:not(.now)').first().click();
  await expect(page.getByRole('heading', { name: /^היומן של/ })).not.toHaveText('היומן של היום');
});

test('רשימת קניות: מצרכים מארוחה, פריט ידני, סימון וניקוי', async ({ page }) => {
  await fillProfile(page);
  await page.getByRole('link', { name: 'ארוחות', exact: true }).click();
  await page.locator('#meal-search').fill('טונה עם אורז');
  await expect(page.getByTestId('meal-list').locator('article')).toHaveCount(1);
  await page.getByTestId('meal-list').locator('.card-title').first().click();
  await page.getByRole('button', { name: /הוספה לרשימת הקניות/ }).click();
  await expect(page.getByRole('status')).toContainText('נוספו 3 מצרכים לרשימת הקניות');
  await page.getByRole('status').getByRole('button', { name: 'לרשימה' }).click();

  await expect(page.getByRole('heading', { name: /רשימת קניות/ })).toBeVisible();
  const items = page.getByTestId('shopping-list').locator('li');
  await expect(items).toHaveCount(3);
  await page.locator('#shop-new').fill('חלב 1%');
  await page.getByRole('button', { name: 'הוספה', exact: true }).click();
  await expect(items).toHaveCount(4);
  await expect(page.getByTestId('shopping-summary')).toHaveText('4 לקנות · 0 נקנו');

  await items.filter({ hasText: 'חלב 1%' }).getByRole('checkbox').check();
  await expect(page.getByTestId('shopping-summary')).toHaveText('3 לקנות · 1 נקנו');
  await page.reload();
  await expect(items).toHaveCount(4);
  await page.getByRole('button', { name: /ניקוי 1 פריטים שנקנו/ }).click();
  await expect(items).toHaveCount(3);
  await expect(page.getByText('חלב 1%')).toHaveCount(0);
});
