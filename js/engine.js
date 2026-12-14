// Generator local de outfituri (fără internet / fără AI):
// combină hainele pe sloturi și le punctează după vreme, ocazie și armonia culorilor.
import { CAT, COLOR, goodPair, VINTAGE_COLORS } from './data.js';
import { isRainy, isSnowy } from './weather.js';
import { outfitFootwear } from './compat.js';
import { materialScore } from './materials.js';

export const slotOf = (item) => CAT[item.category]?.slot || 'accessory';

// Ce cere vremea unei zile.
export function needs(day) {
  const t = day ? day.feelMax * 0.6 + day.feelMin * 0.4 : 16;
  return {
    t,
    rain: isRainy(day),
    snow: isSnowy(day),
    wind: day?.wind ?? 0,
    outer: t < 18,
    outerWarmth: t >= 18 ? 1.5 : t >= 13 ? 2 : t >= 7 ? 3 : t >= 1 ? 4 : 5,
    mid: t < 11,
    midWarmth: t >= 8 ? 2.5 : t >= 2 ? 3.5 : 4.5,
    topWarmth: t >= 24 ? 1 : t >= 19 ? 2 : t >= 12 ? 2.5 : 3,
    bottomWarmth: t >= 24 ? 1 : t >= 15 ? 2 : t >= 5 ? 3 : 3.5,
    shoeWarmth: t >= 22 ? 1.5 : t >= 12 ? 2.5 : t >= 3 ? 3.5 : 4.5,
    shortsOk: t >= 21,
  };
}

const USAGE_PENALTY = { top: 4, mid: 3, onepiece: 4.5, bottom: 2.5, outer: 0.5, shoes: 0.8, accessory: 1 };

function itemScore(item, slot, n, style, usage) {
  const w = item.warmth || 3;
  const target = {
    top: n.topWarmth, mid: n.midWarmth, outer: n.outerWarmth, bottom: n.bottomWarmth,
    onepiece: n.topWarmth, shoes: n.shoeWarmth, accessory: w,
  }[slot];
  const diff = Math.abs(w - target);
  let s = -diff * 1.2 - (diff >= 2 ? (diff - 1.5) * 2.5 : 0);
  if (slot === 'accessory' && w >= 3 && n.t >= 18) s -= 5; // fără fular la căldură
  if (item.category === 'scurti' && !n.shortsOk) s -= 7;
  if (item.category === 'paltoane' && n.t > 14) s -= 5;
  if (slot === 'onepiece' && n.t < 6) s -= 1;
  if (item.category === 'fuste' && n.t < 3) s -= 1;

  const st = item.styles || [];
  if (style && st.length) {
    if (st.includes(style)) s += 2.5;
    // look-ul vintage se completează firesc cu basic-uri neutre, deci le penalizăm puțin
    else if (style === 'vintage') s -= (item.colors || []).every((c) => COLOR[c]?.neutral) ? 0.3 : 1;
    else s -= 1.5;
    if (style === 'sport' && (st.includes('elegant') || st.includes('office'))) s -= 2;
    if ((style === 'elegant' || style === 'office') && st.includes('sport') && !st.includes(style)) s -= 3;
  }
  if (style === 'office' && item.category === 'sacouri') s += 1;
  if (usage && usage[item.id]) s -= usage[item.id] * (USAGE_PENALTY[slot] ?? 2);
  return s;
}

function accentsOf(items) {
  const acc = new Set();
  let multi = 0;
  for (const it of items) {
    for (const c of it.colors || []) {
      if (c === 'multicolor') multi++;
      else if (COLOR[c] && !COLOR[c].neutral) acc.add(c);
    }
  }
  return { acc: [...acc], multi };
}

function colorScore(items) {
  const { acc, multi } = accentsOf(items);
  let s = 0;
  if (multi > 1) s -= 4;
  if (multi === 1 && acc.length > 1) s -= 2;
  if (acc.length === 0) s += 1;
  else if (acc.length === 1) s += 2;
  else if (acc.length === 2) s += goodPair(acc[0], acc[1]) ? 1.5 : -2.5;
  else s -= 2 * (acc.length - 1);
  const all = items.flatMap((i) => i.colors || []);
  if (all.includes('negru') && all.includes('bleumarin')) s -= 0.5;
  return s;
}

// Un outfit vintage are cel puțin o piesă vintage și tonuri de epocă.
function vintageScore(items) {
  const v = items.filter((i) => (i.styles || []).includes('vintage')).length;
  let s = v ? Math.min(v, 2) * 1.5 : -2.5;
  const tones = new Set(items.flatMap((i) => i.colors || []).filter((c) => VINTAGE_COLORS.includes(c)));
  s += Math.min(tones.size, 2) * 0.5;
  return s;
}

function weightedPick(list, rng) {
  // list: [{item, score}] — softmax cu temperatură moderată, ca să avem varietate.
  const ws = list.map((x) => Math.exp(x.score / 1.6));
  let r = rng() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) { r -= ws[i]; if (r <= 0) return list[i]; }
  return list[list.length - 1];
}

/**
 * @param items toate hainele
 * @param anchors hainele pe care utilizatorul vrea neapărat să le poarte
 * @param day prognoza zilei (sau null)
 * @param style ocazia ('casual', 'office', …)
 * @param usage {itemId: nrPurtări} — penalizează repetarea (pentru plan săptămânal)
 * @param avoidKeys set de combinații deja propuse (pentru „Regenerează”)
 */
export const MAX_OPTIONS = 5;
export function generate({ items, anchors = [], day = null, style = null, count = MAX_OPTIONS, usage = null, avoidKeys = null, rng = Math.random }) {
  const n = needs(day);
  const anchorIds = new Set(anchors.map((a) => a.id));
  const bySlot = {};
  for (const it of items) {
    if (anchorIds.has(it.id)) continue;
    const slot = slotOf(it);
    (bySlot[slot] ||= []).push({ item: it, score: itemScore(it, slot, n, style, usage) });
  }
  const anchorSlots = new Set(anchors.map(slotOf));
  const has = (slot) => (bySlot[slot]?.length || 0) > 0;

  let templates;
  if (anchorSlots.has('bottom') || anchorSlots.has('top')) templates = ['A'];
  else if (anchorSlots.has('onepiece')) templates = ['B'];
  else {
    templates = [];
    if (has('top') || has('bottom') || has('mid')) templates.push('A');
    if (has('onepiece')) templates.push('B');
    if (!templates.length) templates = ['A'];
  }

  const candidates = new Map();
  for (let attempt = 0; attempt < 350; attempt++) {
    const tpl = templates[Math.floor(rng() * templates.length)];
    const slots = tpl === 'A' ? ['top', 'bottom', 'shoes'] : ['onepiece', 'shoes'];
    if (n.mid || (n.t < 16 && rng() < 0.35) || anchorSlots.has('mid')) slots.push('mid');
    if (n.outer || anchorSlots.has('outer') || (style === 'office' && n.t < 24 && rng() < 0.4)) slots.push('outer');
    if (has('accessory') && rng() < 0.5) slots.push('accessory');

    const chosen = [...anchors];
    const missing = [];
    let score = 0;
    for (const slot of slots) {
      if (anchorSlots.has(slot)) continue;
      if (slot === 'top' && !has('top') && (has('mid') || anchorSlots.has('mid'))) continue; // puloverul ține loc de top
      if (!has(slot)) {
        if (slot !== 'accessory' && !(slot === 'mid' && !n.mid)) missing.push(slot);
        continue;
      }
      const pick = weightedPick(bySlot[slot], rng);
      chosen.push(pick.item);
      score += pick.score;
    }
    // „mid” e obligatoriu doar dacă nu există top
    if (tpl === 'A' && !chosen.some((i) => slotOf(i) === 'top') && !chosen.some((i) => slotOf(i) === 'mid') && !missing.includes('top')) {
      missing.push('top');
    }
    for (const a of anchors) score += itemScore(a, slotOf(a), n, style, null) * 0.3;
    score += colorScore(chosen) * 1.3;
    if (style === 'vintage') score += vintageScore(chosen);
    const fw = outfitFootwear(chosen).score;
    score += fw * 1.8; // pantaloni + încălțăminte (ex: largi cu cizme = nu)
    score += materialScore(chosen, n, style).score * 0.6; // ultimul criteriu: materialul (greutate mică)
    score -= missing.length * 3;

    const key = chosen.map((i) => i.id).sort().join('|');
    if (avoidKeys?.has(key)) continue;
    if (!candidates.has(key) || candidates.get(key).score < score) {
      candidates.set(key, { key, items: chosen, missing: [...new Set(missing)], score, fw });
    }
  }

  let sorted = [...candidates.values()].sort((a, b) => b.score - a.score);
  // nu propunem combinații pantaloni+încălțăminte de evitat dacă există alternative
  if (sorted.some((c) => c.fw >= 0)) sorted = sorted.filter((c) => c.fw >= 0);
  const picked = [];
  const overlap = (a, b) => a.items.filter((i) => !anchorIds.has(i.id) && b.items.some((j) => j.id === i.id)).length;
  for (const strict of [true, false]) {
    for (const c of sorted) {
      if (picked.length >= count) break;
      if (picked.includes(c)) continue;
      const free = c.items.length - anchors.length;
      if (strict && picked.some((p) => overlap(p, c) > Math.max(0, free - 2))) continue;
      picked.push(c);
    }
  }
  return picked.map((c) => ({
    itemIds: orderIds(c.items),
    anchorIds: [...anchorIds],
    missing: c.missing,
    note: explain(c.items, c.missing, n, day, style),
    style,
  }));
}

const SLOT_ORDER = ['outer', 'mid', 'top', 'onepiece', 'bottom', 'shoes', 'accessory'];
function orderIds(items) {
  return [...items].sort((a, b) => SLOT_ORDER.indexOf(slotOf(a)) - SLOT_ORDER.indexOf(slotOf(b))).map((i) => i.id);
}

function explain(items, missing, n, day, style) {
  const parts = [];
  const { acc } = accentsOf(items);
  if (acc.length === 0) parts.push('Paletă neutră, ușor de purtat.');
  else if (acc.length === 1) parts.push(`Un singur accent de culoare (${COLOR[acc[0]].label.toLowerCase()}), restul neutru.`);
  else parts.push(`Combinație de culori: ${acc.map((c) => COLOR[c].label.toLowerCase()).join(' + ')}.`);
  const fw = outfitFootwear(items).tip;
  if (fw) parts.push(fw);
  const mt = materialScore(items, n, style).tip;
  if (mt) parts.push(mt);
  if (day) {
    if (n.rain) parts.push('☔ Șanse de ploaie: ia umbrela, evită piele întoarsă.');
    if (n.snow) parts.push('❄️ Ninge: încălțăminte impermeabilă.');
    if (n.t < 3) parts.push('🧣 Frig: căciulă, fular, mănuși.');
    if (n.wind >= 35) parts.push('💨 Vânt puternic.');
    if (n.t >= 27) parts.push('🥵 Cald: materiale lejere, apă la tine.');
  }
  return parts.join(' ');
}

/** Plan pe zile. `usage` = ce s-a purtat deja în zilele păstrate (ca să nu repetăm). */
export function weekPlan({ items, days, styleFor, usage = {} }) {
  usage = { ...usage };
  return days.map((day) => {
    const [o] = generate({ items, day, style: styleFor(day), count: 1, usage });
    const outfit = o || { itemIds: [], anchorIds: [], missing: ['top', 'bottom', 'shoes'], note: '' };
    for (const id of outfit.itemIds) usage[id] = (usage[id] || 0) + 1;
    return { date: day.date, style: styleFor(day), ...outfit };
  });
}

export function usageExcept(plan, date) {
  const usage = {};
  for (const p of plan) if (p.date !== date) for (const id of p.itemIds) usage[id] = (usage[id] || 0) + 1;
  return usage;
}

// Pentru modul „internet” fără AI: ce piese lipsesc și în ce culori să le cauți.
export function complementSuggestions(givenSlots, givenColors, day, style) {
  const n = needs(day);
  const want = [];
  const hasOne = givenSlots.includes('onepiece');
  if (!hasOne) {
    if (!givenSlots.includes('top') && !givenSlots.includes('mid')) want.push('top');
    if (!givenSlots.includes('bottom')) want.push('bottom');
  }
  if (!givenSlots.includes('shoes')) want.push('shoes');
  if (n.mid && !givenSlots.includes('mid')) want.push('mid');
  if (n.outer && !givenSlots.includes('outer')) want.push('outer');
  if (!givenSlots.includes('accessory')) want.push('accessory');

  const accents = givenColors.filter((c) => COLOR[c] && !COLOR[c].neutral);
  // variante de palete
  const palettes = style === 'vintage'
    ? [['maro', 'bej'], ['bordo', 'bej'], ['galben', 'maro'], ['denim', 'alb']]
    : accents.length
    ? [['alb', 'bej'], ['negru', 'gri'], ['bleumarin', 'alb'], ['maro', 'bej']]
    : [['alb', 'negru'], ['bej', 'maro'], ['bleumarin', 'alb'], ['gri', 'negru']];
  return { want, palettes, needs: n, style };
}
