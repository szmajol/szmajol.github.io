// ============================================================
//  JÁTÉK PÁLYA: blokk rácsból (Minecraft térkép) a játék grafikájával
//  - falak / padló / mennyezet koszos labor textúrával, "sütött" lámpa fénnyel (nem kell valódi fény)
//  - üvegfülkék, zöld mérgező üveg, rácsok, korlátok, táblák
//  - vér, kosz, penész foltok
// ============================================================
import * as THREE from 'three';
import { rng, wallTexture, floorTexture, ceilingTexture, warningSign } from './textures.js?v=75';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
export function splatTex(seed, kind) {
  return canvasTex(256, 256, (g, w, h) => {
    const r = rng(seed); g.clearRect(0, 0, w, h);
    if (kind === 'blood') {
      const cx = 128, cy = 118;
      // fröccs: kis sötét folt + szétszórt cseppek
      g.fillStyle = 'rgba(72,10,10,0.9)'; g.beginPath();
      for (let a = 0; a < 6.3; a += 0.3) { const d = 18 + r() * 22; g.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.85); } g.fill();
      for (let i = 0; i < 55; i++) { const a = r() * 6.28, d = 25 + Math.pow(r(), 0.8) * 95; g.fillStyle = `rgba(${60 + r() * 30 | 0},8,8,${0.6 + r() * 0.35})`; g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.5 + r() * 5, 0, 7); g.fill(); }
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
    } else if (kind === 'scratch') {
      // karmolás nyomok: 3-4 mély, sötét barázda világos szélekkel
      g.lineCap = 'round';
      const n = 3 + (r() < 0.5 ? 1 : 0), ang = (r() - 0.5) * 0.6;
      for (let k = 0; k < n; k++) {
        const x0 = 70 + k * 34 + r() * 8, y0 = 30 + r() * 20, x1 = x0 + Math.sin(ang) * 180 + (r() - 0.5) * 20, y1 = 220 - r() * 25;
        g.strokeStyle = 'rgba(25,20,16,0.9)'; g.lineWidth = 9 - k * 0.8; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + 14, (y0 + y1) / 2, x1, y1); g.stroke();
        g.strokeStyle = 'rgba(220,215,200,0.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0 + 5, y0 + 3); g.quadraticCurveTo((x0 + x1) / 2 + 19, (y0 + y1) / 2, x1 + 4, y1 - 2); g.stroke();
        if (r() < 0.5) { g.strokeStyle = 'rgba(110,8,8,0.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x0, y0 + 10); g.quadraticCurveTo((x0 + x1) / 2 + 12, (y0 + y1) / 2, x1, y1 - 10); g.stroke(); }
      }
    } else if (kind === 'trail') {
      // vonszolás nyoma: hosszú véres csík
      g.lineCap = 'round';
      for (let k = 0; k < 3; k++) { g.strokeStyle = `rgba(${80 + r() * 30 | 0},6,8,${0.35 + r() * 0.35})`; g.lineWidth = 18 + r() * 26; g.beginPath(); g.moveTo(10, 128 + (r() - 0.5) * 40); g.bezierCurveTo(90, 90 + r() * 80, 170, 90 + r() * 80, 246, 128 + (r() - 0.5) * 40); g.stroke(); }
      for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(70,6,6,${0.5 + r() * 0.4})`; g.beginPath(); g.arc(r() * w, 128 + (r() - 0.5) * 90, 1 + r() * 4, 0, 7); g.fill(); }
    } else if (kind.startsWith('chem')) {
      // kiömlött vegyszer: szabálytalan, fényes tócsa (zöld / sárga / lila)
      const col = kind === 'chemG' ? [70, 230, 60] : kind === 'chemY' ? [225, 200, 40] : [170, 60, 220];
      const cx = 128, cy = 128;
      g.beginPath(); for (let a = 0; a <= 6.3; a += 0.25) { const d = 60 + r() * 45; g.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8); } g.closePath();
      g.fillStyle = `rgba(${col[0] * 0.55 | 0},${col[1] * 0.55 | 0},${col[2] * 0.55 | 0},0.75)`; g.fill();
      g.beginPath(); for (let a = 0; a <= 6.3; a += 0.3) { const d = 38 + r() * 30; g.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8); } g.closePath();
      g.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},0.65)`; g.fill();
      for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(cx + (r() - 0.5) * 220, cy + (r() - 0.5) * 190, 4 + r() * 12, 0, 7); g.fill(); }
      blot(g, cx - 20, cy - 18, 30, '255,255,255', 0.35);
    } else if (kind.startsWith('paper')) {
      // szakadt, gyűrött papírlap (szöveg sorokkal), néha véres
      const pts = [[30, 18], [226, 26], [232, 236], [24, 232]];
      g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
      for (let k = 0; k < 4; k++) {
        const a = pts[k], b = pts[(k + 1) % 4], torn = (kind === 'paperT' && k === 1) || r() < 0.25;
        for (let t = 0.1; t <= 1.0001; t += 0.1) g.lineTo(a[0] + (b[0] - a[0]) * t + (torn ? (r() - 0.5) * 26 : 0), a[1] + (b[1] - a[1]) * t + (torn ? (r() - 0.5) * 26 : 0));
      }
      g.closePath(); g.fillStyle = '#e6e2d4'; g.fill();
      g.save(); g.clip();
      for (let y = 50; y < 220; y += 16) { g.fillStyle = 'rgba(40,40,60,0.55)'; g.fillRect(44, y, 60 + r() * 120, 3); }
      for (let i = 0; i < 4; i++) blot(g, r() * w, r() * h, 30 + r() * 50, '120,100,60', 0.25);
      g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(r() * w, r() * h); g.lineTo(r() * w, r() * h); g.stroke(); }
      if (kind === 'paperB') { blot(g, 150, 160, 50, '120,8,8', 0.85); for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(110,6,6,0.8)'; g.beginPath(); g.arc(150 + (r() - 0.5) * 140, 160 + (r() - 0.5) * 140, 2 + r() * 5, 0, 7); g.fill(); } }
      g.restore();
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
    g.fillStyle = '#e8e7e2'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#2a2a28'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = '#1e1e1c'; g.font = 'bold 38px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2);
    for (let i = 0; i < 3; i++) blot(g, r() * w, r() * h, 20 + r() * 30, '120,118,110', 0.15);
  });
}
const SIGN_TEXTS = ['LABOR A', 'RAKTÁR', 'B SZEKTOR', 'KIJÁRAT', 'TESZT 13', 'KARANTÉN', 'C SZEKTOR', 'IRODA'];

// kopott deszka szögekkel
function plankTex(seed) {
  return canvasTex(256, 64, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#8a6440'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${50 + r() * 30 | 0},${30 + r() * 20 | 0},15,${0.15 + r() * 0.3})`; g.lineWidth = 1 + r(); const y = r() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w / 3, y + (r() - 0.5) * 6, w * 2 / 3, y + (r() - 0.5) * 6, w, y + (r() - 0.5) * 4); g.stroke(); }
    for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(40,25,12,0.5)'; g.beginPath(); g.ellipse(r() * w, r() * h, 5 + r() * 6, 3, 0, 0, 7); g.fill(); }
    blot(g, r() * w, h / 2, 40, '60,45,30', 0.3);
    g.strokeStyle = 'rgba(30,18,8,0.8)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    for (const x of [14, w - 14]) for (const y of [h * 0.3, h * 0.7]) { g.fillStyle = '#3a3a3a'; g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); g.fillStyle = '#8a8a88'; g.beginPath(); g.arc(x - 0.8, y - 0.8, 1.4, 0, 7); g.fill(); blot(g, x + 2, y + 5, 7, '110,60,25', 0.4); }
  });
}
// fém rács (átlátszó lyukakkal)
function grateTex() {
  const t = canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#5a5d60'; g.lineWidth = 5;
    for (let i = 0; i <= 8; i++) { const p = i * 16; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
    g.strokeStyle = '#2c2e30'; g.lineWidth = 10; g.strokeRect(0, 0, w, h);
    const r = rng(9); for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(110,60,25,${r() * 0.5})`; g.fillRect(r() * w, r() * h, 2, 2); }
  });
  return t;
}
// zöld, kiömlött folyadék (a cellák alakját követi, szabálytalan széllel)
function puddleTex(cells, x0, z0, wB, hB, seed) {
  const PX = 64, W2 = Math.ceil(wB * PX), H2 = Math.ceil(hB * PX);
  const t = canvasTex(W2, H2, (g, w, h) => {
    const r = rng(seed);
    g.clearRect(0, 0, w, h);
    for (const c of cells) {
      const cx = (c[0] + 0.5 - x0) * PX, cy = (c[2] + 0.5 - z0) * PX;
      for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(70,200,40,0.85)'; g.beginPath(); g.ellipse(cx + (r() - 0.5) * PX * 0.6, cy + (r() - 0.5) * PX * 0.6, PX * (0.45 + r() * 0.35), PX * (0.4 + r() * 0.35), r() * 3, 0, 7); g.fill(); }
    }
    // kifröccsent cseppek a szélén
    for (let i = 0; i < cells.length * 10; i++) { const c = cells[(r() * cells.length) | 0]; const a = r() * 6.28, d = PX * (0.7 + r() * 0.6); g.fillStyle = 'rgba(70,200,40,0.8)'; g.beginPath(); g.arc((c[0] + 0.5 - x0) * PX + Math.cos(a) * d, (c[2] + 0.5 - z0) * PX + Math.sin(a) * d, 2 + r() * 6, 0, 7); g.fill(); }
    // fényes felület, sötétebb közép
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < cells.length * 2; i++) blot(g, r() * w, r() * h, 20 + r() * 40, '30,110,20', 0.35);
    for (let i = 0; i < cells.length * 2; i++) blot(g, r() * w, r() * h, 6 + r() * 14, '210,255,170', 0.45);
    g.globalCompositeOperation = 'source-over';
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
// vérrel a falra írt szöveg (lefolyó cseppekkel)
export function bloodWriting(text, seed) {
  // ujjal / kézzel a falra kent vér: egyenetlen szélek, beszáradt sötét perem, nedves fényes közép,
  // ujjnyomok csíkjai, lefolyó cseppek a végükön gömbbel, fröccsenések
  return canvasTex(1024, 512, (g, w, h) => {
    const r = rng(seed);
    g.clearRect(0, 0, w, h);
    const mk = document.createElement('canvas'); mk.width = w; mk.height = h; const m = mk.getContext('2d');
    m.font = 'bold 230px Impact, "Arial Black", sans-serif'; m.textAlign = 'center'; m.textBaseline = 'middle'; m.fillStyle = '#fff';
    // betűnként kicsit elforgatva / elcsúsztatva (kézzel írt hatás)
    const chars = [...(window.tr ? window.tr(text) : text)], widths = chars.map(c => m.measureText(c).width), tw = widths.reduce((a, b) => a + b, 0) * 1.06;
    let x = w / 2 - tw / 2;
    for (let i = 0; i < chars.length; i++) {
      m.save(); m.translate(x + widths[i] / 2, h * 0.36 + (r() - 0.5) * 22); m.rotate((r() - 0.5) * 0.16); m.scale(0.92 + r() * 0.16, 0.9 + r() * 0.2);
      m.fillText(chars[i], 0, 0); m.restore(); x += widths[i] * 1.06;
    }
    const D = m.getImageData(0, 0, w, h).data, on = (px, py) => px >= 0 && py >= 0 && px < w && py < h && D[(py * w + px) * 4 + 3] > 120;
    const dab = (px, py, rad, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(px, py, rad * (0.8 + r() * 0.5), rad * (0.7 + r() * 0.5), r() * 3, 0, 7); g.fill(); };
    // 1) beszáradt barnás-sötét perem
    for (let py = 0; py < h; py += 4) for (let px = 0; px < w; px += 4) if (on(px, py) && r() < 0.8) dab(px + (r() - 0.5) * 4, py + (r() - 0.5) * 4, 3 + r() * 2.5, `rgba(${48 + r() * 20 | 0},${6 + r() * 6 | 0},4,${0.35 + r() * 0.3})`);
    // 2) friss, sűrű vér a közepén
    for (let py = 0; py < h; py += 3) for (let px = 0; px < w; px += 3) if (on(px, py) && on(px + 5, py) && on(px - 5, py) && on(px, py + 5) && on(px, py - 5)) dab(px + (r() - 0.5) * 3, py + (r() - 0.5) * 3, 3 + r() * 3, `rgba(${105 + r() * 40 | 0},${4 + r() * 10 | 0},${6 + r() * 8 | 0},${0.55 + r() * 0.35})`);
    // 3) ujjnyom-csíkok (a kenés iránya), itt-ott kifogyott a vér
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 9; i++) { const cx = r() * w, cy = h * 0.2 + r() * h * 0.35, rr = 25 + r() * 50, gr = g.createRadialGradient(cx, cy, 0, cx, cy, rr); gr.addColorStop(0, 'rgba(0,0,0,' + (0.25 + r() * 0.3).toFixed(2) + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(cx - rr, cy - rr, rr * 2, rr * 2); }
    for (let i = 0; i < 260; i++) {
      const px = (r() * w) | 0, py = (r() * h) | 0; if (!on(px, py)) continue;
      const ang = (r() < 0.6 ? Math.PI / 2 : 0) + (r() - 0.5) * 0.5, L = 10 + r() * 34;
      g.strokeStyle = `rgba(0,0,0,${0.18 + r() * 0.35})`; g.lineWidth = 0.8 + r() * 1.8;
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(ang) * L, py + Math.sin(ang) * L); g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    // 4) nedves csillogás
    for (let i = 0; i < 900; i++) { const px = (r() * w) | 0, py = (r() * h) | 0; if (on(px, py) && on(px + 6, py + 6)) { g.fillStyle = `rgba(200,${40 + r() * 30 | 0},${40 + r() * 20 | 0},${0.08 + r() * 0.18})`; g.beginPath(); g.ellipse(px, py, 1 + r() * 3, 0.6 + r() * 1.5, -0.6, 0, 7); g.fill(); } }
    // 5) lefolyó cseppek a betűk aljáról
    for (let px = 6; px < w; px += 5) {
      let low = -1; for (let py = h - 1; py > 0; py -= 2) if (on(px, py)) { low = py; break; }
      if (low < 0 || r() > 0.2) continue;
      const len = 25 + r() * r() * 230, wid = 2.5 + r() * 4.5;
      let cx = px, cy = low - 3;
      for (let k = 0; k < len; k += 2) {
        const t = k / len, ww = wid * (1 - t * 0.45);
        g.fillStyle = `rgba(${100 + (1 - t) * 25 | 0},6,8,${0.85 - t * 0.15})`; g.beginPath(); g.ellipse(cx, cy, ww / 2, 1.8, 0, 0, 7); g.fill();
        cy += 2; cx += (r() - 0.5) * 0.5;
      }
      g.fillStyle = 'rgba(95,5,7,0.9)'; g.beginPath(); g.ellipse(cx, cy, wid * 0.62, wid * 0.8, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(190,50,50,0.2)'; g.beginPath(); g.arc(cx - wid * 0.2, cy - wid * 0.25, wid * 0.22, 0, 7); g.fill();
    }
    // 6) fröccsenések (nagyobb csepp + körülötte apró pöttyök)
    for (let i = 0; i < 14; i++) {
      const cx = w * 0.08 + r() * w * 0.84, cy = h * 0.12 + r() * h * 0.5, R0 = 2 + r() * 6;
      g.fillStyle = 'rgba(110,6,8,0.85)'; g.beginPath(); g.arc(cx, cy, R0, 0, 7); g.fill();
      for (let k = 0; k < 8; k++) { const a = r() * 6.28, d = R0 + r() * 26; g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0.6 + r() * 1.8, 0, 7); g.fill(); }
    }
  });
}// puha fényfolt (vészlámpa körüli ragyogás)
let _glow = null;
function glowTex() {
  if (_glow) return _glow;
  _glow = canvasTex(64, 64, (g, w, h) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  return _glow;
}

// ---------------- a pálya felépítése ----------------
// origin: a rács (0,0,0) sarka a világban; floorY: ennél a rács magasságnál van a padló teteje (világ y = 0)
export function buildGameMap(data, { origin = new THREE.Vector3(), S = 0.6, floorGY = 1, ramps = [] } = {}) {
  const { X, Y, Z } = data;
  const grid = decode(data);
  const at = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= X || y >= Y || z >= Z) ? 0 : grid[x + X * (z + Z * y)];
  const OPAQUE = c => c === 1 || c === 5 || c === 8 || c === 9;
  const GLASS = c => c === 2 || c === 4;   // (a zöld 'üveg' valójában kiömlött folyadék, nem blokk)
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
        lamps.push({ x: gx + 0.5, y: gy + 0.9, z: gz + 0.5, on: kind > 0.42, red: false, top: gy + 1 });
      } } else run = 0;
    }
  }
  const lampsOn = lamps.filter(l => l.on);
  // piros vészjelző lámpák a falakon (minden szint teteje közelében, egymástól távol)
  const alarms = [];
  {
    const cand = [];
    for (const ly of [floorGY + 2, floorGY + 7]) for (let gz = 1; gz < Z - 1; gz++) for (let gx = 1; gx < X - 1; gx++) {
      if (at(gx, ly, gz) !== 0 || at(gx, ly - 1, gz) !== 0) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (at(gx + dx, ly, gz + dz) === 1 && at(gx - dx, ly, gz - dz) === 0) { cand.push({ x: gx + 0.5 + dx * 0.46, y: ly + 0.5, z: gz + 0.5 + dz * 0.46, n: [-dx, 0, -dz] }); break; }
    }
    const rr = rng(4242); cand.sort(() => rr() - 0.5);
    for (const c of cand) { if (alarms.length >= 18) break; if (alarms.every(a => (a.x - c.x) ** 2 + (a.z - c.z) ** 2 + (a.y - c.y) ** 2 > 14 * 14)) alarms.push(c); }
  }
  // fény egy pontban (rács koordinátákban), takarással
  const LR = 7.5;
  function lightAt(px, py, pz, out) {
    let r = 0.1, g = 0.105, b = 0.115; // alap szórt fény: sötét (komor), csak a lámpák körül világos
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
      const f = Math.max(0, 1 - d / LR); const k = Math.pow(f, 1.9) * 1.25;
      r += k * 1.0; g += k * 0.96; b += k * 0.88;
    }
    for (const A of alarms) { const d2 = (A.x - px) ** 2 + (A.y - py) ** 2 + (A.z - pz) ** 2; if (d2 < 16) { const k = (1 - Math.sqrt(d2) / 4) ** 2 * 0.55; r += k; g += k * 0.08; b += k * 0.06; } }
    out[0] = Math.min(1.12, r); out[1] = Math.min(1.12, g); out[2] = Math.min(1.12, b);
    return out;
  }

  // ---- felületek (látható lapok, összevonva max 3x3 blokkos darabokba) ----
  // csoportok: 0 fal, 1 padló, 2 mennyezet, 3 fa, 4 sárga-fekete, 5 üveg, 6 zöld üveg, 7 kék üveg
  const buf = Array.from({ length: 9 }, () => ({ p: [], uv: [], c: [], idx: [] }));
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
      const sc = gi === 1 ? 2.4 : 1.6; B.uv.push(u * S / sc, v * S / sc);
      lightAt(q[0] + n[0] * 0.3, q[1] + n[1] * 0.3 + (n[1] === 0 ? 0 : 0), q[2] + n[2] * 0.3, L3);
      // padló felé sötétedő falak (kosz)
      let k = 1;
      if (gi === 0) {
        // a fal alja koszos/sötét (a helyi padlótól mérve), a teteje is kicsit sötétebb
        const fx = Math.floor(q[0] + n[0] * 0.5 - (n[0] ? 0 : 0.01)), fz = Math.floor(q[2] + n[2] * 0.5 - (n[2] ? 0 : 0.01));
        let hb = 0; for (let yy = Math.floor(q[1] - 0.01); yy >= 0 && hb < 6 && !OPAQUE(at(fx, yy, fz)); yy--) hb++;
        k = 0.5 + 0.5 * Math.min(1, Math.max(0, (hb - 0.2) / 2.2));
      }
      // lágy sarok árnyék (a lap előtti 4 szomszéd blokkból)
      if (Number.isInteger(q[0]) && Number.isInteger(q[1]) && Number.isInteger(q[2])) {
        const ax = n[0] ? 0 : n[1] ? 1 : 2, t1 = ax === 0 ? 1 : 0, t2 = ax === 2 ? 1 : 2; let cnt = 0;
        for (const s1 of [-0.5, 0.5]) for (const s2 of [-0.5, 0.5]) { const pp = [q[0] + n[0] * 0.5, q[1] + n[1] * 0.5, q[2] + n[2] * 0.5]; pp[t1] += s1; pp[t2] += s2; if (OPAQUE(at(Math.floor(pp[0]), Math.floor(pp[1]), Math.floor(pp[2])))) cnt++; }
        k *= 1 - 0.26 * Math.min(cnt, 3);
      }
      k *= mul; B.c.push(L3[0] * k, L3[1] * k, L3[2] * k);
    }
    B.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  // kerek oszlopok: magányos 1x1-es kő oszlopok (legalább 3 magas) hengerként jelennek meg
  const round = new Uint8Array(X * Y * Z), roundRuns = [];
  {
    const lone = (x, y, z) => at(x, y, z) === 1 && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => !FULL(at(x + dx, y, z + dz)));
    for (let gz = 0; gz < Z; gz++) for (let gx = 0; gx < X; gx++) {
      let y = 0;
      while (y < Y) {
        if (!lone(gx, y, gz)) { y++; continue; }
        let y1 = y; while (y1 < Y && lone(gx, y1, gz)) y1++;
        if (y1 - y >= 3) { for (let k = y; k < y1; k++) round[gx + X * (gz + Z * k)] = 1; roundRuns.push([gx, y, gz, y1]); }
        y = y1;
      }
    }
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
        if (ny === 0 && round[p[0] + X * (p[2] + Z * p[1])]) continue;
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

  // ---- szegélyek (Gilla-szerű): sötét lábazat, mennyezeti szegély, csövek, lekerekített sarkok, sárga-fekete küszöbök ----
  const hash2 = (a, b, c) => { const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return v - Math.floor(v); };
  function quadFacing(gi, cs, n) {
    const e1 = [cs[1][0] - cs[0][0], cs[1][1] - cs[0][1], cs[1][2] - cs[0][2]], e2 = [cs[3][0] - cs[0][0], cs[3][1] - cs[0][1], cs[3][2] - cs[0][2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0) cs = [cs[0], cs[3], cs[2], cs[1]];
    emitQuad(gi, cs, n);
  }
  const pipeRuns = [];
  {
    const TB = 0.27, TC = 0.17, OUT = 0.06;
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const alongX = nx === 0, N = alongX ? X : Z, rows = alongX ? Z : X;
      for (let gy = 1; gy < Y - 1; gy++) for (let row = 0; row < rows; row++) for (const kind of [0, 1]) {
        let run = -1;
        for (let t = 0; t <= N; t++) {
          let ok = false;
          if (t < N) {
            const x = alongX ? t : row, z = alongX ? row : t, fx = x + nx, fz = z + nz;
            ok = OPAQUE(at(x, gy, z)) && !round[x + X * (z + Z * gy)] && !FULL(at(fx, gy, fz)) && (kind === 0 ? OPAQUE(at(fx, gy - 1, fz)) : OPAQUE(at(fx, gy + 1, fz)));
          }
          if (ok && run < 0) run = t;
          if (!ok && run >= 0) {
            const plane = (alongX ? row : row) + ((alongX ? nz : nx) > 0 ? 1 : 0), fp = plane + (alongX ? nz : nx) * OUT;
            const y0 = kind === 0 ? gy : gy + 1 - TC, y1 = kind === 0 ? gy + TB : gy + 1;
            const P = (a, y, p) => alongX ? [a, y, p] : [p, y, a];
            const n = [nx, 0, nz];
            quadFacing(8, [P(run, y0, fp), P(t, y0, fp), P(t, y1, fp), P(run, y1, fp)], n);
            if (kind === 0) quadFacing(8, [P(run, y1, plane), P(t, y1, plane), P(t, y1, fp), P(run, y1, fp)], [0, 1, 0]);
            else quadFacing(8, [P(run, y0, plane), P(t, y0, plane), P(t, y0, fp), P(run, y0, fp)], [0, -1, 0]);
            if (kind === 1 && t - run >= 5 && hash2(row, gy, nx * 3 + nz) < 0.4) pipeRuns.push({ alongX, a0: run, a1: t, p: plane + (alongX ? nz : nx) * 0.24, y: gy + 1 - 0.36, n });
            run = -1;
          }
        }
      }
    }
    // sárga-fekete küszöb a vékony falak ajtónyílásaiban (+ sáv az ajtó feletti falon)
    for (let gy = 1; gy < Y - 3; gy++) for (let gz = 1; gz < Z - 1; gz++) for (let gx = 1; gx < X - 1; gx++) {
      if (FULL(at(gx, gy, gz)) || !OPAQUE(at(gx, gy - 1, gz)) || FULL(at(gx, gy + 1, gz))) continue;
      const L = OPAQUE(at(gx, gy + 2, gz)) ? gy + 2 : (!FULL(at(gx, gy + 2, gz)) && OPAQUE(at(gx, gy + 3, gz))) ? gy + 3 : -1;
      if (L < 0) continue;
      for (const alongX of [true, false]) {
        const f1 = alongX ? at(gx, L, gz - 1) : at(gx - 1, L, gz), f2 = alongX ? at(gx, L, gz + 1) : at(gx + 1, L, gz);
        const s1 = alongX ? at(gx, gy, gz - 1) : at(gx - 1, gy, gz), s2 = alongX ? at(gx, gy, gz + 1) : at(gx + 1, gy, gz);
        if (OPAQUE(f1) || OPAQUE(f2) || FULL(s1) || FULL(s2)) continue;
        const P = (a, y, p) => alongX ? [a, y, p] : [p, y, a];
        const a0 = alongX ? gx : gz, p0 = alongX ? gz : gx, yy = gy + 0.008;
        quadFacing(4, [P(a0, yy, p0 + 0.28), P(a0 + 1, yy, p0 + 0.28), P(a0 + 1, yy, p0 + 0.72), P(a0, yy, p0 + 0.72)], [0, 1, 0]);
        for (const sd of [0, 1]) {
          const pp = p0 + sd + (sd ? 0.012 : -0.012), n = alongX ? [0, 0, sd ? 1 : -1] : [sd ? 1 : -1, 0, 0];
          quadFacing(4, [P(a0, L, pp), P(a0 + 1, L, pp), P(a0 + 1, L + 0.32, pp), P(a0, L + 0.32, pp)], n);
        }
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
  // ---- feljárók (rámpák) a teraszokra: ferde lap + apró lépcsőfok ütközők ----
  for (const rp of ramps) {
    const [[ax, az], [bx, bz]] = rp.top, [dx, dz] = rp.d, alongZ = dz !== 0, sg = alongZ ? dz : dx;
    const RL = rp.len || 9, yT = rp.yTop || 6, yB = rp.yBot || 1;
    const e = alongZ ? (dz > 0 ? az + 1 : az) : (dx > 0 ? ax + 1 : ax);            // a terasz széle
    const p0 = (alongZ ? Math.min(ax, bx) : Math.min(az, bz)) + 0.04, p1 = (alongZ ? Math.max(ax, bx) : Math.max(az, bz)) + 1 - 0.04;
    const Pt = (s, y, p) => alongZ ? [p, y, e + sg * s] : [e + sg * s, y, p];
    const slope = (yT - yB) / RL, nTop = alongZ ? [0, 1, sg * slope] : [sg * slope, 1, 0];
    quadFacing(3, [Pt(0, yT, p0), Pt(0, yT, p1), Pt(RL, yB, p1), Pt(RL, yB, p0)], nTop);
    for (const [p, sd] of [[p0, -1], [p1, 1]]) {
      const n = alongZ ? [sd, 0, 0] : [0, 0, sd];
      quadFacing(4, [Pt(0, yT, p), Pt(0, yT - 0.18, p), Pt(RL, yB - 0.18 + 0.001, p), Pt(RL, yB, p)], n);      // sárga-fekete szegély
      quadFacing(0, [Pt(0, yT - 0.18, p), Pt(0, yB, p), Pt(RL, yB, p), Pt(RL, yB - 0.18 + 0.002, p)], n);
    }
    const N = 30;
    for (let i = 0; i < N; i++) {
      const s0 = i * RL / N, s1 = (i + 1) * RL / N, yy = yT - slope * (s0 + s1) / 2;
      const a = Pt(s0, yB - 0.2, p0), b = Pt(s1, yy, p1);
      const bx = box3(Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2]), Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2]));
      bx.step = true; colliders.push(bx);          // lépcsőfok: a test fellép rá (nem fal)
    }
  }
  const signs = [], grates = [], puddleCells = [];
  for (let gy = 0; gy < Y; gy++) for (let gz = 0; gz < Z; gz++) for (let gx = 0; gx < X; gx++) {
    if (at(gx, gy, gz) === 3 && OPAQUE(at(gx, gy - 1, gz))) puddleCells.push([gx, gy, gz]);
    const c = at(gx, gy, gz);
    if (c === 6) pushBox(3, gx, gy, gz, gx + 1, gy + 0.5, gz + 1, false);
    else if (c === 7) pushBox(3, gx, gy + 0.5, gz, gx + 1, gy + 1, gz + 1, false);
    else if (c >= 16 && c < 32) {
      const m = c - 16, N = m & 1, E = m & 2, Sd = m & 4, Wd = m & 8;
      const cxp = gx + 0.5, czp = gz + 0.5;
      // rács lap(ok) a kapcsolat irányában, rajta kábelek (lent rajzoljuk)
      if (E || Wd) grates.push({ ax: 'x', a0: Wd ? gx : cxp, a1: E ? gx + 1 : cxp, k: czp, gy });
      if (N || Sd) grates.push({ ax: 'z', a0: N ? gz : czp, a1: Sd ? gz + 1 : czp, k: cxp, gy });
      if (!(E || Wd || N || Sd)) pushBox(0, cxp - 0.05, gy, czp - 0.05, cxp + 0.05, gy + 1, czp + 0.05, false);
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
  const used = new Set(), boardSpots = [];
  for (const s of signs) {
    const key = s.gx + ',' + s.gy + ',' + s.gz; if (used.has(key)) continue;
    const cl = []; const st = [s]; used.add(key);
    while (st.length) { const q = st.pop(); cl.push(q); for (const o of signs) { const k2 = o.gx + ',' + o.gy + ',' + o.gz; if (used.has(k2) || o.f !== q.f) continue; if (Math.abs(o.gx - q.gx) + Math.abs(o.gy - q.gy) + Math.abs(o.gz - q.gz) === 1) { used.add(k2); st.push(o); } } }
    const n = FV[s.f];
    let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (const q of cl) { mn = [Math.min(mn[0], q.gx), Math.min(mn[1], q.gy), Math.min(mn[2], q.gz)]; mx = [Math.max(mx[0], q.gx + 1), Math.max(mx[1], q.gy + 1), Math.max(mx[2], q.gz + 1)]; }
    // a táblák helyén beszögelt deszkák (a fal felőli szélen)
    const c = [(mn[0] + mx[0]) / 2 - n[0] * 0.45, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2 - n[2] * 0.45];
    const wB = n[0] ? mx[2] - mn[2] : mx[0] - mn[0], hB = mx[1] - mn[1];
    boardSpots.push({ c, w: wB * 1.05, h: hB * 0.95, n });
  }
  if (data.boards) for (const b of data.boards) boardSpots.push({ c: [b.c[0] + b.n[0] * 0.03, b.c[1], b.c[2] + b.n[2] * 0.03], w: b.w, h: b.h, n: b.n });

  // ---- extra hálók (egyben összevonva, a fényt objektumonként "sütjük" bele) ----
  const toG = p => [(p.x - origin.x) / S, (p.y - origin.y) / S + floorGY, (p.z - origin.z) / S];
  const xg = { wood: [], cable: [], grate: [], pillar: [], metal: [] };
  const extraPapers = [];
  const CABLE_COLS_F = [[0.10, 0.10, 0.10], [0.42, 0.07, 0.07], [0.08, 0.17, 0.38], [0.30, 0.28, 0.08], [0.12, 0.3, 0.1]];
  function bake(geo, list, tint = [1, 1, 1], at3 = null) {
    geo = geo.index ? geo.toNonIndexed() : geo;
    geo.computeBoundingBox(); const ctr = geo.boundingBox.getCenter(new THREE.Vector3());
    const gp = at3 || toG(ctr); lightAt(gp[0], gp[1], gp[2], L3);
    const n = geo.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = L3[0] * tint[0]; col[i * 3 + 1] = L3[1] * tint[1]; col[i * 3 + 2] = L3[2] * tint[2]; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (!geo.attributes.normal) geo.computeVertexNormals();
    list.push(geo);
  }
  const _q = new THREE.Quaternion(), _m4 = new THREE.Matrix4(), _up = new THREE.Vector3(0, 1, 0);
  // deszkák: 3-6 vízszintes, kicsit ferde léc, szögekkel
  for (const b of boardSpots) {
    const nV = new THREE.Vector3(b.n[0], 0, b.n[2]), base = W(b.c[0], b.c[1], b.c[2], new THREE.Vector3());
    const yaw = Math.atan2(nV.x, nV.z);
    const cnt = Math.max(2, Math.min(14, Math.round(b.h * S / 0.15)));
    for (let i = 0; i < cnt; i++) {
      const g = new THREE.BoxGeometry(b.w * S * (1.05 + R() * 0.12), 0.15 + R() * 0.05, 0.035);
      const y = (i + 0.5) / cnt - 0.5;
      _m4.compose(new THREE.Vector3(), _q.setFromEuler(new THREE.Euler(0, yaw, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (R() - 0.5) * 0.22)), new THREE.Vector3(1, 1, 1));
      g.applyMatrix4(_m4);
      g.translate(base.x + nV.x * (0.02 + i % 2 * 0.012), base.y + y * b.h * S, base.z + nV.z * (0.02 + i % 2 * 0.012));
      bake(g, xg.wood, [0.95 + R() * 0.1, 0.92, 0.88]);
    }
    // két függőleges léc a végeken
    for (const sx of [-0.38, 0.38]) {
      const g = new THREE.BoxGeometry(0.11, b.h * S * 1.02, 0.03);
      g.rotateY(yaw); const off = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(sx * b.w * S);
      g.translate(base.x + off.x + nV.x * 0.055, base.y, base.z + off.z + nV.z * 0.055); bake(g, xg.wood, [0.8, 0.78, 0.74]);
    }
  }
  // iratszekrények a falak mellett, kihúzott fiókokkal (ütközővel)
  const cabinetCells = new Set();
  {
    const rampBox = ramps.map(rp => { const xs = rp.top.map(t => t[0]), zs = rp.top.map(t => t[1]); const L = rp.len || 9;
      const x0 = Math.min(...xs) + Math.min(0, rp.d[0] * (L + 1)), x1 = Math.max(...xs) + Math.max(0, rp.d[0] * (L + 1)), z0 = Math.min(...zs) + Math.min(0, rp.d[1] * (L + 1)), z1 = Math.max(...zs) + Math.max(0, rp.d[1] * (L + 1));
      return [x0 - 1, z0 - 1, x1 + 1, z1 + 1]; });
    const free = (x, z, y0 = floorGY, y1 = floorGY + 3) => { for (let y = y0; y < y1; y++) if (at(x, y, z) !== 0) return false; return OPAQUE(at(x, y0 - 1, z)); };
    const cands = [];
    for (let gz = 2; gz < Z - 2; gz++) for (let gx = 2; gx < X - 2; gx++) {
      if (!free(gx, gz)) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!OPAQUE(at(gx + dx, floorGY, gz + dz)) || !OPAQUE(at(gx + dx, floorGY + 2, gz + dz))) continue;
        const px = -dz, pz = dx;   // a fal mentén
        if (!(OPAQUE(at(gx + dx + px, floorGY, gz + dz + pz)) && OPAQUE(at(gx + dx - px, floorGY, gz + dz - pz)))) continue;   // ne ajtónyílásban
        if (!(free(gx - dx, gz - dz) && free(gx - 2 * dx, gz - 2 * dz) && free(gx - 3 * dx, gz - 3 * dz) && free(gx + px, gz + pz) && free(gx - px, gz - pz))) continue;
        if (rampBox.some(b => gx >= b[0] && gx <= b[2] && gz >= b[1] && gz <= b[3])) continue;
        cands.push([gx, gz, dx, dz]);
      }
    }
    cands.sort(() => R() - 0.5);
    const picked = [];
    for (const c of cands) { if (picked.length >= 14) break; if (picked.every(p => Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1]) > 9)) picked.push(c); }
    for (const [gx, gz, dx, dz] of picked) {
      cabinetCells.add(gx + ',' + gz);
      const yaw = Math.atan2(-dx, -dz);                              // a fiókok a terem felé
      const back = W(gx + 0.5 + dx * 0.5, floorGY, gz + 0.5 + dz * 0.5, new THREE.Vector3());
      const fw = new THREE.Vector3(-dx, 0, -dz), side = new THREE.Vector3(-dz, 0, dx);
      const Wc = 0.5, Dc = 0.46, Hc = 1.05 + R() * 0.25, nDr = 3 + (Hc > 1.2 ? 1 : 0);
      const ctr = back.clone().addScaledVector(fw, Dc / 2 + 0.01); ctr.y += Hc / 2;
      const tint = R() < 0.5 ? [0.42, 0.47, 0.42] : [0.5, 0.5, 0.48];
      const body = new THREE.BoxGeometry(Wc, Hc, Dc); body.rotateY(yaw); body.translate(ctr.x, ctr.y, ctr.z);
      bake(body, xg.metal, tint, toG(ctr.clone().addScaledVector(fw, 0.6)));
      const bb = new THREE.Box3().setFromCenterAndSize(ctr, new THREE.Vector3(Math.abs(dx) ? Dc : Wc, Hc, Math.abs(dx) ? Wc : Dc)); colliders.push(bb);
      for (let k = 0; k < nDr; k++) {
        const dh = (Hc - 0.06) / nDr, y = back.y + 0.03 + dh * (k + 0.5), open = R() < 0.45 ? 0.18 + R() * 0.2 : 0;
        const c = back.clone().addScaledVector(fw, Dc + 0.012 + open - (open ? Dc * 0.5 : 0)); c.y = y;
        if (open) {
          // kihúzott fiók: alja, két oldala, eleje (belül sötét), benne papírok
          const dd = Dc * 0.95, bw = Wc * 0.88;
          const mk = (sx, sy, sz, off, col) => { const g = new THREE.BoxGeometry(sx, sy, sz); g.rotateY(yaw); const p = c.clone().add(off); g.translate(p.x, p.y, p.z); bake(g, xg.metal, col, toG(ctr.clone().addScaledVector(fw, 0.6))); };
          const cc = back.clone().addScaledVector(fw, Dc + open - dd / 2); cc.y = y; c.copy(cc);
          mk(bw, 0.02, dd, new THREE.Vector3(0, -dh * 0.4, 0), [0.15, 0.15, 0.14]);
          mk(0.02, dh * 0.75, dd, side.clone().multiplyScalar(bw / 2).add(new THREE.Vector3(0, -dh * 0.05, 0)), tint);
          mk(0.02, dh * 0.75, dd, side.clone().multiplyScalar(-bw / 2).add(new THREE.Vector3(0, -dh * 0.05, 0)), tint);
          mk(Wc * 0.96, dh * 0.86, 0.025, fw.clone().multiplyScalar(dd / 2), tint.map(v => v * 1.1));
          mk(bw * 0.9, dh * 0.5, dd * 0.8, new THREE.Vector3(0, -dh * 0.1, 0), [0.85, 0.83, 0.75]);      // papírköteg
          const hb = new THREE.Box3().setFromCenterAndSize(c, new THREE.Vector3(Math.abs(dx) ? dd : bw, dh * 0.8, Math.abs(dx) ? bw : dd)); colliders.push(hb);
          const hp = c.clone().addScaledVector(fw, dd / 2 + 0.02); const hg = new THREE.BoxGeometry(0.14, 0.025, 0.025); hg.rotateY(yaw); hg.translate(hp.x, hp.y, hp.z); bake(hg, xg.metal, [0.2, 0.2, 0.2], toG(ctr.clone().addScaledVector(fw, 0.6)));
        } else {
          const g = new THREE.BoxGeometry(Wc * 0.92, dh * 0.86, 0.02); g.rotateY(yaw); g.translate(c.x, c.y, c.z); bake(g, xg.metal, tint.map(v => v * 1.12), toG(ctr.clone().addScaledVector(fw, 0.6)));
          const hp = c.clone().addScaledVector(fw, 0.02); const hg = new THREE.BoxGeometry(0.14, 0.025, 0.025); hg.rotateY(yaw); hg.translate(hp.x, hp.y, hp.z); bake(hg, xg.metal, [0.2, 0.2, 0.2], toG(ctr.clone().addScaledVector(fw, 0.6)));
        }
      }
      // pár papír a szekrény előtt
      for (let k = 0; k < 4; k++) puddleCells.length >= 0 && extraPapers.push([gx + 0.5 - dx * (1 + R() * 1.5) + (R() - 0.5) * 1.5, gz + 0.5 - dz * (1 + R() * 1.5) + (R() - 0.5) * 1.5]);
    }
  }
  // kábeldarabok a padlón (szakadt, kanyargó vezetékek)
  {
    let nc = 0;
    for (let tries = 0; tries < 600 && nc < 40; tries++) {
      const gx = 2 + R() * (X - 4), gz = 2 + R() * (Z - 4), lv = R() < 0.8 ? floorGY : 6;
      if (FULL(at(Math.floor(gx), lv, Math.floor(gz))) || !OPAQUE(at(Math.floor(gx), lv - 1, Math.floor(gz)))) continue;
      const rad = 0.011 + R() * 0.009, pts = []; let x = gx, z = gz, a = R() * 6.28;
      const len = 1.4 + R() * 3.2;
      for (let s = 0; s < len; s += 0.25) {
        if (FULL(at(Math.floor(x), lv, Math.floor(z))) || !OPAQUE(at(Math.floor(x), lv - 1, Math.floor(z)))) break;
        pts.push(W(x, lv, z, new THREE.Vector3()).add(new THREE.Vector3(0, rad + 0.004, 0)));
        a += (R() - 0.5) * 1.1; x += Math.cos(a) * 0.25 / S * S; z += Math.sin(a) * 0.25 / S * S;
      }
      if (pts.length < 4) continue;
      bake(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 3, rad, 5, false), xg.cable, CABLE_COLS_F[(R() * CABLE_COLS_F.length) | 0], [gx, lv + 0.3, gz]);
      nc++;
    }
  }
  // kerek oszlopok
  for (const [gx, y0, gz, y1] of roundRuns) {
    const h = (y1 - y0) * S, g = new THREE.CylinderGeometry(0.46 * S, 0.46 * S, h, 16, 1, true);
    const p = W(gx + 0.5, (y0 + y1) / 2, gz + 0.5, new THREE.Vector3()); g.translate(p.x, p.y, p.z);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.2, uv.getY(i) * h / 1.6);
    bake(g, xg.pillar, [0.74, 0.74, 0.74], [gx + 1.3, (y0 + y1) / 2, gz + 0.5]);
  }
  // csövek a mennyezet alatt a falak mentén (konzolokkal)
  for (const pr of pipeRuns) {
    for (let a = pr.a0; a < pr.a1; a += 3) {
      const b = Math.min(pr.a1, a + 3), len = (b - a) * S;
      const g = new THREE.CylinderGeometry(0.055, 0.055, len + 0.002, 8, 1, true);
      if (pr.alongX) g.rotateZ(Math.PI / 2); else g.rotateX(Math.PI / 2);
      const c = pr.alongX ? W((a + b) / 2, pr.y, pr.p, new THREE.Vector3()) : W(pr.p, pr.y, (a + b) / 2, new THREE.Vector3());
      g.translate(c.x, c.y, c.z);
      const lp = pr.alongX ? [(a + b) / 2, pr.y, pr.p + pr.n[2] * 0.5] : [pr.p + pr.n[0] * 0.5, pr.y, (a + b) / 2];
      bake(g, xg.metal, [0.34, 0.35, 0.33], lp);
      // konzol a falhoz
      const bw = 0.24 * S, bg = new THREE.BoxGeometry(pr.alongX ? 0.03 : bw, 0.03, pr.alongX ? bw : 0.03);
      const bc = pr.alongX ? W(a + 0.5, pr.y + 0.09, pr.p - pr.n[2] * 0.12, new THREE.Vector3()) : W(pr.p - pr.n[0] * 0.12, pr.y + 0.09, a + 0.5, new THREE.Vector3());
      bg.translate(bc.x, bc.y, bc.z); bake(bg, xg.metal, [0.16, 0.16, 0.15], lp);
    }
  }
  // lekerekített (gömbölyített) külső sarkok: a fal függőleges élein vékony henger
  {
    const done = new Set();
    for (let gz = 0; gz < Z; gz++) for (let gx = 0; gx < X; gx++) for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const key = gx + ',' + gz + ',' + dx + ',' + dz;
      let y = 0;
      const edge = yy => OPAQUE(at(gx, yy, gz)) && !round[gx + X * (gz + Z * yy)] && !FULL(at(gx + dx, yy, gz)) && !FULL(at(gx, yy, gz + dz)) && !FULL(at(gx + dx, yy, gz + dz));
      while (y < Y) {
        if (!edge(y)) { y++; continue; }
        let y1 = y; while (y1 < Y && edge(y1)) y1++;
        const ex = gx + (dx > 0 ? 1 : 0), ez = gz + (dz > 0 ? 1 : 0), h = (y1 - y) * S;
        const g = new THREE.CylinderGeometry(0.075, 0.075, h, 8, 1, true);
        const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.3, uv.getY(i) * h / 1.6);
        const p = W(ex, (y + y1) / 2, ez, new THREE.Vector3()); g.translate(p.x, p.y, p.z);
        bake(g, xg.pillar, [0.68, 0.68, 0.68], [ex + dx * 0.4, (y + y1) / 2, ez + dz * 0.4]);
        y = y1;
      }
    }
  }  // rácsok + rájuk tekert kábelek
  const CABLE_COLS = [[0.10, 0.10, 0.10], [0.16, 0.16, 0.17], [0.42, 0.07, 0.07], [0.08, 0.17, 0.38], [0.30, 0.28, 0.08]];
  const hash = (a, b, c) => { const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return v - Math.floor(v); };
  for (const gr of grates) {
    const len = gr.a1 - gr.a0; if (len <= 0.01) continue;
    const g = new THREE.PlaneGeometry(len * S, S);
    if (gr.ax === 'z') g.rotateY(Math.PI / 2);
    const mid = (gr.a0 + gr.a1) / 2, p = gr.ax === 'x' ? W(mid, gr.gy + 0.5, gr.k, new THREE.Vector3()) : W(gr.k, gr.gy + 0.5, mid, new THREE.Vector3());
    g.translate(p.x, p.y, p.z);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len);
    bake(g, xg.grate);
    // kábelek: a sor mentén folytatódnak (ugyanaz a magasság és hullám a szomszéd blokkban is)
    for (let c = 0; c < 3; c++) {
      if (hash(gr.k, gr.gy, c) > 0.6) continue;
      const hgt = gr.gy + 0.15 + hash(gr.k, c, gr.gy * 3.1) * 0.7, ph = hash(c, gr.k, 7) * 6.28;
      const pts = [];
      for (let t = 0; t <= 1.0001; t += 0.125) {
        const a = gr.a0 + len * t, w = Math.sin(a * 9.4 + ph) * 0.07, dy = Math.sin(a * 3.1 + ph) * 0.05;
        pts.push(gr.ax === 'x' ? W(a, hgt + dy, gr.k + w, new THREE.Vector3()) : W(gr.k + w, hgt + dy, a, new THREE.Vector3()));
      }
      const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.016 + c * 0.004, 5, false);
      bake(tg, xg.cable, CABLE_COLS[(c + (gr.k | 0)) % CABLE_COLS.length]);
    }
  }
  // kábelek a mennyezeten: lámpák között belógó vezetékek
  for (let i = 0; i < lamps.length; i++) for (let j = i + 1; j < lamps.length; j++) {
    const A = lamps[i], B2 = lamps[j]; if (A.top !== B2.top) continue;
    const d = Math.hypot(A.x - B2.x, A.z - B2.z); if (d < 4 || d > 7.5 || R() > 0.55) continue;
    let clear = true; for (let t = 0.1; t < 1; t += 0.1) if (at(Math.floor(A.x + (B2.x - A.x) * t), A.top - 1, Math.floor(A.z + (B2.z - A.z) * t)) !== 0) { clear = false; break; }
    if (!clear) continue;
    for (let c = 0; c < 1 + (R() < 0.4 ? 1 : 0); c++) {
      const o = (c - 0.5) * 0.25, sag = 0.5 + R() * 0.9;
      const a = W(A.x + o, A.top - 0.02, A.z + 0.3, new THREE.Vector3()), b = W(B2.x + o, B2.top - 0.02, B2.z + 0.3, new THREE.Vector3());
      const m = a.clone().lerp(b, 0.5); m.y -= sag * S;
      const pts = [a, a.clone().lerp(m, 0.5).setY(a.y - sag * S * 0.65), m, b.clone().lerp(m, 0.5).setY(b.y - sag * S * 0.65), b];
      bake(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.018, 5, false), xg.cable, CABLE_COLS[(i + j + c) % 2]);
    }
  }
  // kiömlött zöld folyadék (tócsák) a "zöld üveg" helyén
  {
    const seen = new Set();
    for (const p of puddleCells) {
      const key = p.join(','); if (seen.has(key)) continue;
      const cl = [], st = [p]; seen.add(key);
      while (st.length) { const q = st.pop(); cl.push(q); for (const o of puddleCells) { const k2 = o.join(','); if (!seen.has(k2) && o[1] === q[1] && Math.abs(o[0] - q[0]) + Math.abs(o[2] - q[2]) === 1) { seen.add(k2); st.push(o); } } }
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of cl) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0] + 1); z0 = Math.min(z0, q[2]); z1 = Math.max(z1, q[2] + 1); }
      x0 -= 0.7; x1 += 0.7; z0 -= 0.7; z1 += 0.7;
      const tex = puddleTex(cl, x0, z0, x1 - x0, z1 - z0, 300 + cl.length);
      lightAt((x0 + x1) / 2, cl[0][1] + 0.5, (z0 + z1) / 2, L3);
      const mat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(Math.min(1, L3[0] * 1.15), Math.min(1, L3[1] * 1.15), Math.min(1, L3[2] * 1.15)), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
      const m = new THREE.Mesh(new THREE.PlaneGeometry((x1 - x0) * S, (z1 - z0) * S), mat);
      m.rotation.x = -Math.PI / 2; W((x0 + x1) / 2, cl[0][1] + 0.01, (z0 + z1) / 2, m.position); m.renderOrder = 1; group.add(m);
    }
  }
  // vérrel a falra írt feliratok
  if (data.texts) for (const t of data.texts) {
    const tex = bloodWriting(t.t, 700 + t.c[0]);
    lightAt(t.c[0] + t.n[0] * 0.6, t.c[1], t.c[2] + t.n[2] * 0.6, L3);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(t.w * S, t.w * S * 0.5), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(Math.max(0.55, L3[0]), Math.max(0.5, L3[1]), Math.max(0.5, L3[2])), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    W(t.c[0] + t.n[0] * 0.22, t.c[1], t.c[2] + t.n[2] * 0.22, m.position); m.lookAt(m.position.clone().add(new THREE.Vector3(t.n[0], 0, t.n[2]))); m.rotateZ((R() - 0.5) * 0.08);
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
  const rep1 = t => { t.repeat.set(1, 1); return t; };
  const tex = { wall: rep1(wallTexture(501)), floor: rep1(floorTexture(502)), ceil: rep1(ceilingTexture(503)), wood: woodTex(504), haz: hazardTex() };
  const mats = [
    new THREE.MeshBasicMaterial({ map: tex.wall, vertexColors: true }),
    new THREE.MeshBasicMaterial({ map: tex.floor, vertexColors: true }),
    new THREE.MeshBasicMaterial({ map: tex.ceil, vertexColors: true }),
    new THREE.MeshBasicMaterial({ map: tex.wood, vertexColors: true }),
    new THREE.MeshBasicMaterial({ map: tex.haz, vertexColors: true }),
    new THREE.MeshBasicMaterial({ color: 0xbfe6ef, vertexColors: true, transparent: true, opacity: 0.22, depthWrite: false }),
    new THREE.MeshBasicMaterial({ color: 0x5cff5c, vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false }),
    new THREE.MeshBasicMaterial({ color: 0x4060ff, vertexColors: true, transparent: true, opacity: 0.45, depthWrite: false }),
    new THREE.MeshBasicMaterial({ color: 0x34352f, vertexColors: true }),   // 8: lábazat / szegély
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
    const m = new THREE.Mesh(g, mats[gi]); m.renderOrder = gi >= 5 && gi <= 7 ? 2 : 0; group.add(m);
  });
  // extra hálók összevonva (kevés rajzolás)
  const xMats = {
    wood: new THREE.MeshBasicMaterial({ map: plankTex(611), vertexColors: true }),
    cable: new THREE.MeshBasicMaterial({ vertexColors: true }),
    grate: new THREE.MeshBasicMaterial({ map: grateTex(), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide }),
    pillar: mats[0],
    metal: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
  for (const k in xg) {
    if (!xg[k].length) continue;
    for (const g of xg[k]) for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(a)) g.deleteAttribute(a);
    const mg = mergeGeometries(xg[k], false); if (!mg) continue;
    mg.computeBoundingSphere(); group.add(new THREE.Mesh(mg, xMats[k]));
  }

  // ---- lámpatestek ----
  const lampOn = new THREE.MeshBasicMaterial({ color: 0xfff6dc }), lampRed = new THREE.MeshBasicMaterial({ color: 0xff3020 }), lampOff = new THREE.MeshBasicMaterial({ color: 0x2a2b28 });
  const lampFrame = new THREE.MeshBasicMaterial({ color: 0x1a1b19 });
  const lampGlowMat = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xfff0c8, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const flicker = [], glowGeos = [];
  for (const L of lamps) {
    const p = W(L.x, L.top, L.z, new THREE.Vector3());
    // négyzet alakú mennyezeti lámpa fekete kerettel (mint Gillában)
    const fr = new THREE.Mesh(new THREE.BoxGeometry(0.95 * S, 0.04, 0.95 * S), lampFrame); fr.position.copy(p); fr.position.y -= 0.02; group.add(fr);
    const flk = L.on && R() < 0.1;
    const pan = new THREE.Mesh(new THREE.BoxGeometry(0.8 * S, 0.02, 0.8 * S), L.on ? (flk ? lampOn.clone() : lampOn) : lampOff); pan.position.copy(p); pan.position.y -= 0.045; group.add(pan);
    if (flk) flicker.push(pan);
    // ragyogás a világító lámpa körül (sötétben jól látszik)
    if (L.on) { const gg = new THREE.PlaneGeometry(1.5, 1.5); gg.rotateX(Math.PI / 2); gg.translate(p.x, p.y - 0.06, p.z); glowGeos.push(gg); }
    // kiégett lámpa: egy része leszakadt, a vezetékén lóg
    if (!L.on && R() < 0.6) {
      const drop = 0.25 + R() * 0.35, tilt = (R() < 0.5 ? -1 : 1) * (0.35 + R() * 0.5);
      for (const o of [fr, pan]) { o.position.y -= drop; o.rotation.z = tilt; o.position.x += Math.sin(tilt) * 0.12; }
      const a = p.clone(), b = fr.position.clone(); b.x -= Math.cos(tilt) * 0.25 * S; b.y += Math.sin(-tilt) * 0.25 * S;
      const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, a.clone().lerp(b, 0.5).add(new THREE.Vector3(0.03, -0.04, 0)), b]), 6, 0.012, 4, false);
      group.add(new THREE.Mesh(tg, lampFrame));
    }
  }
  if (glowGeos.length) { const gm = new THREE.Mesh(mergeGeometries(glowGeos, false), lampGlowMat); gm.renderOrder = 3; group.add(gm); }
  // piros vészjelző lámpák (villognak)
  const alarmMats = [];
  for (const A of alarms) {
    const p = W(A.x, A.y, A.z, new THREE.Vector3()), nV = new THREE.Vector3(A.n[0], 0, A.n[2]);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.08), lampFrame); base.position.copy(p).addScaledVector(nV, 0.04); base.lookAt(base.position.clone().add(nV)); group.add(base);
    const mat = new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.95 }); alarmMats.push(mat);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat);
    dome.position.copy(base.position).addScaledVector(nV, 0.04); dome.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nV); group.add(dome);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xff2010, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.copy(dome.position).addScaledVector(nV, 0.12); glow.lookAt(glow.position.clone().add(nV)); group.add(glow); alarmMats.push(glow.material);
  }

  // ---- vér, kosz, penész matricák ----
  const decalTex = { blood: [splatTex(11, 'blood'), splatTex(12, 'blood')], hand: [splatTex(13, 'hand')], smear: [splatTex(14, 'smear')], mold: [splatTex(15, 'mold'), splatTex(16, 'mold')], dirt: [splatTex(17, 'dirt'), splatTex(18, 'dirt')],
    scratch: [splatTex(21, 'scratch'), splatTex(22, 'scratch')], trail: [splatTex(23, 'trail')], chem: [splatTex(24, 'chemG'), splatTex(25, 'chemY'), splatTex(26, 'chemP')],
    paper: [splatTex(27, 'paper'), splatTex(28, 'paperT'), splatTex(29, 'paperB'), splatTex(30, 'paperT')] };
  const decalMats = new Map();
  const getDecalMat = (t, col) => { const k = t.uuid + col.getHexString(); if (!decalMats.has(k)) decalMats.set(k, new THREE.MeshBasicMaterial({ map: t, color: col, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); return decalMats.get(k); };
  const qCol = c => new THREE.Color(Math.round(c[0] * 6) / 6, Math.round(c[1] * 6) / 6, Math.round(c[2] * 6) / 6);
  const shuffled = faces.slice().sort(() => R() - 0.5);
  // koszos, véres labor: vér, kéznyomok, karmolások, penész, kosz, vonszolás nyomok, kiömlött vegyszerek
  let nd = 0;
  for (const f of shuffled) {
    if (nd >= 300) break;
    const wallF = f.n[1] === 0, floorF = f.n[1] > 0;
    if (!wallF && !floorF) continue;
    if (f.c[1] > Y - 6) continue;                                   // (a tetőre nem)
    const roll = R();
    const kind = wallF
      ? (roll < 0.22 ? 'dirt' : roll < 0.45 ? 'blood' : roll < 0.55 ? 'hand' : roll < 0.75 ? 'scratch' : 'mold')
      : (roll < 0.25 ? 'dirt' : roll < 0.5 ? 'blood' : roll < 0.6 ? 'smear' : roll < 0.72 ? 'trail' : roll < 0.88 ? 'chem' : 'mold');
    const list = decalTex[kind], t = list[(R() * list.length) | 0];
    lightAt(f.c[0] + f.n[0] * 0.3, f.c[1] + f.n[1] * 0.3, f.c[2] + f.n[2] * 0.3, L3);
    const size = (kind === 'hand' ? 0.7 : kind === 'dirt' ? 1.6 + R() * 1.6 : kind === 'mold' ? 1.0 + R() * 1.4 : kind === 'scratch' ? 0.8 + R() * 0.6
      : kind === 'trail' ? 1.6 + R() * 1.8 : kind === 'chem' ? 1.0 + R() * 1.6 : 0.4 + R() * 0.7) * S;
    const wide = kind === 'smear' ? 1.6 : kind === 'trail' ? 2.6 : 1;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size * wide, size), getDecalMat(t, kind === 'chem' ? new THREE.Color(Math.min(1, L3[0] * 1.3 + 0.15), Math.min(1, L3[1] * 1.3 + 0.15), Math.min(1, L3[2] * 1.3 + 0.15)) : qCol(L3)));
    W(f.c[0] + (R() - 0.5) * 1.5 * (f.n[0] ? 0 : 1), f.c[1] + (wallF ? (R() - 0.5) * 1.2 : 0), f.c[2] + (R() - 0.5) * 1.5 * (f.n[2] ? 0 : 1), m.position);
    m.position.x += f.n[0] * 0.012; m.position.y += f.n[1] * 0.012; m.position.z += f.n[2] * 0.012;
    m.lookAt(m.position.clone().add(new THREE.Vector3(f.n[0], f.n[1], f.n[2])));
    if (!wallF) m.rotateZ(R() * 6.28);
    else if (kind === 'scratch') m.rotateZ((R() - 0.5) * 0.9);
    group.add(m); nd++;
  }
  // szétszórt, szakadt papírok (kupacokban a padlón)
  {
    let np = 0;
    for (const f of shuffled) {
      if (np >= 34) break;
      if (!(f.n[1] > 0) || f.c[1] > Y - 6 || R() < 0.6) continue;
      lightAt(f.c[0], f.c[1] + 0.3, f.c[2], L3); const col = qCol([Math.min(1, L3[0] * 1.05), Math.min(1, L3[1] * 1.05), Math.min(1, L3[2] * 1.05)]);
      const cnt = 3 + (R() * 8 | 0), cx = f.c[0] + (R() - 0.5), cz = f.c[2] + (R() - 0.5);
      for (let k = 0; k < cnt; k++) {
        const px = cx + (R() - 0.5) * 2.4, pz = cz + (R() - 0.5) * 2.4;
        if (FULL(at(Math.floor(px), Math.round(f.c[1]), Math.floor(pz))) || !OPAQUE(at(Math.floor(px), Math.round(f.c[1]) - 1, Math.floor(pz)))) continue;
        const t = decalTex.paper[(R() * decalTex.paper.length) | 0], sc = (0.22 + R() * 0.14) * (R() < 0.3 ? 0.6 : 1);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(sc, sc * 1.25), getDecalMat(t, col));
        W(px, f.c[1], pz, m.position); m.position.y += 0.006 + k * 0.0015;
        m.rotation.x = -Math.PI / 2; m.rotation.z = R() * 6.28; group.add(m);
      }
      np++;
    }
    for (const [px, pz] of extraPapers) {
      if (FULL(at(Math.floor(px), floorGY, Math.floor(pz))) || !OPAQUE(at(Math.floor(px), floorGY - 1, Math.floor(pz)))) continue;
      lightAt(px, floorGY + 0.3, pz, L3);
      const t = decalTex.paper[(R() * decalTex.paper.length) | 0], sc = 0.22 + R() * 0.12;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(sc, sc * 1.25), getDecalMat(t, qCol(L3)));
      W(px, floorGY, pz, m.position); m.position.y += 0.007; m.rotation.x = -Math.PI / 2; m.rotation.z = R() * 6.28; group.add(m);
    }
  }
  // figyelmeztető táblák a falakon (vegyes feliratokkal)
  {
    const SIGNS = [['VESZÉLY', 'NUKLEÁRIS SUGÁR-\nFERTŐZŐ ANYAG'], ['VESZÉLY', 'GROX RAKÉTA\nÜZEMANYAG'], ['VESZÉLY', 'BIOLÓGIAI ANYAG'], ['FIGYELEM', 'NUKLEÁRIS SUGÁR-\nFERTŐZŐ ANYAG'], ['TŰZVESZÉLY', 'GROX RAKÉTA\nÜZEMANYAG']];
    const sTex = SIGNS.map(s => warningSign(s[0], s[1]));
    const placed = [];
    for (const f of shuffled) {
      if (placed.length >= 16) break;
      if (f.n[1] !== 0 || f.gi !== 0) continue;
      const lvl = f.c[1] < 6 ? floorGY : 6, yy = lvl + 2.3;
      if (Math.abs(f.c[1] - yy) > 1.6) continue;
      const tx = f.n[0] ? 0 : 1, tz = f.n[0] ? 1 : 0;
      let ok = true;
      for (const du of [-0.85, 0, 0.85]) for (const dv of [-0.65, 0, 0.65]) {
        const wx = f.c[0] - f.n[0] * 0.5 + tx * du, wz = f.c[2] - f.n[2] * 0.5 + tz * du, fx = f.c[0] + f.n[0] * 0.5 + tx * du, fz = f.c[2] + f.n[2] * 0.5 + tz * du;
        if (!OPAQUE(at(Math.floor(wx), Math.floor(yy + dv), Math.floor(wz))) || FULL(at(Math.floor(fx), Math.floor(yy + dv), Math.floor(fz)))) { ok = false; break; }
      }
      if (!ok || placed.some(p => (p[0] - f.c[0]) ** 2 + (p[1] - f.c[2]) ** 2 + (p[2] - yy) ** 2 < 15 * 15)) continue;
      lightAt(f.c[0] + f.n[0] * 0.6, yy, f.c[2] + f.n[2] * 0.6, L3);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.46), new THREE.MeshBasicMaterial({ map: sTex[placed.length % sTex.length], color: new THREE.Color(Math.max(0.45, L3[0]), Math.max(0.45, L3[1]), Math.max(0.45, L3[2])), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
      W(f.c[0] + f.n[0] * 0.03, yy, f.c[2] + f.n[2] * 0.03, m.position); m.lookAt(m.position.clone().add(new THREE.Vector3(f.n[0], 0, f.n[2]))); m.rotateZ((R() - 0.5) * 0.1);
      group.add(m); placed.push([f.c[0], f.c[2], yy]);
    }
  }

  // ---- statikus kis hálók összevonása anyagonként (kevesebb rajzolás a Questen) ----
  {
    const byMat = new Map();
    for (const o of group.children.slice()) {
      if (!o.isMesh || o.geometry.attributes.position.count > 6000) continue;
      const k = o.material.uuid + '|' + o.renderOrder; if (!byMat.has(k)) byMat.set(k, []); byMat.get(k).push(o);
    }
    for (const list of byMat.values()) {
      if (list.length < 2) continue;
      const geos = list.map(o => { o.updateMatrix(); const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(o.matrix); for (const a of Object.keys(g.attributes)) if (!['position', 'uv', 'normal', 'color'].includes(a)) g.deleteAttribute(a); return g; });
      const keys = geos.map(g => Object.keys(g.attributes).sort().join()); if (keys.some(k => k !== keys[0])) continue;
      const mg = mergeGeometries(geos, false); if (!mg) continue;
      mg.computeBoundingSphere();
      const m = new THREE.Mesh(mg, list[0].material); m.renderOrder = list[0].renderOrder;
      for (const o of list) group.remove(o); group.add(m);
    }
  }  // ---- kezdőpontok (földszint, szabad hely 3 blokk magasan, nem fal mellett) ----
  const spawns = [];
  for (let gz = 2; gz < Z - 2; gz += 5) for (let gx = 2; gx < X - 2; gx += 5) {
    const gy = floorGY;
    if (!OPAQUE(at(gx, gy - 1, gz))) continue;
    let free = true;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (cabinetCells.has((gx + dx) + ',' + (gz + dz))) free = false;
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
    const pulse = 0.25 + 0.75 * Math.max(0, Math.sin(ft * 4.2));
    for (let i = 0; i < alarmMats.length; i++) { const m = alarmMats[i]; if (m.blending === THREE.AdditiveBlending) m.opacity = pulse; else m.color.setRGB(0.35 + 0.65 * pulse, 0.05 + 0.12 * pulse, 0.04); }
  }
  return { group, colliders, spawns, bounds, update, lamps: lamps.length, faces: faces.length };
}
