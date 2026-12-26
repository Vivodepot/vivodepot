'use strict';
/* Die Freigabe eines Listenfelds trägt seine Unterfelder — auch in den übrigen Ausgabewegen (08.11.2026).
   Datensatz, Bereichs-PDF und Word-Modell tragen die Freigabe schon an die Unterfelder (eigene Proben). Drei Wege fragten
   weiter nur die Vorgabe des Unterfelds und strichen die Angaben einer freigegebenen Liste stumm:
     - der JSON-Vollexport ohne sensible Angaben (`vollExportJSON`),
     - der Zuschnitt für einen Empfängerkreis (`empfaengerZuschnittModell`),
     - die Zusammenfassung einer Liste mit Verweisen (Fachärzte, Schlüssel) im Word-Modell: der Aufrufer gab die Freigabe mit,
       die Zusammenfassung las sie nicht.
   Gehalten wird dieselbe Regel wie im Bereichs-PDF: die Freigabe trägt die Unterfelder, die engere Rücknahme am Unterfeld gilt,
   ein `false` an einem nicht von sich aus geschützten Feld (Konten) gibt die IBAN nicht frei. Je Weg ein Rot-Beweis gegen den
   alten Aufruf. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { ohneZufallsKennungen } = require('./ohne-zufallskennungen.js');

const HTML = path.join(__dirname, '..', 'vivodepot.html');
const PW = 'ausgabe-restwege-pw-2026';
const IBAN = 'DE02120300000000202051';

async function minimal(V) {
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Gertrud Beispiel');
  V.listenEintragHinzufuegen('health', 'operationsProcedures', { procedure: 'Blinddarm-Entfernung', year: '1987' });
  V.listenEintragHinzufuegen('finance', 'accounts', { accountType: 'Girokonto', iban: IBAN });
  return V;
}
function kernMit(neu, alt) {
  const q = fs.readFileSync(HTML, 'utf8');
  assert.equal(q.split(neu).length - 1, 1, 'Vorbedingung: die Stelle steht genau einmal im Kern');
  const tmp = path.join(os.tmpdir(), 'ausgabe-restwege-' + process.pid + '.html');
  fs.writeFileSync(tmp, q.replace(neu, alt));
  try { return ladeKern({ htmlPfad: tmp, backen: true }).V; } finally { fs.rmSync(tmp, { force: true }); }
}
const alsText = (x) => (typeof x === 'string' ? x : JSON.stringify(x));

/* ── Weg 1: JSON-Vollexport ohne sensible Angaben ───────────────────────────────────────────────────────────────────────── */
const VOLL_NEU = '        const freigabeTraegt = feldFreigabeTraegtUnterfelder(f, sektorId), whole = ';
const VOLL_ALT = '        const freigabeTraegt = false, whole = ';
const voll = (V) => alsText(V.vollExportJSON({}));

test('[Restwege·Vollexport] die Feldfreigabe trägt die Unterfelder, die engere Rücknahme gilt, Konten bleiben geschützt', async () => {
  const V = await minimal(ladeKern().V);
  assert.ok(!voll(V).includes('Blinddarm-Entfernung'), 'Vorbedingung: ohne Freigabe bleibt die geschützte Liste zurück');
  V.sensibelFeldSetzen('health', 'operationsProcedures', false);
  const t = voll(V);
  assert.ok(t.includes('Blinddarm-Entfernung') && t.includes('1987'), 'Eingriff und Jahr gehen mit');
  V.sensibelFeldSetzen('health', V.LISTEN_UNTERFELD_PRAEFIX + 'operationsProcedures:*:year', true);
  const u = voll(V);
  assert.ok(u.includes('Blinddarm-Entfernung') && !ohneZufallsKennungen(u).includes('1987'), 'die engere Rücknahme am Unterfeld gilt');
  V.sensibelFeldSetzen('finance', 'accounts', false);
  assert.ok(!voll(V).includes(IBAN), 'ein false an den Konten gibt die IBAN nicht frei');
});
test('[Restwege·Vollexport·Rot-Beweis] mit dem alten Aufruf fehlen Eingriff und Jahr', async () => {
  const V = await minimal(kernMit(VOLL_NEU, VOLL_ALT));
  V.sensibelFeldSetzen('health', 'operationsProcedures', false);
  const t = voll(V);
  assert.ok(!t.includes('Blinddarm-Entfernung') && !ohneZufallsKennungen(t).includes('1987'), 'der alte Zustand streicht die Angaben stumm');
});

/* ── Weg 2: Zuschnitt für einen Empfängerkreis ──────────────────────────────────────────────────────────────────────────── */
const KREIS_NEU = '    const feldFreigabe = feldFreigabeTraegtUnterfelder(def, sek, quelle) || (feldKreisFrei && feldIstSensibel(def));';
const KREIS_ALT = '    const feldFreigabe = false;';
// Nur die engen Bausteine: der weite Baustein trägt bewusst ohne Sensibel-Filter (U2-ADR-156 §3) und prüfte nichts.
const kreis = (V) => JSON.stringify(V.empfaengerZuschnittModell({ id: 'k1', name: 'Probe', ausnahmen: [],
  bausteine: V.empfaengerBausteineAlle().filter((b) => !b.weit).map((b) => b.id) }));

test('[Restwege·Kreis] die Feldfreigabe trägt die Unterfelder, die engere Rücknahme gilt, Konten bleiben geschützt', async () => {
  const V = await minimal(ladeKern().V);
  assert.ok(!kreis(V).includes('Blinddarm-Entfernung'), 'Vorbedingung: ohne Freigabe bleibt die geschützte Liste zurück');
  V.sensibelFeldSetzen('health', 'operationsProcedures', false);
  const t = kreis(V);
  assert.ok(t.includes('Blinddarm-Entfernung') && t.includes('1987'), 'Eingriff und Jahr gehen mit: ' + t.length);
  V.sensibelFeldSetzen('health', V.LISTEN_UNTERFELD_PRAEFIX + 'operationsProcedures:*:year', true);
  const u = kreis(V);
  assert.ok(u.includes('Blinddarm-Entfernung') && !ohneZufallsKennungen(u).includes('1987'), 'die engere Rücknahme am Unterfeld gilt');
  V.sensibelFeldSetzen('finance', 'accounts', false);
  assert.ok(!kreis(V).includes(IBAN), 'ein false an den Konten gibt die IBAN nicht frei');
});
test('[Restwege·Kreis·Rot-Beweis] mit dem alten Aufruf fehlen Eingriff und Jahr', async () => {
  const V = await minimal(kernMit(KREIS_NEU, KREIS_ALT));
  V.sensibelFeldSetzen('health', 'operationsProcedures', false);
  const t = kreis(V);
  assert.ok(!ohneZufallsKennungen(t).includes('1987'), 'der alte Zustand streicht das Jahr stumm');
});

/* ── Weg 3: Liste mit Verweisen im Word-Modell ──────────────────────────────────────────────────────────────────────────── */
const VERWEIS_NEU = '    if (o.sektorId && !o.inklSensibel && unterfeldAusgabeSensibel(o.sektorId, feld.id, eintrag, uf, o.feldFreigabe)) continue;\n';
const VERWEIS_ALT = '    if (o.sektorId && !o.inklSensibel && unterfeldIstSensibel(o.sektorId, feld.id, eintrag, uf)) continue;\n';
function docxVerweis(V) {
  const label = V.SEKTOR_BY_ID.health.sektionen.flatMap((s) => s.felder).find((f) => f.id === 'specialistDoctors').label;
  return JSON.stringify(V.docxBereichModell('health', {}).zeilen.filter((z) => z.label === label));
}
async function mitFacharzt(V) {
  await minimal(V);
  const arzt = V.personSicherstellen('Dr. Herzlich');
  V.listenEintragHinzufuegen('health', 'specialistDoctors', { specialistDoctor: { ref: arzt }, specialty: 'Kardiologie' });
  return V;
}
// Die Zeile steht zweimal im Kern (Listen-Eintragsteile und Verweis-Zusammenfassung); gemeint ist die zweite.
function kernVerweisAlt() {
  const q = fs.readFileSync(HTML, 'utf8');
  const fn = q.indexOf('function _verweisListenEintragZusammenfassung(');
  const i = q.indexOf(VERWEIS_NEU, fn);
  assert.ok(fn > 0 && i > fn && i - fn < 2000, 'Vorbedingung: die Stelle steht in der Verweis-Zusammenfassung');
  const tmp = path.join(os.tmpdir(), 'ausgabe-restwege-verweis-' + process.pid + '.html');
  fs.writeFileSync(tmp, q.slice(0, i) + VERWEIS_ALT + q.slice(i + VERWEIS_NEU.length));
  try { return ladeKern({ htmlPfad: tmp, backen: true }).V; } finally { fs.rmSync(tmp, { force: true }); }
}

test('[Restwege·Verweisliste] die Feldfreigabe trägt Arzt und Fachgebiet ins Word-Modell', async () => {
  const V = await mitFacharzt(ladeKern().V);
  V.sensibelFeldSetzen('health', 'specialistDoctors', false);
  const t = docxVerweis(V);
  assert.ok(t.includes('Herzlich') && t.includes('Kardiologie'), 'Arzt und Fachgebiet: ' + t);
});
test('[Restwege·Verweisliste·Rot-Beweis] liest die Zusammenfassung die Freigabe nicht, fehlen Arzt und Fachgebiet', async () => {
  const V = await mitFacharzt(kernVerweisAlt());
  V.sensibelFeldSetzen('health', 'specialistDoctors', false);
  const t = docxVerweis(V);
  assert.ok(!t.includes('Herzlich') && !t.includes('Kardiologie'), 'der alte Zustand streicht die Angaben stumm: ' + t);
});

/* ── Wächter gegen die Klasse ──────────────────────────────────────────────────────────────────────────────────────────────
   Ein Ausgabeweg fragt die Unterfelder über `unterfeldAusgabeSensibel` (mit der Freigabe des Felds), nie direkt über
   `unterfeldIstSensibel`: sonst streicht er die Angaben einer freigegebenen Liste stumm. Direkt fragen dürfen nur die
   Definition selbst und die benannten Stellen, die keine Ausgabe filtern. */
const AUSNAHMEN = Object.freeze([
  // Die Einwilligung für einen Kreis vermerkt, welche geschützten Angaben die Person freigibt; das ist kein Ausgabefilter.
  { funktion: '_empfaengerFreigabeEintragen', grund: 'vermerkt die Einwilligung, filtert keine Ausgabe' },
  // Die Eingabemaske im Gerät zeigt den Anhang mit seiner Schutzmarke; nichts verlässt das Gerät.
  { funktion: 'feldInputHTML', grund: 'Eingabemaske im Gerät, keine Ausgabe' },
  // Die Definition des Ausgabe-Prädikats selbst.
  { funktion: 'unterfeldAusgabeSensibel', grund: 'die Definition, auf die alle Ausgabewege gehen' },
]);
function direkteAufrufe(quelle) {
  const funde = [];
  const zeilen = quelle.split('\n');
  let fn = '';
  for (const z of zeilen) {
    const kopf = /^(?:async\s+)?function\s+([A-Za-z0-9_$]+)\s*\(/.exec(z);
    if (kopf) fn = kopf[1];
    if (/\bunterfeldIstSensibel\(/.test(z) && !/^function unterfeldIstSensibel\(/.test(z)) funde.push(fn);
  }
  return funde;
}
test('[Restwege·Klasse] kein Ausgabeweg fragt die Unterfelder direkt, außer den benannten Stellen', () => {
  const funde = direkteAufrufe(fs.readFileSync(HTML, 'utf8'));
  assert.deepEqual(funde.slice().sort(), AUSNAHMEN.map((a) => a.funktion).sort(), 'neue oder entfallene Stellen: AUSNAHMEN nachziehen (nur kürzer)');
});
test('[Restwege·Klasse·Rot-Beweis] der alte Aufruf im Vollexport fiele dem Wächter auf', () => {
  const q = fs.readFileSync(HTML, 'utf8');
  const neu = 'unterfeldAusgabeSensibel(sektorId, f.id, zeile, u, freigabeTraegt)';
  assert.equal(q.split(neu).length - 1, 1, 'Vorbedingung: der Aufruf im Vollexport steht genau einmal');
  assert.ok(direkteAufrufe(q.replace(neu, 'unterfeldIstSensibel(sektorId, f.id, zeile, u)')).includes('vollExportJSON'));
});
