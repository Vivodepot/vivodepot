'use strict';
/* notfall-karten-abstand.spec.js — Unter „Alle Angaben im Notfall“ stoßen die Karten nicht aneinander (Entscheid 03.12.2026).
   ─────────────────────────────────────────────────────────────────
   Anlass: Bild der Beispielansicht bei 1440 px, renderQuickView(): Die Karte „Vorsorge“ stand ohne Abstand unter dem Raster mit der
   Karte „Gesundheit“. Im Raster trennt der Spaltenabstand die Karten, die Karte danach hatte keinen. Gemessen wird der Abstand
   zwischen dem unteren Rand des Rasters und dem oberen Rand der nächsten Karte; er gleicht dem Abstand im Raster.
   Rot-Beweis: ohne die Regel `.quick-grid + .quick-group` ist der Abstand 0. */
const { test, expect } = require('@playwright/test');
const { oeffneApp } = require('./helpers');

test('[Notfall·Abstand] die Karte unter dem Raster hält denselben Abstand wie die Karten im Raster', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await oeffneApp(page);
  await page.click('#w-anfangen');   // Beispielansicht: Gesundheit und Vorsorge tragen Angaben
  await page.locator('#sidebar [data-quick]').first().click();   // derselbe Weg wie in der Seitenleiste (openQuickView)
  await page.waitForSelector('.quick-all .quick-grid', { state: 'visible', timeout: 5000 });
  const m = await page.evaluate(() => {
    const raster = document.querySelector('.quick-all .quick-grid');
    const danach = raster && raster.nextElementSibling;
    if (!raster || !danach || !danach.classList.contains('quick-group')) return null;
    return { abstand: Math.round(danach.getBoundingClientRect().top - raster.getBoundingClientRect().bottom),
      rasterAbstand: Math.round(parseFloat(getComputedStyle(raster).rowGap) || 0) };
  });
  expect(m, 'Vorbedingung: unter dem Raster steht eine weitere Karte').not.toBeNull();
  expect(m.rasterAbstand, 'Vorbedingung: das Raster trennt seine Karten').toBeGreaterThan(0);
  expect(m.abstand, 'Abstand zwischen Raster und Vorsorge-Karte').toBe(m.rasterAbstand);
});
