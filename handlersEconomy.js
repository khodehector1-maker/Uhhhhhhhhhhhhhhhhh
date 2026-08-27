const repo = require('./repo');
const {
  ECONOMY_MENU, BUILDING_CATALOG, UNIT_CATALOG,
  blackMarketInlineKeyboard, blackMarketCategoriesInlineKeyboard, blackMarketUnitsInlineKeyboard,
  buildingsInlineKeyboard,
  BLACK_MARKET_UNIT_MARKUP, BLACK_MARKET_GRAIN_PRICE, BLACK_MARKET_GRAIN_SELL_RATE_MIN, BLACK_MARKET_GRAIN_SELL_RATE_MAX,
} = require('./data');

function register(buttons, steps, callbacks) {
  buttons['💰 اقتصادی'] = async (ctx) => ctx.reply('💰 بخش اقتصادی:', ECONOMY_MENU);

  // ---------- بازار سیاه ----------
  buttons['🏪 بازار سیاه'] = async (ctx) => {
    await ctx.reply('🕶 به بازار سیاه خوش اومدی. چیکار می‌خوای بکنی؟', blackMarketInlineKeyboard());
  };

  callbacks['bm'] = async (ctx, parts) => {
    const action = parts[0];
    await ctx.answerCbQuery();
    if (action === 'grain') {
      ctx.session.step = 'bm_buy_grain_amount';
      await ctx.reply(`🌾 هر واحد غلات در بازار سیاه ${BLACK_MARKET_GRAIN_PRICE}💰 است. چند واحد می‌خوای بخری؟ (فقط عدد)`);
    } else if (action === 'mil') {
      await ctx.reply('کدوم دسته تجهیزات؟', blackMarketCategoriesInlineKeyboard());
    } else if (action === 'sell') {
      ctx.session.step = 'bm_sell_grain_amount';
      await ctx.reply('💰 چند واحد غلات می‌خوای بفروشی؟ (فقط عدد)');
    }
  };

  callbacks['bmc'] = async (ctx, parts) => {
    const category = parts[0];
    await ctx.answerCbQuery();
    await ctx.reply('کدوم تجهیزات؟', blackMarketUnitsInlineKeyboard(category));
  };

  callbacks['bmu'] = async (ctx, parts) => {
    const key = parts[0];
    if (!UNIT_CATALOG[key]) return ctx.answerCbQuery('❌ نامعتبر');
    ctx.session.tempBmUnitKey = key;
    ctx.session.step = 'bm_buy_unit_amount';
    await ctx.answerCbQuery();
    const price = Math.round(UNIT_CATALOG[key].cost * BLACK_MARKET_UNIT_MARKUP);
    await ctx.reply(`${UNIT_CATALOG[key].name} در بازار سیاه ${price}💰 است. چند تا می‌خوای بخری؟`);
  };

  steps['bm_buy_grain_amount'] = async (ctx) => {
    const text = ctx.message.text.trim();
    if (!/^\d+$/.test(text)) return ctx.reply('❌ فقط عدد بفرست.');
    const amount = parseInt(text, 10);
    if (amount <= 0) return ctx.reply('❌ عدد باید بزرگ‌تر از صفر باشه.');
    ctx.session.step = null;
    const player = await repo.getPlayer(ctx.from.id);
    const cost = amount * BLACK_MARKET_GRAIN_PRICE;
    if (player.treasury < cost) return ctx.reply(`❌ خزانه کافی نداری. هزینه: ${cost.toLocaleString('fa-IR')}💰`, ECONOMY_MENU);
    await repo.updatePlayerFields(ctx.from.id, { treasury: player.treasury - cost, grain: player.grain + amount });
    await ctx.reply(`✅ ${amount} واحد غلات با ${cost.toLocaleString('fa-IR')}💰 خریداری شد.`, ECONOMY_MENU);
  };

  steps['bm_buy_unit_amount'] = async (ctx) => {
    const text = ctx.message.text.trim();
    if (!/^\d+$/.test(text)) return ctx.reply('❌ فقط عدد بفرست.');
    const amount = parseInt(text, 10);
    if (amount <= 0) return ctx.reply('❌ عدد باید بزرگ‌تر از صفر باشه.');
    const key = ctx.session.tempBmUnitKey;
    const unit = UNIT_CATALOG[key];
    ctx.session.step = null;
    if (!unit) return ctx.reply('❌ خطایی رخ داد.', ECONOMY_MENU);

    const price = Math.round(unit.cost * BLACK_MARKET_UNIT_MARKUP);
    const totalCost = price * amount;
    const player = await repo.getPlayer(ctx.from.id);
    if (player.treasury < totalCost) return ctx.reply(`❌ خزانه کافی نداری. هزینه: ${totalCost.toLocaleString('fa-IR')}💰`, ECONOMY_MENU);

    await repo.addUnits(ctx.from.id, key, amount);
    const newPower = player.military_power + (unit.atk + unit.def) * amount;
    await repo.updatePlayerFields(ctx.from.id, { treasury: player.treasury - totalCost, military_power: newPower });
    await ctx.reply(
      `✅ ${amount} عدد ${unit.name} از بازار سیاه خریداری شد!\n💰 هزینه: ${totalCost.toLocaleString('fa-IR')}`,
      ECONOMY_MENU
    );
  };

  steps['bm_sell_grain_amount'] = async (ctx) => {
    const text = ctx.message.text.trim();
    if (!/^\d+$/.test(text)) return ctx.reply('❌ فقط عدد بفرست.');
    const amount = parseInt(text, 10);
    ctx.session.step = null;
    const player = await repo.getPlayer(ctx.from.id);
    if (amount <= 0 || amount > player.grain) return ctx.reply('❌ مقدار نامعتبره یا غلات کافی نداری.', ECONOMY_MENU);

    const rate = Math.round((BLACK_MARKET_GRAIN_SELL_RATE_MIN + Math.random() * (BLACK_MARKET_GRAIN_SELL_RATE_MAX - BLACK_MARKET_GRAIN_SELL_RATE_MIN)) * 100) / 100;
    const goldEarned = Math.round(amount * rate);
    await repo.updatePlayerFields(ctx.from.id, { grain: player.grain - amount, treasury: player.treasury + goldEarned });
    await ctx.reply(
      `🕶 در بازار سیاه ${amount} غلات رو با نرخ ${rate}x فروختی و ${goldEarned.toLocaleString('fa-IR')}💰 گرفتی.`,
      ECONOMY_MENU
    );
  };

  // ---------- تجهیزات سودآور ----------
  buttons['🏗 ساخت تجهیزات سودآور'] = async (ctx) => {
    await ctx.reply('🏗 کدوم بنا رو می‌خوای بسازی؟', buildingsInlineKeyboard());
  };

  callbacks['bld'] = async (ctx, parts) => {
    const key = parts[0];
    if (!BUILDING_CATALOG[key]) return ctx.answerCbQuery('❌ نامعتبر');
    ctx.session.tempBuildingKey = key;
    ctx.session.step = 'buy_building_amount';
    await ctx.answerCbQuery();
    await ctx.reply(`${BUILDING_CATALOG[key].name} — هر واحد ${BUILDING_CATALOG[key].cost}💰. چند واحد می‌خوای بسازی؟`);
  };

  steps['buy_building_amount'] = async (ctx) => {
    const text = ctx.message.text.trim();
    if (!/^\d+$/.test(text)) return ctx.reply('❌ فقط عدد بفرست.');
    const amount = parseInt(text, 10);
    if (amount <= 0) return ctx.reply('❌ عدد باید بزرگ‌تر از صفر باشه.');
    const key = ctx.session.tempBuildingKey;
    const b = BUILDING_CATALOG[key];
    ctx.session.step = null;
    if (!b) return ctx.reply('❌ خطایی رخ داد.', ECONOMY_MENU);

    const totalCost = b.cost * amount;
    const player = await repo.getPlayer(ctx.from.id);
    if (player.treasury < totalCost) return ctx.reply(`❌ خزانه کافی نداری. هزینه: ${totalCost.toLocaleString('fa-IR')}💰`, ECONOMY_MENU);

    await repo.updatePlayerFields(ctx.from.id, { treasury: player.treasury - totalCost });
    await repo.addBuilding(ctx.from.id, key, amount);
    const dailyEffect = b.dailyIncome ? `+${b.dailyIncome * amount}💰/روز` : `+${b.dailyGrain * amount}🌾/روز`;
    await ctx.reply(`✅ ${amount} عدد ${b.name} ساخته شد! (${dailyEffect})`, ECONOMY_MENU);
  };
}

module.exports = { register };
