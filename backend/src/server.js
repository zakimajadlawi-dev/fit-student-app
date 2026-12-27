import { createApp } from './app.js';
import { createPool } from './db.js';

const port = Number(process.env.PORT || 4000);
const corsOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5173')
  .split(',').map((s) => s.trim()).filter(Boolean);

const pool = createPool();
// הגבלת קצב לכל כתובת IP (ברירת מחדל 300 בקשות בדקה). בבדיקות קצה לקצה כל הבדיקות רצות מאותה כתובת.
const rateLimitPerMinute = Number(process.env.RATE_LIMIT_PER_MINUTE) || 300;
const app = createApp({ pool, corsOrigins, rateLimitPerMinute });

const server = app.listen(port, () => {
  console.log(`fit-student backend listening on port ${port}`);
});

function shutdown() {
  server.close(() => pool.end().then(() => process.exit(0)));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
