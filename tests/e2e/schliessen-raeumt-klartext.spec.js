'use strict';
/* Nach dem Schließen steht die zuletzt gezeigte Ansicht nicht mehr im Dokument. Die Probe gibt einen unverwechselbaren Wert ein, schließt über den
   echten Knopf und sucht das ganze Dokument ab: outerHTML, Titel und jeden Feldwert. */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen, oeffneSektor, setzeFeld } = require('./helpers');

const PW = 'schliessen-klartext-pw-159';
const MARKE = 'Klartextqq7Marke';

async function dokumentAlsText(page) {
  return page.evaluate(() => {
    const werte = [];
    document.querySelectorAll('input, textarea').forEach((el) => { if (el.value) werte.push(el.value); });
    return document.documentElement.outerHTML + '\n' + document.title + '\n' + werte.join('\n');
  });
}

test('[Schließen·Browser] nach „Trotzdem schließen“ steht der eingegebene Wert nirgends mehr im Dokument', async ({ page }) => {
  // Ohne internen Speicher bleibt die Änderung ungesichert, und der Dialog erscheint verlässlich.
  await page.addInitScript(() => {
    try { Object.defineProperty(window, 'indexedDB', { configurable: true, value: undefined }); } catch (_) {}
  });
  await oeffneApp(page);
  await depotAnlegen(page, { pw: PW });
  await oeffneSektor(page, 'identity');
  await setzeFeld(page, 'street', MARKE);
  expect(await dokumentAlsText(page), 'Aufbau: der Wert steht im Dokument').toContain(MARKE);

  await page.click('#tb-schliessen');
  await expect(page.locator('#m-dritt')).toBeVisible({ timeout: 5000 });
  await page.click('#m-dritt');
  await expect(page.locator('#overlay-titel')).toBeVisible({ timeout: 5000 });

  expect(await dokumentAlsText(page), 'nach dem Schließen').not.toContain(MARKE);
});
