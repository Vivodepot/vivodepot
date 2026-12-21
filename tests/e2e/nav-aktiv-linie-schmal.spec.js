'use strict';
/* nav-aktiv-linie-schmal.spec.js — keine Linie links am aktiven Eintrag der Seitenleiste, schmal wie breit (Designhandbuch 14.12.2026;
   U2-ADR-236, Nachtrag 19.12.2026: die grüne Klammer ist abgewählt). Der aktive Eintrag ist bei 375 px wie bei 1280 px die weiße
   Karte; die Regel H08 des Desktop-Dummys (Linie links unter 768 px) gilt nicht mehr.
   Rot-Beweis: eine nachgereichte Linie links am aktiven Eintrag erkennt die Messung. */
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen, oeffneSektor, schubfachOeffnen } = require('./helpers');

const messe = (page) => page.evaluate(() => {
  const el = document.querySelector('#sidebar .nav-item.aktiv');
  if (!el) return null;
  const c = getComputedStyle(el);
  const inset = (c.boxShadow || '').split(/,(?![^(]*\))/).some((t) => /inset/.test(t) && parseFloat(t.replace(/rgba?\([^)]*\)/, '').replace('inset', '').trim()) > 0);
  return { linie: (parseFloat(c.borderLeftWidth) > 0 && !/rgba\(0, 0, 0, 0\)|transparent/.test(c.borderLeftColor)) || inset, flaeche: c.backgroundColor };
});

test('[Navigation·keine Klammer] schmal und breit: keine Linie links am aktiven Eintrag, mit Rot-Beweis', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await oeffneApp(page);
  await depotAnlegen(page);
  await oeffneSektor(page, 'identity');   // über die Seitenleiste, die auf dem Schreibtisch offen steht
  const breit = await messe(page);
  expect(breit, 'ein aktiver Eintrag in der Seitenleiste').not.toBeNull();
  expect(breit.linie, 'bei 1280 px: keine Linie links').toBe(false);

  await page.setViewportSize({ width: 375, height: 800 });
  await page.waitForTimeout(300);
  await schubfachOeffnen(page);   // am Handy über den Tab „Bereiche“
  await expect(page.locator('#app'), 'die Seitenleiste ist offen').toHaveClass(/\bmenue-auf\b/);
  await page.waitForTimeout(300);
  const schmal = await messe(page);
  expect(schmal, 'ein aktiver Eintrag in der Seitenleiste').not.toBeNull();
  expect(schmal.linie, 'bei 375 px: keine Linie links').toBe(false);
  expect(schmal.flaeche, 'bei 375 px: die Karte wie am Rechner').not.toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
  await page.screenshot({ path: test.info().outputPath('nav-aktiv-375.png') });   // Bild für die Abnahme

  // Rot-Beweis: eine Linie links, als Rand und als Innenschatten, erkennt die Messung.
  const rand = await page.addStyleTag({ content: '#sidebar .nav-item.aktiv { border-left: 3px solid #7b9a6a !important; }' });
  expect((await messe(page)).linie, 'Rot-Beweis: Rand links erkannt').toBe(true);
  await rand.evaluate((el) => el.remove());
  const schatten = await page.addStyleTag({ content: '#sidebar .nav-item.aktiv { box-shadow: inset 2px 0 0 #576d4a !important; }' });
  expect((await messe(page)).linie, 'Rot-Beweis: Innenschatten links erkannt').toBe(true);
  await schatten.evaluate((el) => el.remove());
});
