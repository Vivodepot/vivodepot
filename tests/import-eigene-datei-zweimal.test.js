'use strict';
/* Befund IMPORT-LISTENZEILE-DOPPELT (23.12.2026, HOCH): wer die eigene Datei zweimal in dasselbe Depot importierte, bekam jede
   Listenzeile noch einmal, mit derselben Kennung. Danach nannte das Dokument zur zweiten Vollmacht die Person der ersten, und beim
   Zusammenführen zweier Fassungen fiel eine Änderung ohne Frage weg. Gehalten wird, für jede Liste aus dem Katalog und für beide Wege
   (Datensatz des Bereichs, Voll-Sicherung):
     (a) dieselbe Datei noch einmal importiert ändert die Listen nicht;
     (b) steht unter derselben Kennung etwas anderes, fragt die Vorschau; ohne Auswahl bleibt die Zeile, mit Auswahl gilt die Datei,
         und was die Datei nicht nennt, bleibt stehen. Eine Vorsorge-Zeile kommt dagegen dazu, mit eigener Kennung;
     (c) ein Depot, das gleiche Kennungen schon trägt, bekommt beim Öffnen eigene; keine Zeile fällt weg, zwei Geräte vergeben dieselben;
     (d) das Zusammenführen eines solchen Depots verliert keine Änderung ohne Frage.
   Rot-Beweis: ohne den Abgleich in importAnwenden sind (a) und (b) rot, ohne _rowsWithOwnId (c) und (d). Alle Angaben sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const PW = 'eigene-datei-zweimal-probe-2026';
const NAMEN = ['bereichDatensatz', 'bereicheAlle', 'listenEintragAktualisieren', 'listenEintragEntfernen', 'fassungenVergleichen', 'fassungenZusammenfuehren',
  'dokumentHTML', '_importListMatch', '_rowsWithOwnId', '_depotSeparateRowIds', 'flowImportVorschau', 'ui', '_feldVerifiziertStaemmig', 'rowReferenceText'];
const PERSON = 'Ottilie Brennnessel', ANDERE = 'Kasimir Haselnuss';
const kopie = (x) => JSON.parse(JSON.stringify(x));

async function depot() {
  const { V } = ladeKern({ zusatzBindungen: NAMEN });
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Probe');
  V.personHinzufuegen({ name: PERSON }); V.personHinzufuegen({ name: ANDERE });
  return { V, F: V.__zusatz, person: (n) => V.getData().menschen.find((m) => m.name === n).id };
}
function wert(u, i, pid) {
  const o = u.optionen || [];
  const optionswert = (x) => (typeof x === 'string' ? x : (x && (x.wert !== undefined ? x.wert : x.id)));
  if (u.typ === 'datum') return '2020-01-0' + (i + 1);
  if (u.typ === 'auswahl') return optionswert(o[i % Math.max(1, o.length)]);
  if (u.typ === 'mehrfachauswahl') return o.length ? [optionswert(o[0])] : undefined;
  if ((u.typ === 'ref' || u.typ === 'refMehrfach') && (u.entitaet || 'person') !== 'person') return undefined;
  if (u.typ === 'ref') return { ref: pid };
  if (u.typ === 'refMehrfach') return [{ ref: pid }];
  return (u.typ === 'text' || u.typ === 'textarea') ? u.id + '-' + i : undefined;
}
function zeile(feld, i, pid) {
  const z = { id: 'z' + i };
  for (const u of feld.unterFelder || []) { const w = wert(u, i, pid); if (w !== undefined) z[u.id] = w; }
  return z;
}
function listen(F) {
  const aus = [];
  for (const s of F.bereicheAlle()) for (const sek of s.sektionen || []) for (const f of sek.felder || []) if (f.typ === 'liste') aus.push({ sektorId: s.id, feld: f });
  return aus;
}
function datei(k, weg, sektorId) {
  const roh = weg === 'voll' ? k.V.vollExportJSON({ sensibel: true }) : k.F.bereichDatensatz(sektorId, { sensibel: true });
  return typeof roh === 'string' ? roh : JSON.stringify(roh);
}
const planen = (V, text) => V.importPlan(V.importFormatErkennen(text, undefined), text);
const setzen = (V, sektorId, feldId, zeilen) => { const d = V.getData(); d.sektoren[sektorId] = Object.assign({}, d.sektoren[sektorId], { [feldId]: zeilen }); V.setData(d); };
const lesen = (V, sektorId, feldId) => V.getData().sektoren[sektorId][feldId];

for (const weg of ['datensatz', 'voll']) {
  test('[Zweimal·' + weg + '] dieselbe eigene Datei noch einmal importiert ändert keine Liste aus dem Katalog', async () => {
    const k = await depot(); const { V, F } = k;
    const alle = listen(F);
    assert.ok(alle.length > 20, 'der Katalog trägt Listen: ' + alle.length);
    const doppelt = [];
    for (const { sektorId, feld } of alle) {
      setzen(V, sektorId, feld.id, [zeile(feld, 0, k.person(PERSON)), zeile(feld, 1, k.person(PERSON))]);
      const vorher = JSON.stringify(lesen(V, sektorId, feld.id));
      const text = datei(k, weg, sektorId);
      assert.ok(text.includes('"' + feld.id + '"'), sektorId + '.' + feld.id + ' steht in der Datei');
      for (let i = 0; i < 2; i++) V.importAnwenden(planen(V, text), {});
      if (JSON.stringify(lesen(V, sektorId, feld.id)) !== vorher) doppelt.push(sektorId + '.' + feld.id);
      setzen(V, sektorId, feld.id, []);
    }
    assert.deepEqual(doppelt, []);
  });

  test('[Zweimal·' + weg + '·Abweichend] unter derselben Kennung steht etwas anderes: die Vorschau fragt, still ändert sich nichts', async () => {
    const k = await depot(); const { V, F } = k;
    setzen(V, 'finance', 'accounts', [{ id: 'k1', iban: 'Konto A' }]);
    const text = datei(k, weg, 'finance');
    setzen(V, 'finance', 'accounts', [{ id: 'k1', iban: 'Konto B', note: 'später ergänzt' }]);
    const plan = planen(V, text);
    const ab = F._importListMatch(plan.listen.find((l) => l.feldId === 'accounts'));
    assert.deepEqual([ab.added.length, ab.same.length, ab.differing.length], [0, 0, 1]);
    assert.match(ab.differing[0].altText, /Konto B/); assert.match(ab.differing[0].neuText, /Konto A/);
    const ohne = V.importAnwenden(plan, {});
    assert.deepEqual(kopie(lesen(V, 'finance', 'accounts')), [{ id: 'k1', iban: 'Konto B', note: 'später ergänzt' }]);
    assert.ok(ohne.konflikteOffen >= 1, 'die offene Abweichung ist gezählt');
    V.importAnwenden(planen(V, text), { auswahl: [ab.differing[0].key] });
    assert.deepEqual(kopie(lesen(V, 'finance', 'accounts')), [{ id: 'k1', iban: 'Konto A', note: 'später ergänzt' }], 'die Datei gilt, die eigene Ergänzung bleibt');
  });

  test('[Zweimal·' + weg + '·Neue Zeile] eine Zeile, die es hier nicht gibt, kommt dazu', async () => {
    const k = await depot(); const { V } = k;
    setzen(V, 'finance', 'accounts', [{ id: 'k1', iban: 'Konto A' }, { id: 'k2', iban: 'Konto C' }]);
    const text = datei(k, weg, 'finance');
    setzen(V, 'finance', 'accounts', [{ id: 'k1', iban: 'Konto A' }]);
    V.importAnwenden(planen(V, text), {});
    assert.deepEqual(kopie(lesen(V, 'finance', 'accounts')).map((z) => z.id + ':' + z.iban), ['k1:Konto A', 'k2:Konto C']);
  });
}

for (const weg of ['datensatz', 'voll']) {
  test('[Zweimal·' + weg + '·Vorsorge] eine andere Vollmacht ersetzt keine: sie kommt einmal dazu, mit eigener Kennung', async () => {
    const k = await depot(); const { V } = k;
    const vm = (n) => ({ id: 'vm1', instrument: 'enduring-power-of-attorney', authorizedPersons: [{ ref: k.person(n) }] });
    setzen(V, 'advanceCare', 'provisionInstruments', [vm(PERSON)]);
    const text = datei(k, weg, 'advanceCare');
    setzen(V, 'advanceCare', 'provisionInstruments', [vm(ANDERE)]);
    for (let i = 0; i < 3; i++) V.importAnwenden(planen(V, text), {});
    const da = lesen(V, 'advanceCare', 'provisionInstruments');
    assert.deepEqual(da.map((z) => z.authorizedPersons[0].ref), [k.person(ANDERE), k.person(PERSON)]);
    assert.notEqual(da[0].id, da[1].id);
  });
}

test('[Zweimal·Vorschau] die Vorschau nennt die abweichende Zeile mit beiden Angaben und zählt nur, was dazukommt', async () => {
  const k = await depot(); const { V, F } = k;
  setzen(V, 'finance', 'accounts', [{ id: 'k1', iban: 'Konto A' }, { id: 'k2', iban: 'Konto C' }, { id: 'k3', iban: 'Konto E' }]);
  const text = datei(k, 'datensatz', 'finance');
  setzen(V, 'finance', 'accounts', [{ id: 'k1', iban: 'Konto B' }, { id: 'k3', iban: 'Konto E' }]);
  let html = ''; const echt = F.ui.modal;
  F.ui.modal = (o) => { html = o.koerperHTML; return () => {}; };
  try { F.flowImportVorschau(planen(V, text)); } finally { F.ui.modal = echt; }
  assert.match(html, /data-k="finance\/accounts\/k1"[^<]*>[^<]*Konto B[^<]*Konto A/);
  assert.match(html, /<li>[^<]*: 1 [^<]*<\/li>/, 'eine Zeile kommt dazu');
  assert.ok(!html.includes('accounts/k3'), 'die gleiche Zeile wird nicht gefragt');
  F.ui.modal = (o) => { html = o.koerperHTML; return () => {}; };
  setzen(V, 'finance', 'accounts', [{ id: 'k1', iban: 'Konto A' }, { id: 'k2', iban: 'Konto C' }, { id: 'k3', iban: 'Konto E' }]);
  try { F.flowImportVorschau(planen(V, text)); } finally { F.ui.modal = echt; }
  assert.ok(!/i-konflikt|: \d+ neue/.test(html), 'dieselbe Datei: nichts Neues, keine Frage');
});

test('[Gleiche Kennung·Öffnen] jede Zeile bekommt eine eigene Kennung, keine fällt weg, jedes Gerät vergibt dieselbe', async () => {
  const { F } = await depot();
  const d = { sektoren: { finance: { accounts: [{ id: 'k1', iban: 'A' }, { id: 'k1', iban: 'A' }, { id: 'k2', iban: 'C' }, { id: 'k1', iban: 'B' }], text: 'x' } } };
  const zweites = kopie(d);
  F._depotSeparateRowIds(d); F._depotSeparateRowIds(zweites);
  assert.deepEqual(kopie(d.sektoren.finance.accounts), [{ id: 'k1', iban: 'A' }, { id: 'k1.2', iban: 'A' }, { id: 'k2', iban: 'C' }, { id: 'k1.3', iban: 'B' }]);
  assert.deepEqual(kopie(zweites), kopie(d));
  const einmal = JSON.stringify(d); F._depotSeparateRowIds(d);
  assert.equal(JSON.stringify(d), einmal, 'ein zweiter Lauf ändert nichts');
});

test('[Gleiche Kennung·Öffnen] der Weg beim Öffnen trennt die Kennungen', async () => {
  const { V } = await depot();
  setzen(V, 'finance', 'accounts', [{ id: 'k1', iban: 'A' }, { id: 'k1', iban: 'B' }]);
  const umschlag = await V.depotSerialisieren();
  await V.depotLaden(umschlag, PW);
  assert.deepEqual(kopie(lesen(V, 'finance', 'accounts')), [{ id: 'k1', iban: 'A' }, { id: 'k1.2', iban: 'B' }]);
});

test('[Gleiche Kennung·Herkunft] eine Zeile aus einem geprüften Nachweis bleibt es auch mit eigener Kennung, ein Verweis trifft dieselbe Zeile wie vorher', async () => {
  const { V, F } = await depot();
  for (const iban of ['A', 'B']) V.listenEintragHinzufuegen('finance', 'accounts', { id: 'k1', iban }, { verifiziert: true });
  const d = V.getData(); F._depotSeparateRowIds(d); V.setData(d);
  const da = lesen(V, 'finance', 'accounts');
  assert.deepEqual(da.map((z) => z.id), ['k1', 'k1.2']);
  for (const z of da) assert.equal(F._feldVerifiziertStaemmig('finance', 'accounts', { eintragId: z.id }), true, z.id);
  assert.equal(da.find((z) => z.id === 'k1').iban, 'A', 'die alte Kennung nennt weiter die erste Zeile');
});

test('[Gleiche Kennung·Herkunft·gemischt] ist nur ein Stempel der Kennung geprüft, gilt die getrennte Zeile nicht als geprüft', async () => {
  for (const reihe of [[false, true], [true, false]]) {
    const { V, F } = await depot();
    reihe.forEach((v, i) => V.listenEintragHinzufuegen('finance', 'accounts', { id: 'k1', iban: 'AB'[i] }, v ? { verifiziert: true, bestaetigtVon: { anbieterName: 'Stelle' } } : {}));
    const d = V.getData(); F._depotSeparateRowIds(d); V.setData(d);
    assert.equal(F._feldVerifiziertStaemmig('finance', 'accounts', { eintragId: 'k1.2' }), false, String(reihe));
    const st = d.urheberschaft.finance.accounts.filter((x) => x.eintragId === 'k1.2').pop();
    assert.ok(st && !('bestaetigtVon' in st), 'die Kopie nennt keine Stelle');
  }
});

test('[Gleiche Kennung·Bankvollmacht] das Konto findet seine Bankvollmacht auch, wenn erst die zweite Zeile sie ist', async () => {
  const k = await depot(); const { V, F } = k;
  const vm = (art, n) => ({ id: 'vm1', instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: art, authorizedPersons: [{ ref: k.person(n) }] });
  const verweis = () => lesen(V, 'finance', 'accounts')[0].bankingPowersOfAttorneyFrom[0];
  for (const [arten, soll] of [[['general', 'bank'], 'vm1.2'], [['bank', 'general'], 'vm1'], [['bank', 'bank'], 'vm1']]) {
    setzen(V, 'finance', 'accounts', [{ id: 'k1', iban: 'A', bankingPowersOfAttorneyFrom: [{ ref: 'vm1' }] }]);
    setzen(V, 'advanceCare', 'provisionInstruments', [vm(arten[0], PERSON), vm(arten[1], ANDERE)]);
    const vorher = F.rowReferenceText(verweis(), 'bank-power-of-attorney', true);
    const d = V.getData(); F._depotSeparateRowIds(d); V.setData(d);
    assert.equal(verweis().ref, soll, arten.join());
    assert.ok(vorher && F.rowReferenceText(verweis(), 'bank-power-of-attorney', true) === vorher, arten.join() + ': dieselbe Vollmacht wie vorher');
  }
});

test('[Zweimal·Signiert] ein signierter Nachweis legt sich nicht über eine eigene Zeile: er kommt dazu, die eigene bleibt ungeprüft', async () => {
  const k = await depot(); const { V, F } = k;
  setzen(V, 'finance', 'accounts', [{ id: 'k1', iban: 'Konto A' }]);
  const text = datei(k, 'datensatz', 'finance');
  setzen(V, 'finance', 'accounts', []);
  V.listenEintragHinzufuegen('finance', 'accounts', { id: 'k1', iban: 'Konto B', note: 'später ergänzt' }, {});
  const plan = () => { const p = planen(V, text); p.signiert = true; for (const l of p.listen) l.signiert = true; return p; };
  for (let i = 0; i < 2; i++) V.importAnwenden(plan(), { alleKonflikte: true });
  const da = lesen(V, 'finance', 'accounts');
  assert.deepEqual(da.map((z) => [z.iban, z.note || '']), [['Konto B', 'später ergänzt'], ['Konto A', '']]);
  assert.deepEqual(da.map((z) => F._feldVerifiziertStaemmig('finance', 'accounts', { eintragId: z.id })), [false, true]);
});

test('[Zweimal·Fremdes Format] eine Kennung aus einem fremden Format trifft keine Zeile hier: beide bleiben, mit verschiedenen Kennungen', async () => {
  const k = await depot(); const { V } = k;
  setzen(V, 'finance', 'accounts', [{ id: '1', iban: 'Konto A' }]);
  // Welche Datei Kennungen von hier trägt, sagt allein der Leser im Kern, kein Format-Modul.
  for (const weg of ['datensatz', 'voll']) assert.ok(planen(V, datei(k, weg, 'finance')).listen.every((l) => l.ownIds === true), weg);
  V.importAnwenden({ zeilen: [], listen: [{ sektorId: 'finance', feldId: 'accounts', eintraege: [{ id: '1', iban: 'Konto Z' }], ownIds: false }] }, { alleKonflikte: true });
  const da = lesen(V, 'finance', 'accounts');
  assert.deepEqual(da.map((z) => z.iban), ['Konto A', 'Konto Z']);
  assert.notEqual(da[0].id, da[1].id);
});

test('[Gleiche Kennung·Vollmacht] nach dem Öffnen nennt das Dokument zur zweiten Zeile deren Person', async () => {
  const k = await depot(); const { V, F } = k;
  const vm = (n) => ({ id: 'vm1', instrument: 'enduring-power-of-attorney', authorizedPersons: [{ ref: k.person(n) }] });
  setzen(V, 'advanceCare', 'provisionInstruments', [vm(PERSON), vm(ANDERE)]);
  const d = V.getData(); F._depotSeparateRowIds(d); V.setData(d);
  const html = lesen(V, 'advanceCare', 'provisionInstruments').map((z) => F.dokumentHTML('vorsorgevollmacht', z.id));
  assert.deepEqual(html.map((h) => [h.includes(PERSON), h.includes(ANDERE)]), [[true, false], [false, true]]);
});

/* (d): eine Fassung wurde noch mit gleichen Kennungen bearbeitet (ihre Stempel nennen nur k1), die andere danach. Je Fall steht am Ende
   jede geänderte Angabe im Depot oder in einer Frage. */
test('[Gleiche Kennung·Zusammenführen] keine Änderung fällt ohne Frage weg', async () => {
  const k = await depot(); const { V, F } = k;
  V.listenEintragHinzufuegen('finance', 'accounts', { id: 'k1', iban: 'A' }, {});
  V.listenEintragHinzufuegen('finance', 'accounts', { id: 'k1', iban: 'A' }, {});
  const basis = kopie(V.getData());
  const aendern = (i, iban) => F.listenEintragAktualisieren('finance', 'accounts', i, Object.assign({}, lesen(V, 'finance', 'accounts')[i], { iban }), {});
  const alteFassung = { erste: () => aendern(0, 'B'), zweite: () => aendern(1, 'B'), beide: () => { aendern(0, 'B'); aendern(1, 'C'); }, nichts: () => {} };
  const neueFassung = { nichts: () => {}, erste: () => aendern(0, 'D'), zweite: () => aendern(1, 'D') };
  for (const [a, tunA] of Object.entries(alteFassung)) for (const [n, tunN] of Object.entries(neueFassung)) {
    V.setData(kopie(basis)); tunA(); const alt = kopie(V.getData()); F._depotSeparateRowIds(alt);
    const neu = kopie(basis); F._depotSeparateRowIds(neu); V.setData(neu); tunN();
    const geaendert = lesen({ getData: () => alt }, 'finance', 'accounts').concat(lesen(V, 'finance', 'accounts')).map((z) => z.iban).filter((x) => x !== 'A');
    const v = F.fassungenVergleichen(alt, V.getData());
    const gefragt = v.eintraege.filter((z) => z.art === 'frage' && z.ort.feldId === 'accounts').flatMap((z) => [z.alt, z.neu]).filter(Boolean).map((z) => z.iban);
    F.fassungenZusammenfuehren(v, {});
    const da = lesen(V, 'finance', 'accounts').map((z) => z.iban).concat(gefragt);
    assert.deepEqual(geaendert.filter((x) => !da.includes(x)), [], 'alte Fassung: ' + a + ', neue Fassung: ' + n);
  }
});
