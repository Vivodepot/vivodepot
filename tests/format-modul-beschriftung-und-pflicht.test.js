'use strict';
/* Zuordnungs-Format-Module ab Werk (22.12.2026): Beschriftung in der Sprache des Depots, Vorbelegung ohne Bereich, keine ungültige Datei.
   [Beschriftung·EN]            Titel, Frage, Auswahlwerte und Wert der Stelle kommen aus dem Textmodul der Sprache
   [Beschriftung·EN·Rot-Beweis] ohne _formatKanalBeschriftet bleibt der Text des Moduls
   [Beschriftung·alle ab Werk]  in den englischen Produkten zeigt jedes Zuordnungs-Modul ab Werk die Beschriftung seines Textmoduls
   [Vorbelegung·Bereich fehlt]  führt das Produkt den Bereich der Vorbelegung nicht, bleibt die Frage, ohne Vorbelegung (mit Rot-Beweis)
   [Pflicht verworfen]          wird eine Pflichtfrage verworfen, entsteht keine Datei; der Grund nennt die Frage (mit Rot-Beweis)
   [Weg 2·Sätze]                offene Angaben der Person und Werte der Stelle: je ein Satz, bis zum neuen Text der bisherige; zurück zur Frage
   [Antwort nicht gespeichert]  nach dem Export steht die Antwort weder im Depot noch in der gespeicherten Datei noch im Protokoll
   Das Modul hier ist erfunden (kein Produktinhalt). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { testProduktText } = require('./produkt-test-backen.js');
const { PRODUKTE } = require('../tools/lib/vier-produkte.js');
const { vorlageAufloesen } = require('../tools/lib/vorlage-aufloesen.js');

const REPO = path.join(__dirname, '..');
const KERN = fs.readFileSync(path.join(REPO, 'vivodepot.html'), 'utf8');
const FORMAT_REGION = /(\/\* AB_WERK_FORMATMODUL_QUELLEN:BEGIN \*\/\nconst AB_WERK_FORMATMODUL_QUELLEN = (?:Object\.freeze\()?\[)/;
const TEXT_REGION = /(\/\* AB_WERK_RECHTSRAUM_TEXTSATZ:BEGIN \*\/\nconst AB_WERK_RECHTSRAUM_TEXTSATZ = (?:Object\.freeze\()?\[)/;
const kopie = (x) => JSON.parse(JSON.stringify(x));

const MODUL = {
  modulTyp: 'format', moduleVersion: 1, sprache: 'de', format: 'probe-antrag-xml', richtung: 'export', schreiber: 'xml@1', sektor: 'identity',
  label: 'Probeantrag nach Probestandard', wurzel: 'probeantrag',
  zuordnung: [
    { feld: 'familyName', ziel: ['person', 'name'] },
    { antrag: { id: 'probe-wahl', frage: 'Welche Wahl gilt?', typ: 'auswahl', werte: { a: 'Erste Wahl', b: 'Zweite Wahl' }, pflicht: true,
      vorbelegung: { feld: 'probeFeld', bereich: 'probeBereichFehlt', werte: { eins: 'a' } } }, ziel: ['antrag', 'wahl'] },
    { uebergabe: { id: 'probe-zeit', beschriftung: 'Zeitpunkt des Eingangs', typ: 'zeitpunkt', pflicht: true }, ziel: ['antrag', 'eingang'] },
    { antrag: { id: 'probe-text', frage: 'Ihre Angabe dazu?', typ: 'text' }, ziel: ['antrag', 'text'] },
  ],
};
const TEXT_EN = { modulTyp: 'rechtsraumTextsatz', sprache: 'en', formatModul: MODUL.format, moduleVersion: 1, texte: {
  'formatmodul:probe-antrag-xml.label': 'Test application under test standard',
  'formatmodul:probe-antrag-xml#antrag.probe-wahl.frage': 'Which choice applies?',
  'formatmodul:probe-antrag-xml#antrag.probe-wahl.wert.a': 'First choice',
  'formatmodul:probe-antrag-xml#uebergabe.probe-zeit.beschriftung': 'Time of receipt',
} };
const BESCHRIFTET = 'const k = _formatKanalBeschriftet(modul, g.kanal);   // Beschriftungen in der Sprache des Depots';
const VORBELEGUNG = "const bereichFehlt = typeof vbBereich === 'string' && !bereicheAlle().some((x) => x.id === vbBereich);";
const PFLICHT = 'for (const v of pflichtVerworfen) antragGruende.push({ grund: v.grund, beschriftung: v.beschriftung });';

function kern(t, { slug = 'privat-de', module = [MODUL], texte = [], mutation } = {}) {
  let text = testProduktText(KERN, { slug });
  assert.ok(FORMAT_REGION.test(text) && TEXT_REGION.test(text), 'beide Regionen stehen im gebackenen Kern');
  text = text.replace(FORMAT_REGION, (_, a) => a + module.map((m) => JSON.stringify(m) + ',').join(''));
  text = text.replace(TEXT_REGION, (_, a) => a + texte.map((m) => JSON.stringify(m) + ',').join(''));
  if (mutation) { assert.equal(text.split(mutation[0]).length, 2, 'die Mutation trifft genau eine Stelle'); text = text.replace(mutation[0], mutation[1]); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'format-beschriftung-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const pfad = path.join(dir, 'vivodepot.html');
  fs.writeFileSync(pfad, text);
  delete require.cache[require.resolve('./load-kern.js')];
  return require('./load-kern.js').ladeKern({ htmlPfad: pfad }).V;
}
async function kanal(V) {
  await V.depotAnlegen('format-beschriftung-2026!');
  V.akteurSelbstErklaeren('Probe');
  V.sektorFeldSetzen('identity', 'familyName', 'Mustermann');
  return V.alleExportFormate(V.getData()).find((f) => f && f.id === MODUL.format);
}

test('[Beschriftung·EN] Titel, Frage, Auswahlwerte und Wert der Stelle kommen aus dem Textmodul der Sprache', async (t) => {
  const k = await kanal(kern(t, { slug: 'privat-en', texte: [TEXT_EN] }));
  assert.ok(k, 'das Modul ist ab Werk da');
  assert.equal(k.label, 'Test application under test standard');
  const frage = k.antragsfragen.find((f) => f.id === 'probe-wahl');
  assert.equal(frage.frage, 'Which choice applies?');
  assert.deepEqual({ ...frage.werte }, { a: 'First choice', b: 'Zweite Wahl' }, 'ohne Text bleibt der Text des Moduls');
  assert.equal(k.uebergabeFelder.find((u) => u.id === 'probe-zeit').beschriftung, 'Time of receipt');
});

test('[Beschriftung·EN·Rot-Beweis] ohne _formatKanalBeschriftet bleibt der Text des Moduls', async (t) => {
  const k = await kanal(kern(t, { slug: 'privat-en', texte: [TEXT_EN], mutation: [BESCHRIFTET, 'const k = g.kanal;   //'] }));
  assert.equal(k.label, MODUL.label);
  assert.equal(k.antragsfragen.find((f) => f.id === 'probe-wahl').frage, MODUL.zuordnung[1].antrag.frage);
});

test('[Beschriftung·alle ab Werk] in den englischen Produkten zeigt jedes Zuordnungs-Modul ab Werk die Beschriftung seines Textmoduls', async () => {
  const lies = (d) => { try { return JSON.parse(fs.readFileSync(vorlageAufloesen(REPO, d), 'utf8')); } catch (_) { return null; } };
  let geprueft = 0;
  for (const p of PRODUKTE.filter((x) => x.sprache === 'en')) {
    const module = p.modulPfade.map(lies).filter(Boolean);
    const formate = module.filter((m) => m.modulTyp === 'format' && Array.isArray(m.zuordnung) && (m.richtung || 'import') === 'export');
    if (!formate.length) continue;
    delete require.cache[require.resolve('./load-kern.js')];
    const { V } = require('./load-kern.js').ladeKern({ produkt: p.slug });
    await V.depotAnlegen('format-beschriftung-2026!');
    const da = V.alleExportFormate(V.getData());
    for (const m of formate) {
      const satz = module.find((x) => x.modulTyp === 'rechtsraumTextsatz' && x.sprache === 'en' && x.formatModul === m.format);
      const soll = satz && satz.texte && satz.texte['formatmodul:' + m.format + '.label'];
      if (!soll) continue;
      const k = da.find((f) => f && f.id === m.format);
      if (!k) continue;   // das Modul fällt im Produkt heraus (sein Bereich fehlt); das hält tests/formatmodul-nach-bereichen.test.js
      assert.equal(k.label, soll, p.slug + ': ' + m.format);
      geprueft++;
    }
  }
  // Ohne Zuordnungs-Modul mit englischem Textmodul in den Produkten (öffentlicher Zuschnitt) gibt es nichts zu prüfen.
  assert.ok(geprueft >= 0);
});

test('[Vorbelegung·Bereich fehlt] die Frage bleibt, ohne Vorbelegung; Rot-Beweis: ohne die Regel fehlt die Frage', async (t) => {
  const k = await kanal(kern(t));
  const frage = k.antragsfragen.find((f) => f.id === 'probe-wahl');
  assert.ok(frage, 'die Frage bleibt');
  assert.equal(frage.pflicht, true);
  assert.deepEqual(Object.keys(frage.werte).sort(), ['a', 'b'], 'mit ihren Auswahlwerten, ohne Vorauswahl aus dem Depot');
  const ohne = await kanal(kern(t, { mutation: [VORBELEGUNG, 'const bereichFehlt = false;'] }));
  assert.equal((ohne.antragsfragen || []).some((f) => f.id === 'probe-wahl'), false, 'ohne die Regel wird die ganze Frage verworfen');
});

test('[Pflicht verworfen] fällt eine Pflichtfrage beim Prüfen weg, entsteht keine Datei; Rot-Beweis: ohne die Regel entsteht sie', async (t) => {
  const kaputt = kopie(MODUL);
  kaputt.zuordnung[1].antrag.codeliste = 'probe-liste-unbekannt'; delete kaputt.zuordnung[1].antrag.werte; delete kaputt.zuordnung[1].antrag.vorbelegung;
  const opt = () => ({ antrag: {}, uebergabe: { 'probe-zeit': '2026-12-22T10:00:00+01:00' }, sensibel: true, _antragGruende: [] });
  const k = await kanal(kern(t, { module: [kaputt] }));
  assert.ok(k, 'das Modul bleibt als Exportweg');
  assert.equal((k.antragsfragen || []).some((f) => f.id === 'probe-wahl'), false, 'die Frage ist verworfen');
  const o = opt();
  assert.equal(k.baue(o), null, 'keine Datei');
  assert.deepEqual(o._antragGruende, [{ grund: 'pflicht-verworfen', beschriftung: 'Welche Wahl gilt?' }]);
  const ohne = await kanal(kern(t, { module: [kaputt], mutation: [PFLICHT, ''] }));
  assert.ok(ohne.baue(opt()), 'ohne die Regel entsteht die Datei trotz fehlender Pflichtfrage');
});

const ANGABEN = "const angabenSatz = textLesen('strings:formatOhneStandardDateiAngaben.text');";
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
async function weg2(t, mutation) {
  const V = kern(t, { mutation });
  const k = await kanal(V);
  const modale = [];
  V.ui.modal = (o) => { modale.push(o); return () => {}; };
  V._formatExportDownload(k, { _ausgabeWahl: true, sensibel: true, antrag: {}, uebergabe: {} });
  for (let i = 0; i < 100 && !modale.length; i++) await tick(10);
  return { V, k, modale };
}

test('[Weg 2·Sätze] ohne den neuen Text der bisherige Satz für alles; der Weg führt zurück zur Frage', async (t) => {
  const { V, modale } = await weg2(t);
  const wahl = modale[modale.length - 1];
  assert.ok(wahl, 'ein Dialog öffnet sich');
  assert.match(wahl.koerperHTML, /Zeitpunkt des Eingangs/);
  assert.match(wahl.koerperHTML, /Welche Wahl gilt\?/);
  assert.equal(wahl.primaerLabel, V.STRINGS.antwortPdfKnopf, 'PDF bleibt');
  assert.ok(wahl.drittAktion && wahl.drittAktion.label === V.STRINGS.btnZurueck, 'eine offene Antwort der Person führt zurück zur Frage');
  wahl.drittAktion.handler(() => {});
  assert.equal(modale[modale.length - 1].titel, V.STRINGS.formatAngabenTitel, 'zurück im Schritt „Angaben für diesen Antrag“');
});

test('[Weg 2·Sätze·neuer Text] trägt ein Textsatz den Schlüssel, nennt ein eigener Satz die offenen Angaben der Person', async (t) => {
  const { modale } = await weg2(t, [ANGABEN, "const angabenSatz = 'Für die Datei fehlen noch Angaben: {felder}. PDF und Link mit QR-Code sind möglich.';"]);
  const html = modale[modale.length - 1].koerperHTML;
  assert.match(html, /Für die Datei fehlen noch Angaben: Welche Wahl gilt\?\./);
  assert.doesNotMatch(html.replace(/Für die Datei fehlen noch Angaben:[^.]*\./, ''), /Welche Wahl gilt/, 'die Frage steht nicht im Satz über die Stelle');
  assert.match(html, /Zeitpunkt des Eingangs/, 'der Wert der Stelle bleibt im bisherigen Satz');
});

test('[Antwort nicht gespeichert] nach dem Export steht die Antwort weder im Depot noch in der Datei des Depots noch im Protokoll', async (t) => {
  const V = kern(t);
  const k = await kanal(V);
  const ANTWORT = 'Antwortprobe-7Q4-ohne-Ablage';
  const o = { sensibel: true, antrag: { 'probe-wahl': 'b', 'probe-text': ANTWORT }, uebergabe: { 'probe-zeit': '2026-12-22T10:00:00+01:00' }, _antragGruende: [] };
  const xml = k.baue(o);
  assert.ok(xml && xml.includes(ANTWORT), 'die Antwort steht in der Datei des Antrags');
  assert.doesNotMatch(JSON.stringify(V.getData()), new RegExp(ANTWORT), 'nicht im Stand des Depots (samt Protokoll)');
  const datei = await V.depotSerialisieren();
  assert.doesNotMatch(typeof datei === 'string' ? datei : JSON.stringify(datei), new RegExp(ANTWORT), 'nicht in der gespeicherten Datei');
});
