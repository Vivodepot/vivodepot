'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Fehlen in EINER Ansicht mehrere Namen, bleiben die Zeilen unterscheidbar (30.11.2026)
   ────────────────────────────────────────────────────────────────────────
   Wo ein Name fehlt, steht ein Sammelname statt der technischen Kennung (anzeigeName). Fehlten in
   einer Antwort mehrere Bezeichnungen, hießen alle Zeilen „Angabe“ und waren nicht zu unterscheiden.
   Jetzt trägt jeder Sammelname eine laufende Nummer, sobald mehr als einer fehlt; fehlt nur einer,
   steht er allein. Dazu: die englische Bezeichnung für ein Vorsorgedokument meint nicht nur die
   medizinische Vorausplanung (Vollmachten und Betreuungsverfügung gehören dazu).

   Die Proben:
     - anzeigeNamenListe: zwei fehlen → nummeriert; einer fehlt → ohne Nummer; vorhandene bleiben
     - antwortKopieModell: zwei Felder ohne Bezeichnung → zwei verschiedene Beschriftungen
     - ROT-BEWEIS: ohne die Nummerierung (Kopie des Kerns, Aufruf zurückgebaut) sind die Beschriftungen gleich
     - EN: der Sammelname des Vorsorgedokuments nennt keine reine medizinische Vorausplanung
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');

const KERN = fs.readFileSync(path.join(__dirname, '..', 'vivodepot.html'), 'utf8');
const EN = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'textsatz-en-modul.json'), 'utf8'));
const DS = { felder: [{ label: 'Name', wert: 'Rosa' }, { wert: 'a' }, { label: '  ', wert: 'b' }] };

test('[Sammelname·Nummer] zwei fehlen: nummeriert; einer fehlt: allein; vorhandene bleiben', () => {
  const { V } = ladeKern();
  const S = V.STRINGS.anzeigeSammelFeld;
  assert.deepEqual(V.anzeigeNamenListe(['A', '', undefined], S), ['A', S + ' 1', S + ' 2']);
  assert.deepEqual(V.anzeigeNamenListe(['A', null], S), ['A', S]);
  assert.deepEqual(V.anzeigeNamenListe([], S), []);
});

test('[Sammelname·Nummer] die Kopie einer Antwort beschriftet zwei Felder ohne Bezeichnung verschieden', () => {
  const { V } = ladeKern();
  const labels = V.antwortKopieModell({ anfrage: {} }, DS).felder.map((f) => f.label);
  assert.equal(labels[0], 'Name');
  assert.notEqual(labels[1], labels[2], 'zwei Zeilen ohne Bezeichnung sind unterscheidbar: ' + labels.join(' | '));
});

test('[Sammelname·Nummer·Rot-Beweis] ohne die Nummerierung tragen beide Zeilen dieselbe Beschriftung', () => {
  const alt = 'const namen = anzeigeNamenListe(fs.map((f) => f && f.label), STRINGS.anzeigeSammelFeld);';
  assert.ok(KERN.includes(alt), 'die Stelle steht im Kern');
  const ohne = KERN.replace(alt, 'const namen = fs.map((f) => anzeigeName(f && f.label, STRINGS.anzeigeSammelFeld));');
  const tmp = path.join(os.tmpdir(), 'kern-ohne-nummer-' + process.pid + '.html');
  fs.writeFileSync(tmp, ohne);
  let V;
  try { V = ladeKern({ htmlPfad: tmp, backen: true }).V; } finally { fs.rmSync(tmp, { force: true }); }
  const labels = V.antwortKopieModell({ anfrage: {} }, DS).felder.map((f) => f.label);
  assert.equal(labels[1], labels[2], 'ohne Nummer fallen beide auf denselben Sammelnamen');
});

test('[Sammelname·Vorsorge·EN] das Vorsorgedokument heißt nicht nur medizinische Vorausplanung', () => {
  const t = EN.texte['strings:anzeigeSammelVorsorge.text'];
  assert.ok(t && !/advance care/i.test(t), 'EN: ' + t);
});
