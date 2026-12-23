'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════
   lese-fertigen.js — die allgemeine Lese-App geht mit ihren Modulen hinaus, nicht als leeres Gerüst
   ───────────────────────────────────────────────────────────────────────────────────────────────
   In vivodepot-lesen.html stehen die Ab-Werk-Plätze leer (AB_WERK_REGIONEN mit `dateien` vivodepot-lesen.html, zum Beispiel die
   Fragen der Hilfe, die Feld-Umzüge und die bekannten Bereiche). Dieser Schritt setzt die Module aus dem Rezept der Lese-App ein
   (Plätze über leseTextErzeugen, wie der Produktbau) und rechnet die CSP nach. Nachbild: tools/lib/studio-fertigen.js. Benutzt
   von der Auslieferung des Registers, vom Release-Halt, vom Bau des Abnahme-Ordners und von den Proben.

   Das Rezept ist eine JSON-Datei `lese-<name>.json` im Modulordner, erkannt an ihrem modulTyp, nicht am Namen:
     { "modulTyp": "leseAbWerk",
       "module": ["<pfad>.json", …] }   Module für die Ab-Werk-Plätze der Lese-App
   Pfade relativ zum Modulordner. Kein Branding: die Marke der allgemeinen Lese-App kommt aus der geöffneten Datei.

   Regeln:
   - Eine Lese-App ohne leeren Platz (ältere Fassung, oder schon gefertigt) geht unverändert durch.
   - `pflicht: true` (Auslieferung): fehlt das Rezept, nennt es eine Datei, die fehlt, oder gehört ein genanntes Modul in keinen
     Platz der Lese-App, bricht der Schritt mit dem Dateinamen ab.
   - Ohne Rezept und ohne `pflicht` bleibt die Datei, wie sie ist.
   ═══════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { cspNachBau } = require('./csp-nach-bau.js');

const REPO = path.join(__dirname, '..', '..');
const LESEN_DATEI = 'vivodepot-lesen.html';
const REZEPT_TYP = 'leseAbWerk';
const REZEPT_NAME = /^lese-[a-z0-9-]+\.json$/;
const PFAD = /^(?!.*\.\.)[a-z0-9][a-z0-9_/-]*\.json$/i;

function _erzeuger() { return require('./produkt-text-erzeugen.js'); }

/* Die Plätze der Lese-App, die ein Rezept füllt: alle mit der Lese-App in `dateien`, außer dem Branding. */
function leerePlaetze(text) {
  const { AB_WERK_REGIONEN } = _erzeuger();
  return AB_WERK_REGIONEN.filter((r) => (r.dateien || []).includes(LESEN_DATEI) && r.modulTyp !== 'branding').filter((r) => {
    const a = text.indexOf(r.begin), e = text.indexOf(r.ende);
    return a >= 0 && e > a && text.slice(a + r.begin.length, e).trim() === 'const ' + r.kennung + ' = ' + r.nativerWert + ';';
  });
}

/* Das Rezept aus einer Quelle: `namen()` die Dateinamen im Modulordner, `lesen(pfad)` der Text einer Datei oder null.
   Ergebnis { name, module: [{ roh, basisname, pfad }] } oder null ohne Rezept. Ein gefülltes `abWerkModule` bricht ab: diese
   Lese-App hat keinen Modulblock, die Module gingen sonst still verloren. */
function rezeptAus({ namen, lesen }) {
  const json = (pfad) => {
    const t = lesen(pfad);
    if (t === null || t === undefined) return null;
    try { return JSON.parse(String(t)); } catch (e) { throw new Error('lese-fertigen: ' + pfad + ' ist kein JSON (' + e.message + ').'); }
  };
  const rezepte = namen().filter((n) => REZEPT_NAME.test(n)).sort().map((n) => [n, json(n)]).filter(([, j]) => j && j.modulTyp === REZEPT_TYP);
  if (!rezepte.length) return null;
  if (rezepte.length > 1) throw new Error('lese-fertigen: mehr als ein Rezept mit modulTyp ' + REZEPT_TYP + ' (' + rezepte.map(([n]) => n).join(', ') + ').');
  const [name, rezept] = rezepte[0];
  const liste = (feld) => {
    const z = rezept[feld] === undefined ? [] : rezept[feld];
    if (!Array.isArray(z) || !z.every((p) => typeof p === 'string' && PFAD.test(p))) throw new Error('lese-fertigen: ' + name + ' braucht ' + feld + ' als Liste von Pfaden im Modulordner.');
    return z.map((p) => {
      const m = json(p);
      if (!m) throw new Error('lese-fertigen: das Rezept ' + name + ' nennt ' + p + ', die Datei fehlt im Modulordner.');
      return { roh: m, basisname: path.basename(p), pfad: p };
    });
  };
  const module = liste('module');
  for (const m of module) require('./zutat-reiner-text.js').zutatReinerTextPruefen(m.roh, m.basisname);
  if (liste('abWerkModule').length) throw new Error('lese-fertigen: ' + name + ' nennt abWerkModule, diese Lese-App hat keinen Modulblock.');
  return { name, module };
}

function _ordnerQuelle(ordner) {
  return {
    namen: () => (fs.existsSync(ordner) ? fs.readdirSync(ordner) : []),
    lesen: (p) => { const d = path.join(ordner, p); return fs.existsSync(d) ? fs.readFileSync(d, 'utf8') : null; },
  };
}
/** Das Rezept eines Modulordners; null ohne Rezept. */
function leseRezeptLesen(ordner) { return rezeptAus(_ordnerQuelle(ordner)); }

/**
 * Setzt die Module des Rezepts in die leeren Plätze, rechnet die CSP nach.
 * @param {string} text  Quelltext der Lese-App
 * @param {{modulOrdner?: string, pflicht?: boolean, quelle?: {namen: Function, lesen: Function}}} [opt]
 */
function leseFertigen(text, opt) {
  const o = opt || {};
  if (typeof text !== 'string') return text;
  const plaetze = leerePlaetze(text);
  if (!plaetze.length) return text;
  const rezept = rezeptAus(o.quelle || _ordnerQuelle(o.modulOrdner || path.join(REPO, 'tools')));
  if (!rezept) {
    if (o.pflicht) throw new Error('lese-fertigen: kein Rezept der Lese-App (lese-<name>.json mit modulTyp ' + REZEPT_TYP + ') im Modulordner — die Lese-App ginge ohne ihre Module hinaus.');
    return text;
  }
  const { text: gesetzt, module: gesetzte } = _erzeuger().leseTextErzeugen(text, { unsignierteModule: rezept.module });
  if (o.pflicht) {
    const fremd = rezept.module.filter((m) => !gesetzte.includes(m.basisname));
    if (fremd.length) throw new Error('lese-fertigen: das Rezept ' + rezept.name + ' nennt ' + fremd.map((m) => m.pfad).join(', ') + ', das gehört in keinen Platz der Lese-App.');
  }
  return cspNachBau(gesetzt);
}

/* Die Quelle eines Commits für das Rezept: `git(args)` liefert die Bytes oder wirft/null. Module kommen aus dem Commit, nie aus
   dem Arbeitsbaum. */
function gitQuelle(git, commit, ordner = 'tools') {
  const roh = (args) => { try { return git(args); } catch { return null; } };
  return {
    namen: () => {
      const b = roh(['ls-tree', '--name-only', commit, ordner + '/']);
      if (!b) throw new Error('lese-fertigen: ' + ordner + '/ an ' + commit + ' nicht lesbar');
      return String(b).split('\n').filter(Boolean).map((n) => path.posix.basename(n));
    },
    lesen: (p) => { const b = roh(['show', commit + ':' + ordner + '/' + p]); return b ? String(b) : null; },
  };
}

/** Datei lesen und gefertigt zurückgeben (Proben). */
function leseGefertigtLesen(quelle, opt) {
  return leseFertigen(fs.readFileSync(quelle || path.join(REPO, LESEN_DATEI), 'utf8'), opt);
}

/* Ein eigenes Temp-Verzeichnis je Prozess, beim Prozessende entfernt. */
let _gefertigtOrdner = null;
function gefertigtOrdner() {
  if (!_gefertigtOrdner) {
    const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-lesen-gefertigt-'));
    process.once('exit', () => fs.rmSync(ordner, { recursive: true, force: true }));
    _gefertigtOrdner = ordner;
  }
  return _gefertigtOrdner;
}
/** Pfad einer gefertigten Lese-App für die Browser-Proben (file://), benannt nach dem Inhalt. */
function leseGefertigtPfad(quelle, opt) {
  const text = leseGefertigtLesen(quelle, opt);
  const ziel = path.join(gefertigtOrdner(), 'lesen-' + crypto.createHash('sha256').update(text).digest('hex').slice(0, 16) + '.html');
  if (!fs.existsSync(ziel)) { const tmp = ziel + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, text); fs.renameSync(tmp, ziel); }
  return ziel;
}

module.exports = { leseFertigen, leseRezeptLesen, rezeptAus, gitQuelle, leerePlaetze, leseGefertigtLesen, leseGefertigtPfad, REZEPT_TYP, LESEN_DATEI };
