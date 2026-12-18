// ============================================================
//  LAB LOBBY VR  –  kézzel mozgós VR lobby (WebXR + three.js)
// ============================================================
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadAvatarModel, createAvatar, avatarReady, modelInfo, PART_BIT } from './avatar.js?v=77';
import * as TX from './textures.js?v=77';
import { buildLabMap } from './labmap.js?v=77';
import { FLASH, patchFlash, patchFlashTree, fixCoplanar } from './mapkit.js?v=77';
import { buildSchoolMap } from './schoolmap.js?v=77';
import { HATS, HAT_BY_KEY, HAT_R, makeHat, hatThumbs } from './hats.js?v=77';
import * as E8 from './items.js?v=77';
import { makeSounds, pickTone } from './sounds.js?v=77';

// ---------------- beállítások ----------------
const GAME_VERSION = 'v77 – VR + PC';
const BUILD = 77;   // (v53) a hálózaton is elküldjük: ha valakinél újabb verzió fut, a régi verzió szól / újratölt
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
const SLAM_ME = 3.6;             // (v66) szörny által eldobott / falhoz vágott játékos: ennél gyorsabban falnak csapódva meghal
const GRAB_R = 0.26, GRAB_BUF = 0.5, HOLD_DIST = 0.75;   // (v66) megfogás: kéz - test távolság (m), ennyi mp-ig 'él' a gombnyomás, ennyire húzza magához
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
const RELEASE_DIST = 0.007;      // ha a kezet ennyinél jobban elhúzod a felülettől, elenged (a kéz csak tolni tud; a kontroller remegése még nem engedi el)
const SLIDE = 0;                 // csúszás a felület mentén (0 = tapad, mint Gillában)
const GROUND_FRICTION = 18;      // földet érve gyorsan megállsz (nem csúszol tovább)
const KO_GROUND_FRICTION = 2.5, SKIM_FLOOR_FRICTION = 4.5;   // (v51) leütve / elájulva csúszol; a padlót súroló kéz gyorsan lefékez
const knockedMe = () => me.downT > 0 || me.thrownT > 0 || (me.flungT || 0) > 0 || !!me.grabbed || me.dead;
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
const trL = s => window.tr ? window.tr(s) : s;      // (v74) nyelv: lang.js
window.trNames = () => { const a = [myName, pc.code]; if (net.remotes) for (const r of net.remotes.values()) if (r.n !== 'MAJOM') a.push(r.n); return a; };
if (!myName) { myName = 'MAJOM' + (100 + Math.floor(Math.random() * 900)); store('lab_name', myName); }

// névtábla: a fej fölött lebegő felirat (mindig a néző felé fordul)
function makeNameTag(text, mirrored = false) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  spr.scale.set(0.56, 0.14, 1);
  spr.renderOrder = 10;
  spr.userData.setText = t => {
    t = trL(t); const g = c.getContext('2d');
    g.clearRect(0, 0, 512, 128);
    g.font = 'bold 64px monospace'; let L8 = [t], px8 = 64; const full = g.measureText(t).width;
    if (full > 470) {                // (v68) hosszú felirat: kisebb betű, két sor
      if (t.length > 20) { const m = t.length / 2; let b = -1; for (let i = 0; i < t.length; i++) if (t[i] === ' ' && (b < 0 || Math.abs(i - m) < Math.abs(b - m))) b = i; if (b > 0) L8 = [t.slice(0, b), t.slice(b + 1)]; }
      const mw = Math.max(...L8.map(s => g.measureText(s).width)); px8 = Math.min(L8.length > 1 ? 42 : 64, Math.floor(64 * 468 / mw)); g.font = `bold ${px8}px monospace`;
    }
    const w = Math.min(508, Math.max(...L8.map(s => g.measureText(s).width)) + 40);
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.beginPath(); g.roundRect((512 - w) / 2, 18, w, 92, 26); g.fill();
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    // (a tükörben látott saját nevet fordítva rajzoljuk, hogy a tükörben olvasható legyen)
    g.save(); if (mirrored) { g.translate(512, 0); g.scale(-1, 1); }
    if (L8.length > 1) { g.fillText(L8[0], 256, 64 - px8 * 0.5); g.fillText(L8[1], 256, 66 + px8 * 0.52); } else g.fillText(t, 256, 66); g.restore();
    tex.needsUpdate = true;
  };
  spr.userData.setText(text);
  return spr;
}
const NAME_TAG_UP = 0.34; // ennyivel a szem fölött

// ---------------- renderer / scene ----------------
// (v71) PC: sötétebb kép. A falak, sarkok elsötétülnek, a lámpák és kijelzők fényesek maradnak. VR-ban ki van kapcsolva.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\(\s*vec3 color\s*\)\s*\{[^}]*\}/, 'vec3 CustomToneMapping( vec3 color ) { float m = max( color.r, max( color.g, color.b ) ); return saturate( color * mix( toneMappingExposure, 0.95, smoothstep( 0.02, 0.75, m ) ) ); }');
let pcLum = 1.2;                 // PC: mennyire világosak a sötét részek (lobby: világos, labor és pályák: nagyon sötét)
// (v72) a gép megjegyzi, milyen minőség ment rajta jól: legközelebb rögtön azzal indul (gyenge gépen élsimítás nélkül)
let gfxSaved = 0; try { gfxSaved = Math.max(0, Math.min(3, parseInt(localStorage.getItem('labGfx')) || 0)); } catch (e) {}
const renderer = new THREE.WebGLRenderer({ antialias: gfxSaved < 2, powerPreference: 'high-performance' });      // két videokártyás laptopon az erősebbet kéri
// (v71) MAGÁTÓL ÁLLÓ MINŐSÉG (PC): ha akadozik a kép, lépésenként kisebb felbontással rajzol
const GFX = { lv: gfxSaved, K: [1, 0.85, 0.7, 0.55], sum: 0, n: 0, t: -6, good: 0, bad: [], soft: false, tex: null };
try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); GFX.soft = /swiftshader|llvmpipe|basic render|software/i.test(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''); } catch (e) {}
const gfxRatio = () => Math.min(window.devicePixelRatio || 1, 1.5) * GFX.K[GFX.lv];
function gfxSet(lv) { GFX.lv = lv; GFX.good = 0; try { localStorage.setItem('labGfx', lv); } catch (e) {} renderer.setPixelRatio(gfxRatio()); document.body.classList.toggle('lowfx', lv >= 2); }
function gfxTick(raw) {
  if (raw > 0.4 || document.hidden) { GFX.sum = GFX.n = 0; return; }       // háttérben volt: nem számít
  GFX.t += raw; if (GFX.t < 0) return; GFX.sum += raw; GFX.n++; if (GFX.sum < 2.5) return;
  const ms = GFX.sum / GFX.n * 1000; GFX.sum = GFX.n = 0;
  if (ms > 25 && GFX.lv < 3) { GFX.bad[GFX.lv] = (GFX.bad[GFX.lv] || 0) + 1; gfxSet(GFX.lv + 1); }
  else if (ms < 18 && GFX.lv > 0 && !GFX.soft) { if (++GFX.good >= 8 && !(GFX.bad[GFX.lv - 1] > 1)) gfxSet(GFX.lv - 1); } else GFX.good = 0;
}
// a képek előre a videokártyára (képkockánként kettő), hogy forduláskor ne akadjon meg
function gfxWarm() {
  if (GFX.tex === null) { const S = new Set(); scene.traverse(o => { for (const m of o.material ? [].concat(o.material) : []) for (const k of ['map', 'alphaMap', 'emissiveMap', 'normalMap']) if (m[k] && m[k].image && !m[k].isRenderTargetTexture) S.add(m[k]); }); GFX.tex = [...S]; }
  for (let i = 0; i < 2 && GFX.tex.length; i++) { try { renderer.initTexture(GFX.tex.pop()); } catch (e) {} }
}
if (GFX.lv >= 2) document.body.classList.add('lowfx');
if (GFX.soft) {
  GFX.lv = 3; document.body.classList.add('lowfx'); const d = document.createElement('div'); d.style.cssText = 'max-width:520px;margin:10px;padding:10px 14px;border:2px solid #ffb43d;border-radius:8px;color:#ffd890;font-size:15px;line-height:1.4';
  d.textContent = 'A böngésző most nem használja a videokártyát, ezért laggolhat a játék. Chrome: Beállítások → Rendszer → kapcsold be a grafikus gyorsítást, majd indítsd újra a böngészőt.'; const s = document.getElementById('startMsg'); if (s) s.after(d);
}
renderer.setPixelRatio(gfxRatio());
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(1);
renderer.xr.setFramebufferScaleFactor(0.85);   // (v50) VR: kicsit kisebb belső felbontás = jóval kevesebb GPU munka (alig látszik)
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x161a17);
scene.fog = new THREE.Fog(0x121612, 9, 24);

const rig = new THREE.Group();
rig.position.copy(SPAWN);
scene.add(rig);
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.03, 32);   // (v49) 24 m-nél a köd már mindent eltakar
camera.position.set(0, 0.9, 0);
camera.rotation.order = 'YXZ';
rig.add(camera);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------- fények ----------------
// (v49) OPTIMALIZÁLÁS: a pontfények csak 'virtuálisak'; ténylegesen mindig csak a hozzád legközelebbi 3 világít
//  (a Questen minden fény minden képpontnál számol: 7 fény helyett 3 = sokkal gyorsabb). A villogás stb. a virtuális fényt állítja.
const vLights = [];
function addLight(l) { if (l.isPointLight) { vLights.push(l); return l; } l.layers.enable(MIRROR_LAYER); scene.add(l); return l; }
const LIGHT_POOL = (gfxSaved >= 2 ? [0, 1] : [0, 1, 2]).map(() => { const l = new THREE.PointLight(0xffffff, 0, 1, 2); l.layers.enable(MIRROR_LAYER); scene.add(l); return l; });
const _lpS = [];
function updateLightPool(p) {
  _lpS.length = 0;
  const dk = inDL(p) && p.x < 2;       // (v67) a titkos labor mélyére nem szűrődnek át a lobby fényei a falon
  for (const l of vLights) { if (l.intensity <= 0 && !l.userData.keep) continue; if (dk && !inDL(l.position)) continue; const d = l.position.distanceTo(p); if (d < l.distance + 6) _lpS.push([d - l.distance * 0.35, l]); }
  _lpS.sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < LIGHT_POOL.length; i++) {
    const P = LIGHT_POOL[i], e = _lpS[i];
    if (!e) { P.intensity = 0; continue; }
    const l = e[1]; P.position.copy(l.position); P.color.copy(l.color); P.intensity = l.intensity; P.distance = l.distance; P.decay = l.decay;
  }
}
const hemi = addLight(new THREE.HemisphereLight(0xd2dccd, 0x261f1c, 1.05)); const HEMI_BASE = 1.05; let hemiNow = HEMI_BASE;   // (v59) sötétebb            // (v43) komorabb, hidegebb fény; (v67) a titkos laborban majdnem koromsötét
const sun = addLight(new THREE.DirectionalLight(0xf2ecdc, 0.85));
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
// (v71) tartály üvege: eltakarja a mögötte lévő vért, foltokat
let _tankG = null; const tankGlass = () => { if (!_tankG) { _tankG = M.glass.clone(); _tankG.depthWrite = true; } return _tankG; };
// matrica (folt, penész, tábla) falra/padlóra
function addDecal(tex, w, h, pos, normal, { shiny = false, color = 0xffffff, opacity = 1, rotZ = 0 } = {}) {
  const mat = shiny
    ? new THREE.MeshPhongMaterial({ map: tex, color, transparent: true, opacity, shininess: 90, specular: 0x8899aa, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
    : new THREE.MeshLambertMaterial({ map: tex, color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.copy(pos).addScaledVector(normal, 0.012);
  m.lookAt(_tmpV.copy(m.position).add(normal));
  m.rotateZ(rotZ); m.renderOrder = -3;      // (v70) előbb, mint a tartályok üvege / folyadéka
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
  // (v68) nyugati fal: középen átjáró a RAKTÁR / TRADE terembe (z -1.1..1.1, 2,8 m magas)
  addBox(0.2, H, 6.9, -8.1, H / 2, -4.55, M.wall); addBox(0.2, H, 6.9, -8.1, H / 2, 4.55, M.wall); addBox(0.2, H - 2.8, 2.2, -8.1, 2.8 + (H - 2.8) / 2, 0, M.wall);
  // jobb fal: középen ajtónyílás (z -1.45..1.45, 3.3 m magas)
  addBox(0.2, H, 6.55, 8.1, H / 2, -4.725, M.wall2);
  addBox(0.2, H, 6.55, 8.1, H / 2, 4.725, M.wall2);
  addBox(0.2, H - 3.3, 2.9, 8.1, 3.3 + (H - 3.3) / 2, 0, M.wall2);
  addBox(16, H, 0.2, 0, H / 2, -8.1, M.wall2);
  // (v51) déli fal: középen ajtó a KALAP LABORBA (x -1.2..1.2, 3 m magas)
  addBox(6.8, H, 0.2, -4.6, H / 2, 8.1, M.wall); addBox(6.8, H, 0.2, 4.6, H / 2, 8.1, M.wall); addBox(2.4, H - 3.0, 0.2, 0, 3.0 + (H - 3.0) / 2, 8.1, M.wall);
  // sötét lábazat csík
  addBox(15.98, 0.35, 0.04, 0, 0.175, -7.98, M.dark, false);
  addBox(6.79, 0.35, 0.04, -4.595, 0.175, 7.98, M.dark, false); addBox(6.79, 0.35, 0.04, 4.595, 0.175, 7.98, M.dark, false);
  addBox(0.04, 0.35, 6.89, -7.98, 0.175, -4.545, M.dark, false); addBox(0.04, 0.35, 6.89, -7.98, 0.175, 4.545, M.dark, false);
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
    m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(x, 0.006, z); m.renderOrder = -3; scene.add(m);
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
    addCyl(0.55, 2.6, -6.5, 1.3, z, tankGlass(), 'y', 20).renderOrder = -5;
    addCyl(0.5, 2.0, -6.5, 1.05, z, M.liquid, 'y', 20).renderOrder = -6;
    addCyl(0.62, 0.25, -6.5, 0.12, z, M.dark, 'y', 20);
    addCyl(0.62, 0.25, -6.5, 2.65, z, M.dark, 'y', 20);
    addCyl(0.04, 2.2, -6.5, 3.85, z, M.pipeGrey);              // cső a plafonba
    colliders.push(new THREE.Box3(new THREE.Vector3(-7.1, 0, z - 0.6), new THREE.Vector3(-5.9, 2.8, z + 0.6)));
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(bubbleGeo, bubbleMat); b.renderOrder = -7; scene.add(b);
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
  crate(0.9, 0.9, 0.9, -4.4, 0.45, 7.25, M.crateC, 0.4);     // (v51) arrébb: középen a KALAP LABOR ajtaja
  crate(0.9, 0.9, 0.9, -3.3, 0.45, 7.4, M.crateA, -0.2);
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
const kbList = [keyboard];   // (v49) a billentyűzetek csak a közelben rajzolódnak ki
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
  // (v49) egyetlen anyag (eddig 6 rajzolás / billentyű): az oldallapok a felirat textúra üres szélét kapják
  const geo = new THREE.BoxGeometry(w, KB_H, KB_SIZE); geo.clearGroups();
  { const uv = geo.attributes.uv; for (let i = 0; i < 24; i++) if (Math.floor(i / 4) !== 2) uv.setXY(i, 0.03, 0.5); }
  const mesh = new THREE.Mesh(geo, top);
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
const pc = { menu: 0, code: '', msg: '', row: 1, cap: false };
const MENU = ['ROOM KÓD', 'COLOR', 'NAME', 'SPECTATOR', 'SETTINGS'];
// (v66) SETTINGS: hangerő 0-150 % (elmentve), a nyilakkal állítható
const VOL_MAX = 150, VOL_STEP = 10;
let volPct = parseInt(load('lab_vol', '100'), 10); if (!isFinite(volPct)) volPct = 100; volPct = Math.max(0, Math.min(VOL_MAX, volPct));
function setVolume(v) { volPct = Math.max(0, Math.min(VOL_MAX, Math.round(v))); store('lab_vol', String(volPct)); applyVolume(); screenDirty = true; }
let screenDirty = true;

// (v74) egérrel kattintható részek a képernyőn: [x, y, szélesség, magasság, mit csinál]
let scrHits = [];
function screenClick(x, y) { for (const [a, b, w, h, f] of scrHits) if (x >= a && x <= a + w && y >= b && y <= b + h) { if (!playSound('key', null, 1.0)) beep(900, 0.04); pc.msg = ''; f(); screenDirty = true; return true; } return false; }
const setRows = () => desk.on ? [1, 2, 3, 4] : [1, 3, 4];
// SETTINGS: egy sor értékének váltása (d = -1 / +1)
function setChange(d) {
  if (pc.row === 1) { setVolume(volPct + d * VOL_STEP); beep(volPct > 100 ? 880 : 660, 0.12, 0.08, 'square'); }
  else if (pc.row === 2) setPcKeys(newK() ? 'vr' : 'pc');
  else if (pc.row === 3) setVoiceMode(voice.mode === 'ptt' ? 'open' : 'ptt');
  else pc.cap = true;
}
function drawScreen() {
  const g = scrCtx; scrHits = [];
  g.fillStyle = '#0d5a16'; g.fillRect(0, 0, SCR_W, SCR_H);
  g.fillStyle = 'rgba(0,0,0,0.08)'; for (let y = 0; y < SCR_H; y += 4) g.fillRect(0, y, SCR_W, 2);
  g.textBaseline = 'top'; g.fillStyle = '#c8ffc0';
  g.font = 'bold 34px monospace';
  MENU.forEach((m, i) => {
    if (i === pc.menu) { g.fillStyle = '#c8ffc0'; g.fillRect(24, 40 + i * 52, 250, 44); g.fillStyle = '#0d5a16'; }
    else g.fillStyle = '#c8ffc0';
    g.fillText(m, 36, 46 + i * 52); scrHits.push([24, 40 + i * 52, 250, 44, () => { pc.menu = i; pc.cap = false; }]);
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
    line('BE THE MONSTER: A SZÖRNY SZEME', 22);
    line('OROSZ RULETT: A SZOBA SARKÁBÓL', 22);
    line('◀ ▶ = MÁSIK JÁTÉKOS', 22);
  } else if (pc.menu === 4) {
    if (!setRows().includes(pc.row)) pc.row = 1;
    const W8 = SCR_W - X - 24, head = (r, t) => { const on = pc.row === r; g.fillStyle = on ? 'rgba(200,255,192,0.16)' : 'rgba(0,0,0,0.14)'; g.fillRect(X - 10, y, W8 + 10, 116); if (on) { g.strokeStyle = '#c8ffc0'; g.lineWidth = 3; g.strokeRect(X - 10, y, W8 + 10, 116); } g.fillStyle = '#c8ffc0'; g.font = 'bold 26px monospace'; g.fillText(r + '  ' + t, X + 4, y + 10); scrHits.push([X - 10, y, W8 + 10, 40, () => { pc.row = r; }]); };
    const opt = (i, n, t, on, f) => { const w = (W8 - 18 - (n - 1) * 12) / n, x = X + 4 + i * (w + 12), yy = y + 52; g.fillStyle = on ? '#c8ffc0' : 'rgba(0,0,0,0.3)'; g.fillRect(x, yy, w, 50); g.strokeStyle = '#c8ffc0'; g.lineWidth = 2; g.strokeRect(x, yy, w, 50); g.fillStyle = on ? '#0d5a16' : '#c8ffc0'; g.font = 'bold 26px monospace'; g.textAlign = 'center'; g.fillText(t, x + w / 2, yy + 13, w - 10); g.textAlign = 'left'; g.fillStyle = '#c8ffc0'; scrHits.push([x, yy, w, 50, f]); };
    line('SETTINGS', 34); y -= 8;
    head(1, 'HANGERŐ: ' + (volPct === 0 ? 'NÉMA' : volPct + ' %'));
    { const n = VOL_MAX / VOL_STEP, w = (W8 - 14) / n; for (let i = 0; i < n; i++) { const h = 14 + i * 2.4; g.fillStyle = i < volPct / VOL_STEP ? (i >= 100 / VOL_STEP ? '#ffd24a' : '#c8ffc0') : 'rgba(200,255,192,0.16)'; g.fillRect(X + 4 + i * w, y + 104 - h, w - 6, h); scrHits.push([X + 4 + i * w, y + 48, w, 60, () => { pc.row = 1; setVolume((i + 1) * VOL_STEP === volPct ? i * VOL_STEP : (i + 1) * VOL_STEP); beep(660, 0.12, 0.08, 'square'); }]); } g.fillStyle = '#c8ffc0'; }
    y += 124;
    if (desk.on) { head(2, 'IRÁNYÍTÁS'); opt(0, 2, 'PC KEY BOARD', newK(), () => { pc.row = 2; if (!newK()) setPcKeys('pc'); }); opt(1, 2, 'VR KEY BOARD', !newK(), () => { pc.row = 2; if (newK()) setPcKeys('vr'); }); y += 124; }
    head(3, 'VOICE CHAT'); opt(0, 2, 'OPEN VOICE', voice.mode !== 'ptt', () => { pc.row = 3; setVoiceMode('open'); }); opt(1, 2, 'PUSH TO TALK', voice.mode === 'ptt', () => { pc.row = 3; setVoiceMode('ptt'); }); y += 124;
    head(4, 'PUSH TO TALK GOMB'); opt(0, 1, pc.cap ? (desk.on ? 'NYOMJ MEG EGY GOMBOT...' : 'NYOMJ MEG EGY GOMBOT A KONTROLLEREN...') : pttName(), pc.cap, () => { pc.row = 4; pc.cap = true; }); y += 122;
    g.font = 'bold 18px monospace'; g.fillText('SZÁM = SOR    ◀ ▶ VAGY ENTER = ÁLLÍTÁS' + (desk.on ? '    VAGY EGÉR' : ''), X, SCR_H - 30);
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

const keyCool = () => 0.22;   // (v74) csak annyi várakozás, hogy egy érintés ne számítson többnek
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
  } else if (pc.menu === 4) {
    if (/^[1-4]$/.test(code)) { if (setRows().includes(+code)) { pc.row = +code; pc.cap = false; } }
    else if (code === 'LEFT' || code === 'RIGHT') setChange(code === 'RIGHT' ? 1 : -1);
    else if (code === 'ENTER' && pc.row > 1) setChange(1);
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
// (v49) a kézben lévő tárgy is ütközik: pontok a tárgy mentén (a tárgy saját terében, -Z = a hegye felé). Ezekkel is lehet lökni / mászni.
const ITEM_PROBES = {
  sword: [[0, 0, -0.16, 0.035], [0, 0, -0.38, 0.03], [0, 0, -0.62, 0.03], [0, 0, -0.88, 0.03]],
  branch: [[0, 0, -0.18, 0.04], [0, 0, -0.42, 0.04], [0, 0, -0.68, 0.04]],
  revolver: [[0, 0.06, -0.1, 0.045], [0, 0.08, -0.24, 0.03]],
  dynamite: [[0, 0, -0.09, 0.045]],
  shotgun: [[0, 0.08, -0.795, 0.03], [0, 0.07, -0.575, 0.035], [0, 0.06, -0.335, 0.04], [0, -0.04, 0.345, 0.045]],
  greenpill: [], hammer: [[0, 0, -0.14, 0.03], [0, -0.02, -0.265, 0.04]], axe: [[0, 0, -0.2, 0.03], [0, -0.03, -0.375, 0.045]], pickaxe: [[0, 0, -0.2, 0.03], [0, 0.1, -0.35, 0.03], [0, -0.1, -0.35, 0.03]],
  rifle: [[0, 0.07, -0.84, 0.03], [0, 0.05, -0.62, 0.035], [0, 0.04, -0.34, 0.04], [0, -0.04, 0.33, 0.045]],
};
const isGunK = k => k === 'revolver' || k === 'shotgun' || k === 'rifle', isLongK = k => k === 'shotgun' || k === 'rifle';   // (v68)
const _ipQ = new THREE.Quaternion(), _ipQ2 = new THREE.Quaternion(), _ipE = new THREE.Euler();
function syncItemProbes(h) {
  const k = h.item && !armGone(h) ? h.item.k : null;
  if ((h.ipK || null) === k) return;
  for (let i = h.probes.length - 1; i >= 0; i--) if (h.probes[i].it) h.probes.splice(i, 1);
  if (k) for (const [x, y, z, r] of ITEM_PROBES[k] || []) { const p = makeProbe(new THREE.Vector3(x, y, z), r); p.it = true; p.fresh = true; h.probes.push(p); }
  h.ipK = k; if (h.cp >= h.probes.length) { h.cp = 0; h.touching = false; }
}
// a tárgy forgása ugyanaz, mint amit a placeHeldItem rajzol (VR: a célzó sugár, PC: a nézés + suhintás)
function heldItemQuat(h, out) {
  if (desk.on) {
    camera.getWorldQuaternion(out);
    if (!isGunK(h.ipK) && h.ipK !== 'laser') { const ph = desk.swingT > 0 ? 1 - desk.swingT / 0.3 : 1; out.multiply(_ipQ2.setFromEuler(_ipE.set(0.55 - 2.1 * Math.sin(Math.min(1, ph) * Math.PI), 0, 0))); }
  } else if (h.item && h.item.sup) sgTwoHandQuat(h, h.item, out);
  else { h.ray.updateWorldMatrix(true, false); h.ray.getWorldQuaternion(out); }
  return out;
}
function itemProbeTargets(h) {
  const p0 = h.probes[0].tgt, swing = desk.on && desk.swingT > 0;   // PC suhintás közben a tárgy nem akad bele a padlóba (különben ellökne)
  heldItemQuat(h, _ipQ);
  for (const p of h.probes) if (p.it) {
    if (swing) p.tgt.copy(p0); else p.tgt.copy(p.off).applyQuaternion(_ipQ).add(p0);
    if (p.fresh) { p.fresh = false; p.last.copy(h.probes[0].last).add(_v1.subVectors(p.tgt, p0)); }
  }
}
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
    probes: [makeProbe(HAND_OFFSET, HAND_R)], cp: 0, cphys: new THREE.Vector3(), shift: new THREE.Vector3(), bias: new THREE.Vector3(),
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
  const xb = pr(4); h.xDown = xb && !h.xb; h.xb = xb;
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
mirror.position.set(-7.954, 1.15, -5.6);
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
// (v66) FŐ HANGERŐ: minden hang (játék, zengés, beszéd) ezen megy át
let masterNode = null;
function masterOut() { const ac = ensureAudio(); if (!masterNode) { masterNode = ac.createGain(); masterNode.gain.value = volPct / 100; masterNode.connect(ac.destination); } return masterNode; }
function applyVolume() { if (masterNode && audioCtx) { masterNode.gain.cancelScheduledValues(audioCtx.currentTime); masterNode.gain.setTargetAtTime(volPct / 100, audioCtx.currentTime, 0.03); } }
// (v70) minden hang saját: a sounds.js számolja ki, nincs hangfájl
const soundBufs = {};
try { makeSounds(ensureAudio(), soundBufs); } catch (e) { console.warn('hang', e); }
// spectator állapot (a gépek monitorán élő kép a futó játékról; lásd lent: updateSpec / renderSpec)
const spec = { on: false, cam: new THREE.PerspectiveCamera(75, 0.96 / 0.6, 0.05, 150), rt: new THREE.WebGLRenderTarget(640, 400), scr: new THREE.Vector3(), target: null, frame: 0, label: '', labelT: 0 };
// (v59) VISSZHANG: egy közös zengető (konvolúció generált impulzusválasszal); minden térbeli hang ide is küld egy részt.
// A mennyiség a helytől függ (lobby: kicsi, labor / iskola: nagy, tágas zengés)
const echo = { amt: 0.3, cur: -1, node: null };
function reverbIn() {
  const ac = ensureAudio();
  if (!echo.node) {
    const sr = ac.sampleRate, len = Math.floor(sr * 2.4), ir = ac.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) { const t = i / sr; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8) * Math.exp(-t * 1.9) * (t < 0.02 ? t / 0.02 : 1) * 0.55; }
      // korai visszaverődések (falak)
      for (const [tt, a] of [[0.023, 0.9], [0.041, 0.7], [0.063, 0.55], [0.097, 0.45], [0.14, 0.35], [0.21, 0.25], [0.29, 0.18]]) { const k = Math.floor(tt * sr * (c ? 1.09 : 1)); if (k < len) d[k] += a * (Math.random() < 0.5 ? -1 : 1); }
    }
    const conv = ac.createConvolver(); conv.normalize = true; conv.buffer = ir;
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 160;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3800;
    echo.node = ac.createGain(); echo.node.gain.value = echo.amt;
    echo.node.connect(hp).connect(conv).connect(lp).connect(masterOut());
  }
  return echo.node;
}
function setEcho(a) {
  if (Math.abs(a - echo.cur) < 0.01) return; echo.cur = a; echo.amt = a;
  if (echo.node && audioCtx) echo.node.gain.setTargetAtTime(a, audioCtx.currentTime, 0.4);
}
// egy hangforrás kimenete: közvetlenül + a zengetőbe
function toOut(node, wet = 1) {
  const ac = ensureAudio(); node.connect(masterOut());
  try { if (wet >= 1) node.connect(reverbIn()); else if (wet > 0) { const g = ac.createGain(); g.gain.value = wet; node.connect(g).connect(reverbIn()); } } catch (e) {}
  return node;
}
// nyikorgó ajtó (szintetizált: fűrészfog + sávszűrő, ingadozó hangmagasság)
function doorCreak(pos, open) {
  playSound('creak', pos, 0.8); if (!open) { const p = pos.clone(); setTimeout(() => playSound('slam', p, 0.7), 560); }
}
// hang lejátszása egy helyen a térben (pos = null: közvetlenül a füledbe)
function playSound(k, pos, vol = 1, from = 0, n = 99) {      // from, n: csak a változatok egy részéből választ
  try {
    const list = soundBufs[k]; if (!list || !list.length) return false;
    const ac = ensureAudio();
    // spectator: a nézett játék hangjai a monitorból szólnak (a kamera távolsága szerint halkulva)
    if (pos && spec.on) { const f = specEar(pos); if (f >= 0) { vol *= f; pos = spec.scr; } }
    const src = ac.createBufferSource(); src.buffer = list[Math.min(list.length - 1, from + Math.floor(Math.random() * Math.min(n, list.length - from)))];
    src.playbackRate.value = 0.94 + Math.random() * 0.12;
    const g = ac.createGain(); g.gain.value = vol;
    src.connect(g);
    if (pos) {
      const p = ac.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1.2; p.rolloffFactor = 1.3;
      setParam(p, 'position', pos); toOut(g.connect(p));
    } else toOut(g, 0.5);
    src.start();
    return true;
  } catch (e) { return false; }
}
// (v73) halál hang: emberé (0-2) vagy szörnyé (3-5)
const deathSnd = (pos, mon, vol = 1.5) => playSound('death', pos.clone(), vol, mon ? 3 : 0, 3);
// hang egy szelete (offset mp-től dur ideig), követhető forrással: { stop(), move(pos) }
function playSoundSeg(k, pos, vol, offset, dur) {
  try {
    const list = soundBufs[k]; if (!list || !list.length) return null;
    const ac = ensureAudio(), buf = list[0];
    if (offset >= buf.duration - 0.05) return null;
    const src = ac.createBufferSource(); src.buffer = buf;
    const g = ac.createGain(); g.gain.value = vol; src.connect(g);
    let p = null;
    if (pos) { p = ac.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 1.2; p.rolloffFactor = 1.3; setParam(p, 'position', pos); toOut(g.connect(p)); }
    else toOut(g, 0.5);
    src.start(0, Math.max(0, offset), dur > 0 ? Math.min(dur, buf.duration - offset) : undefined);
    return { stop() { try { src.stop(); } catch (e) {} }, move(v) { if (p) setParam(p, 'position', v); } };
  } catch (e) { return null; }
}
function setParam(node, kind, v) {
  if (node[kind + 'X']) { node[kind + 'X'].value = v.x; node[kind + 'Y'].value = v.y; node[kind + 'Z'].value = v.z; }
  else if (kind === 'position' && node.setPosition) node.setPosition(v.x, v.y, v.z);
}
// (v70) rövid jelzés: nem sípolás, hanem valódi anyag hangja (fa, fém, műanyag, dobbanás), a kért magasságra hangolva
function beep(freq, dur, vol = 0.08, type = 'square') {
  try {
    const ac = ensureAudio(), [k, f0] = pickTone(freq, dur, type), L = soundBufs[k]; if (!L || !L.length) return;
    const s = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime, len = Math.max(0.12, dur * 1.6); s.buffer = L[(Math.random() * L.length) | 0]; s.playbackRate.value = Math.max(0.5, Math.min(2.2, freq / f0)) * (k === 'iBell' ? 1 : 0.97 + Math.random() * 0.06);
    g.gain.setValueAtTime(Math.min(0.9, vol * 5), t); g.gain.setValueAtTime(Math.min(0.9, vol * 5), t + len); g.gain.linearRampToValueAtTime(0, t + len + 0.12);
    s.connect(g); toOut(g, 0.25); s.start(); s.stop(t + len + 0.13);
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
// (v77) a baltával ütött deszka / csákánnyal ütött vas tárgy nem lök el (azt éppen szétvered): a tárgy pontjai átmennek rajta
let _swNo = 0;
function sweepHand(from, to, out, R = HAND_R) {
  let best = null;
  for (const b of colliders) {
    if (_swNo && (_swNo === 1 ? b.bd : b.ir)) continue;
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
      // a pont már bent volt (pl. lassú kúszás): a legközelebbi felszínre toljuk.
      // Padló / alacsony tárgy (a teteje a fejed alatt): mindig a TETEJÉRE (különben mélyen benne az alja felé tolná = a padló alá bugolsz)
      if (b.max.y < physHeadY - 0.2 && from.y > b.min.y - R) { out.copy(to); out.y = b.max.y + R + 0.001; sweepNormal.set(0, 1, 0); sweepT = 0; return true; }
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

const _relF = new THREE.Vector3();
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
    if (d < 1e-6 && b.max.y < physHeadY - 0.05) { _v2.set(0, 1, 0); d = -(b.max.y - center.y); }   // padlóba süllyedt gömb: mindig felfelé
    else if (d < 1e-6) {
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
      // (v71) tűzijátékkal a falnak: nem halsz meg, csak megállsz / végigcsúszol rajta
      if (me.fwT > gameT) { (me.fwN || (me.fwN = new THREE.Vector3())).copy(_v2); me.fwNt = gameT + 0.2; }
      // eldobva falnak csapódtál -> meghalsz (a földbe csak nagyon nagy sebességnél)
      else if ((me.thrownT > 0 || me.grabbed) && ((-vn > SLAM_ME && Math.abs(_v2.y) < 0.7) || -vn > SLAM_SPEED + 3)) me.slam = true;
      vel.addScaledVector(_v2, -vn);
    }
    if (_v2.y > 0.6) ground = true;
  }
  return ground;
}

// (v71) tűzijáték: ha a fej egy képkocka alatt a fal másik oldalára vagy a falba került, vissza az utolsó jó helyre
const _fwP = new THREE.Vector3();
function fwGuard() {
  getHead(_fwP); const S = me.fwSafe || (me.fwSafe = new THREE.Vector3()), ok = me.fwSt > gameT - 0.3 && S.distanceTo(_fwP) < 3;
  let bad = ok && acSeg(S, _fwP, colliders, 0, false); if (!bad) for (const b of colliders) if (!b.step && b.distanceToPoint(_fwP) < 0.04) { bad = true; break; }
  if (bad && ok) { rig.position.add(S).sub(_fwP); rig.updateMatrixWorld(true); vel.multiplyScalar(0.2); for (const h of hands) { h.touching = false; h.justStarted = true; } }
  else if (!bad) S.copy(_fwP);
  me.fwSt = gameT;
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
  _ms0.add(bodyOff); _ms0.y += BODY_R - rideY;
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

const _eT = new THREE.Vector3(), HOLD_SLIP = 0.16;
const SKIM_SPEED = 3.4, SKIM_ARM = 0.8, SKIM_FRICTION = 0.8, _skD = new THREE.Vector3(), _preRes = new THREE.Vector3(), _corr = new THREE.Vector3();
var rideY = 0;      // (v74) PC KEY BOARD: ennyivel emeli meg a testet a földről a két karod (a test alatti rész is ütközik)
var physHeadY = 0; const _v5p = new THREE.Vector3();
// (v51) FAL: ravasz nélkül is el tudod lökni magad. Ha a karodat a fal felé tolod, a kéz megfog és elengedéskor ellök;
// ha nem tolod, a kéz csak végigcsúszik a falon és szabadon esel (nem tapadsz, nem lök el).
const WALL_GRAB_SPD = 0.45, WALL_HOLD_SPD = 0.12, WALL_HOLD_GRACE = 0.07;
function wallPushIn(h, inv0) { const s = -_armD.dot(h.normal) * inv0; if (s > WALL_GRAB_SPD) { h.wallHoldT = WALL_HOLD_GRACE; return true; } return false; }
function wallHoldOK(h, dt, inv0) {
  const s = -_armD.dot(h.normal) * inv0;
  if (s > WALL_HOLD_SPD) h.wallHoldT = WALL_HOLD_GRACE; else h.wallHoldT = (h.wallHoldT || 0) - dt;
  return h.wallHoldT > 0;
}
function physicsStep(dt, inXR) {
  const frozen = !!me.grabbed || !!game.seat || !!(desk.on && desk.mon);   // egy szörny fog (a kezét követed) vagy ülsz: nincs gravitáció / ütközés
  physHeadY = getHead(_head).y;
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
      syncItemProbes(h);
      for (const p of h.probes) if (!p.it) p.tgt.copy(p.off).applyMatrix4(h.grip.matrixWorld);
      if (h.ipK) itemProbeTargets(h);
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
      if (frozen || (h.busy && !h.item) || armGone(h) || me.downT > 0 || (me.thrownT > 0.4 && vel.length() > 3)) {   // (v66) eldobva repülve a kezed nem kapaszkodik meg a falban (ettől nem csapódtál neki)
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
        // (v50) a kéz mélysége a felszín alatt (bias) nem rántja meg a testet: csak a kéz elmozdulása számít
        const eT = _eT.copy(cp.tgt).add(h.bias);
        const sep = _v1.subVectors(eT, h.cphys).dot(h.normal);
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
        } else if (Math.abs(h.normal.y) < 0.5 && !h.trig && me.form !== 2 && !wallHoldOK(h, dt, inv0)) {
          h.touching = false;                                   // (v51) falon ravasz nélkül: csak amíg a fal felé tolod a karod (= lökés), utána elenged
        } else {
        const relDist = climb ? (h.gripBtn ? 0.3 : 0.05) : RELEASE_DIST;
        // a lövős szörny: erős ellökésnél elengedi a falat (markolattal is) és elugrik
        let launch = false;
        if (climb && sep > 0.006) { for (const e of velHistory) if (physTime - e.t < 0.15 && e.v.dot(h.normal) > CLIMB_LAUNCH) { launch = true; break; } }
        if (launch) { h.touching = false; for (const x of hands) if (x !== h && x.touching && x.normal.y < 0.7) x.touching = false; me.launchT = 0.3; }
        else if (sep < relDist && eT.distanceTo(h.cphys) < (climb ? 0.75 : 0.6)) {
          if (SLIDE > 0) { _v1.addScaledVector(h.normal, -sep); h.cphys.addScaledVector(_v1, SLIDE); }
          h.shift.subVectors(h.cphys, cp.tgt);
          // (v50) két kéz eltérő húzásánál a különbség nem gyűlhet fel (elengedéskor egyszerre rántott): a kéz kicsit megcsúszik
          _v1.copy(h.shift).sub(h.bias); { const ml = _v1.length(); if (ml > HOLD_SLIP) { h.bias.addScaledVector(_v1, 1 - HOLD_SLIP / ml); _v1.multiplyScalar(HOLD_SLIP / ml); } }
          offset.add(_v1); n++; held = true;
        } else h.touching = false;
        }
      }
      if (!held && h.probes[0].last.distanceTo(h.probes[0].tgt) > 0.45) {
        // (v50) a kéz egy képkocka alatt túl nagyot ugrott (követés-hiba, fordulás, akadás): nem söpörjük végig (különben a régi helyén megfogna valamit és odarántana)
        for (const p of h.probes) p.last.copy(p.tgt);
        h.phys.copy(h.probes[0].last); continue;
      }
      if (!held) {
        // melyik pont ér hozzá először valamihez? (tenyér vagy valamelyik ujj)
        let bestI = -1, bestT = Infinity;
        const bk = h.item ? (h.item.k === 'axe' ? 1 : h.item.k === 'pickaxe' ? 2 : 0) : 0;
        for (let i = 0; i < h.probes.length; i++) {
          const p = h.probes[i]; _swNo = p.it ? bk : 0;
          if (sweepHand(p.last, p.tgt, _v2, p.r) && sweepT < bestT) {
            bestT = sweepT; bestI = i; h.cphys.copy(_v2); h.normal.copy(sweepNormal);
          }
        }
        _swNo = 0;
        // gyors haladás közben (lendületben) a felszínt csak súroló kéz nem tapad meg: csúszik rajta.
        // Csak akkor kapaszkodik, ha a karodat a haladással szemben (hátrafelé) húzod = újabb lökés.
        let skim = false;
        if (bestI >= 0 && !anyTouch && me.form !== 2) {
          const hs = Math.hypot(vel.x, vel.z);
          if (hs > SKIM_SPEED) {
            _skD.set(vel.x / hs, 0, vel.z / hs);
            const armBack = -_armD.dot(_skD) * inv0;               // a kar hátrafelé húzásának sebessége
            const into = -vel.dot(h.normal);                        // milyen erősen csapódik a felszínbe
            skim = armBack < SKIM_ARM && into < hs * 0.6;
            // (v51) földet érés (esés közben a padlóra): NEM csúszik, megtapad és megállsz (csak leütve / elájulva csúszol)
            if (skim && h.normal.y > 0.6 && !knockedMe() && vel.y < -0.8) skim = false;   // csak a laposan súroló kéz csúszik; ha ráérkezel / rácsapod, megtapad
          }
        }
        const wallSlide = bestI >= 0 && ((Math.abs(h.normal.y) < 0.5 && !h.trig && me.form !== 2 && !wallPushIn(h, inv0)) || (desk.on && !renderer.xr.isPresenting && h.normal.y < -0.5));   // (v50) PC: a felemelt kéz nem akad bele alulról az asztalba   // fal: ravasz nélkül nem tapad
        if (bestI >= 0 && (me.deskPushT > 0 || skim || wallSlide)) {
          // PC lökés közben / gyors súrolásnál: nem ragad, csak a felszínen marad (nem megy a padló / fal alá)
          h.shift.subVectors(h.cphys, h.probes[bestI].tgt); h.touching = false;
          if (skim) {
            const vn = vel.dot(h.normal); if (vn < 0) vel.addScaledVector(h.normal, -vn);   // a felszínbe menő rész eltűnik
            vel.multiplyScalar(Math.exp(-(h.normal.y > 0.6 && !knockedMe() ? SKIM_FLOOR_FRICTION : SKIM_FRICTION) * dt));   // (v51) padlón erős súrlódás: gyorsan megállsz
            if (physTime - (h.tapT || -1) > 0.12) { h.tapT = physTime; if (!playSound('tap', h.cphys, 0.3)) beep(140, 0.04, 0.03, 'sine'); }
          }
        } else if (bestI >= 0) {
          const p = h.probes[bestI];
          h.cp = bestI; h.touching = true;
          h.wall = slideWalls && Math.abs(h.normal.y) < 0.5;
          h.shift.subVectors(h.cphys, p.tgt);
          if (h.wall) { const pn = Math.max(0, h.shift.dot(h.normal)); h.shift.copy(h.normal).multiplyScalar(pn); wallOff.add(h.shift); nWall++; h.wallPush = 0; h.cphys.copy(p.tgt).add(h.shift); wallN.copy(h.normal); }
          else {
            // (v50) első érintés: a test legfeljebb 5 cm-t ugrik a kézhez; a többi (a kéz mélysége a felszín alatt) bias lesz
            // eddig gyors csúszásnál (a kéz a padló alatt) itt 0,5-1,5 m-t rántott egyszerre = visszateleportálás
            h.bias.copy(h.shift); const sl = h.shift.length(); if (sl > 0.05) h.bias.multiplyScalar(1 - 0.05 / sl); else h.bias.set(0, 0, 0);
            offset.add(_v1.copy(h.shift).sub(h.bias)); n++; freshTouch = true;
          }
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
      // (v59) PC evezés: lépcsőn / lejtőn a felső fokra érő kéz hátrafelé lökte a testet -> evezésnél hátrafelé nem lök
      if (desk.on && (desk.stroke.left || desk.stroke.right)) {
        camera.getWorldDirection(_relF); _relF.y = 0; _relF.normalize();
        const f = best.dot(_relF); if (f < 0) best.addScaledVector(_relF, -f);
        if (best.y < 0) best.y = 0;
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
    _tunB.copy(_head).add(bodyOff); _tunB.y += BODY_R - rideY;
    if (me.tunH) {
      _tunM.subVectors(_head, me.tunH);
      if (_tunM.lengthSq() > 1e-8) {
        const t = Math.min(sweepSphereT(me.tunH, _tunM, HEAD_R * 0.55), sweepSphereT(me.tunB, _tunM, BODY_R * 0.55));
        if (t < 1) { _tunM.subVectors(_head, me.tunH); rig.position.addScaledVector(_tunM, -(1 - t) - 0.002); rig.updateMatrixWorld(true); }
      }
    }
    getHead(_head); _preRes.copy(rig.position);
    g1 = resolveSphere(_head, HEAD_R);
    // test ütköző: a gömb alja = a modell törzsének alja (ezt mérjük a karakterből),
    // így felemelt kézzel a törzs pont a földön ül
    _v2.copy(_head).add(bodyOff); _v2.y += BODY_R - rideY;
    const bodyC = _v2.clone();
    g2 = resolveSphere(bodyC, BODY_R);
    _corr.subVectors(rig.position, _preRes);
  } else _corr.set(0, 0, 0);
  grounded = g1 || g2;
  // (v47) valódi talaj: a test a földön, vagy egy kéz a padlón (nem falon). PC-n csak innen lehet lökni (nincs repülés A/D nyomkodással)
  if (grounded || hands.some(h => h.active && h.touching && !h.wall)) me.groundT = gameT;
  { getHead(_head); if (!me.tunH) { me.tunH = new THREE.Vector3(); me.tunB = new THREE.Vector3(); } me.tunH.copy(_head); me.tunB.copy(_head).add(bodyOff); me.tunB.y += BODY_R - rideY; }
  // a lökés mérése: a test VALÓDI elmozdulása (az ütközés utáni helyen), így a
  // kéz és a test egymást tologatása nem számít lökésnek (ez okozta a pattogást)
  if (n > 0 && !freshTouch) {
    _v4.subVectors(rig.position, _rigPrev).multiplyScalar(inv);
    // a fal / padló kitolása (a test és a kéz egymást tologatja) nem lökés: a kitolás irányába eső részt nem számoljuk (ez okozta a pattogást)
    const cl = _corr.length(); if (cl > 1e-5) { _v5p.copy(_corr).divideScalar(cl); const a = _v4.dot(_v5p); if (a > 0) _v4.addScaledVector(_v5p, -a); }
    if (_v4.length() > 7) _v4.setLength(7);                 // követési ugrás (tracking hiba) ne dobjon el
    velHistory.push({ v: _v4.clone(), t: physTime });
    while (velHistory.length && physTime - velHistory[0].t > VEL_WINDOW) velHistory.shift();
  }
  if (grounded && n === 0 && vel.y <= 0.3) {   // (felfelé ugrásnál nem fékez)
    const f = Math.exp(-(knockedMe() ? KO_GROUND_FRICTION : GROUND_FRICTION) * dt);   // (v51) csak leütve / elájulva csúszik a test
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
          pressed = true; h.keyNext = gameT + 0.12; k.next = gameT + keyCool(k.code);     // (v65) egy gomb 1 mp-ig nem nyomható újra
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
  renderer.toneMapping = THREE.NoToneMapping; desk.on = false; pcHelp.style.display = 'none';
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
const desk = { wp: [-0.1, -0.06, -0.28], wq: [-0.6435, 0, -1.5708], tucked: false, on: false, yaw: 0, pitch: 0, keys: new Set(), lmb: false, rmb: false, mon: null, punch: { left: 0, right: 0 }, pushNext: 0,
  rps: 0, gun: false, self: false, cur: { left: DESK_POSE.out.left.clone(), right: DESK_POSE.out.right.clone() },
  off: { left: DESK_POSE.out.left.clone(), right: DESK_POSE.out.right.clone() } };
const DESK_HEAD = 1.5, DESK_HAND_SPEED = 3.2;
const DESK_HELP = pcHelp ? pcHelp.textContent : '';
// (v74) PC KEY BOARD: a megszokott irányítás (alap); VR KEY BOARD: a régi (a karokkal evezel)
const PC_HELP = `KATTINTS a képre: egér = nézés
W A S D = mozgás   SPACE = ugrás   SHIFT = gyorsabb
E vagy CTRL = tárgy felvétele (nyitott ládából is)   Q = láda nyitása
E / X / JOBB KLIKK = gomb, ajtó, barkácsasztal
BAL KLIKK = lövés / használat (üres kézzel: jobb ujj)   C = bal ujj
F = fegyver a karodra / hátadra, vissza a kezedbe (rulettben: magad felé fordítod)
B = háti táska   G = eldobás   R = töltény a fegyverbe
ALT = gép, tábla vagy barkácsasztal kurzorral (újra ALT = ki)
JOBB KLIKK = ütés / távcső / szörnyként elkapás
KALAPÁCS + FA DARAB: a kék deszka mutatja, hova kerül, BAL KLIKK = odaütöd   BALTA = kiszeded
CSÁKÁNY (3 vas + 2 bot): a kék körvonalas vas roncsokat ütöd szét vele = vas darabok
H = fejlámpa le / fel   Z = mindent leveszel magadról (a kezedbe, ha tele van: a földre)
TITKOS LABOR: a jobb alsó sarokban látod a pénzed, az életed és hogy mikor vérzel el
1 2 3 = papír, olló, kő   NYILAK, ENTER = rulett
K = súgó elrejtése`;
let pcKeys = load('lab_keys', 'pc') === 'vr' ? 'vr' : 'pc';
const newK = () => pcKeys === 'pc';
function setPcKeys(v) { pcKeys = v; store('lab_keys', v); desk.keys.clear(); desk.lmb = desk.rmb = false; desk.tucked = false; desk.off.left.copy(DESK_POSE.out.left); desk.off.right.copy(DESK_POSE.out.right); deskHelp(); screenDirty = true; }
function deskHelp() { if (pcHelp) pcHelp.textContent = desk.helpOff ? 'K = irányítás súgó' : newK() ? window.LAB_HELP_EN || PC_HELP : DESK_HELP + '\n\nKAROK (R): ' + (desk.tucked ? 'BEHÚZVA' : 'KINYÚJTVA'); }
function deskLock() { try { const p = renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
const _dq = new THREE.Quaternion(), _dq2 = new THREE.Quaternion(), _dv = new THREE.Vector3(), _de = new THREE.Euler(0, 0, 0, 'YXZ');
const DESK_HAND_Q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);   // ujjak előre, hüvelyk fel
function deskSel() {                  // melyik kéz(ek)et irányítod most
  if (newK()) return [];
  const q = desk.keys.has('q'), e = desk.keys.has('e');
  return q && e ? ['left', 'right'] : q ? ['left'] : e ? ['right'] : [];
}
function startPC() {
  ensureAudio();
  desk.on = true; startScreen.style.display = 'none'; pcHelp.style.display = 'block'; deskHelp();
  renderer.toneMapping = THREE.CustomToneMapping; GFX.t = -6; try { renderer.compileAsync(scene, camera).catch(() => {}); } catch (e) {}      // (v71) sötétebb PC kép; az anyagok előre lefordulnak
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
// (v74) ALT: belépsz a gépbe / a tábla / a barkácsasztal képernyőjébe, kurzorral kattinthatsz; újra ALT: kilépsz
desk.foc = null; desk.cx = desk.cy = 0;
function deskFocus(m, p = null) {
  if (me.dead) return; desk.mon = m; desk.foc = p; desk.keys.clear(); desk.lmb = desk.rmb = false; vel.set(0, 0, 0); beep(700, 0.05);
  try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {}
  const c = document.getElementById('pcCross'); if (c) c.style.display = 'none';
}
function deskUnfocus(lock = true) {
  if (!desk.mon) return; desk.mon = desk.foc = null; pc.cap = false; screenDirty = true; desk.keys.clear(); me.tunH = null; beep(400, 0.05); if (lock) deskLock();
  camera.position.set(0, DESK_HEAD, 0); camera.updateMatrixWorld(true);
  const c = document.getElementById('pcCross'); if (c) c.style.display = 'block';
}
const _cuN = new THREE.Vector2(), _cuO = new THREE.Vector3(), _cuD = new THREE.Vector3(), _cuR = new THREE.Raycaster();
function deskCursor() { _cuN.set(desk.cx / innerWidth * 2 - 1, 1 - desk.cy / innerHeight * 2); camera.updateMatrixWorld(true); _cuR.setFromCamera(_cuN, camera); _cuO.copy(_cuR.ray.origin); _cuD.copy(_cuR.ray.direction); }
function deskCursorClick() {
  deskCursor();
  if (desk.foc) { ECO.cursorClick(desk.foc, _cuO, _cuD); return; }
  _cuR.far = 4; const L = []; scene.traverse(o => { if (o.isMesh && (o.material === scrMat || (o.userData.code && o.geometry))) L.push(o); });
  const h = _cuR.intersectObjects(L, false)[0]; if (!h) return;
  if (h.object.userData.code) { pressKey(h.object.userData.code, keys.find(k => k.mesh === h.object)); return; }
  screenClick(h.uv.x * SCR_W, (1 - h.uv.y) * SCR_H);
}
const pttTakes = c => voice.mode === 'ptt' && !desk.mon && c === voice.bind.pc[0];      // a beszéd gombja semmi mást nem csinál közben
window.addEventListener('keydown', e => {
  if (!desk.on) return;
  if (pttTakes(e.code || e.key)) { e.preventDefault(); return; }
  if (pc.cap && desk.mon) { e.preventDefault(); if (!e.repeat && e.key !== 'Alt') { if (e.key === 'Escape') { pc.cap = false; screenDirty = true; } else pttBind(e.code || e.key, e.key === ' ' ? 'SPACE' : e.key); } return; }
  if (e.key === 'Alt') {
    e.preventDefault(); if (e.repeat) return;
    if (desk.mon) deskUnfocus(); else { const q = ECO && ECO.focusPanel(); if (q) deskFocus(q.c, q.p); else { const m = deskNearMonitor(); if (m) deskFocus(m); } }
    return;
  }
  if (desk.mon) {
    // a monitorban: amit a billentyűzeten nyomsz, az a gépen is megnyomódik
    e.preventDefault();
    if (e.key === 'Escape') { deskUnfocus(); return; }
    if (e.repeat) return;
    if (desk.foc) { if (['e', 'x'].includes(e.key.toLowerCase())) deskUnfocus(); return; }
    const k = DESK_KEYMAP[e.key] || (/^[a-zA-Z0-9]$/.test(e.key) ? e.key.toUpperCase() : null);
    if (k && (k.length > 1 || keys.some(x => x.code === k))) {
      pressKey(k);      // (v74) PC-n nincs várakozás: egy lenyomás = egy betű (a nyomva tartás ismétlését a fenti e.repeat szűri)
    }
    return;
  }
  const k = e.key.toLowerCase();
  if (newK()) { deskKeyPC(e, k); return; }
  if (['q', 'e', 'a', 'b', 'c', 'd', 'f', 'g', 'x', 'y', 'w', 's', 'r', 'k', '1', '2', '3', '4', '5', 'shift'].includes(k) || e.key === 'Shift') e.preventDefault();
  if (k === 'k' && !e.repeat) { desk.helpOff = !desk.helpOff; deskHelp(); }
  if (k === 'x' && !e.repeat) { if (!sgDeskX() && !lbDeskX() && !deskTear() && !deskGun() && !(ECO && ECO.deskX()) && !deskItemPick()) deskUse(); }
  if (k === 'n' && !e.repeat && ECO) ECO.packButton();      // (v68) háti táska
  if (k === 't' && !e.repeat && ECO) ECO.deskReload();      // (v68) betárazás lőszer dobozból
  if (k === 'g' && !e.repeat) deskItemDrop();
  if (k === 'v' && !e.repeat) deskPump();                // (v50) sörétes puska felhúzása
  if (k === 'y' && !e.repeat) holsterButton();
  if (k === 'h' && !e.repeat) deskLamp();                // (v67) fejlámpa fel / le
  if (k === 'f' && !e.repeat && (sgDeskF() || lbDeskF())) { } else if (k === 'f' && !e.repeat) { if (desk.gun) { desk.self = !desk.self; beep(desk.self ? 300 : 500, 0.06, 0.05, 'square'); } else if (!deskPill() && !me.dead && (holsterOK() || ECO.wearing())) deskStoredDraw(); }   // (v52) láda közelében előbb a láda   // (v51) F = új példány a csuklódról / hátadról
  if (e.key === ' ') { e.preventDefault(); if (!e.repeat) { desk.bigUntil = gameT + 1.0; deskHop(false, true); } }
  // (v49) A / D: a BAL / JOBB kar egy teljes evezés: leér a földre, hátrahúzza a testet, felemeli, visszaviszi (a VR-os fizikával mozogsz)
  if ((k === 'a' || k === 'd') && !e.repeat) deskStroke(k === 'a' ? 'left' : 'right');
  if ('ws'.includes(k) && k.length === 1 && !e.repeat) { desk.keys.add(k); deskHop(); }
  if (k === 'r' && !e.repeat) {
    desk.tucked = !desk.tucked; const P_ = desk.tucked ? DESK_POSE.in : DESK_POSE.out;
    desk.off.left.copy(P_.left); desk.off.right.copy(P_.right); deskHelp(); beep(desk.tucked ? 520 : 760, 0.06, 0.05, 'sine');
  }
  // (v62) BLÖFF: nyilak = lap váltás, Enter = bedobás
  if ((k === 'arrowleft' || k === 'arrowright' || k === 'enter') && !e.repeat) { if (sgDeskKey(k) || lbDeskKey(k) || vkDeskKey(k)) e.preventDefault(); }
  desk.keys.add(k === 'shift' ? 'shift' : k);
});
window.addEventListener('keyup', e => { if (!desk.on) return; if (e.key === 'Alt') e.preventDefault(); desk.keys.delete(e.key.toLowerCase()); });
// ---- (v74) PC KEY BOARD ----
function deskKeyPC(e, k) {
  if (!/^f\d+$/.test(k)) e.preventDefault(); desk.keys.add(k); if (e.repeat) return;
  if (k === 'control') desk.ctrlT = performance.now();
  if (k === ' ') desk.jumpT = gameT + 0.16;
  else if (k === 'e' || k === 'x') deskAct();
  else if (k === 'control') { if (!deskTakeLid()) deskItemPick(); }
  else if (k === 'q') deskChestKey();
  else if (k === 'b' || k === 'n') { if (ECO) ECO.packButton(); }
  else if (k === 'f') deskWearKey();
  else if (k === 'g') deskItemDrop();
  else if (k === 'r' || k === 't') { if (ECO) ECO.deskReload(); }
  else if (k === 'v') deskPump();
  else if (k === 'y') holsterButton();
  else if (k === 'h') deskLamp();
  else if (k === 'z') { if (ECO) ECO.stripAll(); }
  else if (k === 'k') { desk.helpOff = !desk.helpOff; deskHelp(); }
  else if (k === 'arrowleft' || k === 'arrowright' || k === 'enter') { void (sgDeskKey(k) || lbDeskKey(k) || vkDeskKey(k)); }
}
// CTRL + W a böngészőben bezárná a lapot: ilyenkor előbb rákérdez
window.addEventListener('beforeunload', e => { if (desk.on && (desk.keys.has('control') || performance.now() - (desk.ctrlT || -1e9) < 1200)) { e.preventDefault(); e.returnValue = ''; } });
// a célkereszt alatti gomb
function deskAimBtn() {
  getHead(_dv); camera.getWorldDirection(_v2); let bp = 0.13, aim = null;
  for (const b of buttons) { if (!b.g.visible) continue; _v1.subVectors(b.center, _dv); const t = _v1.dot(_v2); if (t <= 0 || t > 2.1) continue; const p = _v1.addScaledVector(_v2, -t).length(); if (p < bp) { bp = p; aim = b; } }
  return aim;
}
function deskPressAim() { const b = deskAimBtn(); if (!b) return false; if (b.cool <= 0) { b.cool = 0.7; b.pressT = 0.2; beep(520, 0.08); b.onPress(); } return true; }
function deskLid(open) {          // a legközelebbi SAND BOX / PVP láda (1,9 m-en belül); open: csak a nyitott
  getHead(_dv); let best = -1, bd = 1.9;
  chests.forEach((c, ci) => { if (!c.g || !c.g.visible || (open && !c.open)) return; c.g.getWorldPosition(_v2); const d = Math.hypot(_v2.x - _dv.x, _v2.z - _dv.z); if (d < bd && Math.abs(_v2.y - _dv.y) < 2.5) { bd = d; best = ci; } });
  return best;
}
const deskTakeLid = () => { const i = deskLid(true); return i >= 0 && chests[i].hasPill && deskPill(); };
function deskChestKey() {
  if (me.dead) return; if (ECO && ECO.chestNear()) return;
  const i = deskLid(false); if (i >= 0) { emit({ e: 'lid', ci: i, o: chests[i].open ? 0 : 1 }); beep(300, 0.06, 0.05, 'square'); }
}
function deskAct() {              // E / X
  if (sgDeskX() || lbDeskX() || deskTear() || deskGun() || me.dead) return true;
  if (deskPressAim() || (ECO && (ECO.benchOpen() || ECO.deskX())) || deskTakeLid() || deskItemPick()) return true;
  deskUse(true); return true;
}
function deskWearKey() {          // F
  if (sgDeskF() || lbDeskF()) return;
  if (desk.gun) { desk.self = !desk.self; beep(desk.self ? 300 : 500, 0.06, 0.05, 'square'); return; }
  if (me.dead) return;
  if (hands.some(h => h.item && h.item.k !== 'laser')) { holsterButton(); return; }
  if ((holsterOK() || ECO.wearing()) && deskStoredDraw()) return;
  if (me.pack) holsterButton();
}
function deskRmbPC() {            // jobb klikk: gomb / barkácsasztal, különben ütés (távcsöves puskával nagyítás)
  if (me.dead) return;
  if (hands.some(h => h.item && isLongK(h.item.k) && E8.AT.scope(h.item.at | 0))) return;
  if (!(me.form > 0) && (deskPressAim() || (ECO && ECO.benchOpen()))) { desk.rmb = false; return; }
  deskRMB();
}
// járás: W A S D; a kezek csak mutatják (nem tapadnak meg), így csak gombnyomásra mozogsz
const WALK_V = 3.8, RUN_V = 6, gait = { air: 0, ph: 0, amp: 0, v: 0, mx: 0, mz: -1, sw: [false, false] }, walkV = new THREE.Vector2();
const RIDE = 0.36;
function deskRide(dt, dx, dz) {          // alacsony helyen magától lehúzódik
  let g = 0;
  if (me.form === 0 && !me.dead && !game.seat && !me.grabbed && !knockedMe()) {
    g = RIDE; getHead(_dv); const fl = _dv.y + bodyOff.y - rideY, top = fl - bodyOff.y + 0.22;
    for (const b of colliders) { if (b.min.y < fl + 0.3 || b.min.y > top + RIDE) continue; for (const s of [0, 0.3, 0.6]) { const x = _dv.x + dx * s, z = _dv.z + dz * s; if (x > b.min.x - 0.17 && x < b.max.x + 0.17 && z > b.min.z - 0.17 && z < b.max.z + 0.17) { g = Math.min(g, Math.max(0, b.min.y - top - 0.02)); break; } } }
  }
  rideY += Math.max(-3 * dt, Math.min(1.6 * dt, g - rideY));
}
function deskWalk(dt) {
  { const s = Math.hypot(walkV.x, walkV.y); deskRide(dt, s > 0.3 ? walkV.x / s : 0, s > 0.3 ? walkV.y / s : 0); }
  const K = desk.keys, gr = gameT - (me.groundT ?? -9) < 0.1, ok = !me.dead && !game.seat && !game.frozenAt && !desk.mon && !knockedMe() && !(me.fwT > gameT);
  if (me.downT > 0 || me.dead || game.seat) { walkV.set(0, 0); gait.v = 0; return; }
  me.deskPushT = Math.max(me.deskPushT || 0, 0.06);
  const f = ok ? (K.has('w') ? 1 : 0) - (K.has('s') ? 1 : 0) : 0, r = ok ? (K.has('d') ? 1 : 0) - (K.has('a') ? 1 : 0) : 0, on = !!(f || r), L = Math.hypot(f, r) || 1;
  const sp = on ? (K.has('shift') ? RUN_V : WALK_V) * (f < 0 ? 0.8 : 1) : 0, a = desk.yaw + rig.rotation.y, sn = Math.sin(a), cs = Math.cos(a);
  const tx = on ? (-sn * f + cs * r) / L * sp : 0, tz = on ? (-cs * f - sn * r) / L * sp : 0;
  if (ok) {
    if (!gr) walkV.set(vel.x, vel.z); const k = 1 - Math.exp(-(gr ? 13 : on ? 4 : 0.4) * dt);
    walkV.x += (tx - walkV.x) * k; walkV.y += (tz - walkV.y) * k; vel.x = walkV.x; vel.z = walkV.y;
    if ((K.has(' ') || desk.jumpT > gameT) && gr && gameT >= (desk.pushNext || 0) && vel.y < 0.4) { desk.jumpT = 0; desk.pushNext = gameT + 0.42; me.groundT = -9; vel.y = 4.6; if (!playSound('tap', null, 0.5)) beep(160, 0.06, 0.05, 'sine'); }
  } else walkV.set(vel.x, vel.z);
  gait.v = on && gr ? sp : 0; if (on) { gait.mx += (r / L - gait.mx) * Math.min(1, dt * 12); gait.mz += (-f / L - gait.mz) * Math.min(1, dt * 12); }
  gait.amp += ((on && gr ? 1 : 0) - gait.amp) * Math.min(1, dt * (on ? 12 : 9));
  gait.air += ((gr ? 0 : 1) - gait.air) * Math.min(1, dt * 10);
  if (gait.v) gait.ph = (gait.ph + dt * sp * 0.56 / (0.66 + sp * 0.09)) % 1;
}
// a kéz helye járás közben (üres kézzel mindkettő lép, ha van valami a kezedben, csak a másik)
function gaitHand(side, out) {
  const i = side === 'left' ? 0 : 1, h = handBySide(side), off = desk.off[side]; out.copy(off);
  if (h.item || h.grab || h.busy || me.pillHand === h || me.form || game.seat || me.grabbed || knockedMe() || desk.rmb || Math.abs(desk.punch[side]) > 0.02 || (!gait.v && (i ? desk.lmb : desk.keys.has('c')))) { gait.sw[i] = true; return false; }
  const u = (gait.ph + i * 0.5) % 1, S = 0.3 + gait.v * 0.018, fl = Math.max(-1.05, bodyOff.y - rideY + 0.02); let s, y;
  if (u < 0.56) { s = S - 2 * S * u / 0.56; y = fl; if (gait.sw[i]) { gait.sw[i] = false; if (gait.v) playSound('tap', h.vis, 0.22 + gait.v * 0.02); } } else { const q = (u - 0.56) / 0.44, e = q * q * (3 - 2 * q); s = -S + 2 * S * e; y = fl + Math.sin(q * Math.PI) * 0.3; gait.sw[i] = true; }
  s *= gait.amp; y = fl + (y - fl) * gait.amp; _dv.set((i ? 1 : -1) * 0.29 + gait.mx * s, y, -0.2 + gait.mz * s); out.set((i ? 1 : -1) * 0.34, -0.45, -0.34).lerp(_dv, 1 - gait.air); return true;      // állva a két kezére támaszkodik
}
const _gaT = new THREE.Vector3();
window.addEventListener('blur', () => desk.keys.clear());
window.addEventListener('mousedown', e => {
  if (!desk.on) return;
  if (pttTakes('Mouse' + e.button)) { e.preventDefault(); return; }
  if (desk.mon) { if (e.target !== renderer.domElement) return; e.preventDefault(); desk.cx = e.clientX; desk.cy = e.clientY; if (pc.cap) pttBind('Mouse' + e.button, ['BAL KLIKK', 'GÖRGŐ', 'JOBB KLIKK'][e.button] || 'EGÉR ' + (e.button + 1)); else if (e.button === 0) deskCursorClick(); return; }
  if (e.button > 2 || e.button === 1) e.preventDefault();
  if (newK() && e.button === 2) { desk.rmb = true; deskRmbPC(); return; } if (e.button === 0 && deskSlam()) return; if (e.button === 0 && (sgMouse() || lbMouse() || vkMouse())) return; if (e.button === 0) desk.lmb = true; if (e.button === 2) { desk.rmb = true; deskRMB(); } });
window.addEventListener('mouseup', e => { if (e.button === 0) desk.lmb = false; if (e.button === 2) desk.rmb = false; });
window.addEventListener('contextmenu', e => { if (desk.on) e.preventDefault(); });
function deskClampOff(o, side) {
  const sx = side === 'left' ? -1 : 1;
  o.x = Math.min(0.8, Math.max(-0.8, o.x)); if (o.x * sx < -0.35) o.x = -0.35 * sx;
  o.y = Math.min(0.45, Math.max(-1.35, o.y)); o.z = Math.min(0.15, Math.max(-0.8, o.z));
  if (o.length() > 0.95) o.setLength(0.95);
}
window.addEventListener('mousemove', e => {
  desk.cx = e.clientX; desk.cy = e.clientY;
  if (!desk.on || desk.mon || document.pointerLockElement !== renderer.domElement) return;
  const dx = e.movementX || 0, dy = e.movementY || 0, sel = deskSel();
  if (!sel.length) {
    const ms8 = ECO && ECO.zoom ? 0.0007 : 0.0025; desk.yaw -= dx * ms8; desk.pitch = Math.min(1.45, Math.max(-1.45, desk.pitch - dy * ms8));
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
  if (desk.mon && me.dead) deskUnfocus();
  if (newK()) deskWalk(dt); else rideY = 0;
  // WASD nyomva tartva: folyamatosan ugrál (ha földön van)
  if (!newK() && !desk.mon && (['w', 's', ' '].some(k => desk.keys.has(k)) || gameT < (desk.bigUntil || 0))) deskHop(true);
  if (!newK()) for (const s of ['left', 'right']) if (!desk.stroke[s] && desk.keys.has(s === 'left' ? 'a' : 'd') && !desk.mon) deskStroke(s);   // nyomva tartva: újabb evezés
  // csak a saját körödben lehet nálad a revolver; kő papír olló választás csak párbajkor él
  if (!(game.mode === 'rr' && game.ph === 'play' && rr.h === myIdOr() && (rr.st === 'turn' || rr.st === 'after') && game.seat)) desk.gun = desk.self = false;
  if (!(game.mode === 'rr' && game.ph === 'play' && (rr.st === 'duel' || rr.st === 'dres'))) desk.rps = 0; else if (!desk.mon) desk.rps = desk.keys.has('1') ? 2 : desk.keys.has('2') ? 3 : desk.keys.has('3') ? 1 : desk.rps;
  _dq.setFromAxisAngle(_YAX, desk.yaw);                  // csak a vízszintes nézés forgatja a kezeket
  if (desk.mon) {
    // a monitor elé lépsz: a kamera a képernyőre néz (a test marad)
    if (desk.foc) ECO.focusEye(desk.foc, _dv); else _dv.copy(desk.mon).add(new THREE.Vector3(0, 0.1, 0.78));
    rig.updateMatrixWorld(true);
    const m = new THREE.Matrix4().lookAt(_dv, desk.foc ? desk.mon : _v2.copy(desk.mon).add(_v1.set(0, -0.1, 0)), _YAX); _dq2.setFromRotationMatrix(m);
    camera.position.copy(rig.worldToLocal(_dv.clone()));
    camera.quaternion.copy(rig.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(_dq2));
    if (camera.position.length() > 6) deskUnfocus();
  } else {
    camera.position.set(0, DESK_HEAD, 0); if (pcA.lean > 0) { _dv.copy(pcA.leanV); rig.worldToLocal(_dv).sub(camera.position); _dv.setLength(Math.min(_dv.length(), pcA.lean)); camera.position.add(_dv); }   // (v65) odahajol
    if (deskShake > 0) deskShake = Math.max(0, deskShake - dt * 2.2);   // (v45) robbanás: rázkódik a kép (csak PC-n)
    const shk = deskShake * deskShake * 0.06;
    _de.set(desk.pitch + (Math.random() - 0.5) * shk, desk.yaw + (Math.random() - 0.5) * shk, (Math.random() - 0.5) * shk * 0.6);
    if (pcA.lw > 0) { _de.x += (pcA.lp - desk.pitch) * pcA.lw; _de.y += (pcA.ly - desk.yaw) * pcA.lw; }      // (v65) animáció: a fej odanéz
    { const sw = vkSway(); if (sw) { _de.x += sw[1]; _de.y += sw[0]; _de.z += sw[2]; } }                        // (v65) részeg: a fej magától mozog
    if (newK() && gait.amp > 0.02) { camera.position.y += Math.sin(gait.ph * 12.566) * 0.012 * gait.amp; _de.z += Math.sin(gait.ph * 6.283) * 0.006 * gait.amp; }
    camera.quaternion.setFromEuler(_de);
  }
  camera.updateMatrixWorld(true);
  updatePCAnim(dt);
  const sel = deskSel(), RI = handBySide('right'), LI = handBySide('left'), act = sel.length ? sel : newK() && !RI.item && LI.item ? ['left'] : ['right'];
  for (const h of hands) {
    const side = h.side === 'left' ? 'left' : 'right', o = desk.cur[side];
    { const st = desk.stroke[side], wk = newK() && !desk.mon && gaitHand(side, _gaT), tg = st ? deskStrokeTarget(h, side, st, dt) : wk ? _gaT : desk.off[side], d = _dv.subVectors(tg, o), L_ = d.length(), mx = (st ? st.spd : wk ? 14 : DESK_HAND_SPEED) * dt; if (L_ > mx) o.addScaledVector(d, mx / L_); else o.copy(tg); }
    desk.punch[side] -= Math.sign(desk.punch[side]) * Math.min(Math.abs(desk.punch[side]), 1 / 60 * 4);   // W: előre, S: hátra lendül
    _dv.copy(o); _dv.z -= desk.punch[side] * 0.25;         // ugrásnál a kéz lendül
    h.grip.position.set(0, DESK_HEAD, 0).add(_dv.applyQuaternion(_dq));
    if (side === 'right' && desk.gun && desk.self && !desk.mon) h.grip.position.set(0, DESK_HEAD, 0).add(_dv.set(0.27, -0.03, 0.02).applyQuaternion(camera.quaternion));   // F: a revolver a fejedhez
    h.grip.quaternion.copy(_dq).multiply(DESK_HAND_Q);
    if (!desk.mon) pcHandOverride(h, side);
    if (side === 'right' && !desk.mon && desk.keys.has('o') && ECO && ECO.watchOn()) { h.grip.position.set(0, DESK_HEAD, 0).add(_dv.set(...desk.wp).applyQuaternion(camera.quaternion)); h.grip.quaternion.copy(camera.quaternion).multiply(_dq2.setFromEuler(_de.set(...desk.wq))); }      // (v75) O: az órádra nézel
    h.grip.updateMatrix(); h.grip.matrixWorldNeedsUpdate = true;
    // célzó sugár: amerre nézel
    h.ray.position.copy(h.grip.position); _de.set(desk.pitch, desk.yaw, 0); h.ray.quaternion.setFromEuler(_de);
    h.ray.updateMatrix(); h.ray.matrixWorldNeedsUpdate = true;
    const mine = act.includes(h.side) && !desk.mon, b = h.gamepad.buttons;
    const set = (i, v) => { b[i].pressed = v; b[i].touched = v; b[i].value = v ? 1 : 0; };
    set(0, (mine && desk.lmb) || (side === 'right' && desk.rmb && !!h.grab)); set(1, mine && desk.rmb);   // jobb klikkel fogott játékos: amíg nyomod, fogod
    if (newK()) { set(4, false); set(5, !desk.mon && desk.lmb && me.pillHand === h); if (side === 'left' && !act.includes('left')) set(0, !desk.mon && desk.keys.has('c')); }
    else { set(4, mine && desk.keys.has('c')); set(5, mine && desk.keys.has('b')); }
    h.active = true;
  }
}
// (v66) PC: szörnyként fogott játékos + bal klikk -> teljes erővel előre, a falhoz vágja
function deskSlam() {
  const h = me.form > 0 && !me.dead && hands.find(x => x.grab); if (!h) return false;
  h.throwSpd = 14; releaseGrab(h, true); desk.punch.right = 1; return true;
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
// PC: A / D -> a BAL / JOBB kezével ellöki magát előre (mint egy kézzel tolt lépés), S -> hátra.
//  Kinyújtott karral (R) nagyobbat lök, behúzottal kisebbet. W magában semmi; SPACE = nagy ugrás, W+SPACE = nagy ugrás előre.
function deskHop(auto, big) {
  big = big || gameT < (desk.bigUntil || 0) || desk.keys.has(' ');
  if (me.dead || me.grabbed || game.seat || game.frozenAt || gameT < (desk.pushNext || 0)) return;
  if (auto && !(vel.y > -0.6 && vel.y < 0.35)) return;          // nyomva tartva csak földről ugrik újra
  if (gameT - (me.groundT ?? -9) > 0.12) return;               // (v47) a levegőben nem lehet lökni (A/D gyors nyomkodás = repülés hiba)
  const kl = false, kr = false, ad = false;   // (v49) az A / D már nem ugrik: evezés a karral (deskStroke)
  const f = (big && desk.keys.has('w') ? 1 : 0) - (desk.keys.has('s') ? 1 : 0), r = 0;
  if (!f && !r && !big) return;
  if (!big && !(vel.y > -0.6 && vel.y < 0.35)) return;          // A / D / S: csak földről (a levegőben nem lehet tovább lökni)
  if (big && !(vel.y > -0.6 && vel.y < 0.35)) return;           // SPACE: csak földről (nincs végtelen ugrás a levegőben)
  camera.getWorldDirection(_dv); _dv.y = 0; if (_dv.lengthSq() < 1e-6) return; _dv.normalize();
  const fx = _dv.x, fz = _dv.z;                                    // előre, és jobbra = (-fz, fx)
  _dv.set(fx * f - fz * r, 0, fz * f + fx * r); if (_dv.lengthSq() > 1e-6) _dv.normalize();
  desk.pushNext = gameT + (big ? 0.7 : ad && f > 0 ? 0.32 : 0.45); desk.lastHopT = gameT; if (big) desk.bigUntil = 0;
  // SPACE: nagy ugrás (felfelé, és ha W/A/S/D is nyomva van, arra is nagyobbat)
  vel.copy(_dv).multiplyScalar(big ? 6.2 : desk.tucked ? 3.0 : 5.2); vel.y = big ? 4.6 : desk.tucked ? 1.5 : 2.1;
  me.deskPushT = 0.28;                                    // ennyi ideig a kezek nem tapadnak vissza
  wasTouching = false; velHistory.length = 0;            // (különben az elengedés nullázná a lendületet, ha a kéz a földön volt)
  for (const h of hands) { h.touching = false; h.wall = false; }
  if (ad && f > 0 && !big) { if (kl) desk.punch.left = -1; if (kr) desk.punch.right = -1; }   // a lökő kéz hátrafelé húzódik (mint egy evezés)
  else desk.punch.left = desk.punch.right = f >= 0 ? 1 : -1;
  if (!playSound('tap', null, 0.5)) beep(160, 0.06, 0.05, 'sine');
}
// (v49) PC evezés: A / D = az egyik kar leér a földre (megtapad), hátrahúzza a testet előre, felemeli, visszaviszi előre.
//  Ugyanaz a fizika, mint VR-ban (a kéz a földön tapad, elengedéskor a lökés lendülete visz tovább) -> nem lehet vele repülni.
desk.stroke = { left: null, right: null };
const _dsT = new THREE.Vector3();
function deskStroke(side) {
  if (me.dead || desk.mon || game.seat || me.grabbed) return;
  if (desk.stroke[side]) return;
  desk.stroke[side] = { ph: 0, t: 0, y: 0, spd: 5.5 };
}
function deskStrokeTarget(h, side, st, dt) {
  const sx = side === 'left' ? -1 : 1, o = desk.cur[side];
  st.t += dt;
  if (st.ph === 0) {                       // le a földre (amíg hozzá nem ér)
    _dsT.set(sx * 0.24, -1.25, -0.48); st.spd = 3.5;
    if ((h.touching && !h.wall) || o.y < -1.2 || st.t > 0.6) { st.ph = 1; st.t = 0; st.y = o.y; }
  } else if (st.ph === 1) {                // hátrahúzza (kicsit lefelé is nyom: a test előre és fel indul)
    _dsT.set(sx * 0.24, st.y - 0.05, 0.14); st.spd = 4.6;
    if (o.z > 0.12 || st.t > 0.45) { st.ph = 2; st.t = 0; }
  } else if (st.ph === 2) {                // felemeli (nem húzza előre a földön)
    _dsT.set(sx * 0.27, -0.18, 0.1); st.spd = 6;
    if (o.y > -0.3 || st.t > 0.35) { st.ph = 3; st.t = 0; }
  } else {                                 // vissza az alap pózba
    _dsT.copy(desk.off[side]); st.spd = 6;
    if (o.distanceTo(_dsT) < 0.03 || st.t > 0.4) desk.stroke[side] = null;
  }
  return _dsT;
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
  desk.hitNext = gameT + 0.8; if (bdDesk('fist', 1.7)) return;
  let hit = null, bd = 1.5;
  for (const [id, r] of net.remotes) {
    if (r.d || r.m === 0 || !r.avatar || r.k || !canKO(id, 1) || !canHurtRemote(r)) continue;
    for (const sp of r.avatar.bodySpheres()) { const L_ = score(sp.c); if (L_ !== null && L_ - sp.r < bd) { bd = L_ - sp.r; hit = id; } }
  }
  for (const n of bots) { if (!n.alive || !n.mon || !n.shown || !n.avatar || !canKO(n.id, 1)) continue; for (const sp of n.avatar.bodySpheres()) { const L_ = score(sp.c); if (L_ !== null && L_ - sp.r < bd) { bd = L_ - sp.r; hit = n.id; } } }
  if (hit) { const kd = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize().multiplyScalar(1.8); emit({ e: 'ko', to: hit, t: KO_MONSTER_T, m: 1, v: A3(kd) }); if (!playSound('punch', null, 0.8)) beep(120, 0.12, 0.08, 'square'); }
  else beep(200, 0.04, 0.03, 'sine');
}
// PC: F a láda közelében = kiveszi belőle a pirulát (ha csukva van, ki is nyitja); a jobb kezedbe kerül
function deskPill() {
  if (me.dead || me.pillHand) return false;
  getHead(_dv);
  let best = -1, bd = 1.6;
  chests.forEach((c, ci) => { if (!c.g || !c.g.visible || !c.hasPill) return; c.g.getWorldPosition(_v2); const d = Math.hypot(_v2.x - _dv.x, _v2.z - _dv.z); if (d < bd) { bd = d; best = ci; } });
  if (best < 0) return false;
  const c = chests[best], h = handBySide('right');
  if (c.lootM) {   // (v52) tárgy a ládában
    const hh = itemFree(h) ? h : itemFree(handBySide('left')) ? handBySide('left') : null; if (!hh) return false;
    if (!c.open) emit({ e: 'lid', ci: best, o: 1 });
    if (!canTake(hh, c.loot)) return true;
    giveItem(hh, c.loot); emit({ e: 'pill', ci: best }); return true;
  }
  if (!c.open) emit({ e: 'lid', ci: best, o: 1 });
  me.pillHand = h; me.pillFrom = best; beep(880, 0.1, 0.05, 'sine');
  emit({ e: 'pill', ci: best });
  return true;
}
// PC: X a saját körödben az orosz rulettben = a revolver felvétele / letétele (bal klikk = lövés, F = maga felé)
function deskGun() {
  if (!(game.mode === 'rr' && game.sub === 'rand' && game.ph === 'play' && rr.h === myIdOr() && (rr.st === 'turn' || rr.st === 'after') && game.seat && !me.dead)) return false;
  desk.gun = !desk.gun; if (!desk.gun) desk.self = false;
  beep(desk.gun ? 400 : 250, 0.05, 0.05, 'square');
  return true;
}
// PC: X a gomb közelében = megnyomja, láda közelében = kinyitja / becsukja
function deskUse(noLid) {
  if (me.dead) return;
  getHead(_dv);
  let best = null, bd = 1.4;
  for (const b of buttons) { if (!b.g.visible || b.cool > 0) continue; const d = b.center.distanceTo(_dv); if (d < bd) { bd = d; best = b; } }
  // (v54) ha a célkereszt egy gombra mutat (pl. sűrűn egymás melletti gombok), az nyomódik meg
  { camera.getWorldDirection(_v2); let bp = 0.11, aim = null;
    for (const b of buttons) { if (!b.g.visible || b.cool > 0) continue; _v1.subVectors(b.center, _dv); const t = _v1.dot(_v2); if (t <= 0 || t > 1.8) continue; const p = _v1.addScaledVector(_v2, -t).length(); if (p < bp) { bp = p; aim = b; } }
    if (aim) { best = aim; bd = aim.center.distanceTo(_dv); } }
  let bestC = -1, bc = 1.6;
  if (!noLid) chests.forEach((c, ci) => { if (!c.g || !c.g.visible) return; c.g.getWorldPosition(_v2); const d = Math.hypot(_v2.x - _dv.x, _v2.z - _dv.z); if (d < bc && d < bd) { bc = d; bestC = ci; } });
  if (bestC >= 0) { const c = chests[bestC]; emit({ e: 'lid', ci: bestC, o: c.open ? 0 : 1 }); beep(300, 0.06, 0.05, 'square'); return; }
  if (!best) { const md = nearMapDoor(_dv); if (md) { mapDoorToggle(md[0], md[1]); return; } }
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

renderer.xr.addEventListener('sessionstart', () => { rig.rotation.set(0, 0, 0); respawn(); for (const m of vrHeavy) m.visible = false; });
// (v49) a fizika csak a közeli ütközőket nézi (több ezer helyett pár tucat)
const _nearC = [];
function nearColliders(all, p, r) { _nearC.length = 0; if (dl && all === dl.colliders) return dlNear(p, r, _nearC); for (const b of all) if (b.distanceToPoint(p) < r) _nearC.push(b); return _nearC; }
renderer.xr.addEventListener('sessionend', () => {
  // (v65) kiléptél a VR-ból: elhagyod a szobát is, így a tested nem marad ott lebegve a többieknél a lobbyban
  if (game.mine) leaveGame('quit');
  leaveRoom(false); game.ph = 'idle'; game.players = []; game.alive = []; game.seekers = []; vk.tilt.identity();
  rig.rotation.set(0, 0, 0); respawn(); for (const m of vrHeavy) m.visible = true;
});

// ============================================================
//  HÁLÓZAT (PeerJS, P2P) – a szobát létrehozó gép a "host"
// ============================================================
const NET_DEAD = 6000;   // (v65) ennyi ms csend után a másik fél kilépettnek számít (lefagyott, elment a netje, levette a szemüveget)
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
let _micHint = false;
function micHint() { if (_micHint || voice.mic || RELAY.on) return; _micHint = true; showPts('NEM MEGY A KAPCSOLAT? ENGEDÉLYEZD A MIKROFONT!'); }      // mikrofon engedély nélkül a böngésző elrejti a gép helyi címét, így két PC nehezebben talál egymásra
// (v72) IP VÉDELEM. A WebRTC közvetlen kapcsolatnál a két gép megtudja egymás IP-címét, ezért:
//  1) vendég CSAK a szoba hostjával beszél: minden más gép kapcsolat-kérését eldobjuk, mielőtt a böngésző válaszolna rá (a válaszban lenne az IP)
//  2) a hang is a hoston át megy, a vendégek egymással nem kapcsolódnak
//  3) ha a kozvetito.json-ban van közvetítő (TURN) szerver: MINDEN kapcsolat csak azon át mehet, így a host sem látja senki IP-jét (és a hostét sem látja senki)
const RELAY = { ready: false, on: false, msg: '', p: null };
function showRelay() { let d = document.getElementById('ipMsg'); if (!d) { const a = document.getElementById('startMsg'); if (!a) return; d = document.createElement('div'); d.id = 'ipMsg'; d.style.cssText = 'font-size:14px;margin:6px;opacity:.9'; a.after(d); } d.style.color = RELAY.on ? '#7dffb0' : '#ffd890'; d.textContent = RELAY.msg ? 'IP védelem: ' + RELAY.msg : RELAY.on ? 'IP védelem: TELJES – senki sem láthatja az IP-címed' : 'IP védelem: RÉSZLEGES – csak a szoba hostja láthatja az IP-címed (a teljeshez közvetítő szerver kell)'; }
async function relayLoad() {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (;;) {
    try {
      const r = await fetch('kozvetito.json?t=' + Date.now(), { cache: 'no-store' });
      if (r.status === 404) break;
      if (!r.ok) throw new Error('NINCS NET');
      let j; try { j = await r.json(); } catch (e) { throw new Error('HIBÁS A kozvetito.json FÁJL'); }
      let L = j && j.iceServers;
      if (j && typeof j.cim === 'string' && j.cim) { const q = await fetch(j.cim, { cache: 'no-store' }); if (!q.ok) throw new Error('NEM VÁLASZOL A KÖZVETÍTŐ'); const k = await q.json(); L = k && k.iceServers || k; }
      L = (L ? [].concat(L) : []).filter(s => s && s.urls);
      if (!L.length && !(j && j.cim)) break;
      const T = L.map(s => ({ ...s, urls: [].concat(s.urls).filter(u => /^turns?:/i.test(u)) })).filter(s => s.urls.length);
      if (!T.length) throw new Error('NINCS BENNE TURN SZERVER');
      PEER_OPTS.config.iceServers = T; PEER_OPTS.config.iceTransportPolicy = 'relay'; RELAY.on = true; break;
    } catch (e) { RELAY.msg = String(e && e.message || 'HIBA'); if (/fetch|network/i.test(RELAY.msg)) RELAY.msg = 'NEM ELÉRHETŐ A KÖZVETÍTŐ'; showRelay(); await wait(4000); }      // hibánál NEM kapcsolódunk védelem nélkül
  }
  RELAY.ready = true; RELAY.msg = ''; showRelay();
}
RELAY.p = relayLoad();
function guardPeer(peer) {
  const orig = peer._handleMessage; if (typeof orig !== 'function') return peer;
  peer._handleMessage = function (m) {
    if (m && m.type === 'OFFER') { if (peer !== net.peer || !net.isHost) return; if (m.payload && m.payload.type === 'media' && !net.conns.has(m.src)) return; }
    return orig.call(peer, m);
  };
  return peer;
}
const CONN_TIMEOUT = 12000, CONN_TRIES = 3;
function sanitizeCode(c) { return c.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10); }

function sayBye() { const m = { t: 'bye' }; try { if (net.hostConn && net.hostConn.open) net.hostConn.send(m); } catch (e) {} for (const c of net.conns.values()) { try { c.send(m); } catch (e) {} } }
// host: egy vendég elment (kilépett / lefagyott / nincs netje): a teste azonnal eltűnik mindenkinél
function dropConn(conn) {
  if (net.conns.get(conn.peer) !== conn) return;
  net.conns.delete(conn.peer); net.states.delete(conn.peer); removeRemote(conn.peer);
  try { conn.close(); } catch (e) {}
}
// vendég: a host elment -> mindenki teste eltűnik, és újra csatlakozunk ugyanabba a szobába
function hostLost(code, session) {
  if (session !== net.session || !net.connected || net.isHost) return;
  setStatus('HOST KILÉPETT...');
  // hárman vagy többen játszottatok: a játékot a host vitte, nélküle nem folytatható (nincs győztes)
  if (game.ph === 'play' && game.alive.filter(id => id !== NET_PREFIX + code).length >= 2) onGameEvent({ e: 'gend', res: 'A HOST KILÉPETT', pl: [], win: [] });
  net.connected = false;
  for (const id of [...net.remotes.keys()]) removeRemote(id);
  try { if (net.hostConn) net.hostConn.close(); } catch (e) {}
  setTimeout(() => { if (session === net.session) joinRoom(code, true); }, 300 + Math.random() * 1500);
}
function leaveRoom(silent) {
  if (net.connected) sayBye();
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
  if (!RELAY.ready) { const s = ++net.session; setStatus(RELAY.msg || 'CSATLAKOZÁS...'); RELAY.p.then(() => { if (s === net.session) joinRoom(rawCode, isRetry, keepMM); }); return; }      // (v72) előbb tudni kell, van-e közvetítő
  if (!isRetry && !keepMM) net.mm = null;      // saját kód: csak abba a szobába megy
  if (!isRetry) { net.retries = 0; net.connFails = 0; net.netFails = 0; }
  leaveRoom(true);
  const session = net.session;
  net.room = code; net.synced = false;
  setStatus('CSATLAKOZÁS...');
  const peer = guardPeer(new Peer(undefined, PEER_OPTS));
  net.peer = peer; setupVoice(peer, session);
  let decided = false;
  const becomeHostOnce = () => { if (decided || session !== net.session) return; decided = true; becomeHost(code); };
  peer.on('open', id => {
    if (session !== net.session || net.connected) return;      // (v71) újracsatlakozás a közvetítőhöz: a szobában már bent vagyunk
    net.myId = id;
    const conn = peer.connect(NET_PREFIX + code, { reliable: true });
    // a host létezik (különben 'peer-unavailable' hibát kapnánk), csak a kapcsolat nem jön létre:
    // NEM leszünk host (az foglalt), hanem újra próbáljuk; nyilvános szobánál végül a következő szoba jön
    const connFailed = () => {
      if (decided || session !== net.session) return;
      decided = true;
      net.connFails = (net.connFails || 0) + 1; if (net.connFails > 1) micHint();
      if (net.connFails < CONN_TRIES) { setStatus('KAPCSOLÓDÁS A HOSTHOZ... (' + (net.connFails + 1) + '. PRÓBA)'); setTimeout(() => { if (session === net.session) joinRoom(code, true, true); }, 500); }
      else if (net.mm && net.mm.k < PUB_MAX) { net.mm.k++; setStatus('NEM ÉRHETŐ EL, KÖVETKEZŐ SZOBA...'); const k = net.mm.k; setTimeout(() => { if (session === net.session && net.mm) joinRoom('PUB' + k, false, true); }, 300); }
      else { leaveRoom(true); setStatus('NEM SIKERÜLT CSATLAKOZNI (HÁLÓZAT)'); }
    };
    const timer = setTimeout(connFailed, CONN_TIMEOUT);
    conn.on('error', () => { clearTimeout(timer); connFailed(); });
    conn.on('open', () => {
      if (session !== net.session) return;
      clearTimeout(timer); decided = true; net.connFails = 0; net.netFails = 0;
      net.hostConn = conn; net.isHost = false; net.connected = true; net.hostSeen = performance.now(); net.code = code;
      setStatus(net.mm ? 'ONLINE SZOBA ' + code + ' (VENDÉG)' : 'BENT VAGY (VENDÉG)');
    });
    conn.on('data', d => { if (session !== net.session) return; net.hostSeen = performance.now(); if (d && d.t === 'bye') hostLost(code, session); else if (net.connected || (d && d.t === 'full')) onClientData(d); });
    conn.on('close', () => hostLost(code, session));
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
  const peer = guardPeer(new Peer(NET_PREFIX + code, PEER_OPTS));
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
      conn._seen = performance.now(); net.conns.set(conn.peer, conn);
      screenDirty = true; if (ECO) setTimeout(() => { if (session === net.session && net.conns.get(conn.peer) === conn) ECO.syncTo(conn.peer); }, 400);      // (v68) a földön lévő tárgyak, ládák, trade szobák
    });
    conn.on('data', d => {
      if (session !== net.session || !d || net.conns.get(conn.peer) !== conn) return;   // (v65) aki már kilépett, attól nem fogadunk semmit (ne jöjjön vissza a teste)
      conn._seen = performance.now();
      if (d.t === 'bye') { dropConn(conn); return; }
      if (d.t === 'ev') { d.from = conn.peer; if (!acEvent(d, true)) return; handleEv(d); relayEv(d, conn.peer); return; }   // (v66) csak a szabályos esemény megy tovább
      if (d.t !== 's') return;
      d.id = conn.peer;
      if (!acState(d)) return;
      net.states.set(conn.peer, d);
      applyRemote(d);
    });
    conn.on('close', () => dropConn(conn));
  });
  peer.on('error', err => {
    if (session !== net.session) return;
    if (net.connected) net.retries = 0;      // (v71) míg nem voltunk elérhetők, más nyitotta meg ezt a szobát: átmegyünk hozzá, a vendégek is jönnek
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
  if (d.t === 'ev') { if (d.from !== net.myId && acFromHost(d)) handleEv(d); return; }
  if (d.t === 'all') {
    voLv = d.vl && typeof d.vl === 'object' ? d.vl : {};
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
    ms: me.missing, ...myItemState(), ht: me.hat || 0, fc: me.face || 0, bv: BUILD, pcm: desk.on ? 1 : 0,
    k: me.downT > 0 ? 1 : 0,
    fl: me.flungT > 0 ? 1 : 0,
    rv: rr.hold ? (rr.hold.side === 'left' ? 1 : 2) : 0, lp: me.lamp ? 1 : 0,
    g: 0, vi: viEnc(), ve: spec.on ? A3(spec.cam.position) : 0,
    rvq: rr.hold && rr.mesh ? (q => [r3(q.x), r3(q.y), r3(q.z), r3(q.w)])((game.sub === 'sg' && sg.gun ? sg.gun : game.sub === 'lb' && lb.revs[lbMyI()] ? lb.revs[lbMyI()] : rr.mesh).quaternion) : 0,
  };
}

function netTick() {
  if (!net.connected) return;
  // (v65) életjel figyelés: aki 6 mp-ig nem küld semmit, az kilépett. (ha a SAJÁT gépünk akadt meg, előbb kapnak 3 mp haladékot)
  { const now = performance.now(); if (now - (net.lastTick || now) > 2000) net.grace = now + 3000; net.lastTick = now;
    if (now > (net.grace || 0)) {
      if (net.isHost) { for (const c of [...net.conns.values()]) if (now - (c._seen || now) > NET_DEAD) dropConn(c); }
      else if (now - (net.hostSeen || now) > NET_DEAD) { hostLost(net.code, net.session); return; }
    } }
  // (v71) ha megszakadt a kapcsolat a PeerJS közvetítővel, az új játékosok nem találnának ide (külön szobába kerülnének): visszakapcsolódunk
  { const P = net.peer, now = performance.now(); if (P && P.disconnected && !P.destroyed && now - (net.reT || -1e9) > 5000) { net.reT = now; try { P.reconnect(); } catch (e) {} } }
  acTick();
  const st = myState();
  if (net.isHost) {
    const all = { t: 'all', p: [st, ...net.states.values()], w: worldState(), vl: voLv };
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
  if (p && +p.bv > BUILD) checkNewer();
  if (!net.isHost && p) { if (!acVec(p.h) || !acVec(p.l) || !acVec(p.r) || !acClean(p)) return; for (const k of [p.gl, p.gr]) if (typeof k === 'string' && k) acS(p.id).held[k] = acNow(); }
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
  r.ve = acVec(p.ve) ? p.ve : null;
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
  r.it = p.it || 0; r.ia = p.ia || 0; r.ha = p.ha | 0; r.ba = p.ba || 0; r.iq = p.iq || 0; r.ip = Array.isArray(p.ip) ? p.ip : 0; r.po = Array.isArray(p.po) ? p.po : 0; r.hs = p.hs | 0; r.bk = p.bk | 0; r.pcm = p.pcm | 0; r.ht = typeof p.ht === 'string' && HAT_BY_KEY[p.ht] ? p.ht : ''; r.fc = typeof p.fc === 'string' && HAT_BY_KEY[p.fc] ? p.fc : '';
  r.gl = gl; r.gr = gr; r.lp = p.lp | 0; r.pl = p.pl | 0; r.k = p.k | 0; r.fl = p.fl | 0; r.rv = p.rv | 0; r.g = p.g | 0; if (Array.isArray(p.rvq)) (r.rvq || (r.rvq = new THREE.Quaternion())).set(p.rvq[0], p.rvq[1], p.rvq[2], p.rvq[3]).normalize(); else r.rvq = null;
  if (p.c !== r.c && COLORS[p.c]) { r.c = p.c; r.handMat.color.setHex(COLORS[p.c].hex); if (r.avatar) r.avatar.setColor(COLORS[p.c].hex); }
  r.th.set(p.h[0], p.h[1], p.h[2]);
  if (p.q) r.tq.set(p.q[0], p.q[1], p.q[2], p.q[3]).normalize();
  r.tl.set(...p.l); r.tr.set(...p.r);
  if (p.lq && p.rq) {
    r.tlq.set(...p.lq).normalize(); r.trq.set(...p.rq).normalize();
    if (!r.lq) { r.lq = r.tlq.clone(); r.rq = r.trq.clone(); }
  }
  if (Array.isArray(p.f) && p.f.length === 6) r.tf = p.f;
  r.vi = viDec(p.vi);
}
function removeRemote(id) {
  const r = net.remotes.get(id); if (!r) return;
  if (ECO) ECO.removeWear(r); scene.remove(r.hl, r.hr, r.tag, r.pill); if (r.items) for (const m of r.items) if (m) scene.remove(m); if (r.hsMesh) scene.remove(r.hsMesh); if (r.bkM) for (const k in r.bkM) if (r.bkM[k]) scene.remove(r.bkM[k]); if (r.viM) for (const e of r.viM) if (e) scene.remove(e.m); { const f = lb.remoteFans.get(id); if (f) { scene.remove(f); lb.remoteFans.delete(id); } } if (r.dynSnd) for (const s of r.dynSnd) if (s) s.stop(); if (r.avatar) { scene.remove(r.avatar.root); r.avatar.dispose(); }
  for (const h of hands) if (h.grab && h.grab.id === id) { h.grab = null; h.busy = false; }
  r.tag.material.map.dispose(); r.tag.material.dispose();
  net.remotes.delete(id);
  screenDirty = true;
}
function updateRemotes(dt) {
  const k = 1 - Math.exp(-15 * dt);
  for (const [rid, r] of net.remotes) {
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
    if (r.avatar && !r.d && (r.k || r.fl || (r.flop && r.flop.tilt > 0.02))) flopAvatar(r.avatar, flopState(r), r.h, r.q, !!r.k, dt, rid, !!(r.k || r.fl));
    else if (r.avatar) r.flop = null, r.avatar.update(r.h, r.q,
      { p: r.l, q: r.lq, f: r.f.slice(0, 3) },
      { p: r.r, q: r.rq, f: r.f.slice(3, 6) }, dt);
    if (r.avatar && !r.d) bleedFx(r.avatar, dt);
    remoteItemsUpdate(r);
  }
}
window.addEventListener('beforeunload', () => leaveRoom(true));
window.addEventListener('pagehide', () => leaveRoom(true));
window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
// (v71) háttérben lévő böngésző lapon a rendes időzítő szinte megáll: külön szálról jön az ütem, így nem esik szét a szoba.
//  Ha a host lapja van háttérben, a játék ott is tovább megy (ellenfelek, ajtók), csak nem rajzol.
function netBeat() {
  netTick();
  if (document.hidden && desk.on && net.isHost && net.conns.size && !renderer.xr.isPresenting) for (let i = 0; i < 2; i++) { time += 1 / 30; updateDesk(1 / 30); stepGame(1 / 30, true); }
}
try {
  const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), ' + (1000 / NET_HZ) + ')'], { type: 'text/javascript' })));
  w.onmessage = netBeat;
} catch (e) { setInterval(netBeat, 1000 / NET_HZ); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { desk.keys.clear(); desk.lmb = desk.rmb = false; } });

// ============================================================
//  HANG CSEVEGÉS (közelségi): mindenki mindenkivel közvetlenül (PeerJS hívás),
//  a hang a beszélő fejéből jön és távolodva halkul; beszéd közben mozog a szája
// ============================================================
const VOICE_MAX_DIST = 16;       // ennél messzebbről már nem hallod
const voice = { mode: 'open', held: false, bind: null, mic: null, asking: false, err: null, silent: null, calls: new Map(), tried: new Map(), myAn: null, myBuf: null, myLevel: 0 };
showMic();
// ---- (v74) OPEN VOICE (mindig szól) / PUSH TO TALK (csak amíg nyomod a gombot; PC-n billentyű vagy egérgomb, VR-ban kontroller gomb) ----
voice.mode = load('lab_voice', 'open') === 'ptt' ? 'ptt' : 'open';
voice.bind = (() => { let b = null; try { b = JSON.parse(load('lab_ptt', 'null')); } catch (e) {} b = b && typeof b === 'object' ? b : {}; return { pc: Array.isArray(b.pc) ? b.pc : ['KeyV', 'V'], vr: Array.isArray(b.vr) ? b.vr : ['left', 3] }; })();
const VR_BTN = { 0: 'RAVASZ', 1: 'MARKOLAT', 3: 'BOTKORMÁNY', 4: 'A / X', 5: 'B / Y' };
const pttName = () => desk.on ? String(voice.bind.pc[1]).toUpperCase() : (voice.bind.vr[0] === 'left' ? 'BAL ' : 'JOBB ') + (VR_BTN[voice.bind.vr[1]] || voice.bind.vr[1]);
function setVoiceMode(m) { voice.mode = m; voice.held = false; store('lab_voice', m); screenDirty = true; }
function pttBind(a, b) { voice.bind[desk.on ? 'pc' : 'vr'] = [a, b]; store('lab_ptt', JSON.stringify(voice.bind)); pc.cap = false; voice.held = false; beep(880, 0.08); screenDirty = true; }
{ const set = (c, v) => { if (c === voice.bind.pc[0]) voice.held = v; };
  window.addEventListener('keydown', e => { if (desk.on && !pc.cap) set(e.code || e.key, true); }, true); window.addEventListener('keyup', e => set(e.code || e.key, false), true);
  window.addEventListener('mousedown', e => { if (desk.on && !pc.cap) set('Mouse' + e.button, true); }, true); window.addEventListener('mouseup', e => set('Mouse' + e.button, false), true);
  window.addEventListener('blur', () => { voice.held = false; }); }
let pttEl = null;
const _pttWas = new Set();
function updatePtt() {
  if (!desk.on) {
    const dn = []; for (const h of hands) if (h.active && h.gamepad && h.gamepad.buttons) h.gamepad.buttons.forEach((b, i) => { if (b && VR_BTN[i] && (b.pressed || b.value > 0.6)) dn.push(h.side + i); });
    if (pc.cap) { const n = dn.find(x => !_pttWas.has(x)); if (n) pttBind(n.startsWith('left') ? 'left' : 'right', +n.slice(-1)); else if (pc.menu !== 4) pc.cap = false; }
    else voice.held = dn.includes(voice.bind.vr[0] + voice.bind.vr[1]);
    _pttWas.clear(); for (const x of dn) _pttWas.add(x);
  }
  const on = voice.mode !== 'ptt' || voice.held; voice.talk = on;
  if (voice.mic) for (const t of voice.mic.getAudioTracks()) if (t.enabled !== on) t.enabled = on;
  const show = desk.on && voice.mode === 'ptt' && !!voice.mic; if (show && !pttEl) { pttEl = document.createElement('div'); pttEl.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:6;pointer-events:none;font:bold 15px monospace;padding:6px 14px;border-radius:8px'; document.body.append(pttEl); }
  if (pttEl) { const k = show ? (on ? 1 : 2) : 0, t = pttName(); if (pttEl._k !== k + t) { pttEl._k = k + t; pttEl.style.display = k ? 'block' : 'none'; pttEl.style.background = k === 1 ? '#1f7a3c' : 'rgba(0,0,0,.45)'; pttEl.style.color = k === 1 ? '#fff' : '#9fb89f'; pttEl.textContent = k === 1 ? '🎤 BESZÉLSZ' : '🎤 ' + t + ' = BESZÉD'; } }
}
async function initMic() {
  if (voice.mic || voice.asking) return !!voice.mic;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { voice.err = 'nincs'; return false; }
  voice.asking = true;
  try {
    voice.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const ac = ensureAudio();
    voice.myAn = ac.createAnalyser(); voice.myAn.fftSize = 512; voice.myBuf = new Uint8Array(voice.myAn.fftSize);
    voice.micSrc = ac.createMediaStreamSource(voice.mic); voice.micSrc.connect(voice.myAn);
    // a már futó hívásokban a néma hangot lecseréljük a mikrofonra
    const tr = voice.mic.getAudioTracks()[0];
    if (!net.isHost) for (const c of voice.calls.values()) {      // (v72) a host a kevert hangot küldi, abba a mikrofonja külön csatlakozik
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
    if (session !== net.session || !net.isHost || !net.conns.has(call.peer)) { try { call.close(); } catch (e) {} return; }
    closeCall(call.peer);
    try { call.answer(mixFor(call.peer).dest.stream, { sdpTransform: sdpStereo }); } catch (e) { return; }
    attachCall(call.peer, call);
  });
}
// (v72) A HANG IS A HOSTON ÁT: minden vendégnek külön keveri össze a többiek hangját (távolság és irány szerint), így a vendégek nem látják egymás IP-jét
const sdpStereo = s => { const m = /a=rtpmap:(\d+) opus/i.exec(s); return m ? s.replace('a=fmtp:' + m[1] + ' ', 'a=fmtp:' + m[1] + ' stereo=1;sprop-stereo=1;') : s; };
const voMix = new Map(); let voLv = {};      // voMix: vendég -> { dest, parts: ki -> { src, g, p } }
function mixFor(id) { let M = voMix.get(id); if (!M) { M = { dest: ensureAudio().createMediaStreamDestination(), parts: new Map() }; voMix.set(id, M); } return M; }
function mixCut(M, id) { const P = M.parts.get(id); if (!P) return; M.parts.delete(id); try { P.src.disconnect(P.g); P.g.disconnect(); P.p.disconnect(); } catch (e) {} }
function mixDrop(id) { const M = voMix.get(id); if (M) { for (const k of [...M.parts.keys()]) mixCut(M, k); voMix.delete(id); } for (const X of voMix.values()) mixCut(X, id); }
const _mxP = new THREE.Vector3(), _mxE = new THREE.Vector3(), _mxR = new THREE.Vector3();
function mixUpdate() {
  getHead(_mxP); const ac = audioCtx;
  for (const [id, M] of voMix) {
    const L = net.remotes.get(id); if (!L) continue; _mxR.set(1, 0, 0).applyQuaternion(L.q);
    const one = (k, src, pos, dead) => {
      let P = M.parts.get(k); if (P && P.src !== src) { mixCut(M, k); P = null; }
      if (!src) return; if (!P) { P = { src, g: ac.createGain(), p: ac.createStereoPanner() }; P.g.gain.value = 0; src.connect(P.g).connect(P.p).connect(M.dest); M.parts.set(k, P); }
      const d = pos.distanceTo(L.h); let v = Math.max(0, Math.min(1, 1 - (d - 1) / (VOICE_MAX_DIST - 1))), pan = d > 0.2 ? _mxE.subVectors(pos, L.h).normalize().dot(_mxR) * 0.8 : 0;
      if (L.ve && d > 7 && game.players.includes(k)) { const e = Math.max(0, 1 - _mxE.set(L.ve[0], L.ve[1], L.ve[2]).distanceTo(pos) / VOICE_MAX_DIST); if (e > v) { v = e; pan = 0; } }      // spectator: a nézett játék hangja
      P.g.gain.setTargetAtTime(dead ? 0 : v, ac.currentTime, 0.05); P.p.pan.setTargetAtTime(pan, ac.currentTime, 0.05);
    };
    one(net.myId, voice.micSrc, _mxP, me.dead);
    for (const [k, c] of voice.calls) { const r = net.remotes.get(k); if (k !== id && c.src && r) one(k, c.src, r.h, r.d); }
  }
}
function attachCall(id, call) {
  const old = voice.calls.get(id);
  if (old && old.call !== call) closeCall(id);
  const c = { call, stream: null, el: null, src: null, an: null, buf: null, panner: null, gain: null, level: 0, mix: !net.isHost };
  voice.calls.set(id, c);
  call.on('stream', s => {
    if (voice.calls.get(id) !== c || c.stream) return;
    c.stream = s;
    try {
      // (Chrome: a távoli hang csak akkor folyik a WebAudio-ba, ha egy néma audio elem is lejátssza)
      c.el = new Audio(); c.el.srcObject = s; c.el.muted = true; c.el.play().catch(() => {});
      const ac = ensureAudio();
      c.src = ac.createMediaStreamSource(s);
      if (c.mix) { c.gain = ac.createGain(); c.gain.gain.value = 1.6; toOut(c.src.connect(c.gain), 0.4); return; }      // vendég: a host már összekeverte
      c.an = ac.createAnalyser(); c.an.fftSize = 512; c.buf = new Uint8Array(c.an.fftSize);
      c.panner = ac.createPanner();
      c.panner.panningModel = 'HRTF'; c.panner.distanceModel = 'linear';
      c.panner.refDistance = 1; c.panner.maxDistance = VOICE_MAX_DIST; c.panner.rolloffFactor = 1;
      c.gain = ac.createGain(); c.gain.gain.value = 1.6;
      c.src.connect(c.an); toOut(c.src.connect(c.gain).connect(c.panner), 0.6);
    } catch (e) {}
  });
  call.on('close', () => { if (voice.calls.get(id) === c) closeCall(id); });
  call.on('error', () => { if (voice.calls.get(id) === c) closeCall(id); });
}
function closeCall(id) {
  const c = voice.calls.get(id); if (!c) return;
  voice.calls.delete(id); mixDrop(id);
  try { c.call.close(); } catch (e) {}
  try { if (c.src) c.src.disconnect(); if (c.gain) c.gain.disconnect(); if (c.panner) c.panner.disconnect(); if (c.el) { c.el.srcObject = null; } } catch (e) {}
}
function closeAllCalls() { for (const id of [...voice.calls.keys()]) closeCall(id); for (const id of [...voMix.keys()]) mixDrop(id); voLv = {}; voice.tried.clear(); }
function levelOf(an, buf) {
  an.getByteTimeDomainData(buf);
  let s = 0; for (let i = 0; i < buf.length; i++) { const x = (buf[i] - 128) / 128; s += x * x; }
  return Math.sqrt(s / buf.length);
}
const _lf = new THREE.Vector3(), _lu = new THREE.Vector3(), _lq = new THREE.Quaternion();
function updateVoice(dt) {
  updatePtt();
  // (v72) hívás: csak a vendég hívja a hostot
  if (net.connected && !net.isHost && net.hostConn && net.peer && net.myId && !net.peer.disconnected) {
    for (const id of [net.hostConn.peer]) {
      if (voice.calls.has(id) || !net.remotes.has(id)) continue;
      const last = voice.tried.get(id) || -99;
      if (gameT - last < 6) continue;
      voice.tried.set(id, gameT);
      try { const call = net.peer.call(id, outStream(), { sdpTransform: sdpStereo }); if (call) attachCall(id, call); } catch (e) {}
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
  if (net.isHost) { mixUpdate(); voLv = {}; if (voice.myLevel > 0.08) voLv[net.myId] = Math.round(voice.myLevel * 100) / 100; }
  else for (const [id, r] of net.remotes) if (r.avatar) { const v = +voLv[id] || 0; r.mo = (r.mo || 0) + (Math.min(1, v) - (r.mo || 0)) * Math.min(1, dt * 18); r.avatar.setMouth(r.mo > 0.08 ? r.mo : 0); }
  for (const [id, c] of voice.calls) {
    if (c.mix) continue;
    const r = net.remotes.get(id); if (!r) continue;
    // spectator: a játékban lévők hangja a monitorból jön
    const sf = spec.on && game.players.includes(id) ? specEar(r.h, VOICE_MAX_DIST) : -1;
    if (c.panner) setParam(c.panner, 'position', sf >= 0 ? spec.scr : r.h);
    if (c.gain) c.gain.gain.value = r.d ? 0 : 1.6 * (sf >= 0 ? sf : 1);      // halott nem beszél
    const lv = c.an ? levelOf(c.an, c.buf) : 0;
    c.level += (Math.min(1, lv * 9) - c.level) * Math.min(1, dt * 18);
    if (c.level > 0.08 && !r.d) voLv[id] = Math.round(c.level * 100) / 100;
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
  if (net.isHost) {
    if (ev.e === 'tear') acLedger(ev);
    // (v66) titkok: mindenki csak a SAJÁT lapjait kapja meg, és a nagyító eredményét csak az, aki használta (így nem lehet kilesni)
    const lbS = ev.e === 'gs' && Array.isArray(ev.lb), pk = ev.e === 'sgUse' && ev.pk !== undefined;
    for (const [id, c] of net.conns) {
      let o = ev;
      if (lbS) { const i = game.players.indexOf(id), q = ev.lb.slice(); q[4] = (q[4] || []).map((h, j) => j === i ? h : (h || []).map(() => -1)); o = { ...ev, lb: q }; }
      else if (pk && id !== ev.by) { o = { ...ev }; delete o.pk; }
      try { c.send(o); } catch (e) {}
    }
  }
  else if (net.hostConn && net.hostConn.open) { try { net.hostConn.send(ev); } catch (e) {} }
}
function emit(ev) {
  ev.from = myIdOr();
  if ((ev.e === 'itDrop' && ev.k === 'glow') || (ev.e === 'itPick' && looseItems.some(L => L.id === ev.id && L.k === 'glow'))) { handleEv(ev); return; }      // (v70) a fénylő rúd csak nálam létezik: el sem küldjük másoknak
  handleEv(ev); sendEv(ev);
}
function relayEv(d, fromPeer) { // host: kliens eseménye -> többieknek
  for (const [id, c] of net.conns) if (id !== fromPeer) { try { c.send(d); } catch (e) {} }
}
const A3 = v => [r3(v.x), r3(v.y), r3(v.z)];
const V3 = a => new THREE.Vector3(a[0], a[1], a[2]);

// ============================================================
//  (v66) CSALÁS ELLENI VÉDELEM
//  - a host minden vendég üzenetét ellenőrzi; ami szabálytalan, azt eldobja (nem hajtja végre és nem küldi tovább). Nincs kitiltás.
//  - a vendégek csak a hosttól fogadnak el 'játékvezetői' üzenetet, és a host saját támadásait is ellenőrzik
//  - minden idő a valódi órából megy (a host levett szemüveggel is ellenőriz)
// ============================================================
const ac = { s: new Map(), drops: {}, sf: [], startT: 0, dur: 0, log: [] };
const acNow = () => performance.now() / 1000;
const AC_HOST = new Set(['irs', 'bds', 'trs', 'lcs', 'bots', 'botHit', 'botShot', 'gs', 'gstart', 'gend', 'tag', 'rrBang', 'srShot', 'sgUse', 'sgMove', 'lbPlace', 'lbCall', 'lbShot', 'vkThrow', 'vkDrank', 'acKill', 'acFix']);
const AC_VEC = { hit: ['p'], itDrop: ['p', 'v'], boom: ['p'], itShot: ['o', 'd'], sgShot: ['o'], sgKill: ['v'], shot: ['p', 'd'], npcThrow: ['p', 'v'], throw: ['v'], pvpHit: ['p'], rrPull: ['o', 'd'], btl: ['p', 'v'] };
const AC_DEAD_OK = new Set(['die', 'gout', 'regrow', 'lid', 'itDrop', 'pillBack', 'btl']);       // ezeket a halál pillanatában is küldi a játék
const AC_RATE = { door: [3, 5], mdoor: [5, 8], lid: [4, 8], pill: [2, 4], pillBack: [1, 2], chestReset: [1, 2], npcReset: [1, 2], hit: [14, 16], itDrop: [8, 24], itPick: [8, 24], boom: [2, 4], itShot: [7, 4], sgShot: [2.5, 3],
  sgKill: [8, 8], regrow: [1, 3], shot: [5, 3], npcThrow: [4, 6], npcDie: [8, 10], slice: [3, 6], die: [1, 2], tear: [2, 3], slam: [3, 3], ko: [2, 3], limb: [4, 6], throw: [4, 4], vote: [3, 5], gout: [1, 3], pvpHit: [5, 4],
  rrPull: [2, 3], sgAct: [4, 8], lbAct: [4, 8], vkAct: [4, 8], btl: [2, 4], lch: [2, 4], tr: [8, 20], craft: [1, 3], bdAdd: [3, 5], bdDel: [4, 6], bdHit: [5, 8], glBrk: [4, 6], irHit: [4, 6] };
function acS(id) {
  let s = ac.s.get(id);
  if (!s) { s = { b: {}, pos: null, bud: 8, t: acNow(), held: {}, w: {}, tok: [], kinds: new Set(), dmg: 0, hp: PVP_HP, due: 0, cause: '', bleed: 0, deadTil: 0, m: 0, ok: null, air: 0, bad: 0, fixT: 0, outT: 0, gT: 0, gPos: null, dT: 0 }; ac.s.set(id, s); }
  return s;
}
function acDrop(why, id) { ac.drops[why] = (ac.drops[why] || 0) + 1; if (ac.log.length < 200) ac.log.push(why + ' ' + id); return false; }
// vödör: mp-enként legfeljebb 'per' üzenet, egyszerre legfeljebb 'burst'
function acRate(s, k, per, burst) {
  const n = acNow(), b = s.b[k] || (s.b[k] = { v: burst, t: n });
  b.v = Math.min(burst, b.v + (n - b.t) * per); b.t = n;
  if (b.v < 1) return false; b.v--; return true;
}
// csak véges számok, rövid szövegek, kis tömbök
function acClean(o, d = 0) {
  if (o === null || o === undefined || typeof o === 'boolean') return true;
  if (typeof o === 'number') return Number.isFinite(o) && Math.abs(o) < 1e5;
  if (typeof o === 'string') return o.length <= 90;
  if (typeof o !== 'object' || d > 5) return false;
  if (Array.isArray(o)) { if (o.length > 64) return false; for (const x of o) if (!acClean(x, d + 1)) return false; return true; }
  const k = Object.keys(o); if (k.length > 48) return false;
  for (const x of k) if (!acClean(o[x], d + 1)) return false;
  return true;
}
const acVec = (a, n = 3) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
function acClampV(a, mx) { const l = Math.hypot(a[0], a[1], a[2]); if (l > mx) { const k = mx / l; a[0] *= k; a[1] *= k; a[2] *= k; } }
// egy játékos legutolsó elfogadott helyzete
function acP(id) {
  if (id === myIdOr()) { const L = handBySide('left'), R = handBySide('right'); return { h: getHead(new THREE.Vector3()), l: L.vis, r: R.vis, m: me.form, d: me.dead, me: true }; }
  const r = net.remotes.get(id); return r ? { h: r.th, l: r.tl, r: r.tr, m: r.m, d: r.d, k: r.k } : null;
}
// szakasz - fal metszés (a falakat kicsit összehúzva, hogy a sarkok ne zavarjanak)
function acSeg(p, q, cols, sh, moving) {
  const x0 = Math.min(p.x, q.x), x1 = Math.max(p.x, q.x), y0 = Math.min(p.y, q.y), y1 = Math.max(p.y, q.y), z0 = Math.min(p.z, q.z), z1 = Math.max(p.z, q.z);
  for (const b of cols) {
    if (b.max.x < x0 || b.min.x > x1 || b.max.y < y0 || b.min.y > y1 || b.max.z < z0 || b.min.z > z1 || b.step) continue;
    if (moving && acDoorCol(b)) continue;
    let t0 = 0, t1 = 1, hit = true;
    for (const a of AX) {
      const s = Math.min(sh, (b.max[a] - b.min[a]) * 0.35), mn = b.min[a] + s, mx = b.max[a] - s, d = q[a] - p[a];
      if (Math.abs(d) < 1e-9) { if (p[a] <= mn || p[a] >= mx) { hit = false; break; } continue; }
      let u = (mn - p[a]) / d, v = (mx - p[a]) / d; if (u > v) { const w = u; u = v; v = w; }
      if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) { hit = false; break; }
    }
    if (hit) return true;
  }
  return false;
}
// a fej középpontja mélyen egy falban van
function acIn(p, cols) { const m = 0.1; for (const b of cols) if (!b.step && p.x > b.min.x + m && p.x < b.max.x - m && p.y > b.min.y + m && p.y < b.max.y - m && p.z > b.min.z + m && p.z < b.max.z - m && !acDoorCol(b)) return true; return false; }
let acDoors = null;
function acDoorCol(b) { if (!acDoors) { acDoors = new Set(); for (const m of GMS) for (const d of m.doors || []) if (d.col) acDoors.add(d.col); for (const d of doors) acDoors.add(d.box); if (ECO) for (const b of ECO.doorBoxes) acDoors.add(b); } return acDoors.has(b); }
const _acT = new THREE.Vector3();
function acLOS(A, B) {
  const cols = collidersAt(A.h);
  for (const dy of [0, -0.4]) { _acT.copy(B.h); _acT.y += dy; for (const o of [A.h, A.l, A.r]) if (!acSeg(o, _acT, cols, 0.06, false)) return true; }
  return false;
}
function acNear(A, B, hand = 1.7, head = 3) {
  for (const dy of [0, -0.4]) { _acT.copy(B.h); _acT.y += dy; if (A.l.distanceTo(_acT) < hand || A.r.distanceTo(_acT) < hand || A.h.distanceTo(_acT) < head) return true; }
  return false;
}
const acPlaying = id => game.ph === 'play' && game.players.includes(id) && game.alive.includes(id);
// bánthatja-e az egyik a másikat (ugyanaz a szabály, mint a canHurtRemote, de mindkét félre)
function acMayHurt(a, A, b, B) {
  const ga = acPlaying(a), gb = acPlaying(b);
  if (ga || gb) return ga && gb && game.mode !== 'rr' && acNow() - ac.startT > 1;
  const z = p => inRect(p, SB_NPC, 1.2) || inRect(p, SB_PVP, 1.2) || (inDL(p) && !inSafe8(p));      // (v68) a safe zone-ban nem
  return z(A.h) && z(B.h);
}
// a kereső a bújási idő alatt nem támadhat
const acHideOn = id => game.ph === 'play' && game.mode === 'hs' && game.seekers.includes(id) && acNow() - ac.startT < HIDE_T - 1.5;
const acHeld = (id, to, t = 1.3) => acNow() - (acS(id).held[to] || -99) < t;
// (v69) értékes tárgyak (fegyver, robbanó) könyvelése: amit felvettél vagy cserében kaptál, azt leteheted; a "semmiből" (a saját tábládról) csak lassan jöhet elő
const AC_HOT = new Set(['dynamite', 'firework', 'revolver', 'shotgun', 'rifle', 'sword']);
const acHotList = (k, ct) => [...(AC_HOT.has(k) ? [[k, 1]] : []), ...(Array.isArray(ct) ? ct : []).filter(r => r && AC_HOT.has(r.k)).map(r => [r.k, Math.max(1, r.n | 0)])];
function acCredit(s, k, ct) { const c = s.cr || (s.cr = {}); for (const [q, n] of acHotList(k, ct)) c[q] = Math.min(99, (c[q] || 0) + n); }
function acSpend(s, k, ct) {      // (v73) egy teli táska letétele külön keretből megy (a 60 helyes táskában több értékes tárgy is lehet)
  const pk = isPack(k), bn = pk ? 'hotp' : 'hot', cap = pk ? 40 : 6, sec = pk ? 3 : 8;
  const c = s.cr || (s.cr = {}), L = acHotList(k, ct), use = {}; let free = 0; if (!L.length) return true;
  for (const [q, n] of L) { const have = Math.max(0, (c[q] || 0) - (use[q] || 0)), u = Math.min(have, n); use[q] = (use[q] || 0) + u; free += n - u; }
  if (free) { const n = acNow(), b = s.b[bn] || (s.b[bn] = { v: cap, t: n }); b.v = Math.min(cap, b.v + (n - b.t) / sec); b.t = n; if (b.v < free) return false; b.v -= free; }
  for (const q in use) c[q] -= use[q]; return true;
}
const acHas = (s, k, t = 1.2) => acNow() - (s.w[k] || -99) < t;
const acClub = s => acHas(s, 'branch') || acHas(s, 'hammer') || acHas(s, 'axe') || acHas(s, 'pickaxe');
// (v67) a lövés csak azt találhatja el, aki a lövés vonalában áll: T = a célpont, p = a találat helye
const _acR = new THREE.Vector3(), _acQ = new THREE.Vector3();
function acRay(o, d, x, y, z) { _acR.set(d[0], d[1], d[2]); const L = _acR.length(); if (L < 1e-3) return 99; _acR.divideScalar(L); _acQ.set(x - o[0], y - o[1], z - o[2]); const a = Math.max(0, _acQ.dot(_acR)); return _acQ.addScaledVector(_acR, -a).length(); }
function acTok(s, need, T = null, p = null) {
  const n = acNow(); s.tok = s.tok.filter(x => x.n > 0 && n - x.t < 2.6);
  const t = s.tok.find(x => x.k === need && (!T || !x.o || x.d.some(d => Math.min(acRay(x.o, d, T.h.x, T.h.y, T.h.z), acRay(x.o, d, T.h.x, T.h.y - 0.45, T.h.z)) < 1.7 && (!p || acRay(x.o, d, p.x, p.y, p.z) < 0.5))));
  if (!t) return false; t.n--; return t;
}
// ahol SAND BOX szabályok élnek (tárgyak, szörnyek): a termek, a két folyosó és a titkos labor
const acInSB = (p, m = 1.5) => inRect(p, { x0: SB.x0, x1: SB.x1, z0: 2.6, z1: SB.z1 }, m) || inRect(p, MC, m) || inRect(p, IC, m) || inDL(p);

// ---- ESEMÉNYEK. full = a host ellenőriz egy vendéget; különben a vendég ellenőrzi a host támadásait (lazábban) ----
function acEvent(ev, full) {
  const id = ev && ev.from;
  if (!ev || typeof ev.e !== 'string' || typeof id !== 'string' || !acClean(ev)) return acDrop('rossz-adat', id);
  for (const k of AC_VEC[ev.e] || []) if (!acVec(ev[k])) return acDrop('rossz-adat', id);
  if (ev.v !== undefined && ev.v !== null && typeof ev.v === 'object' && !acVec(ev.v)) return acDrop('rossz-adat', id);
  if (!full && AC_HOST.has(ev.e)) return true;
  const A = acP(id), s = acS(id), rt = AC_RATE[ev.e];
  if (full) {
    if (AC_HOST.has(ev.e)) return acDrop('host-parancs', id);
    if (!rt) return acDrop('ismeretlen', id);
    if (!acRate(s, 'all', 40, 80) || !acRate(s, 'e:' + ev.e, rt[0], rt[1])) return acDrop('tul-sok', id);
    if (!A) return acDrop('nincs-bent', id);
    if (A.d && !AC_DEAD_OK.has(ev.e)) return acDrop('halott', id);
  } else if (!A) return true;
  const B = ev.to !== undefined ? acP(ev.to) : null, nid = ev.to !== undefined && !B ? npcById(ev.to) : null;
  const attack = ev.e === 'hit' || ev.e === 'ko' || ev.e === 'limb' || ev.e === 'tear' || ev.e === 'slam' || ev.e === 'throw' || ev.e === 'pvpHit' || ev.e === 'sgKill';
  if (attack && B && ev.to !== id) {
    if (!acMayHurt(id, A, ev.to, B)) return acDrop('nem-banthato', id);
    if (acHideOn(id)) return acDrop('bujasi-ido', id);
  } else if (attack && !B && !nid) return acDrop('nincs-celpont', id);
  else if (attack && ev.to === id && ev.e !== 'limb') return acDrop('nincs-celpont', id);
  const T = B || (nid ? { h: nid.head, m: nid.mon || 0, d: !nid.alive } : null), m = full ? (nid && nid.bot ? 0.6 : 0) : 1.5;         // m: lazítás a vendég oldali ellenőrzésnél
  const inSB = p => inSandArea(p) || (p.x > SB.x0 - 2 && p.x < SB.x1 + 2 && p.z > 1.5 && p.z < SB.z1 + 2);
  switch (ev.e) {
    case 'hit': {
      const p = _v5ac.set(ev.p[0], ev.p[1], ev.p[2]);
      if (p.distanceTo(T.h) > 2.2 + m) return acDrop('messze', id);
      if (ev.k === 'b') {                 // (v68) bot: a laborban sebzi a szörnyeket / NPC-ket (8 / 18 ütés)
        if (!nid || !nid.bot || !acNear(A, T, 1.9 + m, 2.9 + m)) return acDrop('messze', id);
        if (full && (!acClub(s) || !acRate(s, 'bt', 3.2, 3))) return acDrop('nincs-fegyver', id);
        const cw = (ev.w === 'axe' || ev.w === 'pickaxe') && (!full || acHas(s, ev.w)) ? ev.w : 'b'; ev.w = cw;      // (v75) balta: sokkal erősebb, csákány: közepes
        ev.dm = T.m ? CLUB_DM[cw].m : CLUB_DM[cw].p; delete ev.v;
      }
      else if (ev.k === 'c') { if (!(A.m === 1 || A.m === 3) || !acNear(A, T, 1.7 + m, 1.9 + m)) return acDrop('messze', id); ev.af = A.m; delete ev.dm; delete ev.v; if (full && !acRate(s, 'c' + ev.to, 8, 4)) return acDrop('tul-sok', id); }
      else if (ev.k === 'p') { if (A.m !== 3 || !acNear(A, T, 1.7 + m, 1.9 + m)) return acDrop('messze', id); ev.af = 3; delete ev.dm; if (ev.v) acClampV(ev.v, PUNCH_KNOCK * 1.1); if (full && !acRate(s, 'p', 3.4, 2)) return acDrop('tul-sok', id); }
      else if (ev.k === 's') {
        delete ev.v;
        if (ev.dm !== undefined) {
          if (!(ev.dm > 0)) return acDrop('rossz-adat', id);
          if (full) {
            const mon = T.m !== 0, sg_ = acTok(s, 'shotgun', T, p), rev = !sg_ && acTok(s, 'revolver', T, p), rif = !sg_ && !rev && acTok(s, 'rifle', T, p);
            if (!sg_ && !rev && !rif) return acDrop(s.tok.length ? 'nem-arra-lott' : 'nincs-fegyver', id);
            const bst = (sg_ || rev || rif).b ? BOOST_X : 1;
            const cap = h => mon ? Math.min(3, 0.9995 / (h.m - 0.5) / 0.35 * bst) : Math.min(1.2, 0.9995 / (h.p - 0.5) * bst);
            const mx = sg_ ? (mon ? cap(SG_HITS_CLOSE) : cap(SG_HITS_FAR)) : !mon && p.distanceTo(T.h) < 0.55 ? 1.2 : cap(rif ? RIF_HITS : REV_HITS);
            ev.dm = Math.min(ev.dm, mx + 0.001);
          } else ev.dm = Math.min(ev.dm, 3);
        } else { if (full && A.m !== 2) return acDrop('nincs-fegyver', id); if (full && !acTok(s, 'gun', T, p)) return acDrop(s.tok.length ? 'nem-arra-lott' : 'nincs-fegyver', id); }
      } else return acDrop('rossz-adat', id);
      if ((B || (nid && nid.bot)) && !acLOS(A, T)) return acDrop('falon-at', id);
      return true;
    }
    case 'pvpHit':
      if (game.mode !== 'pvp' || !B || !acNear(A, B, 1.6 + m, 1.6 + m)) return acDrop('messze', id);
      return true;
    case 'ko': {
      const mon = T.m !== 0; if (!!ev.m !== mon) return acDrop('rossz-adat', id);
      if (full && !acClub(s) && !(mon ? A.m === 0 : A.m === 2)) return acDrop('nincs-fegyver', id);
      if (!acNear(A, T, 1.8 + m, 2.9 + m) || (B && !acLOS(A, B))) return acDrop('messze', id);
      ev.t = mon ? KO_MONSTER_T : KO_PLAYER_T; if (ev.v) acClampV(ev.v, 3.5);
      return true;
    }
    case 'limb': {
      if (!PART_BIT[ev.part]) return acDrop('rossz-adat', id);
      if (ev.to === id) return !full || (acHas(s, 'shotgun') && !acPlaying(id)) || acDrop('nincs-fegyver', id);
      if (full && !(acHeld(id, ev.to) && A.m > 0) && !acHas(s, 'sword')) return acDrop('nincs-fegyver', id);
      if (!acNear(A, T, 2.2 + m, 3.2 + m) || (B && !acLOS(A, B))) return acDrop('messze', id);
      return true;
    }
    case 'tear':
      if (full && !(acHeld(id, ev.to) && A.m > 0) && !acHas(s, 'sword')) return acDrop('nincs-fegyver', id);
      if (!acNear(A, T, 2.2 + m, 3.2 + m) || (B && !acLOS(A, B))) return acDrop('messze', id);
      return true;
    case 'slam': case 'throw':
      if (!acHeld(id, ev.to, full ? 1.3 : 3) || A.m === 0) return acDrop('nem-fogja', id);
      if (ev.e === 'throw') acClampV(ev.v, 14.5);
      return true;
    case 'sgKill':
      if (full && !acTok(s, 'shotgun', T)) return acDrop(s.tok.length ? 'nem-arra-lott' : 'nincs-fegyver', id);
      if (A.h.distanceTo(T.h) > SG_CLOSE + 2.5 + m || T.m !== 0 || (B && !acLOS(A, B))) return acDrop('messze', id);
      acClampV(ev.v, 9);
      return true;
  }
  if (!full) return true;
  const near = (x, y, z, d) => Math.hypot(A.h.x - x, A.h.y - y, A.h.z - z) < d;
  switch (ev.e) {
    case 'door': { const d = doors[ev.i]; if (!d) return acDrop('rossz-adat', id); const c = d.box.getCenter(_v5ac); if (!near(c.x, c.y, c.z, 6)) return acDrop('messze', id);
      if (!acRate(s, 'ajto', 0.5, 3)) { acSend(id, { e: 'door', i: ev.i, o: d.open ? 1 : 0 }); return acDrop('ajto-csapkodas', id); } return true; }      // (v69) nem lehet folyton nyitogatni; a vendég gépe is visszaáll
    case 'mdoor': { const d = GMS[ev.m] && GMS[ev.m].doors && GMS[ev.m].doors[ev.i]; if (!d) return acDrop('rossz-adat', id); if (!near(d.center.x, d.center.y, d.center.z, 4.5)) return acDrop('messze', id);
      if (!acRate(s, 'ajto' + ev.i, 0.6, 4)) { acSend(id, { e: 'mdoor', m: ev.m, i: ev.i, o: d.open ? 1 : 0 }); return acDrop('ajto-csapkodas', id); } return true; }
    case 'lid': case 'pill': case 'pillBack': {
      const c = chests[ev.ci]; if (!c || !c.g) return acDrop('rossz-adat', id);
      if (ev.e === 'pillBack') return (ev.ci === 0 && acNow() - (s.p0 || -99) < 900 && !(s.p0 = 0)) || acDrop('rossz-adat', id);
      c.g.getWorldPosition(_v5ac); if (!near(_v5ac.x, _v5ac.y, _v5ac.z, 4.5)) return acDrop('messze', id);
      if (ev.e === 'pill') { if (!c.hasPill) return acDrop('ures-lada', id); if (ev.ci === 0) s.p0 = acNow(); else { if (!acPlaying(id)) return acDrop('nincs-jatekban', id); s.kinds.add(c.loot || 'pill'); } }
      return true;
    }
    case 'chestReset': case 'npcReset': case 'slice': return inSB(A.h) || acDrop('messze', id);
    case 'npcThrow': { const n = npcs[ev.i]; if (!n || A.m === 0 || !acHeld(id, n.id) || n.head.distanceTo(A.h) > 5) return acDrop('nem-fogja', id); acClampV(ev.v, 14.5); ev.p = A3(n.head); return true; }
    case 'npcDie': { const n = npcs[ev.i]; if (!n || !n.alive || !inSB(A.h)) return acDrop('messze', id);
      const thr = n.thrower === id, held = acHeld(id, n.id, 2);
      if (!thr && n.head.distanceTo(A.h) > (held ? 5 : 6.5)) return acDrop('messze', id);
      if (ev.c === 'slam' ? !thr && !held && A.m === 0 : !held && !acHas(s, 'sword', 1.5) && !acHas(s, 'shotgun', 1.5) && A.m === 0) return acDrop('nincs-fegyver', id); if (ev.v) acClampV(ev.v, 15); if (ev.pl !== undefined && ev.pl !== null && !acVec(ev.pl, 6)) return acDrop('rossz-adat', id); return true; }
    case 'itDrop': {
      if (!ITEM_KEYS.includes(ev.k) || typeof ev.id !== 'string' || !ev.id.startsWith(id + ':') || (ev.q !== undefined && !acVec(ev.q, 4))) return acDrop('rossz-adat', id);
      if (!near(ev.p[0], ev.p[1], ev.p[2], 3) && !(ECO && ECO.nearEj(ev.p) && near(ev.p[0], ev.p[1], ev.p[2], 22))) return acDrop('messze', id);
      if (!acItemOK(id, s, A, ev.k)) return acDrop('nincs-targy', id);
      ev.at = (ev.at | 0) & 65535; if (!ev.r) { ev.at = 0; delete ev.ct; } ev.gl = 0; if (ev.ct !== undefined && !Array.isArray(ev.ct)) delete ev.ct;
      if (!ev.r && inDL(A.h)) return acDrop('sandbox-targy', id);          // (v68) a SAND BOX tárgyai nem jöhetnek át
      // (v69) égő dinamitot csak az dobhat, akinek a kezében tényleg égett egy; és nem tucatszámra
      if (+ev.fz >= 0 && (ev.k !== 'dynamite' || acNow() - (s.lit || -99) > 1.5 || !acRate(s, 'ego', 0.6, 3))) return acDrop('nincs-dinamit', id);
      if (ev.r && !acSpend(s, ev.k, ECO && ev.ct ? ECO.unwire(ev.ct) : null)) return acDrop('semmibol-targy', id);
      acClampV(ev.v, 15.5); ev.fz = +ev.fz >= 0 ? Math.min(FUSE_T, +ev.fz) : -1; ev.am = Math.max(0, Math.min(isGunK(ev.k) ? magCap(ev.k, ev.at) + 1 : 0, ev.am | 0));
      return true;
    }
    case 'lch': { const c = ECO && ECO.chests[ev.i]; return (!!c && near(c.p.x, c.p.y, c.p.z, 4.5)) || acDrop('messze', id); }
    case 'craft': { const b = ECO && ECO.benches[ev.b]; return (!!b && near(b.p.x, b.p.y, b.p.z, 6)) || acDrop('messze', id); }
    case 'tr': return (ECO && ECO.trOK(id, ev, A)) || acDrop('trade', id);
    case 'itPick': { const L = looseItems.find(x => x.id === ev.id); if (!L) return acDrop('nincs-targy', id); if (L.ln && L.owner !== id) return acDrop('mase', id); const p = L.m.position; if (!near(p.x, p.y, p.z, 7)) return acDrop('messze', id); if (acPlaying(id)) s.kinds.add(L.k); if (L.real) acCredit(s, L.k, L.ct); return true; }
    case 'boom': {
      if (ev.id !== undefined && ev.id !== null) {
        const L = looseItems.find(x => x.id === ev.id);
        if (!L || L.k !== 'dynamite' || !L.lit || L.owner !== id || L.fuse > 1.2) return acDrop('nincs-dinamit', id);
        if (L.m.position.distanceTo(V3(ev.p)) > 5) ev.p = A3(L.m.position);
        return true;
      }
      if (acNow() - (s.lit || -99) > 1.5 || acNow() - (s.lit0 || 0) < FUSE_T - 1.5) return acDrop('nincs-dinamit', id);
      s.lit = -99; return near(ev.p[0], ev.p[1], ev.p[2], 3) || acDrop('messze', id);
    }
    case 'shot': if (A.m !== 2 || !near(ev.p[0], ev.p[1], ev.p[2], 3) || acHideOn(id)) return acDrop('nincs-fegyver', id); s.tok.push({ k: 'gun', n: 1, t: acNow(), o: ev.p, d: [ev.d] }); return true;
    case 'itShot': case 'sgShot': {
      const k = ev.e === 'itShot' ? (ev.g ? 'rifle' : 'revolver') : 'shotgun';
      if (!acHas(s, k)) return acDrop('nincs-fegyver', id);
      if (!near(ev.o[0], ev.o[1], ev.o[2], 3)) return acDrop('messze', id);
      if (k === 'shotgun' && (!Array.isArray(ev.s) || ev.s.length > 12 || !ev.s.every(x => acVec(x, 5)))) return acDrop('rossz-adat', id);
      if (inSafe8(A.h)) return acDrop('safe-zone', id);
      s.tok.push({ k, b: !!(((s.at || {})[k] | 0) & 4096), n: k === 'shotgun' ? 5 : 1, t: acNow(), o: ev.o, d: k === 'shotgun' ? ev.s : [ev.d] }); return true;
    }
    case 'regrow': if (ev.id !== id) return acDrop('mas-neveben', id); if (acPlaying(id) && game.mode !== 'rr') return acDrop('gyogyulas', id);
      // (v67) harc közben csak zöld pirulával gyógyulhat; különben csak a harci területen kívül
      if (!acHas(s, 'greenpill', 4) && (inRect(A.h, SB_NPC, -1.2) || inRect(A.h, SB_PVP, -1.2) || (inDL(A.h) && !inSafe8(A.h, 1)))) return acDrop('gyogyulas', id);
      s.dmg = 0; s.bleed = 0; return true;
    case 'die': return ev.id === id || acDrop('mas-neveben', id);
    case 'gout': return true;
    case 'vote': return (typeof ev.k === 'string' && ev.k.length < 5 && inRect({ x: A.h.x, z: A.h.z }, GL, 1.5)) || acDrop('messze', id);
    case 'rrPull': case 'sgAct': case 'lbAct': case 'vkAct':
      if (!acPlaying(id) || game.mode !== 'rr') return acDrop('nincs-jatekban', id);
      if (ev.e === 'vkAct' && ev.a === 'throw') { if (!acVec(ev.p) || !acVec(ev.v) || Math.abs(ev.p[0] - VK_L.x) > 1.3 || Math.abs(ev.p[2] - VK_L.z) > 1.3 || ev.p[1] > 2.4) return acDrop('messze', id); acClampV(ev.v, 15.5); }
      return true;
    case 'btl': return ((game.ph === 'play' && game.mode === 'rr' && game.players.includes(id) && near(ev.p[0], ev.p[1], ev.p[2], 3) && (acClampV(ev.v, 15), true))) || acDrop('nincs-jatekban', id);
    case 'bdAdd': case 'bdDel': case 'bdHit': case 'glBrk': return bdCheck(ev, id, s, A);      // (v74)
    case 'irHit': return irCheck(ev, id, s, A);      // (v75)
  }
  return acDrop('ismeretlen', id);
}
const _v5ac = new THREE.Vector3();
// tárgy csak ott lehet nála, ahol szerezhetett: SAND BOX, vagy PVP-ben a ládából / földről
function acItemOK(id, s, A, k) {
  if (acPlaying(id)) return game.mode === 'pvp' && s.kinds.has(k);
  if (game.ph === 'play' && game.players.includes(id)) return s.kinds.has(k);       // most halt meg: elejti
  return acInSB(A.h, 2) || acNow() - (s.gT || -99) < 4 || (!mapAt(A.h) && !inRRArea(A.h));      // (v68) a saját (igazi) tárgyaid a lobbyban és a trade szobában is nálad lehetnek; ott ártani úgysem lehet
}
// a vendég: mit fogadhat el a hosttól
function acFromHost(ev) {
  if (!net.hostConn || typeof ev !== 'object' || typeof ev.from !== 'string' || typeof ev.e !== 'string') return false;
  const host = ev.from === net.hostConn.peer;
  // (v67) a host sem csalhat a botokkal: csak olyan bot sebezhet, amelyik él, a közelemben van, és én is a titkos laborban vagyok
  if (ev.e === 'botHit') {
    const n = npcs[ev.b]; if (!host || !acClean(ev) || !acVec(ev.p) || (ev.v !== undefined && !acVec(ev.v)) || !n || !n.bot || !(ev.dm > 0)) return false;
    ev.dm = Math.min(0.5, ev.dm); if (ev.v) acClampV(ev.v, 7); ev.from = 'bot';
    return ev.to !== myIdOr() || (inDL(getHead(_acT)) && n.alive && n.head.distanceTo(_acT) < (ev.k === 's' ? 24 : 5));
  }
  if (ev.e === 'acFix' && ev.to === myIdOr() && acVec(ev.p) && getHead(_acT).distanceTo(_v5ac.set(ev.p[0], ev.p[1], ev.p[2])) > 40) { const n = performance.now(); if (n - (net.fixT || 0) > 4000) net.fixN = 0; net.fixT = n; if ((net.fixN = (net.fixN || 0) + 1) < 4) return false; net.fixN = 0; }      // (v71) messze ragadtunk a host szerinti helytől: ha többször is szól, elfogadjuk (különben örökre ott látna)
  if (AC_HOST.has(ev.e)) return host && (ev.e === 'gs' || acClean(ev));
  if ((ev.e === 'die' || ev.e === 'regrow') && ev.id !== ev.from && !host) return false;
  if (!acClean(ev)) return false;
  for (const k of AC_VEC[ev.e] || []) if (!acVec(ev[k])) return false;
  return host ? acEvent(ev, false) : true;
}

// ---- ÁLLAPOT (hely, alak, tárgyak): a host a szabályos értékekre javítja, mielőtt továbbküldi ----
const _acH = new THREE.Vector3(), _acL = new THREE.Vector3(), _acO = new THREE.Vector3();
const acNearP = (p, q, r) => Math.hypot(p.x - q.x, p.z - q.z) < r && Math.abs(p.y - q.y) < 3.5;
function acTeleOK(id, p) {       // hová kerülhet valaki egy pillanat alatt
  if (ECO && ECO.teleOK(p, id, acS(id))) return true;
  if (acNearP(p, SPAWN, 3) || acNearP(p, SANDBOX_SPAWN, 3) || acNearP(p, ANTE_SPAWN, 3) || (Math.abs(p.x - GL_SPAWN.x) < 4.5 && Math.abs(p.z - GL_SPAWN.z) < 5)) return true;
  if (game.ph !== 'play' || !game.players.includes(id)) return false;
  if (game.mode === 'rr') return inRRArea(p);
  if (mapAt(p) !== curGM()) return false;
  const m = curGM(), seek = game.seekers.includes(id) && m.seekSpawns && m.seekSpawns.length;
  return m.spawns.some(q => acNearP(p, q, 3)) || (seek && m.seekSpawns.some(q => acNearP(p, q, 3)));
}
function acState(d) {
  const id = d.id, s = acS(id), n = acNow();
  if (!acClean(d) || !acVec(d.h) || !acVec(d.l) || !acVec(d.r) || !acVec(d.q, 4) || (d.lq && !acVec(d.lq, 4)) || (d.rq && !acVec(d.rq, 4))) return acDrop('rossz-adat', id);
  if (!acRate(s, 'state', 45, 60)) return acDrop('tul-sok', id);
  const dt = Math.min(3, n - s.t); s.t = n;
  _acH.set(d.h[0], d.h[1], d.h[2]);
  const inGame = acPlaying(id), inMap = !!mapAt(_acH), arena = inGame && game.mode !== 'rr';
  // --- hely ---
  s.bud = Math.min(10, s.bud + dt * 12);       // (v67) szigorúbb: ennél gyorsabban tartósan senki sem tud mozogni
  if (!s.pos) s.pos = _acH.clone();
  else {
    const dist = s.pos.distanceTo(_acH); let tele = dist > 2 && acTeleOK(id, _acH) && (!arena || !mapAt(s.pos) || (n - (s.teleT || -99) > 10 && Math.hypot(_acH.x - curGM().spawns[0].x, _acH.z - curGM().spawns[0].z) < 1.2 && Math.abs(_acH.y - curGM().spawns[0].y) < 1.8));
    // (v69) a lobbyban / laborban a teleport (halál, trade szoba) ritka: ami sima mozgásnak is jó, az nem teleport, és nem tölti újra a keretet
    if (tele && !arena && !inMap && ((dist <= s.bud && !acSeg(s.pos, _acH, collidersAt(_acH), 0.12, true)) || !acRate(s, 'tele', 0.3, 4))) tele = false;
    let ok = true, why = '';
    if (inMap && game.ph === 'play' && game.mode !== 'rr' && !game.players.includes(id)) { ok = false; why = 'palya'; }
    else if (tele) { s.bud = 10; s.teleT = n; s.bad = 0; s.gPos = null; s.air = 0; if (inMap) s.home = _acH.clone(); }
    else if (inRRArea(_acH) && inRRArea(s.pos)) { /* ülve: a játék teszi a helyére */ }
    else if (arena && !inMap && mapAt(s.pos)) { ok = false; why = 'palya'; }        // a pályát csak teleporttal (halál, játék vége) lehet elhagyni
    else if (dist > s.bud) { ok = false; why = 'gyorsasag'; }
    else {
      if (arena && inMap && !d.d) {
        if (acHideOn(id) && s.home && s.home.distanceTo(_acH) > 3) { ok = false; why = 'bujasi-ido'; }
        else if (dist > 0.02 && acSeg(s.pos, _acH, mapAt(_acH).colliders, 0.1, true)) { ok = false; why = 'falon-at'; }
        else if (dist > 0.02 && acIn(_acH, mapAt(_acH).colliders)) { ok = false; why = 'falban'; }
        else {
          // repülés: 3 mp-nél tovább senki sincs úgy a levegőben, hogy semmi nincs a közelében
          let sup = false; for (const b of mapAt(_acH).colliders) if (b.distanceToPoint(_acH) < 1.6) { sup = true; break; }
          if (sup) { s.air = 0; (s.gPos || (s.gPos = new THREE.Vector3())).copy(_acH); } else if ((s.air += dt) > 3) { ok = false; why = 'repules'; if (s.gPos) s.pos.copy(s.gPos); s.air = 3; }
        }
      } else if (!inGame && !inMap && !d.d) {
        // (v67) a lobbyban, a SAND BOX-ban és a titkos laborban is: nincs falon átmenés, repülés, pályáról kiszökés
        const cols = collidersAt(_acH), c0 = collidersAt(s.pos);      // (v75) a kiinduló hely falai is számítanak (a laborból kifelé is)
        if (dist > 0.02 && (acSeg(s.pos, _acH, cols, 0.12, true) || (c0 !== cols && acSeg(s.pos, _acH, c0, 0.12, true)))) { ok = false; why = 'falon-at'; }
        else if (dist > 0.02 && acIn(_acH, cols)) { ok = false; why = 'falban'; }
        else {
          let sup = n - (s.fw || -99) < 2.5; if (sup) { /* tűzijáték viszi */ } else if (cols === (dl && dl.colliders)) sup = dlNear(_acH, 1.8, []).length > 0; else for (const b of cols) if (b.distanceToPoint(_acH) < 1.8) { sup = true; break; }
          if (sup) { s.air = 0; (s.gPos || (s.gPos = new THREE.Vector3())).copy(_acH); } else if ((s.air += dt) > 3) { ok = false; why = 'repules'; if (s.gPos) s.pos.copy(s.gPos); s.air = 3; }
        }
      }
      if (ok) s.bud = Math.max(0, s.bud - dist);
    }
    if (ok) { s.pos.copy(_acH); s.bad = 0; }
    else {
      acDrop(why, id); s.bad += dt;
      // a többiek a legutolsó szabályos helyén látják; a pályán a gépe is visszakerül oda
      const ox = s.pos.x - _acH.x, oy = s.pos.y - _acH.y, oz = s.pos.z - _acH.z;
      for (const k of ['h', 'l', 'r']) d[k] = [r3(d[k][0] + ox), r3(d[k][1] + oy), r3(d[k][2] + oz)];
      if ((arena ? s.bad > 0.25 && mapAt(s.pos) : !inGame && s.bad > 0.6 && !mapAt(s.pos)) && n - s.fixT > 0.7) { s.fixT = n; acSend(id, { e: 'acFix', to: id, p: A3(s.pos) }); }
      _acH.copy(s.pos);
    }
  }
  // karhossz: legfeljebb 1,6 m
  for (const k of ['l', 'r']) { _acL.set(d[k][0], d[k][1], d[k][2]).sub(_acH); if (_acL.length() > 1.6) { _acL.setLength(1.6).add(_acH); d[k] = A3(_acL); } }
  // --- alak ---
  let m = Math.max(0, Math.min(3, d.m | 0));
  if (m) {
    const seek = game.seekers.indexOf(id);
    const ok = inGame ? (game.mode === 'hs' ? seek >= 0 && m === (ac.sf[seek] || 1) : game.mode === 'pvp' && s.kinds.has('pill')) : acInSB(_acH) || n - (s.gT || -99) < 3 || (game.ph === 'play' && game.players.includes(id) && m === s.m);
    if (!ok) { acDrop('alak', id); m = 0; }
  }
  if (m !== s.m) { s.m = m; s.dmg = 0; s.bleed = 0; }
  d.m = m;
  if (inGame) s.gT = n;
  // --- tárgyak ---
  const A = { h: _acH }, code = c => { c |= 0; if (!c) return 0; const k = itKey(c); if (!k || !acItemOK(id, s, A, k)) { acDrop('targy', id); return 0; } return c; };
  if (Array.isArray(d.it)) {
    d.it = [code(d.it[0]), code(d.it[1])]; if (!d.it[0] && !d.it[1]) d.it = 0;
    else {
      let lit = false; d.it.forEach((c, i) => { if (!c) return; const k = itKey(c); s.w[k] = n; (s.at || (s.at = {}))[k] = Array.isArray(d.ia) ? d.ia[i] | 0 : 0; if (itLit(c)) { if (k === 'dynamite') lit = true; else if (k === 'firework') { if (n - (s.fwS || -99) > 0.6) { s.fw0 = n; s.fwOk = acRate(s, 'fwk', 0.15, 4); } s.fwS = n; if (s.fwOk && n - s.fw0 < 5) s.fw = n; } } });      // (v69) egy tűzijáték legfeljebb 5 mp-ig visz
      if (lit) { if (n - (s.lit || -99) > 0.6) s.lit0 = n; s.lit = n; }
    }
  } else d.it = 0;
  d.hs = code(d.hs);
  if ((d.bk | 0) && !acItemOK(id, s, A, 'shotgun')) { acDrop('targy', id); d.bk = 0; }
  d.lp = d.lp && !inGame ? 1 : 0;
  if (d.ht && !(HAT_BY_KEY[d.ht] && slotOf(d.ht) === 'hat')) d.ht = 0; if (d.fc && !(HAT_BY_KEY[d.fc] && slotOf(d.fc) === 'face')) d.fc = 0;
  // --- megfogás: csak szörny, csak közelről, csak élő majmot ---
  for (const k of ['gl', 'gr']) {
    const to = d[k]; if (!to) { d[k] = ''; continue; }
    if (typeof to !== 'string' || !m) { d[k] = ''; continue; }
    const np = npcById(to), B = np ? null : acP(to), hp = k === 'gl' ? d.l : d.r;
    const cont = n - (s.held[to] || -99) < 0.6, lim = cont ? 4.5 : 2.6, th = np ? np.head : B && B.h;
    const own = { h: _acH, l: _acL.set(d.l[0], d.l[1], d.l[2]), r: _acO.set(d.r[0], d.r[1], d.r[2]), m };
    if (!th || Math.hypot(hp[0] - th.x, hp[1] - th.y, hp[2] - th.z) > lim || (B && (B.d || B.m !== 0 || !acMayHurt(id, own, to, B) || acHideOn(id) || (!cont && !acLOS(own, B))))) { acDrop('fogas', id); d[k] = ''; continue; }
    s.held[to] = n;
  }
  // --- (v67) ál-halál: aki csak halottnak mondja magát (hogy ne lehessen eltalálni), az kiesik / újra látszik ---
  if (d.d) { s.fd = (s.fd || 0) + dt; if (inGame && s.fd > 2.5) { s.fd = 0; acDrop('al-halal', id); game.alive = game.alive.filter(x => x !== id); game.sendT = 0; } else if (!inGame && s.fd > DEAD_TIME + 4 && s.deadTil < n) { acDrop('al-halal', id); d.d = 0; } } else s.fd = 0;
  // --- halál: akinek meg kellett halnia, az halott marad ---
  if (d.d) { s.due = 0; s.dmg = 0; s.bleed = 0; s.hp = PVP_HP; }
  if (s.deadTil > n || (game.ph === 'play' && game.mode !== 'rr' && game.players.includes(id) && !game.alive.includes(id) && mapAt(_acH) && acNow() - ac.startT > 2 && !d.d)) { d.d = 1; d.gl = d.gr = ''; }
  // aki él a játékban, de elhagyta a pályát, kiesett
  if (inGame && !d.d && n - ac.startT > 5 && !(game.mode === 'rr' ? inRRArea(_acH) : mapAt(_acH))) { if (!s.outT) s.outT = n; else if (n - s.outT > 4) { s.outT = 0; acDrop('kilepett-a-palyarol', id); game.alive = game.alive.filter(x => x !== id); game.sendT = 0; } } else s.outT = 0;
  d.ms = (d.ms | 0) & 7; d.n = cleanName(d.n);
  return true;
}
function acSend(id, ev) { ev.t = 'ev'; ev.from = myIdOr(); const c = net.conns.get(id); if (c) { try { c.send(ev); } catch (e) {} } }

// ---- ÉLETERŐ KÖNYVELÉS a hoston: aki a találatok szerint meghalt, de nem 'hal meg' (halhatatlan csalás), azt a host öli meg ----
function acLedger(ev) {
  if (!net.isHost) return;
  if (ev.e === 'gstart') { ac.startT = acNow(); ac.dur = +ev.dur || 0; ac.sf = (ev.sf || []).slice(); for (const s of ac.s.values()) { s.kinds.clear(); s.dmg = 0; s.hp = PVP_HP; s.due = 0; s.bleed = 0; s.home = null; s.teleT = -99; s.outT = 0; s.held = {}; s.tok = []; } return; }
  if (ev.e === 'die') { const s = ac.s.get(ev.id); if (s) { s.due = 0; s.dmg = 0; s.bleed = 0; s.hp = PVP_HP; } return; }
  const to = ev.e === 'rrBang' ? (ev.b ? ev.v : null) : ev.e === 'srShot' ? (ev.live && ev.lv <= 0 ? ev.tg : null) : ev.e === 'lbShot' ? (ev.b ? ev.tg : null) : ev.e === 'vkDrank' ? (ev.r === 'die' ? ev.by : null) : ev.to;
  if (!to || !net.conns.has(to)) return;
  const r = net.remotes.get(to), s = acS(to); if (!r || r.d) return;
  const kill = (c, w = 2) => { if (!s.due) { s.due = acNow() + w; s.cause = c; } };
  switch (ev.e) {
    case 'hit': case 'botHit': { const k = ev.k === 's' ? 's' : ev.k === 'p' ? 'p' : ev.af === 3 ? 'c3' : 'c1'; s.dmg += ev.dm != null ? ev.dm * (r.m ? 0.35 : 1) : DMG[k][r.m ? 1 : 0]; if (s.dmg > 1.08) kill(ev.k === 'p' ? 'slam' : ev.k); break; }
    case 'pvpHit': if (acPlaying(to)) { s.hp--; if (s.hp <= 0) kill('slam'); } break;
    case 'limb': if (ev.part === 'head') kill('decap'); else if (!s.bleed) s.bleed = acNow() + BLEED_TIME + 3; break;
    case 'tear': case 'sgKill': kill('tear'); break;
    case 'slam': kill('slam'); break;
    case 'rrBang': case 'srShot': case 'lbShot': kill('s', 2.5); break;
    case 'vkDrank': kill('s', 4); break;
  }
}
function acTick() {
  if (!net.isHost) return;
  const n = acNow();
  for (const [id, s] of ac.s) {
    const r = net.remotes.get(id); if (!net.conns.has(id) || !r) { if (!net.conns.has(id)) ac.s.delete(id); continue; }
    if (s.bleed && n > s.bleed) { s.bleed = 0; if (!r.d && (r.ms & 6)) { s.due = n; s.cause = 'bleed'; } }
    if (s.due && n > s.due) {
      s.due = 0; s.dmg = 0; s.hp = PVP_HP; if (r.d) continue;
      acDrop('halhatatlan', id); s.deadTil = n + DEAD_TIME;
      acSend(id, { e: 'acKill', to: id, c: s.cause });
      emit({ e: 'die', id, c: s.cause });
      if (game.alive.includes(id)) { game.alive = game.alive.filter(x => x !== id); game.sendT = 0; }
    }
  }
}
// a vendég: a host szerint meghaltál / szabálytalan helyen vagy
function acApply(ev) {
  if (ev.to !== myIdOr()) return;
  if (ev.e === 'acKill') { if (!me.dead) dieMe(typeof ev.c === 'string' ? ev.c : 's'); return; }
  if (ev.e === 'acFix' && acVec(ev.p) && !me.dead) { getHead(_head); rig.position.x += ev.p[0] - _head.x; rig.position.y += ev.p[1] - _head.y; rig.position.z += ev.p[2] - _head.z; me.tunH = null; vel.set(0, 0, 0); velHistory.length = 0; wasTouching = false; for (const h of hands) { h.touching = false; h.justStarted = true; } rig.updateMatrixWorld(true); }
}
// PONTOK / KALAPOK: a mentett értékek aláírva (átírva a böngészőben érvénytelenek -> a kezdő értékek)
function acHash(s) { let a = 0x811c9dc5, b = 0x1b873593; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c ^ (a >>> 13), 0x5bd1e995); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }
function acSig(p, h) { let id = load('lab_uid', ''); if (!id) { id = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2); store('lab_uid', id); } return acHash('lL7#' + id + '|' + p + '|' + h + '|x66q') + acHash(h + '~' + id + '~' + p); }

function handleEv(ev) {
  acLedger(ev);
  if (ev.e === 'acKill' || ev.e === 'acFix') { acApply(ev); return; }
  if (ev.e === 'gs' || ev.e === 'vote' || ev.e === 'gstart' || ev.e === 'gend' || ev.e === 'gout' || ev.e === 'pvpHit' || ev.e === 'tag' || ev.e === 'rrPull' || ev.e === 'rrBang' || ev.e === 'sgAct' || ev.e === 'srShot' || ev.e === 'sgUse' || ev.e === 'sgMove' || ev.e === 'lbAct' || ev.e === 'lbPlace' || ev.e === 'lbCall' || ev.e === 'lbShot' || ev.e === 'vkAct' || ev.e === 'vkThrow' || ev.e === 'vkDrank' || ev.e === 'btl') { onGameEvent(ev); return; }
  switch (ev.e) {
    case 'door': setDoorOpen(ev.i, !!ev.o); break;
    case 'mdoor': setMapDoor(ev.m, ev.i, !!ev.o); break;
    case 'lid': { const c = chests[ev.ci | 0]; if (c) c.open = !!ev.o; break; }
    case 'pill': { const c = chests[ev.ci | 0]; if (c) c.hasPill = false; break; }
    case 'chestReset': chest.hasPill = true; chest.open = false; break;
    case 'pillBack': { const c = chests[ev.ci | 0]; if (c) c.hasPill = true; break; }
    case 'npcReset': for (const n of npcs) if (!n.bot) spawnNPC(n); break;
    case 'bots': applyBots(ev); break;
    case 'botShot': onBotShot(ev); break;
    case 'botHit': onHit(ev); break;
    case 'hit': onHit(ev); break;
    case 'itDrop': spawnLoose(ev); break;
    case 'itPick': removeLoose(ev.id); break;
    case 'bdAdd': bdAdd(ev); break; case 'bdDel': bdDel(ev.id); break; case 'bdHit': bdHit(ev.id); break; case 'glBrk': glassBreak(ev.i | 0); break; case 'bds': bdOnSync(ev); break;      // (v74)
    case 'irHit': irHit(ev); break; case 'irs': irOnSync(ev); break;      // (v75) vas roncsok
    case 'lch': case 'lcs': case 'tr': case 'trs': case 'craft': if (ECO) ECO.onEv(ev); break;      // (v68)
    case 'boom': if (ev.id) { if (ECO) ECO.looseBoom(ev.id); removeLoose(ev.id); } doBoom(V3(ev.p), ev.from); break;
    case 'itShot': onItemShot(ev); break;
    case 'sgShot': onSgShot(ev); break;
    case 'sgKill': onSgKill(ev); break;
    case 'regrow': { const r = net.remotes.get(ev.id); if (r) { if (r.avatar) regrowFx(r.ms || r.avatar.missing, r.avatar); r.ms = 0; if (r.avatar) r.avatar.setMissing(0); } break; }
    case 'shot': spawnProjectile(V3(ev.p), V3(ev.d), ev.from === myIdOr()); break;
    case 'npcThrow': {
      const n = npcs[ev.i]; if (!n || !n.alive) break;
      n.head.copy(V3(ev.p)); n.vel.copy(V3(ev.v)); n.flying = true; n.thrower = ev.from; n.heldOff = null; n.throwT = 0.4;
      break;
    }
    case 'npcDie': { const n = npcs[ev.i]; if (n) killNPC(n, ev.c, ev.v ? V3(ev.v) : null, false, ev.pl); break; }
    case 'slice': doSlice(ev.i, ev.pl); break;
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
  let mask = 0; npcs.forEach((n, i) => { if (n.alive && !n.bot) mask |= 1 << i; });
  return [doors[0] && doors[0].open ? 1 : 0, doors[1] && doors[1].open ? 1 : 0, chest.open ? 1 : 0, chest.hasPill ? 1 : 0, mask, doors[2] && doors[2].open ? 1 : 0, doors[3] && doors[3].open ? 1 : 0];
}
function applyWorld(w) {
  if (!Array.isArray(w)) return;
  setDoorOpen(0, !!w[0]); setDoorOpen(1, !!w[1]); if (w.length > 5) setDoorOpen(2, !!w[5]); if (w.length > 6) setDoorOpen(3, !!w[6]);
  chest.open = !!w[2]; chest.hasPill = !!w[3];
  npcs.forEach((n, i) => { if (n.bot) return; const a = !!(w[4] & (1 << i)); if (a && !n.alive) spawnNPC(n); else if (!a && n.alive) killNPC(n, 'c', null, true); });
}

// ============================================================
//  SAJÁT ÁLLAPOT (forma, sérülés, halál, megfogva)
// ============================================================
const me = { form: 0, dead: false, deadT: 0, cs: 0, ss: 0, dmg: 0, downT: 0, flungT: 0, grabbed: null, thrownT: 0, slam: false, pillHand: null, flash: 0, ignoreGrab: null, ignoreT: 0, deathPos: new THREE.Vector3(), missing: 0, bleedT: 0, wasInSB: false };
// ---- (v51) PONTOK + KALAPOK (a gépen mentve) ----
// (v66) a mentés alá van írva: ha valaki átírja a böngészőben, a kezdő értékek jönnek. A régi (aláíratlan) mentéseket 2027. február 1-ig átvesszük.
{ const p = load('lab_points', '500'), h = String(load('lab_hats', '')), sg_ = load('lab_sig', ''), ok = sg_ ? sg_ === acSig(p, h) : Date.now() < Date.UTC(2027, 1, 1);
  me.points = ok ? parseInt(p, 10) : 500; if (!isFinite(me.points) || me.points < 0) me.points = 500;
  me.ownHats = new Set((ok ? h : '').split(',').filter(k => HAT_BY_KEY[k])); }
// (v55) két hely: KALAP (me.hat) + ARC KIEGÉSZÍTŐ (me.face) – mindkettőből egyszerre 1 lehet rajtad
const slotOf = k => (HAT_BY_KEY[k] && HAT_BY_KEY[k].slot) || 'hat';
const okWear = (k, slot) => HAT_BY_KEY[k] && slotOf(k) === slot && me.ownHats.has(k) ? k : '';
me.hat = okWear(load('lab_hat', ''), 'hat'); me.face = okWear(load('lab_face', ''), 'face');
me.tryHat = ''; me.tryFace = '';
const wornIn = s => s === 'face' ? me.face : me.hat;
const setWorn = (s, k) => { if (s === 'face') me.face = k; else me.hat = k; };
const tryIn = s => s === 'face' ? me.tryFace : me.tryHat;
const setTry = (s, k) => { if (s === 'face') me.tryFace = k; else me.tryHat = k; };
function saveHatState() { store('lab_points', String(me.points | 0)); store('lab_hats', [...me.ownHats].join(',')); store('lab_sig', acSig(String(me.points | 0), [...me.ownHats].join(','))); store('lab_hat', me.hat || ''); store('lab_face', me.face || ''); }
// a kalap a fej horgonyára kerül (a fejjel mozog); a küldött modellek (cilinder, cserép, maszkok) a fej csontra, úgy ahogy a modellben voltak
function syncHat(av, k, slot = 'hat') {
  if (!av || !av.hatAnchor) return;
  k = k || '';
  const KK = '_acc_' + slot + 'K', MM = '_acc_' + slot + 'M';
  if (av[KK] === k) return;
  if (av[MM]) { av[MM].parent && av[MM].parent.remove(av[MM]); av[MM] = null; }
  av[KK] = k;
  if (!k) return;
  const m = makeHat(k); if (!m) return;
  const ly = av.layer != null ? av.layer : 0; m.traverse(o => o.layers.set(ly));
  if (m.userData.bone && av.hatAnchor.parent) { av.hatAnchor.parent.add(m); av[MM] = m; return; }
  // (v55) a saját kalapjaim úgy ülnek, ahogy a küldött cilinder: mélyebben és hátrébb a fejen
  const sc = (av.hatAnchor.userData.r || HAT_R) / HAT_R; m.scale.multiplyScalar(sc); m.position.set(0, -0.028 * sc, 0.06 * sc);
  av.hatAnchor.add(m); av[MM] = m;
}
// letépett karral az a kéz nem tud kapaszkodni / fogni
function armGone(h) { return !!(me.missing & (h.side === 'left' ? 2 : 4)); }
// (v59) visszanövés: az avatar(ok)on elindul az animáció + hang (csontropogás, cuppogás) + egy kis vér
// ---- (v61) visszanövés effekt: zöld energia szemcsék spiráloznak a növő rész felé, zöld lüktető fény, a végén zöld szikra + vér pukkanás ----
const regens = [], REGEN_TX = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(230,255,235,1)'); gr.addColorStop(0.25, 'rgba(90,255,140,0.8)'); gr.addColorStop(1, 'rgba(0,255,80,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const _rgP = new THREE.Vector3(), _rgD = new THREE.Vector3();
function updateRegens(dt) {
  for (let i = regens.length - 1; i >= 0; i--) {
    const R = regens[i]; R.t += dt; R.ft -= dt;
    if (R.t > 2.9) {
      R.av.stumpInfo(R.part, _rgP, _rgD);
      for (let k = 0; k < 18; k++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: REGEN_TX, color: 0x7dffa0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); sp.position.copy(_rgP); const s0 = 0.03 + Math.random() * 0.03; sp.scale.setScalar(s0); scene.add(sp); boomFx.push({ m: sp, t: 0, life: 0.5 + Math.random() * 0.4, v: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).multiplyScalar(2.2), op: 1, grow: 0, s: s0 }); }
      fxFlash(_rgP, 0x50ff80, 3, 1.6, 0.35); bloodBurst(_rgP, 12, 1.2);
      regens.splice(i, 1); continue;
    }
    R.av.stumpInfo(R.part, _rgP, _rgD);
    // a növő rész közepe: a csonktól kifelé, ahogy nő
    const grow = Math.min(1, R.t / 1.2) * 0.25;
    _rgP.addScaledVector(_rgD, grow);
    for (let k = 0; k < 2; k++) {
      const a = Math.random() * 6.28, r = 0.18 + Math.random() * 0.15;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: REGEN_TX, color: k ? 0x46ff7a : 0xb8ffc8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      sp.position.set(_rgP.x + Math.cos(a) * r, _rgP.y + (Math.random() - 0.5) * 0.25, _rgP.z + Math.sin(a) * r);
      const s0 = 0.015 + Math.random() * 0.025; sp.scale.setScalar(s0); scene.add(sp);
      const v = _rgD.subVectors(_rgP, sp.position).multiplyScalar(3.2).add(_ia.set(-Math.sin(a), 0.2, Math.cos(a)).multiplyScalar(0.6)).clone();
      boomFx.push({ m: sp, t: 0, life: 0.3, v, op: 0.9, grow: -0.6, s: s0 });
    }
    if (R.ft <= 0) { R.ft = 0.35; fxFlash(_rgP, 0x40ff70, 2.2, 0.9, 0.3); }
  }
}function regrowFx(mask, ...avs) {
  if (!mask) return;
  const main = avs.find(a => a); if (!main) return;
  for (const a of avs) if (a && a.regrow) a.regrow(mask);
  const p = new THREE.Vector3(), d = new THREE.Vector3();
  for (const part of ['armL', 'armR', 'head']) if (mask & PART_BIT[part]) regens.push({ av: main, part, t: 0, ft: 0 });
  for (const part of ['armL', 'armR', 'head']) if (mask & PART_BIT[part]) { main.stumpInfo(part, p, d); bloodJet(p.clone(), d.clone(), 14, 1.6, 0.5);
    const pp = p.clone(); for (let i = 0; i < 6; i++) setTimeout(() => { beep(180 + Math.random() * 260, 0.04, 0.05, 'square'); if (i % 2) beep(70 + Math.random() * 40, 0.08, 0.06, 'sawtooth'); }, 150 + i * 170);
    setTimeout(() => { if (!playSound('tear', pp, 0.45)) beep(90, 0.3, 0.06, 'sawtooth'); }, 1150);
  }
}
function setMyMissing(mask) {
  me.missing = mask;
  if (myMirrorAvatar) myMirrorAvatar.setMissing(mask);
  if (myFPAvatar) myFPAvatar.setMissing(mask);
}
const bodyOff = new THREE.Vector3(0, -0.75, 0);   // a törzs alja a fejhez képest (a modellből mérve)

// ============================================================
//  ÚJ TEREK: előtér (PVP / SAND BOX ajtók) + SAND BOX szoba
// ============================================================
// (v51) a vászon a tábla arányát követi (eddig mindig 512x160 volt -> széthúzott / levágott szöveg), a szöveg mindig belefér
function signTex(text, sub, color = '#3dff7a', bg = '#1b201d', aspect = 3.2) {
  const H = 192, W = Math.max(192, Math.min(2048, Math.round(H * aspect / 32) * 32));
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = color; g.lineWidth = 9; g.strokeRect(7, 7, W - 14, H - 14);
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  const fit = (s, px, maxW) => { let p = px; g.font = `bold ${p}px Arial, sans-serif`; const mw = g.measureText(s).width; if (mw > maxW) { p = Math.max(10, Math.floor(p * maxW / mw)); g.font = `bold ${p}px Arial, sans-serif`; } return p; };
  const maxW = W - 40;
  if (sub) {
    fit(text, 92, maxW); g.fillText(text, W / 2, 74);
    fit(sub, 40, maxW); g.globalAlpha = 0.92; g.fillText(sub, W / 2, 148); g.globalAlpha = 1;
  } else { fit(text, 110, maxW); g.fillText(text, W / 2, H / 2 + 4); }
  const n = W * H / 400; for (let i = 0; i < n; i++) { g.fillStyle = `rgba(20,25,20,${Math.random() * 0.35})`; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const signs = [];
function addSign(text, sub, w, h, pos, normal, color, bg) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: signTex(text, sub, color, bg, w / h) }));
  m.position.copy(pos).addScaledVector(normal, 0.015); m.lookAt(_tmpV.copy(m.position).add(normal)); scene.add(m);
  m.userData.sign = text; signs.push(m); return m;
}
const _Z = new THREE.Vector3(0, 0, 1);

// --- ajtók (felfelé csúsznak) ---
const doors = [];
function makeDoor(group, box, h) { const d = { group, box, open: false, t: 0, h, lights: [] }; doors.push(d); addCollider(box); return d; }
function setDoorOpen(i, o) { const d = doors[i]; if (!d || d.open === o) return; d.open = o; playSound('sdoor', d.box.getCenter(new THREE.Vector3()), 0.9); }
function updateDoors(dt) {
  for (const d of doors) {
    const goal = d.open ? 1 : 0;
    d.t += Math.sign(goal - d.t) * Math.min(Math.abs(goal - d.t), dt * 0.9);
    d.group.position.y = d.t * (d.h - 0.05);
    if (d.t > 0.3) removeCollider(d.box); else addCollider(d.box);
    if (d.secret && dl) { const i = dl.colliders.indexOf(d.box); if (d.t > 0.3) { if (i >= 0) dl.colliders.splice(i, 1); } else if (i < 0) dl.colliders.push(d.box); }
    if (d.lights.length) { d.lights[0].material.color.setHex(d.open ? 0x3dff7a : 0x0c3318); d.lights[1].material.color.setHex(d.open ? 0x3a0c0c : 0xff2a2a); }
  }
}

// --- (v59) PÁLYA AJTÓK: zsanéron forduló, kinyitható / becsukható ajtók (labor) ---
// a pálya adja: map.doors[i] = { pivot, col, center, apply(t), open, t, cool }
function mapDoorToggle(mi, i) {
  const d = GMS[mi] && GMS[mi].doors && GMS[mi].doors[i]; if (!d || d.cool > 0) return false;
  emit({ e: 'mdoor', m: mi, i, o: d.open ? 0 : 1 }); return true;
}
function setMapDoor(mi, i, o) {
  const d = GMS[mi] && GMS[mi].doors && GMS[mi].doors[i]; if (!d) return;
  d.open = !!o; d.cool = 0.6;
  if (!playSound('tap', d.center, 0.6)) beep(o ? 140 : 95, 0.18, 0.05, 'sawtooth');
  doorCreak(d.center, o);
}
const _dl = new THREE.Vector3();
function updateMapDoors(dt) {
  GMS.forEach((m, mi) => {
    if (!m.doors) return;
    for (const d of m.doors) {
      d.cool -= dt;
      const goal = d.open ? 1 : 0;
      if (d.t !== goal) d.apply(d.t + Math.sign(goal - d.t) * Math.min(Math.abs(goal - d.t), dt * 2.6));
      // VR: a kézzel meglökött ajtó kinyílik / becsukódik
      if (!m.group.visible || d.cool > 0) continue;
      for (const h of hands) {
        if (!h.active || !h.wvel || h.wvel.length() < 0.6) continue;
        for (const p of h.probes) {
          _dl.copy(p.last); d.pivot.worldToLocal(_dl);
          if (_dl.x > 0.15 && _dl.x < d.w && _dl.y > 0.3 && _dl.y < d.h - 0.2 && Math.abs(_dl.z) < 0.09 + p.r) { haptic(h, 0.5, 40); mapDoorToggle(mi, d.i); break; }
        }
        if (d.cool > 0) break;
      }
    }
  });
}
// PC: a legközelebbi / célzott ajtó (E gomb)
function nearMapDoor(head) {
  let best = null, bd = 2.0; camera.getWorldDirection(_v2);
  GMS.forEach((m, mi) => { if (!m.doors || !m.group.visible) return; for (const d of m.doors) {
    _v1.subVectors(d.center, head); const dist = _v1.length(); if (dist > 2.6) continue;
    const s = dist - Math.max(0, _v1.normalize().dot(_v2)) * 0.9; if (s < bd) { bd = s; best = [mi, d.i]; } } });
  return best;
}
const buttons = [];
const btnPlateMat = M.hazard, btnRingMat = new THREE.MeshLambertMaterial({ color: 0x2a2d2b });
function makeButton(pos, normal, label, onPress, capHex = 0xd42020) {
  const g = new THREE.Group(); g.position.copy(pos); scene.add(g);
  { const n = normal.clone().normalize();   // (v58) a felirat mindig álló (nem fejjel lefelé / tükrözve), bármerre néz a gomb
    if (Math.abs(n.y) < 0.97) { const x = new THREE.Vector3(0, 1, 0).cross(n).normalize(), y = new THREE.Vector3().crossVectors(n, x); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, n)); }
    else g.quaternion.setFromUnitVectors(_Z, n); }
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
  addBox(2.15, 5, 0.2, 12.675, 2.5, 3.2, wallM2);
  addBox(4.85, 5, 0.2, 17.875, 2.5, 3.2, wallM2);
  addBox(1.7, 2.2, 0.2, 14.6, 3.9, 3.2, wallM2);          // (v51) a SZÖRNY FOLYOSÓ ajtaja fölött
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

  buildSandbox(wallM2, floorM, ceilM);
}

// ============================================================
//  SAND BOX (v48): x 8.2..56.2, z 3.3..43.3
//   FOLYOSÓ (z 3.3..8.3, alacsony): LÁDA, ÁTVÁLTOZÓ fülkék HOLOGRAMMAL, TÁRGYAK oszlopokon
//   NPC TEREM (x 8.2..30.2, z 8.55..43.3): boncasztalok, cellák, hullaházi fiókok, tartályok, lógó zsákok
//   PVP ARÉNA (x 30.45..56.2, z 8.55..43.3): erkély lépcsőkkel, középső torony, konténerek, betonfalak, hordók
// ============================================================
const SB = { x0: 8.2, x1: 56.2, z0: 3.3, z1: 43.3, H: 6 };
const SB_COR = { z1: 8.3, H: 3.4 };
const SD = { z: 36, z0: 35.25, z1: 36.75, h: 2.6 };            // (v67) TITKOS AJTÓ az NPC terem nyugati falában
// (v67) TITKOS LABOR: x -104.1..7.9, z 22..150 (biglab.js; v75: +32 m észak felé); csak a titkos ajtón át érhető el
function inDL(p) { return p.x > -104.4 && p.x < 8.1 && p.z > 21.85 && p.z < 150.2 && p.y > -4 && p.y < 9; }
// (v68) SAFE ZONE: a titkos ajtó mögötti terem + folyosó (itt senki sem sebezhet, a botok nem jönnek be)
const SAFE8 = [{ x0: -20.1, x1: 8.15, z0: 21.9, z1: 38.05 }];
const SAFE_FOG = { c: new THREE.Color(0x3c4743), n: 10, f: 42 };      // a safe zone világos
function inSafe8(p, m = 0) { return inRect(p, SAFE8[0], m); }
var ECO = null;                                                // (v68) a tárgy- és pénzrendszer (a fájl vége felé épül fel)
const MC = { x0: 13.5, x1: 30.4, z0: -2.2, z1: 3.1 };          // (v51) SZÖRNY FOLYOSÓ: külön folyosó a tárgy folyosó mellett (köztük fal)
const SB_NPC = { x0: 9.0, x1: 29.4, z0: 9.4, z1: 39.0 };     // piros négyzet: NPC terem (itt is lehet PVP-zni)
const SB_PVP = { x0: 31.2, x1: 55.4, z0: 9.4, z1: 42.6 };    // piros négyzet: PVP aréna
const inRect = (p, r, m = 0) => p.x > r.x0 - m && p.x < r.x1 + m && p.z > r.z0 - m && p.z < r.z1 + m;
const IC = { x0: 30.8, x1: 50.4, z0: -2.2, z1: 3.1 };          // (v67) TÁRGY FOLYOSÓ: külön folyosó, mint a szörnyeké (a tárgyak párban, egymással szemben)
const IC_DX = 33.2;                                            // az ajtaja (a régi folyosó északi falán)
const PILLARS = [['revolver', 37.5, -1.35], ['shotgun', 37.5, 2.25], ['branch', 41.5, -1.35], ['sword', 41.5, 2.25], ['dynamite', 45.5, -1.35], ['greenpill', 45.5, 2.25], ['headlamp', 48.9, 0.45], ['rifle', 34.6, -1.35]].map(([k, x, z]) => ({ k, p: new THREE.Vector3(x, 0.63, z) }));
const ITEM_NAME = { revolver: 'REVOLVER', branch: 'BOT', dynamite: 'DINAMIT', greenpill: 'ZÖLD PIRULA', sword: 'KARD', shotgun: 'SÖRÉTES', headlamp: 'FEJLÁMPA', rifle: 'HUNTING RIFLE' };
const ITEM_SUB = { rifle: 'HÁTRA - ELŐRE, LŐJ', revolver: 'RAVASZ = LÖVÉS', branch: 'ÜSD LE VELE', dynamite: 'RAVASZ = GYÚJTÁS', greenpill: 'B/Y = MEGESZED', sword: 'SZELETELJ VELE', shotgun: 'HÚZD FEL, LŐJ', headlamp: 'EMELD A FEJEDRE' };
function bloodTex(seed, kind) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  let s = seed * 9301 + 49297; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  if (kind === 'hand') {
    g.fillStyle = 'rgba(105,4,6,0.85)';
    for (let k = 0; k < 2; k++) {
      const ox = 70 + k * 100 + r() * 10, oy = 90 + r() * 40;
      g.beginPath(); g.ellipse(ox, oy + 30, 22, 26, 0, 0, 7); g.fill();
      for (let f = 0; f < 4; f++) { g.beginPath(); g.ellipse(ox - 16 + f * 11, oy - 8 - (f === 1 || f === 2 ? 8 : 0), 5, 15, 0, 0, 7); g.fill(); }
      g.beginPath(); g.ellipse(ox + 24, oy + 22, 5, 12, -0.8, 0, 7); g.fill();
      for (let d = 0; d < 3; d++) { const x = ox - 12 + r() * 24, L = 30 + r() * 70; g.fillRect(x, oy + 45, 3 + r() * 3, L); g.beginPath(); g.arc(x + 2.5, oy + 45 + L, 4, 0, 7); g.fill(); }
    }
  } else if (kind === 'trail') {
    g.lineCap = 'round';
    for (let k = 0; k < 3; k++) { g.strokeStyle = `rgba(${80 + r() * 30 | 0},6,8,${0.35 + r() * 0.35})`; g.lineWidth = 18 + r() * 26; g.beginPath(); g.moveTo(10, 128 + (r() - 0.5) * 40); g.bezierCurveTo(90, 90 + r() * 80, 170, 90 + r() * 80, 246, 128 + (r() - 0.5) * 40); g.stroke(); }
  } else {
    const cx = 128, cy = 120;
    g.fillStyle = 'rgba(72,10,10,0.9)'; g.beginPath();
    for (let a = 0; a < 6.3; a += 0.3) { const d = 20 + r() * 26; g.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.85); } g.fill();
    for (let i = 0; i < 60; i++) { const a = r() * 6.28, d = 28 + Math.pow(r(), 0.8) * 92; g.fillStyle = `rgba(${60 + r() * 30 | 0},8,8,${0.6 + r() * 0.35})`; g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.5 + r() * 5, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// piros négyzet a padlón: sötétvörös, kopott festés + vastag piros szegély
function redSquareTex() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  g.fillStyle = 'rgba(90,6,8,0.32)'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '20,0,0' : '160,30,30'},${Math.random() * 0.16})`; g.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 14, 1 + Math.random() * 3); }
  g.strokeStyle = 'rgba(205,18,18,0.95)'; g.lineWidth = 10; g.strokeRect(5, 5, 502, 502);
  g.strokeStyle = 'rgba(40,0,0,0.6)'; g.lineWidth = 2; g.strokeRect(14, 14, 484, 484);
  for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(30,25,20,0.5)'; g.fillRect(Math.random() * 512, Math.random() * 512, 3 + Math.random() * 30, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function addRedSquare(r, label, signPos, signN) {
  const w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
  addDecal(redSquareTex(), w, d, V(cx, 0.0, cz), V(0, 1, 0), { opacity: 1 });
  addSign(label, 'ITT LEHET PVP-ZNI', 3.0, 0.92, signPos, signN, '#ff3030', '#120000');
}
const sbFlicker = [];
const vrHeavy = [];       // (v49) nagy, áttetsző fénykúpok: VR-ban kikapcsolva (a Quest nem bírja a sok egymásra rajzolt átlátszó felületet)
// (v49) OPTIMALIZÁLÁS: a statikus (nem mozgó) tárgyakat anyagonként és teremenként EGY rajzolássá vonjuk össze (több száz helyett)
function batchStatic(objs, zoneOf, exclude) {
  const buckets = new Map(), zoneGroups = {}, base = THREE.Object3D.prototype.onBeforeRender;
  const zg = z => zoneGroups[z] || (zoneGroups[z] = (() => { const g = new THREE.Group(); g.name = 'zone_' + z; scene.add(g); return g; })());
  const c = new THREE.Vector3();
  for (const o of objs) {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.children.length || Array.isArray(o.material) || exclude.has(o) || o.layers.mask !== 1 || o.parent !== scene || o.onBeforeRender !== base || !o.visible || vrHeavy.includes(o)) continue;
    o.updateMatrixWorld(true);
    const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
    g.boundingBox.getCenter(c).applyMatrix4(o.matrixWorld);
    const z = zoneOf(c), key = o.material.uuid + '|' + z + '|' + Object.keys(g.attributes).sort().join(',') + '|' + (g.index ? 1 : 0) + '|' + o.renderOrder;
    let b = buckets.get(key); if (!b) buckets.set(key, b = { mat: o.material, z, list: [], ro: o.renderOrder });
    b.list.push(o);
  }
  let n0 = 0, n1 = 0;
  for (const b of buckets.values()) {
    n0 += b.list.length;
    if (b.list.length < 2) { if (b.z) zg(b.z).add(b.list[0]); n1++; continue; }
    let merged = null;
    try { merged = mergeGeometries(b.list.map(o => o.geometry.clone().applyMatrix4(o.matrixWorld)), false); } catch (e) { merged = null; }
    if (!merged) { if (b.z) for (const o of b.list) zg(b.z).add(o); n1 += b.list.length; continue; }
    const m = new THREE.Mesh(merged, b.mat); m.renderOrder = b.ro; m.matrixAutoUpdate = false; m.updateMatrix();
    (b.z ? zg(b.z) : scene).add(m); n1++;
    for (const o of b.list) scene.remove(o);
  }
  console.log('[v49] batchStatic:', n0, '->', n1, 'mesh');
  return zoneGroups;
}
let sbZones = {};
// (v49) egy összetett modell (láda, revolver...) azonos anyagú, nem mozgó darabjait egy rajzolássá vonja (a mozgó részek csoportjai megmaradnak)
function mergeChildren(root, exclude = new Set()) {
  const nodes = []; root.traverse(o => { if (!o.isMesh) nodes.push(o); });
  for (const node of nodes) {
    const buckets = new Map();
    for (const o of node.children) {
      if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.children.length || o.name || exclude.has(o) || Array.isArray(o.material) || !o.visible || o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) continue;
      const g = o.geometry, key = o.material.uuid + '|' + Object.keys(g.attributes).sort().join(',') + '|' + (g.index ? 1 : 0) + '|' + o.renderOrder;
      let b = buckets.get(key); if (!b) buckets.set(key, b = []); b.push(o);
    }
    for (const list of buckets.values()) {
      if (list.length < 2) continue;
      let merged = null;
      try { merged = mergeGeometries(list.map(o => { o.updateMatrix(); return o.geometry.clone().applyMatrix4(o.matrix); }), false); } catch (e) { merged = null; }
      if (!merged) continue;
      const m = new THREE.Mesh(merged, list[0].material); m.renderOrder = list[0].renderOrder; m.castShadow = false;
      node.add(m); for (const o of list) node.remove(o);
    }
  }
  return root;
}
// a nem látható termeket ki se rajzoljuk (a falakon nem lehet átlátni)
function updateSBZones(h) {
  const Z = sbZones; if (!Z.cor) return;
  if (inDL(h)) { Z.cor.visible = false; if (Z.pvp) Z.pvp.visible = false; if (Z.npc) Z.npc.visible = h.x > 7.4 || (doors[2] && doors[2].t > 0.001 && h.x > -22); return; }
  const inSB = h.x > SB.x0 - 0.1 && h.x < SB.x1 + 0.1 && h.z > SB.z0 - 0.15 && h.z < SB.z1 + 0.1;
  const inAnte = h.x > 8.0 && h.x < 13.5 && h.z > -3.3 && h.z < 3.4;
  let cor = true, npc = true, pvp = true;
  if (inSB && h.z > 8.43) { if (h.x < 30.33) pvp = false; else npc = false; }
  else if (inSB) { if (h.x < 15.8) pvp = false; }
  else if (inAnte) pvp = false;
  else npc = pvp = false;
  Z.cor.visible = cor; if (Z.npc) Z.npc.visible = npc; if (Z.pvp) Z.pvp.visible = pvp;
}   // vibráló lámpák: { mat, light, base, seed } vagy { rig, seed }

// ---------- (v48) grafikai segédek: sarok árnyék (AO), lámpa fénykúppal, kontakt árnyék ----------
const _gtx = {};
function gtex(k) {
  if (_gtx[k]) return _gtx[k];
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  if (k === 'ao') { const gr = g.createLinearGradient(0, 128, 0, 0); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
  else { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(k === 'pool' ? 0.25 : 0.5, `rgba(255,255,255,${k === 'pool' ? 0.55 : 0.7})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
  const t = new THREE.CanvasTexture(c); return (_gtx[k] = t);
}
const aoMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, alphaMap: null });
const _bx = new THREE.Vector3(), _by = new THREE.Vector3(), _bz = new THREE.Vector3(), _bmx = new THREE.Matrix4();
// a fal tövében sötétedés a falon ÉS a padlón (n = a terem felé)
// (v51) ajtónyílások: itt NINCS sötét sáv (eddig a fal tövi árnyék átment az ajtón = áttetsző "fal")
const AO_GAPS = [[9.45, 12.05, 8.0, 8.9], [40.95, 43.55, 8.0, 8.9], [13.7, 15.5, 2.9, 3.5], [32.3, 34.1, 2.9, 3.5]];
function aoLine(x0, z0, x1, z1, nx, nz, h = 1.1) {
  if (z0 === z1) for (const g of AO_GAPS) {
    const lo = Math.min(x0, x1), hi = Math.max(x0, x1);
    if (z0 >= g[2] && z0 <= g[3] && g[1] > lo && g[0] < hi) {
      if (g[0] - lo > 0.05) aoLine(lo, z0, g[0], z1, nx, nz, h);
      if (hi - g[1] > 0.05) aoLine(g[1], z0, hi, z1, nx, nz, h);
      return;
    }
  }
  if (!aoMat.alphaMap) { aoMat.alphaMap = gtex('ao'); aoMat.needsUpdate = true; }
  const L = Math.hypot(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const w = new THREE.Mesh(new THREE.PlaneGeometry(L, h), aoMat);
  _by.set(0, 1, 0); _bz.set(nx, 0, nz); _bx.crossVectors(_by, _bz); w.quaternion.setFromRotationMatrix(_bmx.makeBasis(_bx, _by, _bz));
  w.position.set(cx + nx * 0.012, h / 2, cz + nz * 0.012); scene.add(w);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(L, h * 0.85), aoMat);
  _by.set(nx, 0, nz); _bz.set(0, 1, 0); _bx.crossVectors(_by, _bz); _by.multiplyScalar(-1); _bx.multiplyScalar(-1);   // sötét oldal a fal felé
  f.quaternion.setFromRotationMatrix(_bmx.makeBasis(_bx, _by, _bz));
  f.position.set(cx + nx * h * 0.425, 0.006, cz + nz * h * 0.425); scene.add(f);
}
function aoRoom(x0, z0, x1, z1, h) { aoLine(x0, z0, x1, z0, 0, 1, h); aoLine(x0, z1, x1, z1, 0, -1, h); aoLine(x0, z0, x0, z1, 1, 0, h); aoLine(x1, z0, x1, z1, -1, 0, h); }
const blobMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
function blobShadow(x, z, w, d, y = 0.007) {
  if (!blobMat.alphaMap) { blobMat.alphaMap = gtex('blob'); blobMat.needsUpdate = true; }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), blobMat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); scene.add(m); return m;
}
const lampShadeM = new THREE.MeshLambertMaterial({ color: 0x23262a, side: THREE.DoubleSide });
// lógó ipari lámpa: kábel, ernyő, izzó, áttetsző fénykúp (por a levegőben), fényfolt a padlón
function lampRig(x, z, top, len, col = 0xf0ffe8, shaft = true) {
  const y = top - len;
  addCyl(0.008, len, x, top - len / 2, z, M.cable, 'y', 5);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.26, 16, 1, true), lampShadeM); shade.position.set(x, y, z); scene.add(shade);
  const bm = new THREE.MeshBasicMaterial({ color: col }); const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), bm); b.position.set(x, y - 0.1, z); scene.add(b);
  let cm = null;
  if (shaft) {
    const hh = y - 0.12;
    cm = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.035, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const c = new THREE.Mesh(new THREE.ConeGeometry(1.55, hh, 20, 1, true), cm); c.position.set(x, hh / 2, z); scene.add(c); vrHeavy.push(c);
  }
  const pm = new THREE.MeshBasicMaterial({ color: col, alphaMap: gtex('pool'), transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), pm); p.rotation.x = -Math.PI / 2; p.position.set(x, 0.012, z); scene.add(p);
  return { bm, cm, pm, col: new THREE.Color(col), cm0: 0.035, pm0: 0.16 };
}
function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]); return t; }
// koszos zöld csempe (alsó falsáv), fém rács, konténer, szekrény, acél
function tileTexDraw(g, w, h) {
  g.fillStyle = '#6f8a7a'; g.fillRect(0, 0, w, h);
  const s = 32;
  for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) {
    const v = 105 + Math.random() * 30; g.fillStyle = `rgb(${v * 0.78 | 0},${v | 0},${v * 0.86 | 0})`; g.fillRect(x + 1, y + 1, s - 2, s - 2);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + 2, y + 2, s - 6, 3);
    if (Math.random() < 0.06) { g.strokeStyle = 'rgba(20,20,20,0.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + Math.random() * s, y); g.lineTo(x + Math.random() * s, y + s); g.stroke(); }
  }
  g.fillStyle = 'rgba(40,36,28,0.65)'; for (let y = 0; y < h; y += s) g.fillRect(0, y, w, 1.5); for (let x = 0; x < w; x += s) g.fillRect(x, 0, 1.5, h);
  const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, 'rgba(40,30,15,0.75)'); gr.addColorStop(0.4, 'rgba(40,30,15,0.15)'); gr.addColorStop(1, 'rgba(40,30,15,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) { const x = Math.random() * w; g.fillStyle = `rgba(${80 + Math.random() * 30 | 0},6,8,${0.3 + Math.random() * 0.4})`; g.fillRect(x, Math.random() * h * 0.5, 2 + Math.random() * 3, 20 + Math.random() * 60); }
  g.fillStyle = 'rgba(25,22,18,0.9)'; g.fillRect(0, 0, w, 5);
}
function gridTexDraw(g, w, h) {
  g.fillStyle = '#1c1e1f'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#5a5f62'; g.lineWidth = 3; for (let i = 0; i <= w; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
  for (let i = 0; i < 200; i++) { g.fillStyle = `rgba(110,60,25,${Math.random() * 0.3})`; g.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 10, 2 + Math.random() * 6); }
}
function contTex(base, label) {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(x, 0, 5, h); g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(x + 7, 0, 3, h); }
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${90 + Math.random() * 40 | 0},${40 + Math.random() * 20 | 0},15,${Math.random() * 0.5})`; const x = Math.random() * w, y = Math.random() < 0.5 ? h - Math.random() * 40 : Math.random() * h; g.fillRect(x, y, 2 + Math.random() * 18, 2 + Math.random() * 12); }
    g.fillStyle = 'rgba(235,230,215,0.8)'; g.font = 'bold 44px monospace'; g.fillText(label, 40, 90); g.font = 'bold 20px monospace'; g.fillText('MAX GROSS 30480 KG   BIO-HAZARD', 40, 124);
    g.strokeStyle = 'rgba(20,15,10,0.8)'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
  });
}
function lockerTexDraw(g, w, h) {
  g.fillStyle = '#4f5b55'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 64) {
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x, 0, 3, h);
    for (let y = 20; y < 70; y += 9) { g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(x + 16, y, 32, 4); }
    g.fillStyle = '#8f9690'; g.fillRect(x + 48, h * 0.48, 6, 26);
    g.fillStyle = 'rgba(220,210,180,0.7)'; g.fillRect(x + 20, 86, 24, 12);
  }
  for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(${100 + Math.random() * 40 | 0},55,25,${Math.random() * 0.35})`; g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 8, 2 + Math.random() * 8); }
}
const steelM = new THREE.MeshPhongMaterial({ color: 0x9aa1a3, shininess: 70, specular: 0x666666 });
const capMats = {
  wood: new THREE.MeshLambertMaterial({ color: 0xc7a066, side: THREE.DoubleSide }),
  metal: new THREE.MeshPhongMaterial({ color: 0xa8adb2, shininess: 90, specular: 0x888888, side: THREE.DoubleSide }),
  bag: new THREE.MeshPhongMaterial({ color: 0x7a0a10, shininess: 60, specular: 0x441111, side: THREE.DoubleSide }),
  flesh: new THREE.MeshPhongMaterial({ color: 0x8a0d12, shininess: 60, specular: 0x441111, side: THREE.DoubleSide }),
  glass: new THREE.MeshPhongMaterial({ color: 0xc8d860, emissive: 0x303a08, shininess: 80, side: THREE.DoubleSide }),
  stone: new THREE.MeshLambertMaterial({ color: 0x8c8c86, side: THREE.DoubleSide }),
};
const lastColl = () => lobbyColliders[lobbyColliders.length - 1];
function sbCrate(x, y, z, s, mat) { const m = addBox(s, s, s, x, y, z, mat); blobShadow(x, z, s * 1.5, s * 1.5); return addSliceable(m, lastColl(), 'wood'); }
const barrelMats = [0x7a2a18, 0x2f4f6a, 0x5a5f2a].map(c => new THREE.MeshPhongMaterial({ color: c, shininess: 35, specular: 0x333333 }));
const barrelRing = new THREE.MeshPhongMaterial({ color: 0x3a3a3a, shininess: 50 });
function sbBarrel(x, z, k = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.9, 18), barrelMats[k % 3]); body.position.y = 0.45; g.add(body);
  for (const y of [0.18, 0.72]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 18), barrelRing); r.position.y = y; g.add(r); }
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.02, 18), barrelRing); lid.position.y = 0.905; g.add(lid);
  lobbyColliders.push(new THREE.Box3(V(x - 0.29, 0, z - 0.29), V(x + 0.29, 0.92, z + 0.29)));
  blobShadow(x, z, 0.95, 0.95);
  return addSliceable(g, lastColl(), 'metal');
}
const bagM = new THREE.MeshPhongMaterial({ color: 0x15171a, shininess: 90, specular: 0x555555 });
function bodyBag(x, y, z, vertical) {
  const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
  const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.25, 6, 12), bagM); if (!vertical) b.rotation.z = Math.PI / 2; b.scale.set(1, 1, 0.75); g.add(b);
  const zip = new THREE.Mesh(new THREE.BoxGeometry(vertical ? 0.02 : 1.4, vertical ? 1.4 : 0.02, 0.01), new THREE.MeshBasicMaterial({ color: 0x8a8a7a })); zip.position.z = 0.166; if (!vertical) { zip.rotation.x = -Math.PI / 2; zip.position.set(0, 0.17, 0); } g.add(zip);
  return addSliceable(g, null, 'bag');
}

// (v49) NPC TEREM extra berendezés – minden tárgynak ütközője van
function buildNPCExtras(podM, wM, gridM) {
  const HZ0 = 8.55, BX = (x0, y0, z0, x1, y1, z1) => lobbyColliders.push(new THREE.Box3(V(x0, y0, z0), V(x1, y1, z1)));
  // (v51) a fertőtlenítő kapu az ajtó mögött kivéve (az ajtó előtt álló „fal” volt)
  addDecal(bloodTex(101, 'trail'), 2.2, 0.9, V(11.2, 0.006, 11.6), V(0, 1, 0), { rotZ: 1.4, opacity: 0.85 });
  // --- gyógyszeres üvegszekrény az északi falon ---
  const cabM = new THREE.MeshLambertMaterial({ color: 0xd9ddd0 }), cabIn = new THREE.MeshLambertMaterial({ color: 0x5a5f58 });
  const bottleM = [0x7a3a12, 0x2a6a3a, 0xd8d8d0, 0x5a1a1a].map(c => new THREE.MeshPhongMaterial({ color: c, shininess: 80, specular: 0x444444 }));
  { const cx = 16.6, zb = HZ0 + 0.02, D = 0.46;
    addBox(3.6, 0.92, D, cx, 0.46, zb + D / 2, cabM, false);
    for (let k = 0; k < 4; k++) { addBox(0.86, 0.38, 0.02, cx - 1.35 + k * 0.9, 0.3, zb + D + 0.01, cabM, false); addBox(0.86, 0.38, 0.02, cx - 1.35 + k * 0.9, 0.7, zb + D + 0.01, cabM, false); addBox(0.2, 0.03, 0.03, cx - 1.35 + k * 0.9, 0.42, zb + D + 0.03, M.metal, false); addBox(0.2, 0.03, 0.03, cx - 1.35 + k * 0.9, 0.82, zb + D + 0.03, M.metal, false); }
    addBox(3.6, 0.06, 0.04, cx, 0.92, zb + D, M.dark, false);
    addBox(3.6, 1.3, 0.04, cx, 1.6, zb + 0.02, cabIn, false);
    addBox(3.6, 0.05, D, cx, 2.27, zb + D / 2, cabM, false); for (const s of [-1, 0, 1]) addBox(0.05, 1.3, D, cx + s * 1.78, 1.6, zb + D / 2, cabM, false);
    for (const y of [1.3, 1.72]) addBox(3.5, 0.025, D - 0.06, cx, y, zb + D / 2, cabM, false);
    for (let i = 0; i < 26; i++) {
      const sh = i % 3, x = cx - 1.65 + (i * 0.47) % 3.3, y = [0.95, 1.3, 1.72][sh] + 0.02, h = 0.12 + (i % 4) * 0.035;
      if (Math.abs(x - cx) < 0.06) continue;
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, h, 8), bottleM[i % 4]); b.position.set(x, y + h / 2, zb + 0.2 + (i % 2) * 0.1); scene.add(b);
    }
    for (const s of [-1, 1]) { const g = addBox(1.74, 1.28, 0.015, cx + s * 0.89, 1.6, zb + D, M.glass, false); g.rotation.y = s < 0 ? -0.05 : 0.5; }
    BX(cx - 1.8, 0, zb, cx + 1.8, 2.3, zb + D + 0.05);
    addSign('GYÓGYSZEREK', 'CSAK ORVOSNAK', 1.0, 0.3, V(cx, 2.47, zb + D + 0.01), V(0, 0, 1), '#9fd8ff', '#020a10');   // (v51) a szekrény ELEJÉN (eddig a teteje eltakarta)
    blobShadow(cx, zb + 0.5, 4.0, 1.0);
  }
  // --- hűtőláda a polc alatt (mintáknak) ---
  { const fm = new THREE.MeshPhongMaterial({ color: 0xe4e6e0, shininess: 40 });
    addBox(1.5, 0.85, 0.7, 23.0, 0.425, HZ0 + 0.4, fm); addBox(1.52, 0.06, 0.72, 23.0, 0.88, HZ0 + 0.4, M.dark, false);
    addSign('MINTÁK', '-18 °C', 0.5, 0.16, V(23.0, 0.6, HZ0 + 0.76), V(0, 0, 1), '#9fd8ff', '#020a10');
    addDecal(bloodTex(102, 'hand'), 0.4, 0.4, V(23.4, 0.45, HZ0 + 0.76), V(0, 0, 1), { opacity: 0.8 }); }
  // --- iroda sarok: íróasztal régi monitorral, szék, iratszekrény ---
  { const x = 27.3, z = 9.9, wd = M.wood || M.crateA;
    addBox(1.7, 0.05, 0.8, x, 0.76, z, wd); for (const sx of [-0.8, 0.8]) addBox(0.06, 0.74, 0.74, x + sx, 0.37, z, M.dark);
    const crt = new THREE.MeshLambertMaterial({ color: 0xbdb6a0 });
    addBox(0.46, 0.4, 0.44, x - 0.2, 1.0, z - 0.1, crt);
    const scr = canvasTex(128, 96, (g, w, h) => { g.fillStyle = '#031208'; g.fillRect(0, 0, w, h); g.fillStyle = '#3dff7a'; g.font = 'bold 11px monospace'; ['ALANY 13: HALOTT', 'ALANY 14: HALOTT', 'ALANY 15: ???', 'SZÖKÉS!!', '> _'].forEach((t, i) => g.fillText(t, 6, 16 + i * 17)); });
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.28), new THREE.MeshBasicMaterial({ map: scr })); sm.position.set(x - 0.2, 1.02, z + 0.125); scene.add(sm);
    addBox(0.44, 0.02, 0.15, x - 0.2, 0.79, z + 0.22, crt, false);
    for (let k = 0; k < 5; k++) { const p = addBox(0.21, 0.004, 0.29, x + 0.35 + (k % 2) * 0.12, 0.787 + k * 0.004, z + (k * 0.07 % 0.2), M.paper || cabM, false); p.rotation.y = k * 0.4; }
    addBox(0.46, 0.06, 0.46, x, 0.47, z + 0.75, M.dark); addBox(0.46, 0.5, 0.06, x, 0.75, z + 0.98, M.dark); addCyl(0.03, 0.44, x, 0.22, z + 0.75, M.metal, 'y', 8);
    addBox(0.5, 1.3, 0.6, 29.7, 0.65, 9.3, M.metal); for (let k = 0; k < 3; k++) addBox(0.42, 0.02, 0.02, 29.7, 0.35 + k * 0.4, 9.61, M.dark, false);
    addDecal(bloodTex(103, 'splat'), 0.8, 0.8, V(x + 0.3, 0.79, z - 0.1), V(0, 1, 0), { opacity: 0.6 });
  }
  // --- mosdók a nyugati falon ---
  for (const z of [29.3, 30.7]) {
    addBox(0.55, 0.2, 0.62, 8.5, 0.86, z, steelM); addBox(0.45, 0.02, 0.5, 8.52, 0.965, z, M.dark, false);
    addBox(0.16, 0.76, 0.16, 8.4, 0.38, z, steelM);
    addCyl(0.015, 0.22, 8.3, 1.07, z, M.metal, 'y', 6); addCyl(0.012, 0.12, 8.36, 1.17, z, M.metal, 'x', 6);
    const mir = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.65), new THREE.MeshPhongMaterial({ color: 0x8a9aa0, shininess: 120, specular: 0xffffff })); mir.rotation.y = Math.PI / 2; mir.position.set(8.215, 1.55, z); scene.add(mir);
    addDecal(bloodTex(104 + z | 0, 'hand'), 0.35, 0.35, V(8.218, 1.5, z + 0.1), V(1, 0, 0), { opacity: 0.85 });
  }
  // --- oszlopok ---
  const concM = new THREE.MeshLambertMaterial({ color: 0x8e8c86, map: TX.wallTexture(93) });
  for (const [x, z] of [[13.6, 27.5], [25.0, 27.5]]) {
    addBox(0.5, SB.H, 0.5, x, SB.H / 2, z, concM); addBox(0.52, 0.5, 0.52, x, 0.25, z, M.hazard, false);
    addDecal(bloodTex(Math.floor(x * 7), 'hand'), 0.45, 0.45, V(x, 1.3, z + 0.26), V(0, 0, 1), { opacity: 0.85 });
    blobShadow(x, z, 1.2, 1.2);
  }
  // --- tolószék, felborult hordágy, állatketrecek ---
  { const x = 15.4, z = 37.2, wm = new THREE.MeshLambertMaterial({ color: 0x1a1a1a });
    addBox(0.5, 0.05, 0.45, x, 0.5, z, M.dark, false); addBox(0.5, 0.5, 0.04, x, 0.78, z + 0.22, M.dark, false);
    for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.025, 6, 20), wm); w.rotation.y = Math.PI / 2; w.position.set(x + s * 0.28, 0.3, z + 0.05); scene.add(w); addCyl(0.04, 0.04, x + s * 0.2, 0.05, z - 0.25, wm, 'x', 8); }
    BX(x - 0.32, 0, z - 0.3, x + 0.32, 1.03, z + 0.3); addDecal(bloodTex(110, 'splat'), 0.7, 0.7, V(x, 0.525, z), V(0, 1, 0), { opacity: 0.8 }); blobShadow(x, z, 0.9, 0.9); }
  { const x = 23.8, z = 37.2, g = new THREE.Group(); g.position.set(x, 0.38, z); g.rotation.x = 1.25; scene.add(g);
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.06, 0.7), steelM); g.add(top);
    for (const dx of [-0.9, 0.9]) for (const dz of [-0.3, 0.3]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.8, 0.04), M.dark); l.position.set(dx, -0.43, dz); g.add(l); }
    BX(x - 1.05, 0, z - 0.45, x + 1.05, 0.8, z + 0.45); addDecal(bloodTex(111, 'trail'), 2.4, 1.0, V(x - 1.6, 0.005, z - 0.4), V(0, 1, 0), { rotZ: 0.2, opacity: 0.85 }); }
  { const cageT = canvasTex(64, 64, (g) => { g.strokeStyle = 'rgba(120,124,120,1)'; g.lineWidth = 3; for (let i = 2; i < 64; i += 10) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.stroke(); } g.lineWidth = 5; g.strokeRect(0, 0, 64, 64); });
    const cageM = new THREE.MeshLambertMaterial({ map: cageT, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide });
    const remM = new THREE.MeshLambertMaterial({ color: 0x3a0d0d });
    for (let k = 0; k < 4; k++) { const x = 28.9, z = 36.0 + (k % 2) * 0.85, y = 0.32 + Math.floor(k / 2) * 0.66;
      addBox(0.8, 0.64, 0.8, x, y, z, cageM, false); const r = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), remM); r.scale.set(1.4, 0.5, 1); r.position.set(x, y - 0.27, z); scene.add(r); }
    BX(28.5, 0, 35.6, 29.3, 1.32, 37.25); blobShadow(28.9, 36.4, 1.2, 2.0); }
  // --- szerv hűtő és csontfűrész a középső boncasztalon, lefolyó csatorna ---
  { const cm = new THREE.MeshPhongMaterial({ color: 0xf0f0ea, shininess: 30 }); addBox(0.42, 0.3, 0.3, 10.8, 1.09, 20.0, cm); addBox(0.43, 0.06, 0.31, 10.8, 1.27, 20.0, new THREE.MeshLambertMaterial({ color: 0xb01818 }), false);
    addSign('EMBERI SZERV', 'NE DÖNTSD MEG', 0.36, 0.11, V(10.8, 1.1, 20.155), V(0, 0, 1), '#ff3030', '#ffffff');
    addBox(0.06, 0.04, 0.42, 10.7, 0.96, 21.0, M.dark, false); addBox(0.2, 0.08, 0.008, 10.7, 0.97, 21.33, steelM, false); }
  addBox(0.14, 0.006, 14.5, 11.7, 0.003, 20.5, M.dark, false);
}
function buildSandbox(wallM2, floorM, ceilM) {
  const W = SB.x1 - SB.x0, cx = (SB.x0 + SB.x1) / 2;
  const HZ0 = 8.55, HD = SB.z1 - HZ0, HCZ = (HZ0 + SB.z1) / 2;           // a két nagy terem z tartománya
  const fM = new THREE.MeshLambertMaterial({ map: TX.floorTexture(12), color: 0xb0b5ac }); fM.map.repeat.set(24, 3);
  const fN = new THREE.MeshLambertMaterial({ map: TX.floorTexture(19), color: 0xa9b0a6 }); fN.map.repeat.set(11, 17);
  const fA = new THREE.MeshLambertMaterial({ map: TX.floorTexture(33), color: 0x8a8580 }); fA.map.repeat.set(13, 17);
  const wM = new THREE.MeshLambertMaterial({ map: TX.wallTexture(41), color: 0xc4c8bc }); wM.map.repeat.set(12, 2.5);
  const wA = new THREE.MeshLambertMaterial({ map: TX.wallTexture(47), color: 0x9a948c }); wA.map.repeat.set(10, 2.5);
  const cM = ceilM.clone(); if (cM.map) { cM.map = cM.map.clone(); cM.map.needsUpdate = true; cM.map.repeat.set(16, 12); }
  const tileT = canvasTex(256, 128, tileTexDraw);
  // (v76) a csempe kép csak a két nagy lapon van; a 2 cm-es tetején / oldalán egy csempe közepének a színe (eddig oda is rá volt préselve
  //       az egész kép -> villogó fekete csík). Egy közös anyag (az ismétlés az UV-ben van), így a sávok összevonhatók: kevesebb rajzolás VR-ban
  tileT.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const tileMat = new THREE.MeshLambertMaterial({ map: tileT });
  const tileBox = (w, h, d, x, y, z) => {
    const m = addBox(w, h, d, x, y, z, tileMat, false), uv = m.geometry.attributes.uv, thinX = w < d, ru = Math.max(w, d) / 1.2, rv = 1;
    for (let f = 0; f < 6; f++) { const big = thinX ? f < 2 : f >= 4; for (let i = f * 4; i < f * 4 + 4; i++) { if (big) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv); else uv.setXY(i, 0.07, 0.42); } }
    uv.needsUpdate = true; return m;
  };
  const gridM = new THREE.MeshLambertMaterial({ map: canvasTex(128, 128, gridTexDraw, [6, 6]) });
  const beamM = new THREE.MeshLambertMaterial({ color: 0x2a2e2b });
  const pipeM = new THREE.MeshLambertMaterial({ color: 0x4a3b2e });
  // padlók (3 külön anyag), mennyezet
  addBox(W, 0.2, HZ0 - SB.z0 + 0.1, cx, -0.1, (SB.z0 - 0.1 + HZ0) / 2, fM);
  addBox(22, 0.2, HD, 19.2, -0.1, HCZ, fN);
  addBox(26, 0.2, HD, 43.2, -0.1, HCZ, fA);
  addBox(W, 0.2, HD, cx, SB.H + 0.1, HCZ, cM);
  addBox(W, 0.15, 5.3, cx, SB_COR.H + 0.075, 5.85, cM);                         // a folyosó alacsony mennyezete
  // külső falak
  addBox(0.2, SB.H, SB.z1 - SB.z0 + 0.2, SB.x1 + 0.1, SB.H / 2, (SB.z0 + SB.z1) / 2, wA);       // kelet
  addBox(W + 0.4, SB.H, 0.2, cx, SB.H / 2, SB.z1 + 0.1, wM);                                     // dél
  addBox(0.2, SB.H, SD.z0 - 8, SB.x0 - 0.1, SB.H / 2, (8 + SD.z0) / 2, wM);                      // nyugat (a lobby fala után) – (v67) benne a TITKOS AJTÓ
  addBox(0.2, SB.H, SB.z1 - SD.z1, SB.x0 - 0.1, SB.H / 2, (SD.z1 + SB.z1) / 2, wM);
  addBox(0.2, SB.H - SD.h, SD.z1 - SD.z0, SB.x0 - 0.1, (SB.H + SD.h) / 2, SD.z, wM);
  addBox(0.4, 0.2, SD.z1 - SD.z0, 8.0, -0.1, SD.z, M.dark);      // küszöb
  {
    // a fallal megegyező tolólap (2-4 cm-rel beljebb van: csak a vékony rés árulja el)
    const g = new THREE.Group(); scene.add(g); const W_ = SD.z1 - SD.z0;
    g.add(addBox(0.09, SD.h, W_, 8.115, SD.h / 2, SD.z, wM, false));
    g.add(tileBox(0.02, 1.4, W_, 8.17, 0.7, SD.z));
    g.add(addBox(0.03, SD.h, W_, 8.055, SD.h / 2, SD.z, M.metal, false));
    for (const y of [0.35, 1.3, 2.25]) g.add(addBox(0.02, 0.12, W_, 8.03, y, SD.z, M.hazard, false));
    makeDoor(g, box3(8.03, 0, SD.z0, 8.17, SD.h, SD.z1), SD.h).secret = true;      // doors[2]
    const press = () => emit({ e: 'door', i: 2, o: doors[2].open ? 0 : 1 });
    // a 'gomb' egy véres, meglazult csempe a fal mellett
    const b = makeButton(V(8.225, 1.22, SD.z1 + 0.5), V(1, 0, 0), null, press, 0x3a0808); b.g.scale.setScalar(0.72); b.cap.material.emissiveIntensity = 0.5;
    b.g.children[0].material = new THREE.MeshLambertMaterial({ map: canvasTex(256, 128, tileTexDraw), color: 0xb08a80 });
    addDecal(bloodTex(211, 'hand'), 0.55, 0.55, V(8.222, 1.3, SD.z1 + 0.95), V(1, 0, 0), { opacity: 0.9, rotZ: 0.3 });
    addDecal(bloodTex(212, 'trail'), 3.4, 1.0, V(9.9, 0.004, SD.z - 0.1), V(0, 1, 0), { opacity: 0.85 });
    addDecal(bloodTex(213, 'splat'), 0.8, 0.8, V(8.8, 0.005, SD.z + 0.3), V(0, 1, 0), { opacity: 0.9 });
    makeButton(V(7.79, 1.25, SD.z1 + 0.55), V(-1, 0, 0), 'KIJÁRAT', press, 0x2fbf4a).cap.material.emissiveIntensity = 1;
  }
  // észak (folyosó) – (v67) benne a TÁRGY FOLYOSÓ ajtaja (x 32.35..34.05)
  addBox(IC_DX - 0.85 - 20.3, SB_COR.H + 0.2, 0.2, (20.3 + IC_DX - 0.85) / 2, (SB_COR.H + 0.2) / 2, 3.2, wM);
  addBox(SB.x1 - IC_DX - 0.85, SB_COR.H + 0.2, 0.2, (IC_DX + 0.85 + SB.x1) / 2, (SB_COR.H + 0.2) / 2, 3.2, wM);
  addBox(1.7, SB_COR.H + 0.2 - 2.8, 0.2, IC_DX, 2.8 + (SB_COR.H + 0.2 - 2.8) / 2, 3.2, wM);
  // folyosó / termek közti fal két ajtóval (NPC: x 9.5..12, ARÉNA: x 41..43.5), és a két terem közti fal
  const DZ = 8.425, DH = 2.8;
  addBox(1.3, SB.H, 0.25, 8.85, SB.H / 2, DZ, wM);
  addBox(29, SB.H, 0.25, 26.5, SB.H / 2, DZ, wM);
  addBox(12.7, SB.H, 0.25, 49.85, SB.H / 2, DZ, wA);
  for (const x of [10.75, 42.25]) {
    addBox(2.5, SB.H - DH, 0.25, x, DH + (SB.H - DH) / 2, DZ, wM);
    for (const s of [-1, 1]) addBox(0.14, DH, 0.34, x + s * 1.25, DH / 2, DZ, M.hazard);
    addBox(2.64, 0.14, 0.34, x, DH + 0.07, DZ, M.hazard, false);
  }
  addBox(0.25, SB.H, HD, 30.325, SB.H / 2, HCZ, wM);
  // sarok árnyékok (AO) mindenhol
  aoLine(8.2, 3.3, 56.2, 3.3, 0, 1, 0.9); aoLine(8.2, 8.3, 56.2, 8.3, 0, -1, 0.9); aoLine(56.2, 3.3, 56.2, 8.3, -1, 0, 0.9);
  aoLine(8.2, HZ0, 30.2, HZ0, 0, 1, 1.3); aoLine(8.2, SB.z1, 30.2, SB.z1, 0, -1, 1.3); aoLine(30.2, HZ0, 30.2, SB.z1, -1, 0, 1.3);
  aoLine(8.2, HZ0, 8.2, SD.z0, 1, 0, 1.3); aoLine(8.2, SD.z1, 8.2, SB.z1, 1, 0, 1.3);      // (v67) a titkos ajtónál nincs árnyék sáv
  aoRoom(30.45, HZ0, 56.2, SB.z1, 1.3);
  // tartógerendák, csövek
  for (let x = 11; x < SB.x1; x += 5.5) if (Math.abs(x - 30.3) > 1) addBox(0.3, 0.45, HD, x, SB.H - 0.22, HCZ, beamM, false);
  for (const [z, r] of [[9.0, 0.11], [9.35, 0.07], [42.8, 0.09]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, W, 10), pipeM); p.rotation.z = Math.PI / 2; p.position.set(cx, SB.H - 0.6, z); scene.add(p); }
  for (const z of [3.7, 3.95]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, SB.x1 - 15.9, 8), pipeM); p.rotation.z = Math.PI / 2; p.position.set((15.9 + SB.x1) / 2, SB_COR.H - 0.18, z); scene.add(p); }   // (v51) csak a tárgy folyosóban (a bejáratnál a táblák elé lógott)
  // fények (kevés valódi fény a Quest miatt; a többi lámpa csak világító felület + fénykúp + fényfolt)
  const sbLight = addLight(new THREE.PointLight(0xe8ffe8, 9, 20, 1.2)); sbLight.position.set(18.5, 5.2, 24);
  const pvpLight = addLight(new THREE.PointLight(0xff3a2a, 7, 15, 1.3)); pvpLight.position.set(44.5, 4.8, 26);
  const corLight = addLight(new THREE.PointLight(0xfff0d8, 4, 16, 1.3)); corLight.position.set(24, 3.0, 5.8);
  sbFlicker.push({ light: pvpLight, base: 7, seed: 3.1 }, { light: corLight, base: 4, seed: 8.4 });
  const lampOff = new THREE.MeshLambertMaterial({ color: 0x2a2c2a });
  let li = 0;
  for (let x = 12.5; x < SB.x1; x += 4) {        // folyosó lámpák
    li++; addBox(1.2, 0.07, 0.4, x, SB_COR.H - 0.04, 5.8, M.dark, false);
    const dead = li % 6 === 4, flick = li % 4 === 2, mat = dead ? lampOff : flick ? M.lamp.clone() : M.lamp;
    addBox(1.1, 0.02, 0.3, x, SB_COR.H - 0.08, 5.8, mat, false);
    if (flick) sbFlicker.push({ mat, col: mat.color.clone(), seed: li * 1.7 });
    if (!dead) { const pm = new THREE.MeshBasicMaterial({ color: 0xf0ffe8, alphaMap: gtex('pool'), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); const p = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), pm); p.rotation.x = -Math.PI / 2; p.position.set(x, 0.012, 5.8); scene.add(p); if (flick) sbFlicker[sbFlicker.length - 1].pool = pm; }
  }
  for (const x of [12.5, 19.2, 26]) for (const z of [14, 23, 32]) { const r = lampRig(x, z, SB.H, 1.6); if ((x * z | 0) % 5 === 1) sbFlicker.push({ rig: r, seed: x + z }); }
  for (const x of [36, 43.3, 50.5]) for (const z of [15, 26, 37]) { const r = lampRig(x, z, SB.H, 1.3, (x + z | 0) % 3 === 0 ? 0xff6a50 : 0xf4f0e0); if ((x + z | 0) % 4 === 1) sbFlicker.push({ rig: r, seed: x * 0.7 + z }); }

  // =================== FOLYOSÓK (v51): BEJÁRAT -> két KÜLÖN, egymás melletti folyosó, köztük fal ===================
  //  BEJÁRAT x 8.2..15.8 (láda, NPC terem ajtaja)
  //  SZÖRNY FOLYOSÓ (MC): x 13.5..30.4, z -2.2..3.1 – a bejárat északi falán lévő ajtón át (átváltozó fülkék hologrammal)
  //  TÁRGY FOLYOSÓ: x 15.9..56.2, z 3.3..8.3 – a bejárat keleti ajtaján át (tárgyak, aréna ajtaja). A kettő között a z 3.2 fal.
  for (const [wx, title, sub, col, back] of [[15.8, 'FŐ FOLYOSÓ', 'TÁRGYAK ÉS PVP ARÉNA', '#ffcf5a', '<- BEJÁRAT']]) {
    addBox(0.25, SB_COR.H, 1.3, wx, SB_COR.H / 2, 3.95, wM); addBox(0.25, SB_COR.H, 1.3, wx, SB_COR.H / 2, 7.65, wM);
    addBox(0.25, SB_COR.H - 2.8, 2.4, wx, 2.8 + (SB_COR.H - 2.8) / 2, 5.8, wM);
    for (const s of [-1, 1]) addBox(0.34, 2.8, 0.14, wx, 1.4, 5.8 + s * 1.2, M.hazard);
    addBox(0.34, 0.12, 2.54, wx, 2.86, 5.8, M.hazard, false);
    addSign(title, sub, 1.7, 0.44, V(wx - 0.18, 3.15, 5.8), V(-1, 0, 0), col, '#0c0f0c');     // (v51) az ajtókeret már nem takarja
    addSign(back, null, 1.1, 0.34, V(wx + 0.18, 3.15, 5.8), V(1, 0, 0), '#c8ffc0');
    tileBox(0.02, 1.2, 1.3, wx - 0.135, 0.6, 3.95); tileBox(0.02, 1.2, 1.3, wx - 0.135, 0.6, 7.65);
    tileBox(0.02, 1.2, 1.3, wx + 0.135, 0.6, 3.95); tileBox(0.02, 1.2, 1.3, wx + 0.135, 0.6, 7.65);
    aoLine(wx - 0.13, 3.3, wx - 0.13, 4.6, -1, 0, 0.8); aoLine(wx - 0.13, 7.0, wx - 0.13, 8.3, -1, 0, 0.8);
    aoLine(wx + 0.13, 3.3, wx + 0.13, 4.6, 1, 0, 0.8); aoLine(wx + 0.13, 7.0, wx + 0.13, 8.3, 1, 0, 0.8);
  }
  addSign('BEJÁRAT', 'SZÖRNYEK: ÉSZAK   TÁRGYAK: KELET   NPC: DÉL', 2.4, 0.5, V(13.9, 2.5, 8.28), V(0, 0, -1), '#c8ffc0');
  addDecal(bloodTex(91, 'hand'), 0.8, 0.8, V(15.66, 1.5, 4.0), V(-1, 0, 0), { opacity: 0.8 });
  addDecal(bloodTex(92, 'trail'), 2.6, 0.9, V(28.0, 0.004, 4.6), V(0, 1, 0), { rotZ: -0.1, opacity: 0.8 });
  addSign('SAND BOX', 'TESZT FOLYOSÓ', 1.8, 0.56, V(SB.x1 - 0.01, 2.75, 6.75), V(-1, 0, 0));   // (v51) a szekrény fölött
  // alsó csempesáv mindkét oldalon
  // (v51) a SZÖRNY FOLYOSÓ ajtaja (x 13.75..15.45) előtt NINCS csempe
  tileBox(1.75, 1.2, 0.02, 12.875, 0.6, 3.31);
  tileBox(IC_DX - 0.85 - 15.45, 1.2, 0.02, (15.45 + IC_DX - 0.85) / 2, 0.6, 3.31); tileBox(SB.x1 - IC_DX - 0.85, 1.2, 0.02, (IC_DX + 0.85 + SB.x1) / 2, 0.6, 3.31);
  // (v49) a csempesáv NEM megy át az ajtónyílásokon (eddig ez takarta el az NPC terem és az aréna bejáratát)
  tileBox(1.3, 1.2, 0.02, 8.85, 0.6, 8.29); tileBox(29, 1.2, 0.02, 26.5, 0.6, 8.29); tileBox(12.7, 1.2, 0.02, 49.85, 0.6, 8.29);
  addSign('NPC TEREM', 'ÁT AZ AJTÓN', 1.3, 0.36, V(10.75, 3.14, 8.27), V(0, 0, -1), '#ff5a5a', '#140000');
  addSign('PVP ARÉNA', 'ÁT AZ AJTÓN', 1.3, 0.36, V(42.25, 3.14, 8.27), V(0, 0, -1), '#ff3030', '#140000');

  // =================== (v51) SZÖRNY FOLYOSÓ (külön, a tárgy folyosó mellett) ===================
  {
    const L = MC.x1 - MC.x0, mx = (MC.x0 + MC.x1) / 2, mz = (MC.z0 + MC.z1) / 2, D = MC.z1 - MC.z0;
    const fMC = new THREE.MeshLambertMaterial({ map: TX.floorTexture(27), color: 0xaab2a6 }); fMC.map.repeat.set(9, 3);
    const wMC = new THREE.MeshLambertMaterial({ map: TX.wallTexture(53), color: 0xb9c2b4 }); wMC.map.repeat.set(6, 1.6);
    addBox(L + 0.2, 0.2, D + 0.3, mx, -0.1, mz, fMC);                                        // padló
    addBox(L + 0.2, 0.15, D + 0.3, mx, SB_COR.H + 0.075, mz, cM);                             // mennyezet
    addBox(L + 0.4, SB_COR.H + 0.2, 0.2, mx, (SB_COR.H + 0.2) / 2, MC.z0 - 0.1, wMC);          // északi fal
    addBox(0.2, SB_COR.H + 0.2, D + 0.4, MC.x1 + 0.1, (SB_COR.H + 0.2) / 2, mz, wMC);          // keleti fal
    tileBox(L, 1.2, 0.02, mx, 0.6, MC.z0 + 0.01);
    tileBox(MC.x1 - 15.45, 1.2, 0.02, (15.45 + MC.x1) / 2, 0.6, MC.z1 - 0.01);
    tileBox(0.02, 1.2, D, MC.x1 - 0.01, 0.6, mz);
    aoLine(MC.x0, MC.z0, MC.x1, MC.z0, 0, 1, 0.9); aoLine(MC.x0, MC.z1, MC.x1, MC.z1, 0, -1, 0.9); aoLine(MC.x1, MC.z0, MC.x1, MC.z1, -1, 0, 0.9); aoLine(MC.x0 + 0.1, MC.z0, MC.x0 + 0.1, MC.z1, 1, 0, 0.9);
    for (const z of [-1.95, -1.75]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, L, 8), pipeM); p.rotation.z = Math.PI / 2; p.position.set(mx, SB_COR.H - 0.16, z); scene.add(p); }
    const mcLight = addLight(new THREE.PointLight(0xd8ffe0, 4.5, 15, 1.3)); mcLight.position.set(22, 3.0, 1.2);
    sbFlicker.push({ light: mcLight, base: 4.5, seed: 5.3 });
    for (let x = 15.2; x < MC.x1 - 0.5; x += 3.6) {
      addBox(1.2, 0.07, 0.4, x, SB_COR.H - 0.04, 1.6, M.dark, false); addBox(1.1, 0.02, 0.3, x, SB_COR.H - 0.08, 1.6, M.lamp, false);
      const pm = new THREE.MeshBasicMaterial({ color: 0xe0ffe8, alphaMap: gtex('pool'), transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.0), pm); p.rotation.x = -Math.PI / 2; p.position.set(x, 0.012, 1.4); scene.add(p);
    }
    // ajtó a bejáratból (x 13.75..15.45): sárga-fekete keret mindkét oldalon, táblák a keret FÖLÖTT
    for (const s of [-1, 1]) addBox(0.14, 2.8, 0.42, 14.6 + s * 0.92, 1.4, 3.2, M.hazard);
    addBox(1.98, 0.12, 0.42, 14.6, 2.86, 3.2, M.hazard, false);
    addSign('SZÖRNY FOLYOSÓ', 'ÁTVÁLTOZÁS', 1.6, 0.4, V(14.6, 3.17, 3.32), V(0, 0, 1), '#9dff6a', '#0c0f0c');
    addSign('<- BEJÁRAT', null, 1.1, 0.32, V(14.6, 3.17, 3.08), V(0, 0, -1), '#c8ffc0');
    addSign('ÁTVÁLTOZÓ', 'NÉZD MEG A HOLOGRAMOT, NYOMD MEG A GOMBOT', 2.8, 0.62, V(MC.x1 - 0.01, 2.2, 0.45), V(-1, 0, 0), '#9dff6a');
    addDecal(bloodTex(93, 'trail'), 2.4, 0.9, V(25.5, 0.004, 1.9), V(0, 1, 0), { rotZ: 0.2, opacity: 0.75 });
    addDecal(TX.moldDecal(58), 1.8, 0.9, V(29.0, 0.45, MC.z0 + 0.01), V(0, 0, 1));
  }
  // ---- ÁTVÁLTOZÓ fülkék (a szörny folyosó északi fala mentén): üvegcső, alul projektor, benne a modell HOLOGRAMJA ----
  const forms = [['MAJOM', 0xd8a060, 0], ['SZÖRNY 1', 0xc02424, 1], ['SZÖRNY 2', 0x4a9a2a, 2], ['SZÖRNY 3', 0x8a3ab0, 3]];
  const podM = new THREE.MeshPhongMaterial({ color: 0x2a2d31, shininess: 60, specular: 0x444444 });
  forms.forEach(([name, col, k], i) => {
    const x = 17.6 + i * 3.6, z = -1.05;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.16, 28), podM); base.position.set(x, 0.08, z); scene.add(base);
    lobbyColliders.push(new THREE.Box3(V(x - 0.6, 0, z - 0.6), V(x + 0.6, 2.9, z + 0.6)));   // (v49) az üvegcső is szilárd
    const ringM = new THREE.MeshBasicMaterial({ color: col });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.018, 6, 40), ringM); ring.rotation.x = Math.PI / 2; ring.position.set(x, 0.165, z); scene.add(ring);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 2.6, 28, 1, true), M.glass); tube.position.set(x, 1.46, z); scene.add(tube);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.55, 0.14, 28), podM); top.position.set(x, 2.83, z); scene.add(top);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.014, 6, 40), ringM); ring2.rotation.x = Math.PI / 2; ring2.position.set(x, 2.755, z); scene.add(ring2);
    const beamMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 2.55, 24, 1, true), beamMat); beam.position.set(x, 1.45, z); scene.add(beam);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), new THREE.MeshBasicMaterial({ color: col, alphaMap: gtex('pool'), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); pool.rotation.x = -Math.PI / 2; pool.position.set(x, 0.013, z + 0.6); scene.add(pool);
    // pult elöl a gombbal (a folyosó felől), rajta jól olvasható tábla
    addBox(0.6, 0.86, 0.3, x, 0.43, 0.1, M.metal);
    makeButton(V(x, 0.865, 0.1), V(0, 1, 0), null, () => { if (me.form !== k) { setForm(k); me.flash = 0.5; beep(k ? 120 : 420, 0.35, 0.08, k ? 'sawtooth' : 'sine'); } }, col);
    addSign(name, k ? 'ÁTVÁLTOZÁS' : 'VISSZA', 0.56, 0.2, V(x, 0.6, 0.25), V(0, 0, 1), k ? '#ff6a6a' : '#ffd890');
    // név tábla a cső teteje ELŐTT (eddig a falon volt a cső mögött -> a cső teteje eltakarta)
    addSign(name, null, 1.0, 0.3, V(x, 3.13, z + 0.62), V(0, 0, 1), '#' + new THREE.Color(col).getHexString());
    for (const s of [-1, 1]) addBox(0.012, 0.13, 0.012, x + s * 0.42, SB_COR.H - 0.065, z + 0.63, M.dark, false);
    holoPods.push({ x, z, k, col: new THREE.Color(col).lerp(new THREE.Color(0x60e0ff), 0.45), av: null, mat: null, yaw: i * 1.3, beamMat, ringM });
  });
  addDecal(TX.scratchDecal(81), 1.2, 1.2, V(14.0, 2.0, 8.29), V(0, 0, -1), { opacity: 0.8 });
  // =================== (v67) TÁRGY FOLYOSÓ (külön, a szörny folyosó mellett; ajtó a fő folyosóról) ===================
  {
    const L = IC.x1 - IC.x0, mx = (IC.x0 + IC.x1) / 2, mz = (IC.z0 + IC.z1) / 2, D = IC.z1 - IC.z0;
    const fIC = new THREE.MeshLambertMaterial({ map: TX.floorTexture(29), color: 0xb2aa9c }); fIC.map.repeat.set(9, 3);
    const wIC = new THREE.MeshLambertMaterial({ map: TX.wallTexture(59), color: 0xc2b9a6 }); wIC.map.repeat.set(6, 1.6);
    addBox(L + 0.2, 0.2, D + 0.3, mx, -0.1, mz, fIC);
    addBox(L + 0.2, 0.15, D + 0.3, mx, SB_COR.H + 0.075, mz, cM);
    addBox(L + 0.4, SB_COR.H + 0.2, 0.2, mx, (SB_COR.H + 0.2) / 2, IC.z0 - 0.1, wIC);
    addBox(0.2, SB_COR.H + 0.2, D + 0.4, IC.x1 + 0.1, (SB_COR.H + 0.2) / 2, mz, wIC);
    addBox(0.2, SB_COR.H + 0.2, D + 0.4, IC.x0 - 0.1, (SB_COR.H + 0.2) / 2, mz, wIC);
    tileBox(L, 1.2, 0.02, mx, 0.6, IC.z0 + 0.01);
    tileBox(IC_DX - 0.85 - IC.x0, 1.2, 0.02, (IC.x0 + IC_DX - 0.85) / 2, 0.6, IC.z1 - 0.01); tileBox(IC.x1 - IC_DX - 0.85, 1.2, 0.02, (IC_DX + 0.85 + IC.x1) / 2, 0.6, IC.z1 - 0.01);
    tileBox(0.02, 1.2, D - 0.04, IC.x1 - 0.01, 0.6, mz); tileBox(0.02, 1.2, D - 0.04, IC.x0 + 0.01, 0.6, mz);
    aoRoom(IC.x0, IC.z0, IC.x1, IC.z1, 0.9);
    for (const z of [-1.95, -1.75]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, L, 8), pipeM); p.rotation.z = Math.PI / 2; p.position.set(mx, SB_COR.H - 0.16, z); scene.add(p); }
    const icLight = addLight(new THREE.PointLight(0xfff0d4, 4.5, 15, 1.3)); icLight.position.set(41.5, 3.0, 0.45);
    sbFlicker.push({ light: icLight, base: 4.5, seed: 6.7 });
    for (let x = 32.8; x < IC.x1 - 0.5; x += 3.9) {
      addBox(1.2, 0.07, 0.4, x, SB_COR.H - 0.04, 0.45, M.dark, false); addBox(1.1, 0.02, 0.3, x, SB_COR.H - 0.08, 0.45, M.lamp, false);
      const pm = new THREE.MeshBasicMaterial({ color: 0xfff0d8, alphaMap: gtex('pool'), transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.0), pm); p.rotation.x = -Math.PI / 2; p.position.set(x, 0.012, 0.45); scene.add(p);
    }
    for (const s of [-1, 1]) addBox(0.14, 2.8, 0.42, IC_DX + s * 0.92, 1.4, 3.2, M.hazard);
    addBox(1.98, 0.12, 0.42, IC_DX, 2.86, 3.2, M.hazard, false);
    addSign('TÁRGY FOLYOSÓ', 'FEGYVEREK, FEJLÁMPA', 1.6, 0.4, V(IC_DX, 3.17, 3.32), V(0, 0, 1), '#ffcf5a', '#0c0f0c');
    addSign('FŐ FOLYOSÓ', null, 1.1, 0.32, V(IC_DX, 3.17, 3.08), V(0, 0, -1), '#c8ffc0');
    addSign('TÁRGYAK', 'FOGD MEG: A KEZEDBE KERÜL EGY', 2.4, 0.56, V(34.2, 2.3, IC.z0 + 0.01), V(0, 0, 1), '#ffcf5a');
    addSign('TÁRGYAK ->', 'AJTÓ JOBBRA', 2.0, 0.5, V(26.5, 2.45, 3.31), V(0, 0, 1), '#ffcf5a');
    addSign('<- TÁRGYAK', 'AJTÓ BALRA, A TÚLOLDALON', 2.0, 0.5, V(26.5, 2.45, 8.29), V(0, 0, -1), '#ffcf5a');
    addSign('PVP ARÉNA ->', null, 1.6, 0.36, V(36.4, 2.45, 3.31), V(0, 0, 1), '#ff3030', '#140000');
    addDecal(bloodTex(97, 'trail'), 2.4, 0.9, V(39.6, 0.004, 0.6), V(0, 1, 0), { rotZ: 0.25, opacity: 0.7 });
    addDecal(TX.moldDecal(61), 1.8, 0.9, V(43.5, 0.45, IC.z0 + 0.021), V(0, 0, 1));
  }
  // ---- TÁRGYAK: oszlopok piros párnával, párban egymással szemben ----
  const stoneM = new THREE.MeshLambertMaterial({ color: 0x5c5f5a, map: TX.wallTexture(77) });
  const goldM = new THREE.MeshPhongMaterial({ color: 0xb08a2a, shininess: 80, specular: 0x665522 });
  const cushM = new THREE.MeshPhongMaterial({ color: 0x9a0d14, shininess: 18, specular: 0x331111 });
  for (const pl of PILLARS) {
    const { x, z } = pl.p;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.12, 20), stoneM); base.position.set(x, 0.06, z); scene.add(base);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.38, 20), stoneM); col.position.set(x, 0.31, z); scene.add(col);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.06, 20), goldM); cap.position.set(x, 0.53, z); scene.add(cap);
    const cg = new THREE.SphereGeometry(0.5, 20, 10); cg.scale(0.48, 0.13, 0.48);
    const cu = new THREE.Mesh(cg, cushM); cu.position.set(x, 0.58, z); scene.add(cu);
    for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const t = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), goldM); t.position.set(x + dx * 0.19, 0.56, z + dz * 0.19); scene.add(t); }
    lobbyColliders.push(new THREE.Box3(V(x - 0.24, 0, z - 0.24), V(x + 0.24, 0.6, z + 0.24)));
    if (pl.k === 'headlamp') {
      addSign(ITEM_NAME[pl.k], ITEM_SUB[pl.k], 0.5, 0.17, V(x - 0.235, 0.3, z), V(-1, 0, 0), '#ffd27a', '#1a0a06');
      addSign(ITEM_NAME[pl.k], 'FOGD MEG, EMELD A FEJEDHEZ, ENGEDD EL', 2.2, 0.5, V(IC.x1 - 0.01, 1.85, z), V(-1, 0, 0), '#ffd27a', '#1a0a06');
    } else {
      const s = z < 0 ? 1 : -1;      // amerre a folyosó közepe van
      addSign(ITEM_NAME[pl.k], ITEM_SUB[pl.k], 0.5, 0.17, V(x, 0.3, z + s * 0.235), V(0, 0, s), '#ffd27a', '#1a0a06');
      addSign(ITEM_NAME[pl.k], ITEM_SUB[pl.k], 1.3, 0.38, V(x, 1.65, s > 0 ? IC.z0 + 0.01 : IC.z1 - 0.01), V(0, 0, s), '#ffd27a', '#1a0a06');
    }
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.7, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff2d0, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    cone.position.set(x, 1.95, z); scene.add(cone); vrHeavy.push(cone);
    blobShadow(x, z, 1.0, 1.0);
  }
  // ---- folyosó vége: öltözőszekrények, hordágy hullazsákkal, leszakadt panel ----
  const lockM = new THREE.MeshLambertMaterial({ map: canvasTex(512, 256, lockerTexDraw) });
  addBox(6.4, 2.1, 0.5, 49.6, 1.05, 3.55, lockM);
  addBox(0.5, 2.1, 1.6, 55.9, 1.05, 5.2, lockM);
  addBox(2.0, 0.06, 0.7, 51.0, 0.82, 7.1, steelM); for (const dx of [-0.9, 0.9]) for (const dz of [-0.3, 0.3]) addBox(0.04, 0.8, 0.04, 51.0 + dx, 0.4, 7.1 + dz, M.dark);
  bodyBag(51.0, 1.05, 7.1, false);
  blobShadow(51, 7.1, 2.4, 1.0);
  addDecal(bloodTex(61, 'trail'), 3.0, 1.1, V(48.6, 0.004, 7.0), V(0, 1, 0), { rotZ: 0.15, opacity: 0.85 });
  { const p = addBox(1.2, 0.04, 0.6, 52.5, SB_COR.H - 0.5, 6.4, M.ceil, false); p.rotation.z = 0.6; p.rotation.x = 0.2; }
  sbBarrel(54.8, 7.3, 0); sbBarrel(54.2, 7.6, 1); sbCrate(39.4, 0.45, 3.9, 0.9, M.crateB); sbCrate(22.4, 0.4, 3.85, 0.8, M.crateA); sbCrate(30.6, 0.45, 7.7, 0.9, M.crateC); sbBarrel(23.3, 3.75, 0);
  addDecal(TX.waterStainDecal(35), 1.4, 1.8, V(36.0, 2.2, 3.31), V(0, 0, 1), { shiny: true });
  addDecal(TX.moldDecal(52), 2.2, 1.0, V(52.0, 0.5, 8.29), V(0, 0, -1));

  // =================== NPC TEREM ===================
  addRedSquare(SB_NPC, 'NPC TEREM', V(19.2, 4.4, HZ0 + 0.01), V(0, 0, 1));
  // csempesáv a falakon (hullaház hangulat)
  tileBox(0.02, 1.4, SD.z0 - HZ0 - 0.1, 8.21, 0.7, (HZ0 + 0.1 + SD.z0) / 2); tileBox(0.02, 1.4, 39.2 - SD.z1, 8.21, 0.7, (39.2 + SD.z1) / 2);
  tileBox(17.9, 1.4, 0.02, 21.25, 0.7, HZ0 + 0.01);
  tileBox(0.02, 1.4, HD - 4.2, 30.19, 0.7, (HZ0 + 39.3) / 2);
  makeButton(V(13.6, 1.3, HZ0 + 0.02), V(0, 0, 1), 'NPC ÚJRA', () => emit({ e: 'npcReset' }), 0x2a8cff);
  addSign('NPC', 'ÚJRA LEHÍV', 0.7, 0.22, V(13.6, 1.75, HZ0 + 0.02), V(0, 0, 1), '#7fc4ff');
  // boncasztalok a nyugati fal mellett, műtőlámpa, infúzió állvány, letakart test
  const sheetM = new THREE.MeshLambertMaterial({ color: 0xd8d4c8 });
  [14.5, 20.5, 26.5].forEach((z, i) => {
    const x = 10.8;
    addBox(0.95, 0.08, 2.05, x, 0.9, z, steelM); addBox(0.1, 0.86, 0.1, x, 0.43, z, M.dark); addBox(0.7, 0.05, 1.2, x, 0.12, z, M.dark);
    addBox(0.97, 0.03, 0.06, x, 0.95, z - 1.0, steelM, false); addBox(0.97, 0.03, 0.06, x, 0.95, z + 1.0, steelM, false);   // perem
    addBox(0.06, 0.03, 2.05, x - 0.47, 0.95, z, steelM, false); addBox(0.06, 0.03, 2.05, x + 0.47, 0.95, z, steelM, false);
    blobShadow(x, z, 1.4, 2.4);
    addDecal(bloodTex(5 + i, 'splat'), 1.0, 0.9, V(x, 0.945, z + 0.3), V(0, 1, 0), { opacity: 0.9 });
    addCyl(0.012, 2.6, x, SB.H - 1.3, z, M.cable, 'y', 5);
    const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.12, 18), steelM); sl.position.set(x, SB.H - 2.65, z); scene.add(sl);
    const sg = new THREE.Mesh(new THREE.CircleGeometry(0.26, 18), new THREE.MeshBasicMaterial({ color: 0xfafff0 })); sg.rotation.x = Math.PI / 2; sg.position.set(x, SB.H - 2.715, z); scene.add(sg);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.6), new THREE.MeshBasicMaterial({ color: 0xfafff0, alphaMap: gtex('pool'), transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false })); pool.rotation.x = -Math.PI / 2; pool.position.set(x, 0.95, z); scene.add(pool);
    addCyl(0.012, 1.9, x + 0.75, 0.95, z - 0.7, M.metal, 'y', 6); lobbyColliders.push(new THREE.Box3(V(x + 0.72, 0, z - 0.73), V(x + 0.78, 1.9, z - 0.67)));
    addCyl(0.16, 0.03, x + 0.75, 0.02, z - 0.7, M.dark, 'y', 10);
    const bagIV = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.04), new THREE.MeshPhongMaterial({ color: 0x8a0a10, transparent: true, opacity: 0.75, shininess: 90 })); bagIV.position.set(x + 0.75, 1.75, z - 0.7); scene.add(bagIV);
    // műszertálca állvánnyal (ütközik) + műszerek
    addBox(0.46, 0.03, 0.34, x + 0.75, 1.0, z + 0.6, steelM); addBox(0.03, 0.98, 0.03, x + 0.75, 0.5, z + 0.6, M.dark); addBox(0.3, 0.03, 0.3, x + 0.75, 0.02, z + 0.6, M.dark);
    for (let k = 0; k < 4; k++) addBox(0.012, 0.006, 0.16 + k * 0.02, x + 0.62 + k * 0.08, 1.02, z + 0.6, steelM, false);
    addBox(0.1, 0.03, 0.06, x + 0.68, 1.03, z + 0.72, M.dark, false); addDecal(bloodTex(40 + i, 'splat'), 0.3, 0.3, V(x + 0.8, 1.017, z + 0.55), V(0, 1, 0), { opacity: 0.9 });
    if (i !== 1) {   // letakart test a lepedő alatt (szeletelhető)
      const g = new THREE.Group(); g.position.set(x, 0.99, z); scene.add(g);
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.1, 6, 12), sheetM); body.rotation.x = Math.PI / 2; body.scale.set(1.15, 1, 0.55); g.add(body);
      const hd = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), sheetM); hd.position.set(0, 0.02, -0.85); hd.scale.set(1, 0.8, 1); g.add(hd);
      addSliceable(g, null, 'flesh');
    }
  });
  // cellák a déli falnál (rácsos ajtók, kettő nyitva)
  const cellMatM = new THREE.MeshLambertMaterial({ color: 0x6a6450 });
  const CZ = 39.3, cellW = 4.4, barM = new THREE.MeshPhongMaterial({ color: 0x3c3f42, shininess: 60, specular: 0x555555 });
  for (const x of [12.6, 17.0, 21.4, 25.8]) addBox(0.2, 3.0, 4.0, x, 1.5, 41.3, wM);
  addBox(22, 0.15, 4.0, 19.2, 3.075, 41.3, M.dark);
  addBox(22, 0.12, 0.12, 19.2, 3.0, CZ, barM, false);
  const barPos = [];
  for (let c = 0; c < 5; c++) {
    const x0 = 8.2 + c * cellW, x1 = x0 + cellW, open = c === 1 || c === 3, gap0 = x0 + 1.6, gap1 = gap0 + 1.0;
    for (let x = x0 + 0.12; x < x1 - 0.05; x += 0.17) if (!(open && x > gap0 && x < gap1)) barPos.push(x);
    if (open) { lobbyColliders.push(new THREE.Box3(V(x0, 0, CZ - 0.03), V(gap0, 3, CZ + 0.03)), new THREE.Box3(V(gap1, 0, CZ - 0.03), V(x1, 3, CZ + 0.03))); const dl = addBox(1.0, 2.9, 0.04, gap0 - 0.45, 1.45, CZ - 0.5, barM, false); dl.rotation.y = 1.2; }
    else lobbyColliders.push(new THREE.Box3(V(x0, 0, CZ - 0.03), V(x1, 3, CZ + 0.03)));
    for (const y of [0.12, 1.5, 2.85]) addBox(cellW, 0.05, 0.05, (x0 + x1) / 2, y, CZ, barM, false);
    addBox(0.8, 0.35, 1.9, x0 + 0.6, 0.175, 42.2, M.rusty); addBox(0.75, 0.1, 1.85, x0 + 0.6, 0.4, 42.2, cellMatM);
    addDecal(bloodTex(30 + c, c % 2 ? 'splat' : 'trail'), 1.4, 1.0, V(x0 + 2.2, 0.004, 41.2), V(0, 1, 0), { opacity: 0.8, rotZ: c });
    addDecal(tallyTex(), 1.0, 0.5, V(x0 + 2.4, 1.3, SB.z1 - 0.01), V(0, 0, -1));
    addCyl(0.17, 0.4, x0 + 3.6, 0.2, 42.8, steelM, 'y', 14); addBox(0.34, 0.3, 0.12, x0 + 3.6, 0.55, 43.15, steelM); lobbyColliders.push(new THREE.Box3(V(x0 + 3.43, 0, 42.63), V(x0 + 3.77, 0.7, 43.3)));
    for (let k = 0; k < 8; k++) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.01, 4, 8), barM); l.position.set(x0 + 3.0, 1.9 - k * 0.07, SB.z1 - 0.06); l.rotation.y = k % 2 ? Math.PI / 2 : 0; scene.add(l); }
  }
  { const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.016, 0.016, 2.9, 6), barM, barPos.length), mm = new THREE.Matrix4(); barPos.forEach((x, i) => im.setMatrixAt(i, mm.makeTranslation(x, 1.45, CZ))); scene.add(im); }
  addSign('CELLÁK', 'ELKÜLÖNÍTÉS', 1.6, 0.5, V(19.2, 3.6, CZ - 0.01), V(0, 0, -1), '#ff6a3a', '#140500');
  // hullaházi hűtőfiókok a keleti falon (egy kihúzva, rajta hullazsák)
  addBox(0.08, 2.5, 8.4, 30.15, 1.3, 16, M.dark, false);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) {
    const y = 0.55 + r * 0.72, z = 12.5 + c * 1.4; if (r === 0 && c === 4) continue;
    addBox(0.04, 0.62, 1.25, 30.1, y, z, steelM, false); addBox(0.05, 0.05, 0.45, 30.06, y + 0.12, z, M.metal, false);
    if ((r * 6 + c) % 4 === 1) addDecal(bloodTex(80 + r * 6 + c, 'hand'), 0.4, 0.4, V(30.07, y, z), V(-1, 0, 0), { opacity: 0.6 });
  }
  addBox(2.0, 0.08, 1.2, 29.1, 0.55, 18.1, steelM); addBox(0.04, 0.62, 1.25, 28.1, 0.55, 18.1, steelM);
  bodyBag(29.1, 0.78, 18.1, false);
  addSign('HŰTŐ', 'NE NYISD KI', 0.8, 0.25, V(30.1, 2.75, 16), V(-1, 0, 0), '#9fd8ff', '#020a10');
  // mintatartályok (egy betörve), bennük sötét alak
  const tankLiquid = new THREE.MeshBasicMaterial({ color: 0x2bd96b, transparent: true, opacity: 0.55 });
  const shapeM = new THREE.MeshBasicMaterial({ color: 0x061008, transparent: true, opacity: 0.85 });
  [[28.4, 25], [28.4, 28.2], [28.4, 31.4]].forEach(([x, z], i) => {
    addCyl(0.6, 0.3, x, 0.15, z, podM, 'y', 20); lobbyColliders.push(new THREE.Box3(V(x - 0.6, 0, z - 0.6), V(x + 0.6, 2.7, z + 0.6)));
    addCyl(0.6, 0.25, x, 2.6, z, podM, 'y', 20);
    blobShadow(x, z, 1.6, 1.6);
    if (i === 1) {
      const shard = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.5, 20, 1, true), M.glass); shard.position.set(x, 0.55, z); scene.add(shard);
      addDecal(TX.puddleDecal(40), 2.2, 1.8, V(x - 1.1, 0.004, z), V(0, 1, 0), { color: 0x2bd96b, opacity: 0.55 });
      return;
    }
    const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.53, 0.53, 2.1, 20), tankLiquid); liq.position.set(x, 1.38, z); liq.renderOrder = -6; scene.add(liq);
    const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 2.2, 20, 1, true), tankGlass()); gl.position.set(x, 1.4, z); gl.renderOrder = -5; scene.add(gl);
    const sh = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.8, 4, 8), shapeM); sh.position.set(x, 1.3, z); sh.renderOrder = -7; scene.add(sh);
    const shh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), shapeM); shh.position.set(x, 1.95, z); shh.renderOrder = -7; scene.add(shh);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshBasicMaterial({ color: 0x2bd96b, alphaMap: gtex('pool'), transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false })); pool.rotation.x = -Math.PI / 2; pool.position.set(x, 0.013, z); scene.add(pool);
  });
  // láncon lógó hullazsákok (szeletelhetők, levágva leesnek)
  const chainM = new THREE.MeshLambertMaterial({ color: 0x55585a });
  for (const [x, z] of [[14.5, 31], [17.6, 33.6], [21.2, 30.6], [24.2, 34.2]]) {
    for (let k = 0; k < 40; k++) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.01, 4, 8), chainM); l.position.set(x, SB.H - 0.1 - k * 0.075, z); l.rotation.y = k % 2 ? Math.PI / 2 : 0; scene.add(l); }
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.014, 6, 12, Math.PI * 1.4), chainM); hook.position.set(x, SB.H - 3.1, z); scene.add(hook);
    bodyBag(x, SB.H - 3.95, z, true);
    addDecal(bloodTex(Math.floor(x * 3), 'splat'), 0.9, 0.9, V(x, 0.004, z), V(0, 1, 0), { opacity: 0.85 });
  }
  // polc befőttesüvegekkel (szeletelhetők)
  const jarM = new THREE.MeshPhongMaterial({ color: 0xb8c860, emissive: 0x2a3008, transparent: true, opacity: 0.8, shininess: 100, specular: 0xffffff });
  for (const y of [1.1, 1.7, 2.3]) addBox(5.4, 0.05, 0.36, 22.9, y, HZ0 + 0.2, M.wood);
  for (let i = 0; i < 9; i++) {
    const x = 20.6 + (i % 3) * 1.8 + (i * 0.37 % 0.6), y = [1.1, 1.7, 2.3][Math.floor(i / 3)] + 0.15;
    const j = new THREE.Group(); j.position.set(x, y, HZ0 + 0.2); scene.add(j);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.26, 12), jarM); j.add(b);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.03, 12), M.metal); lid.position.y = 0.14; j.add(lid);
    const org = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshLambertMaterial({ color: 0x6a2a2a })); org.position.y = -0.03; j.add(org);
    addSliceable(j, null, 'glass');
  }
  buildNPCExtras(podM, wM, gridM);
  // ládák, hordók, lefolyók, vér
  sbCrate(9.0, 0.45, 34.55, 0.9, M.crateA); sbCrate(9.0, 1.35, 34.55, 0.9, M.crateC); sbCrate(9.95, 0.45, 34.3, 0.9, M.crateB);
  sbBarrel(9.5, 33.0, 0); sbBarrel(10.2, 33.5, 2);
  for (const [x, z] of [[19.2, 21], [16.5, 28], [23.5, 15]]) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16), new THREE.MeshLambertMaterial({ map: TX.ventTexture(), color: 0x666666 })); d.rotation.x = -Math.PI / 2; d.position.set(x, 0.008, z); scene.add(d); addDecal(bloodTex(Math.floor(x + z), 'splat'), 1.2, 1.2, V(x + 0.2, 0.005, z + 0.1), V(0, 1, 0), { opacity: 0.75 }); }
  addDecal(bloodTex(17, 'hand'), 1.0, 1.0, V(8.21, 1.4, 31.5), V(1, 0, 0), { opacity: 0.85 });
  addDecal(bloodTex(18, 'trail'), 4.0, 1.4, V(15.0, 0.004, 36.4), V(0, 1, 0), { rotZ: 0.3, opacity: 0.85 });
  addDecal(TX.waterStainDecal(36), 1.4, 2.6, V(8.21, 3.6, 22.4), V(1, 0, 0), { shiny: true });
  addDecal(TX.moldDecal(53), 2.4, 1.3, V(26.0, 4.6, HZ0 + 0.01), V(0, 0, 1));

  // =================== PVP ARÉNA ===================
  addRedSquare(SB_PVP, 'PVP ARÉNA', V(48.8, 4.4, HZ0 + 0.01), V(0, 0, 1));
  { const c = canvasTex(256, 256, (g) => { g.strokeStyle = 'rgba(200,20,20,0.9)'; g.lineWidth = 9; g.beginPath(); g.arc(128, 128, 118, 0, 7); g.stroke(); g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 100, 0, 7); g.stroke(); g.fillStyle = 'rgba(200,20,20,0.5)'; g.font = 'bold 40px monospace'; g.textAlign = 'center'; g.fillText('PVP', 128, 142); });
    addDecal(c, 7, 7, V(43.3, 0.003, 22.0), V(0, 1, 0), { opacity: 0.85 }); }
  const contR = new THREE.MeshLambertMaterial({ map: contTex('#7a2018', 'LAB-CARGO 07') }), contB = new THREE.MeshLambertMaterial({ map: contTex('#24506a', 'BIO-TRANSZPORT') }), contG = new THREE.MeshLambertMaterial({ map: contTex('#3e5a2a', 'MINTA RAKTÁR') });
  const concM = new THREE.MeshLambertMaterial({ color: 0x8e8c86, map: TX.wallTexture(91) });
  // erkély a keleti és déli falon, lépcsővel
  const BT = 2.5;
  addBox(2.8, 0.2, 28.3, 54.8, BT - 0.1, 26.15, gridM); addBox(22.6, 0.2, 2.8, 44.9, BT - 0.1, 41.9, gridM);
  for (let z = 13; z < 40.5; z += 4) addBox(0.18, BT - 0.2, 0.18, 53.5, (BT - 0.2) / 2, z, M.metal);
  for (let x = 35; x < 53; x += 4) addBox(0.18, BT - 0.2, 0.18, x, (BT - 0.2) / 2, 40.6, M.metal);
  // korlát (látható + ütköző), drótháló
  const railM = new THREE.MeshPhongMaterial({ color: 0xb8a020, shininess: 40 });
  addBox(0.06, 0.06, 28.3, 53.43, BT + 1.0, 26.15, railM, false); addBox(19.8, 0.06, 0.06, 43.5, BT + 1.0, 40.53, railM, false);
  lobbyColliders.push(new THREE.Box3(V(53.38, BT, 12), V(53.48, BT + 1.05, 40.5)), new THREE.Box3(V(33.6, BT, 40.48), V(53.4, BT + 1.05, 40.58)));
  for (let z = 12.5; z < 40.5; z += 1.5) addBox(0.04, 1.0, 0.04, 53.43, BT + 0.5, z, railM, false);
  for (let x = 34; x < 53.4; x += 1.5) addBox(0.04, 1.0, 0.04, x, BT + 0.5, 40.53, railM, false);
  const meshTex = canvasTex(64, 64, (g) => { g.strokeStyle = 'rgba(160,165,160,0.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64); g.stroke(); }, [28, 1]);
  const fenceM = new THREE.MeshLambertMaterial({ map: meshTex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide });
  { const f = new THREE.Mesh(new THREE.PlaneGeometry(28.3, 0.95), fenceM); f.rotation.y = Math.PI / 2; f.position.set(53.43, BT + 0.5, 26.15); scene.add(f); }
  { const m2 = fenceM.clone(); m2.map = meshTex.clone(); m2.map.repeat.set(20, 1); m2.map.needsUpdate = true; const f = new THREE.Mesh(new THREE.PlaneGeometry(19.8, 0.95), m2); f.position.set(43.5, BT + 0.5, 40.53); scene.add(f); }
  for (let k = 0; k < 8; k++) { const h = (k + 1) * BT / 8; addBox(2.8, h, 0.425, 54.8, h / 2, 8.6 + (k + 0.5) * 0.425, M.dark); }
  for (let k = 0; k < 8; k++) { const h = (k + 1) * BT / 8; addBox(0.375, h, 2.8, 30.6 + (k + 0.5) * 0.375, h / 2, 41.9, M.dark); }
  addBox(2.8, 0.05, 3.4, 54.8, 0.02, 10.3, M.hazard, false);
  // középső torony (platform 2.2 m, alacsony fallal, lépcső ládákból)
  const TX0 = 43.3, TZ0 = 26, TT = 2.2;
  addBox(4, 0.25, 4, TX0, TT - 0.125, TZ0, gridM);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addBox(0.3, TT - 0.25, 0.3, TX0 + sx * 1.8, (TT - 0.25) / 2, TZ0 + sz * 1.8, M.metal);
  addBox(4, 0.8, 0.12, TX0, TT + 0.4, TZ0 - 1.94, concM); addBox(4, 0.8, 0.12, TX0, TT + 0.4, TZ0 + 1.94, concM);
  addBox(0.12, 0.8, 1.4, TX0 + 1.94, TT + 0.4, TZ0 - 1.3, concM); addBox(0.12, 0.8, 1.4, TX0 + 1.94, TT + 0.4, TZ0 + 1.3, concM);
  addBox(1.0, 0.72, 1.4, TX0 - 2.95, 0.36, TZ0, M.crateA); addBox(1.0, 1.46, 1.4, TX0 - 2.15, 0.73, TZ0, M.crateC);
  addBox(4.2, 0.05, 4.2, TX0, 0.01, TZ0, M.hazard, false);
  blobShadow(TX0, TZ0, 5.5, 5.5);
  sbBarrel(TX0 + 0.6, TZ0 + 0.5, 0); sbBarrel(TX0 - 0.3, TZ0 - 0.6, 2);
  // konténerek (rá lehet mászni)
  addBox(6, 2.6, 2.4, 37.2, 1.3, 14.6, contR); blobShadow(37.2, 14.6, 7, 3.4);
  addBox(2.4, 2.6, 6, 49.6, 1.3, 32.5, contB); blobShadow(49.6, 32.5, 3.4, 7);
  addBox(6, 2.6, 2.4, 36.4, 1.3, 35.6, contG); addBox(3.2, 1.6, 2.2, 35.2, 3.4, 35.6, contR); blobShadow(36.4, 35.6, 7, 3.4);
  addDecal(bloodTex(66, 'hand'), 0.9, 0.9, V(34.19, 1.3, 14.6), V(-1, 0, 0), { opacity: 0.85 });
  // beton terelőfalak (fedezék)
  for (const [x, z, along] of [[34.4, 22.5, 'z'], [47.2, 17.8, 'x'], [39.6, 31.4, 'x'], [46.2, 37.6, 'z'], [52.0, 20.5, 'z'], [36.6, 27.8, 'x'], [50.2, 26.5, 'x']]) {
    const w = along === 'x' ? 2.4 : 0.55, d = along === 'x' ? 0.55 : 2.4;
    addBox(w, 0.95, d, x, 0.475, z, concM);
    addBox(along === 'x' ? 2.42 : 0.57, 0.14, along === 'x' ? 0.57 : 2.42, x, 0.12, z, M.hazard, false);
    blobShadow(x, z, w + 0.8, d + 0.8);
  }
  // hordók, ládák, gumi halmok
  sbBarrel(48.6, 12.4, 0); sbBarrel(49.3, 12.9, 1); sbBarrel(48.8, 13.6, 2); sbBarrel(32.2, 30.8, 1); sbBarrel(32.9, 31.3, 0); sbBarrel(55.0, 39.0, 2);
  sbCrate(51.6, 0.5, 23.6, 1.0, M.crateA); sbCrate(52.6, 0.5, 23.6, 1.0, M.crateB); sbCrate(52.1, 1.5, 23.6, 1.0, M.crateC);
  sbCrate(33.2, 0.5, 17.5, 1.0, M.crateB); sbCrate(33.2, 1.5, 17.5, 1.0, M.crateA);
  const tireM = new THREE.MeshLambertMaterial({ color: 0x151515 });
  for (const [x, z] of [[33.3, 11.0], [45.6, 40.0]]) { for (let k = 0; k < 4; k++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.13, 8, 18), tireM); t.rotation.x = Math.PI / 2; t.position.set(x + (k % 2) * 0.05, 0.13 + k * 0.25, z); scene.add(t); } lobbyColliders.push(new THREE.Box3(V(x - 0.47, 0, z - 0.47), V(x + 0.47, 1.0, z + 0.47))); blobShadow(x, z, 1.3, 1.3); }
  // fényszórók a korláton (befelé világítanak)
  for (const [x, z, ry] of [[53.4, 20, -Math.PI / 2], [53.4, 32, -Math.PI / 2], [40, 40.5, Math.PI]]) {
    const g = new THREE.Group(); g.position.set(x, BT + 1.2, z); g.rotation.y = ry; scene.add(g);
    const hous = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.3), M.dark); g.add(hous);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.32), new THREE.MeshBasicMaterial({ color: 0xfff6dd })); face.position.z = 0.151; g.add(face);
    const sh = new THREE.Mesh(new THREE.ConeGeometry(1.6, 7, 18, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.04, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    sh.rotation.x = -Math.PI / 2 - 0.35; sh.position.set(0, -1.2, 3.3); g.add(sh); vrHeavy.push(sh);
  }
  // vér, karmolás, penész
  const bl = [[39.6, 0, 20.6, 1.4, 'splat', 0], [45.6, 0, 23.4, 1.6, 'splat', 0], [42.6, 0, 33.6, 2.2, 'trail', 1.2], [51.0, 0, 15.6, 1.3, 'splat', 0], [35.0, 0, 25.0, 1.9, 'trail', 0.4]];
  bl.forEach(([x, y, z, s, k, r], i) => addDecal(bloodTex(i * 7 + 3, k), s * (k === 'trail' ? 2.2 : 1), s, V(x, 0.003 + i * 0.0004, z), V(0, 1, 0), { rotZ: r, opacity: 0.9 }));
  addDecal(bloodTex(23, 'hand'), 0.9, 0.9, V(30.46, 1.2, 24.0), V(1, 0, 0), { opacity: 0.8 });
  addDecal(TX.scratchDecal(64), 1.0, 1.4, V(SB.x1 - 0.01, 1.4, 27.0), V(-1, 0, 0), { opacity: 0.9 });
  addDecal(TX.moldDecal(54), 2.2, 1.2, V(SB.x1 - 0.01, 0.6, 15.0), V(-1, 0, 0));
  addDecal(TX.puddleDecal(27), 1.8, 1.3, V(41.2, 0.0, 12.6), V(0, 1, 0), { color: 0x445550, opacity: 0.5 });
  buildPillarItems();
}
// vibráló lámpák + hologramok a SAND BOX-ban
function updateSandboxFx(dt, t) {
  for (const f of sbFlicker) {
    const n = Math.sin(t * 13 + f.seed * 7) * Math.sin(t * 3.1 + f.seed) + Math.sin(t * 29 + f.seed * 3) * 0.3;
    const on = n > -0.55 ? 1 : 0.15;
    if (f.light) f.light.intensity = f.base * (0.8 + 0.2 * Math.sin(t * 9 + f.seed)) * on;
    if (f.mat) f.mat.color.copy(f.col).multiplyScalar(on > 0.5 ? 1 : 0.25);
    if (f.pool) f.pool.opacity = on > 0.5 ? 0.22 : 0.03;
    if (f.rig) { const r = f.rig; r.bm.color.copy(r.col).multiplyScalar(on > 0.5 ? 1 : 0.2); if (r.cm) r.cm.opacity = r.cm0 * (on > 0.5 ? 1 : 0.1); r.pm.opacity = r.pm0 * (on > 0.5 ? 1 : 0.1); }
  }
  updateHolos(dt, t);
  updateSliceables(dt);
}
// ---- (v48) ÁTVÁLTOZÓ hologramok: a választható modell forgó, villódzó, csíkos hologramja ----
const holoPods = [];
const _hpV = new THREE.Vector3(), _hpQ = new THREE.Quaternion(), _hpH = new THREE.Vector3();
function makeHoloMat(col) {
  const m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.rgb *= 0.45 + 0.55 * step(0.42, fract(gl_FragCoord.y * 0.21));'); };
  return m;
}
function updateHolos(dt, t) {
  if (!holoPods.length) return;
  getHead(_hpH);
  for (const p of holoPods) {
    if (!p.av) {
      if (!avatarReady(FORMS[p.k])) continue;
      p.av = createAvatar(0xffffff, { layer: 0, model: FORMS[p.k] }); scene.add(p.av.root);
      p.mat = makeHoloMat(p.col);
      p.av.root.traverse(o => { if (o.isMesh) { o.material = p.mat; o.frustumCulled = false; } });
    }
    const near = inRect(_hpH, MC, 1.6);
    p.av.root.visible = near;
    if (!near) continue;
    p.yaw += dt * 0.7; _hpQ.setFromAxisAngle(_YAX, p.yaw);
    if (p.lift == null) {   // egyszer: a modell legalsó pontja (lelógó kar / láb) -> annyival feljebb, hogy a talpazaton álljon
      _hpV.set(p.x, 0.17 + p.av.drop, p.z); for (let k = 0; k < 4; k++) p.av.update(_hpV, _hpQ.identity(), null, null, 0.1);
      p.av.root.updateMatrixWorld(true); let minY = Infinity; const v = new THREE.Vector3();
      p.av.root.traverse(o => { if (!o.isSkinnedMesh) return; const pa = o.geometry.attributes.position; for (let i = 0; i < pa.count; i += 2) { v.fromBufferAttribute(pa, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); if (v.y < minY) minY = v.y; } });
      p.lift = isFinite(minY) ? 0.18 - minY : 0;
    }
    _hpV.set(p.x, 0.17 + p.av.drop + p.lift + Math.sin(t * 1.4 + p.k) * 0.025, p.z);
    p.av.update(_hpV, _hpQ, null, null, dt);
    const glitch = Math.random() < 0.025;
    p.mat.opacity = glitch ? 0.12 : 0.4 + 0.1 * Math.sin(t * 6 + p.k * 2);
    p.beamMat.opacity = 0.07 + 0.03 * Math.sin(t * 3 + p.k);
  }
}

// ============================================================
//  (v48) SZELETELÉS: a kard bármit kettévág egy valódi síkkal (a vágott felület kitöltve)
//   - tárgyak (ládák, hordók, hullazsákok, befőttek, letakart testek): kettéválnak, leesnek, 25 mp múlva visszajönnek
//   - NPC-k: a test a vágás mentén két darabra esik (a fej / kar a saját darabjával)
//   - a földön fekvő testrészek is tovább szeletelhetők
// ============================================================
const SLICE_RESPAWN = 25;
const sliceables = [];          // { obj, coll, cap, alive, t, box, i }
const sliceFx = [];             // repülő / fekvő fél darabok
function addSliceable(obj, coll, cap) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (!coll) { coll = box.clone(); lobbyColliders.push(coll); }   // (v49) mindennek van hitboxa (hullazsák, letakart test, befőtt...)
  const s = { obj, coll, cap, alive: true, t: 0, box, i: sliceables.length };
  sliceables.push(s); return s;
}
// háromszögek kettévágása (indexelés nélküli, világ koordinátás geometria)
function sliceGeometry(geo, plane) {
  const P = geo.attributes.position, N = geo.attributes.normal, C = geo.attributes.color, U = geo.attributes.uv;
  const outs = [{ p: [], n: [], c: [], u: [] }, { p: [], n: [], c: [], u: [] }], cut = [];
  const nx = plane.normal.x, ny = plane.normal.y, nz = plane.normal.z, pc = plane.constant;
  const vert = i => ({ p: [P.getX(i), P.getY(i), P.getZ(i)], n: N ? [N.getX(i), N.getY(i), N.getZ(i)] : null, c: C ? [C.getX(i), C.getY(i), C.getZ(i)] : null, u: U ? [U.getX(i), U.getY(i)] : null });
  const la = (a, b, t) => a ? a.map((v, k) => v + (b[k] - v) * t) : null;
  const lv = (a, b, t) => ({ p: la(a.p, b.p, t), n: la(a.n, b.n, t), c: la(a.c, b.c, t), u: la(a.u, b.u, t) });
  const put = (o, poly) => { for (let k = 1; k < poly.length - 1; k++) for (const v of [poly[0], poly[k], poly[k + 1]]) { o.p.push(v.p[0], v.p[1], v.p[2]); if (v.n) o.n.push(v.n[0], v.n[1], v.n[2]); if (v.c) o.c.push(v.c[0], v.c[1], v.c[2]); if (v.u) o.u.push(v.u[0], v.u[1]); } };
  for (let i = 0; i + 2 < P.count; i += 3) {
    const vs = [vert(i), vert(i + 1), vert(i + 2)], ds = vs.map(v => nx * v.p[0] + ny * v.p[1] + nz * v.p[2] + pc);
    if (ds[0] >= 0 && ds[1] >= 0 && ds[2] >= 0) { put(outs[0], vs); continue; }
    if (ds[0] < 0 && ds[1] < 0 && ds[2] < 0) { put(outs[1], vs); continue; }
    const A = [], B = [], cp = [];
    for (let k = 0; k < 3; k++) {
      const v = vs[k], w = vs[(k + 1) % 3], dv = ds[k], dw = ds[(k + 1) % 3];
      if (dv >= 0) A.push(v); else B.push(v);
      if ((dv >= 0) !== (dw >= 0)) { const x = lv(v, w, dv / (dv - dw)); A.push(x); B.push(x); cp.push(x.p); }
    }
    put(outs[0], A); put(outs[1], B);
    if (cp.length === 2) cut.push(cp[0], cp[1]);
  }
  return { outs, cut };
}
// a vágott felület: a metszéspontok a középpont körül szög szerint rendezve (legyező)
function capTris(cut, plane) {
  if (cut.length < 6) return { tri: [], c: null };
  const c = [0, 0, 0]; for (const p of cut) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; } c[0] /= cut.length; c[1] /= cut.length; c[2] /= cut.length;
  const n = plane.normal, ux = new THREE.Vector3(1, 0, 0); if (Math.abs(n.x) > 0.9) ux.set(0, 1, 0); ux.cross(n).normalize(); const uy = new THREE.Vector3().crossVectors(n, ux);
  const pts = cut.map(p => { const dx = p[0] - c[0], dy = p[1] - c[1], dz = p[2] - c[2]; return { p, a: Math.atan2(dx * uy.x + dy * uy.y + dz * uy.z, dx * ux.x + dy * ux.y + dz * ux.z) }; }).sort((a, b) => a.a - b.a);
  const tri = [];
  for (let k = 0; k < pts.length; k++) { const a = pts[k].p, b = pts[(k + 1) % pts.length].p; tri.push(c[0], c[1], c[2], a[0], a[1], a[2], b[0], b[1], b[2]); }
  return { tri, c: new THREE.Vector3(c[0], c[1], c[2]) };
}
function arrGeo(o) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3));
  if (o.c && o.c.length === o.p.length) g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3));
  if (o.u && o.u.length === o.p.length / 3 * 2) g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2));
  if (o.n && o.n.length === o.p.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); else g.computeVertexNormals();
  return g;
}
function worldGeo(m) { const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); g.applyMatrix4(m.matrixWorld); return g; }
// egy tárgy (csoport) kettévágása -> két új csoport a világban
function sliceObject(obj, plane, capKind) {
  obj.updateMatrixWorld(true);
  const parts = [[], []], cutAll = [];
  obj.traverse(m => {
    if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh) return;
    const g = worldGeo(m), { outs, cut } = sliceGeometry(g, plane); g.dispose();
    for (const p of cut) cutAll.push(p);
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    outs.forEach((o, s) => { if (o.p.length) parts[s].push({ geo: arrGeo(o), mat }); });
  });
  if (!parts[0].length || !parts[1].length) { for (const s of parts) for (const q of s) q.geo.dispose(); return null; }
  const cap = capTris(cutAll, plane);
  return parts.map(list => {
    const bb = new THREE.Box3(); for (const q of list) { q.geo.computeBoundingBox(); bb.union(q.geo.boundingBox); }
    const cen = bb.getCenter(new THREE.Vector3()), g = new THREE.Group(); g.position.copy(cen); scene.add(g);
    for (const q of list) { q.geo.translate(-cen.x, -cen.y, -cen.z); g.add(new THREE.Mesh(q.geo, q.mat)); }
    if (cap.tri.length) { const cg = arrGeo({ p: cap.tri }); cg.translate(-cen.x, -cen.y, -cen.z); g.add(new THREE.Mesh(cg, capMats[capKind] || capMats.wood)); }
    return { g, size: bb.getSize(new THREE.Vector3()) };
  });
}
// színezett (vertex color) test darab kettévágása -> két mesh, a vágott felület vörös hús
function sliceMeshColored(mesh, plane) {
  mesh.updateMatrixWorld(true);
  const g = worldGeo(mesh);
  if (!g.attributes.color) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.6), 3));
  g.deleteAttribute('normal');
  const { outs, cut } = sliceGeometry(g, plane); g.dispose();
  if (outs[0].p.length < 27 || outs[1].p.length < 27) return null;
  const cap = capTris(cut, plane);
  return outs.map((o, s) => {
    for (let k = 0; k < cap.tri.length; k += 3) { o.p.push(cap.tri[k], cap.tri[k + 1], cap.tri[k + 2]); const r = 0.36 + Math.random() * 0.14; o.c.push(r, 0.015, 0.025); }
    o.n = []; o.u = [];
    const geo = arrGeo(o); geo.computeBoundingBox(); const cen = geo.boundingBox.getCenter(new THREE.Vector3()); geo.translate(-cen.x, -cen.y, -cen.z); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, mesh.material); m.position.copy(cen);
    return { mesh: m, radius: geo.boundingSphere.radius, capL: cap.c ? cap.c.clone().sub(cen) : new THREE.Vector3(), side: s ? -1 : 1 };
  });
}
// ---- tárgy szeletelés (hálózaton: { e:'slice', i, pl:[nx,ny,nz,px,py,pz] }) ----
const _slN = new THREE.Vector3(), _slP = new THREE.Vector3();
function doSlice(i, pl) {
  const s = sliceables[i]; if (!s || !s.alive || !pl) return;
  const n = new THREE.Vector3(pl[0], pl[1], pl[2]); if (n.lengthSq() < 1e-6) return; n.normalize();
  const p = new THREE.Vector3(pl[3], pl[4], pl[5]);
  const halves = sliceObject(s.obj, new THREE.Plane().setFromNormalAndCoplanarPoint(n, p), s.cap);
  if (!halves) return;
  s.alive = false; s.t = SLICE_RESPAWN; s.obj.visible = false;
  if (s.coll) { const k = lobbyColliders.indexOf(s.coll); if (k >= 0) lobbyColliders.splice(k, 1); }
  halves.forEach((h, k) => {
    const v = n.clone().multiplyScalar((k ? -1 : 1) * (0.7 + Math.random() * 0.7)); v.y += 0.5 + Math.random() * 0.6;
    sliceFx.push({ g: h.g, v, av: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(4), r: Math.max(0.05, Math.min(0.45, Math.min(h.size.x, h.size.y, h.size.z) * 0.5)), life: SLICE_RESPAWN - 1.5 });
  });
  if (s.cap === 'bag' || s.cap === 'flesh') { bloodBurst(p, 90, 2.4); for (let k = 0; k < 3; k++) bloodJet(p, n.clone().multiplyScalar(k % 2 ? 1 : -1), 10, 2.5, 0.3); }
  else if (s.cap === 'glass') { bloodBurst(p, 12, 1.2); beep(2400, 0.08, 0.04, 'triangle'); }
  else {
    for (let k = 0; k < 10; k++) {   // forgácsok / fém darabkák
      const m = new THREE.Mesh(chunkGeo, debrisMats[k % debrisMats.length]); const sc = 0.012 + Math.random() * 0.02; m.scale.set(sc, sc * 0.5, sc * 2.5); m.position.copy(p); scene.add(m);
      sparkFx.push({ m, v: new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.2, Math.random() - 0.5).normalize().multiplyScalar(2 + Math.random() * 3), t: 0, life: 2 + Math.random(), fy: floorBelow(_slP.copy(p)), kind: 'd', av: new THREE.Vector3(Math.random() * 12, Math.random() * 12, Math.random() * 12) });
    }
    if (s.cap === 'metal') for (let k = 0; k < 18; k++) {
      const d = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize();
      const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: k % 2 ? 0xffe080 : 0xffffff, transparent: true, depthWrite: false })); m.position.copy(p); scene.add(m);
      sparkFx.push({ m, v: d.multiplyScalar(3 + Math.random() * 5), t: 0, life: 0.4 + Math.random() * 0.5, fy: floorBelow(_slP.copy(p)), kind: 's' });
    }
  }
  if (!playSound('tear', p, s.cap === 'bag' || s.cap === 'flesh' ? 1.3 : 0.7)) beep(s.cap === 'metal' ? 1200 : 300, 0.12, 0.06, 'sawtooth');
}
function updateSliceables(dt) {
  for (const s of sliceables) if (!s.alive) {
    s.t -= dt;
    if (s.t <= 0) { s.alive = true; s.obj.visible = true; if (s.coll && !lobbyColliders.includes(s.coll)) lobbyColliders.push(s.coll); }
  }
  if (!sliceFx.length) return;
  const keep = colliders; colliders = lobbyColliders;
  for (let i = sliceFx.length - 1; i >= 0; i--) {
    const f = sliceFx[i]; f.life -= dt;
    if (f.life <= 0) {
      f.g.scale.multiplyScalar(Math.max(0, 1 - dt * 3));
      if (f.life < -0.8) { scene.remove(f.g); f.g.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); sliceFx.splice(i, 1); }
      continue;
    }
    f.v.y -= 9.8 * dt; f.g.position.addScaledVector(f.v, dt);
    collideSphere(f.g.position, f.r, f.v, 0.2);
    if (_ci.ground) { const k = Math.exp(-6 * dt); f.v.x *= k; f.v.z *= k; f.av.multiplyScalar(Math.exp(-5 * dt)); }
    const w = f.av.length(); if (w > 1e-3) f.g.rotateOnWorldAxis(_slN.copy(f.av).divideScalar(w), w * dt);
  }
  colliders = keep;
}
// ---- NPC kettévágása: a darabok (fej, kezek, felső/alsó törzs) közül amin átmegy a sík, azt kettévágja ----
function sliceNPCPieces(pieces, plane) {
  const out = [];
  for (const pc of pieces) {
    const d = plane.distanceToPoint(pc.mesh.position);
    if (Math.abs(d) < pc.radius) {
      const r = sliceMeshColored(pc.mesh, plane);
      if (r) { pc.mesh.geometry.dispose(); for (const h of r) out.push({ mesh: h.mesh, kind: pc.kind, radius: h.radius, cutL: h.capL, cutD: plane.normal.clone().multiplyScalar(-h.side), side: h.side }); continue; }
    }
    out.push(Object.assign({}, pc, { side: d >= 0 ? 1 : -1 }));
  }
  return out;
}
function spawnSliceGore(pieces, plane, center, baseVel) {
  for (const pc of pieces) {
    const v = plane.normal.clone().multiplyScalar(pc.side * (0.5 + Math.random() * 0.6)); v.y += 0.3 + Math.random() * 0.5;
    if (baseVel) v.addScaledVector(baseVel, 0.3);
    const g = goreEntry(pc, v); g.av.multiplyScalar(0.25); g.gen = 1;
  }
  bloodBurst(center, 180, 3.0);
  for (let k = 0; k < 8; k++) { _bd.copy(plane.normal).multiplyScalar(k % 2 ? 1 : -1).add(_bv.set(Math.random() - 0.5, Math.random() * 0.6, Math.random() - 0.5).multiplyScalar(0.6)).normalize(); bloodJet(center, _bd, 14, 3.2, 0.15); }
  if (!playSound('tear', center, 1.5)) { beep(90, 0.35, 0.1, 'sawtooth'); beep(55, 0.5, 0.09, 'square'); }
}
// a földön fekvő testrészek tovább szeletelése (csak nálad, a darabok úgyis helyiek)
function sliceGoreNear(a, b, n) {
  let any = false;
  const cp = new THREE.Vector3();
  for (let i = gore.length - 1; i >= 0; i--) {
    const g = gore[i]; if (g.held || g.chunk || (g.gen || 0) >= 3 || g.r < 0.05) continue;
    closestOnSeg(a, b, g.mesh.position, cp); if (cp.distanceTo(g.mesh.position) > g.r + 0.06) continue;
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, g.mesh.position);
    const r = sliceMeshColored(g.mesh, plane); if (!r) continue;
    gore.splice(i, 1); scene.remove(g.mesh); g.mesh.geometry.dispose(); if (g.pool) g.pool = null;
    for (const h of r) {
      const v = n.clone().multiplyScalar(h.side * (0.6 + Math.random() * 0.5)); v.y += 0.6;
      const ng = goreEntry({ mesh: h.mesh, kind: g.kind, radius: h.radius, cutL: h.capL, cutD: n.clone().multiplyScalar(-h.side) }, v); ng.gen = (g.gen || 0) + 1; ng.bleed = 3;
    }
    bloodBurst(cp, 40, 1.8); any = true;
  }
  if (any && !playSound('tear', cp, 0.9)) beep(120, 0.15, 0.06, 'sawtooth');
  return any;
}
// a kard pengéje (a -> b) melyik tárgyat éri? -> a vágás síkja: a pengén át, a suhintásra merőlegesen
function bladeSliceables(a, b, n) {
  let hit = false;
  for (const s of sliceables) {
    if (!s.alive) continue;
    const box = s.box; if (!segBox(a, b, box, 0.07)) continue;   // (v49) a penge most megáll a felszínen (hitbox), ezért egy kis ráhagyás
    const mid = closestOnSeg(a, b, box.getCenter(_slP), new THREE.Vector3());
    emit({ e: 'slice', i: s.i, pl: [r3(n.x), r3(n.y), r3(n.z), r3(mid.x), r3(mid.y), r3(mid.z)] });
    hit = true;
  }
  return hit;
}
// a vágás síkjának normálja: a penge iránya × a suhintás iránya
function slicePlaneN(bladeDir, swingDir) {
  const n = new THREE.Vector3().crossVectors(bladeDir, swingDir);
  if (n.lengthSq() < 1e-6) n.set(1, 0, 0).applyAxisAngle(_YAX, Math.random() * 6.28);
  return n.normalize();
}

// ============================================================
//  LÁDA (a tetejét megfogod és felemeled) + PIRULA
// ============================================================
const CH = { x: 12.7, z: 4.05, W: 1.0, D: 0.6, H: 0.5, LH: 0.07, TOP: 0.2 };   // LH: a zár magassága, TOP: a tető teljes magassága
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
// (v48) izzó rúnák a láda oldalán (additív: a fekete átlátszó)
function chestRuneTexture() {
  return canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.strokeRect(8, 8, w - 16, h - 16); g.lineWidth = 1.5; g.strokeRect(15, 15, w - 30, h - 30);
    g.lineWidth = 3.5; g.lineCap = 'round';
    for (let k = 0; k < 7; k++) {
      const cx = 30 + k * 32.5, cy = h / 2;
      g.beginPath();
      for (let s = 0; s < 3 + Math.floor(Math.random() * 3); s++) { const x0 = cx + (Math.random() - 0.5) * 18, y0 = cy + (Math.random() - 0.5) * 50, x1 = cx + (Math.random() - 0.5) * 18, y1 = cy + (Math.random() - 0.5) * 50; g.moveTo(x0, y0); g.lineTo(x1, y1); }
      g.stroke();
      if (Math.random() < 0.5) { g.beginPath(); g.arc(cx, cy + (Math.random() - 0.5) * 30, 5, 0, 7); g.stroke(); }
    }
    for (const [x, y] of [[8, 8], [w - 8, 8], [8, h - 8], [w - 8, h - 8]]) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fillStyle = '#fff'; g.fill(); }
  });
}
function buildChest(c) {
  const g = new THREE.Group(); scene.add(g); c.g = g; c.localBoxes = [];
  const stoneTex = chestStoneTexture();
  const stoneW = new THREE.MeshLambertMaterial({ map: stoneTex });
  const stoneS = new THREE.MeshLambertMaterial({ map: stoneTex.clone() }); stoneS.map.repeat.set(0.6, 1); stoneS.map.wrapS = THREE.RepeatWrapping; stoneS.map.needsUpdate = true;
  const rimTex = chestRimTexture();
  const rimL = new THREE.MeshLambertMaterial({ map: rimTex }); rimL.map.repeat.set(3, 1);
  const rimS = new THREE.MeshLambertMaterial({ map: rimTex.clone() }); rimS.map.repeat.set(1.8, 1); rimS.map.needsUpdate = true;
  const inner = new THREE.MeshLambertMaterial({ color: 0x4a0912 });     // (v48) belül sötétvörös bársony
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
  const bird = new THREE.Group(); bird.position.set(0, topY + 0.015, CH.D / 2); bird.visible = false;   // (v61) a madár szobor lekerült a láda tetejéről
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
  // ---- (v48) díszítés: arany élek, sarok oszlopok, pántok szegecsekkel, arany lábak, drágakő a záron, izzó rúnák,
  //      bársony párna a pirula alatt, nyitáskor arany fény a belsejéből + felszálló szikrák ----
  const runeM = new THREE.MeshBasicMaterial({ color: 0x46e8ff, map: chestRuneTexture(), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const s of [-1, 1]) {
    const r1 = new THREE.Mesh(new THREE.PlaneGeometry(CH.W * 0.62, wallH * 0.42), runeM); r1.position.set(0, wallH * 0.47, s * (CH.D / 2 + 0.003)); if (s < 0) r1.rotation.y = Math.PI; g.add(r1);
    const r2 = new THREE.Mesh(new THREE.PlaneGeometry(CH.D * 0.55, wallH * 0.42), runeM); r2.position.set(s * (CH.W / 2 + 0.003), wallH * 0.47, 0); r2.rotation.y = s * Math.PI / 2; g.add(r2);
  }
  part(CH.W + 0.03, 0.045, CH.D + 0.03, 0, 0.0225, 0, gold, false);                                      // arany talapzat sáv
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    part(0.07, wallH, 0.07, sx * CH.W / 2, wallH / 2, sz * CH.D / 2, metal, false);                     // sarok oszlop
    part(0.078, 0.02, 0.078, sx * CH.W / 2, wallH * 0.82, sz * CH.D / 2, gold, false);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 8), gold); foot.scale.set(1, 0.7, 1); foot.position.set(sx * (CH.W / 2 + 0.01), 0.02, sz * (CH.D / 2 + 0.01)); g.add(foot);
  }
  const rivG = new THREE.SphereGeometry(0.008, 6, 4);
  for (const s of [-1, 1]) {
    part(CH.W, 0.032, 0.008, 0, wallH * 0.82, s * (CH.D / 2 + 0.004), metalL, false);
    part(0.008, 0.032, CH.D, s * (CH.W / 2 + 0.004), wallH * 0.82, 0, metalL, false);
    for (let x = -CH.W / 2 + 0.08; x < CH.W / 2 - 0.05; x += 0.1) { const r = new THREE.Mesh(rivG, gold); r.position.set(x, wallH * 0.82, s * (CH.D / 2 + 0.009)); g.add(r); }
  }
  part(LW + 0.012, 0.014, LD + 0.012, 0, 0.004, CH.D / 2, gold, false, pivot);                           // arany szegély a tető alján
  for (const x of [-0.32, 0.32]) { const hg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.13, 10), gold); hg.rotation.z = Math.PI / 2; hg.position.set(x, 0.005, -0.012); pivot.add(hg); }   // zsanérok
  const gemM = new THREE.MeshPhongMaterial({ color: 0x40ffd0, emissive: 0x18a080, shininess: 120, specular: 0xffffff });
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), gemM); gem.scale.set(1, 1.3, 0.6); gem.position.set(0, bandH / 2 + 0.005, CH.D + 0.056); pivot.add(gem);
  part(0.012, 0.022, 0.004, 0, bandH / 2 - 0.035, CH.D + 0.054, new THREE.MeshBasicMaterial({ color: 0x050505 }), false, pivot);   // kulcslyuk
  const velvet = new THREE.MeshPhongMaterial({ color: 0x8a0f1e, shininess: 25, specular: 0x331111 });
  const cush = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 10), velvet); cush.scale.set(0.5, 0.06, 0.34); cush.position.set(0, 0.13, 0); g.add(cush);
  for (const [dx, dz] of [[0.14, 0.08], [-0.14, 0.08], [0.14, -0.08], [-0.14, -0.08]]) { const b = new THREE.Mesh(rivG, gold); b.position.set(dx, 0.155, dz); g.add(b); }
  const glowM = new THREE.MeshBasicMaterial({ color: 0xffc860, alphaMap: gtex('pool'), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(CH.W - 0.1, CH.D - 0.1), glowM); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.2; g.add(glow);
  const shaftM = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.36, 1.1, 20, 1, true), shaftM); shaft.position.y = wallH + 0.55; g.add(shaft);
  const SP = 28, spPos = new Float32Array(SP * 3); for (let i = 0; i < SP; i++) { spPos[i * 3] = (Math.random() - 0.5) * 0.8; spPos[i * 3 + 1] = Math.random() * 1.2; spPos[i * 3 + 2] = (Math.random() - 0.5) * 0.45; }
  const spG = new THREE.BufferGeometry(); spG.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  const spark = new THREE.Points(spG, new THREE.PointsMaterial({ color: 0xffe0a0, size: 0.022, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); spark.position.y = 0.15; spark.visible = false; g.add(spark);
  c.fx = { runeM, glowM, shaftM, spark, gemM };
  // pirula a láda alján (a bársony párnán)
  c.pill = makePill(); c.pill.position.set(0, 0.165, 0); g.add(c.pill);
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
  addBox(0.32, 0.8, 0.32, CH.x + 0.4, 0.4, CH.z + 0.95, M.metal);
  makeButton(V(CH.x + 0.4, 0.8, CH.z + 0.95), V(0, 1, 0), null, () => emit({ e: 'chestReset' }), 0x33cc55);
  addSign('RESET', 'LÁDA', 0.3, 0.12, V(CH.x + 0.4, 0.62, CH.z + 1.11), V(0, 0, 1), '#5dff8a');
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
      if (c.hasPill && c.ang > 0.7 && c.lootM) {   // (v52) tárgy a ládában: a kezedbe kerül
        c.lootM.getWorldPosition(_hl);
        if (h.vis.distanceTo(_hl) < 0.32 && itemFree(h) && canTake(h, c.loot)) { giveItem(h, c.loot); emit({ e: 'pill', ci }); }
        continue;
      }
      if (c.hasPill && c.ang > 0.7 && !me.pillHand) {
        c.pill.getWorldPosition(_hl);
        if (h.vis.distanceTo(_hl) < 0.2) { me.pillHand = h; me.pillFrom = ci; h.used = true; haptic(h, 0.8, 60); beep(880, 0.1, 0.05, 'sine'); emit({ e: 'pill', ci }); }
      }
    }
    if (!c.hold) c.ang += ((c.open ? 1.75 : 0) - c.ang) * (1 - Math.exp(-7 * dt));
    c.pivot.rotation.x = -c.ang;
    if (c.fx) {   // (v48) nyitáskor: arany fény, fénycsóva, felszálló szikrák; a rúnák lassan lüktetnek
      const o = Math.min(1, c.ang / 1.1), fx = c.fx;
      fx.glowM.opacity = 0.45 * o; fx.shaftM.opacity = 0.045 * o * (0.85 + 0.15 * Math.sin(gameT * 5));
      fx.runeM.opacity = 0.3 + 0.18 * Math.sin(gameT * 2.1 + ci) + 0.35 * o;
      fx.gemM.emissiveIntensity = 0.7 + 0.5 * Math.sin(gameT * 3.3);
      fx.spark.visible = o > 0.05 && c.hasPill;
      if (fx.spark.visible) { const pa = fx.spark.geometry.attributes.position, ar = pa.array; for (let i = 0; i < ar.length; i += 3) { ar[i + 1] += dt * (0.25 + (i % 7) * 0.05); ar[i] += Math.sin(gameT * 2 + i) * dt * 0.03; if (ar[i + 1] > 1.2) { ar[i + 1] = 0; ar[i] = (Math.random() - 0.5) * 0.8; ar[i + 2] = (Math.random() - 0.5) * 0.45; } } pa.needsUpdate = true; }
    }
    const k = c.coll.indexOf(c.lidBox);
    if (c.ang < 0.25) { if (k < 0) c.coll.push(c.lidBox); } else if (k >= 0) c.coll.splice(k, 1);
    c.pill.visible = c.hasPill && (!c.loot || c.loot === 'pill');
    if (c.lootM) c.lootM.visible = c.hasPill;
  }
}
function dropChestHolds(h) { for (const c of chests) if (c.hold && (!h || c.hold === h)) { c.hold.busy = false; c.hold = null; } }
// pálya ládák (PVP: mindenki mellé egy, benne a pirula)
const MAP_CHESTS = 12;
// (v52) PVP láda: véletlen tárgy (kard, bot, revolver, dinamit, puska vagy szörny tabletta) – gyógy tabletta soha
const CHEST_LOOT = ['sword', 'branch', 'revolver', 'dynamite', 'shotgun', 'pill'];
const randLoot = () => CHEST_LOOT[Math.floor(Math.random() * CHEST_LOOT.length)];
function setChestLoot(c, k) {
  c.loot = CHEST_LOOT.includes(k) ? k : 'pill';
  if (c.lootM) { c.g.remove(c.lootM); c.lootM = null; }
  if (c.loot !== 'pill') {
    // a tárgy fekve a párnán: a leghosszabb tengelye a láda hossza mentén, belefér a ládába
    const m = makeItemMesh(c.loot), w = new THREE.Group(); w.add(m);
    const b = new THREE.Box3().setFromObject(m), sz = b.getSize(new THREE.Vector3());
    if (sz.y >= sz.x && sz.y >= sz.z) m.rotation.z = Math.PI / 2; else if (sz.z > sz.x) m.rotation.y = Math.PI / 2;
    m.updateMatrixWorld(true); b.setFromObject(m); b.getSize(sz);
    if (sz.y > sz.z) { m.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2)); m.updateMatrixWorld(true); b.setFromObject(m); b.getSize(sz); }
    const k = Math.min(1, 0.7 / sz.x, 0.36 / sz.z); w.scale.setScalar(k);
    const ctr = b.getCenter(new THREE.Vector3());
    m.position.sub(ctr); w.position.set(0, 0.17 + sz.y * k / 2, 0); w.rotation.y = 0.12;
    c.lootM = w;
    c.g.add(c.lootM);
  }
}
function newChest() { return { open: false, ang: 0, hasPill: true, hold: null, g: null, pivot: null, lidBox: null, pill: null, handleL: new THREE.Vector3(0, CH.LH / 2, CH.D + 0.05) }; }
function buildMapChests() {
  for (let i = 0; i < MAP_CHESTS; i++) { const c = buildChest(newChest()); placeChest(c, MAP_ORIGIN.x - 50 - i * 3, MAP_ORIGIN.z, []); c.g.visible = false; chests.push(c); }
}
function hideMapChests() { for (let i = 1; i < chests.length; i++) { const c = chests[i]; dropChestHolds(); c.g.visible = false; placeChest(c, MAP_ORIGIN.x - 50 - i * 3, MAP_ORIGIN.z, []); } }
// a láda a játékos spawnja mellé, a szabad oldalra
function chestSpotNear(p, seed, cols = curGM().colliders) {
  const S = 0.6;
  for (let k = 0; k < 8; k++) {
    const a = (seed + k) * Math.PI / 4, x = p.x + Math.cos(a) * 1.1, z = p.z + Math.sin(a) * 1.1;
    const b = new THREE.Box3(new THREE.Vector3(x - 0.45, p.y + 0.05, z - 0.4), new THREE.Vector3(x + 0.45, p.y + 1.0, z + 0.4));
    if (!cols.some(c => c.intersectsBox(b))) return new THREE.Vector3(x, p.y, z);
  }
  return new THREE.Vector3(p.x + 1, p.y, p.z);
}
function placeMapChests(spots, loot = []) {
  hideMapChests();
  spots.forEach((sp, i) => { const c = chests[i + 1]; if (!c) return; setChestLoot(c, loot[i]); placeChest(c, sp[0], sp[2], curGM().colliders); c.g.position.y = sp[1]; c.boxes.forEach(b => b.translate(new THREE.Vector3(0, sp[1], 0))); c.lidBox.translate(new THREE.Vector3(0, sp[1], 0)); c.g.visible = true; c.open = false; c.ang = 0; c.hasPill = true; });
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
//  SAND BOX TÁRGYAK (v43): az oszlopról egy MÁSOLAT kerül a kezedbe (az eredeti ott marad)
//  revolver, faág (leüt), dinamit (kanóc -> robban), zöld pirula (visszanő a kezed), kard (darabol)
//  VR: MARKOLAT = megfogod / elengeded (eldobod), RAVASZ = használat. PC: X = felvétel, BAL KLIKK = használat, G = eldobás
// ============================================================
// (v68) az új tárgyak a lista végén; a hálózati kód = sorszám + 1 (+100, ha ég a kanóca), a színek / kiegészítők külön szám (at)
const ITEM_KEYS = ['revolver', 'branch', 'dynamite', 'greenpill', 'sword', 'shotgun', 'headlamp', 'rifle', 'iron', 'spring', 'barrel', 'stock', 'wood', 'scope', 'rifmag', 'revcyl', 'magext', 'boost', 'silencer', 'firework', 'patch', 'backpack', 'ammosg', 'ammorif', 'ammorev', 'laser', 'bag', 'glow', 'bigpack', 'plastic', 'sulfur', 'coal', 'powder', 'hammer', 'axe', 'pickaxe'];
const isClubK = k => k === 'branch' || k === 'hammer' || k === 'axe' || k === 'pickaxe';      // (v74) üthetsz vele
const isPack = k => !!(E8.IT[k] && E8.IT[k].cap);      // (v73) háti táska (15 vagy 60 helyes)
const itCode = (k, lit) => k ? ITEM_KEYS.indexOf(k) + 1 + (lit ? 100 : 0) : 0, itKey = c => c ? ITEM_KEYS[(c % 100) - 1] || null : null, itLit = c => c >= 100;
const RIF_AMMO = 6, MAG_PLUS = 13, BOOST_X = 1.6, RIF_HITS = { p: 1, m: 5, headKill: true };
const BRANCH_DM = { p: 0.9995 / 7.5, m: 0.9995 / 17.5 / 0.35 };      // 8 / 18 ütés
const CLUB_DM = { b: BRANCH_DM, axe: { p: 0.9995 / 1.5, m: 0.9995 / 4.5 / 0.35 }, pickaxe: { p: 0.9995 / 3.5, m: 0.9995 / 9.5 / 0.35 } };      // (v75) balta: 2 / 5 ütés, csákány: 4 / 10 ütés
const magCap = (k, at = 0) => k === 'revolver' ? REV_AMMO : k === 'shotgun' ? SG_AMMO + (E8.AT.mag(at) ? MAG_PLUS : 0) : k === 'rifle' ? RIF_AMMO + (E8.AT.mag(at) ? MAG_PLUS : 0) : 0;
E8.initItems({ canvasTex, sgMats: () => sgMats() });
const FUSE_T = 4.0;
const REV_AMMO = 8;            // (v44) a revolverben 8 töltény van

const ITEM_LIFE = 20;          // (v44) az eldobott tárgy ennyi mp múlva eltűnik
function startFuseSound(pos, fuse) { return playSoundSeg('fuse', pos, 1.6, Math.max(0, FUSE_T - fuse), Math.max(0.05, fuse)); }
const ITEM_LEN = { hammer: 0.28, axe: 0.4, pickaxe: 0.38, branch: 0.72, sword: 0.92, shotgun: 0.81 };
const REV_MUZZLE = new THREE.Vector3(0, 0.082, -0.25);
// (v48) BOT: egyenetlen, kérges bot; a vége felé egy vastag, rövid ág, a közepénél egy kisebb kidudorodás
function barkTexture() {
  return canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#5b4029'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) { const v = Math.random(); g.fillStyle = v < 0.5 ? `rgba(30,20,12,${Math.random() * 0.25})` : `rgba(150,115,78,${Math.random() * 0.18})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 2 + Math.random() * 10); }
    // hosszanti repedések a kéregben (hullámosan)
    for (let k = 0; k < 34; k++) {
      let x = Math.random() * w, y = -10; g.strokeStyle = `rgba(22,14,8,${0.5 + Math.random() * 0.4})`; g.lineWidth = 1.5 + Math.random() * 3.5;
      g.beginPath(); g.moveTo(x, y);
      while (y < h + 10) { y += 12 + Math.random() * 30; x += (Math.random() - 0.5) * 9; g.lineTo(x, y); if (Math.random() < 0.08) break; }
      g.stroke();
      g.strokeStyle = 'rgba(170,135,95,0.18)'; g.lineWidth = 1; g.stroke();
    }
    // kis vízszintes ráncok, csomók (göcsök)
    for (let k = 0; k < 60; k++) { g.fillStyle = 'rgba(25,16,9,0.45)'; g.fillRect(Math.random() * w, Math.random() * h, 4 + Math.random() * 10, 1.5); }
    for (let k = 0; k < 5; k++) { const x = Math.random() * w, y = Math.random() * h; g.fillStyle = 'rgba(28,18,10,0.85)'; g.beginPath(); g.ellipse(x, y, 5 + Math.random() * 5, 9 + Math.random() * 8, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(140,100,60,0.5)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, 9, 15, 0, 0, 7); g.stroke(); }
    // zuzmó foltok
    for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(110,120,70,${0.15 + Math.random() * 0.25})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 0, 7); g.fill(); }
    // markolatnál kikopott, világosabb rész (az alja = a markolat)
    const gr = g.createLinearGradient(0, h, 0, h * 0.8); gr.addColorStop(0, 'rgba(120,88,55,0.55)'); gr.addColorStop(1, 'rgba(120,88,55,0)'); g.fillStyle = gr; g.fillRect(0, h * 0.8, w, h * 0.2);
  });
}
function woodEndTexture() {
  return canvasTex(64, 64, (g) => {
    g.fillStyle = '#b48a5a'; g.fillRect(0, 0, 64, 64);
    for (let r = 4; r < 32; r += 3 + Math.random() * 2) { g.strokeStyle = `rgba(90,60,30,${0.4 + Math.random() * 0.3})`; g.lineWidth = 1; g.beginPath(); g.arc(32 + (Math.random() - 0.5) * 2, 32 + (Math.random() - 0.5) * 2, r, 0, 7); g.stroke(); }
    g.strokeStyle = '#3a2614'; g.lineWidth = 6; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.stroke();
  });
}
let _barkT = null, _woodEndT = null;
function makeBranch() {
  const g = new THREE.Group();
  if (!_barkT) { _barkT = barkTexture(); _woodEndT = woodEndTexture(); }
  const bark = new THREE.MeshLambertMaterial({ map: _barkT }), endM = new THREE.MeshLambertMaterial({ map: _woodEndT });
  // fő szár: kissé görbe, egyenetlen vastagságú (a markolat felé vastagabb)
  const L = 0.8, geo = new THREE.CylinderGeometry(0.019, 0.029, L, 12, 16);
  const pa = geo.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    const y = pa.getY(i), t = (y + L / 2) / L, x = pa.getX(i), z = pa.getZ(i);
    const bulge = 1 + Math.sin(t * 23.0) * 0.05 + Math.sin(t * 9.0 + 1.3) * 0.06 + (Math.sin(Math.atan2(z, x) * 5 + t * 7) * 0.035);
    pa.setX(i, x * bulge + Math.sin(t * 4.2) * 0.012); pa.setZ(i, z * bulge + Math.sin(t * 2.6 + 0.5) * 0.008);
  }
  geo.computeVertexNormals();
  const main = new THREE.Mesh(geo, bark); main.rotation.x = -Math.PI / 2; main.position.z = -0.3; g.add(main);
  // levágott vég (évgyűrűk) a hegyén és a markolat végén
  const tip = new THREE.Mesh(new THREE.CircleGeometry(0.0195, 12), endM); tip.position.set(Math.sin(4.2) * 0.012, 0, -0.3 - L / 2 - 0.001); tip.rotation.y = Math.PI; g.add(tip);
  // vastag, rövid ág a vége felé (lecsonkolt, ferdén levágott)
  {
    const bg = new THREE.CylinderGeometry(0.012, 0.018, 0.12, 10, 3); const bp = bg.attributes.position;
    for (let i = 0; i < bp.count; i++) { const t = (bp.getY(i) + 0.06) / 0.12; bp.setX(i, bp.getX(i) * (1 + Math.sin(t * 8) * 0.06)); }
    bg.computeVertexNormals();
    const br = new THREE.Mesh(bg, bark);
    const holder = new THREE.Group(); holder.position.set(0.013, 0.004, -0.58); holder.rotation.set(-0.85, 0, -1.1); g.add(holder);
    br.position.y = 0.055; holder.add(br);
    const end = new THREE.Mesh(new THREE.CircleGeometry(0.0125, 10), endM); end.position.y = 0.1155; end.rotation.x = -Math.PI / 2 + 0.25; holder.add(end);
    const knotRing = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.006, 6, 12), bark); knotRing.rotation.x = Math.PI / 2; knotRing.position.y = 0.004; holder.add(knotRing);
  }
  // kisebb kidudorodás a közepénél (begyógyult letört ág)
  {
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), bark); k.scale.set(1, 0.75, 1.5); k.position.set(-0.019, 0.006, -0.33); g.add(k);
    const kc = new THREE.Mesh(new THREE.CircleGeometry(0.008, 8), endM); kc.position.set(-0.031, 0.008, -0.33); kc.rotation.y = -Math.PI / 2; g.add(kc);
  }
  // rongy a markolaton
  const ragT = canvasTex(64, 32, (c) => { c.fillStyle = '#3a3128'; c.fillRect(0, 0, 64, 32); for (let x = 0; x < 64; x += 6) { c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x, 0, 2, 32); } c.fillStyle = 'rgba(100,10,10,0.5)'; c.fillRect(20, 6, 14, 10); });
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.034, 0.11, 12), new THREE.MeshLambertMaterial({ map: ragT })); grip.rotation.x = Math.PI / 2; grip.position.z = 0.03; g.add(grip);
  return g;
}function makeDynamite() {
  const g = new THREE.Group();
  const red = new THREE.MeshPhongMaterial({ color: 0xb3161a, shininess: 30, specular: 0x331111 }), tape = new THREE.MeshLambertMaterial({ color: 0x1e1e1e }), paper = new THREE.MeshLambertMaterial({ color: 0xd8cfb4 });
  for (const [x, y] of [[-0.022, -0.012], [0.022, -0.012], [0, 0.026]]) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.2, 12), red); s.rotation.x = -Math.PI / 2; s.position.set(x, y, -0.02); g.add(s);
    for (const e of [-1, 1]) { const c = new THREE.Mesh(new THREE.CircleGeometry(0.021, 12), paper); c.position.set(x, y, -0.02 + e * 0.1005); if (e < 0) c.rotation.y = Math.PI; g.add(c); }
  }
  for (const z of [-0.075, 0.035]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.086, 0.024), tape); b.position.set(0, 0.004, z); g.add(b); }
  // felirat
  const c = document.createElement('canvas'); c.width = 128; c.height = 32; const x = c.getContext('2d');
  x.fillStyle = '#b3161a'; x.fillRect(0, 0, 128, 32); x.fillStyle = '#f2e6c8'; x.font = 'bold 20px monospace'; x.textAlign = 'center'; x.fillText('TNT', 64, 23);
  const lt = new THREE.CanvasTexture(c); lt.colorSpace = THREE.SRGBColorSpace;
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.0125), new THREE.MeshLambertMaterial({ map: lt })); lab.position.set(0, 0.0475, -0.02); lab.rotation.set(-Math.PI / 2, 0, Math.PI / 2); g.add(lab);
  // kanóc (a vége felől ég)
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.026, -0.12), new THREE.Vector3(0.012, 0.045, -0.15), new THREE.Vector3(-0.01, 0.075, -0.17), new THREE.Vector3(0.006, 0.1, -0.16)]);
  const fuse = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.0035, 5), new THREE.MeshLambertMaterial({ color: 0x8a7a5a })); fuse.name = 'fuse'; g.add(fuse);
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb040 })); spark.name = 'spark'; spark.visible = false; spark.position.copy(curve.getPoint(1)); g.add(spark);
  g.userData.curve = curve;
  return g;
}
function makeGreenPill() {
  const g = new THREE.Group();
  const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.07, 6, 14), new THREE.MeshPhongMaterial({ color: 0x2fd04a, emissive: 0x0c4a14, shininess: 110, specular: 0xccffcc }));
  a.rotation.x = Math.PI / 2; g.add(a);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.0178, 0.0178, 0.04, 14), new THREE.MeshPhongMaterial({ color: 0xa8ff9a, emissive: 0x206a20, shininess: 110 }));
  b.rotation.x = Math.PI / 2; b.position.z = -0.022; g.add(b);
  return g;
}
function makeSword() {
  const g = new THREE.Group();
  const steel = new THREE.MeshPhongMaterial({ color: 0xbfc5cd, shininess: 160, specular: 0xffffff }), leather = new THREE.MeshLambertMaterial({ color: 0x2a1c14 }), gold = new THREE.MeshPhongMaterial({ color: 0x7a5c24, shininess: 90, specular: 0x886633 });
  const sh = new THREE.Shape(); sh.moveTo(-0.024, 0); sh.lineTo(0.024, 0); sh.lineTo(0.02, 0.74); sh.lineTo(0, 0.83); sh.lineTo(-0.02, 0.74); sh.closePath();
  const bg = new THREE.ExtrudeGeometry(sh, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.004, bevelSegments: 1 });
  bg.translate(0, 0, -0.002); bg.rotateX(-Math.PI / 2); bg.rotateZ(Math.PI / 2);
  const blade = new THREE.Mesh(bg, steel); blade.position.z = -0.1; g.add(blade);
  const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.0085, 0.008, 0.55), new THREE.MeshPhongMaterial({ color: 0x6d737b, shininess: 80 })); fuller.position.z = -0.42; g.add(fuller);
  // rászáradt vér a penge végén
  const bm = new THREE.MeshPhongMaterial({ color: 0x4a0507, shininess: 60 });
  for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.008 + Math.random() * 0.006, 5, 4), bm); s.scale.set(0.9, 1, 2.2); s.position.set((Math.random() < 0.5 ? -1 : 1) * 0.0045, (Math.random() - 0.5) * 0.03, -0.65 - Math.random() * 0.22); g.add(s); }
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.022), gold); guard.position.z = -0.095; g.add(guard);
  for (const e of [-1, 1]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), gold); k.position.set(0, e * 0.09, -0.095); g.add(k); }
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.017, 0.15, 10), leather); grip.rotation.x = Math.PI / 2; grip.position.z = -0.015; g.add(grip);
  for (let i = 0; i < 5; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.0168, 0.0025, 4, 12), leather); r.position.z = -0.075 + i * 0.03; g.add(r); }
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), gold); pom.position.z = 0.07; g.add(pom);
  return g;
}
// ============================================================
//  (v50) SÖRÉTES PUSKA (pumpás): 4 töltény, minden lövés előtt fel kell húzni (a pumpát hátra-előre)
//   VR: a másik kezeddel fogd meg alul a pumpát (MARKOLAT), húzd hátra és told vissza -> felhúzva; RAVASZ = lövés.
//       Két kézzel fogva oda céloz, amerre a két kezed mutat.
//   PC: V = felhúzás, BAL KLIKK = lövés.
//   Közelről (3,5 m-en belül) a játékost (majom / NPC) egy lövéssel szétrobbantja, messziről 4 lövés kell.
//   Szörny: közelről 4 lövés, messziről 8.
// ============================================================
const SG_AMMO = 4, SG_PUMP_BACK = 0.085, SG_CLOSE = 3.5, SG_PELLETS = 9, SG_SPREAD = 0.065;
const SG_HITS_CLOSE = { p: 1, m: 4 }, SG_HITS_FAR = { p: 4, m: 8 };
const SG_MUZZLE = new THREE.Vector3(0, 0.086, -0.825);
const SG_FOREND = new THREE.Vector3(0, 0.056, -0.42);     // a pumpa közepe (a kéz ide nyúl)
const SG_PUMP_Z = -0.37;                                    // a pumpa helye (a belső csoportban)
// (v51) részletes pumpás puska (a fotó alapján): erezett dió tus pisztolymarkolattal és recézéssel, gumi tustalp,
//  kékes fényű fekete tok csapokkal / biztosítóval / töltőnyílással, vékonyodó cső torkolattal + célgömbbel,
//  tár cső kupakkal, cső bilincs szíj forgóval, bordázott fa pumpa (hátrahúzható)
let _sgMat = null;
function sgMats() {
  if (_sgMat) return _sgMat;
  const woodDraw = (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ab6731'); gr.addColorStop(0.45, '#8f5023'); gr.addColorStop(1, '#a35e2b');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 110; i++) {
      const y0 = Math.random() * h, amp = 1 + Math.random() * 6, fr = 0.003 + Math.random() * 0.012, ph = Math.random() * 6;
      g.strokeStyle = Math.random() < 0.68 ? `rgba(52,20,5,${0.12 + Math.random() * 0.38})` : `rgba(196,116,58,${0.08 + Math.random() * 0.22})`;
      g.lineWidth = 0.6 + Math.random() * 2.4; g.beginPath();
      for (let x = 0; x <= w; x += 8) { const y = y0 + Math.sin(x * fr + ph) * amp + Math.sin(x * fr * 3.1 + ph * 2) * amp * 0.3; if (x) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
    }
    for (let i = 0; i < 1800; i++) { g.fillStyle = `rgba(38,14,3,${Math.random() * 0.3})`; g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 5, 1); }
  };
  const woodT = canvasTex(512, 256, woodDraw); woodT.repeat.set(2.4, 2.4); woodT.anisotropy = 4;
  const woodV = woodT.clone(); woodV.center.set(0.5, 0.5); woodV.rotation = Math.PI / 2; woodV.repeat.set(1, 1.5); woodV.needsUpdate = true;
  const chk = canvasTex(128, 160, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.save(); g.beginPath(); g.ellipse(w / 2, h / 2, w / 2 - 6, h / 2 - 6, 0, 0, Math.PI * 2); g.clip();
    g.strokeStyle = 'rgba(34,13,3,0.55)'; g.lineWidth = 1.6;
    for (let k = -h; k < w + h; k += 7) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h * 0.6, h); g.stroke(); g.beginPath(); g.moveTo(k, h); g.lineTo(k + h * 0.6, 0); g.stroke(); }
    g.restore(); g.strokeStyle = 'rgba(34,13,3,0.95)'; g.lineWidth = 3; g.beginPath(); g.ellipse(w / 2, h / 2, w / 2 - 6, h / 2 - 6, 0, 0, Math.PI * 2); g.stroke();
  });
  _sgMat = {
    wood: new THREE.MeshPhongMaterial({ map: woodT, color: 0xffffff, shininess: 75, specular: 0x3c2412 }),
    woodV: new THREE.MeshPhongMaterial({ map: woodV, color: 0xffffff, shininess: 70, specular: 0x3c2412 }),
    chk: new THREE.MeshPhongMaterial({ map: chk, transparent: true, depthWrite: false, shininess: 10, polygonOffset: true, polygonOffsetFactor: -2 }),
    blued: new THREE.MeshPhongMaterial({ color: 0x1a1c20, shininess: 120, specular: 0x8f96a3 }),
    matte: new THREE.MeshPhongMaterial({ color: 0x0c0c0e, shininess: 25, specular: 0x222222 }),
    steel: new THREE.MeshPhongMaterial({ color: 0x5c6068, shininess: 110, specular: 0xaaaaaa }),
    rubber: new THREE.MeshLambertMaterial({ color: 0x121212 }),
    brass: new THREE.MeshPhongMaterial({ color: 0xd6bd72, shininess: 100, specular: 0xffeebb }),
    bore: new THREE.MeshBasicMaterial({ color: 0x030303 }),
  };
  return _sgMat;
}
function makeShotgun(at = 0) {
  const g = new THREE.Group(), d = new THREE.Group(); d.position.set(0, 0.01, -0.05); g.add(d);   // a kéz (origó) a pisztolymarkolaton
  const M0_ = sgMats(), cS_ = E8.AT.stock(at), cB_ = E8.AT.barrel(at), cW_ = E8.AT.wood(at);      // (v68) színes alkatrészek
  const Mt = { ...M0_, wood: cS_ ? E8.woodCol(cS_) : M0_.wood, woodV: cW_ ? E8.woodCol(cW_) : M0_.woodV, bar: cB_ ? E8.metalCol(cB_) : M0_.blued };
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, par = d) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); par.add(m); return m; };
  const H = Math.PI / 2;
  // oldalnézeti alakzatból (z hátra, y fel) x irányban vastagított test
  const extr = (sh, depth, bev, seg = 14) => { const e = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: seg }); e.translate(0, 0, -depth / 2); e.rotateY(-H); return e; };

  // ---- TOK (receiver): lekerekített elejű, kékes fényű acél ----
  const rs = new THREE.Shape();
  rs.moveTo(0.004, 0.089); rs.lineTo(-0.198, 0.089); rs.quadraticCurveTo(-0.212, 0.089, -0.212, 0.075);
  rs.lineTo(-0.212, 0.038); rs.quadraticCurveTo(-0.212, 0.027, -0.2, 0.027); rs.lineTo(0.004, 0.027); rs.closePath();
  add(extr(rs, 0.031, 0.0035, 8), Mt.blued, 0, 0, 0);
  add(new THREE.BoxGeometry(0.012, 0.0022, 0.2), Mt.matte, 0, 0.0928, -0.104);                       // matt csík a tetején
  for (const s of [-1, 1]) {
    for (const z of [-0.028, -0.188]) add(new THREE.CylinderGeometry(0.0038, 0.0038, 0.0016, 12), Mt.steel, s * 0.0196, 0.039, z, 0, 0, H);   // csapok
    add(new THREE.CylinderGeometry(0.0026, 0.0026, 0.0016, 10), Mt.steel, s * 0.0196, 0.076, -0.02, 0, 0, H);
  }
  add(new THREE.BoxGeometry(0.024, 0.0025, 0.105), Mt.bore, 0, 0.0262, -0.145);                     // töltő / kivető nyílás alul
  add(new THREE.CylinderGeometry(0.0042, 0.0042, 0.045, 10), Mt.matte, 0, 0.021, -0.083, 0, 0, H);   // keresztcsapos biztosító
  // ---- SÁTOR + ELSÜTŐ ----
  const tg = new THREE.TorusGeometry(0.023, 0.0036, 8, 22, Math.PI); tg.scale(1.3, 1.25, 1);
  add(tg, Mt.blued, 0, 0.027, -0.045, 0, H, Math.PI);
  add(new THREE.BoxGeometry(0.008, 0.004, 0.064), Mt.blued, 0, 0.026, -0.045);
  add(new THREE.BoxGeometry(0.0055, 0.016, 0.0055), Mt.steel, 0, 0.017, -0.043, 0.28);
  add(new THREE.BoxGeometry(0.0055, 0.009, 0.0055), Mt.steel, 0, 0.007, -0.039, -0.25);
  // ---- CSŐ: vékonyodó, torkolat, célgömb ----
  add(new THREE.CylinderGeometry(0.0119, 0.0107, 0.565, 22), Mt.bar, 0, 0.076, -0.4925, H);
  add(new THREE.CylinderGeometry(0.0136, 0.0136, 0.018, 22), Mt.bar, 0, 0.076, -0.219, H);
  add(new THREE.CylinderGeometry(0.0072, 0.0072, 0.004, 16), Mt.bore, 0, 0.076, -0.7755, H);
  add(new THREE.TorusGeometry(0.0091, 0.0014, 6, 22), Mt.steel, 0, 0.076, -0.7755);
  add(new THREE.SphereGeometry(0.0034, 10, 8), Mt.brass, 0, 0.0893, -0.764);
  // ---- TÁR CSŐ + kupak (recézett) ----
  add(new THREE.CylinderGeometry(0.0112, 0.0112, 0.32, 18), Mt.blued, 0, 0.046, -0.372, H);
  add(new THREE.CylinderGeometry(0.0123, 0.0123, 0.024, 18), Mt.blued, 0, 0.046, -0.544, H);
  add(new THREE.SphereGeometry(0.0123, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), Mt.blued, 0, 0.046, -0.556, -H);
  for (const z of [-0.536, -0.543, -0.55]) add(new THREE.TorusGeometry(0.0124, 0.0011, 5, 18), Mt.matte, 0, 0.046, z);
  // cső bilincs (a cső és a tár között) + szíj forgó
  add(new THREE.BoxGeometry(0.02, 0.034, 0.016), Mt.blued, 0, 0.061, -0.515);
  add(new THREE.CylinderGeometry(0.0035, 0.0035, 0.026, 8), Mt.steel, 0, 0.061, -0.515, 0, 0, H);
  add(new THREE.BoxGeometry(0.006, 0.01, 0.008), Mt.blued, 0, 0.032, -0.515);
  add(new THREE.TorusGeometry(0.0085, 0.0016, 6, 16), Mt.steel, 0, 0.02, -0.515, 0, H, 0);
  // ---- TUS: pisztolymarkolatos dió tus (hátrafelé szélesedik) ----
  // a fotó szerint: a tok mögött a csukló lefelé ível, lapos fésű (kis orral), magas tusvég, egyenes has, kerek pisztolymarkolat;
  //  a körvonal 9 mm-rel beljebb van, mert a nagy lekerekítés (bevel) ennyivel kifelé nő -> kerek keresztmetszet
  const sh = new THREE.Shape();
  sh.moveTo(0.004, 0.079); sh.lineTo(0.13, 0.04);                                    // a nyak teteje: egyenes
  sh.quadraticCurveTo(0.142, 0.0375, 0.16, 0.037);                                    // fésű orra
  sh.lineTo(0.37, 0.035); sh.quadraticCurveTo(0.376, 0.035, 0.377, 0.029);           // lapos fésű a sarokig
  sh.lineTo(0.38, -0.106); sh.quadraticCurveTo(0.38, -0.113, 0.372, -0.111);         // tusvég (tustalp felé), orr
  sh.lineTo(0.15, -0.026);                                                            // egyenes has
  // (v51) FOGÓ NYAK a fotó szerint: rövid, EGYENES, ferde rész a tok mögött (itt fogod), a végén egy KIS kiemelkedés, utána a tus
  // (v51) a tok mögött HOSSZÚKÁS, VÉKONY fogórész (itt fogod), a VÉGÉN egy kis kiálló rész lefelé, utána a tus
  sh.quadraticCurveTo(0.136, -0.024, 0.13, -0.036);                                   // a has vége: kis behúzás
  sh.quadraticCurveTo(0.124, -0.052, 0.11, -0.054);                                   // a kiálló rész hátulja
  sh.quadraticCurveTo(0.096, -0.056, 0.09, -0.044);                                   // a kiálló rész kerek alja
  sh.quadraticCurveTo(0.084, -0.026, 0.07, -0.004);                                   // fel a vékony fogórész aljába
  sh.lineTo(0.02, 0.02);                                                              // a vékony fogórész alja: egyenes a sátorig
  sh.quadraticCurveTo(0.01, 0.026, 0.003, 0.034); sh.closePath();
  const sg = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.009, bevelSize: 0.009, bevelSegments: 5, curveSegments: 22 });
  sg.translate(0, 0, -0.006); sg.rotateY(-H);
  { const p = sg.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), f = 0.86 + 0.3 * Math.min(1, Math.max(0, (z - 0.05) / 0.32)); p.setX(i, p.getX(i) * f); } p.needsUpdate = true; sg.computeVertexNormals(); }
  add(sg, Mt.wood, 0, 0, 0);
  // gumi tustalp: a tusvég vonalát követi, ugyanúgy lekerekítve
  const bp = new THREE.Shape(); bp.moveTo(0.377, 0.029); bp.lineTo(0.393, 0.029); bp.lineTo(0.396, -0.106); bp.lineTo(0.38, -0.106); bp.closePath();
  const bg = new THREE.ExtrudeGeometry(bp, { depth: 0.0145, bevelEnabled: true, bevelThickness: 0.009, bevelSize: 0.009, bevelSegments: 4, curveSegments: 4 });
  bg.translate(0, 0, -0.00725); bg.rotateY(-H); add(bg, Mt.rubber, 0, 0, 0);
  add(new THREE.BoxGeometry(0.0335, 0.152, 0.0012), new THREE.MeshLambertMaterial({ color: 0x3a3a3a }), 0, -0.0385, 0.3865, -0.022);   // vékony határvonal fa / gumi között
  const gc = new THREE.CylinderGeometry(0.012, 0.012, 0.004, 20); gc.scale(0.8, 1, 1.35);
  add(new THREE.CylinderGeometry(0.0038, 0.0038, 0.012, 8), Mt.steel, 0, -0.092, 0.3, 0.36);      // szíj csap a tus alján
  // recézés mindkét oldalon a markolaton
  for (const s of [-1, 1]) { const gp = new THREE.Group(); gp.position.set(s * 0.0142, 0.032, 0.062); gp.rotation.x = -1.25; d.add(gp); add(new THREE.PlaneGeometry(0.032, 0.074), Mt.chk, 0, 0, 0, 0, s * H, 0, gp); }
  // ---- PUMPA: bordázott fa előagy (ezt húzod hátra) ----
  const pump = new THREE.Group(); pump.name = 'pump'; pump.position.set(0, 0.046, SG_PUMP_Z); d.add(pump);
  const pts = [[0.0105, -0.088], [0.0165, -0.0875], [0.0196, -0.083], [0.0205, -0.075]].map(([r, y]) => new THREE.Vector2(r, y));
  for (let i = 0; i < 11; i++) { const yc = -0.064 + i * 0.0128; for (const [r, dy] of [[0.0205, -0.0028], [0.0182, -0.0017], [0.0182, 0.0017], [0.0205, 0.0028]]) pts.push(new THREE.Vector2(r, yc + dy)); }
  for (const [r, y] of [[0.0205, 0.075], [0.0196, 0.083], [0.0165, 0.0875], [0.0105, 0.088]]) pts.push(new THREE.Vector2(r, y));
  const fe = new THREE.LatheGeometry(pts, 26); fe.rotateX(H); fe.scale(0.9, 1, 1);
  add(fe, Mt.woodV, 0, 0, 0, 0, 0, 0, pump);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.003, 0.005, 0.17), Mt.steel, s * 0.0135, 0.012, 0.17, 0, 0, 0, pump);   // működtető rudak
  return g;
}
const _sgA = new THREE.Vector3(), _sgB = new THREE.Vector3(), _sgC = new THREE.Vector3(), _sgM = new THREE.Matrix4(), _sgQ = new THREE.Quaternion();
const _sgCorr = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), SG_FOREND.clone().normalize()).invert();
const _sgCorrMz = new THREE.Quaternion();   // (v56) PC: a puska egyenesen a célpont felé (a cső a markolat fölött van, ez elhanyagolható)
// két kézzel fogva: a markolattól a pumpát fogó kéz felé céloz (a felfelé irány a fő kéz sugarából)
function sgTwoHandQuat(h, it, out) {
  const s = it.sup;
  h.ray.updateWorldMatrix(true, false); h.ray.getWorldQuaternion(_sgQ);
  _sgC.set(0, 1, 0).applyQuaternion(_sgQ);
  if (s.vis.distanceTo(h.vis) < 0.08 || it.supM === 'bolt') return out.copy(_sgQ);      // (v68) a puska zárját húzod: a fő kezed céloz
  _sgM.lookAt(h.vis, s.vis, _sgC);
  return out.setFromRotationMatrix(_sgM).multiply(it.k === 'rifle' ? _rfCorr : _sgCorr);
}
const _rfCorr = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), E8.RF.fore.clone().normalize()).invert();
function sgFreeSup(it) { if (it && it.sup) { it.supM = null; it.sup.sup = null; it.sup.busy = false; it.sup = null; it.pumpBack = false; } }
function sgChamber(it) { if (!it.ch && it.ammo > 0) { it.ammo--; it.ch = true; } }
// a másik kéz megfogja a pumpát (VR)
function trySupport(h) {
  if (desk.on || !h.gripDown || !itemFree(h)) return false;
  const P = hands.find(x => x !== h && x.item && isLongK(x.item.k) && !x.item.sup && !x.item.pumpHold);
  if (!P) return false;
  if (P.item.k === 'rifle') {          // (v68) a zár fekete gömbje VAGY az előagy (amelyik közelebb van)
    const db = _sgA.copy(E8.RF.bolt).applyMatrix4(P.item.m.matrixWorld).distanceTo(h.vis), df = _sgA.copy(E8.RF.fore).applyMatrix4(P.item.m.matrixWorld).distanceTo(h.vis);
    if (db > 0.15 && df > 0.2) return false; P.item.supM = db <= 0.15 && db <= df + 0.04 ? 'bolt' : 'fore';
  } else {
  _sgA.copy(SG_FOREND); _sgA.z += 0; _sgA.applyMatrix4(P.item.m.matrixWorld);
  if (h.vis.distanceTo(_sgA) > 0.17) return false; }
  h.sup = P; h.busy = true; h.touching = false; P.item.sup = h; P.item.supRef = null; P.item.pumpBack = false;
  haptic(h, 0.6, 40); beep(420, 0.04, 0.03, 'square');
  return true;
}
function deskPump() {
  const h = hands.find(x => x.item && isLongK(x.item.k)); if (!h || me.dead) return false;
  const it = h.item; if (it.pumpT == null) { it.pumpT = 0; it.pumpSnd = false; }
  return true;
}
// (v74) PC-n a puska magától felhúzódik
function deskAutoPump(it) { if (desk.on && !it.ch && it.pumpT == null && it.cool <= 0 && (it.ammo | 0) > 0) { it.pumpT = 0; it.pumpSnd = false; } }
function updateShotgun(h, it, dt) {
  if (!it.pumpM) it.pumpM = it.m.getObjectByName('pump');
  let off = 0; deskAutoPump(it);
  if (it.pumpT != null) {                              // PC: V = felhúzás (animáció)
    it.pumpT += dt; const k = it.pumpT / 0.5; off = SG_PUMP_BACK * Math.sin(Math.min(1, k) * Math.PI);
    if (k >= 0.45 && !it.pumpEj) { it.pumpEj = true; gunEject(it); }
    if (!it.pumpSnd) { it.pumpSnd = true; if (!playSound('sgPump', it.m.position, 1.3)) { beep(700, 0.04, 0.05, 'square'); beep(500, 0.05, 0.05, 'square'); } }
    if (k >= 1) { it.pumpT = null; it.pumpEj = false; sgChamber(it); }
  } else if (it.sup) {                                 // VR: a másik kéz hátra-előre húzza a pumpát
    const s = it.sup;
    _sgA.set(0, 0, -1).applyQuaternion(it.m.quaternion);
    const along = _sgB.subVectors(s.vis, h.vis).dot(_sgA);
    if (it.supRef == null || along > it.supRef) it.supRef = along;
    off = Math.max(0, Math.min(SG_PUMP_BACK, it.supRef - along));
    if (!it.pumpBack && off > SG_PUMP_BACK * 0.7) { it.pumpBack = true; gunEject(it); haptic(s, 0.7, 45); if (!playSound('sgPump', it.m.position, 1.3)) beep(700, 0.04, 0.05, 'square'); }
    else if (it.pumpBack && off < SG_PUMP_BACK * 0.25) { it.pumpBack = false; sgChamber(it); haptic(s, 0.9, 55); haptic(h, 0.5, 40); }
  } else if (it.pumpHold && !desk.on) {               // (v57) EGY KÉZZEL a pumpánál fogva: a tust a padlónak / falnak nyomva a pumpa hátracsúszik, elhúzva előre -> betölt
    off = it.pumpOff || 0;
    if (!it.pumpBack && off > SG_PUMP_BACK * 0.7) { it.pumpBack = true; gunEject(it); haptic(h, 0.8, 45); if (!playSound('sgPump', it.m.position, 1.3)) beep(700, 0.04, 0.05, 'square'); }
    else if (it.pumpBack && off < SG_PUMP_BACK * 0.25) { it.pumpBack = false; sgChamber(it); haptic(h, 0.9, 55); }
  }
  if (it.pumpM) it.pumpM.position.z = SG_PUMP_Z + off;
  it.pumpVis = off;   // (v58) a többieknek is elküldjük
  if (h.trigDown && it.cool <= 0 && it.pumpHold) { it.cool = 0.4; beep(300, 0.04, 0.03, 'square'); haptic(h, 0.15, 20); }   // (v58) a pumpánál fogva nem lehet lőni: fogd meg a markolatnál
  else if (h.trigDown && it.cool <= 0) {
    if (it.ch && !it.pumpBack && it.pumpT == null) { it.ch = false; it.spent = true; it.cool = 0.35; fireShotgun(h, it); }
    else { it.cool = 0.25; playSound('dry', it.m.position, 0.8); haptic(h, 0.2, 20); }   // nincs felhúzva / üres: csak kattan
  }
}
// (v68) HUNTING RIFLE: minden lövés után újra kell tölteni: a zár karját (fekete gömb) hátrahúzod (kirepül a hüvely), aztán előre tolod.
//   VR: a másik kezeddel (MARKOLAT) fogd meg a gömböt; ha az előagyat fogod, két kézzel célzol. PC: V.
function updateRifle(h, it, dt) {
  if (!it.boltM) it.boltM = it.m.getObjectByName('bolt');
  deskAutoPump(it); const B = E8.RF.back; let off = 0, lift = 0;
  const snd = k => playSound(k ? 'boltB' : 'boltF', it.m.position, 1.2);      // (v70) a zár saját hangja: hátra / előre
  if (it.pumpT != null) {
    it.pumpT += dt; const k = it.pumpT / 0.75; lift = Math.min(1, k * 6, (1 - k) * 6); off = B * Math.max(0, Math.min(1, (k - 0.15) / 0.25, (0.87 - k) / 0.25));
    if (!it.pumpSnd) { it.pumpSnd = true; snd(1); }
    if (k >= 0.35 && !it.pumpEj) { it.pumpEj = true; gunEject(it); }
    if (k >= 0.62 && !it.pumpS2) { it.pumpS2 = true; snd(0); }
    if (k >= 1) { it.pumpT = null; it.pumpEj = it.pumpSnd = it.pumpS2 = false; sgChamber(it); }
  } else if (it.sup && it.supM === 'bolt') {
    const s = it.sup; _sgA.set(0, 0, -1).applyQuaternion(it.m.quaternion);
    const along = _sgB.subVectors(s.vis, h.vis).dot(_sgA); if (it.supRef == null || along > it.supRef) it.supRef = along;
    off = Math.max(0, Math.min(B, it.supRef - along)); lift = 1;
    if (!it.pumpBack && off > B * 0.72) { it.pumpBack = true; gunEject(it); haptic(s, 0.8, 45); snd(1); }
    else if (it.pumpBack && off < B * 0.25) { it.pumpBack = false; sgChamber(it); haptic(s, 1, 55); haptic(h, 0.5, 40); snd(0); }
  } else it.pumpBack = false;
  if (it.boltM) { it.boltM.position.z = off; it.boltM.rotation.z = lift * 1.05; }
  it.pumpVis = off;
  if (h.trigDown && it.cool <= 0) {
    if (it.ch && off < 0.005 && it.pumpT == null) { it.ch = false; it.spent = true; it.cool = 0.4; fireItemGun(h, it); if (it.sup) haptic(it.sup, 1, 110); if (desk.on) deskShake = Math.max(deskShake, 0.26); }
    else { it.cool = 0.25; playSound('dry', it.m.position, 0.8); haptic(h, 0.2, 20); }
  }
}
// (v57) EGY KÉZZEL A PUMPÁNÁL FOGVA (VR): a kéz a pumpán van, a puska a kontroller irányába néz.
//  Ha a puska hátulja (tus / tok) falba / padlóba ütközik, a test nem mehet tovább -> a kezed (a pumpa) hátracsúszik rajta.
const SG_REAR_PTS = [new THREE.Vector3(0, 0.035, 0.34), new THREE.Vector3(0, -0.03, 0.345), new THREE.Vector3(0, -0.09, 0.345), new THREE.Vector3(0, 0.02, 0.12), new THREE.Vector3(0, 0.08, -0.02), new THREE.Vector3(0, 0.03, -0.04)];
const _phZ = new THREE.Vector3(), _phB = new THREE.Vector3(), _phP = new THREE.Vector3();
function sgPumpHoldPlace(h, it) {
  const q = it.m.quaternion, zW = _phZ.set(0, 0, 1).applyQuaternion(q), base = _phB.copy(SG_FOREND).applyQuaternion(q);
  const cs = nearColliders(collidersAt(h.vis), h.vis, 1.2);
  let off = 0;
  for (let s = 0; s <= 24; s++) {
    off = SG_PUMP_BACK * 1.15 * s / 24; let hit = false;
    for (const lp of SG_REAR_PTS) {
      _phP.copy(lp).applyQuaternion(q).sub(base).addScaledVector(zW, -off).add(h.vis);
      for (const b of cs) if (b.distanceToPoint(_phP) < 0.004) { hit = true; break; }
      if (hit) break;
    }
    if (!hit) break;
  }
  it.pumpOff = Math.min(SG_PUMP_BACK, off);
  it.m.position.copy(h.vis).sub(base).addScaledVector(zW, -off);   // a pumpa (a kezed) mindig a kezedben marad
}
// a kéz a földön fekvő puska pumpájához nyúlt? (akkor a pumpánál fogva veszi fel)
const _phF = new THREE.Vector3();
function sgForendNear(L, p) { return _phF.copy(SG_FOREND).applyMatrix4(L.m.matrixWorld).distanceTo(p); }
// (v56) SAND BOX: a fejedhez tartott fegyverrel magadat is fejbe lőheted (VR)
const _shH = new THREE.Vector3(), _shA = new THREE.Vector3(), _shB = new THREE.Vector3(), _shC = new THREE.Vector3();
function selfHeadShot(mz, d) {
  if (desk.on || me.dead || game.mine || (me.missing & 1) || !inSandArea(getHead(_shH)) || inSafe8(_shH)) return false;
  _shH.y -= 0.04;
  _shA.subVectors(_shH, mz); const along = _shA.dot(d);
  if (along < -0.03 || along > 0.5) return false;           // a cső a fejed felé néz (nem mellette előre)
  return _shA.addScaledVector(d, -along).length() < 0.12;
}
function fireShotgun(h, it) {
  const m = it.m; m.updateMatrixWorld(true);
  const mz = SG_MUZZLE.clone().applyMatrix4(m.matrixWorld);
  const o = desk.on ? getHead(new THREE.Vector3()) : mz.clone();
  const d0 = desk.on ? camera.getWorldDirection(new THREE.Vector3()) : new THREE.Vector3(0, 0, -1).applyQuaternion(m.quaternion);
  if (selfHeadShot(mz, d0)) {   // (v56) magadat lőtted fejbe: a fejed szétrobban
    emit({ e: 'sgShot', o: A3(mz), s: [[r3(d0.x), r3(d0.y), r3(d0.z), 0.15, 0]] });
    emit({ e: 'limb', to: myIdOr(), part: 'head', hs: 'none', nog: 1 });
    haptic(h, 1, 150); return;
  }
  const ux = new THREE.Vector3().crossVectors(d0, Math.abs(d0.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : _YAX).normalize(), uy = new THREE.Vector3().crossVectors(ux, d0);
  const L = 35, per = new Map(), segs = [];
  for (let i = 0; i < SG_PELLETS; i++) {
    const a = Math.random() * 6.2832, r = SG_SPREAD * Math.sqrt(Math.random());
    const d = d0.clone().addScaledVector(ux, Math.cos(a) * r).addScaledVector(uy, Math.sin(a) * r).normalize();
    const end = o.clone().addScaledVector(d, L);
    let tBest = 1, target = null, head = false;
    for (const b of colliders) { const hit = segBox(o, end, b, 0.004); if (hit && !hit.inside && hit.t < tBest) tBest = hit.t; }
    forEachTarget((id, av) => { const ss = av.bodySpheres(); for (let j = 0; j < ss.length; j++) { const t = segSphere(o, end, ss[j].c, ss[j].r); if (t >= 0 && t < tBest) { tBest = t; target = id; head = j === 0 && !(av.missing & 1); } } });
    const hp = o.clone().addScaledVector(d, L * tBest);
    const sd = hp.clone().sub(mz), sl = sd.length(); sd.divideScalar(Math.max(sl, 1e-4));
    segs.push([r3(sd.x), r3(sd.y), r3(sd.z), r3(sl), target ? 0 : 1]);
    if (target) { let e = per.get(target); if (!e) per.set(target, e = { n: 0, dist: Infinity, head: false, p: hp, d }); e.n++; e.head = e.head || head; e.dist = Math.min(e.dist, L * tBest); }
  }
  const bst = E8.AT.boost(it.at | 0) ? BOOST_X : 1;
  emit({ e: 'sgShot', o: A3(mz), s: segs, sl: E8.AT.sil(it.at | 0) ? 1 : 0 }); bdShot(o, d0);
  for (const [id, e] of per) {
    const close = e.dist <= SG_CLOSE * (bst > 1 ? 1.3 : 1), mon = isMonsterId(id);
    if (!mon && close && e.n >= 2) { sgBlowUp(id, e.d); continue; }      // közelről: egy lövés, szétrobban
    const hits = close ? SG_HITS_CLOSE : SG_HITS_FAR;
    emit({ e: 'hit', to: id, k: 's', p: A3(e.p), dm: gunDmg(id, false, mon ? hits : SG_HITS_FAR, bst * (close ? 1 : Math.min(1, e.n / 3))), s: Math.floor(Math.random() * 1000) });
  }
  haptic(h, 1, 150); if (it.sup) haptic(it.sup, 1, 130);
  if (desk.on) deskShake = Math.max(deskShake, 0.32);
}
function sgBlowUp(id, d) {
  const v = d.clone().setY(0); if (v.lengthSq() < 1e-4) v.set(0, 0, -1); v.normalize().multiplyScalar(8); v.y = 3;
  const n = npcById(id);
  if (n) emit({ e: 'npcDie', i: n.i, c: 'tear', v: A3(v) });
  else emit({ e: 'sgKill', to: id, v: A3(v) });
}
function onSgKill(ev) {
  const av = targetAvatar(ev.to);
  if (av) { const ss = av.bodySpheres(); const c = ss.length > 1 ? ss[1].c : ss[0].c; bloodBurst(c, 60, 3.2); _sd.set(0, 1, 0); bloodJet(c, _sd, 40, 2.6, 0.6); }
  if (ev.to === myIdOr() && !me.dead) { vel.copy(V3(ev.v)); dieMe('tear'); }
}
function onSgShot(ev) {
  const segs = Array.isArray(ev.s) ? ev.s : [];
  for (let i = 0; i < segs.length; i++) { const s = segs[i]; onItemShot({ o: ev.o, d: [s[0], s[1], s[2]], l: s[3], w: s[4], q: 1, nf: i > 0 ? 1 : 0, sl: ev.sl }); }
  const o = V3(ev.o); if (ev.sl) { playSound('silShot', o, 1.1); return; }      // (v68) hangtompító
  // nagy torkolattűz (v59: lángnyelvek, csillag, szikrák, füst)
  { const sd = segs.length ? V3([segs[0][0], segs[0][1], segs[0][2]]).normalize() : new THREE.Vector3(0, 0, -1); fxFlash(_ia.copy(o).addScaledVector(sd, 0.15), 0xffb050, 11, 1.4, 0.14); muzzleFx(o, sd, true); }
  if (!playSound('sgShot', o, 2.8)) { beep(90, 0.3, 0.16, 'sawtooth'); beep(50, 0.5, 0.14, 'square'); }
  { getHead(_ib); const dd = _ib.distanceTo(o); if (desk.on && ev.from !== myIdOr()) deskShake = Math.max(deskShake, Math.max(0, 0.25 - dd / 40)); }
}
// ---- (v50) HÁT TARTÓ: a puska és a kard a HÁTADRA kerül (a valódi tárgy, a töltényekkel együtt) ----
//  VR: X (vagy engedd el a válladnál / a hátad mögött) = a hátadra teszed; a hátadról a MARKOLATTAL veszed le (nyúlj hátra a vállad fölött).
//  PC: Y = a hátadra teszi; üres kézzel Y = leveszi (ha mindkettő ott van, felváltva).
const BACK_KEYS = ['shotgun', 'rifle'];   // (v68: rifle) (v56) a kard már nem kerülhet a hátadra
const BACK_SLOT = { rifle: { o: [-0.06, -0.12, 0.035], d: [0.42, 0.91, 0] }, shotgun: { o: [0.06, -0.12, 0.03], d: [-0.42, 0.91, 0] }, sword: { o: [-0.08, 0.3, 0.022], d: [0.36, -0.93, 0] } };   // (v51) laposan a háton   // o: jobbra, a gerinc mentén fel, kifelé a hátból
const BACK_LEN = { rifle: [-0.86, 0.36], shotgun: [-0.81, 0.38], sword: [-0.9, 0.08] };   // a tárgy hossza a saját -Z tengelye mentén (a levételhez)
me.back = {}; me.backLast = null;
const _bkRay = new THREE.Raycaster(); _bkRay.layers.enableAll(); _bkRay.camera = camera;      /* (v74) a fejlámpa fénye sprite: kamera nélkül hibát dobott */
const _bkR = new THREE.Vector3(), _bkB = new THREE.Vector3(), _bkU = new THREE.Vector3(), _bkL = new THREE.Vector3(), _bkD = new THREE.Vector3(), _bkX = new THREE.Vector3(), _bkY = new THREE.Vector3(), _bkZ = new THREE.Vector3(), _bkM = new THREE.Matrix4(), _bkC = new THREE.Vector3(), _bkF = new THREE.Vector3();
// a hát kerete a karakter gerincéből: _bkC = a hát felszíne, _bkU = a gerinc iránya (fej felé), _bkB = kifelé a hátból, _bkR = jobbra
function backFrame(av, headP, f) {
  const ss = av ? av.bodySpheres() : null;
  if (ss && ss.length >= 3) {
    const up = ss[1].c, lo = ss[ss.length - 1].c;
    _bkU.subVectors(up, lo); if (_bkU.lengthSq() < 1e-6) _bkU.set(0, 1, 0); _bkU.normalize();
    _bkB.set(-f.x, 0.6, -f.z).addScaledVector(_bkU, -_bkB.dot(_bkU)); if (_bkB.lengthSq() < 1e-6) _bkB.set(-f.x, 0, -f.z); _bkB.normalize();
    _bkC.lerpVectors(lo, up, 0.6);
    // (v51) a hát VALÓDI felszíne: egyszer megmérjük (sugár a hát mögül a test felé), így a tárgy pont a háton fekszik, nem lebeg
    if (av._bkDepth == null || av._bkDepthR !== ss[1].r) {
      _bkRay.set(_bkX.copy(_bkC).addScaledVector(_bkB, 1.2), _bkY.copy(_bkB).negate());
      const hs = _bkRay.intersectObject(av.root, true);
      av._bkDepth = hs.length ? Math.max(0, Math.min(ss[1].r * 1.2, 1.2 - hs[0].distance)) : ss[1].r * 0.3; av._bkDepthR = ss[1].r;
    }
    _bkC.addScaledVector(_bkB, av._bkDepth);
  } else {
    _bkU.set(0, 1, 0); _bkB.set(-f.x, 0, -f.z); _bkC.copy(headP); _bkC.y -= 0.36; _bkC.addScaledVector(_bkB, 0.18);
  }
  _bkR.crossVectors(_bkU, _bkB).normalize();
}
function placeBack(m, k) {
  const s = BACK_SLOT[k];
  m.position.copy(_bkC).addScaledVector(_bkR, s.o[0]).addScaledVector(_bkU, s.o[1]).addScaledVector(_bkB, s.o[2]);
  _bkD.set(0, 0, 0).addScaledVector(_bkR, s.d[0]).addScaledVector(_bkU, s.d[1]).addScaledVector(_bkB, s.d[2]).normalize();
  // (v51) a tárgy OLDALA fekszik a háton (x tengely = kifelé a hátból), nem a teteje áll el
  _bkZ.copy(_bkD).negate(); _bkX.copy(_bkB).addScaledVector(_bkZ, -_bkB.dot(_bkZ)).normalize(); _bkY.crossVectors(_bkZ, _bkX);
  _bkM.makeBasis(_bkX, _bkY, _bkZ); m.quaternion.setFromRotationMatrix(_bkM); m.updateMatrixWorld(true);
}
function myBackFrame() {
  getHead(_bkL); camera.getWorldDirection(_bkF); _bkF.y = 0; if (_bkF.lengthSq() < 1e-6) _bkF.set(0, 0, -1); _bkF.normalize();
  backFrame(myMirrorAvatar, _bkL, _bkF);
}
function backStore(h) {
  const it = h.item; if (!it || !BACK_KEYS.includes(it.k)) return false;
  if (!it.real && (me.pack || (me.back[it.k] && me.back[it.k].real))) { beep(200, 0.08, 0.05, 'square'); if (!desk.on) dropItem(h, true); return false; }   // (v68) táska / igazi fegyver van ott
  sgFreeSup(it);
  h.item = null; h.busy = false; if (it.snd) { it.snd.stop(); it.snd = null; }
  if (it === me.holster) me.holster = null;
  const old = me.back[it.k]; if (old) scene.remove(old.m);
  if (it.pumpM) it.pumpM.position.z = SG_PUMP_Z;
  if (it.boltM) { it.boltM.position.z = 0; it.boltM.rotation.z = 0; }
  me.back[it.k] = { k: it.k, m: it.m, ammo: it.ammo | 0, ch: !!it.ch, at: it.at | 0, real: !!it.real }; me.backLast = it.k;
  haptic(h, 0.6, 50); beep(330, 0.06, 0.05, 'square'); beep(250, 0.07, 0.04, 'square');
  return true;
}
// (v51) a hátadról egy ÚJ PÉLDÁNY kerül a kezedbe (mint a csuklónál) – a hátadon MEGMARAD.
//  Leszedni csak a gombbal lehet: VR-ban X üres kézzel, PC-n Y üres kézzel.
function backDraw(h, k) {
  const b = me.back[k]; if (!b || !h || !itemFree(h)) return false;
  if (b.real) return ECO.draw(h, b);             // (v68) az igazi tárgyból csak egy van
  giveItem(h, k); h.item.cool = Math.max(h.item.cool, 0.2); me.backLast = k;
  haptic(h, 0.5, 40);
  return true;
}
function backRemoveAll() {
  const ks = Object.keys(me.back).filter(k => !me.back[k].real); if (!ks.length) return false;
  for (const k of ks) { scene.remove(me.back[k].m); delete me.back[k]; }
  beep(260, 0.06, 0.05, 'square');
  return true;
}
// a kéz a hátad mögött / a vállad fölött van (ide engedve a hátadra kerül)
function nearBack(h) {
  myBackFrame(); getHead(_ib);
  return h.vis.distanceTo(_bkC) < 0.55 && _bkD.subVectors(h.vis, _ib).dot(_bkF) < 0.08;
}
// (v51) KÖNNYŰ LEVÉTEL VR-ban: hátranyúlsz, megfogod -> a kezedben van. A tárgy közelében (28 cm) vagy bárhol a hátad mögött / a vállad fölött.
function tryBackDraw(h) {
  let best = null, bd = Infinity;
  for (const k of BACK_KEYS) {
    const b = me.back[k]; if (!b) continue;
    const [z0, z1] = BACK_LEN[k];
    _bkX.set(0, 0, z0).applyMatrix4(b.m.matrixWorld); _bkY.set(0, 0, z1).applyMatrix4(b.m.matrixWorld);
    const dd = closestOnSeg(_bkX, _bkY, h.vis, _bkZ).distanceTo(h.vis);
    if (dd < bd) { bd = dd; best = k; }
  }
  if (!best) return false;
  if (bd < 0.28 || (renderer.xr.isPresenting && nearBack(h))) return backDraw(h, best);
  return false;
}
function updateBack() {
  const mk = me.form === 0; syncHat(myMirrorAvatar, mk ? me.tryHat || me.hat : ''); syncHat(myMirrorAvatar, mk ? me.tryFace || me.face : '', 'face');   // (v58) szörnyként nincs kalap   // (v51) (v54: felpróbált kalap a boltban) a saját kalapod (a tükörben látszik); újraéledéskor is megmarad
  const ks = Object.keys(me.back); if (!ks.length) return;
  if (me.dead || !storeZone(getHead(_ib))) { for (const k of ks) if (!me.back[k].real) { scene.remove(me.back[k].m); delete me.back[k]; } }   // a tárgyak a SAND BOX-ban maradnak
  myBackFrame();
  for (const k in me.back) placeBack(me.back[k].m, k);
}
function backCode() { return (me.back.shotgun ? 1 : 0) | (me.back.rifle ? 2 : 0) | (me.pack ? (me.pack.k === 'bigpack' ? 16 : 4) : 0) | (me.patch && (!ECO || !game.mine) ? 8 : 0); }
function remoteBackUpdate(r) {
  if (!r.bkM) r.bkM = {};
  const code = r.d ? 0 : r.bk | 0;
  BACK_KEYS.forEach((k, i) => {
    const has = !!(code & (1 << i)), bat = Array.isArray(r.ba) ? r.ba[i] | 0 : 0;
    if (r.bkM[k] && (!has || (r.bkM[k].userData.at | 0) !== bat)) { scene.remove(r.bkM[k]); r.bkM[k] = null; } if (!has) return;
    if (!r.bkM[k]) { r.bkM[k] = makeItemMesh(k, bat); scene.add(r.bkM[k]); }
    _bkF.set(0, 0, -1).applyQuaternion(r.q); _bkF.y = 0; if (_bkF.lengthSq() < 1e-6) _bkF.set(0, 0, -1); _bkF.normalize();
    backFrame(r.avatar, r.h, _bkF);
    placeBack(r.bkM[k], k);
  });
  if (ECO) ECO.remoteWear(r, code);          // (v68) háti táska, csukló tapasz
}
const itemTpl = {};
function makeItemMesh(k, at = 0) {      // (v68) at = színek + kiegészítők
  const tk = at ? k + ':' + at : k;
  if (!itemTpl[tk]) {
    if (k === 'revolver') { const keep = rr.muzzle; itemTpl[tk] = E8.attach(makeRevolver(at), k, at); rr.muzzle = keep; itemTpl[tk].userData = {}; }
    else itemTpl[tk] = k === 'headlamp' ? makeHeadlamp() : k === 'branch' ? makeBranch() : k === 'dynamite' ? makeDynamite() : k === 'greenpill' ? makeGreenPill() : k === 'shotgun' ? E8.attach(makeShotgun(at), k, at) : k === 'sword' ? makeSword() : E8.buildPart(k, at);
  }
  if (!itemTpl[tk].userData.merged) { mergeChildren(itemTpl[tk]); itemTpl[tk].userData.merged = true; }   // (v49) kevesebb rajzolás
  const m = itemTpl[tk].clone(); m.userData = { k, at, curve: itemTpl[tk].userData.curve };
  if (k === 'dynamite') { const f = m.getObjectByName('fuse'); f.geometry = f.geometry.clone(); const s = m.getObjectByName('spark'); s.material = s.material.clone(); }
  return m;
}
// a kanóc rövidül, a szikra vibrál
function setFuseVis(m, fuse) {
  const f = m.getObjectByName('fuse'), s = m.getObjectByName('spark'); if (!f) return;
  const lit = fuse != null && fuse >= 0, fr = lit ? Math.max(0.02, fuse / FUSE_T) : 1;
  const idx = f.geometry.index; f.geometry.setDrawRange(0, Math.floor(idx.count * fr / 3) * 3);
  s.visible = lit;
  if (lit) { s.position.copy(m.userData.curve.getPoint(fr)); const k = 0.7 + Math.random() * 0.9; s.scale.setScalar(k); s.material.color.setHex(Math.random() < 0.5 ? 0xffd060 : 0xff6a20); }
}
// kiállított darabok az oszlopokon (lassan forognak)
const ITEM_SHOW_OFF = { rifle: 0.24, revolver: 0.06, branch: 0.28, dynamite: 0.04, greenpill: 0, sword: 0.36, shotgun: 0.22, headlamp: 0 };
// ---- (v67) FEJLÁMPA: gumipánt + lámpafej. A fejedhez emelve és elengedve felkerül, magától világít; a fejedről megfogva leveszed. PC: BAL KLIKK / H ----
//  a tárgy eredete a pánt közepe, -z = amerre világít
function makeHeadlamp() {
  const g = new THREE.Group(), add = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  const strapT = canvasTex(128, 32, (c, w, h) => { c.fillStyle = '#1c1f24'; c.fillRect(0, 0, w, h); c.fillStyle = '#c8601a'; c.fillRect(0, h * 0.38, w, h * 0.24); for (let i = 0; i < w; i += 4) { c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(i, 0, 1, h); } }, [10, 1]);
  const strapM = new THREE.MeshLambertMaterial({ map: strapT, side: THREE.DoubleSide }), bodyM = new THREE.MeshPhongMaterial({ color: 0x23272c, shininess: 60, specular: 0x555555 }), oraM = new THREE.MeshPhongMaterial({ color: 0xd0641c, shininess: 50, specular: 0x442200 });
  const R = 0.118;
  const strap = add(new THREE.CylinderGeometry(R, R, 0.028, 36, 1, true), strapM); strap.scale.z = 1.08;
  const over = add(new THREE.CylinderGeometry(R, R, 0.018, 20, 1, true, 0, Math.PI), strapM); over.rotation.set(0, 0, Math.PI / 2); over.rotation.order = 'YXZ'; over.rotation.y = Math.PI / 2; over.scale.set(0.82, 1, 1.08); // a fejtetőn átmenő pánt
  add(new THREE.BoxGeometry(0.062, 0.046, 0.016), oraM, 0, 0, -R * 1.08 - 0.006);
  const body = add(new THREE.CylinderGeometry(0.026, 0.023, 0.036, 20), bodyM, 0, 0, -R * 1.08 - 0.03); body.rotation.x = -Math.PI / 2;
  const ring = add(new THREE.TorusGeometry(0.0255, 0.004, 8, 24), oraM, 0, 0, -R * 1.08 - 0.048);
  const lens = add(new THREE.CircleGeometry(0.0235, 20), new THREE.MeshBasicMaterial({ color: 0xfff8e0 }), 0, 0, -R * 1.08 - 0.0492); lens.rotation.y = Math.PI;
  add(new THREE.BoxGeometry(0.05, 0.032, 0.018), bodyM, 0, 0, R * 1.08 + 0.008);          // elemtartó hátul
  add(new THREE.BoxGeometry(0.012, 0.006, 0.01), oraM, 0, 0.026, -R * 1.08 - 0.022);      // kapcsoló
  void ring; return g;
}
me.lamp = false;
const headSpot = addLight(new THREE.SpotLight(0xfff1d4, 0, 22, 0.56, 0.6, 1.1)); scene.add(headSpot.target); headSpot.target.layers.enable(MIRROR_LAYER);
const LAMP_C = new THREE.Color(1.5, 1.38, 1.12), _lmP = new THREE.Vector3(), _lmD = new THREE.Vector3(), _lmQ = new THREE.Quaternion();
const lampNearHead = h => h.vis.distanceTo(getHead(_lmP)) < 0.32;
function wearLamp(h) {
  if (h && h.item && h.item.k === 'headlamp') { me.lampReal = !!h.item.real; scene.remove(h.item.m); h.item = null; h.busy = false; haptic(h, 0.7, 60); }
  me.lamp = true; beep(1250, 0.03, 0.06, 'square'); setTimeout(() => beep(1700, 0.04, 0.04, 'square'), 45);
}
function takeLamp(h) { if (me.lampReal && !(h && itemFree(h))) { beep(200, 0.06, 0.04, 'square'); return; } me.lamp = false; beep(900, 0.03, 0.05, 'square'); if (h && itemFree(h)) giveItem(h, 'headlamp', { real: me.lampReal }); }
function deskLamp() {           // PC: H
  const h = hands.find(x => x.item && x.item.k === 'headlamp'); if (me.dead) return;
  if (h && !me.lamp) { wearLamp(h); return; }
  if (me.lamp) takeLamp(itemFree(handBySide('right')) ? handBySide('right') : itemFree(handBySide('left')) ? handBySide('left') : null);
}
// a lámpa a fejen (tükörkép, többi játékos, botok): a kalap horgonyához igazítva
const lampGlowM = new THREE.SpriteMaterial({ map: TEX_GLOW(), color: 0xfff0c8, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
function TEX_GLOW() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,245,215,0.6)'); gr.addColorStop(1, 'rgba(255,235,190,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function syncLamp(av, on) {
  if (!av || !av.hatAnchor || !!av._lampM === !!on) return;
  if (!on) { av._lampM.parent && av._lampM.parent.remove(av._lampM); av._lampM = null; return; }
  const m = makeItemMesh('headlamp'), sc = (av.hatAnchor.userData.r || 0.12) / 0.118 * 1.04; m.scale.setScalar(sc); m.position.set(0, -0.062 * sc, 0.012);
  const s = new THREE.Sprite(lampGlowM); s.scale.setScalar(0.16); s.position.set(0, 0, -0.19); m.add(s);
  const ly = av.layer != null ? av.layer : 0; m.traverse(o => o.layers.set(ly)); av.hatAnchor.add(m); av._lampM = m;
}
function updateHeadLamp(dt) {
  if (me.lamp && !me.lampReal && (me.dead || !inSandArea(getHead(_lmP)))) me.lamp = false;        // a SAND BOX-ban (és a titkos laborban) marad
  syncLamp(myMirrorAvatar, me.lamp && !(me.missing & 1));
  const k = me.lamp ? 1 : 0; headSpot.userData.k = (headSpot.userData.k || 0) + (k - (headSpot.userData.k || 0)) * Math.min(1, dt * 14);
  const v = headSpot.userData.k < 0.01 ? 0 : headSpot.userData.k;
  // közeli arcokat ne égesse ki a fény (mint a szem: alkalmazkodik)
  { let nd = 2.4; if (v) { getHead(_lmP); camera.getWorldDirection(_lmD); const chk = c => { const d = c.distanceTo(_lmP); if (d < nd && d > 1e-3 && _ib.subVectors(c, _lmP).dot(_lmD) / d > 0.6) nd = d; }; for (const n of npcs) if (n.alive) chk(n.head); for (const r of net.remotes.values()) if (!r.d) chk(r.h); }
    const e = Math.max(0.07, (nd / 2.4) ** 2); headSpot.userData.e = (headSpot.userData.e || 1) + (e - (headSpot.userData.e || 1)) * Math.min(1, dt * 10); }
  headSpot.intensity = 16 * v * headSpot.userData.e; FLASH.hc0.value.copy(LAMP_C).multiplyScalar(v);
  if (v) {
    getHead(_lmP); camera.getWorldDirection(_lmD); _lmP.y += 0.07; _lmP.addScaledVector(_lmD, 0.05);
    headSpot.position.copy(_lmP); headSpot.target.position.copy(_lmP).addScaledVector(_lmD, 5); headSpot.target.updateMatrixWorld(); headSpot.updateMatrixWorld();
    FLASH.hp0.value.copy(_lmP); FLASH.hd0.value.copy(_lmD);
  }
  // a legközelebbi másik fejlámpás játékos fénye is látszik a falakon
  let best = null, bd = 30; getHead(_lmP);
  for (const [, r] of net.remotes) { const on = !!r.lp && !r.d; syncLamp(r.avatar, on); if (on) { const d = r.h.distanceTo(_lmP); if (d < bd) { bd = d; best = r; } } }
  if (best) { _lmD.set(0, 0, -1).applyQuaternion(best.q); FLASH.hp1.value.copy(best.h).addScaledVector(_lmD, 0.05); FLASH.hp1.value.y += 0.07; FLASH.hd1.value.copy(_lmD); FLASH.hc1.value.copy(LAMP_C); } else FLASH.hc1.value.setRGB(0, 0, 0);
}
function buildPillarItems() {
  for (const pl of PILLARS) {
    const outer = new THREE.Group(); outer.position.copy(pl.p); scene.add(outer);
    const m = makeItemMesh(pl.k); m.position.z = ITEM_SHOW_OFF[pl.k];
    if (pl.k === 'revolver' || pl.k === 'sword' || isLongK(pl.k)) { m.rotation.z = Math.PI / 2; m.position.y = pl.k === 'revolver' ? 0.03 : isLongK(pl.k) ? 0.05 : 0.02; }
    if (pl.k === 'dynamite') m.position.y = 0.03;
    if (pl.k === 'branch') m.position.y = 0.035;
    if (pl.k === 'greenpill') m.position.y = 0.02;
    if (pl.k === 'headlamp') { m.position.y = 0.12; m.rotation.x = 0.25; }
    outer.add(m); pl.disp = outer;
  }
}
const looseItems = [];      // a földön / repülő tárgyak: { id, k, m, v, av, fuse, owner, life }
let itemSeq = 0;
const _ia = new THREE.Vector3(), _ib = new THREE.Vector3(), _ic = new THREE.Vector3(), _idd = new THREE.Vector3(), _iq = new THREE.Quaternion(), _iq2 = new THREE.Quaternion(), _ie = new THREE.Euler();
function giveItem(h, k, o = null) {      // (v68) o: { real, at, ammo, ch, ct (tartalom), link (a csuklón / háton lévő eredeti) }
  const at = o ? o.at | 0 : 0, m = makeItemMesh(k, at); scene.add(m);
  h.item = { k, m, fuse: null, cool: 0.2, tipPrev: null, hitT: {}, ammo: o && o.ammo != null ? o.ammo | 0 : magCap(k, at), ch: !!(o && o.ch), snd: null, at, real: !!(o && o.real), ct: (o && o.ct) || null, link: (o && o.link) || null };
  h.busy = true; h.touching = false; h.used = true;
  haptic(h, 0.7, 50);
  if (!(k === 'dynamite' && playSound('dynTake', h.vis, 1.2)) && !((isPack(k) || k === 'bag') && playSound('pack', h.vis, 0.9))) beep(k === 'sword' ? 900 : 520, 0.06, 0.05, 'square');
}
// (v56) a kardot és a gyógy pirulát nem lehet a hátadra / csuklódra tenni (duplikálni); egyszerre csak 1 kard lehet nálad
const storable = k => isGunK(k) || isClubK(k) || k === 'dynamite';
function canTake(h, k) {
  if (k === 'sword' && hands.some(x => x !== h && x.item && x.item.k === 'sword')) { beep(200, 0.06, 0.04, 'square'); return false; }
  return true;
}
function itemFree(h) { return h.active && !(myFPAvatar && myFPAvatar.hasHand && !myFPAvatar.hasHand[h.side]) && !h.item && !h.busy && !h.grab && !h.piece && !armGone(h) && me.pillHand !== h && me.downT <= 0 && !me.dead; }
function tryPickItem(h) {
  if (desk.on || !h.gripDown || !itemFree(h)) return;
  if (ECO && ECO.vrPick(h)) return;                                                // (v68)
  if (me.lamp && lampNearHead(h) && !(BACK_KEYS.some(k => me.back[k]) && nearBack(h))) { takeLamp(h); return; }   // (v67) a fejlámpa levétele
  if (tryBackDraw(h)) return;                                                     // (v50) a hátadról
  if (me.holster && h.side !== 'left' && h.vis.distanceTo(me.holster.m.position) < 0.18) { holsterDraw(h); return; }   // (v48) a csuklóról mindig egy ÚJ példány
  for (const pl of PILLARS) if (h.vis.distanceTo(pl.p) < 0.32) { if (canTake(h, pl.k)) giveItem(h, pl.k); return; }
  let best = null, bd = 0.2, atPump = false;
  for (const L of looseItems) {
    if (L.ln && L.owner !== myIdOr()) continue;      // (v68) más csuklójáról / hátáról elővett tárgy
    const d = L.m.position.distanceTo(h.vis); if (d < bd) { bd = d; best = L; atPump = false; }
    if (L.k === 'shotgun') { L.m.updateMatrixWorld(true); const df = sgForendNear(L, h.vis); if (df < bd) { bd = df; best = L; atPump = true; } }   // (v57) a pumpánál fogva
  }
  if (best && canTake(h, best.k)) { pickLoose(h, best); if (atPump && h.item) { h.item.pumpHold = true; haptic(h, 0.6, 40); } }
}
function pickLoose(h, L) {
  giveItem(h, L.k, { real: L.real, at: L.at, ct: L.ct, link: L.link }); h.item.fuse = L.lit ? Math.max(0.05, L.fuse) : null;
  if (isGunK(L.k)) h.item.ammo = L.ammo != null ? L.ammo : magCap(L.k, L.at);
  if (isLongK(L.k) && L.ch && h.item.ammo > 0) { h.item.ammo--; h.item.ch = true; }   // (v58) a felhúzott puska felhúzva marad
  if (h.item.fuse != null) h.item.snd = startFuseSound(h.vis, h.item.fuse);
  emit({ e: 'itPick', id: L.id }); if (L.real && ECO) ECO.touch();
}
function killLoose(L) { scene.remove(L.m); if (L.gw) { L.gw(); L.gw = null; } if (L.snd) { L.snd.stop(); L.snd = null; } }
function removeLoose(id) { const i = looseItems.findIndex(L => L.id === id); if (i >= 0) { killLoose(looseItems[i]); looseItems.splice(i, 1); } }
function dropItem(h, throwIt, force) {
  const it = h.item; if (!it) return; h.item = null; h.busy = false; sgFreeSup(it);
  if (it.k === 'laser' || (it.k === 'firework' && it.fuse != null)) { scene.remove(it.m); if (it.k === 'firework') ECO.fwEnd(it.m.position); return; }   // (v68) a pointer visszakerül a párnára
  if (it === me.holster && !force) { it.drawn = null; it.tipPrev = null; return; }   // a bal kézről elővett tárgy elengedve visszakerül a bal kézre
  if (it === me.holster) me.holster = null;
  if (it.snd) { it.snd.stop(); it.snd = null; }
  scene.remove(it.m);
  const v = new THREE.Vector3();
  if (throwIt) {
    if (desk.on) { camera.getWorldDirection(v).multiplyScalar(6); v.y += 1.6; }
    else { v.copy(h.wvel).multiplyScalar(1.25); if (v.length() > 15) v.setLength(15); }
  }
  const q = it.m.quaternion, lid = myIdOr() + ':' + (++itemSeq), x8 = it.real ? { r: 1, at: it.at | 0 } : {}; if (it.ct && it.ct.length) x8.ct = ECO.wire(it.ct); if (it.link) x8.ln = 1;
  emit({ ...x8, e: 'itDrop', id: lid, k: it.k, p: A3(it.m.position), q: [r3(q.x), r3(q.y), r3(q.z), r3(q.w)], v: A3(v), fz: it.fuse != null ? r3(it.fuse) : -1, am: (it.ammo | 0) + (it.ch ? 1 : 0), c: it.ch ? 1 : 0 });   // (v58) c = a csőben lévő töltény (am-ben is benne van a régi verziók miatt)
  const L8 = looseItems.find(x => x.id === lid); if (L8) { L8.link = it.link || null; L8.mine = true; } if (it.real && ECO) ECO.touch(); return L8;
}
const REAL_LIFE = 300;      // (v68) az igazi tárgyak 5 percig maradnak a földön
function spawnLoose(ev) {
  if (!ITEM_KEYS.includes(ev.k) || looseItems.some(L => L.id === ev.id) || (ev.k === 'glow' && ev.from !== myIdOr())) return;
  if (!ev.r && inDL(V3(ev.p))) return;                             // (v68) SAND BOX-os tárgy nem kerülhet a titkos ajtó mögé
  const m = makeItemMesh(ev.k, ev.r ? ev.at | 0 : 0); m.position.copy(V3(ev.p)); if (Array.isArray(ev.q)) m.quaternion.set(ev.q[0], ev.q[1], ev.q[2], ev.q[3]).normalize(); scene.add(m);
  const v = V3(ev.v);
  const L = { id: ev.id, k: ev.k, m, v, av: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(2 + v.length() * 1.5), fuse: +ev.fz, lit: +ev.fz >= 0, owner: ev.from, life: ITEM_LIFE, ammo: ev.am != null ? ev.am | 0 : null, ch: ev.c === 1, snd: null, real: !!ev.r, at: ev.r ? ev.at | 0 : 0, ct: ev.r && ECO && ev.ct ? ECO.unwire(ev.ct) : null, ln: !!ev.ln, gl: !!ev.gl, t0: gameT };
  if (L.gl && isPack(L.k)) m.position.y = Math.max(m.position.y, 0.37);      // (v70) a táska áll, a szája felül van
  if (L.k === 'glow') ECO.glowInit(L);
  if (L.real) L.life = L.gl || L.k === 'glow' ? 1e9 : REAL_LIFE; if (L.gl) { L.rest = true; L.v.set(0, 0, 0); m.rotation.set(0, Math.random() * 6.28, isGunK(L.k) ? Math.PI / 2 : 0); }
  if (L.fuse >= 0 && L.k === 'dynamite') { setFuseVis(m, L.fuse); L.snd = startFuseSound(m.position, L.fuse); }
  L.map = inMapArea(m.position);   // (v56) a játék pályáján: nem tűnik el magától
  looseItems.push(L);
  if (L.map) { let n = 0; for (const x of looseItems) if (x.map) n++; while (n > MAP_ITEM_MAX) { const i = looseItems.findIndex(x => x.map); killLoose(looseItems[i]); looseItems.splice(i, 1); n--; } }
  else if (L.k === 'glow') { /* (v70) nem számít bele a földön lévő tárgyakba */ }
  else if (L.real) { if (!L.gl) { let n = 0; for (const x of looseItems) if (x.real && !x.gl && x.k !== 'glow') n++; while (n > 90) { const cn = {}; let top = null; for (const x of looseItems) if (x.real && !x.gl && x.k !== 'glow') { cn[x.owner] = (cn[x.owner] || 0) + 1; if (top === null || cn[x.owner] > cn[top]) top = x.owner; }      // (v69) annak a tárgya tűnik el, aki a legtöbbet szórta szét
    const i = looseItems.findIndex(x => x.real && !x.gl && x.k !== 'glow' && x.owner === top); killLoose(looseItems[i]); looseItems.splice(i, 1); n--; } } }
  else { let n = 0; for (const x of looseItems) if (!x.map && !x.real) n++; while (n > 30) { const i = looseItems.findIndex(x => !x.map && !x.real); killLoose(looseItems[i]); looseItems.splice(i, 1); n--; } }
}
function placeHeldItem(h, it) {
  const m = it.m; m.position.copy(h.vis);
  if (desk.on) {
    camera.getWorldQuaternion(_iq);
    if (!isGunK(it.k) && it.k !== 'laser') {
      const ph = desk.swingT > 0 ? 1 - desk.swingT / 0.3 : 1;
      _iq2.setFromEuler(_ie.set(0.55 - 2.1 * Math.sin(Math.min(1, ph) * Math.PI), 0, 0)); _iq.multiply(_iq2);
    }
    if ((isGunK(it.k) || it.k === 'laser') && !desk.mon) {
      deskAimPoint(_dap);
      if (_dap.distanceTo(m.position) > 0.35) { camera.getWorldDirection(_ib); _ic.set(0, 1, 0).applyQuaternion(_iq); _dam.lookAt(m.position, _dap, _ic); _iq.setFromRotationMatrix(_dam); if (it.k === 'shotgun') _iq.multiply(_sgCorrMz); }
    }
    m.quaternion.copy(_iq);
  } else if (it.sup) sgTwoHandQuat(h, it, m.quaternion);
  else h.ray.getWorldQuaternion(m.quaternion);
  if (it.pumpHold && !desk.on && !it.sup) sgPumpHoldPlace(h, it);   // (v57)
  m.updateMatrixWorld(true);
}
// (v56) PC: hova mutat a célkereszt (fal / játékos), 0,1 mp-enként frissítve
const _dap = new THREE.Vector3(), _dam = new THREE.Matrix4(), _dapO = new THREE.Vector3(), _dapD = new THREE.Vector3(), _dapE = new THREE.Vector3(), _dapC = new THREE.Vector3();
let _dapT = -1;
function deskAimPoint(out) {
  if (Math.abs(gameT - _dapT) < 0.1 && _dapT >= 0) {
    getHead(_dapO); camera.getWorldDirection(_dapD); return out.copy(_dapO).addScaledVector(_dapD, _dapC.x);
  }
  _dapT = gameT;
  getHead(_dapO); camera.getWorldDirection(_dapD); _dapE.copy(_dapO).addScaledVector(_dapD, 40);
  let t = 1;
  for (const b of collidersAt(_dapO)) { const hit = segBox(_dapO, _dapE, b, 0.004); if (hit && !hit.inside && hit.t < t) t = hit.t; }
  forEachTarget((id, av) => { for (const s of av.bodySpheres()) { const tt = segSphere(_dapO, _dapE, s.c, s.r); if (tt >= 0 && tt < t) t = tt; } });
  _dapC.x = Math.max(1.2, 40 * t);
  return out.copy(_dapO).addScaledVector(_dapD, _dapC.x);
}
function closestOnSeg(a, b, p, out) {
  _idd.subVectors(b, a); const L2 = _idd.lengthSq(); let t = L2 > 1e-9 ? _ic.subVectors(p, a).dot(_idd) / L2 : 0; t = Math.max(0, Math.min(1, t));
  return out.copy(a).addScaledVector(_idd, t);
}
// ---- használat ----
function fireItemGun(h, it) {
  const rif = it.k === 'rifle', at = it.at | 0, HT = rif ? RIF_HITS : REV_HITS, xs = { g: rif ? 1 : 0, sl: E8.AT.sil(at) ? 1 : 0 };      // (v68)
  const m = it.m, mz = (rif ? E8.RF.muzzle : REV_MUZZLE).clone().applyMatrix4(m.matrixWorld);
  // PC: a célkereszt közepéből (a szemből) számolunk, a csík a csőből indul
  const o = desk.on ? getHead(new THREE.Vector3()) : mz.clone();
  const d = desk.on ? camera.getWorldDirection(new THREE.Vector3()) : new THREE.Vector3(0, 0, -1).applyQuaternion(m.quaternion);
  if (selfHeadShot(mz, d)) {   // (v56) magadat lőtted fejbe
    emit({ e: 'itShot', o: A3(mz), d: A3(d), l: 0.12, w: 0, ...xs });
    getHead(_shH); bloodBurst(_shH, 60, 3); bloodJet(_shH, d, 50, 3.2, 0.3); haptic(h, 1, 120); dieMe('s');
    return;
  }
  const L = 40, end = o.clone().addScaledVector(d, L);
  let tBest = 1, target = null, tav = null;
  for (const b of colliders) { const hit = segBox(o, end, b, 0.004); if (hit && !hit.inside && hit.t < tBest) tBest = hit.t; }
  forEachTarget((id, av) => {
    const ss = av.bodySpheres();
    for (let i = 0; i < ss.length; i++) { const t = segSphere(o, end, ss[i].c, ss[i].r); if (t >= 0 && t < tBest) { tBest = t; target = id; tav = av; } }
  });
  const hp = o.clone().addScaledVector(d, L * tBest);
  const head = !!tav && isHeadHit(tav, hp, d);
  const sd = hp.clone().sub(mz), sl = sd.length(); sd.divideScalar(Math.max(sl, 1e-4));
  emit({ e: 'itShot', o: A3(mz), d: A3(sd), l: r3(sl), w: target ? 0 : 1, ...xs }); if (!target) bdShot(o, d);
  // (v50) a revolver sebez: játékos (majom / NPC) 5 lövés, fejlövés azonnal öl; szörny 13 lövés
  if (target) emit({ e: 'hit', to: target, k: 's', p: A3(hp), dm: gunDmg(target, head, HT, E8.AT.boost(at) ? BOOST_X : 1), s: Math.floor(Math.random() * 1000) });
  haptic(h, 1, 90);
}
// (v50) sebzés egy találatra: hits = hány lövés öl (játékosnál / szörnynél külön). A szörny a fogadó oldalon 0,35-szörös sebzést kap.
const REV_HITS = { p: 5, m: 13, headKill: true };
// (v50) fejlövés: a golyó útja a fej gömbjéhez van a legközelebb (a gömbök átfedik egymást, ezért nem az első eltalált gömb számít)
function isHeadHit(av, hp, d) {
  if (av.missing & 1) return false;
  const ss = av.bodySpheres(); if (!ss.length) return false;
  let best = -1, bv = Infinity;
  for (let i = 0; i < ss.length; i++) { _hhV.subVectors(ss[i].c, hp); const along = Math.max(0, _hhV.dot(d)); const perp = _hhV.addScaledVector(d, -along).length(); const v = perp / ss[i].r; if (v < bv) { bv = v; best = i; } }
  return best === 0;
}
const _hhV = new THREE.Vector3();
function isMonsterId(id) { const r = net.remotes.get(id); if (!r && id[0] === 'b') { const n = npcById(id); if (n) return !!n.mon; } return !!(r && r.m !== 0) || (id === myIdOr() && me.form !== 0); }
function gunDmg(id, head, hits, mult = 1) {
  if (isMonsterId(id)) return Math.min(3, (0.9995 / (hits.m - 0.5)) / 0.35 * mult);      // pl. 13 lövés: 12 még nem, a 13. öl
  if (head && hits.headKill) return 1.2;
  return Math.min(1.2, 0.9995 / (hits.p - 0.5) * mult);
}
function branchKO(id, dir, wk) {
  { const n = npcById(id); if (n && n.bot) {      // (v68) a laborban a bot sebez: NPC 8 ütés, szörny 18 ütés; (v75) balta 2 / 5, csákány 4 / 10
    const w = wk === 'axe' || wk === 'pickaxe' ? wk : 'b', ss = n.avatar ? n.avatar.bodySpheres() : []; emit({ e: 'hit', to: id, k: 'b', w, p: A3(ss.length > 1 ? ss[1].c : n.head), dm: n.mon ? CLUB_DM[w].m : CLUB_DM[w].p, s: 0 }); if (w === 'axe') { bloodBurst(ss.length > 1 ? ss[1].c : n.head, 14, 1.6); playSound('chop', n.head, 0.8); } return; } }
  const isMon = isMonsterId(id), m = isMon ? 1 : 0;
  if (!canKO(id, m)) { if (!playSound('punch', null, 0.6)) beep(140, 0.06, 0.05, 'square'); return; }
  const v = _ia.copy(dir).setY(0); if (v.lengthSq() < 1e-4) v.set(0, 0, -1); v.normalize().multiplyScalar(2.6); v.y = 0.6;
  emit({ e: 'ko', to: id, t: isMon ? KO_MONSTER_T : KO_PLAYER_T, m, v: A3(v) });
  if (!playSound('punch', null, 1)) beep(110, 0.12, 0.08, 'square');
}
function swordCut(hit, sn) {
  const av = hit.av;
  let part = hit.part || av.grabTest(hit.p).part;
  bloodBurst(hit.p, 40, 2.5);
  if (part !== 'body' && !(av.missing & PART_BIT[part])) { emit({ e: 'limb', to: hit.id, part, hs: 'none', nog: 1 }); return; }
  const n = npcById(hit.id);
  if (n && sn) emit({ e: 'npcDie', i: n.i, c: 'slice', pl: [r3(sn.x), r3(sn.y), r3(sn.z), r3(hit.p.x), r3(hit.p.y), r3(hit.p.z)] });   // (v48) a vágás síkja mentén kettévágja
  else if (n) emit({ e: 'npcDie', i: n.i, c: 'tear' });
  else sendEv({ e: 'tear', to: hit.id });
  for (const h of hands) if (h.item && h.item.k === 'sword') bloodySword(h.item.m);   // (v61) megölted: véres a kard
  if (!playSound('tear', hit.p, 1.4)) beep(100, 0.25, 0.09, 'sawtooth');
}
function meleeItem(h, it, dt) {
  const m = it.m, sword = it.k === 'sword';
  const a = _ia.set(0, 0, sword ? -0.12 : -0.08).applyMatrix4(m.matrixWorld).clone(), b = _ib.set(0, 0, -ITEM_LEN[it.k]).applyMatrix4(m.matrixWorld).clone();
  const tipV = it.tipPrev ? b.distanceTo(it.tipPrev) / Math.max(dt, 1e-3) : 0, sv = it.tipPrev ? b.clone().sub(it.tipPrev) : h.wvel.clone();
  it.tipPrev = (it.tipPrev || new THREE.Vector3()).copy(b);
  if (bdVR(h, it, a, b, tipV)) return;
  if (tipV < (sword ? 2.0 : 2.2) || it.cool > 0) return;
  let hit = null;
  const cp = new THREE.Vector3();
  forEachTarget((id, av) => {
    if (hit || gameT - (it.hitT[id] || 0) < 0.4) return;
    for (const s of av.bodySpheres()) { closestOnSeg(a, b, s.c, cp); if (cp.distanceTo(s.c) < s.r + 0.03) { hit = { id, av, p: cp.clone() }; return; } }
    for (let k = 0; k <= 8; k++) { cp.lerpVectors(a, b, k / 8); const g = av.grabTest(cp); if (g.d < 0.03) { hit = { id, av, p: cp.clone(), part: g.part }; return; } }
  });
  const sn = sword ? slicePlaneN(_ic.subVectors(b, a).normalize(), sv.clone().normalize()) : null;
  if (!hit) {
    if (sword && (bladeSliceables(a, b, sn) | sliceGoreNear(a, b, sn))) { it.cool = 0.2; haptic(h, 0.8, 70); }
    return;
  }
  it.hitT[hit.id] = gameT; it.cool = 0.15;
  haptic(h, 1, 100);
  if (sword) swordCut(hit, sn); else branchKO(hit.id, sv, it.k);
}
// PC: bal klikk = suhintás az előtted lévőre (kb. 1,9 m)
function deskSwing(h, it) {
  desk.swingT = 0.3; desk.punch[h.side === 'left' ? 'left' : 'right'] = 1;
  if (it.k === 'hammer' && it.real && BD.cand && bdPlace()) return;
  const hd = getHead(new THREE.Vector3()), fw = camera.getWorldDirection(new THREE.Vector3()), end = hd.clone().addScaledVector(fw, 1.9);
  let best = null, bt = 2;
  forEachTarget((id, av) => { for (const s of av.bodySpheres()) { const t = segSphere(hd, end, s.c, s.r + 0.1); if (t >= 0 && t < bt) { bt = t; best = { id, av }; } } });
  // (v48) PC: a vágás síkja = előre néző, kicsit ferde függőleges sík
  const sn = it.k === 'sword' ? new THREE.Vector3(1, 0, 0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())).applyAxisAngle(fw, (Math.random() - 0.5) * 1.6).normalize() : null;
  if (!best && sn) {
    const e2 = hd.clone().addScaledVector(fw, 2.1);
    if (bdDesk(it.k) || (bladeSliceables(hd, e2, sn) | sliceGoreNear(hd, e2, sn))) return;
  }
  if (!best) { if (!bdDesk(it.k)) beep(220, 0.05, 0.03, 'sine'); return; }
  best.p = hd.clone().addScaledVector(fw, 1.9 * bt + 0.1);
  if (isClubK(it.k)) { branchKO(best.id, fw, it.k); return; }
  let part = best.av.grabTest(best.p).part;
  if (part === 'body' && Math.random() < 0.45) { const arms = ['armL', 'armR'].filter(p => !(best.av.missing & PART_BIT[p])); if (arms.length) part = arms[Math.floor(Math.random() * arms.length)]; }
  best.part = part; swordCut(best, sn);
}
function eatGreenPill(h) {
  const it = h.item; h.item = null; h.busy = false; scene.remove(it.m);
  regrowFx(me.missing, myMirrorAvatar, myFPAvatar);   // (v59) csont -> izom -> bőr animáció
  setMyMissing(0); me.bleedT = 0; me.dmg = 0;
  emit({ e: 'regrow', id: myIdOr() });
  beep(660, 0.15, 0.06, 'sine'); beep(990, 0.25, 0.05, 'sine');
  for (const x of hands) haptic(x, 0.6, 150);
}
function updateItems(dt) {
  for (const pl of PILLARS) if (pl.disp) pl.disp.rotation.y += dt * 0.35;
  if (desk.swingT > 0) desk.swingT -= dt;
  for (const h of hands) {
    const it = h.item;
    if (!it) {
      if (h.sup) { if (!h.sup.item || h.sup.item.sup !== h || !h.gripBtn || me.dead || armGone(h)) { if (h.sup.item && h.sup.item.sup === h) sgFreeSup(h.sup.item); else { h.sup = null; h.busy = false; } } continue; }   // (v50) a puska pumpáját fogod
      if (trySupport(h)) continue;
      tryPickItem(h); continue;
    }
    if (me.dead || armGone(h) || me.downT > 0) { dropItem(h, false); continue; }
    placeHeldItem(h, it);
    if (ECO && ECO.heldUpdate(h, it, dt)) continue;                                  // (v68) igazi tárgyak: táska, tapasz, lőszer, safe zone...
    if (!desk.on && !h.gripBtn && it.k === 'headlamp' && !me.lamp && lampNearHead(h)) { wearLamp(h); continue; }   // (v67) a fejedhez emelve elengeded: felkerül
    if (!desk.on && !h.gripBtn) { if (BACK_KEYS.includes(it.k) && holsterOK() && nearBack(h)) backStore(h); else dropItem(h, true); continue; }   // (v50) a vállad fölött / hátad mögött elengedve a hátadra kerül
    it.cool -= dt;
    if (it.k === 'revolver') {
      if (h.trigDown && it.cool <= 0) {
        if (it.ammo > 0) { it.ammo--; it.cool = 0.3; fireItemGun(h, it); }
        else { it.cool = 0.25; playSound('dry', it.m.position, 0.8); haptic(h, 0.2, 20); }   // üres: csak kattan
      }
    }
    else if (it.k === 'dynamite') { if (h.trigDown && it.fuse == null) { it.fuse = FUSE_T; it.snd = startFuseSound(it.m.position, it.fuse); if (!it.snd) beep(2400, 0.3, 0.02, 'sawtooth'); } }
    else if (it.k === 'greenpill') { if (h.trigDown || h.bDown) { eatGreenPill(h); continue; } }
    else if (it.k === 'shotgun') updateShotgun(h, it, dt);
    else if (it.k === 'rifle') updateRifle(h, it, dt);
    else if (it.k !== 'sword' && !isClubK(it.k) && it.k !== 'headlamp') { /* (v68) alkatrész, táska, lézer...: az ECO kezeli */ }
    else if (it.k === 'headlamp') { if (h.trigDown && !me.lamp) { wearLamp(h); continue; } }
    else if (desk.on) { if (h.trigDown && it.cool <= 0) { it.cool = 0.45; deskSwing(h, it); } }
    else meleeItem(h, it, dt);
    if (it.k === 'dynamite' && it.fuse != null) {
      it.fuse -= dt; setFuseVis(it.m, it.fuse); if (it.snd) it.snd.move(it.m.position);
      if (it.fuse <= 0) { h.item = null; h.busy = false; if (it.link) ECO.unlink(it.link); if (it === me.holster) me.holster = null; if (it.snd) it.snd.stop(); scene.remove(it.m); emit({ e: 'boom', p: A3(it.m.position) }); }
    }
  }
  bdUpdate(dt); irUpdate(dt); hsPingUpdate();
  updateHolster(dt);
  updateHeadLamp(dt);
  updateBack();
  updateLooseItems(dt);
  updateBoomFx(dt);
}
const MAP_ITEM_MAX = 38;
function updateLooseItems(dt) {
  const keep = colliders;
  getHead(_ib);
  for (let i = looseItems.length - 1; i >= 0; i--) {
    const L = looseItems[i], m = L.m;
    if (!L.real && (inDL(m.position) || (m.position.x < 8.0 && m.position.z > 33))) { killLoose(L); looseItems.splice(i, 1); continue; }      // (v68) a titkos ajtón átdobott SAND BOX tárgy eltűnik
    if (L.real) { const R8 = L.rest && E8.IT[L.k].sl === 1 ? 13 : 19; m.visible = Math.abs(m.position.x - _ib.x) < R8 && Math.abs(m.position.z - _ib.z) < R8; }      // (v73) az apró, fekvő tárgyak közelebbről kezdenek látszani
    if (!L.map) L.life -= dt;
    // (v56) a földön nyugvó tárgy nem számol fizikát (gyorsabb); robbanás meglöki -> újra
    if (L.rest && L.v.lengthSq() < 0.04 && !L.lit) { if (L.life < 1) m.scale.setScalar(Math.max(0.02, L.life)); if (L.life <= 0) { killLoose(L); looseItems.splice(i, 1); } continue; }
    L.rest = false;
    const pk8 = L.real && isPack(L.k); if (pk8) m.position.y -= L.off || 0;      // (v70) a táska a talpán áll meg (az origója fent, a fülénél van)
    L.v.y -= 9.8 * dt;
    // (v56) a tárgy helyén lévő ütközők (a játék pályán a pálya padlója, nem a lobbyé -> nem esik át)
    colliders = nearColliders(collidersAt(m.position), m.position, 1.5);
    { const sp = L.v.length() * dt; if (sp > 0.04) { const n = Math.min(6, Math.ceil(sp / 0.04)); for (let s = 0; s < n; s++) { m.position.addScaledVector(L.v, dt / n); collideSphere(m.position, 0.045, L.v, 0.25); } } else { m.position.addScaledVector(L.v, dt); collideSphere(m.position, 0.045, L.v, 0.25); } }
    if (pk8) { L.off = Math.min(0.33, (L.off || 0) + dt); m.position.y += L.off; }
    if (_ci.ground && L.v.lengthSq() < 0.003) { L.restT = (L.restT || 0) + dt; if (L.restT > 0.6) { L.rest = true; L.v.set(0, 0, 0); } } else L.restT = 0;
    if (_ci.ground) {
      // (v61) a földön gyorsan megáll (nem csúszik el messzire); a dinamit (henger) tovább gurul / csúszik
      const dyn = L.k === 'dynamite', f = Math.exp(-(dyn ? 5 : 22) * dt); L.v.x *= f; L.v.z *= f; L.av.multiplyScalar(Math.exp(-(dyn ? 7 : 20) * dt));
      if (!dyn) { const hs = Math.hypot(L.v.x, L.v.z), dv = 3.5 * dt; if (hs <= dv) { L.v.x = 0; L.v.z = 0; } else { L.v.x -= L.v.x / hs * dv; L.v.z -= L.v.z / hs * dv; } }
      // a földön fekve: lapjára dől (a revolver az oldalára)
      _ie.setFromQuaternion(m.quaternion, 'YXZ');
      _iq.setFromEuler(_ie.set(L.k === 'bag' || (isPack(L.k) && !pk8) ? Math.PI / 2 : 0, _ie.y, isGunK(L.k) || L.k === 'sword' || L.k === 'stock' ? Math.PI / 2 : 0, 'YXZ'));
      m.quaternion.slerp(_iq, Math.min(1, dt * 8));
      if (m.position.y < -2) m.position.y = 0.05;
    } else if (L.av.lengthSq() > 1e-4) {
      _iq.setFromAxisAngle(_ic.copy(L.av).normalize(), L.av.length() * dt); m.quaternion.premultiply(_iq);
    }
    if (L.lit && L.k === 'dynamite') {
      L.fuse -= dt; setFuseVis(m, Math.max(0, L.fuse)); if (L.snd) L.snd.move(m.position);
      if (L.fuse <= 0) {
        const resp = L.owner === myIdOr() || (!net.remotes.has(L.owner) && (net.isHost || !net.connected));
        if (resp && !L.boomSent) { L.boomSent = true; emit({ e: 'boom', p: A3(m.position), id: L.id }); continue; }
        if (L.fuse < -1.5) { killLoose(L); looseItems.splice(i, 1); continue; }
      }
    }
    if (!L.lit && L.life < 1) m.scale.setScalar(Math.max(0.02, L.life));      // eltűnés előtt összezsugorodik
    if (m.position.y < -20) { if (L.map) { m.position.copy(curGM().spawns[0]).add(_ia.set(0, 0.5, 0)); L.v.set(0, 0, 0); } else { killLoose(L); looseItems.splice(i, 1); continue; } }   // (v56) ha mégis kiesik, visszakerül a pályára
    if (L.life <= 0 && !L.lit) { killLoose(L); looseItems.splice(i, 1); }
  }
  colliders = keep;
}
// ---- (v59) SZIKRA RENDSZER: egyetlen InstancedMesh (gyors, ~1 rajzolás), pattognak a padlón,
//      színük a hővel változik: fehér -> sárga -> narancs -> vörös izzás; hosszuk a sebességgel nő ----
const SPK_MAX = 1000;
const spkMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.01, 0.01, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }), SPK_MAX);
spkMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(SPK_MAX * 3), 3);
spkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); spkMesh.frustumCulled = false; spkMesh.count = 0; spkMesh.renderOrder = 5; scene.add(spkMesh);
const spk = [];
function addSpark(p, v, life, heat = 1, g = 9.8, fy = -999, len = 1, drag = 0.4) {
  const cap = renderer.xr.isPresenting ? 600 : SPK_MAX;
  if (spk.length >= cap) { const o = spk[(Math.random() * spk.length) | 0]; o.t = o.life; }
  spk.push({ p: p.clone(), v: v.clone(), t: 0, life, heat, g, fy, len, drag });
}
const _spM = new THREE.Matrix4(), _spQ = new THREE.Quaternion(), _spS = new THREE.Vector3(), _spC = new THREE.Color(), _spD = new THREE.Vector3();
const SPK_COL = [[1, 1, 0.9], [1, 0.9, 0.45], [1, 0.55, 0.12], [0.75, 0.16, 0.02], [0.25, 0.03, 0]];
function updateSpk(dt) {
  let n = 0;
  for (let i = spk.length - 1; i >= 0; i--) {
    const s = spk[i]; s.t += dt;
    if (s.t >= s.life) { spk[i] = spk[spk.length - 1]; spk.pop(); continue; }
    s.v.y -= s.g * dt; if (s.drag) s.v.multiplyScalar(Math.max(0, 1 - s.drag * dt));
    s.p.addScaledVector(s.v, dt);
    if (s.p.y < s.fy && s.v.y < 0) { s.p.y = s.fy + 0.005; s.v.y *= -0.32; s.v.x *= 0.5; s.v.z *= 0.5; if (Math.random() < 0.15 && s.heat > 0.4) addSparkSplit(s); }
  }
  for (const s of spk) {
    if (n >= SPK_MAX) break;
    const k = s.t / s.life, sp = s.v.length();
    if (sp > 1e-3) _spQ.setFromUnitVectors(_sz, _spD.copy(s.v).divideScalar(sp));
    _spS.set(1, 1, Math.min(0.55, 0.025 + sp * 0.011) * s.len);
    _spM.compose(s.p, _spQ, _spS); spkMesh.setMatrixAt(n, _spM);
    const h = Math.min(0.999, (1 - s.heat) + k) * (SPK_COL.length - 1), i0 = Math.floor(h), f = h - i0, a = SPK_COL[i0], b = SPK_COL[i0 + 1];
    const fade = Math.min(1, (1 - k) * 2.5);
    _spC.setRGB((a[0] + (b[0] - a[0]) * f) * fade, (a[1] + (b[1] - a[1]) * f) * fade, (a[2] + (b[2] - a[2]) * f) * fade);
    spkMesh.setColorAt(n, _spC); n++;
  }
  spkMesh.count = n;
  if (n) { spkMesh.instanceMatrix.needsUpdate = true; spkMesh.instanceColor.needsUpdate = true; }
}
function addSparkSplit(s) { for (let j = 0; j < 2; j++) addSpark(s.p, _spD.set(s.v.x + (Math.random() - 0.5) * 2, Math.abs(s.v.y) + Math.random() * 1.2, s.v.z + (Math.random() - 0.5) * 2), 0.2 + Math.random() * 0.3, s.heat * 0.7, 9.8, s.fy, 0.6); }
// szikra csokor: n db, dir körül (spread = 0..1 szórás; dir null = minden irányba)
function sparkBurst(p, n, dir, speed, spread = 0.5, life = 0.5, heat = 1, fy = null) {
  if (fy === null) fy = floorBelow(_ia.copy(p).setY(p.y + 0.2));
  for (let i = 0; i < n; i++) {
    _spD.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1); if (_spD.lengthSq() < 1e-3) _spD.set(0, 1, 0); _spD.normalize();
    if (dir) _spD.multiplyScalar(spread).add(dir).normalize();
    addSpark(p, _spD.multiplyScalar(speed * (0.35 + Math.random() * 0.9)), life * (0.5 + Math.random()), heat, 9.8, fy, 1);
  }
}
// ---- (v59) VILLANÁS: a lövés / robbanás bevilágítja a környezetét (a pályák sütött fényű felületein a FLASH shader, a lobbyban egy pontfény) ----
const flashLight = addLight(new THREE.PointLight(0xffb060, 0, 8, 2));
const flashSlots = [{ k: 0, T: 0, life: 1, s: 0, c: new THREE.Color() }, { k: 1, T: 0, life: 1, s: 0, c: new THREE.Color() }];
let flashL = { T: 0, life: 1, s: 0 };
function fxFlash(p, hex, rad, strength, life) {
  const sl = flashSlots[0].s * (1 - flashSlots[0].T) <= flashSlots[1].s * (1 - flashSlots[1].T) ? flashSlots[0] : flashSlots[1];
  sl.T = 0; sl.life = life; sl.s = strength; sl.c.setHex(hex);
  const U = sl.k ? FLASH.p1 : FLASH.p0, R = sl.k ? FLASH.r1 : FLASH.r0; U.value.copy(p); R.value = rad;
  if (strength * 6 >= flashL.s * (1 - flashL.T)) { flashLight.position.copy(p); flashLight.color.setHex(hex); flashLight.distance = rad * 1.2; flashL = { T: 0, life, s: strength * 6 }; }
}
function updateFlash(dt) {
  for (const sl of flashSlots) {
    sl.T = Math.min(1, sl.T + dt / sl.life);
    const k = sl.T >= 1 ? 0 : sl.s * Math.pow(1 - sl.T, 1.6) * (0.85 + Math.random() * 0.3);
    (sl.k ? FLASH.c1 : FLASH.c0).value.copy(sl.c).multiplyScalar(k);
  }
  flashL.T = Math.min(1, flashL.T + dt / flashL.life);
  flashLight.intensity = flashL.T >= 1 ? 0 : flashL.s * Math.pow(1 - flashL.T, 1.6);
}
// ---- robbanás ----
const boomFx = [];
const boomGeo = new THREE.SphereGeometry(1, 16, 10);
const scorchMarks = [];
// (v59) puha, gomolygó tűz / füst foltok (kamera felé néző sprite-ok, zajos szélű textúrával) a tömör gömbök helyett
function puffTex(seed, smoke) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28, d = r() * 30, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, rad = 18 + r() * 28;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    if (smoke) { gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); }
    else { gr.addColorStop(0, 'rgba(255,255,230,0.6)'); gr.addColorStop(0.4, 'rgba(255,200,90,0.35)'); gr.addColorStop(1, 'rgba(255,80,0,0)'); }
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const FIRE_TX = [1, 2, 3].map(i => puffTex(i * 7919, false)), SMOKE_TX = [1, 2, 3].map(i => puffTex(i * 104729, true));
function doBoom(p, from) {
  botNoise(p, 34); bdBoom(p);
  const mk = (col, s, life, v, op, grow) => {
    const c = new THREE.Color(col), smoke = c.r + c.g + c.b < 0.9;
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: (smoke ? SMOKE_TX : FIRE_TX)[(Math.random() * 3) | 0], color: col, transparent: true, opacity: op, depthWrite: false, fog: true, blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending, rotation: Math.random() * 6.28 }));
    m.position.copy(p); m.scale.setScalar(s * 2.6); scene.add(m); boomFx.push({ m, t: 0, life, v, op, grow, s: s * 2.6 });
  };
  mk(0xfff6d0, 0.3, 0.16, new THREE.Vector3(), 1, 22);
  for (let i = 0; i < 12; i++) mk([0xff7a1a, 0xffc040, 0xff4a10][i % 3], 0.18 + Math.random() * 0.24, 0.45 + Math.random() * 0.45, new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(6), 0.9, 2.6);
  fxFlash(p, 0xff8a30, 15, 1.5, 0.6);
  for (let i = 0; i < 14; i++) mk(i % 3 ? 0x1a1816 : 0x3a3430, 0.3 + Math.random() * 0.35, 2.8 + Math.random() * 2.2, new THREE.Vector3((Math.random() - 0.5) * 2.2, 0.7 + Math.random() * 1.6, (Math.random() - 0.5) * 2.2), 0.6, 1.5);
  // (v45) szikrák MINDEN irányba (gravitációval, pattognak a padlón), izzó törmelék, parázs, lökéshullám, villanás
  const fy0 = floorBelow(_ia.copy(p).setY(p.y + 0.3));
  // (v59) sokkal több szikra MINDEN irányba (gömb alakban, egy része gyors 'csík', egy része lassabb izzó darab)
  const NS = renderer.xr.isPresenting ? 150 : 260;
  for (let i = 0; i < NS; i++) {
    const dir = _ic.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1); if (dir.lengthSq() < 1e-3) dir.set(0, 1, 0); dir.normalize(); dir.y = dir.y * 0.85 + 0.2;
    const fast = i % 3 !== 0;
    addSpark(p, dir.multiplyScalar(fast ? 8 + Math.random() * 14 : 3 + Math.random() * 6), fast ? 0.5 + Math.random() * 0.9 : 1.2 + Math.random() * 1.6, fast ? 1 : 0.8, 9.8, fy0 + 0.01, fast ? 1.2 : 0.6, fast ? 0.6 : 0.25);
  }
  // másodlagos késleltetett szikra esők (a lehulló izzó darabokból)
  for (let w = 1; w <= 2; w++) setTimeout(() => { for (let i = 0; i < 25; i++) { const q = _ia.copy(p).add(_ib.set((Math.random() - 0.5) * 2.2, Math.random() * 1.4, (Math.random() - 0.5) * 2.2)); addSpark(q, _ib.set((Math.random() - 0.5) * 3, Math.random() * 3, (Math.random() - 0.5) * 3), 0.4 + Math.random() * 0.6, 0.75, 9.8, fy0 + 0.01, 0.7); } }, w * 140);
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(chunkGeo, debrisMats[i % debrisMats.length]); const s = 0.025 + Math.random() * 0.045; m.scale.set(s, s * (0.5 + Math.random()), s);
    m.position.copy(p); scene.add(m);
    const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.2, Math.random() - 0.5).normalize().multiplyScalar(4 + Math.random() * 6);
    sparkFx.push({ m, v, t: 0, life: 3 + Math.random() * 2, fy: fy0, kind: 'd', av: new THREE.Vector3(Math.random() * 14, Math.random() * 14, Math.random() * 14) });
  }
  // parázs: lassan felszálló izzó pontok (a szikra rendszerben, kis gravitációval)
  for (let i = 0; i < 40; i++) addSpark(_ia.copy(p).add(_ib.set(Math.random() - 0.5, Math.random() * 0.5, Math.random() - 0.5).multiplyScalar(1.6)), _ib.set((Math.random() - 0.5) * 0.6, 0.4 + Math.random() * 1.0, (Math.random() - 0.5) * 0.6), 2.2 + Math.random() * 2.5, 0.55, -0.15, fy0 + 0.01, 0.12, 0.3);
  if (p.y - fy0 < 1.5) {
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd8a0, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, fy0 + 0.03, p.z); ring.scale.setScalar(0.2); scene.add(ring);
    sparkFx.push({ m: ring, v: new THREE.Vector3(), t: 0, life: 0.5, fy: fy0, kind: 'r' });
  }
  { getHead(_ib); const dd = _ib.distanceTo(p); boomFlash = Math.max(boomFlash, Math.max(0, 1 - dd / 22)); if (desk.on) deskShake = Math.max(deskShake, Math.max(0, 1 - dd / 12)); }
  // perzselés a padlón
  if (p.y < 1.2) {
    const fy = floorBelow(_ia.copy(p).setY(p.y + 0.3));
    const d = addDecal(bloodTex(Math.floor(Math.random() * 999), 'splat'), 2.2, 2.2, V(p.x, fy, p.z), V(0, 1, 0), { color: 0x151210, opacity: 0.85, rotZ: Math.random() * 6 });
    scorchMarks.push(d); while (scorchMarks.length > 10) scene.remove(scorchMarks.shift());
  }
  if (!playSound('dynBig', p, 3.2)) { beep(160, 0.25, 0.12, 'sawtooth'); beep(45, 0.9, 0.18, 'sawtooth'); beep(28, 1.3, 0.16, 'square'); }
  // én: a robbanás közelében meghalsz / elrepülsz (máshol csak a saját dinamitod sebez, vagy játékban / PVP zónában)
  if (!me.dead) {
    getHead(_ib); _ib.y -= 0.35; const d = _ib.distanceTo(p);
    if (d < 6) for (const h of hands) haptic(h, Math.min(1, (6 - d) / 3), 250);
    if (d < 3.6 && !(ECO && ECO.noFire(_ib)) && (from === myIdOr() || game.mine || inPvpZone(p))) {
      const dir = _ic.subVectors(_ib, p); dir.y = Math.max(dir.y, 0) + 0.5; dir.normalize();
      if (d < 1.7) { vel.copy(dir).multiplyScalar(9); dieMe('tear'); }
      else {
        const k = (3.6 - d) / 1.9;
        for (const h of hands) h.touching = false; wasTouching = false; velHistory.length = 0;
        vel.addScaledVector(dir, 10 * k); if (vel.length() > 13) vel.setLength(13); me.flungT = 1.2;
        me.flash = Math.max(me.flash, 0.6 * k); me.dmg += 0.55 * k; if (me.dmg >= 0.999) dieMe('tear');
      }
    }
  }
  for (const n of npcs) {
    if (!n.alive) continue;
    const d = n.head.distanceTo(p); const dir = n.head.clone().sub(p); dir.y = Math.max(dir.y, 0) + 0.5; dir.normalize();
    if (d < 1.9) killNPC(n, 'tear', dir.multiplyScalar(7));
    else if (d < 3.9) { n.vel.addScaledVector(dir, 8 * (3.9 - d) / 2); n.flying = true; n.downUntil = gameT + 3; n.thrower = null; n.heldOff = null; }
  }
  for (const L of looseItems) { const d = L.m.position.distanceTo(p); if (d < 3.5 && d > 1e-3) { L.v.addScaledVector(_ic.subVectors(L.m.position, p).normalize(), 9 * (3.5 - d) / 3.5); L.v.y += 2.5; L.av.multiplyScalar(3).addScalar(4); } }
  for (const g of gore) { if (g.held) continue; const d = g.mesh.position.distanceTo(p); if (d < 3.5 && d > 1e-3) { g.v.addScaledVector(_ic.subVectors(g.mesh.position, p).normalize(), 8 * (3.5 - d) / 3.5); g.v.y += 2; } }
}
const sparkGeo = new THREE.BoxGeometry(0.012, 0.012, 0.09);
const ringGeo = new THREE.RingGeometry(0.85, 1, 40);
const debrisMats = [0x2a2622, 0x4a4038, 0x7a3a10].map(c => new THREE.MeshLambertMaterial({ color: c, emissive: c === 0x7a3a10 ? 0x501800 : 0x000000 }));
const sparkFx = [];
let boomFlash = 0, deskShake = 0;
const _sz = new THREE.Vector3(0, 0, 1);
function updateSparks(dt) {
  if (boomFlash > 0) { boomFlash = Math.max(0, boomFlash - dt * 2.8); hemi.intensity = hemiNow + boomFlash * 3.5; hemi.color.setRGB(0.82 + boomFlash * 0.18, 0.86 - boomFlash * 0.2, 0.8 - boomFlash * 0.5); }
  else if (hemi.intensity !== hemiNow) { hemi.intensity = hemiNow; hemi.color.setHex(0xd2dccd); }
  for (let i = sparkFx.length - 1; i >= 0; i--) {
    const s = sparkFx[i]; s.t += dt; const k = s.t / s.life;
    if (k >= 1) { scene.remove(s.m); if (s.kind !== 'd') s.m.material.dispose(); sparkFx.splice(i, 1); continue; }
    if (s.kind === 'r') { s.m.scale.setScalar(0.2 + 4.5 * Math.sqrt(k)); s.m.material.opacity = 0.7 * (1 - k); continue; }
    if (s.kind === 'e') { s.v.y -= 0.15 * dt; s.v.x += (Math.random() - 0.5) * dt; s.v.z += (Math.random() - 0.5) * dt; s.m.position.addScaledVector(s.v, dt); s.m.material.opacity = (1 - k) * (0.5 + 0.5 * Math.random()); continue; }
    s.v.y -= 9.8 * dt; s.m.position.addScaledVector(s.v, dt);
    if (s.m.position.y < s.fy + 0.01 && s.v.y < 0) { s.m.position.y = s.fy + 0.01; s.v.y *= -0.35; s.v.x *= 0.6; s.v.z *= 0.6; }
    if (s.kind === 's') {
      const sp = s.v.length(); if (sp > 1e-3) s.m.quaternion.setFromUnitVectors(_sz, _ic.copy(s.v).divideScalar(sp));
      s.m.scale.set(1, 1, 0.4 + sp * 0.12); s.m.material.opacity = 1 - k * k;
      if (k > 0.5) s.m.material.color.lerp(_sparkRed, dt * 3);
    } else { s.m.rotation.x += s.av.x * dt; s.m.rotation.y += s.av.y * dt; s.av.multiplyScalar(s.m.position.y < s.fy + 0.05 ? Math.exp(-6 * dt) : 1); if (k > 0.85) s.m.scale.multiplyScalar(1 - dt * 4); }
  }
}
const _sparkRed = new THREE.Color(0xa01800);
// ---- (v59) RÉSZLETES TORKOLATTŰZ: csillag alakú villanás, a csőből kicsapó láng nyelvek (3 síkban), szikra zápor, gomolygó füst ----
function flameTongueTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
  for (let k = 0; k < 3; k++) {
    g.beginPath(); g.moveTo(32, 256);
    for (let y = 256; y >= 0; y -= 16) { const w = (y / 256) * (20 - k * 5) + 2; g.lineTo(32 - w * (0.6 + Math.random() * 0.6), y); }
    for (let y = 0; y <= 256; y += 16) { const w = (y / 256) * (20 - k * 5) + 2; g.lineTo(32 + w * (0.6 + Math.random() * 0.6), y); }
    g.closePath(); const gr = g.createLinearGradient(0, 256, 0, 0);
    gr.addColorStop(0, `rgba(255,255,235,${0.9 - k * 0.2})`); gr.addColorStop(0.35, `rgba(255,210,90,${0.8 - k * 0.2})`); gr.addColorStop(0.75, 'rgba(255,110,20,0.45)'); gr.addColorStop(1, 'rgba(200,40,0,0)');
    g.fillStyle = gr; g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function starTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.2, 'rgba(255,220,120,0.8)'); gr.addColorStop(0.5, 'rgba(255,120,20,0.25)'); gr.addColorStop(1, 'rgba(255,80,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + Math.random() * 0.3, L = 40 + Math.random() * 24; g.save(); g.translate(64, 64); g.rotate(a); const sg = g.createLinearGradient(0, 0, L, 0); sg.addColorStop(0, 'rgba(255,240,180,0.9)'); sg.addColorStop(1, 'rgba(255,120,0,0)'); g.fillStyle = sg; g.beginPath(); g.moveTo(0, -4); g.lineTo(L, 0); g.lineTo(0, 4); g.fill(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const MZ = { tongue: null, star: null, geo: null };
function muzzleFx(o, d, big) {
  if (!MZ.tongue) { MZ.tongue = [flameTongueTex(), flameTongueTex()]; MZ.star = starTex(); MZ.geo = new THREE.PlaneGeometry(1, 1); MZ.geo.translate(0, 0.5, 0); }
  const S = big ? 1.7 : 1, q = new THREE.Quaternion().setFromUnitVectors(_ia.set(0, 1, 0), d);
  // láng nyelvek: 3 sík a cső tengelye körül + kisebb oldalsó nyelvek
  const n = big ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(MZ.geo, new THREE.MeshBasicMaterial({ map: MZ.tongue[i % 2], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    const side = i >= 3; m.quaternion.copy(q);
    if (side) m.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(_ib.set(Math.cos(i * 2), 0, Math.sin(i * 2)).normalize(), 0.9 + Math.random() * 0.4));
    m.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(_ib.set(0, 1, 0), i * Math.PI / 3 + Math.random() * 0.4));
    m.position.copy(o).addScaledVector(d, 0.01);
    const len = (side ? 0.12 : 0.22 + Math.random() * 0.12) * S; m.scale.set(len * 0.38, len, 1);
    scene.add(m); boomFx.push({ m, t: 0, life: 0.05 + Math.random() * 0.035, v: new THREE.Vector3(), op: 1, grow: 0, s: null });
  }
  // csillag villanás (a kamera felé néz)
  const st = new THREE.Sprite(new THREE.SpriteMaterial({ map: MZ.star, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, rotation: Math.random() * 6.28, fog: false }));
  st.position.copy(o).addScaledVector(d, 0.04 * S); const ss = 0.16 * S; st.scale.setScalar(ss); scene.add(st);
  boomFx.push({ m: st, t: 0, life: 0.06, v: new THREE.Vector3(), op: 1, grow: 0.6, s: ss });
  // szikrák a csőből (gyors csíkok előre + lassabb izzó pöttyök)
  sparkBurst(_ia.copy(o).addScaledVector(d, 0.03), big ? 36 : 16, d, big ? 13 : 10, big ? 0.32 : 0.22, 0.18, 1);
  sparkBurst(_ia.copy(o).addScaledVector(d, 0.03), big ? 12 : 6, d, 3, 0.8, 0.5, 0.75);
  // füst: a cső elől gomolyog előre-felfelé, lassan szétterül
  const ns = big ? 9 : 5;
  for (let i = 0; i < ns; i++) {
    const sm = new THREE.Sprite(new THREE.SpriteMaterial({ map: SMOKE_TX[i % 3], color: i % 2 ? 0x8a8680 : 0x6a6660, transparent: true, opacity: 0.55, depthWrite: false, rotation: Math.random() * 6.28 }));
    const f = i / ns; sm.position.copy(o).addScaledVector(d, (0.03 + f * 0.35) * S); const s0 = (0.05 + f * 0.05) * S; sm.scale.setScalar(s0); scene.add(sm);
    const v = d.clone().multiplyScalar((0.9 - f * 0.6) * S).add(_ib.set((Math.random() - 0.5) * 0.25, 0.18 + Math.random() * 0.25, (Math.random() - 0.5) * 0.25));
    boomFx.push({ m: sm, t: 0, life: 1.4 + Math.random() * 1.4 * S, v, op: 0.55 - f * 0.15, grow: 5 + Math.random() * 3, s: s0 });
  }
}
function updateBoomFx(dt) {
  updateEjects(dt);
  updateRegens(dt);
  updateSparks(dt); updateSpk(dt); updateFlash(dt);
  for (let i = boomFx.length - 1; i >= 0; i--) {
    const f = boomFx[i]; f.t += dt;
    const k = f.t / f.life;
    if (k >= 1) { scene.remove(f.m); f.m.material.dispose(); boomFx.splice(i, 1); continue; }
    f.m.position.addScaledVector(f.v, dt); f.v.multiplyScalar(Math.exp(-2.5 * dt));
    if (f.s != null) f.m.scale.setScalar(f.s * (1 + f.grow * Math.sqrt(k)));
    f.m.material.opacity = f.op * (1 - k);
  }
}
// lövés látványa (mindenkinél): torkolattűz + nyomjelző csík + szikra a falon
const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffe8a0, transparent: true, opacity: 0.8, depthWrite: false });
const tracerGeo = new THREE.CylinderGeometry(0.004, 0.004, 1, 5); tracerGeo.rotateX(Math.PI / 2); tracerGeo.translate(0, 0, -0.5);
function onItemShot(ev) {
  if (!ev.nf && typeof BS !== 'undefined') botNoise(V3(ev.o), ev.sl ? 5 : 24);
  const o = V3(ev.o), d = V3(ev.d).normalize(), l = +ev.l || 1;
  const tr = new THREE.Mesh(tracerGeo, tracerMat.clone()); tr.position.copy(o); tr.scale.set(1, 1, l); tr.quaternion.setFromUnitVectors(_ia.set(0, 0, -1), d); scene.add(tr);
  boomFx.push({ m: tr, t: 0, life: 0.09, v: new THREE.Vector3(), op: 0.8, grow: 0, s: 1 });
  if (!ev.nf && !ev.q && !ev.sl) { fxFlash(_ia.copy(o).addScaledVector(d, 0.1), 0xffc070, 8, 1.1, 0.1); muzzleFx(o, d, false); }
  tr.scale.z = l; // (a hossz megmarad, a growt nem használjuk)
  if (ev.w) {
    // falba / padlóba csapódik: por és szikra (NEM vér)
    const hp = o.clone().addScaledVector(d, l - 0.02);
    sparkBurst(hp, ev.q ? 5 : 12, d.clone().negate(), 5, 0.9, 0.35, 0.95);
    for (let k = 3; k < 7; k++) {
      const spark = k < 3, m = new THREE.Mesh(boomGeo, new THREE.MeshBasicMaterial({ color: spark ? 0xffd080 : 0x8a8478, transparent: true, opacity: spark ? 1 : 0.6, depthWrite: false }));
      m.position.copy(hp); const s = spark ? 0.008 : 0.02 + Math.random() * 0.02; m.scale.setScalar(s); scene.add(m);
      const v = d.clone().multiplyScalar(-1.2).add(_ia.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(spark ? 3 : 0.8));
      boomFx.push({ m, t: 0, life: spark ? 0.25 : 0.7 + Math.random() * 0.4, v, op: spark ? 1 : 0.6, grow: spark ? 0 : 2.5, s });
    }
  }
  if (!ev.q) playSound(ev.sl ? 'silShot' : ev.g ? 'rifShot' : 'rev', o, ev.sl ? 1 : ev.g ? 2.8 : 2.4);      // (v70) a puskának saját lövés hangja van
}
// távoli játékosok kezében lévő tárgyak
const _riV = new THREE.Vector3();
function remoteItemsUpdate(r) {
  remoteBackUpdate(r);
  const mk = r.m === 0; syncHat(r.avatar, mk ? r.ht : ''); syncHat(r.avatar, mk ? r.fc : '', 'face');   // (v58) a szörnyön nincs kalap   // (v51) kalap, (v55) arc kiegészítő
  if (!r.items) r.items = [null, null];
  const codes = Array.isArray(r.it) && !r.d ? r.it : [0, 0];
  for (let s = 0; s < 2; s++) {
    const c = codes[s] | 0, k = itKey(c), kat = Array.isArray(r.ia) ? (r.ia[s] | 0) & 65535 : 0;
    let m = r.items[s];
    if (m && (!k || m.userData.k !== k || (m.userData.at | 0) !== kat)) { scene.remove(m); m = r.items[s] = null; }
    if (!k) continue;
    if (!m) { m = r.items[s] = makeItemMesh(k, kat); scene.add(m); }
    m.position.copy(s === 0 ? r.l : r.r);
    const q = Array.isArray(r.iq) && Array.isArray(r.iq[s]) ? r.iq[s] : null;
    if (q) m.quaternion.set(q[0], q[1], q[2], q[3]).normalize(); else if (s === 0 ? r.lq : r.rq) m.quaternion.copy(s === 0 ? r.lq : r.rq);
    { const o = r.ip && Array.isArray(r.ip[s]) ? r.ip[s] : null; if (o && Math.abs(o[0]) + Math.abs(o[1]) + Math.abs(o[2]) < 1.5) m.position.add(_riV.set(+o[0] || 0, +o[1] || 0, +o[2] || 0)); }   // (v58) pumpánál fogva
    if (k === 'shotgun') { if (!m.userData.pumpM) m.userData.pumpM = m.getObjectByName('pump'); const po = r.po ? Math.max(0, Math.min(SG_PUMP_BACK, +r.po[s] || 0)) : 0; if (m.userData.pumpM) m.userData.pumpM.position.z = SG_PUMP_Z + po; }
    if (k === 'rifle') { if (!m.userData.boltM) m.userData.boltM = m.getObjectByName('bolt'); const po = r.po ? Math.max(0, Math.min(E8.RF.back, +r.po[s] || 0)) : 0, B8 = m.userData.boltM; if (B8) { B8.position.z = po; B8.rotation.z = po > 0.004 ? 1.05 : 0; } }
    if (k === 'firework' && itLit(c) && ECO) ECO.fwFx(m);
    if (k === 'dynamite') setFuseVis(m, itLit(c) ? FUSE_T * 0.5 : null);
  }
  // bal kézen tartott tárgy
  const hc = r.d ? 0 : r.hs | 0, hk = itKey(hc), hat8 = (r.ha | 0) & 65535;
  if (r.hsMesh && (!hk || r.hsMesh.userData.k !== hk || (r.hsMesh.userData.at | 0) !== hat8)) { scene.remove(r.hsMesh); r.hsMesh = null; }
  if (hk && r.lq) { if (!r.hsMesh) { r.hsMesh = makeItemMesh(hk, hat8); scene.add(r.hsMesh); } r.hsMesh.scale.setScalar(HOLSTER_SCALE[hk] || 0.7); if (r.wear8 && r.wear8.patch && r.wear8.patch.visible) ECO.placeWrist(r.hsMesh, r.lq, r.l, r.avatar); else placeHolster({ m: r.hsMesh }, { gq: r.lq, vis: r.l }); if (hk === 'dynamite') setFuseVis(r.hsMesh, itLit(hc) ? FUSE_T * 0.5 : null); }
  // égő dinamit hangja (kézben / bal kézen)
  if (!r.dynSnd) r.dynSnd = [null, null, null];
  const lits = [codes[0] | 0, codes[1] | 0, hc].map(c => itLit(c) && itKey(c) === 'dynamite');
  const pp = [r.l, r.r, r.hsMesh ? r.hsMesh.position : r.l];
  for (let s = 0; s < 3; s++) {
    if (lits[s] && !r.dynSnd[s]) r.dynSnd[s] = startFuseSound(pp[s], FUSE_T);
    else if (!lits[s] && r.dynSnd[s]) { r.dynSnd[s].stop(); r.dynSnd[s] = null; }
    if (r.dynSnd[s]) r.dynSnd[s].move(pp[s]);
  }
}
const _misV = new THREE.Vector3();
function myItemState() {
  const L = handBySide('left'), R = handBySide('right');
  const code = h => h.item && h.item.k !== 'glow' ? itCode(h.item.k, h.item.fuse != null) : 0, atOf = h => h.item ? h.item.at | 0 : 0;
  const qq = h => { if (!h.item) return 0; const q = h.item.m.quaternion; return [r3(q.x), r3(q.y), r3(q.z), r3(q.w)]; };
  const H = me.holster || null;
  const hs = H ? itCode(H.k, H.fuse != null) : 0, ha = H ? H.at | 0 : 0, ba = [me.back.shotgun ? me.back.shotgun.at | 0 : 0, me.back.rifle ? me.back.rifle.at | 0 : 0];
  const bk = backCode();
  const ipOf = h => h.item && h.item.pumpHold && !desk.on ? A3(_misV.subVectors(h.item.m.position, h.vis)) : 0;   // (v58) a pumpánál fogott puska el van tolva a kézhez képest
  const poOf = h => h.item && isLongK(h.item.k) ? r3(h.item.pumpVis || 0) : 0;
  return (L.item || R.item) ? { it: [code(L), code(R)], ia: [atOf(L), atOf(R)], iq: [qq(L), qq(R)], ip: [ipOf(L), ipOf(R)], po: [poOf(L), poOf(R)], hs, bk, ha, ba } : { it: 0, iq: 0, hs, bk, ha, ba };
}
// PC: X a közelben = felveszi a tárgyat (oszlopról másolat, vagy a földről), G = eldobja
function deskItemPick() {
  if (me.dead) return false;
  const h = itemFree(handBySide('right')) ? handBySide('right') : itemFree(handBySide('left')) ? handBySide('left') : null;
  if (!h) return false;
  getHead(_ia);
  let best = null, bd = 1.9, loose = null;
  for (const pl of PILLARS) { const d = Math.hypot(pl.p.x - _ia.x, pl.p.z - _ia.z); if (d < bd) { bd = d; best = pl; loose = null; } }
  for (const L of looseItems) { if (L.ln && L.owner !== myIdOr()) continue; const d = L.m.position.distanceTo(_ia); if (d < bd + 0.2) { bd = d - 0.2; loose = L; best = null; } }
  { camera.getWorldDirection(_ib); let bp = 0.22; for (const L of looseItems) { if (L.ln && L.owner !== myIdOr()) continue; _ic.subVectors(L.m.position, _ia); const t = _ic.dot(_ib); if (t <= 0 || t > 2.4) continue; const d = _ic.addScaledVector(_ib, -t).length(); if (d < bp) { bp = d; loose = L; best = null; } } }      // (v68) amire nézel, azt veszi fel
  if (best) { if (canTake(h, best.k)) giveItem(h, best.k); return true; }
  if (loose) { if (canTake(h, loose.k)) pickLoose(h, loose); return true; }
  return false;
}
function deskItemDrop() { for (const h of hands) if (h.item) { placeHeldItem(h, h.item); dropItem(h, true, true); return true; } return false; }
// ---- (v48) CSUKLÓ TARTÓ (csak a SAND BOX-ban, a pirulát nem lehet) ----
//  VR: X = a kezedben lévő tárgy a BAL CSUKLÓD FÖLÉ kerül (az alkarodra). Onnan a jobb kezeddel (MARKOLAT)
//      bármikor kivehetsz egy ÚJ példányt (ha elfogy / elhasználod) – a csuklódon megmarad. Újra X üres kézzel = leszedi.
//  PC: Y = ugyanez (fel / le), F = egy új példány a jobb kezedbe.
const _hov = new THREE.Vector3();
const HOLSTER_SCALE = { hammer: 0.75, axe: 0.65, pickaxe: 0.65, revolver: 0.75, branch: 0.5, dynamite: 0.8, sword: 0.45 };
const HOLSTER_OFF = new THREE.Vector3(0, 0.05, 0.17);     // a csukló fölött, az alkar hátán
// (v56) a SAND BOX-ban és a PVP játékban (a pályán) lehet a hátadra / csuklódra tenni
const pvpMine = () => game.mine && game.mode === 'pvp' && game.ph === 'play';
const storeZone = p => inSandArea(p) || (pvpMine() && inMapArea(p));
function holsterOK() { return !me.dead && storeZone(getHead(_hov)); }
function holsterStore(h) {
  const it = h.item; if (!it || !storable(it.k) || (me.holster && me.holster.real && !BACK_KEYS.includes(it.k))) { beep(200, 0.08, 0.05, 'square'); return false; }
  if (BACK_KEYS.includes(it.k)) return backStore(h);            // (v50) a puska és a kard a hátadra
  if (it.k === 'dynamite' && it.fuse != null) { beep(200, 0.08, 0.05, 'square'); return false; }   // égő dinamitot nem
  if (me.holster) holsterRemove(true);
  h.item = null; h.busy = false; if (it.snd) { it.snd.stop(); it.snd = null; }
  scene.remove(it.m);
  const m = makeItemMesh(it.k); m.scale.setScalar(HOLSTER_SCALE[it.k] || 0.7); scene.add(m);
  me.holster = { k: it.k, m };
  placeHolster(me.holster, handBySide('left'));
  haptic(handBySide('left'), 0.6, 60);
  if (!(it.k === 'dynamite' && playSound('dynTake', m.position, 1))) beep(380, 0.06, 0.05, 'square');
  return true;
}
function holsterRemove(quiet) {
  const it = me.holster; if (!it || it.real) return;
  me.holster = null; scene.remove(it.m);
  if (!quiet) beep(260, 0.06, 0.05, 'square');
}
function holsterDraw(h) {          // egy új példány a csuklóról
  const it = me.holster; if (!it || !h || !itemFree(h)) return false;
  if (it.real) return ECO.draw(h, it);
  giveItem(h, it.k); h.item.cool = Math.max(h.item.cool, 0.15);
  return true;
}
// (v51) PC F: egy új példány – a hátadról vagy a csuklódról (ha több is van, felváltva)
function deskStoredDraw() {
  const opts = BACK_KEYS.filter(k => me.back[k]); if (me.holster) opts.push('H');
  if (!opts.length) return false;
  me.drawIdx = ((me.drawIdx | 0) + 1) % opts.length; const o = opts[me.drawIdx];
  const h = itemFree(handBySide('right')) ? handBySide('right') : handBySide('left');
  return o === 'H' ? holsterDraw(h) : backDraw(h, o);
}
function holsterButton() {
  if (ECO && ECO.wearButton()) return true;       // (v68) igazi tárgyak: tapasszal
  if (!holsterOK()) return false;
  const h = hands.find(x => x.item && storable(x.item.k));
  if (h) return holsterStore(h);
  if (hands.some(x => x.item)) { beep(200, 0.08, 0.05, 'square'); return false; }   // (v56) kardot / pirulát nem lehet eltenni
  // (v51) üres kézzel a gomb (VR: X, PC: Y) LESZEDI a hátadról / csuklódról, amit odatettél
  const any = Object.keys(me.back).length > 0 || !!me.holster;
  if (any) { backRemoveAll(); if (me.holster) holsterRemove(); return true; }
  return false;
}
function placeHolster(it, L) {
  if (it.real && me.patch && ECO) { ECO.placeWrist(it.m, L.gq, L.vis, myFPAvatar); return; }      // (v68) a tapaszon, az alkar tetején fekszik
  it.m.quaternion.copy(L.gq).multiply(_iq2.setFromAxisAngle(_YAX, Math.PI));
  it.m.position.copy(L.vis).add(_ia.copy(HOLSTER_OFF).applyQuaternion(L.gq));
  it.m.updateMatrixWorld(true);
}
function updateHolster(dt) {
  if (!desk.on && handBySide('left').xDown) holsterButton();
  const it = me.holster; if (!it) return;
  const L = handBySide('left');
  if (!it.real && (!storeZone(getHead(_hov)) || me.dead || armGone(L))) { holsterRemove(true); return; }
  placeHolster(it, L);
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
const NPC_SPOTS = [[15.5, 18], [19.5, 18], [23.5, 18], [15.5, 24], [19.5, 24], [23.5, 24]];
const NPC_COLORS = [5, 2, 4, 6, 1, 3];
const npcs = NPC_SPOTS.map(([x, z], i) => ({
  i, id: 'n' + i, home: new THREE.Vector3(x, 0, z), head: new THREE.Vector3(), vel: new THREE.Vector3(),
  flying: false, alive: true, cs: 0, ss: 0, avatar: null, tag: null, heldOff: null, holdKey: null, thrower: null, throwT: 0,
  missing: 0, bleedT: 0,
}));
// ---- (v67) BOTOK a titkos laborban: az npcs lista végén (így lőni, vágni, megfogni, eldobni ugyanúgy lehet őket) ----
const BOT_MAX = 14, BOT_N0 = NPC_SPOTS.length, BOT_XMAX = 7.4;      // BOT_XMAX: ennél közelebb nem mehetnek az ajtóhoz; (v68) a safe zone-ba sem (botOut)
const _boV = new THREE.Vector3();
function botOut(p, v) {                  // (v68) a safe zone széléhez visszatolja
  if (!inSafe8(p, 0.35)) return false;
  let best = 1e9; for (const r of SAFE8) if (inRect(p, r, 0.35)) for (const [a, w] of [['x0', -1], ['z1', 1]]) { const c = a === 'x0' ? r.x0 - 0.36 : r.z1 + 0.36; const d = Math.abs((a === 'x0' ? p.x : p.z) - c); if (d < best && !(a === 'x0' && c < -104)) { best = d; _boV.copy(p); if (a === 'x0') _boV.x = c; else _boV.z = c; void w; } }
  if (best < 1e9) p.copy(_boV); if (v) { v.x = 0; v.z = 0; } return true;
}
for (let k = 0; k < BOT_MAX; k++) npcs.push({
  i: BOT_N0 + k, id: 'b' + k, bot: true, home: new THREE.Vector3(), head: new THREE.Vector3(), vel: new THREE.Vector3(), q: new THREE.Quaternion(),
  flying: false, alive: false, cs: 0, ss: 0, avatar: null, tag: { visible: false, position: new THREE.Vector3() }, heldOff: null, holdKey: null, thrower: null, throwT: 0,
  missing: 0, bleedT: 0, cfg: 0, gen: 0, mon: 0, w: '', shown: false, sp: false, respT: 0, dieT: -99, drop: 0.75,
});
const bots = npcs.slice(BOT_N0);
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
    if (n.bot) continue;
    n.avatar = createAvatar(COLORS[NPC_COLORS[n.i]].hex, { layer: 0 });
    scene.add(n.avatar.root);
    n.tag = makeNameTag('NPC ' + (n.i + 1)); scene.add(n.tag);
    const wasAlive = n.alive; spawnNPC(n);
    if (!wasAlive) { n.alive = false; n.avatar.root.visible = false; n.tag.visible = false; }
  }
}
const _nl = new THREE.Vector3(), _nr = new THREE.Vector3(), _nc = new THREE.Vector3(), _nb = new THREE.Vector3();
const _npH = new THREE.Vector3();
function updateNPCs(dt) {
  getHead(_npH);
  for (const n of npcs) {
    if (!n.avatar || (n.bot && !n.sp)) continue;      // (v67) a botokat csak akkor, ha viszik / repülnek / fekszenek
    n.avatar.root.visible = n.alive; n.tag.visible = n.alive;
    if (!n.alive) continue;
    // (v50) messze vagy és nyugodtan áll: nem számoljuk és nem rajzoljuk (VR gyorsítás)
    if (n.head.distanceTo(_npH) > 20 && !n.flying && n.vel.lengthSq() < 0.02 && !(n.downUntil > gameT) && !(n.bleedT > 0) && !holderOf(n.id, false)) { n.avatar.root.visible = false; n.tag.visible = false; continue; }
    if (n.throwT > 0) n.throwT -= dt;
    colliders = nearColliders(collidersAt(n.head), n.head, 2.4);      // (v67) csak a közeli falak, ott, ahol az NPC éppen van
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
      if (n.head.y < -10) { if (n.bot) { killNPC(n, 'c', null, true); continue; } spawnNPC(n); }
    }
    // leütve fekszik, vagy repül (eldobták / meglökték): rongybaba
    const down = n.downUntil > gameT;
    if (!hp && (down || n.flying || (n.flop && n.flop.tilt > 0.02))) {
      flopAvatar(n.avatar, flopState(n), n.head, n.q || npcQuat, down, dt, n.id, down || n.flying, n.vel);
      bleedFx(n.avatar, dt);
      n.tag.position.copy(n.head); n.tag.position.y += NAME_TAG_UP;
      continue;
    }
    n.flop = null;
    // póz: lógó / földön támaszkodó kezek
    if (hp) { _nl.set(n.head.x - 0.3, n.head.y - 0.6, n.head.z); _nr.set(n.head.x + 0.3, n.head.y - 0.6, n.head.z); }
    else { _nl.set(n.head.x - 0.32, n.head.y - drop + 0.1, n.head.z - 0.3); _nr.set(n.head.x + 0.32, n.head.y - drop + 0.1, n.head.z - 0.3); }
    n.avatar.update(n.head, n.q || npcQuat, { p: _nl, q: null, f: [0.3, 0.5, 0.5] }, { p: _nr, q: null, f: [0.3, 0.5, 0.5] }, dt);
    bleedFx(n.avatar, dt);
    n.tag.position.copy(n.head); n.tag.position.y += NAME_TAG_UP;
  }
}
function killNPC(n, cause, v, silent, pl) {
  if (!n.alive) return;
  n.alive = false;
  if (n.bot) botDied(n, silent);
  if (cause === 'slam') playSound('hit', n.head, 1.4);
  if (!silent) deathSnd(n.head, n.mon || n.m);
  for (const h of hands) if (h.grab && h.grab.id === n.id) { h.grab = null; h.busy = false; }
  if (n.avatar && !silent && cause === 'slice' && Array.isArray(pl)) {   // (v48) karddal kettévágva
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(pl[0], pl[1], pl[2]).normalize(), new THREE.Vector3(pl[3], pl[4], pl[5]));
    spawnSliceGore(sliceNPCPieces(n.avatar.explode(false), plane), plane, new THREE.Vector3(pl[3], pl[4], pl[5]), v || n.vel);
  } else if (n.avatar && !silent) {
    const pieces = n.avatar.explode(cause === 'decap' || cause === 'bleed');
    _nc.copy(n.head); _nc.y -= 0.35;
    spawnGore(pieces, _nc, cause, v || n.vel);
  }
  if (n.avatar) { n.avatar.root.visible = false; n.avatar.clearMarks(); }
  if (n.tag) n.tag.visible = false;
}

// ============================================================
//  (v67) BOTOK: csak a titkos laborban élnek, legfeljebb 14 egyszerre.
//  Szörny, vagy félig csontváz / zombi játékos (véletlen kalappal és fegyverrel). Úgy mozognak, mint egy VR játékos: a kezükkel lökik magukat.
//  A host gépe vezeti őket (egyedül: a saját géped), a többiek a helyüket kapják meg másodpercenként tízszer.
// ============================================================
const BOT_WEAPONS = ['', 'revolver', 'shotgun', 'branch', 'sword'];
const BS = { on: false, auth: true, idle: 0, want: 0, sendT: 0, rx: -99, seq: 0, made: 0 };
let botPl = [];                                  // élő játékosok a laborban: { id, h, mon, lamp }
const _zb1 = new THREE.Vector3(), _zb2 = new THREE.Vector3(), _zb3 = new THREE.Vector3(), _zbF = new THREE.Vector3(), _zbR = new THREE.Vector3(), _zbq = new THREE.Quaternion(), _zbe = new THREE.Euler(0, 0, 0, 'YXZ');
function botRandCfg() {
  const kind = Math.random() < 0.3 ? 1 + ((Math.random() * 3) | 0) : 0, und = (Math.random() * 8) | 0;      // (v75) 6 = kicsüngő hús cafatok, 7 = csak kis helyen látszik a csont
  const hat = !kind && Math.random() < 0.6 ? 1 + ((Math.random() * HATS.length) | 0) : 0, r = Math.random();
  const w = kind ? 0 : r < 0.3 ? 0 : r < 0.55 ? 1 : r < 0.7 ? 2 : r < 0.85 ? 3 : 4, col = 1 + ((Math.random() * (COLORS.length - 1)) | 0);
  return kind + 4 * (und + 8 * (hat + 16 * (w + 8 * col)));
}
const botDec = c => { c = Math.max(0, Math.min(65535, c | 0)); return { kind: c & 3, und: (c >> 2) & 7, hat: (c >> 5) & 15, w: (c >> 9) & 7, col: (c >> 12) & 15 }; };
const botNoW = c => c & ~(7 << 9);
function botApplyCfg(n, cfg) { const d = botDec(cfg); n.cfg = cfg; n.mon = d.kind; n.w = BOT_WEAPONS[d.w] || ''; const mi = modelInfo(FORMS[d.kind]) || modelInfo('player'); n.drop = mi ? mi.drop : 0.75; }
function botBorn(n, cfg, gen, x, z) {
  n.alive = true; n.gen = gen; n.cs = n.ss = 0; n.dmg = 0; n.missing = 0; n.bleedT = 0; n.vel.set(0, 0, 0); n.flying = false; n.heldOff = null; n.holdKey = null; n.flop = null; n.downUntil = 0; n.thrower = null; n.throwT = 0;
  koState.delete(n.id); botApplyCfg(n, cfg); n.head.set(x, n.drop + 0.03, z); n.fresh = true; n.net = null; n.shown = false;
  n.b = { yaw: Math.random() * 6.28, pitch: 0, wp: 0, l: new THREE.Vector3(), r: new THREE.Vector3(), hs: [botHandSt(), botHandSt()], ph: Math.random(), re: true, ground: true, tgt: null, seeT: -99, see: false, last: new THREE.Vector3(), path: null, pi: 0, repT: 0, wait: Math.random() * 3, thinkT: Math.random() * 0.3, atk: 0, atkS: 1, hitDone: false, cd: 1, aim: new THREE.Vector3(), shots: 0, str: Math.random() < 0.5 ? -1 : 1, strT: 0, stT: 0, stP: new THREE.Vector3(x, 0, z), mouth: 0, spd: 0.85 + Math.random() * 0.35 };
}
function botHandSt() { return { p: new THREE.Vector3(), a: new THREE.Vector3(), sw: false }; }
function botDied(n, silent) {
  n.dieT = gameT; n.respT = gameT + 45 + Math.random() * 45;      // (v72) jóval később, a pálya egy véletlen helyén jön újra
  if (n.wm) n.wm.visible = false;
  if (!silent && BS.auth) { botDropW(n); if (ECO) ECO.botLoot(n); }
}
const BOT_DROP = 0.15;      // (v72) ekkora eséllyel ejti el halálakor azt, ami a kezében volt
function botDropW(n) {
  if (!n.w) return; if (!n.alive && !n.b) { n.w = ''; return; }
  if (Math.random() >= BOT_DROP) { n.w = ''; n.cfg = botNoW(n.cfg); if (n.wm) n.wm.visible = false; return; } const k = n.w, p = n.b && !n.b.re ? n.b.r : n.head; n.w = ''; n.cfg = botNoW(n.cfg);
  if (n.wm) n.wm.visible = false;
  _zbq.setFromEuler(_zbe.set(0.2, n.b ? n.b.yaw : 0, 1.2));
  emit({ e: 'itDrop', id: myIdOr() + ':b' + (++BS.seq), k, p: A3(p), q: [r3(_zbq.x), r3(_zbq.y), r3(_zbq.z), r3(_zbq.w)], v: [r3((Math.random() - 0.5) * 2), 1.5, r3((Math.random() - 0.5) * 2)], fz: -1, r: 1, at: 0, am: k === 'revolver' ? 2 + ((Math.random() * 6) | 0) : k === 'shotgun' ? 1 + ((Math.random() * 3) | 0) : 0, c: 0 });
}
// ---- járható rács a padlón (0,5 m) + útkeresés ----
const NAV = { s: 0.5, x0: -104.5, z0: 21.5, w: 226, h: 259, a: null, d: null, st: null, sn: 0, q: null };
function navBuild() {
  const N = NAV; N.a = new Uint8Array(N.w * N.h); N.d = new Uint16Array(N.w * N.h); N.st = new Uint16Array(N.w * N.h); N.q = new Int32Array(N.w * N.h);
  const R = 0.31, fl = new Uint8Array(N.w * N.h);
  const each = (b, r, f) => { for (let k = Math.max(0, Math.ceil((b.min.z - r - N.z0) / N.s - 0.5)); k <= Math.min(N.h - 1, Math.floor((b.max.z + r - N.z0) / N.s - 0.5)); k++) for (let j = Math.max(0, Math.ceil((b.min.x - r - N.x0) / N.s - 0.5)); j <= Math.min(N.w - 1, Math.floor((b.max.x + r - N.x0) / N.s - 0.5)); j++) f(k * N.w + j); };
  for (const b of dl.colliders) {
    if (b === doors[2].box || b.bd || b.ir) continue;
    if (b.max.y > 0.3 && b.min.y < 1.35) each(b, R, i => { N.a[i] = 1; });
    else if (b.max.y <= 0.3 && b.max.y > -0.3) each(b, 0, i => { fl[i] = 1; });
  }
  for (let i = 0; i < N.a.length; i++) if (!fl[i] || N.x0 + (i % N.w + 0.5) * N.s > BOT_XMAX - 0.1 || inSafe8({ x: N.x0 + (i % N.w + 0.5) * N.s, z: N.z0 + (Math.floor(i / N.w) + 0.5) * N.s }, 0.5)) N.a[i] = 1;
  N.b = null; bdNav();
}
const navCell = (x, z) => { const j = Math.floor((x - NAV.x0) / NAV.s), k = Math.floor((z - NAV.z0) / NAV.s); return j < 0 || k < 0 || j >= NAV.w || k >= NAV.h ? -1 : k * NAV.w + j; };
const navX = i => NAV.x0 + (i % NAV.w + 0.5) * NAV.s, navZ = i => NAV.z0 + (Math.floor(i / NAV.w) + 0.5) * NAV.s;
function navFree(x, z) {                          // a legközelebbi járható cella
  const c = navCell(x, z); if (c >= 0 && !NAV.a[c]) return c;
  let best = -1, bd = 1e9;
  for (let k = -4; k <= 4; k++) for (let j = -4; j <= 4; j++) { const q = navCell(x + j * NAV.s, z + k * NAV.s); if (q < 0 || NAV.a[q]) continue; const d = Math.hypot(navX(q) - x, navZ(q) - z); if (d < bd) { bd = d; best = q; } }
  return best;
}
function navLine(x0, z0, x1, z1) { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(L / 0.22); for (let i = 1; i <= n; i++) { const c = navCell(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n); if (c < 0 || NAV.a[c]) return false; } return true; }
function navPath(x0, z0, x1, z1, max = 14000) {
  const N = NAV, s = navFree(x0, z0), g = navFree(x1, z1); if (s < 0 || g < 0) return null;
  const sn = ++N.sn; let a = 0, b = 0; N.q[b++] = g; N.st[g] = sn; N.d[g] = 0; const W = N.w, nb = [1, -1, W, -W, W + 1, W - 1, -W + 1, -W - 1];
  if (sn > 65000) { N.st.fill(0); N.sn = 1; N.st[g] = 1; return navPath(x0, z0, x1, z1, max); }
  let ok = s === g;
  while (a < b && !ok && a < max) {
    const c = N.q[a++];
    for (let i = 0; i < 8; i++) {
      const q = c + nb[i]; if (q < 0 || q >= N.a.length || N.a[q] || N.st[q] === sn) continue;
      if (i > 3) { const dx = nb[i] > 0 ? nb[i] - W : nb[i] + W; if (N.a[c + dx] || N.a[q - dx]) continue; }       // sarkon nem vág át
      N.st[q] = sn; N.d[q] = N.d[c] + 1; N.q[b++] = q; if (q === s) { ok = true; break; }
    }
  }
  if (!ok) return null;
  const out = []; let c = s;
  for (let k = 0; k < 900 && c !== g; k++) {
    let best = -1, bd = N.d[c];
    for (let i = 0; i < 8; i++) { const q = c + nb[i]; if (q < 0 || q >= N.a.length || N.st[q] !== sn || N.a[q] || N.d[q] >= bd) continue; if (i > 3) { const dx = nb[i] > 0 ? nb[i] - W : nb[i] + W; if (N.a[c + dx] || N.a[q - dx]) continue; } bd = N.d[q]; best = q; }
    if (best < 0) break; c = best; out.push([navX(c), navZ(c)]);
  }
  return out.length ? out : [[navX(g), navZ(g)]];
}
// ---- érzékelés ----
const botSee = (p, q) => !acSeg(p, q, dl.colliders, 0.02, false);
function botNoise(p, r) { if (!BS.auth || !BS.on || !dl || !inDL(p)) return; let hn = 0; for (const n of bots) if (n.alive && n.b && (n.b.tgt || n.b.hunt > gameT)) hn++;      // (v72) egy zajra legfeljebb ketten indulnak el, a legközelebbiek
  // (v75) falon át csak a nagyon közeli zajt hallják (6 m), különben látniuk kell, honnan jött
  const heard = n => { const d = n.head.distanceTo(p); return d < r && (d < Math.min(6, r * 0.3) || botSee(n.head, _zb3.copy(p).lerp(n.head, Math.min(0.5, 0.3 / Math.max(d, 0.01))))); };
  for (const n of bots.filter(n => n.alive && n.b && !n.b.tgt && !(n.b.hunt > gameT) && heard(n)).sort((a, b) => a.head.distanceTo(p) - b.head.distanceTo(p)).slice(0, Math.max(0, 2 - hn))) { n.b.path = navPath(n.head.x, n.head.z, p.x, p.z, 9000); n.b.pi = 0; n.b.wait = Math.random() * 0.6; n.b.hunt = gameT + 9; } }
function botAngry(n, from) { if (!BS.auth || !n.b) return; const p = botPl.find(x => x.id === from); if (p) { n.b.tgt = from; n.b.seeT = gameT; n.b.last.copy(p.h); } }
function botGrowl(pos, mon) {
  playSound(mon ? 'growlM' : 'growlP', pos, mon ? 0.8 : 0.6);
}
// ---- gondolkodás + mozgás (csak a vezető gépen) ----
function botThink(n, dt) {
  const b = n.b; b.thinkT -= dt; b.cd -= dt; if (b.mouth > 0) b.mouth -= dt;
  if (b.thinkT > 0) return; b.thinkT = 0.18 + Math.random() * 0.12;
  let best = null, bs = 1e9, seen = false;
  for (const p of botPl) {
    const d = n.head.distanceTo(p.h); if (d > 24) continue;
    const vis = d < (p.lamp ? 20 : 14) && botSee(n.head, p.h), near = d <= 1.3 && navLine(n.head.x, n.head.z, p.h.x, p.h.z); if (!vis && !near && b.tgt !== p.id) continue;      // (v75) csak akkor vesz észre, ha lát (falon át nem), vagy ha hozzád ér
    if (b.tgt !== p.id) { let c = 0; for (const o of bots) if (o.alive && o.b && o.b.tgt === p.id) c++; if (c >= (d > 2.5 ? 2 : 3)) continue; }   // (v72) egyszerre legfeljebb ketten üldöznek valakit (a harmadik csak ha nekimész)
    const s = d + (vis ? 0 : 8) - (b.tgt === p.id ? 3 : 0); if (vis || near) { if (s < bs) { bs = s; best = p; seen = vis; } }
  }
  if (best) {
    if (b.tgt !== best.id) { if (!b.tgt || gameT - b.seeT > 3) { emit({ e: 'botShot', b: n.i, k: 'growl' }); b.mouth = 0.9; } b.tgt = best.id; b.cd = Math.max(b.cd, 0.55 + Math.random() * 0.6); b.aim.copy(best.h); }
    b.seeT = gameT; b.last.copy(best.h); b.see = seen;
  } else { b.see = false; if (b.tgt && (gameT - b.seeT > 7 || !botPl.some(p => p.id === b.tgt))) { b.tgt = null; b.path = null; b.wait = 0.5; } }
}
function botGoal(n, dt) {                        // -> _zb1 = kívánt vízszintes irány (egység), vissza: sebesség
  const b = n.b, pl = b.tgt && botPl.find(p => p.id === b.tgt); _zb1.set(0, 0, 0);
  const follow = () => {
    if (!b.path || b.pi >= b.path.length) return false;
    for (let k = 0; k < 4 && b.pi + 1 < b.path.length; k++) { const w = b.path[b.pi + 1]; if (navLine(n.head.x, n.head.z, w[0], w[1])) b.pi++; else break; }
    const w = b.path[b.pi]; _zb1.set(w[0] - n.head.x, 0, w[1] - n.head.z); const d = _zb1.length();
    if (d < (b.pi === b.path.length - 1 ? 0.45 : 0.3)) { b.pi++; return b.pi < b.path.length ? follow() : false; }
    _zb1.divideScalar(d); return true;
  };
  if (pl) {
    const gun = n.w === 'revolver' || n.w === 'shotgun' || n.mon === 2, d = Math.hypot(pl.h.x - n.head.x, pl.h.z - n.head.z);
    const near = gun ? (n.w === 'shotgun' ? 3 : 4.5) : n.mon === 3 ? 0.95 : 0.8, far = n.w === 'shotgun' ? 5.5 : 9;
    b.strT -= dt; if (b.strT <= 0) { b.strT = 0.8 + Math.random() * 1.6; b.str = Math.random() < 0.5 ? -1 : 1; }
    const run = (n.mon === 1 ? 4.1 : n.mon ? 3.2 : 3.5) * b.spd;
    if (b.see) {
      _zb1.set(pl.h.x - n.head.x, 0, pl.h.z - n.head.z).divideScalar(Math.max(d, 0.01));
      if (gun && d < far) {
        const back = d < near ? -1 : 0; _zb2.set(-_zb1.z * b.str, 0, _zb1.x * b.str).addScaledVector(_zb1, back).normalize();
        if (!navLine(n.head.x, n.head.z, n.head.x + _zb2.x * 0.8, n.head.z + _zb2.z * 0.8)) { b.str *= -1; return 0; }
        _zb1.copy(_zb2); return 1.5 * b.spd;
      }
      if (!gun && d < near) return 0;
      if (navLine(n.head.x, n.head.z, n.head.x + _zb1.x * Math.max(0, d - 0.7), n.head.z + _zb1.z * Math.max(0, d - 0.7))) { b.path = null; return run; }
    }
    b.repT -= dt; if (!b.path || b.repT <= 0) { b.repT = 0.7 + Math.random() * 0.4; b.path = navPath(n.head.x, n.head.z, b.last.x, b.last.z); b.pi = 0; }
    return follow() ? run : 0;
  }
  if (b.wait > 0) { b.wait -= dt; return 0; }
  if (follow()) return (b.hunt > gameT ? 2.9 : 1.5) * b.spd;
  // új célpont a bolyongáshoz
  for (let k = 0; k < 3; k++) { const s = dl.spawns[(Math.random() * dl.spawns.length) | 0], d = Math.hypot(s.x - n.head.x, s.z - n.head.z); if (d < 4 || d > 34 || Math.hypot(s.x - DL_DOOR_P.x, s.z - DL_DOOR_P.z) < 20) continue; b.path = navPath(n.head.x, n.head.z, s.x, s.z); b.pi = 0; if (b.path) break; }
  b.wait = 0.8 + Math.random() * 3.5; return 0;
}
function botMove(n, dt) {
  const b = n.b, sp = botGoal(n, dt), pl = b.tgt && botPl.find(p => p.id === b.tgt);
  // a többi botot kikerüli
  for (const o of bots) { if (o === n || !o.alive) continue; const dx = n.head.x - o.head.x, dz = n.head.z - o.head.z, d = Math.hypot(dx, dz); if (d < 0.95 && d > 1e-3) { n.vel.x += dx / d * (0.95 - d) * 14 * dt; n.vel.z += dz / d * (0.95 - d) * 14 * dt; } }
  const k = 1 - Math.exp(-(b.ground ? 9 : 2.5) * dt); n.vel.x += (_zb1.x * sp - n.vel.x) * k; n.vel.z += (_zb1.z * sp - n.vel.z) * k;
  // nem megy bele a játékosba
  for (const p of botPl) {
    const dx = n.head.x - p.h.x, dz = n.head.z - p.h.z, d = Math.hypot(dx, dz), R = n.mon ? 0.85 : 0.68; if (d >= R || d < 1e-3 || Math.abs(n.head.y - p.h.y) > 1) continue;
    const vn = (n.vel.x * dx + n.vel.z * dz) / d; if (vn < 0) { n.vel.x -= vn * dx / d; n.vel.z -= vn * dz / d; } const q = Math.min(R - d, 3 * dt); n.head.x += dx / d * q; n.head.z += dz / d * q;
  }
  // nézés: a célpontra, különben előre
  let ty = b.yaw, tp = 0;
  if (pl && (b.see || gameT - b.seeT < 1.5)) { _zb2.subVectors(b.see ? pl.h : b.last, n.head); ty = Math.atan2(-_zb2.x, -_zb2.z); tp = Math.atan2(_zb2.y, Math.hypot(_zb2.x, _zb2.z)); }
  else if (sp > 0) ty = Math.atan2(-_zb1.x, -_zb1.z);
  else ty = b.yaw + Math.sin(gameT * 0.7 + n.i * 2.1) * 0.8 * dt;
  const df = Math.atan2(Math.sin(ty - b.yaw), Math.cos(ty - b.yaw)); b.yaw += df * (1 - Math.exp(-8 * dt)); b.pitch += (Math.max(-0.9, Math.min(0.9, tp)) - b.pitch) * (1 - Math.exp(-8 * dt));
  // fizika (mint az NPC-ké), kis lépésekben
  n.vel.y -= GRAVITY * dt; b.ground = false;
  colliders = nearColliders(dl.colliders, n.head, 1.9);
  const steps = Math.min(8, Math.max(1, Math.ceil(n.vel.length() * dt / 0.08)));
  for (let s = 0; s < steps; s++) {
    n.head.addScaledVector(n.vel, dt / steps);
    _nc.copy(n.head); _nc.y -= n.drop - 0.25; _nb.copy(_nc); let ci = collideSphere(_nc, 0.25, n.vel, 0); if (ci.ground) b.ground = true; n.head.add(_nb.subVectors(_nc, _nb));
    _nc.copy(n.head); _nc.y += 0.05; _nb.copy(_nc); ci = collideSphere(_nc, 0.17, n.vel, 0); n.head.add(_nb.subVectors(_nc, _nb));
  }
  if (n.head.x > BOT_XMAX) { n.head.x = BOT_XMAX; n.vel.x = Math.min(0, n.vel.x); }
  if (botOut(n.head, n.vel)) { b.path = null; b.repT = 0; }
  // beragadt: új út, kis ugrás
  if (sp > 0.5) { b.stT += dt; if (b.stT > 1.3) { if (Math.hypot(n.head.x - b.stP.x, n.head.z - b.stP.z) < 0.35) { b.path = null; b.repT = 0; b.wait = 0; if (b.ground) n.vel.y = 2.6; b.str *= -1; } b.stT = 0; b.stP.copy(n.head); } } else { b.stT = 0; b.stP.copy(n.head); }
  return sp;
}
// kezek: mint egy VR játékos, felváltva teszi le a padlóra és löki magát; támadásnál üt / céloz
function botHands(n, dt) {
  const b = n.b, spd = Math.hypot(n.vel.x, n.vel.z), fy = n.head.y - n.drop + 0.04; _zbq.setFromEuler(_zbe.set(0, b.yaw, 0)); _zbF.set(0, 0, -1).applyQuaternion(_zbq); _zbR.set(1, 0, 0).applyQuaternion(_zbq);
  const W = n.mon ? 0.42 : 0.31, rest = (s, out) => { out.copy(n.head).addScaledVector(_zbR, (s ? 1 : -1) * W).addScaledVector(_zbF, 0.2); out.y = fy; return out; };
  if (b.re) { b.re = false; for (let s = 0; s < 2; s++) { rest(s, b.hs[s].p); b.hs[s].a.copy(b.hs[s].p); b.hs[s].sw = false; } }
  const st = 0.62 + spd * 0.11; if (spd > 0.25) b.ph = (b.ph + dt * spd / (st * 1.9)) % 1;
  for (let s = 0; s < 2; s++) {
    const H = b.hs[s], u = (b.ph + (s ? 0.5 : 0)) % 1, sw = spd > 0.25 && u < 0.45;
    rest(s, _zb2);
    if (spd > 0.25) {
      if (sw) { if (!H.sw) H.a.copy(H.p); const k = u / 0.45, e = k * k * (3 - 2 * k); _zb2.addScaledVector(n.vel, 0.3 * st / Math.max(spd, 0.8)); _zb2.y = fy; H.p.lerpVectors(H.a, _zb2, e); H.p.y = fy + Math.sin(k * Math.PI) * (0.14 + spd * 0.035); }
      else if (H.sw) { H.p.y = fy; if (b.ground) n.vel.y = Math.max(n.vel.y, 0.75 + spd * 0.22); if (n.shown) playSound('tap', H.p, n.mon ? 0.5 : 0.28); }        // lerakja a kezét -> ellöki magát
    } else { const d = H.p.distanceTo(_zb2); if (d > 0.22) H.p.lerp(_zb2, 1 - Math.exp(-9 * dt)); else H.p.y += (fy - H.p.y) * Math.min(1, dt * 10); }
    H.sw = sw; const D = _zb2.subVectors(H.p, n.head), mx = n.drop + 0.35; if (D.length() > mx) H.p.copy(n.head).addScaledVector(D.setLength(mx), 1);
  }
  b.l.copy(b.hs[0].p); b.r.copy(b.hs[1].p);
  const pl = b.tgt && botPl.find(p => p.id === b.tgt), gun = n.w === 'revolver' || n.w === 'shotgun', mel = n.w === 'branch' || n.w === 'sword';
  if (pl && (b.see || gameT - b.seeT < 1.2)) b.aim.lerp(_zb2.copy(b.see ? pl.h : b.last).setY((b.see ? pl.h.y : b.last.y) - 0.22), 1 - Math.exp(-5 * dt));      // kis késéssel követ: mozgással ki lehet térni
  const fight = pl && gameT - b.seeT < 1.5;
  if ((gun || n.mon === 2) && fight) {
    const out = n.mon === 2 ? (n.avatar && n.avatar.hasHand && n.avatar.hasHand.right ? b.l : b.r) : b.r, sd = out === b.l ? -1 : 1;
    _zb3.copy(n.head).addScaledVector(_zbR, sd * (n.mon ? 0.4 : 0.2)); _zb3.y -= n.mon ? 0.3 : 0.2; _zb2.subVectors(b.aim, _zb3).normalize(); out.copy(_zb3).addScaledVector(_zb2, n.mon ? 0.7 : n.w === 'shotgun' ? 0.3 : 0.45);
    b.wp = Math.asin(Math.max(-1, Math.min(1, _zb2.y))); b.wy = Math.atan2(-_zb2.x, -_zb2.z);
    if (b.atk > 0) { out.addScaledVector(_zb2, -0.1 * b.atk); b.wp += 0.35 * b.atk; b.atk = Math.max(0, b.atk - dt * 5); }
    if (n.w === 'shotgun' && !(n.missing & 2)) b.l.copy(b.r).addScaledVector(_zb2, 0.32).addScaledVector(_zbR, -0.03);
    if (b.see && b.cd <= 0) botFire(n, pl, out, _zb2.clone());
    return;
  }
  b.wy = b.yaw; b.wp += ((mel ? (fight ? 1.15 : 0.25) : 0) - b.wp) * Math.min(1, dt * 8);
  if (mel && fight) { b.r.copy(n.head).addScaledVector(_zbR, 0.3).addScaledVector(_zbF, 0.25); b.r.y -= 0.15; }
  // közelharc
  const d = pl ? n.head.distanceTo(pl.h) : 99, reach = n.mon === 3 ? 1.75 : n.mon ? 1.45 : mel ? 1.6 : 1.25;
  if (b.atk <= 0 && fight && b.see && d < reach && b.cd <= 0 && !gun && n.mon !== 2) { b.atk = 1e-3; b.hitDone = false; b.atkS = mel ? 1 : n.missing & 2 ? 1 : n.missing & 4 ? 0 : Math.random() < 0.5 ? 0 : 1; b.mouth = 0.5; if ((n.missing & 6) === 6 || (mel && n.missing & 4)) { b.atk = 0; b.cd = 2; } }
  if (b.atk > 0) {
    b.atk += dt / (n.mon === 3 ? 0.62 : 0.48); const t = b.atk, out = b.atkS ? b.r : b.l, sd = b.atkS ? 1 : -1;
    _zb3.copy(n.head).addScaledVector(_zbR, sd * 0.42).addScaledVector(_zbF, -0.05); _zb3.y += 0.28;           // hátrahúzza
    if (pl) _zb2.copy(b.aim); else _zb2.copy(n.head).addScaledVector(_zbF, 0.8);
    _zb1.subVectors(_zb2, n.head); const mx = (n.mon ? 1.1 : 0.85); if (_zb1.length() > mx) _zb1.setLength(mx); _zb2.copy(n.head).add(_zb1);
    const k = t < 0.5 ? 0 : Math.min(1, (t - 0.5) / 0.22), e = t < 0.5 ? Math.min(1, t / 0.4) : 1 - (t > 0.8 ? (t - 0.8) / 0.2 : 0);
    _zb3.lerp(_zb2, k); out.lerp(_zb3, Math.max(0, Math.min(1, e))); if (mel) b.wp = 1.35 - k * 2.0;
    if (!b.hitDone && t >= 0.72) { b.hitDone = true; if (pl) botStrike(n, pl, out, mel); }
    if (t >= 1) { b.atk = 0; b.cd = (n.mon === 3 ? 1.5 : n.mon ? 0.7 : 0.95) + Math.random() * 0.6; }
  }
}
function botStrike(n, pl, hand, mel) {
  _zb3.copy(pl.h); _zb3.y -= 0.35; const r = (mel ? 0.75 : 0.5) + (n.mon ? 0.12 : 0) + (pl.mon ? 0.2 : 0);
  const d = Math.min(hand.distanceTo(pl.h), hand.distanceTo(_zb3)); if (d > r || !botSee(n.head, pl.h)) return;
  _zb1.subVectors(pl.h, n.head).setY(0).normalize(); _zb2.copy(hand).lerp(_zb3, 0.6);
  const ev = { e: 'botHit', b: n.i, to: pl.id, p: A3(_zb2), s: (Math.random() * 1000) | 0, af: 1 };
  if (n.mon === 3) { ev.k = 'p'; ev.af = 3; ev.dm = 0.34; ev.v = A3(_zb1.multiplyScalar(6).setY(2.6)); }
  else if (n.mon) { ev.k = 'c'; ev.dm = 0.2; }
  else if (n.w === 'sword') { ev.k = 'c'; ev.dm = 0.3; }
  else if (n.w === 'branch') { ev.k = 'p'; ev.dm = 0.16; ev.v = A3(_zb1.multiplyScalar(3.4).setY(1.4)); }
  else { ev.k = n.cfg & 4 ? 'p' : 'c'; ev.dm = 0.12; if (ev.k === 'p') ev.v = A3(_zb1.multiplyScalar(2.2).setY(0.9)); }
  emit(ev);
}
function botFire(n, pl, hand, dir) {
  const b = n.b, sg_ = n.w === 'shotgun', mz = _zb3.copy(hand), dist = n.head.distanceTo(pl.h);
  if (n.mon === 2) mz.addScaledVector(dir, 0.15); else mz.add(_zb1.copy(sg_ ? SG_MUZZLE : REV_MUZZLE).applyQuaternion(_zbq.setFromEuler(_zbe.set(b.wp, b.wy, 0))));
  const o = mz.clone(), er = (sg_ ? 0.035 : 0.03) + Math.min(0.05, dist * 0.003); dir.x += (Math.random() - 0.5) * 2 * er; dir.y += (Math.random() - 0.5) * 2 * er; dir.z += (Math.random() - 0.5) * 2 * er; dir.normalize();
  const L = 30, end = o.clone().addScaledVector(dir, L); let t = 1; for (const q of dl.colliders) { const h = segBox(o, end, q, 0.004); if (h && !h.inside && h.t < t) t = h.t; }
  // eltalál-e bárkit
  let hit = null, head = false; const K = pl.mon ? 1.4 : 1;
  for (const p of botPl) { const a = segSphere(o, end, p.h, 0.15 * K), c = segSphere(o, end, _zb2.copy(p.h).setY(p.h.y - 0.36 * K), 0.24 * K); if (a >= 0 && a < t) { t = a; hit = p; head = true; } if (c >= 0 && c < t) { t = c; hit = p; head = false; } }
  const l = L * t;
  b.atk = 1; b.shots++;
  b.cd = sg_ ? 1.7 + Math.random() * 0.9 : n.mon === 2 ? 1.1 + Math.random() * 0.8 : 1.15 + Math.random() * 0.8; if (b.shots % (sg_ ? 4 : 6) === 0) b.cd += 2.4;       // tár után szünet
  const ev = { e: 'botShot', b: n.i, k: sg_ ? 's' : n.mon === 2 ? 'g' : 'r', o: A3(o), d: A3(dir), l: r3(l), w: hit ? 0 : 1 };
  if (sg_) { ev.s = []; const u = new THREE.Vector3().crossVectors(dir, _YAX).normalize(), w = new THREE.Vector3().crossVectors(u, dir); for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28, r = 0.06 * Math.sqrt(Math.random()), q = i ? dir.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r).normalize() : dir; ev.s.push([r3(q.x), r3(q.y), r3(q.z), r3(l), hit ? 0 : 1]); } }
  emit(ev);
  if (!hit) return;
  const dm = sg_ ? (l < 3 ? 0.45 : l < 6 ? 0.25 : 0.12) : n.mon === 2 ? 0.18 : head ? 0.3 : 0.16;
  emit({ e: 'botHit', b: n.i, to: hit.id, k: 's', p: A3(o.addScaledVector(dir, l)), dm, s: (Math.random() * 1000) | 0, af: 1 });
}
// a botok eseményei (mindenkinél)
function onBotShot(ev) {
  const n = npcs[ev.b]; if (!n || !n.bot) return;
  if (ev.k === 'growl') { if (n.alive) botGrowl(n.head, n.mon); return; }
  if (!acVec(ev.o) || !acVec(ev.d)) return;
  if (ev.k === 's') onSgShot({ o: ev.o, s: ev.s, from: 'bot' });
  else if (ev.k === 'g') spawnProjectile(V3(ev.o), V3(ev.d), false);
  else onItemShot({ o: ev.o, d: ev.d, l: ev.l, w: ev.w });
}
// ---- megjelenítés ----
function botAvatar(n) {
  const d = botDec(n.cfg), key = FORMS[d.kind], want = avatarReady(key) ? key : 'player';
  if (!n.avatar || n.avatar.model !== want) {
    if (BS.made > 0) return false; BS.made = 1;                     // egy képkockában legfeljebb egy új modell
    if (n.avatar) { syncHat(n.avatar, ''); syncHat(n.avatar, '', 'face'); scene.remove(n.avatar.root); n.avatar.dispose(); n.avatar = null; }
    if (!avatarReady(want)) return false;
    n.avatar = createAvatar(0xffffff, { layer: 0, model: want }); scene.add(n.avatar.root); n.fresh = true;
  }
  if (n.fresh) {
    n.fresh = false; const a = n.avatar, hk = !d.kind && d.hat ? HATS[d.hat - 1] : null;
    a.clearMarks(); a.setUndead(d.kind ? -1 : Math.min(7, d.und)); a.setColor((COLORS[d.col] || COLORS[1]).hex); a.setMissing(n.missing);
    syncHat(a, hk && hk.slot === 'hat' ? hk.k : ''); syncHat(a, hk && hk.slot === 'face' ? hk.k : '', 'face');
  }
  return true;
}
const _zbhq = new THREE.Quaternion(), _zbwq = new THREE.Quaternion(), _zbmd = new THREE.Vector3();
function botDraw(n, dt) {
  const b = n.b, a = n.avatar; n.q.setFromEuler(_zbe.set(0, b.yaw, 0)); _zbhq.setFromEuler(_zbe.set(b.pitch, b.yaw, 0));
  const has = n.w && !(n.missing & 4); _zbwq.setFromEuler(_zbe.set(b.wp, b.wy == null ? b.yaw : b.wy, 0));
  const fist = b.atk > 0 ? [1, 1, 1] : [0.15, 0.2, 0.2];
  a.setMouth(b.mouth > 0 ? 0.9 : 0);
  a.update(n.head, _zbhq, { p: b.l, q: null, f: n.w === 'shotgun' && b.tgt ? [1, 1, 1] : fist }, { p: b.r, q: has ? _zbwq : null, f: has ? [1, 1, 1] : fist }, dt);
  bleedFx(a, dt);
  if (n.wm && n.wm.userData.k !== n.w) { scene.remove(n.wm); n.wm = null; }
  if (has) { if (!n.wm) { n.wm = makeItemMesh(n.w); scene.add(n.wm); } n.wm.visible = true; n.wm.position.copy(b.r); n.wm.quaternion.copy(_zbwq); }
  else if (n.wm) n.wm.visible = false;
}
function botsClear() { for (const n of bots) { if (n.alive) { const a = BS.auth; BS.auth = false; killNPC(n, 'c', null, true); BS.auth = a; } n.dieT = -99; n.shown = false; n.sp = false; n.net = null; if (n.avatar) n.avatar.root.visible = false; if (n.wm) n.wm.visible = false; } BS.on = false; BS.want = 0; }
const botWant = () => 7 + Math.min(3, Math.max(0, botPl.length - 1));      // (v72) egyedül 7 az egész pályán, több játékosnál legfeljebb 10
function botSpawnAt(min) {
  // (v72) véletlen hely az EGÉSZ pályán: messze a játékosoktól és egymástól is (ha nincs olyan hely, lassan enged a távolságból)
  // (v75) a bejárat környékén (34 m) soha, és lehetőleg ott, ahol egyik játékos sem látja
  for (let k = 0; k < 60; k++) { const gap = k < 25 ? 22 : k < 45 ? 12 : 4, s = dl.spawns[(Math.random() * dl.spawns.length) | 0]; if (s.x > BOT_XMAX - 1 || inSafe8(s, 1.5) || Math.hypot(s.x - DL_DOOR_P.x, s.z - DL_DOOR_P.z) < 34) continue; if (k < 50 && botPl.some(p => Math.hypot(p.h.x - s.x, p.h.z - s.z) < 22 && botSee(p.h, _zb3.set(s.x, 1.2, s.z)))) continue; if (botPl.some(p => Math.hypot(p.h.x - s.x, p.h.z - s.z) < min) || bots.some(o => o.alive && Math.hypot(o.head.x - s.x, o.head.z - s.z) < gap)) continue; return s; }
  return null;
}
const DL_DOOR_P = { x: 7.9, z: 36 };      // (v75) a titkos labor bejárata (világ koordináta)
function updateBots(dt) {
  if (!dl) return; BS.made = 0; getHead(_npH);
  const auth = !net.connected || net.isHost; if (auth !== BS.auth) { botsClear(); BS.auth = auth; }
  if (auth) {
    botPl = []; if (!me.dead && inDL(_npH) && !inSafe8(_npH, 0.1)) botPl.push({ id: myIdOr(), h: _npH.clone(), mon: me.form, lamp: !!me.lamp });
    for (const [id, r] of net.remotes) if (!r.d && inDL(r.h) && !inSafe8(r.h, 0.1)) botPl.push({ id, h: r.h, mon: r.m, lamp: !!r.lp });
    BS.idle = botPl.length ? 0 : BS.idle + dt;
    if (!botPl.length && (!BS.on || BS.idle > 8)) { if (BS.on) botsClear(); return; }
    if (!NAV.a) navBuild();
    if (!BS.on) { BS.on = true; BS.want = botWant(); for (const n of bots) n.respT = 0; for (let k = 0; k < BS.want; k++) { const s = botSpawnAt(22); if (s) botBorn(bots[k], botRandCfg(), (bots[k].gen + 1) % 9999, s.x, s.z); } }
    if (botPl.length) { BS.want = Math.max(BS.want, botWant()); const n = bots.find((x, i) => i < BS.want && !x.alive && gameT > x.respT); if (n) { const s = botSpawnAt(24); if (s) botBorn(n, botRandCfg(), (n.gen + 1) % 9999, s.x, s.z); else n.respT = gameT + 2; } }

  } else if (gameT - BS.rx > 3) { if (BS.on) botsClear(); return; } else BS.on = true;
  const keep = colliders;
  for (const n of bots) {
    if (!n.alive || !n.b) { n.sp = false; n.shown = false; continue; }
    const dm = n.head.distanceTo(_npH); n.shown = dl.group.visible && dm < (scene.fog ? scene.fog.far : 20) + 1.5 && botAvatar(n);
    const hold = holderOf(n.id, n.throwT <= 0);
    // az ajtón át senki sem viheti / dobhatja ki
    if (n.head.x > BOT_XMAX || inSafe8(n.head, 0.3)) { n.head.x = Math.min(BOT_XMAX, n.head.x); botOut(n.head, n.vel); if (n.vel.x > 0) n.vel.x = 0; if (hold && hold.key.startsWith('me-') && hold.p.distanceTo(n.head) > 2) for (const h of hands) if (h.grab && h.grab.id === n.id) releaseGrab(h, false); }
    const sp = !!(hold || n.flying || n.downUntil > gameT || (n.flop && n.flop.tilt > 0.02));
    if (sp && n.avatar) { n.sp = true; n.b.re = true; n.b.atk = 0; n.b.path = null; n.b.cd = Math.max(n.b.cd, 0.8); if (n.wm) n.wm.visible = false; continue; }
    if (n.sp) { n.sp = false; n.flop = null; n.b.re = true; if (n.avatar) n.avatar.root.visible = n.shown; }
    if (n.flying) n.flying = false;
    if (n.bleedT > 0) { n.bleedT -= dt; if (n.bleedT <= 0) { killNPC(n, 'bleed', null); continue; } }
    if (auth) {
      if (n.w && n.missing & 4) botDropW(n);
      if (n.missing & 1) { killNPC(n, 'decap', null); continue; }
      botThink(n, dt); botMove(n, dt); botHands(n, dt);
      if (n.head.y < -3) { killNPC(n, 'c', null, true); continue; }
    } else if (n.net) {
      const k = 1 - Math.exp(-12 * dt), N = n.net, b = n.b; if (n.head.distanceTo(N.h) > 4) n.head.copy(N.h); else n.head.lerp(N.h, k);
      if (b.re) { b.re = false; b.l.copy(N.l); b.r.copy(N.r); } else { b.l.lerp(N.l, 1 - Math.exp(-16 * dt)); b.r.lerp(N.r, 1 - Math.exp(-16 * dt)); }
      for (const [q, v] of [['yaw', N.yaw], ['wy', N.wy]]) { const c = b[q] == null ? v : b[q]; b[q] = c + Math.atan2(Math.sin(v - c), Math.cos(v - c)) * k; } b.pitch += (N.pitch - b.pitch) * k; b.wp += (N.wp - b.wp) * k; b.mouth = N.fl & 1 ? 0.3 : 0; b.atk = N.fl & 2 ? 0.5 : 0;
    }
    if (n.avatar) n.avatar.root.visible = n.shown;
    if (n.shown) botDraw(n, dt); else if (n.wm) n.wm.visible = false;
  }
  colliders = keep;
  // a host elküldi a helyüket azoknak, akik a laborban vannak
  if (auth && net.connected && net.conns.size) {
    BS.sendT -= dt; if (BS.sendT <= 0) {
      BS.sendT = 0.1; let rows = null;
      for (const id of net.conns.keys()) { const r = net.remotes.get(id); if (!r || !inDL(r.h)) continue;
        if (!rows) rows = bots.map(n => n.alive && n.b ? [n.i, 1, n.cfg, n.gen, r3(n.head.x), r3(n.head.y), r3(n.head.z), r3(n.b.yaw % 6.2832), r3(n.b.pitch), r3(n.b.wy == null ? n.b.yaw % 6.2832 : n.b.wy), r3(n.b.wp), ...A3(n.b.l), ...A3(n.b.r), n.missing, (n.b.mouth > 0 ? 1 : 0) | (n.b.atk > 0 ? 2 : 0)] : [n.i, 0]);
        acSend(id, { e: 'bots', b: rows }); }
    }
  }
}
// a vendég: a botok helye a hosttól
function applyBots(ev) {
  if (BS.auth && !net.isHost && net.connected) { botsClear(); BS.auth = false; }
  if (BS.auth || !Array.isArray(ev.b)) return; BS.rx = gameT;
  for (const R of ev.b.slice(0, BOT_MAX)) {
    if (!Array.isArray(R)) continue; const n = npcs[R[0]]; if (!n || !n.bot) continue;
    if (!R[1]) { if (n.alive && gameT - (n.bornT || 0) > 0.5) killNPC(n, 'c', null, true); continue; }
    if (R.length < 19 || !R.every(Number.isFinite)) continue;
    const nw = n.gen !== R[3] || !n.b; if (!n.alive && !nw && gameT - n.dieT < 1.6) continue;     // most halt meg nálam: a host is mindjárt megtudja
    const x = Math.max(-104, Math.min(BOT_XMAX, R[4])), z = Math.max(22, Math.min(150, R[6]));
    if (nw || !n.alive) { botBorn(n, R[2], R[3], x, z); n.bornT = gameT; n.b.yaw = R[7]; n.b.re = true; n.missing = R[17] & 7; }
    else if (n.cfg !== R[2]) botApplyCfg(n, R[2]);
    if (!n.net) { n.net = { h: new THREE.Vector3(), l: new THREE.Vector3(), r: new THREE.Vector3() }; n.head.set(x, R[5], z); }
    const N = n.net; N.h.set(x, R[5], z); N.yaw = R[7]; N.pitch = R[8]; N.wy = R[9]; N.wp = R[10]; N.l.set(R[11], R[12], R[13]); N.r.set(R[14], R[15], R[16]); N.fl = R[18] | 0;
  }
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
  if (n.rem) { n.sv.lerp(_nv, 0.5); _nv.copy(n.sv); }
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
  if (n.rem) return wall;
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
  if (blood.length >= (renderer.xr.isPresenting ? 700 : BLOOD_MAX)) blood.shift();   // (v56) VR-ban kevesebb csepp
  blood.push({ p: p.clone(), v: v.clone(), life: 3, s: (0.6 + Math.random() * 1.1) * size });
}
const _bd = new THREE.Vector3(), _bv = new THREE.Vector3();
function bloodBurst(c, n, sp) {
  if (renderer.xr.isPresenting) n = Math.ceil(n * 0.55);
  bloodMist(c, Math.min(2.2, 0.5 + n / 120));
  for (let i = 0; i < n; i++) {
    _bd.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize();
    _bv.copy(_bd).multiplyScalar(sp * (0.3 + Math.random() * 0.8)); _bv.y += Math.random() * 1.5;
    spawnBlood(_bd.multiplyScalar(0.05).add(c), _bv, 0.8 + Math.random() * 0.8);
  }
}
// (v59) vörös pára / permet a találat helyén (gyorsan szétterjed és eltűnik)
const MIST_TX = [3, 5].map(i => puffTex(i * 7717, true));
function bloodMist(c, s = 1) {
  const n = renderer.xr.isPresenting ? 2 : 4;
  for (let i = 0; i < n; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: MIST_TX[i % 2], color: i % 2 ? 0x8a0008 : 0x5a0004, transparent: true, opacity: 0.55, depthWrite: false, rotation: Math.random() * 6.28 }));
    m.position.copy(c).add(_bd.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(0.12 * s)); const sc = (0.18 + Math.random() * 0.12) * s; m.scale.setScalar(sc); scene.add(m);
    boomFx.push({ m, t: 0, life: 0.45 + Math.random() * 0.4, v: _bd.clone().multiplyScalar(1.2), op: 0.55, grow: 2.2, s: sc });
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
    const pu = pulse(gameT + (part === 'armL' ? 0.3 : 0));
    if (Math.random() < dt * 120 * pu) { av.stumpInfo(part, _sp, _sd); bloodJet(_sp, _sd, 2, 1.4 + 2.4 * pu, 0.28); }
    if (Math.random() < dt * 25) { av.stumpInfo(part, _sp, _sd); _bv.set((Math.random() - 0.5) * 0.2, -0.3, (Math.random() - 0.5) * 0.2).addScaledVector(_sd, 0.25); spawnBlood(_sp, _bv, 1.2); }   // (v59) a csonkról folyamatosan csöpög is
  }
  const mc = av.markCount;
  if (mc && Math.random() < dt * Math.min(12, mc) * 0.7 && av.randomMark(_sp)) {
    _bv.set((Math.random() - 0.5) * 0.15, -0.1, (Math.random() - 0.5) * 0.15);
    spawnBlood(_sp, _bv, 0.6);
  }
}
// vérfolt textúrák (több fajta + a falon lefolyó)
function splatCanvas(seed, drip) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.scale(2, 2);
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
    // (v59) alvadt, sötétebb szél + nedves csillanás
    g.strokeStyle = 'rgba(30,0,0,0.5)'; g.lineWidth = 1.5; for (let i = 0; i < 10; i++) { const a = R() * 6.28, d = 14 + R() * 16; g.beginPath(); g.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 4 + R() * 6, 0, 7); g.stroke(); }
    g.fillStyle = 'rgba(255,170,170,0.22)'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(50 + R() * 20, 48 + R() * 20, 3 + R() * 5, 1.2 + R() * 2, R() * 3, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const splatMats = [11, 23, 37].map(s => new THREE.MeshPhongMaterial({ map: splatCanvas(s, false), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, shininess: 60, specular: 0x331111 }));
const dripMat = new THREE.MeshPhongMaterial({ map: splatCanvas(51, true), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, shininess: 60, specular: 0x331111 });
const splatGeo = new THREE.PlaneGeometry(1, 1);
const splats = [], drips = [];
function splat(p, n, s, v = null) {
  let m;
  const cap = renderer.xr.isPresenting ? 140 : 420;   // (v56) VR-ban kevesebb vérfolt (mindegyik külön rajzolás)
  while (splats.length > cap) scene.remove(splats.shift());
  if (splats.length >= cap) m = splats.shift(); else { m = new THREE.Mesh(splatGeo); m.renderOrder = -2; scene.add(m); }
  const wall = Math.abs(n.y) < 0.5;
  m.material = wall && Math.random() < 0.6 ? dripMat : splatMats[Math.floor(Math.random() * 3)];
  m.position.copy(p).addScaledVector(n, 0.003 + Math.random() * 0.005);
  m.lookAt(_tmpV.copy(m.position).add(n));
  const k = 0.05 + s * 0.12;
  if (m.material === dripMat) { m.position.y -= k * 0.35; m.scale.set(k, k * 0.7, 1); }   // a falon lefelé folyik (v59: lassan megnyúlik, lásd drips)
  else {
    // (v59) ferdén becsapódó csepp: a mozgás irányában megnyúlt folt
    let st = 1;
    if (v) { _bd.copy(v).addScaledVector(n, -v.dot(n)); const tl = _bd.length(), sp = v.length(); if (tl > 0.4 && sp > 0.5) { st = 1 + Math.min(2.2, tl / sp * 2.4); m.updateMatrixWorld(); const q = _bq.copy(m.quaternion).invert(); _bd.applyQuaternion(q); m.rotateZ(Math.atan2(_bd.y, _bd.x) - Math.PI / 2); m.position.addScaledVector(v, 0.02 / Math.max(0.5, sp)); } }
    if (st === 1) m.rotateZ(Math.random() * 6.28);
    m.scale.set(k, k * st, 1);
  }
  if (m.material === dripMat) { m.userData.dk = k; m.userData.dt = 0; drips.push(m); if (drips.length > 60) drips.shift(); }
  splats.push(m);
}
// tócsák: a vérző darabok alatt lassan nőnek (v59: nagyobbak, fényesebbek)
const pools = [];
const poolMat = new THREE.MeshPhongMaterial({ map: splatCanvas(77, false), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, shininess: 140, specular: 0x884444, color: 0xb02020 });
function makePool(p) {
  let m;
  if (pools.length >= 40) { m = pools.shift(); } else { m = new THREE.Mesh(splatGeo, poolMat); m.renderOrder = -2; scene.add(m); }
  m.position.copy(p); m.rotation.set(-Math.PI / 2, 0, Math.random() * 6.28); m.scale.set(0.05, 0.05, 1);
  m.userData.max = 0.45 + Math.random() * 0.4;
  pools.push(m); return m;
}
// ---- (v59) A VÉR RÁFRÖCCSEN A KÖZELI TÁRGYAKRA ÉS EMBEREKRE ----
// a repülő cseppek a tárgyakat (kézben / a földön / ládák) és a többi játékost is eltalálhatják: a tárgy véres lesz (sötétvörösre színeződik + vérfolt kerül rá)
const bloodTargets = [], _btB = new THREE.Box3(), _btS = new THREE.Sphere();
let btFrame = 0;
function addBT(obj, kind, av) {
  if (!obj || !obj.visible || !obj.parent) return;
  if (kind === 'av') { for (const s of av.bodySpheres()) bloodTargets.push({ c: s.c, r: s.r, kind, av }); return; }
  if (obj.userData.k === 'sword') return;   // (v61) a kard csak ölésnél véres
  if (obj.userData.bsR == null) { obj.updateMatrixWorld(true); _btB.setFromObject(obj); _btB.getBoundingSphere(_btS); obj.userData.bsR = _btS.radius; obj.userData.bsO = obj.worldToLocal(_btS.center.clone()); }
  bloodTargets.push({ c: obj.localToWorld(obj.userData.bsO.clone()), r: obj.userData.bsR, kind, obj });
}
function buildBloodTargets() {
  bloodTargets.length = 0;
  for (const h of hands) if (h.item && h.item.m) addBT(h.item.m, 'it');
  for (const L of looseItems) addBT(L.m, 'it');
  for (const [, r] of net.remotes) { if (r.items) for (const m of r.items) if (m) addBT(m, 'it'); if (r.avatar && !r.d) addBT(r.avatar.root, 'av', r.avatar); }
  for (const n of npcs) if (n.alive && n.avatar && (!n.bot || n.shown)) addBT(n.avatar.root, 'av', n.avatar);
  if (myMirrorAvatar && myMirrorAvatar.root.visible) addBT(myMirrorAvatar.root, 'av', myMirrorAvatar);
}
const _stRay = new THREE.Raycaster(), _stN = new THREE.Vector3(), _stC = new THREE.Color(0x4a0005);
// (v61) a tárgy TEXTÚRÁJA lesz véres (nem matrica): az anyag shaderébe kerülnek a vérfoltok (a tárgy saját terében),
// zajos, fröccsenős szélű foltok, sötétvörös, nedvesen csillogó
const BS_N = 12;
function bloodPatchMat(mat) {
  const m = mat.clone(), arr = []; for (let i = 0; i < BS_N; i++) arr.push(new THREE.Vector4(0, 0, 0, 0));
  m.userData.bs = { v: arr, n: 0 };
  m.onBeforeCompile = sh => {
    sh.uniforms.uBS = { value: arr };
    sh.vertexShader = 'varying vec3 vBP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBP = position;');
    sh.fragmentShader = 'varying vec3 vBP;\nuniform vec4 uBS[' + BS_N + '];\nfloat bsH(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }\nfloat bsN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);\n return mix(mix(mix(bsH(i),bsH(i+vec3(1,0,0)),f.x),mix(bsH(i+vec3(0,1,0)),bsH(i+vec3(1,1,0)),f.x),f.y), mix(mix(bsH(i+vec3(0,0,1)),bsH(i+vec3(1,0,1)),f.x),mix(bsH(i+vec3(0,1,1)),bsH(i+vec3(1,1,1)),f.x),f.y), f.z); }\n' +
      sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float bf = 0.0;
        for (int i = 0; i < ${BS_N}; i++) { vec4 s = uBS[i]; if (s.w <= 0.0) continue;
          float d = length(vBP - s.xyz) / s.w;
          float n = bsN(vBP * (9.0 / s.w)) * 0.55 + bsN(vBP * (31.0 / s.w)) * 0.3;
          bf = max(bf, smoothstep(1.0, 0.55, d + n * 0.6 - 0.25)); }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.004, 0.006) * (0.75 + 0.5 * bsN(vBP * 140.0)), bf * 0.94); }`);
  };
  m.customProgramCacheKey = () => 'bloodpatch' + BS_N;
  return m;
}
function stainItem(obj, p, R = 0.022) {
  obj.userData.stain = true;
  obj.traverse(o => {
    if (!o.isMesh || !o.material || Array.isArray(o.material) || o.userData.noStain) return;
    if (!o.material.userData.bs) o.material = bloodPatchMat(o.material);
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const L = o.worldToLocal(_ia.copy(p)), sc = o.getWorldScale(_ib).x || 1, r = R * (0.7 + Math.random() * 0.7) / sc, bsph = o.geometry.boundingSphere;
    if (L.distanceTo(bsph.center) > bsph.radius + r) return;
    const B = o.material.userData.bs;
    if (B.n < BS_N) { B.v[B.n++].set(L.x, L.y, L.z, r); return; }
    // tele: a legközelebbi folt nő (összefolyik)
    let bi = 0, bd = Infinity; for (let i = 0; i < BS_N; i++) { const d = _ic.set(B.v[i].x, B.v[i].y, B.v[i].z).distanceTo(L); if (d < bd) { bd = d; bi = i; } }
    const v = B.v[bi]; v.w = Math.min(v.w * 1.12, 0.2 / sc); v.x += (L.x - v.x) * 0.3; v.y += (L.y - v.y) * 0.3; v.z += (L.z - v.z) * 0.3;
  });
}
// a kard csak akkor lesz véres, ha valakit megölsz vele: a penge a hegyétől lefelé véres lesz
function bloodySword(m) {
  m.updateMatrixWorld(true);
  const len = ITEM_LEN.sword || 0.9;
  for (let i = 0; i < 9; i++) { const z = len * (0.35 + 0.65 * (i / 8)) ; stainItem(m, m.localToWorld(new THREE.Vector3((Math.random() - 0.5) * 0.02, (Math.random() - 0.5) * 0.02, -z)), 0.05 + 0.03 * (i / 8)); }
}function bloodHitsTarget(b) {
  for (const T of bloodTargets) {
    const dx = b.p.x - T.c.x, dy = b.p.y - T.c.y, dz = b.p.z - T.c.z;
    if (dx * dx + dy * dy + dz * dz > T.r * T.r) continue;
    if (T.kind === 'av') { if (T.av.addBloodMark && Math.random() < 0.5 && (T.av._bmT || 0) < gameT) { T.av._bmT = gameT + 0.05; T.av.addBloodMark(b.p); } }
    else stainItem(T.obj, b.p);
    return true;
  }
  return false;
}
const _bm = new THREE.Matrix4(), _bq = new THREE.Quaternion(), _bs = new THREE.Vector3(), _bf = new THREE.Vector3(), _bo = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0);
function updateBlood(dt) {
  let k = 0;
  if (blood.length && (++btFrame & 1)) buildBloodTargets();
  for (let i = 0; i < blood.length; i++) {
    const b = blood[i];
    b.life -= dt;
    _bf.copy(b.p);
    b.v.y -= GRAVITY * dt;
    b.p.addScaledVector(b.v, dt);
    if (b.life <= 0) continue;
    if (sweepHand(_bf, b.p, _bo, 0.008)) { splat(_bo, sweepNormal, b.s, b.v); b.life = 0; continue; }
    if (bloodTargets.length && b.age > 0.06 && bloodHitsTarget(b)) { b.life = 0; continue; }
    b.age = (b.age || 0) + dt;
    const sp = b.v.length();
    if (sp > 0.3) _bq.setFromUnitVectors(_UP, _bd.copy(b.v).divideScalar(sp)); else _bq.identity();
    _bs.set(b.s, b.s * Math.min(4, 1 + sp * 0.35), b.s);
    _bm.compose(b.p, _bq, _bs);
    bloodMesh.setMatrixAt(k++, _bm);
  }
  for (let i = blood.length - 1; i >= 0; i--) if (blood[i].life <= 0) blood.splice(i, 1);
  bloodMesh.count = k;
  bloodMesh.instanceMatrix.needsUpdate = true;
  // (v59) a falra fröccsent vér lassan lefelé folyik (a csík megnyúlik)
  for (let i = drips.length - 1; i >= 0; i--) { const m = drips[i], u = m.userData; if (m.material !== dripMat || !m.parent) { drips.splice(i, 1); continue; } if (u.dt >= 4) { drips.splice(i, 1); continue; } const a = Math.min(1, u.dt / 4), b = Math.min(1, (u.dt += dt) / 4); const e0 = 0.7 + 1.3 * Math.sqrt(a), e1 = 0.7 + 1.3 * Math.sqrt(b); m.scale.y = u.dk * e1; m.position.y -= u.dk * (e1 - e0) * 0.5; }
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
  while (gore.length > (renderer.xr.isPresenting ? 45 : 90)) { const i = gore.findIndex(x => !x.held); if (i < 0) break; const o = gore.splice(i, 1)[0]; scene.remove(o.mesh); if (o.mesh.geometry !== chunkGeo) o.mesh.geometry.dispose(); }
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
// (v61) seb: a modellből kiszakadó kis / nagy húscafatok (3D, leesnek, véreznek), ütés: zúzódás
function fleshBits(p, n, cnt) {
  for (let i = 0; i < cnt; i++) {
    const m = new THREE.Mesh(chunkGeo, chunkMats[(Math.random() * chunkMats.length) | 0]);
    const s = i === 0 ? 0.014 + Math.random() * 0.01 : 0.004 + Math.random() * 0.01; m.scale.set(s, s * (0.5 + Math.random() * 0.9), s * (0.6 + Math.random() * 0.7));
    m.position.copy(p).addScaledVector(n, 0.01); m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    const v = n.clone().multiplyScalar(0.5 + Math.random() * 1.3).add(_bd.set(Math.random() - 0.5, Math.random() * 0.6, Math.random() - 0.5).multiplyScalar(0.9));
    const g = goreEntry({ mesh: m, kind: 'chunk', radius: s * 1.5, cutL: new THREE.Vector3(), cutD: new THREE.Vector3(0, 1, 0) }, v);
    g.r = Math.max(0.008, s); g.bleed = 0.5 + Math.random(); g.chunk = true;
  }
}
function woundFx(av, p, k, s) {
  if (!av) return;
  if (k === 'p') { if (av.addBruise) av.addBruise(p, 1.6); return; }
  const w = av.addMark(p, k, s || 0);
  if (w) fleshBits(w.p, w.n, k === 's' ? 3 : 4 + ((Math.random() * 4) | 0));
}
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
// (v43) PVP szabály: játékon kívül más játékost csak a SAND BOX piros négyzeteiben (NPC részleg, PVP aréna) lehet bántani
const inPvpZone = p => inRect(p, SB_NPC, 0.3) || inRect(p, SB_PVP, 0.3) || (inDL(p) && !inSafe8(p));
const _pvh = new THREE.Vector3();
function canHurtRemote(r) {
  if (game.mine) return true;
  getHead(_pvh);
  return inPvpZone(_pvh) && inPvpZone(r.h);
}
function forEachTarget(cb) {
  for (const [id, r] of net.remotes) if (r.avatar && !r.d && canHurtRemote(r)) cb(id, r.avatar, r.m === 0, r);
  for (const n of npcs) if (n.alive && n.avatar && (!n.bot || n.shown)) cb(n.id, n.avatar, !n.mon, n);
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
  if (ev.k === 'b') {                     // (v68) bottal ütés
    const n = npcById(ev.to); if (!n || !n.alive) return; bloodBurst(p, 8, 1.2); if (!playSound('punch', p, 1)) beep(110, 0.12, 0.08, 'square');
    n.cs++; if (n.bot) botAngry(n, ev.from); n.dmg = (n.dmg || 0) + (+ev.dm || 0) * (n.mon ? 0.35 : 1); if (n.dmg >= 0.999) killNPC(n, 's', null); return;
  }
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
    if (myMirrorAvatar) woundFx(myMirrorAvatar, p, ev.k, ev.s);
    me.flash = Math.max(me.flash, ev.k === 'p' ? 0.6 : 0.35);
    for (const h of hands) haptic(h, ev.k === 'p' ? 1 : 0.9, ev.k === 'p' ? 200 : 80);
    if (ev.k !== 'p') beep(110, 0.12, 0.07, 'sawtooth');
    me.dmg += ev.dm != null ? ev.dm * (me.form ? 0.35 : 1) : DMG[dmgKey][me.form ? 1 : 0];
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
    woundFx(n.avatar, p, ev.k, ev.s);
    if (ev.k === 's') n.ss++; else n.cs++;
    if (ev.k !== 'p') beep(130, 0.1, 0.05, 'sawtooth');
    if (n.bot) botAngry(n, ev.from);
    n.dmg = (n.dmg || 0) + (ev.dm != null ? ev.dm * (n.mon ? 0.35 : 1) : DMG[dmgKey][n.mon ? 1 : 0]);
    if (n.dmg >= 0.999) killNPC(n, ev.k === 'p' ? 'slam' : ev.k, ev.v ? V3(ev.v) : null);
    return;
  }
  const r = net.remotes.get(ev.to);
  if (r && r.avatar && !r.d) woundFx(r.avatar, p, ev.k, ev.s);
}
// 1-es szörny: a karom (kéz hitbox) hozzáér valakihez -> karmolás nyom
function updateClaws() {
  if ((me.form !== 1 && me.form !== 3) || me.downT > 0) return;
  for (const h of hands) {
    if (!h.active || (me.form === 3 && h.trig) || h.grab || Math.max(h.grabWant || 0, h.clawOff || 0) > gameT) continue;   // (v66) fogás közben nem karmol (különben a fogott játékos belehalt)
    if (!h.clawIn) { h.clawIn = new Set(); h.clawT = {}; }
    const now = new Set();
    forEachTarget((id, av) => {
      if (hands.some(x => x.grab && x.grab.id === id)) return;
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
      const on = h.grab.btn === 'g' ? h.gripBtn : h.trig;
      if (!on || me.dead || me.form === 0 || !targetAlive(h.grab.id)) releaseGrab(h, !on && !me.dead && targetAlive(h.grab.id));
      else holdRemote(h, dt);
      continue;
    }
    if (me.dead || h.used || me.pillHand === h || h.busy || armGone(h) || me.downT > 0) continue;
    // (v66) MEGFOGÁS: ravasszal VAGY markolattal; a gombnyomás után még fél mp-ig elkapja, akihez a kezed odaér
    if (me.form !== 0 && !(myFPAvatar && myFPAvatar.hasHand && !myFPAvatar.hasHand[h.side])) {
      if (h.trigDown) { h.grabWant = gameT + GRAB_BUF; h.grabBtn = 't'; } else if (h.gripDown && !desk.on) { h.grabWant = gameT + GRAB_BUF; h.grabBtn = 'g'; }
      if ((h.grabWant || 0) > gameT && (h.grabBtn === 'g' ? h.gripBtn : h.trig)) {
        // 2-es / 3-as szörny: ravasszal a gyors mozdulat ütés (updateStrikes), markolattal bármilyen gyorsan elkapja
        const fast = h.grabBtn === 't' && me.form >= 2 && Math.min(h.wvel.length(), _v1.copy(h.wvel).sub(vel).length()) > KO_SPEED;
        let best = null, bd = GRAB_R, part = 'body';
        if (!fast) forEachTarget((id, av, base) => { if (!base) return; const r = av.grabTest(h.vis); if (r.d < bd) { bd = r.d; best = id; part = r.part; } });   // csak az alap majom fogható meg
        if (best) {
          h.grab = { id: best, part, t: gameT, pair: null, btn: h.grabBtn }; h.busy = true; h.touching = false; h.grabWant = 0;
          haptic(h, 1, 60); beep(240, 0.08, 0.06, 'square');
          continue;
        }
      }
    }
    if (!h.trigDown) continue;
    if (me.form !== 0) {
      // kéz nélküli kar (2-es szörny bal karja) = fegyver: a ravasz lő
      const hasHand = !myFPAvatar || !myFPAvatar.hasHand || myFPAvatar.hasHand[h.side];
      if (!hasHand) { if (h.shotCool <= 0) fire(h); continue; }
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
    if (mine && !ev.nog) { const h = handBySide(ev.hs); if (h && h.active && !h.piece && !h.item) grabPiece(h, g); }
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
// (v66) a kezedben tartott JÁTÉKOS teste is ütközik a falakkal (eddig csak az számított, ha a kezed ért a falhoz): ha gyorsan a falnak csapod, meghal
function holdRemote(h, dt) {
  const g = h.grab, r = net.remotes.get(g.id); if (!r || !r.avatar) return;
  const first = hands.find(x => x !== h && x.grab && x.grab.id === g.id && x.grab.t < g.t); if (first) return;     // az viszi, amelyik kéz előbb fogta meg
  if (!g.sim) { g.off = r.h.clone().sub(h.vis); g.sim = { rem: true, head: r.h.clone(), vel: new THREE.Vector3(), sv: new THREE.Vector3(), avatar: r.avatar, lastTgt: null }; }
  { const L_ = g.off.length(); if (L_ > HOLD_DIST) g.off.setLength(Math.max(HOLD_DIST, L_ - 3 * dt)); }
  g.sim.avatar = r.avatar;
  const keep = colliders; colliders = nearColliders(collidersAt(g.sim.head), g.sim.head, 2.2);
  const w = heldNPCMove(g.sim, _nt.copy(h.vis).add(g.off), { key: 'me-' + h.side }, dt);
  colliders = keep;
  if (w > SLAM_ME && gameT - g.t > 0.15 && (h.slamCool || 0) <= 0) { h.slamCool = 0.5; haptic(h, 1, 200); heldSlam(h, w); }
}
function releaseGrab(h, throwIt) {
  const g = h.grab; h.grab = null; h.busy = false;
  const spd = h.throwSpd || 9; h.throwSpd = 0; if (throwIt) h.clawOff = gameT + 0.4;
  if (!g || !throwIt) return;
  const v = h.wvel.clone().multiplyScalar(1.7);
  if (desk.on) { camera.getWorldDirection(_v1).multiplyScalar(spd); v.copy(_v1); if (v.y < 2) v.y = Math.min(2, v.y + 2); }     // (v66) PC: arra dobja, amerre nézel (eddig csak leejtette)
  if (v.length() > 14) v.setLength(14);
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
  s.v = Array.isArray(ev.v) ? ev.v : null; s.vt = gameT;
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
// (v51) pont üzenet (a látótér alján, pár másodpercig)
const ptsText = makeNameTag(' ');
ptsText.material.depthTest = false; ptsText.renderOrder = 1001; ptsText.position.set(0, 0.06, -0.3); ptsText.scale.set(0.2, 0.05, 1); ptsText.visible = false; camera.add(ptsText);
let ptsT = 0;
// (v53) valakinél újabb verzió fut: a kezdőképernyőn azonnal újratölt, játék közben kiírja
let _newerT = -99;
function newerBuild(v) {
  if (startScreen.style.display !== 'none' && sessionStorage.getItem('lab_reload') !== String(v)) { sessionStorage.setItem('lab_reload', String(v)); location.replace(location.pathname + '?v=' + v); return; }
  if (gameT - _newerT < 30) return; _newerT = gameT;
  setStatus('ÚJ VERZIÓ (v' + v + ')! TÖLTSD ÚJRA AZ OLDALT');
  if (typeof showPts === 'function') showPts('ÚJ VERZIÓ! TÖLTSD ÚJRA AZ OLDALT');
}
// (v66) az új verziót a saját oldalunkon ellenőrizzük (valaki hamis verziószámmal ne tudja újratöltetni mindenkinél a játékot)
let _newerAsk = -1e9;
function checkNewer() {
  if (performance.now() - _newerAsk < 60000) return; _newerAsk = performance.now();
  fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.json()).then(j => { if (j && +j.v > BUILD) newerBuild(+j.v); }).catch(() => {});
}
function showPts(msg) { ptsText.userData.setText(msg); ptsText.visible = true; ptsT = 4; }
function awardPoints(won) {
  const n = won ? 100 : 25; me.points += n; saveHatState();
  if (ECO) { ECO.showMoney(0, n); ECO.touch(); } else showPts('+' + n); drawShopScreens();
  beep(won ? 660 : 440, 0.12, 0.06, 'square'); if (won) beep(880, 0.15, 0.05, 'square');
}
const koText = makeNameTag('LEÜTÖTTEK');
koText.material.depthTest = false; koText.renderOrder = 1000; koText.position.set(0, -0.03, -0.3); koText.scale.set(0.2, 0.05, 1); koText.visible = false; camera.add(koText);
function updateKO(dt) {
  if (ptsT > 0) { ptsT -= dt; if (ptsT <= 0) ptsText.visible = false; }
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
function collidersAt(p) { const m = mapAt(p); return m ? m.colliders : dl && inDL(p) ? dl.colliders : lobbyColliders; }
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
// ---- RONGYBABA (mint Garry's Mod-ban): a test 10 pontból áll (medence, mellkas, has, fej, vállak, könyökök, kezek),
//  merev rudakkal összekötve. Gravitáció, ütközés a falakkal / padlóval / tárgyakkal, súrlódás, kis pattanás.
//  Eldobva / leütve / meglökve teljesen ernyedt, pörög, a végtagok csapkodnak; utána a test felkel.
//  (A játék logikája – hol van a test – nem változik: a rongybaba a test valódi helyét követi egy rugóval.)
const RAG_R = [0.15, 0.17, 0.14, 0.08, 0.06, 0.07, 0.08, 0.06, 0.07, 0.12];   // 0 medence, 1 mellkas, 2 fej, 3-5 bal váll/könyök/kéz, 6-8 jobb, 9 has
const RAG_TORSO = [0, 1, 3, 6, 9];
const RAG_SUB = 3, RAG_IT = 10, RAG_GETUP = 1.1;   // (v58) merevebb rudak (nem nyúlik mint a gumi), lassabb, simább felállás
const _rgv = new THREE.Vector3(), _rgw = new THREE.Vector3(), _rgc = new THREE.Vector3(), _rgt = new THREE.Vector3(), _rgn = new THREE.Vector3();
const _rgm = new THREE.Matrix4(), _rgq = new THREE.Quaternion(), _rgq2 = new THREE.Quaternion(), _rgX = new THREE.Vector3(), _rgY = new THREE.Vector3(), _rgZ = new THREE.Vector3();
const _rgBox = [];
function ragBasis(P, out) {
  // a törzs iránya: fel = medence -> mellkas, jobbra = bal váll -> jobb váll
  _rgY.subVectors(P[1], P[0]).normalize();
  _rgX.subVectors(P[6], P[3]); _rgX.addScaledVector(_rgY, -_rgX.dot(_rgY));
  if (_rgX.lengthSq() < 1e-8) _rgX.set(1, 0, 0); _rgX.normalize();
  _rgZ.crossVectors(_rgX, _rgY);
  _rgm.makeBasis(_rgX, _rgY, _rgZ); return out.setFromRotationMatrix(_rgm);
}
function ragMake(av, st, headPos, hint, lying, vel0 = null) {
  const R = av.ragRest();
  const L = [R.bottom.clone().add(_rgv.set(0, 0.1, 0)), R.chest.clone(), R.head.clone(), R.shL.clone(), R.elL.clone(), R.haL.clone(), R.shR.clone(), R.elR.clone(), R.haR.clone(),
    R.bottom.clone().lerp(R.chest, 0.5).add(_rgv.set(0, 0, -0.14))];
  const rg = { L, p: [], o: [], cons: [], qRestInv: new THREE.Quaternion(), touch: new Array(10).fill(false), tn: new Float32Array(30), age: 0 };
  ragBasis(L, rg.qRestInv); rg.qRestInv.invert();
  // a mostani póz (az avatar gyökere) szerint a világba
  av.root.updateMatrixWorld(true);
  for (let i = 0; i < 10; i++) { const w = L[i].clone().applyQuaternion(av.root.quaternion).add(av.root.position); rg.p.push(w); rg.o.push(w.clone()); }
  const link = (a, b, k = 1, min = false) => rg.cons.push([a, b, L[a].distanceTo(L[b]), k, min]);
  for (let i = 0; i < RAG_TORSO.length; i++) for (let j = i + 1; j < RAG_TORSO.length; j++) link(RAG_TORSO[i], RAG_TORSO[j]);
  link(2, 1, 1); link(2, 3, 0.55); link(2, 6, 0.55); link(2, 9, 0.3);                // fej (kicsit hajlik a nyak)
  link(3, 4); link(4, 5); link(6, 7); link(7, 8);                                    // karok
  rg.cons.push([3, 5, L[3].distanceTo(L[5]) * 0.45, 1, true], [6, 8, L[6].distanceTo(L[8]) * 0.45, 1, true]);   // a kar nem hajlik át önmagán
  rg.cons.push([5, 0, 0.18, 1, true], [8, 0, 0.18, 1, true], [5, 1, 0.16, 1, true], [8, 1, 0.16, 1, true], [2, 0, L[2].distanceTo(L[0]) * 0.75, 1, true]);
  // kezdő sebesség: a test mozgása + az ütés (a fej jobban, a medence kevésbé -> felborul, pörög)
  const h = 1 / 60 / RAG_SUB;
  const v0 = (vel0 || st.hv || _rgv.set(0, 0, 0)).clone();
  // dobásnál (ütés nélkül) pörög: a fej a repülés irányába, a medence visszafelé kap egy kis plusz sebességet
  const sp0 = v0.length(), spin = !hint && sp0 > 1 ? _rgw.copy(v0).setY(0).normalize().multiplyScalar(Math.min(3, sp0 * 0.45) * (Math.random() < 0.3 ? -1 : 1)) : null;
  if (v0.length() > 12) v0.setLength(12);
  const hit = hint ? hint.clone() : null;
  for (let i = 0; i < 10; i++) {
    const v = v0.clone();
    if (hit) v.addScaledVector(hit, i === 2 ? 1.0 : i === 1 ? 0.75 : i === 0 ? 0.15 : 0.5);
    else if (spin) v.addScaledVector(spin, i === 2 ? 1 : i === 1 ? 0.6 : i === 0 ? -0.6 : 0.2);
    else if (lying && i === 2) v.add(_rgt.set(0, 0, 0.9).applyQuaternion(av.root.quaternion));   // ütés irány nélkül: hanyatt rogy
    v.x += (Math.random() - 0.5) * 0.4; v.z += (Math.random() - 0.5) * 0.4;           // egy kis véletlen (nem mindig ugyanúgy esik)
    rg.o[i].addScaledVector(v, -h);
  }
  st.rag = rg;
}
function ragStep(rg, dt, target, yFollow) {
  const h = Math.max(1e-3, Math.min(dt, 1 / 30)) / RAG_SUB, h2 = h * h, P = rg.p, O = rg.o;
  // a közeli ütközők (egyszer képkockánként)
  _rgc.set(0, 0, 0); for (const i of RAG_TORSO) _rgc.add(P[i]); _rgc.divideScalar(RAG_TORSO.length);
  // ha nagyon elszakadt a valódi helyétől (teleport, újraéledés): odaugrik
  if (target && _rgt.subVectors(target, _rgc).setY(yFollow ? _rgt.y : 0).length() > 2.5) { for (let i = 0; i < 10; i++) { P[i].add(_rgt); O[i].add(_rgt); } _rgc.add(_rgt); }
  _rgBox.length = 0;
  for (const b of collidersAt(_rgc)) {
    if (b.max.x < _rgc.x - 2.2 || b.min.x > _rgc.x + 2.2 || b.max.y < _rgc.y - 2.2 || b.min.y > _rgc.y + 2.2 || b.max.z < _rgc.z - 2.2 || b.min.z > _rgc.z + 2.2) continue;
    _rgBox.push(b);
  }
  for (let s = 0; s < RAG_SUB; s++) {
    // a test valódi helyét követő rugó (csak a tömegközéppontot húzza, a forgást nem)
    let ax = 0, ay = -GRAVITY, az = 0;
    if (target) {
      _rgc.set(0, 0, 0); _rgw.set(0, 0, 0);
      for (const i of RAG_TORSO) { _rgc.add(P[i]); _rgw.add(_rgv.subVectors(P[i], O[i])); }
      _rgc.divideScalar(RAG_TORSO.length); _rgw.divideScalar(RAG_TORSO.length * h);
      // (v58) fekve gyenge rugó (nem húzza / rángatja a testet a földön a hálózati hely után), csak ha nagyon messze kerül
      const dx = target.x - _rgc.x, dz = target.z - _rgc.z, far = Math.hypot(dx, dz);
      const K = yFollow ? 28 : far > 0.9 ? 20 : far > 0.45 ? 6 : 0, C = yFollow ? 7 : K > 0 ? 3 : 0;
      ax = K * dx - C * _rgw.x; az = K * dz - C * _rgw.z;
      if (yFollow && target.y > _rgc.y) ay += 28 * (target.y - _rgc.y) - 7 * Math.max(0, _rgw.y);
    }
    for (let i = 0; i < 10; i++) {
      const p = P[i], o = O[i];
      _rgv.subVectors(p, o).multiplyScalar(0.998);      // légellenállás
      o.copy(p);
      p.add(_rgv); p.x += ax * h2; p.y += ay * h2; p.z += az * h2;
      rg.touch[i] = false;
    }
    for (let it = 0; it < RAG_IT; it++) {
      // merev rudak
      for (const c of rg.cons) {
        const a = P[c[0]], b = P[c[1]];
        _rgv.subVectors(b, a); const d = _rgv.length(); if (d < 1e-6) continue;
        if (c[4] && d >= c[2]) continue;                  // "legalább ennyi" távolság
        const k = (d - c[2]) / d * 0.5 * c[3];
        a.addScaledVector(_rgv, k); b.addScaledVector(_rgv, -k);
      }
      // ütközés: gömb a dobozokkal (fal, padló, tárgyak)
      for (let i = 0; i < 10; i++) {
        const p = P[i], r = RAG_R[i];
        for (const bx of _rgBox) {
          _rgn.set(Math.max(bx.min.x, Math.min(p.x, bx.max.x)), Math.max(bx.min.y, Math.min(p.y, bx.max.y)), Math.max(bx.min.z, Math.min(p.z, bx.max.z)));
          _rgn.subVectors(p, _rgn); let d = _rgn.length();
          if (d >= r) continue;
          if (d < 1e-6) {                                  // a közepe bent van: a legközelebbi oldalon ki (padlónál felfelé)
            if (bx.max.y - p.y < 0.4) { _rgn.set(0, 1, 0); d = -(bx.max.y - p.y); }
            else { let best = Infinity; for (const a of AX) { const lo = p[a] - bx.min[a], hi = bx.max[a] - p[a]; if (lo < best) { best = lo; _rgn.set(0, 0, 0); _rgn[a] = -1; d = -lo; } if (hi < best) { best = hi; _rgn.set(0, 0, 0); _rgn[a] = 1; d = -hi; } } }
          } else _rgn.divideScalar(d);
          p.addScaledVector(_rgn, r - d);
          if (!rg.touch[i] || _rgn.y > rg.tn[i * 3 + 1]) { rg.touch[i] = true; (rg.tn || (rg.tn = new Float32Array(30))).set([_rgn.x, _rgn.y, _rgn.z], i * 3); }
        }
      }
    }
    // súrlódás + kis pattanás az érintkező pontokon
    for (let i = 0; i < 10; i++) {
      if (!rg.touch[i]) continue;
      const p = P[i], o = O[i], tn = rg.tn;
      _rgn.set(tn[i * 3], tn[i * 3 + 1], tn[i * 3 + 2]);
      _rgv.subVectors(p, o); const vn = _rgv.dot(_rgn);
      _rgw.copy(_rgn).multiplyScalar(vn);                   // a felületre merőleges rész
      _rgv.sub(_rgw);
      // (v58) súrlódás: lassan csúszó pont megáll (tapad), gyorsan csúszó lassul -> nem csúszkál a földön
      if (_rgv.lengthSq() < (0.25 * h) * (0.25 * h)) _rgv.set(0, 0, 0); else _rgv.multiplyScalar(_rgn.y > 0.5 ? 0.8 : 0.9);
      if (vn < 0) _rgw.multiplyScalar(-0.15);                // kis pattanás
      o.copy(p).sub(_rgv.add(_rgw));
    }
  }
  rg.age += dt;
}
// az avatar beállítása a rongybaba pontjaiból (blend: 0 = rongybaba, 1 = álló póz)
const _rgPel = new THREE.Vector3(), _rgHead = new THREE.Vector3(), _rgLh = new THREE.Vector3(), _rgRh = new THREE.Vector3(), _rgPos = new THREE.Vector3(), _rgLe = new THREE.Vector3(), _rgRe = new THREE.Vector3();
function ragApply(av, rg, blend, upQ, upPel, upHead, upL, upR) {
  ragBasis(rg.p, _rgq).multiply(rg.qRestInv);
  _rgPel.copy(rg.p[0]); _rgHead.copy(rg.p[2]); _rgLh.copy(rg.p[5]); _rgRh.copy(rg.p[8]); _rgLe.copy(rg.p[4]); _rgRe.copy(rg.p[7]);
  if (blend > 0) {
    _rgq.slerp(upQ, blend); _rgPel.lerp(upPel, blend); _rgHead.lerp(upHead, blend);
    _rgLh.lerp(upL, blend); _rgRh.lerp(upR, blend);
  }
  _rgPos.copy(rg.L[0]).applyQuaternion(_rgq); _rgPos.subVectors(_rgPel, _rgPos);
  av.ragPose(_rgq, _rgPos, _rgHead, _rgLh, _rgRh, undefined, blend > 0.5 ? null : _rgLe, blend > 0.5 ? null : _rgRe);
  av.root.updateMatrixWorld(true);
}
const _upQ = new THREE.Quaternion(), _upPel = new THREE.Vector3(), _upHead = new THREE.Vector3(), _upL = new THREE.Vector3(), _upR = new THREE.Vector3(), _ragTgt = new THREE.Vector3();
// limp: most ernyedt (leütve / repül); lying: leütve fekszik
function flopAvatar(av, st, headPos, headQ, lying, dt, id = null, limp = lying, vel = null) {
  _fax.set(0, 0, -1).applyQuaternion(headQ); _fy.setFromAxisAngle(_YAX, Math.atan2(-_fax.x, -_fax.z));
  // a valódi fej sebessége (simítva)
  if (!st.lh) { st.lh = headPos.clone(); st.hv = new THREE.Vector3(); }
  if (dt > 1e-4) { _fv.subVectors(headPos, st.lh).divideScalar(dt); if (_fv.lengthSq() < 400) st.hv.lerp(_fv, 1 - Math.exp(-12 * dt)); }
  st.lh.copy(headPos);
  // repülés / ütés után még kicsit ernyedten fekve marad, csak utána kel fel
  if (limp) st.limpHold = 1.1; else if ((st.limpHold || 0) > 0 && st.rag) { st.limpHold -= dt; limp = true; }
  if (!av.ragRest) { av.update(headPos, _fy, null, null, dt); st.tilt = limp ? 1 : 0; return; }
  if (limp) {
    if (!st.rag) {
      let hint = null;
      const ks = id != null ? koState.get(id) : null;
      if (ks && ks.v && gameT - (ks.vt || 0) < 1.5) hint = new THREE.Vector3(+ks.v[0] || 0, +ks.v[1] || 0, +ks.v[2] || 0);
      av.update(headPos, _fy, null, null, dt);                     // a mostani helyéről indul
      ragMake(av, st, headPos, hint, lying, vel); st.kvt = ks ? ks.vt : 0;
    } else {
      // már fekszik / repül, és újra megütik: újabb lökés
      const ks = id != null ? koState.get(id) : null;
      if (ks && ks.v && ks.vt !== st.kvt && gameT - ks.vt < 0.5) { st.kvt = ks.vt; const hh = 1 / 60 / RAG_SUB; for (let i = 0; i < 10; i++) st.rag.o[i].addScaledVector(_rgv.set(+ks.v[0] || 0, +ks.v[1] || 0, +ks.v[2] || 0), -hh * (i === 2 ? 1 : 0.6)); }
    }
    st.getup = 0; st.tilt = 1;
  } else if (st.rag) {
    st.getup = (st.getup || 0) + dt / RAG_GETUP; st.tilt = Math.max(0.03, 1 - st.getup);
  } else { st.tilt = 0; av.update(headPos, _fy, null, null, dt); return; }
  const rg = st.rag;
  // a rugó célpontja: a test valódi helye (a fej alatt kb. a törzs közepe)
  _ragTgt.copy(headPos); _ragTgt.y -= 0.45;
  const yFollow = !lying || (_ragTgt.y - rg.p[0].y > 1.2);
  ragStep(rg, dt, _ragTgt, yFollow);
  if (rg.p.some(q => !isFinite(q.x + q.y + q.z))) { st.rag = null; st.tilt = 0; av.update(headPos, _fy, null, null, dt); return; }   // (biztonság)
  let blend = 0;
  if (!limp) {
    const k = Math.min(1, st.getup); blend = k * k * (3 - 2 * k);
    // az álló póz (ahová felkel)
    _upL.set(-0.3, -0.7, 0.06).applyQuaternion(_fy).add(headPos); _upR.set(0.3, -0.7, 0.06).applyQuaternion(_fy).add(headPos);
    av.update(headPos, _fy, { p: _upL, q: null, f: [0.15, 0.25, 0.25] }, { p: _upR, q: null, f: [0.15, 0.25, 0.25] }, dt);
    _upQ.copy(av.root.quaternion); _upPel.copy(rg.L[0]).applyQuaternion(_upQ).add(av.root.position);
    _upHead.copy(rg.L[2]).applyQuaternion(_upQ).add(av.root.position);
    if (st.getup >= 1) { st.rag = null; st.tilt = 0; return; }
  }
  ragApply(av, rg, blend, _upQ, _upPel, _upHead, _upL, _upR);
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
        if (r.d || r.m === 0 || !r.avatar || r.k || !canKO(id, 1) || !canHurtRemote(r)) continue;
        const hs = r.avatar.bodySpheres()[0]; if (!hs || r.avatar.missing & 1) continue;
        const tp = handTouches(h, hs.c, hs.r + 0.03);
        if (tp && tp.y > hs.c.y - hs.r * 0.5) { hit = id; break; }   // csak a fejet (nem a vállat / mellkast)
      }
      if (!hit) for (const n of bots) { if (!n.alive || !n.mon || !n.shown || !n.avatar || !canKO(n.id, 1)) continue; const hs = n.avatar.bodySpheres()[0], tp = hs && handTouches(h, hs.c, hs.r + 0.03); if (tp && tp.y > hs.c.y - hs.r * 0.5) { hit = n.id; break; } }
      if (hit) { _v1.copy(h.wvel).setY(0); if (_v1.lengthSq() < 1e-4) _v1.set(0, 0, -1).applyQuaternion(camera.quaternion).setY(0); _v1.normalize().multiplyScalar(1.8); emit({ e: 'ko', to: hit, t: KO_MONSTER_T, m: 1, v: A3(_v1) }); h.strikeCool = 0.8; haptic(h, 1, 120); }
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
  { const o = me.grabbed.off, L_ = o.length(); if (L_ > HOLD_DIST) o.setLength(Math.max(HOLD_DIST, L_ - 3 * dt)); }   // (v66) a szörny magához húz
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
const inSandArea = p => (p.x > SB.x0 && p.x < SB.x1 + 0.2 && p.z > 3.2 && p.z < SB.z1 + 0.2) || inRect(p, MC, 0.1) || inRect(p, IC, 0.1) || inDL(p);
function dieMe(cause) {
  if (me.dead) return;
  if (ECO) ECO.onDeath();                 // (v68) az igazi tárgyaid a halálod helyén maradnak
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
  deathSnd(_head, me.form, 0.8); if (!playSound('deathMe', null, 0.75)) beep(60, 1.0, 0.1, 'sawtooth');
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
      else { const toGL = me.deathInGame || inGLArea(me.deathPos) || inMapArea(me.deathPos) || inRRArea(me.deathPos); respawn(inDL(me.deathPos) && ECO ? ECO.SAFE_SP : inSandArea(me.deathPos) ? SANDBOX_SPAWN : toGL ? GL_SPAWN : SPAWN, toGL ? GL_YAW : null); }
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
  if (r.h) deathSnd(r.h, r.m);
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
const GL = { x0: 40, x1: 50, z0: -22, z1: -10, H: 4.5 };     // (v49) eddig z -6..6 volt: belelógott a tárgy folyosóba (láthatatlan fal)
const GL_SPAWN = new THREE.Vector3(41.6, 0.3, -16), GL_YAW = -Math.PI / 2;      // a szavazó fal felé néz
const ANTE_SPAWN = new THREE.Vector3(10.8, 0.3, -1.9), ANTE_YAW = Math.PI;    // az előtérben, háttal a GAME ajtónak
const inRRArea = p => Math.abs(p.x - RR.x) < RR.W / 2 + 0.5 && Math.abs(p.z - RR.z) < RR.W / 2 + 0.5 && p.y < RR.H + 2;
const inGLArea = p => p.x > GL.x0 && p.x < GL.x1 && p.z > GL.z0 && p.z < GL.z1 && p.y < 8;
const MODE_VOTE_T = 25, MAP_VOTE_T = 15, END_SHOW_T = 6, HIDE_T = 15, PVP_T = 15 * 60, HS_T = 3 * 60, PVP_HP = 4;
const MAPS = [{ name: 'LABOR' }, { name: 'ISKOLA' }];

// --- a játék pálya (messze a lobbytól) ---
const MAP_ORIGIN = new THREE.Vector3(100, 0, -30);
// feljárók a teraszokra (a terasz szélének 2 blokkja + az irány, amerre lefelé megy; 9 blokk hosszú, 5 blokk magas)
const gm = buildLabMap({ origin: MAP_ORIGIN });   // (v59) teljesen új labor pálya
scene.add(gm.group);
const mapColliders = gm.colliders;
// (v72) OPTIMALIZÁLÁS: a titkos laborban, csukott ajtónál a lobby és a SAND BOX dolgait egyáltalán nem rajzoljuk (eddig a falak mögött is rajzolta);
//  ami nem látszik, annak a helyét sem számoljuk ki képkockánként
const _cuH = new THREE.Vector3(), cuOff = [], cuHid = [], DL_BOX = new THREE.Box3(new THREE.Vector3(-105, -4, 21.5), new THREE.Vector3(8.2, 9, 150.5)), DL_FAR = new THREE.Box3(new THREE.Vector3(-108, -7, 18.5), new THREE.Vector3(11, 12, 153.5));
function cullKind(c) {      // 0: mindig marad, 1: álló tárgy a laboron kívül, 2: a helye szerint
  if (c === rig || c === dl.group || c.userData.noCull) return 0;
  let bad = false; c.traverse(o => { if (o.isLight || o.isCamera || o.isPoints || o.isInstancedMesh || o.isLine) bad = true; }); if (bad) return 0;
  if ((c.isMesh && !c.matrixAutoUpdate) || (c.name || '').startsWith('zone_')) return new THREE.Box3().setFromObject(c).intersectsBox(DL_BOX) ? 0 : 1;
  return 2;
}
// (v73) álló, apró dolgok (gombok, feliratok, dobozkák) messziről csak pár képpontnak látszanak: ilyenkor nem rajzoljuk ki őket. Ami egyszer megmozdult, azt ez soha nem rejti el.
function cullTiny(c) {
  if (c._cuR === undefined) {
    c._cuR = 0; let bad = c === rig || !!c.userData.noCull || !(c.position.x || c.position.z); if (!bad) c.traverse(o => { if (o.isLight || o.isCamera || o.isPoints || o.isSprite || o.isInstancedMesh || o.isSkinnedMesh || o.isLine || o.userData.noCull) bad = true; });
    if (!bad) { const b = new THREE.Box3().setFromObject(c), r = b.isEmpty() ? 0 : b.getSize(new THREE.Vector3()).length() / 2; if (r > 0.04 && r < 0.7) { c._cuR = Math.max(81, (r / 0.011) ** 2); c._cuP = c.position.clone(); c._cuS = c.scale.x; c._cuC = b.getCenter(new THREE.Vector3()); c._cuO = r; } }
  }
  if (!c._cuR) return false; if (c._cuS !== c.scale.x || !c._cuP.equals(c.position)) { c._cuR = 0; return false; }
  return c._cuP.distanceToSquared(_cuH) > c._cuR || shopHid(c._cuC, c._cuO);
}
// a lobbyból a kalapboltba csak az ajtónyíláson (x ±1,2) át lehet belátni: ami a falak mögé esik, azt nem rajzoljuk
function shopHid(p, r) {
  if (_cuH.z > 7.9 || _cuH.z < -9 || Math.abs(_cuH.x) > 8.6 || p.z < 8.3 || p.z > 22 || Math.abs(p.x) > 8.1) return false;
  const k = (8.1 - _cuH.z) / (p.z - _cuH.z); return Math.abs(_cuH.x + (p.x - _cuH.x) * k) > 1.45 + r * k;
}
function cullPre() {
  getHead(_cuH); const deep = dl && inDL(_cuH) && !(doors[2].t > 0.001) && !mapAt(_cuH);
  // (v76) a SAND BOX nagy termeiből a lobby (x < 8,2) nem látszik (fal van köztük): ami ott van, azt nem rajzoljuk (VR-ban sokat számít)
  const sbIn = !!dl && _cuH.x > SB.x0 + 0.3 && _cuH.x < SB.x1 && _cuH.z > 8.75 && _cuH.z < SB.z1;
  for (const c of scene.children) {
    if (sbIn && c.visible && !c.isLight && c !== rig) {
      const u = c.userData; if (u.cuK === undefined) u.cuK = cullKind(c);
      if (u.cuK === 1 && u.cuX === undefined) { const b = new THREE.Box3().setFromObject(c); u.cuX = b.isEmpty() ? 1e9 : b.max.x; }
      if ((u.cuK === 1 && u.cuX < SB.x0 - 0.05) || (u.cuK === 2 && (c.position.x || c.position.z) && c.position.x < SB.x0 - 0.6)) { c.visible = false; cuHid.push(c); }
    }
    if (deep && c.visible && !c.isLight) {
      const u = c.userData; if (u.cuK === undefined) u.cuK = cullKind(c);
      if (u.cuK === 1 || (u.cuK === 2 && (c.position.x || c.position.z) && !DL_FAR.containsPoint(c.position))) { c.visible = false; cuHid.push(c); }
    }
    if (c.visible && !c.isLight && cullTiny(c)) { c.visible = false; cuHid.push(c); }
    if (!c.visible && c.matrixWorldAutoUpdate) { c.matrixWorldAutoUpdate = false; cuOff.push(c); }
  }
  for (const c of shop.statues) if (c.visible) { if (!c._cuC) { const s = new THREE.Box3().setFromObject(c).getBoundingSphere(new THREE.Sphere()); c._cuC = s.center; c._cuO = s.radius; } if (shopHid(c._cuC, c._cuO)) { c.visible = false; cuHid.push(c); } }
  if (dl && dl.group.visible) for (const c of dl.chunks) if (!c.g.visible && c.g.matrixWorldAutoUpdate) { c.g.matrixWorldAutoUpdate = false; cuOff.push(c.g); }
}
function cullPost() { for (const c of cuHid) c.visible = true; for (const c of cuOff) c.matrixWorldAutoUpdate = true; cuHid.length = cuOff.length = 0; }
const _pcFog = new THREE.Color(), LOBBY_FOG = { c: new THREE.Color(0x0e110e), n: 8, f: 23 }, MAP_FOG = { c: new THREE.Color(0x030403), n: 3, f: 17 };   // (v59) sötétebb, sűrűbb köd
gm.fog = MAP_FOG;
// --- 2. pálya: ISKOLA (a LABOR pályától délre, messze a lobbytól) ---
const SCHOOL_ORIGIN = new THREE.Vector3(100, 0, 90);
const gm2 = buildSchoolMap({ origin: SCHOOL_ORIGIN });
patchFlashTree(gm2.group);   // (v59) a lövés / robbanás villanása az iskolában is bevilágít
scene.add(gm2.group); gm2.group.visible = false;
// --- (v67) TITKOS LABOR ---
const DL_O = new THREE.Vector3(-104.1, 0, 22);
var dl = null;
const DLC = 4, DLW = 30; let dlGrid = null, dlStamp = 0;       // ütköző rács (4 m-es cellák): a botok sok keresése így olcsó
const dlCell = (x, z) => Math.floor((x + 108) / DLC) + DLW * 2 * Math.floor((z - 18) / DLC);
function dlGridAdd(b) {
  const x0 = Math.max(-108, b.min.x), x1 = Math.min(16, b.max.x), z0 = Math.max(18, b.min.z), z1 = Math.min(154, b.max.z);      // (v75) a labor most z 150-ig tart
  for (let x = Math.floor((x0 + 108) / DLC); x <= Math.floor((x1 + 108) / DLC); x++) for (let z = Math.floor((z0 - 18) / DLC); z <= Math.floor((z1 - 18) / DLC); z++) { const k = x + DLW * 2 * z; let c = dlGrid.get(k); if (!c) dlGrid.set(k, c = []); c.push(b); }
}
function dlNear(p, r, out) {
  dlStamp++;
  for (let x = p.x - r; ; x = Math.min(x + DLC, p.x + r)) {
    for (let z = p.z - r; ; z = Math.min(z + DLC, p.z + r)) {
      const c = dlGrid.get(dlCell(x, z)); if (c) for (const b of c) if (b._st !== dlStamp) { b._st = dlStamp; if (b.distanceToPoint(p) < r) out.push(b); }
      if (z >= p.z + r) break;
    }
    if (x >= p.x + r) break;
  }
  for (const i of [2, 3]) { const d = doors[i]; if (d && d.t <= 0.3 && d.box.distanceToPoint(p) < r) out.push(d.box); }
  return out;
}
function buildSecretLab() {
  dl = buildLabMap({ origin: DL_O, big: true }); scene.add(dl.group); dl.group.visible = false;
  // az ajtó két oldalán mindkét terület falai számítanak
  const rS = box3(7.6, -1, 33, 13, 7, 39.2), rD = box3(3, -1, 33, 8.25, 9, 39);
  const a = lobbyColliders.filter(b => b !== doors[2].box && b.intersectsBox(rS)), b = dl.colliders.filter(q => q.intersectsBox(rD));
  for (const q of b) { const c = q.clone(); c.min.x = Math.max(c.min.x, -2); c.min.z = Math.max(c.min.z, 22); c.max.z = Math.min(c.max.z, 60); lobbyColliders.push(c); }
  dl.colliders.push(...a);
  dl.openings.forEach((o, i) => { if (o.col) o.col.isGlass = i; });
  dlGrid = new Map(); for (const q of dl.colliders) dlGridAdd(q);
  dl.colliders.push(doors[2].box);
}
// melyik darabja látszik, fények
function updateSecretLab(h, dt) {
  if (!dl) return;
  const inn = inDL(h), see = inn || (doors[2].t > 0.001 && h.x > 8 && h.x < 30.4 && h.z > 8.4 && h.z < 43.4);
  dl.group.visible = see;
  if (see) { const R = scene.fog.far + 0.5; for (const c of dl.chunks) c.g.visible = c.box.distanceToPoint(h) < R; dl.update(dt); }
  const t = inn ? (inSafe8(h) ? 1.9 : 0.3) : HEMI_BASE; if (hemiNow !== t) { hemiNow += (t - hemiNow) * Math.min(1, dt * 3); if (Math.abs(t - hemiNow) < 0.004) hemiNow = t; sun.intensity = Math.min(0.85, 0.1 + 0.75 * (hemiNow - 0.3) / (HEMI_BASE - 0.3)); }
}
// ============================================================
//  (v74) DESZKÁZÁS + BETÖRHETŐ ÜVEG (titkos labor)
//  - kalapáccsal a kezedben + fa darabbal: kék hologram mutatja, hova kerül a deszka (ajtó, ablak) vagy a rámpa (fal); oda ütsz = rákerül
//  - balta: kiszedi (a fa visszajön); más fegyver 6 ütéssel összetöri; a robbanás mindet elviszi
//  - a deszkázott nyíláson a lények nem jutnak át (az útkeresés is tudja)
// ============================================================
const BD = { list: new Map(), broke: new Set(), seq: 0, cand: null, holo: null, MAX: 160, HP: 6, sayT: 0 };
const BD_D = 0.036, RAMP_L = 2.1, BD_N = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const bdOps = () => (dl && dl.openings) || [];
const bdZone = p => inDL(p) && !inSafe8(p, 1.5) && !(p.x > 4.8 && Math.abs(p.z - 36) < 3);
const _qbdG = new Map(), _qbm = new THREE.Matrix4(), _qb1 = new THREE.Vector3(), _qb2 = new THREE.Vector3(), _qb3 = new THREE.Vector3(), _qbo = new THREE.Vector3(), _qbd = new THREE.Vector3(), _qbe = new THREE.Vector3();
let _qbdM = null, _qbdHM = null, _qbdHE = null;
const bdMat = () => _qbdM || (_qbdM = patchFlash(new THREE.MeshLambertMaterial({ map: sgMats().wood.map, vertexColors: true })));
function bdPart(g, x, y, z, c, u = 0) {
  g.translate(x, y, z); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2]; } g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.2 + u, uv.getY(i) * 0.4 + u * 1.7); return g;
}
const bdWood = u => { const k = 0.82 + (u * 7.3 % 1) * 0.3; return [1.25 * k, 0.98 * k, 0.66 * k]; }, NAILC = [0.32, 0.34, 0.38];
// deszka: hossza x, szélessége y, a külső lapja +z; két végén szögek
function bdPlankGeo(len) {
  const key = 'p' + len.toFixed(2); let g = _qbdG.get(key); if (g) return g;
  const b = new THREE.BoxGeometry(len, 0.19, BD_D, 6, 2, 1), p = b.attributes.position; for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) > len / 2 - 0.01) p.setX(i, p.getX(i) + Math.sin(p.getY(i) * 40 + p.getX(i)) * 0.018);
  const L = [bdPart(b, 0, 0, 0, bdWood(len))]; for (const s of [-1, 1]) for (const y of [-0.05, 0.05]) L.push(bdPart(new THREE.CylinderGeometry(0.008, 0.008, 0.006, 8).rotateX(Math.PI / 2), s * (len / 2 - 0.07 - (y > 0 ? 0.03 : 0)), y, BD_D / 2 + 0.002, NAILC));
  g = mergeGeometries(L, false); _qbdG.set(key, g); return g;
}
// rámpa: három szál deszka, alul kereszttartók, felül kapaszkodó lécek (x = felfelé, y = a járó oldala)
function bdRampGeo() {
  let g = _qbdG.get('r'); if (g) return g; const L = [];
  for (let j = -1; j <= 1; j++) { L.push(bdPart(new THREE.BoxGeometry(RAMP_L - (j ? 0.04 : 0), BD_D, 0.2, 6, 1, 2), j * 0.012, 0, j * 0.212, bdWood(j * 0.37 + 1.5), j * 0.31)); for (const x of [-0.72, 0.72]) for (const z of [-0.05, 0.05]) L.push(bdPart(new THREE.CylinderGeometry(0.008, 0.008, 0.006, 8), x, BD_D / 2 + 0.002, j * 0.212 + z, NAILC)); }
  for (const x of [-0.72, 0.72]) L.push(bdPart(new THREE.BoxGeometry(0.1, 0.034, 0.62), x, -0.035, 0, bdWood(2.2), 0.5)); for (const x of [-0.45, -0.05, 0.35, 0.8]) L.push(bdPart(new THREE.BoxGeometry(0.035, 0.018, 0.56), x, 0.026, 0, bdWood(0.6), 0.2));
  g = mergeGeometries(L, false); _qbdG.set('r', g); return g;
}
const bdSlots = o => Math.max(1, Math.floor((o.h - 0.1) / 0.24)), bdY = (o, s) => dl.group.position.y + o.y + 0.16 + s * 0.24;
// egy deszka / rámpa helye: háló mátrix + ütközők
function bdShape(q) {
  if (q.r) {
    const [nx, nz] = BD_N[q.n], run = Math.sqrt(RAMP_L * RAMP_L - q.h * q.h), X = _qb1.set(-nx * run, q.h, -nz * run).divideScalar(RAMP_L), Y = _qb2.set(nx * q.h, run, nz * q.h).divideScalar(RAMP_L), Z = _qb3.crossVectors(X, Y);
    const m = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(q.r[0] + nx * run / 2 + Y.x * 0.03, q.r[1] + q.h / 2 + Y.y * 0.03 - 0.02, q.r[2] + nz * run / 2 + Y.z * 0.03), c = [], n = Math.ceil(q.h / 0.13);
    for (let i = 0; i < n; i++) { const a = run * (1 - i / n), b = run * (1 - (i + 1) / n), y = q.r[1] + q.h * (i + 0.7) / n, B = new THREE.Box3(), w = 0.32; B.min.set(q.r[0] + Math.min(nx * a, nx * b) - (nx ? 0 : w), i < 2 ? q.r[1] : y - 0.13, q.r[2] + Math.min(nz * a, nz * b) - (nz ? 0 : w)); B.max.set(q.r[0] + Math.max(nx * a, nx * b) + (nx ? 0 : w), y, q.r[2] + Math.max(nz * a, nz * b) + (nz ? 0 : w)); B.step = true; c.push(B); }
    return { g: bdRampGeo(), m, c };
  }
  const o = bdOps()[q.o], len = o.w + 0.3, y = bdY(o, q.s), off = q.d * (o.ht + BD_D / 2 + 0.002), zx = o.ax === 'x', tilt = (((q.s * 37 + q.o * 17) % 7) - 3) * 0.014 / Math.max(1, o.w * 0.7);
  const m = new THREE.Matrix4().makeRotationY(zx ? (q.d > 0 ? 0 : Math.PI) : q.d * Math.PI / 2).multiply(_qbm.makeRotationZ(tilt)); m.setPosition(o.p.x + (zx ? 0 : off), y, o.p.z + (zx ? off : 0));
  const B = new THREE.Box3(), a = q.d * (o.ht - 0.06), b = q.d * (o.ht + BD_D), lo = Math.min(a, b), hi = Math.max(a, b), hw = o.w / 2 + 0.13;
  B.min.set(o.p.x + (zx ? -hw : lo), y - 0.1, o.p.z + (zx ? lo : -hw)); B.max.set(o.p.x + (zx ? hw : hi), y + 0.1, o.p.z + (zx ? hi : hw)); return { g: bdPlankGeo(len), m, c: [B] };
}
function bdColAdd(b) { dl.colliders.push(b); dlGridAdd(b); }
function bdColDel(b) { let i = dl.colliders.indexOf(b); if (i >= 0) dl.colliders.splice(i, 1); for (const c of dlGrid.values()) { i = c.indexOf(b); if (i >= 0) c.splice(i, 1); } }
// útkeresés: a deszkák alatti / közeli cellák foglaltak
function bdNav() {
  const N = NAV; if (!N.a) return; if (!N.b || N.b.length !== N.a.length) N.b = N.a.slice(); N.a.set(N.b); const R = 0.31;
  for (const b of [...[...BD.list.values()].flatMap(B => B.c), ...[...IR.list.values()].map(o => o.c)]) { if (!(b.max.y > 0.3 && b.min.y < 1.7)) continue; for (let k = Math.max(0, Math.ceil((b.min.z - R - N.z0) / N.s - 0.5)); k <= Math.min(N.h - 1, Math.floor((b.max.z + R - N.z0) / N.s - 0.5)); k++) for (let j = Math.max(0, Math.ceil((b.min.x - R - N.x0) / N.s - 0.5)); j <= Math.min(N.w - 1, Math.floor((b.max.x + R - N.x0) / N.s - 0.5)); j++) N.a[k * N.w + j] = 1; }
  for (const n of bots) if (n.b) { n.b.path = null; n.b.repT = Math.random() * 0.3; }
}
const bdOK = q => !!q && typeof q.id === 'string' && (q.r ? acVec(q.r) && BD_N[q.n] && q.h >= 0.35 && q.h <= 1.75 : !!bdOps()[q.o] && Number.isInteger(q.s) && q.s >= 0 && q.s < bdSlots(bdOps()[q.o]) && (q.d === 1 || q.d === -1) && q.id === 'o' + q.o + '_' + q.s + '_' + q.d);
function bdAdd(q, quiet) {
  if (!dl || !bdOK(q) || BD.list.has(q.id) || BD.list.size >= BD.MAX) return; const S = bdShape(q), mesh = new THREE.Mesh(S.g, bdMat()); mesh.matrixAutoUpdate = false; mesh.matrix.copy(S.m); mesh.matrixWorldNeedsUpdate = true; mesh.name = 'bd'; scene.add(mesh);
  const B = { q: q.r ? { id: q.id, r: q.r, n: q.n, h: q.h } : { id: q.id, o: q.o, s: q.s, d: q.d }, mesh, c: S.c, hp: q.hp > 0 ? q.hp : BD.HP, p: new THREE.Vector3().setFromMatrixPosition(S.m) }; for (const c of S.c) { c.bd = q.id; bdColAdd(c); } BD.list.set(q.id, B); bdNav();
  if (!quiet) { playSound('nail', B.p, 1.1); bdDust(B.p, 5, 0xb08a58); botNoise(B.p, 12); }
}
function bdDust(p, n, col) { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(chunkGeo, bdDbM[col] || (bdDbM[col] = new THREE.MeshLambertMaterial({ color: col }))); m.scale.set(0.006 + Math.random() * 0.012, 0.005, 0.02 + Math.random() * 0.06); m.position.copy(p).add(_qbe.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.3)); m.rotation.set(Math.random() * 6, Math.random() * 6, 0); scene.add(m); sparkFx.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2.4, (Math.random() - 0.5) * 3), t: 0, life: 1.6 + Math.random() * 1.5, fy: 0, kind: 'd', av: new THREE.Vector3(Math.random() * 12, Math.random() * 12, 0) }); } }
const bdDbM = {};
function bdDel(id, quiet) {
  const B = BD.list.get(id); if (!B) return false; BD.list.delete(id); scene.remove(B.mesh); for (const c of B.c) bdColDel(c); if (!BD.mute) bdNav();
  if (!quiet) { playSound('chop', B.p, 1.2); bdDust(B.p, 12, 0xb08a58); botNoise(B.p, 12); } return true;
}
function bdHit(id, dmg = 1) { const B = BD.list.get(id); if (!B) return; B.hp -= dmg; if (B.hp <= 0) { bdDel(id); return; } playSound('nail', B.p, 0.7); bdDust(B.p, 3, 0xb08a58); }
// üveg: szilánkok a földre, a keretben csorba darabok maradnak
let _qshG = null, _qshM = null;
function glassBreak(i, quiet) {
  const o = bdOps()[i]; if (!o || !o.mesh || BD.broke.has(i)) return; BD.broke.add(i); o.mesh.visible = false; bdColDel(o.col); o.col.gone = true;
  if (!_qshM) _qshM = patchFlash(new THREE.MeshBasicMaterial({ color: 0x8fb4b8, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }));
  const V = [], zx = o.ax === 'x', P = (u, v) => V.push(o.p.x + (zx ? u : 0), o.p.y + v, o.p.z + (zx ? 0 : u)), W = o.w / 2, H = o.h / 2; let sd = i * 7.31 + 1; const rn = () => (sd = (sd * 16807 + 11) % 2147483647) % 1000 / 1000;
  const edge = (len, f) => { for (let a = -len; a < len - 0.02;) { const w = 0.07 + rn() * 0.2, b = Math.min(len, a + w), h = rn() < 0.22 ? 0.015 : 0.05 + rn() * rn() * 0.34; f(a, b, (a + b) / 2 + (rn() - 0.5) * w, h); a = b; } };
  edge(W, (a, b, m, h) => { P(a, -H); P(b, -H); P(m, -H + h); }); edge(W, (a, b, m, h) => { P(a, H); P(b, H); P(m, H - h); }); edge(H, (a, b, m, h) => { P(-W, a); P(-W, b); P(-W + h, m); }); edge(H, (a, b, m, h) => { P(W, a); P(W, b); P(W - h, m); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); o.rest = new THREE.Mesh(g, _qshM); scene.add(o.rest);
  if (quiet) return; playSound('pane', o.p, 1.5); botNoise(o.p, 20);
  if (!_qshG) { _qshG = new THREE.BufferGeometry(); _qshG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.05, 0, -0.035, -0.03, 0, 0.045, -0.022, 0], 3)); _qshG.computeVertexNormals(); }
  for (let k = 0; k < 46; k++) { const m = new THREE.Mesh(_qshG, _qshM); m.position.set(o.p.x + (zx ? (Math.random() - 0.5) * o.w : 0), o.p.y + (Math.random() - 0.5) * o.h, o.p.z + (zx ? 0 : (Math.random() - 0.5) * o.w)); m.scale.setScalar(0.4 + Math.random() * 1.5); m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); scene.add(m); sparkFx.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * (zx ? 1.4 : 3.6), Math.random() * 1.4, (Math.random() - 0.5) * (zx ? 3.6 : 1.4)), t: 0, life: 5 + Math.random() * 5, fy: dl.group.position.y, kind: 'd', av: new THREE.Vector3(Math.random() * 9, Math.random() * 9, 0) }); }
}
function glassReset() { for (const i of BD.broke) { const o = bdOps()[i]; o.mesh.visible = true; o.col.gone = false; bdColAdd(o.col); if (o.rest) { scene.remove(o.rest); o.rest.geometry.dispose(); o.rest = null; } } BD.broke.clear(); }
function bdBoom(p) { if (!dl || !inDL(p)) return; BD.mute = true; let n = 0; for (const [id, B] of [...BD.list]) if (B.c.some(c => c.distanceToPoint(p) < 2.4)) { if (bdDel(id, true)) { bdDust(B.p, 8, 0xb08a58); n++; } } BD.mute = false; if (n) bdNav(); bdOps().forEach((o, i) => { if (o.mesh && o.p.distanceTo(p) < 6) glassBreak(i); }); }
// első, amit egy szakasz eltalál: { t, id } deszka / { t, g } üveg (fal nincs előtte)
function bdRay(a, b, r = 0.03) {
  if (!dl || !inDL(a)) return null; let best = null, tw = 1.01; _qb1.copy(a).lerp(b, 0.5); const C = nearColliders(dl.colliders, _qb1, a.distanceTo(b) / 2 + 0.3);
  for (const c of C) { const own = c.bd || c.isGlass !== undefined, h = segBox(a, b, c, own ? r : 0); if (!h) continue; const t = h.inside ? 0 : h.t; if (own) { if (!best || t < best.t) best = { t, id: c.bd, g: c.isGlass }; } else if (!h.inside && t < tw) tw = t; }
  return best && best.t <= tw + 0.02 ? best : null;
}
function bdStrike(k, q, p) {          // k: 'hammer' / 'axe' / más; q: bdRay találat
  if (q.g !== undefined) { emit({ e: 'glBrk', i: q.g }); return true; }
  if (k === 'axe') { emit({ e: 'bdDel', id: q.id }); if (!BD.list.has(q.id) && ECO) ECO.giveWood(p); return true; }
  emit({ e: 'bdHit', id: q.id }); return true;
}
function bdPlace() {
  const q = BD.cand; if (!q || !ECO || BD.list.has(q.id)) return false; if (BD.list.size >= BD.MAX) { showPts('TÚL SOK DESZKA VAN KINT'); return false; } if (!ECO.takeWood()) return false;
  if (q.r) q.id = myIdOr() + ':r' + (++BD.seq) + (Math.random() * 1e4 | 0); BD.cand = null; emit({ e: 'bdAdd', ...q }); return true;
}
// hova kerülne a deszka: o = szem, d = irány, L = meddig
function bdFind(o, d, L) {
  _qbe.copy(o).addScaledVector(d, L); const C = nearColliders(dl.colliders, _qb1.copy(o).addScaledVector(d, L / 2), L / 2 + 0.4); let tw = 2, wb = null, wh = null;
  for (const c of C) { if (c.bd || c.isGlass !== undefined) continue; const h = segBox(o, _qbe, c, 0); if (h && !h.inside && h.t < tw) { tw = h.t; wb = c; wh = h; } }
  let best = null, bt = 2; bdOps().forEach((op, i) => {
    if (Math.abs(op.p.x - o.x) > L + 2 || Math.abs(op.p.z - o.z) > L + 2) return; const zx = op.ax === 'x', N = zx ? 'z' : 'x', A = zx ? 'x' : 'z', side = o[N] > op.p[N] ? 1 : -1, pl = op.p[N] + side * op.ht, dn = _qbe[N] - o[N]; if (Math.abs(dn) < 1e-4) return;
    const t = (pl - o[N]) / dn; if (t < 0 || t > 1 || t > tw + 0.06 || t > bt) return; const a = o[A] + (_qbe[A] - o[A]) * t - op.p[A], y = o.y + (_qbe.y - o.y) * t, y0 = dl.group.position.y + op.y; if (Math.abs(a) > op.w / 2 + 0.2 || y < y0 - 0.12 || y > y0 + op.h + 0.15 || !bdZone(op.p)) return;
    const n = bdSlots(op), s0 = Math.max(0, Math.min(n - 1, Math.round((y - y0 - 0.16) / 0.24))); for (const j of [0, 1, -1, 2, -2]) { const s = s0 + j, id = 'o' + i + '_' + s + '_' + side; if (s < 0 || s >= n || BD.list.has(id)) continue; best = { id, o: i, s, d: side }; bt = t; break; }
  });
  if (best) return best; if (!wb || wb.step || wh.axis === 1) return null;
  // rámpa a falhoz / egy láda oldalához
  const ax = wh.axis === 0, x = o.x + (_qbe.x - o.x) * tw, y = o.y + (_qbe.y - o.y) * tw, z = o.z + (_qbe.z - o.z) * tw, n = ax ? (wh.sign > 0 ? 0 : 1) : (wh.sign > 0 ? 2 : 3), [nx, nz] = BD_N[n]; if ((ax ? wb.max.z - wb.min.z : wb.max.x - wb.min.x) < 0.5) return null;
  const fl = floorBelow(_qb2.set(x + nx * 1.2, o.y, z + nz * 1.2)); let h = Math.max(0.45, Math.min(1.7, y - fl)); if (wb.max.y - fl < 1.75) { h = wb.max.y - fl; if (h < 0.35) return null; } const run = Math.sqrt(RAMP_L * RAMP_L - h * h);
  if (!bdZone(_qb2.set(x + nx * run / 2, fl + 0.5, z + nz * run / 2)) || Math.abs(floorBelow(_qb2.set(x + nx * (run - 0.1), fl + 0.4, z + nz * (run - 0.1))) - fl) > 0.1) return null;
  const B = _qbdBox; B.min.set(x + (nx > 0 ? 0.06 : nx < 0 ? -run : -0.28), fl + 0.12, z + (nz > 0 ? 0.06 : nz < 0 ? -run : -0.28)); B.max.set(x + (nx > 0 ? run : nx < 0 ? -0.06 : 0.28), fl + h, z + (nz > 0 ? run : nz < 0 ? -0.06 : 0.28));
  for (const c of nearColliders(dl.colliders, _qb2.set(x + nx * run / 2, fl + h / 2, z + nz * run / 2), 1.6)) if (c.intersectsBox(B)) return null;
  return { id: 'r', r: [r3(x), r3(fl), r3(z)], n, h: r3(h) };
}
const _qbdBox = new THREE.Box3();
function bdUpdate(dt) {
  if (!dl) return; let q = null; const h = hands.find(x => x.item && x.item.k === 'hammer' && x.item.real); getHead(_qbo);
  if (h && !me.dead && !desk.mon && ECO && bdZone(_qbo) && ECO.hasWood()) {
    if (desk.on) { camera.getWorldDirection(_qbd); q = bdFind(_qbo, _qbd, 2.7); }
    else { _qbd.set(0, 0, -ITEM_LEN.hammer).applyMatrix4(h.item.m.matrixWorld).sub(_qbo); const l = _qbd.length(); if (l > 0.15) q = bdFind(_qbo, _qbd.divideScalar(l), Math.min(2.4, l + 0.9)); }
  }
  BD.cand = q; const key = q ? (q.r ? q.r.join() + q.n + q.h : q.id) : '';
  if (key !== BD.key) {
    BD.key = key; if (!BD.holo && q) { _qbdHM = new THREE.MeshBasicMaterial({ color: 0x2f8cff, transparent: true, opacity: 0.4, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }); _qbdHE = new THREE.LineBasicMaterial({ color: 0x8fd0ff, fog: false, toneMapped: false, transparent: true }); BD.holo = new THREE.Mesh(bdRampGeo(), _qbdHM); BD.holo.matrixAutoUpdate = false; BD.holo.userData.noCull = true; BD.holo.renderOrder = 5; BD.edge = new THREE.LineSegments(new THREE.BufferGeometry(), _qbdHE); BD.holo.add(BD.edge); scene.add(BD.holo); }
    if (q) { const S = bdShape(q); if (BD.holo.geometry !== S.g) { BD.holo.geometry = S.g; } if (BD.eg !== S.g) { BD.eg = S.g; BD.edge.geometry.dispose(); BD.edge.geometry = new THREE.EdgesGeometry(S.g, 40); } BD.holo.matrix.copy(S.m); BD.holo.matrixWorldNeedsUpdate = true; BD.holoP = new THREE.Vector3().setFromMatrixPosition(S.m); BD.holoC = S.c; if (BD.sayT < 3) { BD.sayT++; showPts(desk.on ? 'KÉK DESZKA: BAL KLIKK = ODASZÖGEZED' : 'KÉK DESZKA: ÜSS ODA A KALAPÁCCSAL'); } }
  }
  if (BD.holo) { BD.holo.visible = !!q; if (q) { const k = 0.5 + 0.5 * Math.sin(gameT * 5); _qbdHM.opacity = 0.28 + 0.2 * k; _qbdHE.opacity = 0.6 + 0.4 * k; } }
  // VR: puszta ököllel is betörheted az üveget / szétütheted a deszkát
  if (!desk.on && !me.dead && inDL(_qbo)) for (const x of hands) { if (!x.active || x.item || x.grab || armGone(x) || x.bdT > gameT || x.wvel.length() < 2.6) continue; const s = x.wvel.length(), e = bdRay(_qbd.copy(x.vis).addScaledVector(x.wvel, -0.12 / s), _qbe.copy(x.vis).addScaledVector(x.wvel, 0.12 / s), 0.06); if (e) { x.bdT = gameT + 0.4; haptic(x, 1, 90); bdStrike('fist', e, x.vis); } }
}
// VR: a kézben lévő kalapács / balta / bot / kard (a = nyél, b = a vége)
function bdVR(h, it, a, b, v) {
  if (!dl || !inDL(b)) return false; it.tipPk = Math.max(v, (it.tipPk || 0) * 0.8); if (it.cool > 0) return false;
  if (it.k === 'hammer' && BD.cand && it.tipPk > 1.1 && BD.holoC.some(c => c.distanceToPoint(b) < 0.13)) { if (bdPlace()) { it.cool = 0.45; it.tipPk = 0; haptic(h, 1, 120); return true; } return false; }
  if (it.tipPk < 2) return false;
  if (it.k === 'pickaxe') { const o = irRay(a, _qbe.subVectors(b, a).multiplyScalar(1.12).add(a), 0.06); if (o) { it.cool = 0.4; it.tipPk = 0; haptic(h, 1, 110); emit({ e: 'irHit', id: o.id }); return true; } }      // (v75)
  const e = bdRay(a, _qbe.subVectors(b, a).multiplyScalar(1.12).add(a), 0.06); if (!e) return false; it.cool = 0.4; it.tipPk = 0; haptic(h, 1, 110); return bdStrike(it.k, e, b);
}
function bdDesk(k, L = 2.4) { if (!dl) return false; getHead(_qbo); if (!inDL(_qbo)) return false; camera.getWorldDirection(_qbd);
  if (k === 'pickaxe') { const o = irRay(_qbo, _qbe.copy(_qbo).addScaledVector(_qbd, L), 0.03); if (o) { emit({ e: 'irHit', id: o.id }); return true; } }      /* (v75) */ const e = bdRay(_qbo, _qbe.copy(_qbo).addScaledVector(_qbd, L), 0.02); if (!e) return false; return bdStrike(k, e, _qbo.clone().addScaledVector(_qbd, 0.5)); }
// lövés: az első útjába eső üveg betörik, a deszka sérül
function bdShot(o, d) { if (!dl || !inDL(o)) return; let t = 1, f = null; _qbe.copy(o).addScaledVector(d, 38); for (const c of dl.colliders) { const h = segBox(o, _qbe, c, 0.004); if (h && !h.inside && h.t < t) { t = h.t; f = c; } } if (!f) return; if (f.isGlass !== undefined) emit({ e: 'glBrk', i: f.isGlass }); else if (f.bd) emit({ e: 'bdHit', id: f.bd }); }
function bdSync(id) {
  const L = [...BD.list.values()].map(B => B.q.r ? [B.q.id, ...B.q.r, B.q.n, B.q.h, B.hp] : [B.q.id, B.q.o, B.q.s, B.q.d, B.hp]); acSend(id, { e: 'bds', c: 1, g: [...BD.broke].slice(0, 60), b: L.slice(0, 50) }); for (let i = 50; i < L.length; i += 50) acSend(id, { e: 'bds', b: L.slice(i, i + 50) });
}
function bdOnSync(ev) {
  if (!dl) return; BD.mute = true; if (ev.c) { for (const id of [...BD.list.keys()]) bdDel(id, true); glassReset(); for (const i of Array.isArray(ev.g) ? ev.g : []) glassBreak(i | 0, true); } BD.mute = false;
  for (const a of Array.isArray(ev.b) ? ev.b : []) if (Array.isArray(a)) bdAdd(a.length === 7 ? { id: a[0], r: a.slice(1, 4), n: a[4], h: a[5], hp: a[6] } : { id: a[0], o: a[1], s: a[2], d: a[3], hp: a[4] }, true); bdNav();
}
// a host ellenőrzése
function bdCheck(ev, id, s, A) {
  if (!dl || !inDL(A.h)) return acDrop('messze', id); const at = (p, r) => p.distanceTo(A.h) < r || p.distanceTo(A.l) < r || p.distanceTo(A.r) < r, nb = B => B.c.some(c => c.distanceToPoint(A.h) < 3.4);
  if (ev.e === 'glBrk') { const o = bdOps()[ev.i]; if (!o || !o.mesh || BD.broke.has(ev.i)) return acDrop('rossz-adat', id); return (o.col.distanceToPoint(A.h) < 3.2 || ((acHas(s, 'revolver') || acHas(s, 'rifle') || acHas(s, 'shotgun') || A.m === 2) && o.col.distanceToPoint(A.h) < 40)) || acDrop('messze', id); }
  if (ev.e === 'bdAdd') { if (!bdOK(ev) || BD.list.has(ev.id) || (ev.r && !ev.id.startsWith(id + ':r'))) return acDrop('rossz-adat', id); if (!acHas(s, 'hammer', 2)) return acDrop('nincs-fegyver', id); const p = ev.r ? _v5ac.set(...ev.r) : bdOps()[ev.o].p; if (!bdZone(p)) return acDrop('safe-zone', id); return at(p, 4.6) || acDrop('messze', id); }
  const B = BD.list.get(ev.id); if (!B) return acDrop('nincs-targy', id); if (ev.e === 'bdDel') return (acHas(s, 'axe', 2) && nb(B)) || acDrop('nincs-fegyver', id);
  return (nb(B) || acHas(s, 'revolver') || acHas(s, 'rifle') || acHas(s, 'shotgun')) || acDrop('messze', id);
}
// ============================================================
//  (v75) VAS RONCSOK (titkos labor): csákánnyal szétütöd -> vas darabok. Ha csákány van a kezedben, kék körvonal mutatja őket.
//  A host rakja le őket véletlen helyre; kiütés után egy idő múlva újra megjelennek (a régi vagy egy új helyen).
//  Véletlen bedeszkázott ajtók / ablakok: ha leszedik őket, egy idő múlva egy MÁSIK helyen lesz új (a régire nem jön vissza).
// ============================================================
const IR = { list: new Map(), N: 18, ZN: 10, seq: 0, init: false, pend: [], zb: new Map(), zpend: [], hp: [3, 5, 4], yld: [[2, 3], [5, 6], [3, 4]], chkT: 0, mute: false };
const IR_SZ = [[0.95, 0.42, 0.95], [0.95, 1.85, 0.55], [1.45, 0.92, 0.75]];      // roncs kupac, vas szekrény, vas asztal
let _irM = null, _irOM = null, _irSM = null; const _irG = [], _irE = [];
const irMat = () => _irM || (_irM = patchFlash(new THREE.MeshLambertMaterial({ vertexColors: true })));
const irOutM = () => _irOM || (_irOM = new THREE.LineBasicMaterial({ color: 0x4aa8ff, transparent: true, fog: false, toneMapped: false }));
const irShellM = () => _irSM || (_irSM = new THREE.MeshBasicMaterial({ color: 0x2f8cff, transparent: true, opacity: 0.16, depthWrite: false, fog: false, toneMapped: false }));
function irGeo(k) {
  if (_irG[k]) return _irG[k]; const L = [], rust = [0.46, 0.29, 0.18], st = [0.44, 0.45, 0.47], dk = [0.26, 0.26, 0.28];
  const P = (g, x, y, z, c, rx = 0, ry = 0, rz = 0) => { g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); if (g.index) g = g.toNonIndexed(); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const j = 0.8 + 0.4 * ((i * 7919) % 13) / 13; a[i * 3] = c[0] * j; a[i * 3 + 1] = c[1] * j; a[i * 3 + 2] = c[2] * j; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); L.push(g); };
  if (k === 0) {        // összegyűrt lemezek, betonvas, cső darab
    P(new THREE.BoxGeometry(0.8, 0.02, 0.5), 0, 0.08, 0, rust, 0.15, 0.3, 0.1); P(new THREE.BoxGeometry(0.6, 0.02, 0.45), 0.1, 0.2, 0.05, st, -0.5, 1.1, 0.25); P(new THREE.BoxGeometry(0.55, 0.02, 0.35), -0.15, 0.17, -0.1, rust, 0.6, -0.4, -0.3);
    for (let i = 0; i < 4; i++) P(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 6), (i - 1.5) * 0.12, 0.12 + i * 0.05, (i % 2 - 0.5) * 0.2, dk, 0.3 * i, 0.7 * i, Math.PI / 2 - 0.2 * i);
    P(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 10, 1, true), -0.2, 0.3, 0.15, st, 0.9, 0.4, 0.4); P(new THREE.BoxGeometry(0.25, 0.25, 0.04), 0.3, 0.25, -0.25, rust, 0.3, 0.8, 0.6);
  } else if (k === 1) { // horpadt vas szekrény, az egyik ajtaja kicsit nyitva
    P(new THREE.BoxGeometry(0.9, 1.8, 0.04), 0, 0.9, -0.255, st); P(new THREE.BoxGeometry(0.04, 1.8, 0.5), -0.43, 0.9, 0, st); P(new THREE.BoxGeometry(0.04, 1.8, 0.5), 0.43, 0.9, 0, st); P(new THREE.BoxGeometry(0.9, 0.04, 0.5), 0, 1.78, 0, st); P(new THREE.BoxGeometry(0.9, 0.06, 0.5), 0, 0.03, 0, dk);
    for (const y of [0.45, 0.9, 1.35]) P(new THREE.BoxGeometry(0.82, 0.02, 0.46), 0, y, 0, dk);
    P(new THREE.BoxGeometry(0.43, 1.72, 0.025), -0.215, 0.92, 0.25, rust); P(new THREE.BoxGeometry(0.43, 1.72, 0.025), 0.33, 0.92, 0.33, st, 0, -0.6, 0);
    for (const s of [-1, 1]) P(new THREE.BoxGeometry(0.02, 0.12, 0.03), s * 0.04, 1.0, 0.27, dk);
  } else {              // rozsdás vas munkaasztal alsó polccal
    P(new THREE.BoxGeometry(1.4, 0.05, 0.7), 0, 0.88, 0, st, 0, 0, 0.02); for (const sx of [-1, 1]) for (const sz of [-1, 1]) P(new THREE.BoxGeometry(0.05, 0.86, 0.05), sx * 0.66, 0.43, sz * 0.31, dk);
    P(new THREE.BoxGeometry(1.32, 0.03, 0.62), 0, 0.25, 0, rust); P(new THREE.BoxGeometry(0.3, 0.12, 0.2), -0.3, 0.32, 0.1, rust, 0, 0.4, 0); P(new THREE.BoxGeometry(0.5, 0.03, 0.3), 0.35, 0.92, -0.1, dk, 0, 0.3, 0);
  }
  return (_irG[k] = mergeGeometries(L, false));
}
const irEdges = k => _irE[k] || (_irE[k] = k === 0 ? new THREE.EdgesGeometry(new THREE.BoxGeometry(...IR_SZ[0]).translate(0, IR_SZ[0][1] / 2, 0)) : new THREE.EdgesGeometry(irGeo(k), 35));
function irBox(q) { const S = IR_SZ[q.k], c = Math.abs(Math.cos(q.ry)), s = Math.abs(Math.sin(q.ry)), hx = (S[0] * c + S[2] * s) / 2, hz = (S[0] * s + S[2] * c) / 2; return new THREE.Box3(new THREE.Vector3(q.x - hx, 0, q.z - hz), new THREE.Vector3(q.x + hx, S[1], q.z + hz)); }
function irAdd(q) {
  if (!dl || IR.list.has(q.id) || !(q.k >= 0 && q.k <= 2) || !inDL(_v5ac.set(q.x, 1, q.z))) return;
  const m = new THREE.Mesh(irGeo(q.k), irMat()); m.position.set(q.x, 0, q.z); m.rotation.y = q.ry; m.name = 'ir'; scene.add(m);
  const c = irBox(q); c.ir = q.id; bdColAdd(c);
  IR.list.set(q.id, { id: q.id, k: q.k, x: q.x, z: q.z, ry: q.ry, hp: IR.hp[q.k], m, c, p: new THREE.Vector3(q.x, IR_SZ[q.k][1] * 0.6, q.z), ol: null });
}
function irDel(id, quiet) {
  const o = IR.list.get(id); if (!o) return null; IR.list.delete(id); scene.remove(o.m); if (o.ol) scene.remove(o.ol); bdColDel(o.c);
  if (!quiet) { playSound('scrapBreak', o.p, 1.4); bdDust(o.p, 14, 0x5a4030); bdDust(o.p, 8, 0x8a8c90); botNoise(o.p, 14); } return o;
}
// az első vas roncs egy szakasz mentén (ha fal van előtte: semmi)
function irRay(a, b, r = 0.04) {
  let best = null, bt = 1.01; for (const o of IR.list.values()) { if (o.p.distanceTo(a) > 4.5) continue; const h = segBox(a, b, o.c, r); if (h) { const t = h.inside ? 0 : h.t; if (t < bt) { bt = t; best = o; } } }
  if (!best) return null; for (const c of nearColliders(dl.colliders, _qb1.copy(a).lerp(b, 0.5), a.distanceTo(b) / 2 + 0.3)) { if (c.ir || c.bd || c.isGlass !== undefined || c.max.y <= 0.02) continue; const h = segBox(a, b, c, 0); if (h && !h.inside && h.t < bt - 0.02) return null; } return best;
}
// mindenkinél: csattanás + szikra; a host számolja az ütéseket, és ő dönti el, mikor törik szét
function irHit(ev) {
  const o = IR.list.get(ev.id); if (!o) return; playSound('clank', o.p, 1.2); bdDust(o.p, 4, 0x9a9ca0); fxFlash(o.p, 0xffc070, 1.4, 0.5, 0.08);
  if (!BS.auth || --o.hp > 0) return; const Y = IR.yld[o.k], n = Y[0] + ((Math.random() * (Y[1] - Y[0] + 1)) | 0);
  IR.pend.push({ t: gameT + 120 + Math.random() * 90, q: { k: o.k, x: o.x, z: o.z, ry: o.ry } });
  emit({ e: 'irs', l: irList().filter(a => a[0] !== o.id), b: [o.id, ev.from, n] });
}
const irList = () => [...IR.list.values()].map(o => [o.id, o.k, r3(o.x), r3(o.z), r3(o.ry)]);
function irOnSync(ev) {
  if (!dl) return;
  if (Array.isArray(ev.b) && typeof ev.b[0] === 'string') { const o = irDel(ev.b[0]); if (o && ev.b[1] === myIdOr() && ECO) ECO.giveIron(o.p.clone().setY(0.6), Math.max(1, Math.min(8, ev.b[2] | 0))); }
  if (Array.isArray(ev.l)) { IR.mute = true; const keep = new Set(ev.l.filter(Array.isArray).map(a => a[0])); for (const id of [...IR.list.keys()]) if (!keep.has(id)) irDel(id, true); for (const a of ev.l.slice(0, 60)) if (Array.isArray(a) && typeof a[0] === 'string' && a.slice(1, 5).every(Number.isFinite)) irAdd({ id: a[0], k: a[1] | 0, x: a[2], z: a[3], ry: a[4] }); IR.mute = false; }
  if (Array.isArray(ev.z)) { BD.mute = true; for (const a of ev.z.slice(0, 60)) if (Array.isArray(a)) { const [o, s, d] = a; bdAdd({ id: 'o' + o + '_' + s + '_' + d, o, s, d }, true); } BD.mute = false; }
  bdNav();
}
function irSync(id) { if (IR.list.size) acSend(id, { e: 'irs', l: irList() }); }
// a host ellenőrzése: csákány van nála, és ott áll mellette
function irCheck(ev, id, s, A) {
  if (!dl || !inDL(A.h)) return acDrop('messze', id); const o = IR.list.get(ev.id); if (!o) return acDrop('nincs-targy', id);
  if (!acHas(s, 'pickaxe', 2)) return acDrop('nincs-fegyver', id); return o.c.distanceToPoint(A.h) < 3.4 || acDrop('messze', id);
}
// szabad hely egy vas roncsnak (nem a safe zone-ban, nem ajtóban, nem más tárgyban, nem egy játékos orra előtt)
function irFree(q, nearOk) {
  const B = irBox(q); B.expandByScalar(nearOk ? 0.06 : 0.35); B.min.y = 0.05; const c0 = _qb2.set(q.x, 1, q.z); if (!inDL(c0) || inSafe8(c0, 2)) return false;
  for (const c of nearColliders(dl.colliders, c0, 3)) if (c.intersectsBox(B)) return false;
  for (const op of bdOps()) if (Math.hypot(op.p.x - q.x, op.p.z - q.z) < 1.8) return false;
  for (const o of IR.list.values()) if (Math.hypot(o.x - q.x, o.z - q.z) < (nearOk ? 1.8 : 4)) return false;
  for (const p of botPl) if (Math.hypot(p.h.x - q.x, p.h.z - q.z) < (nearOk ? 1.6 : 6)) return false; return true;
}
function irSpot() {
  for (let i = 0; i < 40; i++) { const s = dl.spawns[(Math.random() * dl.spawns.length) | 0], r = Math.random(), k = r < 0.5 ? 0 : r < 0.75 ? 1 : 2, a = Math.random() * 6.28, d = 0.6 + Math.random() * 1.6;
    const q = { k, x: r3(s.x + Math.cos(a) * d), z: r3(s.z + Math.sin(a) * d), ry: k ? ((Math.random() * 4) | 0) * Math.PI / 2 + (Math.random() - 0.5) * 0.2 : Math.random() * 6.28 }; if (irFree(q)) return q; }
  return null;
}
// véletlen bedeszkázott nyílás (ajtó / ablak): 2-4 deszka; soha nem ugyanoda, ahol az előző volt
function irBoardSpot(not) {
  const ops = bdOps(), L = []; ops.forEach((op, o) => { if (o === not || IR.zb.has(o) || !bdZone(op.p) || Math.hypot(op.p.x - DL_DOOR_P.x, op.p.z - DL_DOOR_P.z) < 34) return; for (const id of BD.list.keys()) if (id.startsWith('o' + o + '_')) return; L.push(o); });
  if (!L.length) return null; const o = L[(Math.random() * L.length) | 0], n = bdSlots(ops[o]), cnt = Math.min(4, n), d = Math.random() < 0.5 ? 1 : -1, out = [];
  for (let j = 0; j < cnt; j++) { const s = cnt > 1 ? Math.round(j * (n - 1) / (cnt - 1)) : 0; if (!out.some(a => a[1] === s)) out.push([o, s, d]); }
  IR.zb.set(o, out.map(a => 'o' + a[0] + '_' + a[1] + '_' + a[2])); return out;
}
function irUpdate(dt) {
  if (!dl) return; getHead(_qbo);
  // kék körvonal: ha csákány van a kezedben
  const on = !me.dead && inDL(_qbo) && hands.some(h => h.item && h.item.k === 'pickaxe');
  for (const o of IR.list.values()) { const v = on && o.p.distanceTo(_qbo) < 16; if (v && !o.ol) { o.ol = new THREE.Group(); o.ol.add(new THREE.LineSegments(irEdges(o.k), irOutM()), new THREE.Mesh(irGeo(o.k), irShellM())); o.ol.position.copy(o.m.position); o.ol.rotation.y = o.ry; o.ol.scale.setScalar(1.025); o.ol.userData.noCull = true; scene.add(o.ol); } if (o.ol) o.ol.visible = v; }
  if (on) { const k = 0.5 + 0.5 * Math.sin(gameT * 5); irOutM().opacity = 0.55 + 0.45 * k; irShellM().opacity = 0.08 + 0.12 * k; }
  // a host: első lerakás, újra megjelenés
  if (!BS.auth || !NAV.a) return; if (!IR.init && IR.list.size) IR.init = true;
  if ((IR.chkT -= dt) > 0) return; IR.chkT = 1.5;
  const anyone = (!me.dead && inDL(_qbo)) || [...net.remotes.values()].some(r => !r.d && r.h && inDL(r.h)); if (!anyone) return;
  const add = [], z = [];
  for (const [o, ids] of [...IR.zb]) if (!ids.some(id => BD.list.has(id))) { IR.zb.delete(o); IR.zpend.push({ t: gameT + 150 + Math.random() * 90, not: o }); }
  if (!IR.init) { IR.init = true; for (let i = 0; i < IR.N; i++) { const q = irSpot(); if (q) { q.id = 'i' + myIdOr().slice(-4) + (++IR.seq); add.push(q); IR.list.set(q.id, { x: q.x, z: q.z, k: q.k, fake: true }); } }
    // (v77) a barkácsasztalok mellé is: 2-3 szétverhető vas bútor / roncs asztalonként
    if (ECO) for (const b of ECO.benches) { if (!inDL(b.p)) continue; let n = 0; for (const [lx, lz, k] of [[-2.3, 0.55, 1], [2.3, 0.6, 2], [-1.9, 2.4, 0], [2.0, 2.5, 1], [0, 3.0, 0]]) { if (n >= 3) break; const P = b.F.P(lx, 0, lz), q = { k, x: r3(P.x), z: r3(P.z), ry: Math.atan2(b.F.n.x, b.F.n.z) }; if (!irFree(q, true)) continue; q.id = 'i' + myIdOr().slice(-4) + (++IR.seq); add.push(q); IR.list.set(q.id, { x: q.x, z: q.z, k: q.k, fake: true }); n++; } } for (let i = 0; i < IR.ZN; i++) { const b = irBoardSpot(-1); if (b) z.push(...b); } }
  for (let i = IR.pend.length - 1; i >= 0; i--) if (gameT > IR.pend[i].t) { const P = IR.pend[i], q = Math.random() < 0.5 && irFree(P.q) ? { ...P.q } : irSpot(); if (!q) { P.t = gameT + 20; continue; } IR.pend.splice(i, 1); q.id = 'i' + myIdOr().slice(-4) + (++IR.seq); add.push(q); }
  for (let i = IR.zpend.length - 1; i >= 0; i--) if (gameT > IR.zpend[i].t) { const b = irBoardSpot(IR.zpend[i].not); IR.zpend.splice(i, 1); if (b) z.push(...b); }
  for (const [id, o] of [...IR.list]) if (o.fake) IR.list.delete(id);
  if (add.length || z.length) emit({ e: 'irs', l: [...irList(), ...add.map(q => [q.id, q.k, q.x, q.z, r3(q.ry)])], ...(z.length ? { z: z.slice(0, 60) } : {}) });
}
// ============================================================
//  (v75) BE THE MONSTER: 45 mp-enként 5 mp-ig falon át látszanak: a szörny KÉK körvonallal látja a túlélőket,
//  a túlélők PIROS körvonallal a szörnyet; közben szól egy jelző hang. Mindenki a közös játékidőből számolja.
// ============================================================
const HSP = { k: -1, on: false, marks: new Map(), mats: {} };
function hspMat(col) {
  if (HSP.mats[col]) return HSP.mats[col];
  const m = new THREE.MeshPhongMaterial({ color: col, transparent: true, depthTest: false, depthWrite: false, fog: false });
  m.onBeforeCompile = sh => { sh.uniforms.uT = HSP.uT || (HSP.uT = { value: 0 }); sh.fragmentShader = 'uniform float uT;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n{ float fr = 1.0 - abs(normalize(vNormal).z); gl_FragColor = vec4(diffuse * 1.6, clamp(pow(fr, 1.7) * 1.25 + 0.07 + 0.05 * sin(uT * 9.0), 0.0, 1.0)); }'); };
  m.customProgramCacheKey = () => 'hsp' + col; return (HSP.mats[col] = m);
}
function hspBuild(av, col) {
  const g = []; av.root.traverse(o => { if (!o.isSkinnedMesh || !o.visible || !o.skeleton || o.material === undefined) return; if (o.material.side === THREE.BackSide) return; const s = new THREE.SkinnedMesh(o.geometry, hspMat(col)); s.bind(o.skeleton, o.bindMatrix); s.bindMode = o.bindMode; s.position.copy(o.position); s.quaternion.copy(o.quaternion); s.scale.copy(o.scale); if (o.morphTargetInfluences) s.morphTargetInfluences = o.morphTargetInfluences; s.frustumCulled = false; s.renderOrder = 998; s.layers.mask = o.layers.mask; s.raycast = () => {}; o.parent.add(s); g.push(s); });
  return { av, g };
}
function hsPingUpdate() {
  const play = game.ph === 'play' && game.mode === 'hs' && game.mine && !me.dead; let on = false, k = -1;
  if (play) { const el = HS_T - game.t; k = Math.floor(el / 45); on = el >= 45 && el - k * 45 < 5; }
  const iMon = game.seekers.includes(myIdOr());
  if (on && HSP.k !== k) { HSP.k = k; playSound('hsPing', null, 1.3); showPts(iMon ? 'LÁTOD, HOL BUJKÁLNAK!' : 'A SZÖRNY LÁT TÉGED! (PIROS)'); }
  if (!play) HSP.k = -1; if (HSP.uT) HSP.uT.value = gameT;
  const want = new Set(); if (on) for (const id of game.alive) { if (id === myIdOr()) continue; const mon = game.seekers.includes(id); if (iMon === mon) continue; const r = net.remotes.get(id); if (r && !r.d && r.avatar) want.add(id); }
  for (const [id, M] of [...HSP.marks]) { const r = net.remotes.get(id); if (!want.has(id) || !r || r.avatar !== M.av) { for (const s of M.g) if (s.parent) s.parent.remove(s); HSP.marks.delete(id); } }
  for (const id of want) if (!HSP.marks.has(id)) HSP.marks.set(id, hspBuild(net.remotes.get(id).avatar, iMon ? 0x2f8cff : 0xff2a2a));
}
const GMS = [gm, gm2];
const mapAt = p => { for (const m of GMS) if (m.bounds.containsPoint(p)) return m; return null; };
const inMapArea = p => !!mapAt(p);
const curGM = () => GMS[game.map] || gm;
function mapSpawn(i, seeker = false) {
  const m = curGM(), L = seeker && m.seekSpawns && m.seekSpawns.length ? m.seekSpawns : m.spawns;
  const s = L[((i % L.length) + L.length) % L.length]; return s.clone().add(new THREE.Vector3(0, 0.3, 0));
}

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
  const kb = keyboard.clone(); kb.position.x += dx; kb.position.z += dz; scene.add(kb); kbList.push(kb);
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
  modeBtns.push(makeButton(V(GL.x1 - 0.01, 1.05, bz(179)), V(-1, 0, 0), null, () => emit({ e: 'vote', k: 'pvp' }), 0xff3a2a));
  modeBtns.push(makeButton(V(GL.x1 - 0.01, 1.05, bz(512)), V(-1, 0, 0), null, () => emit({ e: 'vote', k: 'hs' }), 0x2a8cff));
  modeBtns.push(makeButton(V(GL.x1 - 0.01, 1.05, bz(845)), V(-1, 0, 0), null, () => emit({ e: 'vote', k: 'rr' }), 0x2ecc40));
  MAPS.forEach((mp, i) => mapBtns.push(makeButton(V(GL.x1 - 0.01, 1.05, bz(512 + (i - (MAPS.length - 1) / 2) * 480)), V(-1, 0, 0), null, () => emit({ e: 'vote', k: 'm' + i }), 0xffb43d)));
  // orosz rulett al-mód: RANDOM (a revolver véletlenül választ) / SÖRÉTES (4 fős, itemekkel)
  //  / BLÖFF (kártya) / VODKA (darts, (v65))
  [0x2ecc40, 0xb84dff, 0xff8a2a, 0x3ab0ff].forEach((c, i) => subBtns.push(makeButton(V(GL.x1 - 0.01, 1.05, bz(135 + i * 251)), V(-1, 0, 0), null, () => emit({ e: 'vote', k: 's' + i }), c)));
}

// --- játék állapot (mindenkinél ugyanaz; a host dönt) ---
const game = {
  ph: 'idle', mode: null, map: 0, t: 0, votes: {}, mapVotes: {}, tally: { pvp: 0, hs: 0, rr: 0, m: [0], s: [0, 0, 0, 0] }, vc: [0, 0], seat: null, sub: 'rand',
  players: [], seekers: [], alive: [], result: '', startN: 0, seed: 0,
  mine: false, hideT: 0, hp: PVP_HP, frozenAt: null, sendT: 0, hitCool: {},
};
const isAuth = () => net.isHost || !net.connected;
const nameOf = id => id === myIdOr() ? (myName || 'MAJOM') : ((net.remotes.get(id) || {}).n || 'MAJOM');
function tally() {
  const t = { pvp: 0, hs: 0, rr: 0, m: MAPS.map(() => 0), s: [0, 0, 0, 0] };
  for (const v of Object.values(game.votes)) if (t[v] !== undefined) t[v]++;
  for (const v of Object.values(game.mapVotes)) { const i = parseInt(v.slice(1), 10), L_ = v[0] === 'm' ? t.m : v[0] === 's' ? t.s : null; if (L_ && L_[i] !== undefined) L_[i]++; }
  game.tally = t;
}
function broadcastGS() {
  tally();
  sendEv({ e: 'gs', ph: game.ph, mode: game.mode, map: game.map, tm: Math.round(game.t * 10) / 10, tl: game.tally, pl: game.players, sk: game.seekers, al: game.alive, res: game.result, rr: game.mode === 'rr' ? [rr.st, rr.h, Math.round(rr.t * 10) / 10, rr.n, rr.da, rr.db, rr.ga, rr.gb, game.sub] : null, sg: game.mode === 'rr' && game.sub === 'sg' ? sgState() : null, lb: game.mode === 'rr' && game.sub === 'lb' ? lbState() : null, vk: game.mode === 'rr' && game.sub === 'vk' ? vkState() : null, vc: game.vc, env: game.env | 0 });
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
    // (v65) rulettben a hely (sorszám) számít: ott a kilépett csak az élők közül kerül ki, különben elcsúsznának az életek / lapok / pontok
    if (game.mode !== 'rr') game.players = game.players.filter(id => present.has(id));
    if (game.alive.some(id => !present.has(id))) game.sendT = 0;
    game.alive = game.alive.filter(id => present.has(id)); game.seekers = game.seekers.filter(id => present.has(id));
  }
  // (v65) számolja, ki van a játék váróban és ki szavazott már; ha mindenki szavazott, nem vár tovább
  if (game.ph === 'vote' || game.ph === 'map' || game.ph === 'sub') {
    const ids = playersInGL(), V_ = game.ph === 'vote' ? game.votes : game.mapVotes, n = ids.filter(id => V_[id]).length;
    if (game.vc[0] !== n || game.vc[1] !== ids.length) { game.vc = [n, ids.length]; game.sendT = 0; }
    if (ids.length && n === ids.length) game.t = Math.min(game.t, 0.8);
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
        tally(); const ts = game.tally.s, SUBS = ['rand', 'sg', 'lb', 'vk'], mx = Math.max(ts[0] | 0, ts[1] | 0, ts[2] | 0, ts[3] | 0), cand = SUBS.filter((_, i) => (ts[i] | 0) === mx), sub = cand[Math.floor(Math.random() * cand.length)];
        let ids = playersInGL();
        for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
        { const hi = ids.indexOf(myIdOr()); if (hi > 0) { ids.splice(hi, 1); ids.unshift(myIdOr()); } }   // a host mindig az asztalnál marad (ő viszi a játékot)
        // (v61) sörétes rulett: max 4 fő egy asztalnál; a többieket átdobja egy másik szerverre (ott együtt vannak)
        const cap = sub === 'sg' ? SG.N : sub === 'lb' ? LB.N : sub === 'vk' ? VK.N : RR.N;
        if (ids.length > cap) { const rest = ids.slice(cap); ids = ids.slice(0, cap); emit({ e: 'sgMove', ids: rest, room: (net.room || 'PUB1') + 'T' + (1 + Math.floor(Math.random() * 98)) }); }
        emit({ e: 'gstart', mode: 'rr', sub, env: Math.floor(Math.random() * 4), map: 0, players: ids, seekers: [], sf: [], sp: [], ch: [], dur: RR_T });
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
        const pool = GMS[best].spawns.map((_, k) => k); for (let k = pool.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [pool[k], pool[j]] = [pool[j], pool[k]]; }
        const sp = ids.map((_, k) => pool[k % pool.length]);
        const ch = game.mode === 'pvp' ? sp.map((k, n) => A3(chestSpotNear(GMS[best].spawns[k], n * 3 + 1, GMS[best].colliders))) : [];
        emit({ e: 'gstart', mode: game.mode, map: best, players: ids, seekers: ids.slice(0, nSeek), sf: ids.slice(0, nSeek).map(() => 1 + Math.floor(Math.random() * 3)), sp, ch, lt: ch.map(randLoot), dur: game.mode === 'hs' ? HS_T : PVP_T });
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
    if (res) {
      // (v51) a pontokhoz: ki játszott és ki nyert
      let win = [];
      if (game.startN >= 2 && game.alive.length <= 1) { if (last) win = hs && game.seekers.includes(last) ? game.seekers.slice() : [last]; }
      else if (game.alive.length && game.t <= 0) win = hs ? game.alive.filter(id => !game.seekers.includes(id)) : game.alive.slice();
      emit({ e: 'gend', res, pl: game.players.slice(), win });
    }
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
      if (Array.isArray(ev.sg)) sgApply(ev.sg);
      if (Array.isArray(ev.lb)) lbApply(ev.lb);
      if (Array.isArray(ev.vk)) vkApply(ev.vk);
      if (Array.isArray(ev.vc)) game.vc = ev.vc;
      if (game.mode === 'rr' && ev.env != null) { game.env = ev.env | 0; rrSetEnv(game.env); }
      if (game.mine && game.ph !== 'play') leaveGame('end');
      return;
    case 'vote':
      if (!isAuth()) return;
      if (game.ph === 'vote' && (ev.k === 'pvp' || ev.k === 'hs' || ev.k === 'rr')) game.votes[ev.from] = ev.k;
      else if (game.ph === 'map' && /^m\d+$/.test(ev.k)) game.mapVotes[ev.from] = ev.k;
      else if (game.ph === 'sub' && /^s[0123]$/.test(ev.k)) game.mapVotes[ev.from] = ev.k;
      game.sendT = 0;
      return;
    case 'gstart': {
      game.mode = ev.mode; game.sub = ev.sub === 'sg' || ev.sub === 'lb' || ev.sub === 'vk' ? ev.sub : 'rand'; if (ev.mode === 'rr') { rrSetEnv(ev.env | 0); game.env = ev.env | 0; } game.map = ev.map; game.players = ev.players.slice(); game.seekers = ev.seekers.slice(); game.alive = ev.players.slice();
      game.startN = ev.players.length; game.result = '';
      if (ev.mode === 'pvp') placeMapChests(ev.ch || [], ev.lt || []); else hideMapChests();
      setPhase('play', ev.dur);
      const i = ev.players.indexOf(myIdOr());
      if (ev.mode === 'rr') { rrReset(); sgReset(); lbReset(); vkReset(); if (i >= 0 && !me.dead) { if (game.sub === 'sg') sgSit(i); else if (game.sub === 'lb' || game.sub === 'vk') rrSit(lbSeatOf(i, ev.players.length)); else rrSit(i); } return; }
      if (i >= 0 && !me.dead) {
        game.mine = true; game.hp = PVP_HP; game.hitCool = {};
        const seeker = game.seekers.includes(myIdOr());
        game.hideT = game.mode === 'hs' ? HIDE_T : 0;
        teleportTo(mapSpawn(seeker ? game.seekers.indexOf(myIdOr()) : (ev.sp ? ev.sp[i] : i * 7), seeker), Math.random() * 6.28);
        setForm(seeker ? ((ev.sf && ev.sf[game.seekers.indexOf(myIdOr())]) || 1) : 0);
        game.frozenAt = seeker && game.hideT > 0 ? rig.position.clone() : null;
      }
      return;
    }
    case 'gend':
      { const me_ = myIdOr(); if (Array.isArray(ev.pl) && ev.pl.includes(me_)) awardPoints(Array.isArray(ev.win) && ev.win.includes(me_)); }   // (v51) pontok
      game.result = ev.res; setPhase('end', END_SHOW_T); game.players = []; game.seekers = []; game.alive = []; hideMapChests();
      for (let i = looseItems.length - 1; i >= 0; i--) if (looseItems[i].map) { killLoose(looseItems[i]); looseItems.splice(i, 1); }   // (v56) a pályán hagyott tárgyak a játék végén tűnnek el
      if (game.mine) leaveGame('end');
      return;
    case 'gout':
      game.alive = game.alive.filter(id => id !== ev.from);
      game.sendT = 0;
      return;
    case 'pvpHit': {
      const p = V3(ev.p); bloodBurst(p, 26, 2.2); woundSpray(p, targetAvatar(ev.to), 20); { const av = targetAvatar(ev.to); if (av && av.addBruise) av.addBruise(p, 1.3); }
      if (ev.to === myIdOr() && game.mine && !me.dead) {
        game.hp--; me.flash = Math.max(me.flash, 0.45); for (const h of hands) haptic(h, 1, 90); beep(120, 0.12, 0.07, 'sawtooth');
        if (game.hp <= 0) dieMe('slam');
      }
      return;
    }
    case 'rrPull': onRRPull(ev); return;
    case 'sgAct': onSGAct(ev); return;
    case 'srShot': onSGShot(ev); return;
    case 'sgUse': onSGUse(ev); return;
    case 'lbAct': onLBAct(ev); return;
    case 'lbPlace': onLBPlace(ev); return;
    case 'lbCall': onLBCall(ev); return;
    case 'lbShot': onLBShot(ev); return;
    case 'vkAct': onVKAct(ev); return;
    case 'vkThrow': onVKThrow(ev); return;
    case 'vkDrank': onVKDrank(ev); return;
    case 'btl': onBottle(ev); return;
    case 'sgMove':
      if (Array.isArray(ev.ids) && ev.ids.includes(myIdOr()) && typeof ev.room === 'string') { sgToast('AZ ASZTAL TELE - ÁTKERÜLTÉL EGY MÁSIK SZERVERRE'); lbToast('AZ ASZTAL TELE - ÁTKERÜLTÉL EGY MÁSIK SZERVERRE'); setTimeout(() => joinRoom(ev.room), 600); }
      return;
    case 'rrBang': onRRBang(ev); return;
    case 'tag':
      if (!game.seekers.includes(ev.to)) game.seekers.push(ev.to);
      if (ev.to === myIdOr() && game.mine) { setForm(1); me.flash = 0.6; for (const h of hands) haptic(h, 1, 200); beep(90, 0.4, 0.08, 'sawtooth'); }
      game.sendT = 0;
      return;
  }
}
function leaveGame(why) {
  game.mine = false; game.frozenAt = null; game.hideT = 0; game.seat = null; game.seatHead = null; rr.hold = null;
  // (v56) a játék végén a kezedben lévő tárgyak a pályán maradnak (nem viszed ki a lobbyba)
  for (const h of hands) if (h.item) { if (h.item.snd) h.item.snd.stop(); sgFreeSup(h.item); if (h.item === me.holster) me.holster = null; scene.remove(h.item.m); h.item = null; h.busy = false; }
  // (v65) a kezek 'foglalt' állapota is törlődik (ez maradt bent: ettől ment át a karod mindenen a lobbyban), a letépett karod visszanő
  pcStop(); vrReset(); desk.gun = desk.self = false;
  for (const h of hands) { if (h.piece) releasePiece(h); if (h.grab) releaseGrab(h, false); h.sup = null; h.busy = false; h.touching = false; h.wall = false; h.justStarted = true; }
  if (!me.dead && (me.missing || me.bleedT > 0)) { setMyMissing(0); emit({ e: 'regrow', id: myIdOr() }); }
  me.bleedT = 0; me.downT = 0;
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
    // (v56) VR: a valóságban elsétálva / előrehajolva sem mozdulhatsz el a székről (csak nézelődni és a kezeidet mozgatni)
    if (game.seatHead && !desk.on) {
      rig.updateMatrixWorld(true); getHead(_v2);
      const dx = _v2.x - game.seatHead.x, dz = _v2.z - game.seatHead.z, d = Math.hypot(dx, dz), MAXD = 0.18;
      if (d > MAXD) { const k = (d - MAXD) / d; rig.position.x -= dx * k; rig.position.z -= dz * k; rig.updateMatrixWorld(true); }
    }
    for (const h of hands) { h.touching = false; h.wall = false; }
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
  const { x, z, W, H } = RR; const n0 = scene.children.length;
  const wallM = new THREE.MeshLambertMaterial({ map: TX.wallTexture(71) }); wallM.map.repeat.set(3, 1.5);
  const floorM = new THREE.MeshLambertMaterial({ map: TX.floorTexture(72) }); floorM.map.repeat.set(4, 4);
  addBox(W, 0.2, W, x, -0.1, z, floorM);
  addBox(W, 0.2, W, x, H + 0.1, z, M.ceil);
  addBox(W + 0.4, H, 0.2, x, H / 2, z - W / 2 - 0.1, wallM); addBox(W + 0.4, H, 0.2, x, H / 2, z + W / 2 + 0.1, wallM);
  addBox(0.2, H, W, x - W / 2 - 0.1, H / 2, z, wallM); addBox(0.2, H, W, x + W / 2 + 0.1, H / 2, z, wallM);
  rrEnv.shell = scene.children.slice(n0); const n1 = scene.children.length;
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
  rrEnv.round = scene.children.slice(n1);
  // lámpa az asztal fölött
  addCyl(0.3, 0.05, x, H - 0.9, z, M.dark, 'y', 20); addCyl(0.008, 0.9, x, H - 0.45, z, M.cable);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.27, 20), new THREE.MeshBasicMaterial({ color: 0xfff2c8 })); glow.rotation.x = Math.PI / 2; glow.position.set(x, H - 0.93, z); scene.add(glow);
  const l = addLight(new THREE.PointLight(0xffe7b8, 7, 9, 1.4)); l.position.set(x, H - 1.1, z);
  addSign('OROSZ RULETT', null, 2.6, 0.6, V(x, 2.8, z + W / 2 - 0.01), V(0, 0, -1), '#3ddc5a');
  // a revolver
  rr.mesh = makeRevolver(); rr.mesh.visible = false; scene.add(rr.mesh);
  // (v61) véletlen környezetek + a sörétes rulett asztala
  buildRRThemes(); buildSGTable(); rrSetEnv(Math.floor(Math.random() * 4));
}
function makeRevolver(at = 0) {
  // részletes, hosszú csövű dupla működésű revolver (kékített acél, diófa markolat recézéssel)
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  body.position.set(0, 0.018, -0.008);                  // a markolat közepe legyen az origóban (itt fogja a kéz)
  const blue = new THREE.MeshPhongMaterial({ color: 0x1b1f26, shininess: 120, specular: 0x9aa6b8 });
  const steel = new THREE.MeshPhongMaterial({ color: 0x8a9099, shininess: 160, specular: 0xffffff });
  const dark = new THREE.MeshPhongMaterial({ color: 0x050608, shininess: 30, specular: 0x222428 });
  const gold = new THREE.MeshPhongMaterial({ color: 0xc9a23a, shininess: 90, specular: 0xfff0b0 });
  const copper = new THREE.MeshPhongMaterial({ color: 0xb8703c, shininess: 100, specular: 0xffd0a0 });
  // diófa textúra: erezet + gyémánt recézés
  const wc = document.createElement('canvas'); wc.width = wc.height = 128; const w = wc.getContext('2d');
  w.fillStyle = '#5c2f16'; w.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 40; i++) { w.strokeStyle = Math.random() < 0.5 ? 'rgba(30,12,4,0.35)' : 'rgba(140,80,40,0.25)'; w.lineWidth = 1 + Math.random() * 2; w.beginPath(); const y0 = Math.random() * 128; for (let x = 0; x <= 128; x += 8) w.lineTo(x, y0 + Math.sin(x * 0.05 + i) * 4); w.stroke(); }
  w.lineWidth = 1.2;
  for (let k = -128; k < 256; k += 8) {
    w.strokeStyle = 'rgba(15,6,2,0.55)'; w.beginPath(); w.moveTo(k, 0); w.lineTo(k + 128, 128); w.moveTo(k, 128); w.lineTo(k + 128, 0); w.stroke();
    w.strokeStyle = 'rgba(170,110,60,0.25)'; w.beginPath(); w.moveTo(k + 1.5, 0); w.lineTo(k + 129.5, 128); w.moveTo(k + 1.5, 128); w.lineTo(k + 129.5, 0); w.stroke();
  }
  const wt = new THREE.CanvasTexture(wc); wt.colorSpace = THREE.SRGBColorSpace; wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(70, 70);
  const wood = E8.AT.wood(at) ? E8.woodCol(E8.AT.wood(at)) : new THREE.MeshPhongMaterial({ map: wt, shininess: 55, specular: 0x4a2a18 }), bar8 = E8.AT.barrel(at) ? E8.metalCol(E8.AT.barrel(at)) : blue;
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); body.add(m); return m; };
  // oldalnézeti profil (u = előre, v = fel), x irányban kihúzva, lekerekített élekkel
  const prof = (s, depth, mat, x = 0, bev = 0.0012) => {
    const geo = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.0005, depth - 2 * bev), bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 12 });
    geo.translate(0, 0, -Math.max(0.0005, depth - 2 * bev) / 2);
    const m = new THREE.Mesh(geo, mat); m.rotation.y = Math.PI / 2; m.position.x = x; body.add(m); return m;
  };
  const BY = 0.064, CY = 0.0515;                        // a cső és a dob tengelyének magassága
  // VÁZ (ablakkal a dobnak)
  { const s = new THREE.Shape();
    s.moveTo(-0.018, 0.080); s.lineTo(-0.010, 0.088); s.lineTo(0.074, 0.088); s.lineTo(0.084, 0.082); s.lineTo(0.084, 0.048);
    s.quadraticCurveTo(0.082, 0.024, 0.064, 0.020); s.lineTo(0.044, 0.018); s.lineTo(-0.004, 0.018); s.lineTo(-0.010, 0.026);
    s.lineTo(-0.034, 0.036); s.quadraticCurveTo(-0.036, 0.066, -0.018, 0.080);
    const h = new THREE.Path(); h.moveTo(0.020, 0.028); h.lineTo(0.068, 0.028); h.lineTo(0.070, 0.030); h.lineTo(0.070, 0.075); h.lineTo(0.068, 0.077);
    h.lineTo(0.020, 0.077); h.lineTo(0.018, 0.075); h.lineTo(0.018, 0.030); h.lineTo(0.020, 0.028); s.holes.push(h);
    prof(s, 0.026, blue); }
  // DOB: lekerekített élű henger, 6 horony, töltények elöl, rögzítő bevágások
  { const pts = [[0, -0.023], [0.0175, -0.023], [0.0205, -0.020], [0.0205, 0.020], [0.018, 0.023], [0, 0.023]].map(p => new THREE.Vector2(p[0], p[1]));
    const cyl = add(new THREE.LatheGeometry(pts, 24), blue, 0, CY, -0.044, Math.PI / 2);
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2 + Math.PI / 2, af = a + Math.PI / 6;
      add(new THREE.BoxGeometry(0.0065, 0.004, 0.027), dark, Math.cos(af) * 0.0192, CY + Math.sin(af) * 0.0192, -0.047, 0, 0, af + Math.PI / 2);
      add(new THREE.BoxGeometry(0.0035, 0.002, 0.005), dark, Math.cos(a) * 0.0203, CY + Math.sin(a) * 0.0203, -0.027, 0, 0, a + Math.PI / 2);
      const cx = Math.cos(a) * 0.0125, cy = CY + Math.sin(a) * 0.0125;
      add(new THREE.CylinderGeometry(0.0052, 0.0052, 0.002, 14), dark, cx, cy, -0.0665, Math.PI / 2);      // kamra
      add(new THREE.SphereGeometry(0.0039, 12, 8), copper, cx, cy, -0.0655).scale.set(1, 1, 0.8);           // lövedék
    }
    add(new THREE.CylinderGeometry(0.0035, 0.0035, 0.006, 12), steel, 0, CY, -0.068, Math.PI / 2);         // középső csap
    void cyl; }
  // kidobó rúd a dob előtt
  add(new THREE.CylinderGeometry(0.0034, 0.0034, 0.034, 12), steel, 0, CY, -0.084, Math.PI / 2);
  add(new THREE.CylinderGeometry(0.0042, 0.0042, 0.004, 12), steel, 0, CY, -0.1, Math.PI / 2);
  // CSŐ + torkolat
  add(new THREE.CylinderGeometry(0.0092, 0.0092, 0.152, 20), bar8, 0, BY, -0.16, Math.PI / 2);
  add(new THREE.TorusGeometry(0.0068, 0.0024, 8, 20), blue, 0, BY, -0.236);
  add(new THREE.CircleGeometry(0.0046, 16), dark, 0, BY, -0.2365, 0, Math.PI);
  add(new THREE.CylinderGeometry(0.0046, 0.0046, 0.012, 12, 1, true), dark, 0, BY, -0.231, Math.PI / 2).material = new THREE.MeshBasicMaterial({ color: 0x020203, side: THREE.BackSide });
  // teli hosszú tok a cső alatt
  { const s = new THREE.Shape();
    s.moveTo(0.084, BY); s.lineTo(0.236, BY); s.lineTo(0.236, BY - 0.021); s.quadraticCurveTo(0.235, BY - 0.027, 0.228, BY - 0.027);
    s.lineTo(0.104, BY - 0.027); s.lineTo(0.100, BY - 0.022); s.lineTo(0.100, BY - 0.008); s.lineTo(0.084, BY - 0.008); s.lineTo(0.084, BY);
    prof(s, 0.017, blue); }
  // szellőzőborda a cső tetején, réseivel
  add(new THREE.BoxGeometry(0.0068, 0.008, 0.152), blue, 0, BY + 0.0095, -0.16);
  for (let k = 0; k < 9; k++) add(new THREE.BoxGeometry(0.0072, 0.005, 0.009), dark, 0, BY + 0.0085, -0.1 - k * 0.015);
  add(new THREE.BoxGeometry(0.0055, 0.0012, 0.15), dark, 0, BY + 0.0137, -0.16);             // recézett felső sáv
  // első irányzék piros betéttel
  { const s = new THREE.Shape(); s.moveTo(0.212, BY + 0.0135); s.lineTo(0.233, BY + 0.0135); s.lineTo(0.233, BY + 0.0245); s.lineTo(0.228, BY + 0.0245); s.lineTo(0.212, BY + 0.0135);
    prof(s, 0.0036, blue, 0, 0.0004); }
  add(new THREE.BoxGeometry(0.0038, 0.004, 0.0035), new THREE.MeshBasicMaterial({ color: 0xff3020 }), 0, BY + 0.021, -0.2295);
  // hátsó (állítható) irányzék a felső hídon
  add(new THREE.BoxGeometry(0.016, 0.003, 0.018), blue, 0, 0.0895, -0.002);
  for (const sx of [-1, 1]) { add(new THREE.BoxGeometry(0.0055, 0.0065, 0.008), blue, sx * 0.0048, 0.094, 0.002); add(new THREE.BoxGeometry(0.0012, 0.0012, 0.0006), new THREE.MeshBasicMaterial({ color: 0xffffff }), sx * 0.0032, 0.0955, 0.0062); }
  add(new THREE.CylinderGeometry(0.0018, 0.0018, 0.019, 8), steel, 0, 0.0925, -0.008, 0, 0, Math.PI / 2);   // állítócsavar
  // KAKAS (recés fülével)
  { const s = new THREE.Shape();
    s.moveTo(-0.002, 0.066); s.lineTo(0.006, 0.084); s.lineTo(-0.004, 0.092); s.quadraticCurveTo(-0.014, 0.100, -0.027, 0.104);
    s.lineTo(-0.031, 0.098); s.quadraticCurveTo(-0.021, 0.089, -0.016, 0.072); s.lineTo(-0.002, 0.066);
    prof(s, 0.0085, new THREE.MeshPhongMaterial({ color: 0x4e535b, shininess: 140, specular: 0xd0d6e0 }), 0, 0.0008); }
  for (let k = 0; k < 4; k++) add(new THREE.BoxGeometry(0.0095, 0.0009, 0.0012), dark, 0, 0.0975 + k * 0.0016, 0.019 + k * 0.0028, 0.45);
  // RAVASZ + SÁTOR
  { const s = new THREE.Shape(); s.moveTo(0.027, 0.019); s.quadraticCurveTo(0.031, 0.003, 0.019, -0.002); s.lineTo(0.015, 0.0); s.quadraticCurveTo(0.023, 0.006, 0.018, 0.019); s.lineTo(0.027, 0.019);
    prof(s, 0.0075, steel, 0, 0.0008); }
  { const s = new THREE.Shape(), cx = 0.018, cy = 0.0185, N = 18;
    for (let i = 0; i <= N; i++) { const t = i / N * Math.PI, p = [cx + 0.024 * Math.cos(t), cy - 0.030 * Math.sin(t)]; if (i) s.lineTo(p[0], p[1]); else s.moveTo(p[0], p[1]); }
    for (let i = N; i >= 0; i--) { const t = i / N * Math.PI; s.lineTo(cx + 0.0185 * Math.cos(t), cy - 0.0245 * Math.sin(t)); }
    prof(s, 0.0095, blue, 0, 0.001); }
  // MARKOLAT: diófa recézéssel, arany érem, fém hátsó szegély
  { const s = new THREE.Shape();
    s.moveTo(-0.004, 0.020); s.quadraticCurveTo(0.004, 0.0, -0.002, -0.022); s.quadraticCurveTo(-0.004, -0.045, 0.002, -0.060); s.lineTo(-0.004, -0.068);
    s.quadraticCurveTo(-0.022, -0.074, -0.038, -0.066); s.quadraticCurveTo(-0.046, -0.030, -0.040, 0.0); s.quadraticCurveTo(-0.037, 0.026, -0.030, 0.040);
    s.lineTo(-0.012, 0.030); s.lineTo(-0.004, 0.020);
    prof(s, 0.033, wood, 0, 0.0025);
    const bs = new THREE.Shape();   // fém szegély a markolat hátulján és alján
    bs.moveTo(-0.030, 0.040); bs.quadraticCurveTo(-0.0385, 0.026, -0.0415, 0.0); bs.quadraticCurveTo(-0.0475, -0.030, -0.039, -0.0675);
    bs.lineTo(-0.036, -0.0645); bs.quadraticCurveTo(-0.0435, -0.030, -0.0385, 0.0); bs.quadraticCurveTo(-0.0355, 0.024, -0.028, 0.038); bs.lineTo(-0.030, 0.040);
    prof(bs, 0.02, blue, 0, 0.0008); }
  for (const sx of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.0058, 0.0058, 0.0012, 18), gold, sx * 0.0168, -0.008, 0.022, 0, 0, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.0032, 0.0032, 0.0008, 12), blue, sx * 0.0173, -0.008, 0.022, 0, 0, Math.PI / 2);
    // csavarok a vázon + dob nyitó retesz a bal oldalon
    for (const [u, v] of [[-0.022, 0.054], [0.002, 0.024], [0.077, 0.030], [0.006, 0.072]]) add(new THREE.CylinderGeometry(0.0021, 0.0021, 0.0008, 10), dark, sx * 0.0136, v, -u, 0, 0, Math.PI / 2);
  }
  add(new THREE.BoxGeometry(0.0032, 0.0085, 0.015), steel, -0.0146, 0.060, -0.004);
  for (let k = 0; k < 4; k++) add(new THREE.BoxGeometry(0.0006, 0.0075, 0.0011), dark, -0.0164, 0.060, -0.0095 + k * 0.0035);
  // gravírozott felirat a cső alatti tok két oldalán
  { const c = document.createElement('canvas'); c.width = 512; c.height = 48; const x = c.getContext('2d');
    x.fillStyle = 'rgba(205,210,218,0.9)'; x.font = 'bold 27px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('LAB LOBBY  ·  .357 MAGNUM  ·  13', 256, 26);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const mt = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false });
    for (const sx of [-1, 1]) add(new THREE.PlaneGeometry(0.118, 0.011), mt, sx * 0.0089, BY - 0.0145, -0.168, 0, sx * Math.PI / 2, 0); }
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, BY, -0.24); body.add(muzzle); rr.muzzle = muzzle;
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9 }));
  flash.position.copy(muzzle.position).z -= 0.035; flash.visible = false; body.add(flash); g.userData.flash = flash;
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
  game.seat = rig.position.clone(); game.seatAdj = true; game.seatSnap = true; game.seatHead = _v1.clone();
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
  if (game.sub === 'sg') { sgAuth(dt); return; }
  if (game.sub === 'lb') { lbAuth(dt); return; }
  if (game.sub === 'vk') { vkAuth(dt); return; }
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
  if (game.mode === 'rr' && game.ph === 'play' && game.sub === 'sg' && sg.g) { if (rr.mesh) rr.mesh.visible = false; updateSG(dt); return; }
  sgHide(); for (const o of rrEnv.round) o.visible = true;
  if (game.mode === 'rr' && game.ph === 'play' && game.sub === 'lb') { if (rr.mesh) rr.mesh.visible = false; updateLB(dt); return; }
  lbHide();
  if (game.mode === 'rr' && game.ph === 'play' && game.sub === 'vk') { if (rr.mesh) rr.mesh.visible = false; updateVK(dt); return; }
  vkHide();
  const on = game.mode === 'rr' && game.ph === 'play' && rr.mesh;
  if (!on) { if (rr.mesh) rr.mesh.visible = false; rr.hold = null; return; }
  if (!isAuth()) rr.t -= dt;
  const m = rr.mesh; m.visible = true;
  if (rr.flashT > 0) { rr.flashT -= dt; if (rr.flashT <= 0) m.userData.flash.visible = false; }
  const seat = rrHolderSeat();
  const mineTurn = rr.h === myIdOr() && !me.dead && game.seat && (rr.st === 'turn' || rr.st === 'after');
  if (!mineTurn) rr.hold = null;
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
  if (game.sub === 'sg') return sgHudText();
  if (game.sub === 'lb') return '';
  if (game.sub === 'vk') return vkHudText();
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
//  (v61) RULETT KÖRNYEZETEK: minden rulett játéknál véletlen háttér (ISKOLA / KASZINÓ / LABOR / KOCSMA).
//  Az asztal a helyén marad, fölötte mindig lámpa; a szoba szélei felé minden sötétebb.
// ============================================================
const rrEnv = { groups: [], shell: [], round: [], cur: -1, sgOn: null, built: false };
const ENV_NAMES = ['ISKOLA', 'KASZINÓ', 'LABOR', 'KOCSMA'];
function cvTex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; return t;
}
const envRnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(4242);
function grime(g, w, h, n = 40, a = 0.18) {
  for (let i = 0; i < n; i++) { const x = envRnd() * w, y = envRnd() * h, r = 10 + envRnd() * w * 0.15; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(10,8,5,${a * envRnd()})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < n * 3; i++) { g.fillStyle = `rgba(0,0,0,${0.05 + envRnd() * 0.1})`; g.fillRect(envRnd() * w, envRnd() * h, 1 + envRnd() * 2, 1 + envRnd() * 2); }
}
function envDrips(g, w, h, n, col = '90,10,8') { for (let i = 0; i < n; i++) { const x = envRnd() * w, y0 = envRnd() * h * 0.5, L = 20 + envRnd() * h * 0.4; g.fillStyle = `rgba(${col},${0.35 + envRnd() * 0.4})`; g.fillRect(x, y0, 2 + envRnd() * 3, L); g.beginPath(); g.arc(x + 2, y0 + L, 3, 0, 7); g.fill(); } }
function buildRRThemes() {
  const { x, z, W, H } = RR, hw = W / 2;
  const mkRoom = (floorM, wallM, ceilM, wallLowM) => {
    const g = new THREE.Group(); g.visible = false; scene.add(g);
    const pl = (w, h, m, px, py, pz, ry, rx = 0) => { const me_ = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); me_.position.set(px, py, pz); me_.rotation.set(rx, ry, 0, 'YXZ'); g.add(me_); return me_; };
    pl(W, W, floorM, x, 0.002, z, 0, -Math.PI / 2);
    pl(W, W, ceilM, x, H - 0.002, z, 0, Math.PI / 2);
    const walls = [[x, z - hw + 0.002, 0], [x, z + hw - 0.002, Math.PI], [x - hw + 0.002, z, Math.PI / 2], [x + hw - 0.002, z, -Math.PI / 2]];
    for (const [wx, wz, ry] of walls) {
      if (wallLowM) { pl(W, 1.2, wallLowM, wx, 0.6, wz, ry); pl(W, H - 1.2, wallM, wx, 1.2 + (H - 1.2) / 2, wz, ry); }
      else pl(W, H, wallM, wx, H / 2, wz, ry);
    }
    return g;
  };
  const box = (g, w, h, d, px, py, pz, m, ry = 0) => { const me_ = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me_.position.set(px, py, pz); me_.rotation.y = ry; g.add(me_); return me_; };
  const cyl = (g, r1, r2, h, px, py, pz, m, seg = 14) => { const me_ = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m); me_.position.set(px, py, pz); g.add(me_); return me_; };
  const L = c => new THREE.MeshLambertMaterial(typeof c === 'number' ? { color: c } : c);
  const glow = c => new THREE.MeshBasicMaterial({ color: c });
  // ---------- 0: ISKOLA ----------
  {
    const tile = cvTex(256, 256, (g, w, h) => { g.fillStyle = '#3d4a3c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#1e241d'; g.lineWidth = 4; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); } grime(g, w, h, 25); envDrips(g, w, h, 3); }, 9 / 1.2, 1);
    const plaster = cvTex(512, 512, (g, w, h) => { g.fillStyle = '#8a8470'; g.fillRect(0, 0, w, h); grime(g, w, h, 60, 0.3); for (let i = 0; i < 5; i++) { g.strokeStyle = 'rgba(30,25,15,0.5)'; g.lineWidth = 1; g.beginPath(); let px = envRnd() * w, py = envRnd() * h; g.moveTo(px, py); for (let k = 0; k < 12; k++) { px += (envRnd() - 0.5) * 30; py += envRnd() * 20; g.lineTo(px, py); } g.stroke(); } envDrips(g, w, h, 6); }, 3, 1);
    const floor = cvTex(512, 512, (g, w, h) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#4a463c' : '#2c2a25'; g.fillRect(i * 64, j * 64, 64, 64); } grime(g, w, h, 70, 0.35); }, 4, 4);
    const ceil = cvTex(256, 256, (g, w, h) => { g.fillStyle = '#5a574c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2a2822'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4); grime(g, w, h, 20, 0.3); }, 6, 6);
    const g = mkRoom(L({ map: floor }), L({ map: plaster }), L({ map: ceil }), L({ map: tile }));
    // tábla (krétás, véres írással)
    const board = cvTex(1024, 384, (c, w, h) => { c.fillStyle = '#1d2a22'; c.fillRect(0, 0, w, h); grime(c, w, h, 30, 0.3); c.strokeStyle = 'rgba(220,220,210,0.5)'; c.lineWidth = 3; c.font = '48px serif'; c.fillStyle = 'rgba(220,220,210,0.55)'; c.fillText('2 + 2 = 5', 60, 90); c.fillText('NE NÉZZ HÁTRA', 520, 300); c.font = 'bold 90px serif'; c.fillStyle = 'rgba(120,8,8,0.9)'; c.fillText('KI A KÖVETKEZŐ?', 150, 220); envDrips(c, w, h, 14, '110,6,6'); });
    box(g, 4.2, 1.4, 0.05, x, 1.85, z - hw + 0.03, L({ map: board }));
    box(g, 4.4, 0.06, 0.12, x, 1.12, z - hw + 0.07, L(0x3a2a1a));
    // padok sorban (hátul), szekrények az oldalfalon, óra
    const wood = L(0x4a3320), metal = L(0x3a3d40);
    for (let r = 0; r < 2; r++) for (let c = -2; c <= 2; c++) { if (r === 0 && Math.abs(c) < 2) continue; const px = x + c * 1.4, pz = z + 2.9 + r * 1.0; box(g, 1.0, 0.04, 0.55, px, 0.74, pz, wood); box(g, 0.04, 0.72, 0.5, px - 0.46, 0.37, pz, metal); box(g, 0.04, 0.72, 0.5, px + 0.46, 0.37, pz, metal); box(g, 0.38, 0.04, 0.38, px, 0.44, pz + 0.5, wood); box(g, 0.38, 0.45, 0.04, px, 0.67, pz + 0.7, wood); }
    const locker = cvTex(128, 512, (c, w, h) => { c.fillStyle = '#4b5a63'; c.fillRect(0, 0, w, h); c.fillStyle = '#20282c'; for (let i = 0; i < 6; i++) c.fillRect(30, 40 + i * 12, 68, 4); c.fillRect(100, 240, 10, 40); grime(c, w, h, 15, 0.4); envDrips(c, w, h, 1); });
    for (let i = 0; i < 7; i++) box(g, 0.5, 1.9, 0.45, x - hw + 0.25, 0.95, z - 2.0 + i * 0.52, L({ map: locker }), Math.PI / 2);
    const clk = cyl(g, 0.22, 0.22, 0.05, x + hw - 0.05, 2.7, z, L(0xd8d2c0), 24); clk.rotation.z = Math.PI / 2;
    box(g, 0.01, 0.16, 0.02, x + hw - 0.09, 2.74, z, glow(0x111111)); box(g, 0.01, 0.02, 0.12, x + hw - 0.09, 2.7, z + 0.05, glow(0x111111));
    rrEnv.groups[0] = g;
  }
  // ---------- 1: KASZINÓ ----------
  {
    const carpet = cvTex(512, 512, (g, w, h) => { g.fillStyle = '#3a0a10'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(190,140,40,0.45)'; g.lineWidth = 3; for (let i = -8; i < 16; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64 + h, h); g.moveTo(i * 64, h); g.lineTo(i * 64 + h, 0); g.stroke(); } for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = 'rgba(20,60,50,0.6)'; g.beginPath(); g.arc(i * 64 + 32, j * 64, 8, 0, 7); g.fill(); } grime(g, w, h, 50, 0.3); }, 5, 5);
    const paper = cvTex(256, 512, (g, w, h) => { g.fillStyle = '#2a0c12'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(160,110,40,0.25)'; g.fillRect(i * 64 + 28, 0, 8, h); } for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) { g.strokeStyle = 'rgba(170,120,40,0.35)'; g.lineWidth = 2; g.beginPath(); g.ellipse(i * 64 + 32, j * 64 + 32, 10, 20, 0, 0, 7); g.stroke(); } grime(g, w, h, 40, 0.35); envDrips(g, w, h, 4); }, 6, 1);
    const panel = cvTex(256, 256, (g, w, h) => { g.fillStyle = '#2a170c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#120804'; g.lineWidth = 8; g.strokeRect(20, 20, w - 40, h - 40); g.strokeStyle = 'rgba(200,150,60,0.5)'; g.lineWidth = 2; g.strokeRect(28, 28, w - 56, h - 56); grime(g, w, h, 20, 0.3); }, 8, 1);
    const g = mkRoom(L({ map: carpet }), L({ map: paper }), L(0x120808), L({ map: panel }));
    const gold = new THREE.MeshPhongMaterial({ color: 0x8a6a22, shininess: 80, specular: 0xffe0a0 });
    // nyerőgépek a falak mentén, világító (ijesztő) képernyővel
    const scr = i => cvTex(128, 128, (c, w, h) => { c.fillStyle = '#050208'; c.fillRect(0, 0, w, h); c.font = 'bold 34px monospace'; c.fillStyle = ['#ff2a2a', '#ffd23a', '#7a2aff'][i % 3]; c.fillText(['7 7 ☠', '☠ ☠ ☠', 'X 7 X'][i % 3], 10, 70); });
    for (let i = 0; i < 6; i++) { const side = i < 3 ? -1 : 1, k = i % 3, px = x + side * (hw - 0.4), pz = z - 1.6 + k * 1.6, ry = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      box(g, 0.7, 1.5, 0.6, px, 0.75, pz, L(0x2a0a0a), ry); const s = box(g, 0.5, 0.36, 0.02, px - side * 0.31, 1.15, pz, glow(0xffffff), ry); s.material = new THREE.MeshBasicMaterial({ map: scr(i) }); box(g, 0.72, 0.1, 0.62, px, 1.55, pz, gold, ry); }
    // bárpult hátul, poharak, zsetonok
    box(g, 4.0, 1.05, 0.6, x, 0.52, z + hw - 0.6, L(0x1a0c06)); box(g, 4.1, 0.05, 0.7, x, 1.07, z + hw - 0.6, gold);
    for (let i = 0; i < 9; i++) { const c = cyl(g, 0.035, 0.035, 0.012 * (3 + (i % 4)), x - 1.6 + i * 0.4, 1.1 + 0.006 * (3 + (i % 4)), z + hw - 0.55, L([0x8a1010, 0x101010, 0x1a3a8a][i % 3]), 12); void c; }
    // csillár (sötét, pár égő)
    cyl(g, 0.5, 0.2, 0.25, x + 2.4, H - 0.5, z - 2.4, gold, 16); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; cyl(g, 0.02, 0.02, 0.06, x + 2.4 + Math.cos(a) * 0.45, H - 0.62, z - 2.4 + Math.sin(a) * 0.45, glow(i % 3 ? 0x2a1a08 : 0xffb060), 6); }
    rrEnv.groups[1] = g;
  }
  // ---------- 2: LABOR ----------
  {
    const tile = cvTex(512, 512, (g, w, h) => { g.fillStyle = '#9aa29c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#4a524c'; g.lineWidth = 3; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); } grime(g, w, h, 90, 0.4); envDrips(g, w, h, 10, '70,90,40'); envDrips(g, w, h, 8); }, 4, 1.2);
    const floor = cvTex(512, 512, (g, w, h) => { g.fillStyle = '#3a3f3b'; g.fillRect(0, 0, w, h); grime(g, w, h, 90, 0.5); g.fillStyle = 'rgba(90,8,8,0.6)'; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(envRnd() * w, envRnd() * h, 20 + envRnd() * 40, 10 + envRnd() * 30, envRnd() * 3, 0, 7); g.fill(); } }, 3, 3);
    const g = mkRoom(L({ map: floor }), L({ map: tile }), L(0x2a2e2b));
    const steel = new THREE.MeshPhongMaterial({ color: 0x5a6066, shininess: 60, specular: 0x888888 });
    // tartályok (zölden derengő, benne valami)
    for (const [px, pz] of [[x - hw + 0.6, z - hw + 0.6], [x + hw - 0.6, z - hw + 0.6], [x + hw - 0.6, z + hw - 0.6]]) {
      cyl(g, 0.42, 0.42, 0.25, px, 0.12, pz, steel, 18); cyl(g, 0.42, 0.42, 0.2, px, 2.3, pz, steel, 18);
      const gl = cyl(g, 0.38, 0.38, 1.9, px, 1.2, pz, new THREE.MeshBasicMaterial({ color: 0x1e5a2a, transparent: true, opacity: 0.55, depthWrite: false }), 18); void gl;
      const body = cyl(g, 0.09, 0.07, 0.8, px, 1.15, pz, new THREE.MeshBasicMaterial({ color: 0x0c2410 }), 8); body.rotation.z = 0.15;
      const hd = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), body.material); hd.position.set(px + 0.04, 1.68, pz); g.add(hd);
    }
    // polcok üvegekkel, fém szekrények, csövek a plafonon, sárga-fekete csík
    for (let i = 0; i < 3; i++) { const pz = z - 1.4 + i * 1.4; box(g, 0.4, 0.04, 1.2, x - hw + 0.22, 0.9 + (i % 2) * 0.6, pz, steel); for (let k = 0; k < 5; k++) cyl(g, 0.04, 0.05, 0.14, x - hw + 0.22, 0.99 + (i % 2) * 0.6, pz - 0.45 + k * 0.22, new THREE.MeshBasicMaterial({ color: [0x2a6a30, 0x6a5a1a, 0x5a1010][k % 3], transparent: true, opacity: 0.7 }), 8); }
    for (let i = 0; i < 4; i++) box(g, 0.6, 1.9, 0.5, x - 1.2 + i * 0.62, 0.95, z + hw - 0.3, steel);
    for (let i = 0; i < 3; i++) { const p = cyl(g, 0.06, 0.06, W, x - 1 + i * 0.5, H - 0.25 - i * 0.07, z, steel, 10); p.rotation.x = Math.PI / 2; }
    const haz = cvTex(256, 32, (c, w, h) => { for (let i = -2; i < 20; i++) { c.fillStyle = i % 2 ? '#d8b800' : '#111'; c.beginPath(); c.moveTo(i * 16, h); c.lineTo(i * 16 + 16, 0); c.lineTo(i * 16 + 32, 0); c.lineTo(i * 16 + 16, h); c.fill(); } }, 8, 1);
    for (const [wx, wz, ry] of [[x, z - hw + 0.005, 0], [x + hw - 0.005, z, -Math.PI / 2]]) { const st = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.12), L({ map: haz })); st.position.set(wx, 1.25, wz); st.rotation.y = ry; g.add(st); }
    rrEnv.groups[2] = g;
  }
  // ---------- 3: KOCSMA ----------
  {
    const planks = cvTex(512, 512, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = `rgb(${50 + envRnd() * 20 | 0},${30 + envRnd() * 12 | 0},${16 + envRnd() * 8 | 0})`; g.fillRect(0, i * 64, w, 64); g.fillStyle = '#120a04'; g.fillRect(0, i * 64, w, 3); g.fillRect(((i * 197) % w), i * 64, 3, 64); for (let k = 0; k < 14; k++) { g.strokeStyle = 'rgba(20,10,4,0.3)'; g.beginPath(); const yy = i * 64 + envRnd() * 64; g.moveTo(0, yy); g.bezierCurveTo(w * 0.3, yy + 4, w * 0.6, yy - 4, w, yy); g.stroke(); } } grime(g, w, h, 60, 0.35); }, 3, 3);
    const brick = cvTex(512, 512, (g, w, h) => { g.fillStyle = '#2a1c16'; g.fillRect(0, 0, w, h); for (let r = 0; r < 16; r++) for (let c = -1; c < 9; c++) { const ox = (r % 2) * 32; g.fillStyle = `rgb(${80 + envRnd() * 30 | 0},${34 + envRnd() * 12 | 0},${24 + envRnd() * 10 | 0})`; g.fillRect(c * 64 + ox + 2, r * 32 + 2, 60, 28); } grime(g, w, h, 70, 0.45); }, 4, 2);
    const g = mkRoom(L({ map: planks }), L({ map: brick }), L(0x1a1008));
    const dark = L(0x24140a), wood = L(0x3a2210);
    // pult, polcok üvegekkel, csapok, hordók, darts, gerendák
    box(g, 0.7, 1.1, 4.2, x + hw - 0.8, 0.55, z, dark); box(g, 0.8, 0.06, 4.3, x + hw - 0.8, 1.12, z, wood);
    for (let s = 0; s < 2; s++) { box(g, 0.25, 0.04, 4.0, x + hw - 0.14, 1.5 + s * 0.45, z, wood); for (let i = 0; i < 12; i++) { const b = cyl(g, 0.035, 0.04, 0.26, x + hw - 0.14, 1.65 + s * 0.45, z - 1.8 + i * 0.33, new THREE.MeshPhongMaterial({ color: [0x1a3a12, 0x3a1a08, 0x5a4a10, 0x101a2a][i % 4], shininess: 90, specular: 0x666666, transparent: true, opacity: 0.85 }), 8); void b; } }
    for (let i = 0; i < 3; i++) { cyl(g, 0.02, 0.02, 0.3, x + hw - 0.95, 1.3, z - 0.4 + i * 0.4, new THREE.MeshPhongMaterial({ color: 0xb08a40, shininess: 100 }), 8); }
    for (const [px, pz] of [[x - hw + 0.5, z + hw - 0.5], [x - hw + 1.3, z + hw - 0.45], [x - hw + 0.5, z + hw - 1.3]]) { cyl(g, 0.32, 0.32, 0.85, px, 0.43, pz, wood, 14); cyl(g, 0.335, 0.335, 0.05, px, 0.2, pz, L(0x2a2a2a), 14); cyl(g, 0.335, 0.335, 0.05, px, 0.66, pz, L(0x2a2a2a), 14); }
    const dart = cvTex(128, 128, (c, w, h) => { for (let r = 6; r > 0; r--) { c.fillStyle = r % 2 ? '#1a1a1a' : '#c8b890'; c.beginPath(); c.arc(64, 64, r * 10, 0, 7); c.fill(); } c.fillStyle = '#8a0a0a'; c.beginPath(); c.arc(64, 64, 6, 0, 7); c.fill(); });
    const db = cyl(g, 0.23, 0.23, 0.04, x - hw + 0.03, 1.7, z - 1.5, L({ map: dart }), 24); db.rotation.z = Math.PI / 2;
    for (let i = 0; i < 4; i++) box(g, 0.2, 0.22, W, x - 3 + i * 2, H - 0.11, z, dark);
    rrEnv.groups[3] = g;
  }
  // sötétség a szoba szélei felé (az asztaltól kifelé), fénykúp a lámpa alatt
  const dk = cvTex(4, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0.82)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0.62)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  dk.wrapS = THREE.RepeatWrapping;
  const curtain = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, H, 40, 1, true), new THREE.MeshBasicMaterial({ map: dk, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false }));
  curtain.position.set(x, H / 2, z); curtain.renderOrder = 5; scene.add(curtain); rrEnv.curtain = curtain;
  const cd = new THREE.Mesh(new THREE.RingGeometry(0.6, 3.2, 40), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
  cd.rotation.x = Math.PI / 2; cd.position.set(x, H - 0.3, z); cd.renderOrder = 5; scene.add(cd); rrEnv.ceilDark = cd;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.25, H - 1.0, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  cone.position.set(x, (H - 1.0) / 2 + 0.05, z); scene.add(cone); rrEnv.cone = cone;
}
function rrSetEnv(i) {
  if (!rrEnv.groups.length) return;
  if (i === rrEnv.cur) return; rrEnv.cur = i;
  rrEnv.groups.forEach((g, k) => { g.visible = k === i; });
  for (const o of rrEnv.shell) o.visible = i < 0;
}

// ============================================================
//  (v61) SÖRÉTES RULETT: max 4 játékos, szögletes fém asztal. Minden kör elején a középső csapóajtón feljön a puska és a töltények
//  (piros = éles, kék = vak), mindenki megszámolja, aztán véletlen sorrendben betöltődnek. A puska megpörög, véletlen ember kapja.
//  A soros: itemeket használhat, aztán lő: valakire rá emeli a puskát és lő, VAGY megnyomja a saját piros gombját: mögötte megjelenik
//  az árnyalak és rajta süti el. Vak töltény magadon: újra te jössz. Éles: -1 élet (fűrész: -2), szétrobbansz, a csontvázad a széken marad
//  és visszanő rá a hús. 4 élet; aki mindet elveszti, kiesik. Itemek: SÖR (2 töltény kidobása), FŰRÉSZ (dupla sebzés), NAGYÍTÓ (a csőben lévő
//  töltény), CIGI (+1 élet). Kör elején +3 item, túlélt kör végén +1 (5 hely). A szomszéd itemjeit is használhatod (ellopod).
// ============================================================
const SG = { half: 0.85, seatD: 1.32, N: 4, LIVES: 4, SLOTS: 5, TURN_T: 30, DOOR: 0.3 };
const SG_IT = ['', 'beer', 'saw', 'glass', 'cig'], SG_ITN = ['', 'SÖR', 'FŰRÉSZ', 'NAGYÍTÓ', 'CIGI'];
const sg = { st: 'idle', t: 0, h: null, n: 0, lv: [], it: [], nl: 0, nb: 0, left: 0, saw: 0, ban: null, seq: [], again: false, round: 0,
  g: null, seats: [], door: [], lift: null, gun: null, gunMats: [], clip: new THREE.Plane(), trayShells: [], shellMeshes: [], ejects: [], peek: -1, peekT: 0,
  sawCut: 0, shadow: null, shadowT: 0, shadowSeat: -1, lastShotN: -1, fired: -1, spin: 0, spinV: 0, from: new THREE.Vector3(), aim: null, hold: null, sent: 0 };
const sgSeatAng = i => i * Math.PI / 2;
function sgSeatHead(i, out) { const a = sgSeatAng(i); return out.set(RR.x + Math.sin(a) * SG.seatD, 0.3, RR.z + Math.cos(a) * SG.seatD); }
function sgLocal(i, lx, ly, lz, out) { const a = sgSeatAng(i), c = Math.cos(a), s = Math.sin(a); return out.set(RR.x + lx * c + lz * s, ly, RR.z - lx * s + lz * c); }
function sgSlotPos(i, k, out) { return sgLocal(i, -0.44 + k * 0.22, RR.top + 0.005, 0.6, out); }
function sgButtonPos(i, out) { return sgLocal(i, 0.16, RR.top + 0.03, 0.775, out); }
function sgMetalTex() {
  return cvTex(512, 512, (g, w, h) => { g.fillStyle = '#3c4044'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.strokeStyle = `rgba(${envRnd() < 0.5 ? '200,205,210' : '10,10,12'},${0.05 + envRnd() * 0.12})`; g.lineWidth = 1; const x0 = envRnd() * w, y0 = envRnd() * h, a = envRnd() * 0.4; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(a) * (10 + envRnd() * 60), y0 + Math.sin(a) * 6); g.stroke(); } grime(g, w, h, 40, 0.4); g.fillStyle = 'rgba(80,8,6,0.55)'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(envRnd() * w, envRnd() * h, 6 + envRnd() * 20, 4 + envRnd() * 12, envRnd() * 3, 0, 7); g.fill(); } }, 1, 1);
}
function makeShell(live) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.058, 12), new THREE.MeshPhongMaterial({ color: live ? 0xb01818 : 0x1a46b8, shininess: 60, specular: 0x553333 }));
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0118, 0.0118, 0.016, 12), new THREE.MeshPhongMaterial({ color: 0xc8a040, shininess: 120, specular: 0xffeeaa }));
  cap.position.y = -0.03; body.position.y = 0.003; g.add(body, cap); return g;
}
function makeSGItem(code) {
  const g = new THREE.Group();
  const P = (c, o = {}) => new THREE.MeshPhongMaterial(Object.assign({ color: c, shininess: 50, specular: 0x333333 }, o));
  if (code === 1) {   // sör: barna üveg, címke, kupak
    const pts = [[0, 0], [0.028, 0], [0.03, 0.01], [0.03, 0.1], [0.022, 0.13], [0.011, 0.15], [0.011, 0.19], [0, 0.19]].map(p => new THREE.Vector2(p[0], p[1]));
    g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 16), P(0x3a1e06, { transparent: true, opacity: 0.9, shininess: 120, specular: 0xaa8866 })));
    const lab = new THREE.Mesh(new THREE.CylinderGeometry(0.0305, 0.0305, 0.05, 16, 1, true), P(0xc8b070)); lab.position.y = 0.055; g.add(lab);
    const cp = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.008, 12), P(0xb8b8b8, { shininess: 120 })); cp.position.y = 0.194; g.add(cp);
  } else if (code === 2) {   // (v63) részletes kis fűrész: fogazott penge, sárgaréz gerinc, pisztolymarkolat ujjlyukkal, csavarok
    const steel = new THREE.MeshPhongMaterial({ color: 0xb4bcc4, shininess: 160, specular: 0xffffff, side: THREE.DoubleSide });
    const darkSteel = new THREE.MeshPhongMaterial({ color: 0x5a6068, shininess: 90, specular: 0x999999 });
    const brass = new THREE.MeshPhongMaterial({ color: 0xb08a3a, shininess: 120, specular: 0xffe8a0 });
    const wood = new THREE.MeshPhongMaterial({ color: 0x5a2a12, shininess: 35, specular: 0x442211 });
    const flat = geo => { geo.rotateX(-Math.PI / 2); return geo; };
    // penge: elöl keskenyedik, alul fogak (élesre)
    const bs = new THREE.Shape(); bs.moveTo(-0.02, 0.02); bs.lineTo(0.15, 0.011); bs.quadraticCurveTo(0.162, 0.008, 0.16, -0.006);
    const tN = 28; for (let i = 0; i <= tN; i++) { const x = 0.157 - i * (0.177 / tN); bs.lineTo(x, i % 2 ? -0.018 : -0.012); }
    bs.lineTo(-0.02, -0.014); bs.lineTo(-0.02, 0.02);
    const blade = new THREE.Mesh(flat(new THREE.ExtrudeGeometry(bs, { depth: 0.0014, bevelEnabled: false })), steel); blade.position.y = 0.004; g.add(blade);
    // csiszolt fazetta a fogak fölött, rozsdafoltok
    const fac = new THREE.Mesh(flat(new THREE.PlaneGeometry(0.17, 0.004)), new THREE.MeshPhongMaterial({ color: 0xe8eef4, shininess: 200, specular: 0xffffff })); fac.position.set(0.068, 0.0056, 0.009); g.add(fac);
    for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(flat(new THREE.CircleGeometry(0.003 + (i % 2) * 0.002, 8)), new THREE.MeshLambertMaterial({ color: i % 2 ? 0x6a2a10 : 0x5a1010 })); r.position.set(0.03 + i * 0.032, 0.00545, -0.004 + (i % 3) * 0.003); g.add(r); }
    // sárgaréz gerinc a penge hátán
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.006, 0.005), brass); sp.position.set(0.055, 0.005, -0.0165); sp.rotation.y = 0.05; g.add(sp);
    // markolat: pisztoly forma ujjlyukkal
    const hs = new THREE.Shape(); hs.moveTo(-0.012, 0.026); hs.quadraticCurveTo(-0.03, 0.04, -0.06, 0.036); hs.quadraticCurveTo(-0.09, 0.03, -0.098, 0.0);
    hs.quadraticCurveTo(-0.104, -0.03, -0.088, -0.05); hs.quadraticCurveTo(-0.07, -0.062, -0.05, -0.05); hs.lineTo(-0.024, -0.024); hs.quadraticCurveTo(-0.012, -0.018, -0.012, 0.0); hs.lineTo(-0.012, 0.026);
    const hole = new THREE.Path(); hole.absellipse(-0.06, -0.008, 0.019, 0.024, 0, Math.PI * 2, true); hs.holes.push(hole);
    const hg = new THREE.ExtrudeGeometry(hs, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2, curveSegments: 14 });
    const hm = new THREE.Mesh(flat(hg), wood); hm.position.y = -0.001; g.add(hm);
    // fa erezet csíkok a markolaton
    for (let i = 0; i < 5; i++) { const gr = new THREE.Mesh(flat(new THREE.PlaneGeometry(0.06, 0.0012)), new THREE.MeshBasicMaterial({ color: 0x2a1006 })); gr.position.set(-0.062, 0.0132, -0.03 + i * 0.012); gr.rotation.y = 0.15 * Math.sin(i * 2); g.add(gr); }
    // csavarok (sárgaréz, kereszthornyos)
    for (const [x, z] of [[-0.022, -0.012], [-0.022, 0.006], [-0.036, -0.026]]) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.0145, 12), brass); s.position.set(x, 0.006, z); g.add(s);
      for (const r of [0, Math.PI / 2]) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.0008, 0.0008), darkSteel); sl.position.set(x, 0.0135, z); sl.rotation.y = r + 0.4; g.add(sl); }
    }
    // akasztó lyuk a penge végén
    const hk = new THREE.Mesh(new THREE.TorusGeometry(0.003, 0.0008, 6, 12), darkSteel); hk.rotation.x = Math.PI / 2; hk.position.set(0.145, 0.0057, -0.001); g.add(hk);
  } else if (code === 3) {   // nagyító
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.006, 8, 24), P(0x1a1a1a, { shininess: 90 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.007; g.add(ring);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.034, 24), new THREE.MeshPhongMaterial({ color: 0xaaddff, transparent: true, opacity: 0.35, shininess: 200, specular: 0xffffff, side: THREE.DoubleSide })); lens.rotation.x = -Math.PI / 2; lens.position.y = 0.008; g.add(lens);
    const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.08, 8), P(0x3a2210)); hd.rotation.z = Math.PI / 2; hd.position.set(0.075, 0.008, 0); g.add(hd);
  } else if (code === 4) {   // cigis doboz, két kilógó szál
    const tx = cvTex(64, 96, (c, w, h) => { c.fillStyle = '#e8e4da'; c.fillRect(0, 0, w, h); c.fillStyle = '#8a1010'; c.fillRect(0, 0, w, 34); c.fillStyle = '#111'; c.font = 'bold 11px sans-serif'; c.fillText('A DOHÁNYZÁS', 2, 60); c.fillText('ÖL', 24, 74); });
    const pk = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.085, 0.022), new THREE.MeshLambertMaterial({ map: tx })); pk.rotation.x = -Math.PI / 2; pk.position.y = 0.011; g.add(pk);
    for (let i = 0; i < 2; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.03, 8), P(0xf0ece0)); c.rotation.x = Math.PI / 2; c.position.set(-0.01 + i * 0.016, 0.012, -0.05 - i * 0.006); g.add(c); const f = new THREE.Mesh(new THREE.CylinderGeometry(0.0046, 0.0046, 0.008, 8), P(0xc07a30)); f.rotation.x = Math.PI / 2; f.position.set(-0.01 + i * 0.016, 0.012, -0.068 - i * 0.006); g.add(f); }
  }
  g.userData.code = code; return g;
}
function buildSGTable() {
  const { x, z } = RR, T = RR.top, hf = SG.half, D = SG.DOOR;
  const g = new THREE.Group(); g.visible = false; scene.add(g); sg.g = g;
  const metal = new THREE.MeshPhongMaterial({ map: sgMetalTex(), shininess: 45, specular: 0x6a7078 });
  const dark = new THREE.MeshPhongMaterial({ color: 0x15171a, shininess: 30, specular: 0x333333 });
  const rivet = new THREE.MeshPhongMaterial({ color: 0x8a9098, shininess: 120, specular: 0xffffff });
  const B = (w, h, d, px, py, pz, m, par = g) => { const me_ = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me_.position.set(px, py, pz); par.add(me_); return me_; };
  // asztallap: 4 darab a középső nyílás körül
  const th = 0.05, a0 = D / 2, w1 = hf - a0;
  B(hf * 2, th, w1, x, T - th / 2, z - a0 - w1 / 2, metal); B(hf * 2, th, w1, x, T - th / 2, z + a0 + w1 / 2, metal);
  B(w1, th, D, x - a0 - w1 / 2, T - th / 2, z, metal); B(w1, th, D, x + a0 + w1 / 2, T - th / 2, z, metal);
  // vastag fém perem + szegecsek, lábak, merevítők
  for (const s of [-1, 1]) { B(hf * 2 + 0.06, 0.09, 0.03, x, T - 0.045, z + s * (hf + 0.015), dark); B(0.03, 0.09, hf * 2 + 0.06, x + s * (hf + 0.015), T - 0.045, z, dark); }
  for (let i = 0; i < 4; i++) for (let k = 0; k < 9; k++) { const p = sgLocal(i, -hf + 0.1 + k * (hf * 2 - 0.2) / 8, T + 0.002, hf - 0.035, new THREE.Vector3()); const r = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), rivet); r.position.copy(p); g.add(r); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { B(0.08, T - 0.05, 0.08, x + sx * (hf - 0.1), (T - 0.05) / 2, z + sz * (hf - 0.1), dark); }
  // akna a nyílás alatt (sötét), a csapóajtó két szárnya
  B(D + 0.04, T - 0.06, 0.02, x, (T - 0.06) / 2, z - D / 2 - 0.01, dark); B(D + 0.04, T - 0.06, 0.02, x, (T - 0.06) / 2, z + D / 2 + 0.01, dark);
  B(0.02, T - 0.06, D, x - D / 2 - 0.01, (T - 0.06) / 2, z, dark); B(0.02, T - 0.06, D, x + D / 2 + 0.01, (T - 0.06) / 2, z, dark);
  const hazard = cvTex(128, 128, (c, w, h) => { c.fillStyle = '#222'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c8a000'; c.lineWidth = 10; for (let i = -4; i < 8; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32 + h, h); c.stroke(); } c.strokeStyle = '#111'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6); });
  const doorM = new THREE.MeshPhongMaterial({ map: hazard, shininess: 40 });
  for (const s of [-1, 1]) { const piv = new THREE.Group(); piv.position.set(x + s * D / 2, T - 0.012, z); g.add(piv); const leaf = B(D / 2, 0.022, D, -s * D / 4, 0, 0, doorM, piv); void leaf; sg.door.push({ piv, s }); }
  // lift (tálca a puskának + tálca a töltényeknek)
  const lift = new THREE.Group(); g.add(lift); sg.lift = lift;
  B(D - 0.02, 0.012, D - 0.02, 0, 0, 0, new THREE.MeshPhongMaterial({ color: 0x9aa0a8, shininess: 110, specular: 0xffffff }), lift);
  B(0.022, 0.35, 0.022, 0, -0.18, 0, dark, lift);
  const tray2 = new THREE.Group(); lift.add(tray2); sg.tray2 = tray2;
  B(0.27, 0.01, 0.06, 0, 0.012, 0, new THREE.MeshPhongMaterial({ color: 0xb8bec4, shininess: 130, specular: 0xffffff }), tray2);
  for (let i = 0; i < 9; i++) { const sl = makeShell(true); sl.position.set(-0.11 + i * 0.028, 0.055, 0); sl.visible = false; tray2.add(sl); sg.trayShells.push(sl); }
  // helyenként: 5 item keret, élet kijelző (4 csík), piros gomb
  const frameM = new THREE.MeshPhongMaterial({ color: 0x6a7076, shininess: 80, specular: 0x999999 });
  const barOn = new THREE.MeshBasicMaterial({ color: 0x46ff5a }), barOff = new THREE.MeshBasicMaterial({ color: 0x2a0606 }), barLow = new THREE.MeshBasicMaterial({ color: 0xff3020 });
  sg.barMats = { on: barOn, off: barOff, low: barLow };
  for (let i = 0; i < SG.N; i++) {
    const a = sgSeatAng(i), S = { frames: [], items: [null, null, null, null, null], codes: [0, 0, 0, 0, 0], bars: [], btn: null, btnCap: null, btnT: 0 };
    const side = new THREE.Group(); side.position.set(x, 0, z); side.rotation.y = a; g.add(side);
    for (let k = 0; k < SG.SLOTS; k++) {
      const lx = -0.44 + k * 0.22, lz = 0.6;
      for (const [w, d, ox, oz] of [[0.19, 0.012, 0, -0.089], [0.19, 0.012, 0, 0.089], [0.012, 0.19, -0.089, 0], [0.012, 0.19, 0.089, 0]]) B(w, 0.008, d, lx + ox, T + 0.004, lz + oz, frameM, side);
      B(0.17, 0.002, 0.17, lx, T + 0.001, lz, dark, side);
    }
    // élet kijelző: kis ferde fém doboz, 4 zöld csík
    const disp = new THREE.Group(); disp.position.set(-0.68, T, 0.7); disp.rotation.x = -0.5; side.add(disp);
    B(0.2, 0.07, 0.06, 0, 0.035, 0, dark, disp); B(0.17, 0.045, 0.004, 0, 0.038, 0.031, new THREE.MeshBasicMaterial({ color: 0x050805 }), disp);
    for (let k = 0; k < SG.LIVES; k++) S.bars.push(B(0.03, 0.032, 0.004, -0.06 + k * 0.04, 0.038, 0.034, barOn, disp));
    // piros gomb
    const bb = new THREE.Group(); bb.position.set(0.16, T, 0.775); side.add(bb);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.025, 18), dark); base.position.y = 0.012; bb.add(base);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.038, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0xd01010, emissive: 0x400000, shininess: 120, specular: 0xffaaaa })); cap.position.y = 0.024; bb.add(cap);
    S.btnCap = cap; S.btn = bb;
    // szék: ülőlap + magas fém háttámla (a csontváz itt marad)
    const sp = sgLocal(i, 0, 0, SG.seatD + 0.3, new THREE.Vector3());
    const chair = new THREE.Group(); chair.position.copy(sp); chair.rotation.y = a; g.add(chair);
    B(0.42, 0.04, 0.42, 0, RR.seatY - 0.02, 0, dark, chair); B(0.46, 0.62, 0.035, 0, RR.seatY + 0.31, 0.26, dark, chair);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(0.03, RR.seatY - 0.04, 0.03, sx * 0.18, (RR.seatY - 0.04) / 2, sz * 0.18, dark, chair);
    sg.seats.push(S);
  }
  // a puska (saját példány, saját anyagokkal a levágáshoz)
  const gun = makeItemMesh('shotgun'); gun.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.clippingPlanes = []; sg.gunMats.push(o.material); } });
  gun.visible = false; scene.add(gun); sg.gun = gun;
  const stub = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.004, 6, 14), new THREE.MeshPhongMaterial({ color: 0xd8d8d8, shininess: 140 })); stub.visible = false; gun.add(stub); sg.stub = stub;
  // a betekintett töltény (csak nálad látszik) a puska fölött
  sg.peekMesh = [makeShell(true), makeShell(false)]; for (const m of sg.peekMesh) { m.visible = false; m.scale.setScalar(1.6); scene.add(m); }
  // árnyalak a puskával (a saját piros gomb megnyomásakor mögötted jelenik meg)
  const blk = new THREE.MeshBasicMaterial({ color: 0x030303, transparent: true, opacity: 0.95 });
  const sh = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.17, 1.7, 8), blk); body.position.y = 0.95; sh.add(body);
  const hd = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), blk); hd.scale.set(0.85, 1.25, 0.9); hd.position.y = 2.0; sh.add(hd);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff2a1a, fog: false })); e.position.set(s * 0.05, 2.03, 0.12); sh.add(e); const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 1, 6), blk); sh.add(arm); (sh.userData.arms || (sh.userData.arms = [])).push(arm); }
  const sgun = makeItemMesh('shotgun'); sh.add(sgun); sh.userData.gun = sgun;
  sh.visible = false; scene.add(sh); sg.shadow = sh;
  renderer.localClippingEnabled = true;
}
// (v65) az árnyalak a játékos háta mögött áll, és a puska csöve MINDIG a játékos fejére néz; a két karja fogja a puskát
function sgShadowAim(seat) {
  const sh = sg.shadow, G_ = sh.userData.gun; sgLocal(seat, 0, 0, SG.seatD + 0.72, sh.position); sh.rotation.y = sgSeatAng(seat) + Math.PI; sh.updateMatrixWorld(true);
  const hp = new THREE.Vector3(); if (!targetHeadPos(game.players[seat], hp) || Math.hypot(hp.x - sh.position.x, hp.z - sh.position.z) > 1.6) sgLocal(seat, 0, 1.05, SG.seatD, hp);
  sh.worldToLocal(hp); G_.position.set(0.1, 1.72, -0.06);
  G_.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(G_.position, hp, _YAX)); G_.updateMatrix();
  const to = [SG_FOREND.clone().setY(0.0), new THREE.Vector3(0, -0.03, 0.02)];
  sh.userData.arms.forEach((a, i) => { const s = i ? 0.15 : -0.15, A = new THREE.Vector3(s, 1.68, 0.02), B = to[i].applyMatrix4(G_.matrix), d = B.clone().sub(A), L_ = d.length(); a.position.copy(A).addScaledVector(d, 0.5); a.scale.y = L_; a.quaternion.setFromUnitVectors(_YAX, d.divideScalar(Math.max(1e-3, L_))); });
  sh.updateMatrixWorld(true);
}
function sgReset() {
  sg.st = 'init'; sg.t = 0.3; sg.h = null; sg.n = 0; sg.lv = []; sg.it = []; sg.nl = sg.nb = sg.left = 0; sg.saw = 0; sg.ban = null; sg.seq = []; sg.again = false; sg.round = 0;
  sg.peek = -1; sg.fired = -1; sg.hold = null; sg.aim = null; sg.busyN = 0; sg.spinV = 14;
  for (const S of sg.seats) for (let k = 0; k < SG.SLOTS; k++) { if (S.items[k]) { S.items[k].parent && S.items[k].parent.remove(S.items[k]); S.items[k] = null; } S.codes[k] = 0; }
}
function sgSit(i) {
  sgSeatHead(i, _v1);
  teleportTo(_v1, sgSeatAng(i));
  game.mine = true; game.hideT = 0; game.frozenAt = null; game.hp = PVP_HP;
  if (me.form !== 0) setForm(0);
  game.seat = rig.position.clone(); game.seatAdj = true; game.seatSnap = true; game.seatHead = _v1.clone();
  for (const h of hands) h.touching = false;
}
const sgIdx = id => game.players.indexOf(id);
function sgAddItems(idx, n) { const a = sg.it[idx]; if (!a) return; for (let k = 0; k < SG.SLOTS && n > 0; k++) if (!a[k]) { a[k] = 1 + Math.floor(Math.random() * 4); n--; } }
function sgNewRound(first) {
  const alive = game.alive;
  if (!first) for (const id of alive) sgAddItems(sgIdx(id), 1);       // túlélt kör: +1 item
  const total = 3 + Math.floor(Math.random() * 7);
  const nl = Math.max(1, Math.min(total - 1, Math.round(total * (0.3 + Math.random() * 0.4))));
  sg.seq = []; for (let i = 0; i < total; i++) sg.seq.push(i < nl); for (let i = total - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [sg.seq[i], sg.seq[j]] = [sg.seq[j], sg.seq[i]]; }
  sg.nl = nl; sg.nb = total - nl; sg.left = total; sg.round++;
  for (const id of alive) sgAddItems(sgIdx(id), 3);                     // kör eleje: +3 item
  sg.saw = 0; sg.st = 'open'; sg.t = 1.3; game.sendT = 0;
}
function sgAuth(dt) {
  sg.t -= dt;
  const alive = game.alive.filter(id => game.players.includes(id));
  if (!alive.length) return;
  const set = (st, t) => { sg.st = st; sg.t = t; game.sendT = 0; };
  const give = () => {
    let c = alive.filter(id => id !== sg.ban); if (!c.length) c = alive;
    sg.h = c[Math.floor(Math.random() * c.length)]; sg.ban = null; sg.saw = 0; sg.n++; set('slide', 0.8);
  };
  switch (sg.st) {
    case 'init': if (sg.t <= 0) { sg.lv = game.players.map(() => SG.LIVES); sg.it = game.players.map(() => [0, 0, 0, 0, 0]); sgNewRound(true); } break;
    case 'open': if (sg.t <= 0) set('show', 5); break;
    case 'show': if (sg.t <= 0) set('close', 1.3); break;
    case 'close': if (sg.t <= 0) set('rise', 1.4); break;
    case 'rise': if (sg.t <= 0) { sg.spinV = 14; set('spin', 2.4); } break;
    case 'spin': if (sg.t <= 0) give(); break;
    case 'slide': if (sg.t <= 0) set('turn', SG.TURN_T); break;
    case 'turn':
      if (!alive.includes(sg.h)) { sg.spinV = 14; set('spin', 2.4); }
      else if (sg.t <= 0) sgFire(sg.h, sg.h, true);                      // lejárt az idő: az árnyék lő rád
      break;
    case 'fire':
      if (sg.t <= 0) {
        if (sg.left <= 0) sgNewRound(false);
        else if (sg.again && alive.includes(sg.h)) set('turn', SG.TURN_T);
        else { sg.spinV = 14; set('spin', 2.4); }
      }
      break;
  }
}
function sgFire(by, tg, self) {
  if (!sg.seq.length) return;
  const live = sg.seq.shift(); sg.left = sg.seq.length; if (live) sg.nl--; else sg.nb--;
  const dmg = live ? (sg.saw ? 2 : 1) : 0, ti = sgIdx(tg);
  if (live && ti >= 0) sg.lv[ti] = Math.max(0, (sg.lv[ti] | 0) - dmg);
  sg.again = !!self && !live;
  if (!live && sg.saw && !sg.again) sg.ban = by;                        // levágott csővel vak töltény: a következő körben nem kaphatod meg
  emit({ e: 'srShot', by, tg, live: live ? 1 : 0, dmg, self: self ? 1 : 0, lv: ti >= 0 ? sg.lv[ti] : 0, saw: sg.saw });
  sg.st = 'fire'; sg.t = live ? 3.2 : 2.0; game.sendT = 0;
}
// host: a soros játékos kérése (lövés / gomb / item)
function onSGAct(ev) {
  if (!isAuth() || game.mode !== 'rr' || game.sub !== 'sg' || sg.st !== 'turn' || ev.from !== sg.h) return;
  if (ev.a === 'shoot') { if (typeof ev.tg === 'string' && game.alive.includes(ev.tg) && ev.tg !== ev.from) sgFire(ev.from, ev.tg, false); return; }
  if (ev.a === 'self') { sgFire(ev.from, ev.from, true); return; }
  if (ev.a === 'busy') { if (sg.busyAt !== sg.n) { sg.busyAt = sg.n; sg.busyN = 0; } if (sg.busyN++ < 14) { sg.t = Math.max(sg.t, 8); game.sendT = 0; } return; }   // (v65) épp használ valamit: ne járjon le közben az ideje
  if (ev.a === 'use') {
    const me_ = sgIdx(ev.from), o = ev.o | 0, s = ev.s | 0, n = game.players.length;
    if (!sg.it[o] || !sg.it[o][s]) return;
    const near = o === me_ || (n > 1 && (Math.abs(o - me_) === 1 || Math.abs(o - me_) === n - 1));
    if (!near) return;
    const code = sg.it[o][s]; sg.it[o][s] = 0;
    const out = { e: 'sgUse', by: ev.from, o, s, code };
    if (code === 1) { const k = Math.min(2, sg.seq.length), ej = sg.seq.splice(0, k); for (const l of ej) { if (l) sg.nl--; else sg.nb--; } sg.left = sg.seq.length; out.ej = ej.map(l => l ? 1 : 0); if (sg.left <= 0) { sg.again = false; sg.st = 'fire'; sg.t = 1.8; } }
    else if (code === 2) { if (sg.saw) { sg.it[o][s] = code; return; } sg.saw = 1; }
    else if (code === 3) { out.pk = sg.seq.length ? (sg.seq[0] ? 1 : 0) : -1; }
    else if (code === 4) { sg.lv[me_] = Math.min(SG.LIVES, (sg.lv[me_] | 0) + 1); }
    emit(out); game.sendT = 0;
  }
}
function sgState() { return [sg.st, sg.h, Math.round(sg.t * 10) / 10, sg.n, sg.lv, sg.it, sg.nl, sg.nb, sg.left, sg.saw, sg.ban]; }
function sgApply(a) {
  if (!Array.isArray(a)) return;
  const [st, h, t, n, lv, it, nl, nb, left, saw, ban] = a;
  if (st === 'spin' && sg.st !== 'spin') sg.spinV = 14;
  sg.st = st; sg.h = h; sg.t = +t || 0; sg.n = n | 0; sg.lv = Array.isArray(lv) ? lv : []; sg.it = Array.isArray(it) ? it : []; sg.nl = nl | 0; sg.nb = nb | 0; sg.left = left | 0; sg.saw = saw | 0; sg.ban = ban || null;
}
// ---- mindenkinél: események ----
function onSGShot(ev) {
  const gun = sg.gun; gun.updateMatrixWorld(true);
  const mz = _ia.set(0, 0.02, -(ev.saw ? ITEM_LEN.shotgun * 0.62 : ITEM_LEN.shotgun)).applyMatrix4(gun.matrixWorld).clone(), d = _ib.set(0, 0, -1).applyQuaternion(gun.quaternion).clone();
  const bySeat = sgIdx(ev.by);
  let src = mz;
  if (ev.self && bySeat >= 0) {            // az árnyalak lő a gomb megnyomója mögül
    sg.shadowT = 2.2; sg.shadowSeat = bySeat;
    sg.shadow.visible = true; sgShadowAim(bySeat);
    const sd = sg.shadow.userData.gun; sd.updateMatrixWorld(true);
    const so = sd.localToWorld(new THREE.Vector3(0, 0.02, -ITEM_LEN.shotgun)), sdir = new THREE.Vector3(0, 0, -1).applyQuaternion(sd.getWorldQuaternion(new THREE.Quaternion()));
    src = so;
    if (ev.live) { fxFlash(so, 0xffb050, 9, 1.4, 0.14); muzzleFx(so, sdir, true); if (!playSound('sgShot', so, 2.8)) beep(90, 0.3, 0.16, 'sawtooth'); }
  } else if (ev.live) { fxFlash(mz, 0xffb050, 11, 1.4, 0.14); muzzleFx(mz, d, true); if (!playSound('sgShot', mz, 2.8)) { beep(90, 0.3, 0.16, 'sawtooth'); beep(50, 0.5, 0.14, 'square'); } }
  if (!ev.live) { beep(2200, 0.02, 0.09, 'square'); beep(1100, 0.05, 0.06, 'square'); sgEject(false, mz); return; }
  sgEject(true, mz);
  const hp = new THREE.Vector3();
  if (targetHeadPos(ev.tg, hp)) { bloodBurst(hp, 80, 3.5); _ic.subVectors(hp, src).normalize(); bloodJet(hp, _ic, 60, 3.5, 0.4); }
  const av = targetAvatar(ev.tg);
  if (ev.tg === myIdOr()) { me.flash = 1; for (const h of hands) haptic(h, 1, 300); if (ev.lv <= 0) { if (!me.dead) dieMe('s'); return; } }
  if (av && ev.lv > 0) {
    // szétrobban, a csontváz a széken marad, visszanő rá a hús
    av.root.updateMatrixWorld(true);
    const pieces = av.explode(false); _gc.copy(hp); _gc.y -= 0.35; spawnGore(pieces, _gc, 'tear', null);
    for (let i = 0; i < 5; i++) fleshBits(_gc.clone().add(_ic.set(Math.random() - 0.5, Math.random() * 0.4, Math.random() - 0.5).multiplyScalar(0.3)), _ic.clone().normalize(), 5);
    av.fullRegrow(5200);
    if (ev.tg === myIdOr() && myFPAvatar && myFPAvatar !== av) myFPAvatar.fullRegrow(5200);
    for (const part of ['armL', 'armR', 'head']) setTimeout(() => regens.push({ av, part, t: 0, ft: 0 }), 2900);
  }
}
function sgEject(live, p, side, rif) {   // a kilőtt / kidobott hüvely kirepül a puska oldalán (mindenhol: rulett + sima puska)
  const m = rif ? E8.makeCase() : makeShell(live); m.position.copy(p); scene.add(m);      // (v70) a vadászpuskából rézhüvely repül ki
  const v = side ? side.clone().multiplyScalar(1.4 + Math.random() * 0.8).add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 1.3 + Math.random() * 0.8, (Math.random() - 0.5) * 0.4)) : new THREE.Vector3((Math.random() - 0.5) * 1.5, 1.6 + Math.random(), (Math.random() - 0.5) * 1.5);
  sg.ejects.push({ m, v, av: new THREE.Vector3(Math.random() * 14, Math.random() * 14, Math.random() * 14), t: 0 });
  if (sg.ejects.length > 30) { const o = sg.ejects.shift(); scene.remove(o.m); }
  setTimeout(() => playSound(rif ? 'caseB' : 'caseP', m.position, 0.5), 480 + Math.random() * 160);
}
function updateEjects(dt) {
  for (let i = sg.ejects.length - 1; i >= 0; i--) {
    const e = sg.ejects[i]; e.t += dt; e.v.y -= 9.8 * dt; e.m.position.addScaledVector(e.v, dt); e.m.rotation.x += e.av.x * dt; e.m.rotation.y += e.av.y * dt;
    let fl = 0; if (e.v.y < 0) { const p = e.m.position; for (const b of nearColliders(collidersAt(p), p, 0.6)) if (p.x >= b.min.x && p.x <= b.max.x && p.z >= b.min.z && p.z <= b.max.z && b.max.y <= p.y + 0.03 && b.max.y > fl) fl = b.max.y; if (Math.hypot(p.x - RR.x, p.z - RR.z) < (game.sub === 'sg' ? SG.half * 1.3 : RR.R) && p.y > RR.top - 0.02) fl = Math.max(fl, RR.top); }
    if (e.m.position.y < fl + 0.012) { e.m.position.y = fl + 0.012; e.v.multiplyScalar(0.3); e.v.y = Math.abs(e.v.y) * 0.4; e.av.multiplyScalar(0.5); }
    if (e.t > 12) { scene.remove(e.m); sg.ejects.splice(i, 1); }
  }
}
function gunEject(it) {   // sima puska: pumpáláskor a kilőtt hüvely kirepül jobbra
  if (!it.spent) return; it.spent = false; it.m.updateMatrixWorld(true);
  sgEject(true, it.m.localToWorld(new THREE.Vector3(0.03, 0.035, -0.02)), new THREE.Vector3(1, 0, 0).applyQuaternion(it.m.quaternion), it.k === 'rifle');
}
function onSGUse(ev) {
  const S = sg.seats[ev.o]; if (S && S.items[ev.s]) { const p = S.items[ev.s].getWorldPosition(new THREE.Vector3()); sparkBurst(p, 6, null, 1.2, 1, 0.3, 0.6); }
  const who = nameOf(ev.by); if (!isAuth() && sg.it[ev.o]) sg.it[ev.o][ev.s] = 0;
  if (ev.code === 2 && sg.gun) dropBarrel();
  if (ev.code === 1) { beep(300, 0.08, 0.05, 'square'); setTimeout(() => beep(260, 0.08, 0.05, 'square'), 350); if (Array.isArray(ev.ej)) ev.ej.forEach((l, k) => setTimeout(() => { sg.gun.updateMatrixWorld(true); sgEject(!!l, sg.gun.localToWorld(new THREE.Vector3(0.03, 0.02, -0.2))); }, 250 + k * 450)); sgToast(who + ': SÖR' + (Array.isArray(ev.ej) ? ' - KIDOBOTT: ' + ev.ej.map(l => l ? 'ÉLES' : 'VAK').join(', ') : '')); }
  else if (ev.code === 2) { sg.sawCut = 1.2; sgToast(who + ': LEVÁGTA A CSÖVET (DUPLA SEBZÉS)'); }
  else if (ev.code === 3) { beep(900, 0.05, 0.04, 'sine'); sgToast(who + ': NAGYÍTÓ'); if (ev.by === myIdOr() && ev.pk >= 0) { sg.peek = ev.pk; sg.peekT = 4; } }
  else if (ev.code === 4) { beep(200, 0.3, 0.04, 'sine'); sgToast(who + ': CIGI (+1 ÉLET)'); }
}
let sgToastTxt = '', sgToastT = 0;
function sgToast(t) { sgToastTxt = t; sgToastT = 3.5; }
// ---- mindenkinél: látvány, megfogás, lövés, itemek ----
const _sq = new THREE.Quaternion(), _sp2 = new THREE.Vector3(), _sp3 = new THREE.Vector3();
function sgHide() {
  if (sg.selRing) sg.selRing.visible = sg.selLab.visible = false;
  if (sg.g) sg.g.visible = false; if (sg.gun) sg.gun.visible = false; if (sg.shadow) sg.shadow.visible = false;
  if (sg.peekMesh) for (const m of sg.peekMesh) m.visible = false;
  sg.hold = null;
}
function updateSG(dt) {
  if (!sg.g) return;
  if (!isAuth()) sg.t -= dt;
  sg.g.visible = true; for (const o of rrEnv.round) o.visible = false;
  // a klasszikus rulett mezői (a PC-s X / bal klikk / HUD miatt)
  rr.h = sg.h; rr.st = sg.st === 'turn' ? 'turn' : sg.st === 'fire' ? 'after' : 'spin';
  const T = RR.top, gun = sg.gun; gun.visible = true;
  if (!sg.prep) { const a = targetAvatar(myIdOr()) || myFPAvatar; if (a && a.growPrep) { sg.prep = true; a.growPrep(o => { (renderer.compileAsync || renderer.compile).call(renderer, o, camera, scene); }); } }      // (v73) a hús anyaga előre elkészül
  // csapóajtó + lift
  const st = sg.st, k = st === 'open' || st === 'rise' ? 1 - Math.max(0, sg.t) / (st === 'open' ? 1.3 : 1.4) : st === 'close' ? Math.max(0, sg.t) / 1.3 : st === 'show' ? 1 : 0;
  const doorOpen = st === 'open' || st === 'show' || st === 'close' || (st === 'rise' && k < 0.85);
  const da = doorOpen ? Math.min(1, (st === 'open' ? k * 1.6 : st === 'close' ? k * 1.6 : st === 'rise' ? Math.min(1, (0.85 - k) * 6) : 1)) : 0;
  for (const d of sg.door) d.piv.rotation.z = d.s * da * 1.7;
  const liftY = T - 0.36 + 0.36 * (st === 'show' ? 1 : st === 'open' || st === 'close' || st === 'rise' ? Math.max(0, Math.min(1, (k - 0.2) / 0.8)) : 1);
  sg.lift.position.set(RR.x, liftY + (st === 'show' || st === 'open' || st === 'close' ? 0.0 : 0), RR.z);
  // töltények a tálcán (csak megmutatáskor): elöl a pirosak, aztán a kékek (a sorrend titok)
  const showShells = st === 'open' || st === 'show' || st === 'close';
  sg.tray2.visible = showShells; sg.tray2.position.set(0, 0, 0.09);
  for (let i = 0; i < sg.trayShells.length; i++) {
    const sl = sg.trayShells[i], tot = sg.nl + sg.nb, on = showShells && i < tot; sl.visible = on;
    if (on) { const live = i < sg.nl; sl.children[0].material.color.setHex(live ? 0xb01818 : 0x1a46b8); sl.position.x = -(tot - 1) * 0.028 / 2 + i * 0.028; sl.rotation.y = performance.now() * 0.0015 + i; }
  }
  // élet csíkok, gombok, itemek a keretekben
  const now = performance.now();
  for (let i = 0; i < SG.N; i++) {
    const S = sg.seats[i], playing = i < game.players.length, lv = playing ? (sg.lv[i] | 0) : 0, aliveP = playing && game.alive.includes(game.players[i]);
    S.bars.forEach((b, j) => { b.material = j < lv ? (lv === 1 ? sg.barMats.low : sg.barMats.on) : sg.barMats.off; b.visible = playing && (lv !== 1 || j > 0 || Math.sin(now * 0.012) > -0.3); });
    S.btnCap.position.y = 0.024 - (S.btnT > 0 ? 0.012 : 0); if (S.btnT > 0) S.btnT -= dt;
    const codes = playing && aliveP ? (sg.it[i] || []) : [];
    for (let s = 0; s < SG.SLOTS; s++) {
      const c = codes[s] | 0;
      if (S.codes[s] !== c) {
        if (S.items[s]) { S.items[s].parent && S.items[s].parent.remove(S.items[s]); S.items[s] = null; }
        if (c) { const m = makeSGItem(c); sgSlotPos(i, s, m.position); m.rotation.y = sgSeatAng(i) + (s - 2) * 0.15; sg.g.add(m); S.items[s] = m; }
        S.codes[s] = c;
      }
    }
  }
  // árnyalak
  if (sg.shadowT > 0) {
    sg.shadowT -= dt; const sh = sg.shadow; sh.visible = sg.shadowSeat >= 0;
    if (sh.visible) { sgShadowAim(sg.shadowSeat); const f = Math.min(1, (2.2 - sg.shadowT) * 4) * Math.min(1, sg.shadowT * 3); sh.children[0].material.opacity = 0.95 * f; }
  } else sg.shadow.visible = false;
  // levágott cső (vágási sík) + vissza nő
  if (sg.sawCut > 0) { sg.sawCut -= dt; if (Math.random() < 0.6) { gun.updateMatrixWorld(true); sparkBurst(gun.localToWorld(_sp2.set(0, 0.02, -ITEM_LEN.shotgun * 0.62)), 3, null, 2, 1, 0.3, 1); } if (Math.random() < 0.2) beep(1400 + Math.random() * 600, 0.03, 0.02, 'sawtooth'); }
  const cutL = ITEM_LEN.shotgun * (sg.saw ? 0.62 : 1.2);
  // a puska helye
  const seat = sgIdx(sg.h), mineTurn = sg.h === myIdOr() && !me.dead && game.seat && st === 'turn';
  if (!mineTurn) { sg.hold = null; rr.hold = null; }
  // (v65) VR: a tárgyak megfogása (markolat) és használata kézzel
  updateVRItems(dt, mineTurn, h => {
    const t = sgItemNear(h.vis, 0.11), c = t && sg.seats[t.o].codes[t.s]; if (!c) return;
    if (c === 2 && sg.saw) { haptic(h, 0.2, 30); beep(200, 0.05, 0.04); return; }
    vrTake(h, c, 1 + t.o * SG.SLOTS + t.s, t.o, t.s); emit({ e: 'sgAct', a: 'busy' });
  });
  if (st === 'open' || st === 'show' || st === 'close') { gun.position.set(RR.x - 0.02, liftY + 0.03, RR.z - 0.06); gun.quaternion.setFromAxisAngle(_YAX, Math.PI / 2); gun.rotateZ(Math.PI / 2); }
  else if (st === 'rise') { gun.position.set(RR.x, Math.max(liftY, T - 0.3) + 0.03, RR.z); gun.quaternion.setFromAxisAngle(_YAX, Math.PI / 2); gun.rotateZ(Math.PI / 2); sg.spin = Math.PI / 2; }
  else if (st === 'spin' || seat < 0) {
    sg.spinV = Math.max(2.5, sg.spinV * Math.exp(-0.5 * dt)); sg.spin += sg.spinV * dt;
    gun.position.set(RR.x, T + 0.03, RR.z); gun.quaternion.setFromAxisAngle(_YAX, sg.spin); gun.rotateZ(Math.PI / 2); sg.from.copy(gun.position);
  } else {
    const spot = sgLocal(seat, 0, T + 0.03, 0.32, _sp3), faceA = sgSeatAng(seat) + Math.PI / 2;
    if (st === 'slide') { const e = 1 - Math.pow(1 - (1 - Math.max(0, sg.t) / 0.8), 3); gun.position.lerpVectors(sg.from, spot, e); gun.quaternion.setFromAxisAngle(_YAX, sg.spin + (faceA - sg.spin) * e); gun.rotateZ(Math.PI / 2); }
    else {
      if (mineTurn) sgMyTurn(dt, spot);
      let placed = false;
      if (sg.h === myIdOr() && sg.hold) placed = true;
      else { const r = net.remotes.get(sg.h); if (r && !r.d && r.rv) { const hp = r.rv === 1 ? r.l : r.r, hq = r.rvq || (r.rv === 1 ? r.lq : r.rq); if (hp && hq) { gun.position.copy(hp); gun.quaternion.copy(hq); placed = true; } } }
      if (!placed) { gun.position.copy(spot); gun.quaternion.setFromAxisAngle(_YAX, faceA); gun.rotateZ(Math.PI / 2); }
    }
  }
  gun.updateMatrixWorld(true);
  // vágási sík: a cső eleje eltűnik (levágva)
  const pn = _sp2.set(0, 0, 1).applyQuaternion(gun.quaternion).normalize(), pp = gun.localToWorld(_ic.set(0, 0, -cutL));
  sg.clip.setFromNormalAndCoplanarPoint(pn, pp);
  for (const m of sg.gunMats) m.clippingPlanes = sg.saw ? [sg.clip] : [];
  sg.stub.visible = !!sg.saw; sg.stub.position.set(0, 0.02, -cutL + 0.002);
  // nagyító: a csőben lévő töltény a puska fölött (csak nálad)
  if (sg.peekT > 0) sg.peekT -= dt;
  const pk = sg.peekT > 0 && sg.peek >= 0 && sg.h === myIdOr();
  sg.peekMesh[0].visible = pk && sg.peek === 1; sg.peekMesh[1].visible = pk && sg.peek === 0;
  if (pk) { const m = sg.peekMesh[sg.peek === 1 ? 0 : 1]; m.position.copy(gun.position).y += 0.16 + Math.sin(now * 0.004) * 0.01; m.rotation.y += dt * 2; }
  if (sgToastT > 0) sgToastT -= dt;
  sgPCMarker();
}
// a soros játékos (te): puska megfogása, célzás, lövés; piros gomb; itemek (érintés + ravasz, PC: E a célkereszttel / 1-5)
function sgMyTurn(dt, spot) {
  const gun = sg.gun, me_ = myIdOr(), mi = sgIdx(me_);
  if (desk.on) sg.hold = desk.gun ? handBySide('right') : null;
  else if (sg.hold && !sg.hold.gripBtn) sg.hold = null;
  if (!sg.hold && !desk.on) for (const h of hands) { if (!h.active || !h.gripBtn || armGone(h) || h.busy) continue; if (h.vis.distanceTo(spot) < 0.22) { sg.hold = h; haptic(h, 0.6, 50); beep(400, 0.04, 0.04, 'square'); break; } }
  rr.hold = sg.hold; sg.aim = null;
  if (sg.hold) {
    gun.position.copy(sg.hold.vis);
    if (desk.on) {
      const hd = getHead(new THREE.Vector3()), dir = camera.getWorldDirection(new THREE.Vector3());
      const tg = rrAimTarget(hd.clone().addScaledVector(dir, 0.3), dir.clone()), pt = new THREE.Vector3();
      if (!(tg && tg !== me_ && targetHeadPos(tg, pt))) pt.copy(hd).addScaledVector(dir, 6);
      gun.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), pt.sub(gun.position).normalize());
    } else sg.hold.ray.getWorldQuaternion(gun.quaternion);
    gun.updateMatrixWorld(true);
    const o = gun.localToWorld(new THREE.Vector3(0, 0.02, -0.3)), d = new THREE.Vector3(0, 0, -1).applyQuaternion(gun.quaternion);
    const a = rrAimTarget(o, d); sg.aim = a && a !== me_ ? a : null;
    if (sg.hold.trigDown && sg.fired !== sg.n * 100 + sg.left) {
      if (sg.aim) { sg.fired = sg.n * 100 + sg.left; emit({ e: 'sgAct', a: 'shoot', tg: sg.aim }); }
      else haptic(sg.hold, 0.15, 25);
    }
  }
  // VR: piros gomb (megérinted) -> az árnyék rád lő
  if (!desk.on) { sgButtonPos(mi, _sp2); for (const h of hands) if (h.active && !armGone(h) && !h.busy && !vrH.mouth && h !== sg.hold && h.vis.distanceTo(_sp2) < 0.07) { sgPressButton(); break; } }
}
function sgItemNear(p, maxD) {
  const mi = sgIdx(myIdOr()), n = game.players.length; let best = null, bd = maxD;
  for (let o = 0; o < Math.min(n, SG.N); o++) {
    if (!(o === mi || Math.abs(o - mi) === 1 || Math.abs(o - mi) === n - 1)) continue;
    const S = sg.seats[o];
    for (let s = 0; s < SG.SLOTS; s++) { if (!S.items[s]) continue; const d = S.items[s].getWorldPosition(_sp2).distanceTo(p); if (d < bd) { bd = d; best = { o, s }; } }
  }
  return best;
}
function sgUse(o, s) {   // PC: a kéz megfogja és használja (animáció), a végén hat
  if (sg.st !== 'turn' || sg.h !== myIdOr() || game.sub !== 'sg') return false;
  const code = sg.seats[o] && sg.seats[o].codes[s]; if (!code) return false;
  return sgPCUse(o, s, code);
}
function sgPressButton() {
  if (sg.st !== 'turn' || sg.h !== myIdOr() || sg.fired === sg.n * 100 + sg.left) return false;
  if (desk.on) { if (pcA.on) return false; desk.gun = false; return pcPlay('btn', sgButtonPos(sgIdx(myIdOr()), new THREE.Vector3()), sgPushButton, { valid: sgMyTurnPC }); }
  return sgPushButton();
}
function sgPushButton() {
  if (sg.st !== 'turn' || sg.h !== myIdOr() || sg.fired === sg.n * 100 + sg.left) return false;
  sg.fired = sg.n * 100 + sg.left; const S = sg.seats[sgIdx(myIdOr())]; if (S) S.btnT = 0.4;
  beep(180, 0.08, 0.06, 'square'); emit({ e: 'sgAct', a: 'self' }); return true;
}
// PC (v63): nyilak (balra / jobbra) = váltás az itemek között (a sajátjaid, aztán a szomszédokéi), bal klikk = aktiválás,
//  X = a SAJÁT piros gombod, F = a puska felvétele / letétele (bal klikk = lövés)
function sgMyTurnPC() { return game.mode === 'rr' && game.sub === 'sg' && game.ph === 'play' && sg.h === myIdOr() && sg.st === 'turn' && !me.dead; }
function sgPCList() {
  const mi = sgIdx(myIdOr()), n = Math.min(game.players.length, SG.N), out = [];
  if (mi < 0) return out;
  const order = [mi]; if (n > 1) { order.push((mi + 1) % n); if (n > 2) order.push((mi - 1 + n) % n); }
  for (const o of order) for (let s = 0; s < SG.SLOTS; s++) if (sg.seats[o] && sg.seats[o].codes[s]) out.push({ o, s });
  return out;
}
function sgDeskX() {
  if (!(game.mode === 'rr' && game.sub === 'sg' && game.ph === 'play')) return false;
  if (sgMyTurnPC()) sgPressButton(); else beep(200, 0.04, 0.03);
  return true;
}
function sgDeskF() {
  if (!sgMyTurnPC()) return false;
  if (pcA.on) return true;
  if (!desk.gun) { pcPlay('gun', sg.gun.position.clone(), () => { desk.gun = true; desk.self = false; beep(400, 0.05, 0.05, 'square'); }, { valid: sgMyTurnPC }); return true; }
  desk.gun = false; desk.self = false;
  beep(desk.gun ? 400 : 250, 0.05, 0.05, 'square'); return true;
}
function sgDeskKey(k) {
  if (!(game.mode === 'rr' && game.sub === 'sg' && game.ph === 'play' && sgIdx(myIdOr()) >= 0)) return false;
  if (k !== 'arrowleft' && k !== 'arrowright') return false;
  if (pcA.on) return true;
  const L_ = sgPCList(); if (!L_.length) { beep(200, 0.04, 0.03); return true; }
  sg.pcSel = ((sg.pcSel | 0) + (k === 'arrowright' ? 1 : -1) + L_.length) % L_.length; desk.gun = false;
  beep(560, 0.03, 0.03, 'triangle'); return true;
}
function sgMouse() {
  if (!(game.mode === 'rr' && game.sub === 'sg' && game.ph === 'play') || desk.gun) return false;
  if (!sgMyTurnPC() || pcA.on) return sgIdx(myIdOr()) >= 0;
  const L_ = sgPCList(), it = L_[Math.min(L_.length - 1, sg.pcSel | 0)];
  if (it) sgUse(it.o, it.s, null); else beep(200, 0.04, 0.03);
  return true;
}
function sgPCMarker() {   // a kiválasztott item: zöld gyűrű alatta + felirat fölötte (csak nálad, PC-n)
  if (!sg.selRing) {
    sg.selRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.006, 6, 28), new THREE.MeshBasicMaterial({ color: 0x46ff7a, fog: false })); sg.selRing.rotation.x = Math.PI / 2; scene.add(sg.selRing);
    sg.selLab = lbTextSprite(0.2, 0.05); scene.add(sg.selLab);
  }
  const on = desk.on && game.mode === 'rr' && game.sub === 'sg' && game.ph === 'play' && sgIdx(myIdOr()) >= 0 && !desk.gun && !pcA.on;
  const L_ = on ? sgPCList() : [];
  if (L_.length) sg.pcSel = Math.min(L_.length - 1, sg.pcSel | 0);
  const it = L_[sg.pcSel | 0], m = it && sg.seats[it.o].items[it.s];
  sg.selRing.visible = sg.selLab.visible = !!m;
  if (!m) return;
  m.getWorldPosition(sg.selRing.position); sg.selRing.position.y = RR.top + 0.008; sg.selRing.scale.setScalar(1 + 0.08 * Math.sin(performance.now() * 0.008));
  sg.selLab.position.copy(sg.selRing.position); sg.selLab.position.y += 0.2;
  const mine = it.o === sgIdx(myIdOr());
  lbSpriteText(sg.selLab, SG_ITN[sg.seats[it.o].codes[it.s]] + (mine ? '' : ' (' + nameOf(game.players[it.o]) + ')'), mine ? '#46ff7a' : '#ffb43d');
}
function sgHudText() {
  const me_ = myIdOr(), mi = sgIdx(me_), vh = vrHint(); if (vh) return vh;
  if (sgToastT > 0 && sgToastTxt) return sgToastTxt;
  if (!game.alive.includes(me_)) return 'UTOLSÓ TÖLTÉNY';
  const lv = 'ÉLET: ' + (sg.lv[mi] | 0) + '  ';
  if (sg.st === 'open' || sg.st === 'show' || sg.st === 'close') return 'TÖLTÉNYEK: ' + sg.nl + ' ÉLES (PIROS), ' + sg.nb + ' VAK (KÉK)';
  if (sg.st === 'rise' || sg.st === 'init') return 'BETÖLTÉS...';
  if (sg.st === 'spin' || sg.st === 'slide') return lv + 'PÖRÖG A PUSKA... (' + sg.left + ' TÖLTÉNY)';
  if (sg.h === me_ && sg.st === 'turn') {
    const pk = sg.peekT > 0 && sg.peek >= 0 ? (sg.peek ? ' [A CSŐBEN: ÉLES!]' : ' [A CSŐBEN: VAK]') : '';
    return lv + (desk.on ? (sg.hold ? (sg.aim ? 'LŐJ! (BAL KLIKK) ' : 'CÉLOZZ VALAKIRE! ') : '←→ ITEM, BAL KLIKK: HASZNÁL, F: PUSKA, X: PIROS GOMB ') : (sg.hold ? (sg.aim ? 'LŐJ! (RAVASZ) ' : 'CÉLOZZ VALAKIRE! ') : 'MARKOLAT: PUSKA VAGY ITEM / PIROS GOMB ')) + Math.max(0, Math.ceil(sg.t)) + pk;
  }
  return lv + 'MOST: ' + nameOf(sg.h) + ' (' + sg.left + ' TÖLTÉNY)';
}

// ============================================================
//  (v62) BLÖFF (kártyás hazudós mód) a kerek asztalnál, max 6 fő.
//  Mindenki 7 véletlen lapot kap (csak a sajátját látja). A játék kiírja, mit kell lerakni (pl. "3 GAMA").
//  Körbe megy: aki jön, lefordítva lerak 1-4 lapot, VAGY előtte megnyomja a piros gombját: ekkor a játék felmutatja,
//  mit rakott le az előző játékos. Ha hazudott: az előző lő magára a revolverével; ha nem: a gombnyomó.
//  Kör végén mindenki visszakap annyi lapot, amennyi hiányzik a 7-ből.
//  Lapok: GAMA, TŰZ, KACSA, KENYÉR (sima), SZÖRNY (bármit pótol, de csak 1 db számít), FEGYVER (ritka: magában is elég mindenre).
// ============================================================
const LB = { N: 6, HAND: 7, TURN_T: 35, SHOOT_T: 10, REVEAL_T: 3.5, AFTER_T: 2.6, CW: 0.063, CH: 0.088 };
const LB_NAME = ['GAMA', 'TŰZ', 'KACSA', 'KENYÉR', 'SZÖRNY', 'FEGYVER'];
const LB_COL = ['#46ff7a', '#ff7a2a', '#ffd84a', '#d8a060', '#c04aff', '#ff3a3a'];
const lb = { st: 'idle', t: 0, h: null, req: [1, 0], hands: [], pile: 0, last: null, rev: [], sh: null, caller: null, lied: 0, round: 0, show: null,
  built: false, g: null, pileMeshes: [], revs: [], btns: [], sign: null, signTxt: '', fan: null, fanCards: [], sel: new Set(), cur: 0, handKey: '', label: null, labelTxt: '',
  remoteFans: new Map(), showMeshes: [], hold: null, pcHold: false, fired: -1, poke: new Set(), aCool: 0, flyT: 0, lastPlaceBy: null, revAnim: 0 };
const lbSeatOf = (i, n) => Math.round(i * RR.N / Math.max(1, n)) % RR.N;
const lbMyI = () => game.players.indexOf(myIdOr());
// ---- kártya textúrák ----
const LB_TEX = [];
// (v63) részletes kártya rajzok: öregített papír, díszes keret, sarok jelölők, árnyékolt / ragyogó illusztráció, név szalag
function lbCardTex(k) {
  if (LB_TEX[k]) return LB_TEX[k];
  const W = 384, H = 540, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  let seed = 977 + k * 131; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const glow = (col, blur, fn) => { g.save(); g.shadowColor = col; g.shadowBlur = blur; fn(); g.restore(); };
  if (k < 0) {
    // ---- HÁTLAP: mély bordó, arany díszkeret, geometrikus minta, középen szem-embléma ----
    const bg = g.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, H * 0.7); bg.addColorStop(0, '#4a0c10'); bg.addColorStop(1, '#120204');
    g.fillStyle = bg; rr(0, 0, W, H, 22); g.fill();
    g.save(); rr(26, 26, W - 52, H - 52, 14); g.clip();
    g.strokeStyle = 'rgba(200,150,60,0.16)'; g.lineWidth = 2;
    for (let i = -20; i < 30; i++) { g.beginPath(); g.moveTo(i * 24, 0); g.lineTo(i * 24 + H, H); g.stroke(); g.beginPath(); g.moveTo(i * 24 + H, 0); g.lineTo(i * 24, H); g.stroke(); }
    for (let y = 40; y < H; y += 48) for (let x = 40; x < W; x += 48) { g.fillStyle = 'rgba(220,170,70,0.22)'; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 6, y); g.lineTo(x, y + 6); g.lineTo(x - 6, y); g.fill(); }
    g.restore();
    const gold = g.createLinearGradient(0, 0, W, H); gold.addColorStop(0, '#f0d080'); gold.addColorStop(0.5, '#8a6420'); gold.addColorStop(1, '#e8c060');
    g.strokeStyle = gold; g.lineWidth = 8; rr(14, 14, W - 28, H - 28, 16); g.stroke(); g.lineWidth = 2; rr(30, 30, W - 60, H - 60, 10); g.stroke();
    for (const [x, y] of [[30, 30], [W - 30, 30], [30, H - 30], [W - 30, H - 30]]) { g.fillStyle = gold; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.fillStyle = '#3a0608'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
    // embléma: szem háromszögben, sugarak
    g.save(); g.translate(W / 2, H / 2);
    for (let i = 0; i < 24; i++) { g.rotate(Math.PI / 12); g.fillStyle = i % 2 ? 'rgba(240,200,110,0.35)' : 'rgba(240,200,110,0.15)'; g.beginPath(); g.moveTo(0, -60); g.lineTo(6, -120); g.lineTo(-6, -120); g.fill(); }
    g.fillStyle = '#1a0406'; g.strokeStyle = gold; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 62, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(0, -46); g.lineTo(42, 28); g.lineTo(-42, 28); g.closePath(); g.lineWidth = 4; g.stroke();
    g.fillStyle = '#e8dcc0'; g.beginPath(); g.ellipse(0, 6, 20, 11, 0, 0, 7); g.fill();
    glow('#ff2020', 16, () => { g.fillStyle = '#c01010'; g.beginPath(); g.arc(0, 6, 8, 0, 7); g.fill(); });
    g.fillStyle = '#000'; g.beginPath(); g.ellipse(0, 6, 2.5, 7, 0, 0, 7); g.fill();
    g.restore();
    g.fillStyle = gold; g.font = 'bold 30px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('B L Ö F F', W / 2, 78);
    g.save(); g.translate(W / 2, H - 78); g.rotate(Math.PI); g.fillText('B L Ö F F', 0, 0); g.restore();
  } else {
    const col = LB_COL[k];
    // ---- elő: öregített papír ----
    const pg = g.createLinearGradient(0, 0, W, H); pg.addColorStop(0, '#efe4c8'); pg.addColorStop(0.5, '#e2d3ae'); pg.addColorStop(1, '#cdb88a');
    g.fillStyle = pg; rr(0, 0, W, H, 22); g.fill();
    g.save(); rr(0, 0, W, H, 22); g.clip();
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${90 + R() * 40 | 0},${60 + R() * 30 | 0},30,${R() * 0.08})`; g.fillRect(R() * W, R() * H, 1 + R() * 2, 1 + R() * 2); }
    for (let i = 0; i < 5; i++) { const x = R() * W, y = R() * H, r = 20 + R() * 50, sg_ = g.createRadialGradient(x, y, 0, x, y, r); sg_.addColorStop(0, 'rgba(110,70,30,0.14)'); sg_.addColorStop(0.8, 'rgba(110,70,30,0.05)'); sg_.addColorStop(1, 'rgba(110,70,30,0)'); g.fillStyle = sg_; g.fillRect(x - r, y - r, r * 2, r * 2); }
    const vg = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(60,30,10,0.45)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
    g.restore();
    // ---- díszes keret ----
    g.strokeStyle = '#2a1a10'; g.lineWidth = 6; rr(10, 10, W - 20, H - 20, 16); g.stroke();
    g.strokeStyle = col; g.lineWidth = 4; rr(20, 20, W - 40, H - 40, 12); g.stroke();
    g.strokeStyle = '#2a1a10'; g.lineWidth = 1.5; rr(27, 27, W - 54, H - 54, 9); g.stroke();
    for (const [x, y, a] of [[27, 27, 0], [W - 27, 27, Math.PI / 2], [W - 27, H - 27, Math.PI], [27, H - 27, -Math.PI / 2]]) {
      g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = col; g.lineWidth = 3;
      g.beginPath(); g.moveTo(4, 34); g.quadraticCurveTo(4, 4, 34, 4); g.stroke(); g.beginPath(); g.arc(14, 14, 6, 0, 7); g.fillStyle = col; g.fill(); g.strokeStyle = '#2a1a10'; g.lineWidth = 1.5; g.stroke();
      g.restore();
    }
    // ---- kép mező: sötét, típus színű ragyogással ----
    const ix = 44, iy = 70, iw = W - 88, ih = 330;
    g.save(); rr(ix, iy, iw, ih, 10); g.clip();
    const BG = { 0: ['#0e2a12', '#020805'], 1: ['#5a1404', '#0a0201'], 2: ['#14324a', '#03080e'], 3: ['#4a2a10', '#0e0703'], 4: ['#2a0a3a', '#050108'], 5: ['#4a3a08', '#0a0802'] }[k];
    const ib = g.createRadialGradient(W / 2, iy + ih * 0.5, 10, W / 2, iy + ih * 0.5, ih * 0.8); ib.addColorStop(0, BG[0]); ib.addColorStop(1, BG[1]); g.fillStyle = ib; g.fillRect(ix, iy, iw, ih);
    const cx = W / 2, cy = iy + ih * 0.5;
    if (k === 0) {   // GAMA: sugárzás jel, ragyogó gamma betű, villámló sugarak, részecskék
      for (let i = 0; i < 40; i++) { const a = R() * 6.28, r1 = 40 + R() * 40, r2 = r1 + 30 + R() * 90; g.strokeStyle = `rgba(90,255,120,${0.1 + R() * 0.3})`; g.lineWidth = 1 + R() * 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); let x = cx + Math.cos(a) * r1, y = cy + Math.sin(a) * r1; for (let s = 0; s < 5; s++) { const t = (s + 1) / 5, rr_ = r1 + (r2 - r1) * t; x = cx + Math.cos(a + (R() - 0.5) * 0.15) * rr_; y = cy + Math.sin(a + (R() - 0.5) * 0.15) * rr_; g.lineTo(x, y); } g.stroke(); }
      glow('#3aff6a', 30, () => { g.fillStyle = '#d8c020'; g.beginPath(); g.arc(cx, cy, 112, 0, 7); g.fill(); });
      g.fillStyle = '#111'; for (let i = 0; i < 3; i++) { const a0 = -Math.PI / 2 + i * 2 * Math.PI / 3 - 0.52; g.beginPath(); g.moveTo(cx + Math.cos(a0) * 26, cy + Math.sin(a0) * 26); g.arc(cx, cy, 100, a0, a0 + 1.04); g.arc(cx, cy, 26, a0 + 1.04, a0, true); g.fill(); }
      g.beginPath(); g.arc(cx, cy, 18, 0, 7); g.fill();
      glow('#5aff7a', 24, () => { g.fillStyle = '#7aff8a'; g.font = 'bold 150px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('γ', cx, cy + 6); });
      g.strokeStyle = '#0a3a10'; g.lineWidth = 3; g.font = 'bold 150px serif'; g.strokeText('γ', cx, cy + 6);
      for (let i = 0; i < 60; i++) { const a = R() * 6.28, r = 120 + R() * 60; glow('#5aff7a', 8, () => { g.fillStyle = 'rgba(180,255,190,0.8)'; g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.9, 1 + R() * 2.5, 0, 7); g.fill(); }); }
    } else if (k === 1) {   // TŰZ: égő fahasáb, rétegzett lángnyelvek, parázs, füst
      for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(60,50,50,${0.15 + R() * 0.15})`; g.beginPath(); g.ellipse(cx + (R() - 0.5) * 120, iy + 40 + R() * 60, 40 + R() * 30, 18 + R() * 14, R(), 0, 7); g.fill(); }
      const flame = (s, c1, c2, blur) => { glow(c1, blur, () => { const fg = g.createLinearGradient(0, cy - 140 * s, 0, cy + 100); fg.addColorStop(0, c2); fg.addColorStop(1, c1); g.fillStyle = fg; g.beginPath(); g.moveTo(cx - 95 * s, cy + 95);
        g.bezierCurveTo(cx - 130 * s, cy + 10, cx - 70 * s, cy - 40 * s, cx - 60 * s, cy - 110 * s); g.bezierCurveTo(cx - 30 * s, cy - 50 * s, cx - 20 * s, cy - 60 * s, cx - 5 * s, cy - 150 * s);
        g.bezierCurveTo(cx + 30 * s, cy - 80 * s, cx + 35 * s, cy - 70 * s, cx + 55 * s, cy - 120 * s); g.bezierCurveTo(cx + 80 * s, cy - 40 * s, cx + 130 * s, cy + 10, cx + 95 * s, cy + 95); g.closePath(); g.fill(); }); };
      flame(1, '#8a1004', '#ff5a10', 40); flame(0.75, '#e04008', '#ffb020', 25); flame(0.5, '#ffa020', '#fff2a0', 18); flame(0.25, '#fff0a0', '#ffffff', 10);
      for (const [dx, a] of [[-50, 0.25], [50, -0.25]]) { g.save(); g.translate(cx + dx, cy + 112); g.rotate(a); const lg = g.createLinearGradient(0, -14, 0, 14); lg.addColorStop(0, '#6a3a18'); lg.addColorStop(1, '#2a1406'); g.fillStyle = lg; rr(-80, -14, 160, 28, 12); g.fill(); g.strokeStyle = '#1a0a02'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#ff6a10'; g.beginPath(); g.ellipse(-78, 0, 6, 12, 0, 0, 7); g.fill(); for (let j = 0; j < 4; j++) { g.strokeStyle = 'rgba(20,8,2,0.6)'; g.beginPath(); g.moveTo(-60 + j * 35, -10); g.lineTo(-40 + j * 35, 8); g.stroke(); } g.restore(); }
      for (let i = 0; i < 50; i++) glow('#ff8a20', 10, () => { g.fillStyle = R() < 0.5 ? '#ffd060' : '#ff6a10'; g.beginPath(); g.arc(cx + (R() - 0.5) * 220, cy - R() * 160 + 40, 1 + R() * 2.5, 0, 7); g.fill(); });
    } else if (k === 2) {   // KACSA: árnyékolt test, tollazott szárny, fényes szem, csőr, víz fodrok + kísérteties vörös szem
      g.strokeStyle = 'rgba(120,180,230,0.35)'; g.lineWidth = 2; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(cx + 10, cy + 105, 60 + i * 22, 10 + i * 4, 0, 0, 7); g.stroke(); }
      const wg = g.createLinearGradient(0, cy + 80, 0, cy + 160); wg.addColorStop(0, 'rgba(30,70,110,0.7)'); wg.addColorStop(1, 'rgba(5,15,30,0.9)'); g.fillStyle = wg; g.fillRect(ix, cy + 100, iw, 80);
      const body = g.createRadialGradient(cx - 10, cy + 20, 10, cx + 10, cy + 50, 120); body.addColorStop(0, '#fff2a0'); body.addColorStop(0.6, '#f0c020'); body.addColorStop(1, '#8a6008');
      g.fillStyle = body; g.beginPath(); g.moveTo(cx - 100, cy + 40); g.bezierCurveTo(cx - 110, cy + 120, cx + 80, cy + 130, cx + 110, cy + 60); g.bezierCurveTo(cx + 130, cy + 20, cx + 120, cy - 10, cx + 100, cy + 10); g.bezierCurveTo(cx + 60, cy + 30, cx - 40, cy - 10, cx - 100, cy + 40); g.fill(); g.strokeStyle = '#5a3a04'; g.lineWidth = 3; g.stroke();
      const wing = g.createLinearGradient(cx - 20, cy + 20, cx + 60, cy + 90); wing.addColorStop(0, '#f8d040'); wing.addColorStop(1, '#a07010'); g.fillStyle = wing;
      g.beginPath(); g.moveTo(cx - 30, cy + 40); g.bezierCurveTo(cx, cy + 10, cx + 70, cy + 30, cx + 80, cy + 60); g.bezierCurveTo(cx + 40, cy + 70, cx + 10, cy + 85, cx - 30, cy + 40); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(110,70,8,0.7)'; g.lineWidth = 2; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(cx - 10 + i * 13, cy + 34 + i * 2); g.quadraticCurveTo(cx + 5 + i * 13, cy + 55, cx + i * 14, cy + 70 - i); g.stroke(); }
      const hd = g.createRadialGradient(cx - 55, cy - 50, 6, cx - 45, cy - 35, 60); hd.addColorStop(0, '#fff6b0'); hd.addColorStop(0.7, '#f0c020'); hd.addColorStop(1, '#9a7008');
      g.fillStyle = hd; g.beginPath(); g.arc(cx - 45, cy - 35, 52, 0, 7); g.fill(); g.strokeStyle = '#5a3a04'; g.lineWidth = 3; g.stroke();
      const bk = g.createLinearGradient(cx - 140, cy - 30, cx - 90, cy - 10); bk.addColorStop(0, '#ff9a20'); bk.addColorStop(1, '#c05008'); g.fillStyle = bk;
      g.beginPath(); g.moveTo(cx - 88, cy - 38); g.quadraticCurveTo(cx - 140, cy - 34, cx - 142, cy - 18); g.quadraticCurveTo(cx - 120, cy - 8, cx - 86, cy - 18); g.closePath(); g.fill(); g.strokeStyle = '#6a2a04'; g.stroke();
      g.beginPath(); g.moveTo(cx - 140, cy - 22); g.lineTo(cx - 92, cy - 26); g.stroke();
      g.fillStyle = '#111'; g.beginPath(); g.arc(cx - 58, cy - 48, 11, 0, 7); g.fill();
      glow('#ff1010', 14, () => { g.fillStyle = '#d01010'; g.beginPath(); g.arc(cx - 58, cy - 48, 5, 0, 7); g.fill(); });
      g.fillStyle = '#fff'; g.beginPath(); g.arc(cx - 62, cy - 52, 3, 0, 7); g.fill();
      for (let i = 0; i < 4; i++) { g.fillStyle = `rgba(150,0,0,${0.5 + R() * 0.4})`; g.beginPath(); g.ellipse(cx - 80 + R() * 60, cy - 10 + R() * 20, 2, 5 + R() * 8, 0, 0, 7); g.fill(); }
    } else if (k === 3) {   // KENYÉR: cipó bevágásokkal, liszt por, szelet bélzettel, búzakalász
      for (const s of [-1, 1]) { g.save(); g.translate(cx + s * 118, cy + 20); g.rotate(s * 0.25); g.strokeStyle = '#c8a040'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 120); g.lineTo(0, -60); g.stroke(); for (let j = 0; j < 7; j++) for (const d of [-1, 1]) { g.fillStyle = '#d8b050'; g.beginPath(); g.ellipse(d * 9, -60 + j * 15, 6, 11, d * 0.5, 0, 7); g.fill(); g.strokeStyle = '#8a6020'; g.lineWidth = 1; g.stroke(); } g.restore(); }
      const lf = g.createRadialGradient(cx - 30, cy - 40, 10, cx, cy, 140); lf.addColorStop(0, '#f0b860'); lf.addColorStop(0.5, '#c07a2a'); lf.addColorStop(1, '#5a2a08');
      g.fillStyle = lf; g.beginPath(); g.moveTo(cx - 110, cy + 60); g.bezierCurveTo(cx - 130, cy - 40, cx - 60, cy - 90, cx, cy - 92); g.bezierCurveTo(cx + 60, cy - 90, cx + 130, cy - 40, cx + 110, cy + 60); g.closePath(); g.fill(); g.strokeStyle = '#3a1804'; g.lineWidth = 3; g.stroke();
      for (let i = 0; i < 4; i++) { const x = cx - 60 + i * 40; g.strokeStyle = '#4a2006'; g.lineWidth = 7; g.beginPath(); g.moveTo(x - 14, cy - 50 + Math.abs(i - 1.5) * 10); g.quadraticCurveTo(x, cy - 62, x + 16, cy - 30 + Math.abs(i - 1.5) * 10); g.stroke(); g.strokeStyle = '#f8dca0'; g.lineWidth = 3; g.stroke(); }
      for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,250,235,${R() * 0.5})`; g.beginPath(); g.arc(cx + (R() - 0.5) * 200, cy - 80 + R() * 90, R() * 1.6, 0, 7); g.fill(); }
      g.fillStyle = '#8a4a14'; rr(cx - 70, cy + 52, 140, 74, 26); g.fill();
      const cr = g.createRadialGradient(cx, cy + 89, 5, cx, cy + 89, 70); cr.addColorStop(0, '#fff4d8'); cr.addColorStop(1, '#e8c890'); g.fillStyle = cr; rr(cx - 62, cy + 59, 124, 60, 22); g.fill();
      for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(150,110,50,${0.3 + R() * 0.4})`; g.beginPath(); g.ellipse(cx - 55 + R() * 110, cy + 64 + R() * 50, 1 + R() * 3, 1 + R() * 2, R() * 3, 0, 7); g.fill(); }
    } else if (k === 4) {   // SZÖRNY: szarvak, izzó szemek, vigyor fogakkal, nyál, karmok, lila köd
      for (let i = 0; i < 12; i++) { g.fillStyle = `rgba(150,60,220,${0.05 + R() * 0.08})`; g.beginPath(); g.arc(cx + (R() - 0.5) * 300, cy + (R() - 0.5) * 300, 30 + R() * 60, 0, 7); g.fill(); }
      for (const s of [-1, 1]) { const hg = g.createLinearGradient(cx + s * 60, cy - 60, cx + s * 120, cy - 150); hg.addColorStop(0, '#3a2a20'); hg.addColorStop(1, '#d8c8a0'); g.fillStyle = hg; g.beginPath(); g.moveTo(cx + s * 45, cy - 70); g.quadraticCurveTo(cx + s * 140, cy - 100, cx + s * 120, cy - 160); g.quadraticCurveTo(cx + s * 110, cy - 110, cx + s * 75, cy - 50); g.fill(); g.strokeStyle = '#1a0a04'; g.lineWidth = 2; g.stroke(); for (let j = 1; j < 5; j++) { g.beginPath(); g.moveTo(cx + s * (55 + j * 12), cy - 70 - j * 12); g.lineTo(cx + s * (70 + j * 12), cy - 62 - j * 14); g.stroke(); } }
      const fg = g.createRadialGradient(cx - 20, cy - 30, 10, cx, cy, 120); fg.addColorStop(0, '#8a3ab0'); fg.addColorStop(0.7, '#4a1268'); fg.addColorStop(1, '#14041e');
      g.fillStyle = fg; g.beginPath(); g.moveTo(cx - 100, cy - 30); g.bezierCurveTo(cx - 110, cy - 100, cx + 110, cy - 100, cx + 100, cy - 30); g.bezierCurveTo(cx + 110, cy + 60, cx + 60, cy + 110, cx, cy + 115); g.bezierCurveTo(cx - 60, cy + 110, cx - 110, cy + 60, cx - 100, cy - 30); g.fill(); g.strokeStyle = '#0a0210'; g.lineWidth = 4; g.stroke();
      g.strokeStyle = 'rgba(20,0,30,0.6)'; g.lineWidth = 3; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(cx - 40 + i * 25, cy - 70); g.quadraticCurveTo(cx - 30 + i * 22, cy - 55, cx - 35 + i * 24, cy - 45); g.stroke(); }
      for (const s of [-1, 1]) {
        g.fillStyle = '#0a0006'; g.beginPath(); g.moveTo(cx + s * 15, cy - 25); g.quadraticCurveTo(cx + s * 50, cy - 55, cx + s * 78, cy - 30); g.quadraticCurveTo(cx + s * 50, cy - 5, cx + s * 15, cy - 25); g.fill();
        glow('#ff2020', 22, () => { const eg = g.createRadialGradient(cx + s * 48, cy - 28, 2, cx + s * 48, cy - 28, 20); eg.addColorStop(0, '#ffff80'); eg.addColorStop(0.4, '#ff3010'); eg.addColorStop(1, '#600000'); g.fillStyle = eg; g.beginPath(); g.ellipse(cx + s * 48, cy - 28, 20, 11, s * -0.2, 0, 7); g.fill(); });
        g.fillStyle = '#000'; g.beginPath(); g.ellipse(cx + s * 48, cy - 28, 3, 9, 0, 0, 7); g.fill();
      }
      g.fillStyle = '#1a0008'; g.beginPath(); g.moveTo(cx - 75, cy + 25); g.quadraticCurveTo(cx, cy + 115, cx + 75, cy + 25); g.quadraticCurveTo(cx, cy + 60, cx - 75, cy + 25); g.fill();
      g.fillStyle = '#f4ecd0'; g.strokeStyle = '#5a4a30'; g.lineWidth = 1;
      for (let i = 0; i < 9; i++) { const t = i / 8, x = cx - 68 + t * 136, y = cy + 30 + Math.sin(t * Math.PI) * 26; g.beginPath(); g.moveTo(x - 7, y); g.lineTo(x, y + 18 + (i % 3 === 1 ? 10 : 0)); g.lineTo(x + 7, y); g.fill(); g.stroke(); }
      for (let i = 0; i < 7; i++) { const t = (i + 0.5) / 7, x = cx - 60 + t * 120, y = cy + 32 + Math.sin(t * Math.PI) * 62; g.beginPath(); g.moveTo(x - 7, y); g.lineTo(x, y - 16); g.lineTo(x + 7, y); g.fill(); g.stroke(); }
      for (let i = 0; i < 3; i++) { const x = cx - 30 + i * 30; g.fillStyle = 'rgba(200,255,200,0.55)'; g.beginPath(); g.moveTo(x - 3, cy + 80); g.quadraticCurveTo(x, cy + 120 + i * 12, x + 3, cy + 80); g.fill(); g.beginPath(); g.arc(x, cy + 120 + i * 12, 4, 0, 7); g.fill(); }
      for (const s of [-1, 1]) for (let j = 0; j < 3; j++) { g.fillStyle = '#e8e0d0'; g.beginPath(); g.moveTo(cx + s * (70 + j * 22), cy + 150); g.quadraticCurveTo(cx + s * (78 + j * 22), cy + 120, cx + s * (66 + j * 22), cy + 108); g.lineTo(cx + s * (82 + j * 22), cy + 150); g.fill(); }
    } else if (k === 5) {   // FEGYVER: arany sugarak, részletes revolver (cső, forgódob hornyokkal, kakas, ravasz, fa markolat), csillagok
      for (let i = 0; i < 32; i++) { const a = i / 32 * 6.28; g.fillStyle = i % 2 ? 'rgba(255,220,100,0.22)' : 'rgba(255,200,60,0.08)'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 300, cy + Math.sin(a) * 300); g.lineTo(cx + Math.cos(a + 0.12) * 300, cy + Math.sin(a + 0.12) * 300); g.fill(); }
      g.save(); g.translate(cx + 6, cy + 4); g.rotate(-0.2);
      const st = g.createLinearGradient(0, -40, 0, 20); st.addColorStop(0, '#d8dde4'); st.addColorStop(0.45, '#6a7480'); st.addColorStop(1, '#1e2228');
      g.fillStyle = st; g.strokeStyle = '#0a0c10'; g.lineWidth = 3;
      rr(-150, -34, 160, 24, 5); g.fill(); g.stroke();                       // cső
      rr(-150, -12, 120, 12, 4); g.fill(); g.stroke();                       // kilökő rúd tok
      g.fillRect(-150, -40, 10, 8); g.strokeRect(-150, -40, 10, 8);           // célgömb
      rr(-10, -42, 92, 44, 8); g.fill(); g.stroke();                          // tok
      const cg = g.createLinearGradient(0, -46, 0, 14); cg.addColorStop(0, '#e8ecf0'); cg.addColorStop(0.5, '#7a848e'); cg.addColorStop(1, '#2a3038'); g.fillStyle = cg;
      rr(4, -46, 56, 58, 12); g.fill(); g.stroke();                           // forgódob
      g.strokeStyle = 'rgba(10,12,16,0.8)'; g.lineWidth = 4; for (let j = 0; j < 3; j++) { g.beginPath(); g.moveTo(14 + j * 16, -40); g.lineTo(14 + j * 16, 6); g.stroke(); }
      g.fillStyle = '#2a3038'; g.beginPath(); g.moveTo(80, -42); g.lineTo(100, -62); g.lineTo(108, -56); g.lineTo(94, -36); g.fill(); g.strokeStyle = '#0a0c10'; g.lineWidth = 2; g.stroke();   // kakas
      g.strokeStyle = '#1e2228'; g.lineWidth = 6; g.beginPath(); g.arc(40, 18, 22, 0.1, Math.PI - 0.3); g.stroke();   // sátor
      g.fillStyle = '#1e2228'; g.beginPath(); g.moveTo(34, 2); g.quadraticCurveTo(44, 14, 36, 28); g.lineTo(30, 26); g.quadraticCurveTo(36, 14, 28, 4); g.fill();   // ravasz
      const wd = g.createLinearGradient(60, 0, 120, 90); wd.addColorStop(0, '#8a4a1a'); wd.addColorStop(0.5, '#5a2a0a'); wd.addColorStop(1, '#2a1004');
      g.fillStyle = wd; g.beginPath(); g.moveTo(66, -2); g.lineTo(96, -6); g.quadraticCurveTo(130, 50, 128, 96); g.quadraticCurveTo(104, 108, 84, 98); g.quadraticCurveTo(84, 50, 66, -2); g.fill(); g.strokeStyle = '#140802'; g.lineWidth = 3; g.stroke();
      g.strokeStyle = 'rgba(20,8,2,0.55)'; g.lineWidth = 1.5; for (let j = 0; j < 8; j++) { g.beginPath(); g.moveTo(80 + j * 2, 10 + j * 3); g.quadraticCurveTo(100 + j * 2, 50, 92 + j * 3, 92); g.stroke(); }
      g.fillStyle = '#d8b050'; g.beginPath(); g.arc(102, 46, 6, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(-140, -31, 140, 4); g.fillRect(8, -42, 6, 48);
      g.restore();
      for (let i = 0; i < 14; i++) { const x = ix + 20 + R() * (iw - 40), y = iy + 20 + R() * (ih - 40), r = 4 + R() * 7; glow('#ffe080', 12, () => { g.fillStyle = '#fff4c0'; g.beginPath(); for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4, rr_ = j % 2 ? r * 0.35 : r; g.lineTo(x + Math.cos(a) * rr_, y + Math.sin(a) * rr_); } g.fill(); }); }
      g.fillStyle = '#8a0a0a'; g.save(); g.translate(cx, iy + ih - 34); g.rotate(-0.05); rr(-90, -16, 180, 32, 6); g.fill(); g.strokeStyle = '#ffd860'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#ffe080'; g.font = 'bold 22px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('★ RITKA ★', 0, 1); g.restore();
    }
    g.restore();
    g.strokeStyle = '#2a1a10'; g.lineWidth = 3; rr(ix, iy, iw, ih, 10); g.stroke(); g.strokeStyle = col; g.lineWidth = 1.5; rr(ix + 5, iy + 5, iw - 10, ih - 10, 7); g.stroke();
    // ---- név szalag ----
    const by = 432; g.fillStyle = '#2a1a10'; g.beginPath(); g.moveTo(40, by - 26); g.lineTo(W - 40, by - 26); g.lineTo(W - 22, by); g.lineTo(W - 40, by + 26); g.lineTo(40, by + 26); g.lineTo(22, by); g.closePath(); g.fill();
    const rb = g.createLinearGradient(0, by - 22, 0, by + 22); rb.addColorStop(0, col); rb.addColorStop(1, '#1a1008'); g.fillStyle = rb; g.beginPath(); g.moveTo(46, by - 21); g.lineTo(W - 46, by - 21); g.lineTo(W - 30, by); g.lineTo(W - 46, by + 21); g.lineTo(46, by + 21); g.lineTo(30, by); g.closePath(); g.fill();
    g.font = 'bold 38px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 5; g.strokeStyle = '#120804'; g.strokeText(LB_NAME[k], W / 2, by + 2); g.fillStyle = '#fff4dc'; g.fillText(LB_NAME[k], W / 2, by + 2);
    const sub = ['SIMA LAP', 'SIMA LAP', 'SIMA LAP', 'SIMA LAP', 'BÁRMIT PÓTOL (1x)', 'MAGÁBAN IS ELÉG'][k];
    g.font = 'italic bold 20px serif'; g.fillStyle = '#3a2412'; g.fillText(sub, W / 2, 474, W - 150);
    // ---- sarok jelölők ----
    const corner = () => { g.fillStyle = '#2a1a10'; g.font = 'bold 30px serif'; g.textAlign = 'center'; g.fillText(LB_NAME[k][0], 0, 0); g.fillStyle = col; g.beginPath(); g.arc(0, 26, 7, 0, 7); g.fill(); g.strokeStyle = '#2a1a10'; g.lineWidth = 1.5; g.stroke(); };
    g.save(); g.translate(46, 44); corner(); g.restore();
    g.save(); g.translate(W - 46, H - 44); g.rotate(Math.PI); corner(); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; LB_TEX[k] = t; return t;
}
let _lbGeo = null, _lbBackM = null; const _lbFaceM = [];
function lbCard(k) {   // k = -1: csak hátlap; elől az arc, hátul a hátlap
  if (!_lbGeo) { _lbGeo = new THREE.PlaneGeometry(LB.CW, LB.CH); _lbBackM = new THREE.MeshLambertMaterial({ map: lbCardTex(-1), side: THREE.DoubleSide }); }
  const g = new THREE.Group();
  const face = new THREE.Mesh(_lbGeo, k >= 0 ? (_lbFaceM[k] || (_lbFaceM[k] = new THREE.MeshBasicMaterial({ map: lbCardTex(k), side: THREE.DoubleSide }))) : _lbBackM);
  const back = new THREE.Mesh(_lbGeo, _lbBackM); back.rotation.y = Math.PI; back.position.z = -0.0006;
  g.add(face, back); g.userData.face = face; g.userData.k = k; return g;
}
function lbSetFace(card, k) { const f = card.userData.face; if (card.userData.k === k) return; card.userData.k = k; f.material = k >= 0 ? (_lbFaceM[k] || (_lbFaceM[k] = new THREE.MeshBasicMaterial({ map: lbCardTex(k), side: THREE.DoubleSide }))) : _lbBackM; }
function lbTextSprite(w, h) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, fog: false })); s.scale.set(w, h, 1); s.renderOrder = 1000;
  s.userData = { c, t, txt: '' }; return s;
}
function lbSpriteText(s, txt, col = '#ffe14a', bg = 'rgba(0,0,0,0.7)') {
  if (s.userData.txt === txt + col) return; s.userData.txt = txt + col;
  const { c, t } = s.userData, g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = col; g.lineWidth = 6; g.strokeRect(3, 3, c.width - 6, c.height - 6);
  const lines = txt.split('\n'); g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle';
  const fs = Math.min(c.height / lines.length * 0.7, 900 / Math.max(...lines.map(l => l.length)));
  g.font = 'bold ' + fs + 'px monospace'; lines.forEach((l, i) => g.fillText(l, c.width / 2, c.height * (i + 0.5) / lines.length));
  t.needsUpdate = true;
}
function buildLB() {
  if (lb.built) return; lb.built = true;
  const g = new THREE.Group(); g.visible = false; scene.add(g); lb.g = g;
  for (let i = 0; i < 40; i++) { const c = lbCard(-1); c.rotation.x = -Math.PI / 2; c.rotation.z = Math.sin(i * 7.3) * 1.2; c.position.set(RR.x + Math.sin(i * 3.1) * 0.05, RR.top + 0.003 + i * 0.0012, RR.z + Math.cos(i * 5.7) * 0.05); c.visible = false; g.add(c); lb.pileMeshes.push(c); }
  const keep = rr.muzzle;
  for (let i = 0; i < LB.N; i++) {
    const r = makeRevolver(); r.userData.muzzle = rr.muzzle; r.visible = false; scene.add(r); lb.revs.push(r);
    const bb = new THREE.Group(); g.add(bb);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.022, 18), new THREE.MeshPhongMaterial({ color: 0x15171a, shininess: 40 })); base.position.y = 0.011; bb.add(base);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.034, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0xd01010, emissive: 0x400000, shininess: 120, specular: 0xffaaaa })); cap.position.y = 0.021; bb.add(cap);
    lb.btns.push({ g: bb, cap, t: 0 });
  }
  rr.muzzle = keep;
  lb.sign = lbTextSprite(0.9, 0.3); lb.sign.position.set(RR.x, RR.top + 0.75, RR.z); g.add(lb.sign);
  lb.label = lbTextSprite(0.16, 0.045); lb.label.visible = false; scene.add(lb.label);
  lb.fan = new THREE.Group(); lb.fan.visible = false; scene.add(lb.fan);
  for (let i = 0; i < LB.HAND + 3; i++) { const c = lbCard(0); c.visible = false; lb.fan.add(c); lb.fanCards.push(c); }
  for (let i = 0; i < 6; i++) { const c = lbCard(0); c.visible = false; g.add(c); lb.showMeshes.push(c); }
}
function lbBtnPos(i, n, out) { const s = lbSeatOf(i, n), a = rrSeatAng(s); return out.set(RR.x + Math.sin(a) * (RR.R - 0.17) + Math.cos(a) * 0.22, RR.top, RR.z + Math.cos(a) * (RR.R - 0.17) - Math.sin(a) * 0.22); }
function lbRevSpot(i, n, out) { const s = lbSeatOf(i, n), a = rrSeatAng(s); return out.set(RR.x + Math.sin(a) * (RR.R - 0.2) - Math.cos(a) * 0.2, RR.top + 0.018, RR.z + Math.cos(a) * (RR.R - 0.2) + Math.sin(a) * 0.2); }
function lbReset() {
  lb.st = 'init'; lb.t = 0.5; lb.h = null; lb.req = [1, 0]; lb.hands = []; lb.pile = 0; lb.last = null; lb.rev = []; lb.sh = null; lb.caller = null; lb.lied = 0; lb.round = 0; lb.show = null;
  lb.sel.clear(); lb.cur = 0; lb.handKey = ''; lb.hold = null; lb.pcHold = false; lb.fired = -1;
}
const lbDraw = () => { const r = Math.random(); return r < 0.07 ? 5 : r < 0.2 ? 4 : Math.floor(Math.random() * 4); };
function lbHonest(cards, req) {
  if (!cards || !cards.length) return false;
  const all = cards.every(k => k === req[1] || k === 4 || k === 5), mons = cards.filter(k => k === 4).length, gun = cards.includes(5);
  return all && mons <= 1 && (gun || cards.length === req[0]);
}
// ---- host ----
function lbNewRound() {
  const n = game.players.length;
  for (let i = 0; i < n; i++) { const a = lb.hands[i] || (lb.hands[i] = []); if (game.alive.includes(game.players[i])) while (a.length < LB.HAND) a.push(lbDraw()); }
  lb.req = [1 + Math.floor(Math.random() * 4), Math.floor(Math.random() * 4)];   // (v65) egy fajtából legfeljebb 4
  lb.pile = 0; lb.last = null; lb.show = null; lb.sh = null; lb.caller = null; lb.round++;
}
function lbNext(id) {
  const P = game.players, n = P.length; let i = P.indexOf(id);
  for (let k = 1; k <= n; k++) { const c = P[(i + k + n) % n]; if (game.alive.includes(c)) return c; }
  return null;
}
function lbAuth(dt) {
  lb.t -= dt;
  const alive = game.alive; if (!alive.length) return;
  const set = (st, t) => { lb.st = st; lb.t = t; game.sendT = 0; };
  switch (lb.st) {
    case 'init':
      if (lb.t <= 0) { lb.hands = game.players.map(() => []); lb.rev = game.players.map(() => [Math.floor(Math.random() * 6), 0]); lbNewRound(); lb.h = alive[Math.floor(Math.random() * alive.length)]; set('deal', 2); }
      break;
    case 'deal': if (lb.t <= 0) set('turn', LB.TURN_T); break;
    case 'turn': {
      if (!alive.includes(lb.h)) { lb.h = lbNext(lb.h); set('turn', LB.TURN_T); break; }
      if (lb.t <= 0) {
        const hi = game.players.indexOf(lb.h), hand = lb.hands[hi] || [];
        if (hand.length) lbPlace(lb.h, [Math.floor(Math.random() * hand.length)]);
        else if (lb.last) lbCall(lb.h);
        else { lb.h = lbNext(lb.h); set('turn', LB.TURN_T); }
      }
      break;
    }
    case 'reveal': if (lb.t <= 0) { if (lb.sh && alive.includes(lb.sh)) set('shoot', LB.SHOOT_T); else set('after', LB.AFTER_T); } break;
    case 'shoot': if (!alive.includes(lb.sh)) set('after', LB.AFTER_T); else if (lb.t <= 0) lbFire(lb.sh); break;
    case 'after':
      if (lb.t <= 0) { const nx = alive.includes(lb.sh) ? lb.sh : lbNext(lb.sh || lb.h); lbNewRound(); lb.h = nx || alive[0]; set('deal', 1.5); }
      break;
  }
}
function lbPlace(by, idx) {
  const hi = game.players.indexOf(by), hand = lb.hands[hi]; if (!hand) return;
  idx = [...new Set(idx.map(x => x | 0))].filter(x => x >= 0 && x < hand.length).slice(0, 4); if (!idx.length) return;
  const cards = idx.map(x => hand[x]); idx.sort((a, b) => b - a).forEach(x => hand.splice(x, 1));
  lb.last = { by, cards }; lb.pile += cards.length;
  emit({ e: 'lbPlace', by, n: cards.length });
  lb.h = lbNext(by); lb.st = 'turn'; lb.t = LB.TURN_T; game.sendT = 0;
}
function lbCall(by) {
  if (!lb.last || lb.last.by === by) return;
  const honest = lbHonest(lb.last.cards, lb.req);
  lb.lied = honest ? 0 : 1; lb.caller = by; lb.sh = honest ? by : lb.last.by; lb.show = lb.last.cards.slice();
  emit({ e: 'lbCall', by, of: lb.last.by, cards: lb.show, lied: lb.lied, sh: lb.sh });
  lb.st = 'reveal'; lb.t = LB.REVEAL_T; game.sendT = 0;
}
function lbFire(id) {
  const i = game.players.indexOf(id), rv = lb.rev[i] || (lb.rev[i] = [Math.floor(Math.random() * 6), 0]);
  const bang = rv[1] === rv[0]; rv[1]++;
  emit({ e: 'lbShot', tg: id, b: bang ? 1 : 0, n: rv[1] });
  lb.st = 'after'; lb.t = LB.AFTER_T + (bang ? 1 : 0); game.sendT = 0;
}
function onLBAct(ev) {
  if (!isAuth() || game.mode !== 'rr' || game.sub !== 'lb') return;
  if (ev.a === 'place' && lb.st === 'turn' && ev.from === lb.h && Array.isArray(ev.idx)) lbPlace(ev.from, ev.idx);
  else if (ev.a === 'call' && lb.st === 'turn' && ev.from === lb.h) lbCall(ev.from);
  else if (ev.a === 'fire' && lb.st === 'shoot' && ev.from === lb.sh) lbFire(ev.from);
}
function lbState() { return [lb.st, lb.h, Math.round(lb.t * 10) / 10, lb.req, lb.hands, lb.pile, lb.last ? [lb.last.by, lb.last.cards.length] : 0, lb.sh, lb.rev.map(r => r[1]), lb.show, lb.lied, lb.caller, lb.round]; }
function lbApply(a) {
  if (!Array.isArray(a)) return;
  const [st, h, t, req, hands, pile, last, sh, revN, show, lied, caller, round] = a;
  lb.st = st; lb.h = h; lb.t = +t || 0; lb.req = Array.isArray(req) ? req : [1, 0]; lb.hands = Array.isArray(hands) ? hands : []; lb.pile = pile | 0;
  lb.last = Array.isArray(last) ? { by: last[0], cards: new Array(last[1] | 0).fill(-1) } : null; lb.sh = sh || null;
  lb.revN = Array.isArray(revN) ? revN : []; lb.show = Array.isArray(show) ? show : null; lb.lied = lied | 0; lb.caller = caller || null; lb.round = round | 0;
}
// ---- mindenkinél: események ----
let lbToastTxt = '', lbToastT = 0;
function lbToast(t, s = 3.5) { lbToastTxt = t; lbToastT = s; }
function onLBPlace(ev) { lb.flyT = 0.5; lb.lastPlaceBy = ev.by; for (let i = 0; i < ev.n; i++) setTimeout(() => beep(900 + Math.random() * 300, 0.03, 0.03, 'triangle'), i * 90); lbToast(nameOf(ev.by) + ' LERAKOTT ' + ev.n + ' LAPOT', 2.2); }
function onLBCall(ev) {
  beep(160, 0.25, 0.08, 'square'); setTimeout(() => beep(ev.lied ? 120 : 600, 0.4, 0.08, ev.lied ? 'sawtooth' : 'sine'), 700);
  lb.show = ev.cards; const bi = game.players.indexOf(ev.by); if (lb.btns[bi]) lb.btns[bi].t = 0.5;
  lbToast(nameOf(ev.by) + ' MEGNYOMTA A GOMBOT! ' + nameOf(ev.of) + (ev.lied ? ' HAZUDOTT!' : ' IGAZAT MONDOTT!') + '\n' + nameOf(ev.sh) + ' LŐ MAGÁRA', 4);
}
function onLBShot(ev) {
  const i = game.players.indexOf(ev.tg), r = lb.revs[i]; let o = new THREE.Vector3(), d = new THREE.Vector3(0, 0, -1);
  if (r) { r.updateMatrixWorld(true); r.userData.muzzle.getWorldPosition(o); d.applyQuaternion(r.quaternion); }
  if (ev.b) {
    if (r) { r.userData.flash.visible = true; setTimeout(() => { r.userData.flash.visible = false; }, 80); }
    if (!playSound('rev', o, 2.4)) beep(160, 0.25, 0.12, 'sawtooth');
    fxFlash(o, 0xffc070, 6, 1.2, 0.1); muzzleFx(o, d, false);
    const hp = new THREE.Vector3(); if (targetHeadPos(ev.tg, hp)) { bloodBurst(hp, 70, 3); bloodJet(hp, d, 50, 3.2, 0.3); }
    if (ev.tg === myIdOr() && !me.dead) dieMe('s');
    lbToast(nameOf(ev.tg) + ': DURR! (' + ev.n + '/6)', 3);
  } else { beep(2400, 0.02, 0.09, 'square'); beep(1300, 0.04, 0.06, 'square'); lbToast(nameOf(ev.tg) + ': KATT... ÉLETBEN MARADT (' + ev.n + '/6)', 3); }
  if (ev.tg === myIdOr() && lb.hold) haptic(lb.hold, ev.b ? 1 : 0.4, ev.b ? 160 : 40);
}
// ---- mindenkinél: látvány + irányítás ----
const _lb1 = new THREE.Vector3(), _lb2 = new THREE.Vector3(), _lb3 = new THREE.Vector3(), _lbq = new THREE.Quaternion(), _lbm = new THREE.Matrix4();
function lbHide() {
  if (!lb.built) return; lb.g.visible = false; lb.fan.visible = false; lb.label.visible = false;
  for (const r of lb.revs) r.visible = false; for (const [, f] of lb.remoteFans) f.visible = false; lb.hold = null; lb.pcHold = false;
}
function lbMyHand() { const i = lbMyI(); return i >= 0 && Array.isArray(lb.hands[i]) ? lb.hands[i] : []; }
function lbCanAct() { return game.mode === 'rr' && game.sub === 'lb' && game.ph === 'play' && lb.st === 'turn' && lb.h === myIdOr() && !me.dead && game.alive.includes(myIdOr()); }
function lbPlaceSel() {
  if (!lbCanAct() || !lb.sel.size) { if (lbCanAct()) beep(200, 0.05, 0.04); return false; }
  const put = () => { if (!lbCanAct() || !lb.sel.size) return; emit({ e: 'lbAct', a: 'place', idx: [...lb.sel] }); lb.sel.clear(); beep(700, 0.05, 0.05, 'triangle'); };
  if (desk.on) return pcPlay('place', new THREE.Vector3(RR.x, RR.top + 0.08, RR.z).lerp(getHead(new THREE.Vector3()).setY(RR.top + 0.08), 0.45), put, { n: lb.sel.size, valid: lbCanAct });   // (v65) PC: a kéz leteszi a lapokat
  put(); return true;
}
function lbPressBtn() {
  if (!lbCanAct() || !lb.last || lb.last.by === myIdOr()) return false;
  if (desk.on) return pcPlay('btn', lbBtnPos(lbMyI(), game.players.length, new THREE.Vector3()), lbPushBtn, { valid: lbCanAct });
  return lbPushBtn();
}
function lbPushBtn() {
  if (!lbCanAct() || !lb.last || lb.last.by === myIdOr()) return false;
  const b = lb.btns[lbMyI()]; if (b) b.t = 0.5; beep(180, 0.08, 0.06, 'square');
  emit({ e: 'lbAct', a: 'call' }); return true;
}
function lbToggle(i) {
  const hand = lbMyHand(); if (i < 0 || i >= hand.length) return;
  if (lb.sel.has(i)) lb.sel.delete(i); else if (lb.sel.size < 4) lb.sel.add(i); else { beep(200, 0.05, 0.04); return; }
  beep(lb.sel.has(i) ? 820 : 520, 0.03, 0.04, 'triangle');
}
function updateLB(dt) {
  buildLB();
  if (!isAuth()) lb.t -= dt;
  if (lbToastT > 0) lbToastT -= dt;
  lb.g.visible = true;
  const n = game.players.length, me_ = myIdOr(), mi = lbMyI(), now = performance.now();
  rr.h = lb.st === 'shoot' ? lb.sh : null; rr.st = 'spin';
  // tábla: mit kell lerakni
  const rq = lb.req || [1, 0], who = lb.st === 'turn' ? '\nMOST: ' + nameOf(lb.h) : lb.st === 'shoot' || lb.st === 'reveal' ? '\n' + (lb.lied ? 'HAZUDOTT!' : 'IGAZAT MONDOTT!') : '';
  // (v65) a szemed előtti felirat megszűnt (eltakarta a lapok nevét): ami fontos, az asztal fölötti táblán van
  const shootMe = lb.st === 'shoot' && lb.sh === me_ ? (desk.on ? (lb.pcHold ? 'BAL KLIKK: ELSÜTÖD! ' : 'F: VEDD FEL A REVOLVERT! ') : 'FOGD MEG A REVOLVERT,\nHÚZD MEG A RAVASZT! ') + Math.max(0, Math.ceil(lb.t)) : '';
  const myT = lb.st === 'turn' && lb.h === me_;
  lbSpriteText(lb.sign, shootMe || (myT ? 'KELL: ' + rq[0] + ' ' + LB_NAME[rq[1]] + '\nTE JÖSSZ! ' + (lb.last ? '(ELŐZŐ: ' + lb.last.cards.length + ' LAP) ' : '') + Math.max(0, Math.ceil(lb.t)) : lbToastT > 0 && lbToastTxt ? lbToastTxt : 'KELL: ' + rq[0] + ' ' + LB_NAME[rq[1]] + who), LB_COL[rq[1]]);
  lb.sign.position.y = RR.top + 0.8 + Math.sin(now * 0.002) * 0.02;
  // kupac
  lb.pileMeshes.forEach((c, i) => { c.visible = i < Math.min(lb.pile, 40); });
  // felmutatott lapok (mindenki látja)
  const showOn = (lb.st === 'reveal' || lb.st === 'shoot' || lb.st === 'after') && Array.isArray(lb.show);
  camera.getWorldPosition(_lb3);
  lb.showMeshes.forEach((c, i) => {
    const on = showOn && i < lb.show.length; c.visible = on; if (!on) return;
    lbSetFace(c, lb.show[i]); c.children[1].material = c.userData.face.material; c.children[1].scale.x = -1; const k = lb.show.length;   // két oldalról is látszik
    c.position.set(RR.x + (i - (k - 1) / 2) * 0.09, RR.top + 0.33, RR.z); c.lookAt(_lb3.x, c.position.y, _lb3.z); c.scale.setScalar(1.6);
  });
  // gombok, revolverek
  for (let i = 0; i < LB.N; i++) {
    const on = i < n && game.alive.includes(game.players[i]), b = lb.btns[i], r = lb.revs[i];
    b.g.visible = on; r.visible = on; if (!on) continue;
    lbBtnPos(i, n, b.g.position); if (b.t > 0) b.t -= dt; b.cap.position.y = b.t > 0 ? 0.01 : 0.021;
    const id = game.players[i], shooting = lb.st === 'shoot' && lb.sh === id;
    if (shooting && id === me_ && lb.hold) continue;   // a kezedben (lent kezeljük)
    let placed = false;
    if (shooting && id !== me_) { const rm = net.remotes.get(id); if (rm && !rm.d && rm.rv) { const hp = rm.rv === 1 ? rm.l : rm.r, hq = rm.rvq; if (hp && hq) { r.position.copy(hp); r.quaternion.copy(hq); placed = true; } } }
    if (!placed && shooting && (id !== me_ || lb.pcHold) && targetHeadPos(id, _lb1)) {
      // a revolver a fejéhez emelkedik és rá néz
      const s = lbSeatOf(i, n), a = rrSeatAng(s);
      _lb2.set(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(0.2); r.position.copy(_lb1).add(_lb2); r.position.y += 0.02;
      _lbm.lookAt(r.position, _lb1, _YAX); r.quaternion.setFromRotationMatrix(_lbm); placed = true;
    }
    if (!placed) { lbRevSpot(i, n, r.position); r.quaternion.setFromAxisAngle(_YAX, rrSeatAng(lbSeatOf(i, n)) + Math.PI / 2); r.rotateZ(Math.PI / 2); }
    r.updateMatrixWorld(true);
  }
  // a saját lapjaid (csak te látod az arcukat)
  const hand = lbMyHand(), key = hand.join(',') + '|' + lb.round;
  if (key !== lb.handKey) { lb.handKey = key; lb.sel.clear(); lb.cur = Math.min(lb.cur, Math.max(0, hand.length - 1)); }
  const iPlay = mi >= 0 && game.alive.includes(me_) && !me.dead && hand.length > 0;
  lb.fan.visible = iPlay; lb.label.visible = false;
  let hover = -1;
  if (iPlay) {
    const L_ = handBySide('left'), Rh = handBySide('right');
    getHead(_lb3);
    // (v65) amikor TE jössz, a lapjaid maguktól feljebb emelkednek, közelebb az arcodhoz; amikor más jön, lent vannak
    { const want = lb.st === 'turn' && lb.h === me_ ? 1 : 0; lb.raise = (lb.raise || 0) + (want - (lb.raise || 0)) * (1 - Math.exp(-5 * dt)); if (want && !lb.wasTurn) { beep(620, 0.08, 0.05, 'triangle'); for (const h of hands) haptic(h, 0.4, 60); } lb.wasTurn = want; }
    if (desk.on) {   // PC: a kép alján, előtted
      camera.getWorldDirection(_lb1); const up = _lb2.set(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(_lbq));
      lb.fan.position.copy(_lb3).addScaledVector(_lb1, 0.36 - 0.1 * lb.raise).addScaledVector(up, -0.15 + 0.085 * lb.raise); lb.fan.quaternion.copy(_lbq);
      hover = lb.cur;
    } else {         // VR: a bal kezedben, feléd fordítva
      lb.fan.position.copy(L_.vis); lb.fan.position.y += 0.07 + 0.1 * lb.raise; { const tf = _lb1.copy(_lb3); tf.y -= 0.12; const d = tf.distanceTo(lb.fan.position); if (d > 0.32) lb.fan.position.lerp(tf, lb.raise * Math.min(0.35, (d - 0.32) / d)); } _lbm.lookAt(_lb3, lb.fan.position, _YAX); lb.fan.quaternion.setFromRotationMatrix(_lbm);
    }
    lb.fan.updateMatrixWorld(true);
    const k = hand.length, sp = Math.min(0.045, 0.3 / Math.max(1, k));
    lb.fanCards.forEach((c, i) => {
      c.visible = i < k; if (!c.visible) return; lbSetFace(c, hand[i]);
      const x = (i - (k - 1) / 2) * sp, sel = lb.sel.has(i);
      c.position.set(x, -Math.abs(x) * 0.25 + (sel ? 0.03 : 0) + (desk.on && i === lb.cur ? 0.012 : 0), i * 0.0008); c.rotation.set(0, 0, -x * 2.2);
      c.scale.setScalar(desk.on ? 0.9 : 1.15);
    });
    if (!desk.on && Rh && Rh.active && !armGone(Rh)) {
      // jobb mutatóujj: rábökés = kijelölés, közel = felirat
      Rh.ray.getWorldQuaternion(_lbq); const tip = _lb1.set(0, 0, -0.07).applyQuaternion(_lbq).add(Rh.vis);
      let bd = 0.07;
      lb.fanCards.forEach((c, i) => { if (!c.visible) return; const d = c.getWorldPosition(_lb2).distanceTo(tip); if (d < bd) { bd = d; hover = i; } if (d < 0.035) { if (!lb.poke.has(i)) { lb.poke.add(i); if (lbCanAct()) lbToggle(i); haptic(Rh, 0.3, 20); } } else if (d > 0.05) lb.poke.delete(i); });
      // A gomb: bedobja a kijelölt lapokat
      if (Rh.xDown) lbPlaceSel();
    }

  } else lb.fanCards.forEach(c => { c.visible = false; });
  // VR: a saját piros gombod megérintése
  if (!desk.on && lbCanAct() && mi >= 0) { lbBtnPos(mi, n, _lb1); _lb1.y += 0.02; for (const h of hands) if (h.active && !armGone(h) && h.vis.distanceTo(_lb1) < 0.07) { lbPressBtn(); break; } }
  // a többiek lapjai (hátlappal) a bal kezükben
  for (let i = 0; i < n; i++) {
    const id = game.players[i]; if (id === me_) continue;
    let f = lb.remoteFans.get(id); const rm = net.remotes.get(id), cnt = (lb.hands[i] || []).length;
    if (!f) { f = new THREE.Group(); for (let k = 0; k < LB.HAND + 3; k++) { const c = lbCard(-1); f.add(c); } scene.add(f); lb.remoteFans.set(id, f); }
    f.visible = !!(rm && !rm.d && rm.l && game.alive.includes(id) && cnt);
    if (!f.visible) continue;
    f.userData.up = (f.userData.up || 0) + ((lb.st === 'turn' && lb.h === id ? 1 : 0) - (f.userData.up || 0)) * (1 - Math.exp(-5 * dt));
    f.position.copy(rm.l); f.position.y += 0.07 + 0.1 * f.userData.up; _lbm.lookAt(rm.h || rm.l, f.position, _YAX); f.quaternion.setFromRotationMatrix(_lbm); f.rotateY(Math.PI);
    const sp = Math.min(0.045, 0.3 / cnt);
    f.children.forEach((c, k) => { c.visible = k < cnt; const x = (k - (cnt - 1) / 2) * sp; c.position.set(x, -Math.abs(x) * 0.25, k * 0.0008); c.rotation.set(0, 0, -x * 2.2); c.scale.setScalar(1.15); });
  }
  for (const [id, f] of lb.remoteFans) if (!game.players.includes(id)) f.visible = false;
  // lövés: a saját revolvered (VR: fogd meg és húzd meg a ravaszt; PC: F felveszi, bal klikk elsüti)
  const myShoot = lb.st === 'shoot' && lb.sh === me_ && !me.dead && mi >= 0;
  if (!myShoot) { lb.hold = null; lb.pcHold = false; }
  rr.hold = null;
  if (myShoot) {
    const r = lb.revs[mi];
    if (!desk.on) {
      if (lb.hold && !lb.hold.gripBtn) lb.hold = null;
      if (!lb.hold) { lbRevSpot(mi, n, _lb1); for (const h of hands) if (h.active && h.gripBtn && !armGone(h) && h.vis.distanceTo(_lb1) < 0.2) { lb.hold = h; haptic(h, 0.6, 50); break; } }
      if (lb.hold) {
        r.position.copy(lb.hold.vis); getHead(_lb2); _lbm.lookAt(r.position, _lb2, _YAX); r.quaternion.setFromRotationMatrix(_lbm); r.updateMatrixWorld(true);
        rr.hold = lb.hold;
        if (lb.hold.trigDown && lb.fired !== lb.round) { lb.fired = lb.round; emit({ e: 'lbAct', a: 'fire' }); }
      }
    }
  }
}
function lbDeskX() {   // PC: X = a saját piros gombod (ha te jössz)
  if (!(game.mode === 'rr' && game.sub === 'lb' && game.ph === 'play')) return false;
  if (lbCanAct()) { if (!lbPressBtn()) beep(200, 0.05, 0.04); }
  return true;
}
function lbDeskF() {
  if (!(game.mode === 'rr' && game.sub === 'lb' && game.ph === 'play' && lb.st === 'shoot' && lb.sh === myIdOr())) return false;
  lb.pcHold = !lb.pcHold; beep(lb.pcHold ? 400 : 250, 0.05, 0.05, 'square'); return true;
}
function lbDeskKey(k) {
  if (!(game.mode === 'rr' && game.sub === 'lb' && game.ph === 'play')) return false;
  const hand = lbMyHand();
  if (k === 'arrowleft') { lb.cur = Math.max(0, lb.cur - 1); beep(500, 0.02, 0.03, 'sine'); return true; }
  if (k === 'arrowright') { lb.cur = Math.min(Math.max(0, hand.length - 1), lb.cur + 1); beep(500, 0.02, 0.03, 'sine'); return true; }
  if (k === 'enter') { lbPlaceSel(); return true; }
  return false;
}
function lbMouse() {   // PC bal klikk: lap kijelölése / a revolver elsütése
  if (!(game.mode === 'rr' && game.sub === 'lb' && game.ph === 'play')) return false;
  if (lb.st === 'shoot' && lb.sh === myIdOr()) { if (lb.pcHold && lb.fired !== lb.round) { lb.fired = lb.round; emit({ e: 'lbAct', a: 'fire' }); } else if (!lb.pcHold) beep(200, 0.05, 0.04); return true; }
  if (lbCanAct()) { lbToggle(lb.cur); return true; }
  return lbMyI() >= 0;
}
function lbHudText() {
  const me_ = myIdOr(), rq = lb.req || [1, 0], need = 'KELL: ' + rq[0] + ' ' + LB_NAME[rq[1]];
  if (lbToastT > 0 && lbToastTxt) return lbToastTxt.replace('\n', ' - ');
  if (!game.alive.includes(me_)) return 'BLÖFF - ' + need;
  if (lb.st === 'init' || lb.st === 'deal') return 'OSZTÁS... ' + need;
  if (lb.st === 'shoot') return lb.sh === me_ ? (desk.on ? (lb.pcHold ? 'BAL KLIKK: ELSÜTÖD! ' : 'F: VEDD FEL A REVOLVERT! ') : 'FOGD MEG A REVOLVERT ÉS HÚZD MEG! ') + Math.max(0, Math.ceil(lb.t)) : nameOf(lb.sh) + ' LŐ MAGÁRA...';
  if (lb.st === 'turn' && lb.h === me_) {
    const can = lb.last && lb.last.by !== me_ ? (desk.on ? ' X: GOMB (' + nameOf(lb.last.by) + ' HAZUDOTT?)' : ' PIROS GOMB: HAZUDOTT?') : '';
    return need + ' | ' + (desk.on ? '←→ LAP, KLIKK: JELÖL, ENTER: BEDOB (' + lb.sel.size + ')' : 'BÖKD MEG A LAPOKAT, A: BEDOB (' + lb.sel.size + ')') + can + ' ' + Math.max(0, Math.ceil(lb.t));
  }
  return need + ' | MOST: ' + nameOf(lb.h) + ' | KUPAC: ' + lb.pile;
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
  const mg = curGM(), inMap = game.mode !== 'rr', mapV = mg.group.visible; if (inMap) mg.group.visible = true;
  const fog = scene.fog, fc = fog.color.clone(), fn = fog.near, ff = fog.far, bg = scene.background.clone();
  const F = inMap ? mg.fog : LOBBY_FOG; fog.color.copy(F.c); fog.near = F.n; fog.far = F.f; scene.background.copy(F.c);
  scrMat.map = scrTex;                          // (a monitor ne a saját képét rajzolja)
  const xr = renderer.xr.enabled; renderer.xr.enabled = false;
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(spec.rt); renderer.clear(); renderer.render(scene, spec.cam); renderer.setRenderTarget(prev);
  renderer.xr.enabled = xr;
  scrMat.map = spec.rt.texture;
  fog.color.copy(fc); fog.near = fn; fog.far = ff; scene.background.copy(bg); mg.group.visible = mapV;
  hide.forEach((o, i) => { o.visible = vis[i]; });
}

// ============================================================
//  (v65) KÉZBEN TARTOTT RULETT TÁRGYAK: sör, fűrész, nagyító, cigis doboz, cigi szál, vodkás pohár, dárda, kártya.
//  Mindenki a saját gépén mozgatja (PC: animáció, VR: a kezével), a többiek a hálózaton kapott helyen látják.
//  k: 1 sör, 2 fűrész, 3 nagyító, 4 cigis doboz, 5 cigi szál, 6 vodkás pohár, 7 dárda, 8 kártya (hátlap)
//  p: sör / vodka: mennyi van benne (1..0, sör > 1: kupak rajta), fűrész: 1 = vág, cigi: -1 = nem ég, 0..1 = mennyi égett el
// ============================================================
const sst = (t, a, b) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
const _viQ = new THREE.Quaternion(), _viM = new THREE.Matrix4(), _viA = new THREE.Vector3(), _viB = new THREE.Vector3(), _viC = new THREE.Vector3();
const _cigGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 1, 10); _cigGeo.translate(0, 0.5, 0); _cigGeo.rotateX(-Math.PI / 2);
function makeVI(k) {
  const g = new THREE.Group(), P = (c, o = {}) => new THREE.MeshPhongMaterial(Object.assign({ color: c, shininess: 80, specular: 0x555555 }, o));
  const add = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  let set = () => {};
  if (k >= 1 && k <= 4) { const m = makeSGItem(k); g.add(m); if (k === 1) set = p => { m.children[2].visible = p > 1; }; }
  else if (k === 5) {            // egy szál cigi: a szűrő a nullpontban, -Z felé ég
    const fl = add(_cigGeo, P(0xc07a30)); fl.scale.set(1.03, 1.03, 0.022);
    const w = add(_cigGeo, P(0xf2eee2), 0, 0, -0.022), em = add(new THREE.SphereGeometry(0.0052, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff5a1a })), ash = add(_cigGeo, P(0x77736c));
    set = p => { const q = Math.max(0, p), L = 0.055 * (1 - 0.82 * q), lit = p >= 0 && p < 1; w.scale.z = L; em.visible = lit; em.position.z = -0.022 - L; em.scale.setScalar(0.85 + 0.2 * Math.sin(performance.now() * 0.012)); ash.visible = lit; ash.position.z = -0.022 - L; ash.scale.set(0.95, 0.95, 0.004 + 0.006 * Math.abs(Math.sin(q * 9))); };
  } else if (k === 6) {          // vodkás (feles) pohár
    const pts = [[0, 0], [0.017, 0], [0.018, 0.004], [0.0235, 0.06], [0.0215, 0.06], [0.0165, 0.01], [0, 0.01]].map(p => new THREE.Vector2(p[0], p[1]));
    add(new THREE.LatheGeometry(pts, 18), P(0xdff2ff, { transparent: true, opacity: 0.42, shininess: 180, specular: 0xffffff, side: THREE.DoubleSide, depthWrite: false }));
    const lq = add(new THREE.CylinderGeometry(0.0205, 0.0165, 0.04, 16), P(0xcfe6f2, { transparent: true, opacity: 0.6, shininess: 160, specular: 0xffffff }), 0, 0.031, 0);
    set = p => { const q = Math.max(0.001, Math.min(1, p)); lq.visible = p > 0.02; lq.scale.y = q; lq.position.y = 0.011 + 0.02 * q; };
  } else if (k === 7) {          // dárda: a hegye -Z
    const ax = geo => { geo.rotateX(-Math.PI / 2); return geo; };
    add(ax(new THREE.CylinderGeometry(0.0003, 0.0016, 0.035, 6)), P(0xd8dde2, { shininess: 160 }), 0, 0, -0.063);
    add(ax(new THREE.CylinderGeometry(0.0035, 0.0045, 0.05, 10)), P(0xb08a3a, { shininess: 120, specular: 0xffe8a0 }), 0, 0, -0.022);
    for (let i = 0; i < 5; i++) add(ax(new THREE.CylinderGeometry(0.0049, 0.0049, 0.0025, 10)), P(0x4a3a18), 0, 0, -0.038 + i * 0.008);
    add(ax(new THREE.CylinderGeometry(0.0022, 0.0022, 0.05, 8)), P(0x15171a), 0, 0, 0.027);
    const fs = new THREE.Shape(); fs.moveTo(0, 0); fs.lineTo(0.018, 0.012); fs.lineTo(0.018, 0.036); fs.lineTo(0, 0.04); fs.lineTo(0, 0);
    for (let i = 0; i < 4; i++) { const f = add(new THREE.ShapeGeometry(fs), new THREE.MeshLambertMaterial({ color: i % 2 ? 0xd01818 : 0xf0f0f0, side: THREE.DoubleSide })); f.rotation.x = Math.PI / 2; const pv = new THREE.Group(); g.remove(f); pv.add(f); pv.position.z = 0.04; pv.rotation.z = i * Math.PI / 2; g.add(pv); }
  } else if (k === 8) g.add(lbCard(-1));
  g.userData.k = k; g.userData.set = set; return g;
}
function viSmoke(p, s = 0.03, op = 0.3, v = null) {
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: SMOKE_TX[Math.floor(Math.random() * SMOKE_TX.length)], color: 0xc8ccd0, transparent: true, depthWrite: false, rotation: Math.random() * 6 }));
  m.position.copy(p); m.scale.setScalar(s); scene.add(m);
  boomFx.push({ m, t: 0, life: 1.3 + Math.random() * 0.8, v: v ? v.clone() : new THREE.Vector3((Math.random() - 0.5) * 0.08, 0.22 + Math.random() * 0.1, (Math.random() - 0.5) * 0.08), op, grow: 4, s });
}
const _dropGeo = new THREE.SphereGeometry(0.0055, 6, 4);
function viDrop(p, col) {
  const m = new THREE.Mesh(_dropGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9 })); m.position.copy(p); m.position.x += (Math.random() - 0.5) * 0.008; m.position.z += (Math.random() - 0.5) * 0.008; scene.add(m);
  boomFx.push({ m, t: 0, life: 0.4, v: new THREE.Vector3((Math.random() - 0.5) * 0.15, -2.3, (Math.random() - 0.5) * 0.15), op: 0.9, grow: 0, s: 1 });
}
// látvány egy tárgyhoz (nálad és a többieknél ugyanaz)
function viFx(e, dt) {
  e.fxT = (e.fxT || 0) - dt; const m = e.m;
  if (e.k === 1 || e.k === 6) {
    _viA.set(0, 1, 0).applyQuaternion(m.quaternion);
    if (_viA.y < -0.3 && e.p > 0.01 && e.p <= 1 && e.fxT <= 0) { e.fxT = 0.025; viDrop(m.localToWorld(_viB.set(0, e.k === 1 ? 0.195 : 0.06, 0)), e.k === 1 ? 0xd89a2a : 0xd8ecf8); if (Math.random() < 0.15) beep(320 + Math.random() * 200, 0.05, 0.025, 'sine'); }
  } else if (e.k === 5 && e.p >= 0 && e.p < 1 && e.fxT <= 0) { e.fxT = 0.13; viSmoke(m.localToWorld(_viB.set(0, 0, -0.022 - 0.055 * (1 - 0.82 * e.p))), 0.016, 0.28); }
  else if (e.k === 2 && e.p > 0.5 && e.fxT <= 0) { e.fxT = 0.05; sparkBurst(m.localToWorld(_viB.set(0.07, 0.004, 0.014)), 4, null, 1.8, 1, 0.3, 1); beep(700 + Math.random() * 900, 0.04, 0.03, 'sawtooth'); }
}
const viMine = [], viHide = new Set(); let viList = [];
function viSync(pool, list, dt, smooth) {
  for (let i = 0; i < Math.max(pool.length, list.length); i++) {
    const it = list[i]; let e = pool[i];
    if (e && (!it || e.k !== it.k)) { scene.remove(e.m); pool[i] = e = null; }
    if (!it) continue;
    if (!e) { e = pool[i] = { k: it.k, m: makeVI(it.k), p: it.p }; scene.add(e.m); e.m.position.copy(it.pos); e.m.quaternion.copy(it.quat); }
    if (smooth) { const q = 1 - Math.exp(-18 * dt); e.m.position.lerp(it.pos, q); e.m.quaternion.slerp(it.quat, q); } else { e.m.position.copy(it.pos); e.m.quaternion.copy(it.quat); }
    e.p = it.p; e.m.userData.set(it.p); e.m.updateMatrixWorld(true); viFx(e, dt);
    if (it.slot) viHide.add(it.slot);
  }
  pool.length = list.length;
}
const viEnc = () => viList.length ? viList.map(e => [e.k, r3(e.pos.x), r3(e.pos.y), r3(e.pos.z), r3(e.quat.x), r3(e.quat.y), r3(e.quat.z), r3(e.quat.w), r3(e.p), e.slot | 0]) : 0;
function viDec(a) {
  if (!Array.isArray(a)) return [];
  return a.slice(0, 4).filter(x => Array.isArray(x) && x.length >= 9 && x.every(Number.isFinite) && x[0] >= 1 && x[0] <= 8).map(x => ({ k: x[0] | 0, pos: new THREE.Vector3(x[1], x[2], x[3]), quat: new THREE.Quaternion(x[4], x[5], x[6], x[7]).normalize(), p: x[8], slot: x[9] | 0 }));
}
const inRulett = () => game.mine && game.mode === 'rr' && game.ph === 'play' && !me.dead;
function updateVI(dt) {
  if (!inRulett()) { if (pcA.on) pcStop(); vrReset(); vk.vi.length = 0; }
  viHide.clear(); viList = [...pcA.vi, ...vrH.vi, ...vk.vi];
  viSync(viMine, viList, dt, false);
  for (const [, r] of net.remotes) { if (!r.viM) r.viM = []; viSync(r.viM, r.d ? [] : r.vi || [], dt, true); }
  // ami valakinek a kezében van, az nincs az asztalon
  if (sg.seats.length) for (let o = 0; o < sg.seats.length; o++) for (let s = 0; s < SG.SLOTS; s++) { const m = sg.seats[o].items[s]; if (m) m.visible = !viHide.has(1 + o * SG.SLOTS + s); }
  vk.glasses.forEach((m, g) => { if (viHide.has(101 + g)) m.visible = false; });
  updateBottles(dt);
  if (pcA.on || vrH.mouth) hud.visible = false;      // animáció közben ne takarjon a felirat
}
// ---- eldobott üveg / pohár: repül, és bárminek (fal, asztal, játékos) nekicsapódva széttörik. Nem sebez. ----
const bottles = [], _shardGeo = new THREE.BufferGeometry(); _shardGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.014, 0.003, 0, 0.004, 0.015, 0.002], 3)); _shardGeo.computeVertexNormals();
const _shardM = { 1: new THREE.MeshPhongMaterial({ color: 0x5a3008, transparent: true, opacity: 0.85, shininess: 140, specular: 0xffcc88, side: THREE.DoubleSide }), 6: new THREE.MeshPhongMaterial({ color: 0xdff2ff, transparent: true, opacity: 0.6, shininess: 180, specular: 0xffffff, side: THREE.DoubleSide }) };
function throwBottle(k, pos, quat, v) { emit({ e: 'btl', k, p: A3(pos), q: [r3(quat.x), r3(quat.y), r3(quat.z), r3(quat.w)], v: A3(v) }); }
function onBottle(ev) {
  if ((ev.k !== 1 && ev.k !== 6) || !Array.isArray(ev.p) || !Array.isArray(ev.v) || bottles.length > 12) return;
  const m = makeVI(ev.k); m.userData.set(0); m.position.copy(V3(ev.p)); if (Array.isArray(ev.q)) m.quaternion.set(ev.q[0], ev.q[1], ev.q[2], ev.q[3]).normalize(); scene.add(m);
  const v = V3(ev.v); if (v.length() > 15) v.setLength(15);
  bottles.push({ m, k: ev.k, v, t: 0, from: ev.from, av: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(6 + v.length() * 2) });
}
function shatter(p, k) {
  for (let i = 0; i < (k === 1 ? 18 : 10); i++) {
    const m = new THREE.Mesh(_shardGeo, _shardM[k]); m.position.copy(p); m.scale.setScalar(0.6 + Math.random() * 1.2); m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); scene.add(m);
    sg.ejects.push({ m, v: new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.1, Math.random() - 0.5).multiplyScalar(2.6), av: new THREE.Vector3(Math.random() * 18, Math.random() * 18, 0), t: 0 });
  }
  while (sg.ejects.length > 70) scene.remove(sg.ejects.shift().m);
  getHead(_viC); const d = _viC.distanceTo(p); if (d > 14) return; const vol = 0.07 / Math.max(1, d * 0.5);
  playSound('glass', p, Math.min(1.2, vol * 18));
}
function updateBottles(dt) {
  for (let i = bottles.length - 1; i >= 0; i--) {
    const b = bottles[i], p = b.m.position; b.t += dt; b.v.y -= 9.8 * dt;
    b.m.rotation.x += b.av.x * dt; b.m.rotation.y += b.av.y * dt; b.m.rotation.z += b.av.z * dt;
    let hit = b.t > 6 || p.y < -3;
    const n = Math.max(1, Math.ceil(b.v.length() * dt / 0.05));        // apró lépések: gyors dobásnál se menjen át semmin
    for (let s = 0; s < n && !hit; s++) {
      p.addScaledVector(b.v, dt / n);
      for (const c of nearColliders(collidersAt(p), p, 0.3)) if (c.distanceToPoint(p) < 0.03) { hit = true; break; }
      if (!hit && inRRArea(p)) { const dx = Math.abs(p.x - RR.x), dz = Math.abs(p.z - RR.z), on = game.sub === 'sg' ? dx < SG.half && dz < SG.half : Math.hypot(dx, dz) < RR.R; if (p.y < 0.03 || (on && p.y < RR.top + 0.02 && p.y > RR.top - 0.1)) hit = true; }
      if (!hit) { const chk = (id, av) => { if (hit || !av || (id === b.from && b.t < 0.35)) return; for (const q of av.bodySpheres()) if (p.distanceTo(q.c) < q.r * 0.8 + 0.03) { hit = true; return; } };
        if (!me.dead) chk(myIdOr(), myMirrorAvatar); for (const [id, r] of net.remotes) if (!r.d) chk(id, r.avatar); }
    }
    if (hit) { shatter(p, b.k); scene.remove(b.m); bottles.splice(i, 1); }
  }
}
// a lefűrészelt csődarab leesik
const _brlGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.3, 12), _brlM = new THREE.MeshPhongMaterial({ color: 0x23262b, shininess: 110, specular: 0x8a9098 });
function dropBarrel() {
  const gun = sg.gun; if (!gun) return; gun.updateMatrixWorld(true);
  const m = new THREE.Mesh(_brlGeo, _brlM); m.position.copy(gun.localToWorld(_viA.set(0, 0.02, -ITEM_LEN.shotgun * 0.82))); m.quaternion.copy(gun.quaternion).multiply(_viQ.setFromAxisAngle(_viB.set(1, 0, 0), Math.PI / 2)); scene.add(m);
  sg.ejects.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.9, (Math.random() - 0.5) * 0.5), av: new THREE.Vector3(2, 3, 0), t: 4 });
  for (let i = 0; i < 3; i++) setTimeout(() => beep(1500 - i * 250, 0.07, 0.05, 'triangle'), 260 + i * 130);
}
// ============================================================
//  PC ANIMÁCIÓK (csak PC-n): a kéz odanyúl, megfogja a tárgyat, használja, a kamera odanéz
// ============================================================
const pcA = { on: false, k: '', t: 0, T: 1, cbT: 1, cb: null, done: false, valid: null, slot: 0, from: new THREE.Vector3(), q0: new THREE.Quaternion(), vi: [], p: 0, snd: 0,
  hand: { left: { p: new THREE.Vector3(), w: 0 }, right: { p: new THREE.Vector3(), w: 0 } }, ly: 0, lp: 0, lw: 0, lean: 0, leanV: new THREE.Vector3() };
const PC_AN = { beer: [3.2, 2.75], saw: [3.3, 2.9], glass: [2.4, 0.9], cig: [5.2, 4.2], vodka: [2.6, 2.1], btn: [0.6, 0.3], gun: [0.36, 0.34], throw: [0.45, 0.2], place: [0.6, 0.35], dart: [0.85, 0.4] };
function pcPlay(k, from, cb, o = {}) {
  if (pcA.on || !desk.on) return false;
  pcA.on = true; pcA.k = k; pcA.t = 0; [pcA.T, pcA.cbT] = PC_AN[k]; pcA.cb = cb; pcA.done = false; pcA.valid = o.valid || null; pcA.slot = o.slot || 0; pcA.from.copy(from); pcA.snd = 0; pcA.sl = false; pcA.n = o.n || 1;
  if (o.q) pcA.q0.copy(o.q); else pcA.q0.identity();
  return true;
}
function pcStop() { pcA.on = false; pcA.lean = 0; pcA.vi.length = 0; pcA.lw = 0; pcA.hand.left.w = pcA.hand.right.w = 0; }
const _pH = new THREE.Vector3(), _pQ = new THREE.Quaternion(), _pY = new THREE.Quaternion(), _pE = new THREE.Euler(0, 0, 0, 'YXZ');
const camPt = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(_pQ).add(_pH);      // a kamerához képest
const camDir = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(_pQ).normalize();
function keyed(t, ks) {        // [[idő, pont], ...] között sima mozgás
  if (t <= ks[0][0]) return ks[0][1].clone();
  for (let i = 1; i < ks.length; i++) if (t <= ks[i][0]) return ks[i - 1][1].clone().lerp(ks[i][1], sst(t, ks[i - 1][0], ks[i][0]));
  return ks[ks.length - 1][1].clone();
}
function basisQ(X, Y, Z) { _viM.makeBasis(X, Y, Z); return new THREE.Quaternion().setFromRotationMatrix(_viM); }
function pcLook(P, w) {        // a kamera a pont felé fordul
  const d = P.clone().sub(_pH), L = Math.max(1e-3, d.length()); let y = Math.atan2(-d.x, -d.z) - rig.rotation.y - desk.yaw;
  y = Math.atan2(Math.sin(y), Math.cos(y)); pcA.ly = desk.yaw + y; pcA.lp = Math.asin(Math.max(-1, Math.min(1, d.y / L))); pcA.lw = w;
}
const sawCutPt = out => { sg.gun.updateMatrixWorld(true); return sg.gun.localToWorld(out.set(0, 0.02, -ITEM_LEN.shotgun * 0.62)); };
function updatePCAnim(dt) {
  pcA.vi.length = 0; pcA.lw = 0; pcA.hand.left.w = pcA.hand.right.w = 0;
  if (!pcA.on) return;
  if (!inRulett() || (!pcA.done && pcA.valid && !pcA.valid())) { pcStop(); return; }
  pcA.t += dt; const t = pcA.t, T = pcA.T, R = pcA.hand.right, Lh = pcA.hand.left, F = pcA.from;
  getHead(_pH); camera.getWorldQuaternion(_pQ); _pE.setFromQuaternion(_pQ, 'YXZ'); _pY.setFromAxisAngle(_YAX, _pE.y);
  const snd = (n, at, fn) => { if (pcA.snd < n && t >= at) { pcA.snd = n; fn(); } };
  const it = (k, pos, quat, p, slot = pcA.slot) => pcA.vi.push({ k, pos, quat, p, slot });
  const inout = (a = 0.35, b = 0.35) => sst(t, 0, a) * (1 - sst(t, T - b, T));
  if (pcA.k === 'beer' || pcA.k === 'vodka') {
    const V = pcA.k === 'vodka', k = V ? 6 : 1, top = V ? 0.06 : 0.19, hy = V ? 0.03 : 0.07, a = V ? 0.7 : 1.15, b = a + 0.45, c = V ? 1.75 : 2.6;
    const dk = sst(t, a, b) * (1 - sst(t, c, c + 0.35)), fill = 1 - sst(t, b - 0.05, c);
    const n = camDir(0, -0.05 - 0.28 * sst(t, b, c), 0.96), up = new THREE.Vector3(0, 1, 0);
    const qd = new THREE.Quaternion().setFromUnitVectors(up, n), q = _pY.clone().slerp(qd, dk), q1 = pcA.q0.clone().slerp(q, sst(t, 0.4, 0.8));
    const M = camPt(0, -0.07, -0.1).addScaledVector(n, -(top - hy)), front = camPt(0.07, -0.13, -0.34);
    R.p.copy(keyed(t, [[0.4, F.clone().add(new THREE.Vector3(0, hy, 0))], [a - 0.1, front], [b, M], [c, M], [T, front]])); R.w = inout(0.35, 0.3);
    if (t > 0.4 && !(pcA.done && t > pcA.cbT)) it(k, R.p.clone().sub(new THREE.Vector3(0, hy, 0).applyQuaternion(q1)), q1, !V && t < a - 0.25 ? 1.1 : fill);
    pcA.ly = desk.yaw; pcA.lp = 0.62; pcA.lw = dk;
    if (!V) snd(1, a - 0.25, () => { beep(1500, 0.04, 0.07, 'square'); beep(500, 0.08, 0.05, 'triangle'); sparkBurst(R.p, 4, null, 1, 1, 0.2, 0.5); });
    for (let i = 0; i < (V ? 1 : 3); i++) snd(2 + i, b + 0.1 + i * 0.32, () => { beep(170 - i * 12, 0.1, 0.09, 'sine'); setTimeout(() => beep(120, 0.08, 0.07, 'sine'), 90); });
    if (!V && !pcA.tossed && t >= pcA.cbT) pcA.tossed = true, throwBottle(1, R.p, q1, camDir(1, 0.35, 0.25).multiplyScalar(3.4));       // az üres üveget félredobja
    if (t < 0.1) pcA.tossed = false;
  } else if (pcA.k === 'glass') {
    const gp = sawCutPt(new THREE.Vector3()).lerp(sg.gun.position, 0.7), d = gp.clone().sub(_pH).normalize(), w = sst(t, 0.4, 0.8) * (1 - sst(t, 1.9, 2.3));
    const Y = d.clone().negate(), X = camDir(0.75, -0.65, 0); X.addScaledVector(Y, -X.dot(Y)).normalize(); const q = pcA.q0.clone().slerp(basisQ(X, Y, new THREE.Vector3().crossVectors(X, Y)), w);
    const hOff = new THREE.Vector3(0.085, 0.008, 0).applyQuaternion(q), eye = _pH.clone().addScaledVector(d, 0.2).add(new THREE.Vector3(0.085, 0, 0).applyQuaternion(q));
    const tb = F.clone().add(new THREE.Vector3(0, 0.03, 0)).add(new THREE.Vector3(0.085, 0, 0).applyQuaternion(pcA.q0));
    R.p.copy(keyed(t, [[0.35, tb], [0.85, eye], [1.85, eye], [T, tb]])); R.w = inout(0.3, 0.2); if (t > 0.35) it(3, R.p.clone().sub(hOff), q, 1);
    pcLook(gp, w);
  } else if (pcA.k === 'saw') {
    const C = sawCutPt(new THREE.Vector3()), B = new THREE.Vector3(0, 0, -1).applyQuaternion(sg.gun.quaternion); B.y = 0; B.normalize();
    const X = new THREE.Vector3(-B.z, 0, B.x); if (X.dot(_viA.subVectors(C, _pH)) < 0) X.negate();      // a penge tőled elfelé néz
    const Z = new THREE.Vector3(0, -1, 0), qs = basisQ(X, new THREE.Vector3().crossVectors(Z, X), Z), q = pcA.q0.clone().slerp(qs, sst(t, 0.45, 0.95));
    const lft = _viA.subVectors(C, _pH).dot(camDir(1, 0, 0)) < 0.05 || pcA.sl; if (t > 0.3 && t < 0.35) pcA.sl = lft; const SH = lft ? Lh : R, HH = lft ? R : Lh;      // amelyik oldalon a vágás van, az a kéz fűrészel (ne keresztezzék egymást a karok)
    const cut = t > 1.05 && t < pcA.cbT, st = cut ? Math.sin((t - 1.05) * 11) * 0.045 : 0, dn = 0.016 - 0.028 * sst(t, 1.05, pcA.cbT);
    const orig = C.clone().add(new THREE.Vector3(0.07 + st, 0.004, 0.014).applyQuaternion(qs).negate()).add(new THREE.Vector3(0, dn, 0)), hl = new THREE.Vector3(-0.06, 0.006, -0.008), ho = orig.clone().add(hl.clone().applyQuaternion(qs));
    SH.p.copy(keyed(Math.min(t, 1.05), [[0.4, F.clone().add(hl.clone().applyQuaternion(pcA.q0))], [0.8, ho.clone().add(new THREE.Vector3(0, 0.1, 0))], [1.05, ho]])); if (t > 1.05) SH.p.copy(ho); SH.w = inout(0.35, 0.35);
    if (t > 0.4 && !pcA.done) it(2, SH.p.clone().sub(hl.clone().applyQuaternion(q)), q, cut ? 1 : 0);
    HH.p.copy(C).addScaledVector(B, -0.3).add(new THREE.Vector3(0, 0.045, 0)); HH.w = sst(t, 0.3, 0.8) * (1 - sst(t, T - 0.4, T));       // a másik kéz leszorítja a puskát
    { const w = sst(t, 0.3, 0.8) * (1 - sst(t, T - 0.4, T)); pcLook(C, w); pcA.leanV.copy(C).addScaledVector(X, -0.3).addScaledVector(B, -0.17); pcA.leanV.y += 0.3; pcA.lean = 0.6 * w; }      // föléhajol, hogy lássa a vágást
  } else if (pcA.k === 'cig') {
    const qp = _pY.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 - 0.25)), q = pcA.q0.clone().slerp(qp, sst(t, 0.4, 0.85));
    const pk = camPt(-0.07, -0.12, -0.32);
    Lh.p.copy(keyed(t, [[0.4, F.clone().add(new THREE.Vector3(0, 0.03, 0))], [0.9, pk], [1.35, pk], [1.9, camPt(-0.25, -0.4, -0.25)]])); Lh.w = sst(t, 0, 0.35) * (1 - sst(t, 1.7, 2.0));
    if (t > 0.35 && t < 1.95) it(4, Lh.p.clone(), q, 1);
    else if (t <= 0.35) { /* még az asztalon */ }
    const mouth = camPt(0.005, -0.068, -0.1), qm = _pQ.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, 0.12, 0)));
    const pull = Lh.p.clone().add(new THREE.Vector3(0, 0.07, 0)), tip = new THREE.Vector3(0, 0, -0.03).applyQuaternion(qm).add(mouth), away = camPt(0.16, -0.14, -0.3);
    // a jobb kéz kihúz egy szálat, a szájhoz viszi, meggyújtja, a végén elveszi
    R.p.copy(keyed(t, [[0.95, pull], [1.25, pull.clone().add(new THREE.Vector3(0, 0.05, 0))], [1.75, tip], [2.2, tip], [2.6, away], [3.7, away], [4.1, tip], [4.4, away], [T, away]])); R.w = sst(t, 0.6, 0.95) * (1 - sst(t, T - 0.35, T));
    const burn = t < 2.05 ? -1 : Math.min(0.99, (t - 2.05) / 1.95);
    if (t > 1.0 && t < 4.75) { const inM = sst(t, 1.35, 1.75) * (1 - sst(t, 4.05, 4.3)), qh = _pY.clone(); const ps = R.p.clone().add(new THREE.Vector3(0, 0, 0.03).applyQuaternion(qh)).lerp(mouth, inM); it(5, ps, qh.slerp(qm, inM), burn, t < 1.95 ? 0 : pcA.slot); }
    pcA.ly = desk.yaw; pcA.lp = 0.12; pcA.lw = 0.5 * sst(t, 2.3, 2.8) * (1 - sst(t, 4.3, 4.9));
    snd(1, 1.0, () => beep(900, 0.03, 0.04, 'triangle')); snd(2, 2.0, () => { beep(2600, 0.03, 0.06, 'square'); setTimeout(() => beep(300, 0.25, 0.03, 'sawtooth'), 60); fxFlash(tip, 0xffa040, 1.6, 0.6, 0.3); sparkBurst(camPt(0, -0.07, -0.19), 6, null, 0.8, 1, 0.25, 1); });
    for (const [i, at] of [[3, 2.9], [4, 3.6], [5, 4.35]]) snd(i, at, () => { beep(140, 0.4, 0.02, 'sine'); const v = camDir(0, 0.1, -1).multiplyScalar(0.9); for (let j = 0; j < (i === 5 ? 9 : 4); j++) viSmoke(camPt((Math.random() - 0.5) * 0.02, -0.07, -0.14), 0.035, 0.4, v.clone().multiplyScalar(0.6 + Math.random() * 0.6)); });
  } else if (pcA.k === 'throw') {
    const a = camPt(0.14, -0.02, -0.16), b = camPt(0.08, -0.05, -0.5); R.p.copy(keyed(t, [[0.12, a], [0.22, b], [T, b]])); R.w = inout(0.1, 0.18);
    if (!pcA.done) it(7, R.p.clone(), _pQ.clone(), 1, 0);
  } else if (pcA.k === 'dart') {       // (v67) a kéz lenyúl a kis asztalra, felveszi a dárdát, és maga elé emeli
    const rest = camPt(0.2, -0.2, -0.34); R.p.copy(keyed(t, [[0.34, F.clone().add(new THREE.Vector3(0, 0.02, 0))], [0.42, F.clone().add(new THREE.Vector3(0, 0.02, 0))], [0.75, rest], [T, rest]])); R.w = inout(0.26, 0.12);
    if (t > 0.4) it(7, R.p.clone(), new THREE.Quaternion().setFromAxisAngle(_YAX, Math.PI / 2).slerp(_pQ, sst(t, 0.42, 0.75)), 1, 0);
    pcLook(F, 0.45 * sst(t, 0, 0.25) * (1 - sst(t, 0.45, 0.8)));
  } else if (pcA.k === 'place') {
    const a = camPt(0, -0.16, -0.3), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    R.p.copy(keyed(t, [[0.12, a], [0.35, F]])); R.w = inout(0.12, 0.2); if (!pcA.done) for (let i = 0; i < Math.min(4, pcA.n); i++) it(8, R.p.clone().add(new THREE.Vector3((i - (pcA.n - 1) / 2) * 0.03, -0.02, 0)), _pY.clone().multiply(q), 1, 0);
  } else { R.p.copy(F); R.w = pcA.k === 'gun' ? sst(t, 0, 0.28) : sst(t, 0, 0.25) * (1 - sst(t, 0.35, T)); }       // gomb / fegyver: odanyúl
  if (!pcA.done && t >= pcA.cbT) { pcA.done = true; if (pcA.cb) pcA.cb(); }
  if (t >= T) pcStop();
}
// a kéz helye PC-n az animáció szerint (updateDesk hívja, miután az alap pózt beállította)
function pcHandOverride(h, side) {
  let p = null, w = 0; const A = pcA.hand[side];
  if (A.w > 0) { p = A.p; w = A.w; }
  else if (side === 'right' && lb.pcHold && lb.revs[lbMyI()]) { p = lb.revs[lbMyI()].position; w = 1; }
  if (!p) return;
  _viA.copy(p); rig.updateMatrixWorld(true); rig.worldToLocal(_viA); _viA.sub(_viB.copy(HAND_OFFSET).applyQuaternion(_viQ.copy(_dq).multiply(DESK_HAND_Q))); h.grip.position.lerp(_viA, w);
}
function sgPCUse(o, s, code) {
  if (pcA.on || (code === 2 && sg.saw)) { beep(200, 0.05, 0.04); return false; }
  const m = sg.seats[o].items[s]; if (!m) return false;
  emit({ e: 'sgAct', a: 'busy' }); desk.gun = false;
  return pcPlay(['', 'beer', 'saw', 'glass', 'cig'][code], m.getWorldPosition(new THREE.Vector3()), () => emit({ e: 'sgAct', a: 'use', o, s }), { slot: 1 + o * SG.SLOTS + s, q: m.getWorldQuaternion(new THREE.Quaternion()), valid: sgMyTurnPC });
}
// ============================================================
//  VR: a tárgyakat tényleg a kezeddel használod. Markolat ("previous tool" / "cutter on/off") nyomva = a kezedben van.
//  SÖR: fejjel lefelé fordítod, kifolyik -> hat. Az üres üveget eldobhatod (széttörik). CIGI: ravasz = egy szál, a szádhoz teszed,
//  ott elég -> hat. FŰRÉSZ: a csövön húzogatod. NAGYÍTÓ: a puskához vagy a szemedhez tartod. VODKA: megiszod (száj) vagy kiöntöd.
// ============================================================
const vrH = { h: null, k: 0, o: 0, s: 0, slot: 0, p: 0, t: 0, used: false, vi: [], mouth: null, last: new THREE.Vector3() };
function vrFree() { if (vrH.h) vrH.h.busy = false; vrH.h = null; vrH.k = 0; vrH.used = false; }
function vrReset() { if (vrH.h) vrFree(); vrH.mouth = null; vrH.vi.length = 0; }
function vrTake(h, k, slot, o, s) { vrFree(); Object.assign(vrH, { h, k, slot, o, s, p: k === 1 ? 1.1 : k === 4 || k === 6 ? 1 : 0, t: 0, used: false }); h.busy = true; h.gripDown = false; vrH.last.copy(h.vis); haptic(h, 0.6, 50); beep(420, 0.04, 0.04, 'square'); }
const _vrQ = new THREE.Quaternion(), _qUpright = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
const _qSaw = basisQ(new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -1, 0)), _qLens = basisQ(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0));
function vrMouthPt() { getHead(_pH); camera.getWorldQuaternion(_pQ); return camPt(0, -0.075, -0.1); }
// üres üveg / pohár a kézben: elengedve eldobod
function vrEmpty(h, pos, q) { if (h.gripBtn && h.active) return false; const v = h.wvel.clone().multiplyScalar(1.4); throwBottle(vrH.k, pos, q, v); vrFree(); return true; }
function updateVRItems(dt, my, take) {
  vrH.vi.length = 0; if (desk.on) return;
  // a szádban égő cigi (a kezed már szabad)
  if (vrH.mouth) {
    const M = vrH.mouth; M.p += dt / 3.2; const mp = vrMouthPt(), q = _pQ.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, 0.08, 0)));
    vrH.vi.push({ k: 5, pos: mp, quat: q, p: Math.min(0.99, M.p), slot: M.slot });
    if (M.p >= 1) { vrH.mouth = null; emit({ e: 'sgAct', a: 'use', o: M.o, s: M.s }); const v = camDir(0, 0.1, -1).multiplyScalar(0.8); for (let j = 0; j < 8; j++) viSmoke(mp, 0.035, 0.4, v.clone().multiplyScalar(0.6 + Math.random() * 0.6)); }
  }
  if (!vrH.h) { if (!my) return; for (const h of hands) if (h.active && h.gripDown && !h.busy && !armGone(h) && h !== sg.hold) { take(h); if (vrH.h) break; } if (!vrH.h) return; }
  const h = vrH.h; h.ray.updateWorldMatrix(true, false); h.ray.getWorldQuaternion(_vrQ);
  const k = vrH.k, q = _vrQ.clone(), pos = h.vis.clone(), show = (kk, p, slot = vrH.slot) => vrH.vi.push({ k: kk, pos, quat: q, p, slot });
  if (k === 1 || k === 6) {
    pos.sub(_viA.set(0, k === 1 ? 0.07 : 0.03, 0).applyQuaternion(q)); const n = _viA.set(0, 1, 0).applyQuaternion(q).y;
    if (vrH.used) { if (!vrEmpty(h, pos, q)) show(k, 0, 0); return; }
    if (!my || !h.gripBtn || !h.active) { vrFree(); return; }
    const lip = _viB.set(0, k === 1 ? 0.19 : 0.06, 0).applyQuaternion(q).add(pos), drink = k === 6 && lip.distanceTo(vrMouthPt()) < 0.13;
    if (n < -0.3 || drink) {
      if (vrH.p > 1) { vrH.p = 1; beep(1500, 0.04, 0.07, 'square'); }
      vrH.p -= dt / (k === 1 ? 1.6 : 0.9); haptic(h, 0.15, 15); if (drink && Math.random() < 0.1) beep(160, 0.08, 0.08, 'sine');
      if (vrH.p <= 0) { vrH.p = 0; vrH.used = true; haptic(h, 1, 120); if (k === 1) emit({ e: 'sgAct', a: 'use', o: vrH.o, s: vrH.s }); else emit({ e: 'vkAct', a: 'drink', g: vrH.s }); }
    }
    show(k, vrH.p); return;
  }
  if (!my || !h.gripBtn || !h.active) { vrFree(); return; }      // elengedve visszakerül a helyére
  const use = () => { emit({ e: 'sgAct', a: 'use', o: vrH.o, s: vrH.s }); haptic(h, 1, 120); vrFree(); };
  if (k === 4) {
    q.multiply(_qUpright); show(4, 1);
    if (h.trigDown) { vrH.k = 5; vrH.p = -1; beep(900, 0.03, 0.05, 'triangle'); haptic(h, 0.5, 40); }
  } else if (k === 5) {
    pos.add(_viA.set(0, 0.02, 0.03).applyQuaternion(q)); show(5, -1);
    if (pos.distanceTo(vrMouthPt()) < 0.12) { vrH.mouth = { o: vrH.o, s: vrH.s, slot: vrH.slot, p: 0 }; emit({ e: 'sgAct', a: 'busy' }); vrH.vi.length = 0; fxFlash(pos, 0xffa040, 1.6, 0.6, 0.3); beep(2600, 0.03, 0.06, 'square'); haptic(h, 0.7, 60); vrFree(); }
  } else if (k === 2) {
    q.multiply(_qSaw); pos.sub(_viA.set(-0.06, 0.006, -0.008).applyQuaternion(q));
    const C = sawCutPt(new THREE.Vector3()), loc = _viB.copy(C).sub(pos).applyQuaternion(_viQ.copy(q).invert()), near = loc.x > -0.03 && loc.x < 0.18 && Math.abs(loc.y) < 0.06 && Math.abs(loc.z) < 0.07;
    const mv = Math.min(0.08, h.vis.distanceTo(vrH.last)); vrH.last.copy(h.vis);
    if (near && mv > 0.002) { vrH.t += mv; haptic(h, 0.5, 15); }
    show(2, near && mv > 0.002 ? 1 : 0); if (vrH.t > 0.8) use();                    // kb. 80 cm fűrészelés (oda-vissza húzogatva)
  } else if (k === 3) {
    q.multiply(_qLens); pos.sub(_viA.set(0.085, 0.008, 0).applyQuaternion(q)); getHead(_pH); show(3, 1);
    vrH.t = pos.distanceTo(sg.gun.position) < 0.3 || pos.distanceTo(_pH) < 0.2 ? vrH.t + dt : 0; if (vrH.t > 0.45) use();
  }
}
function vrHint() {
  if (vrH.mouth) return 'SZÍVOD A CIGIT...';
  if (!vrH.h) return '';
  if (vrH.used) return 'ÜRES! ELENGEDVE ELDOBHATOD';
  return ['', 'FORDÍTSD FEJJEL LEFELÉ, HOGY KIFOLYJON!', 'HÚZOGASD A FŰRÉSZT A PUSKA CSÖVÉN!', 'TARTSD A PUSKÁHOZ VAGY A SZEMEDHEZ!', 'RAVASZ: KIVESZEL EGY SZÁLAT', 'TEDD A SZÁDHOZ!', 'EMELD A SZÁDHOZ!'][vrH.k] || '';
}
// ============================================================
//  (v65) VODKA RULETT: max 6 fő a kerek asztalnál. Sorban mindenkit a dárc tábla elé dob a játék: 3 dárda. A dárda repülés közben mindig
//  esik egy kicsit. Aki a legkevesebb pontot dobja, 3 egyforma vodkás pohárból választ: az egyik azonnal megöl, az egyik nem csinál semmit,
//  az egyik részegít. A részeg feje magától mozog: 1 pohár alig, 2 érezhetően, 3-tól egyre durvábban. Az utolsó élő nyer.
// ============================================================
const VK = { N: 6, DARTS: 3, THROW_T: 30, DRINK_T: 25, BR: 0.36, POD: 0.25, G: 7, SPD: 14 };
const VK_B = new THREE.Vector3(RR.x - 3.35, 1.12, RR.z - 3.15), VK_L = new THREE.Vector3(RR.x + 0.05, 0.3, RR.z - 3.15);       // tábla közepe / dobó hely
const VK_T = new THREE.Vector3(VK_L.x - 0.24, 0.6, VK_L.z - 0.6);       // (v67) kis asztal a dobó hely mellett (jobb kéz felől): innen veszed el a dárdákat
const vkDartSpot = (i, out) => out.set(VK_T.x + 0.02, VK_T.y + 0.034, VK_T.z + (i - 1) * 0.07);
const VK_SEC = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5], VK_R = [0.037, 0.094, 0.582, 0.629, 0.953, 1];
const vk = { st: 'idle', t: 0, h: null, sc: [], left: 0, dr: [], lo: null, round: 0, n: 0, g: -1, q: [], cont: [], busy: 0, on: false, at: '', grp: null, glasses: [], darts: [], dartN: -1, vi: [], cur: 1, cd: 0, vrD: null, ring: null, sign: null, score: null, light: null, tilt: new THREE.Quaternion(), toast: '', toastT: 0 };
const vkSum = a => (a || []).reduce((x, y) => x + y, 0), vkMine = () => inRulett() && game.sub === 'vk', vkIdx = id => game.players.indexOf(id);
const vkCanThrow = () => vkMine() && vk.st === 'throw' && vk.h === myIdOr() && vk.left > 0 && gameT > vk.cd;
const vkCanDrink = () => vkMine() && vk.st === 'drink' && vk.lo === myIdOr();
function vkToast(t, s = 3) { vk.toast = t; vk.toastT = s; }
// a dárda útja: mindenkinél ugyanaz a számítás -> ugyanoda csapódik
function vkFly(p, v) {
  const at = t => new THREE.Vector3(p.x + v.x * t, p.y + v.y * t - VK.G / 2 * t * t, p.z + v.z * t); let t1 = v.x < -0.3 ? (VK_B.x - p.x) / v.x : 99;
  if (t1 > 0 && t1 < 5) { const q = at(t1), dy = q.y - VK_B.y, dz = q.z - VK_B.z; if (q.y > 0 && Math.abs(dy) < 0.62 && Math.abs(dz) < 0.62) {
    const r = Math.hypot(dy, dz) / VK.BR; let sc = 0, name = 'MELLÉ!';
    if (r < VK_R[0]) { sc = 50; name = 'BULL! 50'; } else if (r < VK_R[1]) { sc = 25; name = '25'; }
    else if (r <= 1) { let a = Math.atan2(-dz, dy); if (a < 0) a += Math.PI * 2; const s = VK_SEC[Math.floor((a / (Math.PI * 2) * 20) + 0.5) % 20], m = r > VK_R[2] && r < VK_R[3] ? 3 : r > VK_R[4] ? 2 : 1; sc = s * m; name = (m === 3 ? 'TRIPLA ' : m === 2 ? 'DUPLA ' : '') + s + (m > 1 ? ' = ' + sc : ''); }
    return { t: t1, p: q, sc, name, hit: true }; } }
  let t = 0; for (; t < 4; t += 0.02) { const q = at(t); if (q.y < 0.02 || Math.abs(q.x - RR.x) > RR.W / 2 - 0.05 || Math.abs(q.z - RR.z) > RR.W / 2 - 0.05) break; }
  return { t, p: at(t), sc: 0, name: 'MELLÉ!', hit: false };
}
// ---- host ----
function vkReset() { vk.st = 'init'; vk.t = 0.6; vk.h = null; vk.sc = []; vk.left = 0; vk.dr = []; vk.lo = null; vk.round = 0; vk.n = 0; vk.g = -1; vk.q = []; vk.at = ''; vk.cd = 0; vk.vrD = null; vk.pcD = false; vk.cur = 1; vk.toastT = 0; vkClearDarts(); vk.tilt.identity(); }
const vkSet = (st, t) => { vk.st = st; vk.t = t; game.sendT = 0; };
function vkRound() { vk.round++; vk.sc = game.players.map(() => []); vk.lo = null; vk.g = -1; vk.q = game.alive.slice(); for (let i = vk.q.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [vk.q[i], vk.q[j]] = [vk.q[j], vk.q[i]]; } vkNext(); }
function vkNext() {
  while (vk.q.length && !game.alive.includes(vk.q[0])) vk.q.shift();
  if (vk.q.length) { vk.h = vk.q.shift(); vk.left = VK.DARTS; vk.n++; vk.busy = 0; vkSet('throw', VK.THROW_T); return; }
  const al = game.alive.filter(id => vkIdx(id) >= 0); if (!al.length) return;
  const mn = Math.min(...al.map(id => vkSum(vk.sc[vkIdx(id)]))), c = al.filter(id => vkSum(vk.sc[vkIdx(id)]) === mn);
  vk.lo = c[Math.floor(Math.random() * c.length)]; vk.h = null; vkSet('score', 4.5);
}
function vkAuth(dt) {
  vk.t -= dt; if (!game.alive.length) return;
  switch (vk.st) {
    case 'init': if (vk.t <= 0) { vk.dr = game.players.map(() => 0); vkRound(); } break;
    case 'throw': if (!game.alive.includes(vk.h)) vkNext(); else if (vk.t <= 0) { vk.left = 0; vkSet('gap', 0.5); } break;
    case 'gap': if (vk.t <= 0) vkNext(); break;
    case 'score': if (vk.t <= 0) { if (!game.alive.includes(vk.lo)) { vkRound(); break; } vk.cont = ['die', 'no', 'drunk']; for (let i = 2; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [vk.cont[i], vk.cont[j]] = [vk.cont[j], vk.cont[i]]; } vk.busy = 0; vkSet('drink', VK.DRINK_T); } break;
    case 'drink': if (!game.alive.includes(vk.lo)) vkSet('after', 1.5); else if (vk.t <= 0) vkDrink(vk.lo, Math.floor(Math.random() * 3)); break;
    case 'after': if (vk.t <= 0) vkRound(); break;
  }
}
function vkDrink(id, g) { const r = vk.cont[g], i = vkIdx(id); if (!r) return; vk.g = g; if (r === 'drunk') vk.dr[i] = (vk.dr[i] | 0) + 1; emit({ e: 'vkDrank', by: id, g, r, dr: vk.dr[i] | 0 }); vkSet('after', 5); }
function onVKAct(ev) {
  if (!isAuth() || game.mode !== 'rr' || game.sub !== 'vk' || game.ph !== 'play') return;
  if (ev.a === 'throw' && vk.st === 'throw' && ev.from === vk.h && vk.left > 0 && [ev.p, ev.v].every(a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite))) {
    const f = vkFly(V3(ev.p), V3(ev.v)); vk.left--; vk.sc[vkIdx(ev.from)].push(f.sc); emit({ e: 'vkThrow', by: ev.from, p: ev.p, v: ev.v, n: vk.n });
    if (vk.left <= 0) vkSet('gap', Math.min(2, f.t) + 1.8); else { vk.t = Math.max(vk.t, 12); game.sendT = 0; }
  } else if (ev.a === 'drink' && vk.st === 'drink' && ev.from === vk.lo) vkDrink(ev.from, Math.max(0, Math.min(2, ev.g | 0)));
  else if (ev.a === 'busy' && vk.st === 'drink' && ev.from === vk.lo && vk.busy++ < 3) { vk.t = Math.max(vk.t, 6); game.sendT = 0; }
}
const vkState = () => [vk.st, vk.h, Math.round(vk.t * 10) / 10, vk.sc, vk.left, vk.dr, vk.lo, vk.round, vk.n, vk.g];
function vkApply(a) { const [st, h, t, sc, left, dr, lo, round, n, g] = a; vk.st = st; vk.h = h || null; vk.t = +t || 0; vk.sc = Array.isArray(sc) ? sc : []; vk.left = left | 0; vk.dr = Array.isArray(dr) ? dr : []; vk.lo = lo || null; vk.round = round | 0; vk.n = n | 0; vk.g = g == null ? -1 : g | 0; }
// ---- mindenkinél ----
function vkClearDarts() { for (const d of vk.darts) scene.remove(d.m); vk.darts.length = 0; }
function onVKThrow(ev) {
  if (!Array.isArray(ev.p) || !Array.isArray(ev.v)) return; const p = V3(ev.p), v = V3(ev.v), m = makeVI(7); m.scale.setScalar(1.35); m.position.copy(p); scene.add(m);
  vk.darts.push({ m, p, v, t: 0, f: vkFly(p, v), by: ev.by, done: false }); beep(500, 0.08, 0.03, 'sine');
}
function onVKDrank(ev) {
  const mine = ev.by === myIdOr(), nm = nameOf(ev.by); beep(150, 0.12, 0.08, 'sine');
  if (ev.r === 'no') vkToast(nm + ': SIMA VODKA, SEMMI BAJA', 4);
  else if (ev.r === 'drunk') { vkToast(nm + ': RÉSZEG LETT! (' + ev.dr + '. POHÁR)', 4); setTimeout(() => beep(90, 0.35, 0.07, 'sawtooth'), 500); }
  else { vkToast(nm + ': MÉRGEZETT VODKA!', 4); for (let i = 0; i < 4; i++) setTimeout(() => beep(130 - i * 18, 0.12, 0.1, 'sawtooth'), 250 + i * 230); if (mine) { me.flash = 0.6; setTimeout(() => { if (vkMine()) dieMe('s'); }, 1300); } }
}
const vkGlassPos = (seat, g, out) => { const a = rrSeatAng(seat), r = RR.R - 0.32, lx = (g - 1) * 0.17; return out.set(RR.x + Math.sin(a) * r + Math.cos(a) * lx, RR.top + 0.002, RR.z + Math.cos(a) * r - Math.sin(a) * lx); };
function vkBoardTex() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), R = S / 2 * 0.78, C = S / 2;
  g.fillStyle = '#0b0b0c'; g.beginPath(); g.arc(C, C, S / 2, 0, 7); g.fill(); g.strokeStyle = '#2a2a2c'; g.lineWidth = 10; g.beginPath(); g.arc(C, C, S / 2 - 6, 0, 7); g.stroke();
  for (let i = 0; i < 20; i++) {
    const a0 = (i - 0.5) / 20 * Math.PI * 2 - Math.PI / 2, a1 = a0 + Math.PI / 10, seg = (r0, r1, col) => { g.fillStyle = col; g.beginPath(); g.arc(C, C, r1 * R, a0, a1); g.arc(C, C, r0 * R, a1, a0, true); g.fill(); };
    const d = i % 2 === 0, base = d ? '#15130f' : '#e6d8b4', ring = d ? '#b01818' : '#0e6a34';
    seg(VK_R[1], VK_R[2], base); seg(VK_R[2], VK_R[3], ring); seg(VK_R[3], VK_R[4], base); seg(VK_R[4], VK_R[5], ring);
    const am = (a0 + a1) / 2; g.fillStyle = '#f2ecd8'; g.font = 'bold 62px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(VK_SEC[i], C + Math.cos(am) * R * 1.14, C + Math.sin(am) * R * 1.14);
  }
  g.fillStyle = '#0e6a34'; g.beginPath(); g.arc(C, C, VK_R[1] * R, 0, 7); g.fill(); g.fillStyle = '#c01818'; g.beginPath(); g.arc(C, C, VK_R[0] * R, 0, 7); g.fill();
  g.strokeStyle = 'rgba(200,205,210,0.8)'; g.lineWidth = 3; for (const r of VK_R) { g.beginPath(); g.arc(C, C, r * R, 0, 7); g.stroke(); }
  for (let i = 0; i < 20; i++) { const a = (i - 0.5) / 20 * Math.PI * 2; g.beginPath(); g.moveTo(C + Math.cos(a) * VK_R[1] * R, C + Math.sin(a) * VK_R[1] * R); g.lineTo(C + Math.cos(a) * R, C + Math.sin(a) * R); g.stroke(); }
  for (let i = 0; i < 500; i++) { g.fillStyle = 'rgba(0,0,0,' + Math.random() * 0.35 + ')'; const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * R; g.fillRect(C + Math.cos(a) * r, C + Math.sin(a) * r, 3, 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function vkBuild() {
  if (vk.grp) return; const g = new THREE.Group(); scene.add(g); vk.grp = g;
  const wood = new THREE.MeshPhongMaterial({ color: 0x4a2a14, shininess: 25, specular: 0x221100 }), dark = new THREE.MeshPhongMaterial({ color: 0x1a0e08, shininess: 30 }), B = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; };
  const px = VK_B.x - 0.06;      // fa hátlap deszkákból, kerettel, lábakkal
  for (let i = 0; i < 6; i++) B(0.04, 1.36, 0.222, px, VK_B.y, VK_B.z - 0.565 + i * 0.226, i % 2 ? wood : new THREE.MeshPhongMaterial({ color: 0x553118, shininess: 25 }));
  for (const s of [-1, 1]) { B(0.07, 1.46, 0.06, px, VK_B.y, VK_B.z + s * 0.71, dark); B(0.07, 0.06, 1.48, px, VK_B.y + s * 0.7, VK_B.z, dark); B(0.06, VK_B.y - 0.68, 0.08, px, (VK_B.y - 0.68) / 2, VK_B.z + s * 0.6, dark); B(0.5, 0.05, 0.08, px, 0.025, VK_B.z + s * 0.6, dark); }
  const fm = new THREE.MeshLambertMaterial({ map: vkBoardTex() }), bd = new THREE.Mesh(new THREE.CircleGeometry(VK.BR / 0.78, 48), fm); bd.position.set(VK_B.x, VK_B.y, VK_B.z); bd.rotation.y = Math.PI / 2; g.add(bd);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(VK.BR / 0.78 + 0.012, VK.BR / 0.78 + 0.012, 0.038, 48), dark); rim.rotation.z = Math.PI / 2; rim.position.set(VK_B.x - 0.021, VK_B.y, VK_B.z); g.add(rim);
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, VK.POD, 28), dark); pod.position.set(VK_L.x, VK.POD / 2, VK_L.z); g.add(pod);       // dobogó + dobó vonal
  const pt = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.012, 28), wood); pt.position.set(VK_L.x, VK.POD + 0.004, VK_L.z); g.add(pt); B(0.05, 0.006, 1.1, VK_L.x - 0.5, 0.008, VK_L.z, new THREE.MeshBasicMaterial({ color: 0xb01818 }));
  const bt = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.036, 0], [0.038, 0.01], [0.038, 0.15], [0.014, 0.2], [0.013, 0.255], [0.016, 0.257], [0.016, 0.275], [0, 0.275]].map(p => new THREE.Vector2(p[0], p[1])), 20), new THREE.MeshPhongMaterial({ color: 0xcfe8f4, transparent: true, opacity: 0.55, shininess: 180, specular: 0xffffff })); bt.position.set(RR.x, RR.top, RR.z); g.add(bt);
  const lt = cvTex(256, 128, (c, w, h) => { c.fillStyle = '#f2f2f2'; c.fillRect(0, 0, w, h); c.fillStyle = '#b01010'; c.fillRect(0, 0, w, 26); c.fillRect(0, h - 18, w, 18); c.font = 'bold 48px serif'; c.textAlign = 'center'; c.fillText('VODKA', w / 4, 80); c.fillText('VODKA', w * 3 / 4, 80); });
  const lab = new THREE.Mesh(new THREE.CylinderGeometry(0.0385, 0.0385, 0.07, 20, 1, true), new THREE.MeshLambertMaterial({ map: lt })); lab.position.set(RR.x, RR.top + 0.085, RR.z); g.add(lab);
  for (let i = 0; i < 3; i++) { const m = makeVI(6); m.userData.set(1); m.visible = false; g.add(m); vk.glasses.push(m); }
  {   // (v67) kis kerek faasztal tálcával, rajta a 3 dárda
    const C_ = (r0, r1, h, x, y, z, m, s = 28) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, s), m); o.position.set(x, y, z); g.add(o); return o; };
    const T = VK_T, brass = new THREE.MeshPhongMaterial({ color: 0xb08a3a, shininess: 90, specular: 0x886622 }), felt = new THREE.MeshLambertMaterial({ color: 0x164a2c });
    C_(0.2, 0.19, 0.028, T.x, T.y - 0.014, T.z, wood); C_(0.205, 0.205, 0.012, T.x, T.y - 0.034, T.z, dark);
    C_(0.022, 0.028, T.y - 0.07, T.x, (T.y - 0.07) / 2 + 0.03, T.z, dark, 12); C_(0.04, 0.03, 0.03, T.x, T.y - 0.055, T.z, brass, 16);
    for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 + 0.5, l = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.028, 0.035), dark); l.position.set(T.x + Math.cos(a) * 0.085, 0.032, T.z + Math.sin(a) * 0.085); l.rotation.y = -a; g.add(l); C_(0.016, 0.02, 0.018, T.x + Math.cos(a) * 0.165, 0.009, T.z + Math.sin(a) * 0.165, brass, 10); }
    B(0.27, 0.008, 0.22, T.x, T.y + 0.005, T.z, felt); for (const s of [-1, 1]) { B(0.286, 0.022, 0.01, T.x, T.y + 0.012, T.z + s * 0.113, dark); B(0.01, 0.022, 0.216, T.x + s * 0.138, T.y + 0.012, T.z, dark); }
    vk.tbl = []; for (let i = 0; i < 3; i++) { const m = makeVI(7); m.scale.setScalar(1.35); vkDartSpot(i, m.position); m.rotation.y = Math.PI / 2; g.add(m); vk.tbl.push(m); }
    vk.tblRing = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.006, 6, 36), new THREE.MeshBasicMaterial({ color: 0x46ff7a, fog: false })); vk.tblRing.rotation.x = Math.PI / 2; vk.tblRing.position.set(T.x, T.y - 0.01, T.z); g.add(vk.tblRing);
  }
  vk.ring = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.004, 6, 24), new THREE.MeshBasicMaterial({ color: 0x46ff7a, fog: false })); vk.ring.rotation.x = Math.PI / 2; g.add(vk.ring);
  vk.sign = lbTextSprite(0.95, 0.3); vk.sign.position.set(RR.x, RR.top + 0.85, RR.z); g.add(vk.sign);
  vk.score = lbTextSprite(0.8, 0.62); vk.score.position.set(VK_B.x + 0.05, VK_B.y + 0.15, VK_B.z + 1.2); vk.score.material.depthTest = true; g.add(vk.score);
  vk.light = addLight(new THREE.PointLight(0xffe2b0, 0, 7, 1.3)); vk.light.position.set(VK_B.x + 1.3, 2.3, VK_B.z + 0.3);
}
function vkHide() { if (!vk.on) return; vk.on = false; vk.grp.visible = false; vk.light.intensity = 0; vk.at = ''; vk.vi.length = 0; vk.vrD = null; vkClearDarts(); vk.tilt.identity(); if (rrEnv.curtain) rrEnv.curtain.visible = rrEnv.ceilDark.visible = true; }
function vkMove(where) {
  vk.at = where; vk.tilt.identity(); desk.yaw = desk.pitch = 0; vk.vrD = null; vk.pcD = false; vrReset(); if (pcA.on) pcStop();
  if (where === 'line') { teleportTo(VK_L, Math.PI / 2); game.seat = rig.position.clone(); game.seatAdj = true; game.seatSnap = true; game.seatHead = VK_L.clone(); }
  else rrSit(lbSeatOf(vkIdx(myIdOr()), game.players.length));
}
function vkThrowDart(p, v) { vk.cd = gameT + 0.7; vk.sentL = vk.left; vk.pcD = false; emit({ e: 'vkAct', a: 'throw', p: A3(p), v: A3(v) }); }
function updateVK(dt) {
  vkBuild(); if (!vk.on) { vk.on = true; vk.grp.visible = true; if (rrEnv.curtain) rrEnv.curtain.visible = rrEnv.ceilDark.visible = false; }
  if (!isAuth()) vk.t -= dt; if (vk.toastT > 0) vk.toastT -= dt; rr.h = null; rr.st = 'spin'; rr.hold = null; vk.light.intensity = 6;
  const me_ = myIdOr(), mi = vkIdx(me_), now = performance.now();
  // a dobó a tábla előtt áll, mindenki más az asztalnál ül
  if (vkMine() && mi >= 0 && vk.st !== 'init' && vk.st !== 'idle') { const want = (vk.st === 'throw' || vk.st === 'gap') && vk.h === me_ ? 'line' : 'seat'; if (!vk.at) vk.at = 'seat'; if (vk.at !== want) vkMove(want); }
  if (vk.st === 'throw' && vk.dartN !== vk.n) { vk.dartN = vk.n; vkClearDarts(); vk.cd = gameT + 0.4; }
  for (const d of vk.darts) {
    if (d.done) continue; d.t += dt; const t = Math.min(d.t, d.f.t), vy = d.v.y - VK.G * t;
    d.m.position.set(d.p.x + d.v.x * t, d.p.y + d.v.y * t - VK.G / 2 * t * t, d.p.z + d.v.z * t); d.m.quaternion.setFromUnitVectors(_viA.set(0, 0, -1), _viB.set(d.v.x, vy, d.v.z).normalize());
    if (d.t >= d.f.t) { d.done = true; d.m.position.copy(d.f.p).addScaledVector(_viB, -0.085); beep(d.f.hit ? 190 : 420, 0.06, 0.1, d.f.hit ? 'square' : 'triangle'); vkToast(nameOf(d.by) + ': ' + d.f.name, 2); }
  }
  // dobás
  vk.vi.length = 0;
  if (vkCanThrow()) {
    if (desk.on) { if (!pcA.on && vk.pcD) vk.vi.push({ k: 7, pos: handBySide('right').vis.clone(), quat: camera.getWorldQuaternion(new THREE.Quaternion()), p: 1, slot: 0 }); }
    else {       // (v67) VR: a kis asztalról markolod fel a dárdát, dobó mozdulat közben elengeded (dobás nélkül elengedve visszakerül)
      if (!vk.vrD) for (const h of hands) if (h.active && h.gripDown && !armGone(h) && Math.hypot(h.vis.x - VK_T.x, h.vis.z - VK_T.z) < 0.27 && Math.abs(h.vis.y - VK_T.y - 0.06) < 0.24) { vk.vrD = h; haptic(h, 0.6, 50); beep(1400, 0.03, 0.04, 'triangle'); break; }
      const h = vk.vrD;
      if (h) {
        if (h.gripBtn && h.active) vk.vi.push({ k: 7, pos: h.vis.clone(), quat: h.ray.getWorldQuaternion(new THREE.Quaternion()), p: 1, slot: 0 });
        else { vk.vrD = null; const v = h.wvel.clone(); if (v.length() > 0.8) { v.multiplyScalar(2.2); if (v.length() > 15) v.setLength(15); if (v.length() < 5) v.setLength(5); vkThrowDart(h.vis, v); haptic(h, 0.7, 50); } }
      }
    }
  } else if (!(vk.st === 'throw' && vk.h === me_)) { vk.vrD = null; vk.pcD = false; }
  {   // az asztalon lévő dárdák: ami még nincs eldobva és nincs kézben
    const thr = vk.st === 'throw', far = net.remotes.get(vk.h), held = vk.h === me_ ? !!vk.vrD || vk.pcD || (pcA.on && pcA.k === 'throw' && !pcA.done) || (gameT < vk.cd && vk.sentL === vk.left) : !!(far && (far.vi || []).some(v => v && v.k === 7));
    const n = thr ? vk.left - (held ? 1 : 0) : vk.st === 'gap' ? 0 : 3; vk.tbl.forEach((m, i) => { m.visible = i < n; });
    vk.tblRing.visible = thr && vk.h === me_ && !held && vk.left > 0; if (vk.tblRing.visible) vk.tblRing.scale.setScalar(1 + 0.05 * Math.sin(now * 0.008));
  }
  // poharak a vesztes előtt
  const li = vkIdx(vk.lo), gl = (vk.st === 'drink' || vk.st === 'after') && li >= 0, seat = gl ? lbSeatOf(li, game.players.length) : 0;
  vk.glasses.forEach((m, g) => { m.visible = gl && g !== vk.g; if (gl) vkGlassPos(seat, g, m.position); });
  const dk = vkCanDrink(); vk.ring.visible = dk && desk.on && !pcA.on; if (vk.ring.visible) { vkGlassPos(seat, vk.cur, vk.ring.position); vk.ring.position.y += 0.004; vk.ring.scale.setScalar(1 + 0.08 * Math.sin(now * 0.008)); }
  updateVRItems(dt, dk, h => { let b = -1, bd = 0.13; for (let g = 0; g < 3; g++) { const d = vkGlassPos(seat, g, _viC).distanceTo(h.vis); if (d < bd) { bd = d; b = g; } } if (b >= 0) { vrTake(h, 6, 101 + b, 0, b); emit({ e: 'vkAct', a: 'busy' }); } });
  // feliratok
  const sec = Math.max(0, Math.ceil(vk.t));
  lbSpriteText(vk.sign, vk.toastT > 0 ? vk.toast.replace(': ', '\n') : vk.st === 'throw' || vk.st === 'gap' ? 'DOB: ' + nameOf(vk.h) + '\n' + vk.left + ' DÁRDA' : vk.st === 'score' ? 'LEGKEVESEBB PONT:\n' + nameOf(vk.lo) + ' ISZIK!' : vk.st === 'drink' ? nameOf(vk.lo) + '\nVÁLASZT POHARAT ' + sec : 'VODKA RULETT', vk.st === 'score' || vk.st === 'drink' ? '#ff6a5a' : '#9adcff');
  lbSpriteText(vk.score, (vk.round || 1) + '. KÖR\n' + game.players.map((id, i) => (vk.h === id ? '> ' : '') + nameOf(id).slice(0, 10) + (game.alive.includes(id) ? ': ' + vkSum(vk.sc[i]) + (vk.dr[i] ? ' ~' + vk.dr[i] : '') : ': X')).join('\n'), '#ffe14a');
}
// részegség: a fejed magától mozog. [yaw, pitch, roll] radiánban
function vkSway() {
  const l = vkMine() ? vk.dr[vkIdx(myIdOr())] | 0 : 0; if (!l) return null;
  const A = [0, 0.028, 0.08, 0.17, 0.24, 0.31][Math.min(5, l)], t = gameT;
  return [A * (Math.sin(t * 0.8) + 0.5 * Math.sin(t * 1.7 + 1)), A * 0.65 * (Math.sin(t * 1.1 + 2) + 0.4 * Math.sin(t * 2.3)), A * 0.8 * Math.sin(t * 0.6 + 0.5)];
}
function vkTiltVR() {         // VR: a világ dől / fordul a fejed körül (kisebb mértékben, mint PC-n)
  const s = vkSway(); if (!s || desk.on) return;
  getHead(_viA); camera.getWorldQuaternion(_viQ); _pE.setFromQuaternion(_viQ, 'YXZ');
  const yq = new THREE.Quaternion().setFromAxisAngle(_YAX, _pE.y), l = new THREE.Quaternion().setFromEuler(new THREE.Euler(s[1] * 0.5, s[0] * 0.6, s[2] * 0.6, 'YXZ'));
  vk.tilt.copy(yq).multiply(l).multiply(yq.invert()); rig.quaternion.premultiply(vk.tilt); rig.updateMatrixWorld(true); getHead(_viB); rig.position.add(_viA.sub(_viB)); rig.updateMatrixWorld(true);
}
function vkMouse() {          // PC bal klikk: dobás / a kiválasztott pohár megivása
  if (!(game.mode === 'rr' && game.sub === 'vk' && game.ph === 'play' && game.mine)) return false;
  if (pcA.on) return true;
  if (vkCanThrow() && !vk.pcD) pcPlay('dart', vkDartSpot(Math.max(0, Math.min(2, vk.left - 1)), _viA), () => { if (vkCanThrow()) { vk.pcD = true; beep(1400, 0.03, 0.04, 'triangle'); } }, { valid: vkCanThrow });   // (v67) előbb elveszi az asztalról
  else if (vkCanThrow()) pcPlay('throw', _viA, () => {
    if (!vkCanThrow()) return; const H = getHead(new THREE.Vector3()), d = camera.getWorldDirection(new THREE.Vector3()), q = camera.getWorldQuaternion(new THREE.Quaternion()), o = new THREE.Vector3(0.08, -0.05, -0.45).applyQuaternion(q).add(H);
    const aim = H.addScaledVector(d, d.x < -0.2 ? (VK_B.x - H.x) / d.x : 4), v = aim.sub(o).normalize().multiplyScalar(VK.SPD); v.y += (Math.random() - 0.5) * 0.3; v.z += (Math.random() - 0.5) * 0.3; vkThrowDart(o, v);
  });
  else if (vkCanDrink()) { const g = vk.cur, m = vk.glasses[g]; emit({ e: 'vkAct', a: 'busy' }); pcPlay('vodka', m.position.clone(), () => emit({ e: 'vkAct', a: 'drink', g }), { slot: 101 + g, valid: vkCanDrink }); }
  return true;
}
function vkDeskKey(k) {
  if (!vkMine() || (k !== 'arrowleft' && k !== 'arrowright')) return false;
  if (vkCanDrink() && !pcA.on) { vk.cur = (vk.cur + (k === 'arrowright' ? 1 : 2)) % 3; beep(560, 0.03, 0.03, 'triangle'); } return true;
}
function vkHudText() {
  const me_ = myIdOr(), sec = Math.max(0, Math.ceil(vk.t)); if (!game.alive.includes(me_)) return 'VODKA RULETT'; const hint = vrHint(); if (hint) return hint;
  if (vk.toastT > 0) return vk.toast;
  if (vk.st === 'throw' && vk.h === me_) return (desk.on ? (vk.pcD ? 'BAL KLIKK: DOBÁS - CÉLOZZ KICSIT FÖLÉ! ' : 'BAL KLIKK: VEDD FEL A DÁRDÁT AZ ASZTALRÓL ') : (vk.vrD ? 'LENDÍTSD ÉS ENGEDD EL! ' : 'MARKOLJ FEL EGY DÁRDÁT A KIS ASZTALRÓL! ')) + vk.left + ' DÁRDA, ' + sec;
  if (vk.st === 'drink' && vk.lo === me_) return (desk.on ? '←→ POHÁR, BAL KLIKK: MEGISZOD ' : 'FOGJ MEG EGY POHARAT (MARKOLAT) ÉS IDD MEG! ') + sec;
  if (vk.st === 'score') return 'LEGKEVESEBB PONT: ' + nameOf(vk.lo); if (vk.st === 'drink') return nameOf(vk.lo) + ' POHARAT VÁLASZT...';
  return vk.h ? 'DOB: ' + nameOf(vk.h) : 'VODKA RULETT';
}

// --- kijelzők: szavazó fal + saját HUD ---
function drawBoard() {
  const g = boardCanvas.getContext('2d'), Wd = BOARD_W, Hd = BOARD_H;
  g.fillStyle = '#10140f'; g.fillRect(0, 0, Wd, Hd);
  g.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < Hd; y += 4) g.fillRect(0, y, Wd, 2);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const sec = Math.max(0, Math.ceil(game.t)), vc = game.vc || [0, 0], vcT = 'SZAVAZOTT: ' + vc[0] + '/' + vc[1];   // (v65)
  const boxF = (x, y, w, h, title, n, col) => {
    g.strokeStyle = col; g.lineWidth = 8; g.strokeRect(x, y, w, h);
    g.fillStyle = col; g.font = 'bold 64px monospace'; const tl = title.split('\n'); tl.forEach((s, i) => g.fillText(s, x + w / 2, y + h * 0.38 + (i - (tl.length - 1) / 2) * 66));   // (v67) két soros cím is lehet
    g.font = 'bold 40px monospace'; g.fillStyle = '#e8ffe0'; g.fillText(n + ' SZAVAZAT', x + w / 2, y + h * 0.75);
  };
  if (game.ph === 'vote' || game.ph === 'idle') {
    g.fillStyle = '#ffb43d'; g.font = 'bold 54px monospace'; g.fillText('SZAVAZZ: MIT JÁTSSZUNK?', Wd / 2, 60);
    boxF(24, 120, 310, 280, 'PVP', game.tally.pvp, '#ff4a3a');
    boxF(357, 120, 310, 280, 'BE THE\nMONSTER', game.tally.hs, '#4aa8ff');
    boxF(690, 120, 310, 280, 'OROSZ\nRULETT', game.tally.rr, '#3ddc5a');
    g.fillStyle = '#e8ffe0'; g.font = 'bold 46px monospace';
    g.fillText(game.ph === 'idle' ? 'VÁRAKOZÁS JÁTÉKOSOKRA...' : 'MÉG ' + sec + ' MP   ' + vcT, Wd / 2, 470);
  } else if (game.ph === 'map') {
    g.fillStyle = '#ffb43d'; g.font = 'bold 54px monospace'; g.fillText('JÁTÉK: ' + (game.mode === 'pvp' ? 'PVP' : 'BE THE MONSTER'), Wd / 2, 60);
    g.fillStyle = '#e8ffe0'; g.font = 'bold 44px monospace'; g.fillText('SZAVAZZ PÁLYÁT:', Wd / 2, 130);
    MAPS.forEach((mp, i) => boxF(Wd / 2 - 230 + (i - (MAPS.length - 1) / 2) * 480, 170, 460, 240, mp.name, game.tally.m[i] || 0, '#ffb43d'));
    g.fillStyle = '#e8ffe0'; g.font = 'bold 46px monospace'; g.fillText('MÉG ' + sec + ' MP   ' + vcT, Wd / 2, 470);
  } else if (game.ph === 'sub') {
    g.fillStyle = '#3ddc5a'; g.font = 'bold 54px monospace'; g.fillText('JÁTÉK: OROSZ RULETT', Wd / 2, 60);
    g.fillStyle = '#e8ffe0'; g.font = 'bold 44px monospace'; g.fillText('MILYEN LEGYEN?', Wd / 2, 130);
    const sb = (i, title, sub, col) => { const x = 18 + i * 251, c = x + 117; g.strokeStyle = col; g.lineWidth = 8; g.strokeRect(x, 170, 235, 240); g.fillStyle = col; const tl = title.split('\n'); g.font = `bold ${tl.length > 1 ? 42 : 46}px monospace`; tl.forEach((s, k) => g.fillText(s, c, 228 + (k - (tl.length - 1) / 2) * 46)); g.font = 'bold 23px monospace'; g.fillText(sub, c, 298); g.font = 'bold 32px monospace'; g.fillStyle = '#e8ffe0'; g.fillText((game.tally.s[i] || 0) + ' SZAVAZAT', c, 372); };
    sb(0, 'RANDOM', '(REVOLVER)', '#3ddc5a'); sb(1, 'UTOLSÓ\nTÖLTÉNY', '(PUSKA, MAX 4)', '#c77dff'); sb(2, 'BLÖFF', '(KÁRTYA, MAX 6)', '#ff9a3a'); sb(3, 'VODKA\nRULETT', '(DARTS, MAX 6)', '#5ac0ff');
    g.fillStyle = '#e8ffe0'; g.font = 'bold 46px monospace'; g.fillText('MÉG ' + sec + ' MP   ' + vcT, Wd / 2, 470);
  } else if (game.ph === 'end') {
    g.fillStyle = '#ffb43d'; g.font = 'bold 60px monospace'; g.fillText('JÁTÉK VÉGE', Wd / 2, 140);
    g.fillStyle = '#e8ffe0'; g.font = 'bold 70px monospace'; g.fillText(game.result || '', Wd / 2, 290);
    g.font = 'bold 40px monospace'; g.fillText('ÚJ SZAVAZÁS ' + sec + ' MP MÚLVA', Wd / 2, 450);
  }
  boardTex.needsUpdate = true;
}
const hudCanvas = document.createElement('canvas'); hudCanvas.width = 1024; hudCanvas.height = 256;
const hudTex = new THREE.CanvasTexture(hudCanvas); hudTex.colorSpace = THREE.SRGBColorSpace;
const hud = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.08), new THREE.MeshBasicMaterial({ map: hudTex, transparent: true, depthTest: false }));
hud.position.set(0, -0.12, -0.4); hud.renderOrder = 1001; hud.visible = false; camera.add(hud);
const blindFx = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide, depthTest: false }));
blindFx.renderOrder = 1000; blindFx.visible = false; camera.add(blindFx);
function drawHud() {
  hud.visible = game.mine && game.ph === 'play' && !(game.mode === 'rr' && game.sub === 'lb');   // (v65) BLÖFF: nincs felirat a lapok előtt
  if (game.mode === 'rr' && hud.visible) boardT = Math.min(boardT, 0.1);
  if (!hud.visible) return;
  const g = hudCanvas.getContext('2d'); g.clearRect(0, 0, 1024, 256);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 44px monospace';
  const tm = Math.max(0, Math.ceil(game.mode === 'hs' && game.hideT > 0 ? game.hideT : game.t - (game.mode === 'hs' && game.hideT <= 0 ? 0 : 0)));
  const mmss = Math.floor(tm / 60) + ':' + String(tm % 60).padStart(2, '0');
  let txt;
  if (game.mode === 'rr') txt = rrHudText();
  else if (game.mode === 'pvp') txt = 'PVP  ÉLET: ' + game.hp + '  ' + mmss;
  else if (game.seekers.includes(myIdOr())) txt = game.hideT > 0 ? 'SZÖRNY - VÁRJ ' + Math.ceil(game.hideT) : 'SZÖRNY  ' + mmss;
  else txt = (game.hideT > 0 ? 'BÚJJ EL! ' + Math.ceil(game.hideT) : 'BÚJÓ  ' + mmss);
  hudText(g, txt, game.mode === 'pvp' ? '#ff6a5a' : game.mode === 'rr' ? '#6dff8a' : '#7fc4ff');
  hudTex.needsUpdate = true;
}
// (v63) a HUD szöveg mindig teljesen látszik: sortörés (max 3 sor) + automatikus betűméret, sötét keret
function hudText(g, txt, col) {
  const W_ = 1024, H_ = 256, words = trL(String(txt || '')).split(/\s+/).filter(Boolean);
  let fs = 72, lines = [];
  for (; fs >= 26; fs -= 4) {
    g.font = 'bold ' + fs + 'px monospace'; lines = []; let cur = '';
    for (const w of words) { const tr = cur ? cur + ' ' + w : w; if (g.measureText(tr).width > W_ - 40 && cur) { lines.push(cur); cur = w; } else cur = tr; }
    if (cur) lines.push(cur);
    if (lines.length * fs * 1.15 <= H_ - 20 && lines.every(l => g.measureText(l).width <= W_ - 40)) break;
  }
  const lh = fs * 1.15, h = lines.length * lh + 24, y0 = (H_ - h) / 2;
  let wMax = 0; for (const l of lines) wMax = Math.max(wMax, g.measureText(l).width);
  g.fillStyle = 'rgba(0,0,0,0.72)'; g.fillRect((W_ - wMax) / 2 - 22, y0, wMax + 44, h);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = Math.max(4, fs * 0.12); g.strokeStyle = 'rgba(0,0,0,0.9)'; g.fillStyle = col;
  lines.forEach((l, i) => { const y = y0 + 12 + lh * (i + 0.5); g.strokeText(l, W_ / 2, y); g.fillText(l, W_ / 2, y); });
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
  gm.update(dt); gm2.update(dt);
  // a pályán sötétebb, sűrűbb köd (komor, félelmetes hangulat)
  { const mm = mapAt(rig.position), fc = mm ? mm.fog : dl && inDL(rig.position) ? (inSafe8(rig.position) ? SAFE_FOG : dl.fog) : LOBBY_FOG; scene.fog.color.lerp(desk.on ? _pcFog.copy(fc.c).multiplyScalar(pcLum) : fc.c, Math.min(1, dt * 3));
    if (desk.on) { const L = mm ? 0.22 : inDL(rig.position) ? (inSafe8(rig.position) ? 0.7 : 0.2) : inSandArea(rig.position) ? 0.4 : 1.2; pcLum += (L - pcLum) * Math.min(1, dt * 3); renderer.toneMappingExposure = pcLum; } scene.fog.near += (fc.n - scene.fog.near) * Math.min(1, dt * 3); scene.fog.far += (fc.f - scene.fog.far) * Math.min(1, dt * 3); scene.background.copy(scene.fog.color); }
}

// ============================================================
//  (v45) HORROR RÉTEG MINDENHOL: véres falfeliratok, kéznyomok, vonszolás nyomok, karcolt strigulák,
//  lógó kábelek, lebegő por, mély zúgás + távoli csattanások, és egy árnyalak, ami eltűnik, ha ránézel
// ============================================================
// (v46) kézzel / ujjal, vérrel írt szöveg: saját vonalas betűk (nem betűtípus), vékony, remegő vonallal,
//  minden betű más (méret, dőlés, magasság), a vonal elején vastagabb (nyomás), a végén elvékonyodik,
//  körülötte vércseppek, fröccsenés, lefolyások
const HAND_GLYPH = (() => {
  const O = [[0.5, 0], [0.12, 0.12], [0, 0.5], [0.12, 0.88], [0.5, 1], [0.88, 0.88], [1, 0.5], [0.88, 0.12], [0.5, 0]];
  const P = [[0, 1], [0, 0], [0.72, 0], [0.95, 0.14], [0.95, 0.36], [0.72, 0.5], [0, 0.5]];
  const U = [[0, 0], [0, 0.75], [0.25, 1], [0.75, 1], [1, 0.75], [1, 0]];
  const g = {
    A: [[[0, 1], [0.5, 0], [1, 1]], [[0.22, 0.6], [0.8, 0.6]]],
    B: [[[0, 1], [0, 0], [0.7, 0], [0.85, 0.12], [0.85, 0.35], [0.65, 0.48], [0, 0.48]], [[0.65, 0.48], [0.92, 0.62], [0.92, 0.88], [0.7, 1], [0, 1]]],
    C: [[[0.95, 0.15], [0.75, 0], [0.3, 0], [0.05, 0.25], [0.05, 0.75], [0.3, 1], [0.75, 1], [0.95, 0.85]]],
    D: [[[0, 0], [0, 1], [0.6, 1], [0.92, 0.75], [0.92, 0.25], [0.6, 0], [0, 0]]],
    E: [[[0.9, 0], [0, 0], [0, 1], [0.9, 1]], [[0, 0.5], [0.7, 0.5]]],
    F: [[[0.9, 0], [0, 0], [0, 1]], [[0, 0.5], [0.7, 0.5]]],
    G: [[[0.95, 0.15], [0.75, 0], [0.3, 0], [0.05, 0.25], [0.05, 0.75], [0.3, 1], [0.75, 1], [0.95, 0.8], [0.95, 0.55], [0.55, 0.55]]],
    H: [[[0, 0], [0, 1]], [[1, 0], [1, 1]], [[0, 0.5], [1, 0.5]]],
    I: [[[0.5, 0], [0.5, 1]]],
    J: [[[0.8, 0], [0.8, 0.8], [0.6, 1], [0.25, 1], [0.05, 0.8]]],
    K: [[[0, 0], [0, 1]], [[0.9, 0], [0, 0.58]], [[0.3, 0.4], [0.95, 1]]],
    L: [[[0, 0], [0, 1], [0.85, 1]]],
    M: [[[0, 1], [0, 0], [0.5, 0.6], [1, 0], [1, 1]]],
    N: [[[0, 1], [0, 0], [1, 1], [1, 0]]],
    O: [O], P: [P], Q: [O, [[0.6, 0.7], [1, 1.05]]], R: [P, [[0.4, 0.5], [0.95, 1]]],
    S: [[[0.95, 0.12], [0.7, 0], [0.3, 0], [0.05, 0.15], [0.05, 0.38], [0.3, 0.5], [0.7, 0.5], [0.95, 0.62], [0.95, 0.88], [0.7, 1], [0.3, 1], [0.05, 0.88]]],
    T: [[[0, 0], [1, 0]], [[0.5, 0], [0.5, 1]]],
    U: [U], V: [[[0, 0], [0.5, 1], [1, 0]]], W: [[[0, 0], [0.25, 1], [0.5, 0.4], [0.75, 1], [1, 0]]],
    X: [[[0, 0], [1, 1]], [[1, 0], [0, 1]]], Y: [[[0, 0], [0.5, 0.5], [1, 0]], [[0.5, 0.5], [0.5, 1]]], Z: [[[0, 0], [1, 0], [0, 1], [1, 1]]],
    '1': [[[0.2, 0.2], [0.55, 0], [0.55, 1]]],
    '6': [[[0.85, 0.05], [0.4, 0.1], [0.1, 0.5], [0.1, 0.85], [0.4, 1], [0.8, 0.9], [0.9, 0.65], [0.6, 0.5], [0.2, 0.6]]],
    '?': [[[0.1, 0.2], [0.3, 0], [0.75, 0], [0.95, 0.2], [0.9, 0.4], [0.5, 0.6], [0.5, 0.75]], [[0.5, 0.95], [0.53, 0.98]]],
    '!': [[[0.5, 0], [0.5, 0.72]], [[0.5, 0.95], [0.53, 0.98]]],
  };
  const ac = [[0.42, -0.1], [0.7, -0.3]], dbl = [[[0.28, -0.1], [0.45, -0.32]], [[0.6, -0.1], [0.77, -0.32]]], uml = [[[0.3, -0.2], [0.33, -0.17]], [[0.7, -0.2], [0.73, -0.17]]];
  g['Á'] = [...g.A, ac]; g['É'] = [...g.E, ac]; g['Í'] = [...g.I, ac]; g['Ó'] = [O, ac]; g['Ú'] = [U, ac];
  g['Ö'] = [O, ...uml]; g['Ü'] = [U, ...uml]; g['Ő'] = [O, ...dbl]; g['Ű'] = [U, ...dbl];
  return g;
})();
function scaryTextTex(text, w = 1024, h = 320) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.clearRect(0, 0, w, h); g.lineCap = 'round'; g.lineJoin = 'round';
  const chars = [...trL(text).toUpperCase()];
  const plan = chars.map(ch => ({ ch, s: 0.8 + Math.random() * 0.42, rot: (Math.random() - 0.5) * 0.25, dy: (Math.random() - 0.5) * 0.16, sl: 0.05 + Math.random() * 0.22, wf: ch === 'I' || ch === 'Í' || ch === '1' || ch === '!' ? 0.25 : 0.62 + Math.random() * 0.22, gap: 0.16 + Math.random() * 0.16 }));
  let total = 0; for (const p of plan) total += p.ch === ' ' ? 0.5 : (p.wf + p.gap) * p.s;
  const H = Math.min(h * 0.5, (w * 0.9) / total);          // betű magasság (px)
  let x = (w - total * H) / 2;
  const base = h * 0.32;
  const drips = [], blobs = [];
  for (const p of plan) {
    if (p.ch === ' ') { x += 0.5 * H; continue; }
    const strokes = HAND_GLYPH[p.ch]; const lh = H * p.s, lw = lh * p.wf;
    const ox = x, oy = base + p.dy * H + (H - lh) * 0.5; x += (p.wf + p.gap) * lh;
    if (!strokes) continue;
    const red = 80 + Math.floor(Math.random() * 50);
    const cr = Math.cos(p.rot), sr = Math.sin(p.rot);
    const tf = (u, v) => { const px = (u - 0.5) * lw - (v - 0.5) * lh * p.sl, py = (v - 0.5) * lh; return [ox + lw / 2 + px * cr - py * sr, oy + lh / 2 + px * sr + py * cr]; };
    const wob = lh * 0.022;
    for (const st of strokes) {
      // felbontjuk kis darabokra, remeg a kéz
      const pts = [];
      for (let k = 0; k < st.length - 1; k++) {
        const [u0, v0] = st[k], [u1, v1] = st[k + 1], n = Math.max(2, Math.ceil(Math.hypot((u1 - u0) * lw, (v1 - v0) * lh) / 7));
        for (let s = 0; s < n; s++) { const t = s / n; const [X, Y] = tf(u0 + (u1 - u0) * t, v0 + (v1 - v0) * t); pts.push([X + (Math.random() - 0.5) * wob, Y + (Math.random() - 0.5) * wob]); }
      }
      { const [u, v] = st[st.length - 1]; const [X, Y] = tf(u, v); pts.push([X, Y]); }
      const w0 = lh * (0.055 + Math.random() * 0.03);             // vékony vonal
      for (let k = 0; k < pts.length - 1; k++) {
        const t = k / (pts.length - 1), pr = 1.15 - 0.55 * t + (Math.random() - 0.5) * 0.25;   // nyomás: elején vastagabb
        g.strokeStyle = `rgba(${red},${4 + Math.floor(Math.random() * 6)},6,${0.75 + Math.random() * 0.2})`;
        g.lineWidth = Math.max(1.2, w0 * pr);
        g.beginPath(); g.moveTo(pts[k][0], pts[k][1]); g.lineTo(pts[k + 1][0], pts[k + 1][1]); g.stroke();
      }
      // a vonal elején egy kis paca (ahol az ujj belenyomódott)
      blobs.push([pts[0][0], pts[0][1], w0 * (0.55 + Math.random() * 0.4), red]);
      // lefolyás: a lefelé álló vonalak aljáról, vagy a pacából
      if (Math.random() < 0.55) { const q = pts.reduce((m, p) => p[1] > m[1] ? p : m, pts[0]); drips.push({ x: q[0], y: q[1], L: 8 + Math.pow(Math.random(), 1.5) * h * 0.45, wd: w0 * (0.35 + Math.random() * 0.35), red }); }
    }
  }
  for (const [bx, by, br, red] of blobs) { g.fillStyle = `rgba(${red},5,7,0.8)`; g.beginPath(); g.ellipse(bx, by, br, br * (0.8 + Math.random() * 0.5), Math.random() * 3, 0, 7); g.fill(); }
  for (const d of drips) {
    g.strokeStyle = `rgba(${d.red},6,8,0.85)`; g.lineWidth = d.wd;
    g.beginPath(); g.moveTo(d.x, d.y); let yy = d.y, xx = d.x; while (yy < d.y + d.L) { yy += 6; xx += (Math.random() - 0.5) * 0.8; g.lineTo(xx, yy); } g.stroke();
    g.fillStyle = `rgba(${d.red},6,8,0.9)`; g.beginPath(); g.ellipse(xx, yy + d.wd * 0.4, d.wd * 0.9, d.wd * 1.3, 0, 0, 7); g.fill();   // csepp a végén
  }
  // vércseppek és fröccsenés a szöveg körül
  for (let i = 0; i < 45; i++) {
    const px = w * 0.05 + Math.random() * w * 0.9, py = h * (0.08 + Math.random() * 0.75), r = 1 + Math.pow(Math.random(), 2.5) * 7;
    g.fillStyle = `rgba(${80 + Math.floor(Math.random() * 40)},5,7,${0.55 + Math.random() * 0.4})`;
    g.beginPath(); g.ellipse(px, py, r, r * (1 + Math.random() * 0.8), Math.random() * 3, 0, 7); g.fill();
    if (r > 4 && Math.random() < 0.5) { g.strokeStyle = g.fillStyle; g.lineWidth = r * 0.5; g.beginPath(); g.moveTo(px, py); g.lineTo(px, py + 10 + Math.random() * 40); g.stroke(); }   // lefolyó csepp
  }
  for (let i = 0; i < 3; i++) {   // egy-két nagyobb fröccs csillag
    const cx = w * (0.1 + Math.random() * 0.8), cy = h * (0.15 + Math.random() * 0.6);
    g.fillStyle = 'rgba(90,5,7,0.75)'; g.beginPath(); g.arc(cx, cy, 4 + Math.random() * 5, 0, 7); g.fill();
    for (let k = 0; k < 10; k++) { const a = Math.random() * 6.28, d = 8 + Math.random() * 30; g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0.8 + Math.random() * 2.5, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}function tallyTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  g.strokeStyle = 'rgba(30,26,22,0.85)'; g.lineWidth = 4; g.lineCap = 'round';
  for (let grp = 0; grp < 5; grp++) { const x0 = 12 + grp * 48; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(x0 + i * 9, 30 + Math.random() * 6); g.lineTo(x0 + i * 9 + (Math.random() - 0.5) * 4, 100 + Math.random() * 6); g.stroke(); } g.beginPath(); g.moveTo(x0 - 4, 90); g.lineTo(x0 + 34, 40); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildHorror() {
  const txt = (s, w, h, pos, n, rot = 0) => addDecal(scaryTextTex(s), w, h, pos, n, { rotZ: rot, opacity: 0.92 });
  // LOBBY
  txt('NE NÉZZ HÁTRA', 2.4, 0.75, V(-7.98, 1.55, -3.0), V(1, 0, 0), 0.03);
  txt('SEGÍTSÉG', 2.6, 0.85, V(-4.2, 1.75, -7.98), V(0, 0, 1), -0.05);
  addDecal(bloodTex(41, 'hand'), 0.9, 0.9, V(-7.98, 1.1, 4.8), V(1, 0, 0), { opacity: 0.85 });
  addDecal(bloodTex(42, 'trail'), 3.2, 1.3, V(-3.6, 0.004, 5.4), V(0, 1, 0), { rotZ: 0.4, opacity: 0.85 });
  addDecal(bloodTex(43, 'splat'), 1.3, 1.3, V(-5.4, 0.005, 6.4), V(0, 1, 0), { opacity: 0.9 });
  addDecal(tallyTex(), 1.0, 0.5, V(4.5, 1.2, -7.98), V(0, 0, 1));
  addDecal(TX.scratchDecal(91), 1.0, 1.3, V(7.98, 1.0, 5.6), V(-1, 0, 0), { opacity: 0.9 });
  // ELŐTÉR
  txt('ŐK ITT VANNAK', 2.2, 0.7, V(13.29, 2.1, -1.8), V(-1, 0, 0), 0.02);
  addDecal(bloodTex(44, 'hand'), 0.8, 0.8, V(9.4, 1.0, -3.09), V(0, 0, 1), { opacity: 0.8 });
  addDecal(bloodTex(45, 'trail'), 2.4, 1.0, V(10.6, 0.004, 1.0), V(0, 1, 0), { rotZ: 1.5, opacity: 0.8 });
  // SAND BOX
  txt('FUSS', 2.4, 0.8, V(13.5, 4.3, SB.z1 - 0.01), V(0, 0, -1), -0.04);
  txt('MÉG ÉLEK?', 2.6, 0.8, V(SB.x1 - 0.01, 4.0, 22.5), V(-1, 0, 0), 0.05);
  addDecal(tallyTex(), 1.2, 0.6, V(8.21, 1.5, 12.0), V(1, 0, 0));
  // JÁTÉK VÁRÓ
  txt('NEM JUTSZ KI', 2.6, 0.8, V(43.5, 2.6, GL.z1 - 0.01), V(0, 0, -1), 0.02);
  addDecal(bloodTex(46, 'splat'), 1.4, 1.4, V(47.2, 0.004, GL.z1 - 2.4), V(0, 1, 0), { opacity: 0.85 });
  addDecal(bloodTex(47, 'hand'), 0.8, 0.8, V(GL.x0 + 0.01, 1.2, GL.z0 + 2.4), V(1, 0, 0), { opacity: 0.8 });
  // OROSZ RULETT terem
  txt('6 KAMRA  1 GOLYÓ', 3.0, 0.8, V(RR.x, 2.4, RR.z + RR.W / 2 - 0.01), V(0, 0, -1), -0.02);
  addDecal(bloodTex(48, 'splat'), 1.6, 1.6, V(RR.x - 2.2, 0.004, RR.z + 1.4), V(0, 1, 0), { opacity: 0.85 });
  // lógó, szakadt kábelek a SAND BOX-ban és az előtérben (szikrázó véggel)
  const cab = new THREE.MeshLambertMaterial({ color: 0x151515 });
  for (const [x, z, L] of [[12.5, 16.5, 1.8], [27, 12, 2.2], [31.5, 22.5, 1.5], [11.6, 1.2, 1.4]]) {
    const top = z < 3.2 ? 4.0 : SB.H;
    const curve = new THREE.CatmullRomCurve3([V(x, top - 0.02, z), V(x + 0.15, top - L * 0.5, z + 0.1), V(x + 0.05, top - L, z - 0.05)]);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.016, 6), cab));
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, depthWrite: false }));
    tip.position.set(x + 0.05, top - L, z - 0.05); scene.add(tip);
    horror.tips.push(tip);
  }
  // lebegő por
  const N = 260, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 12; pos[i * 3 + 1] = Math.random() * 4; pos[i * 3 + 2] = (Math.random() - 0.5) * 12; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  horror.dust = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbdb39a, size: 0.018, transparent: true, opacity: 0.55, depthWrite: false }));
  horror.dust.frustumCulled = false; scene.add(horror.dust);
  // árnyalak: magas, vékony, fekete, halványan izzó szemekkel
  const blk = new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.93, fog: true });
  const sh = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.17, 1.7, 8), blk); body.position.y = 0.95; sh.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), blk); head.scale.set(0.85, 1.25, 0.9); head.position.y = 2.0; sh.add(head);
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 1.35, 6), blk); arm.position.set(s * 0.19, 1.05, 0.02); arm.rotation.z = s * 0.06; sh.add(arm);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff2a1a, fog: false })); eye.position.set(s * 0.05, 2.03, 0.12); sh.add(eye);
  }
  sh.visible = false; scene.add(sh); horror.shadow = sh;
}
const horror = { tips: [], dust: null, shadow: null, next: 40 + Math.random() * 40, showT: 0, lookT: 0, drone: null, creakT: 12 };
// az árnyalak lehetséges helyei (csak abban a teremben, ahol vagy, és messze tőled)
const SHADOW_SPOTS = [[-6.6, -6.6], [6.6, -6.6], [-6.6, 6.6], [6.6, 6.6], [9.4, 35.5], [28.6, 11.5], [55.2, 42.2], [33.0, 42.0], [50.0, 10.0], [55.4, 5.8], [47.0, 5.0], [49.2, 5.2], [49.2, -5.2]];
const _hz = new THREE.Vector3(), _hz2 = new THREE.Vector3();
function sameRoom(a, b) { const r = p => p.x > -8 && p.x < 8 && p.z > -8 && p.z < 8 ? 1 : inSandArea(p) ? 2 : inGLArea(p) ? 3 : 0; const ra = r(a); return ra !== 0 && ra === r(b); }
function startDrone() {
  try {
    const ac = ensureAudio(); if (ac.state !== 'running') return;
    const g = ac.createGain(); g.gain.value = 0.0; g.connect(masterOut());
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180; lp.connect(g);
    for (const f of [41, 41.7, 61.5]) { const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(lp); o.start(); }
    // zaj (szellőző süvítés)
    const nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ns = ac.createBufferSource(); ns.buffer = nb; ns.loop = true; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.7; const ng = ac.createGain(); ng.gain.value = 0.25; ns.connect(bp).connect(ng).connect(g); ns.start();
    horror.drone = { g, ac };
  } catch (e) { horror.drone = { g: null }; }
}
// távoli fém csattanás / nyikorgás (térben, véletlen irányból)
function distantCreak() {
  try {
    if (ensureAudio().state !== 'running') return;
    getHead(_hz); const a = Math.random() * 6.28; _hz.x += Math.cos(a) * 9; _hz.z += Math.sin(a) * 9; _hz.y += 1.5; const p = _hz.clone();
    if (Math.random() < 0.5) playSound('creak', p, 0.9);
    else for (let k = 0, n = Math.random() < 0.5 ? 1 : 3; k < n; k++) setTimeout(() => playSound('slam', p, 0.9), k * 450);      // valami nekiment egy fémajtónak
  } catch (e) {}
}
function updateHorror(dt, t) {
  // szikrázó kábelvégek
  for (const s of horror.tips) { const on = Math.random() < 0.08; s.visible = on; if (on) s.scale.setScalar(0.6 + Math.random()); }
  // por: a fejed körül lebeg (körbe teker)
  getHead(_hz);
  if (horror.dust) {
    const a = horror.dust.geometry.attributes.position, arr = a.array;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i] += Math.sin(t * 0.3 + i) * 0.02 * dt; arr[i + 1] -= 0.02 * dt; arr[i + 2] += Math.cos(t * 0.27 + i) * 0.02 * dt;
      if (arr[i] - _hz.x > 6) arr[i] -= 12; else if (arr[i] - _hz.x < -6) arr[i] += 12;
      if (arr[i + 2] - _hz.z > 6) arr[i + 2] -= 12; else if (arr[i + 2] - _hz.z < -6) arr[i + 2] += 12;
      if (arr[i + 1] < 0) arr[i + 1] += 4.5; else if (arr[i + 1] > 4.5) arr[i + 1] -= 4.5;
    }
    a.needsUpdate = true;
    horror.dust.visible = !mapAt(_hz);
  }
  // mély zúgás (halkan, a pályán kicsit hangosabban), távoli zajok
  if (!horror.drone) { if (audioCtx && audioCtx.state === 'running') startDrone(); }
  else if (horror.drone.g) { const want = me.dead ? 0.0 : mapAt(_hz) ? 0.05 : 0.032; horror.drone.g.gain.value += (want - horror.drone.g.gain.value) * Math.min(1, dt * 2); }
  horror.creakT -= dt; if (horror.creakT <= 0) { horror.creakT = 14 + Math.random() * 26; distantCreak(); }
  // árnyalak
  const sh = horror.shadow; if (!sh) return;
  if (sh.visible) {
    horror.showT -= dt;
    camera.getWorldDirection(_hz2); _hz2.y = 0; _hz2.normalize();
    const to = _hz.clone().sub(sh.position).multiplyScalar(-1); to.y = 0; const dist = to.length(); to.divideScalar(Math.max(dist, 1e-3));
    sh.lookAt(_hz.x, sh.position.y, _hz.z);
    if (to.dot(_hz2) > 0.95) horror.lookT += dt; else horror.lookT = 0;
    if (horror.lookT > 0.35 || dist < 4.5 || horror.showT <= 0 || !sameRoom(_hz, sh.position)) {
      sh.visible = false; horror.next = 45 + Math.random() * 60;
      if (horror.lookT > 0.35 || dist < 4.5) { beep(55, 0.6, 0.06, 'sawtooth'); beep(37, 0.9, 0.05, 'square'); }
    }
    return;
  }
  horror.next -= dt;
  if (horror.next > 0 || me.dead || game.mine) return;
  const cand = SHADOW_SPOTS.filter(([x, z]) => { _hz2.set(x, 0, z); return sameRoom(_hz, _hz2) && Math.hypot(x - _hz.x, z - _hz.z) > 7; });
  if (!cand.length) { horror.next = 10; return; }
  const [x, z] = cand[Math.floor(Math.random() * cand.length)];
  sh.position.set(x, 0, z); sh.visible = true; horror.showT = 6 + Math.random() * 4; horror.lookT = 0;
}

// ============================================================
//  (v51) KALAP LABOR – kalapbolt a lobby déli ajtaja mögött
//  Szobrok (a játékos kőből, a kalappal a fején), mellettük KÉPES gomb = kiválasztás,
//  KASSZA (megveszed pontokért), TÜKÖR (felveszed / leveszed). Pontok: 500 induló, kör után +100 / +25.
// ============================================================
const SHOP = { x0: -8, x1: 8, z0: 8.2, z1: 21.6, H: 4.5 };
const shop = { trySide: {}, sel: '', msg: 'VÁLASSZ KALAPOT A SZOBROKNÁL!', dyn: [], zone: null, statues: [], spots: [], thumbs: null, glow: {}, price: {}, scr: {}, mirror: null };
function cTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
function speck(g, w, h, n, a) { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * a})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } }
// képernyő (canvas), amit újra lehet rajzolni
function shopScreen(key, w, h, pw, ph, pos, normal) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: t }));
  m.position.copy(pos).addScaledVector(normal, 0.012); m.lookAt(_tmpV.copy(m.position).add(normal)); scene.add(m); shop.dyn.push(m);
  shop.scr[key] = { c, g: c.getContext('2d'), t };
  return m;
}
function scrText(g, s, x, y, px, col, align = 'center', maxW = 9999) {
  g.fillStyle = col; g.textAlign = align; g.textBaseline = 'middle'; let p = px; g.font = `bold ${p}px Arial, sans-serif`;
  const mw = g.measureText(s).width; if (mw > maxW) { p = Math.max(10, Math.floor(p * maxW / mw)); g.font = `bold ${p}px Arial, sans-serif`; }
  g.fillText(s, x, y);
}
function scrBg(g, w, h, edge = '#3dff7a') {
  g.fillStyle = '#0d1512'; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(61,255,122,0.05)'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
  g.strokeStyle = edge; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12);
}
const note8 = (g, n, x, y, px, al = 'center', pre = '') => { if (ECO) ECO.money(g, 0, n, x, y, px, al, pre); };      // (v68) zöld bankjegy ikon + szám
function drawShopScreens() {
  const sel = HAT_BY_KEY[shop.sel], wear = HAT_BY_KEY[me.hat], wearF = HAT_BY_KEY[me.face];
  { const S = shop.scr.till; if (S) { const { g, c } = S, w = c.width, h = c.height; scrBg(g, w, h);
    scrText(g, 'KASSZA', w / 2, 46, 52, '#3dff7a');
    if (sel) { scrText(g, sel.name, w / 2, 120, 50, '#ffffff', 'center', w - 40); if (me.ownHats.has(sel.k)) scrText(g, 'MÁR A TIÉD', w / 2, 180, 46, '#7dffb0'); else note8(g, sel.price, w / 2, 180, 50); }
    else scrText(g, 'NINCS KIVÁLASZTVA', w / 2, 150, 40, '#9fb3a8');
    note8(g, me.points, w - 40, 46, 46, 'right');
    scrText(g, shop.msg, w / 2, 312, 32, '#ffb35a', 'center', w - 40);
    S.t.needsUpdate = true; } }
  { const S = shop.scr.mirror; if (S) { const { g, c } = S, w = c.width, h = c.height; scrBg(g, w, h);
    scrText(g, 'TÜKÖR', w / 2, 40, 44, '#3dff7a');
    const tr = HAT_BY_KEY[me.tryHat], trF = HAT_BY_KEY[me.tryFace];
    scrText(g, 'KALAP: ' + (tr ? tr.name + ' (PRÓBA)' : wear ? wear.name : '-') + '   ARC: ' + (trF ? trF.name + ' (PRÓBA)' : wearF ? wearF.name : '-'), w / 2, 100, 26, (tr || trF) ? '#7fe0ff' : '#ffffff', 'center', w - 30);
    scrText(g, 'KIVÁLASZTVA: ' + (sel ? sel.name : '-'), w / 2, 150, 28, '#ffe14a', 'center', w - 30);
    note8(g, me.points, w / 2, 200, 34);
    S.t.needsUpdate = true; } }
  { const S = shop.scr.wall; if (S) { const { g, c } = S, w = c.width, h = c.height; scrBg(g, w, h);
    scrText(g, 'KALAP LABOR', w / 2, 80, 96, '#3dff7a');
    note8(g, me.points, w * 0.2, 180, 50); scrText(g, 'NYERÉS', w * 0.44, 182, 38, '#ffffff'); note8(g, 100, w * 0.58, 180, 42, 'center', '+'); scrText(g, 'VERESÉG', w * 0.76, 182, 38, '#ffffff'); note8(g, 25, w * 0.91, 180, 42, 'center', '+');
    S.t.needsUpdate = true; } }
  for (const h of HATS) { const pm = shop.price[h.k]; if (!pm) continue; const own = me.ownHats.has(h.k), want = own ? 'own' : 'buy';
    if (pm.userData.st !== want) { pm.userData.st = want; pm.material.map = own || !ECO ? signTex(h.name, 'A TIÉD', '#7dffb0', '#141a16', 0.4 / 0.13) : ECO.priceTex(h.name, 0, h.price, 0.4 / 0.13); if (!own && !ECO) pm.userData.st = ''; pm.material.needsUpdate = true; } }
  for (const h of HATS) { const gm = shop.glow[h.k]; if (gm) gm.color.setHex(h.k === shop.sel ? 0xffe14a : wornIn(h.slot) === h.k ? 0x7dffb0 : 0x2fbf6a); }
  // (v54) a tükör alatti gombok széle: sárga = rajtad, kék = próbálod, zöld = a tiéd, szürke = még nem vetted meg
  for (const h of HATS) { const sm = shop.trySide[h.k]; if (!sm) continue; const c = wornIn(h.slot) === h.k && !tryIn(h.slot) ? 0xffe14a : tryIn(h.slot) === h.k ? 0x46c8ff : me.ownHats.has(h.k) ? 0x2fbf6a : 0x6a706c; sm.color.setHex(c); sm.emissive.setHex(c); }
}
// (v54) tükör alatti kalap gomb: a tiéd = felveszed (váltás), nem a tiéd = felpróbálod (csak a tükörben, a boltban)
function shopTry(k) {
  const h = HAT_BY_KEY[k]; if (!h) return;
  shop.sel = k;
  const s = h.slot;
  if (me.ownHats.has(k)) {   // a tiéd: felveszed / ha már rajtad van, leveszed
    setTry(s, '');
    if (wornIn(s) === k) { setWorn(s, ''); shop.msg = 'LEVETTED: ' + h.name; } else { setWorn(s, k); shop.msg = 'FELVETTED: ' + h.name; }
    saveHatState();
  } else { setTry(s, tryIn(s) === k ? '' : k); shop.msg = tryIn(s) ? 'FELPRÓBÁLTAD! MEGVEHETED A KASSZÁNÁL.' : 'LEVETTED A PRÓBÁT.'; }
  drawShopScreens();
}
function shopSelect(k) { shop.sel = k; const h = HAT_BY_KEY[k]; shop.msg = me.ownHats.has(k) ? 'A TIÉD! A TÜKÖRNÉL VEDD FEL.' : 'A KASSZÁNÁL MEGVEHETED.'; drawShopScreens(); }
function shopBuy() {
  const h = HAT_BY_KEY[shop.sel];
  if (!h) shop.msg = 'ELŐBB VÁLASSZ EGY KALAPOT!';
  else if (me.ownHats.has(h.k)) shop.msg = 'EZ MÁR A TIÉD! A TÜKÖRNÉL VEDD FEL.';
  else if (me.points < h.price) { shop.msg = 'NINCS ELÉG PAPÍRPÉNZED (MÉG ' + (h.price - me.points) + ' KELL)'; beep(140, 0.2, 0.06, 'sawtooth'); }
  else { me.points -= h.price; me.ownHats.add(h.k); if (tryIn(h.slot) === h.k) { setWorn(h.slot, h.k); setTry(h.slot, ''); } saveHatState(); shop.msg = 'MEGVETTED! A TÜKÖRNÉL VEDD FEL.'; beep(660, 0.1, 0.05, 'square'); beep(990, 0.14, 0.05, 'square'); }
  drawShopScreens();
}
function shopWear() {
  const h = HAT_BY_KEY[shop.sel];
  if (!h) shop.msg = 'ELŐBB VÁLASSZ EGY KALAPOT!';
  else if (!me.ownHats.has(h.k)) shop.msg = 'ELŐBB VEDD MEG A KASSZÁNÁL!';
  else { setWorn(h.slot, h.k); setTry(h.slot, ''); saveHatState(); shop.msg = 'FELVETTED: ' + h.name; }
  drawShopScreens();
}
// LEVESZEM: előbb a próbát, aztán a kiválasztottat (ha rajtad van), különben mindent
function shopTakeOff() {
  const sel = HAT_BY_KEY[shop.sel];
  if (me.tryHat || me.tryFace) { me.tryHat = me.tryFace = ''; shop.msg = 'LEVETTED A PRÓBÁT.'; }
  else if (sel && wornIn(sel.slot) === sel.k) { setWorn(sel.slot, ''); saveHatState(); shop.msg = 'LEVETTED: ' + sel.name; }
  else if (me.hat || me.face) { me.hat = me.face = ''; saveHatState(); shop.msg = 'MINDENT LEVETTÉL.'; }
  drawShopScreens();
}
// képes gomb (a sapka képe van a gombon)
function makePicButton(pos, normal, tex, onPress, sideOut) {
  const g = new THREE.Group(); g.position.copy(pos); g.quaternion.setFromUnitVectors(_Z, normal.clone().normalize()); scene.add(g);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.04), btnRingMat); plate.position.z = 0.02; g.add(plate);
  const side = new THREE.MeshLambertMaterial({ color: 0x2fbf6a, emissive: 0x2fbf6a, emissiveIntensity: 0.25 });
  const face = new THREE.MeshBasicMaterial({ map: tex });
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.19, 0.04), [side, side, side, side, face, side]); cap.position.z = 0.08; g.add(cap);
  if (sideOut) sideOut.m = side;
  const b = { g, cap, center: pos.clone().addScaledVector(normal, 0.08), onPress, cool: 0, pressT: 0, inside: new Set() };
  buttons.push(b); shop.dyn.push(g); return b;
}
function buildHatShop() {
  const n0 = scene.children.length;
  const { x0, x1, z0, z1, H } = SHOP, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0;
  const floorM = new THREE.MeshLambertMaterial({ map: cTex(256, 256, (g, w, h) => { g.fillStyle = '#d9ddd8'; g.fillRect(0, 0, w, h); speck(g, w, h, 1400, 0.06); g.fillStyle = '#a9afa9'; g.fillRect(0, 0, w, 3); g.fillRect(0, 0, 3, h); }, [W / 1.2, D / 1.2]) });
  const wallM = new THREE.MeshLambertMaterial({ map: cTex(256, 256, (g, w, h) => { g.fillStyle = '#e6ebe6'; g.fillRect(0, 0, w, h); speck(g, w, h, 900, 0.04); g.fillStyle = '#c3cbc4'; g.fillRect(0, 0, 3, h); g.fillRect(0, h - 3, w, 3); }, [8, 2]) });
  const ceilM = new THREE.MeshLambertMaterial({ map: cTex(128, 128, (g, w, h) => { g.fillStyle = '#eef1ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#b7beb8'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); }, [W / 1.2, D / 1.2]) });
  const greenM = new THREE.MeshLambertMaterial({ color: 0x2fbf6a, emissive: 0x1d8a48, emissiveIntensity: 0.6 });
  const darkM = new THREE.MeshLambertMaterial({ color: 0x2a302d });
  const plinthM = new THREE.MeshLambertMaterial({ map: cTex(128, 128, (g, w, h) => { g.fillStyle = '#f1f3f0'; g.fillRect(0, 0, w, h); speck(g, w, h, 300, 0.05); g.fillStyle = '#c9d0ca'; g.fillRect(0, h - 10, w, 10); }) });
  const runnerM = new THREE.MeshLambertMaterial({ map: cTex(128, 512, (g, w, h) => { g.fillStyle = '#1f6e43'; g.fillRect(0, 0, w, h); speck(g, w, h, 1500, 0.1); g.fillStyle = '#ffd23a'; g.fillRect(0, 0, 8, h); g.fillRect(w - 8, 0, 8, h); g.fillStyle = 'rgba(255,255,255,0.12)'; for (let y = 0; y < h; y += 64) g.fillRect(24, y, w - 48, 2); }) });
  const glassM = new THREE.MeshPhongMaterial({ color: 0xcfe8e0, transparent: true, opacity: 0.25, shininess: 120, specular: 0xffffff, depthWrite: false });
  const liqM = new THREE.MeshBasicMaterial({ color: 0x38e07a, transparent: true, opacity: 0.75 });
  // padló, plafon, falak
  addBox(W, 0.2, D, 0, -0.1, cz, floorM);
  addBox(W, 0.2, D, 0, H + 0.1, cz, ceilM);
  addBox(0.2, H, D, x0 - 0.1, H / 2, cz, wallM); addBox(0.1, H, D, x1 + 0.047, H / 2, cz, wallM);      // (v67) vékonyabb: a másik oldala a SAND BOX fala (eddig a két fal egy helyen volt és összeolvadt)
  addBox(W + 0.38, H, 0.2, 0, H / 2, z1 + 0.1, wallM);
  // az északi (lobby) fal bolt felőli burkolata, ajtónyílással (x -1.2..1.2, 3 m magas)
  addBox(6.8, H, 0.02, -4.6, H / 2, z0 + 0.01, wallM, false); addBox(6.8, H, 0.02, 4.6, H / 2, z0 + 0.01, wallM, false); addBox(2.4, H - 3.0, 0.02, 0, 3.0 + (H - 3.0) / 2, z0 + 0.01, wallM, false);
  // lábazat + zöld csík körben
  for (const [w, d, x, z] of [[W, 0.04, 0, z1 - 0.02], [0.04, D, x0 + 0.02, cz], [0.04, D, x1 - 0.02, cz], [6.8, 0.04, -4.6, z0 + 0.04], [6.8, 0.04, 4.6, z0 + 0.04]]) {
    addBox(w, 0.22, d, x, 0.11, z, darkM, false); addBox(w, 0.1, d, x, 3.3, z, greenM, false);
  }
  // ajtókeret (mindkét oldalon sárga-fekete) + felirat a lobbyban
  for (const z of [7.92, 8.28]) { for (const s of [-1, 1]) addBox(0.15, 3.1, 0.16, s * 1.28, 1.55, z, M.hazard, false); addBox(2.71, 0.16, 0.16, 0, 3.08, z, M.hazard, false); }
  addSign('KALAP LABOR', 'PONTOKÉRT KALAPOK', 2.3, 0.62, V(0, 3.98, 7.99), V(0, 0, -1), '#3dff7a');
  // zöld futószőnyeg a bejárattól a kasszáig
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 10.6), runnerM); m.rotation.x = -Math.PI / 2; m.position.set(0, 0.004, z0 + 0.2 + 5.3); scene.add(m); }
  // mennyezeti lámpatestek + fények
  for (const x of [-3.4, 0, 3.4]) for (const z of [11.2, 15.0, 18.8]) { addBox(1.3, 0.06, 0.5, x, H - 0.03, z, darkM, false); addBox(1.2, 0.02, 0.4, x, H - 0.065, z, M.lamp, false); }
  for (const [x, z] of [[0, 11.5], [0, 17.5]]) { const l = addLight(new THREE.PointLight(0xf2fff4, 3.2, 12, 1.2)); l.position.set(x, H - 0.4, z); }
  // csövek a plafon alatt
  addCyl(0.07, D, -7.5, H - 0.25, cz, M.pipe, 'z'); addCyl(0.05, D, -7.25, H - 0.3, cz, M.pipeGrey, 'z'); addCyl(0.07, D, 7.5, H - 0.25, cz, M.pipeGrey, 'z');
  // labor tartályok zöld folyadékkal a falak mentén
  for (const [x, z] of [[-7.35, 10.8], [-7.35, 14.6], [-7.35, 18.4], [7.35, 10.8], [7.35, 14.6]]) {
    addCyl(0.42, 0.22, x, 0.11, z, darkM, 'y', 18); addCyl(0.42, 0.22, x, 2.31, z, darkM, 'y', 18);
    addCyl(0.36, 1.98, x, 1.21, z, liqM, 'y', 18); addCyl(0.4, 2.0, x, 1.21, z, glassM, 'y', 18);
    lobbyColliders.push(box3(x - 0.43, 0, z - 0.43, x + 0.43, 2.45, z + 0.43));
  }
  addSign('KALAPOK', 'NYOMD MEG A GOMBOT A SZOBORNÁL', 3.0, 0.6, V(x0 + 0.01, 3.0, 14.6), V(1, 0, 0), '#3dff7a');
  addSign('KALAPOK', 'NYOMD MEG A GOMBOT A SZOBORNÁL', 3.0, 0.6, V(x1 - 0.01, 3.0, 12.7), V(-1, 0, 0), '#3dff7a');
  // ---- szobor talapzatok (2 sor, a sor felé néznek) + képes gomb + név / ár ----
  shop.thumbs = hatThumbs(renderer);
  HATS.forEach((h, i) => {
    const row = i < 6 ? -1 : 1, j = i % 6, x = row * 3.4, z = 9.95 + j * 1.7, face = -row;    // face: a talapzat a sor (x = 0) felé néz
    addBox(0.95, 0.5, 0.95, x, 0.25, z, plinthM);
    const gm = new THREE.MeshLambertMaterial({ color: 0x2fbf6a, emissive: 0x2fbf6a, emissiveIntensity: 0.55 }); shop.glow[h.k] = gm;
    addBox(0.99, 0.03, 0.99, x, 0.515, z, gm, false);
    blobShadow(x, z, 1.5, 1.5);
    // pulpitus a talapzat előtt
    const lx = x + face * 0.42, lz = z - 0.85;                      // a szobor mellett (nem takarja)
    addBox(0.07, 0.92, 0.07, lx, 0.46, lz, darkM, false); addBox(0.34, 0.03, 0.34, lx, 0.015, lz, darkM, false);
    const n = V(face * Math.cos(0.6), Math.sin(0.6), 0);           // ferde lap, fel és a sor felé néz
    const top = V(lx, 0.98, lz);
    { const p = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.03, 0.44), darkM); p.position.copy(top); p.quaternion.setFromUnitVectors(V(0, 1, 0), n); scene.add(p); }
    makePicButton(top.clone().addScaledVector(n, 0.015).add(V(0, 0.045, 0)), n, shop.thumbs[h.k], () => shopSelect(h.k));
    // név + ár a lap alsó szélén
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.13), new THREE.MeshBasicMaterial({ map: signTex(h.name, '', '#5fe08a', '#141a16', 0.4 / 0.13) }));
    lab.position.set(lx + face * 0.13, 0.84, lz); lab.lookAt(_tmpV.set(lx + face * 2, 0.84 + 1.2, lz)); scene.add(lab); shop.dyn.push(lab); shop.price[h.k] = lab;
    shop.spots.push({ k: h.k, slot: h.slot, x, z, face, top: 0.53 });
  });
  // ---- KASSZA a terem végén ----
  addBox(4.2, 1.0, 0.8, 0, 0.5, 20.2, plinthM);
  addBox(4.32, 0.05, 0.92, 0, 1.025, 20.2, darkM, false);
  addBox(4.2, 0.07, 0.02, 0, 0.8, 19.79, greenM, false);
  addBox(0.7, 0.5, 0.35, 0.9, 1.3, 20.25, darkM, false);                                      // pénztárgép test
  shopScreen('till', 512, 352, 0.72, 0.5, V(0.9, 1.33, 20.06), V(0, 0.22, -1).normalize());
  addSign('KASSZA', null, 1.4, 0.36, V(0, 2.25, 21.59), V(0, 0, -1), '#ffe14a', '#1d1d16');
  makeButton(V(-0.6, 1.1, 19.92), V(0, 0.8, -0.6).normalize(), 'MEGVESZEM', shopBuy, 0x2fdc5a); shop.dyn.push(buttons[buttons.length - 1].g);
  // kalap dobozok a kassza mögött
  for (let i = 0; i < 6; i++) { const bx = -3.2 + (i % 3) * 0.55, by = 0.2 + Math.floor(i / 3) * 0.4; addBox(0.5, 0.38, 0.45, bx, by, 21.25, i % 2 ? greenM : plinthM, false); }
  shopScreen('wall', 1024, 256, 4.4, 1.1, V(0, 3.3, 21.59), V(0, 0, -1));
  // ---- TÜKÖR a keleti falon (csak téged mutat), mellette FELVESZEM / LEVESZEM ----
  {
    const mr = new Reflector(new THREE.PlaneGeometry(1.5, 2.0), { textureWidth: 512, textureHeight: 512, color: 0xb8c4cc, clipBias: 0.003 });
    mr.position.set(x1 - 0.047, 1.2, 19.9); mr.rotation.y = -Math.PI / 2; scene.add(mr);
    if (mr.camera) mr.camera.layers.set(MIRROR_LAYER);
    const orig = mr.onBeforeRender;
    mr.onBeforeRender = function (...a) { const bg = scene.background, fog = scene.fog; scene.background = MIRROR_BG; scene.fog = null; orig.apply(this, a); scene.background = bg; scene.fog = fog; };
    shop.mirror = mr; shop.dyn.push(mr);
    addBox(0.06, 2.16, 0.08, x1 - 0.04, 1.2, 19.11, darkM, false); addBox(0.06, 2.16, 0.08, x1 - 0.04, 1.2, 20.69, darkM, false);
    addBox(0.06, 0.08, 1.66, x1 - 0.04, 2.24, 19.9, darkM, false); addBox(0.06, 0.08, 1.66, x1 - 0.04, 0.16, 19.9, darkM, false);
    makeButton(V(x1 - 0.01, 1.5, 18.65), V(-1, 0, 0), 'FELVESZEM', shopWear, 0x2fdc5a); shop.dyn.push(buttons[buttons.length - 1].g);
    makeButton(V(x1 - 0.01, 1.5, 18.05), V(-1, 0, 0), 'LEVESZEM', shopTakeOff, 0xd42020); shop.dyn.push(buttons[buttons.length - 1].g);
    shopScreen('mirror', 512, 240, 1.1, 0.52, V(x1 - 0.01, 2.12, 18.35), V(-1, 0, 0));
    // (v54) az összes kalap képes gombja: felpróbálás / váltás
    addSign('PRÓBÁLD FEL', 'A TIÉD = FELVESZED', 1.2, 0.2, V(x1 - 0.01, 1.22, 18.3), V(-1, 0, 0), '#7fe0ff');
    addBox(0.03, 0.66, 1.62, x1 - 0.015, 0.75, 18.21, darkM, false);
    HATS.forEach((h, i) => { const o = {}; makePicButton(V(x1 - 0.03, i < 6 ? 0.92 : 0.6, 18.85 - (i % 6) * 0.255), V(-1, 0, 0), shop.thumbs[h.k], () => shopTry(h.k), o); shop.trySide[h.k] = o.m; });
  }
  drawShopScreens();
  // statikus darabok összevonva; a bolt csak a lobbyból / a boltból látszik
  const ex = new Set(); for (const o of shop.dyn) ex.add(o);
  shop.zone = batchStatic(scene.children.slice(n0), () => 'shop', ex).shop || null;
}
// kőszobrok (a játékos modellje kőből) – a modell betöltése után
function buildHatStatues() {
  if (shop.statues.length || !avatarReady('player')) return;
  const stoneM = new THREE.MeshLambertMaterial({ color: 0xb4afa5, map: cTex(256, 256, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { const v = Math.random(); g.fillStyle = `rgba(${v < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.14})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); } }) });
  const q = new THREE.Quaternion(), bp = new THREE.Vector3();
  for (const s of shop.spots) {
    const av = createAvatar(0xb4afa5, { layer: 0, model: 'player' });
    av.root.traverse(o => { if (o.isMesh) o.material = stoneM; });
    q.setFromAxisAngle(V(0, 1, 0), s.face > 0 ? -Math.PI / 2 : Math.PI / 2);
    // állva, a kezén támaszkodva (mint a játékos): kezek lent, kicsit elöl
    const hp = V(s.x, 1.0, s.z), hq = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2));
    const hand = sx => ({ p: V(sx * 0.24, -0.4, -0.2).applyQuaternion(q).add(hp), q: hq, f: [0.6, 0.6, 0.6] });
    for (let k = 0; k < 3; k++) av.update(hp, q, hand(-1), hand(1), 0.05);
    av.root.scale.setScalar(1.5); av.root.updateMatrixWorld(true);
    av.bottomPos(bp); av.root.position.y += s.top - bp.y; av.root.updateMatrixWorld(true);
    scene.add(av.root); syncHat(av, s.k, s.slot); av.root.updateMatrixWorld(true);
    // (v73) a szobor nem mozog: csontváz helyett egyetlen kész, álló test + összevont kalap (a 12 szobor 1000+ csontját nem kell többé számolni, és ami nincs a képen, az nem rajzolódik ki)
    const g = new THREE.Group(), kill = []; av.root.traverse(o => { if (o.isMesh && shown(o, av.root)) kill.push(o); });
    for (const o of kill) {
      let geo = o.geometry; if (o.isSkinnedMesh) { if (!bake.g) { const src = geo, p = src.attributes.position, b = new Float32Array(p.count * 3), t = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { t.fromBufferAttribute(p, i); o.applyBoneTransform(i, t); b[i * 3] = t.x; b[i * 3 + 1] = t.y; b[i * 3 + 2] = t.z; } bake.g = new THREE.BufferGeometry(); bake.g.setAttribute('position', new THREE.BufferAttribute(b, 3)); if (src.attributes.uv) bake.g.setAttribute('uv', src.attributes.uv); if (src.index) bake.g.setIndex(src.index); bake.g.computeVertexNormals(); bake.rel = av.root.matrixWorld.clone().invert().multiply(o.matrixWorld); } geo = bake.g; }
      const m = new THREE.Mesh(geo, o.material); m.matrix.copy(o.isSkinnedMesh ? av.root.matrixWorld.clone().multiply(bake.rel) : o.matrixWorld); m.matrix.decompose(m.position, m.quaternion, m.scale); m.renderOrder = o.renderOrder; if (o.isSkinnedMesh) m.name = 'szobor'; g.add(m);
    }
    mergeChildren(g); scene.remove(av.root); scene.add(g); g.updateMatrixWorld(true); g.traverse(o => { o.matrixAutoUpdate = false; }); g.matrixWorldAutoUpdate = false;
    shop.statues.push(g); shop.dyn.push(g);
  }
}
const bake = { g: null, rel: null }, shown = (o, top) => { for (; o; o = o.parent) { if (!o.visible) return false; if (o === top) return true; } return true; };
function updateShop(h) {
  const near = h.x > -8.6 && h.x < 8.4 && h.z > -8.6 && h.z < 22, inside = near && h.z > 7.6;
  if ((me.tryHat || me.tryFace) && !(inside && h.z > 8.3)) { me.tryHat = me.tryFace = ''; drawShopScreens(); }   // (v54) a próbakalap a boltból kilépve lekerül
  if (shop.zone) shop.zone.visible = near;
  for (const o of shop.dyn) o.visible = near;
  if (shop.mirror) shop.mirror.visible = inside;
  if (!shop.statues.length && near) buildHatStatues();
}

makeDoor(lobbyDoorGroup, box3(7.86, 0, -1.45, 8.2, 3.3, 1.45), 3.3).lights = doorLights; // doors[0] = lobby ajtó
buildHatShop();   // (v51)
// (v59) LOBBY FELÜLETEK JAVÍTÁSA:
//  1) a nagy dobozokon a textúra nem nyúlik el: a UV a világ koordinátákból számolódik (a textúra minden felületen azonos méretű)
//  2) két, egy síkba eső (átfedő) felület nem villódzik: a kisebbiket 1,5 mm-rel összehúzzuk
function fixSurfaces(roots) {
  const boxes = [], skip = new Set([rig, gm.group, gm2.group, spkMesh, bloodMesh]); if (dl) skip.add(dl.group);
  for (const r of roots) { if (skip.has(r)) continue; r.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry && o.geometry.type === 'BoxGeometry' && o.geometry.attributes.uv) boxes.push(o); }); }
  scene.updateMatrixWorld(true);
  const _a = new THREE.Vector3(), _n = new THREE.Vector3(), nm = new THREE.Matrix3(), _s = new THREE.Vector3();
  const byMat = new Map();
  for (const m of boxes) {
    if (m.userData.surfFixed) continue;
    const mt = m.material; if (Array.isArray(mt) || !mt.map || mt.transparent || mt.map.wrapS !== THREE.RepeatWrapping) continue;
    const rp = mt.map.repeat; if (Math.abs(rp.x - 1) < 1e-3 && Math.abs(rp.y - 1) < 1e-3) continue;
    if (!byMat.has(mt)) byMat.set(mt, []); byMat.get(mt).push(m);
  }
  let nUV = 0;
  for (const [mt, list] of byMat) {
    let best = 0, Tu = 1, Tv = 1;
    for (const m of list) { const p = m.geometry.parameters, s = m.getWorldScale(_s); const W = p.width * Math.abs(s.x), H = p.height * Math.abs(s.y), D = p.depth * Math.abs(s.z); for (const [A, B] of [[W, H], [D, H], [W, D]]) if (A * B > best) { best = A * B; Tu = A / mt.map.repeat.x; Tv = B / mt.map.repeat.y; } }
    Tu = Math.min(12, Math.max(0.3, Tu)); Tv = Math.min(12, Math.max(0.3, Tv));
    const nmat = mt.clone(); nmat.map = mt.map.clone(); nmat.map.repeat.set(1, 1); nmat.map.offset.set(0, 0); nmat.map.needsUpdate = true;
    for (const m of list) {
      const g = m.geometry.clone(), pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
      nm.getNormalMatrix(m.matrixWorld);
      for (let i = 0; i < pos.count; i++) {
        _a.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); _n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
        const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z); let u, v;
        if (ay >= ax && ay >= az) { u = _a.x / Tu; v = -_a.z * Math.sign(_n.y || 1) / Tv; }
        else if (ax >= az) { u = -_a.z * Math.sign(_n.x) / Tu; v = _a.y / Tv; }
        else { u = _a.x * Math.sign(_n.z) / Tu; v = _a.y / Tv; }
        uv.setXY(i, u, v);
      }
      uv.needsUpdate = true; m.geometry = g; m.material = nmat; m.userData.surfFixed = true; nUV++;
    }
  }
  const recs = [], _bb = new THREE.Box3();
  for (const m of boxes) {
    const mt = m.material; if (Array.isArray(mt) || mt.transparent || mt.depthWrite === false || !m.visible) continue;
    m.getWorldQuaternion(_q0); _n.set(1, 0, 0).applyQuaternion(_q0); if (Math.max(Math.abs(_n.x), Math.abs(_n.y), Math.abs(_n.z)) < 0.999) continue;
    _n.set(0, 1, 0).applyQuaternion(_q0); if (Math.max(Math.abs(_n.x), Math.abs(_n.y), Math.abs(_n.z)) < 0.999) continue;
    _bb.setFromObject(m); recs.push({ b: [_bb.min.x, _bb.min.y, _bb.min.z, _bb.max.x, _bb.max.y, _bb.max.z], key: mt.uuid, m });
  }
  const nCP = fixCoplanar(recs, 0.0006, (r, lv) => {
    const m = r.m; m.userData.cpFixed = (m.userData.cpFixed || 0) + 1; if (m.userData.cpFixed > 3) return;
    const g = m.geometry.clone(); g.computeBoundingBox(); const bb = g.boundingBox, c = bb.getCenter(_a), s = m.getWorldScale(_s), p = g.attributes.position;
    const f = [0, 1, 2].map(i => { const e = (bb.max.getComponent(i) - bb.min.getComponent(i)) * Math.abs(s.getComponent(i)); return e > 0.012 ? Math.max(0.4, (e - 0.003 * lv) / e) : 1; });
    for (let i = 0; i < p.count; i++) p.setXYZ(i, c.x + (p.getX(i) - c.x) * f[0], c.y + (p.getY(i) - c.y) * f[1], c.z + (p.getZ(i) - c.z) * f[2]);
    p.needsUpdate = true; g.computeBoundingSphere(); m.geometry = g;
  });
  return { uv: nUV, coplanar: nCP };
}
const _q0 = new THREE.Quaternion();
const _nBefore = scene.children.length;
buildRooms();                                                                              // doors[1] = SAND BOX ajtó
const _surf1 = fixSurfaces(scene.children.slice());
sbZones = batchStatic(scene.children.slice(_nBefore), c => (c.x > SB.x0 - 0.2 && c.x < SB.x1 + 0.3 && c.z > SB.z0 - 0.2 && c.z < SB.z1 + 0.3) ? (c.z < 8.43 ? 'cor' : c.x < 30.33 ? 'npc' : 'pvp') : null, new Set(sliceables.map(s => s.obj)));
buildSandboxChest();
buildMapChests();
buildGameLobby();
buildRRRoom();
buildHorror();
const _surf2 = fixSurfaces(scene.children.slice());
// (v49) a ládák díszítése (több mint 100 darab / láda) összevonva; a hivatkozott (mozgó / eltűnő) darabok kimaradnak
for (const c of chests) { if (!c.g) continue; const ex = new Set(); for (const v of [...Object.values(c), ...Object.values(c.fx || {})]) if (v && v.isObject3D) ex.add(v); mergeChildren(c.g, ex); }
// (v49) a lobby statikus tárgyai is összevonva (a tükör, gombok, ajtók, billentyűzetek kimaradnak)
{ const cand = scene.children.slice(0, _nBefore), use = new Map(), ex = new Set([myTag]);
  for (const o of cand) if (o.isMesh) use.set(o.geometry, (use.get(o.geometry) || 0) + 1);
  for (const o of cand) if (o.isMesh && use.get(o.geometry) > 1) ex.add(o);      // a közös geometriájú darabok mozognak (cseppek, buborékok)
  batchStatic(cand, () => null, ex); }
buildSecretLab();
// ============================================================
//  (v68) GAZDASÁG: igazi (megszerezhető) tárgyak, pénzérme + papírpénz, 45 helyes tábla, import gép, prés,
//  safe zone bolt, csukló tapasz, háti táska, barkácsasztalok, ládák, földi zsákmány, trade szobák.
//  it.real = igazi tárgy (új szabályok); a SAND BOX tárgyai nem ilyenek, azokra a régi szabályok élnek.
// ============================================================
ECO = (() => {
  const IT = E8.IT, AT = E8.AT, NS = 45, STACK = 99;
  const S = { coins: 500, slots: new Array(NS).fill(null), over: [], sel: -1 };
  const hv = V(0, 0, 0), t1 = V(0, 0, 0), t2 = V(0, 0, 0), t3 = V(0, 0, 0), tq = new THREE.Quaternion();
  const lam = c => new THREE.MeshLambertMaterial({ color: c }), phg = (c, s = 60, sp = 0x555555) => new THREE.MeshPhongMaterial({ color: c, shininess: s, specular: sp });
  me.patch = false; me.pack = null;
  const tp8 = (p, yaw) => { if (desk.on) desk.yaw = desk.pitch = 0; teleportTo(p, yaw); };      // PC-n is a jó irányba nézel
  let dirty = false, saveT = 0, loaded = false;
  const touch = () => { dirty = true; for (const p of panels) p.dirty = true; };
  const say = s => showPts(s), no = s => { playSound('nope', null, 0.55); if (s) say(s); };
  const ok2 = () => playSound('ok', null, 0.5);
  // ---- egy tárgy adatai: { k, at, am (töltény a csőben lévővel együtt), n (darab) } ----
  const rec = (k, at = 0, am = null, n = 1) => ({ k, at: at | 0, am: am == null ? magCap(k, at) : am | 0, n });
  const clean = r => { const o = clean1(r); if (o && isPack(o.k) && Array.isArray(r.ct)) { const c = r.ct.map(clean1).filter(x => x && IT[x.k].sl < 99); if (c.length && used(c) <= IT[o.k].cap) o.ct = group(c); } return o; };      // (v73) a táblán lévő táskának tartalma (ct) is lehet
  const clean1 = r => r && IT[r.k] ? rec(r.k, (r.at | 0) & 65535, Math.max(0, Math.min(magCap(r.k, r.at) + 1, r.am | 0)), Math.max(1, Math.min(9999, r.n | 0 || 1))) : null;
  const wire = ct => ct.slice(0, 60).map(r => [ITEM_KEYS.indexOf(r.k) + 1, r.at | 0, r.am | 0, r.n | 0 || 1]);
  const unwire = a => Array.isArray(a) ? a.slice(0, 60).map(g => Array.isArray(g) ? clean({ k: ITEM_KEYS[(g[0] | 0) - 1], at: g[1], am: g[2], n: g[3] }) : null).filter(r => r && r.k !== 'bag' && r.k !== 'laser') : [];
  const itRec = it => rec(it.k, it.at, (it.ammo | 0) + (it.ch ? 1 : 0));
  const same = (a, b) => a && b && a.k === b.k && a.at === b.at && a.am === b.am && !a.ct && !b.ct;
  const withCt = (r, ct) => isPack(r.k) && ct && ct.length ? { ...r, n: 1, ct: group(ct) } : r;
  const pushR = (o, r, ct) => { if (r.k === 'bag') o.push(...(ct || [])); else if (isPack(r.k)) o.push(withCt(r, ct)); else o.push(r, ...(ct || [])); };
  const group = ct => { const o = []; for (const r of ct) { const e = o.find(x => same(x, r)); if (e) e.n += r.n; else o.push({ ...r }); } return o; };
  const count = ct => ct.reduce((a, r) => a + r.n, 0);
  const iname = (k, at) => { const c = IT[k].part ? at & 7 : 0; return (c ? E8.COL_NAME[c] + ' ' : '') + IT[k].n + (isGunK(k) && (at >> 12) ? ' +' : ''); };
  function store8(r) {
    if (r.k === 'bag' || r.k === 'laser') return false;
    if (IT[r.k].st) { const e = S.slots.find(x => x && same(x, r) && x.n + r.n <= STACK); if (e) { e.n += r.n; touch(); return true; } }
    else if (r.n > 1) { for (let i = 0; i < r.n; i++) if (!store8({ ...r, n: 1 })) S.over.push({ ...r, n: 1 }); touch(); return true; }
    const i = S.slots.findIndex(x => !x); if (i < 0) return false; S.slots[i] = { ...r }; touch(); return true;
  }
  const keep = r => { if (r && !store8(r)) S.over.push(r); touch(); };
  // ---- mentés (aláírva; a nálad lévő tárgyak is, betöltéskor a táblára kerülnek) ----
  const sig = s => { acSig('', ''); return acHash('eC8#' + load('lab_uid', '') + '|' + s + '|e68'); };
  function carried() {
    const o = [];
    for (const h of hands) { const it = h.item; if (!it || !it.real || it.link || it.k === 'laser') continue; pushR(o, itRec(it), it.ct); }
    if (me.holster && me.holster.real) o.push(itRec(me.holster)); for (const k in me.back) if (me.back[k].real) o.push(itRec(me.back[k]));
    if (me.pack) pushR(o, rec(me.pack.k), me.pack.ct); if (me.lamp && me.lampReal) o.push(rec('headlamp'));
    for (const b of benches) o.push(...b.inv); if (TR.mirror) o.push(...TR.mirror);
    for (const L of looseItems) if (L.mine && L.real && !L.ln && (gameT - L.t0 < 20 || L.k === 'glow')) pushR(o, rec(L.k, L.at, L.ammo), L.ct);
    return group(o);
  }
  function save() {
    if (!loaded) return; dirty = false; saveT = 3;
    const w = r => r ? r.ct ? [r.k, r.at, r.am, r.n, r.ct.map(w)] : [r.k, r.at, r.am, r.n] : 0, s = JSON.stringify({ c: S.coins, b: S.slots.map(w), o: S.over.map(w), p: me.patch ? 1 : 0, w: carried().map(w) });
    store('lab_eco', s); store('lab_ecos', sig(s));
  }
  function loadAll() {
    // (v76) egyszeri nullázás mindenkinél: 500 érme, üres tábla (raktár), semmi tárgy
    if (load('lab_wipe', '') !== '76') { loaded = true; S.coins = 500; S.slots.fill(null); S.over = []; me.patch = false; store('lab_wipe', '76'); save(); return; }
    const s = load('lab_eco', ''); loaded = true; if (!s) return;
    try {
      if (load('lab_ecos', '') !== sig(s)) return;
      const j = JSON.parse(s), u = a => a ? clean({ k: a[0], at: a[1], am: a[2], n: a[3], ct: Array.isArray(a[4]) ? a[4].map(u) : undefined }) : null;
      S.coins = Math.max(0, Math.min(99999999, j.c | 0)); for (let i = 0; i < NS; i++) S.slots[i] = u(j.b[i]);
      S.over = (j.o || []).map(u).filter(Boolean); me.patch = !!j.p; for (const a of j.w || []) keep(u(a));
    } catch (e) { console.warn('eco', e); }
  }
  window.addEventListener('pagehide', save);

  // ---- rajzolás: érme, bankjegy, tárgy ikon ----
  function drawCoin(g, x, y, r) {
    g.save(); g.fillStyle = '#8a6a10'; g.beginPath(); g.arc(x, y + r * 0.08, r, 0, 7); g.fill(); g.fillStyle = '#f2c230'; g.beginPath(); g.arc(x, y - r * 0.03, r * 0.95, 0, 7); g.fill();
    g.strokeStyle = '#b98a14'; g.lineWidth = r * 0.12; g.beginPath(); g.arc(x, y - r * 0.03, r * 0.7, 0, 7); g.stroke(); g.fillStyle = '#b98a14'; g.beginPath();
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832 - 1.5708, q = i % 2 ? r * 0.2 : r * 0.46; g.lineTo(x + Math.cos(a) * q, y - r * 0.03 + Math.sin(a) * q); } g.closePath(); g.fill(); g.restore();
  }
  function drawNote(g, x, y, r) {
    const w = r * 2.5, h = r * 1.5; g.save(); g.fillStyle = '#14502a'; g.fillRect(x - w / 2, y - h / 2, w, h); g.fillStyle = '#3fae62'; g.fillRect(x - w / 2 + r * 0.09, y - h / 2 + r * 0.09, w - r * 0.18, h - r * 0.18);
    g.strokeStyle = '#14502a'; g.lineWidth = r * 0.08; g.strokeRect(x - w / 2 + r * 0.22, y - h / 2 + r * 0.22, w - r * 0.44, h - r * 0.44); g.fillStyle = '#14502a'; g.beginPath(); g.arc(x, y, r * 0.38, 0, 7); g.fill(); g.fillStyle = '#8fe6a8'; g.beginPath(); g.arc(x, y, r * 0.24, 0, 7); g.fill();
    for (const s of [-1, 1]) { g.fillStyle = '#14502a'; g.beginPath(); g.arc(x + s * r * 0.85, y, r * 0.12, 0, 7); g.fill(); } g.restore();
  }
  // kind: 0 = papírpénz (zöld), 1 = érme (sárga); al: left / center / right; visszaadja a szélességet
  function money(g, kind, n, x, y, px, al = 'left', pre = '') {
    const s = pre + String(n), r = px * 0.46, iw = kind ? r * 2.3 : r * 2.8; g.font = `bold ${px}px Arial, sans-serif`; const w = iw + g.measureText(s).width, x0 = al === 'center' ? x - w / 2 : al === 'right' ? x - w : x;
    (kind ? drawCoin : drawNote)(g, x0 + (kind ? r : r * 1.25), y, r); g.fillStyle = kind ? '#ffd94a' : '#5fe08a'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(s, x0 + iw, y + px * 0.04); return w;
  }
  function priceTex(title, kind, n, aspect = 3) {
    return cTex(Math.round(170 * aspect), 170, (g, w, h) => { g.fillStyle = '#141a16'; g.fillRect(0, 0, w, h); g.strokeStyle = kind ? '#ffd94a' : '#5fe08a'; g.lineWidth = 7; g.strokeRect(6, 6, w - 12, h - 12); scrText(g, title, w / 2, 52, 50, '#ffffff', 'center', w - 34); money(g, kind, n, w / 2, 116, 62, 'center'); });
  }
  const pop = (() => {      // "+8 érme  +1 papírpénz" felirat a szemed előtt
    const c = document.createElement('canvas'); c.width = 512; c.height = 128; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, fog: false })); s.renderOrder = 1002; s.position.set(0, -0.055, -0.3); s.scale.set(0.16, 0.04, 1); s.visible = false; camera.add(s);
    return { s, t, g: c.getContext('2d'), T: 0 };
  })();
  function showMoney(coins, paper) {
    const g = pop.g; g.clearRect(0, 0, 512, 128); g.fillStyle = 'rgba(8,12,10,0.72)'; g.fillRect(0, 14, 512, 100); const sg8 = n => n > 0 ? '+' : '';
    if (coins && paper) { const px = String(coins).length + String(paper).length > 6 ? 44 : 56; money(g, 1, coins, 22, 64, px, 'left', sg8(coins)); money(g, 0, paper, 490, 64, px, 'right', sg8(paper)); } else money(g, coins ? 1 : 0, coins || paper, 256, 64, 70, 'center', sg8(coins || paper));
    pop.t.needsUpdate = true; pop.s.visible = true; pop.T = 3;
  }
  const ICN = 112, icons = {}; let icS = null;
  function icon(k, at = 0) {
    const key = k + ':' + at; if (icons[key]) return icons[key];
    if (!icS) { const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0x77807a, 2.2)); const l = new THREE.DirectionalLight(0xffffff, 2.6); l.position.set(-1, 2, 1.6); sc.add(l); icS = { sc, cam: new THREE.PerspectiveCamera(26, 1, 0.01, 20), rt: new THREE.WebGLRenderTarget(ICN, ICN, { samples: 4 }), buf: new Uint8Array(ICN * ICN * 4) }; }
    const c = document.createElement('canvas'); c.width = c.height = ICN; const m = makeItemMesh(k, at), G = new THREE.Group(); m.rotation.y = isPack(k) || k === 'bag' ? Math.PI : Math.PI / 2; G.add(m); G.rotation.set(0, 0, isLongK(k) || k === 'sword' || k === 'barrel' ? 0.6 : 0.2); const Y = new THREE.Group(); Y.rotation.set(0.35, isPack(k) ? 0.5 : 0.35, 0); Y.add(G); icS.sc.add(Y); Y.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(Y), q = b.getCenter(V(0, 0, 0)), z = b.getSize(V(0, 0, 0)), d = Math.max(z.x, z.y) * 2.35 + z.z * 0.5; icS.cam.position.set(q.x, q.y, q.z + d); icS.cam.lookAt(q);
    const pT = renderer.getRenderTarget(), pX = renderer.xr.enabled, cc = renderer.getClearColor(new THREE.Color()).clone(), ca = renderer.getClearAlpha(); renderer.xr.enabled = false; renderer.setRenderTarget(icS.rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(icS.sc, icS.cam);
    renderer.readRenderTargetPixels(icS.rt, 0, 0, ICN, ICN, icS.buf); renderer.setRenderTarget(pT); renderer.setClearColor(cc, ca); renderer.xr.enabled = pX; icS.sc.remove(Y);
    const g = c.getContext('2d'), im = g.createImageData(ICN, ICN); for (let y = 0; y < ICN; y++) for (let x = 0; x < ICN; x++) { const i = ((ICN - 1 - y) * ICN + x) * 4, o = (y * ICN + x) * 4; for (let e = 0; e < 3; e++) im.data[o + e] = Math.min(255, 255 * Math.pow(icS.buf[i + e] / 255, 1 / 2.2)); im.data[o + 3] = icS.buf[i + 3]; } g.putImageData(im, 0, 0);
    return (icons[key] = c);
  }

  // ---- képernyők (tábla, barkácsasztal, táska): ujjal, lézer pointerrel vagy PC-n kattintással kezelhetők ----
  const panels = [];
  function panel(par, W, H, pw, ph, pos, n, draw, click, o = {}) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: t })); m.name = 'panel'; m.position.copy(pos); m.lookAt(t1.copy(pos).add(n)); par.add(m);
    const p = { m, W, H, pw, ph, g: c.getContext('2d'), t, draw, click, near: 3, far: 16, dirty: true, cool: 0, ins: new Set(), on: () => par.visible && m.visible, ...o }; panels.push(p); return p;
  }
  const inv4 = new THREE.Matrix4(), a3 = V(0, 0, 0), b3 = V(0, 0, 0);
  function rayPanel(p, o, d, mx) {        // -> { x, y, l } képpontban
    p.m.updateMatrixWorld(); inv4.copy(p.m.matrixWorld).invert(); a3.copy(o).applyMatrix4(inv4); b3.copy(o).add(d).applyMatrix4(inv4).sub(a3); if (b3.z >= -1e-5 || a3.z < 0) return null;
    const l = -a3.z / b3.z; if (l > mx) return null; const x = a3.x + b3.x * l, y = a3.y + b3.y * l; return Math.abs(x) > p.pw / 2 || Math.abs(y) > p.ph / 2 ? null : { x: (x / p.pw + 0.5) * p.W, y: (0.5 - y / p.ph) * p.H, l };
  }
  function aimPanel(o, d, far) { let best = null; for (const p of panels) { if (!p.on()) continue; const h = rayPanel(p, o, d, far ? p.far : p.near); if (h && (!best || h.l < best.l)) best = { ...h, p }; } return best; }
  function clickPanel(a) { if (a.p.cool > gameT) return; a.p.cool = gameT + 0.22; a.p.click(a.x, a.y); a.p.dirty = true; }
  const btnBox = (g, x, y, w, h, txt, col, on = true, px = 34) => { g.fillStyle = on ? col : '#2a302c'; g.fillRect(x, y, w, h); g.strokeStyle = on ? '#ffffff55' : '#444'; g.lineWidth = 3; g.strokeRect(x + 2, y + 2, w - 4, h - 4); scrText(g, txt, x + w / 2, y + h / 2 + 2, px, on ? '#ffffff' : '#777', 'center', w - 16); };
  const inB = (x, y, a) => x >= a[0] && x <= a[0] + a[2] && y >= a[1] && y <= a[1] + a[3];

  // (v73) egy táska tartalma rácsban: 5 x 3 vagy 10 x 6 hely (a tábla ablakában és a VR táska felületén is)
  const gDim = cap => cap > 15 ? [10, 6] : [5, 3];
  function drawGrid(g, ct, cap, x, y, w, h, hi) {
    const [c, r] = gDim(cap), cw = w / c, ch = h / r, s = Math.min(cw, ch) - 8;
    for (let i = 0; i < c * r; i++) {
      const px = x + (i % c) * cw, py = y + ((i / c) | 0) * ch, e = ct[i]; g.fillStyle = i === hi && e ? '#5a2320' : e ? '#46533a' : '#1a2014'; g.fillRect(px + 2, py + 2, cw - 4, ch - 4); if (!e) continue;
      g.drawImage(icon(e.k, e.at), px + (cw - s) / 2, py + (ch - s) / 2, s, s); if (e.n > 1) { const f = Math.max(17, Math.min(26, s * 0.27)); g.fillStyle = 'rgba(0,0,0,0.75)'; g.fillRect(px + cw - 6 - f * 1.5, py + ch - 5 - f * 1.1, f * 1.5, f * 1.1); scrText(g, '' + e.n, px + cw - 6 - f * 0.75, py + ch - 4 - f * 0.5, f, '#ffffff'); }
      if (i === hi) { g.strokeStyle = '#ff4a3a'; g.lineWidth = 4; g.strokeRect(px + 3, py + 3, cw - 6, ch - 6); }
    }
  }
  const hitGrid = (X, Y, cap, x, y, w, h) => { const [c, r] = gDim(cap), i = Math.floor((X - x) / (w / c)), j = Math.floor((Y - y) / (h / r)); return i < 0 || j < 0 || i >= c || j >= r ? -1 : j * c + i; };
  const rname = r => iname(r.k, r.at) + (isGunK(r.k) ? '  ' + r.am + '/' + magCap(r.k, r.at) : '') + (r.n > 1 ? '  x' + r.n : '');

  // ---- TÁBLA (9 x 5 hely) ----
  const CW = 136, CH = 104, GX = 28, GY = 104, B_EJ = [912, 634, 340, 92];
  function drawBoard8(p) {
    const g = p.g; g.fillStyle = '#0f1613'; g.fillRect(0, 0, p.W, p.H); g.strokeStyle = '#3dff7a'; g.lineWidth = 8; g.strokeRect(5, 5, p.W - 10, p.H - 10);
    scrText(g, 'RAKTÁR  ' + S.slots.filter(Boolean).length + ' / ' + NS, 34, 54, 46, '#3dff7a', 'left'); money(g, 1, S.coins, 640, 54, 56); money(g, 0, me.points | 0, 1244, 54, 56, 'right');
    for (let i = 0; i < NS; i++) {
      const x = GX + (i % 9) * CW, y = GY + ((i / 9) | 0) * CH, r = S.slots[i], s = S.sel === i; g.fillStyle = s ? '#2d4a2f' : r ? '#1c2722' : '#141c18'; g.fillRect(x + 3, y + 3, CW - 6, CH - 6); g.strokeStyle = s ? '#ffe14a' : '#2c3a33'; g.lineWidth = s ? 5 : 2; g.strokeRect(x + 4, y + 4, CW - 8, CH - 8); if (!r) continue;
      g.drawImage(icon(r.k, r.at), x + 22, y + 2, 92, 92); if (r.n > 1) { g.fillStyle = 'rgba(0,0,0,0.75)'; g.fillRect(x + CW - 56, y + CH - 38, 48, 30); scrText(g, '' + r.n, x + CW - 32, y + CH - 22, 28, '#ffffff'); }
      if (isGunK(r.k)) scrText(g, r.am + '/' + magCap(r.k, r.at), x + 10, y + CH - 20, 20, '#ffcf8a', 'left');
      if (isPack(r.k)) scrText(g, used(r.ct || []) + '/' + IT[r.k].cap, x + 10, y + CH - 20, 22, r.ct ? '#d8e08a' : '#7a8468', 'left');
    }
    const r = S.slots[S.sel]; scrText(g, r ? iname(r.k, r.at) : S.over.length ? 'TELE! ' + S.over.length + ' TÁRGY HELYRE VÁR' : 'VÁLASSZ EGY TÁRGYAT', 34, 662, 42, r ? '#ffffff' : S.over.length ? '#ff9a5a' : '#8aa396', 'left', 850); if (r) scrText(g, upText(r), 34, 706, 26, '#9fd8b0', 'left', 850);
    btnBox(g, ...B_EJ, 'KIADÁS', '#1f7a3c', !!r, 48);
    const P = p.pop, q = P && S.slots[P.i]; if (!q || !q.ct) return; const B = P.box, cap = IT[q.k].cap;      // (v73) a táska tartalma felugrik
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(B[0] - 8, B[1] - 8, B[2] + 16, B[3] + 16); g.fillStyle = '#12160f'; g.fillRect(...B); g.strokeStyle = '#d8e08a'; g.lineWidth = 6; g.strokeRect(B[0] + 3, B[1] + 3, B[2] - 6, B[3] - 6);
    scrText(g, IT[q.k].n + '  ' + used(q.ct) + ' / ' + cap, B[0] + 22, B[1] + 31, 32, '#d8e08a', 'left', B[2] - 100); btnBox(g, ...popX(B), 'X', '#7a241c', true, 30); drawGrid(g, q.ct, cap, ...popG(B), P.h);
    const e = q.ct[P.h]; scrText(g, e ? rname(e) : 'MUTASS RÁ, ÉS KATTINTS: KIADJA', B[0] + 22, B[1] + B[3] - 32, 25, e ? '#ffffff' : '#9aa383', 'left', B[2] - 270); btnBox(g, ...popT(B), 'TÁSKA KIADÁSA', '#1f7a3c', true, 23);
  }
  const popX = B => [B[0] + B[2] - 60, B[1] + 8, 48, 44], popG = B => [B[0] + 14, B[1] + 56, B[2] - 28, B[3] - 120], popT = B => [B[0] + B[2] - 226, B[1] + B[3] - 58, 212, 46];
  const slotAt = (x, y) => { const cx = Math.floor((x - GX) / CW), cy = Math.floor((y - GY) / CH); return cx < 0 || cy < 0 || cx > 8 || cy > 4 ? -1 : cy * 9 + cx; };
  function popOpen(p, i, pin) {      // a rekesz mellé nyílik, hogy rá lehessen csúszni a lézerrel
    const c = i % 9, r = (i / 9) | 0, big = IT[S.slots[i].k].cap > 15, w = big ? 700 : 520, h = big ? 520 : 400, x = big && c === 4 ? 290 : c <= (big ? 3 : 4) ? GX + (c + 1) * CW - 6 : GX + c * CW + 6 - w, y = big ? GY : Math.max(GY, Math.min(GY + 520 - h, GY + r * CH - 150));
    p.pop = { i, box: [x, y, w, h], t: 0.5, h: -1, pin: pin ? gameT + 25 : 0 }; p.dirty = true; beep(880, 0.03, 0.03, 'square');
  }
  const packSlot = i => i >= 0 && S.slots[i] && S.slots[i].ct && S.slots[i].ct.length;
  // a lézer (vagy PC-n a célkereszt) a táblán: táskánál felugrik a tartalma; ha elviszed róla, becsukódik
  function hoverBoard(p, dt) {
    const v = p.hv; p.hv = null; if (v) p.hvL = gameT; const i = v ? slotAt(v[0], v[1]) : -1; let P = p.pop; if (i !== p.noI) p.noI = -1;
    if (P && !packSlot(P.i)) { p.pop = P = null; p.dirty = true; }
    if (P) {
      const ins = v && inB(v[0], v[1], P.box), h = ins ? hitGrid(v[0], v[1], IT[S.slots[P.i].k].cap, ...popG(P.box)) : -1; if (h !== P.h) { P.h = h; p.dirty = true; }
      if (ins || (v && i === P.i)) { P.t = 0.45; P.pin = 0; } else if (v && packSlot(i) && i !== p.noI) popOpen(p, i); else if (!(P.pin > gameT) && (P.t -= dt) <= 0) { p.pop = null; p.dirty = true; }
      return;
    }
    if (packSlot(i) && i !== p.noI) { p.hvT = p.hvI === i ? p.hvT + dt : 0; p.hvI = i; if (p.hvT > 0.1) popOpen(p, i); } else p.hvI = -1;
  }
  function clickPop(st, p, x, y) {
    const P = p.pop, q = P && S.slots[P.i]; if (!q || !q.ct || !inB(x, y, P.box)) return false; if (P.pin) P.pin = gameT + 25;
    if (inB(x, y, popX(P.box))) { p.noI = P.i; p.pop = null; beep(400, 0.04, 0.04, 'square'); return true; }
    if (inB(x, y, popT(P.box))) { S.sel = P.i; p.pop = null; eject(st); return true; }
    const j = hitGrid(x, y, IT[q.k].cap, ...popG(P.box)), e = q.ct[j]; if (!e || st.ejT > gameT) return true; if (looseMine() > 25) { no('SZEDD FEL ELŐBB, AMI A FÖLDÖN VAN'); return true; }
    st.ejT = gameT + 0.3; if (--e.n <= 0) q.ct.splice(j, 1); if (!q.ct.length) delete q.ct; touch(); spit(st, { ...e, n: 1 }); return true;
  }
  const upText = r => [isGunK(r.k) && AT.boost(r.at) && 'CSŐ ERŐSÍTŐ', isGunK(r.k) && AT.sil(r.at) && 'HANGTOMPÍTÓ', isGunK(r.k) && AT.mag(r.at) && 'TÁR NAGYOBBÍTÓ', isGunK(r.k) && AT.scope(r.at) && 'TÁVCSŐ'].filter(Boolean).join(' · ');
  function clickBoard(st, x, y) {
    const p = st.panel; if (p && clickPop(st, p, x, y)) return;
    if (inB(x, y, B_EJ)) { eject(st); return; }
    { const i = slotAt(x, y); if (p && packSlot(i) && !(gameT - p.hvL < 0.3) && !(p.pop && p.pop.i === i)) popOpen(p, i, true); else if (p && p.pop && p.pop.i !== i) p.pop = null; }      // ujjal megnyomva nyitva marad
    const cx = Math.floor((x - GX) / CW), cy = Math.floor((y - GY) / CH); if (cx < 0 || cy < 0 || cx > 8 || cy > 4) return; const i = cy * 9 + cx;
    if (!S.slots[i]) { S.sel = -1; beep(300, 0.04, 0.04, 'square'); } else if (S.sel === i) eject(st); else { S.sel = i; beep(700, 0.04, 0.05, 'square'); } touch();
  }
  const looseMine = () => looseItems.reduce((a, L) => a + (L.mine && L.real && !L.gl && L.k !== 'glow' ? 1 : 0), 0);
  function eject(st) {
    const r = S.slots[S.sel]; if (!r) { no(); return; } if (st.ejT > gameT) return; if (looseMine() > 25) { no('SZEDD FEL ELŐBB, AMI A FÖLDÖN VAN'); return; } st.ejT = gameT + 0.35;
    if (--r.n <= 0) { S.slots[S.sel] = null; S.sel = -1; } spit(st, { ...r, n: 1 }, r.ct); touch();
  }
  function spit(st, r, ct) { spawnMine(r, t1.copy(st.ej), t2.copy(st.n).multiplyScalar(1.1).setY(0.9), ct); playSound('machine', st.ej, 1); st.ejA = 0.4; save(); }
  // igazi tárgy a világba (a sajátom)
  function spawnMine(r, p, v = null, ct = null, o = {}) {
    const id = myIdOr() + ':' + (++itemSeq); tq.setFromEuler(new THREE.Euler(0, Math.random() * 6.28, 0)); const ev = { e: 'itDrop', id, k: r.k, r: 1, at: r.at | 0, p: A3(p), q: [r3(tq.x), r3(tq.y), r3(tq.z), r3(tq.w)], v: v ? A3(v) : [0, 0, 0], fz: -1, am: r.am | 0, c: 0, ...o }; if (ct && ct.length) ev.ct = wire(group(ct)); emit(ev);
    const L = looseItems.find(x => x.id === id); if (L) L.mine = true; return L;
  }
  // ---- eladási ár ----
  function worth(r) {
    const q = IT[r.k], s = q.s; let c = s[0], p = s[1]; if (q.part && (r.at & 7)) { c *= 1.5; p = Math.ceil(p * 1.5); }
    if (isGunK(r.k) && r.at) { for (const [f, k] of [['boost', 'boost'], ['sil', 'silencer'], ['mag', 'magext'], ['scope', 'scope']]) if (AT[f](r.at)) { c += IT[k].s[0]; p += IT[k].s[1]; } for (const f of ['stock', 'barrel', 'wood']) if (AT[f](r.at)) c += 20; }
    return [Math.round(c) * r.n, Math.round(p) * r.n];
  }
  function sell(st, r, ct) {
    let c = 0, p = 0; for (const x of [...(r.k === 'bag' ? [] : [r]), ...(ct || [])]) { const w = worth(x); c += w[0]; p += w[1]; }
    S.coins += c; me.points += p; saveHatState(); drawShopScreens(); st.prA = 1; st.prR = r; if (c || p) showMoney(c, p); else say('A BOT INGYENES, NEM ÉR SEMMIT'); touch(); save();
    for (let i = 0; i < 26; i++) addSpark(st.press, t1.set(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(4), 0.5 + Math.random() * 0.5, 0.8); playSound('press', st.press, 1.5); if (c || p) setTimeout(() => playSound('coin', st.press, 1), 620);
  }
  function importR(st, r, ct) {
    if (r.k === 'bag') { no('A CSERE ZSÁKOT CSAK ELADNI LEHET'); spit(st, r, ct); return; }
    const pk = isPack(r.k); if (!store8(withCt(r, ct))) { no('TELE VAN A TÁBLA (' + NS + ' HELY)'); spit(st, r, ct); return; }      // (v73) a táska a tartalmával együtt egy helyet foglal
    if (!pk) for (const x of ct || []) keep(x); st.imA = 1; playSound('machine', st.hop, 1.1); setTimeout(ok2, 420); save();
  }

  // ---- építő segédek: keret = { o: a fal töve, n: a falból kifelé, g: csoport, col: ütköző hozzáadása } ----
  const colLobby = b => { lobbyColliders.push(b); }, colDL = b => { dl.colliders.push(b); dlGridAdd(b); };
  function frame(o, n, g, col) {
    const t = V(0, 1, 0).cross(n), P = (a, y, b) => V(o.x + t.x * a + n.x * b, o.y + y, o.z + t.z * a + n.z * b), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(t, V(0, 1, 0), n));
    const add = (geo, m, a, y, b, rx = 0, ry = 0, rz = 0) => { const e = new THREE.Mesh(geo, m); e.position.copy(P(a, y, b)); e.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz))); g.add(e); return e; };
    const hit = (w, h, d, a, y, b) => { const x = P(a - w / 2, y - h / 2, b - d / 2), z = P(a + w / 2, y + h / 2, b + d / 2); const c = new THREE.Box3().setFromPoints([x, z]); col(c); return c; };
    const bx = (w, h, d, a, y, b, m, c = false) => { const e = add(new THREE.BoxGeometry(w, h, d), m, a, y, b); if (c) hit(w, h, d, a, y, b); return e; };
    return { P, add, bx, hit, g, n, t, q };
  }
  const label = (F, tex, w, h, a, y, b) => { const m = F.add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }), a, y, b); m.name = 'label'; return m; };
  const mBody = phg(0x3a4540, 40, 0x333333), mDark = lam(0x1b1f1d), mSteel = phg(0x8b939a, 90, 0x999999), mYel = phg(0xc9971a, 60, 0x665522), mGreen = phg(0x2d6b43, 40, 0x224433), mBlack = new THREE.MeshBasicMaterial({ color: 0x050706 }), mPil = lam(0x7a1f2a), mWood = lam(0x6b4a2b), mFun = new THREE.MeshPhongMaterial({ color: 0x8b939a, shininess: 90, specular: 0x999999, side: THREE.DoubleSide });
  const stations = [];
  // tábla + lézer pointer párna + import gép (balra) + prés (jobbra)
  function buildStation(o, n, g, col, gap = 2.75) {
    const F = frame(o, n, g, col), st = { n: n.clone(), F, g, ejT: 0, ejA: 0, prA: 0, imA: 0 };
    // tábla
    F.bx(3.5, 2.12, 0.08, 0, 1.62, 0.05, mDark); for (const s of [-1, 1]) F.bx(0.07, 2.2, 0.12, s * 1.76, 1.62, 0.07, mSteel); for (const s of [0.53, 2.71]) F.bx(3.6, 0.07, 0.12, 0, s, 0.07, mSteel);
    st.panel = panel(g, 1280, 740, 3.36, 1.9425, F.P(0, 1.62, 0.1), n, drawBoard8, (x, y) => clickBoard(st, x, y), { brd: true, noI: -1, hvI: -1, hvT: 0, hvL: -9 });
    // párna a pointerrel
    const pa = 1.45, pb = 1.25; F.add(new THREE.CylinderGeometry(0.05, 0.07, 0.86, 14), mSteel, pa, 0.43, pb); F.add(new THREE.CylinderGeometry(0.2, 0.22, 0.04, 20), mDark, pa, 0.02, pb); F.bx(0.34, 0.03, 0.26, pa, 0.87, pb, mDark); const cu = F.add(new THREE.SphereGeometry(0.16, 20, 12), mPil, pa, 0.9, pb); cu.scale.set(1, 0.36, 0.75); F.hit(0.2, 0.9, 0.2, pa, 0.45, pb);
    st.laser = F.P(pa, 0.972, pb); st.lm = makeItemMesh('laser'); st.lm.position.copy(st.laser); st.lm.quaternion.copy(F.q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 1.1, 0))); st.lm.name = 'lz'; g.add(st.lm);
    label(F, signTex('LÉZER POINTER', null, '#ff6a5a', '#1d1d16', 4.5), 0.36, 0.08, pa, 0.79, pb + 0.14);
    // IMPORT GÉP
    const ia = -gap; F.bx(0.95, 0.98, 0.75, ia, 0.49, 0.42, mGreen, true); F.bx(1.0, 0.06, 0.8, ia, 0.98, 0.42, mSteel); F.add(new THREE.CylinderGeometry(0.42, 0.26, 0.3, 4, 1, true), mFun, ia, 1.16, 0.42, 0, Math.PI / 4); F.add(new THREE.CircleGeometry(0.27, 4), mBlack, ia, 1.014, 0.42, -Math.PI / 2, 0, Math.PI / 4);
    F.bx(0.6, 0.34, 0.02, ia, 0.3, 0.8, mBlack); F.bx(0.7, 0.05, 0.3, ia, 0.1, 0.93, mSteel); for (const s of [-1, 1]) F.bx(0.04, 0.4, 0.3, ia + s * 0.34, 0.28, 0.93, mSteel); F.bx(0.72, 0.04, 0.06, ia, 0.49, 0.82, M.hazard);
    st.li = F.add(new THREE.SphereGeometry(0.04, 12, 8), new THREE.MeshBasicMaterial({ color: 0x1c6a34 }), ia + 0.36, 0.84, 0.81); st.li.name = 'li';
    label(F, signTex('IMPORT', 'FENT: BE A TÁBLÁBA   LENT: KIADÓ', '#3dff7a', '#141a16', 3.2), 0.8, 0.25, ia, 0.7, 0.805); label(F, signTex('▼ IDE TEDD ▼', null, '#3dff7a', '#141a16', 4), 0.64, 0.16, ia, 1.62, 0.04);
    st.hop = F.P(ia, 1.15, 0.42); st.ej = F.P(ia, 0.36, 0.98);
    // PRÉS (sárga)
    const ra = gap; F.bx(1.0, 0.82, 0.8, ra, 0.41, 0.44, mYel, true); F.bx(0.8, 0.05, 0.62, ra, 0.845, 0.44, mSteel); for (const s of [-1, 1]) F.bx(0.12, 1.5, 0.3, ra + s * 0.44, 1.55, 0.3, mYel, true); F.bx(1.0, 0.42, 0.8, ra, 2.1, 0.44, mYel, true); F.bx(1.02, 0.07, 0.02, ra, 0.76, 0.85, M.hazard); F.bx(1.02, 0.07, 0.02, ra, 1.94, 0.85, M.hazard);
    const pi = new THREE.Group(); pi.name = 'pis'; pi.position.copy(F.P(ra, 1.9, 0.44)); pi.quaternion.copy(F.q); g.add(pi); const r1 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.0, 18), mSteel); r1.position.y = 0.42; const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.14, 0.54), mDark); r2.position.y = -0.1; pi.add(r1, r2); st.pis = pi; st.pisY = pi.position.y;
    label(F, cTex(512, 160, (c, w, h) => { c.fillStyle = '#1a1608'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd94a'; c.lineWidth = 8; c.strokeRect(6, 6, w - 12, h - 12); scrText(c, 'PRÉS', 30, 82, 78, '#ffd94a', 'left'); scrText(c, '=', 280, 80, 70, '#ffffff'); drawCoin(c, 350, 82, 38); drawNote(c, 448, 82, 34); }), 0.8, 0.25, ra, 2.1, 0.845);
    st.press = F.P(ra, 1.02, 0.44); stations.push(st); return st;
  }
  // a gépek közelében lévő célpontok (PC: X = beleteszi)
  const near = (p, q, r, dy) => Math.hypot(p.x - q.x, p.z - q.z) < r && Math.abs(p.y - q.y) < dy;

  // ============================================================
  //  BARKÁCSASZTAL
  // ============================================================
  const benches = [];
  const PAGES = E8.RECIPES.length + 2, bL = [20, 530, 90, 90], bR = [790, 530, 90, 90], bT = [124, 530, 200, 90], bB = [334, 530, 200, 90], bM = [544, 530, 236, 90];
  const have = (b, k) => b.inv.reduce((a, r) => a + (r.k === k ? r.n : 0), 0), full = (b, R) => R.need.every(([k, n]) => have(b, k) >= n);
  const times = (b, R) => R.batch ? Math.min(R.batch, ...R.need.map(([k, n]) => Math.floor(have(b, k) / n))) : 1;      // (v73) hány adag készül egyszerre
  const upgOf = b => { for (const g of b.inv) if (isGunK(g.k)) for (const p of b.inv.slice().reverse()) { if (isGunK(p.k)) continue; const at = E8.upgradeAt(g.k, g.at, p.k, IT[p.k].part ? p.at & 7 : 0); if (at != null) return { g, p, at }; } return null; };
  function drawBench(b, p) {
    const g = p.g, W = p.W; g.fillStyle = '#14120e'; g.fillRect(0, 0, W, p.H); g.strokeStyle = '#ffb43d'; g.lineWidth = 7; g.strokeRect(4, 4, W - 8, p.H - 8); const R = E8.RECIPES[b.page];
    if (R) {
      scrText(g, 'BARKÁCSASZTAL   ' + (b.page + 1) + ' / ' + PAGES, 30, 40, 26, '#a98a55', 'left'); g.drawImage(icon(R.out, 0), 30, 64, 190, 190); scrText(g, IT[R.out].n + (R.n > 1 ? '  x' + R.n : ''), 240, 130, 62, '#ffffff', 'left', 620); scrText(g, full(b, R) ? R.batch ? 'OLVASZT -> ' + R.n * times(b, R) + ' DB LESZ BELŐLE' : 'MINDEN MEGVAN!' : 'RAKD AZ ASZTALRA EZEKET:', 240, 196, 32, full(b, R) ? '#7dffb0' : '#ffb43d', 'left', 620);
      R.need.forEach(([k, n], i) => { const x = 30 + (i % 4) * 212, y = 268 + ((i / 4) | 0) * 128, q = have(b, k); g.fillStyle = q >= n ? '#1d3a26' : '#241f17'; g.fillRect(x, y, 204, 120); g.drawImage(icon(k, 0), x + 2, y + 4, 84, 84); scrText(g, q + ' / ' + n, x + 144, y + 46, 38, q >= n ? '#7dffb0' : '#ffd9a0', 'center', 112); scrText(g, IT[k].n, x + 102, y + 103, 22, '#cfc4ae', 'center', 194); });
    } else if (b.page === E8.RECIPES.length) {
      scrText(g, 'FEJLESZTÉSEK: TEDD RÁ A FEGYVERT + AZ ALKATRÉSZT', W / 2, 40, 30, '#ffb43d', 'center', W - 50);
      E8.UPG.forEach((u, i) => { const y = 66 + i * 65; g.fillStyle = i % 2 ? '#1c1812' : '#241f17'; g.fillRect(22, y, W - 44, 62); g.drawImage(icon(u.p, u.c ? 1 + (i % 6) : 0), 30, y + 1, 60, 60); scrText(g, u.t, 104, y + 33, 25, '#ffffff', 'left', 520); u.g.forEach((k, j) => g.drawImage(icon(k, 0), 650 + j * 72, y + 1, 60, 60)); });
    } else {
      scrText(g, 'AZ ASZTALON: ' + count(b.inv) + ' TÁRGY', W / 2, 42, 36, '#ffb43d'); if (!b.inv.length) scrText(g, 'ÜRES', W / 2, 260, 60, '#6b6252');
      b.inv.slice(0, 28).forEach((r, i) => { const x = 30 + (i % 7) * 121, y = 76 + ((i / 7) | 0) * 111; g.fillStyle = '#241f17'; g.fillRect(x, y, 114, 104); g.drawImage(icon(r.k, r.at), x + 12, y + 2, 90, 90); scrText(g, '' + r.n, x + 100, y + 86, 26, '#ffffff', 'right'); });
    }
    const u = upgOf(b); btnBox(g, ...bL, '◄', '#5a431c', true, 46); btnBox(g, ...bR, '►', '#5a431c', true, 46); btnBox(g, ...bT, 'VISSZAVESZ', '#6a2a1c', b.inv.length > 0, 28); btnBox(g, ...bB, 'A TÁBLÁRÓL', '#1f4a6a', b.safe && !!R, 28); btnBox(g, ...bM, 'OLVASZT', '#1f7a3c', !b.busy && !!(u || (R && full(b, R))), 40);
  }
  function clickBench(b, x, y) {
    if (inB(x, y, bL)) { b.page = (b.page + PAGES - 1) % PAGES; beep(600, 0.04, 0.05, 'square'); } else if (inB(x, y, bR)) { b.page = (b.page + 1) % PAGES; beep(600, 0.04, 0.05, 'square'); }
    else if (inB(x, y, bT)) takeBack(b); else if (inB(x, y, bB)) { if (b.safe) fromBoard(b); else no('EZ CSAK A SAFE ZONE-BAN MEGY'); } else if (inB(x, y, bM)) meld(b, true); touch();
  }
  const addInv = (a, r) => { const e = a.find(x => same(x, r)); if (e) e.n += r.n; else a.push({ ...r }); };
  const subInv = (a, k, n, pref) => { const got = []; while (n > 0) { let i = pref ? a.findIndex(x => x.k === k && (x.at & 7)) : a.findIndex(x => x.k === k && !(x.at & 7)); if (i < 0) i = a.findIndex(x => x.k === k); if (i < 0) break; const r = a[i]; got.push(r.at); if (--r.n <= 0) a.splice(i, 1); n--; } return got; };
  function fromBoard(b) {
    const R = E8.RECIPES[b.page]; if (!R) return; let got = 0;
    for (const [k, n] of R.need) { let q = n * (R.batch || 1) - have(b, k); const pk = () => { for (const r of S.slots) if (r && r.ct && q > 0) { for (const e of r.ct) if (q > 0 && e.k === k) { const m = Math.min(q, e.n); addInv(b.inv, { ...e, n: m }); e.n -= m; q -= m; got += m; } r.ct = r.ct.filter(e => e.n > 0); if (!r.ct.length) delete r.ct; } }; for (const r of S.over) if (q > 0 && r.k === k) { const m = Math.min(q, r.n); addInv(b.inv, { ...r, n: m }); r.n -= m; q -= m; got += m; } S.over = S.over.filter(r => r.n > 0); for (let i = 0; i < NS && q > 0; i++) { const r = S.slots[i]; if (!r || r.k !== k) continue; const m = Math.min(q, r.n); addInv(b.inv, { ...r, n: m }); r.n -= m; q -= m; got += m; if (r.n <= 0) { S.slots[i] = null; if (S.sel === i) S.sel = -1; } } pk(); }      // végül a táblán lévő táskákból is
    if (!got) no('NINCS ILYEN ALKATRÉSZ A TÁBLÁN'); else { ok2(); refreshBench(b); save(); }
  }
  function takeBack(b) {
    if (b.busy) return; const a = b.inv; b.inv = []; let i = 0;
    for (const r of a) for (let j = 0; j < r.n; j++) { const q = { ...r, n: 1 }; if (b.safe) keep(q); else if (!(me.pack && putPack(me.pack.ct, q))) { if (i < 24) { spawnMine(q, b.F.P((i % 6) * 0.22 - 0.55, 0.3, 1.05 + ((i / 6) | 0) * 0.2)); i++; } else addInv(b.inv, q); } }
    if (a.length) say(b.safe ? 'VISSZAKERÜLT A TÁBLÁRA' : i ? 'LETETTE ELÉD A FÖLDRE' : 'BEKERÜLT A TÁSKÁDBA'); refreshBench(b); save();
  }
  function benchAdd(b, r, ct) {
    if (r.k === 'bag' || isPack(r.k) || b.busy) { no(b.busy ? 'VÁRJ, MÉG OLVASZT' : 'EZT NEM LEHET BEOLVASZTANI'); spawnMine(r, b.F.P(0, 0.4, 1.1), null, ct); return; }
    addInv(b.inv, r); playSound('place', b.p, 1.2); refreshBench(b); touch(); save(); b.autoT = gameT + 0.5;
  }
  function refreshBench(b) {
    for (const m of b.show) b.g.remove(m); b.show = []; let i = 0;
    for (const r of b.inv) for (let j = 0; j < Math.min(r.n, 3) && i < 18; j++, i++) { const m = makeItemMesh(r.k, r.at), L = isLongK(r.k) || r.k === 'sword'; m.scale.setScalar(L ? 0.6 : 0.8); m.position.copy(b.F.P(-0.62 + (i % 6) * 0.25, 0.585 + j * 0.02, 0.22 + ((i / 6) | 0) * 0.19)); m.quaternion.copy(b.F.q).multiply(tq.setFromEuler(new THREE.Euler(0, 0.4 + i, isGunK(r.k) || L ? Math.PI / 2 : 0))); m.name = 'sh'; b.g.add(m); b.show.push(m); }
  }
  // összeolvasztás: a menüben látott recept, vagy fegyver + alkatrész
  function meld(b, force) {
    if (b.busy) return; const u = upgOf(b), R = E8.RECIPES[b.page]; let out, n = 2;
    if (u) { out = rec(u.g.k, u.at, u.g.am); for (const r of [u.g, u.p]) if (--r.n <= 0) b.inv.splice(b.inv.indexOf(r), 1); }
    else if (R && full(b, R)) { if (R.batch && !force) return; const C = {}, T = times(b, R); n = 0; for (const [k, q] of R.need) { const a = subInv(b.inv, k, q * T, true); C[k] = a[0] & 7; n += q * T; } out = rec(R.out, isGunK(R.out) ? AT.make(R.out === 'revolver' ? 0 : C.stock, C.barrel, C.wood) : 0, null, (R.n || 1) * T); }
    else { if (force) no('MÉG HIÁNYZIK VALAMI'); return; }
    b.busy = { out, t: 0 }; emit({ e: 'craft', b: benches.indexOf(b), k: out.k, at: out.at, n: Math.min(14, n) }); refreshBench(b); touch(); save();
  }
  const mGhost = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), mOrb = new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const crafts = [], CT = 3.2;
  function startCraft(ev) {        // mindenkinél: az anyagok felszállnak, pörögnek, izzó gömbbé olvadnak, aztán kialakul a tárgy
    const b = benches[ev.b | 0]; if (!b || !IT[ev.k]) return; const g = new THREE.Group(); g.position.copy(b.F.P(0, 0.98, 0.46)); scene.add(g); const ps = [];
    for (let i = 0; i < Math.max(2, Math.min(14, ev.n | 0)); i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035 + Math.random() * 0.03, 0), mGhost); g.add(m); ps.push({ m, a: i * 2.4, r: 0.35 + Math.random() * 0.2, y: Math.random() * 0.3 - 0.4 }); }
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), mOrb.clone()); orb.scale.setScalar(0.01); g.add(orb); const it = makeItemMesh(ev.k, (ev.at | 0) & 65535); it.scale.setScalar(0.01); it.rotation.y = Math.PI / 2; g.add(it); const l = addLight(new THREE.PointLight(0xffa040, 0.1, 7, 1.6)); l.position.copy(g.position); crafts.push({ g, ps, orb, it, l, t: 0, b, fl: false });
    playSound('craft', g.position, 1.5);      // (v70) kalapács, csiszoló, hegesztés, racsni
  }
  function updateCrafts(dt) {
    for (let i = crafts.length - 1; i >= 0; i--) {
      const c = crafts[i]; c.t += dt; const k = Math.min(1, c.t / 2.0), z = Math.max(0, (c.t - 2.0) / (CT - 2.0));
      for (const p of c.ps) { const r = p.r * (1 - k * k), a = p.a + c.t * (2 + k * 12); p.m.position.set(Math.cos(a) * r, p.y * (1 - k), Math.sin(a) * r * 0.7); p.m.rotation.set(c.t * 5, c.t * 4, 0); p.m.visible = c.t < 2.0; }
      c.orb.scale.setScalar(z ? Math.max(0.01, 1.5 * (1 - z)) : 0.2 + k * 1.1 + Math.sin(c.t * 30) * 0.05 * k); c.orb.material.opacity = z ? 1 - z : 0.35 + k * 0.6; c.l.intensity = z ? 9 * (1 - z) : 1 + k * 7; c.it.scale.setScalar(Math.max(0.01, Math.min(1, z * 1.6))); c.it.rotation.y += dt * (9 - z * 7);
      if (Math.random() < dt * 40) addSpark(t1.copy(c.g.position), t2.set(Math.random() - 0.5, Math.random() * 0.7, Math.random() - 0.5).multiplyScalar(2 + k * 4), 0.4 + Math.random() * 0.5, 1);
      if (!c.fl && c.t > 2.0) { c.fl = true; fxFlash(c.g.position, 0xffc070, 9, 1.2, 0.25); for (let j = 0; j < 60; j++) addSpark(c.g.position, t2.set(Math.random() - 0.5, Math.random() * 0.8 - 0.1, Math.random() - 0.5).multiplyScalar(9), 0.5 + Math.random() * 0.8, 1); }
      if (c.t > CT) { scene.remove(c.g); const j = vLights.indexOf(c.l); if (j >= 0) vLights.splice(j, 1); crafts.splice(i, 1); if (c.b.busy) { const o = c.b.busy.out; c.b.busy = null; playSound('quench', c.b.p, 1.2); if (o.n > 1) stow(c.b, o); else { spawnMine(o, c.b.F.P(0, 0.95, 1.0), t2.set(0, 0.6, 0)); say('KÉSZ: ' + iname(o.k, o.at)); } ok2(); touch(); save(); } }
    }
  }
  function stow(b, o) {      // (v73) több darab egyszerre (puskapor): a táblára; a laborban a hátadon lévő táskába, ami nem fér el, az asztalon marad
    const t = 'KÉSZ: ' + o.n + ' ' + iname(o.k, o.at); if (b.safe) { keep(o); say(t + ' (A TÁBLÁN)'); return; }
    let n = o.n; while (n > 0 && me.pack && putPack(me.pack.ct, { ...o, n: 1 })) n--; if (n > 0) addInv(b.inv, { ...o, n }); say(t + (n ? n < o.n ? ' (TÁSKA + ASZTAL)' : ' (AZ ASZTALON)' : ' (A TÁSKÁDBAN)')); refreshBench(b); ui8();
  }
  function buildBench(o, n, col, safe) {
    const g = new THREE.Group(); scene.add(g); const F = frame(o, n, g, col), b = { p: F.P(0, 0.54, 0.4), F, g, inv: [], show: [], page: 0, busy: null, safe, autoT: 0 };
    F.bx(1.7, 0.09, 0.78, 0, 0.51, 0.41, mWood); F.bx(1.5, 0.012, 0.6, 0, 0.562, 0.41, mSteel); for (const x of [-0.78, 0.78]) for (const z of [0.08, 0.74]) F.bx(0.08, 0.465, 0.08, x, 0.2325, z, mBody); F.bx(1.6, 0.04, 0.66, 0, 0.1, 0.41, mBody); F.hit(1.7, 0.555, 0.78, 0, 0.2775, 0.41);
    F.bx(0.5, 0.24, 0.4, -0.45, 0.24, 0.4, mGreen); F.bx(0.34, 0.17, 0.3, 0.45, 0.205, 0.4, mYel); for (const x of [-0.4, -0.5]) F.bx(0.02, 0.02, 0.42, x, 0.3, 0.4, mSteel);
    F.bx(1.5, 1.06, 0.06, 0, 1.32, 0.05, mDark); F.bx(1.56, 0.06, 0.1, 0, 1.87, 0.06, M.hazard); F.bx(1.56, 0.06, 0.1, 0, 0.78, 0.06, M.hazard); for (const s of [-1, 1]) F.bx(0.06, 0.24, 0.06, s * 0.6, 0.66, 0.05, mSteel);
    // satu, kalapács, kulcs a szélén
    F.bx(0.14, 0.1, 0.12, 0.74, 0.61, 0.66, mBody); F.bx(0.16, 0.07, 0.035, 0.74, 0.69, 0.7, mSteel); F.bx(0.16, 0.07, 0.035, 0.74, 0.69, 0.62, mSteel); F.add(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 8), mSteel, 0.74, 0.64, 0.75, 0, 0, Math.PI / 2); F.add(new THREE.CylinderGeometry(0.012, 0.014, 0.26, 8), mWood, -0.76, 0.572, 0.5, Math.PI / 2); F.bx(0.11, 0.04, 0.04, -0.76, 0.58, 0.37, mSteel);
    // (v77) lézer pointer párna a barkácsasztal mellett is (a táblára mutatsz vele, mint a raktárnál)
    { const pa = 1.17, pb = 0.42; F.add(new THREE.CylinderGeometry(0.045, 0.06, 0.86, 12), mSteel, pa, 0.43, pb); F.add(new THREE.CylinderGeometry(0.17, 0.19, 0.04, 18), mBody, pa, 0.02, pb); F.bx(0.3, 0.03, 0.24, pa, 0.87, pb, mBody); const cu = F.add(new THREE.SphereGeometry(0.14, 18, 10), mGreen, pa, 0.9, pb); cu.scale.set(1, 0.36, 0.75); F.hit(0.18, 0.9, 0.18, pa, 0.45, pb);
      label(F, signTex('LÉZER POINTER', null, '#ff6a5a', '#1d1d16', 4.5), 0.32, 0.07, pa, 0.79, pb + 0.125); b.laser = F.P(pa, 0.972, pb); }
    mergeChildren(g); const pnl = panel(g, 900, 640, 1.4, 0.995, F.P(0, 1.32, 0.085), n, p => drawBench(b, p), (x, y) => clickBench(b, x, y), { near: 2.6 }); b.panel = pnl;
    b.lm = makeItemMesh('laser'); b.lm.position.copy(b.laser); b.lm.quaternion.copy(F.q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 1.1, 0))); b.lm.name = 'lz'; g.add(b.lm); label(F, signTex('BARKÁCSASZTAL', null, '#ffb43d', '#1a1408', 5), 1.1, 0.2, 0, 2.01, 0.06);
    benches.push(b); return b;
  }

  // ============================================================
  //  LÁDÁK (30 percenként újratöltődnek) + földi zsákmány – a host gépén dől el
  // ============================================================
  const chests8 = [], REFILL = 1800, GROUND_N = 52;
  function buildLoot(o, n) {
    const g = new THREE.Group(); scene.add(g); const F = frame(o, n, g, colDL), c = { p: F.P(0, 0.28, 0.3), F, g, open: false, t: 0, re: 0 };
    F.bx(0.96, 0.03, 0.5, 0, 0.03, 0.31, mDark); for (const s of [-1, 1]) { F.bx(0.96, 0.28, 0.03, 0, 0.17, 0.31 + s * 0.235, mGreen); F.bx(0.03, 0.28, 0.5, s * 0.465, 0.17, 0.31, mGreen); for (const e of [-1, 1]) F.bx(0.05, 0.29, 0.02, s * 0.3, 0.17, 0.31 + e * 0.255, mBody); } F.bx(0.9, 0.02, 0.44, 0, 0.19, 0.31, mDark); F.hit(0.96, 0.3, 0.5, 0, 0.15, 0.31);
    F.bx(0.14, 0.07, 0.02, 0, 0.26, 0.565, mYel); const lid = new THREE.Group(); lid.name = 'lid'; lid.position.copy(F.P(0, 0.317, 0.06)); lid.quaternion.copy(F.q); g.add(lid); const lb_ = (w, h, d, x, y, z, m) => { const e = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); e.position.set(x, y, z); lid.add(e); };
    lb_(0.98, 0.06, 0.52, 0, 0.03, 0.25, mGreen); for (const s of [-1, 1]) lb_(0.05, 0.075, 0.535, s * 0.3, 0.032, 0.25, mBody); lb_(0.98, 0.02, 0.03, 0, 0.065, 0.45, mYel); mergeChildren(g); label(F, signTex('LÁDA', null, '#ffd94a', '#16241b', 3), 0.3, 0.1, 0, 0.14, 0.5615); c.lid = lid; chests8.push(c); return c;
  }
  function openChest(i) { const c = chests8[i]; if (!c || c.open) return false; emit({ e: 'lch', i }); return true; }
  function onChest(i) {
    const c = chests8[i]; if (!c || c.open) return; c.open = true; c.re = gameT + REFILL; if (Math.abs(c.p.x - hv.x) < 14) playSound('chest', c.p, 1.2); if (!isAuth()) return;
    const n = 2 + (Math.random() < 0.6 ? 1 : 0) + (Math.random() < 0.25 ? 1 : 0); for (let j = 0; j < n; j++) { const r = E8.rollLoot(true); pile(r, c.F.P((j - (n - 1) / 2) * 0.2, 0.26, 0.31), 1, undefined, 0.07); }
  }
  const drop8 = (r, p, gl, v) => emit({ e: 'itDrop', id: myIdOr() + ':g' + (++itemSeq), k: r.k, r: 1, at: r.at | 0, p: A3(p), q: [0, 0, 0, 1], v: v ? A3(v) : [0, 0, 0], fz: -1, am: magCap(r.k, r.at), c: 0, ...(gl ? { gl: 1 } : {}) });
  // (v73) a nyersanyagokból (műanyag, szén, sulfur) egyszerre 2-4 darab van egy kupacban
  function pile(r, p, gl, v, R = 0.11) { const q = IT[r.k].q, n = q ? 2 + ((Math.random() * q) | 0) : 1, a0 = Math.random() * 6; for (let i = 0; i < n; i++) drop8(r, n > 1 ? V(p.x + Math.cos(a0 + i * 6.28 / n) * R, p.y, p.z + Math.sin(a0 + i * 6.28 / n) * R) : p, gl, v); }
  function groundSpot() {
    if (!NAV.a) navBuild(); const L = dl.spawns;
    for (let k = 0; k < 30; k++) { const s = L[(Math.random() * L.length) | 0]; if (inSafe8(s, 1)) continue; const x = s.x + (Math.random() - 0.5) * 8, z = s.z + (Math.random() - 0.5) * 8, c = navCell(x, z); if (c < 0 || NAV.a[c] || !navLine(s.x, s.z, x, z)) continue; if (looseItems.some(i => i.gl && Math.hypot(i.m.position.x - x, i.m.position.z - z) < 2)) continue; return V(x, 0.05, z); } return null;
  }
  let gndT = 0, gndOn = false, lastHost = null;
  function updateLoot(dt) {
    const gid = net.connected && !net.isHost && net.hostConn ? net.hostConn.peer : null;
    if (gid !== lastHost) { lastHost = gid; if (gid) { for (const L of looseItems.filter(x => x.gl && x.owner !== gid)) removeLoose(L.id); } }
    for (const c of chests8) { c.g.visible = Math.abs(c.p.x - hv.x) < 22 && Math.abs(c.p.z - hv.z) < 22; const go = c.open ? 1 : 0; if (c.t !== go) { c.t += Math.sign(go - c.t) * Math.min(Math.abs(go - c.t), dt * 2.2); c.lid.rotation.setFromQuaternion(c.F.q); c.lid.quaternion.copy(c.F.q).multiply(tq.setFromAxisAngle(t1.set(1, 0, 0), -c.t * 1.75)); } }
    if (!isAuth()) return;
    const some = inDL(hv) || [...net.remotes.values()].some(r => inDL(r.h)); let re = false; for (const c of chests8) if (c.open && gameT > c.re) { for (const L of looseItems.filter(x => x.gl && x.m.position.distanceTo(c.p) < 0.7)) emit({ e: 'itPick', id: L.id }); c.open = false; re = true; } if (re) emit({ e: 'lcs', o: chests8.map((c, i) => c.open ? i : -1).filter(i => i >= 0) });
    if (!some || (gndT -= dt) > 0) return; gndT = gndOn ? 12 : 0.05;
    const n = looseItems.reduce((a, L) => a + (L.gl && !chests8.some(c => L.m.position.distanceTo(c.p) < 0.6) ? 1 : 0), 0); if (n >= GROUND_N) { gndOn = true; return; } const p = groundSpot(); if (p) pile(E8.rollLoot(false), p, 1);
  }
  function botLoot(n) {
    const p = n.b && n.b.r ? n.head.clone() : n.head.clone(); p.y = Math.max(0.4, p.y - 0.3); const k = n.mon ? 2 + (Math.random() < 0.4 ? 1 : 0) : Math.random() < 0.75 ? 1 : 0; for (let i = 0; i < k; i++) pile(E8.rollLoot(n.mon && Math.random() < 0.5), p, 0, V((Math.random() - 0.5) * 2.4, 1.8, (Math.random() - 0.5) * 2.4));
  }
  function syncTo(id) {
    for (const L of looseItems) if (L.real && !L.ln && L.k !== 'glow') acSend(id, { e: 'itDrop', id: L.id, k: L.k, r: 1, at: L.at, p: A3(L.m.position), q: [0, 0, 0, 1], v: [0, 0, 0], fz: -1, am: L.ammo | 0, c: 0, ...(L.gl ? { gl: 1 } : {}), ...(L.ct ? { ct: wire(L.ct) } : {}) });
    acSend(id, { e: 'lcs', o: chests8.map((c, i) => c.open ? i : -1).filter(i => i >= 0) }); TR.rooms.forEach((R, r) => acSend(id, { e: 'trs', r, s: R.s })); bdSync(id); irSync(id);
  }

  // ============================================================
  //  CSUKLÓ TAPASZ, HÁTI TÁSKA
  // ============================================================
  const freeH = () => itemFree(handBySide('right')) ? handBySide('right') : itemFree(handBySide('left')) ? handBySide('left') : null;
  function loseHand(h) { const it = h.item; if (!it) return; sgFreeSup(it); if (it.snd) { it.snd.stop(); it.snd = null; } scene.remove(it.m); h.item = null; h.busy = false; }
  const alive = s => me.holster === s || me.back[s.k] === s;
  function killCopies(s) { for (const h of hands) if (h.item && h.item.link === s) loseHand(h); for (const L of looseItems.filter(x => x.link === s)) emit({ e: 'itPick', id: L.id }); }
  function clearSrc(s) { scene.remove(s.m); if (me.holster === s) me.holster = null; if (me.back[s.k] === s) delete me.back[s.k]; touch(); }
  function unlink(s) { killCopies(s); clearSrc(s); }
  function dropSrc(s) { const r = itRec(s); killCopies(s); clearSrc(s); bodyFront(t3, 0.5, -0.45); spawnMine(r, t3, t2.copy(_bkF).multiplyScalar(0.8)); }
  function bodyFront(out, d, dy) { getHead(out); camera.getWorldDirection(_bkF); _bkF.y = 0; if (_bkF.lengthSq() < 1e-6) _bkF.set(0, 0, -1); _bkF.normalize(); out.y += dy; return out.addScaledVector(_bkF, d); }
  function draw(h, s) { if (!itemFree(h)) return false; killCopies(s); giveItem(h, s.k, { real: true, at: s.at, ammo: s.ammo, ch: s.ch, link: s }); h.item.cool = 0.2; h.item.grace = gameT + 1; me.backLast = s.k; return true; }
  function wearPatch(h) { if (me.patch) { no('MÁR VAN RAJTAD TAPASZ'); return; } loseHand(h); me.patch = true; haptic(handBySide('left'), 0.8, 120); ok2(); say('TAPASZ A BAL KEZEDEN: MOST MÁR MAGADRA TEHETSZ FEGYVERT'); touch(); save(); }
  function wearPack(h) {
    if (me.pack) { no('MÁR VAN RAJTAD TÁSKA'); return false; } if (Object.keys(me.back).length) { no('ELŐBB VEDD LE A FEGYVERT A HÁTADRÓL'); return false; }
    const ct = h.item.ct || [], k = h.item.k; loseHand(h); const m = makeItemMesh(k); scene.add(m); me.pack = { ct, m, k }; ok2(); touch(); save(); return true;
  }
  function takePack(h) { if (!me.pack || !h || !itemFree(h)) return false; const p = me.pack; scene.remove(p.m); me.pack = null; giveItem(h, p.k, { real: true, ct: p.ct }); closeUI(); touch(); return true; }
  // (v75) a halmozható anyagokból 9 darab fér egy helyre (egy új anyag mindig új helyet kezd)
  const used = ct => { const m = new Map(); let a = 0; for (const r of ct) { const I = IT[r.k]; if (!I) continue; if (I.st) { const q = r.k + '|' + (r.at || 0); m.set(q, (m.get(q) || 0) + r.n); } else a += I.sl * r.n; } for (const [q, n] of m) a += IT[q.split('|')[0]].sl * Math.ceil(n / 9); return a; };
  const capOf = ct => { if (me.pack && me.pack.ct === ct) return IT[me.pack.k].cap; for (const h of hands) if (h.item && h.item.ct === ct && isPack(h.item.k)) return IT[h.item.k].cap; return 60; };      // melyik táskáé ez a tartalom
  const addCt = (ct, r) => { if (IT[r.k].st) addInv(ct, { ...r, n: 1 }); else ct.push({ ...r, n: 1 }); };
  // (v74) fa darab a deszkázáshoz: a másik kezedből vagy a táskádból; a baltával kiszedett visszakerül
  const woodAt = () => { for (const h of hands) if (h.item && h.item.real && h.item.k === 'wood') return { h }; for (const ct of [me.pack && me.pack.ct, ...hands.map(h => h.item && h.item.real && isPack(h.item.k) ? h.item.ct : null)]) if (ct) { let i = ct.findIndex(r => r.k === 'wood' && !(r.at & 7)); if (i < 0) i = ct.findIndex(r => r.k === 'wood'); if (i >= 0) return { ct, i }; } return null; };
  const hasWood = () => !!woodAt();
  function takeWood() { const w = woodAt(); if (!w) return false; if (w.h) loseHand(w.h); else { if (--w.ct[w.i].n <= 0) w.ct.splice(w.i, 1); ui8(); } touch(); save(); return true; }
  function giveIron(p, n) { let k = 0; for (let i = 0; i < n; i++) { const r = rec('iron'); if (me.pack && putPack(me.pack.ct, r)) { k++; continue; } spawnMine(r, p, V((Math.random() - 0.5) * 1.6, 1.4, (Math.random() - 0.5) * 1.6)); } if (k) { playSound('pack', null, 0.5); ui8(); } say('+' + n + ' VAS DARAB'); save(); }      // (v75) a csákánnyal kiütött vas
  function giveWood(p) { const r = rec('wood'); if (me.pack && putPack(me.pack.ct, r)) { ui8(); save(); return; } spawnMine(r, p, V((Math.random() - 0.5), 1, (Math.random() - 0.5))); }
  function putPack(ct, r) { if (IT[r.k].sl >= 99 || used([...ct, r]) > capOf(ct)) return false; addCt(ct, r); touch(); return true; }
  function handToPack(h, ct) { const it = h.item; if (!it || !it.real || it.link || it.fuse != null) return false; if (!putPack(ct, itRec(it))) { no(IT[it.k].sl >= 99 ? 'EZT NEM LEHET A TÁSKÁBA TENNI' : 'NEM FÉR BE A TÁSKÁBA'); return false; } loseHand(h); playSound('pack', null, 0.6); haptic(h, 0.8, 70); ui8(); save(); return true; }
  // (v70) a kéz (vagy a benne lévő tárgy) hozzáér a hátamon lévő táskához
  const inPack = (m, p, x, z, y0, y1) => { t3.copy(p); m.worldToLocal(t3); const K = m.userData.k === 'bigpack' ? 1.2 : 1; return Math.abs(t3.x) < x * K && Math.abs(t3.z + 0.05) < z * K && t3.y > y0 && t3.y < y1; };
  function touchPack(h, it) { if (!me.pack) return false; placePack8F(); const m = me.pack.m; m.updateMatrixWorld(true); return inPack(m, h.vis, 0.3, 0.27, -0.55, 0.22) || inPack(m, it.m.position, 0.26, 0.24, -0.5, 0.18); }
  const placePack8F = () => { myBackFrame(); placePack8(me.pack.m); };
  // fénylő rúd: csak én látom; a jelölése falon át is látszik, távolról sem lesz túl kicsi
  function glowInit(L) {
    const mk = E8.glowMark(L.at), l = addLight(new THREE.PointLight(E8.GLOW_HEX[L.at % 6], 3.2, 5.5, 1.6)); mk.userData.noCull = true; scene.add(mk); L.mk = mk; L.li = l;
    L.gw = () => { scene.remove(mk); mk.userData.rod.geometry.dispose(); mk.userData.rod.material.dispose(); mk.userData.halo.material.dispose(); const i = vLights.indexOf(l); if (i >= 0) vLights.splice(i, 1); };
    const own = looseItems.filter(x => x.k === 'glow'); if (own.length >= 40) { const o = own[0]; keep(rec('glow', o.at)); removeLoose(o.id); say('A LEGRÉGEBBI RÚD VISSZAKERÜLT A TÁBLÁRA'); }      // legfeljebb 40 jelölés
  }
  let glowL = null; const glowH = new Map();
  function updateGlow() {
    for (const L of looseItems) { if (!L.mk) continue; const p = L.m.position, d = p.distanceTo(hv), on = d < 160 && !game.mine && !mapAt(hv); L.mk.visible = on; L.li.position.copy(p); L.li.position.y += 0.08; if (!on) continue;
      // (v72) a sötét laborban a kamera csak kb. 21 m-ig rajzol, a távolabbi rúd jele ezért eltűnt: a jelet ugyanabban az irányban közelebb rajzoljuk, ugyanakkorának látszik
      const D = Math.min(d, camera.far * 0.8), K = D / Math.max(d, 0.001); L.mk.position.copy(hv).addScaledVector(t3.subVectors(p, hv), K); L.mk.quaternion.copy(L.m.quaternion); L.mk.userData.rod.position.set(0, 0, -0.04 * K); const far = Math.max(1, d * 0.14) * K, fat = Math.max(1, d * 0.34) * K; L.mk.userData.rod.scale.set(fat, fat, far); L.mk.userData.halo.scale.setScalar(Math.max(0.3, d * 0.15) * K); L.mk.userData.halo.material.opacity = 0.85 + Math.sin(gameT * 2.4 + p.x) * 0.15; }
    const h = hands.find(x => x.item && x.item.k === 'glow'); if (h && !glowL) glowL = addLight(new THREE.PointLight(0xffffff, 3.2, 5.5, 1.6)); if (glowL) { glowL.intensity = h ? 3.2 : 0; if (h) { glowL.color.setHex(E8.GLOW_HEX[h.item.at % 6]); glowL.position.copy(h.item.m.position); } }
    for (const x of hands) { const on = x.item && x.item.k === 'glow'; let s = glowH.get(x); if (s && (!on || s.at !== x.item.at)) { scene.remove(s.o); s.o.material.dispose(); glowH.delete(x); s = null; } if (on) { if (!s) { s = { at: x.item.at, o: E8.glowHalo(x.item.at, false) }; s.o.scale.setScalar(0.34); scene.add(s.o); glowH.set(x, s); } s.o.position.copy(x.item.m.position); } }
  }
  function glowColor(h, it) { const at = (it.at + 1) % 6, m = makeItemMesh('glow', at); m.position.copy(it.m.position); m.quaternion.copy(it.m.quaternion); scene.remove(it.m); scene.add(m); it.m = m; it.at = at; playSound('snap', m.position, 0.9); haptic(h, 0.5, 30); touch(); }
  function wearButton() {
    if (me.dead || game.mine) return false;
    const h = hands.find(x => x.item && x.item.real && x.item.k !== 'laser');
    if (h) {
      const it = h.item, k = it.k;
      if (it.link) { loseHand(h); beep(330, 0.06, 0.05, 'square'); }
      else if (k === 'patch') wearPatch(h); else if (isPack(k)) wearPack(h); else if (k === 'headlamp') { if (me.lamp) no('MÁR VAN RAJTAD LÁMPA'); else wearLamp(h); }
      else if (me.pack && it.fuse == null && IT[k].sl < 99 && (!storable(k) || isLongK(k) || !me.patch)) handToPack(h, me.pack.ct);      // (v70) táskával a hátadon: Y / X = a táskába
      else if (!storable(k)) no('EZT NEM LEHET MAGADRA TENNI'); else if (!me.patch) no('ELŐBB KELL EGY HÁT / CSUKLÓ TAPASZ'); else if (it.fuse != null) no(); else if (isLongK(k)) storeBack(h); else storeWrist(h);
      touch(); return true;
    }
    if (hands.some(x => x.item && x.item.k !== 'laser')) return false;
    const L = [me.holster, ...Object.values(me.back)].filter(s => s && s.real); if (L.length) { for (const s of L) dropSrc(s); beep(260, 0.08, 0.06, 'square'); save(); return true; }
    if (me.holster || Object.keys(me.back).length) return false;
    if (me.pack && desk.on) { takePack(freeH()); return true; }
    if (me.patch) { const f = itemFree(handBySide('right')) ? handBySide('right') : freeH(); if (!f) return true; me.patch = false; giveItem(f, 'patch', { real: true }); f.item.grace = gameT + 2.5; touch(); save(); return true; }
    return false;
  }
  // (v75) Z = minden le rólad: ami viselt dolog, a szabad kezedbe kerül, ha nincs szabad kezed, a földre esik
  function stripAll() {
    if (me.dead || game.mine) return false; let n = 0; const fr = () => bodyFront(t3, 0.5, -0.45), fv = () => t2.copy(_bkF).multiplyScalar(0.8);
    const give = (k, o, drop) => { const h = freeH(); if (h) { giveItem(h, k, { real: true, ...o }); h.item.grace = gameT + 1; h.item.cool = 0.3; } else drop(); n++; };
    for (const s of [me.holster, ...Object.values(me.back)].filter(Boolean)) { killCopies(s); if (!s.real) { clearSrc(s); continue; } const r = itRec(s); clearSrc(s); give(r.k, { at: s.at, ammo: s.ammo, ch: s.ch }, () => spawnMine(r, fr(), fv())); }
    if (me.pack) { const p = me.pack; scene.remove(p.m); me.pack = null; closeUI(); give(p.k, { ct: p.ct }, () => spawnMine(rec(p.k), fr(), fv(), p.ct)); }
    if (me.lamp) { me.lamp = false; if (me.lampReal) give('headlamp', {}, () => spawnMine(rec('headlamp'), fr(), fv())); else n++; }
    if (me.patch) { me.patch = false; give('patch', {}, () => spawnMine(rec('patch'), fr(), fv())); }
    if (!n) { no('NINCS RAJTAD SEMMI'); return false; } beep(300, 0.07, 0.06, 'square'); setTimeout(() => beep(220, 0.07, 0.05, 'square'), 70); touch(); save(); return true;
  }
  function storeBack(h) { if (me.pack) { no('HÁTI TÁSKA MELLÉ NEM FÉR FEGYVER A HÁTADRA'); return false; } const o = me.back[h.item.k]; if (o) { if (o.real) dropSrc(o); else clearSrc(o); } const ok = backStore(h); touch(); save(); return ok; }
  function storeWrist(h) {
    const it = h.item, o = me.holster; if (o) { if (o.real) dropSrc(o); else { scene.remove(o.m); me.holster = null; } } const m = makeItemMesh(it.k, it.at); m.scale.setScalar(HOLSTER_SCALE[it.k] || 0.7); scene.add(m);
    me.holster = { k: it.k, m, at: it.at, real: true, ammo: it.ammo | 0, ch: !!it.ch }; loseHand(h); haptic(handBySide('left'), 0.6, 60); beep(380, 0.06, 0.05, 'square'); save(); return true;
  }
  // viselt dolgok kirajzolása (én és a többiek)
  const cq = new THREE.Quaternion();
  function placeCuff(m, gq, vis, av) {
    if (av && av.armAt) { av.armAt('left', 0.72, m.position, t2); t2.negate(); t1.set(0, 1, 0).applyQuaternion(gq); t1.addScaledVector(t2, -t1.dot(t2)); if (t1.lengthSq() > 1e-4) { t1.normalize(); m.quaternion.setFromRotationMatrix(_bkM.makeBasis(t3.crossVectors(t1, t2), t1, t2)); return; } }
    m.quaternion.copy(gq); m.position.copy(vis).add(t1.set(0, 0, 0.135).applyQuaternion(gq));
  }
  function placePack8(m) { m.position.copy(_bkC).addScaledVector(_bkU, 0.16).addScaledVector(_bkB, 0.075); _bkM.makeBasis(t1.copy(_bkR).negate(), _bkU, t2.copy(_bkB).negate()); m.quaternion.setFromRotationMatrix(_bkM); }
  function remoteWear(r, code) {
    const W = r.wear8 || (r.wear8 = {}); for (const [bit, k] of [[4, 'backpack'], [16, 'bigpack'], [8, 'patch']]) {
      const on = !!(code & bit) && (k !== 'patch' || (r.lq && !(r.ms & 2))); if (!on) { if (W[k]) W[k].visible = false; continue; } if (!W[k]) { W[k] = makeItemMesh(k); scene.add(W[k]); } W[k].visible = true;
      if (k === 'patch') placeCuff(W[k], r.lq, r.l, r.avatar); else { _bkF.set(0, 0, -1).applyQuaternion(r.q); _bkF.y = 0; if (_bkF.lengthSq() < 1e-6) _bkF.set(0, 0, -1); _bkF.normalize(); backFrame(r.avatar, r.h, _bkF); placePack8(W[k]); } }
    { const on = !!(r.rq && !r.d && !(r.ms & 4) && !r.m && !r.pcm && dl && inDL(r.h));      /* (v77) PC-s játékosnak nincs órája (neki a képernyő sarkában van) */ if (on && !W.watch) { W.watch = watchMesh(false); scene.add(W.watch); } if (W.watch) { W.watch.visible = on; if (on) placeWatch(W.watch, r.rq, r.r, r.avatar); } }      // (v75) a többiek órája
  }
  function placeWrist(m, gq, vis, av) { placeCuff(m, gq, vis, av); m.position.addScaledVector(t1.set(0, 1, 0).applyQuaternion(m.quaternion), 0.062); m.quaternion.multiply(tq.setFromAxisAngle(t1.set(0, 0, 1), Math.PI / 2)); m.updateMatrixWorld(true); }
  const removeWear = r => { if (r.wear8) for (const k in r.wear8) scene.remove(r.wear8[k]); };
  // ---- (v75) ÓRA a jobb csuklón (csak a titkos laborban = survival): pénzérme, papírpénz, élet, elvérzés ----
  const watch = { m: null, g: null, t: null, key: '', T: 0 };
  function watchMesh(mine) {
    if (mine) watch.key = '';
    const g = new THREE.Group(), band = new THREE.MeshPhongMaterial({ color: 0x1c1f22, shininess: 30 }), metal = new THREE.MeshPhongMaterial({ color: 0x8a9098, shininess: 120, specular: 0xffffff });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.041, 0.022, 22, 1, true), new THREE.MeshPhongMaterial({ color: 0x1c1f22, shininess: 30, side: THREE.DoubleSide })); ring.rotation.x = Math.PI / 2; g.add(ring);
    const cs = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.012, 0.05), metal); cs.position.y = 0.044; g.add(cs);
    const bz = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.003, 0.044), band); bz.position.y = 0.0505; g.add(bz);
    let mat; if (mine) { const c = document.createElement('canvas'); c.width = 320; c.height = 256; watch.g = c.getContext('2d'); watch.t = new THREE.CanvasTexture(c); watch.t.colorSpace = THREE.SRGBColorSpace; mat = new THREE.MeshBasicMaterial({ map: watch.t, fog: false, toneMapped: false }); }
    else mat = new THREE.MeshBasicMaterial({ color: 0x0c3a1e, fog: false });
    const fc = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.04).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), mat); fc.position.y = 0.0525; g.add(fc); g.userData.face = fc;
    return g;
  }
  // (v77) VR: az óra egy helyen marad a csuklón, a számlap a kontroller teteje felé néz (normál kéztartásnál felfelé) -> a kezed forgatásával nézed meg.
  //       Eddig a kontroller egy majdnem a karral párhuzamos tengelyéhez igazodott, ezért körbe-körbe csúszkált a karon.
  function placeWatch(m, gq, vis, av, look) {
    if (av && av.armAt) { av.armAt('right', 0.86, m.position, t2); if (look) getHead(t1).sub(m.position).normalize(); else t1.set(0, 0, -1).applyQuaternion(gq); t1.addScaledVector(t2, -t1.dot(t2)); if (t1.lengthSq() > 1e-4) { t1.normalize(); m.quaternion.setFromRotationMatrix(_bkM.makeBasis(t3.crossVectors(t1, t2), t1, t2)); m.updateMatrixWorld(true); return; } }
    m.quaternion.copy(gq); m.position.copy(vis).add(t1.set(0, 0, 0.12).applyQuaternion(gq)); m.updateMatrixWorld(true);
  }
  function drawWatch() {
    const g = watch.g, hp = Math.max(0, Math.min(100, Math.round((1 - (me.dmg || 0)) * 100))), bl = me.bleedT > 0 ? Math.ceil(me.bleedT) : 0, blink = bl && (gameT * 2 | 0) % 2;
    const key = S.coins + '|' + (me.points | 0) + '|' + hp + '|' + bl + '|' + blink; if (key === watch.key) return; watch.key = key;
    g.fillStyle = '#05080a'; g.fillRect(0, 0, 320, 256); g.strokeStyle = bl ? (blink ? '#ff2020' : '#6a0a0a') : '#2f6a48'; g.lineWidth = 8; g.strokeRect(4, 4, 312, 248);
    money(g, 1, S.coins, 20, 40, 40, 'left'); money(g, 0, me.points | 0, 20, 96, 40, 'left');
    g.fillStyle = '#e8203a'; g.beginPath(); const hx = 36, hy = 152; g.moveTo(hx, hy + 14); g.bezierCurveTo(hx - 22, hy - 2, hx - 12, hy - 20, hx, hy - 8); g.bezierCurveTo(hx + 12, hy - 20, hx + 22, hy - 2, hx, hy + 14); g.fill();
    g.fillStyle = '#3a0e12'; g.fillRect(66, 136, 236, 30); g.fillStyle = hp > 50 ? '#3dff7a' : hp > 25 ? '#ffd94a' : '#ff3030'; g.fillRect(66, 136, 236 * hp / 100, 30); scrText(g, hp + '%', 184, 152, 28, '#ffffff', 'center');
    if (bl) scrText(g, 'ELVÉRZEL ' + bl + ' MP', 160, 214, 40, blink ? '#ff3030' : '#ff9a9a', 'center', 300); else scrText(g, 'NEM VÉRZEL', 160, 214, 34, '#6a8a74', 'center', 300);
    watch.t.needsUpdate = true;
  }
  // (v77) PC: nincs óra a kezeden, a jobb alsó sarokban látod ugyanezt (mint más játékokban)
  let watchHud = null;
  function updateWatch() {
    const R = handBySide('right'), surv = !!(dl && inDL(getHead(t3)) && !me.dead && me.form === 0 && !game.mine), on = !!(R && surv && !armGone(R) && !desk.on), hud = surv && desk.on;
    if (on && !watch.m) { watch.m = watchMesh(true); watch.m.traverse(o => o.layers.enable(MIRROR_LAYER)); scene.add(watch.m); }
    if (hud && !watch.g) watchMesh(true);
    if (hud && !watchHud) { watchHud = watch.g.canvas; watchHud.style.cssText = 'position:fixed;right:14px;bottom:14px;width:240px;height:192px;z-index:20;pointer-events:none;border-radius:10px;box-shadow:0 0 0 2px #0008;opacity:.93'; document.body.appendChild(watchHud); }
    if (watchHud) watchHud.style.display = hud ? 'block' : 'none';
    if (watch.m) { watch.m.visible = on; if (on) placeWatch(watch.m, R.gq, R.vis, myFPAvatar, false); }
    if (on || hud) drawWatch();
  }
  let cuffM = null;
  function updateWear() {
    updateWatch();
    const L = handBySide('left'), on = me.patch && !me.dead && !armGone(L) && me.form === 0 && !game.mine; if (on && !cuffM) { cuffM = makeItemMesh('patch'); cuffM.traverse(o => o.layers.enable(MIRROR_LAYER)); scene.add(cuffM); } if (cuffM) { cuffM.visible = on; if (on) placeCuff(cuffM, L.gq, L.vis, myFPAvatar); }
    if (me.pack) { myBackFrame(); me.pack.m.visible = !me.dead; placePack8(me.pack.m); }
  }
  // ---- táska menü (PC: N, VR: B) ----
  let dom = null; const vrP = new THREE.Group(); vrP.visible = false; scene.add(vrP);
  const packHand = () => hands.find(x => x.item && (isPack(x.item.k) || x.item.k === 'bag') && x.item.real), openPack = () => { const h = packHand(); return h ? (h.item.ct || (h.item.ct = [])) : me.pack ? me.pack.ct : null; };
  const packK = () => { const h = packHand(); return h ? h.item.k : me.pack ? me.pack.k : 'backpack'; }, packCap = () => IT[packK()].cap || 60;
  const VG = [20, 78, 960, 560];
  const vrPanel = panel(vrP, 1000, 700, 0.56, 0.392, V(0, 0, 0), V(0, 0, 1), p => {
    const g = p.g, ct = openPack() || [], cap = packCap(), bag = packK() === 'bag'; g.fillStyle = '#12160f'; g.fillRect(0, 0, 1000, 700); g.strokeStyle = '#a8b06a'; g.lineWidth = 8; g.strokeRect(4, 4, 992, 692); scrText(g, IT[packK()].n + (bag ? '' : '  ' + used(ct) + ' / ' + cap), 500, 42, 46, '#d8e08a', 'center', 940);
    drawGrid(g, ct, cap, ...VG, p.hi); const e = ct[p.hi]; scrText(g, e ? rname(e) : vrH ? 'MUTASS RÁ A LÉZERREL + RAVASZ = KIVESZED' : 'KELL EGY SZABAD KÉZ A LÉZERHEZ', 500, 666, 34, e ? '#ffffff' : vrH ? '#9aa383' : '#ff9a5a', 'center', 940);
  }, (x, y) => { const i = hitGrid(x, y, packCap(), ...VG); if (i >= 0) takeOut(i, vrH); }, { near: 1.2, far: 2, hi: -1 });
  // (v73) VR: amíg nyitva van a táska felülete, a szabad kezedben magától ott a lézer
  let vrH = null, lzM = null;
  function packLaser() {
    const on = vrP.visible && !desk.on && !me.dead, hs = on ? [handBySide('right'), handBySide('left')].filter(h => h && itemFree(h)) : [], was = vrH;
    if (!hs.includes(vrH)) vrH = hs[0] || null; for (const h of hs) if (h !== vrH && h.trigDown) { vrH = h; h.trigDown = h.tr8 = false; }      // a másik kéz ravasza átveszi
    if (was !== vrH) { vrPanel.dirty = true; vrPanel.hi = -1; } if (lzM) lzM.visible = !!vrH; if (!vrH) return; if (!lzM) { lzM = makeItemMesh('laser'); scene.add(lzM); }
    lzM.position.copy(vrH.vis); vrH.ray.getWorldQuaternion(lzM.quaternion); lzM.updateMatrixWorld(true); a0.set(0, 0, -0.106).applyMatrix4(lzM.matrixWorld); d0.set(0, 0, -1).applyQuaternion(lzM.quaternion);
    const q = rayPanel(vrPanel, a0, d0, 3), hi = q ? hitGrid(q.x, q.y, packCap(), ...VG) : -1; if (hi !== vrPanel.hi) { vrPanel.hi = hi; vrPanel.dirty = true; const ct = openPack(); if (hi >= 0 && ct && ct[hi]) haptic(vrH, 0.2, 12); }
    beam.visible = true; dot.visible = !!q; beam.position.copy(a0); beam.quaternion.setFromUnitVectors(t1.set(0, 0, -1), d0); beam.scale.z = q ? q.l : 1.2; if (q) dot.position.copy(a0).addScaledVector(d0, q.l - 0.005);
    if (q && (vrH.trigDown || vrH.tr8)) clickPanel({ ...q, p: vrPanel });
  }
  function takeOut(i, hh) {
    const ct = openPack(); if (!ct || !ct[i]) return false; const h = hh && itemFree(hh) ? hh : freeH(); if (!h) { no('NINCS SZABAD KEZED'); return false; } const r = ct[i]; if (!canTake(h, r.k)) return false; if (--r.n <= 0) ct.splice(i, 1);
    giveItem(h, r.k, { real: true, at: r.at, ammo: r.am }); if (!desk.on) h.item.grace = gameT + 4; touch(); ui8(); save(); return true;
  }
  // (v73) PC: a táska felületén az egér helyett lézer van a kezedben
  let lzU = null;
  function lzUI(on) {
    if (lzU) { removeEventListener('mousemove', lzU.f); removeEventListener('resize', lzU.f); lzU.e.remove(); lzU = null; document.body.classList.remove('lzOn'); } if (!on) return;
    if (!document.getElementById('lzCss')) { const s = document.createElement('style'); s.id = 'lzCss'; s.textContent = 'body.lzOn,body.lzOn *{cursor:none!important}#packUI button.it:hover{border-color:#ff4a3a!important;background:#5a2320!important}'; document.head.append(s); }
    const e = document.createElement('div'), mk = s => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;' + s; e.append(d); return d; }; e.id = 'lzUI'; e.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:61;overflow:hidden';
    const bm = mk('height:3px;margin-top:-1.5px;transform-origin:0 50%;background:linear-gradient(90deg,rgba(255,40,40,.95),rgba(255,40,40,.45));box-shadow:0 0 9px 2px rgba(255,30,30,.55)'), dt = mk('width:13px;height:13px;margin:-6.5px;border-radius:50%;background:radial-gradient(#fff 12%,#ff4a3a 45%,#d01010);box-shadow:0 0 14px 5px rgba(255,40,40,.75)'), pen = mk('width:190px;height:26px;margin:-13px 0 0 -150px;transform-origin:150px 50%;border-radius:8px 5px 5px 8px;background:linear-gradient(#4a4e55,#17191d 45%,#0c0d0f);border-right:12px solid #8a1c1c;box-sizing:border-box;box-shadow:0 5px 14px rgba(0,0,0,.6)');
    let x = innerWidth / 2, y = innerHeight / 2; const f = v => { if (v && v.clientX != null) { x = v.clientX; y = v.clientY; } const px = innerWidth * 0.76, py = innerHeight + 6, a = Math.atan2(y - py, x - px), l = Math.hypot(x - px, y - py), T = `rotate(${a}rad)`, t = Math.min(40, l); pen.style.left = px + 'px'; pen.style.top = py + 'px'; pen.style.transform = T; bm.style.left = px + Math.cos(a) * t + 'px'; bm.style.top = py + Math.sin(a) * t + 'px'; bm.style.width = Math.max(0, l - t) + 'px'; bm.style.transform = T; dt.style.left = x + 'px'; dt.style.top = y + 'px'; };
    lzU = { e, f }; addEventListener('mousemove', f); addEventListener('resize', f); document.body.append(e); document.body.classList.add('lzOn'); f();
  }
  function closeUI() { if (dom) { dom.remove(); dom = null; lzUI(false); if (desk.on) deskLock(); } vrP.visible = false; }
  function ui8() {
    if (!dom) return; const ct = openPack(); if (!ct) { closeUI(); return; } dom.innerHTML = '';
    const el = (t, s, x) => { const e = document.createElement(t); e.style.cssText = s; if (x != null) e.textContent = x; return e; }; const held = hands.find(x => x.item && x.item.real && !x.item.link && IT[x.item.k].sl < 99), isBag = !!hands.find(x => x.item && x.item.k === 'bag');
    dom.append(el('div', 'font-size:22px;font-weight:bold;color:#d8e08a;margin-bottom:10px', isBag ? 'CSERE ZSÁK' : IT[packK()].n + '   ' + used(ct) + ' / ' + packCap() + ' hely')); const big = packCap() > 15, sz = big ? 'min(84px,8vw,10vh)' : '112px', pic = big ? 'min(54px,5.2vw,6.4vh)' : '72px', gr = el('div', 'display:grid;grid-template-columns:repeat(' + (big ? 10 : 5) + ',' + sz + ');gap:' + (big ? 5 : 8) + 'px;max-height:72vh;overflow:auto');
    for (let i = 0; i < Math.max(big ? 60 : 15, ct.length); i++) { const r = ct[i], b = el('button', 'height:' + sz + ';padding:1px;overflow:hidden;background:' + (r ? '#46533a' : '#1a2014') + ';border:2px solid #55603a;color:#fff;font:' + (big ? 10 : 12) + 'px Arial'); if (r) { b.className = 'it'; b.title = ''; const im = document.createElement('img'); im.src = icon(r.k, r.at).toDataURL(); im.style.cssText = 'width:' + pic + ';height:' + pic + ';display:block;margin:0 auto'; b.append(im, iname(r.k, r.at) + (r.n > 1 ? ' x' + r.n : '')); b.onclick = () => { if (takeOut(i)) closeUI(); }; } gr.append(b); }
    dom.append(gr); if (held && !isBag) { const b = el('button', 'margin-top:12px;padding:10px 16px;background:#1f7a3c;color:#fff;border:0;font:bold 15px Arial;cursor:pointer', 'BETESZEM: ' + iname(held.item.k, held.item.at)); b.onclick = () => handToPack(held, ct); dom.append(b); } dom.append(el('div', 'margin-top:10px;color:#9aa383;font-size:13px', 'Mutass rá a lézerrel és kattints: kiveszed.   ' + (newK() ? 'B' : 'N') + ' = bezárás'));
  }
  function packButton() {
    if (dom || vrP.visible) { closeUI(); return; } if (me.dead || game.mine) return; if (!openPack()) { if (desk.on) no('NINCS NÁLAD HÁTI TÁSKA'); return; }
    if (desk.on) { dom = document.createElement('div'); dom.id = 'packUI'; dom.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:60;background:rgba(16,20,12,.95);border:3px solid #a8b06a;padding:18px 20px;font-family:Arial;text-align:center'; for (const e of ['mousedown', 'mouseup', 'click']) dom.addEventListener(e, x => x.stopPropagation()); document.body.append(dom); desk.lmb = false; try { document.exitPointerLock(); } catch (e) {} ui8(); lzUI(true); }
    else { const big = packCap() > 15; bodyFront(t3, big ? 0.68 : 0.55, -0.08); vrP.position.copy(t3); vrP.lookAt(getHead(t1)); vrP.scale.setScalar(big ? 1.4 : 1); vrP.updateMatrixWorld(true); vrPanel.hi = -1; vrP.visible = true; vrPanel.dirty = true; } beep(500, 0.05, 0.05, 'square');
  }
  function pour(h, it) {          // fejjel lefelé: egyesével kihullik belőle minden
    if (!it.ct || !it.ct.length || it.pourT > gameT) return; it.pourT = gameT + 0.32; const r = it.ct[it.ct.length - 1], q = { ...r, n: 1 }; if (--r.n <= 0) it.ct.pop();
    t3.copy(E8.PACK_MOUTH).applyMatrix4(it.m.matrixWorld); if (desk.on) bodyFront(t3, 0.75, -0.3); spawnMine(q, t3, t2.set((Math.random() - 0.5) * 0.5, -0.2, (Math.random() - 0.5) * 0.5)); const L = looseItems[looseItems.length - 1]; if (L) L.np = gameT + 1.6; playSound('pack', t3, 0.5); touch(); ui8();      // np: ami most hullott ki, az ne essen rögtön vissza
  }
  // ---- lőszer dobozok ----
  function gunsFor(k) { const g = IT[k].gun, o = []; for (const h of hands) if (h.item && h.item.real && g.includes(h.item.k)) o.push(h.item.link || h.item); if (me.holster && me.holster.real && g.includes(me.holster.k)) o.push(me.holster); for (const b of Object.values(me.back)) if (b.real && g.includes(b.k)) o.push(b); return o; }
  function refill(k) {
    const L = gunsFor(k); if (!L.length) { no('NINCS NÁLAD HOZZÁ VALÓ FEGYVER'); return false; } const s = L.find(x => (x.ammo | 0) < magCap(x.k, x.at)); if (!s) { no('TELE VAN A TÁR'); return false; }
    s.ammo = magCap(s.k, s.at); for (const h of hands) if (h.item && h.item.link === s) h.item.ammo = s.ammo; playSound(s.k === 'shotgun' ? 'sgLoad' : 'load', null, s.k === 'shotgun' ? 1 : 0.8); say('TELE: ' + s.ammo + ' TÖLTÉNY'); touch(); return true;
  }
  function deskReload() {
    if (me.dead || game.mine) return; const h = hands.find(x => x.item && x.item.real && IT[x.item.k].gun); if (h) { if (refill(h.item.k)) { loseHand(h); save(); } return; }
    const ct = me.pack && me.pack.ct, i = ct ? ct.findIndex(r => IT[r.k].gun && gunsFor(r.k).some(s => (s.ammo | 0) < magCap(s.k, s.at))) : -1; if (i >= 0) { if (refill(ct[i].k)) { if (--ct[i].n <= 0) ct.splice(i, 1); save(); ui8(); } } else no('NINCS NÁLAD JÓ TÖLTÉNY');
  }
  // ---- tűzijáték ----
  function fwFx(m) { if (Math.random() < 0.75) { t1.set(0, 0, 0.02).applyQuaternion(m.quaternion).add(m.position); t2.set((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, 1).applyQuaternion(m.quaternion).multiplyScalar(4 + Math.random() * 3); addSpark(t1, t2, 0.35 + Math.random() * 0.4, 1); } }
  const FWC = [0xff5040, 0x50ff70, 0x5090ff, 0xffd040, 0xd060ff];
  function fwEnd(p) { for (let j = 0; j < 110; j++) addSpark(p, t2.set(Math.random() - 0.5, Math.random() - 0.4, Math.random() - 0.5).normalize().multiplyScalar(5 + Math.random() * 5), 0.6 + Math.random() * 0.9, 1, 4); fxFlash(p, FWC[(Math.random() * 5) | 0], 9, 1.5, 0.4); playSound('fwEnd', p, 1.8); }

  // ============================================================
  //  TRADE SZOBÁK (a host vezeti)
  // ============================================================
  const TR = { rooms: [], my: null, mirror: null }; const ANN = { x0: -20.4, x1: -8.2, z0: -6, z1: 6, H: 4.2 }, ANN_SP = V(-12.2, 0.3, 2.4);
  const newS = () => ({ p: ['', ''], y: [0, 0], o: 0, b: [[], []], k: [0, 0] });
  const roomX = r => -62 + r * 9, RZ = [-30, -18], RH = 3.4;      // szoba: 6 m széles (x), 12 m hosszú (z), középen üvegfal
  const trSide = (R, id) => R.s.p.indexOf(id);
  function trOK(id, ev, A) {
    const R = TR.rooms[ev.r]; if (!R || typeof ev.a !== 'string') return false; if (ev.a === 'in') return inRect(A.h, ANN, 2); if (trSide(R, id) < 0) return false;
    if (ev.a === 'put') { ev.it = wire(unwire([ev.it])); if (!ev.it.length) return false; ev.it = ev.it[0]; } return ['out', 'rdy', 'put', 'take', 'bag'].includes(ev.a);
  }
  const trPush = (r, g) => { if (g && g.to !== myIdOr()) acCredit(acS(g.to), 'bag', unwire(g.c)); emit({ e: 'trs', r, s: TR.rooms[r].s, ...(g ? { g } : {}) }); };
  function trHost(id, ev) {
    const r = ev.r | 0, R = TR.rooms[r]; if (!R) return; const s = R.s; let i = s.p.indexOf(id);
    if (ev.a === 'in') { if (i >= 0) return; for (let q = 0; q < TR.rooms.length; q++) if (TR.rooms[q].s.p.includes(id)) return; if (s.o) { if (s.p.some(Boolean)) return; R.s = newS(); } i = R.s.p.indexOf(''); if (i < 0) return; R.s.p[i] = id; R.s.y = [0, 0]; trPush(r); return; }
    if (i < 0) return; const j = 1 - i;
    if (ev.a === 'rdy') { if (!s.p[j]) return; s.y[i] = 1; if (s.y[0] && s.y[1]) s.o = 1; trPush(r); }
    else if (ev.a === 'put') { if (s.o || s.b[i].length >= 60) { trPush(r, { to: id, c: [ev.it] }); return; } const a = group([...unwire(s.b[i]), ...unwire([ev.it])]); s.b[i] = wire(a); s.y = [0, 0]; trPush(r); }
    else if (ev.a === 'take') { if (s.o || !s.b[i].length) return; const c = s.b[i]; s.b[i] = []; s.y = [0, 0]; trPush(r, { to: id, c }); }
    else if (ev.a === 'bag') { if (!s.o || s.k[j] || !s.b[j].length) return; const c = s.b[j]; s.b[j] = []; s.k[j] = 1; trPush(r, { to: id, c }); }
    else if (ev.a === 'out') trLeave(r, i);
  }
  function trLeave(r, i, gone) {
    const R = TR.rooms[r], s = R.s, j = 1 - i, id = s.p[i]; let c = []; if (s.o) { if (!s.k[j]) { c = s.b[j]; s.b[j] = []; s.k[j] = 1; } } else { c = s.b[i]; s.b[i] = []; } s.p[i] = ''; s.y = [0, 0]; if (!s.p[0] && !s.p[1]) R.s = newS(); trPush(r, c.length && !gone ? { to: id, c } : null);
  }
  const trSend = o => { const r = TR.my ? TR.my.r : o.r, ev = { e: 'tr', r, ...o }; emit(ev); };
  function onTrs(ev) {
    const R = TR.rooms[ev.r | 0], s = ev.s; if (!R || !s || !Array.isArray(s.p)) return; R.s = s; const id = myIdOr(), i = s.p.indexOf(id);
    if (ev.g && ev.g.to === id) gotBag(unwire(ev.g.c));
    if (i >= 0 && !TR.my) { TR.my = { r: ev.r | 0, i, over: false }; const p = R.sp[i]; tp8(p, i ? 0 : Math.PI); say(s.p[1 - i] ? 'TRADE: KETTEN VAGYTOK' : 'TRADE: VÁRJ A MÁSIKRA'); }
    if (TR.my && TR.my.r === (ev.r | 0)) { if (i < 0) TR.my = null; else { const open = s.o && !TR.my.o; TR.my.o = s.o; if (open) { ok2(); say('KINYÍLT! MENJ ÁT (VISSZA MÁR NEM TUDSZ)'); } } const a = TR.my ? unwire(s.o ? (s.k[1 - i] ? [] : s.b[1 - i]) : s.b[i]) : []; TR.mirror = a.length ? a : null; touch(); save(); }
    drawTrade();
  }
  function gotBag(c) { if (!c.length) return; const h = freeH(); if (h) { giveItem(h, 'bag', { real: true, ct: c }); h.item.grace = gameT + 8; say('ZSÁK: ' + count(c) + ' TÁRGY VAN BENNE'); } else { for (const x of c) keep(x); say('A TÁRGYAK A TÁBLÁDRA KERÜLTEK'); } touch(); save(); }
  function leaveTrade() { if (!TR.my) return; trSend({ a: 'out' }); TR.my = null; TR.mirror = null; tp8(ANN_SP, Math.PI / 2); touch(); }
  function trPut(h) { const it = h.item; if (!it || !it.real || it.link || it.fuse != null) return; trPutR(itRec(it), it.ct); loseHand(h); }
  function trPutR(r, ct) { if (!TR.my) return; if (r.k !== 'bag') trSend({ a: 'put', it: wire([r])[0] }); for (const x of ct || []) trSend({ a: 'put', it: wire([x])[0] }); beep(260, 0.06, 0.06, 'square'); }
  function drawTrade() {
    for (const R of TR.rooms) { const n = R.s.p.filter(Boolean).length; if (R.n !== n) { R.n = n; R.sign.material.map.dispose(); R.sign.material.map = signTex('SZOBA ' + (R.i + 1), n + ' / 2 EMBER', n > 1 ? '#ff6a5a' : '#3dff7a', '#141a16', 3); R.sign.material.needsUpdate = true; }
      R.ch.forEach((c, i) => { const has = R.s.b[i].length > 0; c.bag.visible = has; c.led.material.color.setHex(R.s.y[i] || R.s.o ? 0x3dff7a : 0x7a1a1a); c.p.dirty = true; }); }
  }
  function buildTrade() {
    const wallM = new THREE.MeshLambertMaterial({ map: TX.wallTexture(91) }), floorM = new THREE.MeshLambertMaterial({ map: TX.floorTexture(92) }); wallM.map.repeat.set(2, 1.4); floorM.map.repeat.set(3, 6);
    for (let r = 0; r < 3; r++) {
      const g = new THREE.Group(); scene.add(g); const x = roomX(r), zc = (RZ[0] + RZ[1]) / 2, L = RZ[1] - RZ[0], b = (w, h, d, a, y, c, m, hit = true) => { const e = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); e.position.set(a, y, c); g.add(e); if (hit) lobbyColliders.push(new THREE.Box3().setFromCenterAndSize(V(a, y, c), V(w, h, d))); return e; };
      b(6.2, 0.2, L + 0.4, x, -0.1, zc, floorM); b(6.2, 0.2, L + 0.4, x, RH + 0.1, zc, M.ceil); for (const s of [-1, 1]) { b(0.2, RH, L + 0.4, x + s * 3.1, RH / 2, zc, wallM); b(6.0, RH, 0.2, x, RH / 2, zc + s * (L / 2 + 0.1), wallM); b(0.04, 0.3, L, x + s * 2.98, 0.15, zc, M.dark, false); b(1.5, 0.05, 0.4, x, RH - 0.03, zc + s * 3, M.lamp, false); const l = addLight(new THREE.PointLight(0xf2fff4, 5, 10, 1.5)); l.position.set(x, RH - 0.5, zc + s * 3); }
      // üvegfal, középen üvegajtó
      for (const s of [-1, 1]) { b(2.0, RH, 0.08, x + s * 2.0, RH / 2, zc, M.glass); b(0.08, RH, 0.12, x + s * 1.0, RH / 2, zc, mSteel, false); } b(2.0, RH - 2.5, 0.08, x, 2.5 + (RH - 2.5) / 2, zc, M.glass); b(2.08, 0.08, 0.12, x, 2.5, zc, mSteel, false);
      const R = { i: r, g, s: newS(), sp: [V(x, 0.3, zc - 4.2), V(x, 0.3, zc + 4.2)], zc, x, t: 0, ch: [], n: -1 }; R.door = new THREE.Group(); R.door.name = 'door'; g.add(R.door); const gl = new THREE.Mesh(new THREE.BoxGeometry(1.92, 2.46, 0.06), new THREE.MeshPhongMaterial({ color: 0x8fd0ff, transparent: true, opacity: 0.32, depthWrite: false, shininess: 100, specular: 0xffffff })); gl.position.set(x, 1.23, zc); R.door.add(gl); for (const y of [0.05, 2.42]) { const e = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 0.08), mSteel); e.position.set(x, y, zc); R.door.add(e); } R.box = new THREE.Box3(V(x - 1, 0, zc - 0.05), V(x + 1, 2.5, zc + 0.05)); lobbyColliders.push(R.box);
      for (const i of [0, 1]) {         // a két oldal: láda, gombok, kijelző
        const n = V(i ? -1 : 1, 0, 0), F = frame(V(x - n.x * 3, 0, zc + (i ? 2.4 : -2.4)), n, g, colLobby); F.bx(1.1, 0.05, 0.6, 0, 0.03, 0.36, mDark); for (const s of [-1, 1]) { F.bx(1.1, 0.5, 0.04, 0, 0.28, 0.36 + s * 0.28, mWood); F.bx(0.04, 0.5, 0.6, s * 0.53, 0.28, 0.36, mWood); F.bx(0.06, 0.53, 0.62, s * 0.3, 0.275, 0.36, mBody); } F.bx(0.98, 0.02, 0.5, 0, 0.2, 0.36, mBlack); F.hit(1.1, 0.3, 0.6, 0, 0.15, 0.36);
        const c = { c: F.P(0, 0.5, 0.36), F }; c.bag = makeItemMesh('bag'); c.bag.name = 'bag'; c.bag.position.copy(F.P(0, 0.6, 0.36)); c.bag.visible = false; g.add(c.bag); c.led = F.add(new THREE.SphereGeometry(0.06, 14, 10), new THREE.MeshBasicMaterial({ color: 0x7a1a1a }), 0, 2.32, 0.04); c.led.name = 'led';
        c.p = panel(g, 700, 440, 1.3, 0.817, F.P(0, 1.72, 0.03), n, p => drawChestP(R, i, p), (px, py) => clickChestP(R, i, px, py), { near: 2.6 }); R.ch.push(c);
        const z = zc + (i ? 4.6 : -4.6), mine = f => () => { if (TR.my && TR.my.r === r) f(); };
        makeButton(V(x + n.x * 2.99, 1.25, zc + (i ? 1.5 : -1.5)), n.clone().negate(), 'KÉSZ, NYÍLJON', mine(() => { if (!R.s.p[1 - TR.my.i]) no('NINCS ITT A MÁSIK EMBER'); else trSend({ a: 'rdy' }); }), 0x2fbf4a); makeButton(V(x + n.x * 2.99, 1.25, z), n.clone().negate(), 'VISSZA A LOBBYBA', mine(leaveTrade), 0xd42020);
      }
      const ex = new Set(); mergeChildren(g, ex); TR.rooms.push(R);
    }
  }
  function drawChestP(R, i, p) {
    const g = p.g, s = R.s, a = unwire(s.b[i]), my = TR.my && TR.my.r === R.i, own = my && TR.my.i === i; g.fillStyle = '#101512'; g.fillRect(0, 0, 700, 440); g.strokeStyle = own ? '#3dff7a' : '#46a8ff'; g.lineWidth = 6; g.strokeRect(4, 4, 692, 432);
    scrText(g, (own ? 'A TE LÁDÁD' : 'A MÁSIK LÁDÁJA') + '   ' + count(a) + ' TÁRGY', 350, 36, 32, own ? '#3dff7a' : '#8fc8ff', 'center', 660); if (!a.length) scrText(g, s.k[i] ? 'KIVÉVE' : own && !s.o ? 'TEGYÉL BELE TÁRGYAKAT' : 'ÜRES', 350, 200, 40, '#66766c', 'center', 640);
    a.slice(0, 18).forEach((r, q) => { const x = 22 + (q % 6) * 110, y = 64 + ((q / 6) | 0) * 98; g.fillStyle = '#1c2722'; g.fillRect(x, y, 104, 92); g.drawImage(icon(r.k, r.at), x + 10, y + 2, 84, 84); scrText(g, '' + r.n, x + 98, y + 76, 24, '#fff', 'right'); }); if (a.length > 18) scrText(g, '+' + (a.length - 18), 660, 344, 26, '#fff');
    const can = my && a.length && (own ? !s.o : s.o); btnBox(g, 180, 366, 340, 60, own ? 'VISSZAVESZEM' : 'ELVISZEM A ZSÁKOT', own ? '#6a2a1c' : '#1f7a3c', !!can, 30);
  }
  function clickChestP(R, i, x, y) { if (!inB(x, y, [180, 366, 340, 60]) || !TR.my || TR.my.r !== R.i) return; if (!R.s.b[i].length) return; if (TR.my.i === i) { if (!R.s.o) trSend({ a: 'take' }); } else if (!R.s.o) no('ELŐBB MINDKETTEN NYOMJÁTOK MEG A GOMBOT'); else if (!TR.my.over) no('MENJ ÁT A MÁSIK OLDALRA'); else trSend({ a: 'bag' }); }
  function updateTrade(dt) {
    for (const R of TR.rooms) {
      const on = Math.abs(hv.x - R.x) < 4.5 && hv.z > RZ[0] - 2 && hv.z < RZ[1] + 2; R.g.visible = on; const go = R.s.o ? 1 : 0; if (R.t !== go) { R.t += Math.sign(go - R.t) * Math.min(Math.abs(go - R.t), dt * 0.8); R.door.position.y = R.t * 2.4; }
      const mine = TR.my && TR.my.r === R.i; if (mine && R.s.o && !TR.my.over && (TR.my.i ? hv.z < R.zc - 0.75 : hv.z > R.zc + 0.75)) { TR.my.over = true; beep(220, 0.2, 0.06, 'sawtooth'); say('A MÁSIK OLDALON VAGY'); }
      const pass = mine && R.s.o && R.t > 0.8 && !TR.my.over, i = lobbyColliders.indexOf(R.box); if (pass && i >= 0) lobbyColliders.splice(i, 1); else if (!pass && i < 0) lobbyColliders.push(R.box); if (mine && TR.my.over) R.door.position.y = 0;
      if (isAuth()) for (let q = 0; q < 2; q++) { const id = R.s.p[q]; if (id && id !== myIdOr() && !net.conns.has(id)) trLeave(R.i, q, true); }
    }
    if (TR.my) { const R = TR.rooms[TR.my.r]; if (R.s.p[TR.my.i] !== myIdOr() || (Math.abs(hv.x - R.x) > 5 && (TR.my.awT = (TR.my.awT || 0) + dt) > 2)) { if (R.s.p[TR.my.i] === myIdOr()) trSend({ a: 'out' }); else { for (const x of TR.mirror || []) keep(x); R.s = newS(); drawTrade(); if (Math.abs(hv.x - R.x) < 5) tp8(ANN_SP, Math.PI / 2); say('MEGSZAKADT A TRADE, A TÁRGYAID A TÁBLÁN VANNAK'); } TR.my = null; TR.mirror = null; touch(); } }
    else if (hv.x < -32 && hv.x > -70 && hv.z < -14 && hv.z > -34) tp8(ANN_SP, Math.PI / 2);
  }

  // ============================================================
  //  TEREM A LOBBY MELLETT (tábla, gépek, trade gombok) + SAFE ZONE
  // ============================================================
  const gAnn = new THREE.Group(), gSafe = new THREE.Group(); scene.add(gAnn, gSafe);
  function buildAnnex() {
    const A = ANN, w = A.x1 - A.x0, xc = (A.x0 + A.x1) / 2, n0 = scene.children.length, wallM = new THREE.MeshLambertMaterial({ map: TX.wallTexture(71) }), floorM = new THREE.MeshLambertMaterial({ map: TX.floorTexture(72) }); wallM.map.repeat.set(4, 1.6); floorM.map.repeat.set(4, 4);
    addBox(w, 0.2, 12, xc, -0.1, 0, floorM); addBox(w, 0.2, 12, xc, A.H + 0.1, 0, M.ceil); addBox(0.2, A.H, 12.4, A.x0 - 0.1, A.H / 2, 0, wallM); addBox(w, A.H, 0.2, xc, A.H / 2, A.z0 - 0.1, wallM); addBox(w, A.H, 0.2, xc, A.H / 2, A.z1 + 0.1, wallM);
    for (const z of [A.z0 + 0.02, A.z1 - 0.02]) addBox(w, 0.3, 0.04, xc, 0.15, z, M.dark, false); addBox(0.04, 0.3, 12, A.x0 + 0.02, 0.15, 0, M.dark, false);
    for (const x of [-11.2, -14.3, -17.4]) for (const z of [-3, 3]) { addBox(1.5, 0.06, 0.4, x, A.H - 0.03, z, M.dark, false); addBox(1.4, 0.02, 0.32, x, A.H - 0.07, z, M.lamp, false); }
    for (const x of [-11.5, -17]) { const l = addLight(new THREE.PointLight(0xf2fff4, 6, 13, 1.5)); l.position.set(x, A.H - 0.7, 0); }
    // keret a lobby falában lévő nyíláson
    for (const s of [-1, 1]) addBox(0.3, 2.8, 0.12, -8.1, 1.4, s * 1.16, M.hazard, false); addBox(0.3, 0.12, 2.44, -8.1, 2.86, 0, M.hazard, false);
    addSign('RAKTÁR  ·  TRADE', 'TÁBLA, GÉPEK, CSERE SZOBÁK', 2.3, 0.6, V(-7.98, 3.28, 0), V(1, 0, 0), '#3dff7a'); addSign('LOBBY ->', null, 1.2, 0.36, V(-8.2, 3.2, 0), V(-1, 0, 0), '#c8ffc0');
    addSign('TRADE SZOBÁK', 'MENJETEK KETTEN UGYANABBA A SZOBÁBA', 3.4, 0.72, V(xc, 3.1, A.z1), V(0, 0, -1), '#46c8ff'); addSign('HIÁNYZIK VALAMI?', 'A TITKOS AJTÓ MÖGÖTT SOK TÁRGYAT TALÁLSZ', 3.2, 0.7, V(A.x0, 2.3, 0), V(1, 0, 0), '#ffb43d');
    for (const z of [-4.2, 4.2]) { addBox(1, 1, 1, -19.6, 0.5, z, z < 0 ? M.crateA : M.crateB); addBox(0.7, 0.7, 0.7, -19.55, 1.35, z + 0.05, M.crateC); }
    buildStation(V(-14.3, 0, A.z0), V(0, 0, 1), gAnn, colLobby, 3.1);
    for (let r = 0; r < 3; r++) { const x = xc + 3 - r * 3, R = TR.rooms[r]; addBox(1.5, 2.0, 0.08, x, 1.3, A.z1 - 0.04, M.dark, false); addBox(1.36, 0.06, 0.1, x, 2.34, A.z1 - 0.05, M.hazard, false); R.sign = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 0.42), new THREE.MeshBasicMaterial({ map: signTex('SZOBA ' + (r + 1), '0 / 2 EMBER', '#3dff7a', '#141a16', 3) })); R.sign.position.set(x, 1.95, A.z1 - 0.09); R.sign.rotation.y = Math.PI; R.sign.name = 'sg'; gAnn.add(R.sign);
      makeButton(V(x, 1.2, A.z1 - 0.08), V(0, 0, -1), 'BELÉPEK', () => { if (TR.my) return; if (R.s.p.filter(Boolean).length > 1) { no('EZ A SZOBA TELE VAN'); return; } trSend({ a: 'in', r }); }, 0x2f7fd4); }
    fixSurfaces(scene.children.slice(n0)); batchStatic(scene.children.slice(n0), () => 'ann', new Set(signs)); mergeChildren(gAnn);
  }
  const SAFE_SP = V(-4, 0.3, 36);
  const shopS = [], mShow = lam(0x56635c);
  function buildSafe() {
    const x1 = 7.9, zr = 22.12;                                     // a ZSILIP terem: x -20..7.9, z 22..34, előtte a folyosó z 34..38
    for (const [x, z, i] of [[-13, 27, 13], [-1, 27, 13], [2, 35.6, 9], [-12, 35.6, 9]]) { const l = addLight(new THREE.PointLight(0xfff4e0, i, 15, 1.4)); l.position.set(x, 3.1, z); }
    // BOLT a hátsó falnál
    E8.SHOP.forEach((k, i) => {
      const F = frame(V(-16.9 + i * 1.75, 0, zr), V(0, 0, 1), gSafe, colDL), pr = IT[k].buy; F.bx(1.5, 0.92, 0.62, 0, 0.46, 0.33, mBody, true); F.bx(1.56, 0.05, 0.68, 0, 0.94, 0.33, mSteel); F.bx(1.56, 0.06, 0.02, 0, 0.87, 0.675, M.hazard); F.bx(1.5, 1.25, 0.05, 0, 1.62, 0.03, mShow);
      const m = makeItemMesh(k), L = isLongK(k) || k === 'sword'; m.name = 'show'; const b = new THREE.Box3().setFromObject(m), c = b.getCenter(V(0, 0, 0)), z = b.getSize(V(0, 0, 0)), sc = Math.min(2.7, L ? 1.28 / Math.max(z.z, 0.01) : 0.5 / Math.max(z.x, z.y, z.z)), q = new THREE.Quaternion().copy(F.q).multiply(new THREE.Quaternion().setFromEuler(isPack(k) ? new THREE.Euler(0, Math.PI, 0) : new THREE.Euler(0, Math.PI / 2, 0))); m.scale.setScalar(sc); m.quaternion.copy(q); m.position.copy(F.P(0, 1.6, 0.24)).sub(c.multiplyScalar(sc).applyQuaternion(q)); gSafe.add(m);
      label(F, pr ? priceTex(IT[k].n, 1, pr, 3.6) : signTex(IT[k].n, 'INGYEN', '#ffd94a', '#141a16', 3.6), 1.36, 0.378, 0, 2.06, 0.062);
      makeButton(F.P(0.5, 0.5, 0.64), V(0, 0, 1), pr ? 'MEGVESZEM' : 'ELVISZEM', () => buy(k, F), 0x2fbf4a); shopS.push({ k, F });
    });
    buildStation(V(-19.98, 0, 28.2), V(1, 0, 0), gSafe, colDL, 2.95);
    buildBench(V(7.82, 0, 28.4), V(-1, 0, 0), colDL, true);
    const sgn = (t, s, w, h, p, n, c) => { const m = addSign(t, s, w, h, p, n, c); gSafe.attach(m); return m; }; sgn('BOLT', null, 1.8, 0.5, V(-7.3, 2.9, 22.12), V(0, 0, 1), '#ffd94a'); sgn('SAFE ZONE', 'ITT SENKI SEM BÁNTHAT', 2.6, 0.72, V(-2, 2.5, 37.86), V(0, 0, -1), '#3dff7a'); sgn('LABOR ->', 'CSAK FEGYVERREL MENJ KI', 1.9, 0.56, V(-17.6, 2.3, 37.86), V(0, 0, -1), '#ff6a5a'); sgn('<- SAND BOX', null, 1.3, 0.4, V(5.6, 2.3, 37.86), V(0, 0, -1), '#c8ffc0');
    mergeChildren(gSafe); gSafe.visible = false;
  }
  function buy(k, F) { const p = IT[k].buy; if (looseMine() > 25) { no('SZEDD FEL ELŐBB, AMI A FÖLDÖN VAN'); return; } if (S.coins < p) { no('NINCS ELÉG PÉNZÉRMÉD'); return; } S.coins -= p; spawnMine(rec(k), F.P(-0.25, 1.15, 0.8), t2.set(0, 0.6, 0.5)); if (p) showMoney(-p, 0); playSound('coin', null, 0.6); touch(); save(); }
  // ládák és asztalok helye a laborban: a falak mentén; mindenkinél ugyanoda kerülnek
  function wallSpots(n, W, D, hgt, gap, seed, not) {
    const R = (() => { let a = seed; return () => (a = (a * 16807) % 2147483647) / 2147483647; })(), sp = dl.spawns.map(s => [R(), s]).sort((a, b) => a[0] - b[0]).map(e => e[1]), out = [], o = V(0, 0, 0), e = V(0, 0, 0);
    for (const s of sp) { if (out.length >= n) break; if (inSafe8(s, 2)) continue; const C = dlNear(s, 9, []).slice(), D0 = R() * 4 | 0;
      for (let q = 0; q < 4; q++) { const d = [[1, 0], [0, 1], [-1, 0], [0, -1]][(q + D0) % 4], tx = -d[1], tz = d[0]; let l0 = null, ok = true;
        for (const y of [0.3, hgt]) for (const a of [0, -W / 2 - 0.45, W / 2 + 0.45]) { o.set(s.x + tx * a, y, s.z + tz * a); e.set(o.x + d[0] * 7.5, y, o.z + d[1] * 7.5); let t = 2; for (const b of C) { const h = segBox(o, e, b, 0); if (h) { if (h.inside) { t = -1; break; } if (h.t < t) t = h.t; } } const l = t * 7.5; if (t < 0 || t > 1 || l < D + 1.2) { ok = false; break; } if (l0 == null) l0 = l; else if (Math.abs(l - l0) > 0.03) { ok = false; break; } }
        if (!ok) continue; const p = V(s.x + d[0] * l0, 0, s.z + d[1] * l0); if (inSafe8(p, 1) || out.some(x => x.p.distanceTo(p) < gap) || not.some(x => x.p.distanceTo(p) < 4)) continue; out.push({ p, n: V(-d[0], 0, -d[1]) }); break; } }
    return out;
  }
  function buildLabThings() {
    const B = wallSpots(7, 1.8, 0.9, 1.9, 17, 4711, []), C = wallSpots(26, 1.0, 0.6, 0.8, 7.5, 1313, B); for (const b of B) buildBench(b.p, b.n, colDL, false); for (const c of C) buildLoot(c.p, c.n);
  }
  // kijárat a safe zone-ból a laborba (doors[3])
  function buildExit() {
    const X = -20.1, Z = 36, g = new THREE.Group(); scene.add(g); for (const p of [addBox(0.1, 2.6, 1.5, X, 1.3, Z, M.metal, false), addBox(0.12, 0.2, 1.5, X, 0.1, Z, M.hazard, false), addBox(0.12, 0.4, 0.6, X, 1.8, Z, M.glass, false)]) g.attach(p); const d = makeDoor(g, box3(X - 0.1, 0, Z - 0.75, X + 0.1, 2.6, Z + 0.75), 2.6); d.secret = true; removeCollider(d.box); dl.colliders.push(d.box); doorG = g;
    const f = () => emit({ e: 'door', i: 3, o: doors[3].open ? 0 : 1 }); makeButton(V(X + 0.11, 1.25, 37.25), V(1, 0, 0), 'AJTÓ', f); makeButton(V(X - 0.11, 1.25, 34.75), V(-1, 0, 0), 'AJTÓ', f); const s = addSign('SAFE ZONE', 'IDE NEM JÖNNEK BE', 1.4, 0.4, V(X - 0.11, 2.95, Z), V(-1, 0, 0), '#3dff7a'); exitS = s;
  }
  let doorG = null, exitS = null;

  // ============================================================
  //  KÉZBEN LÉVŐ IGAZI TÁRGYAK, FELVÉTEL, PC GOMB
  // ============================================================
  const noFire = p => !game.mine && !(inSandArea(p) && !inSafe8(p));
  function heldUpdate(h, it, dt) {
    if (!it.real) return false; h.tr8 = h.trigDown; getHead(hv);
    if (it.link) { if (!alive(it.link)) { loseHand(h); return true; } it.link.ammo = it.ammo; it.link.ch = it.ch; }
    if (!desk.on) { if (h.gripBtn) it.grace = 0; else if (!(it.grace > gameT)) { if (letGo(h, it)) return true; if (h.item !== it) return true; if (it.k === 'headlamp' && !me.lamp && lampNearHead(h)) return false; dropItem(h, true); return true; } }
    if (h.trigDown && (isGunK(it.k) || it.k === 'dynamite' || it.k === 'firework') && noFire(hv) && it.fuse == null) { h.trigDown = false; beep(1400, 0.025, 0.04, 'square'); haptic(h, 0.2, 20); if (!(me.nfT > gameT) && !(desk.on && aimNow())) { me.nfT = gameT + 4; say('ITT NEM LEHET HARCOLNI'); } }
    if (me.pack && !desk.on && !it.link && it.fuse == null && IT[it.k].sl < 99) { if (touchPack(h, it)) { if (!(gameT - it.pkT < 0.3)) haptic(h, 0.45, 35); it.pkT = gameT; } }      // (v70) rezgés: a táskánál van a kezed, itt elengedheted
    if (it.k === 'glow') { if (h.trigDown) glowColor(h, it); return true; }
    const o = hands.find(x => x !== h), oi = o && o.item;
    if (it.k === 'laser') { if (!lzPads().some(s => s.laser.distanceTo(hv) < 18)) loseHand(h); return true; }
    if (it.k === 'patch') { if (h.trigDown) wearPatch(h); return true; }
    if (IT[it.k].gun) { let go = h.trigDown; if (!desk.on && oi && oi.real && IT[it.k].gun.includes(oi.k) && it.cool <= 0) { t1.set(0, 0, -0.1).applyMatrix4(oi.m.matrixWorld); if (t1.distanceTo(h.vis) < 0.17) go = true; } it.cool -= dt; if (go) { it.cool = 1.2; if (refill(it.k)) { loseHand(h); save(); } } return true; }
    if (isPack(it.k) || it.k === 'bag') {
      if (desk.on && newK() && isPack(it.k) && h.trigDown) { wearPack(h); return true; }
      if (desk.on) { const bagK = it.k === 'bag'; camera.getWorldQuaternion(cq); it.m.quaternion.setFromAxisAngle(t1.set(0, 1, 0), desk.yaw + rig.rotation.y + Math.PI); it.m.position.y += 0.06; if (newK() && !bagK) { /* PC KEY BOARD: bal klikk = a hátadra */ } else if (!h.trig) it.arm8 = true; else if (it.arm8) pour(h, it); } else { if (t1.set(0, 1, 0).applyQuaternion(it.m.quaternion).y < -0.45) pour(h, it); else if (isPack(it.k) && oi && oi.real && !oi.link && IT[oi.k].sl < 99 && !(it.putT > gameT)) { t1.copy(E8.PACK_MOUTH).applyMatrix4(it.m.matrixWorld); if (t1.distanceTo(o.vis) < 0.15) { it.putT = gameT + 0.8; handToPack(o, it.ct || (it.ct = [])); } } } return true;
    }
    if (it.k === 'firework') {
      if (desk.on) { camera.getWorldQuaternion(it.m.quaternion); it.m.updateMatrixWorld(true); }
      if (h.trigDown && it.fuse == null) { it.fuse = 4; it.snd = playSoundSeg('fwGo', it.m.position, 1.4, 0, 4); for (const x of hands) x.touching = false; }
      if (it.fuse != null) { it.fuse -= dt; t1.set(0, 0, -1).applyQuaternion(it.m.quaternion); if (!(me.fwT > gameT)) me.fwSt = -99; me.fwT = gameT + 1; if (me.fwNt > gameT) { const q = t1.dot(me.fwN); if (q < 0) t1.addScaledVector(me.fwN, -q); } vel.addScaledVector(t1, 27 * dt); const l = vel.length(); if (l > 8.5) vel.multiplyScalar(8.5 / l); me.thrownT = Math.max(me.thrownT, 0.15); fwFx(it.m); fwFx(it.m); if (it.snd) it.snd.move(it.m.position); haptic(h, 0.5, 30); if (it.fuse <= 0) { t3.copy(it.m.position); loseHand(h); fwEnd(t3); save(); for (const x of hands) { x.touching = false; x.justStarted = true; } } } return true;
    }
    return false;
  }
  function letGo(h, it) {         // VR: elengeded a markolatot
    if (me.pack && !it.link && it.fuse == null && IT[it.k].sl < 99 && (gameT - it.pkT < 0.35 || (it.k !== 'headlamp' && nearBack(h)))) { if (handToPack(h, me.pack.ct)) return true; }      // (v70) a hátadon lévő táskába, levenni sem kell
    if (isPack(it.k)) { t1.copy(hv); t1.y -= 0.38; if ((t1.distanceTo(h.vis) < 0.34 || nearBack(h)) && wearPack(h)) return true; return false; }
    if (it.k === 'patch') { const L = handBySide('left'); if (h !== L && L.vis.distanceTo(h.vis) < 0.26) { wearPatch(h); return true; } return false; }
    if (it.k === 'laser') { loseHand(h); return true; } if (it.k === 'bag') return false;

    if (isLongK(it.k) && me.patch && !me.pack && nearBack(h)) { if (it.link) loseHand(h); else storeBack(h); return true; } return false;
  }
  function takeLaser(h) { if (!h || !itemFree(h)) return false; giveItem(h, 'laser', { real: true }); return true; }
  const lzPads = () => [...stations, ...benches];      // (v77) a raktár és a barkácsasztal párnái
  function vrPick(h) { for (const s of lzPads()) if (s.laser && s.laser.distanceTo(h.vis) < 0.2) return takeLaser(h); if (me.pack && nearBack(h)) return takePack(h); return false; }
  function aimNow() { getHead(a0); camera.getWorldDirection(d0); const L = hands.some(x => x.item && x.item.k === 'laser'); return aimPanel(a0, d0, L); }
  const a0 = V(0, 0, 0), d0 = V(0, 0, 0);
  function aimAt(p, r, mx) { t1.subVectors(p, a0); const l = t1.dot(d0); return l > 0 && l < mx && t1.addScaledVector(d0, -l).length() < r; }
  function deskX() {
    if (me.dead || game.mine) return false; getHead(a0); camera.getWorldDirection(d0);
    if (inEco(a0)) for (const b of buttons) if (b.g.visible && aimAt(b.center, 0.13, 2.1)) { if (b.cool <= 0) { b.cool = 0.7; b.pressT = 0.2; beep(520, 0.08); b.onPress(); } return true; }
    const h = hands.find(x => x.item && x.item.real && !x.item.link && x.item.k !== 'laser' && x.item.fuse == null);
    if (h) {
      const it = h.item, put = f => { const r = itRec(it), ct = it.ct; loseHand(h); f(r, ct); return true; };
      for (const s of stations) { if (s.hop.distanceTo(a0) < 3 && aimAt(s.hop, 0.6, 2.6)) return put((r, c) => importR(s, r, c)); if (s.press.distanceTo(a0) < 3 && aimAt(s.press, 0.6, 2.6)) return put((r, c) => sell(s, r, c)); }
      for (const b of benches) if (b.p.distanceTo(a0) < 2.6 && aimAt(b.p, 0.62, 2.4)) return put((r, c) => benchAdd(b, r, c));
      if (IT[it.k].sl < 99) for (const P of looseItems) if (isPack(P.k) && P.real && !P.ln && P.m.position.distanceTo(a0) < 2.6 && aimAt(t2.copy(P.m.position).setY(P.m.position.y - 0.15), 0.3, 2.6)) { if (!fits(P.ct, itRec(it), P.k)) { no('NEM FÉR BE A TÁSKÁBA'); return true; } return put(r => packInto(P, r)); }
      if (TR.my) { const c = TR.rooms[TR.my.r].ch[TR.my.i]; if (c.c.distanceTo(a0) < 2.8 && aimAt(c.c, 0.6, 2.6)) { trPut(h); return true; } }
      const pk = hands.find(x => x !== h && x.item && isPack(x.item.k)), ph = isPack(it.k) ? hands.find(x => x !== h && x.item && x.item.real && !x.item.link && IT[x.item.k].sl < 99) : null; if (pk && pk.item.real) { handToPack(h, pk.item.ct || (pk.item.ct = [])); return true; } if (ph) { handToPack(ph, it.ct || (it.ct = [])); return true; }
    }
    if (!hands.some(x => x.item && x.item.k === 'laser')) for (const s of lzPads()) if (s.laser && s.laser.distanceTo(a0) < 2.2 && aimAt(s.laser, 0.13, 2.1)) return takeLaser(freeH());      // (v73) a párna a tábla előtt van: előbb a pointer, aztán a tábla
    const a = aimNow(); if (a) { clickPanel(a); return true; }
    for (let i = 0; i < chests8.length; i++) { const c = chests8[i]; if (!c.open && c.p.distanceTo(a0) < 2.4 && (aimAt(c.p, 0.6, 2.4) || c.p.distanceTo(a0) < 1.2)) return openChest(i); }
    return false;
  }
  // (v74) PC: képernyőbe lépés (ALT), kurzoros kattintás, barkácsasztal megnyitása, láda (Q)
  const fcN = V(0, 0, 0), panC = p => p.m.getWorldPosition(V(0, 0, 0));
  function focusPanel() { if (me.dead || game.mine || dom) return null; getHead(a0); camera.getWorldDirection(d0); let best = null, bs = 1e9; for (const p of panels) { if (p === vrPanel || !p.on()) continue; const c = panC(p), d = c.distanceTo(a0); if (d > 3.2) continue; const s = d - t1.subVectors(c, a0).normalize().dot(d0) * 2; if (s < bs) { bs = s; best = { p, c }; } } return best && bs < 2 ? best : null; }
  function focusEye(p, out) { const v = Math.tan(camera.fov * Math.PI / 360), l = Math.max(p.ph / 2 / v, p.pw / 2 / (v * camera.aspect)) * 1.12; fcN.set(0, 0, 1).applyQuaternion(p.m.getWorldQuaternion(tq)); p.m.getWorldPosition(out).addScaledVector(fcN, l); }
  function cursorClick(p, o, d) { const h = rayPanel(p, o, d, 9); if (h) clickPanel({ ...h, p }); }
  function cursorHover() { if (!desk.foc || !desk.foc.brd) return; deskCursor(); const h = rayPanel(desk.foc, _cuO, _cuD, 9); if (h) desk.foc.hv = [h.x, h.y]; }
  function benchOpen() {        // a barkácsasztalra nézel: üres kézzel (vagy a képernyőre nézve) megnyílik
    if (me.dead || game.mine) return false; getHead(a0); camera.getWorldDirection(d0); const a = aimNow(); let b = a && benches.find(x => x.panel === a.p);
    if (!b && !a && !hands.some(x => x.item && x.item.real && x.item.k !== 'laser')) b = benches.find(x => x.p.distanceTo(a0) < 2.6 && aimAt(x.p, 0.62, 2.4)); if (!b) return false; deskFocus(panC(b.panel), b.panel); return true;
  }
  function chestNear() { if (game.mine) return false; getHead(a0); let k = -1, bd = 2.5; chests8.forEach((c, i) => { const d = c.p.distanceTo(a0); if (d < bd) { bd = d; k = i; } }); if (k < 0) return false; if (!chests8[k].open) openChest(k); return true; }
  const inEco = p => inRect(p, ANN, 0.5) || inSafe8(p, 1) || !!TR.my;

  // ---- minden képkocka ----
  let wasDL = false, ovT = 0, wasMine = false; const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })), dot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff4040, fog: false })); beam.visible = dot.visible = false; beam.frustumCulled = false; beam.userData.noCull = dot.userData.noCull = true; scene.add(beam, dot);
  function strip() {              // a titkos ajtón semmi SAND BOX-os nem mehet át (egyik irányba sem)
    let n = 0; for (const h of hands) if (h.item && !h.item.real) { loseHand(h); n++; } if (me.holster && !me.holster.real) { scene.remove(me.holster.m); me.holster = null; n++; } for (const k in me.back) if (!me.back[k].real) { scene.remove(me.back[k].m); delete me.back[k]; n++; } if (me.lamp && !me.lampReal) { me.lamp = false; n++; }
    if (me.pillHand && me.pillFrom === 0) { me.pillHand = null; heldPill.visible = false; emit({ e: 'pillBack', ci: 0 }); n++; } if (me.form !== 0 && !me.dead) { for (const h of hands) { if (h.grab) releaseGrab(h, false); if (h.piece) releasePiece(h); } setForm(0); n++; } if (n) say('A SAND BOX DOLGAI NEM JÖHETNEK ÁT');
  }
  function stash(msg) {           // minden igazi tárgyam a táblára (játék váróba menet)
    const L = carriedOnly(); for (const h of hands) if (h.item && h.item.real) loseHand(h); for (const s of [me.holster, ...Object.values(me.back)]) if (s && s.real) clearSrc(s); if (me.pack) { scene.remove(me.pack.m); me.pack = null; } if (me.lamp && me.lampReal) me.lamp = false; closeUI(); for (const r of L) keep(r); if (L.length) { save(); if (msg) say('A TÁRGYAID A TÁBLÁRA KERÜLTEK'); } }
  function carriedOnly() { const o = []; for (const h of hands) { const it = h.item; if (!it || !it.real || it.link || it.k === 'laser') continue; pushR(o, itRec(it), it.ct); } if (me.holster && me.holster.real) o.push(itRec(me.holster)); for (const k in me.back) if (me.back[k].real) o.push(itRec(me.back[k])); if (me.pack) pushR(o, rec(me.pack.k), me.pack.ct); if (me.lamp && me.lampReal) o.push(rec('headlamp')); return o; }
  function onDeath() {            // a nálad lévő tárgyak ott maradnak, ahol meghaltál (a tapasz rajtad marad)
    closeUI(); if (game.mine) return; getHead(t3); let i = 0; const put = (r, ct) => { const a = i++ * 1.1; spawnMine(r, V(t3.x + Math.cos(a) * 0.12, Math.max(0.3, t3.y - 0.3), t3.z + Math.sin(a) * 0.12), V(Math.cos(a) * 1.2, 1.4, Math.sin(a) * 1.2), ct); };
    const src = [me.holster, ...Object.values(me.back)].filter(s => s && s.real); for (const s of src) { const r = itRec(s); killCopies(s); clearSrc(s); put(r); }
    for (const h of hands) { const it = h.item; if (!it || !it.real) continue; const r = itRec(it), ct = it.ct, lit = it.fuse != null; if (lit && it.k === 'dynamite') continue; loseHand(h); if (it.k !== 'laser' && !lit) put(r, ct); }
    if (me.pack) { const p = me.pack; scene.remove(p.m); me.pack = null; put(rec(p.k), p.ct); } if (me.lamp && me.lampReal) { me.lamp = false; put(rec('headlamp')); } touch(); save();
  }
  // (v70) TÁSKA = mint az import gép: ami a tetejébe esik, az belekerül (a kezedben tartott és a földön álló táskába is)
  const fits = (ct, r, k) => IT[r.k].sl < 99 && used([...(ct || []), r]) <= IT[k].cap;
  function packInto(P, r) {       // földön lévő táska: a tartalma változott -> mindenkinél kicseréljük ugyanott
    const ct = (P.ct || []).map(x => ({ ...x })); addCt(ct, r); const p = P.m.position.clone(), q = P.m.quaternion, off = P.off, id = P.id; const qa = [r3(q.x), r3(q.y), r3(q.z), r3(q.w)]; emit({ e: 'itPick', id });
    const N = spawnMine(rec(P.k), p, null, ct, { q: qa }); if (N) { N.off = off; N.av.set(0, 0, 0); } playSound('pack', p, 0.9); touch(); save();
  }
  function packCatch(L) {
    if (L.gl || L.np > gameT || IT[L.k].sl >= 99 || !L.m.visible && L.k !== 'glow') return false; const p = L.m.position, r = rec(L.k, L.at, L.ammo), full = () => { if (!(L.flT > gameT)) { L.flT = gameT + 3; no('NEM FÉR BE A TÁSKÁBA'); } return false; };
    for (const h of hands) { const it = h.item; if (!it || !isPack(it.k) || !it.real || it.m.position.distanceTo(p) > 0.6) continue; it.m.updateMatrixWorld(true); if (t1.set(0, 1, 0).applyQuaternion(it.m.quaternion).y < 0.4 || !inPack(it.m, p, 0.19, 0.17, -0.32, 0.1)) continue; if (!fits(it.ct, r, it.k)) return full(); emit({ e: 'itPick', id: L.id }); putPack(it.ct || (it.ct = []), r); playSound('pack', it.m.position, 0.9); haptic(h, 0.6, 50); ui8(); save(); return true; }
    if (!L.mine) return false;
    for (const P of looseItems) { if (!isPack(P.k) || !P.real || P.ln || gameT - P.t0 < 0.3 || P.m.position.distanceTo(p) > 0.6 || P.v.lengthSq() > 1) continue; P.m.updateMatrixWorld(true); if (t1.set(0, 1, 0).applyQuaternion(P.m.quaternion).y < 0.4 || !inPack(P.m, p, 0.19, 0.17, -0.34, 0.1)) continue; if (!fits(P.ct, r, P.k)) return full(); emit({ e: 'itPick', id: L.id }); packInto(P, r); return true; }
    return false;
  }
  function scan() {               // a gépbe / asztalra / ládába ejtett saját tárgyak
    for (const L of looseItems.slice()) {
      if (L.real && !L.ln && !L.lit && gameT - L.t0 > 0.12 && packCatch(L)) continue;
      if (!L.mine || !L.real || L.ln || L.lit || gameT - L.t0 < 0.12) continue; const p = L.m.position; let f = null;
      for (const s of stations) { if (near(p, s.hop, 0.4, 0.34)) f = (r, c) => importR(s, r, c); else if (near(p, s.press, 0.42, 0.3)) f = (r, c) => sell(s, r, c); }
      if (!f) for (const b of benches) { if (Math.abs(p.x - b.p.x) > 1.2 || Math.abs(p.z - b.p.z) > 1.2) continue; t1.copy(p).sub(b.p); const a = t1.dot(b.F.t), d = t1.dot(b.F.n); if (Math.abs(a) < 0.84 && Math.abs(d) < 0.4 && t1.y > -0.05 && t1.y < 0.35) { f = (r, c) => benchAdd(b, r, c); break; } }
      if (!f && TR.my) { const c = TR.rooms[TR.my.r].ch[TR.my.i]; if (near(p, c.c, 0.5, 0.4)) f = trPutR; }
      if (f) { const r = rec(L.k, L.at, L.ammo), ct = L.ct; emit({ e: 'itPick', id: L.id }); f(r, ct); }
    }
  }
  function update(dt) {
    getHead(hv); if (pop.T > 0 && (pop.T -= dt) <= 0) pop.s.visible = false;
    const d = inDL(hv); if (d !== wasDL || (d && (hands.some(h => h.item && !h.item.real) || (me.holster && !me.holster.real) || (me.lamp && !me.lampReal)))) { wasDL = d; strip(); }      // (az ajtón benyúlva sem lehet áthozni)
    const mine = game.mine || inGLArea(hv) || !!mapAt(hv) || inRRArea(hv); if (mine && !wasMine) stash(true); wasMine = mine;
    gAnn.visible = hv.x < 2 && hv.z < 10 && hv.x > -30 && hv.z > -12; if (annZ) annZ.visible = gAnn.visible; gSafe.visible = dl.group.visible && hv.x > -44; doorG.visible = exitS.visible = dl.group.visible && Math.hypot(hv.x + 20, hv.z - 36) < 26; for (const b of benches) b.g.visible = dl.group.visible && Math.abs(b.p.x - hv.x) < 23 && Math.abs(b.p.z - hv.z) < 23;
    updateTrade(dt); updateLoot(dt); updateCrafts(dt); updateWear(); scan(); updateGlow();
    for (const s of stations) { if (s.prA > 0) { s.prA = Math.max(0, s.prA - dt * 1.1); const k = 1 - s.prA; s.pis.position.y = s.pisY - 0.86 * (k < 0.25 ? k / 0.25 : k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5); } if (s.imA > 0 || s.ejA > 0) { s.imA -= dt; s.ejA -= dt; s.li.material.color.setHex(s.imA > 0 || s.ejA > 0 ? 0x7dff9a : 0x1c6a34); } s.lm.visible = !hands.some(h => h.item && h.item.k === 'laser'); }
    { const v = !hands.some(h => h.item && h.item.k === 'laser'); for (const b of benches) if (b.lm) b.lm.visible = v; }
    for (const b of benches) if (b.autoT && gameT > b.autoT) { b.autoT = 0; meld(b, false); }
    if ((ovT -= dt) <= 0) { ovT = 1; while (S.over.length && store8(S.over[0])) S.over.shift(); }
    // kattintás a képernyőkre
    beam.visible = dot.visible = false;
    if (!me.dead) for (const h of hands) {
      const lz = h.item && h.item.k === 'laser', tr = h.trigDown || h.tr8; h.tr8 = false;
      if (lz) { h.item.m.updateMatrixWorld(true); a0.set(0, 0, -0.106).applyMatrix4(h.item.m.matrixWorld); d0.set(0, 0, -1).applyQuaternion(h.item.m.quaternion); const pa = desk.on ? aimNow() : aimPanel(a0, d0, true); if (pa && pa.p.brd) pa.p.hv = [pa.x, pa.y]; if (desk.on) { a0.set(0, 0, -0.106).applyMatrix4(h.item.m.matrixWorld); if (pa) { camera.getWorldDirection(t1); getHead(t2).addScaledVector(t1, pa.l); d0.subVectors(t2, a0).normalize(); pa.l2 = t2.distanceTo(a0); } } let l = pa ? pa.l2 || pa.l : 16; if (!pa) { t2.copy(a0).addScaledVector(d0, 16); for (const b of colliders) { const q = segBox(a0, t2, b, 0); if (q && !q.inside && q.t * 16 < l) l = q.t * 16; } } beam.visible = dot.visible = true; beam.position.copy(a0); beam.quaternion.setFromUnitVectors(t1.set(0, 0, -1), d0); beam.scale.z = l; dot.position.copy(a0).addScaledVector(d0, l - 0.01); if (pa && tr) clickPanel(pa); continue; }
      if (desk.on) { if (tr) { const pa = aimNow(); if (pa) clickPanel(pa); } continue; }

      if (h.active) for (const p of panels) { if (!p.on() || p.m.getWorldPosition(t1).distanceTo(h.vis) > 2.6) { p.ins.delete(h); continue; } let hit = null; inv4.copy(p.m.matrixWorld).invert(); for (const q of h.probes) { a3.copy(q.last).applyMatrix4(inv4); if (a3.z < 0.02 + q.r && a3.z > -0.12 && Math.abs(a3.x) < p.pw / 2 && Math.abs(a3.y) < p.ph / 2) { hit = { p, x: (a3.x / p.pw + 0.5) * p.W, y: (0.5 - a3.y / p.ph) * p.H }; break; } } if (hit && !p.ins.has(h)) { p.ins.add(h); haptic(h, 0.5, 30); clickPanel(hit); } else if (!hit) p.ins.delete(h); }
    }
    if (desk.on && desk.foc) cursorHover(); else if (desk.on && !dom && !me.dead && !hands.some(h => h.item && h.item.k === 'laser') && stations.some(s => s.panel.m.getWorldPosition(t1).distanceTo(hv) < 5)) { const pa = aimNow(); if (pa && pa.p.brd) pa.p.hv = [pa.x, pa.y]; }
    for (const s of stations) if (s.panel.hv || s.panel.pop) hoverBoard(s.panel, dt);
    packLaser();
    if (!desk.on) { const R = handBySide('right'); if (R.bDown && !(R.item && R.item.k === 'greenpill') && !me.pillHand && (openPack() || vrP.visible)) packButton(); if (vrP.visible && (vrP.position.distanceTo(hv) > 1.3 || !openPack())) vrP.visible = false;
      for (let i = 0; i < chests8.length; i++) { const c = chests8[i]; if (!c.open && c.p.distanceTo(hv) < 2 && hands.some(h => h.active && Math.hypot(h.vis.x - c.p.x, h.vis.z - c.p.z) < 0.5 && h.vis.y < 0.75)) openChest(i); } }
    for (const p of panels) if (p.dirty && p.on() && p.m.getWorldPosition(t1).distanceTo(hv) < 20) { p.dirty = false; p.draw(p); p.t.needsUpdate = true; }
    // távcső (PC: jobb klikk)
    { const g = desk.on && desk.rmb && !desk.mon && !me.dead ? hands.find(h => h.item && isLongK(h.item.k) && AT.scope(h.item.at | 0)) : null; api.zoom = !!g; const f = g ? 17 : 75; if (Math.abs(camera.fov - f) > 0.05 && !renderer.xr.isPresenting) { camera.fov += (f - camera.fov) * Math.min(1, dt * 16); if (Math.abs(camera.fov - f) < 0.3) camera.fov = f; camera.updateProjectionMatrix(); } if (g) g.item.m.visible = false; else for (const h of hands) if (h.item && !h.item.m.visible) h.item.m.visible = true; scopeUI(!!g); }
    if (dirty && (saveT -= dt) <= 0) save();
  }
  let scD = null; function scopeUI(on) { if (on && !scD) { scD = document.createElement('div'); scD.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:6;background:radial-gradient(circle at center,transparent 0 38vh,#000 38.5vh),linear-gradient(#000,#000) center/1px 76vh no-repeat,linear-gradient(#000,#000) center/76vh 1px no-repeat'; document.body.append(scD); } if (scD) scD.style.display = on ? 'block' : 'none'; }
  // távcső lencse VR-ban: ha a szemedhez emeled, a kinagyított képet mutatja
  let sRT = null, sCam = null, sLens = null, sF = 0;
  function renderScope() {
    if (!renderer.xr.isPresenting && !api.testScope) return; const h = hands.find(x => x.item && isLongK(x.item.k) && AT.scope(x.item.at | 0)); if (!h) { if (sLens) sLens.visible = false; return; } const p = E8.SCOPE_AT[h.item.k], m = h.item.m; if (!sRT) { sRT = new THREE.WebGLRenderTarget(320, 320); sCam = new THREE.PerspectiveCamera(13, 1, 0.1, 40); sLens = new THREE.Mesh(new THREE.CircleGeometry(0.0152, 28), new THREE.MeshBasicMaterial({ map: sRT.texture, fog: false })); scene.add(sLens); }
    t1.set(p[0], p[1], p[2] + 0.1505).applyMatrix4(m.matrixWorld); const on = t1.distanceTo(getHead(t2)) < 0.42; sLens.visible = on; if (!on) return; sLens.position.copy(t1); sLens.quaternion.copy(m.quaternion); if (++sF % 2) return;
    sCam.position.set(p[0], p[1], p[2] - 0.2).applyMatrix4(m.matrixWorld); sCam.quaternion.copy(m.quaternion); sCam.updateMatrixWorld(true); m.visible = false; sLens.visible = false; const xr = renderer.xr.enabled, pt = renderer.getRenderTarget(); renderer.xr.enabled = false; renderer.setRenderTarget(sRT); renderer.clear(); renderer.render(scene, sCam); renderer.setRenderTarget(pt); renderer.xr.enabled = xr; m.visible = true; sLens.visible = true;
  }
  function onEv(ev) {
    if (ev.e === 'lch') onChest(ev.i | 0); else if (ev.e === 'lcs') { const o = new Set(Array.isArray(ev.o) ? ev.o : []); chests8.forEach((c, i) => { c.open = o.has(i); if (c.open && !c.re) c.re = gameT + REFILL; }); }
    else if (ev.e === 'craft') startCraft(ev); else if (ev.e === 'tr') { if (isAuth()) trHost(ev.from, ev); } else if (ev.e === 'trs') onTrs(ev);
  }
  // (v69) safe zone: csak aki a laborban tényleg meghalt; trade szoba: csak akit a host beengedett; vissza a raktárba: csak a trade szobából
  function teleOK(p, id, s) {
    const q = s.pos; if (!q) return true;
    if (acNearP(p, SAFE_SP, 3)) return inDL(q) && ((s.fd || 0) > 1.5 || s.deadTil > acNow() - 3);
    if (acNearP(p, ANN_SP, 3)) return q.x < -32 && q.x > -70 && q.z < -14 && q.z > -34;
    for (const R of TR.rooms) { const i = R.s.p.indexOf(id); if (i >= 0 && acNearP(p, R.sp[i], 3)) return true; } return false;
  }
  const nearEj = p => stations.some(s => Math.hypot(s.ej.x - p[0], s.ej.z - p[2]) < 1.5);

  buildTrade(); buildAnnex(); buildExit(); buildSafe(); buildLabThings(); loadAll(); let annZ = scene.getObjectByName('zone_ann');
  const api = { giveIron, watchOn: () => !!(watch.m && watch.m.visible), stripAll, hasWood, takeWood, giveWood, focusPanel, focusEye, cursorClick, benchOpen, chestNear, S, chests: chests8, benches, stations, panels, TR, SAFE_SP, ANN_SP, glowInit, packInto, touchPack, zoom: false, update, heldUpdate, vrPick, deskX, deskReload, packButton, wearButton, draw, unlink, looseBoom: id => { const L = looseItems.find(x => x.id === id); if (L && L.link) unlink(L.link); }, wire, unwire, remoteWear, removeWear, placeWrist, onEv, trOK, teleOK, nearEj, onDeath, noFire, botLoot, fwFx, fwEnd, syncTo, showMoney, money, priceTex, drawCoin, drawNote, renderScope,
    wearing: () => !!((me.holster && me.holster.real) || Object.values(me.back).some(b => b.real)), doorBoxes: TR.rooms.map(R => R.box), touch, keep, rec, spawnMine, icon, save, stash, meld, benchAdd, sell, importR, shopS, hoverBoard, popG, vrP, vrPanel, openPack, buy, clickBoard, clickBench, putPack, takeOut, storeBack, storeWrist, wearPack, wearPatch, trSend, carried };
  return api;
})();

drawShopScreens();

// ---- (v59) HANGULAT: lebegő porszemcsék a levegőben (a fejed körül, ~1 rajzolás), PC-n sötét képszél + filmszemcse ----
const DUST_N = 260, DUST_R = 5;
const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(DUST_N * 3), 3));
const dustPts = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xbfc8b8, size: 0.018, transparent: true, opacity: 0.45, depthWrite: false, sizeAttenuation: true }));
dustPts.frustumCulled = false; scene.add(dustPts);
const dustV = new Float32Array(DUST_N * 3);
{ const a = dustGeo.attributes.position.array; for (let i = 0; i < DUST_N * 3; i++) { a[i] = (Math.random() - 0.5) * DUST_R * 2; dustV[i] = (Math.random() - 0.5) * 0.04; } }
function updateDust(dt, head) {
  const a = dustGeo.attributes.position.array, t = gameT;
  for (let i = 0; i < DUST_N; i++) {
    const k = i * 3;
    a[k] += (dustV[k] + Math.sin(t * 0.3 + i) * 0.015) * dt; a[k + 1] += (dustV[k + 1] - 0.006) * dt; a[k + 2] += (dustV[k + 2] + Math.cos(t * 0.27 + i) * 0.015) * dt;
    for (let c = 0; c < 3; c++) { const h = c === 0 ? head.x : c === 1 ? head.y : head.z, d = a[k + c] - h; if (d > DUST_R) a[k + c] -= DUST_R * 2; else if (d < -DUST_R) a[k + c] += DUST_R * 2; }
  }
  dustGeo.attributes.position.needsUpdate = true;
}
(function scaryOverlay() {
  const st = document.createElement('style');
  st.textContent = `#scaryFx{position:fixed;inset:0;pointer-events:none;z-index:5;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 52%,rgba(0,0,0,.38) 82%,rgba(0,0,0,.72) 100%)}
.lowfx #scaryFx i{display:none}
#scaryFx i{position:absolute;inset:-50%;opacity:.03;will-change:transform;animation:grainA .5s steps(5) infinite}
@keyframes grainA{0%{transform:translate(0,0)}20%{transform:translate(-7%,4%)}40%{transform:translate(5%,-6%)}60%{transform:translate(-3%,8%)}80%{transform:translate(8%,2%)}100%{transform:translate(0,0)}}`;
  document.head.appendChild(st);
  const c = document.createElement('canvas'); c.width = c.height = 160; const g = c.getContext('2d'), im = g.createImageData(160, 160);
  for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255 | 0; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0);
  const d = document.createElement('div'); d.id = 'scaryFx'; const gr = document.createElement('i'); gr.style.backgroundImage = `url(${c.toDataURL()})`; d.appendChild(gr); document.body.appendChild(d);
})();// ============================================================
const clock = new THREE.Clock();
let screenT = 0, time = 0, gameT = 0;
renderer.setAnimationLoop(() => {
  const raw = clock.getDelta(), dt = Math.min(raw, 0.05);
  time += dt;
  const inXR = renderer.xr.isPresenting;
  if (!inXR && !desk.on) return; // VR-ban vagy PC módban fut a játék
  if (!inXR) { gfxTick(raw); gfxWarm(); updateDesk(dt); }

  stepGame(dt, true);
  renderSpec(); if (ECO) ECO.renderScope();
  cullPre(); try { renderer.render(scene, camera); } finally { cullPost(); }
});

function stepGame(dt, inXR) {
  gameT += dt;
  if (vk.tilt.w < 0.9999999) { rig.quaternion.premultiply(vk.tilt.invert()); vk.tilt.identity(); rig.updateMatrixWorld(true); }   // (v65) a részeg dőlés minden képkockában elölről indul
  // (v65) ha egy kéz 'foglalt' maradt, pedig semmit sem fog, felszabadul (különben átmenne a falon / padlón)
  for (const h of hands) { if (h.sup && (!h.sup.item || h.sup.item.sup !== h)) h.sup = null; if (h.busy && !h.item && !h.grab && !h.piece && !h.sup && vrH.h !== h && !chests.some(c => c.hold === h)) { h.busy = false; h.touching = false; h.justStarted = true; } }
  // ütközők: ahol vagy (pálya vagy lobby)
  { getHead(_head); const mm = mapAt(_head); colliders = mm ? mm.colliders : collidersAt(_head); for (const m of GMS) m.group.visible = m === mm; setEcho(mm ? (mm === gm ? 0.75 : 0.55) : inDL(_head) ? 0.8 : 0.22); updateSecretLab(_head, dt); updateDust(dt, _head); updateLightPool(_head); updateSBZones(_head); updateShop(_head);
    // (v50) a tükör csak a közelében rajzol (VR-ban szemenként egy teljes plusz rajzolás volt); a látótáv = a köd vége
    mirror.visible = _head.x < 8.5 && Math.hypot(_head.x - mirror.position.x, _head.z - mirror.position.z) < 11 && !(GFX.lv > 2 && !renderer.xr.isPresenting);
    { const far = Math.min(60, (scene.fog ? scene.fog.far : 30) + 2); if (Math.abs(camera.far - far) > 0.01) { camera.far = far; camera.updateProjectionMatrix(); } } for (const k of kbList) k.visible = Math.hypot(k.position.x - _head.x, k.position.z - _head.z) < 10; }
  for (const h of hands) readButtons(h);
  if (!me.dead) {
    snapTurn();
    checkGrabbedMe(dt);
    if (me.grabbed) followGrabber(dt);
    { const allC = colliders; getHead(_head); colliders = nearColliders(allC, _head, 4.5); physicsStep(dt, inXR); if (me.fwT > gameT) fwGuard(); colliders = allC; }   // (v49) csak a közeli ütközőket vizsgálja
    if (me.thrownT > 0) me.thrownT -= dt;
    if (me.slam) { me.slam = false; dieMe('slam'); }
    // letépett kar: elvérzel
    if (me.bleedT > 0) { me.bleedT -= dt; if (me.bleedT <= 0) dieMe('bleed'); }
  }
  rig.updateMatrixWorld(true);
  // a SAND BOX ajtaján kilépve visszaváltozol majommá (a szobakód marad)
  {
    getHead(_head);
    const inSB = inSandArea(_head);
    if (me.wasInSB && !inSB && me.pillHand && me.pillFrom === 0) { me.pillHand = null; heldPill.visible = false; emit({ e: 'pillBack', ci: 0 }); }
    if (me.wasInSB && !inSB) for (const h of hands) if (h.item && !h.item.real) { if (h.item.snd) h.item.snd.stop(); if (h.item === me.holster) me.holster = null; scene.remove(h.item.m); h.item = null; h.busy = false; }   // a tárgyak a SAND BOX-ban maradnak
    if (me.wasInSB && !inSB && me.form !== 0 && !me.dead) {
      for (const h of hands) { if (h.grab) releaseGrab(h, false); if (h.piece) releasePiece(h); }
      setForm(0); me.flash = 0.4; beep(300, 0.2, 0.06, 'sine'); beep(450, 0.25, 0.05, 'sine');
    }
    me.wasInSB = inSB;
    // (v56) a SAND BOX PVP / NPC teréből kilépve nem vérzel el (eddig 10 mp múlva 'véletlenül' meghaltál): a karod visszanő
    const inPZ = inPvpZone(_head);
    if (me.wasInPZ && !inPZ && !game.mine && !me.dead && (me.missing || me.bleedT > 0)) { setMyMissing(0); me.bleedT = 0; me.dmg = 0; emit({ e: 'regrow', id: myIdOr() }); beep(660, 0.12, 0.05, 'sine'); }
    me.wasInPZ = inPZ;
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
  updateItems(dt);
  if (ECO) ECO.update(dt);
  updateSandboxFx(dt, time);
  updateHorror(dt, time);
  updateDeath(dt);
  for (const k of keys) {
    if (k.pressT > 0) { k.pressT -= dt; k.mesh.position.y = k.baseY - 0.012; } else k.mesh.position.y = k.baseY;
  }
  for (const a of animated) a.update(dt, time);
  updateDoors(dt); updateMapDoors(dt);

  updateRemotes(dt);
  updateVoice(dt);
  updateBots(dt);
  { const c = colliders; colliders = lobbyColliders; updateNPCs(dt); colliders = c; }
  updateGameLobby(dt);
  updateVI(dt);
  updateSpec(dt);
  updateProjectiles(dt);
  updateGore(dt);
  updateBlood(dt);

  screenT += dt;
  if ((screenDirty || screenT > 0.5) && Math.hypot(_head.x + 3.5, _head.z + 7.5) < 16) { drawScreen(); screenDirty = false; screenT = 0; }
  vkTiltVR();
}

// teszteléshez, CSAK a fejlesztő gépén (v66: az interneten nincs ilyen, ezen át lehetett csalni)
if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') window.__lab = { IR, irUpdate, irAdd, irDel, hspBuild, HSP, game, BD, bdVR, updatePtt, bdOps, bdFind, bdRay, bdAdd, bdDel, glassBreak, bdOnSync, bdBoom, deskChestKey, getHead, ECOx: () => ECO, voice, setVoiceMode, screenClick, deskAimBtn, hands, handBySide, pc, drawScreen, scrCtx, pressKey, deskAct, gait, deskUnfocus, deskFocus, newK, setPcKeys, cullPre, cullPost, RELAY, PEER_OPTS, voMix, getLv: () => voLv, botDropW, botSpawnAt, botNoise, getECO: () => ECO, E8, spawnLoose, dropItem, makeItemMesh, ITEM_KEYS, holsterButton, deskStoredDraw, deskItemPick, updateLooseItems, acStateFn: acState, inSafe8, dlGridAddF: dlGridAdd, bots, BS, NAV, navPath, navLine, navBuild, updateBots, applyBots, botBorn, botRandCfg, botDraw, botAvatar, botsClear, getPl: () => botPl, getDL: () => dl, inDL, me_lamp: () => me.lamp, lobbyC: lobbyColliders, hemi, sun, doorsA: doors, setDoorOpen, collidersAt, nearColliders, makeNameTag, createAvatar, ac, acEvent, acState, acTick, acFromHost, acP, acS, acSig, sendEv, handleEv, releaseGrab, deskSlam, masterOut, vol: () => volPct, lbState, vkState, looseItems, surfFix: () => [_surf1, _surf2], flopAvatar, flopState, koOf, getGameT: () => gameT,
  net, rig, vel, pressKey, hands, camera, mirror, scene, physicsStep, checkKeyTouches, pc, joinRoom, drawScreen, netTick, updateRemotes,
  avatar: () => myMirrorAvatar, fpAvatar: () => myFPAvatar, stepGame, me, npcs, chest, doors, emit, setForm, dieMe, bodyOff, gore, blood, buttons,
  killNPC, spawnGore, renderer, horror, doBoom, colliders, projectiles, onHit, splats, pools, holderOf, applyRemote, voice,
  game, gm, gm2, GMS, curGM, teleportTo, portals, chests, setForm, GL_SPAWN, ANTE_SPAWN, lobbyColliders, mapColliders, mapSpawn, keys, rr, RR, koState, gameT: () => gameT, npcById, floorBelow, spec, updateSpec, renderSpec, monSpots, heldPill, rrAimTarget, myRPS, rpsWinner, drawBoard, desk, updateDesk, startPC, autoJoin, deskTear, deskHop, deskGun, deskUse, deskPill, deskRMB, shop, giveItem, spawnBlood, eatGreenPill, setMyMissing, sg, rrEnv, rrSetEnv, onHit, myIdOr, lb, lbHonest, lbAuth, updateLB, lbPlace, lbCall, lbPlaceSel, lbToggle, vk, VK, VK_B, vkFly, vkMouse, vkDeskKey, vkSway, pcA, vrH, updateVRItems, bottles, throwBottle, makeVI, viEnc, removeRemote, onGameEvent, sgFire, sgUse, drawHud, dropConn, hostLost, leaveGame, sgDeskX, sgDeskF, sgMouse,
};
