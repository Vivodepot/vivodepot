'use strict';
/* ════════════════════════════════════════════════════════════════════════
   Zug 4a/4b (Auftrag „Erfolg ohne Wirkung", 08.08.2026) — Mappe im echten Browser
   ────────────────────────────────────────────────────────────────────────
   Zug 4a: eine Prüfung VOR dem Ablegen, mit einer eigenen Meldung (statt einer Quota-Überraschung erst beim
   nächsten Speichern); seit Mappe M1 (14.11.2026) gegen den freien Platz im Depot, nicht mehr gegen 5 MB je Datei.
   Zug 4b: PDF-Vorschau über eine Blob-URL (Chrome/Edge/Firefox blockieren die
   vorherige Data-URL im iframe — leerer Rahmen) und ein Herunterladen-Knopf
   für JEDE Ablage, nicht nur für autoritative FHIR-Importe.
   FileReader/canvas Image/`<iframe>`-Rendering sind Browser-only — dafür
   dieser Rauchtest statt eines Node-Tests (s. tests/zug4-mappe-dataurl-blob.test.js
   für die reine dataUrlZuBlob()-Logik). */
const fs = require('node:fs');
const { test, expect } = require('@playwright/test');
const { mappeOeffnen, oeffneApp, depotAnlegenSchnell: depotAnlegen } = require('./helpers');

async function oeffneMappeSicht(page) {
  await mappeOeffnen(page);
  await page.waitForSelector('#mappe-add', { state: 'visible' });
}

async function dateiHochladen(page, datei) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.click('#mappe-add'),
  ]);
  await chooser.setFiles(datei);
}

test.beforeEach(async ({ page }) => {
  await oeffneApp(page);
  await depotAnlegen(page);
  await oeffneMappeSicht(page);
});

// Mappe M1 (14.11.2026, Befund MAPPE-5MB-JE-ABLAGE): die Grenze je Ablage entfällt. Eine Datei über 5 MB (ein Farbscan)
// wird angenommen, solange im Depot Platz ist; die Prüfung VOR dem Ablegen misst jetzt den freien Platz
// (tests/mappe-viele-ablegen.test.js, Rot-Beweis dort). Vorher lehnte dieser Test 6 MB mit „zu groß“ ab.
test('Zug 4a: eine Datei über 5 MB wird angenommen, solange Platz ist, und landet in der Mappe', async ({ page }) => {
  const gross = Buffer.concat([Buffer.from('%PDF-1.4 '), Buffer.alloc(6 * 1024 * 1024, 'A')]);
  await dateiHochladen(page, { name: 'farbscan.pdf', mimeType: 'application/pdf', buffer: gross });
  await page.locator('#mappe-besch').waitFor({ state: 'visible' });
  await expect(page.locator('#toast-host .toast.fehler')).toHaveCount(0);
  await page.click('#m-ok');
  await expect(page.locator('[data-mappe-id]')).toHaveCount(1);
});

test('Zug 4a: eine Datei innerhalb der Grenze wird ganz normal abgelegt (Gegenprobe)', async ({ page }) => {
  const klein = Buffer.from('%PDF-1.4 winziger Testinhalt', 'utf8');
  await dateiHochladen(page, { name: 'klein.pdf', mimeType: 'application/pdf', buffer: klein });
  await page.locator('#mappe-besch').waitFor({ state: 'visible' });
  await page.click('#m-ok');
  await expect(page.locator('[data-mappe-id]')).toHaveCount(1);
});

test('Zug 4b: PDF-Vorschau nennt Name und Größe ohne Rahmen, und ein Herunterladen-Knopf funktioniert', async ({ page }) => {
  const inhalt = '%PDF-1.4 Zug4b Testinhalt, byte-genau geprüft';
  await dateiHochladen(page, { name: 'eigenes-dokument.pdf', mimeType: 'application/pdf', buffer: Buffer.from(inhalt, 'utf8') });
  await page.locator('#mappe-besch').waitFor({ state: 'visible' });
  await page.fill('#mappe-besch', 'Mein eigenes Dokument');
  await page.click('#m-ok');

  await page.click('[data-mappe-id]');
  // 15.10.2026: kein Rahmen mehr, die Richtlinie der Anwendung blockierte ihn (Befund PDF-VORSCHAU-VON-CSP-BLOCKIERT,
  // tests/e2e/pdf-vorschau-rahmen.spec.js). Die Vorschau nennt Name und Größe; das Herunterladen öffnet die Datei.
  await expect(page.locator('iframe')).toHaveCount(0);
  await expect(page.locator('.mappe-vorschau-datei')).toContainText('eigenes-dokument.pdf');

  // Herunterladen-Knopf: vorher nur für autoritative FHIR-Importe gebaut — hier ein EIGENER Upload.
  const knopf = page.locator('[data-mappe-herunterladen]');
  await expect(knopf).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    knopf.click(),
  ]);
  const pfad = await download.path();
  const roh = fs.readFileSync(pfad, 'utf8');
  expect(roh).toBe(inhalt);   // Bytes rein, Bytes raus — dieselbe Prüfung wie beim autoritativen Original
});
