// Categorii, culori, stiluri — vocabularul comun pentru reguli și pentru AI.

// slot = rolul în outfit
export const CATEGORIES = [
  { id: 'tricouri',  label: 'Tricouri',              slot: 'top',       icon: '👕' },
  { id: 'camasi',    label: 'Cămăși',                slot: 'top',       icon: '👔' },
  { id: 'bluze',     label: 'Bluze & topuri',        slot: 'top',       icon: '👚' },
  { id: 'pulovere',  label: 'Pulovere & hanorace',   slot: 'mid',       icon: '🧶' },
  { id: 'sacouri',   label: 'Sacouri & blazere',     slot: 'outer',     icon: '🧥' },
  { id: 'jachete',   label: 'Jachete & geci ușoare', slot: 'outer',     icon: '🧥' },
  { id: 'paltoane',  label: 'Paltoane & geci de iarnă', slot: 'outer',  icon: '🧥' },
  { id: 'pantaloni', label: 'Pantaloni',             slot: 'bottom',    icon: '👖' },
  { id: 'blugi',     label: 'Blugi',                 slot: 'bottom',    icon: '👖' },
  { id: 'scurti',    label: 'Pantaloni scurți',      slot: 'bottom',    icon: '🩳' },
  { id: 'fuste',     label: 'Fuste',                 slot: 'bottom',    icon: '🩱' },
  { id: 'rochii',    label: 'Rochii & salopete',     slot: 'onepiece',  icon: '👗' },
  { id: 'pantofi',   label: 'Încălțăminte',          slot: 'shoes',     icon: '👟' },
  { id: 'accesorii', label: 'Accesorii',             slot: 'accessory', icon: '👜' },
];
export const CAT = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

export const SLOT_LABEL = {
  top: 'top / bluză', mid: 'pulover', outer: 'geacă / palton', bottom: 'pantaloni / fustă',
  onepiece: 'rochie', shoes: 'încălțăminte', accessory: 'accesoriu',
};

export const COLORS = [
  { id: 'negru',      label: 'Negru',      hex: '#1b1b1b', rgb: [27, 27, 27],    neutral: true },
  { id: 'alb',        label: 'Alb',        hex: '#f7f7f4', rgb: [245, 245, 242], neutral: true },
  { id: 'gri',        label: 'Gri',        hex: '#8e8e8e', rgb: [142, 142, 142], neutral: true },
  { id: 'bej',        label: 'Bej / crem', hex: '#d9c4a1', rgb: [217, 196, 161], neutral: true },
  { id: 'maro',       label: 'Maro',       hex: '#77502f', rgb: [119, 80, 47],   neutral: true },
  { id: 'bleumarin',  label: 'Bleumarin',  hex: '#1f2d55', rgb: [31, 45, 85],    neutral: true },
  { id: 'denim',      label: 'Denim',      hex: '#5a7ea8', rgb: [90, 126, 168],  neutral: true },
  { id: 'kaki',       label: 'Kaki / olive', hex: '#7f7d4c', rgb: [127, 125, 76], neutral: true },
  { id: 'albastru',   label: 'Albastru',   hex: '#2f6fd6', rgb: [47, 111, 214] },
  { id: 'bleu',       label: 'Bleu',       hex: '#9cc6ec', rgb: [156, 198, 236] },
  { id: 'verde',      label: 'Verde',      hex: '#3e8e4e', rgb: [62, 142, 78] },
  { id: 'turcoaz',    label: 'Turcoaz',    hex: '#2bb1ae', rgb: [43, 177, 174] },
  { id: 'rosu',       label: 'Roșu',       hex: '#c9302e', rgb: [201, 48, 46] },
  { id: 'bordo',      label: 'Bordo',      hex: '#6c1e2b', rgb: [108, 30, 43] },
  { id: 'roz',        label: 'Roz',        hex: '#f0a2b8', rgb: [240, 162, 184] },
  { id: 'mov',        label: 'Mov / lila', hex: '#7c4fa6', rgb: [124, 79, 166] },
  { id: 'galben',     label: 'Galben / muștar', hex: '#e9bf2f', rgb: [233, 191, 47] },
  { id: 'portocaliu', label: 'Portocaliu', hex: '#e8812a', rgb: [232, 129, 42] },
  { id: 'auriu',      label: 'Auriu / argintiu', hex: '#c9a94b', rgb: [201, 169, 75], neutral: true },
  { id: 'multicolor', label: 'Imprimeu / multicolor', hex: null, rgb: null },
];
export const COLOR = Object.fromEntries(COLORS.map((c) => [c.id, c]));

// Perechi de culori de accent care arată bine împreună (în afara neutrelor).
const GOOD_PAIRS = [
  ['albastru', 'galben'], ['albastru', 'portocaliu'], ['albastru', 'roz'], ['albastru', 'bleu'],
  ['bleu', 'roz'], ['bleu', 'galben'], ['verde', 'roz'], ['verde', 'bordo'], ['verde', 'bleu'],
  ['mov', 'galben'], ['mov', 'verde'], ['mov', 'roz'], ['turcoaz', 'portocaliu'], ['turcoaz', 'roz'],
  ['rosu', 'bleu'], ['bordo', 'roz'], ['portocaliu', 'bleu'], ['galben', 'verde'],
];
export const goodPair = (a, b) => a === b || GOOD_PAIRS.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

export const STYLES = [
  { id: 'casual',  label: 'Casual' },
  { id: 'office',  label: 'Birou' },
  { id: 'elegant', label: 'Elegant' },
  { id: 'iesire',  label: 'Ieșire în oraș' },
  { id: 'sport',   label: 'Sport' },
  { id: 'vintage', label: 'Vintage / retro' },
];
// Tonuri tipice look-ului vintage (anii '60-'90): pământii, muștar, bordo, denim.
export const VINTAGE_COLORS = ['maro', 'bej', 'bordo', 'kaki', 'galben', 'portocaliu', 'verde', 'denim', 'multicolor'];
export const STYLE = Object.fromEntries(STYLES.map((s) => [s.id, s]));

export const WARMTH = ['', 'Foarte subțire', 'Subțire', 'Mediu', 'Gros', 'Foarte gros'];

export const GENDERS = [
  { id: 'femei', label: 'Femei' },
  { id: 'barbati', label: 'Bărbați' },
  { id: 'unisex', label: 'Oricare' },
];

export const DAY_NAMES = ['Duminică', 'Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă'];
export const DAY_SHORT = ['Dum', 'Lun', 'Mar', 'Mie', 'Joi', 'Vin', 'Sâm'];
