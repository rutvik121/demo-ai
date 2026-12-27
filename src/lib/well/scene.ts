import * as THREE from "three";
import type { Head } from "./tracker";

// World units are centimetres. The screen is the plane z = 0, the well drops away
// behind it, and the camera sits exactly where the viewer's eye is.

const TIERS = 9;
const STEPS = 6;
const CM_PER_PX = 0.0212;
const DEEP = new THREE.Color("#0a3234");
const LAMPS = 9;

const NOISE = /* glsl */ `
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return n3(p)*.5+n3(p*2.1)*.27+n3(p*4.3)*.15+n3(p*9.)*.08;}`;

const rand = (seed: number) => {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

function sandstone(depth: number, tier: number, tint: number) {
  const m = new THREE.MeshStandardMaterial({ color: "#c98a52", roughness: 0.94 });
  m.shadowSide = THREE.DoubleSide;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vW; varying vec3 vN2;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 wp = vec4(transformed, 1.0); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
        #endif
        vW = (modelMatrix * wp).xyz; vN2 = normalize(mat3(modelMatrix) * wn);`,
      );
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vW; varying vec3 vN2;\n${NOISE}`)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float d = clamp(-vW.z / ${depth.toFixed(2)}, 0., 1.);
        float grain = fbm(vW * 1.7);
        float fine = n3(vW * 14.);
        float strata = n3(vW * .33 + 7.);
        vec3 warm = mix(vec3(.70,.36,.19), vec3(.86,.56,.33), grain * 1.2);
        warm = mix(warm, vec3(.62,.30,.20), smoothstep(.45,.8,strata) * .6);
        warm = mix(warm, vec3(.20,.30,.22), smoothstep(.55,1.,d) * smoothstep(.35,.6,grain));
        diffuseColor.rgb = warm * (.8 + .3 * fine) * ${tint.toFixed(2)};
        // Masonry joints on the walls
        float side = abs(vN2.x) > .5 ? vW.y : vW.x;
        float inWall = 1. - smoothstep(.3,.6,abs(vN2.z));
        float row = vW.z / ${(tier / 3).toFixed(3)};
        float jr = smoothstep(.035,.0,abs(fract(row + .5) - .5));
        float col = side / 1.5 + .5 * mod(floor(row),2.);
        float jc = smoothstep(.045,.0,abs(fract(col + .5) - .5));
        diffuseColor.rgb *= mix(1., .74 + .5 * h3(vec3(floor(row), floor(col), floor(vN2.x * 2. + 9.))), inWall);
        diffuseColor.rgb *= 1. - .38 * inWall * max(jr, jc);
        // Contact shade where each tier meets its ledge
        float t = fract(-vW.z / ${tier.toFixed(3)});
        diffuseColor.rgb *= 1. - .5 * inWall * smoothstep(.55,1.,t);`,
      );
  };
  return m;
}

export class Well {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera();
  private world = new THREE.Group();
  private hw = 15;
  private hh = 8;
  private depth = 80;
  private time = 0;
  private waterU = {
    uT: { value: 0 },
    uEye: { value: new THREE.Vector3(0, 0, 55) },
    uHalf: { value: new THREE.Vector2() },
    uPool: { value: new THREE.Vector2() },
    uDepth: { value: 80 },
    uLamps: { value: Array.from({ length: LAMPS }, () => new THREE.Vector2()) },
  };
  private flames?: THREE.InstancedMesh;
  private bowls?: THREE.InstancedMesh;
  private petals?: THREE.InstancedMesh;
  private birds: { g: THREE.Group; l: THREE.Mesh; r: THREE.Mesh; seed: number }[] = [];
  private dummy = new THREE.Object3D();
  private flameMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uT: this.waterU.uT },
    vertexShader: `varying vec2 v; varying float s; void main(){ v=uv*2.-1.; s=float(gl_InstanceID);
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uT; varying vec2 v; varying float s; void main(){
      float r=length(v); float f=.86+.14*sin(uT*9.+s*4.)*sin(uT*5.3+s);
      float core=smoothstep(.16,.02,r), halo=pow(max(0.,1.-r),3.);
      gl_FragColor=vec4((vec3(1.,.86,.5)*core*1.8+vec3(1.,.42,.1)*halo*.75)*f,1.);}`,
  });

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.setClearColor(DEEP);
    this.scene.add(this.world);
    this.makeBirds();
  }

  resize(w: number, h: number) {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(w, h, false);
    // Small screens keep a workable size so the head movement still reads.
    const k = CM_PER_PX * Math.max(1, 520 / Math.min(w, h));
    this.hw = (w * k) / 2;
    this.hh = (h * k) / 2;
    this.build();
  }

  private build() {
    this.world.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        if (o.material !== this.flameMat) (o.material as THREE.Material).dispose();
      }
      if (o instanceof THREE.Light) o.dispose();
    });
    this.world.clear();
    const { hw, hh } = this;
    const small = Math.min(hw, hh);
    const depth = (this.depth = small * 8.5);
    const dz = depth / TIERS;
    const inset = (small * 0.46) / TIERS;
    this.scene.fog = new THREE.Fog(DEEP, 55 + depth * 0.1, 55 + depth * 1.25);
    const stone = sandstone(depth, dz, 0.62);
    const cut = sandstone(depth, dz, 1.12);

    const planes: THREE.BufferGeometry[] = [];
    const steps: THREE.Matrix4[] = [];
    const niches: { m: THREE.Matrix4; lit: boolean }[] = [];
    // Each side: outward axis and the wall's running axis.
    const sides = [
      { nx: 0, ny: 1 },
      { nx: 0, ny: -1 },
      { nx: 1, ny: 0 },
      { nx: -1, ny: 0 },
    ];
    for (let i = 0; i < TIERS; i++) {
      const W = hw - i * inset;
      const H = hh - i * inset;
      const top = -i * dz;
      const bottom = top - dz;
      for (const [si, { nx, ny }] of sides.entries()) {
        const dist = nx ? W : H;
        const run = nx ? H : W;
        const basis = new THREE.Matrix4().makeBasis(
          new THREE.Vector3(ny, -nx, 0), // along the wall
          new THREE.Vector3(0, 0, 1), // up, towards the viewer
          new THREE.Vector3(-nx, -ny, 0), // into the well
        );
        const at = (along: number, up: number, into: number, m = new THREE.Matrix4()) =>
          m.copy(basis).setPosition(nx * (dist - into) + ny * along, ny * (dist - into) - nx * along, up);
        planes.push(new THREE.PlaneGeometry(run * 2, dz).applyMatrix4(at(0, (top + bottom) / 2, 0)));
        // Ledge at the foot of the wall
        const ledge = new THREE.PlaneGeometry(run * 2, inset);
        ledge.rotateX(-Math.PI / 2);
        planes.push(ledge.applyMatrix4(at(0, bottom, inset / 2)));

        const count = Math.max(2, Math.round((run * 2) / (small * 0.62)));
        const unit = (run * 2 - inset * 2) / count;
        const sh = dz / (STEPS + 1);
        const deep = inset * 0.86;
        for (let u = 0; u < count; u++) {
          const c = -run + inset + unit * (u + 0.5);
          for (let k = 0; k < STEPS; k++) {
            const width = unit * 0.97 * (1 - k / STEPS);
            const m = at(c, bottom + sh * (k + 0.5), deep / 2);
            steps.push(m.multiply(new THREE.Matrix4().makeScale(width, sh, deep)));
          }
          const seed = i * 91 + si * 17 + u;
          const n = at(c, bottom, deep + 0.015);
          niches.push({
            m: n.multiply(new THREE.Matrix4().makeScale(unit * 0.17, dz * 0.42, 1)),
            lit: i > 1 && rand(seed) > 0.72,
          });
        }
      }
    }
    for (const g of planes) {
      const mesh = new THREE.Mesh(g, stone);
      mesh.castShadow = mesh.receiveShadow = true;
      this.world.add(mesh);
    }
    const stairs = new THREE.InstancedMesh(new THREE.BoxGeometry(), cut, steps.length);
    steps.forEach((m, i) => stairs.setMatrixAt(i, m));
    stairs.castShadow = stairs.receiveShadow = true;
    stairs.frustumCulled = false;
    this.world.add(stairs);

    const arch = new THREE.Shape();
    arch.moveTo(-0.5, 0);
    arch.lineTo(-0.5, 0.55);
    arch.quadraticCurveTo(-0.45, 0.85, 0, 1);
    arch.quadraticCurveTo(0.45, 0.85, 0.5, 0.55);
    arch.lineTo(0.5, 0);
    const doors = new THREE.InstancedMesh(
      new THREE.ShapeGeometry(arch),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false }),
      niches.length,
    );
    niches.forEach(({ m, lit }, i) => {
      doors.setMatrixAt(i, m);
      doors.setColorAt(i, new THREE.Color(lit ? "#ff7a1c" : "#140b09").multiplyScalar(lit ? 1.7 : 1));
    });
    doors.frustumCulled = false;
    this.world.add(doors);

    this.addLight(depth);
    this.addWater(hw - TIERS * inset, hh - TIERS * inset, depth, small);
    this.addPetals();
    this.renderer.shadowMap.needsUpdate = true;
  }

  private addLight(depth: number) {
    const { hw, hh } = this;
    const sun = new THREE.DirectionalLight("#ffd2a0", 6.2);
    const toSun = new THREE.Vector3(-0.2, 0.27, 1).normalize();
    const aim = new THREE.Vector3(0, 0, -depth / 2);
    sun.position.copy(aim).addScaledVector(toSun, depth);
    sun.target.position.copy(aim);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const r = Math.max(hw, hh) + depth * 0.2;
    Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: depth * 2 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    this.world.add(sun, sun.target);
    const sky = new THREE.HemisphereLight("#8fc4d6", "#7a5a4a", 1.5);
    sky.position.set(0.1, 0.15, 1); // the open sky is towards the viewer
    this.world.add(sky);
    const glow = new THREE.PointLight("#ff8a3a", depth * 5, depth * 0.7, 1.6);
    glow.position.set(0, 0, -depth + depth * 0.09);
    this.world.add(glow);
  }

  private addWater(pw: number, ph: number, depth: number, small: number) {
    const u = this.waterU;
    u.uHalf.value.set(this.hw, this.hh);
    u.uPool.value.set(pw, ph);
    u.uDepth.value = depth;
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(pw * 2, ph * 2),
      new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: `varying vec3 vW; void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
        fragmentShader: /* glsl */ `
        uniform float uT,uDepth; uniform vec3 uEye; uniform vec2 uHalf,uPool; uniform vec2 uLamps[${LAMPS}];
        varying vec3 vW; ${NOISE}
        float hgt(vec2 p){
          float h=n3(vec3(p*1.1,uT*.35))*.6+n3(vec3(p*2.7+4.,uT*.6))*.25;
          for(int i=0;i<3;i++){ // rings from falling drops
            float k=float(i), c=uT*.32+k*.37, id=floor(c), a=fract(c);
            vec2 o=(vec2(h3(vec3(id,k,1.)),h3(vec3(id,k,7.)))*2.-1.)*uPool*.8;
            float r=length(p-o); h+=sin((r-a*uPool.y*2.4)*7.)*exp(-abs(r-a*uPool.y*2.4)*2.2)*(1.-a)*.35;
          } return h; }
        void main(){
          vec2 p=vW.xy; float e=.05;
          float h=hgt(p); vec2 g=vec2(hgt(p+vec2(e,0.))-h,hgt(p+vec2(0.,e))-h)/e;
          vec3 n=normalize(vec3(-g*.007,1.));
          vec3 r=reflect(normalize(vW-uEye),n);
          // Where the reflected ray leaves the mouth of the well
          vec2 m=p+r.xy/r.z*uDepth;
          vec2 q=abs(m)/uHalf; float open=1.-smoothstep(.93,1.,max(q.x,q.y));
          float cl=smoothstep(.42,.75,fbm(vec3(m*.13+uT*.03,2.)));
          vec3 sky=mix(vec3(.16,.42,.56),vec3(.98,.80,.58),cl*.8);
          vec3 wall=vec3(.20,.10,.055)*(.75+.35*smoothstep(.35,.65,abs(fract(max(q.x,q.y)*2.)-.5)*2.));
          vec3 col=mix(wall,sky,open);
          // The viewer, leaning over the edge
          vec2 v=p+r.xy/r.z*(uDepth+uEye.z)-uEye.xy;
          float head=length(v/vec2(7.4,9.8)), sh=length((v-vec2(0.,-27.))/vec2(23.,15.5));
          float me=1.-smoothstep(.93,1.05,min(head,sh));
          col=mix(col,vec3(.012,.035,.04),me*.93);
          col=mix(vec3(.01,.07,.07),col,.86);
          for(int i=0;i<${LAMPS};i++){ vec2 d=p-uLamps[i]-g*.12; float a=length(d);
            col+=vec3(1.,.45,.12)*(.05/(a*a*2.2+.06)+.10*exp(-a*1.3)); }
          vec2 b=uPool-abs(p); col*=smoothstep(-.1,.7,min(b.x,b.y))*.6+.4;
          gl_FragColor=vec4(col,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      }),
    );
    water.position.z = -depth + 0.05;
    this.world.add(water);

    const profile = [[0, 0], [0.5, 0.05], [0.85, 0.3], [1, 0.6], [0.88, 0.56], [0, 0.3]].map(([x, y]) => new THREE.Vector2(x, y));
    const bowl = new THREE.LatheGeometry(profile, 16).rotateX(Math.PI / 2);
    const s = small * 0.032;
    this.bowls = new THREE.InstancedMesh(bowl.scale(s, s, s), new THREE.MeshStandardMaterial({ color: "#b4552b", emissive: "#5a1e08", roughness: 0.8, side: THREE.DoubleSide }), LAMPS);
    this.flames = new THREE.InstancedMesh(new THREE.PlaneGeometry(small * 0.34, small * 0.34), this.flameMat, LAMPS);
    this.bowls.frustumCulled = this.flames.frustumCulled = false;
    this.world.add(this.bowls, this.flames);
  }

  private addPetals() {
    const g = new THREE.PlaneGeometry(0.34, 0.5, 2, 3);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * (1 - Math.abs(p.getY(i)) * 1.1);
      p.setX(i, x);
      p.setZ(i, x * x * 2.4 + p.getY(i) ** 2 * 0.7);
    }
    g.computeVertexNormals();
    this.petals = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7, emissive: "#6b2400", emissiveIntensity: 0.5 }), 80);
    const tones = ["#ff9d0a", "#ffb928", "#f2650c"];
    for (let i = 0; i < 80; i++) this.petals.setColorAt(i, new THREE.Color(tones[i % 3]));
    this.petals.frustumCulled = false;
    this.world.add(this.petals);
  }

  private makeBirds() {
    const green = new THREE.MeshStandardMaterial({ color: "#4fbf3a", emissive: "#0f3d10", roughness: 0.7, side: THREE.DoubleSide });
    const wingMat = new THREE.MeshStandardMaterial({ color: "#2f9a3c", emissive: "#0b3012", roughness: 0.7, side: THREE.DoubleSide });
    const red = new THREE.MeshStandardMaterial({ color: "#d92d20", roughness: 0.5 });
    const body = new THREE.SphereGeometry(0.22, 12, 8).scale(1, 0.9, 2.7);
    const tail = new THREE.ConeGeometry(0.16, 1.7, 5).scale(1, 1, 0.3).rotateX(-Math.PI / 2).translate(0, 0, -1.25);
    const beak = new THREE.ConeGeometry(0.09, 0.22, 6).rotateX(Math.PI / 2).translate(0, -0.02, 0.66);
    const wing = (d: number) => {
      const g = new THREE.BufferGeometry();
      // Root, elbow and swept tip
      const v = [0, 0, 0.35, d * 0.75, 0.03, 0.42, 0, 0, -0.3, d * 0.75, 0.03, 0.42, d * 0.8, 0, -0.32, 0, 0, -0.3, d * 0.75, 0.03, 0.42, d * 1.75, 0, -0.35, d * 0.8, 0, -0.32];
      g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
      g.computeVertexNormals();
      return g;
    };
    for (let i = 0; i < 7; i++) {
      const g = new THREE.Group();
      const l = new THREE.Mesh(wing(-1), wingMat);
      const r = new THREE.Mesh(wing(1), wingMat);
      g.add(new THREE.Mesh(body, green), new THREE.Mesh(tail, green), new THREE.Mesh(beak, red), l, r);
      g.visible = false;
      this.scene.add(g);
      this.birds.push({ g, l, r, seed: i });
    }
  }

  private birdAt(t: number, seed: number, out: THREE.Vector3) {
    // From the water, up past the glass and out by the viewer's shoulder.
    const p = t * t * 0.35 + t * 0.65;
    const z = -this.depth * 0.95 + p * (this.depth * 0.95 + 34);
    const near = THREE.MathUtils.smoothstep(z, -this.depth * 0.45, 30);
    const a = seed * 0.9 + t * (4.2 + rand(seed) * 1.2);
    const rad = Math.min(this.hw, this.hh) * (0.25 + 0.12 * rand(seed + 3)) + near * near * 15;
    return out.set(Math.cos(a) * rad * 1.15, Math.sin(a) * rad, z);
  }

  private animate() {
    const { time: t, dummy: o, depth } = this;
    const pool = this.waterU.uPool.value;
    for (let i = 0; i < LAMPS; i++) {
      const a = i * 2.4 + t * 0.035;
      const r = 0.42 + 0.5 * rand(i + 5);
      const x = Math.cos(a) * r * pool.x * 0.9 + Math.sin(t * 0.3 + i) * 0.08;
      const y = Math.sin(a) * r * pool.y * 0.9 + Math.cos(t * 0.26 + i) * 0.08;
      this.waterU.uLamps.value[i].set(x, y);
      o.position.set(x, y, -depth + 0.1);
      o.rotation.set(Math.sin(t + i) * 0.08, Math.cos(t * 0.8 + i) * 0.08, 0);
      o.scale.setScalar(1);
      o.updateMatrix();
      this.bowls!.setMatrixAt(i, o.matrix);
      o.position.z += 0.4;
      o.rotation.set(0, 0, 0);
      o.updateMatrix();
      this.flames!.setMatrixAt(i, o.matrix);
    }
    const span = depth + 22;
    for (let i = 0; i < 80; i++) {
      const f = (rand(i) + t * (0.028 + 0.014 * rand(i + 40))) % 1;
      const z = 22 - f * span;
      const a = rand(i + 9) * 6.28 + t * 0.12;
      const r = Math.sqrt(rand(i + 77)) * (z > 0 ? 1.1 : 1 - 0.4 * (-z / depth));
      o.position.set(Math.cos(a) * r * this.hw * 0.85 + Math.sin(t + i) * 0.5, Math.sin(a) * r * this.hh * 0.85 + Math.cos(t * 0.8 + i) * 0.4, z);
      o.rotation.set(t * (0.6 + rand(i)) + i, t * 0.7 + i * 2, i);
      o.scale.setScalar(Math.min(1, f * 12, (1 - f) * 25));
      o.updateMatrix();
      this.petals!.setMatrixAt(i, o.matrix);
    }
    this.bowls!.instanceMatrix.needsUpdate = true;
    this.flames!.instanceMatrix.needsUpdate = true;
    this.petals!.instanceMatrix.needsUpdate = true;

    const ahead = new THREE.Vector3();
    for (const b of this.birds) {
      const life = (((t + 13 - b.seed * 0.33) % 17) / 6.5);
      b.g.visible = life > 0 && life < 1 && t > b.seed * 0.33;
      if (!b.g.visible) continue;
      this.birdAt(life, b.seed, b.g.position);
      this.birdAt(life + 0.01, b.seed, ahead);
      b.g.up.set(0, 1, 0.001);
      b.g.lookAt(ahead);
      const flap = Math.sin(t * 19 + b.seed * 2) * 0.75;
      b.l.rotation.z = -flap;
      b.r.rotation.z = flap;
    }
  }

  /** Draw what an eye at `head` sees through a screen-sized hole. */
  render(head: Head, dt: number) {
    if (!this.petals) return; // not sized yet
    this.time += dt;
    this.waterU.uT.value = this.time;
    const e = this.waterU.uEye.value.set(head.x, head.y, head.z);
    this.animate();
    const c = this.camera;
    c.position.copy(e);
    c.updateMatrixWorld();
    const near = 1.5;
    const k = near / e.z;
    c.projectionMatrix.makePerspective((-this.hw - e.x) * k, (this.hw - e.x) * k, (this.hh - e.y) * k, (-this.hh - e.y) * k, near, 400);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    this.renderer.render(this.scene, c);
  }

  dispose() {
    this.renderer.dispose();
  }
}
