// Packs /lab/window into one HTML file that opens with a double-click.
import { build } from "esbuild";

// --no-camera makes the version for pages that block the webcam.
const camera = !process.argv.includes("--no-camera");
import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";

const js = await build({
  stdin: { contents: `import { mountWell } from "./src/lib/well/mount";
const files = JSON.parse(document.getElementById("files").textContent);
const urls = {};
// Some hosts block fetch() on blob addresses, so hand the bytes over directly
const bytes = {}; const net = window.fetch.bind(window);
window.fetch = (u, o) => (bytes[u] ? Promise.resolve(new Response(bytes[u])) : net(u, o));
for (const [name, b64] of Object.entries(files)) {
  const type = name.endsWith(".js") ? "text/javascript" : name.endsWith(".wasm") ? "application/wasm" : name.endsWith(".jpg") ? "image/jpeg" : "application/octet-stream";
  const data = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  urls[name] = URL.createObjectURL(new Blob([data], { type }));
  if (name.endsWith(".bin")) bytes[urls[name]] = data;
}
mountWell(document.getElementById("app"), (f) => urls[f] ?? f, ${camera});`, resolveDir: ".", loader: "ts" },
  bundle: true, minify: true, write: false, format: "iife", target: "es2022",
});
const files = {};
// Every current browser has the faster SIMD build, so the fallback stays out.
if (camera) for (const f of await readdir("public/mediapipe")) if (!f.includes("solution_wasm")) files[f] = await readFile(`public/mediapipe/${f}`, "base64");
for (const f of await readdir("public/baori")) files[f] = await readFile(`public/baori/${f}`, "base64");
const font = await readFile("node_modules/@fontsource/rozha-one/files/rozha-one-latin-400-normal.woff2", "base64");
await mkdir("dist", { recursive: true });
await writeFile(camera ? "dist/baori.html" : "dist/baori-link.html", `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Baori</title><meta name="claude:search" content="A 3D view through a carved stone window onto an Indian stepwell at golden hour. Lamps and marigolds float on mirror-like water below zigzag steps. Move the mouse to look around and scroll to lean in.">
<style>@font-face{font-family:"Rozha One";src:url(data:font/woff2;base64,${font}) format("woff2")}*{box-sizing:border-box}body{margin:0;background:#2a1c12}</style></head>
<body><div id="app"></div><script type="application/json" id="files">${JSON.stringify(files)}</script><script>${js.outputFiles[0].text.replaceAll("</script", "<\\/script")}</script></body></html>`);
