// Printable plot sheet ("Exportovat do PDF"): one A4 page with the plot, its price, its situation in the site and slope, payment terms
// and the sales contacts. The browser's print dialog saves it as PDF.
import { renderChrome } from "../site/chrome.js";
import { project as P } from "../projects/pistov/project.js";
import { site, financing } from "../projects/pistov/content.js";
import { esc, img } from "../site/ui.js";
import { m2, STATUS } from "../ui/format.js";
import { plotDims } from "../ui/panel.js";
import { situationSVG, slopeHTML } from "../ui/situation.js";
import { plotCrop } from "../ui/plotcrop.js";
import { LOGO } from "../site/logo.js";

renderChrome({ page: "nabidka", solid: true });
const no = new URLSearchParams(location.search).get("parcela");
const plot = P.plots.find((p) => String(p.no) === no) || P.plots[0];
const kc = (v) => `${v.toLocaleString("cs-CZ")} Kč`;
document.title = `Parcela č. ${plot.no} — Pístov`;

const crop = (key, label) => plotCrop(P, plot, key, label);

const s = STATUS[plot.status], dims = plotDims(P, plot);
document.querySelector("[data-print]").innerHTML = `
  <div class="sheet-tools">
    <p>Tisková verze parcely č. ${plot.no}. V dialogu tisku zvolte <b>Uložit jako PDF</b>.</p>
    <button type="button" class="btn btn--red" data-print-now>Exportovat do PDF <span aria-hidden="true">↓</span></button>
    <a class="link" href="index.html?parcela=${plot.no}">← Zpět na parcelu</a>
  </div>
  <article class="sheet">
    <header class="sheet__head">
      <span class="sheet__logo">${LOGO}</span>
      <img class="sheet__partner" src="${site.seller.logo.darkTrim}" alt="${esc(site.seller.brand)}" width="636" height="267">
    </header>
    <div class="sheet__title">
      <p class="eyebrow">Stavební parcela · Pístov u Jihlavy</p>
      <h1>Parcela č. ${plot.no}</h1>
      <p class="sheet__status sheet__status--${plot.status}"><i class="sw sw--${plot.status}" aria-hidden="true"></i>${s.long}</p>
    </div>
    <dl class="sheet__facts">
      <div><dt>Výměra</dt><dd>${m2(plot.area)}</dd></div>
      <div><dt>Cena pozemku</dt><dd>${kc(plot.price)}</dd><small>${P.pricing.perM2.toLocaleString("cs-CZ")} Kč/m² vč. DPH</small></div>
      <div><dt>Šířka × délka</dt><dd>${dims ? `cca ${dims} m` : "—"}</dd><small>orientačně ze situačního plánu</small></div>
      <div><dt>Rezervační poplatek</dt><dd>${kc(financing.reservationFee)}</dd><small>doplatek po kolaudaci</small></div>
    </dl>
    <div class="sheet__crops">${crop("aerial", "Letecký pohled")}<figure class="sheet__crop sheet__situ">${situationSVG(P, plot)}<figcaption>Situace · sever nahoře · vrstevnice po 1 m · šipka = směr spádu</figcaption></figure></div>
    <section class="sheet__block sheet__slope"><h2>Svažitost</h2>${slopeHTML(plot)}</section>
    <section class="sheet__contact">
      <div class="sheet__contact-head"><p class="sheet__kicker">Prodej parcel</p><h2>Ozvěte se nám</h2><p>Rádi vám parcelu č. ${plot.no} ukážeme přímo na místě a provedeme vás rezervací i financováním.</p></div>
      <div class="sheet__people">${site.contacts.map((p) => `
        <div class="sheet__person">
          <img src="${img(p.photo, "s")}" alt="${esc(p.name)}" width="96" height="120">
          <div><p class="sheet__pname">${esc(p.name)}</p><p class="sheet__prole">${esc(p.role)}</p>
            <p class="sheet__pline">${esc(p.phone)}</p><p class="sheet__pline">${esc(p.email)}</p></div>
        </div>`).join("")}</div>
    </section>
    <footer class="sheet__foot">
      <div class="sheet__foot-brands"><span class="sheet__logo sheet__logo--sm">${LOGO}</span><img class="sheet__partner sheet__partner--sm" src="${site.seller.logo.darkTrim}" alt="${esc(site.seller.brand)}" width="636" height="267"></div>
      <div class="sheet__foot-info"><p><b>${esc(site.seller.brand)}</b> · ${esc(site.seller.address)} · ${esc(site.seller.web.replace(/^https?:\/\//, ""))}</p>
        <p>Developer ${esc(site.developer.name)} · Vytištěno ${new Date().toLocaleDateString("cs-CZ")} z webu projektu Pístov</p>
        <p class="sheet__fine">Výměra a umístění jsou orientační podle situačního plánu; konečná výměra a cena se určí podle zápisu v katastru. Ceny vč. DPH.</p></div>
    </footer>
  </article>`;

document.querySelector("[data-print-now]").addEventListener("click", () => print());
// open the print dialog by itself once the images are in (the button stays for a second try)
const srcs = [...document.querySelectorAll(".sheet img")].map((i) => i.src).concat([...document.querySelectorAll(".sheet image")].map((i) => i.getAttribute("href")));
Promise.all(srcs.map((u) => new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = u; }))).then(() => setTimeout(() => print(), 500));
