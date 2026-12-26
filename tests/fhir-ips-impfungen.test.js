'use strict';
/* ═════════════════════════════════════════════════════════════════
   IPS-Sektion „Immunizations" (LOINC 11369-6) aus `health.vaccinations` (03.11.2026)
   ─────────────────────────────────────────────────────────────────
   Bis heute ging eine eingetragene Impfung im IPS-Export verloren: fhirIpsBundle las das Feld nicht. Jetzt steht sie als
   EIN Immunization aus dem ganzen Freitext in der Sektion sectionImmunizations von Composition-uv-ips.
   Seit Schema 111 (07.12.2026) ist das Feld eine Liste (vaccine, date, doseNumber): je Zeile ein Immunization, nach der Tabelle
   zuordnung.ressourcen im IPS-Modul; der frühere Freitext ist Zeile 1. Ohne Datum bleibt der Vermerk dataAbsentReason „unknown".

   PFLICHT NACH PROFIL. Gelesen aus hl7.fhir.uv.ips#2.0.0 (StructureDefinition-Immunization-uv-ips.json, differential) und dem
   R4-Basisprofil Immunization: status 1..1, vaccineCode 1..1, patient 1..1 mit patient.reference 1..1, occurrence[x] 1..1 und
   in IPS auf dateTime eingeschränkt. Die Sektion: Composition-uv-ips section:sectionImmunizations 0..1, code 11369-6.
   Weg zum Nachsehen: node -e '…differential.element…' über ~/.fhir/packages/hl7.fhir.uv.ips#2.0.0/package/.
   Ein Datum steht im Freitext nicht sicher; darum trägt occurrenceDateTime dataAbsentReason „unknown" (wie U2-ADR-105).
   Rot-Beweis: eine Kopie des Kerns ohne den Vermerk verletzt die Regel occurrence[x].
   ═════════════════════════════════════════════════════════════════ */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const JETZT = '2026-11-03T12:00:00Z';
const DAR_URL = 'http://hl7.org/fhir/StructureDefinition/data-absent-reason';
const PROFIL = 'http://hl7.org/fhir/uv/ips/StructureDefinition/Immunization-uv-ips';
// Die Überschrift der Sektion ist ein fester Satz des Begleittexts je Exportsprache; sie wird über dieselbe Kennung gelesen wie im Kern.
const SPRACHEN = ladeKern({ zusatzBindungen: ['AB_WERK_BEGLEITTEXT'] }).V.__zusatz.AB_WERK_BEGLEITTEXT.sprachen;
const TEXT = 'Tetanus, Diphtherie, Masern (Impfpass im Schrank)';
const ZEILEN = [{ vaccine: TEXT }];

// Regeln aus dem Profil (s. Kopf). Jede Regel gibt null oder den Verstoß zurück.
const REGELN = [
  ['meta.profile nennt Immunization-uv-ips', (r) => (r.meta && (r.meta.profile || []).includes(PROFIL)) ? null : 'Profil fehlt'],
  ['status 1..1', (r) => r.status === 'completed' ? null : 'status ' + r.status],
  ['vaccineCode 1..1', (r) => (r.vaccineCode && (r.vaccineCode.text || (r.vaccineCode.coding || []).length)) ? null : 'vaccineCode fehlt'],
  ['patient.reference 1..1', (r) => (r.patient && typeof r.patient.reference === 'string' && r.patient.reference) ? null : 'patient fehlt'],
  ['occurrence[x] 1..1, nur dateTime', (r) => {
    const andere = Object.keys(r).filter((k) => /^_?occurrence/.test(k) && !/^_?occurrenceDateTime$/.test(k));
    if (andere.length) return 'occurrence als ' + andere.join(',');
    if (typeof r.occurrenceDateTime === 'string') return null;
    const ext = r._occurrenceDateTime && (r._occurrenceDateTime.extension || [])[0];
    return (ext && ext.url === DAR_URL && ext.valueCode === 'unknown') ? null : 'occurrence[x] fehlt';
  }],
];
function verstoesse(r) {
  return REGELN.map(([name, f]) => { const v = f(r); return v ? name + ': ' + v : null; }).filter(Boolean);
}

async function export_(V, { text = ZEILEN, sensibel = true, sprache } = {}) {
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('T');
  V.sektorFeldSetzen('identity', 'givenName', 'Maria');
  V.sektorFeldSetzen('identity', 'familyName', 'Mustermann');
  // Seit Schema 111 ist das Feld eine Liste: geschrieben wird je Zeile über den Listen-Weg (U2-ADR-104), nie über den Skalar-Setter.
  for (const z of (text || [])) V.listenEintragHinzufuegen('health', 'vaccinations', z);
  const bundle = V.fhirIpsBundle(JETZT, { sensibel, sprache });
  const res = bundle.entry.map((e) => e.resource);
  const komposition = res.find((r) => r.resourceType === 'Composition');
  const sektion = (komposition.section || []).find((s) => s.code.coding[0].code === '11369-6');
  const voll = (ref) => bundle.entry.find((e) => e.fullUrl === ref).resource;
  return { res, sektion, voll, imm: res.filter((r) => r.resourceType === 'Immunization') };
}

test('[IPS·Impfungen] die Impfung steht als EIN Immunization in der Sektion 11369-6, nach den Regeln des Profils', async () => {
  const { V } = ladeKern();
  const { sektion, imm, voll } = await export_(V);
  assert.ok(sektion, 'Sektion 11369-6 fehlt');
  assert.equal(sektion.code.coding[0].system, 'http://loinc.org');
  assert.equal(imm.length, 1, 'ein Eintrag je Zeile; der Text der Zeile wird nicht gesplittet');
  assert.deepEqual(sektion.entry.map((e) => voll(e.reference)), imm, 'die Sektion verweist auf genau dieses Immunization');
  assert.equal(imm[0].vaccineCode.text, TEXT, 'der Freitext bleibt unverändert');
  assert.deepEqual(verstoesse(imm[0]), []);
  assert.ok(!('occurrenceDateTime' in imm[0]), 'kein aus dem Text geratenes Datum');
});

test('[IPS·Impfungen·leer] ohne Eintrag keine Sektion und kein Immunization', async () => {
  const { V } = ladeKern();
  const { sektion, imm } = await export_(V, { text: [] });
  assert.equal(sektion, undefined);
  assert.equal(imm.length, 0);
});

test('[IPS·Impfungen·zurückgehalten] ohne Freigabe der sensiblen Felder geht die Impfung nicht hinaus', async () => {
  const { V } = ladeKern();
  const { sektion, imm } = await export_(V, { sensibel: false });
  assert.equal(sektion, undefined);
  assert.equal(imm.length, 0);
});

test('[IPS·Impfungen·Sprache] der Sektionstext steht in der Exportsprache', async () => {
  const { V } = ladeKern();
  const de = await export_(V, { sprache: 'de' });
  assert.ok(de.sektion.text.div.includes(SPRACHEN.de.texte.sektionImpfungen), de.sektion.text.div);
  const { V: V2 } = ladeKern();
  const en = await export_(V2, {});
  assert.ok(en.sektion.text.div.includes(SPRACHEN.en.texte.sektionImpfungen), en.sektion.text.div);
  assert.notEqual(SPRACHEN.de.texte.sektionImpfungen, SPRACHEN.en.texte.sektionImpfungen, 'die zwei Exportsprachen tragen verschiedene Überschriften');
});

test('[IPS·Impfungen·Rot-Beweis] ohne den Vermerk zum Datum verletzt das Immunization die Regel occurrence[x]', async () => {
  const kern = require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html'));   // mit dem Schreiber formats/fhir-ips.js
  const zeile = "if (u && u.fehlt && u.schreiben) { if (u.konzept) setAt(resource, u.schreiben, fhir.absent()); else resource['_' + u.schreiben] = fhir.absent(); }";
  assert.equal(kern.split(zeile).length, 2, 'Vorbedingung: der Vermerk steht genau einmal im Schreiber');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ips-impf-'));
  try {
    const datei = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(datei, kern.replace(zeile, ''));
    const { V } = ladeKern({ htmlPfad: datei, backen: true });
    const { imm } = await export_(V);
    assert.equal(imm.length, 1);
    assert.deepEqual(verstoesse(imm[0]), ['occurrence[x] 1..1, nur dateTime: occurrence[x] fehlt']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* Herkunft (Gegenlesung 30.11.2026, MITTEL): eine eingelesene Impfung trägt die Stelle, nicht die Person. Das Immunization
   hängt mit seiner feldId `vaccinations` an der Herkunft des Felds (wie Allergie, Medikation, Diagnose); ohne sie fiele es auf die
   zusammenstellende Person zurück. */
function herkunftFunde(bundle, quelle) {
  const res = bundle.entry.map((e) => e.resource);
  const pat = bundle.entry.find((e) => e.resource.resourceType === 'Patient').fullUrl;
  const imm = bundle.entry.find((e) => e.resource.resourceType === 'Immunization');
  if (!imm) return ['kein Immunization'];
  const auf = res.filter((r) => r.resourceType === 'Provenance' && r.target.some((t) => t.reference === imm.fullUrl));
  const funde = [];
  if (auf.some((p) => p.agent.some((a) => a.type.coding[0].code === 'author' && a.who.reference === pat))) funde.push('Person als author');
  if (!auf.some((p) => p.agent.some((a) => a.type.coding[0].code === 'author' && a.who.display === quelle))) funde.push('Stelle fehlt als author');
  return funde;
}
async function eingelesen(V) {
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('T');
  for (const z of ZEILEN) V.listenEintragHinzufuegen('health', 'vaccinations', z, { eingabeArt: 'import', quelle: 'Praxis Beispielweg' });
  return JSON.parse(JSON.stringify(V.fhirIpsBundle(JETZT, { sensibel: true })));
}

test('[IPS·Impfungen·Herkunft] eine eingelesene Impfung trägt die Stelle als author, nicht die Person', async () => {
  const { V } = ladeKern();
  assert.deepEqual(herkunftFunde(await eingelesen(V), 'Praxis Beispielweg'), []);
});

test('[IPS·Impfungen·Herkunft·Rot-Beweis] ohne die feldId fällt die eingelesene Impfung auf die Person zurück', async () => {
  const kern = require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html'));   // mit dem Schreiber formats/fhir-ips.js
  const stelle = "b.place(resource, held.origin)";
  assert.equal(kern.split(stelle).length, 2, 'Vorbedingung: die Herkunft steht an der einen Ausgabestelle der Tabelle');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ips-impf-herk-'));
  try {
    const datei = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(datei, kern.split(stelle).join('b.place(resource)'));
    const { V } = ladeKern({ htmlPfad: datei, backen: true });
    assert.notDeepEqual(herkunftFunde(await eingelesen(V), 'Praxis Beispielweg'), []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* ── Proben-Deklaration (U2-ADR-099) ─────────────────────────────────────── */
module.exports = {
  PROBEN: [
    { fuer: '[IPS·Impfungen] die Impfung steht als EIN Immunization in der Sektion 11369-6, nach den Regeln des Profils', diskriminante: verstoesse },
  ],
};
