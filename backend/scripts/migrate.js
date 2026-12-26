// מריץ את סכמת מסד הנתונים ואת נתוני הבסיס. אידמפוטנטי.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createPool } from '../src/db.js';

const dir = fileURLToPath(new URL('../db/', import.meta.url));

export async function migrate(pool) {
  for (const file of ['schema.sql', 'seed.sql']) {
    const sql = await readFile(dir + file, 'utf8');
    await pool.query(sql);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pool = createPool();
  migrate(pool)
    .then(() => console.log('migration complete'))
    .catch((e) => { console.error(e.message); process.exitCode = 1; })
    .finally(() => pool.end());
}
