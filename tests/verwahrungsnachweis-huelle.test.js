'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Verwahrungsnachweis beim Weitergeben — die Hülle (28.09.2026, Verwahrung V1)
   ────────────────────────────────────────────────────────────────────────
   Neben „Original herunterladen" (U2-ADR-086 §2, byte-gleich) gibt es die
   Hülle: Bundle type=collection mit dem Original UNVERÄNDERT als Binary und
   einer Provenance (activity transmit, target das Binary, recorded die
   Herausgabe). Verwahrerin ist die Person selbst; handelt jemand für sie
   (Sub-Kontext), die RelatedPerson mit onBehalfOf — nie Vivodepot. Der
   Aussteller steht als author, aus dem Original gelesen; entity.what.identifier
   ist die Kennung des Originals.
   ROT-BEWEIS: ein Byte im Binary geändert; Vivodepot als Verwahrerin; die
   Provenance im Dokument selbst statt daneben (die Hand-Bauart v3).
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ladeKern } = require('./load-kern.js');

const FIX = (n) => fs.readFileSync(path.join(__dirname, 'fixtures', n));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

function befund(bundle, originalBytes) {
  const f = [];
  if (!bundle || bundle.type !== 'collection') f.push('keine Hülle (type ≠ collection)');
  const ents = (bundle && bundle.entry) || [];
  const byUrl = new Map(ents.map((x) => [x.fullUrl, x.resource]));
  const bin = ents.find((x) => x.resource && x.resource.resourceType === 'Binary');
  if (!bin) f.push('kein Binary');
  else if (sha(Buffer.from(bin.resource.data, 'base64')) !== sha(originalBytes)) f.push('Original nicht byte-gleich');
  const provs = ents.filter((x) => x.resource && x.resource.resourceType === 'Provenance').map((x) => x.resource);
  if (provs.length !== 1) f.push('nicht genau eine Provenance');
  const p = provs[0] || {};
  const act = ((p.activity || {}).coding || [])[0] || {};
  if (act.code !== 'transmit') f.push('activity ist nicht transmit');
  if (!bin || !(p.target || []).some((t) => t.reference === bin.fullUrl)) f.push('target zeigt nicht auf das Binary');
  const kust = (p.agent || []).find((a) => ((a.type || {}).coding || []).some((c) => c.code === 'custodian'));
  const who = kust && kust.who;
  const wer = who && who.reference ? byUrl.get(who.reference) : null;
  if (!wer || !['Patient', 'RelatedPerson'].includes(wer.resourceType)) f.push('Verwahrerin ist nicht Patient/RelatedPerson im Bundle');
  if (wer && wer.resourceType === 'RelatedPerson' && !(kust.onBehalfOf && byUrl.get(kust.onBehalfOf.reference) && byUrl.get(kust.onBehalfOf.reference).resourceType === 'Patient')) f.push('RelatedPerson ohne onBehalfOf Patient');
  if (/vivodepot/i.test(JSON.stringify(p.agent || []))) f.push('Vivodepot als Agent');
  return f;
}

async function mitOriginal(datei) {
  const { V } = ladeKern();
  await V.depotAnlegen('Verwahrung-2026!');
  V.akteurSelbstErklaeren('Maria');
  V.sektorFeldSetzen('identity', 'givenName', 'Maria');
  V.sektorFeldSetzen('identity', 'familyName', 'Musterfrau');
  const bytes = FIX(datei);
  const id = V.importAutoritativDokument(bytes.toString('utf8'), new Uint8Array(bytes));
  return { V, id, bytes };
}

test('[Verwahrung·Hülle] Laborbefund und Entlassbrief: Original byte-gleich als Binary, eine Provenance, Verwahrerin die Person', async () => {
  for (const datei of ['eigenprobe-eu-lab.json', 'eigenprobe-eu-hdr.json']) {
    const { V, id, bytes } = await mitOriginal(datei);
    assert.ok(id, 'Vorbedingung: autoritativ importiert — ' + datei);
    const b = V.custodyCover(id, new Date('2026-09-28T10:00:00Z'));
    assert.deepEqual(befund(b, bytes), [], datei);
    const p = b.entry.find((x) => x.resource.resourceType === 'Provenance').resource;
    const orig = JSON.parse(bytes.toString('utf8'));
    if (orig.identifier) assert.deepEqual(p.entity[0].what.identifier, orig.identifier, 'entity: Kennung des Originals');
    assert.equal(p.recorded, '2026-09-28T10:00:00.000Z');
    // Die Hülle ist kein IPS-Dokument: kein Profil-Anspruch am Patient, sonst wäre sie ohne Geburtsdatum
    // am HL7-Validator ungültig (birthDate min=1 in Patient-uv-ips; gemessen 28.09.2026).
    const pat = b.entry.find((x) => x.resource.resourceType === 'Patient').resource;
    assert.equal(pat.birthDate, undefined, 'Vorbedingung: Depot ohne Geburtsdatum');
    assert.equal(pat.meta, undefined, 'Patient der Hülle beansprucht kein Profil');
  }
});

test('[Verwahrung·Hülle] im Sub-Kontext ist die Verwahrerin die RelatedPerson mit onBehalfOf der Person', async () => {
  const { V } = ladeKern();
  await V.depotAnlegen('Verwahrung-Sub-2026!');
  V.akteurSelbstErklaeren('Mutter');
  const e = await V.subDepotAnlegen({ bezeichnung: 'Lea', inhaberin: 'Lea', verwaltungsTyp: 'verwaltet' }, 'Sub-Vw-2026!');
  await V.subDepotVertrauenOeffnen(e.depotUUID, 'Sub-Vw-2026!');
  V.subKontextBetreten(e.depotUUID);
  const bytes = FIX('eigenprobe-eu-lab.json');
  const id = V.importAutoritativDokument(bytes.toString('utf8'), new Uint8Array(bytes));
  const b = V.custodyCover(id);
  assert.deepEqual(befund(b, bytes), []);
  const p = b.entry.find((x) => x.resource.resourceType === 'Provenance').resource;
  const kust = p.agent.find((a) => a.type.coding[0].code === 'custodian');
  assert.ok(kust.onBehalfOf, 'onBehalfOf gesetzt');
});

test('[Verwahrung·Hülle·Rot-Beweis] verändertes Original, Vivodepot als Verwahrerin und die Provenance im Dokument fallen', async () => {
  const { V, id, bytes } = await mitOriginal('eigenprobe-eu-lab.json');
  const gut = V.custodyCover(id);
  const kopie = () => JSON.parse(JSON.stringify(gut));
  const a = kopie(); const bin = a.entry.find((x) => x.resource.resourceType === 'Binary').resource;
  const roh = Buffer.from(bin.data, 'base64'); roh[10] ^= 1; bin.data = roh.toString('base64');
  assert.ok(befund(a, bytes).includes('Original nicht byte-gleich'));
  const b = kopie(); const org = { fullUrl: 'urn:uuid:org', resource: { resourceType: 'Organization', name: 'Vivodepot GmbH' } };
  b.entry.push(org); b.entry.find((x) => x.resource.resourceType === 'Provenance').resource.agent.find((x) => x.type.coding[0].code === 'custodian').who = { reference: 'urn:uuid:org', display: 'Vivodepot GmbH' };
  const fb = befund(b, bytes);
  assert.ok(fb.includes('Vivodepot als Agent') && fb.includes('Verwahrerin ist nicht Patient/RelatedPerson im Bundle'));
  const doc = JSON.parse(bytes.toString('utf8')); doc.entry.push({ fullUrl: 'urn:uuid:p', resource: { resourceType: 'Provenance' } });
  assert.ok(befund(doc, bytes).includes('keine Hülle (type ≠ collection)'), 'die Hand-Bauart v3 (Provenance im Dokument) ist keine Hülle');
});

test('[Verwahrung·Hülle·Codes] the role of the original and its type come from the companion module; without them there is no cover', async () => {
  const os = require('node:os');
  const { html } = ladeKern();
  const bytes = FIX('eigenprobe-eu-lab.json');
  const cover = async (from, to, withoutType) => {
    assert.equal(html.split(from).length, 2, 'precondition: the code stands once: ' + from);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cover-codes-'));
    try {
      const file = path.join(dir, 'vivodepot.html');
      fs.writeFileSync(file, html.replace(from, () => to));
      const { V } = ladeKern({ htmlPfad: file });
      await V.depotAnlegen('Verwahrung-2026!');
      V.akteurSelbstErklaeren('Maria');
      const id = V.importAutoritativDokument(bytes.toString('utf8'), new Uint8Array(bytes));
      if (withoutType) V.getData().mappe.find((e) => e.id === id).mime = '';
      try { return V.custodyCover(id); } catch (e) { return e.message; }
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  };
  const role = (b) => b.entry.map((x) => x.resource).find((r) => r.resourceType === 'Provenance').entity[0].role;
  assert.equal(role(await cover('"quellenRolle":"source"', '"quellenRolle":"source"')), 'source', 'as delivered');
  assert.equal(role(await cover('"quellenRolle":"source"', '"quellenRolle":"xx-role"')), 'xx-role', 'another code in the module is written');
  assert.equal(await cover('"quellenRolle":"source"', '"quellenRolle":""'), 'fhir-original-code-missing');
  const type = '"originalMime":"application/fhir+json"';
  assert.equal((await cover(type, type, true)).entry[0].resource.contentType, 'application/fhir+json', 'as delivered');
  assert.equal(await cover(type, '"originalMime":""', true), 'fhir-original-code-missing');
});

test('[Verwahrung·Hülle·Modul·Rot-Beweis] without the row of the module or its format there is no cover', async () => {
  const { kernelWithSettings } = require('./kernel-with-settings.js');
  const bytes = FIX('eigenprobe-eu-lab.json');
  const cover = async (change) => {
    const files = [], V = kernelWithSettings(change, { ausgabeErfassen: (d) => files.push(d) });
    await V.depotAnlegen('Verwahrung-2026!');
    V.akteurSelbstErklaeren('Maria');
    const id = V.importAutoritativDokument(bytes.toString('utf8'), new Uint8Array(bytes));
    let made = null;
    try { made = V.custodyCover(id); } catch (_) { made = null; }
    await V.flowMappeVerwahrungHerunterladen(id);
    return { made: !!made, files: files.length };
  };
  assert.deepEqual(await cover(() => {}), { made: true, files: 1 }, 'precondition: with the row there is a cover');
  assert.deepEqual(await cover((rows) => { delete rows['custody-cover']; }), { made: false, files: 0 });
  assert.deepEqual(await cover((rows) => { delete rows['custody-cover'].format; }), { made: false, files: 0 });
});

test('[Verwahrung·Hülle] der erste Weg bleibt: „Original herunterladen“ ist weiter byte-gleich, der Knopf der Hülle steht daneben', () => {
  const kern = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
  assert.match(kern, /data-mappe-verwahrung=/);
  assert.match(kern, /data-mappe-herunterladen=/);
});

/* The cover of a held original (U2-ADR-444) says who keeps it. A detail that the person holds back must be missing there, as in the patient summary: with the field
   locked the cover is the same as if the field had never been filled, so no empty and no wrong element remains. Street and house number go out together or not
   at all (U2-ADR-467, addendum to no. 7). Every field of the identity is locked on its own,
   for the person herself and for a represented person, and the file of the button is the one that is read. */
const NOW = new Date('2026-12-01T10:00:00Z');
const ORIGINAL = FIX('eigenprobe-eu-lab.json');
const NAME = { givenName: 'Maria', familyName: 'Musterfrau', birthDate: '1961-04-17', gender: 'w' };
const PARTS = { street: 'Erfundweg', houseNumber: '7QX7', postalCode: '99998', city: 'Musterhausen' };
const LINES = { streetAddress: 'Zeilenweg 88', postcodeCity: '99997 Zeilenstadt' };
const TOGETHER = { street: ['street', 'houseNumber'], houseNumber: ['street', 'houseNumber'] };
const copy = (x) => JSON.parse(JSON.stringify(x));
const keep = (V) => V.importAutoritativDokument(ORIGINAL.toString('utf8'), new Uint8Array(ORIGINAL));

/* The two depots: her own, and one that she keeps for someone else. */
async function depots() {
  const files = [], { V } = ladeKern({ Blob, ausgabeErfassen: (f) => files.push(f) });
  await V.depotAnlegen('Huelle-Gesperrt-2026!');
  V.akteurSelbstErklaeren('Maria');
  const own = { V, files, id: keep(V) };
  const other = ladeKern({ Blob, ausgabeErfassen: (f) => files.push(f) }).V;
  await other.depotAnlegen('Huelle-Gesperrt-2026!');
  other.akteurSelbstErklaeren('Mutter');
  const e = await other.subDepotAnlegen({ bezeichnung: 'Lea', inhaberin: 'Lea', verwaltungsTyp: 'verwaltet' }, 'Sub-Gesperrt-2026!');
  await other.subDepotVertrauenOeffnen(e.depotUUID, 'Sub-Gesperrt-2026!');
  other.subKontextBetreten(e.depotUUID);
  return { own, represented: { V: other, files, id: keep(other) } };
}
/* Fills the identity, says which fields are held back, and reads the cover. The identifiers of a run are numbered in order. */
function cover(d, values, locked) {
  const { V } = d, data = V.getData();
  data.sektoren.identity = copy(values);
  data.sensibelFelder = { identity: Object.fromEntries(Object.keys(values).map((f) => [f, locked.includes(f)])) };
  return V.custodyCover(d.id, NOW);
}
const seenAs = (bundle) => {
  const seen = new Map();
  return JSON.stringify(bundle).replace(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, (x) => { if (!seen.has(x)) seen.set(x, 'U' + seen.size); return seen.get(x); });
};
const without = (values, fields) => Object.fromEntries(Object.entries(values).filter(([f]) => !fields.includes(f)));
const resource = (b, type) => b.entry.map((x) => x.resource).find((r) => r.resourceType === type);
const DEPOTS = depots();

for (const kind of ['own', 'represented']) for (const [form, address] of [['parts', PARTS], ['lines', LINES]]) {
  for (const f of Object.keys({ ...NAME, ...address })) {
    test('[Hülle·Gesperrt] ' + kind + ', ' + form + ': ' + f + ' fehlt, wenn es zurückgehalten ist', async () => {
      const d = (await DEPOTS)[kind], values = { ...NAME, ...address };
      const free = seenAs(cover(d, values, [])), absent = seenAs(cover(d, without(values, TOGETHER[f] || [f]), []));
      assert.notEqual(free, absent, 'Positivkontrolle: freigegeben steht es in der Hülle');
      assert.equal(seenAs(cover(d, values, [f])), absent);
    });
  }
}

/* No empty value anywhere, every reference leads to an entry, and what FHIR R4 requires of the three resources is there. */
function faults(bundle) {
  const out = [], urls = new Set(bundle.entry.map((x) => x.fullUrl));
  const walk = (x, at) => {
    if (x === null || x === undefined || x === '' || (typeof x === 'object' && !Object.keys(x).length)) { out.push('leer: ' + at); return; }
    if (typeof x !== 'object') return;
    if (typeof x.reference === 'string' && !urls.has(x.reference)) out.push('Verweis ohne Ziel: ' + at);
    for (const [k, v] of Object.entries(x)) walk(v, at + '.' + k);
  };
  walk(bundle, 'Bundle');
  const p = resource(bundle, 'Provenance') || {}, b = resource(bundle, 'Binary') || {};
  if (!b.contentType || !b.data) out.push('Binary unvollständig');
  if (!(p.target || []).length || !p.recorded || !(p.agent || []).length || p.agent.some((a) => !a.who)) out.push('Provenance unvollständig');
  if (!resource(bundle, 'Patient')) out.push('kein Patient');
  return out;
}

test('[Hülle·Gesperrt] ist alles zurückgehalten, bleibt eine vollständige Hülle ohne Angabe der Person; das Original darin lässt sich öffnen', async () => {
  for (const [kind, d] of Object.entries(await DEPOTS)) for (const address of [PARTS, LINES, { ...PARTS, ...LINES }]) {
    const values = { ...NAME, ...address }, b = cover(d, values, Object.keys(values)), patient = resource(b, 'Patient');
    assert.deepEqual(faults(b), [], kind);
    assert.deepEqual(Object.keys(patient).sort(), ['resourceType', 'text'], kind);
    const bytes = Buffer.from(resource(b, 'Binary').data, 'base64');
    assert.ok(bytes.equals(ORIGINAL), 'das Original ist byte-gleich');
    assert.ok(d.V.importAutoritativDokument(bytes.toString('utf8'), new Uint8Array(bytes)), 'und lässt sich wieder aufnehmen');
  }
});

test('[Hülle·Gesperrt] jede einzelne Sperre lässt eine vollständige Hülle zurück', async () => {
  for (const d of Object.values(await DEPOTS)) for (const address of [PARTS, LINES]) {
    const values = { ...NAME, ...address };
    for (const f of Object.keys(values)) assert.deepEqual(faults(cover(d, values, [f])), [], f);
  }
});

test('[Hülle·Gesperrt] ein zurückgehaltener Teil der Anschrift kommt nicht über die bisherige Zeile hinaus', async () => {
  for (const d of Object.values(await DEPOTS)) for (const [part, line] of [['street', 'streetAddress'], ['houseNumber', 'streetAddress'], ['postalCode', 'postcodeCity'], ['city', 'postcodeCity']]) {
    const text = JSON.stringify(resource(cover(d, { ...NAME, ...PARTS, ...LINES }, [part]), 'Patient'));
    assert.ok(!text.includes(PARTS[part]) && !text.includes(LINES[line]), part + ': ' + text);
  }
});

test('[Hülle·Gesperrt] die Datei des Knopfes trägt dasselbe wie die Hülle', async () => {
  for (const d of Object.values(await DEPOTS)) {
    const values = { ...NAME, ...PARTS };
    cover(d, values, ['birthDate', ...Object.keys(PARTS)]);
    d.files.length = 0;
    await d.V.flowMappeVerwahrungHerunterladen(d.id);
    assert.equal(d.files.length, 1);
    const patient = resource(JSON.parse(await d.files[0].blob.text()), 'Patient');
    assert.deepEqual(Object.keys(patient).sort(), ['gender', 'name', 'resourceType', 'text']);
  }
});

test('[Anschrift·Gesperrt] ist Straße oder Hausnummer zurückgehalten, fehlen beide, in der Kurzakte und in der Hülle; Postleitzahl und Ort bleiben', async () => {
  for (const d of Object.values(await DEPOTS)) for (const f of ['street', 'houseNumber']) {
    const inCover = resource(cover(d, { ...NAME, ...PARTS }, [f]), 'Patient').address, inSummary = resource(d.V.fhirIpsBundle(NOW, { sensibel: false }), 'Patient').address;
    for (const address of [inCover, inSummary]) assert.deepEqual(copy(address), [{ use: 'home', type: 'physical', text: '99998 Musterhausen', city: 'Musterhausen', postalCode: '99998' }], f);
    assert.deepEqual(copy(resource(d.V.fhirIpsBundle(NOW, { sensibel: true }), 'Patient').address[0].line), ['Erfundweg 7QX7'], 'mit Freigabe der sensiblen Angaben steht sie ganz da');
  }
});
