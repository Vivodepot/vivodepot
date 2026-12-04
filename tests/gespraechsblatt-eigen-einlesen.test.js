'use strict';
/* Befund B2 (30.11.2026): Das Gesprächsblatt geht hinaus und kommt wieder herein. Die eingebettete Datei trägt, was die Seiten zeigen:
   mit eigenen Angaben eine QuestionnaireResponse (Angaben beantwortet, Fragen offen), nur mit Fragen der Questionnaire. Gehalten wird:
     (a) beide Fassungen erkennt die Format-Registry als eigenes Gesprächsblatt (vivodepot-gespraechsblatt-eigen), mit eigenem Weg;
     (b) eine beantwortete QuestionnaireResponse (eine Frage mit Antwort) bleibt beim Weg der Antworten (fhir-questionnaire-response);
     (c) die Wahl der Einbettung folgt den Angaben: mit Angaben die Antwort, ohne den Questionnaire.
   Den ganzen Rundweg über das PDF hält tests/pdf-einbettung-rundweg.test.js [PDF·Rundweg·gespraechsblattPdfAusgeben]. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const NAMEN = ['gespraechsblattQuestionnaire', 'gespraechsblattQuestionnaireResponse', 'gespraechsblattEinbettung', '_uuidV4'];
const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const ID = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const FRAGEN = [{ id: ID, frage: 'Darf ich das Mittel abends nehmen?', worum: 'Medikation' }];
const ANGABEN = [{ feld: 'health.medicationOngoing', label: 'Medikation', text: 'Probemittel 100 mg' }];

function kern() { return ladeKern({ zusatzBindungen: NAMEN }).V; }
const KENNUNG = 'urn:uuid:5f0e8a2c-1b3d-4e6f-9a7b-2c4d6e8f0a1b';
const m = (angaben, zurueck) => ({ kennung: KENNUNG, adressat: 'Probe-Apotheke', stand: '2026-11-30', angaben, zurueckgehalten: zurueck || 0, fragen: FRAGEN });

test('[Gesprächsblatt·eigen] mit Angaben: eingebettet wird die QuestionnaireResponse, erkannt als eigenes Gesprächsblatt', () => {
  const V = kern();
  const e = V.__zusatz.gespraechsblattEinbettung(m(ANGABEN));
  assert.equal(e.resourceType, 'QuestionnaireResponse');
  assert.equal(e.status, 'in-progress');
  const id = V.importFormatErkennen(JSON.stringify(e), null);
  assert.equal(id, 'vivodepot-gespraechsblatt-eigen');
  assert.equal(typeof V.IMPORT_FORMATE.find((f) => f.id === id).einlesen, 'function');
});

test('[Gesprächsblatt·eigen] nur Fragen: eingebettet bleibt der Questionnaire, der Einleseweg liest ihn', () => {
  const V = kern();
  const e = V.__zusatz.gespraechsblattEinbettung(m([]));
  assert.equal(e.resourceType, 'Questionnaire');
  assert.equal(V.importFormatErkennen(JSON.stringify(e), null), 'vivodepot-gespraechsblatt-eigen');
});

test('[Gesprächsblatt·eigen·Rot-Beweis] eine beantwortete Frage geht den Weg der Antworten, ein fremder Fragebogen keinen eigenen', () => {
  const V = kern();
  const r = V.__zusatz.gespraechsblattQuestionnaireResponse(m(ANGABEN));
  r.item.find((g) => g.linkId === 'fragen').item[0].answer = [{ valueString: 'Ja, abends.' }];
  assert.equal(V.importFormatErkennen(JSON.stringify(r), null), 'fhir-questionnaire-response');
  const fremd = { resourceType: 'Questionnaire', status: 'active', item: [{ linkId: 'q1', text: 'Fremde Frage', type: 'string' }] };
  assert.notEqual(V.importFormatErkennen(JSON.stringify(fremd), null), 'vivodepot-gespraechsblatt-eigen');
});

/* Nachtrag B2 (30.11.2026): die Antwort nennt ihren Questionnaire (canonical), und jeder Eintrag der Antwort trägt den Text des
   Eintrags im Questionnaire mit demselben linkId, auch die Anzeige-Einträge (worum es geht, wie viel zurückgehalten ist). */
const texteJeLink = (items, aus = new Map()) => { for (const it of items || []) { aus.set(it.linkId, it.text); texteJeLink(it.item, aus); } return aus; };

test('[Gesprächsblatt·eigen·Verweis] die Antwort nennt den Questionnaire des Blatts: questionnaire = url', () => {
  const V = kern();
  const q = V.__zusatz.gespraechsblattQuestionnaire(m(ANGABEN, 2));
  const r = V.__zusatz.gespraechsblattQuestionnaireResponse(m(ANGABEN, 2));
  assert.equal(q.url, KENNUNG);
  assert.equal(r.questionnaire, q.url);
});

test('[Gesprächsblatt·eigen·Verweis·Rot-Beweis] ohne Kennung im Modell kein Verweis; das Modell vergibt eine gültige', () => {
  const V = kern();
  const ohne = Object.assign(m(ANGABEN), { kennung: undefined });
  assert.equal(V.__zusatz.gespraechsblattQuestionnaireResponse(ohne).questionnaire, undefined);
  assert.equal(V.__zusatz.gespraechsblattQuestionnaire(ohne).url, undefined);
  const k = V.gespraechsblattModell({ ref: '' }, null).kennung;
  assert.ok(k.startsWith('urn:uuid:') && UUID4.test(k.slice(9)), 'eine UUID der Fassung 4: ' + k);
});

test('[Gesprächsblatt·eigen·UUID] ohne randomUUID bildet der Kern die UUID aus getRandomValues, Fassung 4; Rot-Beweis gegen eine Zeitzahl', () => {
  const V = kern();
  const nurZufall = { getRandomValues: (a) => require('node:crypto').webcrypto.getRandomValues(a) };
  const u = V.__zusatz._uuidV4(nurZufall);
  assert.match(u, UUID4);
  assert.notEqual(u, V.__zusatz._uuidV4(nurZufall), 'je Aufruf eine neue');
  assert.doesNotMatch(String(Date.now()), UUID4);
});

test('[Gesprächsblatt·eigen·Texte] jeder Eintrag der Antwort, auch jede Anzeige, trägt den Text seines Eintrags im Questionnaire', () => {
  const V = kern();
  const q = texteJeLink(V.__zusatz.gespraechsblattQuestionnaire(m(ANGABEN, 2)).item);
  const r = texteJeLink(V.__zusatz.gespraechsblattQuestionnaireResponse(m(ANGABEN, 2)).item);
  for (const anzeige of ['zurueckgehalten', 'frage-' + ID + '-worum']) assert.ok(r.has(anzeige), 'die Anzeige ' + anzeige + ' steht in der Antwort');
  for (const [link, text] of r) assert.equal(text, q.get(link), link + ': der Text der Antwort ist der Text des Questionnaire');
});

test('[Gesprächsblatt·eigen·Texte·Rot-Beweis] ein abweichender Anzeigetext fällt auf', () => {
  const V = kern();
  const q = texteJeLink(V.__zusatz.gespraechsblattQuestionnaire(m(ANGABEN, 2)).item);
  const roh = V.__zusatz.gespraechsblattQuestionnaireResponse(m(ANGABEN, 2));
  roh.item.find((g) => g.linkId === 'fragen').item[0].item[0].text = 'anderes Thema';
  const r = texteJeLink(roh.item);
  assert.ok([...r].some(([link, text]) => text !== q.get(link)));
});
