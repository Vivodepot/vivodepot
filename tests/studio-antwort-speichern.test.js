'use strict';
const { studioLesefassung } = require('./studio-lesefassung.js');   // Wortlaut-Proben lesen die Texte aus dem Studio-Textsatz an ihrer Stelle
/* Studio · eingegangene Antworten auf Klick speichern (27.11.2026). Abnahme:
   (1) „Als Datei speichern“ gibt die Antwort im Standard aus, HL7 FHIR R4 QuestionnaireResponse (4.0.1): je Angabe ein item mit
       der Kennung als linkId; eine leere Angabe trägt keine answer (ein leerer valueString ist in FHIR unzulässig); eine
       Teilantwort steht als in-progress da, eine vollständige als completed.
   (2) „Als PDF speichern“ trägt die QuestionnaireResponse selbst als Anhang (Beziehung Data), keinen anderen.
   (3) Gespeichert wird nur auf Klick: die Speicher-Funktionen ruft allein ein Knopf der Karte; die Karte trägt die drei Knöpfe
       Datei, PDF und QR.
   Jede Prüfung hat einen Rot-Beweis. Der Rundweg der QR-Serie: tests/mit-modul/studio-antwort-qr-rundlauf.test.js. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ladeGenerator } = require('./load-generator.js');

const HTML = studioLesefassung(fs.readFileSync(path.join(__dirname, '..', 'vivodepot-studio.html'), 'utf8'));
const TEIL = HTML.slice(HTML.indexOf('/* ══ Eingegangene Antworten (W4'), HTML.indexOf('/* ══ Assistent Anfrage (W1'));
const QR_STATUS = ['in-progress', 'completed', 'amended', 'entered-in-error', 'stopped'];

/* Die Regeln aus (1), als Liste der Verstöße. */
function qrVerstoesse(qr, kennungen) {
  const v = [];
  if (qr.resourceType !== 'QuestionnaireResponse') v.push('resourceType');
  if (!QR_STATUS.includes(qr.status)) v.push('status');
  (qr.item || []).forEach((it, i) => {
    if (!it.linkId) v.push('linkId ' + i);
    if (kennungen && it.linkId !== kennungen[i]) v.push('linkId nicht die Kennung ' + i);
    for (const a of (it.answer || [])) if (typeof a.valueString !== 'string' || a.valueString === '') v.push('leere answer ' + i);
  });
  return v;
}
function beispiel(V, vollstaendig) {
  const ds = { anfrage: { vorgang: 'A-7' }, absender: { name: 'Lena Muster' }, vollstaendig,
    felder: [{ kennung: 'identity.givenName', label: 'Vorname', wert: 'Lena' }, { kennung: 'contact.email', label: 'E-Mail', wert: '' }] };
  const m = V.antwortStudioModell(ds);
  // Das Modell entsteht in der Ladeumgebung (eigener Realm); als JSON verglichen, wie es in die Datei geht.
  return { ds, m, qr: JSON.parse(JSON.stringify(V.antwortQuestionnaireResponse(ds, m))) };
}

test('[Antwort·Standard] die Antwort als FHIR R4 QuestionnaireResponse, leere Angabe ohne answer', () => {
  const { V } = ladeGenerator();
  const { qr } = beispiel(V, true);
  assert.deepEqual(qrVerstoesse(qr, ['identity.givenName', 'contact.email']), []);
  assert.equal(qr.status, 'completed');
  assert.deepEqual(qr.identifier, { value: 'A-7' });
  assert.deepEqual(qr.source, { display: 'Lena Muster' });
  assert.deepEqual(qr.item[0], { linkId: 'identity.givenName', text: 'Vorname', answer: [{ valueString: 'Lena' }] });
  assert.equal(qr.item[1].answer, undefined);
  assert.equal(beispiel(V, false).qr.status, 'in-progress');
});
test('[Antwort·Standard·Rot-Beweis] eine leere answer und eine fremde linkId fielen auf', () => {
  const { V } = ladeGenerator();
  const kaputt = beispiel(V, true).qr;
  kaputt.item[1].answer = [{ valueString: '' }];
  kaputt.item[0].linkId = 'angabe-1';
  assert.deepEqual(qrVerstoesse(kaputt, ['identity.givenName', 'contact.email']), ['linkId nicht die Kennung 0', 'leere answer 1']);
});

const PDF = TEIL.slice(TEIL.indexOf('async function antwortAlsPdfSpeichern'), TEIL.indexOf('/* Die Serie zur Antwort-Datei'));
const anhaenge = (text) => (text.match(/beziehung: '([A-Za-z]+)'/g) || []).map((s) => s.slice(12, -1));
test('[Antwort·PDF] das PDF trägt die QuestionnaireResponse selbst als einzigen Anhang (Data), zeichengleich mit der Datei', async () => {
  assert.ok(PDF.length > 200, 'Vorbedingung: die PDF-Funktion ist gefunden');
  assert.deepEqual(anhaenge(PDF), ['Data']);
  // Ausgeführt, mit festgehaltenem PDF-Bau und Herunterladen: der Anhang ist genau der Inhalt von „Als Datei speichern“.
  const { V, sandbox } = ladeGenerator();
  let bau = null; const geladen = [];
  sandbox.studioPdfBauen = async (o) => { bau = o; return new Uint8Array([37]); };
  sandbox.blobDownload = (name, inhalt, typ) => { geladen.push({ name, inhalt, typ }); };
  const { ds, m } = beispiel(V, true);
  await vm.runInContext('antwortAlsPdfSpeichern', sandbox)(ds, m, null, 'antwort.jwe');
  vm.runInContext('antwortAlsDateiSpeichern', sandbox)(ds, m);
  assert.equal(bau.anhaenge.length, 1);
  assert.equal(bau.anhaenge[0].beziehung, 'Data');
  assert.equal(bau.anhaenge[0].subtype, 'application/fhir+json');
  assert.deepEqual(geladen.map((g) => [g.name, g.typ]), [['Antwort-Lena-Muster.pdf', 'application/pdf'], ['Antwort-Lena-Muster.json', 'application/fhir+json']]);
  assert.equal(bau.anhaenge[0].inhalt, geladen[1].inhalt);
  assert.equal(JSON.parse(geladen[1].inhalt).resourceType, 'QuestionnaireResponse');
});
test('[Antwort·PDF·Rot-Beweis] ein zweiter Anhang oder ein anderer Inhalt fiele auf', () => {
  const zwei = PDF.replace("subtype: 'application/fhir+json' }]", "subtype: 'application/fhir+json' }, { inhalt: klartext, beziehung: 'Source' }]");
  assert.notEqual(zwei, PDF);
  assert.deepEqual(anhaenge(zwei), ['Data', 'Source']);
  const anders = PDF.replace('{ inhalt: _antwortQrText(ds, m),', '{ inhalt: JSON.stringify(ds),');
  assert.notEqual(anders, PDF);
  assert.doesNotMatch(anders, /\{ inhalt: _antwortQrText\(ds, m\)/);
});

const aufrufe = (text, name) => (text.match(new RegExp('(?<!function )' + name + '\\(', 'g')) || []).length;
const imKnopf = (text, name) => (text.match(new RegExp('onclick: \\(\\) => [^\\n]*' + name + '\\(', 'g')) || []).length;
test('[Antwort·Klick] Datei, PDF und QR ruft allein ein Knopf der Karte', () => {
  for (const name of ['antwortAlsDateiSpeichern', 'antwortAlsPdfSpeichern', 'antwortQrZeigen']) {
    assert.equal(aufrufe(TEIL, name), 1, name + ': genau ein Aufruf');
    assert.equal(imKnopf(TEIL, name), 1, name + ': der Aufruf steht im onclick eines Knopfs');
  }
  assert.match(TEIL, /'data-antwort-speichern': 'datei', text: L\('Als Datei speichern'/);
  assert.match(TEIL, /'data-antwort-speichern': 'pdf', text: L\('Als PDF speichern'/);
  assert.match(TEIL, /'data-antwort-speichern': 'qr', text: L\('Als QR zeigen'/);
  // Beide Wege des Öffnens geben die Antwort-Datei an die Karte, damit die Knöpfe dastehen.
  assert.equal((TEIL.match(/box\.appendChild\(antwortKarte\([^\n]*, text\)\);/g) || []).length, 2);
});
test('[Antwort·Klick·Rot-Beweis] ein Speichern beim Öffnen fiele auf', () => {
  const kopie = TEIL.replace('const ds = JSON.parse(geoeffnet.klartext);', 'const ds = JSON.parse(geoeffnet.klartext); antwortAlsDateiSpeichern(ds, {});');
  assert.notEqual(kopie, TEIL);
  assert.equal(aufrufe(kopie, 'antwortAlsDateiSpeichern'), 2);
});
