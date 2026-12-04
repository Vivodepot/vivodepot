'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Der Prüferlauf für die PDFs des Kerns — gegen veraPDF 1.30.1, PDF/A-3b und PDF/A-2b
   ────────────────────────────────────────────────────────────────────────
   Echte Kern-PDFs (tools/kern-pdfs-erzeugen.mjs): Vollmappe und Anlass mit eingebetteter Datenfassung gegen PDF/A-3b,
   die Fassung zum Hochladen (dieselbe Mappe ohne Anhang) und die Notfallkarte gegen PDF/A-2b. Fehlt das Werkzeug auf
   einer Maschine (nicht beschafft: node tools/verapdf-beschaffen.mjs), steht jeder Lauf-Fall als `todo` — sichtbar,
   nie grün. Ist es da, gilt: jede Datei wird gelesen und ist konform; jede verletzte Klausel ist ein Fund.
   Bis 01.10.2026 verletzten die Kern-PDFs 6.2.4.3 und 6.6.2.1 (Befund PDF-A-3B); _pdfArchivfassungInstallieren schloss beide.

   Die Fassung zum Hochladen hat zusätzlich zwei Zusagen, die veraPDF nicht prüft und diese Datei hält: kein
   `/EmbeddedFile` (ERVB 2025: „kein eingebundenes Objekt“) und unter 10 MB (uni-assist, BAföG: 10 MB je Datei).
   ════════════════════════════════════════════════════════════════════════ */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ADAPTER = path.join(__dirname, 'konformitaet', 'adapter', 'verapdf.mjs');
const laden = async () => (await import(ADAPTER)).default;
after(async () => (await laden()).aufraeumen());

async function umgebungOderTodo(t) {
  const a = await laden();
  const v = a.vorhanden();
  if (!v.ok) t.todo('veraPDF ungemessen: ' + v.grund);
  return { a, v };
}

let _faelle = null;
async function faelle(a) { return _faelle || (_faelle = await a.artefakte()); }

test('[veraPDF·Bericht] der mrr-Bericht wird je Datei zu gelesen, konform und verletzten Klauseln', async () => {
  const { berichtLesen } = await import(ADAPTER);
  const xml = '<report><jobs>'
    + '<job><item size="1"><name>/t/a.pdf</name></item><validationReport jobEndStatus="normal" isCompliant="false">'
    + '<details><rule specification="ISO 19005-3:2012" clause="6.6.2.1" testNumber="1" status="failed" failedChecks="1"/>'
    + '<rule specification="ISO 19005-3:2012" clause="6.2.4.3" testNumber="2" status="failed" failedChecks="5"/>'
    + '<rule specification="ISO 19005-3:2012" clause="6.1.2" testNumber="1" status="passed"/></details></validationReport></job>'
    + '<job><item size="1"><name>/t/b.pdf</name></item><taskException type="PARSE" isExecuted="true" isSuccess="false"/></job>'
    + '</jobs></report>';
  const je = berichtLesen(xml);
  assert.deepEqual(je.get('/t/a.pdf'), { gelesen: true, konform: false, klauseln: ['6.2.4.3', '6.6.2.1'] });
  assert.equal(je.get('/t/b.pdf').gelesen, false, 'eine Parse-Ausnahme ist nicht gelesen');
});

test('[veraPDF·Lauf] veraPDF 1.30.1 ist beschafft', async (t) => {
  const { v } = await umgebungOderTodo(t);
  assert.equal(v.ok, true, 'ungemessen: ' + v.grund);
});

test('[veraPDF·Lauf] jedes Kern-PDF ist PDF/A — mit Datenfassung 3b, ohne 2b; die Korpusdatei ist PDF/A-3b', async (t) => {
  const { a, v } = await umgebungOderTodo(t);
  assert.equal(v.ok, true, 'ungemessen: ' + v.grund);
  const liste = await faelle(a);
  const kern = liste.filter((f) => f.herkunft === 'kern');
  assert.equal(kern.length, 7, 'Vorbedingung: sieben Kern-PDFs (die pdfModelle der Golden-Master-Aufnahme, Upload-Fassung, Situationsblatt)');
  assert.deepEqual([...new Set(kern.map((f) => f.standard))].sort(), ['pdf-a-2b', 'pdf-a-3b'], 'Vorbedingung: beide Profile kommen vor');
  const urteile = a.urteileAlle(v, liste.map((f) => f.pfad), liste.map((f) => f.standard));
  for (const f of liste) {
    const u = urteile.get(f.pfad);
    assert.equal(u.gelesen, true, f.name + ': nicht gelesen — ' + u.fehler.join(' | '));
    assert.deepEqual(u.klauseln, [...f.klauseln], f.name + ' (' + f.standard + '): verletzte Klauseln — ' + u.fehler.join(' | '));
    assert.equal(u.gueltig, f.erwartet === 'gueltig', f.name);
  }
});

test('[veraPDF·Lauf·Rot] eine Mappe mit eingebetteter Datei ist kein PDF/A-2b', async (t) => {
  const { a, v } = await umgebungOderTodo(t);
  assert.equal(v.ok, true, 'ungemessen: ' + v.grund);
  const mappe = (await faelle(a)).find((f) => f.name === 'vollmappe·kern');
  const u = a.urteile(v, mappe.pfad, 'pdf-a-2b');
  assert.equal(u.gelesen, true);
  assert.equal(u.gueltig, false, 'das 2b-Profil muss die eingebettete JSON-Datei ablehnen — sonst prüft es die Upload-Zusage nicht');
});

test('[veraPDF·Lauf·Negativkontrolle] ein abgeschnittenes PDF wird nicht gelesen, ein PDF ohne Ausstattung abgelehnt', async (t) => {
  const { a, v } = await umgebungOderTodo(t);
  assert.equal(v.ok, true, 'ungemessen: ' + v.grund);
  const k = a.abgeschnitten();
  assert.equal(a.urteile(v, k.pfad, k.standard).gelesen, false, 'veraPDF liest, was es nicht lesen dürfte: ' + k.warum);
  for (const f of await a.kaputt()) {
    const u = a.urteile(v, f.pfad, f.standard);
    assert.equal(u.gelesen, true, f.standard + ': das Fixture muss lesbar sein');
    assert.equal(u.gueltig, false, f.warum);
  }
});

test('[PDF-Upload-Fassung] ohne eingebettete Datei und unter 10 MB; die Aufbewahrungsfassung trägt ihre Datenfassung', async (t) => {
  const { a, v } = await umgebungOderTodo(t);
  assert.equal(v.ok, true, 'ungemessen: ' + v.grund);
  const liste = await faelle(a);
  for (const f of liste.filter((x) => x.herkunft === 'kern')) {
    const roh = fs.readFileSync(f.pfad).toString('latin1');
    const anhang = /\/Type\s*\/EmbeddedFile\b/.test(roh);
    if (f.standard === 'pdf-a-2b') {
      assert.equal(anhang, false, f.name + ': die Fassung zum Hochladen darf keine eingebettete Datei tragen');
      assert.ok(roh.length < 10 * 1024 * 1024, f.name + ': über 10 MB (' + roh.length + ' Bytes)');
    } else {
      assert.equal(anhang, true, f.name + ': die Fassung zum Aufbewahren trägt die Datenfassung');
    }
  }
});

// Zusage an den ISiK-Export (01.10.2026): jedes Kern-PDF trägt Info /Creator und xmp:CreatorTool
// `vivodepot-kern/<Fassung>`, damit eine von Vivodepot erzeugte PDF dort nie als unterschriebene Urschrift durchgeht.
// Die Fassung kommt aus SCHALEN_STAND des Kerns, nicht aus einem Literal hier.
test('[PDF·Merkmal] jedes Kern-PDF trägt vivodepot-kern/<Fassung> als Creator und CreatorTool', async () => {
  const a = await laden();
  const kern = (await faelle(a)).filter((f) => f.herkunft === 'kern');
  assert.ok(kern.length >= 4, 'Vorbedingung: Kern-PDFs erzeugt');
  const stand = /const SCHALEN_STAND = '(v\d+)'/.exec(fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8'));
  assert.ok(stand, 'Vorbedingung: SCHALEN_STAND im Kern');
  const merkmal = 'vivodepot-kern/' + stand[1];
  for (const f of kern) {
    const roh = fs.readFileSync(f.pfad, 'latin1');
    assert.ok(roh.includes('/Creator (' + merkmal + ')'), f.name + ': Info /Creator fehlt oder weicht ab');
    assert.ok(roh.includes('<xmp:CreatorTool>' + merkmal + '</xmp:CreatorTool>'), f.name + ': xmp:CreatorTool fehlt oder weicht ab');
  }
});
