// Material variants of houses A–D (12/2026): the final renders (FIN, revize3) edited in Magnific (Google Nano Banana
// 2.1) – same house, camera and garden, only walls / roof / cladding changed to match each variant of the offer.
// Originals 2752 × 1536 in podklady/materialy-magnific/<variant id>.png; they replace the older catalogue renders
// under the same image names, so every page (configurator, house pages, gallery) shows the new versions.
//   cd tools && node build-materials.mjs
import sharp from "sharp";
import fs from "node:fs";

const SRC = "../podklady/materialy-magnific/", IMG = "../assets/img/";
const MAP = {
  "A-m1": "A-garden-warm", "A-m3": "A-mat-white-tile", "A-m4": "A-mat-sandbrick", "A-m5": "A-mat-lightbrick", "A-m6": "A-mat-redbrick",
  "B-m1": "B-garden-brick", "B-m2": "B-mat-white-tile",
  "C-m1": "C-garden-white-tile", "C-m2": "C-mat-redbrick",
  "D-m2": "D-mat-lightbrick", "D-m3": "D-mat-redbrick",
};
const manifest = JSON.parse(fs.readFileSync(IMG + "manifest.json", "utf8"));
for (const [id, name] of Object.entries(MAP)) {
  // crop to exactly 16:9 like the FIN renders (1600 × 900)
  const src = sharp(SRC + id + ".png").resize(2752, 1548, { fit: "cover" });
  const buf = await src.toBuffer();
  for (const w of [480, 960, 1600]) await sharp(buf).resize(w).webp({ quality: 80 }).toFile(`${IMG}${name}-${w}.webp`);
  manifest[name] = { w: 1600, h: 900 };
}
for (const n of ["A-garden-larch", "B-mat-white-larch", "C-mat-white-dark", "D-garden-white"]) manifest[n] = { w: 1600, h: 900 };
fs.writeFileSync(IMG + "manifest.json", JSON.stringify(manifest, null, 1));
console.log("variants:", Object.keys(MAP).length);
