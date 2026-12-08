'use strict';
/* ═════════════════════════════════════════════════════════════════
   vorlagen-hinweis-schreiben.js — erzeugt die Region VORLAGEN-HINWEIS in Kern, Lese-App und Studio aus der einen Quelle
   ─────────────────────────────────────────────────────────────────
   U2-ADR-514 Nr. 2 und 6: Vivodepots eigene Vorlagen stehen ab der Umstellungsfassung unter dem kurzen Hinweis
   LicenseRef-Vivodepot-Vorlagen. Sein Wortlaut steht in der Datei selbst, die nichts nachlädt; der Dateikopf verweist auf
   diese Region. Quelle: tools/vorlagen-hinweis.json. Die Region ist dauerhaft (tools/geruest-waechter-grundlinie.json).
   Die Umstellungsfassung steht nur dort (Feld `fassung`): der Wortlaut trägt `{fassung}`, und das Werkzeug schreibt sie auch in die
   Lizenztexte (TEXTE: „Fassung v1.0.N“ und „version v1.0.N“), in die Textsätze mit dem Lizenzhinweis der Herkunft (Quelle und
   abgeleitete Module) und in den Dateikopf jedes Trägers (nur der Kopf bis zum ersten „-->“). Ein anderer Stichtag ist damit eine
   Änderung an einer Stelle (Befund „Fassungsnummer von Hand“, 30.11.2026).
     node tools/vorlagen-hinweis-schreiben.js            schreibt
     node tools/vorlagen-hinweis-schreiben.js --check    prüft, schreibt nichts; Exit 1 bei Abweichung
     --depot <pfad>                                      Wurzel der Träger (Standard: das Repo)
     --quelle <pfad>                                     andere Quelle (Standard: tools/vorlagen-hinweis.json; für die Probe)
   Probe: tests/vorlagen-hinweis.test.js
   ═════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const { wurzelKopfzeileZuruecksetzen } = require('./lib/wurzel-kopfzeile.js');

const REPO = path.join(__dirname, '..');
const QUELLE = path.join(__dirname, 'vorlagen-hinweis.json');
const BEGIN = '/* VORLAGEN-HINWEIS:BEGIN — DAUERHAFT, ERZEUGT aus tools/vorlagen-hinweis.json (node tools/vorlagen-hinweis-schreiben.js), nicht von Hand ändern. */';
const END = '/* VORLAGEN-HINWEIS:END */';
// Träger und Anker: die Region steht direkt nach dem Ende des Ankers.
const TRAEGER = Object.freeze([
  { datei: 'vivodepot.html', anker: '/* LIZENZ-WORTLAUT:END */' },
  { datei: 'vivodepot-lesen.html', anker: '/* HERKUNFTSORT-ANGABEN:END */' },
  // Das Studio trägt Bereichs- und Feldbeschriftungen aus den Bereichsdefinitionen (Regionen BEREICHE, FELDKATALOG): dieselben Vorlagentexte,
  // also derselbe Hinweis (Wort der Gegenlesung 04.11.2026).
  { datei: 'vivodepot-studio.html', anker: '/* FELDKATALOG:END */' },
]);
// Lizenztexte, die die Umstellungsfassung nennen; jede Nennung „Fassung v1.0.N“ / „version v1.0.N“ kommt aus der Quelle.
const TEXTE = Object.freeze(['LICENSING.md', 'NOTICE.md', 'SOVEREIGNTY.md', 'publiccode.yml',
  // strings:herkunftLizenzhinweis: die Quellen (DE-Modul, EN-Vollabdeckung) und die daraus erzeugten Module tragen dieselbe Nennung.
  'tools/textsatz-de-modul.json', path.posix.join('tools', 'textsatz-de-pro-modul.json'), path.posix.join('tools', 'textsatz-en-vollabdeckung-daten.js'),   // zuschnitt-privat: Pro-Modul und Vollabdeckung bleiben drinnen
  'tools/textsatz-en-modul.json', path.posix.join('tools', 'textsatz-en-pro-modul.json')]);   // zuschnitt-privat: das Pro-Modul bleibt drinnen
// Die Pro-Module und die englische Vollabdeckung gehen nicht hinaus; fehlt eine davon, entfällt sie (öffentlicher Stand).
const NUR_DRINNEN = Object.freeze(TEXTE.filter((d) => /-pro-modul\.json$|-vollabdeckung-daten\.js$/.test(d)));
const FASSUNG_IM_TEXT = /\b(Fassung|version) v1\.0\.\d+\b/g;
function fassungEinsetzen(text, fassung) {
  return text.replace(FASSUNG_IM_TEXT, (_, wort) => wort + ' ' + fassung);
}

// Der Dateikopf eines Trägers (bis zum ersten „-->“) nennt die Umstellungsfassung ebenfalls; nur dort wird sie eingesetzt.
// Ausgenommen ist die öffentliche Kopfzeile der Wurzeldatei (tools/lib/wurzel-kopfzeile.js): sie nennt die Fassung des
// veröffentlichten Stands, nicht die Umstellungsfassung, und bleibt, wie der Zuschnitt sie geschrieben hat.
const istStandZeile = (zeile) => wurzelKopfzeileZuruecksetzen(zeile) !== zeile;
function kopfFassungEinsetzen(text, fassung) {
  const e = text.indexOf('-->');
  if (e < 0) throw new Error('vorlagen-hinweis: Träger ohne Dateikopf');
  return text.slice(0, e).split('\n').map((z) => (istStandZeile(z) ? z : fassungEinsetzen(z, fassung))).join('\n') + text.slice(e);
}
function kopfNennungen(text) {
  const e = text.indexOf('-->');
  return text.slice(0, e < 0 ? 0 : e).split('\n').filter((z) => !istStandZeile(z))
    .reduce((n, z) => n + (z.match(FASSUNG_IM_TEXT) || []).length, 0);
}

/* Die Formen des Hinweises (07.12.2026, Entscheid Lizenz für Übersetzungen und Bearbeitungen von Vorlagen): gesamt (Rechteinhaberin
   Vivodepot GmbH), einzeln (Vorlage einer anderen Herausgeberin, {rechteinhaber}) und beitrag (Übersetzung oder Bearbeitung einer
   Vorlage von Vivodepot, „© Vivodepot GmbH und Beitragende“). Jede Form trägt de und en. */
const FORMEN = Object.freeze(['gesamt', 'einzeln', 'beitrag']);

function quelleLesen(datei = QUELLE) {
  const q = JSON.parse(fs.readFileSync(datei, 'utf8'));
  if (!/^v1\.0\.\d+$/.test(q.fassung || '')) throw new Error('vorlagen-hinweis: fassung fehlt oder hat nicht die Form v1.0.N');
  for (const teil of FORMEN) {
    for (const s of ['de', 'en']) {
      if (q[teil] && typeof q[teil][s] === 'string') {
        if (/v1\.0\.\d/.test(q[teil][s])) throw new Error('vorlagen-hinweis: ' + teil + '.' + s + ' nennt eine Fassung selbst; dort steht {fassung}');
        q[teil][s] = q[teil][s].split('{fassung}').join(q.fassung);
      }
    }
  }
  for (const teil of FORMEN) {
    for (const s of ['de', 'en']) {
      if (typeof (q[teil] && q[teil][s]) !== 'string' || !q[teil][s]) throw new Error('vorlagen-hinweis: ' + teil + '.' + s + ' fehlt');
    }
  }
  if (q.kennung !== 'LicenseRef-Vivodepot-Vorlagen') throw new Error('vorlagen-hinweis: falsche Kennung ' + q.kennung);
  return q;
}

function blockErzeugen(q) {
  const f = (o) => 'Object.freeze({ de: ' + JSON.stringify(o.de) + ', en: ' + JSON.stringify(o.en) + ' })';
  return BEGIN + '\n'
    + '/* Der Hinweis LicenseRef-Vivodepot-Vorlagen in drei Formen: gesamt (Rechteinhaberin Vivodepot GmbH), einzeln (an der Vorlage\n'
    + '   einer anderen Herausgeberin, {rechteinhaber} = deren Name) und beitrag (Übersetzung oder Bearbeitung einer Vorlage von\n'
    + '   Vivodepot, © Vivodepot GmbH und Beitragende). Probe tests/vorlagen-hinweis.test.js. */\n'
    + 'const VORLAGEN_HINWEIS = Object.freeze({ kennung: ' + JSON.stringify(q.kennung) + ', fassung: ' + JSON.stringify(q.fassung)
    + FORMEN.map((teil) => ', ' + teil + ': ' + f(q[teil])).join('') + ' });\n'
    + END;
}

function blockFinden(text) {
  const a = text.indexOf(BEGIN);
  if (a < 0) return null;
  const e = text.indexOf(END, a);
  if (e < 0) throw new Error('vorlagen-hinweis: BEGIN ohne END');
  return { a, e: e + END.length, text: text.slice(a, e + END.length) };
}

function einsetzen(text, block, anker) {
  const b = blockFinden(text);
  if (b) return text.slice(0, b.a) + block + text.slice(b.e);
  const i = text.indexOf(anker);
  if (i < 0 || text.indexOf(anker, i + 1) >= 0) throw new Error('vorlagen-hinweis: Anker nicht genau einmal gefunden: ' + anker);
  const nach = i + anker.length;
  return text.slice(0, nach) + '\n' + block + text.slice(nach);
}

function main(argv) {
  const pruefen = argv.includes('--check');
  const i = argv.indexOf('--depot');
  const depot = i >= 0 ? path.resolve(argv[i + 1]) : REPO;
  const j = argv.indexOf('--quelle');
  const q = quelleLesen(j >= 0 ? path.resolve(argv[j + 1]) : QUELLE);
  const block = blockErzeugen(q);
  let abweichung = 0;
  for (const t of TRAEGER) {
    const pfad = path.join(depot, t.datei);
    const text = fs.readFileSync(pfad, 'utf8');
    if (!kopfNennungen(text)) throw new Error('vorlagen-hinweis: ' + t.datei + ' nennt die Umstellungsfassung im Kopf nicht');
    const b = blockFinden(text);
    const neu = einsetzen(kopfFassungEinsetzen(text, q.fassung), block, t.anker);
    if (neu === text) { process.stdout.write('[vorlagen-hinweis] ' + t.datei + ': gleich\n'); continue; }
    abweichung += 1;
    if (pruefen) { process.stdout.write('[vorlagen-hinweis] ' + t.datei + ': ' + (b ? 'ABWEICHUNG' : 'Region FEHLT') + ' — node tools/vorlagen-hinweis-schreiben.js\n'); continue; }
    fs.writeFileSync(pfad, neu, 'utf8');
    process.stdout.write('[vorlagen-hinweis] ' + t.datei + ': ' + (b ? 'erneuert' : 'eingesetzt') + '\n');
  }
  for (const datei of TEXTE) {
    const pfad = path.join(depot, datei);
    if (NUR_DRINNEN.includes(datei) && !fs.existsSync(pfad)) { process.stdout.write('[vorlagen-hinweis] ' + datei + ': fehlt in diesem Stand, entfällt\n'); continue; }
    const text = fs.readFileSync(pfad, 'utf8');
    const neu = fassungEinsetzen(text, q.fassung);
    const anzahl = (text.match(FASSUNG_IM_TEXT) || []).length;
    if (!anzahl) throw new Error('vorlagen-hinweis: ' + datei + ' nennt die Umstellungsfassung nicht');
    if (neu === text) { process.stdout.write('[vorlagen-hinweis] ' + datei + ': Fassung gleich (' + anzahl + ')\n'); continue; }
    abweichung += 1;
    if (pruefen) { process.stdout.write('[vorlagen-hinweis] ' + datei + ': FASSUNG WEICHT AB — node tools/vorlagen-hinweis-schreiben.js\n'); continue; }
    fs.writeFileSync(pfad, neu, 'utf8');
    process.stdout.write('[vorlagen-hinweis] ' + datei + ': Fassung ' + q.fassung + ' eingesetzt (' + anzahl + ')\n');
  }
  return pruefen && abweichung ? 1 : 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { FORMEN, TRAEGER, TEXTE, NUR_DRINNEN, fassungEinsetzen, kopfFassungEinsetzen, kopfNennungen, BEGIN, END, quelleLesen, blockErzeugen, blockFinden, einsetzen, main };
