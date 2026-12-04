'use strict';
/* modal-zweitaktion-netz.test.js — die Zweit- und Drittaktion eines Dialogs tragen dasselbe Sicherheitsnetz wie der Hauptknopf (02.12.2026).

   Anlass: Seit der gemeinsamen Rückfrage für Unumkehrbares (rueckfrageUnumkehrbar) läuft das Bestätigen über #m-zweit. Der Hauptknopf
   #m-ok fängt einen Fehler seiner Aktion und zeigt ihn über zeigeKernFehler (Meldung „fehler“); #m-zweit und #m-dritt riefen ihre
   Aktion ohne Netz auf, ein Wurf ließ den Dialog ohne Meldung offen. Behoben einmal an der Quelle in ui.modal (_modalAktionMitNetz).
   Rot-Beweis: gegen den Kern vor dem Fix wirft der Klick auf #m-zweit bzw. #m-dritt durch, und keine Fehlermeldung erscheint. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

async function wurfZeigtMeldung(knopf, aktion) {
  const { V, document } = await ladeKern();
  const meldungen = [];
  V.ui.toast = (text, art) => { meldungen.push(art); };
  const wurf = (art) => () => { if (art === 'sofort') throw new Error('Probe: Aktion scheitert'); return Promise.reject(new Error('Probe: Aktion scheitert')); };
  for (const art of ['sofort', 'abgelehnt']) {
    meldungen.length = 0;
    V.ui.modal({ titel: 'Probe', koerperHTML: '<p>Probe</p>', primaerLabel: 'Abbrechen', onPrimaer: (s) => s(), ohneAbbrechen: true,
      [aktion]: { label: 'Entfernen', warnung: true, handler: wurf(art) } });
    const el = document.getElementById(knopf);
    assert.ok(el && typeof el.onclick === 'function', knopf + ' ist nicht verdrahtet');
    let durch = null;
    try { await el.onclick(); } catch (e) { durch = e; }
    assert.equal(durch, null, knopf + ' (' + art + '): der Fehler wirft durch den Klick (kein Netz)');
    assert.ok(meldungen.includes('fehler'), knopf + ' (' + art + '): keine Fehlermeldung über zeigeKernFehler');
  }
}

test('[Modal·Netz] ein Fehler in der Zweitaktion (#m-zweit) erscheint als Fehlermeldung, wie am Hauptknopf', async () => {
  await wurfZeigtMeldung('m-zweit', 'zweitAktion');
});

test('[Modal·Netz] ein Fehler in der Drittaktion (#m-dritt) erscheint als Fehlermeldung, wie am Hauptknopf', async () => {
  await wurfZeigtMeldung('m-dritt', 'drittAktion');
});
