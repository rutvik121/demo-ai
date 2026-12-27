import * as THREE from "three";
import { Batch, cityBus, FCRoad, inside, look, rickshaw, ride as machine } from "./fcroad";
import { PART } from "./sculpt";
import type { Run } from "./fcroad";

// The race: from one end of a leg to the other, through moving traffic.
const TOP = 19.4, BOOST = 27.5, EDGE: [number, number] = [-5.35, 5.35];
const rnd = Math.random;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** Everything that moves, redrawn each frame. */
class Herd {
  private kinds: Record<string, Batch> = {}; private plain: Record<string, THREE.InstancedMesh> = {}; private o = new THREE.Object3D();
  private pool: THREE.InstancedMesh;
  constructor(private road: FCRoad) {
    // Soft shade under whatever moves
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d")!, q = g.createRadialGradient(32, 32, 4, 32, 32, 32); q.addColorStop(0, "rgba(0,0,0,.78)"); q.addColorStop(0.55, "rgba(0,0,0,.5)"); q.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = q; g.fillRect(0, 0, 64, 64);
    this.pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, color: "#101418" }), 130); this.pool.frustumCulled = false; this.pool.renderOrder = 1; road.scene.add(this.pool);
  }
  /** Riding back, everything that moves with the rider is turned about this spot. */
  about: number | null = null;
  shade(x: number, y: number, z: number, w: number, l: number, yaw: number) { if (this.pool.count >= 130) return; if (this.about !== null) { x = -x; z = this.about - z; } const o = this.o; o.position.set(x + 0.16, y + 0.014, z - 0.08); o.rotation.set(0, yaw, 0); o.scale.set(w, 1, l); o.updateMatrix(); o.scale.set(1, 1, 1); this.pool.setMatrixAt(this.pool.count++, o.matrix); }
  add(name: string, cap: number, own?: THREE.BufferGeometry) {
    if (!own) { this.kinds[name] = new Batch(this.road, name, cap); return; }
    const m = (this.plain[name] = new THREE.InstancedMesh(own, this.road.paintMat, cap)); m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.road.scene.add(m);
  }
  begin() { for (const k of Object.values(this.kinds)) k.begin(); for (const m of Object.values(this.plain)) m.count = 0; this.pool.count = 0; }
  put(name: string, x: number, y: number, z: number, yaw: number, lean: number, row: number, dist: number) {
    if (this.about !== null) { x = -x; z = this.about - z; yaw += Math.PI; }
    const o = this.o; o.position.set(x, y, z); o.rotation.set(0, yaw, lean, "YXZ"); o.updateMatrix(); const k = this.kinds[name]; if (k) { k.put(o.matrix, row, dist); return; }
    const m = this.plain[name]; if (m.count < m.instanceMatrix.count) m.setMatrixAt(m.count++, o.matrix);
  }
  end() { for (const k of Object.values(this.kinds)) k.end(); for (const m of Object.values(this.plain)) m.instanceMatrix.needsUpdate = true; this.pool.instanceMatrix.needsUpdate = true; }
}

type Kind = "scooter" | "motorcycle" | "car" | "auto" | "bus";
const SIZE: Record<Kind, [number, number]> = { scooter: [0.42, 0.95], motorcycle: [0.42, 1.0], car: [0.86, 1.95], auto: [0.68, 1.4], bus: [1.3, 5.7] };
interface Mover { kind: Kind; x: number; z: number; v: number; want: number; lane: number; yaw: number; lean: number; rows: number[]; crew: string[]; bump: number; passed: boolean; next: number }
export interface Rival extends Mover { name: string; skill: number; done: number }
export type Phase = "ready" | "count" | "race" | "done";

export class Ride {
  phase: Phase = "ready"; t = 0; time = 0; private lap = 0;
  x = 0.6; z = 0; v = 0; lean = 0; yaw = 0; fuel = 0.35; boosting = false; shake = 0;
  input = { left: 0, right: 0, go: 0, brake: 0, boost: 0 };
  rivals: Rival[] = []; traffic: Mover[] = []; glasses: { x: number; z: number; got: boolean }[] = [];
  tilt = 0; place = 1; near = 0; hits = 0; topSpeed = 0; best = 0;
  on: (what: "beep" | "go" | "hit" | "near" | "chai" | "horn" | "done" | "scrape" | "end", pan?: number) => void = () => {};
  /** Free ride: no rivals, no clock, and you can turn round. Riding back, the sums still run "forwards" and are turned about on the way to the screen. */
  free = false; back = false; private pivot = 0;
  get rx() { return this.back ? -this.x : this.x; }
  get rz() { return this.back ? this.pivot - this.z : this.z; }
  private real(z: number) { return this.back ? this.pivot - z : z; }
  private herd: Herd; private cup: THREE.InstancedMesh; private wait = 0; private last = 0; private fov = 56; cam = new THREE.Vector3(1.15, 1.75, 5.9); private aim = new THREE.Vector3(-0.5, 2, -14);

  readonly START: number; readonly FINISH: number; readonly distance: number;
  /** Traffic coming the other way, where the road has a second carriageway. */
  private facing: { kind: Kind; x: number; z: number; v: number; rows: number[]; crew: string[] }[] = [];
  constructor(public road: FCRoad) {
    this.START = road.leg.start; this.FINISH = road.leg.finish; this.distance = this.START - this.FINISH; this.z = this.START;
    const h = (this.herd = new Herd(road));
    for (const [n, c] of [["scooter", 34], ["motorcycle", 12], ["car", 16], ["ride_m0", 26], ["ride_m1", 26], ["ride_f0", 26], ["moto_m0", 8], ["pillion_f0", 16], ["pillion_f1", 16], ["pillion_m0", 16]] as [string, number][]) h.add(n, c);
    h.add("auto", 14, rickshaw()); h.add("bus", 3, cityBus());
    for (const n of new Set(road.walkers.map((w) => w.name))) h.add(n, 14);
    // Cutting chai: a small ribbed glass, drawn large enough to steer for
    const glass = new THREE.LatheGeometry([[0, 0], [0.12, 0], [0.13, 0.05], [0.165, 0.3], [0.168, 0.305], [0.185, 0.42], [0.175, 0.42], [0.158, 0.3], [0, 0.3]].map(([a, b]) => new THREE.Vector2(a, b)), 10), tint = new Float32Array(glass.attributes.position.count * 3);
    for (let i = 0; i < tint.length / 3; i++) tint.set(glass.attributes.position.getY(i) > 0.302 ? [0.85, 0.9, 0.88] : [0.62, 0.27, 0.07], i * 3); glass.setAttribute("color", new THREE.BufferAttribute(tint, 3));
    this.cup = new THREE.InstancedMesh(glass, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, side: THREE.DoubleSide, emissive: "#7a3a0c", emissiveIntensity: 0.4 }), 10); this.cup.frustumCulled = false; road.scene.add(this.cup);
    this.reset();
  }

  reset() {
    Object.assign(this, { x: 0.6, z: this.START, v: 0, lean: 0, yaw: 0, fuel: 0.35, boosting: false, time: 0, lap: 0, near: 0, hits: 0, topSpeed: 0, shake: 0, phase: "ready" as Phase, place: 1 });
    const P = this.road.palette, off = { [PART.stand]: ["#000000", -1] as [string, number] };
    this.rivals = ([["Sagar", 0.985, -2.3, "motorcycle", "moto_m0"], ["Pooja", 0.96, 2.9, "scooter", "ride_f0"], ["Tejas", 0.93, -4.2, "motorcycle", "moto_m0"], ["Omkar", 0.9, 4.6, "scooter", "ride_m1"]] as [string, number, number, Kind, string][]).map(([name, skill, x, kind, rider], i) => ({
      name, skill, kind, x, z: this.START - 0.6 - (i % 2) * 1.4, v: 0, want: 0, lane: x, yaw: 0, lean: 0, bump: 0, passed: true, next: 1 + i, done: 0, crew: [rider], rows: [P.row({ ...machine(i * 3 + 3, kind === "motorcycle"), ...off }), P.row({ ...look(i * 7 + 4, rider.includes("_f")), [PART.helm]: [["#c9a227", "#b23a5a", "#2a6db0", "#3f8f5a"][i], 5] })],
    }));
    this.traffic = []; for (let i = 0; i < 38; i++) this.traffic.push(this.free_(() => this.START - 25 - i * 4.6 - rnd() * 3));
    this.glasses = []; for (let i = 0, z = this.START - 70; z > this.FINISH + 40; i++, z -= 58 + ((i * 37) % 30)) this.glasses.push({ z, x: [-3.4, 2.6, 0.2, 3.8, -2.2, 1.6, -4.2, 0.8][i % 8], got: false });
    this.facing = []; const two = (l: Run[]) => l.some((w) => w[2]), right = two(this.road.leg.east); if (right || two(this.road.leg.west)) for (let i = 0; i < 16; i++) { const m = this.spawn(0); this.facing.push({ kind: m.kind, x: (right ? 1 : -1) * (i % 2 ? (right ? 11.2 : 9.4) : right ? 15 : 12.7) + (rnd() - 0.5) * 0.7, z: this.START - 200 + i * 14, v: m.want + 2, rows: m.rows, crew: m.crew }); }
    this.cam.set(1.15, 1.75, this.START + 4.4); this.aim.set(-0.5, 2, this.START - 15.5);
  }
  start() { this.free = this.back = false; this.reset(); this.phase = "count"; this.wait = 3.2; this.last = 4; }
  /** Ride for its own sake, from either end of the road. */
  roam(from: "start" | "finish" = "start") {
    this.free = true; this.back = false; this.reset(); this.rivals = []; this.phase = "race"; this.fuel = 1; if (from === "finish") { this.z = this.FINISH + 6; this.turnBack(); } this.settle(); this.lost = false;
  }
  turnBack() { const x = this.rx, z = this.rz; this.back = !this.back; this.z = z; this.pivot = 2 * z; this.x = clamp(this.back ? -x : x, ...EDGE); this.v = Math.min(this.v, 4); this.lean = this.yaw = 0; this.settle(); this.lost = false; }
  private settle() { this.cam.set(this.x, 3.25, this.z + 5.9); this.aim.set(this.x * 0.74, 1.15, this.z - 17); this.traffic.forEach((m, i) => Object.assign(m, this.free_(() => this.z - 22 - i * 4.6 - rnd() * 3, m))); }
  private lost = false;

  /** A newcomer with room around it. */
  private free_(z: () => number, skip?: Mover) { let m = this.spawn(z()); for (let i = 0; i < 12; i++) { const n = m; if (!this.traffic.some((o) => o !== skip && Math.abs(o.x - n.x) < SIZE[o.kind][0] + SIZE[n.kind][0] + 0.3 && Math.abs(o.z - n.z) < SIZE[o.kind][1] + SIZE[n.kind][1] + 2)) break; m = this.spawn(z()); } return m; }

  private spawn(z: number): Mover {
    const q = rnd(), kind: Kind = q < 0.56 ? "scooter" : q < 0.74 ? "auto" : q < 0.96 ? "car" : "bus", P = this.road.palette, n = Math.floor(rnd() * 40), off = { [PART.stand]: ["#000000", -1] as [string, number] };
    const x = kind === "bus" ? -3.7 : [-3.9, -0.1, 3.7][Math.floor(rnd() * 3)] + (rnd() - 0.5) * (kind === "car" ? 0.5 : 1.5), crew: string[] = [], rows: number[] = [];
    if (kind === "scooter") { const r = ["ride_m0", "ride_m1", "ride_f0"][n % 3]; rows.push(P.row({ ...machine(n, false), ...off }), P.row(look(n, r === "ride_f0"))); crew.push(r); if (rnd() < 0.5) { const p = ["pillion_f0", "pillion_m0", "pillion_f1"][n % 3]; crew.push(p); rows.push(P.row(look(n * 3 + 1, p !== "pillion_m0"))); } }
    else if (kind === "car") rows.push(P.row({ ...machine(0, false), [PART.paint]: [["#d9d9d6", "#2b4a78", "#8f9499", "#8d1f1c", "#26282c"][n % 5], 5], [PART.visor]: ["#1a2226", 7] })); else rows.push(0);
    const want = kind === "bus" ? 6.2 : kind === "auto" ? 7 + rnd() * 2.5 : 7.5 + rnd() * 3.5;
    return { kind, x, z, v: want, want, lane: x, yaw: 0, lean: 0, rows, crew, bump: 0, passed: false, next: 1 + rnd() * 5 };
  }

  step(dt: number) {
    dt = Math.min(dt, 0.05); this.t += dt; this.road.clock.value = this.t;
    if (this.phase === "count") { this.wait -= dt; const n = Math.ceil(this.wait); if (n !== this.last && n > 0 && n < 4) { this.last = n; this.on("beep"); } if (this.wait <= 0) { this.phase = "race"; this.on("go"); } }
    const racing = this.phase === "race"; if (racing) this.time += dt; if (racing || this.phase === "done") this.lap += dt;
    this.me(dt, racing); this.others(dt); this.racers(dt, racing);
    this.place = 1 + this.rivals.filter((r) => r.done ? this.phase !== "done" || r.done < this.time : this.phase !== "done" && r.z < this.z).length;
    for (const w of this.road.walkers) { if (Math.abs(w.z - this.rz) > 170) continue; w.z += w.dir * 1.2 * dt; w.home ??= w.z; const e = w.z - w.home; if (e * w.dir > 0 && (Math.abs(e) > 40 || !inside(w.z + w.dir, w.x > 0 ? this.road.leg.east : this.road.leg.west))) w.dir = -w.dir; }
    for (const m of this.facing) { m.z += m.v * dt; const p = this.rz, a = this.back ? 200 : 24, b = 224 - a; if (m.z > p + a) m.z -= 224; else if (m.z < p - b) m.z += 224; }
    if (this.free && racing) { const z = this.rz, over = z < this.FINISH ? "finish" : z > this.START + 2 ? "start" : ""; if (over && this.back === (over === "start")) { this.v = 0; this.z = this.real(over === "finish" ? this.FINISH : this.START + 2); if (!this.lost) { this.lost = true; this.on("end", over === "finish" ? 1 : -1); } } }
    else if (racing && this.z <= this.FINISH) { this.phase = "done"; if (!this.best || this.time < this.best) this.best = this.time; this.on("done"); }
    this.draw(dt);
  }

  private me(dt: number, racing: boolean) {
    const I = this.input, steer = racing ? I.right - I.left : 0;
    this.boosting = racing && !!I.boost && this.fuel > 0.01 && this.v > 5; if (this.boosting) this.fuel = Math.max(0, this.fuel - dt * 0.42);
    const top = this.boosting ? BOOST : TOP;
    if (this.phase === "done") this.v = Math.max(0, this.v - dt * (this.z < this.FINISH - 24 ? 9 : 5));
    else if (racing) { if (I.brake) this.v = Math.max(0, this.v - 17 * dt); else if (I.go || this.boosting) this.v += this.v < top ? (this.boosting ? 13 : 7.6 * (1 - 0.55 * (this.v / TOP))) * dt : -(this.v - top) * 1.6 * dt; else this.v = Math.max(0, this.v - 3.2 * dt); }
    this.topSpeed = Math.max(this.topSpeed, this.v);
    const grip = clamp(this.v / 7, 0, 1); this.lean += (steer * 0.44 * grip - this.lean) * Math.min(1, dt * 7);
    this.x += (this.lean / 0.44) * (3.6 + this.v * 0.17) * dt * grip;
    // A bend pushes you wide the faster you take it
    const turn = this.road.bend.turn(this.rz) * (this.back ? -1 : 1); this.x -= turn * this.v * this.v * 0.24 * dt; this.tilt += (clamp(turn * this.v * this.v * 0.045, -0.34, 0.34) - this.tilt) * Math.min(1, dt * 5); this.yaw += (-this.lean * 0.38 - this.yaw) * Math.min(1, dt * 8);
    if (this.x < EDGE[0] || this.x > EDGE[1]) { this.x = clamp(this.x, ...EDGE); if (this.v > 7) { this.v -= 9 * dt; this.shake = Math.max(this.shake, 0.12); if (rnd() < dt * 5) this.on("scrape", Math.sign(this.x)); } }
    this.z -= this.v * dt; this.shake = Math.max(0, this.shake - dt * 1.6);
    // The two autos waiting by Roopali stick out into the road
    if (this.road.len > 640 && Math.abs(this.rx + 4.9) < 1.05 && Math.abs(this.rz + 254) < 2.3 && this.v > 3) this.crash(this.back ? 4.9 : -4.9);
    if (!racing) return;
    for (const g of this.glasses) if (!g.got && Math.abs(g.z - this.rz) < 1.2 && Math.abs(g.x - this.rx) < 0.95) { g.got = true; this.fuel = Math.min(1, this.fuel + 0.45); this.on("chai"); }
  }
  private crash(from: number) { this.v *= 0.34; this.x = clamp(this.x + (this.x >= from ? 0.55 : -0.55), ...EDGE); this.lean *= -0.4; this.shake = 0.6; this.hits++; this.on("hit"); }

  private others(dt: number) {
    const all: Mover[] = [...this.traffic, ...this.rivals];
    for (const m of this.traffic) {
      m.next -= dt; m.bump = Math.max(0, m.bump - dt); const [w, l] = SIZE[m.kind];
      // Nobody holds a lane for long; autos least of all
      if (m.next < 0 && m.kind !== "bus") { m.next = (m.kind === "auto" ? 1.6 : 3) + rnd() * 5; const to = clamp(m.lane + (rnd() - 0.5) * (m.kind === "auto" ? 6 : 3.4), -4.5, 4.4); if (this.clear(m, to, all)) m.lane = to; if (m.kind === "auto" && Math.abs(m.z - this.z) < 26 && rnd() < 0.6) this.on("horn", clamp((m.x - this.x) / 5, -1, 1)); }
      let want = m.want * (m.bump > 0 ? 0.6 : 1);
      for (const o of all) if (o !== m) { const gap = m.z - o.z - l - SIZE[o.kind][1]; if (gap > -1 && gap < 7 && Math.abs(o.x - m.x) < w + SIZE[o.kind][0] + 0.15) { want = Math.min(want, o.v * (gap < 2 ? 0.8 : 0.97)); if (m.next > 1 && m.kind !== "bus") { const to = clamp(o.x + (m.x >= o.x ? 1 : -1) * (w + SIZE[o.kind][0] + 0.5), -4.7, 4.6); if (this.clear(m, to, all)) m.lane = to; } }
        // Side by side and too close: the one behind drops back, both ease apart
        const side = w + SIZE[o.kind][0] + 0.12 - Math.abs(o.x - m.x), along = l + SIZE[o.kind][1] - Math.abs(o.z - m.z); if (side > 0 && along > 0) { if (m.z >= o.z) want = Math.min(want, o.v * 0.6); if (m.kind !== "bus") { const s = m.x >= o.x ? 1 : -1; m.x = clamp(m.x + s * Math.min(side, 1.6 * dt), -4.8, 4.7); m.lane = m.x; } } }
      m.v += clamp(want - m.v, -7 * dt, 3 * dt); const dx = clamp(m.lane - m.x, -1.5, 1.5) * Math.min(1, m.v / 5); m.x += dx * dt; m.z -= m.v * dt; m.yaw += (-dx * 0.09 - m.yaw) * Math.min(1, dt * 5); m.lean = m.kind === "scooter" ? dx * 0.13 : 0;
      if (m.z > this.z + 24) Object.assign(m, this.free_(() => this.z - 150 - rnd() * 50, m)); else if (m.z < this.z - 215) Object.assign(m, this.phase === "race" ? this.free_(() => this.z + 20, m) : this.free_(() => this.z - 30 - rnd() * 60, m));
      const ax = Math.abs(m.x - this.x), az = Math.abs(m.z - this.z);
      if (this.phase === "race") {
        if (ax < w + 0.32 && az < l + 0.9) { if (m.bump <= 0) { m.bump = 1.4; const rear = this.z > m.z + l * 0.5; m.v += 1.5; this.crash(m.x); if (rear) { this.v = Math.min(this.v, m.v * 0.8); this.z = Math.max(this.z, m.z + l + 0.95); } } }
        else if (!m.passed && this.z < m.z - 0.5) { m.passed = true; if (ax < w + 0.95 && this.v - m.v > 5) { this.near++; this.fuel = Math.min(1, this.fuel + 0.09); this.on("near"); } }
      }
    }
  }

  private clear(m: Mover, to: number, all: Mover[]) { const [w, l] = SIZE[m.kind], a = Math.min(m.x, to), b = Math.max(m.x, to); return !all.some((o) => o !== m && Math.abs(o.z - m.z) < l + SIZE[o.kind][1] + 1.6 && o.x > a - w - SIZE[o.kind][0] - 0.2 && o.x < b + w + SIZE[o.kind][0] + 0.2); }

  private racers(dt: number, racing: boolean) {
    for (const r of this.rivals) {
      const ahead = this.z - r.z, pull = clamp(1 - ahead * 0.0055, 0.8, 1.14); let want = racing || this.phase === "done" ? TOP * r.skill * pull : 0; if (r.done) want = Math.max(0, 9 - (this.FINISH - r.z) * 0.35);
      r.next -= dt; r.bump = Math.max(0, r.bump - dt); if (r.bump > 0) want *= 0.5;
      let block: Mover | undefined, best = 24; for (const m of this.traffic) { const g = r.z - m.z; if (g > -0.5 && g < best && Math.abs(m.x - r.lane) < SIZE[m.kind][0] + 0.75) { best = g; block = m; } }
      if (block) { const w = SIZE[block.kind][0] + 0.95, a = block.x + w, b = block.x - w; r.lane = Math.abs(a - r.x) < Math.abs(b - r.x) ? (a < 4.9 ? a : b) : b > -4.9 ? b : a; if (best < SIZE[block.kind][1] + 2.4 && Math.abs(block.x - r.x) < SIZE[block.kind][0] + 0.45) want = Math.min(want, block.v); }
      else if (r.next < 0) { r.next = 2 + rnd() * 3; r.lane = clamp(r.lane + (rnd() - 0.5) * 2.6, -4.8, 4.8); }
      if (r.v > want) r.v = Math.max(want, r.v - 12 * dt); else r.v += Math.min(want - r.v, 6.4 * (1 - 0.5 * r.v / TOP) * dt * (0.9 + r.skill * 0.12));
      const dx = clamp((r.lane - r.x) * 2.2, -4.4, 4.4) * Math.min(1, r.v / 7); r.x += dx * dt; r.z -= r.v * dt; r.lean += (dx * 0.085 - r.lean) * Math.min(1, dt * 6); r.yaw = -dx * 0.035;
      if (!r.done && r.z <= this.FINISH) r.done = this.lap;
      if (racing && r.bump <= 0 && Math.abs(r.x - this.x) < 0.7 && Math.abs(r.z - this.z) < 1.7) { r.bump = 0.8; const s = this.x >= r.x ? 1 : -1; this.x = clamp(this.x + s * 0.3, ...EDGE); r.lane = clamp(r.x - s * 1.2, -4.8, 4.8); this.shake = 0.25; this.v *= 0.93; this.on("scrape", -s); }
    }
  }

  private draw(dt: number) {
    const h = this.herd, R = this.road, cz = this.real(this.cam.z), way = this.back ? -1 : 1; R.dir = way; h.begin(); h.about = this.back ? this.pivot : null;
    for (const m of [...this.traffic, ...this.rivals]) { const d = Math.abs(m.z - this.cam.z), y = m.v > 0.5 ? Math.sin(this.t * 17 + m.x * 9) * 0.006 : 0; if (d > 200 || m.z > this.cam.z + 14) continue; const bike = m.kind === "scooter" || m.kind === "motorcycle"; const [hw, hl] = SIZE[m.kind]; if (d < 90) h.shade(m.x, 0, m.z, hw * (bike ? 2.7 : 2.5), hl * 2.45, m.yaw); h.put(m.kind, m.x, y, m.z, Math.PI + m.yaw, bike ? m.lean : 0, m.rows[0], d); m.crew.forEach((c, i) => h.put(c, m.x, y, m.z, Math.PI + m.yaw, m.lean, m.rows[i + 1], d)); }
    h.shade(this.x, 0, this.z, 1.15, 2.4, this.yaw); h.about = null;
    for (const m of this.facing) { const d = Math.abs(m.z - cz), w = (m.x < 0 ? R.leg.west : R.leg.east).find(([a, b]) => m.z < a && m.z > b); if (!w?.[2] || d > 190 || (m.z - cz) * way > 14) continue; const [hw, hl] = SIZE[m.kind], bike = m.kind === "scooter"; if (d < 90) h.shade(m.x, 0, m.z, hw * 2.6, hl * 2.45, 0); h.put(m.kind, m.x, 0, m.z, 0, 0, m.rows[0], d); void bike; m.crew.forEach((c, i) => h.put(c, m.x, 0, m.z, 0, 0, m.rows[i + 1], d)); }
    for (const w of R.walkers) { const d = Math.abs(w.z - cz); if (d < 130 && (w.z - cz) * way < 14) { if (d < 40) h.shade(w.x, R.ground(w.x, w.z), w.z, 0.75, 0.75, 0); h.put(w.name, w.x, R.ground(w.x, w.z), w.z, (w.dir > 0 ? 0 : Math.PI) + w.lean, 0, w.look + 0.25, d); } }
    h.end();
    const o = new THREE.Object3D(); let n = 0; for (const g of this.glasses) if (!g.got && (g.z - this.rz) * way < 12 && Math.abs(g.z - this.rz) < 400 && n < 10) { o.position.set(g.x, 0.55 + Math.sin(this.t * 2.6 + g.z) * 0.07, g.z); o.rotation.set(0, this.t * 1.5, 0.12); o.scale.setScalar(1.15); o.updateMatrix(); this.cup.setMatrixAt(n++, o.matrix); } this.cup.count = n; this.cup.instanceMatrix.needsUpdate = true;
    R.rider.position.set(this.rx, this.v > 1 ? Math.sin(this.t * 23) * 0.004 : 0, this.rz); R.rider.rotation.set(this.boosting ? -0.02 : 0, (this.back ? 0 : Math.PI) + this.yaw, this.lean + this.tilt, "YXZ");
    // The camera trails the bike, drops and widens with speed
    const s = this.v / TOP, k = 1 - Math.exp(-dt * 7), back = 5.9 - s * 0.3 + (this.boosting ? 0.6 : 0);
    if (this.phase === "ready") { const a = Math.sin(this.t * 0.22); this.cam.set(1.7 + a * 1.1, 1.55, this.START + 3.6); this.aim.set(-0.7, 1.75, this.START - 15.5); }
    else { this.cam.x += (this.x * 0.88 - this.cam.x) * k; this.cam.y += (3.25 - this.cam.y) * Math.min(1, dt * 2.6); this.cam.z = this.z + back; this.aim.set(this.x * 0.74, 1.15, this.z - 17); }
    const q = this.shake * this.shake * 0.5; this.fov += (54 + s * 11 + (this.boosting ? 11 : 0) - this.fov) * Math.min(1, dt * 4);
    this.eye = [this.cam.x + (rnd() - 0.5) * q, this.cam.y + (rnd() - 0.5) * q, this.cam.z]; this.look = this.aim.toArray(); if (this.back) { this.eye = [-this.eye[0], this.eye[1], this.pivot - this.eye[2]]; this.look = [-this.look[0], this.look[1], this.pivot - this.look[2]]; } R.camera.up.set(Math.sin((this.lean + this.tilt) * 0.13) * way, 1, 0);
  }
  eye: [number, number, number] = [1.15, 1.75, 5.9]; look: [number, number, number] = [-0.5, 2, -14];
  paint(w: number, h: number) { const wide = w / h, f = wide < 1 ? Math.min(92, this.fov * (1 + (1 - wide) * 0.55)) : this.fov; this.road.render(w, h, this.eye, this.look, f); }
}
