import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ball, box, hull as slab, join, paint, paintedMaterial, wheel } from "./models";
import { human } from "./people";
import { dress, K, loadSculpts, Palette, PART, sculpt, sculptMaterial, type Look, type Sculpts } from "./sculpt";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { contactShade } from "./contact";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { LEN, RIVER } from "./route";
import { Bend } from "./bend";
import { FXAAPass } from "three/examples/jsm/postprocessing/FXAAPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

// One stretch of FC Road, from the Goodluck Chowk end towards the college gate. Metres.
// x runs east (shops), -x is the college side. The road is one-way, running along -z.
// The eating places follow how the real ones look; the smaller shops are made up.

export const R = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export const pick = <T,>(a: T[], n: number) => a[Math.floor(R(n) * a.length) % a.length];
export { LEN };
/** How far along the road each place stands, in metres from Cafe Goodluck, measured between map positions. */
export const PLACES = { goodluck: -10, wadeshwar: -168, roopali: -246, vaishali: -409, gate: -618 } as const;
// Side roads: Paranjape and Shirole on the shop side, BMCC Road and the college gate on the other
/** Footpath runs, from and to; a third number pushes the run out past a second carriageway. */
export type Run = [number, number, number?];
const EAST: Run[] = [[14, -386], [-394, -613], [-623, -LEN]], WEST: Run[] = [[-0.6, -238], [-248, -611], [-625, -LEN]];
/** One ride: where it starts and ends, and how far the street is built past each end. */
export interface Leg { id: string; road?: "station";  title: string; from: string; to: string; mr: string; start: number; finish: number; top: number; end: number; east: Run[]; west: Run[]; spots: [string, number, number][]; zebra: number[] }
export const FC_LEG: Leg = { id: "fc", title: "FC Road", from: "Cafe Goodluck", to: "the Fergusson College gate", mr: "एफसी रोड", start: 1.5, finish: PLACES.gate + 11, top: 40, end: -LEN, east: EAST, west: WEST, zebra: [-605.5, -180], spots: [["Goodluck", -14, -10], ["Wadeshwar", 13, PLACES.wadeshwar], ["Roopali", 13, PLACES.roopali], ["Vaishali", 13, PLACES.vaishali], ["College gate", -12, PLACES.gate]] };
export const inside = (z: number, runs: Run[], pad = 0) => runs.some(([a, b]) => z < a - pad && z > b + pad);
export const CELL = 60, FRONTS = [PLACES.wadeshwar, PLACES.roopali, PLACES.vaishali];
const SUN = new THREE.Vector3(-0.62, 0.70, 0.36).normalize();
type Pose = "walk" | "stand" | "chat" | "phone" | "sit" | "chai";
export type Geo = THREE.BufferGeometry;

/** A pressed-metal shape: the outline is rounded off and lit smoothly. */
const hull = (pts: [number, number][], w: number, bevel = 0.06, soft = false) => {
  if (!soft) return slab(pts, w, bevel);
  const c = new THREE.SplineCurve(pts.concat([pts[0]]).map(([a, b]) => new THREE.Vector2(a, b))).getPoints(pts.length * 5).slice(0, -1);
  const g = slab(c.map((v) => [v.x, v.y] as [number, number]), w, bevel);
  return toCreasedNormals(g, 0.75);
};

/** Give any geometry UVs in metres, picked by which way each face looks, and a tint. */
function metres(g: Geo, hex = "#ffffff") {
  const n = g.index ? g.toNonIndexed() : g;
  if (!n.attributes.normal) n.computeVertexNormals();
  const p = n.attributes.position, m = n.attributes.normal, uv = new Float32Array(p.count * 2), col = new Float32Array(p.count * 3);
  const c = new THREE.Color(hex);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(m.getX(i)), ay = Math.abs(m.getY(i)), az = Math.abs(m.getZ(i));
    if (ay > ax && ay > az) uv.set([p.getX(i), p.getZ(i)], i * 2);
    else if (ax > az) uv.set([p.getZ(i), p.getY(i)], i * 2);
    else uv.set([p.getX(i), p.getY(i)], i * 2);
    col.set([c.r, c.g, c.b], i * 3);
  }
  n.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  n.setAttribute("color", new THREE.BufferAttribute(col, 3));
  for (const k of Object.keys(n.attributes)) if (!["position", "normal", "uv", "color"].includes(k)) n.deleteAttribute(k);
  return n;
}
const MAPPED = new Set(["plaster", "paver", "bark", "tile", "tin", "slab"]);
/** Store a finished shape in about half the memory: small whole numbers for direction and colour, and no picture coordinates where none are used. */
export function pack(g: Geo, kind?: string) {
  const n = g.attributes.normal, c = g.attributes.color, N = n.count, a = new Int8Array(N * 4), b = c && !(kind && c.array instanceof Uint16Array) ? new Uint16Array(N * 4) : null; let top = 0; if (b) for (let i = 0; i < c.array.length; i++) top = Math.max(top, c.array[i] as number);
  for (let i = 0; i < N; i++) { a[i * 4] = n.getX(i) * 127; a[i * 4 + 1] = n.getY(i) * 127; a[i * 4 + 2] = n.getZ(i) * 127; if (b) { b[i * 4] = c.getX(i) * 65535; b[i * 4 + 1] = c.getY(i) * 65535; b[i * 4 + 2] = c.getZ(i) * 65535; b[i * 4 + 3] = 65535; } }
  g.setAttribute("normal", new THREE.BufferAttribute(a, 4, true)); if (b && top <= 1) g.setAttribute("color", new THREE.BufferAttribute(b, 4, true)); if (kind && !MAPPED.has(kind)) g.deleteAttribute("uv"); return g;
}
/** A block; long ones are cut along the street so they can follow a bend. */
export const cube = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d, 1, 1, Math.max(1, Math.ceil(d / 4))).translate(x, y, z);

/** Copies of one figure at three levels of detail. */
export class Batch {
  private lods: THREE.InstancedMesh[];
  constructor(private road: FCRoad, name: string, cap: number) {
    this.lods = [0, 1, 2].map((l) => { const n = l ? cap : Math.min(cap, 40), g = dress(sculpt(road.sc, name, l), new Array(n).fill(0)), m = new THREE.InstancedMesh(g, road.bodyMat, n); (g.attributes.look as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.visible = false; m.renderOrder = [1, 14, 48][l]; road.scene.add(m); return m; });
  }
  begin() { for (const m of this.lods) m.count = 0; }
  put(at: THREE.Matrix4, look: number, d: number) {
    const near = this.road.detail.near; let l = d < near * 0.44 ? 0 : d < near * 1.15 ? 1 : 2; while (l < 2 && this.lods[l].count >= this.lods[l].instanceMatrix.count) l++;
    const m = this.lods[l]; if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, at); (m.geometry.attributes.look as THREE.InstancedBufferAttribute).setX(m.count++, look);
  }
  end() { for (const m of this.lods) { m.visible = m.count > 0; if (m.visible) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.look.needsUpdate = true; } } }
}

export class FCRoad {
  scene = new THREE.Scene();
  /** How much of the straight Goodluck to college stretch this ride builds. */
  readonly len: number;
  readonly bend: Bend;
  /** Turns and shifts whatever is being added, so one shop row serves both sides. */
  protected xf: THREE.Matrix4 | null = null;
  camera = new THREE.PerspectiveCamera(52, 1, 0.1, 900);
  protected t: Record<string, THREE.Texture> = {};
  protected m: Record<string, THREE.Material> = {};
  protected batch: Record<string, Geo[]> = {};
  protected boards: { text: string; bg: string; fg: string; w: number; h: number; m: THREE.Matrix4 }[] = [];
  paintMat!: THREE.MeshStandardMaterial;
  readonly palette = new Palette();
  readonly clock = { value: 0 };
  readonly bodyMat: THREE.Material;
  sc!: Sculpts;
  protected composer?: EffectComposer;
  /** People out walking; the ride moves them. */
  walkers: { name: string; x: number; z: number; dir: number; lean: number; look: number; home?: number }[] = [];
  detail = { ao: true, samples: 4, far: 260, near: 45, lite: false };
  protected env!: THREE.Texture;
  /** A lit surface. Plain chips get simple shading; the rest get the full physical model. */
  protected matt(p: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    if (!this.plain) return new THREE.MeshStandardMaterial(p);
    const q: Record<string, unknown> = { ...p }; for (const k of ["roughness", "metalness", "envMapIntensity", "envMap"]) delete q[k];
    return new THREE.MeshLambertMaterial(q as THREE.MeshLambertMaterialParameters) as unknown as THREE.MeshStandardMaterial;
  }
  protected fill!: THREE.HemisphereLight;
  rider = new THREE.Group();

  constructor(protected r: THREE.WebGLRenderer, protected shadowLength = 16384, readonly plain = false, readonly leg: Leg = FC_LEG) {
    this.len = leg.road ? 0 : Math.min(LEN, -leg.end); this.bend = new Bend(leg.top, leg.end, leg.road ?? "main");
    this.bodyMat = sculptMaterial(this.palette, this.clock, plain);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.02;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
  }

  async load(locate: (f: string) => string) {
    const L = new THREE.TextureLoader();
    const get = async (k: string, file: string, size: number, srgb = true) => {
      const t = await L.loadAsync(locate(file));
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1 / size, 1 / size);
      t.anisotropy = 12;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      this.t[k] = t;
    };
    await Promise.all([
      loadSculpts(locate).then((x) => { this.sc = x; }),
      ...([["asphalt", 4], ["plaster", 3.4], ["paver", 2], ["bark", 1.2], ["tile", 2]] as [string, number][]).flatMap(([k, s]) => [get(k, `${k}.jpg`, s), get(`${k}_n`, `${k}_n.jpg`, s, false)]),
      ...["rain", "ivy", "hedge"].map((k) => get(`leaf_${k}`, `leaf_${k}.webp`, 1)),
    ]);
    this.sky();
    this.materials();
    this.surface();
    this.build();
    this.me();
    this.setBodies();
    this.interiors();
    this.flush();
  }

  /** What stands along the street. */
  protected build() { if (this.len) { this.collegeSide(); this.shopSide(); this.lane(); } this.trees(); if (this.len) this.furniture(); this.traffic(); this.people(); }

  protected sky() {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { s: { value: SUN }, w: this.bend.uniforms.bC },
      vertexShader: "varying vec3 d;void main(){d=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}",
      fragmentShader: `varying vec3 d;uniform vec3 s;uniform vec4 w; float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float n(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(vec3(1.0,.90,.74),vec3(.14,.36,.84),pow(y,.45));float g=max(dot(v,s),0.);c+=vec3(1.,.82,.55)*(pow(g,7.)*.42+pow(g,90.)*1.6);
        vec2 p=vec2(v.x*w.z-v.z*w.w,v.z*w.z+v.x*w.w)/(y+.2)*1.3;float f=n(p)*.5+n(p*2.1)*.27+n(p*4.3)*.15+n(p*9.)*.08;c=mix(c,vec3(1.12,1.06,.98),smoothstep(.55,.80,f)*.55*smoothstep(.02,.2,y));gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }));
    dome.frustumCulled = false; dome.renderOrder = 500; // last, so only the gaps get painted
    this.scene.add(dome);
    // Light for reflections and shade: warm ground, green canopy, bright gaps of sky
    const e = new THREE.Scene();
    e.background = new THREE.Color("#7f8b78");
    const slab = (x: number, y: number, z: number, w: number, h: number, c: string, k: number) => {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
      q.position.set(x, y, z); q.lookAt(0, 0, 0); e.add(q);
    };
    slab(0, 9, 0, 5, 18, "#cfe2ff", 2.6); slab(0, 3.5, 11, 12, 6, "#ffeccb", 2.1); slab(0, 3.5, -11, 12, 6, "#e6efff", 1.9); slab(0, -5, 0, 26, 26, "#6d6257", 0.9); slab(-7, 7, 4, 2.4, 2.4, "#fff0d0", 14);
    const pm = new THREE.PMREMGenerator(this.r);
    this.env = this.scene.environment = pm.fromScene(e, 0.05).texture;
    this.scene.environmentIntensity = 0.62;
    this.scene.fog = new THREE.FogExp2("#d9cfba", this.plain ? 0.0062 : 0.0042);
    const sun = new THREE.DirectionalLight("#ffe3b8", 6.4);
    // One long shadow map, laid along the street and drawn once: sun, trees and buildings don't move
    const along = new THREE.Vector3(0, 0, 1).addScaledVector(SUN, -SUN.z).normalize(), T = this.leg.top, E = this.leg.end - 10, mid = (T + E) / 2, half = (T - E) / 2, off = 140 + half * 0.45;
    sun.target.position.set(0, 0, mid); sun.position.copy(SUN).multiplyScalar(off).add(sun.target.position); sun.castShadow = true;
    sun.shadow.mapSize.set(this.shadowLength, 1024); sun.shadow.camera.up.crossVectors(SUN, along); Object.assign(sun.shadow.camera, { left: -half - 20, right: half + 20, top: 34, bottom: -24, near: 20, far: off * 2 });
    sun.shadow.bias = -0.06 / (off * 2); sun.shadow.normalBias = 0.06; sun.shadow.radius = 1.8;
    this.scene.add(sun, sun.target, (this.fill = new THREE.HemisphereLight("#dfeaff", "#7a6a52", 0.38)));
  }

  protected materials() {
    const std = (k: string, rough: number, nk = 0.8) => this.matt({ map: this.t[k], normalMap: this.t[`${k}_n`], normalScale: new THREE.Vector2(nk, nk), vertexColors: true, roughness: rough });
    this.m = {
      plaster: Object.assign(std("plaster", 0.93), { color: new THREE.Color(1.75, 1.72, 1.66) }), paver: std("paver", 0.95), bark: std("bark", 0.96, 1.2), tile: std("tile", 0.85, 1),
      metal: this.matt({ vertexColors: true, roughness: 0.55, metalness: 0.25 }),
      dark: this.matt({ vertexColors: true, roughness: 0.9 }), warm: this.matt({ vertexColors: true, roughness: 0.9, emissive: "#c98a50", emissiveIntensity: 0.16 }), lamp: new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.4, 2.3, 2.1) }),
      cloth: this.matt({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }),
      slab: Object.assign(std("plaster", 0.93), { color: new THREE.Color(1.55, 1.52, 1.46), side: THREE.DoubleSide }),
      glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.07, metalness: 0.75, envMapIntensity: 1.7 }),
    };
    // Tin sheet: ribs, rust and a few posters are worked out from the UVs
    const tin = this.matt({ vertexColors: true, roughness: 0.6, metalness: 0.15, map: this.t.plaster, side: THREE.DoubleSide });
    tin.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", `vec2 q=vMapUv*3.4; vec3 g=texture2D(map,vMapUv*vec2(1.,.8)).rgb; diffuseColor.rgb*=mix(.62,1.06,g.r); float rib=fract(q.x*4.2); diffuseColor.rgb*=.72+.36*smoothstep(.0,.3,rib)*smoothstep(1.,.7,rib); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.10,.05),smoothstep(.55,.30,q.y)*.55*g.g); diffuseColor.rgb*=.93+.07*step(.03,fract(q.x/2.4));`)
        .replace("#include <normal_fragment_maps>", "{float a=(fract(vMapUv.x*3.4*4.2)-.5)*1.5; normal=normalize(normal+vec3(dFdx(vMapUv.x)>0.?a*.55:-a*.55,0.,0.));}");
    };
    this.m.tin = tin;
    // The Mutha: slow green water that takes the sky at a glance
    const water = this.matt({ vertexColors: true, roughness: 0.3 }); water.onBeforeCompile = (q) => { q.uniforms.clock = this.clock; q.vertexShader = q.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vQ;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvQ=position;");
      q.fragmentShader = q.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vQ; uniform float clock;").replace("#include <opaque_fragment>", "float f=pow(1.-clamp(normalize(vViewPosition).y*.0+abs(dot(normalize(vViewPosition),normalize(normal))),0.,1.),3.); float rp=sin(vQ.x*1.1+clock*.7+sin(vQ.z*.7)*2.)*sin(vQ.z*1.7-clock*.5+sin(vQ.x*.4)*2.); outgoingLight=mix(outgoingLight*.8,vec3(.42,.52,.56),clamp(f*.75+rp*.07,0.,.8));\n#include <opaque_fragment>"); }; this.m.water = water;
    this.paintMat = paintedMaterial(null);
    this.paintMat.envMapIntensity = 1;
    this.paintMat.roughness = 0.42;
    this.paintMat.side = THREE.DoubleSide;
  }

  protected add(k: string, g: Geo, hex?: string) { const m = metres(g, hex); if (this.xf) m.applyMatrix4(this.xf); (this.batch[k] ??= []).push(m); }

  /** One stretch of road's worth of something; stretches far from the rider aren't drawn. */
  protected place(m: THREE.Mesh, near = -1, far = 260) {
    m.castShadow = true; m.receiveShadow = !(this.plain && (m.material as THREE.Material).alphaTest > 0);
    if ((m as THREE.InstancedMesh).isInstancedMesh) { (m as THREE.InstancedMesh).computeBoundingSphere(); }
    else m.geometry.computeBoundingSphere();
    const b = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).boundingSphere! : m.geometry.boundingSphere!;
    m.frustumCulled = false; this.cells.push({ m, c: b.center.clone(), z: b.center.z, r: b.radius, near, far }); this.scene.add(m);
  }
  protected cells: { m: THREE.Object3D; c: THREE.Vector3; z: number; r: number; near: number; far: number }[] = [];
  /** Copies of one shape, split by stretch, with an optional lighter shape for far away. */
  protected scatter(g: Geo, mat: THREE.Material, at: THREE.Matrix4[], far?: Geo, extra?: (g: Geo, idx: number[]) => Geo, cut = 45) {
    const cells: Record<number, number[]> = {}; at.forEach((m, i) => (cells[Math.floor(m.elements[14] / CELL)] ??= []).push(i));
    for (const idx of Object.values(cells)) for (const [q, lod] of [[g, 0], [far, 1]] as [Geo | undefined, number][]) {
      if (!q) continue; const m = new THREE.InstancedMesh(extra ? extra(q, idx) : q, mat, idx.length); idx.forEach((k, i) => m.setMatrixAt(i, at[k]));
      this.place(m, lod ? cut : -1, far && !lod ? cut : 260);
    }
  }

  protected flush() {
    for (const [k, list] of Object.entries(this.batch)) {
      const cells: Record<number, Geo[]> = {};
      for (const g of list) { g.computeBoundingBox(); const b = g.boundingBox!; (cells[Math.floor((b.min.z + b.max.z) / 2 / CELL)] ??= []).push(g); }
      for (const l of Object.values(cells)) this.place(new THREE.Mesh(pack(mergeGeometries(l)!, k), this.m[k]));
    }
    // All shop boards share one picture
    const slot = new Map<string, number>(); for (const b of this.boards) { const k = [b.text, b.bg, b.fg, (b.w / b.h).toFixed(1)].join(); if (!slot.has(k)) slot.set(k, slot.size); }
    const c = document.createElement("canvas"), W = 1024, H = 128, n = slot.size;
    c.width = W * 2; c.height = H * Math.ceil(n / 2);
    const g = c.getContext("2d")!;
    const geos = this.boards.map((b) => { const i = slot.get([b.text, b.bg, b.fg, (b.w / b.h).toFixed(1)].join())!;
      const x = (i % 2) * W, y = Math.floor(i / 2) * H;
      g.save(); g.beginPath(); g.rect(x, y, W, H); g.clip();
      g.fillStyle = b.bg; g.fillRect(x, y, W, H);
      const px = Math.min(1, (b.w / b.h) / 8);
      g.fillStyle = b.fg; g.textAlign = "center"; g.textBaseline = "middle"; g.font = '800 88px "Baloo 2","Nirmala UI",sans-serif';
      g.translate(x + W / 2, y + H * 0.56); g.scale(1 / px, 1); g.fillText(b.text, 0, 0, W * px * 0.92); g.restore();
      g.globalAlpha = 0.16; for (let k = 0; k < 26; k++) { g.fillStyle = R(k + i) > 0.5 ? "#000" : "#6b5a40"; g.fillRect(x + R(k + i * 3) * W, y, 1 + R(k) * 5, H * R(k + 9)); } g.globalAlpha = 1;
      const q = new THREE.PlaneGeometry(b.w, b.h), uv = q.attributes.uv;
      for (let k = 0; k < 4; k++) uv.setXY(k, (x + uv.getX(k) * (W - 4) + 2) / c.width, 1 - (y + (1 - uv.getY(k)) * (H - 4) + 2) / c.height);
      return q.applyMatrix4(b.m);
    });
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 12;
    const mesh = new THREE.Mesh(mergeGeometries(geos)!, this.matt({ map: t, roughness: 0.6, side: THREE.DoubleSide, emissiveMap: t, emissive: "#ffffff", emissiveIntensity: 0.10 }));
    mesh.castShadow = mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  protected board(text: string, bg: string, fg: string, w: number, h: number, x: number, y: number, z: number, ry: number, rz = 0) {
    this.boards.push({ text, bg, fg, w, h, m: new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, ry, rz)).setPosition(x, y, z) }); if (this.xf) this.boards[this.boards.length - 1].m.premultiply(this.xf);
  }

  protected surface() {
    const road = this.ribbon();
    const m = this.matt({ color: new THREE.Color().setScalar((this.plain ? 1.55 : 1) * (this.leg.id === "fc" ? 1 : 1.8)), map: this.t.asphalt, normalMap: this.t.asphalt_n, roughness: 0.88 });
    m.normalScale.set(0.9, 0.9);
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP=position;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vP; float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float nz(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);} float wet;`)
        .replace("#include <map_fragment>", /* glsl */ `
          vec3 a=texture2D(map,vP.xz*.25).rgb, b=texture2D(map,vP.zx*.083+.37).rgb; vec3 c=a*(.55+b*3.1);
          float x=vP.x,z=vP.z; float n=nz(vP.xz*.5)*.6+nz(vP.xz*1.7)*.4;
          // Tyres polish two tracks in each lane; oil drips between them
          float lane=abs(fract((x+6.)/4.)-.5)*4.; c*=1.+.13*smoothstep(.5,.0,abs(lane-.85)); c*=1.-.20*smoothstep(.55,.0,lane)*n;
          // Repairs: darker rectangles with sealed edges
          vec2 pc=vec2(floor((x+6.)/3.1),floor(z/11.)); vec2 pf=vec2(fract((x+6.)/3.1)*3.1,fract(z/11.)*11.); float on=step(.70,h1(pc)); vec2 lo=vec2(.3,1.+h1(pc+2.)*3.), hi=vec2(2.7,5.+h1(pc+5.)*5.); float ins=on*step(lo.x,pf.x)*step(pf.x,hi.x)*step(lo.y,pf.y)*step(pf.y,hi.y); c*=1.-.24*ins;
          float ed=min(min(abs(pf.x-lo.x),abs(pf.x-hi.x)),min(abs(pf.y-lo.y),abs(pf.y-hi.y))); c*=1.-.4*on*ins*smoothstep(.06,.02,ed);
          // Dust gathers at the edges
          float ex=x<-6.2?0.:abs(x); float side=smoothstep(4.2,6.6,ex+n*1.4); vec3 dust=vec3(.215,.19,.155)*(.7+.6*a.r*3.); c=mix(c,dust,side*.42);
          // Paint, worn through
          float worn=smoothstep(.28,.62,n+a.r*.9); vec3 wp=vec3(.66,.64,.58);
          float line=smoothstep(.075,.055,abs(x-5.25))+smoothstep(.075,.055,abs(x+5.35)); float dash=(smoothstep(.07,.05,abs(x-1.75))+smoothstep(.07,.05,abs(x+1.8)))*step(fract(z/6.),.36);
          c=mix(c,wp,clamp(line+dash,0.,1.)*worn*.86);
          // Zebra crossing by the gate
          float zb=(${this.leg.zebra.map((z) => `step(abs(z-(${z.toFixed(1)})),2.2)`).join("+") || "0."})*step(abs(x),5.1)*step(fract(x/1.02),.52); c=mix(c,wp,zb*worn*.8);
          float ao=1.-.42*smoothstep(-5.7,-6.12,x); c*=ao; diffuseColor.rgb=c;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor=.90-.16*smoothstep(.5,.0,abs(abs(fract((vP.x+6.)/4.)-.5)*4.-.85));");
    };
    const g = new THREE.Mesh(road, m);
    g.receiveShadow = true; g.frustumCulled = false;
    g.renderOrder = 400;
    this.scene.add(g);
    // Raised footpaths behind black and yellow kerbs
    for (const [x0, x1, kerb, runs] of [[-10.9, -6.15, -6.05, this.leg.west], [8.75, 12.6, 8.65, this.leg.east]] as [number, number, number, Run[]][]) for (const [a, b, o = 0] of runs) {
      for (let z = a; z > b; z -= CELL) { const e = Math.max(b, z - CELL); this.add("paver", cube(x1 - x0, 0.2, z - e, (x0 + x1) / 2 + (x0 < 0 ? -o : o), 0.085, (z + e) / 2), "#e9e2d6"); }
      for (let z = a; z > b; z -= 1.05) this.add("plaster", new THREE.BoxGeometry(0.22, 0.27, 1.02).translate(kerb + (x0 < 0 ? -o : o) + (R(z) - 0.5) * 0.02, 0.09 + (R(z + 3) - 0.5) * 0.02, z - 0.5), Math.round(z / 1.05) % 2 ? "#e0a019" : "#232220");
    }
    // Fallen leaves
    const lg = new THREE.PlaneGeometry(0.05, 0.02).rotateX(-Math.PI / 2), lm = this.matt({ roughness: 0.9, side: THREE.DoubleSide }), o = new THREE.Object3D();
    for (let z0 = this.leg.top - 10, c = 0; z0 > this.leg.end; z0 -= CELL, c += 700) {
      if (z0 < RIVER.from + 40 && z0 > RIVER.to) continue; const n = 560, lf = new THREE.InstancedMesh(lg, lm, n);
      for (let k = 0; k < n; k++) { const i = k + c, q = R(i + 2) ** 2, w = R(i) > 0.42, x = w ? (R(i + 7) > 0.5 ? -5.9 + q * 3 : 8.4 - q * 3.4) : R(i + 11) * 22 - 10.5, z = z0 - R(i + 5) * CELL;
        o.position.set(x, this.ground(x, z) + 0.012, z); o.rotation.set(R(i) * 0.5, R(i + 1) * 6, R(i + 4) * 0.5); o.scale.setScalar(0.7 + R(i + 8)); o.updateMatrix(); lf.setMatrixAt(k, o.matrix); lf.setColorAt(k, new THREE.Color(pick(["#6a5226", "#80692f", "#4f431e", "#5e3a1e", "#6d6a30"], i))); }
      this.place(lf, -1, 60); lf.castShadow = false;
    }
  }

  /** The ground as one long ribbon that follows the road, pulled in on the inside of tight bends so it never folds over itself. */
  protected ribbon() {
    const { top, end } = this.leg, S = 2, C = [1, 0.35, 0.12, 0.05], cols = 9, n = Math.ceil((top + 60 - end + 240) / S), pos: number[] = [], idx: number[] = [], wide = (z: number, s: number) => { let k = 0; for (let q = -18; q <= 18; q += 6) k = Math.max(k, (this.bend.turn(z + q)) * s); const w = Math.min(130, 0.9 / Math.max(k, 1e-4)), over = Math.min(Math.abs(z - RIVER.from), Math.abs(z - RIVER.to)), mid = z < RIVER.from && z > RIVER.to; return mid ? 13.4 : over < S ? 13.4 : w; };
    for (let i = 0; i <= n; i++) { const z = top + 60 - i * S; const l = wide(z, -1), q = wide(z, 1); for (const x of [...C.map((c) => -Math.max(l * c, Math.min(l, c * 60))), 0, ...C.slice().reverse().map((c) => Math.max(q * c, Math.min(q, c * 60)))]) pos.push(x, 0, z); if (i < n) for (let k = 0; k < cols - 1; k++) { const a = i * cols + k, b = a + cols; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
    const g = new THREE.BufferGeometry(), nor = new Float32Array(pos.length), uv = new Float32Array((pos.length / 3) * 2); for (let i = 0; i < pos.length / 3; i++) { nor[i * 3 + 1] = 1; uv[i * 2] = pos[i * 3]; uv[i * 2 + 1] = pos[i * 3 + 2]; }
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }

  /** Leaf cards facing out of a shape, lit as one soft mass. */
  protected leaves(key: string, cards: { p: THREE.Vector3; n: THREE.Vector3; s: number; tone: number }[]) {
    const n = cards.length, pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), uv = new Float32Array(n * 8), col = new Float32Array(n * 12), idx = new Uint32Array(n * 6);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), f = new THREE.Vector3(), v = new THREE.Vector3();
    cards.forEach((c, i) => {
      f.set(c.n.x + (R(i) - 0.5) * 1.5, c.n.y + (R(i + 0.3) - 0.5) * 1.5, c.n.z + (R(i + 0.6) - 0.5) * 1.5).normalize();
      a.crossVectors(Math.abs(f.y) > 0.95 ? a.set(1, 0, 0).clone() : up, f).normalize(); b.crossVectors(f, a);
      const r = R(i + 0.9) * 6.283, cs = Math.cos(r) * c.s / 2, sn = Math.sin(r) * c.s / 2;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y], k) => {
        v.copy(c.p).addScaledVector(a, x * cs - y * sn).addScaledVector(b, x * sn + y * cs);
        pos.set([v.x, v.y, v.z], (i * 4 + k) * 3); nor.set([c.n.x, c.n.y, c.n.z], (i * 4 + k) * 3); uv.set([(x + 1) / 2, (y + 1) / 2], (i * 4 + k) * 2); col.set([c.tone, c.tone, c.tone * 0.96], (i * 4 + k) * 3);
      });
      idx.set([0, 1, 2, 0, 2, 3].map((k) => i * 4 + k), i * 6);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    void key;
    return g;
  }

  protected foliage(key: string, cards: { p: THREE.Vector3; n: THREE.Vector3; s: number; tone: number }[], glow: number) {
    if (this.xf) for (const c of cards) { c.p.applyMatrix4(this.xf); c.n.transformDirection(this.xf); }
    const m = this.leafMat(key, glow), cells: Record<number, typeof cards> = {}; for (const c of cards) (cells[Math.floor(c.p.z / CELL)] ??= []).push(c);
    for (const c of Object.values(cells)) this.place(new THREE.Mesh(pack(this.leaves(key, c)), m));
  }

  protected leafMat(key: string, glow: number) {
    const m = this.matt({ color: this.plain ? "#c2c8ac" : "#ffffff", map: this.t[`leaf_${key}`], alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, vertexColors: true, roughness: 0.62 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uS = { value: SUN }; s.uniforms.clock = this.clock;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWn; uniform float clock;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWn=normalize(mat3(modelMatrix)*\n#ifdef USE_INSTANCING\nmat3(instanceMatrix)*\n#endif\nnormal); transformed.xz+=vec2(sin(clock*1.7+position.x*1.3+position.y),cos(clock*1.3+position.z*1.1))*.035;");
      // One normal for both sides, and light that comes through the leaf
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWn; uniform vec3 uS;")
        .replace("#include <normal_fragment_begin>", "vec3 normal=normalize((viewMatrix*vec4(normalize(vWn),0.)).xyz); vec3 nonPerturbedNormal=normal;")
        .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\nfloat th=.5-.5*dot(normalize(vWn),uS); reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.25,1.25,.35)*${glow.toFixed(2)}*(.25+th)*pow(max(dot(-normalize(vViewPosition),normalize((viewMatrix*vec4(uS,0.)).xyz))*.5+.5,0.),2.);`);
    };
    return m;
  }

  protected forest!: { wood: Geo; leaf: Geo; thin: { wood: Geo; leaf: Geo } }[]; protected leafM!: THREE.Material;
  protected trees() {
    const kinds = (this.forest = [0, 1, 2].map((k) => ({ ...this.rainTree(k * 91 + 7), thin: this.rainTree(k * 91 + 7, true) }))), leafM = (this.leafM = this.leafMat("rain", 1.15));
    if (!this.len) return; const spots: [number, number, number, number, number][] = [];
    // Along both kerbs: these make the tunnel
    for (let i = 0; i < 68 && 10 - i * 13.4 > -this.len - (this.leg.end < -LEN ? 0 : 40); i++) {
      const z = 4 - i * 13.4 + (R(i) - 0.5) * 4, e = z - 6 + (R(i + 5) - 0.5) * 3;
      if (inside(z, this.leg.west, 3) || z < -this.len) spots.push([-7.0 - R(i + 1) * 0.5, z, 0.92 + R(i + 2) * 0.3, R(i + 3) * 6.28, -1]);
      // Keep the famous fronts clear enough to be seen
      if (R(i + 40) > 0.14 && (inside(e, this.leg.east, 3) || e < -this.len) && ![PLACES.wadeshwar, PLACES.roopali, PLACES.vaishali].some((q) => Math.abs(q - e) < 7)) spots.push([9.6 + R(i + 4) * 0.4, e, 0.8 + R(i + 6) * 0.32, R(i + 7) * 6.28, 1]);
    }
    // Behind the college fence
    for (let i = 0; i < 100; i++) { const z = -36 - R(i + 61) * (this.len - 36), x = -15 - R(i + 60) * 24; if (Math.abs(z - PLACES.gate) < 9 || Math.abs(z + 243) < 8 || (z > -238 && x < -19)) continue; spots.push([x, z, 0.9 + R(i + 62) * 0.55, R(i + 63) * 6.28, 0]); }
    for (let i = 0; i < 26; i++) spots.push([31 + R(i + 80) * 16, 10 - R(i + 81) * this.len, 1 + R(i + 82) * 0.4, R(i + 83) * 6.28, 0]);
    kinds.forEach((kd, k) => {
      const o = new THREE.Object3D(), at = spots.filter((_, i) => i % 3 === k).map(([px, z, q, a, lean], i) => { o.position.set(px, 0.12, z); o.rotation.set(0, a, lean * 0.05); o.scale.set(q, q * (0.95 + R(i) * 0.15), q); o.updateMatrix(); return o.matrix.clone(); });
      this.scatter(kd.wood, this.m.bark, at, kd.thin.wood, undefined, 46); this.scatter(kd.leaf, leafM, at, kd.thin.leaf, undefined, 46);
    });
  }

  /** A rain tree: a stout trunk that forks low, long limbs, and a wide flat crown. */
  protected rainTree(seed: number, thin = false) {
    const wood: Geo[] = [], tips: { p: THREE.Vector3; r: number }[] = [];
    const grow = (a: THREE.Vector3, d: THREE.Vector3, len: number, r: number, depth: number, id: number) => {
      const pts = [a.clone()], dir = d.clone(), n = 5;
      for (let i = 1; i <= n; i++) { dir.add(new THREE.Vector3((R(id + i) - 0.5) * 0.36, (R(id + i + 0.4) - 0.42) * 0.22, (R(id + i + 0.7) - 0.5) * 0.36)).normalize(); pts.push(pts[i - 1].clone().addScaledVector(dir, len / n)); }
      const curve = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(curve, thin ? (depth === 4 ? 8 : 2) : depth === 4 ? 26 : depth > 1 ? n + 2 : 4, r, thin ? (depth > 2 ? 6 : 3) : depth > 2 ? 10 : depth > 1 ? 6 : 4, false), p = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) { const t = uv.getX(i), c = curve.getPointAt(Math.min(1, t)), k = 1 - 0.42 * t + (depth === 4 ? 0.55 * Math.pow(1 - t, 5) : 0) + 0.06 * Math.sin(uv.getY(i) * 25 + id); p.setXYZ(i, c.x + (p.getX(i) - c.x) * k, c.y + (p.getY(i) - c.y) * k, c.z + (p.getZ(i) - c.z) * k); uv.setXY(i, uv.getY(i) * Math.max(1.2, r * 6.3), t * len); }
      const q = g.toNonIndexed(); q.computeVertexNormals();
      const col = new Float32Array(q.attributes.position.count * 3);
      for (let i = 0; i < col.length / 3; i++) { const y = q.attributes.position.getY(i); const c = depth === 4 && y < 0.62 ? [4.6, 0.72, 0.42] : depth === 4 && y < 1.22 ? [7.5, 7.8, 8.6] : [1.15, 1.08, 1.0]; col.set(c, i * 3); }
      q.setAttribute("color", new THREE.BufferAttribute(col, 3));
      if (!thin || depth) wood.push(q);
      const end = pts[n];
      if (depth <= 1) for (let i = 2; i <= n; i++) tips.push({ p: pts[i], r: depth ? 1.0 : 1.3 });
      if (!depth) return;
      const kids = depth === 4 ? 3 : 2 + (R(id + 9) > 0.45 ? 1 : 0);
      for (let i = 0; i < kids; i++) {
        const t = (i / kids) * 6.283 + R(id + i * 3) * 1.4, sp = depth === 4 ? 0.72 : 0.78;
        const nd = dir.clone().multiplyScalar(1 - sp * 0.4).add(new THREE.Vector3(Math.cos(t) * sp, depth > 2 ? 0.55 : 0.16, Math.sin(t) * sp)).normalize();
        grow(end, nd, len * (depth === 4 ? 1.0 : 0.86), r * 0.58, depth - 1, id * 1.7 + i * 13 + depth);
      }
    };
    grow(new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0.05, 1, 0.03), 3.9, 0.33, 4, seed);
    const c = new THREE.Vector3(); tips.forEach((t) => c.add(t.p)); c.multiplyScalar(1 / tips.length); c.y -= 2.6;
    const cards: { p: THREE.Vector3; n: THREE.Vector3; s: number; tone: number }[] = [];
    tips.forEach((t, i) => { for (let k = 0; k < 13; k += thin ? 2.6 : 1) { const id = i * 9.7 + k * 3.1 + seed; const p = t.p.clone().add(new THREE.Vector3((R(id) - 0.5) * 2 * t.r, (R(id + 0.2) - 0.35) * 0.9, (R(id + 0.5) - 0.5) * 2 * t.r)); const n = p.clone().sub(c).normalize(); cards.push({ p, n, s: (1.05 + R(id + 0.8) * 0.7) * (thin ? 1.5 : 1), tone: 0.34 + 0.42 * R(id + 0.9) + 0.24 * Math.max(0, n.y) }); } });
    return { wood: mergeGeometries(wood)!, leaf: this.leaves("rain", cards) };
  }

  protected collegeSide() {
    this.goodluck();
    type Card = { p: THREE.Vector3; n: THREE.Vector3; s: number; tone: number };
    const wall = (z: number) => z < -248 && inside(z, this.leg.west);
    // Ranade Institute's compound: a plain wall with railings, old blocks and trees behind
    for (let z = -23; z > -Math.min(238, this.len); z -= 5) { this.add("plaster", cube(0.3, 1.15, 4.96, -11.1, 0.75, z - 2.5), "#cdbf9f"); this.add("plaster", cube(0.42, 2.1, 0.42, -11.1, 1.2, z), "#b9a988"); for (let q = 1; q < 20; q++) this.add("metal", cube(0.022, 0.85, 0.022, -11.1, 1.75, z - q * 0.25), "#2b2f2e"); this.add("metal", cube(0.04, 0.05, 4.9, -11.1, 2.1, z - 2.5), "#2b2f2e"); }
    // The college's tin fence, half eaten by creeper
    if (this.len > 248) for (const [a, b] of [[-248, -609], [-627, -this.len]]) for (let z = a; z > b; z -= CELL) { const e = Math.max(b, z - CELL); this.add("tin", new THREE.PlaneGeometry(z - e, 2.5).rotateY(Math.PI / 2).translate(-10.95, 1.42, (z + e) / 2), "#3f7a5a"); this.add("dark", cube(1.5, 0.06, z - e, -7.2, 0.19, (z + e) / 2), "#4a3726"); this.add("dark", cube(0.7, 0.58, z - e, -7.55, 0.42, (z + e) / 2), "#26331a"); }
    for (let z = -248; z > -this.len; z -= 2.4) if (wall(z)) this.add("metal", cube(0.06, 2.6, 0.06, -11.0, 1.4, z), "#2c4a3a");
    const ivy: Card[] = [], hd: Card[] = [], span = Math.max(0, this.len - 248);
    for (let i = 0; span && i < 17000; i++) { const z = -248.4 - R(i) * span; if (!wall(z)) continue; const cover = 0.35 + 0.65 * Math.abs(Math.sin(z * 0.075 + 1.2)) * (0.6 + 0.4 * Math.sin(z * 0.31)), drop = R(i + 0.4) ** 1.5 * 2.3 * cover; ivy.push({ p: new THREE.Vector3(-10.86 + R(i + 0.2) * 0.22 + (drop < 0.3 ? 0.14 : 0), 2.86 - drop + (R(i + 0.7) < 0.3 ? 0.2 : 0), z), n: new THREE.Vector3(0.82, 0.5, (R(i) - 0.5) * 0.4).normalize(), s: 0.5 + R(i + 0.9) * 0.38, tone: 0.65 + 0.6 * R(i + 0.5) }); }
    for (let i = 0; span && i < 42000; i++) { const z = -248.4 - R(i + 0.1) * span; if (!wall(z)) continue; const f = R(i + 0.3), y = R(i + 0.5), top = f < 0.45, n = top ? new THREE.Vector3(0.1, 1, 0) : new THREE.Vector3(f < 0.8 ? 1 : -1, 0.35, 0), b = 0.09 * Math.sin(z * 2.1) + 0.05 * Math.sin(z * 5.3); hd.push({ p: new THREE.Vector3(top ? -7.55 + (R(i + 0.7) - 0.5) * 0.8 : n.x > 0 ? -7.12 + R(i + 0.8) * 0.05 : -7.98, top ? 0.84 + b + R(i) * 0.06 : 0.25 + y * 0.62, z), n: n.normalize(), s: 0.30 + R(i + 0.9) * 0.16, tone: (0.45 + 0.6 * (top ? 1 : y)) * (0.8 + 0.4 * R(i + 0.6)) }); }
    this.foliage("ivy", ivy, 0.8); this.foliage("hedge", hd, 0.7);
    if (this.len > 640) this.gate();
  }

  /** The main gate: two tall pale posts carrying a gently curved stone-brown beam, black bollards in front, trees down the drive. */
  protected gate() {
    const z = PLACES.gate, x = -11.4, beam = new THREE.Shape(), a = 5.6;
    for (const e of [-1, 1]) { this.add("plaster", cube(0.85, 5.6, 1.0, x, 2.8, z + e * 4.6), "#cfc9ba"); this.add("plaster", cube(1.05, 0.7, 1.2, x, 0.35, z + e * 4.6), "#8b8578"); this.add("metal", cube(0.05, 1.5, 0.75, x + 0.46, 2.0, z + e * 4.6), "#7a4a3a"); this.add("dark", cube(0.6, 3.0, 2.2, x - 0.1, 1.5, z + e * 6.5), "#5d584e"); }
    beam.moveTo(-a, 0); beam.quadraticCurveTo(0, 1.1, a, 0); beam.lineTo(a, 1.45); beam.quadraticCurveTo(0, 2.55, -a, 1.45); beam.closePath();
    this.add("plaster", new THREE.ExtrudeGeometry(beam, { depth: 0.9, bevelEnabled: false, curveSegments: 24 }).rotateY(Math.PI / 2).translate(x - 0.45, 5.1, z), "#5f564b");
    this.board("फर्ग्युसन महाविद्यालय", "#6a6055", "#f1ede2", 3.4, 0.62, x + 0.47, 6.28, z + 2.6, Math.PI / 2, 0.11); this.board("FERGUSSON COLLEGE", "#6a6055", "#f1ede2", 3.4, 0.62, x + 0.47, 6.28, z - 2.6, Math.PI / 2, -0.11);
    this.add("plaster", new THREE.CylinderGeometry(0.42, 0.42, 0.06, 24).rotateZ(Math.PI / 2).translate(x + 0.47, 6.5, z), "#d8d2c2");
    for (let q = -5; q <= 5; q++) { this.add("metal", new THREE.CylinderGeometry(0.11, 0.12, 0.95, 14).translate(-6.6, 0.48, z + q * 1.25), "#1a1b1d"); this.add("metal", new THREE.CylinderGeometry(0.113, 0.115, 0.09, 14).translate(-6.6, 0.78, z + q * 1.25), "#c33a22"); }
    for (const e of [-1, 1]) for (let q = 0; q < 11; q++) this.add("metal", cube(0.035, 1.5, 0.035, x - 0.6 - q * 0.33, 0.95, z + e * 3.9), "#c9a63a");
    this.add("dark", cube(60, 0.03, 8, -42, 0.02, z), "#6b655c");
    this.add("plaster", cube(2, 2.6, 2, -14.5, 1.3, z - 7), "#d9cfb8"); this.add("tin", new THREE.PlaneGeometry(2.8, 2.8).rotateX(-Math.PI / 2).translate(-14.5, 2.75, z - 7), "#8a4a34");
  }

  protected shopSide() {
    let z = 14, i = 0;
    const names: [string, string, string][] = [["कॉलेज कॅफे", "#1d1a18", "#f6c945"], ["DENIM ADDA", "#1a2f7a", "#ffffff"], ["चहा  वडापाव", "#c9240f", "#ffe75a"], ["मोमोज कॉर्नर", "#0d6b45", "#fff6d8"], ["FOOTWEAR  चप्पल", "#e9e4da", "#b3121b"], ["पुस्तक घर", "#7a1548", "#ffe2a0"], ["JUNK JEWELLERY", "#f2a7c3", "#5a1036"], ["सँडविच पॉइंट", "#f2b705", "#1a1a1a"], ["T-SHIRTS ₹199", "#d9201a", "#ffffff"], ["आईस्क्रीम", "#1f86c9", "#ffffff"], ["BAGS & BELTS", "#2b2b2e", "#ff8a1f"], ["झेरॉक्स  XEROX", "#ffd400", "#111111"]];
    const F = 12.7; // shop fronts
    const V = (g: Geo) => g;
    const marks = [["wadeshwar", 26], ["roopali", 17], ["vaishali", 16]].map(([k, w]) => ({ k: k as "wadeshwar" | "roopali" | "vaishali", w: w as number, z: PLACES[k as "vaishali"] })).filter((q) => q.z - q.w > -this.len);
    while (z > -this.len + 8) {
      const gap = this.leg.east.find(([a], q) => q > 0 && z > a && z <= this.leg.east[q - 1][1] + 0.5); if (gap) { z = gap[0]; continue; }
      const next = marks.find((q) => q.z + q.w / 2 < z + 0.01), end = Math.max(next ? next.z + next.w / 2 : -this.len, this.leg.east.find(([a, b]) => z <= a && z > b)![1]), room = z - end, here = next && room < 0.6 ? next : undefined;
      if (here) z = here.z + here.w / 2;
      const want = pick(["flats", "low", "flats", "offices", "low"], i * 7.3), base = want === "low" ? 6 + R(i) * 4 : 11 + R(i) * 7;
      const kind = here ? here.k : i === 0 ? "glass" : want, w = here ? here.w : room - base < 6 ? room - 0.3 : base, zc = z - w / 2, seed = i * 53;
      if (kind === "vaishali") this.vaishali(F, zc, w); else if (kind === "wadeshwar") this.wadeshwar(F, zc, w); else if (kind === "roopali") this.roopali(F, zc, w);
      else {
        const floors = kind === "low" ? 1 : kind === "glass" ? 5 : 2 + Math.floor(R(i + 3) * 3), fh = 3.15, H = 3.6 + (floors - 1) * fh + 0.4, D = 11;
        const wall = pick(["#e9dfca", "#d8c6a4", "#e6d2c6", "#c9d3cf", "#ddd9cf", "#d9b99a", "#c7cfdb"], seed);
        const back = F + 0.9;
        if (H > 5) this.add("plaster", cube(D, H - 3.6, w - 0.3, back + D / 2, 3.6 + (H - 3.6) / 2, zc), wall);
        else this.add("plaster", cube(D, 0.5, w - 0.2, back + D / 2 - 0.4, 3.55, zc), wall);
        this.add("plaster", cube(0.2, 0.75, w - 0.3, back + 0.05, H + 0.3, zc), wall);
        // Shops
        const n = Math.max(1, Math.round(w / 4.3)), bw = (w - 0.3) / n;
        for (let k = 0; k <= n; k++) this.add("plaster", cube(0.5, 3.6, 0.32, back - 0.1, 1.8, zc - w / 2 + 0.15 + k * bw), wall);
        for (let k = 0; k < n; k++) {
          const bz = zc - w / 2 + 0.15 + (k + 0.5) * bw, id = seed + k * 11, [t, bg, fg] = names[(i * 3 + k * 5) % names.length];
          this.add("dark", cube(0.1, 3, bw, back + 3.4, 1.6, bz), "#3a322b"); this.add("dark", cube(3.6, 0.06, bw, back + 1.7, 3.0, bz), "#4a443d"); this.add("paver", cube(3.7, 0.08, bw, back + 1.7, 0.2, bz), "#cfc6b8");
          this.add("lamp", cube(1.7, 0.05, 0.1, back + 0.9, 2.93, bz), "#fff3dc"); this.interior(t, back, bz, bw, id);
          this.board(t, bg, fg, bw - 0.35, 0.85, back - 0.42, 3.42 + R(id) * 0.1, bz, -Math.PI / 2, 0); this.add("metal", cube(0.14, 0.92, bw - 0.3, back - 0.33, 3.42, bz), "#4b4a48");
          if (R(id + 2) > 0.35) { const aw = new THREE.PlaneGeometry(1.9, bw - 0.2, 6, 6).rotateX(-Math.PI / 2), p = aw.attributes.position; for (let v = 0; v < p.count; v++) p.setY(v, -(p.getX(v) < 0 ? 0 : 0) + (p.getX(v) + 0.95) * 0.27 + Math.sin(p.getZ(v) * 3 + id) * 0.04 - Math.sin(((p.getX(v) + 0.95) / 1.9) * Math.PI) * 0.09); this.add("cloth", V(aw.translate(back - 1.5, 2.42, bz)), pick(["#2456a8", "#b8321f", "#d9a01f", "#2f7a55", "#5a6a7a"], id + 4)); for (const e of [-1, 1]) this.add("metal", cube(0.04, 2.4, 0.04, back - 2.4, 1.35, bz + e * (bw / 2 - 0.2)), "#8d8f92"); }
          // Rails of clothes and stools spill on to the footpath
          if (SHOP[t] === 0 || SHOP[t] === 5) { this.add("metal", cube(0.03, 0.03, 1.7, back - 1.5, 1.72, bz), "#9a9da2"); for (const e of [-0.85, 0.85]) this.add("metal", cube(0.03, 1.55, 0.03, back - 1.5, 0.95, bz + e), "#9a9da2"); for (let q = 0; q < 17; q++) this.add("cloth", new THREE.PlaneGeometry(0.46, 0.78 + R(q + id) * 0.3).rotateY(0.14 * (R(q) - 0.5)).translate(back - 1.5, 1.27, bz - 0.8 + q * 0.1), pick(["#d23b2e", "#f0c33c", "#3a6ea5", "#f1ece0", "#20222a", "#9a4f9e", "#59a36a", "#e88a5a", "#7fb4cf"], id + q)); }
        }
        // Flats above: windows, sunshades, grilles, ACs, washing
        for (let f = 1; f < floors; f++) {
          const y = 3.6 + (f - 1) * fh, nw = Math.max(2, Math.round(w / 3.2)), ww = (w - 0.6) / nw;
          if (kind === "glass") { this.add("glass", cube(0.12, fh - 0.12, w - 0.5, back - 0.06, y + fh / 2, zc), "#4f86b5"); for (let k = 0; k <= nw * 2; k++) this.add("metal", cube(0.09, fh, 0.05, back - 0.14, y + fh / 2, zc - w / 2 + 0.3 + (k * ww) / 2), "#9fb0bd"); this.add("metal", cube(0.12, 0.12, w - 0.4, back - 0.13, y + 0.06, zc), "#c2ccd4"); continue; }
          this.add("plaster", cube(0.24, 0.16, w - 0.3, back - 0.08, y + 0.02, zc), "#bdb3a2");
          for (let k = 0; k < nw; k++) {
            const wz = zc - w / 2 + 0.3 + (k + 0.5) * ww, id = seed + f * 17 + k * 5, bal = kind === "flats" && R(id) > 0.45;
            if (bal) {
              this.add("dark", cube(0.1, 2.3, ww * 0.7, back - 0.01, y + 1.3, wz), "#2f2a26"); this.add("plaster", cube(1.15, 0.14, ww * 0.86, back - 0.55, y + 0.08, wz), "#cfc5b2"); this.add("plaster", cube(1.2, 0.1, ww * 0.9, back - 0.55, y + fh - 0.08, wz), wall);
              for (let b = 0; b < 15; b++) this.add("metal", cube(0.022, 0.92, 0.022, back - 1.08, y + 0.6, wz + (b / 14 - 0.5) * ww * 0.82), "#33383a"); this.add("metal", cube(0.05, 0.05, ww * 0.86, back - 1.08, y + 1.08, wz), "#33383a");
              if (R(id + 1) > 0.3) for (let b = 0; b < 6; b++) this.add("cloth", new THREE.PlaneGeometry(0.42 + R(b + id) * 0.2, 0.7 + R(b) * 0.5).rotateY(-Math.PI / 2 + (R(b + id) - 0.5) * 0.3).translate(back - 0.8, y + 1.75, wz + (b / 5 - 0.5) * ww * 0.66), pick(["#e9e4da", "#c8432f", "#3f6fa3", "#e5b84a", "#6aa08a", "#b56a9a"], id + b));
            } else {
              this.add("glass", cube(0.06, 1.35, ww * 0.52, back - 0.01, y + 1.75, wz), "#38444c"); for (const e of [-1, 0, 1]) this.add("dark", cube(0.1, 1.42, 0.06, back - 0.05, y + 1.75, wz + e * ww * 0.26), "#e8e0d0"); this.add("dark", cube(0.12, 0.07, ww * 0.56, back - 0.05, y + 1.06, wz), "#e8e0d0");
              this.add("plaster", cube(0.62, 0.09, ww * 0.68, back - 0.3, y + 2.58, wz), "#c3b8a5"); for (let b = 0; b < 6; b++) this.add("metal", cube(0.018, 1.35, 0.018, back - 0.17, y + 1.75, wz + (b / 5 - 0.5) * ww * 0.5), "#5a5750");
              if (R(id + 3) > 0.5) { this.add("metal", cube(0.34, 0.58, 0.82, back - 0.26, y + 0.62, wz), "#d9d6cd"); this.add("dark", new THREE.CylinderGeometry(0.21, 0.21, 0.03, 18).rotateZ(Math.PI / 2).translate(back - 0.44, y + 0.62, wz - 0.12), "#4a4a48"); }
            }
          }
          for (let k = 0; k < 2; k++) this.add("metal", new THREE.CylinderGeometry(0.055, 0.055, fh, 8).translate(back - 0.12, y + fh / 2, zc - w / 2 + 0.55 + k * 0.2), "#8d8a82");
        }
        if (floors > 1) { this.add("dark", new THREE.CylinderGeometry(0.7, 0.7, 1.35, 16).translate(back + 3, H + 1.4, zc + 1), "#141416"); this.add("plaster", cube(1.7, 0.7, 1.7, back + 3, H + 0.4, zc + 1), wall); this.board(names[(i * 5 + 2) % names.length][0], names[(i * 5 + 2) % names.length][1], names[(i * 5 + 2) % names.length][2], Math.min(7, w * 0.5), 1.0, back - 0.28, 3.6 + (floors - 1) * fh - 0.3, zc - w * 0.18, -Math.PI / 2); }
        else { this.add("tin", new THREE.PlaneGeometry(4.6, w).rotateX(-Math.PI / 2).rotateZ(0.13).translate(back + 1.2, 4.05, zc), pick(["#8a8f94", "#4f7fa8", "#9a5a3a"], seed)); }
      }
      z -= w + (here ? 0.05 : Math.min(0.4 + R(i + 9) * 0.6, Math.max(0, room - w))); i++;
    }
  }

  /** Cafe Goodluck: an old stone house that rounds the corner, red below and weathered cream above. */
  protected goodluck() {
    const cx = -18, cz = -8, r = 5.6, W: { x: number; z: number; a: number }[] = [], step = 0.35;
    for (let x = -30; x < cx; x += step) W.push({ x, z: cz + r, a: 0 });
    for (let k = 0; k <= 25; k++) { const t = Math.PI / 2 - (k / 25) * (Math.PI / 2); W.push({ x: cx + Math.cos(t) * r, z: cz + Math.sin(t) * r, a: Math.PI / 2 - t }); }
    for (let z = cz - step; z > -23; z -= step) W.push({ x: cx + r, z, a: Math.PI / 2 });
    // Anything set on the wall: along, up, out from it
    const on = (k: string, q: { x: number; z: number; a: number }, w: number, h: number, d: number, y: number, out: number, c: string) => this.add(k, new THREE.BoxGeometry(w, h, d).rotateY(q.a).translate(q.x + Math.sin(q.a) * out, y, q.z + Math.cos(q.a) * out), c);
    const cream = "#cfc4a6", grey = "#a39c88", red = "#b0161a", n = W.length;
    this.add("plaster", new THREE.CylinderGeometry(r - 0.5, r - 0.5, 7.4, 40).translate(cx, 6.5, cz), cream);
    this.add("plaster", cube(11.6, 7.4, 14.6, cx - 0.7, 6.5, cz - 7.3), cream); this.add("plaster", cube(12, 7.4, 10, cx - 6, 6.5, cz), cream);
    this.add("warm", new THREE.CylinderGeometry(r - 2.6, r - 2.6, 3, 30).translate(cx, 1.6, cz), "#d8c39a"); this.add("warm", cube(7.2, 3, 14, cx - 0.7, 1.6, cz - 8), "#d8c39a"); this.add("dark", new THREE.CylinderGeometry(r - 2.57, r - 2.57, 1.1, 30).translate(cx, 0.75, cz), "#6e2a1c"); this.add("dark", cube(7.24, 1.1, 14, cx - 0.7, 0.75, cz - 8), "#6e2a1c");
    this.add("paver", cube(12.5, 0.2, 23, -17, 0.085, -11.6), "#ddd5c6"); this.add("paver", cube(14, 0.2, 2, -24, 0.085, -1.4), "#ddd5c6");
    W.forEach((q, k) => {
      on("metal", q, 0.4, 0.95, 0.12, 3.35, 0.5, red); on("cloth", q, 0.4, 0.05, 1.0, 2.86, 0.55, "#8e1216"); on("metal", q, 0.4, 0.5, 0.06, 4.12, 0.22, "#1e8f86");
      for (const [y, h, d, c] of [[4.45, 0.2, 0.5, grey], [6.95, 0.14, 0.35, grey], [7.2, 0.12, 0.2, cream], [9.3, 0.3, 0.75, grey], [9.6, 0.16, 0.5, cream], [10.55, 0.16, 0.34, grey]] as [number, number, number, string][]) on("plaster", q, 0.4, h, d, y, -0.4, c);
      on("plaster", q, 0.13, 0.78, 0.13, 10.08, -0.4, cream);
      if (k % 6 === 2) { on("metal", q, 0.42, 2.8, 0.42, 1.55, 0, red); on("metal", q, 0.5, 0.3, 0.5, 0.35, 0, "#6e0d10"); on("plaster", q, 0.36, 4.7, 0.3, 6.9, -0.42, grey); on("plaster", q, 0.5, 1.15, 0.45, 10.15, -0.4, grey); }
      if (k % 6 === 5) {
        // Tall shuttered windows, a wrought balcony on every other bay
        on("dark", q, 1.15, 1.75, 0.12, 8.2, -0.5, "#3a2a1e"); for (const e of [-0.42, 0.42]) this.add("dark", new THREE.BoxGeometry(0.42, 1.7, 0.05).rotateY(q.a + e * 0.5).translate(q.x - Math.sin(q.a) * 0.38 + Math.cos(q.a) * e * 1.55, 8.2, q.z - Math.cos(q.a) * 0.38 - Math.sin(q.a) * e * 1.55), "#6b4a2c");
        on("dark", q, 1.2, 1.9, 0.12, 5.7, -0.5, "#33241a"); on("plaster", q, 1.7, 0.14, 0.6, 9.12, -0.3, cream);
        if (k % 12 === 5) { on("plaster", q, 2.1, 0.13, 1.0, 7.1, -0.05, grey); for (let b = -6; b <= 6; b++) this.add("metal", new THREE.CylinderGeometry(0.014, 0.014, 0.8, 5).translate(q.x + Math.sin(q.a) * 0.4 + Math.cos(q.a) * b * 0.16, 7.55, q.z + Math.cos(q.a) * 0.4 - Math.sin(q.a) * b * 0.16), "#2b2a28"); on("metal", q, 2.1, 0.05, 0.05, 7.96, 0.4, "#2b2a28"); }
        // Tables just inside
        for (const [e, h] of [[-0.8, 0.74], [-1.7, 0.74]] as [number, number][]) { on("plaster", q, 0.8, 0.05, 0.7, 0.2 + h, e, "#efe9da"); on("dark", q, 0.08, h, 0.08, 0.2 + h / 2, e, "#3a2010"); }
        on("lamp", q, 1.1, 0.06, 0.08, 2.75, -1.6, "#fff1cf"); on("dark", q, 0.6, 0.95, 0.04, 2.0, -2.52, "#4a2a18");
        for (const e of [-0.62, 0.62]) this.crowd(`sit_${R(k + e) > 0.5 ? "f" : "m"}${k % 2}`, q.x - Math.sin(q.a) * 1.2 + Math.cos(q.a) * e, q.z - Math.cos(q.a) * 1.2 - Math.sin(q.a) * e, q.a - Math.sign(e) * 1.57, look(k + (e > 0 ? 3 : 0), true), -0.18);
        // Glazing bars
        for (const y of [5.7, 8.2]) { on("glass", q, 1.02, 1.62, 0.04, y, -0.42, "#4b5a60"); for (const e of [-0.02]) on("dark", q, 0.06, 1.66, 0.07, y, -0.4 + e, "#7a5a38"); on("dark", q, 1.06, 0.06, 0.07, y + 0.3, -0.4, "#7a5a38"); }
      }
      if (k % 7 === 3) this.add("metal", new THREE.CylinderGeometry(0.09, 0.11, 0.85, 12).translate(q.x + Math.sin(q.a) * 3.6, 0.6, q.z + Math.cos(q.a) * 1.2), "#17181a");
    });
    // The name wraps the corner in short straight lengths, one in each script
    const sign = (t: string, k: number, w: number) => { const q = W[k]; this.board(t, red, "#fff4e2", w, 0.86, q.x + Math.sin(q.a) * 0.66, 3.36, q.z + Math.cos(q.a) * 0.66, q.a); };
    sign("कॅफे गुडलक", 47, 2.9); sign("Cafe Goodluck", n - 19, 5.4); sign("Since 1935", 36, 2.2); sign("कॅफे गुडलक", 14, 5);
  }

  /** Vaishali: the white gable over the door, red tiles either side, cream awning, and a queue. */
  protected vaishali(F: number, z: number, w: number) {
    const x = F + 0.2, white = "#f4f2ea", a = w / 2;
    this.add("plaster", cube(9, 3.4, w, x + 7, 1.9, z), "#e4dcc8"); this.add("warm", cube(0.2, 2.7, w - 0.6, x + 2.45, 1.55, z), "#b98d5c"); this.add("dark", cube(0.24, 1.0, w - 0.6, x + 2.44, 0.7, z), "#5b3a24"); for (let q = 0; q < 5; q++) for (const e of [-0.62, 0.62]) this.crowd(`sit_${R(q + e) > 0.5 ? "f" : "m"}${q % 2}`, x + 0.5, z - 7 + q * 1.5 + e, e > 0 ? Math.PI : 0, look(q * 5 + (e > 0 ? 2 : 11), true), -0.16);
    const roof = new THREE.PlaneGeometry(2.7, w, 1, 1).rotateX(-Math.PI / 2).rotateZ(0.52).translate(x + 1.1, 3.75, z); this.add("tile", roof); this.m.tile.side = THREE.DoubleSide;
    this.add("plaster", cube(0.25, 0.14, w, x - 0.05, 3.06, z), white);
    // Terrace wall pierced with small square holes
    for (const [y, h] of [[4.58, 0.36], [5.12, 0.2]]) this.add("plaster", cube(0.22, h, w, x + 2.35, y, z), white); for (let q = 0; q <= w / 0.55; q++) this.add("plaster", cube(0.22, 0.32, 0.27, x + 2.35, 4.88, z - a + 0.13 + q * 0.54), white);
    // Gable
    const g = new THREE.Shape(([[-3.3, 0], [3.3, 0], [3.3, 0.55], [1.75, 2.3], [-1.75, 2.3], [-3.3, 0.55]] as [number, number][]).map(([p, q]) => new THREE.Vector2(p, q))), dz = z + 3.2;
    this.add("plaster", new THREE.ExtrudeGeometry(g, { depth: 1.6, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(x - 0.1, 2.95, dz), "#e9ecec");
    for (const [p, q, l, t] of [[0, 2.36, 3.7, 0], [2.55, 1.48, 2.45, -0.846], [-2.55, 1.48, 2.45, 0.846]]) this.add("plaster", new THREE.BoxGeometry(0.16, 0.16, l).rotateX(-t).translate(x - 1.72, 2.95 + q, dz + p), white);
    this.board("Vaishali", "#e4e8e8", "#0b7a45", 3.6, 0.92, x - 1.73, 4.15, dz, -Math.PI / 2); this.board("वैशाली", "#e4e8e8", "#0b7a45", 1.7, 0.5, x - 1.73, 3.4, dz, -Math.PI / 2);
    const aw = (zz: number, len: number) => { this.add("cloth", new THREE.PlaneGeometry(1.7, len).rotateX(-Math.PI / 2).rotateZ(0.42).translate(x - 1.3, 2.6, zz), "#e9ddb8"); for (let q = 0; q < len / 0.4; q++) this.add("cloth", new THREE.CircleGeometry(0.2, 12, Math.PI, Math.PI).rotateY(-Math.PI / 2).translate(x - 2.08, 2.26, zz - len / 2 + 0.2 + q * 0.4), q % 2 ? "#e9ddb8" : "#d8c795"); };
    aw(dz, 6.4); aw(z - 4.4, 7);
    for (const e of [dz - 1.3, dz + 1.3, z - 1.2, z - 7.6]) { this.add("plaster", cube(0.38, 1.25, 0.38, x - 1.6, 0.8, e), white); this.add("plaster", cube(0.5, 0.1, 0.5, x - 1.6, 1.46, e), white); this.add("plaster", new THREE.SphereGeometry(0.2, 16, 12).translate(x - 1.6, 1.68, e), white); }
    this.add("plaster", cube(0.3, 0.6, 6.2, x - 1.6, 0.5, z - 4.4), "#8b8a80");
    const lv: { p: THREE.Vector3; n: THREE.Vector3; s: number; tone: number }[] = []; for (let q = 0; q < 1300; q++) { const n = new THREE.Vector3((R(q) - 0.5) * 1.6, R(q + 0.3), (R(q + 0.6) - 0.5) * 0.6).normalize(); lv.push({ p: new THREE.Vector3(x - 1.6 + n.x * 0.3, 0.95 + n.y * 0.42, z - 4.4 + (R(q + 0.8) - 0.5) * 6), n, s: 0.28, tone: 0.55 + R(q + 5) * 0.5 }); }
    this.foliage("hedge", lv, 0.7);
    for (let q = 0; q < 5; q++) { const tz = z - 7 + q * 1.5; this.add("plaster", cube(0.75, 0.05, 0.75, x + 0.5, 0.93, tz), "#f0ead8"); this.add("dark", cube(0.08, 0.72, 0.08, x + 0.5, 0.55, tz), "#46301c"); }
    for (let q = 0; q < 4; q++) this.add("lamp", cube(0.1, 0.06, 1.3, x + 1.4, 2.7, z - 6 + q * 3.8), "#fff0cc");
    this.board("मेनू  MENU", "#f7d21a", "#4a2408", 1.1, 0.42, x - 1.82, 1.9, dz + 1.3, -Math.PI / 2);
  }

  /** Wadeshwar: one long orange band over an open front, a lime stripe under it, steel posts, garden umbrellas. */
  protected wadeshwar(F: number, z: number, w: number) {
    const x = F + 0.3, a = w / 2;
    this.add("plaster", cube(9, 13.2, w - 1, x + 12.5, 6.6, z), "#d3d0c6"); for (let f = 0; f < 3; f++) for (let q = 0; q < 7; q++) { const wz = z - a + 2.2 + q * 3.55; this.add("glass", cube(0.1, 1.5, 1.9, x + 7.98, 6.6 + f * 3, wz), "#44525b"); this.add("plaster", cube(0.7, 0.1, 2.3, x + 7.7, 7.5 + f * 3, wz), "#bdb8aa"); }
    this.add("warm", cube(0.2, 3, w - 1, x + 7.6, 1.8, z), "#b5532e"); for (let q = 0; q < 6; q++) { this.add("dark", cube(0.1, 1.4, 1.5, x + 7.46, 2.1, z - a + 2.6 + q * 4.1), "#3a2415"); this.add("lamp", cube(0.1, 0.06, 1.3, x + 6.9, 3.15, z - a + 2.6 + q * 4.1), "#fff0cc"); }
    this.add("plaster", cube(8, 0.18, w - 0.6, x + 3.6, 3.32, z), "#d9d4c6"); this.add("paver", cube(8, 0.24, w - 0.4, x + 3.6, 0.2, z), "#9aa79c");
    // The band
    this.add("metal", cube(0.35, 1.5, w, x - 0.3, 4.2, z), "#e4561f"); this.add("metal", cube(0.4, 0.38, w, x - 0.3, 3.28, z), "#8cc63a"); this.add("metal", cube(0.42, 0.06, w, x - 0.3, 3.49, z), "#f3efe4");
    this.board("wādeshwar", "#e4561f", "#ffffff", 7.2, 1.25, x - 0.49, 4.22, z + 5.6, -Math.PI / 2); this.board("वाडेश्वर", "#e4561f", "#ffffff", 5, 1.25, x - 0.49, 4.22, z - 7.6, -Math.PI / 2); this.board("indian restaurant", "#8cc63a", "#173d1c", 3.2, 0.32, x - 0.51, 3.28, z + 4.4, -Math.PI / 2);
    for (let q = 0; q < 6; q++) { this.add("metal", cube(0.2, 3.1, 0.2, x - 0.1, 1.6, z - a + 0.4 + q * ((w - 0.8) / 5)), "#a4a9ab"); this.add("metal", new THREE.CylinderGeometry(0.02, 0.02, 1.1, 6).rotateZ(1.1).translate(x - 0.9, 5.2, z - a + 2.6 + q * 4.2), "#222"); this.add("dark", cube(0.2, 0.16, 0.3, x - 1.4, 5.0, z - a + 2.6 + q * 4.2), "#222"); }
    // Low granite wall with green on top, open in the middle
    const lv: { p: THREE.Vector3; n: THREE.Vector3; s: number; tone: number }[] = [];
    for (const [c, l] of [[z + 8.2, 9], [z - 7.4, 10]]) { this.add("plaster", cube(0.45, 0.7, l, x - 0.1, 0.5, c), "#3e4f46"); for (let q = 0; q < l * 90; q++) { const n = new THREE.Vector3((R(q) - 0.5) * 1.4, R(q + 0.3), (R(q + 0.6) - 0.5) * 0.6).normalize(); lv.push({ p: new THREE.Vector3(x - 0.1 + n.x * 0.26, 0.9 + n.y * 0.3, c + (R(q + 0.8) - 0.5) * l), n, s: 0.3, tone: 0.55 + R(q + 5) * 0.6 }); } }
    this.foliage("hedge", lv, 0.8);
    for (let q = 0; q < 14; q++) {
      const tx = x + 1.5 + (q % 2) * 2.8, tz = z - a + 2 + Math.floor(q / 2) * 3.7, col = ["#e8953a", "#e9dcb4", "#7fae4a"][Math.floor(R(q + 2) * 3)];
      this.add("plaster", new THREE.CylinderGeometry(0.45, 0.45, 0.05, 20).translate(tx, 1.04, tz), "#d7b98a"); this.add("metal", new THREE.CylinderGeometry(0.035, 0.035, 2.3, 8).translate(tx, 1.45, tz), "#7a5a3a");
      this.add("cloth", new THREE.ConeGeometry(1.35, 0.5, 8, 1, true).translate(tx, 2.78, tz), col); this.add("cloth", new THREE.CylinderGeometry(1.35, 1.35, 0.16, 8, 1, true).translate(tx, 2.46, tz), col);
      for (const e of [-0.72, 0.72]) if (R(q + e * 3) > 0.15) { this.crowd(`sit_${R(q + e) > 0.45 ? "f" : "m"}${q % 3}`, tx, tz + e, e > 0 ? Math.PI : 0, look(q * 3 + (e > 0 ? 1 : 8), R(q + e) > 0.45), -0.1); this.add("dark", cube(0.42, 0.06, 0.42, tx, 0.74, tz + e), "#5a3820"); this.add("dark", cube(0.42, 0.5, 0.05, tx, 1.0, tz + e * 1.28), "#5a3820"); }
    }
  }

  /** Roopali: a broad cream gable over a red tiled skirt and a pale scalloped awning, potted plants all along the front. */
  protected roopali(F: number, z: number, w: number) {
    const x = F + 0.7, a = w / 2, cream = "#e6dcc3", top = new THREE.Shape();
    top.moveTo(-a, 0); top.lineTo(-a, 0.7); top.quadraticCurveTo(-a * 0.55, 1.05, -a * 0.35, 1.75); top.quadraticCurveTo(0, 2.55, a * 0.35, 1.75); top.quadraticCurveTo(a * 0.55, 1.05, a, 0.7); top.lineTo(a, 0); top.closePath();
    this.add("plaster", new THREE.ExtrudeGeometry(top, { depth: 0.4, bevelEnabled: false, curveSegments: 20 }).rotateY(-Math.PI / 2).translate(x + 0.4, 4.0, z), cream);
    const rim = new THREE.CatmullRomCurve3([[-a, 0.72], [-a * 0.6, 1.02], [-a * 0.35, 1.76], [0, 2.17], [a * 0.35, 1.76], [a * 0.6, 1.02], [a, 0.72]].map(([p, q]) => new THREE.Vector3(x - 0.02, 4.02 + q, z + p))); this.add("plaster", new THREE.TubeGeometry(rim, 50, 0.11, 8), "#b59a72");
    this.board("Roopali", "#e6dcc3", "#6a3324", 4.6, 1.1, x - 0.06, 5.05, z, -Math.PI / 2);
    this.add("plaster", cube(9, 4, w, x + 5.6, 2.0, z), "#d8ccb0"); this.add("warm", cube(0.16, 2.6, w - 0.8, x + 1.04, 1.5, z), "#8a5c38");
    for (let q = 0; q < 4; q++) { this.add("dark", cube(0.2, 2.2, 2.0, x + 0.98, 1.35, z - a + 2.4 + q * 4.1), "#1f1712"); this.add("lamp", cube(0.08, 0.05, 1.1, x + 0.7, 2.75, z - a + 2.4 + q * 4.1), "#fff0cc"); }
    this.add("tile", new THREE.PlaneGeometry(1.9, w).rotateX(-Math.PI / 2).rotateZ(0.6).translate(x - 0.35, 3.62, z)); this.m.tile.side = THREE.DoubleSide;
    this.add("cloth", new THREE.PlaneGeometry(1.4, w - 0.4).rotateX(-Math.PI / 2).rotateZ(0.35).translate(x - 1.1, 2.75, z), "#e6dfcd"); for (let q = 0; q < (w - 0.4) / 0.36; q++) this.add("cloth", new THREE.CircleGeometry(0.18, 12, Math.PI, Math.PI).rotateY(-Math.PI / 2).translate(x - 1.76, 2.51, z - a + 0.4 + q * 0.36), "#efe9da");
    for (const e of [-a + 0.4, -2.6, 2.6, a - 0.4]) this.add("plaster", cube(0.4, 2.9, 0.4, x - 0.3, 1.5, z + e), "#cdb994");
    // Pots, palms and umbrellas between the door and the footpath
    const lv: { p: THREE.Vector3; n: THREE.Vector3; s: number; tone: number }[] = [];
    for (let k = 0; k < 26; k++) { const pz = z - a + 0.5 + k * ((w - 1) / 25); if (Math.abs(pz - z) < 1.3) continue; this.add("plaster", new THREE.CylinderGeometry(0.2, 0.14, 0.32, 12).translate(x - 2.35, 0.36, pz), "#b0522f"); for (let q = 0; q < 46; q++) { const n = new THREE.Vector3(R(q + k) - 0.5, R(q + k + 0.3) * 1.3, R(q + k + 0.6) - 0.5).normalize(); lv.push({ p: new THREE.Vector3(x - 2.35, 0.72, pz).addScaledVector(n, 0.3 + R(q) * 0.24), n, s: 0.3, tone: 0.5 + R(q + 5) * 0.6 }); } }
    this.foliage("hedge", lv, 0.8);
    [-6.2, -3.4, 3.4, 6.2].forEach((e, k) => { const c = ["#2458b0", "#1f8a57", "#e8e6de", "#2458b0"][k]; this.add("metal", new THREE.CylinderGeometry(0.03, 0.03, 2.3, 8).translate(x - 1.2, 1.35, z + e), "#d5d7d8"); this.add("cloth", new THREE.ConeGeometry(1.15, 0.4, 10, 1, true).translate(x - 1.3, 2.35, z + e), c); this.add("plaster", new THREE.CylinderGeometry(0.4, 0.4, 0.04, 18).translate(x - 1.2, 0.92, z + e), "#f0ece0"); for (const f of [-0.68, 0.68]) this.crowd(`sit_${k % 2 === (f > 0 ? 1 : 0) ? "f" : "m"}${k % 3}`, x - 1.2, z + e + f, f > 0 ? Math.PI : 0, look(k * 9 + (f > 0 ? 4 : 1), k % 2 === (f > 0 ? 1 : 0)), -0.2); });
  }

  protected inside: Geo[] = [];
  protected bodies: Record<string, { name: string; look: Look; at: [number, number, number, number?, number?][] }> = {};
  /** Queue one more copy of a sculpted figure. */
  protected crowd(name: string, x: number, z: number, a: number, l: Look, y?: number, lean?: number) { if (this.xf) { const v = new THREE.Vector3(x, 0, z).applyMatrix4(this.xf); x = v.x; z = v.z; a += Math.atan2(this.xf.elements[8], this.xf.elements[0]); } const key = name + JSON.stringify(l); (this.bodies[key] ??= { name, look: l, at: [] }).at.push([x, z, a, y, lean]); }
  protected folk: { batch: Batch; list: { m: THREE.Matrix4; look: number }[] }[] = [];
  /** Which way the rider is facing along the road: 1 as built, -1 riding back. */
  dir = 1;
  protected seen = "";
  /** Sort everyone standing or parked by how close they are: full detail beside the bike, sketches down the road. */
  protected gather(z: number) {
    const key = `${this.dir}:${Math.round(z / 2.5)}:${this.detail.near}:${this.detail.far}`; if (key === this.seen) return; this.seen = key;
    const far = Math.min(170, this.detail.far); for (const f of this.folk) { f.batch.begin(); for (const q of f.list) { const d = (z - q.m.elements[14]) * this.dir; if (d > far) { if (this.dir > 0) break; continue; } if (d > -14) f.batch.put(q.m, q.look, Math.hypot(d, q.m.elements[12])); } f.batch.end(); }
  }
  protected setBodies() {
    const by: Record<string, { m: THREE.Matrix4; look: number }[]> = {}, o = new THREE.Object3D();
    for (const b of Object.values(this.bodies)) { const row = this.palette.row(b.look); for (const [x, z, a, y, lean] of b.at) { o.position.set(x, y ?? this.ground(x, z), z); o.rotation.set(0, a, 0, "YXZ"); o.rotation.z = lean ?? 0; o.updateMatrix(); (by[b.name] ??= []).push({ m: o.matrix.clone(), look: row }); } }
    for (const [name, list] of Object.entries(by)) { list.sort((a, b) => b.m.elements[14] - a.m.elements[14]); this.folk.push({ batch: new Batch(this, name, list.length), list }); }
  }

  protected furniture() {
    const wires: number[] = [];
    let last: THREE.Vector3[] = [];
    for (let i = 0; i < 30 && 8 - i * 24.3 > -this.len - 8; i++) {
      const z = 8 - i * 24.3;
      for (const s of [-1, 1]) {
        const x = s < 0 ? -6.45 : 8.98;
        this.add("metal", new THREE.CylinderGeometry(0.075, 0.1, 3, 12).translate(x, 1.6, z), "#1c62b8"); this.add("metal", new THREE.CylinderGeometry(0.06, 0.075, 4.6, 12).translate(x, 5.4, z), "#eef1f3"); this.add("metal", new THREE.CylinderGeometry(0.035, 0.05, 2.2, 8).rotateZ(s * 1.35).translate(x - s * 1.02, 7.9, z), "#1c62b8"); this.add("metal", cube(0.62, 0.09, 0.24, x - s * 2.2, 8.12, z), "#dfe3e6");
        if (i % 3 === 1) this.board(pick(["तरुणाई फेस्ट", "कॉलेज उत्सव", "PUNE  पुणे"], i + s), pick(["#4a1f8a", "#c93a12", "#0f5f9a"], i * 2 + s), "#ffffff", 1.7, 0.62, x - s * 0.44, 4.3, z, 0, Math.PI / 2);
      }
      const pts = [new THREE.Vector3(9.4, 7.6, z), new THREE.Vector3(9.4, 7.2, z), new THREE.Vector3(-6.6, 8.6, z + 5), new THREE.Vector3(12.9, 6.2, z)];
      if (last.length) pts.forEach((p, k) => { for (let q = 0; q < 12; q++) { const f = (t: number) => { const v = last[k].clone().lerp(p, t); v.y -= Math.sin(t * Math.PI) * (0.6 + k * 0.25); return v.toArray(); }; wires.push(...f(q / 12), ...f((q + 1) / 12)); } });
      if (i % 2) { const a = pts[0], b = new THREE.Vector3(-6.6, 8.4, z + 9); for (let q = 0; q < 14; q++) { const f = (t: number) => { const v = a.clone().lerp(b, t); v.y -= Math.sin(t * Math.PI) * 0.8; return v.toArray(); }; wires.push(...f(q / 14), ...f((q + 1) / 14)); } }
      last = pts;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(wires, 3));
    this.scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: "#1c1b1a" })));
    if (this.len < 700) return;
    // Bus stop on the college side, no-parking board nobody reads, dustbins
    this.add("metal", cube(1.9, 0.12, 6, -9.5, 2.75, -664), "#2f3b45"); for (const q of [-666.8, -661.2]) this.add("metal", cube(0.09, 2.6, 0.09, -8.7, 1.45, q), "#2f3b45"); this.add("metal", cube(0.05, 1.7, 5.4, -10.3, 1.6, -664), "#53616c"); this.add("metal", cube(0.45, 0.06, 4.6, -9.9, 0.68, -664), "#b9bec2");
    this.board("P  NO PARKING  वाहन लावू नये", "#124f9e", "#ffffff", 2.1, 0.62, 9.3, 2.5, -152, 0); this.add("metal", cube(0.06, 2.5, 0.06, 9.3, 1.3, -152.05), "#a9adb0");
    for (const [x, z, c] of [[-8.3, -20, "#1f6b45"], [9.5, -60, "#1f6b45"], [9.4, 2.5, "#b01f1a"], [9.4, -205, "#1f6b45"], [9.4, -422, "#1f6b45"], [9.4, -560, "#1f6b45"]] as [number, number, string][]) this.add("metal", cube(0.5, 0.95, 0.5, x, 0.68, z), c);
    // A tea cart with an umbrella
    const cz = -262, cx = 8.0; this.add("metal", cube(1.0, 0.85, 1.9, cx, 0.85, cz), "#2c6fa8"); this.add("metal", cube(1.15, 0.05, 2.1, cx, 1.3, cz), "#cfd2d3"); for (const e of [-0.7, 0.7]) this.add("dark", new THREE.TorusGeometry(0.3, 0.05, 8, 20).rotateY(Math.PI / 2).translate(cx - 0.55, 0.32, cz + e), "#1a1a1a"); this.add("metal", new THREE.CylinderGeometry(0.2, 0.24, 0.36, 16).translate(cx, 1.5, cz + 0.5), "#c7c9cb"); for (let k = 0; k < 9; k++) this.add("dark", new THREE.CylinderGeometry(0.035, 0.028, 0.09, 8).translate(cx - 0.3 + (k % 3) * 0.1, 1.37, cz - 0.5 + Math.floor(k / 3) * 0.1), "#c98a4a");
    this.add("cloth", new THREE.ConeGeometry(1.55, 0.55, 10, 1, true).translate(cx, 2.75, cz), "#d9382a"); this.add("metal", new THREE.CylinderGeometry(0.025, 0.025, 2, 8).translate(cx, 1.9, cz), "#dddddd"); this.board("अमृततुल्य चहा", "#c9240f", "#ffe75a", 1.8, 0.5, cx - 0.53, 0.9, cz, -Math.PI / 2);
  }

  protected put(g: Geo, at: [number, number, number, number?][], shadow = true) {
    const m = new THREE.InstancedMesh(g, this.paintMat, at.length), o = new THREE.Object3D();
    at.forEach(([x, z, a, lean], i) => { o.position.set(x, x > 8.6 || x < -6.1 ? 0.19 : 0, z); o.rotation.set(0, a, 0, "YXZ"); o.rotation.z = lean ?? 0; o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false;
    this.scene.add(m);
    return m;
  }

  /** What each shop sells, drawn once on shared pictures, with a counter to suit. */
  protected interior(name: string, back: number, z: number, w: number, id: number) {
    const k = SHOP[name] ?? 1, g = new THREE.PlaneGeometry(w - 0.35, 2.75).rotateY(-Math.PI / 2).translate(back + 2.2, 1.6, z), uv = g.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setXY(i, ((k % 3) + uv.getX(i) * 0.98 + 0.01) / 3, 1 - (Math.floor(k / 3) + 1 - uv.getY(i)) / 2);
    if (this.xf) g.applyMatrix4(this.xf); this.inside.push(g);
    for (const e of [-1, 1]) this.add("plaster", cube(2.2, 2.8, 0.06, back + 1.1, 1.6, z + e * (w / 2 - 0.18)), "#c9bfae");
    if (k === 0 || k === 5) { for (const e of [-0.28, 0.24]) this.crowd("stand_f" + (id % 2), back + 0.35, z + e * w, -Math.PI / 2 + e, { ...look(id + e * 10), 0: ["#e9e2d8", K.matte], 1: ["#e9e2d8", K.matte], 2: ["#e9e2d8", K.matte], 3: ["#e9e2d8", K.matte] }, 0.28); return; }
    // A steel and glass counter, someone behind it
    this.add("metal", cube(0.62, 0.62, w * 0.62, back + 0.55, 0.52, z), pick(["#b9bdc0", "#a8412f", "#8a5a34"], id)); this.add("glass", cube(0.5, 0.36, w * 0.6, back + 0.55, 1.02, z), "#9fb0b5"); this.add("metal", cube(0.66, 0.04, w * 0.64, back + 0.55, 1.22, z), "#d8dadb");
    for (let q = 0; q < 6; q++) this.add(q % 2 ? "metal" : "plaster", new THREE.CylinderGeometry(0.08, 0.075, 0.2 + R(id + q) * 0.12, 14).translate(back + 0.5 + R(q) * 0.15, 1.36, z + (q / 5 - 0.5) * w * 0.5), pick(["#c8502c", "#d9b13c", "#c7cbd0", "#7a4a2a", "#e7e0cf"], id + q));
    this.crowd("chat_m" + (id % 4), back + 1.3, z + 0.3, -Math.PI / 2, look(id));
  }

  protected interiors() {
    const c = document.createElement("canvas"); c.width = 1536; c.height = 1024; const g = c.getContext("2d")!; let n = 0; const r = () => R(n++ * 0.731 + 11);
    const cloth = ["#c43a2c", "#e2b03a", "#2f5f8c", "#ece6da", "#23232b", "#7a3f7a", "#3f7f5a", "#d9835a", "#8fb3c9", "#5a6a3a", "#c987a0", "#6d7f9c"];
    for (let k = 0; k < 6; k++) {
      const X = (k % 3) * 512, Y = Math.floor(k / 3) * 512; g.save(); g.beginPath(); g.rect(X, Y, 512, 512); g.clip(); g.translate(X, Y);
      const bg = g.createLinearGradient(0, 0, 0, 512); bg.addColorStop(0, ["#e9dfca", "#e8d3a8", "#dcd6cb", "#8a6a48", "#e6efef", "#cfc3b0"][k]); bg.addColorStop(1, ["#8a7c66", "#8f6a3e", "#7d776c", "#4a3320", "#8fa3a8", "#6f6455"][k]); g.fillStyle = bg; g.fillRect(0, 0, 512, 512);
      const shade = (x: number, y: number, w: number, h: number) => { const q = g.createLinearGradient(x, 0, x + w, 0); q.addColorStop(0, "rgba(255,255,255,.22)"); q.addColorStop(0.45, "rgba(0,0,0,0)"); q.addColorStop(1, "rgba(0,0,0,.42)"); g.fillStyle = q; g.fillRect(x, y, w, h); };
      if (k === 0) for (const [y, h] of [[40, 170], [262, 190]]) { g.fillStyle = "#8b8f94"; g.fillRect(0, y - 6, 512, 5); for (let x = 4; x < 508; x += 11 + r() * 5) { const w = 13 + r() * 7, hh = h * (0.72 + r() * 0.28); g.fillStyle = cloth[Math.floor(r() * cloth.length)]; g.beginPath(); g.moveTo(x + w * 0.4, y); g.lineTo(x + w, y + 14); g.lineTo(x + w, y + hh); g.lineTo(x, y + hh); g.lineTo(x, y + 14); g.fill(); shade(x, y + 8, w, hh - 8); } }
      if (k === 1) { for (let i = 0; i < 3; i++) { const x = 20 + i * 164; g.fillStyle = ["#7a1712", "#f3e6c4", "#14402c"][i]; g.fillRect(x, 26, 148, 150); g.fillStyle = i === 1 ? "#5a1d10" : "#f6e7b8"; for (let l = 0; l < 7; l++) { g.fillRect(x + 12, 44 + l * 18, 62 + r() * 24, 6); g.fillRect(x + 116, 44 + l * 18, 20, 6); } }
        for (let s = 0; s < 3; s++) { const y = 262 + s * 78; g.fillStyle = "#5b3a20"; g.fillRect(0, y, 512, 9); for (let x = 6; x < 500; x += 25 + r() * 8) { const w = 20, h = 38 + r() * 16; g.fillStyle = ["#d98b2b", "#c8502c", "#e9d9a8", "#a8b7ba", "#8a5a2c", "#d9c04a"][Math.floor(r() * 6)]; g.fillRect(x, y - h, w, h); g.fillStyle = "#b3261c"; g.fillRect(x, y - h, w, 8); shade(x, y - h, w, h); } } }
      if (k === 2) for (let s = 0; s < 7; s++) { const y = 66 + s * 66; g.fillStyle = "#f4f1ea"; g.fillRect(0, y, 512, 6); for (let x = 8; x < 490; x += 44) for (const o of [0, 19]) { g.fillStyle = ["#2a211c", "#7a4a2a", "#c9b79a", "#b3322a", "#e9e4da", "#2f4a6a"][Math.floor(r() * 6)]; g.beginPath(); g.ellipse(x + o + 8, y - 13, 8, 14, 0, 0, 7); g.fill(); g.fillStyle = "rgba(0,0,0,.45)"; g.beginPath(); g.ellipse(x + o + 8, y - 8, 4.5, 6, 0, 0, 7); g.fill(); } }
      if (k === 3) for (let s = 0; s < 7; s++) { const y = 72 + s * 70; g.fillStyle = "#3b2614"; g.fillRect(0, y, 512, 9); for (let x = 2; x < 508;) { const w = 6 + r() * 12, h = 42 + r() * 18; g.fillStyle = [...cloth, "#f0e9d8", "#d9cba8"][Math.floor(r() * 14)]; g.fillRect(x, y - h, w, h); g.fillStyle = "rgba(255,245,210,.6)"; g.fillRect(x + 1, y - h * 0.75, w - 2, 5); shade(x, y - h, w, h); x += w + 0.6; } }
      if (k === 4) { for (let i = 0; i < 12; i++) { const x = 14 + (i % 4) * 124, y = 22 + Math.floor(i / 4) * 116; g.fillStyle = "#fff"; g.fillRect(x, y, 110, 104); g.fillStyle = ["#f2b6c6", "#f3e2b0", "#8a5232", "#a8d3b0", "#f08a3c", "#d94a5a"][i % 6]; g.beginPath(); g.arc(x + 55, y + 38, 26, 0, 7); g.fill(); g.fillStyle = "#d9a35a"; g.beginPath(); g.moveTo(x + 34, y + 48); g.lineTo(x + 76, y + 48); g.lineTo(x + 55, y + 96); g.fill(); } g.fillStyle = "#dfe8ea"; g.fillRect(0, 386, 512, 126); g.fillStyle = "#6f8d96"; for (let x = 0; x < 512; x += 128) g.fillRect(x + 6, 394, 116, 110); }
      if (k === 5) for (let s = 0; s < 4; s++) { const y = 20 + s * 122; g.fillStyle = "#8b8f94"; g.fillRect(0, y, 512, 4); for (let x = 8; x < 490; x += 58 + r() * 12) { const w = 48, h = 62 + r() * 22; g.strokeStyle = "#2b211a"; g.lineWidth = 4; g.beginPath(); g.arc(x + w / 2, y + 26, 15, Math.PI, 0); g.stroke(); g.fillStyle = ["#6b3f22", "#1f2024", "#b3322a", "#c79a5a", "#2f4a6a", "#8a6a4a"][Math.floor(r() * 6)]; g.beginPath(); g.roundRect(x, y + 26, w, h, 9); g.fill(); shade(x, y + 26, w, h); g.fillStyle = "#d9c17a"; g.fillRect(x + w / 2 - 5, y + 46, 10, 6); } }
      const v = g.createLinearGradient(0, 0, 0, 512); v.addColorStop(0, "rgba(255,240,205,.25)"); v.addColorStop(0.3, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(25,12,0,.5)"); g.fillStyle = v; g.fillRect(0, 0, 512, 512); g.restore();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 12;
    const m = new THREE.Mesh(mergeGeometries(this.inside)!, this.matt({ map: t, roughness: 0.85, emissive: "#ffe9c4", emissiveMap: t, emissiveIntensity: 0.42 })); m.receiveShadow = true; this.scene.add(m);
  }

  protected block?: (x: number, z: number, w: number, d: number, fl: number, wall: string, seed: number) => void;
  /** The lane beside Goodluck and the town behind it, so no edge of the world shows. */
  protected lane() {
    const block = (x: number, z: number, w: number, d: number, fl: number, wall: string, seed: number) => {
      const H = 3.4 + fl * 3.1; this.add("plaster", cube(w, H, d, x, H / 2, z), wall); this.add("plaster", cube(w + 0.2, 0.7, d + 0.2, x, H + 0.35, z), wall); this.add("dark", new THREE.CylinderGeometry(0.7, 0.7, 1.4, 14).translate(x + w * 0.2, H + 1.4, z), "#17171a");
      for (const [len, a, ox, oz] of [[w, 0, 0, d / 2], [w, Math.PI, 0, -d / 2], [d, Math.PI / 2, w / 2, 0]] as [number, number, number, number][]) {
        const n = Math.floor(len / 3), at = (k: string, u: number, y: number, o: number, bw: number, bh: number, bd: number, c: string) => this.add(k, new THREE.BoxGeometry(bw, bh, bd).translate(u, y, o).rotateY(a).translate(x + ox, 0, z + oz), c);
        for (let k = 0; k < n; k++) { const u = (k + 0.5) * (len / n) - len / 2; at("metal", u, 1.5, 0.05, len / n - 0.5, 2.6, 0.1, pick(["#8d9296", "#5a7f9c", "#a35a3a", "#6b7a5a"], seed + k)); at("cloth", u, 3.15, 0.1, len / n - 0.3, 0.6, 0.12, pick(["#b8321f", "#e5b52c", "#1f5fa0", "#2f7a4a", "#efe9dc"], seed + k * 3));
          for (let f = 0; f < fl; f++) { const y = 5 + f * 3.1; at("glass", u, y, 0.02, 1.25, 1.4, 0.06, "#3a464e"); for (const e of [-0.64, 0, 0.64]) at("dark", u + e, y, 0.06, 0.07, 1.46, 0.08, "#e6decd"); at("plaster", u, y + 0.86, 0.3, 1.7, 0.09, 0.6, "#bdb29e"); if (R(seed + f * 5 + k) > 0.6) at("metal", u + 0.2, y - 1.05, 0.25, 0.8, 0.55, 0.32, "#d6d3ca"); } }
      }
    };
    const tint = ["#d9c9a8", "#c9d0cc", "#e2cdb8", "#d8d3c6", "#c9b48f", "#dcc0a8"];
    let x = -19; for (let i = 0; i < 6; i++) { const w = 11 + R(i) * 6; block(x - w / 2, 18.5, w, 11, 2 + Math.floor(R(i + 3) * 3), tint[i % 6], i * 31); x -= w + 0.8; }
    x = -32; for (let i = 0; i < 5; i++) { const w = 12 + R(i + 9) * 5; block(x - w / 2, -9.5, w, 14, 2 + Math.floor(R(i + 5) * 3), tint[(i + 2) % 6], i * 17 + 5); x -= w + 0.8; }
    block(-108, 5, 12, 40, 4, tint[1], 77);
    this.block = block; for (const q of [-390, -618]) if (q > -this.len) { block(62, q, 10, 26, 4, tint[(-q) % 6], q); for (const e of [-1, 1]) for (let k = 0; k < 2; k++) block(34 + k * 14, q + e * 11, 13, 12, 2 + k, tint[(k + 3) % 6], q + k * 9 + e); }
    for (let q = 0; q < 6 && -44 - q * 33 > -this.len; q++) block(-27 - R(q) * 5, -44 - q * 33, 12, 22, 2 + (q % 2), tint[(q + 1) % 6], q * 23 + 3); block(-60, -243, 14, 30, 3, tint[2], 41);
    this.add("paver", cube(100, 0.2, 2.2, -64, 0.08, 11.6), "#ddd5c6"); this.add("paver", cube(80, 0.2, 2, -68, 0.08, -1.4), "#ddd5c6");
  }

  protected parked!: (x: number, z: number, a: number, k: number, lean?: number) => void;
  protected traffic() {
    const parked = (x: number, z: number, a: number, k: number, lean = 0.1) => { const m = R(k * 1.7 + 4) > 0.66; this.crowd(m ? "motorcycle" : "scooter", x, z, a, ride(Math.floor(R(k * 3.1) * 9), m), 0, lean); };
    this.parked = parked; if (!this.len) return;
    let k = 0; const cars: Record<string, [number, number, number][]> = { "#e8e8e6": [], "#2b4a78": [], "#8f9499": [], "#8d1f1c": [] }, paints = Object.keys(cars);
    // Two-wheelers nosed in nearly the whole way, a run of cars here and there
    for (let z = 9; z > -this.len + 6; z -= 0.76 + R(z) * 0.2) {
      k++; if (!inside(z, this.leg.east, 2) || Math.abs(z + 262) < 2.6 || Math.abs(z + 180) < 3.5 || Math.abs(z + 606) < 4) continue;
      if (Math.sin(z * 0.031 + 0.6) > 0.72 && !FRONTS.some((q) => Math.abs(z - q) < 15)) { if (R(k) > 0.80) { cars[paints[k % 4]].push([7.45, z - 2, Math.PI + (R(k) - 0.5) * 0.06]); z -= 4.3; } continue; }
      if (R(k * 5.3) < 0.94) parked(7.5 + R(k) * 0.3, z, Math.PI / 2 - 0.42 + (R(k + 2) - 0.5) * 0.24, k);
    }
    for (let x = -21; x > -70; x -= 0.9 + R(x) * 0.5) parked(x, 9.4, Math.PI + 0.3, x);
    for (const [c, at] of Object.entries(cars)) for (const [x, z, a] of at) this.crowd("car", x, z, a, { ...ride(0, false), [PART.paint]: [c, K.paint], [PART.visor]: ["#1a2226", K.glass] }, 0);
    this.parked = parked; if (this.len < 700) return;
    this.put(rickshaw(), [[-4.9, -630, Math.PI], [-4.9, -634, Math.PI], [-4.9, -254, Math.PI], [7.2, -390, Math.PI / 2]]);
    this.put(cityBus(), [[-4.2, -668, Math.PI]]);
  }

  protected social!: { add: (p: Pose, x: number, z: number, a: number, her?: boolean) => void; ring: (x: number, z: number, n: number, r?: number, p?: Pose) => void; trio: (x: number, z: number, a: number) => void; pair: (x: number, z: number, a: number, p?: Pose) => void };
  protected people() {
    const N: Record<Pose, [number, number]> = { walk: [3, 6], stand: [2, 4], chat: [4, 7], phone: [2, 2], sit: [3, 4], chai: [2, 2] };
    let c = 0;
    const add = (pose: Pose, x: number, z: number, a: number, her = R(c * 2.7 + 1) > 0.5) => {
      c++; const name = `${pose}_${her ? "f" : "m"}${Math.floor(R(c * 1.37 + 3) * N[pose][her ? 1 : 0])}`, l = look(Math.floor(R(c * 0.77 + 9) * 40), her);
      if (pose === "walk") { const dir = Math.cos(a) > 0 ? 1 : -1; this.walkers.push({ name, x, z, dir, lean: Math.max(-0.06, Math.min(0.06, Math.sin(a))), look: this.palette.row(l) }); }
      else this.crowd(name, x, z, a, l, pose === "sit" ? 0 : undefined);
    };
    /** Friends in a loose ring, all turned to the middle. */
    const ring = (x: number, z: number, n: number, r = 0.62, pose: Pose = "chat") => { const t0 = R(x + z) * 6; for (let i = 0; i < n; i++) { const t = t0 + (i / n) * 6.283 + (R(z + i) - 0.5) * 0.3; add(i === 1 && n > 3 ? "phone" : i % 3 === 2 ? "stand" : pose, x + Math.cos(t) * r, z + Math.sin(t) * r, Math.atan2(-Math.cos(t), -Math.sin(t)), (i + Math.floor(R(x * 3 + z) * 2)) % 2 === 0); } };
    /** Girls out together, three across. */
    const trio = (x: number, z: number, a: number) => { for (const e of [-1, 0, 1]) add("walk", x + Math.cos(a) * e * 0.56, z - Math.sin(a) * e * 0.56 + (e ? 0.12 : 0), a - e * 0.1, true); };
    const pair = (x: number, z: number, a: number, pose: Pose = "walk") => { const s = 0.29; add(pose, x + Math.cos(a) * s, z - Math.sin(a) * s, a + 0.16, false); add(pose, x - Math.cos(a) * s, z + Math.sin(a) * s, a - 0.16, true); };
    this.social = { add, ring, trio, pair }; if (!this.len) return;
    // Outside Goodluck
    ring(-9.4, -5.2, 4); ring(-10.2, -10.4, 5, 0.75); ring(-8.6, -15.2, 3); pair(-9.4, -1.9, 2.6); pair(-8.2, -18.5, 0.1); pair(-10.6, -13.6, 1.4, "chat"); add("phone", -7.7, -8, 1.5); pair(-14.8, -0.9, 1.3);
    trio(-9.3, -3.4, 0.05); trio(-9.2, -21.6, 3.2); ring(10.6, 3.6, 4); trio(10.2, 1.0, 0.1); pair(4.6, -17.5, 1.7);
    const W = PLACES.wadeshwar, RO = PLACES.roopali, VA = PLACES.vaishali, GA = PLACES.gate;
    // Wadeshwar: circles all along the front
    if (this.len > 200) for (const [d, n] of [[11, 4], [6, 5], [1, 3], [-4, 5], [-9, 4], [-12, 3]]) ring(10.4 + R(d) * 0.7, W + d, n, n > 4 ? 0.75 : 0.62); trio(9.6, W + 14, 3.1);
    if (this.len > 640) {
    // Roopali and the tea cart just past it
    ring(10, RO + 6, 4); ring(9.9, RO - 5, 5, 0.75); pair(10.2, RO, 1.6, "chat"); ring(6.7, -262, 5, 0.7, "chai"); ring(9.9, -263.4, 4, 0.62, "chai"); ring(10.8, -268, 4);
    // The wait for a table at Vaishali
    for (let i = 0; i < 26; i++) add(pick(["stand", "chat", "phone", "chat"], i * 1.7), 9.5 + R(i + 4) * 1.4, VA + 8 - i * 0.6 - R(i) * 0.2, R(i + 8) > 0.5 ? 1.57 + (R(i) - 0.5) : R(i + 2) * 6.28);
    // College gate: classes just out
    for (const [d, n, x] of [[9.5, 5, -9.2], [-9.5, 4, -9], [2.5, 4, -9.6], [-2.6, 3, -9.4], [14, 4, -9.4], [-14, 5, -9.2], [6, 4, 10.4], [-8, 4, 10.6]]) ring(x, GA + d, n, n > 4 ? 0.75 : 0.62); trio(-13.5, GA - 1, 1.5); trio(-17, GA + 1.6, 1.6); pair(-15, GA - 2.6, -1.6);
    for (const q of [-606, -180]) { pair(-6.7, q, 1.57, "chat"); pair(9.1, q - 0.4, -1.57, "chat"); add("stand", 9.2, q + 1.2, -1.5); add("phone", -6.8, q - 1.4, 1.5); }
    }
    // On parked scooters, side on, with friends standing opposite
    const seats = [2.2, -5.1, -11.6, -17.8]; for (let q = -30; q > -this.len + 10; q -= 13 + R(q) * 9) seats.push(q); for (const d of [9, 4.4, -1.8, -7.5]) seats.push(...[W + d, VA + d].filter((q) => q > -this.len));
    for (const z of seats) { if (!inside(z, this.leg.east, 3) || (Math.sin(z * 0.031 + 0.6) > 0.66 && !FRONTS.some((q) => Math.abs(z - q) < 11)) || Math.abs(z + 262) < 5) continue; for (let i = 0; i < 2 + (R(z) > 0.5 ? 1 : 0); i++) add("sit", 7.02 + R(z + i) * 0.08, z + i * 0.7, -Math.PI / 2 + (i ? -0.25 : 0.25), i === 1); if (R(z + 1) > 0.2) pair(6.15, z + 0.4, Math.PI / 2, "chat"); }
    // Couples, strollers and circles the whole way along
    for (let i = 0, z = -26; z > -this.len + 6; i++, z -= 2.2 + R(i) * 2.6) {
      const e = R(i + 0.5) > 0.3, a = (R(i + 9) > 0.5 ? 0 : Math.PI) + (R(i + 3) - 0.5) * 0.3, x = e ? 9.5 + R(i + 6) * 1.9 : -8.7 - R(i + 6) * 1.5; if (!inside(z, e ? this.leg.east : this.leg.west, 1.5)) continue;
      const t = R(i * 1.7 + 2); if (t < 0.42) pair(x, z, a); else if (t < 0.56) add("walk", x, z, a); else if (t < 0.68) trio(e ? 10.3 : -9.3, z, a); else if (t < 0.9) ring(x, z, 3 + (i % 3)); else add("phone", x, z, a);
    }
  }

  /** Height of the ground at a spot: footpaths are raised. */
  ground(x: number, z: number) { if (x > 8.7) { const e = this.leg.east.find(([a, b]) => z < a && z > b); return e && x > 8.7 + (e[2] ?? 0) ? 0.185 : 0; } if (x > -6.15) return 0; const w = this.leg.west.find(([a, b]) => z < a && z > b); return w && x < -6.15 - (w[2] ?? 0) ? 0.185 : 0; }

  protected me() {
    for (const [n, l] of [["motorcycle", { ...ride(2, true), [PART.stand]: ["#000000", -1] }], ["moto_m0", { ...look(3), 5: ["#2f5f8c", K.checks], 6: ["#2c3c5e", K.denim], 9: ["#7a2a20", K.cloth], 14: ["#d9d6cd", K.paint] }]] as [string, Look][]) { const x = new THREE.InstancedMesh(dress(sculpt(this.sc, n), [this.palette.row(l)]), this.bodyMat, 1); x.setMatrixAt(0, new THREE.Matrix4()); x.frustumCulled = false; x.castShadow = x.receiveShadow = true; this.rider.add(x); }
    this.rider.position.set(0.6, 0, this.leg.start);
    this.rider.rotation.set(0, Math.PI - 0.05, 0.05);
    this.scene.add(this.rider);
  }

  protected mode() {
    if ((this.scene.environment === null) !== this.detail.lite) { this.scene.environment = this.detail.lite ? null : this.env; this.fill.intensity = (this.plain ? 2.05 : this.detail.lite ? 1.55 : 0.38) * (this.leg.id === "fc" ? 1 : 1.25); (this.m.glass as THREE.MeshStandardMaterial).envMap = this.paintMat.envMap = this.env; }
  }

  /** Draw the street's shadows once, with everybody in place. */
  bake() {
    this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.material) { for (const q of [m.material].flat()) this.bend.apply(q); m.frustumCulled = false; } });
    this.mode();
    for (const c of this.cells) c.m.visible = c.near < 0; for (const f of this.folk) { f.batch.begin(); for (const q of f.list) f.batch.put(q.m, q.look, 40); f.batch.end(); }
    this.camera.position.set(0, 400, 400); this.camera.lookAt(0, 900, 800); this.camera.updateMatrixWorld(); this.r.shadowMap.autoUpdate = false; this.r.shadowMap.needsUpdate = true; this.r.setRenderTarget(null); this.r.render(this.scene, this.camera); this.seen = "";
  }

  /** Hand everything back to the graphics chip before another street is built. */
  dispose() { this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); if (m.material) for (const q of [m.material].flat()) { (q as THREE.MeshStandardMaterial).map?.dispose(); q.dispose(); } if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); if ((o as THREE.DirectionalLight).isDirectionalLight) (o as THREE.DirectionalLight).shadow.dispose(); }); this.composer?.dispose(); this.env?.dispose(); this.bend.uniforms.bT.value?.dispose(); for (const t of Object.values(this.t)) t.dispose(); this.scene.clear(); }

  render(w: number, h: number, eye: [number, number, number], look: [number, number, number], fov = 52) {
    this.camera.aspect = w / h; this.camera.fov = fov; this.camera.updateProjectionMatrix();
    this.bend.from(eye[2]); this.camera.position.set(...eye); this.camera.lookAt(this.bend.point(new THREE.Vector3(...look)));
    const e = new THREE.Vector3(...eye); this.camera.updateMatrixWorld(); this.view.setFromProjectionMatrix(this.pv.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    for (const c of this.cells) { const q = Math.max(0, Math.abs(c.z - e.z) - (c.near < 0 && c.far === 260 ? c.r : 0)), near = c.far === 46 || c.near === 46 ? Math.max(62, this.detail.near) : this.detail.near, full = c.far === 45 || c.far === 46 ? near : c.far; c.m.renderOrder = 2 + Math.round(Math.min(300, q)); c.m.visible = c.near < 0 ? q < Math.min(full, this.detail.far) : q >= near && q < this.detail.far; if (c.m.visible) { this.ball.center.copy(c.c); this.bend.point(this.ball.center); this.ball.radius = c.r + 2; c.m.visible = this.view.intersectsSphere(this.ball); } }
    this.gather(e.z);
    this.mode();
    // Plain graphics chips draw straight to the screen; stronger ones get soft contact shade and glow
    if (this.detail.lite) { this.r.setRenderTarget(null); this.r.render(this.scene, this.camera); return; }
    const key = `${w}x${h}x${this.detail.samples}`;
    if (key !== this.size) {
      this.size = key; this.composer?.renderTarget1.dispose(); this.composer?.renderTarget2.dispose();
      const c = (this.composer = new EffectComposer(this.r, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.detail.samples, depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType) })));
      c.setPixelRatio(1); c.setSize(w, h); this.shade ??= contactShade(this.camera); this.bloom ??= new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.05, 0.4, 1.6);
      c.addPass(new RenderPass(this.scene, this.camera)); c.addPass(this.shade); c.addPass(this.bloom); c.addPass(new OutputPass()); c.addPass(new FXAAPass());
    }
    this.shade!.enabled = this.detail.ao; this.composer!.render();
  }
  protected view = new THREE.Frustum(); protected pv = new THREE.Matrix4(); protected ball = new THREE.Sphere();
  protected size = "";
  protected shade?: ReturnType<typeof contactShade>;
  bloom?: UnrealBloomPass;
}

// Vehicles and people face +z.
/** Which picture each made-up shop shows inside: 0 clothes, 1 food, 2 shoes, 3 books, 4 ices, 5 bags. */
const SHOP: Record<string, number> = { "कॉलेज कॅफे": 1, "DENIM ADDA": 0, "चहा  वडापाव": 1, "मोमोज कॉर्नर": 1, "FOOTWEAR  चप्पल": 2, "पुस्तक घर": 3, "JUNK JEWELLERY": 5, "सँडविच पॉइंट": 1, "T-SHIRTS ₹199": 0, "आईस्क्रीम": 4, "BAGS & BELTS": 5, "झेरॉक्स  XEROX": 3, "रूपाली": 1, ROOPALI: 1, RESTAURANT: 1 };

/** Clothes, skin and hair for one person. */
export function look(n: number, her = false): Look {
  const skin = pick(["#94674f", "#a87a5e", "#7a5340", "#b58a6b", "#865c46"], n * 1.3 + 1), top: [string, number] = her ? pick<[string, number]>([["#ece8df", K.cloth], ["#1d1e22", K.cloth], ["#c9808e", K.cloth], ["#8fa88c", K.cloth], ["#a4343a", K.floral], ["#7d9cbc", K.cloth], ["#d8c7a4", K.cloth], ["#5b2f4a", K.cloth], ["#2f4668", K.floral], ["#d0743f", K.cloth], ["#ddd7ca", K.stripes], ["#b7a3c9", K.cloth], ["#7a2430", K.cloth]], n * 2.17 + 5) : pick<[string, number]>([["#d9dcde", K.cloth], ["#2f5d86", K.checks], ["#26272c", K.cloth], ["#c9704a", K.checks], ["#59663e", K.cloth], ["#41597a", K.cloth], ["#b9a58a", K.checks], ["#8a2f3a", K.cloth], ["#ddd6c8", K.stripes], ["#8a8f94", K.cloth], ["#3a4a3c", K.cloth], ["#c79a3c", K.cloth], ["#5c7f96", K.cloth]], n * 2.17 + 5);
  const legs = pick<[string, number]>([["#36486e", K.denim], ["#1f2126", K.cloth], ["#6f86a8", K.denim], ["#7d6c54", K.cloth], ["#27324c", K.denim]], n * 3.7), P = PART;
  return { [P.skin]: [skin, K.skin], [P.lips]: ["#7d463e", K.skin], [P.eye]: ["#d9d4cb", K.glass], [P.iris]: ["#1a100c", K.glass], [P.hair]: [pick(["#15100d", "#1b130f", "#2c1c13", "#3a2316"], her ? n * 1.9 : n % 2), K.hair], [P.top]: top, [P.legs]: legs, [P.shoe]: [pick(["#2a2522", "#d9d5cc", "#6b4229", "#8a2f2a", "#39414c"], n * 5), K.matte], [P.sole]: ["#d8d4cb", K.matte], [P.bag]: [pick(["#23344f", "#5f2320", "#2b2c2f", "#5a5d3a"], n * 7), K.cloth], [P.strap]: ["#1b1b1f", K.matte], [P.scarf]: [pick(["#d9a93c", "#efe6d2", "#b3405a", "#3f7a8a"], n * 9), K.cloth], [P.phone]: ["#0c0d10", K.glass], [P.cup]: ["#b87a45", K.glass], [P.helm]: [pick(["#22252b", "#a9adb2", "#7d1c22", "#23406a"], n * 4), K.paint], [P.visor]: ["#0b0e11", K.glass], [P.beard]: ["#2a1f1a", K.matte], [P.jacket]: pick<[string, number]>([["#4a6388", K.denim], ["#1b1c20", K.cloth], ["#5d5a3e", K.cloth], ["#7c93ad", K.denim], ["#6b3b2a", K.cloth]], n * 6.1) };
}
export function ride(n: number, moto: boolean): Look {
  const c = moto ? ["#16181b", "#16181b", "#6e141b", "#1b2c4f", "#2a2c30", "#16181b"] : ["#8f9499", "#a9acad", "#2b2d31", "#6b1a22", "#24365c", "#9a9fa3", "#b4b2ab", "#3e4a52", "#7d2b2f"], P = PART;
  return { [P.paint]: [c[n % c.length], K.paint], [P.trim]: ["#1c1d1f", K.matte], [P.seat]: ["#191819", K.matte], [P.silver]: ["#aeb1b5", K.metal], [P.engine]: ["#4c4f53", K.metal], [P.lamp]: ["#dfe6ea", K.glass], [P.tail]: ["#a8140c", K.lit], [P.amber]: ["#cf6f12", K.matte], [P.plate]: ["#e9e6da", K.matte], [P.tyre]: ["#141416", K.matte], [P.disc]: ["#a0a3a7", K.metal], [P.stand]: ["#a0a3a7", K.metal] };
}
export function rickshaw() {
  const K = "#151515", Y = "#e9a514", g: Geo[] = [
    paint(hull([[-1.32, 0.34], [-1.36, 0.92], [-0.42, 0.92], [-0.40, 0.36], [0.34, 0.36], [0.36, 0.60], [0.86, 0.62], [1.05, 0.40], [0.9, 0.3]], 1.24, 0.06), K, 0, 0.3), paint(box(1.29, 0.11, 0.96, 0, 0.96, -0.89), Y, 0, 0.2), paint(hull([[0.72, 0.42], [1.24, 0.46], [1.16, 0.98], [0.86, 1.04], [0.78, 0.9]], 1.02, 0.14, true), Y, 0, 0.35),
    paint(hull([[-1.36, 1.00], [-1.32, 1.52], [-1.05, 1.74], [0.45, 1.76], [0.80, 1.66], [0.78, 1.58], [0.44, 1.66], [-0.38, 1.64], [-0.44, 1.02]], 1.26, 0.08, true), "#1b1c1d"), paint(hull([[0.90, 1.02], [1.0, 1.02], [0.80, 1.60], [0.72, 1.60]], 1.08, 0.02), "#33424a", 0, 1), paint(box(0.9, 0.32, 0.03, 0, 1.34, -1.36), "#2a3338", 0, 0.9),
    paint(box(1.05, 0.13, 0.4, 0, 0.72, -0.82), "#4a1512"), paint(box(1.05, 0.5, 0.1, 0, 1.0, -1.06), "#4a1512"), paint(box(0.42, 0.1, 0.34, 0, 0.80, 0.18), "#4a1512"), ...human({ top: "#a58b5e", legs: "#8f774e", pose: "ride", z: 0.24, v: 4, bare: true }).map((q) => q.scale(1, 0.86, 1)),
    paint(ball(0.1, 0, 0.76, 1.22, 1, 1, 0.6), "#f2f4ee", 0.3, 1), paint(box(0.6, 0.13, 0.02, 0, 0.62, -1.43), Y), ...[-1, 1].flatMap((k) => [paint(box(0.05, 0.66, 0.05, k * 0.58, 1.32, 0.60), Y), paint(box(0.12, 0.1, 0.04, k * 0.5, 0.78, -1.42), "#c4170d", 0.4), paint(ball(0.07, k * 0.68, 1.22, 0.86, 0.5, 1, 0.4), "#1b1c1d")]), paint(hull([[0.86, 0.30], [1.36, 0.42], [1.34, 0.52], [0.94, 0.52]], 0.24, 0.05), Y, 0, 0.3), ...wheel(0.25, 0.11, 0, 1.12), ...wheel(0.25, 0.12, -0.58, -0.82), ...wheel(0.25, 0.12, 0.58, -0.82),
  ];
  return join(g);
}

export function cityBus() {
  const c = "#3f9a3a", g: Geo[] = [paint(hull([[-5.6, 0.4], [5.6, 0.4], [5.7, 1.3], [5.5, 2.95], [5.3, 3.08], [-5.5, 3.08], [-5.66, 2.9], [-5.66, 0.5]], 2.5, 0.12), c, 0, 0.35), paint(box(2.53, 0.95, 10.4, 0, 2.05, 0.1), "#161c20", 0, 1), paint(box(2.0, 1.0, 0.05, 0, 2.05, -5.78), "#161c20", 0, 1), paint(box(1.5, 0.28, 0.05, 0, 2.82, -5.76), "#1b1512"), paint(box(1.2, 0.16, 0.06, 0, 2.82, -5.77), "#ff9a1f", 0.9), paint(box(0.6, 0.14, 0.03, 0, 0.72, -5.79), "#e9c22a")];
  for (let i = 0; i < 9; i++) for (const x of [-1.27, 1.27]) g.push(paint(box(0.05, 0.98, 0.1, x, 2.05, -4.6 + i * 1.2), c)); for (const k of [-1, 1]) g.push(paint(box(0.2, 0.42, 0.05, k * 1.05, 1.15, -5.79), "#c0150c", 0.4), ...wheel(0.5, 0.3, k * 1.12, 3.5), ...wheel(0.5, 0.3, k * 1.12, -3.2));
  return join(g);
}
