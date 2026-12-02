// Generates the studio edition (/studio/*.html). Same content and scripts as the ateliér pages, its own look
// (css/studio.css) and three own pages: home (tools/studio/home.html), offer (the explorer app taken from
// index.html, so both editions always run the same configurator) and house types. usage: node build-studio.mjs
import fs from "node:fs";
import { pages } from "./site-pages.mjs";

const index = fs.readFileSync("../atelier.html", "utf8");
const cut = (from, to) => { const a = index.indexOf(from), b = index.indexOf(to, a + from.length); if (a < 0 || b < 0) throw new Error(`index.html: ${from}`); return index.slice(a, b); };
const defs = cut("<!-- shared SVG defs", "\n\n  <header");
const explorer = cut("<!-- ===================== EXPLORER", "    <!-- ===================== PROJECT");
const enquiry = cut("<!-- ===================== ENQUIRY", "  </main>").replace(/<p class="eyebrow">\d+ — Poptávka<\/p>/, '<p class="eyebrow">Poptávka</p>');
const dialog = cut('<dialog class="detail"', "</dialog>") + "</dialog>";

const head = (p) => `<!doctype html>
<html lang="cs" data-edition="studio">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <base href="../">
  <title>${p.title}</title>
  <meta name="description" content="${p.desc}">
  <meta name="theme-color" content="#0d0e0d">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:wght@400;500;600;700&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
${p.preload || ""}  <link rel="stylesheet" href="css/tokens.css?v=${V}">
  <link rel="stylesheet" href="css/app.css?v=${V}">
  <link rel="stylesheet" href="css/pages.css?v=${V}">
  <link rel="stylesheet" href="css/studio.css?v=${V}">
  <link rel="icon" type="image/svg+xml" href="assets/brand/favicon.svg">
</head>`;

const page = (p) => `${head(p)}
<body class="${p.bodyClass || "subpage"} studio" data-page="${p.id}">
  <a class="skip-link" href="#obsah">Přeskočit na obsah</a>
${p.defs ? `  ${defs}\n` : ""}  <header class="topbar" data-topbar></header>
  <main id="obsah">
${p.main}
  </main>
  <footer data-site-footer></footer>
${p.after || ""}  <script type="module" src="${p.script}?v=${V}"></script>
</body>
</html>
`;

// cache-busting stamp for stylesheets and page scripts (GitHub Pages caches ~10 min, browsers longer)
const V = new Date().toISOString().slice(0, 16).replace(/[^0-9]/g, "");
const out = [];
const write = (file, html) => { fs.writeFileSync(`../studio/${file}`, html); out.push(file); };
fs.mkdirSync("../studio", { recursive: true });

// ---- subpages: identical containers, studio page hero
// tool pages (favourites, comparison): a slim header, the tool itself matters
const COMPACT = new Set(["porovnani.html", "oblibene.html"]);
// photo heroes of the studio subpages (11/2026 client feedback: the pages looked too white and unfinished at the top)
const PHOTO = {
  "financovani.html": ["life-garden", "Rodina na zahradě rodinného domu – ilustrační vizualizace", "60% 55%"],
  "lokalita.html": ["drone-ponds", "Dronový snímek lokality s rybníky, v pozadí Jihlava", "50% 60%"],
  "developer.html": ["aerial-empty", "Vizualizace připravených parcel s komunikacemi", "50% 45%"],
  "prodejce.html": ["hv-branch-jihlava", "Pobočka Horák & Vetchý reality v Jihlavě", "50% 50%"],
  "domy.html": ["A-garden-larch", "Typový dům A – vizualizace TAM architekti", "50% 60%"],
  // first frame of the intro film v4 (12/2026): the prepared plots from the drone
  "kontakty.html": ["plots-drone", "Vizualizace připravených parcel z dronu", "50% 55%"],
};
const SIZES = { "aerial-empty": [1400, 2200], "life-garden": [960, 1600, 2048], "plots-drone": [960, 1600, 1920] };
const photoHero = (file, inner) => {
  const [name, alt, pos] = PHOTO[file], w = SIZES[name] || [960, 1600];
  return `    <section class="pagehero pagehero--photo">
      <div class="pagehero__bg"><img src="assets/img/${name}-${w.at(-1)}.webp" srcset="${w.map((x) => `assets/img/${name}-${x}.webp ${x}w`).join(", ")}" sizes="100vw" alt="${alt}" style="object-position:${pos}" fetchpriority="high" decoding="async"></div>
      <div class="wrap pagehero__grid">
${inner}
      </div>
      <dl class="wrap pagehero__stats" data-pagehero-stats></dl>
    </section>
`;
};

for (const p of pages) {
  const crumbs = `<nav class="crumbs" aria-label="Drobečková navigace"><a href="index.html">Pístov</a><span aria-hidden="true">/</span><span>${p.h1}</span></nav>`;
  const photo = PHOTO[p.file] && !p.noHero;
  // with a photo hero the map of the locality moves to the top of the page body
  const map = photo && p.heroMap ? `<div class="wrap lokmap"><div class="pagehero__map" ${p.heroMap}></div></div>` : "";
  const hero = photo ? photoHero(p.file, `        <div>${crumbs}<p class="eyebrow">${p.eyebrow}</p><h1 class="pagehero__title">${p.h1}</h1></div>
        <p class="lead">${p.lead}</p>`) : p.noHero ? "" : `    <section class="pagehero${COMPACT.has(p.file) ? " pagehero--compact" : ""}">
      <div class="wrap pagehero__grid${p.heroMap ? " pagehero__grid--map" : ""}">
        <div><nav class="crumbs" aria-label="Drobečková navigace"><a href="index.html">Pístov</a><span aria-hidden="true">/</span><span>${p.h1}</span></nav>
        <p class="eyebrow">${p.eyebrow}</p><h1 class="pagehero__title">${p.h1}</h1>${p.heroMap ? `<p class="lead">${p.lead}</p>` : ""}</div>
        ${p.heroMap ? `<div class="pagehero__map" ${p.heroMap}></div>` : `<p class="lead">${p.lead}</p>`}
      </div>
${p.heroImage ? `      <div class="pagehero__media pagehero__media--${p.heroImage}" aria-hidden="true"></div>\n` : ""}    </section>
`;
  write(p.file, page({ ...p, title: `${p.title} — Pístov`, script: `js/pages/${p.file.replace(".html", "")}.js`,
    main: `${hero}    <section class="section pagebody${photo ? " pagebody--photo" : ""}">
      ${map}${p.body}
    </section>` }));
}

// ---- home
write("index.html", page({
  id: "home", title: "Pístov — parcely a rodinné domy u Jihlavy", bodyClass: "s-homepage",
  desc: "62 parcel pro rodinné domy v Pístově u Jihlavy. Vyberte si parcelu a postavte na ní dům podle svých představ.",
  preload: `  <link rel="preload" as="image" href="assets/video/hero-loop-poster.webp?v=4" fetchpriority="high">\n`,
  main: fs.readFileSync("studio/home.html", "utf8"), script: "js/studio/home.js",
}));

// ---- offer: the explorer app of the home page, enquiry and house detail dialog
write("nabidka.html", page({
  id: "nabidka", title: "Nabídka parcel — Pístov", bodyClass: "s-app", defs: true,
  desc: "Interaktivní mapa 62 parcel v Pístově: výměry, stav, typové domy, které lze na parcelu postavit, a vizualizace domu přímo na parcele.",
  main: `    <h1 class="sr-only">Nabídka parcel a domů</h1>\n${explorer}${enquiry}`, after: `  ${dialog}\n`, script: "js/main.js",
}));

// ---- house types
write("domy.html", page({
  id: "domy", title: "Typové domy A–D — Pístov",
  desc: "Čtyři typové domy od TAM architekti: dispozice, obestavěné plochy, materiálová řešení a parcely, na které je lze postavit.",
  main: `${photoHero("domy.html", `        <div><nav class="crumbs" aria-label="Drobečková navigace"><a href="index.html">Pístov</a><span aria-hidden="true">/</span><span>Typové domy</span></nav>
        <p class="eyebrow">Typové domy · TAM architekti</p><h1 class="pagehero__title">Čtyři domy, jedna architektonická řeč</h1></div>
        <p class="lead">Inspirace pro váš dům: typy A až D s dispozičními a materiálovými variantami. Na parcele si ale můžete postavit jakýkoli dům podle svého – vlastní projekt nebo dům od libovolného dodavatele.</p>`)}    <div data-s-houses></div>`,
  script: "js/studio/domy.js",
}));

console.log(out.length, "studio pages:", out.join(", "));
