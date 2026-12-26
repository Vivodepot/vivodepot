'use strict';
/* ════════════════════════════════════════════════════════════════════════
   fremdquellen-hinweis-sichtbar.test.js — die Pflichthinweise fremder Codesysteme stehen sichtbar und wörtlich da (04.10.2026)
   ────────────────────────────────────────────────────────────────────────
   Befund LOINC-PFLICHTHINWEIS-DOWNLOADSTELLEN: der LOINC-Hinweis stand im Kern nur als Konstante, sichtbar nirgends; die
   Lizenz verlangt ihn „on the same Internet page from which the product is available for download“ — und die Seite IST die
   App. SNOMED (GPS, CC BY-ND 4.0) verlangt die Namensnennung. Seitdem: Einstellungen → Anbieter (Herkunftsort) zeigt beide
   wörtlich, englisch; die README (Downloadseite des Repos) trägt beide; jede openCoDE-Release-Beschreibung trägt beide.
   Die Wortlaute kommen aus code-listen/wortlaut/ — einer Quelle, von dort byte-gleich in den Kern (build-code-listen).
   Rot-Beweise: ein geänderter Wortlaut und eine fehlende Zeile fallen auf; ein Hinweis nur als Konstante ist nicht sichtbar.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const R = require('../tools/opencode-release-vorbereiten.js');
// Erfundenes Pro-Modul (tests/fixtures/pro-merkmale): die Pflichtprüfung der Anhänge auf Pro-Texte läuft in jedem Zuschnitt.
const PRO_FIXTURE = require('../tools/lib/pro-merkmale.js').sprachmodule(path.join(__dirname, 'fixtures', 'pro-merkmale'));

const REPO = path.join(__dirname, '..');
const WORTLAUT = {
  loinc: fs.readFileSync(path.join(REPO, 'code-listen/wortlaut/LOINC_short_license.txt'), 'utf8'),
  snomedAllergen: fs.readFileSync(path.join(REPO, 'code-listen/wortlaut/snomed-gps-hinweis.txt'), 'utf8'),
};
// Der Kern, wie er hinausgeht: der Bau hat den Pflicht-Wortlaut eingesetzt.
const ausgeliefert = () => require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(path.join(REPO, 'vivodepot.html'));
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* Die sichtbaren Hinweise einer gerenderten Ansicht: { quelle: text } aus den Absätzen mit data-fremdquelle. */
function hinweise(html) {
  const aus = {};
  for (const m of html.matchAll(/<p class="[^"]*\bherkunft-fremdquelle\b[^"]*" lang="en" data-fremdquelle="([A-Za-z]+)">([^<]*)<\/p>/g)) aus[m[1]] = m[2];
  return aus;
}
function befunde(html) {
  const h = hinweise(html);
  const b = [];
  for (const [k, w] of Object.entries(WORTLAUT)) {
    if (!(k in h)) b.push(k + ': nicht sichtbar');
    else if (h[k] !== esc(w)) b.push(k + ': Wortlaut weicht ab');
  }
  return b;
}

test('[Fremdquellen·sichtbar] Einstellungen → Anbieter zeigt LOINC und SNOMED wörtlich, englisch, am Herkunftsort', () => {
  // Seit 1.11.2026 steht der Herkunftsort mit den Fremdquellen auf der Seite „Über und Hinweise“ (Abschnitte Herausgeberin und Lizenz), nicht mehr in den Einstellungen.
  const { V } = ladeKern();
  const html = V._ueberHinweiseAbschnitteHTML();
  assert.deepEqual(befunde(html), []);
  const herkunft = html.slice(html.indexOf('data-herkunftsort="1"'));
  assert.ok(herkunft.indexOf('data-fremdquelle="loinc"') > 0 && herkunft.indexOf('data-fremdquelle="snomedAllergen"') > 0, 'im Herkunftsort, nicht anderswo');
});

test('[Fremdquellen·Sprache] das lang-Attribut kommt aus der Liste und dem Prüfmodul; der Kern nennt keine Sprache', () => {
  const quelle = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  assert.doesNotMatch(quelle, /herkunft-fremdquelle"[^\n]*lang="[a-z]/);
  const { V } = ladeKern();
  const absaetze = V._ueberHinweiseAbschnitteHTML().match(/<p class="[^"]*herkunft-fremdquelle[^>]*>/g);
  assert.ok(absaetze.length >= 3, 'LOINC, SNOMED und die Einheitentabelle');
  for (const a of absaetze) assert.match(a, / lang="en" /);
  for (const id of ['loinc', 'snomedAllergen']) assert.equal(V.CODE_LISTEN[id].lizenzSprache, 'en');
  // Rot-Beweis: ein Hinweis in einer anderen Sprache trägt deren Kennung, einer ohne Angabe kein Attribut.
  const ordner = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'vd-lizenzsprache-'));
  const p = path.join(ordner, 'vivodepot.html');
  try {
    fs.writeFileSync(p, ladeKern().html.replace(/"lizenzSprache":"en"/g, '"lizenzSprache":"fr"').replace(/"sprache":"en"(,"hinweis":"Copyright)/g, '"sprache":""$1'));
    const html = ladeKern({ htmlPfad: p }).V._ueberHinweiseAbschnitteHTML();
    assert.match(html, /herkunft-fremdquelle" lang="fr" data-fremdquelle="loinc"/);
    assert.match(html, /herkunft-fremdquelle" data-fremdquelle="ucum-einheiten"/);
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});

test('[Fremdquellen·sichtbar·Rot-Beweis] ein geänderter Wortlaut, eine fehlende Zeile und ein Hinweis nur als Konstante fallen auf', () => {
  const { V } = ladeKern();
  const html = V._ueberHinweiseAbschnitteHTML();
  assert.ok(befunde(html.replace('Regenstrief Institute, Inc. and', 'Regenstrief Institute and')).includes('loinc: Wortlaut weicht ab'));
  assert.ok(befunde(html.replace(/<p class="[^"]*herkunft-fremdquelle[^"]*" lang="en" data-fremdquelle="snomedAllergen">[^<]*<\/p>/, '')).includes('snomedAllergen: nicht sichtbar'));
  assert.deepEqual(befunde('<script>const LIZENZ_WORTLAUT = { loinc: ' + JSON.stringify(WORTLAUT.loinc) + ' };</script>'), ['loinc: nicht sichtbar', 'snomedAllergen: nicht sichtbar']);
});

test('[Fremdquellen·Wortlaut] Kern, beide README und Release-Beschreibung tragen dieselben Bytes wie code-listen/wortlaut/', () => {
  const kern = ausgeliefert();
  assert.ok(kern.includes('loinc: ' + JSON.stringify(WORTLAUT.loinc)), 'LIZENZ_WORTLAUT.loinc');
  assert.ok(kern.includes('snomedAllergen: ' + JSON.stringify(WORTLAUT.snomedAllergen)), 'LIZENZ_WORTLAUT.snomedAllergen');
  // README.md und README_de.md (seit 21.10.2026): beide liegen auf der Download-Seite, beide tragen die Pflichtwortlaute.
  for (const datei of ['README.md', 'README_de.md']) {
    const readme = fs.readFileSync(path.join(REPO, datei), 'utf8');
    assert.ok(readme.includes('## LOINC\n\n' + WORTLAUT.loinc + '\n'), datei + ': LOINC');
    assert.ok(readme.includes('## SNOMED CT\n\n' + WORTLAUT.snomedAllergen + '\n'), datei + ': SNOMED CT');
  }
  const r = R.releaseVorbereiten({ proModule: PRO_FIXTURE, quelle: R.FIXTURE, fassung: 'v1.0.1' });
  assert.deepEqual(r.fehler, []);
  assert.ok(r.release.description.includes('### LOINC\n\n' + WORTLAUT.loinc), 'Release: LOINC');
  assert.ok(r.release.description.includes('### SNOMED CT\n\n' + WORTLAUT.snomedAllergen), 'Release: SNOMED CT');
});

/* Die zwei https-Adressen aus dem SNOMED-Wortlaut stehen in der Positivliste (Wort der Gegenlesung, 04.10.2026) unter drei
   Bedingungen: nur in der Region LIZENZ-WORTLAUT (die Liste kennt keine Ortsbindung, darum diese Probe); kein Abruf (CSP,
   connect-src und jeder fetch-Pfad liegen außerhalb der Region); nicht klickbar ohne Kennzeichnung (heute gar nicht klickbar). */
const ADRESSEN = ['https://creativecommons.org/licenses/by-nd/4.0/', 'https://www.snomed.org/gps'];
function adressenBefunde(kern) {
  const b = kern.indexOf('/* LIZENZ-WORTLAUT:BEGIN');
  const e = kern.indexOf('/* LIZENZ-WORTLAUT:END');
  if (b < 0 || e < b) return ['Region LIZENZ-WORTLAUT nicht gefunden'];
  const aussen = kern.slice(0, b) + kern.slice(e);
  const befunde = [];
  for (const a of ADRESSEN) {
    const n = aussen.split(a).length - 1;
    if (n) befunde.push(a + ': ' + n + '× außerhalb der Region LIZENZ-WORTLAUT');
    if (!kern.slice(b, e).includes(a)) befunde.push(a + ': steht nicht in der Region');
  }
  return befunde;
}

test('[Fremdquellen·Adressen] die zwei Adressen des SNOMED-Wortlauts stehen nur in LIZENZ-WORTLAUT — kein Abruf, kein Link', () => {
  const kern = ausgeliefert();
  assert.deepEqual(adressenBefunde(kern), []);
  // Dass beide Adressen in der Positivliste der https-Adressen stehen, hält deren eigene Probe (drinnen).
});

test('[Fremdquellen·Adressen·Rot-Beweis] ein fetch, ein connect-src und ein Link auf eine der Adressen fallen auf', () => {
  const kern = ausgeliefert();
  const vorne = (zusatz) => zusatz + '\n' + kern;
  assert.match(adressenBefunde(vorne('// siehe https://creativecommons.org/licenses/by-nd/4.0/')).join(), /creativecommons.*1× außerhalb/);
  assert.match(adressenBefunde(vorne("fetch('https://www.snomed.org/gps');")).join(), /snomed\.org\/gps: 1× außerhalb/);
  assert.match(adressenBefunde(vorne('<meta http-equiv="Content-Security-Policy" content="connect-src https://creativecommons.org/licenses/by-nd/4.0/">')).join(), /creativecommons.*1× außerhalb/);
  assert.match(adressenBefunde(vorne('<a href="https://www.snomed.org/gps">GPS</a>')).join(), /snomed\.org\/gps: 1× außerhalb/);
});
