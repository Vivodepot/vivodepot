'use strict';
/* Representation comes from content modules (23.12.2026): representation-grounds, representation-proofs, representation-rules, list-row-filters.
   Held here: every key ever stored stays known; a missing scope or an unknown ground allows nothing; a kind of document that is not named never
   counts for treatment; an invented ground, proof and filter work through modules alone; a recipe with a gap is not built. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ladeKern } = require('./load-kern.js');
const { testProduktText } = require('./produkt-test-backen.js');
const { PRODUKTE } = require('../tools/lib/vier-produkte.js');

const QUELLE = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const LESEN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot-lesen.html'), 'utf8');
const BAKED = /\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = (.*);\n\/\* AB_WERK_INHALT_QUELLEN:END \*\//;
const BINDINGS = ['_rowFilterPasses', '_kreisBausteinErlaubt', '_kreisUmfangPruefen', '_representationProofRows', '_representationProofText',
  'vertretungsGrundlageOptionenHTML', 'formatVertreterAufloesen', 'schutzbefohleneRollupHTML'];
const STORED = ['vorsorge', 'bank', 'gesundheit', 'general', 'betreuung', 'gesetzliche_betreuung', 'elterliche_sorge', 'vormundschaft', 'ehegattennotvertretung'];
const POA = 'enduring-power-of-attorney';
const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

function productWith(slug, change) {
  const text = testProduktText(QUELLE, { slug });
  const m = BAKED.exec(text);
  assert.ok(m, 'der Produktbau setzt den Steckplatz');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'representation-'));
  dirs.push(dir);
  const p = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(p, text.replace(BAKED, (z) => z.replace(m[1], () => JSON.stringify(change(JSON.parse(m[1]))))));
  return ladeKern({ htmlPfad: p, zusatzBindungen: BINDINGS }).V;
}
const edit = (name, fn) => (list) => list.map((m) => {
  if (m.inhalt !== name) return m;
  const c = JSON.parse(JSON.stringify(m));
  fn(c.eintraege);
  return c;
});
const extra = (inhalt, eintraege) => ({ modulTyp: 'inhalt', inhalt, moduleVersion: 1, eintraege });

for (const { slug } of PRODUKTE) {
  test('[Representation] ' + slug + ' kennt jede je gespeicherte Grundlage, jede mit Umfang und Text', () => {
    const V = productWith(slug, (l) => l);
    assert.deepEqual(Object.keys(V.REPRESENTATION_GROUNDS), STORED);
    for (const k of STORED) {
      assert.ok(V.REPRESENTATION_GROUNDS[k].label, k);
      assert.equal(V.__zusatz._kreisBausteinErlaubt('bereich:health', k), true, k);
      assert.equal(V.__zusatz._kreisBausteinErlaubt('bereich:finance', k), k !== 'ehegattennotvertretung', k);
    }
    for (const kind of ['vorsorge', 'gesundheit', 'betreuung', 'general', '', null, undefined]) {
      assert.equal(V.__zusatz._rowFilterPasses('behandlung', { instrument: POA, typeOfPowerOfAttorney: kind }), true, String(kind));
    }
    assert.equal(V.__zusatz._rowFilterPasses('behandlung', { instrument: POA, typeOfPowerOfAttorney: 'bank' }), false);
  });
}

test('[Representation·strenge Seite] ohne Umfang, mit unbekanntem Umfang oder unbekannter Grundlage ist nichts erlaubt', () => {
  const V = productWith('privat-de', edit('representation-grounds', (g) => {
    delete g.vorsorge.scope; g.general.scope = 'alles'; g.gesundheit.scope = []; delete g.bank;
  }));
  const allowed = V.__zusatz._kreisBausteinErlaubt;
  for (const k of ['vorsorge', 'general', 'gesundheit', 'bank', 'erfunden', 'constructor']) {
    for (const b of ['notfall', 'bereich:health', 'bereich:finance']) assert.equal(allowed(b, k), false, k + ' ' + b);
    assert.throws(() => V.__zusatz._kreisUmfangPruefen(['bereich:health'], k), { code: 'vertretung-umfang' });
  }
  // Gegenprobe: die unberührte Grundlage und ein Kreis ohne Grundlage bleiben, wie sie sind.
  assert.equal(allowed('bereich:finance', 'elterliche_sorge'), true);
  for (const none of [null, undefined, '']) assert.equal(allowed('bereich:finance', none), true);
});

test('[Representation·strenge Seite] ohne den Filter zählt keine Zeile, eine nicht genannte Art zählt nie', () => {
  const row = { instrument: POA, typeOfPowerOfAttorney: 'vorsorge' };
  const whole = productWith('privat-de', (l) => l).__zusatz._rowFilterPasses;
  assert.equal(whole('behandlung', row), true);
  assert.equal(whole('behandlung', { instrument: POA, typeOfPowerOfAttorney: 'zzz-neu' }), false);
  assert.equal(whole('behandlung', { instrument: 'will', typeOfPowerOfAttorney: 'vorsorge' }), false);
  for (const name of ['erfunden', 'toString', undefined]) assert.equal(whole(name, row), false);
  for (const change of [(l) => l.filter((m) => m.inhalt !== 'list-row-filters'), edit('list-row-filters', (f) => { f.behandlung = {}; }),
    edit('list-row-filters', (f) => { f.behandlung.typeOfPowerOfAttorney = 'vorsorge'; })]) {
    assert.equal(productWith('privat-de', change).__zusatz._rowFilterPasses('behandlung', row), false);
  }
});

test('[Representation·strenge Seite] nennt der Filter die Art nicht, nennt die Notfallkarte keine bevollmächtigte Person', () => {
  const card = (change) => {
    const V = productWith('privat-de', change);
    V.setData({ sektoren: { advanceCare: { provisionInstruments: [{ id: 'v1', instrument: POA, typeOfPowerOfAttorney: 'vorsorge',
      authorizedPersons: [{ ref: '', override: 'Vera Vorsorge' }] }] } } });
    return V.cardModel().map((z) => String(z.wert)).join('\n');
  };
  assert.match(card((l) => l), /Vera Vorsorge/);
  assert.doesNotMatch(card(edit('list-row-filters', (f) => { f.behandlung.typeOfPowerOfAttorney = ['gesundheit']; })), /Vera Vorsorge/);
});

test('[Representation·strenge Seite] hält die Freigabe die Art der Vollmacht zurück, steht keine Vollmacht in der IPS: weder die Bankvollmacht noch ein Schluss auf die Art', async () => {
  const V = ladeKern({ zusatzBindungen: ['feldDefFuer'] }).V;
  await V.depotAnlegen('ausgedacht-pw-1');
  const d = V.getData();
  const row = (id, kind, name) => ({ id, instrument: POA, typeOfPowerOfAttorney: kind, healthcareDecisions: 'ja', dateOfLastChange: '2025-03-01', authorizedPersons: [{ ref: '', override: name }] });
  d.sektoren.advanceCare = { provisionInstruments: [row('b', 'bank', 'Paula Bankperson'), row('v', 'vorsorge', 'Vera Vorsorge')] };
  V.setData(d);
  const kind = V.__zusatz.feldDefFuer('advanceCare', 'provisionInstruments').unterFelder.find((u) => u.id === 'typeOfPowerOfAttorney');
  for (const held of [false, true]) {
    kind.sensibel = held;
    const text = JSON.stringify(V.fhirIpsBundle(new Date('2026-03-01T10:00:00Z'), {}));
    assert.ok(!text.includes('Bankperson'), 'Art zurückgehalten: ' + held);
    assert.equal(text.split('"resourceType":"Consent"').length - 1, held ? 0 : 1, 'Art zurückgehalten: ' + held);
  }
});

test('[Representation] eine erfundene Grundlage, ein Nachweis und ein Filter wirken allein durch Module', () => {
  const V = productWith('privat-de', (l) => l.concat([
    extra('representation-grounds', { 'xx-ground': { satz: 'grundlageLabelVorsorge', asInstrument: false, asGround: true, scope: ['bereich:finance'] } }),
    extra('representation-proofs', { 'xx-sheet': { grounds: ['xx-ground'], kinds: ['vollmacht'], dateField: 'xxDate' } }),
    extra('list-row-filters', { 'xx-filter': { instrument: ['xx-sheet'] } })]));
  assert.deepEqual(V.INHALT_MODUL_VERWORFEN, []);
  const Z = V.__zusatz;
  assert.match(Z.vertretungsGrundlageOptionenHTML(), /xx-ground/);
  assert.equal(Z._kreisBausteinErlaubt('bereich:finance', 'xx-ground'), true);
  assert.equal(Z._kreisBausteinErlaubt('bereich:health', 'xx-ground'), false);
  assert.equal(Z._rowFilterPasses('xx-filter', { instrument: 'xx-sheet' }), true);
  const rows = Z._representationProofRows({ vertretungsGrundlage: 'vorsorge',
    sektoren: { advanceCare: { provisionInstruments: [{ id: 'x', instrument: 'xx-sheet', xxDate: '2025-03-04' }] } } });
  assert.deepEqual(rows.map((r) => r.id), ['x']);
  assert.match(Z._representationProofText(rows[0]), /04\.03\.2025/);
});

test('[Representation·Regeln] Personen und Übersicht folgen dem Modul; ohne die Angabe wird niemand als Vertretung genannt', async () => {
  const depot = async (change) => {
    const V = productWith('privat-de', change);
    await V.depotAnlegen('ausgedacht-pw-1');
    const p = V.personHinzufuegen({ name: 'Vera Vorsorge' });
    const d = V.getData();
    d.sektoren.advanceCare = { provisionInstruments: [{ id: 'v', instrument: POA, typeOfPowerOfAttorney: 'vorsorge', authorizedPersons: [{ ref: p }] }] };
    d.sektoren.people = { childrenAndDependants: [{ id: 'k', person: { ref: p }, type: 'betreuter_erwachsener', xxNote: 'Eigene Angabe' }] };
    V.setData(d);
    return V.__zusatz;
  };
  const complete = await depot((l) => l);
  assert.equal(complete.formatVertreterAufloesen().person.name, 'Vera Vorsorge');
  assert.doesNotMatch(complete.schutzbefohleneRollupHTML(), /Eigene Angabe/);
  assert.deepEqual((await depot(edit('representation-rules', (r) => { delete r.document; }))).formatVertreterAufloesen(), { grund: 'vertreter-fehlt' });
  const other = await depot(edit('representation-rules', (r) => { r.overview.unshift({ when: { type: 'betreuter_erwachsener' }, field: 'xxNote', labels: 'vertretung' }); }));
  assert.match(other.schutzbefohleneRollupHTML(), /Eigene Angabe/, 'eine andere Angabe wirkt allein durch das Modul');
  const { _modulAngabenPruefen } = require('../tools/lib/produkt-text-erzeugen.js');
  const file = path.join(__dirname, '..', 'tools', 'inhalt-module', 'representation-rules-inhalt-modul.json');
  for (const part of ['document', 'overview', 'offer', 'proof']) {
    const m = JSON.parse(fs.readFileSync(file, 'utf8'));
    const check = () => _modulAngabenPruefen("inhaltAusModul('representation-rules', 'objekt')", [m], 'probe');
    assert.doesNotThrow(check);
    delete m.eintraege[part];
    assert.throws(check, new RegExp('representation-rules.*' + part + '.*nicht gebaut'));
  }
});

test('[Representation·strenge Seite] eine Art, die niemand kennt, zählt nicht: die Karte nennt die ältere, bekannte Vollmacht', () => {
  const V = productWith('privat-de', (l) => l);
  const row = (id, kind, name, date) => ({ id, instrument: POA, typeOfPowerOfAttorney: kind, dateOfLastChange: date, authorizedPersons: [{ ref: '', override: name }] });
  const card = (rows) => { V.setData({ sektoren: { advanceCare: { provisionInstruments: rows } } }); return V.cardModel().map((z) => String(z.wert)).join('\n'); };
  const known = row('v', 'vorsorge', 'Vera Vorsorge', '2024-05-01');
  for (const rows of [[row('x', 'zzz-neu', 'Xaver Unbekannt', '2026-05-01'), known], [known, row('x', 'zzz-neu', 'Xaver Unbekannt', '2026-05-01')]]) {
    assert.match(card(rows), /Vera Vorsorge/);
    assert.doesNotMatch(card(rows), /Xaver Unbekannt/);
  }
  assert.doesNotMatch(card([row('x', 'zzz-neu', 'Xaver Unbekannt', '2026-05-01')]), /Xaver Unbekannt/, 'steht sie allein, nennt die Karte niemanden');
});

test('[Representation·Bau] ein Tippfehler in der Ablauf-Regel hält den Bau an, statt eine abgelaufene Vertretung ohne Hinweis zu zeigen', () => {
  const { _expiryRulePruefen } = require('../tools/lib/produkt-text-erzeugen.js');
  const ROOT = path.join(__dirname, '..'), { vorlageAufloesen } = require('../tools/lib/vorlage-aufloesen.js');
  const read = (p) => JSON.parse(fs.readFileSync(vorlageAufloesen(ROOT, path.join(ROOT, 'tools', p)), 'utf8'));
  const check = (change) => {
    const m = ['inhalt-module/representation-rules-inhalt-modul.json', 'inhalt-module/vorsorge-texte-inhalt-modul.json', 'bereiche-nativ-katalog-modul.json',
      'textsatz-de-modul.json', 'rechtsraum-de-modul.json', 'rechtsraum-ch-modul.json'].map(read);
    change(m[0].eintraege.expiry, m[0].eintraege.expiry.grounds, m);
    return () => _expiryRulePruefen(QUELLE, m, 'probe');
  };
  const G = 'ehegattennotvertretung';
  assert.doesNotThrow(check(() => {}));
  const typos = {
    field: (e) => { e.field = 'basisOfRepresentaton'; }, sinceField: (e) => { e.sinceField = 'validSinse'; }, grounds: (e) => { e.grounds = {}; },
    ehegattennotvertretungg: (e, g) => { g.ehegattennotvertretungg = g[G]; delete g[G]; },
    [G + '.instrument']: (e, g) => { g[G].instrument = 'spousal-emergency'; },
    [G + '.running']: (e, g) => { g[G].running.satz = 'notvertretungLaeuft'; }, [G + '.expired']: (e, g) => { g[G].expired.satz = 'notvertretungAbgelaufn'; },
    [G + '.note']: (e, g) => { delete g[G].note; }, [G + '.months']: (e, g) => { g[G].months = ['fristenVorrang', 'monat']; },
  };
  for (const [part, change] of Object.entries(typos)) assert.throws(check(change), new RegExp('representation-rules, expiry.*' + part.replace('.', '\\.') + '.*nicht gebaut'), part);
  assert.throws(check((e, g) => { g[G].months = ['fristenVorang', 'monate']; }), /\.months/, 'auch der erste Teil des Pfads');
  assert.throws(check((e, g, m) => { delete m[0].eintraege.expiry; }), /sinceField/);
  // The representation by a spouse is German law (`jurisdictions`): the German module has to name it, one of another jurisdiction does not (24.12.2026).
  const without = (m, code) => { const r = m.find((x) => x.modulTyp === 'rechtsraum' && x.rechtsraum === code); if (r) delete r.typen['spousal-emergency-representation']; };
  const only = (code) => (e, g, m) => { without(m, 'DE'); without(m, 'CH'); const r = m.find((x) => x.rechtsraum === 'DE'); r.rechtsraum = code; m.splice(m.findIndex((x) => x.rechtsraum === 'CH'), 1); };
  assert.doesNotThrow(check(only('ZZ')), 'an invented jurisdiction without it builds');
  assert.throws(check(only('DE')), /ehegattennotvertretung\.instrument.*nicht gebaut/, 'the German module without it does not');
  assert.throws(check((e, g, m) => { without(m, 'DE'); }), /ehegattennotvertretung\.instrument/, 'also next to another jurisdiction');
  assert.throws(check((e, g, m) => { only('ZZ')(e, g, m); delete g[G].jurisdictions; }), /ehegattennotvertretung\.instrument/, 'without the list the entry is asked of the recipe');
  assert.throws(check((e, g, m) => { only('ZZ')(e, g, m); m.push({ modulTyp: 'dokumentModul', id: 'x', instrument: 'spousal-emergency-representation' }); }), /ehegattennotvertretung\.instrument/, 'a document that uses it asks for it');
  // Rot-Beweis am Produkt: ohne die Bauprüfung bliebe der Hinweis „abgelaufen“ stumm.
  const row = { basisOfRepresentation: G, validSince: '2025-01-01' };
  const at = new Date('2026-03-01T10:00:00Z');
  assert.match(productWith('privat-de', (l) => l).representationExpiryText(row, at), /abgelaufen/i);
  assert.equal(productWith('privat-de', edit('representation-rules', (r) => { r.expiry.sinceField = 'validSinse'; })).representationExpiryText(row, at), '');
});

test('[Representation·Bau] a German product without the entry on the representation by a spouse is not built, for each of the four recipes', () => {
  const { produktTextErzeugen } = require('../tools/lib/produkt-text-erzeugen.js');
  const { modulDateienFuer } = require('../tools/lib/vier-produkte.js');
  const kernel = require('../tools/lib/ab-werk-listen.js').listenFuellen(require('../tools/lib/bibliotheken-einsetzen.js').mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html')));
  const build = (product, change) => () => produktTextErzeugen(kernel, { modulauswahl: [], vorDepotKonfigurationInhaltFn: (l) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(l) + ';\n',
    unsignierteModule: modulDateienFuer(product).map((f) => { const roh = JSON.parse(fs.readFileSync(f, 'utf8')); change(roh); return { roh, basisname: path.basename(f) }; }) });
  for (const product of PRODUKTE) {
    assert.doesNotThrow(build(product, () => {}), product.slug);
    assert.throws(build(product, (m) => { if (m.modulTyp === 'rechtsraum') delete m.typen['spousal-emergency-representation']; }), /ehegattennotvertretung\.instrument.*nicht gebaut/, product.slug);
  }
});

test('[Representation·Bau] ohne den Motor der Vollmacht oder mit falscher Art hält der Bau an, statt die Bankvollmacht in die IPS zu lassen', () => {
  const { _modulAngabenPruefen } = require('../tools/lib/produkt-text-erzeugen.js');
  const read = (k) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'inhalt-module', k + '-inhalt-modul.json'), 'utf8'));
  const build = (change) => {
    const m = [read('vorsorge-ablauf'), read('list-row-filters'), read('vorsorge-dokumente')];
    change(m[0].eintraege.motoren, m[1].eintraege);
    return () => _modulAngabenPruefen('const _ENGINE_OPENINGS = 1;', m, 'probe');
  };
  const bankInIps = (change) => {
    const V = productWith('privat-de', change);
    V.setData({ sektoren: { advanceCare: { provisionInstruments: [{ id: 'b', instrument: POA, typeOfPowerOfAttorney: 'bank', healthcareDecisions: 'ja',
      authorizedPersons: [{ ref: '', override: 'Paula Bankperson' }] }] } } });
    return JSON.stringify(V.fhirIpsBundle(new Date('2026-03-01T10:00:00Z'), {})).includes('"resourceType":"Consent"');
  };
  assert.doesNotThrow(build(() => {}));
  assert.equal(bankInIps((l) => l), false);
  for (const name of ['pv', 'ki', 'vm', 'bv']) assert.throws(build((m) => { delete m[name]; }), new RegExp('motoren\\.' + name + '.*nicht gebaut'), name);
  assert.throws(build((m) => { delete m.vm.typ; }), /motoren\.vm/);
  assert.throws(build((m) => { delete m.vm.represents; }), /motoren: represents \(0 statt 1\)/);
  assert.throws(build((m) => { m.bv.represents = 'behandlung'; }), /motoren: represents \(2 statt 1\)/);
  assert.throws(build((m) => { m.vm.represents = 'behandlug'; }), /motoren\.vm\.typ nicht im Zeilenfilter behandlug/);
  assert.throws(build((m) => { m.vm.typ = 'enduring-power-of-atorney'; }), /motoren\.vm\.typ/, 'verschrieben');
  assert.throws(build((m, f) => { f.behandlung.instrument = ['living-will']; }), /motoren\.vm\.typ/);
  // The kernel itself takes the strict side too (24.12.2026; before, the bank entry stood in the summary): no engine names representatives, or its kind is
  // not the one the filter names, so no power of attorney is released, neither the bank's nor the other one.
  for (const change of [(e) => { delete e.motoren.vm; }, (e) => { e.motoren.vm.typ = 'enduring-power-of-atorney'; }, (e) => { delete e.motoren.vm.represents; },
    (e) => { e.motoren.vm.represents = 'behandlug'; }, (e) => { e.motoren.bv.represents = 'behandlung'; }]) {
    assert.equal(bankInIps(edit('vorsorge-ablauf', change)), false, String(change));
  }
});

test('[Provision·Modules] the row of a bank power of attorney and the sentence on a dead link come from the modules', () => {
  const { _modulAngabenPruefen } = require('../tools/lib/produkt-text-erzeugen.js');
  const read = (k) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'inhalt-module', k + '-inhalt-modul.json'), 'utf8'));
  const build = (kernel, name, change) => () => { const m = [read(name), read('list-row-filters')]; change(m[0].eintraege); return _modulAngabenPruefen(kernel, m, 'probe'); };
  const rows = (change) => build('const _ENGINE_OPENINGS = 1;', 'vorsorge-ablauf', change);
  const notes = (change) => build('function _deadLinkNote(', 'vorsorge-regeln', change);
  assert.doesNotThrow(rows(() => {})); assert.doesNotThrow(notes(() => {}));
  assert.throws(rows((e) => { delete e.standardRows; }), /standardRows.*nicht gebaut/);
  assert.throws(rows((e) => { delete e.standardRows['bank-power-of-attorney'].kind; }), /standardRows\.bank-power-of-attorney/);
  assert.throws(rows((e) => { delete e.orte.artFeld; }), /orte\.artFeld/);
  assert.throws(notes((e) => { delete e.deadLinkNotes; }), /deadLinkNotes.*nicht gebaut/);
  assert.throws(notes((e) => { e.deadLinkNotes.patientenverfuegung = {}; }), /deadLinkNotes\.patientenverfuegung/);

  const rowIn = (V) => {
    V.setData({ sektoren: { advanceCare: { provisionInstruments: [{ id: 'v', instrument: POA, typeOfPowerOfAttorney: 'vorsorge' }, { id: 'b', instrument: POA, typeOfPowerOfAttorney: 'bank' }] } } });
    return ['bank-power-of-attorney', POA].map((t) => (V._vorsorgeInstrumentZeileFuerStandardTyp(t) || {}).id);
  };
  assert.deepEqual(rowIn(productWith('privat-de', (l) => l)), ['b', 'v']);
  assert.deepEqual(rowIn(productWith('privat-de', edit('vorsorge-ablauf', (e) => { e.standardRows = {}; }))), [undefined, 'v'], 'the kernel knows no row of its own');
  const note = (V, id) => { const v = V._standardVorlage(id); return V.wortlautVorlageHTML(v).includes(V.escapeHTML(V.STRINGS.patientenverfuegungLeitfadenLinkTot)); };
  assert.equal(note(productWith('privat-de', (l) => l), 'patientenverfuegung'), true);
  assert.equal(note(productWith('privat-de', edit('vorsorge-regeln', (e) => { e.deadLinkNotes = {}; })), 'patientenverfuegung'), false);
});

test('[Representation·Bau] ein Rezept mit einer Lücke wird nicht gebaut', () => {
  const { _modulAngabenPruefen } = require('../tools/lib/produkt-text-erzeugen.js');
  const read = (k) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'inhalt-module', k + '-inhalt-modul.json'), 'utf8'));
  const kernel = "inhaltAusModul('representation-grounds', 'objekt') inhaltAusModul('list-row-filters', 'objekt')";
  const check = (change) => {
    const g = read('representation-grounds');
    const f = read('list-row-filters');
    change(g.eintraege, f.eintraege);
    return () => _modulAngabenPruefen(kernel, [g, f], 'probe');
  };
  assert.doesNotThrow(check(() => {}));
  assert.throws(check((g) => { delete g.bank.scope; }), /representation-grounds.*bank.*nicht gebaut/);
  assert.throws(check((g) => { g.general.scope = 'alles'; }), /representation-grounds.*general/);
  assert.throws(check((g, f) => { delete f.behandlung; }), /list-row-filters.*kein Filter/);
  assert.throws(check((g, f) => { f.behandlung.typeOfPowerOfAttorney = []; }), /list-row-filters.*behandlung/);
});

test('[Representation] Kern und Lese-App tragen die Tabellen und ihre früheren Namen nicht mehr', () => {
  const OLD = new RegExp(['RECHTSGRUNDLAGEN_' + 'VERTRETUNG', 'GRUNDLAGE_NUR_' + 'BAUSTEINE', 'vollmachtFuer' + 'Behandlung', '_vertretungs' + 'Vollmacht'].join('|'));
  for (const text of [QUELLE, LESEN]) assert.doesNotMatch(text, OLD);
  assert.match('const GRUNDLAGE_NUR_' + 'BAUSTEINE = 1', OLD, 'Positivkontrolle');
});
