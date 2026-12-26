#!/usr/bin/env node
'use strict';
/* ═══════════════════════════════════════════════════════════
   standards-seite-erzeugen.js — die Seite „Standards und Vereinbarungen“ aus dem Standards-Register (16.11.2026)
   ───────────────────────────────────────────────────────────
   Quelle: tools/standards-register/*.json (Form: docs/standards-schnittstelle.md). Auf die Seite kommt jeder Standard, den das
   Produkt liest oder schreibt, also jeder Eintrag mit einem Export- oder Importweg. Je Eintrag: Kennung, Name, Herausgeber,
   Fassung, Richtung und die Wege. Das Statusfeld des Registers ist Arbeitsstand und kommt nicht auf die Seite.
   Das optionale Feld `seite` überschreibt für die Seite Name, Herausgeber, Richtung und Wege. Ein Eintrag mit Status fehlt erscheint
   nur mit „{marke}-Format“ im Namen, einer mit Status orientiert nur mit eigenem seite.name (seitenFehler; sonst Exit 1).
   Fassung: das Feld `fassungAnzeige`, sonst `version`, wenn sie eine kurze Kennung ist (Ziffern, Buchstaben, Punkt, Bindestrich,
   Raute, höchstens 24 Zeichen); eine erklärende `version` bleibt im Register und entfällt auf der Seite.
   Träger: vivodepot.html, der Block STANDARDS-SEITE vor `function _ueberStandardsHTML`. Die Seite rendert ihn mit den Bausteinen
   des Erscheinungsbilds; die Beschriftung von Richtung und Weg kommt aus dem Textsatz und aus den Formaten des Kerns.
     node tools/standards-seite-erzeugen.js               schreibt
     node tools/standards-seite-erzeugen.js --check       prüft, schreibt nichts; Exit 1 bei Abweichung
     --depot <pfad>                                       Wurzel (Standard: das Repo)
   NACHWEISE (29.11.2026): derselbe Block trägt NACHWEISE_SEITE aus tools/nachweise-register/*.json — je Nachweis (Label, Urkunde)
   Kennung, Datum und der Schlüssel seines Satzes im Textsatz (STRINGS); den Wortlaut je Sprache tragen die Sprachmodule. Ein neuer
   Nachweis ist eine neue Datei im Register, eine neue Sprache ein neues Modul; der Kern rendert beides ohne Änderung
   (Abschnitt „Nachweise“ der Über-Seite, _ueberNachweiseHTML). Logos und Bilder kommen nicht über dieses Register.
   Gehalten von tests/standards-seite-erzeugt.test.js.
   ═══════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const { modulText, modulPfad, modulStand } = require('./lib/inhalt-modul-text.js');

const REPO = path.join(__dirname, '..');
const ANFANG = '/* STANDARDS-SEITE:BEGIN — ERZEUGT aus tools/standards-register (node tools/standards-seite-erzeugen.js), nicht von Hand ändern. */';
const ENDE = '/* STANDARDS-SEITE:END */';
const ANKER = 'function _ueberStandardsHTML() {';
const FASSUNG_KURZ = /^[0-9A-Za-z.#-]{1,24}$/;

function liste(x) { return Array.isArray(x) ? x : (x ? [x] : []); }

function registerLesen(depot) {
  const ordner = path.join(depot, 'tools', 'standards-register');
  const eintraege = [];
  for (const f of fs.readdirSync(ordner).filter((n) => n.endsWith('.json')).sort()) {
    const r = JSON.parse(fs.readFileSync(path.join(ordner, f), 'utf8'));
    for (const s of r.standards || []) eintraege.push(s);
  }
  return eintraege;
}

const NACHWEIS_FELDER = Object.freeze(['id', 'datum', 'text']);
function nachweiseLesen(depot) {
  const ordner = path.join(depot, 'tools', 'nachweise-register');
  if (!fs.existsSync(ordner)) return [];
  const aus = [];
  for (const f of fs.readdirSync(ordner).filter((n) => n.endsWith('.json')).sort()) {
    for (const n of JSON.parse(fs.readFileSync(path.join(ordner, f), 'utf8')).nachweise || []) aus.push(n);
  }
  return aus;
}
// Je Nachweis genau Kennung, Datum (JJJJ-MM-TT) und Textschlüssel; kein Wortlaut im Register, kein Bild.
function nachweisFehler(nachweise) {
  const m = [];
  const ids = new Set();
  for (const n of nachweise) {
    const k = Object.keys(n || {});
    for (const f of k) if (!NACHWEIS_FELDER.includes(f)) m.push((n.id || '?') + ': Feld ' + f + ' gehört nicht ins Nachweis-Register (' + NACHWEIS_FELDER.join(', ') + ')');
    if (!/^[a-z0-9-]+$/.test(String(n.id || ''))) m.push((n.id || '?') + ': Kennung nur aus a–z, 0–9 und Bindestrich');
    if (ids.has(n.id)) m.push(n.id + ': Kennung doppelt');
    ids.add(n.id);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(n.datum || ''))) m.push(n.id + ': datum als JJJJ-MM-TT');
    if (!/^[A-Za-z][A-Za-z0-9]*$/.test(String(n.text || ''))) m.push(n.id + ': text ist der Schlüssel des Satzes im Textsatz');
  }
  return m;
}
function nachweisEintraege(nachweise) {
  return nachweise.map((n) => ({ id: n.id, datum: n.datum, text: n.text }))
    .sort((a, b) => (a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : a.id.localeCompare(b.id)));
}

function fassung(s) {
  if (typeof s.fassungAnzeige === 'string' && s.fassungAnzeige.trim()) return s.fassungAnzeige.trim();
  const v = String(s.version || '').trim();
  return FASSUNG_KURZ.test(v) ? v : '';
}

// Felder, die `seite` für die Seite überschreiben darf (Quellenprüfung 16.11.2026: Name, Herausgeber, Richtung und Weg so,
// wie das Produkt sie heute trägt; das Register behält seinen Arbeitsstand).
const SEITE_FELDER = Object.freeze(['name', 'herausgeber', 'richtung', 'exportwege', 'importwege']);
// Ein Eintrag mit diesem Status liest oder schreibt den Standard selbst nicht; auf der Seite steht dann das eigene Format.
const STATUS_EIGENES_FORMAT = Object.freeze(['fehlt', 'orientiert']);
// `{marke}` setzt die Seite zur Laufzeit als Namen der aktiven Marke ein (White Label, U2-ADR-400): kein fester Herstellername.
const MARKE_EIGENES_FORMAT = '{marke}-Format';

// The words of a direction: the value in the register → the key of its word in the text module. The core reads them from the module.
const DIRECTIONS = Object.freeze({
  lesen: 'ueberStdRichtungLesen',
  schreiben: 'ueberStdRichtungSchreiben',
  verwahren: 'ueberStdRichtungVerwahren',
  empfangen: 'ueberStdRichtungEmpfangen',
  pruefen: 'ueberStdRichtungPruefen',
  vorzeigen: 'ueberStdRichtungVorzeigen',
  'selbstauskunft-ausgeben': 'ueberStdRichtungSelbstauskunft',
});

function mitSeite(s) {
  const o = s.seite && typeof s.seite === 'object' ? s.seite : {};
  const x = Object.assign({}, s);
  for (const f of SEITE_FELDER) if (o[f] !== undefined) x[f] = o[f];
  return x;
}

function seitenEintraege(register) {
  return register
    .map(mitSeite)
    .filter((s) => liste(s.exportwege).length || liste(s.importwege).length)
    .map((s) => ({ id: s.id, name: s.name, herausgeber: s.herausgeber || '', fassung: fassung(s),
      richtung: liste(s.richtung), export: liste(s.exportwege), import: liste(s.importwege) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'de') || a.id.localeCompare(b.id));
}

// Wächter gegen die ganze Klasse: kein Eintrag, der den Standard selbst nicht liest oder schreibt, steht unter dessen Namen auf
// der Seite; unbekannte Felder in `seite` fallen auf.
function seitenFehler(register) {
  const m = [];
  for (const s of register) {
    if (s.seite !== undefined) {
      if (!s.seite || typeof s.seite !== 'object' || Array.isArray(s.seite)) { m.push(s.id + ': seite ist kein Objekt'); continue; }
      for (const k of Object.keys(s.seite)) if (!SEITE_FELDER.includes(k)) m.push(s.id + ': seite.' + k + ' ist kein Seitenfeld (' + SEITE_FELDER.join(', ') + ')');
    }
    const x = mitSeite(s);
    if (!(liste(x.exportwege).length || liste(x.importwege).length)) continue;
    for (const r of liste(x.richtung)) if (!Object.prototype.hasOwnProperty.call(DIRECTIONS, r)) m.push(s.id + ': richtung ' + r + ' hat kein Wort (DIRECTIONS)');
    for (const f of ['name', 'herausgeber']) {
      if (/vivodepot/i.test(String(x[f] || ''))) m.push(s.id + ': ' + f + ' nennt den Herstellernamen fest — `{marke}` setzen (White Label, Feld seite.' + f + ')');
    }
    if (s.status === 'fehlt' && !String(x.name || '').includes(MARKE_EIGENES_FORMAT)) {
      m.push(s.id + ': Status fehlt — auf der Seite steht das eigene Format, der Name braucht „' + MARKE_EIGENES_FORMAT + '“ (Feld seite.name)');
    } else if (s.status === 'orientiert' && !(s.seite && typeof s.seite.name === 'string' && s.seite.name.trim() && s.seite.name !== s.name)) {
      m.push(s.id + ': Status orientiert — die Seite braucht einen eigenen Namen, der sagt, wie das Produkt den Standard trägt (Feld seite.name)');
    }
  }
  return m;
}

/* Das Inhalts-Modul (23.12.2026): je Standard, den das Produkt liest oder schreibt, Kennung, Name, Herausgeber, Fassung, Richtung und Wege; je
   Nachweis aus tools/nachweise-register Kennung, Datum und Schlüssel des Satzes im Textsatz. */
function modulErzeugen(eintraege, nachweise = []) {
  return modulText({ inhalt: 'standards-seite', name: 'STANDARDS_SEITE', eintraege: { standards: eintraege, nachweise, directions: DIRECTIONS } });
}
const modulDatei = (repo) => modulPfad(path.join(repo, 'tools', 'inhalt-module'), 'standards-seite');

function blockErzeugen() {
  return ANFANG + '\n/* Je Standard: Kennung, Name, Herausgeber, Fassung, Richtung, Wege (Kennungen aus formatListe(\'export\') und\n'
    + '   formatListe(\'import\')); je Nachweis: Kennung, Datum, Schlüssel des Satzes im Textsatz; je Richtung der Schlüssel ihres Worts. Die Tabellen stehen im Inhalts-Modul\n'
    + '   standards-seite. Die Seite: _ueberStandardsHTML, _ueberNachweiseHTML. */\n'
    + "const _STANDARDS_SEITE_MODUL = _tiefEingefroren(inhaltAusModul('standards-seite', 'objekt'));\n"
    + 'const STANDARDS_SEITE = _STANDARDS_SEITE_MODUL.standards || Object.freeze([]);\n'
    + 'const NACHWEISE_SEITE = _STANDARDS_SEITE_MODUL.nachweise || Object.freeze([]);\n'
    + 'const STANDARDS_DIRECTIONS = _STANDARDS_SEITE_MODUL.directions || Object.freeze({});\n' + ENDE;
}

function blockFinden(text) {
  const a = text.indexOf(ANFANG);
  if (a < 0) return null;
  const e = text.indexOf(ENDE, a);
  if (e < 0) return null;
  return { anfang: a, ende: e + ENDE.length, text: text.slice(a, e + ENDE.length) };
}

function einsetzen(text, block) {
  const b = blockFinden(text);
  if (b) return text.slice(0, b.anfang) + block + text.slice(b.ende);
  const i = text.indexOf(ANKER);
  if (i < 0) throw new Error('Anker fehlt: ' + ANKER);
  // vor den Kopfkommentar der Funktion, wenn einer direkt davor steht
  const kopf = text.lastIndexOf('/* Standards und Vereinbarungen', i);
  const ziel = kopf >= 0 && text.slice(kopf, i).split('*/').length === 2 ? kopf : i;
  return text.slice(0, ziel) + block + '\n' + text.slice(ziel);
}

function main(argv) {
  const pruefen = argv.includes('--check') || argv.includes('--pruefen');
  const i = argv.indexOf('--depot');
  const depot = i >= 0 ? path.resolve(argv[i + 1]) : REPO;
  const pfad = path.join(depot, 'vivodepot.html');
  const text = fs.readFileSync(pfad, 'utf8');
  const register = registerLesen(depot);
  const nachweise = nachweiseLesen(depot);
  const fehler = seitenFehler(register).concat(nachweisFehler(nachweise));
  if (fehler.length) { process.stdout.write('[standards-seite] Register:\n  ' + fehler.join('\n  ') + '\n'); return 1; }
  const block = blockErzeugen();
  const modul = modulErzeugen(seitenEintraege(register), nachweisEintraege(nachweise));
  const mPfad = modulDatei(depot);
  const mGleich = modulStand(mPfad) === modul;
  const b = blockFinden(text);
  if (b && b.text === block && mGleich) { process.stdout.write('[standards-seite] Modul und vivodepot.html: gleich\n'); return 0; }
  if (pruefen) {
    process.stdout.write('[standards-seite] vivodepot.html: ' + (b ? 'ABWEICHUNG vom Register (Modul oder Block)' : 'Block FEHLT') + ' — node tools/standards-seite-erzeugen.js\n');
    return 1;
  }
  if (!mGleich) fs.writeFileSync(mPfad, modul, 'utf8');
  fs.writeFileSync(pfad, einsetzen(text, block), 'utf8');
  process.stdout.write('[standards-seite] vivodepot.html: ' + (b ? 'erneuert' : 'eingesetzt') + '\n');
  return 0;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = { ANFANG, ENDE, DIRECTIONS, SEITE_FELDER, STATUS_EIGENES_FORMAT, MARKE_EIGENES_FORMAT, registerLesen, nachweiseLesen, nachweisFehler, nachweisEintraege, NACHWEIS_FELDER, mitSeite, seitenEintraege, seitenFehler, modulErzeugen, modulDatei, blockErzeugen, blockFinden, einsetzen, fassung, main };
