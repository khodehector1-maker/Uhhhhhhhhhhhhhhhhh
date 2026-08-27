const repo = require('./repo');
const { DOMESTIC_MENU, AMENITY_CATALOG, BORDER_CATALOG, amenitiesInlineKeyboard, borderInlineKeyboard } = require('./data');

function register(buttons, steps, callbacks) {
  buttons['🌍 امور داخلی'] = async (ctx) => ctx.reply('🌍 بخش امور داخلی:', DOMESTIC_MENU);

  // ---------- امنیت مرزها ----------
  buttons['🛡 تقویت امنیت مرزها'] = async (ctx) => {
    await ctx.reply(
      '🛡 برای تقویت امنیت مرزها باید گودال بسازی یا نیرو در مرز مستقر کنی:',
      borderInlineKeyboard()
    );
  };

  callbacks['bs'] = async (ctx, parts) => {
    const key = parts[0];
    if (!BORDER_CATALOG[key]) return ctx.answerCbQuery('❌ نامعتبر');
    ctx.session.tempBorderKey = key;
    ctx.session.step = 'buy_border_amount';
    await ctx.answerCbQuery();
    await ctx.reply(`${BORDER_CATALOG[key].name} — هر واحد ${BORDER_CATALOG[key].cost}💰 و +${BORDER_CATALOG[key].securityBoost}٪ امنیت. چند واحد می‌سازی؟`);
  };

  steps['buy_border_amount'] = async (ctx) => {
    const text = ctx.message.text.trim();
    if (!/^\d+$/.test(text)) return ctx.reply('❌ فقط عدد بفرست.');
    const amount = parseInt(text, 10);
    if (amount <= 0) return ctx.reply('❌ عدد باید بزرگ‌تر از صفر باشه.');
    const key = ctx.session.tempBorderKey;
    const b = BORDER_CATALOG[key];
    ctx.session.step = null;
    if (!b) return ctx.reply('❌ خطایی رخ داد.', DOMESTIC_MENU);

    const totalCost = b.cost * amount;
    const player = await repo.getPlayer(ctx.from.id);
    if (player.treasury < totalCost) return ctx.reply(`❌ خزانه کافی نداری. هزینه: ${totalCost.toLocaleString('fa-IR')}💰`, DOMESTIC_MENU);

    const newSecurity = Math.min(100, player.border_security + b.securityBoost * amount);
    await repo.updatePlayerFields(ctx.from.id, { treasury: player.treasury - totalCost, border_security: newSecurity });
    await ctx.reply(`✅ ${amount} عدد ${b.name} ساخته شد. 🛡 امنیت مرزها به ${newSecurity}٪ رسید.`, DOMESTIC_MENU);
  };

  // ---------- رضایت مردم ----------
  buttons['😊 افزایش رضایت مردم'] = async (ctx) => {
    await ctx.reply(
      '😊 برای افزایش رضایت مردم باید امکانات رفاهی بسازی:',
      amenitiesInlineKeyboard()
    );
  };

  callbacks['am'] = async (ctx, parts) => {
    const key = parts[0];
    if (!AMENITY_CATALOG[key]) return ctx.answerCbQuery('❌ نامعتبر');
    ctx.session.tempAmenityKey = key;
    ctx.session.step = 'buy_amenity_amount';
    await ctx.answerCbQuery();
    await ctx.reply(`${AMENITY_CATALOG[key].name} — هر واحد ${AMENITY_CATALOG[key].cost}💰 و +${AMENITY_CATALOG[key].satisfactionBoost}٪ رضایت. چند واحد می‌سازی؟`);
  };

  steps['buy_amenity_amount'] = async (ctx) => {
    const text = ctx.message.text.trim();
    if (!/^\d+$/.test(text)) return ctx.reply('❌ فقط عدد بفرست.');
    const amount = parseInt(text, 10);
    if (amount <= 0) return ctx.reply('❌ عدد باید بزرگ‌تر از صفر باشه.');
    const key = ctx.session.tempAmenityKey;
    const b = AMENITY_CATALOG[key];
    ctx.session.step = null;
    if (!b) return ctx.reply('❌ خطایی رخ داد.', DOMESTIC_MENU);

    const totalCost = b.cost * amount;
    const player = await repo.getPlayer(ctx.from.id);
    if (player.treasury < totalCost) return ctx.reply(`❌ خزانه کافی نداری. هزینه: ${totalCost.toLocaleString('fa-IR')}💰`, DOMESTIC_MENU);

    const newSatisfaction = Math.min(100, player.satisfaction + b.satisfactionBoost * amount);
    await repo.updatePlayerFields(ctx.from.id, { treasury: player.treasury - totalCost, satisfaction: newSatisfaction });
    await ctx.reply(`✅ ${amount} عدد ${b.name} ساخته شد. 😊 رضایت مردم به ${newSatisfaction}٪ رسید.`, DOMESTIC_MENU);
  };
}

module.exports = { register };
