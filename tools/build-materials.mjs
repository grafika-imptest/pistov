// Material variants of houses A–D (12/2026): the final renders (FIN, revize3) edited in Magnific (Google Nano Banana
// 2.1) – same house, camera and garden, only walls / roof / cladding changed to match each variant of the offer.
// Originals in podklady/materialy-magnific/<variant id>.png. The AI output is never pixel-exact (it shifts and scales
// the picture by a few %), so every variant is REGISTERED onto its FIN render first: scale x/y + shift found by
// maximising the correlation of the edge images (coarse → fine search), then cropped/resized to the FIN frame.
// The configurator crossfades between variants, so the house must stay on the same spot.
// They replace the older catalogue renders under the same image names (configurator, house pages, gallery).
//   cd tools && node build-materials.mjs [--check]      --check also writes overlay checks to podklady/materialy-magnific/check
import sharp from "sharp";
import fs from "node:fs";

const SRC = "../podklady/materialy-magnific/", IMG = "../assets/img/", CHECK = process.argv.includes("--check");
const FIN = { A: "A-garden-larch", B: "B-mat-white-larch", C: "C-mat-white-dark", D: "D-garden-white" };
const MAP = {
  "A-m1": "A-garden-warm", "A-m3": "A-mat-white-tile", "A-m4": "A-mat-sandbrick", "A-m5": "A-mat-lightbrick", "A-m6": "A-mat-redbrick",
  "B-m1": "B-garden-brick", "B-m2": "B-mat-white-tile",
  "C-m1": "C-garden-white-tile", "C-m2": "C-mat-redbrick",
  "D-m2": "D-mat-lightbrick", "D-m3": "D-mat-redbrick",
};
const OUT_W = 1600, OUT_H = 900;

/** blurred grey image → gradient magnitude (Float32Array), w × h */
async function edges(input, w, h) {
  const { data } = await sharp(input).resize(w, h, { fit: "fill" }).greyscale().blur(1.2).raw().toBuffer({ resolveWithObject: true });
  const g = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = data[i + 1] - data[i - 1], gy = data[i + w] - data[i - w];
    g[i] = Math.sqrt(gx * gx + gy * gy);
  }
  return g;
}
/** normalised cross-correlation of F with V sampled at (sx·u + tx, sy·v + ty) (u, v, t in fractions of the frame) */
function ncc(F, V, w, h, [sx, sy, tx, ty], step = 1) {
  let n = 0, sf = 0, sv = 0, sff = 0, svv = 0, sfv = 0;
  for (let y = 2; y < h - 2; y += step) {
    const vy = (sy * (y / h) + ty) * h; if (vy < 1 || vy >= h - 2) continue;
    const y0 = vy | 0, fy = vy - y0;
    for (let x = 2; x < w - 2; x += step) {
      const vx = (sx * (x / w) + tx) * w; if (vx < 1 || vx >= w - 2) continue;
      const x0 = vx | 0, fx = vx - x0, i = y0 * w + x0;
      const v = (V[i] * (1 - fx) + V[i + 1] * fx) * (1 - fy) + (V[i + w] * (1 - fx) + V[i + w + 1] * fx) * fy;
      const f = F[y * w + x];
      n++; sf += f; sv += v; sff += f * f; svv += v * v; sfv += f * v;
    }
  }
  const cov = sfv - sf * sv / n, vf = sff - sf * sf / n, vv = svv - sv * sv / n;
  return cov / Math.sqrt(vf * vv);
}
/** search around p0 on a grid of ±r steps of size d for every parameter */
function search(F, V, w, h, p0, d, r) {
  let best = { p: p0, c: ncc(F, V, w, h, p0) };
  for (let i = -r[0]; i <= r[0]; i++) for (let j = -r[0]; j <= r[0]; j++)
    for (let k = -r[1]; k <= r[1]; k++) for (let l = -r[1]; l <= r[1]; l++) {
      const p = [p0[0] + i * d[0], p0[1] + j * d[0], p0[2] + k * d[1], p0[3] + l * d[1]];
      const c = ncc(F, V, w, h, p);
      if (c > best.c) best = { p, c };
    }
  return best;
}
async function register(finFile, varFile) {
  let p = [1, 1, 0, 0], c0;
  for (const [w, d, r] of [[192, [0.004, 1 / 192], [4, 6]], [480, [0.0015, 1 / 480], [2, 3]], [960, [0.0006, 1 / 960], [1, 1]]]) {
    const h = Math.round(w * 9 / 16);
    const [F, V] = await Promise.all([edges(finFile, w, h), edges(varFile, w, h)]);
    if (c0 === undefined) c0 = ncc(F, V, w, h, [1, 1, 0, 0]);
    // keep the scale centre near the middle of the frame: refine shifts after every scale change
    ({ p } = search(F, V, w, h, p, d, r));
    var c = ncc(F, V, w, h, p);
  }
  return { p, before: c0, after: c };
}

const manifest = JSON.parse(fs.readFileSync(IMG + "manifest.json", "utf8"));
const report = {};
if (CHECK) fs.mkdirSync(SRC + "check", { recursive: true });
for (const [id, name] of Object.entries(MAP)) {
  const fin = `${IMG}${FIN[id[0]]}-1600.webp`, src = SRC + id + ".png";
  const { p: [sx, sy, tx, ty], before, after } = await register(fin, src);
  const meta = await sharp(src).metadata(), W = meta.width, H = meta.height;
  // region of the variant that maps onto the FIN frame; pad the edges by copying if it reaches outside
  const pad = Math.ceil(Math.max(W, H) * 0.06);
  const left = Math.round(tx * W) + pad, top = Math.round(ty * H) + pad, width = Math.round(sx * W), height = Math.round(sy * H);
  const aligned = await sharp(await sharp(src).extend({ top: pad, bottom: pad, left: pad, right: pad, extendWith: "copy" }).toBuffer())
    .extract({ left, top, width, height }).resize(OUT_W, OUT_H, { fit: "fill" }).removeAlpha().toBuffer();
  for (const w of [480, 960, 1600]) await sharp(aligned).resize(w).webp({ quality: 80 }).toFile(`${IMG}${name}-${w}.webp`);
  manifest[name] = { w: OUT_W, h: OUT_H };
  report[id] = { sx: +sx.toFixed(4), sy: +sy.toFixed(4), tx: +(tx * OUT_W).toFixed(1), ty: +(ty * OUT_H).toFixed(1), ncc: [+before.toFixed(3), +after.toFixed(3)] };
  console.log(id, JSON.stringify(report[id]));
  if (CHECK) {
    // 50 % overlay of FIN and the aligned variant – a well registered pair shows no double edges
    const finBuf = await sharp(fin).resize(OUT_W, OUT_H).toBuffer();
    await sharp(finBuf).composite([{ input: await sharp(aligned).removeAlpha().ensureAlpha(0.5).toBuffer(), blend: "over" }]).jpeg({ quality: 82 }).toFile(`${SRC}check/${id}-overlay.jpg`);
    const raw = await sharp(src).resize(OUT_W, OUT_H, { fit: "fill" }).removeAlpha().ensureAlpha(0.5).toBuffer();
    await sharp(finBuf).composite([{ input: raw, blend: "over" }]).jpeg({ quality: 82 }).toFile(`${SRC}check/${id}-overlay-raw.jpg`);
  }
}
for (const n of Object.values(FIN)) manifest[n] = { w: OUT_W, h: OUT_H };
fs.writeFileSync(IMG + "manifest.json", JSON.stringify(manifest, null, 1));
fs.writeFileSync(SRC + "align.json", JSON.stringify(report, null, 1));
console.log("variants:", Object.keys(MAP).length);
