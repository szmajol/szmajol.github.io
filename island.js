// ============================================================
//  (v79) SZIGETEK – az új SURVIVAL mód pályája
//  - 7 sziget (6 nagy + 1 kicsi) hidakkal összekötve, körülötte tenger
//  - 3 egyforma romos templom (SAFE ZONE), 2 nyitott bánya (kőfejtő)
//  - fák, bokrok, kövek, kavicsok, vas / sulfur / szén érc (ezek a "nodes" lista, mindenkinél ugyanott)
//  - a talaj ütközése: a játék a fej / kéz körül apró "lépcsőfok" dobozokat kér (terrainBoxes), mint a rámpáknál
// ============================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const ISL_O = new THREE.Vector3(1500, 0, 0);       // a világ közepe (messze minden mástól)
const HALF = 320, CELL = 2.5, NG = Math.round(HALF * 2 / CELL) + 1;       // 257 x 257 magasság pont
const TCH = 80, ICH = 128;                                // talaj darab, növény / kő darab mérete (m)

// ---------------- zaj ----------------
function hash(i, j, s) { let h = (i * 374761393 + j * 668265263 + s * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, z, s) { const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz), a = hash(i, j, s), b = hash(i + 1, j, s), c = hash(i, j + 1, s), d = hash(i + 1, j + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function fbm(x, z, s, o = 4) { let t = 0, a = 0.5, f = 1, n = 0; for (let k = 0; k < o; k++) { t += a * vnoise(x * f, z * f, s + k * 17); n += a; a *= 0.5; f *= 2.03; } return t / n; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------- a szigetek (helyi koordináták: a közép 0,0) ----------------
const ISLES = [
  { x: -165, z: -150, r: 92, h: 11 },    // 0 észak-nyugat (bánya)
  { x: 55, z: -178, r: 84, h: 9 },       // 1 észak
  { x: 195, z: -25, r: 96, h: 13 },      // 2 kelet (bánya)
  { x: -20, z: 25, r: 108, h: 10 },      // 3 közép
  { x: -215, z: 125, r: 80, h: 8 },      // 4 nyugat
  { x: 125, z: 200, r: 92, h: 12 },      // 5 dél-kelet
  { x: -60, z: 248, r: 42, h: 5 },       // 6 kis sziget délen
];
const BRIDGES = [[0, 3], [0, 1], [1, 2], [2, 3], [3, 4], [3, 5], [2, 5], [5, 6]];
const QUARRY = [{ x: -182, z: -170, r: 15, a: 0.7 }, { x: 222, z: -40, r: 15, a: 3.3 }];      // a: a lejtő iránya (ahol be lehet sétálni)
// a 3 templom (SAFE ZONE): hely + forgatás (90 fok többszöröse); mind a 3 egyforma
const CHURCH = [{ x: -18, z: 52, ry: 0 }, { x: -140, z: -118, ry: Math.PI / 2 }, { x: 110, z: 175, ry: Math.PI }];
const CW = 14, CL = 24;                  // templom: 14 m széles, 24 m hosszú (belső: 13 x 23)

function islandH(x, z) {
  let best = -7.5;
  for (const I of ISLES) {
    const dx = x - I.x, dz = z - I.z, D = Math.hypot(dx, dz); if (D > I.r * 1.6) continue;
    const a = Math.atan2(dz, dx), rr = I.r * (0.8 + 0.36 * fbm(Math.cos(a) * 1.7 + I.x * 0.013, Math.sin(a) * 1.7 + I.z * 0.013, 7, 3)), d = D / rr;
    let h;
    if (d < 1) { const f = 1 - d * d; h = 0.35 + (I.h - 0.35) * Math.pow(f, 0.85) + (fbm(x * 0.021, z * 0.021, 11, 4) - 0.45) * 7 * f * f; if (d > 0.7) h = Math.min(h, 0.35 + (1 - d) * 24); }      // (v80) lankás part (nem fal)
    else h = 0.35 - (d - 1) * 26;
    if (h > best) best = h;
  }
  return best + (fbm(x * 0.09, z * 0.09, 23, 2) - 0.5) * 0.5;
}
function shapeH(x, z) {
  let h = islandH(x, z);
  // kőfejtők: 4-5 m mély gödör, az egyik oldalán lejtő
  for (const Q of QUARRY) {
    const dx = x - Q.x, dz = z - Q.z, D = Math.hypot(dx, dz); if (D > Q.r + 22) continue;
    const da = Math.abs(((Math.atan2(dz, dx) - Q.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI), ramp = da < 0.42, R = Q.r + (ramp ? 20 : 5);
    const base = islandH(Q.x, Q.z) - 4.6, w = D < Q.r ? 1 : D > R ? 0 : 1 - (D - Q.r) / (R - Q.r), s = w * w * (3 - 2 * w);
    h = h + (base + (fbm(x * 0.2, z * 0.2, 31, 2) - 0.5) * 0.6 - h) * s;
  }
  // a templomok alatt sík
  for (const C of CHURCH) {
    const dx = Math.abs(x - C.x), dz = Math.abs(z - C.z), rot = Math.abs(Math.sin(C.ry)) > 0.5, hx = (rot ? CL : CW) / 2 + 6, hz = (rot ? CW : CL) / 2 + 6;
    const o = Math.max(dx - hx, dz - hz, 0); if (o > 12) continue;
    const base = churchBase(C), w = 1 - o / 12, s = w * w * (3 - 2 * w); h = h + (base - h) * s;
  }
  return h;
}
const _cb = new Map();
function churchBase(C) { const k = C.x + ',' + C.z; if (!_cb.has(k)) _cb.set(k, Math.max(1.6, islandH(C.x, C.z))); return _cb.get(k); }

// ---------------- textúrák ----------------
function ctex(w, h, f, rep = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }
function speck(g, w, h, r, n, cols, s = 2) { for (let i = 0; i < n; i++) { g.fillStyle = cols[(r() * cols.length) | 0]; g.fillRect(r() * w, r() * h, s * (0.5 + r()), s * (0.5 + r())); } }
const TEX = {};
function detailTex() { return TEX.det || (TEX.det = ctex(256, 256, (g, w, h) => { const r = rng(5); g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, w, h); speck(g, w, h, r, 2500, ['#e4e4e4', '#ffffff', '#dadada'], 3); })); }
// (v80) sRGB szín -> a vertex színhez (lineáris) – eddig ezt kihagytam, ezért volt minden szürke, fakó
const C = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export const ISL_SUN = new THREE.Vector3(3, 8, 4).normalize(), ISL_HOR = 0xbfe2f0;
function stoneTex() { return TEX.st || (TEX.st = ctex(512, 512, (g, w, h) => { const r = rng(9); g.fillStyle = '#6e665a'; g.fillRect(0, 0, w, h); const bh = 42; for (let y = 0, row = 0; y < h; y += bh, row++) { let x = row % 2 ? -40 : 0; while (x < w) { const bw = 60 + r() * 70, v = 150 + r() * 45 | 0; g.fillStyle = `rgb(${v + 14},${v + 4},${v - 16})`; g.fillRect(x + 3, y + 3, bw - 6, bh - 6); x += bw; } } speck(g, w, h, r, 9000, ['rgba(40,38,30,.25)', 'rgba(200,200,190,.18)', 'rgba(60,80,40,.18)'], 3); for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(50,70,30,.22)'; g.beginPath(); g.arc(r() * w, r() * h, 10 + r() * 40, 0, 7); g.fill(); } })); }
function woodTex() { return TEX.wd || (TEX.wd = ctex(256, 256, (g, w, h) => { const r = rng(14); g.fillStyle = '#7a5634'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${40 + r() * 30},${25 + r() * 20},10,${0.2 + r() * 0.35})`; g.lineWidth = 1 + r() * 2; const y = r() * h; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 2); g.stroke(); } for (let y = 0; y < h; y += 32) { g.fillStyle = 'rgba(20,12,6,.55)'; g.fillRect(0, y, w, 2); } })); }
function tileTex() { return TEX.tl || (TEX.tl = ctex(256, 256, (g, w, h) => { const r = rng(21); g.fillStyle = '#3a3630'; g.fillRect(0, 0, w, h); const s = 64; for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) { const v = 105 + r() * 35 | 0; g.fillStyle = `rgb(${v},${v - 6},${v - 14})`; g.fillRect(x + 2, y + 2, s - 4, s - 4); } speck(g, w, h, r, 3000, ['rgba(30,28,20,.3)', 'rgba(220,210,190,.15)'], 2); })); }
function roofTex() { return TEX.rf || (TEX.rf = ctex(256, 256, (g, w, h) => { const r = rng(33); g.fillStyle = '#3b2e2a'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 20) for (let x = (y / 20) % 2 ? -14 : 0; x < w; x += 28) { const v = 70 + r() * 30 | 0; g.fillStyle = `rgb(${v + 20},${v - 8},${v - 14})`; g.fillRect(x + 1, y + 1, 26, 18); } })); }
// a doboz UV-jai a világ méretéhez igazodnak (nincs megnyúlt textúra)
function worldUV(geo, s) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (ay >= ax && ay >= az) uv.setXY(i, x / s, z / s); else if (ax >= az) uv.setXY(i, z / s, y / s); else uv.setXY(i, x / s, y / s); }
  return geo;
}
function vcol(geo, c, jit = 0.12, seed = 1) {
  if (geo.index) geo = geo.toNonIndexed(); const n = geo.attributes.position.count, a = new Float32Array(n * 3), r = rng(seed);
  for (let i = 0; i < n; i += 3) { const k = 1 - jit + r() * jit * 2; for (let j = 0; j < 3; j++) { a[(i + j) * 3] = c[0] * k; a[(i + j) * 3 + 1] = c[1] * k; a[(i + j) * 3 + 2] = c[2] * k; } }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (geo.attributes.uv) geo.deleteAttribute('uv'); return geo;
}

// ---------------- a fák, bokrok, kövek modelljei (egy példány, sokszor kirajzolva) ----------------
// v: 0 fenyő, 1 lombos fa, 2 bokor, 3 kő, 4 vas érc, 5 sulfur érc, 6 szén, 7 kavics
export const NODE_K = ['tree', 'tree', 'bush', 'stone', 'iron', 'sulfur', 'coal', 'pebble'];
function rockGeo(seed, sx, sy, sz, base, spot, spotN) {
  let g = new THREE.DodecahedronGeometry(1, 0); g = g.toNonIndexed(); const p = g.attributes.position, r = rng(seed);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.78 + 0.32 * vnoise(x * 2.1 + 3, z * 2.1 + y * 1.7, seed); p.setXYZ(i, x * sx * k, Math.max(-0.15, y) * sy * k + sy * 0.35, z * sz * k); }
  g.computeVertexNormals(); const a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) { const sp = spot && r() < spotN, c = sp ? spot : base, k = 0.82 + r() * 0.3; for (let j = 0; j < 3; j++) { a[(i + j) * 3] = c[0] * k; a[(i + j) * 3 + 1] = c[1] * k; a[(i + j) * 3 + 2] = c[2] * k; } }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
}
function nodeGeo(v) {
  // (v80) élénk, szögletes (low poly) stílus
  const L = [], B = C(0x8a5a32), B2 = C(0x6e4426);
  if (v === 0) {        // fenyő: törzs + 4 kúp, egymáshoz képest elforgatva
    L.push(vcol(new THREE.CylinderGeometry(0.17, 0.3, 2.6, 6).translate(0, 1.3, 0), B2, 0.1, 1));
    const G = [C(0x2c8a3c), C(0x3aa048), C(0x2f9440), C(0x45ad50)];
    for (let i = 0; i < 4; i++) L.push(vcol(new THREE.ConeGeometry(2.35 - i * 0.48, 2.3, 7).rotateY(i * 0.45).translate(0, 2.4 + i * 1.15, 0), G[i], 0.16, 3 + i));
  } else if (v === 1) { // lombos: törzs, 2 ág, 5 lombgömb
    L.push(vcol(new THREE.CylinderGeometry(0.2, 0.34, 3.6, 6).translate(0, 1.8, 0), B, 0.1, 2));
    L.push(vcol(new THREE.CylinderGeometry(0.08, 0.12, 1.6, 5).rotateZ(0.8).translate(0.55, 3.4, 0), B, 0.1, 4)); L.push(vcol(new THREE.CylinderGeometry(0.08, 0.12, 1.5, 5).rotateX(-0.8).translate(0, 3.3, 0.5), B, 0.1, 5));
    const G = [C(0x5cb83c), C(0x4ea534), C(0x6cc447), C(0x58b23a), C(0x76cc4e)];
    [[0, 4.9, 0, 2.2], [1.3, 4.2, 0.4, 1.5], [-1.1, 4.4, -0.5, 1.6], [0.2, 4.2, 1.3, 1.4], [-0.3, 5.7, -0.2, 1.3]].forEach(([x, y, z, s], i) => L.push(vcol(new THREE.IcosahedronGeometry(s, 0).rotateY(i).translate(x, y, z), G[i], 0.14, 9 + i)));
  } else if (v === 2) { // bokor piros bogyókkal
    [[0, 0.5, 0, 0.7], [0.5, 0.38, 0.25, 0.5], [-0.45, 0.4, -0.15, 0.55], [0.1, 0.35, -0.5, 0.48]].forEach(([x, y, z, s], i) => L.push(vcol(new THREE.IcosahedronGeometry(s, 0).rotateY(i * 1.3).translate(x, y, z), i % 2 ? C(0x4f9e32) : C(0x5fb03c), 0.16, 20 + i)));
    const r = rng(77); for (let i = 0; i < 12; i++) { const a = r() * 6.28, y = 0.3 + r() * 0.5, d = 0.55 + r() * 0.15; L.push(vcol(new THREE.OctahedronGeometry(0.075, 0).translate(Math.cos(a) * d, y, Math.sin(a) * d), C(0xe8283a), 0.1, 40 + i)); }
  } else if (v === 7) return rockGeo(71, 0.3, 0.18, 0.24, C(0xa8a49a));
  else { const S = [null, null, null, C(0x9c978c), C(0x8f8780), C(0x9a9888), C(0x55555a)][v], SP = [null, null, null, C(0x86827a), C(0xc8743a), C(0xf2d630), C(0x18181a)][v]; return rockGeo(30 + v, 1.0, 0.75, 0.85, S, SP, v === 3 ? 0.25 : v === 6 ? 0.5 : 0.35); }
  return mergeGeometries(L, false);
}
// ütköző (fal) és ütés-célpont mérete típusonként: [félszélesség, magasság]
const NODE_COL = [[0.22, 6.5], [0.26, 6.5], null, [0.85, 1.1], [0.85, 1.1], [0.85, 1.1], [0.85, 1.1], null];
const NODE_HIT = [[0.42, 3.4], [0.45, 3.6], [0.95, 1.2], [1.0, 1.3], [1.0, 1.3], [1.0, 1.3], [1.0, 1.3], [0.38, 0.4]];

// ============================================================
export function buildIsland() {
  const O = ISL_O, group = new THREE.Group(); group.name = 'island';
  // ---- magasság rács ----
  const HG = new Float32Array(NG * NG);
  for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) HG[j * NG + i] = shapeH(-HALF + i * CELL, -HALF + j * CELL);
  function Hl(x, z) {      // helyi koordináta
    const fx = (x + HALF) / CELL, fz = (z + HALF) / CELL; if (fx < 0 || fz < 0 || fx >= NG - 1 || fz >= NG - 1) return -7.5;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, a = HG[j * NG + i], b = HG[j * NG + i + 1], c = HG[(j + 1) * NG + i], d = HG[(j + 1) * NG + i + 1];
    return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);       // ugyanaz a háromszög, mint a hálón
  }
  const H = (x, z) => O.y + Hl(x - O.x, z - O.z);
  const slope = (x, z) => { const e = 1.2; return Math.hypot(Hl(x + e, z) - Hl(x - e, z), Hl(x, z + e) - Hl(x, z - e)) / (2 * e); };

  // ---- talaj háló (80 m-es darabok) ----
  const terMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: detailTex(), flatShading: true });
  const cSand = C(0xf0dc9c), cSea = C(0xe6d29a), cDeep = C(0x6e9a8c), cRock = C(0x9a958a), cG1 = C(0x5cae36), cG2 = C(0x77c447), cG3 = C(0x4a9a2c), cQ = C(0x8f8a80), cCliff = C(0xb8a47c);
  const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const chunks = [], NC = Math.ceil(HALF * 2 / TCH), per = TCH / CELL;
  for (let cj = 0; cj < NC; cj++) for (let ci = 0; ci < NC; ci++) {
    const i0 = ci * per, j0 = cj * per, n = per + 1, pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), idx = [];
    let lo = 1e9, hi = -1e9;
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
      const i = Math.min(NG - 1, i0 + a), j = Math.min(NG - 1, j0 + b), x = -HALF + i * CELL, z = -HALF + j * CELL, h = HG[j * NG + i], q = (b * n + a);
      pos[q * 3] = x; pos[q * 3 + 1] = h; pos[q * 3 + 2] = z; uv[q * 2] = x / 5; uv[q * 2 + 1] = z / 5; lo = Math.min(lo, h); hi = Math.max(hi, h);
      const s = slope(x, z), nz = fbm(x * 0.05, z * 0.05, 41, 3); let c;
      const nz2 = fbm(x * 0.16, z * 0.16, 43, 2);
      if (h < 0.3) c = mix3(cSea, cDeep, Math.min(1, Math.max(0, -h / 6)));                            // tengerfenék (a sekély víz türkiz lesz)
      else if (h < 1.1) c = cSand;                                                                      // homok
      else if (s > 0.75 || h > 12.5) c = h < 5 ? cCliff : cRock;                                                          // szikla
      else c = nz > 0.55 ? mix3(cG1, cG3, (nz - 0.55) * 3) : mix3(cG2, cG1, nz / 0.55);                // fű (foltos)
      if (h >= 1.1 && h < 1.7 && s <= 0.6) c = mix3(cSand, c, (h - 1.1) / 0.6);
      { const k = 0.93 + nz2 * 0.14; c = [c[0] * k, c[1] * k, c[2] * k]; }
      for (const Q of QUARRY) { const d = Math.hypot(x - Q.x, z - Q.z); if (d < Q.r + 6) c = mix3(c, cQ, Math.min(1, Math.max(0, (Q.r + 6 - d) / 6))); }
      col[q * 3] = c[0]; col[q * 3 + 1] = c[1]; col[q * 3 + 2] = c[2];
    }
    for (let b = 0; b < per; b++) for (let a = 0; a < per; a++) { const p = b * n + a; idx.push(p, p + n, p + 1, p + 1, p + n, p + n + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, terMat); m.position.copy(O); m.matrixAutoUpdate = false; m.updateMatrix(); group.add(m);
    const x0 = O.x - HALF + ci * TCH, z0 = O.z - HALF + cj * TCH;
    chunks.push({ g: m, box: new THREE.Box3(new THREE.Vector3(x0, O.y + lo - 1, z0), new THREE.Vector3(x0 + TCH, O.y + hi + 12, z0 + TCH)) });
  }
  // ---- tenger ----
  // (v80) türkiz víz: hullámzik, a parton hab, a sekélyben átlátszóbb (a sziget magasság képéből tudja, milyen mély)
  const hd = new Uint8Array(NG * NG * 4); for (let i = 0; i < NG * NG; i++) { hd[i * 4] = Math.max(0, Math.min(255, Math.round((HG[i] + 8) / 10 * 255))); hd[i * 4 + 3] = 255; }
  const hTex = new THREE.DataTexture(hd, NG, NG, THREE.RGBAFormat); hTex.magFilter = hTex.minFilter = THREE.LinearFilter; hTex.needsUpdate = true;
  const waterMat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uH: { value: null }, uT: { value: 0 }, uO: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3() }, uSky: { value: new THREE.Color(0xcfeaf7) }, uDeep: { value: new THREE.Color(0x1f7fb8) }, uShal: { value: new THREE.Color(0x3fd8d0) } }]),
    vertexShader: `uniform float uT; varying vec3 vW;
#include <fog_pars_vertex>
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); w.y += sin(w.x*0.23+uT*1.2)*0.06 + sin(w.z*0.29-uT*1.0)*0.05 + sin((w.x+w.z)*0.61+uT*1.9)*0.025; vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `uniform sampler2D uH; uniform float uT; uniform vec3 uO, uSun, uSky, uDeep, uShal; varying vec3 vW;
#include <fog_pars_fragment>
void main(){
  vec2 uv = ((vW.xz - uO.xz + ${HALF.toFixed(1)}) / ${CELL.toFixed(2)} + 0.5) / ${NG.toFixed(1)};
  float h = -8.0; if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) h = texture2D(uH, uv).r * 10.0 - 8.0;
  float d = max(0.0, -h);
  float dx = cos(vW.x*0.23+uT*1.2)*0.014 + cos((vW.x+vW.z)*0.61+uT*1.9)*0.015 + cos(vW.x*1.9+vW.z*0.7+uT*2.6)*0.03;
  float dz = -sin(vW.z*0.29-uT*1.0)*0.0145 + cos((vW.x+vW.z)*0.61+uT*1.9)*0.015 + cos(vW.z*2.3-vW.x*0.8-uT*2.2)*0.03;
  vec3 n = normalize(vec3(-dx, 1.0, -dz)), V = normalize(cameraPosition - vW);
  float fr = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  vec3 col = mix(uShal, uDeep, smoothstep(0.3, 6.0, d));
  col = mix(col, uSky, fr * 0.55);
  float sp = pow(max(dot(reflect(-uSun, n), V), 0.0), 90.0) * 1.3;
  float band = step(0.82, sin(d * 6.0 - uT * 1.8 + sin(vW.x * 0.3) * 0.8) * 0.5 + 0.5);
  float foam = clamp((1.0 - smoothstep(0.0, 0.3, d)) + (1.0 - smoothstep(0.1, 1.1, d)) * band * 0.75, 0.0, 1.0);
  col = mix(col, vec3(1.0), foam * 0.85) + sp;
  float a = max(mix(0.5, 0.9, smoothstep(0.0, 3.5, d)), foam * 0.9);
  gl_FragColor = vec4(col, a);
#include <colorspace_fragment>
#include <fog_fragment>
}`,
    transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
  });
  waterMat.uniforms.uH.value = hTex; waterMat.uniforms.uO.value.copy(O); waterMat.uniforms.uSun.value.copy(ISL_SUN);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(440, 440, 110, 110).rotateX(-Math.PI / 2), waterMat); water.position.set(O.x, O.y, O.z); water.renderOrder = 2; water.name = 'water'; water.frustumCulled = false; group.add(water);
  // (v80) ég: kék színátmenet, nap, lassan úszó felhők (a fejed körül, mindig "végtelen" messze)
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { uTop: { value: new THREE.Color(0x3f92e2) }, uHor: { value: new THREE.Color(ISL_HOR) }, uSun: { value: ISL_SUN.clone() } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uTop, uHor, uSun; varying vec3 vD;
void main(){ vec3 d = normalize(vD); vec3 c = mix(uHor, uTop, smoothstep(0.09, 0.62, d.y)); float s = max(dot(d, uSun), 0.0); c += vec3(1.0, 0.93, 0.75) * (smoothstep(0.9993, 0.9996, s) * 2.0 + pow(s, 14.0) * 0.28); gl_FragColor = vec4(c, 1.0);
#include <colorspace_fragment>
}`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(228, 24, 12), skyMat); sky.renderOrder = -10; sky.frustumCulled = false; sky.name = 'sky'; group.add(sky);
  const clouds = new THREE.Group(); clouds.name = 'clouds'; group.add(clouds);
  {
    const cr = rng(808), L = [];
    for (let k = 0; k < 26; k++) {
      const a = cr() * 6.283, D = 110 + cr() * 60, y = 42 + cr() * 38, n = 4 + (cr() * 4 | 0), w = 6 + cr() * 9;
      for (let i = 0; i < n; i++) {
        const g = new THREE.IcosahedronGeometry(w * (0.55 + cr() * 0.5), 0).scale(1, 0.55, 0.8).rotateY(cr() * 6).translate(Math.cos(a) * D + (i - n / 2) * w * 0.8, y + cr() * 2.5, Math.sin(a) * D + (cr() - 0.5) * w);
        const p = g.attributes.position, nn = g.attributes.normal, col = new Float32Array(p.count * 3); for (let j = 0; j < p.count; j++) { const t = 0.8 + 0.2 * Math.max(0, nn.getY(j)); col[j * 3] = t; col[j * 3 + 1] = t * 0.99; col[j * 3 + 2] = t * 1.0; }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); L.push(g);
      }
    }
    const m = new THREE.Mesh(mergeGeometries(L, false), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 0.94, depthWrite: false })); m.renderOrder = -9; m.frustumCulled = false; clouds.add(m);
  }

  // ---- ütközők: rács (8 m cellák) ----
  const GC = 8, grid = new Map(), colliders = [];
  const gkey = (i, j) => i * 4096 + j;
  function colAdd(b) { colliders.push(b); for (let i = Math.floor(b.min.x / GC); i <= Math.floor(b.max.x / GC); i++) for (let j = Math.floor(b.min.z / GC); j <= Math.floor(b.max.z / GC); j++) { const k = gkey(i, j); let c = grid.get(k); if (!c) grid.set(k, c = []); c.push(b); } }
  function colDel(b) { const i0 = colliders.indexOf(b); if (i0 >= 0) colliders.splice(i0, 1); for (let i = Math.floor(b.min.x / GC); i <= Math.floor(b.max.x / GC); i++) for (let j = Math.floor(b.min.z / GC); j <= Math.floor(b.max.z / GC); j++) { const c = grid.get(gkey(i, j)); if (c) { const q = c.indexOf(b); if (q >= 0) c.splice(q, 1); } } }
  let stamp = 0;
  function staticNear(p, r, out) {
    stamp++;
    for (let i = Math.floor((p.x - r) / GC); i <= Math.floor((p.x + r) / GC); i++) for (let j = Math.floor((p.z - r) / GC); j <= Math.floor((p.z + r) / GC); j++) { const c = grid.get(gkey(i, j)); if (c) for (const b of c) if (b._is !== stamp) { b._is = stamp; if (b.distanceToPoint(p) < r) out.push(b); } }
    return out;
  }
  // talaj: 0.6 m-es lépcsőfokok a pont körül (újrahasznált dobozok)
  const TS = 0.6, tcache = new Map(); let tframe = 0;
  function terrainBoxes(p, r, out) {
    const R = Math.min(r, 3.3), i0 = Math.floor((p.x - R) / TS), i1 = Math.floor((p.x + R) / TS), j0 = Math.floor((p.z - R) / TS), j1 = Math.floor((p.z + R) / TS); tframe++;
    if (tcache.size > 6000) tcache.clear();
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const cx = (i + 0.5) * TS, cz = (j + 0.5) * TS; if (Math.hypot(cx - p.x, cz - p.z) > R + 0.45) continue;
      const k = i * 100003 + j; let b = tcache.get(k);
      if (!b) { const x0 = i * TS, z0 = j * TS, hc = H(cx, cz), av = (H(x0, z0) + H(x0 + TS, z0) + H(x0, z0 + TS) + H(x0 + TS, z0 + TS)) / 4, top = Math.max(hc, av); b = new THREE.Box3(new THREE.Vector3(x0, top - 5, z0), new THREE.Vector3(x0 + TS, top, z0 + TS)); b.step = true; b.ter = true; tcache.set(k, b); }
      if (b.max.y < p.y - r || b.max.y < O.y - 6.5) continue; out.push(b);
    }
    return out;
  }
  function near(p, r, out) { staticNear(p, r, out); terrainBoxes(p, r, out); return out; }
  const _bx = new THREE.Box3();
  function box(x0, y0, z0, x1, y1, z1, step) { const b = new THREE.Box3(new THREE.Vector3(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)), new THREE.Vector3(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1))); if (step) b.step = true; colAdd(b); return b; }

  // ---- anyagok + összegyűjtött darabok (a végén egybeolvasztjuk őket anyagonként) ----
  const MATS = { stone: new THREE.MeshLambertMaterial({ map: stoneTex() }), wood: new THREE.MeshLambertMaterial({ map: woodTex() }), tile: new THREE.MeshLambertMaterial({ map: tileTex() }), roof: new THREE.MeshLambertMaterial({ map: roofTex(), side: THREE.DoubleSide }), dark: new THREE.MeshLambertMaterial({ color: 0x2a2623 }), rope: new THREE.MeshLambertMaterial({ color: 0x8a7a55 }), moss: new THREE.MeshLambertMaterial({ color: 0x5a9a34 }) };
  const PARTS = { stone: [], wood: [], tile: [], roof: [], dark: [], rope: [], moss: [] };
  const UVS = { stone: 2.4, wood: 1.2, tile: 1.6, roof: 2, dark: 1, rope: 1, moss: 1 };
  function part(m, geo, mat4) { geo.applyMatrix4(mat4); if (geo.index) geo = geo.toNonIndexed(); worldUV(geo, UVS[m]); PARTS[m].push(geo); }
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3();

  // ---- HIDAK ----
  const bridges = [];
  for (const [a, b] of BRIDGES) {
    const A = ISLES[a], B = ISLES[b], dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    let t1 = -1, t2 = -1; for (let s = 0; s <= L; s += 0.5) { const h = Hl(A.x + ux * s, A.z + uz * s); if (h < 0.9) { if (t1 < 0) t1 = s; t2 = s; } }
    if (t1 < 0) continue; let s1 = Math.max(0, t1 - 7), s2 = Math.min(L, t2 + 7);
    const P1 = new THREE.Vector3(A.x + ux * s1, 0, A.z + uz * s1), P2 = new THREE.Vector3(A.x + ux * s2, 0, A.z + uz * s2); P1.y = Hl(P1.x, P1.z) + 0.12; P2.y = Hl(P2.x, P2.z) + 0.12;
    const len = s2 - s1, arch = Math.min(3.2, 1.6 + len * 0.03), W = 3.2, yAt = s => P1.y + (P2.y - P1.y) * s + arch * 4 * s * (1 - s) + Math.max(0, 1.6 - Math.min(P1.y, P2.y)) * Math.sin(Math.PI * s);
    const ang = Math.atan2(ux, uz), nx = uz, nz = -ux;
    // pallók (1 m-enként), két oldalt kötél korlát, cölöpök
    const seg = Math.ceil(len);
    for (let i = 0; i < seg; i++) {
      const s0 = i / seg, sN = (i + 1) / seg, ya = yAt(s0), yb = yAt(sN), sm = (s0 + sN) / 2, x = P1.x + (P2.x - P1.x) * sm, z = P1.z + (P2.z - P1.z) * sm, y = (ya + yb) / 2, pitch = Math.atan2(yb - ya, len / seg);
      _e.set(-pitch, ang, 0, 'YXZ'); _q.setFromEuler(_e); _p.set(O.x + x, O.y + y - 0.06, O.z + z); _m4.compose(_p, _q, _s);
      part('wood', new THREE.BoxGeometry(W + ((i * 7) % 3) * 0.08, 0.1, len / seg * 0.92), _m4.clone());
      for (const sd of [-1, 1]) { _p.set(O.x + x + nx * sd * (W / 2 + 0.05), O.y + y + 0.95, O.z + z + nz * sd * (W / 2 + 0.05)); _m4.compose(_p, _q, _s); part('rope', new THREE.BoxGeometry(0.06, 0.06, len / seg), _m4.clone()); }
      if (i % 5 === 0) for (const sd of [-1, 1]) { const px = x + nx * sd * (W / 2 + 0.05), pz = z + nz * sd * (W / 2 + 0.05), gy = Math.max(Hl(px, pz), -7.5); _m4.makeTranslation(O.x + px, O.y + (gy + y + 1.05) / 2, O.z + pz); part('wood', new THREE.CylinderGeometry(0.11, 0.13, y + 1.05 - gy, 7), _m4.clone()); }
    }
    // ütközők: 0.6 m-es lapok a palló alatt (lépcsőfok), oldalt korlát
    const steps = Math.ceil(len / 0.55);
    for (let i = 0; i <= steps; i++) { const s = i / steps, cx = P1.x + (P2.x - P1.x) * s, cz = P1.z + (P2.z - P1.z) * s, y = yAt(s); for (let w = -W / 2 + 0.3; w <= W / 2 - 0.29; w += 0.6) { const x = O.x + cx + nx * w, z = O.z + cz + nz * w; box(x - 0.3, O.y + y - 0.5, z - 0.3, x + 0.3, O.y + y, z + 0.3, true); } for (const sd of [-1, 1]) { const x = O.x + cx + nx * sd * (W / 2 + 0.08), z = O.z + cz + nz * sd * (W / 2 + 0.08); box(x - 0.12, O.y + y, z - 0.12, x + 0.12, O.y + y + 1.0, z + 0.12); } }
    bridges.push({ a, b, p1: P1.clone().add(O), p2: P2.clone().add(O) });
  }

  // ---- TEMPLOMOK (SAFE ZONE) ----
  const safes = [];
  CHURCH.forEach((C, ci) => {
    const base = churchBase(C), cs = Math.cos(C.ry), sn = Math.sin(C.ry), cx = O.x + C.x, cz = O.z + C.z, by = O.y + base;
    const W = (x, z) => new THREE.Vector3(cx + x * cs + z * sn, 0, cz - x * sn + z * cs);
    const N = (x, z) => new THREE.Vector3(x * cs + z * sn, 0, -x * sn + z * cs);
    // helyi doboz -> világ: háló + (ha kell) ütköző
    const B = (m, x0, x1, y0, y1, z0, z1, col = true, rx = 0) => {
      const w = x1 - x0, h = y1 - y0, d = z1 - z0, c = W((x0 + x1) / 2, (z0 + z1) / 2);
      _e.set(rx, C.ry, 0, 'YXZ'); _q.setFromEuler(_e); _p.set(c.x, by + (y0 + y1) / 2, c.z); _m4.compose(_p, _q, _s); part(m, new THREE.BoxGeometry(w, h, d), _m4.clone());
      if (col) { const a = W(x0, z0), b = W(x1, z1); box(a.x, by + y0, a.z, b.x, by + y1, b.z); }
    };
    const r = rng(500 + ci * 17), hx = CW / 2, hz = CL / 2, T = 0.6, WH = 6.4;
    // padló + lépcső a bejárat előtt
    B('tile', -hx, hx, -1.2, 0.15, -hz, hz);
    for (let i = 0; i < 3; i++) B('stone', -2.4, 2.4, -1.2, 0.15 - i * 0.05 - 0.05 * (i + 1) + 0.05, hz + i * 0.45, hz + (i + 1) * 0.45, true);
    // oldalfalak ablakokkal (bedeszkázva), felső élük töredezett
    const wins = [-8, -2, 4];
    for (const sd of [-1, 1]) {
      const x0 = sd < 0 ? -hx : hx - T, x1 = x0 + T; let z = -hz;
      for (const wz of wins) { B('stone', x0, x1, 0, WH, z, wz - 0.8); B('stone', x0, x1, 0, 2.0, wz - 0.8, wz + 0.8); B('stone', x0, x1, 4.6, WH, wz - 0.8, wz + 0.8); z = wz + 0.8;
        for (let k = 0; k < 4; k++) B('wood', sd < 0 ? x1 - 0.02 : x0 - 0.04, sd < 0 ? x1 + 0.04 : x0 + 0.02, 2.25 + k * 0.62, 2.55 + k * 0.62, wz - 0.95, wz + 0.95, false, (r() - 0.5) * 0.12); B('wood', x0 + 0.05, x1 - 0.05, 2.0, 4.6, wz - 0.8, wz + 0.8, true); }
      B('stone', x0, x1, 0, WH, z, hz);
      for (let zz = -hz; zz < hz; zz += 1.5) { const t = r() * 1.3; if (t > 0.25) B('stone', x0, x1, WH, WH + t, zz, zz + 1.5, false); }
    }
    // hátsó fal + oromzat, első fal ajtóval
    B('stone', -hx, hx, 0, WH, -hz, -hz + T);
    for (let i = 0; i < 6; i++) { const w = hx * (1 - i / 6); B('stone', -w, w, WH + i * 0.6, WH + (i + 1) * 0.6, -hz, -hz + T, false); }
    B('stone', -hx, -1.7, 0, WH, hz - T, hz); B('stone', 1.7, hx, 0, WH, hz - T, hz); B('stone', -1.7, 1.7, 4.0, WH, hz - T, hz);
    for (let i = 0; i < 6; i++) { const w = hx * (1 - i / 6) * (0.55 + r() * 0.45); if (i < 4) B('stone', -w, w * (0.4 + r() * 0.6), WH + i * 0.6, WH + (i + 1) * 0.6, hz - T, hz, false); }
    // tető: a hátsó fele megvan, az első fele beszakadt (csak gerendák)
    const rise = 3.4, half = hx + 0.5, sl = Math.hypot(half, rise), ra = Math.atan2(rise, half);
    for (const sd of [-1, 1]) {
      const c = W(sd * half / 2, -5), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, C.ry, 0, 'YXZ')).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), sd * -ra));
      _p.set(c.x, by + WH + rise / 2 + 0.1, c.z); _m4.compose(_p, q, _s); part('roof', new THREE.BoxGeometry(sl, 0.14, 14.6), _m4.clone());
    }
    for (let zz = 3; zz < hz; zz += 2.2) { if (r() < 0.3) continue; for (const sd of [-1, 1]) { const c = W(sd * half / 2, zz), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, C.ry, 0, 'YXZ')).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), sd * -ra)); _p.set(c.x, by + WH + rise / 2, c.z); _m4.compose(_p, q, _s); part('wood', new THREE.BoxGeometry(sl, 0.22, 0.22), _m4.clone()); } }
    B('wood', -0.15, 0.15, WH + rise - 0.1, WH + rise + 0.15, -hz, 3, false);
    // harangtorony a bejárat bal oldalán (letört teteje)
    B('stone', -hx - 0.2, -hx + 3.6, 0, 11, hz, hz + 3.8); for (let k = 0; k < 4; k++) B('stone', -hx - 0.2 + k * 0.95, -hx + 0.65 + k * 0.95, 11, 11 + r() * 1.6, hz, hz + 3.8, false);
    // oltár: deszkákkal befedve
    B('stone', -1.6, 1.6, 0.15, 1.05, -hz + 1.2, -hz + 2.4); for (let k = 0; k < 6; k++) B('wood', -1.75, 1.75, 1.05, 1.11, -hz + 1.12 + k * 0.23, -hz + 1.32 + k * 0.23, false, (r() - 0.5) * 0.05);
    // törött padok, törmelék, moha
    for (let k = 0; k < 6; k++) { if (k === 2) continue; const z = 4 + (k % 3) * 2.3, sx = k < 3 ? -1 : 1; B('wood', sx * 1.4, sx * (1.4 + 2.6 * (0.5 + r() * 0.5)), 0.15, 0.6, z, z + 0.45, false, (r() - 0.5) * 0.15); }
    for (let k = 0; k < 10; k++) { const x = (r() - 0.5) * 18, z = hz + 1 + r() * 7; if (Math.abs(x) < 3) continue; const s = 0.3 + r() * 0.6; B('stone', x, x + s, 0.0, s * 0.6, z, z + s * 0.8, false); }
    for (let k = 0; k < 8; k++) { const sd = r() < 0.5 ? -1 : 1, z = (r() - 0.5) * CL, x = sd * (hx + 0.02); B('moss', x - 0.03, x + 0.03, 0.2 + r(), 2 + r() * 3, z, z + 0.8 + r(), false); }
    // a belső pontok, ahová a játék a gépeket teszi (o = a fal tövében, n = befelé néz)
    const sp = (x, z, nx, nz) => ({ o: W(x, z).setY(by + 0.15), n: N(nx, nz) });
    const a0 = W(-hx - 4.5, -hz - 4.5), a1 = W(hx + 4.5, hz + 4.5);
    safes.push({
      i: ci, base: by + 0.15, ry: C.ry,
      station: sp(-hx + T, -3.2, 1, 0), bench: sp(hx - T, -5.2, -1, 0), furnace: sp(hx - T, 1.6, -1, 0),
      lift: sp(-3.6, -hz + T, 0, 1), travel: sp(3.6, -hz + T, 0, 1),
      spawn: W(0, 7).setY(by + 0.3), map: sp(3.6, -hz + T, 0, 1),
      rect: { x0: Math.min(a0.x, a1.x), x1: Math.max(a0.x, a1.x), z0: Math.min(a0.z, a1.z), z1: Math.max(a0.z, a1.z) },
      sign: W(0, hz + 0.05).setY(by + 4.6), signN: N(0, 1),
    });
  });

  // ---- BÁNYÁK: fa torony + sín a lejtő tetején ----
  const mines = [];
  for (const Q of QUARRY) {
    const ex = Q.x + Math.cos(Q.a) * (Q.r + 13), ez = Q.z + Math.sin(Q.a) * (Q.r + 13), gy = Hl(ex, ez), ang = Math.atan2(Math.cos(Q.a), Math.sin(Q.a)), nx = Math.cos(Q.a + Math.PI / 2), nz = Math.sin(Q.a + Math.PI / 2);
    for (const sd of [-1, 1]) { const x = ex + nx * sd * 2.4, z = ez + nz * sd * 2.4, y = Hl(x, z); _m4.makeTranslation(O.x + x, O.y + y + 2.6, O.z + z); part('wood', new THREE.BoxGeometry(0.3, 5.2, 0.3), _m4.clone()); box(O.x + x - 0.15, O.y + y, O.z + z - 0.15, O.x + x + 0.15, O.y + y + 5.2, O.z + z + 0.15); }
    _e.set(0, ang + Math.PI / 2, 0); _q.setFromEuler(_e); _p.set(O.x + ex, O.y + gy + 5.2, O.z + ez); _m4.compose(_p, _q, _s); part('wood', new THREE.BoxGeometry(0.3, 0.35, 5.4), _m4.clone());
    mines.push({ p: new THREE.Vector3(O.x + ex, O.y + gy + 4.4, O.z + ez), n: new THREE.Vector3(Math.cos(Q.a), 0, Math.sin(Q.a)), q: new THREE.Vector3(O.x + Q.x, O.y + Hl(Q.x, Q.z), O.z + Q.z) });
  }
  // összeolvasztás anyagonként
  for (const k in PARTS) if (PARTS[k].length) { const m = new THREE.Mesh(mergeGeometries(PARTS[k], false), MATS[k]); m.name = 'isl_' + k; m.matrixAutoUpdate = false; group.add(m); }

  // ---- növények, kövek, ércek (determinisztikus: mindenkinél ugyanott) ----
  const nodes = [], R = rng(2024), sh = new Map();
  const shK = (x, z) => Math.floor(x / 6) * 9973 + Math.floor(z / 6);
  const tooClose = (x, z, d) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = sh.get((Math.floor(x / 6) + i) * 9973 + Math.floor(z / 6) + j); if (c) for (const q of c) if (Math.hypot(q.x - x, q.z - z) < Math.max(d, q.d)) return true; } return false; };
  const inChurch = (x, z, m) => CHURCH.some(C => Math.abs(x - C.x) < 13 + m && Math.abs(z - C.z) < 16 + m);
  const nearBridge = (x, z) => bridges.some(b => { for (const P of [b.p1, b.p2]) if (Math.hypot(P.x - O.x - x, P.z - O.z - z) < 6) return true; return false; });
  const inQuarry = (x, z, m = 0) => QUARRY.some(Q => Math.hypot(x - Q.x, z - Q.z) < Q.r + m);
  function addNode(v, x, z, d, s) { const q = { i: nodes.length, v, k: NODE_K[v], x: O.x + x, z: O.z + z, y: H(O.x + x, O.z + z), ry: R() * 6.283, s, d }; nodes.push(q); const k = shK(x, z); let c = sh.get(k); if (!c) sh.set(k, c = []); c.push({ x, z, d }); return q; }
  function scatter(v, n, test, d, sMin, sMax, tries = 40) { let made = 0; for (let t = 0; t < n * tries && made < n; t++) { const x = (R() - 0.5) * HALF * 2, z = (R() - 0.5) * HALF * 2; if (!test(x, z)) continue; if (tooClose(x, z, d)) continue; addNode(v, x, z, d, sMin + R() * (sMax - sMin)); made++; } }
  const land = (lo, hi, sMax, chM = 6) => (x, z) => { const h = Hl(x, z); return h > lo && h < hi && slope(x, z) < sMax && !inChurch(x, z, chM) && !nearBridge(x, z) && !inQuarry(x, z, 8); };
  // fák csoportokban (erdők) + szórva; sok üres hely marad építkezni
  const forest = (x, z) => fbm(x * 0.012, z * 0.012, 61, 3) > 0.52;
  scatter(0, 520, (x, z) => land(1.6, 13, 0.5)(x, z) && forest(x, z), 4.2, 0.85, 1.3);
  scatter(1, 360, (x, z) => land(1.4, 11, 0.45)(x, z) && (forest(x, z) || R() < 0.15), 4.6, 0.8, 1.2);
  scatter(2, 620, land(1.1, 12, 0.5, 3), 2.2, 0.8, 1.25);
  scatter(3, 220, land(1.2, 14, 0.7), 3.5, 0.7, 1.15);
  scatter(4, 70, land(2, 14, 0.7), 5, 0.8, 1.1); scatter(5, 55, land(2, 14, 0.7), 5, 0.8, 1.1); scatter(6, 55, land(1.5, 14, 0.7), 5, 0.8, 1.1);
  scatter(7, 300, land(1.0, 12, 0.5, 2), 2, 0.8, 1.3);
  // a bányákban sok érc
  for (const Q of QUARRY) { const inQ = (x, z) => Math.hypot(x - Q.x, z - Q.z) < Q.r - 1.5; scatter(4, 10, inQ, 2.6, 0.9, 1.2, 200); scatter(5, 8, inQ, 2.6, 0.9, 1.2, 200); scatter(6, 8, inQ, 2.6, 0.9, 1.2, 200); scatter(3, 6, inQ, 2.6, 0.8, 1.1, 200); }

  // példányos kirajzolás: 128 m-es darabonként, típusonként
  const nodeMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), NGEO = [], ich = new Map(), M1 = new THREE.Matrix4();
  for (let v = 0; v < 8; v++) NGEO[v] = nodeGeo(v);
  for (const q of nodes) { const k = Math.floor((q.x - O.x + HALF) / ICH) * 100 + Math.floor((q.z - O.z + HALF) / ICH) + v100(q.v); let c = ich.get(k); if (!c) ich.set(k, c = { v: q.v, list: [] }); c.list.push(q); }
  function v100(v) { return v * 10000; }
  const ichunks = [];
  for (const c of ich.values()) {
    const im = new THREE.InstancedMesh(NGEO[c.v], nodeMat, c.list.length); im.name = 'nodes'; const bb = new THREE.Box3();
    c.list.forEach((q, j) => { q.im = im; q.j = j; _q.setFromAxisAngle(_YA, q.ry); _s.set(q.s, q.s, q.s); _p.set(q.x, q.y - 0.05, q.z); M1.compose(_p, _q, _s); im.setMatrixAt(j, M1); bb.expandByPoint(_p); });
    _s.set(1, 1, 1); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); bb.expandByScalar(8); group.add(im); ichunks.push({ g: im, box: bb });
  }
  // ütközők (fa törzs, nagy kövek) + ütés célpont doboz
  for (const q of nodes) {
    const hb = NODE_HIT[q.v], c = NODE_COL[q.v], s = q.s;
    q.hit = new THREE.Box3(new THREE.Vector3(q.x - hb[0] * s, q.y - 0.2, q.z - hb[0] * s), new THREE.Vector3(q.x + hb[0] * s, q.y + hb[1] * s, q.z + hb[0] * s));
    q.p = new THREE.Vector3(q.x, q.y + Math.min(1.2, hb[1] * s * 0.5), q.z);
    if (c) { q.col = new THREE.Box3(new THREE.Vector3(q.x - c[0] * s, q.y - 1, q.z - c[0] * s), new THREE.Vector3(q.x + c[0] * s, q.y + c[1] * s, q.z + c[0] * s)); q.col.node = q.i; if (q.v < 2) q.col.tree = 1; else q.col.rock = 1; colAdd(q.col); }
    q.alive = true;
  }
  function setNode(i, alive) {
    const q = nodes[i]; if (!q || q.alive === alive) return; q.alive = alive;
    if (alive) { _q.setFromAxisAngle(_YA, q.ry); _s.set(q.s, q.s, q.s); _p.set(q.x, q.y - 0.05, q.z); M1.compose(_p, _q, _s); _s.set(1, 1, 1); if (q.col) colAdd(q.col); }
    else { M1.makeScale(0, 0, 0); if (q.col) colDel(q.col); }
    q.im.setMatrixAt(q.j, M1); q.im.instanceMatrix.needsUpdate = true;
  }
  // a pont körüli élő node-ok (célzáshoz)
  function nodesNear(p, r, out = []) { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = nsh.get((Math.floor(p.x / 16) + i) * 9973 + Math.floor(p.z / 16) + j); if (c) for (const q of c) if (q.alive && q.hit.distanceToPoint(p) < r) out.push(q); } return out; }
  const nsh = new Map(); for (const q of nodes) { const k = Math.floor(q.x / 16) * 9973 + Math.floor(q.z / 16); let c = nsh.get(k); if (!c) nsh.set(k, c = []); c.push(q); }

  // ---- (v80) fűcsomók és virágok a fejed körül (26 m-en belül, ahogy mész, újra kiosztja) ----
  const grassGeo = (() => {
    const pos = [], col = [], nor = [], lo = C(0x3f8a2a), hi = C(0x9ad858);
    for (let k = 0; k < 4; k++) { const a = k * 1.6 + 0.3, c = Math.cos(a), s = Math.sin(a), w = 0.05, hh = 0.2 + (k % 2) * 0.09, lx = (k - 1.5) * 0.05, tip = 0.06 * (k % 2 ? 1 : -1);
      pos.push(lx - c * w, 0, -s * w, lx + c * w, 0, s * w, lx + tip, hh, tip * 0.5); col.push(...lo, ...lo, ...hi); nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
  })();
  const flowerGeo = (() => { const s = vcol(new THREE.CylinderGeometry(0.008, 0.01, 0.3, 3).translate(0, 0.15, 0), C(0x3f8a2a), 0, 1), h = vcol(new THREE.OctahedronGeometry(0.055, 0).scale(1, 0.6, 1).translate(0, 0.31, 0), [1, 1, 1], 0.05, 2), m = mergeGeometries([s, h], false); const n = m.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); return m; })();
  const GN = 2600, FN = 220, grassMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const grass = new THREE.InstancedMesh(grassGeo, grassMat, GN), flowers = new THREE.InstancedMesh(flowerGeo, new THREE.MeshLambertMaterial({ vertexColors: true }), FN);
  grass.frustumCulled = flowers.frustumCulled = false; grass.count = flowers.count = 0; group.add(grass, flowers);
  const FCOL = [0xffffff, 0xffe04a, 0xff7ab8, 0xb47cff, 0xff5a4a].map(h => new THREE.Color(h)), gC = new THREE.Vector3(1e9, 0, 0), _gc = new THREE.Color();
  for (let i = 0; i < FN; i++) flowers.setColorAt(i, FCOL[0]);
  function placeGrass(head) {
    gC.set(head.x, 0, head.z); const G = 0.95, R = 26, i0 = Math.floor((head.x - O.x - R) / G), i1 = Math.floor((head.x - O.x + R) / G), j0 = Math.floor((head.z - O.z - R) / G), j1 = Math.floor((head.z - O.z + R) / G); let n = 0, f = 0;
    for (let i = i0; i <= i1 && n < GN; i++) for (let j = j0; j <= j1 && n < GN; j++) {
      const r1 = hash(i, j, 91), r2 = hash(i, j, 92), x = (i + r1) * G, z = (j + r2) * G;
      if (Math.hypot(x + O.x - head.x, z + O.z - head.z) > R) continue; if (hash(i, j, 93) > 0.25 + 0.6 * fbm(x * 0.07, z * 0.07, 95, 2)) continue;
      const h = Hl(x, z); if (h < 1.5 || h > 12.3 || slope(x, z) > 0.55 || inChurch(x, z, 1) || inQuarry(x, z, 5)) continue;
      const s = 0.6 + hash(i, j, 94) * 0.5; _q.setFromAxisAngle(_YA, r1 * 6.28); _p.set(x + O.x, h + O.y - 0.03, z + O.z);
      if (f < FN && hash(i, j, 96) < 0.07) { _s.setScalar(0.8 + r2 * 0.5); M1.compose(_p, _q, _s); flowers.setMatrixAt(f, M1); flowers.setColorAt(f, FCOL[(hash(i, j, 97) * 5) | 0]); f++; continue; }
      _s.set(s, s * (0.8 + r2 * 0.6), s); M1.compose(_p, _q, _s); grass.setMatrixAt(n, M1); grass.setColorAt(n, _gc.setRGB(0.85 + r2 * 0.3, 0.9 + r1 * 0.2, 0.85)); n++;
    }
    _s.set(1, 1, 1); grass.count = n; flowers.count = f; grass.instanceMatrix.needsUpdate = flowers.instanceMatrix.needsUpdate = true; if (grass.instanceColor) grass.instanceColor.needsUpdate = true; if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  }

  // ---- láthatóság: köd távolságon belüli darabok ----
  let wT = 0;
  function update(dt, head, far) {
    for (const c of chunks) c.g.visible = c.box.distanceToPoint(head) < far;
    for (const c of ichunks) c.g.visible = c.box.distanceToPoint(head) < far;
    water.position.x = Math.round((head.x - O.x) / 4) * 4 + O.x; water.position.z = Math.round((head.z - O.z) / 4) * 4 + O.z;
    wT += dt; waterMat.uniforms.uT.value = wT % 1000;
    const under = head.y < O.y - 0.05; sky.visible = clouds.visible = !under; sky.position.copy(head); clouds.position.set(head.x, head.y, head.z); clouds.rotation.y += dt * 0.004;
    if (Math.hypot(head.x - gC.x, head.z - gC.z) > 5) placeGrass(head);
  }
  const inside = p => Math.abs(p.x - O.x) < HALF + 40 && Math.abs(p.z - O.z) < HALF + 40 && p.y > O.y - 40 && p.y < O.y + 80;
  return { group, O, H, slope: (x, z) => slope(x - O.x, z - O.z), colliders, colAdd, colDel, near, staticNear, terrainBoxes, nodes, setNode, nodesNear, safes, mines, bridges, update, inside, water, WATER_Y: O.y, HALF };
}
const _YA = new THREE.Vector3(0, 1, 0);
