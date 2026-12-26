'use strict';
/* Two fields, one identifier (U2-ADR-409, addendum 2026-12-24): what the way from the studio through the depot back to the office must hold.
   The first file (tests/field-id-other-script.test.js) holds the finding, this one the conditions of the crypto reading:
     K1  names that differ late, in one letter without a Latin form, or only in a mark get different identifiers
     K2  nothing is shortened: 300 signs stay whole, 2000 signs of an identifier are accepted, 2001 are refused with a sentence
     K3  the order in which two templates arrive decides nothing
     K4  a depot of an earlier version keeps its identifiers, also when the office issues the template again with identifiers of its own
     K5  the signed request gets the content of the field it means, for templates with and without identifiers of their own
     K6  two templates that meant different fields by one identifier: nothing goes out, equal to the byte with unknown, until the person has chosen
     K7  the studio: while a name is typed no identifier is fixed; an own field does not keep the identifier of "New field"
     K8  an office with a long name: at most 200 signs, the same identifier in every file
   Proof of red: K1, K3, K5 and K6 run against a kernel in which NAME_ID is null. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern, webcrypto } = require('./load-kern.js');
const { ladeGenerator } = require('./load-generator.js');

const ANBIETER = 'kammer/test';
// The test anchor of the suite (sentinel), as in tests/vorlagen-rueckweg.test.js; never the anchor of the product.
const SENTINEL = Object.freeze({ kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519', d: '-XFGcY2Rd9PBxjiBwWXGsOdiSGj5Vf1L90l09_FW4NE',
  x: 'kmz5gD4oi4pZe0CdR7FhXahRnjZqrAkKCe0VNskNf60', key_ops: ['sign'], ext: true });
const PRUEF = { ankerJwk: { kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519', x: SENTINEL.x } };
const feld = (feldname, feldKennung) => Object.assign({ feldname, bereich: 'health', feldtyp: 'text' }, feldKennung ? { feldKennung } : {});

async function depot(opts) {
  const { V } = ladeKern(opts);
  await V.depotAnlegen('field-id-separated-2026!');
  V.akteurSelbstErklaeren('B');
  return V;
}
async function stelle(V, anbieterId) {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const cert = { '@context': ['https://www.w3.org/ns/credentials/v2'], type: ['VerifiableCredential', 'VivodepotProviderCredential'], issuer: 'did:web:vivodepot.de',
    issuanceDate: '2026-05-31T12:00:00Z', expirationDate: '2099-11-30T12:00:00Z',
    credentialSubject: { anbieterId, anbieterName: 'Probe', anbieterTyp: 'institution/probe', publicKeyJwk: await webcrypto.subtle.exportKey('jwk', kp.publicKey) } };
  return { anbieterId, certJws: await V._signJWS(cert, await V._jwsImportSignKey(SENTINEL), {}), sign: await V._jwsImportSignKey(await webcrypto.subtle.exportKey('jwk', kp.privateKey)) };
}
async function einlesen(V, s, vorlageId, felder, version = 1) {
  const templateJws = await V._signJWS({ vorlageId, version, felder }, s.sign, {});
  const plan = await V.importPlanGeprueft('provider-credential', s.certJws, Object.assign({ templateJws }, PRUEF));
  assert.equal(plan.ungueltig, false, 'precondition: the template passes the check');
  return V.importAnwenden(plan, {});
}
async function antwort(V, s, kennungen) {
  const anfrage = { modulTyp: 'anfrage', anfrageVersion: 1, von: 'Probe', zweck: 'Aufnahme', grundlage: 'Vertrag', vorgang: 'P-1', gestelltAm: '2026-10-08', gueltigBis: '2099-12-31',
    felder: kennungen.map((kennung) => ({ kennung, zweck: 'Aufnahme', pflicht: true })), antwort: { art: 'einmalpasswort', an: 'a@probe.example' } };
  return V.anfrageAntwortDatensatzGeprueft({ format: 'vivodepot-anfrage@1', anfrage, zertifikat: s.certJws, anfrageJws: await V._signJWS(anfrage, s.sign, {}) }, { sensibel: false, pruefOpts: PRUEF });
}
const def = (V, name) => V.getData().feldDefinitionen.find((d) => d.label === name);
const setzen = (V, name, wert) => V.sektorFeldSetzen('health', def(V, name).feldId, wert);
const wertVon = (V, name) => (V.getData().sektoren.health || {})[def(V, name).feldId];
const stand = (ds) => ({ werte: ds.felder.map((f) => f.wert), unbekannt: ds.unbekannt.length });

const PAARE = [['late', 'Αριθμός λογαριασμού τράπεζας', 'Αριθμός λογαριασμού ταμείου'], ['letter', 'Ωa', '㪚'], ['mark', 'कि', 'की'], ['accent', 'Číslo', 'Šíslo']];
async function zweiVorlagen(V, a, b) {
  const s = await stelle(V, ANBIETER);
  await einlesen(V, s, 'a', [feld(a)]);
  setzen(V, a, 'Inhalt A');
  await einlesen(V, s, 'b', [feld(b)]);
  return s;
}

for (const [art, a, b] of PAARE) {
  test('[Feldkennung·K1·' + art + '] two names of two templates have two places, the content stays under its name', async () => {
    const V = await depot();
    await zweiVorlagen(V, a, b);
    assert.ok(def(V, a) && def(V, b), 'both fields are there');
    assert.equal(wertVon(V, a), 'Inhalt A');
    assert.equal(wertVon(V, b), undefined, 'the second field is empty');
    const { V: G } = ladeGenerator();
    assert.notEqual(G.feldKennungVergeben(null, a), G.feldKennungVergeben(null, b), 'the studio gives different identifiers');
  });
}

test('[Feldkennung·K2] nothing is shortened, and an identifier that is too long is refused with a sentence', async () => {
  const { V: G } = ladeGenerator(), V = await depot(), s = await stelle(V, ANBIETER);
  const lang = 'Ω'.repeat(299);
  const k = G.feldKennungVergeben(null, lang + 'α');
  assert.equal(k.split('_').length, 300);
  assert.notEqual(k, G.feldKennungVergeben(null, lang + 'β'));
  await einlesen(V, s, 'lang', [feld(lang + 'α', k), feld('Grenze', 'a'.repeat(2000))]);
  assert.equal(def(V, lang + 'α').feldId, 'tpl_' + k);
  assert.ok(def(V, 'Grenze'));
  const erg = await einlesen(V, s, 'zulang', [feld('Zu lang', 'a'.repeat(2001)), feld('Passt')]);
  assert.equal(def(V, 'Zu lang'), undefined);
  assert.ok(def(V, 'Passt'));
  assert.deepEqual(erg.defVerworfen.map((v) => [v.name, v.grund]), [['Zu lang', 'field-id-too-long']]);
  assert.match(V.importAnzeigeText(V.importAnzeigeModell('vorlage', erg)), /Zu lang \(Kennung zu lang\)/);
  const spalte = V._templateFeldZuModell({ feldname: 'Liste', bereich: 'health', feldtyp: 'liste', unterFelder: [{ feldname: 'S', feldtyp: 'text', feldKennung: 'a'.repeat(2001) }] }, 67, null, ANBIETER);
  assert.equal(spalte.grund, 'field-id-too-long');
});

test('[Feldkennung·K3] the order in which two templates arrive decides nothing', async () => {
  for (const folge of [['a_b', 'a b'], ['Όνομα', 'Αριθμός']]) {
    for (const namen of [folge, folge.slice().reverse()]) {
      const V = await depot(), s = await stelle(V, ANBIETER);
      await einlesen(V, s, 'eins', [feld(namen[0]), feld(namen[1])]);
      setzen(V, folge[0], 'eins'); setzen(V, folge[1], 'zwei');
      await einlesen(V, s, 'zwei', [feld(namen[1]), feld(namen[0])]);
      assert.deepEqual([wertVon(V, folge[0]), wertVon(V, folge[1])], ['eins', 'zwei'], namen.join(' / '));
      assert.equal(V.getData().feldDefinitionen.length, 2, 'no field a second time');
    }
  }
});

test('[Feldkennung·K4] a depot of an earlier version keeps its places when the template comes again with identifiers of its own', async () => {
  const { V: G } = ladeGenerator(), V = await depot(), s = await stelle(V, ANBIETER);
  await einlesen(V, s, 'v', [feld('Όνομα')]);
  assert.equal(def(V, 'Όνομα').feldId, 'tpl_feld', 'precondition: the place of an earlier version');
  setzen(V, 'Όνομα', 'Μαρία');
  await einlesen(V, s, 'v', [feld('Αριθμός', G.feldKennungVergeben(null, 'Αριθμός')), feld('Όνομα', G.feldKennungVergeben(null, 'Όνομα'))], 2);
  assert.equal(def(V, 'Όνομα').feldId, 'tpl_feld');
  assert.equal(wertVon(V, 'Όνομα'), 'Μαρία');
  assert.equal(wertVon(V, 'Αριθμός'), undefined);
  // An earlier app had dropped the second field: the same version again brings it.
  const W = await depot(), t = await stelle(W, ANBIETER);
  await einlesen(W, t, 'v', [feld('Όνομα'), feld('Αριθμός')]);
  const d = W.getData();
  d.feldDefinitionen = d.feldDefinitionen.filter((x) => x.label === 'Όνομα');
  d.importierteVorlagen[0].feldIds = ['tpl_feld'];
  const erg = await einlesen(W, t, 'v', [feld('Όνομα'), feld('Αριθμός')]);
  assert.equal(erg.vorlageAbgewiesen || null, null);
  assert.deepEqual(W.getData().importierteVorlagen[0].feldIds, [def(W, 'Όνομα').feldId, def(W, 'Αριθμός').feldId]);
});

for (const mit of [false, true]) {
  test('[Feldkennung·K5] the request gets the content of the field it means, template ' + (mit ? 'with' : 'without') + ' identifiers of its own', async () => {
    const g = ladeGenerator(), V = await depot(), s = await stelle(V, ANBIETER);
    const namen = ['Όνομα', 'Αριθμός', 'Číslo', 'Šíslo'];
    g.V.STATE.felder = namen.map((n) => feld(n));
    const studio = g.sandbox.fieldsWithId(g.V.STATE.felder);
    await einlesen(V, s, 'v', mit ? studio.map((f) => feld(f.feldname, f.feldKennung)) : namen.map((n) => feld(n)));
    namen.forEach((n) => setzen(V, n, 'Inhalt ' + n));
    const kennungen = studio.map((f) => 'health.' + ANBIETER + ':tpl_' + f.feldKennung);
    const ds = await antwort(V, s, kennungen);
    assert.deepEqual(ds.unbekannt, []);
    assert.deepEqual(kennungen.map((k) => ds.felder.find((f) => f.kennung === k).wert), namen.map((n) => 'Inhalt ' + n));
  });
}

/* The state an earlier app left: both templates point at the one field, under the name of the second. */
function wieFrueher(V, a, b) {
  const d = V.getData(), ort = def(V, a).feldId;
  d.feldDefinitionen = d.feldDefinitionen.filter((x) => x.label !== a);
  Object.assign(def(V, b), { feldId: ort });
  delete def(V, b).sourceFieldId;
  d.importierteVorlagen.forEach((v) => { v.feldIds = [ort]; });
  return ort;
}
test('[Feldkennung·K6] content that could belong to two names does not go out until the person has chosen', async () => {
  const [a, b] = ['Όνομα', 'Αριθμός'], V = await depot(), s = await zweiVorlagen(V, a, b);
  const ort = wieFrueher(V, a, b);
  assert.deepEqual(Array.from(V.templateFieldNames(V.getData(), 'health', ort)), [a, b]);
  const { V: G } = ladeGenerator();
  const frage = (n) => 'health.' + ANBIETER + ':tpl_' + G.feldKennungVergeben(null, n);
  const fragen = [frage(a), frage(b), 'health.' + ANBIETER + ':' + ort];
  const vorher = await antwort(V, s, fragen);
  assert.deepEqual(stand(vorher), { werte: [], unbekannt: 3 });
  const leer = await depot(), ohne = await antwort(leer, await stelle(leer, ANBIETER), fragen);
  assert.equal(JSON.stringify(vorher.unbekannt), JSON.stringify(ohne.unbekannt), 'equal to the byte with a depot that has no template');
  assert.equal(JSON.stringify(vorher.fehlend), JSON.stringify(ohne.fehlend));
  const html = V.templateAbschnitteHTML(V._templateAbschnitte('health'), 'health', true, true);
  assert.match(html, /Mehrere Namen für dieses Feld/);
  assert.equal(html.split('data-field-name-choice=').length - 1, 2, 'one button per name');
  assert.equal(await V.assignTemplateField('health', ort, 'Κάτι άλλο'), false, 'only a name of the two');
  assert.equal(await V.assignTemplateField('health', ort, a), true);
  assert.equal(wertVon(V, a), 'Inhalt A');
  assert.equal(wertVon(V, b), undefined);
  const nachher = await antwort(V, s, [frage(a), frage(b)]);
  assert.deepEqual(nachher.felder.map((f) => [f.kennung, f.wert]), [[frage(a), 'Inhalt A']]);
  assert.deepEqual(nachher.fehlend.map((f) => f.kennung), [frage(b)], 'the other field is known and empty');
  assert.doesNotMatch(V.templateAbschnitteHTML(V._templateAbschnitte('health'), 'health', true, true), /data-field-name-choice/);
});

test('[Feldkennung·K7] the studio fixes an identifier only when something goes out, and never that of "New field"', () => {
  const g = ladeGenerator(), S = g.sandbox;
  g.V.STATE.felder = [feld('Neues Feld'), feld('Neues Feld')];
  g.V.STATE.felder[0].feldname = 'Kontonummer'; g.V.STATE.felder[1].feldname = 'Vereinsname';
  assert.deepEqual(Array.from(S.fieldsWithId(g.V.STATE.felder), (f) => f.feldKennung), ['kontonummer', 'vereinsname']);
  assert.equal(g.V.STATE.felder[0].feldKennung, undefined, 'looking at it fixes nothing');
  S.keepFieldIds();
  g.V.STATE.felder[0].feldname = 'IBAN';
  assert.equal(S.fieldsWithId(g.V.STATE.felder)[0].feldKennung, 'kontonummer', 'from then on it stays');
  // Templates that carry "neues_feld" for different fields: each has a place of its own.
});

test('[Feldkennung·K7·Ausgegeben] templates in which an earlier studio gave every own field the same identifier', async () => {
  const V = await depot(), s = await stelle(V, ANBIETER);
  await einlesen(V, s, 'a', [feld('Kontonummer', 'neues_feld'), feld('Vereinsname', 'neues_feld')]);
  setzen(V, 'Kontonummer', 'DE1');
  await einlesen(V, s, 'b', [feld('Hausarzt', 'neues_feld')]);
  assert.equal(new Set(V.getData().feldDefinitionen.map((d) => d.feldId)).size, 3);
  assert.equal(wertVon(V, 'Kontonummer'), 'DE1');
  assert.equal(wertVon(V, 'Hausarzt'), undefined);
});

test('[Feldkennung·K8] an office with a long Greek name: at most 200 signs, different for different names, the same in every file', async () => {
  const g = ladeGenerator(), S = g.sandbox, { V } = ladeKern();
  const lang = 'Σύνδεσμος Επιστημόνων Εργαζομένων Ασφαλιστικών Οργανισμών και Υπηρεσιών Υγείας ';
  const bauen = async (name) => S.completeOfficeId(g.V.baueAnbieter({ anbieterName: name, land: 'GR', kontaktEmail: 'a@b.example' }));
  assert.equal(g.V.baueAnbieter({ anbieterName: lang + 'Αθηνών', land: 'GR' }).anbieterId, '', 'no identifier until the hash is there');
  const a = await bauen(lang + 'Αθηνών'), b = await bauen(lang + 'Πατρών');
  assert.ok(a.anbieterId.length <= 200, String(a.anbieterId.length));
  assert.match(a.anbieterId, /^institution\/u3c3-u3cd-(?:u[0-9a-f]+-)+[0-9a-f]{32}-gr$/, 'the beginning ends at a whole sign');
  assert.notEqual(a.anbieterId, b.anbieterId);
  assert.equal(a.anbieterTyp, a.anbieterId);
  assert.ok(V.uebergabeAnnahmeNormalisieren({ stelle: 'S', zeitpunkt: '2026-12-24T10:00:00Z', pruefsumme: 'a'.repeat(64), anbieterId: a.anbieterId }), 'the agreement accepts it');
  assert.equal(g.V.baueAnbieter({ anbieterName: 'Neuer Name', land: 'GR', anbieterId: a.anbieterId, anbieterTyp: a.anbieterTyp }).anbieterId, a.anbieterId, 'never made again');
  // The same identifier in template, submission and request.
  const state = { anbieter: a, felder: [feld('Όνομα')], publicKeyJwk: { kty: 'OKP', crv: 'Ed25519', x: 'x' } };
  assert.equal(g.V.baueSubmission(state).anbieter.anbieterId, a.anbieterId);
  assert.ok(S.anfrageVorlagenFelder(state)[0].kennung.startsWith('health.' + a.anbieterId + ':tpl_'));
});

test('[Feldkennung·Listen] two code lists and two sections in Greek stay two', () => {
  const { V } = ladeKern();
  V.setData(V.leeresDepot());
  const u = V._templateCodeListenUebersetzen({ codeListen: ['Χώρες', 'Γλώσσες'].map((systemId) => ({ systemId, eintraege: [{ code: '1', anzeige: systemId }] })) }, ANBIETER);
  assert.deepEqual(u.verworfeneCodeListen, []);
  assert.equal(new Set(u.codeListen.map((l) => l.systemId)).size, 2);
  V.getData().feldDefinitionen = ['Στοιχεία', 'Λογαριασμός'].map((abschnitt, i) => ({ sektorId: 'health', feldId: 'tpl_f' + i, label: abschnitt, typ: 'text', abschnitt }));
  assert.equal(new Set(V._templateAbschnitte('health').map((g) => g.ankerId)).size, 2, 'two places on the page');
});

test('[Feldkennung·Rot-Beweis] without the full form the second field is lost, and the content stands under the name of the other', async () => {
  const q = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const ort = /\/\* SOURCE-FILE:BEGIN checks\/name-id\.js[^\n]*\*\/\n(const NAME_ID = null;)\n\/\* SOURCE-FILE:END \*\//;
  assert.match(q, ort, 'precondition: the place of the file');
  const tmp = path.join(os.tmpdir(), 'field-id-red-' + process.pid + '.html');
  fs.writeFileSync(tmp, q.replace(ort, '$1'));
  try {
    const V = await depot({ htmlPfad: tmp, backen: true }), [, a, b] = PAARE[0];
    await zweiVorlagen(V, a, b);
    assert.equal(V.getData().feldDefinitionen.length, 1, 'one field for two names: K1 would be red');
    const W = await depot({ htmlPfad: tmp, backen: true }), s = await stelle(W, ANBIETER);
    const erg = await einlesen(W, s, 'v', [feld(a), feld(b)]);
    assert.deepEqual(erg.defVerworfen.map((v) => v.grund), ['id-kollision']);
  } finally { fs.rmSync(tmp, { force: true }); }
});
