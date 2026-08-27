const repo = require('./repo');
const { DIPLOMACY_MENU, declarationConfirmKeyboard } = require('./data');

const CHANNEL_ID = process.env.CHANNEL_ID || null;

// mediaCategory اختیاریه: اگه ادمین برای اون دسته عکس تنظیم کرده باشه، پیام با عکس پست می‌شه
async function postToChannel(ctx, text, mediaCategory) {
  if (!CHANNEL_ID) return false;
  try {
    const fileId = mediaCategory ? await repo.getMediaFileId(mediaCategory) : null;
    if (fileId) {
      await ctx.telegram.sendPhoto(CHANNEL_ID, fileId, { caption: text, parse_mode: 'Markdown' });
    } else {
      await ctx.telegram.sendMessage(CHANNEL_ID, text, { parse_mode: 'Markdown' });
    }
    return true;
  } catch (e) {
    console.error('خطا در ارسال به کانال:', e.message);
    return false;
  }
}

function register(buttons, steps, callbacks) {
  buttons['🤝 دیپلماسی'] = async (ctx) => ctx.reply('🤝 بخش دیپلماسی:', DIPLOMACY_MENU);

  buttons['🤝 ساخت اتحاد'] = async (ctx) => {
    ctx.session.step = 'alliance_create_name';
    await ctx.reply('📝 اسم اتحاد رو بفرست:');
  };

  steps['alliance_create_name'] = async (ctx) => {
    const name = ctx.message.text.trim();
    ctx.session.step = null;
    if (await repo.allianceNameExists(name)) return ctx.reply('❌ این اسم قبلاً استفاده شده.', DIPLOMACY_MENU);

    await repo.createAlliance(name, ctx.from.id);
    const player = await repo.getPlayer(ctx.from.id);
    const countryName = player ? player.country_name : 'کشوری ناشناس';

    await ctx.reply(`✅ اتحاد «${name}» ساخته شد و تو رهبرشی!`, DIPLOMACY_MENU);

    const posted = await postToChannel(
      ctx,
      `🤝 **اتحادی نو شکل گرفت!**\n\n` +
      `کشور **${countryName}** پرچم اتحاد «**${name}**» را برافراشت و رسماً آن را بنیان نهاد. ` +
      `این اتحاد از این پس آماده‌ی پذیرش هم‌پیمانان تازه است. اگر می‌خواهید بخشی از این ائتلاف نوپا باشید، با رهبر آن تماس بگیرید و درخواست عضویت دهید.`,
      'alliance'
    );
    if (!posted && CHANNEL_ID) {
      await ctx.reply('⚠️ اتحاد ساخته شد، اما ارسال پیام به کانال ناموفق بود (شاید ربات ادمین کانال نیست).');
    }
  };

  buttons['📋 لیست اتحادها'] = async (ctx) => {
    const alliances = await repo.listAlliances();
    if (alliances.length === 0) return ctx.reply('📭 هنوز هیچ اتحادی ساخته نشده.', DIPLOMACY_MENU);
    const lines = ['📋 **اتحادهای فعال:**\n', ...alliances.map((a) => `🤝 ${a.name}`)];
    await ctx.reply(lines.join('\n'), { parse_mode: 'Markdown', ...DIPLOMACY_MENU });
  };

  buttons['📨 پیام‌رسان اتحاد'] = async (ctx) => {
    const membership = await repo.getMembership(ctx.from.id);
    if (!membership) return ctx.reply('❌ تو عضو هیچ اتحادی نیستی.', DIPLOMACY_MENU);
    ctx.session.tempAllianceId = membership.alliance_id;
    ctx.session.step = 'alliance_message';
    await ctx.reply('✉️ پیامت رو برای اعضای اتحاد بفرست:');
  };

  steps['alliance_message'] = async (ctx) => {
    const allianceId = ctx.session.tempAllianceId;
    ctx.session.step = null;
    const members = await repo.getAllianceMembers(allianceId);
    const alliance = await repo.getAllianceById(allianceId);
    const sender = await repo.getPlayer(ctx.from.id);
    const senderName = sender ? sender.country_name : 'ناشناس';

    let sent = 0;
    for (const m of members) {
      if (m.player_telegram_id === ctx.from.id) continue;
      try {
        await ctx.telegram.sendMessage(
          m.player_telegram_id,
          `📨 پیام اتحاد «${alliance.name}» از طرف ${senderName}:\n\n${ctx.message.text}`
        );
        sent++;
      } catch (e) { /* ignore */ }
    }
    await ctx.reply(`✅ پیام به ${sent} عضو اتحاد ارسال شد.`, DIPLOMACY_MENU);
  };

  // ---------- صدور بیانیه ----------
  buttons['📜 صدور بیانیه'] = async (ctx) => {
    ctx.session.step = 'declaration_text';
    await ctx.reply('📝 متن بیانیه‌ات رو بنویس:');
  };

  steps['declaration_text'] = async (ctx) => {
    ctx.session.tempDeclarationText = ctx.message.text;
    ctx.session.step = null;
    await ctx.reply(
      `📜 پیش‌نمایش بیانیه:\n\n${ctx.message.text}\n\nآیا برای ارسال به کانال تایید می‌کنی؟`,
      declarationConfirmKeyboard()
    );
  };

  callbacks['decl'] = async (ctx, parts) => {
    const decision = parts[0];
    await ctx.answerCbQuery();
    if (decision === 'no') {
      ctx.session.tempDeclarationText = null;
      return ctx.reply('❌ بیانیه لغو شد.', DIPLOMACY_MENU);
    }
    const text = ctx.session.tempDeclarationText;
    ctx.session.tempDeclarationText = null;
    if (!text) return ctx.reply('❌ متنی برای ارسال پیدا نشد.', DIPLOMACY_MENU);

    const player = await repo.getPlayer(ctx.from.id);
    const countryName = player ? player.country_name : 'کشوری ناشناس';

    const posted = await postToChannel(ctx, `📜 **بیانیه‌ی ${countryName}:**\n\n${text}`, 'declaration');
    if (posted) {
      await ctx.reply('✅ بیانیه به کانال ارسال شد.', DIPLOMACY_MENU);
    } else {
      await ctx.reply('⚠️ کانالی برای ارسال تنظیم نشده یا ربات دسترسی نداره. با ادمین تماس بگیر.', DIPLOMACY_MENU);
    }
  };
}

module.exports = { register, postToChannel };
