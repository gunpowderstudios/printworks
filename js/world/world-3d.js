/* 3D World: the scene, the products and the PNG export. All in the browser, nothing uploaded. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/RoundedBoxGeometry.js';

const CM = 0.1; // the scene is in centimetres; every input is in millimetres

export const FINISHES = {
  matte: { label: 'Matt', roughness: 0.82, clearcoat: 0, clearcoatRoughness: 0.6, env: 0.45 },
  satin: { label: 'Satin', roughness: 0.52, clearcoat: 0.18, clearcoatRoughness: 0.45, env: 0.6 },
  gloss: { label: 'Gloss', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.07, env: 0.85 },
  soft: { label: 'Soft-touch', roughness: 0.96, clearcoat: 0, clearcoatRoughness: 0.6, env: 0.35 }
};
export const LIGHTS = {
  studio: { label: 'Studio', key: 1.9, fill: 0.9, hemi: 0.55, env: 1 },
  soft: { label: 'Soft', key: 1.1, fill: 1.0, hemi: 0.95, env: 1.1 },
  dramatic: { label: 'Dramatic', key: 2.9, fill: 0.25, hemi: 0.25, env: 0.75 }
};
export const VIEWS = {
  left: { label: 'Front left', az: -34, el: 17 },
  right: { label: 'Front right', az: 34, el: 17 },
  front: { label: 'Front', az: 0, el: 3 },
  backLeft: { label: 'Back left', az: -146, el: 17 },
  backRight: { label: 'Back right', az: 146, el: 17 },
  back: { label: 'Back', az: 180, el: 3 },
  top: { label: 'From above', az: -20, el: 62 }
};

const deg = d => d * Math.PI / 180;

export function canvasTexture(canvas, renderer) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 8; t.needsUpdate = true; return t;
}

export class World3D {
  constructor(container, hooks = {}) {
    this.el = container; this.hooks = hooks;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setClearColor(0x000000, 0); this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.appendChild(this.renderer.domElement); this.renderer.domElement.className = 'w3d-canvas';
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(22, 1, 1, 4000); this.scene.add(this.camera);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.09; this.controls.rotateSpeed = 0.8; this.controls.screenSpacePanning = true;
    this.controls.addEventListener('change', () => this.dirty());
    const pm = new THREE.PMREMGenerator(this.renderer); this.envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environment = this.envTex; pm.dispose();
    // lights ride with the camera so the shading stays the same from every angle
    this.key = new THREE.DirectionalLight(0xffffff, 1.9); this.key.position.set(-5, 7, 8); this.camera.add(this.key); this.camera.add(this.key.target); this.key.target.position.set(0, 0, -20);
    this.fill = new THREE.DirectionalLight(0xffffff, 0.9); this.fill.position.set(7, 1, 6); this.camera.add(this.fill); this.camera.add(this.fill.target); this.fill.target.position.set(0, 0, -20);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xb9b3aa, 0.55); this.scene.add(this.hemi);
    this.product = null; this.size = { w: 100, h: 100, d: 30 }; this.shadowMesh = null;
    this.opts = { finish: 'satin', light: 'studio', shadow: 0.5, bg: 'transparent' };
    this.needs = true; this.anim = null; this.running = true;
    this.resize(); new ResizeObserver(() => this.resize()).observe(container);
    const loop = t => { requestAnimationFrame(loop); this.tick(t); }; requestAnimationFrame(loop);
    this.applyLight();
  }

  dirty() { this.needs = true; }
  resize() {
    const w = Math.max(10, this.el.clientWidth), h = Math.max(10, this.el.clientHeight);
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.dirty();
  }
  tick(now) {
    if (this.anim) {
      const a = this.anim, k = Math.min(1, (now - a.t0) / a.ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      this.setOrbit(a.from.az + (a.to.az - a.from.az) * e, a.from.el + (a.to.el - a.from.el) * e, a.from.dist + (a.to.dist - a.from.dist) * e);
      if (k >= 1) this.anim = null;
    }
    const moved = this.controls.update(); // damping and auto-rotate
    if (this.needs || moved || this.controls.autoRotate) { this.needs = false; this.renderer.render(this.scene, this.camera); }
  }
  renderNow() { this.controls.update(); this.renderer.render(this.scene, this.camera); }

  /* ---- camera ---------------------------------------------------------------------------- */
  target() { return new THREE.Vector3(0, this.size.h * CM / 2, 0); }
  radius() { const s = this.size; return 0.5 * Math.hypot(s.w, s.h, s.d) * CM; }
  fitDistance(margin = 1.18) { const r = this.radius(); return r / Math.sin(deg(this.camera.fov) / 2) * margin; }
  getOrbit() {
    const o = this.camera.position.clone().sub(this.controls.target); const dist = o.length();
    return { az: Math.atan2(o.x, o.z) * 180 / Math.PI, el: Math.asin(o.y / dist) * 180 / Math.PI, dist };
  }
  setOrbit(az, el, dist) {
    const t = this.controls.target, a = deg(az), e = deg(el);
    this.camera.position.set(t.x + dist * Math.cos(e) * Math.sin(a), t.y + dist * Math.sin(e), t.z + dist * Math.cos(e) * Math.cos(a));
    this.camera.lookAt(t); this.dirty();
  }
  view(name, animate = true) {
    const v = { ...(VIEWS[name] || VIEWS.left) }; const dist = this.fitDistance(); this.controls.target.copy(this.target());
    const minEl = this.product && this.product.userData.minEl; if (minEl && v.el < minEl) v.el = minEl;
    if (!animate) { this.setOrbit(v.az, v.el, dist); this.controls.update(); return; }
    this.anim = { t0: performance.now(), ms: 650, from: this.getOrbit(), to: { az: v.az, el: v.el, dist } };
    // take the short way round
    let d = this.anim.to.az - this.anim.from.az; while (d > 180) d -= 360; while (d < -180) d += 360; this.anim.to.az = this.anim.from.az + d;
  }
  /* keep the angle, change the distance (after the product changed size) */
  refit() { const o = this.getOrbit(); this.controls.target.copy(this.target()); this.setOrbit(o.az, o.el, this.fitDistance()); this.controls.update(); }
  setLens(fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); this.dirty(); }
  spin(on) { this.controls.autoRotate = on; this.controls.autoRotateSpeed = 2.2; this.dirty(); }

  /* ---- look ------------------------------------------------------------------------------- */
  applyLight() {
    const L = LIGHTS[this.opts.light] || LIGHTS.studio; this.key.intensity = L.key; this.fill.intensity = L.fill; this.hemi.intensity = L.hemi; this.lightEnv = L.env;
    this.applyFinish();
  }
  applyFinish() {
    const f = FINISHES[this.opts.finish] || FINISHES.satin; if (!this.product) return;
    this.product.traverse(o => {
      if (!o.isMesh) return; const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m.userData.finish) continue;
        const dice = m.userData.finish === 'dice'; m.roughness = m.userData.finish === 'paper' ? 0.95 : dice ? 0.3 : f.roughness; m.clearcoat = m.userData.finish === 'paper' ? 0 : dice ? 0.8 : f.clearcoat; m.clearcoatRoughness = f.clearcoatRoughness;
        m.envMapIntensity = (m.userData.finish === 'paper' ? 0.35 : f.env) * (this.lightEnv || 1); m.needsUpdate = true;
      }
    });
    this.dirty();
  }
  setOption(k, v) {
    this.opts[k] = v;
    if (k === 'finish') this.applyFinish();
    if (k === 'light') this.applyLight();
    if (k === 'shadow') this.updateShadow();
    if (k === 'bg') this.hooks.onBg && this.hooks.onBg(v);
    this.dirty();
  }
  material(map, color = 0xffffff, kind = 'print') {
    const m = new THREE.MeshPhysicalMaterial({ map: map || null, color: map ? 0xffffff : color, roughness: 0.6, metalness: 0 });
    m.userData.finish = kind; return m;
  }

  /* ---- products --------------------------------------------------------------------------- */
  setProduct(group, size) {
    if (this.product) { this.scene.remove(this.product); this.disposeTree(this.product); }
    this.product = group; this.size = size; this.scene.add(group); this.applyFinish(); this.updateShadow();
  }
  disposeTree(o) {
    o.traverse(x => { if (x.geometry) x.geometry.dispose(); const ms = x.material ? (Array.isArray(x.material) ? x.material : [x.material]) : []; for (const m of ms) { if (m.map) m.map.dispose(); m.dispose(); } });
  }
  updateShadow() {
    if (this.shadowMesh) { this.scene.remove(this.shadowMesh); this.shadowMesh.geometry.dispose(); this.shadowMesh.material.map.dispose(); this.shadowMesh.material.dispose(); this.shadowMesh = null; }
    const k = this.opts.shadow; if (!k || !this.product) return;
    const s = this.size, foot = this.footprint || { w: s.w, d: s.d }; const pad = Math.max(foot.w, foot.d) * 0.55;
    const W = foot.w + pad * 2, D = foot.d + pad * 2; const px = 512, c = document.createElement('canvas'); c.width = px; c.height = Math.round(px * D / W);
    const g = c.getContext('2d'); const sx = c.width / W;
    g.filter = `blur(${Math.max(4, foot.d * sx * 0.45)}px)`; g.fillStyle = `rgba(20,16,12,${0.55 * k})`;
    const fw = foot.w * sx, fd = foot.d * sx; g.fillRect(c.width / 2 - fw / 2 + fw * 0.05, c.height / 2 - fd / 2 + fd * 0.06, fw, fd);
    g.filter = `blur(${Math.max(2, foot.d * sx * 0.12)}px)`; g.fillStyle = `rgba(10,8,6,${0.5 * k})`; g.fillRect(c.width / 2 - fw / 2, c.height / 2 - fd / 2, fw, fd);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W * CM, D * CM), m); mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.002; mesh.renderOrder = -1;
    this.shadowMesh = mesh; this.scene.add(mesh);
  }

  /* ---- PNG export -------------------------------------------------------------------------- */
  maxSide() { const gl = this.renderer.getContext(); const t = gl.getParameter(gl.MAX_TEXTURE_SIZE), r = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE); const v = gl.getParameter(gl.MAX_VIEWPORT_DIMS); return Math.min(t, r, v[0], v[1], 16384); }

  async exportPNG({ longSide = 4000, margin = 6, square = false, transparent = true, bg = '#ffffff', supersample = true, onProgress = () => {} } = {}) {
    const R = this.renderer, cam = this.camera;
    const saved = { size: R.getSize(new THREE.Vector2()), pr: R.getPixelRatio(), aspect: cam.aspect, pos: cam.position.clone(), zoom: cam.zoom, auto: this.controls.autoRotate };
    const wasDamp = this.controls.enableDamping; this.controls.enableDamping = false; this.controls.autoRotate = false;
    const bgSaved = this.scene.background; this.scene.background = null; R.setClearColor(0x000000, 0);
    try {
      const max = Math.min(this.maxSide(), 12000);
      // pull the camera back so the whole product is in a square frame, in the current direction
      const o = cam.position.clone().sub(this.controls.target).normalize(); cam.position.copy(this.controls.target).addScaledVector(o, this.fitDistance(1.25)); cam.lookAt(this.controls.target); cam.aspect = 1; cam.zoom = 1; cam.clearViewOffset(); cam.updateProjectionMatrix();
      const gl = R.getContext();
      const grab = side => { R.setPixelRatio(1); R.setSize(side, side, false); if (gl.drawingBufferWidth < side || gl.drawingBufferHeight < side) return null; R.render(this.scene, cam); const c = document.createElement('canvas'); c.width = side; c.height = side; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(R.domElement, 0, 0); return { c, g }; };
      const bbox = (g, side) => {
        const d = g.getImageData(0, 0, side, side).data; let x0 = side, y0 = side, x1 = -1, y1 = -1;
        for (let y = 0; y < side; y++) { const row = y * side * 4; for (let x = 0; x < side; x++) if (d[row + x * 4 + 3] > 6) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
        return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
      };
      onProgress('Measuring');
      const p = grab(384); const b0 = bbox(p.g, 384); if (!b0) throw new Error('Nothing to render');
      // zoom and recentre so the product fills the frame, then render at the final size
      const fill = 0.92, f = Math.max(b0.x1 - b0.x0, b0.y1 - b0.y0) / 384; const z = Math.min(8, fill / f);
      const cx0 = (b0.x0 + b0.x1) / 2, cy0 = (b0.y0 + b0.y1) / 2; cam.zoom = z; cam.updateProjectionMatrix();
      const objPx = longSide / (1 + 2 * margin / 100);      // the product itself; the margin makes up the rest
      const want = Math.ceil(objPx / fill);
      const tries = []; if (supersample && want * 2 <= 4400) tries.push([want * 2, 2]); tries.push([want, 1]); for (const s of [8192, 6144, 4096, 3072, 2048]) if (s < want) tries.push([s, 1]);
      let big = null, ss = 1, side = 0;
      for (const [sd, k] of tries) {
        side = Math.min(sd, max); ss = k; const ox = (cx0 - 192) * z * (side / 384), oy = (cy0 - 192) * z * (side / 384);
        cam.setViewOffset(side, side, ox, oy, side, side); cam.updateProjectionMatrix();
        onProgress('Rendering ' + Math.round(side / ss) + ' px'); await new Promise(r => setTimeout(r, 30));
        big = grab(side); if (big) break;
      }
      if (!big) throw new Error('This browser cannot make an image that large');
      const bb = bbox(big.g, side) || { x0: 0, y0: 0, x1: side, y1: side };
      const bw = bb.x1 - bb.x0, bh = bb.y1 - bb.y0; const m = Math.round(Math.max(bw, bh) * margin / 100);
      let cw = bw + m * 2, ch = bh + m * 2; if (square) { cw = ch = Math.max(cw, ch); }
      const out = document.createElement('canvas'); out.width = Math.max(1, Math.round(cw / ss)); out.height = Math.max(1, Math.round(ch / ss));
      const og = out.getContext('2d'); og.imageSmoothingEnabled = true; og.imageSmoothingQuality = 'high';
      if (!transparent) { og.fillStyle = bg; og.fillRect(0, 0, out.width, out.height); }
      og.drawImage(big.c, bb.x0, bb.y0, bw, bh, Math.round((cw - bw) / 2) / ss, Math.round((ch - bh) / 2) / ss, bw / ss, bh / ss);
      big.c.width = 0; p.c.width = 0;
      onProgress('Saving PNG');
      const blob = await new Promise(res => out.toBlob(res, 'image/png'));
      return { blob, width: out.width, height: out.height };
    } finally {
      cam.clearViewOffset(); cam.aspect = saved.aspect; cam.zoom = saved.zoom; cam.position.copy(saved.pos); cam.lookAt(this.controls.target); cam.updateProjectionMatrix();
      R.setPixelRatio(saved.pr); R.setSize(saved.size.x, saved.size.y, false); this.scene.background = bgSaved; this.controls.enableDamping = wasDamp; this.controls.autoRotate = saved.auto; this.dirty();
    }
  }
}

/* ============================ product builders (sizes in millimetres) ============================ */

/* A closed box. faces: {front, back, left, right, top, bottom} = canvases (or null for plain card). */
export function buildBox(world, { w, h, d, radius = 0.8, faces = {}, paper = 0xf1ece2 }) {
  const g = new THREE.Group(); const R = world.renderer;
  const geo = new RoundedBoxGeometry(w * CM, h * CM, d * CM, 5, Math.min(radius, d / 3, w / 8) * CM);
  const order = ['right', 'left', 'top', 'bottom', 'front', 'back'];
  const mats = order.map(n => faces[n] ? world.material(canvasTexture(faces[n], R)) : world.material(null, paper, 'paper'));
  const mesh = new THREE.Mesh(geo, mats); mesh.position.y = h * CM / 2; g.add(mesh); return g;
}

/* A booklet: front and back covers, a plain spine and paper edges. */
export function buildBooklet(world, { w, h, t, radius = 0.5, front, back, spine, edges = {}, paper = 0xf4efe4 }) {
  const g = new THREE.Group(); const R = world.renderer;
  const geo = new RoundedBoxGeometry(w * CM, h * CM, t * CM, 4, Math.min(radius, t / 3) * CM);
  const pagesTex = pageEdgeTexture(R, t, h);
  const edgeMat = kind => { const m = world.material(pagesTex(kind), paper, 'paper'); return m; };
  // order: right(+x) left(-x) top bottom front back. The spine is on the left; pages show on right, top, bottom.
  const mats = [edgeMat('side'), spine ? world.material(canvasTexture(spine, R)) : world.material(null, spineColour(front), 'print'), edgeMat('top'), edgeMat('top'), world.material(front ? canvasTexture(front, R) : null, 0xffffff, 'print'), world.material(back ? canvasTexture(back, R) : null, 0xffffff, 'print')];
  const mesh = new THREE.Mesh(geo, mats); mesh.position.y = h * CM / 2; g.add(mesh); return g;
}
function spineColour(canvas) {
  if (!canvas) return 0xdddddd; const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d'); x.drawImage(canvas, 0, 0, Math.min(8, canvas.width), canvas.height, 0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return (d[0] << 16) | (d[1] << 8) | d[2];
}
function pageEdgeTexture(renderer, t, h) {
  const cache = {};
  return kind => {
    if (cache[kind]) return cache[kind]; const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d');
    g.fillStyle = '#f2ede0'; g.fillRect(0, 0, 512, 512);
    const lines = Math.max(12, Math.min(160, Math.round(t * 6)));
    for (let i = 0; i < lines; i++) { const y = (i + 0.5) / lines * 512; g.fillStyle = `rgba(120,105,80,${0.08 + Math.random() * 0.1})`; if (kind === 'side') g.fillRect(0, y, 512, 1.2); else g.fillRect(y, 0, 1.2, 512); }
    const tx = canvasTexture(c, renderer); cache[kind] = tx; return tx;
  };
}

/* Playing cards: rounded cards. cards = [{front, back}] canvases; layout 'fan' | 'spread' | 'stack'. */
export function buildCards(world, { w, h, thick = 0.32, radius = 3, cards, layout = 'fan', coreColor = 0xf3f0ea }) {
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g); const R = world.renderer; const sh = roundedRect(w, h, radius);
  const T = thick * CM;
  const sideGeo = new THREE.ExtrudeGeometry(sh, { depth: T * 0.98, bevelEnabled: false, curveSegments: 14 }); sideGeo.translate(0, 0, -T * 0.49);
  const faceGeo = new THREE.ShapeGeometry(sh, 14); const uv = faceGeo.attributes.uv, pos = faceGeo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / (w * CM) + 0.5, pos.getY(i) / (h * CM) + 0.5);
  const core = world.material(null, coreColor, 'paper'); const texCache = new Map();
  const tex = c => { if (!c) return null; if (!texCache.has(c)) texCache.set(c, canvasTexture(c, R)); return texCache.get(c); };
  const make = c => {
    const card = new THREE.Group(); card.add(new THREE.Mesh(sideGeo, core));
    const fm = new THREE.Mesh(faceGeo, world.material(tex(c.front), 0xffffff, 'print')); fm.position.z = T / 2 + 0.0008; card.add(fm);
    const bm = new THREE.Mesh(faceGeo, world.material(tex(c.back), 0xffffff, 'print')); bm.rotation.y = Math.PI; bm.position.z = -T / 2 - 0.0008; card.add(bm);
    return card;
  };
  const n = cards.length;
  if (layout === 'stack') {
    // a deck lying face up on the table
    cards.forEach((c, i) => { const m = make(c); m.position.set(Math.sin(i * 1.7) * 0.03, Math.cos(i * 2.9) * 0.03, i * T * 1.02); m.rotation.z = Math.sin(i * 2.3) * deg(0.7); g.add(m); });
    g.rotation.x = -Math.PI / 2; g.position.y = T / 2; root.userData.minEl = 32;
  } else if (layout === 'fan') {
    // a hand of cards fanned from the bottom, standing up and leaning back a little
    const hh = h * CM / 2, step = deg(Math.min(15, 70 / Math.max(1, n)));
    cards.forEach((c, i) => { const a = (i - (n - 1) / 2) * step; const m = make(c); m.rotation.z = -a; m.position.set(Math.sin(a) * hh, Math.cos(a) * hh, i * 0.035); g.add(m); });
    g.rotation.x = -deg(9);
  } else {
    cards.forEach((c, i) => { const m = make(c); m.position.set((i - (n - 1) / 2) * (w * CM * 1.07), h * CM / 2, 0); m.rotation.y = deg(-6); g.add(m); });
  }
  return root;
}
function roundedRect(w, h, r) {
  const x = -w * CM / 2, y = -h * CM / 2, W = w * CM, H = h * CM, rr = Math.min(r, w / 2, h / 2) * CM; const s = new THREE.Shape();
  s.moveTo(x + rr, y); s.lineTo(x + W - rr, y); s.quadraticCurveTo(x + W, y, x + W, y + rr); s.lineTo(x + W, y + H - rr); s.quadraticCurveTo(x + W, y + H, x + W - rr, y + H);
  s.lineTo(x + rr, y + H); s.quadraticCurveTo(x, y + H, x, y + H - rr); s.lineTo(x, y + rr); s.quadraticCurveTo(x, y, x + rr, y); return s;
}

/* A die. faces: 6 canvases (optional); otherwise standard spots. Several dice are laid out in a row. */
export function buildDice(world, { size = 16, radius = 2, body = '#f7f2e8', pip = '#1b1b1b', faces = null, count = 1 }) {
  const g = new THREE.Group(); const R = world.renderer; const S = size * CM;
  const geo = new RoundedBoxGeometry(S, S, S, 6, radius * CM);
  // opposite faces add up to 7: right(+x)=3, left(-x)=4, top=2, bottom=5, front=1, back=6
  const pips = [3, 4, 2, 5, 1, 6];
  const mats = pips.map((n, i) => { const cv = faces && faces[i] ? faces[i] : pipFace(n, body, pip); const m = world.material(canvasTexture(cv, R), 0xffffff, 'print'); m.userData.finish = 'dice'; return m; });
  // each die sits flat on the table, turned a different way so different faces show
  const rest = [{ x: 0, z: 0, ry: deg(24), rx: 0, rz: 0 }, { x: 1.28, z: -0.25, ry: deg(-18), rx: deg(90), rz: 0 }, { x: -1.3, z: 0.2, ry: deg(38), rx: 0, rz: deg(90) }];
  for (let i = 0; i < count; i++) {
    const r = rest[i] || rest[0]; const holder = new THREE.Group(); holder.rotation.y = r.ry; holder.position.set((count === 2 ? (i ? 0.7 : -0.7) : r.x) * S, S / 2, r.z * S);
    const m = new THREE.Mesh(geo, mats); m.rotation.x = r.rx; m.rotation.z = r.rz; holder.add(m); g.add(holder);
  }
  return g;
}
function pipFace(n, body, pip) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  g.fillStyle = body; g.fillRect(0, 0, 512, 512);
  const P = { 1: [[.5, .5]], 2: [[.27, .27], [.73, .73]], 3: [[.27, .27], [.5, .5], [.73, .73]], 4: [[.27, .27], [.73, .27], [.27, .73], [.73, .73]], 5: [[.27, .27], [.73, .27], [.5, .5], [.27, .73], [.73, .73]], 6: [[.27, .25], [.73, .25], [.27, .5], [.73, .5], [.27, .75], [.73, .75]] }[n];
  for (const [x, y] of P) { const r = n === 1 ? 70 : 52; const gr = g.createRadialGradient(x * 512 - r * 0.25, y * 512 - r * 0.25, r * 0.1, x * 512, y * 512, r); gr.addColorStop(0, '#444'); gr.addColorStop(1, pip); g.fillStyle = gr; g.beginPath(); g.arc(x * 512, y * 512, r, 0, Math.PI * 2); g.fill(); }
  return c;
}
