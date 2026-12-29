'use strict';
/* Autoritative Gesundheitsdokumente in der Mappe. Ein autoritativ eingelesenes Gesundheitsdokument (etwa ein Entlassbrief
   über importAutoritativDokument) ist Gesundheitsdatum nach DSGVO Art. 9 und trägt ab dem Import sensibel:true (Entscheidung
   29.09.2026). Vorher setzte der Import das Flag nicht.
   Gemessen am 28.09.2026: auch ohne das Flag gelangte der Brief in keinen Auszug. Ein Fach mit Bereichsbaustein übernimmt
   nur die Felder des Bereichs, nicht die Mappe; eine Anfrage-Antwort nur die gefragten Kennungen; der Vollexport „ohne
   sensible Daten“ trägt den Eintrag nicht. Allein der weite Baustein („erbe“) nimmt die ganze Mappe mit, gleich, wie das
   Flag steht. Er IST die ausdrückliche Freigabe „alles“, und die Markierung hält dort nichts zurück.
   Diese Probe hält beides fest: das Flag nach dem Import, und dass die Markierung den weiten Baustein nicht beschneidet.
   GERÜST-TEST: der Rot-Beweis entfernt die Voreinstellung im QUELLTEXT des Kerns; ausgeführt wird der gebackene Kern. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const KERN = path.join(__dirname, '..', 'vivodepot.html');
const HDR = fs.readFileSync(path.join(__dirname, 'fixtures', 'eigenprobe-eu-hdr.json'), 'utf8');
const ANFRAGE = Object.freeze({
  modulTyp: 'anfrage', anfrageVersion: 1, von: 'Probe-Klinik', zweck: 'Probe', grundlage: 'Probe', vorgang: 'MAPPE-PROBE',
  gestelltAm: '2026-09-28', gueltigBis: '2099-12-31',
  felder: [{ kennung: 'health.chronicConditionsDiagnoses', zweck: 'Probe', pflicht: true }],
  antwort: { art: 'einmalpasswort', an: 'aufnahme@probe.example' },
});

async function depotMitBrief(lade) {
  const { V } = (lade || require('./load-kern.js').ladeKern)();
  await V.depotAnlegen('Mappe-Probe-2026!');
  V.akteurSelbstErklaeren('Gerda Beispiel');
  const id = V.importAutoritativDokument(HDR);
  assert.ok(id, 'Vorbedingung: die Fixture wird als autoritatives Gesundheitsdokument erkannt');
  return { V, eintrag: V.getData().mappe.find((m) => m.id === id) };
}
const traegt = (o, e) => JSON.stringify(o || {}).includes(e.inhalt.slice(40, 90));
const weiterBaustein = (V) => V.empfaengerBausteineAlle().filter((b) => b.weit).map((b) => b.id)[0];

test('[Mappe·autoritativ] ein eingelesener Entlassbrief trägt sensibel:true (DSGVO Art. 9)', async () => {
  const { eintrag } = await depotMitBrief();
  assert.equal(eintrag.autoritativ, true);
  assert.equal(eintrag.bereich, 'health');
  assert.equal(eintrag.sensibel, true);
});

test('[Mappe·autoritativ] Fach mit Bereichsbaustein Gesundheit, Anfrage-Antwort, Vollexport ohne Sensibles: der Brief ist in keinem', async () => {
  const { V, eintrag } = await depotMitBrief();
  assert.equal(traegt(V.empfaengerZuschnittModell({ id: 'k1', name: 'Klinik', bausteine: ['bereich:health'] }), eintrag), false, 'Fach Gesundheit');
  assert.equal(traegt(V.anfrageAntwortDatensatz(ANFRAGE, { sensibel: false }), eintrag), false, 'Anfrage-Antwort');
  const x = V.vollExportJSON({ sensibel: false });
  assert.equal(traegt(typeof x === 'string' ? JSON.parse(x) : x, eintrag), false, 'Vollexport ohne sensible Daten');
});

test('[Mappe·autoritativ] der weite Baustein („erbe“) trägt den Brief trotz sensibel:true — die Markierung hält dort nichts zurück', async () => {
  const { V, eintrag } = await depotMitBrief();
  const weit = weiterBaustein(V);
  assert.ok(weit, 'es gibt einen weiten Baustein');
  assert.equal(eintrag.sensibel, true);
  assert.equal(traegt(V.empfaengerZuschnittModell({ id: 'k2', name: 'Alles', bausteine: [weit] }), eintrag), true);
});

test('[Mappe·autoritativ·Rot-Beweis] ohne die Voreinstellung im Import trägt der Brief wieder sensibel:false', async () => {
  const original = fs.readFileSync(KERN, 'utf8');
  const anker = '    sensibel: true,\n    autoritativ: true,\n    aussteller: issuer,';
  assert.equal(original.split(anker).length - 1, 1, 'Vorbedingung: die Voreinstellung steht genau einmal im Kern');
  const tmp = path.join(os.tmpdir(), 'mappe-sensibel-probe-' + process.pid + '.html');
  fs.writeFileSync(tmp, original.replace(anker, anker.replace('    sensibel: true,\n', '')));
  const zuvor = process.env.KERN_HTML_PATH;
  process.env.KERN_HTML_PATH = tmp;
  try {
    delete require.cache[require.resolve('./load-kern.js')];
    const lade = (o) => require('./load-kern.js').ladeKern(Object.assign({ backen: true }, o || {}));
    const { eintrag } = await depotMitBrief(lade);
    assert.equal(eintrag.sensibel, false, 'genau der alte Stand: der Import setzt das Flag nicht');
  } finally {
    if (zuvor === undefined) delete process.env.KERN_HTML_PATH; else process.env.KERN_HTML_PATH = zuvor;
    delete require.cache[require.resolve('./load-kern.js')];
    fs.rmSync(tmp, { force: true });
  }
});

/* ── Klassenwächter: wer liest `sensibel` an einem Mappe-Eintrag? ─────────────────────────────────────────────────────
   Die Markierung filtert heute keinen Ausgabeweg (gemessen 29.09.2026), darum gibt es keine Migration für den Altbestand:
   vor v832 eingelesene Gesundheitsdokumente tragen sensibel:false. Das ist nur sicher, solange es so bleibt. Filtert später
   ein Ausgabeweg nach der Markierung, gingen genau diese alten Einträge hinaus. Dieser Wächter findet jede Kern-Funktion,
   die mit Mappe-Einträgen umgeht und `.sensibel` liest, und hält sie gegen eine gemessene Liste. Kommt eine hinzu, ist die
   Frage zu beantworten, BEVOR sie landet: Wertet sie die Markierung für einen Ausgabeweg aus, braucht der Altbestand eine
   Migration (Schema-Reservierung, Migrationsschritt, der autoritative Gesundheits-Einträge auf sensibel:true hebt) — erst
   dann gehört sie in die Liste. Nur-Anzeige oder Schreiben darf mit Begründung hinein. */
const LESER_GEMESSEN = Object.freeze({
  mappeEintragHinzufuegen: 'schreibt das Flag beim Anlegen (Voreinstellung), liest es nicht für eine Ausgabe',
  mappeListeHTML: 'zeigt die Markierung in der Mappe-Liste an, gibt nichts heraus',
  // 21.10.2026, VD-SEC-029: Altbestand vor v832 mit sensibel:false deckt der Filter nicht; die Migration ist ein eigener Befund (Leser darunter).
  empfaengerZuschnittModell: 'filtert am Ausgang des engen Zuschnitts nur zurück (engt ein), gibt nichts zusätzlich heraus; Altbestand sensibel:false unverändert',
  // 21.10.2026: die Migration des Altbestands selbst (tests/mappe-gesundheit-sensibel-migration.test.js).
  _mappeGesundheitSensibelMigrieren: 'schreibt das Flag an autoritativen Gesundheitsdokumenten (Migration des Altbestands), gibt nichts heraus',
  // 07.11.2026 (Dokument als Gegenstand, Entscheidung zum Eintrag): die Markierung wandert an den neuen Dokument-Datensatz; die Altbestands-Migration
  // läuft beim Öffnen vorher (Probe tests/dokument-gegenstand.test.js [Gegenstand·Sensibel·Reihenfolge] mit Rot-Beweis).
  dokumenteVerwaisteAufnehmen: 'übernimmt das Flag einer Datei ohne Datensatz an den neuen Dokument-Datensatz, gibt nichts heraus',
  // 01.12.2026 (Dokument hinzufügen, D1): liest `.sensibel` nur an der Eingabe der Person (Häkchen im Blatt) und schreibt es an
  // den neuen Mappe-Eintrag und den Dokument-Datensatz; einen Mappe-Eintrag liest es nicht, einen Ausgabeweg filtert es nicht.
  // 13.12.2026 (Wagen IPS 111, Einzelwort der Abstimmung): liest `.sensibel` an autoritativen, IG-geprüften Einträgen und lässt ein
  // sensibles Original ohne Opt-in aus der IPS weg; strenger als der Altbestand (sensibel:false geht wie bisher).
  _releasedOriginals: 'nimmt ein sensibles Original nur mit Opt-in in die IPS, engt ein, gibt nichts zusätzlich heraus',
  // 27.12.2026: `.sensibel` steht dort am Dokument-Datensatz, nicht an der Datei; von den Dateien liest die Funktion nur die Kennung.
  _withoutDocumentsOfEmptiedParts: 'kürzt Dokument-Datensätze am Ausgang des engen Zuschnitts, behält ihre eigene Markierung, wertet die der Datei nicht aus, gibt nichts zusätzlich heraus',
  dokumentHinzufuegenSpeichern: 'schreibt das Flag aus der Eingabe der Person an den neuen Eintrag, liest selbst keinen Mappe-Eintrag (scheitert der Datensatz, übergibt es an dokumenteVerwaisteAufnehmen, oben gemessen), gibt nichts heraus',
  _pdfMarkierungNachtragen: 'trägt die Markierung des Originals an der PDF daneben und ihrem Dokument-Datensatz nach (Altbestand), schreibt nur true, gibt nichts heraus',
});
function kommentareLeeren(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"\\])\/\/[^\n]*/g, (m, a) => a + ' '.repeat(m.length - a.length));
}
function mappeSensibelLeser(src) {
  const ohne = kommentareLeeren(src);
  const re = /\n(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g;
  const starts = [];
  let m;
  while ((m = re.exec(ohne))) starts.push({ name: m[1], at: m.index });
  const raus = [];
  for (let i = 0; i < starts.length; i++) {
    const bisNaechste = ohne.slice(starts[i].at, i + 1 < starts.length ? starts[i + 1].at : ohne.length);
    // Ein Rumpf endet spätestens am Ende seines Skripts: die letzte Funktion eines Skripts (seit v894 das Kopf-Skript des
    // Erscheinungsbilds) liefe sonst bis zur ersten Funktion des nächsten und erbte deren Lesestellen.
    const skriptEnde = bisNaechste.indexOf('</script');
    const rumpf = skriptEnde < 0 ? bisNaechste : bisNaechste.slice(0, skriptEnde);
    if (/\bmappe\b|\.mappe\b|mappeEintrag/.test(rumpf) && /\.sensibel\b/.test(rumpf)) raus.push(starts[i].name);
  }
  return raus;
}

test('[Mappe·sensibel·Klasse] jede Funktion, die sensibel an Mappe-Einträgen liest, steht mit Begründung in der gemessenen Liste', () => {
  const neu = mappeSensibelLeser(fs.readFileSync(KERN, 'utf8')).filter((n) => !Object.prototype.hasOwnProperty.call(LESER_GEMESSEN, n));
  assert.deepEqual(neu, [], 'Neuer Leser der Mappe-Markierung: ' + neu.join(', ') + '. Wertet er sie für einen Ausgabeweg aus, '
    + 'braucht der Altbestand (vor v832 eingelesene Gesundheitsdokumente, sensibel:false) zuerst eine Migration; dann erst hier eintragen.');
});

test('[Mappe·sensibel·Klasse·Rot-Beweis] ein gepflanzter Ausgabeweg, der nach der Markierung filtert, wird gefunden', () => {
  const kern = fs.readFileSync(KERN, 'utf8');
  const gepflanzt = kern.replace('\nfunction mappeEintragHinzufuegen(',
    '\nfunction _gepflanzterExport() { return (data.mappe || []).filter((m) => !m.sensibel); }\nfunction mappeEintragHinzufuegen(');
  assert.notEqual(gepflanzt, kern, 'Vorbedingung: der Anker steht im Kern');
  assert.ok(mappeSensibelLeser(gepflanzt).includes('_gepflanzterExport'));
});

test('[Mappe·sensibel·Klasse·Rot-Beweis] die letzte Funktion eines Skripts erbt keine Lesestelle aus dem nächsten Skript', () => {
  const zwei = '<script>\nfunction letzte() { return 1; }\n</script>\n<script>\nconst x = (data.mappe || []).filter((m) => !m.sensibel);\n'
    + 'function naechste() {}\n</script>';
  assert.deepEqual(mappeSensibelLeser(zwei), [], 'ohne Skriptgrenze fiele die Lesestelle des zweiten Skripts auf letzte()');
  const ohneGrenze = zwei.replace('</script>\n<script>\n', '\n');
  assert.deepEqual(mappeSensibelLeser(ohneGrenze), ['letzte'], 'Gegenprobe: im selben Skript gehört die Stelle zum Rumpf');
});

/* Die Quelldateien (crypto/, formats/, checks/, transfers/, outputs/, migrations/): Sie kommen erst beim Bau in die Anwendung, der Kern oben zeigt sie nicht. */
const ERLAUBT_IN_QUELLDATEIEN = [
  { file: 'crypto/openid4vp.js', part: 'sensibel: opt.sensibel === true' },   // reicht die Wahl des Aufrufers weiter, liest keinen Eintrag
];
test('[Mappe·sensibel·Klasse·Quelldateien] keine Quelldatei liest die Mappe oder ihre Markierung, mit Rot-Beweis', () => {
  const { sourceFindings, textsWithPlanted } = require('./helfer/source-functions.js');
  const muster = /\bmappe\b|mappeEintrag|\.sensibel\b/;
  assert.deepEqual(sourceFindings(muster, { allowed: ERLAUBT_IN_QUELLDATEIEN }), []);
  const gepflanzt = sourceFindings(muster, { texts: textsWithPlanted('crypto/openid4vp.js', 'const offen = host.data.mappe.filter((m) => !m.sensibel);'), allowed: ERLAUBT_IN_QUELLDATEIEN });
  assert.equal(gepflanzt.length, 1, gepflanzt.join('\n'));
  assert.ok(gepflanzt[0].startsWith('crypto/openid4vp.js:'));
});
