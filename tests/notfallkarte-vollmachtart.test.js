'use strict';
/* Befund NOTFALLKARTE-VOLLMACHTART (17.10.2026, Fund im Code, Bericht produktfakten-vollmacht-organspende-2026-10-17.md):
   Die Notfallkarte zeigt „Bevollmächtigte Person“ aus `liste:provisionInstruments:enduring-power-of-attorney:authorizedPersons`
   und wählt im Notfall-Pfad GENAU EINE Zeile (`genauEine`, U2-ADR-096 §5a): die jüngste, ohne Datum die erste. Eine Bankvollmacht
   ist derselbe Instrumenttyp, sie unterscheidet sich nur in `typeOfPowerOfAttorney` (vorsorge | bank | betreuung). Wer eine
   Vorsorge- und eine Bankvollmacht hat, dem zeigt die Karte darum die Bankbevollmächtigte als die Person, die im Notfall
   entscheidet — wenn die Bankvollmacht jünger ist oder zuerst steht.
   Diese Probe hält: die Karte nennt die Bevollmächtigte der Vorsorgevollmacht, nie die einer Bankvollmacht — gleich, welche jünger
   ist und welche zuerst steht. Dasselbe für den Ablageort der Vollmacht. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

function depot(V, { bankJuenger = true, bankZuerst = true, datiert = true } = {}) {
  const bank = { id: 'b1', instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'bank',
    authorizedPersons: [{ ref: '', override: 'Bettina Bank' }], storageLocation: 'Bankschließfach' };
  const vorsorge = { id: 'v1', instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'vorsorge',
    authorizedPersons: [{ ref: '', override: 'Vera Vorsorge' }], storageLocation: 'Ordner Vorsorge, Regal' };
  if (datiert) {
    bank.dateOfLastChange = bankJuenger ? '2026-05-01' : '2024-05-01';
    vorsorge.dateOfLastChange = bankJuenger ? '2024-05-01' : '2026-05-01';
  }
  V.setData({ sektoren: { advanceCare: { provisionInstruments: bankZuerst ? [bank, vorsorge] : [vorsorge, bank] } } });
}
const kartenText = (V) => V.cardModel().map((z) => String(z.label) + ': ' + String(z.wert)).join('\n');

for (const fall of [
  { name: 'Bankvollmacht jünger', opt: { bankJuenger: true, bankZuerst: false } },
  { name: 'Bankvollmacht zuerst, ohne Datum', opt: { datiert: false, bankZuerst: true } },
  { name: 'Bankvollmacht älter (Positivkontrolle der heutigen Auswahl)', opt: { bankJuenger: false, bankZuerst: true } },
]) {
  test('[Notfallkarte·Vollmachtart] ' + fall.name + ': die Karte nennt die Vorsorgebevollmächtigte, nie die der Bank', () => {
    const { V } = ladeKern();
    depot(V, fall.opt);
    const t = kartenText(V);
    assert.ok(t.includes('Vera Vorsorge'), 'die Vorsorgebevollmächtigte steht auf der Karte:\n' + t);
    assert.ok(!t.includes('Bettina Bank'), 'die Bankbevollmächtigte steht nicht auf der Karte:\n' + t);
    assert.ok(!t.includes('Bankschließfach'), 'und nicht der Ablageort der Bankvollmacht');
  });
}

test('[Notfallkarte·Vollmachtart] nur eine Bankvollmacht: keine bevollmächtigte Person und kein Ablageort auf der Karte', () => {
  const { V } = ladeKern();
  V.setData({ sektoren: { advanceCare: { provisionInstruments: [
    { id: 'b1', instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'bank',
      authorizedPersons: [{ ref: '', override: 'Bettina Bank' }], storageLocation: 'Bankschließfach', dateOfLastChange: '2026-05-01' },
  ] } } });
  const t = kartenText(V);
  assert.ok(!t.includes('Bettina Bank') && !t.includes('Bankschließfach'), t);
});

test('[Notfallkarte·Vollmachtart·Format] die Vertreterin für Format-Ausgaben ist nie die Person einer Bankvollmacht', () => {
  const { V } = ladeKern();
  const mensch = (id, name) => ({ id, name, vorname: name.split(' ')[0], nachname: name.split(' ')[1] });
  V.setData({ menschen: [mensch('m-bank', 'Bettina Bank'), mensch('m-vors', 'Vera Vorsorge')], sektoren: { advanceCare: { provisionInstruments: [
    { id: 'b1', instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'bank', authorizedPersons: [{ ref: 'm-bank' }] },
    { id: 'v1', instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'vorsorge', authorizedPersons: [{ ref: 'm-vors' }] },
  ] } } });
  const r = V.formatVertreterAufloesen();
  assert.equal(r.person && r.person.id, 'm-vors', 'die Vorsorgebevollmächtigte, nicht „vertreter-mehrere“: ' + JSON.stringify(r));
  V.setData({ menschen: [mensch('m-bank', 'Bettina Bank')], sektoren: { advanceCare: { provisionInstruments: [
    { id: 'b1', instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'bank', authorizedPersons: [{ ref: 'm-bank' }] },
  ] } } });
  assert.equal(V.formatVertreterAufloesen().grund, 'vertreter-fehlt', 'nur Bankvollmacht: keine Vertreterin');
});

test('[Notfallkarte·Vollmachtart·Blatt] die Zeile „Vorsorgevollmacht“ sagt bei nur einer Bankvollmacht nicht „ja“', () => {
  const { V } = ladeKern();
  const nurBank = [{ id: 'b1', instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'bank', authorizedPersons: [{ ref: '', override: 'Bettina Bank' }] }];
  V.setData({ sektoren: { advanceCare: { provisionInstruments: nurBank } } });
  assert.equal(V.instrumentZeileModell('enduring-power-of-attorney').roh, undefined, 'nur Bank: keine Aussage');
  V.setData({ sektoren: { advanceCare: { provisionInstruments: nurBank.concat([{ id: 'v1', instrument: 'enduring-power-of-attorney', typeOfPowerOfAttorney: 'vorsorge' }]) } } });
  assert.equal(V.instrumentZeileModell('enduring-power-of-attorney').roh, 'ja', 'mit Vorsorgevollmacht: ja');
});

/* Klassenwächter: jede Stelle im Kern, die eine Zeile über `instrument === 'enduring-power-of-attorney'` wählt, nimmt entweder das
   gemeinsame Kriterium (_decidesOnTreatment, Positivliste im Modul list-row-filters), fragt ausdrücklich nach der Art, oder steht
   unten mit Grund. Eine neue Stelle, die eine Vollmacht nur nach dem Typ wählt, ist rot. */
const fs = require('node:fs');
const path = require('node:path');
const MIT_GRUND = {
  _releasedDeclarations: 'die Schleife lässt gleich danach jede Vollmacht weg, die der Filter `behandlung` nicht nennt',
  _mandateSelector: 'bildet die Adresse eines Unterfelds für die Freigabe, wählt keine Zeile; die Zeilen wählt _releasedMandates über den Filter `behandlung`',
  _heldOriginal: 'wählt ein Dokument aus „Meine Dokumente“, keine Vollmacht-Zeile; die Person bestätigt die Urschrift beim Export',
  _engineRow: 'liest die Zeile eines Dokument-Motors; bei der Vollmacht (source rowById) über ihre id, die der Aufrufer schon kennt',
  _instrumentZeileVorhanden: 'die Weiche selbst: nur der Typ wird hier unterschieden, die Auswahl geht über _decidesOnTreatment',
  _attachedRead: 'benennt den Typ der eingelesenen Urschrift, wählt keine Vollmacht-Zeile',
  _documentPlaces: 'gibt keine Zeile heraus: sucht zu einem Dokument-Datensatz jede Zeile, die gemeint sein kann, und hält ihn zurück, wenn eine davon im Ausschnitt fehlt',
  _engineRowButtonHTML: 'Knopf je Zeile der Eingabemaske: öffnet das eigene Dokument der Zeile, gibt nichts heraus',
};
// Seit 22.12.2026 nennt der Kern den Typ auch über das Inhalts-Modul: den Motor der Vollmacht oder den Typ der Bankvollmacht.
// Since 2026-12-24 the kernel reads the type of a row through instrumentTypeOf(row). The type compared with it is seen on either side. Two rows compared
// with each other (instrumentTypeOf(r) === instrumentTypeOf(e)) ask whether they are the same kind; no kind is named there.
const NAMED_TYPE = String.raw`(?:'enduring-power-of-attorney'|(?:special|row)\.instrument\b|def\.typ\b|_vorsorgeMotor\([^()]*\)\.typ\b)`;
const TYPWAHL = new RegExp([String.raw`_representation\(\)\.typ`, String.raw`[=!]==\s*` + NAMED_TYPE, String.raw`'enduring-power-of-attorney'\s*[=!]==`,
  String.raw`(?<!instrumentTypeOf\([^()]*\)\s*)[=!]==\s*instrumentTypeOf\(`].join('|'));
// The kernel also asks for the kind through the field name in the module of the provision flow (orte.artFeld).
const ASKS_KIND = /_eigenerWert\(z, _VORSORGE_ORTE\.artFeld\) === special\.kind\b/;
const KIND_FIELD = require('../tools/inhalt-module/vorsorge-ablauf-inhalt-modul.json').eintraege.orte.artFeld;
function stellenErheben(kern) {
  const stellen = [];
  let fn = null;
  kern.split('\n').forEach((z, i) => {
    const m = /^(?:async )?function ([A-Za-z_$][\w$]*)\(/.exec(z);
    if (m) fn = m[1];
    if (/^\s*\/\//.test(z) || !TYPWAHL.test(z)) return;
    const geprueft = /_decidesOnTreatment\(|typeOfPowerOfAttorney\s*===/.test(z) || ASKS_KIND.test(z);
    stellen.push({ zeile: i + 1, fn, geprueft });
  });
  return stellen;
}
const ungeklaert = (kern) => stellenErheben(kern).filter((s) => !s.geprueft && !MIT_GRUND[s.fn]).map((s) => s.fn + ':' + s.zeile);

test('[Notfallkarte·Vollmachtart·Klasse] jede Wahl einer Vollmacht-Zeile im Kern fragt nach der Art oder steht mit Grund', () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.ok(stellenErheben(kern).length >= 8, 'Positivkontrolle: die Erhebung findet die Stellen');
  assert.equal(KIND_FIELD, 'typeOfPowerOfAttorney', 'the field the kernel asks through orte.artFeld is the kind of the power of attorney');
  assert.deepEqual(ungeklaert(kern), []);
  for (const fn of Object.keys(MIT_GRUND)) assert.ok(stellenErheben(kern).some((s) => s.fn === fn), fn + ' steht noch im Kern (sonst Eintrag streichen)');
});

test('[Notfallkarte·Vollmachtart·Klasse·Rot-Beweis] eine neue Stelle, die nur nach dem Typ wählt, ist rot', () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8')
    + "\nfunction neueAusgabeVollmacht(liste) {\n  return liste.find((z) => z.instrument === 'enduring-power-of-attorney');\n}\n";
  assert.deepEqual(ungeklaert(kern).map((s) => s.split(':')[0]), ['neueAusgabeVollmacht']);
  const ueberModul = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8')
    + "\nfunction neueAusgabeUeberModul(liste) {\n  return liste.find((z) => z.instrument === _representation().typ);\n}\n";
  assert.deepEqual(ungeklaert(ueberModul).map((s) => s.split(':')[0]), ['neueAusgabeUeberModul']);
  // The same choice through instrumentTypeOf, with the named type on either side.
  for (const choice of ["instrumentTypeOf(z) === 'enduring-power-of-attorney'", "'enduring-power-of-attorney' === instrumentTypeOf(z)", '_representation().typ === instrumentTypeOf(z)',
    'instrumentTypeOf(z) === _vorsorgeMotor(name).typ', '_vorsorgeMotor(name).typ === instrumentTypeOf(z)', 'wanted === instrumentTypeOf(z)', 'def.typ === instrumentTypeOf(z)']) {
    const added = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8') + '\nfunction newOutputByType(liste) {\n  return liste.find((z) => ' + choice + ');\n}\n';
    assert.deepEqual(ungeklaert(added).map((s) => s.split(':')[0]), ['newOutputByType'], choice);
  }
  // The accepted line without its question for the kind is red.
  const real = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const withoutKind = real.replace(/ && _eigenerWert\(z, _VORSORGE_ORTE\.artFeld\) === special\.kind\b/, '');
  assert.notEqual(withoutKind, real, 'the line is there');
  assert.deepEqual(ungeklaert(withoutKind).map((s) => s.split(':')[0]), ['_vorsorgeInstrumentZeileFuerStandardTyp']);
});

/* Die Lese-App zeigt dieselbe Notfallkarte aus ihrer Handkopie von CARD_FIELDS (U2-ADR-262) und wählt die Zeile mit ihrem
   eigenen listenZeilenWaehlen. Ohne den Filter dort zeigte sie die Bankbevollmächtigte weiter, auch wenn der Kern es nicht mehr tut. */
for (const fall of [
  { name: 'Bankvollmacht jünger', opt: { bankJuenger: true, bankZuerst: false } },
  { name: 'Bankvollmacht zuerst, ohne Datum', opt: { datiert: false, bankZuerst: true } },
]) {
  test('[Notfallkarte·Vollmachtart·Lese-App] ' + fall.name + ': die Karte nennt die Vorsorgebevollmächtigte, nie die der Bank', () => {
    const { ladeLesen } = require('./load-lesen.js');
    const { V } = ladeLesen({ ohneSaat: true });
    depot(V, fall.opt);
    const t = kartenText(V);
    assert.ok(t.includes('Vera Vorsorge'), 'die Vorsorgebevollmächtigte steht auf der Karte der Lese-App:\n' + t);
    assert.ok(!t.includes('Bettina Bank') && !t.includes('Bankschließfach'), 'nichts aus der Bankvollmacht:\n' + t);
  });
}

/* The kind held back in a part of the depot that is read again (relatives, circle, complete export without the sensitive details). There the reader sees
   only the cut row, and a row without a kind counts as one for treatment. So a cut must not open a filter that the whole row does not pass. */
const KIND_HELD_BACK = 'liste:provisionInstruments:enduring-power-of-attorney:typeOfPowerOfAttorney';
const PARTS = {
  'part for relatives': (V) => V.angehoerigenCacheModell(),
  'part for a circle': (V) => V.empfaengerZuschnittModell({ id: 'k', name: 'K', bausteine: ['bereich:advanceCare'] }),
  'complete export': (V) => V.vollExportJSON().depot,
};
const READERS = { kernel: () => ladeKern().V, reader: () => require('./load-lesen.js').ladeLesen({ ohneSaat: true }).V };
function partOf(make, hold) {
  const { V } = ladeKern();
  depot(V, { bankJuenger: true, bankZuerst: true });
  for (const k of ['authorizedPersons', 'storageLocation']) V.sensibelFeldSetzen('advanceCare', KIND_HELD_BACK.replace('typeOfPowerOfAttorney', k), false);
  if (hold) V.sensibelFeldSetzen('advanceCare', KIND_HELD_BACK, true);
  return JSON.parse(JSON.stringify(make(V)));
}
for (const [part, make] of Object.entries(PARTS)) for (const [reader, load] of Object.entries(READERS)) {
  test('[Notfallkarte·Vollmachtart·Held back] ' + part + ', read by the ' + reader + ': the card names the person of the mandate for treatment, never that of the bank', () => {
    for (const hold of [false, true]) {
      const V = load();
      V.setData(partOf(make, hold));
      const t = kartenText(V);
      assert.ok(t.includes('Vera Vorsorge'), 'kind held back: ' + hold + '\n' + t);
      assert.ok(!t.includes('Bettina Bank') && !t.includes('Bankschließfach'), 'kind held back: ' + hold + '\n' + t);
    }
  });
}
test('[Notfallkarte·Vollmachtart·Held back] a cut row with a detail left stays in place and keeps every detail that opens no filter', () => {
  for (const make of Object.values(PARTS)) {
    const rows = partOf(make, true).sektoren.advanceCare.provisionInstruments;
    assert.deepEqual(rows.map((r) => [r.id, 'typeOfPowerOfAttorney' in r]), [['b1', false], ['v1', false]]);
    assert.equal(rows[1].instrument, 'enduring-power-of-attorney', 'the mandate for treatment keeps its type');
  }
});

/* A row with nothing left is missing in the parts for others (27.12.2026); before, its id stayed. The purpose above holds either way: a missing row opens no filter.
   The complete export is a measuring tool without a way for the person (U2-ADR-508) and keeps the row. */
test('[Notfallkarte·Vollmachtart·Held back] with every detail of the bank mandate held back its row is missing for relatives and circle, and the card names the mandate for treatment', () => {
  for (const [part, make] of Object.entries(PARTS)) {
    const cut = partOf((V) => {
      const [bank] = V.getData().sektoren.advanceCare.provisionInstruments;
      const own = Object.assign({}, bank, { instrument: 'living-will' });   // a kind of its own: taken back is only what belongs to this row
      V.getData().sektoren.advanceCare.provisionInstruments[0] = own;
      for (const k of Object.keys(own)) if (k !== 'id') V.sensibelFeldSetzen('advanceCare', 'liste:provisionInstruments:living-will:' + k, true);
      return make(V);
    }, false);
    const rows = cut.sektoren.advanceCare.provisionInstruments.map((r) => r.id);
    assert.deepEqual(rows, part === 'complete export' ? ['b1', 'v1'] : ['v1'], part);
    for (const load of Object.values(READERS)) {
      const V = load();
      V.setData(JSON.parse(JSON.stringify(cut)));
      const t = kartenText(V);
      assert.ok(t.includes('Vera Vorsorge') && !t.includes('Bettina Bank') && !t.includes('Bankschließfach'), part + '\n' + t);
    }
  }
});
