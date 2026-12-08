#!/usr/bin/env node
'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════
   studio-rechtsraeume-backen.js — das Studio kennt die Rechtsräume aus ihren Modulen, nicht aus eigenen Listen
   ───────────────────────────────────────────────────────────────────────────────────────────────────────────
   U2-ADR-495 (09.10.2026). Bisher standen die Rechtsformen als feste deutsche Liste
   im Studio (RECHTSFORMEN, RECHTSFORM_EN) und das Land war „Deutschland“ vorbelegt. Dieser Erzeuger bäckt aus jedem
   Rechtsraum-Modul unter tools/ (rechtsraum-*-modul.json) Kürzel, Namen und Rechtsformen in eine Region der Studio-Datei.
   Ein neuer Rechtsraum ist eine neue Moduldatei; das Studio ändert sich dafür nicht von Hand.
   Nichts wird erfunden: was ein Modul nicht trägt, steht nicht in der Region. Ein Modul ohne `rechtsformen` ergibt einen
   Rechtsraum, bei dem die Rechtsform als freier Text eingegeben wird.
   Die Texte (03.12.2026): Name und Rechtsform-Namen kommen aus den Rechtsraum-Textsatz-Modulen (modulTyp `rechtsraumTextsatz`,
   Schlüssel `rechtsraum:<CODE>.name` und `rechtsraum:<CODE>/rechtsform/<kennung>.label`), je Sprache unter der Sprache des Moduls.
   Der Erzeuger kennt keine Sprache mit Namen: eine neue Sprache ist ein neues Textsatz-Modul.

     node tools/studio-rechtsraeume-backen.js                  Region neu schreiben
     node tools/studio-rechtsraeume-backen.js --check          Exit 1, wenn die Region nicht den Modulen entspricht
     node tools/studio-rechtsraeume-backen.js --module <ordner> --studio <pfad>   andere Quelle/Datei (Proben)
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const STUDIO = path.join(REPO, 'vivodepot-studio.html');
const MODUL_ORDNER = path.join(REPO, 'tools');
const BEGIN = '/* STUDIO-RECHTSRAEUME:BEGIN — erzeugt von tools/studio-rechtsraeume-backen.js aus den Rechtsraum-Modulen, nicht von Hand ändern */';
const ENDE = '/* STUDIO-RECHTSRAEUME:END */';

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
function regionErzeugen(module, textsatz) {
  const liste = module.map((m) => eintrag(m, textsatz));
  return BEGIN + '\nconst STUDIO_RECHTSRAEUME = Object.freeze(' + JSON.stringify(liste) + ');\n' + ENDE;
}
function regionLesen(text) {
  const a = text.indexOf(BEGIN), e = text.indexOf(ENDE);
  if (a < 0 || e < a || text.indexOf(BEGIN, a + 1) >= 0) return null;
  return text.slice(a, e + ENDE.length);
}
function studioMitRegion(text, region) {
  const alt = regionLesen(text);
  if (!alt) throw new Error('Region STUDIO-RECHTSRAEUME fehlt oder steht mehrfach');
  return text.replace(alt, () => region);
}
module.exports = { moduleLesen, textsatzLesen, eintrag, regionErzeugen, regionLesen, studioMitRegion, BEGIN, ENDE, STUDIO, MODUL_ORDNER };

if (require.main === module) {
  const argv = process.argv.slice(2);
  const wert = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? path.resolve(argv[i + 1]) : d; };
  const studio = wert('--studio', STUDIO), ordner = wert('--module', MODUL_ORDNER);
  const text = fs.readFileSync(studio, 'utf8');
  const soll = regionErzeugen(moduleLesen(ordner), textsatzLesen(ordner));
  if (argv.includes('--check')) {
    if (regionLesen(text) !== soll) { console.error('[studio-rechtsraeume] ROT: die Region entspricht nicht den Rechtsraum-Modulen (neu backen: node tools/studio-rechtsraeume-backen.js)'); process.exit(1); }
    console.log('[studio-rechtsraeume] grün'); process.exit(0);
  }
  fs.writeFileSync(studio, studioMitRegion(text, soll));
  console.log('[studio-rechtsraeume] Region geschrieben');
}
