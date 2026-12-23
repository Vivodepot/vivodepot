'use strict';
/* Das Fenster „Exportieren“ (flowHerausgebenZentral) nach Designhandbuch und Dummy „Herausgeben“:
   (a) Kopf: Titel nach der Sache („Exportieren“), darunter grau eine Unterzeile (.modal-unterzeile); kein Erklärsatz über der Wahl;
   (b) Wahlen als Liste mit Trennlinien (.hz-wahl.vd-bliste-zeile) statt gerahmter Einzelknöpfe (.btn-sek), in Gruppen mit kleiner
       Überschrift (.hz-gruppe); die Zusatzangabe der Patientenkurzakte steht als zweite Zeile IN ihrer Wahl, kein Satz dazwischen;
       Reihenfolge der Wahlen bleibt (Ganzes Depot, Anlässe mit Kurzakte und Zusammenstellen, Bereiche);
   (c) Texte nur über die Sprachmodule, kurz (keine Sätze mit Doppelpunkt), Privat und Pro gleich;
   (d) Erscheinungsbild „dummy“: Titel in Tinte, Schließen-Kreuz rechts, Gruppen und Zeilen; gelesen nur über das gebaute Modul
       (Abschnitt stil.dummy), nie über den Pfad der Quelle.
   Jede Prüfung ist eine Funktion über Quelltext, damit sie auch gegen einen früheren Stand läuft (Rot-Beweis). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(REPO, p), 'utf8');

function flowAus(kern) {
  const a = kern.indexOf('function flowHerausgebenZentral()');
  const b = kern.indexOf('const box = document.getElementById(\'modal-inhalt\');', a);
  return a < 0 || b < 0 ? '' : kern.slice(a, b);
}
function kernVerstoesse(kern) {
  const v = [];
  const flow = flowAus(kern);
  if (!flow) return ['flowHerausgebenZentral nicht gefunden'];
  if (/einst-hint/.test(flow)) v.push('Erklärsatz (einst-hint) im Fenster');
  if (/btn btn-sek/.test(flow)) v.push('gerahmte Einzelknöpfe (btn-sek) statt Listenzeilen');
  if (!/hz-wahl vd-bliste-zeile/.test(flow)) v.push('keine Listenzeile nach Elementvorlage handy-liste-zeile');
  if (!/class="hz-gruppe"/.test(flow)) v.push('keine Gruppenüberschrift');
  if (!/titelHTML:[^\n]*herausgebenWoherTitel[^\n]*modal-unterzeile[^\n]*herausgebenWoherHinweis/.test(flow)) v.push('Kopf ohne Unterzeile');
  if (!/\{ id: 'hz-kurzakte-unter', text: STRINGS\.herausgebenKurzakteUntertitel \}/.test(flow)) v.push('Kurzakte ohne zweite Zeile in der Wahl');
  const reihe = ['data-hz-ganzes', 'herausgebenAnlassHinweis', 'data-hz-kurzakte', 'data-hz-zusammenstellen', 'data-hz-anlass', 'herausgebenBereichHinweis', 'data-hz-sektor'];
  const pos = reihe.map((r) => flow.indexOf(r));
  if (pos.some((p) => p < 0) || pos.some((p, i) => i && p < pos[i - 1])) v.push('Reihenfolge der Wahlen: ' + JSON.stringify(pos));
  return v;
}
const KENNUNGEN = ['herausgebenWoherTitel', 'herausgebenWoherHinweis', 'herausgebenAnlassHinweis', 'herausgebenBereichHinweis'];
function texteVerstoesse(module) {
  const v = [];
  const wert = (m, k) => m.texte['strings:' + k + '.text'];
  for (const [name, m] of Object.entries(module)) {
    for (const k of KENNUNGEN) {
      const t = wert(m, k);
      if (typeof t !== 'string' || !t) { v.push(name + ': ' + k + ' fehlt'); continue; }
      if (/[:.?]\s*$/.test(t) || t.length > 60) v.push(name + ': ' + k + ' ist ein Satz („' + t + '“)');
    }
    if (wert(m, 'herausgebenWoherTitel') !== wert(m, 'herausgebenTitel')) v.push(name + ': Titel nicht nach der Sache (wie herausgebenTitel)');
  }
  for (const [a, b] of [['de', 'de-pro'], ['en', 'en-pro']]) {
    for (const k of KENNUNGEN) if (module[a] && module[b] && wert(module[a], k) !== wert(module[b], k)) v.push(a + '/' + b + ': ' + k + ' verschieden');
  }
  return v;
}
function stilVerstoesse(dummyStil) {
  const v = [];
  if (!/#modal-rueck \.modal-kopf h3 \{ color: var\(--ink\); \}/.test(dummyStil)) v.push('dummy: Fenstertitel nicht in Tinte');
  if (!/#modal-rueck \.modal-kopf \.modal-x \{ order: 1;/.test(dummyStil)) v.push('dummy: Schließen-Kreuz nicht rechts');
  if (!/\.herausgeben-chooser\.hz-liste \{ gap: 0; \}/.test(dummyStil)) v.push('dummy: Liste mit Abstand statt Trennlinien');
  if (!/\.hz-gruppe \{[^}]*text-transform: var\(--label-schreibung\)/.test(dummyStil)) v.push('dummy: Gruppenüberschrift ohne Etikett-Schreibung');
  if (!/\.hz-wahl-unter \{ color: var\(--ink3\)/.test(dummyStil)) v.push('dummy: zweite Zeile nicht grau');
  if (!/\.hz-wahl\[hidden\] \{ display: none; \}/.test(dummyStil)) v.push('dummy: verborgene Anlässe würden sichtbar');
  const a = dummyStil.indexOf('.hz-gruppe');
  if (a >= 0 && /\b\d+(px|rem|em)\b/.test(dummyStil.slice(a, dummyStil.indexOf('.hz-leer', a) + 60))) v.push('dummy: freie Länge statt Token');
  return v;
}
// Jede Sprachfassung, die in dieser Fassung des Repos liegt (Privat und Pro, weitere Sprachen nur, wo vorhanden).
const MODULE = () => Object.fromEntries(['de', 'en', 'de-pro', 'en-pro', 'fr'].filter((s) => fs.existsSync(path.join(REPO, 'tools', 'textsatz-' + s + '-modul.json')))
  .map((s) => [s, JSON.parse(lies('tools/textsatz-' + s + '-modul.json'))]));

test('[Export-Blatt·c] Texte kurz, über die Sprachmodule, Privat und Pro gleich', () => {
  assert.deepEqual(texteVerstoesse(MODULE()), []);
});
test('[Export-Blatt·d] Erscheinungsbild dummy (gebautes Modul): Titel Tinte, Kreuz rechts, Gruppen und Listenzeilen', () => {
  assert.deepEqual(stilVerstoesse(JSON.parse(lies('tools/erscheinung/erscheinungsbild-dummy-modul.json')).stil.dummy), []);
});
