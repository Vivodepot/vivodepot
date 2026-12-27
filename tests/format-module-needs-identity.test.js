'use strict';
/* The gate for the name and the date of birth also holds for a format module (U2-ADR-107, addendum for format modules 2026-12-25). A module whose
   output says `needsIdentity` never gives a file without them, whether they are not entered, held back by their mark or left out of a partial
   release. Finding FORMAT-MODUL-OHNE-NAMEN: a partial release without the name gave an IPS document that the HL7 validator refuses (ips-pat-1).
   The module here is the invented one of tests/ausgabe-bereich.test.js; all data is invented.
   [Identity·Not entered]   one window names what is missing and offers to complete it; no file
   [Identity·Held back]     marked as sensitive: no window, one sentence names the missing release; no file
   [Identity·Partial]       left out of the selection: no file at the build, and the reason goes to the way of the export
   [Identity·Goes]          with both, or with one released part of the name, the file leaves; a module without the word is as before
   [Identity·Own area]      an output of the area of the person: its window offers the release, so the way does not refuse beforehand
   [Identity·Admission]     the word is a truth value and belongs to an output of an area
   [Identity·One gate]      the summary and the format module ask the same function
   [Identity·Build]         no product is built without the texts of the gate
   RED PROOF: without the line in `bereichAusgabe` the file of a partial release leaves. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeMitAusgabe, warteAufDateien } = require('./ausgabe-fang.js');

const REPO = path.join(__dirname, '..');
const PLAIN = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'ausgabe-bereich-pruefmodul.json'), 'utf8'));
const copy = (x) => JSON.parse(JSON.stringify(x));
const MODULE = copy(PLAIN); MODULE.ausgabe.needsIdentity = true;
const NAME = ['givenName', 'familyName'], BORN = ['birthDate'];
const PERSON = { givenName: 'Maria', familyName: 'Mustermann', birthDate: '1950-03-14' };

async function vault({ without = [], marked = [], module = MODULE, load } = {}) {
  const k = ladeMitAusgabe(load), { V } = k, said = [], windows = [];
  await V.depotAnlegen('needs-identity-2026!');
  V.akteurSelbstErklaeren('Prüfung');
  for (const [f, w] of Object.entries(PERSON)) if (!without.includes(f)) V.sektorFeldSetzen('identity', f, w);
  V.sektorFeldSetzen('health', 'bloodType', 'A+');
  V.sensibelFeldSetzen('health', 'bloodType', false);   // so that only the identity decides whether there is a file
  for (const f of marked) V.sensibelFeldSetzen('identity', f, true);
  V.getData().formatModule = [copy(module)];
  assert.ok(V.exportFormatFuerId(module.format), 'precondition: the module is a way of export');
  V.ui.toast = (t) => { said.push(String(t)); };
  V.ui.modal = (o) => { windows.push(o); return () => {}; };
  return { k, V, said, windows };
}
const noFile = async (k, why) => { await warteAufDateien(k, 1, 300); assert.equal(k.gefangen.length, 0, why); };
const plain = (o) => String(o.koerperHTML).replace(/<[^>]+>/g, '');
const labels = (V, what) => what.map((k) => V.STRINGS[k]).join(', ');
const CASES = [
  ['the name', NAME, ['lueckeLabelName'], 'fhirNameTitel', 'exportIdentityNameText'],
  ['the date of birth', BORN, ['lueckeLabelGeburtsdatum'], 'fhirGeburtsdatumTitel', 'exportIdentityBornText'],
  ['both', NAME.concat(BORN), ['lueckeLabelName', 'lueckeLabelGeburtsdatum'], 'fhirIdentitaetTitel', 'exportIdentityText'],
];

for (const [what, fields, names, title, text] of CASES) {
  test('[Identity·Not entered] ' + what + ' missing: one window names it and offers to complete it, no file', async () => {
    const { k, V, said, windows } = await vault({ without: fields });
    for (const options of [undefined, { sensibel: true }]) {
      windows.length = 0;
      V.flowFormatExport(MODULE.format, options);
      assert.equal(windows.length, 1, 'one window, not the overview after it');
      assert.deepEqual([windows[0].titel, plain(windows[0])], [V.STRINGS[title], V.STRINGS[text]]);
      assert.equal(windows[0].primaerLabel, V.STRINGS.fhirGeburtsdatumCta);
    }
    assert.deepEqual(said, []);
    // Past the way of the person the build refuses too, and says the detail is missing.
    await V._formatExportDownload(V.exportFormatFuerId(MODULE.format), { sensibel: true });
    await noFile(k, 'no file');
    assert.deepEqual(said, [V.STRINGS.exportKennungFehlt.replace('{kennungen}', labels(V, names))]);
  });

  test('[Identity·Held back] ' + what + ' marked: no window, one sentence names the release, no file', async () => {
    const { k, V, said, windows } = await vault({ marked: fields });
    const sentence = V.STRINGS.exportKennungOhneFreigabe.replace('{kennungen}', labels(V, names));
    V.flowFormatExport(MODULE.format);
    assert.equal(windows.length, 0, 'the overview of this area cannot give the release, so it does not open');
    assert.deepEqual(said, [sentence]);
    const def = V.exportFormatFuerId(MODULE.format);
    assert.equal(def.baue({}), null);
    await noFile(k, 'no file');
    // Released for this one export as a whole, the file leaves.
    assert.equal(def.baue({ sensibel: true }).resourceType, 'Bundle');
  });

  test('[Identity·Partial] ' + what + ' left out of the selection: no file, the reason names it', async () => {
    const { V } = await vault();
    const def = V.exportFormatFuerId(MODULE.format), chosen = Object.keys(PERSON).filter((f) => !fields.includes(f)).map((f) => 'identity.' + f);
    const reasons = [], options = { sensibel: true, nurKennungen: new Set(chosen.concat('health.bloodType')), _ausgabeGruende: reasons };
    assert.equal(def.baue(options), null);
    assert.equal(reasons.length, 1);
    assert.deepEqual(copy(reasons[0].fehlend), names.map((n) => ({ name: V.STRINGS[n], label: V.STRINGS[n], eingetragen: true })));
    assert.equal(reasons[0].elsewhere, true);
    // An output in pages says its reasons itself, with the same sentence and not the general one.
    const own = V.planAusgabeGrundText(null, reasons[0]);
    assert.equal(own, V.STRINGS.exportKennungOhneFreigabe.replace('{kennungen}', labels(V, names)));
    assert.notEqual(own, V.STRINGS.planAusgabeGrundAllgemein);
  });
}

test('[Identity·Goes] with both the file leaves, one released part of the name is enough, and a module without the word is as before', async () => {
  const { k, V, said } = await vault();
  await V.flowFormatExport(MODULE.format, { sensibel: true });
  assert.equal(await warteAufDateien(k, 1, 4000), 1);
  assert.deepEqual(said.filter((t) => t.includes(V.STRINGS.lueckeLabelName)), []);
  assert.equal(V.exportFormatFuerId(MODULE.format).baue({}).resourceType, 'Bundle', 'nothing marked: also without a release of the marked');
  const part = V.exportFormatFuerId(MODULE.format).baue({ sensibel: true, nurKennungen: new Set(['identity.givenName', 'identity.birthDate', 'health.bloodType']) });
  assert.deepEqual(copy(part.entry[1].resource.name), [{ given: ['Maria'] }]);
  const old = await vault({ without: NAME.concat(BORN), module: PLAIN });
  assert.equal(old.V.exportFormatFuerId(PLAIN.format).baue({ sensibel: true }).resourceType, 'Bundle');
  old.V.flowFormatExport(PLAIN.format, { sensibel: true });
  assert.equal(old.windows.length, 0);
});

test('[Identity·Own area] an output of the area of the person: the way does not refuse beforehand, the build names the release that its window offers', async () => {
  const module = copy(MODULE); module.ausgabe.bereich = 'identity';
  const { k, V, said } = await vault({ marked: BORN, module });
  V.flowFormatExport(module.format);
  assert.deepEqual(said, [], 'the overview decides');
  await V._formatExportDownload(V.exportFormatFuerId(module.format), {});
  await noFile(k, 'no file');
  assert.deepEqual(said, [V.STRINGS.exportKennungNichtFreigegeben.replace('{kennungen}', V.STRINGS.lueckeLabelGeburtsdatum)]);
});

test('[Identity·Admission] the word is a truth value and belongs to an output of an area', async () => {
  const { V } = await vault();
  const verdict = (change) => { const m = copy(MODULE); change(m.ausgabe); return V.formatModulPruefen(m); };
  assert.equal(verdict(() => {}).kanal.needsIdentity, true);
  assert.equal(verdict((a) => { delete a.needsIdentity; }).kanal.needsIdentity, false);
  for (const wrong of ['ja', 1, [], {}]) assert.equal(verdict((a) => { a.needsIdentity = wrong; }).gueltig, false, JSON.stringify(wrong));
  // The register of the measured values does not hold to it, so it may not promise it. The same module without the word is taken in.
  const readings = (a) => { a.register = 'messwerte'; delete a.bereich; };
  assert.equal(verdict(readings).gueltig, false);
  assert.equal(verdict((a) => { readings(a); delete a.needsIdentity; }).gueltig, true, 'proof: only the word is refused');
});

function besideTheGate(core) {
  const body = (name) => new RegExp('\\nfunction ' + name + '\\([\\s\\S]*?\\n\\}\\n').exec(core)[0].replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  return ['flowSummaryExport', 'flowFormatExport'].filter((name) => (body(name).match(/_identityLacking\(/g) || []).length !== 1
    || /depotHatNamen\(|depotHatGeburtsdatum\(/.test(body(name)));
}
test('[Identity·One gate] the summary and the format module ask the same function, and no second question stands beside it', () => {
  const core = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  assert.deepEqual(besideTheGate(core), []);
  assert.deepEqual(besideTheGate(core.split('_identityLacking(').join('other(')), ['flowSummaryExport', 'flowFormatExport'], 'red proof: without the gate both are named');
});

test('[Identity·Build] no product is built without the texts of the gate', () => {
  const P = require('../tools/lib/produkt-text-erzeugen.js'), VP = require('../tools/lib/vier-produkte.js');
  const core = require('../tools/lib/bibliotheken-einsetzen.js').kernMitBibliotheken(require('../tools/lib/ab-werk-listen.js').gefuelltLesen(path.join(REPO, 'vivodepot.html')));
  const build = (change) => {
    const module = VP.modulDateienFuer(VP.PRODUKTE.find((p) => p.slug === 'privat-de')).map((p) => ({ roh: JSON.parse(fs.readFileSync(p, 'utf8')), basisname: path.basename(p) }));
    change(module.find((m) => m.roh.zuordnung === 'format-angaben').roh.zeilen['output-person']);
    return P.produktTextErzeugen(core, { modulauswahl: [], vorDepotKonfigurationInhaltFn: (l) => 'window.__vorDepotKonfiguration = ' + JSON.stringify(l) + ';\n', unsignierteModule: module });
  };
  assert.doesNotThrow(() => build(() => {}));
  assert.throws(() => build((z) => { delete z.texte.nameText; }), /output-person\.texte\.nameText/);
  assert.throws(() => build((z) => { delete z.texte; }), /output-person\.texte\.personTitle/);
});

const namesIn = (bundle) => (bundle.entry[1].resource.name || []);
function personTraces(bundle) {
  return namesIn(bundle).concat(JSON.stringify(bundle).includes('Mustermann') ? ['Mustermann'] : []);
}
test('[Identity·Partial·Rot-Beweis] without the line at the build the file of a partial release leaves', async () => {
  const core = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
  const LINE = 'const lacking = kanal.needsIdentity ? _identityMissing(kontext.person) : [];';
  assert.equal(core.split(LINE).length, 2, 'the line stands once in the core');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'needs-identity-')), file = path.join(dir, 'vivodepot.html');
  let v;
  try {
    fs.writeFileSync(file, core.replace(LINE, 'const lacking = [];'));
    v = await vault({ load: { htmlPfad: file, backen: true } });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  const bundle = v.V.exportFormatFuerId(MODULE.format).baue({ sensibel: true, nurKennungen: new Set(['health.bloodType']) });
  assert.equal(bundle.resourceType, 'Bundle');
  assert.deepEqual(personTraces(bundle), [], 'without a name, as in the finding');
});

module.exports = { PROBEN: [
  { fuer: '[Identity·One gate] the summary and the format module ask the same function, and no second question stands beside it', diskriminante: besideTheGate },
  { fuer: '[Identity·Partial·Rot-Beweis] without the line at the build the file of a partial release leaves', diskriminante: personTraces },
] };
