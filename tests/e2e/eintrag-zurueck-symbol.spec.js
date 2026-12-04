'use strict';
/* Der Zurück-Knopf eines Bereichs am Handy (bis 767 px; ab 768 px stehen die Rubriken in der Seitenleiste, Entscheidung 24.11.2026), im echten Browser. Sein Zeichen setzt
   eintragebereichVerdrahten über svgIcon aus der festen Konstante ICONS in die leere Hülle `.ico`. Diese Probe fährt genau
   diese Stelle: nach dem Tippen auf eine Rubrik steht der Knopf sichtbar da, die Hülle trägt genau ein Zeichen und keinen
   Text, der Name des Knopfs kommt aus der Beschriftung, und der Knopf führt zur Liste der Rubriken zurück. */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen } = require('./helpers');

test('Bereich am Handy: der Zurück-Knopf trägt genau ein Zeichen und führt zur Liste', async ({ page }) => {
  await page.addInitScript(() => { try { Object.defineProperty(window, 'indexedDB', { configurable: true, value: undefined }); } catch (_) {} });
  await page.setViewportSize({ width: 375, height: 812 });
  await oeffneApp(page);
  await depotAnlegen(page);
  await page.locator('#content .bereich-liste-zeile', { hasText: 'Kontakt' }).first().click();
  const zurueck = page.locator('#content [data-eintrag-zurueck]').first();
  await expect(zurueck).toBeVisible();
  const huelle = await zurueck.evaluate((k) => {
    const ico = k.querySelector('.ico');
    return ico ? { svg: ico.querySelectorAll('svg').length, kinder: ico.children.length, text: ico.textContent.trim(), name: k.getAttribute('aria-label') || '' } : null;
  });
  expect(huelle, 'die Hülle des Zeichens steht im Knopf').not.toBe(null);
  expect(huelle.svg, 'genau ein Zeichen').toBe(1);
  expect(huelle.kinder, 'nichts außer dem Zeichen').toBe(1);
  expect(huelle.text, 'kein Text in der Hülle des Zeichens').toBe('');
  expect(huelle.name.length, 'der Knopf hat einen Namen').toBeGreaterThan(0);
  await zurueck.click();
  await expect(page.locator('#content .bereich-liste-zeile', { hasText: 'Kontakt' }).first()).toBeVisible();
});
