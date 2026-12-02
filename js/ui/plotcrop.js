// The plot in red in a crop of the aerial view, every other plot outlined thinly in white with its number – the look of
// the interactive plot map. Used by the PDF sheet (tisk.js) and the "Můj návrh" panel (panel.js).
export function plotCrop(P, plot, key = "aerial", label = "Letecký pohled", { zoom = 4, caption = true } = {}) {
  const view = P.views.find((v) => v.id === key), pts = plot.geometry ? plot.geometry[key] : [plot.label[key]];
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 60) * zoom, w = span, h = span * 0.75;
  const vx = cx - w / 2, vy = cy - h / 2, fs = (span / 30).toFixed(1);
  const src = view.sources[Math.min(2, view.sources.length - 1)][1];
  const poly = (q) => q.map((p) => p.join(",")).join(" ");
  // neighbours: every other plot whose label falls in (or near) the crop
  const inCrop = ([x, y]) => x > vx - w * 0.2 && x < vx + w * 1.2 && y > vy - h * 0.2 && y < vy + h * 1.2;
  const others = P.plots.filter((p) => p !== plot && p.geometry?.[key] && inCrop(p.label[key]));
  const lines = others.map((p) => `<polygon class="crop__other" points="${poly(p.geometry[key])}"/>`).join("");
  const nums = others.filter((p) => { const [x, y] = p.label[key]; return x > vx && x < vx + w && y > vy && y < vy + h; })
    .map((p) => `<text class="crop__no" x="${p.label[key][0]}" y="${p.label[key][1]}" font-size="${fs}">${p.no}</text>`).join("");
  const shape = plot.geometry ? `<polygon class="crop__sel" points="${poly(pts)}"/>` : `<circle class="crop__sel" cx="${pts[0][0]}" cy="${pts[0][1]}" r="40"/>`;
  const own = `<text class="crop__no crop__no--sel" x="${plot.label[key][0]}" y="${plot.label[key][1]}" font-size="${(fs * 1.25).toFixed(1)}">${plot.no}</text>`;
  return `<figure class="sheet__crop"><svg viewBox="${vx.toFixed(0)} ${vy.toFixed(0)} ${w.toFixed(0)} ${h.toFixed(0)}" role="img" aria-label="${label} – parcela č. ${plot.no} a sousední parcely">
    <image href="${src}" x="0" y="0" width="${view.size[0]}" height="${view.size[1]}" preserveAspectRatio="none"/>${lines}${shape}${nums}${own}</svg>${caption ? `<figcaption>${label} · parcela č. ${plot.no} červeně</figcaption>` : ""}</figure>`;
}

