# פיט-סטודנט: הנחיות לעבודה בפרויקט

אפליקציית תזונה לסטודנטים שמתאמנים בחדר כושר: ארוחות זולות ומהירות שמתאימות למטרת האימון, ומעקב יומי אחרי קלוריות וחלבון.
מסמך הדרישות המלא: `PRD.md`. אפיון המסכים: `docs/design/`.

**שפה:** כל הקוד הפונה למשתמש, הודעות השגיאה, התיעוד והודעות ה-commit נכתבים בעברית. שמות משתנים ופונקציות באנגלית.

## כללי עבודה (חובה)

1. **כל פיצ'ר חדש בענף חדש.** יוצרים ענף מ-`dev` בשם `feature/<שם-קצר>` (תיקון באג: `fix/<שם-קצר>`).
   אסור לעבוד ישירות על `main` או על `dev`.
   ```bash
   git checkout dev && git pull && git checkout -b feature/<שם-קצר>
   ```
2. **בדיקות אחרי כל פיצ'ר.** בסיום הפיצ'ר מריצים את כל הבדיקות, כולל בדיקות קצה לקצה (רגרסיה) של כל האפליקציה ולא רק של הפיצ'ר החדש:
   - בדיקות יחידה ו-API: `cd backend && npm test`
   - בדיקות קצה לקצה: `cd e2e && npm test`
   - פיצ'ר חדש מקבל בדיקות חדשות משלו (יחידה/API ו-e2e לפי הצורך).
   - אם בדיקה נכשלת, מתקנים את הקוד. לא מוחקים ולא מחלישים בדיקה כדי שתעבור.
3. **בדיקת אבטחה.** אחרי שהבדיקות עוברות מריצים את ה-skill המובנה של Claude Code **Security Review** (`/security-review`) על השינויים בענף, ומתקנים כל ממצא לפני שממשיכים.
4. **Pull Request.** רק אחרי ששלושת השלבים הקודמים עברו, דוחפים את הענף ופותחים Pull Request ב-GitHub אל `dev`.
   בתיאור ה-PR: מה השתנה, תוצאות הבדיקות (כמה עברו) ותוצאת בדיקת האבטחה.
   מיזוג מ-`dev` ל-`main` (שחרור לפרודקשן) נעשה רק ב-PR נפרד, אחרי שהגרסה נבדקה בסביבת dev.

## עבודה בצוות (3 שותפים)

המאגר נמצא בחשבון GitHub של `zakimajadlawi-dev`, והשותפים מצורפים אליו כ-Collaborators.
כל שותף עובד מהמחשב ומחשבון ה-GitHub שלו, כך שכל commit ו-PR נרשמים על שמו.

- **לפני העבודה הראשונה** כל שותף מגדיר את הזהות שלו במאגר, עם המייל שמאומת בחשבון ה-GitHub שלו:
  ```bash
  git config user.name "<שם המשתמש ב-GitHub>"
  git config user.email "<המייל המאומת ב-GitHub>"
  ```
- כל שותף לוקח פיצ'ר, פותח לו ענף משלו לפי הכללים למעלה, ופותח PR אל `dev`.
- שותף אחר עובר על ה-PR ומאשר אותו לפני המיזוג (Review ב-GitHub).
- לא דוחפים ישירות ל-`main` או ל-`dev`.

## מבנה הפרויקט

```
backend/    שרת API: Node.js + Express, PostgreSQL (Neon)
  src/        app.js (נתיבים), nutrition.js (חישובים), validate.js (אימות קלט), db.js
  db/         schema.sql, seed.sql (35 מזונות, 20 ארוחות)
  scripts/    migrate.js (סכמה + נתוני בסיס, אידמפוטנטי)
  tests/      Vitest + Supertest
frontend/   ממשק: React + Vite, עברית RTL, מותאם לנייד ולמחשב
  src/        App.jsx, api.js, screens/ (Today, Meals, MealDetail, AddFood, MyMeal, Profile)
e2e/        בדיקות קצה לקצה ב-Playwright (נייד + מחשב)
docs/       אפיון, שאלון, צילומי מסך
```

## הרצה מקומית

דרוש PostgreSQL מקומי (או ענף Neon לפיתוח). לעולם לא מריצים בדיקות מול מסד הפרודקשן.

```bash
cd backend && npm install && cp .env.example .env   # לערוך את DATABASE_URL
npm run migrate && npm run dev                      # http://localhost:4000
cd frontend && npm install && npm run dev           # http://localhost:5173
```

בדיקות:
```bash
cd backend && TEST_DATABASE_URL=postgres://... npm test
cd e2e && npm install && E2E_DATABASE_URL=postgres://... npm test
```

## סביבות וענן

| | פרודקשן | dev |
|---|---|---|
| ענף Git | `main` | `dev` |
| סביבת Railway | `production` | `dev` |
| ענף Neon | `main` | `dev` |
| שירותים ב-Railway | `frontend`, `backend` | `frontend`, `backend` |

- מסד הנתונים: פרויקט Neon בשם `fit-student`, מסד `fitstudent`.
- משתני סביבה ב-backend: `DATABASE_URL`, `CORS_ORIGINS` (כתובת ה-frontend של אותה סביבה), `PORT` (Railway מגדיר).
- משתני סביבה ב-frontend: `VITE_API_URL` (כתובת ה-backend של אותה סביבה; נקרא בזמן הבנייה).
- שינוי בסכמה: עורכים את `backend/db/schema.sql` כך שיישאר אידמפוטנטי (`IF NOT EXISTS`), ומריצים `npm run migrate` קודם בענף dev של Neon.

## אבטחה

- סודות (מחרוזות חיבור, טוקנים) רק במשתני סביבה. `.env` לא נכנס ל-Git.
- כל שאילתה עם פרמטרים (`$1`), בלי שרשור קלט לתוך SQL.
- כל קלט נבדק ב-`validate.js`, וערכים תזונתיים של ארוחה אישית מחושבים בשרת ולא מתקבלים מהלקוח.
- כל נתון של משתמש מסונן לפי `user_id` של מזהה המכשיר; משתמש לא יכול לקרוא או לשנות נתונים של אחר.
- CORS רק מכתובת ה-frontend, הגבלת קצב, helmet.
