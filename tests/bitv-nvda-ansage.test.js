'use strict';
/* Auswertung der NVDA-Prüfung (tools/bitv-nvda-pruefen.js, 05.12.2026): Eine Ansage, die nur aus Rollen- und
   Zustandswörtern besteht, hat keinen Namen. Der Lauf selbst braucht Windows und NVDA; die Auswertung prüft diese
   Probe auf jedem System, an festen Ansagen und an der Beispiel-Mitschrift.
   ROT-BEWEIS: dieselbe Mitschrift mit einer Ansage „button“ ergibt genau einen Befund, und die Gegenprobe-Kopie trägt
   den Schalter ohne Namen. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ansageOhneNamen, auswerten, gegenprobeKopie, WEGE } = require('../tools/lib/bitv-nvda-auswertung.js');

const BEISPIEL = { stand: 'beispiel', seiten: [
  { id: 'kern', ansagen: ['Neues Depot anlegen  button', 'Depot öffnen  button', 'Sprache  combo box  collapsed  Deutsch'] },
  { id: 'lese-app', ansagen: ['Datei wählen  button', 'Hilfe  link'] },
] };

test('[NVDA·Name] reine Rollen- und Zustandswörter gelten als Ansage ohne Namen', () => {
  for (const a of ['button', 'clickable', 'toggle button  not pressed', 'link', 'edit  blank', 'Schalter',
    'Kontrollkästchen  nicht aktiviert', 'Überschrift  Ebene 2', 'heading  level 2', '', '  ']) {
    assert.equal(ansageOhneNamen(a), true, a);
  }
});

test('[NVDA·Name] eine Ansage mit Namen ist kein Befund', () => {
  for (const a of ['Neues Depot anlegen  button', 'Hilfe  link', 'Passwort  edit  required', 'Sprache  combo box  Deutsch',
    'Menü öffnen  Schalter']) {
    assert.equal(ansageOhneNamen(a), false, a);
  }
});

test('[NVDA·Auswertung] die Beispiel-Mitschrift hat keinen Befund', () => {
  assert.deepEqual(auswerten(BEISPIEL), []);
});

test('[NVDA·Rot-Beweis] eine Ansage „button“ ergibt genau einen Befund an ihrer Stelle', () => {
  const kaputt = JSON.parse(JSON.stringify(BEISPIEL));
  kaputt.seiten[1].ansagen.splice(1, 0, 'button');
  assert.deepEqual(auswerten(kaputt), [{ seite: 'lese-app', tab: 2, ansage: 'button' }]);
});

test('[NVDA·Rot-Beweis] eine Seite ohne jede Ansage ist ein Befund, nicht grün', () => {
  const stumm = { seiten: [{ id: 'kern', ansagen: ['', ''] }] };
  assert.equal(auswerten(stumm).some((b) => b.tab === 0), true);
});

test('[NVDA·Gegenprobe] die Kopie trägt direkt hinter <body> einen Schalter ohne Namen', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nvda-probe-'));
  const quelle = path.join(tmp, 'q.html');
  fs.writeFileSync(quelle, '<!doctype html><html><body class="x"><main>Inhalt</main></body></html>');
  const html = fs.readFileSync(gegenprobeKopie(quelle, path.join(tmp, 'z.html')), 'utf8');
  assert.match(html, /<body class="x"><button type="button" data-gegenprobe="ohne-namen"><\/button><main>/);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('[NVDA·Rot-Beweis] ein erwarteter Text, den niemand ansagt, ist ein Befund; steht er im Protokoll, nicht', () => {
  const weg = { id: 'kern-fehlermeldung', ansagen: ['Jahr  edit'], erwartet: ['Diesen Tag gibt es nicht.'] };
  assert.equal(auswerten({ seiten: [weg] }).length, 1);
  assert.deepEqual(auswerten({ seiten: [{ ...weg, protokoll: ['alert  Diesen Tag  gibt es nicht.'] }] }), []);
});

test('[NVDA·Rot-Beweis] ein abgebrochener Prüfweg ist ein Befund, nicht grün', () => {
  const b = auswerten({ seiten: [{ id: 'kern-situation', ansagen: ['Vorname  edit'], fehler: 'kein Situationsblatt' }] });
  assert.equal(b.length, 1);
  assert.match(b[0].ansage, /nicht begehbar/);
});

test('[NVDA·Wege] Kern und Lese-App, mit Fehlermeldung, Situationsblatt und Fenster; jede Kennung einmal', () => {
  const ids = WEGE.map((w) => w.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ['kern', 'kern-bereich', 'kern-fehlermeldung', 'kern-situation', 'kern-fenster', 'lese-app', 'lese-app-einfuegen', 'lese-app-datei']) assert.ok(ids.includes(id), id);
});
