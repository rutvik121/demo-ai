import * as THREE from "three";
import { at, take, turn } from "./route";

/** Everything is built along a straight street. This lays it on the real road as it's drawn: turns, humps and all, seen from wherever the rider is. */
export class Bend {
  readonly uniforms = { bT: { value: null as THREE.DataTexture | null }, bC: { value: new THREE.Vector4(0, 0, 1, 0) }, bO: { value: new THREE.Vector4() }, bS: { value: 1 } };
  private z0: number; private n: number; private here = at(0); private camZ = 0;
  constructor(top: number, end: number, road: "main" | "station" = "main") {
    take(road); this.here = at(0); this.z0 = top + 80; const long = this.z0 - end + 260, S = (this.uniforms.bS.value = long > 4000 ? 2 : 1); this.n = Math.ceil(long / S); const d = new Float32Array(this.n * 4);
    for (let i = 0; i < this.n; i++) { const p = at(this.z0 - i * S); d.set([p.e, p.n, p.y, p.h], i * 4); }
    const t = new THREE.DataTexture(d, this.n, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; this.uniforms.bT.value = t; this.from(0);
  }
  turn(z: number) { return turn(z); }
  heading(z: number) { return at(z).h; }
  /** Stand at z: from here on, things are laid out as seen from this spot. */
  from(z: number) { const p = (this.here = at(z)); this.camZ = z; this.uniforms.bC.value.set(p.e, p.n, Math.cos(p.h), Math.sin(p.h)); this.uniforms.bO.value.set(this.z0, z, p.y, this.n); }
  /** Where a street spot ends up, as the shader works it out. */
  point(v: THREE.Vector3) { const a = at(v.z), o = this.here, e = a.e + v.x * Math.cos(a.h) - o.e, n = a.n - v.x * Math.sin(a.h) - o.n; return v.set(e * Math.cos(o.h) - n * Math.sin(o.h), v.y + a.y - o.y, this.camZ - (e * Math.sin(o.h) + n * Math.cos(o.h))); }
  apply(m: THREE.Material) {
    if (m.userData.bent || (m as THREE.ShaderMaterial).isShaderMaterial) return; m.userData.bent = true;
    const own = m.onBeforeCompile, key = own.toString();
    m.onBeforeCompile = (s, r) => {
      own.call(m, s, r); Object.assign(s.uniforms, this.uniforms);
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
uniform highp sampler2D bT; uniform highp vec4 bC, bO; uniform highp float bS;
vec3 bend(vec3 p){ float i=clamp((bO.x-p.z)/bS,0.,bO.w-1.01),k=floor(i); vec4 a=mix(texelFetch(bT,ivec2(int(k),0),0),texelFetch(bT,ivec2(int(k)+1,0),0),i-k); vec2 w=a.xy+p.x*vec2(cos(a.w),-sin(a.w))-bC.xy; return vec3(dot(w,vec2(bC.z,-bC.w)),p.y+a.z-bO.z,bO.y-dot(w,vec2(bC.w,bC.z))); }`)
        .replace("#include <project_vertex>", `vec4 mvPosition=vec4(transformed,1.);
#ifdef USE_INSTANCING
mvPosition=instanceMatrix*mvPosition;
#endif
mvPosition=viewMatrix*vec4(bend((modelMatrix*mvPosition).xyz),1.); gl_Position=projectionMatrix*mvPosition;`);
    };
    m.customProgramCacheKey = () => `bent${key}`;
  }
}
