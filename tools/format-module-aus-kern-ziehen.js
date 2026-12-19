#!/usr/bin/env node
'use strict';
/* Format-Module aus dem Kern ziehen (Kern raus, Klasse 5, 19.12.2026; Entscheidung „Alles raus aus dem Kern“).
   Liest die Format-Einträge (EXPORT_FORMATE, IMPORT_FORMATE) und die Zuordnungstabellen eines Kerns, der sie noch fest trägt, und
   schreibt je Format ein Format-Modul als Daten nach tools/format-module/. Code bleibt Kern-Mechanik: jede Funktion eines Eintrags
   (baue, erkennen, parse, einlesen …) und jeder Wandler einer Zuordnungszeile (transform, rueck …) wird im Modul nur mit seinem Namen
   genannt (`<format>.<schluessel>@1` bzw. `<tabelle>.<zeile>.<schluessel>@1`); der Kern hält die Funktionen unter diesen Namen.
   Ein Text an einem Eintrag (label, toast …) wird als Text-Schlüssel genannt, nie als Wert.

   Aufruf: node tools/format-module-aus-kern-ziehen.js [--kern <vivodepot.html>] [--ziel <ordner>] [--pruefen]
   Ohne --kern: der Kern dieses Baums. Nach dem Umzug (K5) trägt der Kern die Tabellen nicht mehr; dann mit --kern auf einen früheren
   Stand (z. B. `git show a7f8bd2f8:vivodepot.html > /tmp/k.html`). --pruefen schreibt nichts und meldet, ob die Dateien im Ziel dem Zug gleichen (Ausgang 1 sonst). */
const fs = require('fs');
const path = require('path');
const REPO = path.join(__dirname, '..');

const TABELLEN = Object.freeze([
  ['FHIR_IPS_MAPPING', 'fhir-ips'],
  ['IPS_VORSORGE_ABBILDUNG', 'ips-vorsorge'],
  ['VC_IDENTITAET_MAPPING', 'vc-identitaet'],
  ['XOEV_VERWALTUNG_MAPPING', 'xoev-verwaltung'],
  ['EDCI_BILDUNG_MAPPING', 'edci-bildung'],
  ['VC_FINANZEN_MAPPING', 'vc-finanzen'],
  ['VC_SOZIALVERSICHERUNG_MAPPING', 'vc-sozialversicherung'],
  ['VCARD_MAPPING', 'vcard'],
  ['XMELD_IDENTITAET_MAPPING', 'xmeld-identitaet'],
  ['XPS_STERBEFALL_ZUORDNUNG', 'xps-sterbefall'],
]);

// Die eigenen Formate des Depots (Sicherung, Wiederherstellung, Antworten auf eigene Blätter) bleiben Kern; sie werden nicht gezogen.
const KERN_EIGENE_IMPORT = Object.freeze(['vivodepot-datensatz', 'fhir-questionnaire-response', 'vivodepot-antwort-eigen', 'vivodepot-widerruf-eigen',
  'vivodepot-vereinbarung-bedingung', 'vivodepot-gespraechsblatt-eigen', 'json', 'vivodepot-beta']);

function argWert(name) { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; }

// Quelltext eines Eintrags `{ id: '<id>', …` innerhalb der Tabelle `name` (für die Text-Schlüssel hinter Gettern und Werten).
function eintragQuelle(quelle, name, id) {
  const a = quelle.indexOf('const ' + name + ' = Object.freeze([');
  if (a < 0) return '';
  const e = quelle.indexOf('\n]);', a);
  const block = quelle.slice(a, e);
  const i = block.indexOf("{ id: '" + id + "'");
  if (i < 0) return '';
  const n = block.indexOf("\n  { id: '", i + 1);
  return block.slice(i, n < 0 ? block.length : n);
}

// Daten eines Werts; Funktionen → Name. `pfad` bildet den Namen.
function alsDaten(wert, pfad, wandler) {
  if (typeof wert === 'function') { const n = pfad + '@1'; wandler.add(n); return { wandler: n }; }
  if (Array.isArray(wert)) return wert.map((w, i) => alsDaten(w, pfad + '.' + i, wandler));
  if (wert && typeof wert === 'object') {
    if (wert instanceof RegExp) return { muster: wert.source, flags: wert.flags };
    const o = {};
    for (const k of Object.keys(wert)) {
      const d = Object.getOwnPropertyDescriptor(wert, k);
      if (d.get) { o[k] = { getter: pfad + '.' + k + '@1' }; wandler.add(pfad + '.' + k + '@1'); continue; }
      o[k] = alsDaten(wert[k], pfad + '.' + k, wandler);
    }
    return o;
  }
  return wert;
}

function formatEintragZiehen(e, tabelle, quelle, wandler) {
  const src = eintragQuelle(quelle, tabelle, e.id);
  // Zwei Arten Text: `get label() { return STRINGS.x; }` liest bei jedem Zugriff (Sprachwechsel), `toast: STRINGS.x` einmal beim Laden.
  const texteGetter = {}, texte = {};
  for (const m of src.matchAll(/get (\w+)\(\) \{ return STRINGS\.(\w+); \}/g)) texteGetter[m[1]] = m[2];
  for (const m of src.matchAll(/(?:^|[\s,{])(\w+): STRINGS\.(\w+)\b(?!\s*\()/g)) if (!texteGetter[m[1]]) texte[m[1]] = m[2];
  const daten = {};
  for (const k of Object.keys(e)) {
    if (texte[k] || texteGetter[k]) continue;
    const d = Object.getOwnPropertyDescriptor(e, k);
    if (d.get) { const n = e.id + '.' + k + '@1'; wandler.add(n); daten[k] = { getter: n }; continue; }
    daten[k] = alsDaten(e[k], e.id + '.' + k, wandler);
  }
  return { daten, texte, texteGetter };
}

function ziehen(kernPfad) {
  const { ladeKern } = require(path.join(REPO, 'tests', 'load-kern.js'));
  const V = ladeKern({ htmlPfad: kernPfad, blank: true }).V;
  const quelle = fs.readFileSync(kernPfad, 'utf8');
  // Nicht jede Tabelle reicht ladeKern hinaus: dann das Literal aus dem Quelltext (Funktionen darin werden nur benannt, nie gerufen).
  const tabelleLesen = (name) => {
    if (V[name] != null) return V[name];
    const a = quelle.indexOf('const ' + name + ' = ');
    if (a < 0) return null;
    const ende = [quelle.indexOf('\n});', a), quelle.indexOf('\n]);', a)].filter((i) => i >= 0).sort((x, y) => x - y)[0] + 4;
    return new Function(quelle.slice(a, ende) + '\nreturn ' + name + ';')();
  };
  const module = new Map();   // format-id → Modul
  const modul = (id) => {
    if (!module.has(id)) module.set(id, { modulTyp: 'formatEintrag', format: id, moduleVersion: 1, herkunft: 'aus-kern-gezogen' });
    return module.get(id);
  };
  const wandlerAlle = new Set();
  for (const [name, richtung] of [['EXPORT_FORMATE', 'export'], ['IMPORT_FORMATE', 'import']]) {
    const liste = V[name];
    if (!Array.isArray(liste)) throw new Error(name + ' fehlt im Kern ' + kernPfad);
    liste.forEach((e, reihe) => {
      if (richtung === 'import' && KERN_EIGENE_IMPORT.includes(e.id)) return;
      const w = new Set();
      const { daten, texte, texteGetter } = formatEintragZiehen(e, name, quelle, w);
      w.forEach((n) => wandlerAlle.add(n));
      const m = modul(e.id);
      m[richtung] = Object.assign({ reihe, schluessel: Object.keys(e) }, daten, Object.keys(texte).length ? { texte } : {}, Object.keys(texteGetter).length ? { texteGetter } : {});
    });
  }
  const tabellen = {};
  for (const [name, kennung] of TABELLEN) {
    const t = tabelleLesen(name);
    if (t == null) throw new Error(name + ' fehlt im Kern ' + kernPfad);
    const w = new Set();
    tabellen[kennung] = { name, zeilen: alsDaten(t, kennung, w) };
    w.forEach((n) => wandlerAlle.add(n));
  }
  return { module: [...module.values()], tabellen, wandler: [...wandlerAlle].sort() };
}

// Begriffe eines Formats (Codes, Profile, Anzeigetexte des Standards), bisher aus code-listen/terminologie/<format>.json ins Gerüst gebacken:
// sie gehen mit dem Format-Modul (Schlüssel `begriffe`, samt `_zweck`/`_herkunft` für Lizenz und Namensnennung). Nach dem Umzug liegt die
// Datei nicht mehr dort; dann bleiben die Begriffe des vorhandenen Moduls stehen.
function begriffeFuer(format, ziel) {
  const quelle = path.join(REPO, 'code-listen', 'terminologie', format + '.json');
  if (fs.existsSync(quelle)) return JSON.parse(fs.readFileSync(quelle, 'utf8'));
  const modul = path.join(ziel, format + '-format-modul.json');
  if (fs.existsSync(modul)) { const m = JSON.parse(fs.readFileSync(modul, 'utf8')); if (m.begriffe) return m.begriffe; }
  return null;
}
const BEGRIFFE_UMGEZOGEN = Object.freeze(['isik']);
/* Inhalte, die im Kern im Leser selbst standen (19.12.2026): der ELSTER-Leser schrieb Zielfeld und Beschriftungen der Sammel-Notiz fest
   (`_elsterFelder`). Sie gehen in den Import-Teil des Moduls; der Kern liest sie dort. Die Beschriftungen sind deutsch (`sprache`). */
const ZUSAETZE_IMPORT = Object.freeze({
  elster: { sprache: 'de', notiz: { sektor: 'finance', feld: 'taxParticulars' },
    beschriftungen: { steuerId: 'Steuer-ID', finanzamt: 'Finanzamt', steuernummer: 'Steuernummer', veranlagung: 'Veranlagung',
      bruttoarbeitslohn: 'Bruttoarbeitslohn', lohnsteuer: 'Lohnsteuer' } },
});

function dateien(erg, ziel) {
  const out = {};
  for (const m of erg.module) {
    if (BEGRIFFE_UMGEZOGEN.includes(m.format)) { const b = begriffeFuer(m.format, ziel); if (b) m.begriffe = b; }
    const z = ZUSAETZE_IMPORT[m.format];
    if (z && m.import) { Object.assign(m.import, z); m.import.schluessel = m.import.schluessel.concat(Object.keys(z).filter((k) => !m.import.schluessel.includes(k))); }
    out[m.format + '-format-modul.json'] = m;
  }
  for (const [k, t] of Object.entries(erg.tabellen)) out['zuordnung-' + k + '-modul.json'] = { modulTyp: 'formatZuordnung', zuordnung: k, moduleVersion: 1, herkunft: 'aus-kern-gezogen', name: t.name, zeilen: t.zeilen };
  out['wandler-namen.json'] = { hinweis: 'Namen der Kern-Mechanik, die die Format-Module nennen; der Kern hält je Name eine Funktion.', namen: erg.wandler };
  return out;
}

if (require.main === module) {
  const kern = argWert('--kern') || path.join(REPO, 'vivodepot.html');
  const ziel = argWert('--ziel') || path.join(REPO, 'tools', 'format-module');
  const d = dateien(ziehen(kern), ziel);
  if (process.argv.includes('--pruefen')) {
    let ab = 0;
    for (const [n, inhalt] of Object.entries(d)) {
      const p = path.join(ziel, n);
      const soll = JSON.stringify(inhalt, null, 2) + '\n';
      if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== soll) { ab++; console.log('abweichend: ' + n); }
    }
    console.log(ab ? ab + ' Dateien abweichend' : 'gleich: ' + Object.keys(d).length + ' Dateien');
    process.exit(ab ? 1 : 0);
  }
  fs.mkdirSync(ziel, { recursive: true });
  for (const [n, inhalt] of Object.entries(d)) fs.writeFileSync(path.join(ziel, n), JSON.stringify(inhalt, null, 2) + '\n');
  console.log('geschrieben: ' + Object.keys(d).length + ' Dateien nach ' + path.relative(REPO, ziel));
}
module.exports = { ziehen, dateien, TABELLEN, KERN_EIGENE_IMPORT };
