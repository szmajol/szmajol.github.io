// ============================================================
//  (v67) TITKOS LABOR – 112 x 96 m (3-szor akkora, mint a LABOR pálya), nagyon sötét
//  A LABOR pálya anyagaiból és bútoraiból épül (a labmap.js adja át a segédeket).
//  Bejárat: a keleti fal (x = 112), z = 14 – a SAND BOX NPC termének titkos ajtaja.
//   A sor  z 0-12:  ORVOSI | SZERVER | BIZTONSÁG | VEGYI 1 | ZSILIP
//   B sor  z 16-44: RAKTÁR (magas) | TARTÁLY CSARNOK (magas) | BIO LABOR | KETRECEK
//   C sor  z 48-68: KAZÁNHÁZ | CELLÁK | NAGY VEGYI LABOR | HULLAHÁZ
//   D sor  z 72-96: HÁLÓTEREM | MŰTŐK | KLÓN CSARNOK (magas) | IRODÁK
//   (v75) E sor  z 100-128: ÖNTÖDE (vas roncsok) | SZELLŐZŐ CSARNOK (magas) | KARANTÉN
//   folyosók: z 12-16, 44-48, 68-72 és x 28-32, 80-84 (B sor), 52-56 (C sor)
// ============================================================
import * as THREE from 'three';

export const BIG = { X: 112, Z: 128, DOOR_Z: 14, DOOR_W: 1.5, DOOR_H: 2.6 };      // (v75) 96 -> 128: új E sor

export function buildBigLab(H) {
  const { K, M, W2, plate, warn, writing, alarmL, flask, broken, labBench, fumeHood, bottleShelf, chair, desk, bed, ivStand, curtainRail, curtain, lockers, serverRack, specimenTank, steelTank, capTank, pipe, crateStack, bodyBag, bunk, table } = H;
  const { box, col, mesh, cyl, item, frame, decal, wallPlane, wall, slab, lamp, glow, addSpawn, R } = K;
  const G = 0, U = 3.6, TOP = 7.4, X = BIG.X, Z = BIG.Z;
  const hole = (c, w = 1.4, h = 2.4) => ({ c, w, h, y: 0 });

  // ================= PADLÓ, MENNYEZET =================
  col(-0.5, -0.5, -0.5, X + 0.5, 0, Z + 0.5);
  const fl = (x0, z0, x1, z1, m) => { const nx = Math.ceil((x1 - x0) / 16), nz = Math.ceil((z1 - z0) / 14); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) box(x0 + (x1 - x0) * i / nx, -0.1, z0 + (z1 - z0) * j / nz, x0 + (x1 - x0) * (i + 1) / nx, 0, z0 + (z1 - z0) * (j + 1) / nz, m, false); };
  const roof = (x0, z0, x1, z1, y, m) => { const nx = Math.ceil((x1 - x0) / 16), nz = Math.ceil((z1 - z0) / 14); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) box(x0 + (x1 - x0) * i / nx, y - 0.2, z0 + (z1 - z0) * j / nz, x0 + (x1 - x0) * (i + 1) / nx, y, z0 + (z1 - z0) * (j + 1) / nz, m, false, { occ: true }); col(x0, y - 0.2, z0, x1, y + 0.2, z1); };
  // szobák: [x0, z0, x1, z1, padló, mennyezet anyag, magas-e]
  for (const [x0, z0, x1, z1, f, c, hi] of [
    [0, 0, 20, 12, M.vinylG, M.ceil], [20, 0, 40, 12, M.tread, M.ceil], [40, 0, 60, 12, M.vinyl, M.ceil], [60, 0, 84, 12, M.vinylG, M.ceil], [84, 0, 112, 12, M.vinylG, M.ceil],
    [0, 12, 112, 16, M.epoxy, M.ceil],
    [0, 16, 28, 44, M.epoxy, M.ceilC, 1], [28, 16, 32, 44, M.epoxy, M.ceil], [32, 16, 80, 44, M.epoxy, M.ceilC, 1], [80, 16, 84, 44, M.epoxy, M.ceil], [84, 16, 112, 44, M.vinylG, M.ceil],
    [0, 44, 112, 48, M.epoxy, M.ceil],
    [0, 48, 24, 68, M.tread, M.ceilC], [24, 48, 52, 68, M.epoxy, M.ceilC], [52, 48, 56, 68, M.epoxy, M.ceil], [56, 48, 84, 68, M.vinylG, M.ceil], [84, 48, 112, 68, M.vinyl, M.ceil],
    [0, 68, 112, 72, M.epoxy, M.ceil],
    [0, 72, 28, 96, M.carpet, M.ceil], [28, 72, 56, 96, M.vinylG, M.ceil], [56, 72, 92, 96, M.epoxy, M.ceilC, 1], [92, 72, 112, 96, M.carpet, M.ceil],
    [0, 96, 112, 100, M.epoxy, M.ceil],
    [0, 100, 36, 128, M.tread, M.ceilC], [36, 100, 76, 128, M.epoxy, M.ceilC, 1], [76, 100, 112, 128, M.vinylG, M.ceil],
  ]) { fl(x0, z0, x1, z1, f); roof(x0, z0, x1, z1, hi ? TOP : U, c); }

  // ================= KÜLSŐ FALAK =================
  for (const [a, b, m] of [[0, 20, M.white], [20, 40, M.panel], [40, 60, M.wallLab], [60, 84, M.white], [84, 112, M.white]]) wall('x', 0, a, b, G, U, m);
  for (const [a, b, m, h] of [[0, 36, M.conc, U], [36, 76, M.conc, TOP], [76, 112, M.white, U]]) wall('x', Z, a, b, G, h, m);
  for (const [a, b, m, h] of [[0, 12, M.white, U], [12, 16, M.wallLab2, U], [16, 44, M.conc, TOP], [44, 48, M.wallLab2, U], [48, 68, M.conc, U], [68, 72, M.wallLab2, U], [72, 96, M.office, U], [96, 100, M.wallLab2, U], [100, 128, M.conc, U]]) wall('z', 0, a, b, G, h, m);
  for (const [a, b, m] of [[0, 12, M.white], [16, 44, M.wallLab], [44, 48, M.wallLab2], [48, 68, M.white], [68, 72, M.wallLab2], [72, 96, M.office], [96, 100, M.wallLab2], [100, 128, M.white]]) wall('z', X, a, b, G, U, m);
  // (v75) a D sor északi fala most belső fal (ajtókkal), mögötte a 4. folyosó és az E sor
  W2('x', 96, 0, 28, G, U, M.office, WL0(), [hole(20)]); W2('x', 96, 28, 56, G, U, M.white, WL0(), [hole(30), hole(54)]);
  wall('x', 96, 56, 92, G, TOP, M.conc, [hole(74, 3.0, 2.8)], { trimMat: M.hazard }); W2('x', 96, 92, 112, G, U, M.office, WL0(), [hole(100)]);
  W2('x', 100, 0, 36, G, U, WL0(), M.conc, [hole(10), hole(28)]); wall('x', 100, 36, 76, G, TOP, M.conc, [hole(46, 3.0, 2.8), hole(66, 2.6, 2.8)], { trimMat: M.hazard }); W2('x', 100, 76, 112, G, U, WL0(), M.white, [hole(86), hole(104)]);
  wall('z', 36, 100, 128, G, TOP, M.conc, [hole(116, 2.4, 2.8)]); wall('z', 76, 100, 128, G, TOP, M.conc, [hole(112, 2.4, 2.8)]);
  wall('z', X, 12, 16, G, U, M.wallLab2, [{ c: BIG.DOOR_Z, w: BIG.DOOR_W, h: BIG.DOOR_H, y: 0, trim: false }]);

  // ================= BELSŐ FALAK =================
  const WL = M.wallLab2;
  function WL0() { return M.wallLab2; }
  // z = 12 (A sor | 1. folyosó)
  W2('x', 12, 0, 20, G, U, M.white, WL, [hole(10)]); W2('x', 12, 20, 40, G, U, M.panel, WL, [hole(30)]); W2('x', 12, 40, 60, G, U, M.wallLab, WL, [hole(50)]);
  W2('x', 12, 60, 84, G, U, M.white, WL, [hole(72, 2.0)]); W2('x', 12, 84, 112, G, U, M.white, WL, [hole(98, 18, 2.9)]);      // (v68) SAFE ZONE: tágas nyílás
  wall('z', 84, 12, 16, G, U, WL, [{ c: 14, w: 1.5, h: 2.6, y: 0, trim: false }]);      // (v68) a safe zone kijárata (ajtó a main.js-ben)
  // z = 16 és z = 44 (B sor)
  for (const [k, s] of [[16, 1], [44, -1]]) {
    const hz = { trimMat: M.hazard };
    wall('x', k, 0, 28, G, TOP, M.conc, [hole(s > 0 ? 14 : 20, 3.0, 2.8)], hz);
    wall('x', k, 32, 80, G, TOP, M.conc, s > 0 ? [hole(56, 3.4, 2.8)] : [hole(44, 2.6, 2.8), hole(68, 2.6, 2.8)], hz);
    W2('x', k, 84, 98, G, U, s > 0 ? WL : M.wallLab, s > 0 ? M.wallLab : WL, s > 0 ? [] : [hole(91)]); W2('x', k, 98, 112, G, U, s > 0 ? WL : M.wallLab, s > 0 ? M.wallLab : WL, s > 0 ? [] : [hole(105)]);
  }
  wall('z', 28, 16, 44, G, TOP, M.conc, [hole(30, 2.4, 2.8)]); wall('z', 32, 16, 44, G, TOP, M.conc, [hole(24, 2.4, 2.8)]);
  wall('z', 80, 16, 44, G, TOP, M.conc, [hole(36, 2.4, 2.8)]); W2('z', 84, 16, 44, G, U, WL, M.wallLab, [hole(22)]);
  W2('z', 98, 16, 44, G, U, M.wallLab, M.wallLab, [hole(30, 1.8), { c: 22, w: 3.0, y: 1.0, h: 1.2, glass: M.glass }, { c: 38, w: 3.0, y: 1.0, h: 1.2, glass: null }]);
  // A sor válaszfalai
  W2('z', 20, 0, 12, G, U, M.white, M.panel, [hole(6)]); W2('z', 40, 0, 12, G, U, M.panel, M.wallLab); W2('z', 60, 0, 12, G, U, M.wallLab, M.white, [hole(4)]); W2('z', 84, 0, 12, G, U, M.white, M.white);
  // z = 48 és z = 68 (C sor)
  for (const [k, s] of [[48, 1], [68, -1]]) {
    const A = (m) => s > 0 ? [WL, m] : [m, WL];
    W2('x', k, 0, 24, G, U, ...A(M.conc), [hole(s > 0 ? 12 : 18)]); W2('x', k, 24, 52, G, U, ...A(M.conc), [hole(38, 2.0)]);
    W2('x', k, 56, 84, G, U, ...A(M.white), [hole(s > 0 ? 66 : 76, 2.0)]); W2('x', k, 84, 112, G, U, ...A(M.white), [hole(s > 0 ? 98 : 92)]);
  }
  W2('z', 24, 48, 68, G, U, M.conc, M.conc, [hole(58)]); W2('z', 52, 48, 68, G, U, M.conc, WL, [hole(58, 2.0)]); W2('z', 56, 48, 68, G, U, WL, M.white, [hole(52)]); W2('z', 84, 48, 68, G, U, M.white, M.white, [hole(60)]);
  // z = 72 (D sor)
  W2('x', 72, 0, 28, G, U, WL, M.office, [hole(10)]); W2('x', 72, 28, 56, G, U, WL, M.white, [hole(35), hole(49)]);
  wall('x', 72, 56, 92, G, TOP, M.conc, [hole(74, 3.0, 2.8)], { trimMat: M.hazard }); W2('x', 72, 92, 112, G, U, WL, M.office, [hole(97), hole(107)]);
  W2('z', 28, 72, 96, G, U, M.office, M.white, [hole(84)]); wall('z', 56, 72, 96, G, TOP, M.conc, [hole(90, 2.0)]); wall('z', 92, 72, 96, G, TOP, M.conc, [hole(78, 1.8)]);
  W2('z', 42, 72, 96, G, U, M.white, M.white, [hole(84, 1.8), { c: 78, w: 3.0, y: 1.0, h: 1.2, glass: M.glass }]);
  W2('z', 102, 72, 96, G, U, M.office, M.office, [hole(80), hole(90)]); W2('x', 84, 92, 102, G, U, M.office, M.office, [hole(95)]); W2('x', 84, 102, 112, G, U, M.office, M.office, [hole(109)]);

  // segéd: véletlen kosz / vér / szilánk egy szobában
  const mess = (x0, z0, x1, z1, n) => { for (let i = 0; i < n; i++) { const x = x0 + 1.2 + R() * (x1 - x0 - 2.4), z = z0 + 1.2 + R() * (z1 - z0 - 2.4), q = R(); if (q < 0.3) decal('blood', (R() * 3) | 0, 0.8 + R() * 1.1, x, 0.006 + i * 0.0004, z); else if (q < 0.5) decal('trail', (R() * 3) | 0, 2 + R() * 1.4, x, 0.005 + i * 0.0004, z); else if (q < 0.62) decal('dirt', (R() * 2) | 0, 1.4 + R(), x, 0.004, z); else if (q < 0.74) decal('puddle', (R() * 3) | 0, 0.9 + R() * 0.8, x, 0.0055 + i * 0.0004, z); else if (q < 0.86) decal(['paper', 'paperB', 'paperT'][(R() * 3) | 0], (R() * 2) | 0, 0.32, x, 0.007 + i * 0.0004, z); else broken(x, G, z); } };

  // ================= FOLYOSÓK =================
  // a bejárat: itt van az egyetlen rendes lámpa
  lamp(108.5, U - 0.2, 14, 'warm', 'z', { I: 0.75, R: 7 });
  plate('KIJÁRAT', 'z', X, BIG.DOOR_Z, 3.0, -1, 1.2, '#0c3a18', '#8affa8'); glow(110.8, 2.9, 14, 2.4, 0.5, [0.3, 1, 0.45]);
  warn('HALÁLOS', 'NE MENJ TOVÁBB', 'x', 12, 82.6, 1.7, 1, 0.7);
  for (const s of [-1, 1]) box(X - 0.16, 0, BIG.DOOR_Z + s * (BIG.DOOR_W / 2 + 0.07) - 0.07, X - 0.08, BIG.DOOR_H + 0.14, BIG.DOOR_Z + s * (BIG.DOOR_W / 2 + 0.07) + 0.07, M.hazard, false);
  box(X - 0.16, BIG.DOOR_H, BIG.DOOR_Z - BIG.DOOR_W / 2, X - 0.08, BIG.DOOR_H + 0.14, BIG.DOOR_Z + BIG.DOOR_W / 2, M.hazard, false);
  for (let x = 4; x < 106; x += 8) lamp(x, U - 0.2, 14, x > 84 ? 'on' : x === 28 ? 'flick' : x === 60 ? 'red' : 'off', 'z', { I: 0.6 });
  for (let x = 4; x < 112; x += 8) { lamp(x, U - 0.2, 46, x === 20 || x === 84 ? 'flick' : x === 52 ? 'red' : 'off', 'z', { I: 0.55 }); lamp(x, U - 0.2, 70, x === 36 || x === 100 ? 'flick' : x === 68 ? 'red' : 'off', 'z', { I: 0.55 }); }
  for (const z of [20, 30, 40]) { lamp(30, U - 0.2, z, z === 30 ? 'flick' : 'off', 'x'); lamp(82, U - 0.2, z, z === 40 ? 'red' : 'off', 'x'); }
  lamp(54, U - 0.2, 58, 'flick', 'x');
  for (let x = 4; x < 112; x += 8) lamp(x, U - 0.2, 98, x === 44 || x === 92 ? 'flick' : x === 68 ? 'red' : 'off', 'z', { I: 0.5 });      // (v75) 4. folyosó
  for (const z of [15.6, 47.6, 71.6, 99.6]) for (let x = 0; x < 112; x += 28) { pipe(x + 0.15, 3.1, z, x + 27.85, 3.1, z, 0.07, M.green); pipe(x + 0.15, 2.95, z, x + 27.85, 2.95, z, 0.05, M.red); }
  for (const [z0, z1] of [[12, 16], [44, 48], [68, 72]]) for (let i = 0; i < (z0 === 12 ? 3 : 4); i++) mess(i * 28, z0 - 0.4, i * 28 + 28, z1 + 0.4, 5);
  alarmL('x', 12, 64, 2.7, 1); alarmL('x', 48, 48, 2.7, -1); alarmL('x', 72, 64, 2.7, -1);
  plate('← VEGYI · BIZTONSÁG · SZERVER · ORVOSI', 'x', 16, 79, 2.75, -1, 3.2);
  plate('TARTÁLY CSARNOK', 'x', 16, 56, 3.2, -1, 2.4, '#c9a21a', '#151515'); plate('RAKTÁR', 'x', 16, 14, 3.2, -1, 1.5); plate('BIO LABOR', 'x', 44, 91, 2.75, 1, 1.4); plate('KETRECEK', 'x', 44, 105, 2.75, 1, 1.4, '#c22020', '#ffffff');
  plate('KAZÁNHÁZ', 'x', 48, 12, 2.75, -1, 1.4); plate('CELLÁK', 'x', 48, 38, 2.75, -1, 1.6, '#c22020', '#ffffff'); plate('NAGY VEGYI LABOR', 'x', 48, 66, 2.75, -1, 2.0); plate('HULLAHÁZ', 'x', 48, 98, 2.75, -1, 1.4);
  plate('HÁLÓTEREM', 'x', 72, 10, 2.75, -1, 1.4); plate('1. MŰTŐ', 'x', 72, 35, 2.75, -1, 1.2); plate('2. MŰTŐ', 'x', 72, 49, 2.75, -1, 1.2); plate('KLÓN CSARNOK', 'x', 72, 74, 3.2, -1, 2.2, '#c9a21a', '#151515'); plate('IRODÁK', 'x', 72, 102, 2.75, -1, 1.2);
  writing('x', 12, 78, 2.0, 1, 'FORDULJ VISSZA', 8801, 3.2); writing('x', 48, 78, 2.0, -1, 'ŐK IS JÁTÉKOSOK VOLTAK', 8802, 4.6); writing('x', 68, 30, 2.0, 1, 'CSONT ÉS HÚS', 8803, 3.4);
  // torlaszok (mindig van mellettük hely)
  crateStack(66, 15.2, G, 2); crateStack(38, 12.8, G, 1); crateStack(16, 47.2, G, 2); crateStack(72, 44.8, G, 2); crateStack(90, 71.2, G, 2); crateStack(22, 68.8, G, 1); item('hordo', 46, G, 68.8); item('hordo', 46.8, G, 69.0); item('hordo', 24.6, G, 15.2);  bodyBag(58, 70.9, 0.3); bodyBag(8, 46.8, -0.2);
  addSpawn(104, G, 14); for (const x of [8, 26, 44, 60, 76]) addSpawn(x, G, 14);
  for (const x of [6, 26, 50, 78, 104]) addSpawn(x, G, 46.2); for (const x of [8, 34, 54, 80, 106]) addSpawn(x, G, 70);
  addSpawn(30, G, 34); addSpawn(82, G, 28); addSpawn(54, G, 62);

  // ================= A SOR =================
  { // ORVOSI (0..20)
    for (let i = 0; i < 4; i++) { const x = 3.2 + i * 4.4; bed(x, 2.6, 0, G, i % 2 === 1, i === 2); ivStand(x + 0.8, 1.5, G); if (i) { curtainRail(x - 2.1, 0.6, x - 2.08, 5.0, G); if (i !== 2) curtain(x - 2.1, 0.7, x - 2.1, 4.6, G); } }
    for (let i = 0; i < 3; i++) item('iratszekreny', 0.6, G, 7 + i * 1.0, Math.PI / 2);
    labBench(16, 11.35, 2, 4.0, G, { shelf: false, sink: true }); mess(0, 0, 20, 12, 8);
    lamp(10, U - 0.2, 6, 'flick', 'x', { I: 0.6 }); writing('z', 0, 4, 2.1, 1, 'MIND MEGHALTAK', 7712, 3.2); addSpawn(7, G, 8.5); addSpawn(17, G, 7);
  }
  { // SZERVER (20..40)
    for (let r2 = 0; r2 < 3; r2++) for (let i = 0; i < 8; i++) if (!(r2 === 1 && i === 4)) serverRack(23.5 + i * 1.5 + (i > 3 ? 1.6 : 0), 2.4 + r2 * 3.2, r2 % 2 ? 2 : 0, G);
    glow(26, 1.2, 4.2, 5, 0.5, [0.25, 0.5, 1]); glow(34, 1.2, 7.4, 5, 0.5, [0.25, 0.5, 1]); lamp(30, U - 0.2, 6, 'off'); mess(20, 0, 40, 12, 4); addSpawn(30, G, 10.8); addSpawn(22, G, 4.4);
  }
  { // BIZTONSÁG (40..60)
    for (let i = 0; i < 8; i++) { wallPlane('x', 0, 43 + i * 1.5, 1.9, 1.3, 0.8, 1, [M.scr1, M.scr3, M.scr2][i % 3], 0.06); if (i % 3 !== 1) wallPlane('x', 0, 43 + i * 1.5, 2.8, 1.3, 0.7, 1, i === 5 ? M.scr2 : M.scr1, 0.06); }
    glow(48, 2.0, 1.3, 5, 0.6, [0.35, 1, 0.5]); desk(45, 2.6, 0, G, true, M.scr3); desk(49, 2.6, 0, G, true, M.scr2); desk(53, 2.6, 0, G, true, M.scr1);
    lockers('z', 40, 1.5, 9, G, 1); table(54, 8, 1.8, 1.0, G, M.steelD); lamp(50, U - 0.2, 7, 'red'); mess(40, 0, 60, 12, 6); addSpawn(46, G, 7.5); addSpawn(57, G, 10);
  }
  { // VEGYI 1 (60..84)
    labBench(66, 4.4, 0, 4.0, G, { sink: true }); labBench(66, 7.6, 2, 4.0, G, { scope: true }); labBench(76, 4.4, 0, 4.0, G); labBench(76, 7.6, 2, 4.0, G, { sink: true });
    fumeHood(62.5, 0.6, 0, G); fumeHood(71, 0.6, 0, G); fumeHood(80.5, 0.6, 0, G); bottleShelf(82.5, 11.5, 2, G); bottleShelf(62, 11.5, 2, G);
    warn('VESZÉLY', 'MÉRGEZŐ VEGYSZER', 'x', 0, 67, 1.9, 1); decal('chemP', 1, 1.6, 71, 0.006, 6); decal('chemG', 0, 1.8, 80, 0.006, 8.5); lamp(71, U - 0.2, 6, 'flick', 'x', { I: 0.55 }); mess(60, 0, 84, 12, 8); addSpawn(71, G, 9.8); addSpawn(81, G, 5);
  }
  { // (v68) SAFE ZONE (84..112): világos, tiszta; a bolt, a tábla, a gépek és a barkácsasztal a main.js-ben
    for (const x of [88, 94, 100, 106]) for (const z of [3.2, 8.2]) lamp(x, U - 0.2, z, 'on', 'x', { I: 1.2 });
    lockers('z', X, 9.2, 11.6, G, -1, M.blue); box(93, 0.42, 7.6, 96, 0.47, 8.0, M.woodL, false); col(93, 0, 7.6, 96, 0.47, 8.0); box(100, 0.42, 7.6, 103, 0.47, 8.0, M.woodL, false); col(100, 0, 7.6, 103, 0.47, 8.0);
    for (const x of [93.2, 95.7, 100.2, 102.7]) box(x, 0, 7.65, x + 0.1, 0.42, 7.95, M.steelD, false);
  }
  // ================= B SOR =================
  { // RAKTÁR (0..28, 16..44)
    for (const x of [4.5, 10, 17.8, 23.3]) for (const z0 of [19, 31.5]) {
      const z1 = z0 + 8.5;
      for (const zz of [z0, z1]) box(x - 0.6, 0, zz - 0.06, x + 0.6, 4.6, zz + 0.06, M.steelD, false);
      for (const hh of [0.15, 1.6, 3.05, 4.5]) box(x - 0.6, hh, z0, x + 0.6, hh + 0.08, z1, M.yellow, false);
      col(x - 0.6, 0, z0 - 0.06, x + 0.6, 4.6, z1 + 0.06);
      for (const hh of [0.23, 1.68, 3.13]) for (let zz = z0 + 0.7; zz < z1 - 0.5; zz += 1.3) { if (R() < 0.35) continue; if (R() < 0.65) item(R() < 0.5 ? 'ladaA' : 'ladaB', x + (R() - 0.5) * 0.1, hh, zz, (R() - 0.5) * 0.2, 1, {}, false); else item('hordo', x, hh, zz, R() * 3, 1, {}, false); }
    }
    crateStack(1.2, 42.6, G, 3); crateStack(26.6, 17.4, G, 2); crateStack(14, 29.6, G, 1); for (let i = 0; i < 4; i++) item('hordo', 27.2, G, 34 + i * 0.75, R() * 3);
    lamp(14, 6.3, 24, 'flick', 'z', { hang: TOP - 0.2, R: 9, I: 0.5 }); lamp(14, 6.3, 37, 'off', 'z', { hang: TOP - 0.2 }); lamp(26, 6.3, 30, 'red', 'z', { hang: TOP - 0.2 });
    plate('B-SZINT RAKTÁR', 'z', 0, 30, 4.8, 1, 2.2); mess(0, 16, 28, 44, 10); addSpawn(14, G, 20); addSpawn(14, G, 33.5); addSpawn(7.2, G, 41.8); addSpawn(20.5, G, 30); addSpawn(1.9, G, 28);
  }
  { // TARTÁLY CSARNOK (32..80, 16..44)
    let i = 0; const broke = new Set([2, 6, 9, 13, 17]);
    for (const x of [37, 43, 49, 63, 69, 75]) for (const z of [22, 30, 38]) { specimenTank(x, z, broke.has(i), G); pipe(x, TOP - 0.25, z, x, 6.5, z, 0.06, M.steelD); i++; }
    for (const z of [22, 30, 38]) for (const [a, b] of [[32.2, 56], [56, 79.8]]) { pipe(a, 6.5, z, b, 6.5, z, 0.13, M.green); pipe(a, 6.8, z + 0.5, b, 6.8, z + 0.5, 0.08, M.steelD); }
    box(53.5, G, 29.2, 58.5, 0.95, 30.8, M.steelD, true); box(53.4, 0.95, 29.1, 58.6, 1.05, 30.9, M.black, false);
    for (let k = 0; k < 4; k++) { box(53.8 + k * 1.2, 1.05, 30.2, 54.8 + k * 1.2, 1.65, 30.3, M.black, false); box(53.85 + k * 1.2, 1.08, 30.19, 54.75 + k * 1.2, 1.6, 30.195, k % 2 ? M.scr2 : M.scr1, false); }
    for (let k = 0; k < 15; k++) box(53.7 + k * 0.3, 1.05, 29.3, 53.8 + k * 0.3, 1.08, 29.4, k % 3 ? M.led : M.ledR, false);
    glow(56, 1.7, 28.8, 3.2, 0.6, [1, 0.3, 0.2]);
    for (const z of [18.4, 41.6]) for (const [a, b] of [[34, 54.4], [57.6, 78]]) box(a, 0, z - 0.06, b, 0.004, z + 0.06, M.hazard, false);
    warn('VESZÉLY', 'BIOLÓGIAI ANYAG', 'x', 16, 52, 1.8, 1, 0.9); warn('VESZÉLY', 'BIOLÓGIAI ANYAG', 'x', 44, 56, 1.8, -1, 0.9);
    writing('x', 44, 56, 4.4, -1, 'NEM VAGYUNK EGYEDÜL', 7715, 4.6); lamp(56, 6.3, 22, 'off', 'x', { hang: TOP - 0.2 }); lamp(56, 6.3, 38, 'flick', 'x', { hang: TOP - 0.2, R: 9, I: 0.5 });
    mess(32, 16, 80, 44, 16); for (const [x, z] of [[40, 26], [46, 34], [56, 20], [56, 40], [66, 26], [72, 34], [78, 19], [34, 41]]) addSpawn(x, G, z);
  }
  { // BIO LABOR (84..98) + KETRECEK (98..112)
    labBench(91, 20, 0, 5.0, G, { scope: true }); labBench(91, 25, 2, 5.0, G, { sink: true }); labBench(91, 33, 0, 5.0, G); labBench(91, 38.5, 2, 5.0, G, { scope: true });
    box(87.6, 0.85, 28.4, 90.6, 0.9, 29.4, M.steel, false); cyl(0.12, 0.85, 89.1, G, 28.9, M.steelD, 10); col(87.6, 0, 28.4, 90.6, 0.9, 29.4); mesh(new THREE.CapsuleGeometry(0.2, 1.1, 4, 10), M.sheetB, 89.1, 1.1, 28.9, 0, 0, Math.PI / 2);
    box(84.15, G, 38, 84.95, 1.15, 43, M.cab, true); for (let i = 0; i < 7; i++) { const z = 38.5 + i * 0.66; cyl(0.12, 0.3, 84.6, 1.15, z, M.glassT, 12); cyl(0.1, 0.22, 84.6, 1.16, z, i % 2 ? M.chemA : M.chemG, 10); mesh(new THREE.SphereGeometry(0.06, 6, 5), M.flesh, 84.6, 1.27, z); }
    glow(85.2, 1.6, 40.5, 3.0, 0.5, [0.4, 1, 0.45]); lamp(91, U - 0.2, 29, 'flick', 'x', { I: 0.5 }); mess(84, 16, 98, 44, 9);
    // nagy ketrecek rácsból (az egyik kiszakadva)
    for (const [z0, open] of [[17, 0], [22.5, 1], [33, 0], [38.5, 1]]) {
      const x0 = 106.5, x1 = 111.8, z1 = z0 + 4.6;
      for (const z of [z0, z1]) { box(x0, 0, z - 0.02, x1, 2.4, z + 0.02, M.grate, true); box(x0, 2.36, z - 0.04, x1, 2.44, z + 0.04, M.steelD, false); }
      if (open) { box(x0 - 0.02, 0, z0, x0 + 0.02, 2.4, z0 + 1.3, M.grate, true); box(x0 - 0.02, 0, z1 - 1.3, x0 + 0.02, 2.4, z1, M.grate, true); } else box(x0 - 0.02, 0, z0, x0 + 0.02, 2.4, z1, M.grate, true);
      box(x0 - 0.04, 2.36, z0, x0 + 0.04, 2.44, z1, M.steelD, false); for (const z of [z0, z1]) box(x0 - 0.05, 0, z - 0.05, x0 + 0.05, 2.44, z + 0.05, M.steelD, false);
      decal('blood', open, 1.6, x0 + 2.4, 0.006, z0 + 2.2); if (open) decal('trail', 1, 3.0, x0 - 1, 0.007, z0 + 2.3, null, 0);
    }
    table(101, 26, 1.8, 0.9, G, M.steelD); writing('z', 98, 35, 2.4, 1, 'ELSZABADULT', 7713, 3.0); lamp(103, U - 0.2, 30, 'red'); mess(98, 16, 106, 44, 7);
    addSpawn(87, G, 31); addSpawn(95.5, G, 41); addSpawn(102, G, 20); addSpawn(102.5, G, 41); addSpawn(109.5, G, 24.8); addSpawn(109.5, G, 40.8);
  }
  // ================= C SOR =================
  { // KAZÁNHÁZ (0..24, 48..68)
    capTank(7, 53, 6.0, 1.1, 'x', G, M.steel); capTank(7, 63.5, 6.0, 1.0, 'x', G, M.rubber); steelTank(19.5, 52.5, 1.1, 2.2, G, M.red); steelTank(21.8, 64.6, 0.85, 2.0, G, M.steel);
    for (const z of [53, 63.5]) { pipe(2.3, 1.5, z, 0.8, 1.5, z, 0.09, M.green); pipe(0.8, 1.5, z, 0.8, 3.2, z, 0.09, M.green); } pipe(0.8, 3.2, 48.3, 0.8, 3.2, 67.7, 0.12, M.green); pipe(23.4, 2.9, 48.4, 23.4, 2.9, 67.6, 0.1, M.red);
    for (let i = 0; i < 4; i++) item('hordo', 12 + i * 0.75, G, 67.1, R() * 3); glow(8, 0.7, 58.2, 6, 0.75, [1, 0.42, 0.12]); lamp(16, U - 0.2, 60, 'red'); mess(0, 48, 24, 68, 8); addSpawn(13.5, G, 58); addSpawn(4, G, 58); addSpawn(20, G, 57);
  }
  { // CELLÁK (24..52): két sor cella, középen folyosó
    const xs = [24, 28, 32, 36, 40, 44, 48];
    for (const [zf, zb, sd] of [[54, 48, -1], [62, 68, 1]]) xs.forEach((x0, i) => {
      if (x0 === 36) return; const x1 = x0 + 4, bk = (i + (sd > 0 ? 1 : 0)) % 3 === 0;
      wall('x', zf, x0 + (i === 0 ? 0.1 : 0), x1 - (i === 6 ? 0.1 : 0), G, U, M.steelD, [{ c: x0 + 1.4, w: 1.8, y: 0.6, h: 1.8, glass: bk ? null : M.glass, trim: false }, { c: x0 + 3.15, w: 1.1, h: 2.2, y: 0 }]);

      bed(x0 + 1.1, zb - sd * 1.7, sd > 0 ? 2 : 0, G, i % 2 === 0, true); box(x0 + 2.9, G, zb - sd * 0.95, x0 + 3.7, 0.45, zb - sd * 0.15, M.whiteP, true);
      plate('CELLA ' + (sd < 0 ? i + 1 - (i > 3 ? 1 : 0) : i + 7 - (i > 3 ? 1 : 0)), 'x', zf, x0 + 1.4, 2.85, sd < 0 ? 1 : -1, 1.0); if (bk) decal('blood', i % 3, 1.5, x0 + 2.2, 0.006, zf + sd * 1.6);
    });
    for (const x of [28, 32, 36, 40, 44, 48]) { wall('z', x, 48.1, 53.9, G, U, M.conc); wall('z', x, 62.1, 67.9, G, U, M.conc); }
    lamp(31, U - 0.2, 58, 'flick', 'x', { I: 0.55 }); lamp(45, U - 0.2, 58, 'red'); lamp(38, U - 0.2, 50.5, 'off'); writing('z', 24, 61, 2.1, 1, 'SEGÍTSÉG', 7714, 2.6); mess(24, 53.5, 52, 62.5, 8);
    addSpawn(34, G, 58); addSpawn(46, G, 58.4); addSpawn(38, G, 51); addSpawn(38, G, 65);
  }
  { // NAGY VEGYI LABOR (56..84)
    for (const x of [62.5, 70, 77.5]) { labBench(x, 54.6, 0, 4.8, G, { sink: x === 70 }); labBench(x, 57.4, 2, 4.8, G, { scope: true }); labBench(x, 62, 0, 4.8, G); }
    for (const z of [50, 62, 65.5]) fumeHood(83.5, z, 3, G); bottleShelf(58.5, 67.5, 2, G); bottleShelf(61, 67.5, 2, G); bottleShelf(72, 48.5, 0, G); for (let i = 0; i < 3; i++) item('hordo', 56.8, G, 63 + i * 0.75, R() * 3);
    decal('chemG', 1, 2.4, 66.2, 0.006, 60); decal('chemP', 2, 1.8, 74, 0.0065, 51.6); decal('chemY', 0, 1.6, 80.8, 0.006, 58.6); glow(66.2, 0.5, 60, 2.6, 0.5, [0.3, 1, 0.4]);
    lamp(70, U - 0.2, 59.7, 'flick', 'x', { I: 0.5 }); writing('x', 68, 66, 2.1, -1, 'NE IDD MEG', 8804, 2.8); mess(56, 48, 84, 68, 10); addSpawn(66.2, G, 52); addSpawn(74, G, 59.8); addSpawn(80.8, G, 64.5); addSpawn(58.5, G, 60);
  }
  { // HULLAHÁZ (84..112)
    for (const [xa, xb] of [[100.5, 111.6], [86, 90.4]]) { const z0 = xa > 99 ? 66.9 : 48.12, z1 = xa > 99 ? 67.88 : 49.0, f = xa > 99 ? -1 : 1, fz = f < 0 ? z0 : z1; box(xa, G, z0, xb, 2.4, z1, M.steel, true);
      for (let r2 = 0; r2 < 3; r2++) for (let x = xa + 0.1, i = 0; x < xb - 1.3; x += 1.45, i++) { const yy = 0.15 + r2 * 0.75, op = (i * 3 + r2) % 8 === 4 && r2 === 1; const d = op ? 0.95 : 0.03; box(x, yy, f < 0 ? fz - d : fz, x + 1.33, yy + 0.65, f < 0 ? fz : fz + d, M.whiteP, op); box(x + 0.5, yy + 0.25, f < 0 ? fz - d - 0.04 : fz + d, x + 0.83, yy + 0.4, f < 0 ? fz - d : fz + d + 0.04, M.steelD, false); } }
    for (const [x, z, b] of [[91, 55, 1], [97, 55, 0], [103, 55, 1], [97, 61.5, 1], [104, 61.5, 0]]) { box(x - 1.5, 0.85, z - 0.45, x + 1.5, 0.9, z + 0.45, M.steel, false); cyl(0.12, 0.85, x, G, z, M.steelD, 10); col(x - 1.5, 0, z - 0.45, x + 1.5, 0.9, z + 0.45); if (b) mesh(new THREE.CapsuleGeometry(0.22, 1.3, 4, 10), M.sheetB, x, 1.1, z, 0, 0, Math.PI / 2); decal('blood', b, 1.5, x + 0.4, 0.006, z + 1.1); }
    bodyBag(109, 51, 0.2); bodyBag(109.4, 52.4, -0.1); bodyBag(109, 53.8, 0.3); bodyBag(87, 65.5, 1.3); writing('z', X, 58, 2.1, -1, 'MÉG ÉLNEK', 7717, 3.0);
    lamp(94, U - 0.2, 58, 'flick', 'x', { I: 0.55 }); lamp(106, U - 0.2, 58, 'off'); mess(84, 50, 112, 66, 9); addSpawn(88, G, 58.5); addSpawn(100.5, G, 58.3); addSpawn(109.5, G, 58); addSpawn(94, G, 51.5);
  }
  // ================= D SOR =================
  { // HÁLÓTEREM (0..28, 72..96)
    for (let i = 0; i < 6; i++) { bunk(2.6 + i * 4.2, 94.6, 2, G); bunk(2.6 + i * 4.2, 83, 2, G); if (i !== 2) box(4.0 + i * 4.2, G, 94.9, 5.3 + i * 4.2, 0.7, 95.85, M.woodL, true); }
    lockers('z', 0, 73, 80.5, G, 1); table(18, 76.5, 2.2, 1.0, G); for (const [x, z, k] of [[17.4, 75.6, 0], [18.8, 77.4, 2], [19.6, 75.7, 0]]) chair(frame(x, z, k), 0, 0, G, R() < 0.5);
    lamp(12, U - 0.2, 89, 'flick', 'x', { I: 0.5 }); lamp(20, U - 0.2, 77, 'red'); mess(0, 72, 28, 96, 9); addSpawn(8, G, 88.5); addSpawn(22, G, 88.8); addSpawn(13, G, 77.5); addSpawn(25, G, 79.5);
  }
  { // MŰTŐK (28..42, 42..56)
    for (const [cx, b] of [[35, 1], [49, 0]]) {
      bed(cx, 80, 0, G, true, true); bed(cx, 90, 1, G, !!b, true); ivStand(cx + 1.0, 79.2, G); ivStand(cx - 1.4, 89.4, G);
      cyl(0.02, 1.0, cx, 2.4, 80, M.steel, 8); cyl(0.45, 0.14, cx, 2.28, 80, M.whiteP, 20, 0.36); glow(cx, 1.9, 80, 3.4, b ? 0.75 : 0.35, b ? [1, 0.95, 0.8] : [1, 0.25, 0.2]);
      box(cx - 2.2, 0.85, 79.2, cx - 1.4, 0.88, 80.6, M.steel, false); col(cx - 2.2, 0, 79.2, cx - 1.4, 0.88, 80.6); for (let i = 0; i < 6; i++) box(cx - 2.1 + (i % 2) * 0.3, 0.88, 79.35 + i * 0.2, cx - 1.9 + (i % 2) * 0.3, 0.89, 79.4 + i * 0.2, M.steelD, false);
      labBench(cx, 95.3, 2, 5.0, G, { sink: true }); decal('blood', 0, 2.2, cx + 0.5, 0.006, 81.6); decal('trail', 1, 3.2, cx + 0.8, 0.007, 84.5, null, 1.4); mess(cx - 7, 72, cx + 7, 96, 5); addSpawn(cx + 3.5, G, 86.5); addSpawn(cx - 4.5, G, 75);
    }
    writing('x', 72, 42, 2.1, 1, 'NEM FÁJ', 8805, 2.4); lamp(49, U - 0.2, 90, 'flick', 'x', { I: 0.4 });
  }
  { // KLÓN CSARNOK (56..92, 72..96): középen nagy reaktor, körülötte tartályok
    const cx = 74, cz = 84; steelTank(cx, cz, 2.2, 5.6, G, M.steel); glow(cx, 1.0, cz - 3, 4, 0.6, [1, 0.35, 0.15]); glow(cx, 4.5, cz + 3.2, 5, 0.5, [0.3, 1, 0.5]);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.39, x = cx + Math.cos(a) * 12.5, z = cz + Math.sin(a) * 8.2; specimenTank(x, z, i === 1 || i === 4 || i === 6, G, 0.8); pipe(x, 6.4, z, cx, 6.4, cz, 0.09, i % 2 ? M.green : M.red); }
    for (let i = 0; i < 6; i++) box(cx - 4.6 + i * 1.6, 0, cz - 4.2, cx - 3.6 + i * 1.6, 0.004, cz - 4.08, M.hazard, false);
    for (const x of [59, 89]) serverRack(x, 95.2, 2, G); desk(62, 94.6, 2, G, true, M.scr2); desk(86, 94.6, 2, G, true, M.scr1); writing('x', 96, 74, 3.6, -1, 'MINDEN KLÓN ÉHES', 8806, 4.6);
    lamp(66, 6.3, 84, 'flick', 'z', { hang: TOP - 0.2, R: 9, I: 0.45 }); lamp(84, 6.3, 84, 'off', 'z', { hang: TOP - 0.2 }); alarmL('z', 92, 88, 5.2, -1); mess(56, 72, 92, 96, 12);
    for (const [x, z] of [[66, 76], [84, 91], [67, 88], [81, 78], [89.5, 84], [58.5, 80]]) addSpawn(x, G, z);
  }
  { // IRODÁK (92..112, 72..96)
    desk(97, 80.5, 2, G, true, M.scr1); desk(107, 77, 0, G, true, M.scr3); desk(96, 92, 0, G, true, M.scr2); for (let i = 0; i < 3; i++) item('iratszekreny', 92.7, G, 74 + i * 1.0, Math.PI / 2);
    for (let i = 0; i < 3; i++) { const x = 105 + i * 2.2; box(x - 0.3, G, 87, x + 0.3, 2.4, 94, M.steelD, true); box(x - 0.31, 0.05, 87.05, x - 0.3, 2.35, 93.95, M.boxes, false, { uvY0: true }); box(x + 0.3, 0.05, 87.05, x + 0.31, 2.35, 93.95, M.boxes, false, { uvY0: true }); }
    box(93, G, 94.6, 96, 0.45, 95.8, M.red, true); box(93, 0.45, 95.5, 96, 0.95, 95.8, M.red, false); lamp(97, U - 0.2, 78, 'flick', 'x', { I: 0.5 }); lamp(107, U - 0.2, 90, 'off'); lamp(107, U - 0.2, 78, 'off'); mess(92, 72, 112, 96, 9);
    writing('z', X, 78, 2.1, -1, 'BOCSÁSS MEG', 7718, 3.0); addSpawn(99.5, G, 75.5); addSpawn(99.5, G, 88); addSpawn(109.5, G, 81.5); addSpawn(103.3, G, 94.8);
  }
  // ================= (v75) E SOR =================
  for (const x of [8, 30, 52, 74, 96, 108]) addSpawn(x, G, 98);
  { // ÖNTÖDE (0..36, 100..128): kihűlt olvasztó kemencék, öntőformák, roncs vas mindenfelé
    plate('ÖNTÖDE', 'x', 100, 18, 2.75, 1, 1.4);
    for (const [x, z] of [[8, 110], [8, 120], [22, 118]]) { steelTank(x, z, 1.6, 3.2, G, M.steelD); glow(x, 0.5, z - 1.7, 3, 0.7, [1, 0.35, 0.08]); pipe(x, 3.2, z, x, TOP - 0.2, z, 0.25, M.steelD); }
    for (let i = 0; i < 5; i++) { const x = 18 + i * 3.2; box(x - 1, 0, 104.5, x + 1, 0.55, 106.5, M.steelD, true); box(x - 0.8, 0.55, 104.7, x + 0.8, 0.56, 106.3, M.chemA || M.red, false); }
    for (const z of [101, 127]) pipe(0.3, 3.0, z, 35.7, 3.0, z, 0.1, M.red);
    crateStack(31, 125, G, 3); crateStack(2.5, 102.5, G, 2); for (let i = 0; i < 4; i++) item('hordo', 33 + (i % 2) * 0.8, G, 103 + i * 0.8, R() * 3);
    lamp(16, U - 0.2, 112, 'red'); lamp(28, U - 0.2, 122, 'flick', 'x', { I: 0.5 }); writing('z', 0, 114, 2.1, 1, 'NE ÁLLJ MEG', 7719, 3.0); mess(0, 100, 36, 128, 12);
    addSpawn(15, G, 113); addSpawn(28, G, 110); addSpawn(16, G, 125.5); addSpawn(4, G, 126); addSpawn(31, G, 117);
  }
  { // SZELLŐZŐ CSARNOK (36..76, 100..128): magas csarnok, óriás ventilátorok, fémjárdák alatt
    plate('SZELLŐZŐ CSARNOK', 'x', 100, 56, 4.8, 1, 2.4);
    for (const [x, z] of [[46, 112], [66, 112]]) { cyl(3.2, 0.6, x, 6.2, z, M.steelD, 24); cyl(3.0, 0.62, x, 6.2, z, M.grate, 24); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; box(x + Math.cos(a) * 3.0 - 0.15, 0, z + Math.sin(a) * 3.0 - 0.15, x + Math.cos(a) * 3.0 + 0.15, 6.2, z + Math.sin(a) * 3.0 + 0.15, M.steelD, true); } glow(x, 5.5, z, 5, 0.4, [0.3, 0.6, 1]); }
    for (const x of [40, 56, 72]) for (const z of [104, 124]) { box(x - 1.4, 0, z - 1.4, x + 1.4, 2.6, z + 1.4, M.conc, true); pipe(x, 2.6, z, x, TOP - 0.2, z, 0.4, M.steel); }
    for (let x = 38; x < 75; x += 4) box(x, 0, 117.9, x + 2, 0.004, 118.1, M.hazard, false);
    lamp(46, 6.3, 120, 'flick', 'z', { hang: TOP - 0.2, R: 9, I: 0.45 }); lamp(66, 6.3, 104, 'off', 'z', { hang: TOP - 0.2 }); lamp(56, 6.3, 114, 'red', 'z', { hang: TOP - 0.2 }); alarmL('x', 128, 56, 5.2, -1); mess(36, 100, 76, 128, 14);
    for (const [x, z] of [[56, 108], [56, 120], [44, 104.5], [68, 124.5], [50, 117], [62, 117], [74, 106]]) addSpawn(x, G, z);
  }
  { // KARANTÉN (76..112, 100..128): fóliás sátrak, ágyak, hullazsákok
    plate('KARANTÉN', 'x', 100, 94, 2.75, 1, 1.6, '#c22020', '#ffffff');
    for (const [x0, z0] of [[80, 104], [92, 104], [80, 116], [92, 116]]) { const x1 = x0 + 8, z1 = z0 + 8, zo = z0 < 110 ? z1 : z0; for (const [a, b, c, d] of [[x0, z0, x0, z1], [x1, z0, x1, z1], [x0, zo === z1 ? z0 : z1, x1, zo === z1 ? z0 : z1], [x0, zo, x0 + 2.5, zo], [x1 - 2.5, zo, x1, zo]]) { curtainRail(a, b, c + 0.03, d + 0.03, G); curtain(a, b, c, d, G); } bed(x0 + 4, z0 + 4, R() < 0.5 ? 0 : 1, G, R() < 0.6, true); ivStand(x0 + 5.5, z0 + 3, G); }
    lockers('z', X, 102, 108, G, -1); bodyBag(108, 118, 0.2); bodyBag(109.5, 120.5, -0.3); bodyBag(107.5, 123, 1.2); table(106, 112, 2.0, 1.0, G, M.steelD);
    lamp(88, U - 0.2, 112, 'flick', 'x', { I: 0.5 }); lamp(100, U - 0.2, 124, 'off'); lamp(104, U - 0.2, 104, 'red'); writing('z', X, 122, 2.1, -1, 'FERTŐZÖTT', 7720, 3.0); mess(76, 100, 112, 128, 10);
    addSpawn(90, G, 114); addSpawn(102, G, 114); addSpawn(90, G, 125.5); addSpawn(108, G, 110); addSpawn(80, G, 126);
  }
  void flask;
  return K.finish({ name: 'TITKOS LABOR', fog: { c: new THREE.Color(0x010202), n: 1.5, f: 19 }, chunk: [28, 24] });
}
