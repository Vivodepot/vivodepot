'use strict';
/* ═════════════════════════════════════════════════════════════════
   FIM-Werte als Code (Befund FIM-WERT-SPRACHABHAENGIG, 07.11.2026)
   ─────────────────────────────────────────────────────────────────
   Ein FIM-Bezug auf ein Auswahlfeld schreibt den Code der Liste, nie die Beschriftung (die hängt an der Sprache der Oberfläche).
   Die Abbildung steht als Daten in bereiche/bezuege.json (`codes`, `wertart`), die Listen in bereiche/fim-codelisten.json.
   Drei Prüfungen:
   - [Liste]   jeder Code einer Zeile steht in ihrer Liste; jede Liste nennt Fundstelle, Prüfsumme und Lizenzweg.
   - [Option]  jeder Schlüssel in `codes`/`wahr` ist ein Optionswert des Depot-Feldes (kein Tippfehler, der still entfällt).
   - [Wächter] ein FIM-Bezug auf ein Feld mit Optionen oder auf eine Liste hat `codes` oder `wertart` — die ganze Fehlerklasse.
   ROT-BEWEISE: ein erfundener Code, ein falscher Optionswert und eine Auswahl-Zeile ohne Code-Weg werden gefunden.
   ═════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const { vorlagenOrdnerAufloesen } = require('../tools/lib/vorlage-aufloesen.js');
const lesen = (p) => JSON.parse(fs.readFileSync(path.join(REPO, p), 'utf8'));
const TABELLE = require('../tools/lib/feldkatalog-voll.js').bezuegeVoll();   // volle Bezüge (18.12.2026)
const LISTEN = lesen('bereiche/fim-codelisten.json');
const KATALOG = require('../tools/lib/feldkatalog-voll.js').feldkatalogVoll();   // voller Katalog (18.12.2026)
const kopie = (o) => JSON.parse(JSON.stringify(o));
const FIM = (t) => t.zeilen.filter((z) => z.datensatz === 'fim-baukasten');

// Felddefinition zu einer Kennung „bereich.feld“ oder „bereich.liste/unterfeld“, aus der Bereichsvorlage des Feldkatalogs.
// Die Vorlage wird über Bereich und Feld gefunden: der öffentliche Katalog nennt sie nicht (22.12.2026).
const ORDNER = vorlagenOrdnerAufloesen(REPO, path.join(REPO, 'tools', 'bereich-templates')); // zuschnitt-privat: öffentlich liest die Probe die erfundenen Gegenstücke
const VORLAGEN = (ORDNER ? fs.readdirSync(ORDNER) : []).filter((n) => n.endsWith('.json')).sort((a, b) => a.length - b.length)   // das Grundstück vor seiner Fassung
  .map((n) => JSON.parse(fs.readFileSync(path.join(ORDNER, n), 'utf8')));
function feldDef(kennung) {
  const k = KATALOG.felder.find((f) => f.kennung === kennung);
  if (!k) return null;
  // Über die Vorlagen-Auflösung: im öffentlichen Stand treten die erfundenen Gegenstücke der Bereichsvorlagen ein.
  const [feldId, unterId] = kennung.slice(kennung.indexOf('.') + 1).split('/');
  let def = null;
  const such = (o) => {
    if (def || !o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(such); return; }
    if (o.id === feldId && o.typ) { def = o; return; }
    Object.values(o).forEach(such);
  };
  for (const v of VORLAGEN) such((v.bereiche || {})[k.bereich]);
  if (def && unterId) def = (def.unterFelder || []).find((u) => u.id === unterId) || null;
  return def;
}
const braucheCodeWeg = (def) => !!def && (Array.isArray(def.optionen) || def.typ === 'liste');

function listenBefunde(tabelle, listen) {
  const b = [];
  const nachUri = new Map(listen.listen.map((l) => [l.uri, l]));
  for (const l of listen.listen) {
    if (!/^https:\/\//.test(l.fundstelle || '')) b.push(l.uri + ': Fundstelle fehlt');
    if (!/^[0-9a-f]{64}$/.test(l.sha256 || '')) b.push(l.uri + ': sha256 fehlt');
    if (!l.lizenz || !l.lizenz.weg || !('inQuelle' in l.lizenz)) b.push(l.uri + ': Lizenzangabe aus der Quelle fehlt');
    for (const [c, f] of Object.entries(l.codes || {})) if (!f) b.push(l.uri + ' ' + c + ': Fundstelle des Codes fehlt');
  }
  for (const z of FIM(tabelle)) {
    const ort = z.kennung + ' ' + z.ziel;
    const codes = [...Object.values(z.codes || {}), ...(z.code !== undefined ? [z.code] : [])];
    if (!codes.length) continue;
    const l = nachUri.get(z.codeliste);
    if (!l) { b.push(ort + ': Liste ' + z.codeliste + ' fehlt in bereiche/fim-codelisten.json'); continue; }
    for (const c of codes) if (!Object.prototype.hasOwnProperty.call(l.codes, c)) b.push(ort + ': Code ' + c + ' steht nicht in ' + z.codeliste);
  }
  return b;
}

function optionsBefunde(tabelle) {
  const b = [];
  for (const z of FIM(tabelle)) {
    const def = feldDef(z.kennung);
    const werte = new Set(((def && def.optionen) || []).map((o) => String(o.wert)));
    for (const v of [...Object.keys(z.codes || {}), ...(z.wahr || [])]) {
      if (!werte.has(v)) b.push(z.kennung + ' ' + z.ziel + ': „' + v + '“ ist kein Optionswert des Feldes');
    }
  }
  return b;
}

function waechterBefunde(tabelle) {
  return FIM(tabelle).filter((z) => braucheCodeWeg(feldDef(z.kennung)) && !z.codes && !z.wertart)
    .map((z) => z.kennung + ' ' + z.ziel);
}

test('[FIM-Codes·Liste] jeder Code steht in seiner Liste; jede Liste nennt Fundstelle, Prüfsumme und Lizenzweg', () => {
  assert.ok(FIM(TABELLE).some((z) => z.codes), 'Vorbedingung: es gibt Zeilen mit Code-Weg');
  assert.deepEqual(listenBefunde(TABELLE, LISTEN), []);
});

test('[FIM-Codes·Option] jeder abgebildete Wert ist ein Optionswert des Depot-Feldes', () => {
  assert.deepEqual(optionsBefunde(TABELLE), []);
});

test('[FIM-Codes·Wächter] ein FIM-Bezug auf eine Auswahl oder Liste hat einen Code-Weg (codes oder wertart)', () => {
  assert.ok(FIM(TABELLE).filter((z) => braucheCodeWeg(feldDef(z.kennung))).length >= 5, 'Ausbeute: der Wächter sieht Auswahl-Bezüge');
  assert.deepEqual(waechterBefunde(TABELLE), [], 'eine Beschriftung wäre sprachabhängig; Code-Weg in bereiche/bezuege.json eintragen');
});

test('[FIM-Codes·Rot-Beweis] erfundener Code, falscher Optionswert und Auswahl ohne Code-Weg werden gefunden', () => {
  const t1 = kopie(TABELLE);
  FIM(t1).find((z) => z.codes).codes.ledig = 'ZZ';
  const t1z = FIM(t1).find((z) => z.codes && z.codes.ledig === 'ZZ');
  assert.ok(listenBefunde(t1, LISTEN).some((b) => b.includes('Code ZZ')), 'erfundener Code ' + (t1z && t1z.ziel));

  const t2 = kopie(TABELLE);
  FIM(t2).find((z) => z.codes).codes.gibtEsNicht = 'VH';
  assert.ok(optionsBefunde(t2).some((b) => b.includes('gibtEsNicht')));

  const t3 = kopie(TABELLE);
  const z3 = FIM(t3).find((z) => z.codes);
  delete z3.codes; delete z3.codeliste;
  assert.deepEqual(waechterBefunde(t3), [z3.kennung + ' ' + z3.ziel]);
});
