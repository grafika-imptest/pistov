import { renderChrome } from "../site/chrome.js";
import { financing, faq } from "../projects/pistov/content.js";
import { esc, accordion, bindAccordion } from "../site/ui.js";
import { heroStats } from "../site/pagehero.js";
import { personCard, personByEmail, scheduleItems } from "../site/people.js";

renderChrome({ page: "financovani", solid: true });
const ex = financing.calculator.example;
// key terms right in the hero strip (studio); the atelier edition keeps them under the schedule
const zel = personByEmail("zelena@hvreality.cz");
const inHero = heroStats([...financing.terms.map(([k, v, n]) => [v, k, n]), ["Monika Zelená", "pomoc s hypotékou", zel ? zel.phone : ""]]);
const fmt = (v) => new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 0 }).format(Math.round(v));

document.querySelector("[data-financing]").innerHTML = `
  <div class="wrap">
    <div class="sechead sechead--tight" id="harmonogram"><div><p class="eyebrow">Harmonogram</p><h2 class="h2">Kdy co zaplatíte</h2></div><p class="lead">Rezervační poplatek při rezervaci, doplatek kupní ceny až po kolaudaci.</p></div>
    <ol class="plan">${scheduleItems()}</ol>
    ${inHero ? "" : `<dl class="finterms">${financing.terms.map(([k, v, n]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd><p>${esc(n)}</p></div>`).join("")}</dl>`}
    <div class="finhelp">
      <div class="finhelp__text"><p class="eyebrow">Pomoc s hypotékou</p><h2 class="h2">Ověříme, na co dosáhnete</h2>
        <p class="lead">S hypotékou a ověřením možností financování vám pomůže Monika Zelená z Horák & Vetchý. Zavolejte nebo napište – projde s vámi možnosti ještě před rezervací.</p></div>
      ${personCard(personByEmail("zelena@hvreality.cz"), "person person--wide")}
    </div>
    <div class="findocs" id="smlouvy">
      <div><p class="eyebrow">Smlouvy</p><h2 class="h3">Vzory smluv ke stažení</h2><p class="muted">${esc(financing.docsNote)}</p></div>
      <ul>${financing.docs.map((d) => `<li><a class="docfile" href="${d.href}" target="_blank" rel="noopener"><span class="docfile__ic" aria-hidden="true">PDF</span><span><b>${esc(d.title)}</b><small>${esc(d.size)}</small></span><span aria-hidden="true">↓</span></a></li>`).join("")}</ul>
    </div>
    <div class="sechead sechead--tight" id="postup"><div><p class="eyebrow">Postup</p><h2 class="h2">Od výběru parcely po předání pozemku</h2></div><p class="lead">${esc(financing.stepsNote)}</p></div>
    <ol class="steps steps--six">${financing.steps.map((s, i) => `<li class="step"><span class="step__no">${i + 1}</span><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></li>`).join("")}</ol>
  </div>
  <div class="calcwrap section--paper">
    <div class="wrap calc">
      <div>
        <p class="eyebrow">Hypoteční kalkulačka</p>
        <h2 class="h2">Kolik budete měsíčně splácet?</h2>
        <p class="lead">Zadejte cenu pozemku, vlastní zdroje a úrokovou sazbu. Výpočet je orientační (anuitní splátka) a nezahrnuje poplatky ani pojištění.</p>
        <p class="hint">Předvyplněno pro parcelu 600 m² za 6 500 Kč/m² včetně DPH.</p>
      </div>
      <form class="calc__form" data-calc novalidate>
        <div class="field"><label for="c-price">Cena pozemku</label><div class="field__unit"><input id="c-price" name="price" inputmode="numeric" value="${fmt(ex.price)}"><span>Kč</span></div></div>
        <div class="field"><label for="c-own">Vlastní zdroje</label><div class="field__unit"><input id="c-own" name="own" inputmode="numeric" value="${fmt(ex.own)}"><span>Kč</span></div></div>
        <div class="field-row">
          <div class="field"><label for="c-rate">Úroková sazba</label><div class="field__unit"><input id="c-rate" name="rate" inputmode="decimal" value="${String(ex.rate).replace(".", ",")}"><span>% p. a.</span></div></div>
          <div class="field"><label for="c-years">Doba splácení</label><div class="field__unit"><input id="c-years" name="years" type="range" min="5" max="35" value="${ex.years}"><output name="yearsOut">${ex.years} let</output></div></div>
        </div>
        <div class="calc__result" aria-live="polite">
          <p class="calc__label">Měsíční splátka</p><p class="calc__value" data-calc-pay>—</p>
          <dl class="calc__dl"><div><dt>Výše úvěru</dt><dd data-calc-loan>—</dd></div><div><dt>LTV</dt><dd data-calc-ltv>—</dd></div><div><dt>Zaplatíte celkem</dt><dd data-calc-total>—</dd></div></dl>
          <p class="hint" data-calc-warn></p>
        </div>
        <a class="btn btn--red btn--block" href="mailto:zelena@hvreality.cz?subject=Financov%C3%A1n%C3%AD%20parcely%20v%20P%C3%ADstov%C4%9B">Napsat Monice Zelené <span aria-hidden="true">→</span></a>
      </form>
    </div>
  </div>
  <div class="wrap finfaq" id="otazky">
    <div class="sechead sechead--tight"><div><p class="eyebrow">Časté otázky</p><h2 class="h2">Na co se kupující ptají</h2></div><p class="lead">Ceny, platby, harmonogram a pomoc s financováním. <a class="link" href="faq.html">Všechny otázky →</a></p></div>
    <div class="accordion" data-fin-faq></div>
  </div>`;
{
  // FAQ moved here from the homepage (12/2026): prices, payments, schedule, financing help, developer
  const want = ["Kolik stojí", "Kolik se platí při rezervaci", "Pomůžete mi s financováním", "Jaký je harmonogram", "Kdo je developerem"];
  const pick = want.map((w) => faq.findIndex((x) => x.q.includes(w))).filter((i) => i >= 0).map((i) => ({ ...faq[i], id: `fin${i}` }));
  const box = document.querySelector("[data-fin-faq]");
  box.innerHTML = accordion(pick); bindAccordion(box);
}

const f = document.querySelector("[data-calc]");
const num = (s) => Number(String(s).replace(/\s| /g, "").replace(",", ".")) || 0;
function calc() {
  const price = num(f.price.value), own = num(f.own.value), rate = num(f.rate.value) / 100 / 12, n = Number(f.years.value) * 12;
  f.yearsOut.value = `${f.years.value} let`;
  const loan = Math.max(0, price - own);
  const pay = rate ? (loan * rate) / (1 - Math.pow(1 + rate, -n)) : loan / n;
  document.querySelector("[data-calc-pay]").textContent = loan ? `${fmt(pay)} Kč` : "—";
  document.querySelector("[data-calc-loan]").textContent = `${fmt(loan)} Kč`;
  const ltv = price ? (loan / price) * 100 : 0;
  document.querySelector("[data-calc-ltv]").textContent = `${Math.round(ltv)} %`;
  document.querySelector("[data-calc-total]").textContent = loan ? `${fmt(pay * n)} Kč` : "—";
  document.querySelector("[data-calc-warn]").textContent = ltv > 80 ? "Banky obvykle půjčují do 80 % hodnoty nemovitosti (u mladých žadatelů až do 90 %)." : "";
}
f.addEventListener("input", calc);
f.addEventListener("focusout", (e) => { if (["price", "own"].includes(e.target.name)) e.target.value = fmt(num(e.target.value)); });
calc();
