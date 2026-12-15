// ============================================================
//  PÁLYA ÉPÍTŐ KÉSZLET (v59) – dobozokból épített pályákhoz
//  - falak ajtónyílással, födémek, lépcsők, korlátok, lámpák, matricák
//  - NYITHATÓ AJTÓK (forgó ajtólap, mozgó ütközővel)
//  - a fény be van sütve a csúcsokba (MeshBasic) -> a Questen is gyors
//  - egy síkba eső, villódzó (z-fighting) felületek automatikus javítása
//  - lövés / robbanás villanása a sütött fényű felületeken is látszik (FLASH)
// ============================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boxUV, MAP_BY_ID, decalMaterial, DECAL_BY_ID } from './editor_parts.js?v=66';

// ---------------- villanás (torkolattűz, robbanás) ----------------
// 2 villanás egyszerre (pl. két lövés / lövés + robbanás)
export const FLASH = {
  p0: { value: new THREE.Vector3(0, -999, 0) }, c0: { value: new THREE.Color(0, 0, 0) }, r0: { value: 6 },
  p1: { value: new THREE.Vector3(0, -999, 0) }, c1: { value: new THREE.Color(0, 0, 0) }, r1: { value: 6 },
};
export function patchFlash(mat) {
  if (!mat || !mat.isMeshBasicMaterial || mat.userData.flash) return mat;
  mat.userData.flash = true;
  mat.onBeforeCompile = sh => {
    sh.uniforms.uFP0 = FLASH.p0; sh.uniforms.uFC0 = FLASH.c0; sh.uniforms.uFR0 = FLASH.r0;
    sh.uniforms.uFP1 = FLASH.p1; sh.uniforms.uFC1 = FLASH.c1; sh.uniforms.uFR1 = FLASH.r1;
    sh.vertexShader = 'varying vec3 vFlashW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vFlashW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform vec3 uFP0; uniform vec3 uFC0; uniform float uFR0; uniform vec3 uFP1; uniform vec3 uFC1; uniform float uFR1; varying vec3 vFlashW;\n' +
      sh.fragmentShader.replace('#include <color_fragment>', `vec3 _alb = diffuseColor.rgb;
#include <color_fragment>
{ float a0 = clamp(1.0 - distance(vFlashW, uFP0) / uFR0, 0.0, 1.0); float a1 = clamp(1.0 - distance(vFlashW, uFP1) / uFR1, 0.0, 1.0);
  diffuseColor.rgb += _alb * (uFC0 * (a0 * a0) + uFC1 * (a1 * a1)); }`);
  };
  mat.customProgramCacheKey = () => 'flash2';
  mat.needsUpdate = true;
  return mat;
}
export function patchFlashTree(root) { root.traverse(o => { if (o.isMesh) { if (Array.isArray(o.material)) o.material.forEach(patchFlash); else patchFlash(o.material); } }); }

// ---------------- egy síkba eső felületek (villódzás) javítása ----------------
// recs: { b: [x0,y0,z0,x1,y1,z1], geo, key } – ha két különböző anyagú doboz egy-egy lapja ugyanabban a síkban
// van és átfedik egymást, a kisebbiket 1.5 mm-rel összehúzzuk (így a nagyobbik látszik, nem villog)
export function fixCoplanar(recs, eps = 0.0006, onShrink = null) {
  const list = recs.filter(r => r.geo || onShrink).sort((a, b) => a.b[0] - b.b[0]);
  const shrink = new Set();
  const area = (r, ax) => { const s = [r.b[3] - r.b[0], r.b[4] - r.b[1], r.b[5] - r.b[2]]; return ax === 0 ? s[1] * s[2] : ax === 1 ? s[0] * s[2] : s[0] * s[1]; };
  for (let i = 0; i < list.length; i++) {
    const A = list[i];
    for (let j = i + 1; j < list.length; j++) {
      const B = list[j];
      if (B.b[0] > A.b[3] + eps) break;
      if (A.key === B.key) continue;
      for (let ax = 0; ax < 3; ax++) {
        // a másik két tengelyen átfednek?
        let ok = true;
        for (let c = 0; c < 3 && ok; c++) if (c !== ax && Math.min(A.b[c + 3], B.b[c + 3]) - Math.max(A.b[c], B.b[c]) <= 0.005) ok = false;
        if (!ok) continue;
        if (Math.abs(A.b[ax] - B.b[ax]) < eps || Math.abs(A.b[ax + 3] - B.b[ax + 3]) < eps) shrink.add(area(A, ax) <= area(B, ax) ? A : B);
      }
    }
  }
  if (onShrink) { for (const r of shrink) onShrink(r); return shrink.size; }
  for (const r of shrink) {
    const p = r.geo.attributes.position, c = [(r.b[0] + r.b[3]) / 2, (r.b[1] + r.b[4]) / 2, (r.b[2] + r.b[5]) / 2];
    const s = [0, 1, 2].map(a => { const h = (r.b[a + 3] - r.b[a]) / 2; return h > 0.006 ? (h - 0.0015) / h : 1; });
    for (let i = 0; i < p.count; i++) p.setXYZ(i, c[0] + (p.getX(i) - c[0]) * s[0], c[1] + (p.getY(i) - c[1]) * s[1], c[2] + (p.getZ(i) - c[2]) * s[2]);
    p.needsUpdate = true;
  }
  return shrink.size;
}

// ---------------- textúra segédek ----------------
export function ctex(w, h, draw, rep = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
export function speckle(g, x0, y0, w, h, r, n, cols, s = 2) {
  for (let i = 0; i < n; i++) { g.globalAlpha = 0.2 + r() * 0.5; g.fillStyle = cols[(r() * cols.length) | 0]; g.fillRect(x0 + r() * w, y0 + r() * h, s, s); }
  g.globalAlpha = 1;
}
export function blot(g, x, y, rad, col, a) { const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
// a textúra szélén átforduló folt (nincs varrat ismétléskor)
export function blotW(g, w, h, x, y, rad, col, a) { for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) if (x + ox + rad > 0 && x + ox - rad < w && y + oy + rad > 0 && y + oy - rad < h) blot(g, x + ox, y + oy, rad, col, a); }

// ============================================================
//  A KÉSZLET
//  origin: a pálya (0,0,0) sarka a világban; X,Y,Z: a pálya mérete (m) a fény-takarás rácshoz
// ============================================================
export function createKit({ origin, X, Y, Z, amb = [0.1, 0.105, 0.11], seed = 1, rngf, lampScale = 1 }) {
  const O = origin.clone();
  const group = new THREE.Group(); group.position.copy(O);
  const colliders = [], buckets = new Map(), lamps = [], spawns = [], seekSpawns = [], recs = [], doors = [], dynMeshes = [];
  const R = rngf(seed);

  const L = (o, tile) => { const m = new THREE.MeshLambertMaterial(o); if (tile) m.userData.tile = tile; return m; };
  const BM = (o, k) => { const m = new THREE.MeshBasicMaterial(o); if (k) m.userData.k = k; return m; };
  const AT = m => { m.userData.atlas = true; return m; };

  function matKey(m) { return [m.type, m.color ? m.color.getHexString() : '', m.map ? m.map.uuid : '', m.alphaMap ? m.alphaMap.uuid : '', m.transparent, m.opacity, m.side, m.alphaTest, m.depthWrite, m.polygonOffset, m.userData.k || ''].join('|'); }
  function put(geo, mat, ro = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const key = matKey(mat) + '|' + ro;
    let bk = buckets.get(key); if (!bk) buckets.set(key, bk = { mat, ro, geos: [] });
    bk.geos.push(g);
    return { g, key };
  }
  // fény-takarás rács (falak, födémek)
  const GC = 0.4, GX = Math.ceil(X / GC), GY = Math.ceil(Y / GC), GZ = Math.ceil(Z / GC);
  const occ = new Uint8Array(GX * GY * GZ);
  function markOcc(x0, y0, z0, x1, y1, z1) {
    const i0 = Math.max(0, Math.floor(x0 / GC)), i1 = Math.min(GX - 1, Math.floor((x1 - 0.001) / GC));
    const j0 = Math.max(0, Math.floor(y0 / GC)), j1 = Math.min(GY - 1, Math.floor((y1 - 0.001) / GC));
    const k0 = Math.max(0, Math.floor(z0 / GC)), k1 = Math.min(GZ - 1, Math.floor((z1 - 0.001) / GC));
    for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) occ[i + GX * (k + GZ * j)] = 1;
  }
  function col(x0, y0, z0, x1, y1, z1, step = false) {
    const b = new THREE.Box3(new THREE.Vector3(x0 + O.x, y0 + O.y, z0 + O.z), new THREE.Vector3(x1 + O.x, y1 + O.y, z1 + O.z));
    if (step) b.step = true; colliders.push(b); return b;
  }
  const seg = (s) => Math.min(40, Math.max(1, Math.round(s / 1.2)));
  function box(x0, y0, z0, x1, y1, z1, mat, collide = true, o = {}) {
    if (x1 < x0) [x0, x1] = [x1, x0]; if (y1 < y0) [y0, y1] = [y1, y0]; if (z1 < z0) [z0, z1] = [z1, z0];
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    if (w < 0.0005 || h < 0.0005 || d < 0.0005) return;
    if (mat) {
      const g = new THREE.BoxGeometry(w, h, d, seg(w), seg(h), seg(d));
      if (o.uvY0) { g.translate((x0 + x1) / 2, h / 2, (z0 + z1) / 2); if (mat.userData.tile) boxUV(g, mat.userData.tile); g.translate(0, y0, 0); }
      else { g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); if (mat.userData.tile) boxUV(g, mat.userData.tile); }
      const r = put(g, mat, o.ro || 0);
      if (!mat.transparent && !o.ro) recs.push({ b: [x0, y0, z0, x1, y1, z1], geo: r.g, key: r.key });
    }
    if (collide) col(x0, y0, z0, x1, y1, z1, !!o.step);
    if (o.occ) markOcc(x0, y0, z0, x1, y1, z1);
  }
  const _o = new THREE.Object3D(); _o.rotation.order = 'YXZ';
  function mesh(geo, mat, x, y, z, ry = 0, rx = 0, rz = 0, s = 1) {
    _o.position.set(x, y, z); _o.rotation.set(rx, ry, rz, 'YXZ'); if (typeof s === 'number') _o.scale.setScalar(s); else _o.scale.set(s[0], s[1], s[2]); _o.updateMatrix();
    geo.applyMatrix4(_o.matrix); put(geo, mat);
  }
  function cyl(r, h, x, y0, z, mat, segs = 14, r2 = r) { mesh(new THREE.CylinderGeometry(r, r2, h, segs), mat, x, y0 + h / 2, z); }
  // forgástest (profil pontok [sugár, magasság]) – gömbölyű tartályok, lombikok
  function lathe(pts, x, y, z, mat, segs = 20, s = 1) { mesh(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), segs), mat, x, y, z, 0, 0, 0, s); }
  function item(id, x, y, z, ry = 0, s = 1, prm = {}, collide = true) {
    const it = MAP_BY_ID[id]; if (!it) return;
    const p = { ...(it.dims || {}), mat: it.mat, col: it.col || '#ffffff', text: it.text, ...prm };
    const g = it.b(p); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); g.updateMatrixWorld(true);
    g.traverse(o => { if (o.isMesh) put(o.geometry.clone().applyMatrix4(o.matrixWorld), o.material, o.renderOrder); });
    if (collide && !/^(papirok|kabel|tabla|szellozo|gomb|lombik)/.test(id)) {
      const bb = new THREE.Box3().setFromObject(g);
      if (bb.max.y - bb.min.y > 0.05) col(bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z);
    }
  }
  // forgatott keret a bútorokhoz: k = merre néz az eleje (0: +z, 1: +x, 2: -z, 3: -x)
  function frame(x, z, k) {
    const tr = (lx, lz) => k === 0 ? [x + lx, z + lz] : k === 1 ? [x + lz, z - lx] : k === 2 ? [x - lx, z - lz] : [x - lz, z + lx];
    return {
      ry: k * Math.PI / 2, tr,
      b(lx0, y0, lz0, lx1, y1, lz1, mat, collide, o) { if (collide === undefined) collide = Math.abs(lx1 - lx0) >= 0.1 && Math.abs(lz1 - lz0) >= 0.1 && Math.abs(y1 - y0) >= 0.02; const [ax, az] = tr(lx0, lz0), [bx, bz] = tr(lx1, lz1); box(Math.min(ax, bx), y0, Math.min(az, bz), Math.max(ax, bx), y1, Math.max(az, bz), mat, collide, o); },
      c(lx0, y0, lz0, lx1, y1, lz1) { const [ax, az] = tr(lx0, lz0), [bx, bz] = tr(lx1, lz1); col(Math.min(ax, bx), y0, Math.min(az, bz), Math.max(ax, bx), y1, Math.max(az, bz)); },
      m(geo, mat, lx, y, lz, rx = 0, rz = 0, ry2 = 0, s = 1) { const [wx, wz] = tr(lx, lz); mesh(geo, mat, wx, y, wz, k * Math.PI / 2 + ry2, rx, rz, s); },
      cy(r, h, lx, y0, lz, mat, segs = 12, r2 = r) { const [wx, wz] = tr(lx, lz); cyl(r, h, wx, y0, wz, mat, segs, r2); },
      la(pts, lx, y, lz, mat, segs = 16, s = 1) { const [wx, wz] = tr(lx, lz); lathe(pts, wx, y, wz, mat, segs, s); },
    };
  }
  function decal(kind, v, size, x, y, z, n = null, rot = null) {
    const d = DECAL_BY_ID[kind] || DECAL_BY_ID.dirt;
    const g = new THREE.PlaneGeometry(size * (d.wide || 1), size * (d.tall || 1));
    g.rotateZ(rot === null ? R() * 6.28 : rot);
    if (!n) g.rotateX(-Math.PI / 2); else g.rotateY(Math.atan2(n[0], n[1]));
    g.translate(x, y, z); put(g, decalMaterial(kind, v), 2);
  }
  // falra tett lap (tábla, plakát): ax 'x' = a fal x mentén fut (z = k), side: melyik oldalán (+1/-1)
  const T = 0.2;
  function wallPlane(ax, k, c, y, w, h, side, mat, depth = 0.02, gap = 0) {
    const f0 = k + side * (T / 2 + gap), f1 = k + side * (T / 2 + gap + depth);
    if (ax === 'x') box(c - w / 2, y - h / 2, Math.min(f0, f1), c + w / 2, y + h / 2, Math.max(f0, f1), mat, false);
    else box(Math.min(f0, f1), y - h / 2, c - w / 2, Math.max(f0, f1), y + h / 2, c + w / 2, mat, false);
  }
  // falra feszített kép (pl. vérrel írt szöveg) – vékony sík, nem doboz
  function wallSheet(ax, k, c, y, w, h, side, mat, gap = 0.006) {
    const g = new THREE.PlaneGeometry(w, h);
    if (ax === 'x') { if (side < 0) g.rotateY(Math.PI); g.translate(c, y, k + side * (T / 2 + gap)); }
    else { g.rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2); g.translate(k + side * (T / 2 + gap), y, c); }
    put(g, mat, 2);
  }

  // ---- falak ajtónyílásokkal ----
  // holes: [{c, w, h, y (alja), glass, trim}]
  function wall(ax, k, a0, a1, y0, y1, mat, holes = [], o = {}) {
    const t = o.t ?? T, off = o.off ?? 0, cl = o.collide ?? true, trim = o.trim ?? true, oc = o.occ ?? true, tm = o.trimMat;
    const S = (p0, q0, p1, q1, m = mat, c2 = cl) => {
      if (p1 - p0 < 0.001 || q1 - q0 < 0.001) return;
      if (ax === 'x') box(p0, q0, k + off - t / 2, p1, q1, k + off + t / 2, m, c2, { occ: oc && m === mat });
      else box(k + off - t / 2, q0, p0, k + off + t / 2, q1, p1, m, c2, { occ: oc && m === mat });
    };
    const hs = holes.map(h => (typeof h === 'number' ? { c: h } : h)).map(h => ({ w: 1.2, h: 2.25, y: 0, ...h })).sort((a, b) => a.c - b.c);
    let cur = a0;
    for (const h of hs) {
      const p = h.c - h.w / 2, q = h.c + h.w / 2;
      S(cur, y0, p, y1);
      if (h.y > 0) S(p, y0, q, y0 + h.y);
      S(p, y0 + h.y + h.h, q, y1);
      if (h.glass) S(p, y0 + h.y, q, y0 + h.y + h.h, h.glass, true);
      if (trim && h.trim !== false) doorFrame(ax, k + off, h.c, y0 + h.y, h, t, tm);
      cur = q;
    }
    S(cur, y0, a1, y1);
  }
  function doorFrame(ax, k, c, y0, h, t, tm) {
    const d = t + 0.08, m = tm || TRIM, F = (a0, b0, a1, b1) => ax === 'x' ? box(a0, b0, k - d / 2, a1, b1, k + d / 2, m, false) : box(k - d / 2, b0, a0, k + d / 2, b1, a1, m, false);
    const p = c - h.w / 2, q = c + h.w / 2;
    F(p - 0.08, y0, p, y0 + h.h + 0.08); F(q, y0, q + 0.08, y0 + h.h + 0.08); F(p - 0.08, y0 + h.h, q + 0.08, y0 + h.h + 0.08);
  }
  let TRIM = L({ color: 0x2c2e2d });
  function setTrim(m) { TRIM = m; }

  // ---- NYITHATÓ AJTÓ ----
  // a nyílás a falban legyen (wall holes); ax/k: a fal; c: a nyílás közepe; w,h: méret; y0: alja
  // hinge: -1 = a kisebb koordinátájú oldalon van a zsanér, +1 = a nagyobbikon; side: merre nyílik (+1/-1 a fal normálja mentén)
  function door(ax, k, c, y0, w, h, side, hinge, mat, o = {}) {
    const lw = w - 0.04, hx = c + hinge * (w / 2 - 0.02);
    const along = ax === 'x' ? [1, 0] : [0, 1], nrm = ax === 'x' ? [0, 1] : [1, 0];
    const dirC = [-hinge * along[0], -hinge * along[1]], dirO = [side * nrm[0], side * nrm[1]];
    const hingeL = ax === 'x' ? [hx, k] : [k, hx];
    doors.push({ ax, k, c, y0, w, h, lw, side, hinge, mat, hingeL, dirC, dirO, glass: !!o.glass, label: o.label || null, locked: !!o.locked });
    return doors.length - 1;
  }

  // ---- födém: padló felül, mennyezet alul ----
  function slab(x0, z0, x1, z1, fm, y, cm, th = 0.2) {
    box(x0, y - 0.02, z0, x1, y, z1, fm, false);
    box(x0, y - th, z0, x1, y - 0.02, z1, cm, false, { occ: true });
    col(x0, y - th, z0, x1, y, z1);
  }
  // lépcső: a fokok alatt tömör (fal felé nem lóg ki), ütközés: rámpa fokok
  function stair(axis, a0, a1, b0, b1, y0, y1, mat, sideMat, nose) {
    // axis 'z': x a0..a1 szélesség, z b0 (alja) -> b1 (teteje); axis 'x': z a0..a1, x b0 -> b1
    const dir = Math.sign(b1 - b0), Ln = Math.abs(b1 - b0), n = Math.max(2, Math.round((y1 - y0) / 0.19)), rise = (y1 - y0) / n, run = Ln / n;
    const B = (p0, q0, p1, q1, ya, yb, m, c2, o) => axis === 'z' ? box(p0, ya, Math.min(q0, q1), p1, yb, Math.max(q0, q1), m, c2, o) : box(Math.min(q0, q1), ya, p0, Math.max(q0, q1), yb, p1, m, c2, o);
    for (let i = 0; i < n; i++) {
      const ba = b0 + dir * i * run, bc = b0 + dir * (i + 1) * run, top = y0 + (i + 1) * rise;
      B(a0, ba, a1, bc, y0, top - 0.05, sideMat, false); B(a0, ba, a1, bc, top - 0.05, top, mat, false);
      if (nose) B(a0 + 0.02, bc - dir * 0.07, a1 - 0.02, bc, top - 0.003, top + 0.003, nose, false);
    }
    const N = 24;
    for (let j = 0; j < N; j++) {
      const ba = b0 + dir * j * Ln / N, bc = b0 + dir * (j + 1) * Ln / N, yy = Math.min(y1, y0 + (j + 0.5) / N * (y1 - y0) + rise / 2);
      B(a0, ba, a1, bc, Math.max(y0, yy - 0.3), yy, null, true, { step: true });
    }
    for (let q = 0; q < 4; q++) {
      const j = q * 6, ba = b0 + dir * j * Ln / N, bc = b0 + dir * (j + 6) * Ln / N, top = y0 + (j + 0.5) / N * (y1 - y0) + rise / 2 - 0.3;
      if (top > y0 + 0.05) B(a0, ba, a1, bc, y0, top, null, true);
    }
  }
  // korlát
  let RAILM = null, RAILP = null;
  function setRail(m, post) { RAILM = m; RAILP = post; }
  function rail(ax, k, a0, a1, y, h = 1.05, sloped = null) {
    const n = Math.max(1, Math.round((a1 - a0) / 1.3));
    const S = (p0, q0, p1, q1, dt, m) => ax === 'x' ? box(p0, q0, k - dt, p1, q1, k + dt, m, false) : box(k - dt, q0, p0, k + dt, q1, p1, m, false);
    S(a0, y + h - 0.06, a1, y + h, 0.035, RAILM);
    S(a0, y + h * 0.5 - 0.02, a1, y + h * 0.5 + 0.02, 0.02, RAILP);
    S(a0, y, a1, y + 0.1, 0.012, RAILM);
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; S(a - 0.025, y, a + 0.025, y + h, 0.025, RAILP); }
    if (ax === 'x') col(a0, y, k - 0.06, a1, y + h, k + 0.06); else col(k - 0.06, y, a0, k + 0.06, y + h, a1);
  }
  // ferde korlát a lépcső mellé (axis: a lépcső iránya, k: a korlát helye keresztben)
  function stairRail(axis, k, b0, b1, y0, y1, h = 1.0) {
    const n = 6, dir = b1 - b0;
    for (let i = 0; i <= n; i++) {
      const t = i / n, b = b0 + dir * t, y = y0 + (y1 - y0) * t;
      if (axis === 'z') box(k - 0.025, y, b - 0.025, k + 0.025, y + h, b + 0.025, RAILP, false); else box(b - 0.025, y, k - 0.025, b + 0.025, y + h, k + 0.025, RAILP, false);
    }
    const L2 = Math.hypot(dir, y1 - y0), g = new THREE.BoxGeometry(0.06, 0.06, L2);
    const ang = Math.atan2(y1 - y0, Math.abs(dir));
    if (axis === 'z') mesh(g, RAILM, k, (y0 + y1) / 2 + h, (b0 + b1) / 2, 0, dir > 0 ? -ang : ang);
    else mesh(g, RAILM, (b0 + b1) / 2, (y0 + y1) / 2 + h, k, Math.PI / 2, dir > 0 ? -ang : ang);
    // (nincs ütközője: a PC-s evezésnél a kéz beleakadt és visszalökte a játékost)
  }
  // lámpa (fénycső) a mennyezeten
  let LAMPM = null;
  function setLampMats(m) { LAMPM = m; }
  function lamp(x, y, z, kind = 'on', along = 'x', o = {}) {
    const [hx, hz] = along === 'x' ? [0.62, 0.16] : [0.16, 0.62];
    if (o.hang) box(x - 0.01, y, z - 0.01, x + 0.01, o.hang, z + 0.01, LAMPM.body, false);
    box(x - hx, y - 0.07, z - hz, x + hx, y, z + hz, LAMPM.body, false);
    const gm = kind === 'off' ? LAMPM.off : kind === 'flick' ? LAMPM.flick : kind === 'red' ? LAMPM.alarm : kind === 'warm' ? LAMPM.warm : kind === 'green' ? LAMPM.green : LAMPM.on;
    box(x - hx + 0.05, y - 0.09, z - hz + 0.04, x + hx - 0.05, y - 0.07, z + hz - 0.04, gm, false);
    const I = o.I ?? 0.8, Rr = o.R ?? 7;
    if (kind === 'on' || kind === 'warm') lamps.push({ x, y: y - 0.45, z, R: Rr, I, c: kind === 'warm' ? [1, 0.88, 0.7] : [0.9, 1, 0.93] });
    else if (kind === 'flick') lamps.push({ x, y: y - 0.45, z, R: Rr * 0.8, I: I * 0.5, c: [0.9, 1, 0.9] });
    else if (kind === 'red') lamps.push({ x, y: y - 0.45, z, R: 6, I: 0.95, c: [1, 0.1, 0.06] });
    else if (kind === 'green') lamps.push({ x, y: y - 0.45, z, R: Rr, I, c: [0.35, 1, 0.45] });
  }
  const glow = (x, y, z, R2, I, c) => lamps.push({ x, y, z, R: R2, I, c });
  const addSpawn = (x, y, z) => spawns.push(new THREE.Vector3(x + O.x, y + O.y, z + O.z));
  const addSeek = (x, y, z) => seekSpawns.push(new THREE.Vector3(x + O.x, y + O.y, z + O.z));

  // ================= ÖSSZEVONÁS + FÉNY SÜTÉS =================
  function finish({ name, fog, update: extraUpdate, doorTex }) {
    const fixed = fixCoplanar(recs);
    const cache = new Map();
    function occAt(x, y, z) { const i = Math.floor(x / GC), j = Math.floor(y / GC), k = Math.floor(z / GC); if (i < 0 || j < 0 || k < 0 || i >= GX || j >= GY || k >= GZ) return false; return occ[i + GX * (k + GZ * j)] === 1; }
    function blocked(ax, ay, az, bx, by, bz) {
      const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.sqrt(dx * dx + dy * dy + dz * dz), n = Math.ceil(d / 0.3);
      for (let s = 1; s < n; s++) { const t = s / n; if (occAt(ax + dx * t, ay + dy * t, az + dz * t)) return true; }
      return false;
    }
    const LC = 6, lgrid = new Map();
    for (const l of lamps) { const r = Math.ceil(l.R / LC); const ci = Math.floor(l.x / LC), ck = Math.floor(l.z / LC); for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const key = (ci + a) + ',' + (ck + b); if (!lgrid.has(key)) lgrid.set(key, []); lgrid.get(key).push(l); } }
    function lightAt(px, py, pz, nx, ny, nz) {
      const sx = px + nx * 0.45, sy = py + ny * 0.45, sz = pz + nz * 0.45;
      let r = amb[0], g = amb[1], b = amb[2];
      const list = lgrid.get(Math.floor(px / LC) + ',' + Math.floor(pz / LC)) || [];
      for (const Lp of list) {
        const dx = Lp.x - px, dy = Lp.y - py, dz = Lp.z - pz, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > Lp.R * Lp.R) continue;
        const d = Math.sqrt(d2) || 0.001;
        if (blocked(sx, sy, sz, Lp.x, Lp.y, Lp.z)) continue;
        const f = Math.pow(1 - d / Lp.R, 1.8) * Lp.I * lampScale, ndl = Math.max(0, (dx * nx + dy * ny + dz * nz) / d), k = f * (0.25 + 0.75 * ndl);
        r += k * Lp.c[0]; g += k * Lp.c[1]; b += k * Lp.c[2];
      }
      // a sarkok / padló széle sötétebb (egyszerű "ambient occlusion": közeli takaró cellák)
      let oc = 0; for (const [ox, oy, oz] of [[0.35, 0, 0], [-0.35, 0, 0], [0, 0, 0.35], [0, 0, -0.35], [0, 0.35, 0]]) if (occAt(sx + ox, sy + oy, sz + oz)) oc++;
      const ao = 1 - oc * 0.09;
      const up = ny > 0.5 ? 1 : ny < -0.5 ? 0.8 : 0.92;
      return [Math.min(1.25, r * up * ao), Math.min(1.25, g * up * ao), Math.min(1.25, b * up * ao)];
    }
    function bake(geo) {
      const p = geo.attributes.position, n = geo.attributes.normal, cnt = p.count, out = new Float32Array(cnt * 3);
      for (let i = 0; i < cnt; i++) {
        const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
        const key = Math.round(px * 4) + ',' + Math.round(py * 4) + ',' + Math.round(pz * 4) + ',' + Math.round(nx * 2) + ',' + Math.round(ny * 2) + ',' + Math.round(nz * 2);
        let c = cache.get(key); if (!c) { c = lightAt(px, py, pz, nx, ny, nz); cache.set(key, c); }
        out[i * 3] = c[0]; out[i * 3 + 1] = c[1]; out[i * 3 + 2] = c[2];
      }
      geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
    }
    const animMats = { flick: [], alarm: [], pulse: [] };
    let triCount = 0;
    const addMesh = (mg, mat, ro) => { mg.computeBoundingSphere(); const m = new THREE.Mesh(mg, patchFlash(mat)); m.renderOrder = ro; m.matrixAutoUpdate = false; m.updateMatrix(); group.add(m); triCount += mg.attributes.position.count / 3; };
    const tint = (mg, c) => { const a = mg.attributes.color.array; for (let i = 0; i < a.length; i += 3) { a[i] *= c.r; a[i + 1] *= c.g; a[i + 2] *= c.b; } };
    const solid = [], atlasList = [];
    for (const bk of buckets.values()) {
      const m0 = bk.mat;
      if (m0.isMeshLambertMaterial && !m0.map && !m0.alphaMap && !m0.transparent && !m0.alphaTest && m0.side === THREE.FrontSide && !bk.ro) { solid.push(bk); continue; }
      if (m0.userData.atlas && m0.map && m0.map.image && !bk.ro) { atlasList.push(bk); continue; }
      const mg = mergeGeometries(bk.geos, false); if (!mg) continue;
      let mat = m0;
      if (!mat.isMeshBasicMaterial) {
        mat = new THREE.MeshBasicMaterial({ map: m0.map || null, alphaMap: m0.alphaMap || null, color: m0.color ? m0.color.clone() : new THREE.Color(1, 1, 1), transparent: m0.transparent, opacity: m0.opacity, alphaTest: m0.alphaTest, side: m0.side, depthWrite: m0.depthWrite, polygonOffset: m0.polygonOffset, polygonOffsetFactor: m0.polygonOffsetFactor, polygonOffsetUnits: m0.polygonOffsetUnits, vertexColors: true });
        if (m0.isMeshPhongMaterial && m0.transparent && !m0.map && !m0.alphaMap) mat.opacity = Math.max(0.15, m0.opacity);
        bake(mg);
      } else if (mat.userData.k && animMats[mat.userData.k]) animMats[mat.userData.k].push(mat);
      addMesh(mg, mat, bk.ro);
    }
    if (solid.length) {
      const parts = solid.map(bk => { const mg = mergeGeometries(bk.geos, false); bake(mg); tint(mg, bk.mat.color); return mg; });
      addMesh(mergeGeometries(parts, false), new THREE.MeshBasicMaterial({ vertexColors: true }), 0);
    }
    if (atlasList.length) {
      const AW = 2048, PAD = 3;
      const its = atlasList.map(bk => { const img = bk.mat.map.image, sc = Math.min(1, 384 / img.width, 256 / img.height); return { bk, img, w: Math.round(img.width * sc), h: Math.round(img.height * sc) }; }).sort((a, b) => b.h - a.h);
      let x = 0, y = 0, rowH = 0;
      for (const it of its) { if (x + it.w + PAD * 2 > AW) { x = 0; y += rowH; rowH = 0; } it.x = x + PAD; it.y = y + PAD; x += it.w + PAD * 2; rowH = Math.max(rowH, it.h + PAD * 2); }
      const AH = Math.min(4096, 2 ** Math.ceil(Math.log2(Math.max(256, y + rowH))));
      const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH; const g = cv.getContext('2d');
      for (const it of its) { g.drawImage(it.img, it.x - PAD, it.y - PAD, it.w + PAD * 2, it.h + PAD * 2); g.drawImage(it.img, it.x, it.y, it.w, it.h); }
      const at = new THREE.CanvasTexture(cv); at.colorSpace = THREE.SRGBColorSpace; at.anisotropy = 4;
      const parts = its.map(it => {
        const mg = mergeGeometries(it.bk.geos, false); bake(mg); tint(mg, it.bk.mat.color);
        const uv = mg.attributes.uv.array;
        for (let i = 0; i < uv.length; i += 2) { const u = Math.min(1, Math.max(0, uv[i])), v = Math.min(1, Math.max(0, uv[i + 1])); uv[i] = (it.x + u * it.w) / AW; uv[i + 1] = 1 - (it.y + (1 - v) * it.h) / AH; }
        return mg;
      });
      addMesh(mergeGeometries(parts, false), new THREE.MeshBasicMaterial({ map: at, vertexColors: true }), 0);
    }
    // ---- ajtók (külön hálók, forognak) ----
    const yawOf = (dx, dz) => Math.atan2(-dz, dx);
    const dObjs = doors.map((d, i) => {
      const pivot = new THREE.Group();
      pivot.position.set(d.hingeL[0], d.y0, d.hingeL[1]);
      const geo = new THREE.BoxGeometry(d.lw, d.h - 0.03, 0.05); geo.translate(d.lw / 2 + 0.01, (d.h - 0.03) / 2 + 0.01, 0);
      // fény a nyílás közepén (mindkét oldalról átlagolva)
      const cx = d.ax === 'x' ? d.c : d.k, cz = d.ax === 'x' ? d.k : d.c, nx = d.ax === 'x' ? 0 : 1, nz = d.ax === 'x' ? 1 : 0;
      const a = lightAt(cx + nx * 0.3, d.y0 + 1.3, cz + nz * 0.3, nx, 0, nz), b = lightAt(cx - nx * 0.3, d.y0 + 1.3, cz - nz * 0.3, -nx, 0, -nz);
      const lc = new THREE.Color(Math.min(1, (a[0] + b[0]) / 2 + 0.06), Math.min(1, (a[1] + b[1]) / 2 + 0.06), Math.min(1, (a[2] + b[2]) / 2 + 0.06));
      const mat = patchFlash(new THREE.MeshBasicMaterial({ map: d.mat.map || null, color: (d.mat.color ? d.mat.color.clone() : new THREE.Color(1, 1, 1)).multiply(lc) }));
      // a kilincsek ugyanabban a hálóban (1 rajzolás / ajtó): a UV-juk a textúra világos fém lemezére mutat
      const parts = [geo.index ? geo.toNonIndexed() : geo];
      for (const s of [-1, 1]) { const hg = new THREE.BoxGeometry(0.14, 0.03, 0.04).toNonIndexed(); hg.translate(d.lw - 0.13, 1.02, s * 0.05); const uv = hg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, 0.075); parts.push(hg); }
      const leaf = new THREE.Mesh(mergeGeometries(parts, false), mat); pivot.add(leaf);
      group.add(pivot);
      const box3 = new THREE.Box3(); colliders.push(box3);
      const yc = yawOf(d.dirC[0], d.dirC[1]), yo = yawOf(d.dirO[0], d.dirO[1]);
      let dl = yo - yc; while (dl > Math.PI) dl -= 2 * Math.PI; while (dl < -Math.PI) dl += 2 * Math.PI;
      const obj = {
        i, pivot, leaf, col: box3, open: false, t: 0, cool: 0, locked: d.locked, w: d.lw, h: d.h,
        center: new THREE.Vector3(cx + O.x, d.y0 + 1.1 + O.y, cz + O.z),
        apply(t) {
          this.t = t; const yaw = yc + dl * t; pivot.rotation.y = yaw; pivot.updateMatrix(); pivot.updateMatrixWorld(true);
          const ex = Math.cos(yaw) * d.lw, ez = -Math.sin(yaw) * d.lw, hx = d.hingeL[0] + O.x, hz = d.hingeL[1] + O.z, th = 0.04;
          box3.min.set(Math.min(hx, hx + ex) - th, d.y0 + O.y, Math.min(hz, hz + ez) - th);
          box3.max.set(Math.max(hx, hx + ex) + th, d.y0 + d.h + O.y, Math.max(hz, hz + ez) + th);
        },
      };
      obj.apply(0);
      return obj;
    });
    group.updateMatrixWorld(true);
    // kezdőpontok ellenőrzése (ne legyenek bútorban)
    const okSpawns = spawns.filter(s => { const b = new THREE.Box3(new THREE.Vector3(s.x - 0.3, s.y + 0.1, s.z - 0.3), new THREE.Vector3(s.x + 0.3, s.y + 1.8, s.z + 0.3)); return !colliders.some(c => !c.step && c.intersectsBox(b)); });
    const bounds = new THREE.Box3(new THREE.Vector3(O.x - 1, O.y - 2, O.z - 1), new THREE.Vector3(O.x + X + 1, O.y + Y + 2, O.z + Z + 1));
    let ft = 0;
    function update(dt) {
      ft += dt;
      const on = Math.sin(ft * 7.3) + Math.sin(ft * 13.1) > -1.1 || Math.random() < 0.2;
      for (const m of animMats.flick) m.color.setHex(on ? 0xeaffea : 0x2a2c28);
      const pulse = 0.25 + 0.75 * Math.max(0, Math.sin(ft * 4.2));
      for (const m of animMats.alarm) m.color.setRGB(0.35 + 0.65 * pulse, 0.04 + 0.1 * pulse, 0.03);
      const gp = 0.75 + 0.25 * Math.sin(ft * 1.7);
      for (const m of animMats.pulse) m.color.setRGB(0.25 * gp, 0.95 * gp, 0.4 * gp);
      if (extraUpdate) extraUpdate(dt, ft);
    }
    return {
      name, group, colliders, spawns: okSpawns.length ? okSpawns : spawns, seekSpawns, bounds, update, fog, doors: dObjs,
      stats: { tris: triCount | 0, colliders: colliders.length, meshes: group.children.length, spawns: okSpawns.length, allSpawns: spawns.length, lamps: lamps.length, coplanarFixed: fixed, doors: dObjs.length },
    };
  }

  return { O, group, R, L, BM, AT, put, col, box, mesh, cyl, lathe, item, frame, decal, wallPlane, wallSheet, wall, door, slab, stair, rail, stairRail, lamp, glow, setTrim, setRail, setLampMats, addSpawn, addSeek, finish, T, colliders, lamps, dynMeshes };
}
