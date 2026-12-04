'use strict';
/* Deckblatt-Name folgt dem Feld (13.11.2026, Befund aus einer Vorführung, MITTEL).
   Im Bereich „Identität & Person“ wird der Nachname geändert und das Feld verlassen. Gespeichert wird sofort; die Kopfzeile
   des Bereichs (.deckblatt-name) muss den neuen Namen zeigen, ohne dass die Person den Bereich verlässt.
   ROT-BEWEIS: am Stand vor dem Fix bleibt dort „Lena Thomsen“ stehen, das Feld zeigt „Kruse“. */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen, oeffneSektor } = require('./helpers');

test('[Deckblatt·Name] nach dem Ändern des Nachnamens zeigt die Kopfzeile den neuen Namen', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page, { name: 'Lena Thomsen' });
  await oeffneSektor(page, 'identity');
  await expect(page.locator('#content .deckblatt-name')).toHaveText('Lena Thomsen');
  const feld = page.locator('#content [data-edit="familyName"]').first();
  await feld.fill('Kruse');
  await feld.press('Tab');
  await expect(feld).toHaveValue('Kruse');
  await expect(page.locator('#content .deckblatt-name')).toHaveText('Lena Kruse');
});
