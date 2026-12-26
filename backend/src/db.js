import pg from 'pg';

const { Pool, types } = pg;

// NUMERIC חוזר כמספר ולא כמחרוזת; DATE חוזר כמחרוזת YYYY-MM-DD בלי המרת אזור זמן
types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));
types.setTypeParser(1082, (v) => v);

export function createPool(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('DATABASE_URL חסר');
  const needsSsl = /sslmode=require|neon\.tech/.test(connectionString);
  return new Pool({
    connectionString,
    max: Number(process.env.DB_POOL_MAX || 5),
    ssl: needsSsl ? { rejectUnauthorized: true } : undefined,
  });
}
