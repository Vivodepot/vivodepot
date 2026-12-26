'use strict';
/* anlass-vertretung-wahl.test.js — Der Anlass-Weg trägt die Wahl der vertretenden Person (U2-ADR-079, Entscheid 03.12.2026).
   ─────────────────────────────────────────────────────────────────
   Anlass: Aus einem Sub-Depot ging ein Anlass (Arzttermin, Ausgabe FHIR IPS) ohne die Entscheidung der vertretenden Person hinaus.
   flowAnlassExport gab `anker` nicht an fhirIpsBundle weiter (keine RelatedPerson, keine Grundlage), und der Datensatz des Anlasses
   nannte die vertretende Person in `vertretung.handelnd` immer mit Namen, auch wenn sie „ohne meinen Namen“ gewählt hätte.
   Geprüft im Sub-Kontext, über denselben Aufruf mit `optionen.anker`, den der Dialog liefert:
     · mit Namen → das Bündel trägt eine RelatedPerson mit Namen, Beziehung und Grundlage; der Datensatz nennt die Person;
     · ohne Namen → die RelatedPerson trägt keinen Namen, aber Beziehung „OTH“ und Grundlage; der Datensatz nennt niemanden;
     · ohne `anker` (keine Antwort) → keine RelatedPerson, der Datensatz nennt niemanden (Befund VERTRETUNGSNAME-OHNE-FRAGE, 22.12.2026).
   Der Dialog selbst (dass er im Anlass-Weg steht) prüft die Browser-Probe des Anlass-Wegs.
   Rot-Beweis: auf dem Stand ohne den Bau (c5bc9c4ad) fehlt die RelatedPerson und `handelnd` trägt den Namen trotz „ohne“. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
const { createIdbMock } = require('./idb-mock.js');

const HOSTED = { protocol: 'https:', href: 'https://vivodepot.example/app' };
const PW = 'anker-passwort-anlass-2026';
const SUB_PW = 'sub-passwort-anlass-2026';
const HANDELND = 'Verwalterin Beispiel';
const ROLLE_VORSORGE = 'DPOWATT';   // VERTRETUNG_ROLECODES.vorsorge

async function imSubDepot() {
  const k = ladeMitAusgabe({ indexedDB: createIdbMock(), location: HOSTED });
  const V = k.V;
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren(HANDELND);
  const e = await V.subDepotAnlegen({ bezeichnung: 'Depot Lena', inhaberin: 'Lena', verwaltungsTyp: 'verwaltet' }, SUB_PW);
  await V.subDepotVertrauenOeffnen(e.depotUUID, SUB_PW);
  V.subKontextBetreten(e.depotUUID);
  assert.equal(V.imSubKontext(), true, 'Vorbedingung: Sub-Kontext aktiv');
  V.situationFeldSetzen('arzt', 'arzt_anliegen', 'Kontrolle');
  return k;
}

async function buendel(k, optionen) {
  k.gefangen.length = 0;
  k.V.flowAnlassExport('arzt', optionen);
  await warteAufDateien(k, 2, 6000);
  const i = k.gefangen.findIndex((g) => /\.json$/.test(g.name));
  assert.ok(i >= 0, 'Vorbedingung: die Datei des Anlasses ging hinaus: ' + k.gefangen.map((g) => g.name).join(', '));
  return JSON.parse((await k.bytes(i)).toString('utf8'));
}
const relatedPersons = (b) => (b.entry || []).map((e) => e && e.resource).filter((r) => r && r.resourceType === 'RelatedPerson');
const codes = (rp) => (rp.relationship || []).flatMap((r) => (r.coding || []).map((c) => c.code));

test('[Anlass·Vertretung] mit Namen: RelatedPerson mit Namen, Beziehung und Grundlage; der Datensatz nennt die Person', async () => {
  const k = await imSubDepot();
  const anker = { name: HANDELND, beziehungCode: 'CHILD', grundlage: 'vorsorge' };
  const b = await buendel(k, { anker });
  const rps = relatedPersons(b);
  assert.equal(rps.length, 1, 'genau eine RelatedPerson im Bündel des Anlasses');
  assert.equal(rps[0].name && rps[0].name[0] && rps[0].name[0].text, HANDELND);
  assert.ok(codes(rps[0]).includes('CHILD'), 'Beziehung aus der Wahl');
  assert.ok(codes(rps[0]).includes(ROLLE_VORSORGE), 'Grundlage als zweite Rolle');
  assert.equal(k.V.anlassAusgaben('arzt', { anker }).datensatz.vertretung.handelnd, HANDELND);
});

test('[Anlass·Vertretung] ohne Namen: RelatedPerson ohne Namen, mit Grundlage; der Datensatz nennt niemanden', async () => {
  const k = await imSubDepot();
  const anker = { beziehungCode: 'OTH', grundlage: 'vorsorge' };
  const b = await buendel(k, { anker });
  const rps = relatedPersons(b);
  assert.equal(rps.length, 1, 'genau eine RelatedPerson im Bündel des Anlasses');
  assert.equal(rps[0].name, undefined, 'kein Name, wenn die vertretende Person ohne Namen erscheinen will');
  assert.ok(codes(rps[0]).includes('OTH'));
  assert.ok(codes(rps[0]).includes(ROLLE_VORSORGE), 'die Grundlage geht auch ohne Namen mit (sie beschreibt das Recht)');
  assert.ok(!JSON.stringify(b).includes(HANDELND), 'der Name steht nirgends im Bündel');
  const v = k.V.anlassAusgaben('arzt', { anker }).datensatz.vertretung;
  assert.equal(v.handelnd, '', 'der Datensatz nennt die vertretende Person nicht');
  assert.ok(v.fuer, 'für wen gehandelt wird, bleibt gesagt');
});

test('[Anlass·Vertretung] ohne Wahl (Aufruf mit Optionen ohne anker): keine RelatedPerson, kein Name', async () => {
  const k = await imSubDepot();
  const b = await buendel(k, {});
  assert.equal(relatedPersons(b).length, 0, 'ohne Wahl keine RelatedPerson');
  assert.equal(k.V.anlassAusgaben('arzt', {}).datensatz.vertretung.handelnd, '');
});

test('[Anlass·Vertretung] PDF-Fuß: ohne Namen nennt der Fuß des Anlass-PDF die vertretende Person nicht, mit Namen schon (AN-16)', async () => {
  const k = await imSubDepot();
  const V = k.V;
  const ohne = V.pdfFussText(V.anlassPdfMeta(V.anlassAusgaben('arzt', { anker: { beziehungCode: 'OTH', grundlage: 'vorsorge' } }).datensatz));
  assert.ok(!ohne.includes(HANDELND), 'kein Name im Fuß: ' + ohne);
  const mit = V.pdfFussText(V.anlassPdfMeta(V.anlassAusgaben('arzt', { anker: { name: HANDELND, beziehungCode: 'CHILD' } }).datensatz));
  assert.ok(mit.includes(HANDELND), 'Name im Fuß: ' + mit);
});

test('[Zusammenstellung·Vertretung] aus dem Sub-Depot fragt das Herausgeben zuerst, wie die vertretende Person erscheint', async () => {
  const k = await imSubDepot();
  const V = k.V;
  const titel = [];
  const echt = V.ui.modal;
  V.ui.modal = (opt) => { titel.push(opt.titel); return () => {}; };
  try { V.flowZusammenstellungHerausgeben(['identity.givenName'], 'Auswahl'); } finally { V.ui.modal = echt; }
  assert.equal(titel[0], V.STRINGS.delExportTitel, titel.join(' | '));
  const ds = V.zusammenstellungDatensatz(['identity.givenName'], { id: 'zusammenstellung', titel: 'Auswahl' }, { anker: { beziehungCode: 'OTH', grundlage: 'vorsorge' } });
  assert.equal(ds.vertretung.handelnd, '');
  assert.ok(!V.pdfFussText(V.anlassPdfMeta(ds)).includes(HANDELND), 'kein Name im Fuß');
});
