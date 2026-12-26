'use strict';
/* ═════════════════════════════════════════════════════════════════
   Erklärung bei Dritten auf allen drei Wegen (Regel Maschine, PDF, QR; 13.12.2026).
   ─────────────────────────────────────────────────────────────────
   Maschine: HL7 FHIR R4 Consent, Fassung 4.0.1 (http://hl7.org/fhir/R4/consent.html).
     · Freigabe   → status active,   provision.type permit
     · Widerspruch → status active,  provision.type deny
     · Widerruf einer Freigabe → status inactive; identifier ist die Kennung der Freigabe, dateTime der Tag des Widerrufs.
     · scope research (Register); patient und performer: die Person (enthaltene Ressource, ohne Namen, wie im PDF);
       organization: die Stelle, gegenüber der erklärt wird; das Register als Empfänger (provision.actor, Rolle IRCP).
     · Invariante ppc-1: policy (Normtext) oder policyRule; ohne Normtext steht die Grundlage als policyRule.text.
       ppc-3: scope research verlangt patient.
   PDF: die Angaben, der Consent als Anhang und im QR. Register, Einrichtung und Daten sind erfunden.
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
const { datenfassungAusPdfLesen } = require('../tools/pdf-anhang-datenfassung-lesen.js');

const PW = 'dritte-ausgabe-pw-2026';
const tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));
const GUT = { art: 'widerspruch', gegenstand: 'Beispielregister Hüfte', ueber: 'Klinikum Beispielstadt', datum: '2026-11-03' };

/* Die Pflichten aus FHIR R4 Consent, die diese Ausgabe trägt. Gibt die Liste der Verstöße zurück. */
function consentVerstoesse(c) {
  const v = [];
  if (!c || c.resourceType !== 'Consent') return ['resourceType Consent'];
  if (!['active', 'inactive'].includes(c.status)) v.push('status');
  const scope = (c.scope && c.scope.coding) || [];
  if (!scope.some((x) => x.system === 'http://terminology.hl7.org/CodeSystem/consentscope' && x.code === 'research')) v.push('scope research');
  if (!Array.isArray(c.category) || !c.category.length) v.push('category');
  if (!(c.policy && c.policy.length) && !(c.policyRule && c.policyRule.text)) v.push('ppc-1');
  const p = c.patient && c.patient.reference;
  if (!p) v.push('ppc-3 patient');
  else if (p.startsWith('#') && !(c.contained || []).some((r) => '#' + r.id === p && r.resourceType === 'Patient')) v.push('patient enthalten');
  if (!Array.isArray(c.organization) || !c.organization[0] || !c.organization[0].display) v.push('organization');
  if (!c.provision || !['permit', 'deny'].includes(c.provision.type)) v.push('provision.type');
  if (!Array.isArray(c.identifier) || !/^urn:uuid:[0-9a-f-]{36}$/.test(String(c.identifier[0] && c.identifier[0].value))) v.push('identifier');
  if (!/^\d{4}-\d{2}-\d{2}/.test(String(c.dateTime || ''))) v.push('dateTime');
  return v;
}

const consentOf = (V, e, opt) => JSON.parse(JSON.stringify(V.declarationRecord(e, opt).content));
async function bereit(opts) {
  const k = ladeMitAusgabe(opts);
  await k.V.depotAnlegen(PW);
  k.V.akteurSelbstErklaeren('Testerin');
  k.V.betreteApp();
  return k;
}
const eintrag = (V, angaben) => { const kn = V.uebergabeErklaerungEintragen(angaben); return V.getData().uebergabeProtokoll.find((x) => x.kennung === kn); };

test('[Erklärung·Consent] Widerspruch deny, Freigabe permit, Widerruf inactive mit der Kennung der Freigabe; Rot-Beweis', async () => {
  const { V } = await bereit();
  const w = consentOf(V, eintrag(V, GUT));
  assert.deepEqual(consentVerstoesse(w), []);
  assert.equal(w.status, 'active');
  assert.equal(w.provision.type, 'deny');
  assert.equal(w.organization[0].display, 'Klinikum Beispielstadt');
  assert.equal(w.dateTime, '2026-11-03');
  assert.ok(JSON.stringify(w.provision).includes('Beispielregister Hüfte'), 'das Register als Empfänger');
  assert.equal(w.contained.find((r) => r.resourceType === 'Patient').name, undefined, 'die Person ohne Namen');

  const eF = eintrag(V, Object.assign({}, GUT, { art: 'freigabe' }));
  const f = consentOf(V, eF);
  assert.deepEqual(consentVerstoesse(f), []);
  assert.equal(f.status, 'active');
  assert.equal(f.provision.type, 'permit');

  const r = consentOf(V, eF, { widerrufAm: '2026-12-13' });
  assert.deepEqual(consentVerstoesse(r), []);
  assert.equal(r.status, 'inactive');
  assert.equal(r.identifier[0].value, 'urn:uuid:' + eF.kennung, 'derselbe Bezeichner wie die Freigabe');
  assert.equal(r.dateTime, '2026-12-13');

  const eR = eintrag(V, Object.assign({}, GUT, { art: 'widerruf' }));
  assert.equal(consentOf(V, eR).status, 'inactive', 'ein nachgetragener Widerruf ist inactive');

  // Ohne Normtext: die Grundlage als policyRule.text (ppc-1).
  const eG = eintrag(V, Object.assign({}, GUT, { grundlage: 'Satzung des Registers' }));
  assert.equal(consentOf(V, eG).policyRule.text, 'Satzung des Registers');
  const kat = V.uebergabeErklaerungGrundlagen()[0];
  const eK = eintrag(V, Object.assign({}, GUT, { grundlage: kat.kennung }));
  assert.ok(consentOf(V, eK).policyRule.text.includes(kat.norm), 'aus dem Katalog: die Norm im Text');

  // Rot-Beweis: ein Consent ohne Grundlage und ohne Person fällt durch.
  const kaputt = JSON.parse(JSON.stringify(w)); delete kaputt.policyRule; delete kaputt.policy; delete kaputt.patient;
  assert.deepEqual(consentVerstoesse(kaputt), ['ppc-1', 'ppc-3 patient']);
});

test('[Erklärung·Modul·Rot-Beweis] without the row, its format or its terms nothing goes out', async () => {
  const { kernelWithSettings } = require('./kernel-with-settings.js');
  const record = async (change) => {
    const V = kernelWithSettings(change);
    await V.depotAnlegen(PW);
    V.akteurSelbstErklaeren('Testerin');
    const e = eintrag(V, GUT);
    return { record: V.declarationRecord(e), out: () => V.uebergabeErklaerungHerausgeben(e) };
  };
  assert.equal((await record(() => {})).record.content.resourceType, 'Consent', 'precondition: with the row there is a record');
  for (const change of [(rows) => { delete rows['third-party-declaration']; }, (rows) => { delete rows['third-party-declaration'].format; }, (rows) => { delete rows['third-party-declaration'].terms; }]) {
    const shut = await record(change);
    assert.equal(shut.record, null);
    assert.equal(await shut.out(), null);
  }
});

async function wahlFuer(k, e, widerruf) {
  const modale = [];
  k.V.ui.modal = (o) => { modale.push(o); return () => {}; };
  k.V.uebergabeErklaerungHerausgeben(e, widerruf ? { widerrufAm: '2026-12-13' } : undefined);
  for (let i = 0; i < 100 && !modale.length; i++) await tick(10);
  return modale[modale.length - 1];
}

test('[Erklärung·drei Wege] Datei, PDF mit demselben Consent als Anhang und im QR; vorher geht nichts hinaus', async () => {
  const qrDaten = [];
  const qrcode = () => ({ addData: (d) => qrDaten.push(d), make() {}, createDataURL: () => 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' });
  const k = await bereit({ qrcode });
  const e = eintrag(k.V, GUT);
  const wahl = await wahlFuer(k, e);
  assert.ok(wahl, 'die Wahl öffnet sich');
  assert.equal(k.gefangen.length, 0);
  assert.ok(wahl.zweitAktion && wahl.zweitAktion.label === k.V.STRINGS.antwortPdfKnopf, 'zweiter Knopf: das PDF');
  assert.match(String(wahl.nebenwegHTML || ''), /id="ausgabe-link-senden"/, '„Link senden“ steht daneben');
  wahl.zweitAktion.handler(() => {});
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'das PDF');
  wahl.onPrimaer(() => {});
  assert.equal(await warteAufDateien(k, 2, 8000), 2, 'die Datei');
  assert.match(k.gefangen[0].name, /_Erklaerung_[0-9a-f]{8}\.pdf$/);
  assert.match(k.gefangen[1].name, /_Erklaerung_[0-9a-f]{8}\.json$/);
  const datei = JSON.parse((await k.bytes(1)).toString('utf8'));
  assert.deepEqual(consentVerstoesse(datei), []);
  assert.equal(datei.provision.type, 'deny');
  const pdf = await k.bytes(0);
  assert.equal(pdf.subarray(0, 5).toString('latin1'), '%PDF-');
  assert.deepEqual(JSON.parse(datenfassungAusPdfLesen(pdf)), datei, 'der Anhang ist der Consent der Datei');
  assert.equal(qrDaten.length, 1, 'ein QR');
  assert.deepEqual(JSON.parse(qrDaten[0]), datei, 'der QR trägt denselben Consent');
});

test('[Erklärung·PDF-Angaben] das PDF trägt Art, Register, Stelle, Datum, Grundlage und Kennung; beim Widerruf den Tag', async () => {
  const { V } = await bereit();
  const e = eintrag(V, Object.assign({}, GUT, { art: 'freigabe', grundlage: 'Satzung des Registers' }));
  const zeilen = V.uebergabeErklaerungPdfZeilen(e);
  const werte = zeilen.map((z) => z[1]);
  for (const w of [V.STRINGS.uebergabeErklaerungArtFreigabe, 'Beispielregister Hüfte', 'Klinikum Beispielstadt', 'Satzung des Registers', e.kennung]) {
    assert.ok(werte.includes(w), 'im PDF: ' + w);
  }
  assert.ok(werte.some((w) => /2026/.test(String(w))), 'das Datum der Erklärung');
  const mitWiderruf = V.uebergabeErklaerungPdfZeilen(e, { widerrufAm: '2026-12-13' });
  assert.equal(mitWiderruf.length, zeilen.length + 1, 'eine Zeile für den Tag des Widerrufs');
  assert.notEqual(V.uebergabeErklaerungPdfTitel(e, { widerrufAm: '2026-12-13' }), V.uebergabeErklaerungPdfTitel(e));
});
