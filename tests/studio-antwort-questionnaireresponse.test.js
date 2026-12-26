'use strict';
/* S-6a (16.11.2026, auf den Kopf neu aufgesetzt 30.11.2026): die Antwort der Person im Standard.
   Standard: HL7 FHIR R4 QuestionnaireResponse, Fassung 4.0.1 (https://hl7.org/fhir/R4/questionnaireresponse.html, CC0).
   Nennt die Anfrage kein Format, trägt die Antwort diese Datei als `zieldatei`; PDF (Anhang und QR) und Lese-App führen sie über
   den einen Weg jeder Zieldatei (antwortPdfModell, antwortPdfQr, antwortZieldateiModell). Es gibt keinen zweiten PDF- oder QR-Weg.
   Abnahme:
   (1) Die Antwort ist eine QuestionnaireResponse nach R4: nur Elemente der Ressource, linkId eindeutig, je Antwort genau ein
       value[x] aus den in R4 erlaubten Typen, kein Eintrag mit answer und item zugleich (qrs-1).
   (2) Jede Angabe geht mit ihrem Wert hinaus, in ihrer Form (Ja/Nein, Zahl, Datum, Code), sonst als der Text der Übersicht.
       Was fehlt, steht als Eintrag ohne Antwort da; eine Teilantwort sieht nicht vollständig aus.
   (3) Der Dateiname trägt weder Aktenzeichen noch Zweck (U2-ADR-520 Nr. 3).
   (4) Anschluss: ohne Format trägt die Antwort die Datei im Standard als Zieldatei, das PDF-Modell trägt sie als QR und Anhang,
       die Lese-App bietet sie als Datei an; mit Format bleibt es dessen Datei.
   Jede Probe hat ihren Rot-Beweis. Alle Angaben sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { ladeLesen } = require('./load-lesen.js');

const K = ladeKern();
const V = K.V;

/* R4 QuestionnaireResponse: die Elemente der Ressource und eines Eintrags (hl7.org/fhir/R4/questionnaireresponse.html,
   Abschnitt Resource Content), dazu die value[x]-Typen von item.answer. */
const QR_ELEMENTE = new Set(['resourceType', 'id', 'meta', 'implicitRules', 'language', 'text', 'contained', 'extension',
  'modifierExtension', 'identifier', 'basedOn', 'partOf', 'questionnaire', 'status', 'subject', 'encounter', 'authored', 'author',
  'source', 'item']);
const ITEM_ELEMENTE = new Set(['id', 'extension', 'modifierExtension', 'linkId', 'definition', 'text', 'answer', 'item']);
const WERT_TYPEN = new Set(['valueBoolean', 'valueDecimal', 'valueInteger', 'valueDate', 'valueDateTime', 'valueTime', 'valueString',
  'valueUri', 'valueAttachment', 'valueCoding', 'valueQuantity', 'valueReference']);
const STATUS = new Set(['in-progress', 'completed', 'amended', 'entered-in-error', 'stopped']);

function r4Befunde(qr) {
  const b = [];
  if (qr.resourceType !== 'QuestionnaireResponse') b.push('resourceType');
  for (const k of Object.keys(qr)) if (!QR_ELEMENTE.has(k)) b.push('Element ' + k);
  if (!STATUS.has(qr.status)) b.push('status ' + qr.status);
  if (qr.identifier && (Array.isArray(qr.identifier) || typeof qr.identifier.value !== 'string')) b.push('identifier 0..1 Identifier');
  const ids = new Set();
  const lauf = (items) => {
    for (const it of items || []) {
      for (const k of Object.keys(it)) if (!ITEM_ELEMENTE.has(k)) b.push('item-Element ' + k);
      if (typeof it.linkId !== 'string' || !it.linkId) b.push('linkId fehlt');
      if (ids.has(it.linkId)) b.push('linkId doppelt ' + it.linkId);
      ids.add(it.linkId);
      if (it.answer && it.item) b.push('qrs-1 ' + it.linkId);
      for (const a of it.answer || []) {
        const werte = Object.keys(a).filter((k) => k.startsWith('value'));
        if (werte.length !== 1 || !WERT_TYPEN.has(werte[0])) b.push('value[x] ' + it.linkId + ': ' + werte.join(','));
      }
      lauf(it.item);
    }
  };
  lauf(qr.item);
  return b;
}

function beispielDatensatz() {
  return {
    erstelltAm: '2026-11-16T10:00:00.000Z',
    anfrage: { von: 'Turnverein Erfunden e. V.', anbieterId: 'tv-erfunden', vorgang: 'AZ-2026-0042', zweck: 'Aufnahme in den Verein' },
    absender: { name: 'Erika Beispiel', rolle: 'selbst' },
    felder: [
      { kennung: 'identity.vorname', bereich: 'identity', feld: 'vorname', label: 'Vorname', wert: 'Erika', roh: 'Erika' },
      { kennung: 'identity.geburtsdatum', bereich: 'identity', feld: 'geburtsdatum', label: 'Geburtsdatum', wert: '01.02.1980', roh: '1980-02-01' },
      { kennung: 'health.organspende', bereich: 'health', feld: 'organspende', label: 'Organspende', wert: 'Ja', roh: true },
      { kennung: 'finance.kinder', bereich: 'finance', feld: 'kinder', label: 'Kinder', wert: '2', roh: 2 },
      { kennung: 'health.blutgruppe', bereich: 'health', feld: 'blutgruppe', label: 'Blutgruppe', wert: 'A Rh+',
        roh: { system: 'http://snomed.info/sct', code: '278149003', display: 'A Rh+' } },
      { kennung: 'identity.anschrift', bereich: 'identity', feld: 'anschrift', label: 'Anschrift', wert: 'Musterweg 1, 12345 Musterstadt',
        roh: { strasse: 'Musterweg 1', plz: '12345', ort: 'Musterstadt' } },
      { kennung: 'identity.vorname', bereich: 'identity', feld: 'vorname', label: 'Vorname', wert: 'Erika', roh: 'Erika' },
    ],
    fehlend: [{ kennung: 'contact.email', bereich: 'contact', feld: 'email', label: 'E-Mail', pflicht: true }],
    unbekannt: [], zurueckgehalten: { pflicht: 0 }, vollstaendig: false,
  };
}

test('[S-6a · Standard] die Antwort ist eine QuestionnaireResponse nach FHIR R4', () => {
  const qr = V.answerDocument(beispielDatensatz());
  assert.deepEqual(r4Befunde(qr), []);
  assert.equal(qr.status, 'completed');
  assert.deepEqual(qr.identifier, { system: 'urn:vivodepot:anfrage:tv-erfunden', value: 'AZ-2026-0042' });
  assert.equal(qr.authored, '2026-11-16T10:00:00.000Z');
  assert.deepEqual(qr.source, { display: 'Erika Beispiel' });
});
test('[S-6a · Standard · Rot-Beweis] ein fremdes Element, ein doppelter linkId und zwei Werte in einer Antwort fielen auf', () => {
  const qr = V.answerDocument(beispielDatensatz());
  const kaputt = JSON.parse(JSON.stringify(qr));
  kaputt.antworten = [];
  kaputt.item.push(Object.assign({}, kaputt.item[0]));
  kaputt.item[1].answer = [{ valueString: 'x', valueDate: '2026-01-01' }];
  const b = r4Befunde(kaputt);
  assert.ok(b.includes('Element antworten'));
  assert.ok(b.some((x) => x.startsWith('linkId doppelt')));
  assert.ok(b.some((x) => x.startsWith('value[x]')));
});

test('[S-6a · Werte] jede Angabe in ihrer Form, das Fehlende ohne Antwort, die Kennung der Anfrage als linkId', () => {
  const qr = V.answerDocument(beispielDatensatz());
  const nach = new Map(qr.item.map((it) => [it.linkId, it]));
  assert.deepEqual([...nach.keys()], ['identity.vorname', 'identity.geburtsdatum', 'health.organspende', 'finance.kinder',
    'health.blutgruppe', 'identity.anschrift', 'contact.email']);
  assert.deepEqual(nach.get('identity.vorname').answer, [{ valueString: 'Erika' }]);
  assert.equal(nach.get('identity.vorname').definition, 'urn:vivodepot:feld:identity:vorname');
  assert.deepEqual(nach.get('identity.geburtsdatum').answer, [{ valueDate: '1980-02-01' }]);
  assert.deepEqual(nach.get('health.organspende').answer, [{ valueBoolean: true }]);
  assert.deepEqual(nach.get('finance.kinder').answer, [{ valueInteger: 2 }]);
  assert.deepEqual(nach.get('health.blutgruppe').answer, [{ valueCoding: { system: 'http://snomed.info/sct', code: '278149003', display: 'A Rh+' } }]);
  assert.deepEqual(nach.get('identity.anschrift').answer, [{ valueString: 'Musterweg 1, 12345 Musterstadt' }]);
  assert.equal(nach.get('contact.email').answer, undefined, 'das Fehlende steht ohne Antwort da');
  assert.equal(nach.get('contact.email').text, 'E-Mail');
});
test('[S-6a · Werte · Rot-Beweis] ohne den Eintrag des Fehlenden sähe die Teilantwort vollständig aus', () => {
  const ds = beispielDatensatz();
  const mit = V.answerDocument(ds);
  const ohne = V.answerDocument(Object.assign({}, ds, { fehlend: [] }));
  assert.ok(mit.item.some((it) => !it.answer));
  assert.ok(!ohne.item.some((it) => !it.answer));
});

test('[S-6a · Datei] der Dateiname trägt weder Aktenzeichen noch Zweck, der Medientyp ist application/fhir+json', () => {
  const ds = beispielDatensatz();
  const d = V.answerFile(ds);
  assert.equal(d.mime, 'application/fhir+json');
  assert.match(d.dateiname, /_Antwort_\d{4}-\d{2}-\d{2}-questionnaireresponse\.json$/);
  assert.ok(!d.dateiname.includes('AZ-2026') && !d.dateiname.includes('Aufnahme'));
  assert.equal(d.format, 'fhir-r4-questionnaireresponse');
  assert.deepEqual(JSON.parse(d.inhalt), V.answerDocument(ds));
});
test('[S-6a · Datei · Rot-Beweis] ein Name mit Aktenzeichen fiele auf', () => {
  const name = 'Vivodepot_Antwort_AZ-2026-0042-questionnaireresponse.json';
  assert.doesNotMatch(name, /_Antwort_\d{4}-\d{2}-\d{2}-questionnaireresponse\.json$/);
});


const PW = 's6a-pw';
const ANFRAGE = {
  modulTyp: 'anfrage', anfrageVersion: 1,
  von: 'Turnverein Erfunden e. V.', zweck: 'Aufnahme in den Verein', grundlage: 'Mitgliedsantrag',
  vorgang: 'AZ-2026-0042', gueltigBis: '2099-12-31',
  felder: [
    { kennung: 'identity.givenName', zweck: 'Zuordnung', pflicht: true },
    { kennung: 'identity.familyName', zweck: 'Zuordnung', pflicht: true },
  ],
  antwort: { art: 'einmalpasswort', an: 'verein@example.de' },
};
async function erika() {
  const { V: W } = ladeKern();
  await W.depotAnlegen(PW);
  W.akteurSelbstErklaeren('Erika Beispiel');
  W.sektorFeldSetzen('identity', 'givenName', 'Erika');
  W.sektorFeldSetzen('identity', 'familyName', 'Beispiel');
  return W;
}

test('[S-6a · Anschluss] ohne Format trägt die Antwort die Datei im Standard; PDF und Lese-App führen sie', async () => {
  const W = await erika();
  const ds = W.anfrageAntwortDatensatz(ANFRAGE);
  assert.ok(ds.zieldatei, 'die Antwort trägt eine Zieldatei');
  assert.equal(ds.zieldatei.format, 'fhir-r4-questionnaireresponse');
  assert.equal(ds.zieldatei.mime, 'application/fhir+json');
  const qr = JSON.parse(ds.zieldatei.inhalt);
  assert.deepEqual(r4Befunde(qr), []);
  const nach = new Map(qr.item.map((it) => [it.linkId, it]));
  assert.deepEqual(nach.get('identity.givenName').answer, [{ valueString: 'Erika' }]);
  assert.deepEqual(nach.get('identity.familyName').answer, [{ valueString: 'Beispiel' }]);
  const m = W.antwortPdfModell({ von: ANFRAGE.von, anfrage: ANFRAGE }, ds, null);
  assert.ok(m.qr, 'das PDF-Modell führt die Datei (QR oder Satz zum Anhang)');
  const { V: L } = ladeLesen();
  const zd = L.antwortZieldateiModell(ds);
  assert.ok(zd, 'die Lese-App bietet die Datei an');
  assert.match(zd.dateiname, /\.json$/);
});
test('[S-6a · Anschluss · Rot-Beweis] ohne die Zieldatei führt weder das PDF noch die Lese-App eine Datei', async () => {
  const W = await erika();
  const ds = W.anfrageAntwortDatensatz(ANFRAGE);
  delete ds.zieldatei;
  assert.equal(W.antwortPdfModell({ von: ANFRAGE.von, anfrage: ANFRAGE }, ds, null).qr, null);
  const { V: L } = ladeLesen();
  assert.equal(L.antwortZieldateiModell(ds), null);
  assert.equal(L.antwortZieldateiModell({ zieldatei: { inhalt: '{}', mime: 'application/x-unbekannt' } }), null);
});

/* F5 (23.12.2026, U2-ADR-146): form, name and MIME type stand in the format module (format-angaben, row `answer`); the kernel names no format. */
const { kernelWithSettings } = require('./kernel-with-settings.js');
test('[S-6a · Modul] the form of the answer comes from the module: another template gives another file, without a change in the kernel', () => {
  const W = kernelWithSettings((rows) => { rows.answer = { format: 'example', mime: 'application/json', dateiname: 'dateinameAntwort', suffix: '.example.json',
    vorlage: { sender: '{{sender}}', ids: [{ '@je': 'items', '@als': 'i', id: '{{i.id}}' }] } }; });
  const file = W.answerFile({ absender: { name: 'Erika' }, felder: [{ kennung: 'a', wert: 'x', roh: 'x' }] });
  assert.equal(file.format, 'example');
  assert.match(file.dateiname, /\.example\.json$/);
  assert.deepEqual(JSON.parse(file.inhalt), { sender: 'Erika', ids: [{ id: 'a' }] });
});
test('[S-6a · Modul · Rot-Beweis] without the template there is no file, and the kernel does not guess one', () => {
  for (const change of [(rows) => { delete rows.answer; }, (rows) => { delete rows.answer.vorlage; }]) {
    const W = kernelWithSettings(change);
    assert.equal(W.answerFile({ felder: [{ kennung: 'a', wert: 'x', roh: 'x' }] }), null);
  }
});
test('[S-6a · Modul] the source of the kernel names neither the resource nor its elements', () => {
  const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'vivodepot.html'), 'utf8');
  const from = source.indexOf('function _answerContext('), to = source.indexOf('async function linkUploadBlocked(', from);
  assert.ok(from > 0 && to > from);
  assert.doesNotMatch(source.slice(from, to), /resourceType|QuestionnaireResponse|valueString|linkId/);
});
