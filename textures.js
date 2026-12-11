// ============================================================
//  Kódból rajzolt textúrák: koszos, nedves labor
// ============================================================
import * as THREE from 'three';

export function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function make(w, h, draw, { repeat = [1, 1], srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  return t;
}

// apró zaj (por, kopás)
function speckle(g, w, h, r, n, cols, size = 2) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = cols[Math.floor(r() * cols.length)];
    const s = size * (0.5 + r());
    g.fillRect(r() * w, r() * h, s, s);
  }
}
// lágy folt
function blot(g, x, y, rad, color, alpha) {
  const gr = g.createRadialGradient(x, y, 0, x, y, rad);
  gr.addColorStop(0, `rgba(${color},${alpha})`); gr.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
}
// lefolyó koszcsík
function streak(g, r, x, y, len, wid, color, alpha) {
  const gr = g.createLinearGradient(0, y, 0, y + len);
  gr.addColorStop(0, `rgba(${color},${alpha})`); gr.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = gr;
  g.beginPath(); g.moveTo(x - wid / 2, y);
  let cx = x;
  for (let s = 0; s <= 10; s++) { cx += (r() - 0.5) * wid * 0.25; g.lineTo(cx + wid / 2 * (1 - s / 12), y + len * s / 10); }
  for (let s = 10; s >= 0; s--) { g.lineTo(x - wid / 2 * (1 - s / 12) + (r() - 0.5) * 2, y + len * s / 10); }
  g.closePath(); g.fill();
}

// folt, ami a textúra szélén átfordul (így ismétléskor nem látszik a varrat)
function blotW(g, w, h, x, y, rad, color, alpha) { for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) if (x + ox + rad > 0 && x + ox - rad < w && y + oy + rad > 0 && y + oy - rad < h) blot(g, x + ox, y + oy, rad, color, alpha); }
// --- tiszta, világos beton fal (Gilla stílus): finom felhős árnyalat, apró pórusok, alig látható foltok ---
export function wallTexture(seed = 1) {
  return make(512, 512, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#d7d5cf'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) blotW(g, w, h, r() * w, r() * h, 60 + r() * 160, r() < 0.5 ? '170,168,160' : '235,233,228', 0.08 + r() * 0.08);
    for (let i = 0; i < 5000; i++) { const v = 175 + Math.floor(r() * 60); g.fillStyle = `rgba(${v},${v - 1},${v - 5},0.18)`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
    // apró pórusok / lyukak a betonban
    for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h, rad = 0.8 + r() * 2.2; g.fillStyle = `rgba(95,92,86,${0.35 + r() * 0.35})`; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.arc(x + 0.8, y + 0.8, rad * 0.7, 0, 7); g.fill(); }
  }, { repeat: [8, 2.5] });
}

// --- nagy szürke padlólapok, vékony fuga ---
export function floorTexture(seed = 2) {
  return make(512, 512, (g, w, h) => {
    const r = rng(seed);
    const T = 256;
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      const v = 132 + Math.floor(r() * 14);
      g.fillStyle = `rgb(${v},${v},${v - 2})`; g.fillRect(x * T, y * T, T, T);
      g.save(); g.beginPath(); g.rect(x * T, y * T, T, T); g.clip();
      for (let i = 0; i < 7; i++) blot(g, x * T + r() * T, y * T + r() * T, 30 + r() * 90, r() < 0.5 ? '110,110,106' : '160,160,156', 0.12 + r() * 0.12);
      g.restore();
    }
    for (let i = 0; i < 6000; i++) { const v = 100 + Math.floor(r() * 80); g.fillStyle = `rgba(${v},${v},${v},0.16)`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
    g.strokeStyle = 'rgba(70,70,68,0.9)'; g.lineWidth = 3;
    for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(i * T, 0); g.lineTo(i * T, h); g.stroke(); g.beginPath(); g.moveTo(0, i * T); g.lineTo(w, i * T); g.stroke(); }
    g.strokeStyle = 'rgba(200,200,196,0.35)'; g.lineWidth = 1;
    for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(i * T + 3, 0); g.lineTo(i * T + 3, h); g.stroke(); g.beginPath(); g.moveTo(0, i * T + 3); g.lineTo(w, i * T + 3); g.stroke(); }
  }, { repeat: [8, 8] });
}

export function ceilingTexture(seed = 3) {
  return make(256, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#d2d1cc'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 10; i++) blotW(g, w, h, r() * w, r() * h, 30 + r() * 70, '185,184,178', 0.15);
    for (let i = 0; i < 1500; i++) { const v = 170 + Math.floor(r() * 60); g.fillStyle = `rgba(${v},${v},${v - 4},0.2)`; g.fillRect(r() * w, r() * h, 1.5, 1.5); }
  }, { repeat: [8, 8] });
}
// --- zöld fém láda: megerősített élek, csavarok, felirat, karcok ---
export function crateTexture(seed = 4, label = 'LAB-07', hazard = false) {
  return make(512, 512, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#4f5d3a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) { const v = r(); g.fillStyle = v < 0.5 ? 'rgba(30,38,20,0.25)' : 'rgba(120,135,90,0.18)'; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3); }
    // középső bordák
    for (const y of [170, 342]) { g.fillStyle = '#43502f'; g.fillRect(40, y - 10, w - 80, 20); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(40, y - 10, w - 80, 3); }
    // megerősített keret
    const fw = 40;
    g.fillStyle = '#3a4528'; g.fillRect(0, 0, w, fw); g.fillRect(0, h - fw, w, fw); g.fillRect(0, 0, fw, h); g.fillRect(w - fw, 0, fw, h);
    g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(0, 0, w, 4); g.fillRect(0, 0, 4, h);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, h - 4, w, 4); g.fillRect(w - 4, 0, 4, h);
    // sarok vasalás + csavar
    for (const [x, y] of [[0, 0], [w - 70, 0], [0, h - 70], [w - 70, h - 70]]) {
      g.fillStyle = '#6b6f66'; g.fillRect(x, y, 70, 70);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 4, y + 62, 66, 8);
      for (const [bx, by] of [[18, 18], [52, 18], [18, 52], [52, 52]]) { g.fillStyle = '#3d3f3a'; g.beginPath(); g.arc(x + bx, y + by, 5, 0, 7); g.fill(); g.fillStyle = '#9a9d95'; g.beginPath(); g.arc(x + bx - 1, y + by - 1, 2, 0, 7); g.fill(); }
    }
    // felirat (sablon festés)
    g.fillStyle = 'rgba(225,225,200,0.85)'; g.font = 'bold 64px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(label, w / 2, 256);
    g.font = 'bold 22px monospace'; g.fillText('BIO-MINTA  //  NE NYISD KI', w / 2, 300);
    if (hazard) {
      g.fillStyle = '#e6b400'; g.fillRect(w / 2 - 60, 80, 120, 70);
      g.fillStyle = '#111'; g.font = 'bold 50px sans-serif'; g.fillText('☣', w / 2, 116);
    }
    // kopás: fém kilátszik
    g.strokeStyle = 'rgba(170,170,160,0.55)'; g.lineWidth = 1.5;
    for (let i = 0; i < 40; i++) { const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 50, y + (r() - 0.5) * 12); g.stroke(); }
    // rozsda alul
    for (let i = 0; i < 6; i++) blot(g, r() * w, h - 20 - r() * 60, 30 + r() * 40, '120,70,30', 0.35);
    for (let i = 0; i < 5; i++) streak(g, r, 60 + r() * (w - 120), fw, 60 + r() * 120, 8, '60,40,20', 0.3);
  });
}

// --- átlátszó matricák (decals) ---
function decal(w, h, draw) { return make(w, h, draw, { repeat: [1, 1] }); }

export function waterStainDecal(seed = 5) {
  return decal(256, 512, (g, w, h) => {
    const r = rng(seed);
    blot(g, w / 2, 40, 110, '70,60,35', 0.5);
    for (let i = 0; i < 7; i++) streak(g, r, w / 2 + (r() - 0.5) * 140, 20, 200 + r() * 280, 10 + r() * 28, '60,52,30', 0.35 + r() * 0.3);
    blot(g, w / 2, h - 30, 90, '50,45,30', 0.25);
  });
}
export function moldDecal(seed = 6) {
  return decal(512, 512, (g, w, h) => {
    const r = rng(seed);
    for (let i = 0; i < 70; i++) {
      const a = r() * Math.PI * 2, d = Math.pow(r(), 0.7) * 200;
      blot(g, w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d * 0.7, 15 + r() * 45, r() < 0.6 ? '40,60,25' : '25,30,20', 0.35 + r() * 0.35);
    }
    for (let i = 0; i < 400; i++) { const a = r() * 7, d = r() * 230; g.fillStyle = `rgba(30,45,20,${r() * 0.6})`; g.fillRect(w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d * 0.7, 2 + r() * 3, 2 + r() * 3); }
  });
}
export function puddleDecal(seed = 7) {
  return decal(512, 512, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = 'rgba(255,255,255,1)';
    // szabálytalan tócsa alak (alpha)
    g.beginPath();
    const N = 24, base = 170;
    for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, rr = base * (0.65 + r() * 0.4); const x = w / 2 + Math.cos(a) * rr, y = h / 2 + Math.sin(a) * rr * 0.8; i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.closePath(); g.filter = 'blur(6px)'; g.fill(); g.filter = 'none';
    for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(w / 2 + (r() - 0.5) * 360, h / 2 + (r() - 0.5) * 300, 10 + r() * 25, 0, 7); g.fill(); }
  }, { srgb: false });
}
export function scratchDecal(seed = 8) {
  return decal(256, 256, (g, w, h) => {
    const r = rng(seed);
    for (let k = 0; k < 4; k++) {
      const x0 = 50 + k * 45 + r() * 6;
      g.strokeStyle = 'rgba(40,35,30,0.85)'; g.lineWidth = 6 - k * 0.6; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x0, 30 + r() * 10); g.quadraticCurveTo(x0 + 20, 120, x0 - 10 + r() * 10, 220 + r() * 20); g.stroke();
      g.strokeStyle = 'rgba(230,230,220,0.35)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x0 + 3, 34); g.quadraticCurveTo(x0 + 23, 120, x0 - 7, 222); g.stroke();
    }
  });
}
export function warningSign(text1, text2) {
  return decal(512, 384, (g, w, h) => {
    const r = rng(9);
    g.fillStyle = '#e8b800'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#151515'; g.fillRect(10, 10, w - 20, h - 20); g.fillStyle = '#e8b800'; g.fillRect(20, 20, w - 40, h - 40);
    g.fillStyle = '#151515'; g.beginPath(); g.moveTo(w / 2, 45); g.lineTo(w / 2 + 85, 190); g.lineTo(w / 2 - 85, 190); g.closePath(); g.fill();
    g.fillStyle = '#e8b800'; g.font = 'bold 100px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', w / 2, 140);
    const fit = (t, px, y) => { let s = px; g.font = `bold ${s}px sans-serif`; while (s > 12 && g.measureText(t).width > w - 56) { s -= 2; g.font = `bold ${s}px sans-serif`; } g.fillText(t, w / 2, y); };
    g.fillStyle = '#151515'; fit(text1, 44, 250);
    const lines = String(text2).split('\n');
    lines.forEach((t, i) => fit(t, lines.length > 1 ? 30 : 28, lines.length > 1 ? 296 + i * 38 : 310));
    // kopott, koszos
    for (let i = 0; i < 6; i++) blot(g, r() * w, r() * h, 30 + r() * 70, '70,55,20', 0.35);
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(60,50,20,${r() * 0.4})`; g.fillRect(r() * w, r() * h, 2, 2); }
  });
}
export function ventTexture() {
  return make(256, 256, (g, w, h) => {
    g.fillStyle = '#7b7f7c'; g.fillRect(0, 0, w, h);
    for (let y = 30; y < h - 20; y += 22) { g.fillStyle = '#1c1e1d'; g.fillRect(24, y, w - 48, 12); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(24, y + 12, w - 48, 3); }
    g.strokeStyle = '#4c4f4d'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    const r = rng(11); for (let i = 0; i < 3; i++) streak(g, r, 40 + r() * 170, h - 30, 30, 20, '90,60,30', 0.4);
  });
}
