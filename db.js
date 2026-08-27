const { Pool, types } = require('pg');

// pg به‌طور پیش‌فرض ستون‌های BIGINT رو به صورت string برمی‌گردونه تا دقت عددی از دست نره.
// چون آیدی‌های تلگرام کاملاً داخل بازه‌ی safe integer جاوااسکریپت هستن،
// اینجا BIGINT (OID=20) رو مستقیم به عدد تبدیل می‌کنیم تا مقایسه‌های === درست کار کنن.
types.setTypeParser(20, (val) => parseInt(val, 10));

let connStr = process.env.DATABASE_URL || '';
// Railway sometimes provides postgres:// which node-postgres also accepts fine.

const pool = new Pool({
  connectionString: connStr,
  ssl: connStr.includes('railway') || connStr.includes('rlwy') ? { rejectUnauthorized: false } : false,
});

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS players (
      telegram_id BIGINT PRIMARY KEY,
      username TEXT,
      country_name TEXT,
      approved BOOLEAN DEFAULT FALSE,
      military_power INT DEFAULT 1240,
      treasury INT DEFAULT 500,
      grain INT DEFAULT 300,
      satisfaction INT DEFAULT 65,
      border_security INT DEFAULT 50,
      infrastructure_level INT DEFAULT 1,
      soldier_fatigue INT DEFAULT 0,
      soldier_morale INT DEFAULT 50,
      last_daily_income TIMESTAMP,
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS admins (
      telegram_id BIGINT PRIMARY KEY,
      level TEXT DEFAULT 'co',
      added_by BIGINT,
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS units (
      player_id BIGINT REFERENCES players(telegram_id) ON DELETE CASCADE,
      unit_key TEXT,
      quantity INT DEFAULT 0,
      PRIMARY KEY (player_id, unit_key)
    );

    CREATE TABLE IF NOT EXISTS buildings (
      player_id BIGINT REFERENCES players(telegram_id) ON DELETE CASCADE,
      building_key TEXT,
      quantity INT DEFAULT 0,
      PRIMARY KEY (player_id, building_key)
    );

    CREATE TABLE IF NOT EXISTS provinces (
      id SERIAL PRIMARY KEY,
      player_id BIGINT REFERENCES players(telegram_id) ON DELETE CASCADE,
      name TEXT,
      is_capital BOOLEAN DEFAULT FALSE
    );

    CREATE TABLE IF NOT EXISTS war_log (
      id SERIAL PRIMARY KEY,
      attacker_id BIGINT,
      defender_id BIGINT,
      attacker_country TEXT,
      defender_country TEXT,
      winner TEXT,
      gold_looted INT DEFAULT 0,
      grain_looted INT DEFAULT 0,
      attacker_losses INT DEFAULT 0,
      defender_losses INT DEFAULT 0,
      province_captured TEXT,
      timestamp TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS ceasefires (
      id SERIAL PRIMARY KEY,
      attacker_id BIGINT,
      defender_id BIGINT,
      expires_at TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS alliances (
      id SERIAL PRIMARY KEY,
      name TEXT UNIQUE,
      leader_id BIGINT,
      created_at TIMESTAMP DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS alliance_members (
      id SERIAL PRIMARY KEY,
      alliance_id INT REFERENCES alliances(id) ON DELETE CASCADE,
      player_telegram_id BIGINT
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);
}

module.exports = { pool, initDb };
