'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════
   lese-fertigen.js — die allgemeine Lese-App geht mit ihren Modulen hinaus, nicht als leeres Gerüst
   ───────────────────────────────────────────────────────────────────────────────────────────────
   In vivodepot-lesen.html stehen die Ab-Werk-Plätze leer (AB_WERK_REGIONEN mit `dateien` vivodepot-lesen.html, zum Beispiel die
   Fragen der Hilfe, die Feld-Umzüge und die bekannten Bereiche). Dieser Schritt setzt die Module aus dem Rezept der Lese-App ein
   (Plätze über leseTextErzeugen, wie der Produktbau) und die Icons aus den App-Angaben, und rechnet die CSP nach. Nachbild: tools/lib/studio-fertigen.js. Benutzt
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
const A = require('./app-angaben.js');
const { kernMitBibliotheken, ordnerNebenModulen, ausCommit } = require('./bibliotheken-einsetzen.js');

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
      const { zweck, ...roh } = m;   // Beschreibung für Bearbeitende; die App liest sie nicht, und das öffentliche Gegenstück trägt eine andere
      return { roh, basisname: path.basename(p), pfad: p };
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
/** Liegt im Modulordner ein Rezept der Lese-App? Ohne die genannten Module zu lesen. */
function leseRezeptVorhanden(ordner) {
  const q = _ordnerQuelle(ordner);
  return q.namen().some((n) => REZEPT_NAME.test(n) && JSON.parse(q.lesen(n)).modulTyp === REZEPT_TYP);
}

/* Die eigenen Module der Lese-App, für die kein Produktrezept etwas mitbringt: ihre Textsätze, ihr Aussehen, die Inhaltstabellen und die
   Format-Angaben, die sie liest, dazu das Erscheinungsbild für ihre PDF-Schrift (modulTyp in EIGENE_TYPEN). Quelle ist das Rezept der Lese-App; ohne Rezept (öffentlicher Zuschnitt) jedes Modul dieser Typen, das im
   Modulordner als lese-*-modul.json, in inhalt-module/ oder als Zuordnung in format-module/ liegt.
   Benutzt vom Produktbau (die Lese-App je Rezept) und von den Proben. Ergebnis: [{ roh, basisname }]. */
const EIGENE_TYPEN = Object.freeze(['textsatz-lese-app', 'erscheinungsbild-lese-app', 'erscheinungsbild', 'inhalt', 'formatZuordnung']);
function eigeneModule(modulOrdner) {
  const ordner = modulOrdner || path.join(REPO, 'tools');
  const rezept = leseRezeptLesen(ordner);
  const inOrdner = (unter, muster) => { const d = path.join(ordner, unter); return (fs.existsSync(d) ? fs.readdirSync(d) : []).filter((n) => muster.test(n)).sort()
    .map((n) => ({ roh: JSON.parse(fs.readFileSync(path.join(d, n), 'utf8')), basisname: n })); };
  // Ohne internes Rezept nennt das öffentliche, welches Erscheinungsbild gilt.
  const oeffentlich = path.join(ordner, 'lib', 'lese-rezept-oeffentlich.json');
  const bild = () => (fs.existsSync(oeffentlich) ? JSON.parse(fs.readFileSync(oeffentlich, 'utf8')).module : []).filter((p) => p.startsWith('erscheinung/'))
    .map((p) => ({ roh: JSON.parse(fs.readFileSync(path.join(ordner, p), 'utf8')), basisname: path.basename(p) }));
  const alle = rezept ? rezept.module : inOrdner('', /^lese-[a-z0-9-]+-modul\.json$/).concat(inOrdner('inhalt-module', /-inhalt-modul\.json$/), inOrdner('format-module', /^zuordnung-[a-z0-9-]+-modul\.json$/), bild());
  return alle.filter((m) => m.roh && EIGENE_TYPEN.includes(m.roh.modulTyp)).map((m) => ({ roh: m.roh, basisname: m.basisname }));
}
/* Was ein Produktrezept selbst mitbringt, gilt; je Typ, Sprache und Inhaltstabelle, die es nicht mitbringt, kommen die eigenen Module dazu.
   Von den Inhaltstabellen nur die der Lese-App selbst (lese-*): fehlt dem Rezept eine des Kerns, bricht der Bau ab, sie wird nicht ergänzt.
   Die Format-Angaben kommen dazu wie beim Produktbau (tools/produkt-konfektionieren.js). */
function mitEigenenModulen(module, modulOrdner) {
  const art = (m) => (m.roh ? m.roh.modulTyp + '|' + (m.roh.sprache || '') + '|' + (m.roh.inhalt || m.roh.zuordnung || '') : '');
  const da = new Set((module || []).map(art));
  const alle = (module || []).concat(eigeneModule(modulOrdner)
    .filter((m) => !da.has(art(m)) && (m.roh.modulTyp !== 'inhalt' || /^(lese|sheet)-/.test(String(m.roh.inhalt)))));
  kontrastgrenzePruefen(alle, _listenAus(_ordnerQuelle(modulOrdner || path.join(REPO, 'tools'))));
  return alle;
}

/* Der Mindestkontrast im Aussehen der Lese-App ist die Schutzregel `kontrastMindest` der Ab-Werk-Listen, dieselbe Zahl wie im Kern. Farben und
   Grenze stehen dort in einem Modul; darum legt nicht das Modul die Grenze fest: Weicht sie ab oder fehlt sie, bricht der Bau ab. */
function _listenAus(quelle) {
  const listen = require('./ab-werk-listen.js');
  const roh = quelle.lesen(path.posix.basename(listen.MODUL_REL));
  return roh ? JSON.parse(String(roh)) : listen.modulLesen();
}
function kontrastgrenzePruefen(module, listenModul) {
  const regel = listenModul.listen.erscheinungsbildRegeln.eintraege.find((e) => e[0] === 'kontrastMindest');
  if (!regel || !(regel[1] > 0)) throw new Error('lese-fertigen: die Schutzregel kontrastMindest fehlt.');
  for (const m of (module || []).filter((x) => x.roh && x.roh.modulTyp === 'erscheinungsbild-lese-app')) {
    if ((m.roh.werte || {}).kontrastMindest !== regel[1]) throw new Error('lese-fertigen: ' + m.basisname + ' trägt nicht den Mindestkontrast des Kerns (kontrastMindest ' + regel[1] + ').');
  }
}

/* Die Zusicherungssätze (Deutsch, Englisch) gehen nur unverändert und vollständig hinaus: jeder Schlüssel aus dem erzeugten Bereich
   ZUSICHERUNGS-SCHLUESSEL trägt einen Satz, und die Summe je Sprache gleicht dem Beleg tools/originale-summen-stand.json. Sonst bricht
   der Bau ab. `stand` ist der Inhalt des Belegs; `pflicht` verlangt beide Sprachen und den Beleg. */
const SUMMEN_BELEG = 'originale-summen-stand.json';
function zusicherungenPruefen(text, module, stand, pflicht) {
  if (!text.includes('/* AB_WERK_TEXTSATZ_LESE_APP:BEGIN */')) return;   // eine ältere Lese-App trägt ihre Sätze selbst
  const OS = require('./originale-summe.js');
  const schluessel = OS.zusicherungsSchluesselLesen(text);
  if (pflicht && !stand) throw new Error('lese-fertigen: der Beleg ' + SUMMEN_BELEG + ' fehlt, die Zusicherungssätze sind nicht geprüft.');
  for (const sprache of OS.LESE_SPRACHEN) {
    const m = (module || []).map((x) => x.roh).find((r) => r && r.modulTyp === OS.LESE_MODULTYP && r.sprache === sprache);
    if (!m) { if (pflicht) throw new Error('lese-fertigen: die Zusicherungssätze (' + sprache + ') fehlen.'); continue; }
    const texte = OS.satztabelleLesen(m, sprache);
    const leer = schluessel.filter((k) => typeof texte[k] !== 'string' || !texte[k].trim());
    if (leer.length) throw new Error('lese-fertigen: Zusicherungssatz fehlt (' + sprache + '): ' + leer.join(', '));
    const soll = stand && stand.lesen && stand.lesen[sprache];
    if ((stand || pflicht) && OS.summeLesen(texte, sprache, schluessel) !== soll) throw new Error('lese-fertigen: ein Zusicherungssatz (' + sprache + ') weicht vom Beleg ' + SUMMEN_BELEG + ' ab.');
  }
}
/* Der Beleg aus einer Quelle ({ lesen }); null, wenn sie keinen trägt. */
function summenBeleg(quelle) { const b = quelle.lesen(SUMMEN_BELEG); return b ? JSON.parse(String(b)) : null; }

/**
 * Setzt die Module des Rezepts in die leeren Plätze, rechnet die CSP nach.
 * @param {string} text  Quelltext der Lese-App
 * @param {{modulOrdner?: string, pflicht?: boolean, quelle?: {namen: Function, lesen: Function}}} [opt]
 */
function leseFertigen(text, opt) {
  if (typeof text !== 'string') return text;
  const o = opt || {};
  // Fremdbibliotheken zuerst, neben den Modulen oder aus demselben Commit; ohne Platz unverändert.
  text = kernMitBibliotheken(text, o.quelle && o.quelle.bibliothek ? { holen: o.quelle.bibliothek } : { ordner: ordnerNebenModulen(o.modulOrdner) });
  const quelle = o.quelle || _ordnerQuelle(o.modulOrdner || path.join(REPO, 'tools'));
  // Zuerst die Ab-Werk-Listen (tools/lib/ab-werk-listen.js), aus derselben Quelle wie das Rezept (Commit oder Modulordner des Stands).
  const listen = require('./ab-werk-listen.js');
  if (listen.zustand(text).leer.length) {
    const roh = quelle.lesen(path.posix.basename(listen.MODUL_REL));
    if (roh === null && (o.quelle || o.pflicht)) throw new Error('lese-fertigen: ' + listen.MODUL_REL + ' fehlt in der Quelle.');
    text = listen.listenFuellen(text, roh === null ? undefined : { modul: JSON.parse(String(roh)) });
  }
  // Dann die Icons aus den App-Angaben, wie beim Studio. Ohne `pflicht` bleibt der Bereich leer, wenn der Modulordner keine trägt.
  const ohneIcons = !o.pflicht && !A.APP_ANGABEN_DATEIEN.every((d) => quelle.lesen(d));
  const mitIcons = ohneIcons ? text : String(A.seiteAusCommit(text, LESEN_DATEI, (pfad) => quelle.lesen(pfad.replace(/^tools\//, ''))));
  return _moduleEinsetzen(mitIcons, o, quelle);
}
function _moduleEinsetzen(text, o, quelle) {
  const plaetze = leerePlaetze(text);
  if (!plaetze.length) return text;
  const rezept = rezeptAus(quelle);
  if (!rezept) {
    if (o.pflicht) throw new Error('lese-fertigen: kein Rezept der Lese-App (lese-<name>.json mit modulTyp ' + REZEPT_TYP + ') im Modulordner — die Lese-App ginge ohne ihre Module hinaus.');
    return text;
  }
  zusicherungenPruefen(text, rezept.module, summenBeleg(o.quelle || _ordnerQuelle(o.modulOrdner || path.join(REPO, 'tools'))), !!o.pflicht);
  if (text.includes("_lesenGestaltungWert('kontrastMindest'")) kontrastgrenzePruefen(rezept.module, _listenAus(quelle));   // eine ältere Lese-App trägt die Grenze selbst
  const { text: gesetzt, module: gesetzte } = _erzeuger().leseTextErzeugen(text, { unsignierteModule: rezept.module });
  if (o.pflicht) {
    for (const m of rezept.module) if (m.roh.modulTyp === 'erscheinungsbild') _erzeuger()._pdfSignsInFonts(text, m.roh, 'lese-fertigen');
    const fremd = rezept.module.filter((m) => !gesetzte.includes(m.basisname));
    if (fremd.length) throw new Error('lese-fertigen: das Rezept ' + rezept.name + ' nennt ' + fremd.map((m) => m.pfad).join(', ') + ', das gehört in keinen Platz der Lese-App.');
    // Am fertigen Text: kein Platz bleibt leer. Was die Lese-App bewusst nicht tut, sagt ein Modul mit leerer Liste.
    const leer = leerePlaetze(gesetzt).map((r) => r.kennung);
    if (leer.length) throw new Error('lese-fertigen: im fertigen Text leer: ' + leer.join(', ') + ' — das Rezept ' + rezept.name + ' bringt dafür kein Modul.');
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
    bibliothek: ausCommit(git, commit),
  };
}

/* Die Quelle eines Stands (Ordner mit tools/). Öffentlich fehlt das interne Rezept; es gilt tools/lib/lese-rezept-oeffentlich.json, und ein
   zurückgehaltenes Modul kommt aus seinem Gegenstück (tools/lib/vorlage-aufloesen.js). */
const REZEPT_OEFFENTLICH = path.join('tools', 'lib', 'lese-rezept-oeffentlich.json');
function standQuelle(stand) {
  const tools = path.join(stand, 'tools');
  const eigen = _ordnerQuelle(tools);
  const oeffentlich = path.join(stand, REZEPT_OEFFENTLICH);
  const ersetzt = !leseRezeptVorhanden(tools) && fs.existsSync(oeffentlich);
  const NAME = path.basename(REZEPT_OEFFENTLICH);
  const ausStand = (rel) => { const d = path.join(stand, rel); return fs.existsSync(d) ? fs.readFileSync(d, 'utf8') : null; };
  return {
    namen: () => eigen.namen().concat(ersetzt ? [NAME] : []),
    lesen: (p) => {
      if (ersetzt && p === NAME) return fs.readFileSync(oeffentlich, 'utf8');
      const t = eigen.lesen(p);
      if (t !== null || !require('./wurzel-kopfzeile.js').imOeffentlichenZuschnitt(stand)) return t;
      const ersatz = require('./vorlage-aufloesen.js').ersatzPfad(stand, path.join(tools, p));
      return fs.existsSync(ersatz) ? fs.readFileSync(ersatz, 'utf8') : null;
    },
    // Bibliotheken und, über `datei`, was derselbe Schritt sonst einsetzt (Lizenz und Urheberangabe der Vorlagen).
    bibliothek: Object.assign((name) => ausStand('bibliotheken/' + name + '.js'), { datei: ausStand }),
  };
}

/** Datei lesen und gefertigt zurückgeben (Proben). Im öffentlichen Zuschnitt aus dem öffentlichen Rezept, sonst aus dem Modulordner. */
function leseGefertigtLesen(quelle, opt) {
  const o = opt || {};
  const eigene = o.quelle || o.modulOrdner || !require('./wurzel-kopfzeile.js').imOeffentlichenZuschnitt(REPO);
  return leseFertigen(fs.readFileSync(quelle || path.join(REPO, LESEN_DATEI), 'utf8'), eigene ? opt : { ...o, quelle: standQuelle(REPO) });
}

/* Der Quelltext der Lese-App mit ihrem Stil an der Stelle, an der ihn boot einsetzt (<style id="design-system">). Für Werkzeuge und
   Proben, die Regeln im CSS der Lese-App messen; der Stil steht in tools/erscheinung/stil/lese-app.css. Eine ältere Lese-App mit eigenem
   Stil bleibt unverändert. */
const LESE_STIL = path.join(REPO, 'tools', 'erscheinung', 'stil', 'lese-app.css');
function mitLeseStil(text, stil) {
  return text.replace('<style id="design-system"></style>', () => '<style id="design-system">\n' + (stil !== undefined ? stil : fs.readFileSync(LESE_STIL, 'utf8')) + '  </style>');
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

module.exports = { standQuelle, kontrastgrenzePruefen, mitLeseStil, LESE_STIL, zusicherungenPruefen, summenBeleg, ordnerQuelle: _ordnerQuelle, EIGENE_TYPEN, eigeneModule, mitEigenenModulen, leseFertigen, leseRezeptLesen, leseRezeptVorhanden, rezeptAus, gitQuelle, leerePlaetze, leseGefertigtLesen, leseGefertigtPfad, REZEPT_TYP, REZEPT_NAME, LESEN_DATEI };
