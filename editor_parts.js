// ============================================================
//  LAB LOBBY SZERKESZTŐ – anyagok, alkatrészek, a játék tárgyai
// ============================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as TX from './textures.js?v=54';
import { splatTex } from './gamemap.js?v=54';

const rng = TX.rng;
function OA(o, p = {}) { if (p.position) o.position.copy(p.position); if (p.rotation) o.rotation.copy(p.rotation); return o; }
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
function noise(g, w, h, r, n, a, size = 2) { for (let i = 0; i < n; i++) { const v = r() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${r() * a})`; g.fillRect(r() * w, r() * h, size, size); } }
function blot(g, x, y, rad, color, alpha) { const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(${color},${alpha})`); gr.addColorStop(1, `rgba(${color},0)`); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }

// ---------------- SZÍNEK (festő paletta) ----------------
export const COLORS = [
  '#ffffff', '#c9c9c9', '#8a8a8a', '#4a4a4a', '#1c1c1c',
  '#e23b4f', '#ff4d2e', '#ff8a1f', '#ffc21a', '#f2e640', '#a6e04a', '#4fc94a', '#2fbf8f', '#3fb6d9', '#3f7fe0', '#5b4fd9', '#9a4fd9', '#e04fc0', '#ff7aa8',
  '#7a2230', '#8a3a1c', '#8a5a1c', '#8a7420', '#6a7a24', '#2f6a2a', '#1f5a4a', '#1f4a6a', '#2a2f6a', '#4f2a6a', '#e8dcc0', '#b89a6a', '#6a4a2a', '#3a2a1a',
];

// ---------------- ANYAGOK (textúra csempék) ----------------
// tile: hány méterenként ismétlődik a textúra
const TEX = {};
function T(id, make) { return () => (TEX[id] || (TEX[id] = make())); }
export const MATS = [
  { id: 'sima', name: 'Matt', tex: null },
  { id: 'fenyes', name: 'Fényes', tex: null, shiny: true },
  { id: 'beton', name: 'Beton fal', tex: T('beton', () => TX.wallTexture(1)), tile: 2.4 },
  { id: 'beton2', name: 'Beton fal 2', tex: T('beton2', () => TX.wallTexture(21)), tile: 2.4 },
  { id: 'csempe', name: 'Csempe padló', tex: T('csempe', () => TX.floorTexture()), tile: 2.4 },
  { id: 'plafon', name: 'Plafon', tex: T('plafon', () => TX.ceilingTexture()), tile: 2.4 },
  { id: 'fem', name: 'Fémlemez', tile: 1.2, tex: T('fem', () => canvasTex(256, 256, (g, w, h) => { const r = rng(3); g.fillStyle = '#9aa0a3'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y++) { g.fillStyle = `rgba(255,255,255,${r() * 0.08})`; g.fillRect(0, y, w, 1); } g.strokeStyle = 'rgba(40,40,40,.5)'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4); g.fillStyle = '#5d6366'; for (const [x, y] of [[14, 14], [w - 14, 14], [14, h - 14], [w - 14, h - 14]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); } })) },
  { id: 'rozsda', name: 'Rozsdás', tile: 1.2, tex: T('rozsda', () => canvasTex(256, 256, (g, w, h) => { const r = rng(5); g.fillStyle = '#7d6a5a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) blot(g, r() * w, r() * h, 10 + r() * 40, `${120 + r() * 60 | 0},${50 + r() * 30 | 0},20`, 0.5); noise(g, w, h, r, 2500, 0.25); })) },
  { id: 'fa', name: 'Fa deszka', tile: 1.2, tex: T('fa', () => canvasTex(256, 256, (g, w, h) => { const r = rng(7); for (let i = 0; i < 4; i++) { g.fillStyle = `rgb(${130 + r() * 30 | 0},${85 + r() * 20 | 0},${45 + r() * 15 | 0})`; g.fillRect(0, i * 64, w, 64); for (let k = 0; k < 18; k++) { g.strokeStyle = `rgba(60,35,15,${0.15 + r() * 0.2})`; g.lineWidth = 1 + r() * 2; g.beginPath(); const y = i * 64 + r() * 64; g.moveTo(0, y); g.bezierCurveTo(80, y + (r() - 0.5) * 8, 170, y + (r() - 0.5) * 8, w, y); g.stroke(); } g.fillStyle = 'rgba(30,18,8,.8)'; g.fillRect(0, i * 64, w, 3); } })) },
  { id: 'tegla', name: 'Tégla', tile: 1.0, tex: T('tegla', () => canvasTex(256, 256, (g, w, h) => { const r = rng(9); g.fillStyle = '#8e8a80'; g.fillRect(0, 0, w, h); for (let row = 0; row < 8; row++) for (let c = -1; c < 5; c++) { const x = c * 64 + (row % 2) * 32, y = row * 32; g.fillStyle = `rgb(${140 + r() * 40 | 0},${60 + r() * 25 | 0},${45 + r() * 20 | 0})`; g.fillRect(x + 3, y + 3, 58, 26); } noise(g, w, h, r, 1500, 0.2); })) },
  { id: 'hullam', name: 'Hullámlemez', tile: 1.0, tex: T('hullam', () => canvasTex(256, 256, (g, w, h) => { for (let x = 0; x < w; x++) { const v = 150 + Math.sin(x / w * Math.PI * 16) * 50 | 0; g.fillStyle = `rgb(${v},${v + 4},${v + 6})`; g.fillRect(x, 0, 1, h); } noise(g, w, h, rng(11), 1200, 0.2); })) },
  { id: 'racs', name: 'Rács', tile: 0.8, alpha: true, tex: T('racs', () => canvasTex(256, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#3a3d3f'; for (let i = 0; i <= 8; i++) { g.fillRect(i * 32 - 3, 0, 6, h); g.fillRect(0, i * 32 - 3, w, 6); } })) },
  { id: 'hazard', name: 'Sárga-fekete csík', tile: 0.6, tex: T('hazard', () => canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#d9a900'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1a1a'; for (let i = -2; i < 4; i++) { g.beginPath(); g.moveTo(i * 64, 128); g.lineTo(i * 64 + 32, 128); g.lineTo(i * 64 + 160, 0); g.lineTo(i * 64 + 128, 0); g.fill(); } noise(g, w, h, rng(13), 300, 0.3, 3); })) },
  { id: 'ladaA', name: 'Láda (LAB-07)', tile: 1.0, tex: T('ladaA', () => TX.crateTexture(4, 'LAB-07', true)) },
  { id: 'ladaB', name: 'Láda (B-SZINT)', tile: 1.0, tex: T('ladaB', () => TX.crateTexture(14, 'B-SZINT', false)) },
  { id: 'marvany', name: 'Márvány', tile: 1.5, tex: T('marvany', () => canvasTex(256, 256, (g, w, h) => { const r = rng(15); g.fillStyle = '#e4e2dc'; g.fillRect(0, 0, w, h); for (let k = 0; k < 14; k++) { g.strokeStyle = `rgba(90,90,100,${0.1 + r() * 0.3})`; g.lineWidth = 0.5 + r() * 2; g.beginPath(); let x = r() * w, y = 0; g.moveTo(x, y); while (y < h) { x += (r() - 0.5) * 30; y += 10 + r() * 20; g.lineTo(x, y); } g.stroke(); } })) },
  { id: 'kocka', name: 'Kockás csempe', tile: 1.0, tex: T('kocka', () => canvasTex(128, 128, (g) => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#d8d8d2' : '#3c3c3a'; g.fillRect(x * 32, y * 32, 32, 32); } noise(g, 128, 128, rng(17), 500, 0.2); })) },
  { id: 'koszos', name: 'Koszos vakolat', tile: 2.0, tex: T('koszos', () => canvasTex(256, 256, (g, w, h) => { const r = rng(19); g.fillStyle = '#b8b2a2'; g.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) blot(g, r() * w, r() * h, 20 + r() * 60, '70,60,40', 0.25); for (let i = 0; i < 12; i++) { const x = r() * w; const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(60,50,30,.35)'); gr.addColorStop(1, 'rgba(60,50,30,0)'); g.fillStyle = gr; g.fillRect(x, 0, 3 + r() * 8, h * (0.3 + r() * 0.7)); } noise(g, w, h, r, 3000, 0.2); })) },
  { id: 'szovet', name: 'Szövet', tile: 0.5, tex: T('szovet', () => canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#bbb'; g.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 4) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(i, 0, 2, h); g.fillRect(0, i, w, 2); } })) },
  { id: 'pikkely', name: 'Pikkely', tile: 0.6, tex: T('pikkely', () => canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, w, h); for (let row = -1; row < 9; row++) for (let c = -1; c < 9; c++) { const x = c * 16 + (row % 2) * 8, y = row * 14; const gr = g.createRadialGradient(x, y, 2, x, y + 4, 12); gr.addColorStop(0, '#d0d0d0'); gr.addColorStop(1, '#5a5a5a'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, 10, 0, Math.PI); g.fill(); } })) },
  { id: 'uveg', name: 'Üveg', tex: null, glass: true },
  { id: 'vilagit', name: 'Világít', tex: null, glow: true },
];
export const MAT_BY_ID = Object.fromEntries(MATS.map(m => [m.id, m]));
const matCache = new Map();
export function getMat(id = 'sima', col = '#ffffff') {
  const key = id + col;
  if (matCache.has(key)) return matCache.get(key);
  const d = MAT_BY_ID[id] || MATS[0];
  const color = new THREE.Color(col);
  let m;
  if (d.glass) m = new THREE.MeshPhongMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false, shininess: 100, specular: 0xffffff, side: THREE.DoubleSide });
  else if (d.glow) m = new THREE.MeshBasicMaterial({ color });
  else if (d.shiny) m = new THREE.MeshPhongMaterial({ color, shininess: 80, specular: 0x666666 });
  else {
    const map = d.tex ? d.tex() : null;
    m = new THREE.MeshLambertMaterial({ color, map });
    if (d.alpha) { m.alphaTest = 0.5; m.side = THREE.DoubleSide; }
  }
  m.userData.matId = id; m.userData.col = col;
  matCache.set(key, m);
  return m;
}
// a textúra csempe képe (a festő panelhez)
export function matPreview(id) { const d = MAT_BY_ID[id]; return d && d.tex ? d.tex().image : null; }

// világ-méretű UV (doboz vetítés): a textúra nem nyúlik meg, ha a falat hosszabbítod
export function boxUV(geo, tile = 1) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  if (!uv || !n) return geo;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = p.getZ(i) * Math.sign(n.getX(i) || 1); v = p.getY(i); }
    else if (ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else { u = -p.getX(i) * Math.sign(n.getZ(i) || 1); v = p.getY(i); }
    uv.setXY(i, u / tile, v / tile);
  }
  uv.needsUpdate = true;
  return geo;
}

// ---------------- MATRICÁK (festés a falakra) ----------------
export const DECALS = [
  { id: 'blood', name: 'Vér fröccs', size: 0.9 },
  { id: 'hand', name: 'Véres kéznyom', size: 0.8 },
  { id: 'smear', name: 'Vér kenet', size: 1.0, wide: 1.6 },
  { id: 'trail', name: 'Vonszolás nyom', size: 1.2, wide: 2.6 },
  { id: 'scratch', name: 'Karmolás', size: 0.9 },
  { id: 'mold', name: 'Penész', size: 1.2 },
  { id: 'dirt', name: 'Kosz', size: 1.8 },
  { id: 'stain', name: 'Nedves csík', size: 1.4, tall: 2 },
  { id: 'chemG', name: 'Zöld vegyszer', size: 1.2 },
  { id: 'chemY', name: 'Sárga vegyszer', size: 1.2 },
  { id: 'chemP', name: 'Lila vegyszer', size: 1.2 },
  { id: 'puddle', name: 'Tócsa', size: 1.4 },
  { id: 'paper', name: 'Papír', size: 0.32 },
  { id: 'paperT', name: 'Szakadt papír', size: 0.32 },
  { id: 'paperB', name: 'Véres papír', size: 0.32 },
];
export const DECAL_BY_ID = Object.fromEntries(DECALS.map(d => [d.id, d]));
const decalTexCache = new Map();
export function decalTexture(kind, v = 0) {
  const key = kind + v;
  if (decalTexCache.has(key)) return decalTexCache.get(key);
  const seed = 101 + v * 37;
  let t;
  if (kind === 'stain') t = TX.waterStainDecal(5 + v * 10);
  else if (kind === 'puddle') t = TX.puddleDecal(7 + v * 10);
  else t = splatTex(seed, kind);
  decalTexCache.set(key, t);
  return t;
}
const decalMatCache = new Map();
export function decalMaterial(kind, v = 0) {
  const key = kind + v;
  if (decalMatCache.has(key)) return decalMatCache.get(key);
  const t = decalTexture(kind, v);
  let m;
  if (kind === 'puddle') m = new THREE.MeshPhongMaterial({ color: 0x1d2a26, alphaMap: t, transparent: true, opacity: 0.6, shininess: 120, specular: 0xbfd0cc, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  else if (kind === 'stain' || kind.startsWith('chem')) m = new THREE.MeshPhongMaterial({ map: t, transparent: true, shininess: 90, specular: 0x8899aa, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  else m = new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  decalMatCache.set(key, m);
  return m;
}
export function makeDecalMesh(kind, v, size) {
  const d = DECAL_BY_ID[kind] || DECALS[0];
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size * (d.wide || 1), size * (d.tall || 1)), decalMaterial(kind, v));
  m.userData.decal = { k: kind, v, s: size };
  m.renderOrder = 2;
  return m;
}

// ============================================================
//  MODELL ALKATRÉSZEK (a modell készítőhöz)
// ============================================================
const lathe = (pts, seg = 24) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
function extrude(shape, depth, bevel = 0.02) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 16 });
  g.translate(0, 0, -depth / 2); return g;
}
function poly(pts) { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) s.lineTo(p[0], p[1]); s.closePath(); return s; }
function archShape(w, h) { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(-w / 2, h - w / 2); s.absarc(0, h - w / 2, w / 2, Math.PI, 0, true); s.lineTo(w / 2, 0); s.closePath(); return s; }
function gearShape(R, r, n) { const s = new THREE.Shape(); for (let i = 0; i <= n * 4; i++) { const a = i / (n * 4) * Math.PI * 2, rad = (i % 4 < 2) ? R : r; const x = Math.cos(a) * rad, y = Math.sin(a) * rad; if (i === 0) s.moveTo(x, y); else s.lineTo(x, y); } const hole = new THREE.Path(); hole.absarc(0, 0, r * 0.35, 0, Math.PI * 2, true); s.holes.push(hole); return s; }

// minden alkatrész: build(mat, fix) -> Object3D; a festhető hálók userData.paint = true
const P = (geo, rotX = 0) => (mat) => { if (rotX) geo.rotateX(rotX); const m = new THREE.Mesh(geo, mat); m.userData.paint = true; return m; };
function G(...items) { const g = new THREE.Group(); for (const [o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0] of items) { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); } return g; }
const pm = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.userData.paint = true; return m; };
const fm = (geo, mat) => new THREE.Mesh(geo, mat);
const glassM = () => getMat('uveg', '#9fe0ff');
const darkM = () => getMat('sima', '#2a2d2c');
const glowM = (c = '#f4fff6') => getMat('vilagit', c);

export const PART_CATS = [
  { id: 'alap', name: 'Alap formák', icon: '⬛' },
  { id: 'teto', name: 'Tetők', icon: '⛺' },
  { id: 'gep', name: 'Csövek, gépek', icon: '⚙' },
  { id: 'ajto', name: 'Ajtók', icon: '🚪' },
  { id: 'ablak', name: 'Ablakok', icon: '🪟' },
  { id: 'disz', name: 'Díszek', icon: '🚩' },
  { id: 'labor', name: 'Labor', icon: '⚗' },
];
export const PARTS = [
  // --- alap formák ---
  { id: 'kocka', cat: 'alap', name: 'Kocka', b: m => pm(new THREE.BoxGeometry(1, 1, 1), m) },
  { id: 'kerekkocka', cat: 'alap', name: 'Lekerekített kocka', b: m => pm(new RoundedBoxGeometry(1, 1, 1, 4, 0.15), m) },
  { id: 'lap', cat: 'alap', name: 'Lap', b: m => pm(new THREE.BoxGeometry(1, 0.1, 1), m) },
  { id: 'henger', cat: 'alap', name: 'Henger', b: m => pm(new THREE.CylinderGeometry(0.5, 0.5, 1, 28), m) },
  { id: 'hatszog', cat: 'alap', name: 'Hatszög', b: m => pm(new THREE.CylinderGeometry(0.5, 0.5, 1, 6), m) },
  { id: 'nyolcszog', cat: 'alap', name: 'Nyolcszög', b: m => pm(new THREE.CylinderGeometry(0.5, 0.5, 1, 8), m) },
  { id: 'csonkakup', cat: 'alap', name: 'Csonka kúp', b: m => pm(new THREE.CylinderGeometry(0.33, 0.5, 1, 28), m) },
  { id: 'gomb', cat: 'alap', name: 'Gömb', b: m => pm(new THREE.SphereGeometry(0.5, 28, 18), m) },
  { id: 'felgomb', cat: 'alap', name: 'Félgömb', b: m => pm(new THREE.SphereGeometry(0.5, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, -0.25, 0), m) },
  { id: 'kapszula', cat: 'alap', name: 'Kapszula', b: m => pm(new THREE.CapsuleGeometry(0.3, 0.5, 8, 20), m) },
  { id: 'kup', cat: 'alap', name: 'Kúp', b: m => pm(new THREE.ConeGeometry(0.5, 1, 28), m) },
  { id: 'piramis', cat: 'alap', name: 'Piramis', b: m => pm(new THREE.ConeGeometry(0.7, 1, 4).rotateY(Math.PI / 4), m) },
  { id: 'ek', cat: 'alap', name: 'Ék', b: m => pm(extrude(poly([[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5]]), 1, 0), m) },
  { id: 'prizma', cat: 'alap', name: 'Háromszög hasáb', b: m => pm(extrude(poly([[-0.5, -0.5], [0.5, -0.5], [0, 0.5]]), 1, 0), m) },
  { id: 'gyuru', cat: 'alap', name: 'Gyűrű', b: m => pm(new THREE.TorusGeometry(0.4, 0.1, 12, 32).rotateX(Math.PI / 2), m) },
  { id: 'hordoforma', cat: 'alap', name: 'Hordó forma', b: m => pm(lathe([[0, -0.5], [0.4, -0.5], [0.48, -0.25], [0.5, 0], [0.48, 0.25], [0.4, 0.5], [0, 0.5]]), m) },
  // --- tetők ---
  { id: 'lapostetot', cat: 'teto', name: 'Lapos tető', b: m => G([pm(new THREE.BoxGeometry(1.2, 0.08, 1.2), m)], [pm(new THREE.BoxGeometry(1.2, 0.12, 0.08), m), 0, 0.08, 0.56], [pm(new THREE.BoxGeometry(1.2, 0.12, 0.08), m), 0, 0.08, -0.56], [pm(new THREE.BoxGeometry(0.08, 0.12, 1.2), m), 0.56, 0.08, 0], [pm(new THREE.BoxGeometry(0.08, 0.12, 1.2), m), -0.56, 0.08, 0]) },
  { id: 'nyereg', cat: 'teto', name: 'Nyeregtető', b: m => pm(extrude(poly([[-0.65, -0.3], [0.65, -0.3], [0, 0.3]]), 1.2, 0), m) },
  { id: 'kupola', cat: 'teto', name: 'Kupola', b: m => pm(new THREE.SphereGeometry(0.6, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, -0.3, 0), m) },
  { id: 'kuptetot', cat: 'teto', name: 'Kúptető', b: m => pm(new THREE.ConeGeometry(0.65, 0.8, 28), m) },
  { id: 'piramistetot', cat: 'teto', name: 'Piramistető', b: m => pm(new THREE.ConeGeometry(0.85, 0.7, 4).rotateY(Math.PI / 4), m) },
  { id: 'torony', cat: 'teto', name: 'Toronytető', b: m => pm(new THREE.ConeGeometry(0.45, 1.6, 8), m) },
  { id: 'hagyma', cat: 'teto', name: 'Hagymakupola', b: m => pm(lathe([[0, -0.5], [0.4, -0.5], [0.55, -0.2], [0.45, 0.15], [0.15, 0.4], [0, 0.6]]), m) },
  { id: 'lepcsostetot', cat: 'teto', name: 'Lépcsős tető', b: m => G([pm(new THREE.BoxGeometry(1.2, 0.15, 1.2), m), 0, -0.2], [pm(new THREE.BoxGeometry(0.9, 0.15, 0.9), m), 0, -0.05], [pm(new THREE.BoxGeometry(0.6, 0.15, 0.6), m), 0, 0.1], [pm(new THREE.BoxGeometry(0.3, 0.15, 0.3), m), 0, 0.25]) },
  { id: 'bastya', cat: 'teto', name: 'Bástya perem', b: m => { const g = G([pm(new THREE.BoxGeometry(1.2, 0.15, 1.2), m), 0, -0.15]); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const a = i % 2 ? [s * 0.5, 0.05, (i - 1.5) * 0.33] : [(i - 1.5) * 0.33, 0.05, s * 0.5]; g.add(OA(pm(new THREE.BoxGeometry(0.2, 0.25, 0.2), m), { position: new THREE.Vector3(...a) })); } return g; } },
  // --- csövek, gépek ---
  { id: 'cso', cat: 'gep', name: 'Cső', b: m => pm(new THREE.CylinderGeometry(0.12, 0.12, 1, 16), m) },
  { id: 'csokonyok', cat: 'gep', name: 'Cső könyök', b: m => pm(new THREE.TorusGeometry(0.35, 0.12, 12, 16, Math.PI / 2).translate(-0.35, -0.35, 0), m) },
  { id: 'csoT', cat: 'gep', name: 'T cső', b: m => G([pm(new THREE.CylinderGeometry(0.12, 0.12, 1, 16), m)], [pm(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 16), m), 0.25, 0, 0, 0, 0, Math.PI / 2], [pm(new THREE.CylinderGeometry(0.15, 0.15, 0.12, 16), m), 0, 0.45]) },
  { id: 'szelep', cat: 'gep', name: 'Szelep', b: m => G([pm(new THREE.CylinderGeometry(0.12, 0.12, 0.6, 16), m)], [fm(new THREE.CylinderGeometry(0.03, 0.03, 0.25, 8), darkM()), 0, 0.42], [fm(new THREE.TorusGeometry(0.16, 0.025, 8, 24).rotateX(Math.PI / 2), getMat('sima', '#c0392b')), 0, 0.55]) },
  { id: 'kerek', cat: 'gep', name: 'Kerék', b: m => { const g = G([pm(new THREE.TorusGeometry(0.42, 0.08, 10, 28), m)], [pm(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 16).rotateX(Math.PI / 2), m)]); for (let i = 0; i < 6; i++) { const s = pm(new THREE.BoxGeometry(0.05, 0.8, 0.05), m); s.rotation.z = i * Math.PI / 6; g.add(s); } return g; } },
  { id: 'fogaskerek', cat: 'gep', name: 'Fogaskerék', b: m => pm(extrude(gearShape(0.5, 0.4, 12), 0.15, 0.01), m) },
  { id: 'ventilator', cat: 'gep', name: 'Ventilátor', b: m => { const g = G([pm(new THREE.TorusGeometry(0.48, 0.05, 8, 32), m)], [fm(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 16).rotateX(Math.PI / 2), darkM())]); for (let i = 0; i < 4; i++) { const b = pm(new THREE.BoxGeometry(0.16, 0.38, 0.02), m); b.position.set(Math.sin(i * Math.PI / 2) * 0.24, Math.cos(i * Math.PI / 2) * 0.24, 0); b.rotation.set(0, 0.4, -i * Math.PI / 2); g.add(b); } return g; } },
  { id: 'antenna', cat: 'gep', name: 'Antenna', b: m => G([pm(new THREE.CylinderGeometry(0.02, 0.03, 1.2, 8), m), 0, 0.1], [fm(new THREE.SphereGeometry(0.06, 12, 8), glowM('#ff3030')), 0, 0.72], [pm(new THREE.CylinderGeometry(0.12, 0.15, 0.1, 16), m), 0, -0.5]) },
  { id: 'tartaly', cat: 'gep', name: 'Tartály', b: m => G([pm(new THREE.CapsuleGeometry(0.35, 0.7, 8, 20).rotateZ(Math.PI / 2), m)], [fm(new THREE.TorusGeometry(0.36, 0.03, 8, 24).rotateY(Math.PI / 2), darkM()), 0.25], [fm(new THREE.TorusGeometry(0.36, 0.03, 8, 24).rotateY(Math.PI / 2), darkM()), -0.25]) },
  { id: 'kemeny', cat: 'gep', name: 'Kémény', b: m => G([pm(new THREE.CylinderGeometry(0.18, 0.22, 1, 16), m)], [pm(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 16), m), 0, 0.5]) },
  { id: 'csavar', cat: 'gep', name: 'Szegecs', b: m => pm(new THREE.SphereGeometry(0.08, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), m) },
  { id: 'doboz_gep', cat: 'gep', name: 'Gépház', b: m => G([pm(new THREE.BoxGeometry(1, 0.8, 0.6), m)], [fm(new THREE.PlaneGeometry(0.5, 0.25), glowM('#3dff7a')), -0.15, 0.15, 0.301], [fm(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12).rotateX(Math.PI / 2), getMat('sima', '#d42020')), 0.3, 0.15, 0.31], [fm(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12).rotateX(Math.PI / 2), getMat('sima', '#3dbb3d')), 0.3, -0.05, 0.31]) },
  // --- ajtók ---
  { id: 'ajto', cat: 'ajto', name: 'Ajtó', b: m => G([pm(new THREE.BoxGeometry(0.9, 2, 0.08), m), 0, 0], [fm(new THREE.SphereGeometry(0.04, 10, 8), getMat('fenyes', '#d9a531')), 0.35, 0, 0.06]) },
  { id: 'ajtokeret', cat: 'ajto', name: 'Ajtó kerettel', b: m => G([pm(new THREE.BoxGeometry(0.1, 2.1, 0.16), m), -0.5, 0.05], [pm(new THREE.BoxGeometry(0.1, 2.1, 0.16), m), 0.5, 0.05], [pm(new THREE.BoxGeometry(1.1, 0.1, 0.16), m), 0, 1.05], [fm(new THREE.BoxGeometry(0.9, 2, 0.06), getMat('fa', '#ffffff')), 0, 0]) },
  { id: 'boltiv', cat: 'ajto', name: 'Boltíves ajtó', b: m => pm(extrude(archShape(1, 2), 0.1, 0.02).translate(0, -1, 0), m) },
  { id: 'biztonsagi', cat: 'ajto', name: 'Biztonsági ajtó', b: m => G([pm(new THREE.BoxGeometry(1.2, 2.2, 0.1), m)], [fm(new THREE.BoxGeometry(0.14, 2.3, 0.14), getMat('hazard')), -0.67, 0.05], [fm(new THREE.BoxGeometry(0.14, 2.3, 0.14), getMat('hazard')), 0.67, 0.05], [fm(new THREE.BoxGeometry(1.48, 0.14, 0.14), getMat('hazard')), 0, 1.2], [fm(new THREE.BoxGeometry(0.5, 0.3, 0.12), glassM()), 0, 0.5]) },
  { id: 'garazs', cat: 'ajto', name: 'Redőny', b: m => pm(boxUV(new THREE.BoxGeometry(2, 2, 0.08), 1), m) },
  { id: 'racsajto', cat: 'ajto', name: 'Rácsos ajtó', b: m => { const g = G([pm(new THREE.BoxGeometry(1, 0.08, 0.08), m), 0, 1], [pm(new THREE.BoxGeometry(1, 0.08, 0.08), m), 0, -1]); for (let i = 0; i < 6; i++) g.add(OA(pm(new THREE.CylinderGeometry(0.025, 0.025, 2, 8), m), { position: new THREE.Vector3(-0.45 + i * 0.18, 0, 0) })); return g; } },
  // --- ablakok ---
  { id: 'ablak', cat: 'ablak', name: 'Ablak', b: m => G([pm(new THREE.BoxGeometry(1, 0.08, 0.12), m), 0, 0.5], [pm(new THREE.BoxGeometry(1, 0.08, 0.12), m), 0, -0.5], [pm(new THREE.BoxGeometry(0.08, 1, 0.12), m), 0.5], [pm(new THREE.BoxGeometry(0.08, 1, 0.12), m), -0.5], [pm(new THREE.BoxGeometry(0.05, 1, 0.08), m)], [fm(new THREE.PlaneGeometry(1, 1), glassM())]) },
  { id: 'kerekablak', cat: 'ablak', name: 'Kerek ablak', b: m => G([pm(new THREE.TorusGeometry(0.45, 0.07, 10, 32), m)], [fm(new THREE.CircleGeometry(0.45, 32), glassM())]) },
  { id: 'ivesablak', cat: 'ablak', name: 'Íves ablak', b: m => { const sh = archShape(0.9, 1.4); const hole = new THREE.Path(); hole.moveTo(-0.37, 0.08); hole.lineTo(-0.37, 1.4 - 0.45); hole.absarc(0, 1.4 - 0.45, 0.37, Math.PI, 0, true); hole.lineTo(0.37, 0.08); hole.closePath(); sh.holes.push(hole); return G([pm(extrude(sh, 0.1, 0.01).translate(0, -0.7, 0), m)], [fm(new THREE.ShapeGeometry(archShape(0.8, 1.35)).translate(0, -0.68, 0), glassM())]); } },
  { id: 'racsablak', cat: 'ablak', name: 'Rácsos ablak', b: m => { const g = G([fm(new THREE.PlaneGeometry(1, 1), glassM())]); for (let i = 0; i < 5; i++) { g.add(OA(pm(new THREE.BoxGeometry(0.04, 1, 0.04), m), { position: new THREE.Vector3(-0.4 + i * 0.2, 0, 0.04) })); g.add(OA(pm(new THREE.BoxGeometry(1, 0.04, 0.04), m), { position: new THREE.Vector3(0, -0.4 + i * 0.2, 0.04) })); } return g; } },
  { id: 'kemlelo', cat: 'ablak', name: 'Kémlelő', b: m => G([pm(new THREE.BoxGeometry(0.6, 0.3, 0.1), m)], [fm(new THREE.PlaneGeometry(0.46, 0.18), glassM()), 0, 0, 0.051]) },
  // --- díszek ---
  { id: 'lampa', cat: 'disz', name: 'Lámpa', b: m => G([pm(new THREE.BoxGeometry(1.4, 0.08, 0.45), m)], [fm(new THREE.BoxGeometry(1.3, 0.02, 0.36), glowM()), 0, -0.05]) },
  { id: 'gombdisz', cat: 'disz', name: 'Gomb', b: m => G([pm(new THREE.BoxGeometry(0.3, 0.3, 0.06), m)], [fm(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 16).rotateX(Math.PI / 2), getMat('sima', '#d42020')), 0, 0, 0.05]) },
  { id: 'kijelzo', cat: 'disz', name: 'Kijelző', b: m => G([pm(new THREE.BoxGeometry(0.8, 0.5, 0.08), m)], [fm(new THREE.PlaneGeometry(0.68, 0.38), glowM('#3dff7a')), 0, 0, 0.041]) },
  { id: 'zaszlo', cat: 'disz', name: 'Zászló', b: m => G([fm(new THREE.CylinderGeometry(0.02, 0.02, 1.4, 8), darkM()), 0, 0], [pm(new THREE.BoxGeometry(0.6, 0.4, 0.01), m), 0.3, 0.45]) },
  { id: 'tuske', cat: 'disz', name: 'Tüske', b: m => pm(new THREE.ConeGeometry(0.08, 0.4, 10), m) },
  { id: 'szarv', cat: 'disz', name: 'Szarv', b: m => pm(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(0.1, 0, 0), new THREE.Vector3(0.25, 0.2, 0), new THREE.Vector3(0.45, 0.25, 0)]), 16, 0.06, 8), m) },
  { id: 'letra', cat: 'disz', name: 'Létra', b: m => { const g = G([pm(new THREE.BoxGeometry(0.05, 2, 0.05), m), -0.22], [pm(new THREE.BoxGeometry(0.05, 2, 0.05), m), 0.22]); for (let i = 0; i < 7; i++) g.add(OA(pm(new THREE.CylinderGeometry(0.02, 0.02, 0.44, 8).rotateZ(Math.PI / 2), m), { position: new THREE.Vector3(0, -0.85 + i * 0.28, 0) })); return g; } },
  { id: 'korlatdisz', cat: 'disz', name: 'Korlát', b: m => { const g = G([pm(new THREE.BoxGeometry(1.2, 0.05, 0.05), m), 0, 0.5]); for (let i = 0; i < 4; i++) g.add(OA(pm(new THREE.CylinderGeometry(0.025, 0.025, 1, 8), m), { position: new THREE.Vector3(-0.55 + i * 0.367, 0, 0) })); return g; } },
  { id: 'kabeldisz', cat: 'disz', name: 'Kábel', b: m => pm(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.5, 0.3, 0), new THREE.Vector3(-0.2, -0.2, 0.05), new THREE.Vector3(0.2, -0.25, -0.05), new THREE.Vector3(0.5, 0.3, 0)]), 24, 0.025, 6), m) },
  { id: 'tablalap', cat: 'disz', name: 'Tábla lap', b: m => pm(new THREE.BoxGeometry(0.8, 0.6, 0.03), m) },
  // --- labor ---
  { id: 'lombik', cat: 'labor', name: 'Lombik', b: m => G([fm(lathe([[0, 0], [0.12, 0], [0.13, 0.08], [0.05, 0.22], [0.04, 0.35], [0.045, 0.36]], 16), glassM()), 0, -0.18], [pm(lathe([[0, 0], [0.11, 0], [0.12, 0.07], [0.07, 0.15], [0, 0.15]], 16), m), 0, -0.175]) },
  { id: 'kemcso', cat: 'labor', name: 'Kémcső', b: m => G([fm(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 12), glassM())], [pm(new THREE.CylinderGeometry(0.026, 0.026, 0.15, 12), m), 0, -0.07]) },
  { id: 'mintatartaly', cat: 'labor', name: 'Minta tartály', b: m => G([fm(new THREE.CylinderGeometry(0.55, 0.55, 2.4, 24), glassM())], [pm(new THREE.CylinderGeometry(0.5, 0.5, 2.0, 24), m), 0, -0.15], [fm(new THREE.CylinderGeometry(0.62, 0.62, 0.25, 24), darkM()), 0, -1.2], [fm(new THREE.CylinderGeometry(0.62, 0.62, 0.25, 24), darkM()), 0, 1.2]) },
  { id: 'hazardjel', cat: 'labor', name: 'Veszély jel', b: m => pm(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 3).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), m) },
];
export const PART_BY_ID = Object.fromEntries(PARTS.map(p => [p.id, p]));
// alapértelmezett szín egyes alkatrészeknél
const PART_DEF = { lombik: ['vilagit', '#2bd96b'], kemcso: ['vilagit', '#3fc4ff'], mintatartaly: ['vilagit', '#2bd96b'], hazardjel: ['hazard', '#ffffff'], garazs: ['hullam', '#ffffff'], lampa: ['sima', '#353a36'] };
export function partDefault(id) { return PART_DEF[id] || ['sima', '#d8d8d8']; }
export function buildPart(id, matId, col) {
  const d = PART_BY_ID[id] || PARTS[0];
  const o = d.b(getMat(matId, col));
  o.traverse(c => { if (c.isMesh && c.userData.paint && MAT_BY_ID[matId]?.tex) boxUV(c.geometry, (MAT_BY_ID[matId].tile || 1) * 0.5); });
  return o;
}

// ============================================================
//  A JÁTÉK TÁRGYAI (pálya szerkesztőhöz)
//  minden tárgy talppontja: alul középen (y = 0 a padló)
//  dims: nyújtható (vastagítható) méretek, különben csak egyben nagyítható
// ============================================================
export const MAP_CATS = [
  { id: 'epit', name: 'Építés (nyújtható)', icon: '🧱' },
  { id: 'targy', name: 'Bútorok, tárgyak', icon: '📦' },
  { id: 'tech', name: 'Lámpák, gépek', icon: '💡' },
  { id: 'tabla', name: 'Táblák', icon: '⚠' },
  { id: 'jel', name: 'Kezdőpontok', icon: '📍' },
  { id: 'sajat', name: 'Saját modellek', icon: '⭐' },
  { id: 'festes', name: 'Festés (vér, kosz)', icon: '🖌' },
];
const MG = {
  dark: () => getMat('sima', '#353a36'), metal: () => getMat('sima', '#7f8781'), rusty: () => getMat('sima', '#6d5a48'),
  pipe: () => getMat('fenyes', '#2c5e41'), pipeGrey: () => getMat('fenyes', '#666d6a'), lamp: () => glowM('#f4fff6'), red: () => glowM('#ff2a2a'), green: () => glowM('#3dff7a'),
  wood: () => getMat('sima', '#5e3520'), table: () => getMat('fenyes', '#d9dbd8'), beige: () => getMat('sima', '#c9c0a6'), glass: () => glassM(), liquid: () => getMat('vilagit', '#2bd96b'),
  cable: () => getMat('sima', '#1b1d1c'), hazard: () => getMat('hazard'), paper: () => getMat('sima', '#e6e2d4'),
};
function bx(w, h, d, x, y, z, mat, tile) { const geo = new THREE.BoxGeometry(w, h, d); if (tile) boxUV(geo, tile); const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; }
function cy(r, h, x, y, z, mat, axis = 'y', seg = 16, r2 = r) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r2, h, seg), mat); m.position.set(x, y, z); if (axis === 'x') m.rotation.z = Math.PI / 2; if (axis === 'z') m.rotation.x = Math.PI / 2; return m; }
function grp(...ms) { const g = new THREE.Group(); for (const m of ms) g.add(m); return g; }
const tileOf = id => (MAT_BY_ID[id] && MAT_BY_ID[id].tile) || 1;
function paintable(o) { o.traverse(c => { if (c.isMesh) c.userData.paint = true; }); return o; }
function wedgeGeo(w, h, d) {
  // rámpa: hátul magas, elöl (+z) a földön
  const s = poly([[-d / 2, 0], [d / 2, 0], [-d / 2, h]]);
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  g.translate(0, 0, -w / 2); g.rotateY(-Math.PI / 2);
  g.computeVertexNormals(); return g;
}
const signTexCache = new Map();
function signTex(a, b) { const k = a + '|' + b; if (!signTexCache.has(k)) signTexCache.set(k, TX.warningSign(a, b)); return signTexCache.get(k); }
function neonTex(text) {
  return canvasTex(512, 128, (g) => { g.fillStyle = '#1b201d'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#3dff7a'; g.lineWidth = 6; g.strokeRect(6, 6, 500, 116); g.fillStyle = '#3dff7a'; let fs = 72; g.font = `bold ${fs}px monospace`; while (g.measureText(text).width > 470 && fs > 20) { fs -= 4; g.font = `bold ${fs}px monospace`; } g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 68); const r = rng(3); for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(20,25,20,${r() * 0.6})`; g.fillRect(r() * 512, r() * 128, 3, 3); } });
}
function papersGroup(seed = 1) {
  const g = new THREE.Group(); const r = rng(seed);
  for (let i = 0; i < 7; i++) { const k = ['paper', 'paperT', 'paperB'][Math.floor(r() * 3)]; const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), decalMaterial(k, Math.floor(r() * 3))); m.rotation.set(-Math.PI / 2, 0, r() * 6.28); m.position.set((r() - 0.5) * 0.9, 0.004 + i * 0.001, (r() - 0.5) * 0.9); g.add(m); }
  return g;
}

export const MAP_ITEMS = [
  // ---------- ÉPÍTÉS (nyújtható / vastagítható) ----------
  { id: 'fal', cat: 'epit', name: 'Fal', dims: { w: 4, h: 3, d: 0.2 }, mat: 'beton', b: p => paintable(grp(bx(p.w, p.h, p.d, 0, p.h / 2, 0, getMat(p.mat, p.col), tileOf(p.mat)))) },
  { id: 'padlo', cat: 'epit', name: 'Padló', dims: { w: 4, h: 0.2, d: 4 }, mat: 'csempe', b: p => paintable(grp(bx(p.w, p.h, p.d, 0, p.h / 2, 0, getMat(p.mat, p.col), tileOf(p.mat)))) },
  { id: 'plafon', cat: 'epit', name: 'Plafon', dims: { w: 4, h: 0.2, d: 4 }, mat: 'plafon', b: p => paintable(grp(bx(p.w, p.h, p.d, 0, p.h / 2, 0, getMat(p.mat, p.col), tileOf(p.mat)))) },
  { id: 'doboz', cat: 'epit', name: 'Hasáb (bármire)', dims: { w: 1, h: 1, d: 1 }, mat: 'sima', col: '#9a9e9c', b: p => paintable(grp(bx(p.w, p.h, p.d, 0, p.h / 2, 0, getMat(p.mat, p.col), tileOf(p.mat)))) },
  { id: 'emelveny', cat: 'epit', name: 'Fém emelvény', dims: { w: 2.8, h: 0.2, d: 4 }, mat: 'fem', b: p => paintable(grp(bx(p.w, p.h, p.d, 0, p.h / 2, 0, getMat(p.mat, p.col), tileOf(p.mat)))) },
  { id: 'rampa', cat: 'epit', name: 'Rámpa', dims: { w: 1.2, h: 1.2, d: 3 }, mat: 'fa', b: p => { const m = new THREE.Mesh(boxUV(wedgeGeo(p.w, p.h, p.d), tileOf(p.mat)), getMat(p.mat, p.col)); m.userData.paint = true; const e = bx(p.w, 0.03, 0.12, 0, 0.015, p.d / 2 - 0.06, MG.hazard()); return grp(m, e); } },
  { id: 'lepcso', cat: 'epit', name: 'Lépcső', dims: { w: 1.2, h: 1.5, d: 2.4 }, mat: 'beton', b: p => { const n = Math.max(2, Math.round(p.h / 0.25)), g = new THREE.Group(); for (let i = 0; i < n; i++) { const hh = p.h * (i + 1) / n, dd = p.d / n; const m = bx(p.w, hh, dd, 0, hh / 2, p.d / 2 - dd * (i + 0.5), getMat(p.mat, p.col), tileOf(p.mat)); m.userData.paint = true; g.add(m); } return g; } },
  { id: 'oszlop', cat: 'epit', name: 'Oszlop (csíkos talp)', dims: { w: 0.6, h: 3, d: 0.6 }, mat: 'beton', b: p => { const a = bx(p.w, p.h, p.d, 0, p.h / 2, 0, getMat(p.mat, p.col), tileOf(p.mat)); a.userData.paint = true; return grp(a, bx(p.w + 0.02, Math.min(0.5, p.h / 3), p.d + 0.02, 0, Math.min(0.5, p.h / 3) / 2, 0, MG.hazard(), 0.6)); } },
  { id: 'gerenda', cat: 'epit', name: 'Gerenda', dims: { w: 3, h: 0.25, d: 0.25 }, mat: 'sima', col: '#353a36', b: p => paintable(grp(bx(p.w, p.h, p.d, 0, p.h / 2, 0, getMat(p.mat, p.col), tileOf(p.mat)))) },
  { id: 'uvegfal', cat: 'epit', name: 'Üvegfal', dims: { w: 2, h: 2.4, d: 0.06 }, b: p => { const f = 0.06; return grp(bx(p.w - 2 * f, p.h - 2 * f, p.d, 0, p.h / 2, 0, MG.glass()), bx(p.w, f, p.d + 0.02, 0, f / 2, 0, MG.dark()), bx(p.w, f, p.d + 0.02, 0, p.h - f / 2, 0, MG.dark()), bx(f, p.h, p.d + 0.02, -p.w / 2 + f / 2, p.h / 2, 0, MG.dark()), bx(f, p.h, p.d + 0.02, p.w / 2 - f / 2, p.h / 2, 0, MG.dark())); } },
  { id: 'racsfal', cat: 'epit', name: 'Rácsfal', dims: { w: 2, h: 2, d: 0.05 }, b: p => { const f = 0.06; return grp(bx(p.w - f, p.h - f, p.d * 0.5, 0, p.h / 2, 0, getMat('racs'), 0.8), bx(p.w, f, p.d + 0.02, 0, f / 2, 0, MG.dark()), bx(p.w, f, p.d + 0.02, 0, p.h - f / 2, 0, MG.dark()), bx(f, p.h, p.d + 0.02, -p.w / 2 + f / 2, p.h / 2, 0, MG.dark()), bx(f, p.h, p.d + 0.02, p.w / 2 - f / 2, p.h / 2, 0, MG.dark())); } },
  { id: 'korlat', cat: 'epit', name: 'Korlát', dims: { w: 3, h: 1, d: 0.06 }, b: p => { const g = grp(bx(p.w, 0.06, 0.06, 0, p.h, 0, MG.hazard(), 0.6), bx(p.w, 0.04, 0.04, 0, p.h / 2, 0, MG.dark())); const n = Math.max(2, Math.round(p.w / 1.1) + 1); for (let i = 0; i < n; i++) g.add(cy(0.04, p.h, -p.w / 2 + i * p.w / (n - 1), p.h / 2, 0, MG.dark())); return g; } },
  { id: 'cso', cat: 'epit', name: 'Cső', dims: { w: 4, d: 0.24 }, mat: 'fenyes', col: '#2c5e41', b: p => { const m = cy(p.d / 2, p.w, 0, p.d / 2, 0, getMat(p.mat, p.col), 'x', 16); m.userData.paint = true; const g = grp(m); const n = Math.max(1, Math.floor(p.w / 2)); for (let i = 0; i <= n; i++) g.add(cy(p.d / 2 + 0.015, 0.08, -p.w / 2 + 0.1 + i * (p.w - 0.2) / n, p.d / 2, 0, MG.dark(), 'x', 16)); return g; } },
  { id: 'henger', cat: 'epit', name: 'Henger', dims: { w: 1, h: 1 }, mat: 'sima', col: '#9a9e9c', b: p => paintable(grp(cy(p.w / 2, p.h, 0, p.h / 2, 0, getMat(p.mat, p.col), 'y', 28))) },
  { id: 'hazardcsik', cat: 'epit', name: 'Csíkos szegély', dims: { w: 2, h: 0.15, d: 0.04 }, b: p => grp(bx(p.w, p.h, p.d, 0, p.h / 2, 0, MG.hazard(), 0.6)) },
  // ---------- TÁRGYAK (csak egyben nagyítható) ----------
  { id: 'ladaA', cat: 'targy', name: 'Láda LAB-07', b: () => grp(bx(1, 1, 1, 0, 0.5, 0, getMat('ladaA'))) },
  { id: 'ladaB', cat: 'targy', name: 'Láda B-SZINT', b: () => grp(bx(1, 1, 1, 0, 0.5, 0, getMat('ladaB'))) },
  { id: 'ladaC', cat: 'targy', name: 'Magas láda', b: () => grp(bx(1, 2, 1, 0, 1, 0, new THREE.MeshLambertMaterial({ map: TEX.ladaC || (TEX.ladaC = TX.crateTexture(24, 'MINTA 13', true)) }))) },
  { id: 'gyogylada', cat: 'targy', name: 'Gyógyszeres láda', b: () => { const st = getMat('sima', '#6d7180'), rim = getMat('fa', '#c08a50'), gold = getMat('fenyes', '#d9a531'); const g = grp(bx(1, 0.45, 0.6, 0, 0.225, 0, st), bx(1.02, 0.05, 0.62, 0, 0.475, 0, rim), bx(1.0, 0.2, 0.6, 0, 0.6, 0, st), bx(0.12, 0.08, 0.04, 0, 0.47, 0.31, gold)); for (const x of [-0.5, 0.5]) for (const z of [-0.3, 0.3]) g.add(OA(new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.05, 4), gold), { position: new THREE.Vector3(x, 0.72, z) })); return g; } },
  { id: 'iratszekreny', cat: 'targy', name: 'Iratszekrény (nyitott fiók)', b: () => { const body = getMat('sima', '#5f6866'), fr = getMat('sima', '#6f7876'), hd = getMat('fenyes', '#c9cdd0'); const g = grp(bx(0.9, 1.3, 0.55, 0, 0.65, 0, body)); for (let i = 0; i < 4; i++) { const y = 0.18 + i * 0.31, open = i === 1; const z = open ? 0.33 : 0.285; g.add(bx(0.8, 0.27, 0.03, 0, y, z, fr), bx(0.2, 0.03, 0.03, 0, y + 0.04, z + 0.025, hd)); if (open) { g.add(bx(0.76, 0.22, 0.4, 0, y - 0.01, z - 0.2, fr)); g.add(bx(0.66, 0.12, 0.3, 0, y + 0.03, z - 0.2, MG.paper())); } } return g; } },
  { id: 'laborasztal', cat: 'targy', name: 'Labor asztal', b: () => grp(bx(2.4, 0.08, 1.0, 0, 0.7, 0, MG.table()), bx(2.2, 0.66, 0.9, 0, 0.33, 0, MG.metal()), bx(2.2, 0.04, 0.02, 0, 0.5, 0.46, MG.dark()), cy(0.06, 0.22, -0.6, 0.85, 0, MG.liquid()), cy(0.05, 0.3, -0.3, 0.89, 0.2, MG.glass()), cy(0.07, 0.18, 0.5, 0.83, -0.1, getMat('vilagit', '#3fc4ff')), OA(cy(0.05, 0.28, 0.85, 0.79, 0.2, MG.glass()), { rotation: new THREE.Euler(0, 0, Math.PI / 2) })) },
  { id: 'iroasztal', cat: 'targy', name: 'Íróasztal + monitor', b: () => { const g = grp(bx(2.4, 0.55, 0.95, 0, 0.275, 0, MG.wood()), bx(2.44, 0.04, 0.99, 0, 0.57, 0, getMat('sima', '#744327'))); const mon = grp(bx(1.1, 0.76, 0.14, 0, 0.48, 0, MG.beige()), bx(0.8, 0.55, 0.25, 0, 0.48, -0.17, MG.beige()), bx(0.3, 0.1, 0.25, 0, 0.05, 0, MG.beige()), OA(new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.6), getMat('vilagit', '#14361d')), { position: new THREE.Vector3(0, 0.5, 0.071) })); mon.position.set(0, 0.59, -0.2); mon.rotation.x = -0.12; g.add(mon, bx(1.2, 0.04, 0.46, 0, 0.61, 0.24, MG.beige())); return g; } },
  { id: 'polc', cat: 'targy', name: 'Polc lombikokkal', b: () => { const g = grp(bx(2.5, 0.06, 0.5, 0, 1.5, 0, MG.metal()), bx(2.5, 0.06, 0.5, 0, 2.3, 0, MG.metal())); for (let i = 0; i < 5; i++) g.add(cy(0.08, 0.3, -1 + i * 0.5, 1.68, 0, i % 2 ? MG.liquid() : MG.glass())); return g; } },
  { id: 'tartaly', cat: 'targy', name: 'Minta tartály', b: () => grp(cy(0.55, 2.6, 0, 1.3, 0, MG.glass(), 'y', 20), cy(0.5, 2.0, 0, 1.05, 0, MG.liquid(), 'y', 20), cy(0.62, 0.25, 0, 0.12, 0, MG.dark(), 'y', 20), cy(0.62, 0.25, 0, 2.65, 0, MG.dark(), 'y', 20)) },
  { id: 'hordo', cat: 'targy', name: 'Vegyszeres hordó', b: () => { const y = getMat('fenyes', '#c9a21a'); const g = grp(cy(0.3, 0.9, 0, 0.45, 0, y, 'y', 24)); for (const h of [0.15, 0.45, 0.75]) g.add(cy(0.31, 0.04, 0, h, 0, MG.dark(), 'y', 24)); const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.22), new THREE.MeshLambertMaterial({ map: signTex('VESZÉLY', 'GROX RAKÉTA\nÜZEMANYAG') })); lab.position.set(0, 0.5, 0.305); g.add(lab); return g; } },
  { id: 'lombik', cat: 'targy', name: 'Lombik', b: () => grp(OA(new THREE.Mesh(lathe([[0, 0], [0.12, 0], [0.13, 0.08], [0.05, 0.22], [0.04, 0.35]], 16), MG.glass())), OA(new THREE.Mesh(lathe([[0, 0.005], [0.11, 0.005], [0.12, 0.07], [0.07, 0.15], [0, 0.15]], 16), MG.liquid()))) },
  { id: 'revolver', cat: 'targy', name: 'Revolver', b: () => { const st = getMat('fenyes', '#3a3d42'), wd = getMat('sima', '#6a3d1e'); const g = grp(cy(0.012, 0.16, 0.09, 0.05, 0, st, 'x', 12), cy(0.028, 0.05, 0, 0.05, 0, st, 'x', 6), bx(0.06, 0.04, 0.03, -0.02, 0.05, 0, st), OA(bx(0.03, 0.09, 0.028, -0.06, 0.0, 0, wd), { rotation: new THREE.Euler(0, 0, 0.35) })); g.position.y = 0.05; return grp(g); } },
  { id: 'papirok', cat: 'targy', name: 'Szétszórt papírok', b: () => papersGroup(5) },
  { id: 'kabel', cat: 'targy', name: 'Kábel a földön', b: () => grp(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.8, 0.02, 0], [-0.4, 0.02, 0.3], [0, 0.02, -0.1], [0.4, 0.02, 0.25], [0.8, 0.02, -0.2]].map(a => new THREE.Vector3(...a))), 40, 0.02, 6), MG.cable())) },
  { id: 'pirula', cat: 'targy', name: 'Pirula', b: () => { const pu = getMat('sima', '#6b3f8f'), bl = getMat('vilagit', '#4f86e8'); const g = grp(cy(0.05, 0.022, 0, 0.011, 0, pu, 'y', 24)); g.add(OA(new THREE.Mesh(new THREE.SphereGeometry(0.017, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), bl), { position: new THREE.Vector3(0, 0.022, 0) })); return g; } },
  // ---------- LÁMPÁK, GÉPEK ----------
  { id: 'lampa', cat: 'tech', name: 'Mennyezeti lámpa', light: true, b: () => grp(bx(1.4, 0.08, 0.45, 0, -0.04, 0, MG.dark()), bx(1.3, 0.02, 0.36, 0, -0.09, 0, MG.lamp())) },
  { id: 'riaszto', cat: 'tech', name: 'Piros riasztó lámpa', b: () => grp(bx(0.5, 0.5, 0.12, 0, 0.25, 0, MG.dark()), bx(0.38, 0.38, 0.06, 0, 0.25, 0.08, MG.red())) },
  { id: 'szellozo', cat: 'tech', name: 'Szellőző', b: () => grp(OA(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.6), new THREE.MeshLambertMaterial({ map: TEX.vent || (TEX.vent = TX.ventTexture()) })), { position: new THREE.Vector3(0, 0.3, 0.012) })) },
  { id: 'gomb', cat: 'tech', name: 'Nyomógomb', b: () => grp(bx(0.3, 0.3, 0.06, 0, 0.15, 0.03, MG.dark()), cy(0.08, 0.06, 0, 0.15, 0.08, getMat('fenyes', '#d42020'), 'z', 20)) },
  { id: 'ajto', cat: 'tech', name: 'Biztonsági ajtó', b: () => grp(bx(0.35, 3.4, 0.15, -1.6, 1.7, 0, MG.hazard(), 0.6), bx(0.35, 3.4, 0.15, 1.6, 1.7, 0, MG.hazard(), 0.6), bx(3.55, 0.35, 0.15, 0, 3.5, 0, MG.hazard(), 0.6), bx(2.9, 3.3, 0.1, 0, 1.65, 0, MG.metal()), bx(2.9, 0.08, 0.12, 0, 1.65, 0.02, MG.dark()), bx(0.8, 0.5, 0.12, 0, 2.4, 0, MG.glass())) },
  { id: 'szelep', cat: 'tech', name: 'Rozsdás szelep', b: () => grp(cy(0.18, 0.12, 0, 0.3, 0, MG.rusty(), 'z', 8), cy(0.12, 0.6, 0, 0.3, 0, MG.pipe(), 'x', 16)) },
  { id: 'gepterem', cat: 'tech', name: 'Számítógép szekrény', b: () => { const g = grp(bx(0.8, 2, 0.7, 0, 1, 0, getMat('sima', '#2e3236'))); for (let i = 0; i < 6; i++) g.add(bx(0.66, 0.2, 0.02, 0, 0.3 + i * 0.28, 0.355, getMat('sima', '#1c1f22')), bx(0.04, 0.04, 0.02, 0.25, 0.3 + i * 0.28, 0.37, i % 2 ? MG.green() : MG.red())); return g; } },
  // ---------- TÁBLÁK ----------
  { id: 'tabla_bio', cat: 'tabla', name: 'VESZÉLY – Biológiai', text: ['VESZÉLY', 'BIOLÓGIAI ANYAG'], b: p => signMesh(p) },
  { id: 'tabla_nuk', cat: 'tabla', name: 'VESZÉLY – Nukleáris', text: ['VESZÉLY', 'NUKLEÁRIS SUGÁR-\nFERTŐZŐ ANYAG'], b: p => signMesh(p) },
  { id: 'tabla_grox', cat: 'tabla', name: 'VESZÉLY – Grox', text: ['VESZÉLY', 'GROX RAKÉTA\nÜZEMANYAG'], b: p => signMesh(p) },
  { id: 'tabla_tilos', cat: 'tabla', name: 'TILOS BELÉPNI', text: ['TILOS', 'BELÉPNI'], b: p => signMesh(p) },
  { id: 'tabla_sajat', cat: 'tabla', name: 'Saját szöveg tábla', text: ['FIGYELEM', 'ÍRD IDE A SZÖVEGET'], b: p => signMesh(p) },
  { id: 'neon', cat: 'tabla', name: 'Zöld felirat (LAB LOBBY)', text: ['LAB LOBBY'], b: p => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: neonTex((p.text && p.text[0]) || 'LAB LOBBY') })); m.position.set(0, 0.3, 0.012); return grp(m); } },
  // ---------- KEZDŐPONTOK ----------
  { id: 'spawn', cat: 'jel', name: 'Játékos kezdőpont', b: () => markerMesh('#3dff7a', 'J') },
  { id: 'spawn_szorny', cat: 'jel', name: 'Szörny kezdőpont', b: () => markerMesh('#ff3b3b', 'SZ') },
  { id: 'lada_hely', cat: 'jel', name: 'Gyógyszeres láda helye', b: () => markerMesh('#ffc21a', 'L') },
];
function signMesh(p) {
  const t = p.text || ['VESZÉLY', ''];
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.75), new THREE.MeshLambertMaterial({ map: signTex(t[0] || '', t[1] || '') }));
  m.position.set(0, 0.375, 0.012);
  return grp(m);
}
function markerMesh(col, letter) {
  const c = new THREE.Color(col);
  const g = grp(cy(0.4, 0.04, 0, 0.02, 0, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.6 }), 'y', 24));
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.4, 12), new THREE.MeshBasicMaterial({ color: c })); cone.rotation.x = Math.PI / 2; cone.position.set(0, 0.3, 0.25); g.add(cone);
  const lt = canvasTex(128, 128, (g2) => { g2.fillStyle = col; g2.beginPath(); g2.arc(64, 64, 60, 0, 7); g2.fill(); g2.fillStyle = '#000'; g2.font = 'bold 60px sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText(letter, 64, 68); });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: lt })); s.scale.set(0.5, 0.5, 1); s.position.y = 1.2; g.add(s);
  g.add(cy(0.02, 1.0, 0, 0.5, 0, new THREE.MeshBasicMaterial({ color: c })));
  g.userData.marker = true;
  return g;
}
export const MAP_BY_ID = Object.fromEntries(MAP_ITEMS.map(i => [i.id, i]));

// saját modell felépítése a részeiből
export function buildModel(model) {
  const g = new THREE.Group();
  for (const pt of model.parts || []) {
    const o = buildPart(pt.g, pt.m, pt.c);
    o.position.fromArray(pt.p); o.quaternion.fromArray(pt.q); o.scale.fromArray(pt.s);
    g.add(o);
  }
  return g;
}
