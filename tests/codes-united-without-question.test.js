'use strict';
/* Two coded contents that read the same: the person is not asked about a code (decision of 29.12.2026). Four cases, each on both ways, the import of a file
   and the merge of two versions, for a field of the catalogue and for a docked one:
   1. only one side has a code or a detail: it is added; 2. both have a code, two different ones: one entry, both codes; 3. two details contradict each
   other: a question that says the difference in words, and likewise two codes of one system with different official names, unless one is the broader one;
   4. two persons, institutions or documents of the same name: a question, in words what tells them apart.
   Beside them: an own text that says something else („5 mg“, „10 mg“) contradicts too; every code counts, also beside a shared one; two different numbers of a
   package stay two entries (U2-ADR-524); the order of the entries does not matter; what only adds something is added beside an open question as well.
   Nothing is dropped silently, and neither a code nor an identifier appears on the screen. All details are invented. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { changedCore } = require('./helfer/changed-core.js');

const PW = 'codes-vereint-pw', COPY = (x) => JSON.parse(JSON.stringify(x));
const DOCKED = ['housing', 'tpl_pruefcode'], DOCKED_REF = ['housing', 'tpl_pruefperson'];
const CODED = [['health', 'medicationOngoing'], ['health', 'allergiesMedicationFoodOther'], DOCKED], REF = [['people', 'spouseOrCivilPartner'], DOCKED_REF];
const DEFINITIONS = [{ sektorId: DOCKED[0], feldId: DOCKED[1], typ: 'text', label: 'Prüfcode', codeSystemId: 'pruef-liste' }, { sektorId: DOCKED_REF[0], feldId: DOCKED_REF[1], typ: 'ref', label: 'Prüfperson' },
  { sektorId: 'housing', feldId: 'tpl_pruefstelle', typ: 'ref', entitaet: 'institution', label: 'Prüfstelle' }, { sektorId: 'housing', feldId: 'tpl_pruefblatt', typ: 'ref', entitaet: 'mappe', label: 'Prüfblatt' }];
const LABELS = Object.fromEntries(DEFINITIONS.map((d) => [d.feldId, d.label]));
const SYSTEM = 'urn:pruef-system', ATC = 'http://fhir.de/CodeSystem/bfarm/atc';
// No list knows the code, so the text is what the person reads.
const chip = (code, more) => Object.assign({ text: 'Prüfstoff' }, code ? { code: { system: SYSTEM, code } } : {}, more);
// A list with names: B1.5 is a part of B1, C1 and C2 have one name, D1 is something else.
const LISTED = 'urn:pruef-amtlich', named = (o) => {
  const k = ladeKern(o);
  k.V.codeListeAnmelden('pruef-amtlich', { uri: LISTED, version: '1', nestedByPrefix: true, daten: [['B1', 'Prüfleiden'], ['B1.5', 'Prüfleiden, leicht'], ['B1.6', 'Prüfleiden, schwer'], ['C1', 'Prüfschmerz'], ['C2', 'Prüfschmerz'], ['D1', 'Prüffieber']]
    .map(([code, anzeigeName]) => ({ code, anzeigeName })) });
  return k;
};
const listed = (code, system) => ({ text: 'Prüfstoff', code: { system: system || LISTED, code } });
const kim = (id, more) => Object.assign({ id, name: 'Kim Muster' }, more);
const codes = (e) => [e.code, ...(e.weitereCodes || [])].filter(Boolean).map((c) => c.code).sort();
const ramipril = (text, more) => Object.assign({ text, code: { system: ATC, code: 'C09AA05' } }, more), bare = (v) => v.map(({ id, ...e }) => e);
const plain = (html) => html.replace(/<select[\s\S]*?<\/select>/g, '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').trim();
const SECRET = /P-[12]|\b[BCD][12]\b|E11|I10|Q-7|0555|0666|urn:|http|\bp[12]\b/;
const place = (d, [area, field]) => COPY((d.sektoren[area] || {})[field]);

const registers = (entries) => { const out = {}; for (const { register, ...e } of entries || []) if (register) (out[register] = out[register] || []).push(COPY(e)); return out; };
/* Both ways give the same answer: the question (null if there is none), the stored content without an answer, and with the answer for the other side. */
const depot = (V, at, value, persons) => V.depotNormalisieren({ schemaVersion: V.SCHEMA_VERSION, sektoren: { identity: { givenName: 'Erika', familyName: 'Muster' }, [at[0]]: { [at[1]]: COPY(value) } },
  menschen: COPY(persons || []).filter((p) => !p.register), ...registers(persons), feldDefinitionen: COPY(DEFINITIONS) });
async function byImport(at, here, file, load = ladeKern) {
  const { V, document } = load === ladeKern ? (byImport.core || (byImport.core = ladeKern())) : load({});
  const run = (choose) => {
    V.setData(depot(V, at, here.value, here.persons));
    V.akteurSelbstErklaeren('Tester');
    const plan = V.importPlan('json', JSON.stringify(depot(V, at, file.value, file.persons)));
    V.flowImportVorschau(plan);
    const html = document.getElementById('modal-inhalt').innerHTML, row = plan.zeilen.find((z) => z.sektorId === at[0] && z.feldId === at[1]);
    V.importAnwenden(plan, choose ? { alleKonflikte: true } : {});
    return { question: row.status === 'konflikt' ? { text: plain((html.match(/<li>[\s\S]*?<\/li>/g) || []).find((l) => l.includes('i-konflikt') && l.includes(row.label)) || '') } : null, stored: place(V.getData(), at), screen: plain(html) };
  };
  const open = run(false), chosen = open.question ? run(true) : open;
  return { question: open.question, screen: open.screen, left: open.stored, taken: chosen.stored };
}
async function byMerge(at, here, file, load = ladeKern) {
  const state = await (byMerge.state || (byMerge.state = (async () => {   // one common version, from which both sides of every case fork
    const base = ladeKern().V;
    await base.depotAnlegen(PW);
    base.akteurSelbstErklaeren('Anna');
    base.getData().feldDefinitionen = COPY(DEFINITIONS);
    return COPY(await base.depotSerialisieren());
  })()));
  const version = async (side, l) => {
    const { V } = l({ zusatzBindungen: ['flowFassungenDialog'] });
    await V.depotLaden(COPY(state), PW);
    V.inhaberAkteurEtablieren();
    for (const p of side.persons || []) { const { register, ...entry } = p, d = V.getData(), key = register || 'menschen'; d[key] = (d[key] || []).concat([COPY(entry)]); }
    V.sektorFeldSetzen(at[0], at[1], COPY(side.value), side.mark);
    return V;
  };
  const other = await version(file, ladeKern), result = {};
  for (const [name, answer] of [['left', null], ['taken', 'alt']]) {
    if (answer && !result.question) { result.taken = result.left; break; }
    const V = await version(here, load), v = V.fassungenVergleichen(COPY(other.getData()), V.getData());
    let html = '';
    V.ui.modal = (m) => { html = m.koerperHTML; };
    V.__zusatz.flowFassungenDialog(v, () => {});
    const label = LABELS[at[1]] || V.feldDefFuer(at[0], at[1]).label;
    const catalogue = v.konflikte.find((z) => z.sektorId === at[0] && z.feldId === at[1]);
    const docked = (v.eintraege || []).find((z) => z.art === 'frage' && z.ort.pfad && z.ort.pfad[1] === at[0] && z.ort.pfad[2] === at[1]);
    const key = catalogue ? at.join('/') : docked && docked.key;
    if (name === 'left') Object.assign(result, { question: key ? { text: plain((html.match(/<li>[\s\S]*?<\/li>/g) || []).find((l) => l.includes(label)) || '') } : null, screen: plain(html) });
    V.fassungenZusammenfuehren(v, answer && key ? { [key]: answer } : {});
    result[name] = place(V.getData(), at);
    result[name + 'Mark'] = COPY(V.getData().urheberschaft[at[0]][at[1]].at(-1));
  }
  return result;
}
const WAYS = [['import', byImport], ['merge', byMerge]];

for (const [way, run] of WAYS) {
  test('[Codes united·1·' + way + '] a code or a detail on one side only is added without a question, whichever side has it', async () => {
    for (const at of CODED) for (const [a, b] of [[chip('P-1'), chip()], [chip('P-1', { dosis: '1-0-1' }), chip('P-1')], [chip('P-1', { weitereCodes: [{ system: SYSTEM, code: 'Q-7' }] }), chip(null, { strength: '500 mg' })]]) {
      const all = Object.assign({}, b, a);
      for (const [x, y] of [[a, b], [b, a]]) {
        const r = await run(at, { value: [x] }, { value: [y] }), said = at.join('.') + ' ' + JSON.stringify([x, y]);
        assert.equal(r.question, null, said);
        assert.equal(r.left.length, 1, said);
        const { id, code, ...stored } = r.left[0], { code: wanted, ...rest } = all;
        assert.deepEqual([stored, code.code], [rest, wanted.code], said);
        assert.doesNotMatch(r.screen, SECRET);
      }
    }
  });
  test('[Codes united·2·' + way + '] two different codes behind the same name: one entry with both codes, no question', async () => {
    for (const at of CODED) {
      const r = await run(at, { value: [chip('P-1')] }, { value: [chip('P-2')] });
      assert.equal(r.question, null, at.join('.'));
      assert.deepEqual(r.left.map((e) => [e.text, codes(e)]), [['Prüfstoff', ['P-1', 'P-2']]], at.join('.'));
      assert.doesNotMatch(r.screen, SECRET);
    }
  });
  test('[Codes united·2·' + way + ' · official names] another system, the same name, a broader code, or a name no list knows: no question, both codes stay', async () => {
    for (const at of [CODED[1], DOCKED]) for (const [x, y] of [[listed('B1'), listed('B1.5')], [listed('B1.5'), listed('B1')], [listed('C1'), listed('C2')], [listed('B1'), listed('Z9')], [listed('B1'), listed('D1', SYSTEM)]]) {
      const r = await run(at, { value: [x] }, { value: [y] }, named), said = at.join('.') + ' ' + JSON.stringify([x.code, y.code]);
      assert.equal(r.question, null, said);
      assert.deepEqual(r.left.map(codes), [[x.code.code, y.code.code].sort()], said);
    }
  });
  test('[Codes united·3·' + way + ' · official names] two codes of one system with different official names: a question with both names, never the code', async () => {
    const ICD = 'http://fhir.de/CodeSystem/bfarm/icd-10-gm', { V } = ladeKern(), name = (code) => V.liesCodeListe('icd10').daten.find((d) => d.code === code).anzeigeName;
    for (const [at, x, y, words] of [[DOCKED, listed('B1'), listed('D1'), ['Prüfleiden', 'Prüffieber']], [['health', 'chronicConditionsDiagnoses'], listed('E11.90', ICD), listed('I10.90', ICD), [name('E11.90'), name('I10.90')]]]) {
      const r = await run(at, { value: [x] }, { value: [y] }, named);
      assert.ok(r.question && words.every((w) => r.question.text.includes(w)), JSON.stringify([r.question, words]));
      assert.doesNotMatch(r.question.text, SECRET);
      assert.deepEqual([r.left.map(codes), r.taken.map(codes)], [[[x.code.code]], [[y.code.code]]]);
    }
  });
  test('[Codes united·3·' + way + '] two details that contradict each other: a question in words, and only the answer changes something', async () => {
    const here = [chip('P-1', { strength: '500 mg' })], file = [chip('P-2', { strength: '850 mg' })];
    for (const at of CODED) {
      const r = await run(at, { value: here }, { value: file }), text = r.question && r.question.text;
      assert.ok(text, at.join('.'));
      assert.ok(/500 mg/.test(text) && /850 mg/.test(text), text);
      assert.doesNotMatch(text, SECRET);
      assert.deepEqual([bare(r.left), bare(r.taken)], [here, file], at.join('.'));
    }
  });
  test('[Codes united·4·' + way + '] two persons of the same name: what tells them apart, or that another person is meant', async () => {
    const { STRINGS } = ladeKern().V;
    for (const at of REF) {
      const told = await run(at, { value: { ref: 'p1' }, persons: [kim('p1', { birthDate: '1961-04-03' })] }, { value: { ref: 'p2' }, persons: [kim('p2', { birthDate: '1988-11-20' })] });
      assert.ok(told.question && /03\.04\.1961/.test(told.question.text) && /20\.11\.1988/.test(told.question.text), at.join('.') + ' ' + JSON.stringify(told.question));
      const bare = await run(at, { value: { ref: 'p1' }, persons: [kim('p1')] }, { value: { ref: 'p2' }, persons: [kim('p2')] });
      assert.equal(bare.question.text.split('(' + STRINGS.importOtherPerson + ')').length, 2, bare.question.text);
      assert.doesNotMatch(told.question.text + bare.question.text, SECRET);
      assert.deepEqual([bare.left, bare.taken], [{ ref: 'p1' }, { ref: 'p2' }]);
    }
  });
  test('[Codes united·4·' + way + ' · institution and document] the sentence says what kind of entry is meant', async () => {
    const { STRINGS } = ladeKern().V;
    for (const [field, register, sentence] of [['tpl_pruefstelle', 'institutionen', STRINGS.importOtherInstitution], ['tpl_pruefblatt', 'mappe', STRINGS.importOtherDocument]]) {
      const both = ['p1', 'p2'].map((id) => ({ register, id, name: 'Musterhaus', beschriftung: 'Musterhaus' }));   // both stand in the depot, which knows their names
      const side = (id) => ({ value: { ref: id }, persons: both }), r = await run(['housing', field], side('p1'), side('p2'));
      assert.ok(r.question && r.question.text.split('(' + sentence + ')').length === 2, field + ' ' + JSON.stringify(r));
      assert.doesNotMatch(r.question.text, SECRET);
    }
  });
  test('[Codes united·text·' + way + '] a stored text that says something else is asked with both texts, although the list has one name for both', async () => {
    const at = CODED[0], here = [ramipril('Ramipril 5 mg Tabletten')];
    for (const [file, words] of [[ramipril('Ramipril 10 mg Tabletten', { dosis: '1-0-0' }), ['5 mg', '10 mg', '1-0-0']], [ramipril('Ramipril 10 mg Tabletten'), ['5 mg', '10 mg']], [ramipril('Ramipril', { strength: '10 mg' }), ['5 mg', '10 mg']]]) {
      const r = await run(at, { value: here }, { value: [file] });
      assert.ok(r.question && words.every((w) => r.question.text.includes(w)), JSON.stringify([file, r.question]));
      assert.deepEqual([bare(r.left), bare(r.taken)], [here, [file]], 'the intake of the one is not put to the strength of the other');
    }
    const name = await run(at, { value: here }, { value: [ramipril('ramipril', { dosis: '1-0-0' })] });   // the text of the file is only the name of the list
    assert.equal(name.question, null);
    assert.deepEqual(bare(name.left), [ramipril('Ramipril 5 mg Tabletten', { dosis: '1-0-0' })]);
  });
  test('[Codes united·every code·' + way + '] a shared or a broader code does not cancel the contradiction of two others', async () => {
    const more = (first, ...others) => Object.assign(first, { weitereCodes: others.map((code) => ({ system: LISTED, code })) });
    for (const [x, y] of [[more(chip('P-1'), 'B1'), more(chip('P-1'), 'D1')], [more(listed('B1'), 'B1.5'), listed('B1.6')], [more(listed('B1'), 'B1.5'), more(listed('B1'), 'B1.6')]]) {
      const r = await run(DOCKED, { value: [x] }, { value: [y] }, named);
      assert.ok(r.question, JSON.stringify([x, y]));
      assert.doesNotMatch(r.question.text, SECRET);
      assert.deepEqual([r.left.map(codes), r.taken.map(codes)], [[codes(x)], [codes(y)]]);
    }
  });
  test('[Codes united·without a text·' + way + '] an entry with a code and no text is not passed over', async () => {
    const nameless = { code: { system: ATC, code: 'C09AA05' } };
    const r = await run(CODED[0], { value: [chip('P-1')] }, { value: [chip('P-1'), nameless] });
    assert.ok(r.question, JSON.stringify(r));
    assert.ok(/Ramipril/.test(r.question.text), r.question.text);
    assert.equal(r.taken.length, 2);
  });
  test('[Codes united·package·' + way + '] two numbers of a package stay two entries without a question, and a second time nothing is added', async () => {
    const at = CODED[0], a = chip('P-1', { pzn: '0555' }), b = chip('P-1', { pzn: '0666' });
    const r = await run(at, { value: [a] }, { value: [b] });
    assert.equal(r.question, null);
    assert.deepEqual(bare(r.left), [a, b], 'each number at its own entry, and no code more');
    const again = await run(at, { value: [a, b] }, { value: [b] });
    assert.equal(again.question, null);
    assert.deepEqual(bare(again.left), [a, b]);
  });
  test('[Codes united·order·' + way + '] the entries are matched whatever their order', async () => {
    for (const at of CODED) {
      const other = { text: 'Prüfmittel' }, r = await run(at, { value: [chip('P-1'), other] }, { value: [Object.assign({ note: 'nüchtern' }, other), chip('P-2')] });
      assert.equal(r.question, null, at.join('.'));
      assert.deepEqual(r.left.map((e) => [e.text, codes(e), e.note]), [['Prüfstoff', ['P-1', 'P-2'], undefined], ['Prüfmittel', [], 'nüchtern']], at.join('.'));
    }
  });
  test('[Codes united·beside a question·' + way + '] what only adds something is added with either answer, and the question names every contradiction', async () => {
    const other = (more) => Object.assign({ text: 'Prüfmittel' }, more);
    const here = [chip('P-1', { strength: '500 mg', dosis: '1-0-0', reason: 'Prüfgrund' }), other()], file = [chip('P-1', { strength: '850 mg', dosis: '0-0-1' }), other({ note: 'nüchtern', code: { system: SYSTEM, code: 'P-2' } })];
    for (const at of [CODED[0], DOCKED]) {
      const r = await run(at, { value: here }, { value: file });
      assert.ok(r.question && ['500 mg', '850 mg', '1-0-0', '0-0-1', 'Prüfgrund'].every((w) => r.question.text.includes(w)), JSON.stringify(r.question));
      assert.doesNotMatch(r.question.text, SECRET);
      assert.deepEqual([bare(r.left), bare(r.taken)].map((v) => v.map((e) => [e.text, e.strength, e.note, codes(e)])),
        [[['Prüfstoff', '500 mg', undefined, ['P-1']], ['Prüfmittel', undefined, 'nüchtern', ['P-2']]], [['Prüfstoff', '850 mg', undefined, ['P-1']], ['Prüfmittel', undefined, 'nüchtern', ['P-2']]]]);
    }
  });
  test('[Codes united·several·' + way + '] several entries of one name: each finds its own, and an open one is asked', async () => {
    const at = CODED[0], a = chip('P-1', { strength: '500 mg' }), b = chip('P-1', { strength: '850 mg' });
    const r = await run(at, { value: [a, b] }, { value: [b, Object.assign({ dosis: '1-0-0' }, a)] });
    assert.equal(r.question, null);
    assert.deepEqual(r.left.map((e) => [e.strength, e.dosis]), [['500 mg', '1-0-0'], ['850 mg', undefined]]);
    const open = await run(at, { value: [a, b] }, { value: [chip('P-1', { dosis: '1-0-0' }), chip('P-1', { dosis: '0-0-1' })] });
    assert.ok(open.question, 'which entry the intake belongs to is not guessed');
    assert.deepEqual(open.left.map((e) => [e.strength, e.dosis]), [['500 mg', undefined], ['850 mg', undefined]]);
  });
  test('[Codes united·Red proof·' + way + '] without the union, and without the words for the difference, the probe notices it', async () => {
    const changed = (rule, instead) => (o) => changedCore(rule, instead, (c) => ladeKern({ ...o, ...c }));
    const asked = await run(CODED[0], { value: [chip('P-1')] }, { value: [chip('P-2')] }, changed('  if (!_codedContent(field, present, incoming)) return null;\n', '  return null;\n'));
    assert.ok(asked.question, 'case 1 and 2');
    const lost = await run(CODED[0], { value: [chip('P-1')] }, { value: [chip('P-2')] }, changed('  if (more.length) out.weitereCodes =', '  if (false) out.weitereCodes ='));
    assert.deepEqual(codes(lost.left[0]), ['P-1'], 'case 2: a code lost');
    const silent = await run(CODED[0], { value: [chip('P-1', { strength: '500 mg' })] }, { value: [chip('P-1', { strength: '850 mg' })] }, changed('const against = details.filter((k) => !lacking.includes(k) && !same(k)), codes', 'const against = [], codes'));
    assert.equal(silent.question, null, 'case 3');
    const mixed = await run(DOCKED, { value: [listed('B1')] }, { value: [listed('D1')] }, (o) => changedCore("codes.some((o) => _codesApart(o, c)))) against.push('code');", "false)) against.push('code');", (c) => named({ ...o, ...c })));
    assert.equal(mixed.question, null, 'case 3: two official names');
    const text = await run(CODED[0], { value: [ramipril('Ramipril 5 mg Tabletten')] }, { value: [ramipril('Ramipril 10 mg Tabletten')] }, changed("  if (_textContradicts(present, incoming)) against.unshift('text');\n", ''));
    assert.equal(text.question, null, 'an own text');
    const pack = await run(CODED[0], { value: [chip('P-1', { pzn: '0555' })] }, { value: [chip('P-1', { pzn: '0666' })] }, changed('_entryKeys((k) => k.apart || [])', '[]'));
    assert.ok(pack.question, 'the number of a package');
    const mute = await run(REF[0], { value: { ref: 'p1' }, persons: [kim('p1')] }, { value: { ref: 'p2' }, persons: [kim('p2')] }, changed("{ difference } : { another: field.entitaet || 'person' };", '{ difference } : {};'));
    assert.ok(!mute.question.text.includes(ladeKern().V.STRINGS.importOtherPerson), 'case 4');
  });
}

test('[Codes united·where it stands] only a code more: the row stays under "already present"; a detail one can read: under "new"', () => {
  const { V, document } = ladeKern(), at = CODED[0];
  const row = (file) => {
    V.setData(depot(V, at, [chip('P-1')]));
    V.akteurSelbstErklaeren('Tester');
    const plan = V.importPlan('json', JSON.stringify(depot(V, at, [file])));
    V.flowImportVorschau(plan);
    const z = plan.zeilen.find((x) => x.feldId === at[1]), html = document.getElementById('modal-inhalt').innerHTML;
    V.importAnwenden(plan, {});
    return { status: z.status, html, stored: place(V.getData(), at)[0] };
  };
  const code = row(chip('P-2')), { STRINGS } = V;
  assert.deepEqual([code.status, codes(code.stored)], ['gleich', ['P-1', 'P-2']]);
  assert.ok(code.html.includes(STRINGS.importGleichTitel) && !code.html.includes(STRINGS.importNeuTitel));
  for (const [detail, said] of [[{ dosis: '1-0-0' }, '1-0-0'], [{ pzn: '0555' }, '0555'], [{ endDate: '2027-03-01' }, '01.03.2027']]) {
    const r = row(chip('P-1', detail));
    assert.equal(r.status, 'neu', said);
    assert.ok(r.html.includes(STRINGS.importNeuTitel) && plain(r.html).includes(said), said + ' ' + plain(r.html));
  }
});

test('[Codes united·protection] the file holds the field back: what it adds is held back here too, although the field was released', async () => {
  const at = CODED[0], mark = (d, yes) => Object.assign(d, { sensibelFelder: { [at[0]]: { [at[1]]: yes } } });
  const kept = (core, file) => {
    const { V } = core;
    V.setData(mark(depot(V, at, [chip('P-1', { strength: '500 mg' })]), false));
    V.akteurSelbstErklaeren('Tester');
    V.importAnwenden(V.importPlan('json', JSON.stringify(mark(depot(V, at, file), true))), {});
    return V.getData().sensibelFelder[at[0]][at[1]];
  };
  const adds = [chip('P-1', { strength: '500 mg', note: 'nüchtern' })];
  assert.equal(kept(ladeKern(), adds), true);
  assert.equal(kept(ladeKern(), [chip('P-1', { strength: '500 mg' })]), false, 'nothing came in: the own release stays');
  assert.equal(changedCore('      note(z, true);\n', '      note(z, null);\n', (c) => kept(ladeKern(c), adds)), false, 'red proof');
});

test('[Codes united·origin] what a checked certificate adds beside an own detail does not make the entry a checked one', () => {
  const at = CODED[0], stamp = (core) => {
    const { V } = core;
    V.setData(depot(V, at, [chip('P-1')]));
    V.akteurSelbstErklaeren('Tester');
    const plan = V.importPlan('json', JSON.stringify(depot(V, at, [chip('P-2', { note: 'nüchtern' })])));
    plan.signiert = true;
    V.importAnwenden(plan, {});
    return V.getData().urheberschaft[at[0]][at[1]].at(-1);
  };
  const own = stamp(ladeKern());
  assert.equal(own.eingabeArt, 'import');
  assert.ok(!('verifiziert' in own) && !('bestaetigtVon' in own), JSON.stringify(own));
  assert.equal(changedCore('own = { eingabeArt: extra.eingabeArt, quelle: extra.quelle };', 'own = extra;', (c) => stamp(ladeKern(c))).verifiziert, true, 'red proof');
});

test('[Codes united·origin·answer] the answer for a checked certificate marks the content as checked only if it is exactly the content of the certificate', () => {
  const at = CODED[0], stamp = (core, here, file) => {
    const { V } = core;
    V.setData(depot(V, at, here));
    V.akteurSelbstErklaeren('Tester');
    const plan = V.importPlan('json', JSON.stringify(depot(V, at, file)));
    plan.signiert = true;
    assert.equal(plan.zeilen.find((z) => z.feldId === at[1]).status, 'konflikt');
    V.importAnwenden(plan, { alleKonflikte: true });
    return { mark: V.getData().urheberschaft[at[0]][at[1]].at(-1), stored: place(V.getData(), at) };
  };
  const other = (more) => Object.assign({ text: 'Prüfmittel' }, more), low = chip('P-1', { strength: '500 mg' }), high = chip('P-1', { strength: '850 mg' });
  // An own detail, an own code or an own entry stands beside what the certificate says.
  for (const [here, file] of [[[low, other({ dosis: '1-0-0' })], [high, other()]], [[low, other({ code: { system: SYSTEM, code: 'P-2' } })], [high, other()]],
    [[low, Object.assign(other(), { pzn: '0555' }), Object.assign(other(), { pzn: '0666' })], [high, Object.assign(other(), { pzn: '0666' })]]]) {
    const r = stamp(ladeKern(), here, file);
    assert.equal(r.stored[0].strength, '850 mg');
    assert.ok(!('verifiziert' in r.mark) && !('bestaetigtVon' in r.mark), JSON.stringify([here, r.mark]));
  }
  for (const [here, file] of [[[low], [high]], [[low, other()], [other(), high]]]) assert.equal(stamp(ladeKern(), here, file).mark.verifiziert, true, 'all of it stands in the certificate: ' + JSON.stringify(file));
  const mixed = changedCore('value !== z.supplement && _sameEntries(value, z.ofFile)', 'true', (c) => stamp(ladeKern(c), [low, other({ dosis: '1-0-0' })], [high, other()]));
  assert.equal(mixed.mark.verifiziert, true, 'red proof');
});

test('[Codes united·origin·form] the certificate brings the docked field in another form: the answer takes exactly its content, and only that is checked', () => {
  const at = DOCKED, inFile = [chip('P-1')], take = (core) => {
    const { V } = core;
    V.setData(depot(V, at, [chip('P-1', { dosis: '1-0-0' })]));
    V.akteurSelbstErklaeren('Tester');
    const file = depot(V, at, inFile), def = file.feldDefinitionen.find((d) => d.feldId === at[1]);
    delete def.codeSystemId;   // the newer edition of the template has the field without its list
    const plan = V.importPlan('json', JSON.stringify(file)), row = plan.zeilen.find((z) => z.feldId === at[1]);
    plan.signiert = true;
    assert.deepEqual([row.status, row.formOfFile], ['konflikt', true]);
    V.importAnwenden(plan, { alleKonflikte: true });
    return { stored: bare(place(V.getData(), at)), mark: V.getData().urheberschaft[at[0]][at[1]].at(-1) };
  };
  const r = take(ladeKern());
  assert.deepEqual(r.stored, inFile);
  assert.equal(r.mark.verifiziert, true);
  assert.equal(changedCore('keep(rows, (z) => (z.ofFile === undefined ? z.neuWert : z.ofFile), false);', 'keep(rows, (z) => z.neuWert, false);', (c) => take(ladeKern(c))).stored[0].dosis, '1-0-0', 'red proof');
});

test('[Codes united·origin·merge] a checked mark here does not cover what the merge brings in, for a field of the catalogue and for a docked one', async () => {
  const here = [chip('P-1', { strength: '500 mg' })], mark = { verifiziert: true }, unmarked = (m, said) => { assert.equal(m.eingabeArt, 'fassungs-merge', said); assert.ok(!('verifiziert' in m) && !('bestaetigtVon' in m), said + ' ' + JSON.stringify(m)); };
  for (const at of [CODED[0], DOCKED]) {
    const adds = await byMerge(at, { value: here, mark }, { value: [chip('P-1', { strength: '500 mg', note: 'nüchtern' })] });
    assert.equal(adds.left[0].note, 'nüchtern');
    unmarked(adds.leftMark, 'added ' + at.join('.'));
    const answer = await byMerge(at, { value: here, mark }, { value: [chip('P-1', { strength: '850 mg' })] });
    assert.equal(answer.taken[0].strength, '850 mg');
    unmarked(answer.takenMark, 'answered ' + at.join('.'));
    assert.equal(answer.leftMark.verifiziert, true, 'nothing written, the mark stays');
  }
  const bare = await byMerge(DOCKED, { value: here, mark }, { value: [chip('P-1', { strength: '850 mg' })] }, (o) => changedCore('  if (ofArea && _angabeDef(z)) urheberschaftAnhaengen(s, f, extra);\n', '', (c) => ladeKern({ ...o, ...c })));
  assert.equal(bare.takenMark.verifiziert, true, 'red proof');
});

test('[Codes united·output] a recipient gets the codes of both sides at one entry, and no number of a package', async () => {
  const { V } = ladeKern(), at = CODED[0];
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Tester');
  const out = (here, file) => {
    V.sektorFeldSetzen(at[0], at[1], COPY(here));
    V.importAnwenden(V.importPlan('json', JSON.stringify(depot(V, at, file))), {});
    return V.fhirIpsBundle(new Date('2026-12-29T12:00:00Z'), { sensibel: true }).entry.map((e) => e.resource).filter((x) => x.resourceType === 'MedicationStatement').map((m) => m.medicationCodeableConcept.coding.map((c) => c.code));
  };
  assert.deepEqual(out([chip('P-1')], [chip('P-2')]), [['P-1', 'P-2']]);
  const packs = out([chip('P-1', { pzn: '0555' })], [chip('P-1', { pzn: '0666' })]);
  assert.deepEqual(packs, [['P-1'], ['P-1']]);
});
