// ============================================================
//  LAB LOBBY SZERKESZTŐ (PC) – pálya szerkesztő + modell készítő
//  Mentés: automatikusan a böngészőbe. EXPORTÁLÁS: egy .json fájl,
//  amit el lehet küldeni, hogy bekerüljön a játékba.
// ============================================================
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import * as EP from './editor_parts.js?v=55';

const $ = id => document.getElementById(id);
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const r3 = v => +(+v).toFixed(3);
const FORMAT = 'lablobby-editor', VERSION = 1, STORE = 'lablobby_editor_v1';

// ---------------- render ----------------
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.outputColorSpace = THREE.SRGBColorSpace;

function makeLights(scene, sky, ground) {
  scene.add(new THREE.HemisphereLight(sky, ground, 1.6));
  const d = new THREE.DirectionalLight(0xffffff, 1.6); d.position.set(5, 10, 7); scene.add(d);
  const d2 = new THREE.DirectionalLight(0xbfd8ff, 0.5); d2.position.set(-6, 4, -5); scene.add(d2);
}
// --- PÁLYA jelenet ---
const mapScene = new THREE.Scene();
mapScene.background = new THREE.Color(0x1d252d);
makeLights(mapScene, 0xe8f0ff, 0x3a3f44);
const mapWorld = new THREE.Group(); mapScene.add(mapWorld);           // a lerakott tárgyak
const worldDecals = new THREE.Group(); mapScene.add(worldDecals);     // a talajra festett matricák
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: 0x2a3036 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.002; ground.userData.ground = true; mapScene.add(ground);
const grid1 = new THREE.GridHelper(200, 200, 0x46525e, 0x343d46); grid1.position.y = 0.001; mapScene.add(grid1);
const mapCam = new THREE.PerspectiveCamera(55, 1, 0.05, 600); mapCam.position.set(10, 9, 12);
// --- MODELL jelenet (kerek talapzat, világos ég) ---
const modelScene = new THREE.Scene();
{
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#5f8fb8'); gr.addColorStop(0.55, '#c7b8e0'); gr.addColorStop(1, '#e8d8ec'); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; modelScene.background = t;
}
makeLights(modelScene, 0xffffff, 0x6a6a7a);
const modelWorld = new THREE.Group(); modelScene.add(modelWorld);
const pedestal = new THREE.Group(); modelScene.add(pedestal);
{
  const stone = EP.getMat('beton2', '#c8c8cc');
  const top = new THREE.Mesh(EP.boxUV(new THREE.CylinderGeometry(2.4, 2.5, 0.3, 64), 1.2), stone); top.position.y = -0.15; top.userData.pedestal = true; pedestal.add(top);
  const ring = new THREE.Mesh(EP.boxUV(new THREE.CylinderGeometry(2.8, 3.0, 0.25, 64), 1.2), EP.getMat('beton2', '#9a9aa0')); ring.position.y = -0.38; ring.userData.pedestal = true; pedestal.add(ring);
  const lawn = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshLambertMaterial({ color: 0x5f8a3a })); lawn.rotation.x = -Math.PI / 2; lawn.position.y = -0.5; modelScene.add(lawn);
}
const modelCam = new THREE.PerspectiveCamera(45, 1, 0.05, 300); modelCam.position.set(4.5, 3.2, 5.5);

const mapCtl = new OrbitControls(mapCam, canvas); mapCtl.target.set(0, 0, 0); mapCtl.maxPolarAngle = Math.PI * 0.495; mapCtl.enableDamping = true;
const modelCtl = new OrbitControls(modelCam, canvas); modelCtl.target.set(0, 0.8, 0); modelCtl.enableDamping = true; modelCtl.enabled = false;
for (const c of [mapCtl, modelCtl]) c.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };

const tc = new TransformControls(mapCam, canvas);
tc.setSize(0.9);
let tcDragged = false;
tc.addEventListener('dragging-changed', e => {
  ctl().enabled = !e.value;
  if (e.value) { tcDragged = true; tcStart(); } else tcEnd();
});
tc.addEventListener('objectChange', () => tcChange());
mapScene.add(tc);

// ---------------- állapot ----------------
const S = {
  mode: 'map',                  // 'map' | 'model'
  cat: 'epit', partCat: 'alap',
  place: null,                  // { kind: 'map'|'part'|'decal', id, ghost }
  sel: null,                    // kijelölt gyökér (vagy matrica)
  snap: true, sym: false,
  brushCol: '#ffffff', brushMat: 'beton', paintMode: false,
  decal: 'blood', decalSize: 1, erase: false,
  library: {},                  // saját modellek: id -> { name, stretch, parts }
  editingModel: null,           // a könyvtár melyik modelljét szerkeszted (id) vagy null
};
let nextId = 1;
const scene = () => S.mode === 'map' ? mapScene : modelScene;
const cam = () => S.mode === 'map' ? mapCam : modelCam;
const ctl = () => S.mode === 'map' ? mapCtl : modelCtl;
const world = () => S.mode === 'map' ? mapWorld : modelWorld;

// ---------------- tárgyak létrehozása ----------------
// minden lerakott elem: gyökér csoport (userData: típus + beállítások), benne a felépített modell + a ráfestett matricák
function itemDef(type) { return EP.MAP_BY_ID[type]; }
function defaultParams(type) {
  if (type.startsWith('model:')) return {};
  const d = itemDef(type), p = {};
  if (d.dims) Object.assign(p, d.dims, { mat: d.mat || 'sima', col: d.col || '#ffffff' });
  if (d.text) p.text = d.text.slice();
  return p;
}
function isStretch(root) {
  const t = root.userData.type;
  if (t.startsWith('model:')) return !!(S.library[t.slice(6)] || {}).stretch;
  return !!itemDef(t)?.dims;
}
function buildInto(root) {
  const u = root.userData;
  if (u.built) { root.remove(u.built); disposeTree(u.built); }
  let o;
  if (u.type.startsWith('model:')) {
    const m = S.library[u.type.slice(6)];
    o = m ? EP.buildModel(m) : new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshBasicMaterial({ color: 0xff00ff, wireframe: true }));
    const k = u.prm;
    if (m && m.stretch) o.scale.set(k.sx || 1, k.sy || 1, k.sz || 1); else o.scale.setScalar(k.s || 1);
  } else {
    const d = itemDef(u.type);
    o = d ? d.b(u.prm) : new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshBasicMaterial({ color: 0xff00ff, wireframe: true }));
    if (d && !d.dims) o.scale.setScalar(u.prm.s || 1);
  }
  u.built = o; root.add(o);
}
function disposeTree(o) { o.traverse(c => { if (c.isMesh && c.geometry && !c.userData.keepGeo) c.geometry.dispose(); }); }
function makeMapObject(type, prm = null) {
  const root = new THREE.Group();
  root.userData = { root: true, oid: nextId++, type, prm: prm || defaultParams(type) };
  buildInto(root);
  return root;
}
// modell alkatrész
function makePartObject(partId, matId, col) {
  const root = new THREE.Group();
  root.userData = { root: true, part: partId, m: matId, c: col };
  root.userData.built = EP.buildPart(partId, matId, col); root.add(root.userData.built);
  return root;
}
function rebuildPart(root) { const u = root.userData; root.remove(u.built); disposeTree(u.built); u.built = EP.buildPart(u.part, u.m, u.c); root.add(u.built); }

// ---------------- matricák (festés) ----------------
function addDecal(kind, v, size, point, normal, host, rotZ = Math.random() * Math.PI * 2) {
  const m = EP.makeDecalMesh(kind, v, size);
  m.position.copy(point).addScaledVector(normal, 0.012);
  m.lookAt(point.clone().add(normal.clone().multiplyScalar(2)));
  m.rotateZ(rotZ);
  m.updateMatrixWorld();
  (host || worldDecals).attach(m);
  return m;
}
const decalSer = m => ({ k: m.userData.decal.k, v: m.userData.decal.v, s: r3(m.userData.decal.s), p: m.position.toArray().map(r3), q: m.quaternion.toArray().map(r3), sc: r3(m.scale.x) });
function decalFrom(d, host) {
  const m = EP.makeDecalMesh(d.k, d.v || 0, d.s || 1);
  m.position.fromArray(d.p); m.quaternion.fromArray(d.q); if (d.sc) m.scale.setScalar(d.sc);
  (host || worldDecals).add(m); return m;
}

// ---------------- mentés / betöltés ----------------
function serMap() {
  return {
    objects: mapWorld.children.filter(o => o.userData.root).map(o => ({
      t: o.userData.type, p: o.position.toArray().map(r3), r: [r3(o.rotation.x), r3(o.rotation.y), r3(o.rotation.z)],
      prm: JSON.parse(JSON.stringify(o.userData.prm)),
      decals: o.children.filter(c => c.userData.decal).map(decalSer),
    })),
    decals: worldDecals.children.map(decalSer),
  };
}
function serModel() {
  return modelWorld.children.filter(o => o.userData.root).map(o => ({ g: o.userData.part, m: o.userData.m, c: o.userData.c, p: o.position.toArray().map(r3), q: o.quaternion.toArray().map(v => +v.toFixed(5)), s: o.scale.toArray().map(r3) }));
}
function serAll() {
  return { format: FORMAT, version: VERSION, map: serMap(), library: S.library, draft: { parts: serModel(), name: $('modelName').value, editing: S.editingModel, stretch: !!S.draftStretch } };
}
function clearGroup(g) { for (const o of g.children.slice()) { g.remove(o); disposeTree(o); } }
function loadAll(data) {
  select(null); cancelPlace();
  S.library = data.library || {};
  clearGroup(mapWorld); clearGroup(worldDecals); clearGroup(modelWorld);
  for (const o of (data.map && data.map.objects) || []) {
    if (!o.t.startsWith('model:') && !itemDef(o.t)) continue;
    const root = makeMapObject(o.t, o.prm || defaultParams(o.t));
    root.position.fromArray(o.p); root.rotation.set(...(o.r || [0, 0, 0]));
    for (const d of o.decals || []) decalFrom(d, root);
    mapWorld.add(root);
  }
  for (const d of (data.map && data.map.decals) || []) decalFrom(d, null);
  const dr = data.draft || {};
  for (const pt of dr.parts || []) { if (!EP.PART_BY_ID[pt.g]) continue; const r = makePartObject(pt.g, pt.m, pt.c); r.position.fromArray(pt.p); r.quaternion.fromArray(pt.q); r.scale.fromArray(pt.s); modelWorld.add(r); }
  $('modelName').value = dr.name || '';
  S.editingModel = dr.editing && S.library[dr.editing] ? dr.editing : null;
  S.draftStretch = !!dr.stretch;
  for (const id in S.library) delete thumbCache['model:' + id];
  refreshLeft(); refreshRight();
}
// visszavonás: minden változtatás után elmentjük a teljes állapotot
const undoStack = [], redoStack = [];
let lastState = null;
function commit() {
  const s = JSON.stringify(serAll());
  if (s === lastState) return;
  if (lastState) { undoStack.push(lastState); if (undoStack.length > 80) undoStack.shift(); }
  redoStack.length = 0; lastState = s;
  try { localStorage.setItem(STORE, s); } catch (e) { toast('Nem sikerült menteni a böngészőbe (túl nagy?) – exportáld fájlba!'); }
}
function undo() { if (!undoStack.length) return; redoStack.push(lastState); lastState = undoStack.pop(); loadAll(JSON.parse(lastState)); localStorage.setItem(STORE, lastState); toast('Visszavonva'); }
function redo() { if (!redoStack.length) return; undoStack.push(lastState); lastState = redoStack.pop(); loadAll(JSON.parse(lastState)); localStorage.setItem(STORE, lastState); toast('Újra'); }

function starterMap() {
  const add = (t, x, y, z, ry = 0, prm) => { const o = makeMapObject(t, prm ? Object.assign(defaultParams(t), prm) : null); o.position.set(x, y, z); o.rotation.y = ry; mapWorld.add(o); return o; };
  add('padlo', 0, -0.2, 0, 0, { w: 12, d: 12 });
  add('fal', 0, 0, -6.1, 0, { w: 12.4 });
  add('fal', -6.1, 0, 0, Math.PI / 2, { w: 12 });
  add('fal', 6.1, 0, 0, Math.PI / 2, { w: 12, mat: 'beton2' });
  add('ladaA', 3.5, 0, -4.5, 0.2); add('ladaB', 4.6, 0, -4.8); add('ladaC', 4.9, 0, -3.5, -0.3);
  add('laborasztal', -2, 0, -1, 0);
  add('tabla_nuk', -2, 1.6, -5.99, 0);
  add('spawn', 0, 0, 3, Math.PI);
  const w = mapWorld.children[1]; w.updateMatrixWorld(true);
  addDecal('blood', 0, 1.0, V3(1.5, 1.2, -6.0 + 0.1), V3(0, 0, 1), w);
  addDecal('mold', 1, 1.4, V3(-4.5, 0.6, -6.0 + 0.1), V3(0, 0, 1), w);
  addDecal('chemG', 0, 1.3, V3(-1, 0.001, 1.5), V3(0, 1, 0), null);
}

// ---------------- kijelölés ----------------
const selBox = new THREE.BoxHelper(undefined, 0xffd23d); selBox.visible = false;
function select(o) {
  S.sel = o;
  if (o) { tc.attach(o); } else tc.detach();
  updateSelBox();
  refreshRight();
}
function updateSelBox() {
  const o = S.sel;
  selBox.removeFromParent();
  if (!o) { selBox.visible = false; return; }
  scene().add(selBox); selBox.setFromObject(o); selBox.visible = true;
}
function deleteSel() {
  const o = S.sel; if (!o) return;
  select(null); o.removeFromParent(); disposeTree(o); commit();
}
function duplicateSel() {
  const o = S.sel; if (!o || o.userData.decal) return;
  let c;
  if (S.mode === 'map') {
    c = makeMapObject(o.userData.type, JSON.parse(JSON.stringify(o.userData.prm)));
    for (const d of o.children.filter(k => k.userData.decal)) decalFrom(decalSer(d), c);
    c.position.copy(o.position).add(V3(S.snap ? 1 : 0.6, 0, S.snap ? 1 : 0.6)); c.rotation.copy(o.rotation); mapWorld.add(c);
  } else {
    c = makePartObject(o.userData.part, o.userData.m, o.userData.c);
    c.position.copy(o.position).add(V3(0.3, 0, 0.3)); c.quaternion.copy(o.quaternion); c.scale.copy(o.scale); modelWorld.add(c);
  }
  select(c); commit();
}

// --- gizmó: nyújtható elemeknél a méretezés a valódi méretet változtatja (a textúra nem nyúlik) ---
let tcScale0 = null;
function tcStart() { tcScale0 = S.sel ? S.sel.scale.clone() : null; }
function tcChange() {
  const o = S.sel; if (!o) return;
  if (tc.getMode() === 'scale' && S.mode === 'map' && !o.userData.decal && !isStretch(o)) {
    // nem nyújtható: csak egyben nagyítható (mindhárom irány együtt)
    const s0 = tcScale0 || V3(1, 1, 1);
    const d = [o.scale.x / s0.x, o.scale.y / s0.y, o.scale.z / s0.z];
    const k = d.reduce((a, b) => Math.abs(b - 1) > Math.abs(a - 1) ? b : a, 1);
    o.scale.copy(s0).multiplyScalar(k);
  }
  if (tc.getMode() === 'scale' && o.userData.decal) { const k = Math.max(o.scale.x, o.scale.y); o.scale.set(k, k, 1); }
  updateSelBox();
}
function tcEnd() {
  const o = S.sel; if (!o) return;
  if (S.mode === 'map' && !o.userData.decal && tc.getMode() === 'scale') bakeScale(o);
  updateSelBox(); refreshRight(); commit();
}
// a gizmóval húzott méretet beleírja a beállításokba (hossz / magasság / vastagság)
function bakeScale(o) {
  const u = o.userData, s = o.scale.clone();
  if (Math.abs(s.x - 1) + Math.abs(s.y - 1) + Math.abs(s.z - 1) < 1e-4) return;
  const p = u.prm;
  if (u.type.startsWith('model:')) {
    const m = S.library[u.type.slice(6)];
    if (m && m.stretch) { p.sx = r3((p.sx || 1) * s.x); p.sy = r3((p.sy || 1) * s.y); p.sz = r3((p.sz || 1) * s.z); } else p.s = r3((p.s || 1) * s.x);
  } else if (itemDef(u.type).dims) {
    const dm = itemDef(u.type).dims;
    if (u.type === 'cso') { p.w = r3(p.w * s.x); p.d = r3(p.d * Math.max(s.y, s.z)); }
    else if (u.type === 'henger') { p.w = r3(p.w * Math.max(s.x, s.z)); p.h = r3(p.h * s.y); }
    else { if ('w' in dm) p.w = r3(p.w * s.x); if ('h' in dm) p.h = r3(p.h * s.y); if ('d' in dm) p.d = r3(p.d * s.z); }
  } else p.s = r3((p.s || 1) * s.x);
  for (const k of ['w', 'h', 'd']) if (k in p) p[k] = Math.max(0.02, p[k]);
  // a ráfestett matricák a helyükön maradnak
  const decals = o.children.filter(c => c.userData.decal);
  o.updateMatrixWorld(true);
  const keep = decals.map(d => { d.updateMatrixWorld(true); const wp = new THREE.Vector3(), wq = new THREE.Quaternion(); d.getWorldPosition(wp); d.getWorldQuaternion(wq); return [d, wp, wq]; });
  o.scale.set(1, 1, 1); buildInto(o); o.updateMatrixWorld(true);
  const rc = new THREE.Raycaster();
  for (const [d, wp, wq] of keep) {
    // vissza a (megvastagodott / elvékonyodott) felületre a saját iránya mentén
    const n = V3(0, 0, 1).applyQuaternion(wq);
    rc.set(wp.clone().addScaledVector(n, 2), n.clone().negate());
    const h = rc.intersectObject(o.userData.built, true)[0];
    if (h) wp.copy(h.point).addScaledVector(n, 0.012);
    d.position.copy(o.worldToLocal(wp)); d.quaternion.copy(o.quaternion.clone().invert().multiply(wq));
  }
}
function setTool(m) {
  tc.setMode(m);
  $('tMove').classList.toggle('on', m === 'translate'); $('tRot').classList.toggle('on', m === 'rotate'); $('tScale').classList.toggle('on', m === 'scale');
}
function applySnap() {
  tc.setTranslationSnap(S.snap ? (S.mode === 'map' ? 0.25 : 0.05) : null);
  tc.setRotationSnap(S.snap ? THREE.MathUtils.degToRad(15) : null);
  tc.setScaleSnap(S.snap ? 0.05 : null);
  $('tSnap').classList.toggle('on', S.snap);
}

// ---------------- lerakás (szellem előnézet) ----------------
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
function setMouse(e) { const r = canvas.getBoundingClientRect(); mouse.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(mouse, cam()); }
function hitWorld({ decals = false, ghost = null } = {}) {
  const targets = S.mode === 'map' ? [mapWorld, ground, worldDecals] : [modelWorld, pedestal];
  const hits = ray.intersectObjects(targets, true).filter(h => {
    if (!h.object.visible) return false;
    if (!decals && h.object.userData.decal) return false;
    if (ghost) { let p = h.object; while (p) { if (p === ghost) return false; p = p.parent; } }
    return true;
  });
  return hits[0] || null;
}
function hitNormal(h) { if (!h.face) return V3(0, 1, 0); return h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize(); }
function rootOf(o) { while (o && !o.userData.root) o = o.parent; return o; }
const WALL_ITEMS = new Set(['szellozo', 'gomb', 'riaszto', 'tabla_bio', 'tabla_nuk', 'tabla_grox', 'tabla_tilos', 'tabla_sajat', 'neon']);
function startPlace(kind, id) {
  cancelPlace(); select(null);
  let ghost = null;
  if (kind === 'map') ghost = makeMapObject(id);
  else if (kind === 'part') { const [m, c] = EP.partDefault(id); ghost = makePartObject(id, m, c); }
  if (ghost) {
    ghost.traverse(c => { if (c.isMesh && c.material) { c.material = c.material.clone(); c.material.transparent = true; c.material.opacity = Math.min(c.material.opacity, 0.55); c.material.depthWrite = false; } });
    ghost.visible = false; scene().add(ghost);
  }
  S.place = { kind, id, ghost, rotY: 0 };
  if (ghost && kind === 'part') { ghost.updateMatrixWorld(true); S.place.offY = -new THREE.Box3().setFromObject(ghost).min.y; }
  ctl().mouseButtons.LEFT = kind === 'decal' ? null : THREE.MOUSE.ROTATE;
  refreshLeft(); refreshHelp();
}
function cancelPlace() {
  if (S.place && S.place.ghost) { S.place.ghost.removeFromParent(); }
  S.place = null;
  for (const c of [mapCtl, modelCtl]) c.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
  refreshLeft(); refreshHelp();
}
const snapV = v => S.snap ? Math.round(v * 4) / 4 : v;
function updateGhost() {
  const P = S.place; if (!P || !P.ghost) return;
  const g = P.ghost, h = hitWorld({ ghost: g });
  if (!h) { g.visible = false; return; }
  g.visible = true;
  const n = hitNormal(h);
  if (P.kind === 'map') {
    const d = itemDef(P.id);
    if (WALL_ITEMS.has(P.id) && Math.abs(n.y) < 0.5) {
      g.position.copy(h.point); g.rotation.set(0, Math.atan2(n.x, n.z), 0);
      if (S.snap) g.position.y = Math.round(g.position.y * 10) / 10;
    } else if (d && d.light && n.y < -0.5) {
      g.position.copy(h.point); g.rotation.set(0, P.rotY, 0);
    } else {
      g.position.set(snapV(h.point.x), n.y > 0.5 ? h.point.y : 0, snapV(h.point.z));
      if (WALL_ITEMS.has(P.id)) g.position.y = 1.4;
      if (d && d.light && n.y > 0.5 && h.object === ground) g.position.y = 3.0;
      if (P.id === 'padlo' && h.object === ground) g.position.y = -0.2;
      g.rotation.set(0, P.rotY, 0);
    }
  } else {
    // modell alkatrész: a felületre áll, a felület irányába fordul
    g.quaternion.setFromUnitVectors(V3(0, 1, 0), n);
    g.rotateY(P.rotY);
    g.position.copy(h.point).addScaledVector(n, P.offY || 0);
    if (S.snap) g.position.set(Math.round(g.position.x * 20) / 20, Math.round(g.position.y * 20) / 20, Math.round(g.position.z * 20) / 20);
  }
}
function placeNow(shift) {
  const P = S.place; if (!P) return;
  if (P.kind === 'decal') return;
  const g = P.ghost; if (!g || !g.visible) return;
  let o;
  if (P.kind === 'map') {
    o = makeMapObject(P.id); o.position.copy(g.position); o.rotation.copy(g.rotation); mapWorld.add(o);
  } else {
    const [m, c] = EP.partDefault(P.id);
    const useM = S.paintMode ? S.brushMat : m, useC = S.paintMode ? S.brushCol : c;
    o = makePartObject(P.id, useM, useC); o.position.copy(g.position); o.quaternion.copy(g.quaternion); modelWorld.add(o);
    if (S.sym && Math.abs(o.position.x) > 0.02) {
      const q = o.quaternion; const mir = makePartObject(P.id, useM, useC);
      mir.position.set(-o.position.x, o.position.y, o.position.z); mir.quaternion.set(q.x, -q.y, -q.z, q.w); modelWorld.add(mir);
    }
  }
  commit();
  if (!shift) { cancelPlace(); select(o); }
}
// festés: egy matrica a kurzor alá
let lastDecalPt = null;
function paintDecalAt() {
  const h = hitWorld({ decals: S.erase });
  if (!h) return;
  if (S.erase) { if (h.object.userData.decal) { h.object.removeFromParent(); h.object.geometry.dispose(); } return; }
  if (lastDecalPt && lastDecalPt.distanceTo(h.point) < S.decalSize * EP.DECAL_BY_ID[S.decal].size * 0.45) return;
  lastDecalPt = h.point.clone();
  const n = hitNormal(h);
  const host = h.object === ground ? null : rootOf(h.object);
  const d = EP.DECAL_BY_ID[S.decal];
  const size = d.size * S.decalSize * (0.8 + Math.random() * 0.4);
  // falon a csíkok/csorgások lefelé álljanak
  const upright = ['stain', 'hand', 'scratch'].includes(S.decal) && Math.abs(n.y) < 0.5;
  addDecal(S.decal, Math.floor(Math.random() * 3), size, h.point, n, host, upright ? (Math.random() - 0.5) * 0.4 : undefined);
}

// ---------------- egér ----------------
let down = null;
canvas.addEventListener('pointerdown', e => {
  down = { x: e.clientX, y: e.clientY, b: e.button, painting: false };
  tcDragged = false;
  if (e.button === 0 && S.place && S.place.kind === 'decal') { setMouse(e); lastDecalPt = null; paintDecalAt(); down.painting = true; }
});
canvas.addEventListener('pointermove', e => {
  setMouse(e);
  if (S.place && S.place.ghost) updateGhost();
  if (down && down.painting) paintDecalAt();
});
window.addEventListener('pointerup', e => {
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5;
  const d = down; down = null;
  if (e.target !== canvas) return;
  if (d.painting) { commit(); return; }
  if (moved || tcDragged) return;
  setMouse(e);
  if (d.b === 2) { if (S.place) cancelPlace(); else select(null); return; }
  if (d.b !== 0) return;
  if (S.place) { placeNow(e.shiftKey); return; }
  const h = hitWorld({ decals: true });
  if (!h || h.object === ground || h.object.userData.pedestal) { select(null); return; }
  if (h.object.userData.decal) { select(h.object); return; }
  const r = rootOf(h.object);
  if (S.mode === 'model' && S.paintMode && r) { r.userData.m = S.brushMat; r.userData.c = S.brushCol; rebuildPart(r); commit(); select(r); return; }
  if (S.mode === 'map' && S.paintMode && r && r.userData.prm.mat) { r.userData.prm.mat = S.brushMat; r.userData.prm.col = S.brushCol; buildInto(r); commit(); select(r); return; }
  select(r);
});
canvas.addEventListener('contextmenu', e => e.preventDefault());

// ---------------- billentyűk ----------------
const keys = new Set();
window.addEventListener('keydown', e => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (typing) { if (e.key === 'Escape') document.activeElement.blur(); return; }
  const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (k === 'z' && !e.shiftKey) { undo(); e.preventDefault(); }
    else if (k === 'y' || (k === 'z' && e.shiftKey)) { redo(); e.preventDefault(); }
    else if (k === 'd') { duplicateSel(); e.preventDefault(); }
    else if (k === 's') { commit(); toast('Elmentve a böngészőbe. Fájlba: EXPORTÁLÁS'); e.preventDefault(); }
    return;
  }
  if (k === 'delete' || k === 'backspace') { deleteSel(); e.preventDefault(); return; }
  if (k === 'escape') { if (S.place) cancelPlace(); else select(null); return; }
  if (k === 'g') setTool('translate');
  if (k === 'r') { if (S.place && S.place.ghost) { S.place.rotY += Math.PI / (S.snap ? 4 : 12); updateGhost(); } else setTool('rotate'); }
  if (k === 't') setTool('scale');
  if (k === 'f' && S.sel) { const b = new THREE.Box3().setFromObject(S.sel); const c = b.getCenter(V3()); const off = cam().position.clone().sub(ctl().target); ctl().target.copy(c); cam().position.copy(c).add(off.setLength(Math.max(3, b.getSize(V3()).length() * 1.6))); }
  keys.add(k);
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

// ---------------- UI: bal panel (alkatrészek) ----------------
const thumbCache = {};
const thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
thumbR.setSize(112, 112); thumbR.outputColorSpace = THREE.SRGBColorSpace;
const thumbScene = new THREE.Scene(); makeLights(thumbScene, 0xffffff, 0x555560);
const thumbCam = new THREE.PerspectiveCamera(30, 1, 0.01, 200);
function thumb(key, makeObj) {
  if (thumbCache[key]) return thumbCache[key];
  const o = makeObj(); thumbScene.add(o); o.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(o); const c = b.getCenter(V3()), sz = b.getSize(V3()).length() || 1;
  thumbCam.position.copy(c).add(V3(1, 0.75, 1.35).normalize().multiplyScalar(sz * 1.75)); thumbCam.lookAt(c);
  thumbR.render(thumbScene, thumbCam);
  const url = thumbR.domElement.toDataURL();
  thumbScene.remove(o); disposeTree(o);
  return (thumbCache[key] = url);
}
function decalThumb(kind) {
  const key = 'decal:' + kind; if (thumbCache[key]) return thumbCache[key];
  const img = EP.decalTexture(kind, 0).image;
  const c = document.createElement('canvas'); c.width = c.height = 112; const g = c.getContext('2d');
  g.fillStyle = kind === 'puddle' ? '#8a8f8a' : '#c9c6bc'; g.fillRect(0, 0, 112, 112); g.drawImage(img, 4, 4, 104, 104);
  return (thumbCache[key] = c.toDataURL());
}
function itemTile(label, url, on, onClick, cls = '') {
  const d = document.createElement('div'); d.className = 'item ' + cls + (on ? ' on' : '');
  d.innerHTML = `<img src="${url}"><span></span>`; d.querySelector('span').textContent = label; d.title = label;
  d.onclick = onClick; return d;
}
function refreshLeft() {
  const cats = $('cats'), grid = $('grid'), extra = $('leftExtra');
  cats.innerHTML = ''; grid.innerHTML = ''; extra.style.display = 'none'; extra.innerHTML = '';
  const list = S.mode === 'map' ? EP.MAP_CATS : EP.PART_CATS;
  const cur = S.mode === 'map' ? S.cat : S.partCat;
  for (const c of list) {
    const b = document.createElement('button'); b.textContent = c.icon; b.title = c.name; b.className = c.id === cur ? 'on' : '';
    b.onclick = () => { if (S.mode === 'map') S.cat = c.id; else S.partCat = c.id; if (S.place) cancelPlace(); refreshLeft(); refreshRight(); };
    cats.appendChild(b);
  }
  $('catName').textContent = (list.find(c => c.id === cur) || {}).name || '';
  if (S.mode === 'map') {
    if (S.cat === 'festes') {
      for (const d of EP.DECALS) grid.appendChild(itemTile(d.name, decalThumb(d.id), S.place && S.place.kind === 'decal' && S.decal === d.id && !S.erase, () => { S.decal = d.id; S.erase = false; startPlace('decal', d.id); }, 'decal'));
      extra.style.display = 'block';
      extra.innerHTML = `<div style="display:flex;gap:8px;align-items:center"><span style="color:var(--dim)">Méret</span><input type="range" id="dSize" min="0.3" max="4" step="0.05" value="${S.decalSize}"><span id="dSizeV">${S.decalSize.toFixed(2)}×</span></div>
        <div class="btns"><button id="dErase" class="${S.erase ? 'on' : ''}">🧽 Radír</button></div>
        <div style="color:var(--dim);font-size:12px">Kattints vagy húzd az egeret a falon / padlón / tárgyon. Forgatás: jobb gombbal húzva.</div>`;
      $('dSize').oninput = e => { S.decalSize = +e.target.value; $('dSizeV').textContent = S.decalSize.toFixed(2) + '×'; };
      $('dErase').onclick = () => { S.erase = !S.erase; if (S.erase) startPlace('decal', 'erase'); else cancelPlace(); };
    } else if (S.cat === 'sajat') {
      const ids = Object.keys(S.library);
      if (!ids.length) { extra.style.display = 'block'; extra.innerHTML = '<div style="color:var(--dim)">Még nincs saját modelled. Kattints fent a 🧩 gombra, rakj össze egyet, és mentsd el a könyvtárba.</div>'; }
      for (const id of ids) grid.appendChild(itemTile(S.library[id].name || 'Modell', thumb('model:' + id, () => EP.buildModel(S.library[id])), S.place && S.place.id === 'model:' + id, () => startPlace('map', 'model:' + id)));
    } else {
      for (const it of EP.MAP_ITEMS.filter(i => i.cat === S.cat)) grid.appendChild(itemTile(it.name, thumb('map:' + it.id, () => it.b(defaultParams(it.id))), S.place && S.place.id === it.id, () => startPlace('map', it.id)));
    }
  } else {
    for (const p of EP.PARTS.filter(p => p.cat === S.partCat)) { const [m, c] = EP.partDefault(p.id); grid.appendChild(itemTile(p.name, thumb('part:' + p.id, () => EP.buildPart(p.id, m, c)), S.place && S.place.id === p.id, () => startPlace('part', p.id))); }
  }
}

// ---------------- UI: jobb panel ----------------
function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
function slider(label, val, min, max, step, onInput) {
  const row = el(`<div class="row"><label></label><input type="range" min="${min}" max="${max}" step="${step}"><input type="number" min="${min}" step="${step}"></div>`);
  row.querySelector('label').textContent = label;
  const [rg, nm] = row.querySelectorAll('input'); rg.value = val; nm.value = +(+val).toFixed(3);
  rg.oninput = () => { nm.value = rg.value; onInput(+rg.value); };
  nm.oninput = () => { if (nm.value !== '' && +nm.value > 0) { rg.value = nm.value; onInput(+nm.value); } };
  rg.onchange = nm.onchange = () => { commit(); updateSelBox(); };
  return row;
}
const matUrl = {};
function palette(onPick, curCol, curMat) {
  const box = el('<div></div>');
  const sw = el('<div class="sw"></div>');
  for (const c of EP.COLORS) { const d = el('<div></div>'); d.style.background = c; if (c === curCol) d.className = 'on'; d.onclick = () => { onPick(c, null); }; sw.appendChild(d); }
  box.appendChild(sw);
  const mats = el('<div class="mats"></div>');
  for (const m of EP.MATS) {
    const d = el('<div><span></span></div>'); d.querySelector('span').textContent = m.name; d.title = m.name;
    const img = EP.matPreview(m.id);
    if (img) { d.style.backgroundImage = `url(${matUrl[m.id] || (matUrl[m.id] = img.toDataURL())})`; d.style.backgroundColor = '#888'; }
    else d.style.background = m.glass ? 'linear-gradient(135deg,#bfefff,#5fa8c8)' : m.glow ? 'radial-gradient(#fff,#ffe36b)' : m.shiny ? 'radial-gradient(circle at 35% 30%,#fff,#7a8fa8 45%,#3a4a5e)' : '#9aa0a8';
    if (curCol && curCol !== '#ffffff') d.style.backgroundBlendMode = 'multiply', d.style.backgroundColor = curCol;
    if (m.id === curMat) d.className = 'on';
    d.onclick = () => onPick(null, m.id); mats.appendChild(d);
  }
  box.appendChild(mats);
  return box;
}
function refreshRight() {
  const R = $('right'); R.innerHTML = '';
  $('nameBox').style.display = S.mode === 'model' ? 'block' : 'none';
  const o = S.sel;
  if (S.mode === 'map') {
    if (!o) {
      R.appendChild(el(`<div><h3>Pálya szerkesztő</h3><div class="hint">
        <b>Lerakás:</b> válassz bal oldalt, aztán kattints a pályára (SHIFT + kattintás: többet is lerak).<br>
        <b>R</b> lerakás közben: elforgatja.<br><b>Kijelölés:</b> kattints egy tárgyra.<br>
        <b>Mozgatás / forgatás / méretezés:</b> a nyilakkal (G / R / T).<br>
        <b>Kamera:</b> bal gomb húzva = forgatás, jobb gomb = eltolás, görgő = zoom, <b>W A S D Q E</b> = repülés.<br>
        <b>🧱 Nyújtható elemek</b> (fal, padló, rámpa...): külön állítható a hossz, magasság, vastagság.<br>
        <b>Többi tárgy:</b> csak egyben nagyítható.<br>
        <b>🖌 Festés:</b> vér, kosz, penész a falakra.<br><br>
        Minden automatikusan mentődik a böngészőbe. Ha kész, nyomd meg az <b>EXPORTÁLÁS</b> gombot, és küldd el a fájlt.</div></div>`));
      if (S.cat !== 'festes') {
        R.appendChild(el('<h3 style="margin-top:14px">🖌 Fal anyag ecset</h3>'));
        const pb = el(`<div class="btns"><button class="${S.paintMode ? 'on' : ''}">${S.paintMode ? 'Ecset BE: kattints egy falra' : 'Ecset KI'}</button></div>`);
        pb.firstChild.onclick = () => { S.paintMode = !S.paintMode; refreshRight(); refreshHelp(); };
        R.appendChild(pb);
        R.appendChild(palette((c, m) => { if (c) S.brushCol = c; if (m) S.brushMat = m; S.paintMode = true; refreshRight(); refreshHelp(); }, S.brushCol, S.brushMat));
      }
      return;
    }
    if (o.userData.decal) {
      const dd = EP.DECAL_BY_ID[o.userData.decal.k];
      R.appendChild(el(`<h3>Matrica: ${dd ? dd.name : ''}</h3>`));
      R.appendChild(slider('Méret', o.scale.x, 0.2, 5, 0.05, v => { o.scale.set(v, v, 1); updateSelBox(); }));
      R.appendChild(btnRow([['Törlés (Del)', deleteSel]]));
      return;
    }
    const u = o.userData, t = u.type;
    const isModel = t.startsWith('model:'), def = isModel ? null : itemDef(t), lib = isModel ? S.library[t.slice(6)] : null;
    R.appendChild(el(`<h3></h3>`)).textContent = isModel ? (lib ? lib.name : 'Hiányzó modell') : def.name;
    R.appendChild(el(`<div class="hint">${isStretch(o) ? '🧱 Nyújtható elem: külön állítható a hossz, magasság és vastagság.' : '📦 Egyben nagyítható elem.'}</div>`));
    const reb = () => { buildInto(o); updateSelBox(); };
    if (def && def.dims) {
      const lab = t === 'cso' ? { w: 'Hossz', d: 'Vastagság' } : t === 'henger' ? { w: 'Átmérő', h: 'Magasság' } : { w: 'Hossz', h: 'Magasság', d: 'Vastagság' };
      const mx = { w: 40, h: 20, d: 6 };
      for (const k of Object.keys(lab)) R.appendChild(slider(lab[k], u.prm[k], 0.02, mx[k], 0.01, v => { u.prm[k] = v; reb(); }));
    } else if (lib && lib.stretch) {
      for (const [k, l] of [['sx', 'Szélesség ×'], ['sy', 'Magasság ×'], ['sz', 'Mélység ×']]) R.appendChild(slider(l, u.prm[k] || 1, 0.1, 10, 0.01, v => { u.prm[k] = v; reb(); }));
    } else {
      R.appendChild(slider('Méret ×', u.prm.s || 1, 0.1, 6, 0.01, v => { u.prm.s = v; reb(); }));
    }
    R.appendChild(slider('Forgatás °', r3(THREE.MathUtils.radToDeg(o.rotation.y)), -180, 180, 1, v => { o.rotation.y = THREE.MathUtils.degToRad(v); updateSelBox(); }));
    const pos = el('<div class="row"><label>Hely X Y Z</label><input type="number" step="0.05"><input type="number" step="0.05"><input type="number" step="0.05"></div>');
    pos.querySelectorAll('input').forEach((inp, i) => { inp.value = r3(o.position.getComponent(i)); inp.style.width = '62px'; inp.oninput = () => { if (inp.value !== '') { o.position.setComponent(i, +inp.value); updateSelBox(); } }; inp.onchange = () => commit(); });
    R.appendChild(pos);
    if (u.prm.text) {
      R.appendChild(el('<h3 style="margin-top:12px">Szöveg</h3>'));
      u.prm.text.forEach((line, i) => {
        const inp = el(i === 0 ? '<input style="width:100%;margin:3px 0">' : '<textarea rows="2" style="width:100%;margin:3px 0"></textarea>');
        inp.value = line; inp.oninput = () => { u.prm.text[i] = inp.value.toUpperCase(); reb(); }; inp.onchange = () => commit();
        R.appendChild(inp);
      });
      R.appendChild(el('<div class="hint">A második sorban ENTER-rel új sort kezdhetsz.</div>'));
    }
    R.appendChild(btnRow([['Másolat (Ctrl+D)', duplicateSel], ['Törlés (Del)', deleteSel]]));
    if (u.prm.mat) {
      R.appendChild(el('<h3 style="margin-top:12px">Anyag és szín</h3>'));
      R.appendChild(palette((c, m) => { if (c) u.prm.col = c; if (m) u.prm.mat = m; S.brushCol = u.prm.col; S.brushMat = u.prm.mat; reb(); commit(); refreshRight(); }, u.prm.col, u.prm.mat));
    }
    return;
  }
  // --- MODELL mód ---
  R.appendChild(el('<h3>🖌 Festés</h3>'));
  const pb = el(`<div class="btns"><button class="${S.paintMode ? 'on' : ''}">${S.paintMode ? 'Ecset BE: kattints az alkatrészekre' : 'Ecset KI (kattints: bekapcsol)'}</button><button>Mindet befest</button></div>`);
  pb.children[0].onclick = () => { S.paintMode = !S.paintMode; refreshRight(); refreshHelp(); };
  pb.children[1].onclick = () => { for (const r of modelWorld.children) if (r.userData.root) { r.userData.m = S.brushMat; r.userData.c = S.brushCol; rebuildPart(r); } commit(); };
  R.appendChild(pb);
  R.appendChild(palette((c, m) => {
    if (c) S.brushCol = c; if (m) S.brushMat = m;
    if (o && !o.userData.decal) { o.userData.m = S.brushMat; o.userData.c = S.brushCol; rebuildPart(o); commit(); }
    refreshRight();
  }, o ? o.userData.c : S.brushCol, o ? o.userData.m : S.brushMat));
  if (o) {
    const pd = EP.PART_BY_ID[o.userData.part];
    R.appendChild(el('<h3 style="margin-top:12px"></h3>')).textContent = 'Alkatrész: ' + (pd ? pd.name : '');
    R.appendChild(slider('Méret ×', r3(o.scale.x), 0.05, 8, 0.01, v => { const k = v / o.scale.x; o.scale.multiplyScalar(k); updateSelBox(); }));
    for (const [i, l] of [[0, 'Szélesség'], [1, 'Magasság'], [2, 'Mélység']]) R.appendChild(slider(l, r3(o.scale.getComponent(i)), 0.05, 8, 0.01, v => { o.scale.setComponent(i, v); updateSelBox(); }));
    R.appendChild(btnRow([['Másolat (Ctrl+D)', duplicateSel], ['Törlés (Del)', deleteSel]]));
  }
  // modell mentése a könyvtárba
  R.appendChild(el('<h3 style="margin-top:14px">💾 Modell mentése</h3>'));
  const st = el(`<label style="display:flex;gap:6px;align-items:center;margin:4px 0"><input type="checkbox" ${S.draftStretch ? 'checked' : ''}> Nyújtható (vastagítható) elem legyen a pályán</label>`);
  st.querySelector('input').onchange = e => { S.draftStretch = e.target.checked; commit(); };
  R.appendChild(st);
  R.appendChild(el('<div class="hint">Ha be van pipálva: a pályán külön nyújtható szélességben, magasságban, mélységben. Ha nincs: csak egyben nagyítható.</div>'));
  R.appendChild(btnRow([
    [S.editingModel ? 'Mentés (felülírja)' : 'Mentés a könyvtárba', () => saveModel(false)],
    ...(S.editingModel ? [['Mentés újként', () => saveModel(true)]] : []),
    ['Új modell', newModel],
  ]));
  const ids = Object.keys(S.library);
  if (ids.length) {
    R.appendChild(el('<h3 style="margin-top:10px">Saját modellek</h3>'));
    for (const id of ids) {
      const m = S.library[id];
      const row = el(`<div class="lib"><img><b></b><button>Szerkeszt</button><button>✕</button></div>`);
      row.querySelector('img').src = thumb('model:' + id, () => EP.buildModel(m));
      row.querySelector('b').textContent = (m.name || 'Modell') + (m.stretch ? ' 🧱' : '') + (S.editingModel === id ? ' ✎' : '');
      const [eb, xb] = row.querySelectorAll('button');
      eb.onclick = () => editModel(id);
      xb.onclick = () => { if (!confirm(`Törlöd a(z) "${m.name}" modellt? A pályáról is eltűnik.`)) return; delete S.library[id]; for (const r of mapWorld.children.slice()) if (r.userData.type === 'model:' + id) r.removeFromParent(); if (S.editingModel === id) S.editingModel = null; commit(); refreshRight(); refreshLeft(); };
      R.appendChild(row);
    }
  }
}
function btnRow(list) { const b = el('<div class="btns"></div>'); for (const [t, f] of list) { const x = document.createElement('button'); x.textContent = t; x.onclick = f; b.appendChild(x); } return b; }
function saveModel(asNew) {
  const parts = serModel();
  if (!parts.length) { toast('Előbb rakj össze valamit a talapzaton!'); return; }
  let name = $('modelName').value.trim();
  if (!name) { name = 'Modell ' + (Object.keys(S.library).length + 1); $('modelName').value = name; }
  let id = !asNew && S.editingModel ? S.editingModel : 'm' + Date.now().toString(36);
  S.library[id] = { name, stretch: !!S.draftStretch, parts };
  S.editingModel = id;
  delete thumbCache['model:' + id];
  for (const r of mapWorld.children) if (r.userData.type === 'model:' + id) buildInto(r);
  commit(); refreshRight(); refreshLeft();
  toast(`"${name}" elmentve. A pálya szerkesztőben a ⭐ fülön találod.`);
}
function newModel() {
  if (modelWorld.children.length && !confirm('Új modellt kezdesz? A mostani talapzatot kiüríti (a könyvtárba mentett modellek megmaradnak).')) return;
  select(null); clearGroup(modelWorld); S.editingModel = null; S.draftStretch = false; $('modelName').value = ''; commit(); refreshRight();
}
function editModel(id) {
  const m = S.library[id]; if (!m) return;
  select(null); clearGroup(modelWorld);
  for (const pt of m.parts) { const r = makePartObject(pt.g, pt.m, pt.c); r.position.fromArray(pt.p); r.quaternion.fromArray(pt.q); r.scale.fromArray(pt.s); modelWorld.add(r); }
  S.editingModel = id; S.draftStretch = !!m.stretch; $('modelName').value = m.name || '';
  commit(); refreshRight();
}

// ---------------- mód váltás ----------------
function setMode(m) {
  if (S.mode === m) return;
  cancelPlace(); select(null);
  S.mode = m; S.paintMode = false;
  mapCtl.enabled = m === 'map'; modelCtl.enabled = m === 'model';
  tc.camera = cam(); tc.removeFromParent(); scene().add(tc);
  $('modeMap').classList.toggle('on', m === 'map'); $('modeModel').classList.toggle('on', m === 'model');
  $('tSym').style.display = m === 'model' ? '' : 'none';
  applySnap(); refreshLeft(); refreshRight(); refreshHelp();
}
function refreshHelp() {
  let t;
  if (S.place && S.place.kind === 'decal') t = S.erase ? 'RADÍR: kattints / húzd a matricákon  ·  jobb klikk: kilépés' : 'FESTÉS: kattints vagy húzd az egeret a felületen  ·  jobb gomb húzva: kamera  ·  jobb klikk: kilépés';
  else if (S.place) t = 'LERAKÁS: kattints  ·  SHIFT+kattintás: többet rak le  ·  R: forgatás  ·  jobb klikk / ESC: mégse';
  else if (S.paintMode) t = 'ECSET: kattints egy ' + (S.mode === 'map' ? 'falra / padlóra (nyújtható elemre)' : 'alkatrészre') + ', hogy befesd  ·  a színt és az anyagot jobb oldalt választod';
  else t = 'Bal gomb: kijelölés / kamera forgatás  ·  Jobb gomb: eltolás  ·  Görgő: zoom  ·  WASD QE: repülés  ·  G/R/T: mozgat/forgat/méretez  ·  Del: törlés  ·  Ctrl+D: másolat  ·  Ctrl+Z: vissza  ·  F: odanéz';
  $('help').textContent = t;
}
let toastT = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => (t.style.display = 'none'), 3200); }

// ---------------- gombok ----------------
$('modeMap').onclick = () => setMode('map');
$('modeModel').onclick = () => setMode('model');
$('tMove').onclick = () => setTool('translate');
$('tRot').onclick = () => setTool('rotate');
$('tScale').onclick = () => setTool('scale');
$('tSnap').onclick = () => { S.snap = !S.snap; applySnap(); };
$('tSym').onclick = () => { S.sym = !S.sym; $('tSym').classList.toggle('on', S.sym); };
$('bUndo').onclick = undo; $('bRedo').onclick = redo;
$('bNew').onclick = () => {
  if (!confirm('Új, üres pályát kezdesz? (A saját modelljeid megmaradnak. Ha kell a mostani pálya, előbb exportáld!)')) return;
  select(null); cancelPlace(); clearGroup(mapWorld); clearGroup(worldDecals);
  const f = makeMapObject('padlo', Object.assign(defaultParams('padlo'), { w: 12, d: 12 })); f.position.y = -0.2; mapWorld.add(f);
  commit(); refreshRight();
};
$('modelName').onchange = () => commit();
$('bOpen').onclick = () => $('fileIn').click();
$('fileIn').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (data.format !== FORMAT) throw new Error('nem szerkesztő fájl');
    loadAll(data); commit(); toast('Megnyitva: ' + f.name);
  } catch (err) { alert('Ezt a fájlt nem tudom megnyitni: ' + err.message); }
};
function download(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
$('exportBtn').onclick = () => {
  commit();
  const data = serAll(); data.exported = new Date().toISOString();
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  download(`lablobby_palya_${stamp}.json`, new Blob([JSON.stringify(data)], { type: 'application/json' }));
  toast('Letöltve! Ezt a .json fájlt küldd el.');
};
$('bShot').onclick = () => {
  const hide = [tc, selBox, grid1, ...(S.place && S.place.ghost ? [S.place.ghost] : [])]; const vis = hide.map(o => o.visible);
  hide.forEach(o => (o.visible = false));
  renderer.render(scene(), cam());
  const url = canvas.toDataURL('image/png');
  hide.forEach((o, i) => (o.visible = vis[i]));
  fetch(url).then(r => r.blob()).then(b => download(`lablobby_kep_${Date.now()}.png`, b));
};

// ---------------- fő ciklus ----------------
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false);
  for (const c of [mapCam, modelCam]) { c.aspect = w / h; c.updateProjectionMatrix(); }
}
addEventListener('resize', resize); resize();
const clock = new THREE.Clock();
function loop() {
  const dt = Math.min(0.05, clock.getDelta());
  // repülés: W A S D Q E (SHIFT: gyorsabb)
  if (keys.size && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
    const c = cam(), sp = (keys.has('shift') ? 18 : 6) * (S.mode === 'model' ? 0.4 : 1) * dt;
    const fw = V3(); c.getWorldDirection(fw); fw.y = 0; fw.normalize(); const rt = V3().crossVectors(fw, V3(0, 1, 0));
    const mv = V3();
    if (keys.has('w')) mv.add(fw); if (keys.has('s')) mv.sub(fw); if (keys.has('d')) mv.add(rt); if (keys.has('a')) mv.sub(rt);
    if (keys.has('e')) mv.y += 1; if (keys.has('q')) mv.y -= 1;
    if (mv.lengthSq()) { mv.normalize().multiplyScalar(sp); c.position.add(mv); ctl().target.add(mv); }
  }
  ctl().update();
  if (S.sel && selBox.visible) selBox.setFromObject(S.sel);
  renderer.render(scene(), cam());
  requestAnimationFrame(loop);
}

// ---------------- indítás ----------------
let saved = null;
try { saved = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { saved = null; }
if (saved && saved.format === FORMAT) loadAll(saved);
else { starterMap(); refreshLeft(); refreshRight(); }
applySnap(); setTool('translate'); refreshHelp();
commit();
loop();
window.__ed = { S, mapWorld, modelWorld, worldDecals, serAll, loadAll, startPlace, placeNow, select, setMode, commit, undo, redo, mapCam, modelCam, mapCtl, modelCtl, tc, bakeScale, makeMapObject, addDecal, ground };
