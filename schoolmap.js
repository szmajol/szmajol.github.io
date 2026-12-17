// ============================================================
//  ISKOLA – a második játék pálya
//  (a szerkesztőben készült vázlat alapján: labor + tornaterem,
//   kiegészítve tantermekkel, könyvtárral, aulával, ebédlővel)
//  Méret: 66 x 62 m, 2 szint (a LABOR pálya kb. 58 x 63 m)
//  A fény be van sütve a csúcsokba (MeshBasic), így a Questen is gyors.
// ============================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as TX from './textures.js?v=73';
import { getMat, boxUV, MAP_BY_ID, decalMaterial, DECAL_BY_ID } from './editor_parts.js?v=73';
import { fixCoplanar } from './mapkit.js?v=73';

const rng = TX.rng;

// ---------------- textúrák ----------------
function ctex(w, h, draw, rep = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
function speckle(g, x0, y0, w, h, r, n, cols, s = 2) {
  for (let i = 0; i < n; i++) { g.globalAlpha = 0.2 + r() * 0.5; g.fillStyle = cols[(r() * cols.length) | 0]; g.fillRect(x0 + r() * w, y0 + r() * h, s, s); }
  g.globalAlpha = 1;
}
function blot(g, x, y, rad, col, a) { const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
function fitText(g, text, maxW, size, font = 'bold') { let fs = size; g.font = `${font} ${fs}px sans-serif`; while (g.measureText(text).width > maxW && fs > 8) { fs -= 2; g.font = `${font} ${fs}px sans-serif`; } return fs; }

// iskolai fal: alul festett sáv (1.3 m), felette törtfehér; 3.6 m = 1 textúra
function schoolWallTex(lower, stripe, seed) {
  return ctex(512, 512, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#d6cfba'; g.fillRect(0, 0, w, h);
    speckle(g, 0, 0, w, h, r, 5000, ['#b8b09a', '#ece6d4', '#a39b86'], 2);
    for (let i = 0; i < 12; i++) blot(g, r() * w, r() * h * 0.6, 30 + r() * 80, '115,105,80', 0.1);
    const lb = Math.round(h * (1 - 1.3 / 3.6));
    g.fillStyle = lower; g.fillRect(0, lb, w, h - lb);
    speckle(g, 0, lb, w, h - lb, r, 2500, ['rgba(0,0,0,.6)', 'rgba(255,255,255,.5)'], 2);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(20,15,10,${0.08 + r() * 0.15})`; g.fillRect(r() * w, lb + 20 + r() * (h - lb - 40), 6 + r() * 30, 1 + r() * 2); }
    g.fillStyle = stripe; g.fillRect(0, lb - 10, w, 10);
    g.fillStyle = '#25221e'; g.fillRect(0, h - 16, w, 16);
  });
}
function gymWallTex() {   // 7.2 m = 1 textúra: alul 2 m kék párna, felette blokk fal
  return ctex(512, 1024, (g, w, h) => {
    const r = rng(71);
    g.fillStyle = '#c9ccc4'; g.fillRect(0, 0, w, h);
    const pb = Math.round(h * (1 - 2.0 / 7.2)), bh = Math.round(h * 0.2 / 7.2), bw = Math.round(w * 0.4 / 7.2);
    for (let y = 0, row = 0; y < pb; y += bh, row++) { g.fillStyle = 'rgba(80,80,75,.35)'; g.fillRect(0, y, w, 2); for (let x = (row % 2) * bw / 2; x < w; x += bw) g.fillRect(x, y, 2, bh); }
    speckle(g, 0, 0, w, pb, r, 4000, ['#9a9d96', '#e0e2dc'], 2);
    g.fillStyle = '#b8262a'; g.fillRect(0, pb - 18, w, 12);
    g.fillStyle = '#2b569e'; g.fillRect(0, pb, w, h - pb);
    const seam = Math.round(w / 7.2);
    for (let x = 0; x < w; x += seam) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, pb, 3, h - pb); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 3, pb, 2, h - pb); }
    speckle(g, 0, pb, w, h - pb, r, 1500, ['rgba(0,0,0,.5)', 'rgba(255,255,255,.4)'], 2);
  });
}
function labWallTex() {   // koszos fehér csempe (0.2 m), 1.2 m = 1 textúra
  return ctex(256, 256, (g, w, h) => {
    const r = rng(81);
    g.fillStyle = '#8e918a'; g.fillRect(0, 0, w, h);
    const s = w / 6;
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) { const v = 205 + r() * 25 | 0; g.fillStyle = `rgb(${v},${v + 2},${v - 6})`; g.fillRect(x * s + 2, y * s + 2, s - 4, s - 4); }
    for (let i = 0; i < 14; i++) blot(g, r() * w, r() * h, 20 + r() * 50, '90,85,60', 0.22);
    for (let i = 0; i < 6; i++) { const x = r() * w; const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(70,60,35,.3)'); gr.addColorStop(1, 'rgba(70,60,35,0)'); g.fillStyle = gr; g.fillRect(x, 0, 2 + r() * 5, h * (0.3 + r() * 0.7)); }
    speckle(g, 0, 0, w, h, r, 1500, ['rgba(0,0,0,.4)'], 2);
  });
}
function linoTex(base, line, seed) {
  return ctex(256, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    speckle(g, 0, 0, w, h, r, 3500, ['rgba(0,0,0,.5)', 'rgba(255,255,255,.6)', 'rgba(90,80,60,.6)'], 2);
    g.fillStyle = line; const s = w / 4; for (let i = 0; i < 4; i++) { g.fillRect(i * s, 0, 1, h); g.fillRect(0, i * s, w, 1); }
    for (let i = 0; i < 8; i++) blot(g, r() * w, r() * h, 15 + r() * 40, '60,55,40', 0.12);
  });
}
function terrazzoTex() {
  return ctex(512, 512, (g, w, h) => {
    const r = rng(91);
    g.fillStyle = '#bdb6a5'; g.fillRect(0, 0, w, h);
    speckle(g, 0, 0, w, h, r, 9000, ['#8a8478', '#e8e3d6', '#6d665c', '#a8947a', '#55504a', '#c9b89a'], 3);
    g.fillStyle = '#9a8350'; g.fillRect(0, 0, w, 3); g.fillRect(0, 0, 3, h); g.fillRect(0, h / 2, w, 2); g.fillRect(w / 2, 0, 2, h);
    for (let i = 0; i < 10; i++) blot(g, r() * w, r() * h, 30 + r() * 60, '70,65,50', 0.1);
  });
}
function carpetTex() {
  return ctex(256, 256, (g, w, h) => {
    const r = rng(101);
    g.fillStyle = '#5b2429'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#71323a'; g.lineWidth = 3;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const cx = x * 64 + 32, cy = y * 64 + 32; g.beginPath(); g.moveTo(cx, cy - 22); g.lineTo(cx + 22, cy); g.lineTo(cx, cy + 22); g.lineTo(cx - 22, cy); g.closePath(); g.stroke(); }
    speckle(g, 0, 0, w, h, r, 6000, ['rgba(0,0,0,.4)', 'rgba(140,70,70,.5)'], 2);
  });
}
function checkerTex() {
  return ctex(256, 256, (g, w, h) => {
    const r = rng(111);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#d9d3c0' : '#3d5b4c'; g.fillRect(x * 64, y * 64, 64, 64); }
    speckle(g, 0, 0, w, h, r, 2500, ['rgba(0,0,0,.4)', 'rgba(255,255,255,.4)'], 2);
    for (let i = 0; i < 6; i++) blot(g, r() * w, r() * h, 20 + r() * 40, '80,70,40', 0.15);
  });
}
function smallTileTex(base, seed) {
  return ctex(256, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#8f938d'; g.fillRect(0, 0, w, h);
    const s = w / 8;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = base; g.globalAlpha = 0.85 + r() * 0.15; g.fillRect(x * s + 1.5, y * s + 1.5, s - 3, s - 3); }
    g.globalAlpha = 1;
    for (let i = 0; i < 8; i++) blot(g, r() * w, r() * h, 15 + r() * 40, '80,70,50', 0.15);
  });
}
function gymWoodTex() {
  return ctex(512, 512, (g, w, h) => {
    const r = rng(121);
    const n = 40, s = w / n;
    for (let i = 0; i < n; i++) {
      let y = -r() * 200;
      while (y < h) { const len = 120 + r() * 220; g.fillStyle = `rgb(${200 + r() * 30 | 0},${145 + r() * 25 | 0},${85 + r() * 20 | 0})`; g.fillRect(i * s, y, s, len); g.fillStyle = 'rgba(70,40,15,.45)'; g.fillRect(i * s, y, s, 1); y += len; }
      g.fillStyle = 'rgba(70,40,15,.35)'; g.fillRect(i * s, 0, 1, h);
    }
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(90,55,20,${r() * 0.12})`; g.fillRect(r() * w, r() * h, 1, 10 + r() * 40); }
    for (let i = 0; i < 6; i++) blot(g, r() * w, r() * h, 40 + r() * 70, '255,240,210', 0.08);
  });
}
function lightWoodTex() {
  return ctex(256, 256, (g, w, h) => {
    const r = rng(131);
    g.fillStyle = '#c4a072'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 40; k++) { g.strokeStyle = `rgba(110,75,40,${0.1 + r() * 0.2})`; g.lineWidth = 1 + r() * 2; g.beginPath(); const y = r() * h; g.moveTo(0, y); g.bezierCurveTo(80, y + (r() - 0.5) * 10, 170, y + (r() - 0.5) * 10, w, y); g.stroke(); }
  });
}
function courtTex() {   // 14 x 26 m pálya vonalai (átlátszó háttér)
  const PX = 36;  // px / m
  return ctex(14 * PX, 26 * PX, (g, w, h) => {
    const m = v => v * PX;
    g.fillStyle = 'rgba(176,52,40,.55)';   // festett zónák
    g.fillRect(m(7 - 2.45), 0, m(4.9), m(5.8)); g.fillRect(m(7 - 2.45), h - m(5.8), m(4.9), m(5.8));
    g.beginPath(); g.arc(w / 2, h / 2, m(1.8), 0, 7); g.fill();
    g.strokeStyle = '#f2efe6'; g.lineWidth = 3;
    g.strokeRect(2, 2, w - 4, h - 4);
    g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    g.beginPath(); g.arc(w / 2, h / 2, m(1.8), 0, 7); g.stroke();
    for (const end of [0, 1]) {
      const y0 = end ? h : 0, sg = end ? -1 : 1, ft = y0 + sg * m(5.8);
      g.strokeRect(m(7 - 2.45), Math.min(y0, ft), m(4.9), m(5.8));
      g.beginPath(); g.arc(w / 2, ft, m(1.8), 0, 7); g.stroke();
      const by = y0 + sg * m(1.575);
      g.beginPath(); g.moveTo(m(0.9), y0); g.lineTo(m(0.9), by + sg * m(1.4)); g.stroke();
      g.beginPath(); g.moveTo(w - m(0.9), y0); g.lineTo(w - m(0.9), by + sg * m(1.4)); g.stroke();
      const a0 = Math.acos((7 - 0.9) / 6.75);
      g.beginPath(); if (end) g.arc(w / 2, by, m(6.75), Math.PI + a0, 2 * Math.PI - a0); else g.arc(w / 2, by, m(6.75), a0, Math.PI - a0); g.stroke();
    }
  }, false);
}
function doorTex() {
  return ctex(128, 256, (g, w, h) => {
    const r = rng(141);
    g.fillStyle = '#8a5a34'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 30; k++) { g.strokeStyle = `rgba(60,35,15,${0.1 + r() * 0.2})`; g.beginPath(); const x = r() * w; g.moveTo(x, 0); g.bezierCurveTo(x + 4, 80, x - 4, 170, x, h); g.stroke(); }
    g.fillStyle = '#2a2420'; g.fillRect(34, 26, 60, 70); g.fillStyle = '#20324a'; g.fillRect(38, 30, 52, 62);
    g.fillStyle = 'rgba(200,220,255,.18)'; g.fillRect(40, 32, 14, 58);
    g.fillStyle = '#9aa0a3'; g.fillRect(6, h - 30, w - 12, 22);
    g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4);
  });
}
function chalkTex(lines, seed) {
  return ctex(512, 170, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#20392b'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 18; i++) blot(g, r() * w, r() * h, 20 + r() * 60, '200,210,200', 0.06);
    g.fillStyle = 'rgba(235,240,230,.85)'; g.textBaseline = 'top';
    lines.forEach((t, i) => { g.font = `${i === 0 ? 'bold 28' : '22'}px 'Comic Sans MS', cursive, sans-serif`; g.fillText(t, 18 + r() * 10, 14 + i * 34); });
    speckle(g, 0, 0, w, h, r, 900, ['rgba(255,255,255,.25)'], 2);
  }, false);
}
function booksTex(seed) {   // 2.2 x 2.2 m polc eleje, 5 polc
  return ctex(512, 512, (g, w, h) => {
    const r = rng(seed);
    const pal = ['#7a1f1f', '#1f3f7a', '#2f6a2f', '#8a6a1f', '#4a2a5a', '#1e1e1e', '#a0522d', '#c9b37a', '#235a5a', '#6a6a6a', '#b23b3b', '#e0d8c0'];
    g.fillStyle = '#3a2414'; g.fillRect(0, 0, w, h);
    const sh = h / 5;
    for (let s = 0; s < 5; s++) {
      const y1 = (s + 1) * sh - 8;
      let x = 6;
      while (x < w - 6) {
        if (r() < 0.06) { x += 14 + r() * 30; continue; }
        const bw = 7 + r() * 13, bh = sh * (0.55 + r() * 0.35);
        g.fillStyle = pal[(r() * pal.length) | 0]; g.fillRect(x, y1 - bh, bw - 1, bh);
        g.fillStyle = 'rgba(255,230,160,.5)'; g.fillRect(x + 1, y1 - bh * 0.75, bw - 3, 2); g.fillRect(x + 1, y1 - bh * 0.3, bw - 3, 2);
        g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + bw - 2, y1 - bh, 1, bh);
        x += bw;
      }
      g.fillStyle = '#6a4424'; g.fillRect(0, y1, w, 8);
    }
    g.fillStyle = '#5a3a1e'; g.fillRect(0, 0, w, 6);
  });
}
function lockerTex() {   // 4 szekrény, 1.9 x 1.9 m
  return ctex(512, 512, (g, w, h) => {
    const r = rng(151);
    const cols = ['#5d7a8c', '#56738a', '#62808f', '#5a7686'];
    for (let i = 0; i < 4; i++) {
      const x = i * 128;
      g.fillStyle = cols[i]; g.fillRect(x, 0, 128, h);
      g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, 0, 4, h); g.fillRect(x + 124, 0, 4, h); g.fillRect(x, 0, 128, 6); g.fillRect(x, h - 10, 128, 10);
      g.fillStyle = 'rgba(0,0,0,.55)'; for (let k = 0; k < 6; k++) g.fillRect(x + 34, 30 + k * 12, 60, 5);
      g.fillStyle = '#c8ccce'; g.fillRect(x + 100, 230, 10, 50);
      g.fillStyle = '#e8e4d8'; g.fillRect(x + 44, 110, 40, 18); g.fillStyle = '#222'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center'; g.fillText(String(100 + ((r() * 300) | 0)), x + 64, 124);
      for (let k = 0; k < 4; k++) blot(g, x + r() * 128, r() * h, 10 + r() * 25, '40,30,20', 0.15);
    }
  });
}
function vendTex(kind) {
  return ctex(256, 512, (g, w, h) => {
    const r = rng(kind.length * 17);
    if (kind === 'ital') {
      g.fillStyle = '#b3191f'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#f4f6f8'; g.fillRect(16, 60, 160, 400);
      const bc = ['#2a7ad9', '#e23b2f', '#f2c21a', '#3fa34a', '#e07a1f'];
      for (let row = 0; row < 6; row++) for (let c = 0; c < 5; c++) { const x = 26 + c * 30, y = 72 + row * 64; g.fillStyle = bc[(row + c) % bc.length]; g.fillRect(x + 4, y + 14, 16, 44); g.fillStyle = '#ddd'; g.fillRect(x + 8, y + 6, 8, 10); }
      g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.fillText('HIDEG ITAL', w / 2, 44);
      g.fillStyle = '#222'; g.fillRect(188, 120, 52, 110); g.fillStyle = '#3dff7a'; g.fillRect(194, 128, 40, 16); g.fillStyle = '#888'; g.fillRect(204, 170, 20, 40);
      g.fillStyle = '#111'; g.fillRect(30, 468, 140, 30);
    } else if (kind === 'snack') {
      g.fillStyle = '#2b2f33'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#c9dde8'; g.fillRect(14, 40, 168, 380);
      const sc = ['#f2c21a', '#e23b2f', '#7a3fd9', '#3fa34a', '#e07a1f', '#2a7ad9', '#d94f9a'];
      for (let row = 0; row < 6; row++) { for (let c = 0; c < 5; c++) { g.fillStyle = sc[(r() * sc.length) | 0]; g.fillRect(22 + c * 32, 52 + row * 62, 26, 36); } g.fillStyle = '#8a9aa2'; g.fillRect(16, 92 + row * 62, 164, 4); }
      g.fillStyle = '#ddd'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.fillText('NASI', w / 2, 30);
      g.fillStyle = '#111'; g.fillRect(190, 110, 52, 150); g.fillStyle = '#9ad'; for (let k = 0; k < 12; k++) g.fillRect(196 + (k % 3) * 15, 150 + ((k / 3) | 0) * 22, 11, 15);
      g.fillStyle = '#ff4d2e'; g.fillRect(196, 118, 40, 18); g.fillStyle = '#111'; g.fillRect(24, 440, 150, 40);
    } else {
      g.fillStyle = '#3a2418'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#e8d8b8'; g.fillRect(20, 40, 216, 200);
      g.fillStyle = '#3a2418'; g.font = 'bold 54px sans-serif'; g.textAlign = 'center'; g.fillText('KÁVÉ', w / 2, 120);
      g.fillStyle = '#fff'; g.fillRect(98, 150, 60, 60); g.fillStyle = '#6a3a1a'; g.fillRect(104, 156, 48, 14);
      g.fillStyle = '#111'; g.fillRect(70, 300, 116, 120); g.fillStyle = '#ddd'; g.fillRect(110, 380, 36, 40);
      for (let k = 0; k < 4; k++) { g.fillStyle = '#3dff7a'; g.fillRect(40 + k * 50, 260, 30, 12); }
    }
  }, false);
}
function noticeTex(seed) {
  return ctex(256, 192, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#b5895a'; g.fillRect(0, 0, w, h);
    speckle(g, 0, 0, w, h, r, 2500, ['#8a6236', '#d0a676'], 2);
    g.strokeStyle = '#5a3a1a'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    const pc = ['#f4f1e6', '#f6e98a', '#f7c6d0', '#cfe8f7', '#f4f1e6'];
    for (let i = 0; i < 8; i++) {
      const pw = 40 + r() * 40, ph = 50 + r() * 40, x = 14 + r() * (w - pw - 28), y = 14 + r() * (h - ph - 28);
      g.save(); g.translate(x + pw / 2, y + ph / 2); g.rotate((r() - 0.5) * 0.25);
      g.fillStyle = pc[i % pc.length]; g.fillRect(-pw / 2, -ph / 2, pw, ph);
      g.fillStyle = 'rgba(40,40,40,.6)'; for (let k = 0; k < 6; k++) g.fillRect(-pw / 2 + 5, -ph / 2 + 8 + k * 8, pw * (0.4 + r() * 0.45), 2);
      g.fillStyle = ['#d22', '#22d', '#2a2'][i % 3]; g.beginPath(); g.arc(0, -ph / 2 + 4, 3, 0, 7); g.fill();
      g.restore();
    }
  }, false);
}
function posterTex(title, sub, bg, fg, seed) {
  return ctex(256, 352, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.textAlign = 'center';
    fitText(g, title, w - 30, 46); g.fillText(title, w / 2, 70);
    for (let i = 0; i < 4; i++) { g.globalAlpha = 0.5; g.beginPath(); g.arc(40 + r() * 176, 130 + r() * 120, 18 + r() * 34, 0, 7); g.fill(); }
    g.globalAlpha = 1; fitText(g, sub, w - 30, 22, ''); g.fillText(sub, w / 2, 310);
    g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
  }, false);
}
function plateTex(text, bg = '#eef0ea', fg = '#1d2a22') {
  return ctex(512, 128, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    fitText(g, text, w - 50, 64); g.fillText(text, w / 2, h / 2 + 4);
  }, false);
}
function clockTex() {
  return ctex(128, 128, (g) => {
    g.fillStyle = '#f2f0ea'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill();
    g.strokeStyle = '#222'; g.lineWidth = 6; g.stroke();
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.fillStyle = '#222'; g.fillRect(64 + Math.cos(a) * 48 - 2, 64 + Math.sin(a) * 48 - 2, 5, 5); }
    g.lineWidth = 5; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + 26, 64 - 14); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 - 10, 64 - 42); g.stroke();
    g.strokeStyle = '#c22'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + 30, 64 + 30); g.stroke();
  }, false);
}
function nightTex() {
  return ctex(128, 128, (g, w, h) => {
    const r = rng(161);
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0b1626'); gr.addColorStop(1, '#16283c');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(220,230,255,${0.3 + r() * 0.5})`; g.fillRect(r() * w, r() * h * 0.6, 1.5, 1.5); }
    g.fillStyle = 'rgba(160,190,220,.08)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(50, 0); g.lineTo(0, 70); g.fill();
    g.fillStyle = '#d8d8d0'; g.fillRect(w / 2 - 3, 0, 6, h); g.fillRect(0, h * 0.38 - 3, w, 6);
  }, false);
}
function menuTex() {
  return ctex(512, 256, (g, w, h) => {
    g.fillStyle = '#1e2a22'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#8a6a3a'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = '#f2e6b0'; g.textAlign = 'center'; g.font = "bold 40px 'Comic Sans MS', cursive, sans-serif"; g.fillText('MAI MENÜ', w / 2, 52);
    g.textAlign = 'left'; g.font = "26px 'Comic Sans MS', cursive, sans-serif"; g.fillStyle = '#f4f1e6';
    ['LEVES: PARADICSOM', 'FŐÉTEL: RAKOTT KRUMPLI', 'DESSZERT: PUDING', 'INNI: SZÖRP'].forEach((t, i) => g.fillText(t, 34, 100 + i * 38));
  }, false);
}
function periodicTex() {
  return ctex(512, 288, (g, w, h) => {
    g.fillStyle = '#f4f1e6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1d2a22'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.fillText('PERIÓDUSOS RENDSZER', w / 2, 26);
    const cols = ['#e8a0a0', '#f2c98a', '#f2ea8a', '#a8e0a0', '#a0d0e8', '#c0a8e8', '#d8d8d8'];
    const layout = [[1, 18], [1, 2, 13, 14, 15, 16, 17, 18], [1, 2, 13, 14, 15, 16, 17, 18], null, null, null, null];
    const cw = 26, ch = 30, x0 = 22, y0 = 40;
    for (let p = 0; p < 7; p++) {
      const groups = layout[p] || Array.from({ length: 18 }, (_, i) => i + 1);
      for (const gnum of groups) { g.fillStyle = cols[(gnum + p) % cols.length]; g.fillRect(x0 + (gnum - 1) * cw, y0 + p * ch, cw - 2, ch - 2); g.fillStyle = '#333'; g.font = '10px sans-serif'; g.fillText(String.fromCharCode(65 + (gnum * 7 + p * 3) % 26), x0 + (gnum - 1) * cw + 12, y0 + p * ch + 19); }
    }
  }, false);
}
function scoreTex() {
  return ctex(512, 192, (g, w, h) => {
    g.fillStyle = '#121212'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#555'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = '#ddd'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center';
    g.fillText('HAZAI', 100, 44); g.fillText('VENDÉG', 412, 44); g.fillText('IDŐ', 256, 44);
    g.fillStyle = '#ff3a2a'; g.font = 'bold 76px monospace';
    g.fillText('00', 100, 130); g.fillText('00', 412, 130);
    g.fillStyle = '#f2c21a'; g.font = 'bold 54px monospace'; g.fillText('00:00', 256, 120);
  }, false);
}
function backboardTex() {
  return ctex(256, 150, (g, w, h) => {
    g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d22b20'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12);
    g.strokeRect(w / 2 - 36, h - 66, 72, 54);
  }, false);
}
function netTex() {
  return ctex(64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = '#ffffff'; g.lineWidth = 3;
    for (let i = -2; i < 4; i++) { g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16 + 64, 64); g.stroke(); g.beginPath(); g.moveTo(i * 16 + 64, 0); g.lineTo(i * 16, 64); g.stroke(); }
  });
}
function bannerTex(t1, t2) {
  return ctex(1024, 192, (g, w, h) => {
    g.fillStyle = '#1d3a6a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d9b44a'; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#f2d77a'; g.textAlign = 'center'; fitText(g, t1, w - 80, 72); g.fillText(t1, w / 2, 92);
    g.fillStyle = '#e8e8e8'; fitText(g, t2, w - 80, 36, ''); g.fillText(t2, w / 2, 150);
  }, false);
}
function emblemTex() {
  return ctex(512, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#1d3a6a'; g.beginPath(); g.arc(256, 256, 240, 0, 7); g.fill();
    g.strokeStyle = '#d9b44a'; g.lineWidth = 14; g.stroke();
    g.beginPath(); g.arc(256, 256, 190, 0, 7); g.lineWidth = 4; g.stroke();
    g.fillStyle = '#f2d77a'; g.font = 'bold 150px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('13', 256, 240);
    g.font = 'bold 34px sans-serif'; g.fillText('ISKOLA', 256, 350);
  }, false);
}
function rugTex() {
  return ctex(256, 256, (g, w, h) => {
    const r = rng(171);
    g.fillStyle = '#2a4a5a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c9a24a'; g.lineWidth = 8; g.strokeRect(12, 12, w - 24, h - 24);
    g.strokeStyle = '#8a2a2a'; g.lineWidth = 5; g.strokeRect(30, 30, w - 60, h - 60);
    g.fillStyle = '#8a2a2a'; g.beginPath(); g.moveTo(128, 60); g.lineTo(196, 128); g.lineTo(128, 196); g.lineTo(60, 128); g.fill();
    speckle(g, 0, 0, w, h, r, 3000, ['rgba(0,0,0,.35)', 'rgba(255,255,255,.15)'], 2);
  }, false);
}
function globeTex() {
  return ctex(256, 128, (g, w, h) => {
    const r = rng(181);
    g.fillStyle = '#2a6ab0'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#6aa04a'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(r() * w, 20 + r() * 88, 14 + r() * 26, 10 + r() * 22, r() * 3, 0, 7); g.fill(); }
    g.fillStyle = '#eee'; g.fillRect(0, 0, w, 8); g.fillRect(0, h - 8, w, 8);
  }, false);
}
function balusterTex() {
  return ctex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#3b3f42';
    for (let i = 0; i < 8; i++) g.fillRect(i * 16 + 6, 0, 4, h);
  });
}
function keysTex() {
  return ctex(256, 32, (g, w, h) => {
    g.fillStyle = '#f2f0ea'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 36; i++) { g.fillStyle = '#333'; g.fillRect(i * 7.1, 0, 1, h); }
    for (let i = 0; i < 36; i++) if ([1, 2, 4, 5, 6].includes(i % 7)) { g.fillStyle = '#111'; g.fillRect(i * 7.1 - 2, 0, 4, h * 0.6); }
  }, false);
}
function canvasPaintTex(seed) {
  return ctex(128, 160, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#f2efe6'; g.fillRect(0, 0, w, h);
    const pc = ['#e23b2f', '#2a7ad9', '#f2c21a', '#3fa34a', '#7a3fd9'];
    for (let i = 0; i < 7; i++) { g.fillStyle = pc[(r() * pc.length) | 0]; g.globalAlpha = 0.7; g.beginPath(); g.arc(r() * w, r() * h, 10 + r() * 30, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }, false);
}

// ============================================================
export function buildSchoolMap({ origin = new THREE.Vector3() } = {}) {
  const O = origin.clone();
  const group = new THREE.Group(); group.name = 'schoolMap'; group.position.copy(O);
  const colliders = [];
  const buckets = new Map();
  const R = rng(1313);
  const lamps = [];
  const spawns = [], seekSpawns = [];

  // ---- anyagok ----
  const L = (o, tile) => { const m = new THREE.MeshLambertMaterial(o); if (tile) m.userData.tile = tile; return m; };
  const BM = (o, k) => { const m = new THREE.MeshBasicMaterial(o); if (k) m.userData.k = k; return m; };
  const AT = m => { m.userData.atlas = true; return m; };
  const M = {
    wallG: L({ map: schoolWallTex('#6c8c66', '#3d5a3a', 1) }, 3.6),
    wallB: L({ map: schoolWallTex('#5d7d98', '#33506a', 2) }, 3.6),
    wallO: L({ map: schoolWallTex('#c4884a', '#7a4a22', 3) }, 3.6),
    wallY: L({ map: schoolWallTex('#c9b04a', '#7a6a22', 4) }, 3.6),
    wallLib: L({ map: schoolWallTex('#6a4a2c', '#3a2716', 5) }, 3.6),
    wallLab: L({ map: labWallTex() }, 1.2),
    wallGym: L({ map: gymWallTex() }, 7.2),
    lino: L({ map: linoTex('#b7b3a2', 'rgba(60,55,45,.35)', 11) }, 2.4),
    lino2: L({ map: linoTex('#9fb0b2', 'rgba(40,50,55,.35)', 12) }, 2.4),
    terr: L({ map: terrazzoTex() }, 3),
    carpet: L({ map: carpetTex() }, 1.2),
    check: L({ map: checkerTex() }, 1.2),
    kitchenTile: L({ map: smallTileTex('#e8e8e2', 13) }, 0.9),
    labFloor: L({ map: TX.floorTexture(31) }, 2.4),
    gymFloor: L({ map: gymWoodTex() }, 4),
    metalFloor: L({ map: getMat('fem').map }, 1.2),
    ceil: L({ map: TX.ceilingTexture(33) }, 2.4),
    trim: L({ color: 0x3a2e24 }),
    door: AT(L({ map: doorTex() })),
    metalDark: L({ color: 0x3b3f42 }),
    metal: L({ color: 0x8a9095 }),
    steel: L({ color: 0xb4babd }),
    wood: L({ map: lightWoodTex() }, 1.2),
    woodDark: L({ color: 0x5e3b22 }),
    deskTop: L({ color: 0xcdb68c }),
    chairBlue: L({ color: 0x2f5f9a }),
    chairRed: L({ color: 0xa83a2a }),
    chairGreen: L({ color: 0x3a7a4a }),
    handrail: L({ color: 0x7a5232 }),
    railPanel: (() => { const m = L({ map: balusterTex(), alphaTest: 0.5, side: THREE.DoubleSide }, 1.2); return m; })(),
    lampBody: L({ color: 0x2c2f30 }),
    lampOn: BM({ color: 0xf4fff4 }),
    lampWarm: BM({ color: 0xfff1d0 }),
    lampOff: BM({ color: 0x3a3a34 }),
    lampFlick: BM({ color: 0xf4fff4 }, 'flick'),
    alarm: BM({ color: 0xff2a2a }, 'alarm'),
    glass: new THREE.MeshPhongMaterial({ color: 0xbfd8e0, transparent: true, opacity: 0.22, depthWrite: false, shininess: 100, specular: 0xffffff, side: THREE.DoubleSide }),
    night: BM({ map: nightTex() }),
    white: L({ color: 0xe6e4dc }),
    black: L({ color: 0x161616 }),
    red: L({ color: 0xb02020 }),
    orange: L({ color: 0xff8a1f }),
    plant: L({ color: 0x3f7a35 }),
    plant2: L({ color: 0x4f8f3a }),
    pot: L({ color: 0x8a4a2a }),
    matBlue: L({ color: 0x2a5aa0 }),
    gold: L({ color: 0xd9a531 }),
    paper: L({ color: 0xe6e2d4 }),
    chalkFrame: L({ color: 0x5a3e26 }),
    books: [booksTex(191), booksTex(192), booksTex(193)].map(t => L({ map: t }, 2.2)),
    locker: L({ map: lockerTex() }, 1.9),
    vend: { ital: BM({ map: vendTex('ital') }), snack: BM({ map: vendTex('snack') }), kave: BM({ map: vendTex('kave') }) },
    clock: AT(L({ map: clockTex() })),
    menu: AT(L({ map: menuTex() })),
    periodic: AT(L({ map: periodicTex() })),
    score: BM({ map: scoreTex() }),
    backboard: AT(L({ map: backboardTex() })),
    net: L({ map: netTex(), alphaTest: 0.4, side: THREE.DoubleSide }),
    court: L({ map: courtTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
    banner: L({ map: bannerTex('13. SZ. ÁLTALÁNOS ISKOLA', 'ISKOLAI KÖZPONT – AULA') }),
    emblem: L({ map: emblemTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
    rug: AT(L({ map: rugTex() })),
    globe: AT(L({ map: globeTex() })),
    keys: AT(L({ map: keysTex() })),
    exitSign: BM({ map: plateTex('VÉSZKIJÁRAT', '#1f9a4a', '#ffffff') }),
    hazard: L({ map: getMat('hazard').map }, 0.6),
    green: L({ color: 0x2f6a3a }),
    bluePlastic: L({ color: 0x3a6ab0 }),
    yellow: L({ color: 0xd9b020 }),
    pillar: L({ map: TX.wallTexture(35) }, 2.4),
    shade: L({ color: 0x2f6a3a }),
    bankerGlow: BM({ color: 0xfff0b0 }),
  };
  const plateCache = new Map();
  const plateMat = (t, bg, fg) => { const k = t + bg + fg; if (!plateCache.has(k)) plateCache.set(k, AT(L({ map: plateTex(t, bg, fg) }))); return plateCache.get(k); };
  const texMatCache = new Map();
  const texMat = (key, make, basic = false) => { if (!texMatCache.has(key)) texMatCache.set(key, basic ? BM({ map: make() }) : AT(L({ map: make() }))); return texMatCache.get(key); };

  // ---- geometria gyűjtés (anyagonként összevonva) ----
  function matKey(m) { return [m.type, m.color ? m.color.getHexString() : '', m.map ? m.map.uuid : '', m.alphaMap ? m.alphaMap.uuid : '', m.transparent, m.opacity, m.side, m.alphaTest, m.depthWrite, m.polygonOffset, m.userData.k || ''].join('|'); }
  function put(geo, mat, ro = 0) {
    if (mat.transparent && mat.polygonOffset) ro = ro ? -3 : -4;      // (v70) matricák az üveg előtt rajzolódnak
    let g = geo.index ? geo.toNonIndexed() : geo;
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const key = matKey(mat) + '|' + ro;
    let bk = buckets.get(key); if (!bk) buckets.set(key, bk = { mat, ro, geos: [] });
    bk.geos.push(g);
    return { g, key };
  }
  const recs = [];   // (v59) dobozok listája a villódzó (egy síkba eső) felületek javításához
  // fény-takarás rács (falak, födémek)
  const GC = 0.4, GX = Math.ceil(67 / GC), GY = Math.ceil(7.6 / GC), GZ = Math.ceil(63 / GC);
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
      if (!mat.transparent && !o.ro) recs.push({ b: [x0, y0, z0, x1, y1, z1], geo: r.g, key: r.key, sk: !!mat.userData.tile || !mat.map });
    }
    if (collide) col(x0, y0, z0, x1, y1, z1, !!o.step);
    if (o.occ) markOcc(x0, y0, z0, x1, y1, z1);
  }
  const _o = new THREE.Object3D(); _o.rotation.order = 'YXZ';
  function mesh(geo, mat, x, y, z, ry = 0, rx = 0, rz = 0, s = 1) {
    _o.position.set(x, y, z); _o.rotation.set(rx, ry, rz, 'YXZ'); _o.scale.setScalar(s); _o.updateMatrix();
    geo.applyMatrix4(_o.matrix); put(geo, mat);
  }
  function cyl(r, h, x, y0, z, mat, segs = 12, r2 = r) { mesh(new THREE.CylinderGeometry(r, r2, h, segs), mat, x, y0 + h / 2, z); }
  function item(id, x, y, z, ry = 0, s = 1, prm = {}) {
    const it = MAP_BY_ID[id]; if (!it) return;
    const p = { ...(it.dims || {}), mat: it.mat, col: it.col || '#ffffff', text: it.text, ...prm };
    const g = it.b(p); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); g.updateMatrixWorld(true);
    g.traverse(o => { if (o.isMesh) put(o.geometry.clone().applyMatrix4(o.matrixWorld), o.material, o.renderOrder); });
    // (v49) minden tárgynak hitbox (a papírok, kábelek, táblák, szellőzők, gombok, lombikok kivételével)
    if (!/^(papirok|kabel|tabla|szellozo|gomb|lombik)/.test(id)) {
      const bb = new THREE.Box3().setFromObject(g);
      if (bb.max.y - bb.min.y > 0.05) col(bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z);
    }
  }
  // forgatott keret a bútorokhoz: k = merre néz az eleje (0: +z, 1: +x, 2: -z, 3: -x)
  function frame(x, z, k) {
    const tr = (lx, lz) => k === 0 ? [x + lx, z + lz] : k === 1 ? [x + lz, z - lx] : k === 2 ? [x - lx, z - lz] : [x - lz, z + lx];
    return {
      ry: k * Math.PI / 2, tr,
      // (v49) bútor: alapból ütközik, ha nem vékony díszlet (asztallap, szék ülőke, szekrény, polc, tálca)
      b(lx0, y0, lz0, lx1, y1, lz1, mat, collide, o) { if (collide === undefined) collide = Math.abs(lx1 - lx0) >= 0.1 && Math.abs(lz1 - lz0) >= 0.1 && Math.abs(y1 - y0) >= 0.02; const [ax, az] = tr(lx0, lz0), [bx, bz] = tr(lx1, lz1); box(Math.min(ax, bx), y0, Math.min(az, bz), Math.max(ax, bx), y1, Math.max(az, bz), mat, collide, o); },
      c(lx0, y0, lz0, lx1, y1, lz1) { const [ax, az] = tr(lx0, lz0), [bx, bz] = tr(lx1, lz1); col(Math.min(ax, bx), y0, Math.min(az, bz), Math.max(ax, bx), y1, Math.max(az, bz)); },
      m(geo, mat, lx, y, lz, rx = 0, rz = 0, ry2 = 0) { const [wx, wz] = tr(lx, lz); mesh(geo, mat, wx, y, wz, k * Math.PI / 2 + ry2, rx, rz); },
      cy(r, h, lx, y0, lz, mat, segs = 12, r2 = r) { const [wx, wz] = tr(lx, lz); cyl(r, h, wx, y0, wz, mat, segs, r2); },
    };
  }
  function decal(kind, v, size, x, y, z, n = null, rot = null) {
    const d = DECAL_BY_ID[kind] || DECAL_BY_ID.dirt;
    const g = new THREE.PlaneGeometry(size * (d.wide || 1), size * (d.tall || 1));
    g.rotateZ(rot === null ? R() * 6.28 : rot);
    if (!n) g.rotateX(-Math.PI / 2); else g.rotateY(Math.atan2(n[0], n[1]));
    g.translate(x, y, z); put(g, decalMaterial(kind, v), 2);
  }
  // falra tett lap (tábla, plakát, ablak): ax 'x' = a fal x mentén fut (z = k), side: melyik oldalán (+1/-1)
  const T = 0.2;
  function wallPlane(ax, k, c, y, w, h, side, mat, depth = 0.02, gap = 0) {
    const f0 = k + side * (T / 2 + gap), f1 = k + side * (T / 2 + gap + depth);
    if (ax === 'x') box(c - w / 2, y - h / 2, f0, c + w / 2, y + h / 2, f1, mat, false);
    else box(f0, y - h / 2, c - w / 2, f1, y + h / 2, c + w / 2, mat, false);
  }
  const plate = (text, ax, k, c, y, side, w = 1.1, bg, fg) => wallPlane(ax, k, c, y, w, w * 0.25, side, plateMat(text, bg, fg), 0.025);

  // ---- falak ajtónyílásokkal ----
  // holes: [{c, w, h, y (alja), leaf (+1/-1: melyik oldalra nyílik az ajtólap), trim (keret), glass}]
  function wall(ax, k, a0, a1, y0, y1, mat, holes = [], o = {}) {
    const t = o.t ?? T, off = o.off ?? 0, cl = o.collide ?? true, trim = o.trim ?? true, oc = o.occ ?? true;
    const S = (p0, q0, p1, q1, m = mat, c2 = cl) => {
      if (p1 - p0 < 0.001 || q1 - q0 < 0.001) return;
      if (ax === 'x') box(p0, q0, k + off - t / 2, p1, q1, k + off + t / 2, m, c2, { occ: oc && m === mat });
      else box(k + off - t / 2, q0, p0, k + off + t / 2, q1, p1, m, c2, { occ: oc && m === mat });
    };
    const hs = holes.map(h => (typeof h === 'number' ? { c: h } : h)).map(h => ({ w: 1.6, h: 2.4, y: 0, ...h })).sort((a, b) => a.c - b.c);
    let cur = a0;
    for (const h of hs) {
      const p = h.c - h.w / 2, q = h.c + h.w / 2;
      S(cur, y0, p, y1);
      if (h.y > 0) S(p, y0, q, y0 + h.y);
      S(p, y0 + h.y + h.h, q, y1);
      if (h.glass) S(p, y0 + h.y, q, y0 + h.y + h.h, M.glass, true);
      if (trim && h.trim !== false) doorFrame(ax, k + off, h.c, y0 + h.y, h, t);
      cur = q;
    }
    S(cur, y0, a1, y1);
  }
  function doorFrame(ax, k, c, y0, h, t) {
    const d = t + 0.08, F = (a0, b0, a1, b1, m = M.trim) => ax === 'x' ? box(a0, b0, k - d / 2, a1, b1, k + d / 2, m, false) : box(k - d / 2, b0, a0, k + d / 2, b1, a1, m, false);
    const p = c - h.w / 2, q = c + h.w / 2;
    F(p - 0.08, y0, p, y0 + h.h + 0.08); F(q, y0, q + 0.08, y0 + h.h + 0.08); F(p - 0.08, y0 + h.h, q + 0.08, y0 + h.h + 0.08);
    if (h.leaf) {
      const s = h.leaf, hx = p + 0.03, lw = h.w - 0.1, a = k + s * (t / 2), b = k + s * (t / 2 + lw);
      if (ax === 'x') { box(hx, y0 + 0.01, Math.min(a, b), hx + 0.05, y0 + h.h - 0.03, Math.max(a, b), M.door, true); box(hx + 0.05, y0 + 1.0, b - s * 0.12, hx + 0.1, y0 + 1.05, b - s * 0.02, M.steel, false); }
      else { box(Math.min(a, b), y0 + 0.01, hx, Math.max(a, b), y0 + h.h - 0.03, hx + 0.05, M.door, true); box(b - s * 0.12, y0 + 1.0, hx + 0.05, b - s * 0.02, y0 + 1.05, hx + 0.1, M.steel, false); }
    }
  }
  function win(ax, k, c, y, w, h, side) {
    wallPlane(ax, k, c, y, w, h, side, M.night, 0.012);
    const F = (cc, yy, ww, hh) => wallPlane(ax, k, cc, yy, ww, hh, side, M.white, 0.05);
    F(c, y + h / 2, w + 0.12, 0.07); F(c, y - h / 2, w + 0.12, 0.07); F(c - w / 2, y, 0.07, h); F(c + w / 2, y, 0.07, h);
    wallPlane(ax, k, c, y - h / 2 - 0.05, w + 0.2, 0.05, side, M.white, 0.16);   // párkány
  }
  function rail(ax, k, a0, a1, y, h = 1.05) {
    const n = Math.max(1, Math.round((a1 - a0) / 1.4));
    const S = (p0, q0, p1, q1, dt, m) => ax === 'x' ? box(p0, q0, k - dt, p1, q1, k + dt, m, false) : box(k - dt, q0, p0, k + dt, q1, p1, m, false);
    S(a0, y + h - 0.07, a1, y + h, 0.05, M.handrail);
    S(a0, y + 0.06, a1, y + 0.1, 0.03, M.metalDark);
    S(a0, y + 0.1, a1, y + h - 0.07, 0.004, M.railPanel);
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; S(a - 0.03, y, a + 0.03, y + h, 0.03, M.metalDark); }
    if (ax === 'x') col(a0, y, k - 0.07, a1, y + h, k + 0.07); else col(k - 0.07, y, a0, k + 0.07, y + h, a1);
  }
  function slab(x0, z0, x1, z1, fm, y = 3.6) {
    box(x0, y - 0.02, z0, x1, y, z1, fm, false);
    box(x0, y - 0.2, z0, x1, y - 0.02, z1, M.ceil, false, { occ: true });
    col(x0, y - 0.2, z0, x1, y, z1);
  }
  // lépcső a z tengely mentén (zb: alja, zt: teteje); ütközés: rámpa fokok (fellép rájuk)
  function stairZ(x0, x1, zb, zt, y0, y1, mat) {
    const dir = Math.sign(zt - zb), Ln = Math.abs(zt - zb), n = Math.round((y1 - y0) / 0.2), rise = (y1 - y0) / n, run = Ln / n;
    for (let i = 0; i < n; i++) {
      const za = zb + dir * i * run, zc = zb + dir * (i + 1) * run, top = y0 + (i + 1) * rise;
      box(x0, y0, za, x1, top - 0.06, zc, M.pillar, false); box(x0, top - 0.06, za, x1, top, zc, mat, false);
      box(x0, top - 0.004, za + dir * (run - 0.06), x1, top + 0.002, zc, M.metalDark, false);
    }
    const N = 24;
    for (let j = 0; j < N; j++) {
      const za = zb + dir * j * Ln / N, zc = zb + dir * (j + 1) * Ln / N, yy = Math.min(y1, y0 + (j + 0.5) / N * (y1 - y0) + rise / 2);
      box(x0, Math.max(y0, yy - 0.3), za, x1, yy, zc, null, true, { step: true });
    }
    for (let q = 0; q < 4; q++) {
      const j = q * 6, za = zb + dir * j * Ln / N, zc = zb + dir * (j + 6) * Ln / N, top = y0 + (j + 0.5) / N * (y1 - y0) + rise / 2 - 0.3;
      if (top > y0 + 0.05) box(x0, y0, za, x1, top, zc, null, true);
    }
  }
  function lamp(x, y, z, kind = 'on', along = 'x', o = {}) {
    const [hx, hz] = along === 'x' ? [0.7, 0.22] : [0.22, 0.7];
    if (o.hang) { box(x - 0.01, y, z - 0.01, x + 0.01, o.hang, z + 0.01, M.metalDark, false); }
    box(x - hx, y - 0.08, z - hz, x + hx, y, z + hz, M.lampBody, false);
    const gm = kind === 'off' ? M.lampOff : kind === 'flick' ? M.lampFlick : kind === 'red' ? M.alarm : kind === 'warm' ? M.lampWarm : M.lampOn;
    box(x - hx + 0.05, y - 0.1, z - hz + 0.04, x + hx - 0.05, y - 0.08, z + hz - 0.04, gm, false);
    const I = o.I ?? 0.8, Rr = o.R ?? 7.5;
    if (kind === 'on' || kind === 'warm') lamps.push({ x, y: y - 0.45, z, R: Rr, I, c: kind === 'warm' ? [1, 0.93, 0.8] : [0.97, 1, 0.96] });
    else if (kind === 'flick') lamps.push({ x, y: y - 0.45, z, R: Rr * 0.8, I: I * 0.55, c: [0.95, 1, 0.92] });
    else if (kind === 'red') lamps.push({ x, y: y - 0.45, z, R: 5.5, I: 0.9, c: [1, 0.12, 0.08] });
  }
  const addSpawn = (x, y, z) => spawns.push(new THREE.Vector3(x + O.x, y + O.y, z + O.z));

  // ================= BÚTOROK =================
  function chair(f, lx, lz, y, mat = M.chairBlue) {
    f.b(lx - 0.2, y + 0.42, lz - 0.2, lx + 0.2, y + 0.46, lz + 0.2, mat);
    f.b(lx - 0.2, y + 0.55, lz - 0.23, lx + 0.2, y + 0.85, lz - 0.2, mat);
    for (const sx of [-0.17, 0.17]) for (const sz of [-0.17, 0.17]) f.b(lx + sx - 0.015, y, lz + sz - 0.015, lx + sx + 0.015, y + 0.42, lz + sz + 0.015, M.metalDark);
    f.b(lx - 0.17, y + 0.46, lz - 0.215, lx - 0.14, y + 0.55, lz - 0.2, M.metalDark); f.b(lx + 0.14, y + 0.46, lz - 0.215, lx + 0.17, y + 0.55, lz - 0.2, M.metalDark);
  }
  function studentDesk(x, y, z, k, chMat) {   // két személyes pad + 2 szék (a diákok a k irányba néznek)
    const f = frame(x, z, k);
    f.b(-0.65, y + 0.7, -0.28, 0.65, y + 0.74, 0.28, M.deskTop);
    for (const sx of [-0.6, 0.6]) for (const sz of [-0.24, 0.24]) f.b(sx - 0.02, y, sz - 0.02, sx + 0.02, y + 0.7, sz + 0.02, M.metalDark);
    f.b(-0.62, y + 0.4, 0.22, 0.62, y + 0.68, 0.24, M.metalDark);
    f.b(-0.6, y + 0.58, -0.22, 0.6, y + 0.6, 0.22, M.metalDark);   // polc a lap alatt
    for (const cx of [-0.33, 0.33]) chair(f, cx, -0.6, y, chMat);
    if (R() < 0.35) f.b(-0.4 + R() * 0.5, y + 0.74, -0.12, -0.1 + R() * 0.5, y + 0.77, 0.12, [M.red, M.bluePlastic, M.green, M.yellow][(R() * 4) | 0]);
    f.c(-0.66, y, -0.85, 0.66, y + 0.76, 0.29);
  }
  function teacherDesk(x, y, z, k, globe = false) {
    const f = frame(x, z, k);
    f.b(-0.85, y + 0.72, -0.42, 0.85, y + 0.77, 0.42, M.wood);
    f.b(-0.82, y, -0.38, -0.4, y + 0.72, 0.38, M.woodDark);
    f.b(0.78, y, -0.38, 0.82, y + 0.72, 0.38, M.woodDark);
    f.b(-0.78, y + 0.2, 0.36, 0.78, y + 0.72, 0.38, M.woodDark);
    for (let i = 0; i < 3; i++) { f.b(-0.8, y + 0.06 + i * 0.22, -0.4, -0.42, y + 0.24 + i * 0.22, -0.385, M.wood); f.b(-0.66, y + 0.14 + i * 0.22, -0.415, -0.56, y + 0.16 + i * 0.22, -0.4, M.steel); }
    chair(f, 0.2, -0.75, y, M.woodDark);
    f.b(0.2, y + 0.77, -0.1, 0.55, y + 0.83, 0.15, M.paper);
    f.b(0.25, y + 0.83, -0.05, 0.5, y + 0.86, 0.1, M.red);
    if (globe) { f.cy(0.07, 0.04, -0.5, y + 0.77, 0, M.woodDark); f.cy(0.01, 0.12, -0.5, y + 0.81, 0, M.gold); f.m(new THREE.SphereGeometry(0.15, 14, 10), M.globe, -0.5, y + 1.07, 0); }
    f.c(-0.86, y, -1.0, 0.86, y + 0.78, 0.43);
  }
  function chalkboard(ax, k, c, y, side, seed) {
    const L0 = [['HÁZI FELADAT:', '45. OLDAL 1-6. FELADAT', '2x + 5 = 13   x = ?'], ['MA: TÖRTÉNELEM', 'TÉMAZÁRÓ PÉNTEKEN!', 'NE FUSS A FOLYOSÓN'], ['DOLGOZAT HOLNAP', 'a² + b² = c²', 'HIÁNYZÓK: -'], ['ÜGYELETES: ...', 'SZORZÓTÁBLA 7-ES', '7 x 8 = 56'], ['NYELVTAN', 'IGEKÖTŐK', 'MEG-, EL-, FEL-, LE-']];
    const lines = L0[seed % L0.length];
    wallPlane(ax, k, c, y + 1.55, 3.8, 1.4, side, M.chalkFrame, 0.03);
    wallPlane(ax, k, c, y + 1.55, 3.6, 1.2, side, texMat('chalk' + seed, () => chalkTex(lines, 300 + seed)), 0.04);
    wallPlane(ax, k, c, y + 0.84, 3.6, 0.04, side, M.chalkFrame, 0.1);
  }
  function clock(ax, k, c, y, side) {
    const g = new THREE.CylinderGeometry(0.2, 0.2, 0.05, 24); g.rotateX(Math.PI / 2); g.rotateY(Math.PI);
    const n = ax === 'x' ? [0, side] : [side, 0];
    const px = ax === 'x' ? c : k + side * (T / 2 + 0.03), pz = ax === 'x' ? k + side * (T / 2 + 0.03) : c;
    mesh(g, M.clock, px, y, pz, Math.atan2(n[0], n[1]) + Math.PI);
  }
  function cabinet(x, y, z, k, w = 1.6, h = 1.0, openIdx = -1, mat = M.woodDark) {   // fiókos szekrény
    const f = frame(x, z, k);
    f.b(-w / 2, y, -0.25, w / 2, y + h, 0.2, mat);
    const cols = Math.max(1, Math.round(w / 0.8)), rows = Math.max(2, Math.round(h / 0.3));
    let idx = 0;
    for (let ci = 0; ci < cols; ci++) for (let ri = 0; ri < rows; ri++, idx++) {
      const x0 = -w / 2 + 0.04 + ci * (w - 0.08) / cols, x1 = x0 + (w - 0.08) / cols - 0.04, y0 = y + 0.05 + ri * (h - 0.1) / rows, y1 = y0 + (h - 0.1) / rows - 0.04;
      const open = idx === openIdx || (openIdx === -2 && R() < 0.25);
      const dz = open ? 0.32 : 0;
      f.b(x0, y0, 0.2 + dz, x1, y1, 0.225 + dz, M.wood);
      f.b((x0 + x1) / 2 - 0.08, (y0 + y1) / 2 - 0.012, 0.225 + dz, (x0 + x1) / 2 + 0.08, (y0 + y1) / 2 + 0.012, 0.245 + dz, M.steel);
      if (open) { f.b(x0 + 0.02, y0, 0.2, x1 - 0.02, y0 + 0.02, 0.2 + dz, M.wood); f.b(x0 + 0.02, y0, -0.15, x0 + 0.04, y1 - 0.04, 0.2 + dz, M.wood); f.b(x1 - 0.04, y0, -0.15, x1 - 0.02, y1 - 0.04, 0.2 + dz, M.wood); f.b(x0 + 0.06, y0 + 0.02, -0.1, x1 - 0.06, y0 + 0.08, 0.15 + dz, M.paper); }
    }
    f.c(-w / 2, y, -0.25, w / 2, y + h, 0.25);
  }
  function lockers(ax, k, a0, a1, y, side) {   // szekrénysor a falnál
    const d0 = k + side * (T / 2), d1 = k + side * (T / 2 + 0.45);
    const B2 = (p0, q0, p1, q1, e0, e1, m, c, o) => ax === 'x' ? box(p0, q0, Math.min(e0, e1), p1, q1, Math.max(e0, e1), m, c, o) : box(Math.min(e0, e1), q0, p0, Math.max(e0, e1), q1, p1, m, c, o);
    B2(a0, y, a1, y + 1.9, d0, d1 - side * 0.02, M.metalDark, true);
    B2(a0, y, a1, y + 1.9, d1 - side * 0.02, d1, M.locker, false, { uvY0: true });
    B2(a0, y + 1.9, a1, y + 1.95, d0, d1, M.metalDark, false);
    // egy-két nyitott ajtó
    const n = Math.floor((a1 - a0) / 0.475);
    for (let i = 0; i < n; i++) if (R() < 0.08) {
      const a = a0 + i * 0.475 + 0.02, e = d1, f2 = d1 + side * 0.44;
      B2(a, y + 0.02, a + 0.44, y + 1.88, d1 - side * 0.03, d1 + side * 0.002, M.black, false);
      B2(a, y + 0.02, a + 0.025, y + 1.88, e, f2, M.locker, false);
    }
  }
  function bookshelf(x, y, z, k, len = 3.6, h = 2.2, two = true, bi = 0) {
    const f = frame(x, z, k);
    f.b(-len / 2, y, -0.22, len / 2, y + h, 0.22, M.woodDark, true);
    f.b(-len / 2 + 0.05, y + 0.05, 0.22, len / 2 - 0.05, y + h - 0.05, 0.235, M.books[bi % 3], false, { uvY0: true });
    if (two) f.b(-len / 2 + 0.05, y + 0.05, -0.235, len / 2 - 0.05, y + h - 0.05, -0.22, M.books[(bi + 1) % 3], false, { uvY0: true });
  }
  function vend(x, y, z, k, kind) {
    const f = frame(x, z, k);
    const bodyCol = kind === 'ital' ? M.red : kind === 'kave' ? M.woodDark : M.metalDark;
    f.b(-0.5, y, -0.4, 0.5, y + 1.85, 0.38, bodyCol, true);
    f.b(-0.48, y + 0.03, 0.38, 0.48, y + 1.82, 0.4, M.vend[kind], false);
    lamps.push({ ...(() => { const [wx, wz] = f.tr(0, 0.9); return { x: wx, z: wz }; })(), y: y + 1.2, R: 2.6, I: 0.55, c: kind === 'ital' ? [1, 0.75, 0.75] : [0.85, 0.95, 1] });
  }
  function bench(x, y, z, k, len = 2.0) {
    const f = frame(x, z, k);
    f.b(-len / 2, y + 0.42, -0.18, len / 2, y + 0.47, 0.18, M.wood);
    for (const sx of [-len / 2 + 0.15, len / 2 - 0.15]) f.b(sx - 0.03, y, -0.15, sx + 0.03, y + 0.42, 0.15, M.metalDark);
    f.c(-len / 2, y, -0.18, len / 2, y + 0.47, 0.18);
  }
  function plant(x, y, z, big = false) {
    const s = big ? 1.5 : 1;
    cyl(0.22 * s, 0.4 * s, x, y, z, M.pot, 10, 0.17 * s);
    mesh(new THREE.IcosahedronGeometry(0.38 * s, 0), M.plant, x, y + 0.75 * s, z, R() * 3);
    mesh(new THREE.IcosahedronGeometry(0.3 * s, 0), M.plant2, x + 0.12 * s, y + 1.05 * s, z - 0.08 * s, R() * 3);
    col(x - 0.22 * s, y, z - 0.22 * s, x + 0.22 * s, y + 0.4 * s, z + 0.22 * s);
  }
  function bin(x, y, z) { cyl(0.2, 0.55, x, y, z, M.metal, 12, 0.17); cyl(0.21, 0.04, x, y + 0.55, z, M.metalDark, 12); col(x - 0.2, y, z - 0.2, x + 0.2, y + 0.58, z + 0.2); }
  function extinguisher(ax, k, c, y, side) {
    const px = ax === 'x' ? c : k + side * (T / 2 + 0.1), pz = ax === 'x' ? k + side * (T / 2 + 0.1) : c;
    cyl(0.08, 0.45, px, y + 0.9, pz, M.red, 10); cyl(0.03, 0.08, px, y + 1.35, pz, M.black, 8);
    wallPlane(ax, k, c, y + 1.75, 0.25, 0.25, side, texMat('fire', () => plateTex('TŰZOLTÓ', '#c22020', '#ffffff')), 0.01);
  }
  function notice(ax, k, c, y, side, seed, w = 1.4) { wallPlane(ax, k, c, y + 1.55, w, w * 0.75, side, texMat('notice' + seed, () => noticeTex(seed)), 0.03); }
  const POSTERS = [['OLVASS!', 'A KÖNYV A BARÁTOD', '#2a6ab0', '#fff'], ['TISZTASÁG', 'MOSS KEZET!', '#3fa34a', '#fff'], ['FUTÓVERSENY', 'JÚNIUS 12.', '#e07a1f', '#fff'], ['NAPRENDSZER', 'BOLYGÓK', '#14213a', '#f2d77a'], ['MATEK', 'π = 3.14159...', '#f4f1e6', '#1d2a22'], ['CSEND!', 'KÖNYVTÁR', '#7a1f1f', '#fff'], ['SZAVALÓVERSENY', 'JELENTKEZZ!', '#7a3fd9', '#fff'], ['EGÉSZSÉGES', 'ÉTKEZÉS', '#f2c21a', '#1d2a22']];
  function poster(ax, k, c, y, side, i) { const p = POSTERS[i % POSTERS.length]; wallPlane(ax, k, c, y, 0.65, 0.9, side, texMat('poster' + i, () => posterTex(p[0], p[1], p[2], p[3], 400 + i)), 0.01); }
  function cafTable(x, y, z) {   // hosszú asztal a z mentén, két paddal
    box(x - 0.45, y + 0.72, z - 1.6, x + 0.45, y + 0.76, z + 1.6, M.deskTop, false);
    for (const sz of [-1.45, 1.45]) box(x - 0.05, y, z + sz - 0.05, x + 0.05, y + 0.72, z + sz + 0.05, M.metalDark, false);
    box(x - 0.4, y + 0.3, z - 1.45, x + 0.4, y + 0.34, z + 1.45, M.metalDark, false);
    for (const sx of [-0.85, 0.85]) { box(x + sx - 0.17, y + 0.43, z - 1.55, x + sx + 0.17, y + 0.47, z + 1.55, M.chairRed, false); for (const sz of [-1.3, 1.3]) box(x + sx - 0.03, y, z + sz - 0.1, x + sx + 0.03, y + 0.43, z + sz + 0.1, M.metalDark, false); }
    for (let i = 0; i < 4; i++) if (R() < 0.6) { const tz = z - 1.3 + R() * 2.6, tx = x + (R() < 0.5 ? -0.22 : 0.22); box(tx - 0.17, y + 0.76, tz - 0.12, tx + 0.17, y + 0.78, tz + 0.12, [M.orange, M.bluePlastic, M.steel][(R() * 3) | 0], false); }
    col(x - 1.05, y, z - 1.6, x + 1.05, y + 0.77, z + 1.6);
  }
  function hoop(x, z, dir) {   // kosárpalánk: dir = merre néz (+1: +z felé, -1: -z felé) – a vázlatod narancs gyűrű + fehér palánk modellje alapján
    const pz = z - dir * 1.2;
    box(x - 0.35, 0, pz - 0.35, x + 0.35, 0.6, pz + 0.35, M.matBlue, true);
    box(x - 0.08, 0, pz - 0.08, x + 0.08, 3.65, pz + 0.08, M.metalDark, true);
    box(x - 0.06, 3.5, Math.min(pz, z), x + 0.06, 3.6, Math.max(pz, z), M.metalDark, false);
    box(x - 0.9, 2.9, z - 0.03, x + 0.9, 3.95, z + 0.03, M.backboard, true);
    const rz = z + dir * 0.45;
    mesh(new THREE.TorusGeometry(0.23, 0.018, 8, 24), M.orange, x, 3.05, rz, 0, Math.PI / 2);
    box(x - 0.08, 3.0, Math.min(z, rz - dir * 0.2), x + 0.08, 3.04, Math.max(z, rz - dir * 0.2), M.orange, false);
    mesh(new THREE.CylinderGeometry(0.23, 0.15, 0.42, 14, 1, true), M.net, x, 2.83, rz);
    col(x - 0.25, 2.98, rz - 0.25, x + 0.25, 3.07, rz + 0.25);
  }
  function wallBars(x, z0, z1) {   // bordásfal (a nyugati falon, +x felé)
    const n = Math.round((z1 - z0) / 0.9);
    for (let i = 0; i <= n; i++) { const z = z0 + (z1 - z0) * i / n; box(x, 0, z - 0.04, x + 0.12, 2.8, z + 0.04, M.wood, false); }
    for (let yy = 0.2; yy < 2.8; yy += 0.25) box(x + 0.05, yy, z0, x + 0.1, yy + 0.04, z1, M.wood, false);
    col(x, 0, z0, x + 0.13, 2.8, z1);
  }

  // ================= SZINTEK, FALAK =================
  const G = 0, U = 3.6, TOP = 7.0;
  // --- padló (földszint) ---
  col(-0.5, -0.5, -0.5, 66.5, 0, 62.5);
  const fl = (x0, z0, x1, z1, m) => box(x0, -0.1, z0, x1, 0, z1, m, false);
  fl(0, 0, 22, 12, M.lino); fl(22, 0, 44, 12, M.labFloor); fl(44, 0, 66, 12, M.lino);
  fl(0, 12, 66, 16, M.terr); fl(0, 16, 18, 38, M.lino2); fl(0, 38, 18, 62, M.carpet);
  fl(18, 16, 22, 62, M.terr); fl(22, 16, 44, 38, M.terr); fl(22, 38, 44, 56, M.check); fl(22, 56, 44, 62, M.kitchenTile);
  fl(44, 16, 48, 62, M.terr); fl(48, 16, 66, 62, M.gymFloor);
  // --- emeleti födémek ---
  slab(0, 0, 22, 12, M.lino); slab(22, 8.5, 44, 12, M.metalFloor); slab(44, 0, 66, 12, M.lino2);
  slab(0, 12, 66, 16, M.terr); slab(0, 16, 18, 62, M.lino);
  slab(18, 16, 22, 51.5, M.terr); slab(18, 51.5, 20, 62, M.terr);
  slab(44, 16, 48, 51.5, M.terr); slab(44, 51.5, 46, 62, M.terr);
  slab(22, 38, 44, 62, M.ceil);
  // --- tető ---
  box(-0.2, TOP, -0.2, 66.2, TOP + 0.2, 62.2, M.ceil, true, { occ: true });

  // --- külső falak (teljes magasság) ---
  wall('x', 0, 0, 22, 0, TOP, M.wallG); wall('x', 0, 22, 44, 0, TOP, M.wallLab); wall('x', 0, 44, 66, 0, TOP, M.wallG);
  wall('z', 0, 0, 16, 0, TOP, M.wallG); wall('z', 0, 16, 38, 0, TOP, M.wallB); wall('z', 0, 38, 62, 0, TOP, M.wallLib);
  wall('x', 62, 0, 18, 0, TOP, M.wallLib); wall('x', 62, 18, 22, 0, TOP, M.wallG); wall('x', 62, 22, 44, 0, TOP, M.wallLab); wall('x', 62, 44, 48, 0, TOP, M.wallG); wall('x', 62, 48, 66, 0, TOP, M.wallGym);
  wall('z', 66, 0, 16, 0, TOP, M.wallG); wall('z', 66, 16, 62, 0, TOP, M.wallGym);
  // ablakok (éjszaka van kint)
  for (const x of [1.6, 9.4, 12.6, 20.4, 45.6, 53.4, 56.6, 64.4]) { win('x', 0, x, 1.9, 1.4, 1.5, 1); win('x', 0, x, U + 1.9, 1.4, 1.5, 1); }
  for (const x of [25.5, 29.5, 36.5, 40.5]) { win('x', 0, x, 1.9, 1.4, 1.5, 1); win('x', 0, x, 5.4, 1.4, 1.5, 1); }
  for (const z of [17.7, 25.3, 28.7, 36.3]) { win('z', 0, z, 1.9, 1.4, 1.5, 1); win('z', 0, z, U + 1.9, 1.4, 1.5, 1); }
  for (const z of [42, 47, 52, 57]) win('z', 0, z, 2.95, 1.4, 0.7, 1);
  for (const z of [41, 47, 53, 59]) win('z', 0, z, U + 1.9, 1.4, 1.5, 1);
  for (const x of [4, 9, 14]) win('x', 62, x, 2.95, 1.4, 0.7, -1);
  for (const x of [4.5, 13.5]) win('x', 62, x, U + 1.9, 1.4, 1.5, -1);
  win('x', 62, 20, 1.9, 1.4, 1.5, -1); win('x', 62, 20, U + 1.9, 1.4, 1.5, -1);
  for (const x of [26, 33, 40]) win('x', 62, x, 2.0, 1.4, 1.2, -1);
  win('x', 62, 46, 1.9, 1.4, 1.5, -1); win('x', 62, 46, U + 1.9, 1.4, 1.5, -1);
  for (const x of [51, 55, 59, 63]) win('x', 62, x, 5.4, 1.6, 1.4, -1);
  for (const z of [3, 9]) { win('z', 66, z, 1.9, 1.4, 1.5, -1); win('z', 66, z, U + 1.9, 1.4, 1.5, -1); }
  for (const z of [20, 26, 32, 38, 44, 50, 56]) win('z', 66, z, 5.4, 1.6, 1.4, -1);
  // vészkijárat a folyosó két végén (zárva)
  for (const [xk, sd] of [[0, 1], [66, -1]]) for (const yl of [G, U]) {
    // (v51) rendes, zárt dupla ajtó: keret, egymáshoz záródó szárnyak, középső záróléc, szárnyanként nyitórúd, zsanérok
    for (const s of [-1, 1]) {
      wallPlane('z', xk, 14 + s * 0.475, yl + 1.16, 0.94, 2.3, sd, M.door, 0.04);                     // szárny
      wallPlane('z', xk, 14 + s * 0.475, yl + 1.05, 0.74, 0.055, sd, M.steel, 0.035, 0.045);          // nyitórúd
      for (const e of [-1, 1]) wallPlane('z', xk, 14 + s * 0.475 + e * 0.37, yl + 1.05, 0.05, 0.11, sd, M.metalDark, 0.045, 0.04);   // tartók
      wallPlane('z', xk, 14 + s * 1.005, yl + 1.19, 0.12, 2.38, sd, M.metalDark, 0.07);                // ajtófélfa
      for (const hy of [0.3, 1.2, 2.05]) wallPlane('z', xk, 14 + s * 0.935, yl + hy, 0.025, 0.12, sd, M.steel, 0.02, 0.04);   // zsanér
    }
    wallPlane('z', xk, 14, yl + 2.42, 2.13, 0.12, sd, M.metalDark, 0.07);                              // szemöldökfa
    wallPlane('z', xk, 14, yl + 1.16, 0.014, 2.3, sd, M.metalDark, 0.012, 0.04);                       // középső záróléc
    wallPlane('z', xk, 14, yl + 0.012, 2.13, 0.024, sd, M.steel, 0.09);                                // küszöb
    wallPlane('z', xk, 14, yl + 2.66, 1.0, 0.26, sd, M.exitSign, 0.03);
  }

  // --- a déli sor és az A folyosó közti fal (z = 12) ---
  wall('x', 12, 0, 22, G, U, M.wallG, [{ c: 2.5, leaf: -1 }, { c: 8.5, leaf: -1 }, { c: 13.5, leaf: -1 }, { c: 19.5, leaf: -1 }]);
  wall('x', 12, 22, 44, G, U, M.wallLab, [{ c: 26, w: 2.4, h: 2.8, trim: false }, { c: 40, leaf: -1 }]);
  wall('x', 12, 22, 44, U, TOP, M.wallLab, [{ c: 33 }, { c: 25.5, w: 2.2, h: 1.3, y: 0.9, glass: true, trim: false }, { c: 29.5, w: 2.2, h: 1.3, y: 0.9, glass: true, trim: false }, { c: 37, w: 2.2, h: 1.3, y: 0.9, glass: true, trim: false }, { c: 41, w: 2.2, h: 1.3, y: 0.9, glass: true, trim: false }]);
  wall('x', 12, 44, 66, G, U, M.wallG, [{ c: 46.5, leaf: -1 }, { c: 52.5, leaf: -1 }, { c: 57.5, leaf: -1 }, { c: 63.5, leaf: -1 }]);
  wall('x', 12, 0, 22, U, TOP, M.wallB, [{ c: 2.5, leaf: -1 }, { c: 8.5, leaf: -1 }, { c: 13.5, leaf: -1 }, { c: 19.5, leaf: -1 }]);
  wall('x', 12, 44, 66, U, TOP, M.wallB, [{ c: 46.5, leaf: -1 }, { c: 52.5, leaf: -1 }, { c: 57.5, leaf: -1 }, { c: 63.5, leaf: -1 }]);
  // déli sor válaszfalai
  wall('z', 11, 0, 12, G, U, M.wallG, [{ c: 6, leaf: 1 }]); wall('z', 11, 0, 12, U, TOP, M.wallB, [{ c: 6, leaf: 1 }]);
  wall('z', 22, 0, 12, G, U, M.wallG, [{ c: 4, leaf: -1 }]); wall('z', 22, 0, 12, U, TOP, M.wallB);
  wall('z', 44, 0, 12, G, U, M.wallG, [{ c: 4, leaf: 1 }]); wall('z', 44, 0, 12, U, TOP, M.wallB);
  wall('z', 55, 0, 12, G, U, M.wallG, [{ c: 6, leaf: -1 }]); wall('z', 55, 0, 12, U, TOP, M.wallB, [{ c: 6, leaf: -1 }]);
  // labor belső burkolat (csempe a labor felőli oldalon)
  const vene = { t: 0.02, collide: false, trim: false, occ: false };
  wall('z', 22, 0, 12, G, TOP, M.wallLab, [{ c: 4 }], { ...vene, off: 0.11 });
  wall('z', 44, 0, 12, G, TOP, M.wallLab, [{ c: 4 }], { ...vene, off: -0.11 });

  // --- nyugati oszlop ---
  wall('x', 16, 0, 18, G, U, M.wallB, [{ c: 4, leaf: 1 }, { c: 15, leaf: 1 }]); wall('x', 16, 0, 18, U, TOP, M.wallB, [{ c: 15, leaf: 1 }]);
  wall('x', 27, 0, 18, G, U, M.wallB, [{ c: 15, leaf: 1 }]); wall('x', 27, 0, 18, U, TOP, M.wallY, [{ c: 15, leaf: 1 }]);
  wall('x', 38, 0, 18, G, U, M.wallLib, [{ c: 9, leaf: -1 }]); wall('x', 38, 0, 18, U, TOP, M.wallY, [{ c: 15, leaf: 1 }]);
  wall('x', 50, 0, 18, U, TOP, M.wallG, [{ c: 15, leaf: 1 }]);
  wall('z', 18, 16, 62, G, U, M.wallB, [{ c: 19, leaf: -1 }, { c: 24, leaf: -1 }, { c: 30, leaf: -1 }, { c: 35, leaf: -1 }, { c: 44, leaf: -1 }, { c: 56, leaf: -1 }]);
  wall('z', 18, 16, 62, U, TOP, M.wallG, [{ c: 19, leaf: -1 }, { c: 24, leaf: -1 }, { c: 30, leaf: -1 }, { c: 35, leaf: -1 }, { c: 41, leaf: -1 }, { c: 47, leaf: -1 }, { c: 53, leaf: -1 }, { c: 59, leaf: -1 }]);

  // --- B folyosó keleti oldala (aula / ebédlő) ---
  wall('z', 22, 16, 38, G, U, M.wallG, [{ c: 19, w: 2.4, h: 2.9, trim: false }, { c: 36.6, w: 2.4, h: 2.9, trim: false }]);
  wall('z', 22, 38, 62, G, U, M.wallG, [{ c: 42, leaf: 1 }, { c: 49, leaf: 1 }]);
  wall('z', 22, 38, 56, G, U, M.wallO, [{ c: 42 }, { c: 49 }], { ...vene, off: 0.11 });
  rail('z', 22, 16, 24.5, U); rail('z', 22, 26.5, 38, U);
  wall('z', 22, 38, 62, U, TOP, M.wallG);
  // --- C folyosó ---
  wall('z', 44, 16, 38, G, U, M.wallG, [{ c: 19, w: 2.4, h: 2.9, trim: false }, { c: 36.6, w: 2.4, h: 2.9, trim: false }]);
  wall('z', 44, 38, 62, G, U, M.wallG, [{ c: 42, leaf: -1 }, { c: 49, leaf: -1 }, { c: 59, leaf: -1 }]);
  wall('z', 44, 38, 56, G, U, M.wallO, [{ c: 42 }, { c: 49 }], { ...vene, off: -0.11 });
  rail('z', 44, 16, 24.5, U); rail('z', 44, 26.5, 38, U);
  wall('z', 44, 38, 62, U, TOP, M.wallG);
  // tornaterem nyugati fala (C folyosó keleti oldala) + erkély
  const gymW = [{ c: 22, w: 2.0, h: 2.6 }, { c: 34, w: 2.0, h: 2.6 }, { c: 46, w: 2.0, h: 2.6 }];
  wall('z', 48, 16, 62, G, U, M.wallG, gymW);
  wall('z', 48, 16, 62, G, U, M.wallGym, gymW, { ...vene, off: 0.11 }); wall('z', 48, 16, 20, U, TOP, M.wallGym, [], { ...vene, off: 0.11 }); wall('z', 48, 48, 62, U, TOP, M.wallGym, [], { ...vene, off: 0.11 });
  wall('z', 48, 16, 20, U, TOP, M.wallG); wall('z', 48, 48, 62, U, TOP, M.wallG);
  rail('z', 48, 20, 48, U);
  // tornaterem déli fala (az A folyosó felé)
  const gymS = [{ c: 52, w: 2.0, h: 2.6 }, { c: 62, w: 2.0, h: 2.6 }];
  wall('x', 16, 48, 66, G, U, M.wallG, gymS); wall('x', 16, 48, 66, U, TOP, M.wallG);
  wall('x', 16, 48, 66, G, TOP, M.wallGym, gymS, { ...vene, off: 0.11 });
  // --- aula ---
  for (const x of [26, 30.5, 35.5, 40]) box(x - 0.25, 0, 15.75, x + 0.25, U - 0.2, 16.25, M.pillar, true, { occ: true });
  rail('x', 16, 22, 44, U);
  const aulaN = [{ c: 28, w: 2.4, h: 2.6 }, { c: 38, w: 2.4, h: 2.6 }];
  wall('x', 38, 22, 44, G, U, M.wallG, aulaN); wall('x', 38, 22, 44, U, TOP, M.wallG);
  wall('x', 38, 22, 44, G, U, M.wallO, aulaN, { ...vene, off: 0.11 });
  // lépcsők az aulában (fel a karzatra)
  stairZ(22.12, 24.5, 35, 26.5, 0, U, M.terr); box(22.1, U - 0.2, 24.5, 24.5, U, 26.5, M.terr, true);   // (v59) nem lóg bele a falba
  rail('x', 24.5, 22, 24.5, U); rail('z', 24.5, 24.5, 26.5, U);
  stairZ(41.5, 43.88, 35, 26.5, 0, U, M.terr); box(41.5, U - 0.2, 24.5, 43.9, U, 26.5, M.terr, true);
  rail('x', 24.5, 41.5, 44, U); rail('z', 41.5, 24.5, 26.5, U);
  // lépcsők a B és C folyosó északi végén
  stairZ(20, 21.88, 51.5, 60, 0, U, M.terr); box(20, U - 0.2, 60, 21.9, U, 61.9, M.terr, true);
  rail('z', 20, 51.5, 60, U); rail('x', 51.5, 20, 22, U);
  stairZ(46.1, 47.88, 51.5, 60, 0, U, M.terr); box(46, U - 0.2, 60, 47.9, U, 61.9, M.terr, true);
  rail('z', 46, 51.5, 60, U); rail('x', 51.5, 46, 48, U);
  // --- labor galéria (a vázlatod emelete: korlát, gerenda, oszlopok) + lépcső ---
  rail('x', 8.5, 22, 32, U); rail('x', 8.5, 33.5, 44, U);
  box(22, U - 0.5, 8.35, 31.9, U - 0.2, 8.65, M.metalDark, false); box(33.6, U - 0.5, 8.35, 44, U - 0.2, 8.65, M.metalDark, false);
  for (const x of [26, 38]) { box(x - 0.2, 0, 8.4, x + 0.2, U - 0.5, 8.8, M.pillar, true); box(x - 0.21, 0, 8.39, x + 0.21, 0.5, 8.81, M.hazard, false); }
  stairZ(32, 33.5, 0.6, 8.5, 0, U, M.metalFloor);

  // ================= TERMEK =================
  // ---- tanterem (front: 'S' = a tábla a déli falon, 'W' = a nyugati falon) ----
  function classroom(o) {
    const { x0, z0, x1, z1, y } = o, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, seed = o.seed;
    let W, D, P, kFace, ax, wk, wc;
    if (o.front === 'S') { W = x1 - x0; D = z1 - z0; P = (a, b) => [cx + a, z0 + b]; kFace = 2; ax = 'x'; wk = z0; wc = cx; }
    else { W = z1 - z0; D = x1 - x0; P = (a, b) => [x0 + b, cz - a]; kFace = 3; ax = 'z'; wk = x0; wc = cz; }
    const kT = (kFace + 2) % 4, ceilY = y === G ? U - 0.2 : TOP;
    const kind = o.kind || 'tan';
    chalkboard(ax, wk, wc, y, 1, seed);
    clock(ax, wk, wc, y + 2.75, 1);
    { const [px, pz] = P(-W / 2 + 0.55, 0.6); plant(px, y, pz); }
    // a hátsó falnál fiókos szekrény (a két ajtó között)
    { const [px, pz] = P(0, D - 0.4); cabinet(px, y, pz, kFace, Math.min(2.0, W * 0.18), 1.0, -2); }
    { const [px, pz] = P(W / 2 - 0.4, D - 1.4); bin(px, y, pz); }
    // plakátok az oldalfalakon
    if (o.front === 'S') { poster('z', x0, z0 + 3, y + 1.7, 1, seed); poster('z', x1, z0 + 9, y + 1.7, -1, seed + 3); }
    else { poster('x', z0, x0 + 8, y + 1.7, 1, seed); poster('x', z1, x0 + 11, y + 1.7, -1, seed + 3); }
    if (kind === 'tan' || kind === 'kemia') {
      { const [px, pz] = P(-W / 4, 1.7); teacherDesk(px, y, pz, kT, seed % 2 === 0); }
      const nc = Math.floor((W - 4.4) / 2.1) + 1, nr = Math.min(5, Math.floor((D - 5.4) / 1.7) + 1), chM = [M.chairBlue, M.chairRed, M.chairGreen][seed % 3];
      for (let ri = 0; ri < nr; ri++) for (let ci = 0; ci < nc; ci++) {
        const a = -(nc - 1) * 2.1 / 2 + ci * 2.1, b = 3.1 + ri * 1.7, [px, pz] = P(a, b);
        if (kind === 'kemia') { if (ci % 2) continue; const [qx, qz] = P(a + 1.05, b); item('laborasztal', qx, y, qz, kFace * Math.PI / 2); const f = frame(qx, qz, kFace); f.c(-1.2, y, -0.5, 1.2, y + 0.78, 0.5); chair(f, -0.5, -0.8, y, chM); chair(f, 0.5, -0.8, y, chM); }
        else studentDesk(px, y, pz, kFace, chM);
      }
      if (kind === 'kemia') { if (o.front === 'S') wallPlane('z', x1, z0 + 2.7, y + 1.8, 2.0, 1.12, -1, M.periodic, 0.01); }   // (v51) a falon, nem az ajtó előtt (az ajtó z+6-nál van)
      { const [px, pz] = P(W / 4, 1.9); addSpawn(px, y, pz); }
    } else if (kind === 'rajz') {
      { const [px, pz] = P(-W / 4, 1.7); teacherDesk(px, y, pz, kT); }
      for (const [a, b] of [[-2.5, 4], [2.5, 4], [-2.5, 7.8], [2.5, 7.8]]) {
        const [px, pz] = P(a, b), f = frame(px, pz, kFace);
        f.b(-1.2, y + 0.72, -0.6, 1.2, y + 0.76, 0.6, M.deskTop); for (const sx of [-1.1, 1.1]) for (const sz of [-0.5, 0.5]) f.b(sx - 0.03, y, sz - 0.03, sx + 0.03, y + 0.72, sz + 0.03, M.metalDark);
        f.c(-1.2, y, -0.6, 1.2, y + 0.76, 0.6);
        for (const sx of [-0.7, 0, 0.7]) { f.cy(0.16, 0.05, sx, y + 0.5, -0.85, M.chairRed); f.cy(0.02, 0.5, sx, y, -0.85, M.metalDark); }
        decal(['chemY', 'chemP', 'chemG'][(R() * 3) | 0], 1, 0.6, px + (R() - 0.5), y + 0.77, pz + (R() - 0.5) * 0.6);
      }
      for (let i = 0; i < 3; i++) {   // festőállványok
        const [px, pz] = P(-W / 2 + 1.2 + i * 1.3, D - 1.6), f = frame(px, pz, kFace);
        f.b(-0.03, y, 0, 0.03, y + 1.7, 0.05, M.wood); f.b(-0.35, y, -0.3, -0.3, y + 1.6, -0.25, M.wood); f.b(0.3, y, -0.3, 0.35, y + 1.6, -0.25, M.wood);
        f.b(-0.4, y + 0.85, 0.05, 0.4, y + 0.88, 0.12, M.wood);
        f.b(-0.35, y + 0.9, 0.06, 0.35, y + 1.5, 0.08, texMat('canvas' + i, () => canvasPaintTex(500 + i)));
      }
      { const [px, pz] = P(W / 4, 1.9); addSpawn(px, y, pz); }
    } else if (kind === 'szgep') {
      { const [px, pz] = P(-W / 4, 1.7); teacherDesk(px, y, pz, kT); }
      for (const b of [3.4, 5.6, 7.8]) for (const a of [-2.4, 2.4]) {
        const [px, pz] = P(a, b); item('iroasztal', px, y, pz, ((kFace + 2) % 4) * Math.PI / 2, 0.8);
        const f = frame(px, pz, kFace); f.c(-0.98, y, -0.4, 0.98, y + 0.5, 0.4); chair(f, -0.4, -0.75, y, M.black); chair(f, 0.4, -0.75, y, M.black);
      }
      { const [px, pz] = P(0, 2.2); addSpawn(px, y, pz); }
    } else if (kind === 'tanari') {
      const [tx, tz] = P(0, D / 2 - 0.5);
      box(tx - 1.2, y + 0.72, tz - 2.2, tx + 1.2, y + 0.76, tz + 2.2, M.wood, false);
      box(tx - 1.0, y, tz - 2.0, tx + 1.0, y + 0.72, tz + 2.0, M.woodDark, false); col(tx - 1.2, y, tz - 2.2, tx + 1.2, y + 0.77, tz + 2.2);
      for (const sz of [-1.5, -0.5, 0.5, 1.5]) { chair(frame(tx - 1.55, tz + sz, 1), 0, 0, y, M.woodDark); chair(frame(tx + 1.55, tz + sz, 3), 0, 0, y, M.woodDark); }
      for (let i = 0; i < 6; i++) box(tx - 0.8 + R() * 1.4, y + 0.76, tz - 1.8 + R() * 3.4, tx - 0.5 + R() * 1.4, y + 0.79, tz - 1.5 + R() * 3.4, M.paper, false);
      { const [px, pz] = P(-W / 2 + 0.6, 2.5); vend(px, y, pz, 1, 'kave'); }
      { const [px, pz] = P(W / 2 - 0.45, 3.5); item('iratszekreny', px, y, pz, -Math.PI / 2); col(px - 0.3, y, pz - 0.45, px + 0.3, y + 1.3, pz + 0.45); }
      { const [px, pz] = P(W / 2 - 0.45, 4.6); item('iratszekreny', px, y, pz, -Math.PI / 2); col(px - 0.3, y, pz - 0.45, px + 0.3, y + 1.3, pz + 0.45); }
      { const [px, pz] = P(-W / 2 + 0.45, 9.5); cabinet(px, y, pz, 1, 1.6, 1.0, -2); }
      { const [px, pz] = P(2.5, 1.6); addSpawn(px, y, pz); }
    } else if (kind === 'enek') {
      { const [px, pz] = P(-W / 4 - 0.5, 1.4), f = frame(px, pz, kT); f.b(-0.75, y, -0.3, 0.75, y + 1.25, 0.3, M.black, true); f.b(-0.72, y + 0.72, 0.3, 0.72, y + 0.8, 0.55, M.keys); f.b(-0.75, y, 0.3, 0.75, y + 0.72, 0.32, M.black); chair(f, 0, 0.95, y, M.black); }
      for (let ri = 0; ri < 3; ri++) for (let ci = 0; ci < 6; ci++) { const a = -3.2 + ci * 1.3, b = 4 + ri * 1.8, [px, pz] = P(a, b), f = frame(px, pz, kFace); chair(f, 0, 0, y, M.chairRed); f.c(-0.22, y, -0.25, 0.22, y + 0.85, 0.22); }
      for (const a of [-2, 0, 2]) { const [px, pz] = P(a, 2.8); cyl(0.02, 1.1, px, y, pz, M.metalDark); box(px - 0.25, y + 1.1, pz - 0.05, px + 0.25, y + 1.4, pz + 0.05, M.metalDark, false); }
      { const [px, pz] = P(W / 4, 1.8); addSpawn(px, y, pz); }
    } else if (kind === 'szertar') {
      for (let i = 0; i < 3; i++) { const [px, pz] = P(-W / 2 + 0.3, 2.5 + i * 2.8); item('polc', px, y - 0.6, pz, 0, 1); box(px - 1.27, y, pz - 0.25, px - 1.22, y + 1.8, pz + 0.25, M.metalDark, false); box(px + 1.22, y, pz - 0.25, px + 1.27, y + 1.8, pz + 0.25, M.metalDark, false); col(px - 1.27, y, pz - 0.25, px + 1.27, y + 1.8, pz + 0.25); }
      for (const [a, b, id] of [[2.5, 4, 'ladaA'], [3.6, 4.2, 'ladaB'], [3.0, 6.5, 'ladaB'], [-1.5, 9.5, 'ladaA']]) { const [px, pz] = P(a, b); item(id, px, y, pz, R()); col(px - 0.55, y, pz - 0.55, px + 0.55, y + 1, pz + 0.55); }
      { const [px, pz] = P(W / 2 - 0.4, 8); cabinet(px, y, pz, 0, 1.6, 1.2, 1); }
      { const [px, pz] = P(-1, 6); box(px - 1, y, pz - 0.5, px + 1, y + 0.3, pz + 0.5, M.matBlue, true); box(px - 1, y + 0.3, pz - 0.5, px + 1, y + 0.6, pz + 0.5, M.matBlue, true); }
      { const [px, pz] = P(0, 2); addSpawn(px, y, pz); }
    }
    // lámpák
    for (let b = 2.2; b < D - 0.8; b += 3.4) for (const a of [-W / 4, W / 4]) { const [px, pz] = P(a, b); lamp(px, ceilY, pz, 'on', o.front === 'S' ? 'x' : 'z'); }
    // kosz, papírok
    for (let i = 0; i < 3; i++) { const [px, pz] = P((R() - 0.5) * (W - 2), 1 + R() * (D - 2)); decal(R() < 0.5 ? 'paper' : 'paperT', (R() * 3) | 0, 0.32, px, y + 0.006 + i * 0.001, pz); }
    { const [px, pz] = P((R() - 0.5) * (W - 3), 2 + R() * (D - 4)); decal('dirt', (R() * 3) | 0, 1.6, px, y + 0.004, pz); }
    if (R() < 0.5) { const [px, pz] = P(W / 2 - 0.3, D - 0.5); decal('mold', (R() * 2) | 0, 1.0, px, y + 0.003, pz); }
  }
  // névtáblák az ajtók fölött (folyosó felőli oldalon)
  const signDoor = (text, ax, k, c, y, side) => plate(text, ax, k, c, y + 2.72, side, 1.1);

  // déli sor
  classroom({ x0: 0, z0: 0, x1: 11, z1: 12, y: G, front: 'S', seed: 1 });
  classroom({ x0: 11, z0: 0, x1: 22, z1: 12, y: G, front: 'S', seed: 2 });
  classroom({ x0: 44, z0: 0, x1: 55, z1: 12, y: G, front: 'S', seed: 3, kind: 'kemia' });
  classroom({ x0: 55, z0: 0, x1: 66, z1: 12, y: G, front: 'S', seed: 4 });
  classroom({ x0: 0, z0: 0, x1: 11, z1: 12, y: U, front: 'S', seed: 5 });
  classroom({ x0: 11, z0: 0, x1: 22, z1: 12, y: U, front: 'S', seed: 6, kind: 'rajz' });
  classroom({ x0: 44, z0: 0, x1: 55, z1: 12, y: U, front: 'S', seed: 7, kind: 'szgep' });
  classroom({ x0: 55, z0: 0, x1: 66, z1: 12, y: U, front: 'S', seed: 8, kind: 'tanari' });
  for (const [t, x, y] of [['1. TANTEREM', 2.5, G], ['1. TANTEREM', 8.5, G], ['2. TANTEREM', 13.5, G], ['2. TANTEREM', 19.5, G], ['KÉMIA', 46.5, G], ['KÉMIA', 52.5, G], ['3. TANTEREM', 57.5, G], ['3. TANTEREM', 63.5, G],
    ['6. TANTEREM', 2.5, U], ['6. TANTEREM', 8.5, U], ['RAJZTEREM', 13.5, U], ['RAJZTEREM', 19.5, U], ['SZÁMÍTÓGÉPTEREM', 46.5, U], ['SZÁMÍTÓGÉPTEREM', 52.5, U], ['TANÁRI', 57.5, U], ['TANÁRI', 63.5, U], ['LABOR – GALÉRIA', 33, U]]) signDoor(t, 'x', 12, x, y, 1);
  // nyugati oszlop
  classroom({ x0: 0, z0: 16, x1: 18, z1: 27, y: G, front: 'W', seed: 9 });
  classroom({ x0: 0, z0: 27, x1: 18, z1: 38, y: G, front: 'W', seed: 10 });
  classroom({ x0: 0, z0: 16, x1: 18, z1: 27, y: U, front: 'W', seed: 11 });
  classroom({ x0: 0, z0: 27, x1: 18, z1: 38, y: U, front: 'W', seed: 12, kind: 'enek' });
  classroom({ x0: 0, z0: 38, x1: 18, z1: 50, y: U, front: 'W', seed: 13 });
  classroom({ x0: 0, z0: 50, x1: 18, z1: 62, y: U, front: 'W', seed: 14, kind: 'szertar' });
  for (const [t, z, y] of [['4. TANTEREM', 19, G], ['4. TANTEREM', 24, G], ['5. TANTEREM', 30, G], ['5. TANTEREM', 35, G], ['KÖNYVTÁR', 44, G], ['KÖNYVTÁR', 56, G],
    ['7. TANTEREM', 19, U], ['7. TANTEREM', 24, U], ['ÉNEKTEREM', 30, U], ['ÉNEKTEREM', 35, U], ['8. TANTEREM', 41, U], ['8. TANTEREM', 47, U], ['SZERTÁR', 53, U], ['SZERTÁR', 59, U]]) signDoor(t, 'z', 18, z, y, 1);
  signDoor('4. TANTEREM', 'x', 16, 4, G, -1); signDoor('4. TANTEREM', 'x', 16, 15, G, -1); signDoor('7. TANTEREM', 'x', 16, 15, U, -1);

  // ---- LABOR (itt történt a baleset: vér, vegyszer, riasztás) ----
  {
    const y = G;
    for (const [x, z] of [[26.8, 2.2], [26.8, 5.4], [38.7, 2.2], [38.7, 5.4]]) { item('laborasztal', x, y, z, 0); col(x - 1.2, y, z - 0.5, x + 1.2, y + 0.78, z + 0.5); }
    // a vázlatod ládái
    item('ladaA', 42.6, y, 10.6, 0.2); col(42.05, y, 10.05, 43.15, y + 1, 11.15);
    item('ladaB', 41.4, y, 10.9, 0); col(40.9, y, 10.4, 41.9, y + 1, 11.4);
    item('ladaC', 43.2, y, 9.2, -0.3); col(42.6, y, 8.6, 43.8, y + 2, 9.8);
    item('ladaA', 42.6, y + 1, 10.6, -0.1);
    for (const [x, z] of [[23.2, 10.6], [23.95, 10.95], [23.3, 11.4]]) { item('hordo', x, y, z, R() * 6); col(x - 0.3, y, z - 0.3, x + 0.3, y + 0.9, z + 0.3); }
    for (const [x, z, broken] of [[30, 1.3, false], [36, 1.3, true]]) {
      if (!broken) item('tartaly', x, y, z, 0);
      else { cyl(0.62, 0.25, x, y, z, M.metalDark, 20); cyl(0.62, 0.25, x, y + 2.53, z, M.metalDark, 20); cyl(0.55, 0.7, x, y + 0.25, z, M.glass, 20); decal('puddle', 0, 2.4, x, y + 0.008, z + 1.0); decal('chemG', 1, 1.6, x + 0.6, y + 0.01, z + 1.3); decal('chemG', 2, 1.2, x - 0.8, y + 0.011, z + 0.8); }
      col(x - 0.6, y, z - 0.6, x + 0.6, y + 2.8, z + 0.6);
    }
    item('iratszekreny', 29.5, y, 11.55, Math.PI); col(29.05, y, 11.25, 29.95, y + 1.3, 11.9);
    item('iratszekreny', 30.5, y, 11.55, Math.PI); col(30.05, y, 11.25, 30.95, y + 1.3, 11.9);
    item('polc', 27.5, y, 0.35, 0); item('polc', 34, y, 0.35, 0);
    item('gepterem', 43.45, y, 7.4, -Math.PI / 2); col(43.05, y, 7.0, 43.9, y + 2, 7.8);
    item('gepterem', 43.45, y, 6.5, -Math.PI / 2); col(43.05, y, 6.1, 43.9, y + 2, 6.9);
    // vegyi fülke
    box(22.2, y, 0.15, 24.4, y + 0.9, 0.95, M.steel, true); box(22.2, y + 0.9, 0.15, 24.4, y + 2.3, 0.2, M.metalDark, false);
    box(22.2, y + 2.3, 0.15, 24.4, y + 2.6, 0.95, M.steel, false); box(22.25, y + 0.95, 0.9, 24.35, y + 2.25, 0.93, M.glass, false);
    for (const [x, z] of [[27.6, 2.2], [38.2, 5.4], [26.3, 5.6]]) item('lombik', x, y + 0.74, z, 0);
    item('papirok', 28.5, y, 7.2, 0.3); item('papirok', 36.5, y, 3.8, 1.2); item('papirok', 33, U, 10.2, 2);
    item('kabel', 31, y, 6.8, 0.4); item('kabel', 40.5, y, 8.2, 1.9);
    item('tabla_nuk', 31.3, y + 1.5, 0.12, 0, 1, { text: ['VESZÉLY', 'NUKLEÁRIS SUGÁR-\nFERTŐZŐ ANYAG'] });
    item('tabla_bio', 38.4, y + 1.5, 0.12, 0);
    item('tabla_grox', 22.13, y + 1.4, 9.8, Math.PI / 2);
    item('tabla_tilos', 24.0, y + 1.3, 12.12, 0);
    item('tabla_tilos', 28.2, y + 1.3, 11.88, Math.PI);
    item('szellozo', 42.6, y + 2.6, 0.12, 0); item('szellozo', 43.86, y + 5.5, 4, -Math.PI / 2);
    item('gomb', 27.6, y + 1.1, 12.1, 0); item('gomb', 24.4, y + 1.1, 11.9, Math.PI);
    // beragadt biztonsági ajtó (félig leszakadt, alatta át lehet menni)
    for (const sd of [-1, 1]) { const zz = 12 + sd * 0.13; box(24.6, 0, zz - 0.04, 24.8, 2.8, zz + 0.04, M.hazard, false); box(27.2, 0, zz - 0.04, 27.4, 2.8, zz + 0.04, M.hazard, false); box(24.6, 2.8, zz - 0.04, 27.4, 3.0, zz + 0.04, M.hazard, false); }
    box(24.85, 2.0, 11.95, 27.15, 2.8, 12.05, M.metal, true);
    box(24.85, 1.97, 11.94, 27.15, 2.02, 12.06, M.hazard, false);
    decal('hand', 1, 0.6, 25.6, 1.75, 11.88, [0, -1], 0.2); decal('hand', 2, 0.55, 26.4, 1.4, 11.88, [0, -1], -0.4);
    // riasztó lámpák (pulzálnak)
    for (const [x, yy, z, nx, nz] of [[26, 3.15, 11.88, 0, -1], [40, 3.15, 11.88, 0, -1], [33, 6.2, 0.12, 0, 1], [22.12, 5.5, 6, 1, 0], [43.88, 5.5, 2, -1, 0]]) {
      if (nz) { box(x - 0.25, yy - 0.25, z, x + 0.25, yy + 0.25, z + nz * 0.12, M.metalDark, false); box(x - 0.19, yy - 0.19, z + nz * 0.12, x + 0.19, yy + 0.19, z + nz * 0.16, M.alarm, false); }
      else { box(x, yy - 0.25, z - 0.25, x + nx * 0.12, yy + 0.25, z + 0.25, M.metalDark, false); box(x + nx * 0.12, yy - 0.19, z - 0.19, x + nx * 0.16, yy + 0.19, z + 0.19, M.alarm, false); }
      lamps.push({ x: x + nx * 0.5, y: yy, z: z + nz * 0.5, R: 5.5, I: 0.9, c: [1, 0.12, 0.08] });
    }
    // lámpák: kevés ég, egy villog, egy kiégett
    lamp(28, 6.2, 4, 'flick', 'x', { hang: TOP, R: 8, I: 0.8 }); lamp(38, 6.2, 4, 'off', 'x', { hang: TOP }); lamp(33, 6.2, 6.5, 'on', 'x', { hang: TOP, R: 7, I: 0.5 });
    lamp(27, U - 0.2, 10.3, 'off'); lamp(34, U - 0.2, 10.3, 'flick', 'x', { R: 5, I: 0.6 }); lamp(41, U - 0.2, 10.3, 'red');
    // sárga-fekete csíkok a padlón
    box(24.6, 0.001, 11.3, 27.4, 0.012, 11.75, M.hazard, false); box(22.3, 0.001, 3.2, 22.75, 0.012, 4.8, M.hazard, false); box(43.25, 0.001, 3.2, 43.7, 0.012, 4.8, M.hazard, false);
    box(29.2, 0.001, 0.2, 30.8, 0.012, 0.32, M.hazard, false);
    // VÉR + VEGYSZER (csak itt!)
    const fy = (i) => y + 0.008 + i * 0.0007;
    let di = 0;
    for (const [x, z, s] of [[26.2, 3.8, 1.2], [27.9, 4.1, 0.9], [25.4, 7.2, 1.0], [33.6, 4.6, 1.3], [37.2, 7.4, 0.8], [39.9, 3.6, 1.1], [30.2, 9.6, 0.9], [36.0, 10.8, 1.0]]) decal('blood', (di++) % 3, s, x, fy(di), z);
    for (const [x, z, rot] of [[26.0, 9.4, Math.PI / 2], [26.0, 7.3, Math.PI / 2], [26.1, 5.0, 1.35], [27.5, 3.2, 0.6]]) decal('trail', (di++) % 3, 1.3, x, fy(di), z, null, rot);
    for (const [x, z] of [[33.4, 2.6], [24.4, 2.4], [40.4, 9.2], [31.2, 7.9]]) decal('smear', (di++) % 2, 1.0, x, fy(di), z);
    for (const [x, z, k] of [[28.6, 1.6, 'chemG'], [37.6, 6.6, 'chemY'], [39.8, 1.4, 'chemP'], [24.1, 9.6, 'chemY'], [41.8, 6.9, 'chemG']]) decal(k, (di++) % 3, 1.3, x, fy(di), z);
    for (const [x, z] of [[28.8, 6.2], [36.4, 2.8], [34.6, 9.8], [24.8, 4.5], [38.6, 9.1], [31.6, 3.3]]) decal('paperB', (di++) % 3, 0.32, x, fy(di), z);
    decal('puddle', 1, 1.6, 31.2, fy(di++), 5.6);
    // falakon
    decal('blood', 0, 1.1, 22.14, 1.6, 2.0, [1, 0]); decal('hand', 2, 0.7, 22.14, 1.2, 7.1, [1, 0], 0.3);
    decal('smear', 1, 1.2, 43.86, 1.1, 8.8, [-1, 0], 0.1); decal('scratch', 0, 1.0, 43.86, 1.7, 1.2, [-1, 0], 0);
    decal('blood', 1, 1.0, 39.0, 0.8, 0.12, [0, 1]); decal('scratch', 1, 1.1, 42.0, 1.4, 0.12, [0, 1], 0.1);
    decal('mold', 0, 1.6, 22.14, 6.0, 11.0, [1, 0]); decal('mold', 1, 1.4, 43.86, 0.6, 11.2, [-1, 0]);
    decal('stain', 2, 1.3, 38.0, 4.6, 0.12, [0, 1], 0); decal('stain', 0, 1.2, 24.0, 5.0, 0.12, [0, 1], 0);
    decal('blood', 2, 0.8, 36.0, 1.3, 11.88, [0, -1]); decal('hand', 0, 0.6, 40.9, 1.5, 11.88, [0, -1], -0.2);
    // galéria
    decal('blood', 0, 0.9, 29.0, U + 0.008, 10.4); decal('trail', 1, 1.2, 30.6, U + 0.009, 10.2, null, 0); decal('smear', 0, 0.9, 40.2, U + 0.01, 9.6);
    addSpawn(34.5, y, 10.2); addSpawn(24.2, y, 6.8); addSpawn(36.5, U, 10.4);
  }

  // ---- KÖNYVTÁR ----
  {
    const y = G;
    for (let z = 39.1; z < 60.5; z += 3.7) bookshelf(0.33, y, z + 1.75, 1, 3.5, 2.3, false, (z * 3) | 0);
    for (const x of [2.2, 5.9, 9.6, 13.3]) bookshelf(x + 1.75, y, 61.67, 2, 3.5, 2.3, false, (x * 7) | 0);
    for (const z of [41.5, 44.5, 47.5, 50.5]) for (const x of [3.3, 7.3]) bookshelf(x, y, z, 0, 3.6, 2.2, true, (z + x) | 0);
    // olvasó asztalok
    for (const z of [41, 45.2, 49.4]) {
      box(13, y + 0.72, z - 0.5, 15, y + 0.76, z + 0.5, M.wood, false); box(13.1, y, z - 0.4, 14.9, y + 0.72, z - 0.36, M.woodDark, false); box(13.1, y, z + 0.36, 14.9, y + 0.72, z + 0.4, M.woodDark, false);
      col(13, y, z - 0.5, 15, y + 0.77, z + 0.5);
      for (const sx of [-0.5, 0.5]) { chair(frame(14 + sx, z - 0.85, 0), 0, 0, y, M.woodDark); chair(frame(14 + sx, z + 0.85, 2), 0, 0, y, M.woodDark); }
      cyl(0.06, 0.02, 14, y + 0.76, z, M.gold); cyl(0.01, 0.3, 14, y + 0.78, z, M.gold); box(13.8, y + 1.06, z - 0.08, 14.2, y + 1.14, z + 0.08, M.shade, false); box(13.82, y + 1.04, z - 0.06, 14.18, y + 1.06, z + 0.06, M.bankerGlow, false);
      lamps.push({ x: 14, y: y + 1.0, z, R: 2.2, I: 0.4, c: [1, 0.9, 0.6] });
    }
    mesh(new THREE.PlaneGeometry(5.5, 11), M.rug, 14, y + 0.004, 45.2, 0, -Math.PI / 2);
    // könyvtáros pult
    box(12.6, y, 52.3, 13.2, y + 1.05, 55.7, M.woodDark, true); box(12.5, y + 1.05, 52.2, 13.3, y + 1.1, 55.8, M.wood, false);
    box(10.8, y, 55.1, 12.6, y + 1.05, 55.7, M.woodDark, true); box(10.7, y + 1.05, 55.0, 12.6, y + 1.1, 55.8, M.wood, false);
    chair(frame(11.8, 53.8, 1), 0, 0, y, M.woodDark);
    box(12.7, y + 1.1, 53.2, 13.1, y + 1.2, 53.9, M.paper, false); box(12.75, y + 1.1, 54.6, 13.05, y + 1.4, 55.0, M.red, false);
    plate('CSEND!', 'z', 18, 50, y + 2.2, -1, 1.2, '#7a1f1f', '#ffffff');
    // cédulakatalógus (sok kis fiók, pár nyitva)
    for (const x of [3, 5.6]) {
      const f = frame(x, 56.5, 0);
      f.b(-1.0, y, -0.3, 1.0, y + 1.3, 0.3, M.wood, true);
      for (let r2 = 0; r2 < 6; r2++) for (let c2 = 0; c2 < 6; c2++) {
        const open = R() < 0.12, dz = open ? 0.25 : 0, x0 = -0.95 + c2 * 0.32, y0 = y + 0.08 + r2 * 0.2;
        f.b(x0, y0, 0.3 + dz, x0 + 0.29, y0 + 0.17, 0.32 + dz, M.woodDark); f.b(x0 + 0.1, y0 + 0.07, 0.32 + dz, x0 + 0.19, y0 + 0.1, 0.34 + dz, M.gold);
        if (open) { f.b(x0 + 0.02, y0, 0.0, x0 + 0.27, y0 + 0.02, 0.3 + dz, M.woodDark); f.b(x0 + 0.04, y0 + 0.02, 0.05, x0 + 0.25, y0 + 0.14, 0.28 + dz, M.paper); }
      }
    }
    // földgömb, fotelek, létra, növények
    cyl(0.25, 0.05, 9.5, y, 55, M.woodDark); cyl(0.03, 0.75, 9.5, y + 0.05, 55, M.woodDark); mesh(new THREE.SphereGeometry(0.4, 20, 14), M.globe, 9.5, y + 1.15, 55, 0.4); col(9.2, y, 54.7, 9.8, y + 1.5, 55.3);
    for (const x of [8.5, 12]) { const f = frame(x, 59.8, 2); f.b(-0.45, y, -0.4, 0.45, y + 0.45, 0.4, M.chairRed, true); f.b(-0.45, y + 0.45, -0.4, 0.45, y + 0.95, -0.25, M.chairRed); f.b(-0.45, y + 0.45, -0.4, -0.33, y + 0.65, 0.4, M.chairRed); f.b(0.33, y + 0.45, -0.4, 0.45, y + 0.65, 0.4, M.chairRed); }
    { const f = frame(7.6, 51.1, 0); f.b(-0.25, y, 0, -0.2, y + 2.4, 0.04, M.wood); f.b(0.2, y, 0, 0.25, y + 2.4, 0.04, M.wood); for (let k = 0.3; k < 2.4; k += 0.3) f.b(-0.2, y + k, 0, 0.2, y + k + 0.04, 0.04, M.wood); }
    plant(16.9, y, 39.2, true); plant(16.9, y, 60.8); plant(1.2, y, 38.8);
    poster('z', 18, 46.8, y + 1.7, -1, 0); poster('x', 38, 12, y + 1.8, 1, 5);
    for (const z of [41, 46, 51, 56]) for (const x of [4.5, 13.5]) lamp(x, U - 0.2, z, 'warm', 'z', { I: 0.75 });
    lamp(9, U - 0.2, 59.5, 'warm', 'x', { I: 0.7 });
    decal('paper', 0, 0.32, 10.6, y + 0.006, 46); decal('paperT', 1, 0.32, 11.8, y + 0.007, 52); decal('dirt', 1, 1.4, 4.5, y + 0.005, 53.6);
    addSpawn(11.5, y, 39.6); addSpawn(3.8, y, 54.0); addSpawn(15.5, y, 58.5);
  }

  // ---- AULA (iskolai központ) ----
  {
    const y = G;
    // porta
    { const f = frame(38, 21.7, 2); f.b(-1.6, y, -0.4, 1.6, y + 1.1, 0.4, M.wood, true); f.b(-1.7, y + 1.1, -0.5, 1.7, y + 1.15, 0.5, M.woodDark); chair(f, 0.4, -0.9, y, M.black); }
    box(38.8, y + 1.15, 21.5, 39.5, y + 1.6, 21.6, M.black, false); box(38.85, y + 1.2, 21.48, 39.45, y + 1.55, 21.5, BM({ color: 0x1d4a2a }), false);
    lamps.push({ x: 39.1, y: y + 1.4, z: 21.2, R: 1.6, I: 0.3, c: [0.5, 1, 0.6] });
    plate('PORTA', 'x', 21.4, 38, y + 1.45, -1, 0.9);
    // nagy növényláda fával (a karzat magasságáig)
    cyl(1.3, 0.5, 33, y, 29, M.pillar, 20); cyl(1.2, 0.02, 33, y + 0.5, 29, M.woodDark, 20);
    cyl(0.12, 3.6, 33, y + 0.5, 29, M.woodDark, 8, 0.18);
    for (const [dx, dy, dz, s] of [[0, 4.4, 0, 1.3], [0.7, 3.8, 0.3, 0.9], [-0.6, 3.9, -0.4, 1.0], [0.2, 5.0, -0.5, 0.8], [-0.3, 3.4, 0.6, 0.8]]) mesh(new THREE.IcosahedronGeometry(s, 0), dy > 4 ? M.plant : M.plant2, 33 + dx, y + dy, 29 + dz, R() * 3);
    col(31.7, y, 27.7, 34.3, y + 0.5, 30.3); col(32.85, y, 28.85, 33.15, y + 4, 29.15);
    for (const [x, z, k] of [[33, 26.9, 0], [33, 31.1, 2], [30.9, 29, 3], [35.1, 29, 1]]) bench(x, y, z, k, 1.8);
    // padló embléma
    mesh(new THREE.PlaneGeometry(3.2, 3.2), M.emblem, 33, y + 0.003, 21.5, Math.PI, -Math.PI / 2);
    // vitrin kupákkal + automaták az ebédlő fala előtt
    { box(30.3, y, 37.4, 32.7, y + 0.9, 37.9, M.woodDark, true); box(30.3, y + 0.9, 37.4, 32.7, y + 2.1, 37.42, M.glass, false); box(30.3, y + 0.9, 37.8, 32.7, y + 2.1, 37.9, M.woodDark, false); box(30.3, y + 2.1, 37.4, 32.7, y + 2.2, 37.9, M.woodDark, false);
      box(30.32, y + 1.45, 37.45, 32.68, y + 1.48, 37.85, M.glass, false);
      for (let i = 0; i < 5; i++) { const x = 30.6 + i * 0.47, yy = y + 0.9 + (i % 2) * 0.58; cyl(0.05, 0.05, x, yy, 37.65, M.gold, 8); cyl(0.02, 0.12, x, yy + 0.05, 37.65, M.gold, 6); cyl(0.09, 0.18, x, yy + 0.17, 37.65, M.gold, 10, 0.05); }
      col(30.3, y, 37.4, 32.7, y + 2.2, 37.9); }
    vend(33.5, y, 37.45, 2, 'ital'); vend(34.6, y, 37.45, 2, 'snack'); vend(35.7, y, 37.45, 2, 'ital');
    // hirdetőtáblák, transzparens, óra
    notice('z', 22, 22.5, y, 1, 601); notice('z', 44, 22.5, y, -1, 602);
    wallPlane('x', 38, 33, U + 1.7, 9, 1.7, -1, M.banner, 0.03);
    clock('x', 38, 33, U + 3.0, -1);
    plant(23, y, 17, true); plant(43, y, 17, true); bin(25.2, y, 37.2); bin(40.9, y, 37.2);
    bench(23.1, y, 22, 1, 2.2); bench(42.9, y, 22, 3, 2.2);
    // lámpák (magas tér: lelógó lámpák) + karzat alatti lámpák
    for (const x of [27, 33, 39]) for (const z of [20, 26, 33]) lamp(x, 6.3, z, 'on', 'x', { hang: TOP, R: 10, I: 1.0 });
    decal('dirt', 0, 2.0, 27, y + 0.004, 33); decal('paper', 2, 0.32, 36.5, y + 0.006, 24.5); decal('scratch', 2, 0.8, 22.12, 1.0, 31, [1, 0]);
    addSpawn(27.5, y, 31.5); addSpawn(38.5, y, 31.5); addSpawn(30, y, 19.5);
  }

  // ---- EBÉDLŐ + KONYHA ----
  {
    const y = G;
    for (const x of [25.5, 30.2, 35.8, 40.5]) for (const z of [42.6, 48.4]) cafTable(x, y, z);
    // tálaló pult
    box(24, y, 53.6, 41.5, y + 0.92, 54.4, M.steel, true); box(23.95, y + 0.92, 53.55, 41.55, y + 0.96, 54.45, M.metal, false);
    box(24, y + 0.96, 53.95, 41.5, y + 1.0, 54.05, M.metalDark, false);
    for (let x = 24.6; x < 41.4; x += 2.2) { box(x - 0.02, y + 0.96, 53.98, x + 0.02, y + 1.55, 54.02, M.metalDark, false); }
    box(24, y + 1.5, 53.7, 41.5, y + 1.53, 54.1, M.glass, false);
    for (let x = 25, i = 0; x < 41; x += 1.15, i++) { box(x - 0.45, y + 0.96, 54.05, x + 0.45, y + 1.04, 54.35, M.steel, false); box(x - 0.42, y + 1.04, 54.08, x + 0.42, y + 1.06, 54.32, [M.orange, M.yellow, M.pot, M.green, M.white][i % 5], false); }
    box(23.4, y + 0.92, 53.3, 23.95, y + 0.94, 54.4, M.metal, false); for (let i = 0; i < 8; i++) box(23.45, y + 0.94 + i * 0.03, 53.4, 23.9, y + 0.96 + i * 0.03, 54.3, M.bluePlastic, false);
    box(30, y + 2.55, 53.95, 36, y + 3.3, 54.05, M.menu, false); box(31, y + 3.3, 53.98, 31.03, U - 0.2, 54.02, M.metalDark, false); box(35, y + 3.3, 53.98, 35.03, U - 0.2, 54.02, M.metalDark, false);
    // konyha
    for (const x of [24.4, 26.2]) { box(x - 0.85, y, 61.0, x + 0.85, y + 0.9, 61.9, M.steel, true); box(x - 0.85, y + 0.9, 61.0, x + 0.85, y + 0.93, 61.9, M.black, false); for (const dx of [-0.4, 0.4]) { cyl(0.2, 0.02, x + dx, y + 0.93, 61.45, M.metalDark, 12); } cyl(0.24, 0.35, x - 0.4, y + 0.95, 61.45, M.metal, 14); }
    box(27.5, y, 61.0, 29.5, y + 0.9, 61.9, M.steel, true); box(27.8, y + 0.85, 61.15, 29.2, y + 0.91, 61.75, M.metalDark, false);
    for (const x of [30.6, 31.8]) { box(x - 0.55, y, 61.1, x + 0.55, y + 2.0, 61.9, M.white, true); box(x + 0.35, y + 0.9, 61.08, x + 0.42, y + 1.5, 61.1, M.steel, false); }
    for (const x of [34, 36.2]) { box(x - 1.0, y, 61.5, x + 1.0, y + 1.8, 61.9, M.metal, true); for (const sy of [0.6, 1.2]) { box(x - 1.0, y + sy, 61.1, x + 1.0, y + sy + 0.03, 61.9, M.metalDark, false); cyl(0.18, 0.3, x - 0.5, y + sy + 0.03, 61.5, M.steel, 12); cyl(0.14, 0.25, x + 0.4, y + sy + 0.03, 61.5, M.steel, 12); } }
    box(28, y + 0.85, 58, 32, y + 0.9, 59.2, M.steel, false); for (const sx of [28.1, 31.9]) for (const sz of [58.1, 59.1]) box(sx - 0.03, y, sz - 0.03, sx + 0.03, y + 0.85, sz + 0.03, M.metalDark, false); col(28, y, 58, 32, y + 0.9, 59.2);
    cyl(0.4, 0.8, 39.5, y, 60.8, M.steel, 16); col(39.1, y, 60.4, 39.9, y + 0.8, 61.2);
    // automaták, kukák
    vend(32.6, y, 38.55, 0, 'snack'); vend(33.7, y, 38.55, 0, 'ital');
    for (const [x, z] of [[22.6, 45.6], [43.4, 45.6], [42.8, 52.6]]) bin(x, y, z);
    plate('EBÉDLŐ', 'x', 38, 28, y + 2.85, -1, 1.2); plate('EBÉDLŐ', 'x', 38, 38, y + 2.85, -1, 1.2);
    plate('EBÉDLŐ', 'z', 22, 42, y + 2.72, -1, 1.1); plate('EBÉDLŐ', 'z', 22, 49, y + 2.72, -1, 1.1);
    plate('EBÉDLŐ', 'z', 44, 42, y + 2.72, 1, 1.1); plate('EBÉDLŐ', 'z', 44, 49, y + 2.72, 1, 1.1); plate('KONYHA', 'z', 44, 59, y + 2.72, 1, 1.1);
    wallPlane('z', 22, 52, y + 1.7, 0.65, 0.9, 1, texMat('poster7', () => posterTex(...POSTERS[7], 407)), 0.01, 0.04); wallPlane('z', 44, 40.4, y + 1.7, 0.65, 0.9, -1, texMat('poster1', () => posterTex(...POSTERS[1], 401)), 0.01, 0.04);
    for (const x of [26, 33, 40]) for (const z of [40.5, 45.5, 50.5]) lamp(x, U - 0.2, z, 'on', 'x', { I: 0.8 });
    for (const x of [26, 33, 40]) lamp(x, U - 0.2, 59, x === 40 ? 'flick' : 'on', 'x', { I: 0.75 });
    decal('stain', 1, 1.2, 28.6, y + 0.005, 60.2); decal('puddle', 2, 1.3, 28.4, y + 0.006, 60.4); decal('chemY', 0, 0.7, 31, y + 0.007, 46.0); decal('dirt', 2, 1.8, 36, y + 0.004, 51.5);
    addSpawn(33, y, 51.6); addSpawn(28, y, 45.5); addSpawn(38, y, 45.5); addSpawn(37.5, y, 58.6);
  }

  // ---- TORNATEREM (a szörny itt kezd: a kosárlabda pálya közepén) ----
  {
    const y = G;
    mesh(new THREE.PlaneGeometry(14, 26), M.court, 56, y + 0.003, 39, 0, -Math.PI / 2);
    hoop(56, 27.2, 1);   // a vázlatod palánkja
    hoop(56, 50.8, -1);  // a vele szemben lévő új palánk
    // lelátó (keleti oldal, 3 sor)
    for (let i = 0; i < 3; i++) { const x0 = 63.4 + i * 0.85, h = 0.45 * (i + 1); box(x0, y, 28, 66, y + h, 50, M.wood, true); box(x0, y + h - 0.02, 28, x0 + 0.05, y + h, 50, M.metalDark, false); }
    // bordásfal
    wallBars(48.11, 24, 32); wallBars(48.11, 36, 44); wallBars(48.11, 48, 56);
    // szivacsok, labdás kocsi, svédszekrény
    for (let i = 0; i < 4; i++) box(58, y + i * 0.2, 59.2, 60, y + (i + 1) * 0.2 - 0.01, 60.9, M.matBlue, i === 3);
    col(58, y, 59.2, 60, y + 0.8, 60.9);
    box(51.3, y + 0.15, 58.2, 52.7, y + 0.2, 59.2, M.metalDark, false);
    for (const [sx, sz] of [[51.35, 58.25], [52.65, 58.25], [51.35, 59.15], [52.65, 59.15]]) box(sx - 0.02, y, sz - 0.02, sx + 0.02, y + 0.9, sz + 0.02, M.metalDark, false);
    for (let i = 0; i < 9; i++) mesh(new THREE.SphereGeometry(0.12, 10, 8), M.orange, 51.55 + (i % 3) * 0.45, y + 0.33 + ((i / 3) | 0) * 0.2, 58.4 + ((i * 7) % 3) * 0.33);
    col(51.3, y, 58.2, 52.7, y + 0.9, 59.2);
    mesh(new THREE.SphereGeometry(0.12, 10, 8), M.orange, 55.2, y + 0.12, 36.4); mesh(new THREE.SphereGeometry(0.12, 10, 8), M.orange, 62.6, y + 0.12, 54.5);
    for (let i = 0; i < 5; i++) { const w2 = 1.4 - i * 0.05; box(57 - w2 / 2, y + i * 0.22, 18.2, 57 + w2 / 2, y + (i + 1) * 0.22 - 0.01, 19.2, i === 4 ? M.chairRed : M.wood, false); }
    col(56.3, y, 18.2, 57.7, y + 1.1, 19.2);
    wallPlane('x', 62, 56, 5.0, 3.2, 1.2, -1, M.score, 0.06);
    plate('TORNATEREM', 'z', 48, 22, y + 2.9, -1, 1.2); plate('TORNATEREM', 'z', 48, 34, y + 2.9, -1, 1.2); plate('TORNATEREM', 'z', 48, 46, y + 2.9, -1, 1.2);
    plate('TORNATEREM', 'x', 16, 52, y + 2.9, -1, 1.2); plate('TORNATEREM', 'x', 16, 62, y + 2.9, -1, 1.2);
    for (const x of [51.5, 56, 60.5]) for (const z of [20, 27, 34, 41, 48, 55]) lamp(x, 6.4, z, 'on', 'x', { hang: TOP, R: 12, I: 1.15 });
    decal('scratch', 0, 1.1, 65.88, 1.3, 24, [-1, 0], 0); decal('scratch', 2, 1.0, 56, 1.6, 61.88, [0, -1], 0.3); decal('scratch', 1, 0.9, 57, 1.5, 16.14, [0, 1], 0);
    decal('dirt', 0, 2.2, 57.5, y + 0.005, 44); decal('dirt', 1, 1.8, 53, y + 0.005, 30);
    seekSpawns.push(new THREE.Vector3(56 + O.x, y + O.y, 39 + O.z));
  }

  // ================= FOLYOSÓK =================
  {
    // A folyosó (földszint + emelet)
    for (const [a0, a1] of [[3.5, 7.5], [9.5, 12.5], [14.5, 18.5], [47.5, 51.5], [53.5, 56.5], [58.5, 62.5]]) { lockers('x', 12, a0, a1, G, 1); lockers('x', 12, a0, a1, U, 1); }
    lockers('x', 16, 5.0, 13.8, G, -1); lockers('x', 16, 1.0, 13.8, U, -1); lockers('x', 16, 49, 51.2, U, -1); lockers('x', 16, 53, 65.5, U, -1);
        for (let x = 2; x < 66; x += 4) { if (x > 22 && x < 44) continue; lamp(x, U - 0.2, 14, x === 14 ? 'flick' : 'on', 'z', { I: 0.75 }); lamp(x, TOP, 14, 'on', 'z', { I: 0.75 }); }
    for (const x of [24, 28, 33, 38, 42]) lamp(x, TOP, 14, 'on', 'z', { I: 0.8 });
    for (const x of [24, 33, 42]) lamp(x, U - 0.2, 13.8, 'on', 'x', { I: 0.6 });
    extinguisher('x', 12, 21, G, 1); extinguisher('x', 12, 45, U, 1); extinguisher('x', 16, 50, G, -1);
    notice('x', 12, 33, G, 1, 611, 1.2);
    bench(21.3, G, 15.4, 2, 1.6); bin(44.6, G, 12.5); bin(17.7, G, 12.5); bin(65.5, U, 15.5); bin(0.5, U, 12.5);
    plate('← KÖNYVTÁR  ·  AULA  ·  TORNATEREM →', 'x', 16, 9, G + 2.55, -1, 2.4);
    decal('paper', 1, 0.32, 10, G + 0.006, 13.4); decal('paperT', 0, 0.32, 50, G + 0.006, 14.6); decal('dirt', 0, 1.5, 36, G + 0.004, 14.2); decal('dirt', 2, 1.3, 59, U + 0.004, 13.5); decal('paper', 2, 0.32, 5, U + 0.006, 14.8);
    addSpawn(5, G, 14); addSpawn(60, G, 14); addSpawn(12, U, 14); addSpawn(58, U, 14);
    // B folyosó
    for (const [a0, a1] of [[20.0, 23.0], [25.0, 29.0], [31.0, 34.0], [36.0, 43.0], [45.0, 51.2]]) lockers('z', 18, a0, a1, G, 1);
    for (const [a0, a1] of [[20.0, 23.0], [25.0, 29.0], [31.0, 34.0], [36.0, 40.0], [42.0, 46.0], [48.0, 51.2]]) lockers('z', 18, a0, a1, U, 1);
    lockers('z', 22, 20.6, 35.2, G, -1); lockers('z', 22, 38.3, 41.0, G, -1); lockers('z', 22, 43.0, 48.0, G, -1);
    for (let z = 18; z < 62; z += 4) { lamp(z > 51 ? 19 : 20, U - 0.2, z, z === 34 ? 'flick' : 'on', 'x', { I: 0.75 }); lamp(19.2, TOP, z, 'on', 'x', { I: 0.75 }); }
    extinguisher('z', 22, 50.5, G, -1); notice('z', 22, 44.5, U, -1, 612); poster('z', 22, 41, U + 1.7, -1, 2); poster('z', 22, 48, U + 1.7, -1, 6);
    bin(18.6, G, 50.8); plant(18.7, U, 61.2);
    decal('dirt', 1, 1.5, 20, G + 0.004, 30); decal('paper', 0, 0.32, 19.5, G + 0.006, 46); decal('mold', 0, 1.0, 19.6, G + 0.003, 61.4);
    addSpawn(20, G, 27); addSpawn(19.6, G, 46.5); addSpawn(20, U, 30); addSpawn(19.0, U, 56);
    // C folyosó
    lockers('z', 44, 20.6, 35.2, G, 1); lockers('z', 44, 43.0, 48.0, G, 1);
    lockers('z', 48, 23.4, 32.6, G, -1); lockers('z', 48, 35.4, 44.6, G, -1);
    lockers('z', 44, 38.5, 51.2, U, 1);
    for (let z = 18; z < 62; z += 4) { lamp(z > 51 ? 45 : 46, U - 0.2, z, 'on', 'x', { I: 0.75 }); lamp(45, TOP, z, 'on', 'x', { I: 0.75 }); }
    extinguisher('z', 48, 50.9, G, -1); notice('z', 48, 18.5, G, -1, 613, 1.0);
    vend(47.45, G, 49.5, 3, 'ital'); bin(44.6, G, 50.6); bench(47.6, U, 18.5, 3, 1.6);
    decal('dirt', 2, 1.5, 46, G + 0.004, 40); decal('paperT', 2, 0.32, 45.5, U + 0.006, 30); decal('stain', 1, 1.2, 47.88, 2.0, 57.5, [-1, 0], 0);
    addSpawn(46, G, 28); addSpawn(45, G, 55); addSpawn(46, U, 34); addSpawn(45, U, 57);
    // karzat (aula felett): lámpák a karzat széle fölött
    for (const z of [19, 30, 36]) { lamp(20, TOP, z, 'on', 'x', { I: 0.6 }); lamp(46, TOP, z, 'on', 'x', { I: 0.6 }); }
  }

  // ================= ÖSSZEVONÁS + FÉNY SÜTÉS =================
  const AMB = [0.13, 0.135, 0.14];
  const cache = new Map();
  function occAt(x, y, z) { const i = Math.floor(x / GC), j = Math.floor(y / GC), k = Math.floor(z / GC); if (i < 0 || j < 0 || k < 0 || i >= GX || j >= GY || k >= GZ) return false; return occ[i + GX * (k + GZ * j)] === 1; }
  function blocked(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.sqrt(dx * dx + dy * dy + dz * dz), n = Math.ceil(d / 0.3);
    for (let s = 1; s < n; s++) { const t = s / n; if (occAt(ax + dx * t, ay + dy * t, az + dz * t)) return true; }
    return false;
  }
  // a lámpák rácsba rendezve (gyorsabb keresés)
  const LC = 6, lgrid = new Map();
  for (const l of lamps) { const r = Math.ceil(l.R / LC); const ci = Math.floor(l.x / LC), ck = Math.floor(l.z / LC); for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const key = (ci + a) + ',' + (ck + b); if (!lgrid.has(key)) lgrid.set(key, []); lgrid.get(key).push(l); } }
  function lightAt(px, py, pz, nx, ny, nz) {
    const sx = px + nx * 0.45, sy = py + ny * 0.45, sz = pz + nz * 0.45;
    let r = AMB[0], g = AMB[1], b = AMB[2];
    const list = lgrid.get(Math.floor(px / LC) + ',' + Math.floor(pz / LC)) || [];
    for (const Lp of list) {
      const dx = Lp.x - px, dy = Lp.y - py, dz = Lp.z - pz, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > Lp.R * Lp.R) continue;
      const d = Math.sqrt(d2) || 0.001;
      if (blocked(sx, sy, sz, Lp.x, Lp.y, Lp.z)) continue;
      const f = Math.pow(1 - d / Lp.R, 1.5) * Lp.I, ndl = Math.max(0, (dx * nx + dy * ny + dz * nz) / d), k = f * (0.3 + 0.7 * ndl);
      r += k * Lp.c[0]; g += k * Lp.c[1]; b += k * Lp.c[2];
    }
    const up = ny > 0.5 ? 1 : ny < -0.5 ? 0.85 : 0.93;
    return [Math.min(1.2, r * up), Math.min(1.2, g * up), Math.min(1.2, b * up)];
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
  const animMats = { flick: [], alarm: [] };
  let triCount = 0;
  const addMesh = (mg, mat, ro) => { mg.computeBoundingSphere(); const m = new THREE.Mesh(mg, mat); m.renderOrder = ro; m.matrixAutoUpdate = false; m.updateMatrix(); group.add(m); triCount += mg.attributes.position.count / 3; };
  const tint = (mg, col) => { const c = mg.attributes.color.array; for (let i = 0; i < c.length; i += 3) { c[i] *= col.r; c[i + 1] *= col.g; c[i + 2] *= col.b; } };
  // 1) egyszínű (textúra nélküli) anyagok: a szín a csúcs színbe kerül -> 1 rajzolás
  // 2) táblák, plakátok, ajtók stb.: egy közös textúra atlaszba -> 1 rajzolás
  const solid = [], atlasList = [];
  const coplanarFixed = fixCoplanar(recs);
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
    } else if (mat.userData.k) animMats[mat.userData.k].push(mat);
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
  group.updateMatrixWorld(true);
  // kezdőpontok ellenőrzése (ne legyenek bútorban)
  const okSpawns = spawns.filter(s => { const b = new THREE.Box3(new THREE.Vector3(s.x - 0.3, s.y + 0.1, s.z - 0.3), new THREE.Vector3(s.x + 0.3, s.y + 1.8, s.z + 0.3)); return !colliders.some(c => !c.step && c.intersectsBox(b)); });
  const bounds = new THREE.Box3(new THREE.Vector3(O.x - 1, O.y - 2, O.z - 1), new THREE.Vector3(O.x + 67, O.y + 9, O.z + 63));
  let ft = 0;
  function update(dt) {
    ft += dt;
    const on = Math.sin(ft * 7.3) + Math.sin(ft * 13.1) > -1.1 || Math.random() < 0.25;
    for (const m of animMats.flick) m.color.setHex(on ? 0xf4fff4 : 0x3a3a34);
    const pulse = 0.25 + 0.75 * Math.max(0, Math.sin(ft * 4.2));
    for (const m of animMats.alarm) m.color.setRGB(0.35 + 0.65 * pulse, 0.05 + 0.12 * pulse, 0.04);
  }
  return {
    name: 'ISKOLA', group, colliders, spawns: okSpawns.length ? okSpawns : spawns, seekSpawns, bounds, update,
    fog: { c: new THREE.Color(0x0b0d0c), n: 5, f: 24 },
    stats: { tris: triCount | 0, colliders: colliders.length, meshes: group.children.length, spawns: okSpawns.length, allSpawns: spawns.length, lamps: lamps.length },
  };
}
