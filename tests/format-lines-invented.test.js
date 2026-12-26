'use strict';
/* A second format works by its module alone (23.12.2026). Three imports and answers that had their own code in the kernel are lines of the
   table `format-angaben` now: a scanned document (`scan`), details about a person (`personImport`), the file of an answer (`answer`).
     (a) an invented line of each kind works without a change of the kernel
     (b) without the line the stricter side holds: no button, no import, no file
     (c) an incomplete line stops the build
     (d) the kernel names none of the three formats
   Gegenprobe: the cases without a line and "Build". */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const VP = require('../tools/lib/vier-produkte.js');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');

const KERN = path.join(__dirname, '..', 'vivodepot.html');
const CERTIFICATE = fs.readFileSync(path.join(__dirname, 'fixtures', 'xpersonenstand', 'geburt-018011-erfunden.xml'), 'utf8');
const plain = (v) => JSON.parse(JSON.stringify(v));
const folders = [];
after(() => { for (const d of folders) fs.rmSync(d, { recursive: true, force: true }); });
// The product with changed format modules: `change(lines, entries)` gets the lines of format-angaben and the list of format entries.
async function kernelWith(change) {
  const slot = (name) => new RegExp('(/\\* ' + name + ':BEGIN \\*/\\nconst ' + name + ' = )(.*)(;\\n)');
  const list = (text) => JSON.parse(text.replace(/^Object\.freeze\(|\)$/g, ''));
  let html = ladeKern().html;
  const tables = list(slot('AB_WERK_FORMAT_ZUORDNUNGEN').exec(html)[2]), entries = list(slot('AB_WERK_FORMAT_EINTRAEGE').exec(html)[2]);
  change(tables.find((m) => m.zuordnung === 'format-angaben').zeilen, entries);
  html = html.replace(slot('AB_WERK_FORMAT_ZUORDNUNGEN'), (_, a, b, c) => a + JSON.stringify(tables) + c).replace(slot('AB_WERK_FORMAT_EINTRAEGE'), (_, a, b, c) => a + JSON.stringify(entries) + c);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'format-lines-'));
  folders.push(dir);
  fs.writeFileSync(path.join(dir, 'vivodepot.html'), html);
  const { V } = ladeKern({ htmlPfad: path.join(dir, 'vivodepot.html') });
  await V.depotAnlegen('pw');
  V.akteurSelbstErklaeren('Tester');
  return V;
}

test('[Format lines·Scan] an invented scanned document reads into its own field, with its own names; without a line there is no button', async () => {
  const V = await kernelWith((lines) => {
    const line = plain(lines.medikationsplan);
    lines['sample-plan'] = { ...line, kurzname: 'SAMPLE', feld: 'chronicConditionsDiagnoses', plan: { ...line.plan, element: 'SP' } };
  });
  assert.ok(V.feldDefFuer('health', 'chronicConditionsDiagnoses'), 'the field exists');
  assert.match(V.scanButtonsHTML('chronicConditionsDiagnoses', 'health'), /data-scan-import="sample-plan"/);
  assert.match(V.scanButtonsHTML('medicationOngoing', 'health'), /data-scan-import="medikationsplan"/);
  const plan = (root) => '<' + root + ' v="028" U="01"><S><M a="Beispielan" m="1"/></S></' + root + '>';
  const r = V.scanRead('sample-plan', plan('SP'));
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(V.scanRead('medikationsplan', plan('SP')).ok, false, 'each line reads only its own root');
  V.scanApply('sample-plan', r.plan);
  const health = V.getData().sektoren.health;
  assert.equal(health.chronicConditionsDiagnoses[0].name, 'Beispielan');
  assert.equal(health.chronicConditionsDiagnoses[0].dosis, '1-0-0-0');
  assert.equal((health.medicationOngoing || []).length, 0);
  const without = await kernelWith((lines) => { delete lines.medikationsplan; });
  assert.equal(without.scanButtonsHTML('medicationOngoing', 'health'), '');
  assert.equal(without.scanRead('medikationsplan', plan('MP')).ok, false);
});

test('[Format lines·Person] invented formats for one file about a person go the same way; without a line the file is refused', async () => {
  const V = await kernelWith((lines, entries) => {
    for (const id of ['xpersonenstand-geburt', 'xpersonenstand-geburt-kind']) {
      const e = plain(entries.find((m) => m.format === id));
      e.format = e.import.id = id.replace('xpersonenstand-geburt', 'sample-person');
      entries.push(e);
    }
    const s = plain(lines['xpersonenstand-geburt'].personImport);
    lines['sample-person'] = { personImport: { ...s, own: 'sample-person', other: 'sample-person-kind', document: { mime: 'text/xml', ending: '.sample' }, texts: { ...s.texts, asMine: 'btnSpeichern' } } };
  });
  const open = V.personImportModel('sample-person', CERTIFICATE);
  assert.equal(open.kind, 'open');
  assert.equal(open.formatId, 'sample-person-kind');
  assert.equal(open.labels.mine, V.STRINGS.btnSpeichern, 'the sentence comes from the line');
  const kept = V.personImportAsDocument('sample-person', CERTIFICATE);
  const entry = V.getData().mappe.find((m) => m.id === kept.mappeId);
  assert.match(entry.dateiname, /\.sample$/);
  assert.equal(entry.mime, 'text/xml');
  const without = await kernelWith((lines) => { delete lines['xpersonenstand-geburt']; });
  const before = plain(without.getData().menschen || []);
  assert.equal(without.personImportModel('xpersonenstand-geburt', CERTIFICATE).ungueltig, true);
  assert.equal(without.personImportAsDocument('xpersonenstand-geburt', CERTIFICATE), null, 'nothing is written');
  assert.deepEqual(plain(without.getData().menschen || []), before, 'nobody is added');
});

test('[Format lines·Person] the fields that tell two persons apart come from the module; without them nobody counts as the same person', async () => {
  const children = (V) => (V.getData().menschen || []).filter((m) => /Lina/.test(m.name)).length;
  const V = await kernelWith(() => {});
  V.personImportAsDocument('xpersonenstand-geburt', CERTIFICATE);
  V.personImportAsDocument('xpersonenstand-geburt', CERTIFICATE);
  assert.equal(children(V), 1);
  const without = await kernelWith((lines, entries) => {
    const mit = entries.find((m) => m.format === 'xpersonenstand-geburt-kind').import.parse.mit;
    for (const l of mit.listen) delete l.gleichesKind;
  });
  without.personImportAsDocument('xpersonenstand-geburt', CERTIFICATE);
  without.personImportAsDocument('xpersonenstand-geburt', CERTIFICATE);
  assert.equal(children(without), 2, 'two entries, nothing is merged by guess');
});

test('[Format lines·Person] an import adds only the three details about the birth to a present person, never a mark, whatever the module names', async () => {
  const V = await kernelWith((lines, entries) => {
    const parse = entries.find((m) => m.format === 'xpersonenstand-geburt-kind').import.parse.mit;
    const born = JSON.stringify(parse).includes('"birthPlace"');
    assert.ok(born, 'the module names the place of birth');
    entries.find((m) => m.format === 'xpersonenstand-geburt-kind').import.parse.mit = JSON.parse(JSON.stringify(parse).replaceAll('"birthPlace"', '"nichtMitgeben"'));
  });
  const area = 'people', list = 'childrenAndDependants';
  const plan = V.importPlan('xpersonenstand-geburt-kind', CERTIFICATE), person = plan.listen[0].eintraege[0]._person;
  assert.ok(person.nichtMitgeben, 'the changed module delivers the mark');
  const id = V.personHinzufuegen({ name: person.name });
  V.getData().sektoren[area] = { ...(V.getData().sektoren[area] || {}), [list]: [{ id: 'z1', person: { ref: id } }] };
  V.importAnwenden(plan);
  const present = V.getData().menschen.filter((m) => m.name === person.name);
  assert.equal(present.length, 1, 'the import finds the present person');
  assert.equal(present[0].birthDate, person.birthDate, 'the date of birth is added');
  assert.equal(present[0].nichtMitgeben, undefined, 'the mark is not');
});

const REQUEST = (format, ids) => ({ modulTyp: 'anfrage', anfrageVersion: 1, von: 'Probe', zweck: 'Probe', grundlage: 'Probe', vorgang: 'P-1', gestelltAm: '2026-12-23', gueltigBis: '2099-12-31',
  felder: ids.map((kennung) => ({ kennung, zweck: 'Probe', pflicht: false })), antwort: { art: 'einmalpasswort', an: 'probe@beispiel.invalid', format } });

test('[Format lines·Answer] an invented answer writes its file, asks its question and names its sections; without a line there is no file', async () => {
  const V = await kernelWith((lines) => {
    const line = plain(lines['xpersonenstand-sterbefall']);
    line.answer = { ...line.answer, ending: 'sample', fileBase: 'Sample', question: { ...line.answer.question, texts: { ...line.answer.question.texts, choice: 'btnAbbrechen' } },
      sections: [{ title: 'btnSpeichern', when: { field: 'givenName', in: ['Gerda'] }, sentences: [{ text: 'sterbefallAblageort', value: { name: 'ort', field: 'city' } }] },
        { title: 'btnAbbrechen', when: { field: 'givenName', notIn: ['Gerda'] } }] };
    lines['sample-answer'] = line;
  });
  V.sektorFeldSetzen('identity', 'givenName', 'Gerda');
  V.sektorFeldSetzen('identity', 'familyName', 'Beispiel');
  V.sektorFeldSetzen('identity', 'city', 'Probestadt');
  const ids = ['identity.givenName', 'identity.familyName', 'identity.gender', 'identity.city'];
  const m = V.answerQuestionModel(REQUEST('sample-answer', ids));
  assert.equal(m.kind, 'choice');
  assert.equal(m.text, V.STRINGS.btnAbbrechen);
  assert.equal(V.answerQuestionModel(REQUEST('sample-answer', ids.slice(0, 2))), null, 'asked only if the request asks for the field');
  const answer = async (K, format, o) => K.anfrageAntwortDatensatzGeprueft({ anfrage: REQUEST(format, ids) }, o);
  const none = await answer(V, 'sample-answer', { sensibel: false });
  assert.equal(none.zieldatei.grund, 'pflichtangabe-fehlt', 'without the mandatory detail no file');
  const ds = await answer(V, 'sample-answer', { sensibel: false, answerChoice: 'w' });
  assert.equal(ds.zieldatei.endung, 'sample');
  assert.match(ds.zieldatei.inhalt, /<familienname>Beispiel<\/familienname>/);
  assert.deepEqual(plain(V.antwortPdfModell({ von: 'Probe', anfrage: REQUEST('sample-answer', ids) }, ds).abschnitte),
    [{ titel: V.STRINGS.btnSpeichern, saetze: [V.STRINGS.sterbefallAblageort.replace('{ort}', 'Probestadt')] }]);
  const without = await kernelWith((lines) => { delete lines['xpersonenstand-sterbefall'].answer; });
  assert.deepEqual(plain(without.answerFileChannels()), []);
  assert.equal(without.answerQuestionModel(REQUEST('xpersonenstand-sterbefall', ids)), null);
  assert.equal((await answer(without, 'xpersonenstand-sterbefall', { sensibel: true })).zieldatei.grund, 'format-fehlt');
});

test('[Format lines·Build] an incomplete line stops the build', () => {
  const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
  const build = (change) => {
    const modules = VP.modulDateienFuer(VP.PRODUKTE.find((x) => x.slug === 'privat-de')).map((p) => ({ roh: read(p), basisname: path.basename(p) }));
    change(modules.find((m) => m.roh.zuordnung === 'format-angaben').roh.zeilen);
    return P.produktTextErzeugen(require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(KERN)), { modulauswahl: [], vorDepotKonfigurationInhaltFn: (l) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(l) + ';\n', unsignierteModule: modules });
  };
  assert.doesNotThrow(() => build(() => {}), 'with every line it builds');
  for (const [change, message] of [
    [(z) => { delete z.medikationsplan.feld; }, /medikationsplan\.feld/],
    [(z) => { delete z.medikationsplan.texts.apply; }, /medikationsplan\.texts\.apply/],
    [(z) => { delete z['xpersonenstand-geburt']; }, /personImport .* xpersonenstand-geburt, xpersonenstand-geburt-kind/],
    [(z) => { delete z['xpersonenstand-geburt'].personImport.texts.open; }, /personImport/],
    [(z) => { delete z['xpersonenstand-sterbefall'].answer.question.texts.note; }, /answer .* xpersonenstand-sterbefall/],
    [(z) => { z['xpersonenstand-sterbefall'].answer.counts.kinder = 'nobody'; }, /answer/],
    [(z) => { delete z['xpersonenstand-sterbefall'].pflicht; }, /pflicht .* xpersonenstand-sterbefall/],
    [(z) => { z['xpersonenstand-sterbefall'].pflicht = []; }, /pflicht .* xpersonenstand-sterbefall/],
    [(z) => { delete z['auszug-xml'].quellen.kinder_namen; }, /auszug-xml\.quellen\.kinder_namen/],
  ]) assert.throws(() => build(change), message, String(change));
});

test('[Format lines·Build] an output that would be missing without a word stops the build, one case for each statement', () => {
  const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
  const text = require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(KERN));
  const build = (change) => {
    const modules = VP.modulDateienFuer(VP.PRODUKTE.find((x) => x.slug === 'privat-de')).map((p) => ({ roh: read(p), basisname: path.basename(p) }));
    change(modules.find((m) => m.roh.zuordnung === 'format-angaben').roh.zeilen);
    return P.produktTextErzeugen(text, { modulauswahl: [], vorDepotKonfigurationInhaltFn: (l) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(l) + ';\n', unsignierteModule: modules });
  };
  assert.doesNotThrow(() => build(() => {}), 'with every line it builds');
  for (const [change, message] of [
    [(z) => { delete z['custody-cover']; }, /not built: custody-cover$/],
    [(z) => { delete z['custody-cover'].format; }, /not built: custody-cover\.format$/],
    [(z) => { z['custody-cover'].format = 'fhir-consent'; }, /not built: custody-cover\.format$/],   // a format without this task
    [(z) => { delete z['custody-cover'].mime; }, /not built: custody-cover\.mime$/],
    [(z) => { delete z.widerruf.format; }, /not built: widerruf\.format$/],
    [(z) => { delete z.widerruf.leitfaden; }, /not built: widerruf\.leitfaden$/],
    [(z) => { z.widerruf.kontext = {}; }, /not built: widerruf\.kontext$/],
    [(z) => { delete z.widerruf.ending; }, /not built: widerruf\.mime$/],
    [(z) => { delete z['third-party-declaration']; }, /not built: third-party-declaration$/],
    [(z) => { delete z['third-party-declaration'].format; }, /not built: third-party-declaration\.format$/],
    [(z) => { delete z['third-party-declaration'].base; }, /not built: third-party-declaration\.base$/],
    [(z) => { z['third-party-declaration'].terms = 'nothing'; }, /not built: third-party-declaration\.terms$/],
    [(z) => { delete z['document-view']; }, /not built: document-view$/],
    [(z) => { delete z['document-view'].mimes; }, /not built: document-view\.mimes$/],
    [(z) => { z['document-view'].mimes = []; }, /not built: document-view\.mimes$/],
    [(z) => { delete z['eu-lab'].base; }, /not built: eu-lab\.base$/],
    [(z) => { delete z['eu-lab'].package; }, /not built: eu-lab\.package$/],
    [(z) => { z['eu-lab'].personDocument = 'eu-lab.nothing'; }, /not built: eu-lab\.person-document without a row, eu-lab\.personDocument$/],
    [(z) => { delete z['eu-lab']; }, /not built: eu-lab\.person-document without a row$/],
  ]) assert.throws(() => build(change), message, String(change));
});

test('[Format lines] the kernel names none of the three formats and none of their details', () => {
  const kernel = fs.readFileSync(KERN, 'utf8');
  for (const pattern of [/_bmp|bmpKnopf|bmpD|flowBmp/, /xpsGeburt|_xps|flowXps/, /[sS]terbefall|STERBEFALL/]) assert.equal((kernel.match(pattern) || [''])[0], '', String(pattern));
});
