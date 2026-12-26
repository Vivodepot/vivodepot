'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   originale-summe.js — die Summe der Originalsätze je Basissprache, für das Werkzeug der Prüfstelle
   (U2-ADR-441 §4, 28.09.2026)
   ────────────────────────────────────────────────────────────────────────────
   Ein Sprachmodul einer Prüfstelle trägt `originaleSumme: { kern: { de, en } }`: je Basissprache die Prüfsumme der
   Zusicherungssätze, die die Stelle vor sich hatte. Seit U2-ADR-428 trägt ein Produkt nur seine Basissprache; der Kern
   (`_originaleSummeKern` in vivodepot.html) prüft darum gegen die Summe SEINER Sprache. Dieses Modul rechnet dieselbe
   Summe außerhalb des Kerns, aus genau den zwei Sprachmoduldateien eines genannten Stands (`git show <stand>:…`),
   damit die Stelle nicht gegen den Arbeitsbaum rechnet. Gleichheit mit dem Kern hält
   eine Probe der Suite je Sprache.

   DIE FORM MUSS DIE DES KERNS SEIN: kanonisches JSON { sprache, saetze: [{ k, text }] }, Schlüssel sortiert, fehlender
   Satz als null, SHA-256 hex. Ändert sich eine Seite, fällt die Gleichheitsprobe.

   DIE LESE-APP (12.10.2026): eine Anwendung verlangt die Summe für jede Sprache, die sie eingebaut führt. Die Lese-App
   führt Deutsch und Englisch und verlangt `originaleSumme.lesen.de` und `.en` (`_originaleSummeLesen` in
   vivodepot-lesen.html). Ihre Form trägt die Anwendung in den gerechneten Bytes: { app: 'lesen', sprache, saetze }. Eine
   Summe des Kerns trifft dort nie. Die Sätze stehen seit 23.12.2026 in den Ab-Werk-Textsätzen der Lese-App, erkannt
   an der eigenen Signatur (modulTyp `textsatz-lese-app`), nicht an einem festen Dateinamen; die Schlüssel im erzeugten Bereich
   ZUSICHERUNGS-SCHLUESSEL. Gelesen wird aus den Dateien des genannten Stands, ohne die Anwendung zu starten. Trägt der Stand für
   eine Sprache keinen Lese-Satz, nennt das Ergebnis für sie keine Summe (fail closed wie die Anwendung: ohne Original trifft keine
   Bescheinigung).
   ════════════════════════════════════════════════════════════════════════════ */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { ohneGitUmgebung } = require('./ohne-git-umgebung.js');

const SPRACHMODULE = Object.freeze({ de: 'tools/textsatz-de-modul.json', en: 'tools/textsatz-en-modul.json' });

function kanonischJSON(x) {
  if (Array.isArray(x)) return '[' + x.map(kanonischJSON).join(',') + ']';
  if (x && typeof x === 'object') {
    return '{' + Object.keys(x).sort().map((k) => JSON.stringify(k) + ':' + kanonischJSON(x[k])).join(',') + '}';
  }
  return JSON.stringify(x === undefined ? null : x);
}

// Die Zusicherungs-Schlüssel aus dem generierten Bereich des Kerns.
function zusicherungsSchluessel(kernText) {
  const a = kernText.indexOf('/* ZUSICHERUNGS-SCHLUESSEL-KERN:BEGIN');
  const e = kernText.indexOf('/* ZUSICHERUNGS-SCHLUESSEL-KERN:END */');
  if (a < 0 || e < a) throw new Error('originale-summe: Bereich ZUSICHERUNGS-SCHLUESSEL-KERN im Kern nicht gefunden');
  const schluessel = [...kernText.slice(a, e).matchAll(/^\s*'([^']+)',?\s*$/gm)].map((m) => m[1]);
  // In der Quelle steht der Bereich leer (23.12.2026): Eine Summe über nichts träfe keinen Satz. Zu lesen ist der gefüllte Kern.
  if (!schluessel.length) throw new Error('originale-summe: der Bereich ZUSICHERUNGS-SCHLUESSEL-KERN nennt keinen Schlüssel');
  return schluessel;
}

function summe(texte, sprache, schluessel) {
  const saetze = [...schluessel].sort().map((k) => {
    const kennung = 'strings:' + k + '.text';
    return { k, text: texte[kennung] === undefined ? null : texte[kennung] };
  });
  return crypto.createHash('sha256').update(kanonischJSON({ sprache, saetze }), 'utf8').digest('hex');
}

/* ── Lese-App ─────────────────────────────────────────────────────────────── */
const LESE_APP = 'vivodepot-lesen.html';
const LESE_SPRACHEN = Object.freeze(['de', 'en']);
const LESE_MODULTYP = 'textsatz-lese-app';
// Wo ein Stand Ab-Werk-Module trägt (der Ordner, aus dem die Rezepte sie legen); welches Modul ein Lese-Satz ist, sagt seine Signatur.
const MODUL_ORDNER = 'tools';
const MODUL_DATEI = /\.json$/;

// Die Zusicherungs-Schlüssel aus dem erzeugten Bereich der Lese-App.
function zusicherungsSchluesselLesen(leseText) {
  const a = leseText.indexOf('/* ZUSICHERUNGS-SCHLUESSEL:BEGIN');
  const e = leseText.indexOf('/* ZUSICHERUNGS-SCHLUESSEL:END */');
  if (a < 0 || e < a) throw new Error('originale-summe: Bereich ZUSICHERUNGS-SCHLUESSEL in der Lese-App nicht gefunden');
  const schluessel = [...leseText.slice(a, e).matchAll(/^\s*'([^']+)',?\s*$/gm)].map((m) => m[1]);
  if (!schluessel.length) throw new Error('originale-summe: der Bereich ZUSICHERUNGS-SCHLUESSEL der Lese-App nennt keinen Schlüssel');
  return schluessel;
}
// Der Ab-Werk-Satz der Lese-App in einer Sprache: die Texte des Lese-Moduls, bloße Schlüssel. `modulText`: der Inhalt der
// Moduldatei (JSON-Text). Trägt das Modul eine andere Sprache oder keine Texte, wirft es, statt etwas zu raten.
function satztabelleLesen(modulText, sprache) {
  if (!LESE_SPRACHEN.includes(sprache)) throw new Error('originale-summe: die Lese-App führt die Sprache ' + sprache + ' nicht ab Werk');
  const m = typeof modulText === 'string' ? JSON.parse(modulText) : modulText;
  // Die Ab-Werk-Sätze der Lese-App tragen die Signatur `textsatz-lese-app`; die der Haupt-App bleiben `textsatz`.
  if (!m || m.modulTyp !== LESE_MODULTYP || m.sprache !== sprache || !m.texte || typeof m.texte !== 'object') {
    throw new Error('originale-summe: kein Lese-Textsatz der Sprache ' + sprache);
  }
  const t = {};
  for (const [k, w] of Object.entries(m.texte)) { const f = /^strings:([A-Za-z0-9_]+)\.text$/.exec(k); t[f ? f[1] : k] = w; }
  return t;
}
function summeLesen(texte, sprache, schluessel) {
  const saetze = [...schluessel].sort().map((k) => ({ k, text: typeof texte[k] === 'string' ? texte[k] : null }));
  return crypto.createHash('sha256').update(kanonischJSON({ app: 'lesen', sprache, saetze }), 'utf8').digest('hex');
}

// { kern: { de, en }, lesen: { de, en } } aus einer Lesefunktion `zeige(pfad) → Text`.
function _summenAus(zeige, liste) {
  const schluessel = zusicherungsSchluessel(require('./ab-werk-listen.js').gefuelltAus(zeige, 'vivodepot.html'));
  const kern = {};
  for (const [sprache, pfad] of Object.entries(SPRACHMODULE)) {
    const m = JSON.parse(zeige(pfad));
    if (m.sprache !== sprache) throw new Error('originale-summe: ' + pfad + ' trägt sprache ' + m.sprache);
    kern[sprache] = summe(m.texte || {}, sprache, schluessel);
  }
  const leseText = require('./ab-werk-listen.js').gefuelltAus(zeige, LESE_APP);
  const leseSchluessel = zusicherungsSchluesselLesen(leseText);
  const lesen = {};
  const saetze = leseSaetzeAus(liste, zeige);
  for (const sprache of LESE_SPRACHEN) if (saetze[sprache]) lesen[sprache] = summeLesen(satztabelleLesen(saetze[sprache], sprache), sprache, leseSchluessel);
  return { kern, lesen };
}
// Die Ab-Werk-Lese-Sätze eines Stands, je Sprache: jede JSON-Datei des Modulordners mit Signatur `textsatz-lese-app`. `liste()`
// nennt die Pfade des Ordners, `zeige(pfad)` ihren Text. Zwei Sätze derselben Sprache: Fehler, statt einen zu wählen.
function leseSaetzeAus(liste, zeige) {
  const je = {};
  for (const pfad of liste().filter((p) => MODUL_DATEI.test(p)).sort()) {
    let m; try { m = JSON.parse(zeige(pfad)); } catch (_) { continue; }
    if (!m || m.modulTyp !== LESE_MODULTYP || !LESE_SPRACHEN.includes(m.sprache)) continue;
    if (je[m.sprache]) throw new Error('originale-summe: zwei Lese-Textsätze der Sprache ' + m.sprache + ' im Stand');
    je[m.sprache] = m;
  }
  return je;
}
// { stand, kern: { de, en }, lesen: { de, en } } — alles aus dem genannten Stand, nicht aus dem Arbeitsbaum.
function originaleSummenFuerStand(repo, stand) {
  const git = (args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', env: ohneGitUmgebung(), maxBuffer: 64 * 1024 * 1024 });
  const zeige = (pfad) => git(['show', stand + ':' + pfad]);
  const liste = () => git(['ls-tree', '--name-only', stand, MODUL_ORDNER + '/']).split('\n').filter(Boolean);
  return Object.assign({ stand }, _summenAus(zeige, liste));
}
// Dieselben Summen aus den Dateien eines Baums: für den Beleg im Repository und seine Probe.
function originaleSummenAusBaum(repo) {
  const ordner = path.join(repo, MODUL_ORDNER);
  const liste = () => (fs.existsSync(ordner) ? fs.readdirSync(ordner).map((n) => MODUL_ORDNER + '/' + n) : []);
  return _summenAus((pfad) => fs.readFileSync(path.join(repo, pfad), 'utf8'), liste);
}

module.exports = {
  SPRACHMODULE, LESE_APP, LESE_SPRACHEN, LESE_MODULTYP, leseSaetzeAus, kanonischJSON, zusicherungsSchluessel, summe,
  zusicherungsSchluesselLesen, satztabelleLesen, summeLesen, originaleSummenFuerStand, originaleSummenAusBaum,
};
