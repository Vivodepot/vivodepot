'use strict';
/* The reader calls a field or a document checked only when the signature covers it (finding LESE-APP-MARKE-SIGNIERT-FALSCH, 27.12.2026). Before, the
   mark followed `feldIds`, a list that the file writes about itself, one mark stood for a whole section, and a module got its mark by its identifier
   alone. Keys are made in the test, all details are invented. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeLesen, webcrypto } = require('./load-lesen.js');
const { leseGefertigtLesen } = require('../tools/lib/lese-fertigen.js');

const HTML = leseGefertigtLesen(null, { pflicht: true });

const NOW = '2026-08-20T12:00:00Z', AREA = 'health';
const COPY = (x) => JSON.parse(JSON.stringify(x));
const pair = async () => {
  const k = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  return { pub: await webcrypto.subtle.exportKey('jwk', k.publicKey), priv: await webcrypto.subtle.exportKey('jwk', k.privateKey) };
};
/* The signed template: a text, a choice, a yes or no, a list with two columns and a link. */
const FIELDS = [
  { feldname: 'Feld A', feldtyp: 'text', bereich: AREA, gruppe: 'Zusatz' },
  { feldname: 'Wahl', feldtyp: 'auswahl', bereich: AREA, gruppe: 'Zusatz', codeWerte: [{ code: 'x', anzeige: 'Erstes' }, { code: 'y', anzeige: 'Zweites' }] },
  { feldname: { de: 'Frage', en: 'Question' }, feldtyp: 'jaNein', bereich: AREA, gruppe: 'Zusatz' },
  { feldname: 'Liste', feldtyp: 'liste', bereich: AREA, gruppe: 'Zusatz', unterFelder: [{ feldname: 'Spalte', feldtyp: 'text' }, { feldname: 'Tag', feldtyp: 'datum' }] },
  { feldname: 'Seite', feldtyp: 'verweis', bereich: AREA, gruppe: 'Zusatz', ziel: 'https://beispiel.example/a' },
];
const DEFINITIONS = [
  { feldId: 'tpl_a', sektorId: AREA, typ: 'text', label: 'Feld A', abschnitt: 'Zusatz' },
  { feldId: 'tpl_wahl', sektorId: AREA, typ: 'auswahl', label: 'Wahl', abschnitt: 'Zusatz', optionen: [{ wert: 'x', label: 'Erstes' }, { wert: 'y', label: 'Zweites' }] },
  { feldId: 'tpl_frage', sektorId: AREA, typ: 'auswahl', label: 'Frage', abschnitt: 'Zusatz', optionen: [{ wert: 'ja', label: 'ja' }, { wert: 'nein', label: 'nein' }] },
  { feldId: 'tpl_liste', sektorId: AREA, typ: 'liste', label: 'Liste', abschnitt: 'Zusatz', unterFelder: [{ id: 'tpl_spalte', label: 'Spalte', typ: 'text' }, { id: 'tpl_tag', label: 'Tag', typ: 'datum' }] },
  { feldId: 'tpl_seite', sektorId: AREA, typ: 'verweis', label: 'Seite', abschnitt: 'Zusatz', ziel: 'https://beispiel.example/a' },
];
async function office(until, html = HTML) {
  const { V } = ladeLesen({ html }), anchor = await pair(), keys = await pair();
  const certificate = { '@context': ['https://www.w3.org/ns/credentials/v2'], type: ['VerifiableCredential', 'VivodepotProviderCredential'], issuer: 'did:web:probe.example',
    issuanceDate: '2025-01-01T00:00:00Z', expirationDate: until || '2099-01-01T00:00:00Z', credentialSubject: { anbieterId: 'probe/a', anbieterName: 'Anbieter A', publicKeyJwk: keys.pub } };
  const providerCredentialJws = await V._signJWS(certificate, await V._jwsImportSignKey(anchor.priv), {});
  const sign = async (payload) => V._signJWS(payload, await V._jwsImportSignKey(keys.priv), {});
  return { V, opts: { jetzt: NOW, ankerJwk: anchor.pub, widerrufsListe: [] }, template: async (fields) => ({ providerCredentialJws, templateJws: await sign({ felder: fields || FIELDS }) }),
    module: async (content) => ({ providerCredentialJws, modulSignaturJws: await sign(content) }) };
}
const depot = (definitions, templates) => ({ schemaVersion: 83, menschen: [], mappe: [], urheberschaft: {}, textsprache: 'de',
  sektoren: { [AREA]: Object.fromEntries(definitions.map((d) => [d.feldId, d.typ === 'liste' ? [{ id: 'z', tpl_spalte: 'WERT' }] : 'WERT-' + d.feldId])) },
  feldDefinitionen: definitions, importierteVorlagen: templates });
const states = (card, definitions) => definitions.map((d) => card[d.feldId] && card[d.feldId].zustand);

test('[Reader·Mark] what the template signs is checked: every kind of field, valid and after the certificate has ended', async () => {
  for (const [until, wanted] of [[null, 'gueltig'], ['2026-01-01T00:00:00Z', 'abgelaufen']]) {
    const o = await office(until), d = depot(DEFINITIONS, [{ id: 'v1', feldIds: DEFINITIONS.map((x) => x.feldId), beleg: await o.template() }]);
    assert.deepEqual(states(await o.V.vorlagenPruefstandBerechnen(d, o.opts), DEFINITIONS), DEFINITIONS.map(() => wanted));
  }
});

test('[Reader·Mark] what the signature does not cover is „not checkable“: an invented field, and each part of a definition that was changed', async () => {
  const o = await office(), beleg = await o.template();
  const changed = [
    { ...DEFINITIONS[0], feldId: 'tpl_neu', label: 'Erfunden' }, { ...DEFINITIONS[0], label: 'Feld B' }, { ...DEFINITIONS[0], typ: 'datum' }, { ...DEFINITIONS[0], abschnitt: 'Vom Gericht bestätigt' },
    { ...DEFINITIONS[0], sektorId: 'identity' }, { ...DEFINITIONS[1], optionen: [{ wert: 'x', label: 'Zweites' }, { wert: 'y', label: 'Erstes' }] },
    { ...DEFINITIONS[3], unterFelder: [DEFINITIONS[3].unterFelder[0], { id: 'tpl_tag', label: 'Anderer Tag', typ: 'datum' }] },
    { ...DEFINITIONS[3], unterFelder: DEFINITIONS[3].unterFelder.slice(0, 1) }, { ...DEFINITIONS[4], ziel: 'https://andere.example/' },
  ];
  for (const def of changed) {
    const card = await o.V.vorlagenPruefstandBerechnen(depot([def], [{ id: 'v1', feldIds: [def.feldId], beleg }]), o.opts);
    assert.deepEqual([card[def.feldId].zustand, card[def.feldId].anbieter], ['nicht-pruefbar', null], JSON.stringify(def));
  }
  // One identifier, two definitions: the mark would stand for both.
  const twice = [DEFINITIONS[0], { ...DEFINITIONS[0], sektorId: 'identity', label: 'Erfunden' }];
  assert.equal((await o.V.vorlagenPruefstandBerechnen(depot(twice, [{ id: 'v1', feldIds: ['tpl_a'], beleg }]), o.opts)).tpl_a.zustand, 'nicht-pruefbar');
  // A second entry that only names the field takes nothing from the template that signs it, in either order.
  const other = { id: 'v2', feldIds: ['tpl_a'], beleg: await o.template([{ feldname: 'Etwas anderes', feldtyp: 'text', bereich: AREA }]) }, own = { id: 'v1', feldIds: ['tpl_a'], beleg };
  for (const list of [[own, other], [other, own]]) assert.equal((await o.V.vorlagenPruefstandBerechnen(depot([DEFINITIONS[0]], list), o.opts)).tpl_a.zustand, 'gueltig');
});

test('[Reader·Mark·Section] each field stands under its own mark, also when several templates use one section title', async () => {
  const o = await office(), beleg = await o.template(), [a, b] = [DEFINITIONS[0], { ...DEFINITIONS[0], feldId: 'tpl_b', label: 'Feld B' }];
  const broken = { providerCredentialJws: beleg.providerCredentialJws, templateJws: beleg.templateJws.slice(0, -6) + 'AAAAAA' };
  const { V } = o;
  const show = async (templates) => {
    const d = depot([a, b], templates);
    V.setData(d);
    V._vorlagenStandSetzen(await V.vorlagenPruefstandBerechnen(d, o.opts));
    return [...V.sektorHTML(AREA).matchAll(/sektion-titel">Zusatz<[\s\S]*?(?=<div class="sektion">|$)/g)].map((m) => [(/vorlage-marke--([a-z-]+)/.exec(m[0]) || [])[1] || '',
      ...['WERT-tpl_a', 'WERT-tpl_b'].filter((w) => m[0].includes(w))]);
  };
  const own = { id: 'v1', feldIds: ['tpl_a'], beleg };
  assert.deepEqual(await show([own, { id: 'v2', feldIds: ['tpl_b'], beleg: broken }]), [['gueltig', 'WERT-tpl_a'], ['ungueltig', 'WERT-tpl_b']]);
  assert.deepEqual(await show([own]), [['gueltig', 'WERT-tpl_a'], ['', 'WERT-tpl_b']], 'a field that no template names has no mark, and stands under none');
  assert.deepEqual(await show([{ id: 'v1', feldIds: ['tpl_a', 'tpl_b'], beleg }]), [['gueltig', 'WERT-tpl_a'], ['nicht-pruefbar', 'WERT-tpl_b']]);
  assert.deepEqual(await show([]), [['', 'WERT-tpl_a', 'WERT-tpl_b']], 'without a template one section, as before');
});

const MODULE = { modulTyp: 'logikModul', id: 'probe-modul', titel: 'Probe', sektor: AREA, herkunft: 'probe/a', datenSchema: { x: { typ: 'feld', sektor: 'identity', feld: 'maritalStatus' } },
  abschnitte: [{ titel: 'Abschnitt', bloecke: [{ typ: 'frageAntwortOderLuecke', feldId: 'x', frage: 'Frage?', luecke: 'leer' }] }], dokAusgabe: { h1: 'Dokument' } };
test('[Reader·Mark·Module] a document is checked only with the content that is signed; another entry with the same identifier gets no mark of it', async () => {
  const o = await office(), { V } = o, beleg = await o.module(MODULE);
  const forged = { ...COPY(MODULE), dokAusgabe: { h1: 'Gefälscht' } };
  const mark = async (entry, shown) => {
    V._logikModulStandSetzen(await V.logikModulPruefstandBerechnen({ logikModule: [entry] }, o.opts));
    return (/logikmodul-marke--([a-z-]+)/.exec(V.logikModulMarkeHTML(shown || entry)) || [])[1] || '';
  };
  const own = { ...COPY(MODULE), ungeprueft: false, beleg };
  assert.equal(await mark(own), 'gueltig');
  assert.equal(await mark({ ...forged, beleg }), 'nicht-pruefbar');
  assert.equal(await mark(own, forged), 'nicht-pruefbar');
  assert.equal(await mark(own, { ...forged, beleg }), 'nicht-pruefbar');
});

test('[Reader·Mark·Red proof] with the list that the file writes about itself, an invented field is marked as checked', async () => {
  const rule = 'const covered = !template || definitions.every((d) => !d || d.feldId !== fid || _definitionIsSigned(template, d));';
  assert.equal(HTML.split(rule).length, 2, 'the rule stands in the reading app exactly once');
  const o = await office(null, HTML.replace(rule, 'const covered = true;')), def = { ...DEFINITIONS[0], feldId: 'tpl_neu', label: 'Erfunden' };
  assert.deepEqual(states(await o.V.vorlagenPruefstandBerechnen(depot([def], [{ id: 'v1', feldIds: ['tpl_neu'], beleg: await o.template() }]), o.opts), [def]), ['gueltig']);
});
