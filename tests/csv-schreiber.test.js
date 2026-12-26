'use strict';
/* ════════════════════════════════════════════════════════════════════════
   csv@1 schreibt eine Tabelle (Nachtrag zu U2-ADR-257, 04.11.2026; Übernahme ohne Abtippen W2)
   ────────────────────────────────────────────────────────────────────────
   Gehalten wird die entschiedene Konvention:
   · Kopfzeile mit den `ziel`-Namen in der Folge der Zuordnung, eine Datenzeile, Trennzeichen `;`, Zeilenende CRLF.
   · Feste Spalten: ein Ziel ohne Wert ist eine leere Zelle, die Spalte bleibt.
   · RFC 4180: ein Wert mit `;`, `"` oder Zeilenumbruch steht in Anführungszeichen, `"` verdoppelt — und der eigene Leser
     liest die Datei zurück (Rundlauf).
   · Formelschutz: `=`, `+`, `@`, Tabulator und `-` vor Nicht-Ziffer bekommen ein `'` vorangestellt; `-5` bleibt.
   · Beim Andocken abgewiesen: Umschlag (`quelle`; `wurzel` weist schon die allgemeine Prüfung ab), `alsListe`, Anhang.
   ROT-BEWEIS: die Abweisungen unten; ohne Formelschutz stünde `=HYPERLINK(…)` roh in der Zelle (geprüft am Zellwert).
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const MODUL = { modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'bibliothek-probe', richtung: 'export',
  sektor: 'identity', label: 'Bibliothek Probe', schreiber: 'csv@1',
  zuordnung: [{ feld: 'givenName', ziel: 'vorname' }, { feld: 'familyName', ziel: 'nachname' }, { feld: 'birthPlace', ziel: 'person.geburtsort' }] };

async function kern(identity) {
  const { V } = ladeKern();
  await V.depotAnlegen('csv-schreiber-pw-2026');
  const d = V.getData();
  d.sektoren.identity = Object.assign({}, d.sektoren.identity, identity);
  d.formatModule = (Array.isArray(d.formatModule) ? d.formatModule : []).concat([MODUL]);
  V.setData(d);
  return V;
}

test('[csv@1] Kopfzeile in der Folge der Zuordnung, eine Datenzeile, ; und CRLF, leere Zelle für fehlenden Wert', async () => {
  const V = await kern({ givenName: 'Walter', familyName: 'Beispiel' });
  const k = V.exportFormatFuerId('bibliothek-probe');
  assert.equal(k.mime, 'text/csv');
  assert.equal(k.endung, 'csv');
  assert.equal(k.baue({}), 'vorname;nachname;person.geburtsort\r\nWalter;Beispiel;\r\n');
});

test('[csv@1] Anführungszeichen nach RFC 4180, und der eigene Leser liest die Datei zurück', async () => {
  const V = await kern({ givenName: 'Anna; Maria', familyName: 'Meier "die Ältere"', birthPlace: 'Köln\nNippes' });
  const text = V.exportFormatFuerId('bibliothek-probe').baue({});
  assert.equal(text, 'vorname;nachname;person.geburtsort\r\n"Anna; Maria";"Meier ""die Ältere""";"Köln\nNippes"\r\n');
  const zurueck = V.FORMAT_LESER['csv@1'].lies(text);
  const zeile = Array.isArray(zurueck) ? zurueck[0] : (zurueck.zeilen ? zurueck.zeilen[0] : zurueck);
  assert.equal(zeile.vorname, 'Anna; Maria');
  assert.equal(zeile.nachname, 'Meier "die Ältere"');
});

test('[csv@1·Rot-Beweis] Formelschutz: =, +, @ und - vor Nicht-Ziffer bekommen ein Hochkomma, -5 nicht', async () => {
  const V = await kern({ givenName: '=HYPERLINK("http://x")', familyName: '-Strich', birthPlace: '-5' });
  const zeile = V.exportFormatFuerId('bibliothek-probe').baue({}).split('\r\n')[1];
  assert.equal(zeile, '"\'=HYPERLINK(""http://x"")";\'-Strich;-5');
  for (const [roh, erwartet] of [['+1', "'+1"], ['@a', "'@a"], ['\tx', "'\tx"], ['a=b', 'a=b']]) {
    assert.equal(V.FORMAT_SCHREIBER['csv@1'].schreib({ a: roh }, { spalten: ['a'] }), 'a\r\n' + erwartet + '\r\n', JSON.stringify(roh));
  }
});

test('[csv@1·Rot-Beweis] Umschlag, Liste und Anhang werden beim Andocken abgewiesen', () => {
  const { V } = ladeKern();
  assert.equal(V.formatModulPruefen(MODUL).gueltig, true, 'Positivkontrolle');
  for (const [fall, x, grund] of [['quelle', { quelle: 'antrag' }, 'schreiber-csv-umschlag'], ['wurzel', { wurzel: 'antrag' }, 'wurzel-ohne-xml'],
    ['alsListe', { zuordnung: [{ feld: 'givenName', ziel: 'vorname', alsListe: true }] }, 'schreiber-csv-liste']]) {
    const g = V.formatModulPruefen(Object.assign({}, MODUL, x));
    assert.equal(g.gueltig, false, fall);
    assert.equal(g.grund, grund, fall);
  }
  assert.equal(V.FORMAT_SCHREIBER['csv@1'].kanalGrund({ quelle: null, wurzel: null, zuordnung: [{ feld: 'a', ziel: 'b', anhang: 'bescheid' }] }), 'schreiber-csv-anhang');
});

/* The sign between two cells is a habit of the language (24.12.2026): the language module of the product names it, no format file. */
const SEPARATOR = '"strings:csvSeparator.text":";"';
async function withSeparator(sign) {
  const fs = require('fs'), os = require('os'), path = require('path');
  const text = require('./produkt-test-backen.js').testProduktText(fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8'), { slug: 'privat-de' });
  assert.equal(text.split(SEPARATOR).length, 2, 'precondition: the language module names the sign once');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'csv-separator-')), file = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(file, text.replace(SEPARATOR, () => '"strings:csvSeparator.text":' + JSON.stringify(sign)));
  try { return ladeKern({ htmlPfad: file }).V; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const VALUES = { a: 'x, y', b: 'u; v', c: '1,5' }, COLUMNS = { spalten: ['a', 'b', 'c'] };

test('[csv@1·Sprache] every language of today names ";", the four products write as before', () => {
  const fs = require('fs'), path = require('path'), tools = path.join(__dirname, '..', 'tools');
  const modules = fs.readdirSync(tools).filter((f) => /^textsatz-[a-z]+(-pro)?-modul\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(tools, f), 'utf8')));
  assert.ok(modules.length > 0);
  for (const m of modules) assert.equal(m.texte['strings:csvSeparator.text'], ';', m.sprache);
  const baubar = (slug) => require('../tools/lib/vier-produkte.js').PRODUKTE.some((p) => p.slug === slug);   // the public cut builds the products it carries
  const products = ['privat-de', 'privat-en', 'pro-de', 'pro-en'].filter((slug) => baubar(slug));
  assert.ok(products.length > 0);
  for (const produkt of products) {
    assert.equal(ladeKern({ produkt }).V.FORMAT_SCHREIBER['csv@1'].schreib(VALUES, COLUMNS), 'a;b;c\r\nx, y;"u; v";1,5\r\n', produkt);
  }
});

test('[csv@1·Sprache·Rot-Beweis] a language with "," writes commas and quotes what holds one; reading recognises both; without a sign nothing is written', async () => {
  const V = await withSeparator(','), text = V.FORMAT_SCHREIBER['csv@1'].schreib(VALUES, COLUMNS);
  assert.equal(text, 'a,b,c\r\n"x, y",u; v,"1,5"\r\n');
  for (const table of [text, 'a;b;c\r\nx, y;"u; v";1,5\r\n']) {
    const read = V.FORMAT_LESER['csv@1'].lies(table);
    assert.deepEqual([read.a, read.b, read.c], ['x, y', 'u; v', '1,5']);
  }
  for (const sign of ['', ':', '; ']) {
    const other = await withSeparator(sign);
    assert.throws(() => other.FORMAT_SCHREIBER['csv@1'].schreib(VALUES, COLUMNS), /csv-separator-missing/, JSON.stringify(sign));
  }
});
