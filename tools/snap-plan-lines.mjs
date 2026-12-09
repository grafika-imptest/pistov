// Snap the plan outlines onto the CENTRE of the plot lines drawn in the site plan (assets/img/plan-frame-3364.webp).
// The traced outlines sit 1–2 px inside the thin grey plot lines, so two neighbours showed a double line in the zoomed
// situation crops. Every edge is re-fitted to the line pixels within ±5 px (two halves → position + angle), corners
// become intersections of the neighbouring fitted edges; edges along the thick red block border, or with no line
// found, stay. Rewrites geometry.plan in js/projects/pistov/plots.generated.js and prints the mean shift.
//   cd tools && node snap-plan-lines.mjs        (re-running is harmless: snapped edges stay on the line)
import sharp from "sharp";
import fs from "node:fs";

const FILE = "../js/projects/pistov/plots.generated.js";
const { plotsSource } = await import(new URL(FILE, import.meta.url));
const { data, info } = await sharp("../assets/img/plan-frame-3364.webp").removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;
const line = new Uint8Array(W * H);
for (let i = 0; i < W * H; i++) { const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  if (mx - mn < 34 && mx < 218 && mx > 120) line[i] = 1; } // thin grey plot line on the cream plot fill

const R = 5;
function fitEdge(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), t = [dx / L, dy / L], n = [-t[1], t[0]];
  const half = (lo, hi) => { const os = [];
    for (let s = lo * L; s <= hi * L; s += 0.5) { const hit = [];
      for (let o = -R; o <= R; o += 0.5) { const x = Math.round(a[0] + t[0] * s + n[0] * o), y = Math.round(a[1] + t[1] * s + n[1] * o); if (x >= 0 && y >= 0 && x < W && y < H && line[y * W + x]) hit.push(o); }
      if (hit.length && hit.length <= 8) os.push(hit.reduce((u, v) => u + v, 0) / hit.length); }
    if (os.length < (hi - lo) * L * 0.8) return null; // the line must run along most of the half (not a crossing)
    os.sort((u, v) => u - v); const med = os[Math.floor(os.length / 2)], near = os.filter((o) => Math.abs(o - med) < 1.2);
    return near.length > os.length * 0.6 ? near.reduce((u, v) => u + v, 0) / near.length : null; };
  const o1 = half(0.12, 0.5), o2 = half(0.5, 0.88);
  if (o1 === null || o2 === null || Math.abs(o1 - o2) > 2.5) return null;
  const s1 = 0.31 * L, s2 = 0.69 * L;
  const p1 = [a[0] + t[0] * s1 + n[0] * o1, a[1] + t[1] * s1 + n[1] * o1], p2 = [a[0] + t[0] * s2 + n[0] * o2, a[1] + t[1] * s2 + n[1] * o2];
  return { p: p1, d: [p2[0] - p1[0], p2[1] - p1[1]], shift: (o1 + o2) / 2 };
}
const cross = (A, B) => { const den = A.d[0] * B.d[1] - A.d[1] * B.d[0]; if (Math.abs(den) < 1e-6) return null; const u = ((B.p[0] - A.p[0]) * B.d[1] - (B.p[1] - A.p[1]) * B.d[0]) / den; return [A.p[0] + A.d[0] * u, A.p[1] + A.d[1] * u]; };
const r1 = (v) => Math.round(v * 10) / 10;
let moved = 0, sum = 0, fitted = 0, total = 0;
const plots = plotsSource.map((p) => {
  const P = p.geometry.plan;
  const fits = P.map((a, i) => { total++; const f = fitEdge(a, P[(i + 1) % P.length]); if (f) fitted++; return f; });
  const lines = fits.map((f, i) => f || { p: P[i], d: [P[(i + 1) % P.length][0] - P[i][0], P[(i + 1) % P.length][1] - P[i][1]] });
  const Q = P.map((c, i) => { const x = cross(lines[(i - 1 + P.length) % P.length], lines[i]); if (!x || Math.hypot(x[0] - c[0], x[1] - c[1]) > 4) return c; moved++; sum += Math.hypot(x[0] - c[0], x[1] - c[1]); return x.map(r1); });
  return { ...p, geometry: { ...p.geometry, plan: Q } };
});
console.log(`edges on a line ${fitted}/${total}, corners moved ${moved}, mean ${(sum / Math.max(1, moved)).toFixed(2)} px`);
const src = fs.readFileSync(FILE, "utf8").replace(/export const plotsSource = .*;/, `export const plotsSource = ${JSON.stringify(plots)};`);
fs.writeFileSync(FILE, src);
