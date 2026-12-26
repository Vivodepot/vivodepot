#!/usr/bin/env node
'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════
   issuer-fertigen.js — der Aussteller bekommt Texte, Gestaltung und Marke aus Modulen, nicht aus der Quelldatei
   ───────────────────────────────────────────────────────────────────────────────────────────────
   In vivodepot-vc-issuer.html stehen zwei Regionen leer: ISSUER-ERSCHEINUNG (CSS) und ISSUER-MODULE (Daten im Skript); das Markup
   nennt nur Kennungen (data-t, data-t-ph, data-b, data-tb, data-tb-aria). Dieser Schritt setzt ein, was das Rezept nennt, und rechnet
   danach die CSP-Hashes nach (tools/lib/csp-nach-bau.js). Muster: tools/lib/studio-fertigen.js.

   Das Rezept ist eine Datei issuer-<name>.json im Modulordner mit modulTyp issuerAbWerk, erkannt am modulTyp:
     textsaetze         Pfade der Textsatz-Module; der erste ist die Sprache ab Werk
     beischriftSprache  Sprache der zweiten Beschriftung (leer: keine)
     erscheinungsbild   Pfad eines Moduls mit modulTyp erscheinungsbild-issuer
     schriften          Pfad eines Erscheinungsbild-Moduls, dessen Bildschirmschriften eingebettet werden (leer: Schrift des Geräts);
                        die Schriftdaten stehen nur dort, nicht noch einmal im Modul des Ausstellers
     marke              Pfad eines Marken-Moduls (name, domain)
     commonPasswords    Pfad des Moduls mit den verbreiteten Passwörtern (words)
     letterLookalikes   Pfad des Moduls mit den Buchstaben anderer Schriften, die einem lateinischen ähnlich sehen (letters aus Unicode, ownLetters eigene);
                        ohne es gilt in der Kennung des Hauses jeder Buchstabe einer anderen Schrift als ähnlich
     nachweisStandardkontext  der JSON-LD-Kontext des W3C, den VC Data Model 2.0 an erster Stelle verlangt
     nachweisKontext    eigener JSON-LD-Kontext der ausgestellten Nachweise; Kennung im Nachweis, unabhängig von der Marke
     checkMethods       wie die Stelle vor der Ausstellung geprüft wird: je Methode `id` (steht im Zertifikat) und `text` (Beschriftung);
                        die Ausstellungswerkzeuge (tools/lib/anbieterpruefung.js) lesen dieselbe Liste
     issuerId           Kennung (DID) der ausstellenden Institution; ohne sie bleibt das Feld leer, und es wird nichts ausgestellt
   Eine neue Sprache oder eine neue Marke ist ein neues Modul und seine Zeile im Rezept; die Quelldatei ändert sich dafür nicht.

   Das Schema der Einreichung kommt aus docs/template-generator/ (tools/lib/schemata-einsetzen.js), mit und ohne Rezept; ebenso die
   Prüfung des Zeitraums eines Nachweises aus crypto/ (tools/lib/source-files.js), dieselbe Datei wie in Kern, Lese-App und Studio.

   Regeln:
   - Eine Datei ohne die leeren Regionen (ältere Fassung, schon gefertigt) geht unverändert durch.
   - Ohne Rezept bleibt die Datei leer: Der Aussteller startet und zeigt die Kennungen. Mit `pflicht` bricht der Schritt ab.
   - Der Text steht nach dem Fertigen schon im Markup. Ein Hinweis, der ohne Skriptlauf dastehen muss, tut es damit.

   Aufruf:  node tools/lib/issuer-fertigen.js --ziel <datei.html> [--rezept <datei.json>] [--module <ordner>]
   ═══════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { cspNachBau } = require('./csp-nach-bau.js');
const { schemataEinsetzen, leereSchemata } = require('./schemata-einsetzen.js');
const A = require('./app-angaben.js');
const { commonPasswordsValid } = require('./seite-fertigen.js');
const { writingDirection } = require('./app-angaben.js');
const { insertSourceFiles } = require('./source-files.js');

const REPO = path.join(__dirname, '..', '..');
const QUELLE = path.join(REPO, 'vivodepot-vc-issuer.html');
const MODULORDNER = path.join(REPO, 'tools');
const REZEPT_TYP = 'issuerAbWerk';
const ERSCHEINUNG_TYP = 'erscheinungsbild-issuer';
const BEGIN = '/* ISSUER-MODULE:BEGIN — eingesetzt von tools/lib/issuer-fertigen.js aus den Modulen des Rezepts; in der Quelldatei leer */';
const ENDE = '/* ISSUER-MODULE:END */';
const LEER = 'const ISSUER_MODULE = Object.freeze({});';
const CSS_BEGIN = '/* ISSUER-ERSCHEINUNG:BEGIN — eingesetzt von tools/lib/issuer-fertigen.js aus dem Erscheinungsbild-Modul des Rezepts; in der Quelldatei leer */';
const CSS_ENDE = '/* ISSUER-ERSCHEINUNG:END */';

/* Der Platz im Struktur-Stil: wie der Zustand der Anbieterprüfung dasteht, der gerade gilt (`zustandAnzeige` im Erscheinungsbild-Modul).
   Solange er offen ist, bleiben alle Zustände verborgen; es steht nie ein falscher da. */
const ZUSTAND_PLATZ = '/* ISSUER-ZUSTAND */';
function zustandEinsetzen(text, modul) {
  if (!text.includes(ZUSTAND_PLATZ)) return text;
  if (!/^(?:inline|block|flex|grid)(?:-(?:block|flex|grid))?$/.test(modul.zustandAnzeige || '')) throw new Error('issuer-fertigen: dem Erscheinungsbild fehlt zustandAnzeige, der Zustand der Anbieterprüfung bliebe unsichtbar.');
  return text.replace(ZUSTAND_PLATZ, 'display:' + modul.zustandAnzeige + ';');
}

const _lesen = (datei) => JSON.parse(fs.readFileSync(datei, 'utf8'));

/** Pfad des Rezepts im Modulordner oder null. Zwei Rezepte sind ein Fehler. */
function rezeptFinden(ordner = MODULORDNER) {
  const namen = fs.existsSync(ordner) ? fs.readdirSync(ordner).filter((n) => /^issuer-[a-z0-9-]+\.json$/.test(n)).sort() : [];
  const treffer = namen.map((n) => path.join(ordner, n)).filter((d) => (_lesen(d) || {}).modulTyp === REZEPT_TYP);
  if (treffer.length > 1) throw new Error('issuer-fertigen: mehr als ein Rezept mit modulTyp ' + REZEPT_TYP + ' im Modulordner.');
  return treffer[0] || null;
}

/** Die Module eines Rezepts: { textsaetze, beischriftSprache, erscheinungsbild, marke, umschrift, nachweisStandardkontext, nachweisKontext }. */
function moduleLesen(rezeptPfad, ordner = MODULORDNER) {
  const r = _lesen(rezeptPfad);
  if (!r || r.modulTyp !== REZEPT_TYP) throw new Error('issuer-fertigen: modulTyp ' + REZEPT_TYP + ' erwartet: ' + path.basename(rezeptPfad));
  const holen = (z) => {
    const datei = path.resolve(ordner, z);
    if (!fs.existsSync(datei)) throw new Error('issuer-fertigen: das Rezept nennt ' + z + ', die Datei fehlt im Modulordner.');
    return _lesen(datei);
  };
  return { textsaetze: (r.textsaetze || []).map(holen), beischriftSprache: r.beischriftSprache || '', erscheinungsbild: r.erscheinungsbild ? holen(r.erscheinungsbild) : null,
    schriften: r.schriften ? (holen(r.schriften).schriften || []).filter((s) => s.woff2) : [],
    marke: r.marke ? holen(r.marke) : null, commonPasswords: r.commonPasswords ? holen(r.commonPasswords) : null, letterLookalikes: r.letterLookalikes ? holen(r.letterLookalikes) : null, umschrift: r.sprachRahmen ? holen(r.sprachRahmen).eintraege.umschrift : null, validityMonths: r.validityMonths === undefined ? null : r.validityMonths, checkMethods: r.checkMethods === undefined ? null : r.checkMethods, nachweisStandardkontext: r.nachweisStandardkontext === undefined ? '' : r.nachweisStandardkontext, nachweisKontext: r.nachweisKontext === undefined ? '' : r.nachweisKontext, issuerId: r.issuerId === undefined ? '' : r.issuerId };
}

const letterSignsValid = (list) => !!list && Object.keys(list).length > 0
  && Object.entries(list).every(([letter, signs]) => /^[a-z]$/.test(letter) && typeof signs === 'string' && /^[^\x00-\x7f]+$/.test(signs));
const letterLookalikesValid = (m) => m.modulTyp === 'letterLookalikes' && letterSignsValid(m.letters) && (m.ownLetters === undefined || letterSignsValid(m.ownLetters));
/* `letters` is Unicode data, `ownLetters` is what Vivodepot adds; the page compares with both. */
function letterLookalikesAll(m) {
  const own = m.ownLetters || {}, all = Object.assign({}, m.letters);
  for (const letter of Object.keys(own)) all[letter] = (all[letter] || '') + own[letter];
  return all;
}

/* Der eigene Nachweis-Kontext: eine https-Adresse als Text, nicht noch einmal die des W3C. Er steht in jedem signierten Nachweis und lässt
   sich danach nicht berichtigen; darum wird er hier geprüft und nicht nur gezählt. */
const W3C_KONTEXT = 'https://www.w3.org/ns/credentials/v2';
function nachweisKontextGueltig(k) {
  if (typeof k !== 'string' || !/^https:\/\/[^\s"'<>\\]+$/.test(k)) return false;
  let u; try { u = new URL(k); } catch { return false; }
  return u.hostname.includes('.') && !u.username && !u.password && u.href.replace(/\/+$/, '') !== W3C_KONTEXT;
}
/* The highest months of each kind (U2-ADR-038, U2-ADR-040, U2-ADR-172). A certificate cannot be called back, its end is the only way out; so a recipe
   may shorten these, never lengthen them, and names all four. */
const VALIDITY_MONTHS_MOST = Object.freeze({ provider: 18, authority: 120, issuingOffice: 12, testingOffice: 12 });
function validityMonthsValid(v) {
  return !!v && typeof v === 'object' && Object.keys(v).sort().join() === Object.keys(VALIDITY_MONTHS_MOST).sort().join()
    && Object.entries(VALIDITY_MONTHS_MOST).every(([kind, most]) => Number.isInteger(v[kind]) && v[kind] > 0 && v[kind] <= most);
}
/* The ways to check an office before a certificate. The id is signed into the certificate; the text is the label beside the choice. */
const checkMethodsValid = (list) => Array.isArray(list) && list.length > 0 && new Set(list.map((m) => (m || {}).id)).size === list.length
  && list.every((m) => m && /^[a-z][a-z0-9-]*$/.test(m.id) && /^issuer:[\w.-]+$/.test(m.text));
/* `<!-- ISSUER-MARKUP:checkMethods <name of the group> -->` on a line of its own becomes one choice per method. */
function checkMethodsMarkup(text, list) {
  return text.replace(/^([ \t]*)<!-- ISSUER-MARKUP:checkMethods ([A-Za-z]+) -->\n/gm, (all, indent, group) => list.map((m) => indent + '<label class="ap-methode"><input type="radio" name="'
    + group + '" value="' + m.id + '" data-ap="methode"><span data-t="' + m.text + '"></span><span class="ap-en" data-b="' + m.text + '"></span></label>\n').join(''));
}
const issuerIdValid = (id) => typeof id === 'string' && /^did:[a-z0-9]+:[A-Za-z0-9._:%-]+$/.test(id);
const _nameVon = (marke) => (marke && typeof marke.name === 'string' ? marke.name.trim() : '');

function _modulePruefen(m) {
  const sprachen = new Set();
  for (const t of m.textsaetze) {
    if (!t || t.modulTyp !== 'textsatz' || typeof t.sprache !== 'string' || !/^[a-z]{2,3}(-[A-Za-z0-9]+)*$/.test(t.sprache) || !t.texte || typeof t.texte !== 'object') throw new Error('issuer-fertigen: modulTyp textsatz mit sprache und texte erwartet.');
    if (sprachen.has(t.sprache)) throw new Error('issuer-fertigen: zwei Textsätze der Sprache ' + t.sprache + '.');
    sprachen.add(t.sprache);
  }
  if (m.beischriftSprache && !sprachen.has(m.beischriftSprache)) throw new Error('issuer-fertigen: kein Textsatz für die Beischrift-Sprache ' + m.beischriftSprache + '.');
  if (m.erscheinungsbild && m.erscheinungsbild.modulTyp !== ERSCHEINUNG_TYP) throw new Error('issuer-fertigen: modulTyp ' + ERSCHEINUNG_TYP + ' erwartet.');
  for (const s of m.schriften) if (!/^[A-Za-z0-9 ]+$/.test(s.familie || '') || !/^[1-9]00$/.test(String(s.gewicht)) || !/^(normal|italic)$/.test(s.stil || '') || !/^[A-Za-z0-9+/]+={0,2}$/.test(s.woff2 || '')) throw new Error('issuer-fertigen: eine Schrift nennt familie, gewicht (100 bis 900), stil und woff2 als base64.');
  if (m.marke && (m.marke.modulTyp !== 'branding' || !_nameVon(m.marke) || !/^[a-z0-9.-]+$/i.test(m.marke.domain || ''))) throw new Error('issuer-fertigen: modulTyp branding mit name und domain erwartet.');
  if (m.commonPasswords && !commonPasswordsValid(m.commonPasswords)) throw new Error('issuer-fertigen: modulTyp commonPasswords mit words in Kleinschreibung erwartet.');
  if (m.letterLookalikes && !letterLookalikesValid(m.letterLookalikes)) throw new Error('issuer-fertigen: modulTyp letterLookalikes expected, letters a to z with the signs of other scripts that look like them.');
  if (m.validityMonths && !validityMonthsValid(m.validityMonths)) throw new Error('issuer-fertigen: validityMonths names provider, authority, issuingOffice and testingOffice, each at most ' + JSON.stringify(VALIDITY_MONTHS_MOST) + '; the recipe says ' + JSON.stringify(m.validityMonths) + '.');
  if (m.checkMethods && !checkMethodsValid(m.checkMethods)) throw new Error('issuer-fertigen: checkMethods is a list of { id, text }, each id once; the recipe says ' + JSON.stringify(m.checkMethods) + '.');
  if (m.nachweisStandardkontext !== '' && m.nachweisStandardkontext !== W3C_KONTEXT) throw new Error('issuer-fertigen: nachweisStandardkontext ist genau ' + W3C_KONTEXT + '; im Rezept steht ' + JSON.stringify(m.nachweisStandardkontext) + '.');
  if (m.issuerId !== '' && !issuerIdValid(m.issuerId)) throw new Error('issuer-fertigen: issuerId is a DID; the recipe says ' + JSON.stringify(m.issuerId) + '.');
  if (m.nachweisKontext !== '' && !nachweisKontextGueltig(m.nachweisKontext)) throw new Error('issuer-fertigen: nachweisKontext ist eine https-Adresse, nicht die des W3C; im Rezept steht ' + JSON.stringify(m.nachweisKontext) + '.');
}

/** Das CSS eines Erscheinungsbild-Moduls: Grund-Tokens, dann Nacht und hoher Kontrast nach der Einstellung des Geräts, dann die Teile in
    ihrer Reihenfolge. Der hohe Kontrast steht zuletzt und nimmt zurück, was nur die Nacht setzt: Beide Einstellungen zugleich ergeben ihn. */
function cssBauen(modul) {
  const basis = modul.basis || {}, dunkel = modul.dunkel || {}, hochkontrast = modul.hochkontrast || {};
  const ebene = (media, t) => (Object.keys(t).length ? '@media (' + media + ') {\n' + tokens(':root', t) + '}\n' : '');
  const tokens = (sel, t) => (t && Object.keys(t).length ? sel + ' {\n' + Object.entries(t).map(([k, v]) => '  ' + k + ': ' + v + ';').join('\n') + '\n}\n' : '');
  const zurueck = Object.fromEntries(Object.keys(dunkel).filter((t) => t in basis).map((t) => [t, basis[t]]));
  const css = tokens(':root', basis) + ebene('prefers-color-scheme: dark', dunkel)
    + (Object.keys(hochkontrast).length ? ebene('prefers-contrast: more', Object.assign(zurueck, hochkontrast)) : '') + Object.values(modul.stil || {}).join('');
  if (/<\/style/i.test(css)) throw new Error('issuer-fertigen: das Erscheinungsbild schließt den Stilblock.');
  return css;
}

/** Die eingebetteten Schriften; die CSP des Ausstellers erlaubt Schriften nur als data:. */
function schriftenCss(schriften) {
  return schriften.map((s) => '@font-face { font-family: "' + s.familie + '"; font-weight: ' + s.gewicht + '; font-style: ' + s.stil + '; font-display: swap;\n'
    + '  src: url(data:font/woff2;base64,' + s.woff2 + ') format("woff2");\n}\n').join('');
}

const _html = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// JSON in einem Skriptblock: `</`, `<!--` und die Zeilentrenner, die JavaScript als Zeilenende liest, maskiert.
const _jsonImSkript = (w) => JSON.stringify(w).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, (z) => '\\u' + z.charCodeAt(0).toString(16));

/** Füllt die Kennungen im Markup. Dieselbe Regel wie textsatzAufMarkupAnwenden im Aussteller. */
function markupFuellen(text, m) {
  const abWerk = m.textsaetze[0], zweite = m.beischriftSprache && m.beischriftSprache !== abWerk.sprache ? m.textsaetze.find((t) => t.sprache === m.beischriftSprache) : null;
  const daten = { marke: m.marke ? m.marke.name : '', domain: m.marke ? m.marke.domain : '', issuerId: m.issuerId || '' };
  const fuellen = (s) => s.replace(/\{([A-Za-z0-9]+)\}/g, (g, n) => (Object.prototype.hasOwnProperty.call(daten, n) ? daten[n] : g));
  const T = (k) => (typeof abWerk.texte[k] === 'string' ? fuellen(abWerk.texte[k]) : k);
  const B = (k) => (zweite && typeof zweite.texte[k] === 'string' ? fuellen(zweite.texte[k]) : '');
  const beide = (k) => [T(k), B(k)].filter(Boolean).join(' · ');
  const reich = (s) => _html(s).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');
  const ein = (h) => h
    .replace(/(<([a-z0-9]+)\b[^<>]*\sdata-t="([^"]+)"[^<>]*>)[^<]*(<\/\2>)/g, (g, auf, tag, k, zu) => auf + (tag === 'title' ? _html(T(k)) : reich(T(k))) + zu)
    .replace(/(<([a-z0-9]+)\b[^<>]*\sdata-tb="([^"]+)"[^<>]*>)[^<]*(<\/\2>)/g, (g, auf, tag, k, zu) => auf + _html(beide(k)) + zu)
    .replace(/<([a-z0-9]+)\b([^<>]*\sdata-b="([^"]+)"[^<>]*)>[^<]*<\/\1>/g, (g, tag, at, k) => '<' + tag + (B(k) ? ' lang="' + zweite.sprache + '"' : '') + at + '>' + _html(B(k)) + '</' + tag + '>')
    .replace(/\sdata-t-ph="([^"]+)"/g, (g, k) => ' placeholder="' + _html(T(k)) + '"' + g)
    .replace(/\sdata-tb-aria="([^"]+)"/g, (g, k) => ' aria-label="' + _html(beide(k)) + '"' + g)
    .replace(/<html lang="und" data-t-lang>/, '<html lang="' + abWerk.sprache + '" dir="' + writingDirection(abWerk) + '" data-t-lang>')
    .replace(/<p data-t-lang /g, '<p lang="' + abWerk.sprache + '" data-t-lang ');
  // Skripte und Stile bleiben, wie sie sind.
  return text.split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->)/).map((t, i) => (i % 2 ? t : ein(t))).join('');
}

function _spanne(text, begin, ende) {
  const a = text.indexOf(begin), e = text.indexOf(ende);
  return a < 0 || e < a ? null : [a + begin.length, e];
}
/** Ob die Quelle die leeren Regionen trägt (nur dann wird gefertigt). */
function regionLeer(text) {
  const s = _spanne(text, BEGIN, ENDE), c = _spanne(text, CSS_BEGIN, CSS_ENDE);
  return !!s && !!c && text.slice(...s).trim() === LEER && !text.slice(...c).trim();
}

/**
 * Setzt Schema und Module in die leeren Regionen und ins Markup und rechnet die CSP nach.
 * @param {string} text Quelltext des Ausstellers
 * @param {{module?: object, rezept?: string, modulOrdner?: string, schemaOrdner?: string, pflicht?: boolean}} [opt]  schemaOrdner:
 *   docs/template-generator desselben Stands wie `text`; ohne Angabe der dieses Baums. Aus demselben Stand kommen die Quelldateien (tools/source-files.json)
 */
function issuerFertigen(text, opt) {
  if (typeof text !== 'string') return text;
  const o = opt || {};
  const stand = o.schemaOrdner ? path.resolve(o.schemaOrdner, '..', '..') : REPO;
  const lesen = (p) => { const d = path.join(stand, p); return fs.existsSync(d) ? fs.readFileSync(d, 'utf8') : null; };
  const mitSchema = schemataEinsetzen(insertSourceFiles(text, lesen), o.schemaOrdner);
  const neu = _moduleEinsetzen(mitSchema === text ? text : cspNachBau(mitSchema), o);
  // Die Icons aus den App-Angaben, wie beim Studio. Ohne `pflicht` bleibt der Bereich leer, wenn der Modulordner keine trägt.
  const toolsOrdner = o.modulOrdner || MODULORDNER;
  if (!o.pflicht && !A.APP_ANGABEN_DATEIEN.every((d) => fs.existsSync(path.join(toolsOrdner, d)))) return neu;
  return A.seiteFertigen(neu, { toolsOrdner, datei: 'der Aussteller' });
}
function _moduleEinsetzen(text, o) {
  if (!regionLeer(text)) return text;
  const ordner = o.modulOrdner || MODULORDNER;
  const rezept = o.module ? null : (o.rezept || rezeptFinden(ordner));
  if (!o.module && !rezept) {
    if (o.pflicht) throw new Error('issuer-fertigen: kein Rezept (modulTyp ' + REZEPT_TYP + ') im Modulordner — der Aussteller ginge ohne Texte und Gestaltung hinaus.');
    return text;
  }
  const m = Object.assign({ textsaetze: [], beischriftSprache: '', erscheinungsbild: null, schriften: [], marke: null, commonPasswords: null, letterLookalikes: null, nachweisStandardkontext: '', nachweisKontext: '', issuerId: '', validityMonths: null, checkMethods: null }, o.module || moduleLesen(rezept, ordner));
  _modulePruefen(m);
  if (m.marke) m.marke = Object.assign({}, m.marke, { name: _nameVon(m.marke) });   // Leerraum um den Namen gehört nicht in Texte und Nachweise
  const wert = {
    textsaetze: m.textsaetze.map((t) => ({ sprache: t.sprache, texte: t.texte })), beischriftSprache: m.beischriftSprache,
    marke: m.marke ? { name: m.marke.name, domain: m.marke.domain } : {},
  };
  if (m.commonPasswords) wert.commonPasswords = m.commonPasswords.words;
  if (m.letterLookalikes) wert.letterLookalikes = letterLookalikesAll(m.letterLookalikes);
  if (m.umschrift) wert.umschrift = m.umschrift;
  if (m.nachweisStandardkontext) wert.nachweisStandardkontext = m.nachweisStandardkontext;
  if (m.nachweisKontext) wert.nachweisKontext = m.nachweisKontext;
  if (m.issuerId) wert.issuerId = m.issuerId;
  if (m.validityMonths) wert.validityMonths = m.validityMonths;
  if (m.checkMethods) wert.checkMethods = m.checkMethods;
  let neu = text;
  const setzen = (begin, ende, inhalt) => { const [a, e] = _spanne(neu, begin, ende); neu = neu.slice(0, a) + '\n' + inhalt + '\n' + neu.slice(e); };
  setzen(BEGIN, ENDE, 'const ISSUER_MODULE = Object.freeze(' + _jsonImSkript(wert) + ');');
  if (m.erscheinungsbild) setzen(CSS_BEGIN, CSS_ENDE, schriftenCss(m.schriften) + cssBauen(m.erscheinungsbild).trimEnd());
  if (m.erscheinungsbild) neu = zustandEinsetzen(neu, m.erscheinungsbild);
  if (m.checkMethods) neu = checkMethodsMarkup(neu, m.checkMethods);
  if (m.textsaetze.length) neu = markupFuellen(neu, m);
  return cspNachBau(neu);
}

/** Was einer gefertigten Datei fehlt (leer = vollständig). Eine Fassung vor den Regionen trägt alles selbst und hat keine Mängel. */
function fertigMaengel(text) {
  const s = _spanne(text, BEGIN, ENDE), c = _spanne(text, CSS_BEGIN, CSS_ENDE);
  const maengel = leereSchemata(text).map((x) => 'das Schema aus ' + x.datei + ' fehlt');
  for (const t of text.matchAll(/SOURCE-FILE:BEGIN (\S+)[^\n]*\*\/\nconst [A-Z0-9_]+ = null;/g)) maengel.push('die Quelldatei ' + t[1] + ' fehlt');
  if (!s && !c) return maengel;
  if (!s || !c) return maengel.concat('eine der zwei Regionen fehlt');
  let m = {};
  try { m = JSON.parse(/Object\.freeze\(([\s\S]*)\);\s*$/.exec(text.slice(...s))[1]); } catch { maengel.push('die Region der Module ist nicht lesbar'); }
  if (!(m.textsaetze || []).length) maengel.push('kein Textsatz');
  if (!_nameVon(m.marke) || !m.marke.domain) maengel.push('keine Marke');
  if (text.includes('ISSUER_MODULE.commonPasswords') && !(m.commonPasswords || []).length) maengel.push('keine Liste verbreiteter Passwörter');
  if (text.includes('ISSUER_MODULE.letterLookalikes') && !letterLookalikesValid({ modulTyp: 'letterLookalikes', letters: m.letterLookalikes })) maengel.push('keine Liste ähnlicher Buchstaben');
  if (!m.nachweisKontext) maengel.push('kein Nachweis-Kontext');
  else if (!nachweisKontextGueltig(m.nachweisKontext)) maengel.push('der Nachweis-Kontext ist keine eigene https-Adresse');
  // Eine ältere Fassung trägt die Adresse des W3C im Skript und fragt nicht danach.
  else if (text.includes('ISSUER_MODULE.nachweisStandardkontext') && m.nachweisStandardkontext !== W3C_KONTEXT) maengel.push('kein W3C-Kontext');
  if (text.includes('ISSUER_MODULE.issuerId') && !issuerIdValid(m.issuerId)) maengel.push('keine Kennung der ausstellenden Institution');
  if (text.includes('ISSUER_MODULE.validityMonths') && !validityMonthsValid(m.validityMonths)) maengel.push('keine Laufzeit der Zertifikate');
  if (text.includes('ISSUER_MODULE.checkMethods') && !checkMethodsValid(m.checkMethods)) maengel.push('keine Methoden der Anbieterprüfung');
  if (!text.slice(...c).trim()) maengel.push('kein Erscheinungsbild');
  if (text.includes(ZUSTAND_PLATZ)) maengel.push('die Anzeige des Zustands der Anbieterprüfung');
  if (/<!-- NAVICON:BEGIN\b[^\n]*-->\n<!-- NAVICON:END -->/.test(text)) maengel.push('keine Icons');
  const markup = text.replace(/<script\b[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, '');
  const ohne = [...markup.matchAll(/\sdata-tb?="([^"]+)"[^<>]*>([^<]*)</g)].filter((t) => t[2].trim() === t[1]);
  if (ohne.length) maengel.push(ohne.length + ' Kennungen ohne Text, z. B. ' + ohne[0][1]);
  return maengel;
}

/** Datei lesen und gefertigt zurückgeben. */
function issuerGefertigtLesen(quelle, opt) { return issuerFertigen(fs.readFileSync(quelle || QUELLE, 'utf8'), opt); }

/* Ein eigenes Temp-Verzeichnis je Prozess, beim Prozessende entfernt. */
let _ordner = null;
/** Pfad eines gefertigten Ausstellers für die Browser-Proben (file://), benannt nach dem Inhalt. */
function issuerGefertigtPfad(quelle, opt) {
  if (!_ordner) {
    const o = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-issuer-gefertigt-'));
    process.once('exit', () => fs.rmSync(o, { recursive: true, force: true }));
    _ordner = o;
  }
  const text = issuerGefertigtLesen(quelle, opt);
  const ziel = path.join(_ordner, 'issuer-' + crypto.createHash('sha256').update(text).digest('hex').slice(0, 16) + '.html');
  if (!fs.existsSync(ziel)) { const tmp = ziel + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, text); fs.renameSync(tmp, ziel); }
  return ziel;
}
function issuerGefertigtUrl(quelle, opt) { return 'file://' + issuerGefertigtPfad(quelle, opt); }

module.exports = { issuerFertigen, issuerGefertigtLesen, issuerGefertigtPfad, issuerGefertigtUrl, rezeptFinden, moduleLesen, cssBauen, schriftenCss, markupFuellen, regionLeer, fertigMaengel,
  REZEPT_TYP, ERSCHEINUNG_TYP, BEGIN, ENDE, LEER, CSS_BEGIN, CSS_ENDE, ZUSTAND_PLATZ };

if (require.main === module) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  const ziel = arg('--ziel');
  if (!ziel) { console.error('Aufruf: node tools/lib/issuer-fertigen.js --ziel <datei.html> [--rezept <datei.json>] [--module <ordner>]'); process.exit(1); }
  fs.writeFileSync(path.resolve(ziel), issuerGefertigtLesen(null, { pflicht: true, rezept: arg('--rezept') ? path.resolve(arg('--rezept')) : undefined, modulOrdner: arg('--module') ? path.resolve(arg('--module')) : undefined }));
  console.log('geschrieben: ' + path.resolve(ziel));
}
