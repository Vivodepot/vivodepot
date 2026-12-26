'use strict';
/* studio-erscheinung-marke-modul.test.js — Wagen M-S2 (19.12.2026): das Studio trägt Gestaltung und Marke als Module
   Quellen: tools/erscheinung/studio.css (+ stil/studio-glas.css) → tools/erscheinung/erscheinungsbild-studio-modul.json (id studio),
   tools/studio-branding-modul.json (Branding-Modulform des Kerns). Die Erwartungen unten sind eingefroren: die Probe trägt auch,
   wenn die Werte später aus vivodepot-studio.html verschwinden. Solange sie dort stehen, werden sie zusätzlich gegen die Datei gelesen.
   Nicht im Modul (das Vokabular des Kerns kennt sie nicht): Größenleiter --fs-role-*, die Studio-Namen --bg/--karte/… (Bericht M-S2). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const B = require('../tools/studio-erscheinung-backen.js');
const { cssZuModul, modulText, stilBauen, schriftenBauen, SCHRIFTEN_HEUTE, abschnitteBauen } = require('../tools/erscheinungsbild-modul.js');
const { ladeKern } = require('./load-kern.js');

const REPO = path.join(__dirname, '..');
const ERS = path.join(REPO, 'tools', 'erscheinung');
const MODUL_DATEI = path.join(ERS, 'erscheinungsbild-studio-modul.json');
const QUELLE = path.join(ERS, 'studio.css');
const STIL_REIHENFOLGE = path.join(ERS, 'stil-reihenfolge-studio.json');
const BRANDING_DATEI = path.join(REPO, 'tools', 'studio-branding-modul.json');
const KERN = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(path.join(REPO, 'vivodepot.html'));
const STUDIO = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(path.join(REPO, 'vivodepot-studio.html'));
const lesen = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

// ── eingefroren (Stand der Werte am 19.12.2026) ───────────────────────────────────────────────
const TOKEN_REGION = Object.freeze({
  "--ink": "#1d211e",
  "--ink2": "#4a524b",
  "--ink3": "#626a63",
  "--salbei-dunkel": "#4F6539",
  "--salbei-mid": "#7B9A6A",
  "--salbei-light": "#eaefe3",
  "--cream": "#f7f6f2",
  "--white": "#ffffff",
  "--line": "#e3e1d9",
  "--gold": "var(--warten-text)",   // Gold nur im Logo (Designhandbuch)
  "--gold-soft": "#fbf1e2",
  "--error": "#a33a2a",
  "--info": "#3d5878",
  "--dialog-deckkraft": "1",
  "--logo-gold-1": "#AE9363",
  "--logo-gold-2": "#F7E3A3",
  "--logo-gold-3": "#9A7B46",
  "--logo-gruen-1": "#696E4A",
  "--logo-gruen-2": "#45593F",
  "--logo-gruen-3": "#234731"
});
const TOKEN_NUR_STUDIO = Object.freeze({
  "--warten-text": "#8a5216",
  "--auf-akzent": "var(--white)",
  "--feld-flaeche": "color-mix(in srgb, var(--salbei-dunkel) 7%, var(--white))"
});
const TOKEN_PRUEFPFLICHT = Object.freeze({
  "--papier-bereich": "#f7f6f2",
  "--flaeche-warnung": "var(--gold-soft)",
  "--flaeche-hinweis": "var(--salbei-light)",
  "--modus-notfall": "#a82a1c",
  "--feld-fehler-schrift": "#9a3412",
  "--fehler-flaeche": "#fdecea",
  "--hafer-text": "#1c2a1e",
  "--hafer": "#D9C9A3",
  "--schilf-text": "#1c2a1e",
  "--schilf": "#bbcda7",
  "--pfirsich-text": "#1c2a1e",
  "--pfirsich": "#F6E6DA",
  "--hellblau-text": "#1c2a1e",
  "--hellblau": "#E4EBF4",
  "--rose-text": "#1c2a1e",
  "--rose": "#F3E1DA"
});
const STIL_ZEILEN = Object.freeze([
  ".logo-v1 { stop-color: var(--logo-gold-1); } .logo-v2 { stop-color: var(--logo-gold-2); } .logo-v3 { stop-color: var(--logo-gold-3); } .logo-v4 { stop-color: var(--logo-gruen-1); } .logo-v5 { stop-color: var(--logo-gruen-2); } .logo-v6 { stop-color: var(--logo-gruen-3); }",
  "body { background-attachment: fixed; background: var(--cream); }",
  "header.app { background: var(--vd-branding-topbar-primaer, rgba(255,255,255,.66)); box-shadow: 0 18px 50px rgba(79,101,57,.10); -webkit-backdrop-filter: blur(14px) saturate(1.4); backdrop-filter: blur(14px) saturate(1.4); }",
  ".kachel, .palette, .eigenschaften, .karte-innen, .bsp-karte, .weg-liste li, .fs, .blatt-meta, .bk-blatt, .as-telefon { background: var(--white); border-radius: var(--radius-md); box-shadow: none; -webkit-backdrop-filter: none; backdrop-filter: none; }",
  "dialog.dlg { border-radius: var(--radius-8); background: var(--white); box-shadow: 0 20px 60px rgba(0,0,0,.2); -webkit-backdrop-filter: none; backdrop-filter: none; }",
  ".vorschau.hat-felder, .as-rechts { background: var(--white); -webkit-backdrop-filter: none; backdrop-filter: none; }",
  "@media (prefers-reduced-transparency: reduce), (forced-colors: active) {",
  "  header.app { background: #f7f8f4; -webkit-backdrop-filter: none; backdrop-filter: none; }",
  "  .kachel, .palette, .eigenschaften, .karte-innen, .bsp-karte, .weg-liste li, .fs, .blatt-meta, .bk-blatt, .as-telefon { background: #f7f8f4; -webkit-backdrop-filter: none; backdrop-filter: none; }",
  "  dialog.dlg { background: #f7f8f4; -webkit-backdrop-filter: none; backdrop-filter: none; }",
  "  .vorschau.hat-felder, .as-rechts { background: #f7f8f4; -webkit-backdrop-filter: none; backdrop-filter: none; }",
  "}",
  "#dlg-fertig { background: #fbfcf8; -webkit-backdrop-filter: none; backdrop-filter: none; }",
  "#dlg-fertig::backdrop { background: rgba(28,42,30,.55); }",
  "#dlg-fertig .fs, #dlg-fertig .karte-innen { background: #edefea; -webkit-backdrop-filter: none; backdrop-filter: none; }",
  "#dlg-fertig .es.es-offen { background: #ffffff; box-shadow: 0 6px 20px rgba(28,42,30,.08); }",
  "#dlg-fertig .es.es-spaeter { background: #f6f5f1; }",
  ".kachel:hover { border-color: transparent; background: rgba(255,255,255,.80); }"
]);
const MARKEN_ADRESSEN_ERWARTET = Object.freeze({
  "website": {
    "de": "https://vivodepot.de/institutionen.html",
    "en": "https://vivodepot.de/institutionen.html?lang=en"
  },
  "register": {
    "de": "https://register.vivodepot.de/",
    "en": "https://register.vivodepot.de/"
  },
  "impressum": {
    "de": "https://vivodepot.de/impressum.html",
    "en": "https://vivodepot.de/impressum.html?lang=en"
  },
  "datenschutz": {
    "de": "https://vivodepot.de/datenschutz.html",
    "en": "https://vivodepot.de/datenschutz.html?lang=en"
  },
  "anfrageZiel": {
    "de": "https://privat-de.vivodepot.org/",
    "en": "https://privat-en.vivodepot.org/"
  },
  "anfrageAblage": {
    "de": "https://share.vivodepot.de/anfrage.html",
    "en": "https://share.vivodepot.de/anfrage.html"
  },
  "shlAblage": "https://share.vivodepot.de/",
  "shlAbholen": "https://share.vivodepot.de/empfangen.html",
  "shlZuruecknehmen": "https://share.vivodepot.de/zuruecknehmen.html"
});
// K-S2 (19.12.2026): das Zeichen ist ein eigenständiges SVG (xmlns, viewBox, Farben als stop-color), angezeigt als <img> mit data:-URL;
// bis dahin war es das Symbol aus dem Markup des Studios (sha256 2a301f61…, 56662 Zeichen), das als Bild nichts zeigt.
const LOGO_SVG_SHA256 = 'd3c65fe5214a070b37d0b12e3c993a5d87b8124466bc2d0ff07dcd89d2be8523';
const LOGO_SVG_LAENGE = 57306;

function kernPruefen(modul) {
  const a = KERN.indexOf('<script id="erscheinungsbild">'); const e = KERN.indexOf('</script>', a);
  const k = vm.runInContext(KERN.slice(a + '<script id="erscheinungsbild">'.length, e) + ';({ p: erscheinungsbildPruefen, R: ERSCHEINUNGSBILD_REGELN })', vm.createContext({}));
  return k.p(modul, Object.assign({}, k.R, { modulTyp: 'erscheinungsbild-studio' }));
}
const flach = (t) => String(t).replace(/\s+/g, ' ').trim();

test('[M-S2 · Erscheinungsbild] das Modul besteht erscheinungsbildPruefen des Kerns und ist der Bau aus der Quelle', () => {
  const m = lesen(MODUL_DATEI);
  assert.equal(m.modulTyp, 'erscheinungsbild-studio', 'Signatur des Studios');
  assert.equal(m.id, 'studio');
  const k = kernPruefen(m);
  assert.equal(JSON.stringify([k.gueltig, k.verworfene, k.verstoesse]), JSON.stringify([true, [], []]));
  assert.equal(P._erscheinungsbildPruefen(m, Object.assign({}, P.erscheinungsbildRegelnLesen(KERN), { modulTyp: 'erscheinungsbild-studio' })).gueltig, true);
  const stil = stilBauen({ reihenfolge: STIL_REIHENFOLGE, ordner: path.join(ERS, 'stil') });
  const gebaut = cssZuModul(fs.readFileSync(QUELLE, 'utf8'), 'studio', { stil, schriften: schriftenBauen(SCHRIFTEN_HEUTE), modulTyp: 'erscheinungsbild-studio', abschnitte: abschnitteBauen('erscheinungsbild-studio') });
  assert.equal(fs.readFileSync(MODUL_DATEI, 'utf8'), modulText(gebaut), 'neu bauen: node tools/erscheinungsbild-modul.js --quelle tools/erscheinung/studio.css --ziel tools/erscheinung/erscheinungsbild-studio-modul.json --id studio --stil-reihenfolge tools/erscheinung/stil-reihenfolge-studio.json --schriften tools/erscheinung/schriften.json --modul-typ erscheinungsbild-studio');
  assert.ok(!m.layout, 'ein layout fiele unter die Layout-Brücke');
});

test('[M-S2 · Erscheinungsbild] jeder eingefrorene Wert steht gleich im Modul (Token, Glas, Flächen)', () => {
  const m = lesen(MODUL_DATEI);
  for (const gruppe of [TOKEN_REGION, TOKEN_NUR_STUDIO, TOKEN_PRUEFPFLICHT]) for (const [k, v] of Object.entries(gruppe)) assert.equal(m.basis[k], v, k);
  assert.equal(Object.keys(m.basis).length, Object.keys(TOKEN_REGION).length + Object.keys(TOKEN_NUR_STUDIO).length + Object.keys(TOKEN_PRUEFPFLICHT).length, 'das Modul trägt kein Token mehr als erwartet');
  // Die Farben und Schatten stehen seit 23.12.2026 als Token im Stil; verglichen wird mit eingesetzten Werten.
  const zeilen = m.stil['studio-glas'].trimEnd().split('\n');
  const werte = Object.fromEntries([...(zeilen[0].startsWith(':root {') ? zeilen.shift() : '').matchAll(/(--sg-[\w-]+): ([^;]+);/g)].map((x) => [x[1], x[2]]));
  werte['--schatten-dialog'] = (/--schatten-dialog: ([^;]+);/.exec(m.stil['studio-formate']) || [])[1];
  assert.deepEqual(zeilen.map((z) => z.replace(/var\((--sg-[\w-]+|--schatten-dialog)\)/g, (a, n) => werte[n] || a)), STIL_ZEILEN);
  assert.equal(m.schriften.length, 7);
});

test('[M-S2 · Erscheinungsbild] solange die Werte in vivodepot-studio.html stehen, gleichen sie den eingefrorenen', () => {
  const region = B.regionLesen(STUDIO);
  if (region) {
    const wurzel = region.split('\n').find((z) => z.startsWith(':root {'));
    const gelesen = {};
    for (const x of wurzel.matchAll(/(--[a-z0-9-]+): ([^;]+);/g)) gelesen[x[1]] = x[2];
    assert.deepEqual(gelesen, { ...TOKEN_REGION }, 'Token der Region STUDIO-ERSCHEINUNG');
    const z = region.split('\n');
    const ab = z.findIndex((l) => l.startsWith('.logo-v1'));
    const regelZeilen = z.slice(ab, z.length - 1);
    for (const l of regelZeilen) if (!/^\/\*/.test(l)) assert.ok(STIL_ZEILEN.some((s) => flach(s) === flach(l)), 'Glas-Zeile fehlt im Modul: ' + l.slice(0, 80));
  }
  for (const [k, v] of Object.entries(TOKEN_NUR_STUDIO)) {
    const hits = [...STUDIO.matchAll(new RegExp('^\\s+' + k + ': ([^;]+);', 'gm'))];
    if (hits.length) assert.equal(flach(hits[hits.length - 1][1]), v, k + ' im Studio');
  }
  // K-S2 (19.12.2026): verglichen wird nur, solange die Regel selbst (Selektor und erste Angabe) noch im Studio steht.
  for (const zeile of STIL_ZEILEN.filter((s) => /^(#dlg-fertig|\.kachel:hover)/.test(s))) if (STUDIO.includes(zeile.slice(0, zeile.indexOf(';') + 1))) assert.ok(STUDIO.includes(zeile), 'Studio-Regel weicht ab: ' + zeile.slice(0, 80));
});

test('[M-S2 · Marke] das Branding-Modul besteht brandingModulPruefen des Kerns', () => {
  const { V } = ladeKern();
  const b = lesen(BRANDING_DATEI);
  const r = V.brandingModulPruefen(b);
  assert.equal(r.gueltig, true, JSON.stringify(r));
  // Seit K-S2 (19.12.2026) trägt die Form des Kerns beide Felder (adressenJeSprache, logoSvg); verworfen wird nichts mehr.
  assert.deepEqual(r.verworfene.map((x) => x.schluessel + ':' + x.grund).sort(), []);
  assert.deepEqual(JSON.parse(JSON.stringify(r.branding.adressenJeSprache)), b.adressenJeSprache);
  assert.equal(r.branding.logoSvg, b.logoSvg);
  assert.equal(r.branding.name, 'Vivodepot');
  assert.equal(r.branding.domain, 'vivodepot.de');
  assert.deepEqual({ ...r.branding.adressen }, { shlAblage: MARKEN_ADRESSEN_ERWARTET.shlAblage, shlAbholen: MARKEN_ADRESSEN_ERWARTET.shlAbholen, shlZuruecknehmen: MARKEN_ADRESSEN_ERWARTET.shlZuruecknehmen });
});

test('[M-S2 · Marke] Adressen und Zeichen stehen wortgleich im Modul und, solange dort, wie im Studio', () => {
  const b = lesen(BRANDING_DATEI);
  assert.deepEqual({ ...b.adressenJeSprache, ...b.adressen }, { ...MARKEN_ADRESSEN_ERWARTET });
  assert.equal(Object.keys(MARKEN_ADRESSEN_ERWARTET).length, 9);
  assert.equal(b.logoSvg.length, LOGO_SVG_LAENGE);
  assert.equal(crypto.createHash('sha256').update(b.logoSvg).digest('hex'), LOGO_SVG_SHA256);
  const i = STUDIO.indexOf('const MARKEN_ADRESSEN = Object.freeze({');
  if (i >= 0) {
    const ende = STUDIO.indexOf('\n});', i);
    const MA = new Function(STUDIO.slice(i, ende + 4).replace(/^const MARKEN_ADRESSEN/, 'MARKEN_ADRESSEN') + '; return MARKEN_ADRESSEN;')();
    assert.deepEqual(JSON.parse(JSON.stringify(MA)), JSON.parse(JSON.stringify(MARKEN_ADRESSEN_ERWARTET)), 'MARKEN_ADRESSEN im Studio');
  }
  const a = STUDIO.indexOf('<svg aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden"><symbol id="vd-logo"');
  if (a >= 0) assert.equal(STUDIO.slice(a, STUDIO.indexOf('</svg>', a) + 6), b.logoSvg, 'Logo im Studio');
});

test('[M-S2 · Rot-Beweis] ein geänderter Wert, eine geänderte Adresse und ein verändertes Zeichen fallen auf', () => {
  const m = lesen(MODUL_DATEI);
  assert.notEqual(modulText({ ...m, basis: { ...m.basis, '--salbei-dunkel': '#4F6540' } }), fs.readFileSync(MODUL_DATEI, 'utf8'));
  assert.notEqual(m.basis['--salbei-dunkel'], '#4F6540');
  const verdorben = { ...m, basis: { ...m.basis, '--ink': '#ffffff' } };
  assert.equal(kernPruefen(verdorben).gueltig, false, 'weiß auf weiß verletzt die Kontrastregel');
  const b = lesen(BRANDING_DATEI);
  const kaputt = { ...b, adressen: { ...b.adressen, shlAblage: 'http://share.vivodepot.de/' } };
  assert.equal(ladeKern().V.brandingModulPruefen(kaputt).branding.adressen, null, 'eine Adresse ohne https verwirft das ganze Feld');
  assert.notEqual(crypto.createHash('sha256').update(b.logoSvg + ' ').digest('hex'), LOGO_SVG_SHA256);
});
