import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rand } from "./city";

type G = THREE.BufferGeometry;
const flat = (g: G) => {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute("uv");
  return n;
};
/** Paint a part. glow makes it a light of its own. */
export function paint(g: G, hex: string, glow = 0, shine = 0) {
  const n = flat(g);
  const c = new THREE.Color(hex);
  const k = n.attributes.position.count;
  const col = new Float32Array(k * 3), fx = new Float32Array(k * 2);
  for (let i = 0; i < k; i++) { col.set([c.r, c.g, c.b], i * 3); fx.set([glow, shine], i * 2); }
  n.setAttribute("color", new THREE.BufferAttribute(col, 3));
  n.setAttribute("fx", new THREE.BufferAttribute(fx, 2));
  return n;
}
export const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
export const wheel = (r: number, w: number, x: number, z: number) => [
  paint(new THREE.TorusGeometry(r - w * 0.42, w * 0.46, 8, 22).rotateY(Math.PI / 2).translate(x, r, z), "#101012"),
  paint(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w * 0.6, 14).rotateZ(Math.PI / 2).translate(x, r, z), "#8d9095", 0, 0.7),
];
/** A side profile (z forward, y up) pulled out to width w, with softened edges. */
export const hull = (pts: [number, number][], w: number, bevel = 0.06) => {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  return new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 })
    .translate(0, 0, -(w - bevel * 2) / 2).rotateY(-Math.PI / 2);
};
export const join = (parts: G[]) => mergeGeometries(parts.map((p) => { if (!p.attributes.normal) p.computeVertexNormals(); return p; }))!;

/** One material for every painted model. */
export function paintedMaterial(env: THREE.Texture | null) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05, envMap: env, envMapIntensity: 0.55 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 fx; varying vec2 vFx;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvFx=fx;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vFx;")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(roughness,.12,vFx.y);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor=mix(metalness,.75,vFx.y);")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=vColor.rgb*vFx.x;");
  };
  return m;
}

// Every vehicle faces +z.
export function auto() {
  return join([
    paint(hull([[-1.25, 0.32], [1.0, 0.32], [1.28, 0.55], [1.12, 0.98], [-1.28, 0.98]], 1.28), "#f2b705", 0, 0.25),
    paint(hull([[-1.3, 0.98], [-1.24, 1.62], [-0.9, 1.78], [0.55, 1.76], [0.78, 1.66], [0.66, 1.58], [-0.42, 1.60], [-0.46, 0.98]], 1.24, 0.05), "#141414"),
    paint(hull([[0.92, 0.98], [1.1, 0.98], [0.76, 1.62], [0.66, 1.62]], 1.16, 0.02), "#27323a", 0.1, 0.8),
    paint(box(0.9, 0.42, 0.16, 0, 0.92, -0.25), "#5b1616"), paint(box(0.42, 0.5, 0.2, 0, 1.12, 0.12), "#8a7a55"),
    paint(new THREE.SphereGeometry(0.13, 12, 10).translate(0, 1.5, 0.14), "#5a3a28"),
    paint(new THREE.SphereGeometry(0.1, 12, 10).translate(0, 0.74, 1.27), "#fff0c4", 7),
    paint(box(0.12, 0.09, 0.04, -0.5, 0.62, -1.34), "#ff1a0a", 5), paint(box(0.12, 0.09, 0.04, 0.5, 0.62, -1.34), "#ff1a0a", 5),
    paint(box(0.5, 0.12, 0.03, 0, 0.78, -1.35), "#f7f3df", 0.35),
    ...wheel(0.27, 0.12, 0, 1.05), ...wheel(0.27, 0.13, -0.55, -0.8), ...wheel(0.27, 0.13, 0.55, -0.8),
  ]);
}

export function bus() {
  const p: G[] = [
    paint(hull([[-5.3, 0.45], [5.3, 0.45], [5.42, 1.4], [5.3, 1.45], [-5.3, 1.45]], 2.5, 0.08), "#b3121b", 0, 0.3),
    paint(hull([[-5.3, 2.42], [5.22, 2.42], [5.12, 3.0], [-5.25, 3.02]], 2.5, 0.08), "#c4161f", 0, 0.3),
    paint(box(2.42, 1.0, 10.3, 0, 1.93, 0), "#ffd9a0", 0.62),
    paint(box(2.54, 0.12, 10.5, 0, 1.36, 0), "#f4efe2"),
    paint(box(2.0, 0.32, 0.06, 0, 2.7, 5.24), "#ff9a1f", 3.2),
    paint(box(0.34, 0.2, 0.06, -0.9, 0.85, 5.46), "#fff3d2", 7), paint(box(0.34, 0.2, 0.06, 0.9, 0.85, 5.46), "#fff3d2", 7),
    paint(box(0.22, 0.34, 0.06, -1.05, 1.0, -5.4), "#ff1a0a", 4.5), paint(box(0.22, 0.34, 0.06, 1.05, 1.0, -5.4), "#ff1a0a", 4.5),
    ...wheel(0.48, 0.28, -1.12, 3.4), ...wheel(0.48, 0.28, 1.12, 3.4), ...wheel(0.48, 0.28, -1.12, -3.0), ...wheel(0.48, 0.28, 1.12, -3.0),
  ];
  for (let i = 0; i < 9; i++) for (const x of [-1.24, 1.24]) p.push(paint(box(0.06, 1.0, 0.13, x, 1.93, -4.7 + i * 1.18), "#7d0d14"));
  for (let i = 0; i < 16; i++) for (const x of [-0.62, 0.62]) if (rand(i + x) > 0.35) p.push(paint(new THREE.SphereGeometry(0.15, 8, 6).translate(x, 1.86, -4.2 + i * 0.56), "#2b1a14"));
  return join(p);
}

export function car(hex: string) {
  return join([
    paint(hull([[-1.85, 0.36], [1.85, 0.36], [1.92, 0.7], [1.0, 0.92], [-1.8, 0.95], [-1.92, 0.7]], 1.66, 0.1), hex, 0, 0.35),
    paint(hull([[-1.72, 0.93], [0.98, 0.93], [0.42, 1.42], [-1.35, 1.44]], 1.46, 0.09), "#12181e", 0.05, 0.9),
    paint(hull([[-1.3, 1.40], [0.36, 1.40], [0.2, 1.5], [-1.2, 1.5]], 1.36, 0.05), hex, 0, 0.35),
    ...[-0.62, 0.62].flatMap((x) => [paint(box(0.32, 0.13, 0.05, x, 0.72, 1.93), "#fff3d2", 7), paint(box(0.28, 0.13, 0.05, x, 0.8, -1.95), "#ff1a0a", 4.5)]),
    ...wheel(0.31, 0.2, -0.74, 1.15), ...wheel(0.31, 0.2, 0.74, 1.15), ...wheel(0.31, 0.2, -0.74, -1.15), ...wheel(0.31, 0.2, 0.74, -1.15),
  ]);
}

export const limb = (a: [number, number, number], b: [number, number, number], r: number, r2 = r) => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const g = new THREE.CylinderGeometry(r2, r, A.distanceTo(B), 10, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return g.applyQuaternion(q).translate(...A.add(B).multiplyScalar(0.5).toArray());
};
export const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 18, 14).scale(sx, sy, sz).translate(x, y, z);

export function person(shirt: string, legs: string, umbrella?: string) {
  const p = [
    paint(limb([-0.1, 0.05, 0.08], [-0.09, 0.85, 0], 0.07, 0.1), legs), paint(limb([0.1, 0.05, -0.08], [0.09, 0.85, 0], 0.07, 0.1), legs),
    paint(limb([0, 0.8, 0], [0, 1.42, 0], 0.19, 0.17), shirt), paint(ball(0.12, 0, 1.62, 0, 1, 1.15, 1), "#6b4430"), paint(ball(0.125, 0, 1.66, -0.02, 1, 1.05, 1), "#14100e"),
    paint(limb([-0.2, 1.36, 0], [-0.24, 0.92, 0.05], 0.05), shirt), paint(limb([0.2, 1.36, 0], [0.2, 1.2, 0.24], 0.05), shirt),
  ];
  if (umbrella) p.push(paint(new THREE.SphereGeometry(0.72, 16, 5, 0, 6.3, 0, 0.95).scale(1, 0.72, 1).translate(0.12, 1.62, 0.12), umbrella, 0.12), paint(limb([0.16, 1.1, 0.24], [0.12, 2.1, 0.12], 0.012), "#222222"));
  return join(p);
}

/** Rider and motorbike. Split so the front end can steer and the wheels can turn. */
export function bike(red = "#a3121c", helmet = "#f4a300", shirt = "#e8e2d2") {
  const chrome = "#c9ced4", dark = "#17181b";
  const spokes = (z: number) => {
    const out = [paint(new THREE.TorusGeometry(0.29, 0.055, 12, 40).rotateY(Math.PI / 2), dark), paint(new THREE.TorusGeometry(0.24, 0.018, 8, 40).rotateY(Math.PI / 2), chrome, 0, 1), paint(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 14).rotateZ(Math.PI / 2), chrome, 0, 1)];
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; out.push(paint(limb([i % 2 ? 0.04 : -0.04, 0, 0], [0, Math.cos(a) * 0.24, Math.sin(a) * 0.24], 0.0035), chrome, 0, 1)); }
    return join(out).translate(0, 0, z * 0);
  };
  const body = join([
    paint(new THREE.CapsuleGeometry(0.15, 0.34, 8, 18).rotateX(Math.PI / 2).scale(0.92, 0.95, 1).translate(0, 0.86, 0.2), red, 0, 0.55),
    paint(box(0.012, 0.09, 0.3, 0.139, 0.87, 0.2), "#f0c25a", 0.15, 0.6), paint(box(0.012, 0.09, 0.3, -0.139, 0.87, 0.2), "#f0c25a", 0.15, 0.6),
    paint(new THREE.CapsuleGeometry(0.115, 0.5, 6, 14).rotateX(Math.PI / 2).scale(1.05, 0.5, 1).translate(0, 0.85, -0.38), "#1f1512"),
    paint(limb([0, 0.92, 0.46], [0, 0.42, 0.34], 0.03), dark), paint(limb([0, 0.42, 0.34], [0, 0.36, -0.1], 0.03), dark), paint(limb([0, 0.8, -0.1], [0, 0.36, -0.1], 0.03), dark),
    paint(limb([0, 0.82, -0.6], [0, 0.84, 0.3], 0.028), dark),
    paint(limb([0, 0.42, 0.12], [0, 0.72, 0.16], 0.1, 0.085), "#6f7378", 0, 0.8), paint(ball(0.15, 0, 0.42, 0.04, 0.85, 0.9, 1.3), "#7f848a", 0, 0.85),
    ...[0, 1, 2, 3, 4].map((i) => paint(new THREE.CylinderGeometry(0.125, 0.125, 0.012, 20).translate(0, 0.5 + i * 0.045, 0.14), "#9aa0a6", 0, 0.7)),
    ...[-0.11, 0.11].flatMap((x) => [paint(limb([x, 0.31, -0.62], [x, 0.36, -0.1], 0.02), chrome, 0, 0.9), paint(limb([x, 0.36, -0.55], [x, 0.76, -0.45], 0.026), chrome, 0, 0.9)]),
    paint(limb([0.17, 0.33, 0.1], [0.19, 0.36, -0.75], 0.032, 0.05), chrome, 0, 1),
    paint(new THREE.TorusGeometry(0.36, 0.05, 8, 24, 2.0).scale(1, 1, 1.2).rotateY(Math.PI / 2).rotateX(-0.75).translate(0, 0.32, -0.62), red, 0, 0.5),
    paint(box(0.16, 0.08, 0.05, 0, 0.72, -0.92), "#ff1606", 7), paint(box(0.2, 0.13, 0.02, 0, 0.56, -0.97), "#f3efe0", 0.3),
    // Rider
    paint(limb([0, 0.93, -0.28], [0, 1.42, -0.12], 0.17, 0.2), shirt), paint(ball(0.2, 0, 1.42, -0.12, 1.12, 0.55, 0.85), shirt),
    paint(ball(0.18, 0, 0.95, -0.28, 1.05, 0.75, 1.05), "#27385c"),
    ...[-1, 1].flatMap((k) => [
      paint(limb([k * 0.1, 0.94, -0.26], [k * 0.19, 0.78, 0.18], 0.095, 0.075), "#27385c"), paint(limb([k * 0.19, 0.78, 0.18], [k * 0.17, 0.4, -0.06], 0.075, 0.055), "#27385c"),
      paint(ball(0.06, k * 0.17, 0.36, 0.02, 0.8, 0.65, 1.7), "#2a1a12"),
      paint(limb([k * 0.21, 1.42, -0.1], [k * 0.31, 1.18, 0.12], 0.062, 0.05), shirt), paint(limb([k * 0.31, 1.18, 0.12], [k * 0.3, 1.09, 0.36], 0.045, 0.038), "#8a5a3e"), paint(ball(0.045, k * 0.3, 1.08, 0.38), "#8a5a3e"),
    ]),
    paint(limb([0, 1.45, -0.1], [0, 1.58, -0.07], 0.06), "#8a5a3e"),
    paint(ball(0.155, 0, 1.68, -0.05, 0.95, 1, 1.08), helmet, 0, 0.45), paint(ball(0.13, 0, 1.655, 0.02, 0.92, 0.72, 1), "#0c0f12", 0, 1),
    // Orange scarf across the shoulders and a jute bag of glasses behind
    paint(limb([-0.2, 1.48, -0.02], [0.2, 1.5, -0.14], 0.055), "#e2571a"),
    paint(box(0.36, 0.26, 0.3, 0, 1.04, -0.66), "#a07a45"), paint(box(0.375, 0.05, 0.31, 0, 1.08, -0.66), "#d9252a"),
  ]);
  const front = join([
    ...[-0.085, 0.085].map((x) => paint(limb([x, 0, 0.0], [x, 0.62, -0.2], 0.022), chrome, 0, 1)),
    paint(limb([-0.33, 0.76, -0.32], [0.33, 0.76, -0.32], 0.015), chrome, 0, 1),
    ...[-1, 1].flatMap((k) => [paint(limb([k * 0.24, 0.76, -0.32], [k * 0.36, 0.75, -0.36], 0.022), dark), paint(limb([k * 0.24, 0.76, -0.3], [k * 0.31, 0.93, -0.27], 0.006), chrome, 0, 1), paint(ball(0.055, k * 0.32, 0.96, -0.27, 1, 1, 0.3), "#8fa7b5", 0.1, 1)]),
    paint(ball(0.105, 0, 0.6, -0.12, 1, 1, 0.85), "#1c1d20", 0, 0.6), paint(new THREE.CircleGeometry(0.085, 20).translate(0, 0.6, -0.028), "#fff2cf", 9),
    paint(new THREE.TorusGeometry(0.36, 0.045, 8, 24, 1.7).rotateY(Math.PI / 2).rotateX(-0.45), red, 0, 0.5),
  ]);
  return { body, front, wheel: spokes(0) };
}

/** Leaves as small cards round a few clumps, lit as if each clump were a ball. */
export function tree(seed: number) {
  const parts: G[] = [
    paint(limb([0, 0, 0], [0.15, 3.2, 0.1], 0.34, 0.22), "#3a2a20"), paint(limb([0.15, 3.1, 0.1], [1.3, 5.2, 0.5], 0.2, 0.1), "#3a2a20"),
    paint(limb([0.1, 3.0, 0.1], [-1.4, 5.0, -0.6], 0.19, 0.1), "#3a2a20"), paint(limb([0.15, 3.1, 0.1], [0.1, 5.8, 1.1], 0.18, 0.08), "#3a2a20"),
  ];
  const clumps = [[0, 6.3, 0, 2.1], [1.7, 5.6, 0.7, 1.6], [-1.8, 5.5, -0.7, 1.7], [0.2, 5.9, 1.7, 1.5], [0.3, 5.5, -1.8, 1.5]];
  const c = new THREE.Vector3(), n = new THREE.Vector3(), up = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < 330; i++) {
    const [x, y, z, r] = clumps[i % 5];
    const a = rand(i + seed) * 6.283, b = Math.acos(rand(i + seed + 0.3) * 1.7 - 0.7);
    n.set(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a));
    c.set(x, y, z).addScaledVector(n, r * (0.72 + 0.34 * rand(i + seed + 0.6)));
    const s = 0.5 + rand(i + 9) * 0.45;
    const g = new THREE.CircleGeometry(s * 0.6, 5).scale(1, 0.62, 1).rotateZ(rand(i) * 6);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, n.clone().add(new THREE.Vector3(rand(i + 2) - 0.5, rand(i + 3) - 0.3, rand(i + 4) - 0.5)).normalize()));
    g.translate(c.x, c.y, c.z);
    const q = paint(g, ["#234a22", "#2f5d27", "#1b3b20", "#3f6d2a"][i % 4]);
    const nn = q.attributes.normal;
    for (let k = 0; k < nn.count; k++) nn.setXYZ(k, n.x, n.y, n.z);
    parts.push(q);
  }
  return join(parts);
}

export function temple() {
  const p: G[] = [paint(box(14, 1.2, 14, 0, 0.6, 0), "#cfc3ae"), paint(box(9, 5, 9, 0, 3.7, 0), "#f0e4cf", 0.12), paint(box(10, 0.5, 10, 0, 6.3, 0), "#e2a13b", 0.4)];
  for (let i = 0; i < 9; i++) { const k = 1 - i / 10.5; p.push(paint(new THREE.CylinderGeometry(3.6 * k * k + 0.35, 3.9 * k * k + 0.5, 1.15, 12).translate(0, 7.1 + i * 1.1, 0), i % 2 ? "#f3e6cd" : "#e0b46a", 0.28)); }
  p.push(paint(ball(0.55, 0, 17.4, 0, 1, 1.2, 1), "#ffc64a", 1.6, 0.8), paint(limb([0, 17.5, 0], [0, 21, 0], 0.05), "#caa050"), paint(new THREE.ConeGeometry(0.75, 2.2, 3).rotateZ(-Math.PI / 2).scale(1, 1, 0.05).translate(1.1, 20.1, 0), "#ff6a13", 0.7));
  for (let i = 0; i < 4; i++) p.push(paint(limb([Math.cos(i * 1.57 + 0.785) * 5.6, 1.2, Math.sin(i * 1.57 + 0.785) * 5.6], [Math.cos(i * 1.57 + 0.785) * 5.6, 6.2, Math.sin(i * 1.57 + 0.785) * 5.6], 0.35), "#efe2ca"));
  return join(p);
}

export const chai = () => join([
  paint(new THREE.CylinderGeometry(0.62, 0.46, 1.5, 24, 1, true), "#ffe3bd", 0.35, 0.9), paint(new THREE.CylinderGeometry(0.56, 0.44, 1.15, 24).translate(0, -0.12, 0), "#d07a2c", 1.3),
  paint(new THREE.TorusGeometry(0.62, 0.04, 8, 28).rotateX(Math.PI / 2).translate(0, 0.75, 0), "#fff1da", 1.2),
]);
