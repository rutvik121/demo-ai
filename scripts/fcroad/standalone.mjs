// Packs /lab/fc-road into one HTML file: node scripts/fcroad/standalone.mjs
import { build } from "esbuild";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
const js = await build({ stdin: { contents: `import { mountRide } from "./src/lib/pune/mount";
const files = JSON.parse(document.getElementById("files").textContent), raw = (n) => Uint8Array.from(atob(files[n]), (c) => c.charCodeAt(0)), urls = {};
for (const n of Object.keys(files)) if (!n.startsWith("models")) urls[n] = URL.createObjectURL(new Blob([raw(n)], { type: n.endsWith(".webp") ? "image/webp" : "image/jpeg" }));
globalThis.__fc = { models: async () => ({ meta: JSON.parse(new TextDecoder().decode(raw("models.json"))), bin: await new Response(new Blob([raw("models.bin")]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() }) };
mountRide(document.getElementById("app"), (f) => urls[f] ?? f);`, resolveDir: ".", loader: "ts" }, bundle: true, minify: true, write: false, format: "iife", target: "es2022" });
const files = {}; for (const f of await readdir("public/fcroad")) { const b = await readFile(`public/fcroad/${f}`); files[f] = (f === "models.bin" ? gzipSync(b, { level: 9 }) : b).toString("base64"); }
const font = async (s, w) => (await readFile(`node_modules/@fontsource/baloo-2/files/baloo-2-${s}-${w}-normal.woff2`)).toString("base64");
const face = async (s, w, r) => `@font-face{font-family:"Baloo 2";font-weight:${w};src:url(data:font/woff2;base64,${await font(s, w)}) format("woff2");unicode-range:${r}}`;
const L = "U+0000-00FF,U+0101,U+2013-2014,U+2018-201D,U+20B9", D = "U+0900-097F,U+200C-200D,U+25CC";
await mkdir("dist", { recursive: true });
await writeFile("dist/fc-road.html", `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pune ride</title><meta name="claude:search" content="A 3D motorbike race through the streets of Pune, from Swargate along Tilak Road and over Lakdi Pul to Cafe Goodluck, then up FC Road to Shivajinagar, or along Shankar Sheth Road to Pune Station. Race, or ride free. Steer through scooters, autos, cars and buses, pick up cutting chai for a boost and beat four other riders. Keyboard or touch. A browser racing game."><style>${await face("latin", 600, L)}${await face("latin", 800, L)}${await face("devanagari", 800, D)}html,body{margin:0;height:100%;background:#cbd2d6}#app{position:fixed;inset:0}</style></head><body><div id="app"></div><script id="files" type="application/json">${JSON.stringify(files)}</script><script>${js.outputFiles[0].text.replaceAll("</script", "<\\/script")}</script></body></html>`);
console.log("dist/fc-road.html");
