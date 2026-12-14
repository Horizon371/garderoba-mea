// Ce încălțăminte merge cu ce pantaloni (și fuste/rochii) — reguli de stil, fără internet.
import { CAT } from './data.js';

export const FITS = [
  { id: 'skinny', label: 'Skinny / mulați' },
  { id: 'drept', label: 'Drepți' },
  { id: 'bootcut', label: 'Bootcut (ușor evazați jos)' },
  { id: 'larg', label: 'Largi / evazați / wide-leg' },
  { id: 'jogger', label: 'Jogger / trening (cu manșetă)' },
  { id: 'colanti', label: 'Colanți' },
];
export const SHOE_TYPES = [
  { id: 'adidasi', label: 'Adidași / teniși' },
  { id: 'pantofi', label: 'Pantofi / mocasini' },
  { id: 'toc', label: 'Pantofi cu toc' },
  { id: 'ghete', label: 'Ghete / botine (până la gleznă)' },
  { id: 'bocanci', label: 'Bocanci / ghete masive' },
  { id: 'cizme', label: 'Cizme înalte' },
  { id: 'sandale', label: 'Sandale' },
];
export const FIT = Object.fromEntries(FITS.map((f) => [f.id, f]));
export const SHOE = Object.fromEntries(SHOE_TYPES.map((s) => [s.id, s]));

// Categoriile pentru care contează croiala.
export const hasFit = (cat) => cat === 'pantaloni' || cat === 'blugi';

const plain = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Croiala pantalonilor: setată de utilizator, sau ghicită din nume. null = necunoscută. */
export function fitOf(item) {
  if (!item) return null;
  if (item.fit) return item.fit;
  const c = item.category;
  if (c === 'fuste' || c === 'rochii') return 'fusta';
  if (c === 'scurti') return 'scurti';
  if (!hasFit(c)) return null;
  const n = plain(item.name);
  if (/colant|legging/.test(n)) return 'colanti';
  if (/trening|jogger|jogging/.test(n)) return 'jogger';
  if (/bootcut/.test(n)) return 'bootcut';
  if (/skinny|mulat|slim|tight/.test(n)) return 'skinny';
  if (/evazat|larg|wide|palazzo|flare|culott|baggy|mom|cargo/.test(n)) return 'larg';
  if (/drept|straight|regular|chino|stofa|costum/.test(n)) return 'drept';
  return null;
}

/** Tipul încălțămintei: setat de utilizator, sau ghicit din nume. */
export function shoeOf(item) {
  if (!item || item.category !== 'pantofi') return null;
  if (item.shoeType) return item.shoeType;
  const n = plain(item.name);
  if (/cizm/.test(n)) return 'cizme';
  if (/bocanc|combat|masiv|chunky|munte/.test(n)) return 'bocanci';
  if (/ghet|botin|chelsea/.test(n)) return 'ghete';
  if (/sandal|slap/.test(n)) return 'sandale';
  if (/\btoc\b|stiletto|pump/.test(n)) return 'toc';
  if (/adidas|sneaker|tenis|sport/.test(n)) return 'adidasi';
  if (/pantof|mocasin|loafer|oxford|derby|balerin/.test(n)) return 'pantofi';
  return null;
}

// [scor -3..+2, explicație]. Scor: 2 = combinație foarte bună, 0 = acceptabil, negativ = de evitat.
const RULES = {
  skinny: {
    cizme: [2, 'Clasic: bagă pantalonii în cizme.'],
    ghete: [2, 'Merg perfect: pantalonul se termină curat deasupra ghetei sau intră în ea.'],
    bocanci: [1, 'Merge casual: bagă-i în bocanci sau rulează tivul deasupra.'],
    adidasi: [2, 'Combinație casual sigură.'],
    pantofi: [1, 'Merge, mai ales cu o gleznă vizibilă.'],
    toc: [2, 'Alungește silueta — combinație foarte bună.'],
    sandale: [1, 'Merge vara; arată bine cu pantalonul puțin scurtat.'],
  },
  drept: {
    cizme: [-1, 'Pantalonii drepți nu intră frumos în cizme, iar purtați peste ascund cizma — alege mai bine ghete.'],
    ghete: [2, 'Foarte bine: pantalonul cade peste ghetă.'],
    bocanci: [1, 'Merge casual, cu tivul peste sau ușor rulat.'],
    adidasi: [2, 'Combinație sigură.'],
    pantofi: [2, 'Combinație clasică, bună pentru birou.'],
    toc: [2, 'Elegant, mai ales dacă pantalonul acoperă o parte din toc.'],
    sandale: [1, 'Merge vara, la pantaloni din materiale lejere.'],
  },
  bootcut: {
    cizme: [-1, 'Croiala bootcut e făcută să cadă PESTE gheată, nu să intre în cizmă — alege ghete.'],
    ghete: [2, 'Exact pentru asta e croiala bootcut: cade peste ghete.'],
    bocanci: [1, 'Merge — tivul acoperă bocancul.'],
    adidasi: [0, 'Merge, dar tivul larg poate atinge pământul; ideal puțin mai scurți.'],
    pantofi: [1, 'Merge, mai ales cu un toc mic.'],
    toc: [2, 'Foarte bine: tocul face piciorul mai lung.'],
    sandale: [0, 'Acceptabil vara, cu sandale cu talpă/platformă.'],
  },
  larg: {
    cizme: [-2, 'Croiala largă nu intră în cizme, iar peste ele face cute și pare încărcat — alege ghete sau pantofi.'],
    ghete: [1, 'Merge dacă pantalonul e destul de lung să acopere gheata (ideal cu toc).'],
    bocanci: [0, 'Merge doar într-un look casual/streetwear.'],
    adidasi: [1, 'Merge casual — alege adidași mai masivi.'],
    pantofi: [2, 'Combinație bună, mai ales cu pantaloni lungi până aproape de podea.'],
    toc: [2, 'Ideal: tocul ascuns sub pantalonul lung alungește silueta.'],
    sandale: [2, 'Foarte bine vara.'],
  },
  jogger: {
    cizme: [-3, 'Pantalonii de trening/jogger nu merg cu cizme.'],
    ghete: [-1, 'Rareori arată bine — manșeta se strânge peste gheată.'],
    bocanci: [0, 'Merge doar streetwear, cu manșeta deasupra bocancului.'],
    adidasi: [2, 'Combinația naturală.'],
    pantofi: [-2, 'Prea mare contrast de stil.'],
    toc: [-1, 'Merge doar ca look îndrăzneț, de modă.'],
    sandale: [0, 'Acceptabil, foarte casual.'],
  },
  colanti: {
    cizme: [2, 'Foarte bine, mai ales cu un pulover lung sau o rochie peste.'],
    ghete: [1, 'Merge, cu un top lung.'],
    bocanci: [1, 'Merge casual.'],
    adidasi: [2, 'Combinație de sport / casual.'],
    pantofi: [-1, 'Nu prea se potrivesc.'],
    toc: [0, 'Merge doar cu o rochie sau tunică peste.'],
    sandale: [-1, 'De evitat.'],
  },
  fusta: {
    cizme: [2, 'Cizmele înalte merg foarte bine cu fuste și rochii.'],
    ghete: [1, 'Merge, mai ales cu ciorapi.'],
    bocanci: [1, 'Contrast interesant, casual.'],
    adidasi: [1, 'Look casual, relaxat.'],
    pantofi: [1, 'Merge.'],
    toc: [2, 'Combinație elegantă.'],
    sandale: [2, 'Foarte bine vara.'],
  },
  scurti: {
    cizme: [-1, 'Combinație riscantă — merge doar ca look de modă.'],
    ghete: [-1, 'Rareori arată bine cu pantaloni scurți.'],
    bocanci: [0, 'Merge doar casual/festival.'],
    adidasi: [2, 'Combinația naturală.'],
    pantofi: [0, 'Merge doar cu mocasini/pantofi lejeri.'],
    toc: [0, 'Merge la pantaloni scurți eleganți.'],
    sandale: [2, 'Combinația naturală de vară.'],
  },
};

const VERDICT = (s) => (s >= 1 ? 'da' : s >= 0 ? 'merge' : 'nu');
export const VERDICT_ICON = { da: '✅', merge: '🆗', nu: '❌', '?': '❔' };

/**
 * Merge piesa de jos cu încălțămintea?
 * @returns {{score:number, verdict:'da'|'merge'|'nu'|'?', why:string}}
 */
export function bottomWithShoes(bottom, shoes) {
  const f = fitOf(bottom);
  const s = shoeOf(shoes);
  if (!f || !s) {
    const what = !f ? `croiala pentru „${bottom.name || CAT[bottom.category]?.label}”` : `tipul încălțămintei pentru „${shoes.name || 'încălțăminte'}”`;
    return { score: 0, verdict: '?', why: `Setează ${what} (apasă pe articol în garderobă) ca să primești un verdict.` };
  }
  const [score, why] = RULES[f]?.[s] || [0, 'Combinație neutră.'];
  return { score, verdict: VERDICT(score), why };
}

/** Pentru un outfit întreg: scor de potrivire jos+încălțăminte și sfaturi. */
export function outfitFootwear(items) {
  const shoes = items.find((i) => i.category === 'pantofi');
  const bottom = items.find((i) => ['pantaloni', 'blugi', 'scurti', 'fuste', 'rochii'].includes(i.category));
  if (!shoes || !bottom) return { score: 0, tip: '' };
  const r = bottomWithShoes(bottom, shoes);
  if (r.verdict === '?') return { score: 0, tip: '' };
  // sfat doar când e util: combinație de evitat sau un „cum se poartă”
  const tip = r.score < 0 || /bagă|rulează|peste|ascuns/.test(r.why) ? `👢 ${r.why}` : '';
  return { score: r.score, tip };
}
