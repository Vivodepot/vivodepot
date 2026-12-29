'use strict';
/* ════════════════════════════════════════════════════════════════════════
   build-code-listen.js (Paket 3) — generiert die Inhalts-Module der Code-Listen
   ────────────────────────────────────────────────────────────────────────
   Quelle der Wahrheit sind die JSON-Dateien unter code-listen/<systemId>.json.
   Seit 23.12.2026 schreibt dieses Skript daraus zwei Inhalts-Module (tools/inhalt-module/code-listen…, terminologie-begriffe…);
   der Produktbau setzt sie in den Platz AB_WERK_INHALT_QUELLEN. Im Kern steht zwischen den Markern
   CODE-LISTEN:BEGIN … CODE-LISTEN:END nichts mehr; der Leser dahinter meldet die Module an. Region und Leser stehen
   INNERHALB des Kern-Verschlusses (Script 2, direkt vor `@vd-kern-verschluss-ende`, U2-ADR-494); der Leser ruft
   codeListeAnmelden / registerTerminology bare. Der Pflicht-Wortlaut der Lizenzgeber steht in
   tools/lizenz-wortlaut-modul.json; der Bau setzt ihn in die Region LIZENZ-WORTLAUT ein.

   Update einer Liste: code-listen/<systemId>.json bearbeiten (oder neue Datei
   anlegen / alte löschen), dann `node tools/build-code-listen.js` — Module und HTML werden
   neu geschrieben. `--check` schreibt nichts, sondern meldet Drift (Exit 1) — für CI.

   Der VdCrypto-Block und der App-Block werden NICHT berührt; nur die Region
   zwischen den Markern wird ersetzt.
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const { modulText, modulPfad, modulStand } = require('./lib/inhalt-modul-text.js');

const REPO = path.join(__dirname, '..');
/* Umlenkbar (`--html <pfad>`, A60/29.07.2026) — die stehende Schreibregel verlangt, dass ein
   Prüfwerkzeug seinen Gegenstand als Argument nimmt. Ohne die Umlenkung liesse sich die
   Wächter-Probe zu diesem Check nur führen, indem man das Produkt verändert. Nulleingriff:
   ohne das Argument dieselbe Datei wie zuvor. */
const _iH = process.argv.indexOf('--html');
const HTML = _iH >= 0 && process.argv[_iH + 1]
  ? path.resolve(process.argv[_iH + 1]) : path.join(REPO, 'vivodepot.html');
const QUELLEN = path.join(REPO, 'code-listen');
const _iM = process.argv.indexOf('--module');
const MODUL_ORDNER = _iM >= 0 && process.argv[_iM + 1] ? path.resolve(process.argv[_iM + 1]) : path.join(__dirname, 'inhalt-module');
const BEGIN = '/* CODE-LISTEN:BEGIN — generierter Bereich (tools/build-code-listen.js); Quellen: code-listen/<systemId>.json */';
const END = '/* CODE-LISTEN:END */';
/* LIZENZ-WORTLAUT (27.09.2026): die Pflicht-Quellenangaben, die der Lizenzgeber IM weitergegebenen Exemplar
   verlangt (LOINC § 10, BfArM-Downloadbedingungen ICD-10-GM § 1 und ATC-GM § 1), stehen in einem eigenen Modul,
   byte-gleich aus code-listen/wortlaut/<datei>. Der Bau setzt sie ein (tools/lib/bibliotheken-einsetzen.js); die Quelldatei ist leer. Eine Liste mit `lizenzWortlaut` bettet in CODE-LISTEN
   nur den Verweis ein; ihr `lizenz`-Feld muss mit der Datei übereinstimmen, sonst bricht der Bau ab. Eine Liste
   ohne Daten trägt keine Hinweispflicht und bettet ihre Lizenzzeile nicht ein. */
const WORTLAUT = path.join(QUELLEN, 'wortlaut');
const { WORTLAUT_DATEI, WORTLAUT_LEER } = require('./lib/bibliotheken-einsetzen.js');
const WORTLAUT_MODUL = path.join(_iM >= 0 ? MODUL_ORDNER : __dirname, path.basename(WORTLAUT_DATEI));
// Der BEGIN-Marker ist ein einzeiliger Kommentar (tools/herkunftsort-pruefen.js paart Regionen zeilenweise), die Erläuterung folgt getrennt.
const W_BEGIN = '/* LIZENZ-WORTLAUT:BEGIN — DAUERHAFT; der Bau setzt den Wortlaut aus tools/lizenz-wortlaut-modul.json ein (tools/lib/bibliotheken-einsetzen.js); in der Quelldatei leer. */\n'
  + '/* Die Quellenangaben, die der Lizenzgeber im weitergegebenen Exemplar verlangt, byte-gleich aus code-listen/wortlaut/; ohne sie bricht der Bau ab\n'
  + '   (Probe tests/lizenz-wortlaut-im-kern.test.js). */';
const W_END = '/* LIZENZ-WORTLAUT:END */';

// Stabile Reihenfolge (sonst alphabetisch) — hält den Diff klein.
// snomedImpfstoff/snomedImplantat entfernt (U2-ADR-051): Impf-/Implantat-Codes kommen künftig
// als mitgereiste Template-Code-Listen (Reise-als-Daten), nicht als App-Stubs.
const REIHENFOLGE = ['atc', 'snomedAllergen', 'icd10', 'loinc', 'esco', 'xoev-rollencode', 'iso4217'];

function ladeQuellen() {
  const dateien = fs.readdirSync(QUELLEN).filter(f => f.endsWith('.json'));
  const listen = dateien.map(f => JSON.parse(fs.readFileSync(path.join(QUELLEN, f), 'utf8')));
  listen.sort((a, b) => {
    const ia = REIHENFOLGE.indexOf(a.systemId), ib = REIHENFOLGE.indexOf(b.systemId);
    if (ia !== ib) return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
    return a.systemId.localeCompare(b.systemId);
  });
  for (const l of listen) {
    if (!l.lizenzWortlaut) continue;
    const datei = path.join(WORTLAUT, l.lizenzWortlaut);
    const wortlaut = fs.readFileSync(datei, 'utf8');
    if (l.lizenz !== wortlaut) throw new Error(l.systemId + ': lizenz weicht vom Wortlaut in code-listen/wortlaut/' + l.lizenzWortlaut + ' ab.');
  }
  return listen;
}

function wortlautModul(listen) {
  const mit = listen.filter((l) => l.lizenzWortlaut);
  return JSON.stringify({ modulTyp: 'lizenzWortlaut', moduleVersion: 1,
    zweck: 'Die Quellenangaben, die Lizenzgeber im weitergegebenen Exemplar verlangen, byte-gleich aus code-listen/wortlaut/; erzeugt von tools/build-code-listen.js, nicht von Hand ändern.',
    fuer: mit.map((l) => l.systemId), texte: Object.fromEntries(mit.map((l) => [l.systemId, l.lizenz])) }, null, 1) + '\n';
}

/* Ein Eintrag des Moduls je Liste: genau die Felder, die codeListeAnmelden liest. `hinweis` und die Belege unter `alphabet` bleiben in der Quelle. */
function lizenzSprache(liste) {
  if (typeof liste.lizenzSprache !== 'string' || !/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(liste.lizenzSprache)) throw new Error('code-listen: ' + liste.systemId + ' zeigt einen Lizenzhinweis, nennt aber dessen Sprache nicht (lizenzSprache)');
  return liste.lizenzSprache;
}
function eintragFuer(liste) {
  const mitDaten = !!(liste.daten && liste.daten.length);
  return {
    systemId: liste.systemId, uri: liste.uri || '', version: liste.version || '', kuerzel: liste.kuerzel || liste.systemId,
    // teilliste (C2): Ausschnitt eines größeren Systems — vom Oberbegriff-Matching ausgenommen.
    ...(liste.teilliste ? { teilliste: true } : {}),
    // anzeigeNameEigen (26.09.2026, SNOMED GPS): die Anzeige ist eine eigene Bezeichnung, kein Begriff des Systems;
    // der unveränderte Begriff steht je Eintrag in quellBegriff und allein er geht als coding.display hinaus.
    ...(liste.anzeigeNameEigen ? { anzeigeNameEigen: true } : {}),
    // herkunftPflicht (06.10.2026, ICD-Anzeige): jeder angezeigte Text ist amtlich oder gekennzeichnet; die Belege (Nummer im
    // amtlichen Verzeichnis) bleiben in der JSON-Quelle unter `alphabet`, die App braucht nur die Texte.
    ...(liste.herkunftPflicht ? { herkunftPflicht: true } : {}),
    // codingVersion (28.09.2026): die Fassung, die als Coding.version hinausgeht (Basisprofil DE: Pflicht für ICD-10-GM und
    // ATC, die Jahreszahl). aliasUris: frühere System-URIs derselben Liste; sie werden an jedem Einlass und im Export auf
    // `uri` umgeschrieben (kanonischesCodeSystem im Kern).
    ...(liste.codingVersion ? { codingVersion: liste.codingVersion } : {}),
    ...(Array.isArray(liste.aliasUris) && liste.aliasUris.length ? { aliasUris: liste.aliasUris } : {}),
    // nestedByPrefix (29.12.2026): ein Code, der mit einem anderen Code der Liste beginnt, ist dessen Untercode; steht je Liste, der Kern kennt kein System.
    ...(liste.nestedByPrefix ? { nestedByPrefix: true } : {}),
    // lizenzSichtbar (04.10.2026): der Lizenzgeber verlangt den Hinweis SICHTBAR dort, wo das Produkt geholt wird; die
    // Einstellungen zeigen ihn (Abschnitt Anbieter), ohne dass der Kern ein System beim Namen nennt.
    // lizenzSprache (23.12.2026): die Sprache dieses Wortlauts, für das lang-Attribut des sichtbaren Hinweises; ohne sie bricht der Bau ab.
    ...(liste.lizenzWortlaut && liste.lizenzSichtbar ? { lizenzSichtbar: true, lizenzSprache: lizenzSprache(liste) } : {}),
    // hinweispflicht: false (U2-ADR-480, iso4217): der Lizenzgeber verlangt keinen Hinweis im weitergegebenen Exemplar; die
    // Quellenangabe steht in NOTICE.md/THIRD_PARTY_LICENSES, das Modul trägt dann keinen Satztext dafür.
    ...(liste.lizenzWortlaut ? { lizenzWortlaut: liste.systemId }
      : (mitDaten && liste.hinweispflicht !== false) ? { lizenz: liste.lizenz || '' } : {}),
    // official (U2-ADR-480): the official file of the list that the person loads: the format that reads it, the pin (date, size, SHA-256) and the texts.
    ...(liste.official ? { official: liste.official } : {}),
    daten: liste.daten || [],
  };
}

/* Die Region bleibt in der Quelle leer (nur dieser Hinweis). Der Leser steht hinter ihr, noch im Kern-Verschluss. */
function generiereRegion() {
  return '\n' + [
    '/* CODE-LISTEN (Paket 3) — öffentliche Daten, KEINE Krypto. In der Quelle leer: die Listen und die Begriffe fremder Code-Systeme stehen',
    '   in Inhalts-Modulen (tools/inhalt-module/), erzeugt aus code-listen/ (`node tools/build-code-listen.js`). */',
  ].join('\n') + '\n';
}
const LESER = Object.freeze([
  "for (const l of inhaltAusModul('code-listen', 'liste')) codeListeAnmelden(l.systemId, l);",
  "for (const b of inhaltAusModul('terminologie-begriffe', 'liste')) registerTerminology(b);",
]);
/* Jede Leserzeile steht genau einmal, hinter der Region und vor dem Ende des Kern-Verschlusses. */
function leserSteht(html) {
  const e = html.indexOf(END), v = html.indexOf('// @vd-kern-verschluss-ende');
  return LESER.every((z) => html.split(z).length === 2 && html.indexOf(z) > e && html.indexOf(z) < v);
}

/* TERMINOLOGIE-LITERALE (29.09.2026, v835): Begriffe fremder Code-Systeme und IPS-Sektionstitel, die der Export braucht,
   die aber weder Produkttext (Textsatz) noch eine Eingabeliste sind. Quelle code-listen/terminologie/<name>.json; je
   Datei ein Eintrag, den der Kern über registerTerminology aufnimmt. Felder mit `_` (Zweck, Herkunft) bleiben in der
   Quelle; die Herkunft steht im Modul unter `quellen`. */
function terminologie() {
  const dir = path.join(QUELLEN, 'terminologie');
  const eintraege = [], quellen = [];
  if (!fs.existsSync(dir)) return { eintraege, quellen };
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    const herkunft = [];
    const ohne = (o) => {
      const r = {};
      for (const [k, v] of Object.entries(o)) {
        if (k.startsWith('_')) { if (k === '_herkunft') herkunft.push(v); continue; }
        r[k] = (v && typeof v === 'object' && !Array.isArray(v)) ? ohne(v) : v;
      }
      return r;
    };
    eintraege.push(ohne(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))));
    quellen.push({ name: f.replace(/\.json$/, ''), herkunft: herkunft.join(' · ') });
  }
  return { eintraege, quellen };
}

function modulDateien() {
  const t = terminologie();
  return [
    [WORTLAUT_MODUL, wortlautModul(ladeQuellen())],
    [modulPfad(MODUL_ORDNER, 'code-listen'), modulText({ inhalt: 'code-listen', name: 'CODE_LISTEN', eintraege: ladeQuellen().map(eintragFuer) })],
    [modulPfad(MODUL_ORDNER, 'terminologie-begriffe'), modulText({ inhalt: 'terminologie-begriffe', name: 'TERMINOLOGY', eintraege: t.eintraege, quellen: t.quellen })],
  ];
}

function aktuelleRegion(html) {
  const b = html.indexOf(BEGIN);
  const e = html.indexOf(END);
  if (b < 0 || e < 0 || e < b) throw new Error('CODE-LISTEN:BEGIN/END-Marker nicht gefunden.');
  return { vor: html.slice(0, b + BEGIN.length), inhalt: html.slice(b + BEGIN.length, e), nach: html.slice(e) };
}

function wortlautRegion(html) {
  const b = html.indexOf(W_BEGIN);
  const e = html.indexOf(W_END);
  if (b < 0 || e < 0 || e < b) return null;
  return { vor: html.slice(0, b + W_BEGIN.length), inhalt: html.slice(b + W_BEGIN.length, e), nach: html.slice(e) };
}

function main() {
  const check = process.argv.includes('--check');
  let html = fs.readFileSync(HTML, 'utf8');
  const w = wortlautRegion(html);
  // Fehlen die Marker, ist das Drift wie jede andere Abweichung (--check meldet sie, Exit 1); schreiben lässt sich ohne Marker nicht.
  if (!w && !check) throw new Error('LIZENZ-WORTLAUT:BEGIN/END-Marker nicht gefunden.');
  const wNeu = '\n' + WORTLAUT_LEER + '\n';
  const wortlautDrift = !w || w.inhalt !== wNeu;
  if (wortlautDrift && !check) html = w.vor + wNeu + w.nach;
  const { vor, inhalt, nach } = aktuelleRegion(html);
  const neu = generiereRegion();
  if (!leserSteht(html)) {
    console.error('DRIFT: die Leserzeilen der Code-Listen stehen nicht genau einmal hinter der Region CODE-LISTEN im Kern-Verschluss.');
    return 1;
  }
  const modulDrift = modulDateien().filter(([p, text]) => modulStand(p) !== text);
  if (inhalt === neu && !wortlautDrift && !modulDrift.length) {
    console.log('Code-Listen aktuell (kein Drift). Systeme: ' + ladeQuellen().map(l => l.systemId).join(', '));
    return 0;
  }
  if (check) {
    console.error('DRIFT: Module oder Kern-Region weichen von code-listen/ ab. `node tools/build-code-listen.js` ausführen.');
    return 1;
  }
  for (const [p, text] of modulDrift) fs.writeFileSync(p, text);
  fs.writeFileSync(HTML, vor + (inhalt === neu ? inhalt : neu) + nach);
  console.log('Code-Listen neu geschrieben. Systeme: ' + ladeQuellen().map(l => l.systemId).join(', '));
  return 0;
}

process.exit(main());
