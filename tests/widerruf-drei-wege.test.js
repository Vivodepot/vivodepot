'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════
   Widerruf einer Herausgabe auf allen drei Wegen (Regel Maschine, PDF, QR; 28.11.2026).
   ───────────────────────────────────────────────────────────────────────────────────────────────────
   Bis heute gab „Widerruf erzeugen“ nur ein PDF aus; der QR darin trug ein Eigenformat. Jetzt führt der Knopf in dieselbe Wahl
   wie jede andere Herausgabe:
     · Datei: ein Einwilligungs-Datensatz im Zustand „widerrufen“, JSON-LD nach dem W3C-DPV-Leitfaden zu ISO/IEC TS 27560:2023
       („Consent Records and Receipts as per ISO/IEC TS 27560:2023 using DPV“, Final Community Group Report 15.02.2026,
       Abschnitte 5, 7.2 und 8: dpv:ConsentRecord, dpv:hasConsentStatus, dpv:ConsentWithdrawn);
     · PDF: der bisherige Beleg, der Datensatz als Anhang und im QR;
     · Link mit QR-Code: als Zweitweg der Datei („Link senden“).
   Empfänger und Zweck sind erfunden.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
const { datenfassungAusPdfLesen } = require('../tools/pdf-anhang-datenfassung-lesen.js');

const PW = 'widerruf-drei-wege-2026!';
const tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));
const LEITFADEN = 'https://w3id.org/dpv/guides/consent-27560';

/* Die Felder, die der Leitfaden für einen widerrufenen Datensatz verlangt (Abschnitt 8, Beispiele 1–3; Abschnitt 7.2, Zeile
   „event state“ → dpv:hasConsentStatus). Gibt die Liste der Verstöße zurück. */
function datensatzVerstoesse(d) {
  const v = [];
  if (!d || d['@type'] !== 'dpv:ConsentRecord') v.push('@type dpv:ConsentRecord');
  if (!d || !d['@context'] || d['@context'].dpv !== 'https://w3id.org/dpv#') v.push('@context dpv');
  if (!d || !d['dct:conformsTo'] || d['dct:conformsTo']['@id'] !== LEITFADEN) v.push('dct:conformsTo Leitfaden');
  if (!d || typeof d['dct:identifier'] !== 'string' || !d['dct:identifier']) v.push('dct:identifier');
  if (!d || !d['dpv:hasDataSubject']) v.push('dpv:hasDataSubject');
  const st = (d && d['dpv:hasConsentStatus']) || [];
  const w = Array.isArray(st) ? st.find((s) => s && s['@type'] === 'dpv:ConsentWithdrawn') : null;
  if (!w) v.push('dpv:ConsentWithdrawn');
  else if (!/^\d{4}-\d{2}-\d{2}T/.test(String(w['dct:date'] || ''))) v.push('Zeitpunkt des Widerrufs');
  return v;
}

async function bereit() {
  const k = ladeMitAusgabe();
  const { V } = k;
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Testerin');
  V.betreteApp();
  const e = V.uebergabeProtokollEintragen({ empfaenger: 'Dr. Beispiel', zweck: 'Behandlung', umfang: 'Kopie Patientenverfügung' });
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return () => {}; };
  V.uebergabeWiderrufHerausgeben(e);
  for (let i = 0; i < 100 && !modale.length; i++) await tick(10);
  return { k, V, e, wahl: modale[modale.length - 1] };
}

test('[Widerruf · drei Wege] die Wahl führt die Datei, „Als PDF“ und „Link senden“; vorher geht nichts hinaus', async () => {
  const { k, V, wahl } = await bereit();
  assert.ok(wahl, 'die Wahl öffnet sich');
  assert.equal(wahl.primaerLabel, V.STRINGS.herunterladenKnopf, 'erster Knopf: die Datei');
  assert.ok(wahl.zweitAktion && wahl.zweitAktion.label === V.STRINGS.antwortPdfKnopf, 'zweiter Knopf: das PDF');
  assert.match(String(wahl.nebenwegHTML || ''), /id="ausgabe-link-senden"/, '„Link senden“ steht daneben');
  assert.equal(k.gefangen.length, 0);
});

test('[Widerruf · Datei] JSON-LD nach dem DPV-Leitfaden: Kennung, Empfänger, Zweck, erteilt und widerrufen; Rot-Beweis', async () => {
  const { k, e, wahl } = await bereit();
  wahl.onPrimaer(() => {});
  assert.equal(await warteAufDateien(k, 1, 6000), 1);
  assert.match(k.gefangen[0].name, /_Widerruf_[0-9a-f]{8}\.jsonld$/);
  const d = JSON.parse((await k.bytes(0)).toString('utf8'));
  assert.deepEqual(datensatzVerstoesse(d), [], 'der Datensatz hält den Leitfaden');
  assert.equal(d['dct:identifier'], e.kennung);
  assert.equal(d['dpv:hasRecipient']['dct:title'], 'Dr. Beispiel');
  assert.equal(d['dpv:hasPurpose']['dct:description'], 'Behandlung');
  assert.ok(d['dpv:hasConsentStatus'].some((s) => s['@type'] === 'dpv:ConsentGiven' && s['dct:date'] === e.zeitpunkt), 'die Erteilung mit ihrem Zeitpunkt');
  // Rot-Beweis: das bisherige Eigenformat und ein Datensatz ohne Widerruf fallen durch.
  assert.ok(datensatzVerstoesse({ typ: 'vivodepot-widerruf', version: 1, kennung: e.kennung }).includes('@type dpv:ConsentRecord'));
  const ohne = JSON.parse(JSON.stringify(d));
  ohne['dpv:hasConsentStatus'] = ohne['dpv:hasConsentStatus'].filter((s) => s['@type'] !== 'dpv:ConsentWithdrawn');
  assert.deepEqual(datensatzVerstoesse(ohne), ['dpv:ConsentWithdrawn']);
});

test('[Widerruf · PDF] das PDF trägt den Datensatz der Datei als Anhang, mit demselben Zeitpunkt', async () => {
  const { k, wahl } = await bereit();
  wahl.zweitAktion.handler(() => {});
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'das PDF wurde ausgegeben');
  wahl.onPrimaer(() => {});
  assert.equal(await warteAufDateien(k, 2, 8000), 2, 'die Datei wurde ausgegeben');
  const pdf = await k.bytes(0), datei = await k.bytes(1);
  assert.match(k.gefangen[0].name, /_Widerruf_[0-9a-f]{8}\.pdf$/);
  assert.equal(pdf.subarray(0, 5).toString('latin1'), '%PDF-');
  assert.deepEqual(JSON.parse(datenfassungAusPdfLesen(pdf)), JSON.parse(datei.toString('utf8')), 'der Anhang ist der Datensatz der Datei');
});

test('[Widerruf · bisheriger Einstieg] uebergabeWiderrufPdfErzeugen gibt wie bisher nur das PDF aus, jetzt mit dem Datensatz', async () => {
  const k = ladeMitAusgabe();
  await k.V.depotAnlegen(PW);
  k.V.betreteApp();
  const e = k.V.uebergabeProtokollEintragen({ empfaenger: 'Dr. Beispiel', zweck: 'Behandlung', umfang: 'Kopie Patientenverfügung' });
  k.V.uebergabeWiderrufPdfErzeugen(e);
  assert.equal(await warteAufDateien(k, 1, 8000), 1);
  assert.match(k.gefangen[0].name, /\.pdf$/);
  assert.deepEqual(datensatzVerstoesse(JSON.parse(datenfassungAusPdfLesen(await k.bytes(0)))), []);
  // Die Angaben bleiben aus derselben Quelle wie bisher.
  assert.equal(k.V.uebergabeWiderrufNutzlast(e).typ, 'vivodepot-widerruf');
});
