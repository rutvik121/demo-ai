import * as THREE from "three";

// Reads the sculpted people and two-wheelers (scripts/sculpt) and colours them per copy.
type Lod = { v: number; i: number; p: number; n: number; t: number };
export type Sculpts = { meta: Record<string, Lod[]>; bin: ArrayBuffer };
/** How a surface behaves: see the shader below. */
export const K = { skin: 0, cloth: 1, denim: 2, hair: 3, matte: 4, paint: 5, metal: 6, glass: 7, lit: 8, floral: 9, checks: 10, stripes: 11 } as const;
export type Look = Record<number, [string, number]>;
export const PART = { skin: 0, lips: 1, eye: 2, iris: 3, hair: 4, top: 5, legs: 6, shoe: 7, sole: 8, bag: 9, strap: 10, scarf: 11, phone: 12, cup: 13, helm: 14, visor: 15, beard: 16, jacket: 17, paint: 20, trim: 21, seat: 22, silver: 23, engine: 24, lamp: 25, tail: 26, amber: 27, plate: 28, tyre: 29, disc: 30, stand: 31 } as const;

export async function loadSculpts(locate: (f: string) => string): Promise<Sculpts> {
  // A one-file build carries the figures inside the page
  const own = (globalThis as { __fc?: { models: () => Promise<Sculpts> } }).__fc; if (own) return own.models();
  const [meta, bin] = await Promise.all([fetch(locate("models.json")).then((r) => r.json()), fetch(locate("models.bin")).then((r) => r.arrayBuffer())]);
  return { meta, bin };
}
/** Every outfit and paint job is one row: a colour and a surface for each part. */
export class Palette {
  private rows = new Map<string, number>(); readonly data = new Float32Array(32 * 512 * 4);
  readonly texture = new THREE.DataTexture(this.data, 32, 512, THREE.RGBAFormat, THREE.FloatType);
  row(l: Look) {
    const k = JSON.stringify(l); let r = this.rows.get(k); if (r !== undefined) return r;
    r = this.rows.size % 512; this.rows.set(k, r); const c = new THREE.Color();
    for (const [p, [hex, kind]] of Object.entries(l)) { c.set(hex); this.data.set([c.r, c.g, c.b, kind], (r * 32 + Number(p)) * 4); }
    this.texture.needsUpdate = true; return r;
  }
}
const made = new Map<string, THREE.BufferGeometry>();
export function sculpt(s: Sculpts, name: string, lod = 0) {
  const have = made.get(name + lod); if (have) return have;
  const l = s.meta[name][lod], g = new THREE.BufferGeometry(), q = new Int16Array(s.bin, l.p, l.v * 3), n = new Int8Array(s.bin, l.n, l.v * 4);
  const pos = new Float32Array(l.v * 3), nor = new Float32Array(l.v * 3), part = new Float32Array(l.v);
  for (let i = 0; i < l.v; i++) { part[i] = n[i * 4 + 3]; for (let a = 0; a < 3; a++) { pos[i * 3 + a] = q[i * 3 + a] / 8192; nor[i * 3 + a] = n[i * 4 + a] / 127; } }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("part", new THREE.BufferAttribute(part, 1));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(s.bin, l.t, l.i), 1));
  made.set(name + lod, g); return g;
}
/** The same shape again, with a row of the palette for each copy. */
export function dress(g: THREE.BufferGeometry, rows: number[]) {
  const n = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) n.setAttribute(k, a); n.setIndex(g.index);
  n.setAttribute("look", new THREE.InstancedBufferAttribute(new Float32Array(rows), 1)); return n;
}

export function sculptMaterial(pal: Palette, clock = { value: 0 }, plain = false) {
  const m = plain ? new THREE.MeshLambertMaterial() : new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  if (plain) m.defines = { PLAIN: "" };
  m.onBeforeCompile = (s) => {
    s.uniforms.pal = { value: pal.texture }; s.uniforms.clock = clock;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float part; attribute float look; uniform sampler2D pal; uniform float clock; flat varying vec3 vC; flat varying float vK; varying vec3 vO; varying vec3 vN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvec4 pk=texelFetch(pal,ivec2(int(part+.5),int(look+.01)),0); vK=pk.a; vC=pk.rgb;\n        float ph=instanceMatrix[3].x*3.1+look*1.7;\n        // Walkers: the baked stride opens and closes; everyone else shifts their weight a little\n        if(fract(look+.01)>.2){ float q=clock*5.2+look*9., c=cos(q), leg=smoothstep(1.02,.8,position.y), arm=smoothstep(.17,.23,abs(position.x))*smoothstep(1.4,1.2,position.y); transformed.z*=mix(1.,c,max(leg,arm)); transformed.y+=leg*.0+.018*abs(sin(q))+leg*smoothstep(.5,.0,position.y)*.07*max(sin(q)*sign(position.x),0.); }\n        else if(part<19.5){ float up=max(position.y-.85,0.); transformed.x+=sin(clock*1.1+ph)*.022*up; transformed.z+=sin(clock*.8+ph*1.7)*.016*up; }\n        if(pk.a<-.5) transformed=vec3(0.); vO=position; vN=normal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", /* glsl */ `#include <common>
      flat varying vec3 vC; flat varying float vK; varying vec3 vO; varying vec3 vN;
      float h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
      #ifdef PLAIN
      float n3(vec3 x){ return .5+.24*sin(x.x+1.7*sin(x.y*.7))+.2*sin(x.z*1.1+x.y); }
      #else
      float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
      #endif
      bool is(float k){return abs(vK-k)<.5;}`)
      .replace("#include <color_fragment>", /* glsl */ `diffuseColor.rgb*=vC;
        vec3 w=abs(vN); vec2 cu=w.x>w.z?vO.zy:vO.xy; float big=n3(vO*9.),fine=n3(vO*70.); float px=fwidth(vO.y)*60.;
        if(is(0.)){ diffuseColor.rgb*=.90+.2*n3(vO*30.); }
        if(is(1.)||vK>8.5) diffuseColor.rgb*=.90+.12*big+.06*fine;
        if(is(2.)){ diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.5+.05,.55*smoothstep(.3,.9,max(vN.z,0.)*.8+big*.25)); diffuseColor.rgb*=.86+.24*fine; }
        if(is(3.)) diffuseColor.rgb*=.6+.8*n3(vec3(vO.x*170.,vO.y*14.,vO.z*170.));
        if(is(4.)) diffuseColor.rgb*=.86+.24*fine;
        if(is(9.)){ vec2 g=cu*24.; vec2 id=floor(g),f=fract(g)-.5; float r=h3(vec3(id,3.)); f+=(vec2(r,h3(vec3(id,7.)))-.5)*.45; float a=atan(f.y,f.x); float pet=smoothstep(.04,-.04,length(f)-.20-.09*cos(a*5.+r*6.)); diffuseColor.rgb=mix(diffuseColor.rgb,r>.55?vec3(.92,.84,.68):vec3(.75,.18,.12),pet*step(.25,r)*clamp(1.4-px*.25,.0,1.)); }
        if(is(10.)){ vec2 g=abs(fract(cu*13.)-.5); float a=smoothstep(.30,.34,g.x),b=smoothstep(.30,.34,g.y); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.34,(a+b)*.42); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.77,.7),smoothstep(.04,.02,abs(g.x-.12))*.35); }
        if(is(11.)){ float a=smoothstep(.22,.28,abs(fract(vO.y*15.)-.5)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.76,.70),a*.85); }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=is(0.)?.56:is(3.)?.42:is(4.)?.62:is(5.)?.24:is(6.)?.30:is(7.)?.06:is(8.)?.2:.94;")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor=is(6.)?.85:is(7.)?.3:0.;")
      .replace("#include <normal_fragment_maps>", /* glsl */ `#ifndef PLAIN
if(is(1.)||is(2.)||vK>8.5){ float e=.5*n3(vO*30.)+.5*n3(vO*120.); vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition); vec3 r1=cross(dy,normal),r2=cross(normal,dx); float dt=dot(dx,r1); vec3 gr=sign(dt)*(dFdx(e)*r1+dFdy(e)*r2)*.0016; normal=normalize(abs(dt)*normal-gr); }
#endif`)
      .replace("#include <lights_fragment_end>", /* glsl */ `#include <lights_fragment_end>
        #ifndef USE_ENVMAP
        // No sky picture to mirror on plain chips, so paint, chrome and glass get a drawn one
        if(vK>4.5&&vK<7.5||is(3.)){ vec3 vd=normalize(vViewPosition),rv=reflect(-vd,normal); float up=(vec4(rv,0.)*viewMatrix).y,fr=pow(1.-max(dot(normal,vd),0.),4.); vec3 sk=mix(vec3(.20,.17,.14),mix(vec3(.42,.50,.36),vec3(1.1,1.15,1.2),smoothstep(.35,.8,up)),smoothstep(-.08,.12,up)); vec3 gl=sk*(is(6.)?diffuseColor.rgb*.85:is(7.)?vec3(.10+.6*fr):is(5.)?vec3(.05+.45*fr):vec3(.02+.12*fr));
          #ifdef PLAIN
          reflectedLight.indirectDiffuse+=gl+(is(5.)||is(7.)||is(6.)?vec3(1.6,1.4,1.1)*pow(max(dot(rv,normalize((viewMatrix*vec4(-.62,.7,.36,0.)).xyz)),0.),70.):vec3(0.)); if(is(6.)||is(7.)) reflectedLight.directDiffuse*=.4;
          #else
          reflectedLight.indirectSpecular+=gl;
          #endif
        }
        #endif
        // Light bleeding through skin at the shadow edge; a soft rim on cloth
        if(is(0.)) reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.09,.035,.022);
        if(vK<2.5&&vK>.5||vK>8.5){ float f=1.-max(dot(normal,normalize(vViewPosition)),0.); reflectedLight.indirectDiffuse+=diffuseColor.rgb*f*f*f*.25; }`)
      .replace("#include <emissivemap_fragment>", "if(is(8.)) totalEmissiveRadiance+=vC*.35;");
  };
  return m;
}
