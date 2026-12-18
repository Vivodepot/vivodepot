'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════
   studio-fertigen.js — das Studio bekommt seine Inhalte aus Modulen, nicht aus der Quelldatei
   ───────────────────────────────────────────────────────────────────────────────────────────────
   In vivodepot-studio.html steht die Region STUDIO-INHALTE leer. Dieser Schritt setzt die Studio-Module ein und rechnet
   danach die CSP-Hashes nach (tools/lib/csp-nach-bau.js). Drei Modularten, je eine JSON-Datei im Modulordner:

     modulTyp studioInhalt       Fachlisten, Bausteingruppen, Feldnamen (sprachfrei)
     modulTyp studioBeispiele    Beispiele in einer Sprache, je Sprache ein Modul, keine Übersetzung
     modulTyp rechtsraumStudio   was am Rechtsraum hängt (Dokumente, Grundlagen), je Rechtsraum ein Modul
     modulTyp studioFeldkatalog  die Felder aus Vorlagen für FELDKATALOG (18.12.2026, Open Core; erzeugt beim Bau des Feldkatalogs)

   Eine neue Sprache ist ein neues Beispielmodul, ein neuer Rechtsraum ein neues Rechtsraummodul; die Quelldatei ändert sich dafür nicht.
   Benutzt von der Auslieferung, vom Lader der Proben (tests/load-generator.js) und den Browser-Proben (studioGefertigtUrl).

   Regeln:
   - Ein Studio ohne die Region (ältere Fassung, Inhalte noch im Code) oder mit schon gefüllter Region geht unverändert durch.
   - `pflicht: true` (Auslieferung): fehlt das Inhaltsmodul oder jedes Beispielmodul, bricht der Schritt ab.
   - Ohne Module (öffentlicher Zuschnitt, `pflicht` aus) bleibt die Region leer: das Studio startet ohne Beispiele und ohne Fehler.
   ═══════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { cspNachBau } = require('./csp-nach-bau.js');

const REPO = path.join(__dirname, '..', '..');
const BEGIN = '/* STUDIO-INHALTE:BEGIN — eingesetzt von tools/lib/studio-fertigen.js aus den Studio-Modulen; in der Quelldatei leer */';
const ENDE = '/* STUDIO-INHALTE:END */';
const LEER = 'const STUDIO_INHALT = Object.freeze({});';
const INHALT_DATEI = 'studio-inhalt-modul.json';
const BEISPIELE = /^studio-beispiele-([a-z]{2,3}(?:-[a-z0-9]+)?)-modul\.json$/;
const RECHTSRAUM = /^rechtsraum-[a-z0-9-]+-studio-modul\.json$/;
const FELDKATALOG_DATEI = 'studio-feldkatalog-modul.json';
// Felder des Inhaltsmoduls, die das Studio liest; alles andere (Kopf) bleibt draußen.
const INHALT_FELDER = Object.freeze(['codeListen', 'bereichCodesysteme', 'gruppen', 'anzeigenamen', 'anschriftKennungen', 'freiwilligeKennungen',
  'assistentRegister', 'assistentMuss', 'anfrageHinzu', 'vorlageAusgabeNachBereich']);
const RECHTSRAUM_FELDER = Object.freeze(['blattInstrumente', 'blattOhneEintrag', 'anfrageGrundlagen']);

function _lesen(datei) { return JSON.parse(fs.readFileSync(datei, 'utf8')); }

/** Die Module eines Ordners: { inhalt, beispiele: { <sprache>: modul }, rechtsraeume: [modul] }. */
function moduleLesen(ordner) {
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
  if (feldkatalog && (feldkatalog.modulTyp !== 'studioFeldkatalog' || !Array.isArray(feldkatalog.zeilen) || !feldkatalog.zeilen.every((e) => e && Array.isArray(e.zeile) && 'nach' in e))) {
    throw new Error(FELDKATALOG_DATEI + ': modulTyp studioFeldkatalog mit zeilen { nach, zeile } erwartet');
  }
  return { inhalt, beispiele, rechtsraeume, feldkatalog };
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
 * Setzt die Module in die leere Region und rechnet die CSP nach.
 * @param {string} text  Quelltext des Studios
 * @param {{modulOrdner?: string, pflicht?: boolean, module?: object}} [opt]
 */
function studioFertigen(text, opt) {
  const o = opt || {};
  if (typeof text !== 'string' || !regionLeer(text)) return text;
  const module = o.module || moduleLesen(o.modulOrdner || path.join(REPO, 'tools'));
  if (o.pflicht) {
    if (!module.inhalt) throw new Error('studio-fertigen: ' + INHALT_DATEI + ' fehlt — das Studio geht ohne seine Inhalte nicht hinaus.');
    if (!Object.keys(module.beispiele).length) throw new Error('studio-fertigen: kein studio-beispiele-<sprache>-modul.json — das Studio geht ohne Beispiele nicht hinaus.');
    // Nur ein Studio, dessen Quelle die Felder aus Vorlagen erwartet (seit 18.12.2026), braucht das Modul; ein älterer Stand trägt sie selbst.
    if (!module.feldkatalog && text.includes('STUDIO_INHALT.feldkatalog')) throw new Error('studio-fertigen: ' + FELDKATALOG_DATEI + ' fehlt — das Studio geht ohne die Felder aus Vorlagen nicht hinaus.');
  }
  const wert = inhaltBauen(module);
  if (!Object.keys(wert).length) return text;
  const a = text.indexOf(BEGIN) + BEGIN.length, e = text.indexOf(ENDE);
  const neu = text.slice(0, a) + '\nconst STUDIO_INHALT = Object.freeze(' + _jsonImSkript(wert) + ');\n' + text.slice(e);
  return cspNachBau(neu);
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

module.exports = { studioFertigen, studioGefertigtLesen, studioGefertigtPfad, studioGefertigtUrl, moduleLesen, inhaltBauen, regionLeer, BEGIN, ENDE, LEER };
