// ============================================================
//  LAB LOBBY VR  –  kézzel mozgós VR lobby (WebXR + three.js)
// ============================================================
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { loadAvatarModel, createAvatar, avatarReady, modelInfo, PART_BIT } from './avatar.js';
import * as TX from './textures.js';
import { buildGameMap } from './gamemap.js';
import { MAP1 } from './map1.js';

// ---------------- beállítások ----------------
const GAME_VERSION = 'v38 – VR + PC';
const BLEED_TIME = 10;           // letépett kar után ennyi mp múlva elvérzik
const FORMS = ['player', 'monster1', 'monster2', 'monster3'];   // 0 = majom, 1 = karmos szörny, 2 = lövős szörny, 3 = ütős szörny
// sebzés (az életerő része): [alap majom célpont, szörny célpont]
//  1-es szörny karma: 5 / 16 karmolás, 3-as szörny karma (gyengébb): 18 / 14,
//  2-es szörny lövése: 5 / 10 lövés, 3-as szörny nagy ütése: 1 / 7 ütés
const DMG = { c1: [1 / 5, 1 / 16], c3: [1 / 18, 1 / 14], s: [1 / 5, 1 / 23], p: [1, 1 / 7] };
const PUNCH_SPEED = 2.2;         // ennél gyorsabban mozgó kéz (ravasz lenyomva) = nagy ütés (3-as szörny)
const PUNCH_KNOCK = 8.5;         // az ütés ennyire löki el (m/mp)
const KO_SPEED = 1.7;            // leütéshez legalább ilyen gyors ütés kell
const KO_PLAYER_T = 5;           // a 2-es szörny bal kezes ütése: ennyi mp-ig fekszik a majom
const KO_MONSTER_T = 7;          // a majom fejre ütése: ennyi mp-ig ájult a szörny
const KO_MONSTER_CD = 16;        // felkelés után ennyi mp-ig nem lehet újra leütni a szörnyet
const SLAM_SPEED = 4.5;          // ennél gyorsabban falnak csapódva meghal (eldobás után)
const SHOT_SPEED = 22;
const DEAD_TIME = 4;             // ennyi mp után újraéledsz
const SANDBOX_SPAWN = new THREE.Vector3(11.2, 0.6, 6.4);
const MIRROR_LAYER = 5;          // csak a tükör kamerája látja ezt a réteget
const HAND_R = 0.06;             // kéz ütköző sugara (= a kézfej mérete)
const BODY_OFFSET = 0.5;         // test ütköző a fej alatt ennyivel
const BODY_R = 0.25;             // test ütköző sugara (kisebb: guggolva sem akad a földbe)
const HEAD_R = 0.18;
const GRAVITY = 9.8;
const MAX_SPEED = 11.0;          // max dobás sebesség
const VEL_MULT = 1.4;            // dobás erősítés (ugrás)
const STRONG_PUSH = 1.4;         // ennél erősebb lökésnél extra erősítés jár
const STRONG_MULT = 1.85;         // erős lökés erősítése (a VEL_MULT helyett, fokozatos átmenettel)
const VEL_WINDOW = 0.2;          // az elengedés előtti ennyi mp-ben a LEGERŐSEBB lökés számít
const VEL_AVG = 3;               // (ennyi egymás utáni képkocka átlaga, a remegés ellen)
const JUMP_MIN = 0.25;           // ennél lassabb elengedésnél nincs extra lökés
const RELEASE_DIST = 0.003;      // ha a kezet ennyinél jobban elhúzod a felülettől, elenged (a kéz csak tolni tud)
const SLIDE = 0;                 // csúszás a felület mentén (0 = tapad, mint Gillában)
const GROUND_FRICTION = 10;      // földet érve gyorsan megállsz (nem csúszol tovább)
const WALL_FRICTION = 9.0;       // falon (majom, karmos szörny) a kéz nem tapad: lassan csúszol, súrlódsz
const WALL_PUSH_MIN = 0.35;      // a fal felé tolt kéz ennél gyorsabb mozgása = ellököd magad
const WALL_JUMP = 4.6;           // ennyivel lök el a faltól (nem kell erősen tolni, elég ha ellököd magad)
const CLIMB_LAUNCH = 2.0;        // a lövős szörny ennél erősebb lökésnél elugrik a falról (markolattal is)
const SNAP_TURN = Math.PI / 4;   // jobb kar botkormány: 45° fordulás (opcionális)
const NET_HZ = 15;               // hálózati frissítés / mp (kicsi terhelés)
const MAX_PLAYERS = 15;
const NET_PREFIX = 'lablobbyvr-x7q-';
const SPAWN = new THREE.Vector3(-4.5, 0.6, -4.2);

const COLORS = [
  null,
  { name: 'ZÖLD',      hex: 0x2ecc40 },
  { name: 'KÉK',       hex: 0x2266ff },
  { name: 'LILA',      hex: 0x8e44ad },
  { name: 'SÁRGA',     hex: 0xf1c40f },
  { name: 'PIROS',     hex: 0xe53935 },
  { name: 'RÓZSASZÍN', hex: 0xff7eb6 },
  { name: 'SZÜRKE',    hex: 0x8a8a8a },
  { name: 'FEHÉR',     hex: 0xf2f2f2 },
  { name: 'FEKETE',    hex: 0x262626 },
];

function store(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
function load(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }

let myColor = parseInt(load('lab_color', '1'), 10);
if (!(myColor >= 1 && myColor <= 9)) myColor = 1;

// --- játékos név (a fej fölött látszik) ---
const NAME_MAX = 12;
const cleanName = s => String(s || '').toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, NAME_MAX);
let myName = cleanName(load('lab_name', ''));
if (!myName) { myName = 'MAJOM' + (100 + Math.floor(Math.random() * 900)); store('lab_name', myName); }

// névtábla: a fej fölött lebegő felirat (mindig a néző felé fordul)
function makeNameTag(text, mirrored = false) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  spr.scale.set(0.56, 0.14, 1);
  spr.renderOrder = 10;
  spr.userData.setText = t => {
    const g = c.getContext('2d');
    g.clearRect(0, 0, 512, 128);
    g.font = 'bold 64px monospace';
    const w = Math.min(500, g.measureText(t).width + 48);
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.beginPath(); g.roundRect((512 - w) / 2, 18, w, 92, 26); g.fill();
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    // (a tükörben látott saját nevet fordítva rajzoljuk, hogy a tükörben olvasható legyen)
    g.save(); if (mirrored) { g.translate(512, 0); g.scale(-1, 1); }
    g.fillText(t, 256, 66); g.restore();
    tex.needsUpdate = true;
  };
  spr.userData.setText(text);
  return spr;
}
const NAME_TAG_UP = 0.34; // ennyivel a szem fölött

// ---------------- renderer / scene ----------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(1);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x161a17);
scene.fog = new THREE.Fog(0x1a1f1b, 11, 26);

const rig = new THREE.Group();
rig.position.copy(SPAWN);
scene.add(rig);
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.03, 60);
camera.position.set(0, 0.9, 0);
camera.rotation.order = 'YXZ';
rig.add(camera);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------- fények ----------------
function addLight(l) { l.layers.enable(MIRROR_LAYER); scene.add(l); return l; }
addLight(new THREE.HemisphereLight(0xe6efe6, 0x2e342f, 1.45));
const sun = addLight(new THREE.DirectionalLight(0xfff8ec, 1.1));
sun.position.set(3, 8, 4);
const redLight = addLight(new THREE.PointLight(0xff2020, 6, 7, 2));
redLight.position.set(-7.3, 3.4, 1.5);
const flickerLight = addLight(new THREE.PointLight(0xdfffe8, 0, 6, 2));
flickerLight.position.set(4, 4.6, 4.5);

// ---------------- anyagok ----------------
const M = {
  floor: new THREE.MeshLambertMaterial({ map: TX.floorTexture() }),
  wall: new THREE.MeshLambertMaterial({ map: TX.wallTexture(1) }),
  wall2: new THREE.MeshLambertMaterial({ map: TX.wallTexture(21) }),
  ceil: new THREE.MeshLambertMaterial({ map: TX.ceilingTexture() }),
  dark: new THREE.MeshLambertMaterial({ color: 0x353a36 }),
  metal: new THREE.MeshLambertMaterial({ color: 0x7f8781 }),
  rusty: new THREE.MeshLambertMaterial({ color: 0x6d5a48 }),
  pipe: new THREE.MeshPhongMaterial({ color: 0x2c5e41, shininess: 40, specular: 0x334433 }),
  pipeGrey: new THREE.MeshPhongMaterial({ color: 0x666d6a, shininess: 30, specular: 0x333333 }),
  hazard: new THREE.MeshLambertMaterial({ map: (() => { const t = new THREE.CanvasTexture((() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#d9a900'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#1a1a1a'; for (let i = -2; i < 4; i++) { g.beginPath(); g.moveTo(i * 64, 128); g.lineTo(i * 64 + 32, 128); g.lineTo(i * 64 + 160, 0); g.lineTo(i * 64 + 128, 0); g.fill(); } for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(60,45,20,0.3)'; g.fillRect(Math.random() * 128, Math.random() * 128, 3, 3); } return c; })()); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 1); return t; })() }),
  lamp: new THREE.MeshBasicMaterial({ color: 0xf4fff6 }),
  lampOff: new THREE.MeshBasicMaterial({ color: 0x2a2e2b }),
  red: new THREE.MeshBasicMaterial({ color: 0xff2a2a }),
  green: new THREE.MeshBasicMaterial({ color: 0x3dff7a }),
  wood: new THREE.MeshLambertMaterial({ color: 0x5e3520 }),
  crateA: new THREE.MeshLambertMaterial({ map: TX.crateTexture(4, 'LAB-07', true) }),
  crateB: new THREE.MeshLambertMaterial({ map: TX.crateTexture(14, 'B-SZINT', false) }),
  crateC: new THREE.MeshLambertMaterial({ map: TX.crateTexture(24, 'MINTA 13', true) }),
  table: new THREE.MeshPhongMaterial({ color: 0xd9dbd8, shininess: 50, specular: 0x444444 }),
  beige: new THREE.MeshLambertMaterial({ color: 0xc9c0a6 }),
  glass: new THREE.MeshPhongMaterial({ color: 0x9fe0ff, transparent: true, opacity: 0.22, depthWrite: false, shininess: 100, specular: 0xffffff }),
  liquid: new THREE.MeshBasicMaterial({ color: 0x2bd96b, transparent: true, opacity: 0.7 }),
  vent: new THREE.MeshLambertMaterial({ map: TX.ventTexture() }),
  cable: new THREE.MeshLambertMaterial({ color: 0x1b1d1c }),
};

// ---------------- világ + ütközők ----------------
// THREE.Box3 listák: a lobby/előtér/sandbox/játék váró és a játék pálya külön (mindig az számít, ahol éppen vagy)
const lobbyColliders = [];
let colliders = lobbyColliders;
function addBox(w, h, d, x, y, z, mat, collide = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  scene.add(m);
  if (collide) lobbyColliders.push(new THREE.Box3(new THREE.Vector3(x - w / 2, y - h / 2, z - d / 2), new THREE.Vector3(x + w / 2, y + h / 2, z + d / 2)));
  return m;
}
function addCollider(b) { if (!lobbyColliders.includes(b)) lobbyColliders.push(b); }
function removeCollider(b) { const i = lobbyColliders.indexOf(b); if (i >= 0) lobbyColliders.splice(i, 1); }
const box3 = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
function addCyl(r, h, x, y, z, mat, axis = 'y', seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat);
  m.position.set(x, y, z);
  if (axis === 'x') m.rotation.z = Math.PI / 2;
  if (axis === 'z') m.rotation.x = Math.PI / 2;
  scene.add(m);
  return m;
}
// matrica (folt, penész, tábla) falra/padlóra
function addDecal(tex, w, h, pos, normal, { shiny = false, color = 0xffffff, opacity = 1, rotZ = 0 } = {}) {
  const mat = shiny
    ? new THREE.MeshPhongMaterial({ map: tex, color, transparent: true, opacity, shininess: 90, specular: 0x8899aa, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
    : new THREE.MeshLambertMaterial({ map: tex, color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.copy(pos).addScaledVector(normal, 0.012);
  m.lookAt(_tmpV.copy(m.position).add(normal));
  m.rotateZ(rotZ);
  scene.add(m);
  return m;
}
const _tmpV = new THREE.Vector3();
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const animated = []; // { update(dt, t) }
let lobbyDoorGroup = null; const doorLights = [];

function buildLab() {
  const H = 5;
  addBox(16, 0.2, 16, 0, -0.1, 0, M.floor);
  addBox(16, 0.2, 16, 0, H + 0.1, 0, M.ceil);
  addBox(0.2, H, 16, -8.1, H / 2, 0, M.wall);
  // jobb fal: középen ajtónyílás (z -1.45..1.45, 3.3 m magas)
  addBox(0.2, H, 6.55, 8.1, H / 2, -4.725, M.wall2);
  addBox(0.2, H, 6.55, 8.1, H / 2, 4.725, M.wall2);
  addBox(0.2, H - 3.3, 2.9, 8.1, 3.3 + (H - 3.3) / 2, 0, M.wall2);
  addBox(16, H, 0.2, 0, H / 2, -8.1, M.wall2);
  addBox(16, H, 0.2, 0, H / 2, 8.1, M.wall);
  // sötét lábazat csík
  addBox(15.98, 0.35, 0.04, 0, 0.175, -7.98, M.dark, false);
  addBox(15.98, 0.35, 0.04, 0, 0.175, 7.98, M.dark, false);
  addBox(0.04, 0.35, 15.98, -7.98, 0.175, 0, M.dark, false);
  addBox(0.04, 0.35, 15.98, 7.98, 0.175, 0, M.dark, false);
  // zöld csík a falon
  addBox(15.98, 0.18, 0.05, 0, 3.6, -7.97, M.pipe, false);
  addBox(0.05, 0.18, 15.98, 7.97, 3.6, 0, M.pipe, false);
  addBox(0.05, 0.18, 15.98, -7.97, 3.6, 0, M.pipe, false);
  addBox(15.98, 0.18, 0.05, 0, 3.6, 7.97, M.pipe, false);

  // csövek a plafonon + bilincsek
  addCyl(0.12, 16, -6.8, 4.6, 0, M.pipe, 'z');
  addCyl(0.08, 16, -6.4, 4.7, 0, M.pipeGrey, 'z');
  addCyl(0.1, 16, 6.9, 4.65, 0, M.pipeGrey, 'z');
  addCyl(0.14, 16, 0, 4.7, 7.6, M.pipe, 'x');
  addCyl(0.06, 16, 0, 4.45, 7.75, M.rusty, 'x');
  for (let z = -7; z <= 7; z += 2) { addBox(0.5, 0.06, 0.06, -6.6, 4.82, z, M.dark, false); addCyl(0.135, 0.08, -6.8, 4.6, z, M.dark, 'z'); }
  // csőcsatlakozó szelep
  addCyl(0.18, 0.12, -6.8, 4.6, 2.2, M.rusty, 'z', 8);

  // lógó kábelek
  const cable = (pts, r = 0.022) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => V(...p)));
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, r, 6, false), M.cable));
  };
  cable([[-2, 4.98, -3], [-1.5, 4.2, -2.6], [-0.8, 4.0, -2.4], [0, 4.6, -2.2], [0.6, 4.98, -2]]);
  cable([[3, 4.98, 1], [3.2, 3.6, 1.3], [3.25, 3.1, 1.4]], 0.018);
  cable([[-1, 4.98, 5], [0, 4.3, 5.3], [1.4, 4.5, 5.6], [2.2, 4.98, 5.8]]);

  // mennyezeti lámpák (egy villog, egy kiégett)
  for (const x of [-4, 0, 4]) for (const z of [-4.5, 0, 4.5]) {
    addBox(1.4, 0.08, 0.45, x, 4.95, z, M.dark, false);
    const dead = (x === 0 && z === 4.5);
    const lampMesh = addBox(1.3, 0.02, 0.36, x, 4.9, z, dead ? M.lampOff : M.lamp.clone(), false);
    if (x === 4 && z === 4.5) {
      const mat = lampMesh.material;
      let next = 0, on = true;
      animated.push({ update(dt, t) {
        if (t > next) { on = !on; next = t + (on ? 0.4 + Math.random() * 2.5 : 0.04 + Math.random() * 0.18); }
        mat.color.setHex(on ? 0xf4fff6 : 0x303431); flickerLight.intensity = on ? 3 : 0;
      } });
    }
  }
  // leszakadt mennyezeti panel
  const broken = addBox(1.2, 0.04, 1.2, -1.6, 4.55, 2.6, M.ceil, false);
  broken.rotation.set(0.55, 0.2, 0.3);
  addBox(1.2, 0.02, 1.2, -1.6, 4.99, 2.2, new THREE.MeshBasicMaterial({ color: 0x0b0c0b }), false); // lyuk a plafonon

  // piros riasztó lámpák a bal falon (lassan pulzálnak)
  const redMat = M.red;
  for (const z of [1.5, -1.5]) {
    addBox(0.12, 0.5, 0.5, -7.94, 3.4, z, M.dark, false);
    addBox(0.06, 0.38, 0.38, -7.86, 3.4, z, redMat, false);
  }
  animated.push({ update(dt, t) { const k = 0.55 + 0.45 * Math.sin(t * 2.2); redLight.intensity = 2 + 5 * k; redMat.color.setRGB(0.5 + 0.5 * k, 0.08, 0.08); } });

  // nagy biztonsági ajtó a jobb falon
  addBox(0.15, 3.4, 0.35, 7.92, 1.7, -1.6, M.hazard, false);
  addBox(0.15, 3.4, 0.35, 7.92, 1.7, 1.6, M.hazard, false);
  addBox(0.15, 0.35, 3.55, 7.92, 3.5, 0, M.hazard, false);
  {
    // az ajtó lap felfelé csúszik (gombbal nyílik)
    const g = new THREE.Group(); scene.add(g);
    const parts = [
      addBox(0.1, 3.3, 2.9, 7.96, 1.65, 0, M.metal, false),
      addBox(0.12, 0.08, 2.9, 7.9, 1.65, 0, M.dark, false),
      addBox(0.06, 0.5, 0.8, 7.88, 2.4, 0, M.glass, false),
      addBox(0.06, 0.5, 0.8, 8.04, 2.4, 0, M.glass, false),
      addDecal(TX.scratchDecal(8), 0.9, 0.9, V(7.9, 1.3, -0.6), V(-1, 0, 0), { rotZ: 0.3 }),
    ];
    for (const p of parts) g.attach(p);
    lobbyDoorGroup = g;
  }
  doorLights.push(addBox(0.06, 0.12, 0.12, 7.86, 3.9, -0.4, M.green.clone(), false));
  doorLights.push(addBox(0.06, 0.12, 0.12, 7.86, 3.9, 0.4, M.red.clone(), false));
  // tábla
  addDecal(TX.warningSign('VESZÉLY', 'BIOLÓGIAI ANYAG'), 1.0, 0.75, V(7.98, 3.25, -3.2), V(-1, 0, 0)); // az emelvény fölött a falon
  addDecal(TX.warningSign('TILOS', 'BELÉPNI'), 0.8, 0.6, V(-2.2, 2.2, 7.98), V(0, 0, -1));

  // szellőzők
  for (const [x, z, nx, nz] of [[-7.99, -1.0, 1, 0], [7.99, 5.2, -1, 0], [2.5, -7.99, 0, 1]]) {
    const v = addDecal(TX.ventTexture(), 0.9, 0.6, V(x, 4.0, z), V(nx, 0, nz));
    v.material.transparent = false; v.material.depthWrite = true;
  }

  // ---- kosz, nedvesség, penész foltok ----
  const stain = TX.waterStainDecal(5), stain2 = TX.waterStainDecal(15), mold = TX.moldDecal(6), mold2 = TX.moldDecal(16);
  addDecal(stain, 1.4, 2.8, V(-7.98, 3.4, -2.8), V(1, 0, 0), { shiny: true });            // nedves csík a bal falon
  addDecal(stain2, 1.2, 3.2, V(1.5, 3.2, -7.98), V(0, 0, 1), { shiny: true });
  addDecal(stain, 1.6, 3.0, V(7.98, 3.3, 4.0), V(-1, 0, 0), { shiny: true });
  addDecal(stain2, 1.0, 2.4, V(-5.0, 3.6, 7.98), V(0, 0, -1), { shiny: true });
  addDecal(mold, 2.2, 1.6, V(-7.98, 0.75, 2.4), V(1, 0, 0));                              // penész a sarokban
  addDecal(mold2, 1.8, 1.3, V(5.5, 0.6, 7.98), V(0, 0, -1));
  addDecal(mold, 1.6, 1.2, V(-6.8, 4.98, 1.0), V(0, -1, 0));                              // penész a plafonon a cső mellett
  addDecal(mold2, 1.4, 1.0, V(7.98, 4.4, -6.2), V(-1, 0, 0));

  // tócsák a padlón (fényes, nedves)
  const pud = TX.puddleDecal(7), pud2 = TX.puddleDecal(17);
  const puddle = (tex, w, h, x, z, rot) => {
    const mat = new THREE.MeshPhongMaterial({ color: 0x1d2a26, alphaMap: tex, transparent: true, opacity: 0.6, shininess: 120, specular: 0xbfd0cc, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(x, 0.006, z); scene.add(m);
  };
  puddle(pud, 2.0, 1.6, -6.8, 2.2, 0.4);
  puddle(pud2, 1.4, 1.2, 0.0, 4.6, 1.2);
  puddle(pud, 1.2, 1.0, 6.6, 6.6, 2.0);
  puddle(pud2, 1.0, 0.8, -2.3, -2.0, 0.7);

  // csöpögés a rozsdás szelepből a tócsába
  const dropGeo = new THREE.SphereGeometry(0.018, 6, 4);
  const dropMat = new THREE.MeshPhongMaterial({ color: 0x9fc3c0, shininess: 100, transparent: true, opacity: 0.8 });
  for (let i = 0; i < 3; i++) {
    const d = new THREE.Mesh(dropGeo, dropMat); d.scale.y = 1.6; scene.add(d);
    const off = i / 3;
    animated.push({ update(dt, t) {
      const p = ((t * 0.55 + off) % 1); const y = 4.45 - p * p * 4.44;
      d.position.set(-6.8, Math.max(0.02, y), 2.2);
    } });
  }

  // labor asztalok + lombikok
  for (const [x, z] of [[2, 0.5], [2, 3.5]]) {
    addBox(2.4, 0.08, 1.0, x, 0.7, z, M.table);
    addBox(2.2, 0.66, 0.9, x, 0.33, z, M.metal);
    addBox(2.2, 0.04, 0.02, x, 0.5, z + 0.46, M.dark, false);
    addCyl(0.06, 0.22, x - 0.6, 0.85, z, M.liquid);
    addCyl(0.05, 0.3, x - 0.3, 0.89, z + 0.2, M.glass);
    addCyl(0.07, 0.18, x + 0.5, 0.83, z - 0.1, new THREE.MeshBasicMaterial({ color: 0x3fc4ff, transparent: true, opacity: 0.8 }));
    const tipped = addCyl(0.05, 0.28, x + 0.85, 0.79, z + 0.2, M.glass); tipped.rotation.z = Math.PI / 2; // feldőlt lombik
  }
  addDecal(TX.moldDecal(26), 0.7, 0.5, V(2.85, 0.745, 3.7), V(0, 1, 0), { color: 0x99ff99 }); // kiömlött zöld folyadék

  // minta-tartályok (zöld folyadék, buborékok)
  const bubbleGeo = new THREE.SphereGeometry(0.03, 6, 4);
  const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xbfffd2, transparent: true, opacity: 0.6 });
  for (const z of [3.5, 5.5]) {
    addCyl(0.55, 2.6, -6.5, 1.3, z, M.glass, 'y', 20);
    addCyl(0.5, 2.0, -6.5, 1.05, z, M.liquid, 'y', 20);
    addCyl(0.62, 0.25, -6.5, 0.12, z, M.dark, 'y', 20);
    addCyl(0.62, 0.25, -6.5, 2.65, z, M.dark, 'y', 20);
    addCyl(0.04, 2.2, -6.5, 3.85, z, M.pipeGrey);              // cső a plafonba
    colliders.push(new THREE.Box3(new THREE.Vector3(-7.1, 0, z - 0.6), new THREE.Vector3(-5.9, 2.8, z + 0.6)));
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(bubbleGeo, bubbleMat); scene.add(b);
      const ox = (Math.random() - 0.5) * 0.6, oz = (Math.random() - 0.5) * 0.6, sp = 0.25 + Math.random() * 0.35, off = Math.random();
      animated.push({ update(dt, t) { const p = (t * sp + off) % 1; b.position.set(-6.5 + ox + Math.sin(t * 3 + off * 9) * 0.03, 0.3 + p * 1.7, z + oz); } });
    }
  }

  // zöld ládák (rendesen kidolgozva) + emelvény a mászáshoz
  const crate = (w, h, d, x, y, z, mat, rotY = 0) => { const m = addBox(w, h, d, x, y, z, mat); m.rotation.y = rotY; return m; };
  crate(1, 1, 1, 3.6, 0.5, -3, M.crateA);
  crate(1, 1, 1, 4.7, 0.5, -3.4, M.crateB);
  crate(1, 2, 1, 5.3, 1.0, -4.6, M.crateC);
  crate(1.2, 0.8, 1.2, 0.5, 0.4, -6.8, M.crateB);
  crate(0.8, 0.6, 0.8, 0.7, 1.1, -6.9, M.crateA, 0.25);
  crate(0.9, 0.9, 0.9, -1.0, 0.45, 6.6, M.crateC, 0.4);
  crate(0.9, 0.9, 0.9, 0.1, 0.45, 6.9, M.crateA, -0.2);
  // emelvény: z -8 .. -2.2 (nem lóg az ajtóba, ami z -1.8-tól kezdődik)
  const PZ0 = -8, PZ1 = -2.2, PZC = (PZ0 + PZ1) / 2, PL = PZ1 - PZ0;
  addBox(2.8, 0.2, PL, 6.6, 2.5, PZC, M.metal);
  // korlát két szakaszban, közte rés a ládák fölött (ott lehet felmászni)
  const railSeg = (z0, z1) => {
    const len = z1 - z0, zc = (z0 + z1) / 2;
    for (let z = z0; z <= z1 + 0.01; z += Math.max(0.5, len / Math.max(1, Math.round(len / 1.1)))) addCyl(0.04, 1.0, 5.25, 3.1, z, M.dark);
    addCyl(0.04, 1.0, 5.25, 3.1, z1, M.dark);
    addBox(0.06, 0.06, len, 5.25, 3.6, zc, M.hazard, false);
    addBox(0.04, 0.04, len, 5.25, 3.1, zc, M.dark, false);
    // ütköző (hitbox) a korlátnak
    colliders.push(new THREE.Box3(new THREE.Vector3(5.19, 2.6, z0 - 0.04), new THREE.Vector3(5.31, 3.65, z1 + 0.04)));
  };
  railSeg(-7.9, -5.3);
  railSeg(-3.9, -2.3);
  // tartóoszlopok (ütközővel)
  // az emelvény (x 5.2..8.0) végének két sarka alatt, kicsit beljebb
  const PZcol = PZ1 - 0.1;
  for (const x of [5.3, 7.9]) {
    addCyl(0.08, 2.4, x, 1.2, PZcol, M.dark);
    addBox(0.24, 0.04, 0.24, x, 0.02, PZcol, M.dark, false);       // talp
    colliders.push(new THREE.Box3(new THREE.Vector3(x - 0.08, 0, PZcol - 0.08), new THREE.Vector3(x + 0.08, 2.4, PZcol + 0.08)));
  }

  // polc a hátsó falon
  addBox(2.5, 0.06, 0.5, 3.2, 1.5, -7.75, M.metal);
  addBox(2.5, 0.06, 0.5, 3.2, 2.3, -7.75, M.metal);
  for (let i = 0; i < 5; i++) addCyl(0.08, 0.3, 2.2 + i * 0.5, 1.68, -7.75, i % 2 ? M.liquid : M.glass);

  // "LAB LOBBY" tábla (kicsit kopott)
  const sc = document.createElement('canvas'); sc.width = 512; sc.height = 128;
  { const g = sc.getContext('2d'); g.fillStyle = '#1b201d'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#3dff7a'; g.lineWidth = 6; g.strokeRect(6, 6, 500, 116);
    g.fillStyle = '#3dff7a'; g.font = 'bold 72px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('LAB LOBBY', 256, 68);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(20,25,20,${Math.random() * 0.6})`; g.fillRect(Math.random() * 512, Math.random() * 128, 3, 3); } }
  const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: st }));
  sign.position.set(-3.5, 2.6, -7.97);
  scene.add(sign);
}
buildLab();

// ============================================================
//  SZÁMÍTÓGÉP: monitor + billentyűzet
// ============================================================
const PC = { x: -3.5, deskTop: 0.55 };
addBox(2.4, PC.deskTop, 0.95, PC.x, PC.deskTop / 2, -7.52, M.wood);
addBox(2.44, 0.04, 0.99, PC.x, PC.deskTop + 0.02, -7.52, new THREE.MeshLambertMaterial({ color: 0x744327 }), false);

const SCR_W = 1024, SCR_H = 640;
const scrCanvas = document.createElement('canvas'); scrCanvas.width = SCR_W; scrCanvas.height = SCR_H;
const scrCtx = scrCanvas.getContext('2d');
const scrTex = new THREE.CanvasTexture(scrCanvas); scrTex.colorSpace = THREE.SRGBColorSpace;
const scrMat = new THREE.MeshBasicMaterial({ map: scrTex });   // közös: mindkét gép képernyője (spectatorkor élő kép)
const specLabelCanvas = document.createElement('canvas'); specLabelCanvas.width = 512; specLabelCanvas.height = 48;
const specLabelTex = new THREE.CanvasTexture(specLabelCanvas); specLabelTex.colorSpace = THREE.SRGBColorSpace;
const specLabelMat = new THREE.MeshBasicMaterial({ map: specLabelTex, transparent: true }); specLabelMat.visible = false;
const monSpots = [];   // a monitorok (képernyők) helye: ezek előtt állva működik a spectator

const monitor = new THREE.Group();
monitor.position.set(PC.x, PC.deskTop + 0.04, -7.72);
monitor.rotation.x = -0.12;
scene.add(monitor);
{
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.76, 0.14), M.beige); body.position.y = 0.48; monitor.add(body);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, 0.25), M.beige); back.position.set(0, 0.48, -0.17); monitor.add(back);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.25), M.beige); stand.position.y = 0.05; monitor.add(stand);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.6), scrMat);
  screen.position.set(0, 0.5, 0.071); monitor.add(screen);
  // spectator felirat a kép alján (csak nézéskor látszik)
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.09), specLabelMat);
  lab.position.set(0, 0.245, 0.073); monitor.add(lab);
  for (const x of [-0.08, 0.08]) { const k = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 10), M.dark); k.rotation.x = Math.PI / 2; k.position.set(x, 0.135, 0.075); monitor.add(k); }
  monitor.updateMatrixWorld(true); monSpots.push(monitor.localToWorld(new THREE.Vector3(0, 0.5, 0.1)));
}

// billentyűzet
const KB_PITCH = 0.08, KB_SIZE = 0.066, KB_H = 0.03;
const keyboard = new THREE.Group();
keyboard.position.set(PC.x, PC.deskTop + 0.04, -7.28);
scene.add(keyboard);
const KB_COLS = 14.2;
const kbWidth = KB_COLS * KB_PITCH + 0.06;
const kbDepth = 5 * KB_PITCH + 0.06;
{
  const base = new THREE.Mesh(new THREE.BoxGeometry(kbWidth, 0.04, kbDepth), M.beige);
  base.position.y = 0.02; keyboard.add(base);
}
const keys = [];
function keyLabelTex(label, wUnits) {
  const c = document.createElement('canvas'); c.width = 64 * wUnits; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#ebebe6'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#222'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${label.length > 2 ? 22 : 36}px sans-serif`;
  g.fillText(label, c.width / 2, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function addKey(code, label, col, row, wCols = 1) {
  const w = KB_SIZE + (wCols - 1) * KB_PITCH;
  const top = new THREE.MeshLambertMaterial({ map: keyLabelTex(label, wCols) });
  const side = new THREE.MeshLambertMaterial({ color: 0xd2d2cc });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, KB_H, KB_SIZE), [side, side, top, side, side, side]);
  const x = -kbWidth / 2 + 0.03 + col * KB_PITCH + w / 2;
  const z = -kbDepth / 2 + 0.03 + row * KB_PITCH + KB_SIZE / 2;
  mesh.position.set(x, 0.04 + KB_H / 2, z);
  mesh.userData.code = code;
  keyboard.add(mesh);
  keys.push({ code, mesh, baseY: mesh.position.y, box: new THREE.Box3(), pressT: 0 });
}
'123456789'.split('').forEach((c, i) => addKey(c, c, i, 0));
'QWERTYUIOP'.split('').forEach((c, i) => addKey(c, c, 0.25 + i, 1));
'ASDFGHJKL'.split('').forEach((c, i) => addKey(c, c, 0.5 + i, 2));
'ZXCVBNM'.split('').forEach((c, i) => addKey(c, c, 0.75 + i, 3));
addKey('LEAVE', 'KILÉP', 8.0, 3, 2);
addKey('DELETE', 'DELETE', 11.0, 0, 3);
addKey('ENTER', 'ENTER', 11.0, 1, 3);
addKey('UP', '▲', 12.0, 2);
addKey('LEFT', '◀', 11.0, 3);
addKey('DOWN', '▼', 12.0, 3);
addKey('RIGHT', '▶', 13.0, 3);
addKey('JOIN', 'JOIN PLAYERS', 3.0, 4, 8);
scene.updateMatrixWorld(true);
for (const k of keys) { k.box.setFromObject(k.mesh); k.box.max.y += 0.035; k.box.expandByScalar(0.008); }
const kbBounds = new THREE.Box3(); for (const k of keys) kbBounds.union(k.box);

// --- számítógép állapot ---
const pc = { menu: 0, code: '', msg: '' };
const MENU = ['ROOM KÓD', 'COLOR', 'NAME', 'SPECTATOR'];
let screenDirty = true;

function drawScreen() {
  const g = scrCtx;
  g.fillStyle = '#0d5a16'; g.fillRect(0, 0, SCR_W, SCR_H);
  g.fillStyle = 'rgba(0,0,0,0.08)'; for (let y = 0; y < SCR_H; y += 4) g.fillRect(0, y, SCR_W, 2);
  g.textBaseline = 'top'; g.fillStyle = '#c8ffc0';
  g.font = 'bold 34px monospace';
  MENU.forEach((m, i) => {
    if (i === pc.menu) { g.fillStyle = '#c8ffc0'; g.fillRect(24, 40 + i * 52, 250, 44); g.fillStyle = '#0d5a16'; }
    else g.fillStyle = '#c8ffc0';
    g.fillText(m, 36, 46 + i * 52);
  });
  g.fillStyle = '#c8ffc0'; g.fillRect(292, 30, 3, SCR_H - 60);
  g.font = 'bold 22px monospace'; g.fillText('▲▼ VÁLASZT', 36, SCR_H - 70);
  const X = 320; let y = 44;
  const line = (t, size = 30) => { g.font = `bold ${size}px monospace`; g.fillText(t, X, y); y += size + 16; };
  g.fillStyle = '#c8ffc0';
  if (pc.menu === 0) {
    line('LAB OS ' + GAME_VERSION.split(' ')[0] + ' - SZERVEREK', 34);
    line('ÍRJ BE EGY KÓDOT, MAJD ENTER:', 24);
    line('KÓD: ' + pc.code + (Math.floor(performance.now() / 500) % 2 ? '_' : ' '), 40);
    line('ENTER = BELÉPÉS / LÉTREHOZÁS', 22);
    line('DELETE = TÖRLÉS   KILÉP = KILÉPÉS', 22);
    line('JOIN PLAYERS = ONLINE SZOBA JÁTÉKOSOKKAL', 22);
    y += 8;
    line('ÁLLAPOT: ' + net.status, 26);
    line('SZOBA: ' + (net.room || '-'), 26);
    line('JÁTÉKOSOK: ' + (net.room && net.connected ? (net.isHost ? net.conns.size : net.remotes.size) + 1 : 0), 26);
    if (net.connected && net.remotes.size) {
      const names = [...net.remotes.values()].map(r => r.n).join(', ');
      line('BENT: ' + (names.length > 34 ? names.slice(0, 33) + '…' : names), 22);
    }
    if (pc.msg) line(pc.msg, 22);
  } else if (pc.menu === 2) {
    line('NÉV BEÁLLÍTÁS', 34);
    line('ÍRD BE A NEVED (MAX ' + NAME_MAX + ' BETŰ):', 24);
    line('NÉV: ' + myName + (Math.floor(performance.now() / 500) % 2 ? '_' : ' '), 40);
    line('DELETE = TÖRLÉS   ENTER = MENTÉS', 22);
    line('A NEVED A FEJED FÖLÖTT LÁTSZIK', 22);
    line('(A TÜKÖRBEN TE IS LÁTOD)', 22);
    if (pc.msg) { y += 8; line(pc.msg, 26); }
  } else if (pc.menu === 3) {
    line('SPECTATOR', 34);
    line('ITT NÉZHETED A FUTÓ JÁTÉKOT', 24);
    line('(ÉS HALLOD IS, AMI TÖRTÉNIK)', 24);
    y += 8;
    line(game.ph === 'play' ? 'JÁTÉK FUT - ÁLLJ A GÉP ELÉ' : 'MOST NINCS FUTÓ JÁTÉK...', 28);
    y += 8;
    line('PVP: EGY VÉLETLEN JÁTÉKOS SZEME', 22);
    line('BÚJÓCSKA: A SZÖRNY SZEME', 22);
    line('OROSZ RULETT: A SZOBA SARKÁBÓL', 22);
    line('◀ ▶ = MÁSIK JÁTÉKOS', 22);
  } else {
    line('SZÍN VÁLASZTÁS', 34);
    line('NYOMJ 1-9 SZÁMOT (VAGY ◀ ▶)', 22);
    for (let i = 1; i <= 9; i++) {
      const cy = y + (i - 1) * 46;
      const c = '#' + COLORS[i].hex.toString(16).padStart(6, '0');
      g.fillStyle = c; g.fillRect(X, cy, 34, 34);
      g.strokeStyle = '#c8ffc0'; g.lineWidth = 2; g.strokeRect(X, cy, 34, 34);
      g.fillStyle = '#c8ffc0'; g.font = 'bold 28px monospace';
      g.fillText((i === myColor ? '> ' : '  ') + i + '  ' + COLORS[i].name, X + 46, cy + 2);
    }
  }
  scrTex.needsUpdate = true;
}

function pressKey(code, kk) {
  const k = kk || keys.find(k => k.code === code); if (k) k.pressT = 0.15;
  if (!playSound('key', k ? k.mesh.getWorldPosition(new THREE.Vector3()) : null, 1.0)) beep(code.length === 1 ? 900 : 650, 0.04);
  pc.msg = '';
  if (code === 'JOIN') { autoJoin(true); pc.menu = 0; screenDirty = true; return; }
  if (code === 'UP') pc.menu = (pc.menu + MENU.length - 1) % MENU.length;
  else if (code === 'DOWN') pc.menu = (pc.menu + 1) % MENU.length;
  else if (pc.menu === 0) {
    if (code === 'DELETE') pc.code = pc.code.slice(0, -1);
    else if (code === 'ENTER') {
      if (pc.code.length === 0) pc.msg = 'ÍRJ BE ELŐBB EGY KÓDOT!';
      else joinRoom(pc.code);
    } else if (code === 'LEAVE') leaveRoom();
    else if (code.length === 1 && pc.code.length < 10) pc.code += code;
  } else if (pc.menu === 1) {
    if (/^[1-9]$/.test(code)) setColor(parseInt(code, 10));
    else if (code === 'LEFT') setColor(myColor === 1 ? 9 : myColor - 1);
    else if (code === 'RIGHT') setColor(myColor === 9 ? 1 : myColor + 1);
  } else if (pc.menu === 2) {
    if (code === 'DELETE') setName(myName.slice(0, -1), false);
    else if (code === 'ENTER') {
      if (!myName) pc.msg = 'ÍRJ BE ELŐBB EGY NEVET!';
      else { setName(myName, true); pc.msg = 'NÉV ELMENTVE: ' + myName; }
    } else if (code.length === 1 && myName.length < NAME_MAX) setName(myName + code, false);
  } else if (pc.menu === 3) {
    if (code === 'LEFT' || code === 'RIGHT') specNext(code === 'RIGHT' ? 1 : -1);
  }
  screenDirty = true;
}

// ============================================================
//  KEZEK / VR KONTROLLEREK
// ============================================================
// a kéz ütközőgömbje a kontroller markolatához képest (grip tér: -Z = hüvelykujj/felső rész,
// +Z = a markolat alja, -Y = az ujjak/előre). Lejjebb: a markolat alja felé.
// A hitbox = a látható kézfej: a kézfej közepe itt van, a gömb nagyjából az egész (kicsi) kézfejet lefedi.
const HAND_OFFSET = new THREE.Vector3(0, -0.02, 0.08);
const VIS_FRAC = 0;      // 0 = a látható kéz pontosan a hitboxon van
const handGeo = new THREE.SphereGeometry(HAND_R, 14, 10);
// a kéz ütközőpontjai: [0] = tenyér (nagy gömb), utána az ujjhegyek (kicsi gömbök)
const FINGER_R = 0.017;
function makeProbe(off, r) { return { off: off.clone(), r, tgt: new THREE.Vector3(), last: new THREE.Vector3() }; }
let fingerProbeData = null; // { left: [Vector3...], right: [...] } a karakterből
function setFingerProbes(h) {
  const list = fingerProbeData && fingerProbeData[h.side];
  h.probes.length = 1;
  if (list) for (const v of list) h.probes.push(makeProbe(v.clone().add(HAND_OFFSET), FINGER_R));
  h.justStarted = true; h.touching = false; h.cp = 0;
}
const myHandMat = new THREE.MeshLambertMaterial({ color: COLORS[myColor].hex });
const hands = [0, 1].map(i => {
  const grip = renderer.xr.getControllerGrip(i);
  rig.add(grip);
  const ray = renderer.xr.getController(i);   // célzó sugár (lövéshez)
  rig.add(ray);
  const mesh = new THREE.Mesh(handGeo, myHandMat); mesh.layers.enable(MIRROR_LAYER); scene.add(mesh);
  const h = {
    grip, ray, mesh, phys: new THREE.Vector3(), target: new THREE.Vector3(),
    wvel: new THREE.Vector3(), prevVis: new THREE.Vector3(), shotCool: 0, busy: false, grab: null, used: false,
    trig: false, gripBtn: false, b: false, trigDown: false, gripDown: false, bDown: false,
    gq: new THREE.Quaternion(), vis: new THREE.Vector3(), fing: [0, 0, 0], normal: new THREE.Vector3(0, 1, 0),
    probes: [makeProbe(HAND_OFFSET, HAND_R)], cp: 0, cphys: new THREE.Vector3(), shift: new THREE.Vector3(),
    active: false, touching: false, gamepad: null, side: i === 0 ? 'left' : 'right', inKeys: new Set(), justStarted: true, turnReady: true,
  };
  grip.addEventListener('connected', e => { h.gamepad = e.data.gamepad || null; h.side = e.data.handedness || h.side; h.active = true; h.justStarted = true; setFingerProbes(h); });
  grip.addEventListener('disconnected', () => { h.active = false; h.touching = false; h.gamepad = null; });
  return h;
});
// ujjak a gombokra (xr-standard: 0 = ravasz, 1 = markolat, 4 = A / X)
//  ravasz -> középső ujj, A/X -> hüvelykujj, markolat (oldalsó gomb) -> kisujj
function readFingers(h, dt) {
  const bt = h.gamepad && h.gamepad.buttons ? h.gamepad.buttons : [];
  const val = b => b ? (b.value || (b.pressed ? 1 : 0)) : 0;
  const goal = [
    bt[4] ? (bt[4].pressed ? 1 : (bt[4].touched ? 0.3 : 0)) : 0, // hüvelyk
    val(bt[0]),                                                   // középső
    val(bt[1]),                                                   // kis
  ];
  const k = 1 - Math.exp(-25 * dt);
  for (let i = 0; i < 3; i++) h.fing[i] += (goal[i] - h.fing[i]) * k;
}
const handBySide = side =>hands.find(h => h.side === side) || (side === 'left' ? hands[0] : hands[1]);
// gombok: 0 = ravasz ("use active tool"), 1 = markolat, 5 = B / Y
function readButtons(h) {
  const bt = h.gamepad && h.gamepad.buttons ? h.gamepad.buttons : [];
  const pr = i => !!(bt[i] && (bt[i].pressed || bt[i].value > 0.6));
  const trig = pr(0), grip = pr(1), b = pr(5);
  h.trigDown = trig && !h.trig; h.gripDown = grip && !h.gripBtn; h.bDown = b && !h.b;
  h.trig = trig; h.gripBtn = grip; h.b = b; h.used = false;
}
function haptic(h, strength, ms) {
  try { const a = h.gamepad && h.gamepad.hapticActuators && h.gamepad.hapticActuators[0]; if (a) a.pulse(strength, ms); } catch (e) {}
}

// ============================================================
//  SAJÁT KARAKTER (tükörben teljes, első személyben a karok)
// ============================================================
let myMirrorAvatar = null, myFPAvatar = null;
// saját névtábla: csak a tükörben látszik (magadat felülről nem látod)
const myTag = makeNameTag(myName, true);
myTag.layers.set(MIRROR_LAYER);
scene.add(myTag);
function setName(n, save) {
  myName = cleanName(n);
  myTag.userData.setText(myName || ' ');
  if (save || myName) store('lab_name', myName);
  screenDirty = true;
}
function setColor(i) {
  myColor = i; store('lab_color', String(i));
  myHandMat.color.setHex(COLORS[i].hex);
  if (myMirrorAvatar) myMirrorAvatar.setColor(COLORS[i].hex);
  if (myFPAvatar) myFPAvatar.setColor(COLORS[i].hex);
  screenDirty = true;
}
// több helyen is keressük a modellt (ha a feltöltésnél a mappa elveszett)
async function loadModelAny(key) {
  let lastErr;
  for (const u of ['models/' + key + '.dae', key + '.dae', 'LabLobbyVR/models/' + key + '.dae']) {
    try { await loadAvatarModel(u, key); return; } catch (e) { lastErr = e; }
  }
  throw lastErr;
}
loadModelAny('player').then(() => {
  rebuildMyAvatars();
  for (const r of net.remotes.values()) attachRemoteAvatar(r);
  initNPCs();
  window.__modelInfo = { ok: true };
  // a szörnyek a háttérben töltődnek
  for (const k of ['monster1', 'monster2', 'monster3']) loadModelAny(k).then(() => { for (const r of net.remotes.values()) attachRemoteAvatar(r); }).catch(err => console.warn('Szörny modell hiba', k, err));
}).catch(err => console.warn('Modell betöltési hiba, gömb kezek maradnak', err));

// ============================================================
//  TÜKÖR – csak a játékost mutatja
// ============================================================
const MIRROR_BG = new THREE.Color(0x0e1116);
const mirror = new Reflector(new THREE.PlaneGeometry(2.0, 2.0), {
  textureWidth: 512, textureHeight: 512, color: 0xb8c4cc, clipBias: 0.003,
});
mirror.position.set(-7.96, 1.15, -5.6);
mirror.rotation.y = Math.PI / 2;
scene.add(mirror);
if (mirror.camera) mirror.camera.layers.set(MIRROR_LAYER);
{
  const orig = mirror.onBeforeRender;
  mirror.onBeforeRender = function (...a) {
    const bg = scene.background, fog = scene.fog;
    scene.background = MIRROR_BG; scene.fog = null;
    orig.apply(this, a);
    scene.background = bg; scene.fog = fog;
  };
  addBox(0.08, 2.16, 0.1, -7.95, 1.15, -6.66, M.dark, false);
  addBox(0.08, 2.16, 0.1, -7.95, 1.15, -4.54, M.dark, false);
  addBox(0.08, 0.1, 2.2, -7.95, 2.2, -5.6, M.dark, false);
  addBox(0.08, 0.1, 2.2, -7.95, 0.1, -5.6, M.dark, false);
}

// ============================================================
//  HANG
// ============================================================
let audioCtx = null;
function ensureAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
// hangfájlok (sounds/ mappa): billentyűzet, szétszakadás
const SOUND_FILES = { key: ['key1.mp3', 'key2.mp3'], tear: ['tear1.mp3', 'tear2.mp3'], tap: ['step1.mp3'], hit: ['hit1.mp3', 'hit2.mp3', 'hit3.mp3', 'hit4.mp3', 'hit5.mp3', 'hit6.mp3', 'hit7.mp3'], claw: ['claw1.mp3', 'claw2.mp3', 'claw3.mp3', 'claw4.mp3'], shoot: ['shoot1.mp3'], rev: ['rev1.mp3', 'rev2.mp3', 'rev3.mp3', 'rev4.mp3'] };
const soundBufs = {};
function loadSounds() {
  for (const [k, list] of Object.entries(SOUND_FILES)) {
    soundBufs[k] = [];
    for (const f of list) {
      const tryUrl = (urls) => {
        if (!urls.length) return;
        fetch(urls[0]).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); })
          .then(b => ensureAudio().decodeAudioData(b)).then(buf => soundBufs[k].push(buf))
          .catch(() => tryUrl(urls.slice(1)));
      };
      tryUrl(['sounds/' + f, f]);
    }
  }
}
loadSounds();
// spectator állapot (a gépek monitorán élő kép a futó játékról; lásd lent: updateSpec / renderSpec)
const spec = { on: false, cam: new THREE.PerspectiveCamera(75, 0.96 / 0.6, 0.05, 150), rt: new THREE.WebGLRenderTarget(640, 400), scr: new THREE.Vector3(), target: null, frame: 0, label: '', labelT: 0 };
// hang lejátszása egy helyen a térben (pos = null: közvetlenül a füledbe)
function playSound(k, pos, vol = 1) {
  try {
    const list = soundBufs[k]; if (!list || !list.length) return false;
    const ac = ensureAudio();
    // spectator: a nézett játék hangjai a monitorból szólnak (a kamera távolsága szerint halkulva)
    if (pos && spec.on) { const f = specEar(pos); if (f >= 0) { vol *= f; pos = spec.scr; } }
    const src = ac.createBufferSource(); src.buffer = list[Math.floor(Math.random() * list.length)];
    src.playbackRate.value = 0.94 + Math.random() * 0.12;
    const g = ac.createGain(); g.gain.value = vol;
    src.connect(g);
    if (pos) {
      const p = ac.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1.2; p.rolloffFactor = 1.3;
      setParam(p, 'position', pos); g.connect(p).connect(ac.destination);
    } else g.connect(ac.destination);
    src.start();
    return true;
  } catch (e) { return false; }
}
function setParam(node, kind, v) {
  if (node[kind + 'X']) { node[kind + 'X'].value = v.x; node[kind + 'Y'].value = v.y; node[kind + 'Z'].value = v.z; }
  else if (kind === 'position' && node.setPosition) node.setPosition(v.x, v.y, v.z);
}
function beep(freq, dur, vol = 0.08, type = 'square') {
  try {
    ensureAudio();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) {}
}

// ============================================================
//  FIZIKA (gorilla mozgás)
//  - a kéz "ragad" a felületre; ahogy a kezed mozgatod, a test az ellenkező irányba megy
//  - elengedéskor az utolsó pár képkocka sebessége lendületet ad (ugrás / dobás)
// ============================================================
const vel = new THREE.Vector3();
const velHistory = [];
let grounded = false, wasTouching = false, physTime = 0;
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const _head = new THREE.Vector3();
const _hq = new THREE.Quaternion();
const _oe1 = new THREE.Vector3(), _oe2 = new THREE.Vector3(), _oe3 = new THREE.Vector3();
const _tunB = new THREE.Vector3(), _tunM = new THREE.Vector3();
const _rigPrev = new THREE.Vector3(), _wallOff = new THREE.Vector3(), _hv = new THREE.Vector3(), _armD = new THREE.Vector3(), wallN = new THREE.Vector3();

function pointPenetrates(p, r) {
  for (const b of colliders) {
    if (p.x > b.min.x - r && p.x < b.max.x + r && p.y > b.min.y - r && p.y < b.max.y + r && p.z > b.min.z - r && p.z < b.max.z + r) return true;
  }
  return false;
}

const AX = ['x', 'y', 'z'];
function segBox(p0, p1, b, r) {
  let tmin = 0, tmax = 1, axis = -1, sign = 0;
  for (let i = 0; i < 3; i++) {
    const a = AX[i];
    const mn = b.min[a] - r, mx = b.max[a] + r, d = p1[a] - p0[a];
    if (Math.abs(d) < 1e-9) { if (p0[a] <= mn || p0[a] >= mx) return null; }
    else {
      let t1 = (mn - p0[a]) / d, t2 = (mx - p0[a]) / d, s = -1;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; s = 1; }
      if (t1 > tmin) { tmin = t1; axis = i; sign = s; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
  }
  if (axis < 0) return { inside: true };
  return { t: tmin, axis, sign };
}

const sweepNormal = new THREE.Vector3();
let sweepT = 0; // a találat helye a mozgás mentén (0..1)
function sweepHand(from, to, out, R = HAND_R) {
  let best = null;
  for (const b of colliders) {
    const hit = segBox(from, to, b, R);
    if (!hit) continue;
    if (b.step && (hit.inside || hit.axis !== 1)) {
      // rámpa lépcsőfoka: a kéz nem az oldalába ütközik, hanem a tetejére kerül (mint egy lejtőn)
      if (to.y >= b.max.y + R) continue;
      const t = hit.inside ? 0 : hit.t;
      if (!best || t < best.t) best = { t, step: b };
      continue;
    }
    if (hit.inside) {
      // a pont már bent volt (pl. lassú kúszás): a legközelebbi felszínre toljuk
      let bestPen = Infinity;
      for (let i = 0; i < 3; i++) {
        const a = AX[i];
        const lo = from[a] - (b.min[a] - R), hi = (b.max[a] + R) - from[a];
        if (lo < bestPen) { bestPen = lo; out.copy(to); out[a] = b.min[a] - R - 0.001; sweepNormal.set(0, 0, 0); sweepNormal[a] = -1; }
        if (hi < bestPen) { bestPen = hi; out.copy(to); out[a] = b.max[a] + R + 0.001; sweepNormal.set(0, 0, 0); sweepNormal[a] = 1; }
      }
      sweepT = 0;
      return true;
    }
    if (!best || hit.t < best.t) best = hit;
  }
  if (!best) return false;
  if (best.step) { out.copy(to); out.y = best.step.max.y + R + 0.001; sweepNormal.set(0, 1, 0); sweepT = best.t; return true; }
  out.copy(from).lerp(to, best.t);
  out[AX[best.axis]] += best.sign * 0.001;
  sweepNormal.set(0, 0, 0); sweepNormal[AX[best.axis]] = best.sign;
  sweepT = best.t;
  return true;
}

const STEP_UP = 0.3;              // ilyen magas lépcsőfokra (rámpa) a test magától fellép
function resolveSphere(center, r) {
  let ground = false;
  for (const b of colliders) {
    if (b.step && center.y - r > b.max.y - STEP_UP && center.y - r < b.max.y
      && Math.hypot(Math.max(b.min.x - center.x, 0, center.x - b.max.x), Math.max(b.min.z - center.z, 0, center.z - b.max.z)) < r) {
      // rámpa lépcsőfoka: fel a tetejére (nem lök vissza)
      const up = b.max.y - (center.y - r);
      rig.position.y += up; center.y += up; if (vel.y < 0) vel.y = 0; ground = true;
      continue;
    }
    _v1.set(
      Math.max(b.min.x, Math.min(center.x, b.max.x)),
      Math.max(b.min.y, Math.min(center.y, b.max.y)),
      Math.max(b.min.z, Math.min(center.z, b.max.z)));
    _v2.subVectors(center, _v1);
    let d = _v2.length();
    if (d >= r) continue;
    if (d < 1e-6) {
      let best = Infinity;
      for (const a of AX) {
        const lo = center[a] - b.min[a], hi = b.max[a] - center[a];
        if (lo < best) { best = lo; _v2.set(0, 0, 0); _v2[a] = -1; d = -lo; }
        if (hi < best) { best = hi; _v2.set(0, 0, 0); _v2[a] = 1; d = -hi; }
      }
    } else _v2.divideScalar(d);
    const push = r - d;
    rig.position.addScaledVector(_v2, push);
    center.addScaledVector(_v2, push);
    const vn = vel.dot(_v2);
    if (vn < 0) {
      // eldobva falnak csapódtál -> meghalsz (a földbe csak nagyon nagy sebességnél)
      if ((me.thrownT > 0 || me.grabbed) && ((-vn > SLAM_SPEED && Math.abs(_v2.y) < 0.7) || -vn > SLAM_SPEED + 3)) me.slam = true;
      vel.addScaledVector(_v2, -vn);
    }
    if (_v2.y > 0.6) ground = true;
  }
  return ground;
}

function getHead(out) { camera.updateMatrixWorld(); return camera.getWorldPosition(out); }

// a test elmozdítása úgy, hogy nagy sebességnél se repüljön át a falon:
// a fej és a törzs gömbjét végigsöpörjük a mozgás mentén, és az első találatnál megállunk
// (picit belenyomva, így a resolveSphere érzékeli a becsapódást)
const _ms0 = new THREE.Vector3(), _ms1 = new THREE.Vector3();
function sweepSphereT(c, motion, r) {
  let best = 1;
  _ms1.copy(c).add(motion);
  for (const b of colliders) {
    if (b.step && c.y - r > b.max.y - STEP_UP) continue;   // a rámpa fokára fellép, nem állítja meg
    const hit = segBox(c, _ms1, b, r);
    if (hit && !hit.inside && hit.t < best) best = hit.t;
  }
  return best;
}
function moveRigSwept(motion) {
  const len = motion.length();
  if (len < 0.04) { rig.position.add(motion); return; }
  getHead(_ms0);
  let t = sweepSphereT(_ms0, motion, HEAD_R * 0.9);
  _ms0.add(bodyOff); _ms0.y += BODY_R;
  t = Math.min(t, sweepSphereT(_ms0, motion, BODY_R * 0.9));
  if (t < 1) rig.position.addScaledVector(motion, Math.min(1, t + 0.012 / len));
  else rig.position.add(motion);
}
// a kezedben lévő játékost / NPC-t a falnak csaptad
function heldSlam(h, speed) {
  const id = h.grab.id;
  const n = npcs.find(x => x.id === id);
  if (n) { if (n.alive) emit({ e: 'npcDie', i: n.i, c: 'slam', v: A3(_v1.copy(sweepNormal).multiplyScalar(-speed)) }); return; }
  if (net.remotes.has(id)) emit({ e: 'slam', to: id });
}

const SKIM_SPEED = 2.6, SKIM_ARM = 1.2, SKIM_FRICTION = 0.8, _skD = new THREE.Vector3();
function physicsStep(dt, inXR) {
  const frozen = !!me.grabbed || !!game.seat;   // egy szörny fog (a kezét követed) vagy ülsz: nincs gravitáció / ütközés
  // falon a kéz nem ragad (csúszik), csak a lövős szörny tud falat mászni
  // v21: a fal ugyanúgy viselkedik, mint a padló: a kéz ott marad, ahol hozzáért (nem csúszik le, nem megy a padló alá),
  // elhúzva azonnal elenged, ellökve ellök – mindegy, honnan  
  const slideWalls = false;
  const anyTouch = !frozen && hands.some(h => h.active && h.touching && !h.busy && !h.wall);
  _rigPrev.copy(rig.position); let freshTouch = false, wallTouch = 0;
  const wallOff = _wallOff.set(0, 0, 0); let nWall = 0;
  const inv0 = 1 / Math.max(dt, 1e-3);
  for (const h of hands) if (h.slamCool > 0) h.slamCool -= dt;
  if (me.launchT > 0) me.launchT -= dt;
  if (me.deskPushT > 0) { me.deskPushT -= dt; for (const h of hands) h.touching = false; }

  if (!anyTouch && !frozen) {
    vel.y -= GRAVITY * dt;
    moveRigSwept(_v4.copy(vel).multiplyScalar(dt));
  }
  rig.updateMatrixWorld(true);

  const offset = _v3.set(0, 0, 0); let n = 0;
  if (inXR) {
    for (const h of hands) {
      if (!h.active) continue;
      h.grip.updateWorldMatrix(true, false);
      h.grip.getWorldQuaternion(h.gq);
      // a kéz pontjai (tenyér + ujjhegyek) a világban
      for (const p of h.probes) p.tgt.copy(p.off).applyMatrix4(h.grip.matrixWorld);
      h.target.copy(h.probes[0].tgt);
      // a karod saját mozgása (a játéktérben, a test mozgása nélkül) -> szándékos ellökés a faltól
      if (!h.prevLocal) h.prevLocal = h.grip.position.clone();
      _armD.subVectors(h.grip.position, h.prevLocal).applyQuaternion(rig.quaternion);
      h.prevLocal.copy(h.grip.position);
      if (h.justStarted) {
        for (const p of h.probes) p.last.copy(p.tgt);
        h.justStarted = false; h.touching = false;
      }
      h.shift.set(0, 0, 0);
      if (h.grab && !frozen && !armGone(h)) {
        // valakit fogsz: a kéz nem megy bele a falba (így a fogott test sem),
        // és ha gyorsan a falnak csapod, meghal
        h.touching = false; h.wall = false;
        const p0 = h.probes[0];
        // a kéz valódi (követett) mozgása ebben a képkockában
        if (!h.prevTgt) h.prevTgt = p0.tgt.clone();
        _hv.subVectors(p0.tgt, h.prevTgt); h.prevTgt.copy(p0.tgt);
        if (sweepHand(p0.last, p0.tgt, _v2, p0.r)) {
          const sp = -_hv.dot(sweepNormal) * inv0;
          h.shift.subVectors(_v2, p0.tgt);
          if (sp > SLAM_SPEED * 0.85 && (h.slamCool || 0) <= 0) { h.slamCool = 0.5; heldSlam(h, sp); }
        }
        for (const p of h.probes) p.last.copy(p.tgt).add(h.shift);
        h.phys.copy(h.probes[0].last);
        continue;
      }
      h.prevTgt = null;
      if (frozen || h.busy || armGone(h) || me.downT > 0) {
        // ez a kéz most fog valamit (láda teteje) vagy téged fognak: nem ütközik
        h.touching = false; h.wall = false;
        for (const p of h.probes) p.last.copy(p.tgt);
        h.phys.copy(h.probes[0].last);
        continue;
      }
      let held = false;
      if (h.touching) {
        // marad a kéz, amíg nem húzod el a felülettől (a felület normálisa mentén)
        const cp = h.probes[h.cp];
        const sep = _v1.subVectors(cp.tgt, h.cphys).dot(h.normal);
        // a lövős szörny falon/plafonon jobban kapaszkodik: markolattal (vagy kicsit elhúzva) is fogja a falat
        const climb = me.form === 2 && h.normal.y < 0.7 && !(me.launchT > 0);
        if (h.wall) {
          // FAL (majom, karmos szörny): a kéz nem tapad. Csak kitol a falból, csúszol mellette;
          // ha a fal felé tolod a karod, elengedéskor ellök a faltól
          const pen = -sep;
          const offEdge = pen > 0.002 && !sweepHand(_oe1.copy(cp.tgt).addScaledVector(h.normal, pen + 0.02), _oe2.copy(cp.tgt).addScaledVector(h.normal, -0.02), _oe3, cp.r);
          if (sep > 0.015 || offEdge || _v1.subVectors(cp.tgt, h.cphys).addScaledVector(h.normal, -sep).length() > 0.5) {
            h.touching = false; h.wall = false;
            if (h.wallPush > WALL_PUSH_MIN) {
              const vn = vel.dot(h.normal); if (vn < WALL_JUMP) vel.addScaledVector(h.normal, WALL_JUMP - vn);
              if (vel.y < 1.6) vel.y = 1.6;
              haptic(h, 0.6, 40);
            }
            h.wallPush = 0;
          } else {
            if (pen > 0) { h.shift.copy(h.normal).multiplyScalar(pen); wallOff.add(h.shift); nWall++; }
            h.cphys.copy(cp.tgt).addScaledVector(h.normal, Math.max(0, pen));
            const push = -_armD.dot(h.normal) * inv0;
            h.wallPush = Math.max((h.wallPush || 0) * Math.exp(-5 * dt), push);
            wallN.copy(h.normal); held = true; wallTouch++;
          }
        } else if (Math.abs(h.normal.y) < 0.5 && !h.trig && me.form !== 2) {
          h.touching = false;                                   // falon: a ravasz elengedésekor elenged
        } else {
        const relDist = climb ? (h.gripBtn ? 0.3 : 0.05) : RELEASE_DIST;
        // a lövős szörny: erős ellökésnél elengedi a falat (markolattal is) és elugrik
        let launch = false;
        if (climb && sep > 0.006) { for (const e of velHistory) if (physTime - e.t < 0.15 && e.v.dot(h.normal) > CLIMB_LAUNCH) { launch = true; break; } }
        if (launch) { h.touching = false; for (const x of hands) if (x !== h && x.touching && x.normal.y < 0.7) x.touching = false; me.launchT = 0.3; }
        else if (sep < relDist && cp.tgt.distanceTo(h.cphys) < (climb ? 0.75 : 0.6)) {
          if (SLIDE > 0) { _v1.addScaledVector(h.normal, -sep); h.cphys.addScaledVector(_v1, SLIDE); }
          h.shift.subVectors(h.cphys, cp.tgt);
          offset.add(h.shift); n++; held = true;
        } else h.touching = false;
        }
      }
      if (!held) {
        // melyik pont ér hozzá először valamihez? (tenyér vagy valamelyik ujj)
        let bestI = -1, bestT = Infinity;
        for (let i = 0; i < h.probes.length; i++) {
          const p = h.probes[i];
          if (sweepHand(p.last, p.tgt, _v2, p.r) && sweepT < bestT) {
            bestT = sweepT; bestI = i; h.cphys.copy(_v2); h.normal.copy(sweepNormal);
          }
        }
        // gyors haladás közben (lendületben) a felszínt csak súroló kéz nem tapad meg: csúszik rajta.
        // Csak akkor kapaszkodik, ha a karodat a haladással szemben (hátrafelé) húzod = újabb lökés.
        let skim = false;
        if (bestI >= 0 && !anyTouch && me.form !== 2) {
          const hs = Math.hypot(vel.x, vel.z);
          if (hs > SKIM_SPEED) {
            _skD.set(vel.x / hs, 0, vel.z / hs);
            const armBack = -_armD.dot(_skD) * inv0;               // a kar hátrafelé húzásának sebessége
            const into = -vel.dot(h.normal);                        // milyen erősen csapódik a felszínbe
            skim = armBack < SKIM_ARM && into < hs * 2;   // (szinte függőleges zuhanásnál megtapad)
          }
        }
        const wallSlide = bestI >= 0 && Math.abs(h.normal.y) < 0.5 && !h.trig && me.form !== 2;   // fal: ravasz nélkül nem tapad
        if (bestI >= 0 && (me.deskPushT > 0 || skim || wallSlide)) {
          // PC lökés közben / gyors súrolásnál: nem ragad, csak a felszínen marad (nem megy a padló / fal alá)
          h.shift.subVectors(h.cphys, h.probes[bestI].tgt); h.touching = false;
          if (skim) {
            const vn = vel.dot(h.normal); if (vn < 0) vel.addScaledVector(h.normal, -vn);   // a felszínbe menő rész eltűnik
            vel.multiplyScalar(Math.exp(-SKIM_FRICTION * dt));                            // kis súrlódás
            if (physTime - (h.tapT || -1) > 0.12) { h.tapT = physTime; if (!playSound('tap', h.cphys, 0.3)) beep(140, 0.04, 0.03, 'sine'); }
          }
        } else if (bestI >= 0) {
          const p = h.probes[bestI];
          h.cp = bestI; h.touching = true;
          h.wall = slideWalls && Math.abs(h.normal.y) < 0.5;
          h.shift.subVectors(h.cphys, p.tgt);
          if (h.wall) { const pn = Math.max(0, h.shift.dot(h.normal)); h.shift.copy(h.normal).multiplyScalar(pn); wallOff.add(h.shift); nWall++; h.wallPush = 0; h.cphys.copy(p.tgt).add(h.shift); wallN.copy(h.normal); }
          else { offset.add(h.shift); n++; freshTouch = true; }
          // a koppanás ereje a kéz sebességétől függ
          const tapStr = Math.min(1, 0.25 + p.last.distanceTo(p.tgt) * 8);
          haptic(h, 0.25 + tapStr * 0.4, 25);
          // koppanás / lépés hang (a hozzáérés helyén, erősségtől függő hangerővel)
          if (physTime - (h.tapT || -1) > 0.07) { h.tapT = physTime; if (!playSound('tap', h.cphys, 0.25 + tapStr * 0.75)) beep(bestI ? 220 : 140, 0.05, 0.03 + tapStr * 0.04, 'sine'); }
        }
      }
      // az egész kéz együtt mozog a hozzáérő ponttal
      for (const p of h.probes) { p.last.copy(p.tgt).add(h.shift); }
      h.phys.copy(h.probes[0].last);
    }
  }
  const inv = 1 / Math.max(dt, 1e-3);
  // fal (majom, karmos szörny): a kéz csak kitol a falból, nincs pattogás.
  // A falba menő sebesség eltűnik, a fal mentén súrlódás lassít (lassan lecsúszol, mint ha végighúznád a kezed)
  if (nWall > 0) { wallOff.divideScalar(nWall); rig.position.add(wallOff); }
  if (nWall > 0 || wallTouch > 0) {
    if (n === 0) {
      const vn = vel.dot(wallN); if (vn < 0) vel.addScaledVector(wallN, -vn);   // nincs visszapattanás
      _v1.copy(vel).addScaledVector(wallN, -vel.dot(wallN)).multiplyScalar(1 - Math.exp(-WALL_FRICTION * dt)); vel.sub(_v1);
    }
  }
  if (n > 0) {
    offset.divideScalar(n);
    rig.position.add(offset);
    physTime += dt;
    wasTouching = true;
    vel.set(0, 0, 0); // fogás közben a test a kezekhez van kötve
  } else {
    if (wasTouching) {
      // ELENGEDÉS: az utolsó 0,2 mp LEGERŐSEBB lökése (3 képkocka átlaga) -> lendület.
      // Így akkor is feldob, ha a lökés végén megállt a kezed, mielőtt felemelted.
      const best = _v1.set(0, 0, 0), avg = _v4;
      const k = Math.min(VEL_AVG, velHistory.length);
      for (let i = 0; i + k <= velHistory.length; i++) {
        avg.set(0, 0, 0);
        for (let j = i; j < i + k; j++) avg.add(velHistory[j].v);
        avg.divideScalar(k || 1);
        if (avg.lengthSq() > best.lengthSq()) best.copy(avg);
      }
      const s = best.length();
      if (s > JUMP_MIN) {
        // erős lökésnél nagyobb erősítés (fokozatosan VEL_MULT -> STRONG_MULT)
        const t = Math.min(1, Math.max(0, (s - JUMP_MIN) / (STRONG_PUSH - JUMP_MIN)));
        best.multiplyScalar(VEL_MULT + (STRONG_MULT - VEL_MULT) * t);
        if (best.length() > MAX_SPEED) best.setLength(MAX_SPEED);
      }
      vel.copy(best);
    }
    wasTouching = false;
    velHistory.length = 0;
  }

  if (n > 0) me.thrownT = 0; // ha megkapaszkodtál, már nem "repülsz"
  let g1 = false, g2 = false;
  if (!frozen) {
    // falba bugolás ellen: ha a fej vagy a törzs közepe ebben a képkockában egy falon keresztül menne
    // (a kéz húzása, a valódi fejed mozgása vagy repülés miatt), ott megáll
    getHead(_head);
    _tunB.copy(_head).add(bodyOff); _tunB.y += BODY_R;
    if (me.tunH) {
      _tunM.subVectors(_head, me.tunH);
      if (_tunM.lengthSq() > 1e-8) {
        const t = Math.min(sweepSphereT(me.tunH, _tunM, HEAD_R * 0.55), sweepSphereT(me.tunB, _tunM, BODY_R * 0.55));
        if (t < 1) { _tunM.subVectors(_head, me.tunH); rig.position.addScaledVector(_tunM, -(1 - t) - 0.002); rig.updateMatrixWorld(true); }
      }
    }
    getHead(_head);
    g1 = resolveSphere(_head, HEAD_R);
    // test ütköző: a gömb alja = a modell törzsének alja (ezt mérjük a karakterből),
    // így felemelt kézzel a törzs pont a földön ül
    _v2.copy(_head).add(bodyOff); _v2.y += BODY_R;
    const bodyC = _v2.clone();
    g2 = resolveSphere(bodyC, BODY_R);
  }
  grounded = g1 || g2;
  { getHead(_head); if (!me.tunH) { me.tunH = new THREE.Vector3(); me.tunB = new THREE.Vector3(); } me.tunH.copy(_head); me.tunB.copy(_head).add(bodyOff); me.tunB.y += BODY_R; }
  // a lökés mérése: a test VALÓDI elmozdulása (az ütközés utáni helyen), így a
  // kéz és a test egymást tologatása nem számít lökésnek (ez okozta a pattogást)
  if (n > 0 && !freshTouch) {
    velHistory.push({ v: _v4.subVectors(rig.position, _rigPrev).multiplyScalar(inv).clone(), t: physTime });
    while (velHistory.length && physTime - velHistory[0].t > VEL_WINDOW) velHistory.shift();
  }
  if (grounded && n === 0 && vel.y <= 0.3) {   // (felfelé ugrásnál nem fékez)
    const f = Math.exp(-GROUND_FRICTION * dt);
    vel.x *= f; vel.z *= f;
  }
  // a kéz látható helye: a fizikai gömbből vissza a markolatra
  for (const h of hands) {
    if (!h.active) continue;
    // (nem teljesen: a látható kéz a hitbox közelében marad, így érintéskor a földön látszik)
    h.vis.copy(HAND_OFFSET).multiplyScalar(VIS_FRAC).applyQuaternion(h.gq).negate().add(h.phys);
  }

  if (rig.position.y < -10) { if (game.mine) respawn(mapSpawn(0)); else respawn(); }
}

function respawn(where = SPAWN, yaw = null) { me.tunH = null; if (yaw !== null) { rig.rotation.set(0, yaw, 0); rig.updateMatrixWorld(true); } rig.position.copy(where); vel.set(0, 0, 0); me.thrownT = 0; me.grabbed = null; velHistory.length = 0; wasTouching = false; for (const h of hands) { h.touching = false; h.justStarted = true; } }

// jobb kar botkormány: 45° fordulás (ha valaki kábellel játszik)
function snapTurn() {
  const h = handBySide('right');
  const ax = h && h.gamepad && h.gamepad.axes ? (h.gamepad.axes[2] || 0) : 0;
  if (Math.abs(ax) < 0.3) { if (h) h.turnReady = true; return; }
  if (!h.turnReady || Math.abs(ax) < 0.75) return;
  h.turnReady = false;
  const before = getHead(new THREE.Vector3());
  rig.rotation.y += ax > 0 ? -SNAP_TURN : SNAP_TURN;
  rig.updateMatrixWorld(true);
  const after = getHead(new THREE.Vector3());
  rig.position.add(before.sub(after));
  for (const hh of hands) { hh.touching = false; hh.justStarted = true; }
}

// ============================================================
//  BILLENTYŰ NYOMÁS KÉZZEL
// ============================================================
function checkKeyTouches() {
  for (const h of hands) {
    if (!h.active) { h.inKeys.clear(); continue; }
    // bármelyik ujjhegy (vagy a tenyér) megnyomhatja a gombot
    const pts = h.probes.map(p => p.last);
    if (!pts.some(p => kbBoundsList.some(b => b.distanceToPoint(p) < 0.02))) { h.inKeys.clear(); continue; }
    // egy kéz egyszerre csak EGY gombot nyom meg (a szomszéd ujj ne nyomja meg a mellette lévőt);
    // új gomb csak akkor, ha minden ujj felemelkedett a gombokról
    const wasEmpty = h.inKeys.size === 0;
    let pressed = false;
    for (const k of keys) {
      const inside = pts.some(p => k.box.containsPoint(p));
      // csak akkor "engedted el", ha minden ujj legalább 2 cm-re eltávolodott (a remegés nem nyomja meg újra)
      const near = inside || pts.some(p => k.box.distanceToPoint(p) < 0.02);
      // (a gombot magát jegyezzük meg: a két billentyűzeten ugyanazok a betűk vannak)
      if (inside && !h.inKeys.has(k)) {
        h.inKeys.add(k);
        if (wasEmpty && !pressed && gameT >= (h.keyNext || 0) && gameT >= (k.next || 0)) {
          pressed = true; h.keyNext = gameT + 0.3; k.next = gameT + 0.7;     // mint a szavazó gomboknál
          pressKey(k.code, k); haptic(h, 0.6, 40);
        }
      } else if (!near) h.inKeys.delete(k);
    }
  }
}

// ============================================================
//  CSAK VR: indító képernyő, gépes irányítás nincs
// ============================================================
const startScreen = document.getElementById('start');
const startBtn = document.getElementById('startVR');
const startMsg = document.getElementById('startMsg');
const startDiag = document.getElementById('startDiag');
const SESSION_INIT = { optionalFeatures: ['local-floor', 'bounded-floor'] };
let sessionActive = false;

function onSessionStarted(session) {
  sessionActive = true;
  session.addEventListener('end', () => { sessionActive = false; startScreen.style.display = 'flex'; });
  renderer.xr.setSession(session);
  startScreen.style.display = 'none';
  desk.on = false; pcHelp.style.display = 'none';
  autoJoin(false);
}
async function startVR() {
  if (sessionActive) return;
  startMsg.textContent = 'VR indítása...';
  ensureAudio();
  try { onSessionStarted(await navigator.xr.requestSession('immersive-vr', SESSION_INIT)); }
  catch (e) {
    // második próba a legegyszerűbb beállítással
    try { onSessionStarted(await navigator.xr.requestSession('immersive-vr')); }
    catch (e2) { startMsg.textContent = 'Nem sikerült elindítani a VR-t: ' + (e2.message || e2.name); }
  }
  if (!voice.mic && !voice.err) initMic();   // ha még nem engedélyezted, most kéri
}
// ============================================================
//  PC MÓD ("JÁTSSZ PC-N"): egérrel nézel; Q lenyomva = az egér a BAL kezet mozgatja, E = a JOBB kezet, Q+E = mindkettőt.
//  Egér előre/hátra = a kéz előre/hátra, SHIFT + egér (vagy görgő) = a kéz fel/le. Q/E + W = előrelöki magát. Bal klikk = ravasz ("set cut" / "use active tool"),
//  jobb klikk = markolat ("cutter on/off" / "previous tool"), A = "a"/"x" gomb, B = B/Y (pirula megevése).
//  Szörnyként fogott játékos: X = letépi a fejét vagy egy karját. A gépnél ALT = a monitorba lépsz (gépelés), ESC = ki.
// ============================================================
const pcBtn = document.getElementById('startPC'), pcHelp = document.getElementById('pcHelp');
const DESK_POSE = {                     // alap: kinyújtott karok (így áll és ugrál); R: behúzott karok
  out: { left: new THREE.Vector3(-0.27, -0.14, -0.6), right: new THREE.Vector3(0.27, -0.14, -0.6) },
  in: { left: new THREE.Vector3(-0.22, -0.5, -0.2), right: new THREE.Vector3(0.22, -0.5, -0.2) },
};
const desk = { tucked: false, on: false, yaw: 0, pitch: 0, keys: new Set(), lmb: false, rmb: false, mon: null, punch: { left: 0, right: 0 }, pushNext: 0,
  rps: 0, gun: false, self: false, cur: { left: DESK_POSE.out.left.clone(), right: DESK_POSE.out.right.clone() },
  off: { left: DESK_POSE.out.left.clone(), right: DESK_POSE.out.right.clone() } };
const DESK_HEAD = 1.5, DESK_HAND_SPEED = 3.2;
const DESK_HELP = pcHelp ? pcHelp.textContent : '';
function deskHelp() { if (pcHelp) pcHelp.textContent = DESK_HELP + '\n\nKAROK (R): ' + (desk.tucked ? 'BEHÚZVA' : 'KINYÚJTVA'); }
function deskLock() { try { const p = renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
const _dq = new THREE.Quaternion(), _dq2 = new THREE.Quaternion(), _dv = new THREE.Vector3(), _de = new THREE.Euler(0, 0, 0, 'YXZ');
const DESK_HAND_Q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);   // ujjak előre, hüvelyk fel
function deskSel() {                  // melyik kéz(ek)et irányítod most
  const q = desk.keys.has('q'), e = desk.keys.has('e');
  return q && e ? ['left', 'right'] : q ? ['left'] : e ? ['right'] : [];
}
function startPC() {
  ensureAudio();
  desk.on = true; startScreen.style.display = 'none'; pcHelp.style.display = 'block'; deskHelp();
  { const c = document.getElementById('pcCross'); if (c) c.style.display = 'block'; }
  for (const h of hands) {
    h.gamepad = { buttons: [0, 1, 2, 3, 4, 5].map(() => ({ pressed: false, touched: false, value: 0 })), axes: [0, 0, 0, 0], hapticActuators: [] };
    h.active = true; h.justStarted = true; setFingerProbes(h);
  }
  rig.rotation.set(0, 0, 0); respawn();
  deskLock();
  if (!voice.mic && !voice.err) initMic();
  autoJoin(false);
}
renderer.domElement.addEventListener('click', () => { if (desk.on && !desk.mon && document.pointerLockElement !== renderer.domElement) { deskLock(); } });
document.addEventListener('pointerlockchange', () => { if (desk.on && !document.pointerLockElement) desk.keys.clear(); });
const DESK_KEYMAP = { ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', Enter: 'ENTER', Backspace: 'DELETE', Delete: 'DELETE' };
function deskNearMonitor() {
  getHead(_dv); let best = null, bd = 2.6;
  for (const m of monSpots) { const d = m.distanceTo(_dv); if (d < bd) { bd = d; best = m; } }
  return best;
}
window.addEventListener('keydown', e => {
  if (!desk.on) return;
  if (e.key === 'Alt') {
    e.preventDefault();
    if (!desk.mon) { const m = deskNearMonitor(); if (m) { desk.mon = m; desk.keys.clear(); beep(700, 0.05); } }
    return;
  }
  if (desk.mon) {
    // a monitorban: amit a billentyűzeten nyomsz, az a gépen is megnyomódik
    e.preventDefault();
    if (e.key === 'Escape') { desk.mon = null; beep(400, 0.05); return; }
    if (e.repeat) return;
    const k = DESK_KEYMAP[e.key] || (/^[a-zA-Z0-9]$/.test(e.key) ? e.key.toUpperCase() : null);
    if (k && (k.length > 1 || keys.some(x => x.code === k))) pressKey(k);
    return;
  }
  const k = e.key.toLowerCase();
  if (['q', 'e', 'a', 'b', 'c', 'd', 'f', 'x', 'w', 's', 'r', '1', '2', '3', 'shift'].includes(k) || e.key === 'Shift') e.preventDefault();
  if (k === 'x' && !e.repeat) { if (!deskTear() && !deskGun()) deskUse(); }
  if (k === 'f' && !e.repeat) { if (desk.gun) { desk.self = !desk.self; beep(desk.self ? 300 : 500, 0.06, 0.05, 'square'); } else deskPill(); }
  if (e.key === ' ') { e.preventDefault(); if (!e.repeat) { desk.bigUntil = gameT + 1.0; deskHop(false, true); } }
  if ('wasd'.includes(k) && k.length === 1 && !e.repeat) { desk.keys.add(k); deskHop(); }
  if (k === 'r' && !e.repeat) {
    desk.tucked = !desk.tucked; const P_ = desk.tucked ? DESK_POSE.in : DESK_POSE.out;
    desk.off.left.copy(P_.left); desk.off.right.copy(P_.right); deskHelp(); beep(desk.tucked ? 520 : 760, 0.06, 0.05, 'sine');
  }
  // kő papír olló: 1 = PAPÍR, 2 = OLLÓ, 3 = KŐ
  if (k === '1' || k === '2' || k === '3') { desk.rps = k === '1' ? 2 : k === '2' ? 3 : 1; beep(600 + desk.rps * 80, 0.05, 0.04, 'sine'); }
  desk.keys.add(k === 'shift' ? 'shift' : k);
});
window.addEventListener('keyup', e => { if (!desk.on) return; if (e.key === 'Alt') e.preventDefault(); desk.keys.delete(e.key.toLowerCase()); });
window.addEventListener('blur', () => desk.keys.clear());
window.addEventListener('mousedown', e => { if (!desk.on || desk.mon) return; if (e.button === 0) desk.lmb = true; if (e.button === 2) { desk.rmb = true; deskRMB(); } });
window.addEventListener('mouseup', e => { if (e.button === 0) desk.lmb = false; if (e.button === 2) desk.rmb = false; });
window.addEventListener('contextmenu', e => { if (desk.on) e.preventDefault(); });
function deskClampOff(o, side) {
  const sx = side === 'left' ? -1 : 1;
  o.x = Math.min(0.8, Math.max(-0.8, o.x)); if (o.x * sx < -0.35) o.x = -0.35 * sx;
  o.y = Math.min(0.45, Math.max(-1.35, o.y)); o.z = Math.min(0.15, Math.max(-0.8, o.z));
  if (o.length() > 0.95) o.setLength(0.95);
}
window.addEventListener('mousemove', e => {
  if (!desk.on || desk.mon || document.pointerLockElement !== renderer.domElement) return;
  const dx = e.movementX || 0, dy = e.movementY || 0, sel = deskSel();
  if (!sel.length) {
    desk.yaw -= dx * 0.0025; desk.pitch = Math.min(1.45, Math.max(-1.45, desk.pitch - dy * 0.0025));
    return;
  }
  for (const side of sel) {
    const o = desk.off[side];
    o.x += dx * 0.0016;
    if (desk.keys.has('shift')) o.y -= dy * 0.0016; else o.z += dy * 0.0016;   // egér előre/hátra = kéz előre/hátra, SHIFT: fel/le
    deskClampOff(o, side);
  }
});
window.addEventListener('wheel', e => {
  if (!desk.on || desk.mon) return;
  const sel = deskSel(); for (const side of (sel.length ? sel : ['left', 'right'])) { desk.off[side].y -= e.deltaY * 0.0005; deskClampOff(desk.off[side], side); }
}, { passive: true });
// minden képkockában: a fej (kamera) és a kezek helye a PC irányításból
function updateDesk(dt = 1 / 60) {
  if (!desk.on) return;
  // WASD nyomva tartva: folyamatosan ugrál (ha földön van)
  if (!desk.mon && (['w', 'a', 's', 'd', ' '].some(k => desk.keys.has(k)) || gameT < (desk.bigUntil || 0))) deskHop(true);
  // csak a saját körödben lehet nálad a revolver; kő papír olló választás csak párbajkor él
  if (!(game.mode === 'rr' && game.ph === 'play' && rr.h === myIdOr() && (rr.st === 'turn' || rr.st === 'after') && game.seat)) desk.gun = desk.self = false;
  if (!(game.mode === 'rr' && game.ph === 'play' && (rr.st === 'duel' || rr.st === 'dres'))) desk.rps = 0;
  _dq.setFromAxisAngle(_YAX, desk.yaw);                  // csak a vízszintes nézés forgatja a kezeket
  if (desk.mon) {
    // a monitor elé lépsz: a kamera a képernyőre néz (a test marad)
    _dv.copy(desk.mon).add(new THREE.Vector3(0, 0.04, 0.72));
    rig.updateMatrixWorld(true);
    const m = new THREE.Matrix4().lookAt(_dv, desk.mon, _YAX); _dq2.setFromRotationMatrix(m);
    camera.position.copy(rig.worldToLocal(_dv.clone()));
    camera.quaternion.copy(rig.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(_dq2));
    if (deskNearMonitor() === null && camera.position.length() > 6) desk.mon = null;
  } else {
    camera.position.set(0, DESK_HEAD, 0);
    _de.set(desk.pitch, desk.yaw, 0); camera.quaternion.setFromEuler(_de);
  }
  camera.updateMatrixWorld(true);
  const sel = deskSel(), act = sel.length ? sel : ['right'];
  for (const h of hands) {
    const side = h.side === 'left' ? 'left' : 'right', o = desk.cur[side];
    { const tg = desk.off[side], d = _dv.subVectors(tg, o), L_ = d.length(), mx = DESK_HAND_SPEED * dt; if (L_ > mx) o.addScaledVector(d, mx / L_); else o.copy(tg); }
    desk.punch[side] -= Math.sign(desk.punch[side]) * Math.min(Math.abs(desk.punch[side]), 1 / 60 * 4);   // W: előre, S: hátra lendül
    _dv.copy(o); _dv.z -= desk.punch[side] * 0.25;         // ugrásnál a kéz lendül
    h.grip.position.set(0, DESK_HEAD, 0).add(_dv.applyQuaternion(_dq));
    if (side === 'right' && desk.gun && desk.self && !desk.mon) h.grip.position.set(0, DESK_HEAD, 0).add(_dv.set(0.27, -0.03, 0.02).applyQuaternion(camera.quaternion));   // F: a revolver a fejedhez
    h.grip.quaternion.copy(_dq).multiply(DESK_HAND_Q);
    h.grip.updateMatrix(); h.grip.matrixWorldNeedsUpdate = true;
    // célzó sugár: amerre nézel
    h.ray.position.copy(h.grip.position); _de.set(desk.pitch, desk.yaw, 0); h.ray.quaternion.setFromEuler(_de);
    h.ray.updateMatrix(); h.ray.matrixWorldNeedsUpdate = true;
    const mine = act.includes(h.side) && !desk.mon, b = h.gamepad.buttons;
    const set = (i, v) => { b[i].pressed = v; b[i].touched = v; b[i].value = v ? 1 : 0; };
    set(0, (mine && desk.lmb) || (side === 'right' && desk.rmb && !!h.grab)); set(1, mine && desk.rmb);   // jobb klikkel fogott játékos: amíg nyomod, fogod
    set(4, mine && desk.keys.has('c')); set(5, mine && desk.keys.has('b'));
    h.active = true;
  }
}
// PC: szörnyként fogott játékos -> X: letépi a fejét vagy egy karját (véletlen, ami még megvan)
function deskTear() {
  if (me.dead || me.form < 1) return false;
  for (const h of hands) {
    if (!h.grab) continue;
    const id = h.grab.id, av = targetAvatar(id); if (!av) continue;
    const ms = av.missing || 0, parts = ['head', 'armL', 'armR'].filter(p => !(ms & PART_BIT[p]));
    if (!parts.length) continue;
    const part = parts[Math.floor(Math.random() * parts.length)];
    for (const x of hands) if (x.grab && x.grab.id === id) { x.grab = null; x.busy = false; }
    emit({ e: 'limb', to: id, part, hs: h.side });
    return true;
  }
  return false;
}
// PC: W / A / S / D -> ugrás előre / balra / hátra / jobbra (a kezekkel ellöki magát); több egyszerre = átlósan
function deskHop(auto, big) {
  big = big || gameT < (desk.bigUntil || 0) || desk.keys.has(' ');
  if (me.dead || me.grabbed || game.seat || game.frozenAt || gameT < (desk.pushNext || 0)) return;
  if (auto && !(vel.y > -0.6 && vel.y < 0.35)) return;          // nyomva tartva csak földről ugrik újra
  const f = (desk.keys.has('w') ? 1 : 0) - (desk.keys.has('s') ? 1 : 0), r = (desk.keys.has('d') ? 1 : 0) - (desk.keys.has('a') ? 1 : 0);
  if (!f && !r && !big) return;
  if (big && !(vel.y > -0.6 && vel.y < 0.35)) return;           // SPACE: csak földről (nincs végtelen ugrás a levegőben)
  camera.getWorldDirection(_dv); _dv.y = 0; if (_dv.lengthSq() < 1e-6) return; _dv.normalize();
  const fx = _dv.x, fz = _dv.z;                                    // előre, és jobbra = (-fz, fx)
  _dv.set(fx * f - fz * r, 0, fz * f + fx * r); if (_dv.lengthSq() > 1e-6) _dv.normalize();
  desk.pushNext = gameT + (big ? 0.7 : 0.45); if (big) desk.bigUntil = 0;
  // SPACE: nagy ugrás (felfelé, és ha W/A/S/D is nyomva van, arra is nagyobbat)
  vel.copy(_dv).multiplyScalar(big ? 6.2 : 5.0); vel.y = big ? 4.6 : 2.2;
  me.deskPushT = 0.28;                                    // ennyi ideig a kezek nem tapadnak vissza
  wasTouching = false; velHistory.length = 0;            // (különben az elengedés nullázná a lendületet, ha a kéz a földön volt)
  for (const h of hands) { h.touching = false; h.wall = false; }
  desk.punch.left = desk.punch.right = f >= 0 ? 1 : -1;
  if (!playSound('tap', null, 0.5)) beep(160, 0.06, 0.05, 'sine');
}
// PC: jobb klikk. Szörnyként: elkapja a közeli (kb. 1,6 m-en belüli, előtted lévő) játékost, amíg nyomod.
//  Majomként: üt egyet; ha előtted (kb. 1,5 m-en belül) egy szörny van, leüti (7 mp-ig ájult).
function deskRMB() {
  if (me.dead || me.downT > 0 || me.grabbed) return;
  const h = handBySide('right'); if (!h || h.busy || h.grab || armGone(h)) return;
  const hd = getHead(new THREE.Vector3()), fw = camera.getWorldDirection(new THREE.Vector3()), d = new THREE.Vector3();
  const score = c => { d.subVectors(c, hd); const L_ = d.length(); if (L_ > 1e-3 && d.dot(fw) / L_ < 0.35) return null; return L_; };   // csak ami előtted van
  if (me.form > 0) {
    if (me.pillHand === h) return;
    let best = null, bd = 1.6;
    forEachTarget((id, av, base) => {
      if (!base) return;
      for (const sp of av.bodySpheres()) { const L_ = score(sp.c); if (L_ !== null && L_ - sp.r < bd) { bd = L_ - sp.r; best = id; } }
    });
    if (best) {
      h.grab = { id: best, part: 'body', t: gameT, pair: null }; h.busy = true; h.touching = false;
      beep(240, 0.08, 0.06, 'square');
    }
    return;
  }
  desk.punch.right = 1;                                              // a kéz előre lendül
  if (gameT < (desk.hitNext || 0)) return;
  desk.hitNext = gameT + 0.8;
  let hit = null, bd = 1.5;
  for (const [id, r] of net.remotes) {
    if (r.d || r.m === 0 || !r.avatar || r.k || !canKO(id, 1)) continue;
    for (const sp of r.avatar.bodySpheres()) { const L_ = score(sp.c); if (L_ !== null && L_ - sp.r < bd) { bd = L_ - sp.r; hit = id; } }
  }
  if (hit) { emit({ e: 'ko', to: hit, t: KO_MONSTER_T, m: 1 }); if (!playSound('punch', null, 0.8)) beep(120, 0.12, 0.08, 'square'); }
  else beep(200, 0.04, 0.03, 'sine');
}
// PC: F a láda közelében = kiveszi belőle a pirulát (ha csukva van, ki is nyitja); a jobb kezedbe kerül
function deskPill() {
  if (me.dead || me.pillHand) return;
  getHead(_dv);
  let best = -1, bd = 1.6;
  chests.forEach((c, ci) => { if (!c.g || !c.g.visible || !c.hasPill) return; c.g.getWorldPosition(_v2); const d = Math.hypot(_v2.x - _dv.x, _v2.z - _dv.z); if (d < bd) { bd = d; best = ci; } });
  if (best < 0) return;
  const c = chests[best], h = handBySide('right');
  if (!c.open) emit({ e: 'lid', ci: best, o: 1 });
  me.pillHand = h; me.pillFrom = best; beep(880, 0.1, 0.05, 'sine');
  emit({ e: 'pill', ci: best });
}
// PC: X a saját körödben az orosz rulettben = a revolver felvétele / letétele (bal klikk = lövés, F = maga felé)
function deskGun() {
  if (!(game.mode === 'rr' && game.ph === 'play' && rr.h === myIdOr() && (rr.st === 'turn' || rr.st === 'after') && game.seat && !me.dead)) return false;
  desk.gun = !desk.gun; if (!desk.gun) desk.self = false;
  beep(desk.gun ? 400 : 250, 0.05, 0.05, 'square');
  return true;
}
// PC: X a gomb közelében = megnyomja, láda közelében = kinyitja / becsukja
function deskUse() {
  if (me.dead) return;
  getHead(_dv);
  let best = null, bd = 1.4;
  for (const b of buttons) { if (!b.g.visible || b.cool > 0) continue; const d = b.center.distanceTo(_dv); if (d < bd) { bd = d; best = b; } }
  let bestC = -1, bc = 1.6;
  chests.forEach((c, ci) => { if (!c.g || !c.g.visible) return; c.g.getWorldPosition(_v2); const d = Math.hypot(_v2.x - _dv.x, _v2.z - _dv.z); if (d < bc && d < bd) { bc = d; bestC = ci; } });
  if (bestC >= 0) { const c = chests[bestC]; emit({ e: 'lid', ci: bestC, o: c.open ? 0 : 1 }); beep(300, 0.06, 0.05, 'square'); return; }
  if (best) { best.cool = 0.7; best.pressT = 0.2; beep(520, 0.08); best.onPress(); }
}
const micBtn = document.getElementById('startMic'), micMsg = document.getElementById('micMsg');
function showMic() {
  if (!micMsg) return;
  micMsg.textContent = voice.mic ? '🎤 Mikrofon BE – a közelben lévők hallanak' : voice.err ? '🎤 Mikrofon nincs engedélyezve (' + voice.err + ') – a többieket így is hallod' : '';
  if (micBtn) micBtn.style.display = voice.mic ? 'none' : 'inline-block';
}
if (micBtn) micBtn.addEventListener('click', async () => { ensureAudio(); voice.err = null; micMsg.textContent = 'Engedélyezd a mikrofont...'; await initMic(); showMic(); });
async function setupVRStart() {
  if (pcBtn) { pcBtn.style.display = 'block'; pcBtn.addEventListener('click', startPC); }
  const diag = ['Verzió: ' + GAME_VERSION, 'HTTPS: ' + (window.isSecureContext ? 'igen' : 'NEM')];
  if (!('xr' in navigator)) {
    diag.push('WebXR: nincs');
    startDiag.textContent = diag.join('  |  ');
    startMsg.textContent = 'Ezen a gépen nincs VR: játssz PC-n (gomb lent), vagy nyisd meg a Meta Quest böngészőjében.';
    return;
  }
  // a gomb MINDIG megjelenik: nem bízunk a "támogatott-e" kérdésben, egyszerűen megpróbáljuk
  startBtn.style.display = 'block';
  startBtn.addEventListener('click', startVR);
  startMsg.textContent = 'Nyomd meg a gombot, és engedélyezd a VR-t.';
  let sup = '?';
  try { sup = (await navigator.xr.isSessionSupported('immersive-vr')) ? 'igen' : 'nem'; } catch (e) { sup = 'hiba'; }
  const appWindow = window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: minimal-ui)').matches);
  diag.push('WebXR: van', 'VR jelzés: ' + sup, 'Ablak: ' + (appWindow ? 'telepített app' : 'böngésző'));
  startDiag.textContent = diag.join('  |  ');
  if (sup !== 'igen' && appWindow) {
    startMsg.innerHTML = 'Ez egy telepített 2D-s app ablak, itt a Quest nem enged VR-t.<br>' +
      'Zárd be, és nyisd meg a sima <b>Böngésző</b> appban: <b>' + location.host + location.pathname + '</b>';
  } else if (sup !== 'igen') {
    startMsg.textContent = 'A böngésző nem jelez VR-t. Próbáld a Meta Quest Böngészőben (nem telepített appként).';
  }
  // ha a Quest böngésző támogatja, magától felajánlja a VR indítását
  if (navigator.xr.offerSession) {
    navigator.xr.offerSession('immersive-vr', SESSION_INIT).then(onSessionStarted).catch(() => {});
  }
}
setupVRStart();

renderer.xr.addEventListener('sessionstart', () => { rig.rotation.set(0, 0, 0); respawn(); });
renderer.xr.addEventListener('sessionend', () => { rig.rotation.set(0, 0, 0); respawn(); });

// ============================================================
//  HÁLÓZAT (PeerJS, P2P) – a szobát létrehozó gép a "host"
// ============================================================
const net = {
  peer: null, isHost: false, connected: false, room: null, status: 'OFFLINE', myId: null,
  hostConn: null, conns: new Map(), states: new Map(), remotes: new Map(), retries: 0, session: 0,
};
function setStatus(s) { net.status = s; screenDirty = true; }
// több STUN szerver + a PeerJS közvetítő (TURN) szervere: ha két gép közvetlenül nem éri el egymást, ezen át megy
const PEER_OPTS = { debug: 0, config: { sdpSemantics: 'unified-plan', iceServers: [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' },
] } };
const CONN_TIMEOUT = 12000, CONN_TRIES = 3;
function sanitizeCode(c) { return c.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10); }

function leaveRoom(silent) {
  net.session++;
  closeAllCalls();
  try { if (net.hostConn) net.hostConn.close(); } catch (e) {}
  for (const c of net.conns.values()) { try { c.close(); } catch (e) {} }
  try { if (net.peer) net.peer.destroy(); } catch (e) {}
  net.peer = null; net.hostConn = null; net.conns.clear(); net.states.clear();
  net.isHost = false; net.connected = false;
  for (const id of [...net.remotes.keys()]) removeRemote(id);
  if (!silent) { net.room = null; setStatus('OFFLINE'); }
}

// automatikus szoba: a nyilvános szobák (PUB1, PUB2, ...) közül az első, ahol van szabad hely (max 15 fő);
// ha még egyik sem fut, te leszel a PUB1 (vagy az első szabad) hostja, és oda jönnek a többiek
const PUB_MAX = 30;
function autoJoin(manual) {
  if (!manual && (net.room || net.connected)) return;
  net.mm = { k: 1, manual: !!manual };
  pc.code = '';
  joinRoom('PUB1', false, true);
}
function joinRoom(rawCode, isRetry, keepMM) {
  const code = sanitizeCode(rawCode);
  if (!code) return;
  if (typeof Peer === 'undefined') { setStatus('NINCS NET (PEERJS)'); return; }
  if (!isRetry && !keepMM) net.mm = null;      // saját kód: csak abba a szobába megy
  if (!isRetry) { net.retries = 0; net.connFails = 0; net.netFails = 0; }
  leaveRoom(true);
  const session = net.session;
  net.room = code; net.synced = false;
  setStatus('CSATLAKOZÁS...');
  const peer = new Peer(undefined, PEER_OPTS);
  net.peer = peer; setupVoice(peer, session);
  let decided = false;
  const becomeHostOnce = () => { if (decided || session !== net.session) return; decided = true; becomeHost(code); };
  peer.on('open', id => {
    if (session !== net.session) return;
    net.myId = id;
    const conn = peer.connect(NET_PREFIX + code, { reliable: true });
    // a host létezik (különben 'peer-unavailable' hibát kapnánk), csak a kapcsolat nem jön létre:
    // NEM leszünk host (az foglalt), hanem újra próbáljuk; nyilvános szobánál végül a következő szoba jön
    const connFailed = () => {
      if (decided || session !== net.session) return;
      decided = true;
      net.connFails = (net.connFails || 0) + 1;
      if (net.connFails < CONN_TRIES) { setStatus('KAPCSOLÓDÁS A HOSTHOZ... (' + (net.connFails + 1) + '. PRÓBA)'); setTimeout(() => { if (session === net.session) joinRoom(code, true, true); }, 500); }
      else if (net.mm && net.mm.k < PUB_MAX) { net.mm.k++; setStatus('NEM ÉRHETŐ EL, KÖVETKEZŐ SZOBA...'); const k = net.mm.k; setTimeout(() => { if (session === net.session && net.mm) joinRoom('PUB' + k, false, true); }, 300); }
      else { leaveRoom(true); setStatus('NEM SIKERÜLT CSATLAKOZNI (HÁLÓZAT)'); }
    };
    const timer = setTimeout(connFailed, CONN_TIMEOUT);
    conn.on('error', () => { clearTimeout(timer); connFailed(); });
    conn.on('open', () => {
      if (session !== net.session) return;
      clearTimeout(timer); decided = true; net.connFails = 0; net.netFails = 0;
      net.hostConn = conn; net.isHost = false; net.connected = true;
      setStatus(net.mm ? 'ONLINE SZOBA ' + code + ' (VENDÉG)' : 'BENT VAGY (VENDÉG)');
    });
    conn.on('data', d => { if (session === net.session) onClientData(d); });
    conn.on('close', () => {
      if (session !== net.session || !net.connected) return;
      setStatus('HOST KILÉPETT...');
      net.connected = false;
      for (const id of [...net.remotes.keys()]) removeRemote(id);
      setTimeout(() => { if (session === net.session) joinRoom(code, true); }, 300 + Math.random() * 1500);
    });
  });
  peer.on('error', err => {
    if (session !== net.session) return;
    if (err.type === 'peer-unavailable') becomeHostOnce();
    else if (!net.connected) netRetry(code, err);
  });
}

function becomeHost(code) {
  leaveRoom(true);
  const session = net.session;
  net.room = code;
  setStatus('SZERVER INDÍTÁSA...');
  const peer = new Peer(NET_PREFIX + code, PEER_OPTS);
  net.peer = peer; setupVoice(peer, session);
  peer.on('open', id => {
    if (session !== net.session) return;
    net.myId = id; net.isHost = true; net.connected = true; net.netFails = 0;
    setStatus(net.mm ? 'ONLINE SZOBA ' + code + ' - VÁROD A TÖBBIEKET' : 'SZERVER FUT (HOST)');
  });
  peer.on('connection', conn => {
    conn.on('open', () => {
      if (session !== net.session) return;
      if (net.conns.size >= MAX_PLAYERS - 1) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); return; }
      net.conns.set(conn.peer, conn);
      screenDirty = true;
    });
    conn.on('data', d => {
      if (session !== net.session || !d) return;
      if (d.t === 'ev') { d.from = conn.peer; handleEv(d); relayEv(d, conn.peer); return; }
      if (d.t !== 's') return;
      d.id = conn.peer;
      net.states.set(conn.peer, d);
      applyRemote(d);
    });
    conn.on('close', () => {
      net.conns.delete(conn.peer); net.states.delete(conn.peer);
      removeRemote(conn.peer);
    });
  });
  peer.on('error', err => {
    if (session !== net.session) return;
    if (err.type === 'unavailable-id' && net.retries++ < 5) {
      setTimeout(() => { if (session === net.session) joinRoom(code, true, true); }, 700 + Math.random() * 800);
    } else if (!net.connected) netRetry(code, err);
  });
}

// hálózati hiba (pl. nem éri el a PeerJS szervert): pár másodperc múlva újra próbálja
function netRetry(code, err) {
  const t = String(err && err.type || 'NET').toUpperCase();
  net.netFails = (net.netFails || 0) + 1;
  if (net.netFails <= 4) { setStatus('HÁLÓZATI HIBA (' + t + '), ÚJRA...'); const s = net.session; setTimeout(() => { if (s === net.session) joinRoom(code, true, true); }, 2500); }
  else setStatus('HIBA: ' + t);
}
function onClientData(d) {
  if (!d) return;
  if (d.t === 'full') {
    if (net.mm && net.mm.k < PUB_MAX) { net.mm.k++; setStatus('TELE, KÖVETKEZŐ SZOBA...'); const k = net.mm.k; setTimeout(() => { if (net.mm) joinRoom('PUB' + k, false, true); }, 200); return; }
    leaveRoom(); setStatus('A SZOBA TELE VAN'); return;
  }
  if (d.t === 'ev') { if (d.from !== net.myId) handleEv(d); return; }
  if (d.t === 'all') {
    if (!net.synced && d.w) { net.synced = true; applyWorld(d.w); }
    const seen = new Set();
    for (const p of d.p) { if (p.id === net.myId) continue; seen.add(p.id); applyRemote(p); }
    for (const id of [...net.remotes.keys()]) if (!seen.has(id)) removeRemote(id);
  }
}

const r3 = v => Math.round(v * 1000) / 1000;
function myState() {
  getHead(_v1);
  camera.getWorldQuaternion(_hq);
  const LH = handBySide('left'), RH = handBySide('right');
  const L = LH.vis, R = RH.vis, lq = LH.gq, rq = RH.gq;
  const r2 = v => Math.round(v * 100) / 100;
  return {
    t: 's', id: net.myId, c: myColor, n: myName,
    h: [r3(_v1.x), r3(_v1.y), r3(_v1.z)],
    q: [r3(_hq.x), r3(_hq.y), r3(_hq.z), r3(_hq.w)],
    l: [r3(L.x), r3(L.y), r3(L.z)],
    r: [r3(R.x), r3(R.y), r3(R.z)],
    lq: [r3(lq.x), r3(lq.y), r3(lq.z), r3(lq.w)],
    rq: [r3(rq.x), r3(rq.y), r3(rq.z), r3(rq.w)],
    f: [...LH.fing, ...RH.fing].map(r2),
    m: me.form, d: me.dead ? 1 : 0,
    gl: LH.grab ? LH.grab.id : '', gr: RH.grab ? RH.grab.id : '',
    pl: me.pillHand ? (me.pillHand === LH ? 1 : 2) : 0,
    ms: me.missing,
    k: me.downT > 0 ? 1 : 0,
    fl: me.flungT > 0 ? 1 : 0,
    rv: rr.hold ? (rr.hold.side === 'left' ? 1 : 2) : 0,
    g: game.mine && game.mode === 'rr' && (rr.da === net.myId || rr.db === net.myId) ? myRPS() : 0,
    rvq: rr.hold && rr.mesh ? [r3(rr.mesh.quaternion.x), r3(rr.mesh.quaternion.y), r3(rr.mesh.quaternion.z), r3(rr.mesh.quaternion.w)] : 0,
  };
}

function netTick() {
  if (!net.connected) return;
  const st = myState();
  if (net.isHost) {
    const all = { t: 'all', p: [st, ...net.states.values()], w: worldState() };
    for (const c of net.conns.values()) { try { c.send(all); } catch (e) {} }
  } else if (net.hostConn && net.hostConn.open) {
    try { net.hostConn.send(st); } catch (e) {}
  }
}

function attachRemoteAvatar(r) {
  const key = FORMS[r.m] || 'player';
  const want = avatarReady(key) ? key : 'player';
  if (!avatarReady(want)) return;
  if (r.avatar && r.avatar.model === want) return;
  if (r.avatar) { scene.remove(r.avatar.root); r.avatar.dispose(); }
  r.avatar = createAvatar(COLORS[r.c] ? COLORS[r.c].hex : 0xffffff, { layer: 0, model: want });
  r.avatar.setMissing(r.ms || 0);
  r.avatar.root.visible = !r.d;
  scene.add(r.avatar.root);
  r.hl.visible = r.hr.visible = false;
}
function applyRemote(p) {
  let r = net.remotes.get(p.id);
  if (!r) {
    const mat = new THREE.MeshLambertMaterial({ color: COLORS[p.c] ? COLORS[p.c].hex : 0xffffff });
    r = {
      c: p.c, avatar: null, handMat: mat,
      hl: new THREE.Mesh(handGeo, mat), hr: new THREE.Mesh(handGeo, mat),
      h: new THREE.Vector3(...p.h), q: new THREE.Quaternion(), l: new THREE.Vector3(...p.l), r: new THREE.Vector3(...p.r),
      th: new THREE.Vector3(), tq: new THREE.Quaternion(), tl: new THREE.Vector3(), tr: new THREE.Vector3(),
      lq: null, rq: null, tlq: new THREE.Quaternion(), trq: new THREE.Quaternion(), f: [0, 0, 0, 0, 0, 0], tf: [0, 0, 0, 0, 0, 0],
    };
    if (p.q) r.q.set(p.q[0], p.q[1], p.q[2], p.q[3]).normalize();
    r.m = p.m | 0; r.d = !!p.d; r.gl = ''; r.gr = ''; r.pl = 0; r.glT = 0; r.grT = 0; r.ms = p.ms | 0;
    r.pill = makePill(); r.pill.visible = false; scene.add(r.pill);
    r.n = cleanName(p.n) || 'MAJOM';
    r.tag = makeNameTag(r.n);
    r.tag.position.copy(r.h); r.tag.position.y += NAME_TAG_UP;
    scene.add(r.hl, r.hr, r.tag);
    net.remotes.set(p.id, r);
    attachRemoteAvatar(r);
    screenDirty = true;
  }
  const nn = cleanName(p.n) || 'MAJOM';
  if (nn !== r.n) { r.n = nn; r.tag.userData.setText(nn); screenDirty = true; }
  // forma (majom / szörny), halott-e, kit fog, van-e pirula a kezében
  const dead = !!p.d;
  if (dead) r.d = true;
  else if (r.d && !(r.dHold > gameT)) { r.d = false; r.ms = 0; if (r.avatar) { r.avatar.clearMarks(); r.avatar.setMissing(0); } }
  // hiányzó testrészek (ha egy letépés eseményről lemaradtunk)
  const ms = p.ms | 0;
  if (!r.d && (ms & ~r.ms)) { r.ms |= ms; if (r.avatar) r.avatar.setMissing(r.ms); }
  const m = (p.m | 0);
  if (m !== r.m) { r.m = m; attachRemoteAvatar(r); }
  const gl = p.gl || '', gr = p.gr || '';
  if (gl !== r.gl) r.glT = gameT;
  if (gr !== r.gr) r.grT = gameT;
  r.gl = gl; r.gr = gr; r.pl = p.pl | 0; r.k = p.k | 0; r.fl = p.fl | 0; r.rv = p.rv | 0; r.g = p.g | 0; if (Array.isArray(p.rvq)) (r.rvq || (r.rvq = new THREE.Quaternion())).set(p.rvq[0], p.rvq[1], p.rvq[2], p.rvq[3]).normalize(); else r.rvq = null;
  if (p.c !== r.c && COLORS[p.c]) { r.c = p.c; r.handMat.color.setHex(COLORS[p.c].hex); if (r.avatar) r.avatar.setColor(COLORS[p.c].hex); }
  r.th.set(p.h[0], p.h[1], p.h[2]);
  if (p.q) r.tq.set(p.q[0], p.q[1], p.q[2], p.q[3]).normalize();
  r.tl.set(...p.l); r.tr.set(...p.r);
  if (p.lq && p.rq) {
    r.tlq.set(...p.lq).normalize(); r.trq.set(...p.rq).normalize();
    if (!r.lq) { r.lq = r.tlq.clone(); r.rq = r.trq.clone(); }
  }
  if (Array.isArray(p.f) && p.f.length === 6) r.tf = p.f;
}
function removeRemote(id) {
  const r = net.remotes.get(id); if (!r) return;
  scene.remove(r.hl, r.hr, r.tag, r.pill); if (r.avatar) { scene.remove(r.avatar.root); r.avatar.dispose(); }
  for (const h of hands) if (h.grab && h.grab.id === id) { h.grab = null; h.busy = false; }
  r.tag.material.map.dispose(); r.tag.material.dispose();
  net.remotes.delete(id);
  screenDirty = true;
}
function updateRemotes(dt) {
  const k = 1 - Math.exp(-15 * dt);
  for (const r of net.remotes.values()) {
    r.h.lerp(r.th, k); r.l.lerp(r.tl, k); r.r.lerp(r.tr, k); r.q.slerp(r.tq, k);
    r.hl.position.copy(r.l); r.hr.position.copy(r.r);
    r.tag.position.copy(r.h); r.tag.position.y += NAME_TAG_UP;
    r.tag.visible = !r.d;
    if (r.avatar) r.avatar.root.visible = !r.d;
    r.pill.visible = !r.d && r.pl > 0;
    if (r.pill.visible) { r.pill.position.copy(r.pl === 1 ? r.l : r.r); r.pill.position.y += 0.03; }
    if (r.lq) { r.lq.slerp(r.tlq, k); r.rq.slerp(r.trq, k); }
    for (let i = 0; i < 6; i++) r.f[i] += ((+r.tf[i] || 0) - r.f[i]) * k;
    // leütve / ájultan fekszik, vagy egy ütéstől repül: rongybaba (lógó, himbálózó karok)
    if (r.avatar && !r.d && (r.k || r.fl || (r.flop && r.flop.tilt > 0.02))) flopAvatar(r.avatar, flopState(r), r.h, r.q, !!r.k, dt);
    else if (r.avatar) r.flop = null, r.avatar.update(r.h, r.q,
      { p: r.l, q: r.lq, f: r.f.slice(0, 3) },
      { p: r.r, q: r.rq, f: r.f.slice(3, 6) }, dt);
    if (r.avatar && !r.d) bleedFx(r.avatar, dt);
  }
}
window.addEventListener('beforeunload', () => leaveRoom(true));
setInterval(netTick, 1000 / NET_HZ);

// ============================================================
//  HANG CSEVEGÉS (közelségi): mindenki mindenkivel közvetlenül (PeerJS hívás),
//  a hang a beszélő fejéből jön és távolodva halkul; beszéd közben mozog a szája
// ============================================================
const VOICE_MAX_DIST = 16;       // ennél messzebbről már nem hallod
const voice = { mic: null, asking: false, err: null, silent: null, calls: new Map(), tried: new Map(), myAn: null, myBuf: null, myLevel: 0 };
showMic();
async function initMic() {
  if (voice.mic || voice.asking) return !!voice.mic;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { voice.err = 'nincs'; return false; }
  voice.asking = true;
  try {
    voice.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const ac = ensureAudio();
    voice.myAn = ac.createAnalyser(); voice.myAn.fftSize = 512; voice.myBuf = new Uint8Array(voice.myAn.fftSize);
    ac.createMediaStreamSource(voice.mic).connect(voice.myAn);
    // a már futó hívásokban a néma hangot lecseréljük a mikrofonra
    const tr = voice.mic.getAudioTracks()[0];
    for (const c of voice.calls.values()) {
      try { const s = c.call.peerConnection && c.call.peerConnection.getSenders().find(x => x.track && x.track.kind === 'audio'); if (s) s.replaceTrack(tr); } catch (e) {}
    }
    voice.err = null;
  } catch (e) { voice.err = e.name || 'hiba'; }
  voice.asking = false; screenDirty = true;
  return !!voice.mic;
}
// ha nincs mikrofon, néma hangot küldünk (így mások hangját akkor is halljuk)
function outStream() {
  if (voice.mic) return voice.mic;
  if (!voice.silent) voice.silent = ensureAudio().createMediaStreamDestination().stream;
  return voice.silent;
}
function setupVoice(peer, session) {
  peer.on('call', call => {
    if (session !== net.session) { try { call.close(); } catch (e) {} return; }
    try { call.answer(outStream()); } catch (e) { return; }
    attachCall(call.peer, call);
  });
}
function attachCall(id, call) {
  const old = voice.calls.get(id);
  if (old && old.call !== call) closeCall(id);
  const c = { call, stream: null, el: null, src: null, an: null, buf: null, panner: null, gain: null, level: 0 };
  voice.calls.set(id, c);
  call.on('stream', s => {
    if (voice.calls.get(id) !== c || c.stream) return;
    c.stream = s;
    try {
      // (Chrome: a távoli hang csak akkor folyik a WebAudio-ba, ha egy néma audio elem is lejátssza)
      c.el = new Audio(); c.el.srcObject = s; c.el.muted = true; c.el.play().catch(() => {});
      const ac = ensureAudio();
      c.src = ac.createMediaStreamSource(s);
      c.an = ac.createAnalyser(); c.an.fftSize = 512; c.buf = new Uint8Array(c.an.fftSize);
      c.panner = ac.createPanner();
      c.panner.panningModel = 'HRTF'; c.panner.distanceModel = 'linear';
      c.panner.refDistance = 1; c.panner.maxDistance = VOICE_MAX_DIST; c.panner.rolloffFactor = 1;
      c.gain = ac.createGain(); c.gain.gain.value = 1.6;
      c.src.connect(c.an); c.src.connect(c.gain).connect(c.panner).connect(ac.destination);
    } catch (e) {}
  });
  call.on('close', () => { if (voice.calls.get(id) === c) closeCall(id); });
  call.on('error', () => { if (voice.calls.get(id) === c) closeCall(id); });
}
function closeCall(id) {
  const c = voice.calls.get(id); if (!c) return;
  voice.calls.delete(id);
  try { c.call.close(); } catch (e) {}
  try { if (c.src) c.src.disconnect(); if (c.panner) c.panner.disconnect(); if (c.el) { c.el.srcObject = null; } } catch (e) {}
}
function closeAllCalls() { for (const id of [...voice.calls.keys()]) closeCall(id); voice.tried.clear(); }
function levelOf(an, buf) {
  an.getByteTimeDomainData(buf);
  let s = 0; for (let i = 0; i < buf.length; i++) { const x = (buf[i] - 128) / 128; s += x * x; }
  return Math.sqrt(s / buf.length);
}
const _lf = new THREE.Vector3(), _lu = new THREE.Vector3(), _lq = new THREE.Quaternion();
function updateVoice(dt) {
  // hívások: a kisebb azonosítójú hív, a másik felveszi
  if (net.connected && net.peer && net.myId && !net.peer.disconnected) {
    for (const id of net.remotes.keys()) {
      if (voice.calls.has(id) || !(net.myId < id)) continue;
      const last = voice.tried.get(id) || -99;
      if (gameT - last < 6) continue;
      voice.tried.set(id, gameT);
      try { const call = net.peer.call(id, outStream()); if (call) attachCall(id, call); } catch (e) {}
    }
  }
  for (const id of [...voice.calls.keys()]) if (!net.remotes.has(id)) closeCall(id);
  if (!audioCtx) return;
  // a hallgató = a fejed
  const L = audioCtx.listener;
  getHead(_head); camera.getWorldQuaternion(_lq);
  _lf.set(0, 0, -1).applyQuaternion(_lq); _lu.set(0, 1, 0).applyQuaternion(_lq);
  if (L.positionX) {
    L.positionX.value = _head.x; L.positionY.value = _head.y; L.positionZ.value = _head.z;
    L.forwardX.value = _lf.x; L.forwardY.value = _lf.y; L.forwardZ.value = _lf.z;
    L.upX.value = _lu.x; L.upY.value = _lu.y; L.upZ.value = _lu.z;
  } else if (L.setPosition) { L.setPosition(_head.x, _head.y, _head.z); L.setOrientation(_lf.x, _lf.y, _lf.z, _lu.x, _lu.y, _lu.z); }
  // a többiek: hang a fejükből, száj mozgás a hangerő szerint
  for (const [id, c] of voice.calls) {
    const r = net.remotes.get(id); if (!r) continue;
    // spectator: a játékban lévők hangja a monitorból jön
    const sf = spec.on && game.players.includes(id) ? specEar(r.h, VOICE_MAX_DIST) : -1;
    if (c.panner) setParam(c.panner, 'position', sf >= 0 ? spec.scr : r.h);
    if (c.gain) c.gain.gain.value = r.d ? 0 : 1.6 * (sf >= 0 ? sf : 1);      // halott nem beszél
    const lv = c.an ? levelOf(c.an, c.buf) : 0;
    c.level += (Math.min(1, lv * 9) - c.level) * Math.min(1, dt * 18);
    if (r.avatar) r.avatar.setMouth(c.level > 0.08 ? c.level : 0);
  }
  // a saját szád (a tükörben látod)
  const my = voice.myAn ? levelOf(voice.myAn, voice.myBuf) : 0;
  voice.myLevel += (Math.min(1, my * 9) - voice.myLevel) * Math.min(1, dt * 18);
  if (myMirrorAvatar) myMirrorAvatar.setMouth(voice.myLevel > 0.08 ? voice.myLevel : 0);
}

// ============================================================
//  ESEMÉNYEK A HÁLÓZATON (ajtó, láda, találat, halál...)
//  a küldő azonnal végrehajtja magánál, a host továbbküldi mindenkinek
// ============================================================
const myIdOr = () => net.myId || 'me';
function sendEv(ev) {
  ev.t = 'ev'; ev.from = myIdOr();
  if (!net.connected) return;
  if (net.isHost) { for (const c of net.conns.values()) { try { c.send(ev); } catch (e) {} } }
  else if (net.hostConn && net.hostConn.open) { try { net.hostConn.send(ev); } catch (e) {} }
}
function emit(ev) { ev.from = myIdOr(); handleEv(ev); sendEv(ev); }
function relayEv(d, fromPeer) { // host: kliens eseménye -> többieknek
  for (const [id, c] of net.conns) if (id !== fromPeer) { try { c.send(d); } catch (e) {} }
}
const A3 = v => [r3(v.x), r3(v.y), r3(v.z)];
const V3 = a => new THREE.Vector3(a[0], a[1], a[2]);

function handleEv(ev) {
  if (ev.e === 'gs' || ev.e === 'vote' || ev.e === 'gstart' || ev.e === 'gend' || ev.e === 'gout' || ev.e === 'pvpHit' || ev.e === 'tag' || ev.e === 'rrPull' || ev.e === 'rrBang') { onGameEvent(ev); return; }
  switch (ev.e) {
    case 'door': setDoorOpen(ev.i, !!ev.o); break;
    case 'lid': { const c = chests[ev.ci | 0]; if (c) c.open = !!ev.o; break; }
    case 'pill': { const c = chests[ev.ci | 0]; if (c) c.hasPill = false; break; }
    case 'chestReset': chest.hasPill = true; chest.open = false; break;
    case 'pillBack': { const c = chests[ev.ci | 0]; if (c) c.hasPill = true; break; }
    case 'npcReset': for (const n of npcs) spawnNPC(n); break;
    case 'hit': onHit(ev); break;
    case 'shot': spawnProjectile(V3(ev.p), V3(ev.d), ev.from === myIdOr()); break;
    case 'npcThrow': {
      const n = npcs[ev.i]; if (!n || !n.alive) break;
      n.head.copy(V3(ev.p)); n.vel.copy(V3(ev.v)); n.flying = true; n.thrower = ev.from; n.heldOff = null; n.throwT = 0.4;
      break;
    }
    case 'npcDie': { const n = npcs[ev.i]; if (n) killNPC(n, ev.c, ev.v ? V3(ev.v) : null); break; }
    case 'die': onRemoteDie(ev); break;
    case 'tear': if (ev.to === myIdOr()) dieMe('tear'); break;
    case 'slam': if (ev.to === myIdOr()) dieMe('slam'); break;
    case 'ko': onKO(ev); break;
    case 'limb': onLimb(ev); break;
    case 'throw': if (ev.to === myIdOr() && !me.dead) {
      vel.copy(V3(ev.v)); me.thrownT = 1.5; me.grabbed = null; me.ignoreGrab = ev.from; me.ignoreT = 0.5;
      for (const h of hands) { h.touching = false; h.justStarted = true; }
      break;
    }
  }
}
// a később belépő a host első csomagjából megkapja a pálya állapotát
function worldState() {
  let mask = 0; npcs.forEach((n, i) => { if (n.alive) mask |= 1 << i; });
  return [doors[0] && doors[0].open ? 1 : 0, doors[1] && doors[1].open ? 1 : 0, chest.open ? 1 : 0, chest.hasPill ? 1 : 0, mask];
}
function applyWorld(w) {
  if (!Array.isArray(w)) return;
  setDoorOpen(0, !!w[0]); setDoorOpen(1, !!w[1]);
  chest.open = !!w[2]; chest.hasPill = !!w[3];
  npcs.forEach((n, i) => { const a = !!(w[4] & (1 << i)); if (a && !n.alive) spawnNPC(n); else if (!a && n.alive) killNPC(n, 'c', null, true); });
}

// ============================================================
//  SAJÁT ÁLLAPOT (forma, sérülés, halál, megfogva)
// ============================================================
const me = { form: 0, dead: false, deadT: 0, cs: 0, ss: 0, dmg: 0, downT: 0, flungT: 0, grabbed: null, thrownT: 0, slam: false, pillHand: null, flash: 0, ignoreGrab: null, ignoreT: 0, deathPos: new THREE.Vector3(), missing: 0, bleedT: 0, wasInSB: false };
// letépett karral az a kéz nem tud kapaszkodni / fogni
function armGone(h) { return !!(me.missing & (h.side === 'left' ? 2 : 4)); }
function setMyMissing(mask) {
  me.missing = mask;
  if (myMirrorAvatar) myMirrorAvatar.setMissing(mask);
  if (myFPAvatar) myFPAvatar.setMissing(mask);
}
const bodyOff = new THREE.Vector3(0, -0.75, 0);   // a törzs alja a fejhez képest (a modellből mérve)

// ============================================================
//  ÚJ TEREK: előtér (PVP / SAND BOX ajtók) + SAND BOX szoba
// ============================================================
function signTex(text, sub, color = '#3dff7a', bg = '#1b201d') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 160); g.strokeStyle = color; g.lineWidth = 8; g.strokeRect(6, 6, 500, 148);
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${sub ? 72 : 86}px monospace`; g.fillText(text, 256, sub ? 64 : 82);
  if (sub) { g.font = 'bold 30px monospace'; g.fillText(sub, 256, 124); }
  for (let i = 0; i < 250; i++) { g.fillStyle = `rgba(20,25,20,${Math.random() * 0.5})`; g.fillRect(Math.random() * 512, Math.random() * 160, 3, 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function addSign(text, sub, w, h, pos, normal, color, bg) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: signTex(text, sub, color, bg) }));
  m.position.copy(pos).addScaledVector(normal, 0.015); m.lookAt(_tmpV.copy(m.position).add(normal)); scene.add(m); return m;
}
const _Z = new THREE.Vector3(0, 0, 1);

// --- ajtók (felfelé csúsznak) ---
const doors = [];
function makeDoor(group, box, h) { const d = { group, box, open: false, t: 0, h, lights: [] }; doors.push(d); addCollider(box); return d; }
function setDoorOpen(i, o) { const d = doors[i]; if (!d || d.open === o) return; d.open = o; beep(o ? 300 : 200, 0.25, 0.05, 'sawtooth'); }
function updateDoors(dt) {
  for (const d of doors) {
    const goal = d.open ? 1 : 0;
    d.t += Math.sign(goal - d.t) * Math.min(Math.abs(goal - d.t), dt * 0.9);
    d.group.position.y = d.t * (d.h - 0.05);
    if (d.t > 0.3) removeCollider(d.box); else addCollider(d.box);
    if (d.lights.length) { d.lights[0].material.color.setHex(d.open ? 0x3dff7a : 0x0c3318); d.lights[1].material.color.setHex(d.open ? 0x3a0c0c : 0xff2a2a); }
  }
}

// --- gombok (kézzel benyomva) ---
const buttons = [];
const btnPlateMat = M.hazard, btnRingMat = new THREE.MeshLambertMaterial({ color: 0x2a2d2b });
function makeButton(pos, normal, label, onPress, capHex = 0xd42020) {
  const g = new THREE.Group(); g.position.copy(pos); g.quaternion.setFromUnitVectors(_Z, normal.clone().normalize()); scene.add(g);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.04), btnPlateMat); plate.position.z = 0.02; g.add(plate);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.03, 20), btnRingMat); ring.rotation.x = Math.PI / 2; ring.position.z = 0.05; g.add(ring);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.07, 0.06, 20), new THREE.MeshLambertMaterial({ color: capHex, emissive: capHex, emissiveIntensity: 0.25 }));
  cap.rotation.x = Math.PI / 2; cap.position.z = 0.08; g.add(cap);
  if (label) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.13), new THREE.MeshBasicMaterial({ map: signTex(label, null, '#ffe14a', '#1d1d16') }));
    s.position.set(0, 0.22, 0.005); g.add(s);
  }
  const b = { g, cap, center: pos.clone().addScaledVector(normal, 0.08), onPress, cool: 0, pressT: 0, inside: new Set() };
  buttons.push(b); return b;
}
function updateButtons(dt) {
  for (const b of buttons) {
    b.cool -= dt; b.pressT -= dt;
    b.cap.position.z = b.pressT > 0 ? 0.055 : 0.08;
    for (const h of hands) {
      if (!h.active) continue;
      const inside = h.probes.some(p => p.last.distanceTo(b.center) < 0.075 + p.r);
      if (inside && !b.inside.has(h) && b.cool <= 0 && b.g.visible) { b.cool = 0.7; b.pressT = 0.2; haptic(h, 0.7, 50); beep(520, 0.08); b.onPress(); }
      if (inside) b.inside.add(h); else b.inside.delete(h);
    }
  }
}

function buildRooms() {
  const wallM = new THREE.MeshLambertMaterial({ map: TX.wallTexture(31) }); wallM.map.repeat.set(3, 2);
  const wallM2 = new THREE.MeshLambertMaterial({ map: TX.wallTexture(41) }); wallM2.map.repeat.set(6, 2.5);
  const floorM = new THREE.MeshLambertMaterial({ map: TX.floorTexture(12) }); floorM.map.repeat.set(6, 6);
  const ceilM = M.ceil;
  // ---------- előtér: x 8.2..13.3, z -3.1..3.1, 4 m magas ----------
  addBox(5.2, 0.2, 6.4, 10.75, -0.1, 0, floorM);
  addBox(5.2, 0.2, 6.4, 10.75, 4.1, 0, ceilM);
  addBox(0.2, 4, 6.6, 13.4, 2, 0, wallM);
  // észak fal (PVP ajtó nyílással: x 10..11.6, 2.6 m)
  addBox(1.8, 4, 0.2, 9.1, 2, -3.2, wallM);
  addBox(1.7, 4, 0.2, 12.45, 2, -3.2, wallM);
  addBox(1.6, 1.4, 0.2, 10.8, 3.3, -3.2, wallM);
  // dél fal = a SAND BOX északi fala (SAND BOX ajtó nyílással)
  addBox(1.8, 5, 0.2, 9.1, 2.5, 3.2, wallM2);
  addBox(8.7, 5, 0.2, 15.95, 2.5, 3.2, wallM2);
  addBox(1.6, 2.4, 0.2, 10.8, 3.8, 3.2, wallM2);
  for (const z of [-1.4, 1.4]) { addBox(1.4, 0.06, 0.4, 10.75, 3.97, z, M.dark, false); addBox(1.3, 0.02, 0.32, 10.75, 3.93, z, M.lamp, false); }
  addBox(0.04, 0.35, 6.2, 13.29, 0.175, 0, M.dark, false);
  addDecal(TX.waterStainDecal(25), 1.2, 2.4, V(13.29, 2.8, 1.2), V(-1, 0, 0), { shiny: true });
  addDecal(TX.moldDecal(36), 1.6, 1.1, V(13.29, 0.5, -2.1), V(-1, 0, 0));

  // GAME ajtó: belépve átdob a játék váróba (ugyanabban a szobakódban)
  buildPortal(V(10.8, 0, -3.2), V(0, 0, 1), 'GAME', 'JÁTÉK VÁRÓ', '#ffb43d', () => teleportTo(GL_SPAWN, GL_YAW));
  // SAND BOX ajtó (gombbal nyílik)
  {
    const g = new THREE.Group(); scene.add(g);
    const parts = [
      addBox(1.6, 2.6, 0.1, 10.8, 1.3, 3.2, M.metal, false),
      addBox(1.6, 0.18, 0.12, 10.8, 0.09, 3.2, M.hazard, false),
      addBox(0.6, 0.4, 0.12, 10.8, 1.8, 3.2, M.glass, false),
    ];
    for (const p of parts) g.attach(p);
    makeDoor(g, box3(10, 0, 3.1, 11.6, 2.6, 3.3), 2.6);
  }
  addSign('SAND BOX', 'NYOMD MEG A GOMBOT', 1.5, 0.47, V(10.8, 3.05, 3.1), V(0, 0, -1), '#3dff7a');
  addSign('SAND BOX', null, 1.5, 0.47, V(10.8, 3.05, 3.3), V(0, 0, 1), '#3dff7a');
  addSign('<- LOBBY', null, 1.0, 0.31, V(13.29, 2.4, -1.0), V(-1, 0, 0), '#c8ffc0');

  // ajtó gombok
  makeButton(V(7.99, 1.25, 2.3), V(-1, 0, 0), 'AJTÓ', () => emit({ e: 'door', i: 0, o: doors[0].open ? 0 : 1 }));
  makeButton(V(8.21, 1.25, -2.3), V(1, 0, 0), 'AJTÓ', () => emit({ e: 'door', i: 0, o: doors[0].open ? 0 : 1 }));
  makeButton(V(12.2, 1.25, 3.09), V(0, 0, -1), 'AJTÓ', () => emit({ e: 'door', i: 1, o: doors[1].open ? 0 : 1 }));
  makeButton(V(9.4, 1.25, 3.31), V(0, 0, 1), 'AJTÓ', () => emit({ e: 'door', i: 1, o: doors[1].open ? 0 : 1 }));

  // ---------- SAND BOX: x 8.2..20.2, z 3.3..15.3, 5 m magas ----------
  addBox(12.2, 0.2, 12.2, 14.2, -0.1, 9.25, floorM);
  addBox(12.2, 0.2, 12.2, 14.2, 5.1, 9.25, ceilM);
  addBox(0.2, 5, 12.4, 20.3, 2.5, 9.25, wallM2);
  addBox(12.4, 5, 0.2, 14.2, 2.5, 15.4, wallM2);
  addBox(0.2, 5, 7.4, 8.1, 2.5, 11.7, wallM2);
  for (const x of [11, 17.4]) for (const z of [6.2, 12.4]) { addBox(1.4, 0.08, 0.45, x, 4.95, z, M.dark, false); addBox(1.3, 0.02, 0.36, x, 4.9, z, M.lamp, false); }
  const sbLight = addLight(new THREE.PointLight(0xf2fff4, 5, 16, 1.6)); sbLight.position.set(14.2, 4.3, 9.2);
  addSign('SAND BOX', 'TESZT TEREM', 2.4, 0.75, V(20.19, 3.4, 9.2), V(-1, 0, 0));
  // lábazat
  addBox(12, 0.35, 0.04, 14.2, 0.175, 15.29, M.dark, false);
  addBox(0.04, 0.35, 12, 20.19, 0.175, 9.25, M.dark, false);
  // ládák a mászáshoz + egy oszlop
  addBox(1, 1, 1, 19.5, 0.5, 14.6, M.crateA);
  addBox(1, 1, 1, 18.4, 0.5, 14.6, M.crateB);
  addBox(1, 2, 1, 19.5, 1.5, 13.5, M.crateC);
  addBox(0.7, 5, 0.7, 14.2, 2.5, 9.4, M.metal);
  addBox(0.76, 0.35, 0.76, 14.2, 0.175, 9.4, M.hazard, false);
  addDecal(TX.puddleDecal(27), 1.6, 1.2, V(12.0, 0.0, 10.4), V(0, 1, 0), { color: 0x445550, opacity: 0.5 });
  addDecal(TX.waterStainDecal(35), 1.4, 2.6, V(8.21, 3.2, 12.4), V(1, 0, 0), { shiny: true });
  // NPC újrahívó gomb
  makeButton(V(20.19, 1.3, 11.0), V(-1, 0, 0), 'NPC ÚJRA', () => emit({ e: 'npcReset' }), 0x2a8cff);
  addSign('NPC', 'ÚJRA LEHÍV', 0.7, 0.22, V(20.19, 1.75, 11.0), V(-1, 0, 0), '#7fc4ff');
}

// ============================================================
//  LÁDA (a tetejét megfogod és felemeled) + PIRULA
// ============================================================
const CH = { x: 14.4, z: 4.05, W: 1.0, D: 0.6, H: 0.5, LH: 0.07, TOP: 0.2 };   // LH: a zár magassága, TOP: a tető teljes magassága
const chest = { open: false, ang: 0, hasPill: true, hold: null, g: null, pivot: null, lidBox: null, pill: null, handleL: new THREE.Vector3(0, CH.LH / 2, CH.D + 0.05) };
// a láda alja: világos, kőszerű burkolat vízszintes hornyokkal és szegecs pöttyökkel
function chestStoneTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 256, 0);
  gr.addColorStop(0, '#bdb6a6'); gr.addColorStop(0.5, '#ddd7c8'); gr.addColorStop(1, '#bdb6a6');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,250' : '90,85,75'},${Math.random() * 0.12})`; g.fillRect(Math.random() * 256, Math.random() * 128, 2 + Math.random() * 10, 1); }
  for (let y = 10; y < 128; y += 14) {
    g.fillStyle = 'rgba(80,75,65,0.55)'; g.fillRect(0, y, 256, 2);
    g.fillStyle = 'rgba(255,255,248,0.5)'; g.fillRect(0, y + 2, 256, 1);
  }
  g.fillStyle = 'rgba(70,65,58,0.7)';
  for (const y of [24, 66, 108]) for (let x = 8; x < 256; x += 22) { g.beginPath(); g.arc(x + (y % 2) * 11, y + 5, 1.6, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// a perem: barna deszkák, arany szegéllyel
function chestRimTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 32; const g = c.getContext('2d');
  g.fillStyle = '#8a5a2c'; g.fillRect(0, 0, 256, 32);
  for (let x = 0; x < 256; x += 32) {
    const v = 120 + Math.floor(Math.random() * 30);
    g.fillStyle = `rgb(${v},${Math.floor(v * 0.66)},${Math.floor(v * 0.36)})`; g.fillRect(x + 1, 5, 30, 22);
    g.fillStyle = 'rgba(50,30,12,0.9)'; g.fillRect(x, 5, 2, 22);
    for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(60,35,15,0.35)'; g.fillRect(x + 3, 8 + Math.random() * 16, 26, 1); }
  }
  g.fillStyle = '#e2b03a'; g.fillRect(0, 0, 256, 5); g.fillRect(0, 27, 256, 5);
  g.fillStyle = '#9c7418'; g.fillRect(0, 4, 256, 1); g.fillRect(0, 27, 256, 1);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
// a tető: krémfehér, párnázott, függőleges bordákkal
function chestLidTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#e9e3d2'; g.fillRect(0, 0, 256, 128);
  for (let x = 0; x < 256; x += 8) {
    const gr = g.createLinearGradient(x, 0, x + 8, 0);
    gr.addColorStop(0, 'rgba(150,140,120,0.35)'); gr.addColorStop(0.5, 'rgba(255,255,250,0.25)'); gr.addColorStop(1, 'rgba(150,140,120,0.35)');
    g.fillStyle = gr; g.fillRect(x, 0, 8, 128);
  }
  g.fillStyle = 'rgba(90,85,75,0.45)';
  for (let x = 4; x < 256; x += 16) for (let y = 10; y < 128; y += 40) { g.beginPath(); g.arc(x, y, 1.3, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// elvékonyodó, ívelt szarv (narancs)
function hornGeometry(len, r0, bend) {
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, len * 0.6), new THREE.Vector3(0, -bend, len));
  const tg = new THREE.TubeGeometry(curve, 12, r0, 8, false);
  const p = tg.attributes.position, seg = 12, rad = 8;
  const cp = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    curve.getPoint(i / seg, cp); const s = 1 - 0.92 * (i / seg);
    for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; p.setXYZ(k, cp.x + (p.getX(k) - cp.x) * s, cp.y + (p.getY(k) - cp.y) * s, cp.z + (p.getZ(k) - cp.z) * s); }
  }
  tg.computeVertexNormals();
  return tg;
}
function makePill() {
  const g = new THREE.Group();
  const purple = new THREE.MeshLambertMaterial({ color: 0x6b3f8f }), blue = new THREE.MeshLambertMaterial({ color: 0x4f86e8, emissive: 0x1a3a80, emissiveIntensity: 0.4 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.022, 24), purple); g.add(disc);
  for (let i = 0; i < 8; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.024, 0.05), blue);
    const a = i / 8 * Math.PI * 2 + 0.2; s.position.set(Math.sin(a) * 0.026, 0.0015, Math.cos(a) * 0.026); s.rotation.y = a; g.add(s);
  }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.017, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), blue); dome.position.y = 0.011; g.add(dome);
  g.traverse(o => o.layers.enable(MIRROR_LAYER));
  return g;
}
function buildChest(c) {
  const g = new THREE.Group(); scene.add(g); c.g = g; c.localBoxes = [];
  const stoneTex = chestStoneTexture();
  const stoneW = new THREE.MeshLambertMaterial({ map: stoneTex });
  const stoneS = new THREE.MeshLambertMaterial({ map: stoneTex.clone() }); stoneS.map.repeat.set(0.6, 1); stoneS.map.wrapS = THREE.RepeatWrapping; stoneS.map.needsUpdate = true;
  const rimTex = chestRimTexture();
  const rimL = new THREE.MeshLambertMaterial({ map: rimTex }); rimL.map.repeat.set(3, 1);
  const rimS = new THREE.MeshLambertMaterial({ map: rimTex.clone() }); rimS.map.repeat.set(1.8, 1); rimS.map.needsUpdate = true;
  const inner = new THREE.MeshLambertMaterial({ color: 0x3e2812 });
  const gold = new THREE.MeshPhongMaterial({ color: 0xd9a531, shininess: 80, specular: 0x886622 });
  const metal = new THREE.MeshPhongMaterial({ color: 0x4c4f57, shininess: 40, specular: 0x333333 });
  const metalL = new THREE.MeshPhongMaterial({ color: 0x80838c, shininess: 40, specular: 0x444444 });
  const cream = new THREE.MeshLambertMaterial({ color: 0xe6e0cf });
  const orange = new THREE.MeshPhongMaterial({ color: 0xff5a10, shininess: 50, specular: 0x552200, emissive: 0x401000 });
  const stone = new THREE.MeshPhongMaterial({ color: 0x6d7180, shininess: 20 });
  const t = 0.05;
  const part = (w, h, d, x, y, z, mat, col = true, parent = g) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m);
    if (col) { g.updateMatrixWorld(true); c.localBoxes.push(new THREE.Box3().setFromObject(m)); }
    return m;
  };
  // falak (kő), belül sötét fa
  const wallH = CH.H - 0.05;
  part(CH.W, wallH, t, 0, wallH / 2, CH.D / 2 - t / 2, stoneW);
  part(CH.W, wallH, t, 0, wallH / 2, -CH.D / 2 + t / 2, stoneW);
  part(t, wallH, CH.D - 2 * t, -CH.W / 2 + t / 2, wallH / 2, 0, stoneS);
  part(t, wallH, CH.D - 2 * t, CH.W / 2 - t / 2, wallH / 2, 0, stoneS);
  part(CH.W - 2 * t, 0.12, CH.D - 2 * t, 0, 0.06, 0, inner);
  for (const s of [-1, 1]) part(CH.W - 2 * t - 0.01, wallH - 0.12, 0.005, 0, 0.12 + (wallH - 0.12) / 2, s * (CH.D / 2 - t - 0.003), inner, false);
  // fa perem arany szegéllyel a falak tetején
  const rw = 0.085, rh = 0.05;
  part(CH.W + 0.02, rh, rw, 0, wallH + rh / 2, CH.D / 2 - rw / 2 + 0.01, rimL);
  part(CH.W + 0.02, rh, rw, 0, wallH + rh / 2, -CH.D / 2 + rw / 2 - 0.01, rimL);
  part(rw, rh, CH.D + 0.02 - 2 * rw, -CH.W / 2 + rw / 2 - 0.01, wallH + rh / 2, 0, rimS);
  part(rw, rh, CH.D + 0.02 - 2 * rw, CH.W / 2 - rw / 2 + 0.01, wallH + rh / 2, 0, rimS);
  // arany piramis szegecsek a sarkokon + kifelé álló arany tüskék
  const pyrGeo = new THREE.ConeGeometry(0.035, 0.03, 4);
  const spikeGeo = new THREE.ConeGeometry(0.022, 0.1, 8);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    for (const [nx, nz] of [[sx, 0], [0, sz]]) {
      const p = new THREE.Mesh(pyrGeo, gold);
      p.position.set(sx * (CH.W / 2 + 0.012) - nx * 0.0 + (nz ? sx * -0.06 : 0), wallH + rh / 2, sz * (CH.D / 2 + 0.012) + (nx ? sz * -0.06 : 0));
      p.lookAt(p.position.x + nx, p.position.y, p.position.z + nz); p.rotateX(Math.PI / 2); p.rotateY(Math.PI / 4);
      g.add(p);
    }
    const sp = new THREE.Mesh(spikeGeo, gold);
    sp.position.set(sx * (CH.W / 2 + 0.04), wallH + 0.01, sz * (CH.D / 2 + 0.04));
    sp.lookAt(sp.position.x + sx, sp.position.y + 0.25, sp.position.z + sz); sp.rotateX(Math.PI / 2);
    g.add(sp);
  }
  // narancs szarvak szürke kúp tartón a két hosszú oldalon
  const mountGeo = new THREE.CylinderGeometry(0.028, 0.05, 0.07, 10);
  const hornG = hornGeometry(0.17, 0.026, 0.09), hornG2 = hornGeometry(0.12, 0.022, 0.06);
  for (const sz of [-1, 1]) for (const [x, y, hg] of [[-0.18, 0.3, hornG2], [0.12, 0.14, hornG]]) {
    const holder = new THREE.Group(); holder.position.set(x * sz, y, sz * (CH.D / 2)); holder.rotation.y = sz > 0 ? 0 : Math.PI; g.add(holder);
    const mnt = new THREE.Mesh(mountGeo, metalL); mnt.rotation.x = Math.PI / 2; mnt.position.z = 0.035; holder.add(mnt);
    const hn = new THREE.Mesh(hg, orange); hn.position.z = 0.06; holder.add(hn);
  }
  // tető (a hátsó élén forog): sötét fém sáv + párnázott fehér kupola + arany sarkok
  const pivot = new THREE.Group(); pivot.position.set(0, CH.H, -CH.D / 2); g.add(pivot); c.pivot = pivot;
  const LW = CH.W + 0.05, LD = CH.D + 0.05, bandH = 0.07;
  part(LW, bandH, LD, 0, bandH / 2, CH.D / 2, metal, false, pivot);
  part(LW + 0.004, 0.012, LD + 0.004, 0, bandH * 0.55, CH.D / 2, metalL, false, pivot);
  part(LW - 0.02, 0.025, LD - 0.02, 0, bandH + 0.012, CH.D / 2, cream, false, pivot);
  {
    // párnázott, lekerekített tető
    const geo = new THREE.BoxGeometry(LW - 0.03, 0.1, LD - 0.03, 24, 2, 16);
    const p = geo.attributes.position, hw = (LW - 0.03) / 2, hd = (LD - 0.03) / 2;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) <= 0) continue;
      const fx = Math.abs(p.getX(i)) / hw, fz = Math.abs(p.getZ(i)) / hd;
      const k = (1 - Math.pow(fx, 6)) * (1 - Math.pow(fz, 4));
      p.setY(i, -0.02 + 0.07 * k);
      p.setX(i, p.getX(i) * (0.94 + 0.06 * k)); p.setZ(i, p.getZ(i) * (0.94 + 0.06 * k));
    }
    geo.computeVertexNormals();
    const lidTop = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: chestLidTexture() }));
    lidTop.position.set(0, bandH + 0.05, CH.D / 2); pivot.add(lidTop);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const p = new THREE.Mesh(pyrGeo, gold); p.scale.set(1.2, 1.4, 1.2);
    p.position.set(sx * (LW / 2 + 0.004), bandH / 2, CH.D / 2 + sz * (LD / 2 + 0.004));
    p.lookAt(p.position.x + sx, p.position.y, p.position.z + sz); p.rotateX(Math.PI / 2); p.rotateY(Math.PI / 4);
    pivot.add(p);
  }
  // elöl arany zár (ezt fogod meg)
  part(0.15, 0.05, 0.03, 0, bandH / 2, CH.D + 0.035, gold, false, pivot);
  part(0.06, 0.07, 0.034, 0, bandH / 2 - 0.02, CH.D + 0.036, gold, false, pivot);
  // keret a tető tetején + madár szobor (zöld szemek)
  const topY = bandH + 0.12;
  {
    const fw = 0.3, fd = 0.2, ft = 0.025;
    part(fw, 0.03, ft, 0, topY, CH.D / 2 + fd / 2 - ft / 2, metalL, false, pivot);
    part(fw, 0.03, ft, 0, topY, CH.D / 2 - fd / 2 + ft / 2, metalL, false, pivot);
    part(ft, 0.03, fd, -fw / 2 + ft / 2, topY, CH.D / 2, metalL, false, pivot);
    part(ft, 0.03, fd, fw / 2 - ft / 2, topY, CH.D / 2, metalL, false, pivot);
    part(fw - 0.04, 0.02, fd - 0.04, 0, topY - 0.005, CH.D / 2, metal, false, pivot);
    part(0.12, 0.015, 0.05, 0, topY + 0.01, CH.D / 2, gold, false, pivot);
  }
  const bird = new THREE.Group(); bird.position.set(0, topY + 0.015, CH.D / 2); pivot.add(bird);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.06, 8), metal); post.position.y = 0.03; bird.add(post);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), stone); body.scale.set(0.8, 0.75, 1.35); body.position.set(0, 0.1, 0); body.rotation.x = -0.25; bird.add(body);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 6), stone); tail.rotation.x = -2.2; tail.position.set(0, 0.13, -0.1); tail.scale.set(1, 1, 0.35); bird.add(tail);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), stone); head.position.set(0, 0.16, 0.06); bird.add(head);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.05, 5), stone); ear.position.set(s * 0.022, 0.2, 0.055); ear.rotation.z = -s * 0.35; bird.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshBasicMaterial({ color: 0x46e04a })); eye.position.set(s * 0.021, 0.168, 0.094); bird.add(eye);
    const eye2 = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), new THREE.MeshBasicMaterial({ color: 0x46e04a })); eye2.position.set(s * 0.012, 0.15, 0.098); bird.add(eye2);
  }
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.035, 6), stone); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.155, 0.11); bird.add(beak);
  c.lidLocal = box3(-CH.W / 2 - 0.03, CH.H, -CH.D / 2 - 0.03, CH.W / 2 + 0.03, CH.H + CH.TOP, CH.D / 2 + 0.03);
  // pirula a láda alján
  c.pill = makePill(); c.pill.position.set(0, 0.135, 0); g.add(c.pill);
  return c;
}
// a láda helyére tétele (ütközőkkel együtt)
function placeChest(c, x, z, list) {
  if (c.coll) { for (const b of c.boxes || []) { const k = c.coll.indexOf(b); if (k >= 0) c.coll.splice(k, 1); } const k = c.coll.indexOf(c.lidBox); if (k >= 0) c.coll.splice(k, 1); }
  c.g.position.set(x, 0, z); c.g.updateMatrixWorld(true); c.x = x; c.z = z; c.coll = list;
  const off = new THREE.Vector3(x, 0, z);
  c.boxes = c.localBoxes.map(b => b.clone().translate(off)); c.lidBox = c.lidLocal.clone().translate(off);
  for (const b of c.boxes) list.push(b);
  list.push(c.lidBox);
}
function buildSandboxChest() {
  buildChest(chest); placeChest(chest, CH.x, CH.z, lobbyColliders);
  // reset gomb egy kis oszlopon a láda előtt
  addBox(0.32, 0.8, 0.32, CH.x + 1.0, 0.4, CH.z + 0.55, M.metal);
  makeButton(V(CH.x + 1.0, 0.8, CH.z + 0.55), V(0, 1, 0), null, () => emit({ e: 'chestReset' }), 0x33cc55);
  addSign('RESET', 'LÁDA', 0.3, 0.1, V(CH.x + 1.0, 0.62, CH.z + 0.71), V(0, 0, 1), '#5dff8a');
}
const heldPill = makePill(); heldPill.visible = false; scene.add(heldPill);
const _hl = new THREE.Vector3();
const chests = [chest];
function updateChest(dt) {
  for (let ci = 0; ci < chests.length; ci++) {
    const c = chests[ci], g = c.g; if (!g || !g.visible) continue;
    for (const h of hands) {
      if (!h.active) continue;
      const want = h.trig || h.gripBtn, down = h.trigDown || h.gripDown;
      if (c.hold === h) {
        if (!want) { c.hold = null; h.busy = false; emit({ e: 'lid', ci, o: c.ang > 0.6 ? 1 : 0 }); }
        else {
          _hl.copy(h.target); g.worldToLocal(_hl);
          const a = Math.atan2(_hl.y - CH.H, _hl.z + CH.D / 2) - Math.atan2(CH.LH / 2, CH.D);
          c.ang = Math.min(1.95, Math.max(0, a));
        }
        h.used = true; continue;
      }
      if (!down || h.busy || h.grab || me.pillHand === h) continue;
      _hl.copy(c.handleL); c.pivot.localToWorld(_hl);
      if (!c.hold && h.vis.distanceTo(_hl) < 0.2) { c.hold = h; h.busy = true; h.touching = false; h.used = true; haptic(h, 0.6, 40); continue; }
      if (c.hasPill && c.ang > 0.7 && !me.pillHand) {
        c.pill.getWorldPosition(_hl);
        if (h.vis.distanceTo(_hl) < 0.2) { me.pillHand = h; me.pillFrom = ci; h.used = true; haptic(h, 0.8, 60); beep(880, 0.1, 0.05, 'sine'); emit({ e: 'pill', ci }); }
      }
    }
    if (!c.hold) c.ang += ((c.open ? 1.75 : 0) - c.ang) * (1 - Math.exp(-7 * dt));
    c.pivot.rotation.x = -c.ang;
    const k = c.coll.indexOf(c.lidBox);
    if (c.ang < 0.25) { if (k < 0) c.coll.push(c.lidBox); } else if (k >= 0) c.coll.splice(k, 1);
    c.pill.visible = c.hasPill;
  }
}
function dropChestHolds(h) { for (const c of chests) if (c.hold && (!h || c.hold === h)) { c.hold.busy = false; c.hold = null; } }
// pálya ládák (PVP: mindenki mellé egy, benne a pirula)
const MAP_CHESTS = 12;
function newChest() { return { open: false, ang: 0, hasPill: true, hold: null, g: null, pivot: null, lidBox: null, pill: null, handleL: new THREE.Vector3(0, CH.LH / 2, CH.D + 0.05) }; }
function buildMapChests() {
  for (let i = 0; i < MAP_CHESTS; i++) { const c = buildChest(newChest()); placeChest(c, MAP_ORIGIN.x - 50 - i * 3, MAP_ORIGIN.z, []); c.g.visible = false; chests.push(c); }
}
function hideMapChests() { for (let i = 1; i < chests.length; i++) { const c = chests[i]; dropChestHolds(); c.g.visible = false; placeChest(c, MAP_ORIGIN.x - 50 - i * 3, MAP_ORIGIN.z, []); } }
// a láda a játékos spawnja mellé, a szabad oldalra
function chestSpotNear(p, seed) {
  const S = 0.6;
  for (let k = 0; k < 8; k++) {
    const a = (seed + k) * Math.PI / 4, x = p.x + Math.cos(a) * 1.1, z = p.z + Math.sin(a) * 1.1;
    const b = new THREE.Box3(new THREE.Vector3(x - 0.45, p.y + 0.05, z - 0.4), new THREE.Vector3(x + 0.45, p.y + 1.0, z + 0.4));
    if (!mapColliders.some(c => c.intersectsBox(b))) return new THREE.Vector3(x, p.y, z);
  }
  return new THREE.Vector3(p.x + 1, p.y, p.z);
}
function placeMapChests(spots) {
  hideMapChests();
  spots.forEach((sp, i) => { const c = chests[i + 1]; if (!c) return; placeChest(c, sp[0], sp[2], mapColliders); c.g.position.y = sp[1]; c.boxes.forEach(b => b.translate(new THREE.Vector3(0, sp[1], 0))); c.lidBox.translate(new THREE.Vector3(0, sp[1], 0)); c.g.visible = true; c.open = false; c.ang = 0; c.hasPill = true; });
}// pirula a kézben, B (vagy Y) gombbal megeszed
function updatePill() {
  const h = me.pillHand;
  heldPill.visible = !!h && !me.dead;
  if (!h || me.dead) return;
  heldPill.position.copy(h.vis); heldPill.position.y += 0.03;
  heldPill.quaternion.copy(h.gq);
  if (hands.some(x => x.bDown)) {
    me.pillHand = null; heldPill.visible = false;
    const f = 1 + Math.floor(Math.random() * 3);
    beep(140, 0.5, 0.09, 'sawtooth'); beep(70, 0.7, 0.08, 'square');
    for (const x of hands) haptic(x, 1, 300);
    setForm(f);
    me.flash = 0.6;
  }
}

// ============================================================
//  FORMA VÁLTÁS (majom <-> szörny)
// ============================================================
function rebuildMyAvatars() {
  const key = FORMS[me.form];
  if (!avatarReady(key)) return false;
  if (myMirrorAvatar) { scene.remove(myMirrorAvatar.root); myMirrorAvatar.dispose(); }
  if (myFPAvatar) { scene.remove(myFPAvatar.root); myFPAvatar.dispose(); }
  myMirrorAvatar = createAvatar(COLORS[myColor].hex, { layer: MIRROR_LAYER, model: key });
  myFPAvatar = createAvatar(COLORS[myColor].hex, { layer: 0, firstPerson: true, model: key });
  scene.add(myMirrorAvatar.root, myFPAvatar.root);
  myMirrorAvatar.setMissing(me.missing); myFPAvatar.setMissing(me.missing);
  fingerProbeData = myFPAvatar.fingerProbes;
  for (const h of hands) setFingerProbes(h);
  bodyOff.set(0, -myFPAvatar.drop, 0);
  return true;
}
function setForm(k) {
  const prev = me.form;
  if (k !== prev) { me.missing = 0; me.bleedT = 0; me.dmg = 0; me.downT = 0; }   // új test: minden testrész a helyén
  me.form = k;
  if (!rebuildMyAvatars()) { me.form = prev; rebuildMyAvatars(); }
  for (const h of hands) if (h.grab) releaseGrab(h, false);
  screenDirty = true;
}

// ============================================================
//  NPC-k a SAND BOX-ban (állnak egy helyben, megfoghatók, megölhetők)
// ============================================================
const NPC_SPOTS = [[11.0, 12.8], [13.0, 12.8], [15.4, 12.8], [17.6, 12.8]];
const NPC_COLORS = [5, 2, 4, 6];
const npcs = NPC_SPOTS.map(([x, z], i) => ({
  i, id: 'n' + i, home: new THREE.Vector3(x, 0, z), head: new THREE.Vector3(), vel: new THREE.Vector3(),
  flying: false, alive: true, cs: 0, ss: 0, avatar: null, tag: null, heldOff: null, holdKey: null, thrower: null, throwT: 0,
  missing: 0, bleedT: 0,
}));
const npcQuat = new THREE.Quaternion();
const npcById = id => npcs.find(n => n.id === id);
function spawnNPC(n) {
  n.alive = true; n.cs = 0; n.ss = 0; n.dmg = 0; n.flying = false; n.heldOff = null; n.holdKey = null; n.vel.set(0, 0, 0);
  n.missing = 0; n.bleedT = 0;
  const drop = n.avatar ? n.avatar.drop : 0.7;
  n.head.set(n.home.x, drop + 0.01, n.home.z);
  if (n.avatar) { n.avatar.clearMarks(); n.avatar.setMissing(0); n.avatar.root.visible = true; }
  if (n.tag) n.tag.visible = true;
}
function initNPCs() {
  for (const n of npcs) {
    n.avatar = createAvatar(COLORS[NPC_COLORS[n.i]].hex, { layer: 0 });
    scene.add(n.avatar.root);
    n.tag = makeNameTag('NPC ' + (n.i + 1)); scene.add(n.tag);
    const wasAlive = n.alive; spawnNPC(n);
    if (!wasAlive) { n.alive = false; n.avatar.root.visible = false; n.tag.visible = false; }
  }
}
const _nl = new THREE.Vector3(), _nr = new THREE.Vector3(), _nc = new THREE.Vector3(), _nb = new THREE.Vector3();
function updateNPCs(dt) {
  for (const n of npcs) {
    if (!n.avatar) continue;
    n.avatar.root.visible = n.alive; n.tag.visible = n.alive;
    if (!n.alive) continue;
    if (n.throwT > 0) n.throwT -= dt;
    // elvérzés (letépett kar után)
    if (n.bleedT > 0) { n.bleedT -= dt; if (n.bleedT <= 0) { killNPC(n, 'bleed', null); continue; } }
    // ki fogja? (mindig az a kéz viszi, amelyik először fogta meg -> a második kéz nem rántja el)
    const hold = holderOf(n.id, n.throwT <= 0);
    const hp = hold ? hold.p : null;
    const drop = n.avatar.drop;
    if (hp) {
      if (!n.heldOff || n.holdKey !== hold.key) { n.heldOff = n.head.clone().sub(hp); n.holdKey = hold.key; }
      heldNPCMove(n, _nt.copy(hp).add(n.heldOff), hold, dt);
    } else {
      n.heldOff = null; n.holdKey = null; n.lastTgt = null;
      n.vel.y -= GRAVITY * dt;
      // kis lépésekben (gyors repülésnél se menjen át a falon)
      const steps = Math.min(10, Math.max(1, Math.ceil(n.vel.length() * dt / 0.07)));
      const info = { ground: false, impact: 0, wallImpact: 0 };
      for (let s = 0; s < steps; s++) {
        n.head.addScaledVector(n.vel, dt / steps);
        _nc.copy(n.head); _nc.y -= drop - 0.25; _nb.copy(_nc);
        let ci = collideSphere(_nc, 0.25, n.vel, 0.15);
        info.impact = Math.max(info.impact, ci.impact); info.wallImpact = Math.max(info.wallImpact, ci.wallImpact); info.ground = info.ground || ci.ground;
        n.head.add(_nb.subVectors(_nc, _nb));
        _nc.copy(n.head); _nc.y += 0.05; _nb.copy(_nc);
        ci = collideSphere(_nc, 0.17, n.vel, 0.15);
        info.impact = Math.max(info.impact, ci.impact); info.wallImpact = Math.max(info.wallImpact, ci.wallImpact); info.ground = info.ground || ci.ground;
        n.head.add(_nb.subVectors(_nc, _nb));
      }
      if (n.flying && info.impact > 0 && n.thrower === myIdOr()) {
        if (info.wallImpact > SLAM_SPEED || info.impact > SLAM_SPEED + 3) { emit({ e: 'npcDie', i: n.i, c: 'slam', v: A3(n.vel) }); continue; }
      }
      if (info.ground) { const f = Math.exp(-6 * dt); n.vel.x *= f; n.vel.z *= f; if (n.vel.lengthSq() < 0.05) n.flying = false; }
      if (n.head.y < -10) spawnNPC(n);
    }
    // leütve fekszik, vagy repül (eldobták / meglökték): rongybaba
    const down = n.downUntil > gameT;
    if (!hp && (down || n.flying || (n.flop && n.flop.tilt > 0.02))) {
      flopAvatar(n.avatar, flopState(n), n.head, npcQuat, down, dt);
      bleedFx(n.avatar, dt);
      n.tag.position.copy(n.head); n.tag.position.y += NAME_TAG_UP;
      continue;
    }
    n.flop = null;
    // póz: lógó / földön támaszkodó kezek
    if (hp) { _nl.set(n.head.x - 0.3, n.head.y - 0.6, n.head.z); _nr.set(n.head.x + 0.3, n.head.y - 0.6, n.head.z); }
    else { _nl.set(n.head.x - 0.32, n.head.y - drop + 0.1, n.head.z - 0.3); _nr.set(n.head.x + 0.32, n.head.y - drop + 0.1, n.head.z - 0.3); }
    n.avatar.update(n.head, npcQuat, { p: _nl, q: null, f: [0.3, 0.5, 0.5] }, { p: _nr, q: null, f: [0.3, 0.5, 0.5] }, dt);
    bleedFx(n.avatar, dt);
    n.tag.position.copy(n.head); n.tag.position.y += NAME_TAG_UP;
  }
}
function killNPC(n, cause, v, silent) {
  if (!n.alive) return;
  n.alive = false;
  if (cause === 'slam') playSound('hit', n.head, 1.4);
  for (const h of hands) if (h.grab && h.grab.id === n.id) { h.grab = null; h.busy = false; }
  if (n.avatar && !silent) {
    const pieces = n.avatar.explode(cause === 'decap' || cause === 'bleed');
    _nc.copy(n.head); _nc.y -= 0.35;
    spawnGore(pieces, _nc, cause, v || n.vel);
  }
  if (n.avatar) { n.avatar.root.visible = false; n.avatar.clearMarks(); }
  if (n.tag) n.tag.visible = false;
}

// ============================================================
//  ÜTKÖZÉS (darabok, NPC-k): gömb kitolása a falakból
// ============================================================
const _ci = { ground: false, impact: 0, wallImpact: 0 };
const _cp = new THREE.Vector3(), _cn = new THREE.Vector3();
// kézben vitt NPC: kis lépésekben a cél felé, minden lépésben ütközik a falakkal
const _nt = new THREE.Vector3(), _nm = new THREE.Vector3(), _nv = new THREE.Vector3();
function heldNPCMove(n, target, hold, dt) {
  const drop = n.avatar.drop;
  _nm.subVectors(target, n.head);
  // a sebesség = a fogó kéz mozgása (nem az, hogy mennyire nyomódik a falba)
  if (!n.lastTgt || n.lastKey !== hold.key) { n.lastTgt = target.clone(); n.lastKey = hold.key; }
  _nv.subVectors(target, n.lastTgt).divideScalar(Math.max(dt, 1e-3));
  n.lastTgt.copy(target);
  const steps = Math.min(12, Math.max(1, Math.ceil(_nm.length() / 0.06)));
  _nm.divideScalar(steps);
  let wall = 0;
  for (let s = 0; s < steps; s++) {
    n.head.add(_nm);
    _nc.copy(n.head); _nc.y -= drop - 0.25; _nb.copy(_nc);
    let ci = collideSphere(_nc, 0.22, _nv, 0); wall = Math.max(wall, ci.wallImpact);
    n.head.add(_nb.subVectors(_nc, _nb));
    _nc.copy(n.head); _nc.y += 0.05; _nb.copy(_nc);
    ci = collideSphere(_nc, 0.15, _nv, 0); wall = Math.max(wall, ci.wallImpact);
    n.head.add(_nb.subVectors(_nc, _nb));
  }
  n.vel.set(0, 0, 0); n.flying = false;
  // csak az ölheti meg, aki fogja (a többieknél ugyanígy látszik, de ők nem küldenek eseményt)
  if (wall > SLAM_SPEED && hold.key.startsWith('me-')) emit({ e: 'npcDie', i: n.i, c: 'slam', v: A3(_nv) });
}
function collideSphere(center, r, v, bounce = 0) {
  _ci.ground = false; _ci.impact = 0; _ci.wallImpact = 0;
  for (const b of colliders) {
    if (center.x < b.min.x - r || center.x > b.max.x + r || center.y < b.min.y - r || center.y > b.max.y + r || center.z < b.min.z - r || center.z > b.max.z + r) continue;
    _cp.set(Math.max(b.min.x, Math.min(center.x, b.max.x)), Math.max(b.min.y, Math.min(center.y, b.max.y)), Math.max(b.min.z, Math.min(center.z, b.max.z)));
    _cn.subVectors(center, _cp);
    let d = _cn.length();
    if (d >= r) continue;
    if (d < 1e-6) {
      let best = Infinity;
      for (const a of AX) {
        const lo = center[a] - b.min[a], hi = b.max[a] - center[a];
        if (lo < best) { best = lo; _cn.set(0, 0, 0); _cn[a] = -1; d = -lo; }
        if (hi < best) { best = hi; _cn.set(0, 0, 0); _cn[a] = 1; d = -hi; }
      }
    } else _cn.divideScalar(d);
    center.addScaledVector(_cn, r - d);
    const vn = v.dot(_cn);
    if (vn < 0) {
      _ci.impact = Math.max(_ci.impact, -vn);
      if (Math.abs(_cn.y) < 0.7) _ci.wallImpact = Math.max(_ci.wallImpact, -vn);
      v.addScaledVector(_cn, -vn * (1 + bounce));
    }
    if (_cn.y > 0.6) _ci.ground = true;
  }
  return _ci;
}

// ============================================================
//  VÉR + SZÉTSZAKADT DARABOK
// ============================================================
const BLOOD_MAX = 1600;
// vér cseppek: fényes, sötétvörös, a repülés irányában megnyúlnak
const bloodMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.011, 6, 4),
  new THREE.MeshPhongMaterial({ color: 0x7a0008, specular: 0x663333, shininess: 90, emissive: 0x1a0000 }), BLOOD_MAX);
bloodMesh.frustumCulled = false; bloodMesh.count = 0; scene.add(bloodMesh);
const blood = [];
function spawnBlood(p, v, size = 1) {
  if (blood.length >= BLOOD_MAX) blood.shift();
  blood.push({ p: p.clone(), v: v.clone(), life: 3, s: (0.6 + Math.random() * 1.1) * size });
}
const _bd = new THREE.Vector3(), _bv = new THREE.Vector3();
function bloodBurst(c, n, sp) {
  for (let i = 0; i < n; i++) {
    _bd.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize();
    _bv.copy(_bd).multiplyScalar(sp * (0.3 + Math.random() * 0.8)); _bv.y += Math.random() * 1.5;
    spawnBlood(_bd.multiplyScalar(0.05).add(c), _bv, 0.8 + Math.random() * 0.8);
  }
}
// vérsugár egy irányba (seb, csonk): n csepp, kis szórással
const _jd = new THREE.Vector3();
function bloodJet(p, dir, n, speed, spread = 0.25, baseV = null) {
  for (let i = 0; i < n; i++) {
    _jd.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(spread * 2).add(dir).normalize();
    _bv.copy(_jd).multiplyScalar(speed * (0.6 + Math.random() * 0.6));
    if (baseV) _bv.addScaledVector(baseV, 0.5);
    spawnBlood(p, _bv, 0.7 + Math.random() * 0.6);
  }
}
// pulzáló vérzés (szívverés)
const pulse = t => { const s = Math.max(0, Math.sin(t * 7.5)); return 0.25 + 0.75 * s * s; };
// élő célpont vérzése: csonkokból sugár, karmolás nyomokból csöpögés
const _sp = new THREE.Vector3(), _sd = new THREE.Vector3();
function bleedFx(av, dt) {
  const ms = av.missing;
  if (ms) for (const part of ['head', 'armL', 'armR']) {
    if (!(ms & PART_BIT[part])) continue;
    if (Math.random() < dt * 70 * pulse(gameT)) { av.stumpInfo(part, _sp, _sd); bloodJet(_sp, _sd, 1, 1.2 + 1.8 * pulse(gameT), 0.3); }
  }
  const mc = av.markCount;
  if (mc && Math.random() < dt * Math.min(12, mc) * 0.7 && av.randomMark(_sp)) {
    _bv.set((Math.random() - 0.5) * 0.15, -0.1, (Math.random() - 0.5) * 0.15);
    spawnBlood(_sp, _bv, 0.6);
  }
}
// vérfolt textúrák (több fajta + a falon lefolyó)
function splatCanvas(seed, drip) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  let s = seed; const R = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const blob = (x, y, r, a) => { g.fillStyle = `rgba(${95 + R() * 30 | 0},0,${4 + R() * 6 | 0},${a})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  if (drip) {
    blob(64, 34, 22, 0.95); for (let i = 0; i < 8; i++) blob(64 + (R() - 0.5) * 34, 30 + (R() - 0.5) * 26, 6 + R() * 9, 0.95);
    // lefolyó csíkok
    for (let i = 0; i < 4; i++) {
      const x = 46 + R() * 36, len = 30 + R() * 60, w = 2.5 + R() * 3.5;
      g.fillStyle = 'rgba(100,0,6,0.92)'; g.fillRect(x - w / 2, 34, w, len); blob(x, 34 + len, w * 0.9, 0.95);
    }
  } else {
    blob(64, 64, 26 + R() * 10, 0.95);
    for (let i = 0; i < 6; i++) blob(64 + (R() - 0.5) * 40, 64 + (R() - 0.5) * 40, 10 + R() * 12, 0.9);
    for (let i = 0; i < 18; i++) { const a = R() * 6.28, d = 34 + R() * 26; blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 2 + R() * 6, 0.9); }
    g.globalCompositeOperation = 'source-atop';
    const gr = g.createRadialGradient(56, 56, 4, 64, 64, 50); gr.addColorStop(0, 'rgba(40,0,0,0.55)'); gr.addColorStop(1, 'rgba(40,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const splatMats = [11, 23, 37].map(s => new THREE.MeshPhongMaterial({ map: splatCanvas(s, false), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, shininess: 60, specular: 0x331111 }));
const dripMat = new THREE.MeshPhongMaterial({ map: splatCanvas(51, true), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, shininess: 60, specular: 0x331111 });
const splatGeo = new THREE.PlaneGeometry(1, 1);
const splats = [];
function splat(p, n, s) {
  let m;
  if (splats.length >= 420) m = splats.shift(); else { m = new THREE.Mesh(splatGeo); scene.add(m); }
  const wall = Math.abs(n.y) < 0.5;
  m.material = wall && Math.random() < 0.6 ? dripMat : splatMats[Math.floor(Math.random() * 3)];
  m.position.copy(p).addScaledVector(n, 0.003 + Math.random() * 0.005);
  m.lookAt(_tmpV.copy(m.position).add(n));
  const k = 0.05 + s * 0.12;
  if (m.material === dripMat) { m.position.y -= k * 0.35; m.scale.set(k, k * 1.6, 1); }   // a falon lefelé folyik
  else { m.rotateZ(Math.random() * 6.28); m.scale.set(k, k, 1); }
  splats.push(m);
}
// tócsák: a vérző darabok alatt lassan nőnek
const pools = [];
function makePool(p) {
  let m;
  if (pools.length >= 40) { m = pools.shift(); } else { m = new THREE.Mesh(splatGeo, splatMats[0]); scene.add(m); }
  m.position.copy(p); m.rotation.set(-Math.PI / 2, 0, Math.random() * 6.28); m.scale.set(0.05, 0.05, 1);
  m.userData.max = 0.3 + Math.random() * 0.25;
  pools.push(m); return m;
}
const _bm = new THREE.Matrix4(), _bq = new THREE.Quaternion(), _bs = new THREE.Vector3(), _bf = new THREE.Vector3(), _bo = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0);
function updateBlood(dt) {
  let k = 0;
  for (let i = 0; i < blood.length; i++) {
    const b = blood[i];
    b.life -= dt;
    _bf.copy(b.p);
    b.v.y -= GRAVITY * dt;
    b.p.addScaledVector(b.v, dt);
    if (b.life <= 0) continue;
    if (sweepHand(_bf, b.p, _bo, 0.008)) { splat(_bo, sweepNormal, b.s); b.life = 0; continue; }
    const sp = b.v.length();
    if (sp > 0.3) _bq.setFromUnitVectors(_UP, _bd.copy(b.v).divideScalar(sp)); else _bq.identity();
    _bs.set(b.s, b.s * Math.min(4, 1 + sp * 0.35), b.s);
    _bm.compose(b.p, _bq, _bs);
    bloodMesh.setMatrixAt(k++, _bm);
  }
  for (let i = blood.length - 1; i >= 0; i--) if (blood[i].life <= 0) blood.splice(i, 1);
  bloodMesh.count = k;
  bloodMesh.instanceMatrix.needsUpdate = true;
}
const gore = [];
const _gc = new THREE.Vector3(), _gax = new THREE.Vector3();
function goreEntry(pc, v) {
  scene.add(pc.mesh);
  const av = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(12);
  const g = {
    mesh: pc.mesh, kind: pc.kind, v, av, r: Math.min(0.17, Math.max(0.06, pc.radius * 0.42)), life: 45, bleed: 6 + Math.random() * 4,
    cutL: pc.cutL || new THREE.Vector3(), cutD: pc.cutD || new THREE.Vector3(0, 1, 0), held: null, holdOff: null, pool: null,
  };
  gore.push(g);
  while (gore.length > 90) { const i = gore.findIndex(x => !x.held); if (i < 0) break; const o = gore.splice(i, 1)[0]; scene.remove(o.mesh); if (o.mesh.geometry !== chunkGeo) o.mesh.geometry.dispose(); }
  return g;
}
function spawnGore(pieces, center, cause, baseVel) {
  for (const pc of pieces) {
    const out = pc.mesh.position.clone().sub(center); out.y *= 0.4;
    if (out.lengthSq() < 1e-4) out.set(Math.random() - 0.5, 0, Math.random() - 0.5);
    out.normalize();
    const sp = cause === 'tear' ? 2.0 : cause === 'slam' ? 1.4 : cause === 'bleed' || cause === 'decap' ? 0.5 : 2.6;
    const v = out.multiplyScalar(sp * (0.7 + Math.random() * 0.6)); v.y += (cause === 'bleed' || cause === 'decap' ? 0.3 : 1.0) + Math.random() * 1.6;
    if (baseVel) v.addScaledVector(baseVel, 0.45);
    goreEntry(pc, v);
  }
  bloodBurst(center, 260, 4.2);
  for (let i = 0; i < 6; i++) { _bd.set(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize(); bloodJet(center, _bd, 12, 3.5, 0.2); }
  // hús cafatok
  const nChunks = cause === 'bleed' || cause === 'decap' ? 4 : 12;
  for (let i = 0; i < nChunks; i++) {
    const m = new THREE.Mesh(chunkGeo, chunkMats[i % chunkMats.length]);
    const s = 0.018 + Math.random() * 0.035; m.scale.set(s, s * (0.6 + Math.random() * 0.8), s * (0.7 + Math.random() * 0.6));
    m.position.copy(center).add(_bd.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.25));
    m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    const v = _bd.clone().normalize().multiplyScalar(2 + Math.random() * 3); v.y += 1.5 + Math.random() * 2;
    const g = goreEntry({ mesh: m, kind: 'chunk', radius: s * 1.5, cutL: new THREE.Vector3(), cutD: new THREE.Vector3(0, 1, 0) }, v);
    g.r = Math.max(0.02, s); g.bleed = 1 + Math.random() * 2; g.chunk = true;
  }
  if (!playSound('tear', center, 1.4)) { beep(90, 0.35, 0.1, 'sawtooth'); beep(55, 0.5, 0.09, 'square'); }
}
const chunkGeo = new THREE.IcosahedronGeometry(1, 0);
const chunkMats = [0x7a0a0e, 0x9a1c22, 0x5a0408, 0xb0545a].map(c => new THREE.MeshPhongMaterial({ color: c, shininess: 70, specular: 0x552222, flatShading: true }));
const _gw = new THREE.Vector3(), _gd = new THREE.Vector3();
function updateGore(dt) {
  for (let i = gore.length - 1; i >= 0; i--) {
    const g = gore[i];
    if (g.held) {
      // a kezedben van (pl. letépett fej / kar)
      g.mesh.position.copy(g.held.vis).add(g.holdOff); g.v.set(0, 0, 0);
    } else {
      g.life -= dt;
      if (g.life <= 0) { scene.remove(g.mesh); if (!g.chunk) g.mesh.geometry.dispose(); gore.splice(i, 1); continue; }
      g.v.y -= GRAVITY * dt;
      g.mesh.position.addScaledVector(g.v, dt);
      const info = collideSphere(g.mesh.position, g.r, g.v, 0.25);
      if (info.ground) {
        const f = Math.exp(-5 * dt); g.v.x *= f; g.v.z *= f; g.av.multiplyScalar(Math.exp(-4 * dt));
        // tócsa a darab alatt
        if (g.bleed > 0 && g.v.lengthSq() < 0.04) {
          if (!g.pool || g.pool.position.distanceTo(_gw.set(g.mesh.position.x, g.pool.position.y, g.mesh.position.z)) > 0.15) {
            g.pool = makePool(_gw.set(g.mesh.position.x, g.mesh.position.y - g.r + 0.004, g.mesh.position.z));
          }
          const s = Math.min(g.pool.userData.max, g.pool.scale.x + dt * 0.05); g.pool.scale.set(s, s, 1);
        }
      }
      const w = g.av.length();
      if (w > 1e-3) g.mesh.rotateOnWorldAxis(_gax.copy(g.av).divideScalar(w), w * dt);
    }
    if (g.bleed > 0) {
      g.bleed -= dt;
      // a szakadásból pulzálva spriccel a vér
      const pl = pulse(gameT + i * 0.7), k = Math.min(1, g.bleed / 3);
      if (Math.random() < dt * 80 * pl * k) {
        g.mesh.updateMatrixWorld();
        _gw.copy(g.cutL).applyMatrix4(g.mesh.matrixWorld);
        _gd.copy(g.cutD).transformDirection(g.mesh.matrixWorld);
        bloodJet(_gw, _gd, 1 + (Math.random() < pl ? 1 : 0), (0.8 + 2.2 * pl) * k + 0.3, 0.35, g.held ? null : g.v);
      }
    }
  }
}
// darab felvétele / eldobása (bárki megfoghatja a ravasszal)
function grabPiece(h, g) {
  if (g.held && g.held !== h) g.held.piece = null, g.held.busy = false;
  g.held = h; g.holdOff = g.mesh.position.clone().sub(h.vis);
  if (g.holdOff.length() > 0.1) g.holdOff.setLength(0.1);
  g.life = Math.max(g.life, 45);
  h.piece = g; h.busy = true; h.touching = false;
  haptic(h, 0.8, 50);
}
function releasePiece(h) {
  const g = h.piece; h.piece = null; h.busy = false;
  if (!g || g.held !== h) return;
  g.held = null; g.v.copy(h.wvel).multiplyScalar(1.2); if (g.v.length() > 14) g.v.setLength(14);
  g.av.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(4 + g.v.length());
}
function nearestPiece(p) {
  let best = null, bd = 0.1;
  for (const g of gore) { if (g.held) continue; const d = g.mesh.position.distanceTo(p) - g.r; if (d < bd) { bd = d; best = g; } }
  return best;
}

// ============================================================
//  HARC: karmolás (1-es szörny), lövés (2-es szörny), megfogás, eldobás, széttépés
// ============================================================
function forEachTarget(cb) {
  for (const [id, r] of net.remotes) if (r.avatar && !r.d) cb(id, r.avatar, r.m === 0, r);
  for (const n of npcs) if (n.alive && n.avatar) cb(n.id, n.avatar, true, n);
}
function targetAlive(id) {
  const n = npcById(id); if (n) return n.alive;
  const r = net.remotes.get(id); return !!(r && !r.d && r.m === 0);
}
// a seb helyéről kifelé spriccel (a test közepétől elfelé)
function woundSpray(p, av, n) {
  let c = null, bd = Infinity;
  if (av) for (const s of av.bodySpheres()) { const d = s.c.distanceTo(p); if (d < bd) { bd = d; c = s.c; } }
  if (c) _sd.subVectors(p, c).normalize(); else _sd.set(0, 1, 0);
  bloodJet(p, _sd, n, 2.2, 0.45);
}
function targetAvatar(id) {
  if (id === myIdOr()) return myMirrorAvatar;
  const n = npcById(id); if (n) return n.avatar;
  const r = net.remotes.get(id); return r ? r.avatar : null;
}
function onHit(ev) {
  const p = V3(ev.p);
  // szörny támadás: bő vérzés
  bloodBurst(p, ev.k === 's' ? 30 : 24, 2.0);
  woundSpray(p, targetAvatar(ev.to), ev.k === 's' ? 45 : 38);
  _sd.set(0, -1, 0); bloodJet(p, _sd, 10, 0.4, 0.5);
  if (ev.k !== 's') playSound('claw', p, 1.3);
  if (ev.k === 'p') playSound('hit', p, 1.4);
  const dmgKey = ev.k === 's' ? 's' : ev.k === 'p' ? 'p' : ev.af === 3 ? 'c3' : 'c1';
  if (ev.to === myIdOr()) {
    if (me.dead) return;
    if (ev.k === 's') me.ss++; else me.cs++;
    if (myMirrorAvatar && ev.k !== 'p') myMirrorAvatar.addMark(p, ev.k, ev.s || 0);
    me.flash = Math.max(me.flash, ev.k === 'p' ? 0.6 : 0.35);
    for (const h of hands) haptic(h, ev.k === 'p' ? 1 : 0.9, ev.k === 'p' ? 200 : 80);
    if (ev.k !== 'p') beep(110, 0.12, 0.07, 'sawtooth');
    me.dmg += DMG[dmgKey][me.form ? 1 : 0];
    if (me.dmg >= 0.999) { if (ev.k === 'p' && ev.v) vel.copy(V3(ev.v)); dieMe(ev.k === 'p' ? 'slam' : ev.k); }
    else if (ev.k === 'p' && ev.v) {
      // nagy ütés: elrepülsz (a kezed elengedi, amibe kapaszkodott)
      for (const h of hands) h.touching = false;
      vel.add(V3(ev.v)); if (vel.length() > 13) vel.setLength(13); me.flungT = 1.2;
      wasTouching = false; velHistory.length = 0;
    }
    return;
  }
  const n = npcById(ev.to);
  if (n) {
    if (!n.alive) return;
    if (ev.k !== 'p') n.avatar.addMark(p, ev.k, ev.s || 0);
    if (ev.k === 's') n.ss++; else n.cs++;
    if (ev.k !== 'p') beep(130, 0.1, 0.05, 'sawtooth');
    n.dmg = (n.dmg || 0) + DMG[dmgKey][0];
    if (n.dmg >= 0.999) killNPC(n, ev.k === 'p' ? 'slam' : ev.k, ev.v ? V3(ev.v) : null);
    return;
  }
  const r = net.remotes.get(ev.to);
  if (r && r.avatar && !r.d) r.avatar.addMark(p, ev.k, ev.s || 0);
}
// 1-es szörny: a karom (kéz hitbox) hozzáér valakihez -> karmolás nyom
function updateClaws() {
  if ((me.form !== 1 && me.form !== 3) || me.downT > 0) return;
  for (const h of hands) {
    if (!h.active || (me.form === 3 && h.trig)) continue;
    if (!h.clawIn) { h.clawIn = new Set(); h.clawT = {}; }
    const now = new Set();
    forEachTarget((id, av) => {
      const sp = av.bodySpheres();
      let hitP = null;
      for (const p of h.probes) { for (const s of sp) if (p.last.distanceTo(s.c) < s.r + p.r) { hitP = p.last; break; } if (hitP) break; }
      if (!hitP) return;
      now.add(id);
      if (!h.clawIn.has(id) && gameT - (h.clawT[id] || 0) > 0.25) {
        h.clawT[id] = gameT;
        emit({ e: 'hit', to: id, k: 'c', af: me.form, p: A3(hitP), s: Math.floor(Math.random() * 1000) });
        haptic(h, 0.9, 50);
      }
    });
    h.clawIn = now;
  }
}
// megfogás / lövés a ravasszal ("use active tool")
const _aimQ = new THREE.Quaternion();
// ki fogja ezt a célpontot? Mindig az a kéz, amelyik a LEGELŐSZÖR fogta meg
// (ha a második kéz is megfogja, nem ugrik át hozzá)
function holderOf(id, withRemotes = true) {
  let best = null;
  for (const h of hands) if (h.grab && h.grab.id === id && (!best || h.grab.t < best.t)) best = { p: h.vis, t: h.grab.t, key: 'me-' + h.side };
  if (withRemotes) for (const [rid, r] of net.remotes) {
    if (r.d) continue;
    if (r.gl === id && (!best || r.glT < best.t)) best = { p: r.l, t: r.glT, key: rid + '-l' };
    if (r.gr === id && (!best || r.grT < best.t)) best = { p: r.r, t: r.grT, key: rid + '-r' };
  }
  return best;
}
function updateMonsterHands(dt) {
  for (const h of hands) {
    if (!h.active) continue;
    h.shotCool -= dt;
    if (h.piece) { if (!h.trig || me.dead) releasePiece(h); continue; }
    if (h.grab) {
      if (!h.trig || me.dead || me.form === 0 || !targetAlive(h.grab.id)) releaseGrab(h, !!h.trig === false && !me.dead && targetAlive(h.grab.id));
      continue;
    }
    if (me.dead || h.used || me.pillHand === h || h.busy || armGone(h) || me.downT > 0) continue;
    if (!h.trigDown) continue;
    if (me.form !== 0) {
      // kéz nélküli kar (2-es szörny bal karja) = fegyver: a ravasz lő
      const hasHand = !myFPAvatar || !myFPAvatar.hasHand || myFPAvatar.hasHand[h.side];
      if (!hasHand) { if (h.shotCool <= 0) fire(h); continue; }
      // 2-es / 3-as szörny: gyors mozdulat = ütés (updateStrikes), csak lassan lehet megfogni
      if (me.form >= 2 && h.wvel.length() > KO_SPEED) continue;
      let best = null, bd = 0.16, part = 'body';
      forEachTarget((id, av, base) => {
        if (!base) return; // csak az alap majom fogható meg
        const r = av.grabTest(h.vis);
        if (r.d < bd) { bd = r.d; best = id; part = r.part; }
      });
      if (best) {
        h.grab = { id: best, part, t: gameT, pair: null }; h.busy = true; h.touching = false;
        haptic(h, 1, 60); beep(240, 0.08, 0.06, 'square');
        continue;
      }
    }
    // letépett darab (fej, kar, test) felvétele
    const g = nearestPiece(h.vis);
    if (g) grabPiece(h, g);
  }
  // két kézzel fogod és széthúzod:
  //  ha az egyik kéz a fejet / egy kart fogja -> csak azt téped le
  //  ha mindkettő a törzset -> kettészakad
  const L = handBySide('left'), R = handBySide('right');
  if (L.grab && R.grab && L.grab.id === R.grab.id) {
    const d = L.vis.distanceTo(R.vis);
    if (L.grab.pair === null) L.grab.pair = d;
    if (d > L.grab.pair + 0.3) {
      const id = L.grab.id;
      const later = L.grab.t >= R.grab.t ? L : R, earlier = later === L ? R : L;
      const av = targetAvatar(id), ms = av ? av.missing : 0;
      const ok = x => x.grab.part !== 'body' && !(ms & PART_BIT[x.grab.part]);
      const limbHand = ok(later) ? later : ok(earlier) ? earlier : null;
      if (limbHand) {
        const part = limbHand.grab.part;
        limbHand.grab = null; limbHand.busy = false;
        const other = limbHand === L ? R : L; other.grab.pair = null;
        emit({ e: 'limb', to: id, part, hs: limbHand.side });
        haptic(limbHand, 1, 250); haptic(other, 0.7, 120);
      } else {
        L.grab = null; R.grab = null; L.busy = R.busy = false;
        const n = npcById(id);
        if (n) emit({ e: 'npcDie', i: n.i, c: 'tear' });
        else sendEv({ e: 'tear', to: id });
        for (const x of [L, R]) haptic(x, 1, 200);
      }
    }
  } else { if (L.grab) L.grab.pair = null; if (R.grab) R.grab.pair = null; }
}
// testrész letépése (mindenkinél lefut): darab + csonk, a tépő kezében marad a darab
function onLimb(ev) {
  const bit = PART_BIT[ev.part]; if (!bit) return;
  const mine = ev.from === myIdOr();
  let av = null, base = null, n = null, isMe = false;
  if (ev.to === myIdOr()) { if (me.dead || (me.missing & bit)) return; av = myMirrorAvatar; isMe = true; }
  else if ((n = npcById(ev.to))) { if (!n.alive || (n.missing & bit)) return; av = n.avatar; }
  else { const r = net.remotes.get(ev.to); if (!r || r.d) return; av = r.avatar; r.ms |= bit; base = r; }
  if (!av) return;
  const pc = av.detachPart(ev.part);
  if (isMe) { setMyMissing(me.missing | bit); }
  if (n) n.missing |= bit;
  if (pc) {
    const g = goreEntry(pc, new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.8, (Math.random() - 0.5) * 0.6));
    g.bleed = 9 + Math.random() * 3;
    if (mine) { const h = handBySide(ev.hs); if (h && h.active && !h.piece) grabPiece(h, g); }
    // nagy vérsugár a sebből
    av.stumpInfo(ev.part, _sp, _sd);
    bloodJet(_sp, _sd, 90, 3.6, 0.35);
    bloodBurst(_sp, 80, 2.8);
  }
  if (!playSound('tear', pc ? _sp : null, 1.4)) { beep(120, 0.3, 0.1, 'sawtooth'); beep(70, 0.4, 0.08, 'square'); }
  if (isMe) {
    for (const h of hands) haptic(h, 1, 300);
    me.flash = Math.max(me.flash, 0.6);
    if (ev.part === 'head') dieMe('decap');
    else {
      if (!(me.bleedT > 0)) me.bleedT = BLEED_TIME;
      const h = handBySide(ev.part === 'armL' ? 'left' : 'right');
      if (h.grab) releaseGrab(h, false); if (h.piece) releasePiece(h);
      if (me.pillHand === h) me.pillHand = null;
      dropChestHolds(h);
    }
  } else if (n) {
    if (ev.part === 'head') killNPC(n, 'decap', null);
    else if (!(n.bleedT > 0)) n.bleedT = BLEED_TIME;
  }
}
function releaseGrab(h, throwIt) {
  const g = h.grab; h.grab = null; h.busy = false;
  if (!g || !throwIt) return;
  const v = h.wvel.clone().multiplyScalar(1.3); if (v.length() > 14) v.setLength(14);
  const n = npcById(g.id);
  if (n) { if (n.alive) emit({ e: 'npcThrow', i: n.i, p: A3(n.head), v: A3(v) }); }
  else sendEv({ e: 'throw', to: g.id, v: A3(v) });
}
// lövedékek
const projectiles = [];
const projGeo = new THREE.SphereGeometry(0.03, 8, 6);
const projMat = new THREE.MeshBasicMaterial({ color: 0xffcf3a });
const projTrailMat = new THREE.MeshBasicMaterial({ color: 0xff6a1a, transparent: true, opacity: 0.6 });
function fire(h) {
  h.shotCool = 0.22;
  const p = new THREE.Vector3(), d = new THREE.Vector3();
  // a fegyver cső végéből, a cső irányába (ha nincs ilyen, a kontroller célzó sugara mentén)
  if (!(myFPAvatar && myFPAvatar.gunTip && myFPAvatar.gunTip(h.side, p, d))) {
    h.ray.getWorldQuaternion(_aimQ);
    d.set(0, 0, -1).applyQuaternion(_aimQ);
    p.copy(h.vis).addScaledVector(d, 0.1);
  }
  emit({ e: 'shot', p: A3(p), d: A3(d) });
  haptic(h, 0.7, 40);
}
function spawnProjectile(p, d, mine) {
  const m = new THREE.Mesh(projGeo, projMat); m.position.copy(p); scene.add(m);
  const tr = new THREE.Mesh(projGeo, projTrailMat); tr.scale.set(0.7, 0.7, 4); m.add(tr); tr.position.z = 0.09;
  m.lookAt(_tmpV.copy(p).sub(d));
  projectiles.push({ m, v: d.clone().normalize().multiplyScalar(SHOT_SPEED), life: 2, mine });
  if (!playSound('shoot', p, mine ? 0.8 : 1.1)) beep(mine ? 900 : 700, 0.07, 0.05, 'sawtooth');
}
function segSphere(a, b, c, r) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, fx = a.x - c.x, fy = a.y - c.y, fz = a.z - c.z;
  const A = dx * dx + dy * dy + dz * dz, B = 2 * (fx * dx + fy * dy + fz * dz), Cc = fx * fx + fy * fy + fz * fz - r * r;
  if (Cc <= 0) return 0;
  const disc = B * B - 4 * A * Cc; if (disc < 0 || A < 1e-12) return -1;
  const t = (-B - Math.sqrt(disc)) / (2 * A);
  return t >= 0 && t <= 1 ? t : -1;
}
const _pa = new THREE.Vector3(), _pb = new THREE.Vector3();
function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    pr.life -= dt;
    _pa.copy(pr.m.position); _pb.copy(_pa).addScaledVector(pr.v, dt);
    let tBest = 2, target = null;
    for (const b of colliders) { const hit = segBox(_pa, _pb, b, 0.02); if (hit) { const t = hit.inside ? 0 : hit.t; if (t < tBest) tBest = t; } }
    if (pr.mine) forEachTarget((id, av) => {
      for (const s of av.bodySpheres()) { const t = segSphere(_pa, _pb, s.c, s.r); if (t >= 0 && t < tBest) { tBest = t; target = id; } }
    });
    if (tBest <= 1) {
      const hp = _pa.lerp(_pb, tBest);
      if (target) emit({ e: 'hit', to: target, k: 's', p: A3(hp), s: Math.floor(Math.random() * 1000) });
      else { for (let k = 0; k < 6; k++) { _bv.set(Math.random() - 0.5, Math.random(), Math.random() - 0.5).multiplyScalar(2); spawnBlood(hp, _bv); } }
      scene.remove(pr.m); projectiles.splice(i, 1); continue;
    }
    pr.m.position.copy(_pb);
    if (pr.life <= 0) { scene.remove(pr.m); projectiles.splice(i, 1); }
  }
}

// ============================================================
//  ÜTÉSEK: 3-as szörny nagy ütése, 2-es szörny bal kezes leütése,
//  a majom fejre ütése (a szörny elájul, de nem hal meg)
// ============================================================
const koState = new Map();   // id -> { down: meddig fekszik, imm: meddig nem lehet újra leütni } (gameT)
function koOf(id) { let s = koState.get(id); if (!s) { s = { down: 0, imm: [0, 0] }; koState.set(id, s); } return s; }
// m: 0 = majom leütése (2-es szörny), 1 = szörny ájulása (majom fejre üti) – külön számolva
function canKO(id, m = 0) { const s = koOf(id); return gameT >= s.down && gameT >= s.imm[m]; }
function targetHeadPos(id, out) {
  if (id === myIdOr()) return getHead(out);
  const n = npcById(id); if (n) return out.copy(n.head);
  const r = net.remotes.get(id); return r ? out.copy(r.h) : null;
}
function onKO(ev) {
  const s = koOf(ev.to);
  const m = ev.m ? 1 : 0;
  if (!canKO(ev.to, m)) return;                    // még fekszik / nemrég kelt fel
  const t = +ev.t || KO_PLAYER_T;
  s.down = gameT + t; s.imm[m] = gameT + t + (m ? KO_MONSTER_CD : 1.5);
  if (targetHeadPos(ev.to, _v1)) playSound('hit', _v1, 1.4);
  const npc = npcById(ev.to);
  if (npc && npc.alive) { npc.downUntil = gameT + t; npc.thrower = null; npc.flying = true; if (ev.v) npc.vel.add(V3(ev.v)); npc.vel.y += 1.2; }
  if (ev.to === myIdOr() && !me.dead) {
    me.downT = t; me.flungT = 1.2; me.flash = Math.max(me.flash, 0.5);
    for (const h of hands) { haptic(h, 1, 250); h.touching = false; if (h.grab) releaseGrab(h, false); if (h.piece) releasePiece(h); }
    if (ev.v) { vel.add(V3(ev.v)); if (vel.length() > 6) vel.setLength(6); }
    wasTouching = false; velHistory.length = 0;
  }
}
const koText = makeNameTag('LEÜTÖTTEK');
koText.material.depthTest = false; koText.renderOrder = 1000; koText.position.set(0, -0.03, -0.3); koText.scale.set(0.2, 0.05, 1); koText.visible = false; camera.add(koText);
function updateKO(dt) {
  if (me.flungT > 0) me.flungT -= dt;
  if (me.downT > 0) {
    me.downT -= dt;
    if (me.dead) me.downT = 0;
    deathFx.visible = true; deathFx.material.color.setHex(0x050505); deathFx.material.opacity = me.downT > 0.6 ? 0.82 : Math.max(0, me.downT) * 1.3;
    koText.visible = me.downT > 0; koText.userData.setText((me.form ? 'ELÁJULTÁL ' : 'LEÜTÖTTEK ') + Math.max(1, Math.ceil(me.downT)));
    if (me.downT <= 0) { deathFx.material.color.setHex(0x9a0000); koText.visible = false; }
  } else if (koText.visible) { koText.visible = false; deathFx.material.color.setHex(0x9a0000); }
}
// ---- rongybaba: repülő / elesett test, lógó és himbálózó karokkal ----
// (a karok rugós ingák a vállak alatt, a test a törzse alja körül hanyatt dől, és a padlón fekszik:
//  nem megy bele a padlóba / falba)
const _fq = new THREE.Quaternion(), _fax = new THREE.Vector3(), _fp = new THREE.Vector3(), _fb = new THREE.Vector3();
const _ft = new THREE.Vector3(), _fy = new THREE.Quaternion(), _fs = new THREE.Vector3(), _fo = new THREE.Vector3(), _fc = new THREE.Vector3(), _fv = new THREE.Vector3();
const _YAX = new THREE.Vector3(0, 1, 0);
function collidersAt(p) { return inMapArea(p) ? mapColliders : lobbyColliders; }
function floorBelow(p) {
  let y = -Infinity;
  for (const b of collidersAt(p)) if (p.x >= b.min.x && p.x <= b.max.x && p.z >= b.min.z && p.z <= b.max.z && b.max.y <= p.y + 0.05 && b.max.y > y) y = b.max.y;
  return y === -Infinity ? p.y - 1.1 : y;
}
function flopState(o) {
  if (!o.flop) o.flop = { tilt: 0, tv: 0, hl: null, hr: null, vl: new THREE.Vector3(), vr: new THREE.Vector3() };
  return o.flop;
}
const _lv = new THREE.Vector3();
function lowestVertex(av, st) {
  if (!st.mesh) av.root.traverse(o => { if (o.isSkinnedMesh) st.mesh = o; });
  const m = st.mesh; if (!m) return Infinity;
  const pos = m.geometry.attributes.position; let y = Infinity;
  for (let i = 0; i < pos.count; i += 7) { m.getVertexPosition(i, _lv); _lv.applyMatrix4(m.matrixWorld); if (_lv.y < y) y = _lv.y; }
  return y;
}
function flopAvatar(av, st, headPos, headQ, lying, dt) {
  // csak az irány (yaw) számít a fejből
  _fax.set(0, 0, -1).applyQuaternion(headQ); _fy.setFromAxisAngle(_YAX, Math.atan2(-_fax.x, -_fax.z));
  if (!st.hl) { st.hl = headPos.clone(); st.hr = headPos.clone(); st.hl.y -= 0.6; st.hr.y -= 0.6; }
  for (const sd of [-1, 1]) {
    const p = sd < 0 ? st.hl : st.hr, v = sd < 0 ? st.vl : st.vr;
    _ft.set(sd * 0.3, -0.7, 0.06).applyQuaternion(_fy).add(headPos);
    v.y -= 5 * dt;
    v.addScaledVector(_fs.subVectors(_ft, p), 60 * dt);
    v.multiplyScalar(Math.exp(-3 * dt));
    p.addScaledVector(v, dt);
    if (p.distanceTo(_ft) > 0.42) p.sub(_ft).setLength(0.42).add(_ft);
  }
  // eldőlés (gyorsulva esik, a földön kicsit visszapattan), felkeléskor visszaáll
  if (lying) {
    st.tv += 11 * dt; st.tilt += st.tv * dt;
    if (st.tilt >= Math.PI / 2) { st.tilt = Math.PI / 2; st.tv = st.tv > 2 ? -st.tv * 0.2 : 0; }
  } else { st.tv = 0; st.tilt += (0 - st.tilt) * (1 - Math.exp(-5 * dt)); }
  av.update(headPos, _fy, { p: st.hl, q: null, f: [0.15, 0.25, 0.25] }, { p: st.hr, q: null, f: [0.15, 0.25, 0.25] }, dt);
  if (st.tilt > 0.005) {
    av.bottomPos(_fb);
    _fax.set(1, 0, 0).applyQuaternion(_fy);
    _fq.setFromAxisAngle(_fax, -st.tilt);   // hanyatt
    _fp.subVectors(av.root.position, _fb).applyQuaternion(_fq);
    av.root.position.copy(_fb).add(_fp);
    av.root.quaternion.premultiply(_fq);
    av.root.updateMatrixWorld(true);
    // padló: fekve pont rajta fekszik, dőlés közben nem megy bele
    const fy = floorBelow(_fc.copy(headPos).setY(Math.max(headPos.y, _fb.y + 0.3)));
    let minY = Infinity; for (const sp of av.bodySpheres()) minY = Math.min(minY, sp.c.y - sp.r);
    // a modell legalsó pontja (karmok, tüskék, karok) fél mp-enként mérve, a gömbökhöz képest
    st.vt = (st.vt || 0) - dt;
    if (st.vt <= 0) { st.vt = 0.4; st.vOff = Math.max(0, minY - lowestVertex(av, st)); }
    minY -= st.vOff || 0;
    if (minY < fy || (lying && st.tilt > 1.4)) { av.root.position.y += fy + 0.01 - minY; av.root.updateMatrixWorld(true); }
    // fal: kitoljuk belőle
    const list = collidersAt(headPos); _fo.set(0, 0, 0);
    for (const sp of av.bodySpheres()) {
      for (const b of list) {
        _fc.set(Math.max(b.min.x, Math.min(sp.c.x, b.max.x)), Math.max(b.min.y, Math.min(sp.c.y, b.max.y)), Math.max(b.min.z, Math.min(sp.c.z, b.max.z)));
        _fv.subVectors(sp.c, _fc); _fv.y = 0; const d = _fv.length();
        if (d > 1e-6 && d < sp.r * 0.9 && Math.abs(sp.c.y - _fc.y) < 0.01) { _fv.multiplyScalar((sp.r * 0.9 - d) / d); if (_fv.lengthSq() > _fo.lengthSq()) _fo.copy(_fv); }
      }
    }
    if (_fo.lengthSq() > 0) { av.root.position.add(_fo); av.root.updateMatrixWorld(true); }
  }
}
// a fekvő test: a karakter a törzse alja körül hanyatt dől és a földön fekszik
const _layQ = new THREE.Quaternion(), _layAx = new THREE.Vector3(), _layP = new THREE.Vector3(), _layB = new THREE.Vector3();
function layDown(av, headPos, headQ, dt) {
  av.update(headPos, headQ, null, null, dt);
  av.bottomPos(_layB);
  _layAx.set(1, 0, 0).applyQuaternion(av.root.quaternion).normalize();
  _layQ.setFromAxisAngle(_layAx, -Math.PI / 2);
  _layP.subVectors(av.root.position, _layB).applyQuaternion(_layQ);
  av.root.position.copy(_layB).add(_layP); av.root.position.y -= 0.12;
  av.root.quaternion.premultiply(_layQ);
  av.root.updateMatrixWorld(true);
}
// a kéz pontjai közül melyik ér egy gömbhöz
function handTouches(h, c, r) { for (const p of h.probes) if (p.last.distanceTo(c) < r + p.r) return p.last; return null; }
function updateStrikes(dt) {
  if (me.dead || me.downT > 0 || me.grabbed) return;
  for (const h of hands) {
    if (!h.active || h.busy || h.grab || armGone(h)) continue;
    h.strikeCool = (h.strikeCool || 0) - dt;
    if (h.strikeCool > 0) continue;
    const sp = h.wvel.length();
    const hasHand = !myFPAvatar || !myFPAvatar.hasHand || myFPAvatar.hasHand[h.side];
    if (me.form === 3 && h.trig && hasHand && sp > PUNCH_SPEED) {
      // NAGY ÜTÉS: bárkit eltalál (majmot egyből megöl, szörnyet 7 ütésből), messzire löki
      let hit = null;
      forEachTarget((id, av) => { if (hit) return; for (const s of av.bodySpheres()) { const p = handTouches(h, s.c, s.r + 0.05); if (p) { hit = { id, p: p.clone() }; return; } } });
      if (hit) {
        _v1.copy(h.wvel).normalize(); _v1.y = Math.max(_v1.y, 0) + 0.35; _v1.normalize().multiplyScalar(PUNCH_KNOCK);
        emit({ e: 'hit', to: hit.id, k: 'p', af: 3, p: A3(hit.p), v: A3(_v1), s: Math.floor(Math.random() * 1000) });
        h.strikeCool = 0.6; haptic(h, 1, 120);
        if (h.clawT) h.clawT[hit.id] = gameT;
      }
    } else if (me.form === 2 && h.trig && hasHand && sp > KO_SPEED) {
      // 2-es szörny bal keze: leüti a majmot (nem hal meg, 5 mp-ig fekszik)
      let hit = null;
      forEachTarget((id, av, base) => { if (hit || !base || !canKO(id, 0)) return; for (const s of av.bodySpheres()) { const p = handTouches(h, s.c, s.r + 0.04); if (p) { hit = id; return; } } });
      if (hit) {
        _v1.copy(h.wvel).normalize().multiplyScalar(2.5);
        emit({ e: 'ko', to: hit, t: KO_PLAYER_T, m: 0, v: A3(_v1) });
        h.strikeCool = 0.8; haptic(h, 1, 120);
      }
    } else if (me.form === 0 && h.fing.some(x => x > 0.6) && sp > KO_SPEED) {
      // majom: ököllel (valamelyik ujj lenyomva) fejbe vágja a szörnyet -> 7 mp-ig ájult (nem hal meg)
      let hit = null;
      for (const [id, r] of net.remotes) {
        if (r.d || r.m === 0 || !r.avatar || r.k || !canKO(id, 1)) continue;
        const hs = r.avatar.bodySpheres()[0]; if (!hs || r.avatar.missing & 1) continue;
        const tp = handTouches(h, hs.c, hs.r + 0.03);
        if (tp && tp.y > hs.c.y - hs.r * 0.5) { hit = id; break; }   // csak a fejet (nem a vállat / mellkast)
      }
      if (hit) { emit({ e: 'ko', to: hit, t: KO_MONSTER_T, m: 1 }); h.strikeCool = 0.8; haptic(h, 1, 120); }
    }
  }
}

// --- engem fog egy szörny? (a többiek állapotából) ---
function checkGrabbedMe(dt) {
  if (me.ignoreT > 0) me.ignoreT -= dt;
  if (me.dead || me.form !== 0 || !net.connected) { me.grabbed = null; return; }
  // az a kéz visz, amelyik először fogott meg (a második kéz nem ránt el)
  let found = null;
  for (const [id, r] of net.remotes) {
    if (r.d || (me.ignoreT > 0 && id === me.ignoreGrab)) continue;
    if (r.gl === net.myId && (!found || r.glT < found.t)) found = { id, hp: r.l, t: r.glT, key: id + '-l' };
    if (r.gr === net.myId && (!found || r.grT < found.t)) found = { id, hp: r.r, t: r.grT, key: id + '-r' };
  }
  if (found) {
    if (!me.grabbed || me.grabbed.key !== found.key) {
      getHead(_head);
      const isNew = !me.grabbed || me.grabbed.id !== found.id;
      me.grabbed = { id: found.id, key: found.key, hp: found.hp, off: _head.clone().sub(found.hp), last: found.hp.clone(), v: me.grabbed ? me.grabbed.v : new THREE.Vector3() };
      if (isNew) for (const h of hands) { h.touching = false; haptic(h, 1, 150); }
    } else {
      me.grabbed.hp = found.hp;
      _v1.subVectors(found.hp, me.grabbed.last).divideScalar(Math.max(dt, 1e-3));
      me.grabbed.v.lerp(_v1, 0.3); me.grabbed.last.copy(found.hp);
    }
  } else if (me.grabbed) {
    // elengedett (dobás esemény nélkül): a keze sebességével repülsz tovább
    vel.copy(me.grabbed.v).multiplyScalar(1.2); if (vel.length() > 14) vel.setLength(14);
    me.thrownT = 1.5; me.grabbed = null;
  }
}
function followGrabber(dt = 1 / 72) {
  // a fogó kezét követed, de a falon nem mész át: ha a falnak csap, meghalsz
  getHead(_head);
  const motion = _v4.copy(me.grabbed.hp).add(me.grabbed.off).sub(_head);
  vel.copy(me.grabbed.v);   // a fogó kéz sebessége (a falba nyomódás nem számít ütésnek)
  moveRigSwept(motion);
  rig.updateMatrixWorld(true);
  getHead(_head);
  resolveSphere(_head, HEAD_R);
  _v2.copy(_head).add(bodyOff); _v2.y += BODY_R;
  resolveSphere(_v2.clone(), BODY_R);
  rig.updateMatrixWorld(true);
  vel.set(0, 0, 0);
}

// ============================================================
//  HALÁL, ÚJRAÉLEDÉS
// ============================================================
const deathFx = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), new THREE.MeshBasicMaterial({ color: 0x9a0000, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false }));
deathFx.renderOrder = 999; deathFx.visible = false; camera.add(deathFx);
const deathText = makeNameTag('MEGHALTÁL');
deathText.material.depthTest = false; deathText.renderOrder = 1000; deathText.position.set(0, 0.02, -0.3); deathText.scale.set(0.2, 0.05, 1); deathText.visible = false; camera.add(deathText);
const inSandArea = p => p.x > 8.2 && p.x < 20.4 && p.z > 3.2 && p.z < 15.5;
function dieMe(cause) {
  if (me.dead) return;
  me.dead = true; me.deadT = DEAD_TIME;
  if (game.mine) { emit({ e: 'gout' }); blindFx.visible = false; game.frozenAt = null; pc.menu = 3; screenDirty = true; }   // a gépen rögtön a SPECTATOR menü vár
  getHead(_head); camera.getWorldQuaternion(_hq);
  me.deathPos.copy(_head); me.deathInGame = !!game.mine;
  const L = handBySide('left'), R = handBySide('right');
  const a = createAvatar(COLORS[myColor].hex, { model: FORMS[me.form] });
  if (a) {
    const lp = L.active ? { p: L.vis, q: L.gq, f: L.fing } : null, rp = R.active ? { p: R.vis, q: R.gq, f: R.fing } : null;
    a.setMissing(me.missing);
    a.update(_head, _hq, lp, rp, 1);
    const pieces = a.explode(cause === 'decap' || cause === 'bleed'); a.dispose();
    _gc.copy(_head); _gc.y += bodyOff.y * 0.5;
    spawnGore(pieces, _gc, cause, vel);
  }
  if (cause === 'slam') playSound('hit', _head, 1.4);
  sendEv({ e: 'die', id: myIdOr(), c: cause });
  for (const h of hands) { if (h.grab) releaseGrab(h, false); if (h.piece) releasePiece(h); h.touching = false; }
  me.bleedT = 0;
  for (let ci = 0; ci < chests.length; ci++) { const c = chests[ci]; if (c.hold) { c.hold.busy = false; c.hold = null; emit({ e: 'lid', ci, o: c.ang > 0.6 ? 1 : 0 }); } }
  me.pillHand = null; me.grabbed = null; me.thrownT = 0;
  vel.set(0, 0, 0);
  beep(60, 1.0, 0.1, 'sawtooth');
}
function updateDeath(dt) {
  deathFx.visible = me.dead || me.flash > 0;
  deathText.visible = me.dead;
  if (me.dead) {
    me.deadT -= dt;
    deathFx.material.opacity = Math.min(0.75, 0.35 + (DEAD_TIME - me.deadT) * 0.12);
    deathText.userData.setText(me.deadT > 0 ? 'MEGHALTÁL ' + Math.ceil(me.deadT) : '');
    if (me.deadT <= 0) {
      me.dead = false; me.cs = 0; me.ss = 0; me.dmg = 0; me.downT = 0;
      if (me.form !== 0) setForm(0);
      setMyMissing(0); me.bleedT = 0;
      if (myMirrorAvatar) myMirrorAvatar.clearMarks();
      if (game.mine) leaveGame('dead');                 // a játékban haltál meg -> vissza a játék váróba
      else { const toGL = me.deathInGame || inGLArea(me.deathPos) || inMapArea(me.deathPos) || inRRArea(me.deathPos); respawn(inSandArea(me.deathPos) ? SANDBOX_SPAWN : toGL ? GL_SPAWN : SPAWN, toGL ? GL_YAW : null); }
      me.deathInGame = false;
      deathFx.visible = false; deathText.visible = false;
    }
  } else if (me.flash > 0) {
    me.flash -= dt;
    deathFx.material.opacity = Math.max(0, me.flash) * 0.9;
  }
}
function onRemoteDie(ev) {
  const r = net.remotes.get(ev.id); if (!r) return;
  r.d = true; r.dHold = gameT + 1.5;
  if (ev.c === 'slam') playSound('hit', r.h, 1.4);
  if (r.avatar && r.avatar.root.visible) {
    const pieces = r.avatar.explode(ev.c === 'decap' || ev.c === 'bleed');
    _gc.copy(r.h); _gc.y -= 0.35;
    spawnGore(pieces, _gc, ev.c, null);
    r.avatar.root.visible = false; r.avatar.clearMarks();
  }
  for (const h of hands) if (h.grab && h.grab.id === ev.id) { h.grab = null; h.busy = false; }
}

// ============================================================
//  JÁTÉK VÁRÓ + JÁTÉKOK (PVP, BÚJÓCSKA) + JÁTÉK PÁLYA
//  - előtér GAME ajtaja -> átdob a játék váróba (ugyanaz a szobakód), ott LOBBY ajtó vissza
//  - a váróban gép (kód váltás) és szavazó fal: játékmód (25 mp), utána pálya (15 mp)
//  - a játék a "host" gépén dől el (offline: a saját gépeden)
// ============================================================
const GL = { x0: 40, x1: 50, z0: -6, z1: 6, H: 4.5 };
const GL_SPAWN = new THREE.Vector3(41.6, 0.3, 0), GL_YAW = -Math.PI / 2;      // a szavazó fal felé néz
const ANTE_SPAWN = new THREE.Vector3(10.8, 0.3, -1.9), ANTE_YAW = Math.PI;    // az előtérben, háttal a GAME ajtónak
const inRRArea = p => Math.abs(p.x - RR.x) < RR.W / 2 + 0.5 && Math.abs(p.z - RR.z) < RR.W / 2 + 0.5 && p.y < RR.H + 2;
const inGLArea = p => p.x > GL.x0 && p.x < GL.x1 && p.z > GL.z0 && p.z < GL.z1 && p.y < 8;
const MODE_VOTE_T = 25, MAP_VOTE_T = 15, END_SHOW_T = 6, HIDE_T = 15, PVP_T = 15 * 60, HS_T = 3 * 60, PVP_HP = 4;
const MAPS = [{ name: MAP1.name, data: MAP1 }];

// --- a játék pálya (messze a lobbytól) ---
const MAP_ORIGIN = new THREE.Vector3(100, 0, -30);
// feljárók a teraszokra (a terasz szélének 2 blokkja + az irány, amerre lefelé megy; 9 blokk hosszú, 5 blokk magas)
const MAP1_RAMPS = [
  { top: [[70, 71], [71, 71]], d: [0, -1] }, { top: [[39, 76], [38, 76]], d: [0, 1] }, { top: [[67, 96], [68, 96]], d: [0, -1] },
  { top: [[89, 56], [89, 55]], d: [-1, 0] }, { top: [[87, 23], [87, 24]], d: [-1, 0] }, { top: [[59, 43], [58, 43]], d: [0, 1] },
];
const gm = buildGameMap(MAP1, { origin: MAP_ORIGIN, S: 0.6, ramps: MAP1_RAMPS });
scene.add(gm.group);
const mapColliders = gm.colliders;
const inMapArea = p => gm.bounds.containsPoint(p);
const LOBBY_FOG = { c: new THREE.Color(0x1a1f1b), n: 11, f: 26 }, MAP_FOG = { c: new THREE.Color(0x050605), n: 3.5, f: 17 };
function mapSpawn(i) { const s = gm.spawns[((i % gm.spawns.length) + gm.spawns.length) % gm.spawns.length]; return s.clone().add(new THREE.Vector3(0, 0.3, 0)); }

// --- átdobó ajtók ---
const portals = [];
function portalTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 10, 128, 128, 180); gr.addColorStop(0, '#000'); gr.addColorStop(0.6, '#0a0606'); gr.addColorStop(1, '#2a0d05');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(255,${100 + Math.random() * 80 | 0},30,${0.08 + Math.random() * 0.15})`; g.lineWidth = 2 + Math.random() * 4; g.beginPath(); g.arc(128, 128, 20 + i * 6, Math.random() * 6, Math.random() * 6 + 2); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.center.set(0.5, 0.5); return t;
}
// pos: az ajtó alja a fal síkjában, normal: a szoba felé (ahonnan bemész)
function buildPortal(pos, normal, title, sub, color, onEnter) {
  const tang = new THREE.Vector3(-normal.z, 0, normal.x);
  const back = pos.clone().addScaledVector(normal, -0.75);
  // fülke a fal mögött (sötét), hogy ne lehessen kimenni
  const dark = new THREE.MeshLambertMaterial({ color: 0x0b0b0b });
  const bx = (w, h, d, c) => addBox(Math.abs(normal.x) ? d : w, h, Math.abs(normal.x) ? w : d, c.x, c.y, c.z, dark);
  bx(2.0, 2.9, 0.2, back.clone().setY(1.45));
  bx(2.0, 0.2, 0.9, pos.clone().addScaledVector(normal, -0.4).setY(-0.1));
  bx(2.0, 0.2, 0.9, pos.clone().addScaledVector(normal, -0.4).setY(2.75));
  for (const s of [-1, 1]) bx(0.2, 2.9, 0.9, pos.clone().addScaledVector(normal, -0.4).addScaledVector(tang, s * 0.9).setY(1.45));
  // örvénylő fekete lap
  const tex = portalTex();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.6), new THREE.MeshBasicMaterial({ map: tex }));
  m.position.copy(pos).addScaledVector(normal, -0.3); m.position.y = 1.3; m.lookAt(m.position.clone().add(normal)); scene.add(m);
  animated.push({ update: (dt, t) => { tex.rotation = t * 0.6; } });
  // keret fénycsík
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(color) });
  const fr = (w, h, off, y) => { const b = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(normal.x) ? 0.06 : w, h, Math.abs(normal.x) ? w : 0.06), glow); b.position.copy(pos).addScaledVector(tang, off).addScaledVector(normal, 0.02); b.position.y = y; scene.add(b); };
  fr(1.72, 0.06, 0, 2.63); fr(0.06, 2.6, -0.83, 1.3); fr(0.06, 2.6, 0.83, 1.3);
  addSign(title, sub, 1.5, 0.47, pos.clone().addScaledVector(normal, 0.11).setY(3.05), normal, color, '#1f1a12');
  const p = { pos: pos.clone(), normal: normal.clone(), tang, onEnter, cool: 0 };
  portals.push(p); return p;
}
function teleportTo(p, yaw) {
  me.tunH = null;
  for (const h of hands) { if (h.grab) releaseGrab(h, false); if (h.piece) releasePiece(h); h.touching = false; h.justStarted = true; }
  dropChestHolds();
  rig.rotation.set(0, yaw, 0); rig.updateMatrixWorld(true);
  getHead(_head);
  rig.position.x += p.x - _head.x; rig.position.z += p.z - _head.z; rig.position.y = p.y;
  rig.updateMatrixWorld(true);
  vel.set(0, 0, 0); velHistory.length = 0; wasTouching = false; me.thrownT = 0;
  me.flash = Math.max(me.flash, 0.5);
  if (!playSound('tear', null, 0.25)) beep(160, 0.3, 0.05, 'sine');
}
function updatePortals(dt) {
  if (me.dead || me.grabbed) return;
  getHead(_head);
  for (const p of portals) {
    p.cool -= dt; if (p.cool > 0) continue;
    _v1.subVectors(_head, p.pos);
    if (_v1.dot(p.normal) < -0.08 && Math.abs(_v1.dot(p.tang)) < 0.9 && _head.y < p.pos.y + 2.9 && _v1.dot(p.normal) > -1.2) { p.cool = 1; p.onEnter(); }
  }
}

// --- második gép (a játék váróban): ugyanaz a menü és képernyő, mint a lobbyban ---
const kbBoundsList = [kbBounds];
function addStation(x, z) {
  const dx = x - PC.x, dz = z - (-7.52);
  addBox(2.4, PC.deskTop, 0.95, x, PC.deskTop / 2, z, M.wood);
  addBox(2.44, 0.04, 0.99, x, PC.deskTop + 0.02, z, new THREE.MeshLambertMaterial({ color: 0x744327 }), false);
  const mon = monitor.clone(); mon.position.x += dx; mon.position.z += dz; scene.add(mon);
  mon.updateMatrixWorld(true); monSpots.push(mon.localToWorld(new THREE.Vector3(0, 0.5, 0.1)));
  const kb = keyboard.clone(); kb.position.x += dx; kb.position.z += dz; scene.add(kb);
  kb.updateMatrixWorld(true);
  const bb = new THREE.Box3();
  kb.traverse(o => {
    if (!o.userData.code) return;
    const k = { code: o.userData.code, mesh: o, baseY: o.position.y, box: new THREE.Box3().setFromObject(o), pressT: 0 };
    k.box.max.y += 0.035; k.box.expandByScalar(0.008); keys.push(k); bb.union(k.box);
  });
  kbBoundsList.push(bb);
}

// --- a játék váró terem ---
const BOARD_W = 1024, BOARD_H = 560;
const boardCanvas = document.createElement('canvas'); boardCanvas.width = BOARD_W; boardCanvas.height = BOARD_H;
const boardTex = new THREE.CanvasTexture(boardCanvas); boardTex.colorSpace = THREE.SRGBColorSpace;
let board = null; const modeBtns = [], mapBtns = [], subBtns = [];
function buildGameLobby() {
  const cx = (GL.x0 + GL.x1) / 2, cz = (GL.z0 + GL.z1) / 2, W = GL.x1 - GL.x0, D = GL.z1 - GL.z0, H = GL.H;
  const wallM = new THREE.MeshLambertMaterial({ map: TX.wallTexture(57) }); wallM.map.repeat.set(4, 2);
  const floorM = new THREE.MeshLambertMaterial({ map: TX.floorTexture(58) }); floorM.map.repeat.set(5, 6);
  addBox(W, 0.2, D, cx, -0.1, cz, floorM);
  addBox(W, 0.2, D, cx, H + 0.1, cz, M.ceil);
  addBox(W + 0.4, H, 0.2, cx, H / 2, GL.z0 - 0.1, wallM);       // észak (gép)
  addBox(W + 0.4, H, 0.2, cx, H / 2, GL.z1 + 0.1, wallM);       // dél
  addBox(0.2, H, D, GL.x1 + 0.1, H / 2, cz, wallM);             // kelet (szavazó fal)
  // nyugat: LOBBY ajtó nyílással (z -0.8..0.8, 2.6 m magas)
  addBox(0.2, H, cz - 0.8 - GL.z0, GL.x0 - 0.1, H / 2, (GL.z0 + cz - 0.8) / 2, wallM);
  addBox(0.2, H, GL.z1 - cz - 0.8, GL.x0 - 0.1, H / 2, (cz + 0.8 + GL.z1) / 2, wallM);
  addBox(0.2, H - 2.6, 1.6, GL.x0 - 0.1, 2.6 + (H - 2.6) / 2, cz, wallM);
  buildPortal(V(GL.x0, 0, cz), V(1, 0, 0), 'LOBBY', 'VISSZA AZ ELŐTÉRBE', '#3dff7a', () => teleportTo(ANTE_SPAWN, ANTE_YAW));
  // lámpák + fény
  for (const x of [cx - 2.5, cx + 2.5]) for (const z of [cz - 3, cz + 3]) { addBox(1.4, 0.08, 0.45, x, H - 0.05, z, M.dark, false); addBox(1.3, 0.02, 0.36, x, H - 0.1, z, M.lamp, false); }
  const l = addLight(new THREE.PointLight(0xf2fff4, 5, 16, 1.6)); l.position.set(cx, H - 0.6, cz);
  addBox(W, 0.35, 0.04, cx, 0.175, GL.z1 - 0.01, M.dark, false);
  addDecal(TX.moldDecal(61), 1.8, 1.2, V(cx + 2, 0.6, GL.z1 - 0.01), V(0, 0, -1));
  addDecal(TX.waterStainDecal(62), 1.3, 2.4, V(GL.x0 + 0.01, 3.0, cz - 3.5), V(1, 0, 0), { shiny: true });
  addDecal(TX.scratchDecal(63), 1.2, 1.2, V(cx - 1, 1.3, GL.z1 - 0.01), V(0, 0, -1));
  addSign('JÁTÉK VÁRÓ', null, 2.4, 0.6, V(cx, 3.6, GL.z1 - 0.01), V(0, 0, -1), '#ffb43d');
  // gép az északi falnál
  addStation(cx - 1.5, GL.z0 + 0.48);
  // szavazó fal (kelet): nagy kijelző + gombok
  board = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.3), new THREE.MeshBasicMaterial({ map: boardTex }));
  board.position.set(GL.x1 - 0.02, 2.55, cz); board.lookAt(board.position.clone().add(V(-1, 0, 0))); scene.add(board);
  // (a kijelző 4.2 m széles, 1024 px: a dobozok közepe alá kerülnek a gombok, a felirat a gomb fölött)
  const bz = px => cz + (px / BOARD_W - 0.5) * 4.2;
  modeBtns.push(makeButton(V(GL.x1 - 0.01, 1.05, bz(179)), V(-1, 0, 0), 'PVP', () => emit({ e: 'vote', k: 'pvp' }), 0xff3a2a));
  modeBtns.push(makeButton(V(GL.x1 - 0.01, 1.05, bz(512)), V(-1, 0, 0), 'BÚJÓCSKA', () => emit({ e: 'vote', k: 'hs' }), 0x2a8cff));
  modeBtns.push(makeButton(V(GL.x1 - 0.01, 1.05, bz(845)), V(-1, 0, 0), 'OROSZ RULETT', () => emit({ e: 'vote', k: 'rr' }), 0x2ecc40));
  MAPS.forEach((mp, i) => mapBtns.push(makeButton(V(GL.x1 - 0.01, 1.05, bz(512 + (i - (MAPS.length - 1) / 2) * 480)), V(-1, 0, 0), mp.name, () => emit({ e: 'vote', k: 'm' + i }), 0xffb43d)));
  // orosz rulett al-mód: RANDOM (a revolver véletlenül választ) / KŐ PAPÍR OLLÓ (párbaj a revolverért)
  subBtns.push(makeButton(V(GL.x1 - 0.01, 1.05, bz(272)), V(-1, 0, 0), 'RANDOM', () => emit({ e: 'vote', k: 's0' }), 0x2ecc40));
  subBtns.push(makeButton(V(GL.x1 - 0.01, 1.05, bz(752)), V(-1, 0, 0), 'KŐ PAPÍR OLLÓ', () => emit({ e: 'vote', k: 's1' }), 0xb84dff));
}

// --- játék állapot (mindenkinél ugyanaz; a host dönt) ---
const game = {
  ph: 'idle', mode: null, map: 0, t: 0, votes: {}, mapVotes: {}, tally: { pvp: 0, hs: 0, rr: 0, m: [0], s: [0, 0] }, seat: null, sub: 'rand',
  players: [], seekers: [], alive: [], result: '', startN: 0, seed: 0,
  mine: false, hideT: 0, hp: PVP_HP, frozenAt: null, sendT: 0, hitCool: {},
};
const isAuth = () => net.isHost || !net.connected;
const nameOf = id => id === myIdOr() ? (myName || 'MAJOM') : ((net.remotes.get(id) || {}).n || 'MAJOM');
function tally() {
  const t = { pvp: 0, hs: 0, rr: 0, m: MAPS.map(() => 0), s: [0, 0] };
  for (const v of Object.values(game.votes)) if (t[v] !== undefined) t[v]++;
  for (const v of Object.values(game.mapVotes)) { const i = parseInt(v.slice(1), 10), L_ = v[0] === 'm' ? t.m : v[0] === 's' ? t.s : null; if (L_ && L_[i] !== undefined) L_[i]++; }
  game.tally = t;
}
function broadcastGS() {
  tally();
  sendEv({ e: 'gs', ph: game.ph, mode: game.mode, map: game.map, tm: Math.round(game.t * 10) / 10, tl: game.tally, pl: game.players, sk: game.seekers, al: game.alive, res: game.result, rr: game.mode === 'rr' ? [rr.st, rr.h, Math.round(rr.t * 10) / 10, rr.n, rr.da, rr.db, rr.ga, rr.gb, game.sub] : null });
}
function playersInGL() {
  const out = [];
  getHead(_head); if (inGLArea(_head) && !me.dead) out.push(myIdOr());
  for (const [id, r] of net.remotes) if (!r.d && inGLArea(r.h)) out.push(id);
  return out;
}
function setPhase(ph, t) { game.ph = ph; game.t = t; game.sendT = 0; }
function updateGameAuth(dt) {
  if (!isAuth()) return;
  // kilépett játékosok
  const present = new Set([myIdOr(), ...net.remotes.keys()]);
  if (game.players.some(id => !present.has(id))) {
    game.players = game.players.filter(id => present.has(id)); game.alive = game.alive.filter(id => present.has(id)); game.seekers = game.seekers.filter(id => present.has(id));
  }
  if (game.ph === 'idle') {
    if (playersInGL().length) { game.votes = {}; game.mapVotes = {}; setPhase('vote', MODE_VOTE_T); }
  } else if (game.ph === 'vote') {
    if (game.t <= 0) {
      if (!playersInGL().length) setPhase('idle', 0);
      else {
        tally(); const tl = game.tally;
        const best = Math.max(tl.pvp, tl.hs, tl.rr), opts = ['pvp', 'hs', 'rr'].filter(k => tl[k] === best);
        game.mode = opts[Math.floor(Math.random() * opts.length)];
        // (orosz rulett: pálya helyett az al-módra szavaznak)
        game.mapVotes = {}; setPhase(game.mode === 'rr' ? 'sub' : 'map', MAP_VOTE_T);
      }
    }
  } else if (game.ph === 'sub') {
    if (game.t <= 0) {
      if (!playersInGL().length) setPhase('idle', 0);
      else {
        // orosz rulett: mindenki leül az asztalhoz
        tally(); const ts = game.tally.s, sub = ts[0] === ts[1] ? (Math.random() < 0.5 ? 'rand' : 'rps') : ts[1] > ts[0] ? 'rps' : 'rand';
        const ids = playersInGL().slice(0, RR.N);
        for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
        emit({ e: 'gstart', mode: 'rr', sub, map: 0, players: ids, seekers: [], sf: [], sp: [], ch: [], dur: RR_T });
      }
    }
  } else if (game.ph === 'map') {
    if (game.t <= 0) {
      const ids = playersInGL();
      if (!ids.length) { setPhase('idle', 0); }
      else {
        tally(); let best = 0; game.tally.m.forEach((v, i) => { if (v > game.tally.m[best]) best = i; });
        for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
        // bújócska: egy ember lesz a szörny (véletlen szörny); mindenki véletlen helyre kerül
        const nSeek = game.mode === 'hs' ? 1 : 0;
        const pool = gm.spawns.map((_, k) => k); for (let k = pool.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [pool[k], pool[j]] = [pool[j], pool[k]]; }
        const sp = ids.map((_, k) => pool[k % pool.length]);
        const ch = game.mode === 'pvp' ? sp.map((k, n) => A3(chestSpotNear(gm.spawns[k], n * 3 + 1))) : [];
        emit({ e: 'gstart', mode: game.mode, map: best, players: ids, seekers: ids.slice(0, nSeek), sf: ids.slice(0, nSeek).map(() => 1 + Math.floor(Math.random() * 3)), sp, ch, dur: game.mode === 'hs' ? HS_T : PVP_T });
      }
    }
  } else if (game.ph === 'play') {
    if (game.mode === 'rr') rrAuth(dt);
    let res = null;
    // vége: lejárt az idő, vagy már csak egy ember él (egyedül: ha meghaltál)
    const last = game.alive[0], hs = game.mode === 'hs';
    if (game.startN >= 2 && game.alive.length <= 1) res = !last ? 'DÖNTETLEN' : hs ? (game.seekers.includes(last) ? 'A SZÖRNY NYERT! (' + nameOf(last) + ')' : nameOf(last) + ' TÚLÉLTE!') : nameOf(last) + ' NYERT!';
    else if (!game.alive.length) res = 'VÉGE';
    else if (game.t <= 0) res = hs ? 'LEJÁRT AZ IDŐ - A BÚJÓK NYERTEK!' : 'LEJÁRT AZ IDŐ';
    if (res) emit({ e: 'gend', res });
  } else if (game.ph === 'end') {
    if (game.t <= 0) setPhase('idle', 0);
  }
  game.sendT -= dt;
  if (game.sendT <= 0) { game.sendT = 0.5; broadcastGS(); }
}
function onGameEvent(ev) {
  switch (ev.e) {
    case 'gs':
      if (isAuth()) return;
      game.ph = ev.ph; game.mode = ev.mode; game.map = ev.map; game.t = +ev.tm || 0; game.tally = ev.tl || game.tally;
      game.players = ev.pl || []; game.seekers = ev.sk || []; game.alive = ev.al || []; game.result = ev.res || '';
      if (Array.isArray(ev.rr)) rrApply(ev.rr);
      if (game.mine && game.ph !== 'play') leaveGame('end');
      return;
    case 'vote':
      if (!isAuth()) return;
      if (game.ph === 'vote' && (ev.k === 'pvp' || ev.k === 'hs' || ev.k === 'rr')) game.votes[ev.from] = ev.k;
      else if (game.ph === 'map' && /^m\d+$/.test(ev.k)) game.mapVotes[ev.from] = ev.k;
      else if (game.ph === 'sub' && /^s[01]$/.test(ev.k)) game.mapVotes[ev.from] = ev.k;
      game.sendT = 0;
      return;
    case 'gstart': {
      game.mode = ev.mode; game.sub = ev.sub === 'rps' ? 'rps' : 'rand'; game.map = ev.map; game.players = ev.players.slice(); game.seekers = ev.seekers.slice(); game.alive = ev.players.slice();
      game.startN = ev.players.length; game.result = '';
      if (ev.mode === 'pvp') placeMapChests(ev.ch || []); else hideMapChests();
      setPhase('play', ev.dur);
      const i = ev.players.indexOf(myIdOr());
      if (ev.mode === 'rr') { rrReset(); if (i >= 0 && !me.dead) rrSit(i); return; }
      if (i >= 0 && !me.dead) {
        game.mine = true; game.hp = PVP_HP; game.hitCool = {};
        const seeker = game.seekers.includes(myIdOr());
        game.hideT = game.mode === 'hs' ? HIDE_T : 0;
        teleportTo(mapSpawn(ev.sp ? ev.sp[i] : i * 7), Math.random() * 6.28);
        setForm(seeker ? ((ev.sf && ev.sf[game.seekers.indexOf(myIdOr())]) || 1) : 0);
        game.frozenAt = seeker && game.hideT > 0 ? rig.position.clone() : null;
      }
      return;
    }
    case 'gend':
      game.result = ev.res; setPhase('end', END_SHOW_T); game.players = []; game.seekers = []; game.alive = []; hideMapChests();
      if (game.mine) leaveGame('end');
      return;
    case 'gout':
      game.alive = game.alive.filter(id => id !== ev.from);
      game.sendT = 0;
      return;
    case 'pvpHit': {
      const p = V3(ev.p); bloodBurst(p, 26, 2.2); woundSpray(p, targetAvatar(ev.to), 20);
      if (ev.to === myIdOr() && game.mine && !me.dead) {
        game.hp--; me.flash = Math.max(me.flash, 0.45); for (const h of hands) haptic(h, 1, 90); beep(120, 0.12, 0.07, 'sawtooth');
        if (game.hp <= 0) dieMe('slam');
      }
      return;
    }
    case 'rrPull': onRRPull(ev); return;
    case 'rrBang': onRRBang(ev); return;
    case 'tag':
      if (!game.seekers.includes(ev.to)) game.seekers.push(ev.to);
      if (ev.to === myIdOr() && game.mine) { setForm(1); me.flash = 0.6; for (const h of hands) haptic(h, 1, 200); beep(90, 0.4, 0.08, 'sawtooth'); }
      game.sendT = 0;
      return;
  }
}
function leaveGame(why) {
  game.mine = false; game.frozenAt = null; game.hideT = 0; game.seat = null; rr.hold = null;
  blindFx.visible = false;
  if (me.form !== 0) setForm(0);
  const a = Math.random() * 6.28;
  teleportTo(GL_SPAWN.clone().add(new THREE.Vector3(Math.random() * 1.5, 0, Math.sin(a) * 2.5)), GL_YAW);
}
// --- saját játék: ütés (PVP), megérintés (bújócska), kereső várakozás ---
function updateMyGame(dt) {
  updateRR(dt);
  if (!game.mine || me.dead) return;
  if (game.seat) {
    // a test alja (a törzs alja) az ülőkén legyen, ne lebegjen fölötte (bárhogy ülsz/állsz a valóságban)
    if (game.mode === 'rr' && myMirrorAvatar) {
      const lo = myMirrorAvatar.bottomPos(_v1).y, err = RR.seatY - lo;
      if (Math.abs(err) > 0.12) game.seatAdj = true;
      if (game.seatAdj) { game.seat.y += err * (game.seatSnap ? 1 : Math.min(1, dt * 2)); if (Math.abs(err) < 0.02) game.seatAdj = false; }
      game.seatSnap = false;
    }
    rig.position.copy(game.seat); vel.set(0, 0, 0);
  }
  if (game.hideT > 0) {
    game.hideT -= dt;
    if (game.frozenAt) { rig.position.copy(game.frozenAt); vel.set(0, 0, 0); for (const h of hands) { h.touching = false; } }
    if (game.hideT <= 0) { game.frozenAt = null; beep(200, 0.5, 0.08, 'sawtooth'); beep(100, 0.7, 0.08, 'square'); }
  }
  blindFx.visible = !!game.frozenAt;
  const meSeek = game.seekers.includes(myIdOr());
  for (const h of hands) {
    if (!h.active || armGone(h)) continue;
    for (const [id, r] of net.remotes) {
      if (!r.avatar || r.d || !game.players.includes(id)) continue;
      if (game.mode === 'pvp') {
        if (!game.alive.includes(id) || h.wvel.length() < 2.2) continue;
        const k = h.side + id; if ((game.hitCool[k] || 0) > gameT) continue;
        if (r.avatar.grabTest(h.vis).d < 0.1) { game.hitCool[k] = gameT + 0.45; emit({ e: 'pvpHit', to: id, p: A3(h.vis) }); haptic(h, 1, 60); }
      }
    }
  }
}
// ============================================================
//  OROSZ RULETT: mindenki majom, egy kerek zöld asztalnál ül (max 15 fő), nem mozdulhat (csak a feje / kezei).
//  Minden körben a revolver az asztal közepén megpörög, odacsúszik valakihez és megáll előtte.
//  Megfogás: jobb kéz "previous tool" (markolat) / bal kéz "cutter on/off" (markolat) lenyomva tartva.
//  Lövés: jobb kéz "use active tool" / bal kéz "set cut" (ravasz). Egy lövés körönként.
//  6 töltényűr, 1 golyó (a dob nem pörög újra, így egyre veszélyesebb). A fejedhez tartva magadat lövöd le.
// ============================================================
const RR = { x: 70, z: 40, R: 1.4, seatR: 1.72, top: 0.55, N: 15, W: 9, H: 3.6, seatY: 0.34 };
const RR_T = 20 * 60, RR_SPIN_T = 2.8, RR_SLIDE_T = 0.8, RR_TURN_T = 25, RR_AFTER_T = 2.6;
const RR_DUEL_T = 15, RR_REMATCH_T = 10, RR_DRES_T = 3;   // kő papír olló: mutatás ideje, döntetlen után, eredmény kijelzés
const rr = { st: 'idle', h: null, t: 0, n: 0, ch: 0, bp: 0, hold: null, fired: -1, spin: 0, spinV: 0, from: new THREE.Vector3(), mesh: null, muzzle: null, lastN: -1, aim: null, da: null, db: null, ga: 0, gb: 0, marks: null };
const rrSeatAng = i => (i / RR.N) * Math.PI * 2;
function rrSeatHead(i, out) { const a = rrSeatAng(i); return out.set(RR.x + Math.sin(a) * RR.seatR, 0.3, RR.z + Math.cos(a) * RR.seatR); }
function rrSpot(i, out) { const a = rrSeatAng(i); return out.set(RR.x + Math.sin(a) * (RR.R - 0.2), RR.top + 0.018, RR.z + Math.cos(a) * (RR.R - 0.2)); }
function buildRRRoom() {
  const { x, z, W, H } = RR;
  const wallM = new THREE.MeshLambertMaterial({ map: TX.wallTexture(71) }); wallM.map.repeat.set(3, 1.5);
  const floorM = new THREE.MeshLambertMaterial({ map: TX.floorTexture(72) }); floorM.map.repeat.set(4, 4);
  addBox(W, 0.2, W, x, -0.1, z, floorM);
  addBox(W, 0.2, W, x, H + 0.1, z, M.ceil);
  addBox(W + 0.4, H, 0.2, x, H / 2, z - W / 2 - 0.1, wallM); addBox(W + 0.4, H, 0.2, x, H / 2, z + W / 2 + 0.1, wallM);
  addBox(0.2, H, W, x - W / 2 - 0.1, H / 2, z, wallM); addBox(0.2, H, W, x + W / 2 + 0.1, H / 2, z, wallM);
  // kerek zöld asztal (posztó), fa perem, középső láb
  const felt = new THREE.MeshLambertMaterial({ color: 0x1f7a36 });
  const wood = new THREE.MeshPhongMaterial({ color: 0x5a3216, shininess: 40, specular: 0x332211 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(RR.R, RR.R, 0.05, 48), felt); top.position.set(x, RR.top - 0.025, z); scene.add(top);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(RR.R, 0.045, 10, 64), wood); rim.rotation.x = Math.PI / 2; rim.position.set(x, RR.top - 0.01, z); scene.add(rim);
  const under = new THREE.Mesh(new THREE.CylinderGeometry(RR.R - 0.05, RR.R - 0.15, 0.08, 40), wood); under.position.set(x, RR.top - 0.09, z); scene.add(under);
  addCyl(0.12, RR.top - 0.1, x, (RR.top - 0.1) / 2, z, wood);
  addCyl(0.45, 0.04, x, 0.02, z, wood, 'y', 24);
  // kis zsámolyok a helyeknél
  for (let i = 0; i < RR.N; i++) {
    const a = rrSeatAng(i), sx = x + Math.sin(a) * (RR.seatR + 0.08), sz = z + Math.cos(a) * (RR.seatR + 0.08);
    addCyl(0.035, RR.seatY - 0.05, sx, (RR.seatY - 0.05) / 2, sz, wood, 'y', 10);              // láb
    addCyl(0.2, 0.05, sx, RR.seatY - 0.025, sz, wood, 'y', 18);                                 // ülőlap
    addCyl(0.17, 0.02, sx, RR.seatY + 0.005, sz, new THREE.MeshLambertMaterial({ color: 0x6b1a1a }), 'y', 18);  // párna
  }
  // lámpa az asztal fölött
  addCyl(0.3, 0.05, x, H - 0.9, z, M.dark, 'y', 20); addCyl(0.008, 0.9, x, H - 0.45, z, M.cable);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.27, 20), new THREE.MeshBasicMaterial({ color: 0xfff2c8 })); glow.rotation.x = Math.PI / 2; glow.position.set(x, H - 0.93, z); scene.add(glow);
  const l = addLight(new THREE.PointLight(0xffe7b8, 7, 9, 1.4)); l.position.set(x, H - 1.1, z);
  addSign('OROSZ RULETT', null, 2.6, 0.6, V(x, 2.8, z + W / 2 - 0.01), V(0, 0, -1), '#3ddc5a');
  // a revolver
  rr.mesh = makeRevolver(); rr.mesh.visible = false; scene.add(rr.mesh);
}
function makeRevolver() {
  const g = new THREE.Group();
  const metal = new THREE.MeshPhongMaterial({ color: 0x17191c, shininess: 110, specular: 0x8890a0 });
  const dark = new THREE.MeshPhongMaterial({ color: 0x07080a, shininess: 40, specular: 0x333840 });
  const ivory = new THREE.MeshPhongMaterial({ color: 0xf1efe8, shininess: 70, specular: 0x999999 });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  // (a cső előre (-Z) mutat, fent (+Y) a cső, lent a markolat; az origó a markolat közepe, itt fogja a kéz)
  const BY = 0.062;                                                                                // a cső tengelyének magassága
  // markolat: fehér, kicsit hátra dől, lekerekített alja, sötét érem az oldalán
  const grip = add(new THREE.BoxGeometry(0.03, 0.1, 0.042), ivory, 0, -0.002, 0.012, -0.32);
  add(new THREE.CylinderGeometry(0.015, 0.015, 0.03, 12), ivory, 0, -0.05, 0.03, 0, 0, Math.PI / 2).scale.set(1, 1, 1.35);
  for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.007, 0.007, 0.004, 12), dark, sx * 0.0155, 0.012, 0.006, 0, 0, Math.PI / 2);
  add(new THREE.BoxGeometry(0.032, 0.014, 0.044), metal, 0, 0.046, -0.002, -0.32);                  // a markolat teteje (fém)
  // váz + dob
  add(new THREE.BoxGeometry(0.028, 0.05, 0.07), metal, 0, BY - 0.01, -0.03);
  add(new THREE.CylinderGeometry(0.0215, 0.0215, 0.046, 12), metal, 0, BY - 0.004, -0.043, Math.PI / 2);
  for (let k = 0; k < 6; k++) { const an = k / 6 * Math.PI * 2 + Math.PI / 6; add(new THREE.BoxGeometry(0.006, 0.006, 0.036), dark, Math.cos(an) * 0.02, BY - 0.004 + Math.sin(an) * 0.02, -0.043); }  // hornyok
  // hosszú cső + alatta teli hosszú tok + fölötte szellőzőborda, elöl irányzék
  add(new THREE.CylinderGeometry(0.0095, 0.0095, 0.17, 14), metal, 0, BY, -0.15, Math.PI / 2);
  add(new THREE.BoxGeometry(0.017, 0.017, 0.165), metal, 0, BY - 0.014, -0.148);
  add(new THREE.BoxGeometry(0.007, 0.009, 0.17), metal, 0, BY + 0.012, -0.15);
  for (let k = 0; k < 5; k++) add(new THREE.BoxGeometry(0.0075, 0.005, 0.012), dark, 0, BY + 0.0125, -0.09 - k * 0.028);
  add(new THREE.BoxGeometry(0.004, 0.012, 0.012), metal, 0, BY + 0.019, -0.228);                  // első irányzék
  add(new THREE.BoxGeometry(0.014, 0.006, 0.012), metal, 0, BY + 0.017, 0.0);                     // hátsó irányzék
  add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 12), dark, 0, BY, -0.2365, Math.PI / 2);  // csőtorkolat (lyuk)
  // kakas, sátor, ravasz
  add(new THREE.BoxGeometry(0.009, 0.02, 0.014), metal, 0, BY + 0.012, 0.012, -0.5);
  const guard = add(new THREE.TorusGeometry(0.017, 0.0032, 6, 14, Math.PI), metal, 0, BY - 0.038, -0.03);
  guard.rotation.set(0, Math.PI / 2, Math.PI);
  add(new THREE.BoxGeometry(0.005, 0.018, 0.005), metal, 0, BY - 0.043, -0.026, 0.25);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, BY, -0.24); g.add(muzzle); rr.muzzle = muzzle;
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9 }));
  flash.position.copy(muzzle.position).z -= 0.035; flash.visible = false; g.add(flash); g.userData.flash = flash;
  void grip;
  return g;
}
// hova néz most a cső? (egy élő játékos a játékban, vagy a saját fejed) -> az azonosítója, különben null
const _ra = new THREE.Vector3(), _rb = new THREE.Vector3(), _rh = new THREE.Vector3();
function rrAimTarget(o, d) {
  const me_ = myIdOr();
  if (game.alive.includes(me_)) { getHead(_rh); if (_rh.distanceTo(o) < 0.24) return me_; }   // a fejedhez tartod
  _rb.copy(o).addScaledVector(d, 6);
  let best = 2, who = null;
  for (const id of game.alive) {
    if (id === me_) continue;
    const av = targetAvatar(id);
    const sph = av ? av.bodySpheres().map(s => ({ c: s.c, r: s.r + 0.03 })) : [];
    if (targetHeadPos(id, _ra)) sph.push({ c: _ra.clone(), r: 0.19 });
    for (const sp of sph) { const t = segSphere(o, _rb, sp.c, sp.r); if (t >= 0 && t < best) { best = t; who = id; } }
  }
  return who;
}
function rrReset() { rr.da = rr.db = null; rr.ga = rr.gb = 0; rr.st = 'spin'; rr.h = null; rr.t = RR_SPIN_T; rr.n = 0; rr.ch = 0; rr.bp = Math.floor(Math.random() * 6); rr.hold = null; rr.fired = -1; rr.spinV = 14; rr.lastN = -1; }
function rrSit(i) {
  rrSeatHead(i, _v1);
  teleportTo(_v1, rrSeatAng(i));
  game.mine = true; game.hideT = 0; game.frozenAt = null; game.hp = PVP_HP;
  if (me.form !== 0) setForm(0);
  game.seat = rig.position.clone(); game.seatAdj = true; game.seatSnap = true;
  for (const h of hands) { h.touching = false; }
}
function rrApply(a) {
  const [st, h, t, n, da, db, ga, gb, sub] = a;
  rr.da = da || null; rr.db = db || null; rr.ga = ga | 0; rr.gb = gb | 0; if (sub) game.sub = sub;
  if (n !== rr.n || st !== rr.st) { if (st === 'spin' && rr.st !== 'spin') rr.spinV = 14; }
  rr.st = st; rr.h = h; rr.t = +t || 0; rr.n = n | 0;
}
// host: a kör menete
function rrAuth(dt) {
  rr.t -= dt;
  const alive = game.alive;
  if (!alive.length) return;
  const give = id => { rr.h = id; rr.st = 'slide'; rr.t = RR_SLIDE_T; rr.n++; game.sendT = 0; };
  if (rr.st === 'spin' && rr.t <= 0) {
    if (game.sub === 'rps' && alive.length >= 2) {
      // két véletlen játékos kő papír ollózik a revolverért
      const i = Math.floor(Math.random() * alive.length); let j = Math.floor(Math.random() * (alive.length - 1)); if (j >= i) j++;
      rr.da = alive[i]; rr.db = alive[j]; rr.ga = rr.gb = 0; rr.h = null; rr.st = 'duel'; rr.t = RR_DUEL_T; game.sendT = 0;
    } else give(alive[Math.floor(Math.random() * alive.length)]);
  }
  else if (rr.st === 'duel') {
    const aIn = alive.includes(rr.da), bIn = alive.includes(rr.db);
    if (!aIn || !bIn) { if (aIn || bIn) give(aIn ? rr.da : rr.db); else { rr.st = 'spin'; rr.t = RR_SPIN_T; game.sendT = 0; } }
    else if (rr.t <= 0) {
      rr.ga = rpsOf(rr.da); rr.gb = rpsOf(rr.db);
      const w = rpsWinner(rr.ga, rr.gb);
      rr.h = w === 1 ? rr.da : w === 2 ? rr.db : (!rr.ga && !rr.gb ? (Math.random() < 0.5 ? rr.da : rr.db) : null);   // senki nem mutat semmit: véletlen
      rr.st = 'dres'; rr.t = RR_DRES_T; game.sendT = 0;
    }
  }
  else if (rr.st === 'dres' && rr.t <= 0) {
    if (rr.h && alive.includes(rr.h)) give(rr.h);
    else { rr.h = null; rr.ga = rr.gb = 0; rr.st = 'duel'; rr.t = RR_REMATCH_T; game.sendT = 0; }      // döntetlen: újra
  }
  else if (rr.st === 'slide' && rr.t <= 0) { rr.st = 'turn'; rr.t = RR_TURN_T; game.sendT = 0; }
  else if (rr.st === 'turn' && (rr.t <= 0 || !alive.includes(rr.h))) { rr.st = 'spin'; rr.t = RR_SPIN_T; rr.spinV = 14; game.sendT = 0; }
  else if (rr.st === 'after' && rr.t <= 0) { rr.st = 'spin'; rr.t = RR_SPIN_T; rr.spinV = 14; game.sendT = 0; }
}
// host: valaki meghúzta a ravaszt -> eldönti, elsül-e, és kit talál
function onRRPull(ev) {
  if (!isAuth() || game.mode !== 'rr' || rr.st !== 'turn' || ev.from !== rr.h) return;
  const target = typeof ev.tg === 'string' && game.alive.includes(ev.tg) ? ev.tg : null;
  if (!target) return;                       // nem játékosra néz a cső: nem sül el, és nem is kattan
  // RANDOM mód: 6 töltényűr, 1 golyó; KŐ PAPÍR OLLÓ: nincs fixen betöltve, minden lövés 50%
  const bang = game.sub === 'rps' ? Math.random() < 0.5 : rr.ch === rr.bp;
  rr.ch++;
  if (bang || game.sub === 'rps') { if (bang) rr.ch = 0; rr.bp = Math.floor(Math.random() * 6); }
  rr.st = 'after'; rr.t = RR_AFTER_T; game.sendT = 0;
  emit({ e: 'rrBang', b: bang ? 1 : 0, v: bang ? target : null, o: ev.o, d: ev.d, by: ev.from });
}
function onRRBang(ev) {
  const o = V3(ev.o), d = V3(ev.d).normalize();
  if (rr.mesh) { rr.mesh.userData.flash.visible = !!ev.b; rr.flashT = 0.08; }
  if (ev.b) {
    // revolver dörrenés: a 4 hang közül egy véletlen
    if (!playSound('rev', o, 2.4)) beep(160, 0.25, 0.12, 'sawtooth');
    if (ev.v) {
      const hp = new THREE.Vector3(); if (targetHeadPos(ev.v, hp)) { bloodBurst(hp, 60, 3); bloodJet(hp, d, 50, 3.2, 0.3); }
      if (ev.v === myIdOr() && !me.dead) dieMe('s');
    }
  } else { beep(2400, 0.02, 0.09, 'square'); beep(1300, 0.04, 0.06, 'square'); }
  if (ev.by === myIdOr() && rr.hold) haptic(rr.hold, ev.b ? 1 : 0.4, ev.b ? 160 : 40);
}
// mindenkinél: a revolver helye, megfogás, lövés
const _rq = new THREE.Quaternion(), _rp = new THREE.Vector3(), _rs = new THREE.Vector3(), _rd = new THREE.Vector3();
function rrHolderSeat() { return game.players.indexOf(rr.h); }
function updateRR(dt) {
  const on = game.mode === 'rr' && game.ph === 'play' && rr.mesh;
  if (!on) { if (rr.mesh) rr.mesh.visible = false; rr.hold = null; return; }
  if (!isAuth()) rr.t -= dt;
  const m = rr.mesh; m.visible = true;
  if (rr.flashT > 0) { rr.flashT -= dt; if (rr.flashT <= 0) m.userData.flash.visible = false; }
  const seat = rrHolderSeat();
  const mineTurn = rr.h === myIdOr() && !me.dead && game.seat && (rr.st === 'turn' || rr.st === 'after');
  if (!mineTurn) rr.hold = null;
  updateRPSMarks(dt);
  if (rr.st === 'spin' || rr.st === 'duel' || rr.st === 'dres' || seat < 0) {
    // pörög az asztal közepén (lassul)
    rr.spinV = Math.max(2.5, rr.spinV * Math.exp(-0.5 * dt)); rr.spin += rr.spinV * dt;
    m.position.set(RR.x, RR.top + 0.018, RR.z); m.quaternion.setFromAxisAngle(_YAX, rr.spin);
    m.rotateZ(Math.PI / 2);   // az oldalán fekszik
    rr.from.copy(m.position);
    return;
  }
  rrSpot(seat, _rs);
  const faceA = rrSeatAng(seat) + Math.PI / 2;   // oldalra fordítva fekszik a játékos előtt
  if (rr.st === 'slide') {
    const k = 1 - Math.max(0, rr.t) / RR_SLIDE_T, e = 1 - Math.pow(1 - k, 3);
    m.position.lerpVectors(rr.from, _rs, e);
    m.quaternion.setFromAxisAngle(_YAX, rr.spin + (faceA - rr.spin) * e); m.rotateZ(Math.PI / 2);
    return;
  }
  // a soros játékos: megfogás (markolat lenyomva tartva a revolver közelében), elengedés, lövés (ravasz)
  if (mineTurn) {
    if (desk.on) rr.hold = desk.gun ? handBySide('right') : null;
    else if (rr.hold && !rr.hold.gripBtn) rr.hold = null;
    if (!rr.hold && !desk.on) for (const h of hands) {
      if (!h.active || !h.gripBtn || armGone(h)) continue;
      if (h.vis.distanceTo(_rs) < 0.2) { rr.hold = h; haptic(h, 0.6, 50); beep(400, 0.04, 0.04, 'square'); break; }
    }
    rr.aim = null;
    if (rr.hold) {
      // a revolver a kézben: a markolat a kézben, a cső a kontroller célzó iránya
      m.position.copy(rr.hold.vis);
      if (desk.on && desk.self) { getHead(_rh); _ra.subVectors(_rh, m.position).normalize(); m.quaternion.setFromUnitVectors(_rb.set(0, 0, -1), _ra); }   // F: a fejedre
      else if (desk.on) {
        // PC: a cső a célkereszt felé (a nézésed közepén lévő játékos feje felé, különben 6 m-re előre)
        const hd = getHead(new THREE.Vector3()), dir = camera.getWorldDirection(new THREE.Vector3());
        const tg = rrAimTarget(hd.clone().addScaledVector(dir, 0.3), dir.clone()), pt = new THREE.Vector3();
        if (!(tg && targetHeadPos(tg, pt))) pt.copy(hd).addScaledVector(dir, 6);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), pt.sub(m.position).normalize());
      }
      else rr.hold.ray.getWorldQuaternion(m.quaternion);
      m.updateMatrixWorld(true);
      rr.muzzle.getWorldPosition(_rp); _rd.set(0, 0, -1).applyQuaternion(m.quaternion);
      rr.aim = rrAimTarget(_rp, _rd);
    }
    if (rr.hold && rr.hold.trigDown && rr.st === 'turn' && rr.fired !== rr.n) {
      if (rr.aim) { rr.fired = rr.n; emit({ e: 'rrPull', o: A3(_rp), d: A3(_rd), tg: rr.aim }); }
      else haptic(rr.hold, 0.15, 25);      // nem játékosra néz: nem lehet lőni
    }
  }
  // a revolver helye: a fogó kézben, vagy az asztalon a játékos előtt
  let hp = null, hq = null;
  if (rr.h === myIdOr() && rr.hold) { m.updateMatrixWorld(true); return; }
  { const r = net.remotes.get(rr.h); if (r && !r.d && r.rv) { hp = r.rv === 1 ? r.l : r.r; hq = r.rvq || (r.rv === 1 ? r.lq : r.rq); } }
  if (hp && hq) { m.position.copy(hp); m.quaternion.copy(hq); }
  else { m.position.copy(_rs); m.quaternion.setFromAxisAngle(_YAX, faceA); m.rotateZ(Math.PI / 2); }
  m.updateMatrixWorld(true);
}
// kő papír olló: kézjel a magasabban tartott kézből. 1 = KŐ (minden ujj behúzva), 2 = PAPÍR (egy sem),
// 3 = OLLÓ (pontosan egy ujj behúzva), 0 = semmi érvényes. Ujjak: hüvelyk (A/X), mutató (ravasz), a többi (markolat).
const RPS_NAME = ['SEMMI', 'KŐ', 'PAPÍR', 'OLLÓ'];
function myRPS() {
  if (desk.on) return desk.rps || 0;
  let h = null; for (const x of hands) if (x.active && !armGone(x) && (!h || x.vis.y > h.vis.y)) h = x;
  if (!h) return 0;
  const n = h.fing.filter(v => v > 0.6).length;
  return n === 3 ? 1 : n === 0 ? 2 : n === 1 ? 3 : 0;
}
function rpsOf(id) { if (id === myIdOr()) return myRPS(); const r = net.remotes.get(id); return r ? (r.g | 0) : 0; }
function rpsWinner(a, b) {               // 1: az első nyert, 2: a második, 0: döntetlen
  if (a === b) return 0; if (!a) return 2; if (!b) return 1;
  return (a === 1 && b === 3) || (a === 2 && b === 1) || (a === 3 && b === 2) ? 1 : 2;
}
// nyilak a két párbajozó feje fölött + felirat (visszaszámlálás, majd mit mutattak)
function makeRPSMark() {
  const g = new THREE.Group();
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 14), new THREE.MeshBasicMaterial({ color: 0xff3030 }));
  arrow.rotation.x = Math.PI; g.add(arrow);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 10), arrow.material); shaft.position.y = 0.2; g.add(shaft);
  const c = document.createElement('canvas'); c.width = 256; c.height = 80;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.156), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false }));
  lab.position.y = 0.48; lab.renderOrder = 999; g.add(lab);
  g.visible = false; scene.add(g);
  return { g, arrow, lab, c, tex, txt: '' };
}
function setMarkText(mk, txt, col) {
  if (mk.txt === txt + col) return; mk.txt = txt + col;
  const g = mk.c.getContext('2d'); g.clearRect(0, 0, 256, 80);
  g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(0, 0, 256, 80);
  g.fillStyle = col; g.font = 'bold ' + (txt.length > 9 ? 34 : 46) + 'px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 128, 42);
  mk.tex.needsUpdate = true;
}
const _mh = new THREE.Vector3(), _mc = new THREE.Vector3();
function updateRPSMarks(dt) {
  if (!rr.marks) rr.marks = [makeRPSMark(), makeRPSMark()];
  const on = game.mode === 'rr' && game.ph === 'play' && (rr.st === 'duel' || rr.st === 'dres');
  camera.getWorldPosition(_mc);
  [rr.da, rr.db].forEach((id, k) => {
    const mk = rr.marks[k];
    mk.g.visible = on && !!id && !!targetHeadPos(id, _mh);
    if (!mk.g.visible) return;
    if (id === myIdOr()) _mh.y -= 0.12;     // a saját nyilad kicsit lejjebb, hogy lásd
    mk.g.position.copy(_mh); mk.g.position.y += 0.42 + Math.sin(gameT * 5 + k) * 0.04;
    mk.arrow.rotation.y += dt * 3;
    mk.lab.lookAt(_mc);
    if (rr.st === 'duel') setMarkText(mk, 'KŐ PAPÍR OLLÓ ' + Math.max(0, Math.ceil(rr.t)), '#ffe14a');
    else { const gg = k ? rr.gb : rr.ga; setMarkText(mk, RPS_NAME[gg] + (rr.h === id ? ' NYERT' : ''), rr.h === id ? '#6dff8a' : rr.h ? '#ff6a5a' : '#ffe14a'); }
  });
}
function rrHudText() {
  if (!game.alive.includes(myIdOr())) return 'OROSZ RULETT';
  if (rr.st === 'duel') {
    const sec = Math.max(0, Math.ceil(rr.t));
    if (rr.da === myIdOr() || rr.db === myIdOr()) return (desk.on ? '1/2/3: ' : 'MUTASD! ') + RPS_NAME[myRPS()] + ' ' + sec;
    return 'PÁRBAJ: ' + nameOf(rr.da) + ' - ' + nameOf(rr.db) + ' ' + sec;
  }
  if (rr.st === 'dres') return rr.h ? 'A REVOLVER: ' + nameOf(rr.h) : 'DÖNTETLEN - ÚJRA!';
  if (rr.st === 'spin') return 'PÖRÖG A REVOLVER...';
  if (rr.h === myIdOr()) {
    if (rr.st === 'turn') return (rr.hold ? (rr.aim ? (desk.on ? 'LŐJ! (BAL KLIKK) ' : 'LŐJ! (RAVASZ) ') : 'CÉLOZZ VALAKIRE! ') : (desk.on ? 'TE JÖSSZ! (X) ' : 'TE JÖSSZ! FOGD MEG ')) + Math.max(0, Math.ceil(rr.t));
    return 'TE JÖTTÉL';
  }
  return 'MOST: ' + nameOf(rr.h);
}

// ============================================================
//  SPECTATOR: a gépek "SPECTATOR" menüjében a monitoron élő kép a futó játékról, és a hangja is onnan szól.
//  PVP: egy véletlen élő játékos szeme (ha meghal, másik), BÚJÓCSKA: a szörny szeme, OROSZ RULETT: a szoba sarka.
// ============================================================
const _sh = new THREE.Vector3();
function specEar(pos, maxD = 30) {          // -1: nem a nézett játék hangja; különben hangerő szorzó (0..1)
  getHead(_sh); if (pos.distanceTo(_sh) < 7) return -1;      // a közeledben (a lobbyban) szóló hang marad a helyén
  const d = pos.distanceTo(spec.cam.position);
  if (d > maxD) return -1;
  return maxD === 30 ? Math.min(1, 1.6 / Math.max(1.6, d)) : Math.max(0, 1 - d / maxD);
}
function specCandidates() {
  const out = game.alive.filter(id => id !== myIdOr() && net.remotes.has(id));
  if (game.mode === 'hs') out.sort((a, b) => (game.seekers.includes(b) ? 1 : 0) - (game.seekers.includes(a) ? 1 : 0));
  return out;
}
function specNext(dir) {
  const c = specCandidates(); if (!c.length) return;
  const i = c.indexOf(spec.target); spec.target = c[((i < 0 ? 0 : i + dir) % c.length + c.length) % c.length];
}
function updateSpec(dt) {
  spec.on = false;
  if (pc.menu === 3 && game.ph === 'play' && !me.dead && !game.alive.includes(myIdOr())) {
    getHead(_sh); let best = 3.2;
    for (const p of monSpots) { const d = p.distanceTo(_sh); if (d < best) { best = d; spec.scr.copy(p); spec.on = true; } }
  }
  scrMat.map = spec.on ? spec.rt.texture : scrTex;
  specLabelMat.visible = spec.on;
  if (!spec.on) { spec.target = null; return; }
  let label;
  if (game.mode === 'rr') {
    spec.target = null;
    spec.cam.position.set(RR.x - RR.W / 2 + 0.45, 2.9, RR.z - RR.W / 2 + 0.45); spec.cam.lookAt(RR.x, 0.35, RR.z);
    label = 'OROSZ RULETT  ' + (rr.st === 'duel' || rr.st === 'dres' ? 'PÁRBAJ: ' + nameOf(rr.da) + ' - ' + nameOf(rr.db) : rr.st === 'spin' || !rr.h ? 'PÖRÖG A REVOLVER...' : 'MOST: ' + nameOf(rr.h));
  } else {
    const c = specCandidates();
    if (!c.includes(spec.target)) spec.target = !c.length ? null : game.mode === 'hs' ? c[0] : c[Math.floor(Math.random() * c.length)];
    const r = spec.target && net.remotes.get(spec.target);
    if (r) { spec.cam.position.copy(r.h); spec.cam.quaternion.copy(r.q); spec.cam.translateZ(-0.06); label = 'NÉZED: ' + r.n + (game.seekers.includes(spec.target) ? ' (SZÖRNY)' : ''); }
    else label = 'NINCS KIT NÉZNI';
  }
  const fov = game.mode === 'rr' ? 48 : 80; if (spec.cam.fov !== fov) { spec.cam.fov = fov; spec.cam.updateProjectionMatrix(); }
  spec.cam.updateMatrixWorld();
  spec.labelT -= dt;
  if (label !== spec.label || spec.labelT <= 0) {
    spec.label = label; spec.labelT = 1;
    const g = specLabelCanvas.getContext('2d'); g.clearRect(0, 0, 512, 48);
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(0, 0, 512, 48);
    g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(22, 24, 8, 0, 7); g.fill();
    g.font = 'bold 20px monospace'; g.textBaseline = 'middle'; g.fillText('ÉLŐ', 36, 25);
    g.fillStyle = '#6dff8a'; g.textAlign = 'center'; g.font = (label.length > 28 ? 'bold 20px' : 'bold 26px') + ' monospace'; g.fillText(label, 280, 25); g.textAlign = 'left';
    specLabelTex.needsUpdate = true;
  }
}
function renderSpec() {
  if (!spec.on) return;
  if (++spec.frame % 2) return;                // minden második képkocka elég
  const r = spec.target && net.remotes.get(spec.target);
  const hide = r ? [r.avatar && r.avatar.root, r.tag].filter(Boolean) : [];
  const vis = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; });
  const inMap = game.mode !== 'rr', mapV = gm.group.visible; if (inMap) gm.group.visible = true;
  const fog = scene.fog, fc = fog.color.clone(), fn = fog.near, ff = fog.far, bg = scene.background.clone();
  const F = inMap ? MAP_FOG : LOBBY_FOG; fog.color.copy(F.c); fog.near = F.n; fog.far = F.f; scene.background.copy(F.c);
  scrMat.map = scrTex;                          // (a monitor ne a saját képét rajzolja)
  const xr = renderer.xr.enabled; renderer.xr.enabled = false;
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(spec.rt); renderer.clear(); renderer.render(scene, spec.cam); renderer.setRenderTarget(prev);
  renderer.xr.enabled = xr;
  scrMat.map = spec.rt.texture;
  fog.color.copy(fc); fog.near = fn; fog.far = ff; scene.background.copy(bg); gm.group.visible = mapV;
  hide.forEach((o, i) => { o.visible = vis[i]; });
}

// --- kijelzők: szavazó fal + saját HUD ---
function drawBoard() {
  const g = boardCanvas.getContext('2d'), Wd = BOARD_W, Hd = BOARD_H;
  g.fillStyle = '#10140f'; g.fillRect(0, 0, Wd, Hd);
  g.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < Hd; y += 4) g.fillRect(0, y, Wd, 2);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const sec = Math.max(0, Math.ceil(game.t));
  const boxF = (x, y, w, h, title, n, col) => {
    g.strokeStyle = col; g.lineWidth = 8; g.strokeRect(x, y, w, h);
    g.fillStyle = col; g.font = 'bold 64px monospace'; g.fillText(title, x + w / 2, y + h * 0.38);
    g.font = 'bold 40px monospace'; g.fillStyle = '#e8ffe0'; g.fillText(n + ' SZAVAZAT', x + w / 2, y + h * 0.75);
  };
  if (game.ph === 'vote' || game.ph === 'idle') {
    g.fillStyle = '#ffb43d'; g.font = 'bold 54px monospace'; g.fillText('SZAVAZZ: MIT JÁTSSZUNK?', Wd / 2, 60);
    boxF(24, 120, 310, 280, 'PVP', game.tally.pvp, '#ff4a3a');
    boxF(357, 120, 310, 280, 'BÚJÓCSKA', game.tally.hs, '#4aa8ff');
    boxF(690, 120, 310, 280, 'OROSZ', game.tally.rr, '#3ddc5a');
    g.fillStyle = '#3ddc5a'; g.font = 'bold 64px monospace'; g.fillText('RULETT', 845, 120 + 280 * 0.38 + 62);
    g.fillStyle = '#e8ffe0'; g.font = 'bold 46px monospace';
    g.fillText(game.ph === 'idle' ? 'VÁRAKOZÁS JÁTÉKOSOKRA...' : 'MÉG ' + sec + ' MP   (NYOMD MEG A GOMBOT LENT)', Wd / 2, 470);
  } else if (game.ph === 'map') {
    g.fillStyle = '#ffb43d'; g.font = 'bold 54px monospace'; g.fillText('JÁTÉK: ' + (game.mode === 'pvp' ? 'PVP' : 'HIDE AND SEEK'), Wd / 2, 60);
    g.fillStyle = '#e8ffe0'; g.font = 'bold 44px monospace'; g.fillText('SZAVAZZ PÁLYÁT:', Wd / 2, 130);
    MAPS.forEach((mp, i) => boxF(Wd / 2 - 230 + (i - (MAPS.length - 1) / 2) * 480, 170, 460, 240, mp.name, game.tally.m[i] || 0, '#ffb43d'));
    g.fillStyle = '#e8ffe0'; g.font = 'bold 46px monospace'; g.fillText('INDULÁS ' + sec + ' MP MÚLVA', Wd / 2, 470);
  } else if (game.ph === 'sub') {
    g.fillStyle = '#3ddc5a'; g.font = 'bold 54px monospace'; g.fillText('JÁTÉK: OROSZ RULETT', Wd / 2, 60);
    g.fillStyle = '#e8ffe0'; g.font = 'bold 44px monospace'; g.fillText('MILYEN LEGYEN?', Wd / 2, 130);
    boxF(42, 170, 460, 240, 'RANDOM', game.tally.s[0] || 0, '#3ddc5a');
    g.strokeStyle = '#c77dff'; g.lineWidth = 8; g.strokeRect(522, 170, 460, 240);
    g.fillStyle = '#c77dff'; g.font = 'bold 58px monospace'; g.fillText('KŐ PAPÍR', 752, 228); g.fillText('OLLÓ', 752, 292);
    g.font = 'bold 40px monospace'; g.fillStyle = '#e8ffe0'; g.fillText((game.tally.s[1] || 0) + ' SZAVAZAT', 752, 372);
    g.fillStyle = '#e8ffe0'; g.font = 'bold 46px monospace'; g.fillText('INDULÁS ' + sec + ' MP MÚLVA', Wd / 2, 470);
  } else if (game.ph === 'end') {
    g.fillStyle = '#ffb43d'; g.font = 'bold 60px monospace'; g.fillText('JÁTÉK VÉGE', Wd / 2, 140);
    g.fillStyle = '#e8ffe0'; g.font = 'bold 70px monospace'; g.fillText(game.result || '', Wd / 2, 290);
    g.font = 'bold 40px monospace'; g.fillText('ÚJ SZAVAZÁS ' + sec + ' MP MÚLVA', Wd / 2, 450);
  }
  boardTex.needsUpdate = true;
}
const hudCanvas = document.createElement('canvas'); hudCanvas.width = 512; hudCanvas.height = 128;
const hudTex = new THREE.CanvasTexture(hudCanvas); hudTex.colorSpace = THREE.SRGBColorSpace;
const hud = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.06), new THREE.MeshBasicMaterial({ map: hudTex, transparent: true, depthTest: false }));
hud.position.set(0, -0.11, -0.4); hud.renderOrder = 1001; hud.visible = false; camera.add(hud);
const blindFx = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide, depthTest: false }));
blindFx.renderOrder = 1000; blindFx.visible = false; camera.add(blindFx);
function drawHud() {
  hud.visible = game.mine && game.ph === 'play';
  if (game.mode === 'rr' && hud.visible) boardT = Math.min(boardT, 0.1);
  if (!hud.visible) return;
  const g = hudCanvas.getContext('2d'); g.clearRect(0, 0, 512, 128);
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, 512, 128);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 44px monospace';
  const tm = Math.max(0, Math.ceil(game.mode === 'hs' && game.hideT > 0 ? game.hideT : game.t - (game.mode === 'hs' && game.hideT <= 0 ? 0 : 0)));
  const mmss = Math.floor(tm / 60) + ':' + String(tm % 60).padStart(2, '0');
  let txt;
  if (game.mode === 'rr') txt = rrHudText();
  else if (game.mode === 'pvp') txt = 'PVP  ÉLET: ' + game.hp + '  ' + mmss;
  else if (game.seekers.includes(myIdOr())) txt = game.hideT > 0 ? 'SZÖRNY - VÁRJ ' + Math.ceil(game.hideT) : 'SZÖRNY  ' + mmss;
  else txt = (game.hideT > 0 ? 'BÚJJ EL! ' + Math.ceil(game.hideT) : 'BÚJÓ  ' + mmss);
  g.fillStyle = game.mode === 'pvp' ? '#ff6a5a' : game.mode === 'rr' ? '#6dff8a' : '#7fc4ff'; g.font = txt.length > 20 ? 'bold 34px monospace' : g.font; g.fillText(txt, 256, 64);
  hudTex.needsUpdate = true;
}
let boardT = 0;
function updateGameLobby(dt) {
  if (game.t > 0) game.t -= dt;
  updateGameAuth(dt);
  updateMyGame(dt);
  updatePortals(dt);
  // játék közben a falon nincs semmi
  const show = game.ph !== 'play';
  board.visible = show;
  for (const b of modeBtns) b.g.visible = game.ph === 'vote';
  for (const b of mapBtns) b.g.visible = game.ph === 'map';
  for (const b of subBtns) b.g.visible = game.ph === 'sub';
  boardT -= dt;
  if (boardT <= 0) { boardT = 0.25; if (show) drawBoard(); drawHud(); }
  gm.update(dt);
  // a pályán sötétebb, sűrűbb köd (komor, félelmetes hangulat)
  { const inM = inMapArea(rig.position), fc = inM ? MAP_FOG : LOBBY_FOG; scene.fog.color.lerp(fc.c, Math.min(1, dt * 3)); scene.fog.near += (fc.n - scene.fog.near) * Math.min(1, dt * 3); scene.fog.far += (fc.f - scene.fog.far) * Math.min(1, dt * 3); scene.background.copy(scene.fog.color); }
}

makeDoor(lobbyDoorGroup, box3(7.86, 0, -1.45, 8.2, 3.3, 1.45), 3.3).lights = doorLights; // doors[0] = lobby ajtó
buildRooms();                                                                              // doors[1] = SAND BOX ajtó
buildSandboxChest();
buildMapChests();
buildGameLobby();
buildRRRoom();

// ============================================================
//  FŐ CIKLUS
// ============================================================
const clock = new THREE.Clock();
let screenT = 0, time = 0, gameT = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  time += dt;
  const inXR = renderer.xr.isPresenting;
  if (!inXR && !desk.on) return; // VR-ban vagy PC módban fut a játék
  if (!inXR) updateDesk(dt);

  stepGame(dt, true);
  renderSpec();
  renderer.render(scene, camera);
});

function stepGame(dt, inXR) {
  gameT += dt;
  // ütközők: ahol vagy (pálya vagy lobby)
  { getHead(_head); const inMap = inMapArea(_head); colliders = inMap ? mapColliders : lobbyColliders; gm.group.visible = inMap; }
  for (const h of hands) readButtons(h);
  if (!me.dead) {
    snapTurn();
    checkGrabbedMe(dt);
    if (me.grabbed) followGrabber(dt);
    physicsStep(dt, inXR);
    if (me.thrownT > 0) me.thrownT -= dt;
    if (me.slam) { me.slam = false; dieMe('slam'); }
    // letépett kar: elvérzel
    if (me.bleedT > 0) { me.bleedT -= dt; if (me.bleedT <= 0) dieMe('bleed'); }
  }
  rig.updateMatrixWorld(true);
  // a SAND BOX ajtaján kilépve visszaváltozol majommá (a szobakód marad)
  {
    getHead(_head);
    const inSB = _head.x > 8.2 && _head.x < 20.4 && _head.z > 3.2 && _head.z < 15.5;
    if (me.wasInSB && !inSB && me.pillHand && me.pillFrom === 0) { me.pillHand = null; heldPill.visible = false; emit({ e: 'pillBack', ci: 0 }); }
    if (me.wasInSB && !inSB && me.form !== 0 && !me.dead) {
      for (const h of hands) { if (h.grab) releaseGrab(h, false); if (h.piece) releasePiece(h); }
      setForm(0); me.flash = 0.4; beep(300, 0.2, 0.06, 'sine'); beep(450, 0.25, 0.05, 'sine');
    }
    me.wasInSB = inSB;
  }

  // saját kezek + karakter
  const haveAvatar = !!myFPAvatar;
  for (const h of hands) {
    readFingers(h, dt);
    h.mesh.visible = !haveAvatar && h.active && !me.dead;
    h.mesh.position.copy(h.phys);
    // a kéz sebessége a világban (eldobáshoz)
    _v1.subVectors(h.vis, h.prevVis).divideScalar(Math.max(dt, 1e-3));
    h.wvel.lerp(_v1, 0.5); h.prevVis.copy(h.vis);
  }
  if (haveAvatar) {
    myFPAvatar.root.visible = !me.dead; myMirrorAvatar.root.visible = !me.dead;
    getHead(_head); camera.getWorldQuaternion(_hq);
    const L = handBySide('left'), R = handBySide('right');
    const lp = L.active ? { p: L.vis, q: L.gq, f: L.fing } : null;
    const rp = R.active ? { p: R.vis, q: R.gq, f: R.fing } : null;
    myMirrorAvatar.update(_head, _hq, lp, rp, dt);
    myFPAvatar.update(_head, _hq, lp, rp, dt);
    if (!me.dead) bleedFx(myMirrorAvatar, dt);
    // a törzs alja a fejhez képest (ehhez igazodik a test ütköző)
    myFPAvatar.bottomPos(_v1).sub(_head);
    _v1.y = Math.min(-0.3, Math.max(-1.4, _v1.y));
    const hl = Math.hypot(_v1.x, _v1.z); if (hl > 0.3) { _v1.x *= 0.3 / hl; _v1.z *= 0.3 / hl; }
    bodyOff.lerp(_v1, 0.3);
  }
  getHead(_head); myTag.position.copy(_head); myTag.position.y += NAME_TAG_UP;
  myTag.visible = !me.dead;

  if (!me.dead) {
    checkKeyTouches();
    updateButtons(dt);
    updateChest(dt);
    updateClaws();
    updateMonsterHands(dt);
    updateStrikes(dt);
  }
  updateKO(dt);
  updatePill();
  updateDeath(dt);
  for (const k of keys) {
    if (k.pressT > 0) { k.pressT -= dt; k.mesh.position.y = k.baseY - 0.012; } else k.mesh.position.y = k.baseY;
  }
  for (const a of animated) a.update(dt, time);
  updateDoors(dt);

  updateRemotes(dt);
  updateVoice(dt);
  { const c = colliders; colliders = lobbyColliders; updateNPCs(dt); colliders = c; }
  updateGameLobby(dt);
  updateSpec(dt);
  updateProjectiles(dt);
  updateGore(dt);
  updateBlood(dt);

  screenT += dt;
  if (screenDirty || screenT > 0.5) { drawScreen(); screenDirty = false; screenT = 0; }
}

// teszteléshez (konzolból)
window.__lab = {
  net, rig, vel, pressKey, hands, camera, mirror, scene, physicsStep, checkKeyTouches, pc, joinRoom, drawScreen, netTick, updateRemotes,
  avatar: () => myMirrorAvatar, fpAvatar: () => myFPAvatar, stepGame, me, npcs, chest, doors, emit, setForm, dieMe, bodyOff, gore, blood, buttons,
  killNPC, spawnGore, renderer, colliders, projectiles, onHit, splats, pools, holderOf, applyRemote, voice,
  game, gm, teleportTo, portals, chests, setForm, GL_SPAWN, ANTE_SPAWN, lobbyColliders, mapColliders, mapSpawn, keys, rr, RR, koState, gameT: () => gameT, npcById, floorBelow, spec, updateSpec, renderSpec, monSpots, heldPill, rrAimTarget, myRPS, rpsWinner, drawBoard, desk, updateDesk, startPC, autoJoin, deskTear, deskHop, deskGun, deskUse, deskPill, deskRMB,
};
