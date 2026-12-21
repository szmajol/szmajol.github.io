// ============================================================
//  KARAKTEREK: majom + szörnyek, színezés, fej és kar követés (IK),
//  karmolás nyomok, szétrobbanás darabokra
// ============================================================
import * as THREE from 'three';
import { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const MODEL_SCALE = 0.95;          // modell méret (kb. 1,15 m magas majom)
const ARM_LEN = 1.05;              // a kar hossza az eredetihez képest
const MAX_STRETCH = 1.0;
const HAND_SCALE = 0.62;           // kézfej mérete (kisebb)
const BLANK_TGA = 'data:application/octet-stream;base64,AAACAAAAAAAAAAAAAQABABgA////';

// fix színek a majomhoz (ezek NEM változnak a szín választással)
const C = {
  skin: new THREE.Color(0xf3bcae),
  hand: new THREE.Color(0xc8b28c),
  teeth: new THREE.Color(0xf2edd6),
  tongue: new THREE.Color(0x8f3443),
  eyeWhite: new THREE.Color(0xf4f3ee),
  iris: new THREE.Color(0x3faa38),
  pupil: new THREE.Color(0x0b0b0b),
};

// szörnyek színei (a képek alapján)
export const MONSTER_STYLE = {
  // beteges, sápadt, rothadó bőr; sötét, véres karmok; sötét vörös száj
  monster1: {
    body: 0xb2ac98, forearm: 0x9c937e, claw: 0x2b1b14, nail: 0x150d0a, spike: 0x7e6e50, head: 0xb8b09c,
    mouth: 0x2e0204, teeth: 0xcfc29a, teethBones: [], dirty: true, scary: 1, clawFix: 'twist',
  },
  monster2: { body: 0xa3a794, forearm: 0x6e0b0b, claw: 0x1f1611, spike: 0x6e5e44, head: 0xaaab98, mouth: 0x2e0204, dirty: true, scary: 1 },
  monster3: { body: 0xaaa190, forearm: 0x8e8474, claw: 0x23170f, spike: 0x5e1010, head: 0xb0a694, ear: 0x6a0e10, mouth: 0x2e0204, dirty: true, scary: 1, fingerBasis: true, clawFix: 'hand',
    boneCat: { internal27: 'ear', internal33: 'ear' } },
};export const PART_BIT = { head: 1, armL: 2, armR: 4 };

// egyszerű 3D zaj (kosz / vér foltokhoz)
function hash3(x, y, z) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const s = t => t * t * (3 - 2 * t), u = s(xf), v = s(yf), w = s(zf);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), u), L(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), u), v),
           L(L(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), u), L(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), u), v), w);
}
const fbm = (x, y, z) => 0.55 * vnoise(x, y, z) + 0.3 * vnoise(x * 2.1, y * 2.1, z * 2.1) + 0.15 * vnoise(x * 4.3, y * 4.3, z * 4.3);

const templates = {}; // kulcs -> { root, colorData, drop, monster }

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// szőr minta (finom szálak), a modell UV-jára feszítve
// (v61) komorabb: koszos, összetapadt, foltos szőr, alvadt vér pöttyök, sötétebb tövek
function furTexture() {
  const s = 512, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'), r = rng(7);
  g.fillStyle = '#c4c0ba'; g.fillRect(0, 0, s, s);
  const wrap = (fn) => { for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) { g.save(); g.translate(dx, dy); fn(); g.restore(); } };
  // kosz foltok (sötétebb / barnás területek)
  for (let i = 0; i < 70; i++) {
    const x = r() * s, y = r() * s, R = 15 + r() * 60, a = 0.08 + r() * 0.14;
    wrap(() => { const gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, `rgba(${40 + r() * 30 | 0},${32 + r() * 20 | 0},${24 + r() * 14 | 0},${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); });
  }
  // szálak: sötét tő, világosabb hegy, csomókban (összetapadva)
  for (let k = 0; k < 420; k++) {
    const cx = r() * s, cy = r() * s, a0 = Math.PI / 2 + (r() - 0.5) * 0.9;
    for (let i = 0; i < 12; i++) {
      const x = cx + (r() - 0.5) * 14, y = cy + (r() - 0.5) * 14, l = 7 + r() * 14, a = a0 + (r() - 0.5) * 0.35;
      const v = 120 + Math.floor(r() * 110);
      wrap(() => { g.strokeStyle = `rgba(${v},${v - 4},${v - 10},0.6)`; g.lineWidth = 1 + r() * 1.4; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (r() - 0.5) * 3, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); });
    }
  }
  // sötét rések a csomók között
  for (let i = 0; i < 900; i++) { const x = r() * s, y = r() * s; g.fillStyle = `rgba(20,16,12,${0.15 + r() * 0.25})`; g.fillRect(x, y, 1 + r() * 2, 2 + r() * 5); }
  // alvadt vér / mocsok pöttyök
  for (let i = 0; i < 26; i++) {
    const x = r() * s, y = r() * s, R = 2 + r() * 7;
    wrap(() => { g.fillStyle = r() < 0.6 ? `rgba(70,8,6,${0.35 + r() * 0.3})` : `rgba(35,28,18,${0.3 + r() * 0.3})`; g.beginPath(); g.ellipse(x, y, R, R * (0.6 + r()), r() * 3, 0, 7); g.fill(); });
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.anisotropy = 4;
  return t;
}
let sharedMat = null;
function getSharedMat() { if (!sharedMat) sharedMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: furTexture() }); return sharedMat; }
// szörny bőr: ráncos, koszos, erezett, véres pöttyökkel; kicsit nedvesen csillog
function monsterSkinTexture() {
  // ijesztő bőr: foltos, ráncos, pórusos, sötét erekkel, varrott sebhelyekkel, alvadt vérrel
  const s = 512, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'), r = rng(19);
  g.fillStyle = '#d8d2c6'; g.fillRect(0, 0, s, s);
  const wrap = (fn) => { for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) { g.save(); g.translate(dx, dy); fn(); g.restore(); } };
  // foltosság (sötétebb / sárgásabb / lilásabb területek)
  for (let i = 0; i < 90; i++) {
    const x = r() * s, y = r() * s, R = 20 + r() * 70, col = r() < 0.4 ? '80,70,50' : r() < 0.7 ? '70,40,60' : '60,70,40';
    wrap(() => { const gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, `rgba(${col},${0.12 + r() * 0.2})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(x - R, y - R, R * 2, R * 2); });
  }
  // pórusok, szemcsék
  for (let i = 0; i < 14000; i++) { const v = 110 + Math.floor(r() * 120); g.fillStyle = `rgba(${v},${v - 10},${v - 18},${0.25 + r() * 0.3})`; g.fillRect(r() * s, r() * s, 1 + r() * 2, 1 + r() * 2); }
  // ráncok
  g.lineCap = 'round';
  for (let i = 0; i < 380; i++) {
    let x = r() * s, y = r() * s; g.strokeStyle = `rgba(60,45,35,${0.15 + r() * 0.35})`; g.lineWidth = 0.6 + r() * 1.4;
    g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 26; y += (r() - 0.3) * 18; g.lineTo(x, y); } g.stroke();
  }
  // erek: elágazó, sötét lilás-vörös
  const vein = (x, y, a, w, depth) => {
    for (let k = 0; k < 14 && w > 0.3; k++) {
      const nx = x + Math.cos(a) * (8 + r() * 10), ny = y + Math.sin(a) * (8 + r() * 10);
      g.strokeStyle = `rgba(${55 + r() * 30 | 0},${8 + r() * 10 | 0},${30 + r() * 25 | 0},${0.35 + r() * 0.3})`; g.lineWidth = w;
      g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      x = nx; y = ny; a += (r() - 0.5) * 0.9; w *= 0.9;
      if (depth < 2 && r() < 0.22) vein(x, y, a + (r() < 0.5 ? 0.9 : -0.9), w * 0.8, depth + 1);
    }
  };
  for (let i = 0; i < 34; i++) vein(r() * s, r() * s, r() * 6.28, 1.5 + r() * 2.2, 0);
  // varrott sebhelyek
  for (let i = 0; i < 7; i++) {
    let x = r() * s, y = r() * s; const a = r() * 6.28, L = 40 + r() * 90, dx = Math.cos(a), dy = Math.sin(a);
    g.strokeStyle = 'rgba(90,20,25,0.75)'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(x, y);
    const pts = []; for (let t = 0; t <= L; t += 6) { const px = x + dx * t + (r() - 0.5) * 3, py = y + dy * t + (r() - 0.5) * 3; pts.push([px, py]); g.lineTo(px, py); } g.stroke();
    g.strokeStyle = 'rgba(40,10,10,0.9)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); for (const p of pts) g.lineTo(p[0], p[1]); g.stroke();
    g.strokeStyle = 'rgba(25,20,18,0.85)'; g.lineWidth = 1.3;
    for (let t = 6; t < L; t += 11) { const px = x + dx * t, py = y + dy * t; g.beginPath(); g.moveTo(px - dy * 6, py + dx * 6); g.lineTo(px + dy * 6, py - dx * 6); g.stroke(); }
  }
  // alvadt vér foltok, fröccsenés, lecsorgások
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${70 + r() * 60 | 0},0,${r() * 10 | 0},${0.5 + r() * 0.5})`; g.beginPath(); g.arc(r() * s, r() * s, 0.8 + r() * 3.5, 0, 7); g.fill(); }
  for (let i = 0; i < 22; i++) {
    const x = r() * s, y = r() * s, w = 3 + r() * 5;
    g.fillStyle = 'rgba(80,0,6,0.85)'; g.beginPath(); g.arc(x, y, w * 1.6, 0, 7); g.fill();
    const gr = g.createLinearGradient(0, y, 0, y + 40 + r() * 70); gr.addColorStop(0, 'rgba(80,0,6,0.85)'); gr.addColorStop(1, 'rgba(80,0,6,0)');
    g.fillStyle = gr; g.fillRect(x - w / 2, y, w, 110);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3);
  return t;
}let monsterMat = null;
function getMonsterMat() { if (!monsterMat) monsterMat = new THREE.MeshPhongMaterial({ vertexColors: true, map: monsterSkinTexture(), shininess: 42, specular: 0x3a2222 }); return monsterMat; }

// szétszakadt darabok anyaga: kívül a karakter színe, a nyitott belseje véres
export const goreMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
goreMaterial.onBeforeCompile = sh => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>',
    '#include <color_fragment>\n if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.42, 0.015, 0.02);');
};

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// a majom modell darabokból áll (törzs, fej, karok, szem részei, fogak...) -> darabonként színezünk
function buildColorData(geo) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count;
  const idx = geo.index ? geo.index.array : null;
  const weld = new Map(), rep = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const k = Math.round(pos.getX(i) * 1e4) + ',' + Math.round(pos.getY(i) * 1e4) + ',' + Math.round(pos.getZ(i) * 1e4);
    if (!weld.has(k)) weld.set(k, i); rep[i] = weld.get(k);
  }
  const par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
  const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  const tri = idx ? idx.length / 3 : n / 3;
  for (let t = 0; t < tri; t++) {
    const a = find(rep[idx ? idx[t * 3] : t * 3]), b = find(rep[idx ? idx[t * 3 + 1] : t * 3 + 1]), c = find(rep[idx ? idx[t * 3 + 2] : t * 3 + 2]);
    if (a !== b) par[a] = b; const b2 = find(b); if (find(c) !== b2) par[find(c)] = b2;
  }
  const comps = new Map(), compOf = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const r = find(rep[i]); compOf[i] = r;
    if (!comps.has(r)) comps.set(r, { id: r, n: 0, x: 0, y: 0, z: 0 });
    const o = comps.get(r); o.n++; o.x += pos.getX(i); o.y += pos.getY(i); o.z += pos.getZ(i);
  }
  const list = [...comps.values()]; for (const o of list) { o.x /= o.n; o.y /= o.n; o.z /= o.n; }
  list.sort((a, b) => b.n - a.n);
  const type = new Map();
  // (v21) az új player modell részei: test, fej, 2 kézfej, a szem körüli bőrszínű kupola,
  // a szemgolyó, egy pici fehér csillanás pötty a szemen, és a száj belseje
  for (const o of list) if (o.n >= 1500 && Math.abs(o.x) > 0.15) type.set(o.id, 'arm');
  const mid = list.filter(o => !type.has(o.id));
  const bodyC = mid[0];
  if (bodyC) type.set(bodyC.id, 'body');
  const headC = mid.slice(1).find(o => o.n >= 1500 && bodyC && o.z > bodyC.z + 0.15);
  if (headC) type.set(headC.id, 'head');
  const headZ = headC ? headC.z : 1.0;
  let eyeCenter = new THREE.Vector3(0, -0.12, 1.23);
  // a fej közepe fölötti részek: a legelöl lévő (nem pici) = szemgolyó, pici = csillanás, többi = szemhéj (bőr)
  const top = mid.filter(o => !type.has(o.id) && o.z > headZ + 0.04);
  const ball = top.filter(o => o.n > 150).sort((a, b) => a.y - b.y)[0];
  for (const o of top) type.set(o.id, o === ball ? 'ball' : o.n <= 150 ? 'glint' : 'lid');
  const hasGlint = top.some(o => o !== ball && o.n <= 150);
  const ballInfo = ball ? { c: new THREE.Vector3(ball.x, ball.y, ball.z), r: 0 } : null;
  for (const o of mid) {
    if (type.has(o.id)) continue;
    if (o.n <= 100) type.set(o.id, 'teeth');
    else type.set(o.id, 'tongue');
  }
  if (ballInfo) for (let i = 0; i < n; i++) if (compOf[i] === ball.id) ballInfo.r = Math.max(ballInfo.r, Math.hypot(pos.getX(i) - ball.x, pos.getZ(i) - ball.z));
  const irisInfo = new Map();
  for (const o of list) if (type.get(o.id) === 'iris') irisInfo.set(o.id, { c: o, r: 0 });
  for (let i = 0; i < n; i++) { const ii = irisInfo.get(compOf[i]); if (ii) { const dx = pos.getX(i) - ii.c.x, dz = pos.getZ(i) - ii.c.z; ii.r = Math.max(ii.r, Math.hypot(dx, dz)); } }

  // (v43) bőrszínű folt a fejen a száj és a szem körül (nem színeződik be). Tengelyek: x oldal, -y előre, z fel.
  const mouthC = new THREE.Vector3(); let mw = 0;
  for (const o of list) { const tt = type.get(o.id); if (tt === 'teeth' || tt === 'tongue') { mouthC.x += o.x * o.n; mouthC.y += o.y * o.n; mouthC.z += o.z * o.n; mw += o.n; } }
  if (mw) mouthC.divideScalar(mw);
  let headR = 0.3;
  if (headC) { headR = 0; for (let i = 0; i < n; i++) if (compOf[i] === headC.id) headR = Math.max(headR, Math.abs(pos.getX(i) - headC.x)); headR = headR || 0.3; }
  // (v43) az orr: a fej legelőrébb álló pontja a száj és a szem között -> fekete
  let noseT = null;
  if (headC && mw && ballInfo) {
    let by = Infinity;
    for (let i = 0; i < n; i++) { if (compOf[i] !== headC.id) continue; const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); if (Math.abs(x) < 0.04 && z > mouthC.z + 0.015 && z < ballInfo.c.z - 0.06 && y < by) { by = y; noseT = new THREE.Vector3(x, y, z); } }
  }
  const noseF = (x, y, z) => noseT ? 1 - smooth(0.7, 1.0, Math.hypot((x - noseT.x) / 0.026, (y - noseT.y - 0.006) / 0.02, (z - noseT.z) / 0.021)) : 0;
  const faceSkin = (x, y, z, ny) => {
    if (ny > 0.25) return 0;                                         // csak az arc felőli oldalon
    let s = 0;
    if (mw) { const dx = (x - mouthC.x) / (headR * 0.5), dz = (z - mouthC.z) / (headR * 0.36); s = Math.max(s, 1 - smooth(0.72, 1.0, Math.hypot(dx, dz))); }
    return s * smooth(0.25, -0.15, ny);
  };
  const fixed = new Float32Array(n * 3), fur = new Float32Array(n), shade = new Float32Array(n), keep = new Uint8Array(n);      // keep: szem, fog, nyelv (a húson is a saját színe)
  const tmp = new THREE.Color();
  const mouthIdx = [];
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = type.get(compOf[i]) || 'body';
    if (t === 'teeth' || t === 'tongue') mouthIdx.push(i);
    if (t === 'teeth' || t === 'tongue' || t === 'ball' || t === 'glint' || t === 'iris') keep[i] = 1;
    const nz = nor ? nor.getZ(i) : 0;
    shade[i] = 0.72 + 0.28 * (nz * 0.5 + 0.5);
    let f = 0; tmp.copy(C.skin);
    if (t === 'body') { f = 1; }
    else if (t === 'arm') {
      f = smooth(0.38, 0.47, z);
      tmp.copy(C.hand).multiplyScalar(0.8 + 0.2 * smooth(0.15, 0.35, z));
    } else if (t === 'head') { const sk = faceSkin(x, y, z, nor ? nor.getY(i) : 0), nf = noseF(x, y, z); f = (1 - sk) * (1 - nf); tmp.copy(C.skin).multiplyScalar(0.97 * (1 - nf * 0.93)); }
    else if (t === 'antenna') { f = 1; }
    else if (t === 'lid') {
      // (v43) a szem fölötti kupola a játékos színét kapja, csak a szem elülső fele körül marad bőrszínű perem
      tmp.copy(C.skin).multiplyScalar(0.95); f = 1;
      if (ballInfo) { const r = ballInfo.r || 0.05, d = Math.hypot(x - ballInfo.c.x, y - ballInfo.c.y, z - ballInfo.c.z) / r; const ny = nor ? nor.getY(i) : 0; f = 1 - (1 - smooth(1.15, 1.55, d)) * smooth(-0.1, -0.55, ny) * smooth(ballInfo.c.z + r * 0.9, ballInfo.c.z + r * 0.2, z); }
    }
    else if (t === 'glint') { tmp.setRGB(1, 1, 1); }
    else if (t === 'ball') {
      // fekete szem, egy fehér pöttyel (fent, kicsit oldalt)
      tmp.copy(C.pupil);
      if (ballInfo && !hasGlint) { const r = ballInfo.r || 0.03; const dx = x - (ballInfo.c.x - r * 0.3), dz = z - (ballInfo.c.z + r * 0.35); if (y < ballInfo.c.y && Math.hypot(dx, dz) < r * 0.22) tmp.setRGB(1, 1, 1); }
    }
    else if (t === 'iris') {
      const ii = irisInfo.get(compOf[i]); const d = Math.hypot(x - ii.c.x, z - ii.c.z) / (ii.r || 1);
      tmp.copy(d < 0.42 ? C.pupil : C.iris);
      if (d >= 0.42) tmp.multiplyScalar(0.75 + 0.35 * d);
    }
    else if (t === 'teeth') { tmp.copy(C.teeth); }
    else if (t === 'tongue') { tmp.copy(C.tongue); }
    fur[i] = f;
    fixed[i * 3] = tmp.r; fixed[i * 3 + 1] = tmp.g; fixed[i * 3 + 2] = tmp.b;
  }
  return { fixed, fur, shade, eyeCenter, n, mouthIdx, keep };
}

// (v73) HÚS és BŐR réteg a visszanövéshez: a karakter SAJÁT formáján kúszik végig (nem gömbökből áll), szabálytalan, nedves széllel.
//  aRest = a csúcs helye nyugalmi pózban (m), aGrow = (testrész 0-3, mikor kerül sorra 0-1, szem/fog); uG = a 4 testrész állása (0 = még semmi, 1 = kész, 2 = kész, szegély nélkül)
const GROW_NOISE = `
float gh(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float gn(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(gh(i),gh(i+vec3(1,0,0)),f.x),mix(gh(i+vec3(0,1,0)),gh(i+vec3(1,1,0)),f.x),f.y),mix(mix(gh(i+vec3(0,0,1)),gh(i+vec3(1,0,1)),f.x),mix(gh(i+vec3(0,1,1)),gh(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
function growShader(m, U, flesh) {
  m.customProgramCacheKey = () => flesh ? 'growF' : 'growS';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, { uG: flesh ? U.uF : U.uK });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aRest, aGrow; uniform vec4 uG; uniform float uS, uT; uniform vec3 uArm; varying vec3 vRs, vFb, vGr;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
 { float pg = aGrow.x < .5 ? uG.x : aGrow.x < 1.5 ? uG.y : aGrow.x < 2.5 ? uG.z : uG.w; vGr = vec3(pg, aGrow.yz); vRs = aRest; float sx = aRest.x < 0. ? -1. : 1.;
 vec3 fd = aGrow.x < .5 ? normalize(vec3(sx * .6, .8, 0.)) : aGrow.x < 1.5 ? normalize(vec3(sx * .45, .9, 0.)) : uArm * vec3(sx, 1., 1.); vFb = aRest - fd * dot(aRest, fd) * .9;
 ${flesh ? 'float fr = clamp((pg * 1.6 - .3 - aGrow.y) * 2., 0., 1.); transformed -= normal * uS * (mix(.034, .005, fr) + .005 * sin(uT * 8. + aRest.y * 34.) * (1. - fr)) * (1. - aGrow.z);' : ''} }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT; varying vec3 vRs, vFb, vGr; float gE;' + GROW_NOISE)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (flesh ? `
 { float n1 = gn(vRs * 38.), n2 = gn(vRs * 13. + 5.); gE = vGr.x * 1.6 - .3 - vGr.y - (n1 * .5 + n2 * .5 - .5) * .5; if (gE < 0.) discard;
 float f1 = gn(vFb * 230.), f2 = gn(vFb * 62. + 3.), f3 = gn(vRs * 8. + 11.);
 vec3 c = mix(vec3(.12, .005, .007), vec3(.44, .05, .04), .2 + .8 * f1); c *= .42 + .85 * smoothstep(.22, .5, f2);
 c = mix(c, vec3(.58, .4, .33), smoothstep(.6, .8, f3) * (.25 + .6 * f1)); c = mix(c, vec3(.16, .01, .05), (1. - smoothstep(.0, .035, abs(gn(vRs * 17. + 31.) - .5))) * .55);
 diffuseColor.rgb = mix(c, vColor, vGr.z); }` : `
 { float n1 = gn(vRs * 44. + 9.), n2 = gn(vRs * 15. + 21.); gE = vGr.x * 1.6 - .3 - vGr.y - (n1 * .5 + n2 * .5 - .5) * .5; if (gE < 0.) discard;
 diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.15, .004, .006), (1. - smoothstep(.02, .15, gE)) * .95); }`))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (flesh ? '{ float ed = 1. - smoothstep(0., .13, gE); totalEmissiveRadiance += vec3(.05, .8, .2) * ed * ed * (.55 + .45 * sin(uT * 12.)); }' : ''));
  };
  return m;
}

// szörny színezés: csontok alapján (alkar, karmok, tüskék/agancs, test)
function buildMonsterColors(mesh, rig, style) {
  const geo = mesh.geometry, pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count;
  const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, bones = mesh.skeleton.bones;
  const cat = new Map(); // csont -> kategória
  const kids = b => b.children.filter(c => c.isBone);
  const chainLen = b => { let k = 0, c = b; while (c) { const ch = kids(c); k++; if (ch.length > 1) return -1; c = ch[0]; } return k; };
  for (const b of bones) cat.set(b, 'body');
  rig.head.traverse(b => { if (b.isBone) cat.set(b, 'head'); });
  // hosszú, el nem ágazó csont láncok = tüskék / agancsok
  for (const b of bones) if (b.name && /^part/.test(b.name) && chainLen(b) >= 6) b.traverse(x => { if (x.isBone) cat.set(x, 'spike'); });
  for (const a of [rig.armA, rig.armB]) {
    cat.set(a.up, 'body'); cat.set(a.lo, 'forearm');
    a.wr.traverse(b => { if (b.isBone) cat.set(b, 'forearm'); });   // alkar vége / fegyver cső
    if (a.palm) {
      a.palm.traverse(b => { if (b.isBone) cat.set(b, 'claw'); });
      // körmök = az ujj láncok utolsó csontja
      if (style.nail) for (const f of kidsOf(a.palm)) { const ch = chainOf(f); cat.set(ch[ch.length - 1], 'nail'); }
    }
  }
  if (style.boneCat) for (const b of bones) if (style.boneCat[b.name]) b.traverse(x => { if (x.isBone) cat.set(x, style.boneCat[b.name]); });
  const teeth = new Set(style.teethBones || []), bloodyT = new Set(style.bloodyTeeth || []);
  const col = {}; for (const k of Object.keys(style)) if (typeof style[k] === 'number') col[k] = new THREE.Color(style[k]);
  const fixed = new Float32Array(n * 3), fur = new Float32Array(n), shade = new Float32Array(n);
  const tmp = new THREE.Color(), dirtC = new THREE.Color(0x4a3e2a), bloodC = new THREE.Color(0x4a0306), bloodC2 = new THREE.Color(0x7e0a0f);
  const veinC = new THREE.Color(0x3a0a1e), bruiseC = new THREE.Color(0x4a2c3c), rotC = new THREE.Color(0x4f5028), fleshC = new THREE.Color(0x6a0a0e);
  // a fej közepe (a száj belseje befelé néz ehhez képest)
  mesh.updateMatrixWorld(true);
  const P = new Float32Array(n * 3), v = new THREE.Vector3(), nn = new THREE.Vector3();
  const headC = new THREE.Vector3(); let hk = 0;
  const dom = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    let best = 0, bw = -1;
    for (let j = 0; j < 4; j++) { const w = sw.getComponent(i, j); if (w > bw) { bw = w; best = si.getComponent(i, j); } }
    dom[i] = best;
    v.fromBufferAttribute(pos, i); mesh.localToWorld(v); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
    if (cat.get(bones[best]) === 'head') { headC.add(v); hk++; }
  }
  if (hk) headC.divideScalar(hk);
  const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  const mouthIdx = [];
  for (let i = 0; i < n; i++) {
    const bone = bones[dom[i]], bn = bone.name;
    let c = cat.get(bone) || 'body';
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    if (teeth.has(bn)) c = 'teeth';
    else if (c === 'head' && nor) {
      nn.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      v.set(x, y, z).sub(headC).normalize();
      if (nn.dot(v) < -0.1) { if (col.mouth) c = 'mouth'; mouthIdx.push(i); }
    }
    if (c === 'teeth') mouthIdx.push(i);
    tmp.copy(col[c] || col.body);
    if (style.dirty) {
      // kosz: sötét, foltos, sárgás-barna
      const d = fbm(x * 7 + 3, y * 7, z * 7);
      if (c !== 'mouth') tmp.lerp(dirtC, Math.max(0, (d - 0.38) * 1.5) * (c === 'teeth' || c === 'nail' ? 0.4 : 0.85));
      tmp.multiplyScalar(0.86 + 0.14 * vnoise(x * 60, y * 60, z * 60));
      // vér: nagy alvadt foltok + friss vér (a karmokon, alkaron, száj körül, mellkason több)
      const bias = c === 'nail' ? 0.3 : c === 'claw' ? 0.24 : c === 'forearm' ? 0.18 : c === 'head' ? 0.16 : c === 'mouth' ? 0.4 : c === 'teeth' ? (bloodyT.has(bn) ? 0.45 : 0.12) : 0.1;
      const b = fbm(x * 5.3 + 11, y * 5.3 + 5, z * 5.3) + bias;
      if (b > 0.56) tmp.lerp(vnoise(x * 30, y * 30, z * 30) > 0.45 ? bloodC : bloodC2, Math.min(0.95, (b - 0.56) * 4));
      // fröccsenések (apró pöttyök)
      if (vnoise(x * 90 + 2, y * 90, z * 90) > 0.82) tmp.lerp(bloodC2, 0.85);
      // lefelé folyó csíkok (a száj alatt és a karokon)
      const streak = vnoise(x * 45, y * 2.5, z * 45);
      if (streak > 0.72 && (c === 'head' || c === 'forearm' || c === 'body')) tmp.lerp(bloodC, Math.min(0.9, (streak - 0.72) * 5));
      // sötét karcolások / sebhelyek
      if (Math.abs(vnoise(x * 18 + 5, y * 18, z * 18) - 0.5) < 0.018) tmp.lerp(new THREE.Color(0x3a0506), 0.8);
    }
    if (style.scary && c !== 'mouth') {
      // erek (sötét lilás-vörös hálózat), zúzódások, rothadó zöldes foltok
      const vein = Math.abs(vnoise(x * 11 + 7, y * 11, z * 11) - 0.5);
      if (vein < 0.035 && c !== 'teeth' && c !== 'nail') tmp.lerp(veinC, (1 - vein / 0.035) * 0.7);
      const br = fbm(x * 3.1 + 40, y * 3.1, z * 3.1);
      if (br > 0.58 && c !== 'teeth') tmp.lerp(bruiseC, Math.min(0.55, (br - 0.58) * 3));
      const rot = fbm(x * 4.2 - 20, y * 4.2 + 9, z * 4.2);
      if (rot > 0.62 && c !== 'teeth' && c !== 'claw' && c !== 'nail') tmp.lerp(rotC, Math.min(0.6, (rot - 0.62) * 3.5));
      // nyitott sebek (nyers hús)
      const wd = vnoise(x * 14 + 3, y * 14 + 8, z * 14);
      if (wd > 0.8 && (c === 'body' || c === 'head' || c === 'forearm')) tmp.lerp(fleshC, Math.min(0.95, (wd - 0.8) * 7));
      // a karmok/kezek vérben áznak (a végük felé egyre sötétebb vörös)
      if (c === 'claw' || c === 'nail') tmp.lerp(bloodC, 0.35 + 0.35 * vnoise(x * 25, y * 25, z * 25));
      if (c === 'teeth') tmp.lerp(new THREE.Color(0x6b5a2a), 0.35 * vnoise(x * 80, y * 80, z * 80));
      tmp.multiplyScalar(0.84);
    }
    const nz = nor ? nor.getZ(i) : 0;
    shade[i] = (c === 'mouth' ? 0.5 : 0.62) + 0.38 * (nz * 0.5 + 0.5);
    fixed[i * 3] = tmp.r; fixed[i * 3 + 1] = tmp.g; fixed[i * 3 + 2] = tmp.b;
  }
  if (style.scary && mouthIdx.length > 10) {
    const Mc = new THREE.Vector3(); for (const i of mouthIdx) { Mc.x += P[i * 3]; Mc.y += P[i * 3 + 1]; Mc.z += P[i * 3 + 2]; } Mc.divideScalar(mouthIdx.length);
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      const d = Math.hypot(x - Mc.x, y - Mc.y, z - Mc.z);
      let k = d < 0.14 ? (1 - d / 0.14) * 0.85 : 0;
      // lefolyó csíkok a száj alól (áll, nyak, mellkas)
      const hz = Math.hypot(x - Mc.x, (z - Mc.z) * 0.8);
      if (y < Mc.y && hz < 0.16 && z > Mc.z - 0.12) { const st = vnoise(x * 38 + 1, 0.5, z * 38); if (st > 0.55) k = Math.max(k, Math.min(0.92, (st - 0.55) * 4) * Math.max(0, 1 - (Mc.y - y) / 0.55)); }
      if (k <= 0) continue;
      tmp.setRGB(fixed[i * 3], fixed[i * 3 + 1], fixed[i * 3 + 2]).lerp(vnoise(x * 50, y * 50, z * 50) > 0.5 ? bloodC : bloodC2, k);
      fixed[i * 3] = tmp.r; fixed[i * 3 + 1] = tmp.g; fixed[i * 3 + 2] = tmp.b;
    }
  }
  return { fixed, fur, shade, n, mouthIdx };
}

// ---- száj nyitás (beszédhez): az alsó állkapocs a szájzug mögötti tengely körül lefelé fordul ----
// mouthIdx: a száj részei (fogak, nyelv, száj belseje) -> ebből jön a száj közepe
function buildMouthMorph(mesh, rig, mouthIdx, angle) {
  const geo = mesh.geometry, pos = geo.attributes.position, n = pos.count;
  const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, bones = mesh.skeleton.bones;
  const headSet = new Set(); rig.head.traverse(b => { if (b.isBone) headSet.add(b); });
  mesh.updateMatrixWorld(true);
  const W = new Float32Array(n * 3), isHead = new Uint8Array(n), v = new THREE.Vector3();
  const H = new THREE.Vector3(); let hk = 0;
  for (let i = 0; i < n; i++) {
    let hw = 0; for (let j = 0; j < 4; j++) if (headSet.has(bones[si.getComponent(i, j)])) hw += sw.getComponent(i, j);
    v.fromBufferAttribute(pos, i); mesh.localToWorld(v); W[i * 3] = v.x; W[i * 3 + 1] = v.y; W[i * 3 + 2] = v.z;
    if (hw > 0.5) { isHead[i] = 1; H.add(v); hk++; }
  }
  if (!hk) return false;
  H.divideScalar(hk);
  const M = new THREE.Vector3(); let mk = 0;
  for (const i of mouthIdx) { M.x += W[i * 3]; M.y += W[i * 3 + 1]; M.z += W[i * 3 + 2]; mk++; }
  if (mk < 20) M.copy(H).add(new THREE.Vector3(0, -0.04, 0.12)); else M.divideScalar(mk);
  let R = 0; for (const i of mouthIdx) R = Math.max(R, Math.hypot(W[i * 3] - M.x, W[i * 3 + 1] - M.y, W[i * 3 + 2] - M.z));
  R = Math.min(0.26, Math.max(0.08, R * 1.25));
  const f = new THREE.Vector3(M.x - H.x, 0, M.z - H.z); if (f.lengthSq() < 1e-6) f.set(0, 0, 1); f.normalize();
  const J = new THREE.Vector3(H.x, M.y, H.z).lerp(M, 0.15);          // csukló: a fej közepe felé, a száj magasságában
  const axis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), f).normalize();
  const q = new THREE.Quaternion().setFromAxisAngle(axis, angle);
  if (f.clone().multiplyScalar(0.1).applyQuaternion(q).y > 0) q.setFromAxisAngle(axis, -angle);
  const inv = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().copy(mesh.matrixWorld).invert());
  const mouthSet = new Set(mouthIdx);
  const D = new Float32Array(n * 3), rel = new THREE.Vector3(), rot = new THREE.Vector3();
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  let moved = 0;
  for (let i = 0; i < n; i++) {
    if (!isHead[i] && !mouthSet.has(i)) continue;
    rel.set(W[i * 3] - J.x, W[i * 3 + 1] - J.y, W[i * 3 + 2] - J.z);
    if (rel.dot(f) < -0.02) continue;
    const dy = M.y - W[i * 3 + 1];
    const dist = Math.hypot(W[i * 3] - M.x, W[i * 3 + 1] - M.y, W[i * 3 + 2] - M.z);
    const w = sm(-0.008, 0.02, dy) * (1 - sm(R * 0.75, R * 1.35, dist));
    if (w <= 0.001) continue;
    rot.copy(rel).applyQuaternion(q).sub(rel).multiplyScalar(w).applyMatrix3(inv);
    D[i * 3] = rot.x; D[i * 3 + 1] = rot.y; D[i * 3 + 2] = rot.z; moved++;
  }
  if (!moved) return false;
  geo.morphAttributes.position = [new THREE.BufferAttribute(D, 3)];
  geo.morphTargetsRelative = true;
  return true;
}

export function avatarReady(key = 'player') { return !!templates[key]; }
export function modelInfo(key = 'player') { const t = templates[key]; return t ? { drop: t.drop, monster: t.monster } : null; }

// A csontváz felépítése alapján keresi meg a karokat és a fejet (nem név alapján):
//  tenyér = 3-5 rövid (2-3 csontos) ujj láncot tartó csont
//  kar = felkar -> alkar -> csukló -> tenyér
//  fej = a mellkas (a karok szülője) legmagasabban lévő, nem-kar gyereke
const kidsOf = b => b.children.filter(c => c.isBone);
function chainOf(b) { const out = []; let c = b; while (c) { out.push(c); const k = kidsOf(c); if (k.length !== 1) break; c = k[0]; } return out; }
function findRig(root) {
  root.updateMatrixWorld(true);
  const bones = []; root.traverse(o => { if (o.isBone) bones.push(o); });
  const straight = b => { let k = 0, c = b; while (c) { const ch = kidsOf(c); k++; if (ch.length > 1) return -1; c = ch[0]; } return k; };
  const arms = [];
  for (const palm of bones) {
    const f = kidsOf(palm); if (f.length < 3 || f.length > 5) continue;
    if (!f.every(x => { const l = straight(x); return l >= 2 && l <= 3; })) continue;
    const wr = palm.parent, lo = wr && wr.parent, up = lo && lo.parent;
    if (!(wr && wr.isBone && lo && lo.isBone && up && up.isBone && up.parent)) continue;
    arms.push({ up, lo, wr, palm });
  }
  if (arms.length < 1) return null;
  const chest = arms[0].up.parent;
  const wx = b => b.getWorldPosition(new THREE.Vector3()).x;
  if (arms.length < 2) {
    // a másik kar végén nincs kéz (pl. fegyver cső): a mellkas túloldali, legtöbb csontot tartó ága
    const desc = b => { let k = 0; b.traverse(o => { if (o.isBone) k++; }); return k; };
    const heaviest = b => b && kidsOf(b).sort((a, c) => desc(c) - desc(a))[0];
    const x0 = wx(arms[0].up);
    const up = kidsOf(chest).filter(b => b !== arms[0].up && Math.sign(wx(b)) === -Math.sign(x0) && Math.abs(wx(b)) > 0.03)
      .sort((a, c) => desc(c) - desc(a))[0];
    const lo = heaviest(up), wr = heaviest(lo);
    if (up && lo && wr) arms.push({ up, lo, wr, palm: null });
  }
  if (arms.length < 2) return null;
  const wy = b => b.getWorldPosition(new THREE.Vector3()).y;
  const cand = kidsOf(chest).filter(b => !arms.some(a => a.up === b));
  const head = cand.sort((a, b) => wy(b) - wy(a))[0] || chest;
  return { head, armA: arms[0], armB: arms[1], bones, chest };
}

// A karok meghosszabbítása a modellben (a kar egyben marad, nincs rés)
function stretchArms(mesh, k) {
  if (k === 1) return;
  const skel = mesh.skeleton, bones = skel.bones, inv = skel.boneInverses;
  const idx = new Map(bones.map((b, i) => [b, i]));
  const bindPos = b => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(inv[idx.get(b)]).invert());
  const rule = new Map();
  let top = mesh; while (top.parent) top = top.parent;
  const rig = findRig(top); if (!rig) return;
  for (const { up, lo, wr } of [rig.armA, rig.armB]) {
    if (!idx.has(up) || !idx.has(lo) || !idx.has(wr)) continue;
    const S = bindPos(up), E = bindPos(lo), W = bindPos(wr);
    const dE = E.clone().sub(S).multiplyScalar(k - 1), dW = W.clone().sub(E).multiplyScalar(k - 1);
    const uSE = E.clone().sub(S), lSE = uSE.lengthSq(), uEW = W.clone().sub(E), lEW = uEW.lengthSq();
    const clamp = x => Math.min(1, Math.max(0, x));
    rule.set(idx.get(up), (p, out) => out.copy(dE).multiplyScalar(clamp(_v1.subVectors(p, S).dot(uSE) / lSE)));
    rule.set(idx.get(lo), (p, out) => out.copy(dW).multiplyScalar(clamp(_v1.subVectors(p, E).dot(uEW) / lEW)).add(dE));
    const full = dE.clone().add(dW);
    wr.traverse(b => { if (b.isBone && idx.has(b)) rule.set(idx.get(b), (p, out) => out.copy(full)); });
    inv[idx.get(lo)].multiply(new THREE.Matrix4().makeTranslation(-dE.x, -dE.y, -dE.z));
    wr.traverse(b => { if (b.isBone && idx.has(b)) inv[idx.get(b)].multiply(new THREE.Matrix4().makeTranslation(-full.x, -full.y, -full.z)); });
    lo.position.multiplyScalar(k); wr.position.multiplyScalar(k);
  }
  const g = mesh.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  // (a bindMatrixInverse-t az updateMatrixWorld felülírja 'attached' módban, ezért magunk számoljuk)
  const bm = mesh.bindMatrix, bmi = mesh.bindMatrix.clone().invert();
  const p = new THREE.Vector3(), sh = new THREE.Vector3(), tot = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    tot.set(0, 0, 0); let any = false;
    p.fromBufferAttribute(pos, i).applyMatrix4(bm);
    for (let j = 0; j < 4; j++) {
      const wgt = sw.getComponent(i, j); if (wgt <= 0) continue;
      const f = rule.get(si.getComponent(i, j)); if (!f) continue;
      f(p, sh); tot.addScaledVector(sh, wgt); any = true;
    }
    if (!any) continue;
    p.add(tot).applyMatrix4(bmi);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  pos.needsUpdate = true;
  g.computeBoundingSphere();
}

// kar csontokhoz tartozó súly csúcsonként (0..1)
function armWeights(mesh, rig) {
  const sb = mesh.skeleton.bones, armIdx = new Set();
  for (const a of [rig.armA, rig.armB]) a.up.traverse(b => { if (b.isBone) armIdx.add(sb.indexOf(b)); });
  const si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight, n = si.count, out = new Float32Array(n);
  for (let i = 0; i < n; i++) { let w = 0; for (let j = 0; j < 4; j++) if (armIdx.has(si.getComponent(i, j))) w += sw.getComponent(i, j); out[i] = w; }
  return out;
}

// key: 'player' | 'monster1' | 'monster2'
export function loadAvatarModel(url, key = 'player') {
  return new Promise((resolve, reject) => {
    const manager = new THREE.LoadingManager();
    manager.setURLModifier(u => /\.tga$/i.test(u) ? BLANK_TGA : u);
    new ColladaLoader(manager).load(url, collada => {
      try {
        const model = collada.scene;
        let mesh = null; model.traverse(o => { if (o.isSkinnedMesh && !mesh) mesh = o; });
        if (!mesh) { reject(new Error('nincs skinned mesh')); return; }
        const monster = key !== 'player';
        const rigRaw = findRig(model);
        if (!rigRaw) { reject(new Error('nem található kar/fej a modellben')); return; }
        let colorData, eyeModel;
        if (!monster) {
          colorData = buildColorData(mesh.geometry);
          const e = colorData.eyeCenter;
          eyeModel = new THREE.Vector3(e.x, e.z, -e.y);   // Z-fel -> Y-fel
        } else {
          colorData = buildMonsterColors(mesh, rigRaw, MONSTER_STYLE[key] || MONSTER_STYLE.monster1);
          // szem: a fej csont fölött-előtt (a majomnál is kb. így van)
          eyeModel = rigRaw.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.11, 0.17));
        }
        try { buildMouthMorph(mesh, rigRaw, colorData.mouthIdx || [], monster ? 0.5 : 0.62); } catch (e) { console.warn('száj', e); }
        stretchArms(mesh, ARM_LEN);
        model.scale.setScalar(MODEL_SCALE);
        model.position.copy(eyeModel).multiplyScalar(-MODEL_SCALE);
        const yawG = new THREE.Group(); yawG.rotation.y = Math.PI; // a modell +Z felé néz -> megfordítjuk
        yawG.add(model);
        const root = new THREE.Group(); root.add(yawG);
        root.updateMatrixWorld(true);
        const rig0 = findRig(root);
        const head = rig0.head;
        const anchor = new THREE.Object3D(); anchor.name = 'eyeAnchor';
        root.add(anchor); anchor.position.set(0, 0, 0); root.updateMatrixWorld(true);
        head.attach(anchor);
        // a törzs legalja (ez ér a földhöz): a legalacsonyabb nem-kar csúcs
        const aw = armWeights(mesh, rig0), pos = mesh.geometry.attributes.position, si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
        const p = new THREE.Vector3(); let minY = Infinity, minI = -1;
        for (let i = 0; i < pos.count; i++) {
          if (aw[i] >= 0.5) continue;
          p.fromBufferAttribute(pos, i); mesh.localToWorld(p);
          if (p.y < minY) { minY = p.y; minI = i; }
        }
        // (v51) KALAP horgony: a fej teteje (root térben: +y fel, -z előre), a fejjel együtt mozog
        {
          const hb = new Set(); head.traverse(b => { if (b.isBone) hb.add(mesh.skeleton.bones.indexOf(b)); });
          const hv = []; let topY = -Infinity;
          for (let i = 0; i < pos.count; i++) {
            let w = 0; for (let j = 0; j < 4; j++) if (hb.has(si.getComponent(i, j))) w += sw.getComponent(i, j);
            if (w < 0.5) continue;
            const q = new THREE.Vector3().fromBufferAttribute(pos, i); mesh.localToWorld(q); hv.push(q); if (q.y > topY) topY = q.y;
          }
          const ha = new THREE.Object3D(); ha.name = 'hatAnchor';
          if (hv.length) {
            let cx = 0, cz = 0, k = 0, r = 0;
            for (const q of hv) if (q.y > topY - 0.04) { cx += q.x; cz += q.z; k++; }
            cx /= k; cz /= k;
            for (const q of hv) if (q.y > topY - 0.14) r = Math.max(r, Math.abs(q.x - cx));
            ha.position.set(cx, topY, cz); ha.userData.r = r || 0.12;
          } else { ha.position.set(0, 0.12, 0.02); ha.userData.r = 0.12; }
          root.add(ha); root.updateMatrixWorld(true); head.attach(ha);
        }
        const bottom = new THREE.Object3D(); bottom.name = 'bodyBottom';
        root.add(bottom);
        if (minI >= 0) {
          p.fromBufferAttribute(pos, minI); mesh.localToWorld(p);
          bottom.position.set(0, p.y, p.z);
          let bb = 0, bw = -1; for (let j = 0; j < 4; j++) { const w = sw.getComponent(minI, j); if (w > bw) { bw = w; bb = si.getComponent(minI, j); } }
          root.updateMatrixWorld(true);
          mesh.skeleton.bones[bb].attach(bottom);
        }
        templates[key] = { root, colorData, drop: minY < Infinity ? -minY : 0.75, monster };
        resolve();
      } catch (e) { reject(e); }
    }, undefined, reject);
  });
}

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _S = new THREE.Vector3(), _E = new THREE.Vector3(), _W = new THREE.Vector3(), _T = new THREE.Vector3();

// a karmok görbülete a hálóból (nyugalmi póz): ujjanként A = a tőtől a hegyig mutató irány, H = amerre a karom hegye görbül
function clawInfo(mesh, fingers) {
  const sb = mesh.skeleton.bones, si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight, n = si.count;
  const b2f = new Map(); fingers.forEach((ch, fi) => ch[0].traverse(b => { if (b.isBone) b2f.set(sb.indexOf(b), fi); }));
  const pts = fingers.map(() => []), tmp = new THREE.Vector3(), w = new Float32Array(fingers.length);
  for (let i = 0; i < n; i++) {
    w.fill(0);
    for (let j = 0; j < 4; j++) { const fi = b2f.get(si.getComponent(i, j)); if (fi !== undefined) w[fi] += sw.getComponent(i, j); }
    let bi = -1, bw = 0.6; for (let k = 0; k < w.length; k++) if (w[k] >= bw) { bw = w[k]; bi = k; }
    if (bi < 0) continue;
    mesh.getVertexPosition(i, tmp); mesh.localToWorld(tmp); pts[bi].push(tmp.clone());
  }
  return fingers.map((ch, fi) => {
    const P = pts[fi]; if (P.length < 20) return null;
    const base = ch[0].getWorldPosition(new THREE.Vector3());
    let far = null, fd = -1; for (const p of P) { const d = p.distanceTo(base); if (d > fd) { fd = d; far = p; } }
    const mid = new THREE.Vector3(); let nm = 0;
    for (const p of P) { const d = p.distanceTo(base); if (d > fd * 0.35 && d < fd * 0.65) { mid.add(p); nm++; } }
    if (!nm) return null; mid.divideScalar(nm);
    const A = far.clone().sub(base).normalize();
    const H = far.clone().sub(mid).normalize().sub(mid.clone().sub(base).normalize());
    H.addScaledVector(A, -H.dot(A));
    return { A, H: H.lengthSq() > 0.01 ? H.normalize() : null };
  });
}
// ujjak behajlítása (f: [hüvelyk, középső, kis] 0..1); a 4. (5.) ujj a kisujj értékét kapja
const _qc = new THREE.Quaternion();
function curlFingers(arm, f) {
  arm.fingers.forEach((ch, i) => {
    const a = Math.min(1, Math.max(0, f[Math.min(i, 2)] || 0)) * (i === 0 ? 0.75 : 1.2);
    ch.forEach((b, j) => {
      b.quaternion.copy(arm.fingerBind[i][j]);
      if (a > 1e-3) b.quaternion.multiply(_qc.setFromAxisAngle(arm.curlAxes[i][j], a));
    });
  });
}

function rotateBoneWorld(bone, from, to) {
  _q1.setFromUnitVectors(from, to);
  bone.getWorldQuaternion(_q2);
  _q2.premultiply(_q1);
  bone.parent.getWorldQuaternion(_q3).invert();
  bone.quaternion.copy(_q3.multiply(_q2));
  bone.updateMatrixWorld(true);
}

// karmolás nyom textúra
let scratchTex = null, shotTex = null;
function getScratchTex() {
  if (scratchTex) return scratchTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const x0 = 30 + i * 26, y0 = 18 + i * 4;
    g.strokeStyle = 'rgba(70,0,0,0.9)'; g.lineWidth = 11; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + 18, 64, x0 + 10, 112 - i * 6); g.stroke();
    g.strokeStyle = 'rgba(190,10,15,1)'; g.lineWidth = 6; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + 18, 64, x0 + 10, 112 - i * 6); g.stroke();
  }
  scratchTex = new THREE.CanvasTexture(c); scratchTex.colorSpace = THREE.SRGBColorSpace; return scratchTex;
}
function getShotTex() {
  if (shotTex) return shotTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(30,0,0,1)'); gr.addColorStop(0.35, 'rgba(150,5,10,1)'); gr.addColorStop(1, 'rgba(150,5,10,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  shotTex = new THREE.CanvasTexture(c); shotTex.colorSpace = THREE.SRGBColorSpace; return shotTex;
}
const decalGeo = new THREE.PlaneGeometry(1, 1);
// (v59) ráfröccsent vér folt (közös anyag)
let _bsm = null;
function getBloodSplatMat() {
  if (_bsm) return _bsm;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const blob = (x, y, r, a) => { g.fillStyle = `rgba(${100 + Math.random() * 30 | 0},0,6,${a})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  blob(32, 30, 11, 0.95); for (let i = 0; i < 6; i++) blob(32 + (Math.random() - 0.5) * 22, 30 + (Math.random() - 0.5) * 18, 3 + Math.random() * 5, 0.9);
  for (let i = 0; i < 10; i++) { const a = Math.random() * 6.28, d = 15 + Math.random() * 13; blob(32 + Math.cos(a) * d, 32 + Math.sin(a) * d, 1 + Math.random() * 2.5, 0.9); }
  g.fillRect(30, 36, 3, 20); blob(31.5, 56, 2.5, 0.95);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  _bsm = new THREE.MeshPhongMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, shininess: 70, specular: 0x331111 });
  return _bsm;
}
const stumpGeo = new THREE.IcosahedronGeometry(1, 2);
const stumpMat = new THREE.MeshPhongMaterial({ color: 0x6a0007, specular: 0x552020, shininess: 70 });
// (v59) RÉSZLETES SEB / CSONK: szakadozott hús (izomrost textúra), kiálló szilánkos csont, lógó inak, sötét alvadt perem.
//  A csoport +Y tengelye mutat kifelé (a sebből). Mérete: 1 = kb. a végtag sugara.
function meatTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#5a0006'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${150 + Math.random() * 60 | 0},${10 + Math.random() * 25 | 0},${20 + Math.random() * 20 | 0},${0.35 + Math.random() * 0.4})`; g.lineWidth = 1 + Math.random() * 3; const x = Math.random() * 128, y = Math.random() * 128; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (Math.random() - 0.5) * 40, y + 20, x + (Math.random() - 0.5) * 20, y + 40 + Math.random() * 30); g.stroke(); }
  for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(220,190,120,${0.4 + Math.random() * 0.35})`; g.beginPath(); g.ellipse(Math.random() * 128, Math.random() * 128, 3 + Math.random() * 7, 2 + Math.random() * 4, Math.random() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 14; i++) { const x = Math.random() * 128, y = Math.random() * 128, r = 4 + Math.random() * 12; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(20,0,0,0.8)'); gr.addColorStop(1, 'rgba(20,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(255,180,180,0.35)'; g.fillRect(Math.random() * 128, Math.random() * 128, 2 + Math.random() * 4, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
let _woundRes = null;
function woundRes() {
  if (_woundRes) return _woundRes;
  const rough = (g, amt, seed) => { const p = g.attributes.position; let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; const cache = new Map(); for (let i = 0; i < p.count; i++) { const k = p.getX(i).toFixed(3) + ',' + p.getY(i).toFixed(3) + ',' + p.getZ(i).toFixed(3); let f = cache.get(k); if (f === undefined) { f = 1 + (R() - 0.5) * amt; cache.set(k, f); } p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } g.computeVertexNormals(); return g; };
  // hús kupola (lapított, szakadozott)
  const flesh = rough(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), 0.35, 7); flesh.scale(1.05, 0.55, 1.05);
  // szakadt bőr perem (gyűrű, cakkos)
  const rim = rough(new THREE.TorusGeometry(1.0, 0.16, 5, 16), 0.5, 13); rim.rotateX(Math.PI / 2);
  // csont: henger + szilánkos vég
  const bone = new THREE.CylinderGeometry(0.34, 0.38, 0.9, 7); bone.translate(0, 0.3, 0);
  const splin = rough(new THREE.ConeGeometry(0.36, 0.55, 6, 2), 0.7, 29); splin.translate(0.03, 1.0, 0);
  const marrow = new THREE.CircleGeometry(0.17, 8); marrow.rotateX(-Math.PI / 2); marrow.translate(0, 0.755, 0);
  // inak / erek
  const tendon = new THREE.CylinderGeometry(0.05, 0.03, 1, 5); tendon.translate(0, 0.5, 0);
  _woundRes = {
    flesh, rim, bone, splin, marrow, tendon,
    gash: (() => { const g = new THREE.SphereGeometry(1, 12, 8); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 - Math.abs(y) * 0.25; p.setX(i, p.getX(i) * k * (0.85 + 0.3 * Math.sin(y * 9 + i))); } g.computeVertexNormals(); return g; })(),
    gashRim: (() => { const g = new THREE.TorusGeometry(1, 0.45, 8, 14); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (0.8 + 0.4 * Math.sin(i * 1.7))); g.computeVertexNormals(); return g; })(),
    flap: (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 0.2, -1.4, 0.3, -1, 0, 0, 0.2, -1.4, 0.3, 1, 0, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1, 0, 0, 0.5, 1, 1, 0], 2)); g.computeVertexNormals(); return g; })(),
    deepM: new THREE.MeshPhongMaterial({ color: 0x1a0002, specular: 0x330808, shininess: 100, side: THREE.DoubleSide }),
    fleshM: new THREE.MeshPhongMaterial({ map: meatTex(), color: 0xffffff, specular: 0x663333, shininess: 90 }),
    rimM: new THREE.MeshPhongMaterial({ color: 0x2a0003, specular: 0x220000, shininess: 30, flatShading: true }),
    boneM: new THREE.MeshPhongMaterial({ color: 0xe6dcc0, specular: 0x444444, shininess: 40, flatShading: true }),
    marrowM: new THREE.MeshPhongMaterial({ color: 0x7a1010, shininess: 60 }),
    tendonM: new THREE.MeshPhongMaterial({ color: 0xa85a5a, specular: 0x553333, shininess: 80 }),
    veinM: new THREE.MeshPhongMaterial({ color: 0x3a0008, specular: 0x441111, shininess: 70 }),
  };
  return _woundRes;
}
export function makeWound(withBone = true, seed = 1) {
  const W = woundRes(), g = new THREE.Group();
  let s = seed * 9301 + 49297; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.add(new THREE.Mesh(W.flesh, W.fleshM));
  const rim = new THREE.Mesh(W.rim, W.rimM); rim.position.y = 0.05; g.add(rim);
  if (withBone) {
    const b = new THREE.Group(); b.position.set((R() - 0.5) * 0.3, 0, (R() - 0.5) * 0.3); b.rotation.set((R() - 0.5) * 0.5, R() * 6, (R() - 0.5) * 0.5);
    b.add(new THREE.Mesh(W.bone, W.boneM), new THREE.Mesh(W.splin, W.boneM), new THREE.Mesh(W.marrow, W.marrowM)); g.add(b);
  }
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(W.tendon, i % 2 ? W.veinM : W.tendonM), a = R() * 6.28, d = 0.35 + R() * 0.4;
    m.position.set(Math.cos(a) * d, 0.15, Math.sin(a) * d); m.rotation.set((R() - 0.5) * 1.4, 0, (R() - 0.5) * 1.4); m.scale.set(1, 0.4 + R() * 0.9, 1); g.add(m);
  }
  return g;
}
// ------------------------------------------------------------
//  egy karakter példány
// ------------------------------------------------------------
export function createAvatar(colorHex, { layer = 0, firstPerson = false, model = 'player' } = {}) {
  const template = templates[model] || templates.player;
  if (!template) return null;
  const root = SkeletonUtils.clone(template.root);
  let mesh = null; root.traverse(o => { if (o.isSkinnedMesh) mesh = o; });
  const src = mesh.geometry, geo = new THREE.BufferGeometry();
  for (const k of Object.keys(src.attributes)) if (k !== 'color') geo.setAttribute(k, src.attributes[k]);
  const rigFP = findRig(root);
  if (firstPerson) {
    // belső nézet: csak a karok és a kezek látszanak
    const sb = mesh.skeleton.bones, armIdx = new Set();
    for (const a of [rigFP.armA, rigFP.armB]) a.up.traverse(b => { if (b.isBone) armIdx.add(sb.indexOf(b)); });
    const si = src.attributes.skinIndex, sw = src.attributes.skinWeight, nV = si.count, m = new Uint8Array(nV);
    for (let i = 0; i < nV; i++) {
      let w = 0; for (let j = 0; j < 4; j++) if (armIdx.has(si.getComponent(i, j))) w += sw.getComponent(i, j);
      m[i] = w >= 0.5 ? 1 : 0;
    }
    const out = [];
    const tri = src.index ? src.index.count / 3 : src.attributes.position.count / 3;
    for (let t = 0; t < tri; t++) {
      const a = src.index ? src.index.getX(t * 3) : t * 3, b = src.index ? src.index.getX(t * 3 + 1) : t * 3 + 1, c = src.index ? src.index.getX(t * 3 + 2) : t * 3 + 2;
      if (m[a] && m[b] && m[c]) out.push(a, b, c);
    }
    geo.setIndex(out);
  } else if (src.index) geo.setIndex(src.index);
  const colAttr = new THREE.BufferAttribute(new Float32Array(template.colorData.n * 3), 3);
  geo.setAttribute('color', colAttr);
  if (src.morphAttributes.position) { geo.morphAttributes.position = src.morphAttributes.position; geo.morphTargetsRelative = src.morphTargetsRelative; }
  mesh.geometry = geo; mesh.material = template.monster ? getMonsterMat() : getSharedMat(); mesh.frustumCulled = false;
  if (geo.morphAttributes.position) { mesh.updateMorphTargets(); mesh.morphTargetInfluences[0] = 0; }
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50); // (sugárvetéshez: mindig átengedi)
  root.traverse(o => o.layers.set(layer));

  const bones = []; root.traverse(o => { if (o.isBone) bones.push(o); });
  const bind = bones.map(b => b.quaternion.clone());
  const rig = rigFP;
  const head = rig.head, anchor = root.getObjectByName('eyeAnchor'), bottomMark = root.getObjectByName('bodyBottom');
  root.updateMatrixWorld(true);
  const headBindRel = head.getWorldQuaternion(new THREE.Quaternion());
  const armA = { ...rig.armA }, armB = { ...rig.armB };
  const ax = root.worldToLocal(armA.up.getWorldPosition(new THREE.Vector3())).x;
  const left = ax < 0 ? armA : armB, right = ax < 0 ? armB : armA;
  left.side = -1; right.side = 1;

  // ---- kéz kalibráció (nyugalmi pózban, root = identitás) ----
  for (const arm of [left, right]) {
    arm.loPos0 = arm.lo.position.clone(); arm.wrPos0 = arm.wr.position.clone();
    if (arm.palm) arm.wr.scale.setScalar(HAND_SCALE);   // (a fegyver cső marad eredeti méretű)
    const palm = arm.palm;
    arm.fingers = palm ? kidsOf(palm).slice(0, 5).map(chainOf) : [];
    root.updateMatrixWorld(true);
    const W = arm.wr.getWorldPosition(new THREE.Vector3());
    const El = arm.lo.getWorldPosition(new THREE.Vector3());
    const last = ch => ch[ch.length - 1];
    const tipOf = (ch, d = 0.025) => { const b = last(ch); return b.localToWorld(b.position.clone().normalize().multiplyScalar(d)); };
    // hüvelykujj = ami a test felé (befelé) mutat; ez kerül előre (a szörnyeknél nem az első csont)
    if (arm.fingers.length > 1) {
      const score = ch => { const d = tipOf(ch).sub(ch[0].getWorldPosition(new THREE.Vector3())); return -arm.side * d.x / (d.length() || 1); };
      let ti = 0; arm.fingers.forEach((ch, i) => { if (score(ch) > score(arm.fingers[ti])) ti = i; });
      if (ti) arm.fingers.unshift(arm.fingers.splice(ti, 1)[0]);
    }
    arm.fingerBind = arm.fingers.map(ch => ch.map(b => b.quaternion.clone()));
    const clawFix = (MONSTER_STYLE[model] || {}).clawFix;
    if (clawFix && arm.fingers.length) arm.claws = clawInfo(mesh, arm.fingers);
    const thumbTip = arm.fingers[0] ? tipOf(arm.fingers[0]) : W.clone().add(new THREE.Vector3(0, 0, -1));
    const Y = new THREE.Vector3().subVectors(El, W).normalize();
    const Z = new THREE.Vector3().subVectors(W, thumbTip);
    Z.addScaledVector(Y, -Z.dot(Y)).normalize();
    const X = new THREE.Vector3().crossVectors(Y, Z).normalize();
    // (a 3-as szörnynél a hüvelykujj párhuzamos a többivel és a csukló meg van törve: ott az ujjak iránya adja
    //  a kéz tengelyét, a tenyér oldala marad az eredeti -> az ujjak előre állnak és befelé hajlanak)
    if ((MONSTER_STYLE[model] || {}).fingerBasis && arm.fingers.length > 1) {
      const F = new THREE.Vector3(); for (const ch of arm.fingers.slice(1)) F.add(tipOf(ch).sub(W));
      if (F.lengthSq() > 1e-8) {
        Y.copy(F.normalize().negate());
        X.addScaledVector(Y, -X.dot(Y)).normalize();
        Z.crossVectors(X, Y).normalize();
      }
    }
    let palmDir = X.clone().multiplyScalar(arm.side > 0 ? -1 : 1);
    if (clawFix && arm.claws) {
      // 'hand' (3-as szörny): a tenyér = amerre a karmok görbülnek -> ez kerül lefelé (a kontroller alja felé)
      if (clawFix === 'hand') {
        const Pm = new THREE.Vector3(); for (const c of arm.claws) if (c && c.H) Pm.add(c.H);
        Pm.addScaledVector(Y, -Pm.dot(Y));
        if (Pm.lengthSq() > 1e-8) { Z.copy(Pm.normalize()); X.crossVectors(Y, Z).normalize(); palmDir = Z.clone(); }
      }
      // minden ujjat a saját tengelye körül úgy fordítunk, hogy a karma a tenyér felé görbüljön
      arm.fingers.forEach((ch, i) => {
        const c = arm.claws[i]; if (!c || !c.H) return;
        const T = palmDir.clone().addScaledVector(c.A, -palmDir.dot(c.A)); if (T.lengthSq() < 1e-6) return; T.normalize();
        const ang = Math.atan2(c.A.dot(new THREE.Vector3().crossVectors(c.H, T)), c.H.dot(T));
        if (Math.abs(ang) < 0.15) return;
        const b0 = ch[0], qW = b0.getWorldQuaternion(new THREE.Quaternion());
        qW.premultiply(new THREE.Quaternion().setFromAxisAngle(c.A, ang));
        b0.quaternion.copy(b0.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(qW));
        root.updateMatrixWorld(true);
      });
      arm.fingerBind = arm.fingers.map(ch => ch.map(b => b.quaternion.clone()));
    }
    arm.basisInv = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)).invert();
    arm.wrRest = arm.wr.getWorldQuaternion(new THREE.Quaternion());
    arm.curlAxes = arm.fingers.map(ch => ch.map((b, j) => {
      const p0 = b.getWorldPosition(new THREE.Vector3());
      const p1 = j < ch.length - 1 ? ch[j + 1].getWorldPosition(new THREE.Vector3()) : tipOf(ch);
      const dir = p1.sub(p0).normalize();
      const axW = new THREE.Vector3().crossVectors(dir, palmDir);
      if (axW.lengthSq() < 1e-8) axW.copy(X); axW.normalize();
      return axW.applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert());
    }));
    const tipsOpen = arm.fingers.map(ch => tipOf(ch, 0.012));
    curlFingers(arm, [0.8, 1, 1]); root.updateMatrixWorld(true);
    const fist = new THREE.Vector3(); let cnt = 0;
    for (const ch of arm.fingers.slice(1)) for (const b of ch) { fist.add(b.getWorldPosition(_v2)); cnt++; }
    if (cnt) fist.divideScalar(cnt); else fist.copy(W);
    arm.fingers.forEach((ch, i) => ch.forEach((b, j) => b.quaternion.copy(arm.fingerBind[i][j])));
    root.updateMatrixWorld(true);
    arm.probeLocal = tipsOpen.map(t => t.sub(fist).applyQuaternion(arm.basisInv));
    arm.gripLocal = fist.sub(W).applyQuaternion(arm.wrRest.clone().invert());
  }

  // ---- csonkok (letépett fej / kar helyén véres seb) ----
  let missing = 0;
  const stumps = {};
  {
    root.updateMatrixWorld(true);
    const _wp = new THREE.Vector3(), _wd = new THREE.Vector3();
    const mk = (bone, r, isHead) => {
      // (v59) részletes seb: kifelé (a szülő csonttól el) néz, a nyakon felfelé
      const s = makeWound(true, r * 1000 | 0);
      bone.getWorldPosition(s.position); s.scale.setScalar(r * 0.95);
      bone.parent.getWorldPosition(_wp); _wd.subVectors(s.position, _wp); if (isHead || _wd.lengthSq() < 1e-6) _wd.set(0, 1, 0); _wd.normalize();
      s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _wd);
      s.updateMatrixWorld(true); bone.parent.attach(s);
      s.traverse(o => o.layers.set(layer)); s.visible = false; return s;
    };
    stumps.head = mk(head, 0.07, true);
    stumps.armL = mk(left.up, 0.06);
    stumps.armR = mk(right.up, 0.06);
  }
  function setMissing(mask) {
    missing = mask | 0;
    for (const k of Object.keys(PART_BIT)) stumps[k].visible = !!(missing & PART_BIT[k]);
  }
  const partBone = p => p === 'head' ? head : p === 'armL' ? left.up : right.up;
  // a csonk helye és kifelé mutató iránya (vérsugárhoz)
  function stumpInfo(part, outP, outD) {
    stumps[part].getWorldPosition(outP);
    rig.chest.getWorldPosition(outD); outD.subVectors(outP, outD);
    if (part === 'head') outD.y += 0.1;
    outD.normalize();
    return outP;
  }

  let yaw = 0, firstUpdate = true;

  // ---- állkapocs (a modellekben külön csont csoport): beszédnél ezt nyitjuk ----
  // a fej alatti csontok közül az, amelyiknek legalább 4 gyereke van és a gyerekei a legalacsonyabban vannak
  let jaw = null, jawIdx = -1; const jawAxis = new THREE.Vector3(1, 0, 0); let jawSign = 1;
  {
    root.updateMatrixWorld(true);
    let best = Infinity;
    head.traverse(b => {
      if (!b.isBone || b === head) return;
      const k = kidsOf(b); if (k.length < 4) return;
      let y = 0; for (const c of k) y += c.getWorldPosition(_v1).y; y /= k.length;
      if (y < best) { best = y; jaw = b; }
    });
    if (jaw) {
      jawIdx = bones.indexOf(jaw);
      // a modell oldalirányú tengelye az állkapocs saját terében
      jawAxis.set(1, 0, 0).applyQuaternion(jaw.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
      // irány: amerre a legelöl lévő (a modell -Z felé néz) gyerek lefelé mozdul
      const k = kidsOf(jaw); let front = k[0], fz = Infinity;
      for (const c of k) { const z = c.getWorldPosition(_v1).z; if (z < fz) { fz = z; front = c; } }
      const y0 = front.getWorldPosition(_v1).y, q0 = jaw.quaternion.clone();
      jaw.quaternion.multiply(_q1.setFromAxisAngle(jawAxis, 0.3)); jaw.updateMatrixWorld(true);
      if (front.getWorldPosition(_v1).y > y0) jawSign = -1;
      jaw.quaternion.copy(q0); root.updateMatrixWorld(true);
    }
  }
  const JAW_OPEN = template.monster ? 0.66 : 0.8;   // nagyra nyitott száj (radián)
  let voiceLvl = 0, talkHold = 0, mouthAmt = 0, mouthT = Math.random() * 10;

  var dmgOn = false, baseCol = null, und = null, lastHex = colorHex;
  function setColor(hex) {
    lastHex = hex;
    const cd = template.colorData, c = new THREE.Color(hex), a = colAttr.array;
    // (v61) komorabb szín: tompább, sötétebb (nem virágszínű), a többi rész (arc, kéz) is kicsit sötétebb, piszkosabb
    { const hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, hsl.s * 0.5, Math.min(0.42, hsl.l * 0.62 + 0.03)); }
    const FX = 0.78;
    for (let i = 0; i < cd.n; i++) {
      const f = template.monster ? 0 : cd.fur[i], s = cd.shade[i];
      a[i * 3] = (cd.fixed[i * 3] * FX * (1 - f) + c.r * f) * s;
      a[i * 3 + 1] = (cd.fixed[i * 3 + 1] * FX * 0.97 * (1 - f) + c.g * f) * s;
      a[i * 3 + 2] = (cd.fixed[i * 3 + 2] * FX * 0.94 * (1 - f) + c.b * f) * s;
    }
    if (und) {       // (v67) élőhalott bőr: fakó, zöldes / szürkés, foltos; a hiányzó rész széle véres
      const V = und.V, z = V.zombie, T = z ? [0.2, 0.26, 0.13] : [0.24, 0.22, 0.17], mk = z ? 0.72 : 0.45;
      for (let i = 0; i < cd.n; i++) {
        const l = 0.35 + 1.3 * (a[i * 3] * 0.3 + a[i * 3 + 1] * 0.55 + a[i * 3 + 2] * 0.15), g = V.grime[i], e = V.edge[i];
        for (let j = 0; j < 3; j++) { let v = a[i * 3 + j] * (1 - mk) + T[j] * l * mk; v *= 0.55 + 0.6 * g; v += ((j ? 0.018 : 0.3) - v) * e; a[i * 3 + j] = v; }
      }
    }
    baseCol = new Float32Array(a);
    if (dmgOn) applyDmg(); else colAttr.needsUpdate = true;
  }
  setColor(colorHex);

  const _Qw = new THREE.Quaternion(), _Tw = new THREE.Vector3();
  function solveHand(arm, hand, poleP = null) {
    if (!hand || !hand.p) return;
    if (hand.q) {
      _Qw.copy(hand.q).multiply(arm.basisInv).multiply(arm.wrRest);
      _Tw.copy(arm.gripLocal).applyQuaternion(_Qw);
      _Tw.subVectors(hand.p, _Tw);
      solveArm(arm, _Tw, true);
      arm.wr.parent.getWorldQuaternion(_q3).invert();
      arm.wr.quaternion.copy(_q3.multiply(_Qw));
      arm.wr.updateMatrixWorld(true);
    } else solveArm(arm, hand.p, false, poleP);
    curlFingers(arm, hand.f || [0, 0, 0]);
    arm.wr.updateMatrixWorld(true);
  }

  function solveArm(arm, target, exact, poleP = null) {
    if (!target) return;
    arm.lo.position.copy(arm.loPos0); arm.wr.position.copy(arm.wrPos0);
    arm.up.updateMatrixWorld(true);
    arm.up.getWorldPosition(_S); arm.lo.getWorldPosition(_E); arm.wr.getWorldPosition(_W);
    let a = _S.distanceTo(_E), b = _E.distanceTo(_W);
    _T.copy(target); _v1.subVectors(_S, _T); const dl = _v1.length(); if (!exact && dl > 1e-4) _T.addScaledVector(_v1, 0.07 / dl);
    const n = _v2.subVectors(_T, _S); let d = n.length(); if (d < 1e-4) return; n.divideScalar(d);
    const reach = (a + b) * 0.97;
    if (d > reach) {
      const s = Math.min(d / reach, MAX_STRETCH);
      arm.lo.position.copy(arm.loPos0).multiplyScalar(s); arm.wr.position.copy(arm.wrPos0).multiplyScalar(s);
      arm.up.updateMatrixWorld(true);
      arm.lo.getWorldPosition(_E); arm.wr.getWorldPosition(_W);
      a *= s; b *= s;
    }
    d = Math.min(Math.max(d, 0.08), (a + b) * 0.999);
    const pole = poleP ? _v3.subVectors(poleP, _S) : _v3.set(arm.side * 1.0, -0.45, 0.55).applyQuaternion(root.quaternion);
    pole.addScaledVector(n, -pole.dot(n));
    if (pole.lengthSq() < 1e-6) pole.set(arm.side, 0, 0); pole.normalize();
    const cosA = Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d))), sinA = Math.sqrt(1 - cosA * cosA);
    const E2 = _v4.copy(_S).addScaledVector(n, a * cosA).addScaledVector(pole, a * sinA);
    rotateBoneWorld(arm.up, _v1.subVectors(_E, _S).normalize(), E2.sub(_S).normalize());
    arm.lo.getWorldPosition(_E); arm.wr.getWorldPosition(_W);
    _T.copy(_S).addScaledVector(n, d);
    rotateBoneWorld(arm.lo, _v1.subVectors(_W, _E).normalize(), _v4.subVectors(_T, _E).normalize());
  }

  // headPos/headQuat: világ, lHand/rHand: { p, q, f } (vagy null)
  function update(headPos, headQuat, lHand, rHand, dt) {
    _v1.set(0, 0, -1).applyQuaternion(headQuat); _v1.y = 0;
    if (_v1.lengthSq() > 1e-4) {
      const ty = Math.atan2(-_v1.x, -_v1.z);
      let diff = Math.atan2(Math.sin(ty - yaw), Math.cos(ty - yaw));
      if (firstUpdate) { yaw = ty; diff = 0; firstUpdate = false; }
      const maxD = 0.7;
      if (diff > maxD) { yaw += diff - maxD; diff = maxD; } else if (diff < -maxD) { yaw += diff + maxD; diff = -maxD; }
      yaw += diff * (1 - Math.exp(-3 * dt));
    }
    root.rotation.set(0, yaw, 0);
    root.position.copy(headPos);
    for (let i = 0; i < bones.length; i++) bones[i].quaternion.copy(bind[i]);
    for (const arm of [left, right]) { arm.lo.position.copy(arm.loPos0); arm.wr.position.copy(arm.wrPos0); }
    head.scale.setScalar(1); left.up.scale.setScalar(1); right.up.scale.setScalar(1);
    root.updateMatrixWorld(true);
    _q1.copy(root.quaternion).invert().multiply(headQuat);
    const ang = 2 * Math.acos(Math.min(1, Math.abs(_q1.w)));
    if (ang > 1.25) _q1.slerp(_q2.identity(), 1 - 1.25 / ang);
    _q2.copy(root.quaternion).multiply(_q1).multiply(headBindRel);
    head.parent.getWorldQuaternion(_q3).invert();
    head.quaternion.copy(_q3.multiply(_q2));
    // száj: beszéd közben nagyra nyitva, közben kicsit mozog (nyílik-csukódik)
    mouthT += dt;
    if (voiceLvl > 0.05) talkHold = 0.18; else talkHold -= dt;
    const talking = talkHold > 0;
    const tgt = talking ? Math.min(1, 0.62 + voiceLvl * 1.2) * (0.78 + 0.22 * Math.sin(mouthT * 13.0) * Math.sin(mouthT * 5.3 + 1)) : 0;
    mouthAmt += (tgt - mouthAmt) * (1 - Math.exp(-(tgt > mouthAmt ? 28 : 12) * dt));
    if (jaw) { jaw.quaternion.multiply(_q3.setFromAxisAngle(jawAxis, jawSign * JAW_OPEN * mouthAmt)); }
    else if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[0] = mouthAmt;
    head.updateMatrixWorld(true);
    anchor.getWorldPosition(_v1);
    root.position.add(_v2.subVectors(headPos, _v1));
    root.updateMatrixWorld(true);
    solveHand(left, lHand);
    solveHand(right, rHand);
    if (firstPerson || (missing & 1)) { head.scale.setScalar(missing & 1 ? 1e-4 : 0.001); head.updateMatrixWorld(true); }
    left.up.scale.setScalar(missing & 2 ? 1e-4 : 1);
    right.up.scale.setScalar(missing & 4 ? 1e-4 : 1);
    if (missing & 6) { left.up.updateMatrixWorld(true); right.up.updateMatrixWorld(true); }
    applyRegrow(); applyFullRegrow(); applyGrow();
  }

  // ---- test ütköző gömbök (karmolás / lövés / megfogás) ----
  // gerinc csontok a mellkastól lefelé (csak amik közel vannak: a modell gyökér csontja a föld alatt van)
  const spineBones = []; {
    const c0 = rig.chest.getWorldPosition(new THREE.Vector3());
    let b = rig.chest;
    while (b && b.isBone && b.getWorldPosition(_v1).distanceTo(c0) < 0.45) { spineBones.push(b); b = b.parent; }
  }
  const sph = [];
  function bodySpheres() {
    let k = 0;
    const put = (obj, r, up = 0) => { if (!sph[k]) sph[k] = { c: new THREE.Vector3(), r: 0 }; obj.getWorldPosition(sph[k].c); sph[k].c.y += up; sph[k].r = r; k++; };
    if (!(missing & 1)) put(head, 0.17, 0.08);
    for (const b of spineBones) put(b, 0.22);
    if (bottomMark) put(bottomMark, 0.2, 0.18);
    sph.length = k;
    return sph;
  }
  function bottomPos(out) { return bottomMark ? bottomMark.getWorldPosition(out) : out.copy(root.position).setY(root.position.y - template.drop); }

  // ---- rongybaba: a test fő pontjai nyugalmi pózban (a gyökérhez képest), és a póz beállítása a pontokból ----
  let ragR = null;
  function resetPose() {
    for (let i = 0; i < bones.length; i++) bones[i].quaternion.copy(bind[i]);
    for (const arm of [left, right]) { arm.lo.position.copy(arm.loPos0); arm.wr.position.copy(arm.wrPos0); }
    head.scale.setScalar(1); left.up.scale.setScalar(1); right.up.scale.setScalar(1);
    root.updateMatrixWorld(true);
  }
  function ragRest() {
    if (ragR) return ragR;
    const p0 = root.position.clone(), q0 = root.quaternion.clone();
    root.position.set(0, 0, 0); root.quaternion.identity(); resetPose();
    const w = o => o.getWorldPosition(new THREE.Vector3());
    ragR = { bottom: bottomPos(new THREE.Vector3()), chest: w(rig.chest), head: w(anchor), shL: w(left.up), elL: w(left.lo), haL: w(left.wr), shR: w(right.up), elR: w(right.lo), haR: w(right.wr) };
    root.position.copy(p0); root.quaternion.copy(q0); root.updateMatrixWorld(true);
    return ragR;
  }
  const _rgA = new THREE.Vector3(), _rgB = new THREE.Vector3(), _rgC = new THREE.Vector3();
  function ragPose(q, pos, headP, lP, rP, f = [0.15, 0.25, 0.25], lE = null, rE = null) {
    root.quaternion.copy(q); root.position.copy(pos); resetPose();
    // fej: a nyak iránya a fej pont felé
    rig.chest.getWorldPosition(_rgA); anchor.getWorldPosition(_rgB); _rgB.sub(_rgA);
    _rgC.subVectors(headP, _rgA);
    if (_rgB.lengthSq() > 1e-8 && _rgC.lengthSq() > 1e-8) rotateBoneWorld(head, _rgB.normalize(), _rgC.normalize());
    if (lP) solveHand(left, { p: lP, q: null, f }, lE);
    if (rP) solveHand(right, { p: rP, q: null, f }, rE);
    if (firstPerson || (missing & 1)) { head.scale.setScalar(missing & 1 ? 1e-4 : 0.001); head.updateMatrixWorld(true); }
    left.up.scale.setScalar(missing & 2 ? 1e-4 : 1);
    right.up.scale.setScalar(missing & 4 ? 1e-4 : 1);
    if (missing & 6) { left.up.updateMatrixWorld(true); right.up.updateMatrixWorld(true); }
    applyRegrow(); applyFullRegrow(); applyGrow();
  }

  // ---- karmolás / lövés nyomok a testen ----
  const marks = [];
  const ray = new THREE.Raycaster(); ray.layers.set(layer);
  // (v61) a felszín pontja + normál + csont a ponthoz legközelebb (sugár a test pont felől)
  function surfHit(point) {
    const s = bodySpheres(); if (!s.length) return null;
    let best = s[0], bd = Infinity;
    for (const o of s) { const d = o.c.distanceTo(point) - o.r; if (d < bd) { bd = d; best = o; } }
    const n = new THREE.Vector3().subVectors(point, best.c); if (n.lengthSq() < 1e-6) n.set(0, 0, 1); n.normalize();
    ray.set(_v2.copy(best.c).addScaledVector(n, 0.7), _v3.copy(n).negate()); ray.far = 1.4;
    const hits = ray.intersectObject(mesh, false);
    const pos = new THREE.Vector3().copy(best.c).addScaledVector(n, best.r); let boneIdx = -1, nrm = n;
    if (hits.length) {
      pos.copy(hits[0].point);
      if (hits[0].face) {
        const sw = geo.attributes.skinWeight, si = geo.attributes.skinIndex, a = hits[0].face.a; let bw = -1;
        for (let j = 0; j < 4; j++) { const w = sw.getComponent(a, j); if (w > bw) { bw = w; boneIdx = si.getComponent(a, j); } }
      }
    }
    const host = boneIdx >= 0 ? mesh.skeleton.bones[boneIdx] : best === s[0] ? head : (spineBones[0] || root);
    return { pos, nrm, host, bd };
  }
  // ---- (v61) a BŐR SZÍNE változik (nem matrica): vér, zúzódás (lila/kék közép, sárgás-zöld szél) ----
  const NV = colAttr.count, dmgB = new Float32Array(NV), dmgZ = new Float32Array(NV), dmgS = new Float32Array(NV); dmgOn = true;
  let vwCache = null, vwT = -1;
  function vertWorld() {
    const now = performance.now(); if (vwCache && now - vwT < 40) return vwCache;
    if (!vwCache) vwCache = new Float32Array(NV * 3);
    mesh.updateMatrixWorld(true); mesh.skeleton.update();
    const v = new THREE.Vector3();
    for (let i = 0; i < NV; i++) { mesh.getVertexPosition(i, v); v.applyMatrix4(mesh.matrixWorld); vwCache[i * 3] = v.x; vwCache[i * 3 + 1] = v.y; vwCache[i * 3 + 2] = v.z; }
    vwT = now; return vwCache;
  }
  // arr: dmgB (vér) / dmgZ (zúzódás) / dmgS (seb széle); az erősség a középtől kifelé csökken, zajos szélű
  function paint(arr, p, R, amt, seed = 0, ax = null, len = 0) {
    const w = vertWorld(), R2 = R * R * (1 + len * len * 4);
    for (let i = 0; i < NV; i++) {
      let dx = w[i * 3] - p.x, dy = w[i * 3 + 1] - p.y, dz = w[i * 3 + 2] - p.z;
      let d2 = dx * dx + dy * dy + dz * dz; if (d2 > R2) continue;
      if (ax) { const along = dx * ax.x + dy * ax.y + dz * ax.z, cl = Math.max(-len, Math.min(len, along)); dx -= ax.x * cl; dy -= ax.y * cl; dz -= ax.z * cl; d2 = dx * dx + dy * dy + dz * dz; }
      const k = 1 - Math.sqrt(d2) / R; if (k <= 0) continue;
      const nz = 0.65 + 0.35 * Math.sin(i * 12.9898 + seed * 78.233);
      arr[i] = Math.min(1, arr[i] + amt * k * k * nz * 1.6);
    }
    applyDmg();
  }
  const BLOOD_C = [0.26, 0.012, 0.012], BRUISE_C = [0.2, 0.07, 0.26], YEL_C = [0.42, 0.4, 0.16], RAW_C = [0.42, 0.06, 0.07];
  function applyDmg() {
    const a = colAttr.array, base = baseCol || (baseCol = new Float32Array(a));
    for (let i = 0; i < NV; i++) {
      const b = dmgB[i], z = dmgZ[i], s = dmgS[i], j = i * 3;
      let r = base[j], g = base[j + 1], bl = base[j + 2];
      if (z > 0.001) {
        const lum = (r + g + bl) / 3, zc = Math.min(1, z * 1.3), rim = Math.max(0, 1 - Math.abs(z - 0.25) * 5) * 0.5;
        r = r * (1 - zc) + BRUISE_C[0] * (0.6 + lum) * zc; g = g * (1 - zc) + BRUISE_C[1] * (0.6 + lum) * zc; bl = bl * (1 - zc) + BRUISE_C[2] * (0.6 + lum) * zc;
        if (z < 0.4) { r += (YEL_C[0] * lum * 2 - r) * rim * 0.5; g += (YEL_C[1] * lum * 2 - g) * rim * 0.5; bl += (YEL_C[2] * lum * 2 - bl) * rim * 0.5; }
      }
      if (s > 0.001) { const k = Math.min(1, s); r += (RAW_C[0] - r) * k; g += (RAW_C[1] - g) * k; bl += (RAW_C[2] - bl) * k; }
      if (b > 0.001) { const k = Math.min(0.92, b); r += (BLOOD_C[0] - r) * k; g += (BLOOD_C[1] - g) * k; bl += (BLOOD_C[2] - bl) * k; }
      a[j] = r; a[j + 1] = g; a[j + 2] = bl;
    }
    colAttr.needsUpdate = true;
  }
  // ---- (v61) 3D SEBEK: karmolás = 3 nyitott vágás (húsos szél, sötét mély közép), lövés = kráter húsos peremmel ----
  function addMark(point, kind = 'c', seed = 0) {
    const H = surfHit(point); if (!H) return null;
    const W = woundRes(), R = rng((seed * 7919 + marks.length * 131) | 0);
    const g = new THREE.Group(); g.userData.wound = true;
    g.position.copy(H.pos); g.lookAt(_v2.copy(H.pos).add(H.nrm)); g.rotateZ(R() * 6.28);
    if (kind === 's') {
      const rim = new THREE.Mesh(W.gashRim, W.fleshM); rim.scale.set(0.014, 0.014, 0.012); g.add(rim);
      const hole = new THREE.Mesh(W.gash, W.deepM); hole.scale.set(0.009, 0.009, 0.004); hole.position.z = 0.002; g.add(hole);
      for (let i = 0; i < 4; i++) { const sh = new THREE.Mesh(W.gash, W.fleshM), a = R() * 6.28; sh.scale.set(0.004, 0.0025, 0.004); sh.position.set(Math.cos(a) * 0.016, Math.sin(a) * 0.016, 0.003); g.add(sh); }
      paint(dmgS, H.pos, 0.035, 0.9, seed); paint(dmgB, H.pos, 0.085, 0.8, seed + 1); paint(dmgZ, H.pos, 0.07, 0.35, seed + 2);
    } else {
      const n = kind === 'c3' ? 4 : 3, L = 0.06 + R() * 0.035;
      const ax = new THREE.Vector3(0, 1, 0).applyQuaternion(g.quaternion);
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2) * 0.022 + (R() - 0.5) * 0.006, l = L * (0.75 + R() * 0.4), sl = (R() - 0.5) * 0.015;
        const lip = new THREE.Mesh(W.gash, W.fleshM); lip.scale.set(0.0075, l / 2, 0.0045); lip.position.set(off, sl, 0.0015); lip.rotation.z = (R() - 0.5) * 0.12; g.add(lip);
        const deep = new THREE.Mesh(W.gash, W.deepM); deep.scale.set(0.0028, l / 2 * 0.86, 0.0055); deep.position.set(off, sl, 0.0022); deep.rotation.z = lip.rotation.z; g.add(deep);
        // szakadt bőr lebeny a vágás szélén
        if (R() < 0.6) { const fl = new THREE.Mesh(W.flap, W.fleshM); fl.scale.set(0.008, 0.012, 0.006); fl.position.set(off + 0.008, sl + (R() - 0.5) * l * 0.5, 0.003); fl.rotation.set(0.6, 0, R() * 3); g.add(fl); }
        const wp = new THREE.Vector3(off, sl, 0).applyMatrix4(new THREE.Matrix4().compose(g.position, g.quaternion, new THREE.Vector3(1, 1, 1)));
        paint(dmgS, wp, 0.014, 0.8, seed + i, ax, l * 0.5); paint(dmgB, wp, 0.04, 0.7, seed + i + 9, ax, l * 0.6);
      }
      paint(dmgZ, H.pos, 0.07, 0.15, seed + 5);
    }
    g.traverse(o => o.layers.set(layer));
    g.updateMatrixWorld(true); H.host.attach(g);
    marks.push(g);
    while (marks.length > 12) { const o = marks.shift(); o.parent && o.parent.remove(o); }      // (v83) kevesebb seb modell (gyorsabb)
    return { p: H.pos.clone(), n: H.nrm.clone() };
  }
  // ütés: zúzódás (lassan sötétedik / terjed), erős ütésnél kis vér is
  function addBruise(point, strength = 1) {
    const H = surfHit(point); if (!H) return;
    paint(dmgZ, H.pos, 0.075 + 0.045 * strength, 0.45 * strength, (Math.random() * 1000) | 0);
    if (strength > 1.2) paint(dmgB, H.pos, 0.03, 0.3, 3);
  }
  function clearMarks() { for (const m of marks) { m.parent && m.parent.remove(m); if (m.material) m.material.dispose(); } marks.length = 0; for (const m of bloodMarks) m.parent && m.parent.remove(m); bloodMarks.length = 0; dmgB.fill(0); dmgZ.fill(0); dmgS.fill(0); applyDmg(); }
  // ---- (v59) VISSZANÖVÉS (zöld gyógyszer): előbb a CSONT nő ki a csonkból, aztán köré az IZOM (nyers hús), végül a BŐR (a kar) ----
  const REGROW_MS = 2800, regrowA = {}, rgVis = {};
  const _ra = new THREE.Vector3(), _rb = new THREE.Vector3(), _rc = new THREE.Vector3(), _rd = new THREE.Vector3(), _rY = new THREE.Vector3(0, 1, 0);
  const easeO = x => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
  const easeB = x => { x = Math.min(1, Math.max(0, x)); const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  function regrow(mask) { if (!(mask & 7)) return; growRes(); const now = performance.now(); for (const p of ['head', 'armL', 'armR']) if (mask & PART_BIT[p]) regrowA[p] = now; }
  // ---- (v73) hús + bőr réteg ----
  let growR = null, headHid = null;
  const growOn = { f: [0, 0, 0, 0], k: [2, 2, 2, 2], on: false };
  function growData() {
    if (template.grow) return template.grow;
    const p0 = root.position.clone(), q0 = root.quaternion.clone(), keepP = bones.map(b => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
    root.position.set(0, 0, 0); root.quaternion.identity(); resetPose();
    const w = o => o.getWorldPosition(new THREE.Vector3()), pos = src.attributes.position, si = src.attributes.skinIndex, sw = src.attributes.skinWeight, n = pos.count, sb = mesh.skeleton.bones, gb = new Uint8Array(sb.length), v = new THREE.Vector3();
    head.traverse(b => { if (b.isBone) gb[sb.indexOf(b)] = 1; }); left.up.traverse(b => { if (b.isBone) gb[sb.indexOf(b)] = 2; }); right.up.traverse(b => { if (b.isBone) gb[sb.indexOf(b)] = 3; });
    const rest = new Float32Array(n * 3), gr = new Float32Array(n * 3), lo = [1e9, 1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9, -1e9], neck = w(head), arm = [left, right].map(a => [w(a.up), w(a.lo), w(a.wr)]), kp = template.colorData.keep;
    const along = (p, A) => { let best = 1e9, s = 0, L = 0; for (let k = 0; k < 2; k++) { const d = _v1.subVectors(A[k + 1], A[k]), l = d.length(), t = Math.max(0, _v2.subVectors(p, A[k]).dot(d) / (l * l)), u = k ? t : Math.min(1, t), q = _v3.copy(A[k]).addScaledVector(d, u).distanceTo(p); if (q < best) { best = q; s = L + u * l; } L += l; } return s; };
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i); mesh.applyBoneTransform(i, v); v.applyMatrix4(mesh.matrixWorld); rest[i * 3] = v.x; rest[i * 3 + 1] = v.y; rest[i * 3 + 2] = v.z;
      const acc = [0, 0, 0, 0]; for (let j = 0; j < 4; j++) acc[gb[si.getComponent(i, j)]] += sw.getComponent(i, j); let g = 0; for (let q = 1; q < 4; q++) if (acc[q] > acc[g]) g = q;
      const f = g === 0 ? v.y * 0.6 - v.z * 0.4 : g === 1 ? (v.y - neck.y) * 0.5 - v.z * 0.5 : along(v, arm[g - 2]);      // törzs: alulról, hátulról előre; fej: a nyaktól, az arc a végén; kar: a válltól az ujjakig
      gr[i * 3] = g; gr[i * 3 + 1] = f; gr[i * 3 + 2] = kp && kp[i] ? 1 : 0; lo[g] = Math.min(lo[g], f); hi[g] = Math.max(hi[g], f);
    }
    for (let i = 0; i < n; i++) { const g = gr[i * 3]; gr[i * 3 + 1] = (gr[i * 3 + 1] - lo[g]) / Math.max(1e-5, hi[g] - lo[g]); }
    const bx = [0, 1].map(g => { const b = new THREE.Box3(); for (let i = 0; i < n; i++) if (gr[i * 3] === g) b.expandByPoint(v.set(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2])); return { c: b.getCenter(new THREE.Vector3()), h: b.getSize(new THREE.Vector3()).multiplyScalar(0.5) }; }); bx[1].c.sub(neck);
    const size = a => { const b = new THREE.Box3().setFromArray(a); return b.getSize(new THREE.Vector3()).length(); }, g0 = new Float32Array(n * 3); for (let i = 0; i < n; i++) { g0[i * 3] = pos.getX(i); g0[i * 3 + 1] = pos.getY(i); g0[i * 3 + 2] = pos.getZ(i); }
    const ad = new THREE.Vector3().subVectors(arm[1][2], arm[1][0]).normalize();
    root.position.copy(p0); root.quaternion.copy(q0); bones.forEach((b, i) => { b.position.copy(keepP[i][0]); b.quaternion.copy(keepP[i][1]); b.scale.copy(keepP[i][2]); }); root.updateMatrixWorld(true);
    return (template.grow = { rest: new THREE.BufferAttribute(rest, 3), gr: new THREE.BufferAttribute(gr, 3), s: size(g0) / size(rest), arm: ad, tor: bx[0], hd: bx[1] });
  }
  function growRes() {
    if (growR) return growR;
    const D = growData(); geo.setAttribute('aRest', D.rest); geo.setAttribute('aGrow', D.gr);
    const U = { uF: { value: new THREE.Vector4() }, uK: { value: new THREE.Vector4(2, 2, 2, 2) }, uS: { value: D.s }, uT: { value: 0 }, uArm: { value: D.arm } };
    const base = mesh.material, skin = growShader(base.clone(), U, false), fm = growShader(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x6a4a48, shininess: 70 }), U, true);
    const fl = new THREE.SkinnedMesh(geo, fm); fl.position.copy(mesh.position); fl.quaternion.copy(mesh.quaternion); fl.scale.copy(mesh.scale); fl.bind(mesh.skeleton, mesh.bindMatrix); fl.bindMode = mesh.bindMode; fl.frustumCulled = false; fl.layers.mask = mesh.layers.mask;
    if (mesh.morphTargetInfluences) fl.morphTargetInfluences = mesh.morphTargetInfluences; fl.boundingSphere = mesh.boundingSphere; fl.raycast = () => {}; fl.visible = false; mesh.parent.add(fl);
    return (growR = { U, base, skin, fl });
  }
  // a testrészek állása (PARTS: 0 törzs, 1 fej, 2 bal kar, 3 jobb kar) -> anyag / láthatóság
  const ramp = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const setGrow = (i, f, k) => { growOn.f[i] = f; growOn.k[i] = k >= 1 ? 2 : k; growOn.on = true; };
  function applyGrow() {
    const R = growR; if (!R) return;
    if (!growOn.on) { if (R.fl.visible || mesh.material === R.skin) { R.fl.visible = false; if (mesh.material === R.skin) mesh.material = R.base; } return; }
    const { f, k } = growOn; R.U.uF.value.set(f[0], f[1], f[2], f[3]); R.U.uK.value.set(k[0], k[1], k[2], k[3]); R.U.uT.value = (performance.now() / 1000) % 1000;
    if (mesh.material !== R.skin) { R.base = mesh.material; mesh.material = R.skin; }
    R.fl.visible = f.some((x, i) => x > 0.1 && k[i] < 2);
    growOn.on = false; for (let i = 0; i < 4; i++) { f[i] = 0; k[i] = 2; }
  }
  // (v63) közös csont / izom formák: hosszú csont (vastag ízületi végek, vékony szár), izomhas (orsó)
  let _bGeo = null;
  function boneGeos() {
    if (_bGeo) return _bGeo;
    const V2 = (a) => a.map(p => new THREE.Vector2(p[0], p[1]));
    const long = new THREE.LatheGeometry(V2([[0, 0], [1.3, 0.01], [1.75, 0.045], [1.6, 0.085], [1.05, 0.15], [0.8, 0.28], [0.72, 0.5], [0.8, 0.72], [1.05, 0.85], [1.6, 0.915], [1.75, 0.955], [1.3, 0.99], [0, 1]]), 9);
    const spindle = new THREE.LatheGeometry(V2([[0, 0], [0.3, 0.04], [0.75, 0.18], [1, 0.42], [0.96, 0.62], [0.7, 0.82], [0.28, 0.96], [0, 1]]), 10);
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 7); cyl.translate(0, 0.5, 0);
    const sph = new THREE.SphereGeometry(1, 10, 8), sphLo = new THREE.SphereGeometry(1, 7, 5);
    const box = new THREE.BoxGeometry(1, 1, 1);
    _bGeo = { long, spindle, cyl, sph, sphLo, box };
    return _bGeo;
  }
  // koponya (egység méret, -z előre): agykoponya, arc, szemgödrök, orrüreg, járomcsont, fogsorok, állkapocs
  function makeSkull(W) {
    const G = boneGeos(), g = new THREE.Group();
    const add = (geo, m, p, s, r) => { const o = new THREE.Mesh(geo, m); o.position.set(...p); o.scale.set(...s); if (r) o.rotation.set(...r); g.add(o); return o; };
    add(G.sph, W.boneM, [0, 0.16, 0.06], [0.82, 0.88, 0.98]);                      // agykoponya
    add(G.sph, W.boneM, [0, -0.22, -0.3], [0.62, 0.58, 0.6]);                       // arc
    add(G.sph, W.boneM, [0, 0.12, -0.55], [0.6, 0.32, 0.25]);                       // homlok / szemöldök ív
    for (const s of [-1, 1]) {
      add(G.sph, W.deepM, [s * 0.26, -0.05, -0.74], [0.19, 0.17, 0.12]);           // szemgödör
      add(G.sph, W.boneM, [s * 0.46, -0.26, -0.48], [0.17, 0.1, 0.24]);            // járomcsont
      add(G.sph, W.boneM, [s * 0.68, -0.08, 0.02], [0.12, 0.3, 0.38]);             // halánték
    }
    add(G.sph, W.deepM, [0, -0.3, -0.86], [0.08, 0.14, 0.06]);                     // orrüreg
    const tooth = new THREE.MeshPhongMaterial({ color: 0xf0ead6, shininess: 90, specular: 0x666666 });
    for (let i = 0; i < 10; i++) { const a = (i - 4.5) / 4.5 * 1.0; add(G.box, tooth, [Math.sin(a) * 0.36, -0.56, -0.26 - Math.cos(a) * 0.36], [0.07, 0.11, 0.05], [0, a, 0]); }
    const jaw = new THREE.Group(); jaw.position.set(0, -0.56, -0.02); g.add(jaw);
    const jw = (geo, m, p, s, r) => { const o = new THREE.Mesh(geo, m); o.position.set(...p); o.scale.set(...s); if (r) o.rotation.set(...r); jaw.add(o); return o; };
    const arc = new THREE.TorusGeometry(0.38, 0.075, 6, 16, Math.PI * 1.15); arc.rotateX(Math.PI / 2); arc.rotateY(Math.PI / 2 - Math.PI * 0.575);
    jw(arc, W.boneM, [0, -0.12, -0.24], [1, 1, 1]);
    jw(G.sph, W.boneM, [0, -0.15, -0.62], [0.14, 0.1, 0.08]);                     // áll
    for (const s of [-1, 1]) jw(G.box, W.boneM, [s * 0.4, 0.02, -0.02], [0.06, 0.34, 0.14], [0.25, 0, 0]);   // állkapocs ág
    for (let i = 0; i < 10; i++) { const a = (i - 4.5) / 4.5 * 1.0; jw(G.box, tooth, [Math.sin(a) * 0.34, -0.05, -0.24 - Math.cos(a) * 0.34], [0.065, 0.1, 0.05], [0, a, 0]); }
    g.userData.jaw = jaw;
    return g;
  }
  // bordakosár (törzshossz egységben, -z előre, +z hát): 7 pár görbe borda, szegycsont, lapockák
  function makeRibcage(W) {
    const g = new THREE.Group(), G = boneGeos();
    for (let i = 0; i < 7; i++) {
      const y = 0.04 - i * 0.12, k = Math.sin((i + 1.2) / 8 * Math.PI), rx = 0.24 + 0.12 * k, f = 0.2 + 0.08 * k, b = 0.16;
      for (const s of [-1, 1]) {
        const pts = [[s * 0.03, y, b], [s * rx * 0.8, y - 0.02, b * 0.75], [s * rx, y - 0.05, 0], [s * rx * 0.78, y - 0.1, -f * 0.75], [s * (i < 5 ? 0.06 : 0.16), y - 0.13 - (i > 4 ? 0.05 : 0), -f]].map(p => new THREE.Vector3(...p));
        const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.018 - i * 0.0008, 5);
        g.add(new THREE.Mesh(tube, W.boneM));
        if (i < 6) { const cc = new THREE.Mesh(G.sphLo, W.tendonM); cc.position.copy(pts[4]); cc.scale.set(0.03, 0.018, 0.02); g.add(cc); }   // porc a szegycsontnál
      }
    }
    const st = new THREE.Mesh(G.box, W.boneM); st.position.set(0, -0.3, -0.24); st.scale.set(0.07, 0.62, 0.03); g.add(st);   // szegycsont
    const xi = new THREE.Mesh(G.sph, W.boneM); xi.position.set(0, -0.64, -0.23); xi.scale.set(0.04, 0.07, 0.02); g.add(xi);
    for (const s of [-1, 1]) { const sc = new THREE.Mesh(G.sph, W.boneM); sc.position.set(s * 0.2, -0.1, 0.22); sc.scale.set(0.13, 0.19, 0.025); sc.rotation.z = s * 0.25; g.add(sc); }   // lapocka
    return g;
  }
  function makePelvis(W) {
    const g = new THREE.Group(), G = boneGeos();
    for (const s of [-1, 1]) {
      const il = new THREE.Mesh(G.sph, W.boneM); il.position.set(s * 0.21, 0.06, 0.02); il.scale.set(0.2, 0.17, 0.05); il.rotation.set(0.2, s * 0.7, s * 0.25); g.add(il);   // csípőlapát
      const so = new THREE.Mesh(G.sph, W.deepM); so.position.set(s * 0.25, -0.1, -0.03); so.scale.setScalar(0.05); g.add(so);   // vápa
      const is = new THREE.Mesh(G.sph, W.boneM); is.position.set(s * 0.13, -0.16, 0.02); is.scale.set(0.06, 0.08, 0.06); g.add(is);
    }
    const sac = new THREE.Mesh(G.sph, W.boneM); sac.position.set(0, 0.0, 0.13); sac.scale.set(0.1, 0.16, 0.05); g.add(sac);   // keresztcsont
    const pub = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 5, 12, Math.PI), W.boneM); pub.rotation.x = Math.PI / 2; pub.rotation.z = Math.PI; pub.position.set(0, -0.14, -0.02); g.add(pub);
    return g;
  }
  const _perp = new THREE.Vector3(), _up0 = new THREE.Vector3(0, 1, 0), _fw0 = new THREE.Vector3();
  function perpOf(dir, ref, out) { out.crossVectors(dir, ref); if (out.lengthSq() < 1e-6) out.crossVectors(dir, _fw0.set(1, 0, 0)); return out.normalize(); }
  // egy kar csontjai + izmai: felkarcsont, orsó- és singcsont, kéztő + ujjpercek, izomhasak, zöld erek
  function makeArmRig(W, glowM) {
    const G = boneGeos(), g = new THREE.Group(), mk = (geo, m) => { const o = new THREE.Mesh(geo, m); g.add(o); return o; };
    const A = { g, hum: mk(G.long, W.boneM), rad: mk(G.long, W.boneM), uln: mk(G.long, W.boneM), palm: mk(G.sph, W.boneM),
      fing: [0, 1, 2, 3].map(() => [mk(G.long, W.boneM), mk(G.long, W.boneM)]), thumb: mk(G.long, W.boneM), tip: mk(G.sph, W.boneM),
      mus: [0, 1, 2, 3, 4].map(() => mk(G.spindle, W.fleshM)), ten: [0, 1, 2, 3].map(() => mk(G.cyl, W.tendonM)), vein: [0, 1, 2].map(() => mk(G.cyl, glowM)) };
    A.all = [A.hum, A.rad, A.uln, A.palm, ...A.fing.flat(), A.thumb, A.tip, ...A.mus, ...A.ten, ...A.vein];
    return A;
  }
  const _aq1 = new THREE.Vector3(), _aq2 = new THREE.Vector3(), _aq3 = new THREE.Vector3(), _aq4 = new THREE.Vector3(), _aq5 = new THREE.Vector3();
  // pa = váll, pb = könyök, pc = csukló; fb: csont (0-1), fm: hús (0-1), fh: kéz (0-1)
  function poseArmRig(A, pa, pb, pc, fb, fm, fh, twitch, upRef) {
    const l1 = pa.distanceTo(pb), l2 = pb.distanceTo(pc), tot = l1 + l2, L = tot * fb, br = tot * 0.02, mr = tot * 0.06;
    segTo(A.hum, pa, pb, Math.min(L, l1), br);
    const d2 = _aq1.subVectors(pc, pb).normalize(), pp = perpOf(d2, upRef, _aq2), L2 = Math.max(0, L - l1);
    segTo(A.rad, _aq3.copy(pb).addScaledVector(pp, br * 0.9), _aq4.copy(pc).addScaledVector(pp, br * 0.9), L2, br * 0.62);
    segTo(A.uln, _aq3.copy(pb).addScaledVector(pp, -br * 0.9), _aq4.copy(pc).addScaledVector(pp, -br * 0.9), L2 * 1.02, br * 0.55);
    A.tip.visible = fb < 0.98; if (A.tip.visible) { A.tip.position.copy(L <= l1 ? _aq3.copy(pa).lerp(pb, L / Math.max(1e-5, l1)) : _aq3.copy(pb).lerp(pc, Math.min(1, L2 / Math.max(1e-5, l2)))); A.tip.scale.setScalar(br * 1.6); }
    // kéz: kéztő + 4 ujj (2 perc) + hüvelyk
    A.palm.visible = fh > 0.01; if (A.palm.visible) { A.palm.position.copy(pc).addScaledVector(d2, br * 2 * fh); A.palm.scale.set(br * 2.4 * fh, br * 2.4 * fh, br * 2.4 * fh); }
    const fl = tot * 0.07 * fh;
    A.fing.forEach((f, i) => {
      const off = (i - 1.5) * br * 1.3, base = _aq3.copy(pc).addScaledVector(d2, br * 3.4 * fh).addScaledVector(pp, off);
      const dir = _aq5.copy(d2).addScaledVector(pp, (i - 1.5) * 0.12).normalize(), mid = _aq4.copy(base).addScaledVector(dir, fl * 0.55);
      segTo(f[0], base, mid, fl * 0.55, br * 0.32); segTo(f[1], mid, _aq1.copy(mid).addScaledVector(dir, fl * 0.45), fl * 0.45, br * 0.27);
      d2.subVectors(pc, pb).normalize();
    });
    { const b = _aq3.copy(pc).addScaledVector(d2, br * 1.6).addScaledVector(pp, br * 2.4), dir = _aq5.copy(d2).addScaledVector(pp, 0.8).normalize(); segTo(A.thumb, b, _aq4.copy(b).addScaledVector(dir, fl * 0.7), fl * 0.7, br * 0.34); }
    // izmok: 3 a felkaron (bicepsz, tricepsz, delta), 2 az alkaron
    const d1 = _aq1.subVectors(pb, pa).normalize(), p1 = perpOf(d1, upRef, _aq2), p1b = _aq5.crossVectors(d1, p1).normalize();
    const m1 = Math.min(1, fm * 1.3), m2 = Math.max(0, Math.min(1, fm * 1.3 - 0.3));
    [[0, 0.75], [Math.PI, 0.7], [Math.PI / 2, 0.55]].forEach(([a, k], i) => {
      const o = _aq3.copy(p1).multiplyScalar(Math.cos(a) * mr * 0.45).addScaledVector(p1b, Math.sin(a) * mr * 0.45);
      segTo(A.mus[i], _aq4.copy(pa).add(o), _aq4.clone().addScaledVector(d1, l1), l1 * m1, mr * k * fm * (i === 0 ? twitch : 1));
      A.mus[i].visible = fm > 0.01;
    });
    d2.subVectors(pc, pb).normalize(); const p2 = perpOf(d2, upRef, _aq2);
    [[0.6, 0.6], [-0.6, 0.55]].forEach(([s, k], i) => {
      const o = _aq3.copy(p2).multiplyScalar(s * mr * 0.4);
      segTo(A.mus[3 + i], _aq4.copy(pb).add(o), _aq4.clone().addScaledVector(d2, l2 * 0.85), l2 * 0.85 * m2, mr * k * fm * (i ? 2 - twitch : 1));
      A.mus[3 + i].visible = fm > 0.01 && m2 > 0.01;
    });
    // inak (fehéres-rózsaszín szalagok a könyökön / csuklón), zöld erek a teljes karon
    const D2 = d2.clone(), P2 = p2.clone(), P2b = new THREE.Vector3().crossVectors(D2, P2);
    for (let i = 0; i < 4; i++) { const a = i * 1.57, o = P2.clone().multiplyScalar(Math.cos(a) * mr * 0.5).addScaledVector(P2b, Math.sin(a) * mr * 0.5), a0 = pb.clone().add(o).addScaledVector(D2, l2 * 0.55); segTo(A.ten[i], a0, a0.clone().addScaledVector(D2, l2 * 0.45), l2 * 0.45 * m2, br * 0.28); }
    const D1 = new THREE.Vector3().subVectors(pb, pa).normalize(), P1 = perpOf(D1, upRef, new THREE.Vector3()), P1b = new THREE.Vector3().crossVectors(D1, P1);
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.5, o = P1.clone().multiplyScalar(Math.cos(a) * mr * 0.62).addScaledVector(P1b, Math.sin(a) * mr * 0.62), q = Math.min(1, fm * 1.2); if (i) segTo(A.vein[i], pb.clone().addScaledVector(o, 0.6), pc.clone().addScaledVector(o, 0.5), l2 * Math.max(0, q * 2 - 1), br * 0.15); else segTo(A.vein[i], pa.clone().add(o), pb.clone().add(o), l1 * Math.min(1, q * 2), br * 0.15); }      // (v73) a könyöknél megtörik, nem feszül át rajta
  }
  function rgGroup(p) {
    if (rgVis[p]) return rgVis[p];
    const W = woundRes(), G = boneGeos(), g = new THREE.Group(); g.matrixAutoUpdate = false;
    const mk = (geo, mat) => { const m = new THREE.Mesh(geo, mat); g.add(m); return m; };
    const v = { g };
    v.glowM = new THREE.MeshPhongMaterial({ color: 0x163a1c, emissive: 0x2aff6a, emissiveIntensity: 1, shininess: 80 });
    v.auraM = new THREE.MeshBasicMaterial({ color: 0x3dff7a, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    v.aura = [mk(G.cyl, v.auraM), mk(G.cyl, v.auraM)];
    if (p === 'head') {
      v.skull = makeSkull(W); g.add(v.skull); v.neck = [0, 1, 2, 3].map(() => mk(G.cyl, W.boneM));
      v.all = [v.skull, ...v.neck, ...v.aura];
    } else { v.arm = makeArmRig(W, v.glowM); g.add(v.arm.g); v.all = [...v.arm.all, ...v.aura]; }
    g.traverse(o => o.layers.set(layer)); root.add(g); rgVis[p] = v; return v;
  }
  // szegmens (világ koordinátában, a csoport a root inverzével = világ): alap a, irány b-a, hossz len, sugár r
  function segTo(m, a, b, len, r) {
    _rd.subVectors(b, a); const L = _rd.length(); if (L < 1e-5 || len < 1e-4 || r < 1e-5) { m.visible = false; return; }
    m.visible = true; m.position.copy(a); m.quaternion.setFromUnitVectors(_rY, _rd.divideScalar(L)); m.scale.set(r, Math.min(len, L), r);
  }
  const _upW = new THREE.Vector3();
  function applyRegrow() {
    const now = performance.now();
    for (const p of ['armL', 'armR', 'head']) {
      const st = regrowA[p], v = rgVis[p];
      const rs = () => { const sp = stumps[p]; if (sp.userData.s0 != null) sp.scale.setScalar(sp.userData.s0); };
      const showHat = () => { if (p === 'head' && headHid) { for (const o of headHid) o.visible = true; headHid = null; } };
      if (st == null || (missing & PART_BIT[p])) { if (st != null) { delete regrowA[p]; rs(); showHat(); } if (v) v.g.visible = false; continue; }
      const t = (now - st) / REGROW_MS;
      if (t >= 1) { delete regrowA[p]; if (v) v.g.visible = false; stumps[p].visible = false; rs(); showHat(); continue; }
      // (v73) a hús és a bőr a testrész igazi formáján kúszik végig
      setGrow(p === 'head' ? 1 : p === 'armL' ? 2 : 3, ramp(t, 0.46, 0.76), ramp(t, 0.72, 0.99));
      if (p === 'head' && !firstPerson) { if (!headHid && t < 0.9) { headHid = []; const own = new Set([mesh]); head.traverse(o => { if (o.isMesh && o.visible && !own.has(o)) headHid.push(o); }); } if (headHid) { for (const o of headHid) o.visible = false; if (t > 0.9) showHat(); } }
      const V = rgGroup(p); V.g.visible = true;
      root.updateMatrixWorld(true); V.g.matrix.copy(root.matrixWorld).invert(); V.g.matrixWorldNeedsUpdate = true;
      // a csont rángatva, szakaszosan nő (reccsenések), a hús lüktet, az erek zölden villognak
      const jerk = x => { x = Math.min(1, Math.max(0, x)); const st = Math.floor(x * 6) / 6, fr = x * 6 - Math.floor(x * 6); return st + Math.min(1, fr * 2.2) / 6; };
      const fb = easeO(jerk(t / 0.4)), fm = easeO((t - 0.3) / 0.28), fh = easeO((t - 0.3) / 0.15);
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.025), twitch = 1 + 0.12 * Math.sin(now * 0.05) * Math.sin(now * 0.013);
      V.glowM.emissiveIntensity = 0.4 + 1.6 * pulse * (1 - Math.max(0, t - 0.7) * 3); V.auraM.opacity = 0.13 * Math.sin(Math.min(1, t / 0.9) * Math.PI) * (0.7 + 0.3 * pulse);
      const stp = stumps[p]; if (stp.userData.s0 == null) stp.userData.s0 = stp.scale.x;
      stp.visible = t < 0.9; stp.scale.setScalar(stp.userData.s0 * (1 - 0.7 * fm));
      _upW.set(0, 0, -1).applyQuaternion(root.quaternion);
      if (p === 'head') {
        for (const m of V.all) m.visible = false;
        if (firstPerson) { head.scale.setScalar(0.001); head.updateMatrixWorld(true); continue; }
        head.getWorldPosition(_ra); anchor.getWorldPosition(_rc); const hl = Math.max(0.1, _ra.distanceTo(_rc));
        _rb.subVectors(_rc, _ra).normalize();
        if (t < 0.78) {
          // nyakcsigolyák egymás után, aztán a koponya kinő (az állkapocs vacog)
          V.neck.forEach((m, i) => { const k = Math.min(1, Math.max(0, fb * 4 - i)); const n0 = _ra.clone().addScaledVector(_rb, hl * 0.12 * i); segTo(m, n0, n0.clone().addScaledVector(_rb, 1), hl * 0.08 * k, hl * 0.1 * k); });
          const sk = Math.max(0, (fb - 0.3) / 0.7);
          V.skull.visible = sk > 0.02; V.skull.position.copy(_ra).addScaledVector(_rb, hl * (0.4 + 0.45 * sk)); V.skull.quaternion.copy(root.quaternion); V.skull.scale.setScalar(Math.max(1e-4, hl * 0.5 * sk));
          const ft = ramp(t, 0.44, 0.62), HB = template.grow.hd; if (ft > 0) { V.skull.position.lerp(_rc.copy(HB.c).applyQuaternion(root.quaternion).add(_ra), ft); V.skull.scale.lerp(_rc.setScalar(Math.min(HB.h.x, HB.h.y, HB.h.z) * 0.8), ft); }      // a koponya belesimul a fej valódi méretébe, mielőtt ráfut a hús
          V.skull.userData.jaw.rotation.x = 0.15 + 0.15 * Math.sin(now * 0.03);
        }
        continue;
      }
      const arm = p === 'armL' ? left : right;
      arm.up.getWorldPosition(_ra); arm.lo.getWorldPosition(_rb); arm.wr.getWorldPosition(_rc);
      const tot = _ra.distanceTo(_rb) + _rb.distanceTo(_rc), mr = tot * 0.06;
      poseArmRig(V.arm, _ra.clone(), _rb.clone(), _rc.clone(), fb, fm, fh, twitch, _upW);
      const L = tot * fb, l1 = _ra.distanceTo(_rb);
      segTo(V.aura[0], _ra, _rb, Math.min(L, l1), mr * 1.25 * (0.9 + 0.2 * pulse)); segTo(V.aura[1], _rb, _rc, Math.max(0, L - l1), mr * 1.1 * (0.9 + 0.2 * pulse));
      if (t > 0.78) for (const m of V.all) m.visible = false;
    }
  }
  // ---- TELJES TEST visszanövés (szétrobbanás után): részletes csontváz marad (a pózt követi), rá nő a hús, végül a bőr ----
  let fullRG = null;
  function buildSkel() {
    const W = woundRes(), G = boneGeos(), g = new THREE.Group(); g.matrixAutoUpdate = false;
    const mk = (geo, m) => { const o = new THREE.Mesh(geo, m); g.add(o); return o; };
    const glowM = new THREE.MeshPhongMaterial({ color: 0x163a1c, emissive: 0x2aff6a, emissiveIntensity: 1 });
    const S = { g, glowM };
    S.skull = makeSkull(W); g.add(S.skull);
    S.ribs = makeRibcage(W); g.add(S.ribs);
    S.pelvis = makePelvis(W); g.add(S.pelvis);
    S.vert = []; for (let i = 0; i < 14; i++) { const v = new THREE.Group(); const b = new THREE.Mesh(G.cyl, W.boneM); b.scale.set(0.07, 0.055, 0.06); b.position.y = -0.027; v.add(b); const sp = new THREE.Mesh(G.box, W.boneM); sp.scale.set(0.025, 0.04, 0.1); sp.position.set(0, -0.01, 0.08); sp.rotation.x = -0.4; v.add(sp); for (const s of [-1, 1]) { const tp = new THREE.Mesh(G.box, W.boneM); tp.scale.set(0.08, 0.02, 0.025); tp.position.set(s * 0.06, 0, 0.03); v.add(tp); } const disc = new THREE.Mesh(G.cyl, W.tendonM); disc.scale.set(0.06, 0.012, 0.05); disc.position.y = 0.028; v.add(disc); g.add(v); S.vert.push(v); }
    S.clav = [mk(G.long, W.boneM), mk(G.long, W.boneM)];
    S.arms = [makeArmRig(W, glowM), makeArmRig(W, glowM)]; for (const A of S.arms) g.add(A.g);
    // hús a törzsre: mellizom, hasizom, hát, nyak + zöld erek
    // (v64) részletes hús: egyenként, sorrendben ránövő izmok rostos textúrával, inakkal, izzó növekedési csúccsal + arc izmok + hártya
    const mc = document.createElement('canvas'); mc.width = 128; mc.height = 64; const cg = mc.getContext('2d');
    cg.fillStyle = '#6a0c0c'; cg.fillRect(0, 0, 128, 64);
    for (let i = 0; i < 128; i++) { const l = 60 + Math.random() * 100; cg.fillStyle = `rgb(${l + 70 | 0},${l * 0.2 | 0},${l * 0.22 | 0})`; cg.fillRect(i, 0, 1, 64); if (Math.random() < 0.12) { cg.fillStyle = 'rgba(255,210,210,0.35)'; cg.fillRect(i, 0, 1, 64); } if (Math.random() < 0.05) { cg.fillStyle = 'rgba(240,220,150,0.5)'; cg.fillRect(i, 0, 2, 64); } }
    for (let j = 0; j < 64; j += 4) { cg.fillStyle = 'rgba(0,0,0,0.08)'; cg.fillRect(0, j, 128, 1); }
    const mtx = new THREE.CanvasTexture(mc); mtx.wrapS = mtx.wrapT = THREE.RepeatWrapping; mtx.repeat.set(3, 1); mtx.colorSpace = THREE.SRGBColorSpace;
    S.musM = new THREE.MeshPhongMaterial({ map: mtx, color: 0xffffff, specular: 0xffb0b0, shininess: 130 });

    const eyeM = new THREE.MeshPhongMaterial({ color: 0xf4efe6, specular: 0xffffff, shininess: 160 });
    const irisM = new THREE.MeshPhongMaterial({ color: 0x1a3a12, emissive: 0x2aff6a, emissiveIntensity: 0.6 });
    const MU = [];
    for (const s of [-1, 1]) {
      MU.push({ sd: s, a: [s * 0.06, 0.02, -0.3], b: [s * 0.05, 0.93, -0.24], r: 0.06, d: 0 });                               // gerincfeszítő
      MU.push({ sd: s, k: 'b', a: [s * 0.13, 0.08, -0.18], s: [0.09, 0.08, 0.07], d: 0.12 });                                     // far izom
      for (let j = 0; j < 3; j++) MU.push({ sd: s, k: 'b', a: [s * 0.085, 0.2 + j * 0.13, 0.31], s: [0.075, 0.055, 0.045], d: 0.08 + j * 0.05 });   // hasizom kockák
      for (let j = 0; j < 4; j++) MU.push({ sd: s, a: [s * 0.37, 0.47 + j * 0.06, 0.06], b: [s * 0.27, 0.51 + j * 0.06, 0.26], r: 0.03, d: 0.16 + j * 0.03 });   // fűrészizom ujjak
      for (let j = 0; j < 3; j++) MU.push({ sd: s, a: [s * 0.34, 0.12 + j * 0.05, 0.04], b: [s * 0.15, 0.38 + j * 0.07, 0.3], r: 0.035, d: 0.24 + j * 0.03 });  // ferde hasizom
      for (let j = 0; j < 5; j++) MU.push({ sd: s, a: [s * 0.03, 0.6 + j * 0.06, 0.34], b: 'sh', bo: [0, -0.05 + j * 0.015, 0.12], r: 0.045, d: 0.32 + j * 0.03 });   // mellizom legyező
      MU.push({ sd: s, a: [s * 0.1, 0.18, -0.27], b: 'sh', bo: [0, -0.08, -0.1], r: 0.08, d: 0.38 });                            // széles hátizom
      MU.push({ sd: s, a: [s * 0.02, 0.6, -0.3], b: 'sh', bo: [0, 0.02, -0.06], r: 0.05, d: 0.44 });                             // csuklyásizom alsó
      MU.push({ sd: s, a: [s * 0.03, 1.0, -0.18], b: 'sh', bo: [0, 0.03, 0], r: 0.05, d: 0.48 });                                // csuklyásizom felső
      MU.push({ sd: s, k: 'b', a: 'sh', ao: [0, 0, 0], s: [0.11, 0.11, 0.12], d: 0.52 });                                          // deltaizom
      MU.push({ sd: s, a: [s * 0.04, 0.84, 0.27], b: [s * 0.08, 1.08, 0.02], r: 0.035, d: 0.56 });                               // fejbiccentő
    }
    MU.push({ sd: 1, a: [0, 0.12, 0.345], b: [0, 0.62, 0.345], r: 0.012, d: 0.1, m: 'ten' });                                       // fehér vonal (ín)
    S.mu = MU.map(u => { u.mesh = mk(u.k === 'b' ? G.sph : G.spindle, u.m === 'ten' ? W.tendonM : S.musM); if (u.k !== 'b') { u.tip = mk(G.sphLo, glowM); if (u.m !== 'ten') u.cap = mk(G.sph, W.tendonM); } return u; });
    // arc: szemgolyók, halánték, rágó, arc izmok, homlok, orr porc, ajkak, fejbőr alatti hús (a koponya csoportjában)
    const FU = [];
    const fadd = (geo, m, u) => { u.mesh = new THREE.Mesh(geo, m); S.skull.add(u.mesh); if (u.k !== 'b') { u.tip = new THREE.Mesh(G.sphLo, glowM); S.skull.add(u.tip); } FU.push(u); };
    for (const s of [-1, 1]) {
      fadd(G.sph, eyeM, { k: 'b', a: [s * 0.26, -0.05, -0.7], s: [0.15, 0.15, 0.15], d: 0.15 });
      fadd(G.sph, irisM, { k: 'b', a: [s * 0.26, -0.05, -0.84], s: [0.065, 0.065, 0.03], d: 0.25 });
      for (let j = 0; j < 4; j++) fadd(G.spindle, S.musM, { a: [s * 0.6, -0.16, -0.16 + j * 0.05], b: [s * (0.66 - j * 0.02), 0.42 - j * 0.03, -0.3 + j * 0.22], r: 0.085, d: 0.3 + j * 0.04 });      // halántékizom: legyező alakú szálak
      fadd(G.spindle, S.musM, { a: [s * 0.48, -0.28, -0.42], b: [s * 0.42, -0.8, -0.1], r: 0.11, d: 0.38 });
      fadd(G.spindle, S.musM, { a: [s * 0.46, -0.28, -0.52], b: [s * 0.18, -0.56, -0.72], r: 0.05, d: 0.48 });
    }
    for (const s of [-1, 1]) for (let j = 0; j < 3; j++) fadd(G.spindle, S.musM, { a: [s * (0.08 + j * 0.13), 0.16 + j * 0.01, -0.8 + j * 0.05], b: [s * (0.1 + j * 0.15), 0.62 - j * 0.04, -0.6 + j * 0.06], r: 0.06, d: 0.5 + j * 0.04 });      // homlokizom szálai
    fadd(G.sph, W.tendonM, { k: 'b', a: [0, -0.3, -0.9], s: [0.07, 0.13, 0.09], d: 0.6 });
    for (const u of FU) u.mesh.layers.set(layer), u.tip && u.tip.layers.set(layer);
    S.fu = FU;

    S.tv = [0, 1, 2, 3, 4, 5].map(() => mk(G.cyl, glowM));
    g.traverse(o => o.layers.set(layer)); root.add(g);
    return S;
  }
  function fullRegrow(dur = 5200) {
    if (!fullRG) fullRG = { S: null };
    growRes(); if (!fullRG.S) fullRG.S = buildSkel();
    fullRG.t0 = performance.now(); fullRG.dur = dur * 1.25; for (const k in regrowA) delete regrowA[k];
    clearMarks(); setMissing(0);
    mesh.visible = false;
    // minden kiegészítő (kalap, arc, stb.) eltűnik, amíg csak a csontváz van
    if (fullRG.hid) for (const o of fullRG.hid) o.visible = true;
    const skip = new Set([growR.fl]); if (fullRG.S) skip.add(fullRG.S.g); for (const k in rgVis) skip.add(rgVis[k].g);
    fullRG.hid = []; root.traverse(o => { if (o === root || o === mesh || !o.visible) return; for (let p = o; p; p = p.parent) if (skip.has(p)) return; if (o.isMesh || o.isGroup) { fullRG.hid.push(o); } });
    fullRG.hid = fullRG.hid.filter(o => o.isMesh); for (const o of fullRG.hid) o.visible = false;
  }
  const _sk1 = new THREE.Vector3(), _sk2 = new THREE.Vector3(), _skQ = new THREE.Quaternion(), _skA = new THREE.Vector3(), _skB = new THREE.Vector3();
  function applyFullRegrow() {
    if (!fullRG || fullRG.t0 == null) return;
    const t = (performance.now() - fullRG.t0) / fullRG.dur;
    const S = fullRG.S;
    if (fullRG.hid && t < 0.92) for (const o of fullRG.hid) o.visible = false; else if (fullRG.hid) { for (const o of fullRG.hid) o.visible = true; fullRG.hid = null; }
    if (t >= 1) { fullRG.t0 = null; S.g.visible = false; mesh.visible = true; return; }
    // (v73) csontváz -> izomszálak -> hús a test igazi formáján -> bőr; a törzs kezdi, a karok és a fej követik
    [0, 0.06, 0.03, 0.03].forEach((o, i) => setGrow(i, ramp(t, 0.42 + o, 0.68 + o), ramp(t, 0.68 + o, 0.93 + o)));
    mesh.visible = t >= 0.68; S.g.visible = t < 0.76; if (!S.g.visible) return;
    root.updateMatrixWorld(true); S.g.matrix.copy(root.matrixWorld).invert(); S.g.matrixWorldNeedsUpdate = true;
    const now = performance.now(), pulse = 0.5 + 0.5 * Math.sin(now * 0.02);
    const fm = ramp(t, 0.18, 0.54), twitch = 1 + 0.15 * Math.sin(now * 0.045) * fm;
    S.glowM.emissiveIntensity = (0.4 + 1.6 * pulse) * Math.min(1, t * 3);
    const q = root.quaternion, fw = _skA.set(0, 0, -1).applyQuaternion(q), up = _skB.set(0, 1, 0).applyQuaternion(q);
    const P = { pel: bottomPos(new THREE.Vector3()).setY(bottomPos(_sk1).y + 0.06), chest: rig.chest.getWorldPosition(new THREE.Vector3()), neck: head.getWorldPosition(new THREE.Vector3()),
      shL: left.up.getWorldPosition(new THREE.Vector3()), elL: left.lo.getWorldPosition(new THREE.Vector3()), haL: left.wr.getWorldPosition(new THREE.Vector3()),
      shR: right.up.getWorldPosition(new THREE.Vector3()), elR: right.lo.getWorldPosition(new THREE.Vector3()), haR: right.wr.getWorldPosition(new THREE.Vector3()) };
    const fit0 = ramp(t, 0.36, 0.6); if (fit0 > 0) { const B = template.grow.tor, f = fit0 * fit0 * (3 - 2 * fit0), W = (v, y) => v.lerp(_sk2.set(B.c.x, B.c.y + B.h.y * y, B.c.z).applyQuaternion(q).add(root.position), f); W(P.pel, -0.62); W(P.neck, 0.72); }
    const T = Math.max(0.15, P.pel.distanceTo(P.neck)), bR = (bodySpheres()[1] || { r: 0.2 }).r, fit = ramp(t, 0.36, 0.6) ** 2 * (3 - 2 * ramp(t, 0.36, 0.6)), TB = template.grow.tor, sR = bR * 2.1 * (1 - fit) + Math.min(TB.h.x * 0.62 / 0.36, TB.h.z * 0.8 / 0.34) * fit;      // (v73) ahogy ránő a hús, a csontváz összehúzódik a test valódi méretére (különben kilógna belőle)
    // gerinc: csigolyák a medencétől a nyakig (enyhe S görbe hátrafelé)
    S.vert.forEach((v, i) => {
      const k = i / (S.vert.length - 1); v.position.lerpVectors(P.pel, P.neck, k).addScaledVector(fw, -Math.sin(k * Math.PI) * 0.05 * T);
      v.quaternion.copy(q); v.scale.setScalar(sR * (1.05 - k * 0.4));
    });
    // bordakosár, medence (a törzs méretéhez igazítva)
    S.ribs.position.lerpVectors(P.pel, P.neck, 0.9).addScaledVector(fw, 0.01); S.ribs.quaternion.copy(q); S.ribs.scale.set(sR, Math.max(T * 1.1, sR * 0.8), sR);
    S.pelvis.position.copy(P.pel); S.pelvis.quaternion.copy(q); S.pelvis.scale.setScalar(sR * 0.95 * (1 - 0.55 * fit)); if (fit >= 1) S.pelvis.visible = false; S.pelvis.position.y += 0.05 * fit;
    // kulcscsontok + karok
    const nb = new THREE.Vector3().lerpVectors(P.pel, P.neck, 0.88).addScaledVector(fw, 0.08 * T);
    segTo(S.clav[0], nb, P.shL, nb.distanceTo(P.shL), sR * 0.03); segTo(S.clav[1], nb, P.shR, nb.distanceTo(P.shR), sR * 0.03);
    poseArmRig(S.arms[0], P.shL, P.elL, P.haL, 1, fm, 1, twitch, fw); poseArmRig(S.arms[1], P.shR, P.elR, P.haR, 1, fm, 1, 2 - twitch, fw);
    // hús: mell (2), has, hát, nyak, váll izmok
    const mid = new THREE.Vector3().lerpVectors(P.pel, P.neck, 0.62);
    const rt = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const place = (m, base, ox, oy, oz, sx, sy, sz) => { m.visible = fm > 0.01; m.position.copy(base).addScaledVector(rt, ox * sR).addScaledVector(up, oy * T).addScaledVector(fw, oz * sR); m.quaternion.copy(q); m.scale.set(sx * sR * fm, sy * T * fm, sz * sR * fm); };
    // izmok egyenként nőnek: csont felől kúsznak az inas végpont felé, közben duzzadnak és rángatóznak, a csúcsukon zöld fény
    const shP = (sd) => sd < 0 ? P.shL : P.shR;
    const LP = (c, o, sd) => c === 'sh' ? shP(sd).clone().addScaledVector(up, o[1] * sR).addScaledVector(fw, o[2] * sR)
      : new THREE.Vector3().lerpVectors(P.pel, P.neck, c[1]).addScaledVector(rt, c[0] * sR).addScaledVector(fw, c[2] * sR);
    const grow = (u, A, B, sc, ql) => {
      const gv = Math.min(1, Math.max(0, (fm - u.d * 0.55) / 0.4)), e = 1 - Math.pow(1 - gv, 3), sw = 1 + 0.3 * Math.sin(gv * Math.PI);
      const tw = 1 + 0.12 * Math.sin(now * 0.05 + u.d * 40) * (1 - e * 0.6);
      if (gv <= 0) { u.mesh.visible = false; if (u.tip) u.tip.visible = false; if (u.cap) u.cap.visible = false; return; }
      if (u.k === 'b') { u.mesh.visible = true; u.mesh.position.copy(A); if (ql) u.mesh.quaternion.copy(ql); u.mesh.scale.set(u.s[0] * sc * e * sw * tw, u.s[1] * sc * e * sw * tw, u.s[2] * sc * e * sw); return; }
      const L = A.distanceTo(B); segTo(u.mesh, A, B, L * e, u.r * sc * (0.35 + 0.65 * e) * sw * tw);
      if (u.tip) { u.tip.visible = gv < 1; u.tip.position.lerpVectors(A, B, e); u.tip.scale.setScalar(u.r * sc * (0.55 + 0.3 * pulse)); }
      if (u.cap) { u.cap.visible = gv > 0.85; u.cap.position.copy(B); u.cap.scale.setScalar(u.r * sc * 0.55 * Math.min(1, (gv - 0.85) / 0.15)); }
    };
    for (const u of S.mu) grow(u, LP(u.a, u.ao, u.sd), u.b ? LP(u.b, u.bo, u.sd) : null, sR, q);
    const _fa = new THREE.Vector3(), _fb = new THREE.Vector3();
    for (const u of S.fu) grow(u, _fa.set(...u.a), u.b ? _fb.set(...u.b) : null, 1, null);

    S.tv.forEach((m, i) => { const s = i % 2 ? 1 : -1, a = P.pel.clone().addScaledVector(rt, s * (0.05 + 0.04 * (i >> 1)) * T).addScaledVector(fw, 0.1 * T), b = (i < 4 ? (s < 0 ? P.shL : P.shR) : P.neck); segTo(m, a, b, a.distanceTo(b) * Math.min(1, t * 2.2), T * 0.008); m.visible = m.visible && fm < 0.95; });
    // koponya (az állkapocs vacog)
    head.getWorldPosition(_sk1); anchor.getWorldPosition(_sk2);
    const hl = Math.max(0.1, _sk1.distanceTo(_sk2));
    S.skull.visible = !firstPerson; const HB = template.grow.hd; S.skull.position.copy(_sk2).lerp(_sk1.add(_skB.copy(HB.c).applyQuaternion(q)), fit); S.skull.quaternion.copy(q); S.skull.scale.setScalar(hl * 0.48 * (1 - fit) + Math.min(HB.h.x, HB.h.y, HB.h.z) * 0.8 * fit);
    S.skull.userData.jaw.rotation.x = 0.12 + 0.12 * Math.max(0, Math.sin(now * 0.025));
  }
  // ---- (v67) ÉLŐHALOTT: a test egy része hiányzik, ott a csontváz látszik (a titkos labor botjai) ----
  //  v: 0/1 = félig csontváz (bal / jobb oldal), 2 = csont karok + nyitott bordák, 3 = koponya fej + egy csont kar, 4/5 = zombi (lyukak, csont alkar, kilátszó arc / has); -1 = ép
  //  A csontok a csontváz csontjaira rögzített, közös (modellenként egyszer elkészített) hálók: nincs képkockánkénti számolás.
  function undData() {
    if (template.und) return template.und;
    const p0 = root.position.clone(), q0 = root.quaternion.clone(), W = woundRes(), G = boneGeos();
    root.position.set(0, 0, 0); root.quaternion.identity(); resetPose();
    const w = o => o.getWorldPosition(new THREE.Vector3()), fw = new THREE.Vector3(0, 0, -1);
    const P = { pel: bottomPos(new THREE.Vector3()), neck: w(head), shL: w(left.up), elL: w(left.lo), haL: w(left.wr), shR: w(right.up), elR: w(right.lo), haR: w(right.wr) }; P.pel.y += 0.06;
    const T = Math.max(0.15, P.pel.distanceTo(P.neck)), sR = (bodySpheres()[1] || { r: 0.2 }).r * 2.0;
    const bonesOf = (objs, bone) => {
      const gs = [];
      for (const o of objs) { o.updateMatrixWorld(true); o.traverse(m => {
        if (!m.isMesh || !m.visible) return;
        const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
        g.morphAttributes = {}; g.applyMatrix4(m.matrixWorld); const c = m.material.color, p = g.attributes.position, col = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = 0.5 + 0.55 * fbm(x * 26, y * 26, z * 26), b = Math.max(0, Math.min(0.85, (vnoise(x * 15 + 3, y * 15, z * 15) - 0.6) * 4)); col[i * 3] = c.r * d * (1 - b) + 0.2 * b; col[i * 3 + 1] = c.g * d * 0.95 * (1 - b) + 0.012 * b; col[i * 3 + 2] = c.b * d * 0.85 * (1 - b) + 0.012 * b; }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3)); gs.push(g);
      }); }
      const M = mergeGeometries(gs, false); M.applyMatrix4(bone.matrixWorld.clone().invert()); M.computeBoundingSphere(); return M;
    };
    const tor = new THREE.Group();
    for (let i = 0; i < 14; i++) {
      const k = i / 13, v = new THREE.Group(), add = (geo, m, p, s, r) => { const o = new THREE.Mesh(geo, m); o.position.set(...p); o.scale.set(...s); if (r) o.rotation.set(...r); v.add(o); };
      add(G.cyl, W.boneM, [0, -0.027, 0], [0.07, 0.055, 0.06]); add(G.box, W.boneM, [0, -0.01, 0.08], [0.025, 0.04, 0.1], [-0.4, 0, 0]); for (const s of [-1, 1]) add(G.box, W.boneM, [s * 0.06, 0, 0.03], [0.08, 0.02, 0.025]); add(G.cyl, W.tendonM, [0, 0.028, 0], [0.06, 0.012, 0.05]);
      v.position.lerpVectors(P.pel, P.neck, k).addScaledVector(fw, -Math.sin(k * Math.PI) * 0.05 * T); v.scale.setScalar(sR * (1.05 - k * 0.4)); tor.add(v);
    }
    const ribs = makeRibcage(W); ribs.position.lerpVectors(P.pel, P.neck, 0.9); ribs.scale.set(sR * 0.94, Math.max(T * 1.1, sR * 0.8), sR * 0.94); tor.add(ribs);
    const pel = makePelvis(W); pel.position.copy(P.pel); pel.scale.setScalar(sR * 0.92); tor.add(pel);
    { const nb = new THREE.Vector3().lerpVectors(P.pel, P.neck, 0.88).addScaledVector(fw, 0.08 * T); for (const s of [P.shL, P.shR]) { const c = new THREE.Mesh(G.long, W.boneM); segTo(c, nb, s, nb.distanceTo(s), sR * 0.03); tor.add(c); } }
    const sk = makeSkull(W), a0 = w(anchor), hl = Math.max(0.1, P.neck.distanceTo(a0)); sk.position.copy(a0); sk.scale.setScalar(hl * 0.47); sk.userData.jaw.rotation.x = 0.28;
    { const hA = root.getObjectByName('hatAnchor'); if (hA) { const hp = w(hA); sk.updateMatrixWorld(true); const bx = new THREE.Box3().setFromObject(sk), c = bx.getCenter(new THREE.Vector3()); sk.position.x += hp.x - c.x; sk.position.z += hp.z - 0.012 - c.z; sk.position.y += hp.y + 0.004 - bx.max.y; } }      // a koponya pontosan a fej helyén (a kalap alatt)
    const parts = [{ n: 'torso', kind: 'upper', bone: 'root', g: bonesOf([tor], root) }, { n: 'skull', kind: 'head', bone: 'head', g: bonesOf([sk], head) }];
    for (const [arm, n, a, b, c] of [[left, 'armL', P.shL, P.elL, P.haL], [right, 'armR', P.shR, P.elR, P.haR]]) {
      const A = makeArmRig(W, W.boneM); poseArmRig(A, a, b, c, 1, 0, 1, 1, fw);
      parts.push({ n, kind: n, bone: n + 'u', g: bonesOf([A.hum], arm.up) }, { n, kind: n, bone: n + 'l', g: bonesOf([A.rad, A.uln], arm.lo) }, { n, kind: n, bone: n + 'w', g: bonesOf([A.palm, ...A.fing.flat(), A.thumb], arm.wr) });
    }
    // a háló csúcsai nyugalmi pózban + melyik testrészhez tartoznak
    const pos = src.attributes.position, n = pos.count, wp = new Float32Array(n * 3), grp = new Uint8Array(n), sb = mesh.skeleton.bones, gb = new Uint8Array(sb.length), v = new THREE.Vector3();
    head.traverse(b => { if (b.isBone) gb[sb.indexOf(b)] = 1; }); left.up.traverse(b => { if (b.isBone) gb[sb.indexOf(b)] = 2; }); right.up.traverse(b => { if (b.isBone) gb[sb.indexOf(b)] = 3; });
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i); mesh.applyBoneTransform(i, v); v.applyMatrix4(mesh.matrixWorld); wp[i * 3] = v.x; wp[i * 3 + 1] = v.y; wp[i * 3 + 2] = v.z;
      const acc = [0, 0, 0, 0]; for (let j = 0; j < 4; j++) acc[gb[src.attributes.skinIndex.getComponent(i, j)]] += src.attributes.skinWeight.getComponent(i, j);
      let g = 0; for (let q = 1; q < 4; q++) if (acc[q] > acc[g]) g = q; grp[i] = g;
    }
    // (v75) kis sebek: 6 = itt-ott kicsüngő hús cafatok (csont nem látszik), 7 = csak egy-két kis helyen látszik ki a csont
    const V3 = (x, y, z) => new THREE.Vector3(x, y, z), hd0 = P.neck.clone().add(V3(0, 0.1, 0));
    const surf = (g, c, dir) => { const t = c.clone().addScaledVector(dir.normalize(), 0.6); let bi = -1, bd = 1e9; for (let i = 0; i < n; i++) if (grp[i] === g) { const d = (wp[i * 3] - t.x) ** 2 + (wp[i * 3 + 1] - t.y) ** 2 + (wp[i * 3 + 2] - t.z) ** 2; if (d < bd) { bd = d; bi = i; } } return bi < 0 ? c.clone() : V3(wp[bi * 3], wp[bi * 3 + 1], wp[bi * 3 + 2]); };
    const SPOTS = {
      6: [[0, P.pel.clone().lerp(P.neck, 0.72), V3(0.45, 0.1, -1), 0.05, 'root'], [0, P.pel.clone().lerp(P.neck, 0.3), V3(-0.9, 0, -0.45), 0.045, 'root'], [3, P.elR.clone().lerp(P.haR, 0.45), V3(0.2, 0.3, -1), 0.034, 'armRl'], [1, hd0, V3(-0.8, -0.2, -0.6), 0.03, 'head'], [0, P.pel.clone().lerp(P.neck, 0.5), V3(0.3, 0, 1), 0.045, 'root']],
      7: [[2, P.elL.clone().lerp(P.haL, 0.5), V3(-0.2, 0.3, -1), 0.045], [1, hd0, V3(0.85, 0, -0.5), 0.038], [0, P.pel.clone().lerp(P.neck, 0.58), V3(1, 0, -0.35), 0.055]],
    };
    for (const k in SPOTS) for (const s of SPOTS[k]) { s.c0 = s[1]; s[1] = surf(s[0], s[1], s[2].clone()); }
    // a cafatok: kicsüngő izomszál + lebernyeg a seb szélén (a csontra rögzítve, mint a csontok)
    const scrapM = new THREE.MeshPhongMaterial({ color: 0x8a1012 }), scrapD = new THREE.MeshPhongMaterial({ color: 0x4a0608 });
    SPOTS[6].forEach((s, i) => {
      const [g, c, , r, bn] = s, nrm = c.clone().sub(g === 0 ? V3(s.c0.x * 0.2, c.y, s.c0.z * 0.2) : s.c0).normalize(), grpO = new THREE.Group();
      for (let k = 0; k < (i < 2 ? 3 : 2); k++) { const dir = nrm.clone().multiplyScalar(0.55).add(V3((k - 1) * 0.25, -1, 0.1)).normalize(), m = new THREE.Mesh(G.spindle, k ? scrapD : scrapM), len = r * (1.3 + k * 0.5); m.quaternion.setFromUnitVectors(V3(0, 1, 0), dir.clone().negate()); m.scale.set(r * 0.3, len, r * 0.24); m.position.copy(c).addScaledVector(nrm, -0.004).addScaledVector(V3((k - 1) * r * 0.5, 0, 0), 1).addScaledVector(dir, len); grpO.add(m); }
      const f = new THREE.Mesh(W.flap, scrapD); f.scale.setScalar(r * 0.45); f.position.copy(c).addScaledVector(nrm, 0.004); f.lookAt(c.clone().add(nrm)); grpO.add(f);
      parts.push({ n: 'scrap' + i, kind: g === 1 ? 'head' : g === 3 ? 'armR' : 'upper', bone: bn, g: bonesOf([grpO], undBone(bn)), only: 6, scrap: true });
    });
    // (v75) 7: csak a seb aljában látszik egy kis csont: alkar csont darab, koponya folt, 2-3 borda
    SPOTS[7].forEach((s, i) => {
      const [g, c, , r] = s, nrm = c.clone().sub(g === 0 ? V3(s.c0.x * 0.2, c.y, s.c0.z * 0.2) : s.c0).normalize(), grpO = new THREE.Group(), base = c.clone().addScaledVector(nrm, -r * 0.35), bm = W.boneM;
      const seg = (a, b, rad) => { const m = new THREE.Mesh(G.cyl, bm), d = b.clone().sub(a); m.position.copy(a); m.quaternion.setFromUnitVectors(V3(0, 1, 0), d.clone().normalize()); m.scale.set(rad, d.length(), rad); grpO.add(m); };
      if (g === 2) { const ax = P.haL.clone().sub(P.elL).normalize(); seg(base.clone().addScaledVector(ax, -r * 1.1), base.clone().addScaledVector(ax, r * 1.1), r * 0.38); }
      else if (g === 1) { const m = new THREE.Mesh(G.sph, bm); m.position.copy(base).addScaledVector(nrm, r * 0.1); m.scale.setScalar(r * 0.9); grpO.add(m); }
      else { const sd = V3(0, 1, 0).cross(nrm).normalize(); for (let k = -1; k <= 1; k++) { const o = base.clone().add(V3(0, k * r * 0.55, 0)); seg(o.clone().addScaledVector(sd, -r * 0.9), o.clone().addScaledVector(sd, r * 0.9), r * 0.16); } }
      const bn = g === 2 ? 'armLl' : g === 1 ? 'head' : 'root';
      parts.push({ n: 'bit' + i, kind: g === 1 ? 'head' : g === 2 ? 'armL' : 'upper', bone: bn, g: bonesOf([grpO], undBone(bn)), only: 7 });
    });
    root.position.copy(p0); root.quaternion.copy(q0); root.updateMatrixWorld(true);
    const along = (a, b, x, y, z) => { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; return ((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / (dx * dx + dy * dy + dz * dz); };
    const eye = a0.y, mid = (P.pel.y + P.neck.y) / 2, cache = new Map();
    const variant = k => {
      if (cache.has(k)) return cache.get(k);
      const rem = new Float32Array(n), grime = new Float32Array(n), edge = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = wp[i * 3], y = wp[i * 3 + 1], z = wp[i * 3 + 2], g = grp[i], j = (fbm(x * 11 + k * 7, y * 11, z * 11) - 0.5) * 0.17, hole = (fbm(x * 8 + k * 5, y * 8 + 3, z * 8) - 0.6) * 0.6;
        let d = -1;
        const fore = (A, B) => { const t = along(A, B, x, y, z); return Math.min(t - 0.12, 0.8 - t) * 0.35 + j; }, whole = (A, B) => (along(A, B, x, y, z) - 0.1) * 0.35 + j * 0.6;
        if (k === 0 || k === 1) { const s = k ? 1 : -1; d = g === 0 || g === 1 ? x * s + j * 0.9 : g === (k ? 3 : 2) ? Math.max(0.06, whole(k ? P.shR : P.shL, k ? P.elR : P.elL)) : -1; }
        else if (k === 2) { d = g === 2 ? whole(P.shL, P.elL) : g === 3 ? whole(P.shR, P.elR) : g === 0 && z < 0.02 ? 0.17 - Math.hypot(x * 0.85, y - mid - 0.03) + j : -1; }
        else if (k === 3) { d = g === 1 ? (y - P.neck.y) * 0.8 + j + 0.02 : g === 3 ? whole(P.shR, P.elR) : g === 0 ? hole : -1; }
        else if (k === 4) { d = g === 1 ? (z < 0.02 ? Math.min(x + 0.01, eye + 0.035 - y) + j * 0.8 : hole - 0.03) : g === 0 ? hole + 0.02 : g === 2 ? fore(P.elL, P.haL) : hole; }
        else if (k >= 6) { d = -1; for (const [sg, c, , r] of SPOTS[k]) if (sg === g) d = Math.max(d, r - Math.hypot(x - c.x, y - c.y, z - c.z) + j * 0.12); }
        else { d = g === 0 && z < 0.03 ? Math.max(hole, 0.13 - Math.hypot(x * 0.8 - 0.04, y - mid + 0.12) + j) : g === 3 ? fore(P.elR, P.haR) : g === 1 ? Math.min(-x + 0.0, y - eye - 0.0) + j : hole; }
        rem[i] = d; edge[i] = Math.max(0, Math.min(0.95, 1 + d / 0.045)) * (0.6 + 0.4 * vnoise(x * 40, y * 40, z * 40)); grime[i] = fbm(x * 17, y * 17 + 9, z * 17);
      }
      const ix = src.index, tri = ix ? ix.count / 3 : n / 3, out = [], cut = [0, 0, 0, 0];
      for (let t = 0; t < tri; t++) { const a = ix ? ix.getX(t * 3) : t * 3, b = ix ? ix.getX(t * 3 + 1) : t * 3 + 1, c = ix ? ix.getX(t * 3 + 2) : t * 3 + 2; if ((rem[a] > 0) + (rem[b] > 0) + (rem[c] > 0) >= 2) cut[grp[a]]++; else out.push(a, b, c); }
      const V = { index: new THREE.BufferAttribute(n > 65535 ? new Uint32Array(out) : new Uint16Array(out), 1), edge, grime, zombie: k >= 4, show: k >= 6 ? {} : { torso: cut[0] > 5, skull: cut[1] > 5, armL: cut[2] > 5, armR: cut[3] > 5 } };
      cache.set(k, V); return V;
    };
    const boneMat = new THREE.MeshPhongMaterial({ vertexColors: true, color: 0xf2ead6, specular: 0x3a3630, shininess: 34, flatShading: true }), meatMat = new THREE.MeshPhongMaterial({ map: musTex(), color: 0xb04048, specular: 0xff9a9a, shininess: 110, side: THREE.BackSide });      // (v75) a sebben ugyanaz a rostos, nedves izom látszik, mint visszanövéskor
    const scrapMat = new THREE.MeshPhongMaterial({ vertexColors: true, color: 0xffd0d0, specular: 0xff8080, shininess: 95 });
    return (template.und = { parts, variant, boneMat, meatMat, scrapMat });
  }
  // (v75) izomrost textúra (mint a visszanövésnél)
  let _musT = null;
  function musTex() {
    if (_musT) return _musT; const mc = document.createElement('canvas'); mc.width = 128; mc.height = 64; const cg = mc.getContext('2d');
    cg.fillStyle = '#6a0c0c'; cg.fillRect(0, 0, 128, 64);
    for (let i = 0; i < 128; i++) { const l = 60 + Math.random() * 100; cg.fillStyle = `rgb(${l + 70 | 0},${l * 0.2 | 0},${l * 0.22 | 0})`; cg.fillRect(i, 0, 1, 64); if (Math.random() < 0.12) { cg.fillStyle = 'rgba(255,210,210,0.35)'; cg.fillRect(i, 0, 1, 64); } if (Math.random() < 0.05) { cg.fillStyle = 'rgba(240,220,150,0.5)'; cg.fillRect(i, 0, 2, 64); } }
    for (let j = 0; j < 64; j += 4) { cg.fillStyle = 'rgba(0,0,0,0.08)'; cg.fillRect(0, j, 128, 1); }
    _musT = new THREE.CanvasTexture(mc); _musT.wrapS = _musT.wrapT = THREE.RepeatWrapping; _musT.repeat.set(6, 3); _musT.colorSpace = THREE.SRGBColorSpace; return _musT;
  }
  const undBone = b => b === 'root' ? root : b === 'head' ? head : (b.startsWith('armL') ? left : right)[b.endsWith('u') ? 'up' : b.endsWith('l') ? 'lo' : 'wr'];
  function setUndead(v) {
    if (und) { for (const m of und.ms) if (m.parent) m.parent.remove(m); und = null; geo.setIndex(src.index || null); }
    if (!(v >= 0) || template.monster || firstPerson) { setColor(lastHex); return; }
    const D = undData(), V = D.variant(v | 0), ms = [];
    geo.setIndex(V.index);
    for (const p of D.parts) { if (p.only != null ? p.only !== (v | 0) : !V.show[p.n]) continue; const m = new THREE.Mesh(p.g, p.scrap ? D.scrapMat : D.boneMat); m.layers.set(layer); m.userData.undKind = p.kind; undBone(p.bone).add(m); ms.push(m); }
    // a hiányzó rész felől a test belseje: sötét, nyers hús
    const inner = new THREE.SkinnedMesh(geo, D.meatMat); inner.position.copy(mesh.position); inner.quaternion.copy(mesh.quaternion); inner.scale.copy(mesh.scale); inner.bind(mesh.skeleton, mesh.bindMatrix); inner.bindMode = mesh.bindMode; inner.frustumCulled = false; inner.layers.set(layer);
    if (mesh.morphTargetInfluences) inner.morphTargetInfluences = mesh.morphTargetInfluences; inner.boundingSphere = mesh.boundingSphere; inner.raycast = () => {}; mesh.parent.add(inner); ms.push(inner);
    und = { V, ms, v }; setColor(lastHex);
  }
  // ---- (v59) ráfröccsent vér (más vérzéséből / a sajátodból): csak folt, nem seb ----
  const bloodMarks = [];
  function addBloodMark(point) {
    const H = surfHit(point); if (!H || H.bd > 0.25) return;
    paint(dmgB, H.pos, 0.035 + Math.random() * 0.04, 0.55, (Math.random() * 999) | 0);
  }


  // ---- megfogás: melyik testrészt fogja a kéz (fej, bal/jobb kar, törzs) ----
  const _ga = new THREE.Vector3(), _gb = new THREE.Vector3(), _gc2 = new THREE.Vector3(), _gp = new THREE.Vector3();
  const segDist = (p, a, b) => { _gp.subVectors(b, a); const l2 = _gp.lengthSq(); const t = l2 > 1e-9 ? Math.min(1, Math.max(0, _v1.subVectors(p, a).dot(_gp) / l2)) : 0; return _v1.copy(a).addScaledVector(_gp, t).distanceTo(p); };
  function grabTest(p) {
    let d = Infinity, part = 'body';
    const s = bodySpheres();
    for (let i = 0; i < s.length; i++) {
      const dd = s[i].c.distanceTo(p) - s[i].r;
      const isHead = i === 0 && !(missing & 1);
      if (dd < d) { d = dd; part = isHead ? 'head' : 'body'; }
    }
    for (const [arm, name, bit] of [[left, 'armL', 2], [right, 'armR', 4]]) {
      if (missing & bit) continue;
      arm.up.getWorldPosition(_ga); arm.lo.getWorldPosition(_gb); arm.wr.getWorldPosition(_gc2);
      // a vállnál inkább a törzs számít: a felkar csak a közepétől
      _ga.lerp(_gb, 0.4);
      const dd = Math.min(segDist(p, _ga, _gb), segDist(p, _gb, _gc2)) - 0.075;
      if (dd < d) { d = dd; part = name; }
    }
    return { d, part };
  }

  // ---- szétszakadás: a mostani póz alapján darabok (fej, 2 kar, felső és alsó törzs) ----
  // which: a kért darabok nevei (pl. ['head']); a hiányzó részekből nem lesz darab
  const KINDS = ['lower', 'head', 'armL', 'armR', 'upper'];
  const BLOOD = new THREE.Color(0x6a0309);
  function cut(which, merge = false) {
    root.updateMatrixWorld(true);
    const sb = mesh.skeleton.bones, n = geo.attributes.position.count;
    const grpOfBone = new Int8Array(sb.length); // 0 törzs, 1 fej, 2 bal kar, 3 jobb kar
    head.traverse(b => { if (b.isBone) grpOfBone[sb.indexOf(b)] = 1; });
    left.up.traverse(b => { if (b.isBone) grpOfBone[sb.indexOf(b)] = 2; });
    right.up.traverse(b => { if (b.isBone) grpOfBone[sb.indexOf(b)] = 3; });
    const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
    const wp = new Float32Array(n * 3), grp = new Int8Array(n);
    const v = new THREE.Vector3(); let tMin = Infinity, tMax = -Infinity;
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(src.attributes.position, i);
      mesh.applyBoneTransform(i, v); v.applyMatrix4(mesh.matrixWorld);
      wp[i * 3] = v.x; wp[i * 3 + 1] = v.y; wp[i * 3 + 2] = v.z;
      const acc = [0, 0, 0, 0];
      for (let j = 0; j < 4; j++) acc[grpOfBone[si.getComponent(i, j)]] += sw.getComponent(i, j);
      let g = 0; for (let q = 1; q < 4; q++) if (acc[q] > acc[g]) g = q;
      grp[i] = g;
      if (g === 0) { tMin = Math.min(tMin, v.y); tMax = Math.max(tMax, v.y); }
    }
    const mid = (tMin + tMax) / 2;
    for (let i = 0; i < n; i++) if (grp[i] === 0 && wp[i * 3 + 1] > mid) grp[i] = 4; // 4 = felső törzs
    const idx = geo.index, tri = idx ? idx.count / 3 : n / 3;
    const lists = [[], [], [], [], []];
    for (let t = 0; t < tri; t++) {
      const a = idx ? idx.getX(t * 3) : t * 3, b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      const g = grp[a] === grp[b] || grp[a] === grp[c] ? grp[a] : grp[b];
      lists[g].push(a, b, c);
    }
    const pieces = [];
    const ca = colAttr.array;
    const tmpC = new THREE.Color(), cutP = new THREE.Vector3();
    const skip = kind => (kind === 'head' && (missing & 1)) || (kind === 'armL' && (missing & 2)) || (kind === 'armR' && (missing & 4));
    let groups = lists.map((L, g) => ({ L, kind: KINDS[g] }));
    // merge: a kért részek egy darabban (fej nélküli hulla)
    if (merge) groups = [{ L: [].concat(...groups.filter(o => which.includes(o.kind) && !skip(o.kind)).map(o => o.L)), kind: 'corpse' }];
    groups.forEach(({ L, kind }) => {
      const ub = und ? und.ms.filter(m => m.userData.undKind === kind || (kind === 'corpse' && m.userData.undKind && !(m.userData.undKind === 'head' && (missing & 1)))) : [];
      if (!merge && (!which.includes(kind) || skip(kind))) return;
      if (L.length < 9) {       // (v67) ezen a testrészen már csak csont van: a csontok repülnek
        if (!ub.length) return;
        const cen = new THREE.Vector3(), c2 = new THREE.Vector3(); for (const m of ub) { m.updateWorldMatrix(true, false); cen.add(c2.copy(m.geometry.boundingSphere.center).applyMatrix4(m.matrixWorld)); } cen.divideScalar(ub.length);
        const g = mergeGeometries(ub.map(m => m.geometry.clone().applyMatrix4(m.matrixWorld)), false); g.translate(-cen.x, -cen.y, -cen.z); g.computeBoundingSphere();
        const pm = new THREE.Mesh(g, template.und.boneMat); pm.position.copy(cen); partBone(kind).getWorldPosition(cutP);
        const cl = cutP.clone().sub(cen); pieces.push({ mesh: pm, kind, radius: Math.min(0.3, g.boundingSphere.radius), cutL: cl, cutD: cl.lengthSq() > 1e-6 ? cl.clone().normalize() : new THREE.Vector3(0, 1, 0) }); return;
      }
      const P = new Float32Array(L.length * 3), Cc = new Float32Array(L.length * 3);
      const cen = new THREE.Vector3();
      for (let k = 0; k < L.length; k++) { const i = L[k]; cen.x += wp[i * 3]; cen.y += wp[i * 3 + 1]; cen.z += wp[i * 3 + 2]; }
      cen.divideScalar(L.length);
      // a vágás helye: nyak / váll / a törzs közepe
      if (kind === 'head' || kind === 'corpse') head.getWorldPosition(cutP);
      else if (kind === 'armL') left.up.getWorldPosition(cutP);
      else if (kind === 'armR') right.up.getWorldPosition(cutP);
      else cutP.set(cen.x, mid, cen.z);
      const torso = kind === 'upper' || kind === 'lower';
      let rad = 0;
      for (let k = 0; k < L.length; k++) {
        const i = L[k];
        const x = wp[i * 3], y = wp[i * 3 + 1], z = wp[i * 3 + 2];
        P[k * 3] = x - cen.x; P[k * 3 + 1] = y - cen.y; P[k * 3 + 2] = z - cen.z;
        rad = Math.max(rad, Math.hypot(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]));
        tmpC.setRGB(ca[i * 3], ca[i * 3 + 1], ca[i * 3 + 2]);
        // a szakadás széle véres (szabálytalan, foltos)
        const dc = torso ? Math.abs(y - mid) : Math.hypot(x - cutP.x, y - cutP.y, z - cutP.z);
        const R = torso ? 0.09 : 0.11, nz = vnoise(x * 38, y * 38, z * 38);
        const t = Math.max(0, 1 - dc / (R * (0.6 + nz * 0.9)));
        if (t > 0) tmpC.lerp(BLOOD, Math.min(1, t * 1.6));
        else if (vnoise(x * 13 + 7, y * 13, z * 13) > 0.72) tmpC.lerp(BLOOD, 0.6);
        Cc[k * 3] = tmpC.r; Cc[k * 3 + 1] = tmpC.g; Cc[k * 3 + 2] = tmpC.b;
      }
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.BufferAttribute(P, 3));
      pg.setAttribute('color', new THREE.BufferAttribute(Cc, 3));
      pg.computeVertexNormals();
      const pm = new THREE.Mesh(pg, goreMaterial);
      pm.position.copy(cen);
      const cutL = cutP.clone().sub(cen);
      const cutD = torso ? new THREE.Vector3(0, kind === 'upper' ? -1 : 1, 0) : cutL.clone().normalize();
      if (cutD.lengthSq() < 1e-6) cutD.set(0, 1, 0);
      // (v59) a leszakadt darab végén is látszik a seb (hús + csont + inak)
      { const w = makeWound(!torso, (rad * 9999) | 0); w.position.copy(cutL); w.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), cutD); w.scale.setScalar(torso ? Math.min(0.13, rad * 0.45) : Math.min(0.07, Math.max(0.04, rad * 0.22))); pm.add(w); }
      for (const m of ub) { m.updateWorldMatrix(true, false); const b = new THREE.Mesh(m.geometry.clone().applyMatrix4(m.matrixWorld), template.und.boneMat); b.position.copy(cen).negate(); pm.add(b); }
      pieces.push({ mesh: pm, kind, radius: rad, cutL, cutD });
    });
    return pieces;
  }
  // whole = true: egy darabban marad (fej letépés után)
  function explode(whole = false) { return whole ? cut(KINDS, true) : cut(KINDS); }
  // egy testrész letépése: a darab + a testen marad egy véres csonk
  function detachPart(part) {
    const bit = PART_BIT[part]; if (!bit || (missing & bit)) return null;
    const p = cut([part])[0] || null;
    setMissing(missing | bit);
    return p;
  }

  // (a geometria pufferei közösek a többi karakterrel, ezért azokat nem töröljük)
  function dispose() { clearMarks(); }

  // kéz nélküli kar = fegyver: a cső vége és iránya
  const hasHand = { left: !!left.palm, right: !!right.palm };
  const gunChain = { left: left.palm ? null : chainOf(left.wr), right: right.palm ? null : chainOf(right.wr) };
  function gunTip(side, outPos, outDir) {
    const ch = gunChain[side]; if (!ch || ch.length < 2) return false;
    const a = ch[ch.length - 2].getWorldPosition(_v3), b = ch[ch.length - 1].getWorldPosition(outPos);
    outDir.subVectors(b, a).normalize();
    outPos.addScaledVector(outDir, 0.04);
    return true;
  }

  // beszéd: a száj nyitása (0..1)
  let mouth = 0;
  function setMouth(v) { mouth = Math.min(1, Math.max(0, v)); voiceLvl = mouth; }
  // egy véletlen karmolás nyom helye (onnan csöpög a vér)
  function randomMark(out) { if (!marks.length) return false; marks[Math.floor(Math.random() * marks.length)].getWorldPosition(out); return true; }

  const fingerProbes = { left: left.probeLocal, right: right.probeLocal };
  return {
    root, setColor, setUndead, get undead() { return und ? und.v : -1; }, update, fingerProbes, hatAnchor: root.getObjectByName('hatAnchor'), layer, bodySpheres, bottomPos, ragRest, ragPose, addMark, clearMarks, explode, dispose, model, monster: template.monster, drop: template.drop, hasHand, gunTip,
    jawInfo: () => ({ name: jaw && jaw.name, sign: jawSign, axis: jawAxis.toArray(), amt: mouthAmt, kids: jaw ? kidsOf(jaw).map(b => b.name) : [] }), grabTest, detachPart, setMissing, regrow, fullRegrow, growPrep(compile) { const R = growRes(), m = mesh.material, on = R.fl.visible; mesh.material = R.skin; R.fl.visible = true; try { compile(root); } catch (e) {} mesh.material = m; R.fl.visible = on; }, addBloodMark, addBruise, stumpInfo, randomMark, setMouth, headPos: out => head.getWorldPosition(out),
    armAt: (s, k, p, d) => { const a = s === 'left' ? left : right; a.lo.getWorldPosition(_v1); a.wr.getWorldPosition(d); p.lerpVectors(_v1, d, k); d.sub(_v1).normalize(); },      // (v68) pont az alkaron (0 = könyök, 1 = csukló) + irány
    get missing() { return missing; }, get markCount() { return marks.length; },
  };
}
