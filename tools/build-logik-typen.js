#!/usr/bin/env node
'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   build-logik-typen — die Datenlesen-Typen eines Logik-Moduls: eine Quelle,
   zwei Verbraucher
   ────────────────────────────────────────────────────────────────────────────
   DER ANLASS, gemessen am 06.09.2026 (U2-ADR-325):

     Kern    LOGIK_DATEN_TYPEN        6 Typen, darunter `listenfeldAlle`
     Lesen   LOGIK_DATEN_TYPEN_LESEN  5 Typen — `listenfeldAlle` fehlte

   `listenfeldAlle` entstand am 05.09.2026 im Kern (U2-ADR-287, Pro-Notar-
   Kanzleivertretung). Die Lese-App führte ihre eigene Aufzählung derselben
   Sache und zog nicht mit. Ein unbekannter Typ im `datenSchema` weist das
   GANZE Bundle ab — beide eingelassenen Pro-Templates (U2-ADR-287, U2-ADR-295)
   waren beim Empfänger damit nicht vorhanden, obwohl der Kern sie zeigt.

   Es war keine falsche Zeile, sondern eine zweite Liste. Darum ein Erzeuger und
   kein Wächter: dieselbe Antwort, die das Repo für die Bereiche schon gibt
   (`ein nicht öffentliches Werkzeug`) — eine Quelle, generierte Region zwischen
   Markern, `--check` im Gate.

   ── UND ER SCHREIBT NICHT BLIND AB ──────────────────────────────────────────
   Ein bloß kopierter Typname wäre SCHLIMMER als der alte Zustand. Heute weist
   die Lese-App ein Bundle mit unbekanntem Typ ab — laut und ganz. Stünde der
   Name in der Liste, ohne dass `_datenPrimitivLesenLesen` einen `case` dafür
   hat, nähme sie das Bundle an und ließe das Feld still leer
   (`default: return undefined`). Der Empfänger sähe ein Dokument mit Löchern
   und wüsste nicht, dass sie da sind.

   Darum prüft dieser Erzeuger BEIDES und schlägt fehl, wenn ein Typ des Kerns
   in der Lese-App keinen Lese-Fall hat. Ein siebter Typ im Kern macht das Gate
   rot, statt hier still zu fehlen — und die Meldung sagt, was zu bauen ist.

   ── ZWEITE REGION: DIE ZEILEN-HELFER (04.11.2026, P05) ─────────────────────
   Dieselbe Klasse an einer zweiten Stelle: die Lese-App führte Handkopien von
   `_zeileVerbinden` und `_zeilenFormatieren`. Der Kern lernte am 04.11.2026,
   in Schreiben an Dritte das Datum ganz zu nennen (`datumFormat: 'sprachregel'`)
   und eine fehlende Erreichbarkeit als Lücke (`spaltenLuecken`) — die Kopie
   nicht. Die Pro-Schreiben, die die Lese-App zeigt (`logikModulAbschnitteHTML`,
   Daten aus `datenSchemaLesenLesen`), hätten dort „01.12.26“ und eine leere
   Stelle getragen. Darum schreibt dieser Erzeuger auch diese Funktionen
   wörtlich aus dem Kern in die Region LOGIK-ZEILEN-HELFER, mit dem
   Datumshelfer `datumKurzAnzeige`, den sie ruft (die Formatstelle dahinter,
   `datumAnzeigen`/`_datumNachRegel`, spiegelt die Lese-App seit U2-ADR-484 selbst). Er schlägt fehl, wenn eine davon in der
   Lese-App außerhalb der Region noch einmal steht — eine zweite Definition
   gewönne still.

   Aufruf:
     node tools/build-logik-typen.js            → schreibt beide Regionen
     node tools/build-logik-typen.js --check    → schreibt nichts, meldet Drift (Exit 1)
     node tools/build-logik-typen.js --lese <pfad>
         Gegenstand als Argument (stehende Schreibregel für Prüfwerkzeuge):
         `--check` läuft dann gegen die genannte Kopie statt gegen die echte
         Auslieferungsdatei. Ohne das Argument derselbe volle Lauf.
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const KERN = path.join(REPO, 'vivodepot.html');
const LESE_ECHT = path.join(REPO, 'vivodepot-lesen.html');

const BEGIN = '/* LOGIK-DATEN-TYPEN:BEGIN — generierter Bereich (tools/build-logik-typen.js); Quelle: vivodepot.html LOGIK_DATEN_TYPEN */';
const ENDE = '/* LOGIK-DATEN-TYPEN:END */';

/* Die Quelle. Aus dem Quelltext gelesen und nicht aus einem Kommentar — dieselbe
   Regel wie in `build-bereiche.js`: was hier steht, muss im Kern stehen. */
function kernTypen(quelle) {
  const m = quelle.match(/const LOGIK_DATEN_TYPEN\s*=\s*Object\.freeze\(\[([^\]]*)\]\)/);
  if (!m) throw new Error('LOGIK_DATEN_TYPEN im Kern nicht gefunden — der Anker trägt nicht mehr.');
  const typen = m[1].split(',').map((t) => t.trim().replace(/^'|'$/g, '')).filter(Boolean);
  if (!typen.length) throw new Error('LOGIK_DATEN_TYPEN im Kern ist leer — das ist kein gültiger Stand.');
  return typen;
}

/* Welche Typen die Lese-App tatsächlich LESEN kann. Nicht die Liste, sondern die
   `case`-Zweige des Primitivs — die Liste ist die Behauptung, die Zweige sind die Sache. */
function leseFaelle(quelle) {
  const von = quelle.indexOf('function _datenPrimitivLesenLesen');
  if (von < 0) throw new Error('_datenPrimitivLesenLesen in der Lese-App nicht gefunden — der Anker trägt nicht mehr.');
  const bis = quelle.indexOf('\nfunction ', von + 1);
  const koerper = quelle.slice(von, bis < 0 ? quelle.length : bis);
  const faelle = [...koerper.matchAll(/case\s+'([A-Za-z]+)'\s*:/g)].map((m) => m[1]);
  if (!faelle.length) throw new Error('keine `case`-Zweige in _datenPrimitivLesenLesen gefunden.');
  return faelle;
}

/* DIE PRÜFUNG, für die es diesen Erzeuger überhaupt gibt. */
function deckungPruefen(typen, faelle) {
  const fehlend = typen.filter((t) => faelle.indexOf(t) < 0);
  if (fehlend.length) {
    throw new Error(
      'Der Kern kennt Datenlesen-Typen, für die die Lese-App keinen Fall hat: ' + fehlend.join(', ') + '.\n'
      + 'Diese Liste NICHT einfach nachziehen — ein Typname ohne `case` in `_datenPrimitivLesenLesen`\n'
      + 'lässt die Lese-App das Bundle ANNEHMEN und das Feld still leer lassen. Der Empfänger sähe\n'
      + 'ein Dokument mit Löchern und wüsste nicht, dass sie da sind.\n'
      + 'Zuerst den Lese-Fall bauen — samt Sensibel-Prüfung je Zeile, wo der Typ Zeilen liest —,\n'
      + 'dann diesen Erzeuger laufen lassen.');
  }
  return fehlend;
}

const ZBEGIN = '/* LOGIK-ZEILEN-HELFER:BEGIN */';
const ZENDE = '/* LOGIK-ZEILEN-HELFER:END */';
/* Die Funktionen, wörtlich aus dem Kern, in dieser Folge. Was sie selbst rufen, hat die Lese-App
   unter demselben Namen (`datumKurz`, `datumAnzeigen`, `_listenUnterfeldDef`,
   `_codeListeLabelLesen`, `_wertInZeileVorgesehen` mit der Kern-Signatur). */
const ZEILEN_HELFER = Object.freeze(['_zeileVerbinden', '_zeilenFormatieren', 'datumKurzAnzeige',
  // Die Sichtbarkeit einer Angabe (U2-ADR-102 §1); `feldEingetragen` und `feldNurMitWertUndLeer` hat die Lese-App selbst.
  'verborgenWennWertBelegt', '_feldKarte', '_wirksamerWert', 'feldSichtbar', '_feldSichtbarIntern', '_listeNachTor']);

/* Eine Funktion samt Körper: von `function NAME(` am Zeilenanfang bis zur ersten `}` am Zeilenanfang, oder die eine Zeile, in der sie endet. */
function kernFunktion(quelle, name) {
  const kopf = '\nfunction ' + name + '(';
  const a = quelle.indexOf(kopf);
  if (a < 0 || quelle.indexOf(kopf, a + 1) >= 0) {
    throw new Error('`function ' + name + '(` steht im Kern nicht genau einmal — der Anker trägt nicht mehr.');
  }
  const zeile = quelle.slice(a + 1, quelle.indexOf('\n', a + 1));
  if (/\{ .* \}$/.test(zeile)) return zeile;
  const b = quelle.indexOf('\n}\n', a);
  if (b < 0) throw new Error('Ende von `' + name + '` im Kern nicht gefunden.');
  return quelle.slice(a + 1, b + 2);
}

function zeilenRegion(kern) {
  return [
    ZBEGIN,
    '/* ERZEUGT aus dem Kern (tools/build-logik-typen.js), nicht von Hand pflegen. Eine Handkopie lief auseinander:',
    '   der Kern nannte in Schreiben an Dritte das Datum ganz und eine fehlende Angabe als Lücke, die Kopie nicht. */',
    ...ZEILEN_HELFER.map((n) => kernFunktion(kern, n)),
    ZENDE,
  ].join('\n');
}

/* Steht ein Helfer außerhalb der Region noch einmal, gewänne die spätere Definition still. */
function doppeltPruefen(lese) {
  const a = lese.indexOf(ZBEGIN), b = lese.indexOf(ZENDE);
  if (a < 0 || b < 0) throw new Error('LOGIK-ZEILEN-HELFER-Marker fehlen in der Lese-App.');
  const aussen = lese.slice(0, a) + lese.slice(b + ZENDE.length);
  const doppelt = ZEILEN_HELFER.filter((n) => aussen.indexOf('\nfunction ' + n + '(') >= 0);
  if (doppelt.length) {
    throw new Error('Die Lese-App definiert außerhalb der Region LOGIK-ZEILEN-HELFER noch einmal: ' + doppelt.join(', ') + '.\n'
      + 'Die Handkopie entfernen; die Region trägt die Fassung des Kerns.');
  }
}

function zeilenRegionErsetzen(quelle, neu) {
  const a = quelle.indexOf(ZBEGIN), b = quelle.indexOf(ZENDE);
  if (a < 0 || b < 0) throw new Error('LOGIK-ZEILEN-HELFER-Marker fehlen in der Lese-App.');
  return quelle.slice(0, a) + neu + quelle.slice(b + ZENDE.length);
}

function region(typen) {
  return [
    BEGIN,
    '/* ERZEUGT, nicht von Hand gepflegt. Die Liste ist die des Kerns — eine zweite, danebengepflegte',
    '   Aufzählung lief auseinander und tat es: `listenfeldAlle` (U2-ADR-287) fehlte hier einen Tag',
    '   lang, und ein unbekannter Typ im datenSchema weist das GANZE Bundle ab. Beide eingelassenen',
    '   Pro-Templates waren beim Empfänger damit nicht vorhanden.',
    '',
    '   DER ERZEUGER SCHREIBT NICHT BLIND AB: er prüft, dass die Lese-App zu jedem Typ des Kerns',
    '   einen `case`-Zweig in `_datenPrimitivLesenLesen` hat, und schlägt fehl, wenn einer fehlt.',
    '   Ein bloß abgeschriebener Name wäre schlimmer als der alte Zustand — die Lese-App nähme das',
    '   Bundle dann an und ließe das Feld still leer (`default: return undefined`). Der Empfänger',
    '   sähe ein Dokument mit Löchern und wüsste nicht, dass sie da sind. */',
    'const LOGIK_DATEN_TYPEN_LESEN = Object.freeze([' + typen.map((t) => "'" + t + "'").join(', ') + ']);',
    ENDE,
  ].join('\n');
}

function regionErsetzen(quelle, neu, datei) {
  const a = quelle.indexOf(BEGIN), b = quelle.indexOf(ENDE);
  if (a < 0 || b < 0) throw new Error('LOGIK-DATEN-TYPEN-Marker fehlen in ' + datei);
  return quelle.slice(0, a) + neu + quelle.slice(b + ENDE.length);
}

function lauf({ lesePfad = LESE_ECHT, check = false } = {}) {
  const kern = fs.readFileSync(KERN, 'utf8');
  const lese = fs.readFileSync(lesePfad, 'utf8');
  const typen = kernTypen(kern);
  deckungPruefen(typen, leseFaelle(lese));
  doppeltPruefen(lese);
  const neu = zeilenRegionErsetzen(regionErsetzen(lese, region(typen), path.basename(lesePfad)), zeilenRegion(kern));
  const drift = neu !== lese;
  if (drift && !check) fs.writeFileSync(lesePfad, neu, 'utf8');
  return { typen, drift, geschrieben: drift && !check };
}

function main() {
  const check = process.argv.includes('--check');
  const iL = process.argv.indexOf('--lese');
  const lesePfad = (iL >= 0 && process.argv[iL + 1]) ? path.resolve(process.argv[iL + 1]) : LESE_ECHT;
  let r;
  try {
    r = lauf({ lesePfad, check });
  } catch (e) {
    console.error('build-logik-typen: ' + (e && e.message ? e.message : e));
    process.exit(1);
  }
  if (check && r.drift) {
    console.error('build-logik-typen: ' + path.basename(lesePfad) + ' weicht vom Kern ab. '
      + 'Beheben mit: node tools/build-logik-typen.js');
    process.exit(1);
  }
  console.log('build-logik-typen: ' + r.typen.length + ' Typen (' + r.typen.join(', ') + ') — '
    + ZEILEN_HELFER.length + ' Zeilen-Helfer — ' + (r.geschrieben ? 'geschrieben.' : 'nichts zu tun.'));
}

if (require.main === module) main();
module.exports = { lauf, kernTypen, leseFaelle, deckungPruefen, region, regionErsetzen, BEGIN, ENDE, KERN, LESE_ECHT,
  ZEILEN_HELFER, ZBEGIN, ZENDE, kernFunktion, zeilenRegion, doppeltPruefen };
