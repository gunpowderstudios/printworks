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
    this.opts = { finish: 'satin', light: 'studio', shadow: 0.5, bg: 'transparent', reflect: 0 }; this.mirror = null; this.mirrorMap = new Map(); this.mirrorU = { uH: { value: 6 }, uK: { value: 0.3 } };
    this.sceneGroup = new THREE.Group(); this.sceneGroup.userData.isScene = true; this.sceneGroup.userData.minEl = 34; this.items = []; this.sceneMode = false; this.selected = null; this.selHelper = null; this.table = null; this.tableStyle = 'none'; this.extent = null; this.ray = new THREE.Raycaster();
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
      if (a.tTo) this.controls.target.lerpVectors(a.tFrom, a.tTo, e);
      this.setOrbit(a.from.az + (a.to.az - a.from.az) * e, a.from.el + (a.to.el - a.from.el) * e, a.from.dist + (a.to.dist - a.from.dist) * e);
      if (k >= 1) this.anim = null;
    }
    const moved = this.controls.update(); // damping and auto-rotate
    if (this.scene.fog) this.updateFog();
    if (this.needs || moved || this.controls.autoRotate) { this.needs = false; this.syncMirror(); this.renderer.render(this.scene, this.camera); }
  }
  renderNow() { this.controls.update(); if (this.scene.fog) this.updateFog(); this.syncMirror(); this.renderer.render(this.scene, this.camera); }

  /* ---- camera ---------------------------------------------------------------------------- */
  target() { if (this.sceneMode && this.extent) return this.extent.center.clone(); return new THREE.Vector3(0, this.size.h * CM / 2, 0); }
  radius() { if (this.sceneMode && this.extent) return this.extent.r; const s = this.size; return 0.5 * Math.hypot(s.w, s.h, s.d) * CM; }
  /* how far back the camera must be, at this angle, for the whole scene to fit the frame */
  fitFor(az, el, margin = 1.1) {
    if (!(this.sceneMode && this.extent && this.extent.box)) return this.fitDistance();
    const bx = this.extent.box, c = this.extent.center, a = deg(az), e = deg(el);
    const dir = new THREE.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
    const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), up = dir.clone().cross(right).normalize();
    const tv = Math.tan(deg(this.camera.fov) / 2), th = tv * this.camera.aspect; let D = 0;
    const low = bx.min.y - (+this.opts.reflect > 0 ? 0.3 * (bx.max.y - bx.min.y) : 0); // leave room for the reflection
    for (const x of [bx.min.x, bx.max.x]) for (const y of [low, bx.max.y]) for (const z of [bx.min.z, bx.max.z]) {
      const r = new THREE.Vector3(x, y, z).sub(c); D = Math.max(D, r.dot(dir) + Math.abs(r.dot(up)) / tv, r.dot(dir) + Math.abs(r.dot(right)) / th);
    }
    return D * margin;
  }
  fitDistance(margin = 1.18) { const r = this.radius(); return r / Math.sin(deg(this.camera.fov) / 2) * margin; }
  getOrbit() {
    const o = this.camera.position.clone().sub(this.controls.target); const dist = o.length();
    return { az: Math.atan2(o.x, o.z) * 180 / Math.PI, el: Math.asin(o.y / dist) * 180 / Math.PI, dist };
  }
  setOrbit(az, el, dist) {
    const t = this.controls.target, a = deg(az), e = deg(el);
    this.camera.position.set(t.x + dist * Math.cos(e) * Math.sin(a), t.y + dist * Math.sin(e), t.z + dist * Math.cos(e) * Math.cos(a));
    this.camera.near = Math.max(0.5, dist * 0.25); this.camera.far = dist * 8 + 200; this.camera.updateProjectionMatrix();
    this.camera.lookAt(t); this.dirty();
  }
  view(name, animate = true) {
    const v = { ...(VIEWS[name] || VIEWS.left) }; this.controls.target.copy(this.target());
    const minEl = this.product && this.product.userData.minEl; if (minEl && v.el < minEl) v.el = minEl;
    const dist = this.fitFor(v.az, v.el);
    if (!animate) { this.setOrbit(v.az, v.el, dist); this.controls.update(); return; }
    this.anim = { t0: performance.now(), ms: 650, from: this.getOrbit(), to: { az: v.az, el: v.el, dist } };
    // take the short way round
    let d = this.anim.to.az - this.anim.from.az; while (d > 180) d -= 360; while (d < -180) d += 360; this.anim.to.az = this.anim.from.az + d;
  }
  /* the box round an object's meshes (shadow planes left out) */
  boxOf(obj) { const b = new THREE.Box3(); obj.updateWorldMatrix(true, true); obj.traverse(o => { if (o.isMesh && !o.userData.noPick && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); _tb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); b.union(_tb); } }); return b; }
  /* swing in on something: same angle, close enough to fill the view */
  focusOn(box) {
    if (!box || box.isEmpty()) return; const c = box.getCenter(new THREE.Vector3()), r = 0.5 * box.getSize(new THREE.Vector3()).length(), o = this.getOrbit();
    const dist = Math.max(3, r / Math.tan(deg(this.camera.fov) / 2) * 1.3);
    this.anim = { t0: performance.now(), ms: 750, from: o, to: { az: o.az, el: Math.max(o.el, 12), dist }, tFrom: this.controls.target.clone(), tTo: c }; this.dirty();
  }
  /* keep the angle, change the distance (after the product changed size) */
  refit() { const o = this.getOrbit(); this.controls.target.copy(this.target()); this.setOrbit(o.az, o.el, this.fitFor(o.az, o.el)); this.controls.update(); }
  setLens(fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); this.dirty(); }
  spin(on) { this.controls.autoRotate = on; this.controls.autoRotateSpeed = 2.2; this.dirty(); }

  /* ---- look ------------------------------------------------------------------------------- */
  applyLight() {
    const L = LIGHTS[this.opts.light] || LIGHTS.studio; this.key.intensity = L.key; this.fill.intensity = L.fill; this.hemi.intensity = L.hemi; this.lightEnv = L.env;
    this.applyFinish();
  }
  applyFinish() {
    const f = FINISHES[this.opts.finish] || FINISHES.satin; if (!this.product) return;
    const roots = [this.product]; if (this.mirror) roots.push(this.mirror);
    for (const root of roots) root.traverse(o => {
      if (!o.isMesh) return; const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m.userData.finish) continue;
        const dice = m.userData.finish === 'dice', wood = m.userData.finish === 'wood', metal = m.userData.finish === 'metal'; m.roughness = m.userData.finish === 'paper' ? 0.95 : dice ? 0.3 : wood ? 0.5 : metal ? 0.32 : f.roughness; m.clearcoat = m.userData.finish === 'paper' ? 0 : dice ? 0.8 : wood ? 0.2 : metal ? 0.1 : f.clearcoat; m.clearcoatRoughness = f.clearcoatRoughness;
        m.envMapIntensity = (m.userData.finish === 'paper' ? 0.35 : f.env) * (this.lightEnv || 1); m.needsUpdate = true;
      }
    });
    this.dirty();
  }
  setOption(k, v) {
    this.opts[k] = v;
    if (k === 'finish') this.applyFinish();
    if (k === 'light') this.applyLight();
    if (k === 'shadow') { if (this.sceneMode) this.applyShadows(); else this.updateShadow(); }
    if (k === 'reflect') { this.mirrorU.uK.value = +v; this.refreshMirror(); }
    if (k === 'bg') this.hooks.onBg && this.hooks.onBg(v);
    this.dirty();
  }
  material(map, color = 0xffffff, kind = 'print') {
    const m = new THREE.MeshPhysicalMaterial({ map: map || null, color: map ? 0xffffff : color, roughness: 0.6, metalness: 0 });
    m.userData.finish = kind; return m;
  }

  /* ---- products --------------------------------------------------------------------------- */
  setProduct(group, size) {
    this.select(null); this.sceneMode = false; if (this.table) this.table.visible = false; this.applyInfinite(); this.refreshMirror();
    if (this.product) { this.scene.remove(this.product); if (!this.product.userData.isScene && !this.isItemBody(this.product)) this.disposeTree(this.product); }
    this.product = group; this.size = size; this.scene.add(group); this.applyFinish(); this.updateShadow();
  }
  isItemBody(g) { return this.items.some(n => n.userData.body === g); }
  /* give an existing scene item a new body (same place on the table, new look) */
  swapBody(node, body, size, name) {
    const old = node.userData.body;
    if (old && old !== body) { if (old.parent) old.parent.remove(old); this.disposeTree(old); }
    if (node.userData.shadow) { node.remove(node.userData.shadow); node.userData.shadow.geometry.dispose(); node.userData.shadow.material.dispose(); node.userData.shadow = null; }
    node.userData.body = body; node.userData.size = size; node.userData.shBase = null; if (name) node.userData.name = name;
    if (!body.userData.ownShadow) { const sh = this.makeShadow(size.foot || { w: size.w, d: size.d }); node.add(sh); node.userData.shadow = sh; }
    if (this.sceneMode) node.add(body);
    this.fixShadow(node); this.updateExtent(); this.applyShadows(); this.applyFinish(); if (this.sceneMode) this.refreshMirror(); if (this.selected === node) this.updateSel(); this.dirty();
  }
  /* take the current single product out of the viewer so it can become an item in the scene */
  releaseProduct() {
    const g = this.product; if (!g || g.userData.isScene) return null; this.scene.remove(g); this.product = null; this.clearFloorShadow(); this.dirty(); return g;
  }
  clearProduct() {
    if (this.product) { this.scene.remove(this.product); if (!this.product.userData.isScene) this.disposeTree(this.product); this.product = null; }
    this.select(null); this.clearFloorShadow(); this.dirty();
  }

  /* ---- scene: several items on a table ------------------------------------------------------ */
  setScene() {
    if (this.product && this.product !== this.sceneGroup) { this.scene.remove(this.product); if (!this.product.userData.isScene && !this.isItemBody(this.product)) this.disposeTree(this.product); }
    this.product = this.sceneGroup; if (!this.sceneGroup.parent) this.scene.add(this.sceneGroup);
    for (const n of this.items) if (n.userData.body.parent !== n) n.add(n.userData.body);
    this.sceneMode = true; this.clearFloorShadow(); this.updateExtent(); this.applyFinish(); this.applyShadows(); this.setTable(this.tableStyle); this.refreshMirror(); this.dirty();
  }
  addItem(body, size, { name = 'Item', attach = true } = {}) {
    const node = new THREE.Group(); node.rotation.order = 'YXZ'; if (attach) node.add(body); node.userData.body = body; node.userData.name = name; node.userData.size = size;
    if (!body.userData.ownShadow) { const sh = this.makeShadow(size.foot || { w: size.w, d: size.d }); node.add(sh); node.userData.shadow = sh; }
    if (this.items.length) this.placeClear(node, body);
    this.sceneGroup.add(node); this.items.push(node); this.updateExtent(); this.applyShadows(); this.applyFinish(); this.refreshMirror(); this.dirty(); return node;
  }
  /* put a new item at the nearest free spot to the middle of the table, so scenes start out compact */
  placeClear(node, body) {
    const own = bodyBox(body), hw = (own.max.x - own.min.x) / 2, hd = (own.max.z - own.min.z) / 2, ox = (own.max.x + own.min.x) / 2, oz = (own.max.z + own.min.z) / 2, gap = 2;
    const others = this.items.map(n => { const b = nodeBox(n); return { x0: b.min.x - gap, x1: b.max.x + gap, z0: b.min.z - gap, z1: b.max.z + gap }; });
    const free = (cx, cz) => !others.some(o => cx - ox + hw > o.x0 && cx - ox - hw < o.x1 && cz - oz + hd > o.z0 && cz - oz - hd < o.z1);
    const cands = []; for (let r = 0; r <= 200; r += 2) { const n = Math.max(1, Math.round(r / 2.5)); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.4; cands.push([Math.cos(a) * r * 1.25, Math.sin(a) * r * 0.8]); } }
    for (const [x, z] of cands) if (free(x, z)) { node.position.x = x - ox; node.position.z = z - oz; return; }
  }
  /* let an item rest on whatever is under it (a board, a box lid), or on the table */
  settle(node) {
    const b = nodeBox(node), by = b.min.y, under = this.items.filter(n => n !== node && nodeBox(n).min.y < by + 0.02).map(n => n.userData.body); let top = 0;
    if (under.length) {
      const ray = new THREE.Raycaster(), dn = new THREE.Vector3(0, -1, 0);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
        ray.set(new THREE.Vector3(b.min.x + (b.max.x - b.min.x) * (0.15 + 0.7 * i / 4), 2000, b.min.z + (b.max.z - b.min.z) * (0.15 + 0.7 * j / 4)), dn);
        const h = ray.intersectObjects(under, true); if (h.length) top = Math.max(top, h[0].point.y);
      }
    }
    node.position.y += top + (node.userData.lift || 0) - by; node.userData.surf = top; this.fixShadow(node); return top;
  }
  /* the soft shadow stays flat on the surface even when the item is tilted, lying down or lifted */
  fixShadow(node) {
    const sh = node.userData.shadow; if (!sh) return;
    if (!node.userData.shBase) node.userData.shBase = { p: sh.position.clone(), q: sh.quaternion.clone(), s: sh.scale.clone() };
    const B = node.userData.shBase, moved = Math.abs(node.rotation.x) + Math.abs(node.rotation.z) > 0.01 || (node.userData.lift || 0) > 0.01;
    if (!moved) { sh.matrixAutoUpdate = true; sh.position.copy(B.p); sh.quaternion.copy(B.q); sh.scale.copy(B.s); return; }
    node.updateMatrixWorld(true); const b = nodeBox(node), c = b.getCenter(new THREE.Vector3()), v = b.getSize(new THREE.Vector3()), foot = (node.userData.size && node.userData.size.foot) || { w: v.x / CM, d: v.z / CM };
    const T = new THREE.Matrix4().compose(new THREE.Vector3(c.x, (node.userData.surf || 0) + 0.004, c.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), new THREE.Vector3(Math.max(0.05, v.x / (foot.w * CM)), Math.max(0.05, v.z / (foot.d * CM)), 1));
    sh.matrixAutoUpdate = false; sh.matrix.copy(new THREE.Matrix4().copy(node.matrixWorld).invert().multiply(T)); sh.matrixWorldNeedsUpdate = true;
  }
  /* tilt, lean and lift an item, keeping its middle where it is */
  orient(node, rx, rz, lift) {
    const before = nodeBox(node).getCenter(new THREE.Vector3());
    node.rotation.x = rx; node.rotation.z = rz; node.userData.lift = Math.max(0, lift || 0); node.updateMatrixWorld(true);
    const after = nodeBox(node).getCenter(new THREE.Vector3()); node.position.x += before.x - after.x; node.position.z += before.z - after.z;
    this.settle(node); this.updateExtent(); this.refreshMirror(); this.updateSel(); this.dirty();
  }
  /* items standing on this one, so they travel with it */
  ridersOf(node) {
    const b = nodeBox(node), by = b.min.y; return this.items.filter(n => { if (n === node || nodeBox(n).min.y <= by + 0.01) return false; const c = nodeBox(n).getCenter(new THREE.Vector3()); return c.x > b.min.x && c.x < b.max.x && c.z > b.min.z && c.z < b.max.z; });
  }
  duplicateItem(node) {
    const c = cloneNode(node); c.userData = { ...node.userData }; c.userData.body = c.children[0]; c.userData.shadow = c.children[1] || null; c.userData.name = node.userData.name;
    c.position.x += 4; c.position.z += 4; this.sceneGroup.add(c); this.items.push(c); this.settle(c); this.updateExtent(); this.refreshMirror(); this.dirty(); return c;
  }
  removeItem(node) {
    this.sceneGroup.remove(node); this.items = this.items.filter(n => n !== node); if (this.selected === node) this.select(null); this.updateExtent(); this.refreshMirror(); this.dirty();
  }
  clearScene() { for (const n of [...this.items]) { this.sceneGroup.remove(n); this.disposeTree(n); } this.items = []; this.select(null); this.updateExtent(); this.refreshMirror(); this.dirty(); }
  updateExtent() {
    const b = new THREE.Box3(); for (const n of this.items) { n.updateMatrixWorld(true); b.union(nodeBox(n)); }
    if (b.isEmpty()) { b.set(new THREE.Vector3(-8, 0, -8), new THREE.Vector3(8, 6, 8)); }
    const c = b.getCenter(new THREE.Vector3()), v = b.getSize(new THREE.Vector3());
    this.extent = { box: b.clone(), center: c, r: 0.5 * v.length(), size: { w: v.x / CM, h: v.y / CM, d: v.z / CM } }; if (this.sceneMode) this.size = this.extent.size;
    if (this.selHelper) this.updateSel();
  }
  applyShadows() { const k = this.opts.shadow; this.sceneGroup.traverse(o => { if (o.isMesh && o.material && o.material.userData && o.material.userData.isShadow) o.material.opacity = k; }); this.dirty(); }
  select(node) {
    this.selected = node || null;
    if (this.selHelper) { this.scene.remove(this.selHelper); this.selHelper.geometry.dispose(); this.selHelper.material.dispose(); this.selHelper = null; }
    if (node) { const h = new THREE.Box3Helper(nodeBox(node).clone(), 0xff7a1a); h.material.depthTest = false; h.renderOrder = 999; h.raycast = () => {}; this.selHelper = h; this.scene.add(h); }
    this.dirty(); if (this.hooks.onSelect) this.hooks.onSelect(this.selected);
  }
  updateSel() { if (!this.selHelper || !this.selected) return; this.selected.updateMatrixWorld(true); this.selHelper.box.copy(nodeBox(this.selected)); this.dirty(); }
  pointerNdc(ev) { const r = this.renderer.domElement.getBoundingClientRect(); return new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1); }
  pick(ev) {
    this.ray.setFromCamera(this.pointerNdc(ev), this.camera);
    const hits = this.ray.intersectObjects(this.items.map(n => n.userData.body), true); if (!hits.length) return null;
    let o = hits[0].object; while (o && o.parent !== this.sceneGroup) o = o.parent; return o || null;
  }
  groundPoint(ev) { this.ray.setFromCamera(this.pointerNdc(ev), this.camera); const p = new THREE.Vector3(); return this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) ? p : null; }

  /* ---- reflection: a mirrored copy under the table that fades out with height ---------------------- */
  fadeMat(m) {
    const c = m.clone(); c.transparent = true; c.depthWrite = false; const U = this.mirrorU;
    c.onBeforeCompile = sh => {
      sh.uniforms.uH = U.uH; sh.uniforms.uK = U.uK;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vMy;').replace('#include <project_vertex>', '#include <project_vertex>\nvMy = (modelMatrix * vec4(transformed, 1.0)).y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMy;\nuniform float uH;\nuniform float uK;').replace('#include <dithering_fragment>', 'gl_FragColor.a *= uK * clamp(1.0 + vMy / uH, 0.0, 1.0);\n#include <dithering_fragment>');
    };
    c.customProgramCacheKey = () => 'pw-mirror'; return c;
  }
  refreshMirror() {
    if (this.mirror) { this.scene.remove(this.mirror); this.mirror.traverse(o => { if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => m.dispose()); } }); this.mirror = null; this.mirrorMap = new Map(); }
    if (!this.sceneMode || !(+this.opts.reflect > 0) || !this.items.length) { this.dirty(); return; }
    const g = new THREE.Group(); g.scale.y = -1; this.updateExtent(); this.mirrorU.uH.value = Math.max(3, this.extent.size.h * CM * 0.85);
    for (const n of this.items) {
      if (nodeBox(n).min.y > 0.01 || nodeBox(n).getSize(new THREE.Vector3()).y < 0.6) continue; // flat things (boards, mats) and things standing on others make no floor reflection
      n.updateMatrixWorld(true); const c = cloneNode(n);
      c.traverse(o => { if (!o.isMesh) return; if (o.material.userData && o.material.userData.isShadow) { o.visible = false; return; } o.renderOrder = -2; o.material = Array.isArray(o.material) ? o.material.map(m => this.fadeMat(m)) : this.fadeMat(o.material); });
      g.add(c); this.mirrorMap.set(n, c);
    }
    this.mirror = g; this.scene.add(g); this.applyFinish(); this.dirty();
  }
  syncMirror() { if (!this.mirror) return; for (const [n, c] of this.mirrorMap) { c.position.copy(n.position); c.rotation.copy(n.rotation); } }

  /* ---- tidy up: lay the items out neatly ---------------------------------------------------------- */
  arrange(mode = 'tidy') {
    const gap = 2.5; const riders = new Set(); for (const n of this.items) for (const r of this.ridersOf(n)) riders.add(r);
    const base = this.items.filter(n => !riders.has(n)); if (base.length < 2) return;
    const info = base.map(n => { const b = nodeBox(n), c = b.getCenter(new THREE.Vector3()), v = b.getSize(new THREE.Vector3()); return { n, w: v.x, d: v.z, h: v.y, ox: c.x - n.position.x, oz: c.z - n.position.z, area: v.x * v.z, riders: this.ridersOf(n) }; });
    const put = (it, cx, cz) => { const nx = cx - it.ox, nz = cz - it.oz, dx = nx - it.n.position.x, dz = nz - it.n.position.z; it.n.position.x = nx; it.n.position.z = nz; for (const r of it.riders) { r.position.x += dx; r.position.z += dz; } };
    const flat = i => i.h < 1.5 && i.area > 400, tall = i => i.h >= 5;
    if (mode === 'around') {
      const hero = info.filter(flat).sort((a, b) => b.area - a.area)[0] || info.slice().sort((a, b) => b.area - a.area)[0];
      const rest = info.filter(i => i !== hero), back = rest.filter(tall).sort((a, b) => b.h - a.h), others = rest.filter(i => !tall(i)).sort((a, b) => b.area - a.area), sides = { left: [], right: [], front: [] }, order = ['left', 'right', 'front'];
      others.forEach((i, k) => sides[order[k % 3]].push(i)); if (!back.length && sides.front.length > 1) back.push(sides.front.pop());
      put(hero, 0, 0);
      const row = (list, sgn) => { // rows along x, stepping outward from the hero's back (sgn -1) or front (+1) edge
        let z = sgn * (hero.d / 2 + gap), i = 0; const maxW = Math.max(hero.w * 1.15, 40);
        while (i < list.length) { const line = []; let w = 0; while (i < list.length && (!line.length || w + list[i].w + gap <= maxW)) { w += list[i].w + (line.length ? gap : 0); line.push(list[i++]); } const dd = Math.max(...line.map(l => l.d)); let x = -w / 2; for (const l of line) { put(l, x + l.w / 2, z + sgn * dd / 2); x += l.w + gap; } z += sgn * (dd + gap); }
      };
      const col = (list, sgn) => { let x = sgn * (hero.w / 2 + gap), i = 0; const maxD = Math.max(hero.d * 1.15, 40);
        while (i < list.length) { const line = []; let d = 0; while (i < list.length && (!line.length || d + list[i].d + gap <= maxD)) { d += list[i].d + (line.length ? gap : 0); line.push(list[i++]); } const ww = Math.max(...line.map(l => l.w)); let z = -d / 2; for (const l of line) { put(l, x + sgn * ww / 2, z + l.d / 2); z += l.d + gap; } x += sgn * (ww + gap); }
      };
      row(back, -1); row(sides.front, 1); col(sides.left, -1); col(sides.right, 1);
    } else {
      const groups = [info.filter(tall).sort((a, b) => b.h - a.h), info.filter(i => !tall(i) && flat(i)).sort((a, b) => b.area - a.area), info.filter(i => !tall(i) && !flat(i)).sort((a, b) => b.area - a.area)];
      const maxW = Math.max(60, Math.sqrt(info.reduce((t, i) => t + i.area, 0)) * 1.7); let z = 0; const placed = [];
      for (const list of groups) { let i = 0; while (i < list.length) { const line = []; let w = 0; while (i < list.length && (!line.length || w + list[i].w + gap <= maxW)) { w += list[i].w + (line.length ? gap : 0); line.push(list[i++]); } const dd = Math.max(...line.map(l => l.d)); let x = -w / 2; for (const l of line) { put(l, x + l.w / 2, z + dd / 2); x += l.w + gap; placed.push(l); } z += dd + gap; } }
    }
    for (const it of info) this.settle(it.n);
    this.updateExtent(); this.refreshMirror(); this.updateSel(); this.dirty();
  }

  /* ---- table surfaces --------------------------------------------------------------------- */
  setTable(style) {
    this.tableWant = style || 'none'; this.tableStyle = style === 'custom' && !this.customImage ? 'dark' : (style || 'none');
    if (!this.table) {
      const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.25 });
      this.table = new THREE.Mesh(new THREE.PlaneGeometry(20000, 20000), m); this.table.rotation.x = -Math.PI / 2; this.table.position.y = -0.004; this.table.raycast = () => {}; this.scene.add(this.table);
    }
    const on = this.sceneMode && this.tableStyle !== 'none'; this.table.visible = on; this.table.renderOrder = -3; if (this.tablePatch && this.tableStyle !== 'custom') this.tablePatch.visible = false;
    if (on) {
      const m = this.table.material; if (m.map) m.map.dispose(); m.depthWrite = false;
      if (this.tableStyle === 'white') { m.map = null; m.color.set(0xffffff); m.roughness = 0.5; m.envMapIntensity = 0.2; }
      else if (this.tableStyle === 'custom' && this.customImage) {
        const img = this.customImage, size = Math.max(5, this.customTile || 60), mode = this.customMode || 'fill';
        if (mode === 'fill') { // one image, soft at the edges, sitting on a floor of its own average colour
          m.map = null; m.color.set(this.edgeColour(img)); m.roughness = 0.9; m.envMapIntensity = 0.25;
          if (!this.tablePatch) { const pm = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, envMapIntensity: 0.25, transparent: true, depthWrite: false }); this.tablePatch = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pm); this.tablePatch.position.z = 0.003; this.tablePatch.raycast = () => {}; this.tablePatch.renderOrder = -3; this.table.add(this.tablePatch); }
          const pm = this.tablePatch.material; if (pm.map) pm.map.dispose(); const t = new THREE.CanvasTexture(this.featherImage(img)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.renderer.capabilities.getMaxAnisotropy(); pm.map = t; pm.needsUpdate = true;
          this.tablePatch.scale.set(size, size * img.height / img.width, 1); this.tablePatch.visible = true;
        } else {
          if (this.tablePatch) this.tablePatch.visible = false;
          const t = new THREE.CanvasTexture(img); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = mode === 'mirror' ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping; const r = 20000 / size;
          t.repeat.set(r, r * img.width / img.height); t.offset.set(0.5 - r / 2, 0.5 - t.repeat.y / 2); t.anisotropy = this.renderer.capabilities.getMaxAnisotropy(); t.needsUpdate = true; m.map = t; m.color.set(0xffffff); m.roughness = 0.9; m.envMapIntensity = 0.25;
        }
      } else { const t = tableTexture(this.tableStyle); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(333, 333); t.anisotropy = this.renderer.capabilities.getMaxAnisotropy(); t.needsUpdate = true; m.map = t; m.color.set(0xffffff); m.roughness = 0.95; m.envMapIntensity = 0.25; }
      m.needsUpdate = true;
    }
    this.applyInfinite(); this.dirty();
  }
  /* your own backdrop: any image, repeated (mirrored at the edges so there are no seams) at the tile size you choose */
  setCustomTable(canvas, size, mode) { this.customImage = canvas || this.customImage; if (size) this.customTile = size; if (mode) this.customMode = mode; if (this.tableWant === 'custom') this.setTable('custom'); }
  /* an endless floor: it fades into the distance in its own colour, so there is no horizon line */
  setInfinite(on) { this.infinite = !!on; this.applyInfinite(); }
  applyInfinite() {
    const on = this.infinite && this.sceneMode && this.table && this.table.visible;
    if (!on) { this.scene.fog = null; this.scene.background = null; this.dirty(); return; }
    const col = this.floorColour(); this.scene.background = col.clone(); this.scene.fog = new THREE.Fog(col.clone(), 1, 2); this.updateFog(); this.dirty();
  }
  updateFog() { const f = this.scene.fog; if (!f) return; const d = this.camera.position.distanceTo(this.controls.target); f.near = d * 2.2; f.far = d * 9; }
  floorColour() {
    const m = this.table.material;
    if (this.tableStyle === 'white') return new THREE.Color(1, 1, 1);
    if (this.tableStyle === 'custom' && this.customImage) return this.customMode === 'fill' || !this.customMode ? this.edgeColour(this.customImage) : this.edgeColour(this.customImage, true);
    if (m.map && m.map.image) return this.edgeColour(m.map.image, true);
    return m.color.clone();
  }
  /* the average colour round the edge of an image, so the floor beyond it blends in */
  edgeColour(img, all = false) {
    const n = 24, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.drawImage(img, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data; let r = 0, gg = 0, b = 0, k = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (all || x < 2 || y < 2 || x >= n - 2 || y >= n - 2) { const i = (y * n + x) * 4; r += d[i]; gg += d[i + 1]; b += d[i + 2]; k++; }
    return new THREE.Color(r / k / 255, gg / k / 255, b / k / 255).convertSRGBToLinear();
  }
  /* a copy of the image whose edges fade to transparent */
  featherImage(img) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const f = Math.round(Math.min(c.width, c.height) * 0.12), m = document.createElement('canvas'); m.width = c.width; m.height = c.height; const mg = m.getContext('2d');
    mg.fillStyle = '#000'; mg.fillRect(0, 0, m.width, m.height); try { mg.filter = `blur(${f / 2}px)`; } catch (e) { /* no feather where filters are missing */ }
    mg.fillStyle = '#fff'; mg.fillRect(f, f, m.width - 2 * f, m.height - 2 * f);
    const md = mg.getImageData(0, 0, m.width, m.height), id = g.getImageData(0, 0, c.width, c.height); for (let i = 0; i < id.data.length; i += 4) id.data[i + 3] = md.data[i]; g.putImageData(id, 0, 0); return c;
  }
  makeShadow(foot) {
    this.shadowTex = this.shadowTex || new Map(); const key = Math.round(foot.w) + 'x' + Math.round(foot.d);
    const pad = Math.max(foot.w, foot.d) * 0.55, W = foot.w + pad * 2, D = foot.d + pad * 2;
    let tex = this.shadowTex.get(key);
    if (!tex) {
      const px = 384, c = document.createElement('canvas'); c.width = px; c.height = Math.max(8, Math.round(px * D / W)); const g = c.getContext('2d'), sx = c.width / W;
      const fw = foot.w * sx, fd = foot.d * sx;
      g.filter = `blur(${Math.max(3, foot.d * sx * 0.45)}px)`; g.fillStyle = 'rgba(20,16,12,.55)'; g.fillRect(c.width / 2 - fw / 2 + fw * 0.05, c.height / 2 - fd / 2 + fd * 0.06, fw, fd);
      g.filter = `blur(${Math.max(2, foot.d * sx * 0.12)}px)`; g.fillStyle = 'rgba(10,8,6,.5)'; g.fillRect(c.width / 2 - fw / 2, c.height / 2 - fd / 2, fw, fd);
      fadeEdges(c); tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; this.shadowTex.set(key, tex);
    }
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, opacity: this.opts.shadow }); m.userData.isShadow = true;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W * CM, D * CM), m); mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.004; mesh.renderOrder = -1; mesh.raycast = () => {}; mesh.userData.noPick = true; return mesh;
  }
  disposeTree(o) {
    o.traverse(x => { if (x.geometry) x.geometry.dispose(); const ms = x.material ? (Array.isArray(x.material) ? x.material : [x.material]) : []; for (const m of ms) { if (m.map) m.map.dispose(); m.dispose(); } });
  }
  clearFloorShadow() { if (this.shadowMesh) { this.scene.remove(this.shadowMesh); this.shadowMesh.geometry.dispose(); this.shadowMesh.material.map.dispose(); this.shadowMesh.material.dispose(); this.shadowMesh = null; } }
  updateShadow() {
    this.clearFloorShadow(); if (this.sceneMode) return;
    const k = this.opts.shadow; if (!k || !this.product) return;
    const s = this.size, foot = this.footprint || { w: s.w, d: s.d }; const pad = Math.max(foot.w, foot.d) * 0.55;
    const W = foot.w + pad * 2, D = foot.d + pad * 2; const px = 512, c = document.createElement('canvas'); c.width = px; c.height = Math.round(px * D / W);
    const g = c.getContext('2d'); const sx = c.width / W;
    g.filter = `blur(${Math.max(4, foot.d * sx * 0.45)}px)`; g.fillStyle = `rgba(20,16,12,${0.55 * k})`;
    const fw = foot.w * sx, fd = foot.d * sx; g.fillRect(c.width / 2 - fw / 2 + fw * 0.05, c.height / 2 - fd / 2 + fd * 0.06, fw, fd);
    g.filter = `blur(${Math.max(2, foot.d * sx * 0.12)}px)`; g.fillStyle = `rgba(10,8,6,${0.5 * k})`; g.fillRect(c.width / 2 - fw / 2, c.height / 2 - fd / 2, fw, fd);
    fadeEdges(c); const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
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
    const bgSaved = this.scene.background, fogSaved = this.scene.fog; this.scene.background = null; this.scene.fog = null; R.setClearColor(0x000000, 0);
    if (this.sceneMode) { this.updateExtent(); this.syncMirror(); }
    const tableOn = !!(this.table && this.table.visible); const helperVis = this.selHelper ? this.selHelper.visible : true; if (this.selHelper) this.selHelper.visible = false; if (tableOn) this.table.visible = false;
    try {
      const max = Math.min(this.maxSide(), 12000);
      // pull the camera back so the whole product is in a square frame, in the current direction
      const o = cam.position.clone().sub(this.controls.target).normalize(); cam.position.copy(this.controls.target).addScaledVector(o, this.fitDistance(1.25)); cam.lookAt(this.controls.target); cam.aspect = 1; cam.zoom = 1; cam.clearViewOffset(); cam.updateProjectionMatrix();
      const gl = R.getContext();
      const grab = side => { R.setPixelRatio(1); R.setSize(side, side, false); if (gl.drawingBufferWidth < side || gl.drawingBufferHeight < side) return null; R.render(this.scene, cam); const c = document.createElement('canvas'); c.width = side; c.height = side; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(R.domElement, 0, 0); return { c, g }; };
      const bbox = (g, side) => {
        const d = g.getImageData(0, 0, side, side).data; let x0 = side, y0 = side, x1 = -1, y1 = -1;
        for (let y = 0; y < side; y++) { const row = y * side * 4; for (let x = 0; x < side; x++) if (d[row + x * 4 + 3] > 16) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
        return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
      };
      onProgress('Measuring');
      const p = grab(384); const b0 = bbox(p.g, 384); if (!b0) throw new Error('Nothing to render');
      // zoom and recentre so the product fills the frame, then render at the final size
      const fill = tableOn ? Math.max(0.45, Math.min(0.92, 1 / (1 + 2 * margin / 100) - 0.03)) : 0.92, f = Math.max(b0.x1 - b0.x0, b0.y1 - b0.y0) / 384; const z = Math.min(8, fill / f);
      const cx0 = (b0.x0 + b0.x1) / 2, cy0 = (b0.y0 + b0.y1) / 2; cam.zoom = z; cam.updateProjectionMatrix();
      const objPx = longSide / (1 + 2 * margin / 100);      // the product itself; the margin makes up the rest
      const want = Math.ceil(objPx / fill);
      const tries = []; if (supersample && want * 2 <= 4400) tries.push([want * 2, 2]); tries.push([want, 1]); for (const s of [8192, 6144, 4096, 3072, 2048]) if (s < want) tries.push([s, 1]);
      if (tableOn) this.table.visible = true;
      let big = null, ss = 1, side = 0;
      for (const [sd, k] of tries) {
        side = Math.min(sd, max); ss = k; const ox = (cx0 - 192) * z * (side / 384), oy = (cy0 - 192) * z * (side / 384);
        cam.setViewOffset(side, side, ox, oy, side, side); cam.updateProjectionMatrix();
        onProgress('Rendering ' + Math.round(side / ss) + ' px'); await new Promise(r => setTimeout(r, 30));
        big = grab(side); if (big) break;
      }
      if (!big) throw new Error('This browser cannot make an image that large');
      let bb;
      if (tableOn) { this.table.visible = false; const alt = grab(side); bb = alt ? bbox(alt.g, side) : null; if (alt) alt.c.width = 0; this.table.visible = true; }
      else bb = bbox(big.g, side);
      bb = bb || { x0: 0, y0: 0, x1: side, y1: side };
      const bw = bb.x1 - bb.x0, bh = bb.y1 - bb.y0; const m = Math.round(Math.max(bw, bh) * margin / 100);
      let cw = bw + m * 2, ch = bh + m * 2; if (square) { cw = ch = Math.max(cw, ch); }
      let out, og;
      if (tableOn) {
        // the table fills the picture: crop round the items, keeping the crop inside what was rendered
        cw = Math.min(cw, side); ch = Math.min(ch, side);
        const sx = Math.max(0, Math.min(side - cw, Math.round((bb.x0 + bb.x1) / 2 - cw / 2))), sy = Math.max(0, Math.min(side - ch, Math.round((bb.y0 + bb.y1) / 2 - ch / 2)));
        out = document.createElement('canvas'); out.width = Math.max(1, Math.round(cw / ss)); out.height = Math.max(1, Math.round(ch / ss)); og = out.getContext('2d'); og.imageSmoothingEnabled = true; og.imageSmoothingQuality = 'high';
        if (this.tableStyle === 'white') { og.fillStyle = '#ffffff'; og.fillRect(0, 0, out.width, out.height); }
        og.drawImage(big.c, sx, sy, cw, ch, 0, 0, out.width, out.height);
      } else {
        out = document.createElement('canvas'); out.width = Math.max(1, Math.round(cw / ss)); out.height = Math.max(1, Math.round(ch / ss));
        og = out.getContext('2d'); og.imageSmoothingEnabled = true; og.imageSmoothingQuality = 'high';
        if (!transparent) { og.fillStyle = bg; og.fillRect(0, 0, out.width, out.height); }
        og.drawImage(big.c, bb.x0, bb.y0, bw, bh, Math.round((cw - bw) / 2) / ss, Math.round((ch - bh) / 2) / ss, bw / ss, bh / ss);
      }
      big.c.width = 0; p.c.width = 0;
      onProgress('Saving PNG');
      const blob = await new Promise(res => out.toBlob(res, 'image/png'));
      return { blob, width: out.width, height: out.height };
    } finally {
      cam.clearViewOffset(); cam.aspect = saved.aspect; cam.zoom = saved.zoom; cam.position.copy(saved.pos); cam.lookAt(this.controls.target); cam.updateProjectionMatrix();
      if (this.selHelper) this.selHelper.visible = helperVis; if (this.table) this.table.visible = this.sceneMode && this.tableStyle !== 'none';
      R.setPixelRatio(saved.pr); R.setSize(saved.size.x, saved.size.y, false); this.scene.background = bgSaved; this.scene.fog = fogSaved; this.controls.enableDamping = wasDamp; this.controls.autoRotate = saved.auto; this.dirty();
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
/* An open booklet lying on the table: two curved pages with real thickness and staples.
   left / right = page canvases (or null for a blank page); fracL = share of the pages that lie under the left page. */
export function buildOpenBooklet(world, { w, h, t = 3, left = null, right = null, fracL = 0.5, paper = 0xf4efe4 }) {
  const g = new THREE.Group(), R = world.renderer, Wc = w * CM, Hc = h * CM, tot = Math.max(0.04, t * CM);
  const tL = Math.max(0.015, tot * fracL), tR = Math.max(0.015, tot * (1 - fracL)), y0 = Math.max(tL, tR);
  // page profile by arc length: rises steeply from the spine, peaks, then eases down to the outer edge
  const N = 72, A = 0.085 * Wc, pk = 0.3, X = [0], Y = [0];
  const f = u => (u / pk) * Math.exp(1 - u / pk);
  for (let i = 1; i <= N; i++) { const u = i / N, y = A * f(u); const dy = y - Y[i - 1], ds = Wc / N; X.push(X[i - 1] + Math.sqrt(Math.max(0.02, ds * ds - dy * dy))); Y.push(y); }
  const edge = pageEdgeTexture(R, t, h);
  const edgeMat = () => { const m = world.material(edge('side'), paper, 'paper'); m.side = THREE.DoubleSide; return m; };
  const gutter = (cv, spineRight) => {
    if (!cv) return null; const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'); x.drawImage(cv, 0, 0);
    const gr = x.createLinearGradient(spineRight ? c.width : 0, 0, spineRight ? c.width * 0.8 : c.width * 0.2, 0); gr.addColorStop(0, 'rgba(0,0,0,.30)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, c.width, c.height); return c;
  };
  const half = (sgn, canvas, th) => {
    const top = (a, b) => [sgn * X[a], y0 + Y[a], (0.5 - b) * Hc];
    const mk = (nu, nv, fn) => gridGeo(nu, nv, fn);
    const pm = canvas ? world.material(canvasTexture(gutter(canvas, sgn < 0), R), 0xffffff, 'paper') : world.material(null, 0xf6f4ee, 'paper'); pm.side = THREE.DoubleSide;
    g.add(new THREE.Mesh(mk(N, 6, (a, b) => ({ p: top(a, b), uv: [sgn > 0 ? a / N : 1 - a / N, b] })), pm));
    // fore-edge (outer edge): the stack of sheets seen from the side
    g.add(new THREE.Mesh(mk(1, 1, (a, b) => { const q = top(N, b); return { p: [q[0], q[1] - th * a, q[2]], uv: [b, a] }; }), edgeMat()));
    // head and tail edges follow the curve of the page
    for (const bb of [0, 1]) g.add(new THREE.Mesh(mk(N, 1, (a, c) => { const q = top(a, bb); return { p: [q[0], q[1] - th * c, q[2]], uv: [a / N, c] }; }), edgeMat()));
    // underside, so the stack is closed
    const um = world.material(null, paper, 'paper'); um.side = THREE.DoubleSide;
    g.add(new THREE.Mesh(mk(N, 1, (a, b) => { const q = top(a, b); return { p: [q[0], q[1] - th, q[2]], uv: [a / N, b] }; }), um));
  };
  half(-1, left, tL); half(1, right, tR);
  // staples through the fold
  const sm = new THREE.MeshStandardMaterial({ color: 0xc4c7cb, metalness: 0.9, roughness: 0.3 }); sm.userData = {};
  for (const z of [-0.24, 0.24]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.9 * 1.0, 0.012, 0.05), sm); st.position.set(0, y0 + 0.006, z * Hc); g.add(st); }
  g.userData.minEl = 20; g.userData.openHeight = (A + y0) / CM; return g;
}
function gridGeo(nu, nv, fn) { return _grid(nu, nv, fn); }
function _grid(nu, nv, fn) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const r = fn(i, j / nv); pos.push(...r.p); uv.push(...r.uv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); return geo;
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
export function buildCards(world, { w, h, thick = 0.32, radius = 3, cards, layout = 'fan', coreColor = 0xf3f0ea, area = { w: 450, d: 300 }, faceUp = 0.6, seed = 7 }) {
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g); const R = world.renderer; const sh = roundedRect(w, h, radius);
  const T = thick * CM;
  const sideGeo = new THREE.ExtrudeGeometry(sh, { depth: T * 0.98, bevelEnabled: false, curveSegments: 14 }); sideGeo.translate(0, 0, -T * 0.49);
  const faceGeo = new THREE.ShapeGeometry(sh, 14); const uv = faceGeo.attributes.uv, pos = faceGeo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / (w * CM) + 0.5, pos.getY(i) / (h * CM) + 0.5);
  const core = world.material(null, coreColor, 'paper'); const texCache = new Map();
  const tex = c => { if (!c) return null; if (!texCache.has(c)) texCache.set(c, canvasTexture(c, R)); return texCache.get(c); };
  const make = c => {
    const card = new THREE.Group(); card.add(new THREE.Mesh(sideGeo, core));
    const fm = new THREE.Mesh(faceGeo, world.material(tex(c.front), 0xffffff, 'print')); fm.position.z = T / 2 + 0.004; card.add(fm);
    const bm = new THREE.Mesh(faceGeo, world.material(tex(c.back), 0xffffff, 'print')); bm.rotation.y = Math.PI; bm.position.z = -T / 2 - 0.004; card.add(bm);
    return card;
  };
  const n = cards.length;
  if (layout === 'stack') {
    // a deck lying face up on the table
    cards.forEach((c, i) => { const m = make(c); m.position.set(Math.sin(i * 1.7) * 0.03, Math.cos(i * 2.9) * 0.03, i * T * 1.02); m.rotation.z = Math.sin(i * 2.3) * deg(0.7); g.add(m); });
    g.rotation.x = -Math.PI / 2; g.position.y = T / 2; root.userData.minEl = 32;
  } else if (layout === 'scatter') {
    // cards dropped on the table at random angles, some face up and some face down
    const rnd = rng(seed), Aw = area.w * CM, Ad = area.d * CM, diag = Math.hypot(w, h) * CM, placed = [];
    cards.forEach((c, i) => {
      let best = null; for (let t = 0; t < 80; t++) { const x = (rnd() - 0.5) * Aw, z = (rnd() - 0.5) * Ad; let dm = 1e9; for (const q of placed) dm = Math.min(dm, Math.hypot(q.x - x, q.z - z)); if (!best || dm > best.d) best = { x, z, d: dm }; if (dm > diag * 0.66) break; }
      placed.push(best); const up = rnd() < faceUp; const holder = new THREE.Group(); const y = T / 2 + i * T * 1.15;
      holder.position.set(best.x, y, best.z); holder.rotation.y = (rnd() - 0.5) * deg(80) + (up ? 0 : Math.PI);
      const m = make(c); m.rotation.x = up ? -Math.PI / 2 : Math.PI / 2; holder.add(m);
      const sh = world.makeShadow({ w: w * 0.92, d: h * 0.92 }); sh.position.y = 0.004 - y; holder.add(sh); g.add(holder);
    });
    root.userData.ownShadow = true; root.userData.minEl = 28;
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
export function buildBoard(world, { w, h, t = 2, radius = 2, front, back }) {
  const g = buildCards(world, { w, h, thick: t, radius, cards: [{ front, back }], layout: 'stack', coreColor: 0xb9a98c }); g.userData.minEl = 30; return g;
}
/* make a blurred shadow canvas fade to fully transparent before its edges, so it never ends in a hard line */
function fadeEdges(c) {
  const g = c.getContext('2d'); g.filter = 'none'; g.globalCompositeOperation = 'destination-in';
  const gr = g.createRadialGradient(c.width / 2, c.height / 2, 0, c.width / 2, c.height / 2, 0.5 * Math.hypot(c.width, c.height) * 0.72);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.62, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  const ex = g.createLinearGradient(0, 0, c.width, 0); ex.addColorStop(0, 'rgba(0,0,0,0)'); ex.addColorStop(0.1, 'rgba(0,0,0,1)'); ex.addColorStop(0.9, 'rgba(0,0,0,1)'); ex.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = ex; g.fillRect(0, 0, c.width, c.height);
  const ey = g.createLinearGradient(0, 0, 0, c.height); ey.addColorStop(0, 'rgba(0,0,0,0)'); ey.addColorStop(0.1, 'rgba(0,0,0,1)'); ey.addColorStop(0.9, 'rgba(0,0,0,1)'); ey.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = ey; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-over';
}
/* ---- tokens and coins ------------------------------------------------------------------------- */
function tokenShape(shape, d) {
  const r = d * CM / 2, s = new THREE.Shape();
  if (shape === 'square') return roundedRect(d, d, d * 0.12);
  if (shape === 'hex') { for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3, x = Math.cos(a) * r, y = Math.sin(a) * r; if (i) s.lineTo(x, y); else s.moveTo(x, y); } s.closePath(); return s; }
  s.absarc(0, 0, r, 0, Math.PI * 2, false); return s;
}
/* a plain printed face for a token, so coins and counters need no artwork */
export function tokenFaceCanvas({ color = '#d4a52a', label = '', ink = '', shape = 'circle' }) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  const base = new THREE.Color(color), hsl = {}; base.getHSL(hsl); const lite = new THREE.Color().setHSL(hsl.h, hsl.s, Math.min(0.9, hsl.l + 0.14)), dark = new THREE.Color().setHSL(hsl.h, hsl.s, Math.max(0.05, hsl.l - 0.16));
  const gr = g.createRadialGradient(200, 190, 20, 256, 256, 330); gr.addColorStop(0, '#' + lite.getHexString()); gr.addColorStop(1, '#' + dark.getHexString()); g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  g.lineWidth = 14; g.strokeStyle = 'rgba(0,0,0,.22)'; g.beginPath(); if (shape === 'square') g.roundRect(46, 46, 420, 420, 40); else g.arc(256, 256, 206, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,.35)'; g.beginPath(); if (shape === 'square') g.roundRect(56, 56, 400, 400, 34); else g.arc(256, 256, 216, 0, Math.PI * 2); g.stroke();
  if (label) { const fg = ink || (hsl.l > 0.55 ? '#4a3408' : '#fff'); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${label.length > 2 ? 150 : 230}px Georgia, 'Times New Roman', serif`; g.shadowColor = 'rgba(255,255,255,.4)'; g.shadowOffsetY = 3; g.fillText(label, 256, 270); }
  return c;
}
export function buildTokens(world, { d = 25, thick = 2, shape = 'circle', tokens, layout = 'stack', count = 12, stacks = 3, area = { w: 300, d: 200 }, edge = '#b8860b', metal = true, seed = 5 }) {
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g); const R = world.renderer, T = thick * CM, D = d * CM, sh = tokenShape(shape, d), rnd = rng(seed);
  const sideGeo = new THREE.ExtrudeGeometry(sh, { depth: T * 0.98, bevelEnabled: false, curveSegments: 28 }); sideGeo.translate(0, 0, -T * 0.49);
  const faceGeo = new THREE.ShapeGeometry(sh, 28); const uv = faceGeo.attributes.uv, pos = faceGeo.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / D + 0.5, pos.getY(i) / D + 0.5);
  const em = world.material(null, new THREE.Color(edge).getHex(), metal ? 'metal' : 'paper'); if (metal) { em.metalness = 0.6; em.roughness = 0.38; }
  const tc = new Map(); const tex = c => { if (!c) return null; if (!tc.has(c)) tc.set(c, canvasTexture(c, R)); return tc.get(c); };
  const make = k => { const t = tokens[k % tokens.length], o = new THREE.Group(); o.add(new THREE.Mesh(sideGeo, em));
    const fm = new THREE.Mesh(faceGeo, world.material(tex(t.front), 0xffffff, 'print')); fm.position.z = T / 2 + 0.004; o.add(fm);
    const bm = new THREE.Mesh(faceGeo, world.material(tex(t.back || t.front), 0xffffff, 'print')); bm.rotation.y = Math.PI; bm.position.z = -T / 2 - 0.004; o.add(bm); return o; };
  const flat = o => { o.rotation.x = -Math.PI / 2; return o; };
  const shadow = (parent, w, dd, y) => { const s = world.makeShadow({ w, d: dd }); s.position.y = 0.004 - y; parent.add(s); };
  let W = d, H = thick, Dp = d;
  const pile = (n, cx, cz, k0) => { const h = new THREE.Group(); h.position.set(cx, 0, cz); for (let i = 0; i < n; i++) { const o = flat(make(k0 + i)); o.position.set((rnd() - 0.5) * 0.05, T / 2 + i * T * 1.001, (rnd() - 0.5) * 0.05); o.rotation.z = (rnd() - 0.5) * 0.12; h.add(o); } shadow(h, d * 1.15, d * 1.15, 0); g.add(h); };
  if (layout === 'stack') { pile(count, 0, 0, 0); H = count * thick; }
  else if (layout === 'stacks') {
    const ns = Math.max(1, stacks), base = count / ns; let used = 0; let maxH = 0;
    for (let i = 0; i < ns; i++) { let n = i === ns - 1 ? count - used : Math.max(1, Math.round(base * (0.55 + rnd() * 0.9))); n = Math.max(1, Math.min(n, count - used - (ns - 1 - i))); used += n; maxH = Math.max(maxH, n); pile(n, (i - (ns - 1) / 2) * D * 1.28, (rnd() - 0.5) * D * 0.5, i * 3); }
    W = ns * d * 1.28; H = maxH * thick; Dp = d * 1.5;
  } else if (layout === 'grid') {
    const cols = Math.ceil(Math.sqrt(count * 1.5)), rows = Math.ceil(count / cols), gp = D * 1.12;
    for (let i = 0; i < count; i++) { const o = flat(make(i)); const h = new THREE.Group(); h.position.set((i % cols - (cols - 1) / 2) * gp, T / 2, (Math.floor(i / cols) - (rows - 1) / 2) * gp); h.add(o); shadow(h, d * 1.05, d * 1.05, T / 2); g.add(h); }
    W = cols * d * 1.12; Dp = rows * d * 1.12;
  } else {
    const Aw = area.w * CM, Ad = area.d * CM, placed = [];
    for (let i = 0; i < count; i++) {
      let best = null; for (let t = 0; t < 80; t++) { const x = (rnd() - 0.5) * Aw, z = (rnd() - 0.5) * Ad; let dm = 1e9; for (const q of placed) dm = Math.min(dm, Math.hypot(q.x - x, q.z - z)); if (!best || dm > best.d) best = { x, z, d: dm }; if (dm > D * 1.15) break; }
      placed.push(best); const up = rnd() < 0.7, h = new THREE.Group(); h.position.set(best.x, T / 2, best.z); h.rotation.y = rnd() * Math.PI * 2; const o = flat(make(i)); if (!up) o.rotation.x = Math.PI / 2; h.add(o); shadow(h, d * 1.05, d * 1.05, T / 2); g.add(h);
    }
    W = area.w; Dp = area.d;
  }
  root.userData.ownShadow = true; root.userData.minEl = 24; root.userData.size = { w: W, h: Math.max(H, 3), d: Dp, foot: { w: W, d: Dp } }; return root;
}

/* ---- meeples ---------------------------------------------------------------------------------- */
function meepleShape(h) {
  const s = new THREE.Shape(), P = (x, y) => [x * h, y * h];
  const m = (x, y) => s.moveTo(...P(x, y)), l = (x, y) => s.lineTo(...P(x, y)), q = (a, b, x, y) => s.quadraticCurveTo(...P(a, b), ...P(x, y)), c = (a, b, c2, d2, x, y) => s.bezierCurveTo(...P(a, b), ...P(c2, d2), ...P(x, y));
  m(-0.30, 0); l(-0.08, 0); q(-0.03, 0.14, 0, 0.18); q(0.03, 0.14, 0.08, 0); l(0.30, 0); q(0.24, 0.22, 0.20, 0.40); q(0.34, 0.44, 0.46, 0.50); q(0.52, 0.56, 0.44, 0.62); q(0.30, 0.66, 0.15, 0.64); q(0.17, 0.72, 0.15, 0.78);
  c(0.20, 0.88, 0.14, 1.0, 0, 1.0); c(-0.14, 1.0, -0.20, 0.88, -0.15, 0.78); q(-0.17, 0.72, -0.15, 0.64); q(-0.30, 0.66, -0.44, 0.62); q(-0.52, 0.56, -0.46, 0.50); q(-0.34, 0.44, -0.20, 0.40); q(-0.24, 0.22, -0.30, 0); return s;
}
export function buildMeeples(world, { size = 24, thick = 0.5, colors = ['#c1272d'], count = 3, layout = 'row', area = { w: 250, d: 160 }, seed = 9 }) {
  const root = new THREE.Group(), rnd = rng(seed), h = size * CM, depth = h * thick, bev = h * 0.06;
  const geo = new THREE.ExtrudeGeometry(meepleShape(h), { depth: depth - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 4, curveSegments: 14 }); geo.translate(0, bev, -(depth - bev * 2) / 2);
  const mats = colors.map(c => world.material(null, new THREE.Color(c).getHex(), 'wood')); const place = [];
  if (layout === 'row') for (let i = 0; i < count; i++) place.push({ x: (i - (count - 1) / 2) * h * 0.95, z: (rnd() - 0.5) * h * 0.25, ry: (rnd() - 0.5) * 0.5 });
  else if (layout === 'cluster') for (let i = 0; i < count; i++) { const a = i / count * Math.PI * 2 + 0.5, r = count > 1 ? h * (0.55 + 0.35 * (i % 2)) : 0; place.push({ x: Math.cos(a) * r, z: Math.sin(a) * r * 0.8, ry: (rnd() - 0.5) * 1.4 }); }
  else { const Aw = area.w * CM, Ad = area.d * CM, pl = []; for (let i = 0; i < count; i++) { let best = null; for (let t = 0; t < 60; t++) { const x = (rnd() - 0.5) * Aw, z = (rnd() - 0.5) * Ad; let dm = 1e9; for (const q of pl) dm = Math.min(dm, Math.hypot(q.x - x, q.z - z)); if (!best || dm > best.d) best = { x, z, d: dm }; if (dm > h * 0.9) break; } pl.push(best); place.push({ x: best.x, z: best.z, ry: rnd() * Math.PI * 2 }); } }
  place.forEach((p, i) => { const hd = new THREE.Group(); hd.position.set(p.x, 0, p.z); hd.rotation.y = p.ry; hd.add(new THREE.Mesh(geo, mats[i % mats.length])); const s = world.makeShadow({ w: size * 0.8, d: size * 0.5 }); s.position.y = 0.004; hd.add(s); root.add(hd); });
  const W = layout === 'row' ? count * size * 0.95 : layout === 'cluster' ? size * 2.4 : area.w, D = layout === 'scatter' ? area.d : layout === 'cluster' ? size * 2 : size * 0.8;
  root.userData.ownShadow = true; root.userData.minEl = 14; root.userData.size = { w: W, h: size, d: D, foot: { w: W, d: D } }; return root;
}

/* ---- your own 3D figurines (GLB or STL) --------------------------------------------------------- */
export function buildFigurines(world, { models, each = 1, colors = null, swap = false, layout = 'row', area = { w: 250, d: 160 }, seed = 3 }) {
  const root = new THREE.Group(), rnd = rng(seed);
  const mk = (m, i) => {
    const model = m.model, rot = model.kind === 'stl' ? !swap : swap;
    const inner = model.object ? model.object.clone(true) : new THREE.Mesh(model.geometry, world.material(null, new THREE.Color((colors && colors[i % colors.length]) || '#c8c4bb').getHex(), 'wood'));
    if (model.object && colors) inner.traverse(o => { if (o.isMesh) o.material = world.material(null, new THREE.Color(colors[i % colors.length]).getHex(), 'wood'); });
    const w = new THREE.Group(); if (rot) inner.rotation.x = -Math.PI / 2; w.add(inner); return w;
  };
  /* each model is scaled to its own height, then stood on the ground and centred */
  const fitted = i => {
    const m = models[Math.min(models.length - 1, Math.floor(i / each))], w = mk(m, i); w.updateMatrixWorld(true);
    const b0 = new THREE.Box3().setFromObject(w), k = (Math.max(1, m.h) * CM) / Math.max(1e-6, b0.max.y - b0.min.y); w.scale.setScalar(k); w.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(w); w.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); const sz = b.getSize(new THREE.Vector3());
    return { w, fw: sz.x / CM, fd: sz.z / CM };
  };
  const count = models.length * each, figs = Array.from({ length: count }, (_, i) => fitted(i));
  const cell = Math.max(...figs.map(f => Math.max(f.fw, f.fd))) * 1.12, fd = Math.max(...figs.map(f => f.fd)), size = Math.max(...models.map(m => m.h));
  const place = [];
  if (layout === 'row') for (let i = 0; i < count; i++) place.push({ x: (i - (count - 1) / 2) * cell * CM, z: (rnd() - 0.5) * cell * CM * 0.2, ry: (rnd() - 0.5) * 0.5 });
  else if (layout === 'cluster') for (let i = 0; i < count; i++) { const a = i / count * Math.PI * 2 + 0.5, r = count > 1 ? cell * CM * (0.6 + 0.35 * (i % 2)) : 0; place.push({ x: Math.cos(a) * r, z: Math.sin(a) * r * 0.8, ry: (rnd() - 0.5) * 1.4 }); }
  else { const Aw = area.w * CM, Ad = area.d * CM, pl = []; for (let i = 0; i < count; i++) { let best = null; for (let t = 0; t < 60; t++) { const x = (rnd() - 0.5) * Aw, z = (rnd() - 0.5) * Ad; let dm = 1e9; for (const q of pl) dm = Math.min(dm, Math.hypot(q.x - x, q.z - z)); if (!best || dm > best.d) best = { x, z, d: dm }; if (dm > cell * CM * 0.9) break; } pl.push(best); place.push({ x: best.x, z: best.z, ry: rnd() * Math.PI * 2 }); } }
  place.forEach((p, i) => { const f = figs[i], hd = new THREE.Group(); hd.position.set(p.x, 0, p.z); hd.rotation.y = p.ry; hd.add(f.w); const sh = world.makeShadow({ w: f.fw * 1.1, d: f.fd * 1.1 }); sh.position.y = 0.004; hd.add(sh); root.add(hd); });
  const W = layout === 'row' ? count * cell : layout === 'cluster' ? cell * 2.6 : area.w, D = layout === 'scatter' ? area.d : layout === 'cluster' ? cell * 2.2 : fd * 1.2;
  root.userData.ownShadow = true; root.userData.minEl = 14; root.userData.size = { w: W, h: size, d: D, foot: { w: W, d: D } }; return root;
}

/* clone an item without three.js trying to serialise its whole model into userData */
function cloneNode(n) { const ud = n.userData; n.userData = { name: ud.name }; try { return n.clone(true); } finally { n.userData = ud; } }
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/* box of everything solid in a body, ignoring shadow planes */
const _tb = new THREE.Box3();
/* the box round an item, wherever its body is currently shown (a body can be on view alone while its item waits in the scene) */
function nodeBox(node) { node.updateMatrixWorld(true); const body = node.userData.body, b = bodyBox(body); if (body.parent !== node) b.applyMatrix4(node.matrixWorld); return b; }
function bodyBox(body) {
  const b = new THREE.Box3(); body.updateWorldMatrix(true, true);
  body.traverse(o => { if (o.isMesh && !o.userData.noPick && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); _tb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); b.union(_tb); } });
  return b;
}
/* seamless table-top textures, drawn on a canvas */
function tableTexture(style) {
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); const r = rng(11);
  const wrap = fn => { for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) fn(dx, dy); };
  const blob = (x, y, rad, col, a) => wrap((dx, dy) => { const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad); gr.addColorStop(0, col.replace('A', a)); gr.addColorStop(1, col.replace('A', 0)); g.fillStyle = gr; g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2); });
  const grain = amt => { const im = g.getImageData(0, 0, N, N), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(im, 0, 0); };
  if (style === 'wood') {
    g.fillStyle = '#7a4f2c'; g.fillRect(0, 0, N, N); const planks = 8, ph = N / planks;
    for (let p = 0; p < planks; p++) {
      const tone = 0.82 + r() * 0.36; g.fillStyle = `rgb(${122 * tone | 0},${80 * tone | 0},${44 * tone | 0})`; g.fillRect(0, p * ph, N, ph);
      for (let k = 0; k < 70; k++) { const y = p * ph + r() * ph; g.strokeStyle = `rgba(${r() < 0.5 ? '40,24,10' : '170,120,70'},${0.05 + r() * 0.12})`; g.lineWidth = 0.6 + r() * 1.6; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= N; x += 128) g.lineTo(x, y + Math.sin(x * 0.01 + k) * 2 * (x < N ? 1 : 0)); g.stroke(); }
      g.fillStyle = 'rgba(20,10,4,.55)'; g.fillRect(0, p * ph, N, 2.5);
    }
    grain(12);
  } else {
    const cfg = { dark: ['#2a2018', 'rgba(14,9,6,A)', 'rgba(70,52,38,A)', 16], felt: ['#1d5a42', 'rgba(10,44,30,A)', 'rgba(50,120,90,A)', 26], linen: ['#e6e2d8', 'rgba(200,194,180,A)', 'rgba(255,253,246,A)', 8] }[style] || ['#444', 'rgba(0,0,0,A)', 'rgba(255,255,255,A)', 10];
    g.fillStyle = cfg[0]; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 160; i++) blob(r() * N, r() * N, 40 + r() * 160, cfg[1 + (i & 1)], (0.1 + r() * 0.2).toFixed(2));
    grain(cfg[3]);
  }
  const t = new THREE.CanvasTexture(c); return t;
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
