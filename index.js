require('dotenv').config();
const { Telegraf, session } = require('telegraf');

const { initDb } = require('./db');
const repo = require('./repo');
const { startScheduler } = require('./scheduler');
const { ADMIN_MENU } = require('./data');

const registration = require('./handlersRegistration');
const admin = require('./handlersAdmin');
const economy = require('./handlersEconomy');
const military = require('./handlersMilitary');
const domestic = require('./handlersDomestic');
const diplomacy = require('./handlersDiplomacy');
const war = require('./handlersWar');

const BOT_TOKEN = process.env.BOT_TOKEN;
if (!BOT_TOKEN) throw new Error('BOT_TOKEN تنظیم نشده. متغیر محیطی BOT_TOKEN رو ست کن.');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL تنظیم نشده.');

const bot = new Telegraf(BOT_TOKEN);
bot.use(session({ defaultSession: () => ({ step: null }) }));

// ---------- قفل دسترسی تا تایید ادمین ----------
bot.use(async (ctx, next) => {
  // درخواست‌های دکمه‌ی شیشه‌ای (callback_query) رو هم باید همین‌جا چک کنیم
  const fromId = ctx.from && ctx.from.id;
  if (!fromId) return next();

  const isTextStart = ctx.message && ctx.message.text && ctx.message.text.startsWith('/start');
  if (isTextStart) return next();

  if (await repo.isAdmin(fromId)) return next();

  const player = await repo.getPlayer(fromId);
  if (!player || !player.approved) {
    // بی‌صدا نادیده می‌گیریم تا اسپم نشه؛ برای callback query هم باید جواب بدیم که لودینگ گیر نکنه
    if (ctx.callbackQuery) {
      try { await ctx.answerCbQuery(); } catch (e) { /* ignore */ }
    }
    return;
  }
  return next();
});

// ---------- دستورات ----------
bot.command('admin', async (ctx) => {
  if (!(await repo.isAdmin(ctx.from.id))) return ctx.reply('⛔️ این بخش فقط برای ادمین‌هاست.');
  await ctx.reply('🧑‍💼 پنل مدیریت:', ADMIN_MENU);
});

// ---------- ثبت دکمه‌ها، مراحل چندپیامی، و دکمه‌های شیشه‌ای هر بخش ----------
const buttons = {};
const steps = {};
const callbacks = {};

registration.register(bot); // start/dashboard/back مستقیم روی bot ثبت می‌شن
admin.register(buttons, steps, callbacks);
economy.register(buttons, steps, callbacks);
military.register(buttons, steps, callbacks);
domestic.register(buttons, steps, callbacks);
diplomacy.register(buttons, steps, callbacks);
war.register(buttons, steps, callbacks);

// ---------- دیسپچر مرکزی متن ----------
bot.on('text', async (ctx) => {
  const text = ctx.message.text.trim();

  if (buttons[text]) return buttons[text](ctx);

  if (text.startsWith('جاسوسی ')) return war.handleSpyReport(ctx);

  if (ctx.session.step && steps[ctx.session.step]) return steps[ctx.session.step](ctx);

  // پیام ناشناخته: بی‌صدا نادیده گرفته می‌شه تا اسپم پیام خطا نده
});

// ---------- آپلود عکس برای مدیریت رسانه (فقط وقتی ادمین در حال آپلوده) ----------
bot.on('photo', async (ctx) => {
  if (ctx.session.step === 'admin_media_upload' && (await repo.isAdmin(ctx.from.id))) {
    return admin.handleMediaPhoto(ctx);
  }
});

// ---------- دیسپچر مرکزی دکمه‌های شیشه‌ای ----------
bot.on('callback_query', async (ctx) => {
  const data = ctx.callbackQuery.data || '';
  const [prefix, ...parts] = data.split('|');
  if (callbacks[prefix]) {
    try {
      await callbacks[prefix](ctx, parts);
    } catch (e) {
      console.error('خطا در پردازش دکمه شیشه‌ای:', e);
      try { await ctx.answerCbQuery('❌ خطایی رخ داد'); } catch (e2) { /* ignore */ }
    }
  } else {
    try { await ctx.answerCbQuery(); } catch (e) { /* ignore */ }
  }
});

async function main() {
  await initDb();
  startScheduler(bot);
  await bot.telegram.deleteWebhook({ drop_pending_updates: true });
  await bot.launch();
  console.log('✅ ربات با موفقیت روشن شد.');
}

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));

main().catch((err) => {
  console.error('❌ خطا در راه‌اندازی ربات:', err);
  process.exit(1);
});
