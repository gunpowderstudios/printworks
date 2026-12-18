/* 3D World: read a PDF (usually a printer's dieline), find the panels, hide the dieline strokes and
   render each panel to a canvas for use as a texture. Everything runs in the browser.
   Needs window.PDFLib (pdf-lib) and window.PW.preflight.parseOps (js/preflight.js). */

const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs';
const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs';
export const PT_TO_MM = 25.4 / 72;
const EPS = 0.9; // points

let pdfjsPromise = null;
export function getPdfJs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (!pdfjsPromise) pdfjsPromise = import(PDFJS).then(m => { m.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; return m; });
  return pdfjsPromise;
}

/* ---- names used for dieline strokes ----------------------------------------------------- */
const ROLE_TESTS = [
  ['cut', /(die|cut|knife|crease|fold|score|perf)/i],
  ['bleed', /bleed/i],
  ['safety', /(safe|margin)/i],
  ['guide', /(glue|template|guide|dimension|panel)/i]
];
const roleOf = name => { for (const [r, re] of ROLE_TESTS) if (re.test(name)) return r; return null; };

/* ---- reading one page's content --------------------------------------------------------- */
function joinContent(doc, page) {
  const L = window.PDFLib, ctx = doc.context;
  const c = page.node.Contents();
  const streams = c instanceof L.PDFArray ? c.asArray().map(x => ctx.lookup(x)) : c ? [c] : [];
  const parts = streams.map(s => L.decodePDFRawStream(s).decode());
  let n = 0; for (const p of parts) n += p.length + 1;
  const out = new Uint8Array(n); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; out[o++] = 10; }
  return out;
}

function colourSpaceNames(doc, page) {
  const L = window.PDFLib, ctx = doc.context, names = {};
  try {
    const res = page.node.Resources(); const d = res && res.lookup(L.PDFName.of('ColorSpace'));
    if (!d || !d.entries) return names;
    for (const [k, v] of d.entries()) {
      const o = ctx.lookup(v);
      if (o instanceof L.PDFArray) {
        const a = o.asArray().map(x => ctx.lookup(x)); const kind = a[0] && a[0].decodeText ? a[0].decodeText() : '';
        if (kind === 'Separation' && a[1] && a[1].decodeText) names[k.decodeText()] = a[1].decodeText();
        else if (kind === 'DeviceN' && a[1] instanceof L.PDFArray) names[k.decodeText()] = a[1].asArray().map(x => (x.decodeText ? x.decodeText() : '')).join('+');
      }
    }
  } catch (e) { /* no colour spaces */ }
  return names;
}

const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];

/* Walk the page content once: find the spot-colour strokes that are dieline marks, remember their
   straight segments, and note which paint operators to turn into "end path, don't paint". */
function scanPage(doc, page) {
  const bytes = joinContent(doc, page);
  const ops = window.PW.preflight.parseOps(bytes);
  const names = colourSpaceNames(doc, page);
  const segs = { h: [], v: [] }; const roles = new Map(); const edits = [];
  let ctm = [1, 0, 0, 1, 0, 0]; const stack = []; let sCS = '', fCS = '';
  let cur = null, subs = [];
  const P = (x, y) => [x * ctm[0] + y * ctm[2] + ctm[4], x * ctm[1] + y * ctm[3] + ctm[5]];
  const addSeg = (a, b) => {
    if (Math.abs(a[1] - b[1]) < 0.01 && Math.abs(a[0] - b[0]) > 0.01) segs.h.push({ c: a[1], a: Math.min(a[0], b[0]), b: Math.max(a[0], b[0]) });
    else if (Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) > 0.01) segs.v.push({ c: a[0], a: Math.min(a[1], b[1]), b: Math.max(a[1], b[1]) });
  };
  let pending = [];
  const flushTo = role => { if (role === 'cut') for (const s of pending) addSeg(s[0], s[1]); pending = []; };
  const noteRole = (name, role) => { const k = name + '|' + role; roles.set(k, (roles.get(k) || { name, role, paints: 0 })); roles.get(k).paints++; };
  for (const o of ops) {
    const a = o.args;
    switch (o.op) {
      case 'q': stack.push([ctm, sCS, fCS]); break;
      case 'Q': { const t = stack.pop(); if (t) [ctm, sCS, fCS] = t; break; }
      case 'cm': if (a.length >= 6) ctm = mul(a.slice(-6), ctm); break;
      case 'CS': sCS = names[a[0] && a[0].n] || ''; break;
      case 'cs': fCS = names[a[0] && a[0].n] || ''; break;
      case 'G': case 'RG': case 'K': sCS = ''; break;
      case 'g': case 'rg': case 'k': fCS = ''; break;
      case 'm': cur = P(a[0], a[1]); subs.push(cur); break;
      case 'l': { const p = P(a[0], a[1]); if (cur) pending.push([cur, p]); cur = p; break; }
      case 'c': { const p = P(a[4], a[5]); cur = p; break; }
      case 'v': case 'y': { const p = P(a[2], a[3]); cur = p; break; }
      case 're': { const x = a[0], y = a[1], w = a[2], h = a[3]; const p = [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)]; pending.push([p[0], p[1]], [p[1], p[2]], [p[2], p[3]], [p[3], p[0]]); cur = p[0]; subs.push(cur); break; }
      case 'h': if (cur && subs.length) { pending.push([cur, subs[subs.length - 1]]); cur = subs[subs.length - 1]; } break;
      case 'S': case 's': case 'B': case 'B*': case 'b': case 'b*': {
        const role = roleOf(sCS || '');
        if (role) {
          noteRole(sCS, role); flushTo(role);
          const rep = o.op === 'S' || o.op === 's' ? 'n' : (o.op === 'B' || o.op === 'b') ? 'f' : 'f*';
          edits.push({ p: o.p, e: o.e, text: o.op === 'b' || o.op === 'b*' ? 'h ' + rep : rep, role, name: sCS });
        } else pending = [];
        subs = []; cur = null; break;
      }
      case 'f': case 'F': case 'f*': {
        const role = roleOf(fCS || '');
        if (role) { noteRole(fCS, role); edits.push({ p: o.p, e: o.e, text: 'n', role, name: fCS }); }
        pending = []; subs = []; cur = null; break;
      }
      case 'n': pending = []; subs = []; cur = null; break;
      default: break;
    }
  }
  return { bytes, segs, roles: [...roles.values()], edits };
}

/* ---- merge coordinates into lines with covered spans ------------------------------------ */
function mergeLines(list) {
  const sorted = list.slice().sort((x, y) => x.c - y.c); const lines = [];
  for (const s of sorted) {
    let L = lines[lines.length - 1];
    if (!L || s.c - L.c > EPS) { L = { c: s.c, spans: [] }; lines.push(L); }
    L.spans.push([s.a, s.b]);
  }
  for (const L of lines) {
    L.spans.sort((p, q) => p[0] - q[0]); const m = [];
    for (const sp of L.spans) { const t = m[m.length - 1]; if (t && sp[0] <= t[1] + EPS) t[1] = Math.max(t[1], sp[1]); else m.push([sp[0], sp[1]]); }
    L.spans = m;
  }
  return lines;
}
const covers = (L, a, b) => !!L && L.spans.some(([s, e]) => s <= a + EPS && e >= b - EPS);

/* Find the front panel as a closed rectangle with a neighbouring panel on each side. */
export function detectPanels(segs) {
  const H = mergeLines(segs.h), V = mergeLines(segs.v); let best = null;
  for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) {
    const x0 = V[i].c, x1 = V[j].c; if (x1 - x0 < 20) continue;
    for (let k = 0; k < H.length; k++) for (let l = k + 1; l < H.length; l++) {
      const y0 = H[k].c, y1 = H[l].c; if (y1 - y0 < 20) continue;
      if (!(covers(V[i], y0, y1) && covers(V[j], y0, y1) && covers(H[k], x0, x1) && covers(H[l], x0, x1))) continue;
      const arm = {};
      // top: a horizontal line above spanning x0..x1 with both side lines reaching it
      for (const L of H) if (L.c > y1 + 5 && covers(L, x0, x1) && covers(V[i], y1, L.c) && covers(V[j], y1, L.c)) { arm.top = { x0, x1, y0: y1, y1: L.c }; break; }
      for (let q = H.length - 1; q >= 0; q--) { const L = H[q]; if (L.c < y0 - 5 && covers(L, x0, x1) && covers(V[i], L.c, y0) && covers(V[j], L.c, y0)) { arm.bottom = { x0, x1, y0: L.c, y1: y0 }; break; } }
      for (let q = V.length - 1; q >= 0; q--) { const L = V[q]; if (L.c < x0 - 5 && covers(L, y0, y1) && covers(H[k], L.c, x0) && covers(H[l], L.c, x0)) { arm.left = { x0: L.c, x1: x0, y0, y1 }; break; } }
      for (const L of V) if (L.c > x1 + 5 && covers(L, y0, y1) && covers(H[k], x1, L.c) && covers(H[l], x1, L.c)) { arm.right = { x0: x1, x1: L.c, y0, y1 }; break; }
      const n = Object.keys(arm).length; const score = n * 1e9 + (x1 - x0) * (y1 - y0);
      if (n >= 2 && (!best || score > best.score)) best = { score, arms: n, front: { x0, y0, x1, y1 }, ...arm };
    }
  }
  return best;
}

/* ---- public: open a PDF --------------------------------------------------------------------- */
export async function openPdf(file, onProgress = () => {}) {
  const L = window.PDFLib; const bytes = new Uint8Array(await file.arrayBuffer());
  onProgress('Reading the PDF');
  const doc = await L.PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
  const pages = doc.getPages().map((pg, i) => {
    const mb = pg.getMediaBox(); const cb = pg.getCropBox ? pg.getCropBox() : mb;
    return { index: i, pt: { w: cb.width, h: cb.height } };
  });
  const info = { name: file.name, bytes, doc, pages, scans: [], hidden: [], patchedBytes: null };
  doc.getPages().forEach((pg, i) => {
    onProgress(`Looking for dieline lines on page ${i + 1} of ${pages.length}`);
    let scan; try { scan = scanPage(doc, pg); } catch (e) { console.warn('scan failed', e); scan = { bytes: null, segs: { h: [], v: [] }, roles: [], edits: [] }; }
    const det = detectPanels(scan.segs);
    pages[i].roles = scan.roles; pages[i].detect = det; info.scans[i] = scan;
  });
  return info;
}

/* Apply the "hide dieline" edits and return the bytes pdf.js should render. */
export async function patchedBytes(info, hideRoles = ['cut', 'bleed', 'safety', 'guide']) {
  const L = window.PDFLib; const doc = info.doc; let changed = false;
  doc.getPages().forEach((pg, i) => {
    const scan = info.scans[i]; if (!scan || !scan.bytes) return;
    const edits = scan.edits.filter(e => hideRoles.includes(e.role)).sort((a, b) => b.p - a.p); if (!edits.length) return;
    let src = scan.bytes; const dec = new TextDecoder('latin1'), parts = [];
    let end = src.length; const chunks = [];
    for (const e of edits) { chunks.unshift(src.subarray(e.e, end)); chunks.unshift(new TextEncoder().encode(e.text)); end = e.p; }
    chunks.unshift(src.subarray(0, end));
    let n = 0; for (const c of chunks) n += c.length; const out = new Uint8Array(n); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
    const stream = doc.context.flateStream(out);
    pg.node.set(L.PDFName.of('Contents'), doc.context.register(stream)); changed = true;
  });
  return changed ? new Uint8Array(await doc.save({ useObjectStreams: false })) : info.bytes;
}

export async function openRenderer(info, hideRoles) {
  const pdfjs = await getPdfJs();
  const data = hideRoles && hideRoles.length ? await patchedBytes(info, hideRoles) : info.bytes;
  const pdf = await pdfjs.getDocument({ data: data.slice() }).promise;
  return pdf;
}

/* Render one panel rectangle (PDF points, origin bottom-left) from a page to a canvas.
   `rect` = {x0,y0,x1,y1}; `px` = wanted pixel length of the longest edge. */
export async function renderRect(pdf, pageIndex, rect, px, opts = {}) {
  const page = await pdf.getPage(pageIndex + 1);
  const base = page.getViewport({ scale: 1 }); const rw = rect.x1 - rect.x0, rh = rect.y1 - rect.y0;
  let s = px / Math.max(rw, rh);
  const maxSide = opts.maxSide || 9000, maxArea = opts.maxArea || 100e6;
  s = Math.min(s, maxSide / base.width, maxSide / base.height, Math.sqrt(maxArea / (base.width * base.height)));
  const vp = page.getViewport({ scale: s });
  // render only the region we need, to keep memory small
  const r = vp.convertToViewportRectangle([rect.x0, rect.y0, rect.x1, rect.y1]);
  const x = Math.min(r[0], r[2]), y = Math.min(r[1], r[3]), w = Math.abs(r[2] - r[0]), h = Math.abs(r[3] - r[1]);
  const cw = Math.max(2, Math.round(w)), ch = Math.max(2, Math.round(h));
  const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
  const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch);
  await page.render({ canvasContext: ctx, viewport: vp, transform: [1, 0, 0, 1, -x, -y], background: '#ffffff' }).promise;
  return canvas;
}

/* Small preview of a whole page for the panel map. Returns {canvas, scale} (scale = canvas px per point). */
export async function renderPreview(pdf, pageIndex, maxPx = 900) {
  const page = await pdf.getPage(pageIndex + 1); const base = page.getViewport({ scale: 1 });
  const s = maxPx / Math.max(base.width, base.height); const vp = page.getViewport({ scale: s });
  const canvas = document.createElement('canvas'); canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
  const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp, background: '#ffffff' }).promise;
  return { canvas, scale: s, width: base.width, height: base.height };
}

/* Turn a canvas into a rotated / flipped copy. rot is 0, 90, 180 or 270 clockwise. */
export function orient(canvas, rot = 0, flipH = false) {
  rot = ((rot % 360) + 360) % 360; if (!rot && !flipH) return canvas;
  const swap = rot === 90 || rot === 270; const out = document.createElement('canvas');
  out.width = swap ? canvas.height : canvas.width; out.height = swap ? canvas.width : canvas.height;
  const c = out.getContext('2d'); c.translate(out.width / 2, out.height / 2); c.rotate(rot * Math.PI / 180); if (flipH) c.scale(-1, 1);
  c.drawImage(canvas, -canvas.width / 2, -canvas.height / 2); return out;
}
