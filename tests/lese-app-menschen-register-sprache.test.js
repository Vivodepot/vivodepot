'use strict';
/* Lese-App: das Personenregister („Meine Menschen“) erscheint in einer englischen Datei englisch (Befund 01.12.2026).
   Die Lese-App zeigt das Register als Feld `menschen` des Bereichs people (tools/build-sektoren-lesen.js, MENSCHEN_REGISTER_SEKTION).
   Sie suchte die Beschriftung unter `people.menschen.label`; das Sprachmodul trägt sie wie der Kern unter dem Stamm `menschenRegister`
   (MENSCHEN_REGISTER_FELD). Darum stand über der Liste weiter „Menschen, die mir wichtig sind“, und die Unterfelder blieben deutsch.
   Rot-Beweis: ohne den Kennungs-Stamm des Felds erscheint die deutsche Überschrift wieder. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeLesen, LESEN_PATH } = require('./load-lesen.js');

const EN = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'textsatz-en-modul.json'), 'utf8'));
const LESEN = fs.readFileSync(LESEN_PATH, 'utf8');
const ANNA = { id: 'p1', name: 'Anna Beispiel', beziehung: 'Schwester', tel: '0151 0000000', city: 'Berlin' };

function peopleHTML(html) {
  const L = ladeLesen(html ? { html } : {}).V;
  L.setData(L._foldVollmachtenLesen({ sektoren: {}, menschen: [ANNA], textsatzModule: [],
    abWerkMitschrift: { bereich: [], sprache: JSON.parse(JSON.stringify(EN)), logikModul: [] } }));
  assert.equal(L.textsatzSpracheAktiv(), 'en', 'Vorbedingung: die Datei ist englisch');
  return { L, h: L.sektorHTML('people') };
}
const deutscheBeschriftungen = (L) => {
  const feld = L.SEKTOR_BY_ID.people.sektionen.flatMap((s) => s.felder).find((f) => f.id === 'menschen');
  assert.ok(feld, 'Vorbedingung: der Bereich people führt das Feld menschen');
  return { titel: feld.label, unter: ['beziehung', 'tel', 'city'].map((id) => feld.unterFelder.find((u) => u.id === id).label) };
};

test('[Menschen·Sprache] eine englische Datei zeigt Überschrift und Unterfelder des Personenregisters englisch', () => {
  const { L, h } = peopleHTML();
  const de = deutscheBeschriftungen(L);
  assert.ok(h.includes('Anna Beispiel'), 'Positivkontrolle: die Person steht in der Ansicht');
  assert.ok(h.includes(EN.texte['menschenRegister.label']), 'die englische Überschrift fehlt');
  for (const id of ['beziehung', 'tel', 'city']) {
    assert.ok(h.includes(EN.texte['menschenRegister/' + id + '.label']), 'englische Beschriftung fehlt: ' + id);
  }
  assert.equal(h.includes(de.titel), false, 'die deutsche Überschrift erscheint: ' + de.titel);
  for (const t of de.unter) assert.equal(h.includes('>' + t + '<'), false, 'eine deutsche Unterfeld-Beschriftung erscheint: ' + t);
});

test('[Menschen·Sprache·Rot-Beweis] ohne den Kennungs-Stamm des Felds erscheint die deutsche Überschrift', () => {
  const ZEILE = "      if (f && f.id === feldId && typeof f.kennung === 'string' && f.kennung) return f.kennung;\n";
  assert.equal(LESEN.split(ZEILE).length, 2, 'die Zeile steht genau einmal — sonst trifft die Mutation nichts');
  const { L, h } = peopleHTML(LESEN.replace(ZEILE, '      /* MUTATION */\n'));
  assert.ok(h.includes(deutscheBeschriftungen(L).titel), 'ohne den Stamm bleibt die Überschrift deutsch — die Probe misst den Fix');
});
