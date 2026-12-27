'use strict';
/* DOKUMENT-VERBORGENE-ANGABE (Befund 25.12.2026, U2-ADR-102 §1): was das Formular verbirgt, nennt auch kein Dokument.
   Ein Dokumentmodul liest seine Angaben über ein Datenschema (`_datenPrimitivLesen`, in der Lese-App `_datenPrimitivLesenLesen`).
   Beide lasen den gespeicherten Wert, ohne zu fragen, ob die Angabe in ihrer Zeile noch gilt: Wer eine Antwort ändert, sieht die
   abhängige Angabe nicht mehr, im Dokument stand sie weiter. Seitdem fragen beide das Tor, der Kern über `_wertNachTor`.
   Rot-Beweis: Gegen den Stand vor dem Fix sind alle Teile außer der Kontrolle (K) rot. Der Wächter gegen die Klasse ist das Register der
   Ausgabewege in tests/ausgabe-tor-waechter.test.js. Alle Angaben erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { ladeLesen } = require('./load-lesen.js');

const PERSON = [{ override: 'Paula Beispiel' }];
/* Zeile G gilt: beurkundet, die Stelle ist sichtbar. Zeile V verbirgt sie: Die Vollmacht ist nur noch privat unterschrieben, und
   Bedachte gibt es allein bei Testament und Erbvertrag. Bedachte sind geschützt, die Lese-App nennt sie nie; die Namen prüft darum
   KI: benannte Personen gibt es nicht, wenn die Nutzung ganz untersagt ist. */
const GILT = { id: 'g', instrument: 'will', form: 'beurkundet', certifyingBody: 'Notariat Gilt', personsNamedInTheWill: PERSON };
const VERBORGEN = { id: 'v', instrument: 'enduring-power-of-attorney', form: 'privat', certifyingBody: 'Notariat Früher', personsNamedInTheWill: PERSON };
const KI = (basicDecision) => ({ id: 'k', instrument: 'ki-verfuegung', basicDecision, namedIndividuals: PERSON });
const WOHNEN = (ownedOrRented) => ({ ownedOrRented, landlordPhone: '030 000', landlordEmail: 'frueher@example.org' });
const depot = (sektoren) => ({ schemaVersion: 75, menschen: [], urheberschaft: {}, mappe: [], dokumente: [], feldDefinitionen: [],
  sensibelFelder: {}, logikModule: [], sektoren });
const liste = (typ, wert, mehr) => ({ typ, sektor: 'advanceCare', feld: 'provisionInstruments',
  ...(wert ? { diskriminante: { feld: 'instrument', wert } } : {}), ...mehr });

const WELTEN = {
  Kern: () => {
    const { V } = ladeKern({ zusatzBindungen: ['_datenPrimitivLesen'] });
    return (sektoren, def) => V.__zusatz._datenPrimitivLesen(def, depot(sektoren));
  },
  'Lese-App': () => {
    const { V } = ladeLesen();
    return (sektoren, def, melden) => { V.setData(depot(sektoren)); return V._datenPrimitivLesenLesen(def, melden); };
  },
};
const alsText = (w) => JSON.stringify(w === undefined ? null : w);

for (const [name, welt] of Object.entries(WELTEN)) {
  const lies = welt();
  const zeilen = (...z) => ({ advanceCare: { provisionInstruments: z } });

  test('[Verborgene Angabe·' + name + '] (K) Kontrolle: eine geltende Angabe steht im Dokument', () => {
    const s = zeilen(GILT);
    assert.equal(lies(s, liste('listenfeld', 'will', { unterfeld: 'certifyingBody' })), 'Notariat Gilt');
    assert.equal(alsText(lies(zeilen(KI('erlaubnis')), liste('listenfeldPersonenNamen', 'ki-verfuegung', { unterfeld: 'namedIndividuals' }))), '["Paula Beispiel"]');
    assert.equal(alsText(lies(s, liste('listenfeldAlle', null, { unterfeld: 'certifyingBody' }))), '["Notariat Gilt"]');
    assert.equal(lies({ housing: WOHNEN('miete') }, { typ: 'feld', sektor: 'housing', feld: 'landlordPhone' }), '030 000');
  });

  test('[Verborgene Angabe·' + name + '] die Zeile einer Dokumentart: weder Text noch Namen hinter der geänderten Antwort', () => {
    const s = zeilen(VERBORGEN);
    assert.equal(lies(s, liste('listenfeld', VERBORGEN.instrument, { unterfeld: 'certifyingBody' })), undefined, 'eine Lücke, kein Prüfhinweis');
    assert.equal(alsText(lies(s, liste('listenfeldPersonenNamen', VERBORGEN.instrument, { unterfeld: 'personsNamedInTheWill' }))), '[]');
    assert.equal(alsText(lies(zeilen(KI('untersagung')), liste('listenfeldPersonenNamen', 'ki-verfuegung', { unterfeld: 'namedIndividuals' }))), '[]');
  });

  test('[Verborgene Angabe·' + name + '] über alle Zeilen: nur die geltende Angabe, die Zeile selbst bleibt', () => {
    const s = zeilen(VERBORGEN, GILT);
    assert.equal(alsText(lies(s, liste('listenfeldAlle', null, { unterfeld: 'certifyingBody' }))), '["Notariat Gilt"]');
    const verbunden = lies(s, liste('listenfeldAlleVerbunden', null, { unterfelder: ['instrument', 'certifyingBody'] }));
    assert.equal(alsText(verbunden.map((z) => z[1])), '[null,"Notariat Gilt"]', 'die verborgene Angabe ist eine Lücke in ihrer Zeile');
    assert.ok(verbunden.every((z) => z[0]), 'die Dokumentart steht in beiden Zeilen');
  });

  test('[Verborgene Angabe·' + name + '] ein Feld des Bereichs: bei Eigentum nennt kein Dokument den früheren Vermieter', () => {
    const teile = { typ: 'verbinden', teile: [{ sektor: 'housing', feld: 'landlordEmail' }, { sektor: 'housing', feld: 'landlordPhone' }] };
    for (const def of [teile, { typ: 'feld', sektor: 'housing', feld: 'landlordPhone' }]) {
      assert.equal(lies({ housing: WOHNEN('eigentum') }, def), undefined, def.typ);
    }
  });
}

test('[Verborgene Angabe·Lese-App] eine verborgene geschützte Angabe wird nicht als „hinterlegt“ gemeldet, eine geltende schon', () => {
  const lies = WELTEN['Lese-App']();
  const def = liste('listenfeld', VERBORGEN.instrument, { unterfeld: 'copyDepositedOn' });
  const gemeldet = (antwort) => {
    let n = 0;
    const raus = lies({ advanceCare: { provisionInstruments: [{ ...VERBORGEN, copyDepositedInTheRegister: antwort, copyDepositedOn: '2025-05-05' }] } }, def, () => { n++; });
    assert.equal(raus, undefined, 'der Wert selbst geht nie hinaus');
    return n;
  };
  assert.equal(gemeldet('ja'), 1);
  assert.equal(gemeldet('nein'), 0);
});

/* Was der Datensatz im PDF an verborgenen Angaben noch als Zeile trägt; leer heißt: nichts. */
function verborgenInDerEinbettung(opts) {
  const { V } = ladeKern({ zusatzBindungen: ['_dokumentListenZeilen'], ...opts });
  const zeilen = V.__zusatz._dokumentListenZeilen(liste('listenfeldAlleVerbunden', null, { unterfelder: ['instrument', 'certifyingBody'] }),
    depot({ advanceCare: { provisionInstruments: [VERBORGEN, GILT] } }));
  assert.equal(alsText(zeilen.map((z) => z.instrument)), alsText([VERBORGEN.instrument, 'will']), 'Vorbedingung: beide Zeilen stehen im Datensatz');
  assert.equal(zeilen[1].certifyingBody, 'Notariat Gilt', 'Vorbedingung: die geltende Angabe steht da');
  return Object.keys(zeilen[0]).filter((k) => k !== 'instrument').map((k) => k + ': ' + zeilen[0][k]);
}
test('[Verborgene Angabe·Einbettung] der Datensatz im PDF trägt die verborgene Angabe auch nicht als Zeile', () => {
  assert.deepEqual(verborgenInDerEinbettung(), []);
});

module.exports = { PROBEN: [
  { fuer: '[Verborgene Angabe·Einbettung] der Datensatz im PDF trägt die verborgene Angabe auch nicht als Zeile', diskriminante: verborgenInDerEinbettung },
] };
