'use strict';
/* Eine als „Privat“ markierte Person in der Angehörigen-Sicht (der Ausschnitt, den Angehörige ohne Depot-Passwort sehen).
   Als vorgeschlagene Betreuung, Ersatz oder ausgeschlossene Person steht dort „Privat“, und die Personenliste führt sie nicht. Als
   Bevollmächtigte und als selbst eingetragener Notfallkontakt bleibt sie. Alle Personen sind erfunden.
   Rot-Beweis: ohne _angSichtOhnePrivate steht der Name mit Nummer im Ausschnitt. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const B = 'advanceCare', L = 'provisionInstruments', NAME = 'Paul Beispielmann', TEL = '0301234599';
const DREI = ['proposedPerson', 'alternatePerson', 'whoShouldNotBeAppointed'];
const nennt = (x) => { const s = JSON.stringify(x); return s.includes(NAME) || s.includes(TEL); };

async function depot(privat) {
  const { V } = ladeKern();
  await V.depotAnlegen('angehoerige-privat-2026');
  V.akteurSelbstErklaeren('Ida Inhaberin');
  const id = V.personHinzufuegen({ name: NAME, tel: TEL, nichtMitgeben: privat });
  const andere = V.personHinzufuegen({ name: 'Otto Offen', tel: '0301234511' });
  return { V, id, andere };
}
const verfuegung = (V, werte) => V.listenEintragHinzufuegen(B, L, Object.assign({ instrument: 'custodianship-declaration', dateOfLastChange: '2026-01-02' }, werte));

test('[Angehörige·Privat] drei Felder: „Privat“ ohne Kennung, und die Personenliste führt die Person nicht', async () => {
  for (const feld of DREI) {
    const a = await depot(true); verfuegung(a.V, { [feld]: { ref: a.id } });
    const vorher = JSON.stringify(a.V.getData());
    const s = a.V.angehoerigenCacheModell();
    assert.deepEqual(JSON.parse(JSON.stringify(s.sektoren[B][L][0][feld])), { override: 'Privat' }, feld);
    assert.ok(!nennt(s) && !JSON.stringify(s).includes(a.id), feld);
    assert.ok(s.menschen.some((m) => m.id === a.andere), 'die andere Person bleibt in der Liste');
    assert.equal(JSON.stringify(a.V.getData()), vorher, 'das Depot bleibt, wie es ist');
    const b = await depot(false); verfuegung(b.V, { [feld]: { ref: b.id } });
    const k = b.V.angehoerigenCacheModell();
    assert.equal(k.sektoren[B][L][0][feld].ref, b.id, feld);
    assert.ok(nennt(k), 'Kontrolle: nicht privat steht mit Namen da');
  }
});
test('[Angehörige·Privat·Liste] ohne jeden Verweis führt die Personenliste die private Person nicht', async () => {
  const { V, andere } = await depot(true);
  const s = V.angehoerigenCacheModell();
  assert.ok(!nennt(s));
  assert.ok(s.menschen.some((m) => m.id === andere));
});
test('[Angehörige·Privat·Bevollmächtigte] als Bevollmächtigte bleibt sie mit Namen, die Betreuungsverfügung daneben sagt „Privat“', async () => {
  const { V, id } = await depot(true);
  V.listenEintragHinzufuegen(B, L, { instrument: 'enduring-power-of-attorney', dateOfLastChange: '2026-01-02', authorizedPersons: [{ ref: id }] });
  verfuegung(V, { proposedPerson: { ref: id } });
  const s = V.angehoerigenCacheModell(), zeilen = s.sektoren[B][L];
  assert.equal(zeilen.find((z) => z.authorizedPersons).authorizedPersons[0].ref, id);
  assert.equal(zeilen.find((z) => z.proposedPerson).proposedPerson.override, 'Privat');
  assert.ok(s.menschen.some((m) => m.id === id));
});
test('[Angehörige·Privat·Selbst eingetragen] als Notfallkontakt bleibt sie', async () => {
  const { V, id } = await depot(true);
  V.sektorFeldSetzen('health', 'emergencyContacts', [{ ref: id }]);
  const s = V.angehoerigenCacheModell();
  assert.equal(s.sektoren.health.emergencyContacts[0].ref, id);
  assert.ok(s.menschen.some((m) => m.id === id));
});
/* Entschieden am 23.12.2026: Auf der Notfallkarte und in der Notfall-Datei steht eine private bevollmächtigte Person mit Name und Nummer,
   denn dort wird sie im Notfall gebraucht. Diese Probe hält das fest, damit die Zurückhaltung der anderen Ausgaben sie nicht mitnimmt. */
test('[Notfall·Privat·Bevollmächtigte] Notfallkarte und Notfall-Datei nennen sie mit Name und Nummer', async () => {
  const { V } = ladeKern({ zusatzBindungen: ['cardModel', '_cardWay', '_formatFunctionIf'] });
  await V.depotAnlegen('notfall-privat-2026');
  V.akteurSelbstErklaeren('Ida Inhaberin');
  const id = V.personHinzufuegen({ name: NAME, tel: TEL, nichtMitgeben: true });
  V.listenEintragHinzufuegen(B, L, { instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'vorsorge', dateOfLastChange: '2026-01-02', authorizedPersons: [{ ref: id }] });
  for (const [weg, x] of [['Notfallkarte', V.__zusatz.cardModel()], ['Notfall-Datei', V.__zusatz._formatFunctionIf(V.__zusatz._cardWay('record').function)(new Date('2026-12-23T08:00:00Z'))]]) {
    const s = JSON.stringify(x);
    assert.ok(s.includes(NAME) && s.includes(TEL), weg);
  }
});
