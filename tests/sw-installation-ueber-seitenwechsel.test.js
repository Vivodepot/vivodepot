'use strict';
/* Schalen-Wechsel über einen Seitenwechsel (Probelauf v1086, 15.12.2026; U2-ADR-190).
   Beginnt die Installation einer neuen Schale auf der vorigen Seite und endet sie erst nach dem Neuladen, meldet die
   Registrierung der neuen Seite kein updatefound mehr. Die Seite muss den laufenden Install (registration.installing)
   trotzdem beobachten und ihn bei „installed“ aktivieren — sonst bleibt sie bis zum nächsten Fokus-Wechsel auf der
   alten Schale. Gefahren mit gefälschter Registrierung: deterministisch, ohne Browser, ohne Zeitabhängigkeit. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');
const { createIdbMock } = require('./idb-mock.js');

function worker(state) {
  const hoerer = {};
  const nachrichten = [];
  return {
    state,
    addEventListener: (art, fn) => { (hoerer[art] = hoerer[art] || []).push(fn); },
    postMessage: (m) => nachrichten.push(m),
    feuern: (art) => (hoerer[art] || []).forEach((fn) => fn()),
    hoerer, nachrichten,
  };
}

async function registrierungFahren(registrierung) {
  const fensterHoerer = {};
  const k = ladeKern({
    indexedDB: createIdbMock(),
    location: { protocol: 'https:', href: 'https://e/x' },
    navigator: { serviceWorker: { controller: {}, addEventListener: () => {}, register: async () => registrierung } },
    windowAddEventListener: (art, fn) => { (fensterHoerer[art] = fensterHoerer[art] || []).push(fn); },
  });
  // Der Kern ruft serviceWorkerRegistrieren() beim Start selbst auf; hier feuert nur noch das load-Ereignis.
  (fensterHoerer.load || []).forEach((fn) => fn());
  await new Promise((r) => setImmediate(r));
  return k;
}

test('[SW·Install über Seitenwechsel] ein schon laufender Install wird bei „installed“ aktiviert, ohne updatefound', async () => {
  const neu = worker('installing');
  const registrierung = { installing: neu, waiting: null, addEventListener: () => {}, update: () => {} };
  await registrierungFahren(registrierung);
  assert.equal((neu.hoerer.statechange || []).length, 1, 'die Seite beobachtet den laufenden Install');
  neu.state = 'installed';
  registrierung.installing = null;
  registrierung.waiting = neu;
  neu.feuern('statechange');
  assert.deepEqual(neu.nachrichten, [{ type: 'SKIP_WAITING' }], 'nach „installed“ wird die neue Schale aktiviert');
});

test('[SW·Install über Seitenwechsel·Gegenprobe] ohne laufenden Install bleibt alles wie bisher: updatefound → installed aktiviert', async () => {
  const hoerer = {};
  const registrierung = { installing: null, waiting: null, addEventListener: (art, fn) => { hoerer[art] = fn; }, update: () => {} };
  await registrierungFahren(registrierung);
  const neu = worker('installing');
  registrierung.installing = neu;
  hoerer.updatefound();
  neu.state = 'installed';
  registrierung.waiting = neu;
  neu.feuern('statechange');
  assert.deepEqual(neu.nachrichten, [{ type: 'SKIP_WAITING' }], 'der bisherige Weg über updatefound trägt unverändert');
});

test('[SW·Install über Seitenwechsel·Gegenprobe] solange der Install läuft, wird nichts aktiviert', async () => {
  const neu = worker('installing');
  const registrierung = { installing: neu, waiting: null, addEventListener: () => {}, update: () => {} };
  await registrierungFahren(registrierung);
  neu.feuern('statechange');   // ein Zwischenzustand, noch kein „installed“
  assert.deepEqual(neu.nachrichten, [], 'vor „installed“ keine Aktivierung');
});
