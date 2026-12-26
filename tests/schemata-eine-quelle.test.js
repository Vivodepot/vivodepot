'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   Schemata aus einer Quelle (22.12.2026): Studio und Aussteller tragen kein eigenes Schema. tools/lib/schemata-einsetzen.js
   setzt beim Fertigen docs/template-generator/submission-schema.json und anfrage-schema.json ein.
   Abnahme: node --test tests/schemata-eine-quelle.test.js → 0 fail.
   Rot-Beweis: eine Handkopie in der Quelldatei oder ein abweichendes Schema in der gefertigten Datei ist ein Befund.
   Liest nur öffentliche Dateien und erfundene Schemata; trägt im Kanon, im öffentlichen Zuschnitt und mit jedem Rezept.
   ════════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const E = require('../tools/lib/schemata-einsetzen.js');
const { studioFertigen } = require('../tools/lib/studio-fertigen.js');
const { issuerFertigen, fertigMaengel } = require('../tools/lib/issuer-fertigen.js');
const { cspNeutral } = require('../tools/lib/csp-nach-bau.js');
const { LIST_FILE, readList } = require('../tools/lib/source-files.js');
const { ladeGenerator } = require('./load-generator.js');
const { ladeIssuer } = require('./load-issuer.js');

const REPO = path.join(__dirname, '..');
const lies = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
const APPS = [
  { datei: 'vivodepot-studio.html', schemata: ['SUBMISSION_SCHEMA', 'ANFRAGE_SCHEMA'], fertigen: studioFertigen },
  { datei: 'vivodepot-vc-issuer.html', schemata: ['SUBMISSION_SCHEMA'], fertigen: issuerFertigen },
];
const schema = (konstante) => E.SCHEMATA.find((s) => s.konstante === konstante);
const kopie = (x) => JSON.parse(JSON.stringify(x));

/* Was an einer Quelldatei nicht stimmt: eine Region fehlt oder ist nicht leer, oder ein Schema steht daneben. */
function quellBefunde(text, konstanten) {
  const leer = E.leereSchemata(text).map((s) => s.konstante);
  const aus = konstanten.filter((k) => !leer.includes(k)).map((k) => k + ': Region fehlt oder ist nicht leer');
  for (const { datei } of E.SCHEMATA) if (text.includes('/schemas/' + datei + '"')) aus.push(datei + ' steht als Kopie in der Quelldatei');
  return aus;
}
/* Welche Schemata einer gefertigten Datei von ihrer Schemadatei abweichen. */
function abweichungen(text, konstanten, ordner = E.SCHEMA_ORDNER) {
  return konstanten.filter((k) => {
    const s = schema(k), a = text.indexOf(s.begin), e = text.indexOf(s.ende);
    const m = a < 0 ? null : new RegExp('^\\s*const ' + k + ' = ([\\s\\S]*);\\s*$').exec(text.slice(a + s.begin.length, e));
    if (!m) return true;
    try { return JSON.stringify(JSON.parse(m[1])) !== JSON.stringify(JSON.parse(fs.readFileSync(path.join(ordner, s.datei), 'utf8'))); } catch { return true; }
  });
}
/* The schema folder of a stand: beside it lie the source files, which the issuer reads from the same stand (tools/lib/issuer-fertigen.js). */
function ordnerMit(aendern) {
  const stand = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-schemata-')), o = path.join(stand, ...E.SCHEMA_PFAD.split('/'));
  process.once('exit', () => fs.rmSync(stand, { recursive: true, force: true }));
  fs.mkdirSync(o, { recursive: true });
  for (const d of [LIST_FILE, ...readList(lies(LIST_FILE)).map((f) => f.path)]) {
    fs.mkdirSync(path.dirname(path.join(stand, d)), { recursive: true }); fs.copyFileSync(path.join(REPO, d), path.join(stand, d));
  }
  for (const { datei } of E.SCHEMATA) {
    const w = JSON.parse(fs.readFileSync(path.join(E.SCHEMA_ORDNER, datei), 'utf8'));
    aendern(w, datei);
    fs.writeFileSync(path.join(o, datei), JSON.stringify(w, null, 2));
  }
  return o;
}

test('[Schemata·Quelle] Studio und Aussteller tragen in der Quelldatei kein Schema, nur die leere Region', () => {
  for (const a of APPS) assert.deepEqual(quellBefunde(lies(a.datei), a.schemata), [], a.datei);
});

test('[Schemata·Fertigen] gefertigt tragen beide genau die Schemadateien, auch ohne Rezept und Module', () => {
  const leer = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-schemata-ohne-module-'));
  process.once('exit', () => fs.rmSync(leer, { recursive: true, force: true }));
  for (const a of APPS) {
    assert.deepEqual(abweichungen(a.fertigen(lies(a.datei)), a.schemata), [], a.datei);
    assert.deepEqual(abweichungen(a.fertigen(lies(a.datei), { modulOrdner: leer }), a.schemata), [], a.datei + ' ohne Module');
  }
  const G = ladeGenerator().V, I = ladeIssuer().V;
  const datei = (k) => JSON.stringify(JSON.parse(fs.readFileSync(path.join(E.SCHEMA_ORDNER, schema(k).datei), 'utf8')));
  assert.equal(JSON.stringify(G.SUBMISSION_SCHEMA), datei('SUBMISSION_SCHEMA'));
  assert.equal(JSON.stringify(G.ANFRAGE_SCHEMA), datei('ANFRAGE_SCHEMA'));
  assert.equal(JSON.stringify(I.SUBMISSION_SCHEMA), datei('SUBMISSION_SCHEMA'));
});

test('[Schemata·Rot-Beweis] weicht das Schema einer Anwendung von der Schemadatei ab, ist das ein Befund', () => {
  const anders = ordnerMit((w) => { w.required = w.required.slice(1); });
  for (const a of APPS) {
    const abweichend = a.fertigen(lies(a.datei), { schemaOrdner: anders });
    assert.deepEqual(abweichungen(abweichend, a.schemata), a.schemata, a.datei + ': gefertigt mit abweichendem Schema');
    assert.ok(quellBefunde(abweichend, a.schemata).length > a.schemata.length, a.datei + ': eine Handkopie in der Quelldatei fällt auf');
  }
});

test('[Schemata·eine Änderung] ein neues Feld in der Schemadatei gilt in Studio und Aussteller, ohne Eingriff in eine Anwendung', () => {
  const neu = ordnerMit((w, d) => { if (d === 'submission-schema.json') w.properties.probefeld = { type: 'string' }; });
  for (const a of APPS) {
    const text = a.fertigen(lies(a.datei), { schemaOrdner: neu });
    assert.deepEqual(abweichungen(text, a.schemata, neu), [], a.datei);
    assert.ok(text.includes('"probefeld"'), a.datei);
  }
});

test('[Schemata·leer] ohne Fertigung weisen beide jede Einreichung und jede Anfrage ab, auch die gültige', () => {
  const paket = JSON.parse(lies('docs/template-generator/beispiel-submission.json'));
  const nackt = [ladeGenerator({ nackt: true }).V, ladeIssuer({ nackt: true }).V];
  for (const V of nackt) assert.ok(V.validiereSubmission(kopie(paket)).length > 0, 'die leere Region nimmt nichts an');
  assert.ok(nackt[0]._validateSchema(nackt[0].ANFRAGE_SCHEMA, {}).length > 0);
  for (const V of [ladeGenerator().V, ladeIssuer().V]) assert.deepEqual(kopie(V.validiereSubmission(kopie(paket))), [], 'Positivkontrolle: gefertigt ist das Paket gültig');
});

test('[Schemata·Abbruch] fehlt die Schemadatei oder ist sie kein Schema, bricht das Fertigen ab; der Aussteller nennt den Mangel', () => {
  const ohne = ordnerMit(() => {}); fs.rmSync(path.join(ohne, 'submission-schema.json'));
  const kaputt = ordnerMit((w) => { delete w.$id; });
  for (const a of APPS) {
    assert.throws(() => a.fertigen(lies(a.datei), { schemaOrdner: ohne }), /submission-schema\.json fehlt/, a.datei);
    assert.throws(() => a.fertigen(lies(a.datei), { schemaOrdner: kaputt }), /kein Schema mit \$id/, a.datei);
  }
  assert.ok(fertigMaengel(lies('vivodepot-vc-issuer.html')).some((m) => m.includes('submission-schema.json')));
});

test('[Schemata·ältere Fassung] ein Text ohne Region und ein schon gefertigter gehen unverändert durch', () => {
  const ohneRegion = 'const SUBMISSION_SCHEMA = {"$id":"x"};';
  assert.equal(E.schemataEinsetzen(ohneRegion, '/gibt/es/nicht'), ohneRegion);
  for (const a of APPS) {
    const fertig = E.schemataEinsetzen(lies(a.datei));
    assert.equal(E.schemataEinsetzen(fertig, '/gibt/es/nicht'), fertig, a.datei);
    assert.notEqual(cspNeutral(fertig), cspNeutral(lies(a.datei)), a.datei);
  }
});

test('[Schemata·Skriptblock] ein Text im Schema schließt den Skriptblock nicht', () => {
  const boese = ordnerMit((w) => { w.description = 'a</script><!--b\u2028c'; });
  const text = E.schemataEinsetzen(lies('vivodepot-vc-issuer.html'), boese);
  assert.ok(!text.includes('a</script>') && !text.includes('<!--b') && !/b\u2028c/.test(text));
  assert.deepEqual(abweichungen(text, ['SUBMISSION_SCHEMA'], boese), []);
});
