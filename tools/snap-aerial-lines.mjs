// Snap the aerial plot outlines onto the white plot lines of the final situation (podklady/revize3,
// „PÍSTOV_LOKALITA_nova situace“ = MENŠÍ_02): every edge is re-fitted (least squares) to the line pixels along it,
// corners become the intersections of neighbouring fitted edges. Writes js/projects/pistov/aerial-snapped.json,
// which build-aerial-v3.mjs prefers over the plan projection. Prints the mean distance before/after per plot.
// usage: cd tools && node snap-aerial-lines.mjs && node build-aerial-v3.mjs
import sharp from "sharp";
import fs from "node:fs";

const SRC = "../podklady/revize3/" + fs.readdirSync("../podklady/revize3").find((f) => f.normalize("NFC").includes("nova situace"));
const { plotsSource } = await import("../js/projects/pistov/plots.generated.js");
const { data, info } = await sharp(SRC).raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height, C = info.channels;
const line = new Uint8Array(W * H);
for (let i = 0; i < W * H; i++) { const r = data[i * C], g = data[i * C + 1], b = data[i * C + 2]; if (Math.min(r, g, b) > 175 && Math.max(r, g, b) - Math.min(r, g, b) < 40) line[i] = 1; }

const R = 14; // search band around the current edge, px
function fitEdge(a, b, inward) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), t = [dx / L, dy / L], n = [-t[1], t[0]];
  const pts = [];
  for (let s = 0.12 * L; s <= 0.88 * L; s += 1) for (let o = -R; o <= R; o += 1) {
    const x = Math.round(a[0] + t[0] * s + n[0] * o), y = Math.round(a[1] + t[1] * s + n[1] * o);
    if (x >= 0 && y >= 0 && x < W && y < H && line[y * W + x]) pts.push([x + 0.5, y + 0.5]);
  }
  if (pts.length < L * 0.25) return null; // edge hidden (trees) – keep it
  // where the edge runs along a path, the render has two parallel white lines (plot line + kerb): take the line
  // nearest the plot interior. Offsets histogram → peaks → the most inward one.
  const os0 = pts.map(([x, y]) => (x - a[0]) * n[0] + (y - a[1]) * n[1]), hist = new Array(2 * R + 1).fill(0);
  for (const o of os0) hist[Math.round(o) + R]++;
  const sm = hist.map((_, i) => (hist[i - 1] || 0) + hist[i] + (hist[i + 1] || 0)), top = Math.max(...sm);
  const peaks = sm.map((v, i) => i).filter((i) => sm[i] >= top * 0.35 && sm[i] >= (sm[i - 1] || 0) && sm[i] >= (sm[i + 1] || 0)).map((i) => i - R);
  let off = peaks.sort((p, q) => (q - p) * inward)[0] ?? 0;
  for (let it = 0; it < 4; it++) {
    const os = os0.filter((o) => Math.abs(o - off) < (it ? 4 : 3));
    if (os.length < 10) return null;
    off = os.reduce((s, v) => s + v, 0) / os.length;
  }
  // angle: fit offset as a function of s (two halves)
  const half = (lo, hi) => { const os = pts.filter(([x, y]) => { const s = (x - a[0]) * t[0] + (y - a[1]) * t[1]; return s >= lo * L && s < hi * L; }).map(([x, y]) => (x - a[0]) * n[0] + (y - a[1]) * n[1]).filter((o) => Math.abs(o - off) < 5); return os.length > 8 ? os.reduce((s, v) => s + v, 0) / os.length : off; };
  const o1 = half(0.12, 0.5), o2 = half(0.5, 0.88), s1 = 0.31 * L, s2 = 0.69 * L;
  const p1 = [a[0] + t[0] * s1 + n[0] * o1, a[1] + t[1] * s1 + n[1] * o1], p2 = [a[0] + t[0] * s2 + n[0] * o2, a[1] + t[1] * s2 + n[1] * o2];
  return { p: p1, d: [p2[0] - p1[0], p2[1] - p1[1]] };
}
const cross = (A, B) => { const den = A.d[0] * B.d[1] - A.d[1] * B.d[0]; if (Math.abs(den) < 1e-6) return null; const u = ((B.p[0] - A.p[0]) * B.d[1] - (B.p[1] - A.p[1]) * B.d[0]) / den; return [A.p[0] + A.d[0] * u, A.p[1] + A.d[1] * u]; };
const meanDist = (P) => { let s = 0, n = 0; P.forEach((a, i) => { const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let k = 0.15; k <= 0.85; k += 0.05) { const x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k; let bd = 99;
    for (let dy = -12; dy <= 12; dy++) for (let dx = -12; dx <= 12; dx++) { const X = Math.round(x + dx), Y = Math.round(y + dy); if (line[Y * W + X]) bd = Math.min(bd, Math.hypot(dx, dy)); }
    if (bd < 99) { s += bd; n++; } } }); return n ? s / n : 99; };

const out = {}, log = [];
for (const p of plotsSource) {
  const P = p.geometry.aerial, cx = P.reduce((s, q) => s + q[0], 0) / P.length, cy = P.reduce((s, q) => s + q[1], 0) / P.length;
  const inwardOf = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; return Math.sign((cx - a[0]) * n[0] + (cy - a[1]) * n[1]) || 1; };
  const edges = P.map((a, i) => fitEdge(a, P[(i + 1) % P.length], inwardOf(a, P[(i + 1) % P.length])) || { p: a, d: [P[(i + 1) % P.length][0] - a[0], P[(i + 1) % P.length][1] - a[1]] });
  const Q = P.map((v, i) => cross(edges[(i + P.length - 1) % P.length], edges[i]) || v).map((q) => q.map((v) => Math.round(v * 10) / 10));
  const before = meanDist(P), after = meanDist(Q), moved = Math.max(...Q.map((q, i) => Math.hypot(q[0] - P[i][0], q[1] - P[i][1])));
  out[p.no] = after <= before && moved < 40 ? Q : P; // keep the current outline when the fit does not improve it
  log.push(`${p.no}:${before.toFixed(1)}→${after.toFixed(1)}${moved >= 40 ? "!" : ""}`);
}
// 62: its top edge is the 61/62 divider and its left edge lies on the block line through 61 and 41 (a tree hides
// the corner, the fit picked a parallel line) → take the corners from the neighbours
const corner = (no, i) => (out[no] || plotsSource.find((p) => p.no === no).geometry.aerial)[i];
if (out[62]) out[62] = [corner(61, 2), out[62][1], corner(41, 2), corner(61, 3)];
// block corners along the eastern path, read off the final situation (a tree / the kerb line misleads the fit)
out[57] = [out[57][0], [2330.9, 719.9], [2455, 793], out[57][3]];
out[58] = [[2455, 793], [2603, 878], out[58][2], out[58][3]];
out[59] = [[2643, 902], [2778, 983], out[59][2], out[59][3]];
out[60] = [[2778, 983], [2934, 1074], out[60][2], out[60][3]];
out[61] = [out[61][0], [2934, 1074], [3088, 1176], [2900, 1230]];
out[62] = [[3088, 1176], out[62][1], out[62][2], [2900, 1230]];
fs.writeFileSync("../js/projects/pistov/aerial-snapped.json", JSON.stringify(out));
console.log(log.join(" "));
console.log(Object.keys(out).length, "plots snapped");
