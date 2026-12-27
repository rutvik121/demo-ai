import * as THREE from "three";
import { FCRoad, PLACES } from "./fcroad";
import { DISTANCE, Ride } from "./ride";
import { Sound } from "./sound";

const CSS = `
.fc{position:absolute;inset:0;overflow:hidden;background:#cbd2d6;color:#fff;font:600 16px/1.35 "Baloo 2",system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:none}
.fc canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.fc button{font:inherit;color:inherit;border:0;cursor:pointer}.fc button:focus-visible{outline:3px solid #ffd23c;outline-offset:3px}
.fc .hud{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .3s}.fc.on .hud{opacity:1}
.fc .place{position:absolute;left:24px;top:18px;font-weight:800;font-size:54px;line-height:1;text-shadow:0 2px 10px #0009}.fc .place small{font-size:22px;font-weight:700}
.fc .time{position:absolute;right:76px;top:24px;font-weight:700;font-size:26px;line-height:1.2;font-variant-numeric:tabular-nums;text-shadow:0 2px 8px #0009}
.fc .speed{position:absolute;right:26px;bottom:30px;text-align:right;font-weight:800;font-size:76px;line-height:.86;font-variant-numeric:tabular-nums;text-shadow:0 3px 14px #000a}.fc .speed small{display:block;font-size:18px;font-weight:600;line-height:1.5}
.fc .tea{position:absolute;right:26px;bottom:136px;width:168px}.fc .tea i{display:block;height:12px;border-radius:3px;background:#0007;overflow:hidden}.fc .tea b{display:block;height:100%;width:100%;background:#f0922b;transform-origin:0 0}.fc .tea span{font-size:15px;text-shadow:0 1px 6px #000c}
.fc .road{position:absolute;left:24px;bottom:34px;width:min(46vw,470px);height:44px}.fc .road u{position:absolute;left:0;right:0;bottom:0;height:10px;border-radius:2px;background:repeating-linear-gradient(90deg,#f0b41c 0 16px,#1b1b1a 16px 32px);box-shadow:0 1px 6px #0007}
.fc .road em{position:absolute;bottom:15px;transform:translateX(-50%);font-style:normal;font-size:14px;white-space:nowrap;text-shadow:0 1px 6px #000d}.fc .road em:first-of-type{transform:none}.fc .road em:last-of-type{transform:translateX(-100%)}
.fc .road i{position:absolute;bottom:-4px;width:7px;height:18px;margin-left:-3px;border-radius:2px;background:#fff;box-shadow:0 0 0 1.5px #0009}.fc .road i.me{width:12px;height:24px;bottom:-7px;margin-left:-6px;background:#e2231a;box-shadow:0 0 0 2.5px #fff}
.fc .say{position:absolute;left:0;right:0;top:25%;text-align:center;font-weight:800;font-size:clamp(30px,5vw,56px);line-height:1.1;text-shadow:0 3px 16px #000b;opacity:0;transition:opacity .18s}.fc .say.up{opacity:1}.fc .say.big{font-size:clamp(90px,17vw,190px);top:20%}
.fc .card{position:absolute;left:clamp(18px,5vw,72px);bottom:clamp(20px,7vh,72px);width:min(440px,calc(100% - 36px));background:#0f4f9f;border:3px solid #fff;outline:7px solid #0f4f9f;border-radius:6px;box-shadow:0 12px 40px #0007;padding:22px 26px 24px}.fc.on .card,.fc .card[hidden]{display:none}
.fc h1{margin:0;font-size:clamp(38px,6vw,56px);line-height:1;font-weight:800}.fc .card p{margin:8px 0 0;font-size:18px;font-weight:600}.fc .card .keys{font-size:15px;color:#dbe8f8;margin-top:12px}
.fc .go{margin-top:18px;min-height:52px;padding:6px 28px 2px;border-radius:4px;background:#ffcf24;color:#1a1a18!important;font-size:22px!important;font-weight:800!important}.fc .go:hover{background:#ffdc5c}.fc .go:disabled{background:#d7dee6;cursor:default}
.fc ol{list-style:none;margin:14px 0 0;padding:0;font-size:18px}.fc li{display:grid;grid-template-columns:28px 1fr auto;padding:4px 0 1px;border-top:1px solid #ffffff3d;font-variant-numeric:tabular-nums}.fc li.you{background:#ffcf24;color:#1a1a18;margin:0 -10px;padding-inline:10px;border-radius:3px;font-weight:800}
.fc .fps{position:absolute;left:24px;top:84px;padding:2px 8px;background:#000a;font-size:14px}.fc .fps[hidden]{display:none}.fc .road em:nth-of-type(2){transform:translateX(-72%)}.fc .road em:nth-of-type(3){transform:translateX(-22%)}.fc .snd{position:absolute;right:18px;top:18px;width:44px;height:44px;border-radius:4px;background:#0006;display:grid;place-items:center}.fc .snd svg{width:22px}
.fc .pads{position:absolute;inset:auto 0 0;display:none;justify-content:space-between;padding:0 14px 14px;pointer-events:none}.fc.touch.on .pads{display:flex}.fc .pads div{display:flex;gap:10px;align-items:flex-end}.fc .pads button{pointer-events:auto;width:72px;height:72px;border-radius:10px;background:#0006;border:2px solid #fff9;font-size:16px;font-weight:700}.fc .pads .b{background:#f0922bcc}.fc .pads svg{width:30px}
.fc.touch .speed{bottom:104px;font-size:54px}.fc.touch .tea{bottom:184px;width:120px}.fc.touch .road{bottom:104px;width:46vw}.fc.touch .road em{display:none}.fc.touch .road em.at{display:block;transform:none;left:0!important}
@media(max-width:700px){.fc .place{font-size:42px;left:16px}.fc .time{font-size:21px}.fc:not(.touch) .road em{display:none}.fc .card{padding:16px 18px 18px}}
@media(prefers-reduced-motion:reduce){.fc *{transition:none!important}}`;
const arrow = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`;

export function mountRide(root: HTMLElement, locate: (f: string) => string) {
  const touch = matchMedia("(pointer: coarse)").matches, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  root.innerHTML = `<style>${CSS}</style><div class="fc${touch ? " touch" : ""}"><canvas></canvas>
    <div class="hud"><div class="place"><span></span><small> of 5</small></div><div class="time">0:00.00</div>
      <div class="road"></div><div class="tea"><span>Cutting chai boost</span><i><b></b></i></div><div class="speed"><span>0</span><small>km/h</small></div></div>
    <div class="fps" hidden></div><div class="say" aria-live="polite"></div>
    <div class="card"><h1>FC Road</h1><p>Race ${Math.round(DISTANCE)} metres from Cafe Goodluck to the Fergusson College gate.</p><p class="keys">${touch ? "Hold left or right to steer. The bike rides on its own. Pick up chai for a boost." : "Arrow keys or WASD to ride. Space for a chai boost, H for the horn, M for sound."}</p><button class="go" disabled>Setting up the street</button></div>
    <div class="pads"><div><button data-k="left" aria-label="Left">${arrow("M15 5l-7 7 7 7")}</button><button data-k="right" aria-label="Right">${arrow("M9 5l7 7-7 7")}</button></div><div><button data-k="brake">Brake</button><button class="b" data-k="boost">Boost</button></div></div>
    <button class="snd" aria-label="Sound on or off"></button></div>`;
  const q = <T extends HTMLElement>(s: string) => root.querySelector(s) as T, box = q<HTMLDivElement>(".fc"), canvas = q<HTMLCanvasElement>("canvas"), card = q(".card"), say = q(".say"), go = q<HTMLButtonElement>(".go"), snd = q<HTMLButtonElement>(".snd"), fps = q(".fps");
  const sound = new Sound(); let ride: Ride | undefined, raf = 0, off = false, sayT = 0;
  const icon = () => (snd.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z" fill="currentColor"/>${sound.muted ? '<path d="M16 9.5l5 5m0-5l-5 5"/>' : '<path d="M15.5 9a4.2 4.2 0 010 6M18 6.5a8 8 0 010 11"/>'}</svg>`); icon();
  snd.onclick = () => { sound.mute(!sound.muted); icon(); snd.blur(); };
  const tell = (t: string, ms = 900, big = false) => { say.textContent = t; say.className = `say up${big ? " big" : ""}`; clearTimeout(sayT); sayT = window.setTimeout(() => say.classList.remove("up"), ms); };

  let r: THREE.WebGLRenderer;
  try { r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" }); } catch { go.textContent = "This browser can't show 3D"; return () => {}; }
  r.setPixelRatio(1); r.shadowMap.autoUpdate = false;
  const road = new FCRoad(r, touch ? 2048 : 4096);
  // Start sharp, then settle at whatever this machine can hold
  const dpr = Math.min(devicePixelRatio || 1, 1.5), steps = [{ s: dpr, samples: 4, ao: true, far: 260, near: 45, sh: 2 }, { s: Math.min(dpr, 1.1), samples: 4, ao: true, far: 240, near: 40, sh: 3 }, { s: 0.9, samples: 2, ao: true, far: 210, near: 32, sh: 4 }, { s: 0.75, samples: 2, ao: false, far: 180, near: 20, sh: 6 }, { s: 0.6, samples: 0, ao: false, far: 140, near: 8, sh: 10 }];
  let level = touch ? 2 : 0, W = 0, H = 0;
  const fit = () => { const g = steps[level]; W = Math.max(2, Math.round(box.clientWidth * g.s)); H = Math.max(2, Math.round(box.clientHeight * g.s)); r.setSize(W, H, false); Object.assign(road.detail, { ao: g.ao, samples: g.samples, far: g.far, near: g.near }); };
  const ro = new ResizeObserver(fit); ro.observe(box); fit();

  const track = q(".road"), pc = (z: number) => `${Math.max(0, Math.min(1, (1.5 - z) / DISTANCE)) * 100}%`;
  track.innerHTML = `<u></u>${([["Goodluck", 1.5], ["Wadeshwar", PLACES.wadeshwar], ["Roopali", PLACES.roopali], ["Vaishali", PLACES.vaishali], ["College", PLACES.gate + 11]] as [string, number][]).map(([n, z]) => `<em style="left:${pc(z)}">${n}</em>`).join("")}${"<i></i>".repeat(4)}<i class="me"></i>`;
  const marks = [...track.querySelectorAll<HTMLElement>("i")], names = [...track.querySelectorAll<HTMLElement>("em")], stops = [1.5, PLACES.wadeshwar, PLACES.roopali, PLACES.vaishali, PLACES.gate + 11];
  const spd = q(".speed span"), plc = q(".place span"), tm = q(".time"), tea = q(".tea b"); let passed = 0;

  const begin = () => { if (!ride) return; sound.start(); passed = 0; ride.start(); box.classList.add("on"); go.blur(); if (touch) ride.input.go = 1; };
  go.onclick = begin;
  const finish = () => {
    if (!ride || ride.phase !== "done") return; const me = ride, list = [{ n: "You", t: me.time, z: 0, you: true }, ...me.rivals.map((v) => ({ n: v.name, t: v.done, z: v.z, you: false }))].sort((a, b) => (a.t || 1e6 + a.z) - (b.t || 1e6 + b.z)), at = list.findIndex((v) => v.you) + 1;
    card.innerHTML = `<h1></h1><p></p><ol></ol><button class="go">Ride again</button>`; card.querySelector("h1")!.textContent = at === 1 ? "You won" : `You came ${["", "1st", "2nd", "3rd", "4th", "5th"][at]}`;
    card.querySelector("p")!.textContent = `Top speed ${Math.round(me.topSpeed * 3.6)} km/h. ${me.near} close ${me.near === 1 ? "pass" : "passes"}, ${me.hits} ${me.hits === 1 ? "knock" : "knocks"}.${me.best < me.time ? ` Your best is ${clock(me.best)}.` : ""}`;
    card.querySelector("ol")!.innerHTML = list.map((v, i) => `<li${v.you ? ' class="you"' : ""}><span>${i + 1}</span><span>${v.n}</span><span>${v.t ? clock(v.t) : "Still riding"}</span></li>`).join("");
    const b = card.querySelector("button")!; b.onclick = begin; box.classList.remove("on"); b.focus({ preventScroll: true });
  };

  const KEYS: Record<string, keyof Ride["input"]> = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "go", KeyW: "go", ArrowDown: "brake", KeyS: "brake", Space: "boost", ShiftLeft: "boost" };
  const key = (e: KeyboardEvent, on: number) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !ride) return; const k = KEYS[e.code], live = ride.phase === "race" || ride.phase === "count";
    if (k) { if (live) e.preventDefault(); if (live || !on) ride.input[k] = on; } else if (on && !e.repeat && e.code === "KeyF") fps.hidden = !fps.hidden; else if (on && !e.repeat && e.code === "KeyM") snd.click(); else if (on && !e.repeat && e.code === "KeyH" && live) sound.play("own");
  };
  const kd = (e: KeyboardEvent) => key(e, 1), ku = (e: KeyboardEvent) => key(e, 0), clear = () => { if (ride) Object.assign(ride.input, { left: 0, right: 0, go: touch ? 1 : 0, brake: 0, boost: 0 }); };
  const vis = () => { clear(); if (document.hidden) sound.quiet(); else if (ride && ride.phase !== "ready") sound.start(); };
  addEventListener("keydown", kd); addEventListener("keyup", ku); addEventListener("blur", clear); document.addEventListener("visibilitychange", vis);
  for (const b of root.querySelectorAll<HTMLButtonElement>(".pads button")) { const k = b.dataset.k as keyof Ride["input"], set = (v: number) => (e: PointerEvent) => { e.preventDefault(); if (v) b.setPointerCapture(e.pointerId); if (ride) ride.input[k] = v; }; b.onpointerdown = set(1); b.onpointerup = b.onpointercancel = set(0); b.oncontextmenu = (e) => e.preventDefault(); }

  let last = 0, frame = 0, slow = 0, quick = 0, settle = 0, avg = 16;
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop); if (!ride) return; const ms = now - last; last = now; const dt = Math.min(0.05, ms / 1000); ride.step(dt); if (calm) ride.shake = 0;
    if (frame++ % steps[level].sh === 0) r.shadowMap.needsUpdate = true; ride.paint(W, H);
    avg += (ms - avg) * 0.05; if (!fps.hidden && frame % 15 === 0) fps.textContent = `${Math.round(1000 / avg)} frames a second, quality ${5 - level} of 5`;
    // Judge speed over half-second runs, ignoring hiccups while things first load
    if (++settle > 40 && ms < 400) { if (ms > 23) slow++; else quick++; if (slow + quick >= 30) { if (slow > 17 && level < steps.length - 1) { level++; settle = 0; fit(); } slow = quick = 0; } }
    if (!box.classList.contains("on")) { if (ride.phase === "done") sound.set(ride.v, 19.4, false, false); return; }
    spd.textContent = String(Math.round(ride.v * 3.6)); plc.textContent = ["", "1st", "2nd", "3rd", "4th", "5th"][ride.place]; tm.textContent = clock(ride.time); tea.style.transform = `scaleX(${ride.fuel})`;
    ride.rivals.forEach((v, i) => (marks[i].style.left = pc(v.z))); marks[4].style.left = pc(ride.z);
    let at = 0; stops.forEach((z, i) => { if (ride!.z < z + 6) at = i; }); names.forEach((n, i) => n.classList.toggle("at", i === Math.min(4, at + 1)));
    if (at > passed && at < 4) { passed = at; tell(["", "Wadeshwar", "Roopali", "Vaishali"][at], 1300); }
    sound.set(ride.v, 19.4, !!ride.input.go, ride.boosting);
  };

  void Promise.all([document.fonts.load('800 88px "Baloo 2"', "A"), document.fonts.load('800 88px "Baloo 2"', "अ")]).catch(() => {}).then(() => road.load(locate)).then(() => {
    if (off) return; const me = (ride = new Ride(road));
    me.on = (w, pan) => { sound.play(w, pan); if (w === "beep") tell(String(3 - beeps++ % 3), 800, true); else if (w === "go") { beeps = 0; tell("चला!", 800, true); } else if (w === "near") tell("Close one!", 600); else if (w === "chai") tell("Cutting chai!", 800); else if (w === "hit") tell("Oye, bagh ki!", 900); else if (w === "done") setTimeout(finish, 1500); };
    me.step(0.016); r.shadowMap.needsUpdate = true; me.paint(W, H); go.disabled = false; go.textContent = "Start ride"; last = performance.now(); raf = requestAnimationFrame(loop); (window as unknown as { __ride?: Ride }).__ride = me;
  }).catch((e) => { console.error(e); go.textContent = "The street didn't load. Reload to try again"; });
  let beeps = 0;

  return () => { off = true; cancelAnimationFrame(raf); ro.disconnect(); removeEventListener("keydown", kd); removeEventListener("keyup", ku); removeEventListener("blur", clear); document.removeEventListener("visibilitychange", vis); sound.stop(); r.dispose(); root.innerHTML = ""; };
}
