'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════
   seite-fertigen.js — eine Seite bekommt Texte, Gestaltung und Marke aus Modulen, nicht aus der Quelldatei
   ───────────────────────────────────────────────────────────────────────────────────────────────
   Der gemeinsame Fertigungsschritt für Seiten, deren Quelldatei leer ist: zwei leere Regionen (<NAME>-ERSCHEINUNG im Stilblock,
   <NAME>-MODULE im Skript) und Kennungen im Markup (data-t, data-t-ph, data-b, data-tb, data-w). Welche Seite, welche Dateinamen und
   welche Angaben, sagt der Aufrufer (heute tools/lib/teiler-fertigen.js). Danach werden die CSP-Hashes nachgerechnet
   (tools/lib/csp-nach-bau.js) und die Icons aus den App-Angaben gesetzt (tools/lib/app-angaben.js).

   Das Rezept ist eine Datei <praefix>-<name>.json im Modulordner, erkannt am modulTyp:
     textsaetze         Pfade der Textsatz-Module; der erste ist die Sprache ab Werk
     beischriftSprache  Sprache der zweiten Beschriftung (leer: keine)
     erscheinungsbild   Pfad des Erscheinungsbild-Moduls
     marke              Pfad eines Marken-Moduls (name, domain)
     commonPasswords    Pfad des Moduls mit den verbreiteten Passwörtern (words)
     dazu die Angaben, die der Aufrufer nennt (Zeichenketten; im Text als {name}, im Markup als data-w)
   Eine neue Sprache oder eine neue Marke ist ein neues Modul und seine Zeile im Rezept; die Quelldatei ändert sich dafür nicht.

   Regeln:
   - Eine Datei ohne die leeren Regionen (ältere Fassung, schon gefertigt) geht unverändert durch.
   - Ohne Rezept bleibt die Datei leer. Mit `pflicht` bricht der Schritt ab.
   - Der Text steht nach dem Fertigen schon im Markup, auch ohne Skriptlauf.
   ═══════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { cspNachBau } = require('./csp-nach-bau.js');
const A = require('./app-angaben.js');
const { insertSourceFiles } = require('./source-files.js');

const REPO = path.join(__dirname, '..', '..');
const MODULORDNER = path.join(REPO, 'tools');
const _lesen = (datei) => JSON.parse(fs.readFileSync(datei, 'utf8'));
const _html = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// JSON in einem Skriptblock: `</`, `<!--` und die Zeilentrenner, die JavaScript als Zeilenende liest, maskiert.
const _jsonImSkript = (w) => JSON.stringify(w).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, (z) => '\\u' + z.charCodeAt(0).toString(16));

/** Das CSS eines Erscheinungsbild-Moduls: Grund-Tokens, dann die Teile in ihrer Reihenfolge. */
function cssBauen(modul) {
  const basis = Object.entries(modul.basis || {});
  const css = (basis.length ? ':root {\n' + basis.map(([k, v]) => '  ' + k + ': ' + v + ';').join('\n') + '\n}\n' : '') + Object.values(modul.stil || {}).join('');
  if (/<\/style/i.test(css)) throw new Error('seite-fertigen: das Erscheinungsbild schließt den Stilblock.');
  return css;
}

function _spanne(text, begin, ende) {
  const a = text.indexOf(begin), e = text.indexOf(ende);
  return a < 0 || e < a ? null : [a + begin.length, e];
}

/* The words are compared with the password in lower case: an entry with a capital letter would never match. */
const commonPasswordsValid = (m) => !!m && m.modulTyp === 'commonPasswords' && Array.isArray(m.words) && m.words.length > 0
  && m.words.every((w) => typeof w === 'string' && w !== '' && w === w.toLowerCase());

/**
 * Die Fertigung einer Seite.
 * @param {{name: string, werkzeug: string, quelle: string, rezeptPraefix: string, rezeptTyp: string, erscheinungTyp: string, angaben: string[]}} c
 */
function seitenFertigung(c) {
  const fehler = (t) => new Error(c.rezeptPraefix + '-fertigen: ' + t);
  const BEGIN = '/* ' + c.name + '-MODULE:BEGIN — eingesetzt von ' + c.werkzeug + ' aus den Modulen des Rezepts; in der Quelldatei leer */';
  const ENDE = '/* ' + c.name + '-MODULE:END */';
  const LEER = 'const ' + c.name + '_MODULE = Object.freeze({});';
  const CSS_BEGIN = '/* ' + c.name + '-ERSCHEINUNG:BEGIN — eingesetzt von ' + c.werkzeug + ' aus dem Erscheinungsbild-Modul des Rezepts; in der Quelldatei leer */';
  const CSS_ENDE = '/* ' + c.name + '-ERSCHEINUNG:END */';
  const REZEPT_NAME = new RegExp('^' + c.rezeptPraefix + '-[a-z0-9-]+\\.json$');

  /** Pfad des Rezepts im Modulordner oder null. Zwei Rezepte sind ein Fehler. */
  function rezeptFinden(ordner = MODULORDNER) {
    const namen = fs.existsSync(ordner) ? fs.readdirSync(ordner).filter((n) => REZEPT_NAME.test(n)).sort() : [];
    const treffer = namen.map((n) => path.join(ordner, n)).filter((d) => (_lesen(d) || {}).modulTyp === c.rezeptTyp);
    if (treffer.length > 1) throw fehler('mehr als ein Rezept mit modulTyp ' + c.rezeptTyp + ' im Modulordner.');
    return treffer[0] || null;
  }

  /** Die Module eines Rezepts: { textsaetze, beischriftSprache, erscheinungsbild, marke } und die Angaben der Seite. */
  function moduleLesen(rezeptPfad, ordner = MODULORDNER) {
    const r = _lesen(rezeptPfad);
    if (!r || r.modulTyp !== c.rezeptTyp) throw fehler('modulTyp ' + c.rezeptTyp + ' erwartet: ' + path.basename(rezeptPfad));
    const holen = (z) => {
      const datei = path.resolve(ordner, z);
      if (!fs.existsSync(datei)) throw fehler('das Rezept nennt ' + z + ', die Datei fehlt im Modulordner.');
      return _lesen(datei);
    };
    const m = { textsaetze: (r.textsaetze || []).map(holen), beischriftSprache: r.beischriftSprache || '', erscheinungsbild: r.erscheinungsbild ? holen(r.erscheinungsbild) : null,
      marke: r.marke ? holen(r.marke) : null, commonPasswords: r.commonPasswords ? holen(r.commonPasswords) : null };
    for (const a of c.angaben) m[a] = r[a] || '';
    return m;
  }

  function _modulePruefen(m) {
    const sprachen = new Set();
    for (const t of m.textsaetze) {
      if (!t || t.modulTyp !== 'textsatz' || typeof t.sprache !== 'string' || !/^[a-z]{2,3}(-[A-Za-z0-9]+)*$/.test(t.sprache) || !t.texte || typeof t.texte !== 'object') throw fehler('modulTyp textsatz mit sprache und texte erwartet.');
      if (sprachen.has(t.sprache)) throw fehler('zwei Textsätze der Sprache ' + t.sprache + '.');
      sprachen.add(t.sprache);
    }
    if (m.beischriftSprache && !sprachen.has(m.beischriftSprache)) throw fehler('kein Textsatz für die Beischrift-Sprache ' + m.beischriftSprache + '.');
    if (m.erscheinungsbild && m.erscheinungsbild.modulTyp !== c.erscheinungTyp) throw fehler('modulTyp ' + c.erscheinungTyp + ' erwartet.');
    if (m.marke && (m.marke.modulTyp !== 'branding' || typeof m.marke.name !== 'string' || !m.marke.name || !/^[a-z0-9.-]+$/i.test(m.marke.domain || ''))) throw fehler('modulTyp branding mit name und domain erwartet.');
    if (m.commonPasswords && !commonPasswordsValid(m.commonPasswords)) throw fehler('modulTyp commonPasswords mit words in Kleinschreibung erwartet.');
    for (const a of c.angaben) if (typeof m[a] !== 'string') throw fehler('die Angabe ' + a + ' ist eine Zeichenkette.');
  }

  /** Füllt die Kennungen im Markup. Skripte, Stile und Kommentare bleiben, wie sie sind. */
  function markupFuellen(text, m) {
    const abWerk = m.textsaetze[0], zweite = m.beischriftSprache && m.beischriftSprache !== abWerk.sprache ? m.textsaetze.find((t) => t.sprache === m.beischriftSprache) : null;
    const daten = { marke: m.marke ? m.marke.name : '', domain: m.marke ? m.marke.domain : '' };
    for (const a of c.angaben) daten[a] = m[a];
    const fuellen = (s) => s.replace(/\{([A-Za-z0-9]+)\}/g, (g, n) => (Object.prototype.hasOwnProperty.call(daten, n) ? daten[n] : g));
    const T = (k) => (typeof abWerk.texte[k] === 'string' ? fuellen(abWerk.texte[k]) : k);
    const B = (k) => (zweite && typeof zweite.texte[k] === 'string' ? fuellen(zweite.texte[k]) : '');
    const reich = (s) => _html(s).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');
    const ein = (h) => h
      .replace(/(<([a-z0-9]+)\b[^<>]*\sdata-t="([^"]+)"[^<>]*>)[^<]*(<\/\2>)/g, (g, auf, tag, k, zu) => auf + (tag === 'title' ? _html(T(k)) : reich(T(k))) + zu)
      .replace(/(<([a-z0-9]+)\b[^<>]*\sdata-tb="([^"]+)"[^<>]*>)[^<]*(<\/\2>)/g, (g, auf, tag, k, zu) => auf + _html([T(k), B(k)].filter(Boolean).join(' · ')) + zu)
      .replace(/<([a-z0-9]+)\b([^<>]*\sdata-b="([^"]+)"[^<>]*)>[^<]*<\/\1>/g, (g, tag, at, k) => '<' + tag + (B(k) ? ' lang="' + zweite.sprache + '"' : '') + at + '>' + _html(B(k)) + '</' + tag + '>')
      .replace(/\sdata-t-ph="([^"]+)"/g, (g, k) => ' placeholder="' + _html(T(k)) + '"' + g)
      .replace(/\sdata-w="([^"]+)"/g, (g, k) => ' value="' + _html(daten[k] || '') + '"' + g)
      .replace(/<html lang="und" data-t-lang>/, '<html lang="' + abWerk.sprache + '" dir="' + A.writingDirection(abWerk) + '" data-t-lang>')
      .replace(/<p data-t-lang /g, '<p lang="' + abWerk.sprache + '" data-t-lang ');
    return text.split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->)/).map((t, i) => (i % 2 ? t : ein(t))).join('');
  }

  /** Ob die Quelle die leeren Regionen trägt (nur dann wird gefertigt). */
  function regionLeer(text) {
    const s = _spanne(text, BEGIN, ENDE), k = _spanne(text, CSS_BEGIN, CSS_ENDE);
    return !!s && !!k && text.slice(...s).trim() === LEER && !text.slice(...k).trim();
  }

  /**
   * Setzt die Module in die leeren Regionen und ins Markup und rechnet die CSP nach.
   * @param {string} text Quelltext der Seite
   * @param {{module?: object, rezept?: string, modulOrdner?: string, pflicht?: boolean}} [opt]
   */
  function fertigen(text, opt) {
    const o = opt || {};
    if (typeof text !== 'string' || !regionLeer(text)) return text;
    const ordner = o.modulOrdner || MODULORDNER;
    const rezept = o.module ? null : (o.rezept || rezeptFinden(ordner));
    if (!o.module && !rezept) {
      if (o.pflicht) throw fehler('kein Rezept (modulTyp ' + c.rezeptTyp + ') im Modulordner — die Seite ginge ohne Texte und Gestaltung hinaus.');
      return text;
    }
    const m = { textsaetze: [], beischriftSprache: '', erscheinungsbild: null, marke: null, commonPasswords: null };
    for (const a of c.angaben) m[a] = '';
    Object.assign(m, o.module || moduleLesen(rezept, ordner));
    _modulePruefen(m);
    const wert = { textsaetze: m.textsaetze.map((t) => ({ sprache: t.sprache, texte: t.texte })), beischriftSprache: m.beischriftSprache,
      marke: m.marke ? { name: m.marke.name, domain: m.marke.domain } : {} };
    if (m.commonPasswords) wert.commonPasswords = m.commonPasswords.words;
    for (const a of c.angaben) if (m[a]) wert[a] = m[a];
    let neu = insertSourceFiles(text, (p) => fs.readFileSync(path.join(REPO, p), 'utf8'));
    const setzen = (begin, ende, inhalt) => { const [a, e] = _spanne(neu, begin, ende); neu = neu.slice(0, a) + '\n' + inhalt + '\n' + neu.slice(e); };
    setzen(BEGIN, ENDE, 'const ' + c.name + '_MODULE = Object.freeze(' + _jsonImSkript(wert) + ');');
    if (m.erscheinungsbild) setzen(CSS_BEGIN, CSS_ENDE, cssBauen(m.erscheinungsbild).trimEnd());
    if (m.textsaetze.length) neu = markupFuellen(neu, m);
    neu = cspNachBau(neu);
    // Die Icons aus den App-Angaben, wie beim Aussteller. Ohne `pflicht` bleibt der Bereich leer, wenn der Modulordner keine trägt.
    if (!o.pflicht && !A.APP_ANGABEN_DATEIEN.every((d) => fs.existsSync(path.join(ordner, d)))) return neu;
    return A.seiteFertigen(neu, { toolsOrdner: ordner, datei: path.basename(c.quelle) });
  }

  /** Was einer gefertigten Datei fehlt (leer = vollständig). Eine Fassung vor den Regionen trägt alles selbst und hat keine Mängel. */
  function fertigMaengel(text) {
    const s = _spanne(text, BEGIN, ENDE), k = _spanne(text, CSS_BEGIN, CSS_ENDE);
    if (!s && !k) return [];
    if (!s || !k) return ['eine der zwei Regionen fehlt'];
    const maengel = [];
    let m = {};
    try { m = JSON.parse(/Object\.freeze\(([\s\S]*)\);\s*$/.exec(text.slice(...s))[1]); } catch { maengel.push('die Region der Module ist nicht lesbar'); }
    if (!(m.textsaetze || []).length) maengel.push('kein Textsatz');
    if (!m.marke || !m.marke.name || !m.marke.domain) maengel.push('keine Marke');
    if (text.includes('_MODULE.commonPasswords') && !(m.commonPasswords || []).length) maengel.push('keine Liste verbreiteter Passwörter');
    for (const a of c.angaben) if (!m[a]) maengel.push('die Angabe ' + a + ' fehlt');
    if (!text.slice(...k).trim()) maengel.push('kein Erscheinungsbild');
    if (/<!-- NAVICON:BEGIN\b[^\n]*-->\n<!-- NAVICON:END -->/.test(text)) maengel.push('keine Icons');
    const markup = text.replace(/<script\b[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, '');
    const ohne = [...markup.matchAll(/\sdata-tb?="([^"]+)"[^<>]*>([^<]*)</g)].filter((t) => t[2].trim() === t[1]);
    if (ohne.length) maengel.push(ohne.length + ' Kennungen ohne Text, z. B. ' + ohne[0][1]);
    return maengel;
  }

  /** Datei lesen und gefertigt zurückgeben. */
  function gefertigtLesen(quelle, opt) { return fertigen(fs.readFileSync(quelle || c.quelle, 'utf8'), opt); }

  /* Ein eigenes Temp-Verzeichnis je Prozess, beim Prozessende entfernt. */
  let _ordner = null;
  /** Pfad der gefertigten Seite für die Browser-Proben (file://), benannt nach dem Inhalt. */
  function gefertigtPfad(quelle, opt) {
    if (!_ordner) {
      const o = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-' + c.rezeptPraefix + '-gefertigt-'));
      process.once('exit', () => fs.rmSync(o, { recursive: true, force: true }));
      _ordner = o;
    }
    const text = gefertigtLesen(quelle, opt);
    const ziel = path.join(_ordner, c.rezeptPraefix + '-' + crypto.createHash('sha256').update(text).digest('hex').slice(0, 16) + '.html');
    if (!fs.existsSync(ziel)) { const tmp = ziel + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, text); fs.renameSync(tmp, ziel); }
    return ziel;
  }

  /** Kommandozeile: --ziel <datei.html> [--rezept <datei.json>] [--module <ordner>] */
  function befehl(argv) {
    const arg = (n) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? path.resolve(argv[i + 1]) : undefined; };
    const ziel = arg('--ziel');
    if (!ziel) { console.error('Aufruf: node ' + c.werkzeug + ' --ziel <datei.html> [--rezept <datei.json>] [--module <ordner>]'); return 1; }
    fs.writeFileSync(ziel, gefertigtLesen(null, { pflicht: true, rezept: arg('--rezept'), modulOrdner: arg('--module') }));
    console.log('geschrieben: ' + ziel);
    return 0;
  }

  return Object.freeze({ fertigen, gefertigtLesen, gefertigtPfad, rezeptFinden, moduleLesen, markupFuellen, regionLeer, fertigMaengel, befehl,
    BEGIN, ENDE, LEER, CSS_BEGIN, CSS_ENDE });
}


module.exports = { commonPasswordsValid, seitenFertigung, cssBauen, MODULORDNER };
