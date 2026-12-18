'use strict';
/* Die Hilfe nennt den Vermerk „nicht verwendet“, solange die Anwendung ihn zeigt (16.12.2026, Bestand: vivodepot.de/hilfe/,
   Abschnitt „Erweiterungen und woher sie kommen“, und die Entscheidung vom 29.11.2026, dass die Zeile „nicht verwendet“ bleibt).
   Die Anwendung zeigt an einem nicht wirksamen Bereich STRINGS.erweiterungNichtVerwendetVermerk. Der Satz dazu stand live in
   der Hilfe, fehlte aber in der Quelle der Hilfe (hilfe:module-templates-echtheit.abschnitt0) und damit im Export für die
   Website, der aus dieser Quelle entsteht. Geprüft wird je Sprache: Der Hilfe-Absatz nennt den Vermerk wörtlich, wie ihn
   derselbe Textsatz führt.
   Rot-Beweis: auf dem Stand vor dem Wagen (df6a089eb) ist [Hilfe·Vermerk·Textsatz] rot. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const WURZEL = path.join(__dirname, '..');
const KERN = fs.readFileSync(path.join(WURZEL, 'vivodepot.html'), 'utf8');
const VERMERK = 'strings:erweiterungNichtVerwendetVermerk.text';
const ABSATZ = 'hilfe:module-templates-echtheit.abschnitt0';
const ANFUEHRUNG = { de: ['„', '“'], en: ['“', '”'] };
const texte = (datei) => JSON.parse(fs.readFileSync(path.join(WURZEL, 'tools', datei), 'utf8')).texte;
const zeigtVermerk = /STRINGS\.erweiterungNichtVerwendetVermerk\b/.test(KERN);

/* Rein: fehlt dem Absatz der Vermerk in den Anführungszeichen der Sprache? */
function absatzOhneVermerk(t, sprache) {
  const v = t[VERMERK];
  if (!v) return 'kein Vermerk im Textsatz';
  const [auf, zu] = ANFUEHRUNG[sprache];
  return String(t[ABSATZ] || '').includes(auf + v + zu) ? null : 'der Hilfe-Absatz nennt ' + auf + v + zu + ' nicht';
}

test('[Hilfe·Vermerk·Anwendung] die Anwendung zeigt den Vermerk an nicht wirksamen Bereichen', () => {
  assert.ok(zeigtVermerk, 'vivodepot.html nutzt STRINGS.erweiterungNichtVerwendetVermerk nicht mehr — dann gilt diese Probe nicht mehr und gehört angepasst');
});

test('[Hilfe·Vermerk·Textsatz] der Hilfe-Absatz zu Erweiterungen nennt den Vermerk wörtlich, de und en', () => {
  if (!zeigtVermerk) return;
  const fehlt = [];
  for (const s of ['de', 'en']) { const f = absatzOhneVermerk(texte(`textsatz-${s}-modul.json`), s); if (f) fehlt.push(s + ': ' + f); }
  // Die Pro-Textsätze reisen nicht in jeder Fassung mit; wo sie liegen, gilt dasselbe.
  for (const s of ['de', 'en']) {
    const datei = `textsatz-${s}-pro-modul.json`;
    if (!fs.existsSync(path.join(WURZEL, 'tools', datei))) continue;
    const f = absatzOhneVermerk(texte(datei), s); if (f) fehlt.push(s + '-pro: ' + f);
  }
  assert.deepEqual(fehlt, []);
});

test('[Hilfe·Vermerk·Gegenprobe] ein Absatz ohne den Vermerk und ein Vermerk in falschen Anführungszeichen werden gefunden', () => {
  const t = { [VERMERK]: 'nicht verwendet', [ABSATZ]: 'Zu jeder Erweiterung steht, woher sie kommt.' };
  assert.match(absatzOhneVermerk(t, 'de'), /nennt/);
  assert.match(absatzOhneVermerk({ ...t, [ABSATZ]: 'Vermerk "nicht verwendet".' }, 'de'), /nennt/);
  assert.equal(absatzOhneVermerk({ ...t, [ABSATZ]: 'den Vermerk „nicht verwendet“.' }, 'de'), null);
});
