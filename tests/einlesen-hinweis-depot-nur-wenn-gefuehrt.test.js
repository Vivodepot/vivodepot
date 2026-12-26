'use strict';
/* EINLESEN-HINWEIS-NENNT-DEPOT-DAS-ES-NICHT-GIBT (19.11.2026, MITTEL; eingebaut 30.11.2026): Beim Einlesen der Geburtsurkunde einer anderen Person sagte der
   Hinweis immer „Lina Maries eigene Angaben stehen in Lina Maries Depot“, auch wenn die geöffnete Person kein Depot für sie führt.
   Der Satz behauptete Bestand. Jetzt sind es zwei Texte: importXpsAnderePerson (immer) und importXpsAnderePersonDepot (nur mit
   einem geführten Depot der Person, gefunden über _managedDepotOf).
   Gehalten: ohne Depot kein Satz über ein Depot, in Deutsch und Englisch; mit Depot steht er, mit dem Genitiv des Vornamens.
   Rot-Beweis: der dritte Satz wieder in importXpsAnderePerson — der Fall ohne Depot nennt dann ein Depot. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { istOeffentlich } = require('./helfer/nur-privat.js');

const URKUNDE = fs.readFileSync(path.join(__dirname, 'fixtures', 'xpersonenstand', 'geburt-018011-erfunden.xml'), 'utf8');

async function anna() {
  const { V } = ladeKern();
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Tester');
  return V;
}

// Dieselbe Form wie tests/xpersonenstand-geburt-einlesen.test.js: die geöffnete Person heißt Anna, auf der Urkunde steht Lina Marie.
function alsAnna(V) {
  V.sektorFeldSetzen('identity', 'givenName', 'Anna');
  V.sektorFeldSetzen('identity', 'familyName', 'Musterfrau');
  V.sektorFeldSetzen('identity', 'birthDate', '1990-04-02');
}

function hinweisOhneUndMit(V) {
  alsAnna(V);
  V.ankerDaten().verwalteteDepots = [];
  const ohne = V.personImportModel('xpersonenstand-geburt', URKUNDE);
  V.ankerDaten().verwalteteDepots = [{ depotUUID: 'd-lina', inhaberin: 'Lina Marie Musterkind' }];
  const mit = V.personImportModel('xpersonenstand-geburt', URKUNDE);
  return { ohne, mit };
}

test('[Einlesen·Hinweis·Depot] ohne geführtes Depot kein Satz über ein Depot der Person; mit Depot steht er', async () => {
  const V = await anna();
  const { ohne, mit } = hinweisOhneUndMit(V);
  assert.equal(ohne.kind, 'other');
  assert.equal(ohne.hint, 'Auf der Urkunde steht Lina Marie Musterkind, nicht Sie. In Ihr Depot kommt sie als Dokument.');
  assert.doesNotMatch(ohne.hint, /Depot\.$/, 'kein Satz, der ein Depot der Person behauptet');
  assert.equal(mit.hint, ohne.hint + ' Lina Maries eigene Angaben stehen in Lina Maries Depot.');
});

test('[Einlesen·Hinweis·Depot·EN] die englischen Texte: zwei Sätze, der dritte nur mit Depot', () => {
  const en = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'textsatz-en-modul.json'), 'utf8')).texte;
  assert.equal(en['strings:importXpsAnderePerson.text'], 'The certificate names {name}, not you. It is added to your depot as a document.');
  assert.equal(en['strings:importXpsAnderePersonDepot.text'], '{vornameGen} own details are in {vornameGen} depot.');
  // Die Pro-Textsätze bleiben im öffentlichen Zuschnitt drinnen; dort prüft die Probe nur die beiden Privat-Textsätze.
  const pro = istOeffentlich() ? [] : ['textsatz-de-pro-modul.json', 'textsatz-en-pro-modul.json'];
  for (const datei of ['textsatz-de-modul.json', 'textsatz-en-modul.json', ...pro]) {
    const t = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', datei), 'utf8')).texte;
    assert.doesNotMatch(t['strings:importXpsAnderePerson.text'], /\{vornameGen\}/, datei + ': der immer stehende Satz nennt kein Depot der Person');
  }
});

test('[Einlesen·Hinweis·Depot·Rot-Beweis] hängt der Kern den dritten Satz ohne Prüfung an, nennt der Fall ohne Depot ein Depot', async (t) => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const MIT_PRUEFUNG = "kind === 'other' && depot ? textFolge(say('other'), say('otherDepot'))";
  assert.equal(quelle.split(MIT_PRUEFUNG).length - 1, 1, 'Vorbedingung: der Kern hängt den Satz genau einmal an das Depot');
  const tmp = path.join(os.tmpdir(), 'einlesen-hinweis-rot-' + process.pid + '.html');
  fs.writeFileSync(tmp, quelle.replace(MIT_PRUEFUNG, () => MIT_PRUEFUNG.replace(' && depot', '')));
  t.after(() => fs.rmSync(tmp, { force: true }));
  const { V } = ladeKern({ htmlPfad: tmp, backen: true });
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Tester');
  alsAnna(V);
  V.ankerDaten().verwalteteDepots = [];
  assert.match(V.personImportModel('xpersonenstand-geburt', URKUNDE).hint, /Lina Maries Depot\.$/);
});
