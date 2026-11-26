// Assets from the client delivery 11/2026 (podklady/revize3): corrected lifestyle renders, final house renders
// (FIN), shell-construction stage (HRUBÁ), the empty plot, the visualised 360° panorama (= station stred-60, same
// heading) and the construction animations of houses A–D.
// usage: cd tools && node build-revize3.mjs
import sharp from "sharp";
import fs from "node:fs";

const SRC = "../podklady/revize3/", IMG = "../assets/img/", PANO = "../assets/pano/", TL = "../assets/timelapse/";
const VIZ = SRC + fs.readdirSync(SRC).find((d) => d.startsWith("Vizualizace-")) + "/Vizualizace/";
const file = (dir, test) => dir + fs.readdirSync(dir).find((f) => test(f.normalize("NFC")));
const out = async (src, name, widths, q = 80) => { for (const w of widths) await sharp(src, { limitInputPixels: false }).resize(w).webp({ quality: q }).toFile(`${IMG}${name}-${w}.webp`); };

// lifestyle (replace the placeholders)
await out(file(SRC, (f) => f === "LIFESTYLE ZAHRADA.jpg"), "life-garden", [960, 1600, 2048]);
await out(file(SRC, (f) => f === "LIFESTYLE ULICE.jpg"), "life-street", [960, 1600, 2048]);

// houses: FIN replaces the matching catalogue variant render, HRUBÁ + POZEMEK for the gallery
const FIN = { A: "A-garden-larch", B: "B-mat-white-larch", C: "C-mat-white-dark", D: "D-garden-white" };
for (const [t, key] of Object.entries(FIN)) {
  await out(file(VIZ, (f) => f === `DŮM ${t} FIN.jpg`), key, [480, 960, 1600]);
  await out(file(VIZ, (f) => f === `HRUBÁ ${t}.jpg`), `${t}-rough`, [480, 960, 1600]);
}
await out(file(VIZ, (f) => f === "POZEMEK A.jpg"), "plot-empty", [480, 960, 1600]);

// 360° visualisation of station stred-60
const pano = file(SRC, (f) => f.includes("360"));
for (const w of [1024, 4096, 8192]) await sharp(pano, { limitInputPixels: false }).resize(w, w / 2).webp({ quality: w === 8192 ? 78 : 82 }).toFile(`${PANO}stred-60-viz-${w}.webp`);

// construction animations: copy with the moov box moved to the front ("faststart") so playback starts while loading
const ANIM = SRC + "video_vizualizace_4_typy_domu/";
for (const t of "ABCD") fs.writeFileSync(`${TL}${t}.mp4`, faststart(fs.readFileSync(file(ANIM, (f) => f === `DŮM ${t}.mp4`))));

/** move moov in front of mdat and shift the chunk offsets (stco/co64) by its size */
function faststart(buf) {
  const boxes = []; for (let o = 0; o < buf.length;) { let size = buf.readUInt32BE(o); const type = buf.toString("latin1", o + 4, o + 8); if (size === 1) size = Number(buf.readBigUInt64BE(o + 8)); if (size === 0) size = buf.length - o; boxes.push({ type, o, size }); o += size; }
  const moov = boxes.find((b) => b.type === "moov"), mdat = boxes.find((b) => b.type === "mdat");
  if (!moov || moov.o < mdat.o) return buf;
  const m = Buffer.from(buf.subarray(moov.o, moov.o + moov.size));
  const walk = (s, e) => { for (let o = s; o < e;) { const size = m.readUInt32BE(o), type = m.toString("latin1", o + 4, o + 8);
    if (["trak", "mdia", "minf", "stbl"].includes(type)) walk(o + 8, o + size);
    if (type === "stco") { const n = m.readUInt32BE(o + 12); for (let i = 0; i < n; i++) m.writeUInt32BE(m.readUInt32BE(o + 16 + i * 4) + moov.size, o + 16 + i * 4); }
    if (type === "co64") { const n = m.readUInt32BE(o + 12); for (let i = 0; i < n; i++) m.writeBigUInt64BE(m.readBigUInt64BE(o + 16 + i * 8) + BigInt(moov.size), o + 16 + i * 8); }
    o += size; } };
  walk(8, m.length);
  return Buffer.concat(boxes.filter((b) => b !== moov).flatMap((b) => (b === mdat ? [m, buf.subarray(b.o, b.o + b.size)] : [buf.subarray(b.o, b.o + b.size)])));
}
console.log("done");
// gallery / poster crop of the 360° visualisation (horizon band)
for (const w of [480, 960, 1600]) await sharp(`${PANO}stred-60-viz-4096.webp`).extract({ left: 0, top: 900, width: 4096, height: 1100 }).resize(w).webp({ quality: 78 }).toFile(`${IMG}pano-viz-${w}.webp`);
