// ============================================================
//  LABOR – az első játék pálya, teljesen újraépítve (v59)
//  64 x 56 m, 2 szint + dupla magas csarnok járdákkal (catwalk)
//  Szobák: előtér, orvosi szoba, biztonsági iroda, szerverterem, vegyi labor, bio labor,
//  TARTÁLY CSARNOK (gömbölyű minta tartályok, járdák, híd), raktár (galériával), hullaház,
//  elkülönítő cellák, kazánház, fertőtlenítő; emeleten: irodák, archívum, igazgatói iroda,
//  pihenő, megfigyelő szoba, hálóterem, elkülönítő kórterem.
//  Lépcsők: előtér, csarnok (2), raktár. Nyitható ajtók mindenhol.
// ============================================================
import * as THREE from 'three';
import * as TX from './textures.js?v=80';
import { getMat } from './editor_parts.js?v=80';
import { bloodWriting } from './gamemap.js?v=80';
import { createKit, ctex, speckle, blot, blotW } from './mapkit.js?v=80';
import { buildBigLab, BIG } from './biglab.js?v=80';
export { BIG };

const rng = TX.rng;

// ---------------- textúrák ----------------
function grime(g, w, h, r, n = 12) {
  for (let i = 0; i < n; i++) blotW(g, w, h, r() * w, r() * h, 25 + r() * 90, r() < 0.7 ? '70,62,40' : '40,52,30', 0.08 + r() * 0.16);
}
function drips(g, w, h, r, n, y0, col = '75,62,38', a = 0.25) {
  for (let i = 0; i < n; i++) { const x = r() * w, len = 30 + r() * (h * 0.45), wd = 2 + r() * 7; const gr = g.createLinearGradient(0, y0, 0, y0 + len); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(x - wd / 2, y0, wd, len); }
}
// labor fal: alul 1.2 m csempe, sötét csík, felette koszos festett vakolat (3.6 m = 1 emelet = 1 textúra)
function labWallTex(seed = 301) {
  return ctex(1024, 1024, (g, w, h) => {
    const r = rng(seed), tb = Math.round(h * (1 - 1.2 / 3.6));
    g.fillStyle = '#b8bcb0'; g.fillRect(0, 0, w, tb);
    speckle(g, 0, 0, w, tb, r, 16000, ['#a3a79b', '#c9ccc1', '#8f9388'], 2);
    grime(g, w, tb, r, 10);
    drips(g, w, h, r, 10, 0, '80,70,45', 0.22);
    const s = Math.round(w / 14);
    g.fillStyle = '#5d6660'; g.fillRect(0, tb, w, h - tb);
    for (let y = tb; y < h; y += s) for (let x = 0; x < w; x += s) { const v = 150 + r() * 25 | 0; g.fillStyle = `rgb(${v - 20},${v},${v - 12})`; g.fillRect(x + 2, y + 2, s - 4, s - 4); }
    for (let i = 0; i < 9; i++) blotW(g, w, h, r() * w, tb + r() * (h - tb), 18 + r() * 40, '50,45,30', 0.25);
    for (let i = 0; i < 4; i++) { const x = r() * w; g.strokeStyle = 'rgba(30,30,25,.6)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, tb + r() * 40); for (let k = 0; k < 5; k++) g.lineTo(x + (r() - 0.5) * 50, tb + 20 + k * 25 + r() * 15); g.stroke(); }
    g.fillStyle = '#2d3a34'; g.fillRect(0, tb - 9, w, 9);
    g.fillStyle = '#1d211f'; g.fillRect(0, h - 22, w, 22);
    for (let i = 0; i < 3; i++) blotW(g, w, h, r() * w, h - 30, 30 + r() * 40, '35,45,25', 0.45);
  });
}
// steril fehér csempe 0.15 m (1.2 m = 1 textúra), koszos fugák, rozsdás csíkok
function whiteTileTex(seed = 311) {
  return ctex(256, 256, (g, w, h) => {
    const r = rng(seed), s = w / 8;
    g.fillStyle = '#7c8079'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = 205 + r() * 22 | 0; g.fillStyle = `rgb(${v},${v + 2},${v - 2})`; g.fillRect(x * s + 1.5, y * s + 1.5, s - 3, s - 3); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x * s + 2, y * s + 2, s - 6, 2); }
    grime(g, w, h, r, 6);
    drips(g, w, h, r, 4, 0, '110,70,30', 0.18);
    speckle(g, 0, 0, w, h, r, 800, ['rgba(0,0,0,.35)'], 1.5);
  });
}
// ipari festett betonblokk fal: alul sötétzöld festés + sárga csík (3.6 m = 1 textúra)
function concTex(seed = 321) {
  return ctex(512, 512, (g, w, h) => {
    const r = rng(seed), bw = Math.round(w / 9), bh = Math.round(h / 18), pb = Math.round(h * (1 - 1.2 / 3.6));
    g.fillStyle = '#8d8e86'; g.fillRect(0, 0, w, h);
    for (let y = 0, row = 0; y < h; y += bh, row++) for (let x = -(row % 2) * bw / 2; x < w; x += bw) { const v = 128 + r() * 22 | 0; g.fillStyle = `rgb(${v},${v + 1},${v - 5})`; g.fillRect(x + 2, y + 2, bw - 4, bh - 4); }
    speckle(g, 0, 0, w, h, r, 6000, ['rgba(0,0,0,.35)', 'rgba(255,255,255,.2)'], 2);
    g.fillStyle = 'rgba(46,66,56,0.88)'; g.fillRect(0, pb, w, h - pb);
    g.fillStyle = '#c9a21a'; g.fillRect(0, pb - 10, w, 10);
    grime(g, w, h, r, 16);
    drips(g, w, h, r, 14, 0, '70,58,35', 0.25);
    for (let i = 0; i < 3; i++) blotW(g, w, h, r() * w, pb + r() * (h - pb), 40 + r() * 50, '30,40,22', 0.45);
  });
}
// szerver terem: sötét fém panelek szegecsekkel
function panelTex(seed = 331) {
  return ctex(512, 512, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#3c4247'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) { g.fillStyle = `rgba(255,255,255,${r() * 0.04})`; g.fillRect(0, y, w, 1); }
    g.strokeStyle = '#1e2225'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h / 2 - 4); g.strokeRect(2, h / 2 + 2, w - 4, h / 2 - 4);
    g.fillStyle = '#6a7177'; for (const y of [12, h / 2 - 12, h / 2 + 12, h - 12]) for (const x of [12, w / 2, w - 12]) { g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); }
    grime(g, w, h, r, 5);
    g.fillStyle = '#16191b'; g.fillRect(0, h - 26, w, 26);
  });
}
// iroda: koszos bézs tapéta lábazattal
function officeWallTex(seed = 341) {
  return ctex(1024, 1024, (g, w, h) => {
    const r = rng(seed), lb = Math.round(h * (1 - 1.0 / 3.6));
    g.fillStyle = '#a99d84'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(120,108,85,.35)'; g.fillRect(x, 0, 5, lb); }
    speckle(g, 0, 0, w, h, r, 14000, ['rgba(60,50,30,.3)', 'rgba(255,250,230,.2)'], 2);
    g.fillStyle = '#5c4a35'; g.fillRect(0, lb, w, h - lb);
    for (let x = 0; x < w; x += 64) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, lb, 2, h - lb); }
    g.fillStyle = '#3b2e20'; g.fillRect(0, lb - 8, w, 8);
    grime(g, w, h, r, 14); drips(g, w, h, r, 9, 0, '85,70,45', 0.28);
    // leváló tapéta
    for (let i = 0; i < 3; i++) { const x = r() * w, y = r() * lb * 0.8; g.fillStyle = 'rgba(70,60,45,.55)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 30 + r() * 30, y + 5); g.lineTo(x + 12, y + 50 + r() * 40); g.closePath(); g.fill(); }
  });
}
// epoxy padló: zöldesszürke, kopások, repedések, olajfoltok (3 m = 1 textúra)
function epoxyTex(seed = 351) {
  return ctex(512, 512, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#5c635d'; g.fillRect(0, 0, w, h);
    speckle(g, 0, 0, w, h, r, 9000, ['rgba(0,0,0,.35)', 'rgba(255,255,255,.18)', 'rgba(90,100,90,.5)'], 2);
    for (let i = 0; i < 18; i++) blotW(g, w, h, r() * w, r() * h, 30 + r() * 90, r() < 0.5 ? '35,38,32' : '110,118,105', 0.12 + r() * 0.12);
    for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(200,205,195,${0.08 + r() * 0.12})`; g.lineWidth = 1; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 90, y + (r() - 0.5) * 20); g.stroke(); }
    for (let k = 0; k < 4; k++) { g.strokeStyle = 'rgba(20,22,20,.55)'; g.lineWidth = 1.3; let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 7; s++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 50; g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 4; i++) blotW(g, w, h, r() * w, r() * h, 20 + r() * 40, '15,15,12', 0.4);
  });
}
// vinyl padló 0.6 m lapok (2.4 m = 1 textúra)
function vinylTex(seed = 361, base = [188, 186, 172]) {
  return ctex(256, 256, (g, w, h) => {
    const r = rng(seed), s = w / 4;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const d = (r() - 0.5) * 16; g.fillStyle = `rgb(${base[0] + d | 0},${base[1] + d | 0},${base[2] + d | 0})`; g.fillRect(x * s, y * s, s, s); }
    speckle(g, 0, 0, w, h, r, 4000, ['rgba(0,0,0,.35)', 'rgba(90,80,60,.5)', 'rgba(255,255,255,.4)'], 2);
    g.fillStyle = 'rgba(40,38,30,.6)'; for (let i = 0; i <= 4; i++) { g.fillRect(i * s - 1, 0, 2, h); g.fillRect(0, i * s - 1, w, 2); }
    grime(g, w, h, r, 8);
  });
}
// recés acél padló lemez (1.2 m)
function treadTex(seed = 371) {
  return ctex(256, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#6d7377'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { g.save(); g.translate(x * 16 + 8, y * 16 + 8); g.rotate((x + y) % 2 ? 0.8 : -0.8); g.fillStyle = 'rgba(30,32,34,.55)'; g.fillRect(-6, -1.5, 12, 3); g.fillStyle = 'rgba(220,225,230,.35)'; g.fillRect(-6, -2.5, 12, 1); g.restore(); }
    grime(g, w, h, r, 6); for (let i = 0; i < 4; i++) blotW(g, w, h, r() * w, r() * h, 20 + r() * 30, '110,60,25', 0.35);
  });
}
// álmennyezet lapok 0.6 m, beázás foltok (2.4 m)
function ceilTex(seed = 381) {
  return ctex(256, 256, (g, w, h) => {
    const r = rng(seed), s = w / 4;
    g.fillStyle = '#a3a49c'; g.fillRect(0, 0, w, h);
    speckle(g, 0, 0, w, h, r, 3500, ['rgba(0,0,0,.3)', 'rgba(255,255,255,.3)'], 1.5);
    for (let i = 0; i < 4; i++) blotW(g, w, h, r() * w, r() * h, 15 + r() * 40, '110,85,40', 0.35);
    g.fillStyle = '#5a5c58'; for (let i = 0; i <= 4; i++) { g.fillRect(i * s - 2, 0, 4, h); g.fillRect(0, i * s - 2, w, 4); }
    // hiányzó lap (sötét lyuk)
    g.fillStyle = '#121312'; g.fillRect(s * 2 + 2, s + 2, s - 4, s - 4);
  });
}
function concCeilTex(seed = 391) {
  return ctex(256, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#4e504c'; g.fillRect(0, 0, w, h);
    speckle(g, 0, 0, w, h, r, 4000, ['rgba(0,0,0,.4)', 'rgba(255,255,255,.12)'], 2);
    grime(g, w, h, r, 8);
    g.fillStyle = 'rgba(20,20,18,.6)'; g.fillRect(0, 0, w, 3); g.fillRect(0, 0, 3, h);
  });
}
// fém rács (catwalk) – átlátszó lyukakkal (1 m)
function grateTex() {
  const t = ctex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#4a4f52'; g.lineWidth = 7;
    for (let i = -8; i <= 16; i++) { g.beginPath(); g.moveTo(i * 22, 0); g.lineTo(i * 22 + h * 0.5, h); g.stroke(); g.beginPath(); g.moveTo(i * 22 + h * 0.5, 0); g.lineTo(i * 22, h); g.stroke(); }
    g.strokeStyle = '#2b2f31'; g.lineWidth = 12; for (const p of [0, w]) { g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke(); }
    const r = rng(17); for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(110,60,25,${r() * 0.6})`; g.fillRect(r() * w, r() * h, 2, 2); }
  });
  return t;
}
// labor ajtó: szürkéskék fém, kis drótüveg ablak, rugdosó lemez, karcok; secure: sárga-fekete
function doorTex(kind = 'lab', seed = 401) {
  return ctex(256, 512, (g, w, h) => {
    const r = rng(seed);
    const base = kind === 'cell' ? '#6b6f6c' : kind === 'office' ? '#6e4c2e' : '#5d6c74';
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    speckle(g, 0, 0, w, h, r, 3000, ['rgba(0,0,0,.35)', 'rgba(255,255,255,.15)'], 2);
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 6; g.strokeRect(18, 18, w - 36, h - 36);
    if (kind !== 'office') { g.fillStyle = '#0d1112'; g.fillRect(70, 60, 116, 120); g.strokeStyle = 'rgba(120,130,130,.5)'; g.lineWidth = 1; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(70 + i * 14.5, 60); g.lineTo(70 + i * 14.5, 180); g.stroke(); g.beginPath(); g.moveTo(70, 60 + i * 15); g.lineTo(186, 60 + i * 15); g.stroke(); } g.fillStyle = 'rgba(160,190,200,.12)'; g.fillRect(74, 64, 40, 112); }
    else { g.strokeStyle = 'rgba(30,18,8,.6)'; g.lineWidth = 5; g.strokeRect(40, 50, w - 80, 170); g.strokeRect(40, 270, w - 80, 190); }
    if (kind === 'secure') { for (let i = -6; i < 12; i++) { g.fillStyle = '#d6a915'; g.beginPath(); g.moveTo(i * 40, h - 120); g.lineTo(i * 40 + 20, h - 120); g.lineTo(i * 40 + 100, h - 40); g.lineTo(i * 40 + 80, h - 40); g.fill(); } }
    g.fillStyle = 'rgba(170,175,175,.55)'; g.fillRect(18, h - 60, w - 36, 42);
    for (let i = 0; i < 30; i++) { g.strokeStyle = `rgba(200,200,195,${0.15 + r() * 0.3})`; g.lineWidth = 1; const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 40, y + (r() - 0.5) * 10); g.stroke(); }
    grime(g, w, h, r, 6);
    if (r() < 0.6) { for (let k = 0; k < 3; k++) { const x = 60 + k * 28 + r() * 10; g.strokeStyle = 'rgba(25,20,16,.8)'; g.lineWidth = 5; g.beginPath(); g.moveTo(x, 240); g.quadraticCurveTo(x + 14, 320, x - 6, 400); g.stroke(); } }
    if (kind !== 'office' && r() < 0.5) { blot(g, w * 0.7, h * 0.5, 30, '100,6,6', 0.7); }
  }, false);
}
// monitor kép: zöld szöveg sorok, görbe, villogó hiba
function screenTex(seed, warn = false) {
  return ctex(256, 160, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = warn ? '#1a0404' : '#031208'; g.fillRect(0, 0, w, h);
    g.fillStyle = warn ? '#ff3a2a' : '#3dff7a'; g.font = 'bold 13px monospace';
    const L = warn ? ['!! RIASZTÁS !!', 'MINTA 13: SZÖKÉS', 'B SZEKTOR LEZÁRVA', 'ÉLETJEL: 0', 'NE NYISSA KI'] : ['BIOLAB-7  RENDSZER', 'TARTÁLY 3: 37.2°C', 'NYOMÁS: HIBA', 'MINTA ÉLETJEL: ???', 'KAPCSOLAT MEGSZAKADT', '> _'];
    L.forEach((t, i) => g.fillText(t, 10, 22 + i * 22));
    if (!warn) { g.strokeStyle = '#3dff7a'; g.lineWidth = 2; g.beginPath(); for (let x = 150; x < 250; x += 4) g.lineTo(x, 110 + Math.sin(x * 0.2 + seed) * 12 + (r() - 0.5) * 10); g.stroke(); }
    for (let y = 0; y < h; y += 3) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y, w, 1); }
  }, false);
}
function nightTex() {
  return ctex(128, 128, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#04060c'); gr.addColorStop(0.7, '#0b1220'); gr.addColorStop(1, '#141a20'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const r = rng(3); for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(200,210,255,${r() * 0.5})`; g.fillRect(r() * w, r() * h * 0.5, 1, 1); }
    blot(g, w * 0.3, h * 0.85, 60, '60,70,80', 0.3);
  }, false);
}
function plateTex(text, bg = '#e8e6dc', fg = '#1d211f') {
  return ctex(512, 128, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
    let fs = 60; g.font = `bold ${fs}px sans-serif`; while (g.measureText(text).width > w - 50 && fs > 14) { fs -= 2; g.font = `bold ${fs}px sans-serif`; }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2);
    const r = rng(text.length * 7 + 3); for (let i = 0; i < 5; i++) blot(g, r() * w, r() * h, 20 + r() * 40, '90,80,55', 0.3);
  }, false);
}
function sheetTex(seed, bloody) {
  return ctex(256, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#c9cbc2'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 20; i++) { g.strokeStyle = `rgba(120,120,110,${0.1 + r() * 0.2})`; g.lineWidth = 2 + r() * 4; g.beginPath(); g.moveTo(r() * w, 0); g.quadraticCurveTo(r() * w, h / 2, r() * w, h); g.stroke(); }
    if (bloody) { for (let k = 0; k < 3; k++) { const x = 60 + r() * 140, y = 60 + r() * 140; blot(g, x, y, 40 + r() * 40, '110,8,8', 0.9); blot(g, x + 10, y + 8, 20, '60,0,0', 0.8); } }
  }, false);
}
function carpetTex() {
  return ctex(256, 256, (g, w, h) => {
    const r = rng(411);
    g.fillStyle = '#353b44'; g.fillRect(0, 0, w, h);
    speckle(g, 0, 0, w, h, r, 9000, ['rgba(0,0,0,.35)', 'rgba(110,120,135,.4)'], 2);
    grime(g, w, h, r, 10);
  });
}
function boxesTex() {   // archívum polc eleje: kartondobozok
  return ctex(512, 512, (g, w, h) => {
    const r = rng(421);
    g.fillStyle = '#1a1714'; g.fillRect(0, 0, w, h);
    for (let row = 0; row < 4; row++) { let x = 6; while (x < w - 20) { const bw = 70 + r() * 60, bh = 80 + r() * 30, y = row * 128 + 118 - bh; const v = 150 + r() * 40 | 0; g.fillStyle = `rgb(${v},${v * 0.75 | 0},${v * 0.45 | 0})`; g.fillRect(x, y, Math.min(bw, w - x - 6), bh); g.fillStyle = '#eee'; g.fillRect(x + 12, y + 20, 40, 18); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x, y, Math.min(bw, w - x - 6), 4); x += bw + 4; } g.fillStyle = '#4a4f52'; g.fillRect(0, row * 128 + 118, w, 10); }
    grime(g, w, h, r, 10);
  }, false);
}

// ============================================================
let _labMats = null;     // a két labor ugyanazokat a textúrákat használja
// big: (v67) a SAND BOX titkos, óriás, sötét laborja (biglab.js) ugyanezekből az elemekből
export function buildLabMap({ origin = new THREE.Vector3(), big = false } = {}) {
  const K = big ? createKit({ origin, X: BIG.X, Y: 7.6, Z: BIG.Z, amb: [0.02, 0.022, 0.025], seed: 7067, rngf: rng, lampScale: 0.5, breakable: true })
    : createKit({ origin, X: 64, Y: 7.6, Z: 56, amb: [0.06, 0.065, 0.07], seed: 7001, rngf: rng, lampScale: 0.8 });
  const { L, BM, AT, box, col, mesh, cyl, lathe, item, frame, decal, wallPlane, wallSheet, wall, door, slab, stair, rail, stairRail, lamp, glow, addSpawn, addSeek, R } = K;
  const G = 0, U = 3.6, TOP = 7.4, X = 64, Z = 56;

  // ---- anyagok ----
  const M = _labMats || {
    wallLab: L({ map: labWallTex() }, 3.6), wallLab2: L({ map: labWallTex(305) }, 3.6),
    white: L({ map: whiteTileTex() }, 1.2), conc: L({ map: concTex() }, 3.6), panel: L({ map: panelTex() }, 3.6), office: L({ map: officeWallTex() }, 3.6),
    epoxy: L({ map: epoxyTex() }, 3), vinyl: L({ map: vinylTex() }, 2.4), vinylG: L({ map: vinylTex(363, [150, 168, 160]) }, 2.4), tread: L({ map: treadTex() }, 1.2), carpet: L({ map: carpetTex() }, 1.2),
    ceil: L({ map: ceilTex() }, 2.4), ceilC: L({ map: concCeilTex() }, 3),
    grate: L({ map: grateTex(), alphaTest: 0.5, side: THREE.DoubleSide }, 1.0),
    hazard: L({ map: getMat('hazard').map }, 0.6),
    door: L({ map: doorTex('lab', 401) }), doorS: L({ map: doorTex('secure', 402) }), doorC: L({ map: doorTex('cell', 403) }), doorO: L({ map: doorTex('office', 404) }),
    steel: L({ color: 0x8e979b }), steelD: L({ color: 0x353a3d }), black: L({ color: 0x121313 }), whiteP: L({ color: 0xd4d6ce }), trim: L({ color: 0x2a2d2c }),
    epoxyTop: L({ color: 0x1b1f21 }), cab: L({ color: 0xa9ada4 }), cabD: L({ color: 0xbcc0b6 }), wood: L({ color: 0x5e3d24 }), woodL: L({ color: 0x8a6440 }),
    red: L({ color: 0x8e1414 }), yellow: L({ color: 0xc9a21a }), green: L({ color: 0x2e5038 }), blue: L({ color: 0x2b4a6e }), rubber: L({ color: 0x232323 }),
    mattress: L({ color: 0x6f7c78 }), sheet: L({ map: sheetTex(431, false) }), sheetB: L({ map: sheetTex(432, true) }), bag: L({ color: 0x191b18 }), flesh: L({ color: 0x3a2a26 }),
    boxes: L({ map: boxesTex() }, 2.0), bone: L({ color: 0xd8ccb0 }),
    glass: new THREE.MeshPhongMaterial({ color: 0xbfe0e8, transparent: true, opacity: 0.16, depthWrite: false, shininess: 100, specular: 0xffffff, side: THREE.DoubleSide }),
    glassT: new THREE.MeshPhongMaterial({ color: 0x9ff0c8, transparent: true, opacity: 0.2, depthWrite: true, shininess: 100, specular: 0xffffff, side: THREE.DoubleSide }),
    liquid: BM({ color: 0x3aff6a, transparent: true, opacity: 0.42, depthWrite: true, side: THREE.DoubleSide }, 'pulse'),
    bubble: BM({ color: 0x3aff6a, transparent: true, opacity: 0.42, depthWrite: false }, 'pulse'),
    chemG: BM({ color: 0x3cd860 }), chemB: BM({ color: 0x2a8cff }), chemP: BM({ color: 0xb03ce0 }), chemA: BM({ color: 0xe0a020 }),
    led: BM({ color: 0x40ff70 }), ledR: BM({ color: 0xff3020 }), ledB: BM({ color: 0x3a9aff }),
    scr1: BM({ map: screenTex(1) }), scr2: BM({ map: screenTex(2, true) }), scr3: BM({ map: screenTex(3) }),
    night: BM({ map: nightTex() }),
    specimen: L({ color: 0x1d2a22 }),
  };
  M.bubble.userData.tank = -7; M.liquid.userData.tank = -6; M.glassT.userData.tank = -5;      // (v71) buborék, folyadék, üveg: ebben a sorrendben, minden vér előtt
  _labMats = M;
  K.setTrim(M.trim); K.setRail(M.yellow, M.steelD);
  K.setLampMats({ body: M.steelD, on: BM({ color: 0xe8fff0 }), off: BM({ color: 0x262825 }), flick: BM({ color: 0xe8fff0 }, 'flick'), alarm: BM({ color: 0xff2a2a }, 'alarm'), warm: BM({ color: 0xfff0d0 }), green: BM({ color: 0x7aff9a }) });
  const plateCache = new Map();
  const plateMat = (t, bg, fg) => { const k = t + bg + fg; if (!plateCache.has(k)) plateCache.set(k, AT(L({ map: plateTex(t, bg, fg) }))); return plateCache.get(k); };
  const plate = (text, ax, k, c, y, side, w = 1.2, bg, fg) => wallPlane(ax, k, c, y, w, w * 0.25, side, plateMat(text, bg, fg), 0.02);
  const signMat = new Map();
  const warn = (t1, t2, ax, k, c, y, side, w = 0.7) => { const key = t1 + t2; if (!signMat.has(key)) signMat.set(key, AT(L({ map: TX.warningSign(t1, t2) }))); wallPlane(ax, k, c, y, w, w * 0.75, side, signMat.get(key), 0.015); };
  const writings = [];
  const bloodText = (text, seed, ax, k, c, y, side, w = 3) => { const m = new THREE.MeshLambertMaterial({ map: bloodWriting(text, seed), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); wallSheet(ax, k, c, y, w, w / 2, side, m); writings.push(m); };

  // dupla fal: a két oldalán más anyag (a szobák felől a saját faluk látszik)
  function W2(ax, k, a0, a1, y0, y1, mNeg, mPos, holes = [], o = {}) {
    wall(ax, k, a0, a1, y0, y1, mNeg, holes, { ...o, t: 0.1, off: -0.05 });
    wall(ax, k, a0, a1, y0, y1, mPos, holes, { ...o, t: 0.1, off: 0.05, trim: false });
  }
  // ajtó + a hozzá tartozó nyílás
  const doorHoles = [];
  function DH(ax, k, c, y0, side, hinge, mat = M.door, w = 1.2, h = 2.25, o = {}) { door(ax, k, c, y0, w, h, side, hinge, mat, o); return { c, w, h, y: 0 }; }
  // ablak a sötét éjszakára (külső fal)
  function win(ax, k, c, y, w, h, side) {
    wallPlane(ax, k, c, y, w, h, side, M.night, 0.012);
    const F = (cc, yy, ww, hh) => wallPlane(ax, k, cc, yy, ww, hh, side, M.steelD, 0.05);
    F(c, y + h / 2, w + 0.1, 0.06); F(c, y - h / 2, w + 0.1, 0.06); F(c - w / 2, y, 0.06, h); F(c + w / 2, y, 0.06, h); F(c, y, 0.04, h);
    wallPlane(ax, k, c, y - h / 2 - 0.04, w + 0.2, 0.05, side, M.steel, 0.14);
  }
  function alarmL(ax, k, c, y, side) { wallPlane(ax, k, c, y, 0.22, 0.22, side, M.steelD, 0.06); wallPlane(ax, k, c, y, 0.15, 0.15, side, K.lampMats ? null : BM({ color: 0xff2a2a }, 'alarm'), 0.1); const [x, z] = ax === 'x' ? [c, k + side * 0.5] : [k + side * 0.5, c]; glow(x, y, z, 5.5, 0.9, [1, 0.1, 0.05]); }

  if (!big) {
  // ================= PADLÓK / FÖDÉMEK =================
  col(-0.5, -0.5, -0.5, X + 0.5, 0, Z + 0.5);
  const fl = (x0, z0, x1, z1, m, y = 0) => box(x0, y - 0.1, z0, x1, y, z1, m, false);
  fl(0, 0, 16, 12, M.vinyl); fl(16, 0, 36, 12, M.vinylG); fl(36, 0, 48, 12, M.vinyl); fl(48, 0, 64, 12, M.tread);
  fl(0, 12, 64, 16, M.epoxy); fl(0, 16, 16, 40, M.vinylG); fl(16, 16, 44, 40, M.epoxy); fl(44, 16, 64, 40, M.epoxy); fl(0, 40, 64, 44, M.epoxy);
  fl(0, 44, 14, 56, M.vinylG); fl(14, 44, 32, 56, M.epoxy); fl(32, 44, 48, 56, M.tread); fl(48, 44, 64, 56, M.vinylG);
  // emelet födém (a lépcső nyílásával az előtérben: x 0..2, z 3.8..10.8)
  slab(2, 0, 64, 16, M.vinyl, U, M.ceil); slab(0, 0, 2, 4.4, M.vinyl, U, M.ceil); slab(0, 10.8, 2, 16, M.vinyl, U, M.ceil);
  slab(0, 16, 16, 40, M.carpet, U, M.ceil);
  // C sor (hullaház, cellák, kazánház, fertőtlenítő) + déli folyosó: csak földszint
  slab(0, 40, 64, 56, M.ceilC, U, M.ceil);
  // tető
  box(0, TOP - 0.2, 0, 16, TOP, 16, M.ceil, true, { occ: true }); box(16, TOP - 0.2, 0, 64, TOP, 16, M.ceil, true, { occ: true });
  box(0, TOP - 0.2, 16, 16, TOP, 40, M.ceil, true, { occ: true }); box(16, TOP - 0.2, 16, 64, TOP, 40, M.ceilC, true, { occ: true });

  // ================= KÜLSŐ FALAK =================
  // déli (z=0)
  wall('x', 0, 0, 16, G, U, M.wallLab, [{ c: 8, w: 2.6, h: 2.5, trim: false }]); wall('x', 0, 16, 36, G, U, M.white); wall('x', 0, 36, 48, G, U, M.wallLab); wall('x', 0, 48, 64, G, U, M.panel);
  wall('x', 0, 0, 36, U, TOP, M.office); wall('x', 0, 36, 48, U, TOP, M.office); wall('x', 0, 48, 64, U, TOP, M.panel);
  // északi (z=56) – csak földszint
  wall('x', 56, 0, 14, G, U, M.white); wall('x', 56, 14, 48, G, U, M.conc); wall('x', 56, 48, 64, G, U, M.white);
  // nyugati (x=0)
  wall('z', 0, 0, 16, G, U, M.wallLab); wall('z', 0, 16, 40, G, U, M.wallLab2); wall('z', 0, 40, 44, G, U, M.wallLab); wall('z', 0, 44, 56, G, U, M.white);
  wall('z', 0, 0, 16, U, TOP, M.office); wall('z', 0, 16, 40, U, TOP, M.office);
  // keleti (x=64)
  wall('z', 64, 0, 12, G, U, M.panel); wall('z', 64, 12, 16, G, U, M.wallLab); wall('z', 64, 16, 40, G, TOP, M.conc); wall('z', 64, 40, 44, G, U, M.wallLab); wall('z', 64, 44, 56, G, U, M.white);
  wall('z', 64, 0, 12, U, TOP, M.panel); wall('z', 64, 12, 16, U, TOP, M.wallLab);
  // ablakok (kint éjszaka van)
  for (const x of [22, 30, 40, 44]) win('x', 0, x, 1.7, 1.3, 1.2, 1);
  for (const x of [4, 12, 20, 31, 41, 54, 60]) win('x', 0, x, U + 1.8, 1.4, 1.3, 1);
  for (const z of [4, 9, 20, 25, 32, 37]) win('z', 0, z, U + 1.8, 1.3, 1.3, 1);
  for (const z of [5, 10]) win('z', 64, z, U + 1.8, 1.3, 1.3, -1);

  // ================= BELSŐ FALAK – FÖLDSZINT =================
  // z=12: A sor | főfolyosó
  W2('x', 12, 0, 16, G, U, M.wallLab, M.wallLab2, [{ c: 8, w: 2.4, h: 2.6 }]);
  W2('x', 12, 16, 36, G, U, M.white, M.wallLab2, [DH('x', 12, 26, G, -1, -1)]);
  W2('x', 12, 36, 48, G, U, M.wallLab, M.wallLab2, [DH('x', 12, 42, G, -1, 1, M.doorS)]);
  W2('x', 12, 48, 64, G, U, M.panel, M.wallLab2, [DH('x', 12, 56, G, -1, -1, M.doorS)]);
  W2('z', 16, 0, 12, G, U, M.wallLab, M.white, [DH('z', 16, 4, G, 1, -1)]);
  W2('z', 36, 0, 12, G, U, M.white, M.wallLab, [DH('z', 36, 8, G, -1, 1)]);
  W2('z', 48, 0, 12, G, U, M.wallLab, M.panel, [DH('z', 48, 4, G, 1, -1, M.doorS)]);
  // z=16: főfolyosó | B sor (vegyi labor, csarnok, raktár)
  W2('x', 16, 0, 16, G, U, M.wallLab2, M.wallLab, [DH('x', 16, 8, G, 1, -1)]);
  wall('x', 16, 16, 44, G, U, M.conc, [{ c: 30, w: 3.0, h: 2.9 }], { trimMat: M.hazard });
  wall('x', 16, 44, 64, G, U, M.conc, [{ c: 56, w: 2.8, h: 2.9 }], { trimMat: M.hazard });
  // x=16: laborok | csarnok
  W2('z', 16, 16, 28, G, U, M.wallLab, M.conc, [DH('z', 16, 22, G, -1, -1), { c: 26, w: 1.6, y: 1.0, h: 1.1, glass: M.glass }]);
  W2('z', 16, 28, 40, G, U, M.wallLab2, M.conc, [DH('z', 16, 35, G, -1, 1), { c: 31.5, w: 2.0, y: 1.0, h: 1.1, glass: M.glass }]);
  // z=28: vegyi | bio labor
  W2('x', 28, 0, 16, G, U, M.wallLab, M.wallLab2, [DH('x', 28, 12.5, G, 1, 1)]);
  // x=44: csarnok | raktár (teljes magasság; fent átjáró a raktár galériára)
  wall('z', 44, 16, 40, G, TOP, M.conc, [{ c: 33, w: 2.4, h: 2.7 }, { c: 22, w: 1.4, h: 2.25, y: U }]);
  // z=40: B sor | déli folyosó
  W2('x', 40, 0, 16, G, U, M.wallLab2, M.wallLab, [DH('x', 40, 8, G, -1, -1)]);
  W2('x', 40, 16, 44, G, U, M.conc, M.wallLab, [{ c: 30, w: 2.4, h: 2.25 }]);
  door('x', 40, 29.4, G, 1.2, 2.25, 1, -1, M.doorS); door('x', 40, 30.6, G, 1.2, 2.25, 1, 1, M.doorS);
  W2('x', 40, 44, 64, G, U, M.conc, M.wallLab, [DH('x', 40, 58, G, -1, 1)]);
  wall('x', 40, 0, 16, U, TOP, M.office); wall('x', 40, 16, 64, U, TOP, M.conc);
  // z=44: déli folyosó | C sor
  W2('x', 44, 0, 14, G, U, M.wallLab, M.white, [DH('x', 44, 7, G, 1, -1)]);
  W2('x', 44, 14, 32, G, U, M.wallLab, M.conc, [DH('x', 44, 23, G, 1, 1, M.doorS)]);
  W2('x', 44, 32, 48, G, U, M.wallLab, M.conc, [DH('x', 44, 40, G, 1, -1, M.doorS)]);
  W2('x', 44, 48, 64, G, U, M.wallLab, M.white, [DH('x', 44, 56, G, 1, 1)]);
  W2('z', 14, 44, 56, G, U, M.white, M.conc, [DH('z', 14, 46, G, 1, -1)]);
  W2('z', 32, 44, 56, G, U, M.conc, M.conc, [DH('z', 32, 46, G, 1, 1)]);
  W2('z', 48, 44, 56, G, U, M.conc, M.white, [DH('z', 48, 51, G, -1, -1)]);

  // ================= BELSŐ FALAK – EMELET =================
  W2('x', 12, 0, 16, U, TOP, M.office, M.wallLab2, [DH('x', 12, 10, U, -1, 1, M.doorO)]);
  W2('x', 12, 16, 26, U, TOP, M.office, M.wallLab2, [DH('x', 12, 21, U, -1, -1, M.doorO)]);
  W2('x', 12, 26, 36, U, TOP, M.office, M.wallLab2, [DH('x', 12, 31, U, -1, 1, M.doorO)]);
  W2('x', 12, 36, 48, U, TOP, M.office, M.wallLab2, [DH('x', 12, 42, U, -1, -1, M.doorO)]);
  W2('x', 12, 48, 64, U, TOP, M.panel, M.wallLab2, [DH('x', 12, 56, U, -1, 1, M.doorS)]);
  W2('z', 16, 0, 12, U, TOP, M.office, M.office);
  W2('z', 26, 0, 12, U, TOP, M.office, M.office, [DH('z', 26, 9, U, 1, 1, M.doorO)]);
  W2('z', 36, 0, 12, U, TOP, M.office, M.office);
  W2('z', 48, 0, 12, U, TOP, M.office, M.panel, [DH('z', 48, 6, U, 1, -1)]);
  // z=16 fent: emeleti folyosó | hálóterem, csarnok (ablakok + 2 kijárat a járdára), raktár galéria
  W2('x', 16, 0, 16, U, TOP, M.wallLab2, M.office, [DH('x', 16, 8, U, 1, 1, M.doorO)]);
  wall('x', 16, 16, 44, U, TOP, M.conc, [{ c: 17.25, w: 1.5, h: 2.25 }, { c: 42.75, w: 1.5, h: 2.25 }, { c: 23, w: 4.6, y: 0.95, h: 1.3, glass: M.glass, trim: false }, { c: 30, w: 4.6, y: 0.95, h: 1.3, glass: M.glass, trim: false }, { c: 37, w: 4.6, y: 0.95, h: 1.3, glass: M.glass, trim: false }]);
  wall('x', 16, 44, 64, U, TOP, M.conc, [{ c: 48, w: 1.4, h: 2.25 }]);
  // x=16 fent: hálóterem / kórterem | csarnok (ajtó a nyugati járdára)
  W2('z', 16, 16, 40, U, TOP, M.office, M.conc, [DH('z', 16, 34, U, -1, 1, M.doorO)]);
  W2('x', 28, 0, 16, U, TOP, M.office, M.office, [DH('x', 28, 4, U, 1, -1, M.doorO)]);

  // ================= LÉPCSŐK =================
  // 1) előtér: a nyugati fal mentén fel az irodákba (z 10.4 -> 4.4)
  stair('z', 0.12, 1.9, 10.4, 4.4, 0, U, M.tread, M.conc, M.yellow);
  rail('z', 2.0, 4.4, 10.8, U); rail('x', 10.8, 0.1, 2.0, U);
  stairRail('z', 1.95, 10.4, 4.4, 0, U);
  // 2-3) csarnok: az északi fal mentén fel a járdákra
  stair('x', 16.22, 18.0, 26, 20, 0, U, M.tread, M.steelD, M.yellow); stairRail('x', 18.02, 26, 20, 0, U);
  stair('x', 16.22, 18.0, 34, 40, 0, U, M.tread, M.steelD, M.yellow); stairRail('x', 18.02, 34, 40, 0, U);
  // 4) raktár: fel a galériára (x 58 -> 52)
  stair('x', 36.2, 38.0, 58, 52, 0, U, M.tread, M.steelD, M.yellow); stairRail('x', 36.18, 58, 52, 0, U);

  // ================= CSARNOK JÁRDÁK (catwalk) =================
  const cw = (x0, z0, x1, z1) => { box(x0, U - 0.07, z0, x1, U, z1, M.grate, true); box(x0, U - 0.2, z0, x1, U - 0.17, z1, null, false); };
  cw(16.1, 16.1, 18.4, 39.9); cw(41.6, 16.1, 43.9, 39.9); cw(18.4, 37.6, 41.6, 39.9); cw(18.4, 27, 41.6, 29); cw(18.4, 16.1, 20, 18.2); cw(40, 16.1, 41.6, 18.2);
  // tartó gerendák és oszlopok
  for (const [x0, z0, x1, z1] of [[18.3, 16.1, 18.42, 39.9], [41.58, 16.1, 41.7, 39.9], [18.4, 37.55, 41.6, 37.67], [18.4, 26.95, 41.6, 27.07], [18.4, 28.93, 41.6, 29.05]]) box(x0, U - 0.32, z0, x1, U - 0.07, z1, M.steelD, false);
  for (const z of [21, 25, 31, 36]) { box(18.2, 0, z - 0.08, 18.36, U - 0.07, z + 0.08, M.steelD, true); box(41.64, 0, z - 0.08, 41.8, U - 0.07, z + 0.08, M.steelD, true); }
  for (const x of [24, 30, 36]) { box(x - 0.08, 0, 39.7, x + 0.08, U - 0.07, 39.86, M.steelD, false); }
  rail('z', 18.4, 18.2, 27, U); rail('z', 18.4, 29, 37.6, U); rail('z', 41.6, 18.2, 27, U); rail('z', 41.6, 29, 37.6, U);
  rail('x', 37.6, 18.4, 41.6, U); rail('x', 27, 18.4, 41.6, U); rail('x', 29, 18.4, 41.6, U);
  rail('x', 18.2, 18.4, 20, U); rail('x', 18.2, 40, 41.6, U);
  // raktár galéria
  slab(44.1, 16.1, 52, 39.9, M.tread, U, M.steelD);
  for (const z of [20, 26, 32]) box(51.7, 0, z - 0.1, 51.9, U - 0.2, z + 0.1, M.steelD, true);
  rail('z', 52, 16.1, 36.1, U); rail('z', 52, 38.1, 39.9, U);
  }

  // ================= BÚTOROK, TÁRGYAK =================
  const flaskPts = [[0, 0], [0.065, 0], [0.07, 0.012], [0.02, 0.12], [0.017, 0.17], [0.021, 0.176]];
  const roundPts = [[0, 0], [0.045, 0.006], [0.07, 0.05], [0.07, 0.08], [0.045, 0.125], [0.018, 0.14], [0.016, 0.21], [0.02, 0.215]];
  const CHEM = [M.chemG, M.chemB, M.chemP, M.chemA];
  function flask(x, y, z, kind = 0, s = 1) {
    const c = CHEM[(R() * 4) | 0];
    if (kind === 0) { lathe(flaskPts, x, y, z, M.glass, 14, s); lathe([[0, 0.004], [0.06, 0.004], [0.045, 0.045], [0, 0.045]], x, y, z, c, 12, s); }
    else if (kind === 1) { lathe(roundPts, x, y, z, M.glass, 14, s); mesh(new THREE.SphereGeometry(0.06, 10, 6, 0, 6.29, Math.PI * 0.45, Math.PI * 0.55), c, x, y + 0.066 * s, z, 0, 0, 0, s); }
    else { cyl(0.012 * s, 0.15 * s, x, y, z, M.glass, 8); cyl(0.010 * s, 0.07 * s, x, y + 0.005, z, c, 8); }
  }
  // összetört lombik a földön: alja + üvegszilánkok + kiömlött vegyszer folt
  function broken(x, y, z) {
    const a = R() * 6.28;
    lathe([[0, 0], [0.065, 0], [0.07, 0.012], [0.045, 0.06]], x, y, z, M.glass, 12);
    const n = 6 + (R() * 6 | 0), pos = [];
    for (let i = 0; i < n; i++) {
      const d = 0.08 + R() * 0.35, b = a + (R() - 0.5) * 2.4, cx = x + Math.cos(b) * d, cz = z + Math.sin(b) * d, s = 0.015 + R() * 0.04, r0 = R() * 6.28;
      for (let k = 0; k < 3; k++) { const ang = r0 + k * 2.1 + (R() - 0.5) * 0.8, rr = s * (0.5 + R()); pos.push(cx + Math.cos(ang) * rr, y + 0.003 + R() * 0.01, cz + Math.sin(ang) * rr); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    const nrm = g.attributes.normal; for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
    K.put(g, M.glass);
    decal(['chemG', 'chemY', 'chemP'][(R() * 3) | 0], (R() * 3) | 0, 0.5 + R() * 0.5, x + Math.cos(a) * 0.15, y + 0.004, z + Math.sin(a) * 0.15);
  }
  // labor pult: szekrények alul, fekete lap, reagens polc felül (a k irányba néz)
  function labBench(x, z, k, len = 3.0, y = G, opts = {}) {
    const f = frame(x, z, k);
    f.b(-len / 2, y, -0.35, len / 2, y + 0.86, 0.32, M.cab, true);
    for (let i = 0; i < Math.round(len / 0.6); i++) { const a = -len / 2 + 0.03 + i * 0.6; f.b(a, y + 0.08, 0.32, a + 0.55, y + 0.8, 0.335, M.cabD, false); f.b(a + 0.22, y + 0.7, 0.335, a + 0.33, y + 0.72, 0.35, M.steel, false); }
    f.b(-len / 2 - 0.02, y + 0.86, -0.38, len / 2 + 0.02, y + 0.92, 0.38, M.epoxyTop, false);
    f.b(-len / 2, y, 0.3, len / 2, y + 0.08, 0.33, M.black, false);
    if (opts.shelf !== false) {
      f.b(-len / 2 + 0.1, y + 0.92, -0.36, -len / 2 + 0.14, y + 1.75, -0.32, M.steel, false); f.b(len / 2 - 0.14, y + 0.92, -0.36, len / 2 - 0.1, y + 1.75, -0.32, M.steel, false);
      f.b(-len / 2 + 0.1, y + 1.35, -0.38, len / 2 - 0.1, y + 1.38, -0.18, M.steel, false); f.b(-len / 2 + 0.1, y + 1.72, -0.38, len / 2 - 0.1, y + 1.75, -0.18, M.steel, false);
      for (let i = 0; i < len * 4; i++) { if (R() < 0.3) continue; const [wx, wz] = f.tr(-len / 2 + 0.2 + i * 0.25, -0.28); flask(wx, y + (i % 2 ? 1.38 : 1.75), wz, i % 3 === 0 ? 2 : 0, 0.9); }
    }
    const nf = 2 + (R() * 4 | 0); for (let i = 0; i < nf; i++) { const [wx, wz] = f.tr((R() - 0.5) * (len - 0.4), (R() - 0.5) * 0.5); flask(wx, y + 0.92, wz, (R() * 3) | 0, 1.1); }
    if (opts.sink) { const [wx, wz] = f.tr(len / 2 - 0.5, 0); box(wx - 0.25, y + 0.9, wz - 0.2, wx + 0.25, y + 0.925, wz + 0.2, M.steel, false); cyl(0.015, 0.35, wx, y + 0.92, wz - 0.24, M.steel, 8); }
    if (opts.scope) { const [wx, wz] = f.tr(-len / 2 + 0.5, 0.05); box(wx - 0.1, y + 0.92, wz - 0.12, wx + 0.1, y + 0.95, wz + 0.12, M.black, false); cyl(0.025, 0.3, wx, y + 0.95, wz, M.black, 8); cyl(0.035, 0.08, wx, y + 1.25, wz, M.steel, 8); }
  }
  // elszívó fülke
  function fumeHood(x, z, k, y = G) {
    const f = frame(x, z, k);
    f.b(-0.8, y, -0.35, 0.8, y + 0.88, 0.35, M.cab, true);
    f.b(-0.82, y + 0.88, -0.4, 0.82, y + 2.3, -0.36, M.steelD, true);
    f.b(-0.82, y + 0.88, -0.4, -0.78, y + 2.3, 0.38, M.whiteP, true); f.b(0.78, y + 0.88, -0.4, 0.82, y + 2.3, 0.38, M.whiteP, true);
    f.b(-0.82, y + 1.9, -0.4, 0.82, y + 2.3, 0.38, M.whiteP, true);
    f.b(-0.78, y + 1.25, 0.34, 0.78, y + 1.9, 0.36, M.glass, false);
    f.b(-0.78, y + 0.88, -0.36, 0.78, y + 0.9, 0.34, M.epoxyTop, false);
    for (let i = 0; i < 4; i++) { const [wx, wz] = f.tr(-0.5 + i * 0.33, -0.1); flask(wx, y + 0.9, wz, i % 2, 1.2); }
    const [lx, lz] = f.tr(0, 0); glow(lx, y + 1.7, lz, 2.0, 0.35, [0.7, 1, 0.75]);
  }
  function bottleShelf(x, z, k, y = G, w = 1.6, h = 2.0) {
    const f = frame(x, z, k);
    f.b(-w / 2, y, -0.2, -w / 2 + 0.04, y + h, 0.2, M.steel, true); f.b(w / 2 - 0.04, y, -0.2, w / 2, y + h, 0.2, M.steel, true);
    for (let s = 0; s < 4; s++) { const yy = y + 0.3 + s * 0.48; f.b(-w / 2, yy - 0.03, -0.2, w / 2, yy, 0.2, M.steel, false); for (let i = 0; i < w * 5; i++) if (R() < 0.7) { const [wx, wz] = f.tr(-w / 2 + 0.12 + i * 0.2, (R() - 0.5) * 0.2); if (R() < 0.5) flask(wx, yy, wz, (R() * 3) | 0, 1); else { const c = [M.chemA, M.black, M.whiteP, M.blue][(R() * 4) | 0]; cyl(0.04, 0.16 + R() * 0.08, wx, yy, wz, c, 8); } } }
    f.c(-w / 2, y, -0.2, w / 2, y + h, 0.2);
  }
  function chair(f, lx, lz, y, fallen = false) {
    if (fallen) { f.b(lx - 0.22, y, lz - 0.22, lx + 0.22, y + 0.05, lz + 0.22, M.black, false); f.b(lx - 0.22, y + 0.05, lz - 0.25, lx + 0.22, y + 0.45, lz - 0.2, M.black, false); return; }
    f.b(lx - 0.22, y + 0.44, lz - 0.22, lx + 0.22, y + 0.5, lz + 0.22, M.black, false);
    f.b(lx - 0.2, y + 0.55, lz - 0.26, lx + 0.2, y + 0.95, lz - 0.22, M.black, false);
    f.cy(0.025, 0.44, lx, y, lz, M.steelD, 6); f.b(lx - 0.25, y, lz - 0.03, lx + 0.25, y + 0.04, lz + 0.03, M.steelD, false); f.b(lx - 0.03, y, lz - 0.25, lx + 0.03, y + 0.04, lz + 0.25, M.steelD, false);
  }
  function desk(x, z, k, y = G, mon = true, scr = M.scr1) {
    const f = frame(x, z, k);
    f.b(-0.8, y + 0.72, -0.4, 0.8, y + 0.76, 0.4, M.woodL, false);
    f.b(-0.78, y, -0.38, -0.74, y + 0.72, 0.38, M.steelD, false); f.b(0.74, y, -0.38, 0.78, y + 0.72, 0.38, M.steelD, false); f.b(-0.74, y + 0.3, -0.38, 0.74, y + 0.72, -0.35, M.steelD, false);
    if (mon) { f.b(-0.28, y + 0.76, -0.3, 0.28, y + 1.16, -0.22, M.black, false); f.b(-0.25, y + 0.79, -0.219, 0.25, y + 1.13, -0.215, scr, false); f.b(-0.05, y + 0.76, -0.3, 0.05, y + 0.8, -0.2, M.black, false); f.b(-0.25, y + 0.76, 0.0, 0.2, y + 0.78, 0.16, M.black, false); const [wx, wz] = f.tr(0, 0.1); glow(wx, y + 1.0, wz, 1.6, 0.25, scr === M.scr2 ? [1, 0.2, 0.15] : [0.3, 1, 0.45]); }
    if (R() < 0.5) f.b(0.3, y + 0.76, -0.1, 0.6, y + 0.78, 0.2, M.whiteP, false);
    f.c(-0.8, y, -0.4, 0.8, y + 0.77, 0.4);
    chair(f, 0, 0.75, y, R() < 0.3);
  }
  function bed(x, z, k, y = G, bloody = false, straps = false) {
    const f = frame(x, z, k);
    f.b(-0.45, y + 0.5, -1.0, 0.45, y + 0.56, 1.0, M.steel, false);
    for (const sx of [-0.42, 0.42]) for (const sz of [-0.95, 0.95]) f.b(sx - 0.02, y, sz - 0.02, sx + 0.02, y + 0.5, sz + 0.02, M.steel, false);
    f.b(-0.42, y + 0.56, -0.97, 0.42, y + 0.68, 0.97, M.mattress, false);
    f.b(-0.43, y + 0.68, -0.6, 0.43, y + 0.7, 0.97, bloody ? M.sheetB : M.sheet, false);
    f.b(-0.45, y + 0.5, -1.04, 0.45, y + 1.0, -1.0, M.steel, false);
    f.b(-0.3, y + 0.68, -0.95, 0.3, y + 0.76, -0.7, M.whiteP, false);
    if (straps) for (const sz of [-0.5, 0.1, 0.6]) f.b(-0.46, y + 0.6, sz - 0.04, 0.46, y + 0.72, sz + 0.04, M.rubber, false);
    f.c(-0.45, y, -1.04, 0.45, y + 0.7, 1.0);
  }
  function ivStand(x, z, y = G) { cyl(0.012, 1.8, x, y, z, M.steel, 6); box(x - 0.2, y, z - 0.02, x + 0.2, y + 0.03, z + 0.02, M.steelD, false); box(x - 0.02, y, z - 0.2, x + 0.02, y + 0.03, z + 0.2, M.steelD, false); box(x - 0.05, y + 1.5, z - 0.02, x + 0.05, y + 1.7, z + 0.02, M.glass, false); }
  function curtainRail(x0, z0, x1, z1, y = G) { box(x0, y + 2.4, z0, x1, y + 2.43, z1, M.steel, false); }
  function curtain(x0, z0, x1, z1, y = G) { const g = new THREE.PlaneGeometry(Math.hypot(x1 - x0, z1 - z0), 1.9, 8, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9) * 0.06); g.computeVertexNormals(); mesh(g, M.sheet, (x0 + x1) / 2, y + 1.45, (z0 + z1) / 2, Math.atan2(-(z1 - z0), x1 - x0)); }
  function lockers(ax, k, a0, a1, y, side, mat = M.steel) {
    const d0 = k + side * 0.1, d1 = k + side * 0.55;
    const B = (p0, q0, p1, q1, e0, e1, m, c) => ax === 'x' ? box(p0, q0, Math.min(e0, e1), p1, q1, Math.max(e0, e1), m, c) : box(Math.min(e0, e1), q0, p0, Math.max(e0, e1), q1, p1, m, c);
    B(a0, y, a1, y + 1.9, d0, d1, mat, true);
    const n = Math.floor((a1 - a0) / 0.45);
    for (let i = 0; i < n; i++) { const a = a0 + i * 0.45; B(a + 0.43, y + 0.05, a + 0.45, y + 1.85, d1, d1 + side * 0.01, M.black, false); for (let s = 0; s < 3; s++) B(a + 0.1, y + 1.5 + s * 0.06, a + 0.33, y + 1.52 + s * 0.06, d1, d1 + side * 0.012, M.black, false); }
  }
  function serverRack(x, z, k, y = G) {
    const f = frame(x, z, k);
    f.b(-0.32, y, -0.5, 0.32, y + 2.1, 0.5, M.black, true);
    for (let i = 0; i < 9; i++) { const yy = y + 0.2 + i * 0.2; f.b(-0.28, yy, 0.5, 0.28, yy + 0.16, 0.51, M.steelD, false); for (let j = 0; j < 3; j++) if (R() < 0.7) f.b(-0.24 + j * 0.05, yy + 0.06, 0.51, -0.22 + j * 0.05, yy + 0.08, 0.515, R() < 0.2 ? M.ledR : R() < 0.5 ? M.ledB : M.led, false); }
  }
  // gömbölyű minta tartály (üveg henger, kupolás fém tető / talp, zölden világító folyadék, benne valami...)
  function specimenTank(x, z, isBroken = false, y = G, r = 0.72) {
    lathe([[0, 0], [r + 0.1, 0], [r + 0.12, 0.08], [r + 0.08, 0.3], [r * 0.6, 0.42], [0, 0.44]], x, y, z, M.steelD, 24);
    lathe([[0, 3.0], [r * 0.6, 3.02], [r + 0.08, 3.14], [r + 0.1, 3.3], [r * 0.8, 3.5], [r * 0.3, 3.6], [0, 3.62]], x, y, z, M.steelD, 24);
    cyl(0.08, TOP - 3.8, x, y + 3.6, z, M.steelD, 8);
    box(x - r - 0.13, y, z - r - 0.13, x + r + 0.13, y + 0.01, z + r + 0.13, M.hazard, false, { ro: 0 });
    if (!isBroken) {
      lathe([[r, 0.36], [r, 3.04]], x, y, z, M.glassT, 28);
      lathe([[0, 0.4], [r - 0.04, 0.4], [r - 0.04, 2.6], [r * 0.5, 2.66], [0, 2.68]], x, y, z, M.liquid, 24);
      // valami van benne (összegömbölyödött test)
      mesh(new THREE.CapsuleGeometry(0.17, 0.55, 4, 10), M.specimen, x, y + 1.35, z, R() * 3, 0.3, 0.5);
      mesh(new THREE.SphereGeometry(0.14, 10, 8), M.specimen, x + 0.08, y + 1.85, z + 0.05);
      mesh(new THREE.CapsuleGeometry(0.05, 0.4, 3, 6), M.specimen, x - 0.15, y + 1.5, z + 0.12, 0, 1.0, 0.4);
      for (let i = 0; i < 6; i++) mesh(new THREE.SphereGeometry(0.02 + R() * 0.02, 6, 4), M.bubble, x + (R() - 0.5) * r, y + 0.6 + R() * 1.8, z + (R() - 0.5) * r);
      glow(x, y + 1.6, z, 3.6, 0.85, [0.3, 1, 0.45]);
      col(x - r * 0.85, y, z - r * 0.85, x + r * 0.85, y + 3.6, z + r * 0.85);
    } else {
      // összetört: csak a talpnál maradt üvegperem, szilánkok, kiömlött folyadék, véres nyom kifelé
      lathe([[r, 0.36], [r, 0.62]], x, y, z, M.glassT, 28);
      for (let i = 0; i < 5; i++) { const a = R() * 6.28; mesh(new THREE.ConeGeometry(0.08 + R() * 0.06, 0.3 + R() * 0.5, 3), M.glassT, x + Math.cos(a) * r, y + 0.7, z + Math.sin(a) * r, a, (R() - 0.5) * 0.4, (R() - 0.5) * 0.4); }
      for (let i = 0; i < 4; i++) broken(x + (R() - 0.5) * 3, y, z + (R() - 0.5) * 3);
      decal('chemG', 1, 3.2, x + 0.5, y + 0.006, z - 0.4); decal('chemG', 2, 2.0, x - 0.9, y + 0.007, z + 0.9); decal('trail', 1, 2.2, x + 1.8, y + 0.008, z + 0.4, null, 0.3);
      glow(x, y + 1.0, z, 2.6, 0.5, [0.3, 1, 0.45]);
      col(x - r * 0.85, y, z - r * 0.85, x + r * 0.85, y + 0.6, z + r * 0.85);
    }
  }
  // nagy álló fém tartály (kupolás teteje, gömbölyű alja, lábakon)
  function steelTank(x, z, r = 1.2, h = 4.2, y = G, mat = M.steel) {
    const b = 0.5, top = y + b + h;
    lathe([[0, 0], [r * 0.5, 0.02], [r * 0.85, r * 0.22], [r, r * 0.55], [r, h - r * 0.55], [r * 0.85, h - r * 0.22], [r * 0.5, h - 0.02], [0, h]], x, y + b, z, mat, 28);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.785; box(x + Math.cos(a) * r * 0.75 - 0.06, y, z + Math.sin(a) * r * 0.75 - 0.06, x + Math.cos(a) * r * 0.75 + 0.06, y + b + 0.3, z + Math.sin(a) * r * 0.75 + 0.06, M.steelD, false); }
    for (const hh of [h * 0.3, h * 0.7]) cyl(r + 0.02, 0.06, x, y + b + hh, z, M.steelD, 28);
    box(x - 0.25, y + b + h * 0.45, z + r - 0.02, x + 0.25, y + b + h * 0.45 + 0.35, z + r + 0.06, M.yellow, false);
    cyl(0.1, 0.4, x, top - 0.05, z, M.steelD, 10);
    col(x - r * 0.85, y, z - r * 0.85, x + r * 0.85, top, z + r * 0.85);
  }
  // fekvő gömbölyű tartály (kapszula) nyergeken
  function capTank(x, z, len, r, axis = 'x', y = G, mat = M.steel) {
    const cy0 = y + r + 0.35;
    const g = new THREE.CapsuleGeometry(r, len, 8, 24);
    mesh(g, mat, x, cy0, z, axis === 'x' ? 0 : Math.PI / 2, 0, Math.PI / 2);
    for (const s of [-len / 3, len / 3]) { const [px, pz] = axis === 'x' ? [x + s, z] : [x, z + s]; box(px - (axis === 'x' ? 0.12 : r * 0.8), y, pz - (axis === 'x' ? r * 0.8 : 0.12), px + (axis === 'x' ? 0.12 : r * 0.8), cy0 - r * 0.4, pz + (axis === 'x' ? r * 0.8 : 0.12), M.steelD, false); }
    for (const s of [-len / 4, 0, len / 4]) { const [px, pz] = axis === 'x' ? [x + s, z] : [x, z + s]; mesh(new THREE.TorusGeometry(r + 0.02, 0.025, 6, 24), M.steelD, px, cy0, pz, axis === 'x' ? Math.PI / 2 : 0); }
    const hl = len / 2 + r * 0.8;
    if (axis === 'x') col(x - hl, y, z - r * 0.85, x + hl, cy0 + r * 0.85, z + r * 0.85); else col(x - r * 0.85, y, z - hl, x + r * 0.85, cy0 + r * 0.85, z + hl);
  }
  function pipe(x0, y0, z0, x1, y1, z1, r = 0.08, mat = M.green) {
    const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), L2 = a.distanceTo(b);
    const g = new THREE.CylinderGeometry(r, r, L2, 10); g.translate(0, L2 / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    g.applyQuaternion(q); g.translate(x0, y0, z0); K.put(g, mat);
    const n = Math.max(1, Math.floor(L2 / 2)); for (let i = 1; i < n; i++) { const p = a.clone().lerp(b, i / n); const gg = new THREE.CylinderGeometry(r + 0.02, r + 0.02, 0.06, 10); gg.applyQuaternion(q); gg.translate(p.x, p.y, p.z); K.put(gg, M.steelD); }
  }
  function crateStack(x, z, y = G, n = 2) { for (let i = 0; i < n; i++) item(i % 2 ? 'ladaB' : 'ladaA', x + (R() - 0.5) * 0.1, y + i, z + (R() - 0.5) * 0.1, (R() - 0.5) * 0.3); }
  function bodyBag(x, z, ry, y = G) { mesh(new THREE.CapsuleGeometry(0.22, 1.3, 4, 10), M.bag, x, y + 0.2, z, ry, 0, Math.PI / 2, [1, 1, 0.8]); }
  function bunk(x, z, k, y) { const f = frame(x, z, k); for (const yy of [0, 1.1]) { f.b(-0.45, y + 0.35 + yy, -1.0, 0.45, y + 0.4 + yy, 1.0, M.steelD, false); f.b(-0.43, y + 0.4 + yy, -0.97, 0.43, y + 0.52 + yy, 0.97, M.mattress, false); f.b(-0.44, y + 0.52 + yy, -0.3, 0.44, y + 0.54 + yy, 0.97, R() < 0.3 ? M.sheetB : M.sheet, false); } for (const sx of [-0.43, 0.43]) for (const sz of [-0.98, 0.98]) f.b(sx - 0.025, y, sz - 0.025, sx + 0.025, y + 1.9, sz + 0.025, M.steelD, false); f.c(-0.45, y, -1.0, 0.45, y + 1.9, 1.0); }
  function table(x, z, w, d, y = G, mat = M.woodL) { box(x - w / 2, y + 0.72, z - d / 2, x + w / 2, y + 0.76, z + d / 2, mat, false); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(x + sx * (w / 2 - 0.06) - 0.025, y, z + sz * (d / 2 - 0.06) - 0.025, x + sx * (w / 2 - 0.06) + 0.025, y + 0.72, z + sz * (d / 2 - 0.06) + 0.025, M.steelD, false); col(x - w / 2, y, z - d / 2, x + w / 2, y + 0.76, z + d / 2); }
  function writing(ax, k, c, y, side, text, seed, w) { bloodText(text, seed, ax, k, c, y, side, w); }

  if (big) return buildBigLab({ K, M, W2, plate, warn, writing, alarmL, flask, broken, labBench, fumeHood, bottleShelf, chair, desk, bed, ivStand, curtainRail, curtain, lockers, serverRack, specimenTank, steelTank, capTank, pipe, crateStack, bodyBag, bunk, table });
  // ================= SZOBÁK =================
  // ---- ELŐTÉR (0..16, 0..12) ----
  {
    const y = G;
    // lezárt üveg bejárat (kint sötét éjszaka), láncokkal
    box(6.7, y, -0.25, 9.3, y + 2.5, -0.12, M.night, false);
    box(6.75, y, -0.04, 7.95, y + 2.48, 0.0, M.glass, false); box(8.05, y, -0.04, 9.25, y + 2.48, 0.0, M.glass, false);
    for (const x of [6.72, 7.97, 9.27]) box(x - 0.04, y, -0.06, x + 0.04, y + 2.5, 0.02, M.steelD, false);
    for (let i = 0; i < 9; i++) mesh(new THREE.TorusGeometry(0.035, 0.01, 4, 8), M.steel, 7.6 + i * 0.09, y + 1.15 + Math.sin(i * 0.7) * 0.05, 0.06, 0, 0, i % 2 ? Math.PI / 2 : 0);
    col(6.7, y, -0.3, 9.3, y + 2.5, 0.05);
    plate('LEZÁRVA – KARANTÉN', 'x', 0, 8, y + 2.75, 1, 2.0, '#c22020', '#ffffff');
    // recepció pult
    box(3.0, y, 7.0, 7.5, y + 1.05, 7.6, M.woodL, true); box(2.9, y + 1.05, 6.9, 7.6, y + 1.1, 7.7, M.epoxyTop, false); box(3.0, y, 7.6, 3.6, y + 1.05, 9.8, M.woodL, true);
    desk(5, 8.6, 2, y, true, M.scr2);
    plate('BIOLAB-7  ·  RECEPCIÓ', 'x', 12, 8, y + 2.6, -1, 2.6, '#1d2a22', '#9affb0');
    // váró: székek (felborítva), halott növény, újságok
    for (let i = 0; i < 4; i++) { const f = frame(12.5 + i * 0.7 - 1, 1.2, 0); chair(f, 0, 0, y, i === 2); }
    cyl(0.25, 0.45, 14.8, y, 1.0, M.red, 10, 0.2); mesh(new THREE.IcosahedronGeometry(0.3, 0), M.flesh, 14.8, y + 0.7, 1.0);
    decal('trail', 0, 2.4, 9, y + 0.005, 9.5, null, 1.4); decal('blood', 1, 1.0, 10.2, y + 0.006, 11.0); decal('paper', 0, 0.32, 12, y + 0.006, 4); decal('paperB', 1, 0.32, 5.5, y + 0.006, 5); decal('hand', 0, 0.8, 15.88, 1.3, 9.5, [-1, 0], 0);
    writing('z', 16, 9, y + 2.2, -1, 'NE MENJ BE', 7711, 2.8);
    lamp(5, U - 0.2, 4, 'flick'); lamp(11, U - 0.2, 4, 'on', 'x', { I: 0.6 }); lamp(11, U - 0.2, 9, 'off');
    addSpawn(10, y, 6); addSpawn(13, y, 9);
  }
  // ---- ORVOSI SZOBA (16..36, 0..12) ----
  {
    const y = G;
    for (let i = 0; i < 4; i++) { const x = 19 + i * 4.5; bed(x, 3.2, 0, y, i === 1 || i === 3, i === 3); ivStand(x + 0.8, 2.0, y); curtainRail(x - 2.1, 1.0, x - 2.08, 5.6, y); if (i !== 2) curtain(x - 2.1, 1.1, x - 2.1, 5.2, y); }
    for (let i = 0; i < 3; i++) item('iratszekreny', 34.9, y, 6 + i * 1.0, -Math.PI / 2);
    labBench(22, 11.4, 2, 4.0, y, { shelf: false, sink: true });
    decal('blood', 0, 1.2, 23.5, y + 0.006, 5.0); decal('smear', 0, 1.1, 30, y + 0.006, 7); decal('scratch', 1, 1.0, 35.88, 1.5, 3, [-1, 0], 0); decal('hand', 1, 0.7, 16.12, 1.4, 6, [1, 0], 0);
    writing('x', 12, 30.5, y + 2.0, -1, 'MIND MEGHALTAK', 7712, 3.2);
    lamp(20, U - 0.2, 6, 'on', 'x', { I: 0.7 }); lamp(27, U - 0.2, 6, 'flick'); lamp(33, U - 0.2, 6, 'off');
    alarmL('x', 0, 26, 2.8, 1);
    addSpawn(26, y, 7.5); addSpawn(32, y, 3);
  }
  // ---- BIZTONSÁGI IRODA (36..48, 0..12) ----
  {
    const y = G;
    // monitor fal
    for (let i = 0; i < 6; i++) wallPlane('x', 0, 38.5 + i * 1.4, y + 1.9 + (i % 2) * 0.0, 1.2, 0.8, 1, [M.scr1, M.scr3, M.scr2][i % 3], 0.06);
    for (let i = 0; i < 6; i++) wallPlane('x', 0, 38.5 + i * 1.4, y + 2.8, 1.2, 0.7, 1, i === 4 ? M.scr2 : M.scr1, 0.06);
    glow(42, 2.2, 1.2, 4, 0.6, [0.35, 1, 0.5]);
    desk(40, 2.4, 0, y, true, M.scr3); desk(44, 2.4, 0, y, true, M.scr2);
    lockers('z', 48, 5.5, 11.6, y, -1);
    box(36.2, y, 9.6, 37.0, y + 2.0, 11.8, M.steelD, true); for (let i = 0; i < 4; i++) box(36.5, y + 0.4 + i * 0.4, 9.7, 37.05, y + 0.43 + i * 0.4, 11.7, M.steel, false);
    decal('blood', 2, 1.1, 41, y + 0.006, 7); decal('paperB', 0, 0.32, 43, y + 0.006, 6.6); decal('scratch', 0, 1.0, 47.88, 1.6, 3.5, [-1, 0], 0.2);
    lamp(42, U - 0.2, 6, 'flick'); lamp(42, U - 0.2, 10, 'red');
    addSpawn(42, y, 8);
  }
  // ---- SZERVERTEREM (48..64, 0..12) ----
  {
    const y = G;
    for (let r2 = 0; r2 < 3; r2++) for (let i = 0; i < 6; i++) serverRack(51 + i * 1.6 - (i > 2 ? -0.6 : 0), 3 + r2 * 3.2, r2 % 2 ? 2 : 0, y);
    for (let i = 0; i < 4; i++) pipe(48.2, 3.2, 2 + i * 2.6, 63.8, 3.2, 2 + i * 2.6, 0.05, M.black);
    decal('blood', 1, 0.8, 58, y + 0.006, 10.6); decal('trail', 2, 2.0, 55, y + 0.006, 10.9, null, 0);
    lamp(52, U - 0.2, 7.8, 'on', 'x', { I: 0.45, R: 6 }); lamp(60, U - 0.2, 4.6, 'flick');
    glow(56, 1.2, 4.6, 5, 0.35, [0.25, 0.5, 1]); glow(56, 1.2, 7.8, 5, 0.35, [0.25, 0.5, 1]);
    addSpawn(56, y, 6.2); addSpawn(62, y, 10.8);
  }
  // ---- FŐFOLYOSÓ (z 12..16) ----
  {
    const y = G;
    for (let x = 4; x < 64; x += 6) lamp(x, U - 0.2, 14, x === 22 || x === 46 ? 'flick' : x === 34 ? 'off' : 'on', 'z', { I: 0.6 });
    alarmL('x', 16, 12, 2.7, -1); alarmL('x', 16, 47, 2.7, -1);
    plate('← ELŐTÉR · ORVOSI · BIZTONSÁG · SZERVER →', 'x', 12, 32, y + 2.7, 1, 3.4);
    plate('TARTÁLY CSARNOK', 'x', 16, 30, y + 3.2, -1, 2.4, '#c9a21a', '#151515');
    plate('VEGYI LABOR', 'x', 16, 8, y + 2.55, -1, 1.4); plate('RAKTÁR', 'x', 16, 56, y + 3.2, -1, 1.4);
    pipe(0.2, 3.1, 15.6, 63.8, 3.1, 15.6, 0.07, M.green); pipe(0.2, 2.95, 15.6, 63.8, 2.95, 15.6, 0.05, M.red);
    decal('trail', 0, 3.0, 20, y + 0.005, 13.6, null, 0.1); decal('blood', 0, 0.9, 36, y + 0.006, 14.4); decal('dirt', 1, 2.0, 50, y + 0.004, 14); decal('hand', 2, 0.7, 44, 1.2, 15.88, [0, -1], 0);
    broken(13, y, 13.2); broken(48, y, 15.0);
    writing('x', 16, 40, y + 2.0, -1, 'ELSZABADULT', 7713, 3.0);
    addSpawn(4, y, 14); addSpawn(20, y, 14); addSpawn(40, y, 14); addSpawn(60, y, 14);
  }
  // ---- VEGYI LABOR (0..16, 16..28) ----
  {
    const y = G;
    labBench(5, 20.5, 0, 4.0, y, { sink: true }); labBench(11, 20.5, 0, 4.0, y, { scope: true });
    labBench(5, 24.2, 2, 4.0, y); labBench(11, 24.2, 2, 4.0, y, { sink: true });
    fumeHood(0.6, 18.5, 1, y); fumeHood(0.6, 26.0, 1, y);
    bottleShelf(15.6, 18.2, 3, y); bottleShelf(2.0, 27.6, 2, y);
    item('hordo', 14.8, y, 26.8); item('hordo', 14.2, y, 27.3, 0.5);
    warn('VESZÉLY', 'MÉRGEZŐ VEGYSZER', 'z', 0, 22.3, y + 1.9, 1);
    for (let i = 0; i < 5; i++) broken(2 + R() * 12, y, 17 + R() * 10);
    decal('chemP', 1, 1.4, 8, y + 0.006, 22.4); decal('blood', 2, 0.9, 13, y + 0.007, 22.5);
    lamp(5, U - 0.2, 20.5, 'on', 'x', { I: 0.7 }); lamp(11, U - 0.2, 20.5, 'flick'); lamp(8, U - 0.2, 25.5, 'on', 'x', { I: 0.55 });
    addSpawn(8, y, 22.4); addSpawn(14, y, 17.4);
  }
  // ---- BIO LABOR (0..16, 28..40) ----
  {
    const y = G;
    labBench(6, 31, 0, 5.0, y, { scope: true }); labBench(6, 35.5, 2, 5.0, y, { sink: true });
    // minta üvegek (befőttes üvegben valami)
    for (let i = 0; i < 6; i++) { const x = 0.6, z = 29 + i * 0.6; cyl(0.12, 0.3, x, y + 1.15, z, M.glassT, 12); cyl(0.1, 0.22, x, y + 1.16, z, M.chemA, 10); mesh(new THREE.SphereGeometry(0.06, 6, 5), M.flesh, x, y + 1.27, z); }
    box(0.1, y, 28.6, 0.9, y + 1.15, 32.4, M.cab, true);
    // ketrecek
    for (let i = 0; i < 3; i++) { const x = 10 + i * 1.3, z = 39.3; box(x - 0.55, y + 0.9, z - 0.45, x + 0.55, y + 1.6, z + 0.45, M.grate, false); box(x - 0.56, y + 0.88, z - 0.46, x + 0.56, y + 0.9, z + 0.46, M.steelD, false); if (i === 1) decal('blood', 1, 0.5, x, y + 0.91, z); }
    box(9.3, y, 38.8, 14.1, y + 0.88, 39.9, M.steelD, true);
    // boncoló asztal
    box(11.4, y + 0.85, 31.6, 14.4, y + 0.9, 32.6, M.steel, false); cyl(0.12, 0.85, 12.9, y, 32.1, M.steelD, 10); col(11.4, y, 31.6, 14.4, y + 0.9, 32.6);
    mesh(new THREE.CapsuleGeometry(0.2, 1.1, 4, 10), M.sheetB, 12.9, y + 1.1, 32.1, 0, 0, Math.PI / 2);
    decal('blood', 0, 1.2, 13.5, y + 0.006, 33.5); decal('trail', 2, 2.4, 13.6, y + 0.007, 35.8, null, 1.5);
    writing('x', 28, 7, y + 2.2, 1, 'SEGÍTSÉG', 7714, 2.8);
    lamp(6, U - 0.2, 33.2, 'flick'); lamp(12.5, U - 0.2, 32, 'on', 'x', { I: 0.6 });
    addSpawn(8, y, 33.2); addSpawn(14, y, 36.5);
  }
  // ---- TARTÁLY CSARNOK (16..44, 16..40), dupla magas ----
  {
    const y = G;
    const tanks = [[22.5, 22.5], [26.5, 22.5], [33.5, 22.5], [37.5, 22.5], [22.5, 33.5], [26.5, 33.5], [33.5, 33.5], [37.5, 33.5]];
    tanks.forEach(([x, z], i) => specimenTank(x, z, i === 5));
    // vezérlő pult a híd alatt
    box(28, y, 27.4, 32, y + 0.95, 28.6, M.steelD, true); box(27.9, y + 0.95, 27.3, 32.1, y + 1.05, 28.7, M.black, false);
    for (let i = 0; i < 3; i++) { box(28.3 + i * 1.3, y + 1.05, 28.0, 29.3 + i * 1.3, y + 1.65, 28.1, M.black, false); box(28.35 + i * 1.3, y + 1.08, 27.99, 29.25 + i * 1.3, y + 1.6, 27.995, i === 1 ? M.scr2 : M.scr1, false); }
    for (let i = 0; i < 12; i++) box(28.2 + i * 0.3, y + 1.05, 27.5, 28.3 + i * 0.3, y + 1.08, 27.6, i % 3 ? M.led : M.ledR, false);
    glow(30, 1.6, 27, 3, 0.5, [1, 0.3, 0.2]);
    // csövek a mennyezeten és a tartályok tetejétől
    for (const z of [20.0, 36.0]) { pipe(16.2, 6.5, z, 43.8, 6.5, z, 0.14, M.green); pipe(16.2, 6.8, z + 0.5, 43.8, 6.8, z + 0.5, 0.09, M.steelD); }
    for (const [x, z] of tanks) if (!(x === 26.5 && z === 33.5)) pipe(x, TOP - 0.2, z, x, 6.5, z < 28 ? 20.0 : 36.0, 0.06, M.steelD);
    // kábelek a padlón, sárga-fekete jelölés
    for (const z of [18.6, 37.0]) box(20.5, y, z - 0.06, 39.5, y + 0.004, z + 0.06, M.hazard, false);
    box(28.5, y, 16.1, 31.5, y + 0.004, 18.4, M.hazard, false);
    warn('VESZÉLY', 'BIOLÓGIAI ANYAG', 'x', 16, 25.5, y + 1.8, 1, 0.8); warn('VESZÉLY', 'BIOLÓGIAI ANYAG', 'x', 16, 34.5, y + 1.8, 1, 0.8);
    decal('blood', 2, 1.6, 29, y + 0.006, 31); decal('hand', 0, 0.8, 43.88, 1.4, 30, [-1, 0], 0); decal('scratch', 2, 1.4, 16.12, 2.0, 30.5, [1, 0], 0);
    writing('z', 44, 28, U + 1.9, -1, 'NEM VAGYUNK EGYEDÜL', 7715, 4.4);
    for (const [x, z] of [[24.5, 20.5], [35.5, 20.5], [24.5, 35.5], [35.5, 35.5]]) lamp(x, 6.3, z, x > 30 && z > 30 ? 'flick' : 'on', 'x', { hang: TOP - 0.2, R: 9, I: 0.55 });
    lamp(30, 6.3, 28, 'flick', 'x', { hang: TOP - 0.2, R: 8, I: 0.5 });
    lamp(17.2, TOP - 0.2, 24, 'on', 'z', { R: 6, I: 0.5 }); lamp(42.8, TOP - 0.2, 32, 'on', 'z', { R: 6, I: 0.5 }); lamp(30, TOP - 0.2, 38.8, 'on', 'x', { R: 6, I: 0.5 });
    alarmL('z', 16, 19, 5.6, 1); alarmL('z', 44, 37, 5.6, -1);
    addSpawn(30, y, 31.3); addSpawn(20, y, 28); addSpawn(40, y, 28); addSpawn(30, y, 20); addSpawn(19.5, y, 38.5);
    addSpawn(17.2, U, 31); addSpawn(42.8, U, 24); addSpawn(30, U, 28); addSpawn(35, U, 38.8);
    addSeek(30, y, 31.3);
  }
  // ---- RAKTÁR (44..64, 16..40) + galéria ----
  {
    const y = G;
    // magas polcsorok ládákkal és hordókkal
    for (const x of [56, 60.5]) {
      for (const z0 of [18.5, 27.0]) {
        const z1 = z0 + 7.5;
        for (const zz of [z0, z1]) box(x - 0.6, y, zz - 0.06, x + 0.6, y + 4.6, zz + 0.06, M.steelD, false);
        for (const hh of [0.15, 1.6, 3.05, 4.5]) { box(x - 0.6, y + hh, z0, x + 0.6, y + hh + 0.08, z1, M.yellow, false); }
        col(x - 0.6, y, z0 - 0.06, x + 0.6, y + 4.6, z1 + 0.06);
        for (const hh of [0.23, 1.68, 3.13]) for (let zz = z0 + 0.6; zz < z1 - 0.5; zz += 1.25) { if (R() < 0.25) continue; if (R() < 0.6) item(R() < 0.5 ? 'ladaA' : 'ladaB', x + (R() - 0.5) * 0.1, y + hh, zz, (R() - 0.5) * 0.2, 1, {}, false); else item('hordo', x, y + hh, zz, R() * 3, 1, {}, false); }
      }
    }
    crateStack(47, 18, y, 2); crateStack(48.2, 18.2, y, 1); crateStack(46.6, 37.5, y, 3);
    capTank(48, 29.5, 3.2, 0.75, 'z', y, M.steel);
    for (let i = 0; i < 4; i++) item('hordo', 62.8, y, 19 + i * 0.75, R() * 3);
    broken(53, y, 30); broken(50, y, 22.5);
    decal('trail', 1, 3.0, 58.2, y + 0.006, 26, null, 1.57); decal('blood', 2, 1.2, 58.2, y + 0.007, 24.4); decal('chemY', 0, 1.6, 62.6, y + 0.006, 21.5);
    for (const x of [54, 58.2, 62.5]) for (const z of [22, 30.5, 38.5]) lamp(x, 6.3, z, x === 62.5 && z === 30.5 ? 'flick' : (x === 54 && z === 38.5 ? 'off' : 'on'), 'z', { hang: TOP - 0.2, R: 8, I: 0.5 });
    for (const z of [21, 29, 36]) lamp(48, U - 0.2, z, z === 29 ? 'flick' : 'on', 'z', { R: 5.5, I: 0.45 });
    // galéria (fent): ládák, ágy, irat
    crateStack(45.2, 17.4, U, 1); crateStack(45.2, 38.6, U, 2); bed(46, 31, 1, U, true); item('iratszekreny', 44.6, U, 25, Math.PI / 2);
    plate('B-SZINT RAKTÁR', 'z', 64, 28, y + 4.6, -1, 2.0);
    addSpawn(58.2, y, 23); addSpawn(50, y, 34); addSpawn(62.5, y, 38.6); addSpawn(48, U, 21); addSpawn(49, U, 35);
  }
  // ---- DÉLI FOLYOSÓ (z 40..44) ----
  {
    const y = G;
    for (let x = 4; x < 64; x += 6) lamp(x, U - 0.2, 42, x === 28 || x === 52 ? 'flick' : x === 16 ? 'red' : 'on', 'z', { I: 0.55 });
    plate('HULLAHÁZ', 'x', 44, 7, y + 2.55, -1, 1.4); plate('ELKÜLÖNÍTŐ', 'x', 44, 23, y + 2.55, -1, 1.6, '#c22020', '#fff'); plate('KAZÁNHÁZ', 'x', 44, 40, y + 2.55, -1, 1.4); plate('FERTŐTLENÍTŐ', 'x', 44, 56, y + 2.55, -1, 1.6);
    pipe(0.2, 3.1, 43.6, 63.8, 3.1, 43.6, 0.08, M.steelD);
    decal('trail', 2, 3.2, 23, y + 0.005, 42.2, null, 0); decal('blood', 1, 1.0, 30, y + 0.006, 41.2); decal('hand', 1, 0.75, 23.9, 1.3, 43.88, [0, -1], 0); decal('scratch', 0, 1.2, 38, 1.5, 40.12, [0, 1], 0);
    broken(45, y, 42.6);
    writing('x', 44, 31, y + 2.0, -1, 'FUSS', 7716, 2.2);
    addSpawn(10, y, 42); addSpawn(30, y, 42); addSpawn(50, y, 42);
  }
  // ---- HULLAHÁZ (0..14, 44..56) ----
  {
    const y = G;
    // hűtőfiókok fala (3 x 6)
    box(0.1, y, 46, 1.0, y + 2.4, 55.9, M.steel, true);
    for (let r2 = 0; r2 < 3; r2++) for (let i = 0; i < 6; i++) { const z = 46.2 + i * 1.6, yy = y + 0.15 + r2 * 0.75; const open = (r2 === 1 && i === 2) || (r2 === 0 && i === 4); box(1.0, yy, z, open ? 1.9 : 1.03, yy + 0.65, z + 1.45, M.whiteP, false); box(open ? 1.9 : 1.03, yy + 0.25, z + 0.6, open ? 1.95 : 1.07, yy + 0.4, z + 0.85, M.steelD, false); if (open) { box(1.0, yy - 0.02, z + 0.05, 3.0, yy + 0.02, z + 1.4, M.steel, false); col(1.0, yy - 0.02, z + 0.05, 3.0, yy + 0.65, z + 1.4); if (i === 2) mesh(new THREE.CapsuleGeometry(0.2, 1.2, 4, 10), M.sheetB, 2.0, yy + 0.2, z + 0.72, 0, 0, Math.PI / 2); } }
    // boncoló asztalok
    for (const z of [48.5, 53]) { box(5.5, y + 0.85, z - 0.45, 8.5, y + 0.9, z + 0.45, M.steel, false); cyl(0.12, 0.85, 7, y, z, M.steelD, 10); col(5.5, y, z - 0.45, 8.5, y + 0.9, z + 0.45); }
    mesh(new THREE.CapsuleGeometry(0.22, 1.3, 4, 10), M.sheetB, 7, y + 1.1, 48.5, 0, 0, Math.PI / 2);
    bodyBag(11.5, 54.6, 0.2); bodyBag(12.2, 49.5, 1.4);
    box(9.6, y + 0.85, 46.0, 10.8, y + 0.88, 46.6, M.steel, false); for (let i = 0; i < 6; i++) box(9.7 + i * 0.18, y + 0.88, 46.2, 9.76 + i * 0.18, y + 0.89, 46.45, M.steel, false);
    decal('blood', 0, 1.6, 7, y + 0.006, 50.6); decal('trail', 1, 2.6, 9.5, y + 0.007, 51.5, null, 2.2); decal('puddle', 1, 1.2, 7.2, y + 0.006, 53.6);
    writing('x', 56, 7, y + 2.0, -1, 'MÉG ÉLNEK', 7717, 3.0);
    lamp(7, U - 0.2, 48.5, 'flick'); lamp(7, U - 0.2, 53, 'on', 'x', { I: 0.5 });
    addSpawn(4, y, 50.5); addSpawn(11, y, 52);
  }
  // ---- ELKÜLÖNÍTŐ CELLÁK (14..32, 44..56) ----
  {
    const y = G;
    for (let i = 0; i < 4; i++) {
      const x0 = 14 + i * 4.5, bk = i === 2;
      wall('x', 47.6, x0 + (i === 0 ? 0.1 : 0), x0 + 4.5 - (i === 3 ? 0.1 : 0), y, U, M.steelD, [{ c: x0 + 1.7, w: 2.4, y: 0.6, h: 1.8, glass: bk ? null : M.glass, trim: false }, DH('x', 47.6, x0 + 3.6, y, -1, 1, M.doorC, 1.0, 2.2, { open: i === 1 })]);
      if (i > 0) wall('z', x0, 47.7, 55.9, y, U, M.conc);
      bed(x0 + 1.2, 53.5, 0, y, i !== 0, true);
      box(x0 + 3.3, y, 54.9, x0 + 4.2, y + 0.45, 55.8, M.whiteP, true);
      lamp(x0 + 2.25, U - 0.2, 52, i === 2 ? 'red' : i === 3 ? 'off' : 'flick', 'x', { I: 0.45, R: 5 });
      plate('CELLA ' + (i + 1), 'x', 47.6, x0 + 1.7, y + 2.85, -1, 1.0);
    }
    // az összetört cella
    for (let k = 0; k < 4; k++) broken(23 + R() * 4, y, 45.2 + R() * 2);
    decal('blood', 2, 1.8, 25, y + 0.006, 51); decal('scratch', 1, 1.4, 27.38, 1.6, 51, [-1, 0], 0); decal('scratch', 2, 1.2, 25, 1.8, 55.88, [0, -1], 0); decal('hand', 0, 0.8, 21.5, 1.5, 47.48, [0, -1], 0);
    decal('trail', 0, 3.2, 26, y + 0.006, 45.8, null, 0);
    lamp(18, U - 0.2, 45.8, 'on', 'x', { I: 0.5 }); lamp(28, U - 0.2, 45.8, 'flick');
    alarmL('x', 44, 30, 2.7, 1);
    addSpawn(16, y, 45.8); addSpawn(30, y, 45.8); addSpawn(16.5, y, 51);
  }
  // ---- KAZÁNHÁZ (32..48, 44..56) ----
  {
    const y = G;
    capTank(40, 49.2, 5.2, 1.0, 'x', y, M.steel); capTank(40, 53.8, 5.2, 0.9, 'x', y, M.rubber);
    steelTank(46.2, 54.4, 0.85, 2.0, y, M.red);
    for (const z of [49.2, 53.8]) { pipe(36.0, 1.4, z, 33.0, 1.4, z, 0.09, M.green); pipe(33.0, 1.4, z, 33.0, 3.2, z, 0.09, M.green); }
    pipe(33.0, 3.2, 45.0, 33.0, 3.2, 55.8, 0.12, M.green); pipe(47.6, 2.9, 44.5, 47.6, 2.9, 55.8, 0.1, M.red);
    item('szelep', 33.3, y + 1.1, 47.5, Math.PI / 2, 1, {}, false); item('szelep', 47.3, y + 1.3, 47.5, -Math.PI / 2, 1, {}, false);
    for (let i = 0; i < 3; i++) item('hordo', 34 + i * 0.75, y, 55.2, R() * 3);
    decal('puddle', 2, 1.6, 38, y + 0.006, 47); decal('blood', 1, 0.9, 43, y + 0.007, 46.4);
    lamp(36, U - 0.2, 46.2, 'red'); lamp(44, U - 0.2, 51.5, 'flick'); glow(40, 0.6, 51.5, 4.5, 0.5, [1, 0.45, 0.15]);
    addSpawn(36, y, 46.2); addSpawn(44.5, y, 46.2);
  }
  // ---- FERTŐTLENÍTŐ (48..64, 44..56) ----
  {
    const y = G;
    for (let i = 0; i < 4; i++) { const x = 52 + i * 3; box(x - 0.05, y, 52, x + 0.05, y + 2.3, 55.9, M.white, true); cyl(0.05, 0.1, x + 1.5, 2.6, 55.6, M.steel, 8); box(x + 1.45, 2.6, 55.6, x + 1.55, 2.65, 55.9, M.steel, false); decal('puddle', i, 0.9, x + 1.5, y + 0.006, 54.6); }
    lockers('z', 64, 44.5, 50.5, y, -1, M.blue);
    box(51, y + 0.42, 47.5, 54, y + 0.47, 47.9, M.woodL, false); col(51, y, 47.5, 54, y + 0.47, 47.9);
    // műanyag csík függöny a kamrában
    for (let i = 0; i < 9; i++) box(49.0 + i * 0.3, y + 0.3, 49.4, 49.28 + i * 0.3, y + 2.3, 49.41, M.glassT, false);
    box(48.9, y + 2.3, 49.3, 51.9, y + 2.4, 49.5, M.steelD, false);
    warn('FIGYELEM', 'FERTŐTLENÍTÉS\nKÖTELEZŐ', 'x', 44, 52, y + 1.7, 1, 0.8);
    decal('blood', 0, 1.0, 58.5, y + 0.007, 54.3); decal('hand', 2, 0.7, 60, 1.6, 52.0, [0, -1], 0);
    lamp(52, U - 0.2, 47, 'on', 'x', { I: 0.6 }); lamp(60, U - 0.2, 50, 'flick'); lamp(56, U - 0.2, 54, 'off');
    addSpawn(58, y, 47.5); addSpawn(52.5, y, 46);
  }
  // ================= EMELET =================
  // ---- IRODA (0..16, 0..12) a lépcső mellett ----
  {
    const y = U;
    desk(6, 3, 0, y, true, M.scr1); desk(10, 3, 0, y, true, M.scr3); desk(6, 7.5, 2, y, true, M.scr1); desk(10, 7.5, 2, y, false);
    for (let i = 0; i < 4; i++) item('iratszekreny', 15.6, y, 1 + i, -Math.PI / 2);
    plate('IRODÁK', 'x', 12, 10, y + 2.6, 1, 1.2);
    decal('paperT', 1, 0.32, 8, y + 0.006, 5.3); decal('paper', 2, 0.32, 12.5, y + 0.006, 9); decal('blood', 1, 0.9, 13, y + 0.006, 6);
    lamp(8, TOP - 0.2, 3, 'on', 'x', { I: 0.6 }); lamp(8, TOP - 0.2, 8, 'flick');
    addSpawn(8, y, 5.3); addSpawn(13.5, y, 10.6);
  }
  // ---- ARCHÍVUM (16..26) ----
  {
    const y = U;
    for (let i = 0; i < 4; i++) { const x = 18 + i * 2.2; box(x - 0.3, y, 1.0, x + 0.3, y + 2.4, 9.0, M.steelD, true); box(x - 0.31, y + 0.05, 1.05, x - 0.3, y + 2.35, 8.95, M.boxes, false, { uvY0: true }); box(x + 0.3, y + 0.05, 1.05, x + 0.31, y + 2.35, 8.95, M.boxes, false, { uvY0: true }); }
    decal('paper', 0, 0.32, 19, y + 0.006, 10.3); decal('paperB', 2, 0.32, 23, y + 0.006, 10.6); decal('paperT', 0, 0.32, 21.4, y + 0.006, 4);
    lamp(21, TOP - 0.2, 5, 'flick', 'z'); lamp(21, TOP - 0.2, 10.4, 'on', 'x', { I: 0.5 });
    addSpawn(21, y, 10.6);
  }
  // ---- IGAZGATÓI IRODA (26..36) ----
  {
    const y = U;
    const f = frame(31, 4, 0);
    f.b(-1.2, y + 0.75, -0.55, 1.2, y + 0.8, 0.55, M.wood); f.b(-1.15, y, -0.5, 1.15, y + 0.75, 0.5, M.wood, true);
    chair(f, 0, -0.9, y);
    box(27, y, 10.4, 30, y + 0.45, 11.6, M.red, true); box(27, y + 0.45, 11.3, 30, y + 0.95, 11.6, M.red, false);
    bottleShelf(35.4, 8, 3, y, 1.8, 2.0);
    mesh(new THREE.SphereGeometry(0.18, 12, 10), M.flesh, 30.3, y + 0.95, 4.1);
    decal('blood', 0, 1.4, 32.5, y + 0.006, 6.5); decal('trail', 0, 2.2, 31.5, y + 0.006, 9, null, 1.2);
    writing('z', 36, 6, y + 2.0, -1, 'BOCSÁSS MEG', 7718, 3.0);
    plate('IGAZGATÓ', 'x', 12, 31, y + 2.6, 1, 1.2);
    lamp(31, TOP - 0.2, 6, 'warm', 'x', { I: 0.6 });
    addSpawn(32, y, 8.5);
  }
  // ---- PIHENŐ (36..48) ----
  {
    const y = U;
    table(40, 5, 1.6, 0.9, y); table(44, 5, 1.6, 0.9, y);
    for (const [x, z] of [[39.4, 4.2], [40.6, 5.8], [43.4, 4.2], [44.6, 5.8]]) { const f = frame(x, z, z < 5 ? 0 : 2); chair(f, 0, 0, y, R() < 0.3); }
    box(36.2, y, 9.8, 37.0, y + 1.9, 10.6, M.whiteP, true);
    box(37.2, y, 10.8, 40.2, y + 0.9, 11.8, M.cab, true); box(37.1, y + 0.9, 10.7, 40.3, y + 0.95, 11.9, M.epoxyTop, false);
    item('hordo', 47.4, y, 1, 0.3);
    decal('blood', 2, 0.9, 42, y + 0.006, 8); decal('dirt', 0, 1.6, 44, y + 0.004, 9.5);
    lamp(42, TOP - 0.2, 5, 'on', 'x', { I: 0.6 }); lamp(42, TOP - 0.2, 9.5, 'off');
    addSpawn(42, y, 8.5);
  }
  // ---- MEGFIGYELŐ SZOBA (48..64) ----
  {
    const y = U;
    for (let i = 0; i < 8; i++) wallPlane('x', 0, 50 + i * 1.7, y + 2.0 + (i % 2) * 0.9, 1.5, 0.8, 1, [M.scr1, M.scr3, M.scr2, M.scr1][i % 4], 0.06);
    desk(52, 2.6, 0, y, true, M.scr2); desk(56, 2.6, 0, y, true, M.scr1); desk(60, 2.6, 0, y, true, M.scr3);
    glow(56, y + 2.2, 1.0, 6, 0.55, [0.35, 1, 0.5]);
    for (let i = 0; i < 3; i++) serverRack(51 + i * 1.0, 10.9, 2, y);
    decal('scratch', 2, 1.1, 63.88, y + 1.5, 7, [-1, 0], 0);
    lamp(56, TOP - 0.2, 7, 'flick'); lamp(61, TOP - 0.2, 9, 'red');
    addSpawn(57, y, 7.5);
  }
  // ---- EMELETI FOLYOSÓ (z 12..16) ----
  {
    const y = U;
    for (let x = 4; x < 64; x += 6) lamp(x, TOP - 0.2, 14, x === 28 ? 'off' : x === 40 ? 'flick' : 'on', 'z', { I: 0.55 });
    plate('JÁRDA ↓', 'x', 16, 17.25, y + 2.55, -1, 1.0); plate('JÁRDA ↓', 'x', 16, 42.75, y + 2.55, -1, 1.0); plate('GALÉRIA', 'x', 16, 48, y + 2.55, -1, 1.0); plate('HÁLÓTEREM', 'x', 16, 8, y + 2.55, -1, 1.2);
    decal('trail', 1, 2.6, 33, y + 0.006, 14.4, null, 0.1); decal('blood', 2, 0.8, 52, y + 0.006, 13.6);
    addSpawn(10, y, 14); addSpawn(30, y, 14); addSpawn(52, y, 14);
  }
  // ---- HÁLÓTEREM (0..16, 16..28) ----
  {
    const y = U;
    for (let i = 0; i < 4; i++) bunk(2.5 + i * 3.2, 18.6, 0, y);
    for (let i = 0; i < 4; i++) { box(1.8 + i * 3.2, y, 26.8, 3.2 + i * 3.2, y + 0.7, 27.8, M.woodL, true); }
    decal('blood', 0, 1.1, 7, y + 0.006, 23); decal('paper', 1, 0.32, 10, y + 0.006, 22);
    lamp(8, TOP - 0.2, 22, 'flick'); lamp(3, TOP - 0.2, 22, 'off');
    addSpawn(6, y, 22.5); addSpawn(13, y, 23);
  }
  // ---- ELKÜLÖNÍTŐ KÓRTEREM (0..16, 28..40) ----
  {
    const y = U;
    for (let i = 0; i < 3; i++) bed(3 + i * 3.6, 37.6, 2, y, true, true);
    for (let i = 0; i < 3; i++) ivStand(4.2 + i * 3.6, 36.2, y);
    bed(11, 31.5, 1, y, true, true);
    decal('blood', 1, 1.5, 6, y + 0.006, 33); decal('trail', 2, 2.6, 12.5, y + 0.006, 34.5, null, 0); decal('scratch', 0, 1.3, 0.12, y + 1.6, 33, [1, 0], 0);
    writing('x', 28, 8, y + 2.2, 1, 'MIND FERTŐZÖTT', 7719, 3.2);
    lamp(8, TOP - 0.2, 34, 'flick'); lamp(4, TOP - 0.2, 30.5, 'red');
    addSpawn(7, y, 31); addSpawn(14, y, 38.5);
  }
  // szétszórt összetört lombikok a folyosókon / laborokban (véletlen helyeken)
  for (let i = 0; i < 10; i++) broken(R() < 0.5 ? 2 + R() * 60 : 2 + R() * 12, G, R() < 0.5 ? 12.5 + R() * 3 : 40.5 + R() * 3);

  const map = K.finish({ name: 'LABOR', fog: { c: new THREE.Color(0x040605), n: 2.5, f: 17 } });
  return map;
}
