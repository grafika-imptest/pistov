import { renderChrome } from "../site/chrome.js";
import { pois, access, localityStory as S } from "../projects/pistov/content.js";
import { esc } from "../site/ui.js";
import { poiList, poiPicto } from "../site/pois.js";
import { pictoItem } from "../site/people.js";
import { mountLocationMap } from "../site/map.js";
import { heroStats } from "../site/pagehero.js";

renderChrome({ page: "lokalita", solid: true });
const list = poiList();
const poi = (id) => pois.items.find((p) => p.id === id), acc = (icon) => access.find((a) => a.icon === icon);
heroStats([
  [poi("centrum").info.replace(" autem", ""), "centrum Jihlavy", "autem"],
  [poi("skolka").info.replace(" autem", ""), "mateřská škola", "Telečská, autem"],
  ["každou hodinu", "autobus", acc("walk").info],
  ["u pozemků", "cyklostezka", "a silnice I/38 k dálnici D1"],
]);
document.querySelector("[data-poi-access]").innerHTML = access.map(pictoItem).join("");
document.querySelector("[data-poi-grid]").innerHTML = list.map(poiPicto).join("");
document.querySelector("[data-poi-note]").textContent = pois.note;
mountLocationMap(document.querySelector("[data-poi-map]"), { zoom: 15, color: "#b94a28", pois: list });

// the story of the place (AI draft for the client's comments) – above the accessibility pictograms
document.querySelector(".lokpage")?.insertAdjacentHTML("afterbegin", `
  <section class="lokstory" aria-labelledby="lok-story">
    <div class="lokstory__head"><p class="eyebrow">Život v Pístově</p><h2 class="h2" id="lok-story">${esc(S.title)}</h2><p class="lead">${esc(S.lead)}</p><p class="lokstory__draft">${esc(S.draft)}</p></div>
    <div class="lokstory__blocks">${S.blocks.map((b, i) => `<article><span class="lokstory__no">0${i + 1}</span><h3>${esc(b.title)}</h3><p>${esc(b.text)}</p></article>`).join("")}</div>
  </section>`);
