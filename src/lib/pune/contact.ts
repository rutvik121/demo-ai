import * as THREE from "three";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";

/** Darkens the places light can't reach: under bikes, between feet and paving, inside shop doors. Works from depth alone, so leaves count too. */
export function contactShade(camera: THREE.PerspectiveCamera, w: number, h: number) {
  const pass = new ShaderPass(new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, inv: { value: camera.projectionMatrixInverse }, proj: { value: camera.projectionMatrix }, px: { value: new THREE.Vector2(1 / w, 1 / h) } },
    vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: /* glsl */ `
      varying vec2 u; uniform sampler2D tDiffuse,tDepth; uniform mat4 inv,proj; uniform vec2 px;
      vec3 at(vec2 q){vec4 p=inv*vec4(q*2.-1.,texture2D(tDepth,q).r*2.-1.,1.);return p.xyz/p.w;}
      void main(){ vec4 c=texture2D(tDiffuse,u); float d=texture2D(tDepth,u).r; if(d>=.99999){gl_FragColor=c;return;}
        vec3 p=at(u),r=at(u+vec2(px.x,0.)),l=at(u-vec2(px.x,0.)),t=at(u+vec2(0.,px.y)),b=at(u-vec2(0.,px.y));
        vec3 dx=abs(r.z-p.z)<abs(l.z-p.z)?r-p:p-l, dy=abs(t.z-p.z)<abs(b.z-p.z)?t-p:p-b; vec3 n=normalize(cross(dx,dy));
        float nz=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),occ=0.;
        for(int k=0;k<2;k++){ float R=k==0?.28:1.1; vec2 s=vec2(proj[0][0],proj[1][1])*.5*R/-p.z; float o=0.;
          for(int i=0;i<12;i++){ float f=(float(i)+nz)/12.,a=float(i)*2.39996+nz*6.2832; vec3 v=at(u+vec2(cos(a),sin(a))*sqrt(f)*s)-p; float q=dot(v,v); o+=max(dot(v,n)-.012*-p.z*.12,0.)/(q+.02*R)*sqrt(q)*max(1.-q/(R*R*1.6),0.); }
          occ+=o/12.*(k==0?1.0:.95); }
        float ao=clamp(1.-occ*.95,.18,1.); ao=mix(ao,1.,smoothstep(40.,110.,-p.z)); float lum=dot(c.rgb,vec3(.3,.6,.1));
        gl_FragColor=vec4(c.rgb*mix(vec3(ao),vec3(sqrt(ao)),smoothstep(.5,1.6,lum))*mix(vec3(.94,.97,1.06),vec3(1.),ao),c.a); }`,
  }));
  const old = pass.render.bind(pass);
  pass.render = (r, write, read, dt, mask) => { pass.uniforms.tDepth.value = read.depthTexture; old(r, write, read, dt, mask); };
  return pass;
}
