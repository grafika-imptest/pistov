// Fills every [data-site] with the aerial visualisation and, optionally, the plot outlines from the web's own data
// (js/projects/pistov/plots.generated.js, px of the 4356 × 2450 render) – the image and the lines share one SVG
// viewBox, so they stay aligned at any crop.
//   data-site="empty|built"   base image (prepared plots / built-up)
//   data-lines="1"            white plot outlines      data-fill="1"  light plot fill
//   data-focus="x,y,w,h"      crop (fractions of the image), default the whole render
//   data-pick="12"            highlight one plot (brick)
import { plotsSource, AERIAL_SIZE } from "../js/projects/pistov/plots.generated.js";

const [W, H] = AERIAL_SIZE;
const SRC = { empty: "../assets/img/aerial-empty-2200.webp", built: "../assets/img/aerial-2200.webp" };

for (const el of document.querySelectorAll("[data-site]")) {
  const f = (el.dataset.focus || "0,0,1,1").split(",").map(Number);
  const vb = [f[0] * W, f[1] * H, f[2] * W, f[3] * H].map((v) => v.toFixed(0)).join(" ");
  const lw = Number(el.dataset.lw || 3);
  const pick = el.dataset.pick;
  const polys = el.dataset.lines ? plotsSource.map((p) => {
    const on = String(p.no) === pick;
    const fill = on ? "rgba(185,74,40,.55)" : el.dataset.fill ? "rgba(255,255,255,.14)" : "none";
    return `<polygon points="${p.geometry.aerial.map((q) => q.join(",")).join(" ")}" fill="${fill}" stroke="${on ? "#b94a28" : "#fff"}" stroke-width="${on ? lw * 2 : lw}" stroke-linejoin="round"/>`;
  }).join("") : "";
  const nums = el.dataset.nums ? plotsSource.map((p) => `<text x="${p.label.aerial[0]}" y="${p.label.aerial[1] + 14}" font-family="IBM Plex Mono, monospace" font-size="40" fill="#fff" text-anchor="middle">${p.no}</text>`).join("") : "";
  el.innerHTML = `<svg viewBox="${vb}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Letecká vizualizace lokality Pístov${el.dataset.lines ? " s hranicemi parcel" : ""}">
    <image href="${SRC[el.dataset.site] || SRC.empty}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none"/>${polys}${nums}</svg>`;
}
