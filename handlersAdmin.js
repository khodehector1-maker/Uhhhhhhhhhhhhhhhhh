const repo = require('./repo');
const { UNIT_CATALOG, BUILDING_CATALOG, EDITABLE_FIELDS, MEDIA_CATEGORIES } = require('./data');
const {
  ADMIN_MENU, MAIN_MENU,
  adminFieldsInlineKeyboard,
  adminEquipModeKeyboard, adminEquipCategoryKeyboard, adminEquipItemsKeyboard,
  provincesInlineKeyboard,
  mediaCategoriesInlineKeyboard, mediaActionsInlineKeyboard,
} = require('./data');

function register(buttons, steps, callbacks) {
  buttons['⬅️ بازگشت به منوی بازی'] = async (ctx) => {
    ctx.session.step = null;
    await ctx.reply('📋 منوی اصلی:', MAIN_MENU);
  };

  // ---------- تعیین کشور بازیکن ----------
  buttons['🌍 تعیین کشور بازیکن'] = async (ctx) => {
    if (!(await repo.isAdmin(ctx.from.id))) return;
    ctx.session.step = 'admin_assign_country_id';
    await ctx.reply('🆔 آیدی عددی (تلگرام آیدی) بازیکن رو بفرست:');
  };

  steps['admin_assign_country_id'] = async (ctx) => {
    const text = ctx.message.text.trim();
    if (!/^-?\d+$/.test(text)) return ctx.reply('❌ آیدی نامعتبره، فقط عدد بفرست.');
    ctx.session.tempPlayerId = parseInt(text, 10);
    ctx.session.step = 'admin_assign_country_name';
    await ctx.reply('🏳️ اسم کشور رو بفرست:');
  };

  steps['admin_assign_country_name'] = async (ctx) => {
    const countryName = ctx.message.text.trim();
    const playerTid = ctx.session.tempPlayerId;
    ctx.session.step = null;

    await repo.createPlayerIfMissing(playerTid, null);
    const player = await repo.approvePlayerWithCountry(playerTid, countryName);
    if (!player) return ctx.reply('❌ بازیکنی با این آیدی پیدا نشد.');

    await ctx.reply(`✅ کشور «${countryName}» برای آیدی ${playerTid} ثبت شد.`, ADMIN_MENU);
    try {
      await ctx.telegram.sendMessage(
        playerTid,
        `🎉 تبریک! سرزمین تو تایید شد.\n🏳️ نام سرزمین: **${countryName}**`,
        { parse_mode: 'Markdown', ...MAIN_MENU }
      );
    } catch (e) { /* کاربر بلاک کرده باشه */ }
  };

  // ---------- ویرایش دارایی بازیکن (با دکمه شیشه‌ای) ----------
  buttons['✏️ ویرایش دارایی بازیکن'] = async (ctx) => {
    if (!(await repo.isAdmin(ctx.from.id))) return;
    ctx.session.step = 'admin_edit_asset_id';
    await ctx.reply('🆔 آیدی عددی بازیکن رو بفرست:');
  };

  steps['admin_edit_asset_id'] = async (ctx) => {
    const text = ctx.message.text.trim();
    if (!/^-?\d+$/.test(text)) return ctx.reply('❌ آیدی نامعتبره.');
    const tid = parseInt(text, 10);
    const player = await repo.getPlayer(tid);
    if (!player) {
      ctx.session.step = null;
      return ctx.reply('❌ بازیکنی با این آیدی پیدا نشد.');
    }
    ctx.session.tempPlayerId = tid;
    ctx.session.step = null;
    await ctx.reply(`🏳️ کشور: ${player.country_name}\nکدوم بخش رو ویرایش می‌کنی؟`, adminFieldsInlineKeyboard());
  };

  callbacks['af'] = async (ctx, parts) => {
    const field = parts[0];
    if (!EDITABLE_FIELDS[field]) return ctx.answerCbQuery('❌ فیلد نامعتبر');
    ctx.session.tempField = field;
    ctx.session.step = 'admin_edit_asset_value';
    await ctx.answerCbQuery();
    await ctx.reply(`🔢 مقدار جدید «${EDITABLE_FIELDS[field]}» رو بفرست (فقط عدد):`);
  };

  steps['admin_edit_asset_value'] = async (ctx) => {
    const text = ctx.message.text.trim();
    if (!/^-?\d+$/.test(text)) return ctx.reply('❌ فقط عدد بفرست.');
    const value = parseInt(text, 10);
    const tid = ctx.session.tempPlayerId;
    const field = ctx.session.tempField;
    const label = EDITABLE_FIELDS[field];
    ctx.session.step = null;

    await repo.updatePlayerFields(tid, { [field]: value });
    await ctx.reply(`✅ ${label} بازیکن ${tid} به ${value.toLocaleString('fa-IR')} تغییر کرد.`, ADMIN_MENU);
    try {
      await ctx.telegram.sendMessage(tid, `📢 ادمین «${label}» کشورت رو به ${value.toLocaleString('fa-IR')} تغییر داد.`);
    } catch (e) { /* ignore */ }
  };

  // ---------- ویرایش تجهیزات بازیکن (حالا اول حالت افزودن/کاهش انتخاب می‌شه) ----------
  buttons['📦 ویرایش تجهیزات بازیکن'] = async (ctx) => {
    if (!(await repo.isAdmin(ctx.from.id))) return;
    ctx.session.step = 'admin_equip_player_id';
    await ctx.reply('🆔 آیدی عددی بازیکن رو بفرست:');
  };

  steps['admin_equip_player_id'] = async (ctx) => {
    const text = ctx.message.text.trim();
    if (!/^-?\d+$/.test(text)) return ctx.reply('❌ آیدی نامعتبره.');
    const tid = parseInt(text, 10);
    const player = await repo.getPlayer(tid);
    if (!player) {
      ctx.session.step = null;
      return ctx.reply('❌ بازیکنی با این آیدی پیدا نشد.');
    }
    ctx.session.tempPlayerId = tid;
    ctx.session.step = null;
    await ctx.reply(`🏳️ کشور: ${player.country_name}\nمی‌خوای تجهیزات رو افزایش بدی یا کاهش؟`, adminEquipModeKeyboard());
  };

  callbacks['aem2'] = async (ctx, parts) => {
    const mode = parts[0]; // add | rem
    await ctx.answerCbQuery();
    await ctx.reply('کدوم دسته تجهیزات؟', adminEquipCategoryKeyboard(mode));
  };

  callbacks['aec2'] = async (ctx, parts) => {
    const [mode, kind] = parts;
    await ctx.answerCbQuery();
    await ctx.reply('کدوم مورد؟', adminEquipItemsKeyboard(mode, kind));
  };

  callbacks['aei2'] = async (ctx, parts) => {
    const [mode, kind, key] = parts;
    const catalog = kind === 'mil' ? UNIT_CATALOG : BUILDING_CATALOG;
    if (!catalog[key]) return ctx.answerCbQuery('❌ نامعتبر');
    ctx.session.tempEquipMode = mode;
    ctx.session.tempEquipKind = kind;
    ctx.session.tempEquipKey = key;
    ctx.session.step = 'admin_equip_amount';
    await ctx.answerCbQuery();
    await ctx.reply(`${catalog[key].name} — چه مقدار؟ (فقط عدد بفرست)`);
  };

  steps['admin_equip_amount'] = async (ctx) => {
    const text = ctx.message.text.trim();
    if (!/^\d+$/.test(text)) return ctx.reply('❌ فقط عدد بفرست.');
    let amount = parseInt(text, 10);
    const kind = ctx.session.tempEquipKind;
    const key = ctx.session.tempEquipKey;
    const mode = ctx.session.tempEquipMode;
    const tid = ctx.session.tempPlayerId;
    ctx.session.step = null;

    if (mode === 'rem') amount = -amount;
    const catalog = kind === 'mil' ? UNIT_CATALOG : BUILDING_CATALOG;
    const item = catalog[key];

    if (kind === 'mil') {
      await repo.addUnits(tid, key, amount);
    } else {
      await repo.addBuilding(tid, key, amount);
    }

    const verb = mode === 'add' ? 'اضافه شد' : 'کم شد';
    await ctx.reply(`✅ ${Math.abs(amount)} عدد ${item.name} برای آیدی ${tid} ${verb}.`, ADMIN_MENU);
    try {
      await ctx.telegram.sendMessage(tid, `📢 ادمین ${Math.abs(amount)} عدد ${item.name} به کشورت ${mode === 'add' ? 'اضافه کرد' : 'کم کرد'}.`);
    } catch (e) { /* ignore */ }
  };

  // ---------- ویرایش نام استان ----------
  buttons['🗺 ویرایش نام استان'] = async (ctx) => {
    if (!(await repo.isAdmin(ctx.from.id))) return;
    ctx.session.step = 'admin_province_player_id';
    await ctx.reply('🆔 آیدی عددی بازیکن رو بفرست:');
  };

  steps['admin_province_player_id'] = async (ctx) => {
    const text = ctx.message.text.trim();
    if (!/^-?\d+$/.test(text)) return ctx.reply('❌ آیدی نامعتبره.');
    const tid = parseInt(text, 10);
    const player = await repo.getPlayer(tid);
    if (!player) {
      ctx.session.step = null;
      return ctx.reply('❌ بازیکنی با این آیدی پیدا نشد.');
    }
    const provinces = await repo.getProvinces(tid);
    ctx.session.step = null;
    if (provinces.length === 0) return ctx.reply('❌ این بازیکن هیچ استانی نداره.', ADMIN_MENU);
    await ctx.reply(`🏳️ کشور: ${player.country_name}\nکدوم استان رو تغییر نام می‌دی؟`, provincesInlineKeyboard(provinces));
  };

  callbacks['apv'] = async (ctx, parts) => {
    const provinceId = parseInt(parts[0], 10);
    const province = await repo.getProvinceById(provinceId);
    if (!province) return ctx.answerCbQuery('❌ استان پیدا نشد');
    ctx.session.tempProvinceId = provinceId;
    ctx.session.step = 'admin_province_new_name';
    await ctx.answerCbQuery();
    await ctx.reply(`نام فعلی: ${province.name}\n📝 نام جدید رو بفرست:`);
  };

  steps['admin_province_new_name'] = async (ctx) => {
    const newName = ctx.message.text.trim();
    const provinceId = ctx.session.tempProvinceId;
    ctx.session.step = null;
    await repo.renameProvince(provinceId, newName);
    await ctx.reply(`✅ نام استان به «${newName}» تغییر کرد.`, ADMIN_MENU);
  };

  // ---------- مدیریت رسانه (عکس رویدادها) ----------
  buttons['🖼 مدیریت رسانه'] = async (ctx) => {
    if (!(await repo.isAdmin(ctx.from.id))) return;
    await ctx.reply('🖼 برای کدوم دسته می‌خوای عکس تنظیم کنی؟', mediaCategoriesInlineKeyboard());
  };

  callbacks['med'] = async (ctx, parts) => {
    const category = parts[0];
    if (!MEDIA_CATEGORIES[category]) return ctx.answerCbQuery('❌ نامعتبر');
    const fileId = await repo.getMediaFileId(category);
    await ctx.answerCbQuery();
    await ctx.reply(
      `${MEDIA_CATEGORIES[category]} — وضعیت فعلی: ${fileId ? '🖼 عکس تنظیم شده' : '➖ عکسی تنظیم نشده'}`,
      mediaActionsInlineKeyboard(category, !!fileId)
    );
  };

  callbacks['medset'] = async (ctx, parts) => {
    const category = parts[0];
    ctx.session.tempMediaCategory = category;
    ctx.session.step = 'admin_media_upload';
    await ctx.answerCbQuery();
    await ctx.reply(`🖼 حالا عکس مورد نظر برای «${MEDIA_CATEGORIES[category]}» رو بفرست:`);
  };

  callbacks['meddel'] = async (ctx, parts) => {
    const category = parts[0];
    await repo.deleteMediaFileId(category);
    await ctx.answerCbQuery('✅ حذف شد');
    await ctx.reply(`🗑 عکس «${MEDIA_CATEGORIES[category]}» حذف شد.`, ADMIN_MENU);
  };

  // ---------- اعطای درآمد روزانه به همه ----------
  buttons['💵 اعطای درآمد روزانه به همه'] = async (ctx) => {
    if (!(await repo.isAdmin(ctx.from.id))) return;
    const count = await repo.grantDailyIncomeToAll();
    await ctx.reply(`✅ درآمد روزانه به ${count} بازیکن اعطا شد.`, ADMIN_MENU);
    const players = await repo.getAllApprovedPlayers();
    for (const p of players) {
      try {
        await ctx.telegram.sendMessage(p.telegram_id, '💵 درآمد روزانه توسط ادمین به خزانه و انبار غلات کشورت اضافه شد.');
      } catch (e) { /* ignore */ }
    }
  };

  // ---------- افزودن ادمین همکار ----------
  buttons['➕ افزودن ادمین همکار'] = async (ctx) => {
    if (!repo.isMainAdmin(ctx.from.id)) return ctx.reply('⛔️ فقط ادمین اصلی می‌تونه ادمین همکار اضافه کنه.');
    ctx.session.step = 'admin_add_coadmin_id';
    await ctx.reply('🆔 آیدی عددی کاربری که می‌خوای ادمین همکار بشه رو بفرست:');
  };

  steps['admin_add_coadmin_id'] = async (ctx) => {
    const text = ctx.message.text.trim();
    if (!/^-?\d+$/.test(text)) return ctx.reply('❌ آیدی نامعتبره.');
    const tid = parseInt(text, 10);
    ctx.session.step = null;
    const ok = await repo.addCoAdmin(tid, ctx.from.id);
    await ctx.reply(ok ? `✅ آیدی ${tid} به عنوان ادمین همکار اضافه شد.` : 'ℹ️ این کاربر از قبل ادمین بوده.', ADMIN_MENU);
  };

  // ---------- نرخ تورم / رشد غلات ----------
  buttons['📈 تنظیم نرخ تورم/رشد غلات'] = async (ctx) => {
    if (!(await repo.isAdmin(ctx.from.id))) return;
    const inflation = await repo.getSetting('inflation_rate', '0');
    const grainGrowth = await repo.getSetting('grain_growth_rate', '0');
    ctx.session.step = 'admin_set_inflation';
    await ctx.reply(
      `نرخ تورم فعلی: ${inflation}٪\nنرخ رشد غلات فعلی: ${grainGrowth}٪\n\n🔢 نرخ تورم جدید رو به درصد بفرست (مثلاً 20 یا -10):`
    );
  };

  steps['admin_set_inflation'] = async (ctx) => {
    const text = ctx.message.text.trim();
    if (!/^-?\d+$/.test(text)) return ctx.reply('❌ فقط عدد بفرست.');
    ctx.session.tempInflation = text;
    ctx.session.step = 'admin_set_grain_growth';
    await ctx.reply('🌾 نرخ رشد غلات جدید رو به درصد بفرست:');
  };

  steps['admin_set_grain_growth'] = async (ctx) => {
    const text = ctx.message.text.trim();
    if (!/^-?\d+$/.test(text)) return ctx.reply('❌ فقط عدد بفرست.');
    const inflation = ctx.session.tempInflation;
    ctx.session.step = null;
    await repo.setSetting('inflation_rate', inflation);
    await repo.setSetting('grain_growth_rate', text);
    await ctx.reply(`✅ نرخ تورم: ${inflation}٪ | نرخ رشد غلات: ${text}٪ برای کل سرور ثبت شد.`, ADMIN_MENU);
  };

  // ---------- لاگ جنگی ----------
  buttons['📊 لاگ جنگی'] = async (ctx) => {
    if (!(await repo.isAdmin(ctx.from.id))) return;
    const logs = await repo.getRecentWarLogs(20);
    if (logs.length === 0) return ctx.reply('📭 هنوز هیچ جنگی ثبت نشده.');
    const lines = ['📊 **آخرین جنگ‌ها:**\n'];
    for (const log of logs) {
      lines.push(
        `⚔️ ${log.attacker_country} ← ${log.defender_country} | ` +
        `برنده: ${log.winner === 'attacker' ? 'مهاجم' : 'مدافع'} | ` +
        `غارت: 💰${log.gold_looted} 🌾${log.grain_looted} | ` +
        `تلفات: مهاجم ${log.attacker_losses} / مدافع ${log.defender_losses}`
      );
    }
    await ctx.reply(lines.join('\n'), { parse_mode: 'Markdown', ...ADMIN_MENU });
  };

  // ---------- اعلان سراسری ----------
  buttons['📢 اعلان سراسری'] = async (ctx) => {
    if (!(await repo.isAdmin(ctx.from.id))) return;
    ctx.session.step = 'admin_broadcast';
    await ctx.reply('📝 متن اعلان رو بفرست (مارک‌داون پشتیبانی می‌شه):');
  };

  steps['admin_broadcast'] = async (ctx) => {
    const text = ctx.message.text;
    ctx.session.step = null;
    const players = await repo.getAllApprovedPlayers();
    let sent = 0;
    for (const p of players) {
      try {
        await ctx.telegram.sendMessage(p.telegram_id, `📢 **اعلان سراسری**\n\n${text}`, { parse_mode: 'Markdown' });
        sent++;
      } catch (e) { /* ignore */ }
    }
    await ctx.reply(`✅ اعلان به ${sent} بازیکن ارسال شد.`, ADMIN_MENU);
  };
}

// ---------- آپلود عکس رسانه (فراخوانی از index.js روی رویداد photo) ----------
async function handleMediaPhoto(ctx) {
  const category = ctx.session.tempMediaCategory;
  ctx.session.step = null;
  ctx.session.tempMediaCategory = null;
  if (!category) return;

  const photos = ctx.message.photo;
  const fileId = photos[photos.length - 1].file_id; // بزرگ‌ترین سایز
  await repo.setMediaFileId(category, fileId);
  await ctx.reply(`✅ عکس برای «${MEDIA_CATEGORIES[category]}» ذخیره شد.`, ADMIN_MENU);
}

module.exports = { register, handleMediaPhoto };
