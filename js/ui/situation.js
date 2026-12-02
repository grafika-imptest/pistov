// Situation preview of one plot within the whole site (site plan geometry + 1 m contours + north arrow) and its slope
// read from the existing terrain (DMR 5G, tools/build-terrain.mjs). Shared by the plot card and the PDF sheet.
import { bbox, toPath } from "../core/geometry.js";
import { TERRAIN } from "../projects/pistov/terrain.generated.js";

const ROUGH = 0.6;            // m – above this the terrain inside the plot is too uneven (heaps, fills) to state a slope
const CLASSES = [[3, "téměř rovinatý"], [6, "mírný svah"], [10, "svah"], [Infinity, "výraznější svah"]];
const nf = (v, d = 1) => v.toLocaleString("cs-CZ", { maximumFractionDigits: d });

export const terrainOf = (plot) => TERRAIN.plots[plot.no] || null;
export const slopeKnown = (t) => t && t.rough < ROUGH;
export const slopeClass = (s) => CLASSES.find(([max]) => s < max)[1];

/** plan px per metre and the plan direction of a compass bearing (planToMetres inverted: u = a e + b n, v = b e − a n) */
function planDir(geo, bearing) {
  const r = bearing * Math.PI / 180, e = Math.sin(r), n = Math.cos(r);
  return [geo.a * e + geo.b * n, geo.b * e - geo.a * n];
}

let box;
/** SVG of the whole site with the plot highlighted, the contours, the downhill arrow, a north arrow and a 50 m bar */
export function situationSVG(P, plot, { cls = "situ" } = {}) {
  const G = P.planGeoref, plots = P.plots.filter((p) => p.geometry);
  box = box || bbox(plots.flatMap((p) => p.geometry.plan));
  const pad = 90, x = box.x - pad, y = box.y - pad, w = box.w + pad * 2, h = box.h + pad * 2;
  const pxm = Math.hypot(G.a, G.b);                                        // plan px per metre
  const north = Math.atan2(G.b, G.a) * 180 / Math.PI;                    // clockwise from "up"
  const t = terrainOf(plot), c = plot.label.plan;
  let fall = "";
  if (slopeKnown(t)) {
    const d = planDir(G, t.bearing), L = 15 * pxm, s = Math.hypot(...d), u = [d[0] / s, d[1] / s];
    const a = [c[0] - u[0] * L * 0.5, c[1] - u[1] * L * 0.5], b = [c[0] + u[0] * L * 0.5, c[1] + u[1] * L * 0.5];
    const hd = 60, side = [-u[1], u[0]];
    fall = `<g class="situ__fall"><line x1="${a[0]}" y1="${a[1]}" x2="${b[0] - u[0] * hd * 0.6}" y2="${b[1] - u[1] * hd * 0.6}"/>
      <path d="M${b[0]} ${b[1]}L${b[0] - u[0] * hd + side[0] * hd * 0.55} ${b[1] - u[1] * hd + side[1] * hd * 0.55}L${b[0] - u[0] * hd - side[0] * hd * 0.55} ${b[1] - u[1] * hd - side[1] * hd * 0.55}Z"/></g>`;
  }
  const bar = 50 * pxm, bx = x + w - bar - 60, by = y + h - 70;
  const nx = x + 130, ny = y + 270;
  return `<svg class="${cls}" viewBox="${x} ${y} ${w} ${h}" role="img" aria-label="Situace: poloha parcely ${plot.no} v lokalitě, sever nahoře${slopeKnown(t) ? `, terén klesá ${t.dirText}` : ""}">
    <g class="situ__contours">${TERRAIN.contours.map((k) => `<path d="${k.d}"${k.major ? ` class="is-major"` : ""}/>`).join("")}</g>
    <g class="situ__plots">${plots.map((p) => `<path d="${toPath(p.geometry.plan)}"${p === plot ? ` class="is-sel"` : ""}/>`).join("")}</g>
    ${plot.geometry ? "" : `<circle class="is-sel" cx="${c[0]}" cy="${c[1]}" r="40"/>`}
    ${fall}
    <text class="situ__no" x="${c[0]}" y="${c[1] - 60}" text-anchor="middle">${plot.no}</text>
    <g class="situ__north"><g transform="translate(${nx} ${ny}) rotate(${north.toFixed(1)}) scale(2)"><path d="M0 -70L26 30L0 14L-26 30Z"/><path class="is-half" d="M0 -70L0 14L-26 30Z"/></g><text x="${nx}" y="${ny - 165}" text-anchor="middle">S</text></g>
    <g class="situ__bar"><path d="M${bx} ${by}h${bar}"/><path d="M${bx} ${by - 12}v24M${bx + bar} ${by - 12}v24"/><text x="${bx + bar / 2}" y="${by - 22}" text-anchor="middle">50 m</text></g>
  </svg>`;
}

/** terrain profile along the fall line, heights 1,5× exaggerated so a few metres stay readable */
function profileSVG(t) {
  const W = 300, H = 92, k = (W / t.length) * 1.5, mid = H * 0.5;
  const pts = t.profile.map((h, i) => [(i / (t.profile.length - 1)) * W, Math.max(6, Math.min(H - 6, mid - h * k))]);
  const line = pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join("");
  return `<svg class="slope__profile" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <path class="slope__ground" d="${line}L${W} ${H}L0 ${H}Z"/><path class="slope__line" d="${line}"/></svg>`;
}

/** slope figure, its class on a 4-step scale, direction, height difference and the profile */
export function slopeHTML(plot) {
  const t = terrainOf(plot);
  if (!t) return "";
  const src = `Odečteno ze stávajícího terénu podle digitálního modelu reliéfu ČÚZK (DMR 5G), orientačně. Výškové osazení domu určí projekt.`;
  if (!slopeKnown(t)) return `<div class="slope slope--na"><p class="slope__big">—</p><p class="slope__text">Model terénu je na této parcele nerovný (např. navážky), sklon proto neuvádíme. Údaj ověříme s projektantem.</p><p class="hint">${src}</p></div>`;
  const at = Math.min(t.slope, 14) / 14 * 100;
  return `<div class="slope">
      <div class="slope__head">
        <p class="slope__big">cca ${nf(Math.round(t.slope), 0)} %</p>
        <p class="slope__class"><b>${slopeClass(t.slope)}</b><span>terén klesá ${t.dirText}</span></p>
      </div>
      <div class="slope__scale" aria-hidden="true"><i></i><i></i><i></i><i></i><b style="left:${at.toFixed(0)}%"></b></div>
      <div class="slope__legend" aria-hidden="true"><span>rovina</span><span>3 %</span><span>6 %</span><span>10 %+</span></div>
      <figure class="slope__fig">${profileSVG(t)}<figcaption><span>výš</span><span>řez ve směru spádu · ${t.length} m · výška 1,5× zvětšena</span><span>níž</span></figcaption></figure>
      <dl class="slope__facts">
        <div><dt>Převýšení</dt><dd>cca ${nf(t.drop)} m</dd></div>
        <div><dt>Spád</dt><dd>${t.dirText}</dd></div>
        <div><dt>Nadm. výška</dt><dd>cca ${t.z}&nbsp;m&nbsp;n.&nbsp;m.</dd></div>
      </dl>
      <p class="hint">${src}</p>
    </div>`;
}
