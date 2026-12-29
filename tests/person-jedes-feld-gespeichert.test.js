'use strict';
/* Befund PERSON-GESCHLECHT-WIRD-NICHT-GESPEICHERT (23.12.2026): Der Dialog der Person bietet das Geschlecht an, gespeichert wurde es weder
   beim Anlegen noch beim Ändern. Welche Felder gespeichert werden, nennt das Modul `bereich-ablauf` (personEntries.stored). Der Produktbau
   verlangt das Geschlecht dort nicht, weil er auch frühere Fassungen baut; das hält diese Probe. Hier läuft jedes Unterfeld der Definition durch beide Wege, auch ein neues.
   Was davon in Ausgaben geht: tests/person-sensibles-im-ausschnitt.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ladeKern } = require('./load-kern.js');
const { testProduktText } = require('./produkt-test-backen.js');
const { mitBibliothekenLesen } = require('../tools/lib/bibliotheken-einsetzen.js');

async function depot(opts) {
  const { V } = ladeKern(opts);
  await V.depotAnlegen('person-felder-probe-2026!');
  V.akteurSelbstErklaeren('Ida Inhaberin');
  return V;
}
const MUSTER = { text: 'Probe', datum: '1980-03-04', checkbox: true };
/* Die Felder, deren Eingabe nach Anlegen oder Ändern nicht im Eintrag steht. */
function verloren(V) {
  const inst = V.institutionHinzufuegen({ name: 'Praxis Beispiel' }), raus = [];
  for (const u of V.MENSCHEN_REGISTER_FELD.unterFelder) {
    const wert = u.typ === 'auswahl' ? u.optionen[0].wert : u.typ === 'ref' ? { ref: inst } : MUSTER[u.typ];
    assert.notEqual(wert, undefined, 'kein Muster für den Feldtyp ' + u.typ);
    const person = (id) => V.getData().menschen.find((m) => m.id === id);
    const neu = V.personHinzufuegen(Object.assign({ name: 'Probe' }, { [u.id]: wert }));
    if (JSON.stringify(person(neu)[u.id]) !== JSON.stringify(wert)) raus.push('Anlegen: ' + u.id);
    const alt = V.personHinzufuegen({ name: 'Nachbar Beispiel' });
    V.personAktualisieren(alt, { [u.id]: wert });
    if (JSON.stringify(person(alt)[u.id]) !== JSON.stringify(wert)) raus.push('Ändern: ' + u.id);
  }
  return raus;
}

test('[Person·Speichern] jedes Feld des Registers steht nach Anlegen und Ändern im Eintrag', async () => {
  assert.deepEqual(verloren(await depot()), []);
});

test('[Person·Speichern·Rot-Beweis] eine Liste im Modul ohne das Geschlecht fällt auf', async () => {
  const modul = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'inhalt-module', 'bereich-ablauf-inhalt-modul.json'), 'utf8')).eintraege;
  const text = testProduktText(mitBibliothekenLesen(process.env.KERN_HTML_PATH || path.join(__dirname, '..', 'vivodepot.html')), { slug: 'privat-de' });
  const alt = JSON.stringify(modul);
  assert.equal(text.split(alt).length, 2, 'Vorbedingung: das Modul ist genau einmal eingebaut');
  modul.personEntries.stored = modul.personEntries.stored.filter((k) => k !== 'gender');
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'person-felder-'));
  try {
    const htmlPfad = path.join(ordner, 'kern.html');
    fs.writeFileSync(htmlPfad, text.replace(alt, () => JSON.stringify(modul)));
    assert.deepEqual(verloren(await depot({ htmlPfad, blank: true })), ['Anlegen: gender', 'Ändern: gender']);
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
});
