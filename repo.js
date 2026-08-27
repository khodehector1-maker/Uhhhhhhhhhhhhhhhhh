const { pool } = require('./db');
const { UNIT_CATALOG, BUILDING_CATALOG } = require('./data');

const MAIN_ADMIN_ID = parseInt(process.env.MAIN_ADMIN_ID || '0', 10);
const STARTING_TREASURY = 500;
const STARTING_GRAIN = 300;
const STARTING_SATISFACTION = 65;
const STARTING_INFRA = 1;
const PROVINCES_PER_COUNTRY = 4;
const CEASEFIRE_MINUTES = 10;

// ---------- Admin ----------

async function isAdmin(telegramId) {
  if (telegramId === MAIN_ADMIN_ID) return true;
  const r = await pool.query('SELECT 1 FROM admins WHERE telegram_id = $1', [telegramId]);
  return r.rowCount > 0;
}

function isMainAdmin(telegramId) {
  return telegramId === MAIN_ADMIN_ID;
}

async function addCoAdmin(telegramId, addedBy) {
  const existing = await pool.query('SELECT 1 FROM admins WHERE telegram_id = $1', [telegramId]);
  if (existing.rowCount > 0) return false;
  await pool.query('INSERT INTO admins (telegram_id, level, added_by) VALUES ($1, $2, $3)', [telegramId, 'co', addedBy]);
  return true;
}

// ---------- Player ----------

async function getPlayer(telegramId) {
  const r = await pool.query('SELECT * FROM players WHERE telegram_id = $1', [telegramId]);
  return r.rows[0] || null;
}

async function createPlayerIfMissing(telegramId, username) {
  const existing = await getPlayer(telegramId);
  if (existing) return existing;
  const r = await pool.query(
    `INSERT INTO players (telegram_id, username, approved, treasury, grain, satisfaction, infrastructure_level)
     VALUES ($1, $2, FALSE, $3, $4, $5, $6) RETURNING *`,
    [telegramId, username, STARTING_TREASURY, STARTING_GRAIN, STARTING_SATISFACTION, STARTING_INFRA]
  );
  return r.rows[0];
}

async function approvePlayerWithCountry(telegramId, countryName) {
  const player = await getPlayer(telegramId);
  if (!player) return null;
  await pool.query('UPDATE players SET approved = TRUE, country_name = $1 WHERE telegram_id = $2', [countryName, telegramId]);
  for (let i = 1; i <= PROVINCES_PER_COUNTRY; i++) {
    await pool.query(
      'INSERT INTO provinces (player_id, name, is_capital) VALUES ($1, $2, $3)',
      [telegramId, `${countryName} - استان ${i}`, i === 1]
    );
  }
  return getPlayer(telegramId);
}

async function updatePlayerFields(telegramId, fields) {
  const keys = Object.keys(fields);
  if (keys.length === 0) return getPlayer(telegramId);
  const setClause = keys.map((k, i) => `${k} = $${i + 2}`).join(', ');
  const values = keys.map((k) => fields[k]);
  await pool.query(`UPDATE players SET ${setClause} WHERE telegram_id = $1`, [telegramId, ...values]);
  return getPlayer(telegramId);
}

async function getAllApprovedPlayers() {
  const r = await pool.query('SELECT * FROM players WHERE approved = TRUE');
  return r.rows;
}

async function getApprovedPlayersExcept(telegramId) {
  const r = await pool.query('SELECT * FROM players WHERE approved = TRUE AND telegram_id != $1 ORDER BY country_name', [telegramId]);
  return r.rows;
}

// ---------- Units ----------

async function getPlayerUnits(telegramId) {
  const r = await pool.query('SELECT unit_key, quantity FROM units WHERE player_id = $1', [telegramId]);
  const owned = {};
  for (const row of r.rows) owned[row.unit_key] = row.quantity;
  const result = {};
  for (const key of Object.keys(UNIT_CATALOG)) result[key] = owned[key] || 0;
  return result;
}

async function addUnits(telegramId, unitKey, amount) {
  await pool.query(
    `INSERT INTO units (player_id, unit_key, quantity) VALUES ($1, $2, GREATEST(0, $3))
     ON CONFLICT (player_id, unit_key) DO UPDATE SET quantity = GREATEST(0, units.quantity + $3)`,
    [telegramId, unitKey, amount]
  );
}

async function reduceUnitsByPct(telegramId, pct) {
  const r = await pool.query('SELECT unit_key, quantity FROM units WHERE player_id = $1', [telegramId]);
  for (const row of r.rows) {
    const newQty = Math.max(0, Math.floor(row.quantity * (1 - pct)));
    await pool.query('UPDATE units SET quantity = $1 WHERE player_id = $2 AND unit_key = $3', [newQty, telegramId, row.unit_key]);
  }
}

// فقط نیروی اعزامی به یه حمله‌ی خاص رو کم می‌کنه، نه کل ارتش رو
async function reduceCommittedUnitByPct(telegramId, unitKey, committedQty, pct) {
  const lost = Math.floor(committedQty * pct);
  if (lost <= 0) return;
  await addUnits(telegramId, unitKey, -lost);
}

// ---------- Buildings (سودآور) ----------

async function getPlayerBuildings(telegramId) {
  const r = await pool.query('SELECT building_key, quantity FROM buildings WHERE player_id = $1', [telegramId]);
  const owned = {};
  for (const row of r.rows) owned[row.building_key] = row.quantity;
  const result = {};
  for (const key of Object.keys(BUILDING_CATALOG)) result[key] = owned[key] || 0;
  return result;
}

async function addBuilding(telegramId, buildingKey, amount) {
  await pool.query(
    `INSERT INTO buildings (player_id, building_key, quantity) VALUES ($1, $2, GREATEST(0, $3))
     ON CONFLICT (player_id, building_key) DO UPDATE SET quantity = GREATEST(0, buildings.quantity + $3)`,
    [telegramId, buildingKey, amount]
  );
}

// ---------- Provinces ----------

async function getProvinces(telegramId) {
  const r = await pool.query('SELECT * FROM provinces WHERE player_id = $1', [telegramId]);
  return r.rows;
}

async function transferRandomProvince(loserTelegramId, winnerTelegramId) {
  const r = await pool.query(
    'SELECT * FROM provinces WHERE player_id = $1 AND is_capital = FALSE LIMIT 1',
    [loserTelegramId]
  );
  if (r.rowCount === 0) return null;
  const province = r.rows[0];
  await pool.query('UPDATE provinces SET player_id = $1, is_capital = FALSE WHERE id = $2', [winnerTelegramId, province.id]);
  return province.name;
}

async function getProvinceById(id) {
  const r = await pool.query('SELECT * FROM provinces WHERE id = $1', [id]);
  return r.rows[0] || null;
}

async function renameProvince(id, newName) {
  await pool.query('UPDATE provinces SET name = $1 WHERE id = $2', [newName, id]);
}

// ---------- Ceasefire ----------

async function isInCeasefire(attackerId, defenderId) {
  const r = await pool.query(
    'SELECT * FROM ceasefires WHERE attacker_id = $1 AND defender_id = $2 ORDER BY expires_at DESC LIMIT 1',
    [attackerId, defenderId]
  );
  if (r.rowCount === 0) return false;
  return new Date(r.rows[0].expires_at) > new Date();
}

async function setCeasefire(attackerId, defenderId, minutes = CEASEFIRE_MINUTES) {
  const expires = new Date(Date.now() + minutes * 60000);
  await pool.query('INSERT INTO ceasefires (attacker_id, defender_id, expires_at) VALUES ($1, $2, $3)', [attackerId, defenderId, expires]);
}

// ---------- War log ----------

async function logWar(entry) {
  await pool.query(
    `INSERT INTO war_log (attacker_id, defender_id, attacker_country, defender_country, winner, gold_looted, grain_looted, attacker_losses, defender_losses, province_captured)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [entry.attackerId, entry.defenderId, entry.attackerCountry, entry.defenderCountry, entry.winner,
      entry.goldLooted, entry.grainLooted, entry.attackerLosses, entry.defenderLosses, entry.provinceCaptured]
  );
}

async function getRecentWarLogs(limit = 20) {
  const r = await pool.query('SELECT * FROM war_log ORDER BY timestamp DESC LIMIT $1', [limit]);
  return r.rows;
}

// ---------- Settings ----------

async function getSetting(key, defaultValue) {
  const r = await pool.query('SELECT value FROM settings WHERE key = $1', [key]);
  return r.rowCount > 0 ? r.rows[0].value : defaultValue;
}

async function setSetting(key, value) {
  await pool.query(
    `INSERT INTO settings (key, value) VALUES ($1, $2)
     ON CONFLICT (key) DO UPDATE SET value = $2`,
    [key, value]
  );
}

async function deleteSetting(key) {
  await pool.query('DELETE FROM settings WHERE key = $1', [key]);
}

// ---------- رسانه (عکس‌های همراه با پست‌های رویداد) ----------

async function getMediaFileId(category) {
  return getSetting(`media:${category}`, null);
}

async function setMediaFileId(category, fileId) {
  await setSetting(`media:${category}`, fileId);
}

async function deleteMediaFileId(category) {
  await deleteSetting(`media:${category}`);
}

// ---------- Alliances ----------

async function createAlliance(name, leaderId) {
  const r = await pool.query('INSERT INTO alliances (name, leader_id) VALUES ($1, $2) RETURNING *', [name, leaderId]);
  const alliance = r.rows[0];
  await pool.query('INSERT INTO alliance_members (alliance_id, player_telegram_id) VALUES ($1, $2)', [alliance.id, leaderId]);
  return alliance;
}

async function allianceNameExists(name) {
  const r = await pool.query('SELECT 1 FROM alliances WHERE name = $1', [name]);
  return r.rowCount > 0;
}

async function listAlliances() {
  const r = await pool.query('SELECT * FROM alliances ORDER BY created_at DESC');
  return r.rows;
}

async function getMembership(telegramId) {
  const r = await pool.query('SELECT * FROM alliance_members WHERE player_telegram_id = $1 LIMIT 1', [telegramId]);
  return r.rows[0] || null;
}

async function getAllianceMembers(allianceId) {
  const r = await pool.query('SELECT * FROM alliance_members WHERE alliance_id = $1', [allianceId]);
  return r.rows;
}

async function getAllianceById(allianceId) {
  const r = await pool.query('SELECT * FROM alliances WHERE id = $1', [allianceId]);
  return r.rows[0] || null;
}

// ---------- درآمد روزانه سراسری (توسط ادمین اجرا می‌شه) ----------

async function grantDailyIncomeToAll() {
  const inflation = parseInt(await getSetting('inflation_rate', '0'), 10);
  const grainGrowth = parseInt(await getSetting('grain_growth_rate', '0'), 10);
  const DAILY_INCOME_BASE = 150;
  const DAILY_GRAIN_BASE = 80;

  const players = await getAllApprovedPlayers();
  let count = 0;
  for (const player of players) {
    const buildings = await getPlayerBuildings(player.telegram_id);
    let buildingIncome = 0;
    let buildingGrain = 0;
    for (const [key, qty] of Object.entries(buildings)) {
      const b = BUILDING_CATALOG[key];
      if (!b || qty <= 0) continue;
      if (b.dailyIncome) buildingIncome += b.dailyIncome * qty;
      if (b.dailyGrain) buildingGrain += b.dailyGrain * qty;
    }
    const income = Math.round(DAILY_INCOME_BASE * (1 + inflation / 100)) + buildingIncome;
    const taxBonus = Math.round((player.satisfaction / 100) * 50);
    const grainGain = Math.round(DAILY_GRAIN_BASE * (1 + grainGrowth / 100)) + buildingGrain;

    await pool.query(
      'UPDATE players SET treasury = treasury + $1, grain = grain + $2 WHERE telegram_id = $3',
      [income + taxBonus, grainGain, player.telegram_id]
    );
    count++;
  }
  return count;
}

module.exports = {
  isAdmin, isMainAdmin, addCoAdmin,
  getPlayer, createPlayerIfMissing, approvePlayerWithCountry, updatePlayerFields,
  getAllApprovedPlayers, getApprovedPlayersExcept,
  getPlayerUnits, addUnits, reduceUnitsByPct, reduceCommittedUnitByPct,
  getPlayerBuildings, addBuilding,
  getProvinces, getProvinceById, renameProvince, transferRandomProvince,
  isInCeasefire, setCeasefire,
  logWar, getRecentWarLogs,
  getSetting, setSetting, deleteSetting,
  getMediaFileId, setMediaFileId, deleteMediaFileId,
  createAlliance, allianceNameExists, listAlliances, getMembership, getAllianceMembers, getAllianceById,
  grantDailyIncomeToAll,
};
