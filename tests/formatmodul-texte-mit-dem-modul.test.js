'use strict';
/* Die Beschriftungen eines Format-Moduls reisen mit dem Modul (14.12.2026, Schritt 4 des öffentlichen Zuschnitts).
   Je Sprache trägt ein Textmodul (modulTyp rechtsraumTextsatz, Feld formatModul) die Beschriftungen, und das Rezept schaltet es mit dem
   Format-Modul ein (tools/lib/vier-produkte.js, FORMATMODUL_TEXTSATZ_PFADE). Das label im Modul bleibt der Rückfall.
   Die gemeinsamen Sprachmodule tragen keine Kennung formatmodul:.
   [Formatmodul-Texte·Sprachmodule] kein gemeinsames Sprachmodul trägt eine Kennung formatmodul:
   [Formatmodul-Texte·Produkte]     jedes baubare Produkt zeigt Modul und Regeln mit dem Text aus dem Textmodul seiner Sprache, nie
                                    eine Kennung roh
   [Formatmodul-Texte·Kern]         der Kern nimmt ein Textmodul eines Format-Moduls an, weist fremde Schlüssel und Mischformen ab
                                    und überschreibt keinen Text des Sprachfachs
   Rot-Beweis: fehlt das Textmodul, zeigt ein englisches Produkt die deutsche Beschriftung, und die Prüfung schlägt an.
   Gelesen wird über den Weg der Anwendung (vorlageAufloesen): im öffentlichen Zuschnitt treten die erfundenen Gegenstücke ein. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { PRODUKTE } = require('../tools/lib/vier-produkte.js');
const { vorlageAufloesen } = require('../tools/lib/vorlage-aufloesen.js');

const REPO = path.join(__dirname, '..');
const lies = (rel) => JSON.parse(fs.readFileSync(vorlageAufloesen(REPO, path.join(REPO, rel)), 'utf8'));
const MODUL = lies(path.join('tools', 'geraete-apple-health-modul.json'));   // zuschnitt-privat: gelesen über vorlageAufloesen, öffentlich das erfundene Gegenstück
const TEXT = { de: lies(path.join('tools', 'geraete-apple-health-textsatz-de-modul.json')), en: lies(path.join('tools', 'geraete-apple-health-textsatz-en-modul.json')) };   // zuschnitt-privat: gelesen über vorlageAufloesen, öffentlich die erfundenen Gegenstücke
const SPRACHMODULE = ['textsatz-de-modul.json', 'textsatz-en-modul.json'];

// Soll je Sprache: Modul, dann Regel für Regel. Nimmt der Kern das Textmodul an, steht sein Text da, sonst das label im Modul (Rückfall).
// Im öffentlichen Zuschnitt trägt das erfundene Gegenstück keine echte Kennung (sie steht nirgends öffentlich); der Kern weist es ab,
// und das Gegenstück des Format-Moduls zeigt sein eigenes label. Den Weg über das Textmodul belegt dort [Formatmodul-Texte·Kern].
const angenommen = (sprache) => ladeKern().V._rechtsraumTextsatzGrund(TEXT[sprache]) === '';
function soll(sprache) {
  const kennungen = ['formatmodul:' + MODUL.format + '.label'].concat(MODUL.messreihe.map((_, i) => 'formatmodul:' + MODUL.format + '#' + i + '.label'));
  const rueckfall = [MODUL.label].concat(MODUL.messreihe.map((r) => r.label));
  return angenommen(sprache) ? kennungen.map((k) => TEXT[sprache].texte[k]) : rueckfall;
}
// Rein: was weicht ab, und steht irgendwo eine Kennung roh?
function abweichungen(ist, erwartet) {
  const raus = [];
  ist.forEach((t, i) => {
    if (typeof t !== 'string' || !t.trim()) raus.push(i + ': leer');
    else if (/^formatmodul:/.test(t)) raus.push(i + ': Kennung roh ' + t);
    else if (t !== erwartet[i]) raus.push(i + ': ' + t + ' statt ' + erwartet[i]);
  });
  if (ist.length !== erwartet.length) raus.push('Anzahl ' + ist.length + ' statt ' + erwartet.length);
  return raus;
}
async function beschriftungen(slug) {
  const k = ladeKern({ produkt: slug }).V;
  await k.depotAnlegen('Formatmodul-Texte-2026!');
  const kanal = k.messreiheKanaele().find((x) => x.format === MODUL.format);
  assert.ok(kanal, slug + ': das Format-Modul ist ab Werk da');
  return [kanal.label].concat(kanal.regeln.filter((r) => r && r.label).map((r) => r.label));
}

test('[Formatmodul-Texte·Sprachmodule] kein gemeinsames Sprachmodul trägt eine Kennung formatmodul:', () => {
  for (const name of SPRACHMODULE) {
    const texte = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', name), 'utf8')).texte;
    assert.deepEqual(Object.keys(texte).filter((k) => k.startsWith('formatmodul:')), [], name);
  }
});

test('[Formatmodul-Texte·Produkte] jedes baubare Produkt zeigt die Beschriftungen aus dem Textmodul seiner Sprache, keine Kennung roh', async () => {
  assert.ok(PRODUKTE.length >= 2, 'mindestens Privat Deutsch und Englisch');
  // Wo das echte Textmodul liegt (nicht das Gegenstück), muss der Kern es annehmen; ein Rückfall wäre dort ein Fehler.
  for (const sp of ['de', 'en']) {
    const rel = path.join('tools', 'geraete-apple-health-textsatz-' + sp + '-modul.json');
    if (vorlageAufloesen(REPO, path.join(REPO, rel)) === path.join(REPO, rel)) assert.ok(angenommen(sp), sp + ': das Textmodul wird angenommen');
  }
  for (const p of PRODUKTE) {
    assert.deepEqual(abweichungen(await beschriftungen(p.slug), soll(p.sprache)), [], p.slug);
  }
});

test('[Formatmodul-Texte·Rot-Beweis] ohne Textmodul zeigt Englisch die deutsche Beschriftung, und die Prüfung schlägt an', () => {
  // Ohne Textmodul zeigt _formatModulText das label im Modul; weicht ein Text ab, meldet die Prüfung genau diese Stelle.
  const en = soll('en');
  assert.deepEqual(abweichungen(en.slice(0, -1).concat([MODUL.messreihe[MODUL.messreihe.length - 1].label + ' ']), en).length, 1);
  assert.deepEqual(abweichungen(['formatmodul:' + MODUL.format + '.label'], [soll('en')[0]]).length, 1);
});

test('[Formatmodul-Texte·Kern] ein Textmodul eines Format-Moduls ergänzt das Fach, fremde Schlüssel und Mischformen weist der Kern ab', () => {
  const { V } = ladeKern();
  const grund = V._rechtsraumTextsatzGrund;
  const gut = { modulTyp: 'rechtsraumTextsatz', sprache: 'en', formatModul: 'beispiel-format', moduleVersion: 1,
    texte: { 'formatmodul:beispiel-format.label': 'Example', 'formatmodul:beispiel-format#0.label': 'Pulse' } };
  assert.equal(grund(gut), '');
  assert.equal(grund(Object.assign({}, gut, { texte: { 'formatmodul:anderes.label': 'X' } })), 'schluessel');
  assert.equal(grund(Object.assign({}, gut, { texte: { 'rechtsraum:DE.name': 'X' } })), 'schluessel');
  assert.equal(grund(Object.assign({}, gut, { rechtsraum: 'DE' })), 'formatModul');
  assert.equal(grund(Object.assign({}, gut, { formatModul: 'mit leerzeichen' })), 'formatModul');
  const fach = { 'formatmodul:beispiel-format.label': 'Schon da' };
  const registry = { en: { '': fach } };
  V._rechtsraumTexteErgaenzen(registry, [gut]);
  assert.equal(registry.en[''][ 'formatmodul:beispiel-format.label'], 'Schon da', 'kein Text des Fachs wird überschrieben');
  assert.equal(registry.en['']['formatmodul:beispiel-format#0.label'], 'Pulse');
});
