-- סכמת מסד הנתונים של פיט-סטודנט (PostgreSQL / Neon)
-- הקובץ אידמפוטנטי: אפשר להריץ אותו כמה פעמים.

CREATE TABLE IF NOT EXISTS users (
  id              UUID PRIMARY KEY,
  age             SMALLINT CHECK (age BETWEEN 14 AND 100),
  sex             TEXT CHECK (sex IN ('m', 'f')),
  height_cm       NUMERIC(5,1) CHECK (height_cm BETWEEN 120 AND 240),
  weight_kg       NUMERIC(5,1) CHECK (weight_kg BETWEEN 30 AND 300),
  activity        TEXT CHECK (activity IN ('low', 'mid', 'high')),
  goal            TEXT CHECK (goal IN ('bulk', 'cut', 'keep')),
  target_kcal     INTEGER CHECK (target_kcal BETWEEN 1000 AND 6000),
  target_protein  INTEGER CHECK (target_protein BETWEEN 30 AND 400),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS foods (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL UNIQUE,
  kcal_100g     NUMERIC(6,1) NOT NULL,
  protein_100g  NUMERIC(5,1) NOT NULL,
  carbs_100g    NUMERIC(5,1) NOT NULL,
  fat_100g      NUMERIC(5,1) NOT NULL,
  unit_name     TEXT,
  unit_grams    NUMERIC(6,1)
);

CREATE TABLE IF NOT EXISTS meals (
  id            SERIAL PRIMARY KEY,
  user_id       UUID REFERENCES users(id) ON DELETE CASCADE, -- NULL = ארוחה מהמאגר המוכן
  name          TEXT NOT NULL,
  kcal          NUMERIC(7,1) NOT NULL,
  protein       NUMERIC(6,1) NOT NULL,
  carbs         NUMERIC(6,1) NOT NULL,
  fat           NUMERIC(6,1) NOT NULL,
  prep_minutes  SMALLINT NOT NULL DEFAULT 10,
  cost_ils      NUMERIC(6,1) NOT NULL DEFAULT 0,
  tags          TEXT[] NOT NULL DEFAULT '{}',
  ingredients   TEXT NOT NULL DEFAULT '',
  steps         TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS meals_system_name ON meals (name) WHERE user_id IS NULL;
CREATE INDEX IF NOT EXISTS meals_user ON meals (user_id);

CREATE TABLE IF NOT EXISTS log_entries (
  id          SERIAL PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date        DATE NOT NULL,
  kind        TEXT NOT NULL CHECK (kind IN ('meal', 'food')),
  meal_id     INTEGER REFERENCES meals(id) ON DELETE SET NULL,
  food_id     INTEGER REFERENCES foods(id) ON DELETE SET NULL,
  servings    NUMERIC(4,2),
  grams       NUMERIC(7,1),
  name        TEXT NOT NULL,
  kcal        NUMERIC(7,1) NOT NULL,
  protein     NUMERIC(6,1) NOT NULL,
  carbs       NUMERIC(6,1) NOT NULL,
  fat         NUMERIC(6,1) NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS log_user_date ON log_entries (user_id, date);

CREATE TABLE IF NOT EXISTS events (
  id          SERIAL PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        TEXT NOT NULL CHECK (type IN ('app_open', 'suggestion_added', 'meal_added', 'food_added')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS events_user_type ON events (user_id, type, created_at);

-- מעקב מים: יעד כוסות יומי בפרופיל, וספירת כוסות לכל יום
ALTER TABLE users ADD COLUMN IF NOT EXISTS water_goal SMALLINT CHECK (water_goal BETWEEN 1 AND 20);
CREATE TABLE IF NOT EXISTS water_logs (
  user_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date     DATE NOT NULL,
  cups     SMALLINT NOT NULL DEFAULT 0 CHECK (cups BETWEEN 0 AND 30),
  PRIMARY KEY (user_id, date)
);

-- ארוחות מועדפות: כל משתמש מסמן ארוחות מהמאגר או משלו
CREATE TABLE IF NOT EXISTS favorites (
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  meal_id     INTEGER NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, meal_id)
);
-- רשימת קניות: פריטים שהמשתמש הוסיף ידנית או ממצרכי ארוחה
CREATE TABLE IF NOT EXISTS shopping_items (
  id          SERIAL PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text        TEXT NOT NULL CHECK (char_length(text) BETWEEN 1 AND 80),
  done        BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS shopping_user ON shopping_items (user_id, created_at);
