#!/usr/bin/env node
'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════
   studio-rechtsraeume-backen.js — das Studio kennt die Rechtsräume aus ihren Modulen, nicht aus eigenen Listen
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────
   U2-ADR-495 (09.10.2026). Bisher standen die Rechtsformen als feste deutsche Liste
   im Studio (RECHTSFORMEN, RECHTSFORM_EN) und das Land war „Deutschland“ vorbelegt. Dieser Erzeuger schreibt aus jedem
   Rechtsraum-Modul unter tools/ (rechtsraum-*-modul.json) Kürzel, Namen und Rechtsformen in die Registerdatei des Studios
   (tools/studio-register-modul.json, `rechtsraeume`), dazu die Arten von Dokumenten, die ein Rechtsraum-Modul regeln kann
   (`rechtsraumTypen`, die Dokumenttypen des Produkts). Der Fertigungsschritt setzt beides ein (tools/lib/studio-register.js).
   Ein neuer Rechtsraum ist eine neue Moduldatei; das Studio ändert sich dafür nicht von Hand.
   Nichts wird erfunden: was ein Modul nicht trägt, steht nicht im Register. Ein Modul ohne `rechtsformen` ergibt einen
   Rechtsraum, bei dem die Rechtsform als freier Text eingegeben wird.
   Die Texte (03.12.2026): Name und Rechtsform-Namen kommen aus den Rechtsraum-Textsatz-Modulen (modulTyp `rechtsraumTextsatz`,
   Schlüssel `rechtsraum:<CODE>.name` und `rechtsraum:<CODE>/rechtsform/<kennung>.label`), je Sprache unter der Sprache des Moduls.
   Der Erzeuger kennt keine Sprache mit Namen: eine neue Sprache ist ein neues Textsatz-Modul.

     node tools/studio-rechtsraeume-backen.js                  Registerteil neu schreiben
     node tools/studio-rechtsraeume-backen.js --check          Exit 1, wenn der Registerteil nicht den Modulen entspricht
     node tools/studio-rechtsraeume-backen.js --module <ordner> --register <pfad>   andere Quelle/Datei (Proben)
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const SR = require('./lib/studio-register.js');
const MODUL_ORDNER = path.join(REPO, 'tools');
const INHALT_ORDNER = path.join(MODUL_ORDNER, 'inhalt-module');

function _alleModule(ordner) {
  return fs.readdirSync(ordner).filter((n) => /^rechtsraum-[a-z0-9-]+-modul\.json$/.test(n)).sort()
    .map((n) => JSON.parse(fs.readFileSync(path.join(ordner, n), 'utf8')));
}
// Die Rechtsraum-Module (modulTyp rechtsraum); ihre Textsatz-Module liest textsatzLesen.
function moduleLesen(ordner) { return _alleModule(ordner).filter((m) => m && m.modulTyp === 'rechtsraum'); }
function textsatzLesen(ordner) { return _alleModule(ordner).filter((m) => m && m.modulTyp === 'rechtsraumTextsatz'); }
/* Die Texte eines Schlüssels je Sprache, aus den Textsatz-Modulen des Rechtsraums; leer, wenn keines ihn trägt. Ein Schlüssel, den das
   Modul als `vorschlag` führt (noch nicht freigegeben), zählt nicht, wie im Kern. */
function _texteJeSprache(textsatz, code, rest) {
  const raus = {};
  for (const t of textsatz) {
    if (!t || String(t.rechtsraum || '').trim().toUpperCase() !== code || typeof t.sprache !== 'string' || !t.texte) continue;
    const k = 'rechtsraum:' + code + rest;
    if (typeof t.texte[k] === 'string' && t.texte[k].trim() && !(Array.isArray(t.vorschlag) && t.vorschlag.includes(k))) raus[t.sprache] = t.texte[k].trim();
  }
  return raus;
}
function eintrag(m, textsatz) {
  if (!m || m.modulTyp !== 'rechtsraum' || typeof m.rechtsraum !== 'string' || !m.rechtsraum.trim()) throw new Error('kein Rechtsraum-Modul');
  const code = m.rechtsraum.trim().toUpperCase();
  const raus = { rechtsraum: code };
  const name = _texteJeSprache(textsatz || [], code, '.name');
  if (Object.keys(name).length) raus.name = name;
  if (Array.isArray(m.rechtsformen)) {
    raus.rechtsformen = m.rechtsformen.map((r) => {
      if (!r || typeof r.kennung !== 'string' || !r.kennung.trim()) throw new Error(code + ': Rechtsform ohne Kennung');
      const f = { kennung: r.kennung };
      const labels = _texteJeSprache(textsatz || [], code, '/rechtsform/' + r.kennung + '.label');
      if (Object.keys(labels).length) f.labels = labels;   // ohne Text je Sprache zeigt das Studio die Kennung
      if (typeof r.art === 'string' && r.art) f.art = r.art;   // welche Art von Einrichtung das ist (für die Vorbelegung aus dem Assistenten)
      return f;
    });
  }
  return raus;
}
/* Die Dokumenttypen des Produkts, zu denen ein Rechtsraum-Modul Inhalt beitragen darf: dieselbe Regel und dieselben zwei Inhalts-Module wie
   im Kern (_RECHTSRAUM_TYPEN). Fehlt eines oder nennt es keinen Typ, bricht der Bau ab. */
function dokumentTypen(ordner = INHALT_ORDNER) {
  const lesen = (kennung) => JSON.parse(fs.readFileSync(path.join(ordner, kennung + '-inhalt-modul.json'), 'utf8')).eintraege;
  const instrumente = lesen('vorsorge-dokumente').map((d) => d && d.instrumentTyp).filter((t) => typeof t === 'string' && t);
  const notvertretung = (lesen('vorsorge-ablauf').notvertretung || {}).typ;
  if (!instrumente.length || !notvertretung) throw new Error('Rechtsräume: vorsorge-dokumente oder vorsorge-ablauf nennt keinen Dokumenttyp');
  return [...new Set(instrumente.concat(notvertretung))];
}
/* Die Arten, die das Modul eines Rechtsraums regeln kann: die Dokumenttypen des Produkts. Das Modul mit den meisten Arten gibt die
   Reihenfolge der Auswahl, die übrigen Typen folgen. Eine Kennung mit `tpl_` gehört einem einzelnen Modul und steht nicht zur Auswahl. */
function rechtsraumTypen(module, bekannt = dokumentTypen()) {
  const je = module.map((m) => Object.keys(m.typen || {}).filter((t) => bekannt.includes(t)));
  return [...new Set(je.sort((x, y) => y.length - x.length).flat().concat(bekannt))];
}
function registerTeile(module, textsatz) {
  return { rechtsraeume: module.map((m) => eintrag(m, textsatz)), rechtsraumTypen: rechtsraumTypen(module) };
}
module.exports = { dokumentTypen, moduleLesen, textsatzLesen, eintrag, rechtsraumTypen, registerTeile, MODUL_ORDNER };

if (require.main === module) {
  const argv = process.argv.slice(2);
  const wert = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? path.resolve(argv[i + 1]) : d; };
  const pfad = wert('--register', SR.PFAD), ordner = wert('--module', MODUL_ORDNER), check = argv.includes('--check');
  const { drift } = SR.teileSetzen(registerTeile(moduleLesen(ordner), textsatzLesen(ordner)), { pfad, check });
  if (check && drift.length) { console.error('[studio-rechtsraeume] ROT: ' + drift.join(', ') + ' in ' + path.basename(pfad) + ' entspricht nicht den Rechtsraum-Modulen (neu schreiben: node tools/studio-rechtsraeume-backen.js)'); process.exit(1); }
  console.log(check ? '[studio-rechtsraeume] grün' : '[studio-rechtsraeume] Registerteil geschrieben');
}
