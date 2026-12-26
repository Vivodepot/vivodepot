'use strict';
/* THE TYPES OF ORIGINALS COME FROM A MODULE (FF06, 23.12.2026, U2-ADR-048 addendum).
   A document that is kept as it was issued is recognised by a check module of the kind dokumenttyp@1, never by the kernel. Checked here:
     (1) the kernel names no type, and a recipe without such a module is not built;
     (2) with an invented second module a new type works without a change of the kernel: recognition, storage, label, PDF template;
     (3) without any module the stricter side holds: a stored original whose type nobody knows becomes sensitive and still opens and downloads;
     (4) the presence of a signature is shown, but never makes an original „checked“;
     (5) the module names the key under which a depot keeps the identifier: the kernel names it nowhere, a depot stays as it is, and without the
         statement every original is sensitive and locked: not shared, no fields, no new one taken in.
   Each statement has its red proof. The types themselves: tests/med-dok-typen-aus-modulen.test.js.
   Rot-Beweis: the checks named "red proof". */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');
const { listenFuellen } = require('../tools/lib/ab-werk-listen.js');
const { produktTextErzeugen, _unsigniertesModulKlassifizieren, erscheinungsbildSchriftenVorBacken } = require('../tools/lib/produkt-text-erzeugen.js');
const { PRODUKTE, modulDateienFuer, ORIGINALE_GESUNDHEIT_PFAD } = require('../tools/lib/vier-produkte.js');

const ROOT = path.join(__dirname, '..');
const SOURCE = fs.readFileSync(path.join(ROOT, 'vivodepot.html'), 'utf8');
const ORIGINALS = JSON.parse(fs.readFileSync(ORIGINALE_GESUNDHEIT_PFAD, 'utf8'));
const PASSWORD = 'probe-passwort-1';
const bundle = (profile, more) => JSON.stringify({ resourceType: 'Bundle', type: 'document', meta: { profile: [profile] }, ...more, entry: [
  { resource: { resourceType: 'Composition', status: 'final', title: 'Beispiel', author: [{ display: 'Probe-Stelle' }] } }] });
const IPS = bundle('http://hl7.org/fhir/uv/ips/StructureDefinition/Bundle-uv-ips');

/* The product privat-de, its modules through `change`. */
let shell = null;
function build(change) {
  const files = modulDateienFuer(PRODUKTE.find((p) => p.slug === 'privat-de'));
  const modules = change(files.map((file) => ({ name: path.basename(file), raw: JSON.parse(fs.readFileSync(file, 'utf8')) })))
    .map(({ name, raw }) => _unsigniertesModulKlassifizieren(raw, name));
  const text = listenFuellen(mitBibliothekenLesen(path.join(ROOT, 'vivodepot.html')));
  erscheinungsbildSchriftenVorBacken(text, modules);
  shell = shell || require('./load-issuer.js').ladeIssuer().V.vorDepotKonfigurationDateiInhalt;
  return produktTextErzeugen(text, { modulauswahl: [], vorDepotKonfigurationInhaltFn: shell, unsignierteModule: modules,
    serviceWorkerVorhanden: false, mitEntwicklerleiste: true, mitTestflaeche: true }).text;
}
const isTypeModule = (m) => m.raw.modulTyp === 'pruefmodul' && m.raw.art === 'dokumenttyp@1';
function load(text) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'original-types-'));
  try {
    const file = path.join(folder, 'vivodepot.html');
    fs.writeFileSync(file, text);
    return ladeKern({ htmlPfad: file }).V;
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
}
const PLACE = 'const AB_WERK_PRUEFMODUL_QUELLEN = [';
/* The built product with other check modules: what the build refuses, made by hand. */
function withCheckModules(change) {
  const text = build((all) => all), start = text.indexOf(PLACE);
  assert.ok(start > 0, 'precondition: the check modules stand in the product');
  const end = text.indexOf('\n', start);
  const line = text.slice(start, end);
  const list = JSON.parse(line.slice(line.indexOf('['), line.lastIndexOf(']') + 1));
  const kept = change(list);
  assert.notDeepEqual(kept, list, 'precondition: a type module was there');
  return load(text.slice(0, start) + 'const AB_WERK_PRUEFMODUL_QUELLEN = ' + JSON.stringify(kept).replace(/</g, '\\u003c') + ';' + text.slice(end));
}
const onlyLeaflet = (list) => list.filter((m) => m.art !== 'dokumenttyp@1' || m.kennung === 'epi-packungsbeilage');
const withoutTypes = () => withCheckModules((list) => list.filter((m) => m.art !== 'dokumenttyp@1'));
const withoutStore = () => withCheckModules((list) => list.map(({ store, ...m }) => m));

test('[Original types·Kernel] the kernel source names no pattern, no package and no short form of a type', () => {
  const named = (text) => ORIGINALS.dokumenttypen.flatMap((d) => [d.paket, d.profilMuster, d.profilMuster.replace(/\//g, '\\/'), "'" + d.pdf.kurzform + "'"]).filter((x) => text.includes(x));
  const code = require('../tools/nur-vom-test-erreicht-pruefen.js').entkommentiert(SOURCE);
  assert.deepEqual(named(code), []);
  assert.deepEqual(named(code + "\nconst X = 'hl7.fhir.eu.hdr';"), ['hl7.fhir.eu.hdr'], 'red proof');
});

test('[Original types·Build] a recipe without a module that names the types is not built', () => {
  assert.throws(() => build((all) => all.filter((m) => !isTypeModule(m))), /no check module that names the types of originals \(dokumenttyp@1\), not built/);
  assert.throws(() => build((all) => all.map((m) => (isTypeModule(m) ? { name: m.name, raw: { ...m.raw, dokumenttypen: [] } } : m))), /not built/, 'an empty list is none');
  assert.ok(build((all) => all).includes('hl7.fhir.uv.ips'), 'red proof: the same recipe with its modules builds');
});

test('[Original types·Build] a recipe that lacks only the module of the health originals is not built, although the package leaflet brings types', () => {
  const recipe = (all) => all.filter((m) => !isTypeModule(m) || m.raw.kennung === 'epi-packungsbeilage');
  let left = [];
  assert.throws(() => build((all) => { left = recipe(all).filter(isTypeModule); return recipe(all); }), /has to name the key of the saved identifier \(store\).*not built. Found: none/);
  assert.equal(left.length, 1, 'precondition: a module with types is still in the recipe');
  assert.ok(left[0].raw.dokumenttypen.length > 0, 'precondition: and it has rows');
});
test('[Original types·Build] a row that the kernel would drop, or a type or package named twice, is not built', () => {
  const row = (change) => (all) => all.map((m) => (isTypeModule(m) && m.raw.store ? { name: m.name, raw: { ...m.raw, dokumenttypen: m.raw.dokumenttypen.map((z, i) => (i === 2 ? { ...z, ...change } : z)) } } : m));
  const cases = [[{ typ: 'HDR' }, 'typ'], [{ profilMuster: '(' }, 'profilMuster'], [{ profilMuster: '.*' }, 'profilMuster'], [{ paket: ' ' }, 'paket'], [{ beschriftung: '' }, 'beschriftung'],
    [{ pdf: {} }, 'pdf.kurzform'], [{ mime: 'json' }, 'mime'], [{ typ: 'lab' }, 'typ lab named twice'], [{ paket: 'hl7.fhir.uv.ips#9' }, 'paket hl7.fhir.uv.ips named twice']];
  for (const [change, what] of cases) assert.throws(() => build(row(change)), (e) => e.message.includes('not built') && e.message.includes(what), JSON.stringify(change));
  assert.ok(build(row({ mime: 'application/json' })), 'red proof: a complete row builds');
});

test('[Original types·Build] the module has to carry each of the four types that depots already keep', () => {
  const without = (typ) => (all) => all.map((m) => (isTypeModule(m) && m.raw.store ? { name: m.name, raw: { ...m.raw, dokumenttypen: m.raw.dokumenttypen.filter((z) => z.typ !== typ) } } : m));
  for (const typ of ['lab', 'lab-myhealth', 'hdr', 'ips']) assert.throws(() => build(without(typ)), (e) => e.message.endsWith('not built: ' + typ), typ);
  const other = (all) => all.map((m) => (isTypeModule(m) && m.raw.store ? { name: m.name, raw: { ...m.raw, dokumenttypen: m.raw.dokumenttypen.map((z) => (z.typ === 'hdr' ? { ...z, paket: 'example.anders' } : z)) } } : m));
  assert.throws(() => build(other), /already keep, not built: hdr/, 'the type alone does not do, the package is what a depot carries');
  assert.ok(build(without('none')), 'red proof: with all four it builds');
});

test('[Original types·Build] a credential that is only kept never stands among the originals: the link would let it out, so nothing is built', () => {
  const angaben = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'format-module', 'zuordnung-format-angaben-modul.json'), 'utf8'));
  const kept = angaben.zeilen.bildungsnachweis.arten;
  assert.ok(kept.length >= 2, 'precondition: the module names the credentials that are only kept');
  const second = (row) => (all) => all.concat([{ name: 'second-modul.json', raw: { ...INVENTED, dokumenttypen: [{ ...INVENTED.dokumenttypen[0], ...row }] } }]);
  for (const k of kept) {
    for (const row of [{ paket: k.package }, { paket: k.package + '#9' }, { paket: k.package.toUpperCase() }, { typ: k.typ }]) {
      assert.throws(() => build(second(row)), /among the credentials that are only kept.*not built/, JSON.stringify(row));
    }
  }
  assert.ok(build(second({})), 'red proof: an invented type that nobody keeps builds');
});

const INVENTED = { modulTyp: 'pruefmodul', kennung: 'probe-originale', art: 'dokumenttyp@1', dokumenttypen: [
  { typ: 'probe', profilMuster: 'probe/Bundle-erfunden', paket: 'example.erfunden', beschriftung: 'strings:gibt-es-nicht.text', pdf: { kurzform: 'Probe' }, mime: 'application/json' },
  { typ: 'probe-schlicht', profilMuster: 'probe/Bundle-schlicht', paket: 'example.schlicht', beschriftung: 'strings:gibt-es-nicht.text', pdf: { kurzform: 'Schlicht' } }] };
test('[Original types·Stored key] the kernel names the stored key nowhere, and only the key that depots carry is built', () => {
  assert.equal(SOURCE.includes('gepruefteIG'), false);
  const code = require('../tools/nur-vom-test-erreicht-pruefen.js').entkommentiert(SOURCE);
  assert.equal(/_checkedPackage|_medDokGepruefteIG/.test(code), false);
  const store = (value) => (all) => all.map((m) => (isTypeModule(m) && m.raw.store ? { name: m.name, raw: { ...m.raw, store: value } } : m));
  for (const value of ['sensibel', 'package', '', undefined]) assert.throws(() => build(store(value)), /has to name the key of the saved identifier \(store\).*not built/, String(value));
  assert.throws(() => build((all) => all.concat([{ name: 'second-modul.json', raw: { ...INVENTED, store: 'gepruefteIG' } }])), /not built/, 'named twice');
  assert.ok(build(store('gepruefteIG')), 'red proof: the saved key builds');
});

test('[Original types·Second module] an invented type works without a change of the kernel', async () => {
  const V = load(build((all) => all.concat([{ name: 'probe-originale-modul.json', raw: INVENTED }])));
  await V.depotAnlegen(PASSWORD);
  const stored = (text) => { const id = V.importAutoritativDokument(text); return V.getData().mappe.find((m) => m.id === id); };
  const a = stored(bundle('http://example.org/probe/Bundle-erfunden'));
  assert.deepEqual([a.gepruefteIG, a.beschriftung, a.mime, a.sensibel, a.autoritativ, a.aussteller], ['example.erfunden', 'Probe', 'application/json', true, true, 'Probe-Stelle']);
  assert.equal(V.originalPdfTemplate(a).pdf.kurzform, 'Probe');
  const b = stored(bundle('http://example.org/probe/Bundle-schlicht'));
  assert.deepEqual([b.bereich, b.mime], ['health', 'application/fhir+json'], 'what a row leaves open is that of the first type');
  assert.equal(stored(IPS).gepruefteIG.split('#')[0], 'hl7.fhir.uv.ips', 'the types of the first module stay');
  const { V: plain } = ladeKern();
  await plain.depotAnlegen(PASSWORD);
  assert.equal(plain.importAutoritativDokument(bundle('http://example.org/probe/Bundle-erfunden')), null, 'red proof: without the module it is no known original');
});

const OLD = () => ({ schemaVersion: 89, sektoren: {}, mappe: [
  { id: 'a', bereich: 'health', autoritativ: true, sensibel: false, gepruefteIG: 'hl7.fhir.eu.hdr#0.1.0-ballot', mime: 'application/fhir+json', inhalt: 'data:application/fhir+json;base64,' + Buffer.from(IPS).toString('base64') },
  { id: 'b', bereich: 'health', autoritativ: true, sensibel: false, gepruefteIG: 'example.unbekannt#1', inhalt: '' },
  { id: 'c', bereich: 'education', autoritativ: true, sensibel: false, gepruefteIG: 'http://data.europa.eu/snb/model/context/edc-ap', inhalt: '' },
  { id: 'd', bereich: 'health', autoritativ: false, sensibel: false, inhalt: '' }] });
const withNoKind = () => { const d = OLD(); d.mappe.push({ id: 'e', bereich: 'allgemein', autoritativ: true, sensibel: false, inhalt: '' }); return d; };
const marks = (V, depot) => Object.fromEntries(V.depotNormalisieren(depot || OLD()).mappe.map((m) => [m.id, [m.sensibel, m.autoritativ, m.gepruefteIG || null]]));
test('[Original types·Stricter side] without any module every original of unknown type is sensitive and keeps its mark and its identifier', () => {
  const V = withoutTypes();
  assert.equal(V.MED_DOK_TYPEN.length, 0, 'precondition: no type is known');
  assert.deepEqual(marks(V), { a: [true, true, 'hl7.fhir.eu.hdr#0.1.0-ballot'], b: [true, true, 'example.unbekannt#1'],
    c: [true, true, 'http://data.europa.eu/snb/model/context/edc-ap'], d: [false, false, null] });
  assert.equal(marks(V, withNoKind()).e[0], true, 'also one without an identifier');
  assert.equal(V.recognisedOriginal(IPS), null, 'nothing is taken for a known original');
  assert.equal(V._autoritativKlartext(OLD().mappe[0]), IPS, 'the original stays readable, byte for byte');
});
test('[Original types·Stricter side] with the package leaflet as the only module of types, a health original is sensitive and locked', async () => {
  const V = withCheckModules(onlyLeaflet);
  assert.ok(V.MED_DOK_TYPEN.length > 0, 'precondition: some types are known');
  assert.equal(V.MED_DOK_TYPEN.some((d) => d.typ === 'hdr'), false, 'precondition: not those of the health originals');
  const after = marks(V, withNoKind());
  assert.deepEqual(['a', 'b', 'c', 'd', 'e'].map((id) => after[id][0]), [true, true, true, false, true]);
  await V.depotAnlegen(PASSWORD);
  V.getData().mappe = withNoKind().mappe;
  await assert.rejects(() => V.documentLinkParts('a', {}), { code: 'link:kind-not-shared' }, 'it is not shared');
  assert.equal(V.originalFieldsPlan('a'), null, 'it gives no fields');
});
test('[Original types·Stricter side] with the stored key but no type, all originals but the education credentials are sensitive', () => {
  const V = withCheckModules((list) => list.map((m) => (m.art === 'dokumenttyp@1' ? { ...m, dokumenttypen: [] } : m)));
  assert.equal(V.MED_DOK_TYPEN.length, 0, 'precondition: no type is known');
  const after = marks(V, withNoKind());
  assert.deepEqual(['a', 'b', 'c', 'd', 'e'].map((id) => after[id][0]), [true, true, false, false, true]);
});
test('[Original types·Stricter side] with the module only its types are lifted, as before', () => {
  assert.deepEqual(marks(ladeKern().V), { a: [true, true, 'hl7.fhir.eu.hdr#0.1.0-ballot'], b: [false, true, 'example.unbekannt#1'],
    c: [false, true, 'http://data.europa.eu/snb/model/context/edc-ap'], d: [false, false, null] });
});

test('[Original types·Stored key] without the statement every original is sensitive and locked, and its entry stays as it is', async () => {
  const V = withoutStore();
  assert.ok(V.MED_DOK_TYPEN.length > 0, 'precondition: only the key is missing');
  assert.deepEqual(marks(V, withNoKind()), { a: [true, true, 'hl7.fhir.eu.hdr#0.1.0-ballot'], b: [true, true, 'example.unbekannt#1'],
    c: [true, true, 'http://data.europa.eu/snb/model/context/edc-ap'], d: [false, false, null], e: [true, true, null] });
  await V.depotAnlegen(PASSWORD);
  V.getData().mappe = withNoKind().mappe;
  for (const id of ['a', 'e']) {
    const entry = V.getData().mappe.find((m) => m.id === id);
    await assert.rejects(() => V.documentLinkParts(id, {}), { code: 'link:kind-not-shared' }, id + ' is not shared');
    assert.deepEqual([V.ybGesundheitStandard(entry), V.originalFieldsPlan(id), V.originalPdfTemplate(entry)], [false, null, null]);
  }
  assert.throws(() => V.importAutoritativDokument(IPS), /original-store-missing/);
  assert.equal(V.getData().mappe.length, 5, 'nothing is taken in without its identifier');
  assert.equal(V._autoritativKlartext(OLD().mappe[0]), IPS, 'the original stays readable, byte for byte');
  const own = V.mappeEintrag(V.mappeEintragHinzufuegen({ beschriftung: 'Eigene Datei', inhalt: 'data:text/plain;base64,eA==' }));
  assert.equal(own.beschriftung, 'Eigene Datei', 'a file of the person is not affected');

  const { V: whole } = ladeKern();   // red proof: with the statement the same entries are shared and read as before
  assert.equal(marks(whole, withNoKind()).e[0], false);
  assert.equal(whole.ybGesundheitStandard(withNoKind().mappe[4]), true);
  assert.equal(whole.ybGesundheitStandard(OLD().mappe[0]), true);
});

test('[Original types·Signature] a signature is shown as present; the file cannot call itself checked', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen(PASSWORD);
  const kind = (more) => { const id = V.importAutoritativDokument(bundle('http://hl7.eu/fhir/hdr/StructureDefinition/bundle-eu-hdr', more)); return V.getData().mappe.find((m) => m.id === id); };
  const signed = kind({ signature: { data: 'eA==' } }), open = kind({ checked: true, verified: true, geprueft: true });
  assert.equal(V.mappePruefArt(signed), 'signatur');
  assert.equal(V.mappePruefArt(open), null, 'red proof: without a signature nothing is shown');
  assert.deepEqual(Object.keys(signed).sort(), Object.keys(open).sort(), 'no claim of the file reaches the entry');
  assert.equal(['geprueft', 'checked', 'verified'].some((k) => k in open), false);
});

test('[Original types·View] every health original is stored under the media type whose documents the preview shows', () => {
  const { V } = ladeKern();
  const shown = V.formatZuordnung('format-angaben')['document-view'].mimes;
  assert.ok(Array.isArray(shown) && shown.length >= 1);
  const rows = ORIGINALS.dokumenttypen;
  assert.ok(rows.length >= 4);
  for (const row of rows) assert.ok(shown.includes(row.mime), row.typ);
});
