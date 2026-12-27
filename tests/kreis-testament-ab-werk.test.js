'use strict';
/* Befund KREIS-TESTAMENT-OHNE-NENNUNG (25.12.2026, HOCH), Vorlagen-Teil: Kein enger Baustein eines ausgelieferten Produkts gibt Testament oder
   Erbvertrag mit. Der Hinweis am Baustein nennt sie nicht, und bei einem lebenden Menschen ist Zuviel der schlimmere Fehler (U2-ADR-156 §3).
   Die Klassenprobe geht über JEDEN engen Baustein, den die Blätter erklären, auch über einen künftigen. Die Blätter liest sie über das gebackene
   Produkt. Den Vergleich im Kern hält tests/kreis-arten-je-blatt.test.js. Alle Angaben sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { gebackenLaden } = require('./lib/gebackenes-produkt-laden.js');

const PW = 'Testament-Inhaberin-2026!';
const PW_FACH = 'Testament-Kreis-2026!';
const NACHLASS = ['will', 'contract-of-inheritance'];
const kopie = (o) => JSON.parse(JSON.stringify(o));
const arten = (d) => (((d.sektoren || {}).advanceCare || {}).provisionInstruments || []).map((z) => z.instrument);

async function depot(slug) {
  const { V } = await gebackenLaden(slug);
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Ida Inhaberin');
  const d = V.getData();
  const liste = V.SEKTOR_BY_ID.advanceCare.sektionen.flatMap((s) => s.felder).find((f) => f.id === 'provisionInstruments');
  const alle = liste.unterFelder.find((u) => u.id === 'instrument').optionen.map((o) => (typeof o === 'string' ? o : o.wert));
  assert.ok(NACHLASS.every((a) => alle.includes(a)), 'Vorbedingung: das Produkt kennt Testament und Erbvertrag');
  const recht = { rechtsraum: 'DE', rechtsraumAngenommen: true, katalogStand: null };
  d.sektoren.advanceCare = { provisionInstruments: alle.map((instrument, i) => ({ id: 'z' + i, instrument, ...recht, storageLocation: 'ORT-' + instrument })) };
  V.setData(d);
  V._angehoerigenVorlagenAusDepotAnmelden(d);
  return { V, alle };
}
const enge = (V) => V.empfaengerBausteineAlle().filter((b) => !b.bereich && !b.weit);
// Jeder enge Baustein, der Testament oder Erbvertrag trägt; leer heißt: keiner. Dieselbe Funktion läuft im Rot-Beweis.
const verstoesse = (V) => enge(V).filter((b) => arten(V.empfaengerZuschnittModell({ id: 'k', name: 'K', bausteine: [b.id], ausnahmen: [] })).some((a) => NACHLASS.includes(a))).map((b) => b.id);

async function klasseHaelt(slug) {
  const { V, alle } = await depot(slug);
  assert.ok(enge(V).length >= 3, 'Vorbedingung: die engen Bausteine sind da');
  assert.deepEqual(verstoesse(V), []);
  for (const id of ['notfall', 'pflege']) {
    assert.deepEqual(arten(V.empfaengerZuschnittModell({ id: 'k', name: 'K', bausteine: [id], ausnahmen: [] })), alle.filter((a) => !NACHLASS.includes(a)),
      id + ': alle übrigen Vorsorgedokumente gehen mit; eine neue Dokumentart gehört hier entschieden');
  }
  assert.deepEqual(arten(V.empfaengerZuschnittModell({ id: 'k', name: 'K', bausteine: ['notfall', 'erbe'], ausnahmen: [] })), alle, 'der weite Baustein trägt beide');
}
// Zwei ausgeschriebene Titel: der Nachtrag U2-ADR-156 nennt sie wörtlich.
test('[Kreis·Testament·Klasse] privat-de: kein enger Baustein gibt Testament oder Erbvertrag mit', () => klasseHaelt('privat-de'));
test('[Kreis·Testament·Klasse] privat-en: kein enger Baustein gibt Testament oder Erbvertrag mit', () => klasseHaelt('privat-en'));

test('[Kreis·Testament·Fach] das Fach für Notfall trägt Patientenverfügung und Vollmacht, kein Testament', async () => {
  const { V } = await depot('privat-de');
  await V.empfaengerkreisSetzen({ name: 'Klinik', bausteine: ['notfall'] });
  await V.empfaengerkreisFachEinrichten(V.empfaengerkreiseListe()[0], PW_FACH);
  const datei = kopie(await V.depotSerialisierenV4());
  const { V: L } = await gebackenLaden('privat-de');
  await L.depotLaden(datei, PW_FACH);
  const a = arten(L.getData());
  assert.ok(a.includes('living-will') && a.includes('enduring-power-of-attorney'), 'die Patientenverfügung kommt an');
  assert.ok(!a.some((x) => NACHLASS.includes(x)));
  assert.doesNotMatch(JSON.stringify(L.getData()), /ORT-will|ORT-contract-of-inheritance/);
});

test('[Kreis·Testament·Klasse·Rot-Beweis] ein enges Blatt ohne Dokumentarten fällt auf', async () => {
  const { V } = await depot('privat-de');
  const d = V.getData();
  d.angehoerigenVorlagenModule = [{ modulTyp: 'angehoerigenVorlage', moduleVersion: 1, herkunft: 'probe', sprache: 'de', situationen: { neu: { titel: 'Neu', icon: 'users',
    baustein: { id: 'neu', label: 'Neu', weit: false }, bloecke: [{ id: 'b', titel: 'B', eintraege: [{ quelle: 'advanceCare', feld: 'provisionInstruments' }] }] } } }];
  V.setData(d);
  V._angehoerigenVorlagenAusDepotAnmelden(d);
  assert.deepEqual(verstoesse(V), ['neu']);
});
