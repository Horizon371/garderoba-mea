// Etichetele (în engleză, cum le înțelege CLIP) folosite pentru recunoașterea locală a hainelor.
// Vectorii lor sunt calculați o singură dată și livrați în clip-text-embeds.json,
// așa că pe telefon se descarcă doar modelul de imagine.
// ATENȚIE: dacă modifici lista, regenerează clip-text-embeds.json (vezi README).

export const CLIP_MODEL = 'Xenova/clip-vit-base-patch32';
export const TEMPLATES = ['a photo of {}.', 'a product photo of {}, clothing.'];

// g = genul gramatical al numelui în română: m/n (singular), f, mp (masc. plural), fp (fem. plural)
export const SUBTYPES = [
  { p: 'a t-shirt', cat: 'tricouri', name: 'Tricou', g: 'n', w: 1, st: ['casual'] },
  { p: 'a polo shirt', cat: 'tricouri', name: 'Tricou polo', g: 'n', w: 1, st: ['casual'] },
  { p: 'a tank top', cat: 'bluze', name: 'Maiou', g: 'n', w: 1, st: ['casual', 'sport'] },
  { p: 'a button-up shirt', cat: 'camasi', name: 'Cămașă', g: 'f', w: 2, st: ['office', 'casual'] },
  { p: 'a blouse', cat: 'bluze', name: 'Bluză', g: 'f', w: 2, st: ['office', 'iesire'] },
  { p: 'a crop top', cat: 'bluze', name: 'Top', g: 'n', w: 1, st: ['iesire', 'casual'] },
  { p: 'a long sleeve top', cat: 'bluze', name: 'Bluză cu mânecă lungă', g: 'f', w: 2, st: ['casual'] },
  { p: 'a knit sweater', cat: 'pulovere', name: 'Pulover', g: 'n', w: 4, st: ['casual', 'office'] },
  { p: 'a hoodie', cat: 'pulovere', name: 'Hanorac', g: 'n', w: 3, st: ['casual', 'sport'] },
  { p: 'a cardigan', cat: 'pulovere', name: 'Cardigan', g: 'n', w: 3, st: ['casual', 'office'] },
  { p: 'a blazer', cat: 'sacouri', name: 'Sacou', g: 'n', w: 3, st: ['office', 'elegant'] },
  { p: 'a denim jacket', cat: 'jachete', name: 'Geacă de blugi', g: 'f', w: 3, st: ['casual'] },
  { p: 'a leather jacket', cat: 'jachete', name: 'Geacă de piele', g: 'f', w: 3, st: ['casual', 'iesire'] },
  { p: 'a light jacket or windbreaker', cat: 'jachete', name: 'Jachetă', g: 'f', w: 2, st: ['casual', 'sport'] },
  { p: 'a trench coat', cat: 'jachete', name: 'Trenci', g: 'n', w: 3, st: ['office', 'elegant'] },
  { p: 'a long wool coat', cat: 'paltoane', name: 'Palton', g: 'n', w: 5, st: ['office', 'elegant'] },
  { p: 'a puffer jacket', cat: 'paltoane', name: 'Geacă de puf', g: 'f', w: 5, st: ['casual'] },
  { p: 'trousers', cat: 'pantaloni', name: 'Pantaloni', g: 'mp', w: 3, st: ['office', 'casual'] },
  { p: 'sweatpants', cat: 'pantaloni', name: 'Pantaloni de trening', g: 'mp', w: 3, st: ['sport', 'casual'] },
  { p: 'leggings', cat: 'pantaloni', name: 'Colanți', g: 'mp', w: 2, st: ['sport', 'casual'] },
  { p: 'jeans', cat: 'blugi', name: 'Blugi', g: 'mp', w: 3, st: ['casual', 'iesire'] },
  { p: 'shorts', cat: 'scurti', name: 'Pantaloni scurți', g: 'mp', w: 1, st: ['casual'] },
  { p: 'a skirt', cat: 'fuste', name: 'Fustă', g: 'f', w: 2, st: ['casual', 'iesire'] },
  { p: 'a dress', cat: 'rochii', name: 'Rochie', g: 'f', w: 2, st: ['iesire', 'elegant'] },
  { p: 'a jumpsuit', cat: 'rochii', name: 'Salopetă', g: 'f', w: 2, st: ['casual', 'iesire'] },
  { p: 'sneakers', cat: 'pantofi', name: 'Adidași', g: 'mp', w: 2, st: ['casual', 'sport'] },
  { p: 'leather dress shoes', cat: 'pantofi', name: 'Pantofi', g: 'mp', w: 2, st: ['office', 'elegant'] },
  { p: 'high heels', cat: 'pantofi', name: 'Pantofi cu toc', g: 'mp', w: 1, st: ['elegant', 'iesire'] },
  { p: 'ankle boots', cat: 'pantofi', name: 'Ghete', g: 'fp', w: 4, st: ['casual', 'office'] },
  { p: 'tall boots', cat: 'pantofi', name: 'Cizme', g: 'fp', w: 5, st: ['casual', 'elegant'] },
  { p: 'sandals', cat: 'pantofi', name: 'Sandale', g: 'fp', w: 1, st: ['casual'] },
  { p: 'a handbag', cat: 'accesorii', name: 'Geantă', g: 'f', w: 3, st: ['casual', 'office', 'elegant'] },
  { p: 'a backpack', cat: 'accesorii', name: 'Rucsac', g: 'n', w: 3, st: ['casual', 'sport'] },
  { p: 'a scarf', cat: 'accesorii', name: 'Eșarfă', g: 'f', w: 4, st: ['casual', 'elegant'] },
  { p: 'a winter hat or beanie', cat: 'accesorii', name: 'Căciulă', g: 'f', w: 5, st: ['casual'] },
  { p: 'a cap', cat: 'accesorii', name: 'Șapcă', g: 'f', w: 2, st: ['casual', 'sport'] },
  { p: 'a belt', cat: 'accesorii', name: 'Curea', g: 'f', w: 3, st: ['casual', 'office'] },
  { p: 'jewelry', cat: 'accesorii', name: 'Bijuterie', g: 'f', w: 3, st: ['elegant', 'iesire'] },
  { p: 'sunglasses', cat: 'accesorii', name: 'Ochelari de soare', g: 'mp', w: 1, st: ['casual'] },
];

// id culoare -> descriere în engleză + forme în română [m/n sg, f sg, m pl, f/n pl]
export const COLOR_PROMPTS = [
  { id: 'negru', en: 'black', ro: ['negru', 'neagră', 'negri', 'negre'] },
  { id: 'alb', en: 'white', ro: ['alb', 'albă', 'albi', 'albe'] },
  { id: 'gri', en: 'grey', ro: ['gri'] },
  { id: 'bej', en: 'beige cream', ro: ['bej'] },
  { id: 'maro', en: 'brown', ro: ['maro'] },
  { id: 'bleumarin', en: 'navy blue', ro: ['bleumarin'] },
  { id: 'denim', en: 'denim blue', ro: ['denim'] },
  { id: 'kaki', en: 'khaki olive', ro: ['kaki'] },
  { id: 'albastru', en: 'bright blue', ro: ['albastru', 'albastră', 'albaștri', 'albastre'] },
  { id: 'bleu', en: 'light blue', ro: ['bleu'] },
  { id: 'verde', en: 'green', ro: ['verde', 'verde', 'verzi', 'verzi'] },
  { id: 'turcoaz', en: 'turquoise', ro: ['turcoaz'] },
  { id: 'rosu', en: 'red', ro: ['roșu', 'roșie', 'roșii', 'roșii'] },
  { id: 'bordo', en: 'burgundy', ro: ['bordo'] },
  { id: 'roz', en: 'pink', ro: ['roz'] },
  { id: 'mov', en: 'purple', ro: ['mov'] },
  { id: 'galben', en: 'yellow mustard', ro: ['galben', 'galbenă', 'galbeni', 'galbene'] },
  { id: 'portocaliu', en: 'orange', ro: ['portocaliu', 'portocalie', 'portocalii', 'portocalii'] },
  { id: 'auriu', en: 'gold or silver metallic', ro: ['auriu', 'aurie', 'aurii', 'aurii'] },
  { id: 'multicolor', en: 'colorful patterned printed', ro: ['cu imprimeu'] },
];
export const colorPrompt = (c) => `a ${c.en} piece of clothing`;

export const STYLE_PROMPTS = [
  { id: 'casual', p: 'casual everyday clothing' },
  { id: 'office', p: 'formal business office attire' },
  { id: 'elegant', p: 'elegant formal evening wear' },
  { id: 'iesire', p: 'a trendy party going-out outfit' },
  { id: 'sport', p: 'athletic sportswear for the gym' },
];

export const WARMTH_PROMPTS = [
  { d: -1, p: 'thin lightweight summer clothing' },
  { d: 0, p: 'mid-weight clothing for spring' },
  { d: 1, p: 'thick warm winter clothing' },
];

// Toate textele, în ordinea în care sunt salvați vectorii.
export function allTexts() {
  return [
    ...SUBTYPES.flatMap((s) => TEMPLATES.map((t) => t.replace('{}', s.p))),
    ...COLOR_PROMPTS.map(colorPrompt),
    ...STYLE_PROMPTS.map((s) => s.p),
    ...WARMTH_PROMPTS.map((w) => w.p),
  ];
}
