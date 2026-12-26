/* 3D World: the page's logic. */
import { World3D, buildBox, buildBooklet, buildCards, buildDice, buildBoard, buildOpenBooklet, buildTokens, tokenFaceCanvas, buildMeeples, buildFigurines, VIEWS } from './world-3d.js';
import * as P from './world-pdf.js';

const $ = id => document.getElementById(id);
const K = P.PT_TO_MM;
const FACES = [
  { id: 'front', label: 'Front', color: '#c2410c' }, { id: 'back', label: 'Back', color: '#1d4ed8' },
  { id: 'left', label: 'Left side', color: '#15803d' }, { id: 'right', label: 'Right side', color: '#a21caf' },
  { id: 'top', label: 'Top', color: '#b45309' }, { id: 'bottom', label: 'Bottom', color: '#0e7490' }
];
const NO_PDF = new Set(['dice', 'tokens', 'meeples', 'figurines']); // these can be made without a PDF
const PALETTE = ['#c1272d', '#1f5fbf', '#2f9e44', '#f2c230', '#1b1b1b', '#f2f2f2'];
const BG = { transparent: '#ffffff', white: '#ffffff', warm: '#efe9dc', grey: '#8b8f93', dark: '#15171a' };

const world = new World3D($('stage'), { onBg: v => { $('stage').className = 'stage bg-' + v; }, onSelect: n => sceneUi(n) });
window.__world = world; window.__lib = { buildBox, buildBooklet, buildCards, buildDice, buildBoard, buildOpenBooklet }; // handy for testing

const S = { product: 'box', info: null, r: null, rRaw: null, name: '', box: { w: 207, h: 207, d: 50, faces: {} }, cache: new Map(), token: 0, built: false, spin: false, lastSize: null, counts: {}, per: {}, active: 'box', slots: {}, spreads: [], slotFiles: {}, slotRot: {}, slotMap: {}, diceFaces: null, models: [] };

/* ---------------------------------------------------------------- helpers */
const busy = t => { $('busyText').textContent = t || 'Working…'; $('busy').classList.toggle('on', !!t); };
const note = (id, text, kind = '') => { const e = $(id); e.textContent = text; e.className = 'note ' + kind; };
const mm = r => ({ w: (r.x1 - r.x0) * K, h: (r.y1 - r.y0) * K });
const debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
const pageRect = (info, i) => { // trim box if the PDF has one, otherwise the whole page
  const pg = info.doc.getPage(i); const t = pg.getTrimBox(), m = pg.getCropBox ? pg.getCropBox() : pg.getMediaBox();
  const same = Math.abs(t.x - m.x) < 0.1 && Math.abs(t.y - m.y) < 0.1 && Math.abs(t.width - m.width) < 0.1 && Math.abs(t.height - m.height) < 0.1;
  const b = same ? m : t; return { x0: b.x, y0: b.y, x1: b.x + b.width, y1: b.y + b.height };
};
const parsePages = (txt, max) => {
  const out = []; for (const part of String(txt).split(/[,\s]+/).filter(Boolean)) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part); if (!m) continue; const a = +m[1], b = m[2] ? +m[2] : a;
    for (let i = Math.min(a, b); i <= Math.max(a, b) && i <= max; i++) if (i >= 1) out.push(i - 1);
  } return out;
};
const quality = () => +$('quality').value;

/* ---------------------------------------------------------------- opening a PDF */
async function loadFile(file, fromSlots = false) {
  if (!file) return;
  busy('Reading ' + file.name);
  try {
    S.cache.clear(); S.name = file.name.replace(/\.pdf$/i, ''); if (!fromSlots) { S.slotFiles[S.product] = {}; S.diceFaces = null; S.altPages = null; mapHist.undo.length = mapHist.redo.length = 0; }
    S.info = await P.openPdf(file, busy);
    detectTemplate(S.info);
    S.r = null; S.rRaw = null; await ensureRenderer();
    $('dropHint').textContent = file.name + ' · ' + S.info.pages.length + ' page' + (S.info.pages.length === 1 ? '' : 's') + '. Drop another PDF to replace it.';
    fillPageSelects();
    if (fromSlots) assignFromSlots(); else { if (S.product === 'box') { autoAssign(); $('advBox').open = true; } else note('pdfNote', ''); }
    syncRemove(); renderSlots(); await rebuild(true);
  } catch (e) { console.error(e); note('pdfNote', 'Could not read that PDF: ' + (e.message || e), 'bad'); busy(''); }
}
async function ensureRenderer() {
  const hide = $('hideDie').checked ? ['cut', 'bleed', 'safety', 'guide'] : [];
  const key = hide.join();
  if (S.r && S.rKey === key) return;
  busy('Preparing the artwork'); S.r = await P.openRenderer(S.info, hide); S.rKey = key; S.cache.clear();
}
async function ensureRaw() {
  if (S.rRaw) return S.rRaw; const pdfjs = await P.getPdfJs(); S.rRaw = await pdfjs.getDocument({ data: S.info.bytes.slice() }).promise; return S.rRaw;
}

/* A template made by "Download panel template" carries its sizes, so it can be read back. */
function detectTemplate(info) {
  try {
    const m = /PW-PANELS W=([\d.]+);H=([\d.]+);D=([\d.]+)/.exec(info.doc.getSubject() || ''); if (!m) return;
    const [W, H, D] = [+m[1], +m[2], +m[3]], M = 40, pt = v => v / K;
    const front = { x0: pt(M + D), y0: pt(M + D), x1: pt(M + D + W), y1: pt(M + D + H) };
    info.pages[0].detect = { arms: 4, front, left: { x0: pt(M), x1: pt(M + D), y0: front.y0, y1: front.y1 }, right: { x0: front.x1, x1: pt(M + D + W + D), y0: front.y0, y1: front.y1 }, bottom: { x0: front.x0, x1: front.x1, y0: pt(M), y1: front.y0 }, top: { x0: front.x0, x1: front.x1, y0: front.y1, y1: pt(M + D + H + D) } };
    if (info.pages[1]) info.pages[1].detect = { arms: 0, front: { x0: pt(M), y0: pt(M), x1: pt(M + W), y1: pt(M + H) } };
    info.fromTemplate = true;
  } catch (e) { /* not a template */ }
}

/* ---------------------------------------------------------------- box: which part of which page is which face */
function autoAssign() {
  const info = S.info, pages = info.pages, faces = {}; const b = S.box;
  const lid = pages.findIndex(p => p.detect && p.detect.arms >= 3);
  let msg = '', kind = '';
  if (lid >= 0) {
    const d = pages[lid].detect; faces.front = { page: lid, rect: d.front, rot: 0 };
    for (const k of ['left', 'right', 'top', 'bottom']) if (d[k]) faces[k] = { page: lid, rect: d[k], rot: 0 };
    const f = mm(d.front); const depths = []; if (d.left) depths.push(mm(d.left).w); if (d.right) depths.push(mm(d.right).w); if (d.top) depths.push(mm(d.top).h); if (d.bottom) depths.push(mm(d.bottom).h);
    b.w = round1(f.w); b.h = round1(f.h); b.d = round1(depths.length ? depths.reduce((x, y) => x + y, 0) / depths.length : 30);
    const back = pages.findIndex((p, i) => i !== lid && p.detect && p.detect.front);
    if (back >= 0) faces.back = { page: back, rect: pages[back].detect.front, rot: 0 };
    msg = (info.fromTemplate ? 'Panel template found. ' : 'Dieline found. ') + 'Front ' + b.w + ' × ' + b.h + ' mm, depth ' + b.d + ' mm' + (back >= 0 ? ', back from page ' + (back + 1) + '.' : '. There is no back panel on another page, so the back is plain card.');
    kind = 'good';
  } else {
    faces.front = { page: 0, rect: pageRect(info, 0), rot: 0 }; const f = mm(faces.front.rect); b.w = round1(f.w); b.h = round1(f.h); b.d = 30;
    msg = 'No dieline found, so page 1 is used as the front. Use "Edit panels on the page" to mark the other faces, or set the sizes by hand.'; kind = 'warn';
  }
  b.faces = faces; writeDims(); renderFaceTable(); note('pdfNote', msg, kind);
}
const round1 = v => Math.round(v * 10) / 10;
function writeDims() { $('dw').value = S.box.w; $('dh').value = S.box.h; $('dd').value = S.box.d; }

function fillPageSelects() {
  const n = S.info.pages.length; const opt = (i, extra = '') => `<option value="${i}">Page ${i + 1}${extra}</option>`;
  const all = Array.from({ length: n }, (_, i) => opt(i)).join(''); const p = S.product;
  const r = pageRect(S.info, 0), f = mm(r);
  if (p === 'booklet') {
    $('bkFront').innerHTML = all; $('bkBack').innerHTML = all; $('bkBack').value = String(n - 1);
    $('bkKind').value = f.w / f.h > 1.25 ? 'spread' : 'single'; bookletSizes(); fillBooklet();
  } else if (p === 'cards') {
    $('cdBack').innerHTML = '<option value="-1">Plain white back</option>' + all; $('cdBack').value = n > 1 ? String(n - 1) : '-1';
    $('cdFronts').value = n > 1 ? '1-' + Math.min(5, n - 1) : '1'; $('cdW').value = round1(f.w); $('cdH').value = round1(f.h);
  } else if (p === 'tokens') {
    $('tkBack').innerHTML = '<option value="-1">Same as front</option>' + all; $('tkArt').value = 'pdf'; $('tkPages').value = '1';
  } else if (p === 'board') {
    $('bdPage').innerHTML = all; $('bdW').value = round1(f.w); $('bdH').value = round1(f.h);
  }
}
function bookletSizes() {
  const n = S.info.pages.length, f = mm(pageRect(S.info, 0)), spread = $('bkKind').value === 'spread';
  $('bkW').value = round1(spread ? f.w / 2 : f.w); $('bkH').value = round1(f.h); $('bkT').value = round1(Math.max(1, (spread ? n * 2 : n) * 0.1));
}
/* which pages sit on the left and right for each spread, as you turn through the booklet */
function fillBooklet() {
  const n = S.info.pages.length, kind = $('bkKind').value, sp = [];
  if (kind === 'spread') { for (let i = 0; i < n; i++) sp.push({ page: i, label: 'Spread ' + (i + 1) + (i === 0 ? ' (first)' : '') }); }
  else {
    const lab = (L, R) => L >= 0 && R >= 0 ? `Pages ${L + 1}–${R + 1}` : `Page ${(L >= 0 ? L : R) + 1}`;
    if (n <= 1) sp.push({ L: -1, R: 0 }); else if (n === 2) sp.push({ L: 0, R: 1 });
    else for (let i = 1; i <= n - 2; i += 2) sp.push({ L: i, R: i + 1 < n ? i + 1 : -1 });
    sp.forEach(x => x.label = lab(x.L, x.R));
  }
  S.spreads = sp; $('bkSpread').innerHTML = sp.map((x, i) => `<option value="${i}">${x.label}</option>`).join('');
  const pages = '<option value="-1">Blank page</option>' + Array.from({ length: n }, (_, i) => `<option value="${i}">Page ${i + 1}</option>`).join('');
  $('bkL').innerHTML = pages; $('bkR').innerHTML = pages; $('bkLRrow').hidden = $('bkRRow').hidden = kind === 'spread'; applySpread();
}
function applySpread() { const x = S.spreads[+$('bkSpread').value || 0]; if (x && x.L !== undefined) { $('bkL').value = String(x.L); $('bkR').value = String(x.R); } }
function turnBooklet(d) { const sel = $('bkSpread'), i = Math.max(0, Math.min(S.spreads.length - 1, (+sel.value || 0) + d)); if (i === +sel.value) return; sel.value = String(i); applySpread(); rebuildSoon(); }
$('bkSpread').addEventListener('change', () => { applySpread(); rebuildSoon(); });
$('bkPrev').addEventListener('click', () => turnBooklet(-1)); $('bkNext').addEventListener('click', () => turnBooklet(1));
$('bkKind').addEventListener('change', () => { if (!S.info) return; bookletSizes(); fillBooklet(); rebuildSoon(); });
$('bkMode').addEventListener('change', () => { const open = $('bkMode').value === 'open'; $('bkOpenCtl').hidden = !open; $('bkClosedCtl').hidden = open; rebuildSoon(); });
window.addEventListener('keydown', e => { if (S.product !== 'booklet' || /input|select|textarea/i.test(e.target.tagName || '')) return; if (e.key === 'ArrowLeft') { turnBooklet(-1); e.preventDefault(); } else if (e.key === 'ArrowRight') { turnBooklet(1); e.preventDefault(); } });
$('bdPage').addEventListener('change', () => { if (!S.info) return; const f = mm(pageRect(S.info, +$('bdPage').value)); $('bdW').value = round1(f.w); $('bdH').value = round1(f.h); });

function renderFaceTable() {
  const n = S.info ? S.info.pages.length : 0; const t = $('faceTable'); t.innerHTML = '';
  for (const f of FACES) {
    const a = S.box.faces[f.id]; const tr = document.createElement('tr');
    const pages = ['<option value="-1">Plain card</option>'].concat(Array.from({ length: Math.min(n, 400) }, (_, i) => `<option value="${i}"${a && a.page === i ? ' selected' : ''}>Page ${i + 1}</option>`)).join('');
    const size = a ? mm(a.rect) : null;
    tr.innerHTML = `<td class="face-name"><span class="dot" style="background:${f.color}"></span>${f.label}</td><td><select data-face="${f.id}" data-k="page" ${n ? '' : 'disabled'}>${pages}</select></td><td><select data-face="${f.id}" data-k="rot" title="Turn this panel" ${a ? '' : 'disabled'}>${[0, 90, 180, 270].map(r => `<option value="${r}"${a && (a.rot || 0) === r ? ' selected' : ''}>${r}°</option>`).join('')}</select></td><td class="note" style="margin:0">${size ? round1(size.w) + '×' + round1(size.h) : ''}</td>`;
    t.appendChild(tr);
  }
}
$('faceTable').addEventListener('change', e => {
  mapHist.push(JSON.stringify(S.box.faces));
  const sel = e.target.closest('select'); if (!sel) return; const id = sel.dataset.face, k = sel.dataset.k; const faces = S.box.faces;
  if (k === 'page') {
    const pi = +sel.value; if (pi < 0) { delete faces[id]; } else {
      const det = S.info.pages[pi].detect; const r = (det && (id === 'back' ? det.front : det[id])) || (id === 'front' && det && det.front) || pageRect(S.info, pi);
      faces[id] = { page: pi, rect: r, rot: 0 };
    }
  } else if (faces[id]) faces[id].rot = +sel.value;
  renderFaceTable(); rebuildSoon();
});
for (const id of ['dw', 'dh', 'dd']) $(id).addEventListener('input', () => { S.box.w = +$('dw').value || 1; S.box.h = +$('dh').value || 1; S.box.d = +$('dd').value || 1; rebuildSoon(false); });

/* ---------------------------------------------------------------- face canvases */
async function faceCanvas(f, pxPerMm) {
  const r = f.rect, sz = mm(r), px = Math.max(64, Math.round(pxPerMm * Math.max(sz.w, sz.h)));
  const key = [S.rKey, f.page, r.x0.toFixed(1), r.y0.toFixed(1), r.x1.toFixed(1), r.y1.toFixed(1), px, f.rot || 0].join('|');
  if (S.cache.has(key)) return S.cache.get(key);
  const c = P.orient(await P.renderRect(S.r, f.page, r, px), f.rot || 0); S.cache.set(key, c);
  if (S.cache.size > 24) S.cache.delete(S.cache.keys().next().value);
  return c;
}

/* ---------------------------------------------------------------- building each product */
let rebuildToken = 0;
async function rebuild(frame = false, renderArt = true) {
  if (S.product === 'scene') return;
  const my = ++rebuildToken; if (!S.info && !NO_PDF.has(S.product)) { return; }
  busy('Building the 3D model'); await new Promise(r => setTimeout(r, 20));
  try {
    let grp, size;
    if (S.product === 'box') ({ grp, size } = await makeBox(my));
    else if (S.product === 'booklet') ({ grp, size } = await makeBooklet(my));
    else if (S.product === 'cards') ({ grp, size } = await makeCards(my));
    else if (S.product === 'board') ({ grp, size } = await makeBoard(my));
    else if (S.product === 'tokens') ({ grp, size } = await makeTokens(my));
    else if (S.product === 'meeples') ({ grp, size } = await makeMeeples(my));
    else if (S.product === 'figurines') { const r = await makeFigurine(my); if (!r) { world.clearProduct(); $('empty').style.display = ''; $('empty').firstElementChild.innerHTML = '<b>Choose a 3D file</b>Load a .glb or .stl model (the file you print from works) and it appears here.'; $('exportBtn').disabled = true; $('addChk').disabled = true; return; } ({ grp, size } = r); }
    else ({ grp, size } = await makeDice(my));
    if (my !== rebuildToken) return;
    world.footprint = size.foot; S.lastSize = size;
    const slot = S.slots[S.product]; if (slot) { world.swapBody(slot.node, grp, size, itemName(S.product)); slot.body = grp; slot.size = size; }
    world.setProduct(grp, size);
    if (frame || !S.built) { world.view('left', false); } else world.refit();
    S.built = true; $('empty').style.display = 'none'; $('hint').hidden = false; $('hint').textContent = 'Drag to turn · scroll to zoom · right-drag to move'; $('exportBtn').disabled = false; $('addChk').disabled = false; $('addChk').checked = !!S.slots[S.product]; world.renderNow();
  } catch (e) { console.error(e); note('boxNote', 'Something went wrong: ' + (e.message || e), 'bad'); }
  finally { if (my === rebuildToken) busy(''); }
}
const rebuildSoon = debounce((art = true) => rebuild(false, art), 260);

async function makeBox(my) {
  await ensureRenderer(); const b = S.box; const pxMm = quality() / Math.max(b.w, b.h); const faces = {};
  for (const f of FACES) { const a = b.faces[f.id]; if (a) { busy('Rendering the ' + f.label.toLowerCase() + ' artwork'); faces[f.id] = await faceCanvas(a, pxMm); if (my !== rebuildToken) throw new Error('cancelled'); } }
  const front = b.faces.front; note('boxNote', front ? '' : 'Choose which page is the front.', front ? '' : 'warn');
  return { grp: buildBox(world, { w: b.w, h: b.h, d: b.d, faces }), size: { w: b.w, h: b.h, d: b.d, foot: { w: b.w, d: b.d } } };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
async function pageCanvas(i, px) {
  if (i < 0 || i >= S.info.pages.length) return null; const key = ['bkp', S.rKey, i, px].join('|'); if (S.cache.has(key)) return S.cache.get(key);
  const c = await P.renderRect(S.r, i, pageRect(S.info, i), px); S.cache.set(key, c); if (S.cache.size > 24) S.cache.delete(S.cache.keys().next().value); return c;
}
const halfOf = (cv, side) => { const c = document.createElement('canvas'); c.width = Math.floor(cv.width / 2); c.height = cv.height; c.getContext('2d').drawImage(cv, side ? c.width : 0, 0, c.width, cv.height, 0, 0, c.width, cv.height); return c; };
async function makeBooklet(my) {
  await ensureRenderer(); const w = +$('bkW').value || 148, h = +$('bkH').value || 210, t = +$('bkT').value || 3; const px = quality();
  if ($('bkMode').value === 'closed') {
    const fi = +$('bkFront').value, bi = +$('bkBack').value;
    busy('Rendering the covers'); const front = await P.renderRect(S.r, fi, pageRect(S.info, fi), px);
    const back = bi !== fi ? await P.renderRect(S.r, bi, pageRect(S.info, bi), px) : front;
    return { grp: buildBooklet(world, { w, h, t, front, back }), size: { w, h, d: t, foot: { w, d: Math.max(t, 6) } } };
  }
  const n = S.info.pages.length; let L = null, R = null, fracL = 0.5; busy('Rendering the pages');
  if ($('bkKind').value === 'spread') {
    const pi = (S.spreads[+$('bkSpread').value || 0] || { page: 0 }).page; const full = await pageCanvas(pi, px * 2 > 6144 ? 6144 : px * 2); L = halfOf(full, 0); R = halfOf(full, 1); fracL = n > 1 ? pi / (n - 1) : 0.5;
  } else {
    const li = +$('bkL').value, ri = +$('bkR').value; L = await pageCanvas(li, px); R = await pageCanvas(ri, px); const lead = li >= 0 ? li : Math.max(0, ri - 1); fracL = n > 1 ? lead / n : 0.5;
  }
  const grp = buildOpenBooklet(world, { w, h, t, left: L, right: R, fracL: clamp(fracL, 0.08, 0.92) });
  return { grp, size: { w: w * 2, h: grp.userData.openHeight, d: h, foot: { w: w * 1.9, d: h * 1.02 } } };
}
function cardPairsUi() { const alt = $('cdPairs').value === 'alt'; $('cdFrontsRow').style.display = alt ? 'none' : ''; $('cdBackRow').style.display = alt ? 'none' : ''; }
$('cdPairs').addEventListener('change', () => { cardPairsUi(); rebuildSoon(); });
async function makeCards(my) {
  await ensureRenderer(); const w = +$('cdW').value || 63, h = +$('cdH').value || 88, r = +$('cdR').value || 3; const n = S.info.pages.length;
  const layout = $('cdLayout').value, scatter = layout === 'scatter';
  const alt = $('cdPairs').value === 'alt', px = Math.round(quality() / (scatter ? 3 : 2)), cards = [], rr = i => P.renderRect(S.r, i, pageRect(S.info, i), px);
  if (alt) { // front, back, front, back… in one PDF
    const all = S.altPages || [...Array(n).keys()], cap = scatter ? 60 : 12;
    for (let i = 0; i < all.length && cards.length < cap; i += 2) { busy('Rendering card ' + (cards.length + 1) + ' of ' + Math.min(cap, Math.ceil(all.length / 2))); cards.push({ front: await rr(all[i]), back: all[i + 1] !== undefined ? await rr(all[i + 1]) : null }); }
  } else {
    const pages = parsePages($('cdFronts').value, n).slice(0, scatter ? 60 : 12); if (!pages.length) pages.push(0); const bi = +$('cdBack').value;
    const backC = bi >= 0 ? await rr(bi) : null;
    for (const p of pages) { busy('Rendering card ' + (cards.length + 1) + ' of ' + pages.length); cards.push({ front: await rr(p), back: backC }); }
  }
  if (scatter) {
    const total = Math.max(2, Math.min(60, +$('cdStackN').value || 12)), base = cards.slice(); cards.length = 0; for (let i = 0; i < total; i++) cards.push(base[i % base.length]);
    const A = Math.max(100, +$('cdArea').value || 450);
    return { grp: buildCards(world, { w, h, radius: r, cards, layout, area: { w: A, d: A * 0.65 } }), size: { w: A, h: 8, d: A * 0.65, foot: { w: A, d: A * 0.65 } } };
  }
  if (layout === 'stack') { const total = Math.max(2, Math.min(120, +$('cdStackN').value || 40)); const top = cards[0]; cards.length = 0; for (let i = 0; i < total; i++) cards.push(i === total - 1 ? top : { front: null, back: top.back }); }
  const spread = layout === 'spread' ? w * cards.length * 1.08 : layout === 'fan' ? h * 1.1 : w;
  return { grp: buildCards(world, { w, h, radius: r, cards, layout }), size: layout === 'stack' ? { w, h: Math.max(8, cards.length * 0.33), d: h, foot: { w: w * 1.05, d: h * 1.05 } } : { w: spread, h: h * (layout === 'fan' ? 1.15 : 1), d: Math.max(6, cards.length * 0.35), foot: { w: spread * 0.9, d: Math.max(h * 0.18, 8) } } };
}
async function makeBoard(my) {
  await ensureRenderer(); const w = +$('bdW').value || 400, h = +$('bdH').value || 400, t = +$('bdT').value || 2; const pi = +$('bdPage').value || 0;
  busy('Rendering the board artwork'); const front = await P.renderRect(S.r, pi, pageRect(S.info, pi), Math.min(quality() * 1.5, 6144));
  return { grp: buildBoard(world, { w, h, t, radius: 2, front, back: null }), size: { w, h: Math.max(t, 4), d: h, foot: { w: w * 1.02, d: h * 1.02 } } };
}
const paletteFor = (mode, single) => mode === 'mixed' ? PALETTE : [single];
async function makeTokens(my) {
  const d = +$('tkD').value || 26, thick = +$('tkT').value || 2, count = clamp(+$('tkN').value || 12, 1, 200), shape = $('tkShape').value; let tokens;
  if ($('tkArt').value === 'pdf' && S.info) {
    await ensureRenderer(); const n = S.info.pages.length, pages = parsePages($('tkPages').value, n).slice(0, 24); if (!pages.length) pages.push(0);
    const bi = +$('tkBack').value; const back = bi >= 0 ? await pageCanvas(bi, 768) : null; tokens = [];
    for (const pg of pages) { busy('Rendering token ' + (tokens.length + 1) + ' of ' + pages.length); tokens.push({ front: await pageCanvas(pg, 768), back }); }
  } else { const c = tokenFaceCanvas({ color: $('tkColor').value, label: $('tkLabel').value.trim(), shape }); tokens = [{ front: c, back: c }]; }
  const A = Math.max(60, +$('tkArea').value || 300);
  const grp = buildTokens(world, { d, thick, shape, tokens, layout: $('tkLayout').value, count, stacks: clamp(+$('tkStacks').value || 3, 1, 12), area: { w: A, d: A * 0.65 }, edge: $('tkEdge').value, metal: $('tkMetal').checked });
  return { grp, size: grp.userData.size };
}
async function makeMeeples(my) {
  const A = Math.max(50, +$('mpArea').value || 250);
  const grp = buildMeeples(world, { size: +$('mpSize').value || 24, colors: paletteFor($('mpPalette').value, $('mpColor').value), count: clamp(+$('mpN').value || 3, 1, 40), layout: $('mpLayout').value, area: { w: A, d: A * 0.65 } });
  return { grp, size: grp.userData.size };
}
async function makeFigurine(my) {
  if (!S.models.length) return null; const A = Math.max(50, +$('fgArea').value || 250), pal = $('fgPalette').value;
  const grp = buildFigurines(world, { models: S.models.map(m => ({ model: m, h: m.h })), colors: pal === 'model' ? null : paletteFor(pal, $('fgColor').value), swap: $('fgSwap').checked, each: clamp(+$('fgN').value || 1, 1, 30), layout: $('fgLayout').value, area: { w: A, d: A * 0.65 } });
  return { grp, size: grp.userData.size };
}
async function loadModel(file, quiet = false, h = 0) {
  if (!file) return; busy('Reading ' + file.name);
  try {
    const buf = await file.arrayBuffer(), ext = (file.name.split('.').pop() || '').toLowerCase(), first = !S.models.length; let m;
    if (ext === 'stl') { const { STLLoader } = await import('three/addons/STLLoader.js'); let geo = new STLLoader().parse(buf); try { const { toCreasedNormals } = await import('../vendor/utils/BufferGeometryUtils.js'); geo = toCreasedNormals(geo, Math.PI / 6); } catch (e) { geo.computeVertexNormals(); } m = { kind: 'stl', geometry: geo, name: file.name, bytes: buf }; if (first) { $('fgPalette').value = 'single'; $('fgColor').value = '#c8c4bb'; } }
    else if (ext === 'glb') { const { GLTFLoader } = await import('three/addons/GLTFLoader.js'); const gltf = await new Promise((ok, no) => new GLTFLoader().parse(buf, '', ok, no)); m = { kind: 'glb', object: gltf.scene, name: file.name, bytes: buf }; if (first) $('fgPalette').value = 'model'; }
    else throw new Error('Please choose a .glb or .stl file. (.gltf files with separate textures are not supported.)');
    const nm = /(\d+(?:\.\d+)?)\s*mm/i.exec(file.name); m.h = h || (nm && +nm[1]) || +$('fgSize').value || 30; S.models.push(m); renderModels();
    note('fgInfo', file.name + ' added. Use "The model is lying down" if one is on its side.', 'good'); if (quiet) busy(''); else await rebuild(true);
  } catch (e) { console.error(e); note('fgInfo', 'Could not read that file: ' + (e.message || e), 'bad'); busy(''); }
}
/* click a figurine in the list: show it in the scene and zoom in on it */
function focusFigurine(i) {
  const each = clamp(+$('fgN').value || 1, 1, 30), slot = S.slots.figurines; let body = world.product;
  if (slot && slot.node) { if (S.product !== 'scene') setProduct('scene'); body = slot.body; }
  if (!body || !body.children) return; const kids = body.children.slice(i * each, (i + 1) * each); if (!kids.length) return;
  const b = world.boxOf(kids[0]); for (const k of kids.slice(1)) b.union(world.boxOf(k));
  world.focusOn(b);
}
function renderModels() {
  const box = $('fgList'); box.innerHTML = '';
  S.models.forEach((m, i) => {
    const r = document.createElement('div'); r.className = 'row'; r.innerHTML = `<span style="flex:1;font:600 13px inherit;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${m.name.replace(/"/g, '')}">${m.name.replace(/</g, '')}</span><input type="number" min="5" step="0.5" value="${m.h}" style="width:70px" title="Height in mm"><span class="note" style="margin:0">mm</span><button class="btn" type="button" title="Remove this figurine">✕</button>`;
    const nameEl = r.querySelector('span'); nameEl.style.cursor = 'pointer'; nameEl.title = 'Click to zoom in on this figurine'; nameEl.addEventListener('click', () => focusFigurine(i));
    r.querySelector('input').addEventListener('input', e => { m.h = Math.max(5, +e.target.value || 30); rebuildSoon(); });
    r.querySelector('button').addEventListener('click', () => { S.models.splice(i, 1); renderModels(); rebuild(true); });
    box.appendChild(r);
  });
}
$('fgPick').addEventListener('click', () => $('modelFile').click());
$('modelFile').addEventListener('change', async e => { const fs = [...e.target.files]; e.target.value = ''; for (const f of fs) await loadModel(f, f !== fs[fs.length - 1]); });
async function makeDice(my) {
  const size = +$('dcSize').value || 16; let faces = null;
  if ($('dcPdf').value === 'pdf' && S.info) {
    await ensureRenderer(); faces = []; for (let i = 0; i < 6; i++) { const pi = S.diceFaces && S.diceFaces[i] !== undefined ? S.diceFaces[i] : Math.min(i, S.info.pages.length - 1); busy('Rendering die face ' + (i + 1)); faces.push(await P.renderRect(S.r, pi, pageRect(S.info, pi), 768)); }
  }
  const count = +$('dcCount').value; const span = count > 1 ? size * 2.4 : size;
  return { grp: buildDice(world, { size, radius: size * 0.13, body: $('dcBody').value, pip: $('dcPip').value, faces, count }), size: { w: span, h: size * 1.4, d: size * 1.6, foot: { w: span * 0.9, d: size * 1.8 } } };
}

/* ---------------------------------------------------------------- product switch */
/* each product keeps its own PDF, so the box, the cards and the rule booklet can all come from different files */
function swapPdf(from, to) {
  S.per[from] = { info: S.info, r: S.r, rKey: S.rKey, rRaw: S.rRaw, name: S.name, cache: S.cache };
  Object.assign(S, S.per[to] || { info: null, r: null, rKey: null, rRaw: null, name: '', cache: new Map() });
}
function setProduct(p) {
  const was = S.product; if (p !== 'scene' && p !== S.active) { swapPdf(S.active, p); S.active = p; }
  S.product = p; S.built = false; document.querySelectorAll('#productSeg button').forEach(b => b.classList.toggle('on', b.dataset.p === p));
  const scene = p === 'scene';
  $('boxSection').hidden = p !== 'box'; $('bookletSection').hidden = p !== 'booklet'; $('cardsSection').hidden = p !== 'cards'; $('diceSection').hidden = p !== 'dice'; $('boardSection').hidden = p !== 'board'; $('tokensSection').hidden = p !== 'tokens'; $('meeplesSection').hidden = p !== 'meeples'; $('figSection').hidden = p !== 'figurines';
  $('sceneSection').hidden = !scene; $('addSection').hidden = scene; $('artSection').hidden = scene || p === 'meeples' || p === 'figurines';
  if (scene) { showScene(was !== 'scene'); return; }
  syncRemove(); renderSlots(); if (p !== 'box') note('pdfNote', '');
  $('addChk').checked = !!S.slots[p]; $('addChk').disabled = true;
  note('addNote', S.slots[p] ? 'In your scene. It updates as you change it here. Open the Scene tab to lay everything out.' : 'Tick to include this in your Scene. It stays up to date as you change it here.', S.slots[p] ? 'good' : '');
  $('dropHint').textContent = S.info ? S.name + ' · ' + S.info.pages.length + ' pages. Drop another PDF to replace it.' : p === 'box' ? "A printer's box dieline works as it is. Dieline lines are found and hidden for you." : p === 'dice' ? 'Optional: a PDF whose pages 1–6 are the die faces.' : p === 'booklet' ? 'Your rule booklet PDF: single pages or printer spreads.' : p === 'board' ? 'The PDF page to use as the board.' : p === 'tokens' ? 'Optional: a PDF with one token face per page. Plain colour needs no PDF.' : 'Each page of the PDF is used as a face.';
  $('hint').textContent = 'Drag to turn · scroll to zoom · right-drag to move';
  const slot = S.slots[p];
  if (slot && slot.body) { // already in the scene: show that same model rather than building it again
    world.footprint = slot.size.foot; S.lastSize = slot.size; world.setProduct(slot.body, slot.size); world.view('left', false); S.built = true;
    $('empty').style.display = 'none'; $('hint').hidden = false; $('exportBtn').disabled = false; $('addChk').disabled = false; world.renderNow(); return;
  }
  if (S.info || NO_PDF.has(p)) rebuild(true); else { world.clearProduct(); $('empty').style.display = ''; $('empty').firstElementChild.innerHTML = '<b>Your 3D preview appears here</b>Add your artwork on the left. Drag to turn it, scroll to zoom, right-drag to move.'; $('exportBtn').disabled = true; }
}
document.querySelectorAll('#productSeg button').forEach(b => b.addEventListener('click', () => setProduct(b.dataset.p)));

/* ---------------------------------------------------------------- drop zone */
const drop = $('drop'), fileIn = $('file');
drop.addEventListener('click', () => fileIn.click());
fileIn.addEventListener('change', () => { loadFile(fileIn.files[0]); fileIn.value = ''; });
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => loadFile(e.dataTransfer.files[0]));
window.addEventListener('dragover', e => e.preventDefault()); window.addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files[0] && /pdf$/i.test(e.dataTransfer.files[0].name)) loadFile(e.dataTransfer.files[0]); });
/* ---------------------------------------------------------------- upload spaces: one per part of each product */
const SLOTS = {
  box: [{ id: 'front', label: 'Front' }, { id: 'back', label: 'Back' }, { id: 'left', label: 'Left side' }, { id: 'right', label: 'Right side' }, { id: 'top', label: 'Top' }, { id: 'bottom', label: 'Bottom' }],
  cards: [{ id: 'fronts', label: 'Card fronts', multi: true }, { id: 'back', label: 'Card back' }, { id: 'both', label: 'Fronts + backs (one PDF)', multi: true, all: true }],
  booklet: [{ id: 'cover', label: 'Front cover' }, { id: 'pages', label: 'Inside pages', multi: true }, { id: 'bcover', label: 'Back cover' }],
  dice: [1, 2, 3, 4, 5, 6].map(n => ({ id: 'f' + n, label: 'Face ' + n })),
  board: [{ id: 'art', label: 'Board artwork' }],
  tokens: [{ id: 'fronts', label: 'Token fronts', multi: true }, { id: 'back', label: 'Token back' }],
};
const isPdfFile = f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
const thumbs = new WeakMap(); const thumbOf = f => { if (!thumbs.has(f)) thumbs.set(f, URL.createObjectURL(f)); return thumbs.get(f); };
const natural = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
function slotSize(p, id) {
  if (p !== 'box') return ''; const b = S.box, r = n => round1(n);
  return ' · ' + (id === 'left' || id === 'right' ? r(b.d) + '×' + r(b.h) : id === 'top' || id === 'bottom' ? r(b.w) + '×' + r(b.d) : r(b.w) + '×' + r(b.h)) + ' mm';
}
function renderSlots() {
  const p = S.product, list = SLOTS[p], g = $('slotGrid'); if (!list) { g.innerHTML = ''; return; }
  const files = S.slotFiles[p] || {}; g.innerHTML = '';
  for (const sl of list) {
    const arr = files[sl.id] || [], d = document.createElement('div'); d.className = 'slot' + (arr.length ? ' full' : ''); d.dataset.id = sl.id; d.title = 'Click to choose a file, or drop one here';
    const first = arr[0]; const img = first && !isPdfFile(first);
    d.innerHTML = `<div class="thumb${first ? '' : ' plus'}"${img ? ` style="background-image:url('${thumbOf(first)}')"` : ''}>${first ? (img ? '' : 'PDF<br>' + first.name.slice(0, 18)) : '+'}</div><div class="nm">${sl.label}${arr.length > 1 ? ' (' + arr.length + ')' : ''}${first ? '' : slotSize(p, sl.id)}</div>` + (first ? '<button class="x" title="Clear this one" type="button">✕</button>' + (p === 'box' ? '<button class="rot" title="Turn 90°" type="button">⟳</button>' : '') : '');
    g.appendChild(d);
  }
  const using = S.info && !list.some(sl => (files[sl.id] || []).length);
  note('slotNote', using ? 'Using the PDF below. Add an image to any space to switch to your own images.' : p === 'box' ? 'Drop an image or PDF onto each face, or click it. The box shape follows your front image. Sides are stretched to fit, so use the sizes shown.' : 'Drop an image or PDF onto each space, or click it to choose.');
}
function pickFor(id) {
  const sl = SLOTS[S.product].find(x => x.id === id); const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,.pdf,application/pdf'; inp.multiple = !!sl.multi;
  inp.addEventListener('change', () => setSlot(id, [...inp.files])); inp.click();
}
async function setSlot(id, list) {
  const p = S.product, sl = SLOTS[p].find(x => x.id === id); list = list.filter(f => isPdfFile(f) || /^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name)); if (!list.length) return;
  list.sort(natural); const files = S.slotFiles[p] = S.slotFiles[p] || {};
  files[id] = sl.multi ? (files[id] || []).concat(list) : [list[0]]; await applySlots();
}
function clearArt() {
  const p = S.product; S.cache.clear(); S.info = null; S.r = null; S.rRaw = null; S.name = ''; S.built = false; S.diceFaces = null; S.altPages = null; if (p === 'box') S.box.faces = {};
  if (p === 'dice') $('dcPdf').value = 'pips'; if (p === 'tokens') $('tkArt').value = 'plain';
  syncRemove(); renderSlots(); if (p === 'box') renderFaceTable(); setProduct(p);
}
async function addFileAsPage(doc, f, all = false) {
  const L = window.PDFLib, bytes = new Uint8Array(await f.arrayBuffer());
  if (isPdfFile(f)) { const src = await L.PDFDocument.load(bytes, { ignoreEncryption: true }); const idx = all ? src.getPageIndices() : [0]; for (const pg of await doc.copyPages(src, idx)) doc.addPage(pg); return idx.length; }
  let img = null;
  try { if (f.type === 'image/png' || /\.png$/i.test(f.name)) img = await doc.embedPng(bytes); else if (f.type === 'image/jpeg' || /\.jpe?g$/i.test(f.name)) img = await doc.embedJpg(bytes); } catch (e) { img = null; }
  if (!img) { const bmp = await createImageBitmap(f); const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; c.getContext('2d').drawImage(bmp, 0, 0); const blob = await new Promise(r => c.toBlob(r, 'image/png')); img = await doc.embedPng(new Uint8Array(await blob.arrayBuffer())); }
  const k = 72 / 300, pg = doc.addPage([img.width * k, img.height * k]); pg.drawImage(img, { x: 0, y: 0, width: img.width * k, height: img.height * k }); return 1;
}
/* the images become the pages of one PDF, so everything else works exactly as it does for a PDF */
async function applySlots() {
  const p = S.product, files = S.slotFiles[p] || {}, list = SLOTS[p];
  if (!list.some(sl => (files[sl.id] || []).length)) { clearArt(); return; }
  busy('Reading your artwork');
  try {
    const doc = await window.PDFLib.PDFDocument.create(), map = {};
    for (const sl of list) for (const f of files[sl.id] || []) {
      try { const k = await addFileAsPage(doc, f, sl.all); for (let i = k; i > 0; i--) (map[sl.id] = map[sl.id] || []).push(doc.getPageCount() - i); } catch (e) { console.warn(e); note('slotNote', 'Could not read ' + f.name, 'bad'); }
    }
    if (!doc.getPageCount()) { busy(''); return; }
    S.slotMap[p] = map; await loadFile(new File([await doc.save()], 'artwork.pdf', { type: 'application/pdf' }), true);
  } catch (e) { console.error(e); note('slotNote', 'Could not read that file: ' + (e.message || e), 'bad'); busy(''); }
}
function assignFromSlots() {
  const p = S.product, map = S.slotMap[p] || {}, info = S.info, ratio = i => { const f = mm(pageRect(info, i)); return f.h / f.w; };
  $('pdfNote').textContent = ''; $('advBox').open = false;
  if (p === 'box') {
    const b = S.box, faces = {};
    for (const id of ['front', 'back', 'left', 'right', 'top', 'bottom']) { const pg = (map[id] || [])[0]; if (pg !== undefined) faces[id] = { page: pg, rect: pageRect(info, pg), rot: (S.slotRot.box || {})[id] || 0 }; }
    b.faces = faces; if (faces.front) { const f = mm(faces.front.rect), sw = (faces.front.rot || 0) % 180; b.h = round1(b.w * (sw ? f.w / f.h : f.h / f.w)); }
    writeDims(); renderFaceTable(); note('boxNote', faces.front ? '' : 'Add a front image to see your box.', faces.front ? '' : 'warn');
  } else if (p === 'cards') {
    S.altPages = null; const both = map.both || []; if (both.length) { S.altPages = both; $('cdPairs').value = 'alt'; $('cdW').value = 63; $('cdH').value = round1(63 * ratio(both[0])); cardPairsUi(); return; }
    $('cdPairs').value = 'list'; cardPairsUi();
    const fr = map.fronts || [], bk = (map.back || [])[0], fronts = fr.length ? fr : [bk !== undefined ? bk : 0];
    $('cdBack').value = bk !== undefined ? String(bk) : '-1'; $('cdFronts').value = fronts.map(i => i + 1).join(','); $('cdW').value = 63; $('cdH').value = round1(63 * ratio(fronts[0]));
  } else if (p === 'booklet') {
    const r = ratio(0), spread = $('bkKind').value === 'spread'; $('bkW').value = 148; $('bkH').value = round1(148 * (spread ? r * 2 : r));
  } else if (p === 'dice') {
    $('dcPdf').value = 'pdf'; let last; S.diceFaces = [0, 1, 2, 3, 4, 5].map(i => { const pg = (map['f' + (i + 1)] || [])[0]; if (pg !== undefined) last = pg; return last; });
    const first = S.diceFaces.find(x => x !== undefined); S.diceFaces = S.diceFaces.map(x => x === undefined ? first : x);
  } else if (p === 'board') {
    $('bdPage').value = '0'; $('bdW').value = 400; $('bdH').value = round1(400 * ratio(0));
  } else if (p === 'tokens') {
    const fr = map.fronts || [], bk = (map.back || [])[0], fronts = fr.length ? fr : [bk];
    $('tkArt').value = 'pdf'; $('tkPages').value = fronts.map(i => i + 1).join(','); $('tkBack').value = fr.length && bk !== undefined ? String(bk) : '-1';
  }
}
const slotGrid = $('slotGrid');
slotGrid.addEventListener('click', e => {
  const t = e.target.closest('.slot'); if (!t) return; const id = t.dataset.id, p = S.product;
  if (e.target.closest('.x')) { (S.slotFiles[p] || {})[id] = []; applySlots(); return; }
  if (e.target.closest('.rot')) { const r = S.slotRot[p] = S.slotRot[p] || {}; r[id] = ((r[id] || 0) + 90) % 360; applySlots(); return; }
  pickFor(id);
});
['dragenter', 'dragover'].forEach(ev => slotGrid.addEventListener(ev, e => { const t = e.target.closest('.slot'); if (!t) return; e.preventDefault(); t.classList.add('over'); }));
slotGrid.addEventListener('dragleave', e => { const t = e.target.closest('.slot'); if (t) t.classList.remove('over'); });
slotGrid.addEventListener('drop', e => { const t = e.target.closest('.slot'); if (!t) return; e.preventDefault(); e.stopPropagation(); t.classList.remove('over'); setSlot(t.dataset.id, [...e.dataTransfer.files]); });
['dw', 'dh', 'dd'].forEach(id => $(id).addEventListener('input', () => { if (S.product === 'box') renderSlots(); }));
function syncRemove() { $('removePdf').hidden = !S.info; }
$('removePdf').addEventListener('click', () => { S.slotFiles[S.product] = {}; clearArt(); });

/* the examples open together as a scene: the box and the dwarf on a white floor with a soft reflection */
async function showExampleScene() {
  const ready = () => new Promise(r => { const t = setInterval(() => { if (S.built && !$('busy').classList.contains('on')) { clearInterval(t); r(); } }, 150); });
  $('addChk').checked = true; $('addChk').dispatchEvent(new Event('change'));
  setProduct('figurines'); await ready(); $('addChk').checked = true; $('addChk').dispatchEvent(new Event('change'));
  setProduct('scene'); world.arrange('tidy'); world.refit(); world.view('left', false); world.renderNow();
}
/* the example box that is there every time the page opens: six separate images, one per face */
async function loadExample() {
  try {
    const ids = ['front', 'back', 'left', 'right', 'top', 'bottom']; const files = {};
    for (const id of ids) { const res = await fetch('demo/' + id + '.jpg'); if (!res.ok) return; files[id] = [new File([await res.blob()], id + '.jpg', { type: 'image/jpeg' })]; }
    if (S.info || S.product !== 'box') return; // they got there first
    S.slotFiles.box = files; await applySlots();
    note('boxNote', 'This is an example box (Bag of Dungeon). Drop your own images onto the faces, or press Clear all artwork.', 'good');
    try { // an example figurine waits on the Figurines tab
      const r = await fetch('demo/dwarf.stl'); if (r.ok && !S.models.length) {
        await loadModel(new File([await r.blob()], 'Bag of Dungeon dwarf.stl'), true, 47);
        const r2 = await fetch('demo/elf.stl'); if (r2.ok) await loadModel(new File([await r2.blob()], 'Bag of Dungeon elf.stl'), true, 52);
        $('fgN').value = 1; note('fgInfo', 'These are example figurines (the Bag of Dungeon dwarf and elf). Add your own with the button below, or remove one with its cross.', 'good');
      }
    } catch (e) { console.warn('example figurine not loaded', e); }
    if (S.product === 'box' && S.info && S.models.length && !world.items.length) await showExampleScene();
  } catch (e) { console.warn('example not loaded', e); }
}
$('hideDie').addEventListener('change', () => { if (S.info) rebuild(false); });

/* ---------------------------------------------------------------- look controls */
$('finish').addEventListener('change', e => world.setOption('finish', e.target.value));
$('light').addEventListener('change', e => world.setOption('light', e.target.value));
$('shadow').addEventListener('input', e => { $('shadowOut').textContent = e.target.value; world.setOption('shadow', e.target.value / 100); });
$('lens').addEventListener('input', e => { $('lensOut').textContent = e.target.value + '°'; world.setLens(+e.target.value); });
$('bg').addEventListener('change', e => world.setOption('bg', e.target.value));
$('quality').addEventListener('change', () => { S.cache.clear(); if (S.info) rebuild(false); });
$('exMargin').addEventListener('input', e => { $('exMarginOut').textContent = e.target.value + '%'; });
['tkArt', 'tkColor', 'tkLabel', 'tkPages', 'tkBack', 'tkShape', 'tkD', 'tkT', 'tkN', 'tkLayout', 'tkStacks', 'tkArea', 'tkEdge', 'tkMetal', 'mpPalette', 'mpColor', 'mpSize', 'mpN', 'mpArea', 'mpLayout', 'fgPalette', 'fgColor', 'fgSize', 'fgN', 'fgArea', 'fgLayout', 'fgSwap', 'bdPage', 'bdW', 'bdH', 'bdT', 'cdArea', 'bkFront', 'bkBack', 'bkW', 'bkH', 'bkT', 'cdFronts', 'cdBack', 'cdLayout', 'cdW', 'cdH', 'cdR', 'cdStackN', 'dcBody', 'dcPip', 'dcSize', 'dcCount', 'dcPdf'].forEach(id => $(id).addEventListener('input', () => rebuildSoon()));
const vb = $('viewbar');
for (const [k, v] of Object.entries(VIEWS)) { const b = document.createElement('button'); b.className = 'btn'; b.textContent = v.label; b.onclick = () => world.view(k); vb.appendChild(b); }
{ const b = document.createElement('button'); b.className = 'btn'; b.textContent = 'Turntable'; b.onclick = () => { S.spin = !S.spin; world.spin(S.spin); b.style.background = S.spin ? '#172019' : ''; b.style.color = S.spin ? '#fff' : ''; }; vb.appendChild(b); }

/* ---------------------------------------------------------------- download */
$('exportBtn').addEventListener('click', async () => {
  const mode = $('exBg').value; const bgKey = $('bg').value;
  try {
    busy('Rendering…');
    const res = await world.exportPNG({ longSide: +$('exSize').value, margin: +$('exMargin').value, square: $('exSquare').checked, transparent: mode === 'transparent', bg: mode === 'white' ? '#ffffff' : BG[bgKey], onProgress: busy });
    const a = document.createElement('a'); a.href = URL.createObjectURL(res.blob); a.download = S.product === 'scene' ? '3d-world-scene.png' : (S.name || '3d-world') + '-' + S.product + '.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    const tableOn = S.product === 'scene' && $('table').value !== 'none'; note('exNote', 'Saved ' + res.width + ' × ' + res.height + ' px PNG' + (mode === 'transparent' && !tableOn ? ' with a transparent background.' : '.'), 'good');
  } catch (e) { console.error(e); note('exNote', 'Could not render: ' + (e.message || e) + '. Try a smaller size.', 'bad'); }
  finally { busy(''); }
});
window.__export = o => world.exportPNG(o);

/* ---------------------------------------------------------------- scene: items on a table */
const NAMES = { box: 'Box', booklet: 'Booklet', cards: 'Cards', dice: 'Dice', board: 'Board', tokens: 'Tokens', meeples: 'Meeples', figurines: 'Figurines' };
function showScene(first) {
  world.infinite = $('infinite').checked; world.tableStyle = $('table').value; world.opts.reflect = +$('reflect').value; world.mirrorU.uK.value = world.opts.reflect; world.setScene(); if (first || !S.sceneViewed) { world.view('left', false); S.sceneViewed = true; } else world.refit();
  const n = world.items.length; $('empty').style.display = n ? 'none' : ''; if (!n) $('empty').firstElementChild.innerHTML = '<b>Your scene is empty</b>Build a box, cards, dice, booklet or board, then press “Add this to the scene”.';
  $('hint').hidden = !n; $('hint').textContent = 'Drag an item to move it · drag the table to turn the view · scroll to zoom'; $('exportBtn').disabled = !n; renderItems(); world.renderNow();
}
function renderItems() {
  const box = $('itemList'); box.innerHTML = '';
  world.items.forEach(n => { const b = document.createElement('button'); b.textContent = n.userData.name; b.className = world.selected === n ? 'on' : ''; b.onclick = () => world.select(n); box.appendChild(b); });
  if (!world.items.length) box.innerHTML = '<span class="note" style="margin:0">Nothing here yet.</span>';
}
function sceneUi(node) {
  renderItems(); $('itemEdit').hidden = !node; if (!node) return;
  const d = ((Math.round(node.rotation.y * 180 / Math.PI) % 360) + 360) % 360; $('itRot').value = d; $('itRotOut').textContent = d + '°'; syncOrient(node);
}
function syncOrient(n) {
  const t = Math.round(n.rotation.x * 180 / Math.PI), l = Math.round(n.rotation.z * 180 / Math.PI), f = n.userData.lift || 0;
  $('itTilt').value = t; $('itTiltOut').textContent = t + '°'; $('itLean').value = l; $('itLeanOut').textContent = l + '°'; $('itLift').value = f; $('itLiftOut').textContent = f + ' cm';
}
/* stand it up, lay it flat, tilt, lean and lift: it keeps its middle where it is and rests on whatever is under it */
function orientNow(tiltDeg, leanDeg, lift) {
  const n = world.selected; if (!n) return; const riders = world.ridersOf(n);
  world.orient(n, tiltDeg * Math.PI / 180, leanDeg * Math.PI / 180, lift); for (const r of riders) world.settle(r);
  world.updateExtent(); world.refreshMirror(); world.updateSel(); syncOrient(n); world.renderNow();
}
$('itStand').addEventListener('click', () => orientNow(0, 0, +$('itLift').value));
$('itFlat').addEventListener('click', () => orientNow(-90, 0, +$('itLift').value));
$('itSide').addEventListener('click', () => orientNow(0, -90, +$('itLift').value));
['itTilt', 'itLean', 'itLift'].forEach(id => $(id).addEventListener('input', () => orientNow(+$('itTilt').value, +$('itLean').value, +$('itLift').value)));
/* nudge: relative to how you are looking, so "away" is away from the camera */
function nudge(right, away, big) {
  const n = world.selected; if (!n) return; const V = world.camera.position.constructor, dir = new V(); world.camera.getWorldDirection(dir); dir.y = 0; if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1); dir.normalize();
  const rt = new V(-dir.z, 0, dir.x), st = big ? 5 : 1, mx = (rt.x * right + dir.x * away) * st, mz = (rt.z * right + dir.z * away) * st, riders = world.ridersOf(n), y0 = n.position.y;
  n.position.x += mx; n.position.z += mz; world.settle(n); const my = n.position.y - y0; for (const r of riders) { r.position.x += mx; r.position.z += mz; r.position.y += my; world.fixShadow(r); }
  world.updateExtent(); world.updateSel(); world.refreshMirror(); world.renderNow();
}
$('nuL').addEventListener('click', e => nudge(-1, 0, e.shiftKey)); $('nuR').addEventListener('click', e => nudge(1, 0, e.shiftKey));
$('nuB').addEventListener('click', e => nudge(0, 1, e.shiftKey)); $('nuF').addEventListener('click', e => nudge(0, -1, e.shiftKey));
window.addEventListener('keydown', e => {
  if (!world.sceneMode || !world.selected || /input|select|textarea/i.test(e.target.tagName || '')) return;
  const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (k) { nudge(k[0], k[1], e.shiftKey); e.preventDefault(); }
});
/* your own backdrop image */
function setTableImage(c, name) { S.tableImg = { canvas: c, name }; world.setCustomTable(c, +$('tableTile').value, $('tableMode').value); $('tableNote').textContent = name + ' (' + c.width + '×' + c.height + ' px). ' + ($('tableMode').value === 'fill' ? 'Shown once, fading out at the edges. Change the width to fit your scene.' : 'Repeated across the table. Change the tile size to suit.'); world.renderNow(); }
function tableModeUi() {
  const fill = $('tableMode').value === 'fill', t = $('tableTile'); t.min = fill ? 60 : 10; t.max = fill ? 1200 : 400; t.step = fill ? 10 : 5; $('tableTileLabel').textContent = fill ? 'Width' : 'Tile size';
}
$('tableMode').addEventListener('change', () => {
  const fill = $('tableMode').value === 'fill'; tableModeUi(); $('tableTile').value = fill ? 300 : 60; $('tableTileOut').textContent = $('tableTile').value + ' cm'; world.setCustomTable(null, +$('tableTile').value, $('tableMode').value); world.renderNow();
});
async function loadTableFile(file) {
  if (!file) return; try {
    const bmp = await createImageBitmap(file), k = Math.min(1, 4096 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k)); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); setTableImage(c, file.name);
  } catch (e) { console.error(e); $('tableNote').textContent = 'Could not read that image.'; }
}
$('tableBtn').addEventListener('click', () => $('tableFile').click());
$('tableFile').addEventListener('change', e => { loadTableFile(e.target.files[0]); e.target.value = ''; });
$('tableTile').addEventListener('input', e => { $('tableTileOut').textContent = e.target.value + ' cm'; world.setCustomTable(null, +e.target.value, $('tableMode').value); world.renderNow(); });
$('table').addEventListener('change', e => { $('customTable').hidden = e.target.value !== 'custom'; if (e.target.value === 'custom' && !S.tableImg) $('tableFile').click(); });
function turnItem(deg) {
  const n = world.selected; if (!n) return; const riders = world.ridersOf(n), old = n.rotation.y, nu = deg * Math.PI / 180, dr = nu - old; n.rotation.y = nu;
  const Y = new world.camera.position.constructor(0, 1, 0); for (const r of riders) { const rel = r.position.clone().sub(n.position); rel.y = 0; const y = r.position.y; rel.applyAxisAngle(Y, dr); r.position.set(n.position.x + rel.x, y, n.position.z + rel.z); r.rotation.y += dr; }
  world.settle(n); world.updateExtent(); world.updateSel(); $('itRot').value = ((Math.round(deg) % 360) + 360) % 360; $('itRotOut').textContent = $('itRot').value + '°'; }
$('itRot').addEventListener('input', e => turnItem(+e.target.value));
$('itLeft').addEventListener('click', () => world.selected && turnItem(world.selected.rotation.y * 180 / Math.PI + 15));
$('itRight').addEventListener('click', () => world.selected && turnItem(world.selected.rotation.y * 180 / Math.PI - 15));
$('itDup').addEventListener('click', () => { if (!world.selected) return; const c = world.duplicateItem(world.selected); c.userData.srcKind = world.selected.userData.kind || world.selected.userData.srcKind; c.userData.kind = null; world.select(c); renderItems(); sceneCount(); });
$('itDel').addEventListener('click', () => { if (!world.selected) return; const k = world.selected.userData.kind; if (k && S.slots[k] && S.slots[k].node === world.selected) delete S.slots[k]; world.removeItem(world.selected); sceneCount(); renderItems(); $('exportBtn').disabled = !world.items.length; $('empty').style.display = world.items.length ? 'none' : ''; });
$('sceneClear').addEventListener('click', () => { world.clearScene(); S.counts = {}; S.slots = {}; sceneCount(); showScene(false); });
$('table').addEventListener('change', e => { world.setTable(e.target.value); if (e.target.value === 'white' && $('reflect').value === '0') { $('reflect').value = '0.2'; world.setOption('reflect', 0.2); } });
$('infinite').addEventListener('change', e => { world.setInfinite(e.target.checked); world.renderNow(); });
$('reflect').addEventListener('change', e => world.setOption('reflect', +e.target.value));
const arrangeNow = mode => { if (world.items.length < 2) { note('sceneNote', 'Add at least two things to the scene first.', 'warn'); return; } world.arrange(mode); world.refit(); world.renderNow(); };
$('tidyBtn').addEventListener('click', () => arrangeNow('tidy')); $('aroundBtn').addEventListener('click', () => arrangeNow('around'));
const itemName = kind => NAMES[kind] + (kind === 'cards' ? ' (' + $('cdLayout').selectedOptions[0].text.toLowerCase() + ')' : kind === 'booklet' && $('bkMode').value === 'open' ? ' (open)' : '');
function sceneCount() { const n = world.items.length; $('sceneTab').textContent = 'Scene' + (n ? ' (' + n + ')' : ''); }
$('addChk').addEventListener('change', e => {
  const kind = S.product; if (kind === 'scene') return;
  if (e.target.checked) {
    if (!S.built || !world.product) { e.target.checked = false; return; }
    const node = world.addItem(world.product, S.lastSize, { name: itemName(kind), attach: false }); node.userData.kind = kind; S.slots[kind] = { node, body: world.product, size: S.lastSize };
    note('addNote', 'In your scene. It updates as you change it here. Open the Scene tab to lay everything out.', 'good');
  } else {
    const sl = S.slots[kind]; if (sl) { world.removeItem(sl.node); delete S.slots[kind]; } note('addNote', 'Tick to include this in your Scene. It stays up to date as you change it here.');
  }
  sceneCount();
});
/* ---------------------------------------------------------------- save and open a scene */
const SECTIONS = { box: 'boxSection', booklet: 'bookletSection', cards: 'cardsSection', dice: 'diceSection', tokens: 'tokensSection', meeples: 'meeplesSection', figurines: 'figSection', board: 'boardSection' };
const LOOK_IDS = ['finish', 'light', 'shadow', 'lens', 'bg', 'table', 'reflect', 'quality'];
const toB64 = bytes => new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1] || ''); fr.onerror = no; fr.readAsDataURL(new Blob([bytes])); });
const fromB64 = async b64 => new Uint8Array(await (await fetch('data:application/octet-stream;base64,' + b64)).arrayBuffer());
const srcKind = n => n.userData.kind || n.userData.srcKind;
const pdfFor = kind => { const s = kind === S.active ? { info: S.info, name: S.name } : S.per[kind]; return s && s.info ? { bytes: s.info.bytes, name: s.name || s.info.name } : null; };
async function saveScene() {
  if (!world.items.length) { note('sceneNote', 'Add something to the scene first.', 'warn'); return; }
  busy('Saving the scene');
  try {
    const kinds = [...new Set(world.items.map(srcKind).filter(Boolean))], products = {};
    for (const k of kinds) {
      const inputs = {}; document.querySelectorAll('#' + SECTIONS[k] + ' input, #' + SECTIONS[k] + ' select').forEach(el => { if (el.id && el.type !== 'file') inputs[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
      const pd = pdfFor(k); const prod = { inputs, pdf: pd ? { name: pd.name, b64: await toB64(pd.bytes) } : null };
      if (k === 'box') prod.box = JSON.parse(JSON.stringify(S.box));
      if (k === 'figurines' && S.models.length) { prod.models = []; for (const m of S.models) prod.models.push({ name: m.name, h: m.h, b64: await toB64(new Uint8Array(m.bytes)) }); }
      products[k] = prod;
    }
    const look = {}; for (const id of LOOK_IDS) look[id] = $(id).value;
    const o = world.getOrbit(), t = world.controls.target;
    const data = { app: 'printworks-3d', version: 1, saved: new Date().toISOString(), look, camera: { az: o.az, el: o.el, dist: o.dist, target: [t.x, t.y, t.z] }, products,
      items: world.items.map(n => ({ kind: srcKind(n), dup: !n.userData.kind, x: n.position.x, y: n.position.y, z: n.position.z, ry: n.rotation.y, rx: n.rotation.x, rz: n.rotation.z, lift: n.userData.lift || 0 })) };
    data.infinite = $('infinite').checked;
    if (S.tableImg) data.table = { dataUrl: S.tableImg.canvas.toDataURL('image/jpeg', 0.9), name: S.tableImg.name, tile: +$('tableTile').value, mode: $('tableMode').value };
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'printworks-scene.pw3d'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 8000);
    note('sceneNote', 'Saved printworks-scene.pw3d (' + (blob.size / 1048576).toFixed(1) + ' MB). It includes your PDFs and 3D files. Use Open scene to bring it back.', 'good');
  } catch (e) { console.error(e); note('sceneNote', 'Could not save the scene: ' + (e.message || e), 'bad'); }
  finally { busy(''); }
}
async function openScene(file) {
  if (!file) return; busy('Opening ' + file.name);
  try {
    const data = JSON.parse(await file.text()); if (data.app !== 'printworks-3d') throw new Error('This is not a Printworks 3D scene file.');
    world.clearScene(); S.slots = {}; S.counts = {}; S.per = {}; S.models = []; renderModels(); Object.assign(S, { info: null, r: null, rKey: null, rRaw: null, name: '', cache: new Map() }); sceneCount();
    const kinds = Object.keys(data.products);
    for (const kind of kinds) {
      const prod = data.products[kind]; busy('Rebuilding the ' + (NAMES[kind] || kind).toLowerCase());
      setProduct(kind);
      if (prod.pdf) await loadFile(new File([await fromB64(prod.pdf.b64)], prod.pdf.name, { type: 'application/pdf' }));
      if (prod.models) for (const m of prod.models) await loadModel(new File([await fromB64(m.b64)], m.name), true, m.h);
      else if (prod.model) await loadModel(new File([await fromB64(prod.model.b64)], prod.model.name), true);
      for (const [id, v] of Object.entries(prod.inputs)) { const el = $(id); if (!el) continue; if (el.type === 'checkbox') el.checked = !!v; else el.value = v; }
      if (kind === 'box' && prod.box) { S.box = prod.box; writeDims(); renderFaceTable(); }
      if (kind === 'booklet') { $('bkOpenCtl').hidden = $('bkMode').value !== 'open'; $('bkClosedCtl').hidden = $('bkMode').value === 'open'; }
      await rebuild(false); if (!S.built) continue;
      $('addChk').checked = true; $('addChk').dispatchEvent(new Event('change'));
    }
    setProduct('scene'); // attaches every model to the table before the layout is applied
    for (const it of data.items) {
      let node = null; const slot = S.slots[it.kind]; if (!slot) continue;
      if (!it.dup) node = slot.node; else { node = world.duplicateItem(slot.node); node.userData.kind = null; node.userData.srcKind = it.kind; }
      node.position.set(it.x, it.y, it.z); node.rotation.set(it.rx || 0, it.ry, it.rz || 0); node.userData.lift = it.lift || 0; world.fixShadow(node);
    }
    if (data.infinite !== undefined) { $('infinite').checked = !!data.infinite; world.infinite = !!data.infinite; }
    if (data.table) { await new Promise(res => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); $('tableMode').value = data.table.mode || 'tile'; tableModeUi(); $('tableTile').value = data.table.tile || 60; $('tableTileOut').textContent = $('tableTile').value + ' cm'; setTableImage(c, data.table.name || 'your image'); res(); }; im.onerror = res; im.src = data.table.dataUrl; }); }
    else if (data.look && data.look.table === 'custom') data.look.table = 'dark';
    for (const [id, v] of Object.entries(data.look || {})) { const el = $(id); if (!el) continue; el.value = v; el.dispatchEvent(new Event('change')); el.dispatchEvent(new Event('input')); }
    world.updateExtent();
    if (data.camera) { world.controls.target.set(...data.camera.target); world.setOrbit(data.camera.az, data.camera.el, data.camera.dist); world.controls.update(); }
    sceneCount(); renderItems(); world.renderNow(); note('sceneNote', 'Opened ' + file.name + '.', 'good');
  } catch (e) { console.error(e); note('sceneNote', 'Could not open that scene: ' + (e.message || e), 'bad'); }
  finally { busy(''); }
}
$('sceneSave').addEventListener('click', saveScene);
$('sceneOpen').addEventListener('click', () => $('sceneFile').click());
$('sceneFile').addEventListener('change', e => { openScene(e.target.files[0]); e.target.value = ''; });

// drag items about on the table
{
  const stage = $('stage'); let drag = null;
  stage.addEventListener('pointerdown', e => {
    if (!world.sceneMode || e.button !== 0 || e.target !== world.renderer.domElement) return;
    const node = world.pick(e); if (!node) { if (world.selected) world.select(null); return; }
    world.select(node); const gp = world.groundPoint(e); if (!gp) return;
    drag = { node, dx: node.position.x - gp.x, dz: node.position.z - gp.z, riders: world.ridersOf(node), snap: sceneSnap(), p0: node.position.clone() }; e.stopPropagation(); e.preventDefault(); stage.style.cursor = 'grabbing';
  }, true);
  window.addEventListener('pointermove', e => {
    if (!drag) return; const gp = world.groundPoint(e); if (!gp) return;
    const n = drag.node, nx = gp.x + drag.dx, nz = gp.z + drag.dz, mx = nx - n.position.x, mz = nz - n.position.z, y0 = n.position.y;
    n.position.x = nx; n.position.z = nz; world.settle(n); const my = n.position.y - y0; // rest on whatever is under it; things standing on it travel along
    for (const r of drag.riders) { r.position.x += mx; r.position.z += mz; r.position.y += my; world.fixShadow(r); } world.updateSel();
  });
  window.addEventListener('pointerup', () => { if (!drag) return; if (drag.node.position.distanceTo(drag.p0) > 0.05) sceneHist.push(drag.snap); drag = null; stage.style.cursor = ''; world.updateExtent(); });
  window.addEventListener('keydown', e => {
    if (!world.sceneMode || !world.selected || /input|select|textarea/i.test((e.target.tagName || ''))) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { $('itDel').click(); e.preventDefault(); }
    else if (e.key === 'r' || e.key === 'R') { $('itLeft').click(); }
  });
}

/* ---------------------------------------------------------------- undo and redo */
/* two histories: the box panels (the page editor and the panel table) and the scene (moves, turns, tilts, delete, duplicate) */
const mkHist = (snap, restore, ui) => {
  const h = { undo: [], redo: [], last: 0, push(state) { h.undo.push(state); if (h.undo.length > 100) h.undo.shift(); h.redo.length = 0; ui(); }, ui,
    step(from, to) { if (!from.length) return false; to.push(snap()); restore(from.pop()); ui(); return true; } };
  h.doUndo = () => h.step(h.undo, h.redo); h.doRedo = () => h.step(h.redo, h.undo); return h;
};
const mapHist = mkHist(() => JSON.stringify(S.box.faces), st => { S.box.faces = JSON.parse(st); if (!modal.hidden) drawMap(); syncSizeFromFaces(); renderFaceTable(); rebuildSoon(); }, () => {
  for (const [u, r] of [['mapUndo', 'mapRedo']]) { $(u).disabled = !mapHist.undo.length; $(r).disabled = !mapHist.redo.length; }
});
$('mapUndo').addEventListener('click', () => mapHist.doUndo()); $('mapRedo').addEventListener('click', () => mapHist.doRedo());
const sceneSnap = () => ({ items: world.items.map(n => ({ n, x: n.position.x, y: n.position.y, z: n.position.z, rx: n.rotation.x, ry: n.rotation.y, rz: n.rotation.z, lift: n.userData.lift || 0 })), slots: { ...S.slots } });
const sceneHist = mkHist(sceneSnap, snap => {
  const keep = new Set(snap.items.map(i => i.n));
  for (const n of world.items) if (!keep.has(n)) world.sceneGroup.remove(n);
  world.items = snap.items.map(i => i.n); world.select(null);
  for (const i of snap.items) { const n = i.n; if (!n.parent) world.sceneGroup.add(n); n.position.set(i.x, i.y, i.z); n.rotation.set(i.rx, i.ry, i.rz); n.userData.lift = i.lift; n.updateMatrixWorld(true); world.fixShadow(n); }
  S.slots = { ...snap.slots }; world.updateExtent(); world.refreshMirror(); renderItems(); sceneCount(); $('exportBtn').disabled = !world.items.length; world.renderNow();
}, () => { $('undoBtn').disabled = !sceneHist.undo.length; $('redoBtn').disabled = !sceneHist.redo.length; });
$('undoBtn').addEventListener('click', () => sceneHist.doUndo()); $('redoBtn').addEventListener('click', () => sceneHist.doRedo());
/* remember the scene just before something changes it */
const pushScene = (key) => { const now = performance.now(); if (key && sceneHist.key === key && now - sceneHist.last < 700) { sceneHist.last = now; return; } sceneHist.key = key || null; sceneHist.last = now; sceneHist.push(sceneSnap()); };
for (const id of ['itLeft', 'itRight', 'itStand', 'itFlat', 'itSide', 'itDup', 'itDel', 'nuL', 'nuR', 'nuB', 'nuF', 'tidyBtn', 'aroundBtn']) $(id).addEventListener('click', () => pushScene(id.startsWith('nu') ? 'nudge' : null), true);
for (const id of ['itRot', 'itTilt', 'itLean', 'itLift']) { const el = $(id); let pend = null; const start = () => { if (!pend) pend = sceneSnap(); }; el.addEventListener('pointerdown', start); el.addEventListener('keydown', start); el.addEventListener('change', () => { if (pend) { sceneHist.push(pend); pend = null; } }); }
window.addEventListener('keydown', e => { // arrow nudges and Delete are changes too
  if (!world.sceneMode || !world.selected || /input|select|textarea/i.test(e.target.tagName || '')) return;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) pushScene('nudge'); else if (e.key === 'Delete' || e.key === 'Backspace' || e.key === 'r' || e.key === 'R') pushScene(null);
}, true);
window.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'z') return; const t = e.target, tag = (t.tagName || '').toLowerCase();
  if (tag === 'textarea' || (tag === 'input' && !['range', 'checkbox', 'button'].includes(t.type))) return; // text boxes keep their own undo
  const redo = e.shiftKey; const hist = !modal.hidden ? mapHist : world.sceneMode ? sceneHist : S.product === 'box' ? mapHist : null; if (!hist) return;
  e.preventDefault(); redo ? hist.doRedo() : hist.doUndo();
});

/* ---------------------------------------------------------------- panel map editor */
const modal = $('mapModal'); let mapPage = 0, mapScale = 1, mapDims = null;
$('editMap').addEventListener('click', async () => {
  if (!S.info) { note('boxNote', 'Drop in a PDF first.', 'warn'); return; }
  modal.hidden = false; const f = Object.values(S.box.faces)[0]; mapPage = f ? f.page : 0; await drawMap();
});
$('mapClose').addEventListener('click', () => { modal.hidden = true; syncSizeFromFaces(); renderFaceTable(); rebuild(false); });
async function drawMap() {
  const n = S.info.pages.length; const tabs = $('mapTabs'); tabs.innerHTML = '';
  const used = [...new Set(Object.values(S.box.faces).map(f => f.page))].sort((a, b) => a - b); if (!used.includes(mapPage)) used.push(mapPage);
  for (const p of used.slice(0, 8)) { const b = document.createElement('button'); b.textContent = 'Page ' + (p + 1); b.className = p === mapPage ? 'on' : ''; b.onclick = () => { mapPage = p; drawMap(); }; tabs.appendChild(b); }
  const raw = await ensureRaw(); const prev = await P.renderPreview(raw, mapPage, 1100); mapScale = prev.scale; mapDims = prev;
  const cv = $('mapCanvas'); cv.width = prev.canvas.width; cv.height = prev.canvas.height; cv.getContext('2d').drawImage(prev.canvas, 0, 0);
  const st = $('mapStage'); st.querySelectorAll('.mrect').forEach(e => e.remove());
  for (const f of FACES) { const a = S.box.faces[f.id]; if (!a || a.page !== mapPage) continue; const el = document.createElement('div'); el.className = 'mrect'; el.dataset.face = f.id; el.style.color = f.color; el.style.borderColor = f.color; el.style.background = f.color + '22';
    el.innerHTML = `<b style="background:${f.color}">${f.label}</b><i class="tl"></i><i class="tr"></i><i class="bl"></i><i class="br"></i>`; st.appendChild(el); placeRect(el, a.rect); wireRect(el, a); }
}
function disp() { const cv = $('mapCanvas'); return mapScale * (cv.clientWidth / cv.width); }
function placeRect(el, r) { const k = disp(), H = mapDims.height; el.style.left = r.x0 * k + 'px'; el.style.top = (H - r.y1) * k + 'px'; el.style.width = (r.x1 - r.x0) * k + 'px'; el.style.height = (r.y1 - r.y0) * k + 'px'; }
function wireRect(el, a) {
  el.addEventListener('pointerdown', ev => {
    ev.preventDefault(); const before = JSON.stringify(S.box.faces); el.setPointerCapture(ev.pointerId); const corner = ev.target.tagName === 'I' ? ev.target.className : 'move'; const k = disp(); const sx = ev.clientX, sy = ev.clientY; const r0 = { ...a.rect };
    const mv = e => {
      const dx = (e.clientX - sx) / k, dy = -(e.clientY - sy) / k; const r = { ...r0 };
      if (corner === 'move') { r.x0 += dx; r.x1 += dx; r.y0 += dy; r.y1 += dy; }
      if (corner === 'tl') { r.x0 += dx; r.y1 += dy; } if (corner === 'tr') { r.x1 += dx; r.y1 += dy; } if (corner === 'bl') { r.x0 += dx; r.y0 += dy; } if (corner === 'br') { r.x1 += dx; r.y0 += dy; }
      if (r.x1 - r.x0 < 10 || r.y1 - r.y0 < 10) return; a.rect = r; placeRect(el, r);
    };
    const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); if (JSON.stringify(S.box.faces) !== before) mapHist.push(before); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
  });
}
function syncSizeFromFaces() {
  const f = S.box.faces, b = S.box; if (f.front) { const s = mm(f.front.rect); b.w = round1(s.w); b.h = round1(s.h); }
  const d = []; if (f.left) d.push(mm(f.left.rect).w); if (f.right) d.push(mm(f.right.rect).w); if (f.top) d.push(mm(f.top.rect).h); if (f.bottom) d.push(mm(f.bottom.rect).h);
  if (d.length) b.d = round1(d.reduce((x, y) => x + y, 0) / d.length); writeDims();
}

/* ---------------------------------------------------------------- blank panel template */
$('tplBtn').addEventListener('click', async () => {
  const L = window.PDFLib, W = +$('dw').value || 207, H = +$('dh').value || 207, D = +$('dd').value || 50, M = 40, pt = v => v / K;
  const doc = await L.PDFDocument.create(); doc.setSubject(`PW-PANELS W=${W};H=${H};D=${D}`); doc.setTitle(`3D World panel template ${W}x${H}x${D}`); doc.setCreator('Printworks 3D World');
  const font = await doc.embedFont(L.StandardFonts.HelveticaBold); const rgb = L.rgb;
  const mk = (title, rects, back) => {
    const pw = back ? W + 2 * M : W + 2 * D + 2 * M, ph = back ? H + 2 * M : H + 2 * D + 2 * M; const pg = doc.addPage([pt(pw), pt(ph)]);
    for (const r of rects) {
      pg.drawRectangle({ x: pt(r.x), y: pt(r.y), width: pt(r.w), height: pt(r.h), borderColor: rgb(0.1, 0.6, 0.2), borderWidth: 0.8, color: rgb(0.96, 0.98, 0.96) });
      pg.drawRectangle({ x: pt(r.x - 3), y: pt(r.y - 3), width: pt(r.w + 6), height: pt(r.h + 6), borderColor: rgb(0.1, 0.5, 0.8), borderWidth: 0.5, borderDashArray: [3, 3] });
      pg.drawRectangle({ x: pt(r.x + 5), y: pt(r.y + 5), width: pt(r.w - 10), height: pt(r.h - 10), borderColor: rgb(0.8, 0.2, 0.2), borderWidth: 0.4, borderDashArray: [2, 2] });
      pg.drawText(`${r.name}  ${round1(r.w)} × ${round1(r.h)} mm`, { x: pt(r.x + 8), y: pt(r.y + r.h - 14), size: 9, font, color: rgb(0.2, 0.3, 0.25) });
      if (r.arrow) pg.drawText('↑ up', { x: pt(r.x + r.w / 2 - 8), y: pt(r.y + r.h / 2), size: 9, font, color: rgb(0.5, 0.5, 0.5) });
    }
    pg.drawText(title, { x: pt(6), y: pt(6), size: 8, font, color: rgb(0.4, 0.4, 0.4) }); return pg;
  };
  mk('Page 1 — front and sides. Green = fold lines, blue = 3 mm bleed, red = 5 mm safe area. Fold-over sides sit around the front.', [
    { name: 'FRONT', x: M + D, y: M + D, w: W, h: H, arrow: true }, { name: 'LEFT', x: M, y: M + D, w: D, h: H }, { name: 'RIGHT', x: M + D + W, y: M + D, w: D, h: H },
    { name: 'TOP', x: M + D, y: M + D + H, w: W, h: D }, { name: 'BOTTOM', x: M + D, y: M, w: W, h: D }], false);
  mk('Page 2 — back panel.', [{ name: 'BACK', x: M, y: M, w: W, h: H, arrow: true }], true);
  const bytes = await doc.save(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })); a.download = `panel-template-${W}x${H}x${D}mm.pdf`; document.body.appendChild(a); a.click(); a.remove();
  note('boxNote', 'Template downloaded. Place your artwork into it in InDesign, export a PDF, and drop it back in here. The sizes are remembered inside the file.', 'good');
});

if (new URLSearchParams(location.search).has('demo')) setProduct('dice');
else if (!new URLSearchParams(location.search).has('blank')) loadExample();
