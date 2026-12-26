'use strict';
/* ════════════════════════════════════════════════════════════════════════
   studio-register-tables.js — the tables of the studio register that come from content modules
   ────────────────────────────────────────────────────────────────────────
   Used by the tools that WRITE the register file and the region of the admission rules. Finishing a studio only reads the
   register file (studio-register.js) and does not load the list of the products for it.
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const { TEILE } = require('./studio-register.js');

const ORDNER = path.join(__dirname, '..');

/* Eine Tabelle, die der Kern aus einem Inhalts-Modul liest (`const NAME = inhaltAusModul('<kennung>', …);`), liest das Studio aus seinem
   Register (`rechtsraum-alias` → `rechtsraumAlias`). Der Wert dort ist der desselben Moduls
   (registerTabellen); fehlt er, bricht der Bau ab: eine leere Tabelle prüfte im Studio anders als der Kern. */
const _registerSchluessel = (kennung) => kennung.replace(/-([a-z0-9])/g, (_, z) => z.toUpperCase());
/* Ebenso eine Liste aus den Format-Angaben (`Object.freeze([...(formatAngaben('<format>').<name> || [])])`). */
const ANGABEN_IM_REGISTER = Object.freeze({ 'country-codes.special': 'pidSonderwerte' });
const ANGABEN_FORM = /^const ([\w$]+) = Object\.freeze\(\[\.\.\.\(formatAngaben\('([a-z0-9-]+)'\)\.([\w$]+) \|\| \[\]\)\]\);$/;
/* And a section of the content module of the areas (`const NAME = _BEREICH_ABLAUF.<section> || Object.freeze({});`). */
const AREA_SECTIONS = Object.freeze({ addressFields: 'addressParts' });
const AREA_FORM = /^const ([\w$]+) = _BEREICH_ABLAUF\.([\w$]+) \|\| Object\.freeze\(\{\}\);$/;
/* `known`: a caller that reads every declaration of the kernel leaves a section without a key as it stands; it asks again for those that travel along. */
function inhaltAlsDaten(deklaration, known = false) {
  const s = AREA_FORM.exec(deklaration);
  if (s) {
    if (!AREA_SECTIONS[s[2]] && known) return deklaration;
    if (!AREA_SECTIONS[s[2]]) throw new Error(s[1] + ': bereich-ablauf.' + s[2] + ' hat keinen Schlüssel im Register des Studios');
    return 'const ' + s[1] + ' = Object.freeze(STUDIO_REGISTER.' + AREA_SECTIONS[s[2]] + ' || {});';
  }
  const g = ANGABEN_FORM.exec(deklaration);
  if (g) {
    const k = ANGABEN_IM_REGISTER[g[2] + '.' + g[3]];
    if (!k) throw new Error(g[1] + ': formatAngaben(' + g[2] + ').' + g[3] + ' hat keinen Schlüssel im Register des Studios');
    return 'const ' + g[1] + ' = Object.freeze(STUDIO_REGISTER.' + k + ' || []);';
  }
  const m = /^const ([\w$]+) = (?:_tiefEingefroren\()?inhaltAusModul\('([a-z0-9-]+)', '(liste|objekt)'\)\)?;$/.exec(deklaration);
  if (!m) return deklaration;
  const schluessel = _registerSchluessel(m[2]);
  if (TEILE[schluessel]) return 'const ' + m[1] + ' = Object.freeze(STUDIO_REGISTER.' + schluessel + ' || ' + (m[3] === 'liste' ? '[]' : '{}') + ');';
  const datei = require('./vier-produkte.js').INHALT_MODUL_PFADE.find((p) => path.basename(p) === m[2] + '-inhalt-modul.json');
  if (!datei) throw new Error(m[1] + ': kein Inhalts-Modul „' + m[2] + '“ ab Werk');
  return 'const ' + m[1] + ' = Object.freeze(' + JSON.stringify(JSON.parse(fs.readFileSync(datei, 'utf8')).eintraege) + ');';
}

/* Die Tabellen des Registers, die aus Inhalts-Modulen kommen: Schlüssel → Einträge. */
const TABELLEN = Object.freeze(['rechtsraum-alias', 'sprach-rahmen', 'institutions-arten', 'sheet-studio']);
/* Die Schriftfamilien und der Schriftstapel des Erscheinungsbilds ab Werk, gegen die der Einlass eine Schriftart prüft: aus der Datei, mit der
   konfektionieren die Produkte baut, nur Namen und Stapel, keine Schriftdaten. Ohne sie bricht der Bau ab. */
function erscheinungsbildFamilien(datei) {
  const m = JSON.parse(fs.readFileSync(datei || require('./vier-produkte.js').ERSCHEINUNGSBILD_AB_WERK_PFAD, 'utf8'));
  const schriften = [];
  for (const s of (Array.isArray(m.schriften) ? m.schriften : [])) {
    if (s && typeof s.woff2 === 'string' && s.woff2 && !schriften.some((x) => x.familie === s.familie)) schriften.push({ familie: s.familie, woff2: 'ab-werk' });
  }
  const stapel = m.basis && typeof m.basis['--font-inter'] === 'string' ? m.basis['--font-inter'] : '';
  if (!schriften.length || !stapel) throw new Error('Erscheinungsbild ab Werk ohne Schrift oder ohne Schriftstapel');
  return { gueltig: true, schriften, ebenen: { basis: { '--font-inter': stapel } } };
}
function registerTabellen() {
  const angaben = JSON.parse(fs.readFileSync(path.join(ORDNER, 'format-module', 'zuordnung-format-angaben-modul.json'), 'utf8')).zeilen;
  const ausAngaben = Object.entries(ANGABEN_IM_REGISTER).map(([stelle, k]) => {
    const [format, name] = stelle.split('.'), wert = (angaben[format] || {})[name];
    if (!Array.isArray(wert) || !wert.length) throw new Error('Format-Angaben: ' + stelle + ' fehlt');
    return [k, wert];
  });
  const areas = JSON.parse(fs.readFileSync(path.join(ORDNER, 'inhalt-module', 'bereich-ablauf-inhalt-modul.json'), 'utf8')).eintraege;
  const sections = Object.entries(AREA_SECTIONS).map(([name, k]) => {
    if (!areas[name] || !Object.keys(areas[name]).length) throw new Error('bereich-ablauf: ' + name + ' fehlt');
    return [k, areas[name]];
  });
  return Object.fromEntries(ausAngaben.concat(sections, [['einlassErscheinungsbild', erscheinungsbildFamilien()]], TABELLEN.map((k) => [_registerSchluessel(k), JSON.parse(fs.readFileSync(path.join(ORDNER, 'inhalt-module', k + '-inhalt-modul.json'), 'utf8')).eintraege])));
}

module.exports = { erscheinungsbildFamilien, inhaltAlsDaten, registerTabellen };
