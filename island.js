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
const HALF = 715, CELL = 2.5, NG = Math.round(HALF * 2 / CELL) + 1;       // 257 x 257 magasság pont
const TCH = 80, ICH = 128;                                // talaj darab, növény / kő darab mérete (m)

// ---------------- zaj ----------------
function hash(i, j, s) { let h = (i * 374761393 + j * 668265263 + s * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, z, s) { const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz), a = hash(i, j, s), b = hash(i + 1, j, s), c = hash(i, j + 1, s), d = hash(i + 1, j + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function fbm(x, z, s, o = 4) { let t = 0, a = 0.5, f = 1, n = 0; for (let k = 0; k < o; k++) { t += a * vnoise(x * f, z * f, s + k * 17); n += a; a *= 0.5; f *= 2.03; } return t / n; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------- a szigetek (helyi koordináták: a közép 0,0) ----------------
// (v81) b: tájegység – erdő, havas, sivatag, város (téglaépületek, gyár), világítótorony
// (v84) KEVESEBB, DE SOKKAL NAGYOBB SZIGET: a régi kis szigetek 5 nagy szigetté (g) nőttek össze, köztük tengerszoros, hidakkal
const ISLES = [
  { x: -165, z: -150, r: 162, h: 11, b: 'forest', g: 0 },    // 0 észak-nyugat (bánya)
  { x: 55, z: -178, r: 150, h: 9, b: 'snow', g: 0 },         // 1 észak: havas, fenyők
  { x: 195, z: -25, r: 169, h: 13, b: 'forest', g: 0 },      // 2 kelet (bánya)
  { x: -20, z: 25, r: 188, h: 10, b: 'forest', g: 0 },       // 3 közép
  { x: -215, z: 125, r: 150, h: 6, b: 'desert', g: 0 },      // 4 nyugat: sivatag, pálmák, kaktuszok
  { x: 125, z: 200, r: 162, h: 12, b: 'town', g: 0 },        // 5 dél-kelet: város
  { x: -60, z: 248, r: 110, h: 5, b: 'forest', g: 0 },        // 6 dél: világítótorony
  { x: -40, z: -322, r: 150, h: 12, b: 'mount', g: 1 },      // 7 észak: hegység, havas csúcsok
  { x: -345, z: -40, r: 130, h: 5, b: 'indust', g: 4 },      // 8 nyugat: a GYÁR (fegyveres őrök)
  { x: 332, z: 150, r: 150, h: 10, b: 'mount', g: 2 },       // 9 kelet: sziklás hegyek
  { x: -235, z: 318, r: 143, h: 8, b: 'autumn', g: 3 },      // 10 dél-nyugat: őszi erdő, dombok
  { x: -230, z: -497, r: 182, h: 12, b: 'mount', g: 1 },     // 11
  { x: 55, z: -497, r: 182, h: 12, b: 'mount', g: 1 },       // 12
  { x: 331, z: -460, r: 176, h: 12, b: 'mount', g: 1 },      // 13
  { x: 442, z: -212, r: 182, h: 9, b: 'forest', g: 2 },      // 14
  { x: 506, z: 304, r: 169, h: 10, b: 'mount', g: 2 },       // 15
  { x: 350, z: 497, r: 176, h: 6, b: 'desert', g: 2 },       // 16
  { x: 110, z: 497, r: 182, h: 8, b: 'autumn', g: 3 },       // 17
  { x: -120, z: 506, r: 169, h: 9, b: 'forest', g: 3 },      // 18
  { x: -478, z: 202, r: 162, h: 12, b: 'mount', g: 4 },      // 19
  { x: -511, z: -239, r: 162, h: 9, b: 'snow', g: 4 },       // 20
  { x: -442, z: 478, r: 156, h: 7, b: 'autumn', g: 3 },      // 21
  // (v84) összekötő részek (hogy egy-egy nagy sziget egyben legyen)
  { x: -87, z: -478, r: 150, h: 11, b: 'mount', g: 1 },      // 22
  { x: 193, z: -478, r: 143, h: 11, b: 'mount', g: 1 },      // 23
  { x: 405, z: -37, r: 156, h: 9, b: 'forest', g: 2 },       // 24
  { x: 414, z: 212, r: 136, h: 9, b: 'forest', g: 2 },       // 25
  { x: -175, z: 405, r: 124, h: 8, b: 'autumn', g: 3 },       // 26
  { x: -331, z: 396, r: 136, h: 8, b: 'autumn', g: 3 },      // 27
  { x: -414, z: 83, r: 136, h: 9, b: 'forest', g: 4 },       // 28
  { x: -432, z: -138, r: 136, h: 8, b: 'snow', g: 4 },       // 29
];
const BRIDGES = [[1, 7], [2, 24], [9, 5], [6, 10], [0, 8], [4, 28], [13, 14], [16, 17], [21, 19]];      // (v84) csak a nagy szigetek között
const HILL = { forest: 1, snow: 1.1, desert: 0.35, town: 0.2, indust: 0.08, mount: 0.6, autumn: 1.3 };      // (v82) mennyire dombos
const QUARRY = [{ x: -182, z: -170, r: 15, a: 0.7 }, { x: 222, z: -40, r: 15, a: 3.3 }];      // a: a lejtő iránya (ahol be lehet sétálni)
// (v82) BÁNYÁK A HEGYOLDALAKBAN: minden hegyen 1-2 bánya félúton (10-22 m magasan); a lejtő lefelé néz (ott lehet besétálni)
ISLES.forEach((I, k) => {
  if (I.b !== 'mount') return; const got = [];
  for (let t = 0; t < 48 && got.length < (I.r > 100 ? 2 : 1); t++) {
    const a = t * 2.4 + k, d = I.r * (0.38 + (t % 4) * 0.07), x = I.x + Math.cos(a) * d, z = I.z + Math.sin(a) * d, h = islandH(x, z);
    if (h < 9 || h > 24 || got.some(q => Math.hypot(q.x - x, q.z - z) < 60) || QUARRY.some(q => Math.hypot(q.x - x, q.z - z) < 60)) continue;
    const e = 4, gx = islandH(x + e, z) - islandH(x - e, z), gz = islandH(x, z + e) - islandH(x, z - e); const q = { x, z, r: 13, a: Math.atan2(-gz, -gx), mt: 1 }; got.push(q); QUARRY.push(q);
  }
});
// a 3 templom (SAFE ZONE): hely + forgatás (90 fok többszöröse); mind a 3 egyforma
const CHURCH = [{ x: -18, z: 52, ry: 0 }, { x: -140, z: -118, ry: Math.PI / 2 }, { x: 110, z: 175, ry: Math.PI }];
const CW = 14, CL = 24;                  // templom: 14 m széles, 24 m hosszú (belső: 13 x 23)

function islandH(x, z) { return islandHI(x, z)[0]; }
function isleAt(x, z) { return islandHI(x, z)[1]; }
function islandHI(x, z) {
  const gh = [-7.5, -7.5, -7.5, -7.5, -7.5], gi = [3, 7, 14, 17, 8];
  for (let k = 0; k < ISLES.length; k++) {
    const I = ISLES[k];
    const dx = x - I.x, dz = z - I.z, D = Math.hypot(dx, dz); if (D > I.r * 1.6) continue;
    const a = Math.atan2(dz, dx), rr = I.r * (0.8 + 0.36 * fbm(Math.cos(a) * 1.7 + I.x * 0.013, Math.sin(a) * 1.7 + I.z * 0.013, 7, 3)), d = D / rr;
    let h;
    if (d < 1) { const f = 1 - d * d; h = 0.35 + (I.h - 0.35) * Math.pow(f, 0.85) + (fbm(x * 0.021, z * 0.021, 11, 4) - 0.45) * 7 * f * f;
      h += Math.max(0, fbm(x * 0.011 + 40, z * 0.011, 79, 3) - 0.42) * 30 * (HILL[I.b] || 0.5) * f * f;      // (v82) dombok
      if (I.b === 'mount') { const rg = 1 - Math.abs(fbm(x * 0.016, z * 0.016, 83, 4) * 2 - 1); h += Math.pow(rg, 2.2) * 26 * f * f + 6 * f * f; }      // (v82) hegyek, gerincek
      if (d > 0.7) h = Math.min(h, 0.35 + (1 - d) * 24); }      // (v80) lankás part (nem fal)
    else h = 0.35 - (d - 1) * 26;
    if (I.b === 'desert' && d < 1) h += (Math.sin(x * 0.08 + Math.sin(z * 0.05) * 2) * 0.5 + 0.5) * 1.4 * (1 - d);      // dűnék
    if (h > gh[I.g]) { gh[I.g] = h; gi[I.g] = k; }
  }
  // (v84) a nagy szigetek között tengerszoros: ahol két sziget "találkozna", ott víz van
  let a = 0, b = -1; for (let g = 1; g < 5; g++) if (gh[g] > gh[a]) a = g; for (let g = 0; g < 5; g++) if (g !== a && (b < 0 || gh[g] > gh[b])) b = g;
  let best = gh[a]; const bi = gi[a]; if (gh[b] > -7.4) best = Math.min(best, (gh[a] - gh[b]) * 0.7 - 5);
  { const e = 700 - Math.max(Math.abs(x), Math.abs(z)); if (e < 45) best = Math.min(best, e * 0.35 - 2.5); }      // (v85) a térkép szélén mindig tenger (nem vágódik le a sziget)
  return [best + (fbm(x * 0.09, z * 0.09, 23, 2) - 0.5) * 0.5, bi];
}
// (v81) NPC ÉPÜLETEK: k = fajta, w x d alapterület, h magasság; doors / wins: [oldal (0 = -z, 1 = +x, 2 = +z, 3 = -x), hely 0..1]
export const STRUCTS = [
  // város a dél-keleti szigeten: téglaházak, gyárcsarnok kéménnyel, faház
  { k: 'brick', x: 140, z: 218, ry: 0, w: 12, d: 9, h: 4.4, doors: [[2, 0.3], [3, 0.6]], wins: [[0, 0.3], [0, 0.72], [1, 0.5], [2, 0.75]], roof: 'flat', npc: 2, loot: 2 },
  { k: 'brick', x: 158, z: 206, ry: 0, w: 9, d: 8, h: 4.2, doors: [[3, 0.5]], wins: [[0, 0.5], [1, 0.35], [1, 0.7], [2, 0.5]], roof: 'gable', npc: 1, loot: 1 },
  { k: 'factory', x: 160, z: 234, ry: 0, w: 18, d: 12, h: 7, doors: [[3, 0.5], [0, 0.3]], wins: [[2, 0.2], [2, 0.5], [2, 0.8], [1, 0.3], [1, 0.7]], roof: 'metal', npc: 3, loot: 2, chimney: 1 },
  { k: 'plank', x: 128, z: 238, ry: Math.PI / 2, w: 8, d: 7, h: 3.4, doors: [[2, 0.5]], wins: [[1, 0.5], [3, 0.5], [0, 0.5]], roof: 'gable', npc: 1, loot: 1 },
  // világítótorony + őrház a kis szigeten
  { k: 'light', x: -58, z: 252, ry: 0, w: 5, d: 5, h: 17, npc: 0, loot: 0 },
  { k: 'plank', x: -68, z: 240, ry: 0.3, w: 6, d: 5, h: 3.2, doors: [[1, 0.5]], wins: [[2, 0.5], [3, 0.5]], roof: 'gable', npc: 1, loot: 1 },
  // havas sziget: faház + őrtorony
  { k: 'plank', x: 38, z: -160, ry: -0.4, w: 8, d: 6, h: 3.4, doors: [[2, 0.5]], wins: [[0, 0.5], [1, 0.5], [3, 0.5]], roof: 'gable', snow: 1, npc: 2, loot: 1 },
  { k: 'tower', x: 82, z: -196, ry: 0.2, w: 4, d: 4, h: 7, npc: 1, loot: 1, snow: 1 },
  // sivatag: homokkő házak
  { k: 'sand', x: -228, z: 140, ry: 0.5, w: 8, d: 7, h: 3.6, doors: [[2, 0.5]], wins: [[1, 0.5], [3, 0.5]], roof: 'flat', npc: 2, loot: 1 },
  { k: 'sand', x: -200, z: 106, ry: -0.3, w: 7, d: 6, h: 3.4, doors: [[0, 0.5]], wins: [[2, 0.5]], roof: 'flat', npc: 1, loot: 1 },
  // erdei kunyhók, pajta
  { k: 'plank', x: 172, z: 2, ry: 0.8, w: 7, d: 6, h: 3.2, doors: [[2, 0.5]], wins: [[1, 0.5], [3, 0.5]], roof: 'gable', npc: 2, loot: 1 },
  { k: 'plank', x: -188, z: -118, ry: -0.6, w: 7, d: 6, h: 3.2, doors: [[2, 0.5]], wins: [[0, 0.5], [1, 0.5]], roof: 'gable', npc: 2, loot: 1 },
  { k: 'barn', x: -62, z: -14, ry: 0.2, w: 12, d: 9, h: 5, doors: [[2, 0.5], [0, 0.5]], wins: [[1, 0.5], [3, 0.5]], roof: 'gable', npc: 2, loot: 2 },
  // (v82) A GYÁR a nyugati szigeten (13 = a kerítés, a többi ehhez igazodik): csarnok, raktár, 2 őrtorony, konténerek; fegyveres őrök (g: 1)
  { k: 'fence', x: -345, z: -40, ry: 0, w: 64, d: 48, h: 2.8, npc: 0, loot: 0 },
  { k: 'factory', x: -357, z: -50, ry: 0, w: 26, d: 16, h: 8, doors: [[1, 0.5], [2, 0.25]], wins: [[0, 0.2], [0, 0.5], [0, 0.8], [3, 0.5], [2, 0.75]], roof: 'metal', npc: 4, loot: 3, chimney: 1, g: 1, at: 13, wm: 'conc' },
  { k: 'factory', x: -352, z: -23, ry: 0, w: 14, d: 9, h: 6, doors: [[1, 0.5]], wins: [[2, 0.5], [3, 0.5]], roof: 'metal', npc: 2, loot: 2, g: 1, at: 13, wm: 'metal' },
  { k: 'tower', x: -318, z: -60, ry: 0, w: 4, d: 4, h: 7, npc: 1, loot: 1, g: 1, at: 13 },
  { k: 'tower', x: -372, z: -24, ry: 0, w: 4, d: 4, h: 7, npc: 1, loot: 1, g: 1, at: 13 },
  { k: 'cont', x: -326, z: -27, ry: 0, w: 6, d: 2.4, h: 2.6, c: 0, at: 13 },
  { k: 'cont', x: -326, z: -27, ry: 0, w: 6, d: 2.4, h: 2.6, c: 1, y0: 2.6, at: 13 },
  { k: 'cont', x: -326, z: -31, ry: 0, w: 6, d: 2.4, h: 2.6, c: 2, at: 13 },
  { k: 'cont', x: -336, z: -50, ry: Math.PI / 2, w: 6, d: 2.4, h: 2.6, c: 1, at: 13 },
  { k: 'cont', x: -332, z: -56, ry: 0, w: 6, d: 2.4, h: 2.6, c: 0, at: 13 },
  // őszi sziget: faház, pajta
  { k: 'plank', x: -222, z: 302, ry: 0.4, w: 7, d: 6, h: 3.2, doors: [[2, 0.5]], wins: [[1, 0.5], [3, 0.5]], roof: 'gable', npc: 2, loot: 1 },
  { k: 'barn', x: -258, z: 336, ry: -0.3, w: 11, d: 8, h: 4.6, doors: [[0, 0.5]], wins: [[1, 0.5]], roof: 'gable', npc: 1, loot: 2 },
];
const _sb = new Map();
function structBase(S) { if (S.at != null) return structBase(STRUCTS[S.at]); const k = S.x + ',' + S.z; if (!_sb.has(k)) _sb.set(k, Math.max(1.4, islandH(S.x, S.z))); return _sb.get(k); }
const ROADS = [[124, 224, 176, 228], [148, 200, 152, 246], [132, 212, 136, 244], [-313.5, -43.5, -286, -36.5]];      // a város utcái (aszfalt) + a gyár kapuja előtt
const onRoad = (x, z) => ROADS.some(r => x > r[0] && x < r[2] && z > r[1] && z < r[3]);
const YARDS = STRUCTS.filter(S => S.k === 'fence');
const inYard = (x, z) => YARDS.some(S => Math.abs(x - S.x) < S.w / 2 + 0.5 && Math.abs(z - S.z) < S.d / 2 + 0.5);
// (v83) BÁNYA ALAGÚT: a gödör hegy felőli falából ~20 m-es folyosó a hegybe (ott a talaj le van vágva a gödör aljáig, fölötte kő tető és a hegy kőzete)
const qFloor = Q => Q.fl != null ? Q.fl : (Q.fl = islandH(Q.x, Q.z) - 4.6);
function mineCut(x, z) {
  let s = 0;
  for (const Q of QUARRY) {
    const ux = -Math.cos(Q.a), uz = -Math.sin(Q.a), dx = x - Q.x, dz = z - Q.z, t = dx * ux + dz * uz - (Q.r - 2), l = Math.abs(dz * ux - dx * uz);
    if (t < -2 || t > 23 || l > 4.4) continue;
    const a = l < 2.7 ? 1 : 1 - (l - 2.7) / 1.7, b = t > 21 ? 1 - (t - 21) / 2 : 1, w = Math.min(a, b), q = w * w * (3 - 2 * w); if (q > s) { s = q; mineCut.Q = Q; }
  }
  return s;
}
function mineNear(x, z, m) { for (const Q of QUARRY) { const ux = -Math.cos(Q.a), uz = -Math.sin(Q.a), dx = x - Q.x, dz = z - Q.z, t = dx * ux + dz * uz - (Q.r - 2), l = Math.abs(dz * ux - dx * uz); if (t > -2 - m && t < 23 + m && l < 4.4 + m) return true; } return false; }
function shapeH(x, z) { const h = shapeH0(x, z), s = mineCut(x, z); if (!s) return h; const f = qFloor(mineCut.Q) + (fbm(x * 0.2, z * 0.2, 31, 2) - 0.5) * 0.25; return f < h ? h + (f - h) * s : h; }
function shapeH0(x, z) {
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
  // (v81) az épületek alatt is sík
  for (const S of STRUCTS) {
    const dx = x - S.x, dz = z - S.z, c = Math.cos(S.ry), s0 = Math.sin(S.ry), lx = Math.abs(dx * c - dz * s0), lz = Math.abs(dx * s0 + dz * c);
    const o = Math.max(lx - S.w / 2 - 3, lz - S.d / 2 - 3, 0); if (o > 10) continue;
    const base = structBase(S), w = 1 - o / 10, s = w * w * (3 - 2 * w); h = h + (base - h) * s;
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
export const ISL_SUN = new THREE.Vector3(3, 5.5, 4).normalize(), ISL_HOR = 0xaebcc4;      // (v81) párás, szürkéskék horizont, alacsonyabb nap
// (v81) régi, kopott kő (sötétebb, foltos, nem virít)
function stoneTex() { return TEX.st || (TEX.st = ctex(512, 512, (g, w, h) => { const r = rng(9); g.fillStyle = '#3e3a33'; g.fillRect(0, 0, w, h); const bh = 42; for (let y = 0, row = 0; y < h; y += bh, row++) { let x = row % 2 ? -40 : 0; while (x < w) { const bw = 60 + r() * 70, v = 96 + r() * 40 | 0; g.fillStyle = `rgb(${v + 8},${v + 2},${v - 10})`; g.fillRect(x + 3, y + 3, bw - 6, bh - 6); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x + 3, y + bh - 9, bw - 6, 6); x += bw; } } speck(g, w, h, r, 12000, ['rgba(20,18,14,.3)', 'rgba(170,165,150,.12)', 'rgba(40,60,30,.2)'], 3); for (let i = 0; i < 22; i++) { g.fillStyle = r() < 0.5 ? 'rgba(30,50,20,.25)' : 'rgba(20,16,12,.25)'; g.beginPath(); g.arc(r() * w, r() * h, 10 + r() * 50, 0, 7); g.fill(); } })); }
export const ISL_TEX = { plank: () => plankTex(), stone: () => stoneTex(), brick: () => brickTex(), metal: () => metalTex() };
function brickTex() { return TEX.br || (TEX.br = ctex(512, 512, (g, w, h) => { const r = rng(41); g.fillStyle = '#4a4038'; g.fillRect(0, 0, w, h); const bh = 24; for (let y = 0, row = 0; y < h; y += bh, row++) { for (let x = row % 2 ? -26 : 0; x < w; x += 52) { const v = r(); g.fillStyle = `rgb(${110 + v * 40 | 0},${48 + v * 22 | 0},${34 + v * 16 | 0})`; g.fillRect(x + 2, y + 2, 48, bh - 4); } } speck(g, w, h, r, 9000, ['rgba(20,10,6,.25)', 'rgba(200,170,150,.1)'], 2); for (let i = 0; i < 18; i++) { g.fillStyle = 'rgba(15,12,10,.22)'; g.fillRect(r() * w, r() * h, 30 + r() * 90, 6 + r() * 40); } })); }
function plankTex() { return TEX.pl || (TEX.pl = ctex(256, 256, (g, w, h) => { const r = rng(47); g.fillStyle = '#3a2a1c'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 32) { const v = 70 + r() * 30 | 0; g.fillStyle = `rgb(${v},${v * 0.72 | 0},${v * 0.48 | 0})`; g.fillRect(x + 1, 0, 30, h); for (let i = 0; i < 9; i++) { g.strokeStyle = `rgba(25,15,8,${0.25 + r() * 0.3})`; g.lineWidth = 1; const xx = x + 3 + r() * 26; g.beginPath(); g.moveTo(xx, 0); g.lineTo(xx + (r() - 0.5) * 6, h); g.stroke(); } } g.fillStyle = 'rgba(20,12,6,.7)'; g.fillRect(0, h - 18, w, 18); speck(g, w, h, r, 1500, ['rgba(0,0,0,.25)'], 2); })); }
function concTex() { return TEX.cc || (TEX.cc = ctex(256, 256, (g, w, h) => { const r = rng(53); g.fillStyle = '#6b6a66'; g.fillRect(0, 0, w, h); speck(g, w, h, r, 6000, ['rgba(30,30,28,.25)', 'rgba(190,190,180,.15)'], 2); for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(40,38,34,.18)'; g.beginPath(); g.arc(r() * w, r() * h, 8 + r() * 40, 0, 7); g.fill(); } g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); })); }
function metalTex() { return TEX.mt || (TEX.mt = ctex(256, 256, (g, w, h) => { const r = rng(59); for (let x = 0; x < w; x += 8) { const v = 70 + (x % 16 ? 18 : 0); g.fillStyle = `rgb(${v},${v + 4},${v + 6})`; g.fillRect(x, 0, 8, h); } for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${110 + r() * 40 | 0},50,20,${0.2 + r() * 0.3})`; g.fillRect(r() * w, r() * h, 6 + r() * 40, 4 + r() * 60); } })); }
function sandTex() { return TEX.sd || (TEX.sd = ctex(256, 256, (g, w, h) => { const r = rng(61); g.fillStyle = '#9c8058'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 32) for (let x = (y / 32) % 2 ? -24 : 0; x < w; x += 48) { const v = r(); g.fillStyle = `rgb(${176 + v * 30 | 0},${146 + v * 24 | 0},${100 + v * 20 | 0})`; g.fillRect(x + 2, y + 2, 44, 28); } speck(g, w, h, r, 4000, ['rgba(80,60,30,.25)', 'rgba(230,210,170,.15)'], 2); })); }
function floorTex() { return TEX.fl || (TEX.fl = ctex(256, 256, (g, w, h) => { const r = rng(67); g.fillStyle = '#241a12'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 26) { const v = 60 + r() * 26 | 0; g.fillStyle = `rgb(${v + 10},${v * 0.7 | 0},${v * 0.45 | 0})`; g.fillRect(0, y + 1, w, 24); } speck(g, w, h, r, 2500, ['rgba(0,0,0,.3)', 'rgba(150,120,90,.1)'], 2); })); }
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
// (v82) 11 őszi fa, 12 nyírfa, 13 kidőlt rönk, 14 tuskó, 15 páfrány
export const NODE_K = ['tree', 'tree', 'bush', 'stone', 'iron', 'sulfur', 'coal', 'pebble', 'tree', 'tree', 'tree', 'tree', 'tree', 'tree', 'tree', 'bush'];
// ---- (v82) LEVÉLKÁRTYÁK: a lomb sok kis, átlátszó hátterű levélcsomóból áll (nem egy színű gömb) ----
function leafTex() { return TEX.lf || (TEX.lf = ctex(256, 256, (g, w, h) => { const r = rng(311); g.clearRect(0, 0, w, h);
  for (let i = 0; i < 110; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 104, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, L = 13 + r() * 12, W = 5.5 + r() * 4.5, l = (95 + d * 0.9 + r() * 70) | 0;
    g.save(); g.translate(x, y); g.rotate(r() * 6.283); g.fillStyle = `rgb(${l * 0.93 | 0},${l},${l * 0.84 | 0})`; g.beginPath(); g.ellipse(0, 0, L, W, 0, 0, 6.283); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L, 0); g.stroke(); g.restore(); }
}, false)); }
function needleTex() { return TEX.nd || (TEX.nd = ctex(256, 128, (g, w, h) => { const r = rng(317); g.clearRect(0, 0, w, h); g.lineCap = 'round';
  g.strokeStyle = 'rgb(110,96,80)'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 64); g.lineTo(248, 64); g.stroke();
  for (let x = 2; x < 246; x += 2.1) { const k = 1 - x / 300; for (const s of [-1, 1]) { const l = (110 + r() * 130) | 0, len = (30 + r() * 28) * k; g.strokeStyle = `rgb(${l * 0.9 | 0},${l},${l * 0.84 | 0})`; g.lineWidth = 1.5 + r() * 1.2; g.beginPath(); g.moveTo(x, 64); g.lineTo(x + len * 0.5, 64 + s * len); g.stroke(); } }
}, false)); }
function grassTex() { return TEX.gs || (TEX.gs = ctex(128, 128, (g, w, h) => { const r = rng(331); g.clearRect(0, 0, w, h);
  for (let i = 0; i < 48; i++) { const x = 6 + r() * 116, H = 50 + r() * 76, b = (r() - 0.5) * 34, W = 2.2 + r() * 2.4, l = (150 + r() * 100) | 0; g.fillStyle = `rgb(${l * 0.95 | 0},${l},${l * 0.84 | 0})`; g.beginPath(); g.moveTo(x - W, 128); g.quadraticCurveTo(x + b * 0.3, 128 - H * 0.6, x + b, 128 - H); g.quadraticCurveTo(x + b * 0.3 + W * 0.3, 128 - H * 0.6, x + W, 128); g.closePath(); g.fill(); }
}, false)); }
const _cn = new THREE.Vector3(), _ce = new THREE.Euler(), _cq = new THREE.Quaternion();
function Cards() {
  const P = [], N = [], U = [], Cc = [];
  return {
    // o: kezdőpont, ax: hossz irány, ay: szélesség irány; x0..x1 hossz, w szélesség; ctr: a lomb közepe (kerek fény), ub: mennyire felfelé
    q(o, ax, ay, x0, x1, w, tint, ctr, ub = 0.4) {
      const V = [];
      for (const [a, b, u, v] of [[x0, -w / 2, 0, 0], [x1, -w / 2, 1, 0], [x1, w / 2, 1, 1], [x0, w / 2, 0, 1]]) { const px = o.x + ax.x * a + ay.x * b, py = o.y + ax.y * a + ay.y * b, pz = o.z + ax.z * a + ay.z * b; _cn.set(px - ctr.x, py - ctr.y, pz - ctr.z).normalize(); _cn.y += ub; _cn.normalize(); V.push([px, py, pz, _cn.x, _cn.y, _cn.z, u, v]); }
      for (const t of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) { const z = V[t]; P.push(z[0], z[1], z[2]); N.push(z[3], z[4], z[5]); U.push(z[6], z[7]); Cc.push(tint[0], tint[1], tint[2]); }
    },
    geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); return g; },
  };
}
const withUV = g => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
function leafy(L, cd, kind) { const g = mergeGeometries([mergeGeometries(L.map(withUV), false), cd.geo()], true); g.userData.leaf = kind; return g; }
const rq = r => { _ce.set(r() * 6.283, r() * 6.283, r() * 6.283); return _cq.setFromEuler(_ce); };
const tk = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
function trunkG(L, h, r0, r1, col, seed, bend = 0.1) {
  const g = new THREE.CylinderGeometry(r0, r1, h, 8, 4).translate(0, h / 2, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin(y * 0.7 + seed) * bend * y / h); } g.computeVertexNormals(); L.push(vcol(g, col, 0.14, seed));
  for (let k = 0; k < 4; k++) { const a = k * 1.571 + seed; L.push(vcol(new THREE.ConeGeometry(r1 * 0.45, 0.7, 5).translate(0, 0.35, 0).rotateZ(-1.95).rotateY(a).translate(Math.cos(a) * r1 * 0.5, 0.28, -Math.sin(a) * r1 * 0.5), col, 0.12, seed + k)); }      // gyökerek
}
function limb(L, A, B, r0, r1, col, seed) { const d = new THREE.Vector3().subVectors(B, A), len = d.length(); const g = new THREE.CylinderGeometry(r1, r0, len, 5).translate(0, len / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(A.x, A.y, A.z); L.push(vcol(g, col, 0.08, seed)); }
// lombos fa: törzs, ágak, lomb-csomók; minden csomóban sötét belső mag + sok levélkártya
function broadTree(o) {
  const L = [], cd = Cards(), r = rng(o.seed), th = o.th, top = new THREE.Vector3(0, th, 0), ctr = new THREE.Vector3(0, th + 1.5, 0);
  trunkG(L, th + 0.8, o.r0 || 0.2, o.r1 || 0.36, o.bark, o.seed);
  for (const [x, y, z, s] of o.lobes) {
    const c = new THREE.Vector3(x, th + y, z); limb(L, top, c.clone().lerp(top, 0.3), 0.13 * (o.r0 ? o.r0 / 0.2 : 1), 0.06, o.bark, o.seed + 3);
    L.push(vcol(new THREE.IcosahedronGeometry(s * 0.66, 0).translate(c.x, c.y, c.z), o.core, 0.18, o.seed + 5));
    const n = Math.round(5 + s * s * 3.2);
    for (let i = 0, t = 0; i < n && t < 400; t++) {
      const dx = r() * 2 - 1, dy = r() * 2 - 1, dz = r() * 2 - 1; if (dx * dx + dy * dy + dz * dz > 1) continue; i++;
      const p = new THREE.Vector3(c.x + dx * s * 0.95, c.y + dy * s * 0.8, c.z + dz * s * 0.95), q = rq(r), ax = new THREE.Vector3(1, 0, 0).applyQuaternion(q), ay = new THREE.Vector3(0, 0, 1).applyQuaternion(q), S = (1.15 + r() * 0.6) * (o.cs || 1);
      const G = o.G[(r() * o.G.length) | 0], k = (0.72 + 0.28 * Math.min(1, Math.hypot(dx, dy, dz))) * (0.9 + dy * 0.12) * (0.88 + r() * 0.24) * (o.lk || 1.9);
      cd.q(p, ax, ay, -S / 2, S / 2, S, tk(G, k), ctr, 0.35);
    }
  }
  return leafy(L, cd, 'leaf');
}
// fenyő: emeletenként sugarasan lelógó tűlevelű ágak (kártyák), bent sötét kúp
function pineTree(G, seed, snow) {
  const L = [], cd = Cards(), r = rng(seed), ctr = new THREE.Vector3(0, 4.2, 0), core = snow ? C(0x8a969c) : C(0x1e3424), T = 8;
  trunkG(L, 8.2, 0.12, 0.3, C(0x4a3626), seed, 0.04);
  for (let i = 0; i < T; i++) {
    const y = 1.6 + i * 0.82, R = 2.6 * (1 - i / (T + 0.6)) + 0.35, n = Math.max(5, 9 - (i >> 1));
    L.push(vcol(new THREE.ConeGeometry(R * 0.5, 1.3, 7).translate(0, y + 0.35, 0), core, 0.12, seed + i));
    for (let k = 0; k < n; k++) {
      const a = k / n * 6.283 + i * 0.9 + r() * 0.4, dr = 0.28 + r() * 0.25 + i * 0.02, ca = Math.cos(a), sa = Math.sin(a);
      const ax = new THREE.Vector3(ca * Math.cos(dr), -Math.sin(dr), sa * Math.cos(dr)), ay = new THREE.Vector3(-sa, 0, ca), o = new THREE.Vector3(ca * 0.1, y + 0.3, sa * 0.1);
      const Gc = G[(r() * G.length) | 0], kk = (0.78 + 0.3 * (i / T) + r() * 0.16) * 2.4, t0 = tk(Gc, kk), t = snow && r() < 0.75 ? [t0[0] * 0.4 + 1.0, t0[1] * 0.4 + 1.03, t0[2] * 0.4 + 1.1] : t0;
      cd.q(o, ax, ay, 0, R, 0.8 + R * 0.35, t, ctr, 0.5);
      if (k % 2 === 0) { const az = new THREE.Vector3().crossVectors(ax, ay).normalize(); cd.q(o, ax, az, 0.2, R * 0.85, 0.45 + R * 0.2, tk(t, 0.85), ctr, 0.5); }
    }
  }
  for (let k = 0; k < 3; k++) { const a = k * 1.05; cd.q(new THREE.Vector3(0, 7.5, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), 0, 1.3, 0.7, tk(G[0], 2.1), ctr, 0.5); }
  return leafy(L, cd, 'needle');
}
function nodeGeo(v) {
  if (v === 0) return pineTree([C(0x24402a), C(0x2a4a2e), C(0x203a26), C(0x2e5032), C(0x274630)], 101);
  if (v === 8) return pineTree([C(0x26402e), C(0x2c4834), C(0x223a2a)], 108, true);
  const LOB = [[0, 1.3, 0, 2.1], [1.4, 0.6, 0.4, 1.6], [-1.2, 0.8, -0.5, 1.7], [0.2, 0.6, 1.4, 1.5], [-0.3, 2.2, -0.2, 1.5], [0.9, 1.7, -1.0, 1.3], [-1.1, 0.3, 1.0, 1.2]];
  if (v === 1) return broadTree({ seed: 201, th: 3.4, bark: C(0x5a4232), core: C(0x1a2a14), G: [C(0x3a5a26), C(0x34522a), C(0x42622c), C(0x2f4c22), C(0x4a6a2e)], lobes: LOB });
  if (v === 11) return broadTree({ seed: 211, th: 3.2, bark: C(0x4e3a2c), core: C(0x3a2414), G: [C(0xa0582a), C(0xb8722e), C(0x8a3a22), C(0xb89a3a), C(0x6a6a2a), C(0x9a4a26)], lobes: LOB.map(([x, y, z, s]) => [x * 1.05, y, z * 1.05, s]) });
  if (v === 12) return broadTree({ seed: 221, th: 4.6, r0: 0.11, r1: 0.19, bark: C(0xc8c2b6), core: C(0x2a3418), cs: 0.85, lk: 2.0, G: [C(0x7a8a34), C(0x62782c), C(0x8e9a3a), C(0x9a8e34)], lobes: [[0, 1.2, 0, 1.5], [0.9, 0.4, 0.3, 1.1], [-0.8, 0.7, -0.4, 1.15], [0.2, 2.2, 0.1, 1.1], [-0.2, -0.4, 0.8, 0.95]] });
  if (v === 2) {      // bokor: sötét mag + levélkártyák + kevés bogyó
    // (v85) részletesebb bokor: ágacskák a tövénél, 3 dombos levélcsomó, bent sötétebb, kint világosabb levelek, a tetején friss hajtások, bogyófürtök levélkével
    const L = [], cd = Cards(), r = rng(91), ctr = new THREE.Vector3(0, 0.5, 0), G = [C(0x33502a), C(0x3c5a2c), C(0x2c4622), C(0x46602e)], GO = [C(0x4e6a30), C(0x58743a), C(0x466228), C(0x62803c)];
    const LOBE = [[0, 0.5, 0, 0.75], [0.5, 0.38, 0.3, 0.55], [-0.45, 0.36, -0.25, 0.58], [0.1, 0.34, -0.55, 0.5], [-0.25, 0.4, 0.5, 0.5]];
    for (const [x, y, z, s] of LOBE) L.push(vcol(new THREE.IcosahedronGeometry(s * 0.5, 1).scale(1.1, 0.72, 1.1).translate(x, y * 0.9, z), C(0x22361f), 0.18, 21 + x * 9));
    for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283 + r() * 0.5, tl = 0.32 + r() * 0.12; L.push(vcol(new THREE.CylinderGeometry(0.012, 0.026, 0.5, 4).translate(0, 0.25, 0).rotateZ(tl).rotateY(a), C(0x4a3626), 0.12, 60 + k)); }
    for (let i = 0, t = 0; i < 46 && t < 800; t++) {
      const [lx, ly, lz, ls] = LOBE[(r() * LOBE.length) | 0], dx = r() * 2 - 1, dy = r() * 2 - 1, dz = r() * 2 - 1, dd = dx * dx + dy * dy + dz * dz; if (dd > 1) continue; i++;
      const out = Math.sqrt(dd) > 0.5, p = new THREE.Vector3(lx + dx * ls, Math.max(0.16, ly + dy * ls * 0.75), lz + dz * ls), q = rq(r), S = (out ? 0.5 : 0.68) + r() * 0.32;
      cd.q(p, new THREE.Vector3(1, 0, 0).applyQuaternion(q), new THREE.Vector3(0, 0, 1).applyQuaternion(q), -S / 2, S / 2, S, tk((out ? GO : G)[(r() * 4) | 0], (0.78 + dy * 0.16 + r() * 0.2) * 1.95), ctr, 0.42);
    }
    for (let k = 0; k < 6; k++) { const a = r() * 6.283, d = r() * 0.35; cd.q(new THREE.Vector3(Math.cos(a) * d, 0.78 + r() * 0.12, Math.sin(a) * d), new THREE.Vector3(Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3).normalize(), new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), 0, 0.34, 0.3, tk(C(0x7a9a44), 1.9), ctr, 0.5); }
    for (let i = 0; i < 6; i++) { const a = r() * 6.28, y = 0.32 + r() * 0.4, d = 0.72 + r() * 0.12, cx = Math.cos(a) * d, cz = Math.sin(a) * d;
      for (let j = 0; j < 3; j++) L.push(vcol(new THREE.SphereGeometry(0.045 - j * 0.005, 6, 4).translate(cx + (j - 1) * 0.045, y - (j % 2) * 0.04, cz + (j - 1) * 0.02), j ? C(0x6e121c) : C(0x9a1e2a), 0.1, 40 + i * 3 + j)); }
    return leafy(L, cd, 'leaf');
  }
  if (v === 15) {     // páfrány: ívesen lehajló levelek
    const L = [], cd = Cards(), r = rng(151), ctr = new THREE.Vector3(0, 0.2, 0), G = [C(0x3e6026), C(0x4a6a2a), C(0x365422)];
    L.push(vcol(new THREE.IcosahedronGeometry(0.12, 0).translate(0, 0.05, 0), C(0x2a3a1a), 0.1, 2));
    for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283 + r() * 0.4, ca = Math.cos(a), sa = Math.sin(a), ay = new THREE.Vector3(-sa, 0, ca), o = new THREE.Vector3(0, 0.05, 0); const t = tk(G[k % 3], 2.0 * (0.85 + r() * 0.3));
      for (let j = 0; j < 3; j++) { const dr = -0.9 + j * 0.55 + r() * 0.15, ax = new THREE.Vector3(ca * Math.cos(dr), -Math.sin(dr), sa * Math.cos(dr)), Ls = 0.42 - j * 0.06; cd.q(o, ax, ay, 0, Ls, 0.42 - j * 0.1, t, ctr, 0.6); o.addScaledVector(ax, Ls * 0.96); } }
    return leafy(L, cd, 'needle');
  }
  if (v === 9) {      // pálma: ívelt törzs, lelógó (tűlevél kártyás) levelek
    const L = [], cd = Cards(), r = rng(99), ctr = new THREE.Vector3(1.0, 6.4, 0);
    for (let i = 0; i < 7; i++) L.push(vcol(new THREE.CylinderGeometry(0.17 - i * 0.012, 0.2 - i * 0.012, 0.95, 7).translate(0, 0.47, 0).rotateZ(-0.05 * i).translate(i * i * 0.025, i * 0.92, 0), i % 2 ? C(0x6a5440) : C(0x5a4636), 0.08, 50 + i));
    for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283 + r() * 0.3, ca = Math.cos(a), sa = Math.sin(a), ay = new THREE.Vector3(-sa, 0, ca), o = new THREE.Vector3(1.0, 6.5, 0), t = tk(k % 2 ? C(0x3f5e24) : C(0x4a6a2a), 2.0);
      for (let j = 0; j < 3; j++) { const dr = -0.3 + j * 0.45, ax = new THREE.Vector3(ca * Math.cos(dr), -Math.sin(dr), sa * Math.cos(dr)); cd.q(o, ax, ay, 0, 1.0, 1.1 - j * 0.25, t, ctr, 0.4); o.addScaledVector(ax, 0.97); } }
    return leafy(L, cd, 'needle');
  }
  if (v === 13) {     // kidőlt rönk mohával
    const L = [], cd = Cards(), r = rng(131), B = C(0x4a3828);
    const g = new THREE.CylinderGeometry(0.28, 0.32, 3.2, 9, 3).rotateZ(Math.PI / 2).translate(0, 0.27, 0); L.push(vcol(g, B, 0.16, 3));
    for (const s of [-1, 1]) L.push(vcol(new THREE.CylinderGeometry(0.25, 0.25, 0.02, 9).rotateZ(Math.PI / 2).translate(s * 1.605, 0.27, 0), C(0x8a6a48), 0.08, 4));
    L.push(vcol(new THREE.CylinderGeometry(0.06, 0.09, 0.8, 5).rotateZ(-0.7).translate(0.4, 0.6, 0.1), B, 0.1, 5));
    for (let i = 0; i < 7; i++) { const x = (r() - 0.5) * 2.6, a = r() * 6.28; cd.q(new THREE.Vector3(x, 0.5, 0), new THREE.Vector3(Math.cos(a), 0.15, Math.sin(a)).normalize(), new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), -0.3, 0.3, 0.6, tk(C(0x3a5a22), 1.8), new THREE.Vector3(x, 0.2, 0), 0.8); }
    return leafy(L, cd, 'leaf');
  }
  // (v82) kidolgozott ércek: a kőből kiálló kristályok / rögök (vas: rozsdás + fémes, kén: sárga kristályok, szén: fekete rögök); a kő mohás
  if (v >= 3 && v <= 6) {
    const r = rng(300 + v), base = [C(0x6a665e), C(0x5e5650), C(0x6a665c), C(0x45434a)][v - 3];
    const g = rockGeo(30 + v, 1.0, 0.75, 0.85, base, null, 0), col = g.attributes.color, nor = g.attributes.normal;
    // (v83) moha: halvány zöldes árnyalat a felső lapokon + nagyon apró, halványzöld pöttyök (nem nagy sötét foltok)
    const L = [g], pp = g.attributes.position, mC = [C(0x86a262), C(0x98b272), C(0x76924f)];
    for (let i = 0; i < col.count; i += 3) if (nor.getY(i) > 0.6 && r() < (v === 3 ? 0.5 : 0.3)) {
      const k = 0.18 + r() * 0.14; for (let j = 0; j < 3; j++) col.setXYZ(i + j, col.getX(i + j) * (1 - k) + mC[0][0] * k, col.getY(i + j) * (1 - k) + mC[0][1] * k, col.getZ(i + j) * (1 - k) + mC[0][2] * k);
      const nd = 2 + ((r() * 4) | 0);
      for (let d = 0; d < nd; d++) { let a = r(), b = r(); if (a + b > 1) { a = 1 - a; b = 1 - b; } const px = pp.getX(i) + (pp.getX(i + 1) - pp.getX(i)) * a + (pp.getX(i + 2) - pp.getX(i)) * b, py = pp.getY(i) + (pp.getY(i + 1) - pp.getY(i)) * a + (pp.getY(i + 2) - pp.getY(i)) * b, pz = pp.getZ(i) + (pp.getZ(i + 1) - pp.getZ(i)) * a + (pp.getZ(i + 2) - pp.getZ(i)) * b, s = 0.012 + r() * 0.02; L.push(vcol(new THREE.OctahedronGeometry(s, 0).scale(1, 0.35, 1).translate(px, py + 0.003, pz), mC[(r() * 3) | 0], 0.06, 500 + i + d)); }
    }
    if (v === 3) { L.push(rockGeo(41, 0.38, 0.28, 0.32, C(0x625e56)).translate(0.95, -0.05, 0.35)); L.push(rockGeo(42, 0.3, 0.22, 0.26, C(0x6e6a62)).translate(-0.8, -0.05, -0.6)); return mergeGeometries(L, false); }
    const ore = v === 4 ? [C(0x9a5a2e), C(0x7a3e22), C(0xb4b8bc), C(0x8a4a26)] : v === 5 ? [C(0xd8c440), C(0xe8d860), C(0xb8a030)] : [C(0x141416), C(0x1e1e22), C(0x2a2a2e)], n = v === 6 ? 11 : 9;
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, el = 0.15 + r() * 1.05, dir = new THREE.Vector3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), s = 0.13 + r() * 0.15;
      const c = v === 5 ? new THREE.CylinderGeometry(s * 0.42, s * 0.6, s * 2.8, 6).translate(0, s * 1.1, 0) : v === 6 ? new THREE.DodecahedronGeometry(s * 1.25, 0) : new THREE.OctahedronGeometry(s * 1.15, 0).scale(1, 1.5, 1);
      c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)); c.translate(dir.x * 0.78, 0.32 + dir.y * 0.52, dir.z * 0.68); L.push(vcol(c, ore[i % ore.length], 0.15, 300 + v * 20 + i));
      if (v === 5 && r() < 0.6) { const c2 = new THREE.CylinderGeometry(s * 0.3, s * 0.42, s * 1.8, 6).translate(0, s * 0.7, 0).rotateZ(0.5).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)).translate(dir.x * 0.78, 0.32 + dir.y * 0.52, dir.z * 0.68); L.push(vcol(c2, ore[(i + 1) % ore.length], 0.12, 400 + i)); }
    }
    return mergeGeometries(L, false);
  }
  if (v === 14) {     // tuskó
    const L = [], B = C(0x4e3a2a);
    L.push(vcol(new THREE.CylinderGeometry(0.32, 0.4, 0.55, 9).translate(0, 0.27, 0), B, 0.16, 7)); L.push(vcol(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 9).translate(0, 0.555, 0), C(0x9a7a54), 0.1, 8));
    for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.3; L.push(vcol(new THREE.ConeGeometry(0.14, 0.6, 5).translate(0, 0.3, 0).rotateZ(-1.95).rotateY(a).translate(Math.cos(a) * 0.25, 0.2, -Math.sin(a) * 0.25), B, 0.12, 9 + k)); }
    return mergeGeometries(L, false);
  }
  return nodeGeoOld(v);
}
function rockGeo(seed, sx, sy, sz, base, spot, spotN) {
  let g = new THREE.DodecahedronGeometry(1, 0); g = g.toNonIndexed(); const p = g.attributes.position, r = rng(seed);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.78 + 0.32 * vnoise(x * 2.1 + 3, z * 2.1 + y * 1.7, seed); p.setXYZ(i, x * sx * k, Math.max(-0.15, y) * sy * k + sy * 0.35, z * sz * k); }
  g.computeVertexNormals(); const a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) { const sp = spot && r() < spotN, c = sp ? spot : base, k = 0.82 + r() * 0.3; for (let j = 0; j < 3; j++) { a[(i + j) * 3] = c[0] * k; a[(i + j) * 3 + 1] = c[1] * k; a[(i + j) * 3 + 2] = c[2] * k; } }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
}
function nodeGeoOld(v) {
  // (v81) visszafogott, természetes színek (nem virít); 8 = havas fenyő, 9 = pálma, 10 = kaktusz
  const L = [], B = C(0x5a4232), B2 = C(0x4a3626);
  const pine = (G, snow) => { L.push(vcol(new THREE.CylinderGeometry(0.15, 0.32, 3.2, 7).translate(0, 1.6, 0), B2, 0.12, 1)); for (let i = 0; i < 5; i++) { const g = new THREE.ConeGeometry(2.3 - i * 0.4, 2.0, 9, 1).rotateY(i * 0.5).translate(0, 2.2 + i * 1.05, 0), p = g.attributes.position; for (let j = 0; j < p.count; j++) if (p.getY(j) < 2.2 + i * 1.05 - 0.9) { const a = Math.atan2(p.getZ(j), p.getX(j)); p.setY(j, p.getY(j) - 0.25 - 0.2 * Math.sin(a * 3 + i)); } g.computeVertexNormals(); L.push(vcol(g, G[i % G.length], 0.2, 3 + i)); if (snow) L.push(vcol(new THREE.ConeGeometry(1.7 - i * 0.32, 0.9, 9).rotateY(i * 0.5).translate(0, 2.75 + i * 1.05, 0), C(0xe6ecf0), 0.05, 13 + i)); } };
  if (v === 0) pine([C(0x24402a), C(0x2a4a2e), C(0x203a26), C(0x2e5032), C(0x274630)]);
  else if (v === 8) pine([C(0x26402e), C(0x2c4834), C(0x223a2a)], true);
  else if (v === 1) { // lombos: törzs, 2 ág, 6 lombgömb
    L.push(vcol(new THREE.CylinderGeometry(0.2, 0.36, 3.6, 7).translate(0, 1.8, 0), B, 0.1, 2));
    L.push(vcol(new THREE.CylinderGeometry(0.08, 0.12, 1.6, 5).rotateZ(0.8).translate(0.55, 3.4, 0), B, 0.1, 4)); L.push(vcol(new THREE.CylinderGeometry(0.08, 0.12, 1.5, 5).rotateX(-0.8).translate(0, 3.3, 0.5), B, 0.1, 5));
    const G = [C(0x3a5a26), C(0x34522a), C(0x42622c), C(0x2f4c22), C(0x3e5e2a), C(0x365424)];
    [[0, 4.9, 0, 2.2], [1.3, 4.2, 0.4, 1.6], [-1.1, 4.4, -0.5, 1.7], [0.2, 4.2, 1.3, 1.5], [-0.3, 5.8, -0.2, 1.4], [0.9, 5.2, -0.9, 1.2]].forEach(([x, y, z, s], i) => L.push(vcol(new THREE.IcosahedronGeometry(s, 1).rotateY(i).translate(x, y, z), G[i], 0.22, 9 + i)));
  } else if (v === 9) { // pálma: ívelt törzs, lelógó levelek
    for (let i = 0; i < 7; i++) L.push(vcol(new THREE.CylinderGeometry(0.17 - i * 0.012, 0.2 - i * 0.012, 0.95, 7).translate(0, 0.47, 0).rotateZ(-0.05 * i).translate(i * i * 0.025, i * 0.92, 0), i % 2 ? C(0x6a5440) : C(0x5a4636), 0.08, 50 + i));
    for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283, g = new THREE.BoxGeometry(2.6, 0.04, 0.5).translate(1.3, 0, 0), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const x = p.getX(j); p.setY(j, p.getY(j) - x * x * 0.16); p.setZ(j, p.getZ(j) * (1 - x / 3)); } g.computeVertexNormals(); g.rotateY(a).translate(1.0, 6.45, 0); L.push(vcol(g, k % 2 ? C(0x3f5e24) : C(0x4a6a2a), 0.15, 60 + k)); }
  } else if (v === 10) { // kaktusz: törzs + 2 kar
    const G = C(0x3e5a32); L.push(vcol(new THREE.CylinderGeometry(0.28, 0.32, 3.0, 9).translate(0, 1.5, 0), G, 0.1, 70)); L.push(vcol(new THREE.SphereGeometry(0.28, 9, 5, 0, 6.283, 0, 1.6).translate(0, 3.0, 0), G, 0.1, 71));
    for (const s of [-1, 1]) { L.push(vcol(new THREE.CylinderGeometry(0.16, 0.16, 0.6, 8).rotateZ(Math.PI / 2).translate(s * 0.55, 1.4 + (s > 0 ? 0.4 : 0), 0), G, 0.1, 72)); L.push(vcol(new THREE.CylinderGeometry(0.16, 0.17, 1.0, 8).translate(s * 0.82, 1.9 + (s > 0 ? 0.4 : 0), 0), G, 0.1, 73)); }
  } else if (v === 2) { // bokor (kevés sötétpiros bogyóval)
    [[0, 0.5, 0, 0.7], [0.5, 0.38, 0.25, 0.5], [-0.45, 0.4, -0.15, 0.55], [0.1, 0.35, -0.5, 0.48]].forEach(([x, y, z, s], i) => L.push(vcol(new THREE.IcosahedronGeometry(s, 1).rotateY(i * 1.3).translate(x, y, z), i % 2 ? C(0x33502a) : C(0x3c5a2c), 0.2, 20 + i)));
    const r = rng(77); for (let i = 0; i < 10; i++) { const a = r() * 6.28, y = 0.3 + r() * 0.5, d = 0.6 + r() * 0.12; L.push(vcol(new THREE.SphereGeometry(0.05, 5, 4).translate(Math.cos(a) * d, y, Math.sin(a) * d), C(0x8a1a24), 0.1, 40 + i)); }
  } else if (v === 7) return rockGeo(71, 0.3, 0.18, 0.24, C(0x6e6a62));
  else { const S = [null, null, null, C(0x6a665e), C(0x625a54), C(0x66645a), C(0x3a3a3c)][v], SP = [null, null, null, C(0x5a564e), C(0x9a5a30), C(0xc8aa30), C(0x121214)][v]; return rockGeo(30 + v, 1.0, 0.75, 0.85, S, SP, v === 3 ? 0.25 : v === 6 ? 0.5 : 0.35); }
  return mergeGeometries(L, false);
}
// ütköző (fal) és ütés-célpont mérete típusonként: [félszélesség, magasság]
const NODE_COL = [[0.22, 6.5], [0.26, 6.5], [0.42, 1.0], [0.85, 1.1], [0.85, 1.1], [0.85, 1.1], [0.85, 1.1], null, [0.22, 6.5], [0.2, 6.5], [0.3, 3.2], [0.26, 6.5], [0.16, 7], [0.3, 0.55], [0.36, 0.55], null];
const NODE_HIT = [[0.42, 3.4], [0.45, 3.6], [0.95, 1.2], [1.0, 1.3], [1.0, 1.3], [1.0, 1.3], [1.0, 1.3], [0.38, 0.4], [0.42, 3.4], [0.4, 3.4], [0.45, 2.6], [0.45, 3.6], [0.35, 3.6], [1.4, 0.65], [0.45, 0.65], [0.6, 0.6]];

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
  const terMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: detailTex() });      // (v81) sima árnyalás (nem szögletes)
  // (v81) tájegységenként: fű 1-2-3, föld, szikla, part
  const BIO = {
    forest: { g: [C(0x4a6a2c), C(0x58753a), C(0x3b5624)], dirt: C(0x5e4c34), rock: C(0x6e6a62), sand: C(0xb8a47a) },
    town: { g: [C(0x52683a), C(0x5e7240), C(0x465c30)], dirt: C(0x5a4a36), rock: C(0x6a665e), sand: C(0xb0a07a) },
    snow: { g: [C(0xdfe5ea), C(0xd2dae2), C(0xe9eef2)], dirt: C(0x9aa2aa), rock: C(0x4e5054), sand: C(0xa8a6a0) },
    desert: { g: [C(0xc9a462), C(0xd4b070), C(0xbe9858)], dirt: C(0xa88650), rock: C(0x9a7e5a), sand: C(0xd0b47a) },
    mount: { g: [C(0x4e5e36), C(0x5a6840), C(0x44522e)], dirt: C(0x5a5040), rock: C(0x6a6660), sand: C(0xa89c80), snow: C(0xe4e9ee) },
    indust: { g: [C(0x66673f), C(0x737048), C(0x5a5c38)], dirt: C(0x5a5448), rock: C(0x66625c), sand: C(0xb0a07a) },
    autumn: { g: [C(0x5e6a2e), C(0x6e7034), C(0x526026)], dirt: C(0x5e4a30), rock: C(0x6e6a62), sand: C(0xb8a47a) },
  };
  const cConc = C(0x5e5c58);
  const cSea = C(0x8a7d5e), cDeep = C(0x1a2e36), cQ = C(0x5e5a54), cAsph = C(0x3a3a38);
  const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const chunks = [], NC = Math.ceil(HALF * 2 / TCH), per = TCH / CELL;
  for (let cj = 0; cj < NC; cj++) for (let ci = 0; ci < NC; ci++) {
    const i0 = ci * per, j0 = cj * per, n = per + 1, pos = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), idx = [];
    let lo = 1e9, hi = -1e9;
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
      const i = Math.min(NG - 1, i0 + a), j = Math.min(NG - 1, j0 + b), x = -HALF + i * CELL, z = -HALF + j * CELL, h = HG[j * NG + i], q = (b * n + a);
      pos[q * 3] = x; pos[q * 3 + 1] = h; pos[q * 3 + 2] = z; uv[q * 2] = x / 5; uv[q * 2 + 1] = z / 5; lo = Math.min(lo, h); hi = Math.max(hi, h);
      const s = slope(x, z), nz = fbm(x * 0.05, z * 0.05, 41, 3); let c;
      const nz2 = fbm(x * 0.16, z * 0.16, 43, 2), P = BIO[ISLES[isleAt(x, z)].b] || BIO.forest, G = P.g;
      if (h < 0.3) c = mix3(cSea, cDeep, Math.min(1, Math.max(0, -h / 5)));                            // tengerfenék
      else if (h < 1.1) c = P.sand;                                                                     // part
      else if (s > 0.75 || h > (P.snow ? 19 : 30)) c = P.rock;                                                        // szikla
      else { c = nz > 0.55 ? mix3(G[0], G[2], (nz - 0.55) * 3) : mix3(G[1], G[0], nz / 0.55); if (nz2 > 0.62) c = mix3(c, P.dirt, Math.min(1, (nz2 - 0.62) * 5)); }      // fű, földes foltok
      if (h >= 1.1 && h < 1.7 && s <= 0.6) c = mix3(P.sand, c, (h - 1.1) / 0.6);
      if (s > 0.5 && s <= 0.75 && h >= 1.1) c = mix3(c, P.rock, (s - 0.5) * 4);
      if (P.snow && h > 24) c = mix3(c, P.snow, Math.min(1, (h - 24) / 5) * (s < 1.2 ? 1 : 0.45));      // havas csúcsok
      if (onRoad(x, z)) c = mix3(cAsph, P.dirt, nz2 * 0.3); else if (inYard(x, z)) c = mix3(cConc, P.dirt, nz2 * 0.35);
      { const k = 0.9 + nz2 * 0.2; c = [c[0] * k, c[1] * k, c[2] * k]; }
      for (const Q of QUARRY) { const d = Math.hypot(x - Q.x, z - Q.z); if (d < Q.r + 6) c = mix3(c, cQ, Math.min(1, Math.max(0, (Q.r + 6 - d) / 6))); }
      { const ms = mineCut(x, z); if (ms > 0) c = mix3(c, mix3(cQ, [0.16, 0.15, 0.13], 0.45), ms); }      // (v83) a bánya folyosó alja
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
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uH: { value: null }, uT: { value: 0 }, uO: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3() }, uSky: { value: new THREE.Color(0x8fa4b2) }, uDeep: { value: new THREE.Color(0x0c2b40) }, uShal: { value: new THREE.Color(0x2a6670) } }]),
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
  col = mix(col, uSky, fr * 0.6);
  float sp = pow(max(dot(reflect(-uSun, n), V), 0.0), 120.0) * 0.9;
  float band = step(0.86, sin(d * 6.0 - uT * 1.8 + sin(vW.x * 0.3) * 0.8) * 0.5 + 0.5);
  float foam = clamp((1.0 - smoothstep(0.0, 0.25, d)) + (1.0 - smoothstep(0.1, 0.9, d)) * band * 0.5, 0.0, 1.0);
  col = mix(col, vec3(0.82, 0.85, 0.84), foam * 0.6) + sp * vec3(1.0, 0.95, 0.85);
  float a = max(mix(0.62, 0.95, smoothstep(0.0, 3.0, d)), foam * 0.7);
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
    uniforms: { uTop: { value: new THREE.Color(0x587fa6) }, uHor: { value: new THREE.Color(ISL_HOR) }, uSun: { value: ISL_SUN.clone() } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uTop, uHor, uSun; varying vec3 vD;
void main(){ vec3 d = normalize(vD); vec3 c = mix(uHor, uTop, smoothstep(0.09, 0.7, d.y)); float s = max(dot(d, uSun), 0.0); c += vec3(1.0, 0.9, 0.72) * (smoothstep(0.9993, 0.9996, s) * 1.6 + pow(s, 10.0) * 0.22); gl_FragColor = vec4(c, 1.0);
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
        const p = g.attributes.position, nn = g.attributes.normal, col = new Float32Array(p.count * 3); for (let j = 0; j < p.count; j++) { const t = 0.62 + 0.26 * Math.max(0, nn.getY(j)); col[j * 3] = t; col[j * 3 + 1] = t * 1.0; col[j * 3 + 2] = t * 1.04; }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); L.push(g);
      }
    }
    const m = new THREE.Mesh(mergeGeometries(L, false), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 0.82, depthWrite: false })); m.renderOrder = -9; m.frustumCulled = false; clouds.add(m);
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
  const TS = 0.45, tcache = new Map(); let tframe = 0;      // (v83) kisebb lépcsőfokok: a tárgyak nem lebegnek a lejtőn
  function terrainBoxes(p, r, out) {
    const R = Math.min(r, 3.3), i0 = Math.floor((p.x - R) / TS), i1 = Math.floor((p.x + R) / TS), j0 = Math.floor((p.z - R) / TS), j1 = Math.floor((p.z + R) / TS); tframe++;
    if (tcache.size > 6000) tcache.clear();
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const cx = (i + 0.5) * TS, cz = (j + 0.5) * TS; if (Math.hypot(cx - p.x, cz - p.z) > R + 0.45) continue;
      const k = i * 100003 + j; let b = tcache.get(k);
      if (!b) { const x0 = i * TS, z0 = j * TS, hc = H(cx, cz), av = (H(x0, z0) + H(x0 + TS, z0) + H(x0, z0 + TS) + H(x0 + TS, z0 + TS)) / 4, top = (hc + av) / 2; b = new THREE.Box3(new THREE.Vector3(x0, top - 5, z0), new THREE.Vector3(x0 + TS, top, z0 + TS)); b.step = true; b.ter = true; tcache.set(k, b); }
      if (b.max.y < p.y - r || b.max.y < O.y - 6.5) continue; out.push(b);
    }
    return out;
  }
  function near(p, r, out) { staticNear(p, r, out); terrainBoxes(p, r, out); return out; }
  const _bx = new THREE.Box3();
  function box(x0, y0, z0, x1, y1, z1, step) { const b = new THREE.Box3(new THREE.Vector3(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)), new THREE.Vector3(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1))); if (step) b.step = true; colAdd(b); return b; }

  // ---- anyagok + összegyűjtött darabok (a végén egybeolvasztjuk őket anyagonként) ----
  const L8 = o => new THREE.MeshLambertMaterial(o);
  const MATS = { stone: L8({ map: stoneTex() }), wood: L8({ map: woodTex(), color: 0xb8a090 }), tile: L8({ map: tileTex(), color: 0xa09890 }), roof: L8({ map: roofTex(), side: THREE.DoubleSide, color: 0x9a8a80 }), dark: L8({ color: 0x1e1b18 }), rope: L8({ color: 0x6a5c40 }), moss: L8({ color: 0x7f9a5c }),
    brick: L8({ map: brickTex() }), plank: L8({ map: plankTex() }), conc: L8({ map: concTex() }), metal: L8({ map: metalTex(), side: THREE.DoubleSide }), sand: L8({ map: sandTex() }), floor: L8({ map: floorTex() }),
    furn: L8({ map: woodTex(), color: 0x8a7462 }), cloth: L8({ color: 0x5a5448 }), iron: L8({ color: 0x45484c }), snow: L8({ color: 0xe8edf0 }), asph: L8({ color: 0x2e2e2c }), glass: L8({ color: 0x1c2a30 }),
    contR: L8({ map: metalTex(), color: 0x9a4c3a }), contB: L8({ map: metalTex(), color: 0x50687e }), contG: L8({ map: metalTex(), color: 0x5c6e4a }),
    mine: L8({ map: detailTex(), color: 0x4e4a44 }), rockf: L8({ map: detailTex(), color: 0x6e6a62 }), lamp: new THREE.MeshBasicMaterial({ color: 0xffd27a }) };
  const PARTS = {}; for (const k in MATS) PARTS[k] = [];
  const UVS = { stone: 2.4, wood: 1.2, tile: 1.6, roof: 2, dark: 1, rope: 1, moss: 1, brick: 2.2, plank: 2.4, conc: 2.5, metal: 2.4, sand: 2.2, floor: 2.4, furn: 1.2, cloth: 1, iron: 1, snow: 1, asph: 1, glass: 1, contR: 2.4, contB: 2.4, contG: 2.4, mine: 1.5, rockf: 1.5, lamp: 1 };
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
    const wins = [-8, 4];      // (v81) a középső ablak helyén most a gépek vannak (nem lógnak bele)
    for (const sd of [-1, 1]) {
      const x0 = sd < 0 ? -hx : hx - T, x1 = x0 + T; let z = -hz;
      for (const wz of wins) { B('stone', x0, x1, 0, WH, z, wz - 0.8); B('stone', x0, x1, 0, 2.0, wz - 0.8, wz + 0.8); B('stone', x0, x1, 4.6, WH, wz - 0.8, wz + 0.8); z = wz + 0.8;
        for (let k = 0; k < 4; k++) B('wood', sd < 0 ? x1 - 0.02 : x0 - 0.04, sd < 0 ? x1 + 0.04 : x0 + 0.02, 2.25 + k * 0.62, 2.55 + k * 0.62, wz - 0.95, wz + 0.95, false, (r() - 0.5) * 0.12); B('wood', x0 + 0.05, x1 - 0.05, 2.0, 4.6, wz - 0.8, wz + 0.8, true); }
      B('stone', x0, x1, 0, WH, z, hz);
      for (let zz = -hz; zz < hz; zz += 1.5) { const t = r() * 1.3; if (t > 0.25) B('stone', x0, x1, WH, WH + t, zz, zz + 1.5, false); }
    }
    // hátsó fal + oromzat, első fal ajtóval
    // (v81) az első / hátsó fal a két oldalfal KÖZÖTT (eddig a sarkokban egymásba lógtak és villogtak)
    B('stone', -hx + T, hx - T, 0, WH, -hz, -hz + T);
    for (let i = 0; i < 6; i++) { const w = hx * (1 - i / 6); B('stone', -w + (i ? 0 : T), w - (i ? 0 : T), WH + i * 0.6, WH + (i + 1) * 0.6, -hz, -hz + T, false); }
    B('stone', -hx + T, -1.7, 0, WH, hz - T, hz); B('stone', 1.7, hx - T, 0, WH, hz - T, hz); B('stone', -1.7, 1.7, 4.0, WH, hz - T, hz);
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
    // (v84) a padok kikerültek a templomból
    for (let k = 0; k < 10; k++) { const x = (r() - 0.5) * 18, z = hz + 1 + r() * 7; if (Math.abs(x) < 3) continue; const s = 0.3 + r() * 0.6; B('stone', x, x + s, -0.1, s * 0.6, z, z + s * 0.8, true); }
    // (v83) moha: apró, halvány zöld foltok a fal tövében (nem nagy sötét lapok)
    for (let k = 0; k < 30; k++) { const sd = r() < 0.5 ? -1 : 1, z = (r() - 0.5) * CL, x = sd * (hx + 0.012), y = 0.15 + r() * r() * 3.2, s = 0.05 + r() * 0.15; B('moss', x - 0.01, x + 0.01, y, y + s * (0.5 + r() * 0.6), z, z + s, false); }
    // a belső pontok, ahová a játék a gépeket teszi (o = a fal tövében, n = befelé néz)
    const sp = (x, z, nx, nz) => ({ o: W(x, z).setY(by + 0.15), n: N(nx, nz) });
    const a0 = W(-hx + 0.1, -hz + 0.1), a1 = W(hx - 0.1, hz - 0.1);      // (v81) a safe zone CSAK a templom belseje
    safes.push({
      i: ci, base: by + 0.15, ry: C.ry,
      station: sp(-hx + T, -3.2, 1, 0), bench: sp(hx - T, -5.2, -1, 0), furnace: sp(hx - T, 1.6, -1, 0), codes: sp(-hx + T, 1.75, 1, 0),
      lift: sp(-3.6, -hz + T, 0, 1), travel: sp(3.6, -hz + T, 0, 1),
      spawn: W(0, 7).setY(by + 0.3), map: sp(3.6, -hz + T, 0, 1),
      rect: { x0: Math.min(a0.x, a1.x), x1: Math.max(a0.x, a1.x), z0: Math.min(a0.z, a1.z), z1: Math.max(a0.z, a1.z) },
      sign: W(0, hz + 0.05).setY(by + 4.6), signN: N(0, 1),
    });
  });

  // ---- (v81) NPC ÉPÜLETEK: berendezve (asztal, polc, ágy, láda, hordó), ládák helye, NPC-k helye; itt nincs safe zone ----
  const lootSpots = [], npcSpots = [], noBuild = [];
  STRUCTS.forEach((S, si) => {
    const base = structBase(S), cs = Math.cos(S.ry), sn = Math.sin(S.ry), cx = O.x + S.x, cz = O.z + S.z, by = O.y + base;
    const W = (x, z) => new THREE.Vector3(cx + x * cs + z * sn, 0, cz - x * sn + z * cs), N = (x, z) => new THREE.Vector3(x * cs + z * sn, 0, -x * sn + z * cs);
    const B = (m, x0, x1, y0, y1, z0, z1, col = true, rx = 0, rz = 0) => {
      const c = W((x0 + x1) / 2, (z0 + z1) / 2); _e.set(rx, S.ry, rz, 'YXZ'); _q.setFromEuler(_e); _p.set(c.x, by + (y0 + y1) / 2, c.z); _m4.compose(_p, _q, _s); part(m, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), _m4.clone());
      if (col) { const a = W(x0, z0), b = W(x1, z1); box(a.x, by + y0, a.z, b.x, by + y1, b.z); }
    };
    const Cy = (m, r0, r1, h, x, y, z, seg = 10, col = true) => { const c = W(x, z); _m4.makeTranslation(c.x, by + y + h / 2, c.z); part(m, new THREE.CylinderGeometry(r0, r1, h, seg), _m4.clone()); if (col) { const R = Math.max(r0, r1) * 0.8; box(c.x - R, by + y, c.z - R, c.x + R, by + y + h, c.z + R); } };
    const r = rng(900 + si * 31), hx = S.w / 2, hz = S.d / 2, H = S.h, T = 0.3;
    const a0 = W(-hx - 9, -hz - 9), a1 = W(hx + 9, hz + 9); noBuild.push({ x0: Math.min(a0.x, a1.x), x1: Math.max(a0.x, a1.x), z0: Math.min(a0.z, a1.z), z1: Math.max(a0.z, a1.z) });
    const spot = (x, z, nx, nz) => ({ o: W(x, z).setY(by + 0.12), n: N(nx, nz) });
    if (S.k === 'light') {      // világítótorony: fehér-piros csíkos torony, körfolyosó, lámpaház, kupola
      Cy('conc', 2.6, 2.9, 1.2, 0, -0.6, 0, 14);
      for (let i = 0; i < 5; i++) Cy(i % 2 ? 'brick' : 'conc', 2.1 - i * 0.08, 2.2 - i * 0.08, 3, 0, 0.6 + i * 3, 0, 14, i === 0);
      { const c = W(0, 0); box(c.x - 1.7, by, c.z - 1.7, c.x + 1.7, by + 15.6, c.z + 1.7); }
      Cy('iron', 2.6, 2.6, 0.2, 0, 15.6, 0, 16, false); Cy('glass', 1.3, 1.3, 1.8, 0, 15.8, 0, 12, false); Cy('iron', 1.45, 1.45, 0.15, 0, 17.6, 0, 12, false);
      { const c = W(0, 0); _m4.makeTranslation(c.x, by + 18.4, c.z); part('metal', new THREE.ConeGeometry(1.5, 1.5, 12), _m4.clone()); }
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; B('iron', Math.cos(a) * 2.5 - 0.03, Math.cos(a) * 2.5 + 0.03, 15.8, 16.8, Math.sin(a) * 2.5 - 0.03, Math.sin(a) * 2.5 + 0.03, false); }
      B('plank', -0.6, 0.6, 0, 2.2, 2.05, 2.2, false);       // ajtó (zárva)
      return;
    }
    if (S.k === 'tower') {      // fa őrtorony: 4 láb, emelvény, korlát, tető, létra
      for (const [x, z] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) B('wood', x - 0.15, x + 0.15, 0, H, z - 0.15, z + 0.15);
      for (const y of [2, 4.5]) { B('wood', -1.8, 1.8, y, y + 0.12, -1.75, -1.65, false, 0, 0); B('wood', -1.8, 1.8, y, y + 0.12, 1.65, 1.75, false); }
      B('plank', -2.2, 2.2, H - 0.2, H, -2.2, 2.2); for (const s of [-1, 1]) { B('wood', -2.2, 2.2, H, H + 1, s * 2.15 - 0.05, s * 2.15 + 0.05); B('wood', s * 2.15 - 0.05, s * 2.15 + 0.05, H, H + 1, -2.2, 2.2); }
      B('roof', -2.5, 2.5, H + 2.4, H + 2.55, -2.5, 2.5, false); for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) B('wood', x - 0.07, x + 0.07, H, H + 2.4, z - 0.07, z + 0.07, false);
      if (S.snow) B('snow', -2.55, 2.55, H + 2.55, H + 2.7, -2.55, 2.55, false);
      for (let i = 0; i < Math.floor(H / 0.4); i++) B('wood', -0.4, 0.4, 0.3 + i * 0.4, 0.36 + i * 0.4, 2.3, 2.36, false); for (const s of [-1, 1]) B('wood', s * 0.4 - 0.04, s * 0.4 + 0.04, 0, H + 0.4, 2.28, 2.38, false);
      { const c = W(0, 2.35); const b = box(c.x - 0.45, by, c.z - 0.1, c.x + 0.45, by + H, c.z + 0.1); b.ladder = 1; }
      lootSpots.push({ o: W(0, -1.6).setY(by + H), n: N(0, 1), g: S.g ? 1 : 0 }); npcSpots.push({ p: W(0, 0).setY(by + H + 0.1), s: si, g: S.g ? 1 : 0 }); return;
    }
    if (S.k === 'fence') {      // (v82) a gyár kerítése: betonfal, oszlopok, szögesdrót, nyitott kapu, lámpák, raklapok, hordók
      const FH = H, gw = 7;
      for (let sd = 0; sd < 4; sd++) {
        const ns = sd === 0 || sd === 2, A0 = ns ? -hx : -hz + T, A1 = ns ? hx : hz - T, f = sd === 0 ? -hz : sd === 2 ? hz - T : sd === 1 ? hx - T : -hx;
        const seg = (a, b) => { if (b - a < 0.05) return; if (ns) B('conc', a, b, -0.4, FH, f, f + T); else B('conc', f, f + T, -0.4, FH, a, b); };
        if (sd === 1) { seg(A0, -gw / 2); seg(gw / 2, A1); } else seg(A0, A1);
        for (let a = A0 + 0.2; a <= A1 - 0.1; a += 4) { if (sd === 1 && Math.abs(a) < gw / 2 + 0.3) continue; if (ns) B('iron', a - 0.12, a + 0.12, FH, FH + 0.6, f - 0.05, f + T + 0.05, false); else B('iron', f - 0.05, f + T + 0.05, FH, FH + 0.6, a - 0.12, a + 0.12, false); }
        for (const y of [FH + 0.25, FH + 0.5]) { if (sd === 1) { B('iron', f + 0.13, f + 0.17, y, y + 0.03, A0, -gw / 2, false); B('iron', f + 0.13, f + 0.17, y, y + 0.03, gw / 2, A1, false); } else if (ns) B('iron', A0, A1, y, y + 0.03, f + 0.13, f + 0.17, false); else B('iron', f + 0.13, f + 0.17, y, y + 0.03, A0, A1, false); }
      }
      for (const s of [-1, 1]) B('metal', hx + 0.05, hx + gw / 2 - 0.2, 0, FH - 0.3, s * (gw / 2) - 0.05, s * (gw / 2) + 0.05, true);      // kinyitott kapuszárnyak
      for (const [x, z] of [[-hx + 1.5, -hz + 1.5], [hx - 1.5, -hz + 1.5], [-hx + 1.5, hz - 1.5], [hx - 1.5, hz - 1.5]]) { B('iron', x - 0.1, x + 0.1, 0, 7, z - 0.1, z + 0.1); B('iron', x - 0.5, x + 0.5, 7, 7.25, z - 0.3, z + 0.3, false); B('snow', x - 0.4, x + 0.4, 6.94, 7.0, z - 0.25, z + 0.25, false); }      // lámpaoszlopok
      const others = STRUCTS.filter(o => o.at === si), freeY = (x, z, m) => Math.abs(x) < hx - 1.5 && Math.abs(z) < hz - 1.5 && !(x > hx - 9 && Math.abs(z) < gw) && others.every(o => { const c0 = Math.abs(Math.cos(o.ry)), s0 = Math.abs(Math.sin(o.ry)), ow = c0 * o.w + s0 * o.d, od = s0 * o.w + c0 * o.d; return Math.abs(x - (o.x - S.x)) > ow / 2 + m || Math.abs(z - (o.z - S.z)) > od / 2 + m; });
      let made = 0;
      for (let t = 0; t < 160 && made < 16; t++) {
        const x = (r() - 0.5) * (S.w - 4), z = (r() - 0.5) * (S.d - 4); if (!freeY(x, z, 3)) continue; made++; const k = r();
        if (k < 0.35) { const n = 1 + ((r() * 4) | 0); for (let i = 0; i < n; i++) B('wood', x - 0.6, x + 0.6, i * 0.16, i * 0.16 + 0.14, z - 0.5, z + 0.5); }      // raklapok
        else if (k < 0.7) { Cy(r() < 0.5 ? 'iron' : 'contR', 0.3, 0.3, 0.9, x, 0, z, 10); Cy('iron', 0.3, 0.3, 0.9, x + 0.65, 0, z, 10); if (r() < 0.5) Cy('contB', 0.3, 0.3, 0.9, x + 0.3, 0, z + 0.62, 10); }      // hordók
        else { const s = 0.45 + r() * 0.2; B('wood', x - s, x + s, 0, s * 2, z - s, z + s); if (r() < 0.6) B('wood', x - s * 0.7, x + s * 0.7, s * 2, s * 3.4, z - s * 0.7, z + s * 0.7); }      // ládák
      }
      return;
    }
    if (S.k === 'cont') {      // (v82) hajókonténer: bordás fémláda, a végén ajtókeret és zárrudak
      const m = ['contR', 'contB', 'contG'][S.c || 0], y0 = S.y0 || 0;
      B(m, -hx, hx, y0, y0 + H, -hz, hz);
      for (let i = 0; i < 9; i++) { const x = -hx + 0.35 + i * (S.w - 0.7) / 8; for (const s of [-1, 1]) B(m, x - 0.05, x + 0.05, y0 + 0.08, y0 + H - 0.08, s > 0 ? hz : -hz - 0.05, s > 0 ? hz + 0.05 : -hz, false); }
      for (const s of [-1, 1]) B('iron', s > 0 ? hx : -hx - 0.06, s > 0 ? hx + 0.06 : -hx, y0 + 0.05, y0 + H - 0.05, -hz + 0.05, hz - 0.05, false);
      for (const s of [-1, 1]) B('iron', hx + 0.06, hx + 0.1, y0 + 0.2, y0 + H - 0.2, s * 0.35 - 0.03, s * 0.35 + 0.03, false);
      return;
    }
    const wm = S.wm || (S.k === 'brick' || S.k === 'factory' ? 'brick' : S.k === 'sand' ? 'sand' : 'plank');
    // padló
    B(S.k === 'factory' || S.k === 'brick' ? 'conc' : S.k === 'sand' ? 'sand' : 'floor', -hx + 0.01, hx - 0.01, -1.5, 0.12, -hz + 0.01, hz - 0.01);
    // falak ajtó- és ablaknyílásokkal; a két hosszabb (x irányú) fal a két oldalfal KÖZÖTT van (a sarkok nem lógnak egymásba)
    const DW = S.k === 'factory' ? 3.2 : S.k === 'barn' ? 2.6 : 1.2, DH = S.k === 'factory' ? 3.8 : S.k === 'barn' ? 3.2 : 2.3;
    const ops = sd => [...(S.doors || []).filter(o => o[0] === sd).map(o => ({ u: o[1], w: DW, y0: 0, y1: DH, d: 1 })), ...(S.wins || []).filter(o => o[0] === sd).map(o => ({ u: o[1], w: 1.2, y0: 1.0, y1: 2.15 }))].sort((a, b) => a.u - b.u);
    const doorsW = [];
    for (let sd = 0; sd < 4; sd++) {
      const ns = sd === 0 || sd === 2, A0 = ns ? -hx + T : -hz, A1 = ns ? hx - T : hz, f = sd === 0 ? -hz : sd === 2 ? hz - T : sd === 1 ? hx - T : -hx;
      const seg = (a, b, y0, y1, m = wm) => { if (b - a < 0.02 || y1 - y0 < 0.02) return; if (ns) B(m, a, b, y0, y1, f, f + T); else B(m, f, f + T, y0, y1, a, b); };
      let cur = A0;
      for (const o of ops(sd)) {
        const c = A0 + o.u * (A1 - A0), a = c - o.w / 2, b = c + o.w / 2; seg(cur, a, 0, H); if (o.y0 > 0) seg(a, b, 0, o.y0); seg(a, b, o.y1, H); cur = b;
        const ins = ns ? (sd === 0 ? 1 : -1) : (sd === 3 ? 1 : -1);
        if (o.d) doorsW.push(ns ? [c, sd === 0 ? -hz : hz, 0, ins] : [sd === 3 ? -hx : hx, c, ins, 0]);
        else if (r() < 0.5) for (let k = 0; k < 2; k++) { const y = o.y0 + 0.3 + k * 0.5, off = (f + (ins > 0 ? -0.04 : T + 0.04)); if (ns) B('wood', a - 0.12, b + 0.12, y, y + 0.18, off - 0.02, off + 0.02, false, 0, (r() - 0.5) * 0.25); else B('wood', off - 0.02, off + 0.02, y, y + 0.18, a - 0.12, b + 0.12, false, (r() - 0.5) * 0.25); }      // bedeszkázott ablak
        else { if (ns) B('glass', a, b, o.y0, o.y1, f + T / 2 - 0.01, f + T / 2 + 0.01, false); else B('glass', f + T / 2 - 0.01, f + T / 2 + 0.01, o.y0, o.y1, a, b, false); }      // sötét üveg (be lehet lőni rajta? nem, csak látszik)
      }
      seg(cur, A1, 0, H);
    }
    // tető
    if (S.roof === 'flat') { B(S.k === 'sand' ? 'sand' : 'conc', -hx - 0.15, hx + 0.15, H, H + 0.3, -hz - 0.15, hz + 0.15); if (S.k === 'brick') for (const s of [-1, 1]) { B('brick', -hx - 0.15, hx + 0.15, H + 0.3, H + 0.9, s > 0 ? hz - 0.1 : -hz - 0.15, s > 0 ? hz + 0.15 : -hz + 0.1, false); B('brick', s > 0 ? hx - 0.1 : -hx - 0.15, s > 0 ? hx + 0.15 : -hx + 0.1, H + 0.3, H + 0.9, -hz + 0.1, hz - 0.1, false); } }
    else {
      const rise = S.roof === 'metal' ? 2.2 : Math.min(2.6, hx * 0.55), half = hx + 0.45, sl = Math.hypot(half, rise), ra = Math.atan2(rise, half), rm = S.roof === 'metal' ? 'metal' : 'roof';
      for (const sd of [-1, 1]) { const c = W(sd * half / 2, 0), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, S.ry, 0, 'YXZ')).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), sd * -ra)); _p.set(c.x, by + H + rise / 2 + 0.05, c.z); _m4.compose(_p, q, _s); part(rm, new THREE.BoxGeometry(sl + 0.04, 0.14, S.d + 0.6), _m4.clone()); if (S.snow) { _p.y += 0.1; _m4.compose(_p, q, _s); part('snow', new THREE.BoxGeometry(sl, 0.08, S.d + 0.5), _m4.clone()); } }
      for (let i = 0; i < 8; i++) { const w = hx * (1 - i / 8); const y0 = H + i * rise / 8, y1 = H + (i + 1) * rise / 8; B(wm, -w + T, w - T, y0, y1, -hz, -hz + T, false); B(wm, -w + T, w - T, y0, y1, hz - T, hz, false); }      // oromzat
      B('dark', -hx, hx, H, H + 0.1, -hz, hz, true);      // födém (ne lehessen a tetőn át beesni / bemászni)
      B('wood', -0.12, 0.12, H + rise - 0.05, H + rise + 0.12, -hz - 0.3, hz + 0.3, false);
    }
    if (S.chimney) { B('brick', hx + 0.6, hx + 2.4, 0, 18, hz - 3, hz - 1.2); B('dark', hx + 0.9, hx + 2.1, 18, 18.1, hz - 2.7, hz - 1.5, false); for (let i = 0; i < 3; i++) B('iron', hx + 0.55, hx + 2.45, 4 + i * 5, 4.2 + i * 5, hz - 3.05, hz - 1.15, false); }
    // berendezés a falak mentén (az ajtók elé nem kerül semmi)
    const free = (x, z, m = 1.6) => doorsW.every(d => Math.hypot(d[0] - x, d[1] - z) > m);
    const items = S.k === 'factory' ? ['machine', 'shelf', 'crate', 'barrel', 'machine', 'crate', 'table', 'barrel'] : S.k === 'barn' ? ['hay', 'crate', 'hay', 'barrel', 'table', 'crate'] : ['shelf', 'bed', 'table', 'crate', 'shelf', 'barrel', 'stove', 'crate'];
    let li = 0, lootN = S.loot || 0; const lootW = [];
    const slots = []; for (let sd = 0; sd < 4; sd++) { const ns = sd === 0 || sd === 2, L = ns ? S.w : S.d, n = Math.max(1, Math.floor((L - 1.6) / 2.2)); for (let k = 0; k < n; k++) { const a = -L / 2 + 0.8 + (k + 0.5) * (L - 1.6) / n, x = ns ? a : sd === 1 ? hx - T - 0.55 : -hx + T + 0.55, z = ns ? (sd === 0 ? -hz + T + 0.55 : hz - T - 0.55) : a; if (free(x, z)) slots.push({ x, z, nx: ns ? 0 : sd === 1 ? -1 : 1, nz: ns ? (sd === 0 ? 1 : -1) : 0 }); } }
    for (let k = slots.length - 1; k > 0; k--) { const j = (r() * (k + 1)) | 0; [slots[k], slots[j]] = [slots[j], slots[k]]; }
    for (const s of slots) {
      const { x, z, nx, nz } = s, ax = Math.abs(nz) > 0.5;      // ax: a fal x irányú
      if (lootN > 0) { lootN--; lootW.push(s); continue; }
      const t = items[li++ % items.length], bx = (wx, wz, y0, y1, m, col = true) => ax ? B(m, x - wx, x + wx, y0, y1, z - wz, z + wz, col) : B(m, x - wz, x + wz, y0, y1, z - wx, z + wx, col);
      if (t === 'shelf') { bx(0.8, 0.22, 0.12, 2.0, 'furn'); for (let k = 0; k < 4; k++) { bx(0.78, 0.2, 0.3 + k * 0.45, 0.34 + k * 0.45, 'dark', false); if (r() < 0.6) bx(0.15 + r() * 0.2, 0.12, 0.34 + k * 0.45, 0.5 + k * 0.45, r() < 0.5 ? 'cloth' : 'iron', false); } }
      else if (t === 'bed') { bx(1.0, 0.45, 0.12, 0.45, 'furn'); bx(0.95, 0.42, 0.45, 0.6, 'cloth', false); bx(0.2, 0.3, 0.6, 0.72, 'snow', false); }
      else if (t === 'table') { const tx = x + nx * 0.6, tz = z + nz * 0.6; B('furn', tx - 0.7, tx + 0.7, 0.8, 0.88, tz - 0.45, tz + 0.45); for (const [p, q] of [[-0.6, -0.35], [0.6, -0.35], [-0.6, 0.35], [0.6, 0.35]]) B('furn', tx + p - 0.04, tx + p + 0.04, 0.12, 0.8, tz + q - 0.04, tz + q + 0.04, false); if (r() < 0.7) B('furn', tx + 0.9 - 0.2, tx + 0.9 + 0.2, 0.12, 0.5, tz - 0.2, tz + 0.2); }
      else if (t === 'crate') { const s1 = 0.35 + r() * 0.15; bx(s1, s1, 0.12, 0.12 + s1 * 2, 'wood'); if (r() < 0.5) bx(s1 * 0.7, s1 * 0.7, 0.12 + s1 * 2, 0.12 + s1 * 3.4, 'wood'); }
      else if (t === 'barrel') { Cy(r() < 0.5 ? 'iron' : 'rope', 0.3, 0.3, 0.9, x, 0.12, z, 10); if (r() < 0.5) Cy('iron', 0.3, 0.3, 0.9, x + (ax ? 0.65 : 0), 0.12, z + (ax ? 0 : 0.65), 10); }
      else if (t === 'stove') { bx(0.4, 0.35, 0.12, 0.95, 'iron'); Cy('iron', 0.08, 0.08, H - 1, x, 0.95, z, 6, false); }
      else if (t === 'machine') { bx(0.9, 0.5, 0.12, 1.4, 'iron'); bx(0.3, 0.3, 1.4, 1.9, 'dark', false); Cy('iron', 0.1, 0.1, H - 1.9, x, 1.9, z, 6, false); }
      else if (t === 'hay') { bx(0.7, 0.4, 0.12, 0.95, 'rope'); if (r() < 0.6) bx(0.6, 0.35, 0.95, 1.6, 'rope'); }
    }
    for (const s of lootW) lootSpots.push({ ...spot(s.x, s.z, s.nx, s.nz), g: S.g ? 1 : 0 });
    if (S.k === 'factory') for (let k = 0; k < 4; k++) { const x = -hx + 3 + k * 4; B('iron', x - 0.15, x + 0.15, 0.12, H, -0.15, 0.15); }      // oszlopok
    // NPC-k: egy bent, a többi kint az ajtók előtt (őrködnek)
    for (let k = 0; k < (S.npc || 0); k++) { const d = doorsW[k % Math.max(1, doorsW.length)], p = k === 0 || !d ? W(0, 0) : W(d[0] - d[2] * 3, d[1] - d[3] * 3); const q = k === 0 || !d ? p.setY(by + 0.15) : p.setY(Math.max(by, O.y + Hl(p.x - O.x, p.z - O.z)) + 0.15); npcSpots.push({ p: q, s: si, g: S.g ? 1 : 0 }); }
    // (törmelék, régi hordók kint)
    for (let k = 0; k < 4; k++) { const x = (r() - 0.5) * (S.w + 6), z = (r() < 0.5 ? -1 : 1) * (hz + 1.5 + r() * 2); if (!free(x, z, 2.2)) continue; const s1 = 0.3 + r() * 0.3; B(r() < 0.5 ? 'wood' : 'iron', x - s1, x + s1, -0.1, s1 * 1.4, z - s1, z + s1, true, 0, (r() - 0.5) * 0.3); }
  });

  // ---- BÁNYÁK: fa torony + sín a lejtő tetején ----
  const mines = [], MINE_ORE = [];
  for (const Q of QUARRY) {
    const ex = Q.x + Math.cos(Q.a) * (Q.r + 13), ez = Q.z + Math.sin(Q.a) * (Q.r + 13), gy = Hl(ex, ez), ang = Math.atan2(Math.cos(Q.a), Math.sin(Q.a)), nx = Math.cos(Q.a + Math.PI / 2), nz = Math.sin(Q.a + Math.PI / 2);
    for (const sd of [-1, 1]) { const x = ex + nx * sd * 2.4, z = ez + nz * sd * 2.4, y = Hl(x, z); _m4.makeTranslation(O.x + x, O.y + y + 2.6, O.z + z); part('wood', new THREE.BoxGeometry(0.3, 5.2, 0.3), _m4.clone()); box(O.x + x - 0.15, O.y + y, O.z + z - 0.15, O.x + x + 0.15, O.y + y + 5.2, O.z + z + 0.15); }
    _e.set(0, ang + Math.PI / 2, 0); _q.setFromEuler(_e); _p.set(O.x + ex, O.y + gy + 5.2, O.z + ez); _m4.compose(_p, _q, _s); part('wood', new THREE.BoxGeometry(0.3, 0.35, 5.4), _m4.clone());
    mines.push({ p: new THREE.Vector3(O.x + ex, O.y + gy + 4.4, O.z + ez), n: new THREE.Vector3(Math.cos(Q.a), 0, Math.sin(Q.a)), q: new THREE.Vector3(O.x + Q.x, O.y + Hl(Q.x, Q.z), O.z + Q.z) });
    // (v83) BÁNYA ALAGÚT a gödör hegy felőli falában: bevágás, kő portál fa kerettel, ~14 m hosszú folyosó (falak, mennyezet, ácsolat, lámpák, sín, csille), a végén és a falak mentén érc
    {
      const ux = -Math.cos(Q.a), uz = -Math.sin(Q.a), sx = uz, sz = -ux, fl = qFloor(Q), e0x = Q.x + ux * (Q.r - 2), e0z = Q.z + uz * (Q.r - 2), yaw = Math.atan2(ux, uz);
      _e.set(0, yaw, 0); _q.setFromEuler(_e);
      const PX = (a, b) => e0x + sx * a + ux * b, PZ = (a, b) => e0z + sz * a + uz * b;
      // doboz a folyosó keretében (a = oldalra, b = befelé, y = a folyosó aljától); az ütköző kis darabokra bontva (ferde folyosónál se legyen nagy láthatatlan fal)
      const M = (m, w, h, d, a, y, b, col = true) => {
        _p.set(O.x + PX(a, b), O.y + fl + y, O.z + PZ(a, b)); _m4.compose(_p, _q, _s); part(m, new THREE.BoxGeometry(w, h, d), _m4.clone()); if (!col) return;
        const nw = Math.max(1, Math.round(w / 1.2)), nd = Math.max(1, Math.round(d / 1.2)), hw = w / nw / 2, hd = d / nd / 2, ex = Math.abs(sx) * hw + Math.abs(ux) * hd, ez = Math.abs(sz) * hw + Math.abs(uz) * hd;
        for (let i = 0; i < nw; i++) for (let j = 0; j < nd; j++) { const ca = a - w / 2 + (i + 0.5) * w / nw, cb = b - d / 2 + (j + 0.5) * d / nd, cx = PX(ca, cb), cz = PZ(ca, cb); box(O.x + cx - ex, O.y + fl + y - h / 2, O.z + cz - ez, O.x + cx + ex, O.y + fl + y + h / 2, O.z + cz + ez); }
      };
      const T0 = 6.5, T1 = 20.5, WI = 2.1, CH = 3.3, nat = (a, b) => shapeH0(PX(a, b), PZ(a, b)) - fl;      // a levágás előtti talaj (a folyosó aljához képest)
      for (let b = T0; b < T1 - 0.01; b += 1.2) {
        const bc = b + 0.6;
        for (const sd of [-1, 1]) M('mine', 0.7, CH + 0.6, 1.2, sd * (WI + 0.35), (CH + 0.6) / 2 - 0.3, bc);      // oldalfal
        M('mine', WI * 2 + 1.4, 0.4, 1.2, 0, CH + 0.2, bc);      // mennyezet
        for (let c = 0; c < 6; c++) { const a = -4.2 + (c + 0.5) * 1.4, top = Math.max(nat(a, bc) + 0.15, CH + 0.9), bot = Math.abs(a) < 2.8 ? CH + 0.4 : -0.3; if (top > bot + 0.05) M('rockf', 1.4, top - bot, 1.2, a, (top + bot) / 2, bc); }      // fölötte a hegy kőzete
      }
      M('mine', WI * 2 + 1.4, CH + 0.6, 0.8, 0, (CH + 0.6) / 2 - 0.3, T1 + 0.4);      // a folyosó vége
      // portál: kő homlokzat, fa keret
      for (const sd of [-1, 1]) { const tp = Math.max(nat(sd * 3.2, T0) + 0.3, CH + 1.2); M('stone', 2.2, tp + 0.3, 0.8, sd * (WI + 1.1), tp / 2 - 0.15, T0 - 0.4); }
      { const tp = Math.max(nat(0, T0) + 0.3, CH + 1.0); M('stone', WI * 2 + 0.1, tp - CH, 0.8, 0, (CH + tp) / 2, T0 - 0.4); }
      for (const sd of [-1, 1]) M('wood', 0.32, CH, 0.32, sd * (WI - 0.12), CH / 2, T0 + 0.05);
      M('wood', WI * 2 + 0.3, 0.34, 0.36, 0, CH - 0.17, T0 + 0.05, false);
      // ácsolat + lámpák a folyosóban
      for (let b = T0 + 2.4, k = 0; b < T1 - 0.6; b += 2.4, k++) {
        for (const sd of [-1, 1]) M('wood', 0.26, CH, 0.26, sd * (WI - 0.14), CH / 2, b);
        M('wood', WI * 2, 0.26, 0.3, 0, CH - 0.13, b, false);
        if (k % 2 === 0) { M('iron', 0.03, 0.3, 0.03, 0, CH - 0.41, b, false); M('lamp', 0.15, 0.19, 0.15, 0, CH - 0.64, b, false); }
      }
      // sín (a gödörből be a folyosó végéig), talpfák, csille
      { const b0 = -8, b1 = T1 - 0.6, L = b1 - b0; for (const sd of [-1, 1]) M('iron', 0.07, 0.07, L, sd * 0.5, 0.16, (b0 + b1) / 2, false); for (let b = b0 + 0.3; b < b1; b += 0.8) M('wood', 1.4, 0.08, 0.22, 0, 0.09, b, false); }
      { const cb = T0 + 5.2; M('iron', 1.1, 0.62, 1.5, 0, 0.6, cb); M('dark', 0.98, 0.08, 1.38, 0, 0.88, cb, false); for (const a of [-0.45, 0.45]) for (const d of [-0.5, 0.5]) M('dark', 0.12, 0.26, 0.26, a, 0.2, cb + d, false); M('contR', 0.3, 0.2, 0.26, 0.15, 0.97, cb - 0.2, false); M('dark', 0.36, 0.22, 0.3, -0.2, 0.98, cb + 0.25, false); }
      // érc helyek a falak mentén és a végén (a node-ok később kerülnek ide)
      for (let b = T0 + 1.5, k = 0; b < T1 - 1.2; b += 2.4, k++) { const sd = k % 2 ? 1 : -1; MINE_ORE.push({ x: PX(sd * 1.3, b), z: PZ(sd * 1.3, b), v: [4, 6, 5][k % 3] }); }
      for (const a of [-1.1, 1.1]) MINE_ORE.push({ x: PX(a, T1 - 0.9), z: PZ(a, T1 - 0.9), v: a < 0 ? 4 : 5 });
    }
  }
  // összeolvasztás anyagonként
  for (const k in PARTS) if (PARTS[k].length) { const m = new THREE.Mesh(mergeGeometries(PARTS[k], false), MATS[k]); m.name = 'isl_' + k; m.matrixAutoUpdate = false; group.add(m); }

  // ---- növények, kövek, ércek (determinisztikus: mindenkinél ugyanott) ----
  const nodes = [], R = rng(2024), sh = new Map();
  const shK = (x, z) => Math.floor(x / 6) * 9973 + Math.floor(z / 6);
  const tooClose = (x, z, d) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = sh.get((Math.floor(x / 6) + i) * 9973 + Math.floor(z / 6) + j); if (c) for (const q of c) if (Math.hypot(q.x - x, q.z - z) < Math.max(d, q.d)) return true; } return false; };
  const inChurch = (x, z, m) => CHURCH.some(C => Math.abs(x - C.x) < 13 + m && Math.abs(z - C.z) < 16 + m) || STRUCTS.some(S => Math.hypot(x - S.x, z - S.z) < Math.hypot(S.w, S.d) / 2 + 4 + m) || onRoad(x, z);
  const bAt = (x, z) => ISLES[isleAt(x, z)].b;
  const nearBridge = (x, z) => bridges.some(b => { for (const P of [b.p1, b.p2]) if (Math.hypot(P.x - O.x - x, P.z - O.z - z) < 6) return true; return false; });
  const inQuarry = (x, z, m = 0) => QUARRY.some(Q => Math.hypot(x - Q.x, z - Q.z) < Q.r + m) || mineNear(x, z, m);
  // (v83) NE LEBEGJEN: a tárgy a talpa alatti legmélyebb ponthoz kerül (lejtőn a felső oldala kicsit a földbe megy, nem lóg a levegőben)
  const FOOT = [0.3, 0.3, 0.55, 0.75, 0.75, 0.75, 0.75, 0.3, 0.3, 0.25, 0.25, 0.3, 0.25, 0, 0.35, 0.4];
  function footY(v, x, z, s, ry) {
    let y = Hl(x, z);
    if (v === 13) { const c = Math.cos(ry) * 1.5 * s, sn = Math.sin(ry) * 1.5 * s; y = Math.min(y, Hl(x + c, z - sn), Hl(x - c, z + sn), Hl(x + c * 0.5, z - sn * 0.5), Hl(x - c * 0.5, z + sn * 0.5)); }
    else { const r = FOOT[v] * s; for (let k = 0; k < 6; k++) { const a = k * 1.047; y = Math.min(y, Hl(x + Math.cos(a) * r, z + Math.sin(a) * r)); } }
    return O.y + y;
  }
  function addNode(v, x, z, d, s) { const ry = v === 13 ? (R() < 0.5 ? 0 : Math.PI / 2) : R() * 6.283, q = { i: nodes.length, v, k: NODE_K[v], x: O.x + x, z: O.z + z, y: footY(v, x, z, s, ry), ry, s, d }; nodes.push(q); const k = shK(x, z); let c = sh.get(k); if (!c) sh.set(k, c = []); c.push({ x, z, d }); return q; }
  function scatter(v, n, test, d, sMin, sMax, tries = 40) { let made = 0; for (let t = 0; t < n * tries && made < n; t++) { const x = (R() - 0.5) * HALF * 2, z = (R() - 0.5) * HALF * 2; if (!test(x, z)) continue; if (tooClose(x, z, d)) continue; addNode(v, x, z, d, sMin + R() * (sMax - sMin)); made++; } }
  const land = (lo, hi, sMax, chM = 6) => (x, z) => { const h = Hl(x, z); return h > lo && h < hi && slope(x, z) < sMax && !inChurch(x, z, chM) && !nearBridge(x, z) && !inQuarry(x, z, 8); };
  // fák csoportokban (erdők) + szórva; sok üres hely marad építkezni
  // (v82) több fajta fa (fenyő, lombos, nyír, őszi), bokrok, páfrányok, kidőlt rönkök, tuskók; a hegyek alján erdő, fent havas fenyő
  const forest = (x, z) => fbm(x * 0.012, z * 0.012, 61, 3) > 0.56, gr = (x, z) => { const b = bAt(x, z); return b === 'forest' || b === 'town' || b === 'autumn' || (b === 'mount' && Hl(x, z) < 18); };
  // (v82) ritkább fák: erdőfoltok, köztük sok szabad rét
  scatter(0, 900, (x, z) => land(1.6, 22, 0.55)(x, z) && gr(x, z) && bAt(x, z) !== 'autumn' && forest(x, z), 5.2, 0.85, 1.35);
  scatter(1, 420, (x, z) => land(1.4, 18, 0.45)(x, z) && gr(x, z) && (forest(x, z) || R() < 0.08), 6, 0.8, 1.2);
  scatter(12, 200, (x, z) => land(1.4, 18, 0.45)(x, z) && gr(x, z) && bAt(x, z) !== 'mount' && R() < 0.5, 4.8, 0.85, 1.2);
  scatter(11, 450, (x, z) => land(1.4, 20, 0.5)(x, z) && (bAt(x, z) === 'autumn' || (bAt(x, z) === 'forest' && R() < 0.1)), 5.6, 0.8, 1.25);
  scatter(8, 520, (x, z) => land(1.4, 30, 0.6)(x, z) && (bAt(x, z) === 'snow' || (bAt(x, z) === 'mount' && Hl(x, z) > 14)) && (forest(x, z) || R() < 0.25), 4.8, 0.8, 1.3);
  scatter(15, 800, (x, z) => land(1.4, 20, 0.45, 2)(x, z) && gr(x, z) && forest(x, z), 1.4, 0.8, 1.3);
  scatter(13, 150, (x, z) => land(1.4, 18, 0.2, 3)(x, z) && gr(x, z), 4, 0.8, 1.1);
  scatter(14, 200, (x, z) => land(1.4, 18, 0.4, 3)(x, z) && gr(x, z), 3, 0.8, 1.2);
  scatter(9, 120, (x, z) => land(1.0, 7, 0.45)(x, z) && (bAt(x, z) === 'desert' || (Hl(x, z) < 2.2 && bAt(x, z) !== 'snow' && R() < 0.06)), 5, 0.85, 1.15);
  scatter(10, 110, (x, z) => land(1.4, 9, 0.45)(x, z) && bAt(x, z) === 'desert', 4, 0.7, 1.2);
  scatter(2, 1000, (x, z) => land(1.1, 20, 0.5, 3)(x, z) && gr(x, z), 2.6, 0.8, 1.25);
  scatter(3, 600, land(1.2, 34, 0.9), 3.5, 0.7, 1.3);
  scatter(4, 150, land(2, 30, 0.8), 5, 0.8, 1.1); scatter(5, 110, land(2, 30, 0.8), 5, 0.8, 1.1); scatter(6, 110, land(1.5, 30, 0.8), 5, 0.8, 1.1);
  scatter(7, 600, land(1.0, 24, 0.5, 2), 2, 0.8, 1.3);
  // a bányákban sok érc
  // (v82) a bányákban SOK érc (a gödörben keres helyet, nem az egész térképen)
  for (const o of MINE_ORE) addNode(o.v, o.x, o.z, 1.2, 0.55 + R() * 0.12);      // (v83) érc a bánya alagútban
  for (const Q of QUARRY) for (const [v, n] of [[4, 9], [5, 7], [6, 7], [3, 3], [4, 4]]) { let made = 0; for (let t = 0; t < 300 && made < n; t++) { const x = Q.x + (R() * 2 - 1) * Q.r, z = Q.z + (R() * 2 - 1) * Q.r; if (Math.hypot(x - Q.x, z - Q.z) > Q.r - 1.6 || tooClose(x, z, 2.3)) continue; addNode(v, x, z, 2.3, 0.85 + R() * 0.35); made++; } }

  // példányos kirajzolás: 128 m-es darabonként, típusonként
  const nodeMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), NGEO = [], ich = new Map(), M1 = new THREE.Matrix4();
  const leafMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: leafTex(), alphaTest: 0.5 }), needleMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: needleTex(), alphaTest: 0.5 });
  const nMat = v => NGEO[v].userData.leaf ? [nodeMat, NGEO[v].userData.leaf === 'needle' ? needleMat : leafMat] : nodeMat;
  for (let v = 0; v < NODE_K.length; v++) NGEO[v] = nodeGeo(v);
  for (const q of nodes) { const k = Math.floor((q.x - O.x + HALF) / ICH) * 100 + Math.floor((q.z - O.z + HALF) / ICH) + v100(q.v); let c = ich.get(k); if (!c) ich.set(k, c = { v: q.v, list: [] }); c.list.push(q); }
  function v100(v) { return v * 10000; }
  const ichunks = [];
  for (const c of ich.values()) {
    const im = new THREE.InstancedMesh(NGEO[c.v], nMat(c.v), c.list.length); im.name = 'nodes'; const bb = new THREE.Box3();
    c.list.forEach((q, j) => { q.im = im; q.j = j; _q.setFromAxisAngle(_YA, q.ry); _s.set(q.s, q.s, q.s); _p.set(q.x, q.y - 0.05, q.z); M1.compose(_p, _q, _s); im.setMatrixAt(j, M1); bb.expandByPoint(_p); });
    _s.set(1, 1, 1); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); bb.expandByScalar(8); group.add(im); ichunks.push({ g: im, box: bb });
  }
  // ütközők (fa törzs, nagy kövek) + ütés célpont doboz
  for (const q of nodes) {
    const hb = NODE_HIT[q.v], c = NODE_COL[q.v], s = q.s;
    q.hit = new THREE.Box3(new THREE.Vector3(q.x - hb[0] * s, q.y - 0.2, q.z - hb[0] * s), new THREE.Vector3(q.x + hb[0] * s, q.y + hb[1] * s, q.z + hb[0] * s));
    q.p = new THREE.Vector3(q.x, q.y + Math.min(1.2, hb[1] * s * 0.5), q.z);
    if (c) { q.col = new THREE.Box3(new THREE.Vector3(q.x - c[0] * s, q.y - 1, q.z - c[0] * s), new THREE.Vector3(q.x + c[0] * s, q.y + c[1] * s, q.z + c[0] * s));
      if (q.v === 13) { const ax = Math.abs(Math.cos(q.ry)) > 0.5, lx = (ax ? 1.6 : 0.3) * s, lz = (ax ? 0.3 : 1.6) * s; q.col.min.set(q.x - lx, q.y - 1, q.z - lz); q.col.max.set(q.x + lx, q.y + 0.52 * s, q.z + lz); q.col.step = true; }      // a rönk: hosszú, át lehet lépni
      q.col.node = q.i; if (q.k === 'tree') q.col.tree = 1; else q.col.rock = 1; colAdd(q.col); }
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
  const grassGeoOld = (() => {
    const pos = [], col = [], nor = [], lo = C(0x2c3e1c), hi = C(0x7a9440);
    for (let k = 0; k < 4; k++) { const a = k * 1.6 + 0.3, c = Math.cos(a), s = Math.sin(a), w = 0.05, hh = 0.2 + (k % 2) * 0.09, lx = (k - 1.5) * 0.05, tip = 0.06 * (k % 2 ? 1 : -1);
      pos.push(lx - c * w, 0, -s * w, lx + c * w, 0, s * w, lx + tip, hh, tip * 0.5); col.push(...lo, ...lo, ...hi); nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
  })();
  const flowerGeo = (() => { const s = vcol(new THREE.CylinderGeometry(0.008, 0.01, 0.3, 3).translate(0, 0.15, 0), C(0x3f8a2a), 0, 1), h = vcol(new THREE.OctahedronGeometry(0.055, 0).scale(1, 0.6, 1).translate(0, 0.31, 0), [1, 1, 1], 0.05, 2), m = mergeGeometries([s, h], false); const n = m.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); return m; })();
  const grassGeo = (() => {      // (v82) 3 keresztben álló fűszál-kártya (átlátszó háttér), alul sötétebb
    const pos = [], col = [], nor = [], uv = [], lo = C(0x22321a), hi = C(0x8aa452);
    for (let k = 0; k < 3; k++) { const a = k * 1.047 + 0.2, c = Math.cos(a) * 0.32, s = Math.sin(a) * 0.32, hh = 0.55, V = [[-c, 0, -s, 0, 0, lo], [c, 0, s, 1, 0, lo], [c, hh, s, 1, 1, hi], [-c, hh, -s, 0, 1, hi]];
      for (const t of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) { const v = V[t]; pos.push(v[0], v[1], v[2]); uv.push(v[3], v[4]); col.push(...v[5]); nor.push(0, 1, 0); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
  })();
  const GN = navigator.xr && /OculusBrowser|Quest|Pico|Wolvic/i.test(navigator.userAgent) ? 2600 : 4000, FN = 260, grassMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: grassTex(), alphaTest: 0.45 });
  const grass = new THREE.InstancedMesh(grassGeo, grassMat, GN), flowers = new THREE.InstancedMesh(flowerGeo, new THREE.MeshLambertMaterial({ vertexColors: true }), FN);
  grass.frustumCulled = flowers.frustumCulled = false; grass.count = flowers.count = 0; group.add(grass, flowers);
  const FCOL = [0xd8d8d0, 0xc8b040, 0xb06a8a, 0x8a6ab0, 0xa84a3a].map(h => new THREE.Color(h)), gC = new THREE.Vector3(1e9, 0, 0), _gc = new THREE.Color();
  for (let i = 0; i < FN; i++) flowers.setColorAt(i, FCOL[0]);
  function placeGrass(head) {
    gC.set(head.x, 0, head.z); const G = 0.85, R = 30, i0 = Math.floor((head.x - O.x - R) / G), i1 = Math.floor((head.x - O.x + R) / G), j0 = Math.floor((head.z - O.z - R) / G), j1 = Math.floor((head.z - O.z + R) / G); let n = 0, f = 0;
    for (let i = i0; i <= i1 && n < GN; i++) for (let j = j0; j <= j1 && n < GN; j++) {
      const r1 = hash(i, j, 91), r2 = hash(i, j, 92), x = (i + r1) * G, z = (j + r2) * G;
      if (Math.hypot(x + O.x - head.x, z + O.z - head.z) > R) continue; if (hash(i, j, 93) > 0.25 + 0.6 * fbm(x * 0.07, z * 0.07, 95, 2)) continue;
      const h = Hl(x, z); if (h < 1.5 || h > 24 || slope(x, z) > 0.6 || inChurch(x, z, 1) || inQuarry(x, z, 5)) continue;
      const bb = bAt(x, z); if (bb === 'snow' || (bb === 'mount' && h > 18) || (bb === 'desert' && hash(i, j, 98) > 0.25)) continue;
      const s = 0.75 + hash(i, j, 94) * 0.6; _q.setFromAxisAngle(_YA, r1 * 6.28); _p.set(x + O.x, h + O.y - 0.03, z + O.z);
      if ((bb === 'forest' || bb === 'autumn') && f < FN && hash(i, j, 96) < 0.04) { _s.setScalar(0.8 + r2 * 0.5); M1.compose(_p, _q, _s); flowers.setMatrixAt(f, M1); flowers.setColorAt(f, FCOL[(hash(i, j, 97) * 5) | 0]); f++; continue; }
      _s.set(s, s * (0.9 + r2 * 0.8), s); M1.compose(_p, _q, _s); grass.setMatrixAt(n, M1); if (bb === 'desert') grass.setColorAt(n, _gc.setRGB(2.4, 1.9, 1.1)); else if (bb === 'autumn' || bb === 'indust') grass.setColorAt(n, _gc.setRGB(1.3 + r2 * 0.2, 1.1, 0.6)); else grass.setColorAt(n, _gc.setRGB(0.8 + r2 * 0.35, 0.85 + r1 * 0.25, 0.75 + r2 * 0.15)); n++;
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
  const noBuildAt = p => noBuild.some(r => p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1);
  return { group, O, H, slope: (x, z) => slope(x - O.x, z - O.z), colliders, colAdd, colDel, near, staticNear, terrainBoxes, nodes, setNode, nodesNear, safes, mines, bridges, update, inside, water, WATER_Y: O.y, HALF, lootSpots, npcSpots, noBuildAt, structs: STRUCTS, biomeAt: (x, z) => ISLES[isleAt(x - O.x, z - O.z)].b };
}
const _YA = new THREE.Vector3(0, 1, 0);
