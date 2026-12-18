'use strict';
/* ════════════════════════════════════════════════════════════════════════
   „Die Ereignis-Achse — Einträge, die veralten, sagen es"
   (13.08.2026), Zug 1 — Datenmodell + Migration.
   ────────────────────────────────────────────────────────────────────────
   Ein Prüfanlass kann aus einem EREIGNIS kommen statt aus der Zeit
   (Familienstandswechsel/Tod/Betreuungsbeginn), zusätzlich zu ablaufDatum/
   pruefIntervallMonate. Bestandseinträge bekommen KEINEN rückwirkenden
   Anlass (Migration ist additiv, erfindet nichts — derselbe Grundsatz wie
   bei „Ausdrücklich keine", 12.08.2026).
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const PW = 'ereignis-achse-pw';

async function depotMitVollmacht() {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Tester');
  const partnerId = V.personHinzufuegen({ name: 'Jonas Partner' });
  V.listenEintragHinzufuegen('advanceCare', 'provisionInstruments',
    { instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'vorsorge', authorizedPersons: [{ ref: partnerId }] });
  const zeile = V.getData().sektoren.advanceCare.provisionInstruments[0];
  return { V, partnerId, zeilenId: zeile.id };
}

test('[Zug1] EREIGNIS_ACHSE_FELDER: authorizedPersons trägt alle drei Ereignisse', async () => {
  const { V } = ladeKern();
  const e = V.EREIGNIS_ACHSE_FELDER.find(x => x.feldId === 'provisionInstruments' && x.unterFeldId === 'authorizedPersons');
  assert.ok(e, 'authorizedPersons fehlt in der Registry');
  assert.deepEqual(e.ereignisse.slice().sort(), ['betreuung', 'familienstand', 'tod']);
});

test('[Zug1] ereignisMarkieren: legt ein neues, UNDATIERTES Dokument an, wenn noch keines existiert', async () => {
  const { V, partnerId, zeilenId } = await depotMitVollmacht();
  assert.equal(V.dokumenteFuerEintrag('advanceCare', 'provisionInstruments', zeilenId).length, 0,
    'Vorbedingung: noch kein Dokument (kein Datum gesetzt)');
  const m = V.ereignisMarkieren('familienstand', partnerId, new Date());
  assert.equal(m.length, 1, 'ROT ERWARTET, wenn falsch: genau ein Dokument muss markiert werden');
  const docs = V.dokumenteFuerEintrag('advanceCare', 'provisionInstruments', zeilenId);
  assert.equal(docs.length, 1);
  assert.equal(docs[0].gueltigAb, null, 'neu angelegtes Dokument bleibt undatiert (kein erfundenes Datum)');
  assert.ok(Array.isArray(docs[0].ereignisAnlaesse) && docs[0].ereignisAnlaesse.some(a => a.typ === 'familienstand'));
});

test('[Zug1] ereignisMarkieren: nicht-referenzierte Person markiert nichts', async () => {
  const { V } = await depotMitVollmacht();
  const fremdeId = V.personHinzufuegen({ name: 'Fremde Person' });
  const m = V.ereignisMarkieren('familienstand', fremdeId, new Date());
  assert.equal(m.length, 0);
});

test('[Zug1] ereignisMarkieren: idempotent — zweimal derselbe Anlass erzeugt keinen zweiten Eintrag', async () => {
  const { V, partnerId, zeilenId } = await depotMitVollmacht();
  V.ereignisMarkieren('familienstand', partnerId, new Date());
  V.ereignisMarkieren('familienstand', partnerId, new Date());
  const doc = V.dokumenteFuerEintrag('advanceCare', 'provisionInstruments', zeilenId)[0];
  assert.equal(doc.ereignisAnlaesse.filter(a => a.typ === 'familienstand').length, 1);
});

test('[Zug1] ereignisMarkieren: kein Ereignis für einen Kontakt (hausarzt) — Registry lehnt ab (kein provisionInstruments-Unterfeld)', async () => {
  const { V, partnerId } = await depotMitVollmacht();
  V.sektorFeldSetzen('health', 'generalPractitioner', { ref: partnerId });
  const m = V.ereignisMarkieren('familienstand', partnerId, new Date());
  // Die Vollmacht selbst bleibt der einzige Treffer — generalPractitioner ist kein registriertes
  // provisionInstruments-Unterfeld und kann per Konstruktion nicht auftauchen.
  assert.equal(m.length, 1);
});

test('[Zug1] dokumentEreignisSchliessen: nimmt EINEN Anlass, ohne den Eintrag zu bearbeiten', async () => {
  const { V, partnerId, zeilenId } = await depotMitVollmacht();
  V.ereignisMarkieren('familienstand', partnerId, new Date());
  V.ereignisMarkieren('tod', partnerId, new Date());
  const [doc] = V.dokumenteFuerEintrag('advanceCare', 'provisionInstruments', zeilenId);
  assert.equal(doc.ereignisAnlaesse.length, 2);
  V.dokumentEreignisSchliessen(doc.id, 'familienstand');
  const nachher = V.dokumentLesen(doc.id);
  assert.equal(nachher.ereignisAnlaesse.length, 1, 'ROT ERWARTET, wenn falsch: nur der eine Anlass verschwindet');
  assert.equal(nachher.ereignisAnlaesse[0].typ, 'tod');
  // Die eigentlichen Vorsorge-Daten (authorizedPersons) bleiben unberührt — kein Bearbeiten nötig.
  const zeile = V.getData().sektoren.advanceCare.provisionInstruments.find(z => z.id === zeilenId);
  assert.equal(zeile.authorizedPersons[0].ref, partnerId);
});

test('[Zug1] dokumentEreignisSchliessen ohne Typ-Argument: schließt ALLE Anlässe', async () => {
  const { V, partnerId, zeilenId } = await depotMitVollmacht();
  V.ereignisMarkieren('familienstand', partnerId, new Date());
  V.ereignisMarkieren('tod', partnerId, new Date());
  const [doc] = V.dokumenteFuerEintrag('advanceCare', 'provisionInstruments', zeilenId);
  V.dokumentEreignisSchliessen(doc.id);
  assert.equal(V.dokumentLesen(doc.id).ereignisAnlaesse.length, 0);
});

/* ── Wächter (Zug 4 an dieser Stelle mitgeprüft, weil er dieselbe Registry trägt) ── */

test('[Zug4] ereignisAchseWaechterFunde: gegen die ECHTE Struktur — 0 unregistrierte Personen-Referenzfelder', async () => {
  const { V } = ladeKern();
  const funde = V.ereignisAchseWaechterFunde();
  assert.deepEqual(funde, [],
    'ROT ERWARTET, wenn falsch: jedes entitaet:person-Feld muss zugeordnet oder ausgenommen sein:\n'
    + JSON.stringify(funde, null, 1));
});

test('[Zug4·Rotmachbarkeit] ein neues, unregistriertes Personen-Referenzfeld schlägt an', async () => {
  const { V } = ladeKern();
  const vorher = V.SEKTOREN.length;
  const fingiert = { id: 'ganz_neues_vorsorge_referenzfeld', label: 'Testfeld', typ: 'ref', entitaet: 'person' };
  const sek = V.SEKTOREN.find(s => s.id === 'identity');
  sek.sektionen[0].felder.push(fingiert);
  try {
    const funde = V.ereignisAchseWaechterFunde();
    assert.equal(vorher, V.SEKTOREN.length, 'Positivkontrolle: kein Sektor verschwunden');
    assert.ok(funde.some(f => f.feldId === 'ganz_neues_vorsorge_referenzfeld'),
      'ROT ERWARTET, wenn falsch: der Wächter muss ein frisch eingesetztes, unregistriertes Feld finden');
  } finally {
    sek.sektionen[0].felder.pop();   // zurücknehmen
  }
  assert.deepEqual(V.ereignisAchseWaechterFunde(), [], 'nach der Rücknahme wieder sauber');
});

/* ── Migration: additiv, KEIN erfundener Anlass an Bestandseinträgen ── */

test('[Zug1·Migration] ein Alt-Depot mit bestehenden Dokumenten bekommt KEINE ereignisAnlaesse fabriziert', async () => {
  const { V } = await depotMitVollmacht();
  const alt = V.getData();
  // Ein Bestands-Dokument simulieren, wie es vor Schema 62 aussah (kein ereignisAnlaesse-Feld).
  alt.dokumente.push({ id: 'alt-dok-1', typ: 'enduring-power-of-attorney', sektorId: 'vorsorge', gueltigAb: '2020-01-01',
    aktualisiertAm: '2020-01-01', erstelltAm: '2020-01-01', felder: [], mappeRef: null,
    istStandard: false, quelle: 'eigen', sensibel: false, adresse: '', partei: '' });
  alt.schemaVersion = 61;
  V.depotNormalisieren(alt);
  assert.ok(alt.schemaVersion >= 62, 'Migration bis mindestens Schema 62 gelaufen');
  for (const doc of alt.dokumente) {
    assert.ok(!doc.ereignisAnlaesse || doc.ereignisAnlaesse.length === 0,
      'ROT ERWARTET, wenn falsch: kein Bestandsdokument darf einen erfundenen Ereignis-Anlass tragen — Dokument ' + doc.id);
  }
});

/* ── Ein Feld erklärt seine Ereignis-Achse im Template (16.12.2026, U2-ADR-534) ──────────────────────
   Der Kern nennt keinen Feldnamen eines Templates. Ein eingebautes Personen-Referenzfeld, das in keiner Registry steht,
   ordnet sich darum selbst zu: `ereignisAchse: { ausgenommen: '<Grund>' }` oder `{ ereignisse: [...] }` aus EREIGNIS_ARTEN.
   Eine ungültige oder fehlende Erklärung bleibt ein Fund. */
test('[Ereignis·Template-Erklärung] ein Feld mit gültiger Erklärung ist zugeordnet; ohne oder mit ungültiger Erklärung bleibt es ein Fund', () => {
  const { V } = ladeKern();
  const sek = V.SEKTOREN.find((s) => s.id === 'identity');
  const fall = (id, erklaerung) => {
    const f = { id, label: 'Testfeld', typ: 'ref', entitaet: 'person' };
    if (erklaerung !== undefined) f.ereignisAchse = erklaerung;
    sek.sektionen[0].felder.push(f);
    try {
      const fund = V.ereignisAchseWaechterFunde().some((x) => x.feldId === id);
      return { fund };
    } finally { sek.sektionen[0].felder.pop(); }
  };
  assert.equal(fall('erkl_ausgenommen', { ausgenommen: 'test-grund' }).fund, false, 'ausgenommen mit Grund: zugeordnet');
  assert.equal(fall('erkl_ereignisse', { ereignisse: ['familienstand', 'tod'], dokumentTyp: 'test-dokument' }).fund, false, 'flach mit Ereignissen und Träger: zugeordnet');
  assert.equal(fall('erkl_ohne').fund, true, 'ohne Erklärung: ein Fund');
  assert.equal(fall('erkl_leer', { ausgenommen: '  ' }).fund, true, 'leerer Grund: ein Fund');
  assert.equal(fall('erkl_unbekannt', { ereignisse: ['umzug'] }).fund, true, 'unbekanntes Ereignis: ein Fund');
  assert.equal(fall('erkl_beides', { ausgenommen: 'x', ereignisse: ['tod'] }).fund, true, 'beides zugleich: ein Fund');
  assert.deepEqual(V.ereignisAchseWaechterFunde(), [], 'nach der Rücknahme wieder sauber');
});

test('[Ereignis·Template-Wirkung] eine Erklärung `ereignisse` an einem eingebauten Feld markiert beim Ereignis', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Tester');
  const genannt = V.personHinzufuegen({ name: 'Genannte Person' });
  const fremd = V.personHinzufuegen({ name: 'Andere Person' });
  const sek = V.SEKTOREN.find((s) => s.id === 'identity');
  const feld = { id: 'erkl_wirkung', label: 'Testfeld', typ: 'refMehrfach', entitaet: 'person',
    ereignisAchse: { ereignisse: ['familienstand', 'tod'], dokumentTyp: 'test-dokument' } };
  sek.sektionen[0].felder.push(feld);
  try {
    V.sektorFeldSetzen('identity', 'erkl_wirkung', [{ ref: genannt }]);
    assert.deepEqual(V.ereignisMarkieren('tod', fremd, new Date()), [], 'eine nicht genannte Person markiert nichts');
    assert.equal(V.dokumentFuerTyp('test-dokument'), null, 'Vorbedingung: noch kein Dokument des Typs');
    const m = V.ereignisMarkieren('tod', genannt, new Date());
    const doc = V.dokumentFuerTyp('test-dokument');
    assert.ok(doc, 'der Träger entsteht über dokumentTyp');
    assert.deepEqual(m, [doc.id]);
    assert.ok(doc.ereignisAnlaesse.some((a) => a.typ === 'tod'));
    assert.deepEqual(V.ereignisMarkieren('betreuung', genannt, new Date()), [], 'nicht erklärte Art markiert nichts');
    // flach mit `ereignisse` ohne `dokumentTyp` hat keinen Träger: ein Fund
    feld.ereignisAchse = { ereignisse: ['tod'] };
    assert.ok(V.ereignisAchseWaechterFunde().some((x) => x.feldId === 'erkl_wirkung'), 'flach ohne dokumentTyp: ein Fund');
    feld.ereignisAchse = { ereignisse: ['tod'], dokumentTyp: '  ' };
    assert.ok(V.ereignisAchseWaechterFunde().some((x) => x.feldId === 'erkl_wirkung'), 'leerer dokumentTyp: ein Fund');
  } finally { sek.sektionen[0].felder.pop(); }
  assert.deepEqual(V.ereignisAchseWaechterFunde(), [], 'nach der Rücknahme wieder sauber');
});
