'use strict';
/* AUSGABE-LISTE-UNTERFELDER-STUMM-GESTRICHEN, Teil C · Weg Bereichs-PDF (07.11.2026).

   Der Datensatz-Weg ist behoben (mit eigener Probe). Das Bereichs-PDF lief an derselben Regel
   vorbei: `_bereichSektionenModell` gab die Liste an `listenEintragTeile` ohne `feldFreigabe`. Gab die Person ein von sich aus
   geschütztes Listenfeld frei (Operationen), fielen seine Unterfelder trotzdem weg; das PDF trug die Zeile ohne jede Angabe, und
   nichts sagte es ihr. Den Bereichs-QR gibt es nicht mehr (ersatzlos entfernt, Kopf von QR_TEIL_MAX im Kern).

   Gehalten wird am Modell des Bereichs-PDF (`bereichVollModell`, dasselbe Modell, das `zeichneVollDepotPdf` zeichnet):
     - Die Feldfreigabe trägt die Unterfelder: Eingriff und Jahr stehen im Eintrag.
     - Die engere Rücknahme am Unterfeld hält das eine Unterfeld zurück; die Übersicht vor dem Senden nennt es.
     - Ein nicht von sich aus geschütztes Listenfeld (Konten): ein `false` am Feld gibt die IBAN nicht frei.
     - Die Übersicht vor dem Senden (`exportUebersichtModell` mit Bereich) zählt mit derselben Freigabe: das freigegebene Feld
       steht unter „enthalten“, nicht als leere Hülle unter „zurückgehalten“, während das Blatt Eingriff und Jahr trägt.
     - Rot-Beweis: mit dem alten Aufruf (ohne Feldfreigabe) fehlen Eingriff und Jahr; das Blatt trug nur die leere Zeile.
       Ebenso die Übersicht: ohne Freigabe meldete sie das Feld zurückgehalten. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ohneZufallsKennungen } = require('./ohne-zufallskennungen.js');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const HTML = path.join(__dirname, '..', 'vivodepot.html');
const PW = 'ausgabe-bereich-pdf-pw-2026';
const IBAN = 'DE02120300000000202051';

/* Der Aufruf im Bereichs-PDF, wie er nach dem Fix steht, und wie er davor stand. */
const NEU = '    const opt = { sektorId: s.id, inklSensibel, feldFreigabe: feldFreigabeTraegtUnterfelder(f, s.id) };\n';
const ALT = '    const opt = { sektorId: s.id, inklSensibel };\n';

async function minimal(V) {
  await V.depotAnlegen(PW);
  V.akteurSelbstErklaeren('Gertrud Beispiel');
  V.listenEintragHinzufuegen('health', 'operationsProcedures', { procedure: 'Blinddarm-Entfernung', year: '1987' });
  V.listenEintragHinzufuegen('finance', 'accounts', { accountType: 'Girokonto', iban: IBAN });
  return V;
}
/* Alles, was das Bereichs-PDF zu einem Feld schreibt: der Zeilentext und jede Eintragszeile (nicht aufzählbar, darum einzeln). */
function pdfText(V, sektorId, feldId) {
  const modell = V.bereichVollModell(sektorId);
  const label = V.SEKTOR_BY_ID[sektorId].sektionen.flatMap((s) => s.felder).find((f) => f.id === feldId).label;
  const zeilen = modell.bereiche[0].sektionen.flatMap((s) => s.zeilen).filter((z) => z.label === label);
  return JSON.stringify(zeilen.map((z) => [z.wert, z.eintraege || []]));
}
/* Die Freigabe in der Übersicht des Bereichs, wie sie nach dem Fix steht. */
const UEB_NEU = '        const feldFreigabe = feldFreigabeTraegtUnterfelder(f, s.id);\n';
const UEB_ALT = '        const feldFreigabe = false;\n';
function kernMit(ersatz, neu = NEU) {
  const q = fs.readFileSync(HTML, 'utf8');
  assert.equal(q.split(neu).length - 1, 1, 'Vorbedingung: der Aufruf steht genau einmal im Kern');
  const tmp = path.join(os.tmpdir(), 'ausgabe-bereich-pdf-' + process.pid + '.html');
  fs.writeFileSync(tmp, q.replace(neu, ersatz));
  try { return ladeKern({ htmlPfad: tmp, backen: true }).V; } finally { fs.rmSync(tmp, { force: true }); }
}

test('[Bereichs-PDF·Unterfelder] die Feldfreigabe trägt die Unterfelder: Eingriff und Jahr stehen im Blatt', async () => {
  const V = await minimal(ladeKern().V);
  assert.equal(V.kennungFeldDef('health.operationsProcedures').sensibel, true, 'Vorbedingung: das Feld ist von sich aus geschützt');
  V.sensibelFeldSetzen('health', 'operationsProcedures', false);
  const t = pdfText(V, 'health', 'operationsProcedures');
  assert.ok(t.includes('Blinddarm-Entfernung'), 'der Eingriff: ' + t);
  assert.ok(t.includes('1987'), 'das Jahr: ' + t);
  const m = V.exportUebersichtModell('health');
  const e = m.enthalten.find((x) => x.feld === 'operationsProcedures');
  assert.ok(e, 'die Übersicht nennt das Feld unter „enthalten“');
  assert.equal(e.zurueckUnterfelder, undefined, 'und meldet kein Unterfeld zurück');
  assert.ok(!m.zurueckgehalten.some((x) => x.feld === 'operationsProcedures'), 'nicht als leere Hülle zurückgehalten');
});

test('[Bereichs-PDF·Unterfelder] die engere Rücknahme am Unterfeld hält das Jahr zurück, und die Übersicht nennt es', async () => {
  const V = await minimal(ladeKern().V);
  V.sensibelFeldSetzen('health', 'operationsProcedures', false);
  V.sensibelFeldSetzen('health', V.LISTEN_UNTERFELD_PRAEFIX + 'operationsProcedures:*:year', true);
  const t = pdfText(V, 'health', 'operationsProcedures');
  assert.ok(t.includes('Blinddarm-Entfernung'), 'der Eingriff bleibt: ' + t);
  assert.ok(!ohneZufallsKennungen(t).includes('1987'), 'das Jahr steht nicht im Blatt: ' + t);
  const jahr = V.feldAusgabeBeschriftung(V.kennungFeldDef('health.operationsProcedures').unterFelder.find((u) => u.id === 'year'));
  const e = V.exportUebersichtModell('health').enthalten.find((x) => x.feld === 'operationsProcedures');
  assert.deepEqual(e && e.zurueckUnterfelder, [jahr], 'die Übersicht vor dem Senden nennt das Jahr');
});

test('[Bereichs-PDF·Unterfelder] Konten: ein false am Feld gibt die IBAN nicht frei', async () => {
  const V = await minimal(ladeKern().V);
  assert.notEqual(V.kennungFeldDef('finance.accounts').sensibel, true, 'Vorbedingung: das Feld ist nicht von sich aus geschützt');
  V.sensibelFeldSetzen('finance', 'accounts', false);
  const t = pdfText(V, 'finance', 'accounts');
  assert.ok(t.includes('Girokonto'), 'die Kontoart: ' + t);
  assert.ok(!t.includes(IBAN), 'die IBAN bleibt zurück: ' + t);
});

test('[Bereichs-PDF·Unterfelder·Rot-Beweis] mit dem alten Aufruf ohne Feldfreigabe fehlen Eingriff und Jahr', async () => {
  const V = await minimal(kernMit(ALT));
  V.sensibelFeldSetzen('health', 'operationsProcedures', false);
  const t = pdfText(V, 'health', 'operationsProcedures');
  assert.ok(!ohneZufallsKennungen(t).includes('1987') && !t.includes('Blinddarm-Entfernung'), 'der alte Zustand streicht die Angaben: die erste Probe wäre rot: ' + t);
});

test('[Bereichs-PDF·Übersicht·Rot-Beweis] ohne Freigabe in der Übersicht meldete sie das freigegebene Feld zurückgehalten', async () => {
  const V = await minimal(kernMit(UEB_ALT, UEB_NEU));
  V.sensibelFeldSetzen('health', 'operationsProcedures', false);
  const m = V.exportUebersichtModell('health');
  assert.ok(m.zurueckgehalten.some((x) => x.feld === 'operationsProcedures'), 'der alte Zustand: die erste Probe wäre rot');
  assert.ok(pdfText(V, 'health', 'operationsProcedures').includes('1987'), 'während das Blatt das Jahr trägt');
});

/* ── Wächter gegen die Klasse ──────────────────────────────────────────────────────────────────────────────────────────────
   Jeder Aufruf eines Ausgabe-Helfers für Listen (Text, Eintragsteile, Verweis-Zusammenfassung), der `inklSensibel` als Wert
   mitgibt (nicht `true`), trägt auch `feldFreigabe`. Sonst greift die Freigabe der Person an den Unterfeldern nicht, wie hier
   im Bereichs-PDF. OFFEN nennt die Stellen, die noch fehlen, je mit Eigentümer; die Liste darf nur kürzer werden. */
const HELFER = /\b(feldWertText|_wertTextMenschlich|listenEintragTeile|_verweisListenEintragZusammenfassung|_pdfListenEintraegeAnhaengen)\(/g;
/* Die zwei Stellen im DOCX-Weg sind seit 08.11.2026 geschlossen (Probe unten, [DOCX·Unterfelder]). Die Liste bleibt leer. */
const OFFEN = Object.freeze([]);
function aufrufeOhneFreigabe(quelle) {
  const funde = [];
  let m;
  HELFER.lastIndex = 0;
  while ((m = HELFER.exec(quelle))) {
    let tiefe = 1, i = m.index + m[0].length;
    for (; i < quelle.length && tiefe > 0; i++) { if (quelle[i] === '(') tiefe++; else if (quelle[i] === ')') tiefe--; }
    const ruf = quelle.slice(m.index, i);
    if (/^function\b/.test(quelle.slice(Math.max(0, m.index - 9), m.index + 1).trim())) continue;   // die Definition selbst
    if (!/inklSensibel(?!\s*:\s*true)/.test(ruf) || /feldFreigabe/.test(ruf)) continue;
    funde.push(ruf.replace(/\s+/g, ' '));
  }
  return funde;
}
test('[Bereichs-PDF·Klasse] kein Ausgabe-Helfer für Listen bekommt inklSensibel ohne feldFreigabe, außer den benannten offenen Stellen', () => {
  const funde = aufrufeOhneFreigabe(fs.readFileSync(HTML, 'utf8'));
  const erwartet = OFFEN.map((o) => o.stelle.replace(/^DOCX: /, ''));
  assert.deepEqual(funde.slice().sort(), erwartet.slice().sort(), 'neue oder behobene Stellen: OFFEN nachziehen (nur kürzer)');
});
test('[Bereichs-PDF·Klasse·Rot-Beweis] der alte Aufruf im Bereichs-PDF fiele dem Wächter auf', () => {
  const q = fs.readFileSync(HTML, 'utf8');
  const alt = q.replace(NEU, ALT).replace('_wertTextMenschlich(f, roh, opt)', '_wertTextMenschlich(f, roh, { sektorId: s.id, inklSensibel })');
  assert.ok(aufrufeOhneFreigabe(alt).includes('_wertTextMenschlich(f, roh, { sektorId: s.id, inklSensibel })'));
});

/* ── Weg DOCX (08.11.2026) ─────────────────────────────────────────────────────────────────────────────────────────────────
   `docxBereichModell` rief dieselben Listen-Helfer ohne `feldFreigabe` auf (die zwei Stellen, die OFFEN bis hierher nannte).
   Gehalten wird dieselbe Regel wie im Bereichs-PDF: Freigabe trägt die Unterfelder, die engere Rücknahme am Unterfeld gilt,
   ein `false` an einem nicht von sich aus geschützten Feld gibt die IBAN nicht frei. Rot-Beweis gegen den alten Aufruf. */
function docxText(V, sektorId, feldId) {
  const label = V.SEKTOR_BY_ID[sektorId].sektionen.flatMap((s) => s.felder).find((f) => f.id === feldId).label;
  return JSON.stringify(V.docxBereichModell(sektorId, {}).zeilen.filter((z) => z.label === label));
}
const DOCX_NEU = '      const feldFreigabe = feldFreigabeTraegtUnterfelder(f, sektorId);\n';
const DOCX_ALT = '      const feldFreigabe = false;\n';

test('[DOCX·Unterfelder] die Feldfreigabe trägt die Unterfelder, die engere Rücknahme gilt, Konten bleiben geschützt', async () => {
  const V = await minimal(ladeKern().V);
  V.sensibelFeldSetzen('health', 'operationsProcedures', false);
  const t = docxText(V, 'health', 'operationsProcedures');
  assert.ok(t.includes('Blinddarm-Entfernung') && t.includes('1987'), 'Eingriff und Jahr: ' + t);
  V.sensibelFeldSetzen('health', V.LISTEN_UNTERFELD_PRAEFIX + 'operationsProcedures:*:year', true);
  const u = docxText(V, 'health', 'operationsProcedures');
  assert.ok(u.includes('Blinddarm-Entfernung') && !ohneZufallsKennungen(u).includes('1987'), 'engere Rücknahme: ' + u);
  V.sensibelFeldSetzen('finance', 'accounts', false);
  const k = docxText(V, 'finance', 'accounts');
  assert.ok(k.includes('Girokonto') && !k.includes(IBAN), 'Konten: ' + k);
});

test('[DOCX·Unterfelder·Rot-Beweis] mit dem alten Aufruf ohne Feldfreigabe fehlen Eingriff und Jahr', async () => {
  const V = await minimal(kernMit(DOCX_ALT, DOCX_NEU));
  V.sensibelFeldSetzen('health', 'operationsProcedures', false);
  const t = docxText(V, 'health', 'operationsProcedures');
  assert.ok(!ohneZufallsKennungen(t).includes('1987') && !t.includes('Blinddarm-Entfernung'), 'der alte Zustand streicht die Angaben: ' + t);
});
