// Ported from the design handoff (schleemit-design/backgrounds/sky-day.html).
// It is the designer's canvas engine, kept as delivered: the timings and numbers
// come from INSTRUCTIONS.txt, so it is not type-checked or linted line by line.
/* eslint-disable */
// @ts-nocheck

// Draws the day sky into `canvas` and returns a function that stops it.
export function mountDaySky(
  canvas: HTMLCanvasElement,
  opts: { calm?: boolean; onSlow?: () => void } = {},
): () => void {


/* =====================================================================
   Tokens & state
   ===================================================================== */
const TOKENS = [
  { name: 'Void',    hex: '#08051A' },
  { name: 'Magenta', hex: '#D946EF' },
  { name: 'Ember',   hex: '#F97316' },
  { name: 'Cyan',    hex: '#22D3EE' },
  { name: 'Halo',    hex: '#FDE68A' },
];
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---- Performance (added after the handoff: the full-rate sky made laptops stutter) ----
   - drawn at 30fps (10fps while the window is not focused): the drift and twinkle are slow,
     so it looks the same, at half the cost
   - drawn at standard pixel density: retina would be 4x the pixels for a soft background
   - fewer stars (see buildStars)
   - calm mode (opts.calm): one still frame, no animation loop at all
   - safety valve: if a frame keeps taking too long, freeze on a still frame (opts.onSlow) */
const DPR_CAP = 1;
const FRAME_MS = 1000 / 30, FRAME_MS_IDLE = 1000 / 10;
const CALM = !!opts.calm;
let FK = 1; // how many 60fps frames this draw covers, so easing keeps its real-time speed
const DEFAULTS = { nebula: 90, clouds: 100, frost: 55, motion: REDUCED ? 10 : 60 };
const state = { ...DEFAULTS };

/* =====================================================================
   Math, color (OKLab) and noise helpers
   ===================================================================== */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sm = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const hexRgb = h => { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255); };
const toLin = c => c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4);
const toSrgb = c => c <= .0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - .055;
function oklab(hex) {
  const [r, g, b] = hexRgb(hex).map(toLin);
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
  const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
  const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .7936177850 * m - .0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .8086757660 * s];
}
function fromOklab([L, A, B]) {
  const l = (L + .3963377774 * A + .2158037573 * B) ** 3, m = (L - .1055613458 * A - .0638541728 * B) ** 3, s = (L - .0894841775 * A - 1.2914855480 * B) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.7076147010 * s].map(c => clamp(toSrgb(clamp(c))) * 255);
}
const mixOk = (a, b, t) => { const A = oklab(a), B = oklab(b); return fromOklab([0, 1, 2].map(i => lerp(A[i], B[i], t))); };
const rgba = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
/* Gradient with stops resampled in OKLab — kills the grey-green "mud" between cyan and gold */
function okGradient(grad, stops, samples = 56) {
  for (let i = 0; i <= samples; i++) {
    const p = i / samples; let k = 0;
    while (k < stops.length - 2 && p > stops[k + 1][0]) k++;
    const [p0, c0] = stops[k], [p1, c1] = stops[k + 1];
    grad.addColorStop(p, rgba(mixOk(c0, c1, clamp((p - p0) / (p1 - p0 || 1)))));
  }
  return grad;
}
/* Ramp lookup table, used by the per-pixel nebula */
function makeLUT(stops, n = 256) {
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const p = i / (n - 1); let k = 0;
    while (k < stops.length - 2 && p > stops[k + 1][0]) k++;
    const [p0, c0] = stops[k], [p1, c1] = stops[k + 1];
    const c = mixOk(c0, c1, clamp((p - p0) / (p1 - p0 || 1)));
    out[i * 3] = c[0]; out[i * 3 + 1] = c[1]; out[i * 3 + 2] = c[2];
  }
  return out;
}
function makeNoise(seed) {
  const R = mulberry32(seed), p = new Uint8Array(512), v = new Float32Array(256);
  for (let i = 0; i < 256; i++) { p[i] = i; v[i] = R(); }
  for (let i = 255; i > 0; i--) { const j = (R() * (i + 1)) | 0; const t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i];
  const n2 = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
    const a = v[p[p[X] + Y]], b = v[p[p[X + 1] + Y]], c = v[p[p[X] + Y + 1]], d = v[p[p[X + 1] + Y + 1]];
    const u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
    return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
  };
  const fbm = (x, y, o = 5) => {
    let s = 0, a = .5, n = 0;
    for (let i = 0; i < o; i++) { s += a * n2(x, y); n += a; a *= .5; const t = x; x = (x * .8 - y * .6) * 2.03 + 3.1; y = (t * .6 + y * .8) * 2.03 + 1.7; }
    return s / n;
  };
  return { n2, fbm };
}
const NZ = makeNoise(1337);

/* =====================================================================
   Scene geometry
   ===================================================================== */
const ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1, LS = 1, M = 64, U = 1, HY = 0, SUN = { x: 0, y: 0 }, G0 = { x: 0, y: 0 }, GR = 0, PORTRAIT = false;
const L = {};               // pre-rendered layers
let stars = [], giant = null, smallBodies = [], arcSprite = null, glowSprite = null;

function geometry() {
  PORTRAIT = W < 760 || H > W * 1.15;
  U = Math.min(W, H);
  HY = H * (PORTRAIT ? .845 : .80);
  SUN = { x: W * .5, y: HY + H * .012 };
  G0 = PORTRAIT ? { x: W * .79, y: H * .2 } : { x: W * .735, y: H * .315 };
  GR = U * (PORTRAIT ? .17 : .165);
  M = Math.round(Math.max(48, U * .07));
}

function makeLayer(scale) {
  const c = document.createElement('canvas');
  c.width = Math.ceil((W + 2 * M) * scale); c.height = Math.ceil((H + 2 * M) * scale);
  const g = c.getContext('2d');
  g.setTransform(scale, 0, 0, scale, M * scale, M * scale); // draw in viewport coordinates
  return { c, g, scale };
}
const shifted = (path, dx, dy) => { const p = new Path2D(); p.addPath(path, new DOMMatrix([1, 0, 0, 1, dx, dy])); return p; };

/* ---------- 1. Sky & horizon ---------- */
function buildSky() {
  const ly = makeLayer(.5), g = ly.g, hy = HY / H;
  const grad = g.createLinearGradient(0, 0, 0, H);
  okGradient(grad, [
    [0, '#E83FB8'], [.2, '#FF6FCF'], [hy - .42, '#FF9EDB'], [hy - .26, '#FFC0E6'],
    [hy - .14, '#FFD3D6'], [hy - .075, '#C9B8FF'], [hy - .04, '#9FF3FF'],
    [hy - .016, '#FFFFFF'], [hy - .004, '#FFF4B8'], [hy + .015, '#FFB37A'],
    [hy + .06, '#FF86B8'], [1, '#E0559F'],
  ].map(([p, c]) => [clamp(p), c]));
  g.fillStyle = grad; g.fillRect(-M, -M, W + 2 * M, H + 2 * M);
  // the sun — the scene's single key light — sits just below the horizon
  g.save(); g.globalCompositeOperation = 'screen';
  g.translate(SUN.x, SUN.y); g.scale(1, .32);
  const r = Math.max(W, H) * .62, sg = g.createRadialGradient(0, 0, 0, 0, 0, r);
  sg.addColorStop(0, 'rgba(255,255,245,.95)'); sg.addColorStop(.12, 'rgba(255,244,190,.6)');
  sg.addColorStop(.35, 'rgba(249,115,22,.18)'); sg.addColorStop(.7, 'rgba(217,70,239,.05)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sg; g.fillRect(-r, -r, 2 * r, 2 * r);
  g.restore();
  // corner vignette keeps the top edge deep (helps the nav glass)
  const vg = g.createRadialGradient(W * .5, H * .7, U * .3, W * .5, H * .6, Math.hypot(W, H) * .75);
  vg.addColorStop(0, 'rgba(255,90,200,0)'); vg.addColorStop(1, 'rgba(200,40,170,.28)');
  g.fillStyle = vg; g.fillRect(-M, -M, W + 2 * M, H + 2 * M);
  L.sky = ly;
}

/* ---------- 2. Nebula (per-pixel, low-res, screen-blended) ---------- */
const PSY_LUT = makeLUT([[0,'#FF3FD0'],[.14,'#FF8AD8'],[.28,'#FFB86B'],[.42,'#FFF27A'],[.56,'#9DFFCF'],[.7,'#7CF5FF'],[.85,'#B892FF'],[1,'#FF3FD0']]);
const NEB_LUT = makeLUT([[0, '#000000'], [.1, '#1d0f45'], [.26, '#5b21b6'], [.44, '#B83BD9'], [.62, '#D946EF'], [.76, '#F97316'], [.9, '#FDE68A'], [1, '#FFF6DC']]);
function buildNebula() {
  const s = W * H > 2.2e6 ? .26 : .32;
  const c = document.createElement('canvas');
  const nw = Math.ceil((W + 2 * M) * s), nh = Math.ceil((H + 2 * M) * s);
  c.width = nw; c.height = nh;
  const g = c.getContext('2d'), img = g.createImageData(nw, nh), d = img.data;
  const hy = HY / H, slope = .6 * H / W, cosA = 1 / Math.sqrt(1 + slope * slope);
  const sc = 1 / (U * .5);
  const dust = PORTRAIT ? { x: .42, y: .1 } : { x: .5, y: .13 };
  const dR = (PORTRAIT ? .3 : .17) * W;
  for (let j = 0; j < nh; j++) {
    const y = j / s - M, v = y / H;
    const hm = sm(hy - .02, hy - .3, v);            // fade emission before the bright horizon
    if (hm <= 0) continue;
    for (let i = 0; i < nw; i++) {
      const x = i / s - M, u = x / W, nx = x * sc, ny = y * sc;
      const wx = NZ.fbm(nx * 1.2 + 11, ny * 1.2 + 3, 3), wy = NZ.fbm(nx * 1.2 - 7, ny * 1.2 + 19, 3);
      const px = nx + (wx - .5) * 2.6, py = ny + (wy - .5) * 2.6;
      const n = NZ.fbm(px * 2.1, py * 2.1, 5);
      const rid = 1 - Math.abs(NZ.fbm(px * 3.6 + 5, py * 3.6 - 2, 4) * 2 - 1);
      // ribbon centre line, top-left → lower-right, gently sinuous
      const yc = (PORTRAIT ? .02 : -.08) + .66 * u + .045 * Math.sin(u * 5 + .5) + (wy - .5) * .1;
      const wid = H * (.07 + .065 * Math.pow(Math.sin(u * 3 + 1.1), 2));
      const dd = (v - yc) * H * cosA / wid;
      const env = Math.exp(-Math.pow((u - .54) / .36, 2));
      const nn = sm(.32, .72, n);
      const hot = Math.exp(-dd * dd * 3.2) * Math.exp(-Math.pow((u - .5) / .16, 2));
      let D = Math.exp(-dd * dd * 1.3) * env * (.14 + .82 * nn * nn + .12 * sm(.6, .9, n)) + hot * .3 * (.3 + nn);
      D *= 1 - .6 * sm(.8, .97, rid);                   // dark dust lanes
      const halo = Math.exp(-dd * dd * .2) * Math.exp(-Math.pow((u - .5) / .62, 2)) * nn * .34;
      const amb = sm(.55, .85, n) * .06 * (1 - v);
      let sd = 0;
      const ex = (x - dust.x * W) / dR, ey = (y - dust.y * H) / (dR * .62), e2 = ex * ex + ey * ey;
      if (e2 < 6) sd = Math.exp(-e2 * 1.25) * sm(.38, .82, NZ.fbm(px * 5.5 + 9, py * 5.5, 3));
      const ph = (n * 3.2 + u * .9 + rid * .5 + v * .6) % 1, li = ((ph * 255) | 0) * 3;
      const al = clamp((D * 1.25 + halo * 1.1 + amb * 2) * hm);
      const k = (j * nw + i) * 4;
      // contour lines in the swirl give the op-art, liquid-light feel
      const rings = .5 + .5 * Math.cos(n * 70);
      d[k] = PSY_LUT[li] * (1 - sd * .4) + 255 * sd * .4; d[k + 1] = PSY_LUT[li + 1] * (1 - sd * .4) + 255 * sd * .4; d[k + 2] = PSY_LUT[li + 2] * (1 - sd * .2) + 255 * sd * .2;
      d[k + 3] = 255 * clamp(al * (.78 + .22 * rings) + sd * .55 * hm);
    }
  }
  g.putImageData(img, 0, 0);
  L.neb = { c, scale: s };
}

/* magenta-violet arc beneath the gas giant (follows the planet when the alignment shifts) */
function buildArc() {
  const R = GR, size = Math.ceil(R * 4.4), s = .5, n = Math.ceil(size * s);
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), img = g.createImageData(n, n), d = img.data;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i / s - size / 2) / R, y = (j / s - size / 2) / R;
    const rr = Math.hypot(x, y), ang = Math.atan2(y, x); // y down → ang = π/2 is "beneath"
    const radial = Math.exp(-Math.pow((rr - 1.5) / .2, 2)) + .35 * Math.exp(-Math.pow((rr - 1.78) / .3, 2));
    const da = ang - (Math.PI / 2 + .35);
    const angular = Math.exp(-Math.pow(da / .95, 2));
    const nn = sm(.3, .8, NZ.fbm(x * 2.2 + 40, y * 2.2, 4));
    const v = radial * angular * (.35 + .9 * nn);
    const t = clamp(.5 + da / 2);
    const k = (j * n + i) * 4;
    d[k] = 255 * lerp(1, .72, t); d[k + 1] = 255 * lerp(.35, .55, t); d[k + 2] = 255 * lerp(.85, 1, t); d[k + 3] = 255 * clamp(v * .9);
  }
  g.putImageData(img, 0, 0);
  arcSprite = { c, size };
}

/* ---------- 3. Stars ---------- */
function buildStars() {
  const R = mulberry32(99), N = Math.min(700, Math.round(W * H / 2100)), out = [];
  const cols = ['#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFF6EC', '#EEF6FF', '#F2F4FF'];
  const dust = PORTRAIT ? { x: .42, y: .1 } : { x: .5, y: .13 };
  for (let i = 0; i < N; i++) {
    let x, y, c = cols[(R() * cols.length) | 0];
    if (R() < .14) { // clustered stardust
      const a = R() * Math.PI * 2, rr = Math.sqrt(-2 * Math.log(R() + 1e-6)) * .38;
      x = (dust.x + Math.cos(a) * rr * .17) * W; y = (dust.y + Math.sin(a) * rr * .12) * H; c = R() < .6 ? '#CFFAFE' : '#FFFFFF';
    } else { x = -M + R() * (W + 2 * M); y = -M + R() * (HY + M); }
    const ext = 1 - sm(HY - H * .16, HY - H * .02, y);  // atmospheric extinction near the horizon
    const big = Math.pow(R(), 7);
    out.push({
      x, y, c, r: .5 + big * 1.6 + Math.pow(R(), 3) * .5, a: (.6 + Math.pow(R(), 2.5) * .4) * ext,
      d: [.04, .08, .14][(R() * 3) | 0], sp: .5 + R() * 2.2, ph: R() * 6.283,
      glint: big > .4, blink: R() < .22, bs: .25 + R() * .9, sc: 6 + R() * 10,
    });
  }
  stars = out.filter(s => s.a > .03);
  // soft glow sprite for the brightest stars
  const gc = document.createElement('canvas'); gc.width = gc.height = 64;
  const gg = gc.getContext('2d'), rg = gg.createRadialGradient(32, 32, 0, 32, 32, 32);
  rg.addColorStop(0, 'rgba(255,255,255,.9)'); rg.addColorStop(.15, 'rgba(220,240,255,.35)'); rg.addColorStop(1, 'rgba(200,220,255,0)');
  gg.fillStyle = rg; gg.fillRect(0, 0, 64, 64); glowSprite = gc;
}

/* ---------- 4. Planets ---------- */
const BODY_SPECS = [
  { id: 'giant', r: 1 },
  { r: .14, ramp: ['#F0FFFF', '#9FF3FF', '#5B8DEF'], seed: 3 },   // icy moon
  { r: .075, ramp: ['#FFF0FB', '#FF8AD8', '#9B4FD6'], seed: 8 },  // far violet dwarf
  { r: .24, ramp: ['#FFF1C1', '#FFB86B', '#E2557E'], seed: 5 },   // rust world
  { r: .16, ramp: ['#E7FFF2', '#9DFFCF', '#4FB6A0'], seed: 13 },  // magenta world
  { r: .1, ramp: ['#FFFBEA', '#FFE27A', '#F08A4B'], seed: 21 },   // gold dwarf, deep in the haze
];
/* each preset: rotation of the ecliptic about the sun, and where each body sits along it */
const ALIGN = [
  { rot: 0,     s: [1, 1.34, 1.52, .6, .42, .27], perp: [0, .012, -.01, -.008, .01, -.004] },
  { rot: -.11,  s: [1, .72, 1.46, 1.3, .3, .5],  perp: [0, -.01, .012, .01, -.006, .008] },
  { rot: .085,  s: [1, .46, .6, 1.36, 1.55, .3], perp: [0, .008, -.012, -.01, .006, .0] },
];
let alignIdx = 0, alignFrom = null, alignT = 1, alignCur = JSON.parse(JSON.stringify(ALIGN[0]));

function buildGiant() {
  const R = mulberry32(77);
  const cols = ['#B892FF', '#FF8AD8', '#FFC2E8', '#FFF4D6', '#FFD27A', '#FF9F6B', '#FFF4D6', '#9DFFCF', '#7CF5FF', '#FFF4D6', '#FF5FD2', '#FFB3E6', '#FFF4D6', '#FFE27A', '#FFB86B', '#FFF4D6', '#A5F3FC', '#7CF5FF', '#C4A6FF', '#FF8AD8', '#B892FF'];
  const w = cols.map(() => .5 + R()); const tot = w.reduce((a, b) => a + b, 0);
  let lat = -Math.PI / 2; const bands = [];
  cols.forEach((c, i) => {
    bands.push({ c, y0: Math.sin(lat), lat, amp: .004 + R() * .011, f: 1.5 + R() * 3, spd: (i % 2 ? 1 : -1) * (.04 + R() * .07), ph: R() * 6.28 });
    lat += Math.PI * w[i] / tot;
  });
  giant = { bands };
}
function bodySprite(spec, rPx) {
  const S = Math.max(8, Math.ceil(rPx * 2 * LS)), c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S), d = img.data;
  const lut = makeLUT([[0, spec.ramp[2]], [.5, spec.ramp[1]], [1, spec.ramp[0]]]), nz = makeNoise(spec.seed);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = (i + .5) / S * 2 - 1, y = (j + .5) / S * 2 - 1, rr = x * x + y * y;
    if (rr > 1) continue;
    const z = Math.sqrt(1 - rr), lon = Math.atan2(x, z), la = Math.asin(y);
    const n = nz.fbm(lon * 1.6 + 4, la * 3.2 + spec.seed, 5);
    const bands = .5 + .5 * Math.sin(la * 9 + n * 5);
    const t = clamp(.15 + n * .9 * .7 + bands * .25);
    const li = Math.round(t * 255) * 3, k = (j * S + i) * 4;
    d[k] = lut[li]; d[k + 1] = lut[li + 1]; d[k + 2] = lut[li + 2]; d[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}
function buildBodies() {
  smallBodies = BODY_SPECS.slice(1).map(sp => ({ ...sp, rPx: Math.max(3, GR * sp.r), sprite: bodySprite(sp, Math.max(3, GR * sp.r)) }));
}
function bodyPos(s, perp) {
  const vx = G0.x - SUN.x, vy = G0.y - SUN.y, c = Math.cos(alignCur.rot), sn = Math.sin(alignCur.rot);
  const rx = vx * c - vy * sn, ry = vx * sn + vy * c, len = Math.hypot(rx, ry);
  return { x: SUN.x + rx * s - ry / len * perp * U, y: SUN.y + ry * s + rx / len * perp * U };
}

/* ---------- 5. Volumetric cumulus ---------- */
function catmull(pts, seg = 16) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < seg; k++) {
      const t = k / seg, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(a => .5 * ((2 * p1[a]) + (-p0[a] + p2[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * t3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
/* anchors walk along the spine with a big–small–small rhythm so lobes never read as a row of beads */
function anchors(spine, minS, maxS, R) {
  const dense = catmull(spine), out = [dense[0]];
  const rhythm = [1, .45, .62, .9, .38, .75, .5];
  let acc = 0, ri = (R() * rhythm.length) | 0, next = lerp(minS, maxS, rhythm[ri] * (.8 + R() * .4));
  for (let i = 1; i < dense.length; i++) {
    acc += Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]);
    if (acc >= next) { out.push(dense[i]); acc = 0; ri = (ri + 1) % rhythm.length; next = lerp(minS, maxS, rhythm[ri] * (.8 + R() * .4)); }
  }
  const last = dense[dense.length - 1];
  if (acc > minS * .4) out.push(last); else out[out.length - 1] = last;
  return out;
}
function lobePath(pts, puff, R, path = new Path2D()) {
  path.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len, tx = dx / len, ty = dy / len;
    const h = len * puff * (.55 + R() * .9), sk = (R() - .5) * .35 * len;
    path.bezierCurveTo(ax + nx * h - tx * .08 * len + tx * sk, ay + ny * h - ty * .08 * len + ty * sk,
                       bx + nx * h + tx * .08 * len + tx * sk, by + ny * h + ty * .08 * len + ty * sk, bx, by);
  }
  return path;
}
let TMP = null;
function rimPass(rim, path, dir, off, fill, alpha, steps = [.35, .5, .65, .8, .95]) {
  if (!TMP || TMP.c.width !== rim.c.width || TMP.c.height !== rim.c.height) TMP = makeLayer(rim.scale);
  const t = TMP.g;
  t.save(); t.setTransform(1, 0, 0, 1, 0, 0); t.clearRect(0, 0, TMP.c.width, TMP.c.height); t.restore();
  t.globalCompositeOperation = 'source-over'; t.globalAlpha = 1; t.fillStyle = fill; t.fill(path);
  t.globalCompositeOperation = 'destination-out';
  for (const k of steps) { t.globalAlpha = .36; t.fill(shifted(path, -dir[0] * off * k, -dir[1] * off * k)); }
  t.globalAlpha = 1; t.fill(shifted(path, -dir[0] * off * 1.15, -dir[1] * off * 1.15));
  t.globalCompositeOperation = 'source-over';
  rim.g.save(); rim.g.setTransform(1, 0, 0, 1, 0, 0); rim.g.globalCompositeOperation = 'lighter'; rim.g.globalAlpha = alpha;
  rim.g.drawImage(TMP.c, 0, 0); rim.g.restore();
}
const norm = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

function paintCloud(body, rim, spine, closing, o, R) {
  const an = anchors(spine, o.min, o.max, R);
  const path = lobePath(an, o.puff, R);
  closing.forEach(([x, y]) => path.lineTo(x, y)); path.closePath();
  const cx = an.reduce((a, p) => a + p[0], 0) / an.length, cy = an.reduce((a, p) => a + p[1], 0) / an.length;
  const key = norm(SUN.x - cx, SUN.y - cy);            // warm key: the sun at the horizon
  const fill = norm(W * .55 - cx, H * .3 - cy);        // cool-pink fill: the nebula

  // body: dark, cool, darkest on the side away from both lights
  const g = body.g; g.save();
  const bg = g.createLinearGradient(cx - key[0] * o.span, cy - key[1] * o.span, cx + key[0] * o.span, cy + key[1] * o.span);
  okGradient(bg, [[0, o.dark], [.6, o.mid], [1, o.lit]], 16);
  g.fillStyle = bg; g.fill(path); g.clip(path);
  // translucency: light leaking through thin lobe edges near the sun
  const tg = g.createRadialGradient(SUN.x, SUN.y, 0, SUN.x, SUN.y, Math.max(W, H) * .75);
  tg.addColorStop(0, `rgba(251,146,60,${o.leak})`); tg.addColorStop(.5, `rgba(217,70,239,${o.leak * .35})`); tg.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'screen'; g.fillStyle = tg; g.fillRect(-M, -M, W + 2 * M, H + 2 * M);
  g.globalCompositeOperation = 'source-over';
  // inner occlusion: a soft, dark offset copy deepens the mass away from the light
  for (const k of [1.2, 2.4, 4]) { g.fillStyle = 'rgba(120,50,160,.13)'; g.fill(shifted(path, -key[0] * o.off * k * 2, -key[1] * o.off * k * 2)); }
  g.restore();

  // rims: gold key from the horizon, pink fill from the nebula, white-hot core on the key edge
  const keyGrad = rim.g.createLinearGradient(0, HY - H * .7, 0, HY);
  keyGrad.addColorStop(0, '#FFD6F2'); keyGrad.addColorStop(.55, '#FFE3C4'); keyGrad.addColorStop(1, '#FFF6C9');
  rimPass(rim, path, key, o.off, keyGrad, o.keyA);
  rimPass(rim, path, key, o.off * .38, '#FFF4DA', o.keyA * .55);
  rimPass(rim, path, fill, o.off * .8, '#7CF5FF', o.fillA);
}

function buildClouds() {
  const R = mulberry32(2024);
  const D = (x, y) => [x * W, y * H];
  L.far = makeLayer(LS); L.farRim = makeLayer(.6);
  L.colB = makeLayer(LS); L.colBRim = makeLayer(.6);
  L.colF = makeLayer(LS); L.colFRim = makeLayer(.6);
  const hy = HY / H, u = U;

  // horizon sea of clouds: backlit, dipping under the sun so the hot line stays visible
  const bankSpine = [D(1.08, hy - .06), D(.93, hy - .075), D(.8, hy - .04), D(.68, hy - .012), D(.58, hy + .03), D(.5, hy + .045), D(.42, hy + .035), D(.3, hy - .01), D(.16, hy - .04), D(-.08, hy - .05)];
  paintCloud(L.far, L.farRim, bankSpine, [[-M, H + M], [W + M, H + M]], {
    min: u * .05, max: u * .16, puff: .34, span: u * .2, off: u * .009,
    dark: '#E59BDD', mid: '#FFC4EA', lit: '#FFF0F8', leak: .25, keyA: 1, fillA: .2,
  }, R);

  const narrow = PORTRAIT;
  // left column, back mass (aerial perspective: lighter, bluer, softer light)
  const back = narrow
    ? [D(.62, 1.05), D(.55, .9), D(.48, .79), D(.34, .73), D(.18, .69), D(-.15, .66)]
    : [D(.5, 1.04), D(.47, .9), D(.5, .78), D(.44, .64), D(.46, .52), D(.38, .38), D(.27, .25), D(.13, .14), D(-.1, .08)];
  paintCloud(L.colB, L.colBRim, back, [[-M, back[back.length - 1][1]], [-M, H + M], [back[0][0], H + M]], {
    min: u * .07, max: u * .24, puff: .4, span: u * .45, off: u * .014,
    dark: '#C987E0', mid: '#F7B8EC', lit: '#FFE8F6', leak: .2, keyA: .9, fillA: .35,
  }, R);
  // mid mass, set at a different angle so the edges don't run parallel
  const mid = narrow
    ? [D(.42, 1.05), D(.3, .9), D(.12, .85), D(-.15, .83)]
    : [D(.43, 1.04), D(.41, .92), D(.36, .8), D(.37, .7), D(.29, .6), D(.21, .52), D(.08, .47), D(-.1, .44)];
  paintCloud(L.colB, L.colBRim, mid, [[-M, mid[mid.length - 1][1]], [-M, H + M], [mid[0][0], H + M]], {
    min: u * .06, max: u * .2, puff: .42, span: u * .35, off: u * .013,
    dark: '#B774D8', mid: '#EFA6E6', lit: '#FFE0F3', leak: .18, keyA: 1, fillA: .25,
  }, R);
  // front mass, darkest and crispest
  const front = narrow
    ? [D(.26, 1.05), D(.14, .94), D(-.15, .92)]
    : [D(.31, 1.04), D(.3, .93), D(.24, .85), D(.16, .8), D(.05, .77), D(-.1, .76)];
  paintCloud(L.colF, L.colFRim, front, [[-M, front[front.length - 1][1]], [-M, H + M], [front[0][0], H + M]], {
    min: u * .05, max: u * .16, puff: .45, span: u * .3, off: u * .012,
    dark: '#A45FCF', mid: '#E694DF', lit: '#FFD6EE', leak: .16, keyA: 1, fillA: .2,
  }, R);
}

/* ---------- 6. Mountains ---------- */
function ridgePts(seed, ySide, yCenter, rough, power = 1.7) {
  const R = mulberry32(seed), n = 512, pts = new Float32Array(n + 1);
  pts[0] = (R() - .5) * rough; pts[n] = (R() - .5) * rough;
  for (let step = n, amp = rough; step > 1; step >>= 1, amp *= .58)
    for (let i = step / 2; i < n; i += step) pts[i] = (pts[i - step / 2] + pts[i + step / 2]) / 2 + (R() - .62) * amp;
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = -M + t * (W + 2 * M), uu = x / W;
    const base = lerp(yCenter, ySide, Math.pow(Math.min(1, Math.abs(uu - .5) * 2), power));
    out.push([x, (base + pts[i]) * H]);
  }
  return out;
}
function paintRidge(g, pts, topCol, botCol, rimA, hazeA) {
  const p = new Path2D(); p.moveTo(pts[0][0], pts[0][1]);
  pts.forEach(([x, y]) => p.lineTo(x, y)); p.lineTo(W + M, H + M); p.lineTo(-M, H + M); p.closePath();
  const top = Math.min(...pts.map(q => q[1]));
  const gr = g.createLinearGradient(0, top, 0, H);
  okGradient(gr, [[0, topCol], [1, botCol]], 12);
  g.fillStyle = gr; g.fill(p);
  if (hazeA) { // valley mist catching the sun
    g.save(); g.clip(p);
    const hz = g.createLinearGradient(0, top, 0, top + H * .12);
    hz.addColorStop(0, `rgba(255,170,220,${hazeA})`); hz.addColorStop(1, 'rgba(255,170,220,0)');
    g.fillStyle = hz; g.fillRect(-M, top, W + 2 * M, H * .14); g.restore();
  }
  // rim light on the crest, strongest near the sun
  const rl = g.createRadialGradient(SUN.x, SUN.y, 0, SUN.x, SUN.y, W * .55);
  rl.addColorStop(0, `rgba(255,228,170,${rimA})`); rl.addColorStop(.45, `rgba(251,146,60,${rimA * .45})`); rl.addColorStop(1, 'rgba(217,70,239,0)');
  const crest = new Path2D(); crest.moveTo(pts[0][0], pts[0][1]); pts.forEach(([x, y]) => crest.lineTo(x, y));
  g.save(); g.clip(p); g.strokeStyle = rl; g.lineWidth = 2.2; g.lineJoin = 'round';
  g.globalCompositeOperation = 'screen'; g.stroke(crest); g.restore();
}
function buildMountains() {
  const hy = HY / H;
  // far ridge goes into the far layer (with the cloud sea), near ridge is the closest plane
  const far = ridgePts(41, hy + (PORTRAIT ? .01 : -.01), hy + .06, .14);
  paintRidge(L.far.g, far, '#B48AE8', '#8C63C9', .8, .25);
  L.near = makeLayer(LS);
  const near = ridgePts(7, hy + (PORTRAIT ? .04 : .03), hy + .14, .2, 1.5);
  paintRidge(L.near.g, near, '#8A4CC0', '#552685', .6, 0);
}

/* =====================================================================
   Build & render
   ===================================================================== */
function build() {
  const r = canvas.getBoundingClientRect();
  W = Math.round(r.width); H = Math.round(r.height);
  DPR = Math.min(window.devicePixelRatio || 1, DPR_CAP);
  LS = Math.min(DPR, 1.5);
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  geometry();
  buildSky(); buildNebula(); buildArc(); buildStars(); buildGiant(); buildBodies(); buildClouds(); buildMountains();
  canvas.classList.add('ready');
  if (CALM) frame(performance.now()); // calm: this one still frame is all there is
}

let PX = 0, PY = 0, TX = 0, TY = 0, lastPointer = -1e9;
const AMP = () => 30 * state.motion / 100;
function blit(ly, depth, dx = 0, alpha = 1, op = 'source-over') {
  const a = AMP();
  ctx.globalAlpha = alpha; ctx.globalCompositeOperation = op;
  ctx.drawImage(ly.c, -M + PX * depth * a + dx, -M + PY * depth * a * .55, W + 2 * M, H + 2 * M);
}

function drawGiant(x, y, r, t) {
  const key = norm(SUN.x - x, SUN.y - y);
  // atmosphere: cool scatter + warm sun-side glow
  ctx.globalCompositeOperation = 'screen';
  let ag = ctx.createRadialGradient(x + key[0] * r * .12, y + key[1] * r * .12, r * .96, x, y, r * 1.45);
  ag.addColorStop(0, 'rgba(253,186,116,.42)'); ag.addColorStop(.35, 'rgba(56,189,248,.12)'); ag.addColorStop(1, 'rgba(56,189,248,0)');
  ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(x, y, r * 1.5, 0, 7); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';

  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
  ctx.translate(x, y); ctx.rotate(-.3);
  const B = giant.bands, steps = 40;
  for (let i = 0; i < B.length; i++) {
    const b = B[i], cl = Math.cos(b.lat);
    ctx.beginPath();
    for (let k = 0; k <= steps; k++) {
      const xn = -1.05 + 2.1 * k / steps, lon = Math.asin(clamp(xn / Math.max(cl, .08), -1, 1));
      const yy = (b.y0 + (i ? b.amp * cl * Math.sin(lon * b.f * 2 + t * b.spd + b.ph) : 0)) * r;
      k ? ctx.lineTo(xn * r, yy) : ctx.moveTo(xn * r, i ? yy : -r * 1.3);
    }
    ctx.lineTo(r * 1.1, r * 1.3); ctx.lineTo(-r * 1.1, r * 1.3); ctx.closePath();
    ctx.fillStyle = b.c; ctx.fill();
    // fine streaks inside each band
    if (i) {
      ctx.globalAlpha = .16; ctx.strokeStyle = i % 2 ? '#FFFBEB' : '#0B1B4D'; ctx.lineWidth = Math.max(.6, r * .006);
      ctx.beginPath();
      for (let k = 0; k <= steps; k++) {
        const xn = -1.05 + 2.1 * k / steps, lon = Math.asin(clamp(xn / Math.max(cl, .08), -1, 1));
        const yy = (b.y0 + .018 + b.amp * .6 * cl * Math.sin(lon * b.f * 3 - t * b.spd * 1.4 + b.ph * 2)) * r;
        k ? ctx.lineTo(xn * r, yy) : ctx.moveTo(xn * r, yy);
      }
      ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  // drifting storm oval
  const sl = .36, slon = ((t * .025 + 2.4) % (Math.PI * 2)) - Math.PI;
  if (Math.abs(slon) < Math.PI / 2 - .05) {
    const sx = Math.cos(Math.asin(sl)) * Math.sin(slon) * r, sy = sl * r, sw = r * .16 * Math.cos(slon), sh = r * .07;
    ctx.save(); ctx.translate(sx, sy); ctx.scale(Math.max(sw, 1) / sh, 1);
    const og = ctx.createRadialGradient(0, 0, 0, 0, 0, sh);
    og.addColorStop(0, '#FB923C'); og.addColorStop(.45, '#FDBA74'); og.addColorStop(.75, '#FEF3C7'); og.addColorStop(1, 'rgba(254,243,199,0)');
    ctx.fillStyle = og; ctx.beginPath(); ctx.arc(0, 0, sh, 0, 7); ctx.fill(); ctx.restore();
  }
  ctx.rotate(.3); ctx.translate(-x, -y);
  shade(x, y, r, key, 1.02, 1.1, true);
  ctx.restore();
  rim(x, y, r, key, 1);
}
function shade(x, y, r, key, k, solid, isGiant) {
  // limb darkening
  let g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, 'rgba(150,60,170,0)'); g.addColorStop(.65, 'rgba(150,60,170,.08)'); g.addColorStop(.9, 'rgba(150,60,170,.25)'); g.addColorStop(1, 'rgba(150,60,170,.5)');
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  // sun-side bloom
  ctx.globalCompositeOperation = 'screen';
  g = ctx.createRadialGradient(x + key[0] * r * .9, y + key[1] * r * .9, 0, x + key[0] * r * .9, y + key[1] * r * .9, r * .95);
  g.addColorStop(0, 'rgba(253,230,138,.42)'); g.addColorStop(1, 'rgba(253,230,138,0)');
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  ctx.globalCompositeOperation = 'source-over';
  // terminator: a soft offset shadow disc gives a curved, believable crescent
  const sx = x - key[0] * r * k, sy = y - key[1] * r * k, R2 = r * (solid + .3);
  g = ctx.createRadialGradient(sx, sy, 0, sx, sy, R2);
  g.addColorStop(0, 'rgba(196,120,214,.78)'); g.addColorStop(solid / (solid + .3), 'rgba(205,130,220,.7)'); g.addColorStop(1, 'rgba(205,130,220,0)');
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  // faint magenta bounce from the nebula on the night limb
  ctx.globalCompositeOperation = 'screen';
  ctx.strokeStyle = `rgba(217,70,239,${isGiant ? .22 : .16})`; ctx.lineWidth = Math.max(1, r * .03);
  const a = Math.atan2(-key[1], -key[0]);
  ctx.beginPath(); ctx.arc(x, y, r - ctx.lineWidth / 2, a - .9, a + .9); ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
}
function rim(x, y, r, key, strength) {
  const a = Math.atan2(key[1], key[0]);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  [[1.45, .22], [1, .35], [.55, .5]].forEach(([span, al]) => {
    ctx.strokeStyle = `rgba(255,214,165,${al * strength})`; ctx.lineWidth = Math.max(1, r * .028);
    ctx.beginPath(); ctx.arc(x, y, r - ctx.lineWidth * .4, a - span, a + span); ctx.stroke();
  });
  ctx.globalCompositeOperation = 'source-over';
}
function drawSmall(b, x, y) {
  const r = b.rPx, key = norm(SUN.x - x, SUN.y - y);
  ctx.globalCompositeOperation = 'screen';
  const ag = ctx.createRadialGradient(x, y, r * .95, x, y, r * 1.6);
  ag.addColorStop(0, 'rgba(253,186,116,.3)'); ag.addColorStop(1, 'rgba(253,186,116,0)');
  ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(x, y, r * 1.6, 0, 7); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
  ctx.drawImage(b.sprite, x - r, y - r, 2 * r, 2 * r);
  shade(x, y, r, key, .98, 1.06, false);
  // airmass: bodies low in the sky sink into the warm haze
  const haze = sm(HY - H * .42, HY - H * .02, y) * .55;
  if (haze > .01) { ctx.fillStyle = `rgba(255,190,215,${haze})`; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); }
  ctx.restore();
  rim(x, y, r, key, 1 - haze * .5);
}

function frame(now) {
  const t = now / 1000, mo = state.motion / 100;
  // pointer easing + idle drift (a slow Lissajous so the scene never feels frozen)
  if (now - lastPointer > 3500 && !REDUCED) { TX = Math.sin(t * .11) * .35; TY = Math.sin(t * .07 + 1) * .25; }
  const ease = 1 - Math.pow(1 - .045, FK);
  PX += (TX - PX) * ease; PY += (TY - PY) * ease;
  if (alignT < 1) {
    alignT = Math.min(1, alignT + FK / 60 / (REDUCED ? .3 : 1.8));
    const e = alignT < .5 ? 4 * alignT ** 3 : 1 - Math.pow(-2 * alignT + 2, 3) / 2, to = ALIGN[alignIdx];
    alignCur.rot = lerp(alignFrom.rot, to.rot, e);
    alignCur.s = alignFrom.s.map((v, i) => lerp(v, to.s[i], e));
    alignCur.perp = alignFrom.perp.map((v, i) => lerp(v, to.perp[i], e));
  }
  const neb = state.nebula / 100, cl = state.clouds / 100, a = AMP();

  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low'; // was 'high': the layers are soft, and high quality is costly on every blit
  blit(L.sky, 0);
  if (neb > 0) {
    blit(L.neb, .1, 0, Math.min(1, neb * .9), 'source-over');
    if (neb > 1) blit(L.neb, .1, 0, (neb - 1) * .6, 'source-over');
  }

  // stars
  ctx.globalCompositeOperation = 'source-over';
  const tw = .45 + .45 * mo;
  for (const s of stars) {
    const sci = .5 + .5 * Math.sin(t * s.sc + s.ph) * Math.sin(t * s.sc * .61 + s.ph * 3.1);   // fast atmospheric shimmer
    let f = 1 - tw * (.55 * (1 - sci) + .25 * (.5 + .5 * Math.sin(t * s.sp + s.ph)));
    if (s.blink) f *= sm(-.35, .5, Math.sin(t * s.bs + s.ph * 2));                            // slow fade-out / fade-in
    f = Math.max(0, f);
    const al = s.a * f; if (al < .02) continue;
    const x = s.x + PX * s.d * a, y = s.y + PY * s.d * a * .55;
    if (s.r > .9) { ctx.globalAlpha = al * .5; ctx.globalCompositeOperation = 'lighter'; const gr = s.r * 4; ctx.drawImage(glowSprite, x - gr, y - gr, gr * 2, gr * 2); ctx.globalCompositeOperation = 'source-over'; }
    if (s.r > .65) { ctx.globalAlpha = al * .22; ctx.fillStyle = '#9C1C7A'; ctx.beginPath(); ctx.arc(x, y, s.r * 1.5, 0, 6.283); ctx.fill(); }
    ctx.globalAlpha = al; ctx.fillStyle = s.c;
    if (s.r < .9) ctx.fillRect(x - s.r, y - s.r, s.r * 2, s.r * 2);
    else { ctx.beginPath(); ctx.arc(x, y, s.r, 0, 6.283); ctx.fill(); }
    if (s.glint) {
      ctx.globalAlpha = al * .5; ctx.globalCompositeOperation = 'lighter';
      const gs = s.r * 4; ctx.drawImage(glowSprite, x - gs, y - gs, gs * 2, gs * 2);
      ctx.globalAlpha = al * .35; ctx.fillRect(x - s.r * 3.5, y - .25, s.r * 7, .5); ctx.fillRect(x - .25, y - s.r * 3.5, .5, s.r * 7);
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  ctx.globalAlpha = 1;

  // planets (far → near), the arc rides with the giant
  const gp = bodyPos(alignCur.s[0], 0), gdx = PX * .22 * a, gdy = PY * .22 * a * .55;
  if (neb > 0) {
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = Math.min(1, neb * .8);
    const S = arcSprite.size; ctx.drawImage(arcSprite.c, gp.x + gdx - S / 2, gp.y + gdy - S / 2, S, S);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  const order = smallBodies.map((b, i) => ({ b, i: i + 1 })).sort((p, q) => p.b.rPx - q.b.rPx);
  const drawn = order.filter(o => o.b.rPx < GR);
  drawn.forEach(({ b, i }) => {
    const p = bodyPos(alignCur.s[i], alignCur.perp[i]), dep = .16 + .1 * b.r;
    drawSmall(b, p.x + PX * dep * a, p.y + PY * dep * a * .55);
  });
  drawGiant(gp.x + gdx, gp.y + gdy, GR, t);

  // clouds & mountains (cloud bodies stay opaque for legibility; the slider drives their light)
  const drift = (ph, amt) => Math.sin(t * .045 + ph) * amt * mo;
  blit(L.far, .38, drift(0, 6));
  if (cl > 0) blit(L.farRim, .38, drift(0, 6), Math.min(1, cl), 'lighter');
  blit(L.colB, .58, drift(1.3, 8));
  if (cl > 0) blit(L.colBRim, .58, drift(1.3, 8), Math.min(1, cl), 'lighter');
  blit(L.colF, .72, drift(2.6, 10));
  if (cl > 0) blit(L.colFRim, .72, drift(2.6, 10), Math.min(1, cl), 'lighter');
  if (cl > 1) { blit(L.colBRim, .58, drift(1.3, 8), (cl - 1), 'lighter'); blit(L.colFRim, .72, drift(2.6, 10), (cl - 1), 'lighter'); blit(L.farRim, .38, drift(0, 6), (cl - 1), 'lighter'); }
  blit(L.near, .9);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}

let raf = 0;
let lastDraw = 0, costSum = 0, costN = 0;
function loop(now) {
  raf = requestAnimationFrame(loop);
  if (document.hidden || !W) return;
  const gap = document.hasFocus() ? FRAME_MS : FRAME_MS_IDLE;
  if (now - lastDraw < gap - 2) return;
  FK = Math.min(6, (now - (lastDraw || now - 16.7)) / 16.667); lastDraw = now;
  const t0 = performance.now();
  frame(now);
  // safety valve: judge the drawing cost over 60 frames; if it can't keep up, hold a still frame
  costSum += performance.now() - t0;
  if (++costN === 60) {
    if (costSum / 60 > 24 && !REDUCED) { cancelAnimationFrame(raf); if (opts.onSlow) opts.onSlow(); }
    costSum = 0; costN = 0;
  }
}

/* resize: rebuild only on meaningful changes (mobile URL bars nudge height constantly) */
let rt = 0, lastW = 0, lastH = 0;
function onResize() {
  clearTimeout(rt);
  rt = setTimeout(() => {
    const r = canvas.getBoundingClientRect();
    if (Math.abs(r.width - lastW) > 1 || Math.abs(r.height - lastH) > 120 || Math.min(window.devicePixelRatio || 1, DPR_CAP) !== DPR) {
      lastW = r.width; lastH = r.height; build();
    }
  }, 180);
}
addEventListener('resize', onResize);
const onPointer = e => { TX = e.clientX / innerWidth * 2 - 1; TY = e.clientY / innerHeight * 2 - 1; lastPointer = performance.now(); };
addEventListener('pointermove', onPointer, { passive: true });


/* go */
const r0 = canvas.getBoundingClientRect(); lastW = r0.width; lastH = r0.height;
let started = requestAnimationFrame(() => { build(); if (!CALM) raf = requestAnimationFrame(loop); });
return () => {
  cancelAnimationFrame(started); cancelAnimationFrame(raf); clearTimeout(rt);
  removeEventListener('resize', onResize); removeEventListener('pointermove', onPointer);
};
}
