import * as THREE from "three";
import { makePot, NOISE, softboxes, strike } from "./clay";

type Handle = { hit(pitch: number): void; dispose(): void };

function base(canvas: HTMLCanvasElement, draw: (t: number, dt: number) => void, size: (w: number, h: number) => void) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let frame = 0, last = 0, on = false, t = 0;
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += calm ? 0 : dt;
    draw(t, dt);
    if (on) frame = requestAnimationFrame(tick);
  };
  const seen = new IntersectionObserver(([e]) => {
    if (e.isIntersecting === on) return;
    on = e.isIntersecting;
    cancelAnimationFrame(frame);
    if (on) frame = requestAnimationFrame((n) => { last = n; tick(n); });
  });
  const fit = () => {
    r.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    r.setSize(canvas.clientWidth, canvas.clientHeight, false);
    size(canvas.clientWidth, canvas.clientHeight);
  };
  const ro = new ResizeObserver(fit);
  return {
    r, calm,
    begin() { fit(); ro.observe(canvas); seen.observe(canvas); },
    end() { on = false; cancelAnimationFrame(frame); ro.disconnect(); seen.disconnect(); r.dispose(); },
  };
}

/** Tap picks the height on the pot. */
function tappable(canvas: HTMLCanvasElement, cam: THREE.Camera, pot: THREE.Object3D, onHit: (pitch: number) => void) {
  const ray = new THREE.Raycaster();
  const find = (e: PointerEvent | MouseEvent) => {
    const b = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), cam);
    return ray.intersectObject(pot, true)[0];
  };
  const click = (e: MouseEvent) => {
    const h = find(e);
    if (h) onHit(Math.min(1, Math.max(0, pot.worldToLocal(h.point.clone()).y / 2.1)));
  };
  const move = (e: PointerEvent) => { if (e.pointerType === "mouse") canvas.style.cursor = find(e) ? "pointer" : ""; };
  canvas.addEventListener("click", click);
  canvas.addEventListener("pointermove", move);
  return () => { canvas.removeEventListener("click", click); canvas.removeEventListener("pointermove", move); };
}

/** The pot on a bed of red sand. Each strike redraws the sand around it. */
export function sandStage(canvas: HTMLCanvasElement): Handle {
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 80);
  const pot = makePot("done");
  pot.rotation.y = 2.2;
  scene.add(pot);
  const u = { uFront: { value: 30 }, uOld: { value: new THREE.Vector3(7, 0, 0.8) }, uNew: { value: new THREE.Vector3(7, 0, 0.8) }, uT: { value: 0 }, uKick: { value: 0 } };
  const sand = new THREE.MeshStandardMaterial({ color: "#a8391f", roughness: 1 });
  sand.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vS;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvS=(modelMatrix*vec4(position,1.)).xyz;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", /* glsl */ `#include <common>
        varying vec3 vS; uniform float uFront,uKick; uniform vec3 uOld,uNew; ${NOISE}
        float mode(vec3 m,float r,float a){ // rings crossed by spokes, like sand on a sounding plate
          float w=cos(r*m.x), s=m.y>0.?cos(a*m.y):1.;
          float x=mix(w,w*s+.35*cos(r*m.x*.5+1.)*(1.-s*s),step(.5,m.y));
          return pow(1.-abs(x),2.2)*m.z; }
        float bed(vec2 p){
          float n=fbm(vec3(p*.8,1.)); vec2 q=p+(n-.5)*.22;
          float r=length(q), a=atan(q.y,q.x);
          float f=smoothstep(uFront+.35,uFront-.35,r);
          float env=smoothstep(.62,1.0,r)*exp(-max(0.,r-2.)*.17);
          float h=mix(mode(uOld,r,a),mode(uNew,r,a),f)*env*.085*mix(.3,1.,smoothstep(-4.6,-1.8,p.x));
          h+=exp(-pow((r-uFront)*3.2,2.))*.075*uKick;
          h+=n*.09+vn(vec3(p*6.,4.))*.012+vn(vec3(p*34.,2.))*.0052+vn(vec3(p*88.,2.))*.0032;
          return h; }`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        float h0=bed(vS.xz); float g1=vn(vec3(vS.xz*120.,1.)), g2=vn(vec3(vS.xz*70.,5.));
        diffuseColor.rgb*=.72+h0*2.6; diffuseColor.rgb*=.78+.45*g1;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.55,.32),smoothstep(.8,.92,g2)*.5);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.02,.015),smoothstep(.82,.93,vn(vec3(vS.xz*58.,11.)))*.6);
        float ao=smoothstep(.35,1.25,length(vS.xz)); diffuseColor.rgb*=.25+.75*ao;`)
      .replace("#include <normal_fragment_maps>", /* glsl */ `
        { float e=.008+.0012*length(vViewPosition); float hx=bed(vS.xz+vec2(e,0.)), hz=bed(vS.xz+vec2(0.,e));
          normal=normalize((viewMatrix*vec4(normalize(vec3(-(hx-h0)/e*1.35,1.,-(hz-h0)/e*1.35)),0.)).xyz); }`);
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(70, 60).rotateX(-Math.PI / 2), sand);
  floor.receiveShadow = true;
  scene.add(floor);
  const sun = new THREE.DirectionalLight("#ffdfb8", 5.2);
  sun.position.set(-7, 4.4, -3.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 4;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
  scene.add(sun);

  let wobble = 0, kick = 0;
  const b = base(canvas, (t, dt) => {
    u.uFront.value += dt * 5.2;
    kick *= Math.exp(-dt * 1.7);
    u.uKick.value = kick;
    wobble *= Math.exp(-dt * 7);
    pot.scale.set(1 + Math.sin(t * 70) * wobble * 0.012, 1 - Math.sin(t * 70) * wobble * 0.01, 1);
    b.r.render(scene, cam);
  }, (w, h) => {
    const tall = w / h < 0.9;
    cam.aspect = w / h;
    cam.fov = tall ? 34 : 26;
    cam.position.set(0, 7.2, 9.6);
    cam.lookAt(0, 0.7, 0);
    // Slide the picture so the pot clears the words
    if (tall) cam.setViewOffset(w, h, 0, -h * 0.2, w, h);
    else cam.setViewOffset(w, h, -w * 0.21, -h * 0.07, w, h);
    cam.updateProjectionMatrix();
  });
  scene.environment = softboxes(b.r, [
    { at: [-6, 4, -2], size: [4, 4], color: "#ffe2c0", power: 5 },
    { at: [0, 8, 2], size: [8, 8], color: "#ffcaa8", power: 1.1 },
  ], "#7a2c1a");
  scene.environmentIntensity = 0.62;
  const hit = (pitch: number) => {
    strike(pitch);
    u.uOld.value.copy(u.uNew.value);
    u.uNew.value.set(4.5 + pitch * 9, [0, 6, 10, 16][Math.min(3, Math.floor(pitch * 4))], 1);
    u.uFront.value = b.calm ? 40 : 0.5;
    wobble = kick = b.calm ? 0 : 1;
  };
  const off = tappable(canvas, cam, pot, hit);
  b.begin();
  return { hit, dispose() { off(); b.end(); } };
}

/** The pot on a wet stone sill, with monsoon rain running down the glass behind. */
export function rainStage(canvas: HTMLCanvasElement): Handle {
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(22, 1, 0.1, 60);
  const pot = makePot("done");
  pot.rotation.y = 0.9;
  const twin = makePot("done");
  twin.rotation.y = 0.9;
  twin.scale.y = -1;
  scene.add(pot, twin);
  const u = { uT: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } };
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: u,
    vertexShader: `varying vec2 v; void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}`,
    fragmentShader: /* glsl */ `varying vec2 v; uniform float uT; uniform vec2 uRes; ${NOISE}
      vec2 r2(vec2 p){return vec2(h31(vec3(p,1.)),h31(vec3(p,5.)));}
      float leaf(vec2 p,vec2 c,float a,float l,float w,float s){ // one banana leaf, out of focus
        p-=c; p=mat2(cos(a),sin(a),-sin(a),cos(a))*p; p.y+=p.x*p.x*.35/l; float t=p.x/l;
        float e=w*sqrt(max(0.,t*(1.-t)))*2.; float d=abs(p.y)-e; return smoothstep(s,-s,d)*smoothstep(-.02,.03,t)*smoothstep(1.02,.95,t); }
      vec3 garden(vec2 p,float s){
        float sway=sin(uT*.5)*.012;
        vec3 c=mix(vec3(.10,.19,.10),vec3(.68,.77,.70),smoothstep(-.1,1.05,p.y+.22*fbm(vec3(p*2.2,3.))));
        c=mix(c,vec3(.09,.22,.10),smoothstep(.46,.66,fbm(vec3(p*3.1,8.)))*.75);
        for(int i=0;i<9;i++){ float k=float(i); vec2 r=r2(vec2(k,3.));
          vec2 o=vec2(mod(k*.37,1.)*uRes.x/uRes.y*1.1-.05,.05+.5*r.x); float a=.5+r.y*2.0+sway*(1.+k*.3);
          float m=leaf(p,o,a,.55+.35*r.x,.09+.03*r.y,s+.012*mod(k,3.));
          vec3 g=mix(vec3(.055,.17,.06),vec3(.42,.62,.20),r.y*.75+.25*p.y); c=mix(c,g*(.8+.5*p.y),m*.9); }
        return c; }
      vec3 drops(vec2 p,float n,float t){ // xy push, z clear glass
        vec2 q=p*vec2(n,n*.32); float col=floor(q.x); q.y+=h31(vec3(col,2.,2.))*9.+t*(.10+.13*h31(vec3(col,4.,9.)));
        vec2 id=vec2(col,floor(q.y)); vec2 f=vec2(fract(q.x)-.5,fract(q.y)); vec2 r=r2(id+n);
        if(r.x<.42) return vec3(0.);
        float x=(r.y-.5)*.5+sin(p.y*26.+r.x*9.)*.05; float y=.18+.1*sin(t*.9+r.x*20.)*r.y;
        vec2 d=vec2(f.x-x,(f.y-y)*3.1); float R=.13+.1*r.y; float a=length(d*vec2(1.,d.y>0.?.72:1.1));
        float m=smoothstep(R,R*.82,a); float trail=smoothstep(R*.55,R*.3,abs(d.x))*smoothstep(0.,.05,f.y-y)*smoothstep(1.,.3,f.y);
        return vec3(d/R*m,max(m,trail*.75)); }
      vec3 beads(vec2 p,float n){ vec2 id=floor(p*n); vec2 r=r2(id); vec2 d=fract(p*n)-.5-(r-.5)*.55; float R=.09+.26*r.x*r.x*r.x;
        float m=smoothstep(R,R*.75,length(d))*step(.35,r.y); return vec3(d/R*m,m); }
      void main(){ vec2 p=vec2(v.x*uRes.x/uRes.y,v.y);
        vec3 a=drops(p,11.,uT)+drops(p+3.7,17.,uT*1.2), b=beads(p,30.)+beads(p+1.3,54.)*.8;
        float keep=1.-clamp(a.z,0.,1.); vec2 n=a.xy+b.xy*keep; float clear=clamp(a.z+b.z*keep,0.,1.);
        vec3 fog=mix(garden(p,.075),vec3(.70,.78,.73),.30);
        vec3 seen=garden(p-n*vec2(.17,.24),.02);
        vec3 c=mix(fog,seen,clear);
        float edge=clamp(dot(n,normalize(vec2(-.35,.9))),-1.,1.);
        c+=clear*(pow(max(edge,0.),4.)*.75-pow(max(-edge,0.),2.)*.22);
        c*=mix(1.,.93+.14*vn(vec3(p*3.,uT*.05)),1.); c*=.70+.36*v.y;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  }));
  glass.renderOrder = -10;
  glass.frustumCulled = false;
  scene.add(glass);
  // Stone sill. Partly see-through, so the upside-down pot reads as a reflection.
  const sill = new THREE.MeshStandardMaterial({ color: "#6f746b", roughness: 0.35, transparent: true });
  sill.onBeforeCompile = (s) => {
    s.uniforms.uT = u.uT;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vS;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvS=(modelMatrix*vec4(position,1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vS; uniform float uT; ${NOISE}
      float pud(vec2 p){return smoothstep(.40,.56,fbm(vec3(p*.9,2.)));}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float wet=pud(vS.xz); float sp=vn(vec3(vS.xz*52.,1.)); float vein=fbm(vec3(vS.xz*2.6,6.));
        diffuseColor.rgb=mix(vec3(.13,.14,.125),vec3(.30,.31,.275),vein)*(.72+.55*sp)*mix(1.,.55,wet);
        float c=length(vS.xz); diffuseColor.rgb*=.22+.78*smoothstep(.35,1.35,c);
        diffuseColor.a=mix(.93,.66,wet);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\nroughnessFactor=mix(.62,.06,wet);`)
      .replace("#include <normal_fragment_maps>", `{ float k=0.; vec2 g=vec2(0.);
        for(int i=0;i<3;i++){ float f=float(i),c2=uT*.6+f*.37,id=floor(c2),a=fract(c2); vec2 o=vec2(h31(vec3(id,f,1.))*9.-4.5,h31(vec3(id,f,3.))*3.-.8);
          vec2 d=vS.xz-o; float r=length(d); float w=sin((r-a*.9)*42.)*exp(-abs(r-a*.9)*13.)*(1.-a); g+=normalize(d+1e-4)*w*.10; }
        g*=wet; g+=(vec2(vn(vec3(vS.xz*30.,1.)),vn(vec3(vS.xz*30.,7.)))-.5)*.22*(1.-wet);
        normal=normalize((viewMatrix*vec4(normalize(vec3(g.x,1.,g.y)),0.)).xyz); }`);
  };
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(40, 5.2).rotateX(-Math.PI / 2), sill);
  slab.position.z = 1.1;
  slab.receiveShadow = true;
  scene.add(slab);
  const day = new THREE.DirectionalLight("#e6f2e4", 2.6);
  day.position.set(4.5, 5, -3.5);
  day.castShadow = true;
  day.shadow.mapSize.set(2048, 2048);
  day.shadow.bias = -0.0006;
  day.shadow.normalBias = 0.02;
  Object.assign(day.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 });
  const lamp = new THREE.SpotLight("#ffc48a", 95, 20, 0.5, 0.9);
  lamp.position.set(-4.6, 3.6, 5.4);
  lamp.target.position.set(0, 1, 0);
  scene.add(day, lamp, lamp.target);
  let wobble = 0;
  const b = base(canvas, (t, dt) => {
    u.uT.value = t + 20;
    wobble *= Math.exp(-dt * 7);
    const k = Math.sin(t * 70) * wobble * 0.012;
    pot.scale.set(1 + k, 1 - k, 1);
    twin.scale.set(1 + k, -1 + k, 1);
    b.r.render(scene, cam);
  }, (w, h) => {
    const tall = w / h < 0.9;
    u.uRes.value.set(w, h);
    cam.aspect = w / h;
    cam.fov = tall ? 27 : 22;
    cam.position.set(0, 2.15, 10.2);
    cam.lookAt(0, 1.0, 0);
    if (tall) cam.setViewOffset(w, h, 0, -h * 0.24, w, h);
    else cam.setViewOffset(w, h, -w * 0.22, -h * 0.1, w, h);
    cam.updateProjectionMatrix();
  });
  scene.environment = softboxes(b.r, [
    { at: [3, 3, -6], size: [9, 6], color: "#dcebdc", power: 3.2 },
    { at: [-6, 3, 4], size: [2.5, 4], color: "#ffcf9c", power: 3.5 },
  ], "#2b3a2c");
  scene.environmentIntensity = 0.8;
  const hit = (p: number) => { strike(p); wobble = b.calm ? 0 : 1; };
  const off = tappable(canvas, cam, pot, hit);
  b.begin();
  return { hit, dispose() { off(); b.end(); } };
}
