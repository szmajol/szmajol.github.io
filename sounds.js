// ============================================================
//  (v70) SAJÁT HANGOK: minden hangot ez a fájl számol ki (zaj + rezgő fém / fa módusok + szűrők).
//  Nincs benne felvétel vagy letöltött hangfájl, ezért a játék összes hangja saját.
//  Minden recept egy rövid mintát ír; több változat is készül, hogy ne legyen mindig ugyanaz.
// ============================================================
export const SR = 44100;
const PI2 = Math.PI * 2;
let seed = 12345;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rr = (a, b) => a + (b - a) * rnd();

// szűrő (állapotváltozós): m = 'lp' | 'hp' | 'bp'; f(t) = a vágási frekvencia
function svf(x, m, f, q = 0.7) {
  const o = new Float32Array(x.length), k = 1 / q, dyn = typeof f === 'function'; let s1 = 0, s2 = 0, a1 = 0, a2 = 0, a3 = 0;
  for (let i = 0; i < x.length; i++) {
    if (!(i & 15) && (dyn || !i)) { const G = Math.tan(Math.PI * Math.min(dyn ? f(i / SR) : f, 20000) / SR); a1 = 1 / (1 + G * (G + k)); a2 = G * a1; a3 = G * a2; }
    const v3 = x[i] - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
    o[i] = m === 'lp' ? v2 : m === 'bp' ? v1 * k : x[i] - k * v1 - v2;
  }
  return o;
}
class Mix {
  constructor(sec) { this.x = new Float32Array(Math.ceil(sec * SR)); }
  // zaj: a = felfutás, hold = tartás, d = lecsengés (mp); f -> f1 csúszik 'sw' idő alatt; am(t) = extra hangerő görbe
  nz(t, d, { g = 1, a = 0.0008, hold = 0, m = 'lp', f = 4000, f1 = f, sw = d, q = 0.7, am = null } = {}) {
    const i0 = (t * SR) | 0, n = Math.min(this.x.length - i0, ((a + hold + d * 7) * SR) | 0); if (n <= 0) return this;
    const w = new Float32Array(n); for (let i = 0; i < n; i++) w[i] = rnd() * 2 - 1;
    const bw = m === 'hp' ? SR / 2 - Math.min(f, 20000) : m === 'bp' ? Math.min(f, f1) / q * 1.57 : Math.min(f, f1), nm = Math.min(7, Math.sqrt(SR / 2 / Math.max(60, bw)));      // a keskeny sáv ne legyen halkabb
    const o = svf(w, m, f === f1 ? f : s => f1 + (f - f1) * Math.exp(-s / sw), q);
    for (let i = 0; i < n; i++) { const s = i / SR, e = s < a ? s / a : s < a + hold ? 1 : Math.exp(-(s - a - hold) / d); this.x[i0 + i] += o[i] * e * g * nm * (am ? am(s) : 1); }
    return this;
  }
  // mély dobbanás: f0 -> f1 lecsúszó szinusz
  th(t, f0, f1, sw, d, g = 1, a = 0.002) {
    const i0 = (t * SR) | 0, n = Math.min(this.x.length - i0, (d * 7 * SR) | 0); let p = 0;
    for (let i = 0; i < n; i++) { const s = i / SR; p += (f1 + (f0 - f1) * Math.exp(-s / sw)) / SR; this.x[i0 + i] += Math.sin(p * PI2) * Math.exp(-s / d) * Math.min(1, s / a) * g; }
    return this;
  }
  // rezgő test (fém, fa, üveg): [frekvencia, lecsengés, erő]
  md(t, list, g = 1, det = 0.02) {
    const i0 = (t * SR) | 0;
    for (const [f0, d, e] of list) { const f = f0 * rr(1 - det, 1 + det), ph = rnd() * PI2, n = Math.min(this.x.length - i0, (d * 7 * SR) | 0); for (let i = 0; i < n; i++) this.x[i0 + i] += Math.sin(i / SR * f * PI2 + ph) * Math.exp(-i / SR / d) * Math.min(1, i / 22) * e * g; }
    return this;
  }
  // tiszta, kitartott hang rövid kicsengéssel (csipogó)
  tn(t, f, hold, g = 1, ring = 0.045) { const i0 = (t * SR) | 0, n = Math.min(this.x.length - i0, ((hold + ring * 6) * SR) | 0); for (let i = 0; i < n; i++) { const s = i / SR, e = s < 0.004 ? s / 0.004 : s < hold ? 1 : 0.3 * Math.exp(-(s - hold) / ring) + 0.7 * Math.exp(-(s - hold) / 0.004); this.x[i0 + i] += (Math.sin(s * f * PI2) + 0.05 * Math.sin(s * f * 2 * PI2)) * e * g; } return this; }
  // apró szemcsék véletlen időben (recsegés, szikra, szövet)
  gr(t, dur, rate, fn) { let s = 0; while ((s += -Math.log(1 - rnd()) / rate) < dur) fn(t + s, s / dur); return this; }
  flt(m, f, q) { this.x = svf(this.x, m, f, q); return this; }
  sat(k) { const n = Math.tanh(k); for (let i = 0; i < this.x.length; i++) this.x[i] = Math.tanh(this.x[i] * k) / n; return this; }
  // visszaverődések: [késés, erő, tompítás]
  ech(list) { const src = this.x.slice(); for (const [t, g, f] of list) { const e = svf(src, 'lp', f), k = (t * SR) | 0; for (let i = k; i < this.x.length; i++) this.x[i] += e[i - k] * g; } return this; }
  out(pk = 0.9) {
    let mx = 1e-6, dc = 0; const x = this.x, n = x.length; for (let i = 0; i < n; i++) dc += x[i]; dc /= n;
    for (let i = 0; i < n; i++) { x[i] -= dc * Math.min(1, i / 200); mx = Math.max(mx, Math.abs(x[i])); }
    const f = Math.min(n, (0.03 * SR) | 0); for (let i = 0; i < n; i++) x[i] *= pk / mx * (i > n - f ? (n - i) / f : 1); return x;
  }
}
const mix = s => new Mix(s);

// ---- anyagok (módusok) ----
const STEEL = [[1180, 0.03, 0.5], [2310, 0.024, 0.7], [3420, 0.018, 0.6], [5230, 0.012, 0.45], [7400, 0.008, 0.3]];
const ANVIL = [[842, 0.2, 0.5], [1893, 0.16, 0.75], [2957, 0.11, 0.7], [4316, 0.07, 0.5], [6120, 0.04, 0.3]];
const BRASS = [[3120, 0.07, 0.6], [4870, 0.055, 0.8], [6950, 0.035, 0.5], [9300, 0.02, 0.25]];
const COIN = [[3350, 0.11, 0.5], [5120, 0.09, 0.8], [7240, 0.06, 0.6], [9700, 0.035, 0.3]];
const WOOD = [[212, 0.035, 0.8], [468, 0.025, 0.6], [905, 0.014, 0.4], [1630, 0.008, 0.2]];
const clack = (x, t, g = 1, hi = 1) => x.nz(t, 0.0035, { m: 'bp', f: 3600 * hi, q: 0.8, g: 0.8 * g }).md(t, STEEL, 0.28 * g, 0.06).th(t, 240, 150, 0.01, 0.014, 0.35 * g);
// (v75) acélrugó: rezgő, lassan elhaló "twang" kis hangmagasság-ingadozással + a menetek zizegése
const spring = (x, t, f, d, g = 1) => { const i0 = (t * SR) | 0, n = Math.min(x.x.length - i0, (d * 6 * SR) | 0); let p = 0, q = 0; for (let i = 0; i < n; i++) { const s = i / SR, w = 1 + 0.06 * Math.exp(-s / (d * 0.4)) * Math.sin(s * 38 * PI2); p += f * w / SR; q += f * 2.76 * w / SR; x.x[i0 + i] += (Math.sin(p * PI2) + 0.35 * Math.sin(q * PI2)) * Math.exp(-s / d) * Math.min(1, s / 0.002) * g * 0.5; } return x.nz(t, d * 0.5, { m: 'bp', f: f * 6, q: 3, g: 0.25 * g, am: s => 0.5 + 0.5 * Math.sin(s * f * 0.5 * PI2) }); };
// (v75) csepp: rövid, felfelé csúszó "plip" (víz / vér csöppen)
const drip = (x, t, f, g = 1) => { const i0 = (t * SR) | 0, n = Math.min(x.x.length - i0, (0.06 * SR) | 0); let p = 0; for (let i = 0; i < n; i++) { const s = i / SR; p += f * (1 + 1.6 * (1 - Math.exp(-s / 0.012))) / SR; x.x[i0 + i] += Math.sin(p * PI2) * Math.exp(-s / 0.011) * Math.min(1, s / 0.0015) * g * 0.6; } return x; };
const slide = (x, t, dur, g, f) => x.nz(t, dur * 0.3, { a: dur * 0.35, hold: dur * 0.3, m: 'bp', f, f1: f * 1.4, q: 1.1, g, am: s => 0.55 + 0.45 * Math.abs(Math.sin(s * 190)) });

// ---- fegyverek ----
function gun(len, { crack, body, bf, boom, bd, b0, b1, tail, tf, k, ec, pk }) {
  const x = mix(len);
  x.nz(0, 0.006, { m: 'hp', f: 2400, g: crack, a: 0.0002 }); x.nz(0, 0.028, { f: 9000, f1: 2200, sw: 0.02, g: crack * 0.7, a: 0.0002 });
  x.nz(0.0015, body, { f: bf, f1: 420, sw: body * 1.3, g: 1 }); x.th(0, b0, b1, 0.035, bd, boom, 0.0012);
  x.nz(0.02, tail, { f: tf, f1: 190, sw: tail * 0.8, g: 0.3, a: 0.02 }); x.sat(k); x.ech(ec); return x.out(pk);
}
const ecs = (a, f) => [[0.043 * rr(0.8, 1.25), 0.3 * a, f], [0.091 * rr(0.8, 1.2), 0.22 * a, f * 0.7], [0.17 * rr(0.85, 1.15), 0.15 * a, f * 0.5], [0.29 * rr(0.9, 1.1), 0.09 * a, f * 0.35]];

// minden recept: [hány változat, függvény(változat száma)]
export const RECIPES = {
  // kéz koppan a falon / padlón: tenyér + tompa test
  tap: [4, v => mix(0.3).nz(0, 0.011, { f: rr(1500, 2300), f1: 500, g: 0.7 }).th(0, rr(170, 210), 92, 0.012, 0.03, 0.9).nz(0.012 + v * 0.004, 0.02, { m: 'bp', f: rr(600, 900), q: 1.2, g: 0.18 }).out(0.72)],
  // billentyű: leütés, aztán a visszaugrás
  key: [3, () => { const x = mix(0.2), u = rr(0.075, 0.1); x.nz(0, 0.003, { m: 'bp', f: rr(3000, 4200), q: 0.9, g: 0.9 }).md(0.001, [[1900, 0.008, 0.5], [3300, 0.006, 0.4], [620, 0.012, 0.5]], 0.5, 0.08); x.nz(u, 0.002, { m: 'bp', f: 4800, q: 1, g: 0.4 }).md(u, [[2500, 0.006, 0.4]], 0.3, 0.1); return x.out(0.2); }],
  // szétszakadás: szövet + nedves reccsenés
  // (v75) tépés: nedves cuppanás, cafatok, majd csöpögés
  tear: [3, () => { const x = mix(1.9), d = rr(0.32, 0.46);
    x.gr(0, d * 1.1, 60, (t, k) => x.nz(t, rr(0.008, 0.02), { m: 'bp', f: rr(260, 700) * (1 - k * 0.4), f1: rr(900, 1600), sw: 0.01, q: 2.2, g: rr(0.4, 0.9) }));
    x.nz(d * 0.85, 0.05, { m: 'bp', f: 420, f1: 1300, sw: 0.02, q: 3, g: 0.9 }); x.th(d * 0.85, 90, 45, 0.02, 0.06, 0.45);
    let tt = d + rr(0.08, 0.15); for (let i = 0; i < 7 && tt < 1.75; i++) { drip(x, tt, rr(650, 1100), rr(0.35, 0.7) * (1 - i * 0.08)); x.nz(tt, 0.012, { m: 'bp', f: 1800, q: 2, g: 0.12 }); tt += rr(0.09, 0.26); } x.gr(0, d, 230, (t, k) => x.nz(t, rr(0.002, 0.008), { m: 'bp', f: rr(1500, 6800), q: 1.6, g: rr(0.2, 1) * (0.4 + Math.sin(k * 3.1)) })); x.nz(0, 0.12, { m: 'bp', f: 2600, f1: 900, q: 0.8, g: 0.28, a: 0.05 }); x.gr(0.06, d, 22, t => x.nz(t, 0.02, { f: rr(350, 800), g: 0.5 })); x.th(d * 0.8, 150, 60, 0.03, 0.05, 0.5); x.nz(d * 0.8, 0.03, { f: 1200, g: 0.55 }); return x.sat(1.4).out(0.5); }],
  // test a falnak / földnek
  //  (v73) vastag, húsos ütés: rövid felfutás, kitartott mély nyomás, közben ropogó közép
  hit: [7, v => blow(v, 1)],
  punch: [5, v => blow([0, 2, 4, 5, 6][v], 0.62)],
  // (v73) halál: becsapódás, reccsenő csontok, nedves szakadás, kifutó utolsó lélegzet, mély lecsengés. 0-2 ember, 3-5 szörny
  death: [6, v => {
    const mon = v > 2, x = mix(mon ? 2.7 : 2.3), b = blow(v % 3 * 2, 1.15); for (let i = 0; i < b.length; i++) x.x[i] += b[i] * 0.95;
    for (let i = 0, t = 0.035; i < 5; i++) { const g = 1 - i * 0.13; x.md(t, [[rr(820, 1250), 0.011, 0.8], [rr(1900, 2700), 0.008, 0.7], [rr(3600, 4800), 0.005, 0.4]], 0.5 * g, 0.05).nz(t, 0.0035, { m: 'bp', f: rr(2200, 3600), q: 0.8, g: 0.95 * g }); t += rr(0.025, 0.075); }      // csontok
    x.gr(0.12, 0.5, 58, (t, k) => x.nz(t, rr(0.008, 0.024), { m: 'bp', f: rr(320, 1250), f1: rr(220, 600), sw: 0.012, q: 2.6, g: rr(0.15, 0.5) * (1 - k * 0.8) }));      // nedves, cuppogó hús
    x.nz(0.1, 0.12, { a: 0.05, m: 'bp', f: 1500, f1: 420, sw: 0.14, q: 0.9, g: 0.3, am: s => 0.6 + 0.4 * Math.sin(s * 150) });
    const br = growl(mon ? rr(38, 46) : rr(82, 98), mon ? [[270, 4, 1], [620, 5, 0.7], [1500, 6, 0.2]] : [[560, 4, 1], [980, 6, 0.55], [2300, 7, 0.16]], mon ? 1.7 : 1.15, mon ? 0.35 : 0.42), k0 = (0.17 * SR) | 0;
    for (let i = 0; i < br.length && i + k0 < x.x.length; i++) { const u = i / br.length; x.x[i + k0] += br[i] * 0.62 * (1 - u) ** 1.2 * (0.75 + 0.25 * Math.sin(u * 46)); }      // utolsó, elakadó lélegzet
    x.th(0.02, 78, mon ? 26 : 31, 0.16, mon ? 0.42 : 0.32, 0.9, 0.01).nz(0.42, 0.028, { f: 800, f1: 240, g: 0.5 }).th(0.42, 120, 50, 0.03, 0.07, 0.8).nz(0.56, 0.02, { f: 600, g: 0.22 }).th(0.56, 100, 55, 0.02, 0.04, 0.35);      // a test a földre zuhan
    x.sat(1.35); x.ech([[0.061, 0.2, 1600], [0.13, 0.15, 1000], [0.24, 0.1, 650]]); return x.out(0.97);
  }],
  // a saját halálod a fejedben: tompa dörej, lassuló szívverés, elcsukló mély zúgás
  deathMe: [1, () => { const x = mix(3.2); x.th(0, 70, 29, 0.25, 0.5, 1.2, 0.006).nz(0, 0.35, { f: 340, f1: 70, sw: 0.4, g: 0.5, a: 0.01 }); for (const [t, g] of [[0.55, 1], [1.18, 0.75], [2.0, 0.5]]) x.th(t, 74, 43, 0.03, 0.06, 0.95 * g, 0.006).th(t + 0.19, 62, 40, 0.03, 0.05, 0.6 * g, 0.006).nz(t, 0.02, { f: 220, g: 0.3 * g }); x.nz(0.1, 0.5, { a: 0.5, hold: 1.1, m: 'bp', f: 190, f1: 90, sw: 1.2, q: 2, g: 0.12 }); return x.sat(1.3).out(0.9); }],
  // karmolás: három suhanó, reszelős húzás
  claw: [4, () => { const x = mix(0.7); for (let i = 0; i < 3; i++) { const t = i * rr(0.03, 0.055); x.nz(t, 0.045, { a: 0.05, m: 'bp', f: rr(1300, 1900), f1: rr(4200, 6200), sw: 0.07, q: 1.3, g: 0.5, am: s => 0.6 + 0.4 * Math.sin(s * rr(340, 420)) }); } x.gr(0.06, 0.16, 150, t => x.nz(t, 0.004, { m: 'bp', f: rr(2200, 6000), q: 1.5, g: rr(0.2, 0.7) })); x.th(0.09, 130, 70, 0.02, 0.035, 0.35); return x.out(0.36); }],
  // szörny fegyvere: éles, száraz csattanás levegő fújással
  shoot: [3, () => mix(0.4).nz(0, 0.004, { m: 'hp', f: 3000, g: 1, a: 0.0002 }).nz(0.001, 0.045, { f: 7000, f1: 1400, sw: 0.04, g: 0.7 }).md(0, [[1420, 0.02, 0.4], [2630, 0.016, 0.4]], 0.5, 0.06).th(0, 260, 90, 0.015, 0.035, 0.7).nz(0.03, 0.06, { m: 'bp', f: 3800, q: 0.8, g: 0.2, a: 0.01 }).sat(1.7).out(0.55)],
  rev: [4, () => gun(1.5, { crack: 1.5, body: rr(0.045, 0.06), bf: rr(5200, 6800), boom: 1.3, bd: 0.07, b0: rr(190, 230), b1: 62, tail: 0.26, tf: 1700, k: 2.6, ec: ecs(1, 3600), pk: 0.97 })],
  // sörétes: mély, széles durranás
  sgShot: [4, () => gun(1.9, { crack: 1.0, body: rr(0.085, 0.11), bf: rr(3400, 4400), boom: 2.1, bd: 0.15, b0: rr(125, 150), b1: 38, tail: 0.38, tf: 1000, k: 3.0, ec: ecs(1.1, 2300), pk: 0.98 })],
  // vadászpuska: éles ostorcsapás (gyors golyó), utána hosszú, gördülő visszhang
  rifShot: [4, () => { const x = mix(2.6); x.nz(0, 0.0035, { m: 'hp', f: 4200, g: 2.4, a: 0.0001 }).nz(0, 0.016, { m: 'bp', f: 5200, f1: 2600, q: 0.6, g: 1.5, a: 0.0002 }).nz(0.004, 0.04, { f: 4600, f1: 900, sw: 0.03, g: 0.9 }).th(0.003, 260, 74, 0.02, 0.06, 1.2); x.nz(0.05, 0.5, { f: 1500, f1: 240, sw: 0.5, g: 0.27, a: 0.04, am: s => 0.7 + 0.3 * Math.sin(s * 17 + 1) * Math.sin(s * 7.3) }); x.sat(2.2); x.ech([[rr(0.1, 0.13), 0.34, 3000], [rr(0.21, 0.26), 0.24, 1900], [rr(0.38, 0.44), 0.16, 1200], [rr(0.62, 0.7), 0.1, 800]]); return x.out(0.98); }],
  // hangtompítós lövés
  silShot: [3, () => { const x = mix(0.4); x.nz(0, 0.018, { f: 1900, f1: 500, g: 0.8, a: 0.001 }).th(0, 190, 80, 0.015, 0.03, 0.7).nz(0.004, 0.05, { m: 'bp', f: 2600, q: 0.6, g: 0.22, a: 0.004 }); clack(x, 0.045, 0.3); return x.out(0.5); }],
  // pumpa: hátra (csúszás + koppanás), előre (csúszás + zárás)
  // (v75) rugósabb: a csúszó alatt megfeszül és visszacsapódik az acélrugó
  sgPump: [3, () => { const x = mix(0.9), b = rr(0.2, 0.25); slide(x, 0, 0.1, 0.22, 3000); spring(x, 0.01, rr(170, 200), 0.09, 0.35); clack(x, 0.095, 0.95, 0.9); spring(x, 0.1, rr(290, 330), 0.12, 0.55); slide(x, b, 0.09, 0.2, 3500); spring(x, b, rr(210, 240), 0.08, 0.35); clack(x, b + 0.09, 1.2, 1.05); x.th(b + 0.09, 220, 120, 0.01, 0.03, 0.5); spring(x, b + 0.095, rr(380, 430), 0.18, 0.6); x.md(b + 0.1, [[640, 0.04, 0.5], [1480, 0.03, 0.4]], 0.4, 0.05); return x.out(0.85); }],
  // (v75) sörétes töltése: minden patron benyomásakor a csőtár rugója megfeszül és "dong"
  sgLoad: [2, () => { const x = mix(1.5); for (let i = 0; i < 4; i++) { const t = i * rr(0.27, 0.32); slide(x, t, 0.06, 0.14, 2600); x.md(t + 0.02, BRASS, 0.12, 0.05); clack(x, t + 0.07, 0.75, 1.1); spring(x, t + 0.07, rr(240, 300) + i * 25, 0.16, 0.65); x.th(t + 0.07, 180, 110, 0.01, 0.025, 0.3); } return x.out(0.8); }],
  // puska zár: kar fel + hátra / előre + le
  // (v75) valósághűbb zár: a kar felemelésekor a bütyök megfeszíti az ütőszeg rugóját (súrlódó csikorgás + kattanás),
  // a zár végigcsúszik a sínen (fém-fém súrlódás), a végén keményen megáll; előre: lehúzza a töltényt a tárból (sárgaréz),
  // becsúszik a töltényűrbe, majd a kar lecsukásakor bereteszel
  boltB: [3, () => { const x = mix(0.55); clack(x, 0, 0.5, 1.3); x.nz(0.005, 0.03, { m: 'bp', f: 2200, f1: 5200, sw: 0.04, q: 2.5, g: 0.35, a: 0.02 }); spring(x, 0.01, rr(520, 600), 0.04, 0.25); clack(x, 0.05, 0.8, 1.2);
    slide(x, 0.08, 0.14, 0.24, 4600); x.gr(0.08, 0.13, 260, (t, k) => x.nz(t, 0.0015, { m: 'bp', f: rr(3500, 7000), q: 2, g: 0.18 * (1 - k * 0.5) }));
    clack(x, 0.22, 1.15, 1.05); x.th(0.22, 260, 160, 0.008, 0.025, 0.45); x.md(0.222, [[2850, 0.07, 0.45], [4400, 0.05, 0.3], [6900, 0.03, 0.2]], 0.4, 0.04); return x.out(0.82); }],
  boltF: [3, () => { const x = mix(0.6); slide(x, 0, 0.12, 0.22, 4000); x.gr(0, 0.11, 240, (t, k) => x.nz(t, 0.0015, { m: 'bp', f: rr(3200, 6500), q: 2, g: 0.16 })); x.nz(0.05, 0.03, { m: 'bp', f: 3300, q: 1.5, g: 0.3 }); x.md(0.055, BRASS, 0.18, 0.05);
    clack(x, 0.13, 1.05, 1.1); x.th(0.13, 240, 150, 0.01, 0.03, 0.5); x.nz(0.19, 0.03, { m: 'bp', f: 4800, f1: 2400, sw: 0.03, q: 2.5, g: 0.3, a: 0.015 }); clack(x, 0.24, 0.85, 1.4); spring(x, 0.24, rr(600, 680), 0.05, 0.25); x.md(0.242, [[3100, 0.05, 0.4], [5200, 0.03, 0.3]], 0.3, 0.04); return x.out(0.85); }],
  // üres csövű kattanás, töltények a tárba, hüvely koppan
  dry: [2, () => { const x = mix(0.14); clack(x, 0, 0.8, 1.5); clack(x, 0.022, 0.4, 1.8); return x.out(0.6); }],
  load: [2, () => { const x = mix(0.95); for (let i = 0; i < 4; i++) { const t = i * rr(0.17, 0.21); slide(x, t, 0.05, 0.12, 4200); clack(x, t + 0.055, 0.7, 1.3); x.md(t + 0.055, BRASS, 0.1, 0.05); } return x.out(0.7); }],
  caseB: [4, () => { const x = mix(0.7); let t = 0, g = 1, s = rr(0.12, 0.16); for (let i = 0; i < 5; i++) { x.md(t, BRASS, 0.4 * g, 0.05).nz(t, 0.0015, { m: 'hp', f: 5000, g: 0.4 * g }); t += s; s *= 0.62; g *= 0.6; } return x.out(0.55); }],
  caseP: [3, () => { const x = mix(0.5); let t = 0, g = 1, s = 0.12; for (let i = 0; i < 4; i++) { x.md(t, [[1350, 0.012, 0.7], [2900, 0.01, 0.6], [4700, 0.012, 0.35]], 0.5 * g, 0.08).nz(t, 0.002, { m: 'bp', f: 2600, g: 0.4 * g }); t += s; s *= 0.6; g *= 0.55; } return x.out(0.45); }],
  // dinamit: kézbe vétel (papír, kanóc), égő kanóc (sistergés + mp-enként kattanás), robbanás
  //  (v73) a régi hang jellege: recsegő, zörgős kézbe vétel; másodpercenként két rövid csipogás; hosszan, hullámozva dübörgő robbanás
  dynTake: [2, () => { const x = mix(1.15); for (const [t, g] of [[0, 1], [0.17, 0.85], [0.24, 1], [0.32, 0.85], [0.5, 0.95], [0.58, 0.6], [0.64, 0.65]]) { const s = t + rr(0, 0.02); x.nz(s, 0.045, { f: 7500, f1: 2600, sw: 0.05, g: 0.4 * g, a: 0.003, am: u => 0.5 + 0.5 * Math.abs(Math.sin(u * rr(300, 340))) }).nz(s, 0.02, { f: 130, g: 0.8 * g }); } x.gr(0, 0.85, 210, (t, k) => x.nz(t, rr(0.002, 0.007), { m: 'bp', f: rr(1100, 6800), q: 1, g: rr(0.15, 0.8) * (1 - k * 0.6) })); return x.sat(1.5).out(0.55); }],
  fuse: [1, () => { const x = mix(4.4); for (let i = 0; i < 4; i++) x.tn(i + 0.16, 4600, 0.051, 1).tn(i + 0.31, 4600, 0.05, 1); x.nz(0, 0.1, { a: 0.1, hold: 4, m: 'bp', f: 5600, q: 0.6, g: 0.02 }); x.gr(0, 4.2, 26, t => x.nz(t, rr(0.001, 0.003), { m: 'hp', f: 3800, g: rr(0.02, 0.09) })); return x.out(0.2); }],
  dynBig: [3, () => {
    const x = mix(5.2), w1 = rr(8, 11), w2 = rr(17, 23), wob = s => 0.72 + 0.28 * Math.sin(s * w1 + 1) * Math.sin(s * w2); x.nz(0, 0.012, { f: 9000, f1: 2500, g: 1.1, a: 0.001 }).nz(0.002, 0.13, { f: 2600, f1: 900, sw: 0.1, g: 1.3 }).th(0, 110, 36, 0.06, 0.3, 1.6, 0.004);
    x.nz(0.01, 1.15, { a: 0.02, f: 720, f1: 210, sw: 1.1, q: 0.7, g: 0.62, am: wob }).nz(0.01, 0.6, { a: 0.02, m: 'bp', f: 900, f1: 420, sw: 0.7, q: 0.5, g: 0.34, am: s => wob(s * 1.3 + 2) }).nz(0.02, 1.5, { a: 0.1, f: 85, f1: 48, sw: 1.5, g: 0.42 }); x.sat(1.9);
    x.gr(0.05, 2.2, 46, (t, k) => x.nz(t, rr(0.006, 0.03), { m: 'bp', f: rr(350, 2600), q: 1.2, g: rr(0.04, 0.2) * (1 - k) })); x.ech([[0.19, 0.3, 1300], [0.41, 0.22, 800], [0.78, 0.14, 450]]); return x.out(0.98);
  }],

  // ---- barkácsolás: kalapács az üllőn, csiszoló, hegesztés, racsni (3 mp) ----
  craft: [2, () => {
    const x = mix(3.1); clack(x, 0, 0.5, 0.7); let t = 0.16;
    for (let i = 0; i < 5; i++) { const g = rr(0.75, 1); x.md(t, ANVIL, 0.34 * g, 0.012).nz(t, 0.003, { m: 'bp', f: 3800, g: 0.9 * g }).th(t, 210, 110, 0.01, 0.025, 0.6 * g); if (i % 2) x.md(t + 0.085, ANVIL, 0.1 * g, 0.012); t += rr(0.2, 0.24); }
    x.nz(1.25, 0.08, { a: 0.06, hold: 0.5, m: 'bp', f: 2500, f1: 4600, sw: 0.25, q: 1.3, g: 0.3, am: s => 0.6 + 0.4 * Math.sin(s * PI2 * 118) }).nz(1.25, 0.08, { a: 0.06, hold: 0.5, f: 420, g: 0.16, am: s => 0.5 + 0.5 * Math.sin(s * PI2 * 59) }); x.gr(1.3, 0.55, 90, s => x.nz(s, 0.003, { m: 'hp', f: 4500, g: rr(0.1, 0.4) }));
    x.nz(1.98, 0.06, { a: 0.02, hold: 0.45, m: 'bp', f: 1500, q: 0.6, g: 0.12, am: s => 0.4 + 0.6 * Math.abs(Math.sin(s * PI2 * 50)) }); x.gr(1.98, 0.5, 170, s => x.nz(s, rr(0.001, 0.005), { m: 'bp', f: rr(2500, 8000), q: 1, g: rr(0.15, 0.7) }));
    for (let i = 0; i < 6; i++) clack(x, 2.62 + i * 0.052, 0.35 + i * 0.05, 1.5); clack(x, 2.96, 0.8, 0.9); return x.out(0.8);
  }],
  // kész darab: izzó fém a vízbe + csengő koppanás
  quench: [2, () => { const x = mix(1.2); x.md(0, ANVIL, 0.3, 0.01).nz(0, 0.004, { m: 'bp', f: 3500, g: 0.8 }).th(0, 150, 70, 0.02, 0.06, 0.8); x.nz(0.05, 0.26, { a: 0.03, f: 9000, f1: 2200, sw: 0.3, g: 0.2, m: 'bp', q: 0.5 }); x.gr(0.08, 0.6, 70, (t, k) => x.md(t, [[rr(350, 1100), 0.012, 1]], 0.12 * (1 - k))); return x.out(0.75); }],
  place: [3, () => { const x = mix(0.3); x.md(0, WOOD, 0.5, 0.06).nz(0, 0.004, { f: 2500, g: 0.5 }).th(0, 160, 95, 0.01, 0.03, 0.6).md(0.008, [[1650, 0.02, 0.4], [3100, 0.018, 0.4]], 0.35, 0.08); return x.out(0.6); }],
  // prés: sziszegő henger, összeroppanó fém, kiengedő levegő
  press: [2, () => { const x = mix(1.3); x.nz(0, 0.05, { a: 0.03, hold: 0.14, m: 'bp', f: 3400, q: 0.5, g: 0.22 }).th(0.21, 92, 36, 0.05, 0.14, 1.4).nz(0.21, 0.05, { f: 1600, f1: 300, g: 0.8 }); clack(x, 0.21, 0.8, 0.6); x.gr(0.21, 0.28, 110, (t, k) => x.md(t, [[rr(500, 3800), 0.014, 1]], 0.3 * (1 - k)).nz(t, 0.004, { m: 'bp', f: rr(900, 4200), q: 1.2, g: 0.4 * (1 - k) })); x.nz(0.6, 0.16, { a: 0.02, hold: 0.1, m: 'bp', f: 5200, f1: 2500, q: 0.5, g: 0.18 }); clack(x, 1.05, 0.35, 0.7); return x.sat(1.3).out(0.85); }],
  coin: [3, () => { const x = mix(0.8); let t = 0; for (let i = 0; i < 5; i++) { x.md(t, COIN, 0.3 * rr(0.5, 1), 0.07).nz(t, 0.001, { m: 'hp', f: 6000, g: 0.25 }); t += rr(0.03, 0.09); } return x.out(0.5); }],
  // import gép: szalagmotor + koppanás
  machine: [2, () => { const x = mix(0.75); x.nz(0.02, 0.08, { a: 0.05, hold: 0.34, m: 'bp', f: 620, q: 1.4, g: 0.3, am: s => 0.55 + 0.45 * Math.sin(s * PI2 * 47) }).nz(0.02, 0.08, { a: 0.05, hold: 0.34, m: 'bp', f: 2600, q: 1, g: 0.08, am: s => 0.5 + 0.5 * Math.sin(s * PI2 * 94) }); clack(x, 0, 0.6, 0.8); clack(x, 0.5, 0.9, 0.7); x.th(0.5, 150, 80, 0.02, 0.05, 0.7); return x.out(0.65); }],
  chest: [2, () => { const x = mix(0.85); clack(x, 0, 0.7, 1.1); creak(x, 0.07, 0.42, 34, 70, 0.5); x.md(0.56, WOOD, 0.5, 0.05).th(0.56, 130, 75, 0.02, 0.06, 0.8).nz(0.56, 0.012, { f: 1400, g: 0.5 }); return x.out(0.7); }],
  // táska: vászon susogás + csat
  pack: [3, () => { const x = mix(0.45); x.gr(0, 0.22, 210, (t, k) => x.nz(t, rr(0.003, 0.009), { m: 'bp', f: rr(900, 4200), q: 1, g: rr(0.1, 0.5) * Math.sin(0.4 + k * 2.6) })); x.th(0.05, 140, 85, 0.02, 0.04, 0.6).nz(0.05, 0.02, { f: 700, g: 0.4 }); clack(x, 0.27, 0.22, 1.4); return x.out(0.55); }],
  // fénylő rúd: roppanás
  snap: [3, () => { const x = mix(0.3); x.nz(0, 0.002, { m: 'hp', f: 2500, g: 1, a: 0.0002 }).md(0, [[1750, 0.01, 0.7], [3900, 0.008, 0.6]], 0.6, 0.08); x.gr(0.004, 0.05, 260, t => x.nz(t, 0.002, { m: 'bp', f: rr(2500, 7000), q: 1.5, g: rr(0.1, 0.5) })); x.md(0.05, [[5200, 0.05, 0.2], [7900, 0.04, 0.15]], 0.3); return x.out(0.55); }],
  // tolóajtó: motor + sín + koppanás a végén
  sdoor: [2, () => { const x = mix(0.8); x.nz(0, 0.08, { a: 0.05, hold: 0.36, m: 'bp', f: 480, f1: 760, sw: 0.3, q: 0.9, g: 0.3 }).nz(0, 0.07, { a: 0.05, hold: 0.36, m: 'bp', f: 3000, q: 0.8, g: 0.07, am: s => 0.5 + 0.5 * Math.sin(s * PI2 * 38) }); clack(x, 0, 0.4, 0.7); x.th(0.5, 110, 52, 0.03, 0.09, 1).nz(0.5, 0.02, { f: 1500, g: 0.5 }).md(0.5, [[410, 0.07, 0.5], [870, 0.05, 0.4], [1730, 0.03, 0.3]], 0.35, 0.04); return x.out(0.6); }],
  creak: [4, v => { const x = mix(1.0); creak(x, 0, rr(0.5, 0.75), v % 2 ? 60 : 32, v % 2 ? 30 : 85, 1); return x.out(0.5); }],
  slam: [2, () => mix(0.7).th(0, 105, 48, 0.03, 0.1, 1.3).nz(0, 0.02, { f: 2200, f1: 400, g: 0.7 }).md(0, [[330, 0.09, 0.5], [742, 0.07, 0.4], [1510, 0.04, 0.3]], 0.4, 0.03).sat(1.5).out(0.75)],
  // (v74) szög beütése deszkába, fejsze a fában + recsegve kiszakad, ablak betörése
  nail: [4, () => { const x = mix(0.5); x.nz(0, 0.003, { m: 'hp', f: 2600, g: 0.9, a: 0.0002 }).md(0, WOOD, 1.1, 0.08).md(0, [[2870, 0.035, 0.5], [4630, 0.026, 0.45], [7100, 0.014, 0.25]], 0.5, 0.05).th(0, 190, 96, 0.012, 0.035, 0.9); x.nz(0.012, 0.02, { m: 'bp', f: 1100, q: 1, g: 0.25 }); x.ech([[0.047, 0.16, 2200], [0.11, 0.1, 1300]]); return x.sat(1.6).out(0.85); }],
  chop: [3, () => { const x = mix(0.75); x.nz(0, 0.005, { m: 'hp', f: 1700, g: 0.8, a: 0.0002 }).md(0, WOOD, 1.2, 0.1).th(0, 170, 80, 0.015, 0.05, 1); x.gr(0.03, 0.3, 90, (t, k) => x.nz(t, rr(0.002, 0.007), { m: 'bp', f: rr(700, 3200), q: 1.4, g: rr(0.2, 0.8) * (1 - k) })); x.md(0.1, [[330, 0.03, 0.6], [720, 0.02, 0.5], [1290, 0.012, 0.35]], 0.7, 0.12); x.ech([[0.06, 0.15, 1900]]); return x.sat(1.5).out(0.85); }],
  // (v75) csákány a vasban: éles csattanás, csengő fém, apró szikrák; a roncs szétesik: lehulló, pattogó vas darabok
  // (v79) SURVIVAL: fejszecsapás fába, bokor zörgés, kidőlő fa, evés, lift zúgás (mind itt készül, nincs letöltött hang)
  chop: [4, () => { const x = mix(0.5); x.th(0, rr(140, 180), 70, 0.004, 0.09, 1).nz(0, 0.05, { m: 'bp', f: rr(900, 1300), q: 1.4, g: 0.7, a: 0.001 }).nz(0.01, 0.12, { m: 'bp', f: rr(300, 500), q: 2, g: 0.35 }); return x.out(0.8); }],
  rustle: [4, () => { const x = mix(0.6); x.nz(0, 0.45, { a: 0.05, m: 'bp', f: rr(2500, 4000), q: 0.8, g: 0.35, am: s => 0.5 + 0.5 * Math.sin(s * PI2 * rr(9, 14)) }).nz(0.03, 0.3, { m: 'hp', f: 5000, g: 0.15 }); return x.out(0.6); }],
  treeFall: [1, () => { const x = mix(2.6); x.nz(0, 0.9, { a: 0.2, m: 'bp', f: 260, f1: 520, sw: 0.9, q: 6, g: 0.25 }); x.gr(0, 0.8, 10, t => x.nz(t, 0.06, { m: 'bp', f: rr(700, 1400), q: 3, g: 0.25 })); x.th(1.05, 90, 40, 0.01, 0.6, 1).nz(1.05, 0.7, { f: 900, f1: 200, g: 0.7 }).nz(1.1, 0.5, { m: 'bp', f: 2500, q: 0.7, g: 0.2 }); return x.out(0.9); }],
  eat: [3, () => { const x = mix(0.45); for (const t of [0, 0.14, 0.28]) x.nz(t, 0.08, { m: 'bp', f: rr(1200, 2200), q: 1.5, g: 0.4, a: 0.002 }); return x.out(0.6); }],
  lift: [1, () => { const x = mix(2.4); x.nz(0, 2.2, { a: 0.4, hold: 1.4, m: 'bp', f: 140, q: 3, g: 0.5, am: s => 0.7 + 0.3 * Math.sin(s * PI2 * 6) }).md(2.1, [[660, 0.4, 0.6], [990, 0.3, 0.3]], 0.4, 0); return x.out(0.7); }],
  clank: [4, () => { const x = mix(0.9); x.nz(0, 0.004, { m: 'hp', f: 2400, g: 1.1, a: 0.0002 }).md(0, [[rr(380, 460), 0.09, 0.6], [rr(1020, 1180), 0.07, 0.8], [rr(2150, 2500), 0.05, 0.6], [rr(3900, 4500), 0.03, 0.4]], 0.9, 0.04).md(0, STEEL, 0.5, 0.08).th(0, 190, 90, 0.012, 0.05, 0.7); x.gr(0.01, 0.09, 140, (t, k) => x.nz(t, 0.002, { m: 'hp', f: 5000, g: 0.3 * (1 - k) })); return x.out(0.85); }],
  scrapBreak: [2, () => { const x = mix(1.7); x.th(0, 120, 50, 0.03, 0.12, 1).nz(0, 0.02, { f: 3000, f1: 600, g: 0.8 }); x.gr(0.02, 1.0, 24, (t, k) => x.md(t, [[rr(300, 900), rr(0.04, 0.12), 0.8], [rr(1200, 2600), rr(0.03, 0.08), 0.6], [rr(3000, 5200), 0.02, 0.4]], 0.5 * (1 - k * 0.7), 0.05).nz(t, 0.003, { m: 'bp', f: rr(1500, 4000), g: 0.3 * (1 - k) })); return x.out(0.9); }],
  // (v75) BE THE MONSTER jelzés: mély lüktetés + kétszer csengő szonár ping, visszhanggal
  hsPing: [1, () => { const x = mix(2.6); for (const t of [0, 0.55]) x.md(t, [[880, 0.5, 0.8], [1320, 0.3, 0.4], [2640, 0.12, 0.2]], 0.5, 0).th(t, 110, 55, 0.2, 0.6, 0.9); x.nz(0, 0.8, { a: 0.3, m: 'bp', f: 400, f1: 1800, sw: 1.2, q: 2, g: 0.25 }); return x.ech([[0.23, 0.4, 2000], [0.47, 0.25, 1200]]).out(0.85); }],
  pane: [3, () => { const x = mix(1.7); x.nz(0, 0.005, { m: 'hp', f: 2200, g: 1.1, a: 0.0002 }).nz(0.001, 0.05, { m: 'hp', f: 3800, g: 0.6 }).th(0, 310, 140, 0.01, 0.03, 0.6).md(0, [[1840, 0.04, 0.5], [3120, 0.035, 0.6], [5270, 0.03, 0.5]], 0.6, 0.1); x.gr(0.01, 0.32, 150, (t, k) => x.md(t, [[rr(2300, 5600), rr(0.015, 0.05), 0.6], [rr(5800, 11500), rr(0.008, 0.03), 0.5]], rr(0.12, 0.42) * (1 - k * 0.5))); x.gr(0.36, 0.95, 34, (t, k) => x.md(t, [[rr(3000, 6800), rr(0.02, 0.06), 0.6], [rr(7000, 12000), rr(0.01, 0.03), 0.4]], rr(0.08, 0.34) * (1 - k) ** 1.3)); x.ech([[0.07, 0.14, 5200], [0.16, 0.09, 3400]]); return x.out(0.9); }],
  glass: [3, () => { const x = mix(0.8); x.nz(0, 0.006, { m: 'hp', f: 3000, g: 1, a: 0.0002 }); x.gr(0, 0.42, 60, (t, k) => x.md(t, [[rr(2600, 5200), rr(0.02, 0.05), 0.6], [rr(5500, 10500), rr(0.01, 0.04), 0.5]], 0.4 * (1 - k) ** 1.5)); x.th(0, 260, 150, 0.01, 0.02, 0.4); return x.out(0.6); }],
  // torok hang: ember (0-2) és szörny (3-5)
  growlP: [3, () => growl(rr(84, 108), [[620, 5, 1], [1080, 7, 0.6], [2450, 8, 0.22]], rr(0.9, 1.4), 0.16)],
  growlM: [3, () => growl(rr(40, 54), [[290, 4, 1], [660, 5, 0.7], [1750, 6, 0.22]], rr(1.1, 1.7), 0.3)],
  // rakéta: sivító kilövés, robbanás recsegéssel
  fwGo: [1, () => { const x = mix(4.2); x.nz(0, 0.12, { a: 0.03, hold: 3.8, m: 'bp', f: 2100, q: 0.6, g: 0.3, am: s => 0.75 + 0.25 * Math.sin(s * 61) }); x.nz(0, 0.12, { a: 0.05, hold: 3.8, f: 260, g: 0.2 }); x.gr(0, 3.9, 80, t => x.nz(t, 0.003, { m: 'hp', f: 3500, g: rr(0.05, 0.3) })); return x.out(0.45); }],
  fwEnd: [2, () => { const x = mix(1.8); x.nz(0, 0.05, { f: 5000, f1: 500, g: 1, a: 0.0005 }).th(0, 130, 45, 0.04, 0.13, 1.5); x.sat(2); x.gr(0.12, 1.2, 130, (t, k) => x.nz(t, rr(0.001, 0.005), { m: 'bp', f: rr(3000, 9000), q: 1, g: rr(0.1, 0.45) * (1 - k) })); x.ech([[0.15, 0.2, 1500]]); return x.out(0.85); }],

  // ---- kezelőfelület: fa / fém / műanyag, nem sípolás ----
  ok: [1, () => { const x = mix(0.7); for (const [t, f] of [[0, 587], [0.085, 880]]) x.md(t, [[f, 0.12, 0.8], [f * 3.93, 0.035, 0.3], [f * 9.2, 0.012, 0.12]], 0.5, 0).nz(t, 0.002, { f: 2500, g: 0.2 }); return x.out(0.45); }],
  nope: [1, () => { const x = mix(0.35); for (const t of [0, 0.1]) x.md(t, [[168, 0.04, 0.8], [372, 0.026, 0.5], [770, 0.012, 0.25]], 0.6, 0).nz(t, 0.004, { f: 1200, g: 0.4 }); return x.out(0.5); }],
  iThud: [3, () => mix(0.4).th(0, 150, 100, 0.015, 0.05, 1).nz(0, 0.012, { f: 900, f1: 300, g: 0.5 }).out(0.8)],                                    // alap: 110
  iKnock: [3, () => mix(0.25).md(0, WOOD, 0.6, 0.03).nz(0, 0.003, { f: 2200, g: 0.4 }).out(0.8)],                                                  // alap: 230
  iClack: [3, () => mix(0.2).md(0, [[455, 0.016, 0.6], [1120, 0.012, 0.6], [2480, 0.007, 0.4]], 0.6, 0.03).nz(0, 0.003, { m: 'bp', f: 2600, g: 0.5 }).out(0.7)],      // alap: 480
  iClick: [3, () => mix(0.14).md(0, [[1080, 0.009, 0.5], [2650, 0.007, 0.7], [4900, 0.005, 0.4]], 0.6, 0.04).nz(0, 0.0015, { m: 'hp', f: 3000, g: 0.6 }).out(0.6)],       // alap: 1080
  iTing: [3, () => mix(0.35).md(0, [[2420, 0.04, 0.6], [3960, 0.03, 0.6], [6300, 0.018, 0.35]], 0.5, 0.02).nz(0, 0.001, { m: 'hp', f: 5000, g: 0.3 }).out(0.5)],              // alap: 2420
  iBell: [1, () => mix(0.8).md(0, [[440, 0.13, 0.9], [1735, 0.04, 0.3], [4050, 0.012, 0.12]], 0.6, 0).nz(0, 0.002, { f: 2000, g: 0.15 }).out(0.5)],                        // alap: 440
  iRumble: [3, () => mix(1.4).th(0, 88, 58, 0.15, 0.28, 0.9, 0.01).nz(0, 0.26, { a: 0.012, f: 420, f1: 120, sw: 0.2, g: 0.6, am: s => 0.7 + 0.3 * Math.sin(s * 88) }).out(0.85)],   // alap: 90
  iScrape: [3, () => mix(0.35).nz(0, 0.06, { a: 0.008, m: 'bp', f: 900, q: 1.5, g: 0.6, am: s => 0.55 + 0.45 * Math.sin(s * 520) }).md(0.004, [[640, 0.03, 0.4], [1370, 0.02, 0.3]], 0.35, 0.05).out(0.6)],    // alap: 600
};
// (v73) ütés: [felfutás, kitartás, lecsengés, mély Hz, mély erő, dörzs (250-1k) erő, ropogás (1-4k) erő, ropogás Hz, második lökés ideje]
const BLOWS = [[0.045, 0.1, 0.045, 46, 1.2, 0.8, 0.8, 1500, 0.08], [0.04, 0.07, 0.055, 47, 1.0, 0.6, 1.4, 2900, 0.06], [0.035, 0.15, 0.12, 58, 1.0, 1.1, 1.2, 1700, 0.07], [0.06, 0.16, 0.1, 70, 0.95, 1.1, 1.25, 2100, 0.08], [0.012, 0.13, 0.05, 49, 1.1, 0.7, 1.5, 2600, 0.06], [0.03, 0.05, 0.026, 88, 1.0, 0.6, 1.1, 2300, 0.04], [0.02, 0.13, 0.045, 62, 0.55, 0.4, 2.4, 2000, 0.07]];
function blow(v, L) {
  const [a, h, d, f, lo, mid, cr, cf, t2] = BLOWS[v % BLOWS.length], H = h * L, x = mix((a + h + d * 5) * Math.max(0.8, L) + 0.12), e = s => s < a ? (s / a) ** 1.6 : 1, w = rr(0.95, 1.06);
  x.nz(0, d * 1.1, { a, hold: H, f: 115, f1: 62, sw: 0.1, g: lo * 0.75, q: 1.1 });                                                              // mély nyomás (zajból: nem tiszta szinusz)
  x.th(a * 0.4, f * 2.6 * w, f * w, 0.028, d + H * 0.75, lo, a * 0.7); x.th(a + t2 * L, f * 1.7 * w, f * 0.86 * w, 0.03, d + H * 0.2, lo * 0.4, 0.01);      // két lökés: test + utána a súlya
  x.nz(0, d, { a: a * 0.8, hold: H * 0.7, m: 'bp', f: 900, f1: 260, sw: 0.07, q: 0.5, g: mid, am: s => 0.6 + 0.4 * Math.sin(s * 210 + v) });
  x.nz(a * 0.5, d * 0.8, { a: 0.006, hold: H * 0.55, m: 'bp', f: cf * 1.15, f1: cf * 0.8, sw: 0.12, q: 0.6, g: cr * 0.5, am: s => 0.45 + 0.55 * Math.abs(Math.sin(s * 97 + v * 1.7)) });
  x.gr(a * 0.5, a + H + d, 120, (t, k) => x.nz(t, rr(0.002, 0.007), { m: 'bp', f: cf * rr(0.55, 1.7), q: 1.3, g: cr * rr(0.15, 0.75) * e(t) * (1 - k) ** 0.8 }));      // ropogás
  x.nz(a * 0.8, 0.005, { f: 7000, f1: 2500, g: cr * 0.7, a: 0.0006 }); return x.sat(2.1).out(0.96);
}
// nyikorgás: a pánt megtapad és megcsúszik (apró lökések), ezek rezgetik a fát / fémet
function creak(x, t0, dur, r0, r1, g) { let t = 0; const M = [[690, 0.012, 0.8], [1240, 0.011, 1], [2280, 0.007, 0.5], [3400, 0.004, 0.25]], k = rr(0.85, 1.2); while (t < dur) { const u = t / dur, e = Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.6 || 0, b = 0.9 + u * 0.35; x.md(t0 + t, M.map(([f, d, a]) => [f * k * b, d, a]), 0.3 * g * e * rr(0.5, 1), 0.01); t += 1 / ((r0 + (r1 - r0) * u) * rr(0.75, 1.3)); } }
// hangszalag lökések + lélegzet, formáns szűrőkön át
function growl(f0, F, dur, breath) {
  const n = Math.ceil(dur * SR), s = new Float32Array(n); let p = 0, j = 1;
  for (let i = 0; i < n; i++) { const u = i / n, f = f0 * (1 + 0.28 * Math.sin(u * 3.1) - 0.18 * u) * j; p += f / SR; if (p >= 1) { p -= 1; j = rr(0.88, 1.13); } s[i] = (p < 0.4 ? Math.sin(p / 0.4 * Math.PI) ** 2 : 0) - 0.2 + (rnd() * 2 - 1) * breath * (p < 0.5 ? 1 : 0.3); }
  const x = mix(dur); for (const [f, q, g] of F) { const b = svf(s, 'bp', t => f * (0.85 + 0.3 * Math.sin(t / dur * Math.PI)), q); for (let i = 0; i < n; i++) x.x[i] += b[i] * g; }
  const lo = svf(s, 'lp', 260); for (let i = 0; i < n; i++) { const u = i / n; x.x[i] = (x.x[i] + lo[i] * 0.5) * Math.min(1, u * 9) * Math.min(1, (1 - u) * 3); } return x.sat(1.6).out(0.75);
}

// a hangok elkészítése kis adagokban, hogy betöltéskor ne akadjon a játék
const ORDER = ['tap', 'iClack', 'iClick', 'iKnock', 'iThud', 'iBell', 'iScrape', 'iRumble', 'iTing', 'ok', 'nope', 'key'];
export function makeSounds(ctx, bufs, done) {
  const L = []; const ks = Object.keys(RECIPES); for (const k of [...ORDER, ...ks.filter(k => !ORDER.includes(k))]) { bufs[k] = []; for (let v = 0; v < RECIPES[k][0]; v++) L.push([k, v]); }
  const step = () => { const t = performance.now(); while (L.length && performance.now() - t < 7) { const [k, v] = L.shift(), x = RECIPES[k][1](v), b = ctx.createBuffer(1, x.length, SR); b.getChannelData(0).set(x); bufs[k].push(b); } if (L.length) setTimeout(step, 4); else if (done) done(); };
  setTimeout(step, 0);
}
// a régi sípolás helyett: milyen anyag szóljon (név, alap frekvencia)
export function pickTone(f, d, type) {
  if (type === 'sawtooth') return f < 200 && d >= 0.15 ? ['iRumble', 90] : f < 200 ? ['iThud', 110] : ['iScrape', 600];
  if (type === 'sine') return f < 260 ? ['iThud', 110] : ['iBell', 440];
  if (type === 'triangle' && f > 1500) return ['iTing', 2420];
  if (f < 160) return d >= 0.3 ? ['iRumble', 90] : ['iThud', 110];
  if (f >= 600 && f <= 1000 && d >= 0.07) return ['iBell', 440];
  return f < 300 ? ['iKnock', 230] : f < 760 ? ['iClack', 480] : f < 1900 ? ['iClick', 1080] : ['iTing', 2420];
}
