import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CELL, cityBus, cube, FC_LEG, FCRoad, inside, LEN, look, pick, PLACES, R, rickshaw, type Geo, type Leg } from "./fcroad";
import { height, project, RIVER } from "./route";
import { dress, K, PART, sculpt } from "./sculpt";

// The road on either side of FC Road. Swargate, Tilak Road, Alka Talkies Chowk, Lakdi Pul and Deccan on one
// side; the north end of FC Road, Ganeshkhind Road and Sancheti Chowk on the other. Landmarks stand at their
// measured spots; the shops and flats between them are made up in the style of each street.
const GAP = 9.3; // how far a second carriageway pushes the left footpath out

export const SWARGATE: Leg = {
  id: "swargate", title: "Swargate to Goodluck", from: "Swargate", to: "Cafe Goodluck", mr: "गुडलक चौक", start: 2668, finish: 10, top: 2740, end: -240,
  west: [[2740, 2646], [2574, 2114], [2088, 1896], [1876, 1546], [1530, 1272], [1258, 952], [936, 640], [596, 352], [318, 218, GAP], [190, 30], ...FC_LEG.west],
  east: [[2560, 2114], [2088, 1896], [1876, 1546], [1530, 1272], [1258, 952], [936, 628], [598, 352], [316, 216], [192, 30], ...FC_LEG.east],
  zebra: [2578, 2117, 1899, 1549, 1275, 955, 644, 349, 193, 27, -180],
  spots: [["Swargate", -30, 2610], ["Hirabaug", -13, 2100], ["Abhinav Chowk", -13, 1868], ["SP College", -13, 1512], ["Tilak Smarak", -16, 1298], ["Ramnath", 14, 924], ["Alka Talkies", -15, 585], ["Lakdi Pul", 0, 432], ["Deccan", 14, 300], ["Goodluck", -14, -10]],
};
export const SHIVAJINAGAR: Leg = {
  id: "shivajinagar", title: "Goodluck to Shivajinagar", from: "Cafe Goodluck", to: "Sancheti Chowk, Shivajinagar", mr: "शिवाजीनगर", start: 1.5, finish: -2452, top: 40, end: -2600,
  west: [FC_LEG.west[0], FC_LEG.west[1], [-625, -832], [-846, -1000], [-1012, -1586, GAP], [-1672, -2440, GAP]],
  east: [FC_LEG.east[0], FC_LEG.east[1], [-623, -776], [-794, -1010], [-1024, -1590], [-1662, -2446]],
  zebra: [-605.5, -180, -778, -1014, -1588, -2443],
  spots: [["Goodluck", -14, -10], ["Wadeshwar", 13, PLACES.wadeshwar], ["Roopali", 13, PLACES.roopali], ["Vaishali", 13, PLACES.vaishali], ["College gate", -12, PLACES.gate], ["Dnyaneshwar Chowk", 13, -785], ["Bank corner", 14, -1312], ["Ganeshkhind Road", 0, -1625], ["Metro station", 0, -2000], ["Sancheti Chowk", -30, -2470]],
};
export const LEGS: Leg[] = [SWARGATE, SHIVAJINAGAR, FC_LEG];

interface Kit { w: number; H: number; shops: number[]; bw: number; parts: Record<string, Geo> }
type V3 = [number, number, number];
const NAMES: Record<"tilak" | "deccan" | "north", [string, string, string][]> = {
  tilak: [["साडी सेंटर", "#a3123a", "#ffe9a8"], ["मेडिकल  CHEMIST", "#0f7a4a", "#ffffff"], ["पुस्तके  BOOKS", "#e9e2d0", "#8a1515"], ["SPORTS", "#123c8a", "#ffffff"], ["चष्मे  OPTICS", "#ffffff", "#0f5fa8"], ["मिठाई  SWEETS", "#f2a20c", "#7a1010"], ["TAILORS", "#22252a", "#f2d27a"], ["स्टेशनरी", "#1d6fb8", "#fff3b0"], ["हॉटेल  भोजनालय", "#c9240f", "#ffffff"], ["GIFT HOUSE", "#6d1f7a", "#ffffff"], ["सायकल मार्ट", "#1f7a55", "#ffffff"], ["JEWELLERS", "#4a0f1c", "#f0cf7a"], ["ELECTRICALS", "#ffd21f", "#1a1a1a"], ["कापड दुकान", "#0f4f8f", "#ffffff"]],
  deccan: [["FOOTWEAR", "#1d1f24", "#ffffff"], ["कॅमेरा  PHOTO", "#c9240f", "#ffffff"], ["WATCHES", "#f0ece2", "#1d2a44"], ["पुस्तक भांडार", "#7a1548", "#ffe2a0"], ["MOBILE", "#1c4fd0", "#ffffff"], ["चहा नाश्ता", "#f2a20c", "#4a1205"], ["FASHION", "#101114", "#ff5c8a"], ["ट्रॅव्हल्स", "#0d7a6b", "#ffffff"]],
  north: [["MOBILE", "#1f55c8", "#ffe34d"], ["HAIR STUDIO", "#e8a019", "#20160a"], ["BAKERY", "#5a2414", "#ffe9c0"], ["CLINIC", "#ffffff", "#b3122a"], ["COFFEE", "#1c3a2c", "#f3ead2"], ["झेरॉक्स  XEROX", "#ffd400", "#111111"], ["REALTY", "#3a2f86", "#ffffff"], ["DESIGN STUDIO", "#d8d6cf", "#22252a"], ["फळे व भाजी", "#2f8a3c", "#ffffff"]],
};
const TINT = ["#ffffff", "#f6e3c2", "#f2d3bf", "#dfe7e2", "#f5dfa6", "#e8c9ac", "#dce1ea", "#efd9d9", "#cfd8c4", "#fff3da"];

export class Stretch extends FCRoad {
  private kits: Kit[] = []; private placed: { k: number; m: THREE.Matrix4; tint: string }[] = []; private wood: THREE.Matrix4[] = []; private o = new THREE.Object3D(); private seq = 0;
  private buses: [number, number, number][] = []; private autos: [number, number, number][] = [];

  protected build() {
    super.build(); if (this.leg.id === "fc") return;
    this.makeKits(); if (this.leg.id === "swargate") this.south(); else this.north();
    this.finish(); this.settle();
  }

  // Tools ------------------------------------------------------------------

  /** Build facing the road: local x = 0 is the front wall, +x goes back, z runs along it. side 1 is right, -1 left. */
  private lot(side: number, x: number, z: number, fn: () => void) { const was = this.xf; this.xf = new THREE.Matrix4().makeRotationY(side > 0 ? 0 : Math.PI).setPosition(side > 0 ? x : -x, 0, z); fn(); this.xf = was; }
  private capture(fn: () => void) { const keep = this.batch; this.batch = {}; fn(); const out: Record<string, Geo> = {}; for (const [k, l] of Object.entries(this.batch)) out[k] = mergeGeometries(l)!; this.batch = keep; return out; }

  /** A run of made-up buildings, drawn once and stood along the street many times. */
  private kit(kind: "flats" | "offices" | "glass" | "wada" | "low", w: number, floors: number, seed: number) {
    const n = Math.max(1, Math.round(w / 4.4)), bw = (w - 0.4) / n, fh = kind === "wada" ? 2.9 : 3.15, D = 10, H = kind === "low" ? 3.9 : 3.6 + (floors - 1) * fh, wall = "#e4dccb", trim = "#c9bfac", shops: number[] = [];
    const F = (g: Geo, c: string) => this.add("cloth", g, c), parts = this.capture(() => {
      if (kind !== "low") this.add("plaster", cube(D, H - 3.5, w - 0.2, D / 2, 3.5 + (H - 3.5) / 2, 0), wall); else this.add("plaster", cube(D, 0.45, w - 0.2, D / 2 - 0.4, 3.6, 0), wall);
      if (kind !== "wada") this.add("plaster", cube(0.2, 0.8, w - 0.2, 0.05, H + 0.35, 0), wall); this.add("plaster", cube(D - 2.3, 3.55, w - 0.2, 2.3 + (D - 2.3) / 2, 1.77, 0), "#b9ad97");
      for (let k = 0; k <= n; k++) this.add("plaster", cube(2.3, 3.5, 0.26, 1.1, 1.75, -w / 2 + 0.2 + k * bw), wall);
      for (let k = 0; k < n; k++) { const z = -w / 2 + 0.2 + (k + 0.5) * bw, id = seed + k * 11; shops.push(z);
        F(cube(0.6, 0.95, bw * 0.6, 0.7, 0.68, z), pick(["#b9bdc0", "#a8412f", "#8a5a34", "#3b6a86"], id)); F(cube(0.14, 0.95, bw - 0.24, -0.3, 3.42, z), "#3f3f40");
        if (R(id + 2) > 0.45) { const aw = new THREE.PlaneGeometry(1.9, bw - 0.2, 3, 3).rotateX(-Math.PI / 2), p = aw.attributes.position; for (let v = 0; v < p.count; v++) p.setY(v, (p.getX(v) + 0.95) * 0.27 - Math.sin(((p.getX(v) + 0.95) / 1.9) * Math.PI) * 0.09 + Math.sin(p.getZ(v) * 3) * 0.03); F(aw.translate(-1.3, 2.42, z), pick(["#2456a8", "#b8321f", "#d9a01f", "#2f7a55", "#5a6a7a", "#e7e0cf"], id + 4)); } }
      const nw = Math.max(2, Math.round(w / 3.1)), ww = (w - 0.5) / nw;
      for (let f = 1; f < floors; f++) {
        const y = 3.6 + (f - 1) * fh;
        if (kind === "glass") { this.add("glass", cube(0.12, fh - 0.1, w - 0.5, -0.06, y + fh / 2, 0), "#4f86b5"); for (let k = 0; k <= nw; k++) F(cube(0.09, fh, 0.05, -0.14, y + fh / 2, -w / 2 + 0.25 + k * ww), "#9fb0bd"); F(cube(0.12, 0.14, w - 0.4, -0.13, y + 0.06, 0), "#c2ccd4"); continue; }
        if (kind === "offices") { this.add("glass", cube(0.08, 1.55, w - 1.2, 0, y + 1.7, 0), "#33424c"); this.add("plaster", cube(0.75, 0.12, w - 0.4, -0.3, y + 2.6, 0), trim); this.add("plaster", cube(0.24, 0.95, w - 0.5, -0.06, y + 0.42, 0), "#cfb196"); for (let k = 0; k <= nw * 2; k++) F(cube(0.1, 1.55, 0.06, -0.05, y + 1.7, -w / 2 + 0.6 + (k * (w - 1.2)) / (nw * 2)), "#e2dccf"); continue; }
        if (kind === "wada") { // A timber gallery on posts with shutters behind
          F(cube(1.0, 0.12, w - 0.3, -0.45, y + 0.04, 0), "#4a3222"); F(cube(0.06, 0.07, w - 0.3, -0.92, y + 0.98, 0), "#4a3222"); for (let b = 0; b < w / 0.3; b++) F(cube(0.03, 0.9, 0.03, -0.92, y + 0.52, -w / 2 + 0.2 + b * 0.3), "#5b3d28");
          for (let k = 0; k <= nw; k++) F(cube(0.13, fh, 0.13, -0.88, y + fh / 2, -w / 2 + 0.25 + k * ww), "#4a3222"); for (let k = 0; k < nw; k++) { const z = -w / 2 + 0.25 + (k + 0.5) * ww; F(cube(0.08, 1.9, 1.15, -0.02, y + 1.2, z), "#2a1f18"); for (const e of [-0.42, 0.42]) F(cube(0.05, 1.85, 0.4, -0.08, y + 1.2, z + e), "#5f7f6e"); } continue; }
        this.add("plaster", cube(0.24, 0.16, w - 0.3, -0.08, y + 0.02, 0), trim);
        for (let k = 0; k < nw; k++) { const z = -w / 2 + 0.25 + (k + 0.5) * ww, id = seed + f * 17 + k * 5;
          if (R(id) > 0.5) { F(cube(0.1, 2.3, ww * 0.7, -0.01, y + 1.3, z), "#2f2a26"); this.add("plaster", cube(1.15, 0.14, ww * 0.86, -0.55, y + 0.08, z), trim); this.add("plaster", cube(1.2, 0.1, ww * 0.9, -0.55, y + fh - 0.08, z), wall); for (let b = 0; b < 9; b++) F(cube(0.025, 0.92, 0.025, -1.08, y + 0.6, z + (b / 8 - 0.5) * ww * 0.82), "#33383a"); F(cube(0.05, 0.05, ww * 0.86, -1.08, y + 1.08, z), "#33383a"); if (R(id + 1) > 0.4) for (let b = 0; b < 4; b++) F(cube(0.02, 0.75 + R(b) * 0.4, 0.45, -0.8, y + 1.72, z + (b / 3 - 0.5) * ww * 0.6), pick(["#e9e4da", "#c8432f", "#3f6fa3", "#e5b84a", "#6aa08a"], id + b)); }
          else { this.add("glass", cube(0.06, 1.35, ww * 0.52, -0.01, y + 1.75, z), "#38444c"); for (const e of [-1, 0, 1]) F(cube(0.1, 1.42, 0.06, -0.05, y + 1.75, z + e * ww * 0.26), "#e8e0d0"); this.add("plaster", cube(0.62, 0.09, ww * 0.68, -0.3, y + 2.58, z), trim); if (R(id + 3) > 0.5) F(cube(0.34, 0.58, 0.82, -0.26, y + 0.62, z), "#d9d6cd"); }
        }
      }
      if (floors > 1) this.ends(0.6, D, w - 0.2, H);
      if (kind === "wada") { F(new THREE.PlaneGeometry(6.4, w + 0.3).rotateX(-Math.PI / 2).rotateZ(0.5).translate(1.7, H + 1.0, 0), "#8a4a30"); F(new THREE.PlaneGeometry(6.4, w + 0.3).rotateX(-Math.PI / 2).rotateZ(-0.5).translate(7.2, H + 1.0, 0), "#7d432c"); }
      else if (kind === "low") F(new THREE.PlaneGeometry(4.6, w).rotateX(-Math.PI / 2).rotateZ(0.13).translate(0.4, 4.05, 0), "#7f868b");
      else { F(new THREE.CylinderGeometry(0.7, 0.7, 1.35, 12).translate(3, H + 1.4, 1), "#141416"); this.add("plaster", cube(3, 2.4, 3.2, 6, H + 1.2, -w * 0.2), wall); }
    });
    this.kits.push({ w, H, shops, bw, parts });
  }
  private makeKits() {
    this.kit("flats", 13, 4, 3); this.kit("flats", 16, 5, 41); this.kit("flats", 11, 3, 87); // 0 1 2
    this.kit("wada", 12, 3, 5); this.kit("wada", 15, 2, 23); this.kit("low", 9, 1, 61); // 3 4 5
    this.kit("offices", 17, 5, 13); this.kit("offices", 13, 4, 29); this.kit("glass", 15, 6, 7); this.kit("glass", 20, 8, 19); // 6 7 8 9
    this.kit("low", 13, 1, 71); // 10
  }
  private stand(k: number, m: THREE.Matrix4, tint?: string) { this.placed.push({ k, m, tint: tint ?? pick(TINT, this.seq * 3.7 + k) }); this.seq++; }

  /** Fill one side with buildings from a to b, with shops, boards and somebody at the counter. */
  private row(side: number, front: number, a: number, b: number, kinds: number[], names: keyof typeof NAMES, fill = 1) {
    let z = a, i = 0; const list = NAMES[names]; while (z - b > 8) {
      let k = pick(kinds, a * 0.37 + i * 5.3 + side); for (let q = 0; q < 6 && this.kits[k].w > z - b; q++) k = kinds.slice().sort((p, r) => this.kits[p].w - this.kits[r].w)[0]; const kit = this.kits[k]; if (kit.w > z - b + 3) break;
      const c = z - kit.w / 2, id = this.seq * 7; if (R(id + 1) < fill) {
        this.stand(k, new THREE.Matrix4().makeRotationY(side > 0 ? 0 : Math.PI).setPosition(side * front, 0, c));
        this.lot(side, front, c, () => kit.shops.forEach((s, q) => { const [t, bg, fg] = list[(id + q * 5) % list.length], g = new THREE.PlaneGeometry(kit.bw - 0.3, 2.75).rotateY(-Math.PI / 2).translate(2.15, 1.6, s), uv = g.attributes.uv, pic = Math.floor(R(id + q) * 6); for (let v = 0; v < 4; v++) uv.setXY(v, ((pic % 3) + uv.getX(v) * 0.98 + 0.01) / 3, 1 - (Math.floor(pic / 3) + 1 - uv.getY(v)) / 2); g.applyMatrix4(this.xf!); this.inside.push(g); this.board(t, bg, fg, 3.7, 0.82, -0.4, 3.42, s, -Math.PI / 2); if (R(id + q * 3) > 0.62) this.crowd("chat_m" + ((id + q) % 4), 1.4, s + 0.3, -Math.PI / 2, look(id + q)); }));
        if (kit.H > 9 && R(id + 5) > 0.55) this.hoard(side, front + 2, c, pick(["घर, आयुष्यासाठी", "PUNE PROPERTY EXPO", "दिवाळी सेल", "ADMISSIONS OPEN", "नाट्यप्रयोग आज"], id), pick(["#7a2a6a", "#0f4f9f", "#c9240f", "#f0b41c"], id + 1), "#ffffff", 7, 2.6, kit.H + 2.6);
      }
      z -= kit.w + 0.25 + R(id + 9) * 0.6; i++;
    }
  }
  /** Taller town behind, so the sky never opens on to nothing. */
  private skyline(a: number, b: number, sides: number[] = [-1, 1], near = 30) { for (const s of sides) for (let z = a; z > b; z -= 17 + R(z) * 12) { const k = pick([0, 1, 1, 6, 7, 8], z * 1.3 + s), x = near + R(z + 2) * 14; if (R(z + 5) > 0.2) this.stand(k, new THREE.Matrix4().compose(new THREE.Vector3(s * x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s > 0 ? 0 : Math.PI), new THREE.Vector3(1.1, 1.15 + R(z + 7) * 0.5, 1.1))); } }
  /** Buildings down both sides of a side street, and one closing the view. */
  private alley(side: number, front: number, a: number, b: number) { for (let q = 0; q < 3; q++) for (const [z, r] of [[a + 0.6, -Math.PI / 2], [b - 0.6, Math.PI / 2]]) this.stand(pick([0, 2, 3, 7], q + z), new THREE.Matrix4().makeRotationY(r + Math.PI).setPosition(side * (front + 19 + q * 16), 0, z + (r > 0 ? -0.2 : 0.2))); this.stand(1, new THREE.Matrix4().makeRotationY(side > 0 ? 0 : Math.PI).setPosition(side * (front + 72), 0, (a + b) / 2));
    for (const [z, e] of [[a - 0.9, 1], [b + 0.9, -1]]) { this.add("paver", cube(56, 0.2, 1.9, side * (front + 28), 0.085, z), "#ddd5c6"); for (let q = 0; q < 22; q++) if (R(q + z) > 0.3) this.parked(side * (front + 2 + q * 1.05), z - e * 1.9, e > 0 ? Math.PI + 0.3 : 0.3, q + z); }
    if (a - b > 13) this.autos.push([side * (front + 6), (a + b) / 2 - 1, side > 0 ? -Math.PI / 2 : Math.PI / 2]); const { pair, ring } = this.social; pair(side * (front + 5), a - 1, 1.4); ring(side * (front + 11), b + 1.2, 3); }

  private tree(x: number, z: number, s = 1, lean = 0) { const o = this.o, k = this.wood.length; o.position.set(x, 0.1, z); o.rotation.set(0, R(k * 1.3 + z) * 6.28, lean * 0.05); o.scale.set(s, s * (0.95 + R(k) * 0.2), s); o.updateMatrix(); this.wood.push(o.matrix.clone()); }
  private avenue(a: number, b: number, x: number, step: number, dens = 1, size = 1) { for (let z = a - step * 0.4; z > b; z -= step * (0.8 + R(z) * 0.45)) if (R(z + x) < dens) this.tree(x + (R(z + 3) - 0.5) * 0.4, z, size * (0.85 + R(z + 4) * 0.35), Math.sign(x)); }
  private grove(a: number, b: number, x0: number, x1: number, n: number) { for (let i = 0; i < n; i++) this.tree(x0 + R(i * 2.1 + a) * (x1 - x0), a - R(i * 3.7 + b) * (a - b), 0.9 + R(i + a) * 0.6); }

  private lamps(a: number, b: number, l = -6.45, r = 8.98) { for (let z = a - 6; z > b; z -= 25) for (const s of [-1, 1]) { const x = s < 0 ? l : r; if (!inside(z, s < 0 ? this.leg.west : this.leg.east)) continue; this.add("metal", new THREE.CylinderGeometry(0.075, 0.1, 3, 8).translate(x, 1.6, z), "#1c62b8"); this.add("metal", new THREE.CylinderGeometry(0.06, 0.075, 4.6, 8).translate(x, 5.4, z), "#eef1f3"); this.add("metal", new THREE.CylinderGeometry(0.035, 0.05, 2.2, 6).rotateZ(s * 1.35).translate(x - s * 1.02, 7.9, z), "#1c62b8"); this.add("metal", cube(0.62, 0.09, 0.24, x - s * 2.2, 8.12, z), "#dfe3e6"); } }
  private hoard(side: number, x: number, z: number, t: string, bg: string, fg: string, w: number, h: number, y: number) { this.board(t, bg, fg, w, h, side * x, y, z, 0); for (const e of [-0.42, 0.42]) this.add("metal", cube(0.14, y + h / 2 > 9 ? h + 2.5 : y + h / 2, 0.14, side * x + e * w, y + h / 2 > 9 ? y - 1.1 : (y + h / 2) / 2, z - 0.12), "#4c5053"); this.add("metal", cube(w + 0.2, h + 0.2, 0.08, side * x, y, z - 0.07), "#3c4043"); }
  private wall(side: number, x: number, a: number, b: number, h: number, c: string, top?: string) { for (let z = a; z > b; z -= CELL) { const e = Math.max(b, z - CELL); this.add("plaster", cube(0.35, h, z - e, side * x, h / 2, (z + e) / 2), c); if (top) this.add("tin", new THREE.PlaneGeometry(z - e, 1.5, Math.ceil((z - e) / 4), 1).rotateY(Math.PI / 2).translate(side * x, h + 0.72, (z + e) / 2), top); } }
  /** The strip between two carriageways: striped kerbs, a hedge and small trees. */
  private median(a: number, b: number, hedge = true) {
    for (let z = a; z > b; z -= 1.05) for (const x of [-6.12, -7.5]) this.add("plaster", cube(0.24, 0.42, 1.02, x, 0.2, z - 0.5), Math.round(z / 1.05) % 2 ? "#e0a019" : "#232220");
    for (let z = a; z > b; z -= CELL) { const e = Math.max(b, z - CELL); this.add("dark", cube(1.2, 0.3, z - e, -6.81, 0.18, (z + e) / 2), "#5b4a35"); }
    if (!hedge) return; const cards: { p: THREE.Vector3; n: THREE.Vector3; s: number; tone: number }[] = [], n = Math.round((a - b) * 26);
    for (let i = 0; i < n; i++) { const z = a - R(i * 1.7 + a) * (a - b), u = R(i + 0.3) - 0.5, y = R(i + 0.6), v = new THREE.Vector3(u * 2, 0.5 + y, (R(i) - 0.5) * 0.5).normalize(); cards.push({ p: new THREE.Vector3(-6.81 + u * 0.95, 0.4 + y * (0.55 + 0.25 * Math.sin(z * 0.8)), z), n: v, s: 0.42 + R(i + 0.9) * 0.2, tone: 0.5 + y * 0.6 }); } this.foliage("hedge", cards, 0.7);
  }

  /** A concrete deck swept along a line, standing on piers. */
  private deck(pts: V3[], w: number, hex: string, every: number, pier: (x: number, y: number, z: number) => void, deep = 1.8) {
    const S: [number, number][] = [[-w / 2, 0.9], [-w / 2 + 0.25, 0.9], [-w / 2 + 0.25, 0], [w / 2 - 0.25, 0], [w / 2 - 0.25, 0.9], [w / 2, 0.9], [w / 2, -0.35], [w * 0.27, -deep], [-w * 0.27, -deep], [-w / 2, -0.35]];
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, "centripetal"), L = c.getLength(), n = Math.ceil(L / 4), P = c.getSpacedPoints(n), ring = P.map((p, i) => { const d = P[Math.min(n, i + 1)].clone().sub(P[Math.max(0, i - 1)]), l = Math.hypot(d.x, d.z) || 1, nx = -d.z / l, nz = d.x / l; return S.map(([u, v]) => new THREE.Vector3(p.x + nx * u, p.y + v, p.z + nz * u)); });
    for (let i = 0; i < n; i += 12) { const pos: number[] = []; for (let k = i; k < Math.min(n, i + 12); k++) for (let q = 0; q < S.length; q++) { const r = (q + 1) % S.length, a = ring[k][q], b = ring[k][r], d = ring[k + 1][q], e = ring[k + 1][r]; for (const v of [a, b, d, b, e, d]) pos.push(v.x, v.y, v.z); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); this.add("slab", g, hex); }
    for (let s = every * 0.4; s < L; s += every) { const p = c.getPointAt(s / L); if (p.y > 3) pier(p.x, p.y - deep, p.z); }
  }
  private round = (r: number, hex: string) => (x: number, y: number, z: number) => { this.add("plaster", new THREE.CylinderGeometry(r, r, y, 18).translate(x, y / 2, z), hex); this.add("plaster", new THREE.CylinderGeometry(r * 2.1, r, 1.5, 18).translate(x, y - 0.75, z), hex); };
  /** Points given on the map, turned into street spots. */
  private onMap(pts: [number, number, number][]): V3[] { return pts.map(([e, n, y]) => { const p = project(e, n); return [p.x, y - height(p.z), p.z] as V3; }); }

  private life(a: number, b: number, side: number, x0: number, x1: number, step: number) {
    const { add, ring, trio, pair } = this.social; for (let i = 0, z = a; z > b; i++, z -= step * (0.6 + R(z) * 0.8)) { const x = x0 + R(z + 1) * (x1 - x0), t = R(z * 1.7 + 2), w = (R(z + 9) > 0.5 ? 0 : Math.PI) + (R(z + 3) - 0.5) * 0.3; if (!inside(z, side < 0 ? this.leg.west : this.leg.east, 1.5)) continue; if (t < 0.34) add("walk", x, z, w); else if (t < 0.6) pair(x, z, w); else if (t < 0.7) trio(x, z, w); else if (t < 0.88) ring(x, z, 3 + (i % 2)); else add("phone", x, z, w); }
  }
  private park(a: number, b: number, fill = 0.85) { let k = Math.round(a); for (let z = a; z > b; z -= 0.8 + R(z) * 0.25) { k++; if (!inside(z, this.leg.east, 2) || Math.sin(z * 0.047) > fill) continue; if (Math.sin(z * 0.031 + 0.6) > 0.7) { if (R(k) > 0.72) { this.crowd("car", 7.45, z - 2, Math.PI, { [PART.paint]: [pick(["#e8e8e6", "#2b4a78", "#8f9499", "#8d1f1c", "#26282c"], k), K.paint], [PART.visor]: ["#1a2226", K.glass] }, 0); z -= 4.4; } continue; } if (R(k * 5.3) < 0.9) this.parked(7.5 + R(k) * 0.3, z, Math.PI / 2 - 0.42 + (R(k + 2) - 0.5) * 0.24, k); } }
  /** A tall blue road sign over the lanes. */
  private overhead(z: number, l: string, r: string) { for (const x of [-6.8, 9.2]) this.add("metal", new THREE.CylinderGeometry(0.14, 0.18, 7.4, 10).translate(x, 3.7, z), "#9aa1a6"); this.add("metal", cube(16.2, 0.22, 0.22, 1.2, 7.2, z), "#9aa1a6"); this.board(l, "#0f5aa8", "#ffffff", 6.2, 1.5, -2.3, 6.5, z + 0.2, 0); this.board(r, "#0f5aa8", "#ffffff", 6.2, 1.5, 4.4, 6.5, z + 0.2, 0); }
  private bronze(x: number, y: number, z: number, a: number, size = 1.9) { const row = this.palette.row(Object.fromEntries(Object.values(PART).map((p) => [p, ["#6b4a26", K.paint]])) as ReturnType<typeof look>), m = new THREE.InstancedMesh(dress(sculpt(this.sc, "stand_m0", 1), [row]), this.bodyMat, 1); m.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), new THREE.Vector3(size, size, size))); m.castShadow = true; this.scene.add(m); }
  /** Windows, sunshades and a drainpipe on a building's two end walls. */
  private ends(x0: number, x1: number, w: number, H: number, y0 = 3.6, lit = "#38444c") { const n = Math.max(1, Math.round((x1 - x0) / 3.4)), s = (x1 - x0) / n; for (const e of [-1, 1]) { for (let y = y0; y + 2.6 < H; y += 3.15) for (let k = 0; k < n; k++) { const x = x0 + (k + 0.5) * s, z = (e * w) / 2; this.add("glass", cube(1.35, 1.35, 0.06, x, y + 1.6, z + e * 0.02), lit); for (const q of [-0.7, 0, 0.7]) this.add("cloth", cube(0.07, 1.42, 0.1, x + q, y + 1.6, z + e * 0.05), "#e8e0d0"); this.add("plaster", cube(1.8, 0.09, 0.5, x, y + 2.42, z + e * 0.22), "#c9bfac"); } this.add("cloth", cube(0.11, H - 0.5, 0.11, x0 + 0.5, H / 2, (e * w) / 2 + e * 0.08), "#8d8a82"); } }

  private finish() {
    const z = this.leg.finish - 1.5; for (const x of [-6.3, 8.9]) this.add("metal", new THREE.CylinderGeometry(0.12, 0.16, 7, 12).translate(x, 3.5, z), "#d9d9d4"); this.board(this.leg.mr, "#ffcf24", "#1a1a18", 15, 1.7, 1.3, 6.3, z, 0);
    for (let i = 0; i < 15; i++) for (let j = 0; j < 2; j++) this.add("cloth", cube(1, 0.42, 0.05, -5.7 + i, 5.0 + j * 0.42, z), (i + j) % 2 ? "#f4f2ea" : "#16181a");
  }

  private settle() {
    const cells = new Map<string, typeof this.placed>(); for (const p of this.placed) { const k = `${p.k}:${Math.floor(p.m.elements[14] / CELL)}:${Math.abs(p.m.elements[12]) > 28}`; if (!cells.has(k)) cells.set(k, []); cells.get(k)!.push(p); }
    for (const l of cells.values()) for (const [part, g] of Object.entries(this.kits[l[0].k].parts)) { const m = new THREE.InstancedMesh(g, this.m[part], l.length); l.forEach((p, i) => { m.setMatrixAt(i, p.m); if (part === "plaster") m.setColorAt(i, new THREE.Color(p.tint)); }); this.place(m); }
    this.forest.forEach((kd, k) => { const at = this.wood.filter((_, i) => i % 3 === k); this.scatter(kd.wood, this.m.bark, at, kd.thin.wood, undefined, 46); this.scatter(kd.leaf, this.leafM, at, kd.thin.leaf, undefined, 46); });
    for (const [g, l] of [[cityBus(), this.buses], [rickshaw(), this.autos]] as [Geo, [number, number, number][]][]) if (l.length) this.scatter(g, this.paintMat, l.map(([x, z, a]) => new THREE.Matrix4().makeRotationY(a).setPosition(x, this.ground(x, z), z)));
  }

  // Swargate to Goodluck ----------------------------------------------------

  private south() {
    const { add, ring, pair, trio } = this.social, L = -1, F = 12.7, FL = 11.9;
    this.swargate();
    // Tilak Road, a shop front the whole way under old trees
    const town = [0, 1, 2, 3, 4, 7, 0, 5, 6], old = [3, 4, 2, 0, 5, 3];
    this.row(1, F, 2548, 2116, town, "tilak"); this.row(L, FL, 2478, 2136, town, "tilak");
    this.row(1, F, 2068, 1898, town, "tilak"); this.row(L, FL, 2078, 1898, old, "tilak");
    this.row(1, F, 1846, 1552, [0, 1, 7, 6, 2, 8], "tilak"); this.row(L, FL, 1836, 1640, town, "tilak");
    this.row(1, F, 1506, 1274, [0, 1, 6, 3, 2], "tilak"); this.row(L, FL, 1430, 1320, old, "tilak");
    this.row(1, F, 1256, 954, town, "tilak"); this.row(L, FL, 1256, 954, old, "tilak");
    this.row(1, F, 912, 690, [0, 2, 3, 4, 7], "tilak"); this.row(L, FL, 934, 646, [0, 1, 6, 3, 8], "tilak");
    for (const [a, b] of [[2114, 2088], [1896, 1876], [1546, 1530], [1272, 1258], [952, 936]]) for (const s of [-1, 1]) this.alley(s, s > 0 ? F : FL, a, b);
    this.skyline(2540, 660); this.avenue(2560, 660, 9.7, 17, 0.62, 0.95); this.avenue(2560, 1560, -7.3, 15, 0.7); this.avenue(1430, 660, -7.3, 15, 0.7); this.lamps(2560, 200); this.park(2540, 660); this.life(2550, 640, 1, 9.4, 11.6, 5.2); this.life(2560, 640, L, -7.6, -10.3, 6.2);
    // Hirabaug: a low stone hall with an orange eave behind a railing; clinic and snacks opposite
    this.lot(L, FL + 3, 2101 - 24, () => { this.add("plaster", cube(8, 3.6, 17, 4, 1.8, 0), "#8e8a80"); this.add("cloth", cube(1.4, 0.28, 18, -0.4, 3.7, 0), "#c8542a"); this.add("plaster", cube(1.0, 1.1, 7, 0.4, 4.3, 0), "#8e8a80"); this.board("हिराबाग मित्र मंडळ", "#6f6b62", "#f0e2b4", 5.6, 0.7, -0.14, 4.35, 0, -Math.PI / 2); this.add("warm", cube(0.1, 2.5, 4.6, -0.03, 1.5, 0), "#5b2f18"); for (const e of [-2.5, 2.5, -7, 7]) this.add("plaster", new THREE.CylinderGeometry(0.22, 0.26, 3.4, 12).translate(-0.8, 1.7, e), "#a9a498"); this.add("plaster", cube(0.3, 0.7, 19, -3, 0.5, 0), "#8a8578"); for (let q = -9; q <= 9; q += 0.5) this.add("metal", cube(0.03, 0.7, 0.03, -3, 1.2, q), "#1f2223"); this.add("metal", new THREE.CylinderGeometry(0.03, 0.03, 3, 6).translate(1, 6.2, 0), "#d8d8d8"); this.add("cloth", cube(0.04, 0.7, 1.2, 1, 7.2, 0.6), "#ff7a12"); });
    this.shopfront(1, F, 2080, 14, 4, "#e2b94e", [["माधवबाग  CLINIC", "#ffffff", "#c22a2a"], ["HOT CHIPS", "#ffd21f", "#c9240f"], ["व्हिडिओ गेम", "#d9201a", "#fff2a0"]]);
    // Abhinav Chowk: the art college in peach with curved bays and a painted wall; a white shop cube across
    this.lot(L, FL + 4, 1857, () => { for (const [z, w] of [[-6.6, 12], [6.6, 12]] as [number, number][]) { const g = new THREE.CylinderGeometry(6, 6, 15.2, 28, 7, false, Math.PI, Math.PI).translate(6, 7.8, z); void w; this.add("plaster", g, "#e9ab86"); for (let f = 0; f < 4; f++) { this.add("glass", new THREE.CylinderGeometry(6.06, 6.06, 1.7, 28, 1, true, Math.PI, Math.PI).translate(6, 3.3 + f * 3.6, z), "#3c4750"); for (let q = 1; q < 14; q++) { const t = Math.PI / 2 + (q / 14) * Math.PI; this.add("cloth", cube(0.09, 1.75, 0.09, 6 + Math.cos(t) * 6.08, 3.3 + f * 3.6, z + Math.sin(t) * 6.08), "#f3e2cf"); } } } this.add("plaster", cube(10, 15.6, 27, 11, 7.8, 0), "#e6a681"); this.ends(8, 16, 27, 15.6, 0.6); this.board("अभिनव कला महाविद्यालय", "#f3ddc6", "#a3301c", 7.2, 1.0, -0.2, 1.9 + 3.2, 0, -Math.PI / 2); this.add("plaster", cube(0.3, 1.9, 26, -3.4, 1.05, 0), "#2f8f9f"); const c = ["#f0b41c", "#e2542c", "#2f7a4a", "#f3ead2", "#7a3f8a", "#e07a9a"]; for (let q = 0; q < 60; q++) this.add("cloth", new THREE.CircleGeometry(0.14 + R(q) * 0.42, 14).rotateY(-Math.PI / 2).translate(-3.57 - q * 0.0006, 0.6 + R(q + 3) * 1.1, -12.4 + R(q + 7) * 24.8), pick(c, q)); });
    this.lot(1, F + 1, 1860, () => { this.add("plaster", cube(11, 8.4, 15, 5.5, 4.2, 0), "#f2efe8"); this.add("glass", cube(0.12, 5.4, 6, -0.03, 4.4, -2.6), "#6f8a96"); this.board("CLAI WORLD", "#b8141c", "#ffffff", 3.7, 0.9, -0.12, 5.2, 4.6, -Math.PI / 2); this.add("dark", cube(0.2, 2.7, 4, -0.03, 1.4, 4.2), "#1d1c1b"); }); this.hoard(1, F + 7, 1866, "लग्न खरेदी करताय?", "#16202c", "#ffd94a", 8, 3.6, 11.4); this.hoard(1, F + 17, 1862, "SOLD OUT", "#c9203a", "#ffffff", 8, 3.6, 12);
    // SP College: trees over a wall, the steel arch of its gate, the stone hall behind
    this.wall(L, FL, 1636, 1549, 1.7, "#8d8675"); this.wall(L, FL, 1528, 1518, 1.7, "#8d8675"); this.wall(L, FL, 1505, 1434, 1.7, "#8d8675"); this.grove(1640, 1552, -15, -40, 26); this.grove(1500, 1436, -15, -44, 24); this.grove(1526, 1518, -15, -20, 2);
    this.lot(L, FL, 1511.5, () => { for (const e of [-5.4, 5.4]) { this.add("plaster", cube(0.9, 3.0, 0.9, 0, 1.5, e), "#77705f"); for (const p of [-0.3, 0.3]) for (const q of [-0.3, 0.3]) this.add("metal", cube(0.07, 5.6, 0.07, p, 2.8, e + q), "#8e9498"); for (let k = 0; k < 9; k++) this.add("metal", cube(0.05, 0.85, 0.05, -0.3, 0.6 + k * 0.6, e), "#8e9498"); } for (const y of [5.2, 6.1]) this.add("metal", cube(0.6, 0.09, 11.6, 0, y, 0), "#8e9498"); this.board("सर परशुरामभाऊ महाविद्यालय", "#7d8488", "#ffffff", 9.4, 0.85, -0.34, 5.65, 0, -Math.PI / 2); for (let q = -4.6; q <= 4.6; q += 0.3) this.add("metal", cube(0.05, 2.2, 0.05, 0.4, 1.2, q), "#d8d8d2"); this.add("dark", cube(34, 0.04, 8, 18, 0.02, 0), "#6b655c"); this.add("plaster", cube(9, 11, 34, 40, 5.5, 0), "#857a63"); this.add("cloth", new THREE.CylinderGeometry(0.4, 6.8, 3.4, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 3.6).translate(40, 12.7, 0), "#8a4232"); for (let f = 0; f < 3; f++) for (let q = -7; q <= 7; q++) { this.add("dark", cube(0.1, 2, 1.1, 35.46, 2.2 + f * 3.5, q * 2.2), "#2b2622"); this.add("plaster", new THREE.CylinderGeometry(0.72, 0.72, 0.14, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(35.45, 3.2 + f * 3.5, q * 2.2), "#c9bd9f"); } });
    ring(-9, 1514, 5, 0.75); ring(-9.4, 1507, 4); trio(-9, 1521, 0.1); ring(-8.4, 1502, 4); pair(-9.8, 1526, 1.5, "chat"); add("phone", -8, 1510, 1.4);
    // Opposite: the green chemist under Raviraj
    this.lot(1, F, 1517, () => { this.add("plaster", cube(11, 14, 19, 6, 9.6, 0), "#ece8dd"); for (let f = 0; f < 4; f++) { this.add("glass", cube(0.1, 1.6, 17.6, 0.46, 5.9 + f * 3.1, 0), "#54707f"); for (let q = 0; q <= 14; q++) this.add("cloth", cube(0.12, 1.7, 0.1, 0.42, 5.9 + f * 3.1, -8.8 + q * 1.257), "#e6e2d6"); } this.ends(1, 11.5, 19, 16.6, 4.6); this.add("plaster", cube(0.5, 1.9, 18.6, -0.1, 3.95, 0), "#0f6b4a"); this.board("WELLNESS FOREVER", "#0f6b4a", "#ffffff", 8.4, 1.3, -0.38, 3.95, 3.6, -Math.PI / 2); this.board("DAY & NIGHT", "#0f6b4a", "#ffffff", 5.2, 1.3, -0.38, 3.95, -5.2, -Math.PI / 2); this.add("warm", cube(0.2, 2.8, 17.6, 0.6, 1.8, 0), "#dfe8e2"); for (let q = 0; q < 8; q++) this.add("cloth", cube(0.3, 2.9, 0.16, 0.2, 1.8, -8.6 + q * 2.46), "#f0ede4"); for (let q = 0; q < 4; q++) this.add("paver", cube(0.4, 0.18, 17, -1.6 + q * 0.4, 0.1 + q * 0.16, 0), "#cfc9bc"); for (let q = 0; q < 7; q++) this.board("RAVIRAJ"[q], "#f4f1ea", "#c2141c", 1.0, 1.0, -0.8, 13.4 - q * 1.02, 9.6, 0); this.board("रविराज", "#ece8dd", "#c2381c", 4, 1.1, 0.38, 13.6, -2, -Math.PI / 2); });
    // Tilak Smarak Mandir: a broad grey block on legs with a brown relief, set back behind its yard
    this.lot(L, 24, 1296, () => { this.add("plaster", cube(20, 6.4, 34, 10, 8.4, 0), "#c9c8c2"); this.add("glass", cube(0.2, 1.5, 32, -0.05, 6.4, 0), "#33393c"); for (let q = -3; q <= 3; q++) this.add("plaster", cube(1.1, 5.4, 0.7, 0.6, 2.7, q * 5.2), "#a9a79f"); this.add("dark", cube(0.3, 4.8, 33, 5, 2.4, 0), "#27221e"); this.add("plaster", cube(0.5, 3.4, 6.4, -3, 1.9, -11), "#7a3f28"); for (let q = 0; q < 26; q++) this.add("plaster", new THREE.SphereGeometry(0.3 + R(q) * 0.25, 10, 8).scale(0.4, 1, 1).translate(-3.27, 0.9 + R(q + 2) * 2.2, -13.7 + R(q + 5) * 5.4), "#8f5236"); this.board("टिळक स्मारक मंदिर", "#c9c8c2", "#3a2a1e", 10, 1.4, -0.12, 9.6, 3, -Math.PI / 2); this.add("paver", cube(12, 0.12, 34, -6, 0.04, 0), "#cfc6b5"); }); this.wall(L, FL, 1318, 1306, 1.2, "#b7ae9b"); this.wall(L, FL, 1288, 1274, 1.2, "#b7ae9b"); ring(-16, 1300, 5, 0.75); ring(-17, 1291, 4); this.tree(-15, 1312, 0.9); this.tree(-15.5, 1280, 0.9);
    // Ramnath, the misal place
    this.shopfront(1, F, 923, 15, 4, "#d9d2c2", [["हॉटेल रामनाथ", "#f07a14", "#ffffff"], ["रामनाथ  मिसळ", "#f07a14", "#fff6d0"], ["JEANS  SHIRTS", "#1c4fa8", "#ffe34d"]]); ring(10.4, 925, 5, 0.75); ring(10.6, 919, 4); pair(10, 930, 0.2, "chat");
    this.alka(); this.bridge(); this.deccan();
  }

  /** A building with named shops below and flats above. */
  private shopfront(side: number, x: number, z: number, w: number, floors: number, wall: string, signs: [string, string, string][]) {
    this.lot(side, x, z, () => { const n = signs.length, bw = w / n; this.add("plaster", cube(10, (floors - 1) * 3.1, w, 5, 3.9 + ((floors - 1) * 3.1) / 2, 0), wall); this.add("plaster", cube(7.6, 3.9, w, 6.2, 1.95, 0), "#a89c86"); for (let k = 0; k <= n; k++) this.add("plaster", cube(2.4, 3.9, 0.3, 1.2, 1.95, -w / 2 + k * bw), wall);
      signs.forEach(([t, bg, fg], k) => { const c = -w / 2 + (k + 0.5) * bw; this.board(t, bg, fg, bw - 0.3, 1.15, -0.24, 3.55, c, -Math.PI / 2); this.interior(t, 0.1, c, bw, Math.round(z) + k); this.add("lamp", cube(1.6, 0.05, 0.1, 0.9, 2.9, c), "#fff3dc"); });
      this.ends(0.6, 10, w, 3.9 + (floors - 1) * 3.1, 4);
      for (let f = 1; f < floors; f++) { const y = 4 + (f - 1) * 3.1; this.add("plaster", cube(0.9, 0.14, w, -0.4, y, 0), "#cfc5b2"); for (let k = 0; k < Math.round(w / 3); k++) { const c = -w / 2 + (k + 0.5) * (w / Math.round(w / 3)); this.add("glass", cube(0.08, 1.5, 1.7, -0.01, y + 1.7, c), "#3a464e"); this.add("cloth", cube(0.1, 0.1, 1.9, -0.05, y + 2.5, c), "#efe8da"); for (let b = 0; b < 8; b++) this.add("metal", cube(0.025, 0.85, 0.025, -0.8, y + 0.5, c + (b / 7 - 0.5) * 2.6), "#33383a"); this.add("metal", cube(0.05, 0.05, 2.7, -0.8, y + 0.95, c), "#33383a"); } } });
  }

  /** Swargate: Satara Road beside the flyover, then the big open junction at Jedhe Chowk. */
  private swargate() {
    const { ring, pair, trio, add } = this.social, green = "#2f7d62", conc = "#b3aea3";
    // The flyover runs beside the road, crosses over the chowk and carries on north
    this.deck(this.onMap([[1600, -1720, 7.6], [1640, -1600, 7.6], [1664, -1505, 7.6], [1684, -1425, 7.6], [1704, -1340, 7.6], [1722, -1250, 7.4], [1740, -1150, 5.4], [1752, -1080, 2.4], [1760, -1030, 0.2]]), 9, conc, 26, (x, y, z) => { this.add("plaster", cube(1.5, y, 2.6, x, y / 2, z), green); this.add("plaster", cube(6.4, 1.2, 2.2, x, y - 0.5, z), conc); this.board("स्वारगेट", green, "#ffffff", 2.3, 0.5, x, 3.6, z + 1.33, 0); }, 2.0);
    this.deck(this.onMap([[1684, -1425, 7.6], [1690, -1385, 7.6], [1722, -1352, 7.4], [1775, -1338, 6.2], [1850, -1335, 2.6], [1900, -1335, 0.2]]), 7.5, conc, 24, (x, y, z) => { this.add("plaster", cube(1.5, y, 1.8, x, y / 2, z), green); }, 1.7);
    for (let z = 2740; z > 2646; z -= 1.05) this.add("plaster", cube(0.24, 0.4, 1.02, 8.6, 0.2, z - 0.5), Math.round(z / 1.05) % 2 ? "#e0a019" : "#232220"); for (let z = 2740; z > 2646; z -= 2) { this.add("metal", cube(0.05, 1, 0.05, 8.7, 0.8, z), "#7d8488"); } for (const y of [0.8, 1.3]) this.add("metal", cube(0.04, 0.05, 94, 8.7, y, 2693), "#7d8488");
    // Left: the multi-level transport hub over the metro, stalls and autos under the trees in front of it
    this.lot(-1, 20, 2690, () => { for (let f = 0; f < 5; f++) { this.add("plaster", cube(26, 0.55, 88, 13, 3.8 + f * 3.4, 0), "#a7a297"); this.add("plaster", cube(0.35, 1.05, 88, 0.1, 4.5 + f * 3.4, 0), "#b9b4a8"); this.add("dark", cube(0.3, 2.6, 86, 9, 2.2 + f * 3.4, 0), "#2c2a28"); } for (let q = -5; q <= 5; q++) for (const x of [1.2, 7]) this.add("plaster", cube(0.9, 17.4, 0.9, x, 8.7, q * 8.4), "#9f9a8f"); this.board("स्वारगेट मेट्रो स्थानक  SWARGATE METRO", "#4a1f7a", "#ffffff", 13, 1.5, -0.2, 7.9, -14, -Math.PI / 2); });
    this.row(-1, 12.6, 2738, 2650, [5, 10], "tilak"); this.avenue(2738, 2646, -9.6, 14, 0.8, 1.05); for (let z = 2734; z > 2650; z -= 3.6 + R(z) * 2) this.autos.push([-4.95 + (R(z) - 0.5) * 0.3 - 0.1, z, Math.PI]);
    // The chowk's west corner: cream blocks with scaffolding for hoardings on the roof
    this.lot(-1, 15, 2548, () => { this.add("plaster", cube(16, 18, 22, 8, 9, 12), "#d8d0bd"); this.add("plaster", cube(18, 10.5, 34, 9, 5.25, -16), "#cbc3b0"); for (const [c, w, n, H] of [[12, 22, 5, 5], [-16, 34, 8, 3]] as [number, number, number, number][]) for (let f = 0; f < H; f++) for (let k = 0; k < n; k++) { const z = c - w / 2 + (k + 0.5) * (w / n); this.add("glass", cube(0.08, 1.5, w / n - 1.4, -0.02, 2.4 + f * 3.4, z), "#36424a"); this.add("plaster", cube(0.8, 0.12, w / n - 0.7, -0.4, 3.3 + f * 3.4, z), "#b9b09c"); } { const was = this.xf!; this.xf = was.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 12)); this.ends(1, 15, 22, 18, 0.2); this.xf = was.clone().multiply(new THREE.Matrix4().makeTranslation(1, 0, -16)); this.ends(0, 16, 34, 10.5, 0.2); this.xf = was; } for (let q = 0; q < 12; q++) this.add("metal", cube(0.12, 5, 0.12, 1.5, 20.4, 2 + q * 1.85), "#5a5e60"); for (const y of [18.8, 20.4, 22.4]) this.add("metal", cube(0.1, 0.1, 21, 1.5, y, 12), "#5a5e60"); });
    this.hoard(-1, 17, 2560, "CONTACT  98XXXXXX58", "#f4f2ec", "#1d1f22", 9, 3.6, 14.4); this.hoard(-1, 18, 2526, "पुणे ऑटो एक्सपो", "#d9201a", "#ffe34d", 8.4, 3.2, 14);
    // Right: the ST stand, its sheds, and buses everywhere
    this.lot(1, 34, 2690, () => { this.add("plaster", cube(14, 7, 70, 7, 3.5, 0), "#d9cfb4"); this.add("cloth", cube(9, 0.3, 74, -4.5, 5.2, 0), "#2f5f9a"); for (let q = -8; q <= 8; q++) this.add("metal", cube(0.2, 5.1, 0.2, -8.4, 2.55, q * 4.4), "#c9c9c4"); this.board("स्वारगेट बसस्थानक", "#c9240f", "#ffffff", 13, 1.6, -9.1, 5.6, 0, -Math.PI / 2); });
    for (const [x, z, a] of [[27, 2724, 1.2], [27.5, 2716, 1.2], [27, 2706, 1.2], [27.2, 2697, 1.2], [27, 2686, 1.2], [27, 2676, 1.2], [-15, 2612, 2.6], [-20, 2596, 2.2], [27, 2618, 0.4], [32, 2604, 0.5], [21, 2584, 2.9]] as [number, number, number][]) this.buses.push([x, z, a]);
    this.grove(2640, 2566, 34, 70, 16); this.grove(2640, 2560, -44, -80, 14); this.skyline(2735, 2640, [1], 56); this.skyline(2735, 2560, [-1], 62);
    // Keshavrao Jedhe on his plinth in the middle island
    this.add("plaster", new THREE.CylinderGeometry(4.2, 4.4, 0.5, 30).translate(14.5, 0.25, 2606), "#cfc7b4"); this.add("plaster", new THREE.CylinderGeometry(1.1, 1.5, 3.2, 8).translate(14.5, 2, 2606), "#6f6a60"); this.bronze(14.5, 3.6, 2606, 0.4); for (let q = 0; q < 24; q++) { const t = (q / 24) * 6.283; this.add("metal", cube(0.05, 1, 0.05, 14.5 + Math.cos(t) * 4.1, 0.9, 2606 + Math.sin(t) * 4.1), "#c9a63a"); }
    for (let i = 0; i < 9; i++) ring(-8.2 - R(i) * 2, 2734 - i * 10, 3 + (i % 3)); trio(-9, 2652, 0.2); for (let i = 0; i < 12; i++) add(i % 2 ? "phone" : "stand", -8.6 - R(i) * 2.2, 2570 - i * 3.1, 1.6 + R(i)); pair(10.4, 2556, 0.1); ring(10.6, 2551, 5, 0.75);
    this.overhead(2632, "↖ टिळक रोड  TILAK ROAD", "शंकरशेठ रोड ↗");
  }

  /** Alka Talkies Chowk: the salmon cinema with its white crown, and the last tarpaulined wooden house across from it. */
  private alka() {
    const { ring, pair, trio } = this.social;
    this.lot(-1, 16, 582, () => {  this.add("plaster", cube(20, 10, 11, 10, 5, -8), "#d98a72"); this.add("plaster", cube(20, 12.4, 11, 10.3, 6.2, 2.4), "#e9e3d6"); this.add("plaster", cube(20, 13.4, 8, 10.6, 6.7, 11.6), "#a5452f"); for (let q = 0; q < 7; q++) this.add("plaster", cube(0.5, 1.1 + 0.5 * Math.sin((q / 6) * Math.PI), 1.05, 0.5, 12.9, -2.2 + q * 1.55), "#e9e3d6"); for (let q = 0; q < 8; q++) this.add("plaster", cube(0.3, 11.6, 0.24, 0.2, 5.9, -2.7 + q * 1.46), "#cfc7b6"); this.add("plaster", cube(4.6, 0.5, 13, -2.1, 3.9, 2), "#e2dccd"); for (const e of [8, -4]) this.add("plaster", cube(0.5, 3.8, 0.5, -4, 1.9, e), "#c96f58"); this.board("अलका", "#d98a72", "#fff4e2", 4.6, 1.5, -0.12, 8.6, -8.2, -Math.PI / 2); this.board("ALAKA", "#a5452f", "#ffffff", 4.6, 1.2, 0.48, 11.6, 11.6, -Math.PI / 2); this.board("आज  ३  ६  ९", "#1f2430", "#ffd94a", 6.8, 2.6, 0.1, 7.4, 2.4, -Math.PI / 2); this.add("warm", cube(0.2, 3, 11, 0.3, 1.6, 2.4), "#5a2a1a"); this.board("आजचा खेळ", "#c9240f", "#ffffff", 5.4, 3, -0.08, 4.2, -8.2, -Math.PI / 2); this.board("अलका टॉकीज", "#d98a72", "#fff4e2", 7, 1.7, 6, 8.2, -13.62, Math.PI); this.board("शुक्रवारपासून", "#1f3a6a", "#ffd94a", 6, 4.2, 5, 4.4, -13.62, Math.PI); this.board("नवा चित्रपट", "#7a1230", "#ffffff", 6, 4.2, 12, 4.4, -13.62, Math.PI); this.add("paver", cube(9, 0.16, 32, -4.4, 0.06, 2), "#d6cdbb"); });
    ring(-13.5, 588, 5, 0.75); ring(-12.6, 580, 4); trio(-12, 572, 0.3); pair(-13.8, 584, 1.4, "chat");
    this.lot(1, 13.2, 664, () => { this.add("plaster", cube(9, 6.2, 34, 4.5, 3.1, 0), "#80776a"); for (let q = 0; q < 8; q++) { const z = -15 + q * 4.28; this.add("metal", cube(0.12, 2.5, 3.4, -0.04, 1.55, z), q % 3 ? "#8d9296" : "#c9cdcd"); for (let k = 0; k < 9; k++) this.add("dark", cube(0.06, 0.05, 3.4, -0.11, 0.5 + k * 0.27, z), "#6f7478"); if (q % 2) { this.add("dark", cube(0.1, 1.5, 1.7, -0.03, 4.7, z), "#1f1a16"); for (const e of [-0.95, 0.95]) this.add("cloth", cube(0.5, 1.4, 0.06, -0.25, 4.7, z + e), "#5a4632"); } } const g = new THREE.PlaneGeometry(7, 36, 3, 18).rotateX(-Math.PI / 2).rotateZ(0.42), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.sin(p.getZ(i) * 0.5) * 0.22); this.add("cloth", g.translate(2.2, 7.3, 0), "#2c2e31"); });
    // The tall blue glass tower that now stands behind it
    this.add("glass", cube(18, 44, 20, 44, 22, 640), "#5f94c4"); for (let q = 0; q < 14; q++) this.add("cloth", cube(18.3, 0.18, 20.3, 44, 3 + q * 3.1, 640), "#c2ccd4");
    this.overhead(636, "कर्वे रोड  DECCAN ↑", "लक्ष्मी रोड →"); this.grove(630, 606, -24, -60, 7); this.grove(560, 510, -16, -50, 14); this.row(1, 12.7, 594, 512, [2, 0, 7], "deccan"); this.row(-1, 11.9, 556, 512, [5, 10], "deccan"); this.alley(-1, 14, 634, 604); this.avenue(596, 515, 9.7, 14, 0.8); this.avenue(596, 515, -7.4, 14, 0.8); this.park(596, 514); this.life(596, 356, 1, 9.4, 11.6, 5); this.life(596, 356, -1, -7.4, -10.2, 6);
  }

  /** Lakdi Pul over the Mutha, with the metro viaduct crossing its far end and Deccan station beside the river. */
  private bridge() {
    const { from: a, to: b } = RIVER, L = a - b, mid = (a + b) / 2, ys = (g: Geo) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - height(p.getZ(i))); g.computeVertexNormals(); return g; };
    this.add("water", ys(new THREE.PlaneGeometry(300, L + 6, 1, 40).rotateX(-Math.PI / 2).translate(0, -6.4, mid)), "#5d7058");
    for (const [z, s] of [[a, -1], [b, 1]]) for (const x of [-1, 1]) { const g = new THREE.PlaneGeometry(130, 16, 30, 6).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = (p.getZ(i) * -s + 8) / 16; p.setXYZ(i, p.getX(i) + x * 76, -6.8 * (1 - (1 - t)) ** 1.0 - 0.05 + (R(i) - 0.5) * 0.5 * Math.min(1, t * 4), z + s * t * 16); } this.add("slab", ys(g.toNonIndexed()), "#66703f"); }
    const reeds: { p: THREE.Vector3; n: THREE.Vector3; s: number; tone: number }[] = []; for (let i = 0; i < 6000; i++) { const s = R(i) > 0.5 ? 1 : -1, near = R(i + 4) > 0.5, t = R(i + 1) * 15, x = s * (15 + R(i + 2) ** 1.4 * 100), z = near ? a - t : b + t; reeds.push({ p: new THREE.Vector3(x, -height(z) - (t / 16) * 6.8 + 0.25, z), n: new THREE.Vector3(R(i + 3) - 0.5, 1, 0.3).normalize(), s: 0.6 + R(i + 5) * 0.6, tone: 0.45 + R(i + 6) * 0.5 }); } this.foliage("hedge", reeds, 0.7);
    for (const x of [-13, 13]) { this.add("plaster", cube(0.7, 1.7, L + 4, x, -0.85, mid), "#a39a86"); for (let k = 0; k < 6; k++) this.add("plaster", new THREE.CylinderGeometry(1.4, 1.6, 9, 12).translate(x * 0.86, -5, a - 12 - k * ((L - 24) / 5)), "#8b8371"); }
    // Pale posts and bars both sides, and between the lanes and the left walk
    for (const x of [-10.95, 12.7]) { for (let z = a + 8; z > b - 6; z -= 2.6) { this.add("plaster", cube(0.32, 1.25, 0.32, x, 0.78, z), "#c9c4b6"); for (let q = 1; q < 8; q++) this.add("metal", cube(0.05, 0.85, 0.05, x, 0.72, z - q * 0.325), "#b5b4ac"); } this.add("plaster", cube(0.2, 0.12, L + 14, x, 1.2, mid + 1), "#c9c4b6"); this.add("plaster", cube(0.24, 0.2, L + 14, x, 0.28, mid + 1), "#c9c4b6"); }
    // The metro line follows the far bank, over the road
    const far = b - 12, h = this.bend.heading(far), P = this.onMap([[0, 0, 0]]); void P; void h;
    this.deck([[-150, 11.4, far - 24], [-90, 11.4, far - 10], [-40, 11.4, far], [0, 11.4, far + 2], [40, 11.4, far + 2], [90, 11.4, far + 4], [150, 11.4, far + 6], [240, 11.4, far + 8]].map(([x, y, z]) => [x, y - height(z), z] as V3), 10.4, "#d9d3bf", 26, this.round(1.05, "#cfc9b6"), 2.1);
    for (let x = -120; x < 60; x += 13) this.add("metal", cube(0.1, 3.6, 0.1, x, 13.2, far + 3), "#8f9699");
    // Deccan Gymkhana station: a long silver shell with a red mouth
    const shell = (r: number, w: number, x: number, k: string, c: string) => { const g = new THREE.CylinderGeometry(r, r, w, 30, 24, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + x, p.getY(i) * 0.8 + 11, p.getZ(i) + far + 6); this.add(k, g.toNonIndexed(), c); };
    shell(12, 96, 122, "cloth", "#aeb7bd"); for (let q = 0; q < 12; q++) shell(12.15, 1.1, 79 + q * 8, "cloth", "#d5dadd"); { const s = new THREE.Shape(); s.absarc(0, 0, 11.8, 0, Math.PI, false); this.add("cloth", new THREE.ShapeGeometry(s, 24).scale(1, 0.8, 1).rotateY(-Math.PI / 2).translate(73.6, 11, far + 6), "#c8202c"); } this.add("plaster", cube(98, 2.2, 22, 122, 9.6, far + 6), "#d5cfbd"); for (let q = 0; q < 5; q++) this.round(1.1, "#cfc9b6")(84 + q * 19, 9, far + 6); this.board("डेक्कन जिमखाना मेट्रो", "#c8202c", "#ffffff", 16, 2, 90, 9.6, far + 17.2, 0);
    this.grove(a + 30, a + 4, 18, 90, 10); this.grove(b - 30, b - 60, 40, 110, 10); this.grove(b - 24, b - 60, -36, -100, 14); this.skyline(b - 70, b - 110, [-1, 1], 60);
  }

  /** Deccan: hoardings over Khandoji Baba Chowk, the Sambhaji Maharaj memorial, then the bend up to Goodluck. */
  private deccan() {
    const { ring, trio, pair } = this.social;
    // A wall of hoardings on the right, stepping up
    this.hoard(1, 23, 318, "घर, आयुष्यासाठी!", "#c98a3a", "#fff4e0", 16, 6.4, 8.6); this.hoard(1, 17, 306, "DECCAN PLAZA", "#e9dcc0", "#3a2a1c", 8, 4.4, 15.4); this.hoard(1, 18, 300, "५०,००,०००  बक्षीस", "#1b6f9a", "#ffe34d", 9, 4.4, 10); this.hoard(-1, 30, 316, "FULL BODY CHECK-UP", "#1f8a4c", "#ffffff", 11, 5, 9.4); this.hoard(-1, 44, 322, "NEW HOMES  पुणे", "#f4f2ec", "#22406a", 12, 5, 8.4); this.hoard(-1, 23, 282, "दागिने  JEWELLERY", "#5a1f7a", "#ffffff", 7, 4, 9);
    this.row(-1, 21, 316, 222, [5, 10, 5, 2], "deccan"); this.row(1, 12.7, 292, 218, [2, 7, 0, 8], "deccan"); this.grove(316, 230, -36, -70, 18); this.median(316, 222, false); for (let z = 316; z > 222; z -= 2) this.add("metal", cube(0.08, 1.1, 0.08, -6.81, 0.9, z), "#e0a019"); for (const y of [0.9, 1.35]) this.add("metal", cube(0.05, 0.07, 94, -6.81, y, 269), "#e0a019");
    this.alley(1, 13, 350, 320); this.skyline(300, 40, [1], 34);
    // Sambhaji Maharaj memorial on the island at Garware Chowk
    { const x = -9.6, z = 205; this.add("plaster", cube(4.2, 3.4, 6, x, 1.7, z), "#26282b"); this.add("plaster", cube(4.8, 0.35, 6.6, x, 3.5, z), "#1c1e20"); this.add("plaster", new THREE.CylinderGeometry(0.62, 0.62, 0.1, 24).rotateX(Math.PI / 2).translate(x, 2.1, z + 3.03), "#b3542c"); this.board("छत्रपती संभाजी महाराज", "#2b2118", "#ffc53a", 4.4, 0.75, x, 4.15, z + 3.36, 0); for (let q = -4; q <= 4; q++) for (const e of [-3.25, 3.25]) this.add("metal", cube(0.05, 1.05, 0.05, x + q * 0.58, 4.2, z + e), "#141517"); for (const e of [-3.25, 3.25]) this.add("metal", cube(4.8, 0.06, 0.06, x, 4.72, z + e), "#141517"); this.add("plaster", cube(1.2, 1.0, 1.2, x, 4.1, z), "#3a3c3f"); this.bronze(x, 4.6, z, 0); this.add("metal", new THREE.CylinderGeometry(0.04, 0.05, 5, 8).translate(x + 1.7, 6, z - 1), "#d9c27a"); const f = new THREE.PlaneGeometry(2.2, 1.5, 8, 4), p = f.attributes.position; for (let i = 0; i < p.count; i++) { p.setZ(i, Math.sin(p.getX(i) * 2.6) * 0.16); p.setY(i, p.getY(i) * (1 - (p.getX(i) + 1.1) * 0.22)); } this.add("cloth", f.translate(x + 2.8, 7.7, z - 1), "#ff7416"); }
    // Up to Goodluck: low shops, old flats and big trees
    this.row(1, 12.7, 190, 34, [2, 0, 3, 7, 5], "deccan"); this.row(-1, 11.9, 188, 120, [2, 0, 5], "deccan"); this.wall(-1, 11.4, 116, 34, 1.6, "#cdbf9f"); this.grove(116, 36, -15, -44, 20); this.skyline(180, 120, [-1], 30); this.alley(-1, 12, 216, 192); this.alley(1, 13, 216, 194);
    this.avenue(292, 34, 9.7, 14, 0.7); this.avenue(188, 34, -7.3, 14, 0.8); this.park(312, 34); this.life(314, 34, 1, 9.4, 11.6, 4); this.life(188, 34, -1, -7.4, -10.2, 4.5); this.life(314, 222, -1, -16.6, -19.4, 5); ring(10.5, 312, 5, 0.75); trio(10.2, 305, 0.1); pair(9.8, 210, 0.2);
  }

  // Goodluck to Shivajinagar -----------------------------------------------

  private north() {
    const { ring, trio, pair } = this.social, F = 12.7;
    // FC Road past the college: offices left, flats and small shops right, still under trees
    this.lot(-1, 13, -842, () => { this.add("plaster", cube(12, 16, 24, 6, 11.2, 0), "#c98d78"); for (let f = 0; f < 5; f++) { this.add("glass", cube(0.1, 1.5, 22.4, -0.03, 5.2 + f * 3.1, 0), "#39505e"); this.add("plaster", cube(0.5, 0.22, 24, -0.2, 6.3 + f * 3.1, 0), "#e3c9a8"); for (let q = 0; q <= 12; q++) this.add("cloth", cube(0.12, 1.5, 0.12, -0.08, 5.2 + f * 3.1, -11.2 + q * 1.86), "#e8d9c6"); } this.ends(0.5, 12, 24, 19, 3.6); this.board("ONE PLACE  FC ROAD", "#1f2a44", "#ffffff", 7.6, 1.1, -0.2, 3.5, 5, -Math.PI / 2); this.board("BANK", "#c9203a", "#ffffff", 7.6, 1.1, -0.2, 3.5, -5, -Math.PI / 2); this.add("warm", cube(0.3, 2.8, 22, 0.4, 1.5, 0), "#c9b38a"); });
    this.row(-1, 11.9, -724, -826, [6, 7, 2, 0], "north"); this.row(-1, 11.9, -858, -998, [6, 2, 0, 7, 8], "north");
    this.row(1, F, -724, -774, [0, 2, 5], "north"); this.row(1, F, -796, -1008, [0, 2, 1, 5, 0], "north"); this.row(1, F, -1026, -1284, [0, 7, 8, 2, 6], "north");
    this.hoard(1, 14, -785, "ACCOUNTS  हिशोब", "#6a4a72", "#ffffff", 4.6, 3.6, 7); this.alley(1, F, -776, -794); this.alley(1, F, -1010, -1024); this.alley(-1, 12, -1000, -1012); this.alley(-1, 12, -832 + 2, -846 - 0);
    this.skyline(-724, -1280, [1], 30); this.skyline(-724, -1560, [-1], 34);
    this.avenue(-724, -1580, 9.7, 13, 0.75, 1.05); this.avenue(-724, -998, -7.3, 13, 0.85); this.avenue(-1016, -1580, -6.81, 17, 0.8, 0.8); this.avenue(-1016, -1580, -16.6, 13, 0.85, 1.05);
    this.lamps(-724, -1586); this.park(-726, -1300); this.life(-722, -1400, 1, 9.4, 11.6, 4.4); this.life(-722, -998, -1, -7.4, -10.2, 4.6); this.life(-1016, -1580, -1, -16.8, -19.4, 8); this.life(-1400, -1586, 1, 9.4, 11.6, 12);
    this.median(-1012, -1584); this.row(-1, 21, -1016, -1300, [5, 2, 10, 0, 5], "north", 0.85); this.wall(-1, 20.6, -1304, -1580, 1.8, "#a59b86"); this.grove(-1304, -1580, -24, -56, 50);
    // Bank of Maharashtra under a blue glass block, then a taller glass tower
    this.lot(1, F + 1, -1306, () => { this.add("plaster", cube(16, 17, 26, 8, 8.5, 0), "#d8c39a"); this.add("glass", cube(0.3, 9, 17, -0.1, 12, 2), "#3f7fb0"); this.add("plaster", cube(0.6, 2, 24, -0.2, 6, 0), "#1b63b0"); this.ends(1, 16, 26, 17, 3.4); this.board("बँक ऑफ महाराष्ट्र", "#1b63b0", "#ffffff", 11, 1.7, -0.54, 6, 5, -Math.PI / 2); this.board("BANK OF MAHARASHTRA", "#1b63b0", "#ffffff", 10, 1.3, -0.54, 6, -6.6, -Math.PI / 2); this.board("गृहकर्ज  HOME LOAN", "#f4f2ec", "#c9240f", 12, 1.8, -0.24, 3.4, 0, -Math.PI / 2); this.add("dark", cube(0.3, 2.3, 22, 0, 1.2, 0), "#2a2f33"); });
    this.lot(1, F + 8, -1346, () => { this.add("glass", cube(22, 42, 34, 11, 21, 0), "#5d93b8"); for (let f = 0; f < 13; f++) this.add("cloth", cube(22.3, 0.3, 34.3, 11, 3 + f * 3.1, 0), "#c98a5a"); });
    this.wall(1, 13.2, -1324, -1590, 1.9, "#a89e8a"); this.grove(-1366, -1590, 17, 60, 52); this.grove(-1326, -1366, 15, 19, 3);
    this.corner(); this.ganeshkhind();
    ring(10.4, -800, 5, 0.75); trio(10, -830, 0.1); ring(10.5, -1034, 4); pair(10, -1290, 0.2); ring(10.4, -1296, 4);
  }

  /** Where FC Road runs into Ganeshkhind Road: the flyover low across the view, the metro high above it. */
  private corner() {
    const conc = "#c4beb0", far: [number, number, number][] = [[-20, 2030, 6.6], [80, 2004, 6.6], [180, 1981, 6.6], [270, 1962, 6.6], [350, 1950, 6.2], [440, 1929, 4.2], [520, 1910, 1.8], [570, 1898, 0.1]];
    this.deck(this.onMap(far), 9, "#8c8980", 28, (x, y, z) => this.add("plaster", cube(1.4, y, 2.6, x, y / 2, z), "#a39d8f"), 1.5);
    // Metro Line 3, high above, coming down from the University side and settling over the road
    this.deck([...this.onMap([[-90, 2028, 13.4], [40, 1992, 13.4], [150, 1966, 13.4], [230, 1950, 13.4]]), [-9.4, 13.4, -1664], [-6.8, 13.4, -1720], [-6.8, 13.4, -1860], [-6.8, 13.4, -2070], [-3, 13.4, -2130], [4, 13.4, -2190], [9.6, 13.4, -2240], [9.8, 13.4, -2340], [9.8, 13.4, -2450], [9, 13.4, -2580]], 9.6, conc, 28, this.round(0.95, "#cbc6b8"), 2.3);
    this.board("राजभवन  UNIVERSITY", "#5a1f7a", "#ffffff", 9, 1.1, -16, 6.0, -1612, 0.35); this.overhead(-1580, "← विद्यापीठ  UNIVERSITY", "शिवाजीनगर  SHIVAJINAGAR →");
    // The unlit screen on its post, the striped island and palms
    this.add("metal", new THREE.CylinderGeometry(0.3, 0.34, 6.6, 14).translate(12.4, 3.3, -1596), "#e6e8e8"); this.add("dark", cube(4.6, 2.8, 0.9, 12.4, 7.6, -1596), "#17191b"); this.grove(-1592, -1660, 17, 34, 9); this.grove(-1586, -1660, -40, -90, 26); this.wall(-1, 38, -1590, -1668, 2, "#a59b86");
    for (let q = 0; q < 6; q++) this.palm(14.6 + (q % 2) * 1.6, -1598 - q * 9); this.add("plaster", cube(2.6, 2, 0.5, 9.2, 1.2, -1659), "#e0a019"); for (let q = 0; q < 5; q++) this.add("dark", cube(0.3, 2, 0.52, 8.2 + q * 0.52, 1.2, -1659), "#1f1f1e");
  }
  private palm(x: number, z: number) { const H = 9 + R(z) * 3; this.add("plaster", new THREE.CylinderGeometry(0.16, 0.26, H, 10).translate(x, H / 2, z), "#a79c86"); for (let k = 0; k < 11; k++) { const g = new THREE.PlaneGeometry(0.75, 4, 2, 6).rotateX(-Math.PI / 2).translate(0, 0, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const d = p.getZ(i); p.setY(i, d * 0.42 - d * d * 0.21 - Math.abs(p.getX(i)) * 0.5); p.setX(i, p.getX(i) * (1 - (d / 4) ** 2 * 0.9)); } this.add("cloth", g.rotateY((k / 11) * 6.283 + R(k + z)).translate(x, H, z), k % 2 ? "#4f6b2a" : "#3f5a24"); } }

  /** Ganeshkhind Road under the metro, to Sancheti Chowk. */
  private ganeshkhind() {
    const { ring, pair, trio } = this.social;
    this.median(-1674, -2438); this.lamps(-1674, -2440, -15.8);
    // Right: a white wall topped with blue sheets, and the Agriculture College's old trees leaning over it
    this.wall(1, 13, -1662, -2446, 1.7, "#dcd8cc", "#2f6fc0"); this.grove(-1664, -2440, 16, 44, 120); this.skyline(-1700, -2440, [1], 58);
    // Left: long sheds and trees, then glass and the white banded office
    this.wall(-1, 20.6, -1676, -2100, 2, "#a08f74"); this.lot(-1, 30, -1880, () => { for (let q = 0; q < 6; q++) { this.add("tin", new THREE.PlaneGeometry(38, 7, 10, 1).rotateY(-Math.PI / 2).translate(0, 3.5, -98 + q * 40), "#b7a883"); this.board("इमारत बांधकाम  पुणे", "#1b4fa8", "#ffffff", 22, 1.5, -0.2, 7.4, -98 + q * 40, -Math.PI / 2); } }); this.grove(-1676, -2100, -23, -29, 26); this.grove(-1676, -2100, -46, -76, 40);
    this.row(-1, 21, -2104, -2250, [6, 8, 7, 9], "north"); this.avenue(-1680, -2440, -17, 20, 0.6, 0.85);
    this.lot(-1, 24, -2300, () => { this.add("glass", cube(26, 38, 46, 13, 19, 0), "#55849f"); for (let f = 0; f < 12; f++) this.add("cloth", cube(0.3, 0.2, 46, -0.1, 3 + f * 3.1, 0), "#d5dce0"); for (let q = 0; q <= 14; q++) this.add("cloth", cube(0.3, 38, 0.18, -0.1, 19, -23 + q * 3.286), "#d5dce0"); }); this.wall(-1, 20.6, -2256, -2350, 2.6, "#d8cdb0");
    this.lot(-1, 26, -2388, () => this.bands(0, 44, 9, 18, "#ece8de")); this.board("SHIVAJINAGAR  शिवाजीनगर", "#f4f2ec", "#1b4fa8", 12, 1.3, -25.6, 11.6, -2388, Math.PI / 2);
    // The station: platforms on portal legs, straddling the whole road
    { const z = -2004; for (const y of [6.4, 11.2]) this.add("plaster", cube(27, 0.9, 92, -4, y, z), "#bcb6a8"); for (let q = 0; q < 8; q++) { const e = z + 42 - q * 12; for (const x of [-15.6, 8.4]) this.add("plaster", cube(1.3, 11.2, 1.5, x, 5.6, e), "#aea898"); this.add("plaster", cube(25, 1.3, 1.5, -3.6, 5.8, e), "#aea898"); } for (const x of [-17.4, 9.4]) { this.add("plaster", cube(0.3, 1.6, 92, x, 7.4, z), "#d9d4c6"); this.add("glass", cube(0.2, 3, 90, x, 13.4, z), "#7f9aa8"); for (let q = 0; q < 23; q++) this.add("metal", cube(0.3, 5, 0.2, x, 14, z + 44 - q * 4), "#e8ebec"); } const roof = new THREE.CylinderGeometry(20, 20, 92, 26, 24, true, -0.75, 1.5).rotateX(-Math.PI / 2), p = roof.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) - 4, p.getY(i) - 1.6, p.getZ(i) + z); this.add("cloth", roof.toNonIndexed(), "#d7dcdf"); this.board("शिमला चौक  METRO  SIMLA CHOWK", "#5a1f7a", "#ffffff", 20, 1.5, -4, 7.5, z + 46.2, 0); for (const s of [-1, 1]) this.add("plaster", cube(3.2, 4, 16, s > 0 ? 11.4 : -18.6, 2, z + 30), "#d3cdbf"); }
    // Sancheti Hospital at the chowk, white and banded, with its low curved wing
    this.lot(-1, 27, -2492, () => { this.bands(6, 62, 7, 24, "#f7f6f2"); this.board("संचेती हॉस्पिटल", "#f7f6f2", "#c8202c", 13, 1.9, 5.6, 25.2, 8, -Math.PI / 2); const g = new THREE.CylinderGeometry(15, 15, 5.4, 36, 5, false, Math.PI, Math.PI).translate(8, 4.7, 16); this.add("plaster", g, "#f7f6f2"); this.add("glass", new THREE.CylinderGeometry(15.08, 15.08, 1.5, 36, 1, true, Math.PI, Math.PI).translate(8, 4.6, 16), "#2f3f4a"); this.board("SANCHETI", "#f7f6f2", "#c8202c", 9, 1.6, -7.3, 6.6, 16, -Math.PI / 2); });
    // The end wall of the hospital faces riders coming up
    { const x = -46; for (let f = 0; f < 7; f++) { this.add("glass", cube(25, 1.5, 0.12, x, 2.6 + f * 3.3, -2461), "#33434d"); this.add("plaster", cube(26, 0.3, 1.1, x, 3.6 + f * 3.3, -2460.6), "#f7f6f2"); } this.board("sancheti hospital", "#f7f6f2", "#c8202c", 13, 2, x, 25.4, -2460.4, 0); this.board("SANCHETI HOSPITAL", "#f7f6f2", "#c8202c", 13, 1.5, x + 4, 4.75, -2459.9, 0); }
    // The chowk itself: flyover away towards the station, the engineering college's trees beyond
    this.deck([[-70, 0.2, -2478], [-30, 4.6, -2490], [0, 7.4, -2504], [34, 7.4, -2520], [80, 7.4, -2540], [140, 7.4, -2570]], 9, "#aaa598", 24, (x, y, z) => this.add("plaster", cube(1.6, y, 1.6, x, y / 2, z), "#9b9688"), 1.7);
    this.grove(-2520, -2600, -60, -16, 16); this.grove(-2540, -2600, 14, 60, 18); this.skyline(-2570, -2640, [-1, 1], 22);
    this.life(-1666, -2440, 1, 9.6, 11.6, 13); this.life(-1676, -2440, -1, -16.8, -19.4, 10); ring(-17.5, -2436, 5, 0.75); ring(10.5, -2438, 5, 0.75); trio(10, -2430, 0.1); pair(-17, -2428, 0.1); for (const z of [-1962, -2046]) { ring(10.4, z, 5, 0.75); ring(-17.2, z, 4); }
    for (const [x, z] of [[-10, -2468], [-13, -2480]]) this.buses.push([x, z, 1.9]); for (let q = 0; q < 6; q++) this.autos.push([7.4, -2400 - q * 3.4, Math.PI]);
  }
  /** A white block striped with ribbon windows. */
  private bands(x: number, w: number, floors: number, d: number, c: string) { this.add("plaster", cube(d, floors * 3.3 + 1.2, w, x + d / 2, (floors * 3.3 + 1.2) / 2, 0), c); for (let f = 0; f < floors; f++) { this.add("glass", cube(0.12, 1.5, w - 1.4, x - 0.04, 2.6 + f * 3.3, 0), "#33434d"); this.add("plaster", cube(1.0, 0.3, w, x - 0.4, 3.6 + f * 3.3, 0), c); for (let k = 0; k <= w / 3; k++) this.add("cloth", cube(0.16, 1.5, 0.12, x - 0.08, 2.6 + f * 3.3, -w / 2 + 0.7 + k * ((w - 1.4) / (w / 3))), c); } }
}
void LEN;
