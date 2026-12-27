// Thins each sculpted part and packs everything into one small file: node pack.mjs partsDir public/fcroad/models
import fs from "node:fs"; import path from "node:path"; import { MeshoptSimplifier as S } from "meshoptimizer";
const [, , dir, dst] = process.argv; await S.ready;
// share of the model's triangles each part gets
const human = { 0: 4000, 1: 70, 2: 120, 3: 160, 4: 1500, 5: 1500, 6: 1100, 7: 460, 8: 200, 9: 500, 10: 420, 11: 700, 12: 60, 13: 120, 14: 600, 15: 700, 16: 420, 17: 1500 }, vehicle = { 20: 3200, 21: 2400, 22: 500, 23: 1500, 24: 2000, 25: 120, 26: 100, 27: 160, 28: 40, 29: 1100, 30: 260, 31: 50 };
const chunks = [], meta = {}; let off = 0; const push = (b) => { const p = (4 - (off % 4)) % 4; if (p) { chunks.push(Buffer.alloc(p)); off += p; } const at = off; chunks.push(b); off += b.length; return at; };
for (const f of fs.readdirSync(dir).sort()) {
  const b = fs.readFileSync(path.join(dir, f)), parts = []; let o = 0;
  while (o < b.length) { const [m, nv, nt] = [0, 4, 8].map((k) => b.readInt32LE(o + k)); o += 12; const P = new Float32Array(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + nv * 24)); o += nv * 24; const T = new Uint32Array(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + nt * 4)); o += nt * 4; parts.push({ m, nv, P, T }); }
  const name = f.replace(".part", ""); meta[name] = [];
  const count = {}; for (const p of parts) count[p.m] = (count[p.m] ?? 0) + p.T.length;
  for (const lod of [1, 0.2, 0.042]) {
    const pos = [], nor = [], idx = []; let base = 0;
    for (const { m, nv, P, T } of parts) {
      const x = new Float32Array(nv * 3), n = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) { x.set(P.subarray(i * 6, i * 6 + 3), i * 3); n.set(P.subarray(i * 6 + 3, i * 6 + 6), i * 3); }
      const want = (((human[m] ?? vehicle[m]) * T.length) / count[m]) * lod;
      if (lod < 1 && m < 4 && m > 0) continue;
      if (lod < 0.1 && [8, 10, 12, 13, 16, 27, 28, 30, 31].includes(m)) continue;
      const [R] = S.simplifyWithAttributes(T, x, 3, n, 3, [0.35, 0.35, 0.35], null, Math.min(T.length / 3, Math.max(lod < 0.1 ? 8 : 24, Math.floor(want))) * 3, lod < 0.1 ? 1 : 0.2, ["Prune"]);
      const map = new Map(); for (const i of R) { if (!map.has(i)) { map.set(i, base + map.size); for (let k = 0; k < 3; k++) { pos.push(Math.round(x[i * 3 + k] * 8192)); nor.push(Math.round(n[i * 3 + k] * 127)); } nor.push(m); } idx.push(map.get(i)); }
      base += map.size;
    }
    meta[name].push({ v: base, i: idx.length, p: push(Buffer.from(Int16Array.from(pos).buffer)), n: push(Buffer.from(Int8Array.from(nor).buffer)), t: push(Buffer.from(Uint16Array.from(idx).buffer)) });
  }
}
fs.writeFileSync(dst + ".bin", Buffer.concat(chunks)); fs.writeFileSync(dst + ".json", JSON.stringify(meta));
console.log(off, Object.entries(meta).map(([k, v]) => `${k}:${v.map((l) => l.i / 3)}`).slice(0, 40).join(" "));
