'use strict';
/* ═════════════════════════════════════════════════════════════════
   Service Worker: SKIP_WAITING nur von einer Seite der Schale (Befund SW-SKIP-WAITING-JEDER-CLIENT, 14.12.2026,
   Kryptogutachten K-10)
   ─────────────────────────────────────────────────────────────────
   Der message-Handler von sw.js nahm SKIP_WAITING von jeder Seite desselben Origins an. Mehrere Apps teilen sich ein
   Origin; jede von ihnen (oder eine eingeschleuste Seite im selben Origin) konnte so eine wartende Schale sofort
   aktivieren. Zugesagt ist (U2-ADR-190): nur die Seite selbst entscheidet, wann eine neue Schale aktiv wird.
   Jetzt gilt die Nachricht nur, wenn ihre Absenderin (`e.source`) ein Fenster ist, dessen Adresse ohne Anhang eine
   Schalen-Adresse im Scope ist. Die Probe führt das echte sw.js in einer nachgebauten Umgebung aus (wie
   tests/sw-schale-grenze.test.js). Rot-Beweis: dasselbe sw.js mit dem alten Handler.
   ═════════════════════════════════════════════════════════════════ */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SW_TEXT = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
const HERKUNFT = 'https://app.beispiel.test';
const SCOPE = HERKUNFT + '/privat/';

function swLaden(swText) {
  const handler = {};
  let aktiviert = 0;
  const self = { location: new URL(SCOPE + 'sw.js'), registration: { scope: SCOPE },
    addEventListener: (typ, fn) => { handler[typ] = fn; }, skipWaiting() { aktiviert += 1; }, clients: { claim: async () => {} } };
  vm.runInNewContext(swText, { self, caches: {}, fetch: () => Promise.reject(new Error('kein Netz')), URL, Promise, console, setTimeout });
  return {
    nachricht(data, source) { handler.message({ data, source }); return aktiviert; },
  };
}
const fenster = (url) => ({ type: 'window', url, id: 'f1' });

test('[SW·SKIP_WAITING] eine Seite der Schale aktiviert die wartende Schale', () => {
  for (const url of [SCOPE, SCOPE + 'vivodepot.html', SCOPE + 'vivodepot.html?von=qr', SCOPE + '#einstellungen']) {
    assert.equal(swLaden(SW_TEXT).nachricht({ type: 'SKIP_WAITING' }, fenster(url)), 1, url);
  }
});

test('[SW·SKIP_WAITING] keine andere Absenderin aktiviert: andere App, fremder Pfad, fremdes Origin, Worker, ohne Quelle', () => {
  const faelle = [
    ['andere App im selben Origin', fenster(SCOPE + 'vivodepot-lesen.html')],
    ['Pfad außerhalb des Scopes', fenster(HERKUNFT + '/anders/vivodepot.html')],
    ['ähnlich endender fremder Pfad', fenster(HERKUNFT + '/fremd/privat/vivodepot.html')],
    ['fremdes Origin', fenster('https://fremd.beispiel.test/privat/vivodepot.html')],
    ['Worker statt Fenster', { type: 'worker', url: SCOPE + 'vivodepot.html' }],
    ['ohne Quelle', null],
    ['Quelle ohne Adresse', { type: 'window' }],
    ['kaputte Adresse', fenster('::kein-url::')],
  ];
  for (const [name, quelle] of faelle) assert.equal(swLaden(SW_TEXT).nachricht({ type: 'SKIP_WAITING' }, quelle), 0, name);
  assert.equal(swLaden(SW_TEXT).nachricht({ type: 'ANDERES' }, fenster(SCOPE)), 0, 'andere Nachricht');
});

test('[SW·SKIP_WAITING·Rot-Beweis] mit dem alten Handler aktiviert jede Seite des Origins', () => {
  const alt = "self.addEventListener('message', (e) => {\n  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();\n});";
  const m = /self\.addEventListener\('message', \(e\) => \{[\s\S]*?\n\}\);/.exec(SW_TEXT);
  assert.ok(m, 'Vorbedingung: der message-Handler steht in sw.js');
  const altText = SW_TEXT.replace(m[0], alt);
  assert.equal(swLaden(altText).nachricht({ type: 'SKIP_WAITING' }, fenster(SCOPE + 'vivodepot-lesen.html')), 1, 'die Mutation trägt den alten Fehler');
  assert.equal(swLaden(SW_TEXT).nachricht({ type: 'SKIP_WAITING' }, fenster(SCOPE + 'vivodepot-lesen.html')), 0);
});
