import * as THREE from "three";
import type { FCRoad, Leg } from "./fcroad";
import { LEGS, Stretch } from "./stretch";
import { Ride } from "./ride";
import { drawMap } from "./map";
import { Sound } from "./sound";

const CSS = `
.fc{position:absolute;inset:0;overflow:hidden;background:#cbd2d6;color:#fff;font:600 16px/1.35 "Baloo 2",system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:none}
.fc canvas{position:absolute;inset:0;width:100%;height:100%;display:block}.fc>canvas{background:#000}
.fc button{font:inherit;color:inherit;border:0;cursor:pointer}.fc button:focus-visible{outline:3px solid #ffd23c;outline-offset:3px}
.fc .hud{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .3s}.fc.on .hud{opacity:1}
.fc .place{position:absolute;left:24px;top:18px;font-weight:800;font-size:54px;line-height:1;text-shadow:0 2px 10px #0009}.fc .place small{font-size:22px;font-weight:700}
.fc .time{position:absolute;right:76px;top:24px;font-weight:700;font-size:26px;line-height:1.2;font-variant-numeric:tabular-nums;text-shadow:0 2px 8px #0009}
.fc .speed{position:absolute;right:26px;bottom:30px;text-align:right;font-weight:800;font-size:76px;line-height:.86;font-variant-numeric:tabular-nums;text-shadow:0 3px 14px #000a}.fc .speed small{display:block;font-size:18px;font-weight:600;line-height:1.5}
.fc .tea{position:absolute;right:26px;bottom:136px;width:168px}.fc .tea i{display:block;height:12px;border-radius:3px;background:#0007;overflow:hidden}.fc .tea b{display:block;height:100%;width:100%;background:#f0922b;transform-origin:0 0}.fc .tea span{white-space:nowrap;font-size:15px;text-shadow:0 1px 6px #000c}
.fc .map{position:absolute;left:22px;bottom:22px;width:208px}.fc .map canvas{position:static;width:100%;height:auto;filter:drop-shadow(0 3px 10px #0008)}.fc .map span{position:absolute;left:216px;bottom:16px;white-space:nowrap;font-weight:800;font-size:22px;line-height:1.15;text-shadow:0 2px 8px #000c}.fc .map small{display:block;font-size:16px;font-weight:600}
.fc .say{position:absolute;left:0;right:0;top:25%;text-align:center;font-weight:800;font-size:clamp(30px,5vw,56px);line-height:1.1;text-shadow:0 3px 16px #000b;opacity:0;transition:opacity .18s}.fc .say.up{opacity:1}.fc .say.big{font-size:clamp(90px,17vw,190px);top:20%}
.fc .card{position:absolute;left:clamp(18px,5vw,72px);bottom:clamp(20px,7vh,72px);width:min(440px,calc(100% - 36px));background:#0f4f9f;border:3px solid #fff;outline:7px solid #0f4f9f;border-radius:6px;box-shadow:0 12px 40px #0007;padding:22px 26px 24px}.fc.on .card,.fc .card[hidden]{display:none}
.fc h1{margin:0;font-size:clamp(38px,6vw,56px);line-height:1;font-weight:800}.fc .card p{margin:8px 0 0;font-size:18px;font-weight:600}.fc .card .keys{font-size:15px;color:#dbe8f8;margin-top:12px}
.fc .go{margin-top:18px;min-height:52px;padding:6px 28px 2px;border-radius:4px;background:#ffcf24;color:#1a1a18!important;font-size:22px!important;font-weight:800!important}.fc .go:hover{background:#ffdc5c}.fc .go:disabled{background:#d7dee6;cursor:default}
.fc .pick{display:grid;gap:8px;margin-top:16px}.fc .pick button{display:flex;justify-content:space-between;gap:12px;align-items:baseline;min-height:48px;padding:9px 14px 5px;border-radius:4px;background:#0b3f80;text-align:left;font-size:18px;font-weight:700}.fc .pick button span{font-size:15px;font-weight:600;color:#dbe8f8;white-space:nowrap}.fc .pick button:hover{background:#0a3870}.fc .pick button[aria-pressed=true]{background:#fff;color:#0f4f9f}.fc .pick button[aria-pressed=true] span{color:#3d5f86}.fc .pick button:disabled{cursor:default}
.fc .more{margin:18px 0 0 10px;min-height:52px;padding:6px 18px 2px;border-radius:4px;background:#0b3f80;font-size:18px!important;font-weight:700!important}
.fc .mode{display:grid;grid-template-columns:1fr 1fr;margin-top:14px;border:2px solid #fff;border-radius:4px;overflow:hidden}.fc .mode button{min-height:44px;padding:6px 10px 2px;background:none;font-size:18px;font-weight:700}.fc .mode button[aria-pressed=true]{background:#ffcf24;color:#1a1a18}
.fc .roam{position:absolute;left:24px;top:18px;display:none;gap:10px;pointer-events:auto}.fc.free .roam{display:flex}.fc.free .place,.fc.free .time{display:none}.fc .roam button{min-height:44px;padding:5px 18px 1px;border-radius:4px;background:#0f4f9f;border:2px solid #fff;font-size:17px;font-weight:700}.fc .roam button:hover{background:#0b3f80}.fc .stack{display:grid;gap:8px;margin-top:16px}.fc .stack .go,.fc .stack .more{margin:0;width:100%}
.fc ol{list-style:none;margin:14px 0 0;padding:0;font-size:18px}.fc li{display:grid;grid-template-columns:28px 1fr auto;padding:4px 0 1px;border-top:1px solid #ffffff3d;font-variant-numeric:tabular-nums}.fc li.you{background:#ffcf24;color:#1a1a18;margin:0 -10px;padding-inline:10px;border-radius:3px;font-weight:800}
.fc .fps{position:absolute;left:24px;top:84px;padding:2px 8px;background:#000a;font-size:14px}.fc .fps[hidden]{display:none}.fc .snd{position:absolute;right:18px;top:18px;width:44px;height:44px;border-radius:4px;background:#0006;display:grid;place-items:center}.fc .snd svg{width:22px}
.fc .pads{position:absolute;inset:auto 0 0;display:none;justify-content:space-between;padding:0 14px 14px;pointer-events:none}.fc.touch.on .pads{display:flex}.fc .pads div{display:flex;gap:10px;align-items:flex-end}.fc .pads button{pointer-events:auto;width:72px;height:72px;border-radius:10px;background:#0006;border:2px solid #fff9;font-size:16px;font-weight:700}.fc .pads .b{background:#f0922bcc}.fc .pads svg{width:30px}
.fc.touch .speed{bottom:104px;font-size:54px}.fc.touch .tea{bottom:184px;width:120px}.fc.touch .map{width:118px;left:14px;bottom:auto;top:74px}.fc.touch .map span{left:124px;bottom:auto;top:8px;font-size:16px}.fc.touch .map small{font-size:14px}
@media(max-height:680px){.fc .card{bottom:18px;padding:12px 20px 14px;max-height:calc(100% - 32px);overflow:auto}.fc h1{font-size:34px}.fc .card p{font-size:16px;margin-top:6px}.fc .card .keys{font-size:14px;margin-top:8px}.fc .mode{margin-top:8px}.fc .mode button{min-height:38px}.fc .pick{gap:5px;margin-top:10px}.fc .pick button{min-height:38px;padding:5px 12px 2px;font-size:16px}.fc .go,.fc .more{margin-top:10px;min-height:44px}.fc ol{margin-top:8px;font-size:16px}.fc .stack{margin-top:10px}}
@media(max-height:420px){.fc .card{width:min(620px,calc(100% - 36px))}.fc .pick{grid-template-columns:1fr 1fr}.fc h1{font-size:28px}}
@media(max-width:700px){.fc .place{font-size:42px;left:16px}.fc .time{font-size:21px}.fc:not(.touch) .map{width:150px}.fc:not(.touch) .map span{left:156px;font-size:18px}.fc .card{padding:16px 18px 18px}}
@media(prefers-reduced-motion:reduce){.fc *{transition:none!important}}`;
const arrow = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`;

export function mountRide(root: HTMLElement, locate: (f: string) => string) {
  const touch = matchMedia("(pointer: coarse)").matches, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  root.innerHTML = `<style>${CSS}</style><div class="fc${touch ? " touch" : ""}"><canvas></canvas>
    <div class="hud"><div class="roam"><button data-r="turn">Turn back${touch ? "" : " (T)"}</button><button data-r="menu">Change road</button></div><div class="place"><span></span><small> of 5</small></div><div class="time">0:00.00</div>
      <div class="map"><canvas width="416" height="416"></canvas><span></span></div><div class="tea"><span>Cutting chai boost</span><i><b></b></i></div><div class="speed"><span>0</span><small>km/h</small></div></div>
    <div class="fps" hidden></div><div class="say" aria-live="polite"></div>
    <div class="card"><h1>Pune ride</h1><div class="mode"><button data-m="race">Race</button><button data-m="free">Free ride</button></div><p class="what"></p><div class="pick"></div><p class="keys">${touch ? "Hold left or right to steer. The bike rides on its own. Pick up chai for a boost." : "Arrow keys or WASD to ride. Space for a chai boost, H for the horn, M for sound, T to turn back on a free ride."}</p><button class="go" disabled>Setting up the street</button></div>
    <div class="pads"><div><button data-k="left" aria-label="Left">${arrow("M15 5l-7 7 7 7")}</button><button data-k="right" aria-label="Right">${arrow("M9 5l7 7-7 7")}</button></div><div><button data-k="brake">Brake</button><button class="b" data-k="boost">Boost</button></div></div>
    <button class="snd" aria-label="Sound on or off"></button></div>`;
  const q = <T extends HTMLElement>(s: string) => root.querySelector(s) as T, box = q<HTMLDivElement>(".fc"), canvas = q<HTMLCanvasElement>("canvas"), card = q(".card"), say = q(".say"), go = q<HTMLButtonElement>(".go"), snd = q<HTMLButtonElement>(".snd"), fps = q(".fps");
  const sound = new Sound(); let ride: Ride | undefined, raf = 0, off = false, sayT = 0;
  const icon = () => (snd.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z" fill="currentColor"/>${sound.muted ? '<path d="M16 9.5l5 5m0-5l-5 5"/>' : '<path d="M15.5 9a4.2 4.2 0 010 6M18 6.5a8 8 0 010 11"/>'}</svg>`); icon();
  snd.onclick = () => { sound.mute(!sound.muted); icon(); snd.blur(); };
  const tell = (t: string, ms = 900, big = false) => { say.textContent = t; say.className = `say up${big ? " big" : ""}`; clearTimeout(sayT); sayT = window.setTimeout(() => say.classList.remove("up"), ms); };

  let r: THREE.WebGLRenderer;
  try { r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }); } catch { go.textContent = "This browser can't show 3D"; return () => {}; }
  r.setPixelRatio(1); r.shadowMap.autoUpdate = false;
  // Built-in graphics go straight to the light way of drawing, so only one version has to be prepared
  const info = r.getContext().getExtension("WEBGL_debug_renderer_info"), chip = info ? String(r.getContext().getParameter(info.UNMASKED_RENDERER_WEBGL)) : "", modest = location.hash.includes("lite") || touch || (/Intel|Radeon(\(TM\))? Graphics|Mali|Adreno|PowerVR|SwiftShader|llvmpipe|Basic Render/i.test(chip) && !/Arc/i.test(chip));
  let free = location.hash.includes("free"), told = "", road!: FCRoad, leg: Leg = LEGS.find((l) => location.hash.includes(l.id)) ?? LEGS[0], turn = 0;
  // Start sharp, then settle at whatever this machine can hold
  const dpr = Math.min(devicePixelRatio || 1, 1.75), F = { ao: false, samples: 4, lite: true };
  const steps = [{ s: dpr, samples: 4, ao: true, lite: false, far: 260, near: 45 }, { s: Math.min(dpr, 1.2), samples: 4, ao: true, lite: false, far: 240, near: 40 }, { ...F, s: Math.min(dpr, 1.5), far: 220, near: 36 }, { ...F, s: Math.min(dpr, 1.2), far: 190, near: 28 }, { ...F, s: 1, far: 140, near: 18 }, { ...F, s: 0.8, far: 115, near: 12 }];
  // A steady 40 or so beats a blurry 60 on the last rungs
  const enough = () => (level === 4 ? 31 : level === 3 ? 25 : 15);
  let level = modest ? 3 : 1, cost = 0, W = 0, H = 0;
  const fit = () => { const g = steps[level]; W = Math.max(2, Math.round(box.clientWidth * g.s)); H = Math.max(2, Math.round(box.clientHeight * g.s)); r.setSize(W, H, false); if (road) Object.assign(road.detail, g); };
  const ro = new ResizeObserver(fit); ro.observe(box); fit();

  const map = q<HTMLCanvasElement>(".map canvas"), where = q(".map span");
  const spd = q(".speed span"), plc = q(".place span"), tm = q(".time"), tea = q(".tea b"); let passed = 0;

  const begin = (from: unknown = "start") => { if (!ride) return; sound.start(); passed = 0; told = ""; box.classList.toggle("free", free); if (free) { ride.roam(from === "finish" ? "finish" : "start"); if (free) tell(`${leg.from} to ${leg.to}`.replace("the ", ""), 1600); } else ride.start(); box.classList.add("on"); (document.activeElement as HTMLElement | null)?.blur(); if (touch) ride.input.go = 1; };
  const finish = () => {
    if (!ride || ride.phase !== "done") return; const me = ride, list = [{ n: "You", t: me.time, z: 0, you: true }, ...me.rivals.map((v) => ({ n: v.name, t: v.done, z: v.z, you: false }))].sort((a, b) => (a.t || 1e6 + a.z) - (b.t || 1e6 + b.z)), at = list.findIndex((v) => v.you) + 1;
    const other = LEGS.find((l) => l.id === (leg.id === "swargate" ? "shivajinagar" : "swargate"))!; card.innerHTML = `<h1></h1><p></p><ol></ol><button class="go">Ride again</button><button class="more"></button>`; const more = card.querySelector<HTMLButtonElement>(".more")!; more.textContent = leg.id === "swargate" ? "On to Shivajinagar" : "Start from Swargate"; more.onclick = () => { front(); choose(other); }; card.querySelector("h1")!.textContent = at === 1 ? "You won" : `You came ${["", "1st", "2nd", "3rd", "4th", "5th"][at]}`;
    card.querySelector("p")!.textContent = `Top speed ${Math.round(me.topSpeed * 3.6)} km/h. ${me.near} close ${me.near === 1 ? "pass" : "passes"}, ${me.hits} ${me.hits === 1 ? "knock" : "knocks"}.${me.best < me.time ? ` Your best is ${clock(me.best)}.` : ""}`;
    card.querySelector("ol")!.innerHTML = list.map((v, i) => `<li${v.you ? ' class="you"' : ""}><span>${i + 1}</span><span>${v.n}</span><span>${v.t ? clock(v.t) : "Still riding"}</span></li>`).join("");
    const b = card.querySelector<HTMLButtonElement>(".go")!; b.onclick = begin; box.classList.remove("on"); b.focus({ preventScroll: true });
  };

  const KEYS: Record<string, keyof Ride["input"]> = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "go", KeyW: "go", ArrowDown: "brake", KeyS: "brake", Space: "boost", ShiftLeft: "boost" };
  const key = (e: KeyboardEvent, on: number) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !ride) return; const k = KEYS[e.code], live = ride.phase === "race" || ride.phase === "count";
    if (k) { if (live) e.preventDefault(); if (live || !on) ride.input[k] = on; } else if (on && !e.repeat && e.code === "KeyF") fps.hidden = !fps.hidden; else if (on && !e.repeat && e.code === "KeyB" && !fps.hidden) bench(); else if (on && !e.repeat && e.code === "KeyM") snd.click(); else if (on && !e.repeat && e.code === "KeyT" && live && ride.free) ride.turnBack(); else if (on && !e.repeat && e.code === "KeyH" && live) sound.play("own");
  };
  const kd = (e: KeyboardEvent) => key(e, 1), ku = (e: KeyboardEvent) => key(e, 0), clear = () => { if (ride) Object.assign(ride.input, { left: 0, right: 0, go: touch ? 1 : 0, brake: 0, boost: 0 }); };
  const vis = () => { clear(); if (document.hidden) sound.quiet(); else if (ride && ride.phase !== "ready") sound.start(); };
  addEventListener("keydown", kd); addEventListener("keyup", ku); addEventListener("blur", clear); document.addEventListener("visibilitychange", vis);
  for (const b of root.querySelectorAll<HTMLButtonElement>(".pads button")) { const k = b.dataset.k as keyof Ride["input"], set = (v: number) => (e: PointerEvent) => { e.preventDefault(); if (v) b.setPointerCapture(e.pointerId); if (ride) ride.input[k] = v; }; b.onpointerdown = set(1); b.onpointerup = b.onpointercancel = set(0); b.oncontextmenu = (e) => e.preventDefault(); }

  // Time a few finished frames, so the first ride already runs at a level this machine can hold
  const px = new Uint8Array(4), gl = r.getContext(), timed = () => { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < 3; i++) ride!.paint(W, H); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return (performance.now() - t) / 3; };
  const trial = () => { timed(); cost = timed(); if (location.hash.includes("top") || location.hash.includes("lite")) { level = location.hash.includes("top") ? 0 : 3; fit(); return; } if (cost < 8.5) { if (modest) level = 2; else { level = 0; fit(); cost = timed(); if (cost > 14) level = 1; } } else while (cost > enough() && level < steps.length - 1) { level++; fit(); timed(); cost = timed(); } fit(); };
  // For tuning: time the picture with one thing left out at a time (press F, then B)
  const bench = () => {
    const ext = gl.getExtension("WEBGL_debug_renderer_info"), out: string[] = [`${ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "GPU"} ${W}x${H}`], one = () => { let t = 0; for (let k = 0; k < 2; k++) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const a = performance.now(); for (let i = 0; i < 4; i++) ride!.paint(W, H); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t = (performance.now() - a) / 4; } return t.toFixed(1); };
    const sort = (m: THREE.Mesh) => { const q = m.material as THREE.Material; return q.alphaTest > 0 ? "leaf" : m.geometry.attributes.part ? "bodies" : (m as THREE.InstancedMesh).isInstancedMesh ? "wood" : "static"; };
    out.push(`all ${one()}`);
    for (const k of ["leaf", "bodies", "wood", "static"]) { const hid: THREE.Mesh[] = []; road.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.layers.mask === 1 && sort(m) === k) { m.layers.set(3); hid.push(m); } }); out.push(`no ${k} ${one()}`); hid.forEach((m) => m.layers.set(0)); }
    if (road.bloom) { road.bloom.enabled = false; out.push(`no bloom ${one()}`); road.bloom.enabled = true; }
    const lv = level; for (let i = 0; i < steps.length; i++) { level = i; fit(); one(); out.push(`level ${6 - i} (${W}x${H}): ${one()}`); } level = lv; fit();
    const n = ride!.road.scene, c0 = performance.now(); for (let i = 0; i < 20; i++) ride!.step(0.001); out.push(`logic ${((performance.now() - c0) / 20).toFixed(2)}`, `objects ${n.children.length}`); fps.innerText = out.join("\n"); fps.dataset.keep = "1";
  };
  let last = 0, frame = 0, slow = 0, quick = 0, settle = 0, avg = 16;
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop); if (!ride) return; const ms = now - last; last = now; const dt = Math.min(0.05, ms / 1000); ride.step(dt); if (calm) ride.shake = 0;
    frame++; ride.paint(W, H);
    avg += (ms - avg) * 0.05; if (!fps.hidden && !fps.dataset.keep && frame % 15 === 0) fps.textContent = `${Math.round(1000 / avg)} frames a second. Quality ${6 - level} of 6, ${timed().toFixed(1)} ms a frame`;
    // Judge speed over half-second runs, ignoring hiccups while things first load
    if (++settle > 40 && ms < 400) { if (ms > (level >= 3 ? 35 : 21)) slow++; else quick++; if (slow + quick >= 30) { if (slow > 17 && level < steps.length - 1) { level++; settle = 0; fit(); } slow = quick = 0; } }
    if (!box.classList.contains("on")) { if (ride.phase === "done" || ride.free) sound.set(0, 19.4, false, false); return; }
    spd.textContent = String(Math.round(ride.v * 3.6)); plc.textContent = ["", "1st", "2nd", "3rd", "4th", "5th"][ride.place]; tm.textContent = clock(ride.time); tea.style.transform = `scaleX(${ride.fuel})`;
    if (frame % 2 === 0) { const n = drawMap(map, ride); where.innerHTML = `${n.name}<small>${n.metres} m</small>`; }
    if (ride.free) { const s = leg.spots.find(([, , z]) => Math.abs(z - ride!.rz) < 9); if (s && s[0] !== told) { told = s[0]; tell(s[0], 1300); } sound.set(ride.v, 19.4, !!ride.input.go, ride.boosting); return; }
    const sp = leg.spots; let at = 0; sp.forEach(([, , z], i) => { if (ride!.z < z + 8) at = i; });
    if (at > passed) { passed = at; if (at < sp.length - 1) tell(sp[at][0], 1300); }
    sound.set(ride.v, 19.4, !!ride.input.go, ride.boosting);
  };

  const km = (l: Leg) => { const d = l.start - l.finish; return d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`; };
  let busy = false; const first = card.innerHTML;
  /** Where the roads meet, so a free ride can carry on from one to the next. */
  const onward = (end: number): [Leg, "start" | "finish"] | null => { const by = (id: string) => LEGS.find((l) => l.id === id)!; if (leg.id === "swargate") return end > 0 ? [by("shivajinagar"), "start"] : [by("station"), "start"]; if (leg.id === "shivajinagar" || leg.id === "fc") return end > 0 ? (leg.id === "fc" ? [by("shivajinagar"), "start"] : null) : [by("swargate"), "finish"]; return end > 0 ? null : [by("swargate"), "start"]; };
  const reached = (end: number) => {
    const on = onward(end); card.innerHTML = `<h1></h1><p></p><div class="stack"></div>`; card.querySelector("h1")!.textContent = "End of the road"; card.querySelector("p")!.textContent = `You've reached ${end > 0 ? leg.to : leg.from}.`; const st = card.querySelector(".stack")!;
    const put = (t: string, c: string, f: () => void) => { const b = document.createElement("button"); b.className = c; b.textContent = t; b.onclick = f; st.append(b); return b; }; let first_: HTMLButtonElement | undefined;
    if (on) first_ = put(`Ride on ${on[1] === "finish" ? `to ${on[0].from}` : `to ${on[0].to.replace("the ", "").replace("Sancheti Chowk, ", "")}`}`, "go", () => { front(); choose(on[0], on[1]); });
    const b = put("Turn back", on ? "more" : "go", () => { if (!ride) return; ride.turnBack(); box.classList.add("on"); b.blur(); if (touch) ride.input.go = 1; }); put("Choose another road", "more", () => front()); box.classList.remove("on"); (first_ ?? b).focus({ preventScroll: true });
  };
  for (const b of root.querySelectorAll<HTMLButtonElement>(".roam button")) b.onclick = () => { b.blur(); if (b.dataset.r === "turn") ride?.turnBack(); else front(); };
  /** The opening card, with the rides to pick from. */
  const front = () => {
    if (ride) { ride.input.go = 0; if (ride.free) ride.v = 0; } card.innerHTML = first; const list = q(".pick"); list.innerHTML = LEGS.map((l) => `<button data-leg="${l.id}">${l.title}<span>${km(l)}</span></button>`).join(""); for (const b of list.querySelectorAll("button")) b.onclick = () => { const l = LEGS.find((x) => x.id === b.dataset.leg)!; if (l !== leg) choose(l); };
    for (const b of card.querySelectorAll<HTMLButtonElement>(".mode button")) b.onclick = () => { free = b.dataset.m === "free"; mark(); }; mark();
    box.classList.remove("on");
  };
  const mark = () => { for (const b of card.querySelectorAll<HTMLButtonElement>(".pick button")) { b.setAttribute("aria-pressed", String(b.dataset.leg === leg.id)); b.disabled = busy; } q(".what").textContent = free ? `Ride ${leg.from} to ${leg.to} at your own pace. Turn back any time, and carry on where the roads meet.` : `Race from ${leg.from} to ${leg.to}.`; for (const b of card.querySelectorAll<HTMLButtonElement>(".mode button")) b.setAttribute("aria-pressed", String((b.dataset.m === "free") === free)); const g = q<HTMLButtonElement>(".go"); g.disabled = busy; g.onclick = begin; g.onclick = () => begin(); g.textContent = busy ? "Setting up the street" : free ? "Start free ride" : "Start race"; };
  let fonts: Promise<unknown> | undefined;
  const choose = (l: Leg, straight?: "start" | "finish") => {
    const mine = ++turn; leg = l; busy = true; mark(); cancelAnimationFrame(raf); ride = undefined;
    fonts ??= Promise.all([document.fonts.load('800 88px "Baloo 2"', "A"), document.fonts.load('800 88px "Baloo 2"', "अ")]).catch(() => {});
    // A breath first, so the button can say what's happening before the heavy work starts
    void fonts.then(() => new Promise((f) => setTimeout(f, 60))).then(() => { road?.dispose(); road = new Stretch(r, Math.min(touch ? 8192 : 16384, r.capabilities.maxTextureSize), modest, l); level = modest ? 3 : 1; fit(); return road.load(locate); }).then(() => {
      if (off || mine !== turn) return; const me = (ride = new Ride(road));
      me.on = (w, pan) => { sound.play(w, pan); if (w === "beep") tell(String(3 - beeps++ % 3), 800, true); else if (w === "go") { beeps = 0; tell("चला!", 800, true); } else if (w === "near") tell("Close one!", 600); else if (w === "chai") tell("Cutting chai!", 800); else if (w === "hit") tell("Oye, bagh ki!", 900); else if (w === "done") setTimeout(finish, 1500); else if (w === "end") reached(pan ?? 1); };
      me.step(0.016); road.bake(); me.paint(W, H); trial(); busy = false; mark(); if (straight && free) begin(straight); last = performance.now(); raf = requestAnimationFrame(loop); (window as unknown as { __ride?: Ride }).__ride = me;
    }).catch((e) => { console.error(e); q(".go").textContent = "The street didn't load. Reload to try again"; });
  };
  front(); choose(leg);
  let beeps = 0;

  return () => { off = true; cancelAnimationFrame(raf); ro.disconnect(); removeEventListener("keydown", kd); removeEventListener("keyup", ku); removeEventListener("blur", clear); document.removeEventListener("visibilitychange", vis); sound.stop(); r.dispose(); root.innerHTML = ""; };
}
