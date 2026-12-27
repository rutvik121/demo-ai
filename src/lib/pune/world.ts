import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { AREAS, FIELD, ROADS, SEGS, SIZE, WALK, groundField, kerb, lots, rand, track } from "./city";
import * as M from "./models";

export const NOISE = /* glsl */ `
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float f2(vec2 p){return n2(p)*.5+n2(p*2.1+3.)*.26+n2(p*4.3+7.)*.14+n2(p*8.7)*.1;}`;
const FOG = "vec3(.115,.075,.150)";
const FOGF = `float fogAmt(float d){return 1.-exp(-d*d*.0000095-d*.0009);}`;

const SIGNS: [string, string, string][] = [
  ["वडापाव सेंटर", "#c81d11", "#ffe14d"], ["अमृततुल्य चहा", "#0f6b3a", "#fff4d0"], ["MEDICAL  मेडिकल", "#0b7f4f", "#ffffff"], ["मिसळ पाव", "#e06a00", "#fff7d6"],
  ["सायकल मार्ट", "#0d4aa8", "#ffffff"], ["पुस्तकालय", "#7b1548", "#ffe9b0"], ["XEROX  झेरॉक्स", "#ffd400", "#111111"], ["साडी भांडार", "#a00f4c", "#ffd86b"],
  ["MOBILE  मोबाईल", "#1228a8", "#7cf3ff"], ["बेकरी", "#8a3a0c", "#ffe7c2"], ["TAILORS  टेलर्स", "#163b46", "#ffd56a"], ["किराणा माल", "#1b6d1b", "#fff06a"],
  ["OPTICALS  चष्मा", "#ffffff", "#c01818"], ["फोटो स्टुडिओ", "#2a1650", "#ff8ad2"], ["HARDWARE  हार्डवेअर", "#c9200e", "#ffffff"], ["आईस्क्रीम", "#f03a86", "#ffffff"],
];

function signAtlas() {
  const c = document.createElement("canvas");
  c.width = 1024; c.height = 2048;
  const g = c.getContext("2d")!;
  g.textAlign = "center"; g.textBaseline = "middle";
  SIGNS.forEach(([t, bg, fg], i) => {
    const y = i * 128;
    g.fillStyle = bg; g.fillRect(0, y, 1024, 128);
    g.fillStyle = fg; g.font = '800 92px "Baloo 2", "Nirmala UI", sans-serif';
    g.fillText(t, 512, y + 70, 900);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.flipY = false;
  return t;
}

export type Shared = { uT: { value: number }; uHead: { value: THREE.Vector4 }; uCam: { value: THREE.Vector3 } };

export class World {
  scene = new THREE.Scene();
  u: Shared = { uT: { value: 0 }, uHead: { value: new THREE.Vector4() }, uCam: { value: new THREE.Vector3() } };
  paint: THREE.MeshStandardMaterial;
  mirror!: Reflector;
  walkers!: { mesh: THREE.InstancedMesh; at: { x: number; z: number; ux: number; uz: number; len: number; t: number; v: number; dodge: number; ax: number; az: number }[] }[];
  chai: THREE.Group[] = [];
  private o = new THREE.Object3D();

  constructor(private renderer: THREE.WebGLRenderer) {
    this.scene.fog = new THREE.FogExp2("#241a30", 0.0024);
    this.sky();
    const env = this.environment();
    this.paint = M.paintedMaterial(env);
    this.scene.add(new THREE.HemisphereLight("#8f86c8", "#4a3140", 1.15));
    const sun = new THREE.DirectionalLight("#ff9a6a", 1.25);
    sun.position.set(-8, 2.6, 2);
    this.scene.add(sun);
    this.ground();
    this.buildings(env);
    this.street();
    this.greens();
    this.landmarks();
    this.people();
    this.course();
    this.stops();
  }

  private sky() {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1500, 40, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uT: this.u.uT },
      vertexShader: "varying vec3 d; void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}",
      fragmentShader: `varying vec3 d; uniform float uT; ${NOISE}
        void main(){ vec3 v=normalize(d); float h=max(v.y,0.); float w=.5+.5*dot(normalize(v.xz+1e-4),normalize(vec2(-1.,.30)));
          vec3 low=mix(vec3(.17,.10,.24),vec3(1.35,.42,.16),pow(w,3.)); vec3 mid=mix(vec3(.085,.075,.21),vec3(.62,.17,.30),pow(w,2.)); vec3 top=vec3(.022,.035,.12);
          vec3 c=mix(low,mid,smoothstep(.0,.16,h)); c=mix(c,top,smoothstep(.10,.62,h));
          vec2 p=v.xz/(h+.16); float cl=smoothstep(.45,.78,f2(p*.9+vec2(uT*.004,0.))); float under=smoothstep(.4,.9,f2(p*.9+vec2(uT*.004-.18,.06)));
          c=mix(c,mix(vec3(.07,.05,.13),vec3(1.1,.34,.26),pow(w,2.)*(1.-under)),cl*smoothstep(.02,.14,h)*.85);
          vec2 s=floor(v.xz/(v.y+.4)*190.); c+=step(.9975,h2(s))*smoothstep(.25,.6,h)*(1.-cl)*.7;
          gl_FragColor=vec4(c,1.); }`,
    }));
    m.renderOrder = -5;
    m.frustumCulled = false;
    this.scene.add(m);
  }

  private environment() {
    const s = new THREE.Scene();
    s.background = new THREE.Color("#1a1730");
    const panel = (x: number, y: number, z: number, w: number, h: number, c: string, k: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      s.add(m);
    };
    panel(-9, 1.5, 2, 12, 3, "#ff7038", 4); panel(0, 9, 0, 9, 9, "#5a62b8", 1.1);
    panel(6, 2, 5, 1.2, 1.2, "#ffd08a", 16); panel(5, 2, -6, 1.2, 1.2, "#ffd08a", 16); panel(-4, 2, -8, 2.5, 0.7, "#48e0ff", 7); panel(3, 1.4, 8, 3, 0.6, "#ff4a7a", 7);
    const pm = new THREE.PMREMGenerator(this.renderer);
    const t = pm.fromScene(s, 0.04).texture;
    pm.dispose();
    return t;
  }

  private ground() {
    const field = new THREE.DataTexture(groundField(), FIELD, FIELD);
    field.magFilter = field.minFilter = THREE.LinearFilter;
    field.needsUpdate = true;
    this.mirror = new Reflector(new THREE.PlaneGeometry(SIZE, SIZE), {
      textureWidth: 960, textureHeight: 540, clipBias: 0.001, multisample: 0,
      shader: {
        name: "Road", uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
        vertexShader: `uniform mat4 textureMatrix; varying vec4 vU; varying vec3 vW; void main(){vU=textureMatrix*vec4(position,1.);vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: /* glsl */ `uniform sampler2D tDiffuse,tF; uniform float uT; uniform vec4 uHead; uniform vec3 uCam; varying vec4 vU; varying vec3 vW; ${NOISE} ${FOGF}
          void main(){ vec2 p=vW.xz; vec4 F=texture2D(tF,p/${SIZE.toFixed(1)}+.5); float k=(F.r*255.-128.)/8.;
            vec3 V=uCam-vW; float dist=length(V); V/=dist; float near=smoothstep(70.,6.,dist);
            float road=smoothstep(.06,-.06,k), walk=smoothstep(-.06,.06,k)*smoothstep(${(WALK + 0.1).toFixed(1)},${(WALK - 0.1).toFixed(1)},k);
            float patch1=f2(p*.16), big=f2(p*.045+9.), grit=n2(p*17.)*.6+h2(floor(p*46.))*.4;
            // Asphalt: worn wheel tracks, tar repairs, old cracks
            vec3 tar=vec3(.030,.031,.036)*(.65+.7*patch1)*(1.+(grit-.5)*.75*near);
            tar*=1.-.38*step(.63,n2(floor(p*.11+vec2(3.,7.))+.5)); float cr=abs(n2(p*.75)-n2(p*.75+19.)); tar*=1.-.55*smoothstep(.022,.004,cr)*near;
            // Footpath: chequered pavers and a painted kerb
            vec2 t=floor(p*1.65); float g=max(smoothstep(.43,.49,abs(fract(p.x*1.65)-.5)),smoothstep(.43,.49,abs(fract(p.y*1.65)-.5)));
            vec3 pav=mix(vec3(.115,.060,.050),vec3(.125,.115,.095),mod(t.x+t.y,2.))*(.7+.5*h2(t))*(1.-.55*g*near); 
            float kerbL=smoothstep(.34,.28,abs(k-.16)); pav=mix(pav,mix(vec3(.28,.20,.02),vec3(.015),step(.5,fract((p.x+p.y)*.42))),kerbL);
            vec3 lotc=vec3(.045,.040,.040)*(.6+.8*patch1); vec3 grass=vec3(.018,.040,.014)*(.5+1.1*f2(p*.7))*(1.+(grit-.5)*near);
            vec3 c=mix(lotc,grass,F.g); c=mix(c,vec3(.055,.053,.055)*(.7+.5*patch1),F.b); c=mix(c,pav,walk); c=mix(c,tar,road);
            // Rain lies in the low places
            float pud=smoothstep(.585,.665,big*.62+patch1*.45)*road; pud=max(pud,smoothstep(-1.3,-.35,k)*road*smoothstep(.50,.66,patch1));
            float wet=mix(.42,1.,pud); wet=mix(wet,.34,walk); wet=mix(wet,.10,max(F.g,1.-max(max(road,walk),F.b)));
            c*=mix(1.,.55,pud);
            vec2 rip=vec2(0.); if(dist<45.){ for(int i=0;i<2;i++){ float s=1.6+float(i)*1.1; vec2 q=p*s+float(i)*7.3; vec2 id=floor(q); float ph=fract(uT*.75+h2(id)); vec2 d=fract(q)-.5-(vec2(h2(id+3.),h2(id+8.))-.5)*.5; float r=length(d); rip+=d/(r+1e-3)*sin((r-ph*.45)*46.)*exp(-abs(r-ph*.45)*26.)*(1.-ph); } rip*=pud*.5*smoothstep(45.,12.,dist); }
            vec2 n=(vec2(n2(p*2.1),n2(p*2.1+31.))-.5)*mix(1.,.10,pud)+(vec2(grit,h2(floor(p*46.)+4.))-.5)*mix(.8,.02,pud)*near+rip;
            vec2 uv=vU.xy/vU.w; float rough=mix(.034,.0035,pud)*(1.+walk); vec2 o=n*vec2(.022,.05)/(1.+dist*.02);
            vec3 r=vec3(0.); float tot=0.; float j=h2(gl_FragCoord.xy+fract(uT)*0.);
            for(int i=0;i<7;i++){ float a=(float(i)+j)/7.; float w=1.-a*.72; vec2 q=uv+o+vec2((j-.5)*.35*rough,(a-.18)*rough*2.6*(1.+6./(dist+3.))); r+=min(texture2D(tDiffuse,q).rgb,vec3(9.))*w; tot+=w; }
            r/=tot; float fr=.05+.95*pow(1.-max(V.y,0.),4.2); vec3 col=c*vec3(.95,.80,1.05);
            // Headlight on the road
            vec2 hd=vec2(sin(uHead.z),cos(uHead.z)); vec2 e=p-uHead.xy; float along=dot(e,hd), side=dot(e,vec2(hd.y,-hd.x)); float cone=smoothstep(.0,1.8,along)*exp(-along*.075)*exp(-pow(side/(.55+along*.26),2.)*1.6);
            col+=c*vec3(1.,.86,.62)*cone*24.*(1.-pud*.75); float shade=1.-.62*exp(-pow(side/.42,2.)-pow((along+.65)/1.05,2.)); 
            col+=c*r*3.2; col=mix(col,r*vec3(.96,.96,1.02),clamp(fr*wet*1.25,0.,.93)); col*=shade;
            col=mix(col,${FOG},fogAmt(dist)); gl_FragColor=vec4(col,1.); }`,
      },
    });
    const mat = this.mirror.material as THREE.ShaderMaterial;
    Object.assign(mat.uniforms, { tF: { value: field }, ...this.u });
    this.mirror.rotation.x = -Math.PI / 2;
    this.scene.add(this.mirror);
  }

  private buildings(env: THREE.Texture) {
    const all = lots();
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const size = new Float32Array(all.length * 4);
    const m = new THREE.MeshStandardMaterial({ roughness: 0.82, envMap: env, envMapIntensity: 0.35 });
    const atlas = signAtlas();
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { tA: { value: atlas }, uT: this.u.uT });
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aS; varying vec3 vL,vNl; flat varying vec4 vS;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvL=position*aS.xyz; vNl=normal; vS=aS;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vL,vNl; flat varying vec4 vS; uniform sampler2D tA; uniform float uT; ${NOISE} vec3 glow;`)
        .replace("#include <color_fragment>", /* glsl */ `
          bool side=abs(vNl.x)>.5; float roof=step(.5,vNl.y); float u=side?vL.z:vL.x; float W=side?vS.z:vS.x; float v=vL.y; float sd=vS.w; float front=side?0.:step(0.,vNl.z);
          float r1=h2(vec2(sd,1.)), r2=h2(vec2(sd,2.)), r3=h2(vec2(sd,3.)); glow=vec3(0.);
          vec3 wall=r1<.18?vec3(.50,.36,.19):r1<.34?vec3(.46,.25,.21):r1<.5?vec3(.26,.38,.35):r1<.66?vec3(.27,.33,.44):r1<.84?vec3(.50,.45,.37):vec3(.36,.34,.35);
          float px=max(fwidth(u),fwidth(v)); float dirt=f2(vec2(u*.35+sd*7.,v*.09)); wall*=.55+.75*dirt; wall*=1.-.35*smoothstep(.55,.75,n2(vec2(u*1.8+sd,v*.13)))*smoothstep(0.,6.,v);
          vec3 c=wall; float f=(v-4.3)/3.4; float fl=floor(f), fy=fract(f); float nC=max(2.,floor(W/2.7)); float cu=(u/W+.5)*nC; float ci=floor(cu), cx=fract(cu)-.5; float cw=W/nC;
          float id=h2(vec2(ci+sd*3.,fl+sd)); 
          if(v>4.3){
            float wx=abs(cx)*cw, ww=mix(.62,1.0,r2); float wy=(fy-.24)*3.4; float win=step(wx,ww)*step(0.,wy)*step(wy,1.55);
            float frame=win*(1.-step(wx,ww-.07)*step(.07,wy)*step(wy,1.48)); float bar=win*max(smoothstep(.05,.02,abs(wx-.02)),smoothstep(.04,.015,abs(fract(wy*3.2)-.5)/3.2)*r3)*smoothstep(.09,.02,px);
            float lit=step(.50,id); vec3 lamp=id>.90?vec3(.55,.80,1.):id>.86?vec3(.35,1.,.6):id>.82?vec3(1.,.35,.55):mix(vec3(1.,.55,.20),vec3(1.,.78,.45),h2(vec2(id,3.)));
            float curtain=.45+.55*smoothstep(.1,.9,fract(wx*2.3+id*9.))*step(.6,h2(vec2(id,5.)))+.25*smoothstep(1.6,0.,abs(wy-1.4));
            c=mix(c,vec3(.03,.035,.05),win); c=mix(c,wall*1.35+.05,frame); glow+=win*lit*lamp*curtain*(.55+1.0*h2(vec2(id,8.)))*(1.-.75*max(bar,frame));
            float slab=step(fy,.055)+step(.965,fy); c=mix(c,wall*1.45,clamp(slab,0.,1.)); c*=1.-.45*smoothstep(.20,.055,fy)*(1.-clamp(slab,0.,1.));
            // Balcony railings on some fronts
            if(front>.5&&r3>.45){ float rail=step(.055,fy)*step(fy,.30)*step(abs(u),W*.5-.4); float bars=step(.5,fract(u*4.5)); float vis=smoothstep(.16,.04,px); c=mix(c,mix(wall*.5,vec3(.10,.09,.09),mix(.5,bars,vis)),rail*.8); glow*=1.-rail*.55*mix(.5,bars,vis); }
          } else if(v>3.25){ // Shop signs
            if(front>.5){ float row=floor(h2(vec2(sd,11.))*16.); vec2 q=vec2(u/7.6+.5,(row+clamp((4.3-v)/1.05,.02,.98))/16.); q.x=clamp(q.x,.01,.99); vec3 t=texture2D(tA,q).rgb; float edge=step(abs(u),W*.5-.12); float flick=.86+.14*step(.03,h2(vec2(floor(uT*9.),sd))+step(.12,r2)); c=t*.5*edge; t*=min(1.,.42/max(.12,dot(t,vec3(.3,.6,.1)))); glow+=t*edge*1.15*flick; glow+=vec3(1.,.75,.4)*smoothstep(.06,.0,abs(v-3.31))*1.6*edge; }
            else c=wall*.8;
          } else { float bays=max(1.,floor(W/3.4)); float b=(u/W+.5)*bays; float bi=floor(b), bx=abs(fract(b)-.5)*W/bays; float open=step(.30,h2(vec2(bi,sd+4.)))*front; float hole=step(bx,W/bays*.5-.22)*step(.12,v)*step(v,2.95)*max(front,0.);
            vec3 shut=vec3(.13,.15,.17)*(.72+.4*smoothstep(.2,.5,abs(fract(v*6.)-.5)));
            float rw=floor(v*2.9); float wd=mix(3.,9.,h2(vec2(rw,sd+bi))); vec2 gd=vec2(floor(u*wd),rw); float gk=h2(gd+sd); vec3 goods=mix(vec3(.62,.44,.28),.5+.42*cos(6.28*(gk+vec3(0.,.33,.67))),.42)*(.25+.75*h2(gd+sd+3.)); goods*=.25+.75*smoothstep(1.-.35*h2(gd+7.),.72-.35*h2(gd+7.),fract(v*2.9)); float shelf=smoothstep(.06,.12,abs(fract(v*2.9)-.5)*-1.+.5);
            vec3 tone=h2(vec2(bi,sd+6.))>.5?vec3(1.,.72,.38):vec3(.80,.93,1.); vec3 inside=tone*(.20+.95*smoothstep(.2,2.9,v))*mix(vec3(.55),goods,.9*step(.7,v)*step(v,2.7))*(.55+.45*shelf);
            c=mix(wall*.7,mix(shut,vec3(.05),open),hole); glow+=inside*hole*open*1.05; c*=.5+.5*smoothstep(0.,1.4,v); }
          if(roof>.5){ c=vec3(.10,.095,.10)*(.6+.7*f2(vL.xz*.6+sd)); glow=vec3(0.); }
          // Light from the street washes up the fronts
          glow+=(1.-roof)*c*vec3(1.,.56,.26)*(1.1*exp(-v*.22)*(.35+.65*front));
          diffuseColor.rgb=c;`)
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=glow;")
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor=roof>.5?.32:.84;");
    };
    const mesh = new THREE.InstancedMesh(g, m, all.length);
    const tank = new THREE.InstancedMesh(M.join([M.paint(new THREE.CylinderGeometry(0.75, 0.75, 1.5, 14).translate(0, 1.45, 0), "#0d0d10", 0, 0.2), M.paint(new THREE.CylinderGeometry(0.28, 0.5, 0.25, 12).translate(0, 2.3, 0), "#0d0d10"), M.paint(new THREE.BoxGeometry(1.5, 0.7, 1.5).translate(0, 0.35, 0), "#5a5048")]), this.paint, all.length);
    const cabin = new THREE.InstancedMesh(M.paint(new THREE.BoxGeometry(3, 2.6, 3.2).translate(0, 1.3, 0), "#6b5c50"), this.paint, all.length);
    all.forEach((l, i) => {
      const o = this.o;
      o.position.set(l.x, 0, l.z); o.rotation.set(0, l.a, 0); o.scale.set(l.w, l.h, l.d); o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      size.set([l.w, l.h, l.d, l.seed % 977], i * 4);
      const at = (h: THREE.InstancedMesh, u: number, v: number, s: number) => {
        o.position.set(l.x + u * Math.cos(l.a) + v * Math.sin(l.a), l.h, l.z - u * Math.sin(l.a) + v * Math.cos(l.a)); o.scale.setScalar(s); o.updateMatrix(); h.setMatrixAt(i, o.matrix);
      };
      at(tank, (rand(l.seed + 5) - 0.5) * (l.w - 3), (rand(l.seed + 6) - 0.5) * (l.d - 4), 0.85 + rand(l.seed) * 0.5);
      at(cabin, (rand(l.seed + 7) - 0.5) * (l.w - 4), -l.d * 0.22, rand(l.seed + 8) > 0.4 ? 1 : 0.001);
    });
    g.setAttribute("aS", new THREE.InstancedBufferAttribute(size, 4));
    for (const x of [mesh, tank, cabin]) { x.frustumCulled = false; this.scene.add(x); }
  }

  private street() {
    const poles: [number, number, number][] = [];
    const wires: number[] = [];
    const dashes: THREE.Matrix4[] = [];
    const bulbs: { p: THREE.Vector3; c: number }[] = [];
    const wire = (a: THREE.Vector3, b: THREE.Vector3, sag: number, n: number, each?: (p: THREE.Vector3, k: number) => void) => {
      let last = a.clone();
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        const p = a.clone().lerp(b, t);
        p.y -= Math.sin(t * Math.PI) * sag;
        wires.push(...last.toArray(), ...p.toArray());
        if (i < n) each?.(p, i);
        last = p;
      }
    };
    SEGS.forEach((s, si) => {
      const len = Math.hypot(s.bx - s.ax, s.bz - s.az), ux = (s.bx - s.ax) / len, uz = (s.bz - s.az) / len;
      const main = ROADS[s.road].main;
      for (const side of [1, -1]) {
        let last: THREE.Vector3 | undefined;
        for (let t = side > 0 ? 9 : 24; t < len; t += 30) {
          const off = s.r + 0.9;
          const x = s.ax + ux * t - uz * off * side, z = s.az + uz * t + ux * off * side;
          if (kerb(x, z) < 0.6) { last = undefined; continue; }
          poles.push([x, z, Math.atan2(uz * side, -ux * side)]);
          const top = new THREE.Vector3(x, 7.2, z);
          if (last) for (const k of [0, 0.35, 0.8]) wire(last.clone().setY(7.2 - k), top.clone().setY(7.2 - k), 0.9 + k * 0.6, 7);
          last = top;
        }
      }
      if (main) for (let t = 40 + (si % 3) * 9; t < Math.min(len - 10, 420); t += 46) {
        const p = (side: number) => new THREE.Vector3(s.ax + ux * t - uz * (s.r + 1) * side, 7, s.az + uz * t + ux * (s.r + 1) * side);
        if (kerb(p(1).x, p(1).z) < 0.4 || kerb(p(-1).x, p(-1).z) < 0.4) continue;
        const tone = Math.floor(rand(si * 7 + t) * 3);
        wire(p(1), p(-1), 1.5, 26, (q, k) => bulbs.push({ p: q, c: (tone + k) % 3 }));
      }
      for (let t = 6; t < len - 4; t += 7.5) {
        const x = s.ax + ux * t, z = s.az + uz * t;
        if (Math.hypot(x, z) < 34 || SEGS.some((o) => o !== s && o.road !== s.road && near(o, x, z) < o.r + 2)) continue;
        dashes.push(new THREE.Matrix4().makeRotationY(Math.atan2(ux, uz)).setPosition(x, 0.012, z));
      }
    });
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number, f: (i: number) => THREE.Matrix4) => {
      const x = new THREE.InstancedMesh(g, m, n);
      for (let i = 0; i < n; i++) x.setMatrixAt(i, f(i));
      x.frustumCulled = false;
      this.scene.add(x);
      return x;
    };
    // Lamp posts lean out over the road
    const post = M.join([M.paint(new THREE.CylinderGeometry(0.06, 0.1, 7.4, 8).translate(0, 3.7, 0), "#3b3d42", 0, 0.4), M.paint(new THREE.CylinderGeometry(0.035, 0.045, 2.1, 6).rotateX(Math.PI / 2 - 0.12).translate(0, 7.45, 1), "#3b3d42", 0, 0.4), M.paint(new THREE.BoxGeometry(0.24, 0.09, 0.6).translate(0, 7.55, 2.1), "#ffc27a", 9)]);
    const pm = (p: [number, number, number]) => new THREE.Matrix4().makeRotationY(p[2]).setPosition(p[0], 0, p[1]);
    inst(post, this.paint, poles.length, (i) => pm(poles[i]));
    const soft = (c: string, k: number, body: string) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(c).multiplyScalar(k) } },
      vertexShader: body, fragmentShader: `varying vec2 v; varying float vd; uniform vec3 c; void main(){float r=length(v); float a=pow(max(0.,1.-r),2.6)*exp(-vd*.0035); gl_FragColor=vec4(c*a,1.);}` });
    inst(new THREE.PlaneGeometry(15, 15).rotateX(-Math.PI / 2).translate(0, 0.02, 2.4), soft("#ff9a48", 0.125, "varying vec2 v; varying float vd; void main(){v=uv*2.-1.;vec4 q=viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);vd=-q.z;gl_Position=projectionMatrix*q;}"), poles.length, (i) => pm(poles[i]));
    inst(new THREE.PlaneGeometry(1, 1), soft("#ffae5e", 0.62, "varying vec2 v; varying float vd; void main(){v=uv*2.-1.;vec4 q=viewMatrix*modelMatrix*instanceMatrix*vec4(0.,7.5,2.1,1.);vd=-q.z;q.xy+=position.xy*3.4;gl_Position=projectionMatrix*q;}"), poles.length, (i) => pm(poles[i]));
    inst(new THREE.PlaneGeometry(0.15, 3).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#a9a49a", roughness: 0.5, transparent: true, opacity: 0.62, emissive: "#2a2622" }), dashes.length, (i) => dashes[i]);
    const tones = ["#ff8a1a", "#ff2f6d", "#37d6ff"].map((c) => new THREE.Color(c).multiplyScalar(5.5));
    const b = inst(new THREE.SphereGeometry(0.075, 8, 6), new THREE.MeshBasicMaterial(), bulbs.length, (i) => new THREE.Matrix4().setPosition(bulbs[i].p));
    bulbs.forEach((q, i) => b.setColorAt(i, tones[q.c]));
    const wg = new THREE.BufferGeometry();
    wg.setAttribute("position", new THREE.Float32BufferAttribute(wires, 3));
    this.scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: "#07070b", transparent: true, opacity: 0.8 })));
  }

  private greens() {
    const spots: [number, number, number][] = [];
    SEGS.forEach((s, si) => {
      const len = Math.hypot(s.bx - s.ax, s.bz - s.az), ux = (s.bx - s.ax) / len, uz = (s.bz - s.az) / len;
      for (let t = 16; t < len - 10; t += 27) for (const side of [1, -1]) {
        if (rand(si * 31 + t * side) > 0.42) continue;
        const o = s.r + 2.7, x = s.ax + ux * t - uz * o * side, z = s.az + uz * t + ux * o * side;
        if (kerb(x, z) > 1.6) spots.push([x, z, 0.72 + rand(t + si) * 0.4]);
      }
    });
    for (const a of AREAS) if (a.kind === "park") for (let i = 0; i < 74; i++) {
      const x = a.x + (rand(i + 5) - 0.5) * (a.w - 8), z = a.z + (rand(i + 95) - 0.5) * (a.d - 8);
      if (Math.hypot(x - a.x, z - a.z) > 27 && kerb(x, z) > 5) spots.push([x, z, 0.9 + rand(i) * 0.6]);
    }
    for (let k = 0; k < 2; k++) {
      const mine = spots.filter((_, i) => i % 2 === k);
      const m = new THREE.InstancedMesh(M.tree(k * 40 + 3), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6, emissive: "#0c0f08" }), mine.length);
      mine.forEach(([x, z, s], i) => { this.o.position.set(x, 0, z); this.o.rotation.set(0, i * 1.7, 0); this.o.scale.setScalar(s); this.o.updateMatrix(); m.setMatrixAt(i, this.o.matrix); });
      m.frustumCulled = false;
      this.scene.add(m);
    }
  }

  private landmarks() {
    const put = (g: THREE.BufferGeometry, x: number, y: number, z: number, s = 1, a = 0) => {
      const m = new THREE.Mesh(g, this.paint);
      m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.y = a;
      this.scene.add(m);
      return m;
    };
    const temple = M.temple();
    const [park, stadium, stand] = AREAS;
    put(temple, park.x, 0, park.z);
    // Parvati: a dark hill with a lit stair and temples on top
    const hill = new THREE.PlaneGeometry(420, 420, 90, 90).rotateX(-Math.PI / 2);
    const hx = -668, hz = 452, p = hill.attributes.position;
    const top = (x: number, z: number) => { const r = Math.hypot(x * 0.9, z) / 185; return Math.max(0, 1 - r * r) ** 1.35 * 74 * (0.9 + 0.13 * Math.sin(x * 0.05) * Math.cos(z * 0.06)); };
    for (let i = 0; i < p.count; i++) p.setY(i, top(p.getX(i), p.getZ(i)) + (rand(i) - 0.5) * 2.4 - 0.8);
    hill.computeVertexNormals();
    const h = new THREE.Mesh(hill, new THREE.MeshStandardMaterial({ color: "#26331f", roughness: 1 }));
    h.position.set(hx, 0, hz);
    this.scene.add(h);
    put(temple, hx, top(0, 0) - 2, hz, 1.25);
    put(temple, hx - 26, top(-26, 14) - 2, hz + 14, 0.7);
    const lamp = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb45c").multiplyScalar(4) }), 56);
    for (let i = 0; i < 56; i++) { const t = 1 - Math.floor(i / 2) / 28; const x = t * 118 + (i % 2) * 5, z = -t * 138; lamp.setMatrixAt(i, new THREE.Matrix4().setPosition(hx + x, top(x, z) + 2.4, hz + z)); }
    lamp.frustumCulled = false;
    this.scene.add(lamp);
    // Stadium: raked stands and floodlights
    const ring: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 44; i++) { const a = (i / 44) * Math.PI * 2; for (let k = 0; k < 4; k++) ring.push(M.paint(new THREE.BoxGeometry(9.6, 2.2 + k * 1.9, 3).rotateY(-a + Math.PI / 2).translate(Math.cos(a) * (56 + k * 3), 1.1 + k * 0.95, Math.sin(a) * (31 + k * 3)), k % 2 ? "#4d5a72" : "#7b7f88")); }
    for (const [x, z] of [[-62, -42], [62, -42], [-62, 42], [62, 42]]) { ring.push(M.paint(new THREE.CylinderGeometry(0.4, 0.7, 32, 8).translate(x, 16, z), "#55585e")); for (let i = 0; i < 12; i++) ring.push(M.paint(new THREE.SphereGeometry(0.62, 8, 6).translate(x - Math.sign(x) * 0.6 + (i % 4) * 1.5 - 2.2, 32 + Math.floor(i / 4) * 1.5, z), "#dfeaff", 6)); }
    put(M.join(ring), stadium.x, 0, stadium.z, 1, -stadium.a);
    // Bus stand: a long lit canopy over parked buses
    const shed: THREE.BufferGeometry[] = [];
    for (let r = 0; r < 3; r++) { shed.push(M.paint(new THREE.BoxGeometry(70, 0.5, 11).translate(0, 5.6, -26 + r * 26), "#c7c2b8")); for (let i = 0; i < 9; i++) shed.push(M.paint(new THREE.CylinderGeometry(0.2, 0.2, 5.4, 8).translate(-32 + i * 8, 2.7, -26 + r * 26), "#e0a11e"), M.paint(new THREE.BoxGeometry(4.5, 0.08, 0.2).translate(-32 + i * 8, 5.28, -26 + r * 26), "#dff3ff", 6)); }
    put(M.join(shed), stand.x, 0, stand.z, 1, stand.a);
    const bus = M.bus();
    const parked = new THREE.InstancedMesh(bus, this.paint, 24);
    for (let i = 0; i < 24; i++) { this.o.position.set(stand.x - 34 + (i % 12) * 6, 0, stand.z - 13 + Math.floor(i / 12) * 26); this.o.rotation.set(0, 0.18, 0); this.o.scale.setScalar(1); this.o.updateMatrix(); parked.setMatrixAt(i, this.o.matrix); }
    parked.frustumCulled = false;
    this.scene.add(parked);
    // The name, in lights, over the stand
    const sign = document.createElement("canvas");
    sign.width = 1024; sign.height = 256;
    const g = sign.getContext("2d")!;
    g.fillStyle = "#b5121b"; g.fillRect(0, 0, 1024, 256);
    g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = '800 190px "Baloo 2", "Nirmala UI", sans-serif';
    g.fillText("स्वारगेट", 512, 146);
    const t = new THREE.CanvasTexture(sign);
    t.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(18, 4.5), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(2.1, 2.1, 2.1), side: THREE.DoubleSide }));
    board.position.set(24.5, 8.4, 44);
    board.rotation.y = -Math.PI / 2 - 0.62;
    this.scene.add(board);
    for (const dz of [-6, 6]) put(M.paint(new THREE.CylinderGeometry(0.16, 0.16, 7, 8), "#4a4c52"), 24.8 + dz * -0.52, 3.4, 44 + dz * 0.75);
  }

  private people() {
    const kinds = [["#c2432f", "#222a3a", "#d3222a"], ["#e0b23a", "#3b2b2b", "#1a49b8"], ["#2f7f78", "#20242c", "#f0a500"], ["#ece6da", "#2b3550"], ["#8a3b7a", "#5a2452", "#13805a"], ["#3d5fa8", "#2a2a2e"]];
    this.walkers = kinds.map(([a, b, c], k) => {
      const n = 24;
      const mesh = new THREE.InstancedMesh(M.person(a, b, c), this.paint, n);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.scene.add(mesh);
      const at = Array.from({ length: n }, (_, i) => {
        const seed = k * 100 + i;
        const mains = SEGS.filter((s) => ROADS[s.road].main && Math.hypot(s.ax, s.az) < 380);
        const s = mains[Math.floor(rand(seed) * mains.length)];
        const len = Math.hypot(s.bx - s.ax, s.bz - s.az), ux = (s.bx - s.ax) / len, uz = (s.bz - s.az) / len;
        const side = rand(seed + 0.5) > 0.5 ? 1 : -1, off = s.r + 1.9 + rand(seed + 0.7) * 1.7;
        return { ax: s.ax - uz * off * side, az: s.az + ux * off * side, x: 0, z: 0, ux, uz, len, t: rand(seed + 0.2) * len, v: (0.9 + rand(seed) * 0.6) * (rand(seed + 0.9) > 0.5 ? 1 : -1), dodge: 0 };
      });
      return { mesh, at };
    });
  }

  /** Start gate, chequered line and lit arrows on the bends. */
  private course() {
    const c = track(), at = (k: number) => { const a = c.p[(k + c.p.length) % c.p.length], b = c.p[(k + 1 + c.p.length) % c.p.length]; return { x: a[0], z: a[1], a: Math.atan2(b[0] - a[0], b[1] - a[1]) }; };
    const s = at(0);
    const gate: THREE.BufferGeometry[] = [];
    for (const x of [-11.6, 11.6]) for (const z of [-0.5, 0.5]) gate.push(M.paint(new THREE.CylinderGeometry(0.09, 0.09, 8.2, 8).translate(x, 4.1, z), "#c9ced4", 0, 0.6));
    for (let i = 0; i < 24; i++) for (let k = 0; k < 3; k++) gate.push(M.paint(new THREE.BoxGeometry(0.88, 0.03, 0.5).translate(-10.1 + i * 0.88, 0.02, k * 0.5), (i + k) % 2 ? "#d8d4c8" : "#0b0b0c"));
    const g = new THREE.Mesh(M.join(gate), this.paint);
    const cv = document.createElement("canvas");
    cv.width = 2048; cv.height = 192;
    const q = cv.getContext("2d")!;
    q.fillStyle = "#f2b705"; q.fillRect(0, 0, 2048, 192);
    q.fillStyle = "#141414"; for (let i = 0; i < 64; i++) q.fillRect(i * 32, i % 2 ? 0 : 16, 32, 16), q.fillRect(i * 32, i % 2 ? 160 : 176, 32, 16);
    q.textAlign = "center"; q.textBaseline = "middle"; q.font = '800 128px "Baloo 2", "Nirmala UI", sans-serif'; q.fillText("स्वारगेट  रेस", 1024, 106);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(23.4, 2.2), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.5, 1.5, 1.5), side: THREE.DoubleSide }));
    banner.position.y = 7; banner.rotation.y = Math.PI;
    const group = new THREE.Group();
    group.add(g, banner);
    group.position.set(s.x, 0, s.z); group.rotation.y = s.a;
    this.scene.add(group);
    // Arrow boards on the outside of every bend
    const spots: THREE.Matrix4[] = [];
    for (let k = 0; k < c.p.length; k += 4) {
      const a = at(k), b = at(k + 9);
      const turn = Math.atan2(Math.sin(b.a - a.a), Math.cos(b.a - a.a));
      if (Math.abs(turn) < 0.42) continue;
      const mid = at(k + 5), side = Math.sign(turn);
      // Walk outwards until just past the kerb
      let r = 3;
      const px = (d: number) => mid.x - Math.cos(mid.a) * side * d, pz = (d: number) => mid.z + Math.sin(mid.a) * side * d;
      while (r < 34 && kerb(px(r), pz(r)) < 0.7) r += 0.5;
      spots.push(new THREE.Matrix4().makeRotationY(mid.a + side * 0.9 + (side > 0 ? 0 : 0) + Math.PI).scale(new THREE.Vector3(-side, 1, 1)).setPosition(px(r), 1.3, pz(r)));
    }
    const ac = document.createElement("canvas");
    ac.width = ac.height = 128;
    const h = ac.getContext("2d")!;
    h.fillStyle = "#0c0c0e"; h.fillRect(0, 0, 128, 128); h.strokeStyle = "#ffd21a"; h.lineWidth = 24; h.beginPath(); h.moveTo(40, 14); h.lineTo(90, 64); h.lineTo(40, 114); h.stroke();
    const at2 = new THREE.CanvasTexture(ac);
    at2.colorSpace = THREE.SRGBColorSpace;
    const boards = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.9, 1.7), new THREE.MeshBasicMaterial({ map: at2, color: new THREE.Color(2, 2, 2), side: THREE.DoubleSide }), spots.length);
    spots.forEach((m, i) => boards.setMatrixAt(i, m));
    boards.frustumCulled = false;
    this.scene.add(boards);
  }

  private stops() {
    const glass = M.chai();
    const course = track();
    for (let i = 0; i < 9; i++) {
      const k = Math.floor(((i + 0.55) / 9) * course.p.length), q = course.p[k], n = course.p[(k + 1) % course.p.length];
      const l = Math.hypot(n[0] - q[0], n[1] - q[1]) || 1, side = (rand(i + 2) - 0.5) * 5;
      const s = { x: q[0] - ((n[1] - q[1]) / l) * side, z: q[1] + ((n[0] - q[0]) / l) * side };
      const g = new THREE.Group();
      const m = new THREE.Mesh(glass, this.paint);
      m.position.y = 1.25;
      m.scale.setScalar(0.62);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 9, 24, 1, true).translate(0, 4.5, 0), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: this.u,
        vertexShader: "varying vec2 v; varying float e; void main(){v=uv; vec3 n=normalize(normalMatrix*normal); vec4 q=modelViewMatrix*vec4(position,1.); e=abs(dot(n,normalize(q.xyz))); gl_Position=projectionMatrix*q;}",
        fragmentShader: "varying vec2 v; varying float e; uniform float uT; void main(){ float a=pow(clamp(1.-v.y,0.,1.),2.2)*pow(clamp(e,0.,1.),1.6)*(.8+.2*sin(v.y*60.-uT*5.)); gl_FragColor=vec4(vec3(1.,.55,.16)*a*.85,1.); }",
      }));
      g.add(m, beam);
      g.position.set(s.x, 0, s.z);
      this.scene.add(g);
      this.chai.push(g);
    }
  }

  tick(dt: number, px: number, pz: number) {
    const t = (this.u.uT.value += dt);
    this.chai.forEach((g, i) => { g.children[0].rotation.y = t * 1.6 + i; g.children[0].position.y = 1.25 + Math.sin(t * 2 + i) * 0.1; });
    for (const { mesh, at } of this.walkers) {
      at.forEach((w, i) => {
        w.t += w.v * dt;
        if (w.t < 0 || w.t > w.len) w.v *= -1;
        w.x = w.ax + w.ux * w.t; w.z = w.az + w.uz * w.t;
        const d = Math.hypot(w.x - px, w.z - pz);
        // Step back when the bike comes too close
        w.dodge += ((d < 4 ? 2.2 : 0) - w.dodge) * Math.min(1, dt * 7);
        const a = Math.atan2(w.x - px, w.z - pz);
        const step = Math.sin(t * 7 * Math.abs(w.v) + i) * 0.03;
        this.o.position.set(w.x + Math.sin(a) * w.dodge, Math.abs(step), w.z + Math.cos(a) * w.dodge);
        this.o.rotation.set(0, Math.atan2(w.ux * w.v, w.uz * w.v), step);
        this.o.scale.setScalar(1);
        this.o.updateMatrix();
        mesh.setMatrixAt(i, this.o.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

function near(s: { ax: number; az: number; bx: number; bz: number }, x: number, z: number) {
  const dx = s.bx - s.ax, dz = s.bz - s.az;
  const t = Math.min(1, Math.max(0, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t);
}
