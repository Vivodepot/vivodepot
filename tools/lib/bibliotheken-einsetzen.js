'use strict';
/* ════════════════════════════════════════════════════════════════════════
   bibliotheken-einsetzen.js — Fremdbibliotheken liegen neben dem Kern und werden beim Bau eingesetzt
   ────────────────────────────────────────────────────────────────────────
   Je Bibliothek eine Datei bibliotheken/<name>.js: genau der Text zwischen dem öffnenden und dem schließenden Skript-Tag. In Kern,
   Lese-App und Studio steht an ihrer Stelle, hinter dem @vd-lib-Marker, ein Skriptblock, dessen Inhalt nur der Platz ist: ein
   Kommentar „VD-BIBLIOTHEK <name> sha256-<hex>“.

   Die Prüfsumme steht im Platz selbst. Damit legt der Kern fest, welche Bytes hineindürfen: Fehlt die Datei oder passt sie nicht,
   bricht der Bau ab. Das ausgelieferte Produkt trägt den Text der Bibliothek wie vorher und bleibt eine Datei ohne Nachladen.

   Derselbe Schritt füllt weitere Plätze, damit kein Bauweg sie auslassen kann:
     · die Region LIZENZ-WORTLAUT (Kern) aus tools/lizenz-wortlaut-modul.json: die Quellenangaben, die Lizenzgeber im weitergegebenen
       Exemplar verlangen. Fehlt das Modul oder ein Wortlaut darin, bricht der Bau ab.
     · die Region VORLAGEN-HINWEIS (Kern, Lese-App, Studio) aus tools/vorlagen-hinweis.json: Lizenz und Urheberangabe der Vorlagen.
       Fehlt das Modul oder ein Satz darin, bricht der Bau ab.
     · die Region HERKUNFTSORT-ANGABEN (Kern, Lese-App) aus tools/herkunftsort-angaben.json: Name der Urheberin und Lizenzkennung. Der
       Platz nennt die Prüfsumme des Moduls; fehlt es oder weicht es ab, bricht der Bau ab.
     · den Platz „VD-BILDMARKE“ (Kern) aus tools/marken/bildmarke-symbol.svg.
     · die Region FORMAT-CODE (Kern) aus formats/ (tools/lib/format-code.js); `opt.formats` nennt, was ein Rezept davon trägt, sonst alle.
     · jeden Platz SOURCE-FILE (Kern, Lese-App, Studio) mit seiner Quelldatei (tools/lib/source-files.js).

   bibliothekenEinsetzen(text)   alle Plätze füllen; ein Text ohne Platz (älterer Stand, schon gefüllt) geht unverändert durch.
                                 Die CSP rechnet der Aufrufer danach nach (tools/lib/csp-nach-bau.js).
   kernMitBibliotheken(text)     dasselbe samt Vorlagen-Hinweis, Lizenz-Wortlaut, Bildmarke und CSP.
   mitBibliothekenLesen(datei)   eine Anwendungsdatei lesen, wie sie mit eingesetzten Bibliotheken aussieht (Werkzeuge, Proben).

   Aufruf: node tools/lib/bibliotheken-einsetzen.js < <anwendung>   schreibt den Text, wie er hinausgeht, nach stdout.
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { cspNachBau } = require('./csp-nach-bau.js');
const { insertFormatCode } = require('./format-code.js');
const { insertSourceFiles } = require('./source-files.js');

const ORDNER = path.join(__dirname, '..', '..', 'bibliotheken');
const PLATZ = /\/\* VD-BIBLIOTHEK ([a-z0-9][a-z0-9-]*) sha256-([0-9a-f]{64}) \*\//g;
const PLATZ_ANFANG = '/* VD-BIBLIOTHEK ';

const sha256 = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');
const platzFuer = (name, inhalt) => PLATZ_ANFANG + name + ' sha256-' + sha256(inhalt) + ' */';

/** Die Plätze eines Textes: [{ name, pruefsumme }], in Reihenfolge. */
function plaetze(text) {
  return [...String(text).matchAll(PLATZ)].map((m) => ({ name: m[1], pruefsumme: m[2] }));
}

const ausOrdner = (ordner) => (name) => {
  const datei = path.join(ordner, name + '.js');
  return fs.existsSync(datei) ? fs.readFileSync(datei, 'utf8') : null;
};
/** Bibliotheken eines Commits: `git(args)` liefert die Bytes, oder null bzw. einen Fehler, wenn es die Datei dort nicht gibt.
    `.datei(pfad)` liest jede andere Datei desselben Commits (Vorlagen-Hinweis, Bildmarke). */
const ausCommit = (git, commit) => {
  const datei = (pfad) => {
    let b = null;
    try { b = git(['show', commit + ':' + pfad]); } catch (e) { b = null; }
    return b === null || b === undefined ? null : b.toString('utf8');
  };
  return Object.assign((name) => datei('bibliotheken/' + name + '.js'), { datei });
};

/** Der geprüfte Text einer Bibliothek. Wirft, wenn sie fehlt oder ihre Prüfsumme nicht die des Platzes ist. */
function bibliothekLesen(name, pruefsumme, holen) {
  const inhalt = holen(name);
  if (inhalt === null) throw new Error('bibliotheken-einsetzen: bibliotheken/' + name + '.js fehlt — ohne sie wird nichts gebaut.');
  const ist = sha256(inhalt);
  if (ist !== pruefsumme) throw new Error('bibliotheken-einsetzen: bibliotheken/' + name + '.js hat die Prüfsumme ' + ist + ', der Platz verlangt ' + pruefsumme + ' — es wird nichts gebaut.');
  if (/<\/script/i.test(inhalt)) throw new Error('bibliotheken-einsetzen: bibliotheken/' + name + '.js enthält ein schließendes Skript-Tag und würde den Block beenden.');
  return inhalt;
}

/** @param {{ordner?: string, holen?: (name: string) => (string|null)}} [opt] Quelle der Bibliotheken: ein Ordner oder ein Leser (ausCommit). */
function bibliothekenEinsetzen(text, opt) {
  if (typeof text !== 'string' || !text.includes(PLATZ_ANFANG)) return text;
  const holen = (opt && opt.holen) || ausOrdner((opt && opt.ordner) || ORDNER);
  const neu = text.replace(PLATZ, (_, name, pruefsumme) => bibliothekLesen(name, pruefsumme, holen));
  if (neu.includes(PLATZ_ANFANG)) throw new Error('bibliotheken-einsetzen: ein Platz ist nicht lesbar (Name oder Prüfsumme beschädigt) — es wird nichts gebaut.');
  return neu;
}

/** Liest eine Datei desselben Stands wie die Bibliotheken: aus dem Commit oder neben dem Bibliotheksordner. */
function _standDatei(opt) {
  if (opt && opt.holen) return opt.holen.datei || (() => null);
  const wurzel = path.join((opt && opt.ordner) || ORDNER, '..');
  return (pfad) => (fs.existsSync(path.join(wurzel, pfad)) ? fs.readFileSync(path.join(wurzel, pfad), 'utf8') : null);
}

/* ── Vorlagen-Hinweis: Lizenz und Urheberangabe der Vorlagen (U2-ADR-514 Nr. 2 und 6) ─────────────────────────────────
   Die Formen (07.12.2026): gesamt (Rechteinhaberin Vivodepot GmbH), einzeln (Vorlage einer anderen Herausgeberin, {rechteinhaber}) und
   beitrag (Übersetzung oder Bearbeitung einer Vorlage). Jede Form trägt de und en, {fassung} nennt die Umstellungsfassung. */
const HINWEIS_DATEI = 'tools/vorlagen-hinweis.json';
const HINWEIS_BEGIN = '/* VORLAGEN-HINWEIS:BEGIN — DAUERHAFT; der Bau setzt den Wortlaut aus tools/vorlagen-hinweis.json ein (tools/lib/bibliotheken-einsetzen.js); in der Quelldatei leer. */';
const HINWEIS_ENDE = '/* VORLAGEN-HINWEIS:END */';
const HINWEIS_LEER = 'const VORLAGEN_HINWEIS = Object.freeze({});';
const HINWEIS_FORMEN = Object.freeze(['gesamt', 'einzeln', 'beitrag']);
/** Der Hinweis aus seinem Modultext, geprüft und mit eingesetzter Fassung. Wirft bei jeder Lücke. */
function hinweisLesen(roh) {
  if (roh === null || roh === undefined) throw new Error('vorlagen-hinweis: ' + HINWEIS_DATEI + ' fehlt — ohne Lizenz und Urheberangabe der Vorlagen wird nichts gebaut.');
  let q; try { q = JSON.parse(roh); } catch (e) { throw new Error('vorlagen-hinweis: ' + HINWEIS_DATEI + ' ist kein JSON (' + e.message + ') — es wird nichts gebaut.'); }
  if (!q || q.modulTyp !== 'vorlagenHinweis') throw new Error('vorlagen-hinweis: ' + HINWEIS_DATEI + ' trägt nicht modulTyp vorlagenHinweis');
  if (!/^v1\.0\.\d+$/.test(q.fassung || '')) throw new Error('vorlagen-hinweis: fassung fehlt oder hat nicht die Form v1.0.N');
  if (!/^LicenseRef-[A-Za-z0-9.-]+$/.test(q.kennung || '')) throw new Error('vorlagen-hinweis: falsche Kennung ' + q.kennung);
  const aus = { kennung: q.kennung, fassung: q.fassung };
  for (const teil of HINWEIS_FORMEN) {
    aus[teil] = {};
    for (const s of ['de', 'en']) {
      const satz = q[teil] && q[teil][s];
      if (typeof satz !== 'string' || !satz.trim()) throw new Error('vorlagen-hinweis: ' + teil + '.' + s + ' fehlt');
      if (/v1\.0\.\d/.test(satz)) throw new Error('vorlagen-hinweis: ' + teil + '.' + s + ' nennt eine Fassung selbst; dort steht {fassung}');
      if (!satz.includes('©')) throw new Error('vorlagen-hinweis: ' + teil + '.' + s + ' ohne Urheberangabe (©)');
      aus[teil][s] = satz.split('{fassung}').join(q.fassung);
    }
  }
  return aus;
}
/** Die gefüllte Zeile der Region. */
function hinweisZeile(q) {
  const j = (s) => JSON.stringify(s).replace(/</g, '\\u003c');
  const f = (o) => 'Object.freeze({ de: ' + j(o.de) + ', en: ' + j(o.en) + ' })';
  return 'const VORLAGEN_HINWEIS = Object.freeze({ kennung: ' + j(q.kennung) + ', fassung: ' + j(q.fassung)
    + HINWEIS_FORMEN.map((teil) => ', ' + teil + ': ' + f(q[teil])).join('') + ' });';
}
/** Füllt die leere Region; `lesen(pfad)` liefert die Datei des Stands oder null. Ohne leere Region bleibt der Text, wie er ist. */
function hinweisEinsetzen(text, lesen) {
  return licencesEinsetzen(_hinweisSatzEinsetzen(text, lesen), lesen);   // the notice first: a build without it stops for that reason
}
/* The closed list of licences of a template (U2-ADR-514 Nr. 3), only in the kernel. */
const LICENCES_FILE = 'tools/vorlagen-lizenzen.json';
const LICENCES_EMPTY = 'const VORLAGEN_LIZENZEN = Object.freeze([]);';
function licencesEinsetzen(text, lesen) {
  if (!text.includes('\n' + LICENCES_EMPTY + '\n')) return text;
  const raw = lesen(LICENCES_FILE);
  if (raw === null || raw === undefined) throw new Error('vorlagen-lizenzen: ' + LICENCES_FILE + ' fehlt — ohne die Liste wird nichts gebaut.');
  const list = (JSON.parse(raw).lizenzen || []).map((l) => l && l.spdx);
  if (!list.length || new Set(list).size !== list.length || !list.every((l) => /^[A-Za-z0-9.-]+$/.test(l || ''))) throw new Error('vorlagen-lizenzen: ' + LICENCES_FILE + ' trägt keine gültige Liste — es wird nichts gebaut.');
  // The own licence stands once, in the notice above; the list refers to it.
  const own = hinweisLesen(lesen(HINWEIS_DATEI)).kennung;
  const entries = list.map((l) => (l === own ? 'VORLAGEN_HINWEIS.kennung' : "'" + l + "'")).join(', ');
  return text.replace('\n' + LICENCES_EMPTY + '\n', () => '\nconst VORLAGEN_LIZENZEN = Object.freeze([' + entries + ']);\n');
}
function _hinweisSatzEinsetzen(text, lesen) {
  const stelle = '\n' + HINWEIS_LEER + '\n';
  const teile = text.split(stelle);
  if (teile.length === 1) return text;
  if (teile.length > 2) throw new Error('vorlagen-hinweis: die leere Region steht mehrfach — es wird nichts gebaut.');
  return teile.join('\n' + hinweisZeile(hinweisLesen(lesen(HINWEIS_DATEI))) + '\n');
}

/* ── Pflicht-Wortlaut der Lizenzgeber (LOINC, ICD-10-GM, ATC-GM, SNOMED CT GPS) ──────────────────────────────────────
   Das Modul entsteht aus code-listen/wortlaut/ (node tools/build-code-listen.js). `fuer` nennt die Code-Listen mit Pflicht-Wortlaut;
   genau für sie steht ein Text da. */
const WORTLAUT_DATEI = 'tools/lizenz-wortlaut-modul.json';
const WORTLAUT_LEER = 'const LIZENZ_WORTLAUT = Object.freeze({});';
function wortlautLesen(roh) {
  if (roh === null || roh === undefined) throw new Error('lizenz-wortlaut: ' + WORTLAUT_DATEI + ' fehlt — ohne die Quellenangaben der Lizenzgeber wird nichts gebaut.');
  let q; try { q = JSON.parse(roh); } catch (e) { throw new Error('lizenz-wortlaut: ' + WORTLAUT_DATEI + ' ist kein JSON (' + e.message + ') — es wird nichts gebaut.'); }
  if (!q || q.modulTyp !== 'lizenzWortlaut' || !q.texte || typeof q.texte !== 'object') throw new Error('lizenz-wortlaut: ' + WORTLAUT_DATEI + ' trägt nicht modulTyp lizenzWortlaut mit texte');
  if (!Array.isArray(q.fuer) || !q.fuer.length) throw new Error('lizenz-wortlaut: fuer nennt keine Code-Liste');
  for (const k of q.fuer) if (typeof k !== 'string' || !/^[A-Za-z][\w-]*$/.test(k) || typeof q.texte[k] !== 'string' || !q.texte[k].trim()) throw new Error('lizenz-wortlaut: der Wortlaut zu ' + k + ' fehlt — es wird nichts gebaut.');
  for (const k of Object.keys(q.texte)) if (!q.fuer.includes(k)) throw new Error('lizenz-wortlaut: ' + k + ' steht nicht unter fuer');
  return q;
}
/** Die gefüllte Konstante der Region. */
function wortlautZeilen(q) {
  const j = (s) => JSON.stringify(s).replace(/</g, '\\u003c');
  return 'const LIZENZ_WORTLAUT = Object.freeze({\n' + q.fuer.map((k) => '  ' + (/^[A-Za-z_$][\w$]*$/.test(k) ? k : j(k)) + ': ' + j(q.texte[k])).join(',\n') + '\n});';
}
function wortlautEinsetzen(text, lesen) {
  const teile = text.split('\n' + WORTLAUT_LEER + '\n');
  if (teile.length === 1) return text;
  if (teile.length > 2) throw new Error('lizenz-wortlaut: die leere Region steht mehrfach — es wird nichts gebaut.');
  return teile.join('\n' + wortlautZeilen(wortlautLesen(lesen(WORTLAUT_DATEI))) + '\n');
}

/* ── Authorship: name of the author and licence id (specification 34.7, addendum 2026-12-23) ─────────────────────────────
   The kernel and the reader carry an empty place that names the checksum of the module. Only these bytes go in, like a library: another
   file, a missing file or an incomplete one stops the build. No recipe names the module, so no branding, language or loaded module gets here. */
const AUTHORSHIP_FILE = 'tools/herkunftsort-angaben.json';
const AUTHORSHIP_EMPTY = 'const HERKUNFTSORT_ANGABEN = null;';
const AUTHORSHIP_SUM = /\/\* HERKUNFTSORT-ANGABEN:BEGIN — DAUERHAFT[^\n]* sha256-([0-9a-f]{64}) \*\/\n(?:(?!HERKUNFTSORT-ANGABEN:END)[\s\S])*$/;
const AUTHORSHIP_FILLED = /\/\* HERKUNFTSORT-ANGABEN:BEGIN — DAUERHAFT[^\n]* sha256-([0-9a-f]{64}) \*\/\n\/\*[\s\S]*?\*\/\n([^\n]*)\n\/\* HERKUNFTSORT-ANGABEN:END \*\//;
/** The module from its text, checked. Throws at every gap. */
function readAuthorship(raw) {
  if (raw === null || raw === undefined) throw new Error('authorship: ' + AUTHORSHIP_FILE + ' is missing, nothing is built without the name of the author.');
  let q; try { q = JSON.parse(raw); } catch (e) { throw new Error('authorship: ' + AUTHORSHIP_FILE + ' is no JSON (' + e.message + '), nothing is built.'); }
  if (!q || q.modulTyp !== 'authorship') throw new Error('authorship: ' + AUTHORSHIP_FILE + ' lacks modulTyp authorship');
  const text = (v) => typeof v === 'string' && v.trim() === v && /^[^'\\<>\r\n]+$/.test(v);
  const u = q.urheberin || {};
  for (const k of ['name', 'marke', 'ort']) if (!text(u[k])) throw new Error('authorship: urheberin.' + k + ' is missing, nothing is built.');
  if (!text(q.lizenz)) throw new Error('authorship: lizenz is missing, nothing is built.');
  const keys = Object.entries(q.schluessel || {});
  if (!keys.length) throw new Error('authorship: schluessel is missing, nothing is built.');
  for (const [k, list] of keys) {
    if (!/^[A-Za-z][A-Za-z0-9]*$/.test(k) || !Array.isArray(list) || !list.length || !list.every((p) => p === '{urheberin}' || p === '{lizenz}')) throw new Error('authorship: schluessel.' + k + ' names no known placeholder, nothing is built.');
  }
  return q;
}
/** The filled constant of the region. */
function authorshipLine(q) {
  const list = (a) => 'Object.freeze([' + a.map((p) => "'" + p + "'").join(', ') + '])';
  const keys = Object.keys(q.schluessel).map((k) => k + ': ' + list(q.schluessel[k])).join(', ');
  return "const HERKUNFTSORT_ANGABEN = Object.freeze({ urheberin: Object.freeze({ name: '" + q.urheberin.name + "', marke: '" + q.urheberin.marke + "', ort: '" + q.urheberin.ort + "' }), lizenz: '" + q.lizenz + "', schluessel: Object.freeze({ " + keys + ' }) });';
}
/** The module of the state, if its checksum is the demanded one. */
function authorshipFor(sum, read) {
  const raw = read(AUTHORSHIP_FILE);
  const q = readAuthorship(raw);
  if (sha256(raw) !== sum) throw new Error('authorship: ' + AUTHORSHIP_FILE + ' has the checksum ' + sha256(raw) + ', the place demands ' + sum + ', nothing is built.');
  return q;
}
/** Fills the empty place; `read(path)` gives the file of the same state or null. A text without the empty place stays as it is. */
function insertAuthorship(text, read) {
  const parts = text.split('\n' + AUTHORSHIP_EMPTY + '\n');
  if (parts.length === 1) {
    /* Already filled: the constant has to be the one of the demanded module, no other name in the place. */
    const filled = AUTHORSHIP_FILLED.exec(text);
    if (filled && filled[2] !== authorshipLine(authorshipFor(filled[1], read))) throw new Error('authorship: the place holds another name than ' + AUTHORSHIP_FILE + ', nothing is built.');
    return text;
  }
  if (parts.length > 2) throw new Error('authorship: the empty place stands more than once, nothing is built.');
  const demanded = AUTHORSHIP_SUM.exec(parts[0]);
  if (!demanded) throw new Error('authorship: the place names no checksum, nothing is built.');
  return parts.join('\n' + authorshipLine(authorshipFor(demanded[1], read)) + '\n');
}

/* ── Bildmarke des Kerns ──────────────────────────────────────────────────────────────────────────────────────────── */
const BILDMARKE_DATEI = 'tools/marken/bildmarke-symbol.svg';
const BILDMARKE_PLATZ = '<!-- VD-BILDMARKE -->';
function bildmarkeLesen(roh) {
  if (roh === null || roh === undefined) throw new Error('bildmarke: ' + BILDMARKE_DATEI + ' fehlt — es wird nichts gebaut.');
  const t = roh.trim();
  if (!/^<svg [^>]*><symbol id="vd-logo" [^>]*>[\s\S]*<\/symbol><\/svg>$/.test(t) || t.split('<svg').length !== 2) throw new Error('bildmarke: ' + BILDMARKE_DATEI + ' ist nicht genau ein SVG mit dem Symbol vd-logo.');
  if (/<(?:script|style|foreignObject|image|use|a|animate|set|iframe)\b|\son[a-z]+\s*=|(?:href|src)\s*=|<!|javascript:|url\((?!#)/i.test(t)) throw new Error('bildmarke: ' + BILDMARKE_DATEI + ' trägt mehr als eine Zeichnung.');
  return t;
}
function bildmarkeEinsetzen(text, lesen) {
  const teile = text.split(BILDMARKE_PLATZ);
  if (teile.length === 1) return text;
  if (teile.length > 2) throw new Error('bildmarke: der Platz steht mehrfach — es wird nichts gebaut.');
  return teile.join(bildmarkeLesen(lesen(BILDMARKE_DATEI)));
}

function kernMitBibliotheken(text, opt) {
  let neu = bibliothekenEinsetzen(text, opt);
  if (typeof neu === 'string') {
    const lesen = _standDatei(opt);
    neu = insertSourceFiles(insertFormatCode(bildmarkeEinsetzen(insertAuthorship(wortlautEinsetzen(hinweisEinsetzen(neu, lesen), lesen), lesen), lesen), lesen, opt), lesen);
  }
  return neu === text ? text : cspNachBau(neu);
}

/** Der Bibliotheksordner eines anderen Stands, neben dessen Modulordner (<stand>/tools); sonst der eigene. */
function ordnerNebenModulen(modulOrdner) {
  const daneben = modulOrdner ? path.join(modulOrdner, '..', 'bibliotheken') : null;
  return daneben && fs.existsSync(daneben) ? daneben : ORDNER;
}

function mitBibliothekenLesen(datei, opt) { return kernMitBibliotheken(fs.readFileSync(datei, 'utf8'), opt); }

/** Ein Text, wie er hinausgeht: Ab-Werk-Listen (ab-werk-listen.js) und Fremdbibliotheken eingesetzt. `modul` und `holen` für einen Commit. */
function wieAusgeliefert(text, { modul, repo, ...opt } = {}) {
  return kernMitBibliotheken(require('./ab-werk-listen.js').listenFuellen(text, { modul, repo }), opt);
}
function ausgeliefertLesen(datei, opt) { return wieAusgeliefert(fs.readFileSync(datei, 'utf8'), opt); }
/** Dieselbe Datei aus einem Commit, Listen und Bibliotheken aus demselben Commit. `git(args)` liefert Bytes. Ein älterer Stand bleibt byte-gleich. */
function ausgeliefertAusCommit(git, commit, datei = 'vivodepot.html') {
  const text = require('./ab-werk-listen.js').gefuelltAus((p) => git(['show', commit + ':' + p]).toString('utf8'), datei);
  return kernMitBibliotheken(text, { holen: ausCommit(git, commit) });
}

/** Pfad einer Kopie mit eingesetzten Bibliotheken, für einen Browser. Eigenes Temp-Verzeichnis je Prozess, beim Prozessende entfernt.
    Eine Datei ohne Platz kommt mit ihrem eigenen Pfad zurück. */
let _tempOrdner = null;
function mitBibliothekenPfad(datei) {
  const roh = fs.readFileSync(datei, 'utf8');
  const text = kernMitBibliotheken(roh);
  if (text === roh) return datei;
  if (!_tempOrdner) {
    const ordner = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'vd-mit-bibliotheken-'));
    _tempOrdner = ordner;
    process.once('exit', () => fs.rmSync(ordner, { recursive: true, force: true }));
  }
  const unter = path.join(_tempOrdner, sha256(text).slice(0, 16));
  const ziel = path.join(unter, path.basename(datei));
  if (!fs.existsSync(ziel)) { fs.mkdirSync(unter, { recursive: true }); fs.writeFileSync(ziel, text); }
  return ziel;
}

module.exports = { wortlautLesen, wortlautZeilen, wortlautEinsetzen, WORTLAUT_DATEI, WORTLAUT_LEER,
  hinweisLesen, hinweisZeile, hinweisEinsetzen, HINWEIS_DATEI, HINWEIS_BEGIN, HINWEIS_ENDE, HINWEIS_LEER, HINWEIS_FORMEN,
  readAuthorship, authorshipLine, insertAuthorship, AUTHORSHIP_FILE, AUTHORSHIP_EMPTY,
  bildmarkeLesen, bildmarkeEinsetzen, BILDMARKE_DATEI, BILDMARKE_PLATZ,
  wieAusgeliefert, ausgeliefertLesen, ausgeliefertAusCommit, ausCommit, ORDNER, PLATZ_ANFANG, platzFuer, plaetze, bibliothekLesen, bibliothekenEinsetzen, kernMitBibliotheken, ordnerNebenModulen, mitBibliothekenLesen, mitBibliothekenPfad };

if (require.main === module) process.stdout.write(wieAusgeliefert(fs.readFileSync(0, 'utf8')));
