'use strict';
/* Die Lese-App hält die Schutzliste (Befund SELBST-EINLASS-UEBERDECKT-AB-WERK, Abnahmezeile Lese-App-Schutzliste, ±0, Wort der
   Gegenlesung 04.10.2026). Der Kern weist eine geschützte Kennung (SCHUTZ_SCHLUESSEL_KERN) aus einem Textsatz-Modul der Datei ab; bis
   zum Schutz-Wagen nahm die Lese-App sie an: ein unsigniertes Modul der Sprache en setzte den Titel des ersten Erbschein-Abschnitts,
   und der Empfänger sah ihn als Überschrift (gemessen über den einen Öffnen-Einstieg _depotUebernehmenGeprueft, Anzeige sektorHTML).
   Entschieden wird allein nach Herkunft (Fingerabdruck des Inhalts gegen REZEPT_FINGERABDRUECKE_LESEN), keine Sprache wird
   reserviert: die Probe prüft de wie en und fr, und ein ab Werk geliefertes en-Modul setzt seinen Titel weiter (Entscheidung der
   Gegenlesung, 04.10.2026). Rot-Beweis: eine Lese-App, die die Schutzregel nicht anwendet, fällt. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeLesen, LESEN_PATH } = require('./load-lesen.js');

const BUNDLE = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'erbschein-vorbereitung-logikmodul.json'), 'utf8'));
const GESCHUETZT = 'dok:erbschein-vorbereitung#0.titel';
const GEWOEHNLICH = 'advanceCare#erbschein-vorbereitung.label';
const FREMD = 'FREMDER TITEL AUS DER DATEI';
const EN_AB_WERK = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'textsatz-en-modul.json'), 'utf8'));
const HTML = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(LESEN_PATH);
const SCHUTZREGEL = "    if (_istSchutzKennung(kennung) && !schutzVertraut) { verworfene.push({ kennung, grund: 'schutz' }); continue; }\n";
/* Befund LESE-APP-MODULE-OHNE-WAHL (17.10.2026): ein unsigniertes Sprachmodul der Datei wird in der Lese-App gar nicht angewandt.
   Die Schutzliste ist die zweite Schicht dahinter (sie gilt für jedes Modul, das wirkt, etwa ein signiertes); geprüft wird sie darum
   an einer Lese-App ohne den Markierungsaufruf. Die echte Lese-App muss dieselben Verletzungen ebenso vermeiden. */
const OHNE_MARKIERUNG = HTML.replace('  _depotModuleNichtAngewandtMarkierenLesen(obj);\n', '');

// Ab Werk gilt ein Modul von heute über ein Probe-Manifest (die Liste ist eingefroren, tests/helfer/probe-manifest.js): der Auszug immer,
// EN_AB_WERK nur mit `mitManifest`. Das fremde Sprachmodul steht nie darin.
async function oeffnen(sprache, modul, html, mitManifest) {
  const { V } = ladeLesen(html ? { html } : undefined);
  const opts = await require('./helfer/probe-manifest.js').probeManifestOpts(V, mitManifest ? [BUNDLE, EN_AB_WERK] : [BUNDLE]);
  const d = { schemaVersion: 80, menschen: [], urheberschaft: {}, mappe: [], sektoren: {}, feldDefinitionen: [],
    sensibelFelder: {}, logikModule: [BUNDLE],
    textsatzModule: [modul || { sprache, moduleVersion: 1, texte: { [GESCHUETZT]: FREMD, [GEWOEHNLICH]: 'Eigene Beschriftung' } }] };
  V.setData(await V._depotUebernehmenGeprueft(d, opts));
  return V;
}
function titel(V) {
  // Die Überschrift trägt die Elementart (vd-h3, Lese-App an die Elementarten 30.11.2026); gelesen wird der Text dazwischen.
  return (V.sektorHTML(BUNDLE.sektor).match(/<h3(?: [^>]*)?>[^<]*<\/h3>/g) || []).map((h) => h.replace(/^<h3[^>]*>/, '').slice(0, -5));
}

test('[Lese-App·Schutzliste·Vorbedingung] die Kennung steht auf der Schutzliste des Kerns', () => {
  const kern = require('../tools/lib/ab-werk-listen.js').gefuelltLesen(path.join(__dirname, '..', 'vivodepot.html'));
  const region = kern.slice(kern.indexOf('SCHUTZ-SCHLUESSEL-KERN:BEGIN'), kern.indexOf('SCHUTZ-SCHLUESSEL-KERN:END'));
  assert.ok(region.includes('"' + GESCHUETZT + '"'), GESCHUETZT + ' fehlt in SCHUTZ_SCHLUESSEL_KERN');
  assert.ok(!region.includes('"' + GEWOEHNLICH + '"'), GEWOEHNLICH + ' taugt nicht als Positivkontrolle');
  assert.equal(BUNDLE.abschnitte[0].titel.length > 0, true);
});

test('[Lese-App·Schutzliste·Positivkontrolle] ein gewöhnlicher Text aus dem Modul wirkt', async () => {
  assert.notEqual(OHNE_MARKIERUNG, HTML, 'Vorbedingung: der Markierungsaufruf steht in der Lese-App');
  for (const sprache of ['en', 'fr']) assert.equal((await oeffnen(sprache, null, OHNE_MARKIERUNG)).textLesen(GEWOEHNLICH), 'Eigene Beschriftung', sprache);
  for (const sprache of ['en', 'fr']) assert.notEqual((await oeffnen(sprache)).textLesen(GEWOEHNLICH), 'Eigene Beschriftung', 'in der echten Lese-App wirkt das unsignierte Modul nicht: ' + sprache);
});

async function verletzungen(html) {
  const raus = [];
  for (const sprache of ['de', 'en', 'fr']) {
    const V = await oeffnen(sprache, null, html);
    if (V.textLesen(GESCHUETZT) === FREMD) raus.push(sprache + ': Registry');
    const t = titel(V);
    if (!t.length) raus.push(sprache + ': der Auszug rendert keine Abschnitte');
    if (t.includes(FREMD)) raus.push(sprache + ': der Empfänger sieht den fremden Titel');
    else if (t[0] !== BUNDLE.abschnitte[0].titel) raus.push(sprache + ': erster Titel ist ' + t[0]);
  }
  return raus;
}

test('[Lese-App·Schutzliste] ein Modul aus der Datei überschreibt keinen geschützten Titel, weder in der Registry noch in der Anzeige beim Empfänger, in keiner Sprache', async () => {
  assert.deepEqual(await verletzungen(), []);
  assert.deepEqual(await verletzungen(OHNE_MARKIERUNG), []);
});

test('[Lese-App·Schutzliste·Gegenprobe] ein ab Werk geliefertes en-Modul setzt seinen Titel weiter — die Herkunft entscheidet, nicht die Sprache', async () => {
  const V = await oeffnen('en', JSON.parse(JSON.stringify(EN_AB_WERK)), undefined, true);
  assert.equal(V.textLesen(GESCHUETZT), EN_AB_WERK.texte[GESCHUETZT]);
  assert.equal(titel(V)[0], EN_AB_WERK.texte[GESCHUETZT]);
});

test('[Lese-App·Schutzliste·Gegenprobe] dasselbe en-Modul mit einem geänderten Wort ist nicht mehr ab Werk und setzt keinen geschützten Titel', async () => {
  const m = JSON.parse(JSON.stringify(EN_AB_WERK));
  m.texte[GESCHUETZT] = FREMD;
  m.abWerk = true;   // selbst behauptet — liest niemand
  const V = await oeffnen('en', m, undefined, true);   // das Manifest trägt nur das unveränderte Modul
  assert.notEqual(V.textLesen(GESCHUETZT), FREMD);
  assert.ok(!titel(V).includes(FREMD));
});

test('[Lese-App·Schutzliste·Rot-Beweis] eine Lese-App ohne die Schutzregel fällt', async () => {
  assert.equal(HTML.split(SCHUTZREGEL).length, 2, 'Vorbedingung: die Schutzregel steht genau einmal');
  const funde = await verletzungen(OHNE_MARKIERUNG.replace(SCHUTZREGEL, ''));
  assert.ok(funde.some((f) => f.startsWith('en: ')), funde.join(' | '));
});
