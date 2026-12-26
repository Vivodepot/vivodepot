'use strict';
/* Antworten auf ein Gesprächsblatt kommen zurück (30.11.2026, Auftrag „Einbettung, Lücken verteilt“; Festlegung: Fragen und Antworten
   über Fragen-URN und frage-id zurück in frageBeantworten, nie still).
   Das Blatt geht als FHIR R4 Questionnaire hinaus; die frage-id steht im linkId (`frage-<id>`) und als Code im Namensraum der Fragen.
   Wer antwortet, gibt eine QuestionnaireResponse (R4 4.0.1) zurück. Der Eintrag `fhir-questionnaire-response` der Format-Registry liest
   sie: neue Antworten gehen nach der Vorschau über frageBeantworten ins Depot, eine schon gleich beantwortete bleibt, eine abweichende
   steht als Konflikt da und wird nicht überschrieben, eine Antwort ohne Frage im Depot wird angezeigt, nicht verworfen.
   Rot-Beweis: auf c1432b0c4 (ohne Leser) erkennt die Registry die Antwort nicht ([Fragen·Rundweg] rot), und der linkId trägt die
   laufende Nummer statt der frage-id ([Fragen·Ausgabe] rot). Personen, Stellen und Antworten sind erfunden. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { ladeKern } = require('./load-kern.js');

const PW = 'questionnaire-antwort-2026!';
const FREMD = '0f0e0d0c-0b0a-4908-8706-050403020100';

async function depotMitFragen() {
  const k = ladeKern();
  const { V } = k;
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Testerin');
  const bank = V.institutionHinzufuegen({ name: 'Beispielbank Nord', art: 'bank' });
  V.listenEintragHinzufuegen('finance', 'accounts', { institution: { ref: bank, override: '' }, accountType: 'Girokonto' });
  const konto = V.getData().sektoren.finance.accounts[0].id;
  const ziel = { bereich: 'finance', feld: 'accounts', eintragId: konto };
  const neu = V.frageAnlegen({ ziel, frage: 'Fallen neue Gebühren an?', an: { ref: bank }, gestellt: '2026-11-08' });
  const gleich = V.frageAnlegen({ ziel, frage: 'Gilt der Dispo weiter?', an: { ref: bank }, gestellt: '2026-11-08' });
  const anders = V.frageAnlegen({ ziel, frage: 'Wer ist bevollmächtigt?', an: { ref: bank }, gestellt: '2026-11-08' });
  const q = V.questionSheetDocument(V.questionSheetModel({ ref: bank }));
  // Zwei Fragen sind schon beantwortet: eine so, wie die Datei sie bringt, eine anders.
  V.frageBeantworten(gleich, { antwort: 'Ja', antwortVon: { ref: bank }, antwortAm: '2026-11-20' });
  V.frageBeantworten(anders, { antwort: 'Niemand', antwortVon: { ref: bank }, antwortAm: '2026-11-20' });
  return { k, V, bank, ids: { neu, gleich, anders }, q };
}

// Die QuestionnaireResponse, die die Stelle zurückgibt: dieselben linkIds, Antworten als valueString (R4: Item vom Typ text).
function antwortAus(q, antworten) {
  const gruppe = (q.item || []).find((i) => i.linkId === 'fragen');
  const item = gruppe.item.map((i) => ({ linkId: i.linkId, text: i.text, answer: [{ valueString: antworten[i.linkId] || '' }] }))
    .filter((i) => i.answer[0].valueString);
  item.push({ linkId: 'frage-' + FREMD, text: 'Eine Frage von anderswo', answer: [{ valueString: 'Antwort ohne Frage' }] });
  return { resourceType: 'QuestionnaireResponse', status: 'completed', authored: '2026-11-30T10:00:00+01:00',
    item: [{ linkId: 'fragen', item }] };
}

test('[Fragen·Ausgabe] der Questionnaire trägt die frage-id im linkId und als Code im Namensraum der Fragen', async () => {
  const { ids, q } = await depotMitFragen();
  const gruppe = q.item.find((i) => i.linkId === 'fragen');
  for (const id of [ids.neu, ids.gleich, ids.anders]) {
    const it = gruppe.item.find((i) => i.linkId === 'frage-' + id);
    assert.ok(it, 'linkId frage-' + id);
    assert.deepEqual(it.code, [{ system: 'urn:vivodepot:frage', code: id }]);
  }
});

test('[Fragen·Rundweg] neue Antwort kommt an, Gleiches bleibt, Abweichendes als Konflikt, unbekannte frage-id angezeigt', async () => {
  const { V, bank, ids, q } = await depotMitFragen();
  const text = JSON.stringify(antwortAus(q, { ['frage-' + ids.neu]: 'Nein, keine', ['frage-' + ids.gleich]: 'Ja', ['frage-' + ids.anders]: 'Rosa Beispiel' }));
  const erkannt = V.importFormatErkennen(text);
  assert.equal(erkannt && (erkannt.id || erkannt), 'fhir-questionnaire-response', 'die Registry erkennt die Antwort');
  const def = V.formatListe('import').find((f) => f.id === 'fhir-questionnaire-response');
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return () => {}; };
  let nach = 0, ohne = 0;
  await def.einlesen({ formatId: def.id, text, nachEinlesen: () => { nach++; }, ohneDaten: () => { ohne++; } });
  assert.equal(modale.length, 1, 'eine Vorschau, nichts still');
  const html = modale[0].koerperHTML;
  assert.match(html, /Nein, keine/, 'die neue Antwort steht in der Vorschau');
  assert.match(html, /Rosa Beispiel/, 'die abweichende steht da');
  assert.match(html, /Niemand/, 'mit der Antwort im Depot daneben');
  assert.match(html, /Antwort ohne Frage/, 'die Antwort ohne Frage im Depot steht da, nicht verworfen');
  const f = (id) => V.getData().fragen.find((x) => x.id === id);
  assert.equal(f(ids.neu).antwort, undefined, 'vor der Übernahme nichts geschrieben');
  modale[0].onPrimaer(() => {});
  assert.equal(f(ids.neu).antwort, 'Nein, keine');
  assert.deepEqual(f(ids.neu).antwortVon, { ref: bank });
  assert.equal(f(ids.neu).antwortAm, '2026-11-30', 'das Datum der Antwort aus authored');
  assert.equal(f(ids.anders).antwort, 'Niemand', 'Abweichendes nicht überschrieben');
  assert.equal(f(ids.gleich).antwort, 'Ja');
  assert.equal(V.getData().fragen.length, 3, 'keine Frage dazuerfunden');
  assert.deepEqual([nach, ohne], [1, 0]);
});

test('[Fragen·Nichts neu] ohne neue Antwort: die Vorschau sagt es, nichts wird geschrieben', async () => {
  const { V, ids, q } = await depotMitFragen();
  const text = JSON.stringify(antwortAus(q, { ['frage-' + ids.gleich]: 'Ja' }));
  const def = V.formatListe('import').find((f) => f.id === 'fhir-questionnaire-response');
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return () => {}; };
  let ohne = 0;
  const vorher = JSON.stringify(V.getData().fragen);
  await def.einlesen({ formatId: def.id, text, ohneDaten: () => { ohne++; } });
  assert.match(modale[0].koerperHTML, new RegExp(V.STRINGS.importFragenNichtsNeu));
  modale[0].onPrimaer(() => {});
  assert.equal(ohne, 1);
  assert.equal(JSON.stringify(V.getData().fragen), vorher);
});

test('[Fragen·Erkennung] eine QuestionnaireResponse ohne Frage des Formats frage-<id> gehört nicht diesem Eintrag', () => {
  const { V } = ladeKern();
  const def = V.formatListe('import').find((f) => f.id === 'fhir-questionnaire-response');
  assert.equal(def.erkennen(JSON.stringify({ resourceType: 'QuestionnaireResponse', item: [{ linkId: '1', answer: [{ valueString: 'x' }] }] })), false);
  assert.equal(def.erkennen(JSON.stringify({ resourceType: 'Questionnaire', item: [] })), false);
  assert.equal(def.erkennen('kein json'), false);
});

/* Ältere Gesprächsblätter (bis 30.11.2026) trugen im linkId die laufende Nummer (frage-1 …), keine frage-id. Ihre Antworten werden weiter
   angenommen: die Frage findet der Leser über ihren Text, wenn er im Depot eindeutig ist; sonst steht die Antwort angezeigt da. */
test('[Fragen·Altes Blatt] eine Antwort auf frage-<Nummer> wird über den Fragetext angenommen, ein unbekannter Text angezeigt', async () => {
  const { V, ids } = await depotMitFragen();
  const text = JSON.stringify({ resourceType: 'QuestionnaireResponse', status: 'completed', authored: '2026-11-29',
    item: [{ linkId: 'fragen', item: [
      { linkId: 'frage-1', text: 'Fallen neue Gebühren an?', answer: [{ valueString: 'Ab Januar 2 Euro' }] },
      { linkId: 'frage-2', text: 'Eine Frage, die es hier nicht gibt', answer: [{ valueString: 'Unklar' }] },
    ] }] });
  const def = V.formatListe('import').find((f) => f.id === 'fhir-questionnaire-response');
  assert.equal(def.erkennen(text), true, 'das alte Blatt wird erkannt');
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return () => {}; };
  await def.einlesen({ formatId: def.id, text });
  assert.match(modale[0].koerperHTML, /Unklar/, 'die Antwort ohne passende Frage steht da');
  modale[0].onPrimaer(() => {});
  assert.equal(V.getData().fragen.find((x) => x.id === ids.neu).antwort, 'Ab Januar 2 Euro');
  assert.equal(V.getData().fragen.find((x) => x.id === ids.neu).antwortAm, '2026-11-29');
});

/* How the identifier of a question begins stands in the module; the kernel names neither the standard nor the prefix (23.12.2026). */
test('[Fragen·Modul·Rot-Beweis] the reader follows the prefix of the module; without it nothing counts as an answer', async () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.doesNotMatch(kern, /'QuestionnaireResponse'/, 'the kernel does not name the standard');
  const format_ = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'formats', 'fhir-questionnaire-response.js'), 'utf8') + '\n;format_fhir_questionnaire_response;');
  const read = (prefix, text) => JSON.parse(JSON.stringify(format_({ parseJson: (t) => { try { return JSON.parse(t); } catch (e) { return null; } },
    settings: () => (prefix === undefined ? {} : { own: { questionPrefix: prefix } }) }).internal['question-answers.read'].original(text)));
  const file = (link) => JSON.stringify({ resourceType: 'QuestionnaireResponse', authored: '2026-12-01T08:00:00Z', item: [{ linkId: link, text: 'F', answer: [{ valueString: ' Ja ' }] }] });
  assert.deepEqual(read('frage-', file('frage-' + FREMD)), { answers: [{ id: FREMD, text: '', answer: 'Ja' }], date: '2026-12-01' });
  assert.deepEqual(read('pregunta-', file('pregunta-' + FREMD)).answers.length, 1, 'another module, another prefix');
  assert.deepEqual(read('pregunta-', file('frage-' + FREMD)).answers, []);
  assert.deepEqual(read(undefined, file('frage-' + FREMD)).answers, [], 'without the entry of the module nothing counts as an answer');
  assert.deepEqual(read('frage-', file('frage-3')).answers, [{ id: null, text: 'F', answer: 'Ja' }], 'older sheets carry a number');
  // Entries of a sheet of the studio without an identifier of their own: the names of today and those of files already sent are read alike.
  const mixed = (own) => JSON.stringify({ resourceType: 'QuestionnaireResponse', authored: '2026-12-01', item: [{ linkId: own, text: 'A', answer: [{ valueString: 'x' }] },
    { linkId: own.startsWith('entry') ? 'group-2' : 'gruppe-2', item: [{ linkId: 'frage-' + FREMD, answer: [{ valueString: 'Ja' }] }] }] });
  assert.deepEqual(read('frage-', mixed('entry-1')), read('frage-', mixed('angabe-1')));
  assert.deepEqual(read('frage-', mixed('angabe-1')).answers, [{ id: FREMD, text: '', answer: 'Ja' }]);
  assert.deepEqual(read('frage-', 'kein json'), { answers: [], date: '' });
});
