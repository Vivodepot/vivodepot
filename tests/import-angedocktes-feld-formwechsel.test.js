'use strict';
/* Eine Voll-Sicherung wird in ein Depot eingelesen, das dasselbe angedockte Feld in einer anderen Form führt (hier Text oder
   Verweis, in der Datei eine Liste). Der vorhandene Wert darf ohne Entscheidung der Person nicht ersetzt werden, und eine
   Angabe in fremder Form wird mit Namen als nicht übernommen genannt. Alle Angaben sind erfunden. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern, webcrypto } = require('./load-kern.js');
const { V } = ladeKern();

const BEREICH = 'housing', FELD = 'tpl_pruefangabe';
const LISTE = { typ: 'liste', unterFelder: [{ id: 'name', typ: 'text', label: 'Name' }] };
const depot = (form, wert) => V.depotNormalisieren({
  schemaVersion: 113,
  sektoren: { identity: { givenName: 'Erika', familyName: 'Muster' }, [BEREICH]: wert === undefined ? {} : { [FELD]: wert } },
  feldDefinitionen: [Object.assign({ sektorId: BEREICH, feldId: FELD, label: 'Prüfangabe' }, form)],
});
function einlesen(ziel, datei, optionen) {
  V.setData(ziel);
  V.akteurSelbstErklaeren('Tester');
  const plan = V.importPlan('json', JSON.stringify(datei));
  assert.equal(plan.ungueltig, false, 'Aufbau: die Sicherung wird gelesen');
  const ergebnis = V.importAnwenden(plan, optionen || {});
  const danach = V.getData();
  return { plan, ergebnis, wert: danach.sektoren[BEREICH][FELD], def: danach.feldDefinitionen.find((d) => d.feldId === FELD) };
}
const zeileVon = (plan) => plan.zeilen.find((z) => z.feldId === FELD);
const alleNeu = { alleKonflikte: true };
const inListe = [{ id: 'z', name: 'Aus der Datei' }];

test('Kontrolle: gleiche Form, die Liste der Datei kommt zu den vorhandenen Zeilen hinzu', () => {
  const { wert } = einlesen(depot(LISTE, [{ id: 'a', name: 'Alpha' }]), depot(LISTE, inListe));
  assert.deepEqual(wert.map((z) => z.name), ['Alpha', 'Aus der Datei']);
});
test('Text im Depot, Liste in der Datei: der Text bleibt, die Vorschau zeigt beide Angaben und fragt', () => {
  const { plan, wert, def } = einlesen(depot({ typ: 'text' }, 'Wichtige Notiz'), depot(LISTE, inListe));
  assert.equal(wert, 'Wichtige Notiz');
  assert.equal(def.typ, 'text');
  const z = zeileVon(plan);
  assert.deepEqual([z.status, z.label, z.altText], ['konflikt', 'Prüfangabe', 'Wichtige Notiz']);
  assert.match(z.neuText, /Aus der Datei/);
  assert.equal(plan.listen.length, 0);
});
test('Verweis im Depot, Liste in der Datei: der Verweis bleibt, und es wird gefragt', () => {
  const { plan, wert } = einlesen(depot({ typ: 'ref' }, { override: 'Dr. Muster' }), depot(LISTE, inListe));
  assert.deepEqual(wert, { override: 'Dr. Muster' });
  assert.equal(zeileVon(plan).status, 'konflikt');
});
test('Wählt die Person die Angabe der Datei, kommen Wert und Definition zusammen, in beiden Richtungen', () => {
  const liste = einlesen(depot({ typ: 'text' }, 'Wichtige Notiz'), depot(LISTE, inListe), alleNeu);
  assert.deepEqual([liste.def.typ, liste.wert.map((z) => z.name)], ['liste', ['Aus der Datei']]);
  const text = einlesen(depot(LISTE, inListe), depot({ typ: 'text' }, 'Text aus der Datei'), alleNeu);
  assert.deepEqual([text.def.typ, text.wert], ['text', 'Text aus der Datei']);
});
test('Ein geschütztes Feld bleibt geschützt, auch wenn die Definition der Datei den Schutz nicht nennt', () => {
  const { def } = einlesen(depot({ typ: 'text', sensibel: true }, 'Wichtige Notiz'), depot(LISTE, inListe), alleNeu);
  assert.deepEqual([def.typ, def.sensibel], ['liste', true]);
});
test('Leeres Feld mit anderer Form: nichts wird geschrieben, das Feld steht mit Namen unter „nicht übernommen“', () => {
  for (const [ziel, datei] of [[depot(LISTE), depot({ typ: 'text' }, 'Text aus der Datei')], [depot(LISTE, []), depot({ typ: 'text' }, 'Text')],
    [depot({ typ: 'text' }), depot(LISTE, inListe)]]) {
    const vorher = JSON.stringify(ziel.sektoren[BEREICH][FELD]);
    const { plan, wert } = einlesen(ziel, datei, alleNeu);
    assert.equal(JSON.stringify(wert), vorher);
    assert.deepEqual(plan.verworfeneFelder.map((v) => [v.name, v.ausDatei]), [['Prüfangabe', true]]);
  }
});
test('Anbieter-Zertifikat ohne passende Definition: das Feld bleibt, wie es ist, und wird genannt', () => {
  const format = V.formatListe('import').find((f) => f.id === 'provider-credential');
  for (const [ziel, wert] of [[depot(LISTE, inListe), 'Text'], [depot(LISTE, []), 'Text'], [depot({ typ: 'text' }, 'Notiz'), inListe]]) {
    V.setData(ziel);
    V.akteurSelbstErklaeren('Tester');
    const vorher = JSON.stringify(ziel.sektoren[BEREICH][FELD]);
    const plan = V._planAusRoh('provider-credential', format, format.felderAusClaims({ credentialSubject: { felder: [{ sektor: BEREICH, feld: FELD, wert }] } }));
    V.importAnwenden(plan, alleNeu);
    assert.equal(JSON.stringify(V.getData().sektoren[BEREICH][FELD]), vorher);
    assert.deepEqual(plan.verworfeneFelder.map((v) => v.name), ['Prüfangabe']);
  }
});
test('Kontrolle: gleiche Form bei Text, Verweis und mehrfacher Auswahl läuft unverändert', () => {
  assert.equal(einlesen(depot({ typ: 'text' }), depot({ typ: 'text' }, 'Neu')).wert, 'Neu');
  assert.deepEqual(einlesen(depot({ typ: 'ref' }), depot({ typ: 'ref' }, { override: 'Dr. Muster' })).wert, { override: 'Dr. Muster' });
  assert.deepEqual(einlesen(depot({ typ: 'mehrfachauswahl' }), depot({ typ: 'mehrfachauswahl' }, ['a', 'b'])).wert, ['a', 'b']);
});

const vom = (form, fassung) => Object.assign({}, form, { anbieterId: 'did:web:anbieter.example', vorlageVersion: fassung });
/* Ein Eintrag ohne Code ist freier Text ({ text }), die übliche Form neben dem codierten Eintrag. Der Abgleich hielt ihn für die Zeile einer Liste. */
test('Freier Text in einem Feld mit Code-Liste kommt an, allein und neben einem codierten Eintrag', () => {
  const code = { typ: 'text', codeSystemId: 'pruef-liste' }, codiert = { text: 'Einer', code: { system: 'urn:pruef', code: 'E1' } };
  for (const inhalt of [[{ text: 'Eigenbau' }], [codiert, { text: 'Eigenbau' }], [codiert]]) {
    const { plan, wert } = einlesen(depot(code), depot(code, inhalt));
    assert.deepEqual(plan.verworfeneFelder, [], JSON.stringify(inhalt));
    assert.deepEqual(JSON.parse(JSON.stringify(wert)), inhalt);
  }
});
test('Führt die Datei das Feld als Liste, bleibt eine Zeile mit der Angabe „text“ eine Zeile und wird gefragt', () => {
  const liste = { typ: 'liste', unterFelder: [{ id: 'text', typ: 'text', label: 'Text' }] };
  const { plan, wert } = einlesen(depot({ typ: 'text', codeSystemId: 'pruef-liste' }, [{ text: 'Alt' }]), depot(liste, [{ id: 'z', text: 'Zeile' }]));
  assert.deepEqual(JSON.parse(JSON.stringify(wert)), [{ text: 'Alt' }]);
  assert.equal(zeileVon(plan).status, 'konflikt');
});
/* Die Vorschau verglich ein angedocktes Feld ohne seine Definition: zwei verschiedene Einträge galten als „gleich“, und die Angabe der Datei fiel still weg. */
for (const [name, form, alt, neu] of [
  ['freier Text', { typ: 'text', codeSystemId: 'pruef-liste' }, [{ text: 'Alt' }], [{ text: 'Eigenbau' }]],
  ['codierter Eintrag', { typ: 'text', codeSystemId: 'pruef-liste' }, [{ text: 'Alt', code: { system: 'urn:pruef', code: 'E0' } }], [{ text: 'Einer', code: { system: 'urn:pruef', code: 'E1' } }]],
  ['Verweis', { typ: 'ref' }, { override: 'Dr. Alt' }, { override: 'Dr. Neu' }],
  ['mehrere Verweise', { typ: 'refMehrfach' }, [{ override: 'Dr. Alt' }], [{ override: 'Dr. Alt' }, { override: 'Dr. Neu' }]],
]) {
  test('Gleiche Form, anderer Inhalt (' + name + '): die Vorschau fragt und nennt das Feld und beide Angaben', () => {
    const { plan, wert } = einlesen(depot(form, alt), depot(form, neu));
    assert.deepEqual(plan.verworfeneFelder, []);
    const z = zeileVon(plan);
    assert.deepEqual([z.status, z.label], ['konflikt', 'Prüfangabe']);
    assert.ok(z.altText && z.neuText && z.altText !== z.neuText, JSON.stringify(z));
    assert.deepEqual(JSON.parse(JSON.stringify(wert)), alt);
    assert.deepEqual(JSON.parse(JSON.stringify(einlesen(depot(form, alt), depot(form, neu), alleNeu).wert)), neu);
    assert.equal(zeileVon(einlesen(depot(form, alt), depot(form, alt)).plan).status, 'gleich');
  });
}
/* Gleicher Text, anderer Inhalt dahinter: Ein anderer Code wird ohne Frage ergänzt, eine andere Person gleichen Namens wird gefragt. */
const chip = (code) => [Object.assign({ text: 'Einer' }, code ? { code: { system: 'urn:pruef', code } } : {})];
const CODE_FELD = { typ: 'text', codeSystemId: 'pruef-liste' };
test('Gleicher Text, anderer Code: keine Frage, die Datei ergänzt ihren Code, im angedockten Feld und im Feld des Katalogs', () => {
  const ergaenzt = (alt, neu) => { const { plan, wert } = einlesen(depot(CODE_FELD, chip(alt)), depot(CODE_FELD, chip(neu))), z = zeileVon(plan);
    return [z.status, !!z.supplement, wert.map((e) => [e.code.code, ...(e.weitereCodes || []).map((c) => c.code)])]; };
  assert.deepEqual(ergaenzt('E0', 'E1'), ['gleich', true, [['E0', 'E1']]]);
  assert.deepEqual(ergaenzt(undefined, 'E1'), ['gleich', true, [['E1']]], 'die Datei bringt den Code mit');
  assert.equal(zeileVon(einlesen(depot(CODE_FELD, chip('E1')), depot(CODE_FELD, chip())).plan).status, 'gleich', 'die Datei sagt nur weniger');
  assert.equal(zeileVon(einlesen(depot(CODE_FELD, chip('E1')), depot(CODE_FELD, chip('E1').map((c) => Object.assign({ id: 'andere' }, c)))).plan).status, 'gleich');
  const codeFeld = (s) => V.bereichFelder(s.id).find((f) => f.codeListe && f.typ !== 'liste'), bereich = V.SEKTOREN.find(codeFeld), feld = codeFeld(bereich);
  const mit = (code) => { const d = depot({ typ: 'text' }); d.sektoren[bereich.id] = Object.assign({}, d.sektoren[bereich.id], { [feld.id]: chip(code) }); return d; };
  const zeile = (alt, neu) => { const z = einlesen(mit(alt), mit(neu)).plan.zeilen.find((x) => x.sektorId === bereich.id && x.feldId === feld.id); return [z.status, !!z.supplement]; };
  assert.deepEqual([zeile('E0', 'E1'), zeile('E1', 'E1')], [['gleich', true], ['gleich', false]], bereich.id + '.' + feld.id);
});
test('Dieselbe Datei zweimal eingelesen: beim zweiten Mal ist alles gleich, nichts wird gefragt', () => {
  for (const [form, wert] of [[CODE_FELD, chip('E1')], [CODE_FELD, chip()], [{ typ: 'ref' }, { override: 'Dr. Neu' }], [{ typ: 'refMehrfach' }, [{ override: 'Dr. Neu' }]], [{ typ: 'text' }, 'Notiz']]) {
    const datei = JSON.parse(JSON.stringify(depot(form, wert)));
    einlesen(depot(form), datei);
    const plan = V.importPlan('json', JSON.stringify(datei));
    assert.deepEqual(plan.zeilen.filter((z) => z.status !== 'gleich').map((z) => z.feldId), [], JSON.stringify(wert));
    assert.deepEqual(plan.verworfeneFelder, []);
  }
});
test('Zwei Personen mit gleichem Namen: ein Verweis auf die andere wird gefragt', () => {
  const mit = (ref) => { const d = depot({ typ: 'ref' }, { ref }); d.menschen = [{ id: 'p1', name: 'Kim Muster' }, { id: 'p2', name: 'Kim Muster' }]; return d; };
  assert.equal(zeileVon(einlesen(mit('p1'), mit('p2')).plan).status, 'konflikt');
  assert.equal(zeileVon(einlesen(mit('p1'), mit('p1')).plan).status, 'gleich');
});
/* Ein Feld, das an eine Lebenslage angedockt ist, kommt über den Datensatz nicht bis zum Vergleich: es steht mit Namen unter „nicht übernommen“. */
test('Ein an eine Lebenslage angedocktes Feld aus einem Datensatz wird mit Namen genannt, die Angabe im Depot bleibt', () => {
  const ziel = depot({ typ: 'text' });
  ziel.situationFeldDefinitionen = [{ situationId: 'umzug', feldId: 'tpl_lage', typ: 'text', label: 'Lage' }];
  ziel.situationen = { umzug: { tpl_lage: 'Alt' } };
  V.setData(ziel);
  V.akteurSelbstErklaeren('Tester');
  const plan = V.importPlan('vivodepot-datensatz', JSON.stringify({ format: 'vivodepot-anlass', formatKennung: 'vivodepot-anlass@1', anlass: { id: 'umzug', titel: 'Umzug' },
    felder: [{ kennung: 'x', bereich: 'sit:umzug', feld: 'tpl_lage', label: 'Lage', roh: 'Neu' }] }));
  assert.deepEqual([plan.zeilen.length, plan.verworfeneFelder.map((v) => v.name)], [0, ['Lage']]);
  V.importAnwenden(plan, alleNeu);
  assert.equal(V.getData().situationen.umzug.tpl_lage, 'Alt');
});
test('Liste im Depot, Code-Liste in der Datei: freier Text der Datei wird keine Zeile, die Zeilen bleiben, und es wird gefragt', () => {
  const { plan, wert, def } = einlesen(depot(LISTE, inListe), depot({ typ: 'text', codeSystemId: 'pruef-liste' }, [{ text: 'Eigenbau' }]));
  assert.deepEqual([def.typ, wert.map((z) => z.name)], ['liste', ['Aus der Datei']]);
  assert.equal(zeileVon(plan).status, 'konflikt');
  assert.equal(plan.listen.length, 0);
});
test('Behält die Person ihren Text, bleibt auch die Definition; die Datei erneut einzulesen fragt wieder', () => {
  const datei = () => depot(vom(LISTE, 2), inListe);
  const erst = einlesen(depot(vom({ typ: 'text' }, 1), 'Wichtige Notiz'), datei());
  assert.deepEqual([erst.wert, erst.def.typ], ['Wichtige Notiz', 'text']);
  assert.ok(erst.ergebnis.defVerworfen.some((v) => v.name === 'Prüfangabe'), 'das Feld wird genannt');
  const dann = einlesen(V.getData(), datei());
  assert.deepEqual([dann.wert, zeileVon(dann.plan).status], ['Wichtige Notiz', 'konflikt']);
});
test('Bringt die Datei nur eine neuere Definition in anderer Form, bleibt die vorhandene, solange das Feld belegt ist', () => {
  const belegt = einlesen(depot(vom({ typ: 'text' }, 1), 'Wichtige Notiz'), depot(vom(LISTE, 2)));
  assert.deepEqual([belegt.wert, belegt.def.typ], ['Wichtige Notiz', 'text']);
  const leer = einlesen(depot(vom({ typ: 'text' }, 1)), depot(vom(LISTE, 2)));
  assert.equal(leer.def.typ, 'liste', 'ein leeres Feld bekommt die neuere Definition');
});
test('Text, der schon in einem Listenfeld steht, wird nicht still ersetzt', () => {
  const bleibt = einlesen(depot(LISTE, 'Notiz im Listenfeld'), depot(LISTE, inListe));
  assert.equal(bleibt.wert, 'Notiz im Listenfeld');
  assert.deepEqual([zeileVon(bleibt.plan).status, zeileVon(bleibt.plan).altText], ['konflikt', 'Notiz im Listenfeld']);
  const gewaehlt = einlesen(depot(LISTE, 'Notiz im Listenfeld'), depot(LISTE, inListe), alleNeu);
  assert.deepEqual(gewaehlt.wert.map((z) => z.name), ['Aus der Datei']);
});
test('Eine Liste mit geschütztem Unterfeld wird zu einem geschützten Feld', () => {
  const mitSchutz = { typ: 'liste', unterFelder: [{ id: 'name', typ: 'text', label: 'Name', sensibel: true }] };
  const { def } = einlesen(depot(mitSchutz, inListe), depot({ typ: 'text' }, 'Text aus der Datei'), alleNeu);
  assert.deepEqual([def.typ, def.sensibel], ['text', true]);
});
test('Ein gewähltes Feld steht nicht zusätzlich unter „nicht übernommen“, und jede Zeile bekommt eine Kennung', () => {
  const { ergebnis, wert } = einlesen(depot({ typ: 'text' }, 'Wichtige Notiz'), depot(LISTE, [{ name: 'Ohne Kennung' }]), alleNeu);
  assert.deepEqual(ergebnis.defVerworfen, []);
  assert.ok(wert[0].id);
});

test('Führt die Datei das Feld als Liste, der Inhalt ist aber keine: nichts wird geschrieben, das Feld wird genannt', () => {
  const format = V.formatListe('import').find((f) => f.id === 'provider-credential');
  const listenDef = depot(LISTE).feldDefinitionen;
  const ohneFeld = depot(LISTE);
  ohneFeld.feldDefinitionen = [];
  for (const [ziel, vorher] of [[depot({ typ: 'text' }, 'Wichtige Notiz'), 'Wichtige Notiz'], [depot(LISTE), undefined], [depot(LISTE, inListe), inListe], [ohneFeld, undefined]]) {
    for (const wert of ['Text', ['Text']]) {
      V.setData(structuredClone(ziel));
      V.akteurSelbstErklaeren('Tester');
      const plan = V._planAusRoh('provider-credential', format, { felder: [{ sektorId: BEREICH, feldId: FELD, wert }], feldDefinitionen: structuredClone(listenDef) });
      V.importAnwenden(plan, alleNeu);
      assert.deepEqual(V.getData().sektoren[BEREICH][FELD], vorher);
      assert.deepEqual(plan.verworfeneFelder.map((v) => v.name), ['Prüfangabe']);
    }
  }
});

test('Eine neuere Fassung der Definition nimmt einem Feld oder Unterfeld den Schutz nicht', () => {
  const feld = einlesen(depot(vom({ typ: 'text', sensibel: true }, 1), 'Notiz'), depot(vom({ typ: 'text' }, 2), 'Notiz'));
  assert.deepEqual([feld.def.vorlageVersion, feld.def.sensibel], [2, true]);
  const uf = (...namen) => ({ typ: 'liste', unterFelder: namen.map((id) => ({ id, typ: 'text', label: id })) });
  const geschuetzt = uf('name', 'nummer');
  geschuetzt.unterFelder[1].sensibel = true;
  const unter = einlesen(depot(vom(geschuetzt, 1), inListe), depot(vom(uf('nummer', 'name', 'neu'), 2)));
  assert.deepEqual(unter.def.unterFelder.map((u) => [u.id, u.sensibel === true]), [['nummer', true], ['name', false], ['neu', false]]);
  assert.notEqual(unter.def.sensibel, true);
  const entfallen = einlesen(depot(vom(geschuetzt, 1), inListe), depot(vom(uf('name'), 2)));
  assert.equal(entfallen.def.sensibel, true, 'fehlt das geschützte Unterfeld in der neueren Fassung, ist das ganze Feld geschützt');
  const offen = einlesen(depot(vom({ typ: 'text' }, 1), 'Notiz'), depot(vom({ typ: 'text' }, 2), 'Notiz'));
  assert.equal('sensibel' in offen.def, false);
});
test('Auch ein Feld einer Lebenslage behält seinen Schutz', () => {
  const mit = (extra, fassung) => {
    const d = depot({ typ: 'text' });
    d.situationFeldDefinitionen = [vom(Object.assign({ situationId: 'umzug', feldId: 'tpl_lage', typ: 'text', label: 'Lage' }, extra), fassung)];
    return d;
  };
  einlesen(mit({ sensibel: true }, 1), mit({}, 2));
  const def = V.getData().situationFeldDefinitionen.find((d) => d.feldId === 'tpl_lage');
  assert.deepEqual([def.vorlageVersion, def.sensibel], [2, true]);
});
test('Text, der in der Sicherung in einem Listenfeld steht, fehlt nicht still, sondern wird mit Namen genannt', () => {
  const ohneFeld = depot(LISTE);
  ohneFeld.feldDefinitionen = [];
  for (const [ziel, vorher] of [[ohneFeld, undefined], [depot(LISTE, inListe), inListe], [depot({ typ: 'text' }, 'Meins'), 'Meins']]) {
    const { plan, wert } = einlesen(ziel, depot(LISTE, 'Notiz im Listenfeld'), alleNeu);
    assert.deepEqual(wert, vorher);
    assert.deepEqual(plan.verworfeneFelder.map((v) => [v.name, v.ausDatei]), [['Prüfangabe', true]]);
  }
});

test('Steht in der Sicherung eine Reihe aus Texten in einem Listenfeld, wird das Feld mit Namen genannt', () => {
  const ohneFeld = depot(LISTE);
  ohneFeld.feldDefinitionen = [];
  for (const [ziel, vorher] of [[ohneFeld, undefined], [depot(LISTE, inListe), inListe]]) {
    const { plan, wert } = einlesen(ziel, depot(LISTE, ['a', 'b']), alleNeu);
    assert.deepEqual(wert, vorher);
    assert.deepEqual(plan.verworfeneFelder.map((v) => [v.name, v.ausDatei]), [['Prüfangabe', true]]);
  }
});
test('Steht Text zwischen richtigen Zeilen, kommen die Zeilen an, und das Feld wird mit Namen genannt', () => {
  const ohneFeld = depot(LISTE);
  ohneFeld.feldDefinitionen = [];
  const gemischt = [{ id: 'z1', name: 'Eins' }, 'loser Text', { id: 'z2', name: 'Zwei' }];
  const { plan, wert } = einlesen(ohneFeld, depot(LISTE, gemischt), alleNeu);
  assert.deepEqual(wert.map((z) => z.name), ['Eins', 'Zwei']);
  assert.deepEqual(plan.verworfeneFelder.map((v) => [v.name, v.ausDatei]), [['Prüfangabe', true]]);
});

test('Dieselbe Kennung bei einer anderen Stelle ist ein anderes Feld: nichts wird gefragt oder ersetzt, das Feld wird genannt', () => {
  const format = V.formatListe('import').find((f) => f.id === 'provider-credential');
  for (const andere of [{ anbieterId: 'did:web:andere.example' }, { label: 'Ganz etwas anderes' }]) {
    const ziel = depot(vom({ typ: 'text' }, 1), 'Wichtige Notiz');
    V.setData(ziel);
    V.akteurSelbstErklaeren('Tester');
    const dort = depot(vom(LISTE, 2)).feldDefinitionen.map((d) => Object.assign(d, andere));
    const plan = V._planAusRoh('provider-credential', format, { felder: [{ sektorId: BEREICH, feldId: FELD, wert: inListe }], feldDefinitionen: dort });
    assert.equal(zeileVon(plan), undefined);
    assert.deepEqual(plan.verworfeneFelder.map((v) => v.name), ['Prüfangabe']);
    V.importAnwenden(plan, alleNeu);
    assert.equal(V.getData().sektoren[BEREICH][FELD], 'Wichtige Notiz');
    assert.equal(V.getData().feldDefinitionen.find((d) => d.sektorId === BEREICH && d.feldId === FELD).typ, 'text');
  }
});

/* ── Derselbe Fall mit einem wirklich signierten Anbieter-Zertifikat; alle Schlüssel entstehen im Lauf ── */
async function schluesselpaar() {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  return { oeffentlich: await webcrypto.subtle.exportKey('jwk', kp.publicKey), signieren: kp.privateKey };
}
async function anbieter() {
  const anker = await schluesselpaar(), eigen = await schluesselpaar();
  return async (version, feld, wert) => {
    const subjekt = { anbieterId: 'institution/pruefstelle', anbieterName: 'Prüfstelle', anbieterTyp: 'institution/versicherung', publicKeyJwk: eigen.oeffentlich };
    if (wert !== undefined) subjekt.felder = [{ sektor: BEREICH, feld: FELD, wert }];
    const zertifikat = await V._signJWS({ '@context': ['https://www.w3.org/ns/credentials/v2'], type: ['VerifiableCredential', 'VivodepotProviderCredential'],
      issuer: 'did:web:vivodepot.de', issuanceDate: '2026-05-31T12:00:00Z', expirationDate: '2027-05-31T12:00:00Z', credentialSubject: subjekt }, anker.signieren, {});
    const vorlage = await V._signJWS({ vorlageId: 'pruefvorlage', version, felder: [Object.assign({ feldname: 'Pruefangabe', bereich: BEREICH }, feld)] }, eigen.signieren, {});
    const plan = await V.importPlanGeprueft('provider-credential', zertifikat, { jetzt: '2026-06-19T00:00:00Z', ankerJwk: anker.oeffentlich, templateJws: vorlage });
    assert.equal(plan.ungueltig, false, 'Aufbau: das Zertifikat ist gültig');
    return plan;
  };
}
const ALS_TEXT = { feldtyp: 'text' }, ALS_LISTE = { feldtyp: 'liste', unterFelder: [{ feldname: 'name', feldtyp: 'text' }] };
const jetzt = () => ({ wert: V.getData().sektoren[BEREICH][FELD], typ: V.getData().feldDefinitionen.find((d) => d.feldId === FELD).typ });
async function mitNotiz() {
  const plan = await anbieter();
  const ziel = depot({ typ: 'text' });
  ziel.feldDefinitionen = [];
  V.setData(ziel);
  V.akteurSelbstErklaeren('Tester');
  V.importAnwenden(await plan(1, ALS_TEXT, 'Wichtige Notiz'), {});
  assert.deepEqual(jetzt(), { wert: 'Wichtige Notiz', typ: 'text' }, 'Aufbau: die erste Fassung ist übernommen');
  return plan;
}
test('[signiert] Neuere Fassung mit Liste: die Vorschau fragt, ohne Wahl bleiben Text und Definition, mit Wahl kommt beides', async () => {
  const plan = await mitNotiz();
  const zweite = await plan(2, ALS_LISTE, inListe);
  assert.deepEqual([zeileVon(zweite).status, zeileVon(zweite).altText], ['konflikt', 'Wichtige Notiz']);
  V.importAnwenden(zweite, {});
  assert.deepEqual(jetzt(), { wert: 'Wichtige Notiz', typ: 'text' });
  V.importAnwenden(await plan(2, ALS_LISTE, inListe), alleNeu);
  assert.equal(jetzt().typ, 'liste');
  assert.deepEqual(jetzt().wert.map((z) => z.name), ['Aus der Datei']);
});
test('[signiert] Definition Liste, Inhalt Text: nichts wird geschrieben, das Feld wird genannt', async () => {
  const plan = await mitNotiz();
  const zweite = await plan(2, ALS_LISTE, 'Text');
  assert.deepEqual(zweite.verworfeneFelder.map((v) => v.grund), ['form']);
  V.importAnwenden(zweite, alleNeu);
  assert.deepEqual(jetzt(), { wert: 'Wichtige Notiz', typ: 'text' });
});
test('[signiert] Eine leere Liste ist keine Angabe: es wird nicht gefragt, und der Text bleibt', async () => {
  const plan = await mitNotiz();
  const zweite = await plan(2, ALS_LISTE, []);
  assert.equal(zeileVon(zweite), undefined);
  V.importAnwenden(zweite, alleNeu);
  assert.deepEqual(jetzt(), { wert: 'Wichtige Notiz', typ: 'text' });
});

test('[Rot-Beweis] ohne den Formabgleich im Plan ersetzt die Liste der Datei den Text ohne Frage', () => {
  const aufruf = '  _importMatchForms(formatId, zeilen, listen, feldDefinitionen, verworfeneFelder);\n';
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.equal(quelle.split(aufruf).length, 2, 'die Stelle hat sich geändert, der Rot-Beweis prüft nichts mehr');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-formwechsel-'));
  try {
    const pfad = path.join(ordner, 'vivodepot.html');
    fs.writeFileSync(pfad, quelle.replace(aufruf, ''));
    const alt = ladeKern({ htmlPfad: pfad, backen: true }).V;
    alt.setData(depot({ typ: 'text' }, 'Wichtige Notiz'));
    alt.akteurSelbstErklaeren('Tester');
    const plan = alt.importPlan('json', JSON.stringify(depot(LISTE, inListe)));
    assert.equal(plan.zeilen.some((z) => z.feldId === FELD), false, 'ohne den Abgleich wird nicht gefragt');
    alt.importAnwenden(plan, {});
    assert.notEqual(alt.getData().sektoren[BEREICH][FELD], 'Wichtige Notiz');
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});
