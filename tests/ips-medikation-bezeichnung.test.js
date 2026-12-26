'use strict';
/* Probe: Ein Medikament aus einem eingelesenen Plan geht mit getrennten Angaben ins IPS.
   Bezeichnung, Dosis, Einnahmehinweis, Grund und Zusatz stehen je am eigenen Element von MedicationStatement (FHIR R4,
   hl7.fhir.uv.ips#2.0.0), der Chip-Text bleibt, wie die Person ihn liest.
   Belegt:
     • [Bez·a] der Chip trägt die Angaben getrennt, sein Text bleibt;
     • [Bez·b] jedes Element im IPS trägt genau seine Angabe, der Name des Medikaments keine Dosis;
     • [Bez·c] Rundweg: exportiert, eingelesen und wieder exportiert ist nichts verloren, die Person liest denselben Eintrag;
     • [Bez·d] früher eingelesener Chip: nur ein eigener Dosis-Abschnitt trennt, der Rest des Texts geht nicht verloren;
     • [Bez·e] zweites Einlesen trägt fehlende Angaben nach, legt nichts doppelt an und überschreibt nichts;
     • [Bez·f] die Rückrichtung liest ein fremdes IPS, ein leeres Element ergibt kein Feld;
     • [PDF] die Klartext-Ausgabe setzt die Felder einzeln und nennt die Dosis einmal, auch eine fremde (U2-ADR-524, Nachtrag 30.11.);
     • [W2·…] ein eigener Plan behält nach dem Rundweg über das IPS seine Bezeichnung (Kennzeichen Meta.source), ein fremder Eintrag wird nicht zum eigenen;
     • [Klasse] jede Stelle, die den Namen eines Medikaments ins IPS schreibt, läuft über einen Baustein;
     • [Rot-Beweis] ohne die jeweilige Stelle im Kern fällt die Zusicherung. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { STUFEN } = require('./fixtures/migrations-stufen.js');

const JETZT = '2026-10-01T12:00:00Z';
// Erfunden: Namen, PZN und Instanz-ID stammen aus keinem echten Plan.
const PLAN = '<MP v="026" U="00112233445566778899AABBCCDDEEFF" l="de-DE">'
  + '<P g="Erika" f="Musterfrau" b="19600101"/>'
  + '<A n="Praxis Beispielweg" s="Lindenallee 3" z="12345" c="Musterstadt" t="20261106"/>'
  + '<S>'
  + '<M p="1234567" a="Beispielol 5 mg" m="1" v="1" i="nüchtern einnehmen" r="Blutdruck" x="mit Wasser"><W w="Beispielwirkstoff" s="5 mg"/></M>'
  + '<M a="Mustersalbe ohne Angabe"/>'
  + '</S></MP>';
const VOLLER_TEXT = 'Beispielol 5 mg · 1-0-1-0 · nüchtern einnehmen · Blutdruck · mit Wasser';
const KERN = path.join(__dirname, '..', 'vivodepot.html');

async function frisch(optionen) {
  const k = ladeKern(optionen);
  await k.V.depotAnlegen('pw');
  k.V.akteurSelbstErklaeren('Tester');
  return k;
}
async function mitPlan(optionen) {
  const k = await frisch(optionen);
  k.V.scanApply('medikationsplan', k.V.scanRead('medikationsplan', PLAN).plan);
  return k;
}
const klar = (w) => JSON.parse(JSON.stringify(w));
const chips = (k) => klar(k.V.getData().sektoren.health.medicationOngoing);
const bundle = (k) => klar(k.V.fhirIpsBundle(JETZT, { sensibel: true }));
/* Ein Eintrag mit Darreichungsform oder Wirkstoffen trägt seit der Medikamentenliste eine eigene Medication (medicationReference,
   tests/ips-medikation-strukturiert.test.js); hier zählt der Begriff, darum wird der Verweis zur Ansicht aufgelöst. */
const statements = (b) => b.entry.map((e) => e.resource).filter((r) => r.resourceType === 'MedicationStatement')
  .map((r) => (r.medicationReference ? { ...r, medicationCodeableConcept: b.entry.find((e) => e.fullUrl === r.medicationReference.reference).resource.code } : r));
const zuName = (b, teil) => statements(b).find((r) => r.medicationCodeableConcept.text.includes(teil));
const beispielol = (k) => zuName(bundle(k), 'Beispielol');
const feldDef = (k) => k.V.feldDefFuer('health', 'medicationOngoing');
const eingelesen = (k, b) => klar(k.V._fhirIpsFelder(b).find((x) => x.feldId === 'medicationOngoing').wert);
const chipAmBildschirm = (k, c) => [k.V.feldInputHTML(feldDef(k), c), k.V.feldWertHTML(feldDef(k), c)].map((h) => h.replace(/ data-chip="[^"]*"/g, '')
  // Jede Angabe steht am Bildschirm in einem eigenen Element mit ihrer Beschriftung (title); verglichen wird der Text.
  .replace(/<span data-chip-angabe="[^"]*" title="[^"]*">([^<]*)<\/span>/g, '$1'));
const nurElemente = (r) => ({ name: r.medicationCodeableConcept.text, dosage: r.dosage, reasonCode: r.reasonCode, note: r.note });

test('[Bez·a] der Chip trägt die Angaben getrennt, sein Text bleibt', async () => {
  const c = chips(await mitPlan())[0];
  assert.equal(c.text, VOLLER_TEXT, 'die Person liest den Eintrag wie bisher');
  assert.equal(c.name, 'Beispielol 5 mg');
  assert.equal(c.dosis, '1-0-1-0');
  assert.equal(c.instruction, 'nüchtern einnehmen');
  assert.equal(c.reason, 'Blutdruck');
  assert.equal(c.note, 'mit Wasser');
});

test('[Bez·b] jedes Element im IPS trägt genau seine Angabe', async () => {
  const k = await mitPlan();
  const r = beispielol(k);
  assert.equal(r.medicationCodeableConcept.text, 'Beispielol 5 mg', 'der Name trägt keine Dosis');
  assert.deepEqual(r.dosage, [{ text: '1-0-1-0', patientInstruction: 'nüchtern einnehmen' }]);
  assert.deepEqual(r.reasonCode, [{ text: 'Blutdruck' }]);
  assert.deepEqual(r.note, [{ text: 'mit Wasser' }]);
  assert.ok(r.text.div.includes(VOLLER_TEXT), 'der lesbare Text nennt alle Angaben');
  const ohne = zuName(bundle(k), 'Mustersalbe');
  assert.equal(ohne.medicationCodeableConcept.text, 'Mustersalbe ohne Angabe');
  for (const feld of ['dosage', 'reasonCode', 'note']) assert.equal(feld in ohne, false, feld + ' ohne Angabe fehlt');
});

test('[Bez·c] Rundweg ohne Verlust, die Person liest denselben Eintrag', async () => {
  const k = await mitPlan();
  const b1 = bundle(k);
  const zurueck = eingelesen(k, b1);
  const k2 = await frisch();
  k2.V.sektorFeldSetzen('health', 'medicationOngoing', zurueck);
  const b2 = bundle(k2);
  assert.deepEqual(nurElemente(zuName(b2, 'Beispielol')), nurElemente(zuName(b1, 'Beispielol')));
  const c = zurueck.find((x) => x.text.includes('Beispielol'));
  // Die Eingabe ist seit D38/D39 die Medikamentenliste: Name, Wann und die übrigen Angaben in eigenen Feldern und der Zeile darunter
  // (tests/medikation-seite.test.js); die Person liest jeden Abschnitt. Die Anzeige ohne Schreibrecht trägt den Text am Stück.
  const [eingabe, anzeige] = chipAmBildschirm(k2, [c]);
  for (const teil of VOLLER_TEXT.split(' · ')) assert.ok(eingabe.includes(teil), teil + ' | ' + eingabe);
  assert.ok(anzeige.includes(VOLLER_TEXT), anzeige);
});

test('[Bez·d] ein früher eingelesener Chip: nur ein eigener Dosis-Abschnitt trennt', async () => {
  const k = await frisch();
  k.V.sektorFeldSetzen('health', 'medicationOngoing', [
    { text: 'Altol 10 mg · 1-0-0 · zum Essen · Blutdruck', dosis: '1-0-0' },
    { text: 'Getipptol 1-0-0', dosis: '1-0-0' },
    { text: 'Ohnedosis · zum Essen' },
  ]);
  const b = bundle(k);
  const alt = zuName(b, 'Altol');
  assert.equal(alt.medicationCodeableConcept.text, 'Altol 10 mg');
  assert.deepEqual(alt.dosage, [{ text: '1-0-0' }]);
  assert.deepEqual(alt.note, [{ text: 'zum Essen · Blutdruck' }], 'der Rest geht nicht verloren und wird nicht gedeutet');
  assert.equal('reasonCode' in alt, false, 'kein Grund geraten');
  const getippt = zuName(b, 'Getipptol');
  assert.equal(getippt.medicationCodeableConcept.text, 'Getipptol 1-0-0', 'kein eigener Abschnitt, der Text bleibt der Name');
  assert.equal('note' in getippt, false);
  assert.equal(zuName(b, 'Ohnedosis').medicationCodeableConcept.text, 'Ohnedosis · zum Essen', 'ohne Dosis wird nichts getrennt');
  const { id: _id, ...gespeichert } = chips(k)[0];   // Herkunft je Chip: der Setter gibt dem Chip eine id
  assert.deepEqual(gespeichert, { text: 'Altol 10 mg · 1-0-0 · zum Essen · Blutdruck', dosis: '1-0-0' }, 'der gespeicherte Wert bleibt');
});

test('[Bez·e] zweites Einlesen trägt nach, doppelt nichts und überschreibt nichts', async () => {
  const k = await frisch();
  k.V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: VOLLER_TEXT, dosis: 'eigene Angabe' }]);
  const r = k.V.scanApply('medikationsplan', k.V.scanRead('medikationsplan', PLAN).plan);
  assert.equal(r.present, 1);
  const c = chips(k).find((x) => x.text === VOLLER_TEXT);
  assert.equal(chips(k).filter((x) => x.text === VOLLER_TEXT).length, 1);
  assert.equal(c.dosis, 'eigene Angabe', 'eine vorhandene Angabe bleibt');
  assert.equal(c.name, 'Beispielol 5 mg');
  assert.equal(c.instruction, 'nüchtern einnehmen');
  const stand = JSON.stringify(chips(k));
  k.V.scanApply('medikationsplan', k.V.scanRead('medikationsplan', PLAN).plan);
  assert.equal(JSON.stringify(chips(k)), stand, 'ein drittes Einlesen ändert nichts');
});

test('[Bez·f] die Rückrichtung liest ein fremdes IPS, leere Elemente ergeben kein Feld', async () => {
  const k = await frisch();
  const lies = (zusatz) => eingelesen(k, { resourceType: 'Bundle', entry: [{ resource: Object.assign({ resourceType: 'MedicationStatement', medicationCodeableConcept: { text: 'Mittel' } }, zusatz) }] })[0];
  const c = lies({ dosage: [{ text: ' 1-0-0 ', patientInstruction: ' zum Essen ' }], reasonCode: [{ text: 'Husten' }, { coding: [{ display: 'Fieber' }] }], note: [{ text: 'Erste' }, { text: 'Zweite' }] });
  assert.deepEqual(c, { text: 'Mittel', dosis: '1-0-0', instruction: 'zum Essen', reason: 'Husten · Fieber', note: 'Erste · Zweite' });
  assert.deepEqual(lies({ dosage: [{ patientInstruction: '  ' }], reasonCode: [{}], note: [{ text: '' }, null] }), { text: 'Mittel' });
  assert.deepEqual(lies({ dosage: 'x', reasonCode: 'x', note: 'x' }), { text: 'Mittel' });
  const allergie = k.V._fhirIpsFelder({ resourceType: 'Bundle', entry: [{ resource: { resourceType: 'AllergyIntolerance', code: { text: 'Hasel' }, note: [{ text: 'x' }] } }] })
    .find((x) => x.feldId === 'allergiesMedicationFoodOther');
  assert.deepEqual(klar(allergie.wert[0]), { text: 'Hasel' }, 'nur am MedicationStatement');
});

test('[Bez·g] Schema-Stufe 98 ist eingetragen', async () => {
  const k = await frisch();
  assert.ok(k.V.SCHEMA_VERSION_AKTUELL >= 98);
  assert.ok(STUFEN.some((s) => s.nach === 98), 'die Stufe steht in den Stufen-Fixtures');
});

test('[PDF] die Klartext-Ausgabe setzt die Felder einzeln und nennt auch eine fremde Dosis', async () => {
  const k = await mitPlan();
  const c = chips(k).filter((x) => x.text === VOLLER_TEXT);
  const text = k.V.feldWertText(feldDef(k), c);
  assert.equal(text, VOLLER_TEXT);
  assert.equal(text.split('1-0-1-0').length, 2, 'die Dosis steht einmal');
  const umgestellt = [{ ...c[0], text: 'Anzeige bleibt nicht massgeblich' }];
  assert.equal(k.V.feldWertText(feldDef(k), umgestellt), VOLLER_TEXT, 'die Zeile kommt aus den Einzelfeldern, nicht aus dem Chip-Text');
  const fremd = [{ text: 'Mittel', dosis: '1-0-0', instruction: 'zum Essen', reason: 'Husten' }];
  assert.equal(k.V.feldWertText(feldDef(k), fremd), 'Mittel · 1-0-0 · zum Essen · Husten', 'eine fremde Dosis steht in der Ausgabe');
  assert.equal(k.V.feldWertText(feldDef(k), [{ text: 'Altol · 1-0-0 · zum Essen', dosis: '1-0-0' }]), 'Altol · 1-0-0 · zum Essen', 'Altbestand wie bisher');
});

const ERLAUBT = [
  /let medication = \{ medicationCodeableConcept: code \};/,   // der eine Baustein
  /medicationCodeableConcept: none\('medikation'\),/,  // der feste Eintrag „keine bekannten Medikamente“
];
function schreiberAusserhalb(quelle) {
  return quelle.split('\n')
    .filter((z) => /medicationCodeableConcept\s*:/.test(z) && !/^\s*(\/\/|\/\*|\*)/.test(z))
    .filter((z) => !ERLAUBT.some((m) => m.test(z)));
}

test('[Klasse] der Name eines Medikaments kommt über einen einzigen Baustein ins IPS', () => {
  const quelle = require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(KERN);
  assert.deepEqual(schreiberAusserhalb(quelle), []);
  assert.equal(quelle.split("entriesOf(b, 'MedicationStatement.medicationCodeableConcept', ").length, 2, 'die Medikation wird an genau einer Stelle gebaut');
  assert.equal(quelle.split('const code = concept(e, name, b.fhir);').length, 2, 'der Name kommt aus genau einem Baustein');
  const nebenweg = quelle + "\nconst x = { medicationCodeableConcept: _cc(e) };\n";
  assert.equal(schreiberAusserhalb(nebenweg).length, 1, 'ein zweiter Schreiber fällt auf');
});

const STELLEN = [
  { name: 'Name', stelle: 'const code = concept(e, name, b.fhir);', neu: 'const code = concept(e, e.name, b.fhir);', fall: (r) => assert.equal(r.medicationCodeableConcept.text, VOLLER_TEXT) },
  { name: 'Dosis', stelle: '...(dose ? { text: dose } : {})', neu: '...{}', fall: (r) => assert.equal('text' in r.dosage[0], false) },
  { name: 'Hinweis', stelle: '...(instruction ? { patientInstruction: instruction } : {})', neu: '...{}', fall: (r) => assert.equal('patientInstruction' in r.dosage[0], false) },
  { name: 'Grund', stelle: '...(reason ? { reasonCode: [{ text: reason }] } : {})', neu: '...{}', fall: (r) => assert.equal('reasonCode' in r, false) },
  { name: 'Zusatz', stelle: '...(note ? { note: [{ text: note }] } : {})', neu: '...{}', fall: (r) => assert.equal('note' in r, false) },
];

test('[Rot-Beweis] ohne die jeweilige Stelle fehlt das Element', async () => {
  const quelle = require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(KERN);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-med-bez-'));
  try {
    for (const s of STELLEN) {
      assert.equal(quelle.split(s.stelle).length, 2, s.name + ': die Stelle steht genau einmal im Kern');
      const kopie = path.join(dir, 'kern.html');
      fs.writeFileSync(kopie, quelle.replace(s.stelle, s.neu));
      s.fall(zuName(bundle(await mitPlan({ htmlPfad: kopie, backen: true })), 'Beispielol'));
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Rot-Beweis·Rückweg] ohne das Lesen der Angaben geht der Hinweis beim Einlesen verloren', async () => {
  const quelle = require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(KERN);
  const stelle = 'Object.assign(entry, medicationDetails(bundle, r, Object.assign({}, names, { partsMax: limits.parts })));';
  assert.equal(quelle.split(stelle).length, 2, 'die Stelle steht genau einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-med-bez-'));
  try {
    const kopie = path.join(dir, 'kern.html');
    fs.writeFileSync(kopie, quelle.replace(stelle, ''));
    const k = await frisch({ htmlPfad: kopie, backen: true });
    const c = eingelesen(k, { resourceType: 'Bundle', entry: [{ resource: { resourceType: 'MedicationStatement', medicationCodeableConcept: { text: 'Mittel' }, dosage: [{ patientInstruction: 'zum Essen' }] } }] })[0];
    assert.equal('instruction' in c, false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('[Rot-Beweis·PDF] ohne die Einzelfelder kommt die Zeile aus dem Chip-Text', async () => {
  const quelle = require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(KERN);
  const stelle = 'const name = (bez && !chip.code) ? bez : klartext;';
  assert.equal(quelle.split(stelle).length, 2, 'die Stelle steht genau einmal im Kern');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-med-bez-'));
  try {
    const kopie = path.join(dir, 'kern.html');
    fs.writeFileSync(kopie, quelle.replace(stelle, 'const name = klartext;'));
    const k = await mitPlan({ htmlPfad: kopie, backen: true });
    const c = chips(k).filter((x) => x.text === VOLLER_TEXT);
    const text = k.V.feldWertText(feldDef(k), [{ ...c[0], text: 'Anzeige' }]);
    assert.ok(text.startsWith('Anzeige'), text);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* Ein eigener Plan, einmal über das IPS gelaufen, behält seine Bezeichnung (Kennzeichen Meta.source). Eine Dosis aus einem fremden IPS steht in PDF, QR und
   Notfallkarte ebenso; der Eintrag bleibt fremd (ohne name, mit seiner Herkunft). */
test('[W2·Rundweg] ein eigener Plan behält nach dem Rundweg die Dosis in der Klartext-Ausgabe', async () => {
  const k = await mitPlan();
  const zurueck = eingelesen(k, bundle(k));
  const k2 = await frisch();
  k2.V.sektorFeldSetzen('health', 'medicationOngoing', zurueck);
  const c = chips(k2).filter((x) => x.text.includes('Beispielol'));
  const text = k2.V.feldWertText(feldDef(k2), c);
  assert.equal(text, VOLLER_TEXT);
  assert.equal(text.split('1-0-1-0').length, 2, 'die Dosis steht einmal');
});

test('[W2·Fremd] eine Dosis aus einem fremden IPS steht in der Klartext-Ausgabe, der Eintrag bleibt fremd', async () => {
  const k = await frisch();
  const c = eingelesen(k, { resourceType: 'Bundle', entry: [{ resource: { resourceType: 'MedicationStatement', medicationCodeableConcept: { text: 'Mittel' }, dosage: [{ text: '1-0-0' }] } }] });
  assert.equal(k.V.feldWertText(feldDef(k), c), 'Mittel · 1-0-0');
  assert.equal(c[0].name, undefined, 'ein fremder Eintrag wird nicht zum eigenen');
});

const fremdesIps = (meta) => ({ resourceType: 'Bundle', entry: [{ resource: { resourceType: 'MedicationStatement', ...(meta ? { meta } : {}), medicationCodeableConcept: { text: 'Mittel' }, dosage: [{ text: '1-0-0' }] } }] });

test('[W2·Export] nur ein Eintrag aus dem eigenen Plan trägt das Kennzeichen', async () => {
  const k = await mitPlan();
  k.V.sektorFeldSetzen('health', 'medicationOngoing', [...chips(k), ...eingelesen(k, fremdesIps())]);
  const b = bundle(k);
  assert.equal(zuName(b, 'Beispielol').meta.source, 'urn:vivodepot:medikationsplan');
  assert.equal(zuName(b, 'Mittel').meta.source, undefined, 'ein fremder Eintrag wird beim Weitergeben nicht zum eigenen');
  assert.ok(zuName(b, 'Beispielol').meta.profile.length, 'das Profil bleibt');
});

test('[W2·Zweimal] der zweite Rundweg ändert nichts', async () => {
  const k = await mitPlan();
  const einmal = eingelesen(k, bundle(k));
  const k2 = await frisch();
  k2.V.sektorFeldSetzen('health', 'medicationOngoing', einmal);
  assert.deepEqual(eingelesen(k2, bundle(k2)), einmal);
});

test('[W2·Rot-Beweis] ein anderer Wert in Meta.source macht einen Eintrag nicht zum eigenen', async () => {
  const k = await frisch();
  const c = eingelesen(k, fremdesIps({ source: 'urn:example:anderes-system' }));
  assert.equal(c[0].name, undefined);
  assert.equal(k.V.feldWertText(feldDef(k), c), 'Mittel · 1-0-0');
});

test('[W2·Rot-Beweis] das Kennzeichen trägt die Bezeichnung, ohne Ausfuhr und Rückweg fehlt sie', async () => {
  const k = await frisch();
  assert.equal(eingelesen(k, fremdesIps({ source: 'urn:vivodepot:medikationsplan' }))[0].name, 'Mittel');
  const quelle = require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(KERN);
  const STELLEN_W2 = [
    '...(ownName ? { source: names.ownPlan } : {})',
    'if (r.meta && r.meta.source === names.ownPlan) entry.name = text;',
  ];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-med-bez-'));
  try {
    for (const stelle of STELLEN_W2) {
      assert.equal(quelle.split(stelle).length, 2, 'die Stelle steht genau einmal im Kern');
      const kopie = path.join(dir, 'kern.html');
      fs.writeFileSync(kopie, quelle.replace(stelle, ''));
      const k2 = await mitPlan({ htmlPfad: kopie, backen: true });
      const c = eingelesen(k2, bundle(k2)).filter((x) => x.text.includes('Beispielol'));
      assert.equal(c[0].name, undefined, 'ohne die Stelle fehlt die Bezeichnung');
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
