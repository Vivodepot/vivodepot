'use strict';
/* Two offices with one identifier (U2-ADR-366, addendum 2026-12-24). The identifier of an office comes from its name. Two offices of the same name may
   carry the same one, each with a key and a valid certificate of its own. What the depot and the issuer must hold:
     D1  a request gets nothing out of the template of the other office, equal to the byte with an unknown field
     D2  the import gives the second office a field, an entry and a code list of its own; the content stays with the first
     D3  a field that an earlier app already let two offices share is locked for both
     D4  a new key of the same office: its certificate names the earlier one, then it gets its content; a revoked earlier key does not count
     D5  a module of the other office does not replace the one in the depot
     D6  the issuer gives no certificate with an identifier that another office carries, on any way: single, stack, tools, service
     D7  the earlier keys come from the register, never from what an office submits
     D8  a template whose proof cannot be checked stays with the office that brought it: nothing of it is replaced, and what was entered under it goes to no request
     D9  a list of the other office for a field that holds a text here is not offered as a choice and replaces nothing; the same office is still asked
   The way with two templates over the studio is in tests/vorlagen-rueckweg.test.js ([Vorlagen-Rückweg·Gleichnamig]). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern, webcrypto } = require('./load-kern.js');
const { ladeIssuer } = require('./load-issuer.js');
const { vermerkAnhaengen, SIGNIERSTELLE_OPTS } = require('./helfer/modul-signiert-einlassen');
const { withOfficeRegister } = require('../tools/lib/office-register.js');

// The test anchor of the suite (sentinel), never the anchor of the product.
const SENTINEL = Object.freeze({ kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519', d: '-XFGcY2Rd9PBxjiBwWXGsOdiSGj5Vf1L90l09_FW4NE',
  x: 'kmz5gD4oi4pZe0CdR7FhXahRnjZqrAkKCe0VNskNf60', key_ops: ['sign'], ext: true });
const PRUEF = { ankerJwk: { kty: 'OKP', crv: 'Ed25519', alg: 'Ed25519', x: SENTINEL.x } };
const ID = 'institution/stadtverwaltung-neustadt-de';
const paar = async () => {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  return { pub: await webcrypto.subtle.exportKey('jwk', kp.publicKey), priv: await webcrypto.subtle.exportKey('jwk', kp.privateKey) };
};

/* ── the depot ─────────────────────────────────────────────────────────────── */
async function depot(opts) {
  const { V } = ladeKern(opts);
  await V.depotAnlegen('provider-id-duplicate-2026!');
  V.akteurSelbstErklaeren('B');
  return V;
}
async function stelle(V, { id = ID, fruehere, felder } = {}) {
  const p = await paar();
  const cs = { anbieterId: id, anbieterName: 'Stadtverwaltung Neustadt', anbieterTyp: 'institution/stadt', publicKeyJwk: p.pub };
  if (felder) cs.felder = felder;
  if (fruehere) cs.earlierKeys = await Promise.all(fruehere.map((s) => V._jwkThumbprint(s.pub)));
  const cert = { '@context': ['https://www.w3.org/ns/credentials/v2'], type: ['VerifiableCredential', 'VivodepotProviderCredential'], issuer: 'did:web:vivodepot.de',
    issuanceDate: '2026-05-31T12:00:00Z', expirationDate: '2099-11-30T12:00:00Z', credentialSubject: cs };
  return { pub: p.pub, certJws: await V._signJWS(cert, await V._jwsImportSignKey(SENTINEL), {}), sign: await V._jwsImportSignKey(p.priv) };
}
const FELD = Object.freeze({ feldname: 'Hausarzt', bereich: 'health', feldtyp: 'text' });
async function einlesen(V, s, vorlage) {
  const templateJws = await V._signJWS(Object.assign({ vorlageId: 'aufnahme', version: 1, felder: [FELD] }, vorlage), s.sign, {});
  const plan = await V.importPlanGeprueft('provider-credential', s.certJws, Object.assign({ templateJws }, PRUEF));
  assert.equal(plan.ungueltig, false, 'precondition: the template passes the check');
  return V.importAnwenden(plan, {});
}
async function antwort(V, s, kennungen, pruefOpts = PRUEF) {
  const anfrage = { modulTyp: 'anfrage', anfrageVersion: 1, von: 'Probe', zweck: 'Aufnahme', grundlage: 'Vertrag', vorgang: 'P-1', gestelltAm: '2026-10-08', gueltigBis: '2099-12-31',
    felder: kennungen.map((kennung) => ({ kennung, zweck: 'Aufnahme', pflicht: true })), antwort: { art: 'einmalpasswort', an: 'a@probe.example' } };
  return V.anfrageAntwortDatensatzGeprueft({ format: 'vivodepot-anfrage@1', anfrage, zertifikat: s.certJws, anfrageJws: await V._signJWS(anfrage, s.sign, {}) }, { sensibel: false, pruefOpts });
}
const FORMEN = ['health.tpl_hausarzt', 'health.' + ID + ':tpl_hausarzt'];
const unbekannt = FORMEN.map((kennung) => ({ kennung, grund: 'unbekannt' }));
const defs = (V) => V.getData().feldDefinitionen.filter((d) => d.label === 'Hausarzt');

test('[Anbieterkennung·D1] the other office gets nothing, in both forms; its answer equals that of a depot without the template', async () => {
  const V = await depot(), eins = await stelle(V), zwei = await stelle(V);
  await einlesen(V, eins);
  V.sektorFeldSetzen('health', 'tpl_hausarzt', 'Praxis Eins');
  const eigen = await antwort(V, eins, FORMEN);
  assert.deepEqual(eigen.felder.map((f) => f.wert), ['Praxis Eins', 'Praxis Eins']);
  const fremd = await antwort(V, zwei, FORMEN);
  assert.deepEqual(fremd.felder, []);
  assert.deepEqual(fremd.unbekannt, unbekannt);
  const leer = await depot();
  assert.deepEqual((await antwort(leer, await stelle(leer), FORMEN)).unbekannt, fremd.unbekannt, 'no difference to a depot without a template');
});

test('[Anbieterkennung·D1·Rot-Beweis] a kernel that compares only the identifier gives the content to the other office', async () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const regel = 'function _officeActsFor(neu, alt) { return ', stellen = quelle.split(regel).length - 1;
  assert.equal(stellen, 1, 'precondition: the rule stands once');
  const tmp = path.join(os.tmpdir(), 'provider-id-red-' + process.pid + '.html');
  fs.writeFileSync(tmp, quelle.replace(regel, regel + 'true || '));
  try {
    const V = await depot({ htmlPfad: tmp, backen: true }), eins = await stelle(V), zwei = await stelle(V);
    await einlesen(V, eins);
    V.sektorFeldSetzen('health', 'tpl_hausarzt', 'Praxis Eins');
    assert.deepEqual((await antwort(V, zwei, FORMEN)).felder.map((f) => f.wert), ['Praxis Eins', 'Praxis Eins']);
  } finally { fs.rmSync(tmp, { force: true }); }
});

test('[Anbieterkennung·D2] the second office gets a field and an entry of its own, each request its own content', async () => {
  const V = await depot(), eins = await stelle(V), zwei = await stelle(V);
  await einlesen(V, eins);
  V.sektorFeldSetzen('health', 'tpl_hausarzt', 'Praxis Eins');
  await einlesen(V, zwei);
  assert.equal(V.getData().importierteVorlagen.length, 2, 'the template of the first office stays');
  const zweites = defs(V).find((d) => d.feldId !== 'tpl_hausarzt');
  assert.ok(zweites && defs(V).length === 2, 'two fields');
  assert.equal(V.getData().sektoren.health[zweites.feldId], undefined, 'the new field is empty');
  V.sektorFeldSetzen('health', zweites.feldId, 'Praxis Zwei');
  for (const [s, wert] of [[eins, 'Praxis Eins'], [zwei, 'Praxis Zwei']]) assert.deepEqual((await antwort(V, s, FORMEN)).felder.map((f) => f.wert), [wert, wert]);
  // Read again, and after closing and opening: nothing new, nothing mixed.
  await einlesen(V, zwei);
  await einlesen(V, eins);
  assert.deepEqual([defs(V).length, V.getData().importierteVorlagen.length], [2, 2]);
  const { V: V2 } = ladeKern();
  await V2.depotLaden(JSON.parse(JSON.stringify(await V.depotSerialisieren())), 'provider-id-duplicate-2026!', PRUEF);
  for (const [s, wert] of [[eins, 'Praxis Eins'], [zwei, 'Praxis Zwei']]) assert.deepEqual((await antwort(V2, s, FORMEN)).felder.map((f) => f.wert), [wert, wert]);
});

/* D9: the first office has a text, the certificate of the second one brings a list under the same identifier. */
const ALS_LISTE = Object.freeze({ version: 2, felder: [{ feldname: 'Hausarzt', bereich: 'health', feldtyp: 'liste', unterFelder: [{ feldname: 'name', feldtyp: 'text' }] }] });
const MIT_ZEILE = Object.freeze({ felder: [{ sektor: 'health', feld: 'tpl_hausarzt', wert: [{ id: 'z', name: 'Praxis Zwei' }] }] });
async function planen(V, s, vorlage) {
  const templateJws = await V._signJWS(Object.assign({ vorlageId: 'aufnahme' }, vorlage), s.sign, {});
  const plan = await V.importPlanGeprueft('provider-credential', s.certJws, Object.assign({ templateJws }, PRUEF));
  assert.equal(plan.ungueltig, false, 'precondition: the template passes the check');
  return plan;
}
const gefragt = (plan) => plan.zeilen.filter((z) => z.feldId === 'tpl_hausarzt').map((z) => z.status);
test('[Anbieterkennung·D9] the list of the other office replaces no text, even with everything chosen; it gets a field of its own', async () => {
  for (const ohneBeleg of [false, true]) {
    const V = await depot(), eins = await stelle(V), zwei = await stelle(V, MIT_ZEILE);
    await einlesen(V, eins);
    V.sektorFeldSetzen('health', 'tpl_hausarzt', 'Praxis Eins');
    if (ohneBeleg) {   // an entry without a proof, as a depot from a file may bring it: nobody can say whose it is
      const d = V.getData();
      d.importierteVorlagen = d.importierteVorlagen.map((v) => { const n = Object.assign({}, v); delete n.beleg; return n; });
      V.setData(d);
    }
    const plan = await planen(V, zwei, ALS_LISTE);
    assert.deepEqual(gefragt(plan), [], 'the preview offers no choice');
    assert.deepEqual(plan.verworfeneFelder.map((v) => v.name), ['Hausarzt'], 'the field is named');
    V.importAnwenden(plan, { alleKonflikte: true });
    const erstes = defs(V).find((d) => d.feldId === 'tpl_hausarzt'), zweites = defs(V).find((d) => d.feldId !== 'tpl_hausarzt');
    assert.deepEqual([V.getData().sektoren.health.tpl_hausarzt, erstes.typ, defs(V).length], ['Praxis Eins', 'text', 2]);
    assert.equal(zweites.typ, 'liste');
    assert.ok(!JSON.stringify(await antwort(V, zwei, FORMEN)).includes('Praxis Eins'), 'the second office gets nothing of the first');
    if (!ohneBeleg) assert.deepEqual((await antwort(V, eins, FORMEN)).felder.map((f) => f.wert), ['Praxis Eins', 'Praxis Eins']);
  }
});
test('[Anbieterkennung·D9] the office becomes known between the preview and the import: nothing is written either', async () => {
  const V = await depot(), eins = await stelle(V), zwei = await stelle(V, MIT_ZEILE);
  const plan = await planen(V, zwei, ALS_LISTE);
  await einlesen(V, eins);
  V.sektorFeldSetzen('health', 'tpl_hausarzt', 'Praxis Eins');
  plan.zeilen = [{ sektorId: 'health', feldId: 'tpl_hausarzt', label: 'Hausarzt', neuWert: [{ id: 'z', name: 'Praxis Zwei' }], status: 'konflikt', formOfFile: true }];
  plan.listen = [];
  V.importAnwenden(plan, { alleKonflikte: true });
  assert.deepEqual([V.getData().sektoren.health.tpl_hausarzt, defs(V).find((d) => d.feldId === 'tpl_hausarzt').typ], ['Praxis Eins', 'text']);
});
test('[Anbieterkennung·D9] the same office with a new key that names the earlier one is still asked, and its list is taken when chosen', async () => {
  const V = await depot(), eins = await stelle(V);
  await einlesen(V, eins);
  V.sektorFeldSetzen('health', 'tpl_hausarzt', 'Praxis Eins');
  const neu = await stelle(V, Object.assign({ fruehere: [eins] }, MIT_ZEILE));
  const plan = await planen(V, neu, ALS_LISTE);
  assert.deepEqual(gefragt(plan), ['konflikt']);
  V.importAnwenden(plan, { alleKonflikte: true });
  assert.deepEqual([defs(V).length, defs(V)[0].typ, V.getData().sektoren.health.tpl_hausarzt.map((z) => z.name)], [1, 'liste', ['Praxis Zwei']]);
});

const ersterName = (l) => { const e = l.eintraege[0]; return e.anzeigeName; };
test('[Anbieterkennung·D2] a code list of the second office does not overwrite the list of the first', async () => {
  const V = await depot(), eins = await stelle(V), zwei = await stelle(V);
  const mitListe = (wort) => ({ felder: [{ feldname: 'Pflegegrad', bereich: 'health', feldtyp: 'auswahl', codeSystem: 'grade' }],
    codeListen: [{ systemId: 'grade', uri: 'http://snomed.info/sct', eintraege: [{ code: '1', anzeige: wort }] }] });
  await einlesen(V, eins, mitListe('Eins'));
  await einlesen(V, zwei, mitListe('Zwei'));
  await einlesen(V, zwei, mitListe('Zwei'));
  const listen = V.getData().codeListen.filter((l) => l.quellSystemId === 'grade');
  assert.deepEqual(listen.map((l) => ersterName(l)), ['Eins', 'Zwei']);
  const felder = V.getData().feldDefinitionen.filter((d) => d.label === 'Pflegegrad');
  assert.deepEqual(felder.map((d) => ersterName(listen.find((l) => l.systemId === d.codeSystemId))), ['Eins', 'Zwei'], 'each field reads its own list');
});

test('[Anbieterkennung·D3] a field that two offices already share is locked for both', async () => {
  const V = await depot(), eins = await stelle(V), zwei = await stelle(V);
  await einlesen(V, eins);
  await einlesen(V, zwei);
  const d = V.getData(), zweites = defs(V).find((x) => x.feldId !== 'tpl_hausarzt');
  // The state an earlier app left: one field, two entries that list it.
  d.importierteVorlagen[1].feldIds = ['tpl_hausarzt'];
  d.feldDefinitionen = d.feldDefinitionen.filter((x) => x !== zweites);
  V.sektorFeldSetzen('health', 'tpl_hausarzt', 'Wessen?');
  for (const s of [eins, zwei]) {
    const ds = await antwort(V, s, FORMEN);
    assert.deepEqual([ds.felder, ds.unbekannt], [[], unbekannt]);
  }
});

test('[Anbieterkennung·D4] a new key of the same office gets its content when the certificate names the earlier one; a revoked one does not count', async () => {
  const V = await depot(), alt = await stelle(V);
  await einlesen(V, alt);
  V.sektorFeldSetzen('health', 'tpl_hausarzt', 'Praxis Eins');
  const neu = await stelle(V, { fruehere: [alt] });
  assert.deepEqual((await antwort(V, neu, FORMEN)).felder.map((f) => f.wert), ['Praxis Eins', 'Praxis Eins']);
  await einlesen(V, neu, { version: 2 });
  assert.deepEqual([defs(V).length, V.getData().importierteVorlagen.length], [1, 1], 'the new edition is the same template');
  assert.deepEqual((await antwort(V, neu, FORMEN)).felder.map((f) => f.wert), ['Praxis Eins', 'Praxis Eins']);
  // A depot of its own: a revocation once found does not go away again.
  const W = await depot(), alt2 = await stelle(W), neu2 = await stelle(W, { fruehere: [alt2] });
  await einlesen(W, alt2);
  W.sektorFeldSetzen('health', 'tpl_hausarzt', 'Praxis Eins');
  const widerrufen = Object.assign({ widerrufsListe: [await W._jwkThumbprint(alt2.pub)] }, PRUEF);
  assert.deepEqual((await antwort(W, neu2, FORMEN, widerrufen)).unbekannt, unbekannt, 'revoked');
});

test('[Anbieterkennung·D5] a module of the other office stands beside the one in the depot, also after opening again', async () => {
  const V = await depot(), eins = await stelle(V), zwei = await stelle(V), opts = Object.assign({}, PRUEF, SIGNIERSTELLE_OPTS);
  const einlassen = async (K, s, moduleVersion) => {
    const modul = { modulTyp: 'logikModul', id: 'probe-modul', titel: 'Probe', sektor: 'advanceCare', herkunft: 'probe', moduleVersion,
      datenSchema: { x: { typ: 'feld', sektor: 'identity', feld: 'maritalStatus' } },
      abschnitte: [{ titel: 'Abschnitt', bloecke: [{ typ: 'frageAntwortOderLuecke', feldId: 'x', frage: 'Frage?', luecke: '—' }] }],
      dokAusgabe: { h1: 'Probe', unterschrift: false, unterschriftErsatzHinweis: 'Hinweis.' } };
    const b = { providerCredentialJws: s.certJws, modulSignaturJws: await V._signJWS(modul, s.sign, {}) };
    await vermerkAnhaengen(V, b, SENTINEL);
    const r = await K.modulEinlassenGeprueft(JSON.stringify(b), K.getData(), opts);
    assert.equal(r.angenommen, true, r.grund);
  };
  const stand = (K) => K.getData().logikModule.map((m) => m.moduleVersion);
  await einlassen(V, eins, 1);
  await einlassen(V, zwei, 2);
  assert.deepEqual([...stand(V)], [1, 2], 'the module of the first office stays');
  await einlassen(V, await stelle(V, { fruehere: [eins] }), 3);
  assert.deepEqual([...stand(V)], [3, 2], 'the same office with a new key updates its own');
  const { V: W } = ladeKern();
  await W.depotLaden(JSON.parse(JSON.stringify(await V.depotSerialisieren())), 'provider-id-duplicate-2026!', opts);
  await einlassen(W, zwei, 4);
  assert.deepEqual([...stand(W)], [3, 4]);
});

/* What an earlier app may have left in a depot: an entry without a proof, one whose proof does not pass, and a field without an entry (a form without wording got none). */
const reopen = async (V) => {
  const { V: W } = ladeKern();
  await W.depotLaden(JSON.parse(JSON.stringify(await V.depotSerialisieren())), 'provider-id-duplicate-2026!', PRUEF);
  W.akteurSelbstErklaeren('B');
  return W;
};
const OHNE_BELEG = Object.freeze({
  'no proof': (d) => { d.importierteVorlagen[0].beleg = null; },
  'a proof that does not pass': (d) => { const b = d.importierteVorlagen[0].beleg; d.importierteVorlagen[0].beleg = { templateJws: b.templateJws.slice(0, -8) + 'AAAAAAAA', providerCredentialJws: b.providerCredentialJws }; },
  'no entry': (d) => { d.importierteVorlagen = []; },
});
const LISTE = (wort) => ({ felder: [FELD, { feldname: 'Pflegegrad', bereich: 'health', feldtyp: 'auswahl', codeSystem: 'grade' }],
  codeListen: [{ systemId: 'grade', uri: 'http://snomed.info/sct', eintraege: [{ code: '1', anzeige: wort }] }] });
async function ohneBeleg(aendern, opts) {
  const V = await depot(opts), eins = await stelle(V), zwei = await stelle(V);
  await einlesen(V, eins, LISTE('Eins'));
  V.sektorFeldSetzen('health', 'tpl_hausarzt', 'Praxis Eins');
  aendern(V.getData());
  return { W: await reopen(V), eins, zwei };
}
for (const [was, aendern] of Object.entries(OHNE_BELEG)) {
  test('[Anbieterkennung·D8] ' + was + ': the second office stands beside it, nothing is replaced, no request gets the content', async () => {
    const { W, eins, zwei } = await ohneBeleg(aendern), d = W.getData();
    const vorher = JSON.parse(JSON.stringify({ v: d.importierteVorlagen, f: d.feldDefinitionen, l: d.codeListen }));
    assert.deepEqual((await antwort(W, zwei, FORMEN)).unbekannt, unbekannt, 'before');
    await einlesen(W, zwei, { version: 2, ...LISTE('Zwei') });
    assert.equal(W.getData().importierteVorlagen.length, vorher.v.length + 1);
    for (const [alt, neu] of [[vorher.v, d.importierteVorlagen], [vorher.f, d.feldDefinitionen], [vorher.l, d.codeListen]]) {
      assert.deepEqual(JSON.parse(JSON.stringify(neu.slice(0, alt.length))), alt, 'what was there stays as it was');
    }
    assert.equal(d.sektoren.health.tpl_hausarzt, 'Praxis Eins');
    for (const s of [zwei, eins]) assert.deepEqual((await antwort(W, s, FORMEN)).felder.filter((f) => f.wert), [], 'after');
    // The second office works with its own field, also after opening again and with a new edition.
    const eigenes = defs(W).find((x) => x.feldId !== 'tpl_hausarzt');
    W.sektorFeldSetzen('health', eigenes.feldId, 'Praxis Zwei');
    const X = await reopen(W);
    await einlesen(X, zwei, { version: 3, ...LISTE('Zwei') });
    assert.deepEqual([defs(X).length, X.getData().importierteVorlagen.length], [2, vorher.v.length + 1]);
    assert.deepEqual((await antwort(X, zwei, FORMEN)).felder.map((f) => f.wert), ['Praxis Zwei', 'Praxis Zwei']);
    assert.equal(X.getData().sektoren.health.tpl_hausarzt, 'Praxis Eins');
  });
  test('[Anbieterkennung·D8] ' + was + ': a new edition of the same office loses nothing the person entered', async () => {
    const { W, eins } = await ohneBeleg(aendern), n = W.getData().importierteVorlagen.length;
    await einlesen(W, eins, { version: 2, ...LISTE('Eins') });
    assert.equal(W.getData().importierteVorlagen.length, n + 1);
    assert.equal(W.getData().sektoren.health.tpl_hausarzt, 'Praxis Eins');
    assert.ok(defs(W).some((x) => x.feldId === 'tpl_hausarzt'), 'the field is still there');
  });
}
test('[Anbieterkennung·D8·Rot-Beweis] a kernel that takes an entry without a proof for the same office hands the content over', async () => {
  const quelle = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8'), regel = '|| !da || _twoOffices(da.anbieter';
  assert.equal(quelle.split(regel).length, 2, 'precondition: the rule stands once');
  const tmp = path.join(os.tmpdir(), 'provider-id-proof-' + process.pid + '.html');
  fs.writeFileSync(tmp, quelle.replace(regel, '|| !!da && _twoOffices(da.anbieter'));
  try {
    const V = await depot({ htmlPfad: tmp, backen: true }), eins = await stelle(V), zwei = await stelle(V);
    await einlesen(V, eins);
    V.sektorFeldSetzen('health', 'tpl_hausarzt', 'Praxis Eins');
    const datei = JSON.parse(JSON.stringify((V.getData().importierteVorlagen[0].beleg = null, await V.depotSerialisieren())));
    const { V: W } = ladeKern({ htmlPfad: tmp, backen: true });
    await W.depotLaden(datei, 'provider-id-duplicate-2026!', PRUEF);
    await einlesen(W, zwei, { version: 2 });
    assert.deepEqual((await antwort(W, zwei, FORMEN)).felder.map((f) => f.wert), ['Praxis Eins', 'Praxis Eins']);
  } finally { fs.rmSync(tmp, { force: true }); }
});

test('[Anbieterkennung·D8] a field of a situation: each office keeps its own through new editions, also beside an entry without a proof', async () => {
  const modul = { modulTyp: 'situation', moduleVersion: 1, herkunft: 'probe', sprache: 'de', situationen: { 'probe-lage': { icon: 'star', titel: 'Lage', bloecke: [] } } };
  const felder = [FELD, { feldname: 'Notiz', situation: 'probe-lage', feldtyp: 'text' }];
  for (const mitBeleg of [true, false]) {
    let V = await depot();
    const eins = await stelle(V), zwei = await stelle(V), andocken = (K) => { K.getData().situationsModule = [modul]; K._situationsModuleAusDepotAnmelden(K.getData()); };
    andocken(V);
    await einlesen(V, eins, { felder });
    delete V.getData().importierteVorlagen[0].situationFieldIds;   // the entry of an earlier version
    if (!mitBeleg) V.getData().importierteVorlagen[0].beleg = null;
    V = await reopen(V);
    andocken(V);
    const stand = () => V.getData().situationFeldDefinitionen.map((x) => [x.feldId, x.vorlageVersion]);
    await einlesen(V, zwei, { felder });
    await einlesen(V, zwei, { version: 2, felder });
    assert.deepEqual(stand(), [['tpl_notiz', 1], ['tpl_notiz_2', 2]], 'proof: ' + mitBeleg);
    if (mitBeleg) { await einlesen(V, eins, { version: 3, felder }); assert.deepEqual(stand(), [['tpl_notiz', 3], ['tpl_notiz_2', 2]]); }
  }
});

test('[Anbieterkennung·D8] an edition that revokes the template does not touch an entry without a proof; its own entry says it', async () => {
  const { W, eins } = await ohneBeleg(OHNE_BELEG['no proof']);
  await einlesen(W, eins, { version: 2, widerruf: { grund: 'Fehler im Feld' } });
  assert.deepEqual(W.getData().importierteVorlagen.map((v) => (v.widerrufen || {}).grund), [undefined, 'Fehler im Feld']);
});

/* ── the issuer ────────────────────────────────────────────────────────────── */
const { V: I } = ladeIssuer();
const stamm = async (anbieterId, p) => ({ anbieterId, anbieterName: 'Stadtverwaltung Neustadt', anbieterTyp: 'institution/stadt', publicKeyJwk: (p || await paar()).pub });

test('[Anbieterkennung·D6·Regel] taken by another key is refused, the same key is a renewal, a new key needs the confirmation', async () => {
  const eins = await stamm(ID), zwei = await stamm(ID.toUpperCase().replace(/-/g, '_'));
  const v0 = I.officeRegisterNew(), a = await I.assignOfficeId(v0, eins, false);
  assert.equal(a.ok, true);
  assert.deepEqual([v0.offices.length, a.verzeichnis.offices.length, a.earlierKeys.length], [0, 1, 0]);
  assert.equal((await I.assignOfficeId(a.verzeichnis, eins, false)).ok, true, 'renewal');
  const b = await I.assignOfficeId(a.verzeichnis, zwei, false);
  assert.equal(b.ok, false, 'the form counts that the depot makes of an identifier');
  assert.match(b.grund, /bereits an .* vergeben/);
  const c = await I.assignOfficeId(a.verzeichnis, zwei, true);
  assert.deepEqual([...c.earlierKeys], [await I.jwkThumbprintRfc7638(eins.publicKeyJwk)]);
  assert.equal((await I.assignOfficeId(c.verzeichnis, eins, false)).ok, false, 'the earlier key alone is no renewal any more');
  assert.deepEqual([...(await I.assignOfficeId(c.verzeichnis, zwei, false)).earlierKeys], [...c.earlierKeys], 'a renewal still names them');
  for (const kaputt of [null, {}, { format: a.verzeichnis.format, offices: [{ anbieterId: ID, keys: [] }] }]) assert.equal((await I.assignOfficeId(kaputt, eins, true)).ok, false);
  for (const id of ['vivodepot', 'vivodepot/vorlagen']) assert.equal((await I.assignOfficeId(v0, await stamm(id), true)).ok, false, id);
  // An office of the issuer itself carries its kind; the register then holds it apart like any other.
  const eigen = Object.assign(await stamm('vivodepot'), { anbieterTyp: 'vivodepot/herausgeber' }), mit = await I.assignOfficeId(v0, eigen, false);
  assert.deepEqual([mit.ok, (await I.assignOfficeId(mit.verzeichnis, Object.assign(await stamm('vivodepot'), { anbieterTyp: eigen.anbieterTyp }), false)).ok], [true, false]);
});

test('[Anbieterkennung·D6·Stapel] two rows with one identifier: only the first gets a certificate; without a register none', async () => {
  const signKey = await I._jwsImportSignKey(SENTINEL);
  const zeile = async (nr) => ({ nr, gueltig: true, bestaetigt: true, daten: Object.assign(await stamm(ID), { templates: [], templatesJws: [] }) });
  const zeilen = [await zeile(1), await zeile(2)];
  const lauf = (verzeichnis) => I.stapelAusstellen(zeilen, (vc) => I.stelleProviderCredentialAus(vc, signKey), { issuer: 'did:web:test.example', anbieterPruefung: { abgeschaltet: true }, verzeichnis });
  const r = await lauf(I.officeRegisterNew());
  assert.deepEqual([...r.zeilen].map((z) => z.ausgestellt), [true, false]);
  assert.match(r.zeilen[1].grund, /bereits an .* vergeben/);
  assert.equal(r.verzeichnis.offices.length, 1);
  assert.equal((await lauf(null)).ausgestellt, 0);
});

test('[Anbieterkennung·D6·Anzeige·Rot-Beweis] after a refusal the certificate issued before is no longer shown and cannot be downloaded', async () => {
  const { V, document, kontext } = ladeIssuer(), el = (id) => document.getElementById(id), saved = [];
  kontext.anbieterPruefungAusBlock = () => ({ abgeschaltet: true });
  kontext.ladeDownload = (name) => { saved.push(name); };
  const issue = async (id, pub, withKey = true) => {
    if (withKey) V._uebernehmeGeladenenSchluessel(await V._importGeprueftenPrivateJwk(Object.assign({}, SENTINEL)));
    Object.entries({ anbieterId: id, anbieterName: 'Probe', anbieterTyp: 'institution/probe', pubKeyText: JSON.stringify(pub) }).forEach(([k, v]) => { el(k).value = v; });
    await V.onAusstellen();
  };
  const shown = () => ({ hidden: el('resultCard').hidden === true, jws: !!el('jwsOut').textContent, bundle: !!V._letztesBundleLesen(), office: !!V._letztesKundenBundleLesen() });
  const EMPTY = { hidden: true, jws: false, bundle: false, office: false }, a = (await paar()).pub, b = (await paar()).pub;
  V.onOfficeRegisterNew();
  for (const [art, id, pub, withKey] of [['taken', ID, b], ['reserved', 'vivodepot-pro', b], ['data not complete', '', b], ['no key', ID, a, false]]) {
    await issue(ID, a);
    assert.deepEqual(shown(), { hidden: false, jws: true, bundle: true, office: false }, 'precondition, issued before: ' + art);
    saved.length = 0;   // issuing saves the register of offices by itself
    kontext.onDownloadBundle(); kontext.onDownloadVc();
    assert.equal(saved.splice(0).length, 2, 'precondition: two files');
    await issue(id, pub, withKey);
    assert.deepEqual(shown(), EMPTY, art);
    kontext.onDownloadBundle(); kontext.onDownloadVc(); kontext.onDownloadKundenBundle();
    assert.deepEqual(saved, [], 'no file: ' + art);
  }
});

/* What a submission and an office of another kind may not carry: the identifier of the issuer, what begins with it, and what looks like it. */
const RESERVIERT = ['vivodepot', 'VIVODEPOT', 'Vivodepot/pro', 'vivodepot-pro', 'vivodepotpro', ' vivodepot', 'vivo-depot', 'vivo\u200bdepot',
  'vivod\u0435pot', '\u03bdivodepot', 'viv\u043ed\u0435p\u043et/pro', '\u03bd\u0456\u03bd\u043e\u0501\u0435\u0440\u043e\u0442/pro', '\u2174\u2170\u2174odepot',
  '\uff56\uff49\uff56\uff4f\uff44\uff45\uff50\uff4f\uff54', 'viv\u00f3dep\u00f6t', 'v\u0131vodepot', 'vivode\u20ddpot'];
const FREI = ['institution/vivodepot-kunde', 'verein/vivo', 'viva-depot', 'erfundene-gepr\u00fcfte-stelle', 'institution/\u03b4\u03ae\u03bc\u03bf\u03c2'];
/* Names that begin with letters of another script, without `institution/` in front, among them Greek words of exactly nine letters and a letter for each of `vivodepot`
   that belongs to the script but does not look like it. */
const ANDERE_SCHRIFT = ['εκπαίδευσ-gr', 'δημοτικός/athen', 'πανεπιστήμιο/athen', 'ΔΗΜΟΤΙΚΟΣ-gr', 'νοσοκομείο-gr', 'университет/kyiv', 'виводепот-ua', 'больница-ua',
  'უნივერსიტეტი/tbilisi', 'თბილისის-ge', 'المستشفى-الجامعي/eg', 'اااااااااا-eg', 'ההסתדרות/il', 'νιβοδεποτ-gr'];
test('[Anbieterkennung·Reserviert] a name in another script passes, whatever letter it begins with', async () => {
  const p = await paar();
  for (const id of ANDERE_SCHRIFT) {
    assert.equal(I._isReservedOfficeId(id), false, id);
    assert.deepEqual([...I._pruefeReservierteKennungen({ anbieter: { anbieterId: id, anbieterTyp: id } })], [], 'submission: ' + id);
    assert.equal((await I.assignOfficeId(I.officeRegisterNew(), await stamm(id, p), true)).ok, true, 'issue: ' + id);
  }
});
test('[Anbieterkennung·Reserviert·Rot-Beweis] each letter of the word is compared by itself: one that looks like it counts, one that does not lets the name through', () => {
  const aehnlich = { v: '\u0475', i: '\u03b9', o: '\u0585', d: '\ua4d3', e: '\u0435', p: '\u03c1', t: '\u0442' }, wort = Array.from('vivodepot');
  wort.forEach((zeichen, i) => {
    const mit = (x) => wort.map((z, j) => (j === i ? x : z)).join('') + '-gr';
    assert.equal(I._isReservedOfficeId(mit(aehnlich[zeichen])), true, 'looks like ' + zeichen);
    for (const fremd of ['\u03c9', '\u0436', '\u0628']) assert.equal(I._isReservedOfficeId(mit(fremd)), false, 'does not look like ' + zeichen + ': ' + fremd);
  });
});
test('[Anbieterkennung·Reserviert·Rot-Beweis] the four signs of our own are refused, stand apart from the Unicode data, and pass without the addition', () => {
  const F = require('../tools/lib/issuer-fertigen.js'), { NAME_ID } = I;
  const { letterLookalikes: list } = F.moduleLesen(path.join(__dirname, '..', 'tools', 'lib', 'issuer-rezept-oeffentlich.json'));
  assert.deepEqual(list.ownLetters, { e: '\u0454\u025b', v: '\u028b\u03c5' });
  assert.match(list.ownPurpose, /added by Vivodepot, not part of the Unicode data/);
  for (const [letter, signs] of Object.entries(list.ownLetters)) for (const sign of signs) {
    for (const id of [sign, sign.toUpperCase()].map((x) => 'vivodepot'.replace(letter, x) + '-gr')) assert.equal(I._isReservedOfficeId(id), true, id);
    assert.equal(Object.values(list.letters).join('').includes(sign), false, 'not among the Unicode data: ' + sign);
    assert.equal(NAME_ID.startsLike('vivodepot'.replace(letter, sign), 'vivodepot', list.letters), false, 'without the addition: ' + sign);
  }
});
test('[Anbieterkennung·Reserviert] the letters that look alike come from the module of the recipe; without it every foreign letter counts, and the page does not go out', () => {
  const F = require('../tools/lib/issuer-fertigen.js'), { NAME_ID } = I;
  const text = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-vc-issuer.html'), 'utf8'), module = F.moduleLesen(path.join(__dirname, '..', 'tools', 'lib', 'issuer-rezept-oeffentlich.json'));
  assert.deepEqual(F.fertigMaengel(F.issuerFertigen(text, { module })), []);
  assert.ok(F.fertigMaengel(F.issuerFertigen(text, { module: { ...module, letterLookalikes: null } })).includes('keine Liste ähnlicher Buchstaben'));
  for (const letters of [{}, { v: 'abc' }, { V: '\u03bd' }, { v: 1 }]) {
    assert.throws(() => F.issuerFertigen(text, { module: { ...module, letterLookalikes: { ...module.letterLookalikes, letters } } }), /letterLookalikes/);
    assert.throws(() => F.issuerFertigen(text, { module: { ...module, letterLookalikes: { ...module.letterLookalikes, ownLetters: letters } } }), /letterLookalikes/);
  }
  assert.deepEqual([NAME_ID.startsLike('πανεπιστήμιο', 'vivodepot'), NAME_ID.startsLike('πανεπιστήμιο', 'vivodepot', module.letterLookalikes.letters)], [true, false]);
  for (const letter of 'vivodepot') assert.ok(module.letterLookalikes.letters[letter], letter);
});
test('[Anbieterkennung·Reserviert] the identifier of the issuer is refused in a submission and at the issue, in capitals and in letters that look like it', async () => {
  const p = await paar(), v0 = I.officeRegisterNew();
  const einreichung = (anbieterId, anbieterTyp = 'institution/stadt') => I._pruefeReservierteKennungen({ anbieter: { anbieterId, anbieterTyp } });
  const ausgabe = async (anbieterId) => (await I.assignOfficeId(v0, await stamm(anbieterId, p), true)).ok;
  for (const id of RESERVIERT) {
    assert.equal(einreichung(id).length, 1, 'submission: ' + JSON.stringify(id));
    assert.equal(await ausgabe(id), false, 'issue: ' + JSON.stringify(id));
  }
  for (const id of FREI) {
    assert.deepEqual([...einreichung(id)], [], 'submission: ' + id);
    assert.equal(await ausgabe(id), true, 'issue: ' + id);
  }
  for (const typ of ['vivodepot/kern', 'Vivodepot/herausgeber', 'viv\u043edepot/kern']) assert.equal(einreichung(ID, typ).length, 1, 'the kind of an own office: ' + JSON.stringify(typ));
});
test('[Anbieterkennung·Reserviert·Rot-Beweis] the comparison letter by letter alone lets the lookalikes through', () => {
  const nurForm = (id) => I._tplSlugVc(id).startsWith('vivodepot');
  assert.deepEqual([nurForm('VIVODEPOT'), nurForm('vivod\u0435pot'), nurForm('v\u0131vodepot')], [true, false, false]);
});

test('[Anbieterkennung·D7] the earlier keys are not taken from a submission', async () => {
  const s = await stamm(ID), signKey = await I._jwsImportSignKey(SENTINEL);
  const daten = I.submissionZuAnbieterDaten({ anbieter: { ...s, earlierKeys: ['fremd'] }, earlierKeys: ['fremd'], publicKeyJwk: s.publicKeyJwk, templates: [], templatesJws: [] });
  const subjekte = [];
  const r = await I.stapelAusstellen([{ nr: 1, gueltig: true, bestaetigt: true, daten }], (vc) => { subjekte.push(vc.credentialSubject); return I.stelleProviderCredentialAus(vc, signKey); },
    { issuer: 'did:web:test.example', anbieterPruefung: { abgeschaltet: true }, verzeichnis: I.officeRegisterNew() });
  assert.equal(r.ausgestellt, 1, r.zeilen[0].grund);
  assert.equal(subjekte[0].earlierKeys, undefined);
});

const { ANGABEN, PRUEFUNG, gangJeWeg, imOrdner, ausgabestelle } = require('./helfer/office-register-ways.js').ways(I);

test('[Anbieterkennung·D6·Werkzeug] customer certificate', () => imOrdner(async (dir) => {
  const { lauf } = require('../tools/kundenzertifikat-ausstellen.js'), f = await ausgabestelle(dir);
  await gangJeWeg(dir, ({ pub, aus, ...rest }) => lauf({ anbieterId: ID, anbieterName: 'Stadtverwaltung Neustadt', anbieterTyp: 'institution/stadt', subjektPublicJwkPfad: pub, ausgabeDateiArg: aus,
    anbieterAngaben: ANGABEN, anbieterPruefung: PRUEFUNG, ...f, ...rest }));
}));

test('[Anbieterkennung·D6·Werkzeug·Rot-Beweis] a way that forgets the register fails the course', () => imOrdner(async (dir) => {
  const { lauf } = require('../tools/kundenzertifikat-ausstellen.js'), f = await ausgabestelle(dir);
  await assert.rejects(gangJeWeg(dir, ({ pub, aus, ...rest }) => lauf({ anbieterId: ID, anbieterName: 'Stadtverwaltung Neustadt', anbieterTyp: 'institution/stadt',
    subjektPublicJwkPfad: pub, ausgabeDateiArg: aus, anbieterAngaben: ANGABEN, anbieterPruefung: PRUEFUNG, ...f, ...rest,
    ...(pub.endsWith('b.json') ? { registerPath: aus + '.other', registerNew: true } : {}) })), /the identifier is taken/);
}));

test('[Anbieterkennung·D6·Werkzeug] nothing signed, nothing entered; a second run at the same time is refused', () => imOrdner(async (dir) => {
  const o = { registerPath: path.join(dir, 'stellen.json'), neu: true }, s = await stamm(ID);
  assert.equal(await withOfficeRegister(I, o, s, async () => null), false);
  assert.equal(fs.existsSync(o.registerPath), false);
  await withOfficeRegister(I, o, s, async () => {
    await assert.rejects(withOfficeRegister(I, o, s, async () => () => {}), /Sperrdatei/);
    return () => assert.equal(JSON.parse(fs.readFileSync(o.registerPath, 'utf8')).offices.length, 1, 'the register is written before the certificate');
  });
}));

/* Who gets a certificate is called „Institution“ in German, on the page of the issuer and on the command line. */
test('[Provider-ID] the German texts of the register say „Institution“, on the page and on the command line', async () => {
  const texts = require('../tools/issuer-textsatz-de-modul.json').texte;
  const keys = Object.keys(texts).filter((k) => /officeRegister|officeIdTaken|keyChange|issuerIdMissing/.test(k));
  assert.ok(keys.length >= 7, 'precondition: the texts of the register are there');
  for (const k of keys) assert.doesNotMatch(texts[k], /\bStellen?\b/, k);
  assert.match(texts['issuer:officeRegisterMissing.text'], /Verzeichnis der Institutionen/);
  await assert.rejects(withOfficeRegister(I, {}, {}, async () => null), /Ohne Verzeichnis der Institutionen/);
});
