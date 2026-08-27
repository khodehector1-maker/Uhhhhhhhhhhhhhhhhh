const repo = require('./repo');
const { MAIN_MENU, UNIT_CATALOG, CATEGORY_TITLES } = require('./data');

const WELCOME_TEXT =
  '🏰✨ **به دنیای امپراتوری‌ها خوش اومدی!** ✨🏰\n\n' +
  '🕊 سرزمینت در انتظار تایید...\n' +
  'لطفاً منتظر بمون تا یکی از ادمین‌ها کشورت رو ثبت و تایید کنه.\n' +
  'به محض تایید، بهت خبر می‌دیم! 👑';

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function sendDashboard(ctx, telegramId) {
  const player = await repo.getPlayer(telegramId);
  if (!player) return;

  const securityLabel = player.border_security >= 70 ? 'قوی 🟢' : (player.border_security >= 35 ? 'متوسط 🟡' : 'ضعیف 🔴');
  const units = await repo.getPlayerUnits(telegramId);

  const byCategory = {};
  for (const [key, qty] of Object.entries(units)) {
    if (qty <= 0) continue;
    const cat = UNIT_CATALOG[key].category;
    if (!byCategory[cat]) byCategory[cat] = [];
    byCategory[cat].push(`${UNIT_CATALOG[key].name}: ${qty}`);
  }

  function blockFor(cat) {
    const lines = byCategory[cat];
    if (!lines || lines.length === 0) return '<blockquote>ندارد</blockquote>';
    return `<blockquote>${escapeHtml(lines.join('\n'))}</blockquote>`;
  }

  const text =
    `🏳️ کشور: <b>${escapeHtml(player.country_name)}</b>\n` +
    `💰 خزانه: ${player.treasury.toLocaleString('fa-IR')}\n` +
    `🌾 غلات: ${player.grain.toLocaleString('fa-IR')}\n` +
    `😊 رضایت مردم: ${player.satisfaction}٪\n` +
    `🛡 امنیت مرزها: ${securityLabel}\n` +
    `😓 خستگی سربازان: ${player.soldier_fatigue}٪\n` +
    `🔥 روحیه: ${player.soldier_morale}٪\n` +
    `📦 تجهیزات نظامی:\n` +
    `🪖 زمینی:\n${blockFor('land')}\n` +
    `🚢 دریایی:\n${blockFor('naval')}\n` +
    `✨ ویژه:\n${blockFor('special')}\n` +
    `🕵️ جاسوسی:\n${blockFor('spy')}`;

  await ctx.reply(text, { parse_mode: 'HTML', ...MAIN_MENU });
}

function register(bot) {
  bot.start(async (ctx) => {
    const player = await repo.createPlayerIfMissing(ctx.from.id, ctx.from.username || null);
    if (player.approved) {
      await ctx.reply(`👑 خوش اومدی رهبر ${player.country_name}!`, MAIN_MENU);
      await sendDashboard(ctx, ctx.from.id);
    } else {
      await ctx.reply(WELCOME_TEXT, { parse_mode: 'Markdown' });
    }
  });

  bot.hears('📊 داشبورد', async (ctx) => {
    const player = await repo.getPlayer(ctx.from.id);
    if (!player || !player.approved) return ctx.reply('⏳ هنوز کشورت تایید نشده.');
    await sendDashboard(ctx, ctx.from.id);
  });

  bot.hears('⬅️ بازگشت', async (ctx) => {
    const player = await repo.getPlayer(ctx.from.id);
    if (!player || !player.approved) return ctx.reply('⏳ هنوز کشورت تایید نشده.');
    ctx.session.step = null;
    await ctx.reply('📋 منوی اصلی:', MAIN_MENU);
  });
}

module.exports = { register, sendDashboard, escapeHtml };
