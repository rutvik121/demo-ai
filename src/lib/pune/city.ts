// The streets around Swargate, in metres. x runs east, z runs south, and Jedhe Chowk is 0,0.
// This layout is a sketch from general knowledge, not survey data. Replace ROADS and AREAS
// with OpenStreetMap ways (same shape) for an accurate map.

export type Road = { name: string; w: number; pts: [number, number][]; main?: boolean };
export type Lot = { x: number; z: number; a: number; w: number; d: number; h: number; seed: number };
export type Area = { kind: "park" | "stadium" | "stand"; x: number; z: number; w: number; d: number; a: number };

export const ROADS: Road[] = [
  { name: "Satara Road", w: 20, main: true, pts: [[0, 0], [14, 180], [18, 340], [8, 600], [-30, 900]] },
  { name: "Shivaji Road", w: 14, main: true, pts: [[0, 0], [-16, -190], [-12, -420], [6, -640], [20, -880]] },
  { name: "Tilak Road", w: 16, main: true, pts: [[0, 0], [-120, -84], [-350, -190], [-590, -320], [-840, -440]] },
  { name: "Shankarsheth Road", w: 20, main: true, pts: [[0, 0], [170, -34], [390, -86], [650, -160], [900, -200]] },
  { name: "Saras Baug Road", w: 13, main: true, pts: [[0, 0], [-150, 62], [-340, 92], [-600, 60], [-860, 70]] },
  { name: "Mukund Nagar", w: 10, pts: [[18, 340], [200, 316], [420, 306], [660, 330]] },
  { name: "Parvati foot road", w: 10, pts: [[18, 340], [-150, 372], [-340, 330], [-520, 250], [-600, 60]] },
  { name: "", w: 9, pts: [[-350, -190], [-362, -50], [-340, 92]] },
  { name: "", w: 9, pts: [[-12, -420], [-190, -400], [-350, -190]] },
  { name: "", w: 9, pts: [[-12, -420], [190, -390], [390, -86]] },
  { name: "", w: 9, pts: [[390, -86], [404, 110], [420, 306]] },
  { name: "", w: 9, pts: [[650, -160], [668, 90], [660, 330]] },
  { name: "", w: 8, pts: [[170, -34], [196, 150], [200, 316]] },
  { name: "", w: 9, pts: [[420, 306], [300, 520], [8, 600]] },
  { name: "", w: 9, pts: [[-590, -320], [-610, -120], [-600, 60]] },
];

export const AREAS: Area[] = [
  { kind: "park", x: -470, z: 160, w: 190, d: 120, a: 0.02 },
  { kind: "stadium", x: -176, z: -26, w: 150, d: 96, a: 0.42 },
  { kind: "stand", x: 92, z: 62, w: 92, d: 96, a: 0.05 },
];

/** The race: up Satara Road, right at Jedhe Chowk, out along Shankarsheth Road and back through Mukund Nagar. */
export const CIRCUIT: [number, number][] = [
  [17.5, 300], [14, 180], [5, 62], [18, 12], [62, -12], [170, -34], [280, -60], [368, -80], [388, -66], [393, -30], [404, 110], [413, 220], [416, 288], [402, 304],
  [330, 310], [200, 316], [110, 327], [38, 337], [20, 326],
];


export const SIZE = 2000; // metres covered by the ground field
export const FIELD = 1000; // cells across it
export const WALK = 4.4; // footpath width

export const rand = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export type Seg = { ax: number; az: number; bx: number; bz: number; r: number; road: number };
export const SEGS: Seg[] = ROADS.flatMap((r, i) =>
  r.pts.slice(1).map((b, k) => ({ ax: r.pts[k][0], az: r.pts[k][1], bx: b[0], bz: b[1], r: r.w / 2, road: i })));

/** Metres outside the nearest kerb. Negative on the road. */
export function kerb(x: number, z: number) {
  let best = 1e9;
  for (const s of SEGS) {
    const dx = s.bx - s.ax, dz = s.bz - s.az;
    const t = Math.min(1, Math.max(0, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(x - s.ax - dx * t, z - s.az - dz * t) - s.r;
    if (d < best) best = d;
  }
  // Jedhe Chowk is a wide open junction
  return Math.min(best, Math.hypot(x, z) - 25);
}

export function inArea(a: Area, x: number, z: number, pad = 0) {
  const c = Math.cos(a.a), s = Math.sin(a.a);
  const u = (x - a.x) * c + (z - a.z) * s, v = -(x - a.x) * s + (z - a.z) * c;
  return Math.abs(u) < a.w / 2 + pad && Math.abs(v) < a.d / 2 + pad;
}

/** r: kerb distance, g: park, b: distance to the middle of the road, a: main road. */
export function groundField() {
  const data = new Uint8Array(FIELD * FIELD * 4);
  for (let j = 0; j < FIELD; j++) for (let i = 0; i < FIELD; i++) {
    const x = ((i + 0.5) / FIELD - 0.5) * SIZE, z = ((j + 0.5) / FIELD - 0.5) * SIZE;
    const k = kerb(x, z);
    const o = (j * FIELD + i) * 4;
    data[o] = Math.min(255, Math.max(0, 128 + k * 8));
    data[o + 1] = AREAS.some((a) => a.kind !== "stand" && inArea(a, x, z, -1)) ? 255 : 0;
    data[o + 2] = AREAS.some((a) => a.kind === "stand" && inArea(a, x, z)) ? 255 : 0;
    data[o + 3] = 255;
  }
  return data;
}

/** Buildings shoulder to shoulder along every road, with a second row behind. */
export function lots(): Lot[] {
  const out: Lot[] = [];
  const cell = new Map<string, Lot[]>();
  const key = (x: number, z: number) => `${Math.floor(x / 30)},${Math.floor(z / 30)}`;
  const clash = (l: Lot) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
      for (const o of cell.get(key(l.x + i * 30, l.z + j * 30)) ?? []) if (overlap(l, o)) return true;
    return false;
  };
  let seed = 1;
  for (const row of [0, 1]) for (const s of SEGS) {
    const len = Math.hypot(s.bx - s.ax, s.bz - s.az);
    const ux = (s.bx - s.ax) / len, uz = (s.bz - s.az) / len;
    for (const side of [1, -1]) {
      let t = 4;
      while (t < len - 4) {
        seed++;
        const w = 8 + rand(seed) * 12, d = row ? 13 + rand(seed + 0.4) * 8 : 11 + rand(seed + 0.4) * 5;
        const off = s.r + WALK + d / 2 + (row ? 19 : 0);
        const x = s.ax + ux * (t + w / 2) - uz * off * side, z = s.az + uz * (t + w / 2) + ux * off * side;
        // local +z looks at the road
        const a = Math.atan2(uz * side, -ux * side);
        const tall = ROADS[s.road].main ? 1 : 0.7;
        const h = 3.4 * Math.round((row ? 3 : 2) + rand(seed + 0.7) * (row ? 5 : 4.4) * tall) + 1;
        const lot = { x, z, a, w: w - 0.25, d, h, seed };
        const free = corners(lot, 0).every(([px, pz]) => kerb(px, pz) > WALK - 0.4 && !AREAS.some((q) => inArea(q, px, pz, 3)));
        if (free && !clash(lot)) {
          out.push(lot);
          const k = key(x, z);
          cell.set(k, [...(cell.get(k) ?? []), lot]);
          t += w;
        } else t += 3;
      }
    }
  }
  return out;
}

function corners(l: Lot, pad: number): [number, number][] {
  const c = Math.cos(l.a), s = Math.sin(l.a);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1]].map(([u, v]) => {
    const x = u * (l.w / 2 + pad), z = v * (l.d / 2 + pad);
    return [l.x + x * c + z * s, l.z - x * s + z * c];
  });
}

function overlap(a: Lot, b: Lot) {
  const pa = corners(a, -0.1).slice(0, 4), pb = corners(b, -0.1).slice(0, 4);
  for (const l of [a, b]) for (const t of [l.a, l.a + Math.PI / 2]) {
    const x = Math.cos(t), z = -Math.sin(t);
    const pr = (p: [number, number][]) => p.map(([u, v]) => u * x + v * z);
    const A = pr(pa), B = pr(pb);
    if (Math.max(...A) < Math.min(...B) || Math.max(...B) < Math.min(...A)) return false;
  }
  return true;
}

export type Track = { p: [number, number][]; len: number; step: number };
/** The circuit as evenly spaced points, rounded through the corners. */
export function track(): Track {
  const n = CIRCUIT.length, raw: [number, number][] = [];
  const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => CIRCUIT[(i + k + n) % n]);
    for (let k = 0; k < 60; k++) raw.push([cr(a[0], b[0], c[0], d[0], k / 60), cr(a[1], b[1], c[1], d[1], k / 60)]);
  }
  const step = 2, p: [number, number][] = [raw[0]];
  let carry = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i], b = raw[(i + 1) % raw.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let t = step - carry;
    for (; t <= l; t += step) p.push([a[0] + ((b[0] - a[0]) * t) / l, a[1] + ((b[1] - a[1]) * t) / l]);
    carry = l - (t - step);
  }
  return { p, len: p.length * step, step };
}
