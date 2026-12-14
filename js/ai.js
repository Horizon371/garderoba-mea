// Funcții AI opționale, prin Claude API (cheia utilizatorului, stocată doar local pe telefon).
import { CATEGORIES, COLORS, STYLES, CAT, COLOR, STYLE, WARMTH } from './data.js';
import { summary } from './weather.js';
import { fitOf, shoeOf, FIT, SHOE, FITS, SHOE_TYPES } from './compat.js';
import { MATERIALS, MATERIAL, materialOf } from './materials.js';

const SDK_URL = 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.14.0/+esm';
const MODEL = 'claude-opus-5-5';
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

let Anthropic = null;
let client = null;
let clientKey = null;

export const hasKey = () => !!localStorage.getItem('gm_api_key');

async function getClient() {
  const key = localStorage.getItem('gm_api_key');
  if (!key) throw new Error('Adaugă o cheie API Anthropic în Setări ca să folosești AI.');
  if (!Anthropic) Anthropic = (await import(SDK_URL)).default;
  if (!client || clientKey !== key) {
    // Aplicația rulează doar pe telefonul utilizatorului, cu cheia lui — de aceea e permisă folosirea din browser.
    client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 2 });
    clientKey = key;
  }
  return client;
}

function friendlyError(e) {
  if (!Anthropic) return e;
  if (e instanceof Anthropic.AuthenticationError) return new Error('Cheia API nu e validă.');
  if (e instanceof Anthropic.PermissionDeniedError) return new Error('Cheia nu are acces la acest model.');
  if (e instanceof Anthropic.RateLimitError) return new Error('Prea multe cereri — încearcă din nou peste un minut.');
  if (e instanceof Anthropic.APIConnectionError) return new Error('Nu există conexiune la internet.');
  if (e instanceof Anthropic.APIError) return new Error(`Eroare API (${e.status ?? '?'}): ${e.message}`);
  return e;
}

function checkStop(msg) {
  if (msg.stop_reason === 'refusal') throw new Error('Cererea a fost refuzată de model. Încearcă altă formulare sau altă poză.');
  if (msg.stop_reason === 'max_tokens') throw new Error('Răspunsul a fost tăiat (prea lung). Încearcă din nou.');
}

const textOf = (msg) => msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');

async function blobToBase64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function imageBlock(blob) {
  return { type: 'image', source: { type: 'base64', media_type: blob.type || 'image/jpeg', data: await blobToBase64(blob) } };
}

async function structured({ content, schema, effort = 'medium', system, maxTokens = 16000 }) {
  const c = await getClient();
  try {
    const msg = await c.beta.messages.create({
      model: MODEL,
      max_tokens: maxTokens,
      betas: [FALLBACK_BETA],
      fallbacks: 'default',
      system,
      output_config: { effort, format: { type: 'json_schema', schema } },
      messages: [{ role: 'user', content }],
    });
    checkStop(msg);
    return JSON.parse(textOf(msg));
  } catch (e) {
    throw friendlyError(e);
  }
}

export async function testKey() {
  const c = await getClient();
  try {
    const msg = await c.beta.messages.create({
      model: MODEL, max_tokens: 64, betas: [FALLBACK_BETA], fallbacks: 'default',
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: 'Răspunde doar cu: OK' }],
    });
    checkStop(msg);
    return true;
  } catch (e) {
    throw friendlyError(e);
  }
}

// ---------- 1. Etichetare automată a unei poze ----------
const TAG_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['nume', 'categorie', 'culori', 'stiluri', 'grosime', 'croiala', 'tip_incaltaminte', 'material'],
  properties: {
    nume: { type: 'string', description: 'Nume scurt, 2-5 cuvinte, ex: "Cămașă albă de in"' },
    categorie: { type: 'string', enum: CATEGORIES.map((c) => c.id) },
    culori: { type: 'array', items: { type: 'string', enum: COLORS.map((c) => c.id) } },
    stiluri: { type: 'array', items: { type: 'string', enum: STYLES.map((s) => s.id) } },
    grosime: { type: 'integer', description: '1 = foarte subțire (vară) … 5 = foarte gros (iarnă)' },
    croiala: { anyOf: [{ type: 'string', enum: FITS.map((f) => f.id) }, { type: 'null' }], description: 'Doar pentru pantaloni/blugi, altfel null' },
    material: { anyOf: [{ type: 'string', enum: MATERIALS.map((m) => m.id) }, { type: 'null' }], description: 'Materialul principal, null dacă nu se vede' },
    tip_incaltaminte: { anyOf: [{ type: 'string', enum: SHOE_TYPES.map((t) => t.id) }, { type: 'null' }], description: 'Doar pentru încălțăminte, altfel null' },
  },
};

export async function tagItem(blob) {
  const r = await structured({
    effort: 'low',
    maxTokens: 2000,
    schema: TAG_SCHEMA,
    content: [
      await imageBlock(blob),
      {
        type: 'text',
        text: `Identifică articolul vestimentar principal din poză și etichetează-l pentru o garderobă digitală.
Categorii: ${CATEGORIES.map((c) => `${c.id} (${c.label})`).join(', ')}.
Culori: alege 1-3, culoarea dominantă prima. Stiluri: toate ocaziile potrivite (casual, office=birou, elegant, iesire=ieșire în oraș, sport, vintage=piesă vintage/retro sau cu aer de epocă).
Grosime 1-5 după material și sezon. Numele în limba română.
Croiala (doar pantaloni/blugi): ${FITS.map((f) => `${f.id} = ${f.label}`).join(', ')}.
Tipul încălțămintei (doar încălțăminte): ${SHOE_TYPES.map((t) => `${t.id} = ${t.label}`).join(', ')}.
Material: ${MATERIALS.map((m) => `${m.id} = ${m.label}`).join(', ')} (null dacă nu se poate vedea).`,
      },
    ],
  });
  return {
    name: r.nume,
    category: CAT[r.categorie] ? r.categorie : 'tricouri',
    colors: r.culori.filter((c) => COLOR[c]).slice(0, 3),
    styles: r.stiluri.filter((s) => STYLE[s]),
    warmth: Math.min(5, Math.max(1, Math.round(r.grosime || 3))),
    fit: FIT[r.croiala] ? r.croiala : null,
    shoeType: SHOE[r.tip_incaltaminte] ? r.tip_incaltaminte : null,
    material: MATERIAL[r.material] ? r.material : null,
  };
}

// ---------- 2. Outfituri din garderobă ----------
function wardrobeText(items) {
  return items.map((i) =>
    `${i.id} | ${i.name || CAT[i.category]?.label} | ${CAT[i.category]?.label} | culori: ${(i.colors || []).join(', ') || '?'} | stil: ${(i.styles || []).join(', ') || '?'} | grosime: ${i.warmth || 3}/5 (${WARMTH[i.warmth || 3]})${FIT[fitOf(i)] ? ' | croială: ' + FIT[fitOf(i)].label : ''}${SHOE[shoeOf(i)] ? ' | tip: ' + SHOE[shoeOf(i)].label : ''}${MATERIAL[materialOf(i)] ? ' | material: ' + MATERIAL[materialOf(i)].label : ''}`
  ).join('\n');
}

const OUTFITS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['outfituri'],
  properties: {
    outfituri: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['titlu', 'iduri', 'explicatie'],
        properties: {
          titlu: { type: 'string' },
          iduri: { type: 'array', items: { type: 'string' } },
          explicatie: { type: 'string' },
        },
      },
    },
  },
};

const STYLIST_SYSTEM = `Ești un stilist personal care lucrează exclusiv cu hainele din garderoba utilizatorului.
Folosește DOAR id-uri din lista primită. Un outfit complet are: (top + jos) SAU rochie, plus încălțăminte; adaugă pulover/geacă/palton când vremea o cere, și opțional un accesoriu.
Ține cont de temperatură, ploaie, ninsoare, vânt și de ocazie. Armonizează culorile. Pentru stilul vintage/retro: include cel puțin o piesă marcată vintage, completată cu basic-uri, într-un look coerent de epocă (anii '60-'90). Potrivește croiala pantalonilor cu încălțămintea (ex: pantalonii largi/evazați nu se poartă cu cizme înalte; skinny merg băgați în cizme; bootcut cad peste ghete). Ca ultim criteriu (după vreme, ocazie, culori și încălțăminte), ține cont de material: in vara, lână iarna, fără piele întoarsă pe ploaie/zăpadă, fără denim pe denim decât în nuanțe diferite, mătase pentru ocazii elegante. Scrie în limba română, concis.`;

export async function aiOutfits({ items, anchors, day, style, count = 5, gender }) {
  const anchorImgs = [];
  for (const a of anchors.slice(0, 3)) if (a.img) anchorImgs.push(await imageBlock(a.img));
  const r = await structured({
    system: STYLIST_SYSTEM,
    schema: OUTFITS_SCHEMA,
    content: [
      ...anchorImgs,
      {
        type: 'text',
        text: `Garderoba (id | nume | categorie | culori | stil | grosime):
${wardrobeText(items)}

Articole care TREBUIE incluse în fiecare outfit: ${anchors.length ? anchors.map((a) => a.id).join(', ') : '(niciunul — alege liber)'}
${anchorImgs.length ? '(Pozele atașate arată aceste articole.)' : ''}
Ocazie: ${STYLE[style]?.label || 'oricare'}
Profil: ${gender || 'nespecificat'}
Vremea în ziua respectivă (România): ${summary(day)}

Propune ${count} outfituri diferite între ele. În explicație (1-2 propoziții) spune de ce merg piesele împreună și orice sfat legat de vreme.`,
      },
    ],
  });
  const valid = new Set(items.map((i) => i.id));
  return r.outfituri.map((o) => ({
    title: o.titlu,
    itemIds: [...new Set(o.iduri.filter((id) => valid.has(id)))],
    anchorIds: anchors.map((a) => a.id),
    missing: [],
    note: o.explicatie,
    style,
  })).filter((o) => o.itemIds.length);
}

// ---------- 3. Plan pe săptămână ----------
const WEEK_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['zile'],
  properties: {
    zile: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['data', 'iduri', 'explicatie'],
        properties: {
          data: { type: 'string' },
          iduri: { type: 'array', items: { type: 'string' } },
          explicatie: { type: 'string' },
        },
      },
    },
  },
};

export async function aiWeek({ items, days, styleFor, gender }) {
  const r = await structured({
    system: STYLIST_SYSTEM,
    schema: WEEK_SCHEMA,
    content: [{
      type: 'text',
      text: `Garderoba (id | nume | categorie | culori | stil | grosime):
${wardrobeText(items)}

Profil: ${gender || 'nespecificat'}
Planifică câte un outfit pentru fiecare zi de mai jos. Evită să repeți topurile, rochiile și pantalonii în zile apropiate (încălțămintea și gecile se pot repeta). Adaptează la vreme și ocazie.
${days.map((d) => `- ${d.date}: ocazie ${STYLE[styleFor(d)]?.label}; vreme: ${summary(d)}`).join('\n')}

Returnează câte o intrare pentru fiecare dată (în ordinea dată), cu explicație de o propoziție.`,
    }],
  });
  const valid = new Set(items.map((i) => i.id));
  const byDate = Object.fromEntries(r.zile.map((z) => [z.data, z]));
  return days.map((d, idx) => {
    const z = byDate[d.date] || r.zile[idx] || { iduri: [], explicatie: '' };
    return {
      date: d.date, style: styleFor(d), anchorIds: [], missing: [],
      itemIds: [...new Set(z.iduri.filter((id) => valid.has(id)))],
      note: z.explicatie,
    };
  });
}

// ---------- 4. Outfituri ipotetice cu haine de pe internet ----------
function extractJson(text) {
  const fence = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].pop();
  const raw = fence ? fence[1] : text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
  return JSON.parse(raw);
}

export async function aiInternet({ given, day, style, gender, budget }) {
  const c = await getClient();
  const content = [];
  for (const g of given) if (g.img) content.push(await imageBlock(g.img));
  const descr = given.map((g, i) => `${i + 1}. ${g.text || 'articolul din poza ' + (i + 1)}`).join('\n');
  content.push({
    type: 'text',
    text: `Am aceste articole și vreau să le port:
${descr}

Ocazie: ${STYLE[style]?.label || 'oricare'}. Profil: ${gender || 'oricare'}. ${budget ? `Buget orientativ: până la ~${budget} RON pe articol.` : ''}
Vremea (România): ${summary(day)}

Creează 3 outfituri ipotetice diferite care includ articolele mele. Pentru fiecare piesă care lipsește, caută pe internet produse reale, disponibile acum în magazine online care livrează în România (ex: eMAG, Zalando.ro, Answear.ro, FashionDays, H&M, Zara, Reserved, About You, Bershka, Mango, Sinsay). Folosește doar linkuri găsite efectiv în rezultatele căutării — nu inventa URL-uri.${style === 'vintage' ? `
Stilul cerut e VINTAGE/retro: caută mai ales piese vintage și second-hand (ex: Vinted.ro, OLX.ro, Remix, Humana, magazine vintage online din România) și piese noi cu croieli retro.` : ''}

La final, răspunde cu un singur bloc \`\`\`json cu forma:
{"outfituri":[{"titlu":"...","explicatie":"...","produse":[{"slot":"pantofi|top|jos|geacă|pulover|accesoriu|rochie","nume":"...","magazin":"...","pret":"... RON","url":"https://..."}]}]}`,
  });

  const params = {
    model: MODEL,
    max_tokens: 32000,
    betas: [FALLBACK_BETA],
    fallbacks: 'default',
    output_config: { effort: 'medium' },
    tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: 8, user_location: { type: 'approximate', country: 'RO', timezone: 'Europe/Bucharest' } }],
    messages: [{ role: 'user', content }],
  };
  try {
    let msg;
    for (let turn = 0; turn < 4; turn++) {
      msg = await c.beta.messages.stream(params).finalMessage();
      if (msg.stop_reason !== 'pause_turn') break;
      // Căutarea a durat mult: trimitem răspunsul parțial înapoi ca serverul să continue.
      params.messages = [...params.messages, { role: 'assistant', content: msg.content }];
    }
    checkStop(msg);
    const data = extractJson(textOf(msg));
    return (data.outfituri || []).map((o) => ({
      title: o.titlu,
      note: o.explicatie,
      products: (o.produse || []).filter((p) => /^https?:\/\//.test(p.url || '')),
    }));
  } catch (e) {
    if (e instanceof SyntaxError) throw new Error('Nu am putut citi răspunsul AI. Încearcă din nou.');
    throw friendlyError(e);
  }
}
