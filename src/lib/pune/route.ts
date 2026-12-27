// The real line of the road, Swargate to Shivajinagar, in metres east and north of a point in Deccan.
// Measured by eye off the map, so good to a few metres. z = 0 is Cafe Goodluck; ahead is -z, as in the scene.
const A: [number, number][] = [[1560, -1840], [1604, -1690], [1628, -1595], [1651, -1500], [1666, -1432], [1652, -1374], [1592, -1300], [1476, -1172], [1335, -1025], [1182, -893], [1006, -752], [818, -606], [665, -492], [442, -347], [376, -304], [307, -252], [220, -196], [168, -156], [146, -118], [128, -72], [105, -34], [20, 72], [-3, 112], [-17, 165], [-34, 241], [-61, 320]];
const HEAD = -2.4 * Math.PI / 180, G: [number, number] = [-92, 414];
const B: [number, number][] = [[-119, 1194], [-108, 1300], [-72, 1408], [-20, 1510], [38, 1612], [92, 1712], [158, 1826], [205, 1900], [226, 1930], [250, 1944], [282, 1946], [330, 1938], [549, 1884], [760, 1826], [982, 1763], [1085, 1733], [1180, 1705], [1330, 1660]];
export interface Stop { name: string; mr: string; x: number; z: number }

export const LEN = 720; // the straight part, Goodluck past the college gate
// Swargate to Pune Station: Shankar Sheth Road to Seven Loves Chowk, up Nehru Road, right at the old highway, left past Sassoon
const C: [number, number][] = [[1444, -1380], [1530, -1396], [1625, -1414], [1700, -1431], [1792, -1437], [1917, -1448], [2014, -1470], [2139, -1494], [2237, -1503], [2348, -1500], [2459, -1480], [2542, -1442], [2654, -1386], [2738, -1354], [2782, -1334], [2803, -1310], [2806, -1270], [2799, -1210], [2779, -1112], [2764, -960], [2759, -848], [2743, -709], [2727, -570], [2719, -459], [2729, -348], [2753, -250], [2770, -165], [2768, -59], [2771, 107], [2764, 219], [2750, 330], [2733, 455], [2726, 594], [2719, 680], [2696, 738], [2664, 786], [2648, 850], [2641, 1048], [2643, 1190], [2649, 1246], [2668, 1281], [2700, 1286], [2752, 1262], [2839, 1220], [2896, 1192], [2932, 1184], [2972, 1194], [3022, 1222], [3076, 1285], [3131, 1368], [3187, 1465], [3232, 1555], [3262, 1602], [3302, 1630], [3370, 1628], [3470, 1604]];

let zero = 0, N = 0, head = new Float64Array(0), px = head, pn = head;
export let START_Z = 0, END_Z = 0;
/** The bridge deck over the Mutha: where it starts and ends. Rides without a river keep it out of reach. */
export const RIVER = { from: 0, to: 0 };
/** Even points a metre apart along a smooth curve, with z = 0 at the given spot, headings smoothed so nothing kinks. */
function lay(all: [number, number][], home: [number, number]) {
  const line: [number, number][] = [], fine: [number, number][] = [];
  // Centripetal Catmull-Rom through the points, then evened out
  for (let i = 0; i < all.length - 1; i++) {
    const p = [all[Math.max(0, i - 1)], all[i], all[i + 1], all[Math.min(all.length - 1, i + 2)]], t = [0]; for (let k = 1; k < 4; k++) t.push(t[k - 1] + Math.max(1e-3, Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]) ** 0.5));
    for (let q = 0; q < 24; q++) { const u = t[1] + (q / 24) * (t[2] - t[1]), v = [0, 1].map((c) => { const L = (a: number, b: number, ta: number, tb: number) => ((tb - u) * a + (u - ta) * b) / (tb - ta || 1), a1 = L(p[0][c], p[1][c], t[0], t[1]), a2 = L(p[1][c], p[2][c], t[1], t[2]), a3 = L(p[2][c], p[3][c], t[2], t[3]), b1 = L(a1, a2, t[0], t[2]), b2 = L(a2, a3, t[1], t[3]); return L(b1, b2, t[1], t[2]); }); fine.push(v as [number, number]); }
  }
  let left = 0; for (let i = 1; i < fine.length; i++) { const [ax, ay] = fine[i - 1], [bx, by] = fine[i], d = Math.hypot(bx - ax, by - ay); let s = left; while (s < d) { line.push([ax + (bx - ax) * s / d, ay + (by - ay) * s / d]); s += 1; } left = s - d; }
  let best = 1e9; line.forEach((p, i) => { const d = Math.hypot(p[0] - home[0], p[1] - home[1]); if (d < best) { best = d; zero = i; } });
  N = line.length; head = new Float64Array(N); const raw = new Float64Array(N);
  for (let i = 0; i < N; i++) { const a = line[Math.max(0, i - 1)], b = line[Math.min(N - 1, i + 1)]; raw[i] = Math.atan2(b[0] - a[0], b[1] - a[1]); if (i) { while (raw[i] - raw[i - 1] > Math.PI) raw[i] -= 2 * Math.PI; while (raw[i] - raw[i - 1] < -Math.PI) raw[i] += 2 * Math.PI; } }
  const W = 14; for (let i = 0; i < N; i++) { let s = 0, w = 0; for (let k = -W; k <= W; k++) { const q = 1 - Math.abs(k) / (W + 1), j = Math.max(0, Math.min(N - 1, i + k)); s += raw[j] * q; w += q; } head[i] = s / w; }
  // Walk the smoothed headings, so place and direction always agree
  px = new Float64Array(N); pn = new Float64Array(N); px[0] = line[0][0]; pn[0] = line[0][1]; for (let i = 1; i < N; i++) { const h = (head[i] + head[i - 1]) / 2; px[i] = px[i - 1] + Math.sin(h); pn[i] = pn[i - 1] + Math.cos(h); }
  START_Z = zero; END_Z = zero - (N - 1);
}
let on = "";
/** Pick which road everything is laid along. */
export function take(road: "main" | "station") {
  if (road === on) return; on = road;
  if (road === "station") { lay(C, [1722, -1434]); RIVER.from = 1e6; RIVER.to = 1e6 - 1; return; }
  const mid: [number, number][] = []; for (let s = 14; s <= LEN + 10; s += 12) mid.push([G[0] + Math.sin(HEAD) * s, G[1] + Math.cos(HEAD) * s]);
  lay([...A, ...mid, ...B], G); RIVER.from = project(105, -34).z; RIVER.to = project(20, 72).z;
}
const clampI = (i: number) => Math.max(0, Math.min(N - 1.001, i));

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function height(z: number) { const c = (RIVER.from + RIVER.to) / 2, h = Math.abs(RIVER.from - RIVER.to) / 2; return 2.1 * (1 - smooth(h * 0.45, h + 55, Math.abs(z - c))); }

/** Place, heading and height at z. */
export function at(z: number) { const i = clampI(zero - z), k = Math.floor(i), f = i - k; return { e: px[k] + (px[k + 1] - px[k]) * f, n: pn[k] + (pn[k + 1] - pn[k]) * f, h: head[k] + (head[k + 1] - head[k]) * f, y: height(z) }; }
/** How hard the road turns at z: positive to the right, one over the radius. */
export function turn(z: number) { return (at(z - 4).h - at(z + 4).h) / 8; }

/** Nearest z and sideways offset for a spot on the map. */
export function project(e: number, n: number) { let best = 1e18, k = 0; for (let i = 0; i < N; i++) { const d = (px[i] - e) ** 2 + (pn[i] - n) ** 2; if (d < best) { best = d; k = i; } } const h = head[k]; return { z: zero - k, x: (e - px[k]) * Math.cos(h) - (n - pn[k]) * Math.sin(h) }; }
export const spot = (lat: number, lng: number) => project((lng - 73.8425) * 105560, (lat - 18.5135) * 110690);
take("main");
