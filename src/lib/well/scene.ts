import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Head } from "./tracker";

// World units are metres. You look out of a stone window, just above the water of a
// stepwell. The screen is the window: the plane z = 0 of the tilted rig.
// Stone, steps and their soft light come baked from scripts/baori.

const WATER = -1.05;
const TILT = 0.165;
const EYE_Z = 1.55; // metres from the window at the resting distance
const M_PER_CM = 0.046; // how far you move in the well per centimetre of head movement
const SUN = new THREE.Vector3(-0.6, 0.66, 0.52).normalize();
const HAZE = new THREE.Color("#a98f6c");
const LAMPS = 9;

const NOISE = /* glsl */ `
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float f2(vec2 p){return n2(p)*.5+n2(p*2.1+3.)*.26+n2(p*4.3+7.)*.14+n2(p*8.7)*.1;}`;

const rand = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export class Well {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private rig = new THREE.Group();
  private camera = new THREE.PerspectiveCamera();
  private frame = new THREE.Group();
  private hw = 0.9;
  private hh = 0.5;
  private time = 0;
  private size = { w: 1, h: 1, scale: 1, slow: 0, n: 0 };
  private stone!: THREE.Texture;
  private stoneN!: THREE.Texture;
  private marigold = marigold();
  private flowerMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, emissive: "#7a2600", emissiveIntensity: 0.16 });
  private strings: { g: THREE.Group; phase: number }[] = [];
  private floaters: { o: THREE.Object3D; x: number; z: number; seed: number }[] = [];
  private lampLights: THREE.PointLight[] = [];
  private u = {
    uT: { value: 0 },
    uEye: { value: new THREE.Vector3() },
    uRipN: { value: null as THREE.Texture | null },
    uVideo: { value: null as THREE.Texture | null },
    uFace: { value: new THREE.Vector4(0.5, 0.5, 0.3, 0.4) },
    uAspect: { value: 4 / 3 },
    uMe: { value: 0 },
    uMeX: { value: 0 },
    uStir: { value: 0 },
    uLamps: { value: Array.from({ length: LAMPS }, () => new THREE.Vector2()) },
    uSun: { value: SUN },
    uHaze: { value: HAZE },
  };

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.rig.rotation.x = -TILT;
    this.rig.add(this.camera, this.frame);
    this.scene.add(this.rig);
    this.scene.fog = new THREE.FogExp2(HAZE, 0.012);
  }

  async load(locate: (file: string) => string) {
    const loader = new THREE.TextureLoader();
    const tex = async (f: string, colour = false) => {
      const t = await loader.loadAsync(locate(f));
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      if (colour) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const [stone, stoneN, water, bin] = await Promise.all([
      tex("stone.jpg", true),
      tex("stone_n.jpg"),
      tex("water_n.jpg"),
      fetch(locate("well.bin")).then((r) => {
        if (!r.ok) throw new Error("The stepwell did not load");
        return r.arrayBuffer();
      }),
    ]);
    this.stone = stone;
    this.stoneN = stoneN;
    this.u.uRipN.value = water;
    this.addWell(bin);
    this.addSky();
    this.addLight();
    this.addWater();
    this.addLamps();
    this.addFlowers();
    this.buildFrame();
    this.renderer.shadowMap.needsUpdate = true;
  }

  private stoneMaterial(baked: boolean) {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.92, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { tS: { value: this.stone }, tN: { value: this.stoneN }, uT: this.u.uT });
      const space = baked ? "modelMatrix*vec4(position,1.)" : "vec4(position,1.)";
      const nrm = baked ? "mat3(modelMatrix)*normal" : "normal";
      s.vertexShader = s.vertexShader
        .replace("#include <common>", `#include <common>\n${baked ? "attribute vec4 bake;" : ""} varying vec3 vP,vN; varying vec4 vB;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>\nvP=(${space}).xyz;
#ifdef USE_INSTANCING
vP=(instanceMatrix*vec4(position,1.)).xyz;
#endif
 vN=normalize(${nrm}); vB=${baked ? "bake" : "vec4(.27,.25,.25,.62)"};`);
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", /* glsl */ `#include <common>
          varying vec3 vP,vN; varying vec4 vB; uniform sampler2D tS,tN; uniform float uT; ${NOISE}
          // From shader-skills glsl/water.glsl (MIT): light focused by ripples
          float causticLace(vec2 p,float time,float footprint){ vec2 q=p+.22*vec2(sin(1.7*p.y+time),cos(1.3*p.x-.7*time));
            float f=sin(2.9*q.x+q.y)+.80*sin(2.6*q.y-1.2*q.x); float width=clamp(2.*footprint,.16,.42);
            float line=1.-smoothstep(.055,.055+width,abs(f)); return mix(line,.085,smoothstep(.08,.32,footprint)); }
          vec3 W; vec3 tri(sampler2D t,vec3 p){return texture2D(t,p.zy).rgb*W.x+texture2D(t,p.xz).rgb*W.y+texture2D(t,p.xy).rgb*W.z;}`)
        .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
          vec3 nn=normalize(vN); W=pow(abs(nn),vec3(6.)); W/=W.x+W.y+W.z;
          float k=${baked ? "1.7" : "2.6"}; vec3 q=vP*k; float id=floor(vB.a*61.); q+=vec3(id*.37,id*.71,id*.19);
          vec3 al=mix(tri(tS,q),tri(tS,q*.31+.4),.32);
          // Blocks: each course is broken into stones of uneven length
          float dent=1.; ${baked ? /* glsl */ `
          float course=floor((vP.y+.93)/.21+.02); float run=abs(nn.x)>.6?vP.z:vP.x; float len=1.05+.75*h2(vec2(course,id));
          float bx=run/len+h2(vec2(course*3.1,id+2.)); float bid=floor(bx); float e=abs(fract(bx)-.5);
          float near=smoothstep(14.,3.,length(vViewPosition)); float jw=mix(.006,.004,near)/len;
          float j=smoothstep(.5-jw*2.2,.5-jw*.6,e+(n2(vP.xz*22.+vP.y*17.)-.5)*.012);
          al*=.84+.32*h2(vec2(bid,course+id)); al=mix(al,al.brg*vec3(1.35,1.,.62),.10*h2(vec2(bid+4.,course)));
          al*=1.-.48*j; dent=1.-j;
          // Worn pale lips and dark feet, so every step reads
          float lift=fract((vP.y+.93)/.21); float wall=(1.-smoothstep(.3,.6,abs(nn.y)))*step(-.92,vP.y)*step(vP.z,-1.7);
          float ragged=(f2(vec2(run*7.,course))-.5)*.16;
          al*=1.+.42*wall*smoothstep(.80,.97,lift+ragged); al*=1.-.42*wall*smoothstep(.24,.0,lift+ragged*.6);
          al*=1.+.22*smoothstep(.6,.9,nn.y)*step(vP.z,-1.7);
          // Black rain streaks below each terrace
          float tier=fract((vP.y+.93)/1.26); float soot=smoothstep(.50,.74,f2(vec2(run*2.3+id,vP.y*.22)))*smoothstep(.15,.95,tier)*(1.-smoothstep(.5,.8,nn.y));
          al=mix(al,al*vec3(.30,.27,.25),soot*.75*step(vP.z,-1.7));` : ""}
          float up=smoothstep(.6,.9,nn.y);
          al*=mix(1.,.86+.3*f2(vP.xz*3.),up);
          ${baked ? /* glsl */ `// Damp climbs from the water: dark, then a green line
          float wetH=vP.y-(${WATER.toFixed(2)}); float edge=.16+.22*f2(vec2(run*1.7,id)); float wet=smoothstep(edge+.12,edge-.05,wetH);
          al=mix(al,al*vec3(.40,.40,.36),wet);
          al=mix(al,vec3(.045,.075,.022)*(.4+f2(vP.xz*9.+vP.y*9.)),smoothstep(.10,-.03,wetH)*.5*smoothstep(.25,.6,f2(vP.xz*2.3+5.)+.15));
          float drip=smoothstep(.55,.8,f2(vec2(run*3.4,vP.y*.35)))*(1.-up); al*=1.-.42*drip;` : "float wet=0.;"}
          al=mix(al,vec3(dot(al,vec3(.35,.5,.15))),.16); diffuseColor.rgb=al*(vB.a*1.27);`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(.93,.28,wet);")
        .replace("#include <normal_fragment_maps>", /* glsl */ `
          { vec3 a=texture2D(tN,q.zy).xyz*2.-1., b=texture2D(tN,q.xz).xyz*2.-1., c=texture2D(tN,q.xy).xyz*2.-1.;
            float fine=smoothstep(9.,1.2,length(vViewPosition));
            vec3 a2=texture2D(tN,q.zy*3.7+.3).xyz*2.-1., b2=texture2D(tN,q.xz*3.7+.3).xyz*2.-1., c2=texture2D(tN,q.xy*3.7+.3).xyz*2.-1.;
            a.xy+=a2.xy*.7*fine; b.xy+=b2.xy*.7*fine; c.xy+=c2.xy*.7*fine;
            vec3 wn=normalize(nn+(vec3(0.,a.y,a.x)*W.x+vec3(b.x,0.,b.y)*W.y+vec3(c.x,c.y,0.)*W.z)*${baked ? "mix(1.15,.45,wet)" : ".6"});
            normal=normalize((viewMatrix*vec4(${baked ? "wn" : "normalize(mat3(1.)*wn)"},0.)).xyz); }`)
        .replace("#include <lights_fragment_end>", /* glsl */ `#include <lights_fragment_end>
          reflectedLight.indirectDiffuse+=vB.rgb*vB.rgb*3.*(.55+.45*dent)*diffuseColor.rgb;
          ${baked ? /* glsl */ `{ // Sun thrown back up by the water, and bent down through it
            float hgt=vP.y-(${WATER.toFixed(2)}); vec2 cp=(abs(nn.x)>.6?vP.zy:abs(nn.y)>.6?vP.xz:vP.xy)*vec2(1.7,2.3);
            float fp=max(fwidth(cp.x),fwidth(cp.y))*2.2;
            float lace=causticLace(cp*1.2,uT*.7,fp)+.6*causticLace(cp*1.9+4.,-uT*.55,fp*1.6);
            float patchy=smoothstep(.35,.7,f2(cp*.55+vec2(uT*.05,-uT*.03))); float sunny=smoothstep(-2.4,-4.6,vP.z)*patchy*smoothstep(-4.6,-3.2,vP.x);
            float wash=hgt>0.?exp(-hgt*1.15)*(1.-smoothstep(.2,.7,nn.y))*.62:.8;
            reflectedLight.indirectDiffuse+=vec3(1.,.80,.50)*lace*wash*sunny*diffuseColor.rgb*1.5; }` : ""}`);
    };
    m.customProgramCacheKey = () => `stone${baked}`;
    return m;
  }

  private addWell(bin: ArrayBuffer) {
    const [nv, ni] = new Uint32Array(bin, 0, 2);
    const g = new THREE.BufferGeometry();
    const p16 = new Int16Array(bin, 8, nv * 4);
    const pos = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = p16[i * 4 + k] / 2500;
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(bin, 8 + nv * 8, nv * 4), 4), 3, 0, true));
    g.setAttribute("bake", new THREE.BufferAttribute(new Uint8Array(bin, 8 + nv * 12, nv * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(bin, 8 + nv * 16, ni), 1));
    const mesh = new THREE.Mesh(g, this.stoneMaterial(true));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    // The wall you look out of only throws its shadow
    const wall = new THREE.Mesh(new THREE.BoxGeometry(24, 4.9, 1.1), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    wall.position.set(0, -0.75, 0.75);
    wall.castShadow = true;
    this.scene.add(wall);
    // Solid cores behind the left terraces, so no sun slips through the joints
    for (let t = 0; t < 5; t++) {
      const top = -0.93 + t * 1.26 - 0.05, inner = -4.7 - t * 0.95 - 0.07;
      const core = new THREE.Mesh(new THREE.BoxGeometry(5, top + 3, 16), wall.material);
      core.position.set(inner - 2.5, (top - 3) / 2, -6.8);
      core.castShadow = true;
      this.scene.add(core);
    }
  }

  private addSky() {
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(80, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, uniforms: this.u,
        vertexShader: "varying vec3 d; void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        fragmentShader: `varying vec3 d; uniform float uT; ${NOISE}
          void main(){ vec3 v=normalize(d); float h=max(v.y,0.);
            vec3 c=mix(vec3(1.15,.92,.66),vec3(.20,.42,.70),pow(h,.42));
            vec2 p=v.xz/(h+.22); float cl=smoothstep(.46,.74,f2(p*1.1+vec2(uT*.006,3.)));
            c=mix(c,vec3(1.3,1.16,1.)*(.75+.5*f2(p*2.3)),cl*.8*smoothstep(.02,.2,h));
            c*=.62; gl_FragColor=vec4(c,1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.scene.add(sky);
  }

  private addLight() {
    const sun = new THREE.DirectionalLight("#ffd9ae", 9.4);
    sun.position.copy(SUN).multiplyScalar(18).add(new THREE.Vector3(0, 0, -5));
    sun.target.position.set(0, 0, -5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 8, bottom: -7, near: 1, far: 40 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 2.2;
    this.scene.add(sun, sun.target);
    this.scene.add(new THREE.HemisphereLight("#cfe0ee", "#8a6a48", 0.05));
  }

  private addWater() {
    const water = new Reflector(new THREE.PlaneGeometry(26, 14), {
      textureWidth: 1024, textureHeight: 1024, clipBias: 0.002, multisample: 0,
      shader: {
        name: "Water",
        uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
        vertexShader: `uniform mat4 textureMatrix; varying vec4 vU; varying vec3 vW;
          void main(){ vU=textureMatrix*vec4(position,1.); vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D tDiffuse,uRipN,uVideo; uniform float uT,uAspect,uMe,uMeX,uStir; uniform vec3 uEye,uSun,uHaze; uniform vec4 uFace; uniform vec2 uLamps[${LAMPS}];
          varying vec4 vU; varying vec3 vW; ${NOISE}
          vec2 rip(vec2 p,vec2 o,float a,float size){ vec2 d=p-o; float r=length(d)+1e-4; float f=r-a*size; return d/r*cos(f*34.)*exp(-f*f*60.)*(1.-a)*(1.-a); }
          void main(){
            vec2 p=vW.xz; vec3 V=uEye-vW; float dist=length(V); V/=dist;
            vec2 n=(texture2D(uRipN,p*.23+vec2(uT*.010,uT*.006)).xy-.5)*1.1
                  +(texture2D(uRipN,p*.61+vec2(-uT*.013,uT*.017)).xy-.5)*.8
                  +(texture2D(uRipN,p*1.9+vec2(uT*.02,-uT*.024)).xy-.5)*.38;
            float gust=smoothstep(.35,.7,f2(p*.45+uT*.03)); n*=.22+.85*gust;
            for(int i=0;i<5;i++){ float k=float(i),c=uT*(.17+.03*k)+k*.31,id=floor(c),a=fract(c);
              n+=rip(p,vec2(h2(vec2(id,k))*5.-2.5,-3.-h2(vec2(k,id+9.))*4.),a,1.5)*.5; }
            for(int i=0;i<${LAMPS};i++) n+=rip(p,uLamps[i],fract(uT*.22+float(i)*.17),.55)*.16;
            n+=rip(p,vec2(uMeX*.5,-2.7),fract(uT*.55),1.3)*uStir;
            vec3 N=normalize(vec3(n.x*.085,1.,n.y*.085));
            float ndv=max(dot(N,V),0.); float F=.022+.978*pow(1.-ndv,5.);
            vec2 uv=vU.xy/vU.w; vec2 off=n*vec2(.022,.050)/(1.+dist*.10);
            vec3 r=texture2D(tDiffuse,uv+off).rgb;
            // Taller smear at a distance, as real ripples do
            r=r*.5+.25*(texture2D(tDiffuse,uv+off*1.7+vec2(0.,.007)).rgb+texture2D(tDiffuse,uv+off*.5-vec2(0.,.007)).rgb);
            // What lies under the surface, seen through green water
            float depth=max(0.,(-2.35-vW.z)*.31); vec3 body=vec3(.010,.036,.029)*(.6+.8*f2(p*.8));
            float seen=exp(-depth*5.);
            // You: your own face, lying where a mirror would put it
            if(uMe>.001){ vec3 R=-V; float t=(-4.2-uEye.z)/R.z; vec3 h=uEye+R*t; vec2 m=vec2(h.x-uMeX,h.y+1.34)/.44; m+=n*vec2(.10,.13);
              float o=1.-smoothstep(.46,1.05,length(m*vec2(1.16,.84)));
              vec2 f=vec2(uFace.x-m.x*uFace.z*.98,1.-uFace.y+m.y*uFace.z*uAspect*.98+uFace.w*.10);
              vec3 me=texture2D(uVideo,f).rgb; me*=me; float l=dot(me,vec3(.3,.6,.1)); me=mix(vec3(l),me,.72)*vec3(1.,.92,.78); me=pow(me,vec3(1.18))*.62;
              r=mix(r,me+.012,o*uMe*.92); F=mix(F,max(F,.74),o*uMe); }
            r*=vec3(.86,.94,.88); vec3 c=mix(body,r,clamp(F*1.55+.07,0.,.92));
            vec3 H=normalize(V+uSun); c+=vec3(1.,.78,.5)*pow(max(dot(normalize(vec3(n.x*.34,1.,n.y*.34)),H),0.),420.)*3.*smoothstep(-3.2,-4.2,vW.z);
            for(int i=0;i<${LAMPS};i++){ vec2 d=p-uLamps[i]; c+=vec3(1.,.42,.10)*.018/(dot(d,d)*7.+.10)*(.7+.6*n.x); }
            float fog=1.-exp(-dist*dist*.012*.012); c=mix(c,uHaze,fog);
            gl_FragColor=vec4(c,1.-(1.-clamp(F,0.,1.))*seen*.9);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      },
    });
    const m = water.material as THREE.ShaderMaterial;
    Object.assign(m.uniforms, this.u);
    m.transparent = true;
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, WATER, -6.4);
    this.scene.add(water);
  }

  private addLamps() {
    const pts = [[0, 0], [0.4, 0], [0.62, 0.08], [0.86, 0.3], [1, 0.55], [0.93, 0.56], [0.78, 0.34], [0.5, 0.2], [0, 0.17]];
    const bowl = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x * 0.062, y * 0.062)), 40);
    const p = bowl.attributes.position;
    for (let i = 0; i < p.count; i++) { // the pinched lip that holds the wick
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const k = Math.pow(Math.max(0, Math.cos(a)), 14) * (p.getY(i) / 0.034) * 0.32;
      p.setX(i, p.getX(i) * (1 + k));
    }
    bowl.computeVertexNormals();
    const clay = new THREE.MeshStandardMaterial({ color: "#a4502a", roughness: 0.85, side: THREE.DoubleSide, emissive: "#4a1503" });
    const oil = new THREE.Mesh(new THREE.CircleGeometry(0.047, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#7a3d08", roughness: 0.08, emissive: "#a34a08", emissiveIntensity: 0.9 }));
    oil.position.y = 0.022;
    const flame = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u,
      vertexShader: `varying vec2 v; varying float s; void main(){ v=uv*2.-1.; vec4 o=modelMatrix*vec4(0.,0.,0.,1.); s=o.x*7.+o.z*3.; vec4 c=viewMatrix*o; c.xy+=position.xy; c.xyz*=1.-.16/length(c.xyz); gl_Position=projectionMatrix*c; }`,
      fragmentShader: `varying vec2 v; varying float s; uniform float uT; ${NOISE}
        void main(){ vec2 p=v; p.y+=.16; float fl=n2(vec2(uT*3.+s,s))-.5; float y=(p.y+.16)/.44;
          p.x-=fl*.09*max(y,0.)*max(y,0.); float w=.085*sqrt(max(0.,y))*pow(max(0.,1.-y),.62)*2.;
          float body=smoothstep(w,w*.25,abs(p.x))*step(0.,y)*step(y,1.);
          vec3 c=mix(vec3(1.,.42,.08),vec3(1.,.88,.55),smoothstep(.75,.1,y))*body*2.4; c=mix(c,vec3(.12,.2,.8)*body,smoothstep(.16,.0,y)*.7);
          float r=length(v*vec2(1.,.92)); c+=vec3(1.,.45,.13)*pow(max(0.,1.-r),2.6)*(.20+.08*fl);
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    });
    const make = () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(bowl, clay), oil.clone());
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), flame);
      f.position.set(0.055, 0.075, 0);
      f.renderOrder = 5;
      g.add(f);
      return g;
    };
    const floating = [[-1.35, -3.0], [1.05, -3.15], [-0.75, -4.6], [1.9, -4.2], [-2.3, -4.4], [0.55, -5.4], [3.0, -5.9], [-3.0, -6.2], [-0.6, -6.8]];
    floating.forEach(([x, z], i) => {
      const o = make();
      o.scale.setScalar(1.35);
      o.rotation.y = rand(i) * 6;
      this.scene.add(o);
      this.floaters.push({ o, x, z, seed: i });
    });
    this.addLife(make);
    // On the steps beside you
    for (const [x, y, z] of [[-0.80, -0.63, -0.75], [1.02, -0.76, -1.17], [-1.22, -0.89, -1.58]]) {
      const o = make();
      o.scale.setScalar(1.25);
      o.position.set(x, y - 0.012, z);
      o.rotation.y = rand(x) * 6;
      this.scene.add(o);
      const l = new THREE.PointLight("#ff8a3c", 0.55, 3, 1.7);
      l.position.set(x, y + 0.13, z);
      this.lampLights.push(l);
      this.scene.add(l);
    }
  }

  private addFlowers() {
    // Marigolds left on the water, drifting in a loose line
    for (let i = 0; i < 34; i++) {
      const o = new THREE.Mesh(this.marigold[i % 2], this.flowerMat);
      const t = rand(i + 50);
      const x = -2.6 + t * 4.6 + (rand(i + 9) - 0.5) * 0.7;
      const z = -2.75 - Math.sin(t * 2.6) * 1.1 - rand(i + 77) * 0.7;
      o.scale.setScalar(0.85 + rand(i) * 0.5);
      o.rotation.set((rand(i + 3) - 0.5) * 0.7, rand(i) * 6, (rand(i + 5) - 0.5) * 0.7);
      this.scene.add(o);
      this.floaters.push({ o, x, z, seed: i + 20 });
    }
    for (let i = 0; i < 7; i++) {
      const o = new THREE.Mesh(this.marigold[i % 2], this.flowerMat);
      o.receiveShadow = true;
      o.position.set(0.28 + rand(i) * 0.42, -0.632, -0.70 - rand(i + 4) * 0.08);
      o.rotation.y = i;
      this.scene.add(o);
    }
  }

  /** Dust in the sun, weeds in the joints, and lamps on the far steps. */
  private addLife(lamp: () => THREE.Group) {
    const n = 420;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) p.set([(rand(i) - 0.5) * 8, -0.9 + rand(i + 0.3) * 3.4, -2.6 - rand(i + 0.7) * 5], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    const dust = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.u,
      vertexShader: `uniform float uT; varying float a; void main(){ vec3 q=position; float s=q.x*13.+q.z*7.;
        q+=vec3(sin(uT*.11+s),sin(uT*.17+s*1.7)*.6,cos(uT*.13+s))*.22; vec4 v=viewMatrix*vec4(q,1.);
        // Lit only where the sun clears the wall you look out of
        a=smoothstep(.0,.6,(q.y-1.7)+(-q.z)*1.27)*(.25+.75*fract(s*3.7))*(.6+.4*sin(uT*.9+s*5.)); gl_PointSize=clamp(13./-v.z,1.,4.); gl_Position=projectionMatrix*v; }`,
      fragmentShader: `varying float a; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.,.80,.52)*a*.42*smoothstep(.5,.0,r),1.); }`,
    }));
    dust.frustumCulled = false;
    this.scene.add(dust);

    const blades: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 26; i++) {
      const b = new THREE.PlaneGeometry(0.009, 1, 1, 5).translate(0, 0.5, 0);
      const q = b.attributes.position;
      const len = 0.09 + 0.15 * rand(i + 3), lean = 0.25 + rand(i) * 0.9;
      const col = new Float32Array(q.count * 3);
      for (let k = 0; k < q.count; k++) {
        const y = q.getY(k);
        q.setXYZ(k, q.getX(k) * (1 - y * 0.92), y * len * (1 - y * lean * 0.28), y * y * len * lean);
        const c = new THREE.Color("#2c3a12").lerp(new THREE.Color(rand(i) > 0.7 ? "#a8924a" : "#6f8a2c"), y);
        col.set([c.r, c.g, c.b], k * 3);
      }
      b.setAttribute("color", new THREE.BufferAttribute(col, 3));
      b.rotateY(rand(i + 20) * 6.3);
      b.translate((rand(i + 40) - 0.5) * 0.05, 0, (rand(i + 60) - 0.5) * 0.05);
      blades.push(b);
    }
    const tuft = mergeGeometries(blades)!;
    tuft.computeVertexNormals();
    const spots: [number, number, number, number][] = [[-1.52, -0.5, -0.34, 1], [1.44, -0.63, -0.70, 0.9], [0.18, -0.76, -1.20, 0.55], [-0.45, -0.89, -1.62, 0.6], [1.9, -0.89, -1.60, 0.9]];
    for (let i = 0; i < 34; i++) {
      const tier = Math.floor(rand(i + 100) * 4);
      const far = rand(i + 7) > 0.35;
      const y = -0.93 + tier * 1.26, o = (tier + 1) * 0.95;
      const run = rand(i + 200);
      spots.push(far ? [(run - 0.5) * 9, y, -7.8 - o + 0.05, 1.3 + rand(i)] : [(run > 0.5 ? 1 : -1) * (4.7 + o - 0.05), y, -1.5 - rand(i + 300) * 6, 1.3 + rand(i)]);
    }
    const weeds = new THREE.InstancedMesh(tuft, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, emissive: "#141a06" }), spots.length);
    spots.forEach(([x, y, z, s], i) => {
      weeds.setMatrixAt(i, new THREE.Matrix4().makeRotationY(i * 2.1).scale(new THREE.Vector3(s, s, s)).setPosition(x, y, z));
    });
    weeds.frustumCulled = false;
    weeds.receiveShadow = true;
    this.scene.add(weeds);

    for (const [x, tier] of [[-3.4, 0], [-1.18, 0], [1.18, 0], [3.5, 0], [-2.3, 1], [2.4, 1], [0.05, 1]]) {
      const l = lamp();
      l.scale.setScalar(1.7);
      l.position.set(x, -0.94 + tier * 1.26, -7.8 - tier * 0.95 - 0.12);
      l.rotation.y = 1.2 - rand(x) * 2.4;
      this.scene.add(l);
    }
  }

  /** The stone window and its garlands, sized to this screen. */
  private buildFrame() {
    this.frame.traverse((o) => { if (o instanceof THREE.Mesh && !this.marigold.includes(o.geometry)) o.geometry.dispose(); });
    this.frame.clear();
    this.strings = [];
    const { hw, hh } = this;
    const small = Math.min(hw, hh);
    const wide = hw > hh;
    // A cusped arch cut through a slab
    const slab = new THREE.Shape([[-hw - 1.5, -hh - 1.5], [hw + 1.5, -hh - 1.5], [hw + 1.5, hh + 1.5], [-hw - 1.5, hh + 1.5]].map(([x, y]) => new THREE.Vector2(x, y)));
    const hole = new THREE.Path();
    const side = hw - small * 0.03;
    const spring = hh - small * (wide ? 0.62 : 0.8);
    const crown = hh - small * 0.045;
    const pts: THREE.Vector2[] = [new THREE.Vector2(side, -hh - 1), new THREE.Vector2(side, spring)];
    const lobes = wide ? 4 : 3;
    const at = (a: number) => new THREE.Vector2(side * Math.pow(Math.cos(a), wide ? 0.55 : 0.8), spring + (crown - spring) * Math.pow(Math.sin(a), 0.9));
    for (let i = 0; i < lobes; i++) {
      const a = at((i / lobes) * Math.PI * 0.5);
      const b = i === lobes - 1 ? new THREE.Vector2(0, crown) : at(((i + 1) / lobes) * Math.PI * 0.5);
      const dir = b.clone().sub(a);
      const out = new THREE.Vector2(dir.y, -dir.x).normalize().multiplyScalar(dir.length() * 0.2);
      for (let k = 1; k <= 14; k++) pts.push(a.clone().addScaledVector(dir, k / 14).addScaledVector(out, Math.sin((k / 14) * Math.PI)));
    }
    const left = pts.slice(0, -1).reverse().map((p) => new THREE.Vector2(-p.x, p.y));
    hole.setFromPoints([...pts, ...left]);
    slab.holes.push(hole);
    const mat = this.stoneMaterial(false);
    const outer = new THREE.Mesh(new THREE.ExtrudeGeometry(slab, { depth: 0.12, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3 }), mat);
    outer.position.z = -0.16;
    outer.receiveShadow = true;
    this.frame.add(outer);
    const top = Math.max(-hh + 0.015, -0.52); // tall screens get a deeper sill
    // Carved edge: a raised band and a string of beads that follow the arch
    const arch = [...pts, ...left].filter((p) => p.y > -hh - 0.2);
    const curve = new THREE.CatmullRomCurve3(arch.map((p, i) => {
      const a = arch[Math.max(0, i - 1)], b = arch[Math.min(arch.length - 1, i + 1)];
      const d = b.clone().sub(a).normalize();
      return new THREE.Vector3(p.x + d.y * small * 0.05, p.y - d.x * small * 0.05, 0);
    }), false, "centripetal");
    const length = curve.getLength();
    const band = new THREE.Mesh(new THREE.TubeGeometry(curve, 260, small * 0.017, 10), mat);
    band.position.z = -0.024;
    band.receiveShadow = true;
    this.frame.add(band);
    const gap = small * 0.05;
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(small * 0.021, 18, 12), mat, Math.floor(length / gap));
    for (let i = 0; i < beads.count; i++) {
      const p = curve.getPointAt((i + 0.5) / beads.count);
      const t = curve.getTangentAt((i + 0.5) / beads.count);
      beads.setMatrixAt(i, new THREE.Matrix4().setPosition(p.x + t.y * small * 0.052, p.y - t.x * small * 0.052, -0.022));
    }
    beads.receiveShadow = true;
    beads.frustumCulled = false;
    this.frame.add(beads);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 1, top + hh + 0.3, 0.2), mat);
    sill.receiveShadow = true;
    sill.position.set(0, (top - hh - 0.3) / 2, -0.1);
    this.frame.add(sill);
    const fill = new THREE.PointLight("#ffdcb4", 1.5, 3.4, 1.5);
    fill.position.set(-hw * 0.55, hh * 0.75, 0.42);
    this.frame.add(fill);
    // Garlands hang on your side of the window
    const size = small * 0.052;
    const spots = wide ? [-0.93, -0.79, 0.80, 0.94] : [-0.88, 0.9];
    spots.forEach((s, i) => {
      const g = new THREE.Group();
      const count = [13, 8, 9, 14][i % 4];
      for (let k = 0; k < count; k++) {
        const o = new THREE.Mesh(this.marigold[(k + i) % 2], this.flowerMat);
        o.scale.setScalar((size / 0.036) * (0.92 + 0.16 * rand(k + i * 9)));
        o.position.y = -k * size * 1.12;
        o.rotation.set(rand(k) * 0.5, rand(k + i) * 6, rand(k + 7) * 0.5);
        o.receiveShadow = true;
        g.add(o);
      }
      g.position.set(s * hw, hh + size * 0.4, 0.045 + (i % 2) * 0.03);
      this.frame.add(g);
      this.strings.push({ g, phase: i * 1.7 });
    });
  }

  resize(w: number, h: number) {
    this.size.w = w;
    this.size.h = h;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5) * this.size.scale);
    this.renderer.setSize(w, h, false);
    const k = w > h ? 0.5 / h : 0.42 / w;
    this.hw = w * k;
    this.hh = h * k;
    if (this.stone) this.buildFrame();
  }

  /** Trade sharpness for smoothness on slower machines. */
  private pace(dt: number) {
    const q = this.size;
    q.slow += dt > 0.026 ? 1 : 0;
    if (++q.n < 50) return;
    if (q.slow > 30 && q.scale > 0.5) {
      q.scale = Math.max(0.5, q.scale * 0.8);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5) * q.scale);
      this.renderer.setSize(q.w, q.h, false);
    }
    q.slow = q.n = 0;
  }

  setViewer(video: THREE.VideoTexture | null) {
    this.u.uVideo.value = video;
  }

  /** Draw what an eye at `head` (cm) sees through the window. */
  render(head: Head, dt: number, face?: { x: number; y: number; w: number; h: number }) {
    if (!this.stone) return;
    this.time += dt;
    this.pace(dt);
    const t = (this.u.uT.value = this.time);
    const video = this.u.uVideo.value?.image as HTMLVideoElement | undefined;
    const show = video && face && video.videoWidth ? 1 : 0;
    this.u.uMe.value += (show - this.u.uMe.value) * Math.min(1, dt * 2);
    if (video?.videoWidth) this.u.uAspect.value = video.videoWidth / video.videoHeight;
    if (face) this.u.uFace.value.set(face.x, face.y, face.w, face.h);

    const c = this.camera;
    const ex = head.x * M_PER_CM, ey = 0.12 + head.y * M_PER_CM, ez = Math.max(0.55, EYE_Z * Math.pow(head.z / 55, 1.25));
    const px = this.u.uMeX.value;
    this.u.uMeX.value = ex * 0.55;
    this.u.uStir.value += (Math.min(0.5, (Math.abs(this.u.uMeX.value - px) / Math.max(dt, 0.004)) * 0.5) - this.u.uStir.value) * Math.min(1, dt * 1.5);
    c.position.set(ex, ey, ez);
    this.rig.updateMatrixWorld(true);
    const near = 0.12;
    const k = near / ez;
    c.near = near;
    c.far = 120;
    c.projectionMatrix.makePerspective((-this.hw - ex) * k, (this.hw - ex) * k, (this.hh - ey) * k, (-this.hh - ey) * k, near, 120);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.u.uEye.value.setFromMatrixPosition(c.matrixWorld);

    let lamp = 0;
    for (const f of this.floaters) {
      const s = f.seed;
      const x = f.x + Math.sin(t * 0.09 + s) * 0.10, z = f.z + Math.cos(t * 0.075 + s * 2) * 0.08;
      f.o.position.set(x, WATER + (s < 20 ? -0.012 : 0.004) + Math.sin(t * 1.1 + s * 1.9) * 0.004, z);
      if (s < 20) {
        f.o.rotation.x = Math.sin(t * 0.9 + s) * 0.03;
        f.o.rotation.z = Math.cos(t * 0.8 + s) * 0.03;
        this.u.uLamps.value[lamp++].set(x, z);
      }
    }
    this.lampLights.forEach((l, i) => (l.intensity = 0.55 + Math.sin(t * 9 + i * 4) * Math.sin(t * 5.3 + i) * 0.05));
    for (const s of this.strings) {
      s.g.rotation.z = Math.sin(t * 0.7 + s.phase) * 0.018;
      s.g.rotation.x = Math.cos(t * 0.55 + s.phase) * 0.02;
    }
    this.renderer.render(this.scene, c);
  }

  dispose() {
    this.renderer.dispose();
  }
}

/** Two marigold heads: a ball of ruffled petals, tighter towards the crown. */
function marigold() {
  return ["#ff7400", "#ffa600"].map((hex, v) => {
    const parts: THREE.BufferGeometry[] = [];
    const hot = new THREE.Color(hex), deep = new THREE.Color("#a82a00");
    const up = new THREE.Vector3(0, 1, 0);
    for (let r = 0; r < 9; r++) {
      const e = THREE.MathUtils.degToRad(-48 + r * 16.5);
      const n = Math.max(4, Math.round(21 * Math.cos(e)));
      for (let i = 0; i < n; i++) {
        const seed = i * 7.3 + r * 31 + v * 113;
        const a = ((i + (r % 2) * 0.5) / n) * Math.PI * 2 + (rand(seed) - 0.5) * 0.25;
        const len = 0.017 * (0.85 + 0.35 * rand(seed + 1)), wid = 0.0155 * (0.8 + 0.4 * rand(seed + 2));
        const g = new THREE.PlaneGeometry(1, 1, 2, 2);
        const p = g.attributes.position;
        const col = new Float32Array(p.count * 3);
        for (let k = 0; k < p.count; k++) {
          const y = p.getY(k) + 0.5, x = p.getX(k);
          const frill = y > 0.9 ? (rand(seed + k * 3) - 0.5) * 0.35 : 0;
          p.setXYZ(k, x * wid * (0.3 + 0.95 * y), (y + frill) * len, (y * y * 0.5 - x * x * 1.6 * y) * len * 0.7);
          const c = deep.clone().lerp(hot, Math.min(1, y * y * 1.1)).multiplyScalar(0.55 + 0.5 * y + 0.2 * rand(seed + k));
          col.set([c.r, c.g, c.b], k * 3);
        }
        g.setAttribute("color", new THREE.BufferAttribute(col, 3));
        const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        const root = out.clone().multiplyScalar(0.015 * Math.cos(e)).addScaledVector(up, 0.011 * Math.sin(e) + 0.012);
        const lift = e * 0.8 + 0.28;
        const dir = out.clone().multiplyScalar(Math.cos(lift)).addScaledVector(up, Math.sin(lift));
        const side = new THREE.Vector3().crossVectors(up, out).normalize();
        g.applyMatrix4(new THREE.Matrix4().makeBasis(side, dir, new THREE.Vector3().crossVectors(side, dir)).setPosition(root));
        parts.push(g);
      }
    }
    const m = mergeGeometries(parts)!;
    m.computeVertexNormals();
    return m;
  });
}
