'use strict';
/* The steps of the upgrade chain stand in the core, the areas, fields and values they concern in the module altbestand-stufen (24.12.2026, U2-ADR-108).
   A missing or wrong statement: a depot of an earlier version stays as it was and is read only; a present depot opens as ever.
   The product build and the build of the reader stop when a row of the tables is missing or turned. Invented names work without a change of the core. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { cases, depot, TEXT, SITUATION } = require('./fixtures/upgrade-steps/cases.js');
const { chain, once, without } = require('./fixtures/upgrade-steps/run.js');
const { PLACE } = require('./fixtures/upgrade-steps/former-chain.js');
const { testProduktText } = require('./produkt-test-backen.js');
const { listenFuellen } = require('../tools/lib/ab-werk-listen.js');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const { PRODUKTE, modulDateienFuer } = require('../tools/lib/vier-produkte.js');
const { mitEigenenModulen } = require('../tools/lib/lese-fertigen.js');
const P = require('../tools/lib/produkt-text-erzeugen.js');

const REPO = path.join(__dirname, '..');
const source = (name) => listenFuellen(mitBibliothekenLesen(path.join(REPO, name)));
const KERNEL = source('vivodepot.html');
const FULL = testProduktText(KERNEL, { slug: 'privat-de' });
const TABLE = JSON.parse(fs.readFileSync(path.join(REPO, 'tools/inhalt-module/altbestand-stufen-inhalt-modul.json'), 'utf8')).eintraege;
const copy = (x) => JSON.parse(JSON.stringify(x));
const PASSWORD = 'upgrade-steps-2026!';
const withTable = (change) => FULL.replace(PLACE, (_, a, modules, c) => a + JSON.stringify(JSON.parse(modules).flatMap((m) => {
  if (m.inhalt !== 'altbestand-stufen') return [m];
  const entries = change(copy(m.eintraege));
  return entries ? [{ ...m, eintraege: entries }] : [];
})) + c);

/* Every incomplete or wrong table that the guard lets pass, or that changes the depot; empty when it stops them all. */
function acceptedTables(k, old, untouched) {
  const accepted = []; let tried = 0;
  const refused = (where) => { tried += 1; if (k.extra._altbestandVollstaendig() !== false || k.run(old) !== untouched) accepted.push(where); };
  for (const [stage, steps] of Object.entries(k.table.stufen)) {
    for (const value of [undefined, [], {}, null]) { k.table.stufen[stage] = value; refused(stage + ' is ' + JSON.stringify(value)); }
    k.table.stufen[stage] = steps;
    steps.forEach((step, i) => {
      for (const name of Object.keys(step)) {
        const before = step[name];
        const optional = ['prefix', 'then', 'blankToReference'].includes(name) || (name === 'list' && step.step === 'textToInstitution');
        for (const value of [undefined, '', 7, [], {}, ['']]) {
          if (value === undefined && optional) continue;   // the red proof of the comparison holds these
          if (value === undefined) delete step[name]; else step[name] = value;
          refused(stage + '[' + i + '].' + name + ' is ' + JSON.stringify(value));
        }
        step[name] = before;
      }
      step.unknown = 'x'; refused(stage + ' with an unknown statement'); delete step.unknown;
    });
  }
  for (const [section, names] of Object.entries({
    instrument: ['typ', 'sektorId', 'liste', 'listeNeu', 'typFeld', 'typFeldNeu', 'artFeld'], listeAusFeldern: ['sektorId', 'artFeld', 'artAls', 'refFeld', 'liste', 'felder'],
    kiVerfuegung: ['typ', 'typFeld', 'sektorId', 'feldId', 'von', 'nach', 'liste', 'notizFeld', 'angabeForm', 'unterfelder'], bereichUmzug: ['von', 'nach', 'felder'],
    modulAbgeloest: ['id', 'idStufe81'], anschrift: ['sektorId', 'street', 'town', 'personLine'],
  })) for (const name of names) { const before = k.table[section][name]; delete k.table[section][name]; refused(section + '.' + name); k.table[section][name] = before; }
  if (tried <= 300) accepted.push('only ' + tried + ' tables tried');
  return accepted;
}

test('[Upgrade steps·Guard] a missing step, a missing or a wrong statement stops the chain before the first stage', () => {
  const k = chain(FULL);
  const old = depot(24, 'text');
  const untouched = 'stopped ' + JSON.stringify(old);
  assert.match(k.run(old), /^done /, 'counter-check: complete');
  assert.deepEqual(acceptedTables(k, old, untouched), []);
  assert.match(k.run(old), /^done /, 'counter-check: put back');
});

test('[Upgrade steps·Present depot] without the module nothing is thrown, nothing goes, no key without a name appears', () => {
  const full = chain(FULL);
  for (const text of [withTable(() => null), withTable((t) => { delete t.stufen; return t; }), withTable((t) => { t.stufen['57'] = [{ step: 'emptyTexts' }]; return t; })]) {
    const k = chain(text);
    const present = k.V.leeresDepot();
    present.sektoren.identity = { givenName: 'Maria' };
    for (const [id, fields] of Object.entries(TEXT)) present.sektoren[id] = copy(fields);   // also what an earlier version left lying there
    present.situationen = { hauskauf: copy(SITUATION) };
    const result = k.run(present);
    assert.match(result, /^done /);
    assert.doesNotMatch(result, /"undefined/);
    const after = JSON.parse(result.slice(5)), complete = full.run(present);
    // The stages with a table of their own and the move of the two dates of the supplies into a validity still work: then the text stands elsewhere.
    for (const [id, fields] of Object.entries(TEXT)) for (const [f, t] of Object.entries(fields)) {
      if (id === 'krisenvorsorge' || k.table) for (const one of [].concat(t).map((x) => JSON.stringify(x).slice(1, -1))) assert.ok(result.includes(one) || !complete.includes(one), id + '.' + f); else assert.deepEqual(after.sektoren[id][f], t, id + '.' + f);
    }
    if (k.table) for (const t of Object.values(SITUATION)) assert.ok(result.includes(JSON.stringify(t)), t); else assert.deepEqual(after.situationen.hauskauf, SITUATION);
    const plain = k.V.leeresDepot(); plain.sektoren.identity = { givenName: 'Maria' };
    assert.equal(k.run(plain), full.run(plain), 'a present depot is the same with and without the module');
  }
});

/* A product need not have the areas a stage writes into: the names come from the table of the stages, never from the areas of the product. */
test('[Upgrade steps·Product without the areas·Rot-Beweis] every stage raises every depot, nothing is thrown and no entry is missing', () => {
  const full = chain(FULL), all = cases(full.V.SCHEMA_VERSION_AKTUELL);
  const texts = (x, out = []) => { if (typeof x === 'string') { if (x.trim()) out.push(x); } else if (x && typeof x === 'object') for (const [key, v] of Object.entries(x)) if (key !== 'sektorId' && key !== 'feldId') texts(v, out); return out; };   // the names in a reference of a document are no entry
  const missing = (d, result) => [...new Set(texts([d.sektoren, d.situationen, d.menschen, d.dokumente]))].filter((t) => !result.includes(JSON.stringify(t).slice(1, -1)));
  const known = all.map(([, d]) => missing(d, full.run(d)));
  const look = (text) => {
    const k = chain(text), found = { stopped: [], missing: [] };
    all.forEach(([name, d], i) => {
      const result = k.run(d);
      if (!result.startsWith('done ')) found.stopped.push(name);
      const more = missing(d, result).filter((t) => !known[i].includes(t));
      if (more.length) found.missing.push(name + ': ' + more.join(', '));
    });
    return found;
  };
  for (const what of ['areas', 'lists']) assert.deepEqual(look(without(FULL, what)), { stopped: [], missing: [] }, 'without ' + what);
  const fromTheArea = once(FULL, 'new Set(), null, _instrument.typFeldNeu, ziel)', 'new Set(), null, instrumentTypeField(), ziel)');
  assert.deepEqual(look(fromTheArea), { stopped: [], missing: [] }, 'counter-check: with the areas the key of the area does it too');
  const red = look(without(fromTheArea, 'areas'));
  assert.ok(red.stopped.length + red.missing.length > 50, 'red proof: without the areas the key of the area fails: ' + JSON.stringify([red.stopped.length, red.missing.length]));
});

function failingSteps(by) {
  return Object.entries(by).flatMap(([step, check]) => { try { check(); return []; } catch (e) { return [step + ': ' + e.message]; } });
}

test('[Upgrade steps·Module] invented names work in every step without a change of the core', () => {
  const { extra } = chain(FULL);
  const run = (area, step, situations) => {
    const d = { sektoren: { zona: area, otra: { numero: 'a 1' } }, situationen: situations || {} };
    assert.equal(typeof extra._UPGRADE_STEPS[step.step].run, 'function', step.step);
    extra._UPGRADE_STEPS[step.step].run(d, step, () => ({ typ: 'auswahl', optionen: [{ wert: 'uno', label: 'Eins' }] }));
    const plain = copy(d); JSON.stringify(plain, (k, v) => { if (v && typeof v === 'object' && !Array.isArray(v)) delete v.id; return v; });
    return plain;
  };
  const zona = (area, step) => run(area, { area: 'zona', ...step }).sektoren.zona;
  const by = {
    codeToText: () => assert.deepEqual(zona({ a: { anzeigeName: 'Eins', system: 's', code: 'c' } }, { step: 'codeToText', fields: ['a'] }), { a: 'Eins' }),
    referenceToList: () => assert.deepEqual(zona({ a: 'Eva' }, { step: 'referenceToList', field: 'a' }), { a: [{ ref: '', override: 'Eva' }] }),
    referencesToRows: () => assert.deepEqual(zona({ a: 'Eva', b: '' }, { step: 'referencesToRows', list: 'l', fields: ['a', 'b'], as: 'quien', blank: 'que' }), { l: [{ quien: { ref: '', override: 'Eva' }, que: '' }] }),
    fieldsToRows: () => assert.deepEqual(zona({ p_a: 'x', p_b: 'y' }, { step: 'fieldsToRows', list: 'l', prefix: 'p_', rows: [{ parte: 'p_a' }] }), { l: [{ parte: 'x' }] }),
    textsToRow: () => assert.deepEqual(zona({ a: 'x', b: 7 }, { step: 'textsToRow', list: 'l', fields: { uno: 'a', dos: 'b' } }), { l: [{ uno: 'x' }] }),
    textToRow: () => assert.deepEqual(zona({ a: ' x ' }, { step: 'textToRow', field: 'a', as: 'uno' }), { a: [{ uno: 'x' }] }),
    valueToRows: () => assert.deepEqual(zona({ a: 7 }, { step: 'valueToRows', field: 'a', as: 'uno' }), { a: [] }),
    valueToChip: () => assert.deepEqual(zona({ a: 'x, y' }, { step: 'valueToChip', fields: ['a'] }), { a: [{ text: 'x, y' }] }),
    splitContact: () => assert.deepEqual(zona({ a: '030 1 a@example.org' }, { step: 'splitContact', field: 'a', mail: 'm', list: 'l' }), { a: '030 1', m: 'a@example.org' }),
    renameRowParts: () => assert.deepEqual(zona({ l: [{ x: 1 }], t: 'Tom' }, { step: 'renameRowParts', list: 'l', parts: [['x', 'y']], text: 't', as: 'nota' }), { l: [{ y: 1 }, { nota: 'Tom' }] }),
    textToInstitution: () => {
      const d = run({ a: 'Casa' }, { step: 'textToInstitution', area: 'zona', field: 'a' });
      assert.deepEqual(d.institutionen, [{ name: 'Casa' }]); assert.match(d.sektoren.zona.a.ref, /./);
    },
    moveToEmptyField: () => assert.deepEqual(zona({ a: 'x', b: '' }, { step: 'moveToEmptyField', from: 'a', to: 'b' }), { b: 'x' }),
    textToOptions: () => assert.deepEqual(zona({ a: 'Eins' }, { step: 'textToOptions', field: 'a' }), { a: 'uno' }),
    noDateAside: () => assert.deepEqual(zona({ a: 'bald' }, { step: 'noDateAside', fields: ['a'] }), { a: '', a_frueher: 'bald' }),
    textAside: () => assert.deepEqual(zona({ a: 'x' }, { step: 'textAside', field: 'a' }), { a: [], a_frueher: 'x' }),
    textToChoice: () => assert.deepEqual(zona({ a: 'Eins' }, { step: 'textToChoice', field: 'a' }), { a: 'uno' }),
    emptyTexts: () => assert.deepEqual(zona({ a: 'x' }, { step: 'emptyTexts', fields: ['a', 'b'] }), { a: 'x', b: '' }),
    situationTextAside: () => assert.deepEqual(run({}, { step: 'situationTextAside', situationId: 's', field: 'a', then: ['b'] }, { s: { a: 'x' } }).situationen.s, { a_frueher: 'x', b: '' }),
    mergeSameNumber: () => {
      const step = { step: 'mergeSameNumber', field: 'a', toArea: 'otra', toField: 'numero' };
      assert.deepEqual(zona({ a: 'A1' }, step), { a: '' }); assert.deepEqual(zona({ a: 'B2' }, step), { a: '' });   // the different number goes to the note, see the probe for older depots
    },
    endToBeginning: () => {
      const d = { feldGueltigkeit: { zona: { a: { bis: '2030' } } } };
      extra._UPGRADE_STEPS.endToBeginning.run(d, { area: 'zona', field: 'a' }); assert.deepEqual(copy(d), { feldGueltigkeit: { zona: { a: { von: '2030' } } } });
    },
  };
  assert.deepEqual(Object.keys(by).sort(), Object.keys(extra._UPGRADE_STEPS).sort(), 'every step is tried');
  assert.deepEqual(failingSteps(by), []);
});

test('[Upgrade steps·Ways in] restoring: a safety copy becomes the state on the device, and an old state on the device opens, both as the chain raises them', async () => {
  const { createIdbMock } = require('./idb-mock.js');
  const idb = createIdbMock();
  const k = chain(FULL, { indexedDB: idb, location: { protocol: 'https:', href: 'https://vivodepot.example/app' } }), { V } = k;
  const old = depot(38, 'text', { taken: true });
  const areas = (d) => JSON.stringify(d.sektoren).replace(/id-\d+|[0-9a-f]{8}-[0-9a-f-]{27}/g, 'id');
  const expected = areas(JSON.parse(k.run(old).slice(5)));
  await V.depotAnlegen(PASSWORD);
  for (const key of Object.keys(V.getData())) if (key !== 'depotUUID') delete V.getData()[key];
  Object.assign(V.getData(), copy(old));
  const safetyCopy = copy(await V.depotSerialisieren());
  await V.depotInIdbSichern();                                     // the state of the earlier version on the device
  assert.ok(await V.depotAusIdbLaden(PASSWORD), 'the old state on the device');
  assert.equal(areas(V.getData()), expected);
  await V.depotAnlegen(PASSWORD);                                  // another depot is open when the person takes the copy
  assert.equal(await V.konfliktWaehleDatei(copy(safetyCopy), PASSWORD), true, 'the safety copy');
  assert.equal(areas(V.getData()), expected);
  await V.depotAusIdbLaden(PASSWORD);
  /* The second opening notes the assumed jurisdiction on the rows of stage 52, as it did before; nothing else differs. */
  const withoutNote = (text) => JSON.stringify(JSON.parse(text), (key, v) => (['rechtsraum', 'rechtsraumAngenommen', 'katalogStand'].includes(key) ? undefined : v));
  assert.equal(withoutNote(areas(V.getData())), withoutNote(expected), 'and it is the state on the device now');
});

test('[Upgrade steps·Ways in] opening a file and importing a whole depot give the same as the chain; a stage that breaks changes nothing and is not saved', async () => {
  const k = chain(FULL), { V } = k;
  const old = depot(38, 'text', { taken: true });
  const envelope = async (content, app = V) => { await app.depotAnlegen(PASSWORD); for (const key of Object.keys(app.getData())) if (key !== 'depotUUID') delete app.getData()[key]; Object.assign(app.getData(), copy(content)); return app.depotSerialisieren(); };
  const areas = (d) => JSON.stringify(d.sektoren).replace(/id-\d+|[0-9a-f]{8}-[0-9a-f-]{27}/g, 'id');
  const expected = areas(JSON.parse(k.run(old).slice(5)));
  const file = copy(await envelope(old));
  await V.depotLaden(copy(file), PASSWORD);
  assert.equal(areas(V.getData()), expected, 'opened, as a file and as a safety copy: the same way in');
  await V.depotAnlegen(PASSWORD);
  V.akteurSelbstErklaeren('Altbestand');
  const whole = depot(38, 'text');
  whole.sektoren.sozialversicherung.pflegedienst_kontakt = { ref: '', override: 'Dienst Süd' };   // this field always held a reference
  const plan = V.importPlan('json', JSON.stringify(whole));
  assert.ok(plan && !plan.ungueltig, JSON.stringify(plan && plan.grund));
  V.importAnwenden(plan, { alleKonflikte: true });
  const imported = JSON.stringify(V.getData());
  for (const t of ['Tetanus 2022', 'Dr. Ohr, Nordtal', 'Kleinwagen NT-AB 1', 'Karte zwei', 'Seeweg 1', 'Neffe Tom', 'Tante Eva, Nordtal', 'Pflegekasse Nord', 'alle 6 Monate', 'Industriekauffrau, 1990']) {
    assert.ok(imported.includes(t), 'imported: ' + t);
  }
  const { V: B } = chain(once(FULL, '  _upgradeSteps(ziel, 57', "  throw new Error('a stage breaks');\n  _upgradeSteps(ziel, 57"));
  const oldFile = JSON.parse(JSON.stringify(await envelope(old, B)));
  const error = console.error; console.error = () => {};
  try { await B.depotLaden(oldFile, PASSWORD); } finally { console.error = error; }
  assert.deepEqual(copy(B.getData().sektoren), old.sektoren);
  assert.equal(B.getData().schemaVersion, 38);
  assert.equal(B.neuereFassungNurLesen(), true);
  await assert.rejects(() => B.depotSerialisieren());
});

for (const [app, build] of [['vivodepot.html', P.produktTextErzeugen], ['vivodepot-lesen.html', P.leseTextErzeugen]]) {
  test('[Upgrade steps·Build] ' + app + ' is not built when a row of the tables is missing, turned or doubled', () => {
    const text = app === 'vivodepot.html' ? KERNEL : source(app);
    const own = modulDateienFuer(PRODUKTE[0]).map((p) => ({ basisname: path.basename(p), roh: JSON.parse(fs.readFileSync(p, 'utf8')) }));
    const modules = app === 'vivodepot.html' ? own : mitEigenenModulen(own);
    const built = (list) => build(text, { modulauswahl: [], vorDepotKonfigurationInhaltFn: () => 'window.__vorDepotKonfiguration = [];\n', unsignierteModule: list });
    const changed = (id, change) => modules.map((m) => { if (m.roh.inhalt !== id) return m; const roh = copy(m.roh); change(roh.eintraege); return { ...m, roh }; });
    assert.ok(built(modules).text, 'counter-check');
    const stops = (list) => assert.throws(() => built(list), /for files of earlier versions is changed|nicht gebaut/);
    stops(changed('altbestand-stufen', (e) => { e.stufen['38'][0].fields.pop(); }));
    stops(changed('altbestand-stufen', (e) => { delete e.stufen['63']; }));
    stops(changed('altbestand-stufen', (e) => { e.stufen['42'][0].parts[0].reverse(); }));
    stops([...modules, ...modules.filter((m) => m.roh.inhalt === 'altbestand-stufen')]);
    if (app !== 'vivodepot.html') stops(changed('lese-altbestand', (e) => { delete e.refFelder[Object.keys(e.refFelder)[0]]; }));
  });
}

test('[Upgrade steps·Reader] the names the reader takes from the table of the app are those it had by itself', () => {
  const read = (name) => JSON.parse(fs.readFileSync(path.join(REPO, name), 'utf8')).eintraege;
  const file = fs.readFileSync(path.join(REPO, 'migrations/reader-legacy.js'), 'utf8');
  const legacy = new Function(file.slice(file.indexOf('function source_reader_legacy')) + '\nreturn source_reader_legacy();')();
  const own = read('tools/lese-altbestand-modul.json'), types = read('tools/inhalt-module/dokumenttypen-frueher-inhalt-modul.json').schema86;
  const names = legacy.namesFrom(TABLE, own, types);
  // Added on 2026-12-24: the place of the note, the certifying body, the choice of step 53 and the number of step 63. Everything else is as before.
  const { note, choice, oneNumber, ...others } = copy(names);
  assert.deepEqual([note, choice.from, Object.keys(choice.to).length, oneNumber.field], [{ area: 'identity', field: 'furtherDetails', differing: '{label}: „{text}“', entries: '; ', parts: ', ', remarks: ' | ' }, 'vm_gesundheit_freiheitsentzug', 4, 'dt_rentenversicherungsnr']);
  delete others.provision.certifier; delete others.provision.certifierAs; delete others.kiZeile.remark;
  assert.deepEqual(others, JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/upgrade-steps/reader-names-before.json'), 'utf8')));
  assert.equal(legacy.complete(names), true);
  for (const missing of ['stufen', 'instrument', 'listeAusFeldern', 'kiVerfuegung', 'bereichUmzug']) { const t = copy(TABLE); delete t[missing]; assert.equal(legacy.namesFrom(t, own, types), null, missing); }
  assert.equal(legacy.complete(null), false);
});

test('[Upgrade steps·Cases] every name of the table occurs in the cases', () => {
  const text = JSON.stringify(cases(24));
  for (const steps of Object.values(TABLE.stufen)) for (const s of steps) {
    const former = [s.field, s.from, s.text, ...(Array.isArray(s.fields) ? s.fields : Object.values(s.fields || {})), ...(s.rows || []).flatMap((r) => Object.values(r))].filter(Boolean);
    for (const f of former) assert.ok(text.includes('"' + f + '"'), f);
  }
});

const COUPLING = { PROBEN: [
  { fuer: '[Upgrade steps·Guard] a missing step, a missing or a wrong statement stops the chain before the first stage', diskriminante: acceptedTables },
  { fuer: '[Upgrade steps·Module] invented names work in every step without a change of the core', diskriminante: failingSteps },
] };
void COUPLING;

test('[Upgrade steps·Note] without the place of the note in the module no older depot is raised, and it stays as it was', () => {
  const depotBefore = { schemaVersion: 51, sektoren: { vorsorge: { testament_vorhanden: 'nein' } }, menschen: [], verwalteteDepots: [] };
  const withSteps = (keep) => FULL.replace(PLACE, (_, a, modules, c) => a + JSON.stringify(JSON.parse(modules).map((m) => (m.inhalt === 'b16-schritte'
    ? { ...m, eintraege: m.eintraege.filter(keep) } : m))) + c);
  assert.ok(chain(withSteps(() => true)).run(depotBefore).startsWith('done '), 'counter-check: with the place it is raised');
  assert.equal(chain(withSteps((s) => s.art !== 'notiz')).run(depotBefore), 'stopped ' + JSON.stringify(depotBefore));
});
