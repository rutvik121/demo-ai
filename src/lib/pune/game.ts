import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ROADS, WALK, kerb, rand, track } from "./city";
import * as M from "./models";
import { World } from "./world";

export type Input = { nitro: boolean; gas: number; brake: number; steer: number; horn: boolean };
type Rival = { g: THREE.Group; front: THREE.Group; wheels: THREE.Mesh[]; s: number; v: number; top: number; side: number; want: number; lean: number; x: number; z: number; a: number; done: number; name: string };
type Vehicle = { road: number; s: number; out: boolean; v: number; want: number; kind: number; x: number; z: number; a: number; half: number; wide: number; slot: number };

const mains = ROADS.map((r, i) => ({ r, i })).filter((q) => q.r.main);
const lengths = ROADS.map((r) => r.pts.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - r.pts[i][0], p[1] - r.pts[i][1]), 0));

function along(road: number, s: number) {
  const p = ROADS[road].pts;
  for (let i = 1; i < p.length; i++) {
    const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (s <= l || i === p.length - 1) {
      const ux = (p[i][0] - p[i - 1][0]) / l, uz = (p[i][1] - p[i - 1][1]) / l;
      return { x: p[i - 1][0] + ux * s, z: p[i - 1][1] + uz * s, ux, uz };
    }
    s -= l;
  }
  return { x: 0, z: 0, ux: 0, uz: 1 };
}

export class Game {
  renderer: THREE.WebGLRenderer;
  world: World;
  camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1800);
  me = { x: 9, z: 236, a: Math.PI, v: 0, lean: 0, steer: 0, spin: 0, shake: 0, bump: 0 };
  readonly course = track();
  readonly laps = 2;
  prog = 0;
  boost = 0;
  charge = 0.35;
  finished = 0;
  go = false;
  time = 0;
  rivals: Rival[] = [];
  private taken: number[] = [];
  onChai?: () => void;
  onCrash?: () => void;
  onHonk?: () => void;
  onFinish?: () => void;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private bike = new THREE.Group();
  private front = new THREE.Group();
  private wheels: THREE.Mesh[] = [];
  private lamp = new THREE.SpotLight("#ffe2b0", 260, 46, 0.42, 0.75, 1.5);
  private traffic: Vehicle[] = [];
  private fleets: THREE.InstancedMesh[] = [];
  private rain: THREE.LineSegments;
  private eye = new THREE.Vector3();
  private o = new THREE.Object3D();
  private size = { w: 1, h: 1, scale: 1, slow: 0, n: 0 };
  private cool = 0;
  attract = true;
  private clock = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    this.world = new World(this.renderer);
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.world.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.62, 0.95);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    const { body, front, wheel } = M.bike();
    const mat = this.world.paint;
    this.bike.add(new THREE.Mesh(body, mat));
    this.front.position.set(0, 0.33, 0.68);
    this.front.add(new THREE.Mesh(front, mat));
    const w1 = new THREE.Mesh(wheel, mat), w2 = new THREE.Mesh(wheel, mat);
    this.front.add(w1);
    w2.position.set(0, 0.34, -0.62);
    this.bike.add(this.front, w2);
    this.wheels = [w1, w2];
    this.lamp.position.set(0, 0.95, 0.6);
    this.lamp.target.position.set(0, 0.2, 12);
    this.bike.add(this.lamp, this.lamp.target);
    this.world.scene.add(this.bike);

    this.addRivals();
    this.addTraffic();
    this.rain = this.addRain();
    this.world.scene.add(this.rain);
    this.me.z = 210;
    this.me.x = 9;
    this.me.a = Math.PI;
    this.eye.set(this.me.x, 3, this.me.z + 8);
  }

  private addRivals() {
    const mat = this.world.paint;
    const looks: [string, string, string, string][] = [["Sagar", "#1146b8", "#ffffff", "#d64a1e"], ["Tejas", "#0f8a4d", "#111111", "#f0c022"], ["Aniket", "#e07a00", "#1c50c8", "#2a2d36"], ["Pooja", "#7a1fa0", "#ff5a9e", "#f2f2ee"], ["Omkar", "#d8d9dc", "#c4161f", "#1f6f6a"]];
    looks.forEach(([name, paint, helmet, shirt], i) => {
      const { body, front, wheel } = M.bike(paint, helmet, shirt);
      const g = new THREE.Group(), f = new THREE.Group();
      const w1 = new THREE.Mesh(wheel, mat), w2 = new THREE.Mesh(wheel, mat);
      f.position.set(0, 0.33, 0.68);
      f.add(new THREE.Mesh(front, mat), w1);
      w2.position.set(0, 0.34, -0.62);
      g.add(new THREE.Mesh(body, mat), f, w2);
      this.world.scene.add(g);
      this.rivals.push({ g, front: f, wheels: [w1, w2], s: 0, v: 0, top: 25.2 + i * 0.75, side: 0, want: 0, lean: 0, x: 0, z: 0, a: 0, done: 0, name });
    });
    this.line();
  }

  /** Put everyone on the grid. */
  private line() {
    this.rivals.forEach((r, i) => { r.s = this.course.len - 5 - Math.floor(i / 3) * 5; r.v = 0; r.side = r.want = ((i % 3) - 1) * 3.4; r.done = 0; r.s -= this.course.len; this.poseRival(r, 0.016); });
    const q = this.point(this.course.len - 17);
    Object.assign(this.me, { x: q.x, z: q.z, a: q.a, v: 0, lean: 0, steer: 0, shake: 0 });
    this.prog = -17;
    this.eye.set(q.x - Math.sin(q.a) * 6, 2.2, q.z - Math.cos(q.a) * 6);
  }

  point(s: number) {
    const { p, step } = this.course, n = p.length, f = (((s / step) % n) + n) % n, i = Math.floor(f), t = f - i;
    const a = p[i], b = p[(i + 1) % n], c = p[(i + 3) % n];
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, a: Math.atan2(c[0] - a[0], c[1] - a[1]) };
  }

  private poseRival(r: Rival, dt: number) {
    const q = this.point(r.s), k = this.point(r.s + 5);
    r.side += (r.want - r.side) * Math.min(1, dt * 1.6);
    r.x = q.x - Math.cos(q.a) * r.side; r.z = q.z + Math.sin(q.a) * r.side; r.a = q.a;
    const turn = Math.atan2(Math.sin(k.a - q.a), Math.cos(k.a - q.a));
    r.lean += (Math.max(-0.6, Math.min(0.6, turn * r.v * 0.085)) - r.lean) * Math.min(1, dt * 6);
    r.g.position.set(r.x, 0, r.z); r.g.rotation.set(0, r.a - (r.want - r.side) * 0.04, -r.lean, "YXZ");
    r.front.rotation.y = turn * 0.4;
    r.wheels.forEach((w) => (w.rotation.x += (r.v * dt) / 0.34));
  }

  private race(dt: number) {
    for (const [i, r] of this.rivals.entries()) {
      if (this.go) {
        // Slow for the bend ahead, and stay loosely in touch with the player
        const a = this.point(r.s + 4).a, b = this.point(r.s + 12 + r.v * 0.75).a;
        const bend = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
        const gap = r.s - this.prog;
        let top = Math.min(r.top * (1 - Math.max(-0.10, Math.min(0.16, gap / 420))), 25.5 / (0.72 + bend * 1.35));
        if (r.done) top = 9;
        if (rand(Math.floor(this.clock * 0.4) + i * 17) > 0.72) r.want = (rand(Math.floor(this.clock * 0.4) + i * 5) - 0.5) * 6.4;
        for (const t of this.traffic) { // Weave round whatever is in the way
          const dx = t.x - r.x, dz = t.z - r.z, f = dx * Math.sin(r.a) + dz * Math.cos(r.a), s = -(dx * Math.cos(r.a) - dz * Math.sin(r.a));
          if (f > -2 && f < 16 && Math.abs(s) < t.wide + 1.2) { r.want = r.side + s + (s > 0 ? -1 : 1) * (t.wide + 1.5); if (f < 7 && Math.abs(s) < t.wide + 0.4) top = Math.min(top, 7); }
        }
        r.want = Math.max(-4.2, Math.min(4.2, r.want));
        r.v += Math.max(-15, Math.min(8.2, (top - r.v) * 3)) * dt;
        r.s += r.v * dt;
        if (!r.done && r.s >= this.course.len * this.laps) r.done = this.time;
      }
      this.poseRival(r, dt);
    }
    // How far round the player is: the nearest point close to the last one
    let best = 1e9, at = this.prog;
    for (let s = this.prog - 26; s <= this.prog + 34; s += 2) { const q = this.point(s), d = (q.x - this.me.x) ** 2 + (q.z - this.me.z) ** 2; if (d < best) { best = d; at = s; } }
    if (best < 40 * 40) this.prog = at;
    if (this.go && !this.finished) { this.time += dt; if (this.prog >= this.course.len * this.laps) { this.finished = this.place1(); this.onFinish?.(); } }
  }

  place1() { return 1 + this.rivals.filter((r) => (r.done ? !this.finished || r.done < this.time : r.s > this.prog)).length; }
  lap() { return Math.min(this.laps, Math.max(1, Math.floor(this.prog / this.course.len) + 1)); }
  astray() { const q = this.point(this.prog); return Math.hypot(q.x - this.me.x, q.z - this.me.z) > 38 || (this.me.v > 4 && Math.cos(q.a - this.me.a) < -0.4); }
  rescue() { const q = this.point(this.prog + 3); Object.assign(this.me, { x: q.x, z: q.z, a: q.a, v: 5, steer: 0 }); }

  private addTraffic() {
    const kinds: { g: THREE.BufferGeometry; n: number; half: number; wide: number }[] = [
      { g: M.auto(), n: 17, half: 1.35, wide: 0.75 }, { g: M.bus(), n: 6, half: 5.5, wide: 1.35 },
      { g: M.car("#c9ced6"), n: 7, half: 1.95, wide: 0.9 }, { g: M.car("#7a1420"), n: 5, half: 1.95, wide: 0.9 }, { g: M.car("#16324f"), n: 5, half: 1.95, wide: 0.9 },
    ];
    let k = 0;
    kinds.forEach((q, kind) => {
      const m = new THREE.InstancedMesh(q.g, this.world.paint, q.n);
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.world.scene.add(m);
      this.fleets.push(m);
      for (let i = 0; i < q.n; i++, k++) {
        const road = mains[k % mains.length].i;
        const lane = Math.floor(k / mains.length);
        const v = kind === 1 ? 7 : 8.5 + rand(k) * 2.5;
        this.traffic.push({ road, s: 40 + ((lane * 73 + rand(k + 0.5) * 30) % (lengths[road] - 60)), out: k % 2 === 0, v, want: v, kind, x: 0, z: 0, a: 0, half: q.half, wide: q.wide, slot: i });
      }
    });
    for (const t of this.traffic) this.place(t, 1);
  }

  private place(t: Vehicle, ease: number) {
    const p = along(t.road, t.s);
    const d = t.out ? 1 : -1;
    const ux = p.ux * d, uz = p.uz * d;
    const off = ROADS[t.road].w * (t.kind === 1 ? 0.3 : 0.2 + 0.13 * rand(t.slot + t.kind * 9));
    // Traffic keeps left
    const x = p.x + uz * off, z = p.z - ux * off, a = Math.atan2(ux, uz);
    t.x += (x - t.x) * ease;
    t.z += (z - t.z) * ease;
    let da = a - t.a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    t.a += da * Math.min(1, ease * 0.7);
  }

  private addRain() {
    const n = 900, p = new Float32Array(n * 6), e = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const x = rand(i) * 40, y = rand(i + 0.3) * 16, z = rand(i + 0.6) * 40; p.set([x, y, z, x, y, z], i * 6); e.set([0, 1], i * 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("end", new THREE.BufferAttribute(e, 1));
    const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.world.u,
      vertexShader: `attribute float end; uniform float uT; uniform vec3 uCam; varying float a; void main(){ vec3 q=position; q.y=mod(q.y-uT*13.,16.); vec2 c=uCam.xz; q.xz=mod(q.xz-c,40.)-20.+c; q.y+=end*.42-1.; q.x+=end*.03; vec4 v=viewMatrix*vec4(q,1.); a=(1.-end*.8)*smoothstep(20.,6.,-v.z)*smoothstep(.6,2.5,-v.z); gl_Position=projectionMatrix*v; }`,
      fragmentShader: "varying float a; void main(){gl_FragColor=vec4(vec3(.62,.56,.72)*a*.16,1.);}",
    }));
    m.frustumCulled = false;
    return m;
  }

  resize(w: number, h: number) {
    Object.assign(this.size, { w, h });
    const pr = Math.min(devicePixelRatio, 1.5) * this.size.scale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.bloom.setSize((w * pr) / 2, (h * pr) / 2);
    this.camera.aspect = w / h;
  }

  /** Trade sharpness for smoothness on slower machines. */
  private pace(dt: number) {
    const q = this.size;
    q.slow += dt > 0.024 ? 1 : 0;
    if (++q.n < 60) return;
    if (q.slow > 36 && q.scale > 0.45) { q.scale *= 0.82; this.resize(q.w, q.h); }
    q.slow = q.n = 0;
  }

  restart() {
    this.world.chai.forEach((g) => (g.visible = true));
    this.taken.fill(0);
    this.charge = 0.35; this.finished = 0; this.time = 0; this.go = false;
    this.line();
    // Clear the grid
    for (const t of this.traffic) if (t.road === 0 && t.s > 230 && t.s < 380) t.s += 260;
    this.attract = false;
  }

  private ride(dt: number, k: Input) {
    const m = this.me;
    const off = kerb(m.x, m.z);
    this.boost = Math.max(0, this.boost - dt);
    if (k.nitro && this.charge > 0.02 && k.gas) { this.charge = Math.max(0, this.charge - dt * 0.34); this.boost = 0.12; }
    const hot = this.boost > 0;
    const top = off > 0.1 ? 12 : hot ? 38 : 29.5;
    m.v += (k.gas * (hot ? 19 : 12) * Math.max(0, 1 - m.v / top) - k.brake * (m.v > 0.2 ? 17 : 3.5) - Math.sign(m.v) * (0.7 + (off > 0.1 && m.v > 12 ? 12 : 0)) - m.v * 0.035) * dt;
    if (!k.gas && !k.brake && Math.abs(m.v) < 0.15) m.v = 0;
    m.v = Math.max(-3, m.v);
    m.steer += (k.steer - m.steer) * Math.min(1, dt * 6);
    const grip = 2.3 / (1 + Math.abs(m.v) * 0.052);
    m.a -= m.steer * grip * dt * Math.min(1, Math.abs(m.v) / 4) * Math.sign(m.v || 1);
    m.x += Math.sin(m.a) * m.v * dt;
    m.z += Math.cos(m.a) * m.v * dt;
    // Shop fronts are solid: slide along them
    const edge = WALK - 0.9, now = kerb(m.x, m.z);
    if (now > edge) {
      const e = 0.4, gx = kerb(m.x + e, m.z) - kerb(m.x - e, m.z), gz = kerb(m.x, m.z + e) - kerb(m.x, m.z - e), l = Math.hypot(gx, gz) || 1;
      m.x -= (gx / l) * (now - edge); m.z -= (gz / l) * (now - edge);
      const into = (Math.sin(m.a) * gx + Math.cos(m.a) * gz) / l;
      if (into * m.v > 5) this.crash(0.35);
      m.v *= 1 - Math.min(0.9, Math.abs(into) * dt * 7);
    }
    if (off > 0 && Math.abs(m.v) > 2) m.bump = Math.sin(this.clock * 31) * 0.018;
    else m.bump *= 0.9;
    this.cool -= dt;
    for (const t of this.traffic) {
      const dx = m.x - t.x, dz = m.z - t.z;
      if (dx * dx + dz * dz > 60) continue;
      const f = dx * Math.sin(t.a) + dz * Math.cos(t.a), s = dx * Math.cos(t.a) - dz * Math.sin(t.a);
      if (Math.abs(f) < t.half + 0.75 && Math.abs(s) < t.wide + 0.34) {
        const side = Math.sign(s) || 1;
        const push = t.wide + 0.36 - Math.abs(s);
        m.x += Math.cos(t.a) * side * push; m.z -= Math.sin(t.a) * side * push;
        if (this.cool < 0) { this.crash(0.45); this.onHonk?.(); this.cool = 0.7; }
      }
    }
    for (const r of this.rivals) { // Elbow to elbow
      const dx = m.x - r.x, dz = m.z - r.z, d = Math.hypot(dx, dz);
      if (d < 1.05 && d > 0.01) { m.x += (dx / d) * (1.05 - d); m.z += (dz / d) * (1.05 - d); r.want = Math.max(-4.2, Math.min(4.2, r.side + (dx * Math.cos(r.a) - dz * Math.sin(r.a) > 0 ? 1.4 : -1.4))); m.shake = Math.max(m.shake, 0.2); }
    }
    this.world.chai.forEach((g, i) => { // A glass of chai fills the boost
      if (this.taken[i] > 0) { this.taken[i] -= dt; g.visible = this.taken[i] <= 0; }
      else if (Math.hypot(g.position.x - m.x, g.position.z - m.z) < 2.3) { this.taken[i] = 14; g.visible = false; this.charge = Math.min(1, this.charge + 0.4); this.onChai?.(); }
    });
  }

  private crash(keep: number) {
    this.me.shake = Math.min(1, Math.abs(this.me.v) / 14);
    this.me.v *= keep;
    this.onCrash?.();
  }

  private drive(dt: number) {
    const m = this.me;
    for (const t of this.traffic) {
      let want = t.want;
      const fx = Math.sin(t.a), fz = Math.cos(t.a);
      const gap = (x: number, z: number, r: number) => {
        const f = (x - t.x) * fx + (z - t.z) * fz, s = Math.abs((x - t.x) * fz - (z - t.z) * fx);
        if (f > 0 && f < t.half + r + 9 && s < t.wide + 0.9) want = Math.min(want, Math.max(0, f - t.half - r - 1.6));
      };
      gap(m.x, m.z, 0.9);
      for (const o of this.traffic) if (o !== t && Math.abs(o.x - t.x) + Math.abs(o.z - t.z) < 26) gap(o.x, o.z, o.half);
      t.v += (want - t.v) * Math.min(1, dt * (want < t.v ? 4 : 1));
      t.s += (t.out ? 1 : -1) * t.v * dt;
      if (t.s > lengths[t.road] - 6) t.out = false;
      if (t.s < 7) { // Through the chowk and out along another road
        const next = mains.filter((q) => q.i !== t.road);
        t.road = next[Math.floor(rand(this.clock + t.slot) * next.length)].i;
        t.s = 9;
        t.out = true;
      }
      this.place(t, Math.min(1, dt * 3.2));
      this.o.position.set(t.x, Math.sin(this.clock * 17 + t.slot) * 0.008, t.z);
      this.o.rotation.set(0, t.a, 0);
      this.o.scale.setScalar(1);
      this.o.updateMatrix();
      this.fleets[t.kind].setMatrixAt(t.slot, this.o.matrix);
    }
    for (const f of this.fleets) f.instanceMatrix.needsUpdate = true;
  }

  frame(dt: number, k: Input) {
    this.clock += dt;
    this.pace(dt);
    const m = this.me;
    if (this.attract) { // Ride itself up Satara Road behind the title
      m.z -= 7 * dt; m.v = 7;
      const p = along(0, Math.max(30, m.z));
      m.x += (p.x - 4.6 - m.x) * Math.min(1, dt * 2);
      m.a = Math.PI;
      if (m.z < 44) { m.z = 280; this.eye.set(p.x, 3, 288); }
    } else this.ride(dt, this.finished ? { ...k, gas: 0, nitro: false, brake: m.v > 6 ? 0.5 : 0 } : this.go ? k : { ...k, gas: 0, brake: 0, steer: 0, nitro: false });
    if (!this.attract) this.race(dt);
    this.drive(dt);
    this.world.tick(dt, m.x, m.z);

    m.lean += (-m.steer * Math.min(1, Math.abs(m.v) / 13) * 0.5 - m.lean) * Math.min(1, dt * 7);
    m.spin += (m.v * dt) / 0.34;
    this.bike.position.set(m.x, m.bump, m.z);
    this.bike.rotation.set(0, m.a, 0, "YXZ");
    this.bike.rotation.z = -m.lean;
    this.front.rotation.y = -m.steer * 0.3 / (1 + Math.abs(m.v) * 0.12);
    this.wheels.forEach((w) => (w.rotation.x = m.spin));

    const c = this.camera, fast = Math.min(1.25, Math.abs(m.v) / 29);
    const back = this.attract ? 4.6 : 5.1 + fast * 1.1, up = this.attract ? 1.65 : 2.05;
    const wide = this.attract ? 1.5 : 0;
    const wx = m.x - Math.sin(m.a) * back + Math.cos(m.a) * wide, wz = m.z - Math.cos(m.a) * back - Math.sin(m.a) * wide;
    const ease = 1 - Math.exp(-dt * (this.attract ? 9 : 6.5));
    this.eye.x += (wx - this.eye.x) * ease; this.eye.z += (wz - this.eye.z) * ease; this.eye.y += (up - this.eye.y) * ease;
    m.shake *= Math.exp(-dt * 5);
    const j = m.shake * 0.22;
    c.position.set(this.eye.x + Math.sin(this.clock * 71) * j, this.eye.y + Math.sin(this.clock * 93) * j + m.bump, this.eye.z + Math.cos(this.clock * 67) * j);
    c.fov = (this.size.w < this.size.h ? 74 : 56) + fast * 20 + (this.boost > 0 ? 5 : 0);
    c.updateProjectionMatrix();
    c.lookAt(m.x + Math.sin(m.a) * 5, 1.45, m.z + Math.cos(m.a) * 5);
    c.rotateZ(m.lean * 0.16);
    this.world.u.uCam.value.copy(c.position);
    this.world.u.uHead.value.set(m.x + Math.sin(m.a) * 0.7, m.z + Math.cos(m.a) * 0.7, m.a, 0);
    this.composer.render(dt);
  }

  vehicles() { return this.traffic; }
  dispose() { this.composer.dispose(); this.renderer.dispose(); }
}
