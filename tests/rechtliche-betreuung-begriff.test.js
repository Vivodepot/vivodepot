'use strict';
/* ════════════════════════════════════════════════════════════════════════
   „rechtliche Betreuung“, nicht „gesetzliche Betreuung“ (01.11.2026)
   ────────────────────────────────────────────────────────────────────────
   Das BGB in der Fassung seit 01.01.2023 nennt sie „rechtliche Betreuung“ (Titel 3) und den „rechtlichen
   Betreuer“ (§ 1814 Abs. 1). „Gesetzliche Betreuung“ kommt im Gesetz nicht vor. Englisch nach U2-ADR-195:
   der Betreuer ist ein „court-appointed representative“, das Gericht nach der amtlichen Übersetzung der
   „custodianship court“; „Statutory legal representation“ beschrieb die Sache ungenau.

   Klassen-Wächter: kein „gesetzliche Betreuung“ in den Texten, die das Produkt zeigt (Textsatz DE und
   DE-Pro, Kern, Bürgermodul; die Lese-App hält ihre eigene Probe), kein „Statutory legal representation“ im Englischen. Die Kennungen
   (`gesetzliche_betreuung`, `betreuung`) bleiben, damit gespeicherte Daten gültig bleiben. ADRs und Fixtures
   sind Geschichte und nicht Gegenstand.
   ════════════════════════════════════════════════════════════════════════ */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const WURZEL = path.join(__dirname, '..');
const lies = (p) => fs.readFileSync(path.join(WURZEL, p), 'utf8');
const ALT_DE = /gesetzlichen? Betreuung|gesetzliche[rn]? Betreuer/i;
const ALT_EN = /Statutory legal representation/i;

// Die Sprachmodule von Pro und das Bürgermodul liegen nicht in jedem Zuschnitt: nur im öffentlichen Zuschnitt (istOeffentlich)
// entfällt eine fehlende Datei; im Kanon fehlt keine still.
const { istOeffentlich } = require('./helfer/nur-privat.js');
const TOOLS_DE = ['textsatz-de-modul.json', 'textsatz-de-pro-modul.json', ['buergermodul', 'vd-de-sprache.json']];
const TOOLS_EN = ['textsatz-en-modul.json', 'textsatz-en-pro-modul.json'];
const vorhanden = (liste) => liste.map((d) => path.join('tools', ...[].concat(d))).filter((p) => !istOeffentlich() || fs.existsSync(path.join(WURZEL, p)));

function alteZeilen(datei, re) {
  return lies(datei).split('\n').map((z, i) => [i + 1, z]).filter(([, z]) => re.test(z)).map(([n, z]) => n + ': ' + z.trim().slice(0, 120));
}

test('[Betreuung·Begriff·Klasse] kein „gesetzliche Betreuung“ in den Texten des Produkts', () => {
  for (const datei of [...vorhanden(TOOLS_DE), 'vivodepot.html']) {
    assert.deepEqual(alteZeilen(datei, ALT_DE), [], datei);
  }
});

test('[Betreuung·Begriff·Klasse] kein „Statutory legal representation“ im Englischen', () => {
  for (const datei of vorhanden(TOOLS_EN)) {
    assert.deepEqual(alteZeilen(datei, ALT_EN), [], datei);
  }
});

test('[Betreuung·Begriff·Rot-Beweis] der Wächter findet den alten Begriff in einer Zeile', () => {
  const zeile = '"strings:x.text": "gesetzliche Betreuung (Bestellung durch das Betreuungsgericht)",';
  assert.ok(ALT_DE.test(zeile));
  assert.ok(ALT_DE.test('ein gesetzlicher Betreuer'));
  assert.ok(ALT_EN.test('Statutory legal representation (custodianship court)'));
  assert.ok(!ALT_DE.test('rechtliche Betreuung (Bestellung durch das Betreuungsgericht)'));
});

test('[Betreuung·Begriff] die Grundlage heißt rechtliche Betreuung, englisch Court-appointed representation', () => {
  const de = JSON.parse(lies('tools/textsatz-de-modul.json')).texte;
  const en = JSON.parse(lies('tools/textsatz-en-modul.json')).texte;
  assert.equal(de['strings:grundlageLabelGesetzlicheBetreuung.text'], 'rechtliche Betreuung (Bestellung durch das Betreuungsgericht)');
  assert.equal(en['strings:grundlageLabelGesetzlicheBetreuung.text'], 'Court-appointed representation (custodianship court)');
  assert.equal(de['people.childrenAndDependants/basisOfRepresentation/betreuung.label'], 'rechtliche Betreuung');
  assert.equal(en['people.childrenAndDependants/basisOfRepresentation/betreuung.label'], 'Court-appointed representation');
});

test('[Beratungshilfe·BG-024] die Fragen gelten dem, was die Person hat', () => {
  const de = JSON.parse(lies('tools/textsatz-de-modul.json')).texte;
  const en = JSON.parse(lies('tools/textsatz-en-modul.json')).texte;
  assert.equal(de['dok:zugang-zum-recht-beratungshilfe#2/schulden.frage'], 'Welche Kredite und Schulden haben Sie?');
  assert.match(de['dok:zugang-zum-recht-beratungshilfe#2/2.texte[0]'], /Die Kontenliste zeigt Ihre Konten, nicht wie viel Geld darauf liegt\./);
  assert.equal(en['dok:zugang-zum-recht-beratungshilfe#2/schulden.frage'], 'What loans and debts do you have?');
  assert.match(en['dok:zugang-zum-recht-beratungshilfe#2/2.texte[0]'], /The account list shows your accounts, not how much money is in them\./);
  assert.doesNotMatch(de['dok:zugang-zum-recht-beratungshilfe#2/2.texte[0]'], /welche Konten es gibt/);
});
