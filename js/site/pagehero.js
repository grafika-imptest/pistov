// Facts strip under the studio photo page hero ([data-pagehero-stats], tools/build-studio.mjs) – same look as the
// home hero stats. Returns false when the page has no such hero (atelier edition), so the page keeps its own strip.
import { esc } from "./ui.js";

export function heroStats(items) {
  const el = document.querySelector("[data-pagehero-stats]");
  if (!el) return false;
  el.style.setProperty("--n", Math.min(items.length, 4));
  el.innerHTML = items.map(([big, label, small]) => `<div>${label ? `<dt>${esc(label)}</dt>` : ""}<dd><b>${esc(big)}</b>${small ? `<small>${esc(small)}</small>` : ""}</dd></div>`).join("");
  return true;
}
