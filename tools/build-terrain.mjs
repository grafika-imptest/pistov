// Terrain of the plots from the Czech national digital terrain model DMR 5G (ČÚZK, public ArcGIS ImageServer):
// per plot a fitted plane (slope %, downhill direction), height difference and a terrain profile along the fall line,
// plus contour lines over the whole site in plan px for the situation preview.
//   cd tools && node build-terrain.mjs          (downloads the raster once into podklady/terrain, then reuses it)
// Note: DMR 5G is the terrain as scanned before the current earthworks – the web labels it as existing terrain, orientační.
import fs from "node:fs";
import { plotsSource } from "../js/projects/pistov/plots.generated.js";
import { PLAN_GEOREF as G } from "../js/projects/pistov/panoramas.generated.js";

const CACHE = "../podklady/terrain";
const toM = ([px, py]) => { const u = px - G.tx, v = py - G.ty, k = G.a * G.a + G.b * G.b; return [(G.a * u + G.b * v) / k, (G.b * u - G.a * v) / k]; };
const toPlan = ([e, n]) => [G.a * e + G.b * n + G.tx, G.b * e - G.a * n + G.ty];
const toLL = ([e, n]) => [G.ref[0] + n / G.mLat, G.ref[1] + e / G.mLon];

// ---- raster ----------------------------------------------------------------------------------------------------
const allM = plotsSource.flatMap((p) => p.geometry.plan.map(toM));
const ext = { e0: Math.min(...allM.map((p) => p[0])) - 60, e1: Math.max(...allM.map((p) => p[0])) + 60, n0: Math.min(...allM.map((p) => p[1])) - 60, n1: Math.max(...allM.map((p) => p[1])) + 60 };
const [lat0, lon0] = toLL([ext.e0, ext.n0]), [lat1, lon1] = toLL([ext.e1, ext.n1]);
fs.mkdirSync(CACHE, { recursive: true });
let meta;
if (fs.existsSync(`${CACHE}/dmr5g.json`)) meta = JSON.parse(fs.readFileSync(`${CACHE}/dmr5g.json`, "utf8"));
else {
  const W = Math.round((ext.e1 - ext.e0) / 0.8), H = Math.round((ext.n1 - ext.n0) / 0.8);
  const q = new URLSearchParams({ bbox: `${lon0},${lat0},${lon1},${lat1}`, bboxSR: "4326", imageSR: "4326", size: `${W},${H}`, format: "bip", pixelType: "F32", interpolation: "RSP_BilinearInterpolation", f: "json" });
  meta = await (await fetch(`https://ags.cuzk.cz/arcgis2/rest/services/dmr5g/ImageServer/exportImage?${q}`)).json();
  if (!meta.href) throw new Error(JSON.stringify(meta));
  fs.writeFileSync(`${CACHE}/dmr5g.bip`, Buffer.from(await (await fetch(meta.href)).arrayBuffer()));
  fs.writeFileSync(`${CACHE}/dmr5g.json`, JSON.stringify(meta, null, 1));
}
const buf = fs.readFileSync(`${CACHE}/dmr5g.bip`), { width: RW, height: RH, extent: X } = meta;
const dem = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + RW * RH * 4)); // row 0 = north edge
function z(m) {
  const [lat, lon] = toLL(m);
  const x = (lon - X.xmin) / (X.xmax - X.xmin) * RW - 0.5, y = (X.ymax - lat) / (X.ymax - X.ymin) * RH - 0.5;
  const i = Math.max(0, Math.min(RW - 2, Math.floor(x))), j = Math.max(0, Math.min(RH - 2, Math.floor(y))), fx = x - i, fy = y - j, at = (a, b) => dem[b * RW + a];
  return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
}

// ---- plots -----------------------------------------------------------------------------------------------------
const inside = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; };
const DIRS = ["k severu", "k severovýchodu", "k východu", "k jihovýchodu", "k jihu", "k jihozápadu", "k západu", "k severozápadu"];
const r1 = (v) => Math.round(v * 10) / 10;
const plots = {};
function fit(pts) {
  const me = pts.reduce((s, q) => s + q[0], 0) / pts.length, mn = pts.reduce((s, q) => s + q[1], 0) / pts.length, mz = pts.reduce((s, q) => s + q[2], 0) / pts.length;
  let see = 0, snn = 0, sen = 0, sez = 0, snz = 0;
  for (const [e, n, h] of pts) { const de = e - me, dn = n - mn, dz = h - mz; see += de * de; snn += dn * dn; sen += de * dn; sez += de * dz; snz += dn * dz; }
  const det = see * snn - sen * sen;
  return { a: (sez * snn - snz * sen) / det, b: (snz * see - sez * sen) / det, me, mn, mz };
}
// terrain smoothed over ±6 m – for the profile and contours, so the soil heaps do not read as terrain
const zs = ([e, n]) => { let s = 0; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) s += z([e + i * 3, n + j * 3]); return s / 25; };
for (const p of plotsSource) {
  const poly = p.geometry.plan.map(toM), xs = poly.map((q) => q[0]), ys = poly.map((q) => q[1]);
  const pts = [];
  for (let e = Math.min(...xs); e <= Math.max(...xs); e += 1) for (let n = Math.min(...ys); n <= Math.max(...ys); n += 1) if (inside([e, n], poly)) pts.push([e, n, z([e, n])]);
  // least-squares plane z = a e + b n + c (centred), refitted twice without outliers (soil heaps of the earthworks)
  let a = 0, b = 0, me, mn, mz;
  for (let it = 0; it < 3; it++) {
    const use = it === 0 ? pts : (() => { const r = pts.map(([e, n, h]) => h - (a * (e - me) + b * (n - mn) + mz)), sd = Math.sqrt(r.reduce((s, v) => s + v * v, 0) / r.length); return pts.filter((_, k) => Math.abs(r[k]) <= 1.5 * sd); })();
    ({ a, b, me, mn, mz } = fit(use));
  }
  const slope = Math.hypot(a, b) * 100, bearing = (Math.atan2(-a, -b) * 180 / Math.PI + 360) % 360; // downhill
  const dir = [-a, -b].map((v) => v / Math.hypot(a, b));
  // extent of the plot along the fall line and a profile through its centre
  const proj = poly.map(([e, n]) => (e - me) * dir[0] + (n - mn) * dir[1]), t0 = Math.min(...proj), t1 = Math.max(...proj);
  const profile = Array.from({ length: 21 }, (_, i) => { const t = t0 + (t1 - t0) * i / 20; return r1(zs([me + dir[0] * t, mn + dir[1] * t]) - mz); });
  const res = pts.map(([e, n, h]) => h - (a * (e - me) + b * (n - mn) + mz)), rough = Math.sqrt(res.reduce((s, v) => s + v * v, 0) / res.length);
  plots[p.no] = {
    slope: r1(slope), bearing: Math.round(bearing), dirText: DIRS[Math.round(bearing / 45) % 8],
    z: Math.round(mz), drop: r1(Math.hypot(a, b) * (t1 - t0)), length: Math.round(t1 - t0), rough: r1(rough), profile,
  };
}

// ---- contours (marching squares on a 3 m grid, every 1 m; every 5 m marked as index contour) --------------------
const S = 3, ce0 = ext.e0 + 20, cn0 = ext.n0 + 20, NX = Math.floor((ext.e1 - ext.e0 - 40) / S), NY = Math.floor((ext.n1 - ext.n0 - 40) / S);
const grid = []; for (let j = 0; j <= NY; j++) { const row = []; for (let i = 0; i <= NX; i++) row.push(zs([ce0 + i * S, cn0 + j * S])); grid.push(row); }
const all = grid.flat(), lo = Math.ceil(Math.min(...all)), hi = Math.floor(Math.max(...all));
const contours = [];
for (let lv = lo; lv <= hi; lv++) {
  const segs = [];
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([x, y]) => [x, y, grid[y][x]]);
    const cut = [];
    for (let k = 0; k < 4; k++) { const A = c[k], B = c[(k + 1) % 4]; if ((A[2] < lv) !== (B[2] < lv)) { const t = (lv - A[2]) / (B[2] - A[2]); cut.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); } }
    if (cut.length === 2) segs.push(cut); else if (cut.length === 4) segs.push([cut[0], cut[1]], [cut[2], cut[3]]);
  }
  // chain segments into polylines
  const key = (q) => `${q[0].toFixed(3)},${q[1].toFixed(3)}`, ends = new Map(), used = new Set();
  segs.forEach((s, i) => s.forEach((q) => { const k = key(q); (ends.get(k) || ends.set(k, []).get(k)).push(i); }));
  const lines = [];
  for (let i = 0; i < segs.length; i++) {
    if (used.has(i)) continue; used.add(i);
    const line = [...segs[i]];
    for (const grow of [true, false]) for (;;) {
      const tip = grow ? line[line.length - 1] : line[0], next = (ends.get(key(tip)) || []).find((x) => !used.has(x));
      if (next === undefined) break; used.add(next);
      const s = segs[next], q = key(s[0]) === key(tip) ? s[1] : s[0];
      grow ? line.push(q) : line.unshift(q);
    }
    if (line.length > 3) lines.push(line);
  }
  const d = lines.map((l) => l.filter((_, k) => k % 2 === 0 || k === l.length - 1).map(([x, y], k) => { const [px, py] = toPlan([ce0 + x * S, cn0 + y * S]); return `${k ? "L" : "M"}${Math.round(px)} ${Math.round(py)}`; }).join("")).join("");
  if (d) contours.push({ z: lv, major: lv % 5 === 0, d });
}

const out = `// GENERATED by tools/build-terrain.mjs – do not edit by hand.
// Existing terrain from DMR 5G (digitální model reliéfu ČR 5. generace, © ČÚZK), sampled 1 m inside each plot outline.
// slope = fitted plane in %, bearing/dirText = downhill direction, drop = highest − lowest point of the plot (m),
// drop = height difference of the fitted plane over the plot (m), rough = RMS deviation from it (m; high = heaps or
// earthworks, the web then withholds the figure), z = mean height above sea level (Bpv),
// profile = heights (m, relative to the plot mean) along the fall line through the plot centre, length = its length (m).
// contours = 1 m contour lines in px of the site plan (major every 5 m).
export const TERRAIN = ${JSON.stringify({ source: "DMR 5G © ČÚZK", plots, contours })};
`;
fs.writeFileSync("../js/projects/pistov/terrain.generated.js", out);
const v = Object.values(plots).map((p) => p.slope);
console.log(`plots ${Object.keys(plots).length}, slope ${Math.min(...v)}–${Math.max(...v)} %, contours ${lo}–${hi} m, ${(out.length / 1024).toFixed(0)} kB`);
console.log(Object.entries(plots).map(([n, p]) => `${n}:${p.slope}%/${p.drop}m/σ${p.rough}`).join("  "));
