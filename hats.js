// ============================================================
//  (v51) KALAPOK – modellek a fejre (és a bolt szobraira)
//  Egység: méter, egy kb. 11 cm "fej-sugarú" fejhez. A modell origója a fej teteje,
//  +y = fel, -z = előre (az arc felé). A fejre rakáskor a valódi fejmérettel skálázzuk.
// ============================================================
import * as THREE from 'three';
import { ACC_DATA } from './kiegeszitok.js?v=78';

export const HAT_R = 0.11;
// slot: 'hat' = kalap (fejre), 'face' = arc kiegészítő (maszk) – egyszerre 1 kalap + 1 arc kiegészítő lehet rajtad
export const HATS = [
  { k: 'baseball', name: 'BASEBALL SAPKA', price: 400, slot: 'hat' },
  { k: 'vodor', name: 'VÖDÖR', price: 450, slot: 'hat' },
  { k: 'boja', name: 'KÖZLEKEDÉSI BÓJA', price: 500, slot: 'hat' },
  { k: 'kotott', name: 'RÓZSASZÍN SAPKA', price: 600, slot: 'hat' },
  { k: 'propeller', name: 'PROPELLERES SAPKA', price: 700, slot: 'hat' },
  { k: 'cserep', name: 'CSEREPES NÖVÉNY', price: 750, slot: 'hat' },
  { k: 'javor', name: 'JÁVORSZARVAS', price: 800, slot: 'hat' },
  { k: 'cilinder', name: 'CILINDER', price: 900, slot: 'hat' },
  { k: 'noveny', name: 'BORSÓ NÖVÉNY', price: 1000, slot: 'hat' },
  { k: 'bajusz', name: 'BAJUSZ', price: 400, slot: 'face' },
  { k: 'monokli', name: 'MONOKLI', price: 450, slot: 'face' },
  { k: 'pillango', name: 'PILLANGÓ', price: 550, slot: 'face' },
];
// a játékos által küldött modellek: a fej csontra kerülnek, pontosan úgy, ahogy a modellben voltak
const ACC_OF = { cserep: 'm1', cilinder: 'm2', pillango: 'm3', monokli: 'm4', bajusz: 'm5' };
const _accGeo = {};
function accGeo(id) {
  if (_accGeo[id]) return _accGeo[id];
  const d = ACC_DATA[id], n = d.n;
  const pb = Uint8Array.from(atob(d.p), ch => ch.charCodeAt(0)), q = new Uint16Array(pb.buffer);
  const cb = Uint8Array.from(atob(d.c), ch => ch.charCodeAt(0));
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) { const k = i % 3; pos[i] = d.mn[k] + q[i] / 65535 * d.sz[k]; col[i] = cb[i] / 255; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals(); g.computeBoundingSphere();
  return (_accGeo[id] = g);
}
const _accMat = {};
function accModel(k) {
  const id = ACC_OF[k];
  const mat = _accMat[k] || (_accMat[k] = new THREE.MeshPhongMaterial(k === 'monokli' ? { vertexColors: true, shininess: 90, specular: 0x886622 } : { vertexColors: true, shininess: 18, specular: 0x151515, side: THREE.DoubleSide }));
  const g = new THREE.Group(); g.add(new THREE.Mesh(accGeo(id), mat)); g.userData.bone = true;   // a fej csont terében van
  return g;
}
export const SLOTS = ['hat', 'face'];
HATS.sort((a, b) => a.price - b.price);      // (v73) a boltban olcsótól a drágáig
export const HAT_BY_KEY = Object.fromEntries(HATS.map(h => [h.k, h]));

// ---------- textúrák (egyszer készülnek) ----------
const _tex = {};
function ctex(key, w, h, draw, rep) {
  if (_tex[key]) return _tex[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return (_tex[key] = t);
}
let _seed = 1; const rnd = () => ((_seed = (_seed * 16807) % 2147483647) / 2147483647);
function noise(g, w, h, n, a, dark = true) { for (let i = 0; i < n; i++) { g.fillStyle = dark ? `rgba(0,0,0,${rnd() * a})` : `rgba(255,255,255,${rnd() * a})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); } }
const feltTex = () => ctex('felt', 128, 128, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); noise(g, w, h, 1800, 0.12); noise(g, w, h, 600, 0.1, false); }, [3, 2]);
const fabricTex = () => ctex('fabric', 256, 256, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.globalAlpha = 0.07; g.fillStyle = '#000'; for (let i = 0; i < w; i += 3) g.fillRect(i, 0, 1, h); for (let j = 0; j < h; j += 3) g.fillRect(0, j, w, 1); g.globalAlpha = 1; noise(g, w, h, 1500, 0.08); }, [4, 2]);
const plushTex = () => ctex('plush', 128, 128, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { g.strokeStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${rnd() * 0.14})`; const x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 4, y + 2 + rnd() * 3); g.stroke(); } }, [3, 2]);
const knitDraw = (g, w, h, x0 = 0, x1 = w) => {
  for (let x = x0; x < x1; x += 8) { g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(x, 0, 2, h); g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(x + 4, 0, 2, h); }
  for (let y = 0; y < h; y += 6) { g.fillStyle = 'rgba(0,0,0,0.05)'; g.fillRect(x0, y, x1 - x0, 1); }
};
const knitTex = () => ctex('knit', 256, 128, (g, w, h) => { g.fillStyle = '#f3a9c4'; g.fillRect(0, 0, w, h); knitDraw(g, w, h); noise(g, w, h, 900, 0.06); }, [6, 2]);
// a kötött sapka hajtókája az arccal (az arc u = 0,5-nél van = előre)
const knitFaceTex = () => ctex('knitface', 1024, 160, (g, w, h) => {
  g.fillStyle = '#f3a9c4'; g.fillRect(0, 0, w, h); knitDraw(g, w, h); noise(g, w, h, 2500, 0.06);
  const cx = w / 2, cy = h * 0.47;
  for (const s of [-1, 1]) {
    const ex = cx + s * 58;
    g.fillStyle = '#141414'; g.beginPath(); g.ellipse(ex, cy, 19, 40, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3f86d9'; g.beginPath(); g.ellipse(ex, cy + 16, 14, 18, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#141414'; g.beginPath(); g.ellipse(ex, cy + 4, 15, 22, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(ex - 3, cy - 16, 9, 14, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f06a9a'; g.beginPath(); g.ellipse(cx + s * 150, cy + 30, 34, 16, 0, 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = '#141414'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx - 12, cy + 50); g.quadraticCurveTo(cx, cy + 44, cx + 12, cy + 50); g.stroke();
}, null);
const capTex = (col, key) => ctex('cap' + key, 512, 256, (g, w, h) => {
  g.fillStyle = col; g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.07; g.fillStyle = '#000'; for (let i = 0; i < w; i += 3) g.fillRect(i, 0, 1, h); for (let j = 0; j < h; j += 3) g.fillRect(0, j, w, 1); g.globalAlpha = 1;
  noise(g, w, h, 2500, 0.07);
  // 6 panel varrás (az egyik pont elöl, u = 0,75), mellette tűzés
  for (let k = 0; k < 6; k++) {
    const x = ((0.0833 + k / 6) % 1) * w;
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x - 1, 0, 2, h);
    g.fillStyle = 'rgba(255,255,255,0.22)'; for (let y = 6; y < h; y += 9) { g.fillRect(x - 6, y, 2, 5); g.fillRect(x + 4, y, 2, 5); }
    // szellőző lyuk a panel közepén
    const ex = ((0.0833 + (k + 0.5) / 6) % 1) * w;
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.arc(ex, h * 0.32, 5, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 2; g.beginPath(); g.arc(ex, h * 0.32, 7, 0, Math.PI * 2); g.stroke();
  }
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, h - 6, w, 6);
}, null);
const galvTex = () => ctex('galv', 256, 256, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 140; i++) { const x = rnd() * w, y = rnd() * h, r = 6 + rnd() * 22; g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${0.04 + rnd() * 0.08})`; g.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + rnd() * 0.5; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill(); }
  noise(g, w, h, 1200, 0.06);
}, [2, 1]);
const coneTex = () => ctex('cone', 64, 512, (g, w, h) => {
  g.fillStyle = '#ff4a1e'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#f4f4f0';
  for (const [a, b] of [[0.27, 0.44], [0.56, 0.72]]) g.fillRect(0, h * (1 - b), w, h * (b - a));   // v: alul 0, fent 1
  noise(g, w, h, 900, 0.07);
}, null);

// ---------- anyagok ----------
const _mat = {};
const lam = (key, o) => _mat[key] || (_mat[key] = new THREE.MeshLambertMaterial(o));
const pho = (key, o) => _mat[key] || (_mat[key] = new THREE.MeshPhongMaterial(o));
const black = () => pho('black', { color: 0x101010, shininess: 80, specular: 0x666666 });
const white = () => pho('white', { color: 0xffffff, shininess: 60, specular: 0x444444 });

function mesh(geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; }
function lathe(pts, seg = 40) { return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg); }
const dome = (r, frac = 0.5, seg = 32) => new THREE.SphereGeometry(r, seg, 16, 0, Math.PI * 2, 0, Math.PI * frac);
// baseball ellenző: a fej íve mentén belül, kerek elülső széllel, lefelé hajlik
function brimGeo(reach = 0.235, half = 0.13, inner = 0.122) {
  const s = new THREE.Shape();
  const a0 = -1.25, a1 = 1.25, N = 14;
  for (let i = 0; i <= N; i++) { const a = a0 + (a1 - a0) * i / N, x = Math.sin(a) * inner, y = Math.cos(a) * inner; if (i === 0) s.moveTo(x, y); else s.lineTo(x, y); }
  s.quadraticCurveTo(half * 1.05, reach * 0.8, 0, reach);
  s.quadraticCurveTo(-half * 1.05, reach * 0.8, Math.sin(a0) * inner, Math.cos(a0) * inner);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 16 });
  g.rotateX(-Math.PI / 2);   // alakzat y -> -z (előre), vastagság -> +y
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), f = Math.max(0, -z - 0.11); p.setY(i, p.getY(i) - 1.1 * x * x - 0.2 * f); }
  g.computeVertexNormals();
  return g;
}

const BUILD = {
  cilinder() {
    const g = new THREE.Group(), felt = lam('felt', { color: 0x1b1b1e, map: feltTex() }), band = pho('band', { color: 0x0b0b0d, shininess: 45, specular: 0x333338 });
    g.add(mesh(lathe([[0.1, -0.038], [0.15, -0.036], [0.168, -0.03], [0.179, -0.016], [0.177, -0.008], [0.166, -0.018], [0.14, -0.024], [0.1, -0.024]]), felt));
    g.add(mesh(lathe([[0.0005, 0.17], [0.088, 0.17], [0.101, 0.166], [0.106, 0.155], [0.101, 0.1], [0.098, 0.05], [0.102, -0.026], [0.0005, -0.026]]), felt));
    g.add(mesh(new THREE.CylinderGeometry(0.1028, 0.1036, 0.042, 40, 1, true), band, 0, -0.002, 0));
    const bow = mesh(new THREE.BoxGeometry(0.012, 0.03, 0.03), band, 0.104, -0.002, 0.02); g.add(bow);
    g.scale.set(1, 1, 1.1);
    return g;
  },
  baseball() {
    const g = new THREE.Group(), cloth = lam('bbcloth', { map: capTex('#7d776f', 'grey') }), brim = lam('bbbrim', { color: 0x77716a, map: fabricTex() });
    const d = mesh(dome(0.128), cloth, 0, -0.052, 0); d.scale.y = 0.8; g.add(d);
    g.add(mesh(new THREE.SphereGeometry(0.011, 12, 8), lam('bbbtn', { color: 0x6f6a63 }), 0, -0.052 + 0.128 * 0.8, 0));
    g.add(mesh(brimGeo(), brim, 0, -0.054, 0));
    return g;
  },
  kotott() {
    const g = new THREE.Group(), knit = lam('knit', { map: knitTex() });
    const d = mesh(dome(0.133), knit, 0, -0.04, 0); d.scale.y = 1.12; g.add(d);
    const cuff = mesh(new THREE.CylinderGeometry(0.141, 0.139, 0.078, 56, 1, true), lam('knitface', { map: knitFaceTex(), side: THREE.DoubleSide }), 0, -0.052, 0); g.add(cuff);
    const rim = mesh(new THREE.TorusGeometry(0.141, 0.006, 6, 56), lam('knitrim', { color: 0xf3a9c4, map: knitTex() }), 0, -0.013, 0); rim.rotation.x = Math.PI / 2; g.add(rim);
    return g;
  },
  javor() {
    const g = new THREE.Group(), fur = lam('moose', { color: 0x8c5a33, map: plushTex() }), dark = lam('moosed', { color: 0x1e140e });
    const cap = mesh(dome(0.136, 0.6), fur, 0, -0.065, 0); g.add(cap);
    // pofa: kiálló orr rész orrlyukakkal
    const muz = mesh(new THREE.SphereGeometry(0.05, 18, 12), lam('moosem', { color: 0x9a6a42, map: plushTex() }), 0, -0.05, -0.118); muz.scale.set(1.15, 0.8, 0.75); g.add(muz);
    for (const s of [-1, 1]) {
      const n = mesh(new THREE.SphereGeometry(0.011, 10, 8), dark, s * 0.02, -0.052, -0.153); n.scale.set(0.8, 1.2, 0.5); g.add(n);
      // szemek (fehér, fekete pupilla)
      const e = mesh(new THREE.SphereGeometry(0.024, 14, 10), white(), s * 0.042, 0.02, -0.105); e.scale.z = 0.55; g.add(e);
      g.add(mesh(new THREE.SphereGeometry(0.011, 10, 8), black(), s * 0.04, 0.016, -0.118));
      // agancs (lapát alakú, ágakkal)
      const sh = new THREE.Shape();
      sh.moveTo(0, -0.012); sh.lineTo(0.055, 0.0); sh.quadraticCurveTo(0.075, 0.004, 0.09, 0.02);
      sh.lineTo(0.135, 0.024); sh.lineTo(0.105, 0.048); sh.lineTo(0.155, 0.072); sh.lineTo(0.112, 0.086);
      sh.lineTo(0.148, 0.125); sh.lineTo(0.1, 0.112); sh.lineTo(0.106, 0.162); sh.lineTo(0.074, 0.118);
      sh.lineTo(0.05, 0.142); sh.lineTo(0.042, 0.088); sh.quadraticCurveTo(0.03, 0.04, 0, 0.014); sh.closePath();
      const ag = new THREE.ExtrudeGeometry(sh, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.007, bevelSegments: 3, curveSegments: 8 });
      ag.translate(0, 0, -0.007);
      const a = mesh(ag, fur, s * 0.095, 0.025, 0.0);
      a.rotation.set(0, s > 0 ? -0.25 : Math.PI + 0.25, s * 0.18); g.add(a);
      // fülvédők és pántok
      const ear = mesh(new THREE.CapsuleGeometry(0.03, 0.08, 6, 12), fur, s * 0.128, -0.13, 0.005); ear.scale.z = 0.5; ear.rotation.z = s * 0.08; g.add(ear);
      g.add(mesh(new THREE.BoxGeometry(0.012, 0.09, 0.016), fur, s * 0.13, -0.225, 0.005));
    }
    return g;
  },
  propeller() {
    const g = new THREE.Group();
    const cols = ['#7a3fc6', '#f2c21a', '#e8203a', '#dcefff', '#e8203a', '#ff8a1e'];
    // 6 színes cikk; az elülső kettő (u 0,75 körül) piros + világoskék
    for (let k = 0; k < 6; k++) {
      const geo = new THREE.SphereGeometry(0.128, 8, 16, k * Math.PI / 3, Math.PI / 3, 0, Math.PI / 2);
      const m = mesh(geo, lam('prop' + k, { color: cols[k], map: fabricTex() }), 0, -0.052, 0); m.scale.y = 0.8; g.add(m);
    }
    const seam = lam('propseam', { color: 0xffffff });
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3, arc = new THREE.TorusGeometry(0.1285, 0.0018, 4, 24, Math.PI / 2);
      const t = mesh(arc, seam, 0, -0.052, 0); t.rotation.set(0, -a + Math.PI / 2, 0); t.scale.y = 0.8; g.add(t);
    }
    g.add(mesh(brimGeo(), lam('propbrim', { color: 0x2fc22f, map: fabricTex() }), 0, -0.054, 0));
    const top = -0.052 + 0.128 * 0.8;
    g.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.055, 8), pho('propstem', { color: 0xff3a6a, shininess: 80 }), 0, top + 0.027, 0));
    const bead = pho('bead', { color: 0xe0103a, shininess: 120, specular: 0xffffff });
    g.add(mesh(new THREE.SphereGeometry(0.009, 12, 8), bead, 0, top + 0.03, 0));
    g.add(mesh(new THREE.SphereGeometry(0.009, 12, 8), bead, 0, top + 0.062, 0));
    const prop = new THREE.Group(); prop.position.y = top + 0.048; g.add(prop);
    const blade = pho('blade', { color: 0xff9a6a, shininess: 50, transparent: true, opacity: 0.92 });
    for (const s of [-1, 1]) { const b = mesh(new THREE.CapsuleGeometry(0.014, 0.085, 4, 10), blade, s * 0.058, 0, 0); b.rotation.set(s * 0.32, 0, Math.PI / 2); b.scale.set(1, 1, 0.22); prop.add(b); }
    // forog
    prop.children[0].onBeforeRender = () => { prop.rotation.y = performance.now() * 0.009; };
    return g;
  },
  vodor() {
    const g = new THREE.Group(), met = pho('galv', { color: 0xb3b7bb, map: galvTex(), shininess: 90, specular: 0xe0e4e8, side: THREE.DoubleSide });
    g.add(mesh(lathe([[0.142, -0.075], [0.113, 0.128], [0.104, 0.132], [0.0005, 0.132]]), met));
    for (const y of [-0.072, -0.034, -0.024, 0.11]) { const t = mesh(new THREE.TorusGeometry(0.142 - (y + 0.075) * 0.142, 0.0045, 6, 48), met, 0, y, 0); t.rotation.x = Math.PI / 2; g.add(t); }
    // fül: a két oldalsó szegecsnél, lefelé-hátra lóg
    const handle = mesh(new THREE.TorusGeometry(0.15, 0.0035, 6, 32, Math.PI), pho('galvh', { color: 0x9a9ea2, shininess: 100, specular: 0xffffff }), 0, -0.045, 0);
    handle.rotation.set(Math.PI + 0.55, 0, 0); g.add(handle);
    for (const s of [-1, 1]) { const r = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.008, 12), met, s * 0.137, -0.045, 0); r.rotation.z = Math.PI / 2; g.add(r); }
    return g;
  },
  noveny() {
    const g = new THREE.Group();
    const leafM = pho('leaf', { color: 0x2f9a2c, shininess: 30, side: THREE.DoubleSide }), leafM2 = pho('leaf2', { color: 0x3fb43a, shininess: 30, side: THREE.DoubleSide });
    const leaf = new THREE.Shape(); leaf.moveTo(0, 0); leaf.quadraticCurveTo(0.055, 0.04, 0.0, 0.15); leaf.quadraticCurveTo(-0.055, 0.04, 0, 0);
    for (let i = 0; i < 5; i++) {
      const geo = new THREE.ShapeGeometry(leaf, 10);
      const p = geo.attributes.position; for (let j = 0; j < p.count; j++) { const y = p.getY(j); p.setZ(j, -0.25 * y * y * 6 + Math.abs(p.getX(j)) * 0.5); }   // ívelt levél
      geo.computeVertexNormals();
      const m = mesh(geo, i % 2 ? leafM2 : leafM); const a = i / 5 * Math.PI * 2 + 0.3;
      const piv = new THREE.Group(); piv.rotation.y = a; piv.position.y = -0.03; m.rotation.x = -1.38; piv.add(m); g.add(piv);
    }
    const stemCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.03, 0), new THREE.Vector3(0.006, 0.03, 0.004), new THREE.Vector3(-0.004, 0.08, 0)]);
    g.add(mesh(new THREE.TubeGeometry(stemCurve, 10, 0.011, 8), pho('stem', { color: 0x4fae3c, shininess: 30 })));
    const bulbM = pho('bulb', { color: 0x92d24e, shininess: 70, specular: 0x557733 });
    const bulb = mesh(new THREE.SphereGeometry(0.075, 28, 20), bulbM, 0, 0.145, 0); bulb.scale.set(1, 0.95, 1.05); g.add(bulb);
    for (const s of [-1, 1]) {
      g.add(mesh(new THREE.SphereGeometry(0.0125, 12, 8), black(), s * 0.03, 0.172, -0.064));
      g.add(mesh(new THREE.SphereGeometry(0.0045, 8, 6), white(), s * 0.03 - 0.003, 0.177, -0.0755));
    }
    // (v54) köpő száj: előre álló, a végén kiszélesedő cső, sötét nyílással (a borsót ezen köpi ki)
    const snoutM = pho('snout', { color: 0x86c846, shininess: 60, specular: 0x446622, side: THREE.DoubleSide });
    const snout = mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.075, 24, 1, true), snoutM, 0, 0.128, -0.107); snout.rotation.x = Math.PI / 2 - 0.12; g.add(snout);
    const rim = mesh(new THREE.TorusGeometry(0.03, 0.0075, 10, 28), pho('snoutrim', { color: 0x6fb43a, shininess: 50 }), 0, 0.132, -0.144); rim.rotation.x = -0.12; g.add(rim);
    const hole = mesh(new THREE.CircleGeometry(0.028, 24), lam('snouthole', { color: 0x14240c }), 0, 0.131, -0.141); hole.rotation.set(-0.12, Math.PI, 0); g.add(hole);
    // kis hajtás a tetején
    const sp = new THREE.Shape(); sp.moveTo(0, 0); sp.quadraticCurveTo(0.03, 0.02, 0.0, 0.06); sp.quadraticCurveTo(-0.03, 0.02, 0, 0);
    const spr = mesh(new THREE.ShapeGeometry(sp, 8), leafM2, 0.0, 0.212, 0.01); spr.rotation.set(-0.3, 0.6, -0.5); g.add(spr);
    return g;
  },
  boja() {
    const g = new THREE.Group(), plast = pho('cone', { map: coneTex(), shininess: 35, specular: 0x553322 });
    const base = pho('conebase', { color: 0xf0461c, shininess: 30 });
    g.add(mesh(new THREE.CylinderGeometry(0.022, 0.118, 0.34, 40, 1, true), plast, 0, 0.13, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.004, 24), lam('conehole', { color: 0x3a1206 }), 0, 0.299, 0));
    const b = mesh(new THREE.BoxGeometry(0.29, 0.022, 0.29), base, 0, -0.045, 0); g.add(b);
    g.add(mesh(new THREE.CylinderGeometry(0.126, 0.128, 0.02, 40, 1, true), base, 0, -0.03, 0));
    return g;
  },
};

// egy új kalap példány (a textúrák / anyagok közösek)
export function makeHat(k) {
  const f = ACC_OF[k] ? () => accModel(k) : BUILD[k]; if (!f) return null;
  _seed = 7;
  const g = f(); g.name = 'hat_' + k; g.userData.hat = k;
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
  return g;
}

// gomb kép: a kalap 3/4 nézetből, kis render célba rajzolva (egyszer)
export function hatThumbs(renderer) {
  const out = {}, sc = new THREE.Scene(); sc.background = new THREE.Color(0xe9efe6);
  sc.add(new THREE.HemisphereLight(0xffffff, 0x8a8f86, 1.9)); const dl = new THREE.DirectionalLight(0xffffff, 2.2); dl.position.set(-1, 2, -1.5); sc.add(dl);
  const cam = new THREE.PerspectiveCamera(32, 1, 0.01, 10), box = new THREE.Box3(), c = new THREE.Vector3(), sz = new THREE.Vector3();
  const prevT = renderer.getRenderTarget(), prevXR = renderer.xr.enabled; renderer.xr.enabled = false;
  for (const h of HATS) {
    let m = makeHat(h.k);
    if (m.userData.bone) { const w = new THREE.Group(); w.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI).multiply(new THREE.Quaternion().fromArray(ACC_DATA.HQ)); w.add(m); m = w; }   // mint a játékban: előre = -z
    sc.add(m); m.updateMatrixWorld(true);
    box.setFromObject(m); box.getCenter(c); box.getSize(sz);
    const d = Math.max(sz.x, sz.y, sz.z) * 2.05;
    cam.position.set(c.x - d * 0.5, c.y + d * 0.32, c.z - d * 0.8); cam.lookAt(c);
    const rt = new THREE.WebGLRenderTarget(256, 256, { samples: 4 });
    renderer.setRenderTarget(rt); renderer.render(sc, cam);
    out[h.k] = rt.texture; sc.remove(m);
  }
  renderer.setRenderTarget(prevT); renderer.xr.enabled = prevXR;
  return out;
}
