// Materialul hainelor — ultimul criteriu în recomandări (departajează outfiturile altfel la egalitate).
export const MATERIALS = [
  { id: 'bumbac', label: 'Bumbac / tricot' },
  { id: 'in', label: 'In' },
  { id: 'lana', label: 'Lână / cașmir' },
  { id: 'denim', label: 'Denim' },
  { id: 'piele', label: 'Piele' },
  { id: 'piele_intoarsa', label: 'Piele întoarsă' },
  { id: 'matase', label: 'Mătase / satin' },
  { id: 'catifea', label: 'Catifea / reiat' },
  { id: 'sintetic', label: 'Sintetic / tehnic' },
  { id: 'fleece', label: 'Polar / fleece' },
  { id: 'puf', label: 'Puf / matlasat' },
];
export const MATERIAL = Object.fromEntries(MATERIALS.map((m) => [m.id, m]));

const plain = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Materialul: setat de utilizator, sau ghicit din nume / categorie. null = necunoscut. */
export function materialOf(item) {
  if (!item) return null;
  if (item.material) return item.material;
  const n = plain(item.name);
  if (/intoars|suede|velur|nubuc/.test(n)) return 'piele_intoarsa';
  if (/piele|leather/.test(n)) return 'piele';
  if (/\bin\b|linen/.test(n)) return 'in';
  if (/lana|casmir|merinos|wool|tricotat/.test(n)) return 'lana';
  if (/matase|satin|silk/.test(n)) return 'matase';
  if (/catifea|reiat|velvet|corduroy/.test(n)) return 'catifea';
  if (/polar|fleece/.test(n)) return 'fleece';
  if (/\bpuf|matlasat|puffer/.test(n)) return 'puf';
  if (/denim|blug/.test(n) || item.category === 'blugi') return 'denim';
  if (/bumbac|cotton/.test(n)) return 'bumbac';
  return null;
}

/**
 * Scor de material pentru un outfit întreg (vreme + ocazie + combinații) și un sfat, dacă e cazul.
 * @param items piesele outfitului
 * @param n nevoile zilei (din engine.needs)
 * @param style ocazia
 */
export function materialScore(items, n, style) {
  let s = 0;
  const tips = [];
  const mats = items.map((i) => ({ i, m: materialOf(i) })).filter((x) => x.m);
  const wet = n.rain || n.snow;
  for (const { i, m } of mats) {
    if (m === 'in') { if (n.t >= 22) s += 1; else if (n.t < 14) { s -= 1.5; tips.push('inul e prea subțire pentru vremea asta'); } }
    if (m === 'lana') { if (n.t < 10) s += 1; else if (n.t >= 20) s -= 1.5; }
    if (m === 'puf') { if (n.t < 5) s += 1; else if (n.t >= 12) s -= 2; }
    if (m === 'fleece') { if (style === 'office' || style === 'elegant') s -= 1.5; if (n.t >= 20) s -= 1; }
    if (m === 'matase') { if (['elegant', 'iesire', 'office'].includes(style)) s += 1; if (style === 'sport') s -= 2; if (wet) s -= 0.5; }
    if (m === 'piele_intoarsa' && wet) { s -= 2; tips.push(`„${i.name || 'piesa din piele întoarsă'}” se pătează la ploaie/zăpadă`); }
    if (m === 'piele') { if (wet && i.category !== 'pantaloni') s += 0.3; if (n.t >= 24) s -= 1; }
    if (m === 'catifea') { if (['elegant', 'iesire', 'vintage'].includes(style)) s += 0.7; if (n.t >= 24) s -= 1; }
    if (m === 'sintetic') { if (style === 'sport') s += 0.7; if (wet && ['jachete', 'paltoane'].includes(i.category)) s += 0.5; }
    if (style === 'vintage' && ['catifea', 'lana', 'denim', 'piele'].includes(m)) s += 0.3;
  }
  // combinații
  const count = (m) => mats.filter((x) => x.m === m).length;
  const denimTop = mats.some((x) => x.m === 'denim' && !['blugi', 'pantaloni', 'fuste', 'scurti', 'pantofi'].includes(x.i.category));
  const denimBottom = mats.some((x) => x.m === 'denim' && ['blugi', 'pantaloni', 'fuste', 'scurti'].includes(x.i.category));
  if (denimTop && denimBottom) { s -= 1; tips.push('denim pe denim — merge doar cu nuanțe clar diferite'); }
  if (count('matase') >= 2) s -= 0.5;
  if (count('piele') >= 3) s -= 1;
  if (new Set(mats.map((x) => x.m)).size >= 3) s += 0.3; // texturi variate
  return { score: s, tip: tips.length ? `🧵 Material: ${tips.join('; ')}.` : '' };
}
