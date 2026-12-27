import { VideoTexture } from "three";
import { Well } from "./scene";
import { HeadTracker, REST, type Head } from "./tracker";

const CSS = `
.well{position:fixed;inset:0;background:#2a1c12;color:#fff3e0;overflow:hidden;font:500 16px/1.45 var(--font-geist-sans,system-ui),sans-serif;touch-action:none}
.well canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.well-intro{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;text-align:center;padding:24px;transition:opacity .7s,visibility .7s;background:radial-gradient(closest-side,rgb(24 14 8/.80),rgb(24 14 8/.42) 70%,transparent)}
.well-intro[data-off]{opacity:0;visibility:hidden}
.well h1{font:400 clamp(56px,11vw,132px)/.95 "Rozha One",serif;margin:0 0 16px;letter-spacing:-.01em;color:#fff3e0;text-shadow:0 2px 30px rgb(20 10 4/.6)}
.well p{margin:0 0 28px;max-width:34ch;text-wrap:balance;font-size:18px}
.well button{font:inherit;color:inherit;cursor:pointer;min-height:44px;border-radius:6px;border:0;background:none;padding:0 14px}
.well button:focus-visible{outline:2px solid #ffcf7a;outline-offset:3px}
.well .go{background:#ffb928;color:#2b1002;padding:0 24px;min-height:52px;font-weight:600;font-size:17px}
.well .go:hover{background:#ffcf7a}.well .go:disabled{opacity:.7;cursor:progress}
.well .alt{margin-top:8px;text-decoration:underline;text-underline-offset:4px}
.well small{display:block;margin-top:22px;font-size:14px;opacity:.85;max-width:40ch}
.well-bar{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 14px;font-size:14px;text-shadow:0 1px 6px #000;transition:opacity .5s}
.well-bar[data-off]{opacity:0;visibility:hidden}.well-bar[data-quiet]:not(:focus-within){opacity:0}
@media (prefers-reduced-motion:reduce){.well *{transition:none!important}}`;

const HTML = `
<canvas aria-label="A sandstone stepwell seen through a stone window. Steps zigzag up the far wall, and lamps and marigolds float on the water."></canvas>
<div class="well-bar" data-off><span role="status"></span><span><button class="recentre">Recentre</button><button class="exit">Stop</button></span></div>
<div class="well-intro"><h1>Baori</h1>
<p>Your screen is a window onto a stepwell. Move your head to look around, and look down to see yourself in the water.</p>
<button class="go">Use my camera</button><button class="alt">Use the mouse instead</button>
<small>The camera only finds where your head is. The video stays in this tab and is never sent or saved.</small></div>`;

export function mountWell(root: HTMLElement, locate: (file: string) => string, camera = true) {
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.append(style);
  root.classList.add("well");
  root.innerHTML = HTML;
  const $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const [intro, bar, status, go] = [$(".well-intro"), $(".well-bar"), $("[role=status]"), $<HTMLButtonElement>(".go")];

  const ready = camera ? "Use my camera" : "Look around";
  if (!camera) {
    // For hosts that block the webcam
    $("p").textContent = "Your screen is a window onto a stepwell. Move the mouse to look around.";
    $("small").textContent = "Scroll to lean in. This page can't use a camera, so it follows your pointer.";
    $(".alt").remove();
  }

  let well: Well;
  try {
    well = new Well($<HTMLCanvasElement>("canvas"));
  } catch {
    $("p").textContent = "This browser can't draw 3D graphics. Try Chrome with hardware acceleration on.";
    go.remove();
    root.querySelector(".alt")?.remove();
    return () => {};
  }

  go.disabled = true;
  go.textContent = "Opening the window";
  well.load(locate).then(
    () => {
      go.disabled = false;
      go.textContent = ready;
    },
    (err) => {
      console.error(err);
      go.textContent = "The scene did not load. Refresh to try again.";
    },
  );

  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let tracker: HeadTracker | undefined;
  let mode: "intro" | "camera" | "mouse" = "intro";
  const pointer = { x: 0, y: 0 };
  let zoom = 0;
  const eye: Head = { ...REST };
  let frame = 0;
  let last = performance.now();
  let quiet = 0;

  const say = (t: string) => {
    if (status.textContent !== t) status.textContent = t;
  };
  const wake = () => {
    delete bar.dataset.quiet;
    clearTimeout(quiet);
    quiet = window.setTimeout(() => (bar.dataset.quiet = ""), 3500);
  };
  const enter = (m: "camera" | "mouse") => {
    mode = m;
    intro.dataset.off = "";
    delete bar.dataset.off;
    $(".recentre").hidden = m === "mouse";
    say(m === "mouse" ? "Move the mouse to look around. Scroll to lean in." : "Sit still for a second");
    wake();
  };
  const leave = () => {
    tracker?.stop();
    tracker = undefined;
    well.setViewer(null);
    mode = "intro";
    bar.dataset.off = "";
    delete intro.dataset.off;
  };

  go.onclick = async () => {
    if (!camera) return enter("mouse");
    go.disabled = true;
    go.textContent = "Starting the camera";
    const t = new HeadTracker(locate);
    try {
      await t.start();
      tracker = t;
      well.setViewer(new VideoTexture(t.video));
      enter("camera");
    } catch (err) {
      t.stop();
      console.error(err);
      const name = err instanceof Error ? err.name : "";
      $("small").textContent =
        name === "NotAllowedError"
          ? "The camera is blocked. Allow it from the icon in the address bar and try again, or use the mouse."
          : name === "NotFoundError"
            ? "No camera was found. You can use the mouse instead."
            : "The camera could not start. Close other apps that use it and try again, or use the mouse.";
    }
    go.disabled = false;
    go.textContent = ready;
  };
  if (camera) $(".alt").onclick = () => enter("mouse");
  $(".exit").onclick = leave;
  $(".recentre").onclick = () => tracker?.recentre();

  const onMove = (e: PointerEvent) => {
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = 1 - (e.clientY / innerHeight) * 2;
    if (mode !== "intro") wake();
  };
  const onWheel = (e: WheelEvent) => {
    zoom = Math.min(25, Math.max(-20, zoom + e.deltaY * 0.03));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "r") tracker?.recentre();
    if (e.key === "Escape" && mode !== "intro") leave();
  };
  root.addEventListener("pointermove", onMove);
  root.addEventListener("wheel", onWheel, { passive: true });
  addEventListener("keydown", onKey);
  const size = new ResizeObserver(() => well.resize(root.clientWidth, root.clientHeight));
  size.observe(root);

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    let want: Head;
    let speed = 5;
    if (mode === "camera" && tracker) {
      const age = now - tracker.lastSeen;
      const lost = age > 1200;
      want = lost ? REST : tracker.head;
      speed = lost ? 2 : 28;
      if (lost && !status.textContent!.startsWith("I can't")) {
        say("I can't see your face. Try more light, or sit in front of the camera.");
        wake();
      } else if (!lost) say("Lean left, right, closer. Your face is in the water below.");
    } else if (mode === "mouse") {
      want = { x: pointer.x * 16, y: pointer.y * 9, z: REST.z + zoom };
    } else {
      const s = calm ? 0 : now / 1000;
      want = { x: Math.sin(s * 0.4) * 6, y: Math.cos(s * 0.3) * 2, z: REST.z };
    }
    const k = 1 - Math.exp(-speed * dt);
    eye.x += (Math.min(28, Math.max(-28, want.x)) - eye.x) * k;
    eye.y += (Math.min(15, Math.max(-10, want.y)) - eye.y) * k;
    eye.z += (Math.min(110, Math.max(28, want.z)) - eye.z) * k;
    root.dataset.eye = `${eye.x.toFixed(1)},${eye.y.toFixed(1)},${eye.z.toFixed(1)}`;
    well.render(eye, calm ? dt * 0.3 : dt, tracker?.lastSeen ? tracker.face : undefined);
  };
  frame = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(quiet);
    size.disconnect();
    removeEventListener("keydown", onKey);
    root.removeEventListener("pointermove", onMove);
    root.removeEventListener("wheel", onWheel);
    tracker?.stop();
    well.dispose();
    style.remove();
    root.replaceChildren();
  };
}
