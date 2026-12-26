'use strict';
/* Which occasions a new depot suggests, which one ticks sensitive fields, what the event axis calls a death, which life situation follows a
   civil status and which help topic a button opens is said by the content module `bereich-ablauf`; the words of a direction on the page about
   standards by `standards-seite` (24.12.2026). The core asks for the role and knows no id.
   Two proofs for each role: the delivered product behaves as before, and a product with invented ids behaves the same without a core change.
   Without a role nothing is suggested, ticked or marked; the build stops. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const VP = require('../tools/lib/vier-produkte.js');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const { ladeKern } = require('./load-kern.js');
const { testProduktText } = require('./produkt-test-backen.js');

const REPO = path.join(__dirname, '..');
const SOURCE = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
const CONTENT = /(\/\* AB_WERK_INHALT_QUELLEN:BEGIN \*\/\nconst AB_WERK_INHALT_QUELLEN = )(.*)(;\n\/\* AB_WERK_INHALT_QUELLEN:END \*\/)/;
const EXTRA = ['_BEREICH_ABLAUF', 'SPEICHERMODELL_SAETZE', 'EREIGNIS_ARTEN', 'STANDARDS_DIRECTIONS', 'STANDARDS_SEITE', '_ueberStandardKarteHTML', 'hilfeOverlayHTML', '_HELP_TOPICS'];
const NOW = new Date('2026-12-24T10:00:00Z');
const plain = (v) => JSON.parse(JSON.stringify(v));
const folders = [];
after(() => { for (const d of folders) fs.rmSync(d, { recursive: true, force: true }); });

// The product with a changed content module; `change` gets the entries of all content modules by name.
function product(change) {
  const text = testProduktText(SOURCE, { slug: 'privat-de' }).replace(CONTENT, (z, before, list, end) => {
    const modules = JSON.parse(list);
    if (change) change(Object.fromEntries(modules.map((m) => [m.inhalt, m.eintraege])));
    return before + JSON.stringify(modules) + end;
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'occasion-roles-'));
  folders.push(dir);
  fs.writeFileSync(path.join(dir, 'vivodepot.html'), text);
  return ladeKern({ htmlPfad: path.join(dir, 'vivodepot.html'), zusatzBindungen: EXTRA }).V;
}
const rename = (list, names) => list.map((id) => names[id] || id);
const EVENT_NAMES = { familienstand: 'xx-status', tod: 'xx-end', geburt: 'xx-start' };
// The same product, every role filled with an invented id.
const invented = (e) => {
  const flow = e['bereich-ablauf'];
  for (const row of e['ereignis-achse']) if (row.ereignisse) row.ereignisse = rename(row.ereignisse, EVENT_NAMES);
  flow.occasions = { start: ['xx-b', 'xx-a'], neverSuggested: ['xx-never'], sensitivePreselected: ['xx-a'] };
  flow.events = { civilStatus: 'xx-status', death: 'xx-end', attachedField: ['xx-status', 'xx-end'] };
  flow.geburt.ereignis = 'xx-start';
  flow.geburt.assistent = 'xx-wizard';
  flow.lifeSituationByCivilStatus = { verwitwet: 'xx-situation' };
};
const without = (e) => { const f = e['bereich-ablauf']; for (const k of ['occasions', 'events', 'lifeSituationByCivilStatus', 'helpTopics']) delete f[k]; delete f.geburt.ereignis; delete f.geburt.assistent; };

async function opened(V) {
  await V.depotAnlegen('occasion-roles-pw-2026');
  V.akteurSelbstErklaeren('Maria Muster');
  for (const id of ['xx-a', 'xx-b', 'xx-never']) V.kernAPI.registriereAnlass({ id, klasse: 1, icon: 'star', label: id, ziel: { bereiche: ['identity'] } });
  return V;
}
// A person named in a provision dies; the person's own civil status changes. Returns the kinds of events marked at the documents.
function marked(V) {
  const d = V.getData();
  d.menschen.push({ id: 'p-1', name: 'Mara Beispiel' });
  d.sektoren.advanceCare = { provisionInstruments: [{ id: 'z-1', instrument: 'enduring-power-of-attorney', authorizedPersons: { ref: 'p-1' } }] };
  d.sektoren.people = { spouseOrCivilPartner: { ref: 'p-1' } };
  V.personAktualisieren('p-1', { verstorben: true });
  V.ereignisGeburtMarkieren(NOW);
  V.sektorFeldSetzen('identity', 'maritalStatus', 'verh');
  V.sektorFeldSetzen('identity', 'maritalStatus', 'verwitwet');
  return { events: [...new Set(d.dokumente.flatMap((x) => (x.ereignisAnlaesse || []).map((a) => a.typ)))].sort(), situation: (d.vorgeschlageneLage || {}).lageId || null };
}

test('[Occasion roles] the delivered product suggests, ticks and marks as before', async () => {
  const V = await opened(product());
  assert.deepEqual(V._anlaesseFuerLeiste(4).map((a) => a.id), ['arzt', 'geburt', 'umzug', 'eigene-vorsorge']);
  assert.deepEqual([V.herausgabeVorausgewaehlt(true, true, 'arzt'), V.herausgabeVorausgewaehlt(true, true, 'geburt'), V.herausgabeVorausgewaehlt(true, true, null), V.herausgabeVorausgewaehlt(false, false, 'geburt')],
    [true, false, false, true]);
  const { events, situation } = marked(V);
  assert.ok(events.includes('tod') && events.includes('familienstand'), events.join());
  assert.equal(situation, 'verwitwung');
  assert.deepEqual([...V.EREIGNIS_ACHSE_ANGEDOCKT_STANDARD], ['familienstand', 'tod']);
  // Every id the module names exists in the product.
  const flow = V.__zusatz._BEREICH_ABLAUF, known = new Set(V.anlaesseAlle().map((a) => a.id));
  assert.deepEqual([...flow.occasions.start, ...flow.occasions.neverSuggested, ...flow.occasions.sensitivePreselected, ...Object.values(flow.lifeSituationByCivilStatus)].filter((id) => !known.has(id)), []);
});

test('[Occasion roles] a product with invented ids does the same through its module alone', async () => {
  const V = await opened(product(invented)), before = await opened(product());
  assert.deepEqual(V._anlaesseFuerLeiste(4).map((a) => a.id), ['xx-b', 'xx-a']);
  V.getData()._letzterAnlass = 'xx-never';
  assert.deepEqual(V._anlaesseFuerLeiste(4).map((a) => a.id), ['xx-b', 'xx-a']);
  assert.deepEqual([V.herausgabeVorausgewaehlt(true, true, 'xx-a'), V.herausgabeVorausgewaehlt(true, true, 'arzt')], [true, false]);
  const now = marked(V), then = marked(before);
  assert.deepEqual(now.events, rename(then.events, EVENT_NAMES).sort(), 'the same documents are marked, under the names of the module');
  assert.ok(now.events.includes('xx-end') && now.events.includes('xx-status'));
  assert.equal(now.situation, 'xx-situation');
});

test('[Occasion roles·Gegenprobe] without the roles nothing is suggested, ticked or marked', async () => {
  const V = await opened(product(without));
  assert.deepEqual(plain(V._anlaesseFuerLeiste(4)), []);
  assert.equal(V.herausgabeVorausgewaehlt(true, true, 'arzt'), false);
  assert.equal(V.herausgabeVorausgewaehlt(true, true, undefined), false);
  assert.equal(V.herausgabeVorausgewaehlt(false, false, 'arzt'), true, 'what is not sensitive stays ticked');
  assert.deepEqual(marked(V), { events: [], situation: null });
});

test('[Help roles] the sentences about saving and the button about the password follow the topic the module names', () => {
  const sentence = (V) => plain(V.__zusatz.SPEICHERMODELL_SAETZE.hilfeKopie);
  assert.deepEqual(sentence(product()), { intern: 'hilfe:speichern-sicherung.abschnitt0', datei: 'hilfe:speichern-sicherung.abschnitt0' });
  const other = product((e) => { e['bereich-ablauf'].helpTopics = { password: 'xx-password', storage: 'xx-saving' }; });
  assert.deepEqual(sentence(other), { intern: 'hilfe:xx-saving.abschnitt0', datei: 'hilfe:xx-saving.abschnitt0' });
  assert.equal(other.__zusatz._HELP_TOPICS.password, 'xx-password');
  assert.equal((SOURCE.match(/hilfeOeffnen\(_HELP_TOPICS\.password\)/g) || []).length, 2);
  // Without the topic the button opens the overview of the help.
  const none = product(without).__zusatz;
  assert.equal(none.hilfeOverlayHTML(none._HELP_TOPICS.password), none.hilfeOverlayHTML());
});

test('[Question between] the texts belong to the occasion that asks, not to one fixed occasion', () => {
  const body = SOURCE.slice(SOURCE.indexOf('function waehleAnlass('), SOURCE.indexOf('function waehleAnlass(') + 6000);
  assert.ok(body.includes("'anlass:' + a.id + '.zwischenfrage.' + o.id") && body.includes("'anlass:' + a.id + '.zwischenfrage.titel'"));
  assert.doesNotMatch(SOURCE, /'anlass:[a-z][a-z-]*\.zwischenfrage/);
});

test('[Directions] the words come from the module: as before, with an invented direction, and left out without a word', () => {
  const card = (V, richtung) => V.__zusatz._ueberStandardKarteHTML({ ...plain(V.__zusatz.STANDARDS_SEITE[0]), richtung });
  const V = product(), S = V.STRINGS;
  assert.ok(card(V, ['lesen', 'selbstauskunft-ausgeben']).includes(S.ueberStdRichtungLesen + ' · ' + S.ueberStdRichtungSelbstauskunft));
  const other = product((e) => { e['standards-seite'].directions = { 'xx-way': 'ueberStdRichtungLesen' }; });
  assert.equal(card(other, ['xx-way']), card(V, ['lesen']));
  assert.ok(!card(other, ['lesen']).includes(S.ueberStdRichtungLesen));
});

test('[Roles · build] no product is built when a role has no valid id', () => {
  const kernel = require('../tools/lib/ab-werk-listen.js').listenFuellen(mitBibliothekenLesen(path.join(REPO, 'vivodepot.html')));
  const build = (inhalt, change) => {
    const module = VP.modulDateienFuer(VP.PRODUKTE.find((p) => p.slug === 'privat-de')).map((p) => ({ roh: JSON.parse(fs.readFileSync(p, 'utf8')), basisname: path.basename(p) }));
    change(module.find((m) => m.roh.inhalt === inhalt).roh.eintraege);
    return P.produktTextErzeugen(kernel, { modulauswahl: [], vorDepotKonfigurationInhaltFn: (l) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(l) + ';\n', unsignierteModule: module });
  };
  assert.doesNotThrow(() => build('bereich-ablauf', () => {}));
  for (const [name, change] of [
    ['occasions.start', (e) => { delete e.occasions.start; }],
    ['occasions.neverSuggested', (e) => { e.occasions.neverSuggested = 'todesfall'; }],
    ['occasions.start names one of neverSuggested', (e) => { e.occasions.start.push(e.occasions.neverSuggested[0]); }],
    ['occasions.sensitivePreselected', (e) => { delete e.occasions; }],
    ['events.death', (e) => { e.events.death = 'xx-unknown'; }],
    ['events.civilStatus', (e) => { delete e.events; }],
    ['events.attachedField', (e) => { e.events.attachedField.push('xx-unknown'); }],
    ['geburt.assistent', (e) => { delete e.geburt.assistent; }],
    ['geburt.ereignis', (e) => { delete e.geburt.ereignis; }],
    ['lifeSituationByCivilStatus', (e) => { e.lifeSituationByCivilStatus = {}; }],
    ['helpTopics.password', (e) => { e.helpTopics.password = 'xx-unknown'; }],
    ['helpTopics.storage', (e) => { delete e.helpTopics; }],
  ]) assert.throws(() => build('bereich-ablauf', change), (err) => err.message.includes('roles without a valid id') && err.message.includes(name), name);
  assert.throws(() => build('standards-seite', (e) => { delete e.directions.lesen; }), /directions without a word .*lesen/);
  assert.throws(() => build('standards-seite', (e) => { delete e.directions; }), /directions without a word/);
});
