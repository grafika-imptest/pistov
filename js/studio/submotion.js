// Studio subpages: the same text reveals as on the home page, applied automatically (no markup per page needed).
// Headings rise word by word, eyebrows / leads / cards fade up (siblings staggered), images settle.
// Runs after the page script has rendered its content and again on load for content that arrives later.
// Content stays visible without JS, with reduced motion and without IntersectionObserver (see motion.js).
import { reveal } from "./motion.js";

const LINES = ".pagehero__title, main .h2, main .h3:not(label .h3), .article__title";
const IN = [
  ".pagehero .crumbs", ".pagehero .eyebrow", ".pagehero .lead", ".pagehero__logo", ".pagehero .social", ".pagehero__stats > div",
  "main .sechead .eyebrow", "main .sechead .lead", "main .section > .wrap > .eyebrow", ".lokstory__head > :not(.h2)",
  ".people > *", ".contacts__cards > *", ".contacts__map", ".devfacts > li", ".devvalues > li", ".devservices > *", ".devprojects > *",
  ".devbranches > *", ".devcontact", ".finterms > div", ".plan > li", ".steps > *", ".findocs > *", ".finhelp__text > :not(.h2)",
  ".finhelp > .person", ".calcwrap", ".lokstory__blocks > article", ".lokpage .picto > li", ".lokmap", ".newsgrid > *", ".gallery > *",
  ".accordion > *", ".faqpage__more", ".s-house__text > *", ".hp-more", ".contacts__form > div > :not(.h2)",
].join(", ");
const REVEAL = ".devfounders, .s-house figure, .article figure";
const SKIP = ".sheet, .printpage, form, .form, [data-s-in], [data-s-lines]"; // print sheet, forms and anything already tagged

function tag(root = document) {
  let n = 0;
  for (const el of root.querySelectorAll(LINES)) {
    // only plain-text headings – word splitting would drop links or icons inside
    if (el.closest(SKIP) || el.hasAttribute("data-s-lines") || [...el.children].some((c) => c.tagName !== "BR")) continue;
    el.setAttribute("data-s-lines", ""); n++;
  }
  for (const el of root.querySelectorAll(IN)) {
    if (el.closest(SKIP) && !el.matches(".contacts__form > div > *")) continue;
    if (el.hasAttribute("data-s-in")) continue;
    el.setAttribute("data-s-in", "");
    // stagger siblings of a list / grid a little (max ~0.4 s)
    const i = [...el.parentElement.children].indexOf(el);
    if (i > 0) el.style.transitionDelay = `${Math.min(i, 6) * 70}ms`;
    n++;
  }
  for (const el of root.querySelectorAll(REVEAL)) if (!el.hasAttribute("data-s-reveal") && el.querySelector("img")) { el.setAttribute("data-s-reveal", ""); n++; }
  return n;
}

export function subpageMotion() {
  const body = document.body;
  if (body.classList.contains("s-homepage") || body.classList.contains("s-app") || body.dataset.page === "tisk") return;
  const run = () => { if (tag()) reveal(); };
  setTimeout(run, 0);
  addEventListener("load", () => setTimeout(run, 50), { once: true });
}
