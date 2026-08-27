const { Markup } = require('telegraf');

// ---------- کاتالوگ تجهیزات نظامی (با قدرت حمله و دفاع جدا) ----------
const UNIT_CATALOG = {
  // زمینی
  light_infantry: { name: '🥾 پیاده‌نظام', category: 'land', cost: 20, atk: 6,  def: 4 },
  archer:         { name: '🏹 کماندار',    category: 'land', cost: 35, atk: 10, def: 5 },
  cavalry:        { name: '🐎 اسب‌سوار',   category: 'land', cost: 60, atk: 18, def: 8 },

  // دریایی
  warship:        { name: '🚢 کشتی جنگی',         category: 'naval', cost: 150, atk: 42, def: 30 },
  trade_ship:     { name: '⚓️ کشتی تجاری',        category: 'naval', cost: 100, atk: 0,  def: 5 },
  cannon_ship:    { name: '💣 کشتی توپخانه‌ای',   category: 'naval', cost: 220, atk: 65, def: 25 },

  // ویژه
  siege_engine:   { name: '🎯 منجنیق', category: 'special', cost: 350, atk: 50, def: 15 },
  wall_breaker:   { name: '🪓 دژکوب',   category: 'special', cost: 400, atk: 58, def: 20 },

  // جاسوسی
  mercenary:      { name: '🗡 مزدور',  category: 'spy', cost: 60,  atk: 9,  def: 6 },
  spy:            { name: '🕵️ جاسوس', category: 'spy', cost: 80,  atk: 2,  def: 2 },
  assassin:       { name: '🔪 قاتل',   category: 'spy', cost: 150, atk: 14, def: 3 },
};

const CATEGORY_TITLES = {
  land: '🪖 زمینی',
  naval: '🚢 دریایی',
  special: '✨ ویژه',
  spy: '🕵️ جاسوسی',
};

// ---------- تجهیزات سودآور (اقتصادی) ----------
const BUILDING_CATALOG = {
  mine:   { name: '⛏ معدن',        cost: 300, dailyIncome: 40 },
  farm:   { name: '🌾 مزرعه غلات',  cost: 200, dailyGrain: 30 },
  market: { name: '🏬 بازار',       cost: 350, dailyIncome: 55 },
};

// ---------- تجهیزات رضایت مردم ----------
const AMENITY_CATALOG = {
  hospital:      { name: '🏥 بیمارستان',   cost: 250, satisfactionBoost: 6 },
  public_market: { name: '🏪 بازار عمومی', cost: 200, satisfactionBoost: 5 },
  shop:          { name: '🛍 مغازه',       cost: 150, satisfactionBoost: 4 },
};

// ---------- تجهیزات امنیت مرزها ----------
const BORDER_CATALOG = {
  trench:   { name: '🕳 گودال دفاعی',        cost: 250, securityBoost: 8 },
  garrison: { name: '🪖 استقرار نیروی مرزی', cost: 180, securityBoost: 6 },
};

const CATEGORY_LABELS = {
  '🪖 خرید نیروی زمینی': 'land',
  '🚢 خرید نیروی دریایی': 'naval',
  '✨ خرید تجهیزات ویژه': 'special',
  '🕵️ خرید تجهیزات جاسوسی': 'spy',
};

const BLACK_MARKET_UNIT_MARKUP = 1.4;
const BLACK_MARKET_GRAIN_PRICE = 4;
const BLACK_MARKET_GRAIN_SELL_RATE_MIN = 0.6;
const BLACK_MARKET_GRAIN_SELL_RATE_MAX = 1.4;

// ---------- دسته‌های رسانه (برای پست‌های همراه با عکس) ----------
const MEDIA_CATEGORIES = {
  campaign:      '⚡️ لشکرکشی',
  war_result:    '⚔️ نتیجه جنگ',
  province_fall: '🏰 سقوط استان',
  alliance:      '🤝 ساخت اتحاد',
  declaration:   '📜 بیانیه',
};

// ---------- کیبوردهای معمولی (Reply Keyboard) ----------

const MAIN_MENU = Markup.keyboard([
  ['💰 اقتصادی', '⚔️ نیروهای مسلح'],
  ['🌍 امور داخلی', '🤝 دیپلماسی'],
  ['⚡️ عملیات جنگی', '📊 داشبورد'],
]).resize();

const ECONOMY_MENU = Markup.keyboard([
  ['🏪 بازار سیاه', '🏗 ساخت تجهیزات سودآور'],
  ['⬅️ بازگشت'],
]).resize();

const MILITARY_MENU = Markup.keyboard([
  ['🪖 خرید نیروی زمینی', '🚢 خرید نیروی دریایی'],
  ['✨ خرید تجهیزات ویژه', '🕵️ خرید تجهیزات جاسوسی'],
  ['📦 لیست تجهیزات من'],
  ['⬅️ بازگشت'],
]).resize();

const DOMESTIC_MENU = Markup.keyboard([
  ['🛡 تقویت امنیت مرزها', '😊 افزایش رضایت مردم'],
  ['⬅️ بازگشت'],
]).resize();

const DIPLOMACY_MENU = Markup.keyboard([
  ['🤝 ساخت اتحاد', '📨 پیام‌رسان اتحاد'],
  ['📋 لیست اتحادها', '📜 صدور بیانیه'],
  ['⬅️ بازگشت'],
]).resize();

const WAR_MENU = Markup.keyboard([
  ['⚔️ حمله به کشور دیگر', '🕵️ عملیات جاسوسی'],
  ['📜 لاگ جنگ‌های من'],
  ['⬅️ بازگشت'],
]).resize();

const ADMIN_MENU = Markup.keyboard([
  ['🌍 تعیین کشور بازیکن', '✏️ ویرایش دارایی بازیکن'],
  ['📦 ویرایش تجهیزات بازیکن', '🗺 ویرایش نام استان'],
  ['💵 اعطای درآمد روزانه به همه', '🖼 مدیریت رسانه'],
  ['📈 تنظیم نرخ تورم/رشد غلات', '📊 لاگ جنگی'],
  ['📢 اعلان سراسری', '➕ افزودن ادمین همکار'],
  ['⬅️ بازگشت به منوی بازی'],
]).resize();

// ---------- کیبوردهای شیشه‌ای (Inline Keyboard) ----------

const EDITABLE_FIELDS = {
  treasury: 'خزانه',
  grain: 'غلات',
  military_power: 'قدرت نظامی',
  satisfaction: 'رضایت مردم',
  border_security: 'امنیت مرزها',
};

function adminFieldsInlineKeyboard() {
  const rows = Object.entries(EDITABLE_FIELDS).map(([key, label]) => [
    Markup.button.callback(label, `af|${key}`),
  ]);
  return Markup.inlineKeyboard(rows);
}

function unitsInlineKeyboard(category, prefix) {
  const entries = Object.entries(UNIT_CATALOG).filter(([, u]) => u.category === category);
  const rows = entries.map(([key, u]) => [
    Markup.button.callback(`${u.name} (${u.cost}💰)`, `${prefix}|${key}`),
  ]);
  return Markup.inlineKeyboard(rows);
}

function blackMarketUnitsInlineKeyboard(category) {
  const entries = Object.entries(UNIT_CATALOG).filter(([, u]) => u.category === category);
  const rows = entries.map(([key, u]) => {
    const price = Math.round(u.cost * BLACK_MARKET_UNIT_MARKUP);
    return [Markup.button.callback(`${u.name} (${price}💰)`, `bmu|${key}`)];
  });
  return Markup.inlineKeyboard(rows);
}

function blackMarketCategoriesInlineKeyboard() {
  const rows = Object.entries(CATEGORY_TITLES).map(([cat, title]) => [
    Markup.button.callback(title, `bmc|${cat}`),
  ]);
  return Markup.inlineKeyboard(rows);
}

function blackMarketInlineKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback('🌾 خرید غلات', 'bm|grain')],
    [Markup.button.callback('⚔️ خرید تجهیزات نظامی', 'bm|mil')],
    [Markup.button.callback('💰 فروش غلات', 'bm|sell')],
  ]);
}

function buildingsInlineKeyboard() {
  const rows = Object.entries(BUILDING_CATALOG).map(([key, b]) => [
    Markup.button.callback(`${b.name} (${b.cost}💰)`, `bld|${key}`),
  ]);
  return Markup.inlineKeyboard(rows);
}

function amenitiesInlineKeyboard() {
  const rows = Object.entries(AMENITY_CATALOG).map(([key, b]) => [
    Markup.button.callback(`${b.name} (${b.cost}💰, +${b.satisfactionBoost}٪)`, `am|${key}`),
  ]);
  return Markup.inlineKeyboard(rows);
}

function borderInlineKeyboard() {
  const rows = Object.entries(BORDER_CATALOG).map(([key, b]) => [
    Markup.button.callback(`${b.name} (${b.cost}💰, +${b.securityBoost}٪)`, `bs|${key}`),
  ]);
  return Markup.inlineKeyboard(rows);
}

// ---------- ادمین: ویرایش تجهیزات (حالا اول حالت افزودن/کاهش انتخاب می‌شه) ----------

function adminEquipModeKeyboard() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('➕ افزایش تجهیزات', 'aem2|add'),
      Markup.button.callback('➖ کاهش تجهیزات', 'aem2|rem'),
    ],
  ]);
}

function adminEquipCategoryKeyboard(mode) {
  return Markup.inlineKeyboard([
    [Markup.button.callback('⚔️ تجهیزات نظامی', `aec2|${mode}|mil`)],
    [Markup.button.callback('🏗 تجهیزات سودآور', `aec2|${mode}|bld`)],
  ]);
}

function adminEquipItemsKeyboard(mode, kind) {
  const catalog = kind === 'mil' ? UNIT_CATALOG : BUILDING_CATALOG;
  const rows = Object.entries(catalog).map(([key, item]) => [
    Markup.button.callback(item.name, `aei2|${mode}|${kind}|${key}`),
  ]);
  return Markup.inlineKeyboard(rows);
}

// ---------- ادمین: ویرایش نام استان ----------

function provincesInlineKeyboard(provinces) {
  const rows = provinces.map((p) => [Markup.button.callback(p.name, `apv|${p.id}`)]);
  return Markup.inlineKeyboard(rows);
}

// ---------- ادمین: مدیریت رسانه ----------

function mediaCategoriesInlineKeyboard() {
  const rows = Object.entries(MEDIA_CATEGORIES).map(([key, label]) => [
    Markup.button.callback(label, `med|${key}`),
  ]);
  return Markup.inlineKeyboard(rows);
}

function mediaActionsInlineKeyboard(key, hasImage) {
  const rows = [[Markup.button.callback('🖼 افزودن/تعویض عکس', `medset|${key}`)]];
  if (hasImage) rows.push([Markup.button.callback('🗑 حذف عکس', `meddel|${key}`)]);
  return Markup.inlineKeyboard(rows);
}

function declarationConfirmKeyboard() {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback('✅ تایید و ارسال', 'decl|yes'),
      Markup.button.callback('❌ انصراف', 'decl|no'),
    ],
  ]);
}

// ---------- حمله: انتخاب کشور هدف، دسته نیرو، واحد و تعداد ----------

function targetCountriesInlineKeyboard(players) {
  const rows = players.map((p) => [Markup.button.callback(`🏳️ ${p.country_name}`, `atkT|${p.telegram_id}`)]);
  return Markup.inlineKeyboard(rows);
}

function attackCategoryInlineKeyboard() {
  const rows = Object.entries(CATEGORY_TITLES).map(([cat, title]) => [
    Markup.button.callback(title, `atkC|${cat}`),
  ]);
  return Markup.inlineKeyboard(rows);
}

function attackUnitInlineKeyboard(category, ownedUnits) {
  const entries = Object.entries(UNIT_CATALOG).filter(([key, u]) => u.category === category && ownedUnits[key] > 0);
  const rows = entries.map(([key, u]) => [
    Markup.button.callback(`${u.name} (${ownedUnits[key]} موجود)`, `atkU|${key}`),
  ]);
  return Markup.inlineKeyboard(rows);
}

module.exports = {
  UNIT_CATALOG, BUILDING_CATALOG, AMENITY_CATALOG, BORDER_CATALOG,
  CATEGORY_LABELS, CATEGORY_TITLES, EDITABLE_FIELDS, MEDIA_CATEGORIES,
  BLACK_MARKET_UNIT_MARKUP, BLACK_MARKET_GRAIN_PRICE, BLACK_MARKET_GRAIN_SELL_RATE_MIN, BLACK_MARKET_GRAIN_SELL_RATE_MAX,
  MAIN_MENU, ECONOMY_MENU, MILITARY_MENU, DOMESTIC_MENU, DIPLOMACY_MENU, WAR_MENU, ADMIN_MENU,
  adminFieldsInlineKeyboard, unitsInlineKeyboard, blackMarketInlineKeyboard, blackMarketCategoriesInlineKeyboard,
  blackMarketUnitsInlineKeyboard,
  buildingsInlineKeyboard, amenitiesInlineKeyboard, borderInlineKeyboard,
  adminEquipModeKeyboard, adminEquipCategoryKeyboard, adminEquipItemsKeyboard,
  provincesInlineKeyboard,
  mediaCategoriesInlineKeyboard, mediaActionsInlineKeyboard,
  declarationConfirmKeyboard,
  targetCountriesInlineKeyboard, attackCategoryInlineKeyboard, attackUnitInlineKeyboard,
};
