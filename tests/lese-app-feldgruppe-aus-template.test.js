'use strict';
/* Die Lese-App gruppiert einen Abschnitt nach den Karten, die das Bereichs-Template trägt (02.12.2026).
   Der Kern zeigt die Karten eines Abschnitts aus `karten` des Templates (_sektionKartenListe); die Lese-App zeigte bis hierher eine
   lose Zeilenfolge, und eine neue Karte wie „Medikation“ erschien dort nie.
   Geprüft wird: die erzeugten SEKTOREN tragen die Karten des Templates; der Titel einer Karte ist der Text des Textsatzes
   (`feldgruppe.<id>.label`), nie ein Literal im Code; die Reihenfolge folgt dem Template (Medikation direkt nach „Im Notfall“);
   ein Feld steht unter seiner Karte; die Zurückhaltung sensibler Werte bleibt.
   Rot-Beweis: eine Lese-App, die `karten` nicht liest, zeigt keinen Kartentitel mehr. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ladeLesen, LESEN_PATH } = require('./load-lesen.js');
const { ladeKern } = require('./load-kern.js');

const REPO = path.join(__dirname, '..');
/* Das Template, wie der Kern es ausliefert (V.bereicheAlle(), dieselbe Quelle wie tools/build-sektoren-lesen.js): so läuft die Probe
   auch im öffentlichen Zuschnitt. */
const GESUNDHEIT = ladeKern().V.bereicheAlle().find((b) => b.id === 'health');
const TEXTE = JSON.parse(fs.readFileSync(path.join(REPO, 'tools', 'textsatz-de-modul.json'), 'utf8')).texte;
const HTML = fs.readFileSync(LESEN_PATH, 'utf8');

/* Die Abschnitte des Templates, die Karten tragen; die Probe läuft über alle, nicht über eine Kennung. */
const MIT_KARTEN = (GESUNDHEIT.sektionen || []).filter((s) => Array.isArray(s.karten) && s.karten.length);
const titel = (id) => TEXTE['feldgruppe.' + id + '.label'];
const kartenTitelIn = (html) => [...html.matchAll(/<h3 class="vd-h3 feldgruppe-titel">([^<]*)<\/h3>/g)].map((m) => m[1]);
const ohneEscape = (t) => t.replace(/&amp;/g, '&');

/* Der Wert je Feld: der erste Feld-Eintrag jeder Karte bekommt einen Text, damit jede Karte etwas zeigt. */
function depotMitEinemFeldJeKarte(sektion) {
  const werte = {};
  for (const k of sektion.karten) {
    const feld = sektion.felder.find((f) => f.id === k.felder.find((id) => {
      const d = sektion.felder.find((x) => x.id === id);
      return d && (d.typ === 'text' || d.typ === 'textarea') && !d.sichtbarWenn;
    }));
    if (feld) werte[feld.id] = 'Probe ' + feld.id;
  }
  return werte;
}

test('[Lese-App·Karten] Vorbedingung: das Template trägt Karten, und jede hat einen Titel im Textsatz', () => {
  assert.ok(MIT_KARTEN.length >= 1, 'kein Abschnitt mit karten im Gesundheits-Template');
  for (const s of MIT_KARTEN) for (const k of s.karten) assert.equal(typeof titel(k.id), 'string', 'kein Titel für ' + k.id);
});

test('[Lese-App·Karten] die erzeugten SEKTOREN tragen die Karten des Templates (Kennung, Felder, Reihenfolge)', () => {
  const { V } = ladeLesen();
  for (const s of MIT_KARTEN) {
    const lese = V.SEKTOR_BY_ID.health.sektionen.find((x) => x.id === s.id);
    assert.ok(lese, 'Abschnitt fehlt in der Lese-App: ' + s.id);
    const form = (liste) => JSON.parse(JSON.stringify((liste || []).map((k) => ({ id: k.id, felder: k.felder }))));   // zwei Ladevorgänge, zwei Realms: verglichen wird die Form
    assert.deepEqual(form(lese.karten), form(s.karten));
    for (const k of lese.karten) assert.equal(k.label, titel(k.id), 'Rückfall-Titel der Karte ' + k.id + ' ist nicht der Text des Textsatzes');
  }
});

test('[Lese-App·Karten] jede Karte steht mit ihrem Titel aus dem Textsatz, in der Reihenfolge des Templates', () => {
  const { V } = ladeLesen();
  for (const s of MIT_KARTEN) {
    V.setData({ sektoren: { health: depotMitEinemFeldJeKarte(s) } });
    const html = V.sektorHTML('health');
    const erwartet = s.karten.filter((k) => Object.keys(depotMitEinemFeldJeKarte(s)).some((id) => k.felder.includes(id))).map((k) => titel(k.id));
    assert.ok(erwartet.length >= 2, 'Vorbedingung: mindestens zwei Karten mit Eintrag');
    assert.deepEqual(kartenTitelIn(html).map(ohneEscape), erwartet);
  }
});

test('[Lese-App·Karten] Medikation steht als eigene Karte direkt nach „Im Notfall“, das Feld darunter, der Wert bleibt zurückgehalten', () => {
  const { V } = ladeLesen();
  const s = MIT_KARTEN.find((x) => x.karten.some((k) => k.felder.includes('medicationOngoing')));
  assert.ok(s, 'Vorbedingung: eine Karte nennt medicationOngoing');
  const ids = s.karten.map((k) => k.id);
  const medKarte = s.karten.find((k) => k.felder.includes('medicationOngoing'));
  const notfall = s.karten[ids.indexOf(medKarte.id) - 1];
  assert.ok(notfall && notfall.felder.includes('allergiesMedicationFoodOther'), 'Vorbedingung: die Karte davor ist die Notfall-Karte');
  V.setData({ sektoren: { health: { allergiesMedicationFoodOther: 'Penicillin-Probe', medicationOngoing: 'Ramipril-Probe 5 mg' } } });
  const html = V.sektorHTML('health');
  assert.deepEqual(kartenTitelIn(html).map(ohneEscape), [titel(notfall.id), titel(medKarte.id)]);
  const felder = V.SEKTOR_BY_ID.health.sektionen.find((x) => x.id === s.id).felder;
  const medLabel = felder.find((f) => f.id === 'medicationOngoing').label;
  const iMed = html.indexOf('feldgruppe-titel">' + titel(medKarte.id) + '<');
  assert.ok(iMed > 0, 'Kartentitel Medikation fehlt');
  assert.ok(html.indexOf(medLabel) > iMed, 'die Zeile der Medikation steht nicht unter ihrer Karte');
  assert.equal(html.indexOf(medLabel), html.lastIndexOf(medLabel), 'die Medikation steht zweimal');
  assert.doesNotMatch(html, /Ramipril-Probe|Penicillin-Probe/, 'ein sensibler Wert wurde gezeigt');
});

test('[Lese-App·Karten] kein Kartenname als Literal im Code: Kennungen und Titel stehen nur in den erzeugten Regionen', () => {
  const ohneRegionen = HTML
    .replace(/\/\* SEKTOREN:BEGIN[\s\S]*?\/\* SEKTOREN:END \*\//, '')
    .replace(/\/\* TEXTSATZ_EINGEBAUT_LESEN:BEGIN[\s\S]*?\/\* TEXTSATZ_EINGEBAUT_LESEN:END \*\//, '');
  for (const s of MIT_KARTEN) for (const k of s.karten) assert.ok(!ohneRegionen.includes(k.id), 'Kartenkennung im Code: ' + k.id);
});

test('[Lese-App·Karten·Rot-Beweis] eine Lese-App, die karten nicht liest, zeigt keinen Kartentitel', () => {
  const ziel = "const karten = (Array.isArray(sektion.karten) ? sektion.karten : [])";
  assert.ok(HTML.includes(ziel), 'Mutationsstelle fehlt');
  const { V } = ladeLesen({ html: HTML.replace(ziel, 'const karten = ([])') });
  V.setData({ sektoren: { health: { allergiesMedicationFoodOther: 'Penicillin-Probe', medicationOngoing: 'Ramipril-Probe 5 mg' } } });
  assert.deepEqual(kartenTitelIn(V.sektorHTML('health')), [], 'ROT ERWARTET: ohne karten darf kein Kartentitel stehen');
});
