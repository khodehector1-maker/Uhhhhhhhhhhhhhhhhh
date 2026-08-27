const repo = require('./repo');
const { resolveBattle } = require('./warEngine');
const {
  WAR_MENU, UNIT_CATALOG, CATEGORY_TITLES,
  targetCountriesInlineKeyboard, attackCategoryInlineKeyboard, attackUnitInlineKeyboard,
} = require('./data');
const { postToChannel } = require('./handlersDiplomacy');

const DEPLOYMENT_DELAY_MS = 60 * 1000; // ۱ دقیقه بین لشکرکشی و نتیجه‌ی نبرد

function register(buttons, steps, callbacks) {
  buttons['⚡️ عملیات جنگی'] = async (ctx) => ctx.reply('⚡️ بخش عملیات جنگی:', WAR_MENU);

  // ---------- شروع حمله: انتخاب کشور هدف ----------
  buttons['⚔️ حمله به کشور دیگر'] = async (ctx) => {
    const targets = await repo.getApprovedPlayersExcept(ctx.from.id);
    if (targets.length === 0) return ctx.reply('❌ هیچ کشور دیگه‌ای برای حمله وجود نداره.', WAR_MENU);
    await ctx.reply('🗺 به کدوم کشور حمله می‌کنی؟', targetCountriesInlineKeyboard(targets));
  };

  callbacks['atkT'] = async (ctx, parts) => {
    const targetTid = parseInt(parts[0], 10);
    if (targetTid === ctx.from.id) return ctx.answerCbQuery('❌ نمی‌تونی به خودت حمله کنی!', { show_alert: true });

    if (await repo.isInCeasefire(ctx.from.id, targetTid)) {
      return ctx.answerCbQuery('🕊 در حالت آتش‌بس با این کشور هستی.', { show_alert: true });
    }

    ctx.session.attackTargetId = targetTid;
    await ctx.answerCbQuery();
    await ctx.reply('⚔️ با کدوم نوع نیرو حمله می‌کنی؟', attackCategoryInlineKeyboard());
  };

  callbacks['atkC'] = async (ctx, parts) => {
    const category = parts[0];
    const units = await repo.getPlayerUnits(ctx.from.id);
    const hasAny = Object.entries(UNIT_CATALOG).some(([key, u]) => u.category === category && units[key] > 0);
    if (!hasAny) return ctx.answerCbQuery('❌ تجهیزاتی از این دسته نداری.', { show_alert: true });

    await ctx.answerCbQuery();
    await ctx.reply(`${CATEGORY_TITLES[category]} — کدوم واحد رو اعزام می‌کنی؟`, attackUnitInlineKeyboard(category, units));
  };

  callbacks['atkU'] = async (ctx, parts) => {
    const unitKey = parts[0];
    if (!UNIT_CATALOG[unitKey]) return ctx.answerCbQuery('❌ نامعتبر');
    ctx.session.attackUnitKey = unitKey;
    ctx.session.step = 'attack_amount';
    await ctx.answerCbQuery();
    await ctx.reply(`🔢 چند تا ${UNIT_CATALOG[unitKey].name} اعزام می‌کنی؟ (فقط عدد)`);
  };

  steps['attack_amount'] = async (ctx) => {
    const text = ctx.message.text.trim();
    if (!/^\d+$/.test(text)) return ctx.reply('❌ فقط عدد بفرست.');
    const amount = parseInt(text, 10);
    ctx.session.step = null;

    const targetTid = ctx.session.attackTargetId;
    const unitKey = ctx.session.attackUnitKey;
    const attackerTid = ctx.from.id;

    if (!targetTid || !unitKey) return ctx.reply('❌ خطایی رخ داد، دوباره از منو شروع کن.', WAR_MENU);
    if (amount <= 0) return ctx.reply('❌ عدد باید بزرگ‌تر از صفر باشه.');

    const attackerUnits = await repo.getPlayerUnits(attackerTid);
    if (amount > attackerUnits[unitKey]) {
      return ctx.reply(`❌ به این تعداد ${UNIT_CATALOG[unitKey].name} نداری (موجودی: ${attackerUnits[unitKey]}).`, WAR_MENU);
    }

    const attacker = await repo.getPlayer(attackerTid);
    const defender = await repo.getPlayer(targetTid);
    if (!defender || !defender.approved) return ctx.reply('❌ این کشور دیگه در دسترس نیست.', WAR_MENU);

    if (await repo.isInCeasefire(attackerTid, targetTid)) {
      return ctx.reply('🕊 در حالت آتش‌بس با این کشور هستی، فعلاً نمی‌تونی دوباره حمله کنی.', WAR_MENU);
    }

    await ctx.reply(
      `🚩 لشکرکشی آغاز شد! ${amount} ${UNIT_CATALOG[unitKey].name} به سمت مرزهای ${defender.country_name} حرکت کردن.\n⏳ نتیجه ظرف ۱ دقیقه اعلام می‌شه.`,
      WAR_MENU
    );

    await postToChannel(
      ctx,
      `⚡️ **لشکرکشی!**\n\n` +
      `فرمانروای **${attacker.country_name}** دستور بسیج داد و لشکری متشکل از ${amount} ${UNIT_CATALOG[unitKey].name} را به سمت مرزهای **${defender.country_name}** روانه کرد. ` +
      `طبل‌های جنگ به صدا درآمده‌اند و اهالی هر دو سرزمین با نگرانی چشم‌به‌راه نتیجه‌ی این رویارویی هستند. تا لحظاتی دیگر مشخص می‌شود کدام سپاه پیروز میدان خواهد شد.`,
      'campaign'
    );

    setTimeout(() => {
      resolveAndAnnounce(ctx, attackerTid, targetTid, unitKey, amount).catch((e) => {
        console.error('خطا در محاسبه‌ی نتیجه‌ی جنگ:', e);
      });
    }, DEPLOYMENT_DELAY_MS);
  };

  buttons['🕵️ عملیات جاسوسی'] = async (ctx) => {
    const units = await repo.getPlayerUnits(ctx.from.id);
    const spyCount = (units.spy || 0) + (units.mercenary || 0) + (units.assassin || 0);
    if (spyCount <= 0) return ctx.reply('❌ هیچ نیروی جاسوسی نداری. اول از بخش نیروهای مسلح جاسوس بخر.', WAR_MENU);
    await ctx.reply(
      `🕵️ با ${spyCount} نیروی جاسوسی می‌تونی دشمن رو زیر نظر بگیری.\n` +
      'برای گزارش دقیق از یه کشور، آیدیش رو با فرمت زیر بفرست:\n`جاسوسی <آیدی>`',
      { parse_mode: 'Markdown', ...WAR_MENU }
    );
  };

  buttons['📜 لاگ جنگ‌های من'] = async (ctx) => {
    const player = await repo.getPlayer(ctx.from.id);
    if (!player) return;
    const logs = await repo.getRecentWarLogs(50);
    const myLogs = logs.filter((l) => l.attacker_id === ctx.from.id || l.defender_id === ctx.from.id).slice(0, 10);
    if (myLogs.length === 0) return ctx.reply('📭 هنوز درگیر هیچ جنگی نشدی.', WAR_MENU);
    const lines = ['📜 **آخرین جنگ‌های تو:**\n'];
    for (const log of myLogs) {
      const role = log.attacker_id === ctx.from.id ? 'مهاجم' : 'مدافع';
      const won = (role === 'مهاجم' && log.winner === 'attacker') || (role === 'مدافع' && log.winner === 'defender');
      lines.push(`${log.attacker_country} ⚔️ ${log.defender_country} — نقش تو: ${role} — ${won ? 'برد ✅' : 'باخت ❌'}`);
    }
    await ctx.reply(lines.join('\n'), { parse_mode: 'Markdown', ...WAR_MENU });
  };
}

// ---------- محاسبه و اعلام نتیجه‌ی نبرد (بعد از ۱ دقیقه تاخیر) ----------
async function resolveAndAnnounce(ctx, attackerTid, targetTid, unitKey, committedQty) {
  const attacker = await repo.getPlayer(attackerTid);
  const defender = await repo.getPlayer(targetTid);
  if (!attacker || !defender) return;

  const committedUnits = { [unitKey]: committedQty };
  const defenderUnits = await repo.getPlayerUnits(targetTid);

  const result = resolveBattle(committedUnits, attacker.soldier_fatigue, attacker.soldier_morale, defenderUnits, defender.border_security);

  const lootUntil = await repo.getSetting('loot_bonus_until', '');
  let lootPct = result.lootPct;
  if (lootUntil && new Date(lootUntil) > new Date()) {
    lootPct = Math.min(0.95, lootPct * 2);
  }

  await repo.reduceCommittedUnitByPct(attackerTid, unitKey, committedQty, result.attackerLossPct);
  await repo.reduceUnitsByPct(targetTid, result.defenderLossPct);

  const attackerLossCount = Math.round(committedQty * result.attackerLossPct);
  const defenderTotalUnits = Object.values(defenderUnits).reduce((a, b) => a + b, 0);
  const defenderLossCount = Math.round(defenderTotalUnits * result.defenderLossPct);

  let goldLooted = 0, grainLooted = 0, capturedCity = null, winnerLabel;
  const newDefenderSatisfaction = Math.max(0, defender.satisfaction - result.civilianCasualties);

  if (result.attackerWins) {
    goldLooted = Math.round(defender.treasury * lootPct);
    grainLooted = Math.round(defender.grain * lootPct);
    await repo.updatePlayerFields(attackerTid, {
      treasury: attacker.treasury + goldLooted,
      grain: attacker.grain + grainLooted,
      soldier_fatigue: Math.min(100, attacker.soldier_fatigue + 15),
    });
    await repo.updatePlayerFields(targetTid, {
      treasury: Math.max(0, defender.treasury - goldLooted),
      grain: Math.max(0, defender.grain - grainLooted),
      satisfaction: newDefenderSatisfaction,
    });
    capturedCity = await repo.transferRandomProvince(targetTid, attackerTid);
    winnerLabel = 'attacker';
  } else {
    winnerLabel = 'defender';
    await repo.updatePlayerFields(attackerTid, { soldier_fatigue: Math.min(100, attacker.soldier_fatigue + 20) });
    await repo.updatePlayerFields(targetTid, { satisfaction: newDefenderSatisfaction });
  }

  await repo.setCeasefire(attackerTid, targetTid);

  await repo.logWar({
    attackerId: attackerTid,
    defenderId: targetTid,
    attackerCountry: attacker.country_name,
    defenderCountry: defender.country_name,
    winner: winnerLabel,
    goldLooted,
    grainLooted,
    attackerLosses: attackerLossCount,
    defenderLosses: defenderLossCount,
    provinceCaptured: capturedCity,
  });

  let resultText;
  if (result.attackerWins) {
    resultText =
      `⚔️ **نتیجه‌ی نبرد ${attacker.country_name} × ${defender.country_name}**\n\n` +
      `نیروهای اعزامی **${attacker.country_name}** با غلبه بر خطوط دفاعی حریف، این نبرد را به سود خود تمام کردند. ` +
      `در این درگیری ${attackerLossCount.toLocaleString('fa-IR')} سرباز از سپاه مهاجم و ${defenderLossCount.toLocaleString('fa-IR')} سرباز از ارتش مدافع جان باختند. ` +
      `آشوب ناشی از جنگ باعث افت ${result.civilianCasualties}٪ در رضایت مردم ${defender.country_name} شد. ` +
      `غنایمی شامل ${goldLooted.toLocaleString('fa-IR')} سکه طلا و ${grainLooted.toLocaleString('fa-IR')} واحد غلات به خزانه‌ی فاتحان افزوده شد.`;
  } else {
    resultText =
      `⚔️ **نتیجه‌ی نبرد ${attacker.country_name} × ${defender.country_name}**\n\n` +
      `مدافعان **${defender.country_name}** با بهره‌گیری از استحکامات مرزی، تهاجم دشمن را با موفقیت دفع کردند. ` +
      `در این نبرد ${attackerLossCount.toLocaleString('fa-IR')} سرباز از ارتش مهاجم و ${defenderLossCount.toLocaleString('fa-IR')} سرباز از سپاه مدافع کشته شدند. ` +
      `درگیری‌های مرزی افت جزئی ${result.civilianCasualties}٪ در رضایت مردم ${defender.country_name} به همراه داشت. ` +
      `سپاه ${attacker.country_name} خسته و دست‌خالی به مرزهای خود بازگشت.`;
  }

  try { await ctx.telegram.sendMessage(attackerTid, resultText, { parse_mode: 'Markdown' }); } catch (e) { /* ignore */ }
  try { await ctx.telegram.sendMessage(targetTid, resultText, { parse_mode: 'Markdown' }); } catch (e) { /* ignore */ }
  await postToChannel(ctx, resultText, 'war_result');

  if (capturedCity) {
    const provinceText =
      `🏰 **سقوط یک استان**\n\n` +
      `در پی این پیروزی، استان «**${capturedCity}**» که پیش‌تر بخشی از قلمرو **${defender.country_name}** بود، سقوط کرد و اکنون تحت کنترل **${attacker.country_name}** قرار دارد. ` +
      `ساکنان این استان از این پس زیر پرچم تازه‌ای زندگی خواهند کرد و روند اداره‌ی جدید به‌زودی آغاز می‌شود. ` +
      `این تصرف مرزهای ${attacker.country_name} را گسترده‌تر کرده و بر قدرت منطقه‌ای آن افزوده است.`;

    try { await ctx.telegram.sendMessage(attackerTid, provinceText, { parse_mode: 'Markdown' }); } catch (e) { /* ignore */ }
    try { await ctx.telegram.sendMessage(targetTid, provinceText, { parse_mode: 'Markdown' }); } catch (e) { /* ignore */ }
    await postToChannel(ctx, provinceText, 'province_fall');
  }
}

// دستور آزاد «جاسوسی <آیدی>» چون با فرمت button دقیق مطابقت نداره جدا هندل می‌شه
async function handleSpyReport(ctx) {
  const parts = ctx.message.text.trim().split(/\s+/);
  if (parts.length !== 2 || !/^\d+$/.test(parts[1])) return ctx.reply('❌ فرمت درست: جاسوسی <آیدی عددی>');
  const target = await repo.getPlayer(parseInt(parts[1], 10));
  if (!target || !target.approved) return ctx.reply('❌ کشوری با این آیدی پیدا نشد.');
  const targetUnits = await repo.getPlayerUnits(target.telegram_id);
  const totalUnits = Object.values(targetUnits).reduce((a, b) => a + b, 0);
  await ctx.reply(
    `🕵️ **گزارش جاسوسی از ${target.country_name}:**\n\n` +
    `🏅 قدرت نظامی تقریبی: ${target.military_power.toLocaleString('fa-IR')}\n` +
    `🛡 امنیت مرزها: ${target.border_security}٪\n` +
    `📦 تعداد کل تجهیزات: ${totalUnits}\n`,
    { parse_mode: 'Markdown', ...WAR_MENU }
  );
}

module.exports = { register, handleSpyReport };
