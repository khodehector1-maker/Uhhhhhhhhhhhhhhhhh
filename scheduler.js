const cron = require('node-cron');
const { pool } = require('./db');
const repo = require('./repo');

async function broadcast(bot, text) {
  const players = await repo.getAllApprovedPlayers();
  for (const p of players) {
    try {
      await bot.telegram.sendMessage(p.telegram_id, text);
    } catch (e) { /* کاربر ربات رو بلاک کرده باشه یا هرچی */ }
  }
}

// آفت‌زدگی: غلات همه ۵۰٪ کم می‌شه
async function eventFamine(bot) {
  await pool.query('UPDATE players SET grain = FLOOR(grain * 0.5) WHERE approved = TRUE');
  await broadcast(bot, '🌪 **رویداد فصلی: آفت‌زدگی!**\n\n🐛 آفت به مزارع همه کشورها حمله کرد و غلات همه ۵۰٪ کاهش یافت.');
}

// طلای گنجینه: ۱ ساعت غارت حمله‌ها ۲ برابر می‌شه
async function eventTreasureGold(bot) {
  const until = new Date(Date.now() + 60 * 60000).toISOString();
  await repo.setSetting('loot_bonus_until', until);
  await broadcast(bot, '🌪 **رویداد فصلی: طلای گنجینه!**\n\n✨ گنجینه‌ای باستانی کشف شد! تا ۱ ساعت آینده، غارت حمله‌های نظامی ۲ برابر می‌شه!');
}

// طوفان دریایی: ناوگان دریایی ۲۰٪ آسیب می‌بینه
async function eventSeaStorm(bot) {
  await pool.query(
    `UPDATE units SET quantity = GREATEST(0, FLOOR(quantity * 0.8))
     WHERE unit_key IN ('warship','cannon_ship','trade_ship')`
  );
  await broadcast(bot, '🌪 **رویداد فصلی: طوفان دریایی!**\n\n🌊 طوفان شدیدی دریاها رو درنوردید و ۲۰٪ از ناوگان‌های دریایی آسیب دیدن.');
}

// شورش مردمی: اگه رضایت زیر ۳۰٪ باشه، ۲۰٪ نیروهای زمینی فرار می‌کنن
async function eventUprising(bot) {
  const r = await pool.query('SELECT telegram_id FROM players WHERE approved = TRUE AND satisfaction < 30');
  if (r.rowCount === 0) return;
  const ids = r.rows.map((row) => row.telegram_id);
  await pool.query(
    `UPDATE units SET quantity = GREATEST(0, FLOOR(quantity * 0.8))
     WHERE unit_key IN ('light_infantry','heavy_infantry','archer','cavalry')
     AND player_id = ANY($1::bigint[])`,
    [ids]
  );
  await broadcast(bot, '🌪 **رویداد فصلی: شورش مردمی!**\n\n😡 در کشورهایی با رضایت مردمی زیر ۳۰٪، ۲۰٪ از نیروهای زمینی فرار کردن!');
}

const EVENTS = [eventFamine, eventTreasureGold, eventSeaStorm, eventUprising];

async function runRandomEvent(bot) {
  const fn = EVENTS[Math.floor(Math.random() * EVENTS.length)];
  await fn(bot);
}

function startScheduler(bot) {
  // هر ۶ ساعت (سر ساعت‌های ۰۰:۰۰ / ۰۶:۰۰ / ۱۲:۰۰ / ۱۸:۰۰) یک رویداد رندوم اجرا می‌شه
  cron.schedule('0 */6 * * *', () => {
    runRandomEvent(bot).catch((e) => console.error('event error:', e));
  });
}

module.exports = { startScheduler, runRandomEvent };
