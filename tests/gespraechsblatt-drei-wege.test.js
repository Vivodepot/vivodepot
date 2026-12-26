'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════
   Gesprächsblatt auf allen drei Wegen (Regel Maschine, PDF, QR; 27.11.2026).
   ───────────────────────────────────────────────────────────────────────────────────────────────────
   Bis heute ließ sich das Blatt für ein Gespräch nur im Browser drucken. Jetzt hat das Blatt neben „Drucken“ den Knopf
   „Herausgeben“, und der führt in dieselbe Wahl wie jede andere Herausgabe:
     · Datei: ein FHIR R4 Questionnaire (4.0.1): offene Fragen als Text-Items, die Angaben schreibgeschützt mit Anfangswert;
     · PDF: dasselbe Modell; erster Anhang ist mit Angaben die QuestionnaireResponse dazu (Befund B2), ohne Angaben der Questionnaire;
     · Link mit QR-Code: als Zweitweg der Datei („Link senden“).
   Dieselbe Sensibel-Regel wie das gedruckte Blatt: ohne Freigabe steht die IBAN weder in der Datei noch im PDF.
   Die Personen, Stellen und Nummern sind erfunden.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');
const { datenfassungAusPdfLesen } = require('../tools/pdf-anhang-datenfassung-lesen.js');

const PW = 'gespraechsblatt-drei-wege-2026!';
const IBAN = 'DE89 3704 0044 0532 0130 00';
const ohneLeer = (s) => String(s).replace(/\s+/g, '');

/* Die Regeln des FHIR R4 Questionnaire (4.0.1), die diese Ausgabe berührt, aus der Spezifikation abgeschrieben
   (hl7.org/fhir/R4/questionnaire.html, Elemente und Invarianten que-1, que-2, que-6, que-8, que-9; Wertemenge item-type):
   erlaubte Elemente auf beiden Ebenen, Typen, Pflichtangaben. Gemessen wurde die Datei zusätzlich einmal mit dem HL7-Validator
   (validator_cli 6.9.12, -version 4.0.1); das Ergebnis steht im Bericht, nicht hier. */
const R4_OBEN = new Set(['resourceType', 'id', 'meta', 'implicitRules', 'language', 'text', 'contained', 'extension', 'modifierExtension', 'url',
  'identifier', 'version', 'name', 'title', 'derivedFrom', 'status', 'experimental', 'subjectType', 'date', 'publisher', 'contact', 'description',
  'useContext', 'jurisdiction', 'purpose', 'copyright', 'approvalDate', 'lastReviewDate', 'effectivePeriod', 'code', 'item']);
const R4_ITEM = new Set(['id', 'extension', 'modifierExtension', 'linkId', 'definition', 'code', 'prefix', 'text', 'type', 'enableWhen',
  'enableBehavior', 'required', 'repeats', 'readOnly', 'maxLength', 'answerValueSet', 'answerOption', 'initial', 'item']);
const R4_TYPEN = new Set(['group', 'display', 'boolean', 'decimal', 'integer', 'date', 'dateTime', 'time', 'string', 'text', 'url', 'choice',
  'open-choice', 'attachment', 'reference', 'quantity']);
function r4Verstoesse(q) {
  const v = [];
  if (q.resourceType !== 'Questionnaire') v.push('resourceType');
  if (!['draft', 'active', 'retired', 'unknown'].includes(q.status)) v.push('status 1..1');
  if (q.date !== undefined && !/^\d{4}(-\d{2}(-\d{2})?)?$/.test(q.date)) v.push('date');
  for (const k of Object.keys(q)) if (!R4_OBEN.has(k)) v.push('unbekanntes Element ' + k);
  const ids = new Set();
  const gehe = (items) => (items || []).forEach((i) => {
    for (const k of Object.keys(i)) if (!R4_ITEM.has(k)) v.push(i.linkId + ': unbekanntes Element ' + k);
    if (typeof i.linkId !== 'string' || !i.linkId) v.push('linkId 1..1');
    if (ids.has(i.linkId)) v.push('que-2: linkId doppelt ' + i.linkId); ids.add(i.linkId);
    if (!R4_TYPEN.has(i.type)) v.push(i.linkId + ': type ' + i.type);
    if (i.type === 'group' && !(Array.isArray(i.item) && i.item.length)) v.push('que-1: leere Gruppe ' + i.linkId);
    if (i.type === 'display' && i.item) v.push('que-1: Anzeige mit Kindern ' + i.linkId);
    if (i.type === 'display' && (i.required !== undefined || i.repeats !== undefined)) v.push('que-6 ' + i.linkId);
    if ((i.type === 'group' || i.type === 'display') && i.initial) v.push('que-8 ' + i.linkId);
    if (i.type === 'display' && i.readOnly !== undefined) v.push('que-9 ' + i.linkId);
    if (i.readOnly !== undefined && typeof i.readOnly !== 'boolean') v.push(i.linkId + ': readOnly');
    (i.initial || []).forEach((w) => { if (i.type === 'string' && typeof w.valueString !== 'string') v.push(i.linkId + ': initial.valueString'); });
    gehe(i.item);
  });
  gehe(q.item);
  return v;
}

async function blattBereit(optionen) {
  const k = ladeMitAusgabe();
  const { V } = k;
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Testerin');
  const bank = V.institutionHinzufuegen({ name: 'Beispielbank Nord', art: 'bank' });
  V.listenEintragHinzufuegen('finance', 'accounts', { institution: { ref: bank, override: '' }, accountType: 'Girokonto', iban: IBAN });
  const konto = V.getData().sektoren.finance.accounts[0].id;
  V.frageAnlegen({ ziel: { bereich: 'finance', feld: 'accounts', eintragId: konto },
    frage: 'Fallen neue Gebühren an?', an: { ref: bank }, gestellt: '2026-11-08' });
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return () => {}; };
  const m = V.questionSheetModel({ ref: bank }, null, optionen);
  V.questionSheetHandOut(m, null);
  return { k, V, m, wahl: modale[modale.length - 1] };
}

test('[Gesprächsblatt · drei Wege] die Wahl führt Datei, „Als PDF“ und „Link senden“', async () => {
  const { V, wahl } = await blattBereit();
  assert.ok(wahl, 'die Wahl öffnet sich');
  assert.equal(wahl.primaerLabel, V.STRINGS.herunterladenKnopf, 'erster Knopf: die Datei');
  assert.ok(wahl.zweitAktion && wahl.zweitAktion.label === V.STRINGS.antwortPdfKnopf, 'zweiter Knopf: das PDF');
  assert.match(String(wahl.nebenwegHTML || ''), /id="ausgabe-link-senden"/, '„Link senden“ (Link mit QR-Code) steht daneben');
  assert.match(wahl.koerperHTML, /_Gespraechsblatt\.json/, 'die Wahl nennt die Datei');
});

test('[Gesprächsblatt · Datei] ein FHIR R4 Questionnaire mit den offenen Fragen und den Angaben, ohne leere Gruppe, ohne IBAN', async () => {
  const { k, wahl } = await blattBereit();
  wahl.onPrimaer(() => {});
  assert.equal(await warteAufDateien(k, 1, 6000), 1, 'die Datei wurde ausgegeben');
  assert.match(k.gefangen[0].name, /_Gespraechsblatt\.json$/);
  const roh = (await k.bytes(0)).toString('utf8');
  const q = JSON.parse(roh);
  assert.equal(q.resourceType, 'Questionnaire');
  assert.equal(q.status, 'active');
  assert.match(q.date, /^\d{4}-\d{2}-\d{2}$/);
  const fragen = q.item.find((i) => i.linkId === 'fragen');
  assert.ok(fragen && fragen.type === 'group', 'eine Gruppe der Fragen');
  assert.equal(fragen.item[0].type, 'text');
  assert.equal(fragen.item[0].text, 'Fallen neue Gebühren an?');
  assert.match(fragen.item[0].item[0].text, /Girokonto/, 'wovon die Frage handelt, steht als Anzeige darunter');
  const alle = (items) => (items || []).flatMap((i) => [i, ...alle(i.item)]);
  for (const i of alle(q.item)) {
    if (i.type === 'group') assert.ok(Array.isArray(i.item) && i.item.length, 'que-1: keine leere Gruppe (' + i.linkId + ')');
    if (i.type === 'display') assert.ok(!i.item, 'que-1: ein Anzeige-Item hat keine Kinder (' + i.linkId + ')');
  }
  assert.ok(!ohneLeer(roh).includes(ohneLeer(IBAN)), 'ohne Freigabe keine IBAN in der Datei');
  assert.deepEqual(r4Verstoesse(q), [], 'die Datei hält die Regeln des R4 Questionnaire');
});

test('[Gesprächsblatt · R4] die Angaben stehen schreibgeschützt mit Anfangswert; Rot-Beweis gegen drei Verstöße', async () => {
  const { k, V, wahl } = await blattBereit();
  wahl.onPrimaer(() => {});
  assert.equal(await warteAufDateien(k, 1, 6000), 1);
  const q = JSON.parse((await k.bytes(0)).toString('utf8'));
  // Ein Blatt mit Angaben: der Ausschnitt einer Apotheke trägt die laufende Medikation.
  const apo = V.institutionHinzufuegen({ name: 'Beispiel-Apotheke', art: 'apotheke' });
  V.sektorFeldSetzen('health', 'medicationOngoing', [{ text: 'Beispielmittel 100 mg', code: '' }]);
  const mitAngaben = V.questionSheetDocument(V.questionSheetModel({ ref: apo }, null, { sensibel: true }));
  const angaben = (mitAngaben.item || []).find((i) => i.linkId === 'angaben');
  assert.ok(angaben && angaben.item.length, 'das Blatt der Apotheke trägt Angaben');
  for (const a of angaben.item) {
    assert.equal(a.readOnly, true, 'schreibgeschützt: ' + a.linkId);
    assert.ok(Array.isArray(a.initial) && typeof a.initial[0].valueString === 'string' && a.initial[0].valueString, 'mit Anfangswert: ' + a.linkId);
  }
  assert.deepEqual(r4Verstoesse(mitAngaben), []);
  // Rot-Beweis: dieselbe Prüfung meldet eine leere Gruppe, ein unbekanntes Element und einen Anfangswert an einer Anzeige.
  const kaputt = JSON.parse(JSON.stringify(q));
  kaputt.item.push({ linkId: 'leer', type: 'group', text: 'leer' });
  kaputt.wert = 1;
  kaputt.item.push({ linkId: 'anz', type: 'display', text: 'x', initial: [{ valueString: 'y' }] });
  const v = r4Verstoesse(kaputt);
  assert.ok(v.some((x) => /que-1: leere Gruppe leer/.test(x)), v.join(' | '));
  assert.ok(v.some((x) => /unbekanntes Element wert/.test(x)), v.join(' | '));
  assert.ok(v.some((x) => /que-8 anz/.test(x)), v.join(' | '));
});

test('[Gesprächsblatt · PDF] das PDF trägt als ersten Anhang die Antwort zum Questionnaire der Datei, ohne IBAN', async () => {
  const { k, wahl } = await blattBereit();
  wahl.zweitAktion.handler(() => {});
  assert.equal(await warteAufDateien(k, 1, 8000), 1, 'das PDF wurde ausgegeben');
  wahl.onPrimaer(() => {});
  assert.equal(await warteAufDateien(k, 2, 8000), 2, 'die Datei wurde ausgegeben');
  const pdf = await k.bytes(0), json = await k.bytes(1);
  assert.match(k.gefangen[0].name, /_Gespraechsblatt\.pdf$/);
  assert.equal(pdf.subarray(0, 5).toString('latin1'), '%PDF-');
  const anhang = JSON.parse(datenfassungAusPdfLesen(pdf));
  // Befund B2 (30.11.2026): die eingebettete Datei trägt, was die Seiten zeigen. Das Blatt trägt eigene Angaben, also eine
  // QuestionnaireResponse: dieselben linkId wie der Questionnaire der Datei, die Anfangswerte als Antworten, die Fragen ohne Antwort.
  const q = JSON.parse(json.toString('utf8'));
  assert.equal(anhang.resourceType, 'QuestionnaireResponse');
  assert.equal(anhang.status, 'in-progress');
  const links = (items) => (items || []).flatMap((it) => [it.linkId].concat(links(it.item)));
  assert.deepEqual(links(anhang.item), links(q.item), 'dieselben linkId wie der Questionnaire der Datei');
  const werte = (items) => (items || []).flatMap((it) => (it.initial || it.answer || []).map((x) => x.valueString).concat(werte(it.item)));
  assert.deepEqual(werte(anhang.item), werte(q.item), 'die Antworten sind die Anfangswerte des Questionnaire');
  assert.ok(werte(anhang.item).length > 0, 'das Blatt trägt Angaben');
  assert.ok(!ohneLeer(JSON.stringify(anhang)).includes(ohneLeer(IBAN)), 'ohne Freigabe keine IBAN im Anhang');
});

test('[Gesprächsblatt · Freigabe] mit Freigabe für dieses Blatt steht die IBAN auch im Questionnaire (dieselbe Regel wie das Blatt)', async () => {
  const { k, wahl } = await blattBereit({ sensibel: true });
  wahl.onPrimaer(() => {});
  assert.equal(await warteAufDateien(k, 1, 6000), 1);
  assert.ok(ohneLeer((await k.bytes(0)).toString('utf8')).includes(ohneLeer(IBAN)));
});

test('[Gesprächsblatt · Knopf] das Blatt reicht „Herausgeben“ an das Overlay, neben „Drucken“', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const fn = src.slice(src.indexOf('function openQuestionSheet('), src.indexOf('function openQuestionSheet(') + 1500);
  assert.match(fn, /\(\) => questionSheetHandOut\(model, vb, exportOpt && exportOpt\._auswahl\)\)/, 'openQuestionSheet übergibt den Weg zum Herausgeben');
  const ov = src.slice(src.indexOf('function renderBlattOverlay('), src.indexOf('function renderBlattOverlay(') + 2000);
  assert.match(ov, /id="nfb-herausgeben"/, 'das Overlay zeichnet den Knopf, wenn ein Weg übergeben ist');
});
