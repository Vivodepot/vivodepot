#!/usr/bin/env node
'use strict';
/* Inhalts-Module aus dem Kern ziehen (Kern raus, Klasse 4, 19.12.2026; Entscheidung „Alles raus aus dem Kern“).
   Liest die Inhaltstabellen eines Kerns, der sie noch fest trägt (welche Felder auf welcher Karte, an welcher Ereignis-Achse, auf der
   Notfallkarte, als Leitfeld, je Migrationsgruppe) und schreibt je Tabelle ein Inhalts-Modul als Daten nach
   tools/inhalt-module/. Funktionen bleiben Kern-Mechanik und stehen im Modul nur mit ihrem Namen: mit dem Namen aus INHALT_MECHANIK,
   wenn der Kern die Funktion dort führt (22.12.2026), sonst `<inhalt>.<pfad>@1`; Getter ebenso.
   Die Module card-* zieht es nicht: Sie tragen mehr als die früheren Kern-Tabellen (Rang, Gruppe, Pflichtangabe, Textschlüssel).
   Die Module der Vorsorge und der Ausgabe-Zwecke (vorsorge-*, ausgabe-zwecke; 22.12.2026) zieht es nicht: ihre Tabellen trugen Getter und
   Bausteine, das Modul nennt stattdessen die Quelle jedes Textes.

   Die Zuordnung früherer Kennungen (kennungs-zuordnung, format-schluessel-zuordnung) schreibt tools/build-kennung-mapping-region.js aus ihren Quellen.

   Aufruf: node tools/inhalt-module-aus-kern-ziehen.js [--kern <vivodepot.html>] [--ziel <ordner>] [--pruefen] */
const fs = require('fs');
const path = require('path');
const REPO = path.join(__dirname, '..');

const INHALTE = Object.freeze([
  ['SEKTION_STATUSKARTEN_CLUSTER', 'statuskarten'],
  ['EREIGNIS_ACHSE_FELDER', 'ereignis-achse'],
  ['ERKENNUNG_LEITFELDER', 'erkennung-leitfelder'],
  ['_KORB1_GRUPPEN', 'korb1-gruppen'],
  ['CROSS_SEKTOR_FELDER', 'lese-sichten'],
  // Altbestand (22.12.2026): womit der Kern ältere Dateien und die der Vorgänger-App liest.
  ['ALT_LABEL_REGISTER', 'fruehere-felder'],
  ['B16_FELDER', 'b16-felder'],
  ['B16_INSTRUMENT_IMPORT', 'b16-instrumente'],
  ['B16_SCHRITTE', 'b16-schritte'],
  ['_BEREICH_ALT_LABEL', 'bereichsnamen-frueher'],
  ['SUBDEPOT_AKZENTE_FRUEHER', 'akzente-frueher'],
  ['_DOKUMENTTYPEN_FRUEHER', 'dokumenttypen-frueher'],
  ['_PRO_IDENTITAET_FRUEHER', 'pro-identitaet-frueher'],
  ['_ALTBESTAND_STUFEN', 'altbestand-stufen'],
  ['_SITUATIONSFELDER_FRUEHER', 'situationsfelder-frueher'],
  ['RECHTSRAUM_ALIAS', 'rechtsraum-alias'],
  ['INSTITUTION_ART_EINGEBAUT', 'institutions-arten'],
  ['_DEPOT_TONES', 'depot-tones'],
  ['PW_BLOCKLISTE', 'common-passwords'],
  ['_NUMBER_LENGTHS', 'number-lengths'],
]);

function argWert(name) { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; }

function alsDaten(wert, pfad, namen, mechanik = {}) {
  if (typeof wert === 'function') { const n = Object.keys(mechanik).find((k) => mechanik[k] === wert) || pfad + '@1'; namen.add(n); return { wandler: n }; }
  if (Array.isArray(wert)) return wert.map((w, i) => alsDaten(w, pfad + '.' + i, namen, mechanik));
  if (wert && typeof wert === 'object') {
    if (wert instanceof RegExp) return { muster: wert.source, flags: wert.flags };
    const o = {};
    for (const k of Object.keys(wert)) {
      const d = Object.getOwnPropertyDescriptor(wert, k);
      if (d.get) { const n = pfad + '.' + k + '@1'; namen.add(n); o[k] = { getter: n }; continue; }
      o[k] = alsDaten(wert[k], pfad + '.' + k, namen, mechanik);
    }
    return o;
  }
  return wert;
}

function ziehen(kernPfad) {
  const { ladeKern } = require(path.join(REPO, 'tests', 'load-kern.js'));
  // Gebacken (privat-de): ein Kern, der die Tabellen noch fest trägt, liefert sie so wie vorher; ein Kern nach Klasse 4 liefert sie aus den
  // Inhalts-Modulen des Produkts zurück, --pruefen belegt dann den Rundweg Modul → Kern → Modul.
  const k = ladeKern({ htmlPfad: kernPfad, backen: true });
  const V = k.V;
  const out = {}, alle = new Set();
  for (const [name, kennung] of INHALTE) {
    let t = V[name];
    if (t == null && typeof V.__kernWert === 'function') t = V.__kernWert(name);
    if (t == null) { out[kennung] = null; continue; }
    const namen = new Set();
    out[kennung] = { modulTyp: 'inhalt', inhalt: kennung, moduleVersion: 1, herkunft: 'aus-kern-gezogen', name, eintraege: alsDaten(t, kennung, namen, V.INHALT_MECHANIK) };
    namen.forEach((n) => alle.add(n));
  }
  return { module: out, wandler: [...alle].sort() };
}

if (require.main === module) {
  const kern = argWert('--kern') || path.join(REPO, 'vivodepot.html');
  const ziel = argWert('--ziel') || path.join(REPO, 'tools', 'inhalt-module');
  const erg = ziehen(kern);
  const d = {};
  for (const [k, m] of Object.entries(erg.module)) { if (m) d[k + '-inhalt-modul.json'] = m; else console.log('nicht erreichbar über ladeKern: ' + k); }
  d['wandler-namen.json'] = { hinweis: 'Namen der Kern-Mechanik, die die Inhalts-Module nennen; der Kern hält je Name eine Funktion.', namen: erg.wandler };
  if (process.argv.includes('--pruefen')) {
    let ab = 0;
    for (const [n, inhalt] of Object.entries(d)) { const p = path.join(ziel, n); if (!fs.existsSync(p) || fs.readFileSync(p, 'utf8') !== JSON.stringify(inhalt, null, 2) + '\n') { ab++; console.log('abweichend: ' + n); } }
    process.exit(ab ? 1 : 0);
  }
  fs.mkdirSync(ziel, { recursive: true });
  for (const [n, inhalt] of Object.entries(d)) fs.writeFileSync(path.join(ziel, n), JSON.stringify(inhalt, null, 2) + '\n');
  console.log('geschrieben: ' + Object.keys(d).length + ' Dateien nach ' + path.relative(REPO, ziel));
}
module.exports = { ziehen, INHALTE };
