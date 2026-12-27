import * as THREE from "three";

export const NOISE = /* glsl */ `
float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*f*(f*(f*6.-15.)+10.);
return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}`;

export type Stage = "wet" | "dry" | "hot" | "fired" | "done";

const OUTER: [number, number][] = [
  [0, 0], [0.42, 0], [0.6, 0.05], [0.86, 0.3], [1.06, 0.62], [1.14, 0.95], [1.08, 1.26],
  [0.9, 1.52], [0.67, 1.7], [0.53, 1.82], [0.51, 1.92], [0.58, 2.02], [0.68, 2.08], [0.7, 2.13],
];

function profile() {
  const curve = new THREE.CatmullRomCurve3(OUTER.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, "centripetal");
  const out = curve.getPoints(150).map((p) => new THREE.Vector2(Math.max(0, p.x), Math.max(0, p.y)));
  const wall = 0.075;
  const inner = out
    .map((p, i) => {
      const a = out[Math.max(0, i - 1)];
      const b = out[Math.min(out.length - 1, i + 1)];
      const t = b.clone().sub(a).normalize();
      return new THREE.Vector2(Math.max(0, p.x - t.y * wall), p.y + t.x * wall);
    })
    .reverse();
  const top = out[out.length - 1];
  const lip = [0.3, 0.6, 0.9].map((k) => {
    const a = k * Math.PI;
    return new THREE.Vector2(top.x - wall / 2 + (Math.cos(a) * wall) / 2, top.y + (Math.sin(a) * wall) / 2);
  });
  return [...out, ...lip, ...inner];
}

/** Unglazed clay: throwing rings, grit, and the smoke marks a kiln leaves. */
export function clayMaterial(stage: Stage = "done") {
  const look = {
    wet: { rough: 0.3, coat: 0.55, mark: 0, holes: 0, heat: 0, a: "#4a2519", b: "#6b3624" },
    dry: { rough: 0.98, coat: 0, mark: 0.05, holes: 0, heat: 0, a: "#a98370", b: "#c7a490" },
    hot: { rough: 0.9, coat: 0, mark: 0, holes: 0, heat: 1, a: "#5a1a0a", b: "#8a2a10" },
    fired: { rough: 0.9, coat: 0, mark: 1, holes: 0, heat: 0, a: "#a8431f", b: "#d3703a" },
    done: { rough: 0.86, coat: 0.04, mark: 1, holes: 1, heat: 0, a: "#a8431f", b: "#d3703a" },
  }[stage];
  const m = new THREE.MeshPhysicalMaterial({ roughness: look.rough, clearcoat: look.coat, clearcoatRoughness: 0.35, side: THREE.DoubleSide });
  const u = { uA: { value: new THREE.Color(look.a) }, uB: { value: new THREE.Color(look.b) }, uMark: { value: look.mark }, uHoles: { value: look.holes }, uHeat: { value: look.heat } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP; varying mat3 vNM;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position; vNM = normalMatrix;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", /* glsl */ `#include <common>
        varying vec3 vP; varying mat3 vNM; uniform vec3 uA,uB; uniform float uMark,uHoles,uHeat; ${NOISE}
        vec2 cell(out float row){ // staggered drops pierced round the shoulder
          float t=(vP.y-1.40)/.088; row=floor(t); float a=atan(vP.z,vP.x)/6.2831853*44.+.5*mod(row,2.);
          return vec2(fract(a)-.5,fract(t)-.5); }
        float hole(){ float r; vec2 q=cell(r); if(r<0.||r>2.||length(vP.xz)<.66) return 2.;
          q.x*=mix(1.15,.85,r/2.); q.y*=.62; float w=.15*(1.-smoothstep(-.1,.36,q.y)*.75);
          return min(2.,1.+(length(vec2(q.x,q.y+.02))-w)/.06); }
        float relief(vec3 p){
          float wob=vn(vec3(p.xz*1.3,p.y*2.))*2.4;
          float rings=sin(p.y*62.+wob+atan(p.z,p.x))*.5+sin(p.y*133.+wob*2.)*.22;
          float grit=vn(p*46.)*.55+vn(p*95.)*.4;
          float pits=smoothstep(.74,.95,vn(p*34.+3.));
          return rings*.0042*(.5+vn(p*2.2))+grit*.0048-pits*.006+fbm(p*3.)*.02; }`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        float cloud=fbm(vP*1.15+vec3(3.1,0.,1.7));
        vec3 clay=mix(uA,uB,smoothstep(.25,.7,fbm(vP*2.4)));
        clay*=.84+.32*vn(vP*38.);
        clay=mix(clay,vec3(.90,.70,.52),smoothstep(.82,.97,vn(vP*44.+9.))*.35*(1.-uHeat));
        float smoke=smoothstep(.50,.66,cloud+.13*(.6-vP.y*.45));
        clay=mix(clay,vec3(.065,.04,.035),smoke*.9*uMark);
        clay=mix(clay,vec3(.93,.60,.34),smoothstep(.05,0.,abs(cloud+.13*(.6-vP.y*.45)-.49))*.4*uMark);
        float hd=mix(2.,hole(),uHoles);
        clay*=mix(.03,1.,smoothstep(.85,1.15,hd));
        diffuseColor.rgb=clay;`)
      .replace("#include <normal_fragment_maps>", /* glsl */ `#include <normal_fragment_maps>
        { // Slope of the relief, sampled in object space so it stays smooth
          float px=max(length(dFdx(vP)),length(dFdy(vP))), e=max(.0025,px*.8), h0=relief(vP);
          vec3 g=vec3(relief(vP+vec3(e,0.,0.))-h0,relief(vP+vec3(0.,e,0.))-h0,relief(vP+vec3(0.,0.,e))-h0)/e;
          vec3 gv=vNM*g; gv-=normal*dot(gv,normal);
          normal=normalize(normal-gv*(gl_FrontFacing?1.:-1.)*1.15); }`)
      .replace("#include <emissivemap_fragment>", /* glsl */ `#include <emissivemap_fragment>
        totalEmissiveRadiance+=uHeat*mix(vec3(.9,.10,.01),vec3(2.6,.95,.18),smoothstep(.3,.65,fbm(vP*2.1)+.12*(1.-vP.y*.5)))*(.6+.5*vn(vP*20.));`);
  };
  m.customProgramCacheKey = () => "clay";
  return m;
}

const cached: { whole?: THREE.LatheGeometry; cut?: THREE.LatheGeometry } = {};

export function makePot(stage: Stage = "done", cut = false) {
  const g = new THREE.Group();
  const geo = cut ? (cached.cut ??= new THREE.LatheGeometry(profile(), 220, Math.PI * 0.32, Math.PI * 1.36)) : (cached.whole ??= new THREE.LatheGeometry(profile(), 260));
  const pot = new THREE.Mesh(geo, clayMaterial(stage));
  pot.castShadow = pot.receiveShadow = true;
  g.add(pot);
  if (cut) {
    // The two broken edges of the wall
    const shape = new THREE.Shape(profile());
    for (const a of [Math.PI * 0.32, Math.PI * 1.68]) {
      const face = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: "#e08a50", roughness: 1, side: THREE.DoubleSide }));
      face.rotation.y = a - Math.PI / 2;
      g.add(face);
    }
    g.add(makeInsides());
  }
  return g;
}

function makeInsides() {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: "#b9bcc0", metalness: 1, roughness: 0.28 });
  const dark = new THREE.MeshStandardMaterial({ color: "#17181a", roughness: 0.55 });
  const paper = new THREE.MeshStandardMaterial({ color: "#2b2a29", roughness: 0.95, side: THREE.DoubleSide });
  const copper = new THREE.MeshStandardMaterial({ color: "#d07a45", metalness: 1, roughness: 0.32 });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, y: number, x = 0, z = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    g.add(o);
    return o;
  };
  // Driver, facing up into the neck
  add(new THREE.TorusGeometry(0.5, 0.035, 20, 80).rotateX(Math.PI / 2), metal, 1.24);
  add(new THREE.TorusGeometry(0.43, 0.045, 20, 80).rotateX(Math.PI / 2), dark, 1.25);
  add(new THREE.CylinderGeometry(0.41, 0.15, 0.2, 64, 1, true), paper, 1.15);
  add(new THREE.SphereGeometry(0.15, 40, 20, 0, 6.3, 0, 1.4).scale(1, 0.55, 1), paper, 1.07);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const leg = add(new THREE.BoxGeometry(0.045, 0.32, 0.02), metal, 1.08, Math.cos(a) * 0.36, Math.sin(a) * 0.36);
    leg.rotation.set(0, -a, 0);
    leg.rotateZ(-0.75);
  }
  add(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 48), copper, 0.95);
  add(new THREE.CylinderGeometry(0.27, 0.27, 0.16, 64), metal, 0.83);
  // Battery cells on the board
  add(new THREE.CylinderGeometry(0.6, 0.6, 0.035, 64), new THREE.MeshStandardMaterial({ color: "#0d4a3a", roughness: 0.5 }), 0.26);
  for (const [x, z] of [[-0.2, 0.2], [0.2, 0.2], [-0.2, -0.2], [0.2, -0.2]]) {
    add(new THREE.CylinderGeometry(0.15, 0.15, 0.38, 40), new THREE.MeshStandardMaterial({ color: "#e9b52c", roughness: 0.45 }), 0.48, x, z);
    add(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 24), metal, 0.685, x, z);
  }
  return g;
}

/** A studio of soft panels, for reflections and fill. */
export function softboxes(renderer: THREE.WebGLRenderer, panels: { at: [number, number, number]; size: [number, number]; color: string; power: number }[], ambient: string) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(ambient);
  for (const p of panels) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(...p.size), new THREE.MeshBasicMaterial({ color: new THREE.Color(p.color).multiplyScalar(p.power), side: THREE.DoubleSide }));
    m.position.set(...p.at);
    m.lookAt(0, 0, 0);
    scene.add(m);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(scene, 0.03).texture;
  pm.dispose();
  return tex;
}

/** A struck clay pot, like a ghatam. pitch runs from 0 at the belly to 1 at the neck. */
let audio: AudioContext | undefined;
export function strike(pitch: number) {
  audio ??= new AudioContext();
  void audio.resume();
  const t = audio.currentTime;
  const out = audio.createGain();
  out.gain.value = 0.55;
  out.connect(audio.destination);
  const f = 92 * Math.pow(5.4, pitch);
  const parts: [number, number, number][] = [[1, 1, 0.7 - pitch * 0.35], [2.32, 0.4, 0.3], [3.85, 0.25, 0.18], [6.1, 0.14, 0.1]];
  for (const [r, a, d] of parts) {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.setValueAtTime(f * r * 1.06, t);
    o.frequency.exponentialRampToValueAtTime(f * r, t + 0.04);
    g.gain.setValueAtTime(a, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + d);
  }
  const n = audio.createBufferSource();
  const b = audio.createBuffer(1, 1200, audio.sampleRate);
  const c = b.getChannelData(0);
  for (let i = 0; i < c.length; i++) c[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / c.length, 4) * 0.35;
  n.buffer = b;
  n.connect(out);
  n.start(t);
}
