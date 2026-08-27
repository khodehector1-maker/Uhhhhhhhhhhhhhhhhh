const repo = require('./repo');
const { MILITARY_MENU, UNIT_CATALOG, CATEGORY_LABELS, CATEGORY_TITLES, unitsInlineKeyboard } = require('./data');

function register(buttons, steps, callbacks) {
  buttons['⚔️ نیروهای مسلح'] = async (ctx) => ctx.reply('⚔️ بخش نیروهای مسلح:', MILITARY_MENU);

  for (const [label, category] of Object.entries(CATEGORY_LABELS)) {
    buttons[label] = async (ctx) => {
      await ctx.reply(`📋 ${CATEGORY_TITLES[category]} — واحد مورد نظرت رو انتخاب کن:`, unitsInlineKeyboard(category, 'bu'));
    };
  }

  callbacks['bu'] = async (ctx, parts) => {
    const key = parts[0];
    if (!UNIT_CATALOG[key]) return ctx.answerCbQuery('❌ نامعتبر');
    ctx.session.tempUnitKey = key;
    ctx.session.step = 'buy_units_amount';
    await ctx.answerCbQuery();
    await ctx.reply(`🔢 چند تا ${UNIT_CATALOG[key].name} می‌خوای بخری؟ (فقط عدد)`);
  };

  steps['buy_units_amount'] = async (ctx) => {
    const text = ctx.message.text.trim();
    if (!/^\d+$/.test(text)) return ctx.reply('❌ فقط عدد بفرست.');
    const amount = parseInt(text, 10);
    if (amount <= 0) return ctx.reply('❌ عدد باید بزرگ‌تر از صفر باشه.');

    const key = ctx.session.tempUnitKey;
    const unit = UNIT_CATALOG[key];
    if (!unit) {
      ctx.session.step = null;
      return ctx.reply('❌ خطایی رخ داد، دوباره از منو انتخاب کن.', MILITARY_MENU);
    }

    const totalCost = unit.cost * amount;
    const player = await repo.getPlayer(ctx.from.id);
    if (player.treasury < totalCost) {
      ctx.session.step = null;
      return ctx.reply(`❌ خزانه کافی نداری. هزینه کل: ${totalCost.toLocaleString('fa-IR')}💰`, MILITARY_MENU);
    }

    await repo.addUnits(ctx.from.id, key, amount);
    const newPower = player.military_power + (unit.atk + unit.def) * amount;
    await repo.updatePlayerFields(ctx.from.id, {
      treasury: player.treasury - totalCost,
      military_power: newPower,
    });
    ctx.session.step = null;

    await ctx.reply(
      `✅ ${amount} عدد ${unit.name} خریداری شد!\n💰 هزینه: ${totalCost.toLocaleString('fa-IR')} | 🏅 قدرت نظامی جدید: ${newPower.toLocaleString('fa-IR')}`,
      MILITARY_MENU
    );
  };

  buttons['📦 لیست تجهیزات من'] = async (ctx) => {
    const units = await repo.getPlayerUnits(ctx.from.id);
    const byCategory = {};
    for (const [key, qty] of Object.entries(units)) {
      const cat = UNIT_CATALOG[key].category;
      if (!byCategory[cat]) byCategory[cat] = [];
      byCategory[cat].push([UNIT_CATALOG[key].name, qty]);
    }
    const lines = ['📦 **تجهیزات نظامی من:**\n'];
    for (const [cat, title] of Object.entries(CATEGORY_TITLES)) {
      lines.push(`\n${title}:`);
      for (const [name, qty] of byCategory[cat] || []) lines.push(`  ${name}: ${qty}`);
    }
    await ctx.reply(lines.join('\n'), { parse_mode: 'Markdown', ...MILITARY_MENU });
  };
}

module.exports = { register };
