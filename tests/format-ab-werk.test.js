'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Format-Module ab Werk: ein Rezept bringt Format-Module mit (U2-ADR-465, Nachtrag 02.12.2026)
   ────────────────────────────────────────────────────────────────────────
   Ein Produkt kann Format-Module mitbringen, in derselben Form wie ein Format-Modul, das die Person selbst andockt. Der
   Backschritt (tools/lib/produkt-text-erzeugen.js) legt sie in die Region AB_WERK_FORMATMODUL_QUELLEN (U2-ADR-530); ein Modul
   mit Zuordnung steht dann neben den eingelassenen in der Wahl der Ausgaben (_formatModuleAbWerk). Gehalten wird:
   · ein gebackenes Format-Modul steht als Ausgabe zur Wahl und schreibt seine Datei, auch mit dem Namensraum eines
     Fachstandards (ab Werk, ohne Signatur);
   · dasselbe Modul, selbst angedockt und ohne Signatur, bekommt mit diesem Namensraum keinen Kanal (Rot-Beweis);
   · trägt das Depot ein eigenes Modul für dasselbe Format und dieselbe Richtung, gilt das eigene;
   · nichts vom gebackenen Modul steht nach dem Anlegen in der Depot-Datei.
   Das Modul ist erfunden.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _unsigniertesModulKlassifizieren, _abWerkModuleAufText } = require('../tools/lib/produkt-text-erzeugen.js');
const { testProduktText } = require('./produkt-test-backen.js');

const KERN = path.join(__dirname, '..', 'vivodepot.html');
const FREMD = 'urn:probe:fachstandard:antrag:v9';

const MODUL = Object.freeze({
  modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-ab-werk', richtung: 'export', schreiber: 'xml@1',
  sektor: 'identity', label: 'Probe-Antrag ab Werk', wurzel: 'antrag', namensraum: FREMD,
  zuordnung: [{ feld: 'familyName', ziel: 'person.name' }, { fest: 'Kennzeichen-Probe-Ab-Werk', ziel: 'kopf.kennung' }],
});

// Erst das Standard-Produkt (Bereiche, Texte), dann das Probe-Modul in die Format-Region: ladeKern({ htmlPfad })
// lädt genau diesen Text, ungebacken (tests/load-kern.js).
function gebacken(module) {
  const html = testProduktText(fs.readFileSync(KERN, 'utf8'), { slug: 'privat-de' });
  const klassifiziert = module.map((m, i) => _unsigniertesModulKlassifizieren(JSON.parse(JSON.stringify(m)), 'probe-' + i + '.json'));
  return _abWerkModuleAufText(html, klassifiziert, 'vivodepot.html').quelle;
}

async function mitKern(html, tun) {
  // Der schon gebackene Text wird genau so geladen (ladeKern({ htmlPfad }): ungebacken, kein zweites Backen); ohne Text das Standard-Produkt.
  const tmp = path.join(os.tmpdir(), 'vivodepot-format-ab-werk-' + process.pid + '-' + Date.now() + '.html');
  if (html !== null) fs.writeFileSync(tmp, html, 'utf8');
  try {
    const { ladeKern } = require('./load-kern.js');
    const { V } = ladeKern(html !== null ? { htmlPfad: tmp } : {});
    await V.depotAnlegen('format-ab-werk-probe-2026!');
    V.akteurSelbstErklaeren('Probe');
    V.betreteApp();
    V.sektorFeldSetzen('identity', 'familyName', 'Muster');
    return await tun(V);
  } finally {
    if (html !== null) fs.unlinkSync(tmp);
  }
}

const kanalAusWahl = (V) => V.alleExportFormate(V.getData()).find((k) => k && k.label === MODUL.label);

test('[Format·ab Werk] ein gebackenes Format-Modul steht zur Wahl und schreibt seine Datei im Namensraum des Standards', async () => {
  const html = gebacken([MODUL]);
  assert.match(html, /const AB_WERK_FORMATMODUL_QUELLEN = \[[^\n]*"format":"probe-ab-werk"/, 'der Backschritt legt das Modul in die Region');
  await mitKern(html, (V) => {
    const kanal = kanalAusWahl(V);
    assert.ok(kanal, 'das gebackene Modul steht als Ausgabe zur Wahl');
    const xml = kanal.baue({ _antragGruende: [], _unabgebildet: [] });
    assert.match(xml, new RegExp('<antrag xmlns="' + FREMD.replace(/[.:]/g, '\\$&') + '">'));
    assert.match(xml, /<person><name>Muster<\/name><\/person>/);
    assert.doesNotMatch(JSON.stringify(V.getData()), /Kennzeichen-Probe-Ab-Werk|Probe-Antrag ab Werk/, 'nichts vom Modul steht in der Depot-Datei');
  });
});

test('[Format·ab Werk·Rot-Beweis] ohne Backen: dasselbe Modul, selbst angedockt, bekommt mit dem fremden Namensraum keinen Kanal', async () => {
  await mitKern(null, (V) => {
    assert.equal(kanalAusWahl(V), undefined, 'der Kern ohne Rezept trägt das Modul nicht');
    assert.equal(V.formatModulZuExportKanal(JSON.parse(JSON.stringify(MODUL))), null);
  });
});

test('[Format·ab Werk·Rangfolge] ein eigenes Modul für dasselbe Format und dieselbe Richtung gilt vor dem gebackenen', async () => {
  await mitKern(gebacken([MODUL]), (V) => {
    const eigenes = Object.assign(JSON.parse(JSON.stringify(MODUL)), { label: 'Eigene Fassung', namensraum: 'urn:vivodepot:probe:eigen:v1' });
    V.getData().formatModule = [eigenes];
    const wahl = V.alleExportFormate(V.getData()).filter((k) => k && (k.label === MODUL.label || k.label === 'Eigene Fassung'));
    assert.deepEqual(wahl.map((k) => k.label), ['Eigene Fassung']);
  });
});
