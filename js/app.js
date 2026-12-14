import * as db from './db.js';
import { CATEGORIES, CAT, COLORS, COLOR, STYLES, STYLE, WARMTH, GENDERS, SLOT_LABEL, DAY_NAMES, DAY_SHORT } from './data.js';
import * as weather from './weather.js';
import { generate, weekPlan, usageExcept, slotOf, complementSuggestions, MAX_OPTIONS } from './engine.js';
import { MATERIALS, materialOf } from './materials.js';
import * as ai from './ai.js';
import * as local from './local-ai.js';
import { FITS, SHOE_TYPES, hasFit, fitOf, shoeOf, bottomWithShoes, VERDICT_ICON } from './compat.js';

const autotagMode = () => LS.get('gm_autotag', 'local');

// ---------------------------------------------------------------- utilitare
const $ = (s, root = document) => root.querySelector(s);
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* spațiu plin */ } },
};

function h(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else if (v === true) e.setAttribute(k, '');
    else e.setAttribute(k, v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return e;
}

let toastTimer;
function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}

let sheetOnDismiss = null;
/** onDismiss: apelat când utilizatorul închide foaia (glisare în jos / atingere în afara ei), nu la închiderea din cod. */
function openSheet(content, { onDismiss = null } = {}) {
  const body = $('#sheetBody');
  body.replaceChildren(content);
  sheetOnDismiss = onDismiss;
  $('#sheet').hidden = false;
  $('#sheetBackdrop').hidden = false;
  $('#sheet').scrollTop = 0;
  document.documentElement.classList.add('sheet-open');
  pushSheetEntry();
}
/** fromHistory: foaia e închisă de butonul Înapoi (intrarea din istoric a dispărut deja). */
function closeSheet(fromHistory = false) {
  if ($('#sheet').hidden) return;
  if (!fromHistory) popSheetEntry();
  sheetOnDismiss = null;
  $('#sheet').hidden = true;
  $('#sheetBackdrop').hidden = true;
  $('#sheetBody').replaceChildren();
  document.documentElement.classList.remove('sheet-open');
}
function dismissSheet(fromHistory = false) {
  const cb = sheetOnDismiss;
  closeSheet(fromHistory);
  cb?.();
}

// ---- butonul Înapoi (Android)
// Istoric: [Garderobă] → [alt tab] → [fereastră deschisă]. Înapoi închide fereastra, apoi duce la Garderobă,
// iar din Garderobă iese din aplicație.
let pendingBacks = 0;   // history.back() făcute din cod, încă neprocesate
let deferredTab = null; // schimbare de tab cerută în timp ce așteptam un back
const hs = () => history.state || {};
let currentView = 'wardrobe';

function pushSheetEntry() {
  if (pendingBacks === 0 && !hs().sheet) history.pushState({ view: currentView, sheet: true }, '');
}
function popSheetEntry() {
  if (pendingBacks === 0 && hs().sheet) { pendingBacks++; history.back(); }
}
function syncTabHistory(view) {
  if (pendingBacks > 0 || hs().sheet) { deferredTab = view; return; }
  if (view === 'wardrobe') {
    if (!hs().base) { pendingBacks++; history.back(); }
  } else if (hs().base) history.pushState({ view }, '');
  else history.replaceState({ view }, '');
}
window.addEventListener('popstate', () => {
  if (pendingBacks > 0) {
    if (--pendingBacks > 0) return;
    if (deferredTab) { const v = deferredTab; deferredTab = null; syncTabHistory(v); }
    if (!$('#sheet').hidden) pushSheetEntry();
    return;
  }
  if (!$('#sheet').hidden) { dismissSheet(true); return; }
  show(hs().view || 'wardrobe', { fromHistory: true });
});
history.replaceState({ view: 'wardrobe', base: true }, '');
$('#sheetBackdrop').addEventListener('click', dismissSheet);

// Glisare în jos pe foaie = închidere (în loc de „pull to refresh” al browserului).
(() => {
  const sheet = $('#sheet');
  let y0 = null, dy = 0, t0 = 0, dragging = false;
  sheet.addEventListener('touchstart', (e) => {
    y0 = null;
    if (e.touches.length !== 1 || sheet.scrollTop > 0 || e.target.closest('input[type=range]')) return;
    y0 = e.touches[0].clientY; dy = 0; t0 = Date.now(); dragging = false;
  }, { passive: true });
  sheet.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = e.touches[0].clientY - y0;
    if (!dragging) {
      if (dy < -6) { y0 = null; return; } // derulare normală în sus
      if (dy < 8) return;
      dragging = true;
      sheet.style.transition = 'none';
    }
    e.preventDefault(); // fără derulare și fără reîncărcarea paginii
    sheet.style.transform = `translateY(${Math.max(0, dy)}px)`;
  }, { passive: false });
  const end = () => {
    if (y0 == null) return;
    y0 = null;
    if (!dragging) return;
    dragging = false;
    const fast = dy > 50 && Date.now() - t0 < 250;
    sheet.style.transition = 'transform .18s ease';
    if (fast || dy > Math.min(140, sheet.offsetHeight * 0.25)) {
      sheet.style.transform = 'translateY(100%)';
      setTimeout(() => { dismissSheet(); sheet.style.transform = ''; sheet.style.transition = ''; }, 170);
    } else {
      sheet.style.transform = '';
      setTimeout(() => { sheet.style.transition = ''; }, 200);
    }
  };
  sheet.addEventListener('touchend', end);
  sheet.addEventListener('touchcancel', end);
})();

const loading = (text) => h('div', { class: 'loading' }, h('div', { class: 'spinner' }), text);
const errorBox = (e) => h('div', { class: 'error' }, '⚠️ ' + (e?.message || e));

function chipGroup(container, options, selected, { multi = false, max = 99, onChange, render } = {}) {
  let sel = multi ? new Set(selected || []) : selected;
  const draw = () => {
    container.replaceChildren(...options.map((o) => {
      const active = multi ? sel.has(o.id) : sel === o.id;
      return h('button', {
        class: 'chip' + (active ? ' active' : '') + (render ? ' color-chip' : ''),
        type: 'button',
        onclick: () => {
          if (multi) {
            if (sel.has(o.id)) sel.delete(o.id);
            else { if (sel.size >= max) return toast(`Maxim ${max}`); sel.add(o.id); }
          } else sel = o.id;
          draw();
          onChange?.(multi ? [...sel] : sel);
        },
      }, render ? render(o) : o.label);
    }));
  };
  draw();
  return { get: () => (multi ? [...sel] : sel), set: (v) => { sel = multi ? new Set(v) : v; draw(); } };
}

const colorDot = (c) => h('span', { class: 'dot' + (c.id === 'multicolor' ? ' multi' : ''), style: c.hex ? `background:${c.hex}` : null });

// ---------------------------------------------------------------- stare
const state = {
  items: [],
  urls: new Map(),
  filter: 'all',
  city: LS.get('gm_city', weather.DEFAULT_CITY),
  forecast: [],
  anchors: [],
  outfitStyle: LS.get('gm_outfit_style', 'casual'),
  outfitDay: 0,
  inspoGiven: [],
  inspoStyle: 'casual',
  inspoDay: 0,
  week: LS.get('gm_week', null),
  weekdayStyle: LS.get('gm_weekday_style', 'office'),
  weekendStyle: LS.get('gm_weekend_style', 'casual'),
  gender: LS.get('gm_gender', 'unisex'),
  budget: LS.get('gm_budget', ''),
  saved: [],
};

const itemById = (id) => state.items.find((i) => i.id === id);
function thumbUrl(item) {
  if (!item) return '';
  if (!state.urls.has(item.id)) state.urls.set(item.id, URL.createObjectURL(item.thumb || item.img));
  return state.urls.get(item.id);
}
function forgetUrl(id) {
  const u = state.urls.get(id);
  if (u) URL.revokeObjectURL(u);
  state.urls.delete(id);
}
const itemLabel = (i) => i.name || CAT[i.category]?.label || 'Articol';

// ---------------------------------------------------------------- imagini
async function decodeImage(file) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* fallback */ }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  await img.decode();
  URL.revokeObjectURL(url);
  return img;
}

function toBlob(src, max, quality) {
  const w0 = src.width, h0 = src.height;
  const k = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.round(w0 * k);
  c.height = Math.round(h0 * k);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob(res, 'image/jpeg', quality));
}

// Culoarea dominantă (sugestie): pixelii din centru, minus culoarea fundalului de la margini.
function guessColors(src) {
  const S = 48;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0, S, S);
  const data = ctx.getImageData(0, 0, S, S).data;
  const palette = COLORS.filter((x) => x.rgb && x.id !== 'auriu');
  const nearest = (r, g, b) => {
    let best = null, bd = Infinity;
    for (const p of palette) {
      const [pr, pg, pb] = p.rgb;
      const rm = (r + pr) / 2;
      const d = (2 + rm / 256) * (r - pr) ** 2 + 4 * (g - pg) ** 2 + (2 + (255 - rm) / 256) * (b - pb) ** 2;
      if (d < bd) { bd = d; best = p.id; }
    }
    return best;
  };
  const center = {}, border = {};
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      const id = nearest(data[i], data[i + 1], data[i + 2]);
      const edge = x < 4 || y < 4 || x >= S - 4 || y >= S - 4;
      const inner = x > S * 0.22 && x < S * 0.78 && y > S * 0.15 && y < S * 0.85;
      if (edge) border[id] = (border[id] || 0) + 1;
      if (inner) center[id] = (center[id] || 0) + 1;
    }
  }
  const bg = Object.entries(border).sort((a, b) => b[1] - a[1])[0]?.[0];
  const total = Object.values(center).reduce((a, b) => a + b, 0);
  const ranked = Object.entries(center)
    .map(([id, n]) => [id, id === bg ? n * 0.35 : n])
    .sort((a, b) => b[1] - a[1]);
  const out = [ranked[0][0]];
  if (ranked[1] && ranked[1][1] / total > 0.22) out.push(ranked[1][0]);
  return out;
}

// ---------------------------------------------------------------- navigare
const views = ['wardrobe', 'outfit', 'week', 'inspo', 'settings'];
function show(view, { fromHistory = false } = {}) {
  currentView = view;
  if (!fromHistory) syncTabHistory(view);
  for (const v of views) $('#view-' + v).hidden = v !== view;
  document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  window.scrollTo(0, 0);
  if (view === 'outfit') renderOutfitView();
  if (view === 'week') renderWeekView();
  if (view === 'inspo') renderInspoView();
  if (view === 'settings') renderSettings();
}
document.querySelectorAll('.tabbar button').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));
$('#weatherChip').addEventListener('click', () => show('settings'));

// ---------------------------------------------------------------- vreme
function dayLabel(i) {
  const d = state.forecast[i];
  if (i === 0) return 'Azi';
  if (i === 1) return 'Mâine';
  return d ? DAY_NAMES[new Date(d.date + 'T12:00').getDay()] : `Ziua ${i + 1}`;
}
function dayOptions() {
  if (!state.forecast.length) return [{ id: 0, label: 'Azi (fără vreme)' }];
  return state.forecast.map((d, i) => ({ id: i, label: `${dayLabel(i)} ${weather.describe(d.code).em} ${d.tmax}°` }));
}

async function loadWeather(force = false) {
  try {
    state.forecast = await weather.getForecast(state.city, { force });
    const d = state.forecast[0];
    $('#weatherChip').textContent = `${weather.describe(d.code).em} ${d.tmax}° · ${state.city.name}`;
  } catch (e) {
    state.forecast = [];
    $('#weatherChip').textContent = '🌡️ fără vreme';
  }
}

// ---------------------------------------------------------------- GARDEROBĂ
function renderWardrobe() {
  const counts = {};
  for (const i of state.items) counts[i.category] = (counts[i.category] || 0) + 1;
  const opts = [{ id: 'all', label: 'Toate', n: state.items.length },
    ...CATEGORIES.filter((c) => counts[c.id]).map((c) => ({ id: c.id, label: `${c.icon} ${c.label}`, n: counts[c.id] }))];
  if (state.filter !== 'all' && !counts[state.filter]) state.filter = 'all';
  $('#catFilter').replaceChildren(...opts.map((o) => h('button', {
    class: 'chip' + (state.filter === o.id ? ' active' : ''),
    onclick: () => { state.filter = o.id; renderWardrobe(); },
  }, o.label, h('span', { class: 'count' }, o.n))));

  const list = state.items.filter((i) => state.filter === 'all' || i.category === state.filter);
  $('#wardrobeEmpty').hidden = state.items.length > 0;
  $('#itemGrid').replaceChildren(...list.map((i) => itemTile(i, () => openItemEditor(i), false, () => confirmDelete(i))));
}

function itemTile(item, onclick, selected = false, onLongPress = null) {
  const tile = h('button', { class: 'item-tile' + (selected ? ' selected' : ''), onclick, type: 'button' },
    h('img', { src: thumbUrl(item), alt: itemLabel(item), loading: 'lazy', draggable: 'false' }),
    h('div', { class: 'cap' }, itemLabel(item)));
  if (onLongPress) addLongPress(tile, onLongPress);
  return tile;
}

// Apăsare lungă (~0,5 s) fără să miști degetul; anulează click-ul care urmează.
function addLongPress(el, handler, ms = 500) {
  let timer = null, fired = false, x0 = 0, y0 = 0;
  const cancel = () => { clearTimeout(timer); timer = null; el.classList.remove('pressing'); };
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    fired = false; x0 = e.clientX; y0 = e.clientY;
    el.classList.add('pressing');
    timer = setTimeout(() => {
      timer = null; fired = true;
      el.classList.remove('pressing');
      navigator.vibrate?.(30);
      handler();
    }, ms);
  });
  el.addEventListener('pointermove', (e) => { if (timer && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) cancel(); });
  el.addEventListener('pointerup', cancel);
  el.addEventListener('pointercancel', cancel); // derulare
  el.addEventListener('pointerleave', cancel);
  el.addEventListener('contextmenu', (e) => e.preventDefault()); // fără meniul „Salvează imaginea” al Android
  el.addEventListener('click', (e) => { if (fired) { e.preventDefault(); e.stopImmediatePropagation(); fired = false; } }, true);
}

async function deleteItem(item) {
  await db.del('items', item.id);
  state.items = state.items.filter((x) => x.id !== item.id);
  forgetUrl(item.id);
  renderWardrobe();
}

function confirmDelete(item) {
  openSheet(h('div', {},
    h('div', { class: 'del-confirm' },
      h('img', { src: thumbUrl(item), alt: '' }),
      h('div', {}, h('h3', {}, 'Ștergi articolul?'), h('p', { class: 'muted small' }, itemLabel(item)))),
    h('div', { class: 'sheet-actions' },
      h('button', { class: 'btn ghost', onclick: closeSheet }, 'Renunță'),
      h('button', { class: 'btn danger-solid', onclick: async () => { closeSheet(); await deleteItem(item); toast('Șters din garderobă'); } }, 'Șterge'))));
}

$('#addBtn').addEventListener('click', () => {
  openSheet(h('div', {},
    h('h3', {}, 'Adaugă haine'),
    h('p', { class: 'muted small' }, 'Sfat: fotografiază piesa pe un fundal simplu, întinsă sau pe umeraș.'),
    h('div', { class: 'sheet-actions' },
      h('button', { class: 'btn primary', onclick: () => { closeSheet(); $('#cameraInput').click(); } }, '📷 Fă o poză'),
      h('button', { class: 'btn', onclick: () => { closeSheet(); $('#fileInput').click(); } }, '🖼️ Din galerie')),
  ));
});

async function handleFiles(files) {
  const queue = [...files].filter((f) => f.type.startsWith('image/'));
  for (let k = 0; k < queue.length; k++) {
    let item;
    try {
      const src = await decodeImage(queue[k]);
      const [img, thumb] = await Promise.all([toBlob(src, 1024, 0.85), toBlob(src, 360, 0.8)]);
      item = {
        id: db.uid(), name: '', category: state.filter !== 'all' ? state.filter : 'tricouri',
        colors: guessColors(src), styles: ['casual'], warmth: 3, img, thumb, created: Date.now(),
      };
    } catch (e) {
      toast('Nu am putut citi poza ' + (k + 1));
      continue;
    }
    const saved = await openItemEditor(item, { isNew: true, progress: queue.length > 1 ? `${k + 1} din ${queue.length}` : null });
    if (saved === 'stop') break;
  }
}
$('#fileInput').addEventListener('change', (e) => { handleFiles(e.target.files); e.target.value = ''; });
$('#cameraInput').addEventListener('change', (e) => { handleFiles(e.target.files); e.target.value = ''; });

function openItemEditor(item, { isNew = false, progress = null } = {}) {
  return new Promise((resolve) => {
    const draft = { ...item, colors: [...(item.colors || [])], styles: [...(item.styles || [])] };
    const photoUrl = URL.createObjectURL(item.img);
    const nameIn = h('input', { class: 'input', value: draft.name || '', placeholder: 'ex: Cămașă albă de in' });
    const catSel = h('select', { class: 'input' }, CATEGORIES.map((c) => h('option', { value: c.id, selected: c.id === draft.category }, `${c.icon} ${c.label}`)));
    const colorBox = h('div', { class: 'chips' });
    const styleBox = h('div', { class: 'chips' });
    const warmthLbl = h('span', { class: 'warmth-label' });
    const warmthIn = h('input', { type: 'range', min: 1, max: 5, step: 1, value: draft.warmth || 3 });
    const setW = () => { warmthLbl.textContent = `${warmthIn.value} · ${WARMTH[warmthIn.value]}`; };
    warmthIn.addEventListener('input', setW);
    setW();
    const colors = chipGroup(colorBox, COLORS, draft.colors, { multi: true, max: 3, render: (c) => [colorDot(c), c.label] });
    const styles = chipGroup(styleBox, STYLES, draft.styles, { multi: true });
    const aiStatus = h('p', { class: 'small muted' });

    // croiala (pantaloni/blugi) și tipul încălțămintei — pentru „ce merge cu ce”
    const BOTTOMS = ['pantaloni', 'blugi', 'scurti', 'fuste', 'rochii'];
    const fitBox = h('div', { class: 'chips' });
    const shoeBox = h('div', { class: 'chips' });
    const fitWrap = h('div', {}, h('label', { class: 'lbl' }, 'Croială'), fitBox);
    const shoeWrap = h('div', {}, h('label', { class: 'lbl' }, 'Tip încălțăminte'), shoeBox);
    const matchBox = h('div', { class: 'match' });
    const matBox = h('div', { class: 'chips' });
    const materials = chipGroup(matBox, [{ id: null, label: 'Nu știu' }, ...MATERIALS], draft.material || materialOf(draft) || null);
    const fits = chipGroup(fitBox, FITS, draft.fit || (hasFit(draft.category) ? fitOf(draft) : null), { onChange: () => renderMatch() });
    const shoeTypes = chipGroup(shoeBox, SHOE_TYPES, draft.shoeType || shoeOf(draft), { onChange: () => renderMatch() });
    const updateKind = () => {
      fitWrap.hidden = !hasFit(catSel.value);
      shoeWrap.hidden = catSel.value !== 'pantofi';
      renderMatch();
    };
    catSel.addEventListener('change', updateKind);

    function renderMatch() {
      const it = collect();
      const isShoe = it.category === 'pantofi';
      const isBottom = BOTTOMS.includes(it.category);
      if (!isShoe && !isBottom) return matchBox.replaceChildren();
      const others = state.items.filter((o) => o.id !== it.id && (isShoe ? BOTTOMS.includes(o.category) : o.category === 'pantofi'));
      const head = h('label', { class: 'lbl' }, isShoe ? 'Cu ce merge din garderobă' : 'Cu ce încălțăminte merge');
      if (!others.length) {
        return matchBox.replaceChildren(head, h('p', { class: 'muted small' },
          isShoe ? 'Adaugă pantaloni, fuste sau rochii ca să vezi ce se potrivește.' : 'Adaugă încălțăminte în garderobă ca să vezi ce se potrivește.'));
      }
      const rows = others.map((o) => ({ o, r: isShoe ? bottomWithShoes(o, it) : bottomWithShoes(it, o) }))
        .sort((a, b) => (a.r.verdict === '?') - (b.r.verdict === '?') || b.r.score - a.r.score);
      const selfUnknown = isShoe ? !shoeOf(it) : !fitOf(it);
      matchBox.replaceChildren(head,
        selfUnknown
          ? h('p', { class: 'muted small' }, isShoe ? 'Alege mai sus tipul încălțămintei.' : 'Alege mai sus croiala pantalonilor.')
          : h('div', { class: 'match-list' }, rows.map(({ o, r }) => h('div', { class: 'match-row ' + r.verdict },
            h('img', { src: thumbUrl(o), alt: '' }),
            h('div', { class: 'match-text' }, h('div', { class: 'match-name' }, itemLabel(o)), h('div', { class: 'muted small' }, r.why)),
            h('span', { class: 'match-icon', title: r.verdict }, VERDICT_ICON[r.verdict])))));
    }

    const apply = (r) => {
      nameIn.value = r.name;
      catSel.value = r.category;
      colors.set(r.colors);
      styles.set(r.styles);
      warmthIn.value = r.warmth;
      setW();
      if (r.fit) fits.set(r.fit);
      if (r.shoeType) shoeTypes.set(r.shoeType);
      if (r.material) materials.set(r.material);
      updateKind();
    };

    const fillLocal = async () => {
      const busy = h('span', {}, local.isReady() ? 'Recunosc piesa…' : 'Descarc modelul (o singură dată)…');
      aiStatus.replaceChildren(h('div', { class: 'loading' }, h('div', { class: 'spinner' }), busy));
      try {
        const r = await local.tagItem(item.img, (p) => { busy.textContent = `Descarc modelul (o singură dată)… ${p}%`; });
        apply(r);
        aiStatus.textContent = r.confidence < 0.35
          ? '🔍 Recunoscut local, dar nesigur — verifică mai ales categoria.'
          : '🔍 Recunoscut local — verifică și ajustează dacă e cazul.';
      } catch (e) {
        aiStatus.replaceChildren(errorBox('Recunoașterea locală a eșuat: ' + (e?.message || e)));
      }
    };

    const fillAI = async () => {
      aiStatus.replaceChildren(loading('AI analizează poza…'));
      try {
        apply(await ai.tagItem(item.img));
        aiStatus.textContent = '✨ Completat de AI — verifică și ajustează dacă e cazul.';
      } catch (e) {
        aiStatus.replaceChildren(errorBox(e));
      }
    };

    const finish = (v) => { URL.revokeObjectURL(photoUrl); closeSheet(); resolve(v); };
    const collect = () => ({
      ...draft, name: nameIn.value.trim(), category: catSel.value,
      colors: colors.get(), styles: styles.get(), warmth: +warmthIn.value,
      fit: hasFit(catSel.value) ? fits.get() || null : null,
      shoeType: catSel.value === 'pantofi' ? shoeTypes.get() || null : null,
      material: materials.get() || null,
    });

    const save = async () => {
      const it = collect();
      await db.put('items', it);
      const idx = state.items.findIndex((x) => x.id === it.id);
      if (idx >= 0) state.items[idx] = it; else state.items.unshift(it);
      forgetUrl(it.id);
      renderWardrobe();
      toast(isNew ? 'Adăugat în garderobă' : 'Salvat');
      finish('saved');
    };

    const actions = isNew
      ? [h('button', { class: 'btn ghost', onclick: () => finish('skip') }, progress ? 'Sari peste' : 'Renunță'),
         h('button', { class: 'btn primary', onclick: save }, 'Salvează')]
      : [h('button', { class: 'btn danger', onclick: async () => {
            if (!confirm('Ștergi acest articol din garderobă?')) return;
            await deleteItem(item);
            finish('deleted');
          } }, 'Șterge'),
         h('button', { class: 'btn', onclick: async () => {
            await save();
            state.anchors = [item.id];
            show('outfit');
          } }, '✨ Outfit cu el'),
         h('button', { class: 'btn primary', onclick: save }, 'Salvează')];

    openSheet(h('div', {},
      progress && h('p', { class: 'muted small' }, `Articol ${progress}`),
      h('img', { class: 'sheet-photo', src: photoUrl, alt: '' }),
      h('div', { class: 'row wrap' },
        h('button', { class: 'btn small', onclick: fillLocal, title: local.isReady() ? '' : `Prima dată descarcă ~${local.MODEL_SIZE_MB} MB` },
          local.isReady() ? '🔍 Recunoaște automat' : `🔍 Recunoaște automat (descarcă ~${local.MODEL_SIZE_MB} MB)`),
        ai.hasKey() && h('button', { class: 'btn small', onclick: fillAI }, '✨ Cu Claude')),
      aiStatus,
      h('label', { class: 'lbl' }, 'Nume'), nameIn,
      h('label', { class: 'lbl' }, 'Categorie'), catSel,
      fitWrap, shoeWrap,
      h('label', { class: 'lbl' }, 'Culori (max. 3)'), colorBox,
      h('label', { class: 'lbl' }, 'Ocazii'), styleBox,
      h('label', { class: 'lbl' }, 'Cât de groasă / călduroasă'), warmthIn, warmthLbl,
      h('label', { class: 'lbl' }, 'Material (opțional)'), matBox,
      matchBox,
      h('div', { class: 'sheet-actions' }, actions),
    ), { onDismiss: () => { URL.revokeObjectURL(photoUrl); resolve('skip'); } });
    updateKind();
    const mode = autotagMode();
    if (isNew && mode === 'local' && local.isReady()) fillLocal();
    else if (isNew && mode === 'claude' && ai.hasKey()) fillAI();
  });
}

// Selector de haine (single / multi)
function pickItems({ multi = false, selected = [], title = 'Alege' } = {}) {
  return new Promise((resolve) => {
    if (!state.items.length) { toast('Adaugă întâi haine în garderobă'); return resolve(null); }
    const sel = new Set(selected);
    let filter = 'all';
    const chips = h('div', { class: 'chips scroll-x' });
    const grid = h('div', { class: 'grid' });
    const draw = () => {
      const present = new Set(state.items.map((i) => i.category));
      const opts = [{ id: 'all', label: 'Toate' }, ...CATEGORIES.filter((c) => present.has(c.id)).map((c) => ({ id: c.id, label: c.label }))];
      chips.replaceChildren(...opts.map((o) => h('button', { class: 'chip' + (o.id === filter ? ' active' : ''), onclick: () => { filter = o.id; draw(); } }, o.label)));
      grid.replaceChildren(...state.items.filter((i) => filter === 'all' || i.category === filter).map((i) => itemTile(i, () => {
        if (multi) { sel.has(i.id) ? sel.delete(i.id) : sel.add(i.id); draw(); }
        else { closeSheet(); resolve([i.id]); }
      }, sel.has(i.id))));
    };
    draw();
    openSheet(h('div', {},
      h('h3', {}, title), chips, h('div', { style: 'height:10px' }), grid,
      multi && h('div', { class: 'sheet-actions' },
        h('button', { class: 'btn primary', onclick: () => { closeSheet(); resolve([...sel]); } }, 'Gata'))),
    { onDismiss: () => resolve(null) });
  });
}

// ---------------------------------------------------------------- carduri outfit
function outfitCard(o, { title, day, onRegen, onRemove, onChoose, chooseLabel = 'Alege varianta asta' } = {}) {
  const tiles = o.itemIds.map(itemById).filter(Boolean).map((i) =>
    h('div', { class: 'oi' + (o.anchorIds?.includes(i.id) ? ' anchor' : '') },
      h('img', { src: thumbUrl(i), alt: itemLabel(i), loading: 'lazy' }),
      h('div', { class: 'cap' }, itemLabel(i))));
  for (const m of o.missing || []) tiles.push(h('div', { class: 'oi missing' }, `Lipsește: ${SLOT_LABEL[m] || m}`));

  const key = [...o.itemIds].sort().join('|');
  const isSaved = () => state.saved.some((s) => s.key === key);
  const heart = h('button', { class: 'icon-btn' + (isSaved() ? ' on' : ''), title: 'Salvează', onclick: async () => {
    if (isSaved()) {
      const s = state.saved.find((x) => x.key === key);
      await db.del('outfits', s.id);
      state.saved = state.saved.filter((x) => x !== s);
      toast('Scos de la salvate');
    } else {
      const s = { id: db.uid(), key, itemIds: o.itemIds, anchorIds: o.anchorIds || [], missing: o.missing || [], note: o.note, title: o.title || title, style: o.style, created: Date.now() };
      await db.put('outfits', s);
      state.saved.unshift(s);
      toast('Outfit salvat ❤');
    }
    heart.classList.toggle('on', isSaved());
    heart.textContent = isSaved() ? '❤' : '♡';
  } }, isSaved() ? '❤' : '♡');

  return h('div', { class: 'outfit' },
    h('div', { class: 'outfit-head' },
      h('div', {},
        h('div', { class: 'outfit-title' }, o.title || title || 'Outfit'),
        day && h('div', { class: 'day-wx' }, `${weather.describe(day.code).em} ${day.tmin}°…${day.tmax}° · ploaie ${day.precip}%`)),
      h('div', { class: 'outfit-actions' },
        onRegen && h('button', { class: 'icon-btn', title: `Alege din ${MAX_OPTIONS} variante`, onclick: onRegen }, '↻'),
        o.itemIds.length ? heart : null,
        onRemove && h('button', { class: 'icon-btn', title: 'Șterge', onclick: onRemove }, '🗑'))),
    tiles.length ? h('div', { class: 'outfit-items' }, tiles) : h('p', { class: 'muted small' }, 'Nu am găsit piese potrivite.'),
    o.note && h('div', { class: 'outfit-note' }, o.note),
    onChoose && h('button', { class: 'btn primary block', style: 'margin-top:10px', onclick: onChoose }, chooseLabel));
}

// ---------------------------------------------------------------- OUTFIT
let outfitStyleChips, outfitDayChips;
function renderOutfitView() {
  state.anchors = state.anchors.filter(itemById);
  $('#anchorPicked').replaceChildren(...state.anchors.map((id) => {
    const i = itemById(id);
    return h('div', { class: 'mini' }, h('img', { src: thumbUrl(i), alt: '' }),
      h('button', { class: 'x', onclick: () => { state.anchors = state.anchors.filter((x) => x !== id); renderOutfitView(); } }, '×'));
  }));
  $('#pickAnchorBtn').textContent = state.anchors.length ? 'Schimbă / adaugă articol' : 'Alege din garderobă';
  outfitStyleChips ||= chipGroup($('#outfitStyle'), STYLES, state.outfitStyle, { onChange: (v) => { state.outfitStyle = v; LS.set('gm_outfit_style', v); } });
  outfitDayChips = chipGroup($('#outfitDay'), dayOptions(), Math.min(state.outfitDay, Math.max(0, state.forecast.length - 1)), { onChange: (v) => { state.outfitDay = v; } });
  $('#outfitAI').checked = ai.hasKey() && LS.get('gm_ai_outfit', true);
  $('#outfitAI').disabled = !ai.hasKey();
  renderSaved();
}

$('#pickAnchorBtn').addEventListener('click', async () => {
  const ids = await pickItems({ multi: true, selected: state.anchors, title: 'Ce vrei să porți? (unul sau mai multe)' });
  if (ids) { state.anchors = ids; renderOutfitView(); }
});
$('#outfitAI').addEventListener('change', (e) => LS.set('gm_ai_outfit', e.target.checked));

document.querySelectorAll('#outfitSeg button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('#outfitSeg button').forEach((x) => x.classList.toggle('active', x === b));
  $('#outfitGen').hidden = b.dataset.seg !== 'gen';
  $('#outfitSaved').hidden = b.dataset.seg !== 'saved';
}));

$('#genOutfitsBtn').addEventListener('click', async () => {
  const out = $('#outfitResults');
  if (!state.items.length) return toast('Adaugă întâi haine în garderobă');
  const anchors = state.anchors.map(itemById).filter(Boolean);
  const day = state.forecast[state.outfitDay] || null;
  const style = state.outfitStyle;
  const useAI = $('#outfitAI').checked && ai.hasKey();
  const btn = $('#genOutfitsBtn');
  btn.disabled = true;
  out.replaceChildren(loading(useAI ? 'Stilistul AI compune outfituri…' : 'Combin hainele…'));
  try {
    let list;
    if (useAI) {
      try {
        list = (await ai.aiOutfits({ items: state.items, anchors, day, style, count: MAX_OPTIONS, gender: genderLabel() })).slice(0, MAX_OPTIONS);
      } catch (e) {
        out.replaceChildren(errorBox(e), h('p', { class: 'muted small' }, 'Am generat în schimb variante locale:'));
        list = generate({ items: state.items, anchors, day, style, count: MAX_OPTIONS });
        out.append(...list.map((o, i) => outfitCard(o, { title: `Varianta ${i + 1}` })));
        return;
      }
    } else {
      list = generate({ items: state.items, anchors, day, style, count: MAX_OPTIONS });
    }
    const head = h('p', { class: 'muted small' }, day ? `${dayLabel(state.outfitDay)} în ${state.city.name}: ${weather.summary(day)}` : 'Fără date meteo.');
    if (!list.length) out.replaceChildren(head, h('p', {}, 'Nu am găsit combinații. Adaugă mai multe haine (topuri, pantaloni, încălțăminte).'));
    else out.replaceChildren(head, ...list.map((o, i) => outfitCard(o, { title: `Varianta ${i + 1}` })));
  } finally {
    btn.disabled = false;
  }
});

function renderSaved() {
  const box = $('#outfitSaved');
  if (!state.saved.length) return box.replaceChildren(h('div', { class: 'empty' }, h('div', { class: 'empty-emoji' }, '❤'), h('p', { class: 'muted' }, 'Outfiturile salvate apar aici.')));
  box.replaceChildren(...state.saved.map((s) => outfitCard(s, {
    title: s.title || 'Outfit salvat',
    onRemove: async () => {
      await db.del('outfits', s.id);
      state.saved = state.saved.filter((x) => x !== s);
      renderSaved();
    },
  })));
}

// ---------------------------------------------------------------- SĂPTĂMÂNĂ
let weekdayChips, weekendChips;
const isWeekend = (d) => [0, 6].includes(new Date(d.date + 'T12:00').getDay());
const styleFor = (d) => (isWeekend(d) ? state.weekendStyle : state.weekdayStyle);

function renderWeekView() {
  $('#weekCity').textContent = state.city.name;
  $('#weekStrip').replaceChildren(...(state.forecast.length ? state.forecast : []).map((d) => {
    const wd = new Date(d.date + 'T12:00').getDay();
    return h('div', { class: 'wx-day' }, h('b', {}, DAY_SHORT[wd]), h('span', { class: 'em' }, weather.describe(d.code).em), `${d.tmin}°/${d.tmax}°`, h('div', { class: 'muted' }, `☔ ${d.precip}%`));
  }));
  if (!state.forecast.length) $('#weekStrip').append(h('p', { class: 'muted small' }, 'Prognoza nu e disponibilă (fără internet?).'));
  weekdayChips ||= chipGroup($('#weekdayStyle'), STYLES, state.weekdayStyle, { onChange: (v) => { state.weekdayStyle = v; LS.set('gm_weekday_style', v); refreshWeek(); } });
  weekendChips ||= chipGroup($('#weekendStyle'), STYLES, state.weekendStyle, { onChange: (v) => { state.weekendStyle = v; LS.set('gm_weekend_style', v); refreshWeek(); } });
  $('#weekAuto').checked = weekAuto();
  if (weekAuto()) ensureWeek();
  $('#weekAI').checked = ai.hasKey() && LS.get('gm_ai_week', false);
  $('#weekAI').disabled = !ai.hasKey();
  renderWeekPlan();
}
$('#weekAI').addEventListener('change', (e) => LS.set('gm_ai_week', e.target.checked));
$('#weekAuto').addEventListener('change', (e) => { LS.set('gm_week_auto', e.target.checked); if (e.target.checked) refreshWeek(); });

// ---- plan automat: mereu următoarele 7 zile, fără să apeși nimic
const weekAuto = () => LS.get('gm_week_auto', true);
const saveWeek = () => LS.set('gm_week', state.week);
const sameStyle = (p, d) => p.chosen || p.style === styleFor(d);

/**
 * Completează planul pentru următoarele 7 zile. Zilele deja planificate rămân neschimbate
 * (mai ales cele alese de tine), cu excepția celor cu haine șterse sau cu altă ocazie setată.
 * Folosește generatorul local (gratuit). Returnează câte zile au fost generate.
 */
function ensureWeek({ force = false } = {}) {
  if (!state.items.length) return 0;
  const days = weekDays();
  const old = force ? [] : state.week?.plan || [];
  const keep = new Map();
  for (const p of old) {
    const d = days.find((x) => x.date === p.date);
    if (!d || !p.itemIds.length || !p.itemIds.every(itemById) || !sameStyle(p, d)) continue;
    if (p.fakeWx && !d.fake && !p.chosen) continue; // generat fără prognoză, acum avem vremea reală
    keep.set(p.date, p);
  }
  const missing = days.filter((d) => !keep.has(d.date));
  const usage = {};
  for (const p of keep.values()) for (const id of p.itemIds) usage[id] = (usage[id] || 0) + 1;
  const fresh = missing.length ? weekPlan({ items: state.items, days: missing, styleFor, usage }) : [];
  for (const p of fresh) p.fakeWx = !!missing.find((d) => d.date === p.date)?.fake;
  const plan = days.map((d) => keep.get(d.date) || fresh.find((p) => p.date === d.date));
  state.week = { plan, days, city: state.city.name, created: state.week?.created || Date.now(), updated: Date.now() };
  saveWeek();
  return missing.length;
}
function refreshWeek() {
  if (weekAuto()) ensureWeek();
  renderWeekPlan();
}

// Alegere dintre maxim 5 variante pentru o zi (varianta curentă + alternative).
function chooseForDay(p) {
  const day = state.week.days.find((d) => d.date === p.date);
  const wx = day && !day.fake ? day : null;
  const usage = usageExcept(state.week.plan, p.date);
  const shown = new Set([[...p.itemIds].sort().join('|')]);
  const pick = (o) => {
    Object.assign(p, o, { title: undefined, chosen: true, fakeWx: !!day?.fake });
    saveWeek();
    closeSheet();
    renderWeekPlan();
    toast('Ales ✓');
  };
  const draw = () => {
    const alts = generate({ items: state.items, day: wx, style: p.style, count: MAX_OPTIONS - 1, usage, avoidKeys: shown });
    alts.forEach((o) => shown.add([...o.itemIds].sort().join('|')));
    const wd = new Date(p.date + 'T12:00');
    openSheet(h('div', {},
      h('h3', {}, `${DAY_NAMES[wd.getDay()]} · alege din ${alts.length + 1} variante`),
      wx && h('p', { class: 'muted small' }, weather.summary(wx)),
      outfitCard(p, { title: 'Varianta actuală', onChoose: closeSheet, chooseLabel: 'Păstrează varianta actuală' }),
      ...alts.map((o, i) => outfitCard(o, { title: `Varianta ${i + 2}`, onChoose: () => pick(o) })),
      alts.length
        ? h('button', { class: 'btn block', onclick: draw }, `Alte ${MAX_OPTIONS - 1} variante`)
        : h('p', { class: 'muted small' }, 'Nu mai am alte combinații — adaugă mai multe haine.')));
  };
  draw();
}

function weekDays() {
  if (state.forecast.length) return state.forecast;
  // fără prognoză: 7 zile fără vreme
  return [...Array(7)].map((_, i) => {
    const d = new Date(Date.now() + i * 864e5);
    return { date: d.toISOString().slice(0, 10), code: 2, tmax: 18, tmin: 10, feelMax: 18, feelMin: 10, precip: 0, wind: 0, fake: true };
  });
}

$('#genWeekBtn').addEventListener('click', async () => {
  if (!state.items.length) return toast('Adaugă întâi haine în garderobă');
  const box = $('#weekResults');
  const days = weekDays();
  const btn = $('#genWeekBtn');
  btn.disabled = true;
  const useAI = $('#weekAI').checked && ai.hasKey();
  box.replaceChildren(loading(useAI ? 'AI planifică săptămâna…' : 'Planific săptămâna…'));
  try {
    if (useAI) {
      try {
        const plan = await ai.aiWeek({ items: state.items, days, styleFor, gender: genderLabel() });
        state.week = { plan, days, city: state.city.name, created: Date.now() };
        saveWeek();
      } catch (e) { toast(e.message, 4000); ensureWeek({ force: true }); }
    } else {
      ensureWeek({ force: true });
    }
    renderWeekPlan();
  } finally {
    btn.disabled = false;
  }
});

function renderWeekPlan() {
  const box = $('#weekResults');
  if (!state.week) return box.replaceChildren();
  const { plan, days } = state.week;
  const today = new Date().toISOString().slice(0, 10);
  const stale = !weekAuto() && plan.length && plan[plan.length - 1].date < today;
  box.replaceChildren(
    ...(stale ? [h('p', { class: 'muted small' }, 'Planul acesta e dintr-o săptămână trecută — generează unul nou.')] : []),
    ...(weekAuto() ? [h('p', { class: 'muted small' }, `📅 Planul se completează automat pentru următoarele 7 zile. Apasă ↻ la o zi ca să alegi din ${MAX_OPTIONS} variante.`)] : []),
    ...plan.filter((p) => !weekAuto() || p.date >= today).map((p) => {
      const day = days.find((d) => d.date === p.date);
      const wd = new Date(p.date + 'T12:00');
      const title = `${DAY_NAMES[wd.getDay()]} ${wd.getDate()}.${String(wd.getMonth() + 1).padStart(2, '0')} · ${STYLE[p.style]?.label || ''}${p.chosen ? ' · ales de tine' : ''}`;
      return outfitCard(p, {
        title,
        day: day && !day.fake ? day : null,
        onRegen: () => chooseForDay(p),
      });
    }));
}

// ---------------------------------------------------------------- INTERNET
let inspoStyleChips, inspoDayChips;
function renderInspoView() {
  $('#inspoPicked').replaceChildren(...state.inspoGiven.map((g, idx) => {
    const remove = h('button', { class: 'x', onclick: () => { state.inspoGiven.splice(idx, 1); renderInspoView(); } }, '×');
    if (g.itemId) return h('div', { class: 'mini' }, h('img', { src: thumbUrl(itemById(g.itemId)), alt: '' }), remove);
    if (g.url) return h('div', { class: 'mini' }, h('img', { src: g.url, alt: '' }), remove);
    return h('div', { class: 'mini text' }, g.text, remove);
  }));
  inspoStyleChips ||= chipGroup($('#inspoStyle'), STYLES, state.inspoStyle, { onChange: (v) => { state.inspoStyle = v; } });
  inspoDayChips = chipGroup($('#inspoDay'), dayOptions(), Math.min(state.inspoDay, Math.max(0, state.forecast.length - 1)), { onChange: (v) => { state.inspoDay = v; } });
  $('#inspoHint').textContent = ai.hasKey()
    ? 'Cu AI: caută produse reale online (durează ~1 minut).'
    : 'Fără cheie AI primești sugestii de piese + linkuri de căutare în magazine. Adaugă o cheie în Setări pentru produse concrete.';
}

$('#inspoFromWardrobe').addEventListener('click', async () => {
  const current = state.inspoGiven.filter((g) => g.itemId).map((g) => g.itemId);
  const ids = await pickItems({ multi: true, selected: current, title: 'Alege articolele' });
  if (!ids) return;
  state.inspoGiven = [...state.inspoGiven.filter((g) => !g.itemId), ...ids.map((id) => ({ itemId: id }))];
  renderInspoView();
});
$('#inspoPhotoBtn').addEventListener('click', () => $('#inspoPhotoInput').click());
$('#inspoPhotoInput').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  const src = await decodeImage(f);
  const img = await toBlob(src, 1024, 0.85);
  state.inspoGiven.push({ img, url: URL.createObjectURL(img), colors: guessColors(src) });
  renderInspoView();
});

const genderLabel = () => GENDERS.find((g) => g.id === state.gender)?.label;

// Pentru o descriere text: ce fel de piesă e și ce culori are (fără diacritice, după cuvinte-cheie).
const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const TEXT_SLOTS = [
  ['onepiece', /rochi|salopet/], ['outer', /geac|palton|jachet|sacou|blazer|trench|parka|pufoaica/],
  ['mid', /pulover|hanorac|cardigan|helanc|vesta/], ['shoes', /pantof|ghet|adidas|sneaker|cizm|sandal|botin|mocasin|teniș|tenisi/],
  ['bottom', /fust|pantalon|blug|jeans|colant|short/], ['accessory', /geant|esarf|fular|curea|palarie|sapca|caciul|rucsac|bijuter|ceas/],
  ['top', /bluz|tricou|camas|top|maieu|body/],
];
const COLOR_WORDS = { negru: /negr/, alb: /\balb/, gri: /\bgri/, bej: /bej|crem|camel|nud/, maro: /maro|ciocolat/, bleumarin: /bleumarin|navy/,
  denim: /denim/, kaki: /kaki|olive|oliv/, albastru: /albastr/, bleu: /\bbleu\b|bleu /, verde: /verde|verzi|smarald|mint/, turcoaz: /turcoaz/,
  rosu: /rosu|rosi|rosie/, bordo: /bordo|visiniu/, roz: /\broz|fucsia|pudra/, mov: /\bmov|lila|lavand/, galben: /galben|mustar/,
  portocaliu: /portocal|caramiziu/, auriu: /auri|argint/, multicolor: /imprimeu|floral|carouri|dungi|buline|multicolor/ };
function parseText(text) {
  const t = plain(text);
  const slot = TEXT_SLOTS.find(([, re]) => re.test(t))?.[0] || null;
  const colors = Object.entries(COLOR_WORDS).filter(([, re]) => re.test(t)).map(([c]) => c);
  return { slot, colors };
}

function searchTerm(slot, n, style) {
  const cold = n.t < 6;
  const map = {
    top: style === 'office' || style === 'elegant' ? 'camasa' : style === 'sport' ? 'tricou sport' : 'bluza',
    mid: 'pulover',
    bottom: style === 'office' || style === 'elegant' ? 'pantaloni eleganti' : style === 'vintage' ? 'pantaloni evazati' : 'pantaloni',
    shoes: cold ? 'ghete' : style === 'elegant' ? 'pantofi eleganti' : style === 'sport' ? 'adidasi' : style === 'vintage' ? 'mocasini' : 'sneakers',
    outer: cold ? (style === 'vintage' ? 'palton' : 'geaca de iarna') : style === 'office' ? 'sacou' : style === 'vintage' ? 'geaca de piele' : 'jacheta',
    accessory: cold ? 'fular' : 'geanta',
    onepiece: 'rochie',
  };
  return map[slot];
}

function shopLinks(q, vintage = false) {
  const e = encodeURIComponent(q);
  if (vintage) return h('div', { class: 'links' },
    h('a', { href: `https://www.vinted.ro/catalog?search_text=${e}`, target: '_blank', rel: 'noopener' }, 'Vinted'),
    h('a', { href: `https://www.olx.ro/oferte/q-${q.trim().replace(/\s+/g, '-')}/`, target: '_blank', rel: 'noopener' }, 'OLX'),
    h('a', { href: `https://www.google.com/search?tbm=shop&q=${e}`, target: '_blank', rel: 'noopener' }, 'Google Shopping'));
  return h('div', { class: 'links' },
    h('a', { href: `https://www.google.com/search?tbm=shop&q=${e}`, target: '_blank', rel: 'noopener' }, 'Google Shopping'),
    h('a', { href: `https://www.emag.ro/search/${e}`, target: '_blank', rel: 'noopener' }, 'eMAG'),
    h('a', { href: `https://www.zalando.ro/catalog/?q=${e}`, target: '_blank', rel: 'noopener' }, 'Zalando'));
}

$('#genInspoBtn').addEventListener('click', async () => {
  const text = $('#inspoText').value.trim();
  const given = [...state.inspoGiven];
  if (text) given.push({ text });
  if (!given.length) return toast('Alege sau descrie cel puțin un articol');
  const day = state.forecast[state.inspoDay] || null;
  const style = state.inspoStyle;
  const box = $('#inspoResults');
  const btn = $('#genInspoBtn');
  btn.disabled = true;

  // ce piese avem deja
  const givenItems = given.map((g) => (g.itemId ? itemById(g.itemId) : null)).filter(Boolean);
  const givenRow = h('div', { class: 'picked' }, given.map((g) =>
    g.itemId ? h('div', { class: 'mini' }, h('img', { src: thumbUrl(itemById(g.itemId)), alt: '' }))
      : g.url ? h('div', { class: 'mini' }, h('img', { src: g.url, alt: '' }))
      : h('div', { class: 'mini text' }, g.text)));

  try {
    if (ai.hasKey()) {
      box.replaceChildren(loading('Caut produse în magazinele online… (poate dura 1-2 minute)'));
      const aiGiven = given.map((g) => {
        if (g.itemId) {
          const it = itemById(g.itemId);
          return { img: it.img, text: `${itemLabel(it)} (${CAT[it.category]?.label}, culori: ${(it.colors || []).map((c) => COLOR[c]?.label).join(', ')})` };
        }
        return g;
      });
      try {
        const res = await ai.aiInternet({ given: aiGiven, day, style, gender: genderLabel(), budget: state.budget });
        box.replaceChildren(...res.map((o, i) => h('div', { class: 'outfit' },
          h('div', { class: 'outfit-title' }, o.title || `Outfit ${i + 1}`),
          h('div', { style: 'margin:8px 0' }, givenRow.cloneNode(true)),
          o.note && h('div', { class: 'outfit-note' }, o.note),
          h('div', { class: 'products' }, o.products.map((p) => h('a', { class: 'product', href: p.url, target: '_blank', rel: 'noopener' },
            h('div', {},
              h('div', { class: 'pslot' }, p.slot || ''),
              h('div', { class: 'pname' }, p.nume || 'Produs'),
              h('div', { class: 'pmeta' }, [p.magazin, p.pret].filter(Boolean).join(' · ')))))))));
        if (!res.length) box.replaceChildren(h('p', {}, 'Nu am găsit rezultate. Încearcă din nou.'));
        return;
      } catch (e) {
        box.replaceChildren(errorBox(e), h('p', { class: 'muted small' }, 'Îți arăt în schimb sugestii cu linkuri de căutare:'));
      }
    } else {
      box.replaceChildren();
    }

    // Mod fără AI: piesele lipsă + palete de culori + linkuri de căutare
    const parsed = given.filter((g) => g.text).map((g) => parseText(g.text));
    const slots = [...givenItems.map(slotOf), ...parsed.map((p) => p.slot).filter(Boolean)];
    const colors = [...givenItems.flatMap((i) => i.colors || []), ...given.flatMap((g) => g.colors || []), ...parsed.flatMap((p) => p.colors)];
    const sug = complementSuggestions(slots, colors, day, style);
    const gWord = state.gender === 'femei' ? 'dama' : state.gender === 'barbati' ? 'barbati' : '';
    const descr = [...givenItems.map(itemLabel), text].filter(Boolean).join(' + ');
    box.append(...sug.palettes.slice(0, 3).map((pal, i) => h('div', { class: 'outfit' },
      h('div', { class: 'outfit-title' }, `Idee ${i + 1}: ${pal.map((c) => COLOR[c].label.toLowerCase()).join(' + ')}`),
      h('div', { style: 'margin:8px 0' }, givenRow.cloneNode(true)),
      h('div', { class: 'products' }, sug.want.map((slot, k) => {
        const color = pal[k % pal.length];
        const term = searchTerm(slot, sug.needs, style);
        const colorWord = plain(COLOR[color].label.split(' ')[0]);
        const vintage = style === 'vintage';
        const q = [term, gWord, colorWord, vintage && 'vintage'].filter(Boolean).join(' ');
        return h('div', { class: 'product' }, h('div', {},
          h('div', { class: 'pslot' }, SLOT_LABEL[slot]),
          h('div', { class: 'pname color-chip' }, colorDot(COLOR[color]), ` ${term} · ${COLOR[color].label.toLowerCase()}`),
          shopLinks(q, vintage)));
      })),
      descr && h('div', { class: 'links' }, h('a', {
        href: `https://www.pinterest.com/search/pins/?q=${encodeURIComponent((style === 'vintage' ? 'vintage outfit ' : 'outfit ') + descr)}`, target: '_blank', rel: 'noopener',
      }, '📌 Inspirație Pinterest')))));
  } finally {
    btn.disabled = false;
  }
});

// ---------------------------------------------------------------- SETĂRI
let genderChips, autotagChips;
const AUTOTAG_OPTS = [
  { id: 'local', label: '🔍 Local (gratuit, offline)' },
  { id: 'claude', label: '✨ Claude (necesită cheie)' },
  { id: 'off', label: 'Oprită' },
];
function renderLocalModel() {
  const ready = local.isReady();
  $('#localModelInfo').textContent = ready
    ? '✓ Modelul local e descărcat pe acest dispozitiv și merge fără internet.'
    : `Modul local folosește un model care rulează direct pe telefon. Se descarcă o singură dată (~${local.MODEL_SIZE_MB} MB, recomandat pe Wi-Fi). Funcționează cel mai bine cu o singură piesă în poză.`;
  $('#localModelBtn').hidden = ready;
}
$('#localModelBtn').addEventListener('click', async () => {
  const btn = $('#localModelBtn');
  const status = $('#localModelStatus');
  btn.disabled = true;
  status.replaceChildren(loading('Pornesc descărcarea…'));
  try {
    await local.load((p) => { status.replaceChildren(loading(`Descarc modelul… ${p}%`)); });
    status.textContent = '✓ Gata! Pozele noi vor fi recunoscute automat.';
    renderLocalModel();
  } catch (e) {
    status.replaceChildren(errorBox('Descărcarea a eșuat: ' + (e?.message || e)));
  } finally {
    btn.disabled = false;
  }
});

function renderSettings() {
  autotagChips ||= chipGroup($('#autotagChips'), AUTOTAG_OPTS, autotagMode(), { onChange: (v) => { LS.set('gm_autotag', v); } });
  renderLocalModel();
  $('#cityNow').textContent = `Acum: ${state.city.name}${state.city.admin ? ', ' + state.city.admin : ''}`;
  genderChips ||= chipGroup($('#genderChips'), GENDERS, state.gender, { onChange: (v) => { state.gender = v; LS.set('gm_gender', v); } });
  $('#budgetInput').value = state.budget || '';
  $('#apiKeyInput').value = '';
  $('#apiKeyInput').placeholder = ai.hasKey() ? '•••••• (cheie salvată)' : 'sk-ant-…';
  $('#keyStatus').textContent = ai.hasKey() ? '✓ Cheie salvată pe acest dispozitiv.' : 'Nicio cheie — funcțiile AI sunt oprite.';
  const counts = state.items.length;
  $('#statsLine').textContent = `${counts} articole în garderobă · ${state.saved.length} outfituri salvate.`;
}

$('#budgetInput').addEventListener('change', (e) => { state.budget = e.target.value; LS.set('gm_budget', e.target.value); });

async function setCity(c) {
  state.city = c;
  LS.set('gm_city', c);
  await loadWeather(true);
  renderSettings();
  $('#cityResults').replaceChildren();
  toast('Localitate: ' + c.name);
}

$('#citySearchBtn').addEventListener('click', async () => {
  const q = $('#citySearch').value.trim();
  if (!q) return;
  const box = $('#cityResults');
  box.replaceChildren(loading('Caut…'));
  try {
    const res = await weather.searchCity(q);
    box.replaceChildren(...(res.length ? res.map((c) => h('button', { class: 'city-opt', onclick: () => setCity(c) }, `${c.name}`, h('span', { class: 'muted' }, c.admin ? ` · ${c.admin}` : '')))
      : [h('p', { class: 'muted small' }, 'Nicio localitate găsită.')]));
  } catch (e) { box.replaceChildren(errorBox(e)); }
});
$('#citySearch').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#citySearchBtn').click(); });

$('#geoBtn').addEventListener('click', () => {
  if (!navigator.geolocation) return toast('Locația nu e disponibilă');
  navigator.geolocation.getCurrentPosition(
    async (p) => setCity(await weather.reverseCity(p.coords.latitude, p.coords.longitude)),
    () => toast('Nu am primit acces la locație'),
    { timeout: 15000, maximumAge: 600000 });
});

$('#saveKeyBtn').addEventListener('click', () => {
  const v = $('#apiKeyInput').value.trim();
  if (v) localStorage.setItem('gm_api_key', v);
  else if (confirm('Ștergi cheia salvată?')) localStorage.removeItem('gm_api_key');
  renderSettings();
});
$('#testKeyBtn').addEventListener('click', async () => {
  const s = $('#keyStatus');
  s.replaceChildren(loading('Testez…'));
  try { await ai.testKey(); s.textContent = '✓ Cheia funcționează.'; }
  catch (e) { s.replaceChildren(errorBox(e)); }
});

// Backup
const blobToDataUrl = (b) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });

$('#exportBtn').addEventListener('click', async () => {
  toast('Pregătesc backup-ul…');
  const items = await Promise.all(state.items.map(async (i) => ({ ...i, img: await blobToDataUrl(i.img), thumb: i.thumb ? await blobToDataUrl(i.thumb) : null })));
  const data = { app: 'garderoba-mea', version: 1, exported: new Date().toISOString(), items, outfits: state.saved };
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `garderoba-backup-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
});
$('#importBtn').addEventListener('click', () => $('#importInput').click());
$('#importInput').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (data.app !== 'garderoba-mea') throw new Error('Fișierul nu e un backup Garderoba Mea');
    let n = 0;
    for (const it of data.items || []) {
      const img = await (await fetch(it.img)).blob();
      const thumb = it.thumb ? await (await fetch(it.thumb)).blob() : img;
      await db.put('items', { ...it, img, thumb });
      n++;
    }
    for (const o of data.outfits || []) await db.put('outfits', o);
    await loadData();
    renderSettings();
    toast(`Importat: ${n} articole`);
  } catch (err) {
    toast('Import eșuat: ' + err.message, 4000);
  }
});

// ---------------------------------------------------------------- pornire
async function loadData() {
  state.items = (await db.getAll('items')).sort((a, b) => b.created - a.created);
  state.saved = (await db.getAll('outfits')).sort((a, b) => b.created - a.created);
  renderWardrobe();
}

(async () => {
  await loadData();
  await loadWeather();
  if (weekAuto()) {
    const hadPlan = !!state.week;
    const n = ensureWeek();
    if (n && hadPlan) toast(`📅 Am pregătit outfiturile și pentru ${n === 1 ? 'ziua nouă' : n + ' zile noi'}`);
    else if (n) toast('📅 Am pregătit outfiturile pentru următoarele 7 zile');
  }
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
