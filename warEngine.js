const { UNIT_CATALOG } = require('./data');

const SECURITY_MULTIPLIER_MIN = 1.0;
const SECURITY_MULTIPLIER_MAX = 1.8;

const CITY_PARTS_1 = ['نور', 'زر', 'کوه', 'دریا', 'سنگ', 'باد', 'ستاره', 'سایه', 'آتش', 'برف', 'شب', 'خورشید'];
const CITY_PARTS_2 = ['آباد', 'شهر', 'دژ', 'کنده', 'استان', 'سرا', 'قلعه', 'دیار'];

function generateCityName() {
  const p1 = CITY_PARTS_1[Math.floor(Math.random() * CITY_PARTS_1.length)];
  const p2 = CITY_PARTS_2[Math.floor(Math.random() * CITY_PARTS_2.length)];
  return p1 + p2;
}

// قدرت حمله‌ی فقط نیروهای اعزامی (نه کل ارتش)
function computeAttackPower(committedUnits) {
  let total = 0;
  for (const [key, qty] of Object.entries(committedUnits)) {
    total += (UNIT_CATALOG[key]?.atk || 0) * qty;
  }
  return total;
}

// قدرت دفاعی کل ارتش مدافع
function computeDefensePower(defenderUnits) {
  let total = 0;
  for (const [key, qty] of Object.entries(defenderUnits)) {
    total += (UNIT_CATALOG[key]?.def || 0) * qty;
  }
  return total;
}

function securityMultiplier(borderSecurity) {
  const ratio = Math.max(0, Math.min(100, borderSecurity)) / 100;
  return SECURITY_MULTIPLIER_MIN + ratio * (SECURITY_MULTIPLIER_MAX - SECURITY_MULTIPLIER_MIN);
}

function randRange(min, max) {
  return Math.random() * (max - min) + min;
}

/**
 * قدرت نهایی مهاجم = (مجموع قدرت حمله‌ی نیروهای اعزامی) - (خستگی) + (روحیه)
 * قدرت نهایی مدافع = (مجموع قدرت دفاعی کل ارتش) × ضریب امنیت مرزها
 */
function resolveBattle(committedUnits, attackerFatigue, attackerMorale, defenderUnits, defenderBorderSecurity) {
  const attackerAtkPower = computeAttackPower(committedUnits);
  const fatiguePenalty = Math.round(attackerAtkPower * (attackerFatigue / 100) * 0.5);
  const moraleBonus = Math.round(attackerAtkPower * (attackerMorale / 100) * 0.3);
  const attackerFinal = Math.max(0, attackerAtkPower - fatiguePenalty + moraleBonus);

  const defenderDefPower = computeDefensePower(defenderUnits);
  const defenderFinal = Math.round(defenderDefPower * securityMultiplier(defenderBorderSecurity));

  const attackerWins = attackerFinal >= defenderFinal && attackerFinal > 0;
  const lootPct = randRange(0.30, 0.60);

  let attackerLossPct, defenderLossPct, civilianCasualties;
  if (attackerWins) {
    attackerLossPct = randRange(0.03, 0.12);
    defenderLossPct = randRange(0.15, 0.35);
    civilianCasualties = Math.round(randRange(3, 10)); // درصد افت رضایت مردمِ مدافع
  } else {
    attackerLossPct = randRange(0.15, 0.35);
    defenderLossPct = randRange(0.03, 0.12);
    civilianCasualties = Math.round(randRange(1, 4)); // آسیب کمتر چون تهاجم دفع شده
  }

  return {
    attackerFinal, defenderFinal, attackerWins, lootPct,
    attackerLossPct, defenderLossPct, civilianCasualties,
  };
}

module.exports = { generateCityName, computeAttackPower, computeDefensePower, securityMultiplier, resolveBattle };
