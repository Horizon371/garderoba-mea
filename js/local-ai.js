// Recunoaștere locală a hainelor, direct pe telefon (gratuit, offline după prima descărcare).
// Model: CLIP (imagine -> vector) comparat cu vectorii precalculați ai etichetelor text.
import { CLIP_MODEL, SUBTYPES, TEMPLATES, COLOR_PROMPTS, STYLE_PROMPTS, WARMTH_PROMPTS, MATERIAL_PROMPTS, colorPrompt } from './clip-prompts.js';

export const TJS_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
const READY_KEY = 'gm_clip_ready';
export const MODEL_SIZE_MB = 89;

let loading = null;
let textVecs = null; // Map text -> Float32Array normalizat

export const isReady = () => localStorage.getItem(READY_KEY) === '1';

function normalize(v) {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return Float32Array.from(v, (x) => x / n);
}

async function loadTextVecs() {
  if (textVecs) return textVecs;
  const res = await fetch(new URL('../clip-text-embeds.json', import.meta.url));
  if (!res.ok) throw new Error('Lipsește fișierul clip-text-embeds.json');
  const j = await res.json();
  const bin = atob(j.data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const all = new Float32Array(bytes.buffer);
  textVecs = new Map(j.texts.map((t, i) => [t, normalize(all.subarray(i * j.dim, (i + 1) * j.dim))]));
  return textVecs;
}

/** Încarcă (și la prima folosire descarcă) modelul de imagine. onProgress(procent 0-100). */
export function load(onProgress) {
  if (!loading) {
    loading = (async () => {
      const T = await import(TJS_URL);
      T.env.allowLocalModels = false;
      const files = {};
      const progress_callback = (p) => {
        if (p.status === 'progress' && p.total) {
          files[p.file] = [p.loaded, p.total];
          const [l, t] = Object.values(files).reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]);
          onProgress?.(Math.round((l / t) * 100));
        }
      };
      const [processor, vision] = await Promise.all([
        T.AutoProcessor.from_pretrained(CLIP_MODEL, { progress_callback }),
        T.CLIPVisionModelWithProjection.from_pretrained(CLIP_MODEL, { dtype: 'q8', device: 'wasm', progress_callback }),
        loadTextVecs(),
      ]);
      localStorage.setItem(READY_KEY, '1');
      return { T, processor, vision };
    })().catch((e) => { loading = null; throw e; });
  }
  return loading;
}

function softmax(scores, scale = 100) {
  const m = Math.max(...scores);
  const e = scores.map((s) => Math.exp((s - m) * scale));
  const sum = e.reduce((a, b) => a + b, 0);
  return e.map((x) => x / sum);
}

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

function rank(img, texts) {
  const probs = softmax(texts.map((t) => {
    const v = textVecs.get(t);
    if (!v) throw new Error('Vector lipsă pentru: ' + t + ' — regenerează clip-text-embeds.json');
    return dot(img, v);
  }));
  return probs;
}

function colorWord(colorId, g) {
  const c = COLOR_PROMPTS.find((x) => x.id === colorId);
  if (!c) return '';
  const idx = { m: 0, n: 0, f: 1, mp: 2, fp: 3 }[g] ?? 0;
  return c.ro[Math.min(idx, c.ro.length - 1)];
}

/** Recunoaște un articol din poză. Returnează aceleași câmpuri ca etichetarea cu Claude. */
export async function tagItem(blob, onProgress) {
  const { T, processor, vision } = await load(onProgress);
  const image = await T.RawImage.fromBlob(blob);
  const inputs = await processor(image);
  const { image_embeds } = await vision(inputs);
  const img = normalize(image_embeds.data);

  // tip de articol: media scorurilor pe cele două șabloane
  const subScores = SUBTYPES.map((s) => {
    const sims = TEMPLATES.map((t) => dot(img, textVecs.get(t.replace('{}', s.p))));
    return sims.reduce((a, b) => a + b, 0) / sims.length;
  });
  const subProbs = softmax(subScores);
  const best = subProbs.indexOf(Math.max(...subProbs));
  const sub = SUBTYPES[best];

  const colorProbs = rank(img, COLOR_PROMPTS.map(colorPrompt));
  const colorOrder = colorProbs.map((p, i) => [p, COLOR_PROMPTS[i].id]).sort((a, b) => b[0] - a[0]);
  const colors = [colorOrder[0][1]];
  if (colorOrder[1][0] > 0.25) colors.push(colorOrder[1][1]);

  const styleProbs = rank(img, STYLE_PROMPTS.map((s) => s.p));
  const styles = new Set(sub.st.slice(0, 1));
  STYLE_PROMPTS.forEach((s, i) => { if (styleProbs[i] > 0.3) styles.add(s.id); });

  const warmProbs = rank(img, WARMTH_PROMPTS.map((w) => w.p));
  let warmth = sub.w;
  if (warmProbs[2] > 0.6) warmth += 1;
  if (warmProbs[0] > 0.6) warmth -= 1;
  warmth = Math.min(5, Math.max(1, warmth));

  // material: din tipul piesei când e evident, altfel după poză (doar dacă modelul e destul de sigur)
  let material = /jeans|denim/.test(sub.p) ? 'denim' : /leather/.test(sub.p) ? 'piele' : /puffer/.test(sub.p) ? 'puf' : /knit sweater/.test(sub.p) ? 'lana' : null;
  if (!material) {
    const mp = rank(img, MATERIAL_PROMPTS.map((m) => m.p));
    const mi = mp.indexOf(Math.max(...mp));
    if (mp[mi] > 0.35) material = MATERIAL_PROMPTS[mi].id;
  }

  const name = `${sub.name} ${colorWord(colors[0], sub.g)}`.trim();
  return {
    name: name.charAt(0).toUpperCase() + name.slice(1),
    category: sub.cat,
    colors,
    styles: [...styles],
    warmth,
    fit: sub.fit || null,
    shoeType: sub.shoe || null,
    material,
    confidence: subProbs[best],
  };
}
