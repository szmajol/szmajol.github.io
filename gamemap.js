// ============================================================
//  JÁTÉK PÁLYA: blokk rácsból (Minecraft térkép) a játék grafikájával
//  - falak / padló / mennyezet koszos labor textúrával, "sütött" lámpa fénnyel (nem kell valódi fény)
//  - üvegfülkék, zöld mérgező üveg, rácsok, korlátok, táblák
//  - vér, kosz, penész foltok
// ============================================================
import * as THREE from 'three';
import { rng } from './textures.js';

const B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
function decode(d) {
  const g = new Uint8Array(d.X * d.Y * d.Z); let i = 0;
  for (let k = 0; k < d.rle.length; k += 3) {
    const v = d.rle.charCodeAt(k) - 48, n = B36.indexOf(d.rle[k + 1]) * 36 + B36.indexOf(d.rle[k + 2]);
    g.fill(v, i, i + n); i += n;
  }
  return g;
}

// ---------------- textúrák ----------------
function canvasTex(w, h, draw, rep = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
function blot(g, x, y, rad, col, a) {
  const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
}
function drip(g, r, x, y, len, wid, col, a) {
  const gr = g.createLinearGradient(0, y, 0, y + len); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr; g.fillRect(x - wid / 2, y, wid, len);
  g.fillStyle = `rgba(${col},${a * 0.8})`; g.beginPath(); g.arc(x, y + len * 0.85, wid * 0.7, 0, 7); g.fill();
}
// beton fal: csempe sor alul, felül festett beton, kosz és penész
function wallTex(seed) {
  return canvasTex(512, 512, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#b9b7ad'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6000; i++) { const v = 120 + (r() * 90 | 0); g.fillStyle = `rgba(${v},${v - 3},${v - 12},0.25)`; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3); }
    // panel varratok
    g.strokeStyle = 'rgba(70,68,60,0.55)'; g.lineWidth = 3;
    for (let x = 0; x <= w; x += 256) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    g.beginPath(); g.moveTo(0, 256); g.lineTo(w, 256); g.stroke();
    for (let i = 0; i < 10; i++) blot(g, r() * w, r() * h, 40 + r() * 110, '85,78,55', 0.12 + r() * 0.15);
    for (let i = 0; i < 10; i++) drip(g, r, r() * w, r() * h * 0.5, 60 + r() * 220, 3 + r() * 10, r() < 0.5 ? '90,75,45' : '60,70,50', 0.2 + r() * 0.25);
    // penész foltok (zöldes-fekete pöttyhalmaz)
    for (let k = 0; k < 4; k++) {
      const cx = r() * w, cy = h * (0.4 + r() * 0.6), R = 30 + r() * 70;
      blot(g, cx, cy, R * 1.3, '40,50,30', 0.35);
      for (let i = 0; i < 160; i++) { const a = r() * 6.28, d = Math.pow(r(), 0.7) * R; g.fillStyle = `rgba(${20 + r() * 30 | 0},${35 + r() * 30 | 0},${15 + r() * 15 | 0},${0.3 + r() * 0.5})`; g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1 + r() * 4, 0, 7); g.fill(); }
    }
    // régi alvadt vér
    for (let k = 0; k < 3; k++) { const x = r() * w, y = r() * h; blot(g, x, y, 20 + r() * 30, '90,8,8', 0.6); drip(g, r, x, y, 40 + r() * 140, 4 + r() * 6, '85,6,6', 0.7); }
  });
}
function floorTex(seed) {
  return canvasTex(512, 512, (g, w, h) => {
    const r = rng(seed), T = 128;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const v = 140 + (r() * 30 | 0); g.fillStyle = `rgb(${v},${v + 1},${v - 2})`; g.fillRect(x * T, y * T, T, T);
      if (r() < 0.4) blot(g, x * T + T / 2, y * T + T / 2, T * 0.7, '70,62,40', 0.2 + r() * 0.25);
    }
    for (let i = 0; i < 5000; i++) { const v = 80 + (r() * 90 | 0); g.fillStyle = `rgba(${v},${v},${v - 10},0.3)`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
    g.strokeStyle = 'rgba(40,36,28,0.95)'; g.lineWidth = 5;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * T, 0); g.lineTo(i * T, h); g.stroke(); g.beginPath(); g.moveTo(0, i * T); g.lineTo(w, i * T); g.stroke(); }
    for (let i = 0; i < 6; i++) blot(g, r() * w, r() * h, 50 + r() * 100, '55,48,30', 0.25);
    // vér nyomok, csúszás nyomok
    for (let k = 0; k < 2; k++) { const x = r() * w, y = r() * h; blot(g, x, y, 25 + r() * 25, '95,6,6', 0.65); }
    g.strokeStyle = 'rgba(80,5,5,0.35)'; g.lineWidth = 9; g.lineCap = 'round';
    { let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 5; s++) { x += (r() - 0.3) * 60; y += (r() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
  });
}
function ceilTex(seed) {
  return canvasTex(256, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#a9aaa4'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) { const v = 90 + (r() * 80 | 0); g.fillStyle = `rgba(${v},${v},${v - 8},0.3)`; g.fillRect(r() * w, r() * h, 2, 2); }
    for (let i = 0; i < 4; i++) blot(g, r() * w, r() * h, 30 + r() * 50, '95,80,45', 0.35);
    for (let i = 0; i < 2; i++) blot(g, r() * w, r() * h, 20 + r() * 30, '30,40,22', 0.45);
    g.strokeStyle = '#6c6e69'; g.lineWidth = 4; g.strokeRect(0, 0, w, h);
  });
}
function woodTex(seed) {
  return canvasTex(256, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#6e4a2a'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 64) { g.fillStyle = `rgb(${95 + r() * 30 | 0},${62 + r() * 18 | 0},${34 + r() * 12 | 0})`; g.fillRect(0, y + 2, w, 60); }
    for (let i = 0; i < 300; i++) { g.strokeStyle = `rgba(40,25,12,${0.15 + r() * 0.25})`; g.lineWidth = 1; const y = r() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w / 3, y + (r() - 0.5) * 8, w * 2 / 3, y + (r() - 0.5) * 8, w, y); g.stroke(); }
    for (let i = 0; i < 4; i++) blot(g, r() * w, r() * h, 20 + r() * 40, '30,30,15', 0.35);
    if (r() < 0.7) blot(g, r() * w, r() * h, 18 + r() * 20, '90,8,8', 0.6);
  });
}
function hazardTex() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#e0b422'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1a1a16'; for (let i = -4; i < 8; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + 16, 0); g.lineTo(i * 32 + 16 + h, h); g.lineTo(i * 32 + h, h); g.fill(); }
    const r = rng(77); for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(40,35,20,${r() * 0.4})`; g.fillRect(r() * w, r() * h, 2, 2); }
  });
}
// matricák
function splatTex(seed, kind) {
  return canvasTex(256, 256, (g, w, h) => {
    const r = rng(seed); g.clearRect(0, 0, w, h);
    if (kind === 'blood') {
      const cx = 128, cy = 118;
      g.fillStyle = 'rgba(110,5,8,0.92)'; g.beginPath();
      for (let a = 0; a < 6.3; a += 0.25) { const d = 40 + r() * 40; g.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8); } g.fill();
      for (let i = 0; i < 40; i++) { const a = r() * 6.28, d = 60 + r() * 60; g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2 + r() * 7, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(70,0,4,0.6)'; g.beginPath(); g.arc(cx + 5, cy + 5, 30, 0, 7); g.fill();
      for (let i = 0; i < 6; i++) drip(g, r, cx - 60 + r() * 120, cy + 20, 50 + r() * 80, 5 + r() * 6, '100,4,6', 0.85);
    } else if (kind === 'hand') {
      g.fillStyle = 'rgba(105,4,6,0.85)';
      for (let k = 0; k < 3; k++) {
        const ox = 50 + k * 70 + r() * 10, oy = 90 + r() * 40;
        g.beginPath(); g.ellipse(ox, oy + 30, 22, 26, 0, 0, 7); g.fill();
        for (let f = 0; f < 4; f++) { g.beginPath(); g.ellipse(ox - 16 + f * 11, oy - 8 - (f === 1 || f === 2 ? 8 : 0), 5, 15, 0, 0, 7); g.fill(); }
        g.beginPath(); g.ellipse(ox + 24, oy + 22, 5, 12, -0.8, 0, 7); g.fill();
        drip(g, r, ox, oy + 50, 40 + r() * 60, 5, '100,4,6', 0.8);
      }
    } else if (kind === 'smear') {
      g.strokeStyle = 'rgba(100,5,7,0.75)'; g.lineCap = 'round';
      for (let k = 0; k < 4; k++) { g.lineWidth = 10 + r() * 14; g.beginPath(); g.moveTo(30, 60 + k * 30); g.bezierCurveTo(90, 40 + k * 35 + r() * 30, 160, 80 + k * 30, 230, 70 + k * 30 + r() * 30); g.stroke(); }
    } else if (kind === 'mold') {
      for (let i = 0; i < 500; i++) { const a = r() * 6.28, d = Math.pow(r(), 0.6) * 115; g.fillStyle = `rgba(${15 + r() * 30 | 0},${30 + r() * 35 | 0},${10 + r() * 15 | 0},${0.25 + r() * 0.6})`; g.beginPath(); g.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d * 0.8, 1 + r() * 6, 0, 7); g.fill(); }
    } else { // dirt
      for (let i = 0; i < 6; i++) blot(g, 128 + (r() - 0.5) * 120, 128 + (r() - 0.5) * 120, 40 + r() * 60, '50,42,25', 0.35);
    }
  });
}
function signTexture(text, seed) {
  return canvasTex(256, 128, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#8a6a40'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 200; i++) { g.strokeStyle = `rgba(50,30,15,${0.1 + r() * 0.2})`; const y = r() * h; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + (r() - 0.5) * 6); g.stroke(); }
    g.fillStyle = 'rgba(110,6,8,0.9)'; g.font = 'bold 40px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2);
    drip(g, r, w * (0.2 + r() * 0.6), h * 0.6, 40, 4, '110,6,8', 0.8);
    blot(g, r() * w, r() * h, 30, '40,30,15', 0.4);
  });
}
const SIGN_TEXTS = ['FUSS', 'SEGÍTSÉG', 'Ő ITT VAN', 'NE NÉZZ HÁTRA', 'TESZT 13', 'KIJÁRAT ?', 'BÚJJ EL', 'NEM VAGY EGYEDÜL'];

// ---------------- a pálya felépítése ----------------
// origin: a rács (0,0,0) sarka a világban; floorY: ennél a rács magasságnál van a padló teteje (világ y = 0)
export function buildGameMap(data, { origin = new THREE.Vector3(), S = 0.6, floorGY = 1 } = {}) {
  const { X, Y, Z } = data;
  const grid = decode(data);
  const at = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= X || y >= Y || z >= Z) ? 0 : grid[x + X * (z + Z * y)];
  const OPAQUE = c => c === 1 || c === 5 || c === 8 || c === 9;
  const GLASS = c => c >= 2 && c <= 4;
  const FULL = c => OPAQUE(c) || GLASS(c);
  const W = (gx, gy, gz, out) => out.set(origin.x + gx * S, origin.y + (gy - floorGY) * S, origin.z + gz * S);
  const group = new THREE.Group(); group.name = 'gameMap';
  const R = rng(1234);

  // ---- lámpák (minden szint mennyezete alatt, rácsban), némelyik kiégett / piros ----
  const lamps = [];
  for (let gx = 3; gx < X; gx += 7) for (let gz = 3; gz < Z; gz += 7) {
    let run = 0;
    for (let gy = 1; gy < Y - 1; gy++) {
      const c = at(gx, gy, gz);
      if (c === 0) { run++; if (OPAQUE(at(gx, gy + 1, gz)) && run >= 2 && OPAQUE(at(gx, gy - run, gz))) {
        const kind = R();
        lamps.push({ x: gx + 0.5, y: gy + 0.9, z: gz + 0.5, on: kind > 0.18, red: kind > 0.9, top: gy + 1 });
      } } else run = 0;
    }
  }
  const lampsOn = lamps.filter(l => l.on);
  // fény egy pontban (rács koordinátákban), takarással
  const LR = 10;
  function lightAt(px, py, pz, out) {
    let r = 0.16, g = 0.16, b = 0.17; // alap sötét
    for (const L of lampsOn) {
      const dx = L.x - px, dy = L.y - py, dz = L.z - pz, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > LR * LR) continue;
      const d = Math.sqrt(d2), steps = Math.ceil(d / 0.45);
      let blocked = false;
      for (let s = 1; s < steps; s++) {
        const t = s / steps; const c = at(Math.floor(px + dx * t), Math.floor(py + dy * t), Math.floor(pz + dz * t));
        if (OPAQUE(c)) { blocked = true; break; }
      }
      if (blocked) continue;
      const f = Math.max(0, 1 - d / LR); const k = f * f * 1.25;
      if (L.red) { r += k * 1.0; g += k * 0.25; b += k * 0.22; } else { r += k * 1.0; g += k * 0.97; b += k * 0.85; }
    }
    out[0] = Math.min(1.25, r); out[1] = Math.min(1.25, g); out[2] = Math.min(1.25, b);
    return out;
  }

  // ---- felületek (látható lapok, összevonva max 3x3 blokkos darabokba) ----
  // csoportok: 0 fal, 1 padló, 2 mennyezet, 3 fa, 4 sárga-fekete, 5 üveg, 6 zöld üveg, 7 kék üveg
  const buf = Array.from({ length: 8 }, () => ({ p: [], uv: [], c: [], idx: [] }));
  const faces = []; // matricákhoz: { n, cx,cy,cz (rács), w,h }
  const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const L3 = [0, 0, 0];
  const groupOf = (c, dy) => c === 1 ? (dy > 0 ? 1 : dy < 0 ? 2 : 0) : c === 5 ? 3 : (c === 8 || c === 9) ? 4 : c === 2 ? 5 : c === 3 ? 6 : 7;
  function emitQuad(gi, corners, n, mul = 1) {
    const B = buf[gi], base = B.p.length / 3;
    for (const q of corners) {
      B.p.push(origin.x + q[0] * S, origin.y + (q[1] - floorGY) * S, origin.z + q[2] * S);
      // világ szerinti UV (2 blokk = 1 textúra)
      const u = n[0] ? q[2] : q[0], v = n[1] ? q[2] : q[1];
      B.uv.push(u * S / 1.6, v * S / 1.6);
      lightAt(q[0] + n[0] * 0.3, q[1] + n[1] * 0.3 + (n[1] === 0 ? 0 : 0), q[2] + n[2] * 0.3, L3);
      // padló felé sötétedő falak (kosz)
      let k = 1;
      if (gi === 0) { const hgt = q[1] - floorGY; k = 0.72 + 0.28 * Math.min(1, Math.max(0, hgt / 2.5)); }
      if (gi === 4) { k = 1; }
      k *= mul; B.c.push(L3[0] * k, L3[1] * k, L3[2] * k);
    }
    B.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const MAXR = 3;
  for (let di = 0; di < 6; di++) {
    const [nx, ny, nz] = DIRS[di];
    // tengelyek: a = normális tengely, u, v = a lap tengelyei
    const a = nx ? 0 : ny ? 1 : 2, u = a === 0 ? 2 : 0, v = a === 1 ? 2 : 1;
    const dims = [X, Y, Z];
    const mask = new Int16Array(dims[u] * dims[v]);
    for (let s = 0; s < dims[a]; s++) {
      mask.fill(-1);
      for (let j = 0; j < dims[v]; j++) for (let i = 0; i < dims[u]; i++) {
        const p = [0, 0, 0]; p[a] = s; p[u] = i; p[v] = j;
        const c = at(p[0], p[1], p[2]); if (!FULL(c)) continue;
        const nb = at(p[0] + nx, p[1] + ny, p[2] + nz);
        if (OPAQUE(nb) || (GLASS(c) && nb === c) || (GLASS(c) && OPAQUE(nb))) continue;
        const gi = groupOf(c, ny);
        mask[i + j * dims[u]] = gi * 16 + (c === 9 ? 1 : 0);
      }
      for (let j = 0; j < dims[v]; j++) for (let i = 0; i < dims[u];) {
        const m = mask[i + j * dims[u]]; if (m < 0) { i++; continue; }
        let w = 1; while (i + w < dims[u] && w < MAXR && mask[i + w + j * dims[u]] === m) w++;
        let h = 1; outer: while (j + h < dims[v] && h < MAXR) { for (let k = 0; k < w; k++) if (mask[i + k + (j + h) * dims[u]] !== m) break outer; h++; }
        for (let jj = 0; jj < h; jj++) for (let k = 0; k < w; k++) mask[i + k + (j + jj) * dims[u]] = -1;
        const gi = m >> 4, plane = s + (nx + ny + nz > 0 ? 1 : 0);
        const P = (ii, jj) => { const q = [0, 0, 0]; q[a] = plane; q[u] = ii; q[v] = jj; return q; };
        let cs = [P(i, j), P(i + w, j), P(i + w, j + h), P(i, j + h)];
        // a lap a normális felé nézzen
        const e1 = [cs[1][0] - cs[0][0], cs[1][1] - cs[0][1], cs[1][2] - cs[0][2]], e2 = [cs[3][0] - cs[0][0], cs[3][1] - cs[0][1], cs[3][2] - cs[0][2]];
        const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        if (cr[0] * nx + cr[1] * ny + cr[2] * nz < 0) cs = [cs[0], cs[3], cs[2], cs[1]];
        emitQuad(gi, cs, [nx, ny, nz], m & 1 ? 0.12 : 1);
        if (gi <= 2) faces.push({ n: [nx, ny, nz], c: [(cs[0][0] + cs[2][0]) / 2, (cs[0][1] + cs[2][1]) / 2, (cs[0][2] + cs[2][2]) / 2], gi });
        i += w;
      }
    }
  }

  // ---- kis tárgyak (lapok, rácsok, kerítések, táblák) dobozokból ----
  const colliders = [];
  const box3 = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(W(x0, y0, z0, new THREE.Vector3()), W(x1, y1, z1, new THREE.Vector3()));
  function pushBox(gi, x0, y0, z0, x1, y1, z1, collide) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
    const quads = [
      [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0]], [[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], [-1, 0, 0]],
      [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0]], [[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [0, -1, 0]],
      [[x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, z1], [0, 0, 1]], [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [0, 0, -1]],
    ];
    for (const q of quads) emitQuad(gi, q.slice(0, 4), q[4]);
    if (collide) colliders.push(box3(x0, y0, z0, x1, y1, z1));
  }
  const signs = [];
  for (let gy = 0; gy < Y; gy++) for (let gz = 0; gz < Z; gz++) for (let gx = 0; gx < X; gx++) {
    const c = at(gx, gy, gz);
    if (c === 6) pushBox(3, gx, gy, gz, gx + 1, gy + 0.5, gz + 1, false);
    else if (c === 7) pushBox(3, gx, gy + 0.5, gz, gx + 1, gy + 1, gz + 1, false);
    else if (c >= 16 && c < 32) {
      const m = c - 16, N = m & 1, E = m & 2, Sd = m & 4, Wd = m & 8;
      const t = 0.035, cxp = gx + 0.5, czp = gz + 0.5;
      // rúdak
      const rods = [];
      if (E) rods.push([gx + 0.75, czp], [gx + 0.95, czp]); if (Wd) rods.push([gx + 0.25, czp], [gx + 0.05, czp]);
      if (N) rods.push([cxp, gz + 0.25], [cxp, gz + 0.05]); if (Sd) rods.push([cxp, gz + 0.75], [cxp, gz + 0.95]);
      rods.push([cxp, czp]);
      for (const [rx, rz] of rods) pushBox(0, rx - t, gy, rz - t, rx + t, gy + 1, rz + t, false);
      // ütköző: vékony fal a kapcsolat irányában
      const x0 = Wd ? gx : cxp - 0.08, x1 = E ? gx + 1 : cxp + 0.08, z0 = N ? gz : czp - 0.08, z1 = Sd ? gz + 1 : czp + 0.08;
      if (E || Wd) colliders.push(box3(x0, gy, czp - 0.08, x1, gy + 1, czp + 0.08));
      if (N || Sd) colliders.push(box3(cxp - 0.08, gy, z0, cxp + 0.08, gy + 1, z1));
      if (!(E || Wd || N || Sd)) colliders.push(box3(cxp - 0.08, gy, czp - 0.08, cxp + 0.08, gy + 1, czp + 0.08));
    } else if (c >= 32 && c < 48) {
      const m = c - 32, cxp = gx + 0.5, czp = gz + 0.5;
      pushBox(3, cxp - 0.125, gy, czp - 0.125, cxp + 0.125, gy + 1, czp + 0.125, true);
      const rail = (x0, z0, x1, z1) => { for (const yy of [0.4, 0.75]) pushBox(3, x0, gy + yy, z0, x1, gy + yy + 0.15, z1, false); colliders.push(box3(x0, gy, z0, x1, gy + 1, z1)); };
      if (m & 2) rail(cxp, czp - 0.06, gx + 1, czp + 0.06); if (m & 8) rail(gx, czp - 0.06, cxp, czp + 0.06);
      if (m & 1) rail(cxp - 0.06, gz, cxp + 0.06, czp); if (m & 4) rail(cxp - 0.06, czp, cxp + 0.06, gz + 1);
    } else if (c >= 48 && c < 52) signs.push({ gx, gy, gz, f: c - 48 });
  }

  // ---- táblák: szomszédos táblák egy nagy táblává, rajta felirat ----
  const FV = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]]; // é, k, d, ny (a tábla erre néz)
  const used = new Set(); let si = 0;
  for (const s of signs) {
    const key = s.gx + ',' + s.gy + ',' + s.gz; if (used.has(key)) continue;
    const cl = []; const st = [s]; used.add(key);
    while (st.length) { const q = st.pop(); cl.push(q); for (const o of signs) { const k2 = o.gx + ',' + o.gy + ',' + o.gz; if (used.has(k2) || o.f !== q.f) continue; if (Math.abs(o.gx - q.gx) + Math.abs(o.gy - q.gy) + Math.abs(o.gz - q.gz) === 1) { used.add(k2); st.push(o); } } }
    const n = FV[s.f];
    let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (const q of cl) { mn = [Math.min(mn[0], q.gx), Math.min(mn[1], q.gy), Math.min(mn[2], q.gz)]; mx = [Math.max(mx[0], q.gx + 1), Math.max(mx[1], q.gy + 1), Math.max(mx[2], q.gz + 1)]; }
    // a tábla a blokk hátsó (fal felőli) szélén
    const c = [(mn[0] + mx[0]) / 2 - n[0] * 0.42, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2 - n[2] * 0.42];
    const wB = n[0] ? mx[2] - mn[2] : mx[0] - mn[0], hB = (mx[1] - mn[1]) * 0.8;
    const tex = signTexture(SIGN_TEXTS[si++ % SIGN_TEXTS.length], 90 + si);
    lightAt(c[0] + n[0] * 0.5, c[1], c[2] + n[2] * 0.5, L3);
    const mat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(L3[0], L3[1], L3[2]) });
    const m = new THREE.Mesh(new THREE.BoxGeometry(wB * S * 0.95, hB * S, 0.05), mat);
    W(c[0], c[1], c[2], m.position); m.lookAt(m.position.clone().add(new THREE.Vector3(n[0], 0, n[2])));
    group.add(m);
  }

  // ---- ütközők: teli blokkok 3D-ben összevonva ----
  {
    const seen = new Uint8Array(X * Y * Z);
    const id = (x, y, z) => x + X * (z + Z * y);
    const ok = (x, y, z) => x < X && y < Y && z < Z && FULL(at(x, y, z)) && !seen[id(x, y, z)];
    for (let y = 0; y < Y; y++) for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) {
      if (!ok(x, y, z)) continue;
      let w = 1; while (ok(x + w, y, z)) w++;
      let d = 1; dl: while (true) { for (let k = 0; k < w; k++) if (!ok(x + k, y, z + d)) break dl; d++; }
      let h = 1; hl: while (true) { for (let dz = 0; dz < d; dz++) for (let k = 0; k < w; k++) if (!ok(x + k, y + h, z + dz)) break hl; h++; }
      for (let yy = 0; yy < h; yy++) for (let dz = 0; dz < d; dz++) for (let k = 0; k < w; k++) seen[id(x + k, y + yy, z + dz)] = 1;
      colliders.push(box3(x, y, z, x + w, y + h, z + d));
    }
    // lapok (fél blokk)
    for (let y = 0; y < Y; y++) for (let z = 0; z < Z; z++) for (let x = 0; x < X;) {
      const c = at(x, y, z); if (c !== 6 && c !== 7) { x++; continue; }
      let w = 1; while (at(x + w, y, z) === c) w++;
      colliders.push(c === 6 ? box3(x, y, z, x + w, y + 0.5, z + 1) : box3(x, y + 0.5, z, x + w, y + 1, z + 1));
      x += w;
    }
  }

  // ---- hálók ----
  const tex = { wall: wallTex(501), floor: floorTex(502), ceil: ceilTex(503), wood: woodTex(504), haz: hazardTex() };
  const mats = [
    new THREE.MeshBasicMaterial({ map: tex.wall, vertexColors: true }),
    new THREE.MeshBasicMaterial({ map: tex.floor, vertexColors: true }),
    new THREE.MeshBasicMaterial({ map: tex.ceil, vertexColors: true }),
    new THREE.MeshBasicMaterial({ map: tex.wood, vertexColors: true }),
    new THREE.MeshBasicMaterial({ map: tex.haz, vertexColors: true }),
    new THREE.MeshBasicMaterial({ color: 0xbfe6ef, vertexColors: true, transparent: true, opacity: 0.22, depthWrite: false }),
    new THREE.MeshBasicMaterial({ color: 0x5cff5c, vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false }),
    new THREE.MeshBasicMaterial({ color: 0x4060ff, vertexColors: true, transparent: true, opacity: 0.45, depthWrite: false }),
  ];
  // a fémrudak (rács) a fal anyagát kapják, de sötétebben
  buf.forEach((B, gi) => {
    if (!B.idx.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3));
    g.setIndex(B.idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mats[gi]); m.renderOrder = gi >= 5 ? 2 : 0; group.add(m);
  });

  // ---- lámpatestek ----
  const lampOn = new THREE.MeshBasicMaterial({ color: 0xfff6dc }), lampRed = new THREE.MeshBasicMaterial({ color: 0xff3020 }), lampOff = new THREE.MeshBasicMaterial({ color: 0x2a2b28 });
  const lampFrame = new THREE.MeshBasicMaterial({ color: 0x1a1b19 });
  const flicker = [];
  for (const L of lamps) {
    const p = W(L.x, L.top, L.z, new THREE.Vector3());
    const fr = new THREE.Mesh(new THREE.BoxGeometry(1.1 * S, 0.06, 0.4 * S), lampFrame); fr.position.copy(p); fr.position.y -= 0.03; group.add(fr);
    const pan = new THREE.Mesh(new THREE.BoxGeometry(1.0 * S, 0.02, 0.3 * S), L.on ? (L.red ? lampRed : lampOn.clone()) : lampOff); pan.position.copy(p); pan.position.y -= 0.065; group.add(pan);
    if (L.on && !L.red && R() < 0.25) flicker.push(pan);
  }

  // ---- vér, kosz, penész matricák ----
  const decalTex = { blood: [splatTex(11, 'blood'), splatTex(12, 'blood')], hand: [splatTex(13, 'hand')], smear: [splatTex(14, 'smear')], mold: [splatTex(15, 'mold'), splatTex(16, 'mold')], dirt: [splatTex(17, 'dirt')] };
  const decalMats = new Map();
  const getDecalMat = (t, col) => { const k = t.uuid + col.getHexString(); if (!decalMats.has(k)) decalMats.set(k, new THREE.MeshBasicMaterial({ map: t, color: col, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); return decalMats.get(k); };
  const qCol = c => new THREE.Color(Math.round(c[0] * 6) / 6, Math.round(c[1] * 6) / 6, Math.round(c[2] * 6) / 6);
  const shuffled = faces.slice().sort(() => R() - 0.5);
  let nd = 0;
  for (const f of shuffled) {
    if (nd > 170) break;
    const wallF = f.n[1] === 0, floorF = f.n[1] > 0;
    if (!wallF && !floorF) { if (R() < 0.85) continue; }
    let kind;
    const roll = R();
    if (wallF) kind = f.c[1] - floorGY < 1.5 ? (roll < 0.45 ? 'mold' : roll < 0.7 ? 'dirt' : roll < 0.85 ? 'blood' : 'hand') : (roll < 0.35 ? 'blood' : roll < 0.55 ? 'hand' : roll < 0.75 ? 'smear' : 'mold');
    else if (floorF) kind = roll < 0.55 ? 'blood' : roll < 0.8 ? 'dirt' : 'smear';
    else kind = 'mold';
    const list = decalTex[kind], t = list[(R() * list.length) | 0];
    lightAt(f.c[0] + f.n[0] * 0.3, f.c[1] + f.n[1] * 0.3, f.c[2] + f.n[2] * 0.3, L3);
    const size = (kind === 'mold' ? 1.2 + R() * 1.6 : kind === 'hand' ? 0.9 : 0.8 + R() * 1.4) * S;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size * (kind === 'smear' ? 1.6 : 1), size), getDecalMat(t, qCol(L3)));
    W(f.c[0] + (R() - 0.5) * 1.5 * (f.n[0] ? 0 : 1), f.c[1] + (wallF ? (R() - 0.5) * 1.2 : 0), f.c[2] + (R() - 0.5) * 1.5 * (f.n[2] ? 0 : 1), m.position);
    m.position.x += f.n[0] * 0.012; m.position.y += f.n[1] * 0.012; m.position.z += f.n[2] * 0.012;
    m.lookAt(m.position.clone().add(new THREE.Vector3(f.n[0], f.n[1], f.n[2])));
    if (!wallF) m.rotateZ(R() * 6.28);
    group.add(m); nd++;
  }

  // ---- kezdőpontok (földszint, szabad hely 3 blokk magasan, nem fal mellett) ----
  const spawns = [];
  for (let gz = 2; gz < Z - 2; gz += 5) for (let gx = 2; gx < X - 2; gx += 5) {
    const gy = floorGY;
    if (!OPAQUE(at(gx, gy - 1, gz))) continue;
    let free = true;
    for (let dy = 0; dy < 4 && free; dy++) for (let dx = -1; dx <= 1 && free; dx++) for (let dz = -1; dz <= 1; dz++) if (at(gx + dx, gy + dy, gz + dz) !== 0) { free = false; break; }
    if (free) spawns.push(W(gx + 0.5, gy, gz + 0.5, new THREE.Vector3()));
  }
  const bounds = new THREE.Box3(W(-1, -2, -1, new THREE.Vector3()), W(X + 1, Y + 2, Z + 1, new THREE.Vector3()));
  let ft = 0;
  function update(dt) {
    ft += dt;
    for (let i = 0; i < flicker.length; i++) {
      const on = Math.sin(ft * (7 + i * 3.1)) + Math.sin(ft * (13.3 + i)) > -1.2 || Math.random() < 0.3;
      flicker[i].material.color.setHex(on ? 0xfff6dc : 0x3a3a34);
    }
  }
  return { group, colliders, spawns, bounds, update, lamps: lamps.length, faces: faces.length };
}
