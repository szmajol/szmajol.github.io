// ============================================================
//  (v68) A TITKOS LABOR TÁRGYAI: adatok (név, ár, hely) + modellek
//  - hunting rifle (régi, fa tusás, tolózáras puska: fekete gömb végű kar)
//  - barkács alkatrészek, lőszer dobozok, háti táska, csukló tapasz, tűzijáték, lézer pointer
//  Minden tárgy origója a kéz, -z = előre (a cső vége felé), +y = fel.
// ============================================================
import * as THREE from 'three';

// színek: sötétebbek, nem virítósak (0 = eredeti)
export const COL_NAME = ['', 'ZÖLD', 'SÁRGA', 'PIROS', 'LILA', 'KÉK', 'NARANCS'];
export const COL_HEX = [0, 0x2f5c36, 0x9c7d1e, 0x7c2020, 0x4d2c68, 0x24426f, 0x9c521e];

// at (16 bit): 0-2 tus szín, 3-5 cső szín, 6-8 fa szín, 9-11 távcső szín, 12 cső erősítő, 13 hangtompító, 14 tár nagyobbító, 15 távcső
export const AT = {
  stock: a => a & 7, barrel: a => (a >> 3) & 7, wood: a => (a >> 6) & 7, scopeC: a => (a >> 9) & 7,
  boost: a => !!(a & 4096), sil: a => !!(a & 8192), mag: a => !!(a & 16384), scope: a => !!(a & 32768),
  make: (s, b, w) => (s & 7) | ((b & 7) << 3) | ((w & 7) << 6),
};

// n: név, buy: bolti ár (pénzérme; undefined = nem kapható), s: [érme, papírpénz] a prés gépben, sl: hely a táskában, st: a táblán egymásra rakható, part: alkatrész
export const IT = {
  revolver:  { n: 'REVOLVER', buy: 800, s: [320, 18], sl: 1 },
  branch:    { n: 'BOT', buy: 0, s: [0, 0], sl: 1, st: 1 },
  dynamite:  { n: 'DINAMIT', buy: 1000, s: [400, 20], sl: 1 },
  greenpill: { n: 'HILL TABLETTA', buy: 700, s: [280, 14], sl: 1 },
  sword:     { n: 'KARD', buy: 8000, s: [3200, 120], sl: 3 },
  shotgun:   { n: 'SHOTGUN', buy: 1500, s: [600, 30], sl: 3 },
  headlamp:  { n: 'FEJLÁMPA', buy: 20, s: [8, 1], sl: 1 },
  rifle:     { n: 'HUNTING RIFLE', s: [1100, 60], sl: 3 },
  iron:      { n: 'VAS DARAB', s: [8, 1], sl: 1, st: 1 },
  spring:    { n: 'RUGÓ', s: [14, 1], sl: 1, st: 1 },
  barrel:    { n: 'PUSKA CSŐ', s: [45, 3], sl: 1, st: 1, part: 1 },
  stock:     { n: 'VÁLLTÁMLA', s: [40, 3], sl: 1, st: 1, part: 1 },
  wood:      { n: 'FA DARAB', s: [8, 1], sl: 1, st: 1, part: 1 },
  scope:     { n: 'PUSKA TÁVCSŐ', s: [90, 6], sl: 1, st: 1, part: 1 },
  rifmag:    { n: 'PUSKA TÁR', s: [40, 3], sl: 1, st: 1 },
  revcyl:    { n: 'REVOLVER TÁR', s: [35, 3], sl: 1, st: 1 },
  magext:    { n: 'TÁR NAGYOBBÍTÓ', s: [120, 8], sl: 1, st: 1 },
  boost:     { n: 'CSŐ ERŐSÍTŐ', s: [140, 8], sl: 1, st: 1 },
  silencer:  { n: 'HANGTOMPÍTÓ', s: [110, 7], sl: 1, st: 1 },
  firework:  { n: 'TŰZIJÁTÉK', s: [60, 4], sl: 1 },
  patch:     { n: 'HÁT/CSUKLÓ TAPASZ', buy: 5000, s: [2000, 80], sl: 1 },
  backpack:  { n: 'HÁTI TÁSKA', buy: 100, s: [40, 2], sl: 99, cap: 15 },      // cap: ennyi hely van benne
  bigpack:   { n: 'NAGY HÁTI TÁSKA', buy: 1500, s: [600, 30], sl: 99, cap: 60 },      // (v73)
  plastic:   { n: 'MŰANYAG', s: [8, 1], sl: 1, st: 1, q: 3 },      // (v73) q: zsákmányként egyszerre több darab (2 .. q+1)
  sulfur:    { n: 'SULFUR', s: [12, 1], sl: 1, st: 1, q: 3 },
  coal:      { n: 'SZÉN', s: [10, 1], sl: 1, st: 1, q: 3 },
  powder:    { n: 'PUSKAPOR', s: [14, 1], sl: 1, st: 1 },
  ammosg:    { n: 'SHOTGUN TÖLTÉNY', buy: 500, s: [200, 8], sl: 1, gun: ['shotgun'] },
  ammorif:   { n: 'RIFLE TÖLTÉNY', buy: 300, s: [120, 5], sl: 1, gun: ['rifle'] },
  ammorev:   { n: 'PISZTOLY TÖLTÉNY', buy: 200, s: [80, 4], sl: 1, gun: ['revolver'] },
  laser:     { n: 'LÉZER POINTER', s: [0, 0], sl: 99 },
  bag:       { n: 'CSERE ZSÁK', s: [0, 0], sl: 99 },
  glow:      { n: 'FÉNYLŐ RÚD', buy: 200, s: [80, 4], sl: 1, st: 1 },      // (v70) csak a gazdája látja, falon át is
  hammer:    { n: 'KALAPÁCS', s: [110, 6], sl: 1 },      // (v74) fa darabbal deszkázol vele
  axe:       { n: 'BALTA', s: [40, 2], sl: 1 },          // (v74) kiszedi a deszkát
  pickaxe:   { n: 'CSÁKÁNY', s: [36, 2], sl: 1 },        // (v75) vas roncsokból vasat üt ki
  // (v79) SURVIVAL SZIGET: nyersanyagok, új alkatrészek, kaja, kő szerszámok
  stone:     { n: 'KŐ', s: [2, 0], sl: 1, st: 1 },
  oreiron:   { n: 'NYERS VAS', s: [4, 0], sl: 1, st: 1 },
  oresulf:   { n: 'NYERS SULFUR', s: [5, 0], sl: 1, st: 1 },
  sawdust:   { n: 'FŰRÉSZPOR', s: [1, 0], sl: 1, st: 1 },
  leaves:    { n: 'LEVÉL', s: [1, 0], sl: 1, st: 1 },
  twig:      { n: 'RUGALMAS BOT', s: [2, 0], sl: 1, st: 1 },
  berry:     { n: 'BOGYÓ', s: [2, 0], sl: 1, st: 1, food: 1 },
  ironbar:   { n: 'VAS LÉC', s: [14, 1], sl: 1, st: 1 },
  ironrod:   { n: 'VAS PÁLCA', s: [10, 1], sl: 1, st: 1 },
  magnet:    { n: 'MÁGNES', s: [40, 2], sl: 1, st: 1 },
  calc:      { n: 'SZÁMOLÓGÉP', s: [60, 3], sl: 1, st: 1 },
  semiauto:  { n: 'FÉLAUTOMATA SZERKEZET', s: [150, 8], sl: 1, st: 1 },
  accu:      { n: 'AKKUMULÁTOR', s: [80, 4], sl: 1, st: 1 },
  battery:   { n: 'ELEM', s: [20, 1], sl: 1, st: 1 },
  pbarrel:   { n: 'PISZTOLY CSŐ', s: [40, 2], sl: 1, st: 1 },
  gas:       { n: 'BENZIN', s: [30, 2], sl: 1, st: 1 },
  paper:     { n: 'PAPÍR', s: [2, 0], sl: 1, st: 1 },
  can:       { n: 'KONZERV', s: [20, 1], sl: 1, st: 1, food: 1 },
  fruitcan:  { n: 'GYÜMÖLCS KONZERV', s: [24, 1], sl: 1, st: 1, food: 1 },
  stoneaxe:  { n: 'KŐ BALTA', s: [6, 0], sl: 1 },
  stonepick: { n: 'KŐ CSÁKÁNY', s: [6, 0], sl: 1 },
  // (v81) kezdő csomag + robbanó
  woodaxe:   { n: 'FA BALTA', s: [3, 0], sl: 1 },
  woodpick:  { n: 'FA CSÁKÁNY', s: [3, 0], sl: 1 },
  c4:        { n: 'C4', s: [900, 40], sl: 1 },
  wbench:    { n: 'BARKÁCSASZTAL', s: [20, 1], sl: 3 },
  // (v85) SURVIVAL: ház (idol, láda, kemence, tárgy tábla, tükör, fáklya), szerszámok, fegyverek, páncélok, homok / üveg
  idol:      { n: 'IDOL (HÁZ VÉDŐ)', s: [30, 1], sl: 3 },
  chest:     { n: 'LÁDA (LERAKHATÓ)', s: [10, 0], sl: 3 },
  furn:      { n: 'KEMENCE (LERAKHATÓ)', s: [10, 0], sl: 3 },
  iboard:    { n: 'TÁRGY TÁBLA (FALRA)', s: [20, 1], sl: 3 },
  mirror:    { n: 'TÜKÖR (FALRA)', s: [20, 1], sl: 3 },
  torch:     { n: 'FÁKLYA (FALRA)', s: [2, 0], sl: 1, st: 1 },
  saw:       { n: 'FŰRÉSZ', s: [10, 0], sl: 1 },
  spearw:    { n: 'FA LÁNDZSA', s: [3, 0], sl: 3 },
  spears:    { n: 'KŐ LÁNDZSA', s: [6, 0], sl: 3 },
  speari:    { n: 'VAS LÁNDZSA', s: [14, 1], sl: 3 },
  xbow:      { n: 'SZÁMSZERÍJ', s: [20, 1], sl: 3 },
  arrow:     { n: 'NYÍLVESSZŐ', s: [1, 0], sl: 1, st: 1 },
  molotov:   { n: 'MOLOTOV', s: [20, 1], sl: 1 },
  helmw:     { n: 'FA SISAK', s: [4, 0], sl: 1, arm: [0, 0.12] },
  vestw:     { n: 'FA MELLÉNY', s: [6, 0], sl: 3, arm: [1, 0.16] },
  helmi:     { n: 'VAS SISAK', s: [16, 1], sl: 1, arm: [0, 0.22] },
  vesti:     { n: 'GOLYÓÁLLÓ MELLÉNY', s: [30, 2], sl: 3, arm: [1, 0.38] },
  shovel:    { n: 'ÁSÓ', s: [6, 0], sl: 1 },
  sand:      { n: 'HOMOK', s: [1, 0], sl: 1, st: 1 },
  glass:     { n: 'ÜVEG', s: [3, 0], sl: 1, st: 1 },
};
// (v79) ezek csak a SURVIVAL szigetek barkácsasztalán (i: 1) vagy a kemencében (f: 1) készülnek; also: mellé ez is lesz
export const ISL_KEYS = ['stone', 'oreiron', 'oresulf', 'sawdust', 'leaves', 'twig', 'berry', 'ironbar', 'ironrod', 'magnet', 'calc', 'semiauto', 'accu', 'battery', 'pbarrel', 'gas', 'paper', 'can', 'fruitcan', 'stoneaxe', 'stonepick', 'woodaxe', 'woodpick', 'c4', 'wbench',
  'idol', 'chest', 'furn', 'iboard', 'mirror', 'torch', 'saw', 'spearw', 'spears', 'speari', 'xbow', 'arrow', 'molotov', 'helmw', 'vestw', 'helmi', 'vesti', 'shovel', 'sand', 'glass'];
export const SHOP = Object.keys(IT).filter(k => IT[k].buy != null).sort((a, b) => IT[a].buy - IT[b].buy);      // (v73) ár szerint növekvő sorban
export const RECIPES = [
  { out: 'shotgun', need: [['stock', 1], ['barrel', 1], ['wood', 1], ['spring', 1], ['iron', 3], ['rifmag', 1]] },
  { out: 'rifle', need: [['stock', 1], ['branch', 3], ['wood', 5], ['spring', 2], ['iron', 5], ['barrel', 1], ['rifmag', 1]] },
  { out: 'revolver', need: [['iron', 7], ['barrel', 1], ['revcyl', 1], ['wood', 1], ['spring', 1]] },
  { out: 'sword', need: [['iron', 56], ['branch', 2]] },
  // (v73) n: ennyi lesz belőle, batch: egyszerre legfeljebb ennyi adagot készít el (csak a gombra indul)
  { out: 'powder', n: 2, batch: 16, need: [['coal', 1], ['sulfur', 1]] },
  { out: 'ammorev', need: [['iron', 9], ['powder', 3]] },
  { out: 'ammosg', need: [['plastic', 9], ['powder', 5]] },
  { out: 'ammorif', need: [['iron', 9], ['powder', 5]] },
  { out: 'dynamite', need: [['plastic', 19], ['powder', 32]] },
  { out: 'hammer', need: [['iron', 16], ['branch', 1]] },
  { out: 'axe', need: [['iron', 4], ['branch', 2]] },
  { out: 'pickaxe', need: [['iron', 3], ['branch', 2]] },
  // (v79) csak a szigeteken
  { out: 'woodaxe', i: 1, need: [['wood', 4], ['branch', 1], ['twig', 1]] },
  { out: 'woodpick', i: 1, need: [['wood', 5], ['branch', 1], ['twig', 1]] },
  { out: 'wbench', i: 1, need: [['wood', 20], ['stone', 6], ['branch', 2]] },
  { out: 'c4', i: 1, need: [['powder', 24], ['plastic', 8], ['battery', 1], ['calc', 1]] },
  { out: 'stoneaxe', i: 1, need: [['stone', 5], ['branch', 1], ['twig', 2]] },
  { out: 'stonepick', i: 1, need: [['stone', 6], ['branch', 1], ['twig', 2]] },
  { out: 'backpack', i: 1, need: [['wood', 4], ['leaves', 8], ['branch', 2], ['twig', 4]] },
  { out: 'bigpack', i: 1, need: [['backpack', 1], ['leaves', 16], ['twig', 8], ['ironrod', 2]] },
  { out: 'ironbar', i: 1, n: 2, batch: 10, need: [['iron', 3]] },
  { out: 'ironrod', i: 1, n: 3, batch: 10, need: [['iron', 2]] },
  { out: 'paper', i: 1, n: 2, batch: 10, need: [['sawdust', 4], ['leaves', 1]] },
  { out: 'can', i: 1, need: [['iron', 2], ['berry', 6]] },
  { out: 'fruitcan', i: 1, need: [['iron', 2], ['berry', 4], ['leaves', 2]] },
  // (v85) ház, fegyverek, páncél (a számszeríj könnyű; a nyíl csak fa + kő)
  { out: 'idol', i: 1, need: [['stone', 12], ['wood', 6], ['coal', 2]] },
  { out: 'chest', i: 1, need: [['wood', 10]] },
  { out: 'furn', i: 1, need: [['stone', 18], ['wood', 4]] },
  { out: 'iboard', i: 1, need: [['wood', 8], ['ironrod', 2], ['paper', 2]] },
  { out: 'mirror', i: 1, need: [['glass', 4], ['wood', 4]] },
  { out: 'torch', i: 1, n: 2, batch: 10, need: [['wood', 1], ['leaves', 2]] },
  { out: 'saw', i: 1, need: [['iron', 2], ['wood', 2]] },
  { out: 'spearw', i: 1, need: [['wood', 4], ['branch', 1]] },
  { out: 'spears', i: 1, need: [['stone', 4], ['branch', 1], ['twig', 1]] },
  { out: 'speari', i: 1, need: [['iron', 4], ['branch', 1]] },
  { out: 'xbow', i: 1, need: [['wood', 6], ['twig', 3], ['branch', 1]] },
  { out: 'arrow', i: 1, n: 4, batch: 10, need: [['wood', 1], ['stone', 1]] },
  { out: 'molotov', i: 1, need: [['glass', 1], ['gas', 1], ['leaves', 1]] },
  { out: 'helmw', i: 1, need: [['wood', 6], ['twig', 2]] },
  { out: 'vestw', i: 1, need: [['wood', 10], ['twig', 4], ['leaves', 4]] },
  { out: 'helmi', i: 1, need: [['iron', 8]] },
  { out: 'vesti', i: 1, need: [['ironbar', 3], ['plastic', 4], ['leaves', 6]] },
  { out: 'shovel', i: 1, need: [['wood', 3], ['stone', 2], ['branch', 1]] },
  { out: 'headlamp', i: 1, need: [['battery', 1], ['plastic', 1], ['glass', 1]] },
  { out: 'glass', f: 1, n: 1, batch: 20, need: [['sand', 2], ['wood', 1]] },
  // kemence: a fa a tüzelő, a végén szén marad belőle
  { out: 'iron', f: 1, n: 1, batch: 20, also: [['coal', 1]], need: [['oreiron', 1], ['wood', 1]] },
  { out: 'sulfur', f: 1, n: 1, batch: 20, also: [['coal', 1]], need: [['oresulf', 1], ['wood', 1]] },
  { out: 'coal', f: 1, n: 2, batch: 20, need: [['wood', 2]] },
  { out: 'can', f: 1, need: [['iron', 2], ['berry', 6]] },
];
// fejlesztések: melyik alkatrész melyik fegyverre jó
export const UPG = [
  { p: 'magext', g: ['shotgun', 'rifle'], t: '+13 TÖLTÉNY FÉR A TÁRBA' },
  { p: 'boost', g: ['revolver', 'shotgun', 'rifle'], t: 'ERŐSEBBET LŐ' },
  { p: 'silencer', g: ['revolver', 'shotgun', 'rifle'], t: 'HALK LÖVÉS, NINCS TORKOLATTŰZ' },
  { p: 'scope', g: ['shotgun', 'rifle'], t: 'TÁVCSŐ (PC: JOBB KLIKK)' },
  { p: 'stock', g: ['shotgun', 'rifle'], c: 1, t: 'SZÍNES VÁLLTÁMLA: ÁTSZÍNEZI' },
  { p: 'barrel', g: ['revolver', 'shotgun', 'rifle'], c: 1, t: 'SZÍNES PUSKA CSŐ: ÁTSZÍNEZI' },
  { p: 'wood', g: ['revolver', 'shotgun', 'rifle'], c: 1, t: 'SZÍNES FA DARAB: ÁTSZÍNEZI' },
];
// a fegyver új 'at' értéke a rárakott alkatrésszel (null = nem jó rá / már rajta van)
export function upgradeAt(gun, at, part, c) {
  const u = UPG.find(x => x.p === part); if (!u || !u.g.includes(gun) || (u.c && !c)) return null;
  const put = (sh, v) => (at & ~(7 << sh)) | (v << sh);
  let r = at;
  if (part === 'magext') r = at | 16384; else if (part === 'boost') r = at | 4096; else if (part === 'silencer') r = at | 8192;
  else if (part === 'scope') r = put(9, c) | 32768; else r = put(part === 'stock' ? 0 : part === 'barrel' ? 3 : 6, c);
  return r === at ? null : r;
}
// zsákmány: [kulcs, súly]; 'c' = véletlen színes alkatrész
const GROUND = [['plastic', 13], ['coal', 11], ['sulfur', 11], ['iron', 30], ['wood', 18], ['spring', 14], ['branch', 12], ['barrel', 5], ['stock', 5], ['c', 6], ['rifmag', 4], ['revcyl', 3], ['greenpill', 4], ['ammorev', 3], ['ammosg', 1.5], ['ammorif', 2], ['dynamite', 1.5], ['firework', 3], ['scope', 1.5], ['headlamp', 1]];
const CHEST = [['plastic', 13], ['coal', 11], ['sulfur', 11], ['powder', 4], ['iron', 22], ['spring', 11], ['wood', 10], ['barrel', 9], ['stock', 9], ['rifmag', 8], ['revcyl', 7], ['c', 11], ['scope', 5], ['magext', 3], ['boost', 3], ['silencer', 4], ['firework', 6], ['greenpill', 8], ['dynamite', 4], ['ammosg', 3], ['ammorif', 4], ['ammorev', 5], ['revolver', 1.6], ['shotgun', 0.7], ['rifle', 0.8], ['backpack', 1]];
export function rollLoot(chest) {
  const T = chest ? CHEST : GROUND; let s = 0; for (const e of T) s += e[1];
  let r = Math.random() * s, k = 'iron'; for (const e of T) { r -= e[1]; if (r <= 0) { k = e[0]; break; } }
  if (k === 'c') return { k: ['stock', 'barrel', 'wood', 'scope'][(Math.random() * 4) | 0], at: 1 + ((Math.random() * 6) | 0) };
  return { k, at: 0 };
}

// ============================================================
//  MODELLEK
// ============================================================
const PI = Math.PI, H = PI / 2;
let D = null;                       // { canvasTex, sgMats }
export function initItems(dep) { D = dep; }
// (v70) fénylő rúd színei (at = 0-5), a rúd és a falon átlátszó jelölése
export const GLOW_HEX = [0x4dff5a, 0xffd92e, 0xff4a3d, 0xb45cff, 0x3fa4ff, 0xff8c26];
let glT = null;
const glowTex = () => glT || (glT = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = x.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.16, 'rgba(255,255,255,0.75)'); r.addColorStop(0.4, 'rgba(255,255,255,0.22)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })());
export function glowHalo(at, through) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: GLOW_HEX[at % 6], transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: !through, fog: false, toneMapped: false })); if (through) s.renderOrder = 990; return s; }
export function glowMark(at) {
  const g = new THREE.Group(), m = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.17, 4, 10).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: GLOW_HEX[at % 6], transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); m.renderOrder = 991;
  const h = glowHalo(at, true); g.add(m, h); g.userData = { rod: m, halo: h }; return g;
}
// puska hüvely: sárgaréz, palack alakú (a sörétesé piros műanyag)
export function makeCase() {
  const g = new THREE.Group(), b = ph(0xc8a24a, 110, 0xffe6a0), pts = [[0.0001, 0], [0.0064, 0], [0.0064, 0.0016], [0.0054, 0.0022], [0.0054, 0.0034], [0.0062, 0.0042], [0.006, 0.037], [0.0046, 0.043], [0.0045, 0.051], [0.0037, 0.051], [0.0037, 0.03]].map(([r, y]) => new THREE.Vector2(r, y - 0.025));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 16), b)); const p = new THREE.Mesh(new THREE.CircleGeometry(0.0022, 10), ph(0x8a6a2a, 60)); p.rotation.x = Math.PI / 2; p.position.y = -0.0252; g.add(p); return g;
}
const _c = {};
const mat = (k, f) => _c[k] || (_c[k] = f());
const ph = (color, shininess = 60, specular = 0x444444) => mat('p' + color + ',' + shininess + ',' + specular, () => new THREE.MeshPhongMaterial({ color, shininess, specular }));
const lam = color => mat('l' + color, () => new THREE.MeshLambertMaterial({ color }));
const grain = () => mat('grain', () => D.canvasTex(256, 128, (g, w, h) => {
  g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) { const y0 = Math.random() * h, a = 1 + Math.random() * 4, f = 0.01 + Math.random() * 0.03, p = Math.random() * 6; g.strokeStyle = `rgba(40,40,40,${0.1 + Math.random() * 0.3})`; g.lineWidth = 0.6 + Math.random() * 1.8; g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, y0 + Math.sin(x * f + p) * a); g.stroke(); }
}, [2.4, 2.4]));
// festett fa / festett fém a kért színben
export const woodCol = c => mat('wc' + c, () => new THREE.MeshPhongMaterial({ map: grain(), color: COL_HEX[c], shininess: 60, specular: 0x2a2a2a }));
export const metalCol = c => mat('mc' + c, () => new THREE.MeshPhongMaterial({ color: COL_HEX[c], shininess: 110, specular: 0x666a70 }));
// a hunting rifle fája: meleg, narancsos barna, hosszanti erezettel
const rifWood = () => mat('rifw', () => {
  const t = D.canvasTex(512, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#a5541f'); gr.addColorStop(0.5, '#8b4217'); gr.addColorStop(1, '#9c4e1c'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 150; i++) { const y0 = Math.random() * h, a = 1 + Math.random() * 5, f = 0.004 + Math.random() * 0.012, p = Math.random() * 6; g.strokeStyle = Math.random() < 0.65 ? `rgba(58,20,4,${0.12 + Math.random() * 0.36})` : `rgba(214,128,62,${0.08 + Math.random() * 0.2})`; g.lineWidth = 0.6 + Math.random() * 2.2; g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, y0 + Math.sin(x * f + p) * a); g.stroke(); }
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(44,15,3,${Math.random() * 0.3})`; g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 1); }
  }, [2.2, 2.2]); t.anisotropy = 4;
  return new THREE.MeshPhongMaterial({ map: t, shininess: 70, specular: 0x3c2010 });
});
const adder = g => (geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, par = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); par.add(o); return o; };
const cyl = (r0, r1, h, n = 16, open = false) => new THREE.CylinderGeometry(r0, r1, h, n, 1, open);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const sph = (r, a = 14, b = 10) => new THREE.SphereGeometry(r, a, b);
// oldalnézeti alakzat (z hátra, y fel) -> x irányban vastagított, lekerekített test
function extr(sh, depth, bev, seg = 18) { const e = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 4, curveSegments: seg }); e.translate(0, 0, -depth / 2); e.rotateY(-H); return e; }

// ---- HUNTING RIFLE ----
export const RF = { muzzle: new THREE.Vector3(0, 0.072, -0.868), fore: new THREE.Vector3(0, 0.03, -0.34), bolt: new THREE.Vector3(0.062, 0.028, 0.008), back: 0.085 };
const BORE = 0.072;
export function makeRifle(at = 0) {
  const g = new THREE.Group(), add = adder(g), Mt = D.sgMats();
  const bl = Mt.blued, stl = Mt.steel, mt = Mt.matte;
  const cs = AT.stock(at), cb = AT.barrel(at), cw = AT.wood(at);
  const stockM = cs ? woodCol(cs) : rifWood(), foreM = cw ? woodCol(cw) : rifWood(), barM = cb ? metalCol(cb) : bl;
  // tus (a markolattól hátra): félpisztoly markolat, ferdén lejtő has
  const s = new THREE.Shape();
  s.moveTo(-0.06, 0.052); s.lineTo(0.035, 0.05); s.quadraticCurveTo(0.07, 0.045, 0.1, 0.027); s.quadraticCurveTo(0.118, 0.019, 0.14, 0.019);
  s.lineTo(0.345, 0.012); s.lineTo(0.352, -0.094); s.lineTo(0.15, -0.04); s.quadraticCurveTo(0.11, -0.034, 0.088, -0.032);
  s.quadraticCurveTo(0.062, -0.03, 0.045, -0.014); s.quadraticCurveTo(0.02, 0.008, -0.06, 0.008); s.closePath();
  const sg = extr(s, 0.012, 0.0095); { const p = sg.attributes.position; for (let i = 0; i < p.count; i++) { const f = 0.94 + 0.3 * Math.min(1, Math.max(0, (p.getZ(i) - 0.06) / 0.28)); p.setX(i, p.getX(i) * f); } sg.computeVertexNormals(); }
  add(sg, stockM);
  // előagy: végigfut a cső alatt (a kép szerint majdnem a cső végéig), elöl elvékonyodik
  const f = new THREE.Shape();
  f.moveTo(-0.058, 0.052); f.lineTo(-0.058, 0.0); f.quadraticCurveTo(-0.12, -0.006, -0.2, 0.002); f.quadraticCurveTo(-0.25, 0.008, -0.32, 0.014); f.lineTo(-0.66, 0.03); f.quadraticCurveTo(-0.668, 0.034, -0.668, 0.04); f.lineTo(-0.668, 0.055); f.lineTo(-0.3, 0.055); f.closePath();
  const fg = extr(f, 0.013, 0.009); { const p = fg.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 - 0.28 * Math.min(1, Math.max(0, (-p.getZ(i) - 0.2) / 0.46)); p.setX(i, p.getX(i) * k); } fg.computeVertexNormals(); }
  add(fg, foreM);
  // felső kézvédő a cső fölött
  const hg = new THREE.CylinderGeometry(0.0165, 0.0185, 0.27, 20, 1, false, 0, PI); hg.rotateZ(0); hg.rotateX(-H); hg.rotateZ(0);
  const hgM = add(cyl(0.0158, 0.018, 0.27, 20), foreM, 0, BORE - 0.002, -0.335, -H); hgM.scale.set(0.92, 1, 0.92);
  // cső: lépcsős, vékonyodó
  add(cyl(0.0098, 0.0112, 0.27, 20), barM, 0, BORE, -0.6, -H); add(cyl(0.0086, 0.0094, 0.14, 20), barM, 0, BORE, -0.795, -H);
  add(cyl(0.0125, 0.0135, 0.09, 20), barM, 0, BORE, -0.165, -H);
  add(cyl(0.0056, 0.0056, 0.004, 14), Mt.bore, 0, BORE, -0.8662, H); add(new THREE.TorusGeometry(0.0071, 0.0014, 6, 20), stl, 0, BORE, -0.8655);
  // csőbilincsek, szíjkarika, szuronytartó, tisztítóvessző
  const band = (z, w, r, sy) => { const b = add(cyl(r, r, w, 22), bl, 0, 0.05, z, -H); b.scale.set(0.92, 1, sy); return b; };
  band(-0.415, 0.016, 0.0275, 1.5); band(-0.645, 0.03, 0.0225, 1.45); band(-0.678, 0.012, 0.0205, 1.4);
  add(box(0.007, 0.012, 0.09), bl, 0, 0.029, -0.71); add(new THREE.TorusGeometry(0.011, 0.0018, 6, 16), stl, 0.02, 0.028, -0.415, 0, H, 0);
  add(cyl(0.0026, 0.0026, 0.16, 8), stl, 0, 0.04, -0.755, -H); add(cyl(0.004, 0.004, 0.012, 10), stl, 0, 0.04, -0.836, -H);
  // célgömb gyűrűs védővel, hátul tolókás irányzék
  add(box(0.012, 0.008, 0.03), bl, 0, BORE + 0.012, -0.838); add(box(0.002, 0.012, 0.004), stl, 0, BORE + 0.02, -0.838);
  add(new THREE.CylinderGeometry(0.0115, 0.0115, 0.026, 18, 1, true), new THREE.MeshPhongMaterial({ color: 0x1a1c20, shininess: 120, specular: 0x8f96a3, side: THREE.DoubleSide }), 0, BORE + 0.0215, -0.838, H);
  add(box(0.018, 0.01, 0.075), bl, 0, BORE + 0.018, -0.215); add(box(0.015, 0.004, 0.066), stl, 0, BORE + 0.0275, -0.212, 0.09); add(box(0.021, 0.007, 0.012), mt, 0, BORE + 0.029, -0.226);
  // tok + zárfej alagút
  add(cyl(0.0168, 0.0168, 0.075, 22), bl, 0, BORE - 0.002, -0.1, -H); add(box(0.026, 0.018, 0.16), bl, 0, 0.056, -0.04); add(cyl(0.0172, 0.0172, 0.026, 22), bl, 0, BORE - 0.002, 0.034, -H);
  add(box(0.014, 0.003, 0.07), Mt.bore, 0, 0.0655, -0.022);
  // sátor, elsütő, tár fenéklap
  const tg = new THREE.TorusGeometry(0.021, 0.0032, 8, 22, PI); tg.scale(1.3, 1.15, 1); add(tg, bl, 0, -0.004, 0.0, 0, H, PI);
  add(box(0.018, 0.004, 0.11), bl, 0, -0.011, -0.045); add(box(0.005, 0.017, 0.005), stl, 0, -0.011, 0.004, 0.3);
  // tusacél lemez, csap korong, szíj vágat
  add(box(0.031, 0.122, 0.005), bl, 0, -0.0405, 0.3605, -0.066);
  for (const q of [-1, 1]) { add(cyl(0.0125, 0.0125, 0.0016, 20), stl, q * 0.0202, -0.022, 0.262, 0, 0, H); add(cyl(0.005, 0.005, 0.002, 12), Mt.bore, q * 0.0204, -0.022, 0.262, 0, 0, H); add(box(0.0016, 0.034, 0.009), Mt.bore, q * 0.0197, -0.018, 0.215, 0.2); }
  // ZÁR: hátrahúzható (a 'bolt' csoport), oldalt lehajló kar fekete gömbbel
  const b = new THREE.Group(); b.name = 'bolt'; b.position.set(0, BORE - 0.002, 0); g.add(b);
  const addB = (geo, m, x, y, z, rx, ry, rz) => add(geo, m, x, y, z, rx, ry, rz, b);
  addB(cyl(0.0105, 0.0105, 0.13, 18), stl, 0, 0, -0.02, -H); addB(cyl(0.0125, 0.0115, 0.03, 18), stl, 0, 0, 0.05, -H); addB(cyl(0.009, 0.0065, 0.026, 14), stl, 0, 0, 0.077, -H); addB(box(0.012, 0.014, 0.012), stl, 0, 0.016, 0.054);
  const arm = new THREE.CatmullRomCurve3([new THREE.Vector3(0.006, 0, 0.012), new THREE.Vector3(0.028, -0.004, 0.011), new THREE.Vector3(0.046, -0.018, 0.009), new THREE.Vector3(0.058, -0.036, 0.008)]);
  addB(new THREE.TubeGeometry(arm, 14, 0.0048, 10), stl, 0, 0, 0); addB(sph(0.0135, 18, 14), ph(0x08080a, 130, 0xbbbbbb), 0.062, -0.042, 0.008);
  attach(g, 'rifle', at); return g;
}
// ---- rászerelt kiegészítők (minden fegyverre) ----
const GUNP = { revolver: { mz: [0, 0.082, -0.25], r: 0.011 }, shotgun: { mz: [0, 0.086, -0.825], r: 0.0125, sc: [0, 0.103, -0.14], mag: [0, 0.056, -0.63] }, rifle: { mz: [0, BORE, -0.866], r: 0.0095, sc: [0, BORE + 0.018, -0.045], mag: [0, -0.04, -0.05] } };
export function attach(g, k, at) {
  const P = GUNP[k]; if (!P || !at) return g; const add = adder(g), Mt = D.sgMats(); let z = P.mz[2];
  if (AT.boost(at)) { const r = P.r * 1.75; add(cyl(r, r, 0.06, 20), ph(0x3a3f46, 110, 0x9aa0aa), 0, P.mz[1], z - 0.022, -H); for (const q of [-0.004, -0.02, -0.036]) add(new THREE.TorusGeometry(r, 0.0022, 6, 20), ph(0xa0461c, 90, 0xffa060), 0, P.mz[1], z + q); add(cyl(P.r * 0.7, P.r * 0.7, 0.002, 12), Mt.bore, 0, P.mz[1], z - 0.0525, -H); z -= 0.052; }
  if (AT.sil(at)) silBody(add, P.mz[1], z - 0.075, Math.max(0.017, P.r * 1.6));
  if (AT.mag(at) && P.mag) {
    if (k === 'shotgun') { add(cyl(0.0135, 0.0135, 0.2, 18), Mt.blued, 0, P.mag[1], -0.69, -H); add(cyl(0.015, 0.015, 0.02, 18), ph(0x9c7d1e, 80, 0xffdd88), 0, P.mag[1], -0.795, -H); add(box(0.018, 0.03, 0.014), Mt.matte, 0, P.mag[1] + 0.015, -0.75); }
    else { const m = add(box(0.022, 0.1, 0.07), ph(0x22252a, 90, 0x888888), 0, P.mag[1] - 0.02, P.mag[2], 0.12); void m; for (const q of [-0.02, 0, 0.02]) add(box(0.0235, 0.004, 0.066), Mt.matte, 0, P.mag[1] - 0.02 + q, P.mag[2] + q * 0.1, 0.12); add(box(0.026, 0.007, 0.076), ph(0x9c7d1e, 80, 0xffdd88), 0, P.mag[1] - 0.072, P.mag[2] - 0.006, 0.12); }
  }
  if (AT.scope(at) && P.sc) scopeBody(add, P.sc[1] + 0.026, P.sc[2], AT.scopeC(at));
  return g;
}
export const SCOPE_AT = { shotgun: [0, 0.129, -0.14], rifle: [0, BORE + 0.044, -0.045] };
function silBody(add, y, z, r) { const m = ph(0x141518, 70, 0x555a60); add(cyl(r, r, 0.15, 22), m, 0, y, z, -H); for (const q of [-0.062, 0.062]) add(cyl(r * 1.05, r * 1.05, 0.01, 22), ph(0x2c2f34, 100, 0x888888), 0, y, z + q, -H); for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; add(box(0.002, 0.002, 0.09), ph(0x07080a), Math.cos(a) * r, y + Math.sin(a) * r, z); } add(cyl(r * 0.42, r * 0.42, 0.002, 14), D.sgMats().bore, 0, y, z - 0.0755, -H); }
function scopeBody(add, y, z, c) {
  const m = c ? metalCol(c) : ph(0x15171a, 110, 0x8a9098), rg = ph(0x2c2f34, 100, 0x999999), gl = mat('lens', () => new THREE.MeshPhongMaterial({ color: 0x16345a, shininess: 200, specular: 0xcfe6ff, emissive: 0x081828 }));
  add(cyl(0.0125, 0.0125, 0.2, 20), m, 0, y, z, -H); add(cyl(0.021, 0.0135, 0.05, 22), m, 0, y, z - 0.115, -H); add(cyl(0.021, 0.021, 0.02, 22), m, 0, y, z - 0.149, -H); add(cyl(0.013, 0.0175, 0.035, 22), m, 0, y, z + 0.11, -H); add(cyl(0.0175, 0.0175, 0.022, 22), m, 0, y, z + 0.138, -H);
  add(new THREE.CircleGeometry(0.0185, 22), gl, 0, y, z - 0.1592, 0, PI); add(new THREE.CircleGeometry(0.0152, 22), gl, 0, y, z + 0.1492);
  add(cyl(0.008, 0.008, 0.014, 14), rg, 0, y + 0.018, z); add(cyl(0.008, 0.008, 0.014, 14), rg, 0.018, y, z, 0, 0, H);
  for (const q of [-0.055, 0.055]) { add(new THREE.TorusGeometry(0.0138, 0.003, 8, 20), rg, 0, y, z + q); add(box(0.012, 0.016, 0.014), rg, 0, y - 0.02, z + q); }
}
// ---- alkatrészek ----
const rusty = () => mat('rust', () => new THREE.MeshPhongMaterial({ map: D.canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#6d6f72'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.fillStyle = Math.random() < 0.5 ? `rgba(120,62,26,${Math.random() * 0.35})` : `rgba(40,42,46,${Math.random() * 0.3})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 9, 0, 7); g.fill(); } for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(210,214,220,${Math.random() * 0.4})`; g.beginPath(); const x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); g.lineTo(x + Math.random() * 30 - 15, y + Math.random() * 12 - 6); g.stroke(); } }), shininess: 45, specular: 0x777777 }));
const tagTex = (txt, bg, fg) => mat('tag' + txt, () => new THREE.MeshLambertMaterial({ map: D.canvasTex(256, 128, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const L = txt.split('\n'); L.forEach((t, i) => { let p = 46; g.font = `bold ${p}px Arial`; const mw = g.measureText(t).width; if (mw > 220) { p = Math.floor(p * 220 / mw); g.font = `bold ${p}px Arial`; } g.fillText(t, w / 2, h / 2 + (i - (L.length - 1) / 2) * 44); }); }) }));
function ammoBox(body, label, bg, fg, shell) {
  const g = new THREE.Group(), add = adder(g), m = lam(body);
  add(box(0.09, 0.055, 0.07), m, 0, 0, -0.03); add(box(0.092, 0.006, 0.072), lam(0x1a1a1a), 0, 0.02, -0.03);
  for (const s of [1, -1]) add(new THREE.PlaneGeometry(0.07, 0.032), tagTex(label, bg, fg), 0, -0.008, -0.03 + s * 0.0355, 0, s > 0 ? 0 : PI);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) shell(add, -0.03 + i * 0.02, 0.034, -0.05 + j * 0.02);
  return g;
}
const brass = () => ph(0xc8a24a, 110, 0xffe6a0), copper = () => ph(0xa85c30, 100, 0xffc090);
export function buildPart(k, at = 0) {
  const g = new THREE.Group(), add = adder(g), Mt = D.sgMats(), c = at & 7;
  switch (k) {
    case 'rifle': return makeRifle(at);
    case 'iron': { const e = new THREE.Shape(); e.moveTo(-0.034, -0.02); e.lineTo(0.034, -0.02); e.lineTo(0.026, 0.02); e.lineTo(-0.026, 0.02); e.closePath(); const q = new THREE.ExtrudeGeometry(e, { depth: 0.1, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }); q.translate(0, 0, -0.08); add(q, rusty()); add(box(0.034, 0.002, 0.05), lam(0x3c3e42), 0, 0.0235, -0.03); for (const [x, z] of [[-0.012, -0.045], [0.011, -0.015]]) add(cyl(0.004, 0.004, 0.003, 8), Mt.matte, x, 0.0245, z); break; }
    case 'spring': { const p = []; for (let i = 0; i <= 120; i++) { const a = i / 120 * PI * 2 * 7, e = i < 8 || i > 112 ? 0.3 : 1; void e; p.push(new THREE.Vector3(Math.cos(a) * 0.019, Math.sin(a) * 0.019, 0.04 - i / 120 * 0.12)); } add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 220, 0.0034, 7), ph(0xaab0b8, 140, 0xffffff)); break; }
    case 'barrel': { const m = c ? metalCol(c) : Mt.blued; add(cyl(0.0105, 0.0135, 0.5, 22), m, 0, 0, -0.2, -H); add(cyl(0.0165, 0.0165, 0.05, 22), m, 0, 0, 0.055, -H); add(cyl(0.0125, 0.0125, 0.014, 20), m, 0, 0, -0.445, -H); add(cyl(0.0065, 0.0065, 0.002, 14), Mt.bore, 0, 0, -0.4535, -H); add(cyl(0.0085, 0.0085, 0.002, 14), Mt.bore, 0, 0, 0.081, -H); add(box(0.003, 0.009, 0.012), Mt.steel, 0, 0.015, -0.43); for (const z of [0.04, 0.05, 0.06, 0.07]) add(new THREE.TorusGeometry(0.0166, 0.0012, 5, 20), Mt.steel, 0, 0, z); break; }
    case 'stock': { const s = new THREE.Shape(); s.moveTo(-0.06, 0.02); s.lineTo(0.02, 0.005); s.lineTo(0.2, 0.0); s.lineTo(0.205, -0.115); s.lineTo(0.05, -0.052); s.quadraticCurveTo(0.02, -0.05, 0.0, -0.06); s.quadraticCurveTo(-0.03, -0.04, -0.06, -0.015); s.closePath(); add(extr(s, 0.013, 0.009), c ? woodCol(c) : Mt.wood, 0, 0.03, -0.04); add(box(0.034, 0.128, 0.008), Mt.rubber, 0, -0.028, 0.175, -0.044); add(box(0.016, 0.02, 0.02), Mt.steel, 0, 0.032, -0.112); break; }
    case 'wood': { const b = add(box(0.07, 0.032, 0.24), c ? woodCol(c) : mat('plank', () => new THREE.MeshLambertMaterial({ map: Mt.wood.map, color: 0xd9b07c })), 0, 0, -0.05); void b; const e = lam(c ? 0x3a3a3a : 0xc39a66); if (!c) for (const z of [0.0705, -0.1705]) add(new THREE.PlaneGeometry(0.066, 0.028), e, 0, 0, z, 0, z > 0 ? 0 : PI); for (const z of [0.03, -0.13]) add(cyl(0.004, 0.004, 0.002, 8), Mt.steel, 0.015, 0.0165, z); break; }
    case 'scope': scopeBody(add, 0.0, -0.03, c); break;
    case 'rifmag': { const m = ph(0x24272c, 80, 0x888888); add(box(0.026, 0.1, 0.07), m, 0, -0.01, -0.01, 0.1); add(box(0.03, 0.008, 0.076), Mt.matte, 0, -0.062, -0.015, 0.1); for (const q of [-0.02, 0.005, 0.03]) add(box(0.0275, 0.004, 0.066), Mt.matte, 0, q - 0.01, -0.01 + q * 0.1, 0.1); for (const x of [-0.005, 0.005]) { add(cyl(0.0055, 0.0055, 0.048, 12), brass(), x, 0.044 - Math.abs(x), 0.0, -H + 0.1); add(new THREE.ConeGeometry(0.0046, 0.018, 12), copper(), x, 0.0475 - Math.abs(x), -0.033, -H + 0.1); } break; }
    case 'revcyl': { const b = new THREE.Shape(); b.absarc(0, 0, 0.03, 0, PI * 2); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2, h = new THREE.Path(); h.absarc(Math.cos(a) * 0.0185, Math.sin(a) * 0.0185, 0.0068, 0, PI * 2); b.holes.push(h); } const q = new THREE.ExtrudeGeometry(b, { depth: 0.06, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2, curveSegments: 24 }); q.translate(0, 0, -0.05); add(q, ph(0x2a2e35, 130, 0xaab4c4)); add(cyl(0.004, 0.004, 0.09, 10), Mt.steel, 0, 0, -0.02, -H); for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * PI * 2; add(box(0.007, 0.003, 0.035), Mt.bore, Math.cos(a) * 0.0312, Math.sin(a) * 0.0312, -0.032, 0, 0, a + H); } break; }
    case 'magext': { add(cyl(0.0145, 0.0145, 0.16, 20), Mt.blued, 0, 0, -0.06, -H); add(cyl(0.017, 0.017, 0.022, 20), ph(0x9c7d1e, 80, 0xffdd88), 0, 0, -0.15, -H); add(cyl(0.0165, 0.0165, 0.02, 20), Mt.steel, 0, 0, 0.022, -H); const p = []; for (let i = 0; i <= 60; i++) { const a = i / 60 * PI * 2 * 5; p.push(new THREE.Vector3(Math.cos(a) * 0.01, Math.sin(a) * 0.01, 0.03 + i / 60 * 0.045)); } add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 100, 0.0016, 6), Mt.steel); add(new THREE.PlaneGeometry(0.05, 0.02), tagTex('+13', '#15171a', '#e0b84a'), 0, 0.0149, -0.06, -H, 0, H); break; }
    case 'boost': { add(cyl(0.022, 0.022, 0.085, 22), ph(0x3a3f46, 110, 0x9aa0aa), 0, 0, -0.03, -H); for (const z of [0.0, -0.022, -0.044]) { add(new THREE.TorusGeometry(0.022, 0.003, 8, 24), ph(0xa0461c, 90, 0xffa060), 0, 0, z); for (const s of [-1, 1]) add(box(0.003, 0.012, 0.008), Mt.bore, s * 0.0215, 0, z - 0.011); } add(cyl(0.0095, 0.0095, 0.002, 16), Mt.bore, 0, 0, -0.0732, -H); add(cyl(0.0095, 0.0095, 0.002, 16), Mt.bore, 0, 0, 0.0132, -H); break; }
    case 'silencer': silBody(add, 0, -0.04, 0.02); break;
    case 'firework': {
      const body = mat('fwk', () => new THREE.MeshLambertMaterial({ map: D.canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#7c1f2a'; x.fillRect(0, 0, w, h); x.strokeStyle = '#d8b24a'; x.lineWidth = 12; for (let i = -2; i < 6; i++) { x.beginPath(); x.moveTo(i * 36, 0); x.lineTo(i * 36 + 60, h); x.stroke(); } x.fillStyle = '#f0e2b0'; for (let i = 0; i < 12; i++) { x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 3, 0, 7); x.fill(); } }) }));
      add(cyl(0.022, 0.022, 0.17, 18), body, 0, 0, -0.1, -H); add(new THREE.ConeGeometry(0.027, 0.06, 18), ph(0x24426f, 50), 0, 0, -0.215, -H); add(cyl(0.004, 0.004, 0.42, 8), lam(0xb08a52), 0.024, -0.004, 0.03, -H); for (const z of [-0.14, -0.06]) add(cyl(0.0235, 0.0235, 0.01, 18), lam(0x1c1c1c), 0, 0, z, -H);
      for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2 + 0.5; add(box(0.003, 0.035, 0.045), lam(0xd8b24a), Math.cos(a) * 0.034, Math.sin(a) * 0.034, -0.035, 0, 0, a - H); } add(cyl(0.009, 0.014, 0.014, 14), Mt.matte, 0, 0, -0.01, -H); const fz = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, -0.004), new THREE.Vector3(0.006, -0.01, 0.02), new THREE.Vector3(-0.004, -0.02, 0.035)]); add(new THREE.TubeGeometry(fz, 10, 0.0022, 5), lam(0x8a7a5a)); break;
    }
    case 'glow': {        // átlátszó műanyag cső, benne világító rúd, akasztó füllel
      const hx = GLOW_HEX[at % 6], core = mat('glc' + (at % 6), () => new THREE.MeshBasicMaterial({ color: hx, fog: false })), hot = mat('glh' + (at % 6), () => new THREE.MeshBasicMaterial({ color: new THREE.Color(hx).lerp(new THREE.Color(0xffffff), 0.6), fog: false })), tube = mat('glt' + (at % 6), () => new THREE.MeshPhongMaterial({ color: hx, transparent: true, opacity: 0.4, shininess: 140, specular: 0xffffff, emissive: hx, emissiveIntensity: 0.5, depthWrite: false }));
      add(cyl(0.0075, 0.0075, 0.165, 16), core, 0, 0, -0.04, -H); add(cyl(0.0035, 0.0035, 0.15, 10), hot, 0, 0.0052, -0.04, -H); add(cyl(0.0118, 0.0118, 0.18, 20), tube, 0, 0, -0.04, -H); add(sph(0.0118, 16, 10), tube, 0, 0, -0.13);
      add(cyl(0.0135, 0.0135, 0.018, 20), ph(0x17191d, 70, 0x777777), 0, 0, 0.054, -H); add(new THREE.TorusGeometry(0.0095, 0.0024, 8, 18), ph(0x17191d, 70, 0x777777), 0, 0, 0.0705, 0, H); break;
    }
    case 'patch': cuff(add); break;
    // (v74) kalapács: fa nyél, kovácsolt fej lapos ütőfelülettel és szöghúzó karommal (a fej a -z végén, az ütőfelület lefelé)
    case 'hammer': {
      const st = mat('hmst', () => new THREE.MeshPhongMaterial({ color: 0x4a4e55, shininess: 110, specular: 0xb8c0cc })), br = mat('hmbr', () => new THREE.MeshPhongMaterial({ color: 0x8d949e, shininess: 140, specular: 0xffffff }));
      add(cyl(0.0125, 0.0165, 0.2, 16), Mt.wood, 0, 0, 0.0, -H).scale.set(1, 1, 1.25); add(cyl(0.0115, 0.0125, 0.15, 16), Mt.wood, 0, 0, -0.175, -H).scale.set(1, 1, 1.2); add(sph(0.0165, 14, 10), Mt.wood, 0, 0, 0.1).scale.set(1, 1.25, 0.6);
      for (const z of [0.07, 0.05, 0.03, 0.01]) add(new THREE.TorusGeometry(0.0168, 0.0016, 6, 18), Mt.rubber, 0, 0, z).scale.set(1, 1.24, 1);
      add(box(0.034, 0.046, 0.04), st, 0, 0, -0.265); add(cyl(0.013, 0.016, 0.03, 18), st, 0, -0.038, -0.265); add(cyl(0.021, 0.021, 0.026, 22), st, 0, -0.064, -0.265); add(cyl(0.0205, 0.021, 0.004, 22), br, 0, -0.0785, -0.265);
      for (const s of [-1, 1]) { const c2 = new THREE.CatmullRomCurve3([[s * 0.006, 0.018, -0.265], [s * 0.009, 0.05, -0.262], [s * 0.0125, 0.078, -0.248], [s * 0.016, 0.098, -0.222]].map(q => new THREE.Vector3(...q))), q = new THREE.TubeGeometry(c2, 14, 0.0085, 8), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const k = ((i / 9) | 0) / 14, cp = c2.getPoint(Math.min(1, k)); p.setXYZ(i, cp.x + (p.getX(i) - cp.x) * (1 - k * 0.55), cp.y + (p.getY(i) - cp.y) * (1 - k * 0.8), cp.z + (p.getZ(i) - cp.z) * (1 - k * 0.8)); } q.computeVertexNormals(); add(q, st); }
      add(box(0.012, 0.004, 0.02), br, 0, 0.0, -0.2865, H); break;
    }
    // (v74) balta: hajlított nyél, ékelt fej, fényes él
    case 'axe': {
      const st = mat('hmst', () => new THREE.MeshPhongMaterial({ color: 0x4a4e55, shininess: 110, specular: 0xb8c0cc })), br = mat('hmbr', () => new THREE.MeshPhongMaterial({ color: 0x8d949e, shininess: 140, specular: 0xffffff }));
      const c2 = new THREE.CatmullRomCurve3([[0, -0.028, 0.15], [0, -0.004, 0.1], [0, 0.004, 0], [0, 0, -0.16], [0, 0.004, -0.4]].map(q => new THREE.Vector3(...q))), hg = new THREE.TubeGeometry(c2, 40, 0.0135, 12), hp = hg.attributes.position; for (let i = 0; i < hp.count; i++) hp.setX(i, hp.getX(i) * 0.82); add(hg, Mt.wood); add(sph(0.0165, 14, 10), Mt.wood, 0, -0.029, 0.152).scale.set(0.85, 1.2, 0.7);
      for (const z of [0.07, 0.052, 0.034, 0.016]) add(new THREE.TorusGeometry(0.0138, 0.0018, 6, 16), mat('axwr', () => new THREE.MeshLambertMaterial({ color: 0x7c2020 })), 0, 0.0025, z).scale.set(0.86, 1.02, 1);
      const s = new THREE.Shape(); s.moveTo(0.032, 0.026); s.lineTo(0.034, -0.024); s.quadraticCurveTo(-0.02, -0.022, -0.06, -0.062); s.quadraticCurveTo(-0.112, -0.004, -0.085, 0.062); s.quadraticCurveTo(-0.045, 0.028, 0.032, 0.026); s.closePath();
      const q = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false, curveSegments: 14, steps: 1 }); q.translate(0, 0, -0.015); const p = q.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, p.getZ(i) * Math.max(0.05, Math.min(1, (x + 0.1) / 0.1))); } q.computeVertexNormals(); q.rotateY(-H); q.rotateZ(H * 2); q.rotateX(-H); add(q, st, 0, 0, -0.372);
      const ed = new THREE.CatmullRomCurve3([[0, -0.0625, -0.062], [0, -0.0915, -0.024], [0, -0.0985, 0.0], [0, -0.0945, 0.03], [0, -0.0875, 0.0605]].map(v => new THREE.Vector3(...v))); add(new THREE.TubeGeometry(ed, 20, 0.0032, 6), br, 0, 0, -0.372);
      add(box(0.014, 0.004, 0.03), br, 0, 0.004, -0.4015, H); break;
    }
    // (v75) csákány: egyenes fa nyél, kétvégű ívelt fej (hegyes csúcs + lapos véső)
    case 'pickaxe': {
      const st = mat('hmst', () => new THREE.MeshPhongMaterial({ color: 0x4a4e55, shininess: 110, specular: 0xb8c0cc })), br = mat('hmbr', () => new THREE.MeshPhongMaterial({ color: 0x8d949e, shininess: 140, specular: 0xffffff }));
      add(cyl(0.0125, 0.0145, 0.42, 14), Mt.wood, 0, 0, -0.17, -H).scale.set(0.85, 1, 1); add(sph(0.016, 14, 10), Mt.wood, 0, 0, 0.042).scale.set(0.9, 0.9, 0.7);
      for (const z of [0.02, 0.0, -0.02, -0.04]) add(new THREE.TorusGeometry(0.0142, 0.0018, 6, 16), mat('pkwr', () => new THREE.MeshLambertMaterial({ color: 0x2b3a52 })), 0, 0, z).scale.set(0.88, 1, 1);
      add(box(0.03, 0.034, 0.04), st, 0, 0, -0.365);
      for (const s of [-1, 1]) { const c2 = new THREE.CatmullRomCurve3([[0, 0, -0.365], [0, s * 0.05, -0.37], [0, s * 0.1, -0.355], [0, s * 0.145, -0.325]].map(q => new THREE.Vector3(...q))), q = new THREE.TubeGeometry(c2, 16, 0.0125, 8), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const k = ((i / 9) | 0) / 16, cp = c2.getPoint(Math.min(1, k)), sx = s > 0 ? 1 - k * 0.92 : 1 - k * 0.1, sz = s > 0 ? 1 - k * 0.92 : 1 - k * 0.75; p.setXYZ(i, cp.x + (p.getX(i) - cp.x) * sx, cp.y + (p.getY(i) - cp.y) * (1 - k * 0.6), cp.z + (p.getZ(i) - cp.z) * sz); } q.computeVertexNormals(); add(q, st); }
      add(sph(0.004, 8, 6), br, 0, 0.146, -0.324); add(box(0.026, 0.004, 0.006), br, 0, -0.147, -0.326); break;
    }
    case 'backpack': pack(add, g); break;
    case 'bigpack': {       // (v73) a 60 helyes: szélesebb, mélyebb, barna, hálózsákkal és plusz zsebekkel
      const q = new THREE.Group(), a2 = adder(q); pack(a2, q); const cv = mat('canvas'), cb = mat('canvasB', () => { const m = cv.clone(); m.color.setRGB(1.75, 0.95, 0.55); return m; });
      a2(box(0.1, 0.1, 0.03), cv, 0, -0.255, -0.19); a2(box(0.106, 0.03, 0.034), cv, 0, -0.205, -0.191); a2(box(0.02, 0.016, 0.006), brass(), 0, -0.215, -0.21);
      for (const s of [-1, 1]) { a2(box(0.03, 0.09, 0.075), cv, s * 0.152, -0.15, -0.05); a2(box(0.033, 0.02, 0.08), ph(0x4a2c18, 40, 0x332211), s * 0.1525, -0.105, -0.05); }
      q.traverse(o => { if (o.material === cv) o.material = cb; }); q.scale.set(1.22, 1, 1.26); g.add(q);
      const rl = mat('broll', () => new THREE.MeshLambertMaterial({ color: 0x35513a })); add(cyl(0.048, 0.048, 0.3, 18), rl, 0, -0.345, -0.235, 0, 0, H); for (const s of [-1, 1]) { add(cyl(0.05, 0.05, 0.016, 18), ph(0x4a2c18, 40, 0x332211), s * 0.085, -0.345, -0.235, 0, 0, H); add(cyl(0.02, 0.02, 0.003, 14), lam(0x223326), s * 0.1505, -0.345, -0.235, 0, 0, H); }
      break;
    }
    // (v73) nyersanyagok
    case 'plastic': {       // gyűrött, áttetsző-kék műanyag lap + kanna darab
      const m = mat('plst', () => new THREE.MeshPhongMaterial({ color: 0x3d7fb8, shininess: 120, specular: 0xcfe8ff, side: THREE.DoubleSide, flatShading: true })), w = mat('plsw', () => new THREE.MeshPhongMaterial({ color: 0xd9dfe2, shininess: 110, specular: 0xffffff }));
      const s = new THREE.PlaneGeometry(0.11, 0.13, 6, 7), p = s.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(i * 12.9) * 0.008 + Math.cos(p.getX(i) * 40) * 0.006); s.computeVertexNormals(); add(s, m, 0, 0, -0.04, -H);
      add(box(0.05, 0.018, 0.07), w, -0.012, 0.016, -0.05, 0.1, 0.5); add(cyl(0.015, 0.015, 0.018, 16), ph(0xa83226, 90, 0xffb0a0), 0.03, 0.016, -0.015); add(cyl(0.0165, 0.0165, 0.004, 16), w, 0.03, 0.0075, -0.015); break;
    }
    case 'sulfur': {        // sárga kristályok
      const m = mat('sulf', () => new THREE.MeshPhongMaterial({ color: 0xd9c21c, shininess: 70, specular: 0xffffaa, flatShading: true })), d = mat('sulfd', () => new THREE.MeshPhongMaterial({ color: 0xa88f14, shininess: 40, specular: 0x887722, flatShading: true }));
      add(new THREE.DodecahedronGeometry(0.032, 0), d, 0, -0.004, -0.04, 0.4, 0.3); for (const [x, y, z, r, a, b] of [[-0.018, 0.016, -0.05, 0.016, 0.5, 0.2], [0.016, 0.018, -0.034, 0.019, -0.4, 0.5], [0.004, 0.024, -0.062, 0.013, 0.2, -0.6], [0.026, -0.002, -0.056, 0.015, -0.9, 0.1], [-0.026, -0.002, -0.028, 0.016, 1.0, 0.4], [0, 0.01, -0.012, 0.014, 0.1, 0.9]]) { const g2 = new THREE.OctahedronGeometry(r, 0); g2.scale(0.8, 1.45, 0.8); add(g2, m, x, y, z, b, 0.3, a); } break;
    }
    case 'coal': {          // fekete, fénylő, szögletes darabok
      const m = mat('coal', () => new THREE.MeshPhongMaterial({ color: 0x17181b, shininess: 90, specular: 0x7c828c, flatShading: true }));
      for (const [x, y, z, r, s] of [[0, 0, -0.04, 0.036, 1], [-0.03, -0.006, -0.018, 0.02, 2], [0.03, -0.007, -0.056, 0.022, 3], [0.016, 0.02, -0.03, 0.018, 4]]) { const g2 = new THREE.IcosahedronGeometry(r, 1), p = g2.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.82 + 0.3 * Math.abs(Math.sin(Math.round(p.getX(i) * 900) * 1.7 + Math.round(p.getY(i) * 900) * 2.3 + Math.round(p.getZ(i) * 900) * 3.1 + s)); p.setXYZ(i, p.getX(i) * k * 1.1, p.getY(i) * k * 0.85, p.getZ(i) * k); } g2.computeVertexNormals(); add(g2, m, x, y, z); } break;
    }
    case 'powder': {        // kis szürke vászonzsák, a száján kilátszik a fekete por
      const m = mat('pwd', () => new THREE.MeshLambertMaterial({ map: D.canvasTex(64, 64, (x, w, h) => { x.fillStyle = '#8d8775'; x.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 3) { x.fillStyle = `rgba(40,34,22,${0.12 + Math.random() * 0.2})`; x.fillRect(i, 0, 1, h); x.fillRect(0, i, w, 1); } }, [2, 2]), side: THREE.DoubleSide }));
      add(new THREE.LatheGeometry([[0, -0.034], [0.026, -0.033], [0.036, -0.022], [0.037, -0.004], [0.03, 0.012], [0.024, 0.018], [0.029, 0.026]].map(([r, y]) => new THREE.Vector2(r, y)), 20), m, 0, 0, -0.04); add(new THREE.TorusGeometry(0.0255, 0.0026, 6, 20), lam(0x5a3d20), 0, 0.017, -0.04, H);
      add(sph(0.024, 14, 8), mat('pwdk', () => new THREE.MeshPhongMaterial({ color: 0x15161a, shininess: 25, specular: 0x444444, flatShading: true })), 0, 0.006, -0.04); add(new THREE.PlaneGeometry(0.04, 0.022), tagTex('POR', '#1b1c20', '#ffb43d'), 0, -0.012, -0.0025); break;
    }
    case 'bag': {
      const m = mat('sack', () => new THREE.MeshLambertMaterial({ map: D.canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#7d6a48'; x.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 4) { x.fillStyle = `rgba(50,38,20,${0.15 + Math.random() * 0.2})`; x.fillRect(i, 0, 1.5, h); x.fillRect(0, i, w, 1.5); } }, [3, 3]), side: THREE.DoubleSide }));
      const pts = [[0.0, -0.36], [0.09, -0.355], [0.13, -0.32], [0.145, -0.25], [0.135, -0.16], [0.095, -0.08], [0.05, -0.045], [0.042, -0.03], [0.06, 0.0], [0.07, 0.018]].map(([r, y]) => new THREE.Vector2(r, y));
      add(new THREE.LatheGeometry(pts, 22), m, 0, 0.02, -0.02); add(new THREE.TorusGeometry(0.045, 0.006, 8, 22), lam(0xb59a5c), 0, -0.015, -0.02, H); break;
    }
    case 'ammosg': return ammoBox(0x6a1a1a, 'SHOTGUN', '#e8d9b0', '#6a1a1a', (a, x, y, z) => { a(cyl(0.0078, 0.0078, 0.03, 10), ph(0x9a1c1c, 50), x, y, z); a(cyl(0.0081, 0.0081, 0.009, 10), brass(), x, y + 0.013, z); });
    case 'ammorif': return ammoBox(0x33452c, 'RIFLE', '#dfe3c8', '#2a3a22', (a, x, y, z) => { a(cyl(0.0055, 0.0055, 0.03, 10), brass(), x, y, z); a(new THREE.ConeGeometry(0.0045, 0.02, 10), copper(), x, y + 0.025, z); });
    case 'ammorev': return ammoBox(0x2a3550, 'PISZTOLY', '#e6e0cc', '#22304a', (a, x, y, z) => { a(cyl(0.0055, 0.0055, 0.02, 10), brass(), x, y - 0.004, z); a(sph(0.0052, 10, 6), ph(0x7a7d82, 80), x, y + 0.006, z); });
    // (v79) SURVIVAL nyersanyagok, alkatrészek, kaja
    case 'stone': case 'oreiron': case 'oresulf': {
      const base = mat('stn', () => new THREE.MeshLambertMaterial({ color: 0x86827a, flatShading: true })), sp = k === 'oreiron' ? mat('orI', () => new THREE.MeshLambertMaterial({ color: 0xa0522a, flatShading: true })) : k === 'oresulf' ? mat('orS', () => new THREE.MeshLambertMaterial({ color: 0xd8c020, flatShading: true })) : null;
      add(new THREE.DodecahedronGeometry(0.04, 0), base, 0, 0, -0.04, 0.3, 0.5).scale.set(1, 0.75, 1.1); add(new THREE.DodecahedronGeometry(0.024, 0), base, 0.03, -0.006, -0.02, 0.8, 0.1);
      if (sp) for (const [x, y, z] of [[0.012, 0.024, -0.05], [-0.022, 0.012, -0.03], [0.026, 0.008, -0.06], [-0.01, 0.02, -0.018]]) add(new THREE.OctahedronGeometry(0.011, 0), sp, x, y, z, x * 40, y * 30); break;
    }
    case 'sawdust': { add(new THREE.LatheGeometry([[0, -0.03], [0.03, -0.03], [0.036, -0.012], [0.03, 0.01], [0.012, 0.022], [0.016, 0.03]].map(([r, y]) => new THREE.Vector2(r, y)), 16), mat('swd', () => new THREE.MeshLambertMaterial({ color: 0xa8865a, side: THREE.DoubleSide })), 0, 0, -0.04); add(sph(0.026, 12, 8), mat('swd2', () => new THREE.MeshLambertMaterial({ color: 0xd9b884, flatShading: true })), 0, 0.012, -0.04).scale.set(1, 0.55, 1); add(new THREE.PlaneGeometry(0.036, 0.02), tagTex('POR', '#d9c4a0', '#5a3a1a'), 0, -0.01, -0.0045); break; }
    case 'leaves': { const m = mat('lvs', () => new THREE.MeshLambertMaterial({ color: 0x3f7a2a, side: THREE.DoubleSide })), m2 = mat('lvs2', () => new THREE.MeshLambertMaterial({ color: 0x5a9634, side: THREE.DoubleSide })); for (let i = 0; i < 5; i++) { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.03, 0.04, 0, 0.09); s.quadraticCurveTo(-0.03, 0.04, 0, 0); add(new THREE.ShapeGeometry(s, 6), i % 2 ? m : m2, (i - 2) * 0.012, 0.002 * i, -0.02, -H + 0.1 * i, 0, (i - 2) * 0.45); } break; }
    case 'twig': { const m = mat('twg', () => new THREE.MeshLambertMaterial({ color: 0x8a6a3c })); const c2 = new THREE.CatmullRomCurve3([[0, 0, 0.04], [0.015, 0.01, -0.06], [-0.01, 0.02, -0.16], [0.02, 0.035, -0.26]].map(q => new THREE.Vector3(...q))); add(new THREE.TubeGeometry(c2, 20, 0.006, 6), m); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.006, 0.012, -0.1], [0.04, 0.03, -0.14], [0.06, 0.06, -0.15]].map(q => new THREE.Vector3(...q))), 8, 0.0035, 5), m); add(sph(0.012, 8, 6), mat('lvs', () => new THREE.MeshLambertMaterial({ color: 0x3f7a2a, side: THREE.DoubleSide })), 0.06, 0.062, -0.15).scale.set(1, 0.4, 1.6); break; }
    case 'berry': { const m = mat('bry', () => new THREE.MeshPhongMaterial({ color: 0xa3141e, shininess: 90, specular: 0xff9090 })); for (const [x, y, z] of [[0, 0, -0.03], [0.016, 0.004, -0.024], [-0.014, 0.006, -0.036], [0.004, 0.016, -0.034], [0.008, -0.006, -0.046]]) add(sph(0.011, 10, 8), m, x, y, z); add(cyl(0.0015, 0.0015, 0.03, 4), lam(0x5a4a20), 0.002, 0.026, -0.03, 0.4); break; }
    case 'ironbar': { const m = ph(0x6b6f76, 90, 0x9aa0aa); add(box(0.018, 0.008, 0.32), m, 0, 0, -0.12); add(box(0.018, 0.008, 0.32), m, 0, 0.01, -0.13, 0, 0.06); break; }
    case 'ironrod': { const m = ph(0x5d6168, 100, 0xaab0b8); for (const x of [-0.008, 0.008]) add(cyl(0.004, 0.004, 0.34, 8), m, x, 0, -0.13, -H); break; }
    case 'magnet': { const m = ph(0xb02020, 70, 0xff8888), s = new THREE.Shape(); s.absarc(0, 0, 0.035, 0, PI, false); s.lineTo(-0.02, -0.03); s.lineTo(-0.02, 0); s.absarc(0, 0, 0.02, PI, 0, true); s.lineTo(0.02, -0.03); s.lineTo(0.035, -0.03); s.closePath(); add(new THREE.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: false }), m, 0, 0.01, -0.04, -H); for (const x of [-0.0275, 0.0275]) add(box(0.016, 0.012, 0.017), ph(0xc8ccd2, 110), x, 0.0, -0.068); break; }
    case 'calc': { add(box(0.07, 0.012, 0.1), lam(0x2a2d33), 0, 0, -0.05); add(box(0.056, 0.002, 0.022), mat('lcd', () => new THREE.MeshBasicMaterial({ color: 0x8fb08a })), 0, 0.007, -0.082); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) add(box(0.01, 0.003, 0.009), lam(j === 3 ? 0xc86a20 : 0x8a8e96), -0.021 + j * 0.014, 0.007, -0.06 + i * 0.014); break; }
    case 'semiauto': { const m = ph(0x2c2f34, 90, 0x888888); add(box(0.03, 0.04, 0.13), m, 0, 0, -0.06); add(box(0.034, 0.01, 0.06), ph(0x9aa0aa, 120), 0, 0.024, -0.08); add(cyl(0.006, 0.006, 0.06, 10), ph(0x9aa0aa, 120), 0.012, 0.01, -0.13, -H); add(new THREE.TorusGeometry(0.008, 0.002, 6, 12), ph(0x9aa0aa, 120), 0, -0.022, -0.03); break; }
    case 'accu': { add(box(0.09, 0.07, 0.06), lam(0x1d2024), 0, 0, -0.04); add(box(0.092, 0.01, 0.062), lam(0x3a3e44), 0, 0.04, -0.04); for (const [x, c] of [[-0.028, 0xb02020], [0.028, 0x202020]]) add(cyl(0.007, 0.007, 0.012, 10), lam(c), x, 0.05, -0.04); add(new THREE.PlaneGeometry(0.06, 0.03), tagTex('12V', '#e8d020', '#1d2024'), 0, 0, -0.0095); break; }
    case 'battery': { add(cyl(0.012, 0.012, 0.05, 14), ph(0x1d6a3a, 80), 0, 0, -0.03, -H); add(cyl(0.012, 0.012, 0.012, 14), ph(0x202020, 60), 0, 0, -0.0115, -H); add(cyl(0.004, 0.004, 0.004, 8), ph(0xc8ccd2, 120), 0, 0, -0.057, -H); break; }
    case 'pbarrel': { const m = ph(0x2a2d32, 110, 0x9aa0aa); add(cyl(0.008, 0.009, 0.13, 16), m, 0, 0, -0.06, -H); add(cyl(0.0045, 0.0045, 0.132, 10, true), lam(0x050505), 0, 0, -0.06, -H); break; }
    case 'gas': { add(box(0.07, 0.1, 0.04), ph(0xb01c14, 60), 0, 0, -0.03); add(cyl(0.008, 0.01, 0.024, 10), lam(0x202020), 0.022, 0.06, -0.03); add(box(0.012, 0.03, 0.03), lam(0x202020), -0.02, 0.06, -0.03); add(new THREE.PlaneGeometry(0.05, 0.03), tagTex('BENZIN', '#e8d020', '#2a1a10'), 0, 0, -0.0095); break; }
    case 'paper': { const m = mat('ppr', () => new THREE.MeshLambertMaterial({ color: 0xeeeadf, side: THREE.DoubleSide })); for (let i = 0; i < 4; i++) add(box(0.07, 0.0015, 0.095), m, 0.002 * i, i * 0.0018, -0.05, 0, 0.06 * i); break; }
    case 'can': case 'fruitcan': { const f = k === 'fruitcan'; add(cyl(0.028, 0.028, 0.07, 18), ph(0xb8bcc2, 110, 0xffffff), 0, 0, -0.03); add(cyl(0.0285, 0.0285, 0.05, 18, true), tagTex(f ? 'GYÜMÖLCS' : 'KONZERV', f ? '#d8402a' : '#2a5a8a', '#ffffff'), 0, 0, -0.03); break; }
    case 'stoneaxe': case 'stonepick': case 'woodaxe': case 'woodpick': {      // (v85) sokkal részletesebb: görbe nyél, bőr markolat, faragott / pattintott fej, keresztbe kötözve
      const wd = k === 'woodaxe' || k === 'woodpick', w = mat('saw', () => new THREE.MeshPhongMaterial({ map: grain(), color: 0x9a7444, shininess: 20, specular: 0x221a10 })), wk = mat('sawk', () => new THREE.MeshLambertMaterial({ color: 0x6e4e2a }));
      const s = wd ? mat('saw2', () => new THREE.MeshPhongMaterial({ map: grain(), color: 0x7a5530, shininess: 15, specular: 0x1a1208 })) : mat('sas', () => new THREE.MeshPhongMaterial({ color: 0x77736a, flatShading: true, shininess: 40, specular: 0x555555 }));
      const ed = wd ? lam(0xb08a58) : mat('sae', () => new THREE.MeshPhongMaterial({ color: 0xa8a49a, flatShading: true, shininess: 70, specular: 0x999999 })), r = mat('sar', () => new THREE.MeshLambertMaterial({ color: 0x8a6438 })), r2 = lam(0x5a3a1e);
      // nyél: 3 kissé eltérő szögű darab (enyhén ívelt), a végén gomb
      add(cyl(0.0135, 0.0155, 0.17, 9), w, 0, 0.002, -0.035, -H + 0.04); add(cyl(0.0125, 0.0135, 0.17, 9), w, 0, 0, -0.2, -H); add(cyl(0.012, 0.0125, 0.12, 9), w, 0, -0.003, -0.34, -H - 0.04);
      add(sph(0.018, 9, 7), wk, 0, 0.004, 0.055).scale.set(1, 1, 0.8);
      // bőr markolat: körbetekert szalag
      for (let i = 0; i < 7; i++) add(new THREE.TorusGeometry(0.0158, 0.0036, 5, 12), r2, 0, 0.001, 0.02 - i * 0.017, 0, 0, i * 0.3);
      if (k === 'stoneaxe' || k === 'woodaxe') {
        // fej: ék alakú penge (a hátul vastag, előre / lefelé élesedik) + él
        const sh = new THREE.Shape(); sh.moveTo(-0.02, 0.012); sh.lineTo(0.026, 0.014); sh.quadraticCurveTo(0.03, -0.05, 0.05, -0.105); sh.lineTo(-0.045, -0.105); sh.quadraticCurveTo(-0.03, -0.05, -0.02, 0.012);
        const e = new THREE.ExtrudeGeometry(sh, { depth: wd ? 0.026 : 0.022, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.004, bevelSegments: 2, curveSegments: 6 }); e.translate(0, 0, -0.012); { const p = e.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), f = 0.35 + 0.65 * Math.min(1, Math.max(0, (y + 0.105) / 0.11)); p.setZ(i, p.getZ(i) * f); } e.computeVertexNormals(); }
        const hd = add(e, s, 0, 0.0, -0.385, 0, H, 0); if (!wd) hd.scale.set(1.05, 1, 1.15);
        add(box(0.004, 0.012, 0.09), ed, 0, -0.1, -0.385).scale.set(wd ? 3 : 2, 1, 1);      // az él (világosabb)
        add(box(0.03, 0.03, 0.04), s, 0, 0.022, -0.385);      // a fej háta a nyél fölött
      } else {
        // csákány: két ívelt hegy, középen kötés
        for (const sd of [-1, 1]) { const c = add(new THREE.ConeGeometry(0.02, 0.13, wd ? 5 : 7), s, 0, sd * 0.066, -0.372, sd > 0 ? -0.18 : PI + 0.18); c.scale.set(wd ? 1.1 : 0.9, 1, 0.8); add(new THREE.ConeGeometry(0.008, 0.03, 5), ed, 0, sd * 0.125, -0.372 + 0.012, sd > 0 ? -0.18 : PI + 0.18); }
        add(box(0.032, 0.05, 0.036), s, 0, 0, -0.372);
      }
      // keresztbe kötözés (bőrszíj) a fej alatt / fölött
      for (const [y, rz] of [[0.012, 0.6], [0.012, -0.6], [-0.012, 0.6], [-0.012, -0.6]]) add(box(0.034, 0.005, 0.006), r, 0, y, -0.385, 0, 0, rz);
      for (const z of [-0.348, -0.418]) add(new THREE.TorusGeometry(0.0145, 0.0035, 5, 12), r, 0, 0, z); break;
    }
    // ---- (v85) új survival tárgyak ----
    case 'idol': {      // kő totem: talapzat, test, fej, világító zöld szemek
      const st = mat('idS', () => new THREE.MeshPhongMaterial({ color: 0x6f6a5e, flatShading: true, shininess: 25 })), dk = lam(0x3a362e), gm = mat('idG', () => new THREE.MeshBasicMaterial({ color: 0x46ff7a }));
      add(box(0.12, 0.03, 0.12), dk, 0, -0.06, -0.08); add(cyl(0.035, 0.045, 0.1, 7), st, 0, -0.005, -0.08); add(new THREE.DodecahedronGeometry(0.045, 0), st, 0, 0.075, -0.08).scale.set(1, 1.2, 0.9);
      for (const x of [-0.016, 0.016]) add(sph(0.008, 8, 6), gm, x, 0.082, -0.04); add(box(0.03, 0.006, 0.01), dk, 0, 0.055, -0.042); for (const x of [-0.05, 0.05]) add(box(0.012, 0.05, 0.02), st, x, 0.01, -0.08, 0, 0, x > 0 ? -0.4 : 0.4); break;
    }
    case 'chest': { const w = lam(0x8a5e34), d = lam(0x4a3420), m = ph(0x8a8a80, 80); add(box(0.2, 0.09, 0.12), w, 0, -0.02, -0.07); add(box(0.205, 0.035, 0.125), d, 0, 0.04, -0.07); for (const x of [-0.08, 0.08]) add(box(0.012, 0.13, 0.13), m, x, 0, -0.07); add(box(0.025, 0.025, 0.008), ph(0xc9a030, 90), 0, 0.02, -0.003); break; }
    case 'furn': { const st = mat('fuS', () => new THREE.MeshLambertMaterial({ color: 0x7a7468, flatShading: true })), fi = mat('fuF', () => new THREE.MeshBasicMaterial({ color: 0xff7a20 })); add(box(0.14, 0.13, 0.12), st, 0, -0.01, -0.07); add(box(0.05, 0.08, 0.05), st, 0.03, 0.09, -0.09); add(box(0.07, 0.04, 0.005), fi, 0, -0.03, -0.008); break; }
    case 'iboard': { add(box(0.24, 0.15, 0.012), lam(0x1b1f1d), 0, 0, -0.06); add(box(0.25, 0.01, 0.02), ph(0x8b939a, 90), 0, 0.078, -0.06); add(box(0.25, 0.01, 0.02), ph(0x8b939a, 90), 0, -0.078, -0.06); for (let i = 0; i < 6; i++) add(box(0.03, 0.03, 0.002), lam(0x46533a), -0.075 + (i % 3) * 0.075, i < 3 ? 0.03 : -0.03, -0.053); break; }
    case 'mirror': { add(box(0.16, 0.22, 0.014), lam(0x6b4a2b), 0, 0, -0.06); add(box(0.135, 0.195, 0.002), ph(0xd8e2ea, 200, 0xffffff), 0, 0, -0.052); break; }
    case 'torch': { add(cyl(0.012, 0.015, 0.34, 8), lam(0x6a4a28), 0, 0, -0.1, -H); add(cyl(0.022, 0.017, 0.07, 8), lam(0x3a2a18), 0, 0, -0.29, -H); add(new THREE.ConeGeometry(0.022, 0.07, 8), mat('toF', () => new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: 0.85 })), 0, 0, -0.36, -H); break; }
    case 'saw': {      // kézi fűrész: fa nyél, fogazott lap
      const bl = ph(0xb8bcc2, 120, 0xffffff), hd = lam(0x7a4e26); add(box(0.024, 0.08, 0.1), hd, 0, 0.0, 0.02); add(box(0.026, 0.03, 0.06), lam(0x5a3818), 0, 0.03, 0.0);
      const sh = new THREE.Shape(); sh.moveTo(0, 0.04); sh.lineTo(-0.36, 0.02); sh.lineTo(-0.36, -0.035); for (let i = 0; i <= 18; i++) sh.lineTo(-0.36 + i * 0.02, i % 2 ? -0.05 : -0.04); sh.lineTo(0, -0.04); sh.closePath();
      add(new THREE.ShapeGeometry(sh), mat('sawB', () => new THREE.MeshPhongMaterial({ color: 0xb8bcc2, shininess: 120, specular: 0xffffff, side: THREE.DoubleSide })), 0, 0.0, -0.04, 0, H, 0); add(box(0.004, 0.01, 0.36), bl, 0, 0.035, -0.22); break;
    }
    case 'spearw': case 'spears': case 'speari': {      // lándzsa: hosszú nyél, hegy (fa: kihegyezett, kő: pattintott, vas: kovácsolt), kötés
      const w = mat('spW', () => new THREE.MeshPhongMaterial({ map: grain(), color: 0x9a7444, shininess: 20, specular: 0x221a10 })), r = lam(0x5a3a1e);
      add(cyl(0.014, 0.016, 1.55, 9), w, 0, 0, -0.3, -H); add(sph(0.017, 8, 6), lam(0x6e4e2a), 0, 0, 0.475);
      for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(0.017, 0.0035, 5, 12), r, 0, 0, 0.07 - i * 0.02);
      if (k === 'spearw') { add(new THREE.ConeGeometry(0.0145, 0.16, 9), lam(0xb88a58), 0, 0, -1.155, -H); add(cyl(0.0146, 0.0146, 0.02, 9), lam(0x2a1a0e), 0, 0, -1.07, -H); }
      else if (k === 'spears') { const t = add(new THREE.OctahedronGeometry(0.05, 0), mat('spS', () => new THREE.MeshPhongMaterial({ color: 0x77736a, flatShading: true, shininess: 50 })), 0, 0, -1.15); t.scale.set(0.35, 0.6, 2.0); for (const z of [-1.07, -1.09]) add(new THREE.TorusGeometry(0.017, 0.004, 5, 12), lam(0x8a6438), 0, 0, z); }
      else { const t = add(new THREE.ConeGeometry(0.028, 0.2, 4), ph(0x9aa0a6, 120, 0xffffff), 0, 0, -1.17, -H, H / 2); t.scale.set(1, 1, 0.35); add(cyl(0.02, 0.017, 0.06, 10), ph(0x5a5e62, 90), 0, 0, -1.06, -H); }
      break;
    }
    case 'xbow': {      // számszeríj: tus, íj (2 ág), húr, kengyel, ravasz
      const w = mat('xbW', () => new THREE.MeshPhongMaterial({ map: grain(), color: 0x8a6238, shininess: 25, specular: 0x221a10 })), lb = lam(0x4a3420), st = ph(0x8a9098, 100, 0xaaaaaa), sm = mat('xbS', () => new THREE.LineBasicMaterial({ color: 0xd8d0c0 }));
      add(box(0.04, 0.05, 0.58), w, 0, 0.01, -0.17); add(box(0.035, 0.07, 0.14), w, 0, -0.04, 0.12); add(box(0.024, 0.06, 0.03), w, 0, -0.05, -0.02, 0.3, 0, 0);
      add(box(0.01, 0.006, 0.5), st, 0, 0.037, -0.2);      // a nyíl vájata
      for (const sd of [-1, 1]) { add(box(0.3, 0.022, 0.02), lb, sd * 0.15, 0.02, -0.44 + 0.04, 0, -sd * 0.28, 0); add(box(0.02, 0.025, 0.025), st, sd * 0.29, 0.02, -0.33); }
      { const g2 = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.29, 0.03, -0.33), new THREE.Vector3(0, 0.04, -0.1), new THREE.Vector3(0.29, 0.03, -0.33)]); const l = new THREE.Line(g2, sm); g.add(l); }
      add(new THREE.TorusGeometry(0.03, 0.005, 6, 14, PI), st, 0, 0.02, -0.47, H, 0, 0); add(box(0.006, 0.025, 0.01), st, 0, -0.025, 0.02); add(box(0.028, 0.02, 0.03), st, 0, 0.04, -0.1); break;
    }
    case 'arrow': { add(cyl(0.0045, 0.0045, 0.48, 6), lam(0xa88458), 0, 0, -0.12, -H); add(new THREE.ConeGeometry(0.011, 0.04, 5), mat('arS', () => new THREE.MeshPhongMaterial({ color: 0x6e6a62, flatShading: true })), 0, 0, -0.38, -H); for (let i = 0; i < 3; i++) add(box(0.0015, 0.016, 0.05), lam(0xd8d0c0), Math.cos(i * 2.1) * 0.006, Math.sin(i * 2.1) * 0.006, 0.09, 0, 0, i * 2.1); break; }
    case 'molotov': { const gl = mat('moG', () => new THREE.MeshPhongMaterial({ color: 0x5a7a3a, transparent: true, opacity: 0.7, shininess: 120, specular: 0xffffff })); add(cyl(0.032, 0.034, 0.12, 14), gl, 0, 0, -0.06); add(cyl(0.012, 0.03, 0.04, 12), gl, 0, 0.08, -0.06); add(cyl(0.012, 0.012, 0.03, 10), gl, 0, 0.11, -0.06); add(cyl(0.028, 0.028, 0.07, 12), lam(0x8a6a3a), 0, -0.01, -0.06); const rag = add(box(0.02, 0.07, 0.012), lam(0xc8b89a), 0.005, 0.15, -0.06, 0, 0, 0.3); rag.name = 'rag'; break; }
    case 'helmw': case 'helmi': { const iron = k === 'helmi', m = iron ? ph(0x7a8088, 110, 0xaaaaaa) : mat('hwW', () => new THREE.MeshPhongMaterial({ map: grain(), color: 0x9a7444, shininess: 20 })); add(new THREE.SphereGeometry(0.11, 16, 10, 0, PI * 2, 0, H), m, 0, -0.02, -0.08); add(cyl(0.118, 0.118, 0.012, 18), m, 0, -0.02, -0.08); if (iron) { add(box(0.02, 0.1, 0.012), m, 0, 0.0, -0.19); add(box(0.012, 0.02, 0.21), ph(0x5a5e62, 90), 0, 0.09, -0.08); } else for (let i = 0; i < 5; i++) add(box(0.006, 0.1, 0.004), lam(0x5a3a1e), Math.cos(i * 0.6 - 1.2) * 0.1, 0.03, -0.08 + Math.sin(i * 0.6 - 1.2) * 0.1, 0, -(i * 0.6 - 1.2) + H, 0); break; }
    case 'vestw': case 'vesti': { const iron = k === 'vesti', fab = lam(iron ? 0x2e3a2a : 0x7a5a36), pl = iron ? ph(0x6a7078, 110, 0x999999) : mat('vwW', () => new THREE.MeshPhongMaterial({ map: grain(), color: 0x8a6438, shininess: 20 })); add(box(0.3, 0.34, 0.05), fab, 0, -0.04, -0.06); for (const x of [-0.1, 0.1]) add(box(0.07, 0.06, 0.05), fab, x, 0.15, -0.06); if (iron) { add(box(0.2, 0.18, 0.012), pl, 0, -0.01, -0.032); for (const y of [-0.12, -0.16]) add(box(0.28, 0.025, 0.054), lam(0x1e261c), 0, y, -0.06); } else for (let i = 0; i < 4; i++) add(box(0.26, 0.07, 0.014), pl, 0, 0.08 - i * 0.075, -0.03); break; }
    case 'shovel': { const w = mat('shW', () => new THREE.MeshPhongMaterial({ map: grain(), color: 0x9a7444, shininess: 20 })); add(cyl(0.013, 0.014, 0.7, 8), w, 0, 0, -0.18, -H); add(box(0.09, 0.02, 0.03), w, 0, 0, 0.17); const b = add(new THREE.CylinderGeometry(0.075, 0.075, 0.18, 12, 1, true, -0.8, 1.6), mat('shB', () => new THREE.MeshPhongMaterial({ color: 0x7a7e84, shininess: 90, specular: 0x999999, side: THREE.DoubleSide })), 0, -0.05, -0.6, -H); b.scale.set(1, 1, 0.5); add(cyl(0.017, 0.015, 0.06, 10), ph(0x5a5e62, 90), 0, 0, -0.52, -H); break; }
    case 'sand': { add(new THREE.ConeGeometry(0.07, 0.06, 10), lam(0xd8c08a), 0, -0.01, -0.06); for (let i = 0; i < 5; i++) add(sph(0.012, 5, 4), lam(0xc8ae78), Math.cos(i * 1.3) * 0.05, -0.035, -0.06 + Math.sin(i * 1.3) * 0.05); break; }
    case 'glass': { add(box(0.12, 0.16, 0.008), mat('glP', () => new THREE.MeshPhongMaterial({ color: 0xb8e0e8, transparent: true, opacity: 0.45, shininess: 160, specular: 0xffffff })), 0, 0, -0.06); add(box(0.124, 0.006, 0.01), lam(0x8ab0b8), 0, 0.08, -0.06); break; }
    case 'c4': {      // (v81) szürke gyurma téglák szalaggal, kis kijelző és drótok
      const cl = mat('c4c', () => new THREE.MeshLambertMaterial({ color: 0xcfc7ad })), tp = mat('c4t', () => new THREE.MeshLambertMaterial({ color: 0x2c3a2a })), sc = mat('c4s', () => new THREE.MeshBasicMaterial({ color: 0x3aff6a }));
      for (const x of [-0.032, 0.032]) add(box(0.06, 0.04, 0.13), cl, x, 0, -0.07); for (const z of [-0.03, -0.11]) add(box(0.13, 0.044, 0.018), tp, 0, 0, z);
      add(box(0.05, 0.012, 0.035), ph(0x1a1a1a, 40), 0, 0.027, -0.07); add(box(0.034, 0.002, 0.02), sc, 0, 0.034, -0.07);
      for (const [c, x] of [[0xc02020, -0.012], [0x2040c0, 0.012]]) add(cyl(0.0025, 0.0025, 0.06, 6), lam(c), x, 0.03, -0.03, H); break;
    }
    case 'wbench': {      // (v84) a megszokott (labor) barkácsasztal kicsiben: lerakva ugyanaz a nagy asztal lesz
      const s = 0.2, P = (w, h, d, x, y, z, m) => add(box(w * s, h * s, d * s), m, x * s, y * s - 0.08, -z * s - 0.01);
      const wd = mat('wbw', () => new THREE.MeshLambertMaterial({ color: 0x6b4a2b })), bd = mat('wbb', () => new THREE.MeshLambertMaterial({ color: 0x3a4540 })), dk = mat('wbk', () => new THREE.MeshLambertMaterial({ color: 0x1b1f1d })), gr = mat('wbg', () => new THREE.MeshLambertMaterial({ color: 0x2d6b43 })), ye = mat('wby', () => new THREE.MeshLambertMaterial({ color: 0xc9971a }));
      P(1.7, 0.09, 0.78, 0, 0.51, 0.41, wd); P(1.5, 0.012, 0.6, 0, 0.562, 0.41, Mt.steel); for (const x of [-0.78, 0.78]) for (const z of [0.08, 0.74]) P(0.08, 0.465, 0.08, x, 0.2325, z, bd); P(1.6, 0.04, 0.66, 0, 0.1, 0.41, bd);
      P(0.5, 0.24, 0.4, -0.45, 0.24, 0.4, gr); P(0.34, 0.17, 0.3, 0.45, 0.205, 0.4, ye); P(1.5, 1.06, 0.06, 0, 1.32, 0.05, dk); P(1.56, 0.06, 0.1, 0, 1.87, 0.06, ye); P(1.56, 0.06, 0.1, 0, 0.78, 0.06, ye); break;
    }
    case 'laser': {
      add(cyl(0.011, 0.011, 0.13, 18), ph(0x17191d, 100, 0x888888), 0, 0, -0.035, -H); add(cyl(0.0122, 0.0122, 0.014, 18), ph(0x8a1c1c, 90, 0xff8888), 0, 0, -0.098, -H); add(cyl(0.0122, 0.0122, 0.01, 18), Mt.steel, 0, 0, 0.03, -H);
      add(cyl(0.004, 0.004, 0.003, 10), ph(0xc02020, 60), 0, 0.0115, -0.06); add(new THREE.CircleGeometry(0.005, 12), mat('lzl', () => new THREE.MeshBasicMaterial({ color: 0xff3030 })), 0, 0, -0.1056, 0, PI); break;
    }
  }
  return g;
}
// hát / csukló tapasz: fekete, bordázott mandzsetta csatokkal (a bal alkaron); az origó a közepe, z = az alkar iránya
function cuff(add) {
  const m = ph(0x101113, 35, 0x333333), v = lam(0x1d1f22), s = ph(0x50555c, 100, 0xaaaaaa);
  add(new THREE.CylinderGeometry(0.047, 0.051, 0.1, 26, 1, true), mat('cuffm', () => new THREE.MeshPhongMaterial({ color: 0x101113, shininess: 35, specular: 0x333333, side: THREE.DoubleSide })), 0, 0, 0, H);
  for (const z of [-0.05, 0.05]) add(new THREE.TorusGeometry(z < 0 ? 0.047 : 0.051, 0.0045, 8, 28), m, 0, 0, z);
  for (const z of [-0.022, 0.02]) { add(new THREE.TorusGeometry(0.05, 0.0062, 6, 28), v, 0, 0, z); add(box(0.02, 0.008, 0.016), s, 0, 0.0545, z); add(box(0.012, 0.0085, 0.009), m, 0, 0.0546, z); }
  add(box(0.05, 0.008, 0.07), v, 0, 0.051, 0); for (let i = 0; i < 4; i++) add(box(0.042, 0.003, 0.006), m, 0, 0.0565, -0.026 + i * 0.0175);
}
// háti táska: az origó a felső fogófül; a száj fent nyitva; +z = a hát felőli oldal (pántok), -z = az elülső zsebek
export const PACK_MOUTH = new THREE.Vector3(0, -0.05, -0.05);
function pack(add, g) {
  const cv = mat('canvas', () => new THREE.MeshLambertMaterial({ map: D.canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#4b5138'; x.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 3) { x.fillStyle = `rgba(20,24,12,${0.12 + Math.random() * 0.16})`; x.fillRect(i, 0, 1, h); x.fillRect(0, i, w, 1); } for (let i = 0; i < 24; i++) { x.fillStyle = `rgba(30,26,14,${Math.random() * 0.2})`; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 3 + Math.random() * 12, 0, 7); x.fill(); } }, [2, 2]), side: THREE.DoubleSide }));
  const le = ph(0x4a2c18, 40, 0x332211), bl = mat('packin', () => new THREE.MeshBasicMaterial({ color: 0x0a0b08, side: THREE.DoubleSide })), br = brass();
  // test: felül nyitott, lekerekített zsák
  const ring = (y, sx, sz) => { const a = []; for (let i = 0; i < 24; i++) { const t = i / 24 * PI * 2, c = Math.cos(t), s = Math.sin(t); a.push([Math.sign(c) * Math.pow(Math.abs(c), 0.55) * sx, y, Math.sign(s) * Math.pow(Math.abs(s), 0.55) * sz - 0.05]); } return a; };
  const R = [ring(-0.37, 0.085, 0.05), ring(-0.365, 0.12, 0.08), ring(-0.33, 0.135, 0.09), ring(-0.2, 0.138, 0.094), ring(-0.08, 0.128, 0.088), ring(-0.04, 0.132, 0.092), ring(-0.032, 0.126, 0.086), ring(-0.05, 0.118, 0.079), ring(-0.1, 0.116, 0.078)];
  const pos = [], uv = [], ix = []; R.forEach((r, j) => { for (let i = 0; i <= 24; i++) { const p = r[i % 24]; pos.push(...p); uv.push(i / 6, j * 0.4); } });
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < 24; i++) { const a = j * 25 + i, b = a + 1, c = a + 25, d = c + 1; ix.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix); geo.computeVertexNormals(); add(geo, cv);
  add(box(0.22, 0.004, 0.14), bl, 0, -0.1, -0.05); add(box(0.2, 0.02, 0.11), cv, 0, -0.366, -0.05);
  // elülső zseb, oldalzsebek, bőr pántok, csatok
  add(box(0.17, 0.15, 0.045), cv, 0, -0.245, -0.158); add(box(0.176, 0.045, 0.05), cv, 0, -0.168, -0.159); for (const x of [-0.05, 0.05]) { add(box(0.016, 0.1, 0.004), le, x, -0.2, -0.1855); add(box(0.022, 0.018, 0.006), br, x, -0.235, -0.187); add(box(0.016, 0.26, 0.004), le, x, -0.19, -0.1462); }
  for (const s of [-1, 1]) add(box(0.035, 0.13, 0.09), cv, s * 0.15, -0.28, -0.05);
  // hátpántok a +z oldalon + fogófül
  for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.05, -0.05, 0.035), new THREE.Vector3(s * 0.085, -0.09, 0.1), new THREE.Vector3(s * 0.095, -0.2, 0.115), new THREE.Vector3(s * 0.09, -0.32, 0.04)]); const t = new THREE.TubeGeometry(c, 18, 0.012, 6); add(t, le); }
  add(new THREE.TorusGeometry(0.028, 0.006, 8, 18, PI), le, 0, -0.035, 0.035);
  void g;
}
