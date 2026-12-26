'use strict';
/* DOKUMENTTYPEN AUS MODULEN (05.12.2026, K-1). Ein weiterer autoritativer Dokumenttyp ist ein Datenmodul (modulTyp „pruefmodul“,
   art „dokumenttyp@1“), das das Rezept einschaltet und der Produktbau in AB_WERK_PRUEFMODUL_QUELLEN setzt; der Kern trägt dafür
   keine neue Zeile. Geprüft:
     (1) ein Dokument mit dem Profil eines Modul-Typs wird als dieser Typ erkannt und verbatim abgelegt, mit Paket, Bereich und
         Beschriftung aus dem Modul;
     (2) die Typen des ersten Moduls (lab, lab-myhealth, hdr, ips; seit dem 23.12.2026 aus tools/originale-gesundheit-dokumenttyp-modul.json)
         werden mit und ohne ein zweites Modul gleich gelesen: gleicher Typ, gleiche Ablage, gleiches PDF-Modell;
     (3) ein späteres Modul ersetzt keinen Typ und kein Paket eines früheren; eine ungültige Zeile verwirft nur sich selbst;
     (4) ohne das Format-Modul wird nicht abgelegt: der Bau verweigert (tests/kern-raus-format-modul-probe.test.js), zur Laufzeit kommt eine Meldung.
   Rot-Beweis: ohne das Modul ist dasselbe Dokument kein anerkanntes autoritatives Dokument. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
// Das gebaute Produkt, nur die Liste der Prüfmodule ausgetauscht: welches Format ein Dokument liest, nennt ein eigenes Modul des Rezepts (24.12.2026).
const GEBAUT = require('./load-kern.js').ladeKern().html;
const REGION = /^(const AB_WERK_PRUEFMODUL_QUELLEN = .*)$/m;
const PW = 'Dokumenttyp-Probe-2026!';

const PROBE_PROFIL = 'http://example.org/fhir/probe/StructureDefinition/Bundle-probe-dokument';
const PROBE_MODUL = {
  modulTyp: 'pruefmodul', kennung: 'probe-dokumenttyp', art: 'dokumenttyp@1',
  dokumenttypen: [
    { typ: 'probe-dok', profilMuster: 'probe/StructureDefinition/Bundle-probe-dokument', paket: 'example.probe.dokument',
      bereich: 'health', beschriftung: 'probeDokumentBeschriftung', pdf: { kurzform: 'Probe' } },
    // ersetzt keinen eingebauten Typ und kein eingebautes Paket
    { typ: 'lab', profilMuster: 'probe/StructureDefinition/Bundle-anders', paket: 'example.anders', beschriftung: 'x', pdf: { kurzform: 'x' } },
    { typ: 'probe-ips', profilMuster: 'uv/ips/StructureDefinition/Bundle-uv-ips', paket: 'hl7.fhir.uv.ips#9.9.9', beschriftung: 'x', pdf: { kurzform: 'x' } },
    // ungültige Zeilen
    { typ: 'probe-kaputt', profilMuster: '(', paket: 'example.kaputt', beschriftung: 'x', pdf: { kurzform: 'x' } },
    { typ: 'probe-ohne-pdf', profilMuster: 'probe-ohne-pdf', paket: 'example.ohne.pdf', beschriftung: 'x' },
  ],
};

function buendel(profil, titel) {
  return JSON.stringify({ resourceType: 'Bundle', type: 'document', meta: { profile: [profil] }, entry: [
    { resource: { resourceType: 'Composition', status: 'final', title: titel, date: '2026-12-01',
      text: { status: 'generated', div: '<div xmlns="http://www.w3.org/1999/xhtml">' + titel + ', Probe.</div>' } } },
    { resource: { resourceType: 'Organization', name: 'Probe-Stelle' } },
  ] }) + '\n';
}
const EINGEBAUT = {
  lab: buendel('http://hl7.eu/fhir/laboratory/StructureDefinition/Bundle-eu-lab', 'Laborbefund'),
  'lab-myhealth': buendel('http://fhir.ehdsi.eu/laboratory/StructureDefinition/Bundle-lab-myhealtheu', 'Laborbericht'),
  hdr: buendel('http://hl7.eu/fhir/hdr/StructureDefinition/bundle-eu-hdr', 'Entlassbrief'),
  ips: buendel('http://hl7.org/fhir/uv/ips/StructureDefinition/Bundle-uv-ips', 'Patientenkurzakte'),
};

const ORIGINALE = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'originale-gesundheit-dokumenttyp-modul.json'), 'utf8'));
function kern(t, weitere) {
  const module = [ORIGINALE].concat(weitere || []);
  const teile = GEBAUT.split(REGION);
  assert.equal(teile.length, 3, 'Vorbedingung: die Region der Prüfmodule steht einmal im gebauten Produkt');
  const text = teile[0] + 'const AB_WERK_PRUEFMODUL_QUELLEN = Object.freeze(' + JSON.stringify(module).replace(/</g, '\\u003c') + ');' + teile[2];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'med-dok-typen-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const pfad = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(pfad, text);
  delete require.cache[require.resolve('./load-kern.js')];
  return require('./load-kern.js').ladeKern({ htmlPfad: pfad }).V;
}

async function ablage(V, text) {
  await V.depotAnlegen(PW);
  const id = V.importAutoritativDokument(text);
  if (!id) return null;
  const e = V.getData().mappe.find((m) => m.id === id);
  const { beschriftung, bereich, dateiname, mime, inhalt, sensibel, autoritativ, aussteller, gepruefteIG } = e;
  return { beschriftung, bereich, dateiname, mime, inhalt, sensibel, autoritativ, aussteller, gepruefteIG };
}
// Ohne eingelesenAm: diese Zeile ist ein Text des Sprachmoduls, das Gerüst hier trägt keins; verglichen wird, was der Typ bestimmt.
function pdfModell(V, text, ig) {
  const def = V.MED_DOK_TYPEN.find((d) => d.package === ig) || null;
  assert.ok(def, 'Vorbedingung: eingebauter Typ zu ' + ig);
  return JSON.stringify(V.documentPdfModel(text, { titel: def.label, kurzform: def.pdf.kurzform }));
}

test('[Dok-Typen·Modul] ein Dokument mit dem Profil eines Modul-Typs wird als dieser Typ erkannt und verbatim abgelegt', async (t) => {
  const V = kern(t, [PROBE_MODUL]);
  const text = buendel(PROBE_PROFIL, 'Probe-Dokument');
  const a = await ablage(V, text);
  assert.ok(a, 'das Dokument liegt in der Mappe');
  assert.equal(a.gepruefteIG, 'example.probe.dokument', 'das Paket kommt aus dem Modul');
  assert.equal(a.bereich, 'health');
  assert.equal(a.autoritativ, true);
  assert.equal(a.sensibel, true);
  assert.equal(a.aussteller, 'Probe-Stelle');
  assert.equal(a.inhalt, 'data:application/fhir+json;base64,' + Buffer.from(text, 'utf8').toString('base64'), 'verbatim, byte-gleich');
  assert.equal(a.beschriftung, 'Probe', 'ohne Text im Textsatz die Kurzform aus dem Modul');
  assert.notEqual(a.beschriftung, V.STRINGS.importAutoritativBeschriftung, 'nie die Beschriftung eines eingebauten Typs');
});

test('[Dok-Typen·Modul·Rot-Beweis] ohne das Modul ist dasselbe Dokument kein anerkanntes autoritatives Dokument', async (t) => {
  const V = kern(t, null);
  await V.depotAnlegen(PW);
  assert.equal(V.importAutoritativDokument(buendel(PROBE_PROFIL, 'Probe-Dokument')), null);
});

test('[Dok-Typen·Eingebaut] lab, lab-myhealth, hdr und ips werden mit und ohne Modul gleich gelesen: Typ, Ablage, PDF-Modell', async (t) => {
  for (const [typ, text] of Object.entries(EINGEBAUT)) {
    const ohne = kern(t, null);
    const mit = kern(t, [PROBE_MODUL]);
    const aOhne = await ablage(ohne, text);
    const aMit = await ablage(mit, text);
    assert.ok(aOhne, typ + ': ohne Modul abgelegt');
    assert.deepEqual(aMit, aOhne, typ + ': gleiche Ablage');
    const def = ohne.MED_DOK_TYPEN.find((d) => d.typ === typ);
    assert.equal(aOhne.gepruefteIG, def.package, typ + ': der eingebaute Typ, nicht ein Modul');
    assert.equal(pdfModell(mit, text, def.package), pdfModell(ohne, text, def.package), typ + ': gleiches PDF-Modell');
  }
});

test('[Dok-Typen·Reserviert] ein Modul ersetzt keinen eingebauten Typ und kein Paket; ungültige Zeilen verwerfen nur sich', async (t) => {
  const V = kern(t, [PROBE_MODUL]);
  await V.depotAnlegen(PW);
  // die Zeile mit dem Profil der IPS, aber anderem Typ, greift nicht: die IPS bleibt der eingebaute Typ
  const id = V.importAutoritativDokument(EINGEBAUT.ips);
  assert.equal(V.getData().mappe.find((m) => m.id === id).gepruefteIG, 'hl7.fhir.uv.ips');
  // die gültige Zeile wirkt trotz der ungültigen daneben
  assert.ok(V.importAutoritativDokument(buendel(PROBE_PROFIL, 'Probe-Dokument')), 'die gültige Zeile bleibt');
  for (const p of ['probe/StructureDefinition/Bundle-anders', 'probe-ohne-pdf']) {
    assert.equal(V.importAutoritativDokument(buendel('http://example.org/' + p, 'x')), null, p + ' ist kein Typ');
  }
});

test('[Dok-Typen·Ohne Format] fehlt das Format-Modul zur Laufzeit doch, sagt der Import es der Person, und nichts liegt halb in der Mappe', async () => {
  const lauf = async (aendern) => {
    const V = require('./kernel-with-settings.js').kernelWithSettings(aendern);
    await V.depotAnlegen(PW);
    const meldungen = [];
    V.ui.toast = (text, art) => meldungen.push([String(text), art]);
    const ids = Object.values(EINGEBAUT).map((text) => V.flowImportAutoritativ(null, text));
    return { ids, meldungen, mappe: V.getData().mappe.length };
  };
  const ohne = await lauf((zeilen) => { delete zeilen['called-formats'].document; });
  assert.deepEqual(ohne.ids, [null, null, null, null]);
  assert.equal(ohne.mappe, 0);
  assert.equal(ohne.meldungen.length, 4, 'je Dokument eine Meldung');
  for (const [text, art] of ohne.meldungen) { assert.equal(art, 'fehler'); assert.ok(text.trim().length > 10, text); }
  // Gegenprobe: mit der Zeile liegen alle vier in der Mappe, und keine Meldung ist ein Fehler.
  const mit = await lauf(() => {});
  assert.equal(mit.mappe, 4);
  assert.deepEqual(mit.meldungen.filter(([, art]) => art === 'fehler'), []);
});
