'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════
   studio-fertigen.js — das Studio bekommt seine Inhalte aus Modulen, nicht aus der Quelldatei
   ───────────────────────────────────────────────────────────────────────────────────────────────
   In vivodepot-studio.html steht die Region STUDIO-INHALTE leer. Dieser Schritt setzt die Studio-Module ein und rechnet
   danach die CSP-Hashes nach (tools/lib/csp-nach-bau.js). Drei Modularten, je eine JSON-Datei im Modulordner:

     modulTyp studioInhalt       Fachlisten, Bausteingruppen, Feldnamen (sprachfrei)
     modulTyp studioBeispiele    Beispiele in einer Sprache, je Sprache ein Modul, keine Übersetzung
     modulTyp rechtsraumStudio   was am Rechtsraum hängt (Dokumente, Grundlagen), je Rechtsraum ein Modul
     modulTyp erscheinungsbild-studio, branding, textsatz
                                 Gestaltung, Marke und Oberflächentexte (je Sprache ein Modul), als Liste `module` in STUDIO_INHALT
     modulTyp studioFeldkatalog  die Felder aus Vorlagen für FELDKATALOG und die Bereiche, die nicht aus dem Kern kommen (Open Core;
                                 erzeugt beim Bau des Feldkatalogs)

   Eine neue Sprache ist ein neues Beispielmodul, ein neuer Rechtsraum ein neues Rechtsraummodul; die Quelldatei ändert sich dafür nicht.
   Benutzt von der Auslieferung, vom Lader der Proben (tests/load-generator.js) und den Browser-Proben (studioGefertigtUrl).

   Die Schemata für Einreichung und Anfrage kommen vorher aus docs/template-generator/ (tools/lib/schemata-einsetzen.js), mit und ohne Module.
   Bereiche, öffentliche Felder, Sprachen, Rechtsräume und Prüfmodule kommen aus den Registermodulen (tools/lib/studio-register.js), ebenso
   mit und ohne Module: mit `pflicht` aus dem Modulordner desselben Stands, sonst aus tools/ dieses Baums (oder `registerOrdner`).

   Regeln:
   - Ein Studio ohne die Region (ältere Fassung, Inhalte noch im Code) oder mit schon gefüllter Region geht unverändert durch.
   - `pflicht: true` (Auslieferung): fehlt das Inhaltsmodul oder jedes Beispielmodul, bricht der Schritt ab.
   - Ohne Module (öffentlicher Zuschnitt, `pflicht` aus) bleibt die Region leer: das Studio startet ohne Beispiele und ohne Fehler.

   Aufruf: node tools/lib/studio-fertigen.js --ziel <datei.html>   (mit den Modulen, die im Baum liegen)
   ═══════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { cspNachBau } = require('./csp-nach-bau.js');
const { schemataEinsetzen } = require('./schemata-einsetzen.js');
const { registerEinsetzen, registerLeer, registerLesen, markupOffen, JURISDICTION } = require('./studio-register.js');
const { demandBlock, LIST_FILE: SOURCE_LIST } = require('./source-files.js');
const A = require('./app-angaben.js');
const AL = require('./ab-werk-listen.js');
const { schriftEinsetzen, QUELLE_IM_ORDNER: PDF_SCHRIFT_DATEI } = require('../studio-pdf-schrift-bauen.js');
const T = require('../build-studio-textsatz.js');
const { kernMitBibliotheken, ordnerNebenModulen } = require('./bibliotheken-einsetzen.js');

const REPO = path.join(__dirname, '..', '..');
const BEGIN = '/* STUDIO-INHALTE:BEGIN — eingesetzt von tools/lib/studio-fertigen.js aus den Studio-Modulen; in der Quelldatei leer */';
const ENDE = '/* STUDIO-INHALTE:END */';
const LEER = 'const STUDIO_INHALT = Object.freeze({});';
const INHALT_DATEI = 'studio-inhalt-modul.json';
const BEISPIELE = /^studio-beispiele-([a-z]{2,3}(?:-[a-z0-9]+)?)-modul\.json$/;
const BRANDING_DATEI = 'studio-branding-modul.json';
const ERSCHEINUNG_DATEI = 'erscheinung/erscheinungsbild-studio-modul.json';   // relativ zum Modulordner
const GRUNDSTIL_DATEI = 'erscheinung/grundstil/studio-grundstil-modul.json';   // relativ zum Modulordner
const RECHTSRAUM = JURISDICTION;
const FELDKATALOG_DATEI = 'studio-feldkatalog-modul.json';
const LISTEN_DATEI = path.basename(AL.MODUL_REL);   // die Schutzregeln der Gestaltung, dieselbe Quelle wie im Kern
const LIMITS_FILE = 'inhalt-module/product-intervals-inhalt-modul.json';   // how long a link is valid: the same module as in the kernel
const FORMAT_FILE = 'format-module/zuordnung-format-angaben-modul.json';   // which format fills the role keyedLink: the same row as in the kernel
// Felder des Inhaltsmoduls, die das Studio liest; alles andere (Kopf) bleibt draußen.
const INHALT_FELDER = Object.freeze(['codeListen', 'bereichCodesysteme', 'gruppen', 'anzeigenamen', 'anschriftKennungen', 'freiwilligeKennungen',
  'assistentRegister', 'assistentMuss', 'anfrageHinzu', 'vorlageAusgabeNachBereich', 'einfachWorte', 'beitragLizenztext']);
const RECHTSRAUM_FELDER = Object.freeze(['blattInstrumente', 'rechtsraumAuswahl', 'blattOhneEintrag', 'anfrageGrundlagen']);

function _lesen(datei) { return JSON.parse(fs.readFileSync(datei, 'utf8')); }

/** Ob ein Dateiname im Modulordner ein Modul des Studios ist (dieselben Namen, die moduleLesen liest). */
function istStudioModul(name) {
  return name === INHALT_DATEI || name === FELDKATALOG_DATEI || name === BRANDING_DATEI || name === ERSCHEINUNG_DATEI || name === GRUNDSTIL_DATEI || name === PDF_SCHRIFT_DATEI || name === LISTEN_DATEI || name === LIMITS_FILE || name === FORMAT_FILE || T.DATEI.test(name) || BEISPIELE.test(name) || RECHTSRAUM.test(name);
}

/* Was der Bau aus dem Ordner tools/ eines Stands braucht, damit das Studio hinausgeht: seine Module, das Register, die App-Angaben und die Prüfsummen
   der Quelldateien. Wer aus einem Commit baut, legt genau diese Dateien ab; eine neue Zutat steht nur hier. Der Name gilt
   ab tools/. Dazu die Prüfmodule, die das Register nennt. */
const ZUTATEN = /^(?:(?:studio-|rechtsraum-|app-beschreibung-)[a-z0-9-]+-modul\.json|marken\/[a-z0-9-]+-app-angaben-modul\.json)$/;
const SOURCE_LIST_NAME = SOURCE_LIST.slice('tools/'.length);
function istStudioZutat(name) { return ZUTATEN.test(name) || istStudioModul(name) || name === SOURCE_LIST_NAME; }

/** Die Module eines Ordners: { inhalt, beispiele: { <sprache>: modul }, rechtsraeume: [modul] }. */
function moduleLesen(ordner, oberflaecheOrdner) {
  const namen = fs.existsSync(ordner) ? fs.readdirSync(ordner).sort() : [];
  const inhaltPfad = path.join(ordner, INHALT_DATEI);
  const inhalt = fs.existsSync(inhaltPfad) ? _lesen(inhaltPfad) : null;
  if (inhalt && inhalt.modulTyp !== 'studioInhalt') throw new Error(INHALT_DATEI + ': modulTyp ist nicht studioInhalt');
  const beispiele = {};
  for (const n of namen) {
    const m = BEISPIELE.exec(n); if (!m) continue;
    const mod = _lesen(path.join(ordner, n));
    if (mod.modulTyp !== 'studioBeispiele' || mod.sprache !== m[1]) throw new Error(n + ': modulTyp studioBeispiele mit sprache ' + m[1] + ' erwartet');
    beispiele[m[1]] = mod;
  }
  const rechtsraeume = namen.filter((n) => RECHTSRAUM.test(n)).map((n) => _lesen(path.join(ordner, n))).filter((m) => m && m.modulTyp === 'rechtsraumStudio');
  const fkPfad = path.join(ordner, FELDKATALOG_DATEI);
  const feldkatalog = fs.existsSync(fkPfad) ? _lesen(fkPfad) : null;
  if (feldkatalog && (feldkatalog.modulTyp !== 'studioFeldkatalog' || !Array.isArray(feldkatalog.zeilen) || !feldkatalog.zeilen.every((e) => e && Array.isArray(e.zeile) && 'nach' in e)
    || !(feldkatalog.bereiche === undefined || (Array.isArray(feldkatalog.bereiche) && feldkatalog.bereiche.every((b) => b && typeof b.id === 'string' && b.id))))) {
    throw new Error(FELDKATALOG_DATEI + ': modulTyp studioFeldkatalog mit zeilen { nach, zeile } und bereiche [{ id, label, namen }] erwartet');
  }
  return { inhalt, beispiele, rechtsraeume, feldkatalog, oberflaeche: oberflaecheLesen(oberflaecheOrdner || ordner) };
}

/** Gestaltung, Marke und Oberflächentexte: jedes Modul an seinem eigenen modulTyp erkannt, fehlende Dateien fehlen in der Liste. */
function oberflaecheLesen(ordner) {
  const eins = (datei, typ) => {
    const p = path.join(ordner, datei);
    if (!fs.existsSync(p)) return [];
    const m = _lesen(p);
    if (!m || m.modulTyp !== typ) throw new Error(datei + ': modulTyp ' + typ + ' erwartet');
    return [m];
  };
  return [...eins(ERSCHEINUNG_DATEI, 'erscheinungsbild-studio'), ...eins(BRANDING_DATEI, 'branding'), ...(fs.existsSync(ordner) ? T.studioModule(ordner) : [])];
}

/* Die beiden Stilelemente des Studios stehen in der Quelle leer. Ihr Text kommt aus dem Modul grundstil-studio: die Regeln, die kein
   Erscheinungsbild-Modul tragen darf, und das Schutz-CSS. Bei `pflicht` geht kein Studio ohne sie hinaus. Gefüllte Elemente (eine
   ältere Quelle, ein Erzeugnis) bleiben unverändert. */
const GRUNDSTIL_ELEMENTE = Object.freeze({ geruest: '\n<style id="studio-stil">\n', schutz: '\n<style id="schutz-stil">\n' });
// Fokus, Warnung, Herkunft und Pflichtzeichen: ohne sie ist der Text beschnitten.
const GRUNDSTIL_PFLICHT = Object.freeze({
  schutz: [/(^|\})\s*:focus-visible\s*\{[^}]*outline:\s*medium solid/],
  geruest: [/\.meldung\.warn, #pr-warnungen\s*\{[^}]*background:/, /\.herkunft-satz\s*\{/, /\.skip-link:focus\s*\{/, /\.muss::after\s*\{[^}]*content:/],
});
function grundstilFunde(modul) {
  if (!modul || modul.modulTyp !== 'grundstil-studio') return ['modulTyp grundstil-studio erwartet'];
  const funde = Object.keys(modul).filter((k) => !['modulTyp', 'id', 'geruest', 'schutz'].includes(k)).map((k) => 'unbekannter Schlüssel ' + k);
  for (const k of Object.keys(GRUNDSTIL_ELEMENTE)) {
    if (typeof modul[k] !== 'string' || !modul[k].trim() || !modul[k].endsWith('\n')) { funde.push(k + ' fehlt oder ist leer'); continue; }
    if (/<\/?(style|script)|<!--/i.test(modul[k])) funde.push(k + ' trägt HTML');
    const css = modul[k].replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of GRUNDSTIL_PFLICHT[k]) if (!m.test(css)) funde.push(k + ' ohne Pflichtregel ' + m.source);
  }
  return funde;
}
function grundstilEinsetzen(text, opt) {
  const o = opt || {};
  const leer = Object.values(GRUNDSTIL_ELEMENTE).filter((marke) => text.includes(marke + '</style>'));
  if (!leer.length) return text;
  if (leer.length !== 2) throw new Error('studio-fertigen: nur eines der Stilelemente studio-stil und schutz-stil ist leer, nicht gebaut.');
  const pfad = path.join(o.ordner || path.join(REPO, 'tools'), GRUNDSTIL_DATEI);
  if (!o.modul && !fs.existsSync(pfad)) {
    if (o.pflicht) throw new Error('studio-fertigen: ' + GRUNDSTIL_DATEI + ' fehlt — das Studio geht ohne Schutz-CSS nicht hinaus.');
    return text;
  }
  const modul = o.modul || _lesen(pfad);
  const funde = grundstilFunde(modul);
  if (funde.length) throw new Error('studio-fertigen: das Grundstil-Modul verletzt die Regeln, nicht gebaut:\n  ' + funde.join('\n  '));
  for (const k of Object.keys(GRUNDSTIL_ELEMENTE)) {
    const marke = GRUNDSTIL_ELEMENTE[k], i = text.indexOf(marke) + marke.length;
    text = text.slice(0, i) + modul[k] + text.slice(i);
  }
  return text;
}
/** Die Studio-Quelle mit eingesetztem Grundstil, für Proben, die seine Regeln lesen (sonst unverändert). */
const mitStudioGrundstil = (html) => grundstilEinsetzen(html);

const _html = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/* Texte, die ohne Skript da sein müssen: der Seitentitel (Name der Marke und „Studio“) und der Hinweis der gesicherten Kopie, je Sprache
   ein Absatz in der Reihenfolge der Module. Ohne Modul bleiben die Plätze leer; bei `pflicht` bricht der Bau ab. */
function kopfTexteEinsetzen(text, module, pflicht) {
  const saetze = module.filter((m) => m.modulTyp === 'textsatz'), marke = module.find((m) => m.modulTyp === 'branding');
  const studio = (saetze.find((m) => m.texte['studio:studio.text']) || { texte: {} }).texte['studio:studio.text'];
  const kopien = saetze.filter((m) => m.texte['studio:kopie.titel'] && m.texte['studio:kopie.text']);
  const setzen = (t, platz, inhalt, freiwillig) => {
    const re = new RegExp('( data-bau="' + platz + '">)[^<]*(</)');
    if (!re.test(t)) return t;
    if (!inhalt && pflicht && !freiwillig) throw new Error('studio-fertigen: kein Text für „' + platz + '“ in den Modulen des Studios.');
    return t.replace(re, (m, a, b) => a + inhalt + b);
  };
  const bild = module.find((m) => m.modulTyp === 'erscheinungsbild-studio');
  const kopieStil = String((bild && bild.stil && bild.stil['studio-kopie']) || '').replace(/\/\*[\s\S]*?\*\//g, '').trim();
  const mitStil = setzen(text, 'kopieStil', kopieStil.includes('<') ? '' : kopieStil, true);
  // Die Sprache der Seite, bis das Skript läuft: die erste mit Studio-Texten.
  const mitSprache = saetze.length ? mitStil.replace(/<html lang="und" data-t-lang>/, () => '<html lang="' + _html(saetze[0].sprache) + '" dir="' + require('./app-angaben.js').writingDirection(saetze[0]) + '" data-t-lang>') : mitStil;
  const mitTitel = setzen(mitSprache, 'titel', marke && marke.name && studio ? _html(marke.name + ' ' + studio) : '');
  return setzen(mitTitel, 'gesicherteKopie', kopien.length ? '<strong>' + _html(kopien.map((m) => m.texte['studio:kopie.titel']).join(' · ')) + '</strong>'
    + kopien.map((m) => '<p lang="' + _html(m.sprache) + '">' + _html(m.texte['studio:kopie.text']) + '</p>').join('') : '');
}

/** Der Wert von STUDIO_INHALT aus den Modulen (rein, ohne Datei). */
function inhaltBauen(module) {
  const aus = {};
  if (module.inhalt) for (const f of INHALT_FELDER) if (module.inhalt[f] !== undefined) aus[f] = module.inhalt[f];
  for (const f of RECHTSRAUM_FELDER) {
    const alle = [];
    for (const r of module.rechtsraeume) if (Array.isArray(r[f])) alle.push(...r[f]);
    if (alle.length) aus[f] = alle;
  }
  if (module.feldkatalog && module.feldkatalog.zeilen.length) aus.feldkatalog = module.feldkatalog.zeilen;
  if (module.feldkatalog && (module.feldkatalog.bereiche || []).length) aus.zielBereiche = module.feldkatalog.bereiche;
  if ((module.oberflaeche || []).length) aus.module = module.oberflaeche;
  const spr = Object.keys(module.beispiele).sort();
  if (spr.length) {
    aus.beispiele = {};
    for (const s of spr) {
      const b = module.beispiele[s];
      aus.beispiele[s] = { vorlagen: b.vorlagen || {}, assistent: b.assistent || {}, anfrage: b.anfrage || {} };
    }
  }
  return aus;
}

// JSON in einem Skriptblock: `</` und die beiden Zeilentrenner, die JavaScript als Zeilenende liest, maskiert.
function _jsonImSkript(wert) {
  return JSON.stringify(wert).replace(/<\//g, '<\\/').replace(new RegExp('\\u2028', 'g'), '\\u2028').replace(new RegExp('\\u2029', 'g'), '\\u2029');
}

/** Ob die Quelle die leere Region trägt (nur dann wird gefertigt). */
function regionLeer(text) {
  const a = text.indexOf(BEGIN), e = text.indexOf(ENDE);
  if (a < 0 || e < a) return false;
  return text.slice(a + BEGIN.length, e).trim() === LEER;
}

/**
 * Setzt Schemata, Register und Module in die leeren Regionen und rechnet die CSP nach.
 * @param {string} text  Quelltext des Studios
 * @param {{modulOrdner?: string, schemaOrdner?: string, registerOrdner?: string, oberflaecheOrdner?: string, pflicht?: boolean, module?: object}} [opt]  schemaOrdner: docs/template-generator
 *   desselben Stands wie `text`; ohne Angabe der dieses Baums
 */
/* Welche Texte (T, TQ, studioFehler, data-t) und welche Angaben --st-… das Skript des Studios nennt und kein Modul trägt. Ein Text genügt in einer
   Sprache: Prüfmeldungen gibt es nur in der Quellsprache. Zusammengesetzte Namen (…-grad- + Name) prüft diese Stelle nicht. */
function angabenFehlen(text, module) {
  const texte = new Set(module.filter((m) => m.modulTyp === 'textsatz').flatMap((m) => Object.keys(m.texte || {})));
  const stil = module.filter((m) => m.modulTyp === 'erscheinungsbild-studio').flatMap((m) => Object.values(m.stil || {})).join('\n');
  const kennungen = [...text.matchAll(/(?:\b(?:TQ?|studioFehler)\('|\sdata-t=")(studio:[\w.-]+)['"]/g)].map((m) => m[1]).filter((k) => !texte.has(k));
  const angaben = [...text.matchAll(/'(--st-[\w-]*\w)'/g)].map((m) => m[1]).filter((n) => !stil.includes(n + ':'));
  return [...new Set(kennungen.concat(angaben))];
}
/* Texte (studio:…) und Adressen der Fußzeile, die das Register nennt und kein Modul trägt. */
function registerLuecken(register, module) {
  const texte = new Set(module.filter((m) => m.modulTyp === 'textsatz').flatMap((m) => Object.keys(m.texte || {})));
  const adressen = Object.assign({}, ...module.filter((m) => m.modulTyp === 'branding').map((m) => ({ ...m.adressenJeSprache, ...m.adressen })));
  const genannt = [];
  const gehen = (w) => { if (typeof w === 'string') { if (/^studio:[\w.-]+$/.test(w)) genannt.push(w); } else if (w && typeof w === 'object') Object.values(w).forEach(gehen); };
  gehen(register);
  return [...new Set(genannt.filter((k) => !texte.has(k)).concat((register.footerLinks || []).filter((l) => !adressen[l.brand]).map((l) => l.brand)))];
}
function studioFertigen(text, opt) {
  if (typeof text !== 'string') return text;
  const o = opt || {};
  text = kernMitBibliotheken(text, { ordner: ordnerNebenModulen(o.modulOrdner) });   // Fremdbibliotheken zuerst; ohne Platz unverändert
  // Grundstil, Schrift und App-Angaben gehören zur Oberfläche: aus deren Ordner, wenn sie dort liegen, sonst aus dem Modulordner.
  const ordnerMit = (datei) => (o.oberflaecheOrdner && fs.existsSync(path.join(o.oberflaecheOrdner, datei)) ? o.oberflaecheOrdner : o.modulOrdner || path.join(REPO, 'tools'));
  text = grundstilEinsetzen(text, { ordner: ordnerMit(GRUNDSTIL_DATEI), pflicht: o.pflicht });
  text = schriftEinsetzen(text, { ordner: ordnerMit(PDF_SCHRIFT_DATEI), pflicht: o.pflicht });
  // Die Schutzregeln der Gestaltung, vom festen Pfad desselben Stands. Fehlen sie dort, bleibt die Region leer und das Studio nimmt kein
  // Erscheinungsbild an; ein Studio, das hinausgeht, entsteht ohne sie nicht.
  if (AL.zustand(text).leer.length) {
    const quelle = path.join(ordnerMit(LISTEN_DATEI), LISTEN_DATEI);
    if (fs.existsSync(quelle)) text = AL.listenFuellen(text, { modul: JSON.parse(fs.readFileSync(quelle, 'utf8')) });
    else if (o.pflicht) throw new Error('studio-fertigen: ' + LISTEN_DATEI + ' fehlt — das Studio geht ohne seine Schutzregeln nicht hinaus.');
  }
  const mitModulen = _moduleEinsetzen(schemataEinsetzen(text, o.schemaOrdner), o);
  const registerOrdner = o.registerOrdner || (o.pflicht ? o.modulOrdner : undefined);
  const fertig = registerEinsetzen(mitModulen, registerOrdner);
  // The description of the PDF sheet comes with the register; without a mandatory part nothing is built, as in the core and the reading app.
  if (registerLeer(mitModulen)) require('./produkt-text-erzeugen.js')._sheetMandatoryCheck(mitModulen, [{ modulTyp: 'inhalt', inhalt: 'sheet-studio', eintraege: registerLesen(registerOrdner).sheetStudio }], 'studio-fertigen');
  /* Was das Register nennt, muss in den Modulen stehen: jeder Text im Sprachmodul, jede Adresse der Fußzeile im Marken-Modul. */
  if (o.pflicht && registerLeer(mitModulen) && text.includes('STUDIO_INHALT.module')) {
    const module = (o.module && o.module.oberflaeche) || oberflaecheLesen(o.oberflaecheOrdner || o.modulOrdner || path.join(REPO, 'tools'));
    const fehlt = registerLuecken(registerLesen(registerOrdner), module);
    if (fehlt.length) throw new Error('studio-fertigen: das Register des Studios nennt, was in keinem Modul steht: ' + fehlt.join(', '));
  }
  const neu = fertig === text ? text : cspNachBau(fertig);
  // Am fertigen Text: keine Region des Studios bleibt leer.
  if (o.pflicht) {
    const leer = [...neu.matchAll(/\/\* (STUDIO-[A-Z-]+):BEGIN[^\n]*\*\/\nconst [A-Z_]+ = (?:Object\.freeze\((?:\{\}|\[\])\)|\{\}|\[\]|null);/g)].map((m) => m[1]);
    leer.push(...markupOffen(neu));
    // Die gezeichneten Zeilen des Antrags (U2-ADR-498): ihr Block steht genau einmal da, mit der Prüfsumme der Liste desselben Stands.
    if (/\bangabenZeilen\(/.test(neu)) {
      const liste = [o.modulOrdner, path.join(REPO, 'tools')].filter(Boolean).map((f) => path.join(f, SOURCE_LIST_NAME)).find((f) => fs.existsSync(f));
      demandBlock(neu, 'HERAUSGEBER_FORM', liste ? fs.readFileSync(liste, 'utf8') : null);
    }
    if (leer.length) throw new Error('studio-fertigen: im fertigen Text leer: ' + leer.join(', ') + ' — das Studio geht so nicht hinaus.');
  }
  // Die Icons aus den App-Angaben (22.12.2026). Ohne `pflicht` bleibt der Bereich leer, wenn der Modulordner keine trägt.
  const toolsOrdner = ordnerMit(A.APP_ANGABEN_DATEIEN[0]);
  if (!o.pflicht && !A.APP_ANGABEN_DATEIEN.every((d) => fs.existsSync(path.join(toolsOrdner, d)))) return neu;
  return A.seiteFertigen(neu, { toolsOrdner, datei: 'das Studio' });
}
/* How many days a link is valid, from the first folder that holds the module; 0 without it. More than the build allows is refused, as in the kernel. */
function linkValidDays(folders) {
  const file = folders.filter(Boolean).map((f) => path.join(f, LIMITS_FILE)).find((f) => fs.existsSync(f));
  const days = file ? (_lesen(file).eintraege || {}).linkValidDays : 0;
  if (!days) return 0;
  const most = require('./produkt-text-erzeugen.js').PRODUCT_LIMITS_MOST.linkValidDays;
  if (!Number.isInteger(days) || days < 1 || days > most) throw new Error('studio-fertigen: linkValidDays is a whole number of days, at most ' + most + ', not built.');
  return days;
}
/* The format of a link that carries the key: the role keyedLink of the row called-formats, the same row as in the kernel. The format has to know every
   task that the studio asks of it, else the first link of a person would show the misspelt name. '' without the module. */
function linkFormat(text, folders) {
  const file = folders.filter(Boolean).map((f) => path.join(f, FORMAT_FILE)).find((f) => fs.existsSync(f));
  if (!file) return '';
  const format = ((_lesen(file).zeilen || {})['called-formats'] || {}).keyedLink;
  if (typeof format !== 'string' || !/^[a-z0-9-]+$/.test(format)) throw new Error('studio-fertigen: ' + FORMAT_FILE + ': called-formats names no format for the role keyedLink, not built.');
  const missing = [...text.matchAll(/linkFunction\('([a-z-]+)'\)/g)].map((m) => format + '.' + m[1]).filter((name) => !text.includes("'" + name + "':"));
  if (missing.length && !/const KEYED_LINK = null;/.test(text)) throw new Error('studio-fertigen: ' + FORMAT_FILE + ': called-formats.keyedLink has no function ' + [...new Set(missing)].sort().join(', ') + ', not built.');
  return format;
}
function _moduleEinsetzen(text, o) {
  if (!regionLeer(text)) return text;
  const module = o.module || moduleLesen(o.modulOrdner || path.join(REPO, 'tools'), o.oberflaecheOrdner);
  if (o.pflicht) {
    if (!module.inhalt) throw new Error('studio-fertigen: ' + INHALT_DATEI + ' fehlt — das Studio geht ohne seine Inhalte nicht hinaus.');
    if (!Object.keys(module.beispiele).length) throw new Error('studio-fertigen: kein studio-beispiele-<sprache>-modul.json — das Studio geht ohne Beispiele nicht hinaus.');
    // Nur ein Studio, dessen Quelle die Felder aus Vorlagen erwartet (seit 18.12.2026), braucht das Modul; ein älterer Stand trägt sie selbst.
    if (!module.feldkatalog && text.includes('STUDIO_INHALT.feldkatalog')) throw new Error('studio-fertigen: ' + FELDKATALOG_DATEI + ' fehlt — das Studio geht ohne die Felder aus Vorlagen nicht hinaus.');
  }
  if (o.pflicht && text.includes('STUDIO_INHALT.module')) {
    for (const typ of ['erscheinungsbild-studio', 'branding', 'textsatz']) {
      if (!(module.oberflaeche || []).some((m) => m.modulTyp === typ)) throw new Error('studio-fertigen: kein Modul ' + typ + ' — das Studio geht ohne Gestaltung, Marke und Texte nicht hinaus.');
    }
    const fehlt = angabenFehlen(text, module.oberflaeche);
    if (fehlt.length) throw new Error('studio-fertigen: das Studio nennt Texte oder Gestaltungsangaben, die in keinem Modul stehen: ' + fehlt.join(', '));
    // Die Maße des PDFs ebenso (23.12.2026); den schlichten Satz ohne Maße gibt es nur zur Laufzeit.
    const bilder = module.oberflaeche.filter((m) => m.modulTyp === 'erscheinungsbild-studio');
    const bild = bilder.find((m) => m.pdf && m.pdf.masse) || bilder[0], P = require('./produkt-text-erzeugen.js');
    P._pdfMassePflicht(text, bild, 'studio-fertigen');
    P._pdfSignsInFonts(text, bild, 'studio-fertigen');
  }
  text = kopfTexteEinsetzen(text, module.oberflaeche || [], o.pflicht && text.includes('STUDIO_INHALT.module'));
  const wert = inhaltBauen(o.ohneOberflaeche ? Object.assign({}, module, { oberflaeche: [] }) : module);
  if (text.includes('STUDIO_INHALT.linkValidDays')) {
    const days = linkValidDays([o.oberflaecheOrdner, o.modulOrdner || path.join(REPO, 'tools')]);
    if (days) wert.linkValidDays = days;
    else if (o.pflicht) throw new Error('studio-fertigen: ' + LIMITS_FILE + ' with linkValidDays is missing — the studio does not go out without the end of a link.');
  }
  if (text.includes('STUDIO_INHALT.linkFormat')) {
    const format = linkFormat(text, [o.oberflaecheOrdner, o.modulOrdner || path.join(REPO, 'tools')]);
    if (format) wert.linkFormat = format;
    else if (o.pflicht) throw new Error('studio-fertigen: ' + FORMAT_FILE + ' with called-formats.keyedLink is missing — the studio does not go out without the format of a link.');
  }
  if (!Object.keys(wert).length) return text;
  const a = text.indexOf(BEGIN) + BEGIN.length, e = text.indexOf(ENDE);
  return text.slice(0, a) + '\nconst STUDIO_INHALT = Object.freeze(' + _jsonImSkript(wert) + ');\n' + text.slice(e);
}

/** Datei lesen und gefertigt zurückgeben (Proben). */
function studioGefertigtLesen(quelle, opt) {
  return studioFertigen(fs.readFileSync(quelle || path.join(REPO, 'vivodepot-studio.html'), 'utf8'), opt);
}

/* Ein eigenes Temp-Verzeichnis je Prozess, beim Prozessende entfernt. */
let _gefertigtOrdner = null;
function gefertigtOrdner() {
  if (!_gefertigtOrdner) {
    const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-studio-gefertigt-'));
    process.once('exit', () => fs.rmSync(ordner, { recursive: true, force: true }));
    _gefertigtOrdner = ordner;
  }
  return _gefertigtOrdner;
}

/**
 * Pfad eines gefertigten Studios für die Browser-Proben (file://). Liegt neben einer Kopie des Ordners nicht, darum im
 * Temp-Verzeichnis, benannt nach dem Inhalt. Die Quelle `quelle` (Vorgabe: Studio im Baum) darf ein älterer Stand sein.
 */
function studioGefertigtPfad(quelle, opt) {
  const q = quelle || path.join(REPO, 'vivodepot-studio.html');
  const text = studioGefertigtLesen(q, opt);
  const ordner = gefertigtOrdner();
  const ziel = path.join(ordner, 'studio-' + crypto.createHash('sha256').update(text).digest('hex').slice(0, 16) + '.html');
  if (!fs.existsSync(ziel)) { const tmp = ziel + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, text); fs.renameSync(tmp, ziel); }
  return ziel;
}
function studioGefertigtUrl(quelle, opt) { return 'file://' + studioGefertigtPfad(quelle, opt); }

module.exports = { registerLuecken, istStudioZutat, angabenFehlen, FELDKATALOG_DATEI, LIMITS_FILE, FORMAT_FILE, mitStudioGrundstil, grundstilEinsetzen, GRUNDSTIL_DATEI, oberflaecheLesen, studioFertigen, studioGefertigtLesen, studioGefertigtPfad, studioGefertigtUrl, moduleLesen, inhaltBauen, regionLeer, istStudioModul, BEGIN, ENDE, LEER };

if (require.main === module) {
  const i = process.argv.indexOf('--ziel');
  if (i < 0 || !process.argv[i + 1]) { console.error('Aufruf: node tools/lib/studio-fertigen.js --ziel <datei.html>'); process.exit(1); }
  fs.writeFileSync(path.resolve(process.argv[i + 1]), studioGefertigtLesen());
  console.log('geschrieben: ' + path.resolve(process.argv[i + 1]));
}
