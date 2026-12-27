import * as THREE from "three";
import { ball, paint } from "./models";

// People, about 1.7 m tall, facing +z. Each is one mesh, posed by where its joints sit.
type V3 = [number, number, number];
type Geo = THREE.BufferGeometry;
export type Pose = "walk" | "stand" | "chat" | "phone" | "sit" | "chai" | "ride" | "pillion";
const R = (n: number) => { const s = Math.sin(n * 91.7 + 47.3) * 43758.5453; return s - Math.floor(s); };

/** A limb with rounded ends, thicker at one end than the other. */
export function limb(a: V3, b: V3, r: number, r2 = r): Geo {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B), p: THREE.Vector2[] = [];
  for (let i = 0; i <= 3; i++) { const t = (i / 3) * Math.PI / 2; p.push(new THREE.Vector2(Math.max(0.0001, Math.sin(t) * r), -Math.cos(t) * r)); }
  p.push(new THREE.Vector2(r * 0.55 + r2 * 0.5, L * 0.45));
  for (let i = 3; i >= 0; i--) { const t = (i / 3) * Math.PI / 2; p.push(new THREE.Vector2(Math.max(0.0001, Math.sin(t) * r2), L + Math.cos(t) * r2)); }
  return new THREE.LatheGeometry(p, 10).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize())).translate(...a);
}
/** Stacked ovals: height, half width, half depth, forward shift. */
function trunk(rows: [number, number, number, number][], y0: number, z0: number, lean: number): Geo {
  const n = 18, pos: number[] = [], idx: number[] = [];
  const c = rows.map((r) => new THREE.Vector4(...r)), out: THREE.Vector4[] = [];
  for (let i = 0; i < c.length - 1; i++) for (let k = 0; k < 4; k++) { const t = k / 4, s = t * t * (3 - 2 * t); out.push(new THREE.Vector4(c[i].x + (c[i + 1].x - c[i].x) * t, c[i].y + (c[i + 1].y - c[i].y) * s, c[i].z + (c[i + 1].z - c[i].z) * s, c[i].w + (c[i + 1].w - c[i].w) * s)); }
  out.push(c[c.length - 1]);
  out.forEach((r) => { for (let k = 0; k <= n; k++) { const t = (k / n) * 6.2832, cs = Math.cos(t), sn = Math.sin(t); pos.push(Math.sign(cs) * Math.abs(cs) ** 0.86 * r.y, y0 + r.x, z0 + r.w + sn * r.z + r.x * lean); } });
  for (let i = 0; i < out.length - 1; i++) for (let k = 0; k < n; k++) { const a = i * (n + 1) + k, b = a + n + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function human(o: { top: string; legs: string; pose: Pose; v?: number; z?: number; her?: boolean; bare?: boolean }): Geo[] {
  const v = o.v ?? 0, her = !!o.her, z = o.z ?? 0, P = o.pose, skin = ["#8d5f42", "#a87550", "#74492f", "#b98660"][Math.floor(R(v + 1) * 4)], hair = "#15100e";
  const seated = P === "sit" || P === "ride" || P === "pillion", hip = seated ? (P === "sit" ? 0.9 : 0.93) : 0.92, lean = P === "ride" ? 0.12 : P === "sit" ? 0.05 : 0.0, w = her ? 0.9 : 1;
  const kurta = her && v % 3 !== 1 && !seated, k: Geo[] = [], T = o.top;
  // Shirt or kurta
  const rows: [number, number, number, number][] = [[-0.08, 0.158 * (her ? 1.0 : 1.0), 0.115, 0], [0.04, 0.158, 0.112, 0], [0.2, her ? 0.122 : 0.15, 0.1, 0.004], [0.38, 0.168 * w, 0.118, her ? 0.014 : 0.004], [0.49, 0.178 * w, 0.1, 0], [0.545, 0.125, 0.075, -0.004], [0.585, 0.055, 0.052, 0]];
  if (kurta) rows.unshift([-0.42, 0.21, 0.165, 0], [-0.2, 0.185, 0.135, 0]);
  k.push(paint(trunk(rows, hip, z, lean), T));
  const at = (x: number, y: number, f: number): V3 => [x, hip + y, z + f + y * lean];
  k.push(paint(limb(at(0, 0.54, 0), at(0, 0.66, 0.012), 0.048, 0.045), skin));
  // Head, with enough of a face to read at a few metres
  const hy = 0.755, [, Y, Z] = at(0, hy, 0.012);
  k.push(paint(ball(0.098, 0, Y, Z, 0.86, 1.16, 1), skin), paint(ball(0.06, 0, Y - 0.062, Z + 0.024, 0.95, 0.75, 1), skin), paint(ball(0.017, 0, Y - 0.012, Z + 0.1, 0.8, 1.3, 1), skin));
  for (const s of [-1, 1]) k.push(paint(ball(0.02, s * 0.084, Y - 0.005, Z, 0.5, 1.2, 0.9), skin), paint(ball(0.0125, s * 0.034, Y + 0.018, Z + 0.085, 1.3, 0.7, 0.6), "#1a1210", 0, 0.6), paint(ball(0.02, s * 0.036, Y + 0.044, Z + 0.083, 1.2, 0.24, 0.5), hair));
  k.push(paint(ball(0.02, 0, Y - 0.058, Z + 0.083, 1.15, 0.3, 0.4), "#6e332c"));
  if (P === "ride" && !o.bare) k.push(paint(ball(0.142, 0, Y + 0.025, Z - 0.008, 0.95, 1.02, 1.1), ["#17191d", "#b7bcc2", "#8a1b22"][v % 3], 0, 0.55), paint(ball(0.13, 0, Y + 0.012, Z + 0.03, 0.93, 0.6, 1.02), "#0c0f12", 0, 1));
  else {
    k.push(paint(ball(0.108, 0, Y + 0.034, Z - 0.02, 0.9, 1.05, 1.02), hair));
    if (her) k.push(...(v % 4 === 1 ? [paint(limb([0, Y + 0.02, Z - 0.1], [0, Y - 0.3, Z - 0.15], 0.042, 0.022), hair)] : [paint(limb([0, Y - 0.0, Z - 0.055], [0, Y - 0.27, Z - 0.09], 0.092, 0.062).translate(0, 0, 0), hair), paint(limb([-0.075, Y, Z - 0.02], [-0.095, Y - 0.2, Z - 0.02], 0.032, 0.018), hair), paint(limb([0.075, Y, Z - 0.02], [0.095, Y - 0.2, Z - 0.02], 0.032, 0.018), hair)]));
    else if (v % 3 === 0) k.push(paint(ball(0.07, 0, Y - 0.066, Z + 0.022, 0.98, 0.72, 1.02), hair));
    if (v % 5 === 2) for (const s of [-1, 1]) k.push(paint(new THREE.TorusGeometry(0.023, 0.0035, 5, 14).translate(s * 0.034, Y + 0.018, Z + 0.1), "#111", 0, 0.5));
  }
  // Legs
  const sw = P === "walk" ? 0.17 + R(v) * 0.06 : 0.03, shoe = ["#ece8df", "#231d1a", "#7a4a2c", "#c9cdd2"][v % 4], ft = kurta ? 0.75 : 1;
  for (const s of [-1, 1]) {
    const h = at(s * 0.085, -0.02, 0); let kn: V3, an: V3;
    if (P === "sit") { kn = [s * 0.1, hip - 0.06, z + 0.42]; an = [s * 0.1 + (R(v + s) - 0.5) * 0.08, hip - 0.46, z + 0.46 + (R(v + s) - 0.5) * 0.12]; }
    else if (P === "ride") { kn = [s * 0.17, hip - 0.1, z + 0.4]; an = [s * 0.15, 0.43, z + 0.3]; }
    else if (P === "pillion") { kn = [s * 0.21, hip - 0.12, z + 0.36]; an = [s * 0.19, 0.42, z + 0.12]; }
    else { const f = s * sw; kn = [s * 0.092, 0.5, f * 0.55 + (P === "walk" ? 0.05 : 0.01)]; an = [s * (P === "walk" ? 0.08 : 0.11), 0.085 + (f < 0 && P === "walk" ? 0.05 : 0), f - (f < 0 ? 0.05 : 0)]; }
    k.push(paint(limb(h, kn, 0.088 * ft, 0.062 * ft), o.legs), paint(limb(kn, an, 0.061 * ft, 0.05 * ft), o.legs), paint(ball(0.05, an[0], an[1] - 0.035, an[2] + 0.045, 0.82, 0.72, 1.95), shoe));
    // Arms
    const sh = at(s * 0.182 * w, 0.475, 0); let el: V3, ha: V3;
    const b = s > 0 ? 1 : 0;
    if (P === "ride") { el = [s * 0.25, hip + 0.24, z + 0.2]; ha = [s * 0.28, 1.09, z + 0.36]; }
    else if (P === "pillion") { el = at(s * 0.25, 0.22, 0.08); ha = at(s * 0.13, 0.13, 0.27); }
    else if (P === "phone") { el = at(s * 0.21, 0.2, 0.05); ha = b ? at(0.05, 0.36, 0.27) : at(-0.02, 0.3, 0.25); }
    else if (P === "chai") { el = at(s * 0.23, 0.21, 0.02); ha = b ? at(0.12, 0.44, 0.24) : at(-0.2, 0.0, 0.08); }
    else if (P === "chat") { const g = R(v + s * 3); el = at(s * 0.24, 0.21, 0.01); ha = g > 0.62 ? at(s * 0.2, 0.33, 0.27) : g > 0.3 ? at(s * 0.06, 0.2, 0.17) : at(s * 0.23, -0.03, 0.05); }
    else if (P === "sit") { el = at(s * 0.23, 0.2, 0.05); ha = at(s * 0.1, 0.02 + 0.06 * R(v), 0.3); }
    else { const f = P === "walk" ? -s * 0.17 : 0.02; el = at(s * 0.225, 0.2, f * 0.45); ha = at(s * 0.215, -0.04, f + 0.07); }
    const mid: V3 = [(sh[0] + el[0]) / 2, (sh[1] + el[1]) / 2, (sh[2] + el[2]) / 2], full = v % 3 === 1;
    k.push(paint(limb(sh, full ? el : [mid[0] * 0.5 + el[0] * 0.5, mid[1] * 0.5 + el[1] * 0.5, mid[2] * 0.5 + el[2] * 0.5], 0.054 * w, 0.046 * w), T), paint(limb(mid, el, 0.036, 0.033), skin), paint(limb(el, ha, full ? 0.042 : 0.034, full ? 0.035 : 0.026), full ? T : skin), paint(ball(0.036, ha[0], ha[1], ha[2], 0.8, 1.15, 0.9), skin));
    if (P === "phone" && b) k.push(paint(new THREE.BoxGeometry(0.075, 0.15, 0.01).rotateX(-0.7).translate(ha[0] - 0.03, ha[1] + 0.05, ha[2] + 0.02), "#0c0d10", 0, 0.9));
    if (P === "chai" && b) k.push(paint(new THREE.CylinderGeometry(0.03, 0.023, 0.075, 12).translate(ha[0], ha[1] + 0.05, ha[2] + 0.02), "#c0793c", 0, 0.4));
  }
  if (!seated && v % 4 === 0) k.push(paint(new THREE.CapsuleGeometry(0.125, 0.2, 6, 14).scale(1.05, 1, 0.62).translate(0, hip + 0.29, z - 0.18), ["#23344f", "#7a2320", "#3a3a3c"][v % 3]));
  if (her && v % 6 === 3 && !seated) k.push(paint(new THREE.CapsuleGeometry(0.075, 0.09, 5, 12).scale(1.2, 1, 0.5).translate(-0.24, hip - 0.02, z), "#7a4327"), paint(limb(at(-0.23, 0.05, 0), at(0.12, 0.5, 0.05), 0.009), "#4a2a18"));
  if (kurta && v % 4 !== 1) k.push(paint(trunk([[0.36, 0.17, 0.128, 0.01], [0.47, 0.17, 0.115, 0.004], [0.56, 0.1, 0.085, 0]], hip, z, lean), ["#e6c04a", "#d9dfe6", "#a8324a"][v % 3]), paint(limb(at(0.13, 0.42, 0.11), at(0.12, -0.16, 0.16), 0.045, 0.03).scale(1, 1, 1), ["#e6c04a", "#d9dfe6", "#a8324a"][v % 3]));
  return k;
}
