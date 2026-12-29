'use strict';
/* Which stored field holds the name, the date of birth, the civil status of the person is said by the content module `bereich-ablauf`
   (section `personFields`), not by the core (23.12.2026). The stored keys do not change. A meaning without a field would leave the name
   out of a document without a word, so no product is built without them.
   Rot-Beweis: the cases named "red proof". */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const P = require('../tools/lib/produkt-text-erzeugen.js');
const VP = require('../tools/lib/vier-produkte.js');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const { ladeKern } = require('./load-kern.js');
const { testProduktText } = require('./produkt-test-backen.js');
const { vorsorgeDepotAnlegen } = require('../tools/lib/ips-vorsorge-beispiel.js');
const { kvnr } = require('../tools/isik-validieren.js');

const KERN = mitBibliothekenLesen(path.join(__dirname, '..', 'vivodepot.html'));
const MODULE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'inhalt-module', 'bereich-ablauf-inhalt-modul.json'), 'utf8')).eintraege;
const EXTRA = ['personValue', 'personField', 'identitaetNamensteile', 'KEINE_ANGABE_FELDER'];
// Which key of an entry takes which part of a card: as the format module says it.
const PERSON_KEYS = require('../tools/format-module/vcard-menschen-format-modul.json').import.parse.mit.fields;
// Accesses to a field of the person's area by its stored key; comments do not count.
const fixedAccess = (text) => [...text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1').matchAll(/\bsektoren\.identity\b|\bSEKTOR_BY_ID\.advanceCare\b|\b(?:id|q|idAusgabe)\.(?:givenName|familyName|secondLastName|birthDate|gender|nationality|maritalStatus|telephone|email|birthPlace)\b/g)].map((m) => m[0]);
// The patient of a real document of the way kbv-pka, for a person stored under the given keys.
const patientOf = async (V, person) => {
  await vorsorgeDepotAnlegen(V);
  V.sektorFeldSetzen('health', 'insuranceNumber', kvnr('A', '12345678'));
  const areas = V.getData().sektoren;
  Object.assign(areas.advanceCare.provisionInstruments[0], { storageStreet: 'Rennweg', storageHouseNumber: '35', storagePostalCode: '56626', storageCity: 'Andernach' });
  areas.identity = person;
  const { bundles, gruende } = V.formatDocuments('kbv-pka', '2026-10-02T12:00:00Z', { sensibel: true });
  assert.ok(bundles.length, 'precondition: a document is made, reasons: ' + gruende.join(', '));
  const p = bundles[0].entry.map((e) => e.resource).find((r) => r.resourceType === 'Patient');
  return [p.birthDate, p.name[0].family, p.name[0].given[0], p.gender];
};
const PERSON = { givenName: 'Maria', familyName: 'García', secondLastName: 'López', birthDate: '1970-01-15', gender: 'w' };

test('[Person fields] the core reads no field of the person by its stored key; red proof with the old line', () => {
  assert.deepEqual(fixedAccess(KERN), []);
  assert.deepEqual(fixedAccess('  return { vn: roh(q.givenName) };\n'), ['q.givenName']);
});

test('[Person fields] the product keeps its stored keys', async () => {
  const { V } = ladeKern({ zusatzBindungen: EXTRA });
  const z = V.__zusatz;
  assert.deepEqual(['first', 'last', 'second', 'born', 'sex'].map((m) => z.personValue(PERSON, m)), ['Maria', 'García', 'López', '1970-01-15', 'w']);
  assert.equal(z.personValue(PERSON, 'unknown'), undefined);
  assert.deepEqual(await patientOf(V, PERSON), ['1970-01-15', 'García López', 'Maria', 'female']);
  assert.deepEqual(Object.keys(z.KEINE_ANGABE_FELDER).filter((k) => k.startsWith('health.')).length, 5);
  // A card without FN keeps its name from N.
  assert.equal(V.FORMAT_FUNCTIONS.parts['vcard-karten.parse@1']({ sektor: 'people', ziel: 'contacts', fields: PERSON_KEYS })('BEGIN:VCARD\nN:Beispiel;Erika;;;\nEND:VCARD\n').listen[0].eintraege[0].name, 'Erika Beispiel');
});

test('[Person fields] a product with other field names finds the name and the date of birth through its own module', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'person-fields-'));
  try {
    const text = testProduktText(KERN, { slug: 'privat-de' }), old = JSON.stringify(MODULE.personFields);
    assert.ok(text.includes(old), 'precondition: the module is built in');
    const file = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(file, text.replace(old, () => JSON.stringify(Object.assign({}, MODULE.personFields, { first: 'xxFirst', last: 'xxLast', born: 'xxBorn' }))));
    const { V } = ladeKern({ htmlPfad: file, zusatzBindungen: EXTRA }), z = V.__zusatz;
    const foreign = { xxFirst: 'Maria', xxLast: 'Muster', xxBorn: '1970-01-15', gender: 'w' };
    assert.deepEqual([z.identitaetNamensteile(foreign).vn, z.identitaetNamensteile(foreign).nn], ['Maria', 'Muster']);
    assert.deepEqual(await patientOf(V, foreign), ['1970-01-15', 'Muster', 'Maria', 'female']);
    // Red proof: the same core does not read the old keys any more.
    assert.equal(z.identitaetNamensteile(PERSON).vn, '');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// A product from the real recipe, with a change in the module bereich-ablauf.
const build = (change) => {
  const module = VP.modulDateienFuer(VP.PRODUKTE.find((p) => p.slug === 'privat-de')).map((p) => ({ roh: JSON.parse(fs.readFileSync(p, 'utf8')), basisname: path.basename(p) }));
  change(module.find((m) => m.roh.inhalt === 'bereich-ablauf').roh.eintraege);
  return P.produktTextErzeugen(require('../tools/lib/ab-werk-listen.js').listenFuellen(KERN), { modulauswahl: [], vorDepotKonfigurationInhaltFn: (l) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(l) + ';\n', unsignierteModule: module });
};

test('[Person fields · build] no product is built when a field of the person is missing', () => {
  assert.doesNotThrow(() => build(() => {}));
  for (const f of [(e) => { delete e.personFields.last; }, (e) => { e.personFields.born = ''; }, (e) => { delete e.personFields; }]) assert.throws(() => build(f), /fields of the person missing/);
});

/* The entries of data.menschen[] and the parts of an address (sections `personEntries`, `addressFields`). */
const ENTRY_EXTRA = ['entryValue', 'recordPersonValue', 'personGeburtsjahr', 'personAlter', 'personPatchAusInlineNeuanlage', '_datensatzPersonenNamen', 'anschriftFuerAusgabe', '_anschriftTeileNachRegel'];
const entryAccess = (text) => [...text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
  .matchAll(/\b(?:m|e|p|person|ankerPerson|patch|teile|raus)\.(?:familyName|givenName|birthDate|birthPlace|yearOfBirthIfTheExactDayIs|houseNumber|postalCode)\b/g)].map((m) => m[0]);
const ENTRY = { id: 'a', name: 'Erika Beispiel', familyName: 'Beispiel', givenName: 'Erika', birthDate: '1980-02-03', street: 'Musterweg', houseNumber: '7', postalCode: '10115', city: 'Berlin' };

// The functions that read or write an entry through its meaning. Import and export through the format code have their own meanings there.
const ENTRY_FUNCTIONS = ['_anschriftTeileNachRegel', 'anschriftFuerAusgabe', '_datensatzPersonenNamen', '_kindPodGeburtsjahr', 'personPatchAusInlineNeuanlage', 'personVollzeile',
  'personGeburtsjahr', 'personAlter', 'prueftermineUebergaben', 'personFormVorbereiten', 'flowKindSubDepotAnlegen', 'flowDelegationsExportEntscheid', 'flowImportVorschau'];
const body = (name) => { const a = KERN.indexOf('\nfunction ' + name + '('); assert.ok(a > 0, name); return KERN.slice(a, KERN.indexOf('\n}\n', a)); };

test('[Person entries] these functions name no field of an entry by its stored key; red proof', () => {
  for (const name of ENTRY_FUNCTIONS) assert.deepEqual(entryAccess(body(name)), [], name);
  assert.deepEqual(entryAccess("const v = ankerPerson.familyName; teile.houseNumber; _datumTeile(p.birthDate);"), ['ankerPerson.familyName', 'teile.houseNumber', 'p.birthDate']);
});

test('[Person entries] stored keys and results are the ones from before', () => {
  const z = ladeKern({ zusatzBindungen: ENTRY_EXTRA }).V.__zusatz;
  assert.equal(z.personGeburtsjahr(ENTRY), 1980);
  assert.equal(z.personGeburtsjahr({ yearOfBirthIfTheExactDayIs: '1975' }), 1975);
  assert.equal(z.personAlter(ENTRY, '2026-02-02'), 45);
  assert.deepEqual({ ...z.personPatchAusInlineNeuanlage(' Kim ', '2020-01-02', '2020', '') }, { name: 'Kim', birthDate: '2020-01-02', yearOfBirthIfTheExactDayIs: '2020' });
  assert.equal(z._datensatzPersonenNamen({ personen: [{ ref: 'r', givenName: 'Erika', familyName: 'Beispiel' }] }).get('r'), 'Erika Beispiel');
  const a = z.anschriftFuerAusgabe(ENTRY);
  assert.deepEqual([a.zeile, a.vollstaendig, a.postcode, a.town], ['Musterweg 7, 10115 Berlin', true, '10115', 'Berlin']);
  assert.deepEqual({ ...z._anschriftTeileNachRegel('Musterweg 7', '10115 Berlin') }, { street: 'Musterweg', houseNumber: '7', postalCode: '10115', city: 'Berlin' });
});

test('[Person entries] without the sections an address is never called complete', () => {
  const z = ladeKern({ blank: true, zusatzBindungen: ENTRY_EXTRA }).V.__zusatz;
  assert.equal(z.anschriftFuerAusgabe(ENTRY).vollstaendig, false);
  assert.equal(z.personAlter(ENTRY, '2026-02-02'), null);
});

test('[Person entries · build] no product is built when a field of an entry or a part of the address is missing', () => {
  for (const f of [(e) => { delete e.personEntries.fields.born; }, (e) => { delete e.personEntries.registerNames.familyName; }, (e) => { e.addressFields.town = ''; }, (e) => { delete e.addressFields; }]) {
    assert.throws(() => build(f), /fields of a person entry or an address missing/);
  }
});

test('[Input kinds] spaces and letters of an e-mail address, a phone number and an IBAN are written as before', () => {
  const { V } = ladeKern({ zusatzBindungen: ['_feldWertNormalisiert'] }), write = V.__zusatz._feldWertNormalisiert;
  assert.deepEqual([write('email', ' A b@Example.ORG '), write('tel', ' 030  12 34 '), write('iban', ' de02  1203 '), write('numeric', ' 7 '), write(undefined, ' A ')],
    ['ab@example.org', '030 12 34', 'DE02 1203', ' 7 ', ' A ']);
});

test('[Input kinds · build] no product is built when a kind of input has no rule or half a rule', () => {
  assert.doesNotThrow(() => build(() => {}));
  for (const kind of ['email', 'tel', 'iban', 'numeric']) {
    assert.throws(() => build((e) => { delete e.inputTypes[kind]; }), new RegExp('kinds of input without a rule .*' + kind));
    assert.throws(() => build((e) => { delete e.inputTypes[kind].spaces; }), new RegExp('kinds of input without a rule .*' + kind));
  }
  assert.throws(() => build((e) => { delete e.inputTypes; }), /email, iban, numeric, tel/);
  // The kinds stand in modules of different types; a kind that only an area names must be found as well.
  const recipe = VP.modulDateienFuer(VP.PRODUKTE.find((p) => p.slug === 'privat-de')).map((p) => fs.readFileSync(p, 'utf8')).filter((t) => /"eingabeTyp": *"iban"/.test(t)).map((t) => JSON.parse(t).modulTyp);
  assert.ok(recipe.length && recipe.every((typ) => typ !== 'inhalt' && typ !== 'formatZuordnung'), 'precondition: iban stands only in modules of another type');
});

/* The form of a person and the list of stored keys (personEntries.formFields, stored, further). Both are pinned here as they were in the
   core before: what is stored in existing depots keeps its key, and a key may only be added. */
const OUT = { inContacts: true };   // may leave the depot with a contact
const FORM = [['name', 'text', OUT], ['familyName', 'text', OUT], ['givenName', 'text', OUT], ['beziehung', 'text', OUT], ['birthDate', 'datum', { keineZukunft: true, datumJahrMin: 1900 }],
  ['yearOfBirthIfTheExactDayIs', 'text', { eingabeTyp: 'numeric' }], ['birthPlace', 'text'], ['gender', 'auswahl', { sensibel: true }], ['tel', 'text', { eingabeTyp: 'tel', ...OUT }],
  ['email', 'text', { eingabeTyp: 'email', ...OUT }], ['street', 'text', OUT], ['houseNumber', 'text', OUT], ['postalCode', 'text', OUT], ['city', 'text', OUT],
  ['adresse', 'text', { nurMitWert: true, nurAnzeige: true, ersetztDurch: ['street', 'houseNumber', 'postalCode', 'city'] }], ['aufgabe', 'text'],
  ['institution', 'ref', { entitaet: 'institution' }], ['anmerkung', 'text'], ['nichtMitgeben', 'checkbox'], ['verstorben', 'checkbox']];
const STORED = ['name', 'familyName', 'givenName', 'beziehung', 'birthDate', 'yearOfBirthIfTheExactDayIs', 'birthPlace', 'gender', 'tel', 'email', 'street', 'houseNumber', 'postalCode',
  'city', 'adresse', 'aufgabe', 'fachrichtung', 'notariatsnummer', 'anmerkung'];
const plain = (x) => JSON.parse(JSON.stringify(x));

test('[Person form] fields, order and properties are the ones from before, each with its text; the core lists none of them', () => {
  const { V } = ladeKern({ zusatzBindungen: ['PERSON_NEU_WEITERE_FELD', 'STRINGS'] });
  const fields = V.MENSCHEN_REGISTER_FELD.unterFelder;
  assert.deepEqual(plain(fields).map(({ id, typ, ...rest }) => { for (const k of ['label', 'ausgabeLabel', 'hint', 'platzhalter', 'beispiel', 'optionen']) delete rest[k]; return Object.keys(rest).length ? [id, typ, rest] : [id, typ]; }), FORM);
  for (const f of fields) assert.ok(typeof f.label === 'string' && f.label, 'text of ' + f.id);
  assert.deepEqual(plain(fields.filter((f) => f.ausgabeLabel !== undefined).map((f) => [f.id, f.ausgabeLabel])), [['name', 'Name']]);
  assert.deepEqual(plain(fields.find((f) => f.id === 'gender').optionen.map((o) => o.wert)), ['m', 'w', 'd', 'x', 'k']);
  assert.equal(fields.find((f) => f.id === 'nichtMitgeben').label, V.__zusatz.STRINGS.kontaktNichtMitgebenLabel);
  assert.equal(fields.find((f) => f.id === 'verstorben').hint, V.__zusatz.STRINGS.kontaktVerstorbenHint);
  assert.deepEqual(plain(V.__zusatz.PERSON_NEU_WEITERE_FELD.unterFelder.map((f) => f.id)), ['email', 'street', 'houseNumber', 'postalCode', 'city', 'anmerkung']);
  for (const name of ['personHinzufuegen', 'personAktualisieren', 'recordFormField']) assert.doesNotMatch(body(name), /'(?:familyName|birthPlace|fachrichtung|anmerkung|houseNumber)'/, name);
});

test('[Person form] stored keys: every one from before, in the same order; an update adds and changes, it removes nothing', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('pw-person-form-2026');
  V.akteurSelbstErklaeren('Ilse');
  const all = Object.fromEntries(STORED.map((k) => [k, 'value of ' + k]));
  const id = V.personHinzufuegen(Object.assign({}, all, { nichtMitgeben: true }));
  const entry = () => plain(V.getData().menschen.find((m) => m.id === id));
  assert.deepEqual(Object.entries(entry()), Object.entries({ id, ...all, nichtMitgeben: true }));
  V.personAktualisieren(id, { tel: '030 1', city: '' });
  assert.deepEqual(Object.entries(entry()), Object.entries({ id, ...all, tel: '030 1', city: '', nichtMitgeben: true }));
});

test('[Person form] without the module no given text is dropped', async () => {
  const { V } = ladeKern({ blank: true });
  await V.depotAnlegen('pw-person-form-2026');
  const id = V.personHinzufuegen({ name: 'Erika', birthPlace: 'Köln', anmerkung: 'x', leer: '' });
  V.personAktualisieren(id, { tel: '030 1' });
  assert.deepEqual(plain(V.getData().menschen.find((m) => m.id === id)), { id, name: 'Erika', birthPlace: 'Köln', anmerkung: 'x', tel: '030 1' });
});

test('[Person form · build] no product is built when a text of the form would not be stored, or a field of the form is missing', () => {
  assert.doesNotThrow(() => build(() => {}));
  const without = (list, id) => list.filter((x) => (x.id || x) !== id);
  for (const f of [(e) => { e.personEntries.stored = without(e.personEntries.stored, 'birthPlace'); }, (e) => { delete e.personEntries.stored; }, (e) => { delete e.personEntries.formFields; },
    (e) => { e.personEntries.formFields = without(e.personEntries.formFields, 'verstorben'); }, (e) => { e.personEntries.formFields = without(e.personEntries.formFields, 'email'); },
    (e) => { delete e.personEntries.formFields.find((x) => x.id === 'nichtMitgeben').mark; }, (e) => { e.addressFields.town = 'street'; }]) {
    assert.throws(() => build(f), /fields of a person entry or an address missing/);
  }
  // Versions delivered before the gender was stored are still built: the shop builds earlier files with the tool of today.
  assert.doesNotThrow(() => build((e) => { e.personEntries.stored = without(e.personEntries.stored, 'gender'); }));
  const form = (e, id) => e.personEntries.formFields.find((x) => x.id === id);
  for (const [f, named] of [
    // The mark on another field: the tick would be lost and the person would not count as withheld.
    [(e) => { delete form(e, 'nichtMitgeben').mark; form(e, 'verstorben').mark = 'withhold'; }, /mark withhold, mark deceased/],
    [(e) => { delete form(e, 'nichtMitgeben').mark; e.personEntries.formFields.push({ id: 'other', typ: 'checkbox', mark: 'withhold' }); e.personEntries.stored.push('other'); }, /mark withhold\)/],
    [(e) => { form(e, 'anmerkung').mark = 'withhold'; }, /mark withhold\)/],
    // Stored without a field of the form.
    [(e) => { e.personEntries.stored = without(e.personEntries.stored, 'fachrichtung'); }, /stored fachrichtung\)/],
    [(e) => { e.personEntries.stored = without(e.personEntries.stored, 'notariatsnummer'); }, /stored notariatsnummer\)/],
    // Any other type of field, and an exception that changes its type.
    [(e) => { e.personEntries.formFields.push({ id: 'other', typ: 'auswahl' }); }, /stored other\)/],
    [(e) => { e.personEntries.formFields.push({ id: 'other', typ: 'checkbox' }); }, /stored other\)/],
    [(e) => { form(e, 'institution').typ = 'text'; }, /stored institution\)/],
  ]) assert.throws(() => build(f), named);
});

test('[Date years] the limits of a date come from the module and are the same as before', () => {
  const { V } = ladeKern();
  assert.deepEqual([V.DATUM_JAHR_MIN_GEBURT, V.DATUM_JAHR_MIN_WEIT, V._datumJahrMaxZukunft() - new Date().getUTCFullYear()], [1900, 1800, 50]);
  const last = V._datumJahrMaxZukunft();
  assert.deepEqual(['1799-12-31', '1800-01-01', last + '-12-31', (last + 1) + '-01-01'].map((d) => V._datumPlausibel(d)), [false, true, true, false]);
});

test('[Date years · build] no product is built when a year is missing or the order is wrong', () => {
  for (const n of ['born', 'earliest', 'yearsAhead']) for (const f of [(e) => { delete e.dateYears[n]; }, (e) => { e.dateYears[n] = '1900'; }]) assert.throws(() => build(f), new RegExp('years of a date .*' + n));
  assert.throws(() => build((e) => { delete e.dateYears; }), /born, earliest, yearsAhead/);
  assert.throws(() => build((e) => { e.dateYears.earliest = 1950; }), /earliest after born/);
});

/* The marks of a person, what an authority may ask for, the former keys and the groups of the navigation (24.12.2026): the module says them. */
const REQUESTABLE = ['name', 'familyName', 'givenName', 'birthDate', 'birthYear', 'birthPlace', 'street', 'houseNumber', 'postalCode', 'city', 'telephone', 'deceased'];
const FORMER = [['geburtsdatum', 'birthDate'], ['geburtsjahr', 'yearOfBirthIfTheExactDayIs'], ['geburtsort', 'birthPlace']];
const MARK_EXTRA = ['personWithheld', 'recordMarkField', 'ANFRAGE_PERSON_FELDER', '_withheldPeople', '_BEREICH_ABLAUF'];
// A core whose module bereich-ablauf is changed after the build, as an invented product would bring it.
async function withFlow(change, use, options) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'person-marks-'));
  try {
    const text = testProduktText(KERN, { slug: 'privat-de' }), changed = plain(MODULE), old = JSON.stringify(MODULE);
    assert.equal(text.split(old).length, 2, 'precondition: the module is built in once');
    change(changed);
    const file = path.join(dir, 'vivodepot.html');
    fs.writeFileSync(file, text.replace(old, () => JSON.stringify(changed)));
    return await use(ladeKern({ htmlPfad: file, zusatzBindungen: MARK_EXTRA, ...options }).V);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const formField = (e, id) => e.personEntries.formFields.find((f) => f.id === id);
const renameMark = (from, to) => (e) => { formField(e, from).id = to; };
/* Two contacts, the second one with the mark of the given name: what leaves the depot with the contacts, and what an answer says about each. */
async function released(V, mark) {
  await V.depotAnlegen('pw-person-marks-2026');
  V.akteurSelbstErklaeren('Ilse');
  const open = V.personHinzufuegen({ name: 'Olga Offen', tel: '030 11', city: 'Bonn' });
  const closed = V.personHinzufuegen({ name: 'Petra Privat', tel: '030 22', city: 'Köln', [mark]: true });
  const card = V.vcardMenschen(), field = 'people.spouseOrCivilPartner';
  const cityOf = (ref) => {
    const d = V.getData();
    d.sektoren.people = Object.assign({}, d.sektoren.people, { spouseOrCivilPartner: { ref } });
    const answer = V.anfrageAntwortDatensatz({ modulTyp: 'anfrage', anfrageVersion: 1, von: 'Probe', zweck: 'Probe', grundlage: 'Probe', vorgang: 'P-1', gestelltAm: '2026-12-24', gueltigBis: '2099-12-31',
      felder: [{ kennung: field, zweck: 'Probe', pflicht: true, personFelder: ['people.person/city'] }], antwort: { art: 'einmalpasswort', an: 'probe@beispiel.invalid' } }, { sensibel: true });
    return ((answer && answer.personen) || []).filter((p) => p.ref === ref).map((p) => p.city || null);
  };
  return { stored: V.getData().menschen.find((m) => m.id === closed)[mark] === true, card: [card.includes('Olga Offen'), card.includes('Petra Privat')], cities: [cityOf(open), cityOf(closed)] };
}
const KEPT_BACK = { stored: true, card: [true, false], cities: [['Bonn'], [null]] };

test('[Person marks] what may be asked for, the former keys and the root of the texts are the ones from before', () => {
  const { V } = ladeKern({ zusatzBindungen: MARK_EXTRA });
  assert.deepEqual(plain(V.__zusatz.ANFRAGE_PERSON_FELDER), REQUESTABLE);
  assert.deepEqual(plain(V.PERSONEN_SCHLUESSEL_ALT_ZU_NEU_88), FORMER);
  assert.equal(MODULE.personEntries.textKey, 'menschenRegister');
  assert.deepEqual(['withhold', 'deceased'].map((m) => V.__zusatz.recordMarkField(m)), ['nichtMitgeben', 'verstorben'], 'as stored depots carry them');
});

test('[Person marks] a marked person stays out; an invented module with another name for the mark works the same', async () => {
  assert.deepEqual(await released(ladeKern({ zusatzBindungen: MARK_EXTRA }).V, 'nichtMitgeben'), KEPT_BACK);
  assert.deepEqual(await withFlow(renameMark('nichtMitgeben', 'xxPrivate'), (V) => released(V, 'xxPrivate')), KEPT_BACK);
  // Red proof: the same core does not know the old name there; it is neither stored nor obeyed.
  const old = await withFlow(renameMark('nichtMitgeben', 'xxPrivate'), (V) => released(V, 'nichtMitgeben'), { kennungsPruefungAus: true });
  assert.deepEqual([old.stored, old.card], [false, [true, true]]);
});

test('[Person marks] without the mark in the module nobody is given away', async () => {
  const none = await withFlow((e) => { delete formField(e, 'nichtMitgeben').mark; }, async (V) => ({ ...await released(V, 'nichtMitgeben'), withheld: V.__zusatz._withheldPeople().length }));
  assert.deepEqual([none.card, none.cities, none.withheld], [[false, false], [[null], [null]], 2]);
});

test('[Person marks] an authority may ask only for what the module lists; without the list for nothing', async () => {
  const cities = (change) => withFlow(change, async (V) => (await released(V, 'nichtMitgeben')).cities[0]);
  assert.deepEqual(await cities(() => {}), ['Bonn'], 'precondition');
  assert.notDeepEqual(await cities((e) => { e.personEntries.requestable = e.personEntries.requestable.filter((n) => n !== 'city'); }), ['Bonn']);
  assert.notDeepEqual(await cities((e) => { delete e.personEntries.requestable; }), ['Bonn']);
});

test('[Area groups] order, titles and members come from the module; an invented group works, and no area disappears', async () => {
  const groups = (V) => V.bereicheNachCluster().map((g) => [g.cluster, g.titel, g.bereiche.length]);
  const before = groups(ladeKern().V);
  assert.deepEqual(before.map((g) => g[0]), ['ich-mensch', 'alltag', 'geld-absicherung', 'gesundheit-krisen', 'bildung-verwaltung']);
  assert.equal(before.reduce((n, g) => n + g[2], 0), 13);
  const rename = (to) => (e) => { for (const [area, g] of Object.entries(e.cluster)) if (g === 'alltag') e.cluster[area] = to; };
  const invented = await withFlow((e) => { e.groups.find((g) => g.id === 'alltag').id = 'xx-group'; rename('xx-group')(e); }, groups);
  assert.deepEqual(invented, before.map((g) => (g[0] === 'alltag' ? ['xx-group', g[1], g[2]] : g)));
  // A group that the module does not list: its areas go to the group for the rest.
  const lost = await withFlow(rename('xx-group'), groups);
  assert.equal(lost.reduce((n, g) => n + g[2], 0), 13);
  assert.equal(lost.at(-1)[0], 'module');
});

test('[Person marks · build] no product is built when one of these statements is missing or names something unknown', () => {
  const p = (f) => (e) => f(e.personEntries);
  for (const [f, named] of [
    [p((x) => { delete x.requestable; }), /: requestable\)/], [p((x) => { x.requestable.push('no-such-name'); }), /: requestable\)/], [p((x) => { x.requestable.push('city'); }), /: requestable\)/],
    [p((x) => { delete x.previousKeys; }), /: previousKeys\)/], [p((x) => { x.previousKeys[0][1] = 'no-such-key'; }), /: previousKeys\)/], [p((x) => { x.textKey = ''; }), /: textKey\)/],
    [(e) => { delete e.groups; }, /groups, cluster\./], [(e) => { delete e.groups[1].satz; }, /: groups\)/], [(e) => { e.cluster.identity = 'xx-group'; }, /: cluster\.identity\)/],
    [(e) => { delete e.subfieldsKeptUnderFormerKey; }, /: subfieldsKeptUnderFormerKey\)/], [(e) => { e.subfieldsKeptUnderFormerKey[0] = 'x.y/z'; }, /: subfieldsKeptUnderFormerKey\)/],
  ]) assert.throws(() => build(f), named);
});
