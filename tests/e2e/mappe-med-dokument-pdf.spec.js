'use strict';
/* Maschine, PDF, QR am eingelesenen Dokument (29.11.2026): der Entlassbrief der Vorführ-Person liegt in der Mappe, am Eintrag steht
   „Als PDF“ neben Herunterladen und Sicher weitergeben, und der Knopf gibt ein PDF aus. Einheit: tests/mappe-med-dokument-pdf.test.js. */
const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { oeffneApp, depotAnlegenSchnell: depotAnlegen, inLeisteKlicken, mappeOeffnen } = require('./helpers');

const ENTLASSBRIEF = fs.readFileSync(path.join(__dirname, '..', '..', 'tools', 'vorfuehrung', 'patientin', 'entlassbrief.json'), 'utf8');

test('[Mappe·PDF·Browser] der eingelesene Entlassbrief trägt „Als PDF“, der Knopf gibt ein PDF aus', async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page);
  await inLeisteKlicken(page, '[data-einlesen-zentral]');
  const [wahl] = await Promise.all([page.waitForEvent('filechooser'), page.click('#einlesen-waehlen')]);
  await wahl.setFiles({ name: 'entlassbrief.json', mimeType: 'application/json', buffer: Buffer.from(ENTLASSBRIEF) });
  await page.waitForTimeout(1500);
  if (process.env.MAPPE_PDF_SCHRITT) await page.screenshot({ path: process.env.MAPPE_PDF_SCHRITT });
  await page.keyboard.press('Escape');
  await mappeOeffnen(page);
  await page.locator('[data-mappe-id]').first().click();
  const knopf = page.locator('[data-mappe-pdf]');
  await expect(knopf).toBeVisible();
  await expect(page.locator('[data-mappe-herunterladen]')).toBeVisible();
  await expect(page.locator('[data-mappe-link]')).toBeVisible();
  if (process.env.MAPPE_PDF_BILD) {
    await page.setViewportSize({ width: 375, height: 812 });
    await knopf.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await page.screenshot({ path: process.env.MAPPE_PDF_BILD });
  }
  // Das PDF trägt den Brief maschinenlesbar mit: zwischen Klick und Datei steht die Einbett-Frage; „Zum Aufbewahren“ (#m-ok).
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    (async () => { await knopf.click(); await page.waitForSelector('[data-pdf-zweck]', { state: 'visible' }); await page.click('#m-ok'); })(),
  ]);
  expect(download.suggestedFilename()).toMatch(/_Entlassbrief_.*\.pdf$/);
  const datei = await download.path();
  expect(fs.readFileSync(datei).slice(0, 5).toString('latin1')).toBe('%PDF-');
  if (process.env.MAPPE_PDF_DATEI) fs.copyFileSync(datei, process.env.MAPPE_PDF_DATEI);
});
