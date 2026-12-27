import * as THREE from "three";
import type { Ride } from "./ride";
import { RIVER } from "./route";

const INK = "#1d2428";
const LONG: Record<string, [number, number]> = { scooter: [0.9, 2.2], motorcycle: [0.9, 2.2], auto: [1.5, 3], car: [1.8, 4.1], bus: [2.7, 11] };
const v = new THREE.Vector3();

/** The round map: always turned the way you're riding, with the road bending ahead as it really does. */
export function drawMap(c: HTMLCanvasElement, ride: Ride) {
  const px = c.width, g = c.getContext("2d")!, R = px / 2, k = px / 104, road = ride.road, { east, west, spots } = road.leg; // about 104 m across
  const cy = R + 18 * k, wide = 1.3; const Z = ride.rz, sg = ride.back ? -1 : 1; road.bend.from(Z); const me = ride.rx * 0.55;
  const P = (x: number, z: number): [number, number] => { road.bend.point(v.set((x - me) * wide, 0, z)); return [R + v.x * k * sg, cy + (v.z - Z) * k * sg]; };
  /** Moving things are kept in the rider's own sums; this puts them back on the street. */
  const Q = (x: number, z: number): [number, number] => ride.back ? P(-x, 2 * Z - (z - ride.z + Z)) : P(x, z);
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, px, px); g.save(); g.beginPath(); g.arc(R, R, R - px * 0.045, 0, 7); g.clip();
  g.fillStyle = "#6f8a5c"; g.fillRect(0, 0, px, px); g.translate(R, cy); g.rotate(ride.yaw * 0.8); g.translate(-R, -cy);
  const far = Z - 92, near = Z + (ride.back ? 92 : 52), zf = ride.z - 92, zn = ride.z + 52;
  /** A strip of street from x0 to x1, following the bend. */
  const band = (x0: number, x1: number, a: number, b: number, col: string) => { a = Math.min(a, near); b = Math.max(b, far); if (a <= b) return; const n = Math.max(1, Math.ceil((a - b) / 4)); g.fillStyle = col; g.beginPath(); for (let i = 0; i <= n; i++) g.lineTo(...P(x0, a + ((b - a) * i) / n)); for (let i = n; i >= 0; i--) g.lineTo(...P(x1, a + ((b - a) * i) / n)); g.closePath(); g.fill(); };
  for (const [a, b, o = 0] of east) band(12.6 + o, 34 + o, a, b, "#b9b3a6"); for (const [a, b, o = 0] of west) band(-34 - o, -10.9 - o, a, b, "#b9b3a6");
  band(-120, 120, RIVER.from, RIVER.to, "#5f93b5"); band(-6, 8.7, near, far, "#454c51");
  // Side roads show wherever the footpath breaks off
  for (const [runs, s] of [[east, 1], [west, -1]] as [typeof east, number][]) for (let i = 1; i < runs.length; i++) { const a = runs[i - 1][1], b = runs[i][0]; if (a - b < 60) band(s * 6, s * 70, a, b, "#454c51"); }
  for (const [a, b, o = 0] of west) { if (o) { band(-6 - o, -7.5, a, b, "#454c51"); band(-7.5, -6.1, a, b, "#8fae6a"); } band(-10.9 - o, -6 - o, a, b, "#d8cfbd"); } for (const [a, b, o = 0] of east) { if (o) { band(8.6, 8.7 + o, a, b, "#454c51"); band(6.2, 8.6, a, b, "#8fae6a"); } band(8.7 + o, 12.6 + o, a, b, "#d8cfbd"); }
  for (let z = Math.ceil(far / 6) * 6; z < near; z += 6) for (const x of [-1.8, 1.75]) band(x - 0.16, x + 0.16, z + 2.2, z, "#e9e6dc");
  for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) if (!ride.free && ride.FINISH > far && ride.FINISH < near) band(-6 + i, -5 + i, ride.FINISH - j * 1.3 + 1.3, ride.FINISH - j * 1.3, (i + j) % 2 ? "#fff" : INK);
  const h0 = road.bend.heading(Z), block = (m: { kind: string; x: number; z: number; yaw: number }, col: string, grow = 1) => { const [w, l] = LONG[m.kind], [x, y] = Q(m.x, m.z); g.save(); g.translate(x, y); g.rotate(road.bend.heading(ride.back ? 2 * Z - (m.z - ride.z + Z) : m.z) - h0 - m.yaw); g.fillStyle = col; g.strokeStyle = INK; g.lineWidth = px * 0.007; g.beginPath(); g.roundRect((-w * k * wide * grow) / 2, (-l * k * grow) / 2, w * k * wide * grow, l * k * grow, k * 0.5); g.fill(); g.stroke(); g.restore(); };
  for (const m of ride.traffic) if (m.z > zf && m.z < zn) block(m, m.kind === "auto" ? "#f5c01f" : m.kind === "bus" ? "#59b34c" : "#eef0f0", m.kind === "scooter" ? 1.25 : 1);
  for (const q of ride.glasses) if (!q.got && q.z > far && q.z < near) { g.fillStyle = "#ff8a1f"; g.strokeStyle = INK; g.lineWidth = px * 0.008; g.beginPath(); g.arc(...P(q.x, q.z), px * 0.026, 0, 7); g.fill(); g.stroke(); }
  for (const m of ride.rivals) if (m.z > zf && m.z < zn) block(m, "#3f8cff", 1.6);
  g.restore();
  // Places sit at their real spot, and wait on the rim until you get there
  g.font = `800 ${px * 0.068}px "Baloo 2",sans-serif`; g.textBaseline = "middle"; g.textAlign = "center";
  const next = (ride.back ? spots.slice().reverse().find(([, , z]) => z > Z + 4) ?? spots[0] : spots.find(([, , z]) => z < Z - 4) ?? spots[spots.length - 1]);
  for (const s of spots) { if (s !== next && Math.abs(s[2] - Z) > 100) continue; let [x, y] = P(s[1], s[2]); const dx = x - R, dy = y - R, d = Math.hypot(dx, dy), lim = R * 0.74; if (d > lim) { if (s !== next) continue; x = R + (dx / d) * lim; y = R + (dy / d) * lim; } g.fillStyle = "#e2231a"; g.strokeStyle = "#fff"; g.lineWidth = px * 0.012; g.beginPath(); g.arc(x, y, px * 0.045, 0, 7); g.fill(); g.stroke(); g.fillStyle = "#fff"; g.fillText(s[0][0], x, y + px * 0.006); }
  // You
  g.save(); g.translate(R + (ride.rx - me) * sg * wide * k, cy); g.rotate(-ride.lean * 0.5); g.beginPath(); g.moveTo(0, -px * 0.068); g.lineTo(px * 0.045, px * 0.05); g.lineTo(0, px * 0.024); g.lineTo(-px * 0.045, px * 0.05); g.closePath(); g.fillStyle = "#fff"; g.strokeStyle = "#e2231a"; g.lineWidth = px * 0.018; g.lineJoin = "round"; g.stroke(); g.fill(); g.restore();
  // The rim fills as you near the finish
  const done = ride.free ? 0 : Math.max(0, Math.min(1, (ride.START - ride.z) / ride.distance)), a0 = -Math.PI / 2; g.lineWidth = px * 0.05; g.strokeStyle = INK; g.beginPath(); g.arc(R, R, R - px * 0.03, 0, 7); g.stroke(); g.strokeStyle = "#ffcf24"; g.lineWidth = px * 0.026; g.beginPath(); g.arc(R, R, R - px * 0.03, a0, a0 + done * Math.PI * 2); g.stroke();
  return { name: next[0], metres: Math.max(0, Math.round((Math.abs(Z - next[2])) / 5) * 5) };
}
