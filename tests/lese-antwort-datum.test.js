'use strict';
/* Die Lese-App zeigt jedes Datum einer Antwort in der Form der Person, die geantwortet hat. Der Kern schreibt `wert` schon in der Form
   seines Depots (gemessen 02.12.2026: privat-de „12.03.1984“, privat-en „12/03/1984“, `roh` ISO). Die Daten, die die Lese-App selbst aus
   ISO formatiert, liefen bis hierher über ihre eigenen Regeln, ohne Depot also ISO (Entscheid F1, rbb-sprachregeln-anwenden 05.10.2026):
   „gültig bis“, „erstellt am“, das Geburtsdatum einer verwiesenen Person, und im PDF stand „gültig bis“ ganz ohne Formatstelle.
   Jeder Datensatz trägt darum die Sprache und die Regeln seines Depots (`textsatz`, Kern `_datensatzTextsatz`, Schema
   docs/template-generator/antwort-schema.json); die Lese-App wendet sie an (`antwortRegeln`, `antwortDatumText`). Ohne den Schlüssel
   gilt F1. Der Datensatz bleibt zeichengleich; `roh` bleibt ISO.
   Proben am echten Weg: der Datensatz kommt aus dem konfektionierten Produkt, die Lese-App aus dem Repo. Jede mit Rot-Beweis. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { ladeLesen, LESEN_PATH } = require('./load-lesen.js');
const { produktHtml, kernAus } = require('./produkt-html-erzeugen.js');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'lese-antwort-datum-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const PW = 'probe-passwort-antwort-datum-2026-12-02';
const HTML = fs.readFileSync(LESEN_PATH, 'utf8');

/* Ein Datensatz aus dem Produkt `slug`: Geburtsdatum, dazu eine Angabe mit Ablaufdatum und eine verwiesene Person mit Geburtsdatum
   (die zwei letzten trägt der Kern nur bei Anfragen mit Personenfeldern; sie werden am Datensatz des Kerns ergänzt). */
const _ds = new Map();
async function datensatz(slug) {
  if (!_ds.has(slug)) {
    const { V } = kernAus(produktHtml(slug));
    await V.depotAnlegen(PW);
    V.akteurSelbstErklaeren('Lena Muster');
    V.sektorFeldSetzen('identity', 'givenName', 'Lena');
    V.sektorFeldSetzen('identity', 'familyName', 'Muster');
    V.sektorFeldSetzen('identity', 'birthDate', '1984-03-12');
    const ds = V._datensatzAusEintraegen(['givenName', 'familyName', 'birthDate'].map((f) => ({ kennung: 'identity.' + f, quelle: 'identity', feld: f })),
      { id: 'probe', titel: '' }, {});
    _ds.set(slug, JSON.stringify(ds));
  }
  const ds = JSON.parse(_ds.get(slug));
  ds.erstelltAm = '2026-12-02T09:00:00.000Z';
  ds.felder.find((f) => f.kennung === 'identity.familyName').gueltigBis = '2030-01-31';
  ds.felder.find((f) => f.kennung === 'identity.givenName').roh = { ref: 'p1' };
  ds.personen = [{ ref: 'p1', name: 'Anna Muster', birthDate: '1950-07-04' }];
  return ds;
}

function lesen(html) {
  let g;
  if (html) {
    const datei = path.join(TMP, 'lesen-' + Math.random().toString(36).slice(2) + '.html');
    fs.writeFileSync(datei, html);
    const vorher = process.env.LESEN_HTML_PATH;
    process.env.LESEN_HTML_PATH = datei;
    delete require.cache[require.resolve('./load-lesen.js')];
    try { g = require('./load-lesen.js').ladeLesen(); } finally {
      if (vorher === undefined) delete process.env.LESEN_HTML_PATH; else process.env.LESEN_HTML_PATH = vorher;
      delete require.cache[require.resolve('./load-lesen.js')];
    }
  } else g = ladeLesen();
  return g;
}
/* Alles, was die Lese-App zu dieser Antwort zeigt: Modell, Blatt, PDF-Zeilen. */
function gezeigt(g, ds) {
  const m = g.V.antwortAnzeigeModell(ds, {});
  g.V.renderAntwort(JSON.parse(JSON.stringify(ds)), { vorgang: 'V-1' });
  const blatt = g.document.getElementById('app').innerHTML;
  const pdf = JSON.stringify(vm.runInContext('antwortPdfModell', g.sandbox)(ds));
  g.V.renderAnlass(Object.assign(JSON.parse(JSON.stringify(ds)), { anfrage: undefined }));
  const anlass = g.document.getElementById('app').innerHTML;
  return { m, blatt, pdf, anlass, alles: blatt + pdf + anlass };
}
const ISO = /\b(19|20)\d\d-\d\d-\d\d\b/;

test('[Antwort·Datum·de] eine deutsche Antwort zeigt jedes Datum deutsch: geboren, gültig bis, erstellt am, die Person, im PDF', async () => {
  const ds = await datensatz('privat-de');
  assert.equal(ds.textsatz.sprache, 'de');
  assert.equal(ds.textsatz.regeln.datumsformat, 'TT.MM.JJJJ', 'der Kern schreibt die Regel seines Depots');
  const z = gezeigt(lesen(), ds);
  assert.equal(z.m.person.geboren, '12.03.1984');
  assert.equal(z.m.felder.find((f) => f.kennung === 'identity.birthDate').wert, '12.03.1984');
  assert.equal(z.m.felder.find((f) => f.kennung === 'identity.givenName').personen[0].felder.find((x) => x.wert && x.wert.includes('1950')).wert, '04.07.1950');
  assert.ok(z.blatt.includes('31.01.2030'), 'gültig bis im Blatt');
  assert.ok(z.pdf.includes('31.01.2030'), 'gültig bis im PDF');
  assert.ok(z.anlass.includes('02.12.2026'), 'erstellt am in der Anlass-Ansicht');
  assert.doesNotMatch(z.alles, ISO, 'kein ISO-Datum in einer deutschen Antwort');
});

test('[Antwort·Datum·en] eine englische Antwort zeigt ihre Form', async () => {
  const ds = await datensatz('privat-en');
  const z = gezeigt(lesen(), ds);
  assert.equal(z.m.person.geboren, '12/03/1984');
  assert.ok(z.blatt.includes('31/01/2030') && z.pdf.includes('31/01/2030'));
  assert.doesNotMatch(z.alles, ISO);
});

test('[Antwort·Datum·F1] eine Antwort ohne Regeln zeigt ISO; unerlaubte Regeln gelten nicht', async () => {
  const ohne = await datensatz('privat-de');
  delete ohne.textsatz;
  ohne.felder.find((f) => f.kennung === 'identity.birthDate').wert = '1984-03-12';   // eine Datei, deren Kern ISO schrieb
  const z = gezeigt(lesen(), ohne);
  assert.equal(z.m.person.geboren, '1984-03-12', 'ohne Regeln ISO');
  assert.ok(z.blatt.includes('2030-01-31') && z.pdf.includes('2030-01-31'));
  const falsch = await datensatz('privat-de');
  falsch.textsatz.regeln = { datumsformat: 'TT.MM.JJ', schreibrichtung: 'quer' };
  assert.ok(gezeigt(lesen(), falsch).blatt.includes('2030-01-31'), 'geschlossene Prüfung: was durchfällt, gilt nicht');
});

test('[Antwort·Datum] der Datensatz bleibt zeichengleich, roh ISO; der Schlüssel steht im Schema mit derselben geschlossenen Liste', async () => {
  const ds = await datensatz('privat-de');
  const vorher = JSON.stringify(ds);
  gezeigt(lesen(), ds);
  assert.equal(JSON.stringify(ds), vorher);
  assert.equal(ds.felder.find((f) => f.kennung === 'identity.birthDate').roh, '1984-03-12');
  const schema = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'template-generator', 'antwort-schema.json'), 'utf8'));
  const r = schema.properties.textsatz.properties.regeln.properties;
  const erlaubt = vm.runInContext('TEXTSATZ_REGELN_ERLAUBT', lesen().sandbox);
  // Jede geschlossene Liste der Lese-App steht gleich im Schema; die freien (null) prüft das Schema über ein Muster.
  for (const k of Object.keys(erlaubt).filter((k) => Array.isArray(erlaubt[k]))) assert.deepEqual(r[k] && r[k].enum, [...erlaubt[k]], k);
  // Die Trenner prüft das Schema nach derselben Form wie die Lese-App.
  const form = vm.runInContext('TEXTSATZ_REGEL_FORM', lesen().sandbox);
  for (const k of ['dezimaltrenner', 'tausendertrenner']) for (const w of [',', '.', ' ', '', '’', '\u066B', ';', '<', '&', '1', 'a', '-', ',,']) assert.equal(new RegExp(r[k].pattern, 'u').test(w), form[k].test(w), k + ' ' + JSON.stringify(w));
  assert.deepEqual(Object.keys(ds.textsatz.regeln).filter((k) => !r[k]), [], 'jeder geschriebene Schlüssel steht im Schema');
});

test('[Antwort·Datum·alter Leser] die Lese-App ohne das Lesen der Regeln (Stand v1075) öffnet eine Datei mit dem Schlüssel ohne Fehler', async () => {
  const ds = await datensatz('privat-de');
  const alt = HTML.replace("  const regeln = antwortRegeln(ds);\n", "  const regeln = null;\n");
  assert.notEqual(alt, HTML);
  const z = gezeigt(lesen(alt), ds);
  assert.equal(z.m.person.geboren, '12.03.1984', 'der Wert des Kerns bleibt');
  assert.ok(z.blatt.includes('Muster'));
});

test('[Antwort·Datum·Rot-Beweis] ohne das Lesen der Regeln zeigt dieselbe deutsche Antwort ISO bei gültig bis, erstellt am und der Person', async () => {
  const ds = await datensatz('privat-de');
  const ohne = HTML.replace("  const regeln = antwortRegeln(ds);\n", "  const regeln = null;\n");
  const z = gezeigt(lesen(ohne), ds);
  assert.ok(z.blatt.includes('2030-01-31') && z.pdf.includes('2030-01-31') && z.anlass.includes('2026-12-02'), 'die Mutation trägt die Lücke');
});
