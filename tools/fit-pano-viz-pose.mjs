// Pixel-accurate plot outlines for the 360° VISUALISATION (station stred-60, texture "future").
// The visualisation was rendered from its own virtual camera over a 3D terrain, so projecting the plan onto flat
// ground from the drone station misses the painted plot lines by metres. This tool
//   1. finds the white painted plot lines in the equirectangular render (mask + distance transform),
//   2. fits the render camera – position east/north, height above sea, heading, small tilt – with every plan vertex
//      lifted onto the real terrain (DMR 5G, © ČÚZK), by minimising the distance of the projected plan edges to the lines,
//   3. snaps every plot edge onto the nearest painted line in the image (local refinement, per plot),
//   4. writes js/projects/pistov/pano-viz-plots.generated.js: per plot its outline as [yaw°, pitch°] in the panorama
//      (yaw relative to the texture centre column), which the viewer draws directly – no ground model at all.
//   cd tools && node fit-pano-viz-pose.mjs        (+ podklady/panorama/preview/viz-pose-*.jpg for checking)
import sharp from "sharp";
import fs from "node:fs";
import { plotsSource, AERIAL_HOMOGRAPHY as AH } from "../js/projects/pistov/plots.generated.js";
function inv3(m) { const [a,b,c,d,e,f,g,h,i] = m, A = e*i-f*h, B = -(d*i-f*g), C = d*h-e*g, det = a*A+b*B+c*C;
  return [A/det, -(b*i-c*h)/det, (b*f-c*e)/det, B/det, (a*i-c*g)/det, -(a*f-c*d)/det, C/det, -(a*h-b*g)/det, (a*e-b*d)/det]; }
const AHI = inv3(AH), aerialToPlan = ([x, y]) => { const w = AHI[6]*x + AHI[7]*y + AHI[8]; return [(AHI[0]*x + AHI[1]*y + AHI[2])/w, (AHI[3]*x + AHI[4]*y + AHI[5])/w]; };
import { PLAN_GEOREF as G, panoramas } from "../js/projects/pistov/panoramas.generated.js";

const ST = panoramas.find((s) => s.id === "stred-60");
const D2R = Math.PI / 180;
const toM = ([px, py]) => { const u = px - G.tx, v = py - G.ty, k = G.a * G.a + G.b * G.b; return [(G.a * u + G.b * v) / k, (G.b * u - G.a * v) / k]; };
const toLL = ([e, n]) => [G.ref[0] + n / G.mLat, G.ref[1] + e / G.mLon];

// ---- terrain (DMR 5G) ----
const meta = JSON.parse(fs.readFileSync("../podklady/terrain/dmr5g.json", "utf8")), dbuf = fs.readFileSync("../podklady/terrain/dmr5g.bip");
const { width: RW, height: RH, extent: X } = meta, dem = new Float32Array(dbuf.buffer.slice(dbuf.byteOffset, dbuf.byteOffset + RW * RH * 4));
function zAt(m) {
  const [lat, lon] = toLL(m);
  const x = (lon - X.xmin) / (X.xmax - X.xmin) * RW - 0.5, y = (X.ymax - lat) / (X.ymax - X.ymin) * RH - 0.5;
  const i = Math.max(0, Math.min(RW - 2, Math.floor(x))), j = Math.max(0, Math.min(RH - 2, Math.floor(y))), fx = Math.max(0, Math.min(1, x - i)), fy = Math.max(0, Math.min(1, y - j)), at = (a, b) => dem[b * RW + a];
  return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
}
// terrain smoothed over ±3 m (soil heaps of the earthworks are not in the render's terrain)
const zs = ([e, n]) => { let s = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) s += zAt([e + i * 3, n + j * 3]); return s / 9; };

// ---- the render: white line mask + distance transform (equirect, W×H) ----
const { data: px, info } = await sharp("../assets/pano/stred-60-viz-8192.webp").removeAlpha().resize(4096).raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;
const mask = new Uint8Array(W * H);
for (let y = Math.floor(H * 0.5); y < H; y++) for (let x = 0; x < W; x++) {
  const s = (y * W + x) * 3, r = px[s], g = px[s + 1], b = px[s + 2], mn = Math.min(r, g, b), mx = Math.max(r, g, b);
  if (mn > 178 && mx - mn < 38) mask[y * W + x] = 1;
}
const INF = 1e9, dt = new Float32Array(W * H).fill(INF);
for (let i = 0; i < W * H; i++) if (mask[i]) dt[i] = 0;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let v = dt[i];
  if (x > 0) v = Math.min(v, dt[i - 1] + 1); if (y > 0) v = Math.min(v, dt[i - W] + 1); if (x > 0 && y > 0) v = Math.min(v, dt[i - W - 1] + 1.414); if (x < W - 1 && y > 0) v = Math.min(v, dt[i - W + 1] + 1.414); dt[i] = v; }
for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let v = dt[i];
  if (x < W - 1) v = Math.min(v, dt[i + 1] + 1); if (y < H - 1) v = Math.min(v, dt[i + W] + 1); if (x < W - 1 && y < H - 1) v = Math.min(v, dt[i + W + 1] + 1.414); if (x > 0 && y < H - 1) v = Math.min(v, dt[i + W - 1] + 1.414); dt[i] = v; }

// ---- projection: camera pose p = [de, dn, zc (m a.s.l.), heading°, tiltN°, tiltE°] → equirect px ----
const plots = plotsSource.filter((p) => p.geometry).map((p) => ({ no: p.no, id: p.id, pts: p.geometry.aerial.map(aerialToPlan).map(toM) })); // aerial outlines: already traced on the visualisation (same render family)
for (const p of plots) p.z = p.pts.map(zs);
const Z0 = zs(ST.enu), base = [0, 0, Z0 + ST.altitude, ST.heading, 0, 0];
function proj(p, [e, n], z) {
  let x = e - (ST.enu[0] + p[0]), yN = n - (ST.enu[1] + p[1]), up = z - p[2];
  // small tilt of the render camera: rotate the world about the east (tiltN) and north (tiltE) axes
  const a = p[4] * D2R, b = p[5] * D2R;
  let y2 = yN * Math.cos(a) - up * Math.sin(a), u2 = yN * Math.sin(a) + up * Math.cos(a); yN = y2; up = u2;
  let x2 = x * Math.cos(b) - up * Math.sin(b), u3 = x * Math.sin(b) + up * Math.cos(b); x = x2; up = u3;
  const bearing = Math.atan2(x, yN) / D2R, elev = Math.atan2(up, Math.hypot(x, yN)) / D2R;
  const rel = ((bearing - p[3]) % 360 + 540) % 360 - 180;
  return [(0.5 + rel / 360) * W, (0.5 - elev / 90 / 2) * H];
}
const dtAt = (u, v) => { const x = Math.round(((u % W) + W) % W), y = Math.round(v); return y < 0 || y >= H ? 40 : dt[y * W + x]; };
// sample points along every plan edge (shared edges count once per plot – fine)
const samples = [];
for (const p of plots) p.pts.forEach((a, i) => { const b = p.pts[(i + 1) % p.pts.length], za = p.z[i], zb = p.z[(i + 1) % p.pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let s = 0.08; s <= 0.92; s += 1 / Math.max(4, L)) samples.push([[a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s], za + (zb - za) * s]); });
const CAP = 14;
const score = (p) => { let s = 0; for (const [m, z] of samples) { const [u, v] = proj(p, m, z); s += Math.min(CAP, dtAt(u, v)); } return s / samples.length; };

// ---- optimise: coarse grid (position, height, heading), then Nelder–Mead on all six ----
function nelder(f, x0, step, iters = 700) {
  const n = x0.length; let S = [x0, ...x0.map((_, i) => x0.map((v, j) => v + (i === j ? step[i] : 0)))].map((x) => ({ x, f: f(x) }));
  for (let k = 0; k < iters; k++) {
    S.sort((a, b) => a.f - b.f);
    const c = new Array(n).fill(0); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) c[j] += S[i].x[j] / n;
    const w = S[n], r = c.map((v, j) => v + (v - w.x[j])), fr = f(r);
    if (fr < S[0].f) { const e = c.map((v, j) => v + 2 * (v - w.x[j])), fe = f(e); S[n] = fe < fr ? { x: e, f: fe } : { x: r, f: fr }; }
    else if (fr < S[n - 1].f) S[n] = { x: r, f: fr };
    else { const ct = c.map((v, j) => v + 0.5 * (w.x[j] - v)), fc = f(ct); if (fc < w.f) S[n] = { x: ct, f: fc }; else S = S.map((s, i) => (i ? { x: s.x.map((v, j) => S[0].x[j] + 0.5 * (v - S[0].x[j])), f: 0 } : s)).map((s, i) => (i ? { ...s, f: f(s.x) } : s)); }
  }
  S.sort((a, b) => a.f - b.f); return S[0];
}
console.log("start score", score(base).toFixed(2), "Z0", Z0.toFixed(1));
let best = { x: base, f: score(base) };
for (let de = -12; de <= 12; de += 3) for (let dn = -12; dn <= 12; dn += 3) for (let dz = -12; dz <= 12; dz += 4) for (let dh = -6; dh <= 6; dh += 1.5) {
  const x = [de, dn, base[2] + dz, base[3] + dh, 0, 0], f = score(x); if (f < best.f) best = { x, f };
}
console.log("grid", best.f.toFixed(2), best.x.map((v) => v.toFixed(2)).join(" "));
for (let r = 0; r < 4; r++) best = nelder(score, best.x, [1.5, 1.5, 1.5, 0.6, 0.4, 0.4]);
console.log("pose", best.f.toFixed(2), best.x.map((v) => v.toFixed(3)).join(" "));

// ---- per-plot refinement on the ground: rectify the plot surroundings top-down (0.1 m/px, on the plot's own terrain
// plane, through the fitted camera, from the 8192 px render), find the painted lines there and put every edge on the
// centre of its line. A straight ground edge stays straight in the viewer's perspective, so only corners are needed.
const POSE = best.x;
const big = await sharp("../assets/pano/stred-60-viz-8192.webp").removeAlpha().raw().toBuffer({ resolveWithObject: true });
const BW = big.info.width, BH = big.info.height, bpx = big.data, K = BW / W;
const sampleBig = (u, v) => { u *= K; v *= K; const x = Math.floor(u), y = Math.floor(v), fx = u - x, fy = v - y, o = [0, 0, 0];
  for (const [dx, dy, w] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) {
    const X = (((x + dx) % BW) + BW) % BW, Y = Math.max(0, Math.min(BH - 1, y + dy)), s = (Y * BW + X) * 3; o[0] += bpx[s] * w; o[1] += bpx[s + 1] * w; o[2] += bpx[s + 2] * w; }
  return o; };
const toAng = ([u, v]) => [(u / W - 0.5) * 360, (0.5 - v / H) * 180]; // [yaw rel. texture centre, pitch]
const RES = 0.1, PAD = 10;
const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };
const inPoly = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; };
const lineX = (A, B) => { const den = A.d[0] * B.d[1] - A.d[1] * B.d[0]; if (Math.abs(den) < 1e-6) return null; const u = ((B.p[0] - A.p[0]) * B.d[1] - (B.p[1] - A.p[1]) * B.d[0]) / den; return [A.p[0] + A.d[0] * u, A.p[1] + A.d[1] * u]; };
const out = {}, report = [];
fs.mkdirSync("../podklady/panorama/preview/plots", { recursive: true });
for (const p of plots) {
  const zp = p.z.reduce((s, v) => s + v, 0) / p.z.length;
  const xs = p.pts.map((q) => q[0]), ys = p.pts.map((q) => q[1]);
  const e0 = Math.min(...xs) - PAD, n1 = Math.max(...ys) + PAD, NW = Math.ceil((Math.max(...xs) + PAD - e0) / RES), NH = Math.ceil((n1 - Math.min(...ys) + PAD) / RES);
  const toM2 = (i, j) => [e0 + (i + 0.5) * RES, n1 - (j + 0.5) * RES], toIJ = ([e, n]) => [(e - e0) / RES - 0.5, (n1 - n) / RES - 0.5];
  const rgb = new Uint8Array(NW * NH * 3), white = new Uint8Array(NW * NH), bar = new Uint8Array(NW * NH), lim = new Uint8Array(NW * NH);
  for (let j = 0; j < NH; j++) for (let i = 0; i < NW; i++) {
    const m = toM2(i, j), [r, g, b] = sampleBig(...proj(POSE, m, zp)), k = j * NW + i, mn = Math.min(r, g, b), mx = Math.max(r, g, b);
    rgb[k * 3] = r; rgb[k * 3 + 1] = g; rgb[k * 3 + 2] = b;
    if (mn > 165 && mx - mn < 45) white[k] = 1;
    if (mx - mn < 30 && mx > 80) bar[k] = 1;              // white lines, kerbs, asphalt, paving
  }
  // local alignment: the fitted camera is a global compromise – shift/rotate the outline (±6 m, ±3°) so its edges
  // lie on the painted lines of this neighbourhood (chamfer distance to the white pixels, capped at 1 m)
  const dtw = new Float32Array(NW * NH).fill(1e9); for (let k = 0; k < NW * NH; k++) if (white[k]) dtw[k] = 0;
  for (let j = 0; j < NH; j++) for (let i = 0; i < NW; i++) { const k = j * NW + i; let v = dtw[k]; if (i) v = Math.min(v, dtw[k - 1] + 1); if (j) v = Math.min(v, dtw[k - NW] + 1); if (i && j) v = Math.min(v, dtw[k - NW - 1] + 1.414); if (j && i < NW - 1) v = Math.min(v, dtw[k - NW + 1] + 1.414); dtw[k] = v; }
  for (let j = NH - 1; j >= 0; j--) for (let i = NW - 1; i >= 0; i--) { const k = j * NW + i; let v = dtw[k]; if (i < NW - 1) v = Math.min(v, dtw[k + 1] + 1); if (j < NH - 1) v = Math.min(v, dtw[k + NW] + 1); if (i < NW - 1 && j < NH - 1) v = Math.min(v, dtw[k + NW + 1] + 1.414); if (i && j < NH - 1) v = Math.min(v, dtw[k + NW - 1] + 1.414); dtw[k] = v; }
  const c0 = p.pts.reduce((s, q) => [s[0] + q[0] / p.pts.length, s[1] + q[1] / p.pts.length], [0, 0]);
  const xf = ([dx, dy, r]) => { const c = Math.cos(r * D2R), s = Math.sin(r * D2R); return p.pts.map(([e, n]) => [c0[0] + (e - c0[0]) * c - (n - c0[1]) * s + dx, c0[1] + (e - c0[0]) * s + (n - c0[1]) * c + dy]); };
  const smp = []; p.pts.forEach((q, i) => { const r = p.pts[(i + 1) % p.pts.length], L = Math.hypot(r[0] - q[0], r[1] - q[1]); for (let s = 0.05; s <= 0.95; s += 0.2 / L) smp.push([i, s]); });
  const cost = (t) => { const P = xf(t); let s = 0; for (const [i, f] of smp) { const q = P[i], r = P[(i + 1) % P.length], [ii, jj] = toIJ([q[0] + (r[0] - q[0]) * f, q[1] + (r[1] - q[1]) * f]).map(Math.round);
    s += ii < 0 || jj < 0 || ii >= NW || jj >= NH ? 10 : Math.min(10, dtw[jj * NW + ii]); } return s / smp.length + 0.05 * Math.hypot(t[0], t[1]) + 0.05 * Math.abs(t[2]); };
  let bt = [0, 0, 0], bc = cost(bt);
  for (let r = -3; r <= 3; r += 1) for (let dx = -6; dx <= 6; dx += 0.4) for (let dy = -6; dy <= 6; dy += 0.4) { const c = cost([dx, dy, r]); if (c < bc) { bc = c; bt = [dx, dy, r]; } }
  for (const st of [0.2, 0.1, 0.05]) { let imp = true; while (imp) { imp = false; for (const d of [[st, 0, 0], [-st, 0, 0], [0, st, 0], [0, -st, 0], [0, 0, st * 2], [0, 0, -st * 2]]) { const t = bt.map((v, k) => v + d[k]), c = cost(t); if (c < bc) { bc = c; bt = t; imp = true; } } } }
  const P0 = xf(bt); p.align = bt;
  for (let j = 0; j < NH; j++) for (let i = 0; i < NW; i++) { const m = toM2(i, j), k = j * NW + i; if (inPoly(m, P0) || P0.some((a, q) => segDist(m, a, P0[(q + 1) % P0.length]) < 3)) lim[k] = 1; }
  // seal gaps of one pixel in the barrier, then flood the plot cell from its interior
  const sb = bar.slice(); for (let j = 1; j < NH - 1; j++) for (let i = 1; i < NW - 1; i++) { const k = j * NW + i; if (!bar[k] && ((bar[k - 1] && bar[k + 1]) || (bar[k - NW] && bar[k + NW]))) sb[k] = 1; }
  const cen = P0.reduce((a, q) => [a[0] + q[0] / P0.length, a[1] + q[1] / P0.length], [0, 0]);
  const reg = new Uint8Array(NW * NH), st = [];
  // seeds: interior points of the plan polygon shrunk to 50 % (several – trees break the cell into pieces)
  for (let a = 0; a < 1; a += 0.125) for (const f of [0.15, 0.35, 0.5]) { const q = P0[Math.floor(a * P0.length)], s = [cen[0] + (q[0] - cen[0]) * f, cen[1] + (q[1] - cen[1]) * f], [ii, jj] = toIJ(s).map(Math.round), k = jj * NW + ii; if (k >= 0 && k < NW * NH && !sb[k] && lim[k] && !reg[k]) { reg[k] = 1; st.push(k); } }
  while (st.length) { const k = st.pop(), i = k % NW; for (const n of [i > 0 ? k - 1 : -1, i < NW - 1 ? k + 1 : -1, k - NW, k + NW]) if (n >= 0 && n < NW * NH && !reg[n] && !sb[n] && lim[n]) { reg[n] = 1; st.push(n); } }
  // per edge: region boundary pixels that touch the barrier (not the limit) and lie nearest to this edge
  const edges = P0.map((a, q) => {
    const b = P0[(q + 1) % P0.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    let nrm = [t[1], -t[0]]; if ((cen[0] - a[0]) * nrm[0] + (cen[1] - a[1]) * nrm[1] > 0) nrm = [-nrm[0], -nrm[1]]; // outward
    const pts = [];
    for (let j = 1; j < NH - 1; j++) for (let i = 1; i < NW - 1; i++) { const k = j * NW + i; if (!reg[k]) continue;
      if (!(sb[k - 1] || sb[k + 1] || sb[k - NW] || sb[k + NW])) continue;
      const m = toM2(i, j), d = segDist(m, a, b); if (d > 2.6) continue;
      const s = (m[0] - a[0]) * t[0] + (m[1] - a[1]) * t[1]; if (s < 0.06 * L || s > 0.94 * L) continue;
      if (P0.some((c, r) => r !== q && segDist(m, c, P0[(r + 1) % P0.length]) < d)) continue;
      pts.push(m); }
    if (pts.length < L / RES * 0.3) return { a, b, ok: false };
    // trimmed least squares for the offset + angle (offset along the outward normal as a function of s)
    let fit = null, use = pts;
    for (let it = 0; it < 3; it++) {
      let S = 0, Ss = 0, So = 0, Sss = 0, Sso = 0;
      for (const m of use) { const s = (m[0] - a[0]) * t[0] + (m[1] - a[1]) * t[1], o = (m[0] - a[0]) * nrm[0] + (m[1] - a[1]) * nrm[1]; S++; Ss += s; So += o; Sss += s * s; Sso += s * o; }
      const k1 = (S * Sso - Ss * So) / (S * Sss - Ss * Ss || 1), k0 = (So - k1 * Ss) / S; fit = { k0, k1 };
      const res = (m) => { const s = (m[0] - a[0]) * t[0] + (m[1] - a[1]) * t[1], o = (m[0] - a[0]) * nrm[0] + (m[1] - a[1]) * nrm[1]; return Math.abs(o - (k0 + k1 * s)); };
      use = pts.filter((m) => res(m) < (it ? 0.35 : 0.8)); if (use.length < 20) return { a, b, ok: false };
    }
    if (Math.abs(fit.k1) > 0.12) return { a, b, ok: false };
    // to the centre of the painted line: count white pixels outward from the region edge (only where it is white)
    const ws = [];
    for (let s = 0.15 * L; s <= 0.85 * L; s += 0.5) { const o0 = fit.k0 + fit.k1 * s; let w = 0, seen = false;
      for (let o = o0; o < o0 + 1.6; o += RES / 2) { const m = [a[0] + t[0] * s + nrm[0] * o, a[1] + t[1] * s + nrm[1] * o], [ii, jj] = toIJ(m).map(Math.round); const wk = white[jj * NW + ii];
        if (wk) { w += RES / 2; seen = true; } else if (seen) break; }
      if (seen) ws.push(w); }
    ws.sort((x, y) => x - y); const lw = ws.length > 5 ? ws[Math.floor(ws.length / 2)] : 0, half = lw > 0.08 && lw < 1.2 ? lw / 2 : 0;
    const p1 = [a[0] + t[0] * 0 + nrm[0] * (fit.k0 + half), a[1] + t[1] * 0 + nrm[1] * (fit.k0 + half)];
    return { a, b, ok: true, line: { p: p1, d: [t[0] + nrm[0] * fit.k1, t[1] + nrm[1] * fit.k1] }, shift: fit.k0 + half, n: use.length };
  });
  p.edges = edges; p.zp = zp; p.rgb = process.argv.includes("--tiles") ? rgb : null; p.NW = NW; p.NH = NH; p.toIJ = toIJ;
}
// ---- pass 2: shared edges. Two neighbouring plots see the same painted line from both sides – average their fits,
// so neighbours share one exact edge; an edge hidden by trees borrows the neighbour's fit. Short chamfers of the
// plan that the render draws as sharp corners are dropped.
const lineDist = (L, m) => { const len = Math.hypot(L.d[0], L.d[1]); return Math.abs((m[0] - L.p[0]) * L.d[1] - (m[1] - L.p[1]) * L.d[0]) / len; };
const all = plots.flatMap((p) => p.edges.map((e, q) => ({ p, q, e })));
for (const x of all) {
  const { e } = x, L = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
  const mates = all.filter((y) => y.p !== x.p && y.e.ok && (() => { const f = y.e, M = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
    const ang = Math.abs((e.b[0] - e.a[0]) * (f.b[1] - f.a[1]) - (e.b[1] - e.a[1]) * (f.b[0] - f.a[0])) / L / M; if (ang > 0.12) return false;
    const base = { p: e.a, d: [e.b[0] - e.a[0], e.b[1] - e.a[1]] }; if (lineDist(base, f.a) > 1.2 || lineDist(base, f.b) > 1.2) return false;
    const t = [(e.b[0] - e.a[0]) / L, (e.b[1] - e.a[1]) / L], s1 = (f.a[0] - e.a[0]) * t[0] + (f.a[1] - e.a[1]) * t[1], s2 = (f.b[0] - e.a[0]) * t[0] + (f.b[1] - e.a[1]) * t[1];
    return Math.min(L, Math.max(s1, s2)) - Math.max(0, Math.min(s1, s2)) > 0.3 * Math.min(L, M); })());
  x.mates = mates;
}
for (const x of all) {
  const { e } = x, L = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]), fits = [e.ok ? e.line : null, ...x.mates.map((y) => y.e.line)].filter(Boolean);
  if (!fits.length) { x.line = { p: e.a, d: [e.b[0] - e.a[0], e.b[1] - e.a[1]] }; x.src = L < 4 ? "drop" : "plan"; continue; }
  // average: unit directions aligned with this edge, points projected to the middle of the edge
  const t = [(e.b[0] - e.a[0]) / L, (e.b[1] - e.a[1]) / L], mid = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2];
  let d = [0, 0], pm = [0, 0];
  for (const f of fits) { const l = Math.hypot(f.d[0], f.d[1]); let u = [f.d[0] / l, f.d[1] / l]; if (u[0] * t[0] + u[1] * t[1] < 0) u = [-u[0], -u[1]]; d[0] += u[0]; d[1] += u[1];
    const k = ((mid[0] - f.p[0]) * u[0] + (mid[1] - f.p[1]) * u[1]); pm[0] += f.p[0] + u[0] * k; pm[1] += f.p[1] + u[1] * k; }
  x.line = { p: [pm[0] / fits.length, pm[1] / fits.length], d: [d[0] / fits.length, d[1] / fits.length] }; x.src = e.ok ? (fits.length > 1 ? "shared" : "own") : "mate";
}
const stat = {};
for (const p of plots) {
  const xs = all.filter((x) => x.p === p), keep = xs.filter((x) => x.src !== "drop");
  for (const x of xs) stat[x.src] = (stat[x.src] || 0) + 1;
  const C = keep.map((x, q) => { const prev = keep[(q - 1 + keep.length) % keep.length], c = x.e.a, X = lineX(prev.line, x.line);
    return X && Math.hypot(X[0] - c[0], X[1] - c[1]) < 5 ? X : c; });
  p.C = C;
  out[p.id] = C.map((m) => toAng(proj(POSE, m, p.zp))).map(([a, b]) => [+a.toFixed(3), +b.toFixed(3)]);
  p.Q = C.map((m) => proj(POSE, m, p.zp));
  if (p.rgb) {
    const pth = (P, col) => `<path d="${P.map((m, k) => `${k ? "L" : "M"}${p.toIJ(m).map((v) => v.toFixed(1)).join(" ")}`).join("")}Z" fill="none" stroke="${col}" stroke-width="2"/>`;
    await sharp(Buffer.from(p.rgb), { raw: { width: p.NW, height: p.NH, channels: 3 } }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${p.NW}" height="${p.NH}">${pth(p.pts, "#ff3030")}${pth(C, "#00e5ff")}</svg>`) }]).jpeg({ quality: 80 }).toFile(`../podklady/panorama/preview/plots/${p.no}.jpg`);
  }
}
console.log("edges:", JSON.stringify(stat));
console.log("align:", plots.map((p) => `${p.no}:${p.align.map((v) => v.toFixed(1)).join("/")}`).join(" "));
console.log(report.join("\n"));
fs.writeFileSync("../js/projects/pistov/pano-viz-plots.generated.js", `// GENERATED by tools/fit-pano-viz-pose.mjs – do not edit by hand.
// Plot outlines traced onto the plot lines PAINTED in the 360° visualisation of station stred-60:
// per plot id the corners as [yaw°, pitch°] in the equirectangular texture (yaw relative to its centre column,
// pitch above the horizon). The viewer draws these directly while the visualised texture is shown.
// Render camera fitted against the lines (terrain DMR 5G © ČÚZK): ${JSON.stringify(POSE.map((v) => +v.toFixed(3)))}, line distance ${best.f.toFixed(2)} px @4096.
export const VIZ_PLOTS = { "stred-60": ${JSON.stringify(out)} };
`);

// ---- check images: crops of the render with the before (red) / after (cyan) outlines ----
fs.mkdirSync("../podklady/panorama/preview", { recursive: true });
const y0 = Math.floor(H * 0.52), hh = Math.floor(H * 0.46);
const flat = plots.map((p) => p.pts.map((m) => proj([0, 0, Z0 + ST.altitude, ST.heading, 0, 0], m, Z0)));
const path = (pts, col, w) => { let d = "", prev = null; pts.concat([pts[0]]).forEach((q, i) => { const jump = prev && Math.abs(q[0] - prev[0]) > W / 2; d += `${i && !jump ? "L" : "M"}${q[0].toFixed(1)} ${(q[1] - y0).toFixed(1)}`; prev = q; }); return `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}"/>`; };
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${hh}">${flat.map((P) => path(P, "#ff3030", 1.4)).join("")}${plots.map((p) => path(p.Q, "#00e5ff", 1.6)).join("")}</svg>`;
const img = await sharp(px, { raw: { width: W, height: H, channels: 3 } }).extract({ left: 0, top: y0, width: W, height: hh }).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 85 }).toBuffer();
await sharp(img).toFile("../podklady/panorama/preview/viz-pose-full.jpg");
console.log("ok");
