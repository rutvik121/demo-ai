import { EAST, PLACES, WEST } from "./fcroad";
import { DISTANCE, type Ride } from "./ride";

const INK = "#1d2428", SPOTS: [string, number, number][] = [["Goodluck", -14, -10], ["Wadeshwar", 13, PLACES.wadeshwar], ["Roopali", 13, PLACES.roopali], ["Vaishali", 13, PLACES.vaishali], ["College gate", -12, PLACES.gate]];
const LONG: Record<string, [number, number]> = { scooter: [0.9, 2.2], motorcycle: [0.9, 2.2], auto: [1.5, 3], car: [1.8, 4.1], bus: [2.7, 11] };

/** The round map: always turned the way you're riding, with everything on the road around you. */
export function drawMap(c: HTMLCanvasElement, ride: Ride) {
  const px = c.width, g = c.getContext("2d")!, R = px / 2, k = px / 92; // about 92 m across
  const cy = R + 15 * k, X = (x: number) => R + (x - ride.x * 0.55) * k * 1.35, Y = (z: number) => cy + (z - ride.z) * k;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, px, px); g.save(); g.beginPath(); g.arc(R, R, R - px * 0.045, 0, 7); g.clip();
  g.fillStyle = "#6f8a5c"; g.fillRect(0, 0, px, px); g.translate(R, cy); g.rotate(ride.yaw * 0.8); g.translate(-R, -cy);
  const band = (x0: number, x1: number, z0: number, z1: number, col: string) => { g.fillStyle = col; g.fillRect(X(x0), Y(z0), X(x1) - X(x0), Y(z1) - Y(z0)); };
  const far = ride.z - 80, near = ride.z + 60;
  band(12.6, 40, near, far, "#b9b3a6"); if (near > -238) band(-40, -14, Math.min(near, 40), Math.max(far, -238), "#b9b3a6"); if (near > 0) band(-60, -6, near, 0, "#b9b3a6");
  band(-6, 8.7, near, far, "#454c51");
  // Side roads: Bhandarkar, BMCC, Paranjape, Shirole, and the college drive
  for (const [a, b, w] of [[9.5, -0.6, 0], [WEST[0][1], WEST[1][0], 0], [WEST[1][1], WEST[2][0], 0], [EAST[0][1], EAST[1][0], 1], [EAST[1][1], EAST[2][0], 1]] as [number, number, number][]) if (a > far && b < near) { if (w) band(8.7, 60, a, b, "#454c51"); else band(-60, -6, a, b, "#454c51"); }
  for (const [x0, x1, runs] of [[-10.9, -6, WEST], [8.7, 12.6, EAST]] as [number, number, [number, number][]][]) for (const [a, b] of runs) if (a > far && b < near) band(x0, x1, Math.min(a, near), Math.max(b, far), "#d8cfbd");
  g.fillStyle = "#e9e6dc"; for (let z = Math.ceil(far / 6) * 6; z < near; z += 6) for (const x of [-1.8, 1.75]) g.fillRect(X(x) - px * 0.004, Y(z), px * 0.008, 2.2 * k);
  const fin = Y(PLACES.gate + 11); for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? "#fff" : INK; g.fillRect(X(-6 + i), fin + j * k * 1.3, k * 1.36, k * 1.32); }
  const block = (m: { kind: string; x: number; z: number; yaw: number }, col: string, grow = 1) => { const [w, l] = LONG[m.kind]; g.save(); g.translate(X(m.x), Y(m.z)); g.rotate(-m.yaw); g.fillStyle = col; g.strokeStyle = INK; g.lineWidth = px * 0.007; g.beginPath(); g.roundRect((-w * k * 1.35 * grow) / 2, (-l * k * grow) / 2, w * k * 1.35 * grow, l * k * grow, k * 0.5); g.fill(); g.stroke(); g.restore(); };
  for (const m of ride.traffic) if (m.z > far && m.z < near) block(m, m.kind === "auto" ? "#f5c01f" : m.kind === "bus" ? "#59b34c" : "#eef0f0", m.kind === "scooter" ? 1.25 : 1);
  for (const q of ride.glasses) if (!q.got && q.z > far && q.z < near) { g.fillStyle = "#ff8a1f"; g.strokeStyle = INK; g.lineWidth = px * 0.008; g.beginPath(); g.arc(X(q.x), Y(q.z), px * 0.026, 0, 7); g.fill(); g.stroke(); }
  for (const m of ride.rivals) if (m.z > far && m.z < near) block(m, "#3f8cff", 1.6);
  g.restore();
  // Places sit at their real spot, and wait on the rim until you get there
  g.font = `800 ${px * 0.068}px "Baloo 2",sans-serif`; g.textBaseline = "middle"; g.textAlign = "center";
  const next = SPOTS.find(([, , z]) => z < ride.z - 4) ?? SPOTS[4];
  for (const s of SPOTS) { let x = X(s[1]), y = Y(s[2]); const dx = x - R, dy = y - R, d = Math.hypot(dx, dy), lim = R * 0.74; if (d > lim) { if (s !== next) continue; x = R + (dx / d) * lim; y = R + (dy / d) * lim; } g.fillStyle = "#e2231a"; g.strokeStyle = "#fff"; g.lineWidth = px * 0.012; g.beginPath(); g.arc(x, y, px * 0.045, 0, 7); g.fill(); g.stroke(); g.fillStyle = "#fff"; g.fillText(s[0][0], x, y + px * 0.006); }
  // You
  g.save(); g.translate(X(ride.x), cy); g.rotate(-ride.lean * 0.5); g.beginPath(); g.moveTo(0, -px * 0.068); g.lineTo(px * 0.045, px * 0.05); g.lineTo(0, px * 0.024); g.lineTo(-px * 0.045, px * 0.05); g.closePath(); g.fillStyle = "#fff"; g.strokeStyle = "#e2231a"; g.lineWidth = px * 0.018; g.lineJoin = "round"; g.stroke(); g.fill(); g.restore();
  // The rim fills as you near the finish
  const done = Math.max(0, Math.min(1, (1.5 - ride.z) / DISTANCE)), a0 = -Math.PI / 2; g.lineWidth = px * 0.05; g.strokeStyle = INK; g.beginPath(); g.arc(R, R, R - px * 0.03, 0, 7); g.stroke(); g.strokeStyle = "#ffcf24"; g.lineWidth = px * 0.026; g.beginPath(); g.arc(R, R, R - px * 0.03, a0, a0 + done * Math.PI * 2); g.stroke();
  return { name: next[0], metres: Math.max(0, Math.round((ride.z - next[2]) / 5) * 5) };
}
