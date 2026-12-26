'use strict';
/* Weg zur Patientenkurzakte, Schritt 1 (Entscheid 02.12.2026): Die Suche führt zum Weg. „Patientenkurzakte“ und „patient summary“
   finden den Anlass, der im Standard IPS ausgibt; „allerg“ findet das Feld; ein Feld, das so heißt wie sein Abschnitt oder sein
   Bereich, steht nicht als zweiter Treffer neben dem Abschnitt. Der Sprung zum Feld mit Fokus steht in
   tests/e2e/weg-patientenkurzakte.spec.js. Rot-Beweis am Kanon: dort fehlen die Suchbegriffe des Anlasses (suchbegriffe im Template der Situation),
   und die Feldeinträge ohne Doppelung gab es nicht. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { ladeKern } = require('./load-kern.js');

const FAELLE = {
  'privat-de': { woerter: ['Patientenkurzakte', 'Notfalldaten', 'Allergien'], allerg: 'allerg' },
  'privat-en': { woerter: ['patient summary', 'IPS', 'emergency data'], allerg: 'allerg' },
};

for (const produkt of Object.keys(FAELLE)) {
  test(`[KURZAKTE-SUCHE·${produkt}] die Suchwörter der Patientenkurzakte finden den Anlass mit IPS-Ausgabe`, async () => {
    const { V } = ladeKern({ produkt });
    await V.depotAnlegen('Kurzakte-Suche-2026!');
    V.akteurSelbstErklaeren('Probe');
    const anlassId = V.summaryOccasionId();
    assert.ok(anlassId, 'der Katalog nennt einen Anlass mit IPS-Ausgabe');
    const label = V.anlaesseAlle().find((a) => a.id === anlassId).label;
    const fehlt = FAELLE[produkt].woerter.filter((w) => !V._sucheAlleTreffer(w).some((e) => e.quelle === 'anlass' && e.label === label));
    assert.deepEqual(fehlt, [], 'Suchwörter ohne Treffer auf „' + label + '“');
    // Ein Treffer führt zugleich ohne Umweg ins Herausgeben-Fenster (Suchtreffer, dann Herausgeben: zwei Klicks).
    const ohneBefehl = FAELLE[produkt].woerter.filter((w) => !V._sucheAlleTreffer(w).some((e) => e.quelle === 'befehl' && e.kurzakte === anlassId));
    assert.deepEqual(ohneBefehl, [], 'Suchwörter ohne Befehl „Patientenkurzakte herausgeben“');
  });

  test(`[KURZAKTE-SUCHE·${produkt}] „allerg“ findet das Feld der Allergien`, async () => {
    const { V } = ladeKern({ produkt });
    await V.depotAnlegen('Kurzakte-Suche-2026!');
    V.akteurSelbstErklaeren('Probe');
    assert.ok(V._sucheAlleTreffer(FAELLE[produkt].allerg).some((e) => e.quelle === 'feld' && e.bereichId === 'health' && e.feldId === 'allergiesMedicationFoodOther'));
  });

  test(`[KURZAKTE-SUCHE·${produkt}] ein Feld mit dem Namen seines Abschnitts oder Bereichs ist kein zweiter Treffer`, () => {
    const { V } = ladeKern({ produkt });
    const gleich = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
    const doppelt = [];
    for (const s of V.bereicheAlle()) for (const sek of (s.sektionen || [])) for (const f of (sek.felder || [])) {
      if (f && f.label && (gleich(f.label, s.label) || gleich(f.label, sek.label))) doppelt.push(s.id + '.' + f.id);
    }
    const treffer = V._sucheKatalogAufbauen().filter((e) => e.quelle === 'feld' && doppelt.includes(e.bereichId + '.' + e.feldId)).map((e) => e.bereichId + '.' + e.feldId);
    assert.deepEqual(treffer, []);
  });
}
