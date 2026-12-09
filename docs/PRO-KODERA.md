# Pístov – podklady pro kodéra

Grafický návrh webu Pístov je postavený jako **funkční statický prototyp**. Slouží jako předloha pro nakódování do CMS.
Platí verze **Studio** (`/studio/`). Kořen repozitáře obsahuje i starší verzi „Ateliér“, ta už se nepoužívá.

- **Živý náhled:** https://grafika-imptest.github.io/pistov/studio/
- **Zdrojové kódy:** https://github.com/grafika-imptest/pistov
- **Stažení jako ZIP:** https://github.com/grafika-imptest/pistov/archive/refs/heads/main.zip

> Stav k 26. 11. 2026 (revize 3 – koncept odsouhlasený klientem).

---

## 1. Stránky

Všechny pod `https://grafika-imptest.github.io/pistov/studio/…`

| Stránka | Soubor | Obsah |
|---|---|---|
| Úvod | `index.html` | hero s videem ve smyčce, nabídka parcel na mapě, život v Pístově, harmonogram, lokalita + panorama 360°, proč Pístov, kdo za projektem stojí, financování + FAQ, aktuality, závěrečné CTA |
| Nabídka parcel | `nabidka.html` | interaktivní aplikace: letecký pohled s parcelami, filtry, detail parcely, typové domy, „Můj návrh“ s animací výstavby, panoramata 360° |
| Typové domy | `domy.html` | domy A–D (inspirace, nelze objednat) |
| Lokalita | `lokalita.html` | mapa, dostupnost, body zájmu (piktogramy) |
| Galerie | `galerie.html` | vizualizace, dron, výkresy; filtr `?kategorie=` |
| Financování | `financovani.html` | harmonogram plateb, rezervační poplatek, kalkulačka splátky, vzory smluv (PDF) |
| Developer | `developer.html` | START Zelený (stavební firma, reference) |
| Prodejce | `prodejce.html` | Horák & Vetchý reality |
| Kontakty | `kontakty.html` | makléři, prodejce, developer, mapa, poptávkový formulář |
| FAQ | `faq.html` | časté otázky |
| Aktuality | `aktuality.html`, `aktualita.html?id=…` | novinky |
| Oblíbené / Porovnání | `oblibene.html`, `porovnani.html` | uložené parcely a domy (localStorage) |
| PDF list parcely | `tisk.html?parcela=12` | tisková A4 verze detailu parcely („Exportovat do PDF“) |
| Ochrana osobních údajů | `ochrana-osobnich-udaju.html` | zásady + cookies |

Sdílitelné URL nabídky: `nabidka.html?parcela=12&rezim=navrh&dum=A&stav=dum`, `?pohled=pano&stanoviste=stred-60`,
ukázka stavů parcel (rezervovaná / prodaná): `?demo=stavy`.

---

## 2. Technologie a spuštění

- Čisté HTML + CSS + JavaScript (ES moduly), **bez frameworku a bez buildu v prohlížeči**. Knihovny: Leaflet (mapa), Lenis (jen Ateliér) – ve `assets/vendor/`.
- Lokálně: Node ≥ 20

```bash
npm run dev     # http://localhost:5291/studio/
npm test        # testy dat a logiky
```

- **HTML stránky v `studio/` se needitují ručně** – generují se ze šablon:
  - úvod: `tools/studio/home.html` → `studio/index.html`
  - podstránky: `tools/site-pages.mjs`
  - nabídka: blok aplikace z `index.html` (kořen)

```bash
cd tools && node build-pages.mjs && node build-studio.mjs
```

- Studio stránky mají `<base href="../">` – všechny cesty jsou relativní ke kořeni repozitáře.

---

## 3. Struktura

```
studio/*.html                  vygenerované stránky verze Studio
css/tokens.css                 design tokeny (sdílené)
css/app.css                    komponenty aplikace nabídky (mapa, panel, stage, panorama)
css/pages.css                  hlavička, menu, patička, cookies, podstránky
css/studio.css                 vzhled Studia (přemapované tokeny + layout všech sekcí)
js/main.js                     aplikace nabídky (nabidka.html)
js/studio/home.js              úvodní stránka (hero video, mapa parcel, sekce)
js/studio/domy.js              stránka typových domů
js/pages/*.js                  skript každé podstránky
js/site/                       společné: chrome.js (hlavička/menu/patička), people.js, map.js, ui.js…
js/ui/                         komponenty aplikace: explorer, panel, stage (Můj návrh), catalog, detail, enquiry
js/core/                       engine: viewer (pan/zoom), plotLayer (SVG parcel), panorama (WebGL 360°),
                               timelapse (přehrávač výstavby), compat (typologie), store (stav ↔ URL)
js/projects/pistov/            DATA projektu – viz kapitola 4
assets/img/                    obrázky (webp ve více šířkách: name-480/960/1600.webp …)
assets/video/                  hero video (hero-loop-1080.mp4, hero-loop-720.mp4, poster)
assets/timelapse/              animace výstavby domů A–D (A.mp4 … D.mp4)
assets/pano/                   panoramata 360° (1024/4096/8192 px)
assets/docs/                   vzory smluv (PDF)
tools/                         skripty pro přípravu dat a obrázků (nejsou potřeba pro provoz webu)
podklady/                      zdrojové podklady od klienta – NENÍ v repozitáři, předá se zvlášť
```

---

## 4. Data (co bude v CMS)

Veškerý obsah je oddělený od šablon v `js/projects/pistov/`:

| Soubor | Obsah | V CMS jako |
|---|---|---|
| `plots.generated.js` | 62 parcel: číslo, výměra, stav, cena, obrys v plánu a v leteckém pohledu, poloha popisku | kolekce Parcely (stav a cena editovatelné; obrysy jsou souřadnice v px obrázku 4356×2450) |
| `project.js` | cena 6 500 Kč/m², pohledy, hero video, panoramata | nastavení projektu |
| `content.js` | aktuality, FAQ, financování (poplatek 400 000 Kč, kroky, vzory smluv), harmonogram, kontakty, prodejce, developer, body zájmu, galerie | kolekce Aktuality, FAQ, Kontakty, Galerie… |
| `houseTypes.js` | typy domů A–D, dispozice, plochy | kolekce Typové domy |
| `houseVariants.js` | materiálové varianty, rendery, animace výstavby (`timelapse`) | varianty u typu domu |
| `plotHouseCompatibility.js` | typologie: parcely 18–27 a 41–50 jen dům C, ostatní A–D | vazba parcela ↔ povolené typy |
| `statusOverrides.demo.js` | ukázkové stavy pro `?demo=stavy` | nepřenášet |

- **Stav parcely**: `available` (volná) / `reserved` (rezervovaná) / `sold` (prodaná) – barevné odlišení na mapě, filtry, počty.
- **Cena parcely** = výměra × 6 500 Kč (vč. DPH).
- **Facebook / Instagram** (`content.js` → `site.seller.social` a `site.contacts[].social`) jsou zatím prázdné → ikony bez odkazu; adresy doplní klient.
- Poptávkový formulář **nemá backend** (jen validace a ukázkové potvrzení) – napojit v CMS.

---

## 5. Klíčové funkce k zachování

1. **Mapa parcel (letecký pohled)** – SVG polygony nad obrázkem, hover / klik / klávesnice, stav barvou nebo šrafou, filtry ceny a stavu, pan + zoom, okolí při oddálení (`aerial-surround`).
2. **Detail parcely** (pravý panel) – výměra, cena, rozměry, stav, **situace a svažitost**, typy domů podle typologie, oblíbené, porovnání, Export do PDF, poptávka. Karta ani PDF nemají harmonogram (data by mohla zastarat).
   - Situace (`js/ui/situation.js`): celá lokalita ze situačního plánu, vybraná parcela, vrstevnice po 1 m, šipka spádu, severka a měřítko 50 m. Stejné SVG je v PDF (`tisk.html`).
   - Svažitost: sklon v % (proložená rovina), třída (rovina < 3 % · mírný svah < 6 % · svah < 10 % · výraznější), směr spádu, převýšení, nadmořská výška a profil terénu ve směru spádu. Data `js/projects/pistov/terrain.generated.js` z výškového modelu **DMR 5G (ČÚZK)** – generuje `cd tools && node build-terrain.mjs` (stáhne rastr z veřejné služby ČÚZK do `podklady/terrain`). Jde o stávající terén, orientačně; kde je terén uvnitř parcely nerovný (navážky, σ ≥ 0,6 m: parcely 8, 9, 16, 20, 21), sklon se neuvádí.
3. **Můj návrh** – parcela ↔ parcela + dům. Animace výstavby (video) se přehraje při zobrazení domu; při změně domu na stejné parcele starý dům „zajede do země“ a nový roste od prázdné parcely (`timelapse.plotAt` = 3,8 s).
4. **Panorama 360°** – WebGL; stanoviště „Střed 60 m“ má vizualizaci zastavěnosti (výchozí), ostatní dronové „Dnes“. Hranice parcel se do panoramatu promítají. Ve vizualizaci (Střed 60 m) jsou obrysy obkreslené přímo na namalované čáry: `tools/fit-pano-viz-pose.mjs` napasuje kameru renderu na terén (DMR 5G) a každou hranu usadí na střed čáry → `js/projects/pistov/pano-viz-plots.generated.js` (rohy jako [yaw°, pitch°]). Při nové verzi vizualizace stačí skript spustit znovu. Obrysy v situačním plánu sedí na středu čar díky `tools/snap-plan-lines.mjs`.
5. **Hero video** – kompaktní claim (`.s-hero--compact`, `?hero=puvodni` ukáže původní velký), smyčka, bez zvuku, `autoplay muted playsinline` (bez `autoplay` atributu Chrome video nespustí), pauza mimo obrazovku, při `prefers-reduced-motion` / úspoře dat jen poster.
6. **Hudba v hero** (volitelná) – tlačítko „Pustit hudbu“ se zobrazí, jen když je v `project.heroMusic` stopa (`{ src }`). Nikdy nehraje sama, náběh hlasitosti na 35 %, pauza ve skrytém panelu. Stopa `assets/audio/hero-music.mp3` (2:13, 128 kb/s) vygenerovaná v Magnificu (Google Lyria 3 Pro).
7. **Podstránky Studio** – Domy, Lokalita, Financování, Developer, Prodejce mají tmavé hero s fotkou a pruh klíčových údajů jako úvod (`.pagehero--photo`, fotky v `PHOTO` v `tools/build-studio.mjs`, údaje plní `js/site/pagehero.js` z dat). Lokalita má navíc text „Život v Pístově“ (`localityStory` v `content.js`, **návrh AI ke schválení**).
8. **Oblíbené a porovnání** – localStorage, ikony v hlavičce.
9. **Přístupnost** – fokus, ovládání klávesnicí, `prefers-reduced-motion`, alt texty.

---

## 6. Design

- **Písma** (Google Fonts): **Schibsted Grotesk** (nadpisy, čísla), **Inter** (text, tlačítka), **IBM Plex Mono** (drobné popisky / eyebrow).
- **Barvy**: tokeny v `css/studio.css` (`--s-*`), akcent červená cihla `#b94a28`, světle šedý podklad sekcí `--s-bg-2: #f4f5f6`, tmavé sekce `--s-dark`.
- **Mezery sekcí**: `--s-pad: clamp(64px, 7vw, 112px)`.
- **Logo**: `js/site/logo.js` (inline SVG), favicon `assets/brand/favicon.svg`; logo prodejce H&V `assets/img/hv-logo-*`.
- Responzivita: hlavní zlomy 1000 px a 760 px.

---

## 7. Obrázky a videa

- Obrázky jsou ve formátu WebP ve více šířkách, v HTML přes `srcset` (`assets/img/<nazev>-<šířka>.webp`).
- Hero video: `hero-loop-1080.mp4` (desktop) / `hero-loop-720.mp4` (mobil), H.264, bez zvuku, `faststart`; od 2. 12. 2026 verze v4 (39 s, z `podklady/video/Pístov – úvodní video_v4.mp4`), v odkazech `?v=4` kvůli cache.
- Animace výstavby: `assets/timelapse/A–D.mp4` (1080p, 7,1 s). Server musí podporovat **HTTP Range** (kvůli přetáčení na 3,8 s) – GitHub Pages i běžné hostingy ano.
- Materiálové varianty domů = finální rendery FIN upravené v Magnificu (jen fasáda, střecha, obklad; `tools/build-materials.mjs`, originály 2752 px v `podklady/materialy-magnific`). Skript každou variantu **přiloží na FIN render** (měřítko + posun podle korelace hran), aby dům při přepnutí materiálu zůstal na stejném místě. V konfigurátoru se při změně materiálu na stejné parcele animace výstavby nepouští – nový obrázek se jen prolne (700 ms, `TimelapseStage._swapMaterial`).
- Originály ve vysokém rozlišení (vizualizace 4356 px, panorama 14 400 px, rendery 3840 px) jsou v `podklady/` – předají se zvlášť.

---

## 8. Otevřené body

- Adresy profilů Facebook / Instagram (firemní i makléřů).
- Napojení poptávkového formuláře a stavů parcel na CMS.
- Řez terénem / výškové osazení od projektanta (zatím svažitost z DMR 5G + ilustrační řez z katalogu).
- Schválení textu Lokalita (návrh AI).
- Text zásad ochrany osobních údajů (správce Horák & Vetchý reality – potvrdit).
