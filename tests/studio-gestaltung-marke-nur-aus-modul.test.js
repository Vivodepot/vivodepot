'use strict';
/* K-S2 (19.12.2026): Das Studio trägt keine Werte der Gestaltung und keine Marke. Beides kommt aus den Ab-Werk-Modulen
   (abWerkModule('erscheinungsbild-studio'), abWerkModule('branding'); Vertrag K-A1, hier als Stub des Laders tests/load-generator.js).
   Geprüft wird:
   · die Mechanik des Erscheinungsbilds im Kopf-Skript des Studios ist wortgleich die von vivodepot.html (Gleichlauf);
   · das CSS des Studios definiert kein Token mit Wert und trägt keine Farbe; jedes benutzte Token bringt das Studio-Modul;
   · ein zweites Erscheinungsbild-Modul (andere Farbe) allein wirkt ohne Änderung am Kern; ohne Modul: Browser-Standard + Schutz-CSS;
   · die Prüfstelle der Bildmarke (_bildmarkeSvgGeprueft, wortgleich mit Bau Div zu halten) verwirft Skript, Ereignis, fremden Verweis
     und jedes SVG, das nicht aus einem Ab-Werk-Modul stammt; ein gültiges wird nur als <img> mit data:-URL gezeigt;
   · eine Adresse mit http: oder mit Nutzer verwirft das Feld (Kern und Studio). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ladeGenerator, abWerkVorgabe } = require('./load-generator.js');
const { ladeKern } = require('./load-kern.js');

const REPO = path.join(__dirname, '..');
const STUDIO = require('../tools/lib/studio-fertigen.js').mitStudioGrundstil(require('../tools/lib/ab-werk-listen.js').gefuelltLesen(path.join(REPO, 'vivodepot-studio.html')));   // samt Grundstil des Studios
const KERN = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(path.join(REPO, 'vivodepot.html'));
const KOPF_AUF = '<script id="erscheinungsbild">';

function kopfSkript(html) {
  const a = html.indexOf(KOPF_AUF);
  assert.ok(a >= 0, 'Kopf-Skript erscheinungsbild fehlt');
  return html.slice(a + KOPF_AUF.length, html.indexOf('</script>', a));
}
/* K-E0 (19.12.2026): das Modul wird an seiner Signatur erkannt; die Modultyp-Zeile steht im Studio schon in der Fassung von K-E0.
   Solange K-E0 nicht im Kanon ist, vergleicht die Probe den Kern mit dieser einen Zeile in der neuen Fassung; danach ist das ein Nichts. */
const MODULTYP_ALT = "  if (modul.modulTyp !== 'erscheinungsbild') verworfene.push(";
const MODULTYP_NEU = "  if (modul.modulTyp !== (R.modulTyp || 'erscheinungsbild')) verworfene.push(";
function kernMechanik() {
  const a = KERN.indexOf('/* ERSCHEINUNGSBILD_REGELN — die Schutzregeln des Gerüsts');
  const e = KERN.indexOf('const ERSCHEINUNGSBILD = erscheinungsbildPruefen(AB_WERK_ERSCHEINUNGSBILD_PRODUKT);');
  assert.ok(a >= 0 && e > a, 'Mechanik im Kern nicht gefunden');
  return KERN.slice(a, e).replace(/\s+$/, '').split(MODULTYP_ALT).join(MODULTYP_NEU);
}
function kopfCss(html) {
  const kopf = html.slice(0, html.indexOf('</head>'));
  return [...kopf.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
}
const ohneKommentare = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const FARBE = /#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?)\(|(?<![-\w])(white|black)(?![-\w])/;

/* Ein Studio mit Stub-Dokument für Gestaltung und Bildmarke. */
function studio(abWerk) {
  const g = ladeGenerator({ abWerk });
  const s = g.sandbox;
  // Die Regeln hat der Lader schon gesetzt, das Skript des Studios liest sie beim Laden; der Rest des Kopf-Skripts folgt hier.
  const regeln = /\nconst ERSCHEINUNGSBILD_REGELN = Object\.freeze\(\{\n[\s\S]*?\n?\}\);\n/g;
  assert.equal([...STUDIO.matchAll(regeln)].length, 1, 'das Studio trägt die Regeln genau einmal');
  vm.runInContext(kopfSkript(STUDIO).replace(regeln, '\n'), s, { filename: 'studio-kopf-erscheinungsbild' });
  const blaetter = [];
  s.CSSRule = function CSSRule() {};
  s.CSSStyleSheet = class { replaceSync(t) { this.text = t; blaetter.push(t); } };
  const els = {
    'schutz-stil': { textContent: ':focus-visible { outline: 3px solid currentColor !important; }' },
    'marke-bild': { hidden: true },
    'marke-bildmarke': { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } },
  };
  const doc = {
    adoptedStyleSheets: [], fonts: { add() {} },
    getElementById: (id) => els[id] || null,
    querySelectorAll: () => [], createElement: () => ({ setAttribute() {}, appendChild() {} }), head: { appendChild() {} },
  };
  return { g, s, doc, els, blaetter, ev: (x) => vm.runInContext(x, s) };
}
const vorgabe = () => abWerkVorgabe();
function mitBranding(feld) {
  const v = vorgabe();
  return { ...v, branding: [{ ...v.branding[0], ...feld }] };
}
const GUTES_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><linearGradient id="g"><stop offset="0" stop-color="#234731"/></linearGradient></defs><rect width="10" height="10" fill="url(#g)"/></svg>';

test('[K-S2 · Abnahme] das Studio trägt weder die Region STUDIO-ERSCHEINUNG noch MARKEN_ADRESSEN noch BRANDING_BEKANNT', () => {
  assert.equal(STUDIO.includes('STUDIO-ERSCHEINUNG:BEGIN'), false);
  assert.equal(STUDIO.includes('const MARKEN_ADRESSEN'), false);
  assert.equal(STUDIO.includes('const BRANDING_BEKANNT'), false);
  assert.equal(STUDIO.includes('<symbol id="vd-logo"'), false, 'die Bildmarke steht nicht im Markup');
});

test('[K-S2 · Gleichlauf] die Mechanik des Erscheinungsbilds im Studio ist wortgleich die des Kerns', () => {
  const kopf = kopfSkript(STUDIO);
  assert.ok(kopf.includes(kernMechanik()), 'Kopf-Skript des Studios weicht vom Kern ab — aus vivodepot.html übernehmen');
  for (const f of ['erscheinungsbildPruefen', 'erscheinungsbildCss', 'erscheinungsbildAnwenden', '_ebSchriftenAnwenden']) {
    assert.ok(kopf.includes('function ' + f + '('), f);
  }
  assert.equal(/AB_WERK_ERSCHEINUNGSBILD/.test(kopf.replace(/\/\*[\s\S]*?\*\//g, '')), false, 'kein Modul im Kopf-Skript des Studios');
  assert.ok(kopf.includes(MODULTYP_NEU), 'die Modultyp-Zeile aus K-E0');
  assert.match(STUDIO, /studioModule\(STUDIO_ERSCHEINUNG_MODULTYP\)/);
  assert.match(STUDIO, /const STUDIO_ERSCHEINUNG_MODULTYP = 'erscheinungsbild-studio';/);
});

test('[K-S2 · Gleichlauf · Rot-Beweis] eine geänderte Zeile der Mechanik fällt auf', () => {
  const verdorben = STUDIO.replace('function erscheinungsbildCss(', 'function erscheinungsbildCss( ');
  assert.notEqual(verdorben, STUDIO);
  assert.equal(kopfSkript(verdorben).includes(kernMechanik()), false);
});

test('[K-S2 · Werte] das CSS des Studios definiert kein Token mit Wert und trägt keine Farbe', () => {
  const css = ohneKommentare(kopfCss(STUDIO));
  const defs = [...css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)].map((m) => [m[1], m[2].trim()]);
  const mitWert = defs.filter(([, v]) => !/^var\(--[\w-]+(,\s*[\w-]+)?\)$/.test(v));
  assert.deepEqual(mitWert, [], 'Token mit Wert im Kern-CSS');
  const farbig = css.split('\n').filter((z) => FARBE.test(z.replace(/var\([^)]*\)/g, '')));
  assert.deepEqual(farbig, [], 'Farbe im Kern-CSS');
  assert.equal(/@font-face/.test(css), false, 'Schriften kommen aus dem Modul');
});

test('[K-S2 · Werte · Rot-Beweis] ein Token mit Wert im Kern-CSS wird erkannt', () => {
  const css = ohneKommentare(kopfCss(STUDIO.replace('</head>', '<style>:root { --bg: #fdfbf7; }</style></head>')));
  assert.ok([...css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)].some((m) => m[1] === '--bg'));
});

test('[K-S2 · Werte] jedes Token, das das CSS des Studios benutzt, bringt das Studio-Modul', () => {
  const css = ohneKommentare(kopfCss(STUDIO));
  const m = vorgabe()['erscheinungsbild-studio'][0];
  const definiert = new Set([...Object.keys(m.basis), ...[...css.matchAll(/(--[\w-]+)\s*:/g)].map((x) => x[1])]);
  for (const teil of Object.values(m.stil || {})) for (const x of String(teil).matchAll(/(--[\w-]+)\s*:/g)) definiert.add(x[1]);
  const fehlt = [...new Set([...css.matchAll(/var\(\s*(--[\w-]+)/g)].map((x) => x[1]))].filter((n) => !definiert.has(n));
  assert.deepEqual(fehlt, []);
});

test('[K-S2 · Erscheinungsbild] das Studio-Modul ab Werk wird geprüft und angewandt, das Schutz-CSS liegt zuletzt', async () => {
  const st = studio(vorgabe());
  const r = await st.s.studioAbWerkLaden(st.doc);
  assert.ok(r.erscheinungsbild && r.erscheinungsbild.gueltig);
  assert.equal(st.doc.adoptedStyleSheets.length, 2);
  assert.match(st.doc.adoptedStyleSheets[0].text, /--salbei-dunkel/);
  assert.match(st.doc.adoptedStyleSheets[1].text, /:focus-visible/);
});

test('[K-S2 · Erscheinungsbild] ein zweites Modul mit anderer Farbe wirkt allein, ohne Änderung am Kern', async () => {
  const anders = JSON.parse(JSON.stringify(vorgabe()['erscheinungsbild-studio'][0]));
  anders.id = 'probe-anders';
  anders.basis['--salbei-dunkel'] = '#1F3A5C';
  const st = studio({ ...vorgabe(), 'erscheinungsbild-studio': [anders] });
  const r = await st.s.studioAbWerkLaden(st.doc);
  assert.ok(r.erscheinungsbild && r.erscheinungsbild.gueltig);
  assert.match(st.doc.adoptedStyleSheets[0].text, /--salbei-dunkel:\s*#1F3A5C/i);
});

test('[K-S2 · Erscheinungsbild · Rot-Beweis] ein Modul mit fremder Signatur (modulTyp erscheinungsbild der App) wirkt im Studio nicht', async () => {
  const fremd = { ...JSON.parse(JSON.stringify(vorgabe()['erscheinungsbild-studio'][0])), modulTyp: 'erscheinungsbild' };
  const st = studio({ ...vorgabe(), 'erscheinungsbild-studio': [fremd] });
  const r = await st.s.studioAbWerkLaden(st.doc);
  assert.equal(r.erscheinungsbild, null);
  assert.equal(st.doc.adoptedStyleSheets.length, 0);
});

test('[K-S2 · Erscheinungsbild] ohne Modul und ohne K-A1: Browser-Standard mit Schutz-CSS, kein Wurf', async () => {
  for (const abWerk of [{ branding: [], 'erscheinungsbild-studio': [] }, null]) {
    const st = studio(abWerk);
    const r = await st.s.studioAbWerkLaden(st.doc);
    assert.equal(r.erscheinungsbild, null);
    assert.equal(r.marke, false);
    assert.equal(st.doc.adoptedStyleSheets.length, 0);
    assert.equal(st.s.markeAdresse('website'), '#');
    assert.equal(st.els['marke-bild'].hidden, true);
  }
  assert.match(STUDIO, /<style id="schutz-stil">[\s\S]*?:focus-visible[\s\S]*?<\/style>/, 'das Schutz-CSS steht im Studio, auch ohne Erscheinungsbild-Modul');
});

test('[K-S2 · Bildmarke] ein gültiges SVG ab Werk erscheint nur als <img> mit data:-URL', async () => {
  const st = studio(mitBranding({ logoSvg: GUTES_SVG }));
  const r = await st.s.studioAbWerkLaden(st.doc);
  assert.equal(r.marke, true);
  const src = st.els['marke-bildmarke'].attrs.src;
  assert.ok(src.startsWith('data:image/svg+xml;base64,'));
  assert.equal(Buffer.from(src.split(',')[1], 'base64').toString('utf8'), GUTES_SVG);
  assert.equal(st.els['marke-bild'].hidden, false);
  assert.match(STUDIO, /<img class="logo-svg" id="marke-bildmarke" alt="">/);
  assert.equal(/\.innerHTML\s*=\s*[^;]*logoSvg|insertAdjacentHTML\([^)]*logoSvg/.test(STUDIO), false, 'nie als Markup');
});

test('[K-S2 · Bildmarke] die Bildmarke ab Werk des Studios besteht die Prüfstelle', async () => {
  const st = studio(vorgabe());
  await st.s.studioAbWerkLaden(st.doc);
  assert.ok(st.els['marke-bildmarke'].attrs.src, 'tools/studio-branding-modul.json: logoSvg verworfen');
});

test('[K-S2 · Bildmarke · Rot-Beweis] Skript, Ereignis und fremder Verweis werden verworfen, nur das Feld', async () => {
  const boese = [
    GUTES_SVG.replace('</svg>', '<script>alert(1)</script></svg>'),
    GUTES_SVG.replace('<svg ', '<svg onload="alert(1)" '),
    GUTES_SVG.replace('<rect ', '<a href="https://fremd.example/"><rect ').replace('</svg>', '</a></svg>'),
    GUTES_SVG.replace('fill="url(#g)"', 'fill="url(https://fremd.example/x.svg#g)"'),
    GUTES_SVG.replace('<rect ', '<image href="https://fremd.example/x.png"/><rect '),
    GUTES_SVG.replace('<rect ', '<use xlink:href="#g"/><rect '),
    GUTES_SVG.replace('<rect ', '<foreignObject></foreignObject><rect '),
    '<!DOCTYPE svg [<!ENTITY x "y">]>' + GUTES_SVG,
    GUTES_SVG.replace('<defs>', '<style>@import url(https://fremd.example/a.css);</style><defs>'),
    GUTES_SVG.replace('<rect ', '<rect href="javascript:alert(1)" '),
    GUTES_SVG.replace('<rect ', '<rect fill="data:x" '),
    GUTES_SVG.replace('</svg>', '<!--' + 'x'.repeat(66000) + '--></svg>'),
  ];
  for (const svg of boese) {
    const st = studio(mitBranding({ logoSvg: svg }));
    const r = await st.s.studioAbWerkLaden(st.doc);
    assert.equal(r.marke, true, 'ein Fund verwirft nur das Feld, nicht die Marke');
    assert.equal(st.ev('STUDIO_MARKE.logoSvg'), null, svg.slice(0, 120));
    assert.equal(st.els['marke-bildmarke'].attrs.src, undefined);
    assert.equal(st.els['marke-bild'].hidden, true);
    assert.notEqual(st.s.markeAdresse('website'), '#', 'die Adressen bleiben');
  }
});

test('[K-S2 · Bildmarke · Rot-Beweis] ein SVG aus einem Depot-Modul wird nie gezeigt', () => {
  const st = studio(vorgabe());
  const depotModul = { ...vorgabe().branding[0], logoSvg: GUTES_SVG, herkunft: 'depot' };
  assert.equal(st.s._bildmarkeSvgGeprueft(GUTES_SVG, depotModul), null, 'Herkunft ist kein Ab-Werk-Modul');
  assert.equal(st.s._bildmarkeSvgGeprueft(GUTES_SVG, null), null);
  const abWerk = st.s.abWerkModule('branding')[0];
  assert.equal(st.s._bildmarkeSvgGeprueft(GUTES_SVG, abWerk), null, 'ein fremdes SVG unter dem Namen eines Ab-Werk-Moduls');
  assert.equal(st.s._bildmarkeSvgGeprueft(abWerk.logoSvg, abWerk), abWerk.logoSvg);
  // Die Marke selbst setzt das Studio nur aus abWerkModule('branding'): ein Depot-Modul neben leerer Ab-Werk-Liste bleibt ohne Bild.
  const leer = studio({ branding: [], 'erscheinungsbild-studio': [] });
  leer.s.studioMarkeSetzen([depotModul]);
  assert.equal(leer.ev('STUDIO_MARKE.logoSvg'), null);
  assert.doesNotThrow(() => st.s._bildmarkeSvgGeprueft({ toString() { throw new Error('x'); } }, abWerk));
});

test('[K-S2 · Adressen] Adressen je Sprache: nur https ohne Nutzer, sonst verwirft der Kern das Feld', () => {
  const { V } = ladeKern();
  const b = vorgabe().branding[0];
  assert.equal(V.brandingModulPruefen(b).gueltig, true);
  assert.deepEqual(V.brandingModulPruefen(b).verworfene, []);
  for (const falsch of ['http://vivodepot.de/impressum.html', 'https://nutzer:pw@vivodepot.de/', 'javascript:alert(1)', 'https://' + 'a'.repeat(300) + '.de/']) {
    const r = V.brandingModulPruefen({ ...b, adressenJeSprache: { ...b.adressenJeSprache, impressum: { de: falsch, en: b.adressenJeSprache.impressum.en } } });
    assert.equal(r.branding.adressenJeSprache, null, falsch);
    assert.deepEqual(r.verworfene.map((v) => v.schluessel + ':' + v.grund), ['adressenJeSprache:ungueltige-adressen'], falsch);
  }
  const fremderName = V.brandingModulPruefen({ ...b, adressenJeSprache: { ...b.adressenJeSprache, irgendwas: { de: 'https://vivodepot.de/' } } });
  assert.equal(fremderName.branding.adressenJeSprache, null);
  assert.equal(V.brandingModulPruefen({ ...b, logoSvg: '<html></html>' }).branding.logoSvg, null);
});

test('[K-S2 · Adressen] das Studio liest die Adressen nur aus dem Ab-Werk-Modul; eine http-Adresse wird dort nie Link', () => {
  const b = vorgabe().branding[0];
  const gut = studio(vorgabe());
  assert.equal(gut.s.markeAdresse('impressum'), b.adressenJeSprache.impressum.de);
  assert.equal(gut.s.markeAdresse('shlAblage'), b.adressen.shlAblage);
  const st = studio(mitBranding({ adressenJeSprache: { ...b.adressenJeSprache, impressum: { de: 'http://vivodepot.de/impressum.html' } } }));
  assert.equal(st.s.markeAdresse('impressum'), '#');
  assert.equal(st.s.markeAdresse('website'), '#', 'ganz oder gar nicht');
  assert.equal(st.s.markeAdresse('shlAblage'), b.adressen.shlAblage, 'die übrigen Felder bleiben');
});

test('[Studio · Adresse zum Einreichen] sie kommt aus dem Marken-Modul; ohne sie steht keine fremde da, sondern eine Meldung', async () => {
  const eigene = studio(vorgabe());
  await eigene.s.studioAbWerkLaden(eigene.doc);
  assert.equal(eigene.ev('submissionAddress()'), vorgabe().branding[0].kontakt);
  const fremd = studio(mitBranding({ kontakt: 'annahme@beispiel.example' }));
  await fremd.s.studioAbWerkLaden(fremd.doc);
  assert.equal(fremd.ev('submissionAddressText()'), 'annahme@beispiel.example');
  for (const kontakt of [undefined, 'keine Adresse', 'a@b.example?bcc=c@d.example']) {
    const ohne = studio(mitBranding({ kontakt }));
    await ohne.s.studioAbWerkLaden(ohne.doc);
    assert.equal(ohne.ev('submissionAddress()'), '', String(kontakt));
    assert.equal(ohne.ev('submissionAddressText()'), ohne.ev("T('studio:submissionAddressMissing.text')"));
  }
  assert.equal(/register@/.test(STUDIO), false, 'das Studio selbst nennt keine Adresse');
});
